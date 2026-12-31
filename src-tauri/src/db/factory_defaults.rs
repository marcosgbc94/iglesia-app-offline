use crate::db::seeds::{
    ensure_lyrics_api_sources_table_and_seed, ensure_system_parameters_table_and_seed,
    seed_bundled_rv1909, seed_reference_catalogs,
};
use crate::domain::User;
use crate::error::{AppError, AppResult};
use crate::services::auth_service::verify_secret;
use crate::services::{alert_service, log_service, source_service};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FactoryDefaultItem {
    pub category: String,
    pub label: String,
    pub details: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FactoryDefaultsManifest {
    pub items: Vec<FactoryDefaultItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FactoryResetResult {
    pub backup_path: Option<String>,
    pub restored_items: Vec<FactoryDefaultItem>,
}

/// Authoritative manifest of the exact factory-default dataset reloaded on a fresh install
/// or after a factory reset.
pub fn get_factory_defaults_manifest() -> FactoryDefaultsManifest {
    FactoryDefaultsManifest {
        items: vec![
            FactoryDefaultItem {
                category: "Catálogos base".into(),
                label: "Tipos de canción, Idiomas, Tonos y Géneros".into(),
                details: "5 tipos con colores, 14 idiomas, 12 tonos musicales (C–B) y 9 estilos/géneros musicales.".into(),
            },
            FactoryDefaultItem {
                category: "Biblia incluida".into(),
                label: "Reina-Valera 1909 (Dominio Público)".into(),
                details: "Biblia completa RV1909 indexada con buscador FTS5 offline.".into(),
            },
            FactoryDefaultItem {
                category: "Alertas rápidas".into(),
                label: "Alertas predeterminadas de culto".into(),
                details: "Plantillas base de avisos rápidos (teléfonos, estacionamiento, bienvenida, etc.).".into(),
            },
            FactoryDefaultItem {
                category: "Parámetros del sistema".into(),
                label: "Configuración base del sistema".into(),
                details: "Paginación, límites de proyección, exportación PDF, seguridad y búsqueda web.".into(),
            },
            FactoryDefaultItem {
                category: "APIs de Letras Web".into(),
                label: "LRCLIB (pública sin clave)".into(),
                details: "Fuente open-source predeterminada con soporte de tiempos sincronizados (LRC).".into(),
            },
        ],
    }
}

/// Runs every idempotent factory-default seed so the database matches a clean first launch.
pub fn seed_all_factory_defaults(conn: &Connection) -> AppResult<()> {
    seed_reference_catalogs(conn)?;
    seed_bundled_rv1909(conn)?;
    ensure_system_parameters_table_and_seed(conn)?;
    ensure_lyrics_api_sources_table_and_seed(conn)?;
    alert_service::ensure_alerts_table_and_seed(conn)?;
    source_service::ensure_song_sources_tables_and_seed(conn)?;
    Ok(())
}

/// All application data tables wiped during a factory reset.
const TABLES_TO_WIPE: &[&str] = &[
    "cancion_diapositivas",
    "canciones_fts",
    "cancion_autores",
    "cancion_etiquetas",
    "cancion_favoritos",
    "cancion_medios_locales",
    "cancion_fuentes",
    "cancion_versiones",
    "lista_culto_items",
    "evento_bloque_externos",
    "evento_bloque_personas",
    "evento_bloques_rol",
    "eventos_culto",
    "horarios_iglesia",
    "donacion_mision_especies",
    "donaciones_misiones",
    "ministerio_miembros",
    "ministerio_horarios",
    "ministerios_iglesia",
    "espacio_equipamiento",
    "espacios_iglesia",
    "listas_culto",
    "canciones",
    "fuente_campos",
    "fuentes_cancion",
    "autores",
    "etiquetas",
    "tipos_cancion",
    "idiomas",
    "tonos",
    "generos_musicales",
    "biblia_favoritos",
    "biblia_versiculos_fts",
    "biblia_versiculos",
    "biblia_libros",
    "biblias",
    "alertas",
    "estilos_proyector",
    "preferencias_proyector",
    "atajos_teclado",
    "parametros_sistema",
    "fuentes_api_letras",
    "actividad_alertas_emitidas",
    "actividad_diaria_usuario",
    "eventos_auditoria",
    "persona_cargos",
    "usuario_roles",
    "usuarios",
    "personas",
    "configuracion_iglesia",
];

fn table_exists(conn: &Connection, table: &str) -> bool {
    conn.query_row(
        "SELECT 1 FROM sqlite_master WHERE type IN ('table', 'view') AND name = ?1",
        params![table],
        |_| Ok(()),
    )
    .optional()
    .ok()
    .flatten()
    .is_some()
}

/// Performs a full factory reset after verifying BOTH:
/// 1. The active Administrator's password (Argon2id hash in `usuarios`), and
/// 2. The church secret recovery code (Argon2id hash in `configuracion_iglesia`).
///
/// Creates a safety SQLite snapshot in `backups/` before wiping, wipes all user/church
/// data, reloads all factory defaults, and compacts the database.
pub fn factory_reset_database(
    conn: &Connection,
    db_path: &Path,
    logs_dir: &Path,
    admin: &User,
    admin_password: &str,
    recovery_code: &str,
) -> AppResult<FactoryResetResult> {
    if !admin.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede restaurar el sistema a estado de fábrica.".into(),
        ));
    }

    if admin_password.is_empty() || recovery_code.trim().is_empty() {
        return Err(AppError::Validation(
            "Debes ingresar la contraseña de administrador y la clave secreta de recuperación."
                .into(),
        ));
    }

    // 1. Verify current admin password
    let stored_admin_hash: Option<String> = conn
        .query_row(
            "SELECT hash_contrasena FROM usuarios WHERE uuid = ?1 AND rol = 'Administrador' AND activo = 1",
            params![&admin.uuid],
            |row| row.get(0),
        )
        .optional()?
        .flatten();

    let Some(admin_hash) = stored_admin_hash else {
        return Err(AppError::Unauthorized(
            "No se pudo verificar la cuenta de administrador.".into(),
        ));
    };

    if !verify_secret(admin_password, &admin_hash) {
        return Err(AppError::Unauthorized(
            "La contraseña de administrador es incorrecta.".into(),
        ));
    }

    // 2. Verify church secret recovery code
    let stored_recovery_hash: String = conn
        .query_row(
            "SELECT hash_codigo_recuperacion FROM configuracion_iglesia LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| {
            AppError::NotFound("No se encontró la configuración de iglesia.".into())
        })?;

    if !verify_secret(recovery_code.trim(), &stored_recovery_hash) {
        return Err(AppError::Unauthorized(
            "La clave secreta de recuperación es incorrecta.".into(),
        ));
    }

    // 3. Create automatic safety backup before wiping (if running on disk)
    let backup_path = if db_path.exists() {
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        let backups_dir = db_path
            .parent()
            .unwrap_or_else(|| Path::new("."))
            .join("backups");
        let _ = fs::create_dir_all(&backups_dir);
        let ts = Utc::now().format("%Y%m%d_%H%M%S");
        let dest = backups_dir.join(format!("himnario_pre_factory_reset_{ts}.sqlite"));
        fs::copy(db_path, &dest)?;
        Some(dest.to_string_lossy().to_string())
    } else {
        None
    };

    let _ = log_service::append_log(
        logs_dir,
        "WARN",
        "factory_reset",
        &format!(
            "Admin '{}' inició restauración a estado de fábrica. Respaldo previo: {}",
            admin.username,
            backup_path.as_deref().unwrap_or("memoria")
        ),
    );

    // 4. Wipe all tables cleanly
    conn.pragma_update(None, "foreign_keys", "OFF")?;
    let wipe_res: AppResult<()> = (|| {
        conn.execute_batch("BEGIN IMMEDIATE;")?;
        for table in TABLES_TO_WIPE {
            if table_exists(conn, table) {
                conn.execute(&format!("DELETE FROM {table}"), [])?;
            }
        }
        conn.execute_batch("COMMIT;")?;
        Ok(())
    })();

    if let Err(err) = wipe_res {
        let _ = conn.execute_batch("ROLLBACK;");
        let _ = conn.pragma_update(None, "foreign_keys", "ON");
        return Err(err);
    }
    conn.pragma_update(None, "foreign_keys", "ON")?;

    // 5. Reload all factory defaults
    seed_all_factory_defaults(conn)?;
    let _ = conn.execute_batch("VACUUM;");

    let _ = log_service::append_log(
        logs_dir,
        "INFO",
        "factory_reset",
        "Restauración a estado de fábrica completada y datos por defecto recargados.",
    );

    let manifest = get_factory_defaults_manifest();
    Ok(FactoryResetResult {
        backup_path,
        restored_items: manifest.items,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;
    use crate::services::auth::InitialSetupInput;
    use crate::services::auth_service;
    use tempfile::tempdir;

    #[test]
    fn factory_reset_requires_both_secrets_and_reloads_defaults() {
        let manager = DatabaseManager::in_memory();
        let conn = manager.open_and_migrate().unwrap();
        let tmp = tempdir().unwrap();

        let setup = auth_service::run_initial_setup(
            &conn,
            InitialSetupInput {
                church_name: "Iglesia Test".into(),
                address: None,
                pastor: None,
                ccli_number: None,
                admin_username: "admin".into(),
                admin_display_name: "Admin".into(),
                admin_password: "StrongPassword#2026".into(),
                admin_person: None,
                additional_users: vec![],
            },
        )
        .unwrap();

        let admin = setup.admin_user;
        let recovery = setup.recovery_code;

        // Wrong admin password must fail
        assert!(factory_reset_database(
            &conn,
            &tmp.path().join("nonexistent.sqlite"),
            tmp.path(),
            &admin,
            "WrongPass#123",
            &recovery
        )
        .is_err());

        // Wrong recovery code must fail
        assert!(factory_reset_database(
            &conn,
            &tmp.path().join("nonexistent.sqlite"),
            tmp.path(),
            &admin,
            "StrongPassword#2026",
            "WRONG-CODE"
        )
        .is_err());

        // Both valid -> wipes users/church and reloads factory defaults
        let res = factory_reset_database(
            &conn,
            &tmp.path().join("nonexistent.sqlite"),
            tmp.path(),
            &admin,
            "StrongPassword#2026",
            &recovery,
        )
        .unwrap();

        assert!(!res.restored_items.is_empty());

        let users_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM usuarios", [], |r| r.get(0))
            .unwrap();
        assert_eq!(users_count, 0);

        let church_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM configuracion_iglesia", [], |r| r.get(0))
            .unwrap();
        assert_eq!(church_count, 0);

        let rv_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM biblias WHERE codigo = 'RV1909'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(rv_count, 1);

        let genres_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM generos_musicales", [], |r| r.get(0))
            .unwrap();
        assert!(genres_count >= 9);

        let lrclib_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM fuentes_api_letras WHERE tipo_proveedor = 'lrclib'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(lrclib_count, 1);
    }
}
