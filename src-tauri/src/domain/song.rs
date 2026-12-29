use crate::domain::catalog::{Author, Tag};
use crate::domain::source::{SongSourceLink, SongSourceLinkInput};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSlide {
    pub uuid: String,
    pub song_uuid: String,
    pub sort_order: i64,
    pub section: String,
    pub text: String,
    pub chord_text: Option<String>,
    pub has_chords: bool,
    pub duration_seconds: Option<f64>,
    pub mix_title: Option<String>,
    pub tone: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongLocalMedia {
    pub id: i64,
    pub song_uuid: String,
    pub media_type: String,
    #[serde(default)]
    pub display_name: Option<String>,
    pub relative_path: String,
    pub original_filename: String,
    pub size_bytes: i64,
    pub sync_to_cloud: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelatedSongVersion {
    pub uuid: String,
    pub title: String,
    pub version_label: Option<String>,
    pub tone_name: Option<String>,
    pub year: Option<i64>,
    pub album: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Song {
    pub uuid: String,
    pub code: Option<String>,
    pub title: String,
    #[serde(default)]
    pub alt_title: Option<String>,
    pub song_type_uuid: Option<String>,
    pub song_type_name: Option<String>,
    #[serde(default)]
    pub music_genre_uuid: Option<String>,
    #[serde(default)]
    pub music_genre_name: Option<String>,
    pub language_uuid: Option<String>,
    pub language_name: Option<String>,
    pub tone_id: Option<i64>,
    pub tone_name: Option<String>,
    #[serde(default)]
    pub year: Option<i64>,
    #[serde(default)]
    pub album: Option<String>,
    #[serde(default)]
    pub version_label: Option<String>,
    #[serde(default)]
    pub version_group_uuid: Option<String>,
    #[serde(default)]
    pub related_versions: Vec<RelatedSongVersion>,
    pub number: Option<String>,
    pub page: Option<String>,
    pub notes: Option<String>,
    pub is_mix: bool,
    pub is_note: bool,
    pub is_draft: bool,
    pub visible: bool,
    pub editable: bool,
    pub deletable: bool,
    pub active: bool,
    pub public_domain: bool,
    pub copyright: Option<String>,
    pub ccli_song: Option<String>,
    pub video_url: Option<String>,
    pub created_by: Option<String>,
    #[serde(default)]
    pub created_by_name: Option<String>,
    pub created_at: String,
    pub modified_by: Option<String>,
    #[serde(default)]
    pub modified_by_name: Option<String>,
    pub modified_at: String,
    #[serde(default)]
    pub deleted_by_name: Option<String>,
    #[serde(default)]
    pub deleted_at: Option<String>,
    pub views: i64,
    pub version: i64,
    pub updated_at: String,
    pub sync_status: String,
    pub is_favorite: bool,
    pub authors: Vec<Author>,
    pub tags: Vec<Tag>,
    pub slides: Vec<SongSlide>,
    pub local_media: Vec<SongLocalMedia>,
    pub source_subtitle: Option<String>,
    pub cover_source_subtitle: Option<String>,
    pub sources: Vec<SongSourceLink>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSummary {
    pub uuid: String,
    pub code: Option<String>,
    pub title: String,
    #[serde(default)]
    pub alt_title: Option<String>,
    pub song_type_uuid: Option<String>,
    pub song_type_name: Option<String>,
    pub song_type_color: Option<String>,
    #[serde(default)]
    pub music_genre_uuid: Option<String>,
    #[serde(default)]
    pub music_genre_name: Option<String>,
    pub language_uuid: Option<String>,
    pub tone_id: Option<i64>,
    pub tone_name: Option<String>,
    #[serde(default)]
    pub year: Option<i64>,
    #[serde(default)]
    pub album: Option<String>,
    #[serde(default)]
    pub version_label: Option<String>,
    #[serde(default)]
    pub version_group_uuid: Option<String>,
    #[serde(default)]
    pub version_count: i64,
    pub number: Option<String>,
    pub page: Option<String>,
    pub is_mix: bool,
    pub is_note: bool,
    pub is_draft: bool,
    pub visible: bool,
    pub active: bool,
    pub views: i64,
    pub is_favorite: bool,
    #[serde(default)]
    pub has_audio: bool,
    #[serde(default)]
    pub has_video: bool,
    #[serde(default)]
    pub has_youtube: bool,
    pub authors_label: String,
    pub source_subtitle: Option<String>,
    pub tags: Vec<Tag>,
    pub deleted_at: Option<String>,
    pub deleted_by_name: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongFilter {
    pub query: Option<String>,
    /// Optional search scope: "general" (default, excludes slide lyrics), "title", "content", "type", "author", "reference", "tag"
    #[serde(default)]
    pub search_field: Option<String>,
    pub song_type_uuid: Option<String>,
    #[serde(default)]
    pub music_genre_uuid: Option<String>,
    pub language_uuid: Option<String>,
    pub tone_id: Option<i64>,
    pub tag_uuid: Option<String>,
    pub favorites_only: Option<bool>,
    pub include_drafts: Option<bool>,
    pub include_deleted: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSlideInput {
    pub uuid: Option<String>,
    pub sort_order: i64,
    pub section: String,
    pub text: String,
    pub chord_text: Option<String>,
    pub duration_seconds: Option<f64>,
    pub mix_title: Option<String>,
    pub tone: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongInput {
    pub uuid: Option<String>,
    pub code: Option<String>,
    pub title: String,
    #[serde(default)]
    pub alt_title: Option<String>,
    pub song_type_uuid: Option<String>,
    #[serde(default)]
    pub music_genre_uuid: Option<String>,
    pub language_uuid: Option<String>,
    pub tone_id: Option<i64>,
    #[serde(default)]
    pub year: Option<i64>,
    #[serde(default)]
    pub album: Option<String>,
    #[serde(default)]
    pub version_label: Option<String>,
    #[serde(default)]
    pub version_group_uuid: Option<String>,
    #[serde(default)]
    pub linked_version_song_uuid: Option<String>,
    pub number: Option<String>,
    pub page: Option<String>,
    pub notes: Option<String>,
    pub is_mix: bool,
    pub is_note: bool,
    pub is_draft: bool,
    pub visible: bool,
    pub editable: bool,
    pub deletable: bool,
    pub public_domain: bool,
    pub copyright: Option<String>,
    pub ccli_song: Option<String>,
    pub video_url: Option<String>,
    pub author_names: Vec<String>,
    pub tag_uuids: Vec<String>,
    pub slides: Vec<SongSlideInput>,
    #[serde(default)]
    pub sources: Option<Vec<SongSourceLinkInput>>,
}
