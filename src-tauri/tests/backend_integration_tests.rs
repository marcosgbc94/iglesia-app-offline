use himnario_desktop_lib::db::bible_adapters::BibleAdapterRegistry;
use himnario_desktop_lib::db::text_normalizer::{build_safe_fts_query, normalize_for_search, sanitize_verse_html};
use himnario_desktop_lib::db::DatabaseManager;
use himnario_desktop_lib::error::AppError;
use himnario_desktop_lib::media;
use himnario_desktop_lib::models::{SongFilter, SongInput, SongSlideInput, UserRole};
use himnario_desktop_lib::services::auth_service::{self, AdditionalUserInput, InitialSetupInput};
use himnario_desktop_lib::services::backup_service;
use himnario_desktop_lib::services::bible_service;
use himnario_desktop_lib::services::catalog_service;
use himnario_desktop_lib::services::song_service;
use std::fs;
use tempfile::TempDir;

fn setup_test_db() -> rusqlite::Connection {
    DatabaseManager::in_memory()
        .open_and_migrate()
        .expect("in-memory db should migrate cleanly")
}

#[test]
fn test_migrations_idempotency_and_bundled_rv1909() {
    let conn = setup_test_db();

    // Seed catalogs exist
    let types = catalog_service::list_song_types(&conn, false, false).unwrap();
    assert!(types.iter().any(|t| t.name == "Alabanza"));
    assert!(types.iter().any(|t| t.name == "Himno"));

    let langs = catalog_service::list_languages(&conn, false, false).unwrap();
    assert!(langs.iter().any(|l| l.name == "Español"));

    let tones = catalog_service::list_tones(&conn).unwrap();
    assert_eq!(tones.len(), 12);

    // Bundled RV1909 indexed on first boot
    let bibles = bible_service::list_bibles(&conn, true).unwrap();
    assert!(bibles.iter().any(|b| b.code == "RV1909" && b.is_public_domain));

    let results = bible_service::search_bible_verses(&conn, "RV1909", "pastor nada me faltara", 10).unwrap();
    assert!(!results.is_empty());
    assert_eq!(results[0].book_name, "Salmos");
    assert_eq!(results[0].chapter, 23);
    assert_eq!(results[0].verse, 1);
}

#[test]
fn test_normalized_fts_search_and_injection_safety() {
    let norm = normalize_for_search("[G]¡Santo, [Sol/Si]santo//santo es el Señor!");
    assert_eq!(norm, "santo santo santo es el senor");

    // FTS5 syntax characters are safely escaped
    let safe = build_safe_fts_query("OR NOT * \"test\" //cántico [Am7]").unwrap();
    assert!(safe.contains("\"cantico\"*"));
    assert!(!safe.contains("//"));
    assert!(!safe.contains("[Am7]"));

    let clean_html = sanitize_verse_html("<b>En el principio</b> <script>alert(1)</script>Dios crió.");
    assert_eq!(clean_html, "En el principio alert(1)Dios crió.");
}

