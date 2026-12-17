//! Optional cloud synchronization module gated behind Cargo feature `cloud-sync`.
//! Disabled by default in standard 100% offline builds.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatusSummary {
    pub enabled: bool,
    pub state: String,
    pub pending_changes: i64,
    pub last_pulled_at: Option<String>,
    pub last_error: Option<String>,
}

pub fn is_cloud_sync_enabled() -> bool {
    cfg!(feature = "cloud-sync")
}

#[cfg(not(feature = "cloud-sync"))]
pub fn get_sync_status_summary(_conn: &rusqlite::Connection) -> SyncStatusSummary {
    SyncStatusSummary {
        enabled: false,
        state: "disabled".to_string(),
        pending_changes: 0,
        last_pulled_at: None,
        last_error: None,
    }
}

#[cfg(feature = "cloud-sync")]
pub mod client {
    use super::SyncStatusSummary;
    use crate::error::{AppError, AppResult};
    use chrono::Utc;
    use rusqlite::{params, Connection, OptionalExtension};

    pub const KEYRING_SERVICE: &str = "org.himnario.desktop.cloud-sync";

    pub fn enqueue_outbox_item(
        conn: &Connection,
        entity_type: &str,
        entity_uuid: &str,
        operation: &str,
        payload_json: &str,
    ) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        conn.execute(
            r#"
            INSERT INTO cola_sincronizacion (tipo_entidad, entidad_uuid, operacion, carga_json, intentos, creado_en)
            VALUES (?1, ?2, ?3, ?4, 0, ?5)
            "#,
            params![entity_type, entity_uuid, operation, payload_json, now],
        )?;
        Ok(())
    }

    pub fn get_sync_status_summary(conn: &Connection) -> SyncStatusSummary {
        let pending_changes: i64 = conn
            .query_row("SELECT COUNT(1) FROM cola_sincronizacion", [], |row| row.get(0))
            .unwrap_or(0);
        let state_row: Option<(Option<String>, String, Option<String>)> = conn
            .query_row(
                "SELECT ultimo_pull_en, ultimo_estado, ultimo_error FROM estado_sincronizacion LIMIT 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()
            .unwrap_or(None);

        match state_row {
            Some((last_pulled_at, state, last_error)) => SyncStatusSummary {
                enabled: true,
                state,
                pending_changes,
                last_pulled_at,
                last_error,
            },
            None => SyncStatusSummary {
                enabled: true,
                state: "idle".to_string(),
                pending_changes,
                last_pulled_at: None,
                last_error: None,
            },
        }
    }

    pub fn store_bearer_token(account_key: &str, token: &str) -> AppResult<()> {
        let entry = keyring::Entry::new(KEYRING_SERVICE, account_key)
            .map_err(|e| AppError::Internal(format!("Keyring init failed: {e}")))?;
        entry
            .set_password(token)
            .map_err(|e| AppError::Internal(format!("Keyring store failed: {e}")))?;
        Ok(())
    }

    pub fn load_bearer_token(account_key: &str) -> AppResult<Option<String>> {
        let entry = keyring::Entry::new(KEYRING_SERVICE, account_key)
            .map_err(|e| AppError::Internal(format!("Keyring init failed: {e}")))?;
        match entry.get_password() {
            Ok(token) => Ok(Some(token)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(AppError::Internal(format!("Keyring read failed: {e}"))),
        }
    }

    pub fn clear_bearer_token(account_key: &str) -> AppResult<()> {
        let entry = keyring::Entry::new(KEYRING_SERVICE, account_key)
            .map_err(|e| AppError::Internal(format!("Keyring init failed: {e}")))?;
        let _ = entry.delete_credential();
        Ok(())
    }
}

#[cfg(feature = "cloud-sync")]
pub fn get_sync_status_summary(conn: &rusqlite::Connection) -> SyncStatusSummary {
    client::get_sync_status_summary(conn)
}
