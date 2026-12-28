use crate::domain::{BibleBook, BibleFavorite, BibleVerse, BibleVersion};
use crate::error::AppResult;
use crate::services::bible_service;
use crate::state::AppState;
use std::path::PathBuf;
use tauri::State;

#[tauri::command]
pub async fn list_bibles(
    state: State<'_, AppState>,
    include_inactive: bool,
) -> AppResult<Vec<BibleVersion>> {
    state.with_session(|conn, user| {
        bible_service::list_bibles(conn, include_inactive && user.role.is_admin())
    })
}

#[tauri::command]
pub async fn list_bible_books(
    state: State<'_, AppState>,
    bible_code: String,
) -> AppResult<Vec<BibleBook>> {
    state.with_session(|conn, _| bible_service::list_bible_books(conn, &bible_code))
}

#[tauri::command]
pub async fn get_bible_chapter(
    state: State<'_, AppState>,
    bible_code: String,
    book_index: i64,
    chapter: i64,
) -> AppResult<Vec<BibleVerse>> {
    state.with_session(|conn, _| {
        bible_service::get_chapter_verses(conn, &bible_code, book_index, chapter)
    })
}

#[tauri::command]
pub async fn search_bible(
    state: State<'_, AppState>,
    bible_code: String,
    query: String,
    limit: Option<i64>,
) -> AppResult<Vec<BibleVerse>> {
    state.with_session(|conn, _| {
        bible_service::search_bible_verses(conn, &bible_code, &query, limit.unwrap_or(50))
    })
}

#[tauri::command]
pub async fn import_bible_json(
    state: State<'_, AppState>,
    file_path: String,
    name: Option<String>,
    code: Option<String>,
    language_name: Option<String>,
    is_public_domain: bool,
    certification_accepted: bool,
    color: Option<String>,
    is_default: Option<bool>,
) -> AppResult<String> {
    state.with_admin(|conn, admin| {
        let imported_code = bible_service::import_bible_file_with_metadata(
            conn,
            admin,
            &PathBuf::from(file_path),
            &state.bibles_dir,
            name.as_deref(),
            code.as_deref(),
            is_public_domain,
            certification_accepted,
        )?;
        let now = chrono::Utc::now().to_rfc3339();
        if let Some(lang) = language_name.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            conn.execute(
                "INSERT OR IGNORE INTO idiomas (uuid, nombre, activo, actualizado_en) VALUES (?1, ?2, 1, ?3)",
                rusqlite::params![uuid::Uuid::new_v4().to_string(), lang, &now],
            )?;
            conn.execute(
                "UPDATE biblias SET idioma_nombre = ?1, actualizado_en = ?2 WHERE codigo = ?3",
                rusqlite::params![lang, &now, &imported_code],
            )?;
        }
        let clean_color = bible_service::sanitize_bible_color(color.as_deref());
        conn.execute(
            "UPDATE biblias SET color = ?1, actualizado_en = ?2 WHERE codigo = ?3",
            rusqlite::params![clean_color, &now, &imported_code],
        )?;
        bible_service::apply_bible_default(conn, &imported_code, is_default.unwrap_or(false))?;
        Ok(imported_code)
    })
}

#[tauri::command]
pub async fn update_bible(
    state: State<'_, AppState>,
    original_code: String,
    code: String,
    name: String,
    language_name: Option<String>,
    attribution: Option<String>,
    copyright_notice: Option<String>,
    color: Option<String>,
    is_default: Option<bool>,
    active_flag: bool,
) -> AppResult<BibleVersion> {
    state.with_admin(|conn, admin| {
        bible_service::update_bible_metadata(
            conn,
            admin,
            &original_code,
            &code,
            &name,
            language_name.as_deref(),
            attribution.as_deref(),
            copyright_notice.as_deref(),
            color.as_deref(),
            is_default.unwrap_or(false),
            active_flag,
        )
    })
}

#[tauri::command]
pub async fn set_bible_active(
    state: State<'_, AppState>,
    bible_code: String,
    active_flag: bool,
) -> AppResult<()> {
    state.with_admin(|conn, admin| {
        bible_service::set_bible_active(conn, admin, &bible_code, active_flag)
    })
}

#[tauri::command]
pub async fn delete_bible(
    state: State<'_, AppState>,
    bible_code: String,
    admin_password: Option<String>,
) -> AppResult<()> {
    state.with_admin(|conn, admin| {
        bible_service::delete_bible(conn, admin, &bible_code, admin_password.as_deref())
    })
}

#[tauri::command]
pub async fn list_bible_favorites(state: State<'_, AppState>) -> AppResult<Vec<BibleFavorite>> {
    state.with_session(|conn, user| bible_service::list_bible_favorites(conn, user))
}

#[tauri::command]
pub async fn add_bible_favorite(
    state: State<'_, AppState>,
    bible_code: String,
    book_index: i64,
    book_name: String,
    chapter: i64,
    verse: i64,
    excerpt: String,
) -> AppResult<BibleFavorite> {
    state.with_session(|conn, user| {
        bible_service::add_bible_favorite(
            conn,
            user,
            &bible_code,
            book_index,
            &book_name,
            chapter,
            verse,
            &excerpt,
        )
    })
}

#[tauri::command]
pub async fn remove_bible_favorite(state: State<'_, AppState>, favorite_uuid: String) -> AppResult<()> {
    state.with_session(|conn, user| bible_service::remove_bible_favorite(conn, user, &favorite_uuid))
}