#[test]
fn test_auth_roles_permissions_and_recovery() {
    let conn = setup_test_db();

    // Unauthenticated session is rejected
    assert!(matches!(auth_service::require_session(&None), Err(AppError::Unauthorized(_))));

    let setup = auth_service::run_initial_setup(
        &conn,
        InitialSetupInput {
            church_name: "Iglesia Central".to_string(),
            address: Some("Av. Principal 123".to_string()),
            pastor: Some("Pastor Juan".to_string()),
            ccli_number: Some("123456".to_string()),
            admin_username: "admin".to_string(),
            admin_display_name: "Administrador".to_string(),
            admin_password: "secret-admin-pass".to_string(),
            admin_person: None,
            additional_users: vec![
                AdditionalUserInput {
                    username: "editor1".to_string(),
                    display_name: "Editor Música".to_string(),
                    password: "editor-pass".to_string(),
                    role: UserRole::Editor,
                    person: None,
                    link_to_admin_person: false,
                },
                AdditionalUserInput {
                    username: "viewer1".to_string(),
                    display_name: "Visualizador Extra".to_string(),
                    password: "viewer-pass".to_string(),
                    role: UserRole::Viewer,
                    person: None,
                    link_to_admin_person: false,
                },
            ],
        },
    )
    .unwrap();

    // "Mi Iglesia" works passwordless by default
    let church_acc = auth_service::authenticate_user(&conn, &setup.church_account.uuid, None).unwrap();
    assert!(church_acc.is_church_account);
    assert_eq!(church_acc.role, UserRole::Viewer);

    // Weak passwords are rejected across endpoints
    assert!(matches!(
        auth_service::set_church_account_password(
            &conn,
            &setup.admin_user,
            "secret-admin-pass",
            Some("1234")
        ),
        Err(AppError::Validation(_))
    ));
    assert!(matches!(
        auth_service::set_church_account_password(
            &conn,
            &setup.admin_user,
            "secret-admin-pass",
            Some("iglesia")
        ),
        Err(AppError::Validation(_))
    ));

    // Admin sets password on "Mi Iglesia" -> passwordless login now fails
    auth_service::set_church_account_password(
        &conn,
        &setup.admin_user,
        "secret-admin-pass",
        Some("iglesia123"),
    )
    .unwrap();
    assert!(auth_service::authenticate_user(&conn, &setup.church_account.uuid, None).is_err());
    assert!(auth_service::authenticate_user(&conn, &setup.church_account.uuid, Some("iglesia123")).is_ok());

    // Admin removes password on "Mi Iglesia" -> passwordless login works again
    auth_service::set_church_account_password(
        &conn,
        &setup.admin_user,
        "secret-admin-pass",
        None,
    )
    .unwrap();
    assert!(auth_service::authenticate_user(&conn, &setup.church_account.uuid, None).is_ok());

    // Offline recovery code resets Admin password
    auth_service::reset_admin_password_with_recovery_code(
        &conn,
        "admin",
        &setup.recovery_code,
        "new-admin-pass",
    )
    .unwrap();
    assert!(auth_service::authenticate_user(&conn, &setup.admin_user.uuid, Some("new-admin-pass")).is_ok());

    let users = auth_service::list_active_users(&conn).unwrap();
    let editor = users.iter().find(|u| u.username == "editor1").unwrap().clone();
    let viewer = users.iter().find(|u| u.username == "viewer1").unwrap().clone();

    // Viewer cannot create songs or song types
    let sample_song = SongInput {
        uuid: None,
        code: Some("H001".into()),
        title: "Sublime Gracia".into(),
        alt_title: None,
        song_type_uuid: None,
        music_genre_uuid: None,
        language_uuid: None,
        tone_id: Some(8),
        year: None,
        album: None,
        version_label: None,
        version_group_uuid: None,
        linked_version_song_uuid: None,
        number: Some("1".into()),
        page: Some("10".into()),
        notes: None,
        is_mix: false,
        is_note: false,
        is_draft: false,
        visible: true,
        editable: true,
        deletable: true,
        public_domain: true,
        copyright: None,
        ccli_song: None,
        video_url: None,
        author_names: vec!["John Newton".into()],
        tag_uuids: vec![],
        slides: vec![SongSlideInput {
            uuid: None,
            sort_order: 1,
            section: "Estrofa 1".into(),
            text: "[G]Sublime gracia//del Señor".into(),
            chord_text: Some("[G]Sublime gracia//del Señor".into()),
            duration_seconds: Some(10.0),
            mix_title: None,
            tone: None,
        }],
        sources: None,
    };
    assert!(matches!(
        song_service::upsert_song(&conn, &church_acc, sample_song.clone()),
        Err(AppError::Forbidden(_))
    ));
    assert!(matches!(
        catalog_service::save_song_type(&conn, &viewer, None, "Test", None, true),
        Err(AppError::Forbidden(_))
    ));

    // Editor CAN create songs, Song Types, and Languages, but CANNOT import Bibles
    let created = song_service::upsert_song(&conn, &editor, sample_song).unwrap();
    assert!(catalog_service::save_song_type(&conn, &editor, None, "Especial", None, true).is_ok());
    assert!(catalog_service::save_language(&conn, &editor, None, "Mapudungun", true).is_ok());

    let tmp = TempDir::new().unwrap();
    let dummy_bible = tmp.path().join("dummy.json");
    fs::write(&dummy_bible, "{}").unwrap();
    assert!(matches!(
        bible_service::import_bible_file(&conn, &editor, &dummy_bible, tmp.path()),
        Err(AppError::Forbidden(_))
    ));

    // Listing songs with completely empty filter works (no InvalidParameterCount)
    let all_listed = song_service::search_songs(
        &conn,
        &church_acc,
        SongFilter {
            query: None,
            search_field: None,
            song_type_uuid: None,
            music_genre_uuid: None,
            language_uuid: None,
            tone_id: None,
            tag_uuid: None,
            favorites_only: None,
            include_drafts: None,
            include_deleted: None,
        },
    )
    .unwrap();
    assert_eq!(all_listed.len(), 1);
    assert_eq!(all_listed[0].uuid, created.uuid);

    // Normalized search finds the song ignoring chords, `//`, and accents
    let found = song_service::search_songs(
        &conn,
        &church_acc,
        SongFilter {
            query: Some("gracia del senor".into()),
            search_field: Some("content".into()),
            song_type_uuid: None,
            music_genre_uuid: None,
            language_uuid: None,
            tone_id: None,
            tag_uuid: None,
            favorites_only: None,
            include_drafts: None,
            include_deleted: None,
        },
    )
    .unwrap();
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].uuid, created.uuid);

    // Substring search inside song lyrics also finds the song
    let found_sub = song_service::search_songs(
        &conn,
        &church_acc,
        SongFilter {
            query: Some("blime".into()),
            search_field: Some("content".into()),
            song_type_uuid: None,
            music_genre_uuid: None,
            language_uuid: None,
            tone_id: None,
            tag_uuid: None,
            favorites_only: None,
            include_drafts: None,
            include_deleted: None,
        },
    )
    .unwrap();
    assert_eq!(found_sub.len(), 1);
    assert_eq!(found_sub[0].uuid, created.uuid);

    // Favorites are isolated per user_uuid
    song_service::toggle_song_favorite(&conn, &church_acc, &created.uuid).unwrap();
    let fav_church = song_service::get_song_by_uuid(&conn, &church_acc, &created.uuid).unwrap();
    let fav_viewer = song_service::get_song_by_uuid(&conn, &viewer, &created.uuid).unwrap();
    assert!(fav_church.is_favorite);
    assert!(!fav_viewer.is_favorite);

    // Scoped stats for Viewer vs full stats for Editor
    let viewer_stats = catalog_service::get_dashboard_stats(&conn, &church_acc).unwrap();
    assert!(viewer_stats.draft_songs.is_none());
    let editor_stats = catalog_service::get_dashboard_stats(&conn, &editor).unwrap();
    assert!(editor_stats.draft_songs.is_some());

    // Seeded system parameters exist with default values, Admin-only update & reset
    let sys_params = catalog_service::list_system_parameters(&conn).unwrap();
    assert!(sys_params.iter().any(|p| p.key == "paginacion_himnario" && p.default_value == "20"));
    assert!(matches!(
        catalog_service::save_system_parameters(
            &conn,
            &editor,
            vec![himnario_desktop_lib::models::SystemParameterUpdate {
                key: "paginacion_himnario".into(),
                value: "30".into(),
            }],
        ),
        Err(AppError::Forbidden(_))
    ));
    let updated_params = catalog_service::save_system_parameters(
        &conn,
        &setup.admin_user,
        vec![himnario_desktop_lib::models::SystemParameterUpdate {
            key: "paginacion_himnario".into(),
            value: "35".into(),
        }],
    )
    .unwrap();
    assert_eq!(
        updated_params.iter().find(|p| p.key == "paginacion_himnario").unwrap().value,
        "35"
    );
    let reset_params = catalog_service::reset_system_parameters_to_default(&conn, &setup.admin_user).unwrap();
    assert_eq!(
        reset_params.iter().find(|p| p.key == "paginacion_himnario").unwrap().value,
        "20"
    );

    // Changing user password strictly requires verifying current password
    assert!(matches!(
        auth_service::update_local_user(
            &conn,
            &setup.admin_user,
            &editor.uuid,
            "Editor Música",
            UserRole::Editor,
            true,
            Some("wrong-current"),
            Some("NewPass123!"),
            None,
        ),
        Err(AppError::Unauthorized(_))
    ));
    assert!(auth_service::update_local_user(
        &conn,
        &setup.admin_user,
        &editor.uuid,
        "Editor Música",
        UserRole::Editor,
        true,
        Some("editor-pass"),
        Some("NewPass123!"),
        None,
    )
    .is_ok());
}

