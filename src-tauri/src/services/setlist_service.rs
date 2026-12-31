use crate::error::{AppError, AppResult};
use crate::models::{Setlist, SetlistItem, User};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use uuid::Uuid;

fn default_item_type() -> String {
    "song".to_string()
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetlistItemInput {
    #[serde(default = "default_item_type")]
    pub item_type: String,
    pub song_uuid: Option<String>,
    #[serde(default)]
    pub transpose_semitones: i64,
    pub bible_code: Option<String>,
    pub bible_book_index: Option<i64>,
    pub bible_book_name: Option<String>,
    pub bible_chapter: Option<i64>,
    pub bible_verse_start: Option<i64>,
    pub bible_verse_end: Option<i64>,
    pub alert_uuid: Option<String>,
    pub title_snapshot: Option<String>,
    pub body_snapshot: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetlistInput {
    pub uuid: Option<String>,
    pub name: String,
    pub service_date: Option<String>,
    pub items: Vec<SetlistItemInput>,
}

/// Idempotently upgrades `lista_culto_items` so a setlist can hold mixed worship items
/// (`cancion`, `biblia`, `alerta`) while preserving 100% of existing song items.
pub fn ensure_setlist_mixed_items_schema(conn: &Connection) -> AppResult<()> {
    let mut stmt = conn.prepare("PRAGMA table_info(lista_culto_items)")?;
    let cols: Vec<String> = stmt
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<Result<Vec<_>, _>>()?;
    drop(stmt);

    if cols.iter().any(|c| c == "tipo_item") {
        return Ok(());
    }

    conn.execute_batch(
        r#"
        PRAGMA foreign_keys = OFF;
        BEGIN IMMEDIATE;

        CREATE TABLE lista_culto_items_nueva (
            uuid TEXT PRIMARY KEY,
            lista_culto_uuid TEXT NOT NULL REFERENCES listas_culto(uuid) ON DELETE CASCADE,
            orden INTEGER NOT NULL,
            tipo_item TEXT NOT NULL DEFAULT 'cancion' CHECK(tipo_item IN ('cancion', 'biblia', 'alerta')),
            cancion_uuid TEXT REFERENCES canciones(uuid) ON DELETE CASCADE,
            semitonos_transposicion INTEGER NOT NULL DEFAULT 0,
            biblia_codigo TEXT,
            biblia_libro_indice INTEGER,
            biblia_libro_nombre TEXT,
            biblia_capitulo INTEGER,
            biblia_versiculo_inicio INTEGER,
            biblia_versiculo_fin INTEGER,
            alerta_uuid TEXT,
            titulo_snapshot TEXT,
            cuerpo_snapshot TEXT,
            notas TEXT
        );

        INSERT INTO lista_culto_items_nueva (
            uuid, lista_culto_uuid, orden, tipo_item, cancion_uuid, semitonos_transposicion, notas
        )
        SELECT uuid, lista_culto_uuid, orden, 'cancion', cancion_uuid, semitonos_transposicion, notas
        FROM lista_culto_items;

        DROP TABLE lista_culto_items;
        ALTER TABLE lista_culto_items_nueva RENAME TO lista_culto_items;

        CREATE INDEX IF NOT EXISTS idx_lista_culto_items_lista
            ON lista_culto_items(lista_culto_uuid, orden);

        COMMIT;
        PRAGMA foreign_keys = ON;
        "#,
    )?;

    Ok(())
}

fn db_kind_to_api(db_kind: &str) -> &'static str {
    match db_kind {
        "biblia" => "bible",
        "alerta" => "alert",
        _ => "song",
    }
}

fn api_kind_to_db(api_kind: &str) -> &'static str {
    match api_kind {
        "bible" | "biblia" => "biblia",
        "alert" | "alerta" => "alerta",
        _ => "cancion",
    }
}

fn format_bible_reference(
    book_name: Option<&str>,
    chapter: Option<i64>,
    verse_start: Option<i64>,
    verse_end: Option<i64>,
) -> String {
    let book = book_name.unwrap_or("Lectura bíblica");
    match (chapter, verse_start, verse_end) {
        (Some(ch), Some(vs), Some(ve)) if ve > vs => format!("{book} {ch}:{vs}-{ve}"),
        (Some(ch), Some(vs), _) => format!("{book} {ch}:{vs}"),
        (Some(ch), None, _) => format!("{book} {ch}"),
        _ => book.to_string(),
    }
}

