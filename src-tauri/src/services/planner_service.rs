use crate::domain::{
    PersonReference, PlannerEvent, PlannerEventInput, PlannerPersonRef, PlannerRoleBlock, User,
};
use crate::error::{AppError, AppResult};
use crate::services::auth::security::validate_max_len;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;
use uuid::Uuid;

const ALLOWED_PLANNER_EVENT_TYPES: &[&str] = &[
    "culto", "oracion", "estudio", "ensayo", "jovenes", "especial", "otro",
];

pub fn ensure_planner_tables(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS eventos_culto (
            uuid TEXT PRIMARY KEY,
            titulo TEXT NOT NULL,
            tipo_evento TEXT NOT NULL DEFAULT 'culto',
            fecha TEXT,
            hora_inicio TEXT,
            hora_fin TEXT,
            espacio_uuid TEXT REFERENCES espacios_iglesia(uuid) ON DELETE SET NULL,
            direccion TEXT,
            encargado_persona_uuid TEXT REFERENCES personas(uuid) ON DELETE SET NULL,
            lista_culto_uuid TEXT REFERENCES listas_culto(uuid) ON DELETE SET NULL,
            observaciones TEXT,
            activo INTEGER NOT NULL DEFAULT 1,
            vigencia INTEGER NOT NULL DEFAULT 1,
            creado_por TEXT,
            fecha_creacion TEXT NOT NULL,
            modificado_por TEXT,
            fecha_modificacion TEXT NOT NULL,
            eliminado_en TEXT,
            eliminado_por TEXT,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS evento_bloques_rol (
            uuid TEXT PRIMARY KEY,
            evento_uuid TEXT NOT NULL REFERENCES eventos_culto(uuid) ON DELETE CASCADE,
            tipo_rol TEXT NOT NULL,
            etiqueta TEXT,
            orden INTEGER NOT NULL DEFAULT 0,
            notas TEXT,
            personas_externas_json TEXT
        );

        CREATE TABLE IF NOT EXISTS evento_bloque_personas (
            bloque_uuid TEXT NOT NULL REFERENCES evento_bloques_rol(uuid) ON DELETE CASCADE,
            persona_uuid TEXT NOT NULL REFERENCES personas(uuid) ON DELETE CASCADE,
            PRIMARY KEY (bloque_uuid, persona_uuid)
        );

        CREATE TABLE IF NOT EXISTS evento_bloque_externos (
            uuid TEXT PRIMARY KEY,
            bloque_uuid TEXT NOT NULL REFERENCES evento_bloques_rol(uuid) ON DELETE CASCADE,
            nombre TEXT NOT NULL,
            orden INTEGER NOT NULL DEFAULT 0
        );

        CREATE INDEX IF NOT EXISTS idx_eventos_culto_fecha ON eventos_culto(vigencia, fecha, hora_inicio);
        CREATE INDEX IF NOT EXISTS idx_evento_bloques_evento ON evento_bloques_rol(evento_uuid, orden);
        CREATE INDEX IF NOT EXISTS idx_evento_bloque_personas_persona ON evento_bloque_personas(persona_uuid);
        CREATE INDEX IF NOT EXISTS idx_evento_bloque_externos_bloque ON evento_bloque_externos(bloque_uuid, orden);
        "#,
    )?;
    crate::db::schema::ensure_column_exists(
        conn,
        "eventos_culto",
        "espacio_uuid",
        "TEXT REFERENCES espacios_iglesia(uuid) ON DELETE SET NULL",
    )?;
    crate::db::schema::ensure_column_exists(
        conn,
        "evento_bloques_rol",
        "personas_externas_json",
        "TEXT",
    )?;
    migrate_legacy_external_people_json(conn)?;
    Ok(())
}

