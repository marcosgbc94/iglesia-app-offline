use crate::domain::{
    Author, DashboardStats, KeyboardShortcut, Language, MusicGenre, ProjectorPreferences,
    ProjectorStyleInput, ProjectorStylePreset, SongType, SystemParameter, SystemParameterUpdate,
    Tag, Tone,
};
use crate::error::AppResult;
use crate::services::catalog;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn list_song_types(
    state: State<'_, AppState>,
    include_inactive: Option<bool>,
    deleted_only: Option<bool>,
) -> AppResult<Vec<SongType>> {
    let want_deleted = deleted_only.unwrap_or(false);
    if want_deleted {
        state.with_admin(|conn, _| {
            catalog::list_song_types(conn, include_inactive.unwrap_or(false), true)
        })
    } else {
        state.with_db(|conn| {
            catalog::list_song_types(conn, include_inactive.unwrap_or(false), false)
        })
    }
}

#[tauri::command]
pub async fn save_song_type(
    state: State<'_, AppState>,
    uuid: Option<String>,
    name: String,
    color: Option<String>,
    active: Option<bool>,
) -> AppResult<SongType> {
    state.with_editor(|conn, user| {
        catalog::save_song_type(
            conn,
            user,
            uuid,
            &name,
            color.as_deref(),
            active.unwrap_or(true),
        )
    })
}

#[tauri::command]
pub async fn delete_song_type(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_editor(|conn, user| catalog::delete_song_type(conn, user, &uuid))
}

#[tauri::command]
pub async fn restore_song_type(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| catalog::restore_song_type(conn, admin, &uuid))
}

#[tauri::command]
pub async fn list_music_genres(
    state: State<'_, AppState>,
    include_inactive: Option<bool>,
    deleted_only: Option<bool>,
) -> AppResult<Vec<MusicGenre>> {
    let want_deleted = deleted_only.unwrap_or(false);
    if want_deleted {
        state.with_admin(|conn, _| {
            catalog::list_music_genres(conn, include_inactive.unwrap_or(false), true)
        })
    } else {
        state.with_db(|conn| {
            catalog::list_music_genres(conn, include_inactive.unwrap_or(false), false)
        })
    }
}

#[tauri::command]
pub async fn save_music_genre(
    state: State<'_, AppState>,
    uuid: Option<String>,
    name: String,
    active: Option<bool>,
) -> AppResult<MusicGenre> {
    state.with_editor(|conn, user| {
        catalog::save_music_genre(conn, user, uuid, &name, active.unwrap_or(true))
    })
}

#[tauri::command]
pub async fn delete_music_genre(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_editor(|conn, user| catalog::delete_music_genre(conn, user, &uuid))
}

#[tauri::command]
pub async fn restore_music_genre(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| catalog::restore_music_genre(conn, admin, &uuid))
}

#[tauri::command]
pub async fn list_languages(
    state: State<'_, AppState>,
    include_inactive: Option<bool>,
    deleted_only: Option<bool>,
) -> AppResult<Vec<Language>> {
    let want_deleted = deleted_only.unwrap_or(false);
    if want_deleted {
        state.with_admin(|conn, _| {
            catalog::list_languages(conn, include_inactive.unwrap_or(false), true)
        })
    } else {
        state.with_db(|conn| {
            catalog::list_languages(conn, include_inactive.unwrap_or(false), false)
        })
    }
}

#[tauri::command]
pub async fn save_language(
    state: State<'_, AppState>,
    uuid: Option<String>,
    name: String,
    active: Option<bool>,
) -> AppResult<Language> {
    state.with_editor(|conn, user| {
        catalog::save_language(conn, user, uuid, &name, active.unwrap_or(true))
    })
}

#[tauri::command]
pub async fn delete_language(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_editor(|conn, user| catalog::delete_language(conn, user, &uuid))
}

#[tauri::command]
pub async fn restore_language(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| catalog::restore_language(conn, admin, &uuid))
}

#[tauri::command]
pub async fn list_tones(state: State<'_, AppState>) -> AppResult<Vec<Tone>> {
    state.with_db(catalog::list_tones)
}

