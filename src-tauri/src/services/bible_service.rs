use crate::db::index_bible_from_json_with_overrides;
use crate::db::text_normalizer::{build_safe_fts_query, normalize_for_search};
use crate::error::{AppError, AppResult};
use crate::models::{BibleBook, BibleFavorite, BibleVerse, BibleVersion, User};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::fs;
use std::path::Path;
use uuid::Uuid;

const BIBLE_VERSION_SELECT: &str = r#"
    SELECT b.codigo, b.nombre, b.idioma_nombre, b.ruta_json_local, b.formato,
           b.tiene_titulos, b.es_dominio_publico, b.tipo_licencia,
           b.certificacion_aceptada, b.certificado_en, u.nombre_visible,
           b.atribucion, b.aviso_copyright, b.activa, b.actualizado_en,
           b.color, b.por_defecto
    FROM biblias b
    LEFT JOIN usuarios u ON u.uuid = b.certificado_por
"#;

fn map_bible_version_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<BibleVersion> {
    Ok(BibleVersion {
        code: row.get(0)?,
        name: row.get(1)?,
        language_name: row.get(2)?,
        local_json_path: row.get(3)?,
        format: row.get(4)?,
        has_titles: row.get::<_, i64>(5)? != 0,
        is_public_domain: row.get::<_, i64>(6)? != 0,
        license_type: row.get(7)?,
        certification_accepted: row.get::<_, i64>(8)? != 0,
        certified_at: row.get(9)?,
        certified_by_name: row.get(10)?,
        attribution: row.get(11)?,
        copyright_notice: row.get(12)?,
        active: row.get::<_, i64>(13)? != 0,
        updated_at: row.get(14)?,
        color: row.get(15)?,
        is_default: row.get::<_, i64>(16)? != 0,
    })
}

pub fn sanitize_bible_color(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.len() == 7
        && trimmed.starts_with('#')
        && trimmed[1..].chars().all(|c| c.is_ascii_hexdigit())
    {
        Some(trimmed.to_lowercase())
    } else {
        None
    }
}

