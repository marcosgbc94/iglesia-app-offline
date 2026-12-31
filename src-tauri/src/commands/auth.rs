use crate::domain::{
    ChurchConfig, ChurchRole, Person, PersonInput, SetupInitialResult, SetupStatus, User, UserRole,
};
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
    role: Option<UserRole>,
) -> AppResult<User> {
    let user = state.with_db(|conn| {
        auth::authenticate_user_with_role(conn, &user_uuid, password.as_deref(), role)
    })?;
    let mut active = state
        .active_user
        .lock()
        .map_err(|_| AppError::Internal("Session lock poisoned".into()))?;
    *active = Some(user.clone());
    Ok(user)
}

#[tauri::command]
pub async fn switch_active_role(state: State<'_, AppState>, role: UserRole) -> AppResult<User> {
    let updated = state.with_session(|conn, actor| auth::switch_active_role(conn, actor, role))?;
    let mut active = state
        .active_user
        .lock()
        .map_err(|_| AppError::Internal("Session lock poisoned".into()))?;
    *active = Some(updated.clone());
    Ok(updated)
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
    person_uuid: Option<String>,
    new_person: Option<PersonInput>,
    roles: Option<Vec<UserRole>>,
) -> AppResult<User> {
    state.with_admin(|conn, admin| {
        auth::create_user_with_person_and_roles(
            conn,
            Some(&admin.uuid),
            &username,
            &display_name,
            &password,
            role,
            roles.as_deref(),
            person_uuid.as_deref(),
            new_person.as_ref(),
        )
    })
}

#[tauri::command]
pub async fn list_church_roles(state: State<'_, AppState>) -> AppResult<Vec<ChurchRole>> {
    state.with_db(auth::list_church_roles)
}

#[tauri::command]
pub async fn list_people(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> AppResult<Vec<Person>> {
    if include_deleted.unwrap_or(false) {
        state.with_admin(|conn, _| auth::list_people(conn, true))
    } else {
        state.with_session(|conn, _| auth::list_people(conn, false))
    }
}

#[tauri::command]
pub async fn create_person(
    state: State<'_, AppState>,
    input: PersonInput,
) -> AppResult<Person> {
    state.with_admin(|conn, admin| auth::create_person(conn, Some(&admin.uuid), &input))
}

#[tauri::command]
pub async fn update_person(
    state: State<'_, AppState>,
    person_uuid: String,
    input: PersonInput,
    active: bool,
) -> AppResult<Person> {
    state.with_admin(|conn, admin| auth::update_person(conn, admin, &person_uuid, &input, active))
}

#[tauri::command]
pub async fn delete_person(state: State<'_, AppState>, person_uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| auth::delete_person(conn, admin, &person_uuid))
}

#[tauri::command]
pub async fn restore_person(state: State<'_, AppState>, person_uuid: String) -> AppResult<Person> {
    state.with_admin(|conn, admin| auth::restore_person(conn, admin, &person_uuid))
}

#[tauri::command]
pub async fn list_all_users(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> AppResult<Vec<User>> {
    let trash = include_deleted.unwrap_or(false);
    state.with_admin(|conn, _| auth::list_all_users(conn, trash))
}

#[tauri::command]
pub async fn delete_local_user(state: State<'_, AppState>, user_uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| auth::delete_local_user(conn, admin, &user_uuid))
}

#[tauri::command]
pub async fn restore_local_user(
    state: State<'_, AppState>,
    user_uuid: String,
) -> AppResult<User> {
    state.with_admin(|conn, admin| auth::restore_local_user(conn, admin, &user_uuid))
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
    person_uuid: Option<String>,
    roles: Option<Vec<UserRole>>,
) -> AppResult<User> {
    let updated = state.with_admin(|conn, admin| {
        auth::update_local_user_with_roles(
            conn,
            admin,
            &user_uuid,
            &display_name,
            role,
            roles.as_deref(),
            active_flag,
            current_password.as_deref(),
            new_password.as_deref(),
            person_uuid.as_deref(),
        )
    })?;
    if let Ok(mut active) = state.active_user.lock() {
        if let Some(curr) = active.as_ref() {
            if curr.uuid == updated.uuid {
                let mut next = updated.clone();
                if next.roles.contains(&curr.role) {
                    next.role = curr.role;
                }
                *active = Some(next);
            }
        }
    }
    Ok(updated)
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
    denomination: Option<String>,
    denomination_other: Option<String>,
) -> AppResult<ChurchConfig> {
    state.with_admin(|conn, admin| {
        auth::update_church_config(
            conn,
            admin,
            &name,
            address.as_deref(),
            pastor.as_deref(),
            ccli_number.as_deref(),
            denomination.as_deref(),
            denomination_other.as_deref(),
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
