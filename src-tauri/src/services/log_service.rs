use crate::error::{AppError, AppResult};
use chrono::Local;
use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogsInfo {
    pub logs_dir: String,
    pub current_log_file: String,
    pub total_files: usize,
    pub recent_lines: Vec<String>,
}

/// Ensures the log directory exists and appends a timestamped line to `himnario-YYYY-MM-DD.log`.
pub fn append_log(logs_dir: &Path, level: &str, module: &str, message: &str) -> AppResult<()> {
    fs::create_dir_all(logs_dir)?;
    let now = Local::now();
    let date_str = now.format("%Y-%m-%d").to_string();
    let time_str = now.format("%Y-%m-%d %H:%M:%S").to_string();
    let file_path = logs_dir.join(format!("himnario-{date_str}.log"));

    let clean_level = match level.trim().to_ascii_uppercase().as_str() {
        "ERROR" => "ERROR",
        "WARN" | "WARNING" => "WARN",
        "AUDIT" => "AUDIT",
        _ => "INFO",
    };
    let clean_module = module
        .trim()
        .replace(['\r', '\n', '[', ']'], "")
        .chars()
        .take(32)
        .collect::<String>();
    let clean_msg = message.replace(['\r', '\n'], " ").trim().to_string();

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&file_path)?;
    writeln!(
        file,
        "[{time_str}] [{clean_level}] [{}] {clean_msg}",
        if clean_module.is_empty() {
            "app"
        } else {
            &clean_module
        }
    )?;

    prune_old_logs(logs_dir, 14);
    Ok(())
}

/// Reads metadata and the last `max_lines` lines of today's log file (or the most recent log file).
pub fn get_logs_info(logs_dir: &Path, max_lines: usize) -> AppResult<LogsInfo> {
    fs::create_dir_all(logs_dir)?;
    let today = Local::now().format("%Y-%m-%d").to_string();
    let today_file = logs_dir.join(format!("himnario-{today}.log"));

    let mut log_files: Vec<PathBuf> = fs::read_dir(logs_dir)?
        .filter_map(|e| e.ok().map(|entry| entry.path()))
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|s| s.starts_with("himnario-") && s.ends_with(".log"))
                .unwrap_or(false)
        })
        .collect();
    log_files.sort();

    let target_file = if today_file.exists() {
        today_file.clone()
    } else {
        log_files.last().cloned().unwrap_or(today_file)
    };

    let recent_lines = if target_file.exists() {
        let content = fs::read_to_string(&target_file).unwrap_or_default();
        let all: Vec<String> = content.lines().map(|l| l.to_string()).collect();
        let start = all.len().saturating_sub(max_lines);
        all[start..].to_vec()
    } else {
        Vec::new()
    };

    Ok(LogsInfo {
        logs_dir: logs_dir.to_string_lossy().to_string(),
        current_log_file: target_file.to_string_lossy().to_string(),
        total_files: log_files.len(),
        recent_lines,
    })
}

/// Removes all `.log` files in `logs_dir` except today's file (if any).
pub fn clear_old_logs(logs_dir: &Path) -> AppResult<usize> {
    if !logs_dir.exists() {
        return Ok(0);
    }
    let today_name = format!("himnario-{}.log", Local::now().format("%Y-%m-%d"));
    let mut removed = 0usize;
    for entry in fs::read_dir(logs_dir)? {
        let Ok(entry) = entry else { continue };
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if name.starts_with("himnario-") && name.ends_with(".log") && name != today_name {
            if fs::remove_file(&path).is_ok() {
                removed += 1;
            }
        }
    }
    Ok(removed)
}

/// Opens the logs folder in the OS file manager (Finder on macOS, Explorer on Windows, xdg-open on Linux).
pub fn open_folder_in_os(dir: &Path) -> AppResult<()> {
    fs::create_dir_all(dir)?;
    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(dir).status();
    #[cfg(target_os = "windows")]
    let status = std::process::Command::new("explorer").arg(dir).status();
    #[cfg(all(unix, not(target_os = "macos")))]
    let status = std::process::Command::new("xdg-open").arg(dir).status();

    match status {
        Ok(s) if s.success() => Ok(()),
        Ok(s) => Err(AppError::Internal(format!(
            "No se pudo abrir la carpeta de logs (código {s})"
        ))),
        Err(e) => Err(AppError::Internal(format!(
            "No se pudo abrir la carpeta de logs: {e}"
        ))),
    }
}

fn prune_old_logs(logs_dir: &Path, max_files: usize) {
    let Ok(entries) = fs::read_dir(logs_dir) else {
        return;
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(|e| e.ok().map(|entry| entry.path()))
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|s| s.starts_with("himnario-") && s.ends_with(".log"))
                .unwrap_or(false)
        })
        .collect();
    files.sort();
    while files.len() > max_files {
        if let Some(oldest) = files.first().cloned() {
            let _ = fs::remove_file(oldest);
            files.remove(0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn appends_and_reads_rotating_log_entries() {
        let tmp = std::env::temp_dir().join(format!("himnario-log-test-{}", uuid::Uuid::new_v4()));
        append_log(&tmp, "INFO", "startup", "Sistema iniciado correctamente").unwrap();
        append_log(&tmp, "ERROR", "songs", "Error de prueba\ncon salto").unwrap();

        let info = get_logs_info(&tmp, 20).unwrap();
        assert_eq!(info.total_files, 1);
        assert_eq!(info.recent_lines.len(), 2);
        assert!(info.recent_lines[0].contains("[INFO] [startup] Sistema iniciado correctamente"));
        assert!(info.recent_lines[1].contains("[ERROR] [songs] Error de prueba con salto"));

        let _ = fs::remove_dir_all(&tmp);
    }
}
