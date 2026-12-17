use crate::error::{AppError, AppResult};
use crate::models::SongLocalMedia;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::fs;
use std::path::{Component, Path, PathBuf};

const ALLOWED_AUDIO_EXTS: &[&str] = &["mp3", "aac", "m4a", "wav", "ogg", "flac"];
const ALLOWED_VIDEO_EXTS: &[&str] = &["mp4", "webm", "mov", "mkv"];
const MAX_AUDIO_BYTES: u64 = 100 * 1024 * 1024; // 100 MB local safety cap
const MAX_VIDEO_BYTES: u64 = 1024 * 1024 * 1024; // 1 GB local safety cap

/// Validates and canonicalizes a relative path inside `library_root`, preventing
/// any path traversal (`..`, absolute paths, symlink escapes).
pub fn resolve_safe_library_path(library_root: &Path, relative_path: &str) -> AppResult<PathBuf> {
    let rel = Path::new(relative_path);
    if rel.is_absolute() {
        return Err(AppError::Security(
            "Absolute paths are not allowed inside the local media library.".to_string(),
        ));
    }
    for component in rel.components() {
        match component {
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(AppError::Security(
                    "Path traversal attempt detected in local media library.".to_string(),
                ));
            }
            _ => {}
        }
    }

    fs::create_dir_all(library_root)?;
    let canonical_root = fs::canonicalize(library_root)?;
    let candidate = canonical_root.join(rel);

    if let Some(parent) = candidate.parent() {
        fs::create_dir_all(parent)?;
        let canonical_parent = fs::canonicalize(parent)?;
        if !canonical_parent.starts_with(&canonical_root) {
            return Err(AppError::Security(
                "Resolved media path escapes the configured library directory.".to_string(),
            ));
        }
    }

    Ok(candidate)
}

/// Copies an external audio or video file into `<library_root>/<audio|video>/<song_uuid>.<ext>`
/// and records the link in `cancion_medios_locales`.
/// Videos ALWAYS have `sincronizar_nube = 0` (never synced to cloud).
pub fn attach_local_media(
    conn: &Connection,
    library_root: &Path,
    song_uuid: &str,
    media_type: &str,
    source_path: &Path,
    sync_to_cloud: bool,
) -> AppResult<SongLocalMedia> {
    if media_type != "audio" && media_type != "video" {
        return Err(AppError::Validation(
            "media_type must be 'audio' or 'video'.".to_string(),
        ));
    }
    if !source_path.exists() || !source_path.is_file() {
        return Err(AppError::NotFound("Source media file not found.".to_string()));
    }

    let ext = source_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .ok_or_else(|| AppError::Validation("Media file must have a valid extension.".to_string()))?;

    let (allowed, max_size) = if media_type == "audio" {
        (ALLOWED_AUDIO_EXTS, MAX_AUDIO_BYTES)
    } else {
        (ALLOWED_VIDEO_EXTS, MAX_VIDEO_BYTES)
    };

    if !allowed.contains(&ext.as_str()) {
        return Err(AppError::Validation(format!(
            "Unsupported {media_type} extension '.{ext}'. Recommended: MP3/AAC for audio, MP4 H.264 for video."
        )));
    }

    let metadata = fs::metadata(source_path)?;
    if metadata.len() > max_size {
        return Err(AppError::Validation(format!(
            "File exceeds maximum allowed local size ({} bytes).",
            max_size
        )));
    }

    // Validate song_uuid is safe (no path separators)
    if song_uuid.contains('/') || song_uuid.contains('\\') || song_uuid.contains("..") {
        return Err(AppError::Security("Invalid song UUID.".to_string()));
    }

    let relative_path = format!("{media_type}/{song_uuid}.{ext}");
    let target_path = resolve_safe_library_path(library_root, &relative_path)?;
    fs::copy(source_path, &target_path)?;

    let original_filename = source_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("media")
        .to_string();

    // Videos are NEVER synced to cloud
    let effective_sync = if media_type == "video" { false } else { sync_to_cloud };
    let now = Utc::now().to_rfc3339();
    let size_bytes = metadata.len() as i64;

    conn.execute(
        r#"
        INSERT INTO cancion_medios_locales
            (cancion_uuid, tipo_medio, ruta_relativa, nombre_archivo_original, tamano_bytes, sincronizar_nube, actualizado_en)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
        ON CONFLICT(cancion_uuid, tipo_medio) DO UPDATE SET
            ruta_relativa = excluded.ruta_relativa,
            nombre_archivo_original = excluded.nombre_archivo_original,
            tamano_bytes = excluded.tamano_bytes,
            sincronizar_nube = excluded.sincronizar_nube,
            actualizado_en = excluded.actualizado_en
        "#,
        params![
            song_uuid,
            media_type,
            relative_path,
            original_filename,
            size_bytes,
            effective_sync as i64,
            now
        ],
    )?;

    get_song_media_by_type(conn, song_uuid, media_type)?
        .ok_or_else(|| AppError::Internal("Failed to read back attached media.".into()))
}

pub fn get_song_media_by_type(
    conn: &Connection,
    song_uuid: &str,
    media_type: &str,
) -> AppResult<Option<SongLocalMedia>> {
    let media = conn
        .query_row(
            r#"
            SELECT id, cancion_uuid, tipo_medio, ruta_relativa, nombre_archivo_original,
                   tamano_bytes, sincronizar_nube, actualizado_en
            FROM cancion_medios_locales
            WHERE cancion_uuid = ?1 AND tipo_medio = ?2
            "#,
            params![song_uuid, media_type],
            |row| {
                let sync_flag: i64 = row.get(6)?;
                Ok(SongLocalMedia {
                    id: row.get(0)?,
                    song_uuid: row.get(1)?,
                    media_type: row.get(2)?,
                    relative_path: row.get(3)?,
                    original_filename: row.get(4)?,
                    size_bytes: row.get(5)?,
                    sync_to_cloud: sync_flag != 0,
                    updated_at: row.get(7)?,
                })
            },
        )
        .optional()?;
    Ok(media)
}

pub fn remove_local_media(
    conn: &Connection,
    library_root: &Path,
    song_uuid: &str,
    media_type: &str,
) -> AppResult<()> {
    if let Some(existing) = get_song_media_by_type(conn, song_uuid, media_type)? {
        if let Ok(path) = resolve_safe_library_path(library_root, &existing.relative_path) {
            if path.exists() {
                let _ = fs::remove_file(path);
            }
        }
        conn.execute(
            "DELETE FROM cancion_medios_locales WHERE cancion_uuid = ?1 AND tipo_medio = ?2",
            params![song_uuid, media_type],
        )?;
    }
    Ok(())
}

/// Calculates total bytes used by `audio/` and `video/` inside the local media library.
pub fn calculate_library_disk_usage(library_root: &Path) -> u64 {
    fn dir_size(path: &Path) -> u64 {
        let Ok(entries) = fs::read_dir(path) else {
            return 0;
        };
        let mut total = 0u64;
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                total += dir_size(&p);
            } else if let Ok(meta) = entry.metadata() {
                total += meta.len();
            }
        }
        total
    }
    dir_size(&library_root.join("audio")) + dir_size(&library_root.join("video"))
}
