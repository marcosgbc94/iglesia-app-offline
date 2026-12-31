use crate::domain::{
    ChurchConfig, PersonInput, PersonReference, ProjectorPreferences, SetupInitialResult,
    SetupStatus, User, UserRole,
};
use crate::error::{AppError, AppResult};
use crate::services::auth::people::create_person;
use crate::services::auth::security::{
    generate_recovery_code, hash_secret, validate_max_len, validate_password_strength,
    MAX_CHURCH_ADDRESS_CHARS, MAX_CHURCH_CCLI_CHARS, MAX_CHURCH_NAME_CHARS,
    MAX_CHURCH_PASTOR_CHARS, MAX_DISPLAY_NAME_CHARS, MAX_USERNAME_CHARS,
};
use crate::services::auth::users::{
    create_user_internal, create_user_with_person, get_user_by_uuid, list_active_users,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdditionalUserInput {
    pub username: String,
    pub display_name: String,
    pub password: String,
    pub role: UserRole,
    #[serde(default)]
    pub link_to_admin_person: bool,
    #[serde(default)]
    pub person: Option<PersonInput>,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InitialSetupInput {
    pub church_name: String,
    pub address: Option<String>,
    pub pastor: Option<String>,
    pub ccli_number: Option<String>,
    pub admin_username: String,
    pub admin_display_name: String,
    pub admin_password: String,
    #[serde(default)]
    pub admin_person: Option<PersonInput>,
    pub additional_users: Vec<AdditionalUserInput>,
}

pub fn get_church_config(conn: &Connection) -> AppResult<Option<ChurchConfig>> {
    let config = conn
        .query_row(
            "SELECT uuid, nombre, direccion, pastor, ccli_numero, denominacion, denominacion_otra, actualizado_en FROM configuracion_iglesia LIMIT 1",
            [],
            |row| {
                Ok(ChurchConfig {
                    uuid: row.get(0)?,
                    name: row.get(1)?,
                    address: row.get(2)?,
                    pastor: row.get(3)?,
                    ccli_number: row.get(4)?,
                    denomination: row.get(5)?,
                    denomination_other: row.get(6)?,
                    updated_at: row.get(7)?,
                })
            },
        )
        .optional()?;
    Ok(config)
}

pub fn get_setup_status(conn: &Connection) -> AppResult<SetupStatus> {
    let church = get_church_config(conn)?;
    let admin_count: i64 = conn.query_row(
        "SELECT COUNT(1) FROM usuarios WHERE rol = 'Administrador' AND activo = 1",
        [],
        |row| row.get(0),
    )?;
    let users = list_active_users(conn)?;

    // Resolve UI theme chosen by the common "Mi Iglesia" account, falling back to church default
    let church_account_theme: Option<String> = conn
        .query_row(
            r#"
            SELECT p.tema_interfaz
            FROM preferencias_proyector p
            INNER JOIN usuarios u ON u.uuid = p.usuario_uuid
            WHERE u.es_cuenta_iglesia = 1
            LIMIT 1
            "#,
            [],
            |row| row.get(0),
        )
        .optional()?;
    let church_default_theme: Option<String> = conn
        .query_row(
            "SELECT tema_interfaz FROM preferencias_proyector WHERE es_predeterminado_iglesia = 1 LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    let default_ui_theme = church_account_theme
        .or(church_default_theme)
        .unwrap_or_else(|| "system".to_string());

    Ok(SetupStatus {
        initialized: church.is_some() && admin_count > 0,
        church,
        users,
        cloud_sync_enabled: cfg!(feature = "cloud-sync"),
        default_ui_theme,
    })
}

/// First-run wizard: registers the single local church, automatically creates the
/// mandatory common Viewer account "Mi Iglesia" (no password by default), creates
/// the first Administrator (mandatory Argon2id password + unique recovery code),
/// and optionally creates additional local profiles.
pub fn run_initial_setup(
    conn: &Connection,
    input: InitialSetupInput,
) -> AppResult<SetupInitialResult> {
    if get_church_config(conn)?.is_some() {
        return Err(AppError::Validation(
            "The church has already been initialized.".to_string(),
        ));
    }
    let clean_church_name = input.church_name.trim();
    if clean_church_name.is_empty() {
        return Err(AppError::Validation("Church name is required.".to_string()));
    }
    validate_max_len("El nombre de la iglesia", clean_church_name, MAX_CHURCH_NAME_CHARS)?;
    if let Some(addr) = input.address.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        validate_max_len("La dirección", addr, MAX_CHURCH_ADDRESS_CHARS)?;
    }
    if let Some(pastor) = input.pastor.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        validate_max_len("El nombre del pastor", pastor, MAX_CHURCH_PASTOR_CHARS)?;
    }
    if let Some(ccli) = input.ccli_number.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        validate_max_len("El número CCLI", ccli, MAX_CHURCH_CCLI_CHARS)?;
    }
    let clean_admin_username = input.admin_username.trim();
    if clean_admin_username.is_empty() {
        return Err(AppError::Validation(
            "Administrator username is required.".to_string(),
        ));
    }
    validate_max_len("El usuario administrador", clean_admin_username, MAX_USERNAME_CHARS)?;
    validate_max_len(
        "El nombre visible del administrador",
        input.admin_display_name.trim(),
        MAX_DISPLAY_NAME_CHARS,
    )?;
    validate_password_strength(conn, &input.admin_password)?;

    let now = Utc::now().to_rfc3339();
    let church_uuid = Uuid::new_v4().to_string();
    let recovery_code = generate_recovery_code();
    let recovery_hash = hash_secret(&recovery_code)?;

    conn.execute(
        r#"
        INSERT INTO configuracion_iglesia
            (uuid, nombre, direccion, pastor, ccli_numero, hash_codigo_recuperacion, actualizado_en)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
        "#,
        params![
            church_uuid,
            input.church_name.trim(),
            input.address.as_deref().map(str::trim).filter(|s| !s.is_empty()),
            input.pastor.as_deref().map(str::trim).filter(|s| !s.is_empty()),
            input.ccli_number.as_deref().map(str::trim).filter(|s| !s.is_empty()),
            recovery_hash,
            now
        ],
    )?;

    // Create mandatory common account "Mi Iglesia" (Viewer, no password by default)
    let church_account_uuid = Uuid::new_v4().to_string();
    conn.execute(
        r#"
        INSERT INTO usuarios
            (uuid, usuario, nombre_visible, hash_contrasena, rol, es_cuenta_iglesia, activo, actualizado_en)
        VALUES (?1, 'mi_iglesia', 'Mi Iglesia', NULL, 'Visualizador', 1, 1, ?2)
        "#,
        params![church_account_uuid, now],
    )?;

    // Create first Administrator's person record + user (password mandatory)
    let admin_uuid = Uuid::new_v4().to_string();
    let admin_person_input = input.admin_person.clone().unwrap_or_else(|| {
        let parts: Vec<&str> = input.admin_display_name.split_whitespace().collect();
        let (first, last, mother) = match parts.len() {
            0 => ("Administrador".to_string(), "-".to_string(), None),
            1 => (parts[0].to_string(), "-".to_string(), None),
            2 => (parts[0].to_string(), parts[1].to_string(), None),
            _ => (
                parts[..parts.len() - 2].join(" "),
                parts[parts.len() - 2].to_string(),
                Some(parts[parts.len() - 1].to_string()),
            ),
        };
        PersonInput {
            first_name: first,
            last_name: last,
            mother_last_name: mother,
            reference: PersonReference::Hno,
            notes: None,
            role_ids: vec![],
        }
    });
    let admin_person = create_person(conn, Some(&admin_uuid), &admin_person_input)?;

    let admin_hash = hash_secret(&input.admin_password)?;
    conn.execute(
        r#"
        INSERT INTO usuarios
            (uuid, usuario, nombre_visible, hash_contrasena, nombres, paterno, materno, persona_uuid, rol, es_cuenta_iglesia, activo, actualizado_en)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'Administrador', 0, 1, ?9)
        "#,
        params![
            admin_uuid,
            input.admin_username.trim().to_lowercase(),
            input.admin_display_name.trim(),
            admin_hash,
            admin_person.first_name,
            admin_person.last_name,
            admin_person.mother_last_name,
            admin_person.uuid,
            now
        ],
    )?;

    // Create church default projector preferences
    let defaults = ProjectorPreferences::default_for(&church_uuid, true);
    conn.execute(
        r#"
        INSERT INTO preferencias_proyector (
            usuario_uuid, es_predeterminado_iglesia, tema_interfaz, color_fondo, color_texto,
            color_acento, fuente, tamano_base_cancion, tamano_base_biblia, negrita,
            sombra_activa, sombra_color, borde_activo, borde_color, borde_grosor,
            autoavance_segundos, bucle, mostrar_contador, mostrar_creditos,
            modo_desborde_himnario, modo_desborde_biblia, ajuste_linea_himnario,
            fondo_tipo, fondo_overlay_color, fondo_overlay_opacidad, fondo_desenfoque,
            salvapantallas_tipo, autobloqueo_minutos, actualizado_en
        ) VALUES (
            ?1, 1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14,
            ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28
        )
        "#,
        params![
            defaults.user_uuid,
            defaults.ui_theme,
            defaults.background_color,
            defaults.text_color,
            defaults.accent_color,
            defaults.font_family,
            defaults.song_base_font_size,
            defaults.bible_base_font_size,
            defaults.bold as i64,
            defaults.shadow_enabled as i64,
            defaults.shadow_color,
            defaults.stroke_enabled as i64,
            defaults.stroke_color,
            defaults.stroke_width,
            defaults.autoplay_seconds,
            defaults.loop_enabled as i64,
            defaults.show_slide_counter as i64,
            defaults.show_credits as i64,
            defaults.hymnal_overflow_mode,
            defaults.bible_overflow_mode,
            defaults.hymnal_word_wrap as i64,
            defaults.background_type,
            defaults.background_overlay_color,
            defaults.background_overlay_opacity,
            defaults.background_blur,
            defaults.screensaver_type,
            defaults.auto_lock_minutes,
            now
        ],
    )?;

    // Optional additional profiles
    for extra in input.additional_users {
        if extra.link_to_admin_person {
            create_user_with_person(
                conn,
                Some(&admin_uuid),
                &extra.username,
                &extra.display_name,
                &extra.password,
                extra.role,
                Some(&admin_person.uuid),
                None,
            )?;
        } else if let Some(ref person_input) = extra.person {
            create_user_with_person(
                conn,
                Some(&admin_uuid),
                &extra.username,
                &extra.display_name,
                &extra.password,
                extra.role,
                None,
                Some(person_input),
            )?;
        } else {
            create_user_internal(
                conn,
                &extra.username,
                &extra.display_name,
                &extra.password,
                extra.role,
            )?;
        }
    }

    let church = get_church_config(conn)?
        .ok_or_else(|| AppError::Internal("Church missing after insert".into()))?;
    let church_account = get_user_by_uuid(conn, &church_account_uuid)?;
    let admin_user = get_user_by_uuid(conn, &admin_uuid)?;

    Ok(SetupInitialResult {
        church,
        church_account,
        admin_user,
        recovery_code,
    })
}

