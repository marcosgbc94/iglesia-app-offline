use crate::error::{AppError, AppResult};
use chrono::{DateTime, Local, Utc};
use rusqlite::{Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoBackupStatus {
    pub enabled: bool,
    pub interval: String,
    pub retention: usize,
    pub directory: String,
    pub last_backup_at: Option<String>,
    pub backup_count: usize,
    pub total_bytes: u64,
    pub latest_file: Option<String>,
    pub ran_now: bool,
}

pub fn resolve_auto_backups_dir(db_path: &Path) -> PathBuf {
    db_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join("auto_backups")
}

fn read_param_str(conn: &Connection, key: &str, fallback: &str) -> String {
    conn.query_row(
        "SELECT valor FROM parametros_sistema WHERE clave = ?1",
        [key],
        |row| row.get::<_, String>(0),
    )
    .optional()
    .ok()
    .flatten()
    .map(|v| v.trim().to_string())
    .filter(|v| !v.is_empty())
    .unwrap_or_else(|| fallback.to_string())
}

fn interval_duration(interval: &str) -> Duration {
    match interval.to_lowercase().as_str() {
        "diario" | "daily" => Duration::from_secs(24 * 60 * 60),
        "mensual" | "monthly" => Duration::from_secs(30 * 24 * 60 * 60),
        _ => Duration::from_secs(7 * 24 * 60 * 60), // semanal
    }
}

fn list_auto_backup_files(dir: &Path) -> Vec<(PathBuf, SystemTime, u64)> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut files = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.starts_with("auto-backup-") || !name.ends_with(".zip") {
            continue;
        }
        if let Ok(meta) = entry.metadata() {
            let mtime = meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
            files.push((path, mtime, meta.len()));
        }
    }
    // Sort newest first
    files.sort_by(|a, b| b.1.cmp(&a.1));
    files
}

fn build_auto_backup_status(
    enabled: bool,
    interval: String,
    retention: usize,
    dir: &Path,
    ran_now: bool,
) -> AutoBackupStatus {
    let files = list_auto_backup_files(dir);
    let total_bytes: u64 = files.iter().map(|(_, _, sz)| *sz).sum();
    let latest = files.first();
    let last_backup_at = latest.map(|(_, mtime, _)| {
        let dt: DateTime<Utc> = (*mtime).into();
        dt.to_rfc3339()
    });
    let latest_file = latest.and_then(|(p, _, _)| {
        p.file_name().map(|n| n.to_string_lossy().to_string())
    });

    AutoBackupStatus {
        enabled,
        interval,
        retention,
        directory: dir.to_string_lossy().to_string(),
        last_backup_at,
        backup_count: files.len(),
        total_bytes,
        latest_file,
        ran_now,
    }
}

pub fn get_auto_backup_status(conn: &Connection, db_path: &Path) -> AppResult<AutoBackupStatus> {
    let enabled = read_param_str(conn, "respaldo_auto_habilitado", "true")
        .eq_ignore_ascii_case("true");
    let interval = read_param_str(conn, "respaldo_auto_intervalo", "semanal");
    let retention = read_param_str(conn, "respaldo_auto_retencion", "5")
        .parse::<usize>()
        .unwrap_or(5)
        .clamp(1, 30);
    let dir = resolve_auto_backups_dir(db_path);
    Ok(build_auto_backup_status(enabled, interval, retention, &dir, false))
}

