use crate::domain::{
    ChurchRole, Person, PersonInput, PersonLinkedUser, PersonReference, User, UserRole,
};
use crate::error::{AppError, AppResult};
use crate::services::auth::security::validate_max_len;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;
use uuid::Uuid;

const MAX_PERSON_NAME_CHARS: usize = 80;
const MAX_PERSON_NOTES_CHARS: usize = 300;

pub fn format_person_full_name(
    first_name: &str,
    last_name: &str,
    mother_last_name: Option<&str>,
) -> String {
    let mut parts = vec![first_name.trim(), last_name.trim()];
    if let Some(m) = mother_last_name.map(str::trim).filter(|s| !s.is_empty()) {
        parts.push(m);
    }
    parts
        .into_iter()
        .filter(|s| !s.is_empty() && *s != "-")
        .collect::<Vec<_>>()
        .join(" ")
}

fn validate_person_input(
    input: &PersonInput,
) -> AppResult<(String, String, Option<String>, Option<String>)> {
    let first = input.first_name.trim().to_string();
    let last = input.last_name.trim().to_string();
    let mother = input
        .mother_last_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);
    let notes = input
        .notes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);

    if first.is_empty() {
        return Err(AppError::Validation(
            "Los nombres de la persona son obligatorios.".to_string(),
        ));
    }
    if last.is_empty() {
        return Err(AppError::Validation(
            "El apellido paterno es obligatorio.".to_string(),
        ));
    }
    validate_max_len("Nombres", &first, MAX_PERSON_NAME_CHARS)?;
    validate_max_len("Apellido paterno", &last, MAX_PERSON_NAME_CHARS)?;
    if let Some(ref m) = mother {
        validate_max_len("Apellido materno", m, MAX_PERSON_NAME_CHARS)?;
    }
    if let Some(ref n) = notes {
        validate_max_len("Observaciones", n, MAX_PERSON_NOTES_CHARS)?;
    }

    Ok((first, last, mother, notes))
}

pub fn list_church_roles(conn: &Connection) -> AppResult<Vec<ChurchRole>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT id, clave, nombre_masculino, nombre_femenino, orden, activo
        FROM cargos_iglesia
        WHERE activo = 1
        ORDER BY orden ASC, nombre_masculino ASC
        "#,
    )?;
    let roles = stmt
        .query_map([], |row| {
            let active: i64 = row.get(5)?;
            Ok(ChurchRole {
                id: row.get(0)?,
                key: row.get(1)?,
                label_m: row.get(2)?,
                label_f: row.get(3)?,
                sort_order: row.get(4)?,
                active: active != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(roles)
}

fn load_person_roles_map(conn: &Connection) -> AppResult<HashMap<String, Vec<ChurchRole>>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT pc.persona_uuid, c.id, c.clave, c.nombre_masculino, c.nombre_femenino, c.orden, c.activo
        FROM persona_cargos pc
        INNER JOIN cargos_iglesia c ON c.id = pc.cargo_id
        WHERE c.activo = 1
        ORDER BY c.orden ASC, c.nombre_masculino ASC
        "#,
    )?;
    let mut map: HashMap<String, Vec<ChurchRole>> = HashMap::new();
    let rows = stmt.query_map([], |row| {
        let person_uuid: String = row.get(0)?;
        let active: i64 = row.get(6)?;
        Ok((
            person_uuid,
            ChurchRole {
                id: row.get(1)?,
                key: row.get(2)?,
                label_m: row.get(3)?,
                label_f: row.get(4)?,
                sort_order: row.get(5)?,
                active: active != 0,
            },
        ))
    })?;
    for item in rows {
        let (person_uuid, role) = item?;
        map.entry(person_uuid).or_default().push(role);
    }
    Ok(map)
}

fn replace_person_roles(conn: &Connection, person_uuid: &str, role_ids: &[i64]) -> AppResult<()> {
    conn.execute(
        "DELETE FROM persona_cargos WHERE persona_uuid = ?1",
        params![person_uuid],
    )?;
    for &role_id in role_ids {
        conn.execute(
            "INSERT OR IGNORE INTO persona_cargos (persona_uuid, cargo_id) VALUES (?1, ?2)",
            params![person_uuid, role_id],
        )?;
    }
    Ok(())
}

fn load_linked_users_map(conn: &Connection) -> AppResult<HashMap<String, Vec<PersonLinkedUser>>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, persona_uuid, usuario, nombre_visible, rol, activo
        FROM usuarios
        WHERE persona_uuid IS NOT NULL AND TRIM(persona_uuid) != ''
        ORDER BY CASE rol WHEN 'Administrador' THEN 1 WHEN 'Editor' THEN 2 ELSE 3 END, usuario ASC
        "#,
    )?;
    let mut map: HashMap<String, Vec<PersonLinkedUser>> = HashMap::new();
    let rows = stmt.query_map([], |row| {
        let person_uuid: String = row.get(1)?;
        let role_str: String = row.get(4)?;
        let active: i64 = row.get(5)?;
        Ok((
            person_uuid,
            PersonLinkedUser {
                uuid: row.get(0)?,
                username: row.get(2)?,
                display_name: row.get(3)?,
                role: UserRole::from_db_str(&role_str),
                active: active != 0,
            },
        ))
    })?;
    for item in rows {
        let (person_uuid, linked) = item?;
        map.entry(person_uuid).or_default().push(linked);
    }
    Ok(map)
}