#[tauri::command]
pub async fn list_authors(
    state: State<'_, AppState>,
    include_inactive: Option<bool>,
    deleted_only: Option<bool>,
) -> AppResult<Vec<Author>> {
    let want_deleted = deleted_only.unwrap_or(false);
    if want_deleted {
        state.with_admin(|conn, _| {
            catalog::list_authors(conn, include_inactive.unwrap_or(false), true)
        })
    } else {
        state.with_db(|conn| {
            catalog::list_authors(conn, include_inactive.unwrap_or(false), false)
        })
    }
}

#[tauri::command]
pub async fn save_author(
    state: State<'_, AppState>,
    uuid: Option<String>,
    name: String,
    active: Option<bool>,
) -> AppResult<Author> {
    state.with_editor(|conn, user| {
        catalog::save_author(conn, user, uuid, &name, active.unwrap_or(true))
    })
}

#[tauri::command]
pub async fn delete_author(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_editor(|conn, user| catalog::delete_author(conn, user, &uuid))
}

#[tauri::command]
pub async fn restore_author(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| catalog::restore_author(conn, admin, &uuid))
}

#[tauri::command]
pub async fn list_tags(
    state: State<'_, AppState>,
    include_inactive: Option<bool>,
    deleted_only: Option<bool>,
) -> AppResult<Vec<Tag>> {
    let want_deleted = deleted_only.unwrap_or(false);
    if want_deleted {
        state.with_admin(|conn, _| {
            catalog::list_tags(conn, include_inactive.unwrap_or(false), true)
        })
    } else {
        state.with_db(|conn| catalog::list_tags(conn, include_inactive.unwrap_or(false), false))
    }
}

#[tauri::command]
pub async fn save_tag(
    state: State<'_, AppState>,
    uuid: Option<String>,
    name: String,
    color: String,
    active: Option<bool>,
) -> AppResult<Tag> {
    state.with_editor(|conn, user| {
        catalog::save_tag(conn, user, uuid, &name, &color, active.unwrap_or(true))
    })
}

#[tauri::command]
pub async fn delete_tag(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_editor(|conn, user| catalog::delete_tag(conn, user, &uuid))
}

#[tauri::command]
pub async fn restore_tag(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| catalog::restore_tag(conn, admin, &uuid))
}

#[tauri::command]
pub async fn get_preferences(state: State<'_, AppState>) -> AppResult<ProjectorPreferences> {
    state.with_session(|conn, user| catalog::get_effective_preferences(conn, &user.uuid))
}

#[tauri::command]
pub async fn save_preferences(
    state: State<'_, AppState>,
    prefs: ProjectorPreferences,
    as_church_default: bool,
) -> AppResult<ProjectorPreferences> {
    state.with_session(|conn, user| catalog::save_preferences(conn, user, prefs, as_church_default))
}

#[tauri::command]
pub async fn reset_preferences_to_church_default(
    state: State<'_, AppState>,
) -> AppResult<ProjectorPreferences> {
    state.with_session(|conn, user| catalog::reset_preferences_to_church_default(conn, user))
}

#[tauri::command]
pub async fn list_projector_styles(state: State<'_, AppState>) -> AppResult<Vec<ProjectorStylePreset>> {
    state.with_session(|conn, user| catalog::list_projector_styles(conn, &user.uuid))
}

#[tauri::command]
pub async fn save_projector_style(
    state: State<'_, AppState>,
    input: ProjectorStyleInput,
) -> AppResult<ProjectorStylePreset> {
    state.with_session(|conn, user| catalog::save_projector_style(conn, user, input))
}

#[tauri::command]
pub async fn delete_projector_style(state: State<'_, AppState>, style_uuid: String) -> AppResult<()> {
    state.with_session(|conn, user| catalog::delete_projector_style(conn, user, &style_uuid))
}

#[tauri::command]
pub async fn list_background_assets(
    state: State<'_, AppState>,
) -> AppResult<Vec<crate::domain::BackgroundAsset>> {
    state.with_session(|conn, user| {
        let library_root = state.resolve_media_dir(conn, &user.uuid);
        catalog::list_background_assets(conn, &library_root)
    })
}

