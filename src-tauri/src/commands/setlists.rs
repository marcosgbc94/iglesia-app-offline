use crate::domain::Setlist;
use crate::error::AppResult;
use crate::services::setlist_service::{self, SetlistInput};
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub fn list_setlists(state: State<'_, AppState>) -> AppResult<Vec<Setlist>> {
    state.with_session(|conn, _| setlist_service::list_setlists(conn))
}

#[tauri::command]
pub fn save_setlist(state: State<'_, AppState>, input: SetlistInput) -> AppResult<Setlist> {
    state.with_editor(|conn, user| setlist_service::save_setlist(conn, user, input))
}

#[tauri::command]
pub fn delete_setlist(state: State<'_, AppState>, setlist_uuid: String) -> AppResult<()> {
    state.with_editor(|conn, user| setlist_service::delete_setlist(conn, user, &setlist_uuid))
}

#[tauri::command]
pub fn export_setlist_whatsapp(
    state: State<'_, AppState>,
    setlist_uuid: String,
) -> AppResult<String> {
    state.with_session(|conn, _| {
        let setlist = setlist_service::get_setlist_by_uuid(conn, &setlist_uuid)?;
        Ok(setlist_service::format_setlist_for_whatsapp(&setlist))
    })
}
