use crate::db::text_normalizer::sanitize_verse_html;
use crate::error::{AppError, AppResult};
use serde::Deserialize;
use std::collections::BTreeMap;

#[derive(Debug, Clone)]
pub struct NormalizedBible {
    pub code: String,
    pub name: String,
    pub language_name: String,
    pub format: String,
    pub has_titles: bool,
    pub is_public_domain: bool,
    pub attribution: Option<String>,
    pub copyright_notice: Option<String>,
    pub books: Vec<NormalizedBibleBook>,
    pub verses: Vec<NormalizedBibleVerse>,
}

#[derive(Debug, Clone)]
pub struct NormalizedBibleBook {
    pub book_index: i64,
    pub name: String,
    pub testament: String,
    pub total_chapters: i64,
}

#[derive(Debug, Clone)]
pub struct NormalizedBibleVerse {
    pub book_index: i64,
    pub book_name: String,
    pub chapter: i64,
    pub verse: i64,
    pub section_title: Option<String>,
    pub text: String,
}

pub trait BibleAdapter: Send + Sync {
    fn format_id(&self) -> &'static str;
    fn can_parse(&self, value: &serde_json::Value) -> bool;
    fn parse(&self, value: &serde_json::Value, fallback_code: Option<&str>) -> AppResult<NormalizedBible>;
}

pub fn classify_testament(book_index: i64) -> String {
    if book_index <= 39 {
        "AT".to_string()
    } else {
        "NT".to_string()
    }
}

/// Maps common ISO language codes / English names from Bible JSON files to the canonical
/// language names stored in the unified `idiomas` table.
pub fn normalize_language_name(raw: Option<&str>) -> String {
    let trimmed = raw.map(str::trim).unwrap_or("");
    if trimmed.is_empty() {
        return "Español".to_string();
    }
    match trimmed.to_lowercase().as_str() {
        "es" | "spa" | "spanish" | "espanol" | "español" => "Español".to_string(),
        "en" | "eng" | "english" | "ingles" | "inglés" => "Inglés".to_string(),
        "pt" | "por" | "portuguese" | "portugues" | "portugués" => "Portugués".to_string(),
        "fr" | "fra" | "fre" | "french" | "frances" | "francés" => "Francés".to_string(),
        "it" | "ita" | "italian" | "italiano" => "Italiano".to_string(),
        "de" | "deu" | "ger" | "german" | "aleman" | "alemán" => "Alemán".to_string(),
        "ko" | "kor" | "korean" | "coreano" => "Coreano".to_string(),
        "zh" | "zho" | "chi" | "chinese" | "chino" => "Chino".to_string(),
        "ja" | "jpn" | "japanese" | "japones" | "japonés" => "Japonés".to_string(),
        "ru" | "rus" | "russian" | "ruso" => "Ruso".to_string(),
        "he" | "heb" | "hebrew" | "hebreo" => "Hebreo".to_string(),
        "el" | "ell" | "gre" | "greek" | "griego" => "Griego".to_string(),
        "ar" | "ara" | "arabic" | "arabe" | "árabe" => "Árabe".to_string(),
        "la" | "lat" | "latin" | "latín" => "Latín".to_string(),
        _ => trimmed.to_string(),
    }
}