pub fn update_church_config(
    conn: &Connection,
    actor: &User,
    name: &str,
    address: Option<&str>,
    pastor: Option<&str>,
    ccli_number: Option<&str>,
    denomination: Option<&str>,
    denomination_other: Option<&str>,
) -> AppResult<ChurchConfig> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can update church settings.".to_string(),
        ));
    }
    let clean_name = name.trim();
    if clean_name.is_empty() {
        return Err(AppError::Validation(
            "Church name cannot be empty.".to_string(),
        ));
    }
    validate_max_len("El nombre de la iglesia", clean_name, MAX_CHURCH_NAME_CHARS)?;
    if let Some(addr) = address.map(str::trim).filter(|s| !s.is_empty()) {
        validate_max_len("La dirección", addr, MAX_CHURCH_ADDRESS_CHARS)?;
    }
    if let Some(p) = pastor.map(str::trim).filter(|s| !s.is_empty()) {
        validate_max_len("El nombre del pastor", p, MAX_CHURCH_PASTOR_CHARS)?;
    }
    if let Some(ccli) = ccli_number.map(str::trim).filter(|s| !s.is_empty()) {
        validate_max_len("El número CCLI", ccli, MAX_CHURCH_CCLI_CHARS)?;
    }
    let clean_denom = denomination
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);
    let clean_denom_other = if clean_denom.as_deref() == Some("otra") {
        let other = denomination_other
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string);
        if let Some(ref o) = other {
            validate_max_len("La denominación", o, 100)?;
        }
        other
    } else {
        None
    };
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE configuracion_iglesia SET nombre = ?1, direccion = ?2, pastor = ?3, ccli_numero = ?4, denominacion = ?5, denominacion_otra = ?6, actualizado_en = ?7",
        params![
            clean_name,
            address.map(str::trim).filter(|s| !s.is_empty()),
            pastor.map(str::trim).filter(|s| !s.is_empty()),
            ccli_number.map(str::trim).filter(|s| !s.is_empty()),
            clean_denom,
            clean_denom_other,
            now
        ],
    )?;
    get_church_config(conn)?
        .ok_or_else(|| AppError::NotFound("Church configuration not found.".into()))
}
