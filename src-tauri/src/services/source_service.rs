use crate::error::{AppError, AppResult};
use crate::models::{
    SongSource, SongSourceField, SongSourceInput, SongSourceLink, SongSourceLinkInput, User,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;
use uuid::Uuid;

pub const DEFAULT_HYMNAL_SOURCE_UUID: &str = "source-default-hymnal";
pub const DEFAULT_PAGE_FIELD_UUID: &str = "field-default-page";
pub const DEFAULT_NUMBER_FIELD_UUID: &str = "field-default-number";

/// Ensures `fuentes_cancion`, `fuente_campos`, and `cancion_fuentes` exist.
/// Does NOT seed any default physical hymnal source so each church creates only the sources it uses.
pub fn ensure_song_sources_tables_and_seed(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS fuentes_cancion (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL UNIQUE,
            tipo TEXT NOT NULL CHECK (tipo IN ('fisica', 'virtual')),
            url_base TEXT,
            activo INTEGER NOT NULL DEFAULT 1,
            eliminado INTEGER NOT NULL DEFAULT 0,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS fuente_campos (
            uuid TEXT PRIMARY KEY,
            fuente_uuid TEXT NOT NULL REFERENCES fuentes_cancion(uuid) ON DELETE CASCADE,
            nombre TEXT NOT NULL,
            abreviatura TEXT,
            tipo_dato TEXT NOT NULL CHECK (tipo_dato IN ('text', 'number', 'url')),
            orden INTEGER NOT NULL DEFAULT 0,
            es_buscable INTEGER NOT NULL DEFAULT 1,
            mostrar_en_listado INTEGER NOT NULL DEFAULT 1
        );

        CREATE INDEX IF NOT EXISTS idx_fuente_campos_fuente
            ON fuente_campos(fuente_uuid, orden);

        CREATE TABLE IF NOT EXISTS cancion_fuentes (
            uuid TEXT PRIMARY KEY,
            cancion_uuid TEXT NOT NULL REFERENCES canciones(uuid) ON DELETE CASCADE,
            fuente_uuid TEXT NOT NULL REFERENCES fuentes_cancion(uuid) ON DELETE CASCADE,
            es_principal INTEGER NOT NULL DEFAULT 0,
            valores_json TEXT NOT NULL DEFAULT '{}',
            texto_busqueda TEXT NOT NULL DEFAULT '',
            subtitulo_visible TEXT NOT NULL DEFAULT '',
            subtitulo_portada TEXT NOT NULL DEFAULT '',
            actualizado_en TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_cancion_fuentes_cancion
            ON cancion_fuentes(cancion_uuid);
        CREATE INDEX IF NOT EXISTS idx_cancion_fuentes_fuente
            ON cancion_fuentes(fuente_uuid);
        "#,
    )?;

    // Idempotent column additions for existing databases
    let _ = conn.execute(
        "ALTER TABLE cancion_fuentes ADD COLUMN subtitulo_portada TEXT NOT NULL DEFAULT ''",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE fuente_campos ADD COLUMN abreviatura TEXT",
        [],
    );

    let now = Utc::now().to_rfc3339();

    // Backfill existing songs that have legacy `pagina` or `numero` ONLY if a legacy default source already exists
    let default_exists: i64 = conn.query_row(
        "SELECT COUNT(1) FROM fuentes_cancion WHERE uuid = ?1",
        params![DEFAULT_HYMNAL_SOURCE_UUID],
        |r| r.get(0),
    )?;
    if default_exists > 0 {
        let fields = list_fields_for_source(conn, DEFAULT_HYMNAL_SOURCE_UUID)?;
        let mut stmt = conn.prepare(
            r#"
            SELECT c.uuid, c.pagina, c.numero
            FROM canciones c
            WHERE (coalesce(trim(c.pagina), '') != '' OR coalesce(trim(c.numero), '') != '')
              AND NOT EXISTS (
                SELECT 1 FROM cancion_fuentes cf WHERE cf.cancion_uuid = c.uuid
              )
            "#,
        )?;
        let rows = stmt
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, Option<String>>(1)?,
                    row.get::<_, Option<String>>(2)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;

        for (song_uuid, page, number) in rows {
            let mut map = HashMap::new();
            if let Some(p) = page.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
                map.insert(DEFAULT_PAGE_FIELD_UUID.to_string(), p);
            }
            if let Some(n) = number.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
                map.insert(DEFAULT_NUMBER_FIELD_UUID.to_string(), n);
            }
            if !map.is_empty() {
                let (search_text, list_subtitle, cover_subtitle) =
                    compute_field_projections(&fields, &map);
                let json = serde_json::to_string(&map).unwrap_or_else(|_| "{}".to_string());
                conn.execute(
                    r#"
                    INSERT INTO cancion_fuentes (
                        uuid, cancion_uuid, fuente_uuid, es_principal,
                        valores_json, texto_busqueda, subtitulo_visible, subtitulo_portada, actualizado_en
                    ) VALUES (?1, ?2, ?3, 1, ?4, ?5, ?6, ?7, ?8)
                    "#,
                    params![
                        Uuid::new_v4().to_string(),
                        song_uuid,
                        DEFAULT_HYMNAL_SOURCE_UUID,
                        json,
                        search_text,
                        list_subtitle,
                        cover_subtitle,
                        &now
                    ],
                )?;
            }
        }
    }

    // Recompute projections and FTS5 for all existing linked songs
    let mut existing_links_stmt = conn.prepare(
        "SELECT uuid, cancion_uuid, fuente_uuid, valores_json FROM cancion_fuentes",
    )?;
    let existing_links = existing_links_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let mut rebuilt_songs: std::collections::HashSet<String> = std::collections::HashSet::new();
    for (link_uuid, song_uuid, source_uuid, valores_json) in existing_links {
        let fields = list_fields_for_source(conn, &source_uuid)?;
        let map: HashMap<String, String> = serde_json::from_str(&valores_json).unwrap_or_default();
        let (search_text, list_subtitle, cover_subtitle) = compute_field_projections(&fields, &map);
        conn.execute(
            "UPDATE cancion_fuentes SET texto_busqueda = ?1, subtitulo_visible = ?2, subtitulo_portada = ?3 WHERE uuid = ?4",
            params![search_text, list_subtitle, cover_subtitle, link_uuid],
        )?;
        rebuilt_songs.insert(song_uuid);
    }
    for song_uuid in rebuilt_songs {
        let _ = crate::services::songs::rebuild_song_fts(conn, &song_uuid);
    }

    Ok(())
}

