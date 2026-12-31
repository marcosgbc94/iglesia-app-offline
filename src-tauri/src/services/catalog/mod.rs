pub mod generic_catalog;
pub mod parameters;
pub mod preferences;
pub mod stats;

pub use parameters::{
    list_system_parameters, reset_system_parameters_to_default, save_system_parameters,
};
pub use preferences::{
    create_background_asset, delete_background_asset, delete_projector_style,
    ensure_background_assets_table, get_effective_preferences, list_background_assets,
    list_keyboard_shortcuts, list_projector_styles, reset_preferences_to_church_default,
    save_keyboard_shortcuts, save_preferences, save_projector_style,
};
pub use stats::{
    ensure_user_activity_table, generate_ccli_report, get_dashboard_stats,
    get_service_emitted_activity, get_user_daily_activity, get_user_daily_activity_detail,
    record_user_activity, CcliReport, CcliReportRow, DailyActivityDetail, ServiceActivityItem,
    ServiceEmittedActivity, UserDailyActivityStats,
};

use crate::domain::{Author, Language, MusicGenre, SongType, Tag, Tone, User};
use crate::error::AppResult;
use generic_catalog::{
    list_records, restore_record, save_record, soft_delete_record, CatalogRecord, AUTHORS_SPEC,
    LANGUAGES_SPEC, MUSIC_GENRES_SPEC, SONG_TYPES_SPEC, TAGS_SPEC,
};
use rusqlite::Connection;

impl From<CatalogRecord> for SongType {
    fn from(r: CatalogRecord) -> Self {
        Self {
            uuid: r.uuid,
            name: r.name,
            color: r.color.unwrap_or_else(|| "#3b82f6".to_string()),
            active: r.active,
            song_count: r.song_count,
            deleted_at: r.deleted_at,
            deleted_by_name: r.deleted_by_name,
            updated_at: r.updated_at,
        }
    }
}

impl From<CatalogRecord> for Language {
    fn from(r: CatalogRecord) -> Self {
        Self {
            uuid: r.uuid,
            name: r.name,
            active: r.active,
            song_count: r.song_count,
            deleted_at: r.deleted_at,
            deleted_by_name: r.deleted_by_name,
            updated_at: r.updated_at,
        }
    }
}

impl From<CatalogRecord> for Author {
    fn from(r: CatalogRecord) -> Self {
        Self {
            uuid: r.uuid,
            name: r.name,
            active: r.active,
            song_count: r.song_count,
            deleted_at: r.deleted_at,
            deleted_by_name: r.deleted_by_name,
            updated_at: r.updated_at,
        }
    }
}

impl From<CatalogRecord> for Tag {
    fn from(r: CatalogRecord) -> Self {
        Self {
            uuid: r.uuid,
            name: r.name,
            color: r.color.unwrap_or_else(|| "#3b82f6".to_string()),
            active: r.active,
            song_count: r.song_count,
            deleted_at: r.deleted_at,
            deleted_by_name: r.deleted_by_name,
            updated_at: r.updated_at,
        }
    }
}

impl From<CatalogRecord> for MusicGenre {
    fn from(r: CatalogRecord) -> Self {
        Self {
            uuid: r.uuid,
            name: r.name,
            active: r.active,
            song_count: r.song_count,
            deleted_at: r.deleted_at,
            deleted_by_name: r.deleted_by_name,
            updated_at: r.updated_at,
        }
    }
}

pub fn list_music_genres(
    conn: &Connection,
    include_inactive: bool,
    deleted_only: bool,
) -> AppResult<Vec<MusicGenre>> {
    Ok(
        list_records(conn, &MUSIC_GENRES_SPEC, include_inactive, deleted_only)?
            .into_iter()
            .map(Into::into)
            .collect(),
    )
}

pub fn save_music_genre(
    conn: &Connection,
    actor: &User,
    uuid: Option<String>,
    name: &str,
    active: bool,
) -> AppResult<MusicGenre> {
    save_record(conn, actor, &MUSIC_GENRES_SPEC, uuid, name, None, active).map(Into::into)
}

