use crate::domain::{SystemParameter, SystemParameterUpdate, User};
use crate::error::{AppError, AppResult};
use chrono::Utc;
use rusqlite::{params, Connection};

pub fn list_system_parameters(conn: &Connection) -> AppResult<Vec<SystemParameter>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT clave, categoria, nombre, descripcion, tipo_valor, valor, valor_por_defecto, opciones_json, actualizado_en
        FROM parametros_sistema
        ORDER BY categoria ASC, nombre ASC
        "#,
    )?;
    let list = stmt
        .query_map([], |row| {
            Ok(SystemParameter {
                key: row.get(0)?,
                category: row.get(1)?,
                name: row.get(2)?,
                description: row.get(3)?,
                value_type: row.get(4)?,
                value: row.get(5)?,
                default_value: row.get(6)?,
                options_json: row.get(7)?,
                updated_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn save_system_parameters(
    conn: &Connection,
    actor: &User,
    updates: Vec<SystemParameterUpdate>,
) -> AppResult<Vec<SystemParameter>> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can modify system parameters.".to_string(),
        ));
    }
    let now = Utc::now().to_rfc3339();
    for item in updates {
        let clean_val = item.value.trim();
        conn.execute(
            "UPDATE parametros_sistema SET valor = ?1, actualizado_en = ?2 WHERE clave = ?3",
            params![clean_val, &now, &item.key],
        )?;
    }
    list_system_parameters(conn)
}

pub fn reset_system_parameters_to_default(
    conn: &Connection,
    actor: &User,
) -> AppResult<Vec<SystemParameter>> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can reset system parameters.".to_string(),
        ));
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE parametros_sistema SET valor = valor_por_defecto, actualizado_en = ?1",
        params![&now],
    )?;
    list_system_parameters(conn)
}
