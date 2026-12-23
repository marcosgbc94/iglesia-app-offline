use unicode_normalization::UnicodeNormalization;

fn is_english_root(s: &str) -> Option<&str> {
    let mut chars = s.chars();
    let first = chars.next()?;
    if !matches!(first, 'A'..='G') {
        return None;
    }
    let rest = chars.as_str();
    if let Some(after) = rest.strip_prefix('#').or_else(|| rest.strip_prefix('b')) {
        Some(after)
    } else {
        Some(rest)
    }
}

fn is_latin_root(s: &str) -> Option<&str> {
    let lower = s.to_ascii_lowercase();
    for root in ["sol", "do", "re", "mi", "fa", "la", "si"] {
        if lower.starts_with(root) {
            let rest = &s[root.len()..];
            if let Some(after) = rest.strip_prefix('#').or_else(|| rest.strip_prefix('b')) {
                return Some(after);
            }
            return Some(rest);
        }
    }
    None
}

fn is_valid_chord_suffix(mut s: &str) -> bool {
    while !s.is_empty() {
        let lower = s.to_ascii_lowercase();
        let mut matched = false;
        for qual in ["maj", "min", "dim", "aug", "sus", "add", "m"] {
            if lower.starts_with(qual) {
                s = &s[qual.len()..];
                let digit_end = s.bytes().take_while(|b| b.is_ascii_digit()).count();
                s = &s[digit_end..];
                matched = true;
                break;
            }
        }
        if matched {
            continue;
        }
        let digit_end = s.bytes().take_while(|b| b.is_ascii_digit()).count();
        if digit_end > 0 {
            s = &s[digit_end..];
            continue;
        }
        return false;
    }
    true
}

/// Returns true only for valid English or Latin musical chords (`G`, `C/E`, `F#m7`, `Sol/Si`),
/// and false for inline slide titles such as `CORO`, `HOLA`, `PUENTE`, `ESTROFA 1`.
pub fn is_chord_token(token: &str) -> bool {
    let trimmed = token.trim();
    if trimmed.is_empty() || trimmed.chars().any(char::is_whitespace) {
        return false;
    }
    let (main, bass) = match trimmed.split_once('/') {
        Some((m, b)) => (m, Some(b)),
        None => (trimmed, None),
    };

    if let Some(suffix) = is_english_root(main) {
        if is_valid_chord_suffix(suffix) {
            return match bass {
                None => true,
                Some(b) => is_english_root(b).is_some_and(|rest| rest.is_empty()),
            };
        }
    }

    if let Some(suffix) = is_latin_root(main) {
        if is_valid_chord_suffix(suffix) {
            return match bass {
                None => true,
                Some(b) => is_latin_root(b).is_some_and(|rest| rest.is_empty()),
            };
        }
    }

    false
}

/// Returns true if `input` contains at least one valid musical chord token `[...]`.
pub fn has_chord_tokens(input: &str) -> bool {
    let mut rest = input;
    while let Some(open_idx) = rest.find('[') {
        let after_open = &rest[open_idx + 1..];
        if let Some(close_idx) = after_open.find(']') {
            if is_chord_token(&after_open[..close_idx]) {
                return true;
            }
            rest = &after_open[close_idx + 1..];
        } else {
            break;
        }
    }
    false
}

/// Removes ChordPro bracketed musical chords like [G], [F#m7], [Sol/Si] from text,
/// while preserving inline slide titles like [CORO], [HOLA], [PUENTE].
pub fn strip_chords(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(open_idx) = rest.find('[') {
        output.push_str(&rest[..open_idx]);
        let after_open = &rest[open_idx + 1..];
        if let Some(close_idx) = after_open.find(']') {
            let inner = &after_open[..close_idx];
            if !is_chord_token(inner) {
                output.push('[');
                output.push_str(inner);
                output.push(']');
            }
            rest = &after_open[close_idx + 1..];
        } else {
            output.push('[');
            rest = after_open;
        }
    }
    output.push_str(rest);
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

#[cfg(test)]
mod tests {
    use super::{is_chord_token, strip_chords};

    #[test]
    fn preserves_inline_titles_and_strips_musical_chords() {
        assert!(is_chord_token("G"));
        assert!(is_chord_token("F#m7"));
        assert!(is_chord_token("C/E"));
        assert!(is_chord_token("Sol/Si"));
        assert!(is_chord_token("Rem7"));

        assert!(!is_chord_token("CORO"));
        assert!(!is_chord_token("HOLA"));
        assert!(!is_chord_token("PUENTE"));
        assert!(!is_chord_token("Estrofa 1"));

        assert_eq!(
            strip_chords("[HOLA]\n[G]Dios está [C/E]aquí"),
            "[HOLA]\nDios está aquí"
        );
        assert_eq!(
            strip_chords("[CORO]\n[Sol]Alaba al [Rem7]Señor"),
            "[CORO]\nAlaba al Señor"
        );
    }
}
