use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BibleVersion {
    pub code: String,
    pub name: String,
    pub language_name: String,
    pub local_json_path: Option<String>,
    pub format: String,
    pub has_titles: bool,
    pub is_public_domain: bool,
    pub license_type: String,
    pub certification_accepted: bool,
    pub certified_at: Option<String>,
    pub certified_by_name: Option<String>,
    pub attribution: Option<String>,
    pub copyright_notice: Option<String>,
    pub color: Option<String>,
    pub is_default: bool,
    pub active: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BibleBook {
    pub id: i64,
    pub bible_code: String,
    pub book_index: i64,
    pub name: String,
    pub testament: String,
    pub total_chapters: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BibleVerse {
    pub id: i64,
    pub bible_code: String,
    pub book_index: i64,
    pub book_name: String,
    pub chapter: i64,
    pub verse: i64,
    pub section_title: Option<String>,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BibleFavorite {
    pub uuid: String,
    pub user_uuid: String,
    pub bible_code: String,
    pub book_index: i64,
    pub book_name: String,
    pub chapter_index: i64,
    pub chapter: i64,
    pub verse_index: i64,
    pub verse: i64,
    pub excerpt: String,
    pub created_at: String,
}
