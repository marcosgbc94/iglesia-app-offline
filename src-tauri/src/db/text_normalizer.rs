use unicode_normalization::UnicodeNormalization;

/// Removes ChordPro bracketed chords like [G], [F#m7], [Sol/Si] from text.
pub fn strip_chords(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut in_bracket = false;
    for ch in input.chars() {
        match ch {
            '[' => in_bracket = true,
            ']' => in_bracket = false,
            _ if !in_bracket => output.push(ch),
            _ => {}
        }
    }
    output
}

/// Normalizes text for tolerant offline FTS5 search:
/// - Strips ChordPro chords `[...]`
/// - Replaces repetition slashes `//` and `/` (even glued to words) with spaces
/// - Removes diacritics / accents (NFD decomposition)
/// - Lowercases and collapses whitespace
pub fn normalize_for_search(input: &str) -> String {
    let without_chords = strip_chords(input);
    let without_slashes = without_chords.replace("//", " ").replace('/', " ");

    let mut normalized = String::with_capacity(without_slashes.len());
    let mut last_was_space = true;

    for ch in without_slashes.nfd() {
        if unicode_normalization::char::is_combining_mark(ch) {
            continue;
        }
        for lower in ch.to_lowercase() {
            if lower.is_alphanumeric() {
                normalized.push(lower);
                last_was_space = false;
            } else if !last_was_space {
                normalized.push(' ');
                last_was_space = true;
            }
        }
    }

    normalized.trim().to_string()
}

/// Sanitizes a raw user query into a safe SQLite FTS5 MATCH expression.
/// Each normalized token becomes a prefix match `"token"*` joined by `AND`,
/// preventing FTS5 operator injection or syntax errors.
pub fn build_safe_fts_query(raw_query: &str) -> Option<String> {
    let normalized = normalize_for_search(raw_query);
    let tokens: Vec<String> = normalized
        .split_whitespace()
        .filter(|token| !token.is_empty())
        .map(|token| format!("\"{}\"*", token.replace('"', "")))
        .collect();

    if tokens.is_empty() {
        None
    } else {
        Some(tokens.join(" AND "))
    }
}

/// Strips any HTML tags from Bible verse text so untrusted markup can never be rendered.
pub fn sanitize_verse_html(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut in_tag = false;
    for ch in raw.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .trim()
        .to_string()
}
