use crate::db::index_bible_from_json_with_overrides;
use crate::db::text_normalizer::build_safe_fts_query;
use crate::error::{AppError, AppResult};
use crate::models::{BibleBook, BibleFavorite, BibleVerse, BibleVersion, User};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::fs;
use std::path::Path;
use uuid::Uuid;

pub fn list_bibles(conn: &Connection, include_inactive: bool) -> AppResult<Vec<BibleVersion>> {
    let sql = if include_inactive {
        "SELECT codigo, nombre, idioma_nombre, ruta_json_local, formato, tiene_titulos, es_dominio_publico, atribucion, aviso_copyright, activa, actualizado_en FROM biblias ORDER BY nombre ASC"
    } else {
        "SELECT codigo, nombre, idioma_nombre, ruta_json_local, formato, tiene_titulos, es_dominio_publico, atribucion, aviso_copyright, activa, actualizado_en FROM biblias WHERE activa = 1 ORDER BY nombre ASC"
    };
    let mut stmt = conn.prepare(sql)?;
    let list = stmt
        .query_map([], |row| {
            Ok(BibleVersion {
                code: row.get(0)?,
                name: row.get(1)?,
                language_name: row.get(2)?,
                local_json_path: row.get(3)?,
                format: row.get(4)?,
                has_titles: row.get::<_, i64>(5)? != 0,
                is_public_domain: row.get::<_, i64>(6)? != 0,
                attribution: row.get(7)?,
                copyright_notice: row.get(8)?,
                active: row.get::<_, i64>(9)? != 0,
                updated_at: row.get(10)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn list_bible_books(conn: &Connection, bible_code: &str) -> AppResult<Vec<BibleBook>> {
    let mut stmt = conn.prepare(
        "SELECT id, biblia_codigo, libro_indice, nombre, testamento, total_capitulos FROM biblia_libros WHERE biblia_codigo = ?1 ORDER BY libro_indice ASC",
    )?;
    let list = stmt
        .query_map(params![bible_code], |row| {
            Ok(BibleBook {
                id: row.get(0)?,
                bible_code: row.get(1)?,
                book_index: row.get(2)?,
                name: row.get(3)?,
                testament: row.get(4)?,
                total_chapters: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn get_chapter_verses(
    conn: &Connection,
    bible_code: &str,
    book_index: i64,
    chapter: i64,
) -> AppResult<Vec<BibleVerse>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT id, biblia_codigo, libro_indice, libro_nombre, capitulo, versiculo, titulo_seccion, texto
        FROM biblia_versiculos
        WHERE biblia_codigo = ?1 AND libro_indice = ?2 AND capitulo = ?3
        ORDER BY versiculo ASC
        "#,
    )?;
    let list = stmt
        .query_map(params![bible_code, book_index, chapter], |row| {
            Ok(BibleVerse {
                id: row.get(0)?,
                bible_code: row.get(1)?,
                book_index: row.get(2)?,
                book_name: row.get(3)?,
                chapter: row.get(4)?,
                verse: row.get(5)?,
                section_title: row.get(6)?,
                text: row.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn search_bible_verses(
    conn: &Connection,
    bible_code: &str,
    raw_query: &str,
    limit: i64,
) -> AppResult<Vec<BibleVerse>> {
    let Some(fts_query) = build_safe_fts_query(raw_query) else {
        return Ok(Vec::new());
    };
    let mut stmt = conn.prepare(
        r#"
        SELECT v.id, v.biblia_codigo, v.libro_indice, v.libro_nombre, v.capitulo, v.versiculo, v.titulo_seccion, v.texto
        FROM biblia_versiculos_fts fts
        INNER JOIN biblia_versiculos v
            ON v.biblia_codigo = fts.biblia_codigo
           AND v.libro_indice = fts.libro_indice
           AND v.capitulo = fts.capitulo
           AND v.versiculo = fts.versiculo
        WHERE fts.biblia_codigo = ?1 AND biblia_versiculos_fts MATCH ?2
        LIMIT ?3
        "#,
    )?;
    let list = stmt
        .query_map(params![bible_code, fts_query, limit.clamp(1, 200)], |row| {
            Ok(BibleVerse {
                id: row.get(0)?,
                bible_code: row.get(1)?,
                book_index: row.get(2)?,
                book_name: row.get(3)?,
                chapter: row.get(4)?,
                verse: row.get(5)?,
                section_title: row.get(6)?,
                text: row.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

/// Admin-only: imports a local Bible JSON file, copies it to `app_data_dir/bibles/`,
/// and indexes it into SQLite + FTS5 via `BibleAdapterRegistry`.
pub fn import_bible_file(
    conn: &Connection,
    actor: &User,
    source_path: &Path,
    bibles_dir: &Path,
) -> AppResult<String> {
    import_bible_file_with_metadata(conn, actor, source_path, bibles_dir, None, None)
}

pub fn import_bible_file_with_metadata(
    conn: &Connection,
    actor: &User,
    source_path: &Path,
    bibles_dir: &Path,
    custom_name: Option<&str>,
    custom_code: Option<&str>,
) -> AppResult<String> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can import Bible JSON files.".to_string(),
        ));
    }
    let raw_json = fs::read_to_string(source_path)?;
    let fallback_code = custom_code
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_uppercase())
        .or_else(|| {
            source_path
                .file_stem()
                .and_then(|s| s.to_str())
                .map(|s| s.to_uppercase())
        });

    fs::create_dir_all(bibles_dir)?;
    let code = index_bible_from_json_with_overrides(
        conn,
        &raw_json,
        fallback_code.as_deref(),
        custom_code,
        custom_name,
        None,
    )?;
    let stored_path = bibles_dir.join(format!("{code}.json"));
    fs::write(&stored_path, &raw_json)?;

    conn.execute(
        "UPDATE biblias SET ruta_json_local = ?1 WHERE codigo = ?2",
        params![stored_path.to_string_lossy().to_string(), &code],
    )?;

    Ok(code)
}

pub fn get_bible_by_code(conn: &Connection, code: &str) -> AppResult<BibleVersion> {
    conn.query_row(
        "SELECT codigo, nombre, idioma_nombre, ruta_json_local, formato, tiene_titulos, es_dominio_publico, atribucion, aviso_copyright, activa, actualizado_en FROM biblias WHERE codigo = ?1",
        params![code],
        |row| {
            Ok(BibleVersion {
                code: row.get(0)?,
                name: row.get(1)?,
                language_name: row.get(2)?,
                local_json_path: row.get(3)?,
                format: row.get(4)?,
                has_titles: row.get::<_, i64>(5)? != 0,
                is_public_domain: row.get::<_, i64>(6)? != 0,
                attribution: row.get(7)?,
                copyright_notice: row.get(8)?,
                active: row.get::<_, i64>(9)? != 0,
                updated_at: row.get(10)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Biblia '{code}' no encontrada.")))
}

/// Admin-only: updates a Bible version's metadata (name, code, language, attribution, copyright, active).
pub fn update_bible_metadata(
    conn: &Connection,
    actor: &User,
    original_code: &str,
    new_code: &str,
    new_name: &str,
    language_name: Option<&str>,
    attribution: Option<&str>,
    copyright_notice: Option<&str>,
    active: bool,
) -> AppResult<BibleVersion> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can edit Bible versions.".to_string(),
        ));
    }

    let existing = get_bible_by_code(conn, original_code)?;
    let clean_code = new_code.trim().to_uppercase();
    let clean_name = new_name.trim();
    if clean_code.is_empty() || clean_name.is_empty() {
        return Err(AppError::Validation(
            "El nombre y el código de la Biblia son obligatorios.".to_string(),
        ));
    }
    if original_code == "RV1909" && clean_code != "RV1909" {
        return Err(AppError::Validation(
            "El código de la Biblia base RV1909 no puede modificarse.".to_string(),
        ));
    }

    let clean_lang = language_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&existing.language_name)
        .to_string();
    let clean_attr = attribution
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);
    let clean_copy = copyright_notice
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);
    let now = Utc::now().to_rfc3339();

    if clean_code == original_code {
        conn.execute(
            r#"
            UPDATE biblias
            SET nombre = ?1, idioma_nombre = ?2, atribucion = ?3, aviso_copyright = ?4,
                activa = ?5, actualizado_en = ?6
            WHERE codigo = ?7
            "#,
            params![
                clean_name,
                clean_lang,
                clean_attr,
                clean_copy,
                active as i64,
                now,
                original_code
            ],
        )?;
    } else {
        let collision: i64 = conn.query_row(
            "SELECT COUNT(1) FROM biblias WHERE codigo = ?1",
            params![&clean_code],
            |row| row.get(0),
        )?;
        if collision > 0 {
            return Err(AppError::Validation(format!(
                "Ya existe una Biblia registrada con el código '{clean_code}'."
            )));
        }

        // Insert updated parent row first so FK constraints remain valid while moving child records
        conn.execute(
            r#"
            INSERT INTO biblias (
                codigo, nombre, idioma_nombre, ruta_json_local, formato,
                tiene_titulos, es_dominio_publico, atribucion, aviso_copyright, activa, actualizado_en
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
            "#,
            params![
                &clean_code,
                clean_name,
                clean_lang,
                existing.local_json_path,
                existing.format,
                existing.has_titles as i64,
                existing.is_public_domain as i64,
                clean_attr,
                clean_copy,
                active as i64,
                now
            ],
        )?;

        conn.execute(
            "UPDATE biblia_libros SET biblia_codigo = ?1 WHERE biblia_codigo = ?2",
            params![&clean_code, original_code],
        )?;
        conn.execute(
            "UPDATE biblia_versiculos SET biblia_codigo = ?1 WHERE biblia_codigo = ?2",
            params![&clean_code, original_code],
        )?;
        conn.execute(
            "UPDATE biblia_versiculos_fts SET biblia_codigo = ?1 WHERE biblia_codigo = ?2",
            params![&clean_code, original_code],
        )?;
        conn.execute(
            "UPDATE biblia_favoritos SET biblia_codigo = ?1 WHERE biblia_codigo = ?2",
            params![&clean_code, original_code],
        )?;
        conn.execute("DELETE FROM biblias WHERE codigo = ?1", params![original_code])?;
    }

    get_bible_by_code(conn, &clean_code)
}

pub fn set_bible_active(conn: &Connection, actor: &User, bible_code: &str, active: bool) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can activate or deactivate Bibles.".to_string(),
        ));
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE biblias SET activa = ?1, actualizado_en = ?2 WHERE codigo = ?3",
        params![active as i64, now, bible_code],
    )?;
    Ok(())
}

pub fn delete_bible(conn: &Connection, actor: &User, bible_code: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can delete Bible versions.".to_string(),
        ));
    }
    conn.execute("DELETE FROM biblia_versiculos_fts WHERE biblia_codigo = ?1", params![bible_code])?;
    conn.execute("DELETE FROM biblias WHERE codigo = ?1", params![bible_code])?;
    Ok(())
}

pub fn list_bible_favorites(conn: &Connection, actor: &User) -> AppResult<Vec<BibleFavorite>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, usuario_uuid, biblia_codigo, libro_indice, libro_nombre,
               capitulo_indice, capitulo, versiculo_indice, versiculo, extracto, creado_en
        FROM biblia_favoritos
        WHERE usuario_uuid = ?1
        ORDER BY creado_en DESC
        "#,
    )?;
    let list = stmt
        .query_map(params![&actor.uuid], |row| {
            Ok(BibleFavorite {
                uuid: row.get(0)?,
                user_uuid: row.get(1)?,
                bible_code: row.get(2)?,
                book_index: row.get(3)?,
                book_name: row.get(4)?,
                chapter_index: row.get(5)?,
                chapter: row.get(6)?,
                verse_index: row.get(7)?,
                verse: row.get(8)?,
                excerpt: row.get(9)?,
                created_at: row.get(10)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn add_bible_favorite(
    conn: &Connection,
    actor: &User,
    bible_code: &str,
    book_index: i64,
    book_name: &str,
    chapter: i64,
    verse: i64,
    excerpt: &str,
) -> AppResult<BibleFavorite> {
    let uuid = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        INSERT INTO biblia_favoritos (
            uuid, usuario_uuid, biblia_codigo, libro_indice, libro_nombre,
            capitulo_indice, capitulo, versiculo_indice, versiculo, extracto, creado_en, actualizado_en
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)
        "#,
        params![
            &uuid,
            &actor.uuid,
            bible_code,
            book_index,
            book_name,
            chapter - 1,
            chapter,
            verse - 1,
            verse,
            excerpt,
            &now
        ],
    )?;

    Ok(BibleFavorite {
        uuid,
        user_uuid: actor.uuid.clone(),
        bible_code: bible_code.to_string(),
        book_index,
        book_name: book_name.to_string(),
        chapter_index: chapter - 1,
        chapter,
        verse_index: verse - 1,
        verse,
        excerpt: excerpt.to_string(),
        created_at: now,
    })
}

pub fn remove_bible_favorite(conn: &Connection, actor: &User, favorite_uuid: &str) -> AppResult<()> {
    conn.execute(
        "DELETE FROM biblia_favoritos WHERE uuid = ?1 AND usuario_uuid = ?2",
        params![favorite_uuid, &actor.uuid],
    )?;
    Ok(())
}