pub fn list_fields_for_source(conn: &Connection, source_uuid: &str) -> AppResult<Vec<SongSourceField>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, fuente_uuid, nombre, abreviatura, tipo_dato, orden, es_buscable, mostrar_en_listado
        FROM fuente_campos
        WHERE fuente_uuid = ?1
        ORDER BY orden ASC, nombre COLLATE NOCASE ASC
        "#,
    )?;
    let list = stmt
        .query_map(params![source_uuid], |row| {
            Ok(SongSourceField {
                uuid: row.get(0)?,
                source_uuid: row.get(1)?,
                name: row.get(2)?,
                abbreviation: row.get(3)?,
                data_type: row.get(4)?,
                sort_order: row.get(5)?,
                searchable: row.get::<_, i64>(6)? != 0,
                show_in_list: row.get::<_, i64>(7)? != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

fn format_field_display(field: &SongSourceField, raw: &str) -> String {
    let custom = field
        .abbreviation
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    if let Some(abbrev) = custom {
        return format!("{abbrev} {raw}");
    }
    let trimmed_name = field.name.trim();
    let chars: Vec<char> = trimmed_name.chars().collect();
    if chars.is_empty() {
        raw.to_string()
    } else if chars.len() <= 3 {
        format!("{trimmed_name} {raw}")
    } else {
        let prefix: String = chars.into_iter().take(3).collect();
        format!("{prefix}. {raw}")
    }
}

pub fn compute_field_projections(
    fields: &[SongSourceField],
    values: &HashMap<String, String>,
) -> (String, String, String) {
    let mut search_parts: Vec<String> = Vec::new();
    let mut list_subtitle_parts: Vec<String> = Vec::new();
    let mut cover_subtitle_parts: Vec<String> = Vec::new();

    for f in fields {
        let Some(raw) = values.get(&f.uuid).map(|s| s.trim()).filter(|s| !s.is_empty()) else {
            continue;
        };
        if f.searchable {
            search_parts.push(raw.to_string());
            list_subtitle_parts.push(format_field_display(f, raw));
        }
        if f.show_in_list {
            cover_subtitle_parts.push(format_field_display(f, raw));
        }
    }

    (
        search_parts.join(" "),
        list_subtitle_parts.join(" · "),
        cover_subtitle_parts.join(" · "),
    )
}

pub fn list_song_sources(
    conn: &Connection,
    include_inactive: bool,
    deleted_only: bool,
) -> AppResult<Vec<SongSource>> {
    let sql = if deleted_only {
        r#"
        SELECT f.uuid, f.nombre, f.tipo, f.url_base, f.activo, f.eliminado, f.actualizado_en,
               (SELECT COUNT(DISTINCT cf.cancion_uuid) FROM cancion_fuentes cf WHERE cf.fuente_uuid = f.uuid) AS song_count
        FROM fuentes_cancion f
        WHERE f.eliminado = 1
        ORDER BY f.nombre COLLATE NOCASE ASC
        "#
    } else if include_inactive {
        r#"
        SELECT f.uuid, f.nombre, f.tipo, f.url_base, f.activo, f.eliminado, f.actualizado_en,
               (SELECT COUNT(DISTINCT cf.cancion_uuid) FROM cancion_fuentes cf WHERE cf.fuente_uuid = f.uuid) AS song_count
        FROM fuentes_cancion f
        WHERE f.eliminado = 0
        ORDER BY f.nombre COLLATE NOCASE ASC
        "#
    } else {
        r#"
        SELECT f.uuid, f.nombre, f.tipo, f.url_base, f.activo, f.eliminado, f.actualizado_en,
               (SELECT COUNT(DISTINCT cf.cancion_uuid) FROM cancion_fuentes cf WHERE cf.fuente_uuid = f.uuid) AS song_count
        FROM fuentes_cancion f
        WHERE f.eliminado = 0 AND f.activo = 1
        ORDER BY f.nombre COLLATE NOCASE ASC
        "#
    };

    let mut stmt = conn.prepare(sql)?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, i64>(4)? != 0,
                row.get::<_, i64>(5)? != 0,
                row.get::<_, String>(6)?,
                row.get::<_, i64>(7)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut result = Vec::with_capacity(rows.len());
    for (uuid, name, kind, base_url, active, deleted, updated_at, song_count) in rows {
        let fields = list_fields_for_source(conn, &uuid)?;
        result.push(SongSource {
            uuid,
            name,
            kind,
            base_url,
            active,
            deleted,
            song_count,
            fields,
            updated_at,
        });
    }
    Ok(result)
}

pub fn save_song_source(
    conn: &Connection,
    actor: &User,
    input: SongSourceInput,
) -> AppResult<SongSource> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo los Administradores pueden gestionar las fuentes de canciones.".to_string(),
        ));
    }
    let clean_name = input.name.trim();
    if clean_name.is_empty() {
        return Err(AppError::Validation(
            "El nombre de la fuente es obligatorio.".to_string(),
        ));
    }
    let kind = match input.kind.trim() {
        "virtual" => "virtual",
        _ => "fisica",
    };
    let clean_url = if kind == "virtual" {
        input
            .base_url
            .map(|u| u.trim().to_string())
            .filter(|u| !u.is_empty())
    } else {
        None
    };

    let now = Utc::now().to_rfc3339();
    let existing_same_name: Option<String> = conn
        .query_row(
            "SELECT uuid FROM fuentes_cancion WHERE lower(nombre) = lower(?1) LIMIT 1",
            params![clean_name],
            |r| r.get(0),
        )
        .optional()?;

    let source_uuid = match (input.uuid.filter(|u| !u.trim().is_empty()), existing_same_name) {
        (Some(edit_id), Some(other_id)) if edit_id != other_id => {
            return Err(AppError::Validation(format!(
                "Ya existe otra fuente llamada \"{clean_name}\"."
            )));
        }
        (None, Some(_)) => {
            return Err(AppError::Validation(format!(
                "Ya existe una fuente llamada \"{clean_name}\"."
            )));
        }
        (Some(edit_id), _) => {
            conn.execute(
                r#"
                UPDATE fuentes_cancion
                SET nombre = ?1, tipo = ?2, url_base = ?3, activo = ?4, eliminado = 0, actualizado_en = ?5
                WHERE uuid = ?6
                "#,
                params![clean_name, kind, clean_url, input.active as i64, &now, &edit_id],
            )?;
            edit_id
        }
        (None, None) => {
            let new_uuid = Uuid::new_v4().to_string();
            conn.execute(
                r#"
                INSERT INTO fuentes_cancion (uuid, nombre, tipo, url_base, activo, eliminado, actualizado_en)
                VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)
                "#,
                params![&new_uuid, clean_name, kind, clean_url, input.active as i64, &now],
            )?;
            new_uuid
        }
    };

    // Replace fields preserving UUIDs of existing fields so song values stay mapped cleanly
    let mut kept_field_uuids: Vec<String> = Vec::new();
    for (idx, f) in input.fields.into_iter().enumerate() {
        let fname = f.name.trim();
        if fname.is_empty() {
            continue;
        }
        let dtype = match f.data_type.trim() {
            "number" => "number",
            "url" => "url",
            _ => "text",
        };
        let order = if f.sort_order > 0 { f.sort_order } else { (idx + 1) as i64 };
        let field_uuid = f
            .uuid
            .filter(|u| !u.trim().is_empty())
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        kept_field_uuids.push(field_uuid.clone());

        let abbrev = f
            .abbreviation
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());

        conn.execute(
            r#"
            INSERT INTO fuente_campos (uuid, fuente_uuid, nombre, abreviatura, tipo_dato, orden, es_buscable, mostrar_en_listado)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            ON CONFLICT(uuid) DO UPDATE SET
                nombre = excluded.nombre,
                abreviatura = excluded.abreviatura,
                tipo_dato = excluded.tipo_dato,
                orden = excluded.orden,
                es_buscable = excluded.es_buscable,
                mostrar_en_listado = excluded.mostrar_en_listado
            "#,
            params![
                &field_uuid,
                &source_uuid,
                fname,
                abbrev,
                dtype,
                order,
                f.searchable as i64,
                f.show_in_list as i64
            ],
        )?;
    }

    // Delete fields that were removed from this source
    let existing_fields = list_fields_for_source(conn, &source_uuid)?;
    for ef in existing_fields {
        if !kept_field_uuids.contains(&ef.uuid) {
            conn.execute("DELETE FROM fuente_campos WHERE uuid = ?1", params![ef.uuid])?;
        }
    }

    // Recompute search_text & visible subtitle on all songs linked to this source
    let updated_fields = list_fields_for_source(conn, &source_uuid)?;
    let mut link_stmt = conn.prepare(
        "SELECT uuid, cancion_uuid, valores_json FROM cancion_fuentes WHERE fuente_uuid = ?1",
    )?;
    let links = link_stmt
        .query_map(params![&source_uuid], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    for (link_uuid, song_uuid, valores_json) in links {
        let map: HashMap<String, String> =
            serde_json::from_str(&valores_json).unwrap_or_default();
        let (search_text, list_subtitle, cover_subtitle) =
            compute_field_projections(&updated_fields, &map);
        conn.execute(
            "UPDATE cancion_fuentes SET texto_busqueda = ?1, subtitulo_visible = ?2, subtitulo_portada = ?3, actualizado_en = ?4 WHERE uuid = ?5",
            params![search_text, list_subtitle, cover_subtitle, &now, link_uuid],
        )?;
        let _ = crate::services::songs::rebuild_song_fts(conn, &song_uuid);
    }

    let list = list_song_sources(conn, true, false)?;
    list.into_iter()
        .find(|s| s.uuid == source_uuid)
        .ok_or_else(|| AppError::NotFound("Fuente no encontrada tras guardar.".to_string()))
}

