use crate::db::text_normalizer::normalize_for_search;
use crate::error::AppResult;
use rusqlite::{params, Connection, OptionalExtension};

pub fn rebuild_song_fts(conn: &Connection, song_uuid: &str) -> AppResult<()> {
    conn.execute(
        "DELETE FROM canciones_fts WHERE cancion_uuid = ?1",
        params![song_uuid],
    )?;

    let meta: Option<(
        String,
        Option<String>,
        Option<String>,
        Option<String>,
        Option<String>,
        Option<String>,
        Option<String>,
    )> = conn
        .query_row(
            "SELECT titulo, titulo_alternativo, album, etiqueta_version, codigo, numero, observaciones FROM canciones WHERE uuid = ?1",
            params![song_uuid],
            |row| {
                Ok((
                    row.get(0)?,
                    row.get(1)?,
                    row.get(2)?,
                    row.get(3)?,
                    row.get(4)?,
                    row.get(5)?,
                    row.get(6)?,
                ))
            },
        )
        .optional()?;

    let Some((title, alt_title, album, version_label, code, number, notes)) = meta else {
        return Ok(());
    };

    let mut author_stmt = conn.prepare(
        "SELECT a.nombre FROM autores a INNER JOIN cancion_autores ca ON ca.autor_uuid = a.uuid WHERE ca.cancion_uuid = ?1",
    )?;
    let authors: Vec<String> = author_stmt
        .query_map(params![song_uuid], |row| row.get(0))?
        .collect::<Result<Vec<_>, _>>()?;

    let mut slide_stmt = conn.prepare(
        "SELECT texto, texto_acordes, mix_titulo FROM cancion_diapositivas WHERE cancion_uuid = ?1 ORDER BY orden ASC",
    )?;
    let slides_text: Vec<String> = slide_stmt
        .query_map(params![song_uuid], |row| {
            let text: String = row.get(0)?;
            let chord_text: Option<String> = row.get(1)?;
            let mix_title: Option<String> = row.get(2)?;
            let combined = format!(
                "{} {} {}",
                mix_title.unwrap_or_default(),
                text,
                chord_text.unwrap_or_default()
            );
            Ok(combined)
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let has_linked_sources: i64 = conn
        .query_row(
            r#"
            SELECT COUNT(1)
            FROM cancion_fuentes cf
            INNER JOIN fuentes_cancion f ON f.uuid = cf.fuente_uuid
            WHERE cf.cancion_uuid = ?1 AND f.eliminado = 0
            "#,
            params![song_uuid],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let mut title_combined = title.clone();
    if let Some(alt) = alt_title.as_deref().filter(|s| !s.trim().is_empty()) {
        title_combined.push(' ');
        title_combined.push_str(alt);
    }
    let norm_title = normalize_for_search(&title_combined);
    let norm_authors = normalize_for_search(&authors.join(" "));
    let norm_code = normalize_for_search(code.as_deref().unwrap_or_default());
    let norm_number = if has_linked_sources > 0 {
        let source_search =
            crate::services::source_service::get_song_sources_search_text(conn, song_uuid)
                .unwrap_or_default();
        normalize_for_search(&source_search)
    } else {
        normalize_for_search(number.as_deref().unwrap_or_default())
    };
    let mut full_content = slides_text.join(" ");
    if let Some(alb) = album.as_deref().filter(|s| !s.trim().is_empty()) {
        full_content.push(' ');
        full_content.push_str(alb);
    }
    if let Some(ver) = version_label.as_deref().filter(|s| !s.trim().is_empty()) {
        full_content.push(' ');
        full_content.push_str(ver);
    }
    if let Some(n) = notes.as_deref().filter(|s| !s.trim().is_empty()) {
        full_content.push(' ');
        full_content.push_str(n);
    }
    let norm_lyrics = normalize_for_search(&full_content);

    conn.execute(
        "INSERT INTO canciones_fts (cancion_uuid, titulo, autores, codigo, numero, letra_normalizada) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            song_uuid,
            norm_title,
            norm_authors,
            norm_code,
            norm_number,
            norm_lyrics
        ],
    )?;

    Ok(())
}