pub fn delete_music_genre(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    soft_delete_record(conn, actor, &MUSIC_GENRES_SPEC, uuid)
}

pub fn restore_music_genre(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    restore_record(conn, actor, &MUSIC_GENRES_SPEC, uuid)
}

pub fn list_song_types(
    conn: &Connection,
    include_inactive: bool,
    deleted_only: bool,
) -> AppResult<Vec<SongType>> {
    Ok(list_records(conn, &SONG_TYPES_SPEC, include_inactive, deleted_only)?
        .into_iter()
        .map(Into::into)
        .collect())
}

pub fn save_song_type(
    conn: &Connection,
    actor: &User,
    uuid: Option<String>,
    name: &str,
    color: Option<&str>,
    active: bool,
) -> AppResult<SongType> {
    save_record(conn, actor, &SONG_TYPES_SPEC, uuid, name, color, active).map(Into::into)
}

pub fn delete_song_type(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    soft_delete_record(conn, actor, &SONG_TYPES_SPEC, uuid)
}

pub fn restore_song_type(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    restore_record(conn, actor, &SONG_TYPES_SPEC, uuid)
}

pub fn list_languages(
    conn: &Connection,
    include_inactive: bool,
    deleted_only: bool,
) -> AppResult<Vec<Language>> {
    Ok(list_records(conn, &LANGUAGES_SPEC, include_inactive, deleted_only)?
        .into_iter()
        .map(Into::into)
        .collect())
}

pub fn save_language(
    conn: &Connection,
    actor: &User,
    uuid: Option<String>,
    name: &str,
    active: bool,
) -> AppResult<Language> {
    save_record(conn, actor, &LANGUAGES_SPEC, uuid, name, None, active).map(Into::into)
}

pub fn delete_language(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    soft_delete_record(conn, actor, &LANGUAGES_SPEC, uuid)
}

pub fn restore_language(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    restore_record(conn, actor, &LANGUAGES_SPEC, uuid)
}

pub fn list_tones(conn: &Connection) -> AppResult<Vec<Tone>> {
    let mut stmt = conn.prepare(
        "SELECT id, nombre, orden, activo FROM tonos WHERE activo = 1 ORDER BY orden ASC",
    )?;
    let list = stmt
        .query_map([], |row| {
            Ok(Tone {
                id: row.get(0)?,
                name: row.get(1)?,
                sort_order: row.get(2)?,
                active: row.get::<_, i64>(3)? != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn list_authors(
    conn: &Connection,
    include_inactive: bool,
    deleted_only: bool,
) -> AppResult<Vec<Author>> {
    Ok(list_records(conn, &AUTHORS_SPEC, include_inactive, deleted_only)?
        .into_iter()
        .map(Into::into)
        .collect())
}

pub fn save_author(
    conn: &Connection,
    actor: &User,
    uuid: Option<String>,
    name: &str,
    active: bool,
) -> AppResult<Author> {
    save_record(conn, actor, &AUTHORS_SPEC, uuid, name, None, active).map(Into::into)
}

pub fn delete_author(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    soft_delete_record(conn, actor, &AUTHORS_SPEC, uuid)
}

pub fn restore_author(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    restore_record(conn, actor, &AUTHORS_SPEC, uuid)
}

pub fn list_tags(
    conn: &Connection,
    include_inactive: bool,
    deleted_only: bool,
) -> AppResult<Vec<Tag>> {
    Ok(list_records(conn, &TAGS_SPEC, include_inactive, deleted_only)?
        .into_iter()
        .map(Into::into)
        .collect())
}

pub fn save_tag(
    conn: &Connection,
    actor: &User,
    uuid: Option<String>,
    name: &str,
    color: &str,
    active: bool,
) -> AppResult<Tag> {
    save_record(conn, actor, &TAGS_SPEC, uuid, name, Some(color), active).map(Into::into)
}

pub fn delete_tag(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    soft_delete_record(conn, actor, &TAGS_SPEC, uuid)
}

pub fn restore_tag(conn: &Connection, actor: &User, uuid: &str) -> AppResult<()> {
    restore_record(conn, actor, &TAGS_SPEC, uuid)
}