/// Idempotently migrates legacy `evento_bloques_rol.personas_externas_json` into
/// the normalized `evento_bloque_externos` table.
fn migrate_legacy_external_people_json(conn: &Connection) -> AppResult<()> {
    let legacy_rows: Vec<(String, String)> = {
        let mut stmt = conn.prepare(
            r#"
            SELECT b.uuid, b.personas_externas_json
            FROM evento_bloques_rol b
            WHERE b.personas_externas_json IS NOT NULL
              AND TRIM(b.personas_externas_json) != ''
              AND NOT EXISTS (
                  SELECT 1 FROM evento_bloque_externos e WHERE e.bloque_uuid = b.uuid
              )
            "#,
        )?;
        let rows = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    for (block_uuid, raw_json) in legacy_rows {
        if let Ok(names) = serde_json::from_str::<Vec<String>>(&raw_json) {
            for (idx, name) in names.into_iter().enumerate() {
                let trimmed = name.trim();
                if trimmed.is_empty() {
                    continue;
                }
                conn.execute(
                    r#"
                    INSERT INTO evento_bloque_externos (uuid, bloque_uuid, nombre, orden)
                    VALUES (?1, ?2, ?3, ?4)
                    "#,
                    params![Uuid::new_v4().to_string(), block_uuid, trimmed, idx as i64],
                )?;
            }
        }
        conn.execute(
            "UPDATE evento_bloques_rol SET personas_externas_json = NULL WHERE uuid = ?1",
            params![block_uuid],
        )?;
    }
    Ok(())
}

fn clean_opt(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
}

fn is_valid_hhmm(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 5 || bytes[2] != b':' {
        return false;
    }
    let Ok(h) = value[0..2].parse::<u8>() else {
        return false;
    };
    let Ok(m) = value[3..5].parse::<u8>() else {
        return false;
    };
    h <= 23 && m <= 59
}

fn load_people_ref_map(conn: &Connection) -> AppResult<HashMap<String, PlannerPersonRef>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, nombres, paterno, materno, referencia
        FROM personas
        "#,
    )?;
    let mut map = HashMap::new();
    let rows = stmt.query_map([], |row| {
        let ref_str: String = row.get(4)?;
        Ok(PlannerPersonRef {
            uuid: row.get(0)?,
            first_name: row.get(1)?,
            last_name: row.get(2)?,
            mother_last_name: row.get(3)?,
            reference: PersonReference::from_db_str(&ref_str),
        })
    })?;
    for item in rows {
        let p = item?;
        map.insert(p.uuid.clone(), p);
    }
    Ok(map)
}

fn load_blocks_by_event(
    conn: &Connection,
    people_map: &HashMap<String, PlannerPersonRef>,
) -> AppResult<HashMap<String, Vec<PlannerRoleBlock>>> {
    let mut people_by_block: HashMap<String, Vec<PlannerPersonRef>> = HashMap::new();
    {
        let mut stmt = conn.prepare(
            r#"
            SELECT bp.bloque_uuid, bp.persona_uuid
            FROM evento_bloque_personas bp
            INNER JOIN personas p ON p.uuid = bp.persona_uuid
            WHERE p.vigencia = 1
            ORDER BY p.paterno ASC, p.nombres ASC
            "#,
        )?;
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?;
        for item in rows {
            let (block_uuid, person_uuid) = item?;
            if let Some(person) = people_map.get(&person_uuid) {
                people_by_block
                    .entry(block_uuid)
                    .or_default()
                    .push(person.clone());
            }
        }
    }

    let mut externals_by_block: HashMap<String, Vec<String>> = HashMap::new();
    {
        let mut stmt = conn.prepare(
            r#"
            SELECT bloque_uuid, nombre
            FROM evento_bloque_externos
            ORDER BY orden ASC, rowid ASC
            "#,
        )?;
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?;
        for item in rows {
            let (block_uuid, name) = item?;
            externals_by_block.entry(block_uuid).or_default().push(name);
        }
    }

    let mut blocks_by_event: HashMap<String, Vec<PlannerRoleBlock>> = HashMap::new();
    {
        let mut stmt = conn.prepare(
            r#"
            SELECT uuid, evento_uuid, tipo_rol, etiqueta, orden, notas
            FROM evento_bloques_rol
            ORDER BY orden ASC, rowid ASC
            "#,
        )?;
        let rows = stmt.query_map([], |row| {
            let uuid: String = row.get(0)?;
            let event_uuid: String = row.get(1)?;
            Ok((
                event_uuid,
                PlannerRoleBlock {
                    people: people_by_block.remove(&uuid).unwrap_or_default(),
                    external_people: externals_by_block.remove(&uuid).unwrap_or_default(),
                    uuid,
                    role_type: row.get(2)?,
                    label: row.get(3)?,
                    sort_order: row.get(4)?,
                    notes: row.get(5)?,
                },
            ))
        })?;
        for item in rows {
            let (event_uuid, block) = item?;
            blocks_by_event.entry(event_uuid).or_default().push(block);
        }
    }

    Ok(blocks_by_event)
}