pub fn enforce_single_bible_default(conn: &Connection) -> AppResult<()> {
    let active_codes: Vec<String> = {
        let mut stmt = conn.prepare("SELECT codigo FROM biblias WHERE activa = 1")?;
        let rows = stmt
            .query_map([], |row| row.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };
    if active_codes.len() == 1 {
        conn.execute(
            "UPDATE biblias SET por_defecto = CASE WHEN codigo = ?1 THEN 1 ELSE 0 END",
            params![&active_codes[0]],
        )?;
    }
    Ok(())
}

pub fn apply_bible_default(conn: &Connection, code: &str, is_default: bool) -> AppResult<()> {
    if is_default {
        conn.execute(
            "UPDATE biblias SET por_defecto = CASE WHEN codigo = ?1 THEN 1 ELSE 0 END",
            params![code],
        )?;
    } else {
        conn.execute(
            "UPDATE biblias SET por_defecto = 0 WHERE codigo = ?1",
            params![code],
        )?;
        enforce_single_bible_default(conn)?;
    }
    Ok(())
}

pub fn list_bibles(conn: &Connection, include_inactive: bool) -> AppResult<Vec<BibleVersion>> {
    let sql = if include_inactive {
        format!("{BIBLE_VERSION_SELECT} ORDER BY b.nombre ASC")
    } else {
        format!("{BIBLE_VERSION_SELECT} WHERE b.activa = 1 ORDER BY b.nombre ASC")
    };
    let mut stmt = conn.prepare(&sql)?;
    let list = stmt
        .query_map([], map_bible_version_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn list_bible_books(conn: &Connection, bible_code: &str) -> AppResult<Vec<BibleBook>> {
    let mut stmt = conn.prepare(
        "SELECT id, biblia_codigo, libro_indice, nombre, testamento, total_capitulos FROM biblia_libros WHERE biblia_codigo = ?1 ORDER BY libro_indice ASC",
    )?;
    let list = stmt
        .query_map(params![bible_code], |row| {
            Ok(BibleBook {
                id: row.get(0)?,
                bible_code: row.get(1)?,
                book_index: row.get(2)?,
                name: row.get(3)?,
                testament: row.get(4)?,
                total_chapters: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn get_chapter_verses(
    conn: &Connection,
    bible_code: &str,
    book_index: i64,
    chapter: i64,
) -> AppResult<Vec<BibleVerse>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT id, biblia_codigo, libro_indice, libro_nombre, capitulo, versiculo, titulo_seccion, texto
        FROM biblia_versiculos
        WHERE biblia_codigo = ?1 AND libro_indice = ?2 AND capitulo = ?3
        ORDER BY versiculo ASC
        "#,
    )?;
    let list = stmt
        .query_map(params![bible_code, book_index, chapter], |row| {
            Ok(BibleVerse {
                id: row.get(0)?,
                bible_code: row.get(1)?,
                book_index: row.get(2)?,
                book_name: row.get(3)?,
                chapter: row.get(4)?,
                verse: row.get(5)?,
                section_title: row.get(6)?,
                text: row.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

/// Attempts to parse a Bible reference such as `"Juan 3:16"`, `"1 Corintios 13:4"`,
/// `"Salmos 23"`, or `"Juan 3 16"` into `(normalized_book_query, chapter, optional_verse)`.
fn parse_bible_reference(raw_query: &str) -> Option<(String, i64, Option<i64>)> {
    let trimmed = raw_query.trim();
    if trimmed.is_empty() {
        return None;
    }
    let tokens: Vec<&str> = trimmed.split_whitespace().collect();
    if tokens.len() < 2 {
        return None;
    }

    let last = *tokens.last()?;
    if let Some((chap_str, verse_str)) = last.split_once(':') {
        let chapter = chap_str.parse::<i64>().ok()?;
        let verse = if verse_str.is_empty() {
            None
        } else {
            Some(verse_str.parse::<i64>().ok()?)
        };
        let book_part = normalize_for_search(&tokens[..tokens.len() - 1].join(" "));
        if book_part.is_empty() || chapter <= 0 {
            return None;
        }
        return Some((book_part, chapter, verse));
    }

    if let Ok(last_num) = last.parse::<i64>() {
        if last_num <= 0 {
            return None;
        }
        // Check `"Juan 3 16"` (two trailing numbers after book name)
        if tokens.len() >= 3 {
            if let Ok(prev_num) = tokens[tokens.len() - 2].parse::<i64>() {
                if prev_num > 0 {
                    let book_part = normalize_for_search(&tokens[..tokens.len() - 2].join(" "));
                    if !book_part.is_empty() {
                        return Some((book_part, prev_num, Some(last_num)));
                    }
                }
            }
        }
        // Check `"Salmos 23"` (single trailing chapter number)
        let book_part = normalize_for_search(&tokens[..tokens.len() - 1].join(" "));
        if !book_part.is_empty() {
            return Some((book_part, last_num, None));
        }
    }

    None
}

/// Expands common Spanish Bible book abbreviations (normalized, lowercase, no accents)
/// so shorthand queries like `"jn 2"`, `"jn 3 16"`, `"gn 1 1"`, `"1 co 13 4"` match cleanly.
fn expand_spanish_bible_abbreviation(book_query: &str) -> &str {
    match book_query {
        "gn" | "gen" => "genesis",
        "ex" | "exo" => "exodo",
        "lv" | "lev" => "levitico",
        "nm" | "num" => "numeros",
        "dt" | "deut" => "deuteronomio",
        "jos" => "josue",
        "jue" | "juec" => "jueces",
        "rt" => "rut",
        "1 sm" | "1 sam" | "1s" | "1sam" => "1 samuel",
        "2 sm" | "2 sam" | "2s" | "2sam" => "2 samuel",
        "1 r" | "1 re" | "1 rey" | "1re" => "1 reyes",
        "2 r" | "2 re" | "2 rey" | "2re" => "2 reyes",
        "1 cr" | "1 cro" | "1 cron" | "1cr" => "1 cronicas",
        "2 cr" | "2 cro" | "2 cron" | "2cr" => "2 cronicas",
        "esd" => "esdras",
        "neh" => "nehemias",
        "est" => "ester",
        "jb" => "job",
        "sal" | "sl" => "salmos",
        "pr" | "prv" | "prov" => "proverbios",
        "ec" | "ecl" => "eclesiastes",
        "cnt" | "cant" | "ct" => "cantares",
        "is" | "isa" => "isaias",
        "jr" | "jer" => "jeremias",
        "lm" | "lam" => "lamentaciones",
        "ez" | "eze" => "ezequiel",
        "dn" | "dan" => "daniel",
        "os" => "oseas",
        "jl" => "joel",
        "am" => "amos",
        "abd" | "ab" => "abdias",
        "jon" => "jonas",
        "mi" | "miq" => "miqueas",
        "nah" | "na" => "nahum",
        "hab" => "habacuc",
        "sof" => "sofonias",
        "hag" | "hg" => "hageo",
        "zac" | "zc" => "zacarias",
        "mal" | "ml" => "malaquias",
        "mt" | "mat" => "mateo",
        "mc" | "mr" | "mar" => "marcos",
        "lc" | "luc" => "lucas",
        "jn" | "jua" => "juan",
        "hch" | "hech" | "hc" => "hechos",
        "rm" | "ro" | "rom" => "romanos",
        "1 co" | "1 cor" | "1co" | "1cor" => "1 corintios",
        "2 co" | "2 cor" | "2co" | "2cor" => "2 corintios",
        "ga" | "gal" => "galatas",
        "ef" | "efe" => "efesios",
        "flp" | "fil" => "filipenses",
        "col" => "colosenses",
        "1 ts" | "1 tes" | "1ts" | "1tes" => "1 tesalonicenses",
        "2 ts" | "2 tes" | "2ts" | "2tes" => "2 tesalonicenses",
        "1 ti" | "1 tim" | "1ti" | "1tim" => "1 timoteo",
        "2 ti" | "2 tim" | "2ti" | "2tim" => "2 timoteo",
        "tit" | "tt" => "tito",
        "flm" | "film" => "filemon",
        "heb" | "he" => "hebreos",
        "stg" | "stgo" | "sant" => "santiago",
        "1 p" | "1 pe" | "1 ped" | "1p" | "1pe" => "1 pedro",
        "2 p" | "2 pe" | "2 ped" | "2p" | "2pe" => "2 pedro",
        "1 jn" | "1 jua" | "1jn" => "1 juan",
        "2 jn" | "2 jua" | "2jn" => "2 juan",
        "3 jn" | "3 jua" | "3jn" => "3 juan",
        "jud" => "judas",
        "ap" | "apo" | "apoc" => "apocalipsis",
        other => other,
    }
}

fn search_by_reference(
    conn: &Connection,
    bible_code: &str,
    book_query: &str,
    chapter: i64,
    verse: Option<i64>,
    limit: i64,
) -> AppResult<Vec<BibleVerse>> {
    let books = list_bible_books(conn, bible_code)?;
    let expanded = expand_spanish_bible_abbreviation(book_query);
    let matched_book = books
        .iter()
        .find(|b| normalize_for_search(&b.name) == expanded)
        .or_else(|| {
            books
                .iter()
                .find(|b| normalize_for_search(&b.name).starts_with(expanded))
        })
        .or_else(|| {
            books
                .iter()
                .find(|b| normalize_for_search(&b.name).contains(expanded))
        });

    let Some(book) = matched_book else {
        return Ok(Vec::new());
    };

    let list = if let Some(v_num) = verse {
        let mut stmt = conn.prepare(
            r#"
            SELECT id, biblia_codigo, libro_indice, libro_nombre, capitulo, versiculo, titulo_seccion, texto
            FROM biblia_versiculos
            WHERE biblia_codigo = ?1 AND libro_indice = ?2 AND capitulo = ?3 AND versiculo = ?4
            ORDER BY versiculo ASC
            LIMIT ?5
            "#,
        )?;
        let rows = stmt
            .query_map(
                params![bible_code, book.book_index, chapter, v_num, limit.clamp(1, 200)],
                |row| {
                    Ok(BibleVerse {
                        id: row.get(0)?,
                        bible_code: row.get(1)?,
                        book_index: row.get(2)?,
                        book_name: row.get(3)?,
                        chapter: row.get(4)?,
                        verse: row.get(5)?,
                        section_title: row.get(6)?,
                        text: row.get(7)?,
                    })
                },
            )?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    } else {
        let mut stmt = conn.prepare(
            r#"
            SELECT id, biblia_codigo, libro_indice, libro_nombre, capitulo, versiculo, titulo_seccion, texto
            FROM biblia_versiculos
            WHERE biblia_codigo = ?1 AND libro_indice = ?2 AND capitulo = ?3
            ORDER BY versiculo ASC
            LIMIT ?4
            "#,
        )?;
        let rows = stmt
            .query_map(
                params![bible_code, book.book_index, chapter, limit.clamp(1, 200)],
                |row| {
                    Ok(BibleVerse {
                        id: row.get(0)?,
                        bible_code: row.get(1)?,
                        book_index: row.get(2)?,
                        book_name: row.get(3)?,
                        chapter: row.get(4)?,
                        verse: row.get(5)?,
                        section_title: row.get(6)?,
                        text: row.get(7)?,
                    })
                },
            )?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    Ok(list)
}

pub fn search_bible_verses(
    conn: &Connection,
    bible_code: &str,
    raw_query: &str,
    limit: i64,
) -> AppResult<Vec<BibleVerse>> {
    if let Some((book_query, chapter, verse)) = parse_bible_reference(raw_query) {
        let ref_matches =
            search_by_reference(conn, bible_code, &book_query, chapter, verse, limit)?;
        if !ref_matches.is_empty() {
            return Ok(ref_matches);
        }
    }

    let Some(fts_query) = build_safe_fts_query(raw_query) else {
        return Ok(Vec::new());
    };
    let mut stmt = conn.prepare(
        r#"
        SELECT v.id, v.biblia_codigo, v.libro_indice, v.libro_nombre, v.capitulo, v.versiculo, v.titulo_seccion, v.texto
        FROM biblia_versiculos_fts fts
        INNER JOIN biblia_versiculos v
            ON v.biblia_codigo = fts.biblia_codigo
           AND v.libro_indice = fts.libro_indice
           AND v.capitulo = fts.capitulo
           AND v.versiculo = fts.versiculo
        WHERE fts.biblia_codigo = ?1 AND biblia_versiculos_fts MATCH ?2
        LIMIT ?3
        "#,
    )?;
    let list = stmt
        .query_map(params![bible_code, fts_query, limit.clamp(1, 200)], |row| {
            Ok(BibleVerse {
                id: row.get(0)?,
                bible_code: row.get(1)?,
                book_index: row.get(2)?,
                book_name: row.get(3)?,
                chapter: row.get(4)?,
                verse: row.get(5)?,
                section_title: row.get(6)?,
                text: row.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

/// Admin-only: imports a local Bible JSON file, copies it to `app_data_dir/bibles/`,
/// and indexes it into SQLite + FTS5 via `BibleAdapterRegistry`.
pub fn import_bible_file(
    conn: &Connection,
    actor: &User,
    source_path: &Path,
    bibles_dir: &Path,
) -> AppResult<String> {
    import_bible_file_with_metadata(conn, actor, source_path, bibles_dir, None, None, true, true)
}

pub fn import_bible_file_with_metadata(
    conn: &Connection,
    actor: &User,
    source_path: &Path,
    bibles_dir: &Path,
    custom_name: Option<&str>,
    custom_code: Option<&str>,
    is_public_domain: bool,
    certification_accepted: bool,
) -> AppResult<String> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can import Bible JSON files.".to_string(),
        ));
    }
    if !certification_accepted {
        return Err(AppError::Validation(
            "Debes marcar la casilla de certificación legal antes de importar la Biblia."
                .to_string(),
        ));
    }
    let raw_json = fs::read_to_string(source_path)?;
    let fallback_code = custom_code
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_uppercase())
        .or_else(|| {
            source_path
                .file_stem()
                .and_then(|s| s.to_str())
                .map(|s| s.to_uppercase())
        });

    let target_subdir = if is_public_domain {
        bibles_dir.join("public")
    } else {
        bibles_dir.join("licensed")
    };
    fs::create_dir_all(&target_subdir)?;

    let code = index_bible_from_json_with_overrides(
        conn,
        &raw_json,
        fallback_code.as_deref(),
        custom_code,
        custom_name,
        None,
    )?;
    let stored_path = target_subdir.join(format!("{code}.json"));
    fs::write(&stored_path, &raw_json)?;

    let license_type = if is_public_domain {
        "dominio_publico"
    } else {
        "licenciada"
    };
    let certified_at = Utc::now().to_rfc3339();

    conn.execute(
        r#"
        UPDATE biblias
        SET ruta_json_local = ?1,
            es_dominio_publico = ?2,
            tipo_licencia = ?3,
            certificacion_aceptada = 1,
            certificado_en = ?4,
            certificado_por = ?5,
            actualizado_en = ?4
        WHERE codigo = ?6
        "#,
        params![
            stored_path.to_string_lossy().to_string(),
            is_public_domain as i64,
            license_type,
            &certified_at,
            &actor.uuid,
            &code
        ],
    )?;

    Ok(code)
}

pub fn get_bible_by_code(conn: &Connection, code: &str) -> AppResult<BibleVersion> {
    let sql = format!("{BIBLE_VERSION_SELECT} WHERE b.codigo = ?1");
    conn.query_row(&sql, params![code], map_bible_version_row)
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Biblia '{code}' no encontrada.")))
}

/// Admin-only: updates a Bible version's metadata (name, code, language, attribution, copyright, color, default, active).
pub fn update_bible_metadata(
    conn: &Connection,
    actor: &User,
    original_code: &str,
    new_code: &str,
    new_name: &str,
    language_name: Option<&str>,
    attribution: Option<&str>,
    copyright_notice: Option<&str>,
    color: Option<&str>,
    is_default: bool,
    active: bool,
) -> AppResult<BibleVersion> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can edit Bible versions.".to_string(),
        ));
    }

    let existing = get_bible_by_code(conn, original_code)?;
    let clean_code = new_code.trim().to_uppercase();
    let clean_name = new_name.trim();
    if clean_code.is_empty() || clean_name.is_empty() {
        return Err(AppError::Validation(
            "El nombre y el código de la Biblia son obligatorios.".to_string(),
        ));
    }
    if clean_code.chars().count() > 16 {
        return Err(AppError::Validation(
            "El código de la Biblia no puede superar los 16 caracteres.".to_string(),
        ));
    }
    if clean_name.chars().count() > 80 {
        return Err(AppError::Validation(
            "El nombre de la Biblia no puede superar los 80 caracteres.".to_string(),
        ));
    }
    if original_code == "RV1909" && clean_code != "RV1909" {
        return Err(AppError::Validation(
            "El código de la Biblia base RV1909 no puede modificarse.".to_string(),
        ));
    }

    let clean_lang = language_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&existing.language_name)
        .to_string();
    let clean_attr = attribution
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(160).collect::<String>());
    let clean_copy = copyright_notice
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(240).collect::<String>());
    let clean_color = sanitize_bible_color(color);
    let effective_default = is_default && active;
    let now = Utc::now().to_rfc3339();

    if clean_code == original_code {
        conn.execute(
            r#"
            UPDATE biblias
            SET nombre = ?1, idioma_nombre = ?2, atribucion = ?3, aviso_copyright = ?4,
                color = ?5, activa = ?6, actualizado_en = ?7
            WHERE codigo = ?8
            "#,
            params![
                clean_name,
                clean_lang,
                clean_attr,
                clean_copy,
                clean_color,
                active as i64,
                now,
                original_code
            ],
        )?;
    } else {
        let collision: i64 = conn.query_row(
            "SELECT COUNT(1) FROM biblias WHERE codigo = ?1",
            params![&clean_code],
            |row| row.get(0),
        )?;
        if collision > 0 {
            return Err(AppError::Validation(format!(
                "Ya existe una Biblia registrada con el código '{clean_code}'."
            )));
        }

        // Insert updated parent row first so FK constraints remain valid while moving child records
        conn.execute(
            r#"
            INSERT INTO biblias (
                codigo, nombre, idioma_nombre, ruta_json_local, formato,
                tiene_titulos, es_dominio_publico, atribucion, aviso_copyright, color, por_defecto, activa, actualizado_en
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 0, ?11, ?12)
            "#,
            params![
                &clean_code,
                clean_name,
                clean_lang,
                existing.local_json_path,
                existing.format,
                existing.has_titles as i64,
                existing.is_public_domain as i64,
                clean_attr,
                clean_copy,
                clean_color,
                active as i64,
                now
            ],
        )?;

        conn.execute(
            "UPDATE biblia_libros SET biblia_codigo = ?1 WHERE biblia_codigo = ?2",
            params![&clean_code, original_code],
        )?;
        conn.execute(
            "UPDATE biblia_versiculos SET biblia_codigo = ?1 WHERE biblia_codigo = ?2",
            params![&clean_code, original_code],
        )?;
        conn.execute(
            "UPDATE biblia_versiculos_fts SET biblia_codigo = ?1 WHERE biblia_codigo = ?2",
            params![&clean_code, original_code],
        )?;
        conn.execute(
            "UPDATE biblia_favoritos SET biblia_codigo = ?1 WHERE biblia_codigo = ?2",
            params![&clean_code, original_code],
        )?;
        conn.execute("DELETE FROM biblias WHERE codigo = ?1", params![original_code])?;
    }

    apply_bible_default(conn, &clean_code, effective_default)?;

    get_bible_by_code(conn, &clean_code)
}

pub fn set_bible_active(conn: &Connection, actor: &User, bible_code: &str, active: bool) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can activate or deactivate Bibles.".to_string(),
        ));
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE biblias SET activa = ?1, por_defecto = CASE WHEN ?1 = 0 THEN 0 ELSE por_defecto END, actualizado_en = ?2 WHERE codigo = ?3",
        params![active as i64, now, bible_code],
    )?;
    enforce_single_bible_default(conn)?;
    Ok(())
}

pub fn delete_bible(
    conn: &Connection,
    actor: &User,
    bible_code: &str,
    admin_password: Option<&str>,
) -> AppResult<()> {
    if !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can delete Bible versions.".to_string(),
        ));
    }
    if bible_code.eq_ignore_ascii_case("RV1909") {
        return Err(AppError::Validation(
            "La versión base de dominio público RV1909 no puede eliminarse.".to_string(),
        ));
    }

    let meta: Option<(String, Option<String>, i64)> = conn
        .query_row(
            "SELECT nombre, ruta_json_local, es_dominio_publico FROM biblias WHERE codigo = ?1",
            params![bible_code],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .optional()?;
    let (bible_name, local_path, is_public_domain) =
        meta.ok_or_else(|| AppError::NotFound("Versión bíblica no encontrada.".to_string()))?;

    // Licensed Bibles require explicit administrator password confirmation for permanent deletion
    if is_public_domain == 0 {
        let pwd = admin_password.unwrap_or("");
        crate::services::audit_service::verify_admin_password(conn, actor, pwd)?;
    }

    conn.execute_batch("SAVEPOINT delete_bible_tx;")?;
    let tx_res: AppResult<()> = (|| {
        conn.execute(
            "DELETE FROM biblia_favoritos WHERE biblia_codigo = ?1",
            params![bible_code],
        )?;
        conn.execute(
            "DELETE FROM biblia_versiculos_fts WHERE biblia_codigo = ?1",
            params![bible_code],
        )?;
        conn.execute(
            "DELETE FROM biblia_versiculos WHERE biblia_codigo = ?1",
            params![bible_code],
        )?;
        conn.execute(
            "DELETE FROM biblia_libros WHERE biblia_codigo = ?1",
            params![bible_code],
        )?;
        conn.execute("DELETE FROM biblias WHERE codigo = ?1", params![bible_code])?;
        Ok(())
    })();

    match tx_res {
        Ok(()) => {
            conn.execute_batch("RELEASE SAVEPOINT delete_bible_tx;")?;
            let _ = enforce_single_bible_default(conn);
        }
        Err(err) => {
            let _ = conn.execute_batch(
                "ROLLBACK TO SAVEPOINT delete_bible_tx; RELEASE SAVEPOINT delete_bible_tx;",
            );
            return Err(err);
        }
    }

    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        if is_public_domain == 0 {
            "eliminar_licencia"
        } else {
            "eliminar_definitivo"
        },
        "biblia",
        bible_code,
        &bible_name,
        Some(if is_public_domain == 0 {
            "Eliminación definitiva de Biblia con licencia"
        } else {
            "Eliminación de Biblia de dominio público"
        }),
    );

    // Remove the physical JSON file from disk (bibles/licensed/ or bibles/public/) so no unlicensed copy remains
    if let Some(path_str) = local_path.filter(|s| !s.trim().is_empty()) {
        let path = std::path::Path::new(&path_str);
        if path.exists() {
            let _ = fs::remove_file(path);
        }
    }

    Ok(())
}