/// Title-cases Spanish/Latin book names like `"génesis"` -> `"Génesis"`,
/// `"1 corintios"` -> `"1 Corintios"`, `"cantar de los cantares"` -> `"Cantar de los Cantares"`.
fn format_book_name(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    // If the name already contains uppercase letters, preserve its original casing
    if trimmed.chars().any(|c| c.is_uppercase()) {
        return trimmed.to_string();
    }
    const MINOR_WORDS: &[&str] = &["de", "del", "la", "las", "lo", "los", "el", "y", "a", "en"];
    trimmed
        .split_whitespace()
        .enumerate()
        .map(|(idx, word)| {
            if idx > 0 && MINOR_WORDS.contains(&word) {
                word.to_string()
            } else {
                let mut chars = word.chars();
                match chars.next() {
                    Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
                    None => String::new(),
                }
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Adapter for `books[]` JSON formats (both classic `code/verse/text` and `bible/location/content` like RV1960).
pub struct LegacyBooksAdapter;

#[derive(Debug, Deserialize)]
struct LegacyBibleJson {
    #[serde(alias = "bible", alias = "shortname")]
    code: Option<String>,
    name: Option<String>,
    #[serde(alias = "lang")]
    language: Option<String>,
    is_public_domain: Option<bool>,
    attribution: Option<String>,
    copyright: Option<String>,
    books: Vec<LegacyBookJson>,
}

#[derive(Debug, Deserialize)]
struct LegacyBookJson {
    index: Option<i64>,
    name: String,
    #[serde(alias = "testament")]
    location: Option<String>,
    chapters: Vec<LegacyChapterJson>,
}

#[derive(Debug, Deserialize)]
struct LegacyChapterJson {
    chapter: Option<i64>,
    verses: Vec<LegacyVerseJson>,
}

#[derive(Debug, Deserialize)]
struct LegacyVerseJson {
    #[serde(alias = "number")]
    verse: Option<i64>,
    #[serde(alias = "content")]
    text: String,
    #[serde(
        alias = "subtitle",
        alias = "heading",
        alias = "section_title",
        alias = "sectionTitle",
        alias = "titulo",
        alias = "subtitulo"
    )]
    title: Option<String>,
}

impl BibleAdapter for LegacyBooksAdapter {
    fn format_id(&self) -> &'static str {
        "legacy_books"
    }

    fn can_parse(&self, value: &serde_json::Value) -> bool {
        value.get("books").and_then(|v| v.as_array()).is_some()
    }

    fn parse(&self, value: &serde_json::Value, fallback_code: Option<&str>) -> AppResult<NormalizedBible> {
        let parsed: LegacyBibleJson = serde_json::from_value(value.clone())?;
        let code = parsed
            .code
            .or_else(|| fallback_code.map(String::from))
            .unwrap_or_else(|| "BIBLE".to_string())
            .to_uppercase();
        let name = parsed.name.unwrap_or_else(|| code.clone());
        let language_name = normalize_language_name(parsed.language.as_deref());

        let mut books = Vec::new();
        let mut verses = Vec::new();
        let mut has_titles = false;

        for (idx, book) in parsed.books.into_iter().enumerate() {
            let book_index = book.index.unwrap_or((idx + 1) as i64);
            let formatted_name = format_book_name(&book.name);
            let testament = match book
                .location
                .as_deref()
                .map(|s| s.trim().to_lowercase())
                .as_deref()
            {
                Some("old") | Some("at") | Some("ot") | Some("antiguo") => "AT".to_string(),
                Some("new") | Some("nt") | Some("nuevo") => "NT".to_string(),
                _ => classify_testament(book_index),
            };
            let total_chapters = book.chapters.len() as i64;
            books.push(NormalizedBibleBook {
                book_index,
                name: formatted_name.clone(),
                testament,
                total_chapters,
            });

            for (ch_idx, chapter) in book.chapters.into_iter().enumerate() {
                let chapter_num = chapter.chapter.unwrap_or((ch_idx + 1) as i64);
                for (v_idx, v) in chapter.verses.into_iter().enumerate() {
                    let verse_num = v.verse.unwrap_or((v_idx + 1) as i64);
                    let clean_title = v
                        .title
                        .map(|t| sanitize_verse_html(&t))
                        .filter(|t| !t.is_empty());
                    if clean_title.is_some() {
                        has_titles = true;
                    }
                    verses.push(NormalizedBibleVerse {
                        book_index,
                        book_name: formatted_name.clone(),
                        chapter: chapter_num,
                        verse: verse_num,
                        section_title: clean_title,
                        text: sanitize_verse_html(&v.text),
                    });
                }
            }
        }

        Ok(NormalizedBible {
            code,
            name,
            language_name,
            format: self.format_id().to_string(),
            has_titles,
            is_public_domain: parsed.is_public_domain.unwrap_or(false),
            attribution: parsed.attribution,
            copyright_notice: parsed.copyright,
            books,
            verses,
        })
    }
}

/// Adapter for `only.bible` flat JSON format (`meta` + `verses[]`, supporting both
/// numeric `book` + `book_name` and string `book` + `code` with nested `meta.rights`).
pub struct OnlyBibleFlatAdapter;

#[derive(Debug, Deserialize)]
struct OnlyBibleJson {
    meta: OnlyBibleMeta,
    verses: Vec<OnlyBibleVerse>,
}

#[derive(Debug, Deserialize)]
struct OnlyBibleRights {
    copyright: Option<String>,
    attribution: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OnlyBibleMeta {
    #[serde(alias = "id")]
    code: Option<String>,
    shortname: Option<String>,
    #[serde(alias = "title")]
    name: Option<String>,
    lang: Option<String>,
    language: Option<String>,
    language_name: Option<String>,
    attribution: Option<String>,
    copyright: Option<String>,
    copyright_statement: Option<String>,
    is_public_domain: Option<bool>,
    rights: Option<OnlyBibleRights>,
}

#[derive(Debug, Deserialize)]
#[serde(untagged)]
enum BookRef {
    Index(i64),
    Name(String),
}

#[derive(Debug, Deserialize)]
struct OnlyBibleVerse {
    book: BookRef,
    book_name: Option<String>,
    chapter: i64,
    verse: i64,
    text: String,
    #[serde(
        alias = "subtitle",
        alias = "heading",
        alias = "section_title",
        alias = "sectionTitle",
        alias = "titulo",
        alias = "subtitulo"
    )]
    title: Option<String>,
}

