use crate::domain::{Song, SongLocalMedia};
use crate::error::{AppError, AppResult};
use crate::media;
use crate::state::AppState;
use chrono::Utc;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputInfo {
    pub name: String,
    /// One of: "hdmi" | "bluetooth" | "headphones" | "usb" | "speaker"
    pub kind: String,
}

fn classify_audio_output(name: &str, transport_hint: Option<&str>) -> String {
    let lower = name.to_lowercase();
    let tr = transport_hint.unwrap_or("").to_lowercase();

    if tr.contains("hdmi")
        || tr.contains("displayport")
        || lower.contains("hdmi")
        || lower.contains("displayport")
        || lower.contains("tv")
        || lower.contains("proyector")
        || lower.contains("projector")
        || lower.contains("monitor")
        || lower.contains("nvidia")
        || lower.contains("amd high definition")
    {
        return "hdmi".to_string();
    }
    if tr.contains("bluetooth")
        || lower.contains("bluetooth")
        || lower.contains("airpods")
        || lower.contains("buds")
        || lower.contains("bose")
        || lower.contains("jbl")
    {
        return "bluetooth".to_string();
    }
    if lower.contains("headphone")
        || lower.contains("audifon")
        || lower.contains("audífon")
        || lower.contains("auricular")
        || lower.contains("headset")
        || lower.contains("earphone")
    {
        return "headphones".to_string();
    }
    if tr.contains("usb")
        || lower.contains("usb")
        || lower.contains("scarlett")
        || lower.contains("behringer")
        || lower.contains("yamaha")
        || lower.contains("focusrite")
        || lower.contains("audio interface")
        || lower.contains("mixer")
        || lower.contains("consola")
        || lower.contains("line out")
        || lower.contains("línea")
    {
        return "usb".to_string();
    }
    "speaker".to_string()
}

fn detect_default_audio_output_blocking() -> AudioOutputInfo {
    #[cfg(target_os = "macos")]
    {
        if let Ok(output) = std::process::Command::new("system_profiler")
            .args(["SPAudioDataType", "-json"])
            .output()
        {
            if output.status.success() {
                if let Ok(root) = serde_json::from_slice::<serde_json::Value>(&output.stdout) {
                    if let Some(sections) = root.get("SPAudioDataType").and_then(|v| v.as_array()) {
                        for section in sections {
                            if let Some(items) = section.get("_items").and_then(|v| v.as_array()) {
                                for dev in items {
                                    let is_default = dev
                                        .get("coreaudio_default_audio_output_device")
                                        .and_then(|v| v.as_str())
                                        .map(|s| s == "spaudio_yes")
                                        .unwrap_or(false);
                                    if is_default {
                                        let name = dev
                                            .get("_name")
                                            .and_then(|v| v.as_str())
                                            .unwrap_or("Salida del sistema")
                                            .trim()
                                            .to_string();
                                        let transport = dev
                                            .get("coreaudio_device_transport")
                                            .and_then(|v| v.as_str());
                                        let kind = classify_audio_output(&name, transport);
                                        return AudioOutputInfo { name, kind };
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let ps_script = r#"
$dev = Get-CimInstance Win32_SoundDevice | Where-Object { $_.Status -eq 'OK' } | Select-Object -First 1 -ExpandProperty Name
if ($dev) { Write-Output $dev }
"#;
        if let Ok(output) = std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", ps_script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            if output.status.success() {
                let name = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !name.is_empty() {
                    let kind = classify_audio_output(&name, None);
                    return AudioOutputInfo { name, kind };
                }
            }
        }
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Ok(output) = std::process::Command::new("pactl")
            .args(["get-default-sink"])
            .output()
        {
            if output.status.success() {
                let name = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !name.is_empty() {
                    let kind = classify_audio_output(&name, None);
                    return AudioOutputInfo { name, kind };
                }
            }
        }
    }

    AudioOutputInfo {
        name: "Salida predeterminada del sistema".to_string(),
        kind: "speaker".to_string(),
    }
}

#[tauri::command]
pub async fn get_default_audio_output() -> AppResult<AudioOutputInfo> {
    tokio::task::spawn_blocking(detect_default_audio_output_blocking)
        .await
        .map_err(|e| AppError::Internal(format!("No se pudo consultar salida de audio: {e}")))
}

#[tauri::command]
pub async fn attach_song_media(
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
pub async fn remove_song_media(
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
pub async fn get_media_library_usage(state: State<'_, AppState>) -> AppResult<(String, u64)> {
    state.with_session(|conn, user| {
        let library_root = state.resolve_media_dir(conn, &user.uuid);
        let bytes = media::calculate_library_disk_usage(&library_root);
        Ok((library_root.to_string_lossy().to_string(), bytes))
    })
}

#[tauri::command]
pub async fn open_media_library_folder(state: State<'_, AppState>) -> AppResult<String> {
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
pub async fn resolve_song_media_path(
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
pub async fn set_song_video_url(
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
