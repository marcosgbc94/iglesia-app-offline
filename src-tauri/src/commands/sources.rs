use crate::error::AppResult;
use crate::models::{SongSource, SongSourceInput};
use crate::services::source_service;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn list_song_sources(
    state: State<'_, AppState>,
    include_inactive: bool,
    deleted_only: bool,
) -> AppResult<Vec<SongSource>> {
    state.with_session(|conn, _| source_service::list_song_sources(conn, include_inactive, deleted_only))
}

#[tauri::command]
pub async fn save_song_source(
    state: State<'_, AppState>,
    input: SongSourceInput,
) -> AppResult<SongSource> {
    state.with_admin(|conn, admin| source_service::save_song_source(conn, admin, input))
}

#[tauri::command]
pub async fn delete_song_source(state: State<'_, AppState>, source_uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| source_service::delete_song_source(conn, admin, &source_uuid))
}

#[tauri::command]
pub async fn restore_song_source(state: State<'_, AppState>, source_uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| source_service::restore_song_source(conn, admin, &source_uuid))
}
