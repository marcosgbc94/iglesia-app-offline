use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetlistItem {
    pub uuid: String,
    pub setlist_uuid: String,
    pub sort_order: i64,
    pub song_uuid: String,
    pub song_title: String,
    pub tone_name: Option<String>,
    pub transpose_semitones: i64,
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