/// Checks if a rotating automatic backup is due according to `parametros_sistema`
/// (`respaldo_auto_habilitado`, `respaldo_auto_intervalo`, `respaldo_auto_retencion`),
/// creates a lightweight `.zip` (SQLite + Bibles, no heavy media) when due or forced,
/// and prunes older auto-backups beyond the retention limit.
pub fn run_auto_backup_if_due(
    conn: &Connection,
    db_path: &Path,
    bibles_dir: &Path,
    media_dir: &Path,
    force: bool,
) -> AppResult<AutoBackupStatus> {
    let enabled = read_param_str(conn, "respaldo_auto_habilitado", "true")
        .eq_ignore_ascii_case("true");
    let interval = read_param_str(conn, "respaldo_auto_intervalo", "semanal");
    let retention = read_param_str(conn, "respaldo_auto_retencion", "5")
        .parse::<usize>()
        .unwrap_or(5)
        .clamp(1, 30);
    let dir = resolve_auto_backups_dir(db_path);

    if !force && !enabled {
        return Ok(build_auto_backup_status(enabled, interval, retention, &dir, false));
    }

    fs::create_dir_all(&dir)?;
    let existing = list_auto_backup_files(&dir);
    let due = if force {
        true
    } else if let Some((_, latest_mtime, _)) = existing.first() {
        let elapsed = SystemTime::now()
            .duration_since(*latest_mtime)
            .unwrap_or(Duration::ZERO);
        elapsed >= interval_duration(&interval)
    } else {
        true
    };

    if due {
        let stamp = Local::now().format("%Y-%m-%d_%H-%M-%S");
        let target = dir.join(format!("auto-backup-{stamp}.zip"));
        export_backup_zip(conn, db_path, bibles_dir, media_dir, &target, false)?;

        // Rotate: keep only the newest `retention` auto-backups
        let updated = list_auto_backup_files(&dir);
        for (old_path, _, _) in updated.into_iter().skip(retention) {
            let _ = fs::remove_file(old_path);
        }
    }

    Ok(build_auto_backup_status(enabled, interval, retention, &dir, due))
}

/// Exports a portable `.zip` backup containing the SQLite database (flushed cleanly),
/// local Bibles directory, and optionally the local multimedia library (`audio/` + `video/`).
pub fn export_backup_zip(
    conn: &Connection,
    db_path: &Path,
    bibles_dir: &Path,
    media_dir: &Path,
    output_zip_path: &Path,
    include_media: bool,
) -> AppResult<u64> {
    // Checkpoint WAL so the SQLite file is self-contained
    let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");

    let file = File::create(output_zip_path)?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    if db_path.exists() {
        zip.start_file("himnario.sqlite", options)?;
        let mut db_bytes = Vec::new();
        File::open(db_path)?.read_to_end(&mut db_bytes)?;
        zip.write_all(&db_bytes)?;
    }

    if bibles_dir.exists() {
        add_directory_to_zip(&mut zip, bibles_dir, "bibles", options)?;
    }

    if include_media && media_dir.exists() {
        let audio_dir = media_dir.join("audio");
        if audio_dir.exists() {
            add_directory_to_zip(&mut zip, &audio_dir, "media/audio", options)?;
        }
        let video_dir = media_dir.join("video");
        if video_dir.exists() {
            add_directory_to_zip(&mut zip, &video_dir, "media/video", options)?;
        }
    }

    zip.finish()?;
    let size = fs::metadata(output_zip_path)?.len();
    Ok(size)
}

fn add_directory_to_zip<W: Write + std::io::Seek>(
    zip: &mut ZipWriter<W>,
    source_dir: &Path,
    prefix: &str,
    options: SimpleFileOptions,
) -> AppResult<()> {
    for entry in fs::read_dir(source_dir)? {
        let entry = entry?;
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        let archive_path = format!("{prefix}/{name}");
        if path.is_dir() {
            add_directory_to_zip(zip, &path, &archive_path, options)?;
        } else if path.is_file() {
            zip.start_file(archive_path, options)?;
            let mut buffer = Vec::new();
            File::open(&path)?.read_to_end(&mut buffer)?;
            zip.write_all(&buffer)?;
        }
    }
    Ok(())
}