impl BibleAdapter for OnlyBibleFlatAdapter {
    fn format_id(&self) -> &'static str {
        "only_bible_flat"
    }

    fn can_parse(&self, value: &serde_json::Value) -> bool {
        value.get("meta").is_some() && value.get("verses").and_then(|v| v.as_array()).is_some()
    }

    fn parse(&self, value: &serde_json::Value, fallback_code: Option<&str>) -> AppResult<NormalizedBible> {
        let parsed: OnlyBibleJson = serde_json::from_value(value.clone())?;
        let code = parsed
            .meta
            .code
            .or(parsed.meta.shortname)
            .or_else(|| fallback_code.map(String::from))
            .unwrap_or_else(|| "RV1909".to_string())
            .to_uppercase();
        let name = parsed
            .meta
            .name
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| code.clone());
        let language_name = normalize_language_name(
            parsed
                .meta
                .language_name
                .as_deref()
                .or(parsed.meta.language.as_deref())
                .or(parsed.meta.lang.as_deref()),
        );
        let rights_copyright = parsed.meta.rights.as_ref().and_then(|r| r.copyright.clone());
        let rights_attribution = parsed
            .meta
            .rights
            .as_ref()
            .and_then(|r| r.attribution.clone());
        let copyright_notice = parsed
            .meta
            .copyright
            .or(parsed.meta.copyright_statement)
            .or(rights_copyright);
        let attribution = parsed.meta.attribution.or(rights_attribution);
        let is_public_domain = parsed.meta.is_public_domain.unwrap_or_else(|| {
            copyright_notice
                .as_deref()
                .map(|c| {
                    let lc = c.to_lowercase();
                    lc.contains("public domain")
                        || lc.contains("dominio público")
                        || lc.contains("dominio publico")
                })
                .unwrap_or(false)
        });

        let mut book_map: BTreeMap<i64, (String, i64)> = BTreeMap::new();
        let mut name_to_index: std::collections::HashMap<String, i64> =
            std::collections::HashMap::new();
        let mut next_book_index: i64 = 1;
        let mut verses = Vec::with_capacity(parsed.verses.len());
        let mut has_titles = false;

        for v in parsed.verses {
            let (book_index, book_name) = match v.book {
                BookRef::Index(idx) => {
                    let bname = v
                        .book_name
                        .unwrap_or_else(|| format!("Libro {idx}"));
                    (idx, bname)
                }
                BookRef::Name(raw_name) => {
                    let clean_name = format_book_name(&raw_name);
                    let idx = *name_to_index.entry(clean_name.clone()).or_insert_with(|| {
                        let assigned = next_book_index;
                        next_book_index += 1;
                        assigned
                    });
                    (idx, clean_name)
                }
            };

            let entry = book_map
                .entry(book_index)
                .or_insert_with(|| (book_name.clone(), v.chapter));
            if v.chapter > entry.1 {
                entry.1 = v.chapter;
            }
            let clean_title = v
                .title
                .map(|t| sanitize_verse_html(&t))
                .filter(|t| !t.is_empty());
            if clean_title.is_some() {
                has_titles = true;
            }
            verses.push(NormalizedBibleVerse {
                book_index,
                book_name,
                chapter: v.chapter,
                verse: v.verse,
                section_title: clean_title,
                text: sanitize_verse_html(&v.text),
            });
        }

        let books = book_map
            .into_iter()
            .map(|(book_index, (name, total_chapters))| NormalizedBibleBook {
                book_index,
                name,
                testament: classify_testament(book_index),
                total_chapters,
            })
            .collect();

        Ok(NormalizedBible {
            code,
            name,
            language_name,
            format: self.format_id().to_string(),
            has_titles,
            is_public_domain,
            attribution,
            copyright_notice,
            books,
            verses,
        })
    }
}