pub fn list_setlists(conn: &Connection, include_deleted: bool) -> AppResult<Vec<Setlist>> {
    let vigencia_filter = if include_deleted { 0 } else { 1 };
    let mut stmt = conn.prepare(
        "SELECT uuid, nombre, fecha_culto, token_publico, creado_por, actualizado_en, estado_sincronizacion FROM listas_culto WHERE vigencia = ?1 ORDER BY fecha_culto DESC, actualizado_en DESC",
    )?;
    let mut lists = stmt
        .query_map(params![vigencia_filter], |row| {
            Ok(Setlist {
                uuid: row.get(0)?,
                name: row.get(1)?,
                service_date: row.get(2)?,
                public_token: row.get(3)?,
                created_by: row.get(4)?,
                updated_at: row.get(5)?,
                sync_status: row.get(6)?,
                items: Vec::new(),
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    for setlist in &mut lists {
        setlist.items = get_setlist_items(conn, &setlist.uuid)?;
    }
    Ok(lists)
}

pub fn get_setlist_by_uuid(conn: &Connection, uuid: &str) -> AppResult<Setlist> {
    let mut setlist = conn
        .query_row(
            "SELECT uuid, nombre, fecha_culto, token_publico, creado_por, actualizado_en, estado_sincronizacion FROM listas_culto WHERE uuid = ?1",
            params![uuid],
            |row| {
                Ok(Setlist {
                    uuid: row.get(0)?,
                    name: row.get(1)?,
                    service_date: row.get(2)?,
                    public_token: row.get(3)?,
                    created_by: row.get(4)?,
                    updated_at: row.get(5)?,
                    sync_status: row.get(6)?,
                    items: Vec::new(),
                })
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Lista de culto no encontrada.".to_string()))?;

    setlist.items = get_setlist_items(conn, &setlist.uuid)?;
    Ok(setlist)
}

fn get_setlist_items(conn: &Connection, setlist_uuid: &str) -> AppResult<Vec<SetlistItem>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT li.uuid, li.lista_culto_uuid, li.orden, li.tipo_item,
               li.cancion_uuid, c.titulo, c.pagina, c.numero, t.nombre,
               li.semitonos_transposicion,
               li.biblia_codigo, li.biblia_libro_indice, li.biblia_libro_nombre,
               li.biblia_capitulo, li.biblia_versiculo_inicio, li.biblia_versiculo_fin,
               li.alerta_uuid, a.titulo, a.texto,
               li.titulo_snapshot, li.cuerpo_snapshot, li.notas
        FROM lista_culto_items li
        LEFT JOIN canciones c ON c.uuid = li.cancion_uuid
        LEFT JOIN tonos t ON t.id = c.tono_id
        LEFT JOIN alertas a ON a.uuid = li.alerta_uuid
        WHERE li.lista_culto_uuid = ?1
        ORDER BY li.orden ASC
        "#,
    )?;

    let raw_rows = stmt
        .query_map(params![setlist_uuid], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, i64>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, Option<String>>(5)?,
                row.get::<_, Option<String>>(6)?,
                row.get::<_, Option<String>>(7)?,
                row.get::<_, Option<String>>(8)?,
                row.get::<_, i64>(9)?,
                row.get::<_, Option<String>>(10)?,
                row.get::<_, Option<i64>>(11)?,
                row.get::<_, Option<String>>(12)?,
                row.get::<_, Option<i64>>(13)?,
                row.get::<_, Option<i64>>(14)?,
                row.get::<_, Option<i64>>(15)?,
                row.get::<_, Option<String>>(16)?,
                row.get::<_, Option<String>>(17)?,
                row.get::<_, Option<String>>(18)?,
                row.get::<_, Option<String>>(19)?,
                row.get::<_, Option<String>>(20)?,
                row.get::<_, Option<String>>(21)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut items = Vec::with_capacity(raw_rows.len());
    for (
        uuid,
        setlist_uuid,
        sort_order,
        db_kind,
        song_uuid,
        song_title_db,
        song_page,
        song_number,
        tone_name,
        transpose_semitones,
        bible_code,
        bible_book_index,
        bible_book_name,
        bible_chapter,
        bible_verse_start,
        bible_verse_end,
        alert_uuid,
        alert_title_db,
        alert_body_db,
        title_snapshot,
        body_snapshot,
        notes,
    ) in raw_rows
    {
        let item_type = db_kind_to_api(&db_kind).to_string();
        let (song_title, source_subtitle, alert_body) = match item_type.as_str() {
            "bible" => {
                let reference = format_bible_reference(
                    bible_book_name.as_deref(),
                    bible_chapter,
                    bible_verse_start,
                    bible_verse_end,
                );
                let title = title_snapshot
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or(reference);
                (title, bible_code.clone(), None)
            }
            "alert" => {
                let title = alert_title_db
                    .or(title_snapshot)
                    .unwrap_or_else(|| "Alerta".to_string());
                let body = alert_body_db.or(body_snapshot);
                (title, None, body)
            }
            _ => {
                let title = song_title_db
                    .or(title_snapshot)
                    .unwrap_or_else(|| "Canción eliminada".to_string());
                let subtitle = if let Some(ref suuid) = song_uuid {
                    match crate::services::source_service::get_song_primary_subtitle(conn, suuid)? {
                        Some(sub) if !sub.trim().is_empty() => Some(sub),
                        Some(_) => None,
                        None => {
                            let mut parts = Vec::new();
                            if let Some(p) = song_page.filter(|s| !s.trim().is_empty()) {
                                parts.push(format!("Pág. {p}"));
                            }
                            if let Some(n) = song_number.filter(|s| !s.trim().is_empty()) {
                                parts.push(format!("#{n}"));
                            }
                            if parts.is_empty() {
                                None
                            } else {
                                Some(parts.join(" · "))
                            }
                        }
                    }
                } else {
                    None
                };
                (title, subtitle, None)
            }
        };

        items.push(SetlistItem {
            uuid,
            setlist_uuid,
            sort_order,
            item_type,
            song_uuid,
            song_title,
            source_subtitle,
            tone_name,
            transpose_semitones,
            bible_code,
            bible_book_index,
            bible_book_name,
            bible_chapter,
            bible_verse_start,
            bible_verse_end,
            alert_uuid,
            alert_body,
            notes,
        });
    }

    Ok(items)
}

pub fn save_setlist(conn: &Connection, actor: &User, input: SetlistInput) -> AppResult<Setlist> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Solo Editores y Administradores pueden crear o editar listas de culto.".to_string(),
        ));
    }
    if input.name.trim().is_empty() {
        return Err(AppError::Validation(
            "El nombre de la lista de culto es obligatorio.".to_string(),
        ));
    }
    let now = Utc::now().to_rfc3339();
    let is_update = input.uuid.as_ref().map(|u| !u.is_empty()).unwrap_or(false);
    let setlist_uuid = input
        .uuid
        .filter(|u| !u.is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());

    conn.execute(
        r#"
        INSERT INTO listas_culto (
            uuid, nombre, fecha_culto, creado_por, fecha_creacion,
            modificado_por, fecha_modificacion, activo, vigencia,
            actualizado_en, estado_sincronizacion
        )
        VALUES (?1, ?2, ?3, ?4, ?5, ?4, ?5, 1, 1, ?5, 'pending')
        ON CONFLICT(uuid) DO UPDATE SET
            nombre = excluded.nombre,
            fecha_culto = excluded.fecha_culto,
            modificado_por = excluded.modificado_por,
            fecha_modificacion = excluded.fecha_modificacion,
            actualizado_en = excluded.actualizado_en,
            estado_sincronizacion = 'pending'
        "#,
        params![
            &setlist_uuid,
            input.name.trim(),
            input.service_date,
            &actor.uuid,
            &now
        ],
    )?;

    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        if is_update { "modificar" } else { "crear" },
        "lista_culto",
        &setlist_uuid,
        input.name.trim(),
        None,
    );

    conn.execute(
        "DELETE FROM lista_culto_items WHERE lista_culto_uuid = ?1",
        params![&setlist_uuid],
    )?;

    for (idx, item) in input.items.iter().enumerate() {
        let db_kind = api_kind_to_db(&item.item_type);
        let clean_notes = item
            .notes
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);

        conn.execute(
            r#"
            INSERT INTO lista_culto_items (
                uuid, lista_culto_uuid, orden, tipo_item, cancion_uuid,
                semitonos_transposicion, biblia_codigo, biblia_libro_indice,
                biblia_libro_nombre, biblia_capitulo, biblia_versiculo_inicio,
                biblia_versiculo_fin, alerta_uuid, titulo_snapshot, cuerpo_snapshot, notas
            )
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
            "#,
            params![
                Uuid::new_v4().to_string(),
                &setlist_uuid,
                (idx + 1) as i64,
                db_kind,
                if db_kind == "cancion" {
                    item.song_uuid.as_deref()
                } else {
                    None
                },
                item.transpose_semitones.clamp(-11, 11),
                item.bible_code.as_deref(),
                item.bible_book_index,
                item.bible_book_name.as_deref(),
                item.bible_chapter,
                item.bible_verse_start,
                item.bible_verse_end,
                item.alert_uuid.as_deref(),
                item.title_snapshot.as_deref(),
                item.body_snapshot.as_deref(),
                clean_notes
            ],
        )?;
    }

    get_setlist_by_uuid(conn, &setlist_uuid)
}

