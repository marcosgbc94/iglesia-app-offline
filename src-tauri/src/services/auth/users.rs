use crate::domain::{PersonInput, PersonReference, User, UserRole};
use crate::error::{AppError, AppResult};
use crate::services::auth::people::{create_person, get_person_by_uuid};
use crate::services::auth::security::{
    hash_secret, validate_max_len, validate_password_strength, verify_secret,
    verify_user_current_password, MAX_DISPLAY_NAME_CHARS, MAX_USERNAME_CHARS,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;
use uuid::Uuid;

pub fn ensure_user_roles_table(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS usuario_roles (
            usuario_uuid TEXT NOT NULL REFERENCES usuarios(uuid) ON DELETE CASCADE,
            rol TEXT NOT NULL CHECK (rol IN ('Administrador', 'Editor', 'Visualizador')),
            PRIMARY KEY (usuario_uuid, rol)
        );
        CREATE INDEX IF NOT EXISTS idx_usuario_roles_usuario ON usuario_roles(usuario_uuid);
        INSERT OR IGNORE INTO usuario_roles (usuario_uuid, rol)
            SELECT uuid, rol FROM usuarios;
        "#,
    )?;
    for (col, def) in [
        ("vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("eliminado_en", "TEXT"),
        ("eliminado_por", "TEXT"),
    ] {
        crate::db::schema::ensure_column_exists(conn, "usuarios", col, def)?;
    }
    Ok(())
}

fn normalize_roles(roles: &[UserRole], fallback: UserRole) -> Vec<UserRole> {
    let mut out: Vec<UserRole> = Vec::new();
    for &r in roles {
        if !out.contains(&r) {
            out.push(r);
        }
    }
    if out.is_empty() {
        out.push(fallback);
    }
    out.sort_by_key(|r| r.rank());
    out
}

fn load_user_roles_map(conn: &Connection) -> AppResult<HashMap<String, Vec<UserRole>>> {
    ensure_user_roles_table(conn)?;
    let mut stmt = conn.prepare("SELECT usuario_uuid, rol FROM usuario_roles")?;
    let mut map: HashMap<String, Vec<UserRole>> = HashMap::new();
    let rows = stmt.query_map([], |row| {
        let uuid: String = row.get(0)?;
        let role_str: String = row.get(1)?;
        Ok((uuid, UserRole::from_db_str(&role_str)))
    })?;
    for row in rows {
        let (uuid, role) = row?;
        let entry = map.entry(uuid).or_default();
        if !entry.contains(&role) {
            entry.push(role);
        }
    }
    for roles in map.values_mut() {
        roles.sort_by_key(|r| r.rank());
    }
    Ok(map)
}

fn hydrate_user_roles(user: &mut User, roles_map: &HashMap<String, Vec<UserRole>>) {
    if user.is_church_account {
        user.roles = vec![UserRole::Viewer];
        return;
    }
    if let Some(found) = roles_map.get(&user.uuid) {
        if !found.is_empty() {
            user.roles = found.clone();
            return;
        }
    }
    user.roles = vec![user.role];
}

fn replace_user_roles(conn: &Connection, user_uuid: &str, roles: &[UserRole]) -> AppResult<()> {
    ensure_user_roles_table(conn)?;
    conn.execute(
        "DELETE FROM usuario_roles WHERE usuario_uuid = ?1",
        params![user_uuid],
    )?;
    for &r in roles {
        conn.execute(
            "INSERT OR IGNORE INTO usuario_roles (usuario_uuid, rol) VALUES (?1, ?2)",
            params![user_uuid, r.to_db_str()],
        )?;
    }
    Ok(())
}

pub fn map_user_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<User> {
    let role_str: String = row.get("rol")?;
    let parsed_role = UserRole::from_db_str(&role_str);
    let password_hash: Option<String> = row.get("hash_contrasena")?;
    let is_church_account: i64 = row.get("es_cuenta_iglesia")?;
    let active: i64 = row.get("activo")?;
    let person_uuid: Option<String> = row.get("persona_uuid").ok().flatten();
    let person_ref_str: Option<String> = row.get("persona_referencia").ok().flatten();
    Ok(User {
        uuid: row.get("uuid")?,
        username: row.get("usuario")?,
        display_name: row.get("nombre_visible")?,
        first_name: row.get("nombres")?,
        last_name: row.get("paterno")?,
        mother_last_name: row.get("materno")?,
        person_uuid,
        person_reference: person_ref_str.as_deref().map(PersonReference::from_db_str),
        role: parsed_role,
        roles: vec![parsed_role],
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
    ensure_user_roles_table(conn)?;
    let roles_map = load_user_roles_map(conn)?;
    let mut stmt = conn.prepare(
        r#"
        SELECT u.uuid, u.usuario, u.nombre_visible, u.hash_contrasena,
               COALESCE(p.nombres, u.nombres) AS nombres,
               COALESCE(p.paterno, u.paterno) AS paterno,
               COALESCE(p.materno, u.materno) AS materno,
               u.persona_uuid,
               p.referencia AS persona_referencia,
               u.rol, u.es_cuenta_iglesia, u.activo, u.actualizado_en
        FROM usuarios u
        LEFT JOIN personas p ON p.uuid = u.persona_uuid
        WHERE u.activo = 1 AND COALESCE(u.vigencia, 1) = 1
        ORDER BY u.es_cuenta_iglesia DESC,
                 CASE u.rol WHEN 'Administrador' THEN 1 WHEN 'Editor' THEN 2 ELSE 3 END,
                 u.nombre_visible ASC
        "#,
    )?;
    let mut users = stmt
        .query_map([], map_user_row)?
        .collect::<Result<Vec<_>, _>>()?;
    for u in &mut users {
        hydrate_user_roles(u, &roles_map);
    }
    Ok(users)
}

pub fn list_all_users(conn: &Connection, include_deleted: bool) -> AppResult<Vec<User>> {
    ensure_user_roles_table(conn)?;
    let roles_map = load_user_roles_map(conn)?;
    let vigencia_filter = if include_deleted { 0 } else { 1 };
    let mut stmt = conn.prepare(
        r#"
        SELECT u.uuid, u.usuario, u.nombre_visible, u.hash_contrasena,
               COALESCE(p.nombres, u.nombres) AS nombres,
               COALESCE(p.paterno, u.paterno) AS paterno,
               COALESCE(p.materno, u.materno) AS materno,
               u.persona_uuid,
               p.referencia AS persona_referencia,
               u.rol, u.es_cuenta_iglesia, u.activo, u.actualizado_en
        FROM usuarios u
        LEFT JOIN personas p ON p.uuid = u.persona_uuid
        WHERE COALESCE(u.vigencia, 1) = ?1
        ORDER BY u.es_cuenta_iglesia DESC,
                 CASE u.rol WHEN 'Administrador' THEN 1 WHEN 'Editor' THEN 2 ELSE 3 END,
                 u.nombre_visible ASC
        "#,
    )?;
    let mut users = stmt
        .query_map(params![vigencia_filter], map_user_row)?
        .collect::<Result<Vec<_>, _>>()?;
    for u in &mut users {
        hydrate_user_roles(u, &roles_map);
    }
    Ok(users)
}

pub fn get_user_by_uuid(conn: &Connection, user_uuid: &str) -> AppResult<User> {
    let roles_map = load_user_roles_map(conn)?;
    let mut user = conn
        .query_row(
            r#"
            SELECT u.uuid, u.usuario, u.nombre_visible, u.hash_contrasena,
                   COALESCE(p.nombres, u.nombres) AS nombres,
                   COALESCE(p.paterno, u.paterno) AS paterno,
                   COALESCE(p.materno, u.materno) AS materno,
                   u.persona_uuid,
                   p.referencia AS persona_referencia,
                   u.rol, u.es_cuenta_iglesia, u.activo, u.actualizado_en
            FROM usuarios u
            LEFT JOIN personas p ON p.uuid = u.persona_uuid
            WHERE u.uuid = ?1
            "#,
            params![user_uuid],
            map_user_row,
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("User not found.".to_string()))?;
    hydrate_user_roles(&mut user, &roles_map);
    Ok(user)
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
    authenticate_user_with_role(conn, user_uuid, password, None)
}

pub fn authenticate_user_with_role(
    conn: &Connection,
    user_uuid: &str,
    password: Option<&str>,
    requested_role: Option<UserRole>,
) -> AppResult<User> {
    let roles_map = load_user_roles_map(conn)?;
    let row_data: Option<(User, Option<String>)> = conn
        .query_row(
            r#"
            SELECT u.uuid, u.usuario, u.nombre_visible, u.hash_contrasena,
                   COALESCE(p.nombres, u.nombres) AS nombres,
                   COALESCE(p.paterno, u.paterno) AS paterno,
                   COALESCE(p.materno, u.materno) AS materno,
                   u.persona_uuid,
                   p.referencia AS persona_referencia,
                   u.rol, u.es_cuenta_iglesia, u.activo, u.actualizado_en
            FROM usuarios u
            LEFT JOIN personas p ON p.uuid = u.persona_uuid
            WHERE u.uuid = ?1 AND u.activo = 1 AND COALESCE(u.vigencia, 1) = 1
            "#,
            params![user_uuid],
            |row| {
                let hash: Option<String> = row.get("hash_contrasena")?;
                let user = map_user_row(row)?;
                Ok((user, hash))
            },
        )
        .optional()?;

    let (mut user, hash_opt) =
        row_data.ok_or_else(|| AppError::Unauthorized("Invalid user account.".to_string()))?;
    hydrate_user_roles(&mut user, &roles_map);

    match hash_opt {
        None => {
            if !user.is_church_account {
                return Err(AppError::Unauthorized(
                    "This account requires a configured password.".to_string(),
                ));
            }
        }
        Some(stored_hash) if stored_hash.is_empty() => {
            if !user.is_church_account {
                return Err(AppError::Unauthorized(
                    "This account requires a configured password.".to_string(),
                ));
            }
        }
        Some(stored_hash) => {
            let provided = password.unwrap_or_default();
            if provided.is_empty() || !verify_secret(provided, &stored_hash) {
                return Err(AppError::Unauthorized("Incorrect password.".to_string()));
            }
        }
    }

    if let Some(req_role) = requested_role {
        if !user.is_church_account {
            if !user.roles.contains(&req_role) {
                return Err(AppError::Forbidden("ERR_ROLE_NOT_ASSIGNED".to_string()));
            }
            user.role = req_role;
        }
    }

    Ok(user)
}

pub fn switch_active_role(
    conn: &Connection,
    actor: &User,
    requested_role: UserRole,
) -> AppResult<User> {
    if actor.is_church_account {
        return Err(AppError::Forbidden("ERR_CHURCH_SINGLE_ROLE".to_string()));
    }
    let mut fresh = get_user_by_uuid(conn, &actor.uuid)?;
    if !fresh.active {
        return Err(AppError::Unauthorized("Invalid user account.".to_string()));
    }
    if !fresh.roles.contains(&requested_role) {
        return Err(AppError::Forbidden("ERR_ROLE_NOT_ASSIGNED".to_string()));
    }
    fresh.role = requested_role;
    Ok(fresh)
}

pub fn create_user_with_person(
    conn: &Connection,
    actor_uuid: Option<&str>,
    username: &str,
    display_name: &str,
    password: &str,
    role: UserRole,
    person_uuid: Option<&str>,
    new_person: Option<&PersonInput>,
) -> AppResult<User> {
    create_user_with_person_and_roles(
        conn,
        actor_uuid,
        username,
        display_name,
        password,
        role,
        None,
        person_uuid,
        new_person,
    )
}

pub fn create_user_with_person_and_roles(
    conn: &Connection,
    actor_uuid: Option<&str>,
    username: &str,
    display_name: &str,
    password: &str,
    role: UserRole,
    roles: Option<&[UserRole]>,
    person_uuid: Option<&str>,
    new_person: Option<&PersonInput>,
) -> AppResult<User> {
    ensure_user_roles_table(conn)?;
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

    // Friendly duplicate @username check before hitting SQLite UNIQUE constraint
    let duplicate_exists: Option<i64> = conn
        .query_row(
            "SELECT 1 FROM usuarios WHERE LOWER(usuario) = ?1",
            params![clean_username],
            |row| row.get(0),
        )
        .optional()?;
    if duplicate_exists.is_some() {
        return Err(AppError::Validation(format!(
            "ERR_USERNAME_TAKEN:{clean_username}"
        )));
    }

    let resolved_roles = normalize_roles(roles.unwrap_or(&[role]), role);
    let primary_role = resolved_roles[0];

    let person = if let Some(pid) = person_uuid.map(str::trim).filter(|s| !s.is_empty()) {
        let p = get_person_by_uuid(conn, pid)?;
        if !p.vigencia {
            return Err(AppError::Validation(
                "No se puede vincular un usuario a una persona dada de baja.".to_string(),
            ));
        }
        let already_linked: Option<i64> = conn
            .query_row(
                "SELECT 1 FROM usuarios WHERE persona_uuid = ?1 AND es_cuenta_iglesia = 0 AND COALESCE(vigencia, 1) = 1",
                params![p.uuid],
                |r| r.get(0),
            )
            .optional()?;
        if already_linked.is_some() {
            return Err(AppError::Validation(
                "ERR_PERSON_ALREADY_HAS_USER".to_string(),
            ));
        }
        p
    } else if let Some(np) = new_person {
        create_person(conn, actor_uuid, np)?
    } else {
        return Err(AppError::Validation(
            "Cada usuario debe estar vinculado a una persona existente o nueva.".to_string(),
        ));
    };

    let uuid = Uuid::new_v4().to_string();
    let hash = hash_secret(password)?;
    let now = Utc::now().to_rfc3339();

    conn.execute(
        r#"
        INSERT INTO usuarios
            (uuid, usuario, nombre_visible, hash_contrasena, nombres, paterno, materno, persona_uuid, rol, es_cuenta_iglesia, activo, actualizado_en)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, 1, ?10)
        "#,
        params![
            uuid,
            clean_username,
            clean_display,
            hash,
            person.first_name,
            person.last_name,
            person.mother_last_name,
            person.uuid,
            primary_role.to_db_str(),
            now
        ],
    )?;

    replace_user_roles(conn, &uuid, &resolved_roles)?;
    get_user_by_uuid(conn, &uuid)
}

pub fn create_user_internal(
    conn: &Connection,
    username: &str,
    display_name: &str,
    password: &str,
    role: UserRole,
) -> AppResult<User> {
    let parts: Vec<&str> = display_name.split_whitespace().collect();
    let (first, last, mother) = match parts.len() {
        0 => ("Usuario".to_string(), "-".to_string(), None),
        1 => (parts[0].to_string(), "-".to_string(), None),
        2 => (parts[0].to_string(), parts[1].to_string(), None),
        _ => (
            parts[..parts.len() - 2].join(" "),
            parts[parts.len() - 2].to_string(),
            Some(parts[parts.len() - 1].to_string()),
        ),
    };
    let auto_person = PersonInput {
        first_name: first,
        last_name: last,
        mother_last_name: mother,
        reference: PersonReference::Hno,
        notes: None,
        role_ids: vec![],
    };
    create_user_with_person(
        conn,
        None,
        username,
        display_name,
        password,
        role,
        None,
        Some(&auto_person),
    )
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

/// Admin-only: updates a local user's display name, roles, active status, linked person, and optional new password.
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
    person_uuid: Option<&str>,
) -> AppResult<User> {
    update_local_user_with_roles(
        conn,
        actor,
        target_uuid,
        display_name,
        role,
        None,
        active,
        current_password,
        new_password,
        person_uuid,
    )
}

pub fn update_local_user_with_roles(
    conn: &Connection,
    actor: &User,
    target_uuid: &str,
    display_name: &str,
    role: UserRole,
    roles: Option<&[UserRole]>,
    active: bool,
    current_password: Option<&str>,
    new_password: Option<&str>,
    person_uuid: Option<&str>,
) -> AppResult<User> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can edit local users.".to_string(),
        ));
    }
    ensure_user_roles_table(conn)?;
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

    let resolved_roles = normalize_roles(roles.unwrap_or(&[role]), role);
    let primary_role = resolved_roles[0];
    let target_was_admin = target.roles.contains(&UserRole::Administrator)
        || target.role == UserRole::Administrator;
    let will_be_admin = resolved_roles.contains(&UserRole::Administrator);

    // Prevent removing or deactivating the last active Administrator
    if target_was_admin && (!active || !will_be_admin) {
        let other_admins: i64 = conn.query_row(
            r#"
            SELECT COUNT(DISTINCT u.uuid)
            FROM usuarios u
            LEFT JOIN usuario_roles ur ON ur.usuario_uuid = u.uuid
            WHERE u.activo = 1
              AND u.uuid != ?1
              AND (u.rol = 'Administrador' OR ur.rol = 'Administrador')
            "#,
            params![target_uuid],
            |row| row.get(0),
        )?;
        if other_admins == 0 {
            return Err(AppError::Validation(
                "Debe existir al menos un Administrador activo en el sistema.".to_string(),
            ));
        }
    }

    let linked_person = if let Some(pid) = person_uuid.map(str::trim).filter(|s| !s.is_empty()) {
        let p = get_person_by_uuid(conn, pid)?;
        if !p.vigencia {
            return Err(AppError::Validation(
                "No se puede vincular un usuario a una persona dada de baja.".to_string(),
            ));
        }
        let already_linked: Option<i64> = conn
            .query_row(
                "SELECT 1 FROM usuarios WHERE persona_uuid = ?1 AND es_cuenta_iglesia = 0 AND uuid != ?2",
                params![p.uuid, target_uuid],
                |r| r.get(0),
            )
            .optional()?;
        if already_linked.is_some() {
            return Err(AppError::Validation(
                "ERR_PERSON_ALREADY_HAS_USER".to_string(),
            ));
        }
        Some(p)
    } else {
        None
    };

    let now = Utc::now().to_rfc3339();
    if let Some(pw) = new_password.map(str::trim).filter(|s| !s.is_empty()) {
        validate_password_strength(conn, pw)?;
        verify_user_current_password(conn, target_uuid, current_password)?;
        let hash = hash_secret(pw)?;
        conn.execute(
            "UPDATE usuarios SET nombre_visible = ?1, rol = ?2, activo = ?3, hash_contrasena = ?4, actualizado_en = ?5 WHERE uuid = ?6",
            params![
                clean_display,
                primary_role.to_db_str(),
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
                primary_role.to_db_str(),
                active as i64,
                now,
                target_uuid
            ],
        )?;
    }

    replace_user_roles(conn, target_uuid, &resolved_roles)?;

    if let Some(p) = linked_person {
        conn.execute(
            "UPDATE usuarios SET persona_uuid = ?1, nombres = ?2, paterno = ?3, materno = ?4, actualizado_en = ?5 WHERE uuid = ?6",
            params![p.uuid, p.first_name, p.last_name, p.mother_last_name, now, target_uuid],
        )?;
    }

    get_user_by_uuid(conn, target_uuid)
}

