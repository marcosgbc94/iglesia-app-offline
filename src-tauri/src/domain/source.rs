use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSourceField {
    pub uuid: String,
    pub source_uuid: String,
    pub name: String,
    pub abbreviation: Option<String>,
    pub data_type: String,
    pub sort_order: i64,
    pub searchable: bool,
    pub show_in_list: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSourceFieldInput {
    pub uuid: Option<String>,
    pub name: String,
    #[serde(default)]
    pub abbreviation: Option<String>,
    pub data_type: String,
    pub sort_order: i64,
    pub searchable: bool,
    pub show_in_list: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSource {
    pub uuid: String,
    pub name: String,
    pub kind: String,
    pub base_url: Option<String>,
    pub active: bool,
    pub deleted: bool,
    pub song_count: i64,
    pub fields: Vec<SongSourceField>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSourceInput {
    pub uuid: Option<String>,
    pub name: String,
    pub kind: String,
    pub base_url: Option<String>,
    pub active: bool,
    pub fields: Vec<SongSourceFieldInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSourceLink {
    pub uuid: String,
    pub source_uuid: String,
    pub source_name: String,
    pub source_kind: String,
    pub source_base_url: Option<String>,
    pub is_primary: bool,
    pub values: HashMap<String, String>,
    pub display_subtitle: String,
    pub fields: Vec<SongSourceField>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongSourceLinkInput {
    pub source_uuid: String,
    pub is_primary: bool,
    pub values: HashMap<String, String>,
}