pub fn duplicate_setlist(
    conn: &Connection,
    actor: &User,
    source_uuid: &str,
    new_name: Option<String>,
    new_date: Option<String>,
) -> AppResult<Setlist> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Solo Editores y Administradores pueden duplicar listas de culto.".to_string(),
        ));
    }
    let original = get_setlist_by_uuid(conn, source_uuid)?;
    let target_name = new_name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| format!("{} (Copia)", original.name));
    let target_date = new_date.or(original.service_date.clone());

    let items = original
        .items
        .into_iter()
        .map(|item| SetlistItemInput {
            item_type: item.item_type,
            song_uuid: item.song_uuid,
            transpose_semitones: item.transpose_semitones,
            bible_code: item.bible_code,
            bible_book_index: item.bible_book_index,
            bible_book_name: item.bible_book_name,
            bible_chapter: item.bible_chapter,
            bible_verse_start: item.bible_verse_start,
            bible_verse_end: item.bible_verse_end,
            alert_uuid: item.alert_uuid,
            title_snapshot: Some(item.song_title),
            body_snapshot: item.alert_body,
            notes: item.notes,
        })
        .collect();

    save_setlist(
        conn,
        actor,
        SetlistInput {
            uuid: None,
            name: target_name,
            service_date: target_date,
            items,
        },
    )
}

