use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetlistItem {
    pub uuid: String,
    pub setlist_uuid: String,
    pub sort_order: i64,
    /// "song" | "bible" | "alert"
    pub item_type: String,
    pub song_uuid: Option<String>,
    pub song_title: String,
    pub source_subtitle: Option<String>,
    pub tone_name: Option<String>,
    pub transpose_semitones: i64,
    pub bible_code: Option<String>,
    pub bible_book_index: Option<i64>,
    pub bible_book_name: Option<String>,
    pub bible_chapter: Option<i64>,
    pub bible_verse_start: Option<i64>,
    pub bible_verse_end: Option<i64>,
    pub alert_uuid: Option<String>,
    pub alert_body: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Setlist {
    pub uuid: String,
    pub name: String,
    pub service_date: Option<String>,
    pub public_token: Option<String>,
    pub created_by: Option<String>,
    pub updated_at: String,
    pub sync_status: String,
    pub items: Vec<SetlistItem>,
}
