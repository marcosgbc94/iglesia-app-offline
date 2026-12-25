use crate::db::text_normalizer::strip_chords;
use crate::domain::{SongInput, SongSlideInput, User};
use crate::error::{AppError, AppResult};
use crate::services::songs::crud::upsert_song;
use rusqlite::Connection;

/// Parses plain text / ChordPro text into slides separated by blank lines,
/// automatically detecting section headers like `[Coro]`, `Estrofa 1:`, `{comment: Puente}`.
pub fn parse_lyrics_to_slides(raw: &str) -> Vec<SongSlideInput> {
    let normalized = raw.replace("\r\n", "\n");
    let mut slides = Vec::new();
    let mut order = 1i64;

    for block in normalized.split("\n\n") {
        let trimmed = block.trim();
        if trimmed.is_empty() {
            continue;
        }
        let mut lines: Vec<&str> = trimmed.lines().map(str::trim_end).collect();
        let mut section = format!("Estrofa {}", order);

        if let Some(first) = lines.first().copied() {
            let first_trim = first.trim();
            if first_trim.ends_with(':') && first_trim.len() <= 32 {
                section = first_trim.trim_end_matches(':').to_string();
                lines.remove(0);
            } else if first_trim.starts_with("{comment:") && first_trim.ends_with('}') {
                section = first_trim
                    .trim_start_matches("{comment:")
                    .trim_end_matches('}')
                    .trim()
                    .to_string();
                lines.remove(0);
            } else if first_trim.starts_with("{c:") && first_trim.ends_with('}') {
                section = first_trim
                    .trim_start_matches("{c:")
                    .trim_end_matches('}')
                    .trim()
                    .to_string();
                lines.remove(0);
            }
        }

        let body = lines.join("\n").trim().to_string();
        if body.is_empty() {
            continue;
        }
        let has_chords = body.contains('[') && body.contains(']');
        slides.push(SongSlideInput {
            uuid: None,
            sort_order: order,
            section,
            text: strip_chords(&body),
            chord_text: if has_chords { Some(body) } else { None },
            duration_seconds: None,
            mix_title: None,
            tone: None,
        });
        order += 1;
    }

    slides
}

/// Imports a migration JSON package exported from `iglesia-app-online` (Admin only).
pub fn import_migration_package_json(
    conn: &Connection,
    actor: &User,
    raw_json: &str,
) -> AppResult<usize> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can import migration packages.".into(),
        ));
    }

    let value: serde_json::Value = serde_json::from_str(raw_json)?;
    let songs_arr = value
        .get("songs")
        .and_then(|v| v.as_array())
        .ok_or_else(|| {
            AppError::Validation("Migration JSON must contain a `songs` array.".into())
        })?;

    let mut imported = 0usize;
    for item in songs_arr {
        let title = item
            .get("titulo")
            .or_else(|| item.get("title"))
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .trim();
        if title.is_empty() {
            continue;
        }
        let raw_lyrics = item
            .get("letra")
            .or_else(|| item.get("lyrics"))
            .and_then(|v| v.as_str())
            .unwrap_or_default();

        let slides = parse_lyrics_to_slides(raw_lyrics);
        let authors: Vec<String> = item
            .get("autores")
            .or_else(|| item.get("authors"))
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| x.as_str().map(String::from))
                    .collect()
            })
            .unwrap_or_default();

        let song_input = SongInput {
            uuid: item.get("uuid").and_then(|v| v.as_str()).map(String::from),
            code: item
                .get("codigo")
                .or_else(|| item.get("code"))
                .and_then(|v| v.as_str())
                .map(String::from),
            title: title.to_string(),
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
            number: item
                .get("numero")
                .or_else(|| item.get("number"))
                .and_then(|v| v.as_str())
                .map(String::from),
            page: item
                .get("pagina")
                .or_else(|| item.get("page"))
                .and_then(|v| v.as_str())
                .map(String::from),
            notes: item
                .get("obs")
                .or_else(|| item.get("notes"))
                .and_then(|v| v.as_str())
                .map(String::from),
            is_mix: item.get("es_mix").and_then(|v| v.as_bool()).unwrap_or(false),
            is_note: item
                .get("es_nota")
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
            is_draft: item
                .get("borrador")
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
            visible: item
                .get("visible")
                .and_then(|v| v.as_bool())
                .unwrap_or(true),
            editable: true,
            deletable: true,
            public_domain: item
                .get("dominio_publico")
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
            copyright: item
                .get("copyright")
                .and_then(|v| v.as_str())
                .map(String::from),
            ccli_song: item
                .get("ccli_cancion")
                .and_then(|v| v.as_str())
                .map(String::from),
            video_url: item
                .get("video_url")
                .and_then(|v| v.as_str())
                .map(String::from),
            author_names: authors,
            tag_uuids: Vec::new(),
            slides,
            sources: None,
        };

        upsert_song(conn, actor, song_input)?;
        imported += 1;
    }

    Ok(imported)
}
