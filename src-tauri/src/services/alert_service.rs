use crate::error::{AppError, AppResult};
use crate::models::{Alert, AlertInput, User};
use chrono::Utc;
use rusqlite::{params, Connection};
use uuid::Uuid;

/// Ensures the `alertas` table exists and seeds practical default church alerts idempotently
/// when the table is empty.
pub fn ensure_alerts_table_and_seed(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS alertas (
            uuid TEXT PRIMARY KEY,
            titulo TEXT NOT NULL,
            texto TEXT NOT NULL,
            es_predeterminada INTEGER NOT NULL DEFAULT 0,
            creado_por TEXT,
            actualizado_en TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_alertas_actualizado
            ON alertas(actualizado_en DESC);
        "#,
    )?;

    let count: i64 = conn.query_row("SELECT COUNT(1) FROM alertas", [], |row| row.get(0))?;
    if count > 0 {
        return Ok(());
    }

    let now = Utc::now().to_rfc3339();
    let defaults: &[(&str, &str, &str)] = &[
        (
            "alert-default-silence",
            "Silenciar teléfonos",
            "Por favor, pon tu teléfono celular en silencio o modo vibración durante el culto.",
        ),
        (
            "alert-default-welcome",
            "Bienvenidos",
            "¡Bienvenidos a nuestra iglesia!\nNos alegra mucho compartir este tiempo de adoración contigo.",
        ),
        (
            "alert-default-vehicle",
            "Vehículo obstruyendo",
            "Se solicita al dueño del vehículo con patente ____ acercarse a la entrada principal.",
        ),
        (
            "alert-default-kids",
            "Escuela Dominical",
            "Se solicita la presencia de los padres de ____ en la sala de Escuela Dominical.",
        ),
        (
            "alert-default-offering",
            "Tiempo de Ofrenda",
            "Gracias por tu generosidad.\nDios ama al dador alegre (2 Corintios 9:7).",
        ),
        (
            "alert-default-announcement",
            "Anuncio Importante",
            "Atención congregación:\nRecuerda revisar los anuncios semanales al finalizar la reunión.",
        ),
    ];

    for (uuid, title, text) in defaults {
        conn.execute(
            r#"
            INSERT OR IGNORE INTO alertas (
                uuid, titulo, texto, es_predeterminada, creado_por, actualizado_en
            ) VALUES (?1, ?2, ?3, 1, NULL, ?4)
            "#,
            params![uuid, title, text, now],
        )?;
    }

    Ok(())
}