fn map_person_row(
    row: &rusqlite::Row<'_>,
    linked_map: &HashMap<String, Vec<PersonLinkedUser>>,
    roles_map: &HashMap<String, Vec<ChurchRole>>,
) -> rusqlite::Result<Person> {
    let uuid: String = row.get("uuid")?;
    let ref_str: String = row.get("referencia")?;
    let active: i64 = row.get("activo")?;
    let vigencia: i64 = row.get("vigencia")?;
    Ok(Person {
        roles: roles_map.get(&uuid).cloned().unwrap_or_default(),
        linked_users: linked_map.get(&uuid).cloned().unwrap_or_default(),
        uuid,
        first_name: row.get("nombres")?,
        last_name: row.get("paterno")?,
        mother_last_name: row.get("materno")?,
        reference: PersonReference::from_db_str(&ref_str),
        notes: row.get("observaciones").ok().flatten(),
        active: active != 0,
        vigencia: vigencia != 0,
        created_by: row.get("creado_por")?,
        created_at: row.get("fecha_creacion")?,
        updated_by: row.get("modificado_por")?,
        updated_at: row.get("actualizado_en")?,
        deleted_at: row.get("eliminado_en")?,
        deleted_by: row.get("eliminado_por")?,
    })
}

pub fn list_people(conn: &Connection, include_deleted: bool) -> AppResult<Vec<Person>> {
    let linked_map = load_linked_users_map(conn)?;
    let roles_map = load_person_roles_map(conn)?;
    let sql = if include_deleted {
        r#"
        SELECT uuid, nombres, paterno, materno, referencia, observaciones, activo, vigencia,
               creado_por, fecha_creacion, modificado_por, actualizado_en,
               eliminado_en, eliminado_por
        FROM personas
        WHERE vigencia = 0
        ORDER BY eliminado_en DESC, paterno ASC, nombres ASC
        "#
    } else {
        r#"
        SELECT uuid, nombres, paterno, materno, referencia, observaciones, activo, vigencia,
               creado_por, fecha_creacion, modificado_por, actualizado_en,
               eliminado_en, eliminado_por
        FROM personas
        WHERE vigencia = 1
        ORDER BY activo DESC, paterno ASC, materno ASC, nombres ASC
        "#
    };
    let mut stmt = conn.prepare(sql)?;
    let people = stmt
        .query_map([], |row| map_person_row(row, &linked_map, &roles_map))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(people)
}

