use crate::db::text_normalizer::{
    build_safe_fts_query, has_chord_tokens, normalize_for_search, strip_chords,
};
use crate::domain::{
    Author, RelatedSongVersion, Song, SongFilter, SongInput, SongLocalMedia, SongSlide,
    SongSummary, Tag, User,
};
use crate::error::{AppError, AppResult};
use crate::services::songs::code_generator::generate_unique_song_code;
use crate::services::songs::fts::rebuild_song_fts;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

fn clean_opt_text(val: Option<&str>) -> Option<String> {
    val.map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
}

fn resolve_version_group_uuid(
    conn: &Connection,
    linked_song_uuid: Option<&str>,
    explicit_group_uuid: Option<&str>,
    now: &str,
) -> AppResult<Option<String>> {
    if let Some(target_uuid) = linked_song_uuid.map(str::trim).filter(|s| !s.is_empty()) {
        let existing_group: Option<Option<String>> = conn
            .query_row(
                "SELECT grupo_version_uuid FROM canciones WHERE uuid = ?1 AND vigencia = 1",
                params![target_uuid],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(maybe_group) = existing_group {
            let group_id = match maybe_group.filter(|g| !g.trim().is_empty()) {
                Some(g) => g,
                None => {
                    let created = Uuid::new_v4().to_string();
                    conn.execute(
                        "UPDATE canciones SET grupo_version_uuid = ?1, actualizado_en = ?2 WHERE uuid = ?3",
                        params![&created, now, target_uuid],
                    )?;
                    created
                }
            };
            return Ok(Some(group_id));
        }
    }
    Ok(clean_opt_text(explicit_group_uuid))
}

pub fn upsert_song(conn: &Connection, actor: &User, input: SongInput) -> AppResult<Song> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Only Editors and Administrators can create or edit songs.".to_string(),
        ));
    }
    if input.title.trim().is_empty() {
        return Err(AppError::Validation("Song title is required.".to_string()));
    }
    if let Some(y) = input.year {
        if !(1000..=2100).contains(&y) {
            return Err(AppError::Validation(
                "El año debe estar entre 1000 y 2100.".to_string(),
            ));
        }
    }

    let now = Utc::now().to_rfc3339();
    let alt_title = clean_opt_text(input.alt_title.as_deref());
    let album = clean_opt_text(input.album.as_deref());
    let version_label = clean_opt_text(input.version_label.as_deref());
    let version_group_uuid = resolve_version_group_uuid(
        conn,
        input.linked_version_song_uuid.as_deref(),
        input.version_group_uuid.as_deref(),
        &now,
    )?;
    let church_uuid: Option<String> = conn
        .query_row("SELECT uuid FROM configuracion_iglesia LIMIT 1", [], |row| {
            row.get(0)
        })
        .optional()?;

    let song_uuid = if let Some(existing_uuid) = input.uuid.clone().filter(|u| !u.is_empty()) {
        let perm: Option<(i64, Option<String>, Option<String>)> = conn
            .query_row(
                "SELECT editable, creado_por, codigo FROM canciones WHERE uuid = ?1",
                params![&existing_uuid],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()?;

        if let Some((editable, created_by, existing_code)) = perm {
            let is_creator = created_by.as_deref() == Some(actor.uuid.as_str());
            if !actor.role.is_admin() && editable == 0 && !is_creator {
                return Err(AppError::Forbidden(
                    "This song is locked for editing by non-administrators.".to_string(),
                ));
            }
            let effective_code = match input
                .code
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                Some(c) => c.to_uppercase(),
                None => match existing_code
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                {
                    Some(c) => c.to_uppercase(),
                    None => generate_unique_song_code(conn, &input.title)?,
                },
            };
            conn.execute(
                r#"
                UPDATE canciones SET
                    codigo = ?2, titulo = ?3, titulo_alternativo = ?4, tipo_cancion_uuid = ?5,
                    genero_musical_uuid = ?6, idioma_uuid = ?7, tono_id = ?8,
                    anio = ?9, album = ?10, etiqueta_version = ?11, grupo_version_uuid = ?12,
                    numero = ?13, pagina = ?14, observaciones = ?15,
                    es_mix = ?16, es_nota = ?17, borrador = ?18, visible = ?19,
                    editable = ?20, eliminable = ?21, dominio_publico = ?22,
                    copyright = ?23, ccli_cancion = ?24, video_url = ?25,
                    modificado_por = ?26, fecha_modificacion = ?27,
                    version = version + 1, actualizado_en = ?27, estado_sincronizacion = 'pending'
                WHERE uuid = ?1
                "#,
                params![
                    &existing_uuid,
                    effective_code,
                    input.title.trim(),
                    &alt_title,
                    input.song_type_uuid,
                    input.music_genre_uuid,
                    input.language_uuid,
                    input.tone_id,
                    input.year,
                    &album,
                    &version_label,
                    &version_group_uuid,
                    input.number,
                    input.page,
                    input.notes,
                    input.is_mix as i64,
                    input.is_note as i64,
                    input.is_draft as i64,
                    input.visible as i64,
                    input.editable as i64,
                    input.deletable as i64,
                    input.public_domain as i64,
                    input.copyright,
                    input.ccli_song,
                    input.video_url,
                    &actor.uuid,
                    &now
                ],
            )?;
            existing_uuid
        } else {
            let effective_code = match input
                .code
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                Some(c) => c.to_uppercase(),
                None => generate_unique_song_code(conn, &input.title)?,
            };
            insert_new_song_row(
                conn,
                &existing_uuid,
                church_uuid.as_deref(),
                actor,
                &input,
                &effective_code,
                alt_title.as_deref(),
                album.as_deref(),
                version_label.as_deref(),
                version_group_uuid.as_deref(),
                &now,
            )?;
            existing_uuid
        }
    } else {
        let new_uuid = Uuid::new_v4().to_string();
        let effective_code = match input
            .code
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            Some(c) => c.to_uppercase(),
            None => generate_unique_song_code(conn, &input.title)?,
        };
        insert_new_song_row(
            conn,
            &new_uuid,
            church_uuid.as_deref(),
            actor,
            &input,
            &effective_code,
            alt_title.as_deref(),
            album.as_deref(),
            version_label.as_deref(),
            version_group_uuid.as_deref(),
            &now,
        )?;
        new_uuid
    };

    sync_song_authors(conn, &song_uuid, &input.author_names, &now)?;
    sync_song_tags(conn, &song_uuid, &input.tag_uuids)?;
    replace_song_slides(conn, &song_uuid, &input.slides)?;
    if let Some(ref links) = input.sources {
        crate::services::source_service::save_song_source_links(conn, &song_uuid, links)?;
    }

    rebuild_song_fts(conn, &song_uuid)?;
    let saved = get_song_by_uuid(conn, actor, &song_uuid)?;
    let is_create = saved.version <= 1 && input.uuid.as_ref().map(|u| u.is_empty()).unwrap_or(true);
    let _ = record_song_version_snapshot(
        conn,
        actor,
        &saved,
        if is_create {
            "Creación inicial"
        } else {
            "Actualización de canción"
        },
    );
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        if is_create { "crear" } else { "modificar" },
        "cancion",
        &saved.uuid,
        &saved.title,
        Some(&format!("Versión {}", saved.version)),
    );
    Ok(saved)
}

