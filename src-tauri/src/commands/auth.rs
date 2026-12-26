use crate::domain::{ChurchConfig, SetupInitialResult, SetupStatus, User, UserRole};
use crate::error::{AppError, AppResult};
use crate::services::auth::{self, InitialSetupInput};
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn get_setup_status(state: State<'_, AppState>) -> AppResult<SetupStatus> {
    state.with_db(auth::get_setup_status)
}

#[tauri::command]
pub async fn run_initial_setup(
    state: State<'_, AppState>,
    input: InitialSetupInput,
) -> AppResult<SetupInitialResult> {
    state.with_db(|conn| auth::run_initial_setup(conn, input))
}

#[tauri::command]
pub async fn login_user(
    state: State<'_, AppState>,
    user_uuid: String,
    password: Option<String>,
) -> AppResult<User> {
    let user = state.with_db(|conn| auth::authenticate_user(conn, &user_uuid, password.as_deref()))?;
    let mut active = state
        .active_user
        .lock()
        .map_err(|_| AppError::Internal("Session lock poisoned".into()))?;
    *active = Some(user.clone());
    Ok(user)
}

#[tauri::command]
pub async fn logout_user(state: State<'_, AppState>) -> AppResult<()> {
    let mut active = state
        .active_user
        .lock()
        .map_err(|_| AppError::Internal("Session lock poisoned".into()))?;
    *active = None;
    Ok(())
}

#[tauri::command]
pub async fn get_active_user(state: State<'_, AppState>) -> AppResult<Option<User>> {
    let active = state
        .active_user
        .lock()
        .map_err(|_| AppError::Internal("Session lock poisoned".into()))?;
    Ok(active.clone())
}

#[tauri::command]
pub async fn create_local_user(
    state: State<'_, AppState>,
    username: String,
    display_name: String,
    password: String,
    role: UserRole,
) -> AppResult<User> {
    state.with_admin(|conn, _| {
        auth::create_user_internal(conn, &username, &display_name, &password, role)
    })
}

#[tauri::command]
pub async fn list_all_users(state: State<'_, AppState>) -> AppResult<Vec<User>> {
    state.with_admin(|conn, _| auth::list_all_users(conn))
}

#[tauri::command]
pub async fn update_local_user(
    state: State<'_, AppState>,
    user_uuid: String,
    display_name: String,
    role: UserRole,
    active_flag: bool,
    current_password: Option<String>,
    new_password: Option<String>,
) -> AppResult<User> {
    state.with_admin(|conn, admin| {
        auth::update_local_user(
            conn,
            admin,
            &user_uuid,
            &display_name,
            role,
            active_flag,
            current_password.as_deref(),
            new_password.as_deref(),
        )
    })
}

#[tauri::command]
pub async fn set_church_account_password(
    state: State<'_, AppState>,
    admin_password: String,
    new_password: Option<String>,
) -> AppResult<User> {
    state.with_admin(|conn, admin| {
        auth::set_church_account_password(conn, admin, &admin_password, new_password.as_deref())
    })
}

#[tauri::command]
pub async fn reset_admin_password(
    state: State<'_, AppState>,
    admin_username: String,
    recovery_code: String,
    new_password: String,
) -> AppResult<User> {
    state.with_db(|conn| {
        auth::reset_admin_password_with_recovery_code(
            conn,
            &admin_username,
            &recovery_code,
            &new_password,
        )
    })
}

#[tauri::command]
pub async fn regenerate_recovery_code(
    state: State<'_, AppState>,
    admin_password: String,
) -> AppResult<String> {
    state.with_admin(|conn, admin| {
        let new_code = auth::regenerate_recovery_code(conn, admin, &admin_password)?;
        let logs_dir = state.resolve_logs_dir(conn);
        let _ = crate::services::log_service::append_log(
            &logs_dir,
            "WARN",
            "security",
            &format!(
                "Admin '{}' regeneró la clave secreta de recuperación de la iglesia.",
                admin.username
            ),
        );
        Ok(new_code)
    })
}

#[tauri::command]
pub async fn update_church_config(
    state: State<'_, AppState>,
    name: String,
    address: Option<String>,
    pastor: Option<String>,
    ccli_number: Option<String>,
) -> AppResult<ChurchConfig> {
    state.with_admin(|conn, admin| {
        auth::update_church_config(
            conn,
            admin,
            &name,
            address.as_deref(),
            pastor.as_deref(),
            ccli_number.as_deref(),
        )
    })
}

#[tauri::command]
pub async fn update_my_account(
    state: State<'_, AppState>,
    display_name: String,
    current_password: Option<String>,
    new_password: Option<String>,
) -> AppResult<User> {
    let mut active = state
        .active_user
        .lock()
        .map_err(|_| AppError::Internal("Session lock poisoned".into()))?;
    let actor = auth::require_session(&active)?;
    let updated = state.with_db(|conn| {
        auth::update_own_account(
            conn,
            &actor,
            &display_name,
            current_password.as_deref(),
            new_password.as_deref(),
        )
    })?;
    *active = Some(updated.clone());
    Ok(updated)
}
