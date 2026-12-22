use crate::error::AppResult;
use crate::services::songs::fts::rebuild_song_fts;
use rusqlite::{params, Connection};
use unicode_normalization::UnicodeNormalization;

/// Extracts the first alphabetic letter from a song title (skipping punctuation, symbols,
/// spaces, and digits, and stripping diacritics so `¡Ángel!` -> `'A'`).
pub fn extract_title_initial_letter(title: &str) -> char {
    for ch in title.nfd() {
        if unicode_normalization::char::is_combining_mark(ch) {
            continue;
        }
        if ch.is_ascii_alphabetic() {
            return ch.to_ascii_uppercase();
        }
    }
    '#'
}

/// Generates the next unique song code for the title's initial letter (e.g. `A0001`, `A0002`).
pub fn generate_unique_song_code(conn: &Connection, title: &str) -> AppResult<String> {
    let prefix = extract_title_initial_letter(title);
    let like_pattern = format!("{prefix}%");
    let mut stmt = conn.prepare("SELECT codigo FROM canciones WHERE codigo LIKE ?1")?;
    let existing_codes: Vec<String> = stmt
        .query_map(params![like_pattern], |row| row.get(0))?
        .collect::<Result<Vec<_>, _>>()?;

    let mut max_num: u64 = 0;
    for code in &existing_codes {
        let trimmed = code.trim();
        let rest = trimmed.get(1..).unwrap_or("");
        if let Ok(n) = rest.parse::<u64>() {
            if n > max_num {
                max_num = n;
            }
        }
    }

    let mut next_num = max_num + 1;
    loop {
        let candidate = format!("{prefix}{next_num:04}");
        let exists: i64 = conn.query_row(
            "SELECT COUNT(1) FROM canciones WHERE codigo = ?1",
            params![&candidate],
            |row| row.get(0),
        )?;
        if exists == 0 {
            return Ok(candidate);
        }
        next_num += 1;
    }
}

/// Backfills any existing songs that have a NULL or empty `codigo` with a unique `A0001`-style code.
pub fn backfill_missing_song_codes(conn: &Connection) -> AppResult<()> {
    let mut stmt = conn.prepare(
        "SELECT uuid, titulo FROM canciones WHERE codigo IS NULL OR trim(codigo) = '' ORDER BY fecha_creacion ASC, titulo ASC",
    )?;
    let missing: Vec<(String, String)> = stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect::<Result<Vec<_>, _>>()?;

    for (uuid, title) in missing {
        let code = generate_unique_song_code(conn, &title)?;
        conn.execute(
            "UPDATE canciones SET codigo = ?1 WHERE uuid = ?2",
            params![&code, &uuid],
        )?;
        let _ = rebuild_song_fts(conn, &uuid);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;

    #[test]
    fn extracts_initial_letter_ignoring_symbols_and_accents() {
        assert_eq!(extract_title_initial_letter("¡Ángel de Dios!"), 'A');
        assert_eq!(extract_title_initial_letter("¿Quién como Tú?"), 'Q');
        assert_eq!(extract_title_initial_letter("12345"), '#');
        assert_eq!(extract_title_initial_letter("!!! ---"), '#');
    }

    #[test]
    fn generates_sequential_unique_song_codes() {
        let conn = DatabaseManager::in_memory().open_and_migrate().unwrap();
        let code1 = generate_unique_song_code(&conn, "¡Alabad!").unwrap();
        assert_eq!(code1, "A0001");
        let code_num = generate_unique_song_code(&conn, "12345").unwrap();
        assert_eq!(code_num, "#0001");
    }
}