fn sync_song_authors(
    conn: &Connection,
    song_uuid: &str,
    author_names: &[String],
    now: &str,
) -> AppResult<()> {
    conn.execute(
        "DELETE FROM cancion_autores WHERE cancion_uuid = ?1",
        params![song_uuid],
    )?;
    for raw_name in author_names {
        let name = raw_name.trim();
        if name.is_empty() {
            continue;
        }
        let author_uuid: String = match conn
            .query_row(
                "SELECT uuid FROM autores WHERE lower(nombre) = lower(?1)",
                params![name],
                |row| row.get(0),
            )
            .optional()?
        {
            Some(u) => {
                conn.execute(
                    "UPDATE autores SET vigencia = 1, activo = 1, actualizado_en = ?2 WHERE uuid = ?1 AND vigencia = 0",
                    params![&u, now],
                )?;
                u
            }
            None => {
                let u = Uuid::new_v4().to_string();
                conn.execute(
                    "INSERT INTO autores (uuid, nombre, activo, vigencia, actualizado_en) VALUES (?1, ?2, 1, 1, ?3)",
                    params![&u, name, now],
                )?;
                u
            }
        };
        conn.execute(
            "INSERT OR IGNORE INTO cancion_autores (cancion_uuid, autor_uuid) VALUES (?1, ?2)",
            params![song_uuid, &author_uuid],
        )?;
    }
    Ok(())
}

fn sync_song_tags(conn: &Connection, song_uuid: &str, tag_uuids: &[String]) -> AppResult<()> {
    conn.execute(
        "DELETE FROM cancion_etiquetas WHERE cancion_uuid = ?1",
        params![song_uuid],
    )?;
    for tag_uuid in tag_uuids {
        conn.execute(
            "INSERT OR IGNORE INTO cancion_etiquetas (cancion_uuid, etiqueta_uuid) VALUES (?1, ?2)",
            params![song_uuid, tag_uuid],
        )?;
    }
    Ok(())
}

fn replace_song_slides(
    conn: &Connection,
    song_uuid: &str,
    slides: &[crate::domain::SongSlideInput],
) -> AppResult<()> {
    conn.execute(
        "DELETE FROM cancion_diapositivas WHERE cancion_uuid = ?1",
        params![song_uuid],
    )?;
    for (idx, slide) in slides.iter().enumerate() {
        let slide_uuid = slide
            .uuid
            .clone()
            .filter(|u| !u.is_empty())
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let clean_text = strip_chords(&slide.text);
        let has_chords = slide
            .chord_text
            .as_deref()
            .map(has_chord_tokens)
            .unwrap_or_else(|| has_chord_tokens(&slide.text));
        let chord_text = if slide.chord_text.is_some() {
            slide.chord_text.clone()
        } else if has_chords {
            Some(slide.text.clone())
        } else {
            None
        };

        conn.execute(
            r#"
            INSERT INTO cancion_diapositivas
                (uuid, cancion_uuid, orden, seccion, texto, texto_acordes, tiene_acordes, duracion, mix_titulo, tono)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
            "#,
            params![
                slide_uuid,
                song_uuid,
                if slide.sort_order > 0 {
                    slide.sort_order
                } else {
                    (idx + 1) as i64
                },
                slide.section.trim(),
                clean_text,
                chord_text,
                has_chords as i64,
                slide.duration_seconds,
                slide.mix_title,
                slide.tone
            ],
        )?;
    }
    Ok(())
}

fn insert_new_song_row(
    conn: &Connection,
    song_uuid: &str,
    church_uuid: Option<&str>,
    actor: &User,
    input: &SongInput,
    effective_code: &str,
    alt_title: Option<&str>,
    album: Option<&str>,
    version_label: Option<&str>,
    version_group_uuid: Option<&str>,
    now: &str,
) -> AppResult<()> {
    conn.execute(
        r#"
        INSERT INTO canciones (
            uuid, iglesia_uuid, codigo, titulo, titulo_alternativo, tipo_cancion_uuid,
            genero_musical_uuid, idioma_uuid, tono_id, anio, album, etiqueta_version,
            grupo_version_uuid, numero, pagina, observaciones, es_mix, es_nota, borrador,
            visible, editable, eliminable, vigencia, dominio_publico, copyright, ccli_cancion,
            video_url, creado_por, fecha_creacion, modificado_por, fecha_modificacion,
            vistas, version, actualizado_en, estado_sincronizacion
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16,
            ?17, ?18, ?19, ?20, ?21, ?22, 1, ?23, ?24, ?25, ?26, ?27, ?28, ?27, ?28,
            0, 1, ?28, 'pending'
        )
        "#,
        params![
            song_uuid,
            church_uuid,
            effective_code,
            input.title.trim(),
            alt_title,
            input.song_type_uuid,
            input.music_genre_uuid,
            input.language_uuid,
            input.tone_id,
            input.year,
            album,
            version_label,
            version_group_uuid,
            input.number,
            input.page,
            input.notes,
            input.is_mix as i64,
            input.is_note as i64,
            input.is_draft as i64,
            input.visible as i64,
            input.editable as i64,
            input.deletable as i64,
            input.public_domain as i64,
            input.copyright,
            input.ccli_song,
            input.video_url,
            &actor.uuid,
            now
        ],
    )?;
    Ok(())
}