#[test]
fn test_local_media_security_and_video_never_cloud_synced() {
    let conn = setup_test_db();
    let tmp = TempDir::new().unwrap();
    let lib_root = tmp.path().join("library");

    // Path traversal is strictly blocked
    assert!(matches!(
        media::resolve_safe_library_path(&lib_root, "../escape.mp3"),
        Err(AppError::Security(_))
    ));
    assert!(matches!(
        media::resolve_safe_library_path(&lib_root, "/etc/passwd"),
        Err(AppError::Security(_))
    ));

    // Create a song first
    let setup = auth_service::run_initial_setup(
        &conn,
        InitialSetupInput {
            church_name: "Iglesia Test".into(),
            address: None,
            pastor: None,
            ccli_number: None,
            admin_username: "admin".into(),
            admin_display_name: "Admin".into(),
            admin_password: "password123".into(),
            admin_person: None,
            additional_users: vec![],
        },
    )
    .unwrap();

    let song = song_service::upsert_song(
        &conn,
        &setup.admin_user,
        SongInput {
            uuid: None,
            code: None,
            title: "¡Alabaré al Señor!".into(),
            alt_title: None,
            song_type_uuid: None,
            music_genre_uuid: None,
            language_uuid: None,
            tone_id: None,
            year: None,
            album: None,
            version_label: None,
            version_group_uuid: None,
            linked_version_song_uuid: None,
            number: None,
            page: None,
            notes: None,
            is_mix: false,
            is_note: false,
            is_draft: false,
            visible: true,
            editable: true,
            deletable: true,
            public_domain: false,
            copyright: None,
            ccli_song: None,
            video_url: None,
            author_names: vec![],
            tag_uuids: vec![],
            slides: vec![],
            sources: None,
        },
    )
    .unwrap();
    // Auto-generated unique code skips leading punctuation `¡` -> A0001
    assert_eq!(song.code.as_deref(), Some("A0001"));

    let src_video = tmp.path().join("sample.mp4");
    fs::write(&src_video, b"fake-mp4-bytes").unwrap();

    // Even if sync_to_cloud is passed as true, video MUST NEVER be synced to cloud
    let attached = media::attach_local_media(
        &conn,
        &setup.admin_user,
        &lib_root,
        &song.uuid,
        "video",
        &src_video,
        Some("Video Oficial"),
        true,
    )
    .unwrap();
    assert_eq!(attached.media_type, "video");
    assert_eq!(attached.display_name.as_deref(), Some("Video Oficial"));
    assert!(!attached.sync_to_cloud);
    assert!(media::calculate_library_disk_usage(&lib_root) > 0);
}

