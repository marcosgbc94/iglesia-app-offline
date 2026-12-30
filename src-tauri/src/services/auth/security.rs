use crate::domain::User;
use crate::error::{AppError, AppResult};
use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use rand::Rng;
use rusqlite::{params, Connection, OptionalExtension};

pub fn hash_secret(secret: &str) -> AppResult<String> {
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    argon2
        .hash_password(secret.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|e| AppError::Internal(format!("Password hashing failed: {e}")))
}

pub fn verify_secret(secret: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(secret.as_bytes(), &parsed)
        .is_ok()
}

pub const MAX_CHURCH_NAME_CHARS: usize = 100;
pub const MAX_CHURCH_PASTOR_CHARS: usize = 100;
pub const MAX_CHURCH_CCLI_CHARS: usize = 32;
pub const MAX_CHURCH_ADDRESS_CHARS: usize = 200;
pub const MAX_USERNAME_CHARS: usize = 40;
pub const MAX_DISPLAY_NAME_CHARS: usize = 80;
pub const MAX_PASSWORD_CHARS: usize = 128;

pub fn validate_max_len(field_label: &str, value: &str, max_chars: usize) -> AppResult<()> {
    if value.chars().count() > max_chars {
        return Err(AppError::Validation(format!(
            "{field_label} supera el máximo permitido de {max_chars} caracteres."
        )));
    }
    Ok(())
}

pub fn is_strong_password_required(conn: &Connection) -> bool {
    conn.query_row(
        "SELECT valor FROM parametros_sistema WHERE clave = 'exigir_clave_fuerte'",
        [],
        |row| row.get::<_, String>(0),
    )
    .optional()
    .ok()
    .flatten()
    .map(|v| v.trim().eq_ignore_ascii_case("true"))
    .unwrap_or(true)
}

/// Enforces minimum and maximum password strength/length across all screens and endpoints,
/// respecting the `exigir_clave_fuerte` system parameter.
pub fn validate_password_strength(conn: &Connection, password: &str) -> AppResult<()> {
    let char_len = password.chars().count();
    if char_len > MAX_PASSWORD_CHARS {
        return Err(AppError::Validation(format!(
            "La contraseña supera el máximo permitido de {MAX_PASSWORD_CHARS} caracteres."
        )));
    }

    if !is_strong_password_required(conn) {
        if char_len < 4 {
            return Err(AppError::Validation(
                "La contraseña debe tener al menos 4 caracteres.".to_string(),
            ));
        }
        return Ok(());
    }

    let has_upper = password.chars().any(|c| c.is_ascii_uppercase());
    let has_lower = password.chars().any(|c| c.is_ascii_lowercase());
    let has_digit = password.chars().any(|c| c.is_ascii_digit());

    if char_len < 8 || !has_upper || !has_lower || !has_digit {
        return Err(AppError::Validation(
            "La contraseña es demasiado débil. Debe tener al menos 8 caracteres, incluyendo mayúscula, minúscula y número."
                .to_string(),
        ));
    }
    Ok(())
}

pub fn generate_recovery_code() -> String {
    const CHARSET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut rng = rand::thread_rng();
    let mut parts = Vec::with_capacity(4);
    for _ in 0..4 {
        let block: String = (0..4)
            .map(|_| {
                let idx = rng.gen_range(0..CHARSET.len());
                CHARSET[idx] as char
            })
            .collect();
        parts.push(block);
    }
    parts.join("-")
}

pub fn require_session(active_user: &Option<User>) -> AppResult<User> {
    active_user
        .clone()
        .ok_or_else(|| AppError::Unauthorized("Active user session is required.".to_string()))
}

pub fn require_editor_or_admin(active_user: &Option<User>) -> AppResult<User> {
    let user = require_session(active_user)?;
    if !user.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Editor or Administrator role is required for this operation.".to_string(),
        ));
    }
    Ok(user)
}

pub fn require_admin(active_user: &Option<User>) -> AppResult<User> {
    let user = require_session(active_user)?;
    if !user.role.is_admin() {
        return Err(AppError::Forbidden(
            "Administrator role is required for this operation.".to_string(),
        ));
    }
    Ok(user)
}

pub(super) fn verify_user_current_password(
    conn: &Connection,
    user_uuid: &str,
    current_password: Option<&str>,
) -> AppResult<()> {
    let stored_hash: Option<String> = conn
        .query_row(
            "SELECT hash_contrasena FROM usuarios WHERE uuid = ?1",
            params![user_uuid],
            |row| row.get(0),
        )
        .optional()?
        .flatten();

    if let Some(hash) = stored_hash.filter(|h| !h.is_empty()) {
        let provided = current_password.unwrap_or_default();
        if provided.is_empty() || !verify_secret(provided, &hash) {
            return Err(AppError::Unauthorized(
                "La contraseña actual ingresada es incorrecta.".to_string(),
            ));
        }
    }
    Ok(())
}
