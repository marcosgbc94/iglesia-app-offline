use crate::domain::User;
use crate::error::{AppError, AppResult};
use crate::models::SongLocalMedia;
use crate::services::audit_service::record_audit_event;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::fs::{self, File};
use std::io::Read;
use std::path::{Component, Path, PathBuf};

const ALLOWED_AUDIO_EXTS: &[&str] = &["mp3", "aac", "m4a", "wav", "ogg", "flac"];
const ALLOWED_VIDEO_EXTS: &[&str] = &["mp4", "webm", "mov", "mkv"];
const MAX_AUDIO_BYTES: u64 = 100 * 1024 * 1024; // 100 MB local safety cap
const MAX_VIDEO_BYTES: u64 = 1024 * 1024 * 1024; // 1 GB local safety cap

const SHA256_K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

fn sha256_compress(state: &mut [u32; 8], block: &[u8; 64]) {
    let mut w = [0u32; 64];
    for i in 0..16 {
        w[i] = u32::from_be_bytes([
            block[i * 4],
            block[i * 4 + 1],
            block[i * 4 + 2],
            block[i * 4 + 3],
        ]);
    }
    for i in 16..64 {
        let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
        let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
        w[i] = w[i - 16]
            .wrapping_add(s0)
            .wrapping_add(w[i - 7])
            .wrapping_add(s1);
    }
    let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = *state;
    for i in 0..64 {
        let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
        let ch = (e & f) ^ ((!e) & g);
        let temp1 = h
            .wrapping_add(s1)
            .wrapping_add(ch)
            .wrapping_add(SHA256_K[i])
            .wrapping_add(w[i]);
        let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
        let maj = (a & b) ^ (a & c) ^ (b & c);
        let temp2 = s0.wrapping_add(maj);

        h = g;
        g = f;
        f = e;
        e = d.wrapping_add(temp1);
        d = c;
        c = b;
        b = a;
        a = temp1.wrapping_add(temp2);
    }
    state[0] = state[0].wrapping_add(a);
    state[1] = state[1].wrapping_add(b);
    state[2] = state[2].wrapping_add(c);
    state[3] = state[3].wrapping_add(d);
    state[4] = state[4].wrapping_add(e);
    state[5] = state[5].wrapping_add(f);
    state[6] = state[6].wrapping_add(g);
    state[7] = state[7].wrapping_add(h);
}

/// Streams a file in 64 KB chunks and returns its lowercase SHA-256 hex digest.
fn sha256_file_hex(path: &Path) -> AppResult<String> {
    let mut file = File::open(path)?;
    let mut state: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];
    let mut pending = [0u8; 64];
    let mut pending_len = 0usize;
    let mut total_bytes = 0u64;
    let mut buf = [0u8; 65536];

    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        total_bytes += n as u64;
        let mut offset = 0usize;
        if pending_len > 0 {
            let take = (64 - pending_len).min(n);
            pending[pending_len..pending_len + take].copy_from_slice(&buf[..take]);
            pending_len += take;
            offset += take;
            if pending_len == 64 {
                sha256_compress(&mut state, &pending);
                pending_len = 0;
            }
        }
        while offset + 64 <= n {
            let mut block = [0u8; 64];
            block.copy_from_slice(&buf[offset..offset + 64]);
            sha256_compress(&mut state, &block);
            offset += 64;
        }
        if offset < n {
            let rem = n - offset;
            pending[..rem].copy_from_slice(&buf[offset..n]);
            pending_len = rem;
        }
    }

    pending[pending_len] = 0x80;
    pending_len += 1;
    if pending_len > 56 {
        pending[pending_len..64].fill(0);
        sha256_compress(&mut state, &pending);
        pending.fill(0);
    } else {
        pending[pending_len..56].fill(0);
    }
    let bit_len = total_bytes.wrapping_mul(8);
    pending[56..64].copy_from_slice(&bit_len.to_be_bytes());
    sha256_compress(&mut state, &pending);

    let mut hex = String::with_capacity(64);
    for word in state {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{word:08x}");
    }
    Ok(hex)
}

/// Deletes a media file from disk only if no active row in `cancion_medios_locales`
/// still references that `relative_path`.
pub fn cleanup_unreferenced_media_file(
    conn: &Connection,
    library_root: &Path,
    relative_path: &str,
) {
    let ref_count: i64 = conn
        .query_row(
            "SELECT COUNT(1) FROM cancion_medios_locales WHERE ruta_relativa = ?1 AND activo = 1 AND vigencia = 1",
            params![relative_path],
            |row| row.get(0),
        )
        .unwrap_or(1);
    if ref_count == 0 {
        if let Ok(path) = resolve_safe_library_path(library_root, relative_path) {
            if path.exists() {
                let _ = fs::remove_file(path);
            }
        }
    }
}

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

