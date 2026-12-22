use crate::error::{AppError, AppResult};
use crate::models::User;
use crate::services::remote_server::RemoteServerState;
use crate::services::{auth_service, catalog_service};
use rusqlite::Connection;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct AppState {
    pub db: Mutex<Connection>,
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
            db: Mutex::new(conn),
            active_user: Mutex::new(None),
            db_path,
            bibles_dir,
            default_media_dir,
            default_logs_dir,
            remote_server: RemoteServerState::new(),
        }
    }

    /// Executes an operation with a locked SQLite connection (no active session required).
    pub fn with_db<T>(&self, f: impl FnOnce(&Connection) -> AppResult<T>) -> AppResult<T> {
        let conn = self
            .db
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
        f(&conn)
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
        let conn = self
            .db
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
        f(&conn, &user)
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
        let conn = self
            .db
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
        f(&conn, &user)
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
        let conn = self
            .db
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
        f(&conn, &admin)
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

    /// Resolves the effective user-configurable logs directory (falls back to `<Documents>/HimnarioLogs`).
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