fn map_event_row(
    row: &rusqlite::Row<'_>,
    people_map: &HashMap<String, PlannerPersonRef>,
    blocks_by_event: &mut HashMap<String, Vec<PlannerRoleBlock>>,
) -> rusqlite::Result<PlannerEvent> {
    let uuid: String = row.get("uuid")?;
    let coordinator_uuid: Option<String> = row.get("encargado_persona_uuid")?;
    let coordinator = coordinator_uuid
        .as_deref()
        .and_then(|id| people_map.get(id).cloned());
    let active: i64 = row.get("activo")?;
    let vigencia: i64 = row.get("vigencia")?;
    Ok(PlannerEvent {
        blocks: blocks_by_event.remove(&uuid).unwrap_or_default(),
        uuid,
        title: row.get("titulo")?,
        event_type: row.get("tipo_evento")?,
        event_date: row.get("fecha")?,
        start_time: row.get("hora_inicio")?,
        end_time: row.get("hora_fin")?,
        space_uuid: row.get("espacio_uuid")?,
        space_name: row.get("espacio_nombre")?,
        address: row.get("direccion")?,
        coordinator_person_uuid: coordinator_uuid,
        coordinator,
        setlist_uuid: row.get("lista_culto_uuid")?,
        setlist_name: row.get("lista_culto_nombre")?,
        notes: row.get("observaciones")?,
        active: active != 0,
        vigencia: vigencia != 0,
        created_at: row.get("fecha_creacion")?,
        updated_at: row.get("actualizado_en")?,
    })
}

pub fn list_planner_events(conn: &Connection, include_deleted: bool) -> AppResult<Vec<PlannerEvent>> {
    ensure_planner_tables(conn)?;
    let people_map = load_people_ref_map(conn)?;
    let mut blocks_by_event = load_blocks_by_event(conn, &people_map)?;
    let sql = if include_deleted {
        r#"
        SELECT e.uuid, e.titulo, e.tipo_evento, e.fecha, e.hora_inicio, e.hora_fin,
               e.espacio_uuid, sp.nombre AS espacio_nombre,
               e.direccion, e.encargado_persona_uuid, e.lista_culto_uuid,
               l.nombre AS lista_culto_nombre, e.observaciones, e.activo, e.vigencia,
               e.fecha_creacion, e.actualizado_en
        FROM eventos_culto e
        LEFT JOIN listas_culto l ON l.uuid = e.lista_culto_uuid
        LEFT JOIN espacios_iglesia sp ON sp.uuid = e.espacio_uuid
        WHERE e.vigencia = 0
        ORDER BY e.eliminado_en DESC, e.fecha DESC, e.titulo ASC
        "#
    } else {
        r#"
        SELECT e.uuid, e.titulo, e.tipo_evento, e.fecha, e.hora_inicio, e.hora_fin,
               e.espacio_uuid, sp.nombre AS espacio_nombre,
               e.direccion, e.encargado_persona_uuid, e.lista_culto_uuid,
               l.nombre AS lista_culto_nombre, e.observaciones, e.activo, e.vigencia,
               e.fecha_creacion, e.actualizado_en
        FROM eventos_culto e
        LEFT JOIN listas_culto l ON l.uuid = e.lista_culto_uuid
        LEFT JOIN espacios_iglesia sp ON sp.uuid = e.espacio_uuid
        WHERE e.vigencia = 1
        ORDER BY CASE WHEN e.fecha IS NULL OR TRIM(e.fecha) = '' THEN 1 ELSE 0 END ASC,
                 e.fecha ASC, e.hora_inicio ASC, e.titulo ASC
        "#
    };
    let mut stmt = conn.prepare(sql)?;
    let events = stmt
        .query_map([], |row| map_event_row(row, &people_map, &mut blocks_by_event))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(events)
}