pub fn search_songs(conn: &Connection, actor: &User, filter: SongFilter) -> AppResult<Vec<SongSummary>> {
    let raw_query = filter
        .query
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let fts_query = raw_query.and_then(build_safe_fts_query);
    let normalized_query = raw_query
        .map(normalize_for_search)
        .filter(|s| !s.is_empty());

    let include_deleted = filter.include_deleted.unwrap_or(false) && actor.role.is_admin();
    let include_drafts = filter.include_drafts.unwrap_or(false) && actor.role.can_edit_songs();
    let favorites_only = filter.favorites_only.unwrap_or(false);

    let mut sql = String::from(
        r#"
        SELECT
            c.uuid, c.codigo, c.titulo, c.tipo_cancion_uuid, tc.nombre AS tipo_nombre,
            c.idioma_uuid, c.tono_id, t.nombre AS tono_nombre, c.numero, c.pagina,
            c.es_mix, c.es_nota, c.borrador, c.visible, c.vigencia, c.vistas, c.actualizado_en,
            EXISTS(SELECT 1 FROM cancion_favoritos cf WHERE cf.cancion_uuid = c.uuid AND cf.usuario_uuid = ?1) AS es_favorito,
            COALESCE((
                SELECT GROUP_CONCAT(a.nombre, ', ')
                FROM autores a INNER JOIN cancion_autores ca ON ca.autor_uuid = a.uuid
                WHERE ca.cancion_uuid = c.uuid
            ), '') AS autores_etiqueta,
            c.eliminado_en,
            ue.nombre_visible AS eliminado_por_nombre,
            tc.color AS tipo_color,
            c.titulo_alternativo,
            c.genero_musical_uuid,
            gm.nombre AS genero_nombre,
            c.anio,
            c.album,
            c.etiqueta_version,
            c.grupo_version_uuid,
            CASE
                WHEN c.grupo_version_uuid IS NOT NULL THEN (
                    SELECT COUNT(1) FROM canciones cv
                    WHERE cv.grupo_version_uuid = c.grupo_version_uuid AND cv.vigencia = 1
                )
                ELSE 1
            END AS total_versiones,
            EXISTS(SELECT 1 FROM cancion_medios_locales cml WHERE cml.cancion_uuid = c.uuid AND cml.tipo_medio = 'audio' AND cml.activo = 1 AND cml.vigencia = 1) AS tiene_audio,
            EXISTS(SELECT 1 FROM cancion_medios_locales cml WHERE cml.cancion_uuid = c.uuid AND cml.tipo_medio = 'video' AND cml.activo = 1 AND cml.vigencia = 1) AS tiene_video,
            (c.video_url IS NOT NULL AND TRIM(c.video_url) != '') AS tiene_youtube
        FROM canciones c
        LEFT JOIN tipos_cancion tc ON tc.uuid = c.tipo_cancion_uuid
        LEFT JOIN generos_musicales gm ON gm.uuid = c.genero_musical_uuid
        LEFT JOIN tonos t ON t.id = c.tono_id
        LEFT JOIN usuarios ue ON ue.uuid = c.eliminado_por
        "#,
    );

    if raw_query.is_some() {
        sql.push_str(" LEFT JOIN canciones_fts fts ON fts.cancion_uuid = c.uuid ");
    }

    sql.push_str(" WHERE 1=1 ");

    if !include_deleted {
        sql.push_str(" AND c.vigencia = 1 ");
    } else {
        sql.push_str(" AND c.vigencia = 0 ");
    }

    if !actor.role.is_admin() {
        sql.push_str(" AND (c.visible = 1 OR c.creado_por = ?1) ");
    }

    if !include_drafts {
        sql.push_str(" AND c.borrador = 0 ");
    } else if !actor.role.is_admin() {
        sql.push_str(" AND (c.borrador = 0 OR c.creado_por = ?1) ");
    }

    if favorites_only {
        sql.push_str(" AND EXISTS(SELECT 1 FROM cancion_favoritos cf WHERE cf.cancion_uuid = c.uuid AND cf.usuario_uuid = ?1) ");
    }

    let mut bind_values: Vec<rusqlite::types::Value> = vec![actor.uuid.clone().into()];

    if let Some(song_type) = filter.song_type_uuid.as_deref().filter(|s| !s.is_empty()) {
        bind_values.push(song_type.to_string().into());
        sql.push_str(&format!(" AND c.tipo_cancion_uuid = ?{} ", bind_values.len()));
    }
    if let Some(genre) = filter.music_genre_uuid.as_deref().filter(|s| !s.is_empty()) {
        bind_values.push(genre.to_string().into());
        sql.push_str(&format!(" AND c.genero_musical_uuid = ?{} ", bind_values.len()));
    }
    if let Some(lang) = filter.language_uuid.as_deref().filter(|s| !s.is_empty()) {
        bind_values.push(lang.to_string().into());
        sql.push_str(&format!(" AND c.idioma_uuid = ?{} ", bind_values.len()));
    }
    if let Some(tone_id) = filter.tone_id {
        bind_values.push(tone_id.into());
        sql.push_str(&format!(" AND c.tono_id = ?{} ", bind_values.len()));
    }
    if let Some(tag_uuid) = filter.tag_uuid.as_deref().filter(|s| !s.is_empty()) {
        bind_values.push(tag_uuid.to_string().into());
        sql.push_str(&format!(
            " AND EXISTS(SELECT 1 FROM cancion_etiquetas ce WHERE ce.cancion_uuid = c.uuid AND ce.etiqueta_uuid = ?{}) ",
            bind_values.len()
        ));
    }
    if let Some(raw_q) = raw_query {
        let search_field = filter
            .search_field
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("general");

        let norm_like = format!("%{}%", normalized_query.as_deref().unwrap_or_default());
        bind_values.push(norm_like.into());
        let norm_like_idx = bind_values.len();

        let raw_like = format!("%{}%", raw_q.to_lowercase());
        bind_values.push(raw_like.into());
        let raw_like_idx = bind_values.len();

        match search_field {
            "title" => {
                sql.push_str(&format!(
                    " AND ( \
                        COALESCE(fts.titulo, '') LIKE ?{norm_like_idx} \
                        OR lower(c.titulo) LIKE ?{raw_like_idx} \
                        OR lower(COALESCE(c.titulo_alternativo, '')) LIKE ?{raw_like_idx} \
                    ) "
                ));
            }
            "content" => {
                sql.push_str(&format!(
                    " AND ( \
                        COALESCE(fts.letra_normalizada, '') LIKE ?{norm_like_idx} \
                        OR EXISTS ( \
                            SELECT 1 FROM cancion_diapositivas d \
                            WHERE d.cancion_uuid = c.uuid \
                              AND (lower(d.texto) LIKE ?{raw_like_idx} OR lower(COALESCE(d.texto_acordes, '')) LIKE ?{raw_like_idx}) \
                        ) \
                    ) "
                ));
            }
            "type" => {
                sql.push_str(&format!(
                    " AND ( \
                        lower(COALESCE(tc.nombre, '')) LIKE ?{raw_like_idx} \
                        OR lower(COALESCE(gm.nombre, '')) LIKE ?{raw_like_idx} \
                    ) "
                ));
            }
            "author" => {
                sql.push_str(&format!(
                    " AND ( \
                        COALESCE(fts.autores, '') LIKE ?{norm_like_idx} \
                        OR EXISTS ( \
                            SELECT 1 FROM autores a \
                            INNER JOIN cancion_autores ca ON ca.autor_uuid = a.uuid \
                            WHERE ca.cancion_uuid = c.uuid AND lower(a.nombre) LIKE ?{raw_like_idx} \
                        ) \
                    ) "
                ));
            }
            "reference" => {
                sql.push_str(&format!(
                    " AND ( \
                        COALESCE(fts.numero, '') LIKE ?{norm_like_idx} \
                        OR lower(COALESCE(c.codigo, '')) LIKE ?{raw_like_idx} \
                        OR (NOT EXISTS (SELECT 1 FROM cancion_fuentes cf_any WHERE cf_any.cancion_uuid = c.uuid) \
                            AND (lower(COALESCE(c.numero, '')) LIKE ?{raw_like_idx} \
                                 OR lower(COALESCE(c.pagina, '')) LIKE ?{raw_like_idx})) \
                        OR EXISTS ( \
                            SELECT 1 FROM cancion_fuentes cf \
                            WHERE cf.cancion_uuid = c.uuid \
                              AND lower(cf.texto_busqueda) LIKE ?{raw_like_idx} \
                        ) \
                    ) "
                ));
            }
            "tag" => {
                sql.push_str(&format!(
                    " AND EXISTS ( \
                        SELECT 1 FROM cancion_etiquetas ce \
                        INNER JOIN etiquetas e ON e.uuid = ce.etiqueta_uuid \
                        WHERE ce.cancion_uuid = c.uuid AND lower(e.nombre) LIKE ?{raw_like_idx} \
                    ) "
                ));
            }
            _ => {
                // "general" (default): matches title, authors, references, type/genre, and tags — excludes slide lyrics content
                sql.push_str(&format!(
                    " AND ( \
                        COALESCE(fts.titulo, '') LIKE ?{norm_like_idx} \
                        OR lower(c.titulo) LIKE ?{raw_like_idx} \
                        OR lower(COALESCE(c.titulo_alternativo, '')) LIKE ?{raw_like_idx} \
                        OR COALESCE(fts.autores, '') LIKE ?{norm_like_idx} \
                        OR COALESCE(fts.numero, '') LIKE ?{norm_like_idx} \
                        OR lower(COALESCE(c.codigo, '')) LIKE ?{raw_like_idx} \
                        OR (NOT EXISTS (SELECT 1 FROM cancion_fuentes cf_any WHERE cf_any.cancion_uuid = c.uuid) \
                            AND (lower(COALESCE(c.numero, '')) LIKE ?{raw_like_idx} \
                                 OR lower(COALESCE(c.pagina, '')) LIKE ?{raw_like_idx})) \
                        OR lower(COALESCE(tc.nombre, '')) LIKE ?{raw_like_idx} \
                        OR lower(COALESCE(gm.nombre, '')) LIKE ?{raw_like_idx} \
                        OR EXISTS ( \
                            SELECT 1 FROM cancion_etiquetas ce \
                            INNER JOIN etiquetas e ON e.uuid = ce.etiqueta_uuid \
                            WHERE ce.cancion_uuid = c.uuid AND lower(e.nombre) LIKE ?{raw_like_idx} \
                        ) \
                        OR EXISTS ( \
                            SELECT 1 FROM cancion_fuentes cf \
                            WHERE cf.cancion_uuid = c.uuid \
                              AND lower(cf.texto_busqueda) LIKE ?{raw_like_idx} \
                        ) \
                    ) "
                ));
            }
        }
        let _ = fts_query;
    }

    sql.push_str(" ORDER BY c.titulo COLLATE NOCASE ASC LIMIT 500 ");

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(bind_values.iter()), |row| {
            Ok(SongSummary {
                uuid: row.get(0)?,
                code: row.get(1)?,
                title: row.get(2)?,
                song_type_uuid: row.get(3)?,
                song_type_name: row.get(4)?,
                language_uuid: row.get(5)?,
                tone_id: row.get(6)?,
                tone_name: row.get(7)?,
                number: row.get(8)?,
                page: row.get(9)?,
                is_mix: row.get::<_, i64>(10)? != 0,
                is_note: row.get::<_, i64>(11)? != 0,
                is_draft: row.get::<_, i64>(12)? != 0,
                visible: row.get::<_, i64>(13)? != 0,
                active: row.get::<_, i64>(14)? != 0,
                views: row.get(15)?,
                updated_at: row.get(16)?,
                is_favorite: row.get::<_, i64>(17)? != 0,
                authors_label: row.get(18)?,
                source_subtitle: None,
                deleted_at: row.get(19)?,
                deleted_by_name: row.get(20)?,
                song_type_color: row.get(21)?,
                alt_title: row.get(22)?,
                music_genre_uuid: row.get(23)?,
                music_genre_name: row.get(24)?,
                year: row.get(25)?,
                album: row.get(26)?,
                version_label: row.get(27)?,
                version_group_uuid: row.get(28)?,
                version_count: row.get(29)?,
                has_audio: row.get::<_, i64>(30)? != 0,
                has_video: row.get::<_, i64>(31)? != 0,
                has_youtube: row.get::<_, i64>(32)? != 0,
                tags: Vec::new(),
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut result = Vec::with_capacity(rows.len());
    for mut item in rows {
        item.tags = get_song_tags(conn, &item.uuid)?;
        item.source_subtitle =
            crate::services::source_service::get_song_primary_subtitle(conn, &item.uuid)?;
        result.push(item);
    }

    Ok(result)
}

pub fn get_song_by_uuid(conn: &Connection, actor: &User, song_uuid: &str) -> AppResult<Song> {
    let include_audit = actor.role.is_admin();
    let mut song: Song = conn
        .query_row(
            r#"
            SELECT
                c.uuid, c.codigo, c.titulo, c.tipo_cancion_uuid, tc.nombre,
                c.idioma_uuid, i.nombre, c.tono_id, t.nombre, c.numero, c.pagina, c.observaciones,
                c.es_mix, c.es_nota, c.borrador, c.visible, c.editable, c.eliminable, c.vigencia,
                c.dominio_publico, c.copyright, c.ccli_cancion, c.video_url,
                c.creado_por, c.fecha_creacion, c.modificado_por, c.fecha_modificacion,
                c.vistas, c.version, c.actualizado_en, c.estado_sincronizacion,
                EXISTS(SELECT 1 FROM cancion_favoritos cf WHERE cf.cancion_uuid = c.uuid AND cf.usuario_uuid = ?2),
                uc.nombre_visible, um.nombre_visible, ud.nombre_visible, c.eliminado_en,
                c.titulo_alternativo, c.genero_musical_uuid, gm.nombre,
                c.anio, c.album, c.etiqueta_version, c.grupo_version_uuid
            FROM canciones c
            LEFT JOIN tipos_cancion tc ON tc.uuid = c.tipo_cancion_uuid
            LEFT JOIN generos_musicales gm ON gm.uuid = c.genero_musical_uuid
            LEFT JOIN idiomas i ON i.uuid = c.idioma_uuid
            LEFT JOIN tonos t ON t.id = c.tono_id
            LEFT JOIN usuarios uc ON uc.uuid = c.creado_por
            LEFT JOIN usuarios um ON um.uuid = c.modificado_por
            LEFT JOIN usuarios ud ON ud.uuid = c.eliminado_por
            WHERE c.uuid = ?1
            "#,
            params![song_uuid, &actor.uuid],
            |row| {
                let created_by_name: Option<String> = row.get(32)?;
                let modified_by_name: Option<String> = row.get(33)?;
                let deleted_by_name: Option<String> = row.get(34)?;
                let deleted_at: Option<String> = row.get(35)?;
                Ok(Song {
                    uuid: row.get(0)?,
                    code: row.get(1)?,
                    title: row.get(2)?,
                    alt_title: row.get(36)?,
                    song_type_uuid: row.get(3)?,
                    song_type_name: row.get(4)?,
                    music_genre_uuid: row.get(37)?,
                    music_genre_name: row.get(38)?,
                    language_uuid: row.get(5)?,
                    language_name: row.get(6)?,
                    tone_id: row.get(7)?,
                    tone_name: row.get(8)?,
                    year: row.get(39)?,
                    album: row.get(40)?,
                    version_label: row.get(41)?,
                    version_group_uuid: row.get(42)?,
                    related_versions: Vec::new(),
                    number: row.get(9)?,
                    page: row.get(10)?,
                    notes: row.get(11)?,
                    is_mix: row.get::<_, i64>(12)? != 0,
                    is_note: row.get::<_, i64>(13)? != 0,
                    is_draft: row.get::<_, i64>(14)? != 0,
                    visible: row.get::<_, i64>(15)? != 0,
                    editable: row.get::<_, i64>(16)? != 0,
                    deletable: row.get::<_, i64>(17)? != 0,
                    active: row.get::<_, i64>(18)? != 0,
                    public_domain: row.get::<_, i64>(19)? != 0,
                    copyright: row.get(20)?,
                    ccli_song: row.get(21)?,
                    video_url: row.get(22)?,
                    created_by: if include_audit { row.get(23)? } else { None },
                    created_by_name: if include_audit { created_by_name } else { None },
                    created_at: row.get(24)?,
                    modified_by: if include_audit { row.get(25)? } else { None },
                    modified_by_name: if include_audit { modified_by_name } else { None },
                    modified_at: row.get(26)?,
                    deleted_by_name: if include_audit { deleted_by_name } else { None },
                    deleted_at: if include_audit { deleted_at } else { None },
                    views: row.get(27)?,
                    version: row.get(28)?,
                    updated_at: row.get(29)?,
                    sync_status: row.get(30)?,
                    is_favorite: row.get::<_, i64>(31)? != 0,
                    authors: Vec::new(),
                    tags: Vec::new(),
                    slides: Vec::new(),
                    local_media: Vec::new(),
                    source_subtitle: None,
                    cover_source_subtitle: None,
                    sources: Vec::new(),
                })
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Song not found.".to_string()))?;

    song.authors = get_song_authors(conn, song_uuid)?;
    song.tags = get_song_tags(conn, song_uuid)?;
    song.slides = get_song_slides(conn, song_uuid)?;
    song.local_media = get_song_local_media(conn, song_uuid)?;
    song.sources = crate::services::source_service::get_song_source_links(conn, song_uuid)?;
    song.source_subtitle =
        crate::services::source_service::get_song_primary_subtitle(conn, song_uuid)?;
    song.cover_source_subtitle =
        crate::services::source_service::get_song_cover_subtitle(conn, song_uuid)?;
    song.related_versions =
        get_related_song_versions(conn, &song.uuid, song.version_group_uuid.as_deref())?;

    Ok(song)
}

fn get_related_song_versions(
    conn: &Connection,
    song_uuid: &str,
    version_group_uuid: Option<&str>,
) -> AppResult<Vec<RelatedSongVersion>> {
    let Some(group_uuid) = version_group_uuid.filter(|g| !g.trim().is_empty()) else {
        return Ok(Vec::new());
    };
    let mut stmt = conn.prepare(
        r#"
        SELECT c.uuid, c.titulo, c.etiqueta_version, t.nombre, c.anio, c.album
        FROM canciones c
        LEFT JOIN tonos t ON t.id = c.tono_id
        WHERE c.grupo_version_uuid = ?1
          AND c.uuid != ?2
          AND c.vigencia = 1
        ORDER BY COALESCE(c.etiqueta_version, c.titulo) COLLATE NOCASE ASC
        "#,
    )?;
    let list = stmt
        .query_map(params![group_uuid, song_uuid], |row| {
            Ok(RelatedSongVersion {
                uuid: row.get(0)?,
                title: row.get(1)?,
                version_label: row.get(2)?,
                tone_name: row.get(3)?,
                year: row.get(4)?,
                album: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

fn get_song_authors(conn: &Connection, song_uuid: &str) -> AppResult<Vec<Author>> {
    let mut stmt = conn.prepare(
        "SELECT a.uuid, a.nombre, a.activo, a.actualizado_en FROM autores a INNER JOIN cancion_autores ca ON ca.autor_uuid = a.uuid WHERE ca.cancion_uuid = ?1 ORDER BY a.nombre ASC",
    )?;
    let list = stmt
        .query_map(params![song_uuid], |row| {
            Ok(Author {
                uuid: row.get(0)?,
                name: row.get(1)?,
                active: row.get::<_, i64>(2)? != 0,
                song_count: 0,
                deleted_at: None,
                deleted_by_name: None,
                updated_at: row.get(3)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

fn get_song_tags(conn: &Connection, song_uuid: &str) -> AppResult<Vec<Tag>> {
    let mut stmt = conn.prepare(
        "SELECT e.uuid, e.nombre, e.color, e.activo, e.actualizado_en FROM etiquetas e INNER JOIN cancion_etiquetas ce ON ce.etiqueta_uuid = e.uuid WHERE ce.cancion_uuid = ?1 AND e.vigencia = 1 ORDER BY e.nombre ASC",
    )?;
    let list = stmt
        .query_map(params![song_uuid], |row| {
            Ok(Tag {
                uuid: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                active: row.get::<_, i64>(3)? != 0,
                song_count: 0,
                deleted_at: None,
                deleted_by_name: None,
                updated_at: row.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

fn get_song_slides(conn: &Connection, song_uuid: &str) -> AppResult<Vec<SongSlide>> {
    let mut stmt = conn.prepare(
        "SELECT uuid, cancion_uuid, orden, seccion, texto, texto_acordes, tiene_acordes, duracion, mix_titulo, tono FROM cancion_diapositivas WHERE cancion_uuid = ?1 ORDER BY orden ASC",
    )?;
    let list = stmt
        .query_map(params![song_uuid], |row| {
            Ok(SongSlide {
                uuid: row.get(0)?,
                song_uuid: row.get(1)?,
                sort_order: row.get(2)?,
                section: row.get(3)?,
                text: row.get(4)?,
                chord_text: row.get(5)?,
                has_chords: row.get::<_, i64>(6)? != 0,
                duration_seconds: row.get(7)?,
                mix_title: row.get(8)?,
                tone: row.get(9)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

fn get_song_local_media(conn: &Connection, song_uuid: &str) -> AppResult<Vec<SongLocalMedia>> {
    let mut stmt = conn.prepare(
        "SELECT id, cancion_uuid, tipo_medio, nombre, ruta_relativa, nombre_archivo_original, tamano_bytes, sincronizar_nube, actualizado_en FROM cancion_medios_locales WHERE cancion_uuid = ?1 AND activo = 1 AND vigencia = 1",
    )?;
    let list = stmt
        .query_map(params![song_uuid], |row| {
            Ok(SongLocalMedia {
                id: row.get(0)?,
                song_uuid: row.get(1)?,
                media_type: row.get(2)?,
                display_name: row.get(3)?,
                relative_path: row.get(4)?,
                original_filename: row.get(5)?,
                size_bytes: row.get(6)?,
                sync_to_cloud: row.get::<_, i64>(7)? != 0,
                updated_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn soft_delete_song(conn: &Connection, actor: &User, song_uuid: &str) -> AppResult<()> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Insufficient permissions to delete songs.".into(),
        ));
    }
    let perm: Option<(i64, Option<String>)> = conn
        .query_row(
            "SELECT eliminable, creado_por FROM canciones WHERE uuid = ?1",
            params![song_uuid],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    let (deletable, created_by) =
        perm.ok_or_else(|| AppError::NotFound("Song not found.".into()))?;
    let is_creator = created_by.as_deref() == Some(actor.uuid.as_str());
    if !actor.role.is_admin() && deletable == 0 && !is_creator {
        return Err(AppError::Forbidden(
            "This song cannot be deleted by your role.".into(),
        ));
    }
    let title: String = conn
        .query_row(
            "SELECT titulo FROM canciones WHERE uuid = ?1",
            params![song_uuid],
            |row| row.get(0),
        )
        .unwrap_or_else(|_| song_uuid.to_string());
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE canciones SET vigencia = 0, eliminado_en = ?2, eliminado_por = ?3, modificado_por = ?3, fecha_modificacion = ?2, actualizado_en = ?2, estado_sincronizacion = 'pending' WHERE uuid = ?1",
        params![song_uuid, now, &actor.uuid],
    )?;
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "eliminar_logico",
        "cancion",
        song_uuid,
        &title,
        None,
    );
    Ok(())
}

pub fn restore_song(conn: &Connection, actor: &User, song_uuid: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can restore songs from trash.".into(),
        ));
    }
    let title: String = conn
        .query_row(
            "SELECT titulo FROM canciones WHERE uuid = ?1",
            params![song_uuid],
            |row| row.get(0),
        )
        .unwrap_or_else(|_| song_uuid.to_string());
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE canciones SET vigencia = 1, eliminado_en = NULL, eliminado_por = NULL, modificado_por = ?3, fecha_modificacion = ?2, actualizado_en = ?2, estado_sincronizacion = 'pending' WHERE uuid = ?1",
        params![song_uuid, now, &actor.uuid],
    )?;
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "restaurar",
        "cancion",
        song_uuid,
        &title,
        None,
    );
    Ok(())
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SongVersionSummary {
    pub uuid: String,
    pub song_uuid: String,
    pub version: i64,
    pub title: String,
    pub code: Option<String>,
    pub summary: Option<String>,
    pub user_uuid: Option<String>,
    pub user_display_name: String,
    pub created_at: String,
}

const MAX_SONG_VERSION_HISTORY: i64 = 10;

fn record_song_version_snapshot(
    conn: &Connection,
    actor: &User,
    song: &Song,
    summary: &str,
) -> AppResult<()> {
    let snapshot_json = serde_json::to_string(song)
        .map_err(|e| AppError::Internal(format!("No se pudo serializar versión de canción: {e}")))?;
    let version_uuid = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        INSERT INTO cancion_versiones (
            uuid, cancion_uuid, version, titulo, codigo, snapshot_json,
            resumen_cambio, usuario_uuid, usuario_nombre, creado_en
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
        "#,
        params![
            version_uuid,
            song.uuid,
            song.version,
            song.title,
            song.code,
            snapshot_json,
            summary,
            actor.uuid,
            actor.display_name,
            now
        ],
    )?;
    conn.execute(
        r#"
        DELETE FROM cancion_versiones
        WHERE cancion_uuid = ?1
          AND uuid NOT IN (
            SELECT uuid
            FROM cancion_versiones
            WHERE cancion_uuid = ?1
            ORDER BY version DESC, creado_en DESC
            LIMIT ?2
          )
        "#,
        params![song.uuid, MAX_SONG_VERSION_HISTORY],
    )?;
    Ok(())
}

pub fn list_song_versions(conn: &Connection, song_uuid: &str) -> AppResult<Vec<SongVersionSummary>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, cancion_uuid, version, titulo, codigo, resumen_cambio,
               usuario_uuid, usuario_nombre, creado_en
        FROM cancion_versiones
        WHERE cancion_uuid = ?1
        ORDER BY version DESC, creado_en DESC
        LIMIT ?2
        "#,
    )?;
    let rows = stmt
        .query_map(params![song_uuid, MAX_SONG_VERSION_HISTORY], |row| {
            Ok(SongVersionSummary {
                uuid: row.get(0)?,
                song_uuid: row.get(1)?,
                version: row.get(2)?,
                title: row.get(3)?,
                code: row.get(4)?,
                summary: row.get(5)?,
                user_uuid: row.get(6)?,
                user_display_name: row.get(7)?,
                created_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn get_song_version_snapshot(
    conn: &Connection,
    song_uuid: &str,
    version_uuid: &str,
) -> AppResult<Song> {
    let snapshot_json: String = conn
        .query_row(
            "SELECT snapshot_json FROM cancion_versiones WHERE uuid = ?1 AND cancion_uuid = ?2",
            params![version_uuid, song_uuid],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Versión de canción no encontrada.".into()))?;

    let snapshot: Song = serde_json::from_str(&snapshot_json)
        .map_err(|e| AppError::Internal(format!("Snapshot de versión inválido: {e}")))?;
    Ok(snapshot)
}

pub fn restore_song_version(
    conn: &Connection,
    actor: &User,
    song_uuid: &str,
    version_uuid: &str,
) -> AppResult<Song> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Solo Editores y Administradores pueden restaurar versiones de canciones.".into(),
        ));
    }
    let (ver_num, snapshot_json): (i64, String) = conn
        .query_row(
            "SELECT version, snapshot_json FROM cancion_versiones WHERE uuid = ?1 AND cancion_uuid = ?2",
            params![version_uuid, song_uuid],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Versión de canción no encontrada.".into()))?;

    let snapshot: Song = serde_json::from_str(&snapshot_json)
        .map_err(|e| AppError::Internal(format!("Snapshot de versión inválido: {e}")))?;

    let restored_input = SongInput {
        uuid: Some(song_uuid.to_string()),
        code: snapshot.code,
        title: snapshot.title,
        alt_title: snapshot.alt_title,
        song_type_uuid: snapshot.song_type_uuid,
        music_genre_uuid: snapshot.music_genre_uuid,
        language_uuid: snapshot.language_uuid,
        tone_id: snapshot.tone_id,
        year: snapshot.year,
        album: snapshot.album,
        version_label: snapshot.version_label,
        version_group_uuid: snapshot.version_group_uuid,
        linked_version_song_uuid: None,
        number: snapshot.number,
        page: snapshot.page,
        notes: snapshot.notes,
        is_mix: snapshot.is_mix,
        is_note: snapshot.is_note,
        is_draft: snapshot.is_draft,
        visible: snapshot.visible,
        editable: snapshot.editable,
        deletable: snapshot.deletable,
        public_domain: snapshot.public_domain,
        copyright: snapshot.copyright,
        ccli_song: snapshot.ccli_song,
        video_url: snapshot.video_url,
        author_names: snapshot.authors.into_iter().map(|a| a.name).collect(),
        tag_uuids: snapshot.tags.into_iter().map(|t| t.uuid).collect(),
        slides: snapshot
            .slides
            .into_iter()
            .map(|s| crate::domain::SongSlideInput {
                uuid: Some(s.uuid),
                sort_order: s.sort_order,
                section: s.section,
                text: s.text,
                chord_text: s.chord_text,
                duration_seconds: s.duration_seconds,
                mix_title: s.mix_title,
                tone: s.tone,
            })
            .collect(),
        sources: None,
    };

    let restored = upsert_song(conn, actor, restored_input)?;
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "restaurar_version",
        "cancion",
        &restored.uuid,
        &restored.title,
        Some(&format!("Restaurada desde versión v{ver_num} a v{}", restored.version)),
    );
    Ok(restored)
}

/// Password-protected hard delete exclusively for Administrators when a song must be
/// permanently removed due to licensing / copyright compliance.
pub fn hard_delete_song_for_license(
    conn: &Connection,
    actor: &User,
    song_uuid: &str,
    admin_password: &str,
    reason: &str,
    media_dir: &std::path::Path,
    logs_dir: &std::path::Path,
) -> AppResult<()> {
    crate::services::audit_service::verify_admin_password(conn, actor, admin_password)?;
    let clean_reason = reason.trim();
    if clean_reason.is_empty() {
        return Err(AppError::Validation(
            "Debes indicar el motivo de licencia para la eliminación definitiva.".into(),
        ));
    }

    let title: String = conn
        .query_row(
            "SELECT titulo FROM canciones WHERE uuid = ?1",
            params![song_uuid],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Canción no encontrada.".into()))?;

    let media_paths: Vec<String> = {
        let mut stmt = conn.prepare(
            "SELECT ruta_relativa FROM cancion_medios_locales WHERE cancion_uuid = ?1",
        )?;
        let rows = stmt
            .query_map(params![song_uuid], |row| row.get(0))?
            .collect::<Result<Vec<String>, _>>()?;
        rows
    };

    conn.execute_batch("SAVEPOINT hard_delete_song_tx;")?;
    let tx_res: AppResult<()> = (|| {
        conn.execute(
            "DELETE FROM canciones_fts WHERE cancion_uuid = ?1",
            params![song_uuid],
        )?;
        conn.execute(
            "DELETE FROM cancion_favoritos WHERE cancion_uuid = ?1",
            params![song_uuid],
        )?;
        conn.execute(
            "DELETE FROM cancion_medios_locales WHERE cancion_uuid = ?1",
            params![song_uuid],
        )?;
        conn.execute(
            "DELETE FROM cancion_versiones WHERE cancion_uuid = ?1",
            params![song_uuid],
        )?;
        conn.execute(
            "DELETE FROM canciones WHERE uuid = ?1",
            params![song_uuid],
        )?;
        Ok(())
    })();

    match tx_res {
        Ok(()) => {
            conn.execute_batch("RELEASE SAVEPOINT hard_delete_song_tx;")?;
        }
        Err(err) => {
            let _ = conn.execute_batch(
                "ROLLBACK TO SAVEPOINT hard_delete_song_tx; RELEASE SAVEPOINT hard_delete_song_tx;",
            );
            return Err(err);
        }
    }

    for rel in media_paths {
        crate::media::cleanup_unreferenced_media_file(conn, media_dir, &rel);
    }

    let detail = format!("Eliminación definitiva por licencia. Motivo: {clean_reason}");
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "eliminar_licencia",
        "cancion",
        song_uuid,
        &title,
        Some(&detail),
    );
    let _ = crate::services::log_service::append_log(
        logs_dir,
        "AUDIT",
        "license",
        &format!(
            "{} eliminó definitivamente la canción '{}' ({}): {}",
            actor.display_name, title, song_uuid, clean_reason
        ),
    );
    Ok(())
}

pub fn toggle_song_favorite(conn: &Connection, actor: &User, song_uuid: &str) -> AppResult<bool> {
    let exists: i64 = conn.query_row(
        "SELECT COUNT(1) FROM cancion_favoritos WHERE usuario_uuid = ?1 AND cancion_uuid = ?2",
        params![&actor.uuid, song_uuid],
        |row| row.get(0),
    )?;
    if exists > 0 {
        conn.execute(
            "DELETE FROM cancion_favoritos WHERE usuario_uuid = ?1 AND cancion_uuid = ?2",
            params![&actor.uuid, song_uuid],
        )?;
        Ok(false)
    } else {
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO cancion_favoritos (usuario_uuid, cancion_uuid, creado_en) VALUES (?1, ?2, ?3)",
            params![&actor.uuid, song_uuid, now],
        )?;
        Ok(true)
    }
}

pub fn record_song_view(conn: &Connection, song_uuid: &str) -> AppResult<()> {
    conn.execute(
        "UPDATE canciones SET vistas = vistas + 1 WHERE uuid = ?1",
        params![song_uuid],
    )?;
    Ok(())
}

pub fn save_slide_timings(
    conn: &Connection,
    actor: &User,
    song_uuid: &str,
    timings: Vec<(String, f64)>,
) -> AppResult<()> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Only Editors and Administrators can save slide timings.".into(),
        ));
    }
    for (slide_uuid, duration) in timings {
        conn.execute(
            "UPDATE cancion_diapositivas SET duracion = ?1 WHERE uuid = ?2 AND cancion_uuid = ?3",
            params![duration.max(0.5), slide_uuid, song_uuid],
        )?;
    }
    Ok(())
}