pub struct BibleAdapterRegistry {
    adapters: Vec<Box<dyn BibleAdapter>>,
}

impl Default for BibleAdapterRegistry {
    fn default() -> Self {
        Self::new()
    }
}

impl BibleAdapterRegistry {
    pub fn new() -> Self {
        Self {
            adapters: vec![
                Box::new(OnlyBibleFlatAdapter),
                Box::new(LegacyBooksAdapter),
            ],
        }
    }

    pub fn parse_json(&self, raw_json: &str, fallback_code: Option<&str>) -> AppResult<NormalizedBible> {
        let value: serde_json::Value = serde_json::from_str(raw_json)?;
        for adapter in &self.adapters {
            if adapter.can_parse(&value) {
                return adapter.parse(&value, fallback_code);
            }
        }
        Err(AppError::Validation(
            "Unsupported Bible JSON format. Expected `only_bible_flat` (meta + verses[]) or `legacy_books` (books[])."
                .to_string(),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_rv1960_books_location_content_format() {
        let sample = r#"{
            "bible": "rv1960",
            "books": [
                {
                    "name": "génesis",
                    "location": "old",
                    "chapters": [
                        {
                            "verses": [
                                {"title": "La creación", "content": "En el principio creó Dios los cielos y la tierra."},
                                {"title": "La creación", "content": "Y la tierra estaba desordenada y vacía."}
                            ]
                        },
                        {
                            "verses": [
                                {"title": "El hombre en el huerto del Edén", "content": "Fueron, pues, acabados los cielos y la tierra."}
                            ]
                        }
                    ]
                },
                {
                    "name": "cantar de los cantares",
                    "location": "old",
                    "chapters": [
                        {
                            "verses": [
                                {"content": "Cantar de los cantares."}
                            ]
                        }
                    ]
                },
                {
                    "name": "mateo",
                    "location": "new",
                    "chapters": [
                        {
                            "verses": [
                                {"title": "Genealogía de Jesucristo", "content": "Libro de la genealogía de Jesucristo."}
                            ]
                        }
                    ]
                }
            ]
        }"#;

        let registry = BibleAdapterRegistry::new();
        let parsed = registry.parse_json(sample, None).expect("parse rv1960 format");
        assert_eq!(parsed.code, "RV1960");
        assert!(parsed.has_titles);
        assert_eq!(parsed.books.len(), 3);
        assert_eq!(parsed.books[0].name, "Génesis");
        assert_eq!(parsed.books[0].testament, "AT");
        assert_eq!(parsed.books[0].total_chapters, 2);
        assert_eq!(parsed.books[1].name, "Cantar de los Cantares");
        assert_eq!(parsed.books[2].name, "Mateo");
        assert_eq!(parsed.books[2].testament, "NT");

        assert_eq!(parsed.verses.len(), 5);
        assert_eq!(parsed.verses[0].chapter, 1);
        assert_eq!(parsed.verses[0].verse, 1);
        assert_eq!(parsed.verses[0].section_title.as_deref(), Some("La creación"));
        assert_eq!(parsed.verses[1].verse, 2);
        assert_eq!(parsed.verses[2].chapter, 2);
        assert_eq!(parsed.verses[2].verse, 1);
        assert_eq!(
            parsed.verses[2].section_title.as_deref(),
            Some("El hombre en el huerto del Edén")
        );
    }
}