pub fn delete_setlist(conn: &Connection, actor: &User, setlist_uuid: &str) -> AppResult<()> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Solo Editores y Administradores pueden eliminar listas de culto.".to_string(),
        ));
    }
    let name: String = conn
        .query_row(
            "SELECT nombre FROM listas_culto WHERE uuid = ?1 AND vigencia = 1",
            params![setlist_uuid],
            |row| row.get(0),
        )
        .unwrap_or_else(|_| setlist_uuid.to_string());
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE listas_culto
        SET activo = 0, vigencia = 0, eliminado_en = ?2, eliminado_por = ?3,
            modificado_por = ?3, fecha_modificacion = ?2, actualizado_en = ?2,
            estado_sincronizacion = 'pending'
        WHERE uuid = ?1
        "#,
        params![setlist_uuid, &now, &actor.uuid],
    )?;
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "eliminar_logico",
        "lista_culto",
        setlist_uuid,
        &name,
        None,
    );
    Ok(())
}

pub fn restore_setlist(
    conn: &Connection,
    actor: &User,
    setlist_uuid: &str,
) -> AppResult<Setlist> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Solo Editores y Administradores pueden restaurar listas de culto.".to_string(),
        ));
    }
    let name: String = conn
        .query_row(
            "SELECT nombre FROM listas_culto WHERE uuid = ?1",
            params![setlist_uuid],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Lista de culto no encontrada.".to_string()))?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE listas_culto
        SET activo = 1, vigencia = 1, eliminado_en = NULL, eliminado_por = NULL,
            modificado_por = ?3, fecha_modificacion = ?2, actualizado_en = ?2,
            estado_sincronizacion = 'pending'
        WHERE uuid = ?1
        "#,
        params![setlist_uuid, &now, &actor.uuid],
    )?;
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "restaurar",
        "lista_culto",
        setlist_uuid,
        &name,
        None,
    );
    get_setlist_by_uuid(conn, setlist_uuid)
}

pub fn format_setlist_for_whatsapp(setlist: &Setlist) -> String {
    let mut lines = Vec::new();
    let header = match &setlist.service_date {
        Some(date) if !date.is_empty() => format!("*{}* ({})", setlist.name, date),
        _ => format!("*{}*", setlist.name),
    };
    lines.push(header);
    lines.push(String::new());

    for (idx, item) in setlist.items.iter().enumerate() {
        let mut entry = match item.item_type.as_str() {
            "bible" => {
                let ver = item
                    .bible_code
                    .as_deref()
                    .map(|c| format!(" ({c})"))
                    .unwrap_or_default();
                format!("{}. 📖 {}{}", idx + 1, item.song_title, ver)
            }
            "alert" => format!("{}. 🔔 {}", idx + 1, item.song_title),
            _ => {
                let mut line = format!("{}. 🎵 {}", idx + 1, item.song_title);
                if let Some(sub) = item.source_subtitle.as_deref().filter(|s| !s.is_empty()) {
                    line.push_str(&format!(" ({sub})"));
                }
                if let Some(tone) = &item.tone_name {
                    line.push_str(&format!(" [{tone}]"));
                }
                if item.transpose_semitones != 0 {
                    let sign = if item.transpose_semitones > 0 { "+" } else { "" };
                    line.push_str(&format!(" ({}{} st)", sign, item.transpose_semitones));
                }
                line
            }
        };
        if let Some(notes) = &item.notes {
            if !notes.trim().is_empty() {
                entry.push_str(&format!(" — {}", notes.trim()));
            }
        }
        lines.push(entry);
    }

    lines.join("\n")
}

/// Encodes UTF-8 Spanish text into WinAnsi (Windows-1252) bytes escaped for PDF string literals.
fn pdf_escape_winansi(text: &str) -> String {
    let mut out = String::with_capacity(text.len() * 2);
    for ch in text.chars() {
        let code: u8 = match ch {
            '\u{0020}'..='\u{007E}' => ch as u8,
            '¡' => 0xA1,
            '¿' => 0xBF,
            'Á' => 0xC1,
            'É' => 0xC9,
            'Í' => 0xCD,
            'Ó' => 0xD3,
            'Ú' => 0xDA,
            'Ü' => 0xDC,
            'Ñ' => 0xD1,
            'á' => 0xE1,
            'é' => 0xE9,
            'í' => 0xED,
            'ó' => 0xF3,
            'ú' => 0xFA,
            'ü' => 0xFC,
            'ñ' => 0xF1,
            '°' => 0xB0,
            '·' => 0xB7,
            '•' => 0x95,
            '–' => 0x96,
            '—' => 0x97,
            '→' => b'>',
            _ => b'?',
        };
        match code {
            b'(' => out.push_str("\\("),
            b')' => out.push_str("\\)"),
            b'\\' => out.push_str("\\\\"),
            0x20..=0x7E => out.push(code as char),
            _ => out.push_str(&format!("\\{:03o}", code)),
        }
    }
    out
}