pub fn get_planner_event_by_uuid(conn: &Connection, event_uuid: &str) -> AppResult<PlannerEvent> {
    ensure_planner_tables(conn)?;
    let people_map = load_people_ref_map(conn)?;
    let mut blocks_by_event = load_blocks_by_event(conn, &people_map)?;
    conn.query_row(
        r#"
        SELECT e.uuid, e.titulo, e.tipo_evento, e.fecha, e.hora_inicio, e.hora_fin,
               e.espacio_uuid, sp.nombre AS espacio_nombre,
               e.direccion, e.encargado_persona_uuid, e.lista_culto_uuid,
               l.nombre AS lista_culto_nombre, e.observaciones, e.activo, e.vigencia,
               e.fecha_creacion, e.actualizado_en
        FROM eventos_culto e
        LEFT JOIN listas_culto l ON l.uuid = e.lista_culto_uuid
        LEFT JOIN espacios_iglesia sp ON sp.uuid = e.espacio_uuid
        WHERE e.uuid = ?1
        "#,
        params![event_uuid],
        |row| map_event_row(row, &people_map, &mut blocks_by_event),
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound("Evento no encontrado.".to_string()))
}

pub fn save_planner_event(
    conn: &Connection,
    actor: &User,
    input: PlannerEventInput,
) -> AppResult<PlannerEvent> {
    ensure_planner_tables(conn)?;
    let title = input.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::Validation(
            "El título del evento es obligatorio.".to_string(),
        ));
    }
    validate_max_len("Título del evento", &title, 120)?;

    let event_type = input.event_type.trim().to_ascii_lowercase();
    let clean_type = if ALLOWED_PLANNER_EVENT_TYPES.contains(&event_type.as_str()) {
        event_type
    } else {
        "otro".to_string()
    };
    let event_date = clean_opt(input.event_date.as_deref());
    let start_time = clean_opt(input.start_time.as_deref());
    let end_time = clean_opt(input.end_time.as_deref());
    if let Some(ref st) = start_time {
        if !is_valid_hhmm(st) {
            return Err(AppError::Validation(
                "La hora de inicio debe tener formato HH:MM.".to_string(),
            ));
        }
    }
    if let Some(ref et) = end_time {
        if !is_valid_hhmm(et) {
            return Err(AppError::Validation(
                "La hora de término debe tener formato HH:MM.".to_string(),
            ));
        }
        if let Some(ref st) = start_time {
            if et.as_str() < st.as_str() {
                return Err(AppError::Validation(
                    "La hora de término no puede ser anterior a la hora de inicio.".to_string(),
                ));
            }
        }
    }

    let space_uuid = clean_opt(input.space_uuid.as_deref());
    if let Some(ref sid) = space_uuid {
        let exists: bool = conn
            .query_row(
                "SELECT 1 FROM espacios_iglesia WHERE uuid = ?1 LIMIT 1",
                params![sid],
                |_| Ok(true),
            )
            .optional()?
            .unwrap_or(false);
        if !exists {
            return Err(AppError::NotFound(
                "El espacio seleccionado no existe.".to_string(),
            ));
        }
    }
    let address = clean_opt(input.address.as_deref());
    let coordinator_uuid = clean_opt(input.coordinator_person_uuid.as_deref());
    let setlist_uuid = clean_opt(input.setlist_uuid.as_deref());
    let notes = clean_opt(input.notes.as_deref());

    if let Some(ref addr) = address {
        validate_max_len("Dirección", addr, 200)?;
    }
    if let Some(ref n) = notes {
        validate_max_len("Observaciones", n, 1000)?;
    }

    let now = Utc::now().to_rfc3339();
    let tx = conn.unchecked_transaction()?;

    let event_uuid = match clean_opt(input.uuid.as_deref()) {
        Some(existing_uuid) => {
            let affected = tx.execute(
                r#"
                UPDATE eventos_culto
                SET titulo = ?1, tipo_evento = ?2, fecha = ?3, hora_inicio = ?4, hora_fin = ?5,
                    espacio_uuid = ?6, direccion = ?7, encargado_persona_uuid = ?8, lista_culto_uuid = ?9,
                    observaciones = ?10, modificado_por = ?11, fecha_modificacion = ?12, actualizado_en = ?12
                WHERE uuid = ?13
                "#,
                params![
                    title,
                    clean_type,
                    event_date,
                    start_time,
                    end_time,
                    space_uuid,
                    address,
                    coordinator_uuid,
                    setlist_uuid,
                    notes,
                    actor.uuid,
                    now,
                    existing_uuid
                ],
            )?;
            if affected == 0 {
                return Err(AppError::NotFound("Evento no encontrado.".to_string()));
            }
            existing_uuid
        }
        None => {
            let new_uuid = Uuid::new_v4().to_string();
            tx.execute(
                r#"
                INSERT INTO eventos_culto (
                    uuid, titulo, tipo_evento, fecha, hora_inicio, hora_fin,
                    espacio_uuid, direccion, encargado_persona_uuid, lista_culto_uuid, observaciones,
                    activo, vigencia, creado_por, fecha_creacion,
                    modificado_por, fecha_modificacion, actualizado_en
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 1, 1, ?12, ?13, ?12, ?13, ?13)
                "#,
                params![
                    new_uuid,
                    title,
                    clean_type,
                    event_date,
                    start_time,
                    end_time,
                    space_uuid,
                    address,
                    coordinator_uuid,
                    setlist_uuid,
                    notes,
                    actor.uuid,
                    now
                ],
            )?;
            new_uuid
        }
    };

    // Replace role blocks, their assigned people, and normalized external guests atomically
    tx.execute(
        "DELETE FROM evento_bloques_rol WHERE evento_uuid = ?1",
        params![event_uuid],
    )?;

    for (idx, block) in input.blocks.iter().enumerate() {
        let role_type = block.role_type.trim().to_ascii_lowercase();
        if role_type.is_empty() {
            continue;
        }
        let block_uuid = Uuid::new_v4().to_string();
        let label = clean_opt(block.label.as_deref());
        let block_notes = clean_opt(block.notes.as_deref());
        let mut clean_externals: Vec<String> = Vec::new();
        for ext in &block.external_people {
            let trimmed = ext.trim();
            if trimmed.is_empty() {
                continue;
            }
            validate_max_len("Persona externa", trimmed, 120)?;
            if !clean_externals
                .iter()
                .any(|existing| existing.eq_ignore_ascii_case(trimmed))
            {
                clean_externals.push(trimmed.to_string());
            }
        }
        tx.execute(
            r#"
            INSERT INTO evento_bloques_rol (uuid, evento_uuid, tipo_rol, etiqueta, orden, notas, personas_externas_json)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL)
            "#,
            params![block_uuid, event_uuid, role_type, label, idx as i64, block_notes],
        )?;
        for person_uuid in &block.person_uuids {
            let pid = person_uuid.trim();
            if pid.is_empty() {
                continue;
            }
            tx.execute(
                "INSERT OR IGNORE INTO evento_bloque_personas (bloque_uuid, persona_uuid) VALUES (?1, ?2)",
                params![block_uuid, pid],
            )?;
        }
        for (ext_idx, ext_name) in clean_externals.into_iter().enumerate() {
            tx.execute(
                r#"
                INSERT INTO evento_bloque_externos (uuid, bloque_uuid, nombre, orden)
                VALUES (?1, ?2, ?3, ?4)
                "#,
                params![
                    Uuid::new_v4().to_string(),
                    block_uuid,
                    ext_name,
                    ext_idx as i64
                ],
            )?;
        }
    }

    tx.commit()?;
    get_planner_event_by_uuid(conn, &event_uuid)
}

pub fn delete_planner_event(conn: &Connection, actor: &User, event_uuid: &str) -> AppResult<()> {
    let _ = get_planner_event_by_uuid(conn, event_uuid)?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE eventos_culto
        SET activo = 0, vigencia = 0, eliminado_en = ?1, eliminado_por = ?2,
            modificado_por = ?2, fecha_modificacion = ?1, actualizado_en = ?1
        WHERE uuid = ?3
        "#,
        params![now, actor.uuid, event_uuid],
    )?;
    Ok(())
}

pub fn restore_planner_event(
    conn: &Connection,
    actor: &User,
    event_uuid: &str,
) -> AppResult<PlannerEvent> {
    let _ = get_planner_event_by_uuid(conn, event_uuid)?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE eventos_culto
        SET activo = 1, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL,
            modificado_por = ?1, fecha_modificacion = ?2, actualizado_en = ?2
        WHERE uuid = ?3
        "#,
        params![actor.uuid, now, event_uuid],
    )?;
    get_planner_event_by_uuid(conn, event_uuid)
}