/// Validates a backup file before closing/replacing the active SQLite database.
pub fn validate_backup_archive(backup_path: &Path) -> AppResult<()> {
    if !backup_path.exists() {
        return Err(AppError::NotFound("Backup file not found.".to_string()));
    }

    let ext = backup_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();

    if ext == "sqlite" || ext == "db" {
        let mut header = [0u8; 16];
        let mut file = File::open(backup_path)?;
        file.read_exact(&mut header).map_err(|_| {
            AppError::Validation("El archivo de respaldo SQLite está incompleto o corrupto.".into())
        })?;
        if &header != b"SQLite format 3\0" {
            return Err(AppError::Validation(
                "El archivo seleccionado no es una base de datos SQLite válida.".into(),
            ));
        }
        return Ok(());
    }

    if ext != "zip" {
        return Err(AppError::Validation(
            "Unsupported backup format. Expected .zip or .sqlite.".to_string(),
        ));
    }

    let file = File::open(backup_path)?;
    let mut archive = ZipArchive::new(file)?;
    let mut has_sqlite = false;
    for i in 0..archive.len() {
        let entry = archive.by_index(i)?;
        let enclosed = entry
            .enclosed_name()
            .ok_or_else(|| {
                AppError::Security("Unsafe path detected inside backup ZIP.".to_string())
            })?
            .to_path_buf();
        if enclosed == Path::new("himnario.sqlite") && !entry.is_dir() {
            has_sqlite = true;
        }
    }
    if !has_sqlite {
        return Err(AppError::Validation(
            "El archivo ZIP de respaldo no contiene himnario.sqlite.".into(),
        ));
    }

    Ok(())
}

/// Removes stale SQLite WAL/SHM sidecar files next to `db_path` after closing the connection.
pub fn remove_sqlite_sidecars(db_path: &Path) {
    let base = db_path.to_string_lossy();
    let _ = fs::remove_file(PathBuf::from(format!("{base}-wal")));
    let _ = fs::remove_file(PathBuf::from(format!("{base}-shm")));
}

/// Imports a `.zip` or raw `.sqlite` backup safely (rejecting any Zip Slip path traversal).
/// Callers must close any open SQLite connections to `db_path` first (required on Windows).
pub fn import_backup_archive(
    backup_path: &Path,
    db_path: &Path,
    bibles_dir: &Path,
    media_dir: &Path,
) -> AppResult<()> {
    validate_backup_archive(backup_path)?;
    remove_sqlite_sidecars(db_path);

    let ext = backup_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();

    if ext == "sqlite" || ext == "db" {
        if let Some(parent) = db_path.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::copy(backup_path, db_path)?;
        return Ok(());
    }

    let file = File::open(backup_path)?;
    let mut archive = ZipArchive::new(file)?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i)?;
        let enclosed = entry
            .enclosed_name()
            .ok_or_else(|| AppError::Security("Unsafe path detected inside backup ZIP.".to_string()))?
            .to_path_buf();

        if entry.is_dir() {
            continue;
        }

        let target = if enclosed == Path::new("himnario.sqlite") {
            db_path.to_path_buf()
        } else if let Ok(rel) = enclosed.strip_prefix("bibles") {
            bibles_dir.join(rel)
        } else if let Ok(rel) = enclosed.strip_prefix("media") {
            media_dir.join(rel)
        } else {
            continue;
        };

        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut out = File::create(&target)?;
        std::io::copy(&mut entry, &mut out)?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;
    use tempfile::tempdir;

    #[test]
    fn import_backup_replaces_wal_sqlite_cleanly_after_closing_connection() {
        let tmp = tempdir().unwrap();
        let db_path = tmp.path().join("himnario.sqlite");
        let backup_dir = tmp.path().join("backups");
        let bibles_dir = tmp.path().join("bibles");
        let media_dir = tmp.path().join("media");
        let zip_path = tmp.path().join("snapshot.zip");

        let manager = DatabaseManager::new(db_path.clone(), backup_dir.clone());
        let conn = manager.open_and_migrate().unwrap();
        conn.execute(
            "UPDATE parametros_sistema SET valor = 'diario' WHERE clave = 'respaldo_auto_intervalo'",
            [],
        )
        .unwrap();

        export_backup_zip(&conn, &db_path, &bibles_dir, &media_dir, &zip_path, false).unwrap();

        // Mutate the live DB after taking the backup
        conn.execute(
            "UPDATE parametros_sistema SET valor = 'mensual' WHERE clave = 'respaldo_auto_intervalo'",
            [],
        )
        .unwrap();

        // Checkpoint & close active connection before restoring (critical on Windows)
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        drop(conn);

        import_backup_archive(&zip_path, &db_path, &bibles_dir, &media_dir).unwrap();

        let reopened = manager.open_and_migrate().unwrap();
        let restored: String = reopened
            .query_row(
                "SELECT valor FROM parametros_sistema WHERE clave = 'respaldo_auto_intervalo'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(restored, "diario");
    }
}
