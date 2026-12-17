use crate::error::{AppError, AppResult};
use rusqlite::Connection;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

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

/// Imports a `.zip` or raw `.sqlite` backup safely (rejecting any Zip Slip path traversal).
pub fn import_backup_archive(
    backup_path: &Path,
    db_path: &Path,
    bibles_dir: &Path,
    media_dir: &Path,
) -> AppResult<()> {
    if !backup_path.exists() {
        return Err(AppError::NotFound("Backup file not found.".to_string()));
    }

    let ext = backup_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();

    if ext == "sqlite" || ext == "db" {
        fs::copy(backup_path, db_path)?;
        return Ok(());
    }

    if ext != "zip" {
        return Err(AppError::Validation(
            "Unsupported backup format. Expected .zip or .sqlite.".to_string(),
        ));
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