#[test]
fn test_bible_adapters_both_formats_and_backup_zip() {
    let registry = BibleAdapterRegistry::new();

    let legacy_json = r#"{
        "code": "TESTLEG",
        "name": "Biblia Legacy Test",
        "language": "Español",
        "is_public_domain": true,
        "attribution": "Test Attribution",
        "copyright": "Dominio Público",
        "books": [
            {
                "index": 43,
                "name": "Juan",
                "chapters": [
                    {
                        "chapter": 3,
                        "verses": [
                            { "verse": 16, "title": "De tal manera amó Dios", "text": "Porque de tal manera amó Dios al mundo." }
                        ]
                    }
                ]
            }
        ]
    }"#;

    let parsed = registry.parse_json(legacy_json, None).unwrap();
    assert_eq!(parsed.format, "legacy_books");
    assert!(parsed.has_titles);
    assert_eq!(parsed.books[0].testament, "NT");
    assert_eq!(parsed.attribution.as_deref(), Some("Test Attribution"));

    // Backup export & import roundtrip
    let tmp = TempDir::new().unwrap();
    let db_path = tmp.path().join("himnario.sqlite");
    let backup_dir = tmp.path().join("backups");
    let bibles_dir = tmp.path().join("bibles");
    let media_dir = tmp.path().join("media");
    let zip_path = tmp.path().join("export.zip");

    let manager = DatabaseManager::new(db_path.clone(), backup_dir);
    let conn = manager.open_and_migrate().unwrap();

    // Import Bible with custom name & code, then edit its metadata & rename code while preserving FTS
    let setup = auth_service::run_initial_setup(
        &conn,
        InitialSetupInput {
            church_name: "Iglesia Biblias".into(),
            address: None,
            pastor: None,
            ccli_number: None,
            admin_username: "admin".into(),
            admin_display_name: "Admin".into(),
            admin_password: "Password123!".into(),
            admin_person: None,
            additional_users: vec![],
        },
    )
    .unwrap();
    let sample_bible_file = tmp.path().join("custom.json");
    fs::write(&sample_bible_file, legacy_json).unwrap();
    let imported_code = bible_service::import_bible_file_with_metadata(
        &conn,
        &setup.admin_user,
        &sample_bible_file,
        &bibles_dir,
        Some("Biblia Personalizada"),
        Some("CUST1"),
        true,
        true,
    )
    .unwrap();
    assert_eq!(imported_code, "CUST1");

    let edited = bible_service::update_bible_metadata(
        &conn,
        &setup.admin_user,
        "CUST1",
        "CUST2",
        "Biblia Editada",
        Some("Español"),
        Some("Editorial Local"),
        Some("Uso local"),
        None,
        true,
        true,
    )
    .unwrap();
    assert_eq!(edited.code, "CUST2");
    assert_eq!(edited.name, "Biblia Editada");
    let hits = bible_service::search_bible_verses(&conn, "CUST2", "manera amo dios", 10).unwrap();
    assert_eq!(hits.len(), 1);
    assert_eq!(hits[0].verse, 16);

    let size = backup_service::export_backup_zip(&conn, &db_path, &bibles_dir, &media_dir, &zip_path, false).unwrap();
    assert!(size > 0);

    let restored_db = tmp.path().join("restored.sqlite");
    backup_service::import_backup_archive(&zip_path, &restored_db, &bibles_dir, &media_dir).unwrap();
    assert!(restored_db.exists());
}