fn wrap_pdf_line(text: &str, max_chars: usize) -> Vec<String> {
    let mut result = Vec::new();
    let mut current = String::new();
    for word in text.split_whitespace() {
        if current.is_empty() {
            current.push_str(word);
        } else if current.chars().count() + 1 + word.chars().count() <= max_chars {
            current.push(' ');
            current.push_str(word);
        } else {
            result.push(current);
            current = word.to_string();
        }
    }
    if !current.is_empty() {
        result.push(current);
    }
    if result.is_empty() {
        result.push(String::new());
    }
    result
}

/// Generates a clean, multi-page PDF 1.4 document of the setlist and writes it to `output_path`.
pub fn export_setlist_pdf(
    conn: &Connection,
    setlist_uuid: &str,
    output_path: &std::path::Path,
) -> AppResult<()> {
    let setlist = get_setlist_by_uuid(conn, setlist_uuid)?;
    let church_name: Option<String> = conn
        .query_row("SELECT nombre FROM configuracion_iglesia LIMIT 1", [], |r| r.get(0))
        .optional()?;

    // Build styled lines: (font_key, size_pt, gray_0_to_1, indent_x, text, extra_gap_after)
    let mut rows: Vec<(&'static str, f32, f32, f32, String, f32)> = Vec::new();

    if let Some(church) = church_name.filter(|s| !s.trim().is_empty()) {
        rows.push(("F2", 10.0, 0.35, 50.0, church.to_uppercase(), 4.0));
    }
    rows.push(("F2", 18.0, 0.08, 50.0, setlist.name.clone(), 6.0));

    let date_label = setlist
        .service_date
        .as_deref()
        .filter(|s| !s.is_empty())
        .unwrap_or("Sin fecha");
    rows.push((
        "F1",
        10.0,
        0.35,
        50.0,
        format!("Fecha: {}   •   {} elementos en el orden del culto", date_label, setlist.items.len()),
        14.0,
    ));

    if setlist.items.is_empty() {
        rows.push(("F1", 11.0, 0.45, 50.0, "Esta lista de culto aún no tiene elementos.".to_string(), 8.0));
    } else {
        for (idx, item) in setlist.items.iter().enumerate() {
            let kind_tag = match item.item_type.as_str() {
                "bible" => "[Biblia]",
                "alert" => "[Alerta]",
                _ => "[Canción]",
            };
            let mut headline = format!("{}. {} {}", idx + 1, kind_tag, item.song_title);
            if item.item_type == "song" {
                if let Some(tone) = item.tone_name.as_deref() {
                    headline.push_str(&format!("  [Tono: {tone}]"));
                }
                if item.transpose_semitones != 0 {
                    let sign = if item.transpose_semitones > 0 { "+" } else { "" };
                    headline.push_str(&format!(" ({}{} st)", sign, item.transpose_semitones));
                }
            }
            for (li, line) in wrap_pdf_line(&headline, 76).into_iter().enumerate() {
                rows.push(("F2", 11.5, 0.1, if li == 0 { 50.0 } else { 66.0 }, line, 2.0));
            }

            if let Some(sub) = item.source_subtitle.as_deref().filter(|s| !s.trim().is_empty()) {
                rows.push(("F1", 9.5, 0.4, 66.0, sub.to_string(), 2.0));
            }
            if item.item_type == "alert" {
                if let Some(body) = item.alert_body.as_deref().filter(|s| !s.trim().is_empty()) {
                    for line in wrap_pdf_line(body, 82) {
                        rows.push(("F1", 9.5, 0.35, 66.0, line, 2.0));
                    }
                }
            }
            if let Some(notes) = item.notes.as_deref().filter(|s| !s.trim().is_empty()) {
                for line in wrap_pdf_line(&format!("Nota: {}", notes.trim()), 82) {
                    rows.push(("F1", 9.5, 0.28, 66.0, line, 2.0));
                }
            }
            // Spacing after item
            if let Some(last) = rows.last_mut() {
                last.5 += 7.0;
            }
        }
    }

    // Paginate onto Letter (612 x 792 pt) pages
    let mut pages_streams: Vec<String> = Vec::new();
    let mut stream = String::new();
    let mut y: f32 = 742.0;

    let flush_header_rule = |s: &mut String, rule_y: f32| {
        s.push_str(&format!(
            "0.82 G 0.7 w 50 {:.1} m 562 {:.1} l S\n",
            rule_y, rule_y
        ));
    };

    for (idx, (font, size, gray, x, text, gap)) in rows.into_iter().enumerate() {
        let line_h = size + 3.5 + gap;
        if y - line_h < 56.0 {
            pages_streams.push(stream);
            stream = String::new();
            y = 742.0;
        }
        let escaped = pdf_escape_winansi(&text);
        stream.push_str(&format!(
            "BT /{font} {size:.1} Tf {gray:.2} g {x:.1} {y:.1} Td ({escaped}) Tj ET\n"
        ));
        // Draw separator line right after the metadata row (index 2 or 1 if no church)
        if idx == 2 && y > 680.0 {
            flush_header_rule(&mut stream, y - 6.0);
        }
        y -= line_h;
    }
    if !stream.is_empty() || pages_streams.is_empty() {
        pages_streams.push(stream);
    }

    // Assemble PDF objects:
    // 1: Catalog, 2: Pages, 3: Helvetica (WinAnsi), 4: Helvetica-Bold (WinAnsi)
    // For each page i: content_obj = 5 + 2*i, page_obj = 6 + 2*i
    let mut objects: Vec<String> = Vec::new();
    let page_count = pages_streams.len();
    let kids: Vec<String> = (0..page_count).map(|i| format!("{} 0 R", 6 + i * 2)).collect();

    objects.push("<< /Type /Catalog /Pages 2 0 R >>".to_string());
    objects.push(format!(
        "<< /Type /Pages /Kids [{}] /Count {} >>",
        kids.join(" "),
        page_count
    ));
    objects.push(
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
            .to_string(),
    );
    objects.push(
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
            .to_string(),
    );

    for (i, content) in pages_streams.into_iter().enumerate() {
        let content_id = 5 + i * 2;
        objects.push(format!(
            "<< /Length {} >>\nstream\n{}endstream",
            content.len(),
            content
        ));
        objects.push(format!(
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {} 0 R >>",
            content_id
        ));
    }

    let mut pdf_bytes: Vec<u8> = Vec::new();
    pdf_bytes.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    let mut offsets: Vec<usize> = vec![0];

    for (i, obj) in objects.iter().enumerate() {
        offsets.push(pdf_bytes.len());
        let header = format!("{} 0 obj\n{}\nendobj\n", i + 1, obj);
        pdf_bytes.extend_from_slice(header.as_bytes());
    }

    let xref_offset = pdf_bytes.len();
    pdf_bytes.extend_from_slice(format!("xref\n0 {}\n", objects.len() + 1).as_bytes());
    pdf_bytes.extend_from_slice(b"0000000000 65535 f \n");
    for off in offsets.iter().skip(1) {
        pdf_bytes.extend_from_slice(format!("{:010} 00000 n \n", off).as_bytes());
    }
    pdf_bytes.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
            objects.len() + 1,
            xref_offset
        )
        .as_bytes(),
    );

    std::fs::write(output_path, pdf_bytes)?;

    Ok(())
}

