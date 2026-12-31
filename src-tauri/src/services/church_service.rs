use crate::domain::{
    ChurchMinistry, ChurchMinistryInput, ChurchSchedule, ChurchScheduleInput, ChurchSpace,
    ChurchSpaceInput, MinistryPersonRef, MinistryScheduleSlot, MissionDonation,
    MissionDonationInput, PersonReference, User,
};
use crate::error::{AppError, AppResult};
use crate::services::auth::security::validate_max_len;
use chrono::{Local, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

const ALLOWED_EVENT_TYPES: &[&str] = &[
    "culto", "oracion", "estudio", "ensayo", "jovenes", "especial", "otro",
];
const MAX_MINISTRY_SCHEDULES: usize = 7;

pub fn ensure_church_admin_tables(conn: &Connection) -> AppResult<()> {
    crate::db::schema::ensure_column_exists(conn, "configuracion_iglesia", "denominacion", "TEXT")?;
    crate::db::schema::ensure_column_exists(
        conn,
        "configuracion_iglesia",
        "denominacion_otra",
        "TEXT",
    )?;
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS espacios_iglesia (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL,
            descripcion TEXT,
            capacidad INTEGER,
            ubicacion_interna TEXT,
            orden INTEGER NOT NULL DEFAULT 0,
            activo INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS espacio_equipamiento (
            espacio_uuid TEXT NOT NULL REFERENCES espacios_iglesia(uuid) ON DELETE CASCADE,
            equipo TEXT NOT NULL CHECK (equipo IN ('proyector', 'sonido', 'piano', 'aire', 'cocina', 'bano', 'streaming', 'pizarra')),
            PRIMARY KEY (espacio_uuid, equipo)
        );

        CREATE TABLE IF NOT EXISTS horarios_iglesia (
            uuid TEXT PRIMARY KEY,
            dia_semana INTEGER NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
            hora_inicio TEXT NOT NULL,
            hora_fin TEXT,
            tipo_evento TEXT NOT NULL DEFAULT 'culto',
            titulo TEXT NOT NULL,
            espacio_uuid TEXT REFERENCES espacios_iglesia(uuid) ON DELETE SET NULL,
            lugar TEXT,
            descripcion TEXT,
            orden INTEGER NOT NULL DEFAULT 0,
            activo INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ministerios_iglesia (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL,
            tipo TEXT NOT NULL DEFAULT 'ministerio' CHECK (tipo IN ('ministerio', 'grupo')),
            alcance TEXT NOT NULL DEFAULT 'iglesia' CHECK (alcance IN ('iglesia', 'externo')),
            es_misionero INTEGER NOT NULL DEFAULT 0,
            descripcion TEXT,
            encargado_usuario_uuid TEXT REFERENCES usuarios(uuid) ON DELETE SET NULL,
            horario_referencia TEXT,
            orden INTEGER NOT NULL DEFAULT 0,
            activo INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS donaciones_misiones (
            uuid TEXT PRIMARY KEY,
            fecha_donacion TEXT NOT NULL,
            destinatario_tipo TEXT NOT NULL CHECK (destinatario_tipo IN ('persona', 'ministerio')),
            destinatario_persona_uuid TEXT REFERENCES personas(uuid) ON DELETE SET NULL,
            destinatario_ministerio_uuid TEXT REFERENCES ministerios_iglesia(uuid) ON DELETE SET NULL,
            donante_tipo TEXT NOT NULL DEFAULT 'iglesia' CHECK (donante_tipo IN ('iglesia', 'persona', 'ministerio')),
            donante_persona_uuid TEXT REFERENCES personas(uuid) ON DELETE SET NULL,
            donante_ministerio_uuid TEXT REFERENCES ministerios_iglesia(uuid) ON DELETE SET NULL,
            incluye_dinero INTEGER NOT NULL DEFAULT 0,
            monto REAL,
            divisa TEXT,
            metodo_pago TEXT CHECK (metodo_pago IS NULL OR metodo_pago IN ('efectivo', 'transferencia')),
            referencia_transferencia TEXT,
            detalle_especies TEXT,
            notas TEXT,
            enviada INTEGER NOT NULL DEFAULT 0,
            enviada_en TEXT,
            creado_por TEXT REFERENCES usuarios(uuid) ON DELETE SET NULL,
            creado_en TEXT NOT NULL,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS donacion_mision_especies (
            donacion_uuid TEXT NOT NULL REFERENCES donaciones_misiones(uuid) ON DELETE CASCADE,
            categoria TEXT NOT NULL CHECK (categoria IN ('mercaderia', 'enseres', 'ropa', 'otro')),
            PRIMARY KEY (donacion_uuid, categoria)
        );

        CREATE TABLE IF NOT EXISTS ministerio_miembros (
            ministerio_uuid TEXT NOT NULL REFERENCES ministerios_iglesia(uuid) ON DELETE CASCADE,
            persona_uuid TEXT NOT NULL REFERENCES personas(uuid) ON DELETE CASCADE,
            rol TEXT NOT NULL DEFAULT 'miembro' CHECK (rol IN ('lider', 'miembro')),
            creado_en TEXT NOT NULL,
            PRIMARY KEY (ministerio_uuid, persona_uuid)
        );

        CREATE TABLE IF NOT EXISTS ministerio_horarios (
            uuid TEXT PRIMARY KEY,
            ministerio_uuid TEXT NOT NULL REFERENCES ministerios_iglesia(uuid) ON DELETE CASCADE,
            dia_semana INTEGER CHECK (dia_semana IS NULL OR dia_semana BETWEEN 0 AND 6),
            fecha TEXT,
            hora_inicio TEXT,
            hora_fin TEXT,
            nota TEXT,
            orden INTEGER NOT NULL DEFAULT 0
        );
        "#,
    )?;
    crate::db::schema::ensure_column_exists(
        conn,
        "ministerios_iglesia",
        "tipo",
        "TEXT NOT NULL DEFAULT 'ministerio'",
    )?;
    crate::db::schema::ensure_column_exists(
        conn,
        "ministerios_iglesia",
        "alcance",
        "TEXT NOT NULL DEFAULT 'iglesia'",
    )?;
    crate::db::schema::ensure_column_exists(
        conn,
        "ministerios_iglesia",
        "es_misionero",
        "INTEGER NOT NULL DEFAULT 0",
    )?;
    crate::db::schema::ensure_column_exists(
        conn,
        "espacios_iglesia",
        "ubicacion_interna",
        "TEXT",
    )?;
    for (tbl, col, def) in [
        ("espacios_iglesia", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("espacios_iglesia", "eliminado_en", "TEXT"),
        ("espacios_iglesia", "eliminado_por", "TEXT"),
        ("horarios_iglesia", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("horarios_iglesia", "eliminado_en", "TEXT"),
        ("horarios_iglesia", "eliminado_por", "TEXT"),
        ("ministerios_iglesia", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("ministerios_iglesia", "eliminado_en", "TEXT"),
        ("ministerios_iglesia", "eliminado_por", "TEXT"),
        ("donaciones_misiones", "activo", "INTEGER NOT NULL DEFAULT 1"),
        ("donaciones_misiones", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("donaciones_misiones", "eliminado_en", "TEXT"),
        ("donaciones_misiones", "eliminado_por", "TEXT"),
    ] {
        crate::db::schema::ensure_column_exists(conn, tbl, col, def)?;
    }
    crate::db::schema::ensure_column_exists(
        conn,
        "horarios_iglesia",
        "espacio_uuid",
        "TEXT REFERENCES espacios_iglesia(uuid) ON DELETE SET NULL",
    )?;
    crate::db::schema::ensure_column_exists(
        conn,
        "donaciones_misiones",
        "referencia_transferencia",
        "TEXT",
    )?;
    conn.execute_batch(
        r#"
        CREATE INDEX IF NOT EXISTS idx_espacios_iglesia_orden ON espacios_iglesia(orden, nombre);
        CREATE INDEX IF NOT EXISTS idx_horarios_iglesia_dia ON horarios_iglesia(dia_semana, hora_inicio, orden);
        CREATE INDEX IF NOT EXISTS idx_ministerios_iglesia_orden ON ministerios_iglesia(orden, nombre);
        CREATE INDEX IF NOT EXISTS idx_ministerios_iglesia_tipo ON ministerios_iglesia(tipo, activo, orden);
        CREATE INDEX IF NOT EXISTS idx_ministerio_miembros_persona ON ministerio_miembros(persona_uuid);
        CREATE INDEX IF NOT EXISTS idx_ministerio_miembros_rol ON ministerio_miembros(ministerio_uuid, rol);
        CREATE INDEX IF NOT EXISTS idx_ministerio_horarios_ministerio ON ministerio_horarios(ministerio_uuid, orden);
        CREATE INDEX IF NOT EXISTS idx_donaciones_misiones_fecha ON donaciones_misiones(fecha_donacion DESC, creado_en DESC);
        CREATE INDEX IF NOT EXISTS idx_donaciones_misiones_dest_persona ON donaciones_misiones(destinatario_persona_uuid);
        CREATE INDEX IF NOT EXISTS idx_donaciones_misiones_dest_min ON donaciones_misiones(destinatario_ministerio_uuid);
        "#,
    )?;

    migrate_legacy_ministry_data(conn)?;
    Ok(())
}

/// Idempotently migrates legacy `encargado_usuario_uuid` -> `ministerio_miembros`
/// and legacy `horario_referencia` (JSON or plain text) -> `ministerio_horarios`.
fn migrate_legacy_ministry_data(conn: &Connection) -> AppResult<()> {
    let now = Utc::now().to_rfc3339();

    // 1. Migrate legacy single user leader into normalized `ministerio_miembros` (rol = 'lider')
    let legacy_leaders: Vec<(String, String)> = {
        let mut stmt = conn.prepare(
            r#"
            SELECT m.uuid, u.persona_uuid
            FROM ministerios_iglesia m
            INNER JOIN usuarios u ON u.uuid = m.encargado_usuario_uuid
            WHERE m.encargado_usuario_uuid IS NOT NULL
              AND u.persona_uuid IS NOT NULL
              AND TRIM(u.persona_uuid) != ''
            "#,
        )?;
        let rows = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    for (ministry_uuid, person_uuid) in legacy_leaders {
        conn.execute(
            r#"
            INSERT OR IGNORE INTO ministerio_miembros (ministerio_uuid, persona_uuid, rol, creado_en)
            VALUES (?1, ?2, 'lider', ?3)
            "#,
            params![ministry_uuid, person_uuid, now],
        )?;
        conn.execute(
            "UPDATE ministerios_iglesia SET encargado_usuario_uuid = NULL WHERE uuid = ?1",
            params![ministry_uuid],
        )?;
    }

    // 2. Migrate legacy `horario_referencia` JSON / text into normalized `ministerio_horarios`
    let legacy_schedules: Vec<(String, String)> = {
        let mut stmt = conn.prepare(
            r#"
            SELECT m.uuid, m.horario_referencia
            FROM ministerios_iglesia m
            WHERE m.horario_referencia IS NOT NULL
              AND TRIM(m.horario_referencia) != ''
              AND NOT EXISTS (
                  SELECT 1 FROM ministerio_horarios mh WHERE mh.ministerio_uuid = m.uuid
              )
            "#,
        )?;
        let rows = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    for (ministry_uuid, raw) in legacy_schedules {
        let trimmed = raw.trim();
        let mut inserted = false;
        if trimmed.starts_with('[') {
            if let Ok(serde_json::Value::Array(arr)) =
                serde_json::from_str::<serde_json::Value>(trimmed)
            {
                for (idx, item) in arr.iter().enumerate() {
                    let day_of_week = item
                        .get("dayOfWeek")
                        .and_then(|v| v.as_i64())
                        .filter(|d| (0..=6).contains(d));
                    let date = clean_opt(item.get("date").and_then(|v| v.as_str()));
                    let start_time = clean_opt(item.get("startTime").and_then(|v| v.as_str()));
                    let end_time = clean_opt(item.get("endTime").and_then(|v| v.as_str()));
                    let note = clean_opt(item.get("note").and_then(|v| v.as_str()));
                    if day_of_week.is_none()
                        && date.is_none()
                        && start_time.is_none()
                        && end_time.is_none()
                        && note.is_none()
                    {
                        continue;
                    }
                    conn.execute(
                        r#"
                        INSERT INTO ministerio_horarios (
                            uuid, ministerio_uuid, dia_semana, fecha, hora_inicio, hora_fin, nota, orden
                        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                        "#,
                        params![
                            Uuid::new_v4().to_string(),
                            ministry_uuid,
                            day_of_week,
                            date,
                            start_time,
                            end_time,
                            note,
                            idx as i64
                        ],
                    )?;
                    inserted = true;
                }
            }
        }
        if !inserted && !trimmed.is_empty() {
            conn.execute(
                r#"
                INSERT INTO ministerio_horarios (
                    uuid, ministerio_uuid, dia_semana, fecha, hora_inicio, hora_fin, nota, orden
                ) VALUES (?1, ?2, NULL, NULL, NULL, NULL, ?3, 0)
                "#,
                params![Uuid::new_v4().to_string(), ministry_uuid, trimmed],
            )?;
        }
        conn.execute(
            "UPDATE ministerios_iglesia SET horario_referencia = NULL WHERE uuid = ?1",
            params![ministry_uuid],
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

fn ministry_kind_to_db(kind: &str) -> &'static str {
    match kind.trim().to_ascii_lowercase().as_str() {
        "group" | "grupo" => "grupo",
        _ => "ministerio",
    }
}

fn ministry_kind_from_db(db_val: &str) -> String {
    match db_val.trim().to_ascii_lowercase().as_str() {
        "grupo" | "group" => "group".to_string(),
        _ => "ministry".to_string(),
    }
}

fn ministry_scope_to_db(scope: &str) -> &'static str {
    match scope.trim().to_ascii_lowercase().as_str() {
        "external" | "externo" | "afuera" => "externo",
        _ => "iglesia",
    }
}

fn ministry_scope_from_db(db_val: &str) -> String {
    match db_val.trim().to_ascii_lowercase().as_str() {
        "externo" | "external" => "external".to_string(),
        _ => "church".to_string(),
    }
}

pub fn list_church_schedules(
    conn: &Connection,
    include_deleted: bool,
) -> AppResult<Vec<ChurchSchedule>> {
    ensure_church_admin_tables(conn)?;
    let vigencia_filter = if include_deleted { 0 } else { 1 };
    let mut stmt = conn.prepare(
        r#"
        SELECT h.uuid, h.dia_semana, h.hora_inicio, h.hora_fin, h.tipo_evento, h.titulo,
               h.espacio_uuid, e.nombre AS espacio_nombre, h.lugar, h.descripcion, h.orden,
               h.activo, COALESCE(h.vigencia, 1), h.actualizado_en
        FROM horarios_iglesia h
        LEFT JOIN espacios_iglesia e ON e.uuid = h.espacio_uuid AND COALESCE(e.vigencia, 1) = 1
        WHERE COALESCE(h.vigencia, 1) = ?1
        ORDER BY h.dia_semana ASC, h.hora_inicio ASC, h.orden ASC, h.titulo ASC
        "#,
    )?;
    let rows = stmt
        .query_map(params![vigencia_filter], |row| {
            let active: i64 = row.get(11)?;
            let vigencia: i64 = row.get(12)?;
            Ok(ChurchSchedule {
                uuid: row.get(0)?,
                day_of_week: row.get(1)?,
                start_time: row.get(2)?,
                end_time: row.get(3)?,
                event_type: row.get(4)?,
                title: row.get(5)?,
                space_uuid: row.get(6)?,
                space_name: row.get(7)?,
                location: row.get(8)?,
                description: row.get(9)?,
                sort_order: row.get(10)?,
                active: active != 0,
                vigencia: vigencia != 0,
                updated_at: row.get(13)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn save_church_schedule(
    conn: &Connection,
    actor: &User,
    input: ChurchScheduleInput,
) -> AppResult<ChurchSchedule> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede editar los horarios de la iglesia.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    if !(0..=6).contains(&input.day_of_week) {
        return Err(AppError::Validation("Día de la semana inválido.".to_string()));
    }
    let start_time = input.start_time.trim().to_string();
    if start_time.is_empty() || !is_valid_hhmm(&start_time) {
        return Err(AppError::Validation(
            "La hora de inicio es obligatoria (formato HH:MM).".to_string(),
        ));
    }
    let end_time = clean_opt(input.end_time.as_deref());
    if let Some(ref et) = end_time {
        if !is_valid_hhmm(et) {
            return Err(AppError::Validation(
                "La hora de término debe tener formato HH:MM.".to_string(),
            ));
        }
        if et.as_str() < start_time.as_str() {
            return Err(AppError::Validation(
                "La hora de término no puede ser anterior a la hora de inicio.".to_string(),
            ));
        }
    }
    let title = input.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::Validation(
            "El título del horario es obligatorio.".to_string(),
        ));
    }
    validate_max_len("Título del horario", &title, 120)?;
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
    let location = clean_opt(input.location.as_deref());
    let description = clean_opt(input.description.as_deref());
    if let Some(ref loc) = location {
        validate_max_len("Lugar", loc, 160)?;
    }
    if let Some(ref desc) = description {
        validate_max_len("Descripción", desc, 400)?;
    }
    let event_type = input.event_type.trim().to_ascii_lowercase();
    let clean_type = if ALLOWED_EVENT_TYPES.contains(&event_type.as_str()) {
        event_type
    } else {
        "otro".to_string()
    };
    let now = Utc::now().to_rfc3339();
    let active_flag = if input.active { 1 } else { 0 };

    let uuid = match clean_opt(input.uuid.as_deref()) {
        Some(existing_uuid) => {
            let affected = conn.execute(
                r#"
                UPDATE horarios_iglesia
                SET dia_semana = ?1, hora_inicio = ?2, hora_fin = ?3, tipo_evento = ?4,
                    titulo = ?5, espacio_uuid = ?6, lugar = ?7, descripcion = ?8, orden = ?9,
                    activo = ?10, actualizado_en = ?11
                WHERE uuid = ?12
                "#,
                params![
                    input.day_of_week,
                    start_time,
                    end_time,
                    clean_type,
                    title,
                    space_uuid,
                    location,
                    description,
                    input.sort_order,
                    active_flag,
                    now,
                    existing_uuid
                ],
            )?;
            if affected == 0 {
                return Err(AppError::NotFound("Horario no encontrado.".to_string()));
            }
            existing_uuid
        }
        None => {
            let new_uuid = Uuid::new_v4().to_string();
            conn.execute(
                r#"
                INSERT INTO horarios_iglesia (
                    uuid, dia_semana, hora_inicio, hora_fin, tipo_evento, titulo,
                    espacio_uuid, lugar, descripcion, orden, activo, actualizado_en
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
                "#,
                params![
                    new_uuid,
                    input.day_of_week,
                    start_time,
                    end_time,
                    clean_type,
                    title,
                    space_uuid,
                    location,
                    description,
                    input.sort_order,
                    active_flag,
                    now
                ],
            )?;
            new_uuid
        }
    };

    get_church_schedule_by_uuid(conn, &uuid)
}

fn get_church_schedule_by_uuid(conn: &Connection, uuid: &str) -> AppResult<ChurchSchedule> {
    conn.query_row(
        r#"
        SELECT h.uuid, h.dia_semana, h.hora_inicio, h.hora_fin, h.tipo_evento, h.titulo,
               h.espacio_uuid, e.nombre AS espacio_nombre, h.lugar, h.descripcion, h.orden,
               h.activo, COALESCE(h.vigencia, 1), h.actualizado_en
        FROM horarios_iglesia h
        LEFT JOIN espacios_iglesia e ON e.uuid = h.espacio_uuid AND COALESCE(e.vigencia, 1) = 1
        WHERE h.uuid = ?1
        "#,
        params![uuid],
        |row| {
            let active: i64 = row.get(11)?;
            let vigencia: i64 = row.get(12)?;
            Ok(ChurchSchedule {
                uuid: row.get(0)?,
                day_of_week: row.get(1)?,
                start_time: row.get(2)?,
                end_time: row.get(3)?,
                event_type: row.get(4)?,
                title: row.get(5)?,
                space_uuid: row.get(6)?,
                space_name: row.get(7)?,
                location: row.get(8)?,
                description: row.get(9)?,
                sort_order: row.get(10)?,
                active: active != 0,
                vigencia: vigencia != 0,
                updated_at: row.get(13)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound("Horario no encontrado.".to_string()))
}

pub fn delete_church_schedule(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede eliminar horarios.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let now = Utc::now().to_rfc3339();
    let affected = conn.execute(
        r#"
        UPDATE horarios_iglesia
        SET activo = 0, vigencia = 0, eliminado_en = ?1, eliminado_por = ?2, actualizado_en = ?1
        WHERE uuid = ?3
        "#,
        params![now, actor.uuid, uuid],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound("Horario no encontrado.".to_string()));
    }
    Ok(())
}

pub fn restore_church_schedule(
    conn: &Connection,
    actor: &User,
    uuid: &str,
) -> AppResult<ChurchSchedule> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede restaurar horarios.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let now = Utc::now().to_rfc3339();
    let affected = conn.execute(
        r#"
        UPDATE horarios_iglesia
        SET activo = 1, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL, actualizado_en = ?1
        WHERE uuid = ?2
        "#,
        params![now, uuid],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound("Horario no encontrado.".to_string()));
    }
    get_church_schedule_by_uuid(conn, uuid)
}

fn load_ministry_members_map(
    conn: &Connection,
) -> AppResult<(
    HashMap<String, Vec<MinistryPersonRef>>,
    HashMap<String, Vec<MinistryPersonRef>>,
)> {
    let mut stmt = conn.prepare(
        r#"
        SELECT mm.ministerio_uuid, mm.rol,
               p.uuid, p.nombres, p.paterno, p.materno, p.referencia, p.activo
        FROM ministerio_miembros mm
        INNER JOIN personas p ON p.uuid = mm.persona_uuid
        WHERE p.vigencia = 1
        ORDER BY p.paterno ASC, p.nombres ASC
        "#,
    )?;
    let mut leaders_map: HashMap<String, Vec<MinistryPersonRef>> = HashMap::new();
    let mut members_map: HashMap<String, Vec<MinistryPersonRef>> = HashMap::new();

    let rows = stmt.query_map([], |row| {
        let ministry_uuid: String = row.get(0)?;
        let role: String = row.get(1)?;
        let ref_str: String = row.get(6)?;
        let active: i64 = row.get(7)?;
        Ok((
            ministry_uuid,
            role,
            MinistryPersonRef {
                uuid: row.get(2)?,
                first_name: row.get(3)?,
                last_name: row.get(4)?,
                mother_last_name: row.get(5)?,
                reference: PersonReference::from_db_str(&ref_str),
                active: active != 0,
            },
        ))
    })?;

    for row in rows {
        let (ministry_uuid, role, person) = row?;
        if role == "lider" {
            leaders_map.entry(ministry_uuid).or_default().push(person);
        } else {
            members_map.entry(ministry_uuid).or_default().push(person);
        }
    }

    Ok((leaders_map, members_map))
}

fn load_ministry_schedules_map(
    conn: &Connection,
) -> AppResult<HashMap<String, Vec<MinistryScheduleSlot>>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, ministerio_uuid, dia_semana, fecha, hora_inicio, hora_fin, nota, orden
        FROM ministerio_horarios
        ORDER BY orden ASC, dia_semana ASC, fecha ASC, hora_inicio ASC
        "#,
    )?;
    let mut map: HashMap<String, Vec<MinistryScheduleSlot>> = HashMap::new();
    let rows = stmt.query_map([], |row| {
        let ministry_uuid: String = row.get(1)?;
        Ok((
            ministry_uuid,
            MinistryScheduleSlot {
                uuid: row.get(0)?,
                day_of_week: row.get(2)?,
                date: row.get(3)?,
                start_time: row.get(4)?,
                end_time: row.get(5)?,
                note: row.get(6)?,
                sort_order: row.get(7)?,
            },
        ))
    })?;
    for row in rows {
        let (ministry_uuid, slot) = row?;
        map.entry(ministry_uuid).or_default().push(slot);
    }
    Ok(map)
}

fn hydrate_single_ministry(conn: &Connection, uuid: &str) -> AppResult<ChurchMinistry> {
    let (mut leaders_map, mut members_map) = load_ministry_members_map(conn)?;
    let mut schedules_map = load_ministry_schedules_map(conn)?;

    conn.query_row(
        r#"
        SELECT uuid, nombre, tipo, COALESCE(alcance, 'iglesia'), COALESCE(es_misionero, 0),
               descripcion, orden, activo, COALESCE(vigencia, 1), actualizado_en
        FROM ministerios_iglesia
        WHERE uuid = ?1
        "#,
        params![uuid],
        |row| {
            let id: String = row.get(0)?;
            let kind_db: String = row.get(2)?;
            let scope_db: String = row.get(3)?;
            let is_miss: i64 = row.get(4)?;
            let active: i64 = row.get(7)?;
            let vigencia: i64 = row.get(8)?;
            Ok(ChurchMinistry {
                uuid: id.clone(),
                name: row.get(1)?,
                kind: ministry_kind_from_db(&kind_db),
                scope: ministry_scope_from_db(&scope_db),
                is_missionary: is_miss != 0,
                description: row.get(5)?,
                leaders: leaders_map.remove(&id).unwrap_or_default(),
                members: members_map.remove(&id).unwrap_or_default(),
                schedules: schedules_map.remove(&id).unwrap_or_default(),
                sort_order: row.get(6)?,
                active: active != 0,
                vigencia: vigencia != 0,
                updated_at: row.get(9)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound("Ministerio o grupo no encontrado.".to_string()))
}

pub fn list_church_ministries(
    conn: &Connection,
    include_deleted: bool,
) -> AppResult<Vec<ChurchMinistry>> {
    ensure_church_admin_tables(conn)?;
    let (mut leaders_map, mut members_map) = load_ministry_members_map(conn)?;
    let mut schedules_map = load_ministry_schedules_map(conn)?;
    let vigencia_filter = if include_deleted { 0 } else { 1 };

    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, nombre, tipo, COALESCE(alcance, 'iglesia'), COALESCE(es_misionero, 0),
               descripcion, orden, activo, COALESCE(vigencia, 1), actualizado_en
        FROM ministerios_iglesia
        WHERE COALESCE(vigencia, 1) = ?1
        ORDER BY activo DESC, orden ASC, nombre ASC
        "#,
    )?;
    let rows = stmt
        .query_map(params![vigencia_filter], |row| {
            let id: String = row.get(0)?;
            let kind_db: String = row.get(2)?;
            let scope_db: String = row.get(3)?;
            let is_miss: i64 = row.get(4)?;
            let active: i64 = row.get(7)?;
            let vigencia: i64 = row.get(8)?;
            Ok(ChurchMinistry {
                uuid: id.clone(),
                name: row.get(1)?,
                kind: ministry_kind_from_db(&kind_db),
                scope: ministry_scope_from_db(&scope_db),
                is_missionary: is_miss != 0,
                description: row.get(5)?,
                leaders: leaders_map.remove(&id).unwrap_or_default(),
                members: members_map.remove(&id).unwrap_or_default(),
                schedules: schedules_map.remove(&id).unwrap_or_default(),
                sort_order: row.get(6)?,
                active: active != 0,
                vigencia: vigencia != 0,
                updated_at: row.get(9)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn save_church_ministry(
    conn: &Connection,
    actor: &User,
    input: ChurchMinistryInput,
) -> AppResult<ChurchMinistry> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede editar los ministerios y grupos.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Validation(
            "El nombre es obligatorio.".to_string(),
        ));
    }
    validate_max_len("Nombre", &name, 100)?;
    let kind_db = ministry_kind_to_db(&input.kind);
    let scope_db = ministry_scope_to_db(&input.scope);
    let is_missionary_flag = if input.is_missionary { 1 } else { 0 };
    let description = clean_opt(input.description.as_deref());
    if let Some(ref desc) = description {
        validate_max_len("Descripción", desc, 500)?;
    }

    // Deduplicate leaders & members (a person cannot be duplicated; leader takes precedence)
    let mut seen_people: HashSet<String> = HashSet::new();
    let mut clean_leaders: Vec<String> = Vec::new();
    for raw_id in &input.leader_person_uuids {
        let id = raw_id.trim().to_string();
        if !id.is_empty() && seen_people.insert(id.clone()) {
            clean_leaders.push(id);
        }
    }
    let mut clean_members: Vec<String> = Vec::new();
    for raw_id in &input.member_person_uuids {
        let id = raw_id.trim().to_string();
        if !id.is_empty() && seen_people.insert(id.clone()) {
            clean_members.push(id);
        }
    }

    // Validate schedule slots
    let mut clean_slots: Vec<(Option<i64>, Option<String>, Option<String>, Option<String>, Option<String>)> =
        Vec::new();
    for slot in &input.schedules {
        if let Some(d) = slot.day_of_week {
            if !(0..=6).contains(&d) {
                return Err(AppError::Validation("Día de la semana inválido en horario.".to_string()));
            }
        }
        let date = clean_opt(slot.date.as_deref());
        let start_time = clean_opt(slot.start_time.as_deref());
        let end_time = clean_opt(slot.end_time.as_deref());
        let note = clean_opt(slot.note.as_deref());
        if let Some(ref st) = start_time {
            if !is_valid_hhmm(st) {
                return Err(AppError::Validation(
                    "La hora de inicio del horario debe tener formato HH:MM.".to_string(),
                ));
            }
        }
        if let Some(ref et) = end_time {
            if !is_valid_hhmm(et) {
                return Err(AppError::Validation(
                    "La hora de término del horario debe tener formato HH:MM.".to_string(),
                ));
            }
        }
        if let Some(ref n) = note {
            validate_max_len("Nota de horario", n, 120)?;
        }
        if slot.day_of_week.is_none()
            && date.is_none()
            && start_time.is_none()
            && end_time.is_none()
            && note.is_none()
        {
            continue;
        }
        clean_slots.push((slot.day_of_week, date, start_time, end_time, note));
    }
    if clean_slots.len() > MAX_MINISTRY_SCHEDULES {
        return Err(AppError::Validation(format!(
            "Se permiten como máximo {MAX_MINISTRY_SCHEDULES} horarios por ministerio o grupo."
        )));
    }

    // Verify all referenced people exist and are not soft-deleted
    for person_uuid in clean_leaders.iter().chain(clean_members.iter()) {
        let exists: Option<i64> = conn
            .query_row(
                "SELECT 1 FROM personas WHERE uuid = ?1 AND vigencia = 1",
                params![person_uuid],
                |r| r.get(0),
            )
            .optional()?;
        if exists.is_none() {
            return Err(AppError::Validation(
                "Una de las personas seleccionadas no existe o fue eliminada.".to_string(),
            ));
        }
    }

    let now = Utc::now().to_rfc3339();
    let active_flag = if input.active { 1 } else { 0 };

    let tx = conn.unchecked_transaction()?;
    let uuid = match clean_opt(input.uuid.as_deref()) {
        Some(existing_uuid) => {
            let affected = tx.execute(
                r#"
                UPDATE ministerios_iglesia
                SET nombre = ?1, tipo = ?2, alcance = ?3, es_misionero = ?4, descripcion = ?5,
                    encargado_usuario_uuid = NULL, horario_referencia = NULL,
                    orden = ?6, activo = ?7, actualizado_en = ?8
                WHERE uuid = ?9
                "#,
                params![
                    name,
                    kind_db,
                    scope_db,
                    is_missionary_flag,
                    description,
                    input.sort_order,
                    active_flag,
                    now,
                    existing_uuid
                ],
            )?;
            if affected == 0 {
                return Err(AppError::NotFound(
                    "Ministerio o grupo no encontrado.".to_string(),
                ));
            }
            existing_uuid
        }
        None => {
            let new_uuid = Uuid::new_v4().to_string();
            tx.execute(
                r#"
                INSERT INTO ministerios_iglesia (
                    uuid, nombre, tipo, alcance, es_misionero, descripcion, encargado_usuario_uuid,
                    horario_referencia, orden, activo, actualizado_en
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, NULL, ?7, ?8, ?9)
                "#,
                params![
                    new_uuid,
                    name,
                    kind_db,
                    scope_db,
                    is_missionary_flag,
                    description,
                    input.sort_order,
                    active_flag,
                    now
                ],
            )?;
            new_uuid
        }
    };

    // Replace normalized members & leaders
    tx.execute(
        "DELETE FROM ministerio_miembros WHERE ministerio_uuid = ?1",
        params![uuid],
    )?;
    for person_uuid in &clean_leaders {
        tx.execute(
            r#"
            INSERT INTO ministerio_miembros (ministerio_uuid, persona_uuid, rol, creado_en)
            VALUES (?1, ?2, 'lider', ?3)
            "#,
            params![uuid, person_uuid, now],
        )?;
    }
    for person_uuid in &clean_members {
        tx.execute(
            r#"
            INSERT INTO ministerio_miembros (ministerio_uuid, persona_uuid, rol, creado_en)
            VALUES (?1, ?2, 'miembro', ?3)
            "#,
            params![uuid, person_uuid, now],
        )?;
    }

    // Replace normalized schedules
    tx.execute(
        "DELETE FROM ministerio_horarios WHERE ministerio_uuid = ?1",
        params![uuid],
    )?;
    for (idx, (day_of_week, date, start_time, end_time, note)) in clean_slots.into_iter().enumerate()
    {
        tx.execute(
            r#"
            INSERT INTO ministerio_horarios (
                uuid, ministerio_uuid, dia_semana, fecha, hora_inicio, hora_fin, nota, orden
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            "#,
            params![
                Uuid::new_v4().to_string(),
                uuid,
                day_of_week,
                date,
                start_time,
                end_time,
                note,
                idx as i64
            ],
        )?;
    }

    tx.commit()?;
    hydrate_single_ministry(conn, &uuid)
}

pub fn delete_church_ministry(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede eliminar ministerios o grupos.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let now = Utc::now().to_rfc3339();
    let affected = conn.execute(
        r#"
        UPDATE ministerios_iglesia
        SET activo = 0, vigencia = 0, eliminado_en = ?1, eliminado_por = ?2, actualizado_en = ?1
        WHERE uuid = ?3
        "#,
        params![now, actor.uuid, uuid],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(
            "Ministerio o grupo no encontrado.".to_string(),
        ));
    }
    Ok(())
}

pub fn restore_church_ministry(
    conn: &Connection,
    actor: &User,
    uuid: &str,
) -> AppResult<ChurchMinistry> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede restaurar ministerios o grupos.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let now = Utc::now().to_rfc3339();
    let affected = conn.execute(
        r#"
        UPDATE ministerios_iglesia
        SET activo = 1, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL, actualizado_en = ?1
        WHERE uuid = ?2
        "#,
        params![now, uuid],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(
            "Ministerio o grupo no encontrado.".to_string(),
        ));
    }
    hydrate_single_ministry(conn, uuid)
}

// =============================================================================
// Mission Donations (Misiones)
// =============================================================================

fn goods_cat_to_db(cat: &str) -> Option<&'static str> {
    match cat.trim().to_ascii_lowercase().as_str() {
        "groceries" | "mercaderia" => Some("mercaderia"),
        "household" | "enseres" => Some("enseres"),
        "clothing" | "ropa" => Some("ropa"),
        "other" | "otro" => Some("otro"),
        _ => None,
    }
}

fn goods_cat_from_db(db_val: &str) -> String {
    match db_val.trim().to_ascii_lowercase().as_str() {
        "mercaderia" => "groceries".to_string(),
        "enseres" => "household".to_string(),
        "ropa" => "clothing".to_string(),
        _ => "other".to_string(),
    }
}

fn payment_method_to_db(method: Option<&str>) -> Option<&'static str> {
    match method.map(|s| s.trim().to_ascii_lowercase()).as_deref() {
        Some("cash") | Some("efectivo") => Some("efectivo"),
        Some("transfer") | Some("transferencia") => Some("transferencia"),
        _ => None,
    }
}

fn payment_method_from_db(db_val: Option<String>) -> Option<String> {
    match db_val.as_deref() {
        Some("efectivo") | Some("cash") => Some("cash".to_string()),
        Some("transferencia") | Some("transfer") => Some("transfer".to_string()),
        _ => None,
    }
}

fn load_donation_goods_map(conn: &Connection) -> AppResult<HashMap<String, Vec<String>>> {
    let mut stmt = conn.prepare(
        "SELECT donacion_uuid, categoria FROM donacion_mision_especies ORDER BY categoria ASC",
    )?;
    let mut map: HashMap<String, Vec<String>> = HashMap::new();
    let rows = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    })?;
    for row in rows {
        let (duuid, cat_db) = row?;
        map.entry(duuid).or_default().push(goods_cat_from_db(&cat_db));
    }
    Ok(map)
}

fn format_person_display_sql(
    first: Option<String>,
    last: Option<String>,
    mother: Option<String>,
) -> Option<String> {
    let joined = [first, last, mother]
        .into_iter()
        .flatten()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty() && s != "-")
        .collect::<Vec<_>>()
        .join(" ");
    if joined.is_empty() {
        None
    } else {
        Some(joined)
    }
}

fn map_mission_donation_row(
    row: &rusqlite::Row<'_>,
    goods_map: &mut HashMap<String, Vec<String>>,
) -> rusqlite::Result<MissionDonation> {
    let uuid: String = row.get(0)?;
    let dest_type_db: String = row.get(2)?;
    let dest_person_name = format_person_display_sql(row.get(5)?, row.get(6)?, row.get(7)?);
    let dest_min_name: Option<String> = row.get(8)?;
    let dest_min_kind_db: Option<String> = row.get(9)?;
    let recipient_type = if dest_type_db == "ministerio" {
        "ministry".to_string()
    } else {
        "person".to_string()
    };
    let recipient_name = if recipient_type == "ministry" {
        dest_min_name.unwrap_or_else(|| "—".to_string())
    } else {
        dest_person_name.unwrap_or_else(|| "—".to_string())
    };
    let recipient_ministry_kind = dest_min_kind_db.map(|k| ministry_kind_from_db(&k));

    let donor_type_db: String = row.get(10)?;
    let donor_type = match donor_type_db.as_str() {
        "persona" => "person".to_string(),
        "ministerio" => "ministry".to_string(),
        _ => "church".to_string(),
    };
    let donor_person_name = format_person_display_sql(row.get(13)?, row.get(14)?, row.get(15)?);
    let donor_min_name: Option<String> = row.get(16)?;
    let donor_name = match donor_type.as_str() {
        "person" => donor_person_name,
        "ministry" => donor_min_name,
        _ => None,
    };

    let includes_money: i64 = row.get(17)?;
    let sent: i64 = row.get(24)?;
    let active: i64 = row.get(26)?;
    let vigencia: i64 = row.get(27)?;
    Ok(MissionDonation {
        goods_categories: goods_map.remove(&uuid).unwrap_or_default(),
        uuid,
        donation_date: row.get(1)?,
        recipient_type,
        recipient_person_uuid: row.get(3)?,
        recipient_ministry_uuid: row.get(4)?,
        recipient_name,
        recipient_ministry_kind,
        donor_type,
        donor_person_uuid: row.get(11)?,
        donor_ministry_uuid: row.get(12)?,
        donor_name,
        includes_money: includes_money != 0,
        amount: row.get(18)?,
        currency: row.get(19)?,
        payment_method: payment_method_from_db(row.get(20)?),
        transfer_reference: row.get(21)?,
        goods_detail: row.get(22)?,
        notes: row.get(23)?,
        sent: sent != 0,
        sent_at: row.get(25)?,
        active: active != 0,
        vigencia: vigencia != 0,
        created_at: row.get(28)?,
        updated_at: row.get(29)?,
    })
}

const MISSION_DONATION_SELECT: &str = r#"
SELECT d.uuid, d.fecha_donacion, d.destinatario_tipo,
       d.destinatario_persona_uuid, d.destinatario_ministerio_uuid,
       rp.nombres, rp.paterno, rp.materno,
       rm.nombre, rm.tipo,
       d.donante_tipo, d.donante_persona_uuid, d.donante_ministerio_uuid,
       dp.nombres, dp.paterno, dp.materno,
       dm.nombre,
       d.incluye_dinero, d.monto, d.divisa, d.metodo_pago, d.referencia_transferencia,
       d.detalle_especies, d.notas, d.enviada, d.enviada_en,
       COALESCE(d.activo, 1), COALESCE(d.vigencia, 1),
       d.creado_en, d.actualizado_en
FROM donaciones_misiones d
LEFT JOIN personas rp ON rp.uuid = d.destinatario_persona_uuid
LEFT JOIN ministerios_iglesia rm ON rm.uuid = d.destinatario_ministerio_uuid
LEFT JOIN personas dp ON dp.uuid = d.donante_persona_uuid
LEFT JOIN ministerios_iglesia dm ON dm.uuid = d.donante_ministerio_uuid
"#;

pub fn list_mission_donations(
    conn: &Connection,
    include_deleted: bool,
) -> AppResult<Vec<MissionDonation>> {
    ensure_church_admin_tables(conn)?;
    let mut goods_map = load_donation_goods_map(conn)?;
    let vigencia_filter = if include_deleted { 0 } else { 1 };
    let sql = format!(
        "{MISSION_DONATION_SELECT} WHERE COALESCE(d.vigencia, 1) = ?1 ORDER BY d.fecha_donacion DESC, d.creado_en DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt
        .query_map(params![vigencia_filter], |row| {
            map_mission_donation_row(row, &mut goods_map)
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn get_mission_donation_by_uuid(conn: &Connection, uuid: &str) -> AppResult<MissionDonation> {
    let mut goods_map = load_donation_goods_map(conn)?;
    let sql = format!("{MISSION_DONATION_SELECT} WHERE d.uuid = ?1");
    conn.query_row(&sql, params![uuid], |row| {
        map_mission_donation_row(row, &mut goods_map)
    })
    .optional()?
    .ok_or_else(|| AppError::NotFound("Donación no encontrada.".to_string()))
}

pub fn save_mission_donation(
    conn: &Connection,
    actor: &User,
    input: MissionDonationInput,
) -> AppResult<MissionDonation> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede registrar o editar donaciones de misiones.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;

    let recipient_type_db = match input.recipient_type.trim().to_ascii_lowercase().as_str() {
        "ministry" | "ministerio" | "group" | "grupo" => "ministerio",
        _ => "persona",
    };
    let recipient_person_uuid = if recipient_type_db == "persona" {
        clean_opt(input.recipient_person_uuid.as_deref())
    } else {
        None
    };
    let recipient_ministry_uuid = if recipient_type_db == "ministerio" {
        clean_opt(input.recipient_ministry_uuid.as_deref())
    } else {
        None
    };
    if recipient_type_db == "persona" && recipient_person_uuid.is_none() {
        return Err(AppError::Validation(
            "Debes seleccionar la persona misionera destinataria.".to_string(),
        ));
    }
    if recipient_type_db == "ministerio" && recipient_ministry_uuid.is_none() {
        return Err(AppError::Validation(
            "Debes seleccionar el ministerio o grupo destinatario.".to_string(),
        ));
    }

    let donor_type_db = match input.donor_type.trim().to_ascii_lowercase().as_str() {
        "person" | "persona" => "persona",
        "ministry" | "ministerio" | "group" | "grupo" => "ministerio",
        _ => "iglesia",
    };
    let donor_person_uuid = if donor_type_db == "persona" {
        clean_opt(input.donor_person_uuid.as_deref())
    } else {
        None
    };
    let donor_ministry_uuid = if donor_type_db == "ministerio" {
        clean_opt(input.donor_ministry_uuid.as_deref())
    } else {
        None
    };
    if donor_type_db == "persona" && donor_person_uuid.is_none() {
        return Err(AppError::Validation(
            "Debes seleccionar la persona donante.".to_string(),
        ));
    }
    if donor_type_db == "ministerio" && donor_ministry_uuid.is_none() {
        return Err(AppError::Validation(
            "Debes seleccionar el ministerio o grupo donante.".to_string(),
        ));
    }

    let mut clean_goods: Vec<&'static str> = Vec::new();
    for raw_cat in &input.goods_categories {
        if let Some(c) = goods_cat_to_db(raw_cat) {
            if !clean_goods.contains(&c) {
                clean_goods.push(c);
            }
        }
    }

    if !input.includes_money && clean_goods.is_empty() {
        return Err(AppError::Validation(
            "La donación debe incluir dinero o al menos una categoría de especies.".to_string(),
        ));
    }

    let (amount, currency, payment_method_db, transfer_ref) = if input.includes_money {
        let amt = input.amount.unwrap_or(0.0);
        if !amt.is_finite() || amt <= 0.0 {
            return Err(AppError::Validation(
                "El monto de la donación en dinero debe ser mayor a 0.".to_string(),
            ));
        }
        let cur = clean_opt(input.currency.as_deref())
            .map(|c| c.to_ascii_uppercase())
            .unwrap_or_else(|| "CLP".to_string());
        validate_max_len("Divisa", &cur, 10)?;
        let pm = payment_method_to_db(input.payment_method.as_deref()).unwrap_or("efectivo");
        let tref = if pm == "transferencia" {
            let r = clean_opt(input.transfer_reference.as_deref());
            if let Some(ref val) = r {
                validate_max_len("Referencia de transferencia", val, 100)?;
            }
            r
        } else {
            None
        };
        (Some(amt), Some(cur), Some(pm), tref)
    } else {
        (None, None, None, None)
    };

    let goods_detail = clean_opt(input.goods_detail.as_deref());
    if let Some(ref gd) = goods_detail {
        validate_max_len("Detalle de especies", gd, 400)?;
    }
    let notes = clean_opt(input.notes.as_deref());
    if let Some(ref n) = notes {
        validate_max_len("Notas", n, 500)?;
    }

    let donation_date = clean_opt(input.donation_date.as_deref())
        .unwrap_or_else(|| Local::now().format("%Y-%m-%d").to_string());
    let now = Utc::now().to_rfc3339();
    let sent_flag = if input.sent { 1 } else { 0 };
    let sent_at = if input.sent { Some(now.clone()) } else { None };
    let includes_money_flag = if input.includes_money { 1 } else { 0 };

    let tx = conn.unchecked_transaction()?;
    let uuid = match clean_opt(input.uuid.as_deref()) {
        Some(existing_uuid) => {
            let prev_sent_at: Option<String> = tx
                .query_row(
                    "SELECT enviada_en FROM donaciones_misiones WHERE uuid = ?1",
                    params![existing_uuid],
                    |r| r.get(0),
                )
                .optional()?
                .flatten();
            let final_sent_at = if input.sent {
                prev_sent_at.or(sent_at)
            } else {
                None
            };
            let affected = tx.execute(
                r#"
                UPDATE donaciones_misiones
                SET fecha_donacion = ?1, destinatario_tipo = ?2,
                    destinatario_persona_uuid = ?3, destinatario_ministerio_uuid = ?4,
                    donante_tipo = ?5, donante_persona_uuid = ?6, donante_ministerio_uuid = ?7,
                    incluye_dinero = ?8, monto = ?9, divisa = ?10, metodo_pago = ?11,
                    referencia_transferencia = ?12,
                    detalle_especies = ?13, notas = ?14, enviada = ?15, enviada_en = ?16,
                    actualizado_en = ?17
                WHERE uuid = ?18
                "#,
                params![
                    donation_date,
                    recipient_type_db,
                    recipient_person_uuid,
                    recipient_ministry_uuid,
                    donor_type_db,
                    donor_person_uuid,
                    donor_ministry_uuid,
                    includes_money_flag,
                    amount,
                    currency,
                    payment_method_db,
                    transfer_ref,
                    goods_detail,
                    notes,
                    sent_flag,
                    final_sent_at,
                    now,
                    existing_uuid
                ],
            )?;
            if affected == 0 {
                return Err(AppError::NotFound("Donación no encontrada.".to_string()));
            }
            existing_uuid
        }
        None => {
            let new_uuid = Uuid::new_v4().to_string();
            tx.execute(
                r#"
                INSERT INTO donaciones_misiones (
                    uuid, fecha_donacion, destinatario_tipo,
                    destinatario_persona_uuid, destinatario_ministerio_uuid,
                    donante_tipo, donante_persona_uuid, donante_ministerio_uuid,
                    incluye_dinero, monto, divisa, metodo_pago, referencia_transferencia,
                    detalle_especies, notas, enviada, enviada_en,
                    creado_por, creado_en, actualizado_en
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?19)
                "#,
                params![
                    new_uuid,
                    donation_date,
                    recipient_type_db,
                    recipient_person_uuid,
                    recipient_ministry_uuid,
                    donor_type_db,
                    donor_person_uuid,
                    donor_ministry_uuid,
                    includes_money_flag,
                    amount,
                    currency,
                    payment_method_db,
                    transfer_ref,
                    goods_detail,
                    notes,
                    sent_flag,
                    sent_at,
                    actor.uuid,
                    now
                ],
            )?;
            new_uuid
        }
    };

    tx.execute(
        "DELETE FROM donacion_mision_especies WHERE donacion_uuid = ?1",
        params![uuid],
    )?;
    for cat in clean_goods {
        tx.execute(
            "INSERT OR IGNORE INTO donacion_mision_especies (donacion_uuid, categoria) VALUES (?1, ?2)",
            params![uuid, cat],
        )?;
    }

    tx.commit()?;
    get_mission_donation_by_uuid(conn, &uuid)
}

pub fn toggle_mission_donation_sent(
    conn: &Connection,
    actor: &User,
    uuid: &str,
    sent: bool,
) -> AppResult<MissionDonation> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede confirmar el envío de donaciones.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let now = Utc::now().to_rfc3339();
    let sent_at = if sent { Some(now.clone()) } else { None };
    let affected = conn.execute(
        "UPDATE donaciones_misiones SET enviada = ?1, enviada_en = ?2, actualizado_en = ?3 WHERE uuid = ?4",
        params![if sent { 1 } else { 0 }, sent_at, now, uuid],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound("Donación no encontrada.".to_string()));
    }
    get_mission_donation_by_uuid(conn, uuid)
}

pub fn delete_mission_donation(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede eliminar donaciones de misiones.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let now = Utc::now().to_rfc3339();
    let affected = conn.execute(
        r#"
        UPDATE donaciones_misiones
        SET activo = 0, vigencia = 0, eliminado_en = ?1, eliminado_por = ?2, actualizado_en = ?1
        WHERE uuid = ?3
        "#,
        params![now, actor.uuid, uuid],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound("Donación no encontrada.".to_string()));
    }
    Ok(())
}

pub fn restore_mission_donation(
    conn: &Connection,
    actor: &User,
    uuid: &str,
) -> AppResult<MissionDonation> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede restaurar donaciones de misiones.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let now = Utc::now().to_rfc3339();
    let affected = conn.execute(
        r#"
        UPDATE donaciones_misiones
        SET activo = 1, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL, actualizado_en = ?1
        WHERE uuid = ?2
        "#,
        params![now, uuid],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound("Donación no encontrada.".to_string()));
    }
    get_mission_donation_by_uuid(conn, uuid)
}

// ---------------------------------------------------------------------------
// Church Spaces / Rooms (espacios_iglesia + espacio_equipamiento)
// ---------------------------------------------------------------------------

fn equipment_to_db(value: &str) -> Option<&'static str> {
    match value.trim().to_ascii_lowercase().as_str() {
        "projector" | "proyector" => Some("proyector"),
        "sound" | "sonido" => Some("sonido"),
        "piano" => Some("piano"),
        "ac" | "aire" => Some("aire"),
        "kitchen" | "cocina" => Some("cocina"),
        "restroom" | "bano" | "baño" => Some("bano"),
        "streaming" => Some("streaming"),
        "whiteboard" | "pizarra" => Some("pizarra"),
        _ => None,
    }
}

fn equipment_from_db(db_val: &str) -> String {
    match db_val.trim().to_ascii_lowercase().as_str() {
        "proyector" => "projector",
        "sonido" => "sound",
        "piano" => "piano",
        "aire" => "ac",
        "cocina" => "kitchen",
        "bano" => "restroom",
        "streaming" => "streaming",
        "pizarra" => "whiteboard",
        other => other,
    }
    .to_string()
}

fn load_space_equipment_map(conn: &Connection) -> AppResult<HashMap<String, Vec<String>>> {
    let mut map: HashMap<String, Vec<String>> = HashMap::new();
    let mut stmt = conn.prepare(
        r#"
        SELECT espacio_uuid, equipo
        FROM espacio_equipamiento
        ORDER BY equipo ASC
        "#,
    )?;
    let rows = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    })?;
    for item in rows {
        let (space_uuid, eq) = item?;
        map.entry(space_uuid)
            .or_default()
            .push(equipment_from_db(&eq));
    }
    Ok(map)
}

pub fn list_church_spaces(
    conn: &Connection,
    include_deleted: bool,
) -> AppResult<Vec<ChurchSpace>> {
    ensure_church_admin_tables(conn)?;
    let mut eq_map = load_space_equipment_map(conn)?;
    let vigencia_filter = if include_deleted { 0 } else { 1 };
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, nombre, descripcion, capacidad, ubicacion_interna, orden, activo,
               COALESCE(vigencia, 1), actualizado_en
        FROM espacios_iglesia
        WHERE COALESCE(vigencia, 1) = ?1
        ORDER BY orden ASC, nombre COLLATE NOCASE ASC
        "#,
    )?;
    let rows = stmt
        .query_map(params![vigencia_filter], |row| {
            let uuid: String = row.get(0)?;
            let active: i64 = row.get(6)?;
            let vigencia: i64 = row.get(7)?;
            Ok(ChurchSpace {
                equipment: eq_map.remove(&uuid).unwrap_or_default(),
                uuid,
                name: row.get(1)?,
                description: row.get(2)?,
                capacity: row.get(3)?,
                location_note: row.get(4)?,
                sort_order: row.get(5)?,
                active: active != 0,
                vigencia: vigencia != 0,
                updated_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn save_church_space(
    conn: &Connection,
    actor: &User,
    input: ChurchSpaceInput,
) -> AppResult<ChurchSpace> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede editar los espacios de la iglesia.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Validation(
            "El nombre del espacio es obligatorio.".to_string(),
        ));
    }
    validate_max_len("Nombre del espacio", &name, 120)?;

    let description = clean_opt(input.description.as_deref());
    if let Some(ref desc) = description {
        validate_max_len("Descripción", desc, 400)?;
    }
    let location_note = clean_opt(input.location_note.as_deref());
    if let Some(ref loc) = location_note {
        validate_max_len("Ubicación interna", loc, 160)?;
    }
    let capacity = match input.capacity {
        Some(c) if c < 0 => {
            return Err(AppError::Validation(
                "La capacidad debe ser un número mayor o igual a 0.".to_string(),
            ));
        }
        Some(c) if c > 100_000 => {
            return Err(AppError::Validation(
                "La capacidad ingresada es demasiado alta.".to_string(),
            ));
        }
        other => other,
    };

    let existing_id = clean_opt(input.uuid.as_deref());

    // Prevent duplicate space names (case-insensitive among active/non-deleted spaces)
    let duplicate_exists: bool = match existing_id.as_deref() {
        Some(id) => conn
            .query_row(
                "SELECT 1 FROM espacios_iglesia WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?1)) AND uuid != ?2 AND COALESCE(vigencia, 1) = 1 LIMIT 1",
                params![name, id],
                |_| Ok(true),
            )
            .optional()?
            .unwrap_or(false),
        None => conn
            .query_row(
                "SELECT 1 FROM espacios_iglesia WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?1)) AND COALESCE(vigencia, 1) = 1 LIMIT 1",
                params![name],
                |_| Ok(true),
            )
            .optional()?
            .unwrap_or(false),
    };
    if duplicate_exists {
        return Err(AppError::Validation(format!("ERR_SPACE_NAME_TAKEN:{}", name)));
    }

    let mut clean_equipment: Vec<&'static str> = Vec::new();
    let mut seen_eq: HashSet<&'static str> = HashSet::new();
    for raw in &input.equipment {
        if let Some(db_val) = equipment_to_db(raw) {
            if seen_eq.insert(db_val) {
                clean_equipment.push(db_val);
            }
        }
    }

    let now = Utc::now().to_rfc3339();
    let active_flag = if input.active { 1 } else { 0 };
    let tx = conn.unchecked_transaction()?;

    let space_uuid = match existing_id {
        Some(id) => {
            let affected = tx.execute(
                r#"
                UPDATE espacios_iglesia
                SET nombre = ?1, descripcion = ?2, capacidad = ?3, ubicacion_interna = ?4,
                    orden = ?5, activo = ?6, actualizado_en = ?7
                WHERE uuid = ?8
                "#,
                params![
                    name,
                    description,
                    capacity,
                    location_note,
                    input.sort_order,
                    active_flag,
                    now,
                    id
                ],
            )?;
            if affected == 0 {
                return Err(AppError::NotFound("Espacio no encontrado.".to_string()));
            }
            id
        }
        None => {
            let new_uuid = Uuid::new_v4().to_string();
            tx.execute(
                r#"
                INSERT INTO espacios_iglesia (
                    uuid, nombre, descripcion, capacidad, ubicacion_interna, orden, activo, actualizado_en
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                "#,
                params![
                    new_uuid,
                    name,
                    description,
                    capacity,
                    location_note,
                    input.sort_order,
                    active_flag,
                    now
                ],
            )?;
            new_uuid
        }
    };

    tx.execute(
        "DELETE FROM espacio_equipamiento WHERE espacio_uuid = ?1",
        params![space_uuid],
    )?;
    for eq in &clean_equipment {
        tx.execute(
            "INSERT OR IGNORE INTO espacio_equipamiento (espacio_uuid, equipo) VALUES (?1, ?2)",
            params![space_uuid, eq],
        )?;
    }
    tx.commit()?;

    get_church_space_by_uuid(conn, &space_uuid)
}

fn get_church_space_by_uuid(conn: &Connection, space_uuid: &str) -> AppResult<ChurchSpace> {
    let mut eq_map = load_space_equipment_map(conn)?;
    conn.query_row(
        r#"
        SELECT uuid, nombre, descripcion, capacidad, ubicacion_interna, orden, activo,
               COALESCE(vigencia, 1), actualizado_en
        FROM espacios_iglesia
        WHERE uuid = ?1
        "#,
        params![space_uuid],
        |row| {
            let uuid: String = row.get(0)?;
            let active: i64 = row.get(6)?;
            let vigencia: i64 = row.get(7)?;
            Ok(ChurchSpace {
                equipment: eq_map.remove(&uuid).unwrap_or_default(),
                uuid,
                name: row.get(1)?,
                description: row.get(2)?,
                capacity: row.get(3)?,
                location_note: row.get(4)?,
                sort_order: row.get(5)?,
                active: active != 0,
                vigencia: vigencia != 0,
                updated_at: row.get(8)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound("Espacio no encontrado.".to_string()))
}

pub fn delete_church_space(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede eliminar espacios.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let now = Utc::now().to_rfc3339();
    let affected = conn.execute(
        r#"
        UPDATE espacios_iglesia
        SET activo = 0, vigencia = 0, eliminado_en = ?1, eliminado_por = ?2, actualizado_en = ?1
        WHERE uuid = ?3
        "#,
        params![now, actor.uuid, uuid],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound("Espacio no encontrado.".to_string()));
    }
    Ok(())
}

pub fn restore_church_space(
    conn: &Connection,
    actor: &User,
    uuid: &str,
) -> AppResult<ChurchSpace> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede restaurar espacios.".to_string(),
        ));
    }
    ensure_church_admin_tables(conn)?;
    let existing_name: Option<String> = conn
        .query_row(
            "SELECT nombre FROM espacios_iglesia WHERE uuid = ?1",
            params![uuid],
            |row| row.get(0),
        )
        .optional()?;
    let Some(name) = existing_name else {
        return Err(AppError::NotFound("Espacio no encontrado.".to_string()));
    };
    let conflict: bool = conn
        .query_row(
            "SELECT 1 FROM espacios_iglesia WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?1)) AND uuid != ?2 AND COALESCE(vigencia, 1) = 1 LIMIT 1",
            params![name, uuid],
            |_| Ok(true),
        )
        .optional()?
        .unwrap_or(false);
    if conflict {
        return Err(AppError::Validation(format!("ERR_SPACE_NAME_TAKEN:{}", name)));
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE espacios_iglesia
        SET activo = 1, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL, actualizado_en = ?1
        WHERE uuid = ?2
        "#,
        params![now, uuid],
    )?;
    get_church_space_by_uuid(conn, uuid)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;
    use crate::domain::{MinistryScheduleSlotInput, UserRole};

    fn fake_admin() -> User {
        User {
            uuid: "admin-1".to_string(),
            username: "admin".to_string(),
            display_name: "Admin".to_string(),
            first_name: Some("Admin".to_string()),
            last_name: Some("Iglesia".to_string()),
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

    fn insert_person(conn: &Connection, uuid: &str, first: &str, last: &str, reference: &str) {
        let now = Utc::now().to_rfc3339();
        conn.execute(
            r#"
            INSERT INTO personas (
                uuid, nombres, paterno, referencia, activo, vigencia,
                fecha_creacion, fecha_modificacion, actualizado_en
            ) VALUES (?1, ?2, ?3, ?4, 1, 1, ?5, ?5, ?5)
            "#,
            params![uuid, first, last, reference, now],
        )
        .unwrap();
    }

    #[test]
    fn saves_ministry_and_group_with_multiple_leaders_members_and_schedules() {
        let db = DatabaseManager::in_memory();
        let conn = db.open_and_migrate().unwrap();
        let admin = fake_admin();

        insert_person(&conn, "p-1", "Juan", "Pérez", "hno");
        insert_person(&conn, "p-2", "María", "Gómez", "hna");
        insert_person(&conn, "p-3", "Carlos", "Díaz", "hno");
        insert_person(&conn, "p-4", "Ana", "López", "hna");

        // 1. Ministry with 2 leaders, 2 members (p-1 repeated in members should stay leader only), and 1 schedule
        let saved = save_church_ministry(
            &conn,
            &admin,
            ChurchMinistryInput {
                uuid: None,
                name: "Alabanza".to_string(),
                kind: "ministry".to_string(),
                scope: "church".to_string(),
                is_missionary: false,
                description: Some("Equipo musical".to_string()),
                leader_person_uuids: vec!["p-1".to_string(), "p-2".to_string()],
                member_person_uuids: vec!["p-1".to_string(), "p-3".to_string(), "p-4".to_string()],
                schedules: vec![MinistryScheduleSlotInput {
                    day_of_week: Some(5),
                    date: None,
                    start_time: Some("18:00".to_string()),
                    end_time: Some("20:00".to_string()),
                    note: Some("Templo".to_string()),
                }],
                sort_order: 0,
                active: true,
            },
        )
        .unwrap();

        assert_eq!(saved.kind, "ministry");
        assert_eq!(saved.leaders.len(), 2);
        assert_eq!(saved.members.len(), 2);
        assert_eq!(saved.schedules.len(), 1);
        assert_eq!(saved.schedules[0].day_of_week, Some(5));

        // 2. Group with 0 leaders and 0 members
        let group = save_church_ministry(
            &conn,
            &admin,
            ChurchMinistryInput {
                uuid: None,
                name: "Célula Norte".to_string(),
                kind: "group".to_string(),
                scope: "church".to_string(),
                is_missionary: false,
                description: None,
                leader_person_uuids: vec![],
                member_person_uuids: vec![],
                schedules: vec![],
                sort_order: 1,
                active: true,
            },
        )
        .unwrap();

        assert_eq!(group.kind, "group");
        assert!(group.leaders.is_empty());
        assert!(group.members.is_empty());
        assert!(group.schedules.is_empty());

        // 3. Soft-delete moves ministry to trash (vigencia = 0, activo = 0) and restore brings it back
        delete_church_ministry(&conn, &admin, &saved.uuid).unwrap();
        assert!(list_church_ministries(&conn, false)
            .unwrap()
            .iter()
            .all(|m| m.uuid != saved.uuid));
        assert!(list_church_ministries(&conn, true)
            .unwrap()
            .iter()
            .any(|m| m.uuid == saved.uuid && !m.vigencia && !m.active));
        let restored = restore_church_ministry(&conn, &admin, &saved.uuid).unwrap();
        assert!(restored.vigencia && restored.active);
        assert_eq!(restored.leaders.len(), 2);
        assert_eq!(restored.schedules.len(), 1);
    }

    #[test]
    fn migrates_legacy_json_schedules_into_normalized_table() {
        let db = DatabaseManager::in_memory();
        let conn = db.open_and_migrate().unwrap();
        let now = Utc::now().to_rfc3339();

        conn.execute(
            r#"
            INSERT INTO ministerios_iglesia (
                uuid, nombre, tipo, horario_referencia, orden, activo, actualizado_en
            ) VALUES ('m-legacy', 'Jóvenes', 'ministerio', '[{"dayOfWeek":5,"startTime":"19:00","endTime":"21:00","note":"Salón 2"}]', 0, 1, ?1)
            "#,
            params![now],
        )
        .unwrap();

        let list = list_church_ministries(&conn, false).unwrap();
        let found = list.into_iter().find(|m| m.uuid == "m-legacy").unwrap();
        assert_eq!(found.schedules.len(), 1);
        assert_eq!(found.schedules[0].day_of_week, Some(5));
        assert_eq!(found.schedules[0].start_time.as_deref(), Some("19:00"));
        assert_eq!(found.schedules[0].note.as_deref(), Some("Salón 2"));
    }

    #[test]
    fn saves_church_space_prevents_duplicates_and_clears_fk_on_delete() {
        let db = DatabaseManager::in_memory();
        let conn = db.open_and_migrate().unwrap();
        let admin = fake_admin();

        let created = save_church_space(
            &conn,
            &admin,
            ChurchSpaceInput {
                uuid: None,
                name: "Templo Principal".to_string(),
                description: Some("Nave central".to_string()),
                capacity: Some(150),
                location_note: Some("Planta baja".to_string()),
                equipment: vec![
                    "projector".to_string(),
                    "sound".to_string(),
                    "projector".to_string(),
                    "invalid_item".to_string(),
                ],
                sort_order: 0,
                active: true,
            },
        )
        .unwrap();

        assert_eq!(created.name, "Templo Principal");
        assert_eq!(created.capacity, Some(150));
        assert_eq!(created.location_note.as_deref(), Some("Planta baja"));
        assert_eq!(created.equipment.len(), 2);

        // Case-insensitive duplicate name must be rejected with ERR_SPACE_NAME_TAKEN
        let dup_err = save_church_space(
            &conn,
            &admin,
            ChurchSpaceInput {
                uuid: None,
                name: "templo principal".to_string(),
                description: None,
                capacity: None,
                location_note: None,
                equipment: vec![],
                sort_order: 1,
                active: true,
            },
        )
        .unwrap_err();
        assert!(dup_err.to_string().contains("ERR_SPACE_NAME_TAKEN:"));

        // Link schedule to space, then delete space -> schedule survives with space_uuid = None
        let sched = save_church_schedule(
            &conn,
            &admin,
            ChurchScheduleInput {
                uuid: None,
                day_of_week: 6,
                start_time: "10:00".to_string(),
                end_time: Some("12:00".to_string()),
                event_type: "culto".to_string(),
                title: "Culto Dominical".to_string(),
                space_uuid: Some(created.uuid.clone()),
                location: None,
                description: None,
                sort_order: 0,
                active: true,
            },
        )
        .unwrap();
        assert_eq!(sched.space_name.as_deref(), Some("Templo Principal"));

        delete_church_space(&conn, &admin, &created.uuid).unwrap();
        assert!(list_church_spaces(&conn, false)
            .unwrap()
            .iter()
            .all(|s| s.uuid != created.uuid));
        assert!(list_church_spaces(&conn, true)
            .unwrap()
            .iter()
            .any(|s| s.uuid == created.uuid && !s.vigencia));
        let after = list_church_schedules(&conn, false).unwrap();
        let reloaded = after.into_iter().find(|s| s.uuid == sched.uuid).unwrap();
        assert!(reloaded.space_name.is_none());

        let restored_space = restore_church_space(&conn, &admin, &created.uuid).unwrap();
        assert!(restored_space.vigencia && restored_space.active);
        let after_restore = list_church_schedules(&conn, false).unwrap();
        let reloaded_after = after_restore.into_iter().find(|s| s.uuid == sched.uuid).unwrap();
        assert_eq!(reloaded_after.space_name.as_deref(), Some("Templo Principal"));
    }
}
