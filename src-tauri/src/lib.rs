pub mod commands;
pub mod db;
pub mod domain;
pub mod error;
pub mod media;
pub mod models;
pub mod services;
pub mod state;
pub mod sync;
pub mod windows;

use crate::db::DatabaseManager;
use crate::state::{AppState, BootProgress};
use tauri::{Emitter, Manager, State};

#[tauri::command]
async fn get_boot_progress(state: State<'_, AppState>) -> Result<BootProgress, String> {
    Ok(state.get_boot_progress())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("Failed to resolve app_data_dir");
            let db_path = app_data_dir.join("himnario.sqlite");
            let backup_dir = app_data_dir.join("backups");
            let bibles_dir = app_data_dir.join("bibles");
            let default_media_dir = app
                .path()
                .document_dir()
                .unwrap_or_else(|_| app_data_dir.clone())
                .join("HimnarioBiblioteca");
            let default_logs_dir = app
                .path()
                .document_dir()
                .unwrap_or_else(|_| app_data_dir.clone())
                .join("HimnarioLogs");

            let state = AppState::new_initializing(
                db_path.clone(),
                bibles_dir,
                default_media_dir,
                default_logs_dir,
            );
            app.manage(state);

            if let Some(main_win) = app.get_webview_window("main") {
                let _ = main_win.set_focus();
                let main_handle = app.handle().clone();
                main_win.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = main_handle.emit("app:close-requested", ());
                    }
                });
            }

            let app_handle = app.handle().clone();
            std::thread::spawn(move || {
                let manager = DatabaseManager::new(db_path, backup_dir);
                let result = manager.open_and_migrate_with_progress(|stage, progress| {
                    let state = app_handle.state::<AppState>();
                    let payload = state.set_boot_stage(stage, progress);
                    let _ = app_handle.emit("boot:progress", payload);
                });

                let state = app_handle.state::<AppState>();
                match result {
                    Ok(conn) => {
                        let payload = state.finish_boot(conn);
                        if let Ok(logs_dir) = state.with_db(|c| Ok(state.resolve_logs_dir(c))) {
                            let _ = crate::services::log_service::append_log(
                                &logs_dir,
                                "INFO",
                                "startup",
                                "Himnario Desktop iniciado y base de datos SQLite lista.",
                            );
                        }
                        let _ = app_handle.emit("boot:progress", payload);
                    }
                    Err(err) => {
                        let payload = state.fail_boot(err.to_string());
                        let _ = app_handle.emit("boot:progress", payload);
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_boot_progress,
            commands::get_setup_status,
            commands::run_initial_setup,
            commands::login_user,
            commands::logout_user,
            commands::get_active_user,
            commands::create_local_user,
            commands::list_all_users,
            commands::update_local_user,
            commands::set_church_account_password,
            commands::reset_admin_password,
            commands::regenerate_recovery_code,
            commands::update_church_config,
            commands::update_my_account,
            commands::search_songs,
            commands::get_song,
            commands::save_song,
            commands::delete_song,
            commands::restore_song,
            commands::list_song_versions,
            commands::get_song_version_snapshot,
            commands::restore_song_version,
            commands::hard_delete_song_for_license,
            commands::list_audit_events,
            commands::toggle_song_favorite,
            commands::record_song_view,
            commands::save_slide_timings,
            commands::parse_raw_lyrics,
            commands::import_migration_package,
            commands::attach_song_media,
            commands::remove_song_media,
            commands::get_media_library_usage,
            commands::open_media_library_folder,
            commands::resolve_song_media_path,
            commands::set_song_video_url,
            commands::get_default_audio_output,
            commands::list_bibles,
            commands::list_bible_books,
            commands::get_bible_chapter,
            commands::search_bible,
            commands::import_bible_json,
            commands::update_bible,
            commands::set_bible_active,
            commands::delete_bible,
            commands::list_bible_favorites,
            commands::add_bible_favorite,
            commands::remove_bible_favorite,
            commands::list_alerts,
            commands::save_alert,
            commands::delete_alert,
            commands::list_setlists,
            commands::save_setlist,
            commands::duplicate_setlist,
            commands::delete_setlist,
            commands::export_setlist_whatsapp,
            commands::export_setlist_pdf,
            commands::export_songs_pdf,
            commands::print_current_window,
            commands::list_song_types,
            commands::save_song_type,
            commands::delete_song_type,
            commands::restore_song_type,
            commands::list_music_genres,
            commands::save_music_genre,
            commands::delete_music_genre,
            commands::restore_music_genre,
            commands::list_languages,
            commands::save_language,
            commands::delete_language,
            commands::restore_language,
            commands::list_tones,
            commands::list_authors,
            commands::save_author,
            commands::delete_author,
            commands::restore_author,
            commands::list_tags,
            commands::save_tag,
            commands::delete_tag,
            commands::restore_tag,
            commands::list_song_sources,
            commands::save_song_source,
            commands::delete_song_source,
            commands::restore_song_source,
            commands::list_lyrics_api_sources,
            commands::save_lyrics_api_source,
            commands::toggle_lyrics_api_source,
            commands::delete_lyrics_api_source,
            commands::test_lyrics_api_source,
            commands::search_web_lyrics,
            commands::get_preferences,
            commands::save_preferences,
            commands::reset_preferences_to_church_default,
            commands::list_projector_styles,
            commands::save_projector_style,
            commands::delete_projector_style,
            commands::list_keyboard_shortcuts,
            commands::save_keyboard_shortcuts,
            commands::list_system_parameters,
            commands::save_system_parameters,
            commands::reset_system_parameters,
            commands::get_dashboard_stats,
            commands::record_user_activity,
            commands::get_user_daily_activity,
            commands::get_user_daily_activity_detail,
            commands::generate_ccli_report,
            commands::export_backup,
            commands::import_backup,
            commands::export_content_package,
            commands::import_content_package,
            commands::check_and_run_auto_backup,
            commands::get_auto_backup_status,
            commands::run_auto_backup_now,
            commands::open_auto_backups_folder,
            commands::get_factory_defaults_manifest,
            commands::factory_reset_system,
            commands::list_monitors,
            commands::open_projector_window,
            commands::close_projector_window,
            commands::open_stage_window,
            commands::close_stage_window,
            commands::get_display_windows_status,
            commands::broadcast_projection_state,
            commands::broadcast_scroll_sync,
            commands::start_remote_server,
            commands::stop_remote_server,
            commands::get_remote_server_status,
            commands::check_database_integrity,
            commands::write_app_log,
            commands::get_logs_info,
            commands::set_logs_directory,
            commands::open_logs_folder,
            commands::clear_old_logs,
            commands::get_sync_status,
            commands::exit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Himnario Desktop");
}
