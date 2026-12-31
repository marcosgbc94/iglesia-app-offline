use crate::domain::Setlist;
use crate::error::AppResult;
use crate::services::setlist_service::{self, SetlistInput};
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn list_setlists(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> AppResult<Vec<Setlist>> {
    let trash = include_deleted.unwrap_or(false);
    state.with_session(|conn, _| setlist_service::list_setlists(conn, trash))
}

#[tauri::command]
pub async fn save_setlist(state: State<'_, AppState>, input: SetlistInput) -> AppResult<Setlist> {
    state.with_editor(|conn, user| setlist_service::save_setlist(conn, user, input))
}

#[tauri::command]
pub async fn duplicate_setlist(
    state: State<'_, AppState>,
    setlist_uuid: String,
    new_name: Option<String>,
    new_date: Option<String>,
) -> AppResult<Setlist> {
    state.with_editor(|conn, user| {
        setlist_service::duplicate_setlist(conn, user, &setlist_uuid, new_name, new_date)
    })
}

#[tauri::command]
pub async fn delete_setlist(state: State<'_, AppState>, setlist_uuid: String) -> AppResult<()> {
    state.with_editor(|conn, user| setlist_service::delete_setlist(conn, user, &setlist_uuid))
}

#[tauri::command]
pub async fn restore_setlist(
    state: State<'_, AppState>,
    setlist_uuid: String,
) -> AppResult<Setlist> {
    state.with_editor(|conn, user| setlist_service::restore_setlist(conn, user, &setlist_uuid))
}

#[tauri::command]
pub async fn export_setlist_whatsapp(
    state: State<'_, AppState>,
    setlist_uuid: String,
) -> AppResult<String> {
    state.with_session(|conn, _| {
        let setlist = setlist_service::get_setlist_by_uuid(conn, &setlist_uuid)?;
        Ok(setlist_service::format_setlist_for_whatsapp(&setlist))
    })
}

#[tauri::command]
pub async fn export_setlist_pdf(
    state: State<'_, AppState>,
    setlist_uuid: String,
    output_path: String,
) -> AppResult<()> {
    state.with_session(|conn, _| {
        setlist_service::export_setlist_pdf(conn, &setlist_uuid, std::path::Path::new(&output_path))
    })
}

#[tauri::command]
pub async fn print_current_window(window: tauri::WebviewWindow) -> AppResult<()> {
    window
        .print()
        .map_err(|e| crate::error::AppError::Internal(format!("No se pudo abrir el diálogo de impresión: {e}")))
}
