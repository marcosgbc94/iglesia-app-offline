use crate::error::{AppError, AppResult};
use crate::models::User;
use crate::services::remote_server::RemoteServerState;
use crate::services::{auth_service, catalog_service};
use rusqlite::Connection;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BootProgress {
    pub stage: String,
    pub progress: u8,
    pub ready: bool,
    pub error: Option<String>,
}

pub struct AppState {
    pub db: Mutex<Option<Connection>>,
    pub boot_progress: Mutex<BootProgress>,
    pub active_user: Mutex<Option<User>>,
    pub db_path: PathBuf,
    pub bibles_dir: PathBuf,
    pub default_media_dir: PathBuf,
    pub default_logs_dir: PathBuf,
    pub remote_server: RemoteServerState,
}

impl AppState {
    pub fn new(
        conn: Connection,
        db_path: PathBuf,
        bibles_dir: PathBuf,
        default_media_dir: PathBuf,
        default_logs_dir: PathBuf,
    ) -> Self {
        Self {
            db: Mutex::new(Some(conn)),
            boot_progress: Mutex::new(BootProgress {
                stage: "ready".into(),
                progress: 100,
                ready: true,
                error: None,
            }),
            active_user: Mutex::new(None),
            db_path,
            bibles_dir,
            default_media_dir,
            default_logs_dir,
            remote_server: RemoteServerState::new(),
        }
    }

    pub fn new_initializing(
        db_path: PathBuf,
        bibles_dir: PathBuf,
        default_media_dir: PathBuf,
        default_logs_dir: PathBuf,
    ) -> Self {
        Self {
            db: Mutex::new(None),
            boot_progress: Mutex::new(BootProgress {
                stage: "opening".into(),
                progress: 10,
                ready: false,
                error: None,
            }),
            active_user: Mutex::new(None),
            db_path,
            bibles_dir,
            default_media_dir,
            default_logs_dir,
            remote_server: RemoteServerState::new(),
        }
    }

    pub fn get_boot_progress(&self) -> BootProgress {
        self.boot_progress
            .lock()
            .map(|g| g.clone())
            .unwrap_or(BootProgress {
                stage: "opening".into(),
                progress: 10,
                ready: false,
                error: None,
            })
    }

    pub fn set_boot_stage(&self, stage: &str, progress: u8) -> BootProgress {
        let next = BootProgress {
            stage: stage.to_string(),
            progress,
            ready: false,
            error: None,
        };
        if let Ok(mut guard) = self.boot_progress.lock() {
            *guard = next.clone();
        }
        next
    }

    pub fn finish_boot(&self, conn: Connection) -> BootProgress {
        if let Ok(mut db_guard) = self.db.lock() {
            *db_guard = Some(conn);
        }
        let next = BootProgress {
            stage: "ready".into(),
            progress: 100,
            ready: true,
            error: None,
        };
        if let Ok(mut guard) = self.boot_progress.lock() {
            *guard = next.clone();
        }
        next
    }

    pub fn fail_boot(&self, message: String) -> BootProgress {
        let next = BootProgress {
            stage: "error".into(),
            progress: 100,
            ready: false,
            error: Some(message),
        };
        if let Ok(mut guard) = self.boot_progress.lock() {
            *guard = next.clone();
        }
        next
    }

    /// Executes an operation with a locked SQLite connection (no active session required).
    pub fn with_db<T>(&self, f: impl FnOnce(&Connection) -> AppResult<T>) -> AppResult<T> {
        let guard = self
            .db
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
        let conn = guard
            .as_ref()
            .ok_or_else(|| AppError::Internal("Database is still initializing".into()))?;
        f(conn)
    }

    /// Executes an operation requiring any authenticated session.
    pub fn with_session<T>(&self, f: impl FnOnce(&Connection, &User) -> AppResult<T>) -> AppResult<T> {
        let user = {
            let active = self
                .active_user
                .lock()
                .map_err(|_| AppError::Internal("Session lock poisoned".into()))?;
            auth_service::require_session(&active)?
        };
        let guard = self
            .db
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
        let conn = guard
            .as_ref()
            .ok_or_else(|| AppError::Internal("Database is still initializing".into()))?;
        f(conn, &user)
    }

    /// Executes an operation requiring Editor or Administrator role.
    pub fn with_editor<T>(&self, f: impl FnOnce(&Connection, &User) -> AppResult<T>) -> AppResult<T> {
        let user = {
            let active = self
                .active_user
                .lock()
                .map_err(|_| AppError::Internal("Session lock poisoned".into()))?;
            auth_service::require_editor_or_admin(&active)?
        };
        let guard = self
            .db
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
        let conn = guard
            .as_ref()
            .ok_or_else(|| AppError::Internal("Database is still initializing".into()))?;
        f(conn, &user)
    }

    /// Executes an operation requiring Administrator role.
    pub fn with_admin<T>(&self, f: impl FnOnce(&Connection, &User) -> AppResult<T>) -> AppResult<T> {
        let admin = {
            let active = self
                .active_user
                .lock()
                .map_err(|_| AppError::Internal("Session lock poisoned".into()))?;
            auth_service::require_admin(&active)?
        };
        let guard = self
            .db
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
        let conn = guard
            .as_ref()
            .ok_or_else(|| AppError::Internal("Database is still initializing".into()))?;
        f(conn, &admin)
    }

    /// Resolves the effective local media library directory for a user.
    pub fn resolve_media_dir(&self, conn: &Connection, user_uuid: &str) -> PathBuf {
        catalog_service::get_effective_preferences(conn, user_uuid)
            .ok()
            .and_then(|p| p.local_media_dir)
            .filter(|s| !s.trim().is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| self.default_media_dir.clone())
    }

    /// Resolves the effective user-configurable logs directory (falls back to `<Documents>/Himnario Desktop/Logs`).
    pub fn resolve_logs_dir(&self, conn: &Connection) -> PathBuf {
        conn.query_row(
            "SELECT valor FROM parametros_sistema WHERE clave = 'carpeta_logs'",
            [],
            |row| row.get::<_, String>(0),
        )
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| self.default_logs_dir.clone())
    }
}
