pub mod code_generator;
pub mod crud;
pub mod fts;
pub mod lyrics_parser;

pub use code_generator::{
    backfill_missing_song_codes, extract_title_initial_letter, generate_unique_song_code,
};
pub use crud::{
    get_song_by_uuid, get_song_version_snapshot, hard_delete_song_for_license, list_song_versions,
    record_song_view, restore_song, restore_song_version, save_slide_timings, search_songs,
    soft_delete_song, toggle_song_favorite, upsert_song, SongVersionSummary,
};
pub use fts::rebuild_song_fts;
pub use lyrics_parser::{import_migration_package_json, parse_lyrics_to_slides};
