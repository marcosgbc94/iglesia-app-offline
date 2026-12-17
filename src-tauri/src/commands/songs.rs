use crate::domain::{Song, SongFilter, SongInput, SongSlideInput, SongSummary};
use crate::error::AppResult;
use crate::services::songs;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub fn search_songs(state: State<'_, AppState>, filter: SongFilter) -> AppResult<Vec<SongSummary>> {
    state.with_session(|conn, user| songs::search_songs(conn, user, filter))
}

#[tauri::command]
pub fn get_song(state: State<'_, AppState>, song_uuid: String) -> AppResult<Song> {
    state.with_session(|conn, user| songs::get_song_by_uuid(conn, user, &song_uuid))
}

#[tauri::command]
pub fn save_song(state: State<'_, AppState>, input: SongInput) -> AppResult<Song> {
    state.with_editor(|conn, user| songs::upsert_song(conn, user, input))
}

#[tauri::command]
pub fn delete_song(state: State<'_, AppState>, song_uuid: String) -> AppResult<()> {
    state.with_editor(|conn, user| songs::soft_delete_song(conn, user, &song_uuid))
}

#[tauri::command]
pub fn restore_song(state: State<'_, AppState>, song_uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| songs::restore_song(conn, admin, &song_uuid))
}

#[tauri::command]
pub fn toggle_song_favorite(state: State<'_, AppState>, song_uuid: String) -> AppResult<bool> {
    state.with_session(|conn, user| songs::toggle_song_favorite(conn, user, &song_uuid))
}

#[tauri::command]
pub fn record_song_view(state: State<'_, AppState>, song_uuid: String) -> AppResult<()> {
    state.with_session(|conn, _| songs::record_song_view(conn, &song_uuid))
}

#[tauri::command]
pub fn save_slide_timings(
    state: State<'_, AppState>,
    song_uuid: String,
    timings: Vec<(String, f64)>,
) -> AppResult<()> {
    state.with_editor(|conn, user| songs::save_slide_timings(conn, user, &song_uuid, timings))
}

#[tauri::command]
pub fn parse_raw_lyrics(raw_text: String) -> Vec<SongSlideInput> {
    songs::parse_lyrics_to_slides(&raw_text)
}

#[tauri::command]
pub fn import_migration_package(state: State<'_, AppState>, raw_json: String) -> AppResult<usize> {
    state.with_admin(|conn, admin| songs::import_migration_package_json(conn, admin, &raw_json))
}