pub fn delete_song_source(conn: &Connection, actor: &User, source_uuid: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo los Administradores pueden eliminar fuentes de canciones.".to_string(),
        ));
    }
    let linked_count: i64 = conn.query_row(
        "SELECT COUNT(1) FROM cancion_fuentes WHERE fuente_uuid = ?1",
        params![source_uuid],
        |r| r.get(0),
    )?;
    let now = Utc::now().to_rfc3339();
    if linked_count > 0 {
        conn.execute(
            "UPDATE fuentes_cancion SET eliminado = 1, activo = 0, actualizado_en = ?1 WHERE uuid = ?2",
            params![now, source_uuid],
        )?;
        let mut stmt = conn.prepare("SELECT DISTINCT cancion_uuid FROM cancion_fuentes WHERE fuente_uuid = ?1")?;
        let song_uuids = stmt
            .query_map(params![source_uuid], |r| r.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        for song_uuid in song_uuids {
            let _ = crate::services::songs::rebuild_song_fts(conn, &song_uuid);
        }
    } else {
        conn.execute("DELETE FROM fuentes_cancion WHERE uuid = ?1", params![source_uuid])?;
    }
    Ok(())
}

pub fn restore_song_source(conn: &Connection, actor: &User, source_uuid: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo los Administradores pueden restaurar fuentes de canciones.".to_string(),
        ));
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE fuentes_cancion SET eliminado = 0, activo = 1, actualizado_en = ?1 WHERE uuid = ?2",
        params![now, source_uuid],
    )?;
    let mut stmt = conn.prepare("SELECT DISTINCT cancion_uuid FROM cancion_fuentes WHERE fuente_uuid = ?1")?;
    let song_uuids = stmt
        .query_map(params![source_uuid], |r| r.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    for song_uuid in song_uuids {
        let _ = crate::services::songs::rebuild_song_fts(conn, &song_uuid);
    }
    Ok(())
}

