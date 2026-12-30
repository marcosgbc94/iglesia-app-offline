use crate::domain::{User, UserRole};
use crate::error::{AppError, AppResult};
use crate::services::auth::security::{
    hash_secret, validate_max_len, validate_password_strength, verify_secret,
    verify_user_current_password, MAX_DISPLAY_NAME_CHARS, MAX_USERNAME_CHARS,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

pub fn map_user_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<User> {
    let role_str: String = row.get("rol")?;
    let password_hash: Option<String> = row.get("hash_contrasena")?;
    let is_church_account: i64 = row.get("es_cuenta_iglesia")?;
    let active: i64 = row.get("activo")?;
    Ok(User {
        uuid: row.get("uuid")?,
        username: row.get("usuario")?,
        display_name: row.get("nombre_visible")?,
        first_name: row.get("nombres")?,
        last_name: row.get("paterno")?,
        mother_last_name: row.get("materno")?,
        role: UserRole::from_db_str(&role_str),
        is_church_account: is_church_account != 0,
        has_password: password_hash
            .as_deref()
            .map(|s| !s.is_empty())
            .unwrap_or(false),
        active: active != 0,
        updated_at: row.get("actualizado_en")?,
    })
}

pub fn list_active_users(conn: &Connection) -> AppResult<Vec<User>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, usuario, nombre_visible, hash_contrasena, nombres, paterno, materno,
               rol, es_cuenta_iglesia, activo, actualizado_en
        FROM usuarios
        WHERE activo = 1
        ORDER BY es_cuenta_iglesia DESC,
                 CASE rol WHEN 'Administrador' THEN 1 WHEN 'Editor' THEN 2 ELSE 3 END,
                 nombre_visible ASC
        "#,
    )?;
    let users = stmt
        .query_map([], map_user_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(users)
}

pub fn list_all_users(conn: &Connection) -> AppResult<Vec<User>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, usuario, nombre_visible, hash_contrasena, nombres, paterno, materno,
               rol, es_cuenta_iglesia, activo, actualizado_en
        FROM usuarios
        ORDER BY es_cuenta_iglesia DESC,
                 CASE rol WHEN 'Administrador' THEN 1 WHEN 'Editor' THEN 2 ELSE 3 END,
                 nombre_visible ASC
        "#,
    )?;
    let users = stmt
        .query_map([], map_user_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(users)
}

pub fn get_user_by_uuid(conn: &Connection, user_uuid: &str) -> AppResult<User> {
    conn.query_row(
        r#"
        SELECT uuid, usuario, nombre_visible, hash_contrasena, nombres, paterno, materno,
               rol, es_cuenta_iglesia, activo, actualizado_en
        FROM usuarios
        WHERE uuid = ?1
        "#,
        params![user_uuid],
        map_user_row,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound("User not found.".to_string()))
}

/// Authenticates a local user.
/// - "Mi Iglesia" (`es_cuenta_iglesia = 1`) allows passwordless login when `hash_contrasena IS NULL`,
///   and requires password verification on every session if the Admin configured one.
/// - All other accounts (`Administrador`, `Editor`, additional `Visualizador`) strictly require a valid password.
pub fn authenticate_user(
    conn: &Connection,
    user_uuid: &str,
    password: Option<&str>,
) -> AppResult<User> {
    let row_data: Option<(User, Option<String>)> = conn
        .query_row(
            r#"
            SELECT uuid, usuario, nombre_visible, hash_contrasena, nombres, paterno, materno,
                   rol, es_cuenta_iglesia, activo, actualizado_en
            FROM usuarios
            WHERE uuid = ?1 AND activo = 1
            "#,
            params![user_uuid],
            |row| {
                let hash: Option<String> = row.get("hash_contrasena")?;
                let user = map_user_row(row)?;
                Ok((user, hash))
            },
        )
        .optional()?;

    let (user, hash_opt) =
        row_data.ok_or_else(|| AppError::Unauthorized("Invalid user account.".to_string()))?;

    match hash_opt {
        None => {
            if user.is_church_account {
                Ok(user)
            } else {
                Err(AppError::Unauthorized(
                    "This account requires a configured password.".to_string(),
                ))
            }
        }
        Some(stored_hash) if stored_hash.is_empty() => {
            if user.is_church_account {
                Ok(user)
            } else {
                Err(AppError::Unauthorized(
                    "This account requires a configured password.".to_string(),
                ))
            }
        }
        Some(stored_hash) => {
            let provided = password.unwrap_or_default();
            if provided.is_empty() || !verify_secret(provided, &stored_hash) {
                return Err(AppError::Unauthorized("Incorrect password.".to_string()));
            }
            Ok(user)
        }
    }
}

