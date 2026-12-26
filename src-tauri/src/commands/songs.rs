use crate::domain::{Song, SongFilter, SongInput, SongSlideInput, SongSummary};
use crate::error::AppResult;
use crate::services::songs;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn search_songs(state: State<'_, AppState>, filter: SongFilter) -> AppResult<Vec<SongSummary>> {
    state.with_session(|conn, user| songs::search_songs(conn, user, filter))
}

#[tauri::command]
pub async fn get_song(state: State<'_, AppState>, song_uuid: String) -> AppResult<Song> {
    state.with_session(|conn, user| songs::get_song_by_uuid(conn, user, &song_uuid))
}

#[tauri::command]
pub async fn save_song(state: State<'_, AppState>, input: SongInput) -> AppResult<Song> {
    state.with_editor(|conn, user| songs::upsert_song(conn, user, input))
}

#[tauri::command]
pub async fn delete_song(state: State<'_, AppState>, song_uuid: String) -> AppResult<()> {
    state.with_editor(|conn, user| songs::soft_delete_song(conn, user, &song_uuid))
}

#[tauri::command]
pub async fn restore_song(state: State<'_, AppState>, song_uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| songs::restore_song(conn, admin, &song_uuid))
}

#[tauri::command]
pub async fn list_song_versions(
    state: State<'_, AppState>,
    song_uuid: String,
) -> AppResult<Vec<songs::SongVersionSummary>> {
    state.with_session(|conn, _| songs::list_song_versions(conn, &song_uuid))
}

#[tauri::command]
pub async fn get_song_version_snapshot(
    state: State<'_, AppState>,
    song_uuid: String,
    version_uuid: String,
) -> AppResult<Song> {
    state.with_session(|conn, _| songs::get_song_version_snapshot(conn, &song_uuid, &version_uuid))
}

#[tauri::command]
pub async fn restore_song_version(
    state: State<'_, AppState>,
    song_uuid: String,
    version_uuid: String,
) -> AppResult<Song> {
    state.with_editor(|conn, user| {
        songs::restore_song_version(conn, user, &song_uuid, &version_uuid)
    })
}

#[tauri::command]
pub async fn hard_delete_song_for_license(
    state: State<'_, AppState>,
    song_uuid: String,
    admin_password: String,
    reason: String,
) -> AppResult<()> {
    state.with_admin(|conn, admin| {
        let media_dir = state.resolve_media_dir(conn, &admin.uuid);
        let logs_dir = state.resolve_logs_dir(conn);
        songs::hard_delete_song_for_license(
            conn,
            admin,
            &song_uuid,
            &admin_password,
            &reason,
            &media_dir,
            &logs_dir,
        )
    })
}

#[tauri::command]
pub async fn list_audit_events(
    state: State<'_, AppState>,
    entity: Option<String>,
    user_uuid: Option<String>,
    limit: Option<i64>,
) -> AppResult<Vec<crate::services::audit_service::AuditLogEntry>> {
    state.with_admin(|conn, _| {
        crate::services::audit_service::list_audit_events(
            conn,
            entity.as_deref(),
            user_uuid.as_deref(),
            limit.unwrap_or(100),
        )
    })
}

#[tauri::command]
pub async fn toggle_song_favorite(state: State<'_, AppState>, song_uuid: String) -> AppResult<bool> {
    state.with_session(|conn, user| songs::toggle_song_favorite(conn, user, &song_uuid))
}

#[tauri::command]
pub async fn record_song_view(state: State<'_, AppState>, song_uuid: String) -> AppResult<()> {
    state.with_session(|conn, _| songs::record_song_view(conn, &song_uuid))
}

#[tauri::command]
pub async fn save_slide_timings(
    state: State<'_, AppState>,
    song_uuid: String,
    timings: Vec<(String, f64)>,
) -> AppResult<()> {
    state.with_editor(|conn, user| songs::save_slide_timings(conn, user, &song_uuid, timings))
}

#[tauri::command]
pub async fn parse_raw_lyrics(raw_text: String) -> Vec<SongSlideInput> {
    songs::parse_lyrics_to_slides(&raw_text)
}

#[tauri::command]
pub async fn export_songs_pdf(
    state: State<'_, AppState>,
    song_uuids: Vec<String>,
    output_path: String,
) -> AppResult<()> {
    state.with_session(|conn, user| {
        crate::services::setlist_service::export_songs_pdf(
            conn,
            user,
            &song_uuids,
            std::path::Path::new(&output_path),
        )
    })
}

#[tauri::command]
pub async fn import_migration_package(state: State<'_, AppState>, raw_json: String) -> AppResult<usize> {
    state.with_admin(|conn, admin| songs::import_migration_package_json(conn, admin, &raw_json))
}