pub fn get_song_source_links(conn: &Connection, song_uuid: &str) -> AppResult<Vec<SongSourceLink>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT cf.uuid, cf.fuente_uuid, f.nombre, f.tipo, f.url_base,
               cf.es_principal, cf.valores_json, cf.subtitulo_visible
        FROM cancion_fuentes cf
        INNER JOIN fuentes_cancion f ON f.uuid = cf.fuente_uuid
        WHERE cf.cancion_uuid = ?1 AND f.eliminado = 0
        ORDER BY cf.es_principal DESC, f.nombre COLLATE NOCASE ASC
        "#,
    )?;
    let rows = stmt
        .query_map(params![song_uuid], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, i64>(5)? != 0,
                row.get::<_, String>(6)?,
                row.get::<_, String>(7)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut result = Vec::with_capacity(rows.len());
    for (uuid, source_uuid, source_name, source_kind, source_base_url, is_primary, valores_json, display_subtitle) in rows {
        let fields = list_fields_for_source(conn, &source_uuid)?;
        let values: HashMap<String, String> =
            serde_json::from_str(&valores_json).unwrap_or_default();
        result.push(SongSourceLink {
            uuid,
            source_uuid,
            source_name,
            source_kind,
            source_base_url,
            is_primary,
            values,
            display_subtitle,
            fields,
        });
    }
    Ok(result)
}

