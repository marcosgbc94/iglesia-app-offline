use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongType {
    pub uuid: String,
    pub name: String,
    pub color: String,
    pub active: bool,
    pub song_count: i64,
    pub deleted_at: Option<String>,
    pub deleted_by_name: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Language {
    pub uuid: String,
    pub name: String,
    pub active: bool,
    pub song_count: i64,
    pub deleted_at: Option<String>,
    pub deleted_by_name: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Tone {
    pub id: i64,
    pub name: String,
    pub sort_order: i64,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Author {
    pub uuid: String,
    pub name: String,
    pub active: bool,
    pub song_count: i64,
    pub deleted_at: Option<String>,
    pub deleted_by_name: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub uuid: String,
    pub name: String,
    pub color: String,
    pub active: bool,
    pub song_count: i64,
    pub deleted_at: Option<String>,
    pub deleted_by_name: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicGenre {
    pub uuid: String,
    pub name: String,
    pub active: bool,
    pub song_count: i64,
    pub deleted_at: Option<String>,
    pub deleted_by_name: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectorPreferences {
    pub user_uuid: String,
    pub is_church_default: bool,
    pub ui_theme: String,
    pub background_color: String,
    pub text_color: String,
    pub accent_color: String,
    pub font_family: String,
    pub song_base_font_size: i64,
    pub bible_base_font_size: i64,
    pub bold: bool,
    pub shadow_enabled: bool,
    pub shadow_color: String,
    pub stroke_enabled: bool,
    pub stroke_color: String,
    pub stroke_width: i64,
    pub autoplay_seconds: i64,
    pub loop_enabled: bool,
    pub show_slide_counter: bool,
    pub show_credits: bool,
    pub hymnal_overflow_mode: String,
    pub bible_overflow_mode: String,
    pub hymnal_word_wrap: bool,
    pub background_type: String,
    pub background_path: Option<String>,
    pub background_overlay_color: String,
    pub background_overlay_opacity: f64,
    pub background_blur: i64,
    pub screensaver_type: String,
    pub screensaver_path: Option<String>,
    pub local_media_dir: Option<String>,
    pub projector_monitor: Option<String>,
    pub stage_monitor: Option<String>,
    pub auto_lock_minutes: i64,
    pub live_bar_style: String,
    pub internal_style_json: Option<String>,
    pub stage_style_json: Option<String>,
    pub updated_at: String,
}

impl ProjectorPreferences {
    pub fn default_for(user_uuid: &str, is_church_default: bool) -> Self {
        Self {
            user_uuid: user_uuid.to_string(),
            is_church_default,
            ui_theme: "system".to_string(),
            background_color: "#090d16".to_string(),
            text_color: "#ffffff".to_string(),
            accent_color: "#f59e0b".to_string(),
            font_family: "Montserrat".to_string(),
            song_base_font_size: 56,
            bible_base_font_size: 46,
            bold: true,
            shadow_enabled: true,
            shadow_color: "#000000".to_string(),
            stroke_enabled: false,
            stroke_color: "#000000".to_string(),
            stroke_width: 2,
            autoplay_seconds: 8,
            loop_enabled: false,
            show_slide_counter: true,
            show_credits: true,
            hymnal_overflow_mode: "auto_fit".to_string(),
            bible_overflow_mode: "auto_paginate".to_string(),
            hymnal_word_wrap: true,
            background_type: "solid".to_string(),
            background_path: None,
            background_overlay_color: "#000000".to_string(),
            background_overlay_opacity: 0.35,
            background_blur: 0,
            screensaver_type: "solid".to_string(),
            screensaver_path: None,
            local_media_dir: None,
            projector_monitor: None,
            stage_monitor: None,
            auto_lock_minutes: 0,
            live_bar_style: "blue_glass".to_string(),
            internal_style_json: None,
            stage_style_json: None,
            updated_at: chrono::Utc::now().to_rfc3339(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyboardShortcut {
    pub action: String,
    pub shortcut: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectorStylePreset {
    pub uuid: String,
    pub user_uuid: String,
    pub name: String,
    pub background_color: String,
    pub text_color: String,
    pub accent_color: String,
    pub font_family: String,
    pub song_base_font_size: i64,
    pub bible_base_font_size: i64,
    pub bold: bool,
    pub shadow_enabled: bool,
    pub shadow_color: String,
    pub stroke_enabled: bool,
    pub stroke_color: String,
    pub stroke_width: i64,
    pub background_type: String,
    pub background_path: Option<String>,
    pub background_overlay_opacity: f64,
    pub background_blur: i64,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectorStyleInput {
    pub uuid: Option<String>,
    pub name: String,
    pub background_color: String,
    pub text_color: String,
    pub accent_color: String,
    pub font_family: String,
    pub song_base_font_size: i64,
    pub bible_base_font_size: i64,
    pub bold: bool,
    pub shadow_enabled: bool,
    pub shadow_color: String,
    pub stroke_enabled: bool,
    pub stroke_color: String,
    pub stroke_width: i64,
    pub background_type: String,
    pub background_path: Option<String>,
    pub background_overlay_opacity: f64,
    pub background_blur: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundAsset {
    pub uuid: String,
    pub user_uuid: String,
    pub name: String,
    pub kind: String,
    pub file_path: String,
    pub relative_path: String,
    pub is_system: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemParameter {
    pub key: String,
    pub category: String,
    pub name: String,
    pub description: String,
    pub value_type: String,
    pub value: String,
    pub default_value: String,
    pub options_json: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemParameterUpdate {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardStats {
    pub total_songs: i64,
    pub total_song_types: i64,
    pub total_authors: i64,
    pub total_tags: i64,
    pub total_views: i64,
    pub total_slides: i64,
    pub songs_with_chords: i64,
    pub songs_with_media: i64,
    pub mix_songs: i64,
    pub note_songs: i64,
    pub total_bibles: i64,
    pub public_domain_bibles: i64,
    pub licensed_bibles: i64,
    pub total_bible_favorites: i64,
    pub total_song_favorites: i64,
    pub total_alerts: i64,
    pub total_custom_styles: i64,
    pub total_languages: i64,
    pub total_genres: i64,
    pub distribution_by_type: Vec<StatBucket>,
    pub distribution_by_language: Vec<StatBucket>,
    pub distribution_by_genre: Vec<StatBucket>,
    pub top_songs: Vec<TopSongStat>,
    pub top_tones: Vec<StatBucket>,
    pub recent_songs: Vec<RecentSongStat>,
    pub draft_songs: Option<i64>,
    pub hidden_songs: Option<i64>,
    pub deleted_songs: Option<i64>,
    pub total_setlists: Option<i64>,
    pub total_local_media_bytes: Option<i64>,
    pub total_users: Option<i64>,
    pub total_people: i64,
    pub total_ministries: i64,
    pub total_services_held: i64,
    pub people_by_ministry: Vec<StatBucket>,
    pub services_by_month: Vec<StatBucket>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StatBucket {
    pub label: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TopSongStat {
    pub uuid: String,
    pub title: String,
    pub views: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentSongStat {
    pub uuid: String,
    pub title: String,
    pub created_at: String,
}