pub fn list_alerts(conn: &Connection, include_deleted: bool) -> AppResult<Vec<Alert>> {
    let vigencia_filter = if include_deleted { 0 } else { 1 };
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, titulo, texto, es_predeterminada, creado_por, actualizado_en
        FROM alertas
        WHERE vigencia = ?1
        ORDER BY es_predeterminada ASC, actualizado_en DESC, titulo COLLATE NOCASE ASC
        "#,
    )?;
    let rows = stmt
        .query_map(params![vigencia_filter], |row| {
            Ok(Alert {
                uuid: row.get(0)?,
                title: row.get(1)?,
                text: row.get(2)?,
                is_default: row.get::<_, i64>(3)? != 0,
                created_by: row.get(4)?,
                updated_at: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn save_alert(conn: &Connection, actor: &User, input: AlertInput) -> AppResult<Alert> {
    let clean_title = input.title.trim();
    let clean_text = input.text.trim();
    if clean_title.is_empty() {
        return Err(AppError::Validation(
            "El título de la alerta es obligatorio.".to_string(),
        ));
    }
    if clean_text.is_empty() {
        return Err(AppError::Validation(
            "El texto de la alerta es obligatorio.".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    let is_update = input.uuid.as_ref().map(|u| !u.trim().is_empty()).unwrap_or(false);
    let alert_uuid = match input.uuid.filter(|u| !u.trim().is_empty()) {
        Some(existing_uuid) => {
            let updated = conn.execute(
                r#"
                UPDATE alertas
                SET titulo = ?1, texto = ?2, modificado_por = ?3, fecha_modificacion = ?4, actualizado_en = ?4
                WHERE uuid = ?5 AND vigencia = 1
                "#,
                params![clean_title, clean_text, &actor.uuid, &now, &existing_uuid],
            )?;
            if updated == 0 {
                return Err(AppError::NotFound(
                    "No se encontró la alerta a actualizar.".to_string(),
                ));
            }
            existing_uuid
        }
        None => {
            let new_uuid = Uuid::new_v4().to_string();
            conn.execute(
                r#"
                INSERT INTO alertas (
                    uuid, titulo, texto, es_predeterminada, creado_por, fecha_creacion,
                    modificado_por, fecha_modificacion, activo, vigencia, actualizado_en
                ) VALUES (?1, ?2, ?3, 0, ?4, ?5, ?4, ?5, 1, 1, ?5)
                "#,
                params![&new_uuid, clean_title, clean_text, &actor.uuid, &now],
            )?;
            new_uuid
        }
    };

    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        if is_update { "modificar" } else { "crear" },
        "alerta",
        &alert_uuid,
        clean_title,
        None,
    );

    let alert = conn.query_row(
        r#"
        SELECT uuid, titulo, texto, es_predeterminada, creado_por, actualizado_en
        FROM alertas
        WHERE uuid = ?1
        "#,
        params![alert_uuid],
        |row| {
            Ok(Alert {
                uuid: row.get(0)?,
                title: row.get(1)?,
                text: row.get(2)?,
                is_default: row.get::<_, i64>(3)? != 0,
                created_by: row.get(4)?,
                updated_at: row.get(5)?,
            })
        },
    )?;

    Ok(alert)
}

pub fn delete_alert(conn: &Connection, actor: &User, alert_uuid: &str) -> AppResult<()> {
    let title: Option<String> = conn
        .query_row(
            "SELECT titulo FROM alertas WHERE uuid = ?1 AND vigencia = 1",
            params![alert_uuid],
            |row| row.get(0),
        )
        .ok();
    let Some(title) = title else {
        return Err(AppError::NotFound("Alerta no encontrada.".to_string()));
    };
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE alertas
        SET activo = 0, vigencia = 0, eliminado_en = ?2, eliminado_por = ?3,
            modificado_por = ?3, fecha_modificacion = ?2, actualizado_en = ?2
        WHERE uuid = ?1
        "#,
        params![alert_uuid, &now, &actor.uuid],
    )?;
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "eliminar_logico",
        "alerta",
        alert_uuid,
        &title,
        None,
    );
    Ok(())
}

pub fn restore_alert(conn: &Connection, actor: &User, alert_uuid: &str) -> AppResult<Alert> {
    let title: Option<String> = conn
        .query_row(
            "SELECT titulo FROM alertas WHERE uuid = ?1",
            params![alert_uuid],
            |row| row.get(0),
        )
        .ok();
    let Some(title) = title else {
        return Err(AppError::NotFound("Alerta no encontrada.".to_string()));
    };
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE alertas
        SET activo = 1, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL,
            modificado_por = ?3, fecha_modificacion = ?2, actualizado_en = ?2
        WHERE uuid = ?1
        "#,
        params![alert_uuid, &now, &actor.uuid],
    )?;
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "restaurar",
        "alerta",
        alert_uuid,
        &title,
        None,
    );
    let alert = conn.query_row(
        r#"
        SELECT uuid, titulo, texto, es_predeterminada, creado_por, actualizado_en
        FROM alertas
        WHERE uuid = ?1
        "#,
        params![alert_uuid],
        |row| {
            Ok(Alert {
                uuid: row.get(0)?,
                title: row.get(1)?,
                text: row.get(2)?,
                is_default: row.get::<_, i64>(3)? != 0,
                created_by: row.get(4)?,
                updated_at: row.get(5)?,
            })
        },
    )?;
    Ok(alert)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;
    use crate::models::UserRole;

    fn mock_user() -> User {
        User {
            uuid: "user-1".to_string(),
            username: "operador".to_string(),
            display_name: "Operador".to_string(),
            first_name: None,
            last_name: None,
            mother_last_name: None,
            person_uuid: None,
            person_reference: None,
            role: UserRole::Viewer,
            roles: vec![UserRole::Viewer],
            is_church_account: false,
            has_password: false,
            active: true,
            updated_at: Utc::now().to_rfc3339(),
        }
    }

    #[test]
    fn seeds_defaults_and_supports_crud() {
        let conn = DatabaseManager::in_memory()
            .open_and_migrate()
            .expect("open in-memory db");

        let seeded = list_alerts(&conn, false).expect("list seeded alerts");
        assert!(seeded.len() >= 6);
        assert!(seeded.iter().any(|a| a.title.contains("Silenciar")));

        let user = mock_user();
        let created = save_alert(
            &conn,
            &user,
            AlertInput {
                uuid: None,
                title: "Estacionamiento".to_string(),
                text: "Mover auto rojo patente AB-1234".to_string(),
            },
        )
        .expect("create alert");
        assert!(!created.is_default);
        assert_eq!(created.title, "Estacionamiento");

        let updated = save_alert(
            &conn,
            &user,
            AlertInput {
                uuid: Some(created.uuid.clone()),
                title: "Estacionamiento Urgente".to_string(),
                text: "Mover auto rojo ahora".to_string(),
            },
        )
        .expect("update alert");
        assert_eq!(updated.uuid, created.uuid);
        assert_eq!(updated.title, "Estacionamiento Urgente");

        delete_alert(&conn, &user, &created.uuid).expect("delete alert");
        let after = list_alerts(&conn, false).expect("list after delete");
        assert_eq!(after.len(), seeded.len());
    }
}
