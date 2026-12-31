use crate::domain::User;
use crate::error::{AppError, AppResult};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

/// Declarative specification for a soft-deletable catalog table (`tipos_cancion`, `idiomas`, `autores`, `etiquetas`).
#[derive(Debug, Clone, Copy)]
pub struct CatalogTableSpec {
    pub table: &'static str,
    pub song_count_list_subquery: &'static str,
    pub song_count_single_sql: &'static str,
    pub entity_label_es: &'static str,
    pub other_entity_label_es: &'static str,
    pub entity_name_en: &'static str,
    pub has_color: bool,
}

#[derive(Debug, Clone)]
pub struct CatalogRecord {
    pub uuid: String,
    pub name: String,
    pub color: Option<String>,
    pub active: bool,
    pub song_count: i64,
    pub deleted_at: Option<String>,
    pub deleted_by_name: Option<String>,
    pub updated_at: String,
}

pub const SONG_TYPES_SPEC: CatalogTableSpec = CatalogTableSpec {
    table: "tipos_cancion",
    song_count_list_subquery:
        "SELECT COUNT(1) FROM canciones c WHERE c.tipo_cancion_uuid = t.uuid AND c.vigencia = 1",
    song_count_single_sql:
        "SELECT COUNT(1) FROM canciones WHERE tipo_cancion_uuid = ?1 AND vigencia = 1",
    entity_label_es: "un tipo de canción",
    other_entity_label_es: "otro tipo de canción",
    entity_name_en: "Song type",
    has_color: true,
};

pub const LANGUAGES_SPEC: CatalogTableSpec = CatalogTableSpec {
    table: "idiomas",
    song_count_list_subquery:
        "SELECT COUNT(1) FROM canciones c WHERE c.idioma_uuid = t.uuid AND c.vigencia = 1",
    song_count_single_sql:
        "SELECT COUNT(1) FROM canciones WHERE idioma_uuid = ?1 AND vigencia = 1",
    entity_label_es: "un idioma",
    other_entity_label_es: "otro idioma",
    entity_name_en: "Language",
    has_color: false,
};

pub const AUTHORS_SPEC: CatalogTableSpec = CatalogTableSpec {
    table: "autores",
    song_count_list_subquery:
        "SELECT COUNT(1) FROM cancion_autores ca INNER JOIN canciones c ON c.uuid = ca.cancion_uuid WHERE ca.autor_uuid = t.uuid AND c.vigencia = 1",
    song_count_single_sql:
        "SELECT COUNT(1) FROM cancion_autores ca INNER JOIN canciones c ON c.uuid = ca.cancion_uuid WHERE ca.autor_uuid = ?1 AND c.vigencia = 1",
    entity_label_es: "un autor/intérprete",
    other_entity_label_es: "otro autor/intérprete",
    entity_name_en: "Author",
    has_color: false,
};

pub const TAGS_SPEC: CatalogTableSpec = CatalogTableSpec {
    table: "etiquetas",
    song_count_list_subquery:
        "SELECT COUNT(1) FROM cancion_etiquetas ce INNER JOIN canciones c ON c.uuid = ce.cancion_uuid WHERE ce.etiqueta_uuid = t.uuid AND c.vigencia = 1",
    song_count_single_sql:
        "SELECT COUNT(1) FROM cancion_etiquetas ce INNER JOIN canciones c ON c.uuid = ce.cancion_uuid WHERE ce.etiqueta_uuid = ?1 AND c.vigencia = 1",
    entity_label_es: "una etiqueta",
    other_entity_label_es: "otra etiqueta",
    entity_name_en: "Tag",
    has_color: true,
};

pub const MUSIC_GENRES_SPEC: CatalogTableSpec = CatalogTableSpec {
    table: "generos_musicales",
    song_count_list_subquery:
        "SELECT COUNT(1) FROM canciones c WHERE c.genero_musical_uuid = t.uuid AND c.vigencia = 1",
    song_count_single_sql:
        "SELECT COUNT(1) FROM canciones WHERE genero_musical_uuid = ?1 AND vigencia = 1",
    entity_label_es: "un género musical",
    other_entity_label_es: "otro género musical",
    entity_name_en: "Music genre",
    has_color: false,
};