pub fn create_user_internal(
    conn: &Connection,
    username: &str,
    display_name: &str,
    password: &str,
    role: UserRole,
) -> AppResult<User> {
    let clean_username = username.trim().to_lowercase();
    let clean_display = display_name.trim();
    if clean_username.is_empty() || clean_display.is_empty() {
        return Err(AppError::Validation(
            "Username and display name are required.".to_string(),
        ));
    }
    validate_max_len("El nombre de usuario", &clean_username, MAX_USERNAME_CHARS)?;
    validate_max_len("El nombre visible", clean_display, MAX_DISPLAY_NAME_CHARS)?;
    validate_password_strength(conn, password)?;

    let uuid = Uuid::new_v4().to_string();
    let hash = hash_secret(password)?;
    let now = Utc::now().to_rfc3339();

    conn.execute(
        r#"
        INSERT INTO usuarios
            (uuid, usuario, nombre_visible, hash_contrasena, rol, es_cuenta_iglesia, activo, actualizado_en)
        VALUES (?1, ?2, ?3, ?4, ?5, 0, 1, ?6)
        "#,
        params![
            uuid,
            clean_username,
            clean_display,
            hash,
            role.to_db_str(),
            now
        ],
    )?;

    get_user_by_uuid(conn, &uuid)
}

/// Admin-only: sets or clears the password on the mandatory common account "Mi Iglesia"
/// after verifying the active Administrator's current password.
pub fn set_church_account_password(
    conn: &Connection,
    actor: &User,
    admin_password: &str,
    new_password: Option<&str>,
) -> AppResult<User> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede cambiar la contraseña de Mi Iglesia.".to_string(),
        ));
    }
    if admin_password.is_empty() {
        return Err(AppError::Validation(
            "Debes ingresar tu contraseña actual de administrador para continuar.".to_string(),
        ));
    }

    let stored_admin_hash: Option<String> = conn
        .query_row(
            "SELECT hash_contrasena FROM usuarios WHERE uuid = ?1 AND rol = 'Administrador' AND activo = 1",
            params![&actor.uuid],
            |row| row.get(0),
        )
        .optional()?
        .flatten();

    let Some(admin_hash) = stored_admin_hash else {
        return Err(AppError::Unauthorized(
            "No se pudo verificar la cuenta de administrador.".to_string(),
        ));
    };

    if !verify_secret(admin_password, &admin_hash) {
        return Err(AppError::Unauthorized(
            "La contraseña de administrador es incorrecta.".to_string(),
        ));
    }

    let hash_opt = match new_password.map(str::trim).filter(|s| !s.is_empty()) {
        Some(pw) => {
            validate_password_strength(conn, pw)?;
            Some(hash_secret(pw)?)
        }
        None => None,
    };

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE usuarios SET hash_contrasena = ?1, actualizado_en = ?2 WHERE es_cuenta_iglesia = 1",
        params![hash_opt, now],
    )?;

    let uuid: String = conn.query_row(
        "SELECT uuid FROM usuarios WHERE es_cuenta_iglesia = 1 LIMIT 1",
        [],
        |row| row.get(0),
    )?;
    get_user_by_uuid(conn, &uuid)
}

/// Offline recovery: resets an Administrator's password using the church's unique recovery code.
pub fn reset_admin_password_with_recovery_code(
    conn: &Connection,
    admin_username: &str,
    recovery_code: &str,
    new_password: &str,
) -> AppResult<User> {
    validate_password_strength(conn, new_password)?;
    let stored_recovery_hash: String = conn
        .query_row(
            "SELECT hash_codigo_recuperacion FROM configuracion_iglesia LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Church configuration not found.".to_string()))?;

    if !verify_secret(recovery_code.trim(), &stored_recovery_hash) {
        return Err(AppError::Unauthorized("Invalid recovery code.".to_string()));
    }

    let admin_uuid: String = conn
        .query_row(
            "SELECT uuid FROM usuarios WHERE usuario = ?1 AND rol = 'Administrador' AND activo = 1",
            params![admin_username.trim().to_lowercase()],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Administrator account not found.".to_string()))?;

    let new_hash = hash_secret(new_password)?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE usuarios SET hash_contrasena = ?1, actualizado_en = ?2 WHERE uuid = ?3",
        params![new_hash, now, admin_uuid],
    )?;

    get_user_by_uuid(conn, &admin_uuid)
}

/// Regenerates the church secret recovery code after verifying the active Administrator's password.
/// Invalidates the previous recovery code immediately and returns the new plaintext code once.
pub fn regenerate_recovery_code(
    conn: &Connection,
    admin: &User,
    admin_password: &str,
) -> AppResult<String> {
    if !admin.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede regenerar la clave de recuperación.".into(),
        ));
    }
    if admin_password.is_empty() {
        return Err(AppError::Validation(
            "Debes ingresar tu contraseña actual de administrador.".into(),
        ));
    }

    let stored_hash: Option<String> = conn
        .query_row(
            "SELECT hash_contrasena FROM usuarios WHERE uuid = ?1 AND rol = 'Administrador' AND activo = 1",
            params![&admin.uuid],
            |row| row.get(0),
        )
        .optional()?
        .flatten();

    let Some(hash) = stored_hash else {
        return Err(AppError::Unauthorized(
            "No se pudo verificar la cuenta de administrador.".into(),
        ));
    };

    if !verify_secret(admin_password, &hash) {
        return Err(AppError::Unauthorized(
            "La contraseña de administrador es incorrecta.".into(),
        ));
    }

    let new_code = crate::services::auth::security::generate_recovery_code();
    let new_hash = hash_secret(&new_code)?;
    let now = Utc::now().to_rfc3339();

    let affected = conn.execute(
        "UPDATE configuracion_iglesia SET hash_codigo_recuperacion = ?1, actualizado_en = ?2",
        params![new_hash, now],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(
            "No se encontró la configuración de iglesia.".into(),
        ));
    }

    Ok(new_code)
}