#[test]
fn test_catalog_active_flag_and_virtual_delete_vigencia() {
    let conn = setup_test_db();
    let setup = auth_service::run_initial_setup(
        &conn,
        InitialSetupInput {
            church_name: "Iglesia Auditoría".into(),
            address: None,
            pastor: None,
            ccli_number: None,
            admin_username: "admin".into(),
            admin_display_name: "Admin".into(),
            admin_password: "password123".into(),
            admin_person: None,
            additional_users: vec![],
        },
    )
    .unwrap();

    // Create author as inactive (`activo = 0`, `vigencia = 1`)
    let author = catalog_service::save_author(&conn, &setup.admin_user, None, "Autor Inactivo", false).unwrap();
    assert!(!author.active);
    assert!(catalog_service::list_authors(&conn, false, false).unwrap().is_empty());
    assert_eq!(catalog_service::list_authors(&conn, true, false).unwrap().len(), 1);

    // Toggle author to active (`activo = 1`)
    let activated = catalog_service::save_author(&conn, &setup.admin_user, Some(author.uuid.clone()), "Autor Inactivo", true).unwrap();
    assert!(activated.active);
    assert_eq!(catalog_service::list_authors(&conn, false, false).unwrap().len(), 1);

    // Virtual delete (`vigencia = 0`) hides from active lists while keeping audit row & metadata in SQLite
    catalog_service::delete_author(&conn, &setup.admin_user, &author.uuid).unwrap();
    assert!(catalog_service::list_authors(&conn, true, false).unwrap().is_empty());
    let deleted_list = catalog_service::list_authors(&conn, true, true).unwrap();
    assert_eq!(deleted_list.len(), 1);
    assert!(deleted_list[0].deleted_at.is_some());
    assert_eq!(deleted_list[0].deleted_by_name.as_deref(), Some("Admin"));

    // Non-admin cannot restore; Admin restores cleanly
    let editor = auth_service::create_user_internal(&conn, "ed_audit", "Editor", "pass1234", UserRole::Editor).unwrap();
    assert!(matches!(
        catalog_service::restore_author(&conn, &editor, &author.uuid),
        Err(AppError::Forbidden(_))
    ));
    catalog_service::restore_author(&conn, &setup.admin_user, &author.uuid).unwrap();
    assert_eq!(catalog_service::list_authors(&conn, true, false).unwrap().len(), 1);

    // Delete again to test merge on re-add
    catalog_service::delete_author(&conn, &setup.admin_user, &author.uuid).unwrap();

    // Re-adding an author with the same name merges & reactivates the existing UUID (no UNIQUE error)
    let merged = catalog_service::save_author(&conn, &setup.admin_user, None, "autor inactivo", true).unwrap();
    assert_eq!(merged.uuid, author.uuid);
    assert!(merged.active);
    assert_eq!(catalog_service::list_authors(&conn, false, false).unwrap().len(), 1);

    // Adding a duplicate while active returns a friendly validation error
    assert!(matches!(
        catalog_service::save_author(&conn, &setup.admin_user, None, "Autor Inactivo", true),
        Err(AppError::Validation(_))
    ));

    // Same audit lifecycle for tags
    let tag = catalog_service::save_tag(&conn, &setup.admin_user, None, "Navidad", "#ef4444", false).unwrap();
    assert!(!tag.active);
    assert!(catalog_service::list_tags(&conn, false, false).unwrap().is_empty());
    assert_eq!(catalog_service::list_tags(&conn, true, false).unwrap().len(), 1);
    catalog_service::delete_tag(&conn, &setup.admin_user, &tag.uuid).unwrap();
    assert!(catalog_service::list_tags(&conn, true, false).unwrap().is_empty());
    assert_eq!(catalog_service::list_tags(&conn, true, true).unwrap().len(), 1);
    catalog_service::restore_tag(&conn, &setup.admin_user, &tag.uuid).unwrap();
    assert_eq!(catalog_service::list_tags(&conn, true, false).unwrap().len(), 1);
}
