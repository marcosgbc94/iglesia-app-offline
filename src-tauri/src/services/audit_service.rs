use crate::db::schema::ensure_column_exists;
use crate::domain::User;
use crate::error::{AppError, AppResult};
use crate::services::auth::security::verify_secret;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLogEntry {
    pub id: i64,
    pub user_uuid: String,
    pub user_display_name: String,
    pub action: String,
    pub entity: String,
    pub entity_id: String,
    pub label: String,
    pub detail: Option<String>,
    pub created_at: String,
}

/// Ensures standardized audit + soft-delete columns (`creado_por`, `fecha_creacion`,
/// `modificado_por`, `fecha_modificacion`, `activo`, `vigencia`, `eliminado_en`, `eliminado_por`)
/// exist on all primary entity tables, and creates `registro_auditoria` and `cancion_versiones`.
pub fn ensure_audit_and_versioning_schema(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS registro_auditoria (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario_uuid TEXT NOT NULL,
            usuario_nombre TEXT NOT NULL,
            accion TEXT NOT NULL,
            entidad TEXT NOT NULL,
            entidad_id TEXT NOT NULL,
            etiqueta TEXT NOT NULL,
            detalle TEXT,
            creado_en TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_auditoria_entidad
            ON registro_auditoria (entidad, entidad_id, creado_en DESC);
        CREATE INDEX IF NOT EXISTS idx_auditoria_usuario
            ON registro_auditoria (usuario_uuid, creado_en DESC);

        CREATE TABLE IF NOT EXISTS cancion_versiones (
            uuid TEXT PRIMARY KEY,
            cancion_uuid TEXT NOT NULL REFERENCES canciones(uuid) ON DELETE CASCADE,
            version INTEGER NOT NULL,
            titulo TEXT NOT NULL,
            codigo TEXT,
            snapshot_json TEXT NOT NULL,
            resumen_cambio TEXT,
            usuario_uuid TEXT REFERENCES usuarios(uuid) ON DELETE SET NULL,
            usuario_nombre TEXT NOT NULL,
            creado_en TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_cancion_versiones_cancion
            ON cancion_versiones (cancion_uuid, version DESC);
        "#,
    )?;

    // Standard audit & soft-delete columns on primary non-reference tables
    for (table, column, definition) in [
        ("canciones", "activo", "INTEGER NOT NULL DEFAULT 1"),
        ("listas_culto", "fecha_creacion", "TEXT"),
        ("listas_culto", "modificado_por", "TEXT"),
        ("listas_culto", "fecha_modificacion", "TEXT"),
        ("listas_culto", "activo", "INTEGER NOT NULL DEFAULT 1"),
        ("listas_culto", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("listas_culto", "eliminado_en", "TEXT"),
        ("listas_culto", "eliminado_por", "TEXT"),
        ("alertas", "creado_por", "TEXT"),
        ("alertas", "fecha_creacion", "TEXT"),
        ("alertas", "modificado_por", "TEXT"),
        ("alertas", "fecha_modificacion", "TEXT"),
        ("alertas", "activo", "INTEGER NOT NULL DEFAULT 1"),
        ("alertas", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("alertas", "eliminado_en", "TEXT"),
        ("alertas", "eliminado_por", "TEXT"),
        ("estilos_proyector", "creado_por", "TEXT"),
        ("estilos_proyector", "fecha_creacion", "TEXT"),
        ("estilos_proyector", "modificado_por", "TEXT"),
        ("estilos_proyector", "fecha_modificacion", "TEXT"),
        ("estilos_proyector", "activo", "INTEGER NOT NULL DEFAULT 1"),
        ("estilos_proyector", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("estilos_proyector", "eliminado_en", "TEXT"),
        ("estilos_proyector", "eliminado_por", "TEXT"),
    ] {
        ensure_column_exists(conn, table, column, definition)?;
    }

    // Migrate legacy `cancion_medios_locales` (which had table-level UNIQUE(cancion_uuid, tipo_medio))
    // so historical replaced/deleted rows can remain audited with activo=0, vigencia=0 while keeping
    // at most one active record per (cancion_uuid, tipo_medio).
    let media_table_sql: Option<String> = conn
        .query_row(
            "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'cancion_medios_locales'",
            [],
            |row| row.get(0),
        )
        .optional()?;

    if let Some(ddl) = media_table_sql {
        if ddl.to_uppercase().contains("UNIQUE") {
            conn.execute_batch(
                r#"
                PRAGMA foreign_keys = OFF;
                CREATE TABLE cancion_medios_locales_new (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    cancion_uuid TEXT NOT NULL REFERENCES canciones(uuid) ON DELETE CASCADE,
                    tipo_medio TEXT NOT NULL CHECK (tipo_medio IN ('audio', 'video')),
                    nombre TEXT,
                    ruta_relativa TEXT NOT NULL,
                    nombre_archivo_original TEXT NOT NULL,
                    tamano_bytes INTEGER NOT NULL DEFAULT 0,
                    sincronizar_nube INTEGER NOT NULL DEFAULT 0,
                    creado_por TEXT,
                    fecha_creacion TEXT,
                    modificado_por TEXT,
                    fecha_modificacion TEXT,
                    activo INTEGER NOT NULL DEFAULT 1,
                    vigencia INTEGER NOT NULL DEFAULT 1,
                    eliminado_en TEXT,
                    eliminado_por TEXT,
                    actualizado_en TEXT NOT NULL
                );
                INSERT INTO cancion_medios_locales_new (
                    id, cancion_uuid, tipo_medio, ruta_relativa, nombre_archivo_original,
                    tamano_bytes, sincronizar_nube, fecha_creacion, fecha_modificacion,
                    activo, vigencia, actualizado_en
                )
                SELECT
                    id, cancion_uuid, tipo_medio, ruta_relativa, nombre_archivo_original,
                    tamano_bytes, sincronizar_nube, actualizado_en, actualizado_en,
                    1, 1, actualizado_en
                FROM cancion_medios_locales;
                DROP TABLE cancion_medios_locales;
                ALTER TABLE cancion_medios_locales_new RENAME TO cancion_medios_locales;
                PRAGMA foreign_keys = ON;
                "#,
            )?;
        }
    }

    for (column, definition) in [
        ("nombre", "TEXT"),
        ("creado_por", "TEXT"),
        ("fecha_creacion", "TEXT"),
        ("modificado_por", "TEXT"),
        ("fecha_modificacion", "TEXT"),
        ("activo", "INTEGER NOT NULL DEFAULT 1"),
        ("vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("eliminado_en", "TEXT"),
        ("eliminado_por", "TEXT"),
    ] {
        ensure_column_exists(conn, "cancion_medios_locales", column, definition)?;
    }

    conn.execute_batch(
        r#"
        CREATE UNIQUE INDEX IF NOT EXISTS idx_cancion_medios_locales_activo
            ON cancion_medios_locales (cancion_uuid, tipo_medio)
            WHERE activo = 1 AND vigencia = 1;
        "#,
    )?;

    Ok(())
}

/// Persists an immutable audit event in `registro_auditoria`.
pub fn record_audit_event(
    conn: &Connection,
    actor: &User,
    action: &str,
    entity: &str,
    entity_id: &str,
    label: &str,
    detail: Option<&str>,
) -> AppResult<()> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        INSERT INTO registro_auditoria (
            usuario_uuid, usuario_nombre, accion, entidad, entidad_id, etiqueta, detalle, creado_en
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
        "#,
        params![
            actor.uuid,
            actor.display_name,
            action,
            entity,
            entity_id,
            label,
            detail,
            now
        ],
    )?;
    Ok(())
}

/// Verifies that `actor` is an Administrator and that `password` matches their stored Argon2 hash.
pub fn verify_admin_password(conn: &Connection, actor: &User, password: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede ejecutar esta eliminación definitiva.".into(),
        ));
    }
    let clean = password.trim();
    if clean.is_empty() {
        return Err(AppError::Validation(
            "Debes ingresar tu contraseña de administrador para confirmar.".into(),
        ));
    }
    let stored_hash: Option<String> = conn
        .query_row(
            "SELECT hash_contrasena FROM usuarios WHERE uuid = ?1 AND activo = 1",
            params![actor.uuid],
            |row| row.get(0),
        )
        .optional()?
        .flatten();

    let hash = stored_hash.ok_or_else(|| {
        AppError::Forbidden(
            "Tu cuenta de administrador no tiene una contraseña configurada.".into(),
        )
    })?;

    if !verify_secret(clean, &hash) {
        return Err(AppError::Forbidden(
            "Contraseña de administrador incorrecta.".into(),
        ));
    }
    Ok(())
}

pub fn list_audit_events(
    conn: &Connection,
    entity: Option<&str>,
    user_uuid: Option<&str>,
    limit: i64,
) -> AppResult<Vec<AuditLogEntry>> {
    let mut sql = String::from(
        "SELECT id, usuario_uuid, usuario_nombre, accion, entidad, entidad_id, etiqueta, detalle, creado_en FROM registro_auditoria WHERE 1=1",
    );
    let mut bind_vals: Vec<String> = Vec::new();
    if let Some(ent) = entity.map(str::trim).filter(|s| !s.is_empty()) {
        bind_vals.push(ent.to_string());
        sql.push_str(&format!(" AND entidad = ?{}", bind_vals.len()));
    }
    if let Some(u) = user_uuid.map(str::trim).filter(|s| !s.is_empty()) {
        bind_vals.push(u.to_string());
        sql.push_str(&format!(" AND usuario_uuid = ?{}", bind_vals.len()));
    }
    let clamped = limit.clamp(1, 500);
    sql.push_str(&format!(" ORDER BY id DESC LIMIT {clamped}"));

    let mut stmt = conn.prepare(&sql)?;
    let refs: Vec<&dyn rusqlite::ToSql> = bind_vals.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
    let rows = stmt
        .query_map(refs.as_slice(), |row| {
            Ok(AuditLogEntry {
                id: row.get(0)?,
                user_uuid: row.get(1)?,
                user_display_name: row.get(2)?,
                action: row.get(3)?,
                entity: row.get(4)?,
                entity_id: row.get(5)?,
                label: row.get(6)?,
                detail: row.get(7)?,
                created_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}