pub fn list_bible_favorites(conn: &Connection, actor: &User) -> AppResult<Vec<BibleFavorite>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, usuario_uuid, biblia_codigo, libro_indice, libro_nombre,
               capitulo_indice, capitulo, versiculo_indice, versiculo, extracto, creado_en
        FROM biblia_favoritos
        WHERE usuario_uuid = ?1
        ORDER BY creado_en DESC
        "#,
    )?;
    let list = stmt
        .query_map(params![&actor.uuid], |row| {
            Ok(BibleFavorite {
                uuid: row.get(0)?,
                user_uuid: row.get(1)?,
                bible_code: row.get(2)?,
                book_index: row.get(3)?,
                book_name: row.get(4)?,
                chapter_index: row.get(5)?,
                chapter: row.get(6)?,
                verse_index: row.get(7)?,
                verse: row.get(8)?,
                excerpt: row.get(9)?,
                created_at: row.get(10)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn add_bible_favorite(
    conn: &Connection,
    actor: &User,
    bible_code: &str,
    book_index: i64,
    book_name: &str,
    chapter: i64,
    verse: i64,
    excerpt: &str,
) -> AppResult<BibleFavorite> {
    let uuid = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        INSERT INTO biblia_favoritos (
            uuid, usuario_uuid, biblia_codigo, libro_indice, libro_nombre,
            capitulo_indice, capitulo, versiculo_indice, versiculo, extracto, creado_en, actualizado_en
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)
        "#,
        params![
            &uuid,
            &actor.uuid,
            bible_code,
            book_index,
            book_name,
            chapter - 1,
            chapter,
            verse - 1,
            verse,
            excerpt,
            &now
        ],
    )?;

    Ok(BibleFavorite {
        uuid,
        user_uuid: actor.uuid.clone(),
        bible_code: bible_code.to_string(),
        book_index,
        book_name: book_name.to_string(),
        chapter_index: chapter - 1,
        chapter,
        verse_index: verse - 1,
        verse,
        excerpt: excerpt.to_string(),
        created_at: now,
    })
}

pub fn remove_bible_favorite(conn: &Connection, actor: &User, favorite_uuid: &str) -> AppResult<()> {
    conn.execute(
        "DELETE FROM biblia_favoritos WHERE uuid = ?1 AND usuario_uuid = ?2",
        params![favorite_uuid, &actor.uuid],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;

    #[test]
    fn searches_bible_by_reference_and_fts_text() {
        let conn = DatabaseManager::in_memory().open_and_migrate().unwrap();

        // Direct reference lookup (accent-insensitive)
        let ref_res = search_bible_verses(&conn, "RV1909", "genesis 1:1", 20).unwrap();
        assert_eq!(ref_res.len(), 1);
        assert_eq!(ref_res[0].chapter, 1);
        assert_eq!(ref_res[0].verse, 1);

        // Full-text FTS5 search
        let text_res = search_bible_verses(&conn, "RV1909", "principio", 20).unwrap();
        assert!(!text_res.is_empty());
    }

    #[test]
    fn separates_public_domain_and_licensed_bibles_with_certification_audit() {
        use crate::domain::UserRole;
        let conn = DatabaseManager::in_memory().open_and_migrate().unwrap();
        let tmp = tempfile::tempdir().unwrap();
        let sample_json = r#"{"meta":{"code":"TEST","name":"Biblia Test","language":"Español"},"verses":[{"book":1,"book_name":"Génesis","chapter":1,"verse":1,"text":"En el principio creó Dios."}]}"#;
        let src = tmp.path().join("sample.json");
        fs::write(&src, sample_json).unwrap();
        let bibles_dir = tmp.path().join("bibles");

        let admin = User {
            uuid: "admin-1".into(),
            username: "admin".into(),
            display_name: "Admin".into(),
            first_name: None,
            last_name: None,
            mother_last_name: None,
            person_uuid: None,
            person_reference: None,
            role: UserRole::Administrator,
            roles: vec![UserRole::Administrator],
            is_church_account: false,
            has_password: true,
            active: true,
            updated_at: Utc::now().to_rfc3339(),
        };

        // Must reject import without certification
        assert!(import_bible_file_with_metadata(
            &conn,
            &admin,
            &src,
            &bibles_dir,
            Some("Sin Cert"),
            Some("NOCERT"),
            true,
            false
        )
        .is_err());

        // Public domain -> bibles/public/PUB1.json
        let pub_code = import_bible_file_with_metadata(
            &conn,
            &admin,
            &src,
            &bibles_dir,
            Some("Biblia Pública"),
            Some("PUB1"),
            true,
            true,
        )
        .unwrap();
        let pub_bible = get_bible_by_code(&conn, &pub_code).unwrap();
        assert!(pub_bible.is_public_domain);
        assert_eq!(pub_bible.license_type, "dominio_publico");
        assert!(pub_bible.certification_accepted);
        assert!(pub_bible.certified_at.is_some());
        assert!(bibles_dir.join("public").join("PUB1.json").exists());

        // Licensed -> bibles/licensed/LIC1.json (separate folder!)
        let lic_code = import_bible_file_with_metadata(
            &conn,
            &admin,
            &src,
            &bibles_dir,
            Some("Biblia Licenciada"),
            Some("LIC1"),
            false,
            true,
        )
        .unwrap();
        let lic_bible = get_bible_by_code(&conn, &lic_code).unwrap();
        assert!(!lic_bible.is_public_domain);
        assert_eq!(lic_bible.license_type, "licenciada");
        assert!(lic_bible.certification_accepted);
        assert!(lic_bible.certified_at.is_some());
        let lic_file = bibles_dir.join("licensed").join("LIC1.json");
        assert!(lic_file.exists());
        assert!(!bibles_dir.join("public").join("LIC1.json").exists());

        // Add a favorite on the licensed Bible, then verify password-protected full purge (DB + favorites + disk file)
        let admin_hash = crate::services::auth::security::hash_secret("Admin123!").unwrap();
        conn.execute(
            "INSERT INTO usuarios (uuid, usuario, nombre_visible, rol, hash_contrasena, activo, actualizado_en) VALUES (?1, 'admin', 'Admin', 'Administrador', ?2, 1, '2026-01-01T00:00:00Z')",
            params![&admin.uuid, &admin_hash],
        )
        .unwrap();
        add_bible_favorite(&conn, &admin, &lic_code, 1, "Génesis", 1, 1, "En el principio").unwrap();
        assert_eq!(list_bible_favorites(&conn, &admin).unwrap().len(), 1);

        assert!(
            delete_bible(&conn, &admin, &lic_code, Some("wrong")).is_err(),
            "deleting a licensed Bible with wrong password must fail"
        );
        delete_bible(&conn, &admin, &lic_code, Some("Admin123!")).unwrap();
        assert!(!lic_file.exists(), "licensed JSON file must be removed from disk");
        assert_eq!(
            list_bible_favorites(&conn, &admin).unwrap().len(),
            0,
            "all favorites for deleted licensed Bible must be purged"
        );
        assert!(get_bible_by_code(&conn, &lic_code).is_err());
    }
}