pub fn delete_local_user(conn: &Connection, actor: &User, target_uuid: &str) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede eliminar usuarios.".to_string(),
        ));
    }
    ensure_user_roles_table(conn)?;
    let target = get_user_by_uuid(conn, target_uuid)?;
    if target.is_church_account {
        return Err(AppError::Validation(
            "La cuenta común Mi Iglesia no se puede eliminar.".to_string(),
        ));
    }
    if target.uuid == actor.uuid {
        return Err(AppError::Validation(
            "No puedes eliminar tu propio usuario mientras tienes sesión iniciada.".to_string(),
        ));
    }

    let is_target_admin =
        target.role.is_admin() || target.roles.iter().any(|r| r.is_admin());
    if is_target_admin {
        let other_admins: i64 = conn.query_row(
            r#"
            SELECT COUNT(DISTINCT u.uuid)
            FROM usuarios u
            LEFT JOIN usuario_roles ur ON ur.usuario_uuid = u.uuid
            WHERE u.uuid != ?1
              AND u.activo = 1
              AND COALESCE(u.vigencia, 1) = 1
              AND (u.rol = 'Administrador' OR ur.rol = 'Administrador')
            "#,
            params![target_uuid],
            |r| r.get(0),
        )?;
        if other_admins == 0 {
            return Err(AppError::Validation(
                "Debe existir al menos un Administrador activo en el sistema.".to_string(),
            ));
        }
    }

    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE usuarios
        SET activo = 0, vigencia = 0, eliminado_en = ?1, eliminado_por = ?2, actualizado_en = ?1
        WHERE uuid = ?3
        "#,
        params![now, actor.uuid, target_uuid],
    )?;
    Ok(())
}