pub fn save_song_source_links(
    conn: &Connection,
    song_uuid: &str,
    links: &[SongSourceLinkInput],
) -> AppResult<()> {
    conn.execute(
        "DELETE FROM cancion_fuentes WHERE cancion_uuid = ?1",
        params![song_uuid],
    )?;
    let now = Utc::now().to_rfc3339();
    for (idx, link) in links.iter().enumerate() {
        let fields = list_fields_for_source(conn, &link.source_uuid)?;
        let cleaned: HashMap<String, String> = link
            .values
            .iter()
            .filter_map(|(k, v)| {
                let t = v.trim();
                if t.is_empty() {
                    None
                } else {
                    Some((k.clone(), t.to_string()))
                }
            })
            .collect();
        let (search_text, list_subtitle, cover_subtitle) =
            compute_field_projections(&fields, &cleaned);
        let json = serde_json::to_string(&cleaned).unwrap_or_else(|_| "{}".to_string());
        let is_primary = link.is_primary || (idx == 0 && !links.iter().any(|l| l.is_primary));
        conn.execute(
            r#"
            INSERT INTO cancion_fuentes (
                uuid, cancion_uuid, fuente_uuid, es_principal,
                valores_json, texto_busqueda, subtitulo_visible, subtitulo_portada, actualizado_en
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
            "#,
            params![
                Uuid::new_v4().to_string(),
                song_uuid,
                &link.source_uuid,
                is_primary as i64,
                json,
                search_text,
                list_subtitle,
                cover_subtitle,
                &now
            ],
        )?;
    }
    Ok(())
}

/// Returns combined searchable text from all active sources attached to a song.
pub fn get_song_sources_search_text(conn: &Connection, song_uuid: &str) -> AppResult<String> {
    let mut stmt = conn.prepare(
        r#"
        SELECT cf.texto_busqueda
        FROM cancion_fuentes cf
        INNER JOIN fuentes_cancion f ON f.uuid = cf.fuente_uuid
        WHERE cf.cancion_uuid = ?1 AND f.eliminado = 0 AND f.activo = 1
          AND trim(cf.texto_busqueda) != ''
        "#,
    )?;
    let parts = stmt
        .query_map(params![song_uuid], |r| r.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(parts.join(" "))
}

/// Returns the visible list subtitle for a song from searchable fields of its active sources.
pub fn get_song_primary_subtitle(conn: &Connection, song_uuid: &str) -> AppResult<Option<String>> {
    get_song_subtitle_column(conn, song_uuid, "subtitulo_visible")
}

/// Returns the visible cover-slide subtitle for a song from cover-enabled fields of its active sources.
pub fn get_song_cover_subtitle(conn: &Connection, song_uuid: &str) -> AppResult<Option<String>> {
    get_song_subtitle_column(conn, song_uuid, "subtitulo_portada")
}

fn get_song_subtitle_column(
    conn: &Connection,
    song_uuid: &str,
    column: &str,
) -> AppResult<Option<String>> {
    let sql = format!(
        r#"
        SELECT cf.{column}
        FROM cancion_fuentes cf
        INNER JOIN fuentes_cancion f ON f.uuid = cf.fuente_uuid
        WHERE cf.cancion_uuid = ?1 AND f.eliminado = 0 AND f.activo = 1
          AND trim(cf.{column}) != ''
        ORDER BY cf.es_principal DESC, f.nombre COLLATE NOCASE ASC
        "#
    );
    let mut stmt = conn.prepare(&sql)?;
    let parts = stmt
        .query_map(params![song_uuid], |r| r.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    if parts.is_empty() {
        let linked: i64 = conn.query_row(
            r#"
            SELECT COUNT(1)
            FROM cancion_fuentes cf
            INNER JOIN fuentes_cancion f ON f.uuid = cf.fuente_uuid
            WHERE cf.cancion_uuid = ?1 AND f.eliminado = 0
            "#,
            params![song_uuid],
            |r| r.get(0),
        )?;
        if linked > 0 {
            Ok(Some(String::new()))
        } else {
            Ok(None)
        }
    } else {
        Ok(Some(parts.join("  •  ")))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;
    use crate::models::{SongSourceFieldInput, UserRole};

    fn mock_admin() -> User {
        User {
            uuid: "admin-1".to_string(),
            username: "admin".to_string(),
            display_name: "Admin".to_string(),
            first_name: None,
            last_name: None,
            mother_last_name: None,
            person_uuid: None,
            person_reference: None,
            role: UserRole::Administrator,
            roles: vec![UserRole::Administrator],
            is_church_account: false,
            has_password: true,
            active: true,
            updated_at: Utc::now().to_rfc3339(),
        }
    }

    fn mock_editor() -> User {
        User {
            role: UserRole::Editor,
            roles: vec![UserRole::Editor],
            ..mock_admin()
        }
    }

    #[test]
    fn starts_without_default_sources_and_enforces_admin_only_crud() {
        let conn = DatabaseManager::in_memory().open_and_migrate().unwrap();
        let initial = list_song_sources(&conn, true, false).unwrap();
        assert_eq!(initial.len(), 0);

        let editor = mock_editor();
        assert!(save_song_source(
            &conn,
            &editor,
            SongSourceInput {
                uuid: None,
                name: "Sonidos.com".to_string(),
                kind: "virtual".to_string(),
                base_url: Some("https://sonidos.com".to_string()),
                active: true,
                fields: vec![],
            }
        )
        .is_err());

        let admin = mock_admin();
        let created = save_song_source(
            &conn,
            &admin,
            SongSourceInput {
                uuid: None,
                name: "Sonidos.com".to_string(),
                kind: "virtual".to_string(),
                base_url: Some("https://sonidos.com".to_string()),
                active: true,
                fields: vec![SongSourceFieldInput {
                    uuid: None,
                    name: "URL canción".to_string(),
                    abbreviation: None,
                    data_type: "url".to_string(),
                    sort_order: 1,
                    searchable: true,
                    show_in_list: false,
                }],
            },
        )
        .unwrap();
        assert_eq!(created.kind, "virtual");
        assert_eq!(created.fields.len(), 1);
        assert!(created.fields[0].searchable);
        assert!(!created.fields[0].show_in_list);

        delete_song_source(&conn, &admin, &created.uuid).unwrap();
        assert_eq!(list_song_sources(&conn, true, false).unwrap().len(), 0);
    }

    #[test]
    fn searchable_flag_controls_fts_search_and_visibility_controls_subtitle() {
        use crate::domain::{SongFilter, SongInput, SongSlideInput, SongSourceLinkInput};
        use crate::services::songs::{search_songs, upsert_song};

        let conn = DatabaseManager::in_memory().open_and_migrate().unwrap();
        let admin = mock_admin();
        conn.execute(
            "INSERT INTO usuarios (uuid, usuario, nombre_visible, rol, activo, actualizado_en) VALUES (?1, ?2, ?3, 'Administrador', 1, ?4)",
            params![&admin.uuid, &admin.username, &admin.display_name, &admin.updated_at],
        )
        .unwrap();
        let hymnal = save_song_source(
            &conn,
            &admin,
            SongSourceInput {
                uuid: None,
                name: "Himnario Impreso".to_string(),
                kind: "fisica".to_string(),
                base_url: None,
                active: true,
                fields: vec![
                    SongSourceFieldInput {
                        uuid: None,
                        name: "Página".to_string(),
                        abbreviation: None,
                        data_type: "number".to_string(),
                        sort_order: 1,
                        searchable: true,
                        show_in_list: true,
                    },
                    SongSourceFieldInput {
                        uuid: None,
                        name: "Número".to_string(),
                        abbreviation: None,
                        data_type: "number".to_string(),
                        sort_order: 2,
                        searchable: true,
                        show_in_list: true,
                    },
                ],
            },
        )
        .unwrap();
        let page_field = hymnal.fields.iter().find(|f| f.name == "Página").unwrap();
        let num_field = hymnal.fields.iter().find(|f| f.name == "Número").unwrap();

        let mut values = HashMap::new();
        values.insert(page_field.uuid.clone(), "887".to_string());
        values.insert(num_field.uuid.clone(), "994".to_string());

        let song = upsert_song(
            &conn,
            &admin,
            SongInput {
                uuid: None,
                code: Some("S0001".to_string()),
                title: "Cántico de Prueba".to_string(),
                alt_title: None,
                song_type_uuid: None,
                music_genre_uuid: None,
                language_uuid: None,
                tone_id: None,
                year: None,
                album: None,
                version_label: None,
                version_group_uuid: None,
                linked_version_song_uuid: None,
                number: Some("994".to_string()),
                page: Some("887".to_string()),
                notes: None,
                is_mix: false,
                is_note: false,
                is_draft: false,
                visible: true,
                editable: true,
                deletable: true,
                public_domain: true,
                copyright: None,
                ccli_song: None,
                video_url: None,
                author_names: vec![],
                tag_uuids: vec![],
                slides: vec![SongSlideInput {
                    uuid: None,
                    sort_order: 1,
                    section: "Estrofa 1".to_string(),
                    text: "Alabemos juntos".to_string(),
                    chord_text: None,
                    duration_seconds: None,
                    mix_title: None,
                    tone: None,
                }],
                sources: Some(vec![SongSourceLinkInput {
                    source_uuid: hymnal.uuid.clone(),
                    is_primary: true,
                    values,
                }]),
            },
        )
        .unwrap();
        assert_eq!(song.source_subtitle.as_deref(), Some("Pág. 887 · Núm. 994"));

        // Both 887 and 994 are searchable initially
        let by_page = search_songs(
            &conn,
            &admin,
            SongFilter {
                query: Some("887".to_string()),
                song_type_uuid: None,
                search_field: None,
                music_genre_uuid: None,
                language_uuid: None,
                tone_id: None,
                tag_uuid: None,
                favorites_only: None,
                include_drafts: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert_eq!(by_page.len(), 1);

        let by_num = search_songs(
            &conn,
            &admin,
            SongFilter {
                query: Some("994".to_string()),
                song_type_uuid: None,
                search_field: None,
                music_genre_uuid: None,
                language_uuid: None,
                tone_id: None,
                tag_uuid: None,
                favorites_only: None,
                include_drafts: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert_eq!(by_num.len(), 1);

        // Turn OFF searchable and show_in_list on BOTH fields
        save_song_source(
            &conn,
            &admin,
            SongSourceInput {
                uuid: Some(hymnal.uuid.clone()),
                name: hymnal.name.clone(),
                kind: hymnal.kind.clone(),
                base_url: hymnal.base_url.clone(),
                active: true,
                fields: vec![
                    SongSourceFieldInput {
                        uuid: Some(page_field.uuid.clone()),
                        name: page_field.name.clone(),
                        abbreviation: None,
                        data_type: page_field.data_type.clone(),
                        sort_order: 1,
                        searchable: false,
                        show_in_list: false,
                    },
                    SongSourceFieldInput {
                        uuid: Some(num_field.uuid.clone()),
                        name: num_field.name.clone(),
                        abbreviation: None,
                        data_type: num_field.data_type.clone(),
                        sort_order: 2,
                        searchable: false,
                        show_in_list: false,
                    },
                ],
            },
        )
        .unwrap();

        // Neither 887 nor 994 should match anymore!
        let by_page_after = search_songs(
            &conn,
            &admin,
            SongFilter {
                query: Some("887".to_string()),
                song_type_uuid: None,
                search_field: None,
                music_genre_uuid: None,
                language_uuid: None,
                tone_id: None,
                tag_uuid: None,
                favorites_only: None,
                include_drafts: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert_eq!(by_page_after.len(), 0);

        let by_num_after = search_songs(
            &conn,
            &admin,
            SongFilter {
                query: Some("994".to_string()),
                song_type_uuid: None,
                search_field: None,
                music_genre_uuid: None,
                language_uuid: None,
                tone_id: None,
                tag_uuid: None,
                favorites_only: None,
                include_drafts: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert_eq!(by_num_after.len(), 0);

        // And searching by title still finds the song, with empty sourceSubtitle (not legacy fallback!)
        let by_title = search_songs(
            &conn,
            &admin,
            SongFilter {
                query: Some("Cántico".to_string()),
                song_type_uuid: None,
                search_field: None,
                music_genre_uuid: None,
                language_uuid: None,
                tone_id: None,
                tag_uuid: None,
                favorites_only: None,
                include_drafts: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert_eq!(by_title.len(), 1);
        assert_eq!(by_title[0].source_subtitle.as_deref(), Some(""));
    }
}