/// Exports 1..N songs (bounded by system parameter `max_canciones_exportar_pdf`, default 10)
/// into a clean multi-page PDF document (each song starts on a new page).
pub fn export_songs_pdf(
    conn: &Connection,
    actor: &User,
    song_uuids: &[String],
    output_path: &std::path::Path,
) -> AppResult<()> {
    if song_uuids.is_empty() {
        return Err(AppError::Validation(
            "Selecciona al menos una canción para exportar a PDF.".to_string(),
        ));
    }

    let max_limit: usize = conn
        .query_row(
            "SELECT valor FROM parametros_sistema WHERE clave = 'max_canciones_exportar_pdf'",
            [],
            |r| r.get::<_, String>(0),
        )
        .optional()?
        .and_then(|v| v.trim().parse::<usize>().ok())
        .unwrap_or(10)
        .clamp(1, 100);

    if song_uuids.len() > max_limit {
        return Err(AppError::Validation(format!(
            "Solo puedes exportar hasta {} canciones a la vez (seleccionaste {}). Puedes ajustar este límite en Parámetros del Sistema.",
            max_limit,
            song_uuids.len()
        )));
    }

    let church_name: Option<String> = conn
        .query_row("SELECT nombre FROM configuracion_iglesia LIMIT 1", [], |r| r.get(0))
        .optional()?;

    let mut pages_streams: Vec<String> = Vec::new();

    for song_uuid in song_uuids {
        let song = crate::services::songs::get_song_by_uuid(conn, actor, song_uuid)?;
        // (font_key, size_pt, gray_0_to_1, indent_x, text, extra_gap_after, draw_rule_after)
        let mut rows: Vec<(&'static str, f32, f32, f32, String, f32, bool)> = Vec::new();

        if let Some(church) = church_name.as_deref().filter(|s| !s.trim().is_empty()) {
            rows.push(("F2", 9.5, 0.38, 50.0, church.to_uppercase(), 3.0, false));
        }
        rows.push(("F2", 18.0, 0.08, 50.0, song.title.clone(), 5.0, false));

        let mut meta_parts: Vec<String> = Vec::new();
        if let Some(tone) = song.tone_name.as_deref().filter(|s| !s.trim().is_empty()) {
            meta_parts.push(format!("Tono: {}", tone));
        }
        if let Some(sub) = song.source_subtitle.as_deref().filter(|s| !s.trim().is_empty()) {
            meta_parts.push(sub.to_string());
        } else if let Some(num) = song.number.as_deref().filter(|s| !s.trim().is_empty()) {
            meta_parts.push(format!("Nro. {}", num));
        }
        let authors_str = song
            .authors
            .iter()
            .map(|a| a.name.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        if !authors_str.is_empty() {
            meta_parts.push(authors_str);
        }
        let meta_line = if meta_parts.is_empty() {
            format!("{} diapositivas", song.slides.len())
        } else {
            meta_parts.join("   •   ")
        };
        rows.push(("F1", 10.0, 0.35, 50.0, meta_line, 14.0, true));

        for slide in &song.slides {
            let section_label = slide.section.trim();
            if !section_label.is_empty() {
                rows.push(("F2", 10.5, 0.22, 50.0, section_label.to_uppercase(), 2.5, false));
            }
            let raw_text = slide.chord_text.as_deref().unwrap_or(&slide.text);
            let clean_text = crate::db::text_normalizer::strip_chords(raw_text);
            for raw_line in clean_text.lines() {
                let display_line = raw_line.replace('[', "").replace(']', "");
                if display_line.trim().is_empty() {
                    rows.push(("F1", 11.0, 0.12, 50.0, String::new(), 4.0, false));
                    continue;
                }
                for wrapped in wrap_pdf_line(&display_line, 78) {
                    rows.push(("F1", 11.5, 0.12, 50.0, wrapped, 2.0, false));
                }
            }
            if let Some(last) = rows.last_mut() {
                last.5 += 9.0;
            }
        }

        let mut credit_parts: Vec<String> = Vec::new();
        if let Some(cp) = song.copyright.as_deref().filter(|s| !s.trim().is_empty()) {
            credit_parts.push(cp.to_string());
        }
        if song.public_domain {
            credit_parts.push("Dominio Público".to_string());
        }
        if let Some(ccli) = song.ccli_song.as_deref().filter(|s| !s.trim().is_empty()) {
            credit_parts.push(format!("CCLI #{}", ccli));
        }
        if !credit_parts.is_empty() {
            rows.push(("F1", 8.5, 0.45, 50.0, credit_parts.join("  •  "), 4.0, false));
        }

        let mut stream = String::new();
        let mut y: f32 = 742.0;
        for (font, size, gray, x, text, gap, draw_rule) in rows {
            let line_h = size + 3.5 + gap;
            if y - line_h < 56.0 {
                pages_streams.push(stream);
                stream = String::new();
                y = 742.0;
            }
            if !text.is_empty() {
                let escaped = pdf_escape_winansi(&text);
                stream.push_str(&format!(
                    "BT /{font} {size:.1} Tf {gray:.2} g {x:.1} {y:.1} Td ({escaped}) Tj ET\n"
                ));
            }
            if draw_rule {
                stream.push_str(&format!(
                    "0.82 G 0.7 w 50 {:.1} m 562 {:.1} l S\n",
                    y - 6.0,
                    y - 6.0
                ));
            }
            y -= line_h;
        }
        if !stream.is_empty() {
            pages_streams.push(stream);
        }
    }

    if pages_streams.is_empty() {
        pages_streams.push(String::new());
    }

    let mut objects: Vec<String> = Vec::new();
    let page_count = pages_streams.len();
    let kids: Vec<String> = (0..page_count).map(|i| format!("{} 0 R", 6 + i * 2)).collect();

    objects.push("<< /Type /Catalog /Pages 2 0 R >>".to_string());
    objects.push(format!(
        "<< /Type /Pages /Kids [{}] /Count {} >>",
        kids.join(" "),
        page_count
    ));
    objects.push(
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
            .to_string(),
    );
    objects.push(
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
            .to_string(),
    );

    for (i, content) in pages_streams.into_iter().enumerate() {
        let content_id = 5 + i * 2;
        objects.push(format!(
            "<< /Length {} >>\nstream\n{}endstream",
            content.len(),
            content
        ));
        objects.push(format!(
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {} 0 R >>",
            content_id
        ));
    }

    let mut pdf_bytes: Vec<u8> = Vec::new();
    pdf_bytes.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    let mut offsets: Vec<usize> = vec![0];

    for (i, obj) in objects.iter().enumerate() {
        offsets.push(pdf_bytes.len());
        let header = format!("{} 0 obj\n{}\nendobj\n", i + 1, obj);
        pdf_bytes.extend_from_slice(header.as_bytes());
    }

    let xref_offset = pdf_bytes.len();
    pdf_bytes.extend_from_slice(format!("xref\n0 {}\n", objects.len() + 1).as_bytes());
    pdf_bytes.extend_from_slice(b"0000000000 65535 f \n");
    for off in offsets.iter().skip(1) {
        pdf_bytes.extend_from_slice(format!("{:010} 00000 n \n", off).as_bytes());
    }
    pdf_bytes.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
            objects.len() + 1,
            xref_offset
        )
        .as_bytes(),
    );

    std::fs::write(output_path, pdf_bytes)?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;
    use crate::domain::{SongInput, SongSlideInput, UserRole};
    use crate::services::songs::upsert_song;

    fn mock_admin() -> User {
        User {
            uuid: "admin-setlist-1".to_string(),
            username: "admin".to_string(),
            display_name: "Admin".to_string(),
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
        }
    }

    #[test]
    fn supports_mixed_setlist_items_duplication_and_whatsapp_export() {
        let conn = DatabaseManager::in_memory().open_and_migrate().unwrap();
        let admin = mock_admin();
        conn.execute(
            "INSERT INTO usuarios (uuid, usuario, nombre_visible, rol, activo, actualizado_en) VALUES (?1, ?2, ?3, 'Administrador', 1, ?4)",
            params![&admin.uuid, &admin.username, &admin.display_name, &admin.updated_at],
        )
        .unwrap();

        let song = upsert_song(
            &conn,
            &admin,
            SongInput {
                uuid: None,
                code: Some("S001".into()),
                title: "Sublime Gracia".into(),
                alt_title: None,
                song_type_uuid: None,
                music_genre_uuid: None,
                language_uuid: None,
                tone_id: Some(8),
                year: None,
                album: None,
                version_label: None,
                version_group_uuid: None,
                linked_version_song_uuid: None,
                number: Some("12".into()),
                page: Some("45".into()),
                notes: None,
                is_mix: false,
                is_note: false,
                is_draft: false,
                visible: true,
                editable: true,
                deletable: true,
                public_domain: true,
                copyright: None,
                ccli_song: None,
                video_url: None,
                author_names: vec![],
                tag_uuids: vec![],
                slides: vec![SongSlideInput {
                    uuid: None,
                    sort_order: 1,
                    section: "Estrofa 1".into(),
                    text: "Sublime gracia".into(),
                    chord_text: None,
                    duration_seconds: None,
                    mix_title: None,
                    tone: None,
                }],
                sources: None,
            },
        )
        .unwrap();

        let created = save_setlist(
            &conn,
            &admin,
            SetlistInput {
                uuid: None,
                name: "Culto Domingo AM".into(),
                service_date: Some("2026-12-20".into()),
                items: vec![
                    SetlistItemInput {
                        item_type: "song".into(),
                        song_uuid: Some(song.uuid.clone()),
                        transpose_semitones: 2,
                        bible_code: None,
                        bible_book_index: None,
                        bible_book_name: None,
                        bible_chapter: None,
                        bible_verse_start: None,
                        bible_verse_end: None,
                        alert_uuid: None,
                        title_snapshot: None,
                        body_snapshot: None,
                        notes: Some("Intro en piano".into()),
                    },
                    SetlistItemInput {
                        item_type: "bible".into(),
                        song_uuid: None,
                        transpose_semitones: 0,
                        bible_code: Some("RV1909".into()),
                        bible_book_index: Some(43),
                        bible_book_name: Some("Juan".into()),
                        bible_chapter: Some(3),
                        bible_verse_start: Some(16),
                        bible_verse_end: Some(18),
                        alert_uuid: None,
                        title_snapshot: None,
                        body_snapshot: None,
                        notes: Some("Lectura congregacional".into()),
                    },
                    SetlistItemInput {
                        item_type: "alert".into(),
                        song_uuid: None,
                        transpose_semitones: 0,
                        bible_code: None,
                        bible_book_index: None,
                        bible_book_name: None,
                        bible_chapter: None,
                        bible_verse_start: None,
                        bible_verse_end: None,
                        alert_uuid: None,
                        title_snapshot: Some("Bienvenida".into()),
                        body_snapshot: Some("Bienvenidos a la casa del Señor".into()),
                        notes: None,
                    },
                ],
            },
        )
        .unwrap();

        assert_eq!(created.items.len(), 3);
        assert_eq!(created.items[0].item_type, "song");
        assert_eq!(created.items[1].item_type, "bible");
        assert_eq!(created.items[1].song_title, "Juan 3:16-18");
        assert_eq!(created.items[2].item_type, "alert");
        assert_eq!(created.items[2].song_title, "Bienvenida");

        let whatsapp = format_setlist_for_whatsapp(&created);
        assert!(whatsapp.contains("Sublime Gracia"));
        assert!(whatsapp.contains("Juan 3:16-18 (RV1909)"));
        assert!(whatsapp.contains("Bienvenida"));
        assert!(whatsapp.contains("Intro en piano"));

        let copy = duplicate_setlist(
            &conn,
            &admin,
            &created.uuid,
            Some("Culto Domingo PM".into()),
            Some("2026-12-27".into()),
        )
        .unwrap();
        assert_ne!(copy.uuid, created.uuid);
        assert_eq!(copy.name, "Culto Domingo PM");
        assert_eq!(copy.items.len(), 3);

        // Verify native PDF generation
        let pdf_path = std::env::temp_dir().join(format!("himnario_setlist_test_{}.pdf", created.uuid));
        export_setlist_pdf(&conn, &created.uuid, &pdf_path).unwrap();
        let pdf_bytes = std::fs::read(&pdf_path).unwrap();
        assert!(pdf_bytes.starts_with(b"%PDF-1.4"));
        assert!(pdf_bytes.windows(5).any(|w| w == b"%%EOF"));
        let _ = std::fs::remove_file(&pdf_path);
    }
}