/// Allows an authenticated non-church user to update their own display name and optionally password.
/// Changing password strictly requires verifying `current_password` against the stored Argon2id hash.
pub fn update_own_account(
    conn: &Connection,
    actor: &User,
    display_name: &str,
    current_password: Option<&str>,
    new_password: Option<&str>,
) -> AppResult<User> {
    if actor.is_church_account {
        return Err(AppError::Forbidden(
            "La cuenta común 'Mi Iglesia' solo puede ser configurada por un Administrador desde Ajustes."
                .to_string(),
        ));
    }
    let clean_display = display_name.trim();
    if clean_display.is_empty() {
        return Err(AppError::Validation(
            "Display name cannot be empty.".to_string(),
        ));
    }
    validate_max_len("El nombre visible", clean_display, MAX_DISPLAY_NAME_CHARS)?;
    let now = Utc::now().to_rfc3339();
    if let Some(pw) = new_password.map(str::trim).filter(|s| !s.is_empty()) {
        validate_password_strength(conn, pw)?;
        verify_user_current_password(conn, &actor.uuid, current_password)?;
        let hash = hash_secret(pw)?;
        conn.execute(
            "UPDATE usuarios SET nombre_visible = ?1, hash_contrasena = ?2, actualizado_en = ?3 WHERE uuid = ?4",
            params![clean_display, hash, now, &actor.uuid],
        )?;
    } else {
        conn.execute(
            "UPDATE usuarios SET nombre_visible = ?1, actualizado_en = ?2 WHERE uuid = ?3",
            params![clean_display, now, &actor.uuid],
        )?;
    }
    get_user_by_uuid(conn, &actor.uuid)
}

/// Admin-only: updates a local user's display name, role, active status, and optional new password.
/// Changing password strictly requires verifying `current_password` against the user's stored hash.
pub fn update_local_user(
    conn: &Connection,
    actor: &User,
    target_uuid: &str,
    display_name: &str,
    role: UserRole,
    active: bool,
    current_password: Option<&str>,
    new_password: Option<&str>,
) -> AppResult<User> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can edit local users.".to_string(),
        ));
    }
    let target = get_user_by_uuid(conn, target_uuid)?;
    if target.is_church_account {
        return Err(AppError::Validation(
            "La cuenta común 'Mi Iglesia' se gestiona desde la sección Mi Iglesia.".to_string(),
        ));
    }
    let clean_display = display_name.trim();
    if clean_display.is_empty() {
        return Err(AppError::Validation("Display name is required.".to_string()));
    }
    validate_max_len("El nombre visible", clean_display, MAX_DISPLAY_NAME_CHARS)?;

    // Prevent removing or deactivating the last active Administrator
    if target.role == UserRole::Administrator && (!active || role != UserRole::Administrator) {
        let other_admins: i64 = conn.query_row(
            "SELECT COUNT(1) FROM usuarios WHERE rol = 'Administrador' AND activo = 1 AND uuid != ?1",
            params![target_uuid],
            |row| row.get(0),
        )?;
        if other_admins == 0 {
            return Err(AppError::Validation(
                "Debe existir al menos un Administrador activo en el sistema.".to_string(),
            ));
        }
    }

    let now = Utc::now().to_rfc3339();
    if let Some(pw) = new_password.map(str::trim).filter(|s| !s.is_empty()) {
        validate_password_strength(conn, pw)?;
        verify_user_current_password(conn, target_uuid, current_password)?;
        let hash = hash_secret(pw)?;
        conn.execute(
            "UPDATE usuarios SET nombre_visible = ?1, rol = ?2, activo = ?3, hash_contrasena = ?4, actualizado_en = ?5 WHERE uuid = ?6",
            params![
                clean_display,
                role.to_db_str(),
                active as i64,
                hash,
                now,
                target_uuid
            ],
        )?;
    } else {
        conn.execute(
            "UPDATE usuarios SET nombre_visible = ?1, rol = ?2, activo = ?3, actualizado_en = ?4 WHERE uuid = ?5",
            params![
                clean_display,
                role.to_db_str(),
                active as i64,
                now,
                target_uuid
            ],
        )?;
    }

    get_user_by_uuid(conn, target_uuid)
}