pub fn get_person_by_uuid(conn: &Connection, person_uuid: &str) -> AppResult<Person> {
    let linked_map = load_linked_users_map(conn)?;
    let roles_map = load_person_roles_map(conn)?;
    conn.query_row(
        r#"
        SELECT uuid, nombres, paterno, materno, referencia, observaciones, activo, vigencia,
               creado_por, fecha_creacion, modificado_por, actualizado_en,
               eliminado_en, eliminado_por
        FROM personas
        WHERE uuid = ?1
        "#,
        params![person_uuid],
        |row| map_person_row(row, &linked_map, &roles_map),
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound("Persona no encontrada.".to_string()))
}

pub fn create_person(
    conn: &Connection,
    actor_uuid: Option<&str>,
    input: &PersonInput,
) -> AppResult<Person> {
    let (first, last, mother, notes) = validate_person_input(input)?;
    let uuid = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        INSERT INTO personas (
            uuid, nombres, paterno, materno, referencia, observaciones,
            activo, vigencia, creado_por, fecha_creacion,
            modificado_por, fecha_modificacion, actualizado_en
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, 1, ?7, ?8, ?7, ?8, ?8)
        "#,
        params![
            uuid,
            first,
            last,
            mother,
            input.reference.to_db_str(),
            notes,
            actor_uuid,
            now
        ],
    )?;
    if !input.role_ids.is_empty() {
        replace_person_roles(conn, &uuid, &input.role_ids)?;
    }
    get_person_by_uuid(conn, &uuid)
}

pub fn update_person(
    conn: &Connection,
    actor: &User,
    person_uuid: &str,
    input: &PersonInput,
    active: bool,
) -> AppResult<Person> {
    let _existing = get_person_by_uuid(conn, person_uuid)?;
    let (first, last, mother, notes) = validate_person_input(input)?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE personas
        SET nombres = ?1, paterno = ?2, materno = ?3, referencia = ?4, observaciones = ?5,
            activo = ?6, modificado_por = ?7, fecha_modificacion = ?8, actualizado_en = ?8
        WHERE uuid = ?9
        "#,
        params![
            first,
            last,
            mother,
            input.reference.to_db_str(),
            notes,
            active as i64,
            actor.uuid,
            now,
            person_uuid
        ],
    )?;
    // Keep cached name fields on linked users in sync
    conn.execute(
        r#"
        UPDATE usuarios
        SET nombres = ?1, paterno = ?2, materno = ?3, actualizado_en = ?4
        WHERE persona_uuid = ?5
        "#,
        params![first, last, mother, now, person_uuid],
    )?;
    replace_person_roles(conn, person_uuid, &input.role_ids)?;
    get_person_by_uuid(conn, person_uuid)
}

pub fn delete_person(conn: &Connection, actor: &User, person_uuid: &str) -> AppResult<()> {
    let person = get_person_by_uuid(conn, person_uuid)?;
    if person.linked_users.iter().any(|u| u.active) {
        return Err(AppError::Validation(
            "No se puede dar de baja a esta persona mientras tenga usuarios activos vinculados. Desactiva primero sus usuarios."
                .to_string(),
        ));
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE personas
        SET activo = 0, vigencia = 0, eliminado_en = ?1, eliminado_por = ?2,
            modificado_por = ?2, fecha_modificacion = ?1, actualizado_en = ?1
        WHERE uuid = ?3
        "#,
        params![now, actor.uuid, person_uuid],
    )?;
    Ok(())
}

pub fn restore_person(conn: &Connection, actor: &User, person_uuid: &str) -> AppResult<Person> {
    let _existing = get_person_by_uuid(conn, person_uuid)?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE personas
        SET activo = 1, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL,
            modificado_por = ?1, fecha_modificacion = ?2, actualizado_en = ?2
        WHERE uuid = ?3
        "#,
        params![actor.uuid, now, person_uuid],
    )?;
    get_person_by_uuid(conn, person_uuid)
}
