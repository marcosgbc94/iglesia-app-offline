pub mod bible_adapters;
pub mod factory_defaults;
pub mod schema;
pub mod seeds;
pub mod text_normalizer;

pub use schema::{apply_migrations, CURRENT_SCHEMA_VERSION};
pub use seeds::{
    ensure_lyrics_api_sources_table_and_seed, ensure_system_parameters_table_and_seed,
    index_bible_from_json, index_bible_from_json_with_overrides, seed_bundled_rv1909,
    seed_reference_catalogs,
};

use crate::error::AppResult;
use chrono::Utc;
use rusqlite::Connection;
use std::fs;
use std::path::PathBuf;

pub struct DatabaseManager {
    db_path: Option<PathBuf>,
    backup_dir: Option<PathBuf>,
}

impl DatabaseManager {
    pub fn new(db_path: PathBuf, backup_dir: PathBuf) -> Self {
        Self {
            db_path: Some(db_path),
            backup_dir: Some(backup_dir),
        }
    }

    pub fn in_memory() -> Self {
        Self {
            db_path: None,
            backup_dir: None,
        }
    }

    pub fn open_and_migrate(&self) -> AppResult<Connection> {
        self.open_and_migrate_with_progress(|_, _| {})
    }

    pub fn open_and_migrate_with_progress(
        &self,
        mut on_progress: impl FnMut(&str, u8),
    ) -> AppResult<Connection> {
        on_progress("opening", 15);
        let conn = match &self.db_path {
            Some(path) => {
                if let Some(parent) = path.parent() {
                    fs::create_dir_all(parent)?;
                }
                Connection::open(path)?
            }
            None => Connection::open_in_memory()?,
        };

        // Configure WAL mode, foreign keys, and busy timeout
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.pragma_update(None, "busy_timeout", 5000)?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;

        // Fast SQLite integrity check on open
        let quick_check: String = conn
            .query_row("PRAGMA quick_check", [], |row| row.get(0))
            .unwrap_or_else(|_| "error".to_string());
        if quick_check != "ok" {
            eprintln!("[himnario-db] WARNING: SQLite quick_check reported: {quick_check}");
        }

        let existing_version: i64 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if existing_version < CURRENT_SCHEMA_VERSION {
            on_progress("migrating", 30);
            self.create_rotating_pre_migration_backup()?;
            apply_migrations(&conn)?;
            on_progress("seeding_catalogs", 50);
            seed_reference_catalogs(&conn)?;
            on_progress("indexing_bible", 65);
            seed_bundled_rv1909(&conn)?;
            conn.pragma_update(None, "user_version", CURRENT_SCHEMA_VERSION)?;
        }

        on_progress("finalizing", 88);
        crate::services::song_service::backfill_missing_song_codes(&conn)?;
        seed_reference_catalogs(&conn)?;
        seed_bundled_rv1909(&conn)?;
        crate::services::bible_service::enforce_single_bible_default(&conn)?;
        ensure_system_parameters_table_and_seed(&conn)?;
        ensure_lyrics_api_sources_table_and_seed(&conn)?;
        crate::services::alert_service::ensure_alerts_table_and_seed(&conn)?;
        crate::services::source_service::ensure_song_sources_tables_and_seed(&conn)?;
        crate::services::setlist_service::ensure_setlist_mixed_items_schema(&conn)?;
        crate::services::catalog::ensure_user_activity_table(&conn)?;
        crate::services::catalog::ensure_background_assets_table(&conn)?;
        crate::services::audit_service::ensure_audit_and_versioning_schema(&conn)?;
        crate::services::planner_service::ensure_planner_tables(&conn)?;
        crate::services::church_service::ensure_church_admin_tables(&conn)?;
        crate::services::auth::users::ensure_user_roles_table(&conn)?;

        on_progress("ready", 100);
        Ok(conn)
    }

    /// Creates an automatic silent backup in `app_data_dir/backups/` before applying
    /// schema migrations, retaining only the latest 5 copies.
    fn create_rotating_pre_migration_backup(&self) -> AppResult<()> {
        let (Some(db_path), Some(backup_dir)) = (&self.db_path, &self.backup_dir) else {
            return Ok(());
        };
        if !db_path.exists() {
            return Ok(());
        }

        fs::create_dir_all(backup_dir)?;
        let timestamp = Utc::now().format("%Y%m%d_%H%M%S");
        let backup_file = backup_dir.join(format!("himnario_pre_migration_{}.sqlite", timestamp));
        fs::copy(db_path, &backup_file)?;

        let mut backups: Vec<PathBuf> = fs::read_dir(backup_dir)?
            .filter_map(|entry| entry.ok().map(|e| e.path()))
            .filter(|p| {
                p.file_name()
                    .and_then(|n| n.to_str())
                    .map(|s| s.starts_with("himnario_pre_migration_") && s.ends_with(".sqlite"))
                    .unwrap_or(false)
            })
            .collect();

        backups.sort();
        while backups.len() > 5 {
            if let Some(oldest) = backups.first().cloned() {
                let _ = fs::remove_file(oldest);
                backups.remove(0);
            }
        }

        Ok(())
    }
}
