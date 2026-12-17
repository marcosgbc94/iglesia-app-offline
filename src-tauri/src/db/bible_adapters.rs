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

/// Adapter for classic `books[]` JSON format (with optional section titles).
pub struct LegacyBooksAdapter;

#[derive(Debug, Deserialize)]
struct LegacyBibleJson {
    code: Option<String>,
    name: Option<String>,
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
    chapters: Vec<LegacyChapterJson>,
}

#[derive(Debug, Deserialize)]
struct LegacyChapterJson {
    chapter: Option<i64>,
    verses: Vec<LegacyVerseJson>,
}

#[derive(Debug, Deserialize)]
struct LegacyVerseJson {
    verse: i64,
    text: String,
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
        let language_name = parsed.language.unwrap_or_else(|| "Español".to_string());

        let mut books = Vec::new();
        let mut verses = Vec::new();
        let mut has_titles = false;

        for (idx, book) in parsed.books.into_iter().enumerate() {
            let book_index = book.index.unwrap_or((idx + 1) as i64);
            let total_chapters = book.chapters.len() as i64;
            books.push(NormalizedBibleBook {
                book_index,
                name: book.name.clone(),
                testament: classify_testament(book_index),
                total_chapters,
            });

            for (ch_idx, chapter) in book.chapters.into_iter().enumerate() {
                let chapter_num = chapter.chapter.unwrap_or((ch_idx + 1) as i64);
                for v in chapter.verses {
                    let clean_title = v
                        .title
                        .map(|t| sanitize_verse_html(&t))
                        .filter(|t| !t.is_empty());
                    if clean_title.is_some() {
                        has_titles = true;
                    }
                    verses.push(NormalizedBibleVerse {
                        book_index,
                        book_name: book.name.clone(),
                        chapter: chapter_num,
                        verse: v.verse,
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

/// Adapter for `only.bible` flat JSON format (`meta` + `verses[]` without section titles).
pub struct OnlyBibleFlatAdapter;

#[derive(Debug, Deserialize)]
struct OnlyBibleJson {
    meta: OnlyBibleMeta,
    verses: Vec<OnlyBibleVerse>,
}

#[derive(Debug, Deserialize)]
struct OnlyBibleMeta {
    code: Option<String>,
    shortname: Option<String>,
    name: String,
    lang: Option<String>,
    language: Option<String>,
    attribution: Option<String>,
    copyright: Option<String>,
    copyright_statement: Option<String>,
    is_public_domain: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct OnlyBibleVerse {
    book: i64,
    book_name: String,
    chapter: i64,
    verse: i64,
    text: String,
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
        let language_name = parsed
            .meta
            .language
            .or(parsed.meta.lang)
            .unwrap_or_else(|| "Español".to_string());
        let copyright_notice = parsed.meta.copyright.or(parsed.meta.copyright_statement);
        let is_public_domain = parsed.meta.is_public_domain.unwrap_or_else(|| {
            copyright_notice
                .as_deref()
                .map(|c| {
                    let lc = c.to_lowercase();
                    lc.contains("public domain") || lc.contains("dominio público") || lc.contains("dominio publico")
                })
                .unwrap_or(false)
        });

        let mut book_map: BTreeMap<i64, (String, i64)> = BTreeMap::new();
        let mut verses = Vec::with_capacity(parsed.verses.len());

        for v in parsed.verses {
            let entry = book_map
                .entry(v.book)
                .or_insert_with(|| (v.book_name.clone(), v.chapter));
            if v.chapter > entry.1 {
                entry.1 = v.chapter;
            }
            verses.push(NormalizedBibleVerse {
                book_index: v.book,
                book_name: v.book_name,
                chapter: v.chapter,
                verse: v.verse,
                section_title: None,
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
            name: parsed.meta.name,
            language_name,
            format: self.format_id().to_string(),
            has_titles: false,
            is_public_domain,
            attribution: parsed.meta.attribution,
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
