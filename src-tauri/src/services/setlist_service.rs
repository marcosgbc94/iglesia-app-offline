use crate::error::{AppError, AppResult};
use crate::models::{Setlist, SetlistItem, User};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use uuid::Uuid;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetlistItemInput {
    pub song_uuid: String,
    pub transpose_semitones: i64,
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

pub fn list_setlists(conn: &Connection) -> AppResult<Vec<Setlist>> {
    let mut stmt = conn.prepare(
        "SELECT uuid, nombre, fecha_culto, token_publico, creado_por, actualizado_en, estado_sincronizacion FROM listas_culto ORDER BY fecha_culto DESC, actualizado_en DESC",
    )?;
    let mut lists = stmt
        .query_map([], |row| {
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
        .ok_or_else(|| AppError::NotFound("Setlist not found.".to_string()))?;

    setlist.items = get_setlist_items(conn, &setlist.uuid)?;
    Ok(setlist)
}

fn get_setlist_items(conn: &Connection, setlist_uuid: &str) -> AppResult<Vec<SetlistItem>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT li.uuid, li.lista_culto_uuid, li.orden, li.cancion_uuid, c.titulo, t.nombre,
               li.semitonos_transposicion, li.notas
        FROM lista_culto_items li
        INNER JOIN canciones c ON c.uuid = li.cancion_uuid
        LEFT JOIN tonos t ON t.id = c.tono_id
        WHERE li.lista_culto_uuid = ?1
        ORDER BY li.orden ASC
        "#,
    )?;
    let items = stmt
        .query_map(params![setlist_uuid], |row| {
            Ok(SetlistItem {
                uuid: row.get(0)?,
                setlist_uuid: row.get(1)?,
                sort_order: row.get(2)?,
                song_uuid: row.get(3)?,
                song_title: row.get(4)?,
                tone_name: row.get(5)?,
                transpose_semitones: row.get(6)?,
                notes: row.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(items)
}

pub fn save_setlist(conn: &Connection, actor: &User, input: SetlistInput) -> AppResult<Setlist> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Only Editors and Administrators can create or edit setlists.".to_string(),
        ));
    }
    if input.name.trim().is_empty() {
        return Err(AppError::Validation("Setlist name is required.".to_string()));
    }
    let now = Utc::now().to_rfc3339();
    let setlist_uuid = input
        .uuid
        .filter(|u| !u.is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());

    conn.execute(
        r#"
        INSERT INTO listas_culto (uuid, nombre, fecha_culto, creado_por, actualizado_en, estado_sincronizacion)
        VALUES (?1, ?2, ?3, ?4, ?5, 'pending')
        ON CONFLICT(uuid) DO UPDATE SET
            nombre = excluded.nombre,
            fecha_culto = excluded.fecha_culto,
            actualizado_en = excluded.actualizado_en,
            estado_sincronizacion = 'pending'
        "#,
        params![&setlist_uuid, input.name.trim(), input.service_date, &actor.uuid, &now],
    )?;

    conn.execute(
        "DELETE FROM lista_culto_items WHERE lista_culto_uuid = ?1",
        params![&setlist_uuid],
    )?;

    for (idx, item) in input.items.iter().enumerate() {
        conn.execute(
            r#"
            INSERT INTO lista_culto_items
                (uuid, lista_culto_uuid, orden, cancion_uuid, semitonos_transposicion, notas)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            "#,
            params![
                Uuid::new_v4().to_string(),
                &setlist_uuid,
                (idx + 1) as i64,
                &item.song_uuid,
                item.transpose_semitones.clamp(-11, 11),
                &item.notes
            ],
        )?;
    }

    get_setlist_by_uuid(conn, &setlist_uuid)
}

pub fn delete_setlist(conn: &Connection, actor: &User, setlist_uuid: &str) -> AppResult<()> {
    if !actor.role.can_edit_songs() {
        return Err(AppError::Forbidden(
            "Only Editors and Administrators can delete setlists.".to_string(),
        ));
    }
    conn.execute("DELETE FROM listas_culto WHERE uuid = ?1", params![setlist_uuid])?;
    Ok(())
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
        let mut entry = format!("{}. {}", idx + 1, item.song_title);
        if let Some(tone) = &item.tone_name {
            entry.push_str(&format!(" [{}]", tone));
        }
        if item.transpose_semitones != 0 {
            let sign = if item.transpose_semitones > 0 { "+" } else { "" };
            entry.push_str(&format!(" ({}{} st)", sign, item.transpose_semitones));
        }
        if let Some(notes) = &item.notes {
            if !notes.trim().is_empty() {
                entry.push_str(&format!(" — {}", notes.trim()));
            }
        }
        lines.push(entry);
    }

    lines.join("\n")
}