/// Copies an external audio or video file into `<library_root>/<audio|video>/<sha256_prefix>.<ext>`
/// and records the link in `cancion_medios_locales`.
/// Content-hashed filenames deduplicate identical media, bust stale asset caches on replacement,
/// and avoid leaking arbitrary source filenames on disk.
/// Videos ALWAYS have `sincronizar_nube = 0` (never synced to cloud).
pub fn attach_local_media(
    conn: &Connection,
    actor: &User,
    library_root: &Path,
    song_uuid: &str,
    media_type: &str,
    source_path: &Path,
    display_name: Option<&str>,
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

    let previous = get_song_media_by_type(conn, song_uuid, media_type)?;

    let full_hash = sha256_file_hex(source_path)?;
    let hash_prefix = &full_hash[..32];
    let relative_path = format!("{media_type}/{hash_prefix}.{ext}");
    let target_path = resolve_safe_library_path(library_root, &relative_path)?;

    let already_stored = fs::metadata(&target_path)
        .map(|m| m.is_file() && m.len() == metadata.len())
        .unwrap_or(false);
    if !already_stored {
        fs::copy(source_path, &target_path)?;
    }

    let original_filename = source_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("media")
        .to_string();

    let clean_display_name = display_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(120).collect::<String>());

    // Videos are NEVER synced to cloud
    let effective_sync = if media_type == "video" { false } else { sync_to_cloud };
    let now = Utc::now().to_rfc3339();
    let size_bytes = metadata.len() as i64;

    // Deactivate previous active record (preserving audit trail) before inserting the new active record
    if let Some(ref prev) = previous {
        conn.execute(
            r#"
            UPDATE cancion_medios_locales
            SET activo = 0,
                vigencia = 0,
                eliminado_en = ?1,
                eliminado_por = ?2,
                modificado_por = ?2,
                fecha_modificacion = ?1,
                actualizado_en = ?1
            WHERE id = ?3
            "#,
            params![now, actor.uuid, prev.id],
        )?;
    }

    conn.execute(
        r#"
        INSERT INTO cancion_medios_locales (
            cancion_uuid, tipo_medio, nombre, ruta_relativa, nombre_archivo_original,
            tamano_bytes, sincronizar_nube, creado_por, fecha_creacion,
            modificado_por, fecha_modificacion, activo, vigencia, actualizado_en
        )
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?8, ?9, 1, 1, ?9)
        "#,
        params![
            song_uuid,
            media_type,
            clean_display_name,
            relative_path,
            original_filename,
            size_bytes,
            effective_sync as i64,
            actor.uuid,
            now
        ],
    )?;

    // Replace physical file on disk if the previous file is no longer referenced by any active row
    if let Some(ref prev) = previous {
        if prev.relative_path != relative_path {
            cleanup_unreferenced_media_file(conn, library_root, &prev.relative_path);
        }
    }

    let label = clean_display_name
        .as_deref()
        .unwrap_or(&original_filename);
    let action = if previous.is_some() {
        "replace_media"
    } else {
        "attach_media"
    };
    let detail = format!("tipo={media_type}; archivo={original_filename}");
    let _ = record_audit_event(
        conn,
        actor,
        action,
        "cancion_media",
        song_uuid,
        label,
        Some(&detail),
    );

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
            SELECT id, cancion_uuid, tipo_medio, nombre, ruta_relativa, nombre_archivo_original,
                   tamano_bytes, sincronizar_nube, actualizado_en
            FROM cancion_medios_locales
            WHERE cancion_uuid = ?1 AND tipo_medio = ?2 AND activo = 1 AND vigencia = 1
            "#,
            params![song_uuid, media_type],
            |row| {
                let sync_flag: i64 = row.get(7)?;
                Ok(SongLocalMedia {
                    id: row.get(0)?,
                    song_uuid: row.get(1)?,
                    media_type: row.get(2)?,
                    display_name: row.get(3)?,
                    relative_path: row.get(4)?,
                    original_filename: row.get(5)?,
                    size_bytes: row.get(6)?,
                    sync_to_cloud: sync_flag != 0,
                    updated_at: row.get(8)?,
                })
            },
        )
        .optional()?;
    Ok(media)
}

pub fn remove_local_media(
    conn: &Connection,
    actor: &User,
    library_root: &Path,
    song_uuid: &str,
    media_type: &str,
) -> AppResult<()> {
    if let Some(existing) = get_song_media_by_type(conn, song_uuid, media_type)? {
        let now = Utc::now().to_rfc3339();
        conn.execute(
            r#"
            UPDATE cancion_medios_locales
            SET activo = 0,
                vigencia = 0,
                eliminado_en = ?1,
                eliminado_por = ?2,
                modificado_por = ?2,
                fecha_modificacion = ?1,
                actualizado_en = ?1
            WHERE id = ?3
            "#,
            params![now, actor.uuid, existing.id],
        )?;
        cleanup_unreferenced_media_file(conn, library_root, &existing.relative_path);
        let label = existing
            .display_name
            .as_deref()
            .unwrap_or(&existing.original_filename);
        let detail = format!("tipo={media_type}; archivo={}", existing.original_filename);
        let _ = record_audit_event(
            conn,
            actor,
            "remove_media",
            "cancion_media",
            song_uuid,
            label,
            Some(&detail),
        );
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
    dir_size(&library_root.join("audio"))
        + dir_size(&library_root.join("video"))
        + dir_size(&library_root.join("assets"))
}