pub fn list_records(
    conn: &Connection,
    spec: &CatalogTableSpec,
    include_inactive: bool,
    deleted_only: bool,
) -> AppResult<Vec<CatalogRecord>> {
    let color_select = if spec.has_color { "t.color" } else { "NULL" };
    let (where_clause, order_clause) = if deleted_only {
        ("t.vigencia = 0", "t.eliminado_en DESC, t.nombre ASC")
    } else if include_inactive {
        ("t.vigencia = 1", "t.nombre ASC")
    } else {
        ("t.vigencia = 1 AND t.activo = 1", "t.nombre ASC")
    };

    let sql = format!(
        r#"
        SELECT t.uuid, t.nombre, {color_select}, t.activo,
               ({subquery}) AS total_canciones,
               t.eliminado_en, ue.nombre_visible, t.actualizado_en
        FROM {table} t
        LEFT JOIN usuarios ue ON ue.uuid = t.eliminado_por
        WHERE {where_clause}
        ORDER BY {order_clause}
        "#,
        color_select = color_select,
        subquery = spec.song_count_list_subquery,
        table = spec.table,
        where_clause = where_clause,
        order_clause = order_clause,
    );

    let mut stmt = conn.prepare(&sql)?;
    let list = stmt
        .query_map([], |row| {
            Ok(CatalogRecord {
                uuid: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                active: row.get::<_, i64>(3)? != 0,
                song_count: row.get(4)?,
                deleted_at: row.get(5)?,
                deleted_by_name: row.get(6)?,
                updated_at: row.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(list)
}

pub fn save_record(
    conn: &Connection,
    actor: &User,
    spec: &CatalogTableSpec,
    uuid: Option<String>,
    name: &str,
    color: Option<&str>,
    active: bool,
) -> AppResult<CatalogRecord> {
    if !actor.role.can_manage_catalogs() {
        return Err(AppError::Forbidden(format!(
            "Only Editors and Administrators can manage {}s.",
            spec.entity_name_en.to_lowercase()
        )));
    }

    let clean = name.trim();
    if clean.is_empty() {
        return Err(AppError::Validation(format!(
            "{} name is required.",
            spec.entity_name_en
        )));
    }

    let now = Utc::now().to_rfc3339();
    let table = spec.table;
    let existing_by_name: Option<(String, i64)> = conn
        .query_row(
            &format!("SELECT uuid, vigencia FROM {table} WHERE lower(nombre) = lower(?1) LIMIT 1"),
            params![clean],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;

    let id = match (uuid.filter(|u| !u.is_empty()), existing_by_name) {
        (None, Some((existing_uuid, 0))) => {
            // Merge / reactivate soft-deleted record preserving historical song links
            if spec.has_color {
                conn.execute(
                    &format!(
                        "UPDATE {table} SET nombre = ?1, color = ?2, activo = ?3, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL, actualizado_en = ?4 WHERE uuid = ?5"
                    ),
                    params![clean, color.unwrap_or("#3b82f6"), active as i64, &now, &existing_uuid],
                )?;
            } else {
                conn.execute(
                    &format!(
                        "UPDATE {table} SET nombre = ?1, activo = ?2, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL, actualizado_en = ?3 WHERE uuid = ?4"
                    ),
                    params![clean, active as i64, &now, &existing_uuid],
                )?;
            }
            existing_uuid
        }
        (None, Some((_, _))) => {
            return Err(AppError::Validation(format!(
                "Ya existe {} vigente llamado \"{clean}\".",
                spec.entity_label_es
            )));
        }
        (Some(edit_id), Some((existing_uuid, 1))) if existing_uuid != edit_id => {
            return Err(AppError::Validation(format!(
                "Ya existe {} vigente llamado \"{clean}\".",
                spec.other_entity_label_es
            )));
        }
        (Some(edit_id), _) => {
            if spec.has_color {
                conn.execute(
                    &format!(
                        "UPDATE {table} SET nombre = ?1, color = ?2, activo = ?3, vigencia = 1, actualizado_en = ?4 WHERE uuid = ?5"
                    ),
                    params![clean, color.unwrap_or("#3b82f6"), active as i64, &now, &edit_id],
                )?;
            } else {
                conn.execute(
                    &format!(
                        "UPDATE {table} SET nombre = ?1, activo = ?2, vigencia = 1, actualizado_en = ?3 WHERE uuid = ?4"
                    ),
                    params![clean, active as i64, &now, &edit_id],
                )?;
            }
            edit_id
        }
        (None, None) => {
            let new_id = Uuid::new_v4().to_string();
            if spec.has_color {
                conn.execute(
                    &format!(
                        "INSERT INTO {table} (uuid, nombre, color, activo, vigencia, actualizado_en) VALUES (?1, ?2, ?3, ?4, 1, ?5)"
                    ),
                    params![&new_id, clean, color.unwrap_or("#3b82f6"), active as i64, &now],
                )?;
            } else {
                conn.execute(
                    &format!(
                        "INSERT INTO {table} (uuid, nombre, activo, vigencia, actualizado_en) VALUES (?1, ?2, ?3, 1, ?4)"
                    ),
                    params![&new_id, clean, active as i64, &now],
                )?;
            }
            new_id
        }
    };

    let song_count: i64 =
        conn.query_row(spec.song_count_single_sql, params![&id], |row| row.get(0))?;

    Ok(CatalogRecord {
        uuid: id,
        name: clean.to_string(),
        color: if spec.has_color {
            Some(color.unwrap_or("#3b82f6").to_string())
        } else {
            None
        },
        active,
        song_count,
        deleted_at: None,
        deleted_by_name: None,
        updated_at: now,
    })
}

pub fn soft_delete_record(
    conn: &Connection,
    actor: &User,
    spec: &CatalogTableSpec,
    uuid: &str,
) -> AppResult<()> {
    if !actor.role.can_manage_catalogs() {
        return Err(AppError::Forbidden("Insufficient permissions.".into()));
    }
    let now = Utc::now().to_rfc3339();
    let table = spec.table;
    conn.execute(
        &format!(
            "UPDATE {table} SET vigencia = 0, eliminado_en = ?2, eliminado_por = ?3, actualizado_en = ?2 WHERE uuid = ?1"
        ),
        params![uuid, now, &actor.uuid],
    )?;
    Ok(())
}

pub fn restore_record(
    conn: &Connection,
    actor: &User,
    spec: &CatalogTableSpec,
    uuid: &str,
) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can restore deleted records.".into(),
        ));
    }
    let now = Utc::now().to_rfc3339();
    let table = spec.table;
    conn.execute(
        &format!(
            "UPDATE {table} SET vigencia = 1, eliminado_en = NULL, eliminado_por = NULL, actualizado_en = ?2 WHERE uuid = ?1"
        ),
        params![uuid, now],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;
    use crate::domain::UserRole;

    fn mock_user(role: UserRole) -> User {
        User {
            uuid: "u-test".into(),
            username: "tester".into(),
            display_name: "Tester".into(),
            first_name: None,
            last_name: None,
            mother_last_name: None,
            person_uuid: None,
            person_reference: None,
            role,
            roles: vec![role],
            is_church_account: false,
            has_password: true,
            active: true,
            updated_at: Utc::now().to_rfc3339(),
        }
    }

    #[test]
    fn generic_catalog_soft_delete_merge_and_admin_restore() {
        let conn = DatabaseManager::in_memory().open_and_migrate().unwrap();
        let admin = mock_user(UserRole::Administrator);
        let editor = mock_user(UserRole::Editor);
        let viewer = mock_user(UserRole::Viewer);

        // Viewer cannot create
        assert!(save_record(&conn, &viewer, &AUTHORS_SPEC, None, "Marcos Witt", None, true).is_err());

        // Editor creates author
        let created = save_record(&conn, &editor, &AUTHORS_SPEC, None, "Marcos Witt", None, true).unwrap();
        assert_eq!(created.name, "Marcos Witt");

        // Duplicate active name is rejected
        assert!(save_record(&conn, &editor, &AUTHORS_SPEC, None, "marcos witt", None, true).is_err());

        // Soft delete + non-admin restore is rejected
        soft_delete_record(&conn, &editor, &AUTHORS_SPEC, &created.uuid).unwrap();
        assert!(restore_record(&conn, &editor, &AUTHORS_SPEC, &created.uuid).is_err());

        // Re-inserting same name merges & reactivates the soft-deleted record preserving UUID
        let merged = save_record(&conn, &editor, &AUTHORS_SPEC, None, "Marcos Witt", None, true).unwrap();
        assert_eq!(merged.uuid, created.uuid);

        // Tag with color + Admin restore
        let tag = save_record(&conn, &admin, &TAGS_SPEC, None, "Navidad", Some("#22c55e"), true).unwrap();
        assert_eq!(tag.color.as_deref(), Some("#22c55e"));
        soft_delete_record(&conn, &admin, &TAGS_SPEC, &tag.uuid).unwrap();
        let deleted = list_records(&conn, &TAGS_SPEC, true, true).unwrap();
        assert_eq!(deleted.len(), 1);
        restore_record(&conn, &admin, &TAGS_SPEC, &tag.uuid).unwrap();
        let active = list_records(&conn, &TAGS_SPEC, false, false).unwrap();
        assert_eq!(active.len(), 1);
    }
}