#[tauri::command]
pub async fn create_background_asset(
    state: State<'_, AppState>,
    name: String,
    kind: String,
    source_path: String,
) -> AppResult<crate::domain::BackgroundAsset> {
    state.with_session(|conn, user| {
        let library_root = state.resolve_media_dir(conn, &user.uuid);
        catalog::create_background_asset(conn, user, &library_root, &name, &kind, &source_path)
    })
}

#[tauri::command]
pub async fn delete_background_asset(
    state: State<'_, AppState>,
    asset_uuid: String,
) -> AppResult<()> {
    state.with_session(|conn, user| {
        let library_root = state.resolve_media_dir(conn, &user.uuid);
        catalog::delete_background_asset(conn, user, &library_root, &asset_uuid)
    })
}

#[tauri::command]
pub async fn list_keyboard_shortcuts(state: State<'_, AppState>) -> AppResult<Vec<KeyboardShortcut>> {
    state.with_session(|conn, user| catalog::list_keyboard_shortcuts(conn, &user.uuid))
}

#[tauri::command]
pub async fn save_keyboard_shortcuts(
    state: State<'_, AppState>,
    shortcuts: Vec<KeyboardShortcut>,
) -> AppResult<()> {
    state.with_session(|conn, user| catalog::save_keyboard_shortcuts(conn, user, shortcuts))
}

#[tauri::command]
pub async fn list_system_parameters(state: State<'_, AppState>) -> AppResult<Vec<SystemParameter>> {
    state.with_session(|conn, _| catalog::list_system_parameters(conn))
}

#[tauri::command]
pub async fn save_system_parameters(
    state: State<'_, AppState>,
    updates: Vec<SystemParameterUpdate>,
) -> AppResult<Vec<SystemParameter>> {
    state.with_admin(|conn, admin| catalog::save_system_parameters(conn, admin, updates))
}

#[tauri::command]
pub async fn reset_system_parameters(state: State<'_, AppState>) -> AppResult<Vec<SystemParameter>> {
    state.with_admin(|conn, admin| catalog::reset_system_parameters_to_default(conn, admin))
}

#[tauri::command]
pub async fn get_dashboard_stats(state: State<'_, AppState>) -> AppResult<DashboardStats> {
    state.with_session(|conn, user| catalog::get_dashboard_stats(conn, user))
}

#[tauri::command]
pub async fn record_user_activity(
    state: State<'_, AppState>,
    kind: String,
    reference_id: String,
    label: String,
) -> AppResult<()> {
    state.with_session(|conn, user| {
        catalog::record_user_activity(conn, user, &kind, &reference_id, &label)
    })
}

#[tauri::command]
pub async fn get_user_daily_activity(
    state: State<'_, AppState>,
    user_uuid: Option<String>,
    days: Option<i64>,
) -> AppResult<catalog::UserDailyActivityStats> {
    state.with_session(|conn, user| {
        catalog::get_user_daily_activity(conn, user, user_uuid.as_deref(), days.unwrap_or(14))
    })
}

#[tauri::command]
pub async fn get_user_daily_activity_detail(
    state: State<'_, AppState>,
    user_uuid: Option<String>,
    date: String,
) -> AppResult<catalog::DailyActivityDetail> {
    state.with_session(|conn, user| {
        catalog::get_user_daily_activity_detail(conn, user, user_uuid.as_deref(), &date)
    })
}

#[tauri::command]
pub async fn get_service_emitted_activity(
    state: State<'_, AppState>,
    event_date: String,
    start_time: Option<String>,
    end_time: Option<String>,
) -> AppResult<catalog::ServiceEmittedActivity> {
    state.with_session(|conn, _| {
        catalog::get_service_emitted_activity(
            conn,
            &event_date,
            start_time.as_deref(),
            end_time.as_deref(),
        )
    })
}

#[tauri::command]
pub async fn generate_ccli_report(
    state: State<'_, AppState>,
    start_date: Option<String>,
    end_date: Option<String>,
    exclude_public_domain: Option<bool>,
) -> AppResult<catalog::CcliReport> {
    state.with_admin(|conn, _| {
        catalog::generate_ccli_report(
            conn,
            start_date.as_deref(),
            end_date.as_deref(),
            exclude_public_domain.unwrap_or(true),
        )
    })
}
