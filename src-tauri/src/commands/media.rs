use crate::domain::{Song, SongLocalMedia};
use crate::error::{AppError, AppResult};
use crate::media;
use crate::state::AppState;
use chrono::Utc;
use rusqlite::params;
use std::path::PathBuf;
use tauri::State;

#[tauri::command]
pub fn attach_song_media(
    state: State<'_, AppState>,
    song_uuid: String,
    media_type: String,
    source_path: String,
    sync_to_cloud: bool,
) -> AppResult<SongLocalMedia> {
    state.with_editor(|conn, user| {
        let library_root = state.resolve_media_dir(conn, &user.uuid);
        media::attach_local_media(
            conn,
            &library_root,
            &song_uuid,
            &media_type,
            &PathBuf::from(source_path),
            sync_to_cloud,
        )
    })
}

#[tauri::command]
pub fn remove_song_media(
    state: State<'_, AppState>,
    song_uuid: String,
    media_type: String,
) -> AppResult<()> {
    state.with_editor(|conn, user| {
        let library_root = state.resolve_media_dir(conn, &user.uuid);
        media::remove_local_media(conn, &library_root, &song_uuid, &media_type)
    })
}

#[tauri::command]
pub fn get_media_library_usage(state: State<'_, AppState>) -> AppResult<(String, u64)> {
    state.with_session(|conn, user| {
        let library_root = state.resolve_media_dir(conn, &user.uuid);
        let bytes = media::calculate_library_disk_usage(&library_root);
        Ok((library_root.to_string_lossy().to_string(), bytes))
    })
}

#[tauri::command]
pub fn open_media_library_folder(state: State<'_, AppState>) -> AppResult<String> {
    let library_root = state.with_session(|conn, user| Ok(state.resolve_media_dir(conn, &user.uuid)))?;

    std::fs::create_dir_all(library_root.join("audio"))?;
    std::fs::create_dir_all(library_root.join("video"))?;

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&library_root)
            .spawn()
            .map_err(|e| AppError::Internal(format!("No se pudo abrir Finder: {e}")))?;
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&library_root)
            .spawn()
            .map_err(|e| AppError::Internal(format!("No se pudo abrir el Explorador: {e}")))?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&library_root)
            .spawn()
            .map_err(|e| {
                AppError::Internal(format!("No se pudo abrir el gestor de archivos: {e}"))
            })?;
    }

    Ok(library_root.to_string_lossy().to_string())
}

#[tauri::command]
pub fn resolve_song_media_path(
    state: State<'_, AppState>,
    relative_path: String,
) -> AppResult<String> {
    state.with_session(|conn, user| {
        let library_root = state.resolve_media_dir(conn, &user.uuid);
        let full = media::resolve_safe_library_path(&library_root, &relative_path)?;
        Ok(full.to_string_lossy().to_string())
    })
}

#[tauri::command]
pub fn set_song_video_url(
    state: State<'_, AppState>,
    song_uuid: String,
    video_url: Option<String>,
) -> AppResult<Song> {
    state.with_editor(|conn, user| {
        let clean = video_url
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE canciones SET video_url = ?1, modificado_por = ?2, fecha_modificacion = ?3, actualizado_en = ?3, estado_sincronizacion = 'pending' WHERE uuid = ?4",
            params![clean, &user.uuid, &now, &song_uuid],
        )?;
        crate::services::songs::get_song_by_uuid(conn, user, &song_uuid)
    })
}