pub fn restore_local_user(
    conn: &Connection,
    actor: &User,
    target_uuid: &str,
) -> AppResult<User> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Solo un Administrador puede restaurar usuarios.".to_string(),
        ));
    }
    ensure_user_roles_table(conn)?;
    let target = get_user_by_uuid(conn, target_uuid)?;

    if let Some(ref pid) = target.person_uuid {
        let person_vigencia: Option<i64> = conn
            .query_row(
                "SELECT COALESCE(vigencia, 1) FROM personas WHERE uuid = ?1",
                params![pid],
                |r| r.get(0),
            )
            .optional()?;
        if person_vigencia == Some(0) {
            return Err(AppError::Validation("ERR_PERSON_IN_TRASH".to_string()));
        }
        let already_linked: Option<i64> = conn
            .query_row(
                "SELECT 1 FROM usuarios WHERE persona_uuid = ?1 AND uuid != ?2 AND es_cuenta_iglesia = 0 AND COALESCE(vigencia, 1) = 1",
                params![pid, target_uuid],
                |r| r.get(0),
            )
            .optional()?;
        if already_linked.is_some() {
            return Err(AppError::Validation(
                "ERR_PERSON_ALREADY_HAS_USER".to_string(),
            ));
        }
    }

    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE usuarios
        SET activo = 1, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL, actualizado_en = ?1
        WHERE uuid = ?2
        "#,
        params![now, target_uuid],
    )?;
    get_user_by_uuid(conn, target_uuid)
}
