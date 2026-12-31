use crate::domain::{DashboardStats, RecentSongStat, StatBucket, TopSongStat, User, UserRole};
use crate::error::AppResult;
use chrono::{DateTime, Datelike, Duration, Local, Timelike, Utc};
use rusqlite::{params, Connection};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceActivityItem {
    pub reference_id: String,
    pub label: String,
    pub count: i64,
    pub emitted_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceEmittedActivity {
    pub event_date: String,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub window_applied: bool,
    pub songs: Vec<ServiceActivityItem>,
    pub verses: Vec<ServiceActivityItem>,
    pub alerts: Vec<ServiceActivityItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyActivityPoint {
    pub date: String,
    pub songs_opened: i64,
    pub verses_opened: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyActivityDetailItem {
    pub reference_id: String,
    pub label: String,
    pub count: i64,
    pub last_opened_at: String,
    pub extra: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyActivityDetail {
    pub date: String,
    pub user_uuid: String,
    pub songs: Vec<DailyActivityDetailItem>,
    pub chapters: Vec<DailyActivityDetailItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserDailyActivityStats {
    pub user_uuid: String,
    pub user_display_name: String,
    pub total_songs_opened: i64,
    pub total_verses_opened: i64,
    pub days: Vec<DailyActivityPoint>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CcliReportRow {
    pub song_uuid: String,
    pub ccli_song: Option<String>,
    pub title: String,
    pub alt_title: Option<String>,
    pub authors: String,
    pub copyright: Option<String>,
    pub public_domain: bool,
    pub album: Option<String>,
    pub year: Option<i64>,
    pub usages_in_period: i64,
    pub last_used_date: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CcliReport {
    pub church_name: String,
    pub church_ccli_number: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub total_songs: usize,
    pub total_usages: i64,
    pub songs_with_ccli: usize,
    pub rows: Vec<CcliReportRow>,
    pub csv_content: String,
}

pub fn ensure_user_activity_table(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS actividad_diaria_usuario (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario_uuid TEXT NOT NULL,
            fecha TEXT NOT NULL,
            tipo TEXT NOT NULL CHECK (tipo IN ('cancion', 'versiculo')),
            referencia_id TEXT NOT NULL,
            etiqueta TEXT NOT NULL,
            creado_en TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_actividad_usuario_fecha
            ON actividad_diaria_usuario (usuario_uuid, fecha);

        CREATE TABLE IF NOT EXISTS actividad_alertas_emitidas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario_uuid TEXT NOT NULL,
            fecha TEXT NOT NULL,
            referencia_id TEXT NOT NULL,
            etiqueta TEXT NOT NULL,
            creado_en TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_actividad_alertas_fecha
            ON actividad_alertas_emitidas (fecha, creado_en);
        "#,
    )?;
    Ok(())
}

pub fn record_user_activity(
    conn: &Connection,
    actor: &User,
    kind: &str,
    reference_id: &str,
    label: &str,
) -> AppResult<()> {
    ensure_user_activity_table(conn)?;
    let today = Local::now().format("%Y-%m-%d").to_string();
    let now = Utc::now().to_rfc3339();
    match kind.trim().to_ascii_lowercase().as_str() {
        "alert" | "alerta" => {
            conn.execute(
                r#"
                INSERT INTO actividad_alertas_emitidas (usuario_uuid, fecha, referencia_id, etiqueta, creado_en)
                VALUES (?1, ?2, ?3, ?4, ?5)
                "#,
                params![actor.uuid, today, reference_id, label, now],
            )?;
        }
        "verse" | "versiculo" | "bible" => {
            conn.execute(
                r#"
                INSERT INTO actividad_diaria_usuario (usuario_uuid, fecha, tipo, referencia_id, etiqueta, creado_en)
                VALUES (?1, ?2, 'versiculo', ?3, ?4, ?5)
                "#,
                params![actor.uuid, today, reference_id, label, now],
            )?;
        }
        _ => {
            conn.execute(
                r#"
                INSERT INTO actividad_diaria_usuario (usuario_uuid, fecha, tipo, referencia_id, etiqueta, creado_en)
                VALUES (?1, ?2, 'cancion', ?3, ?4, ?5)
                "#,
                params![actor.uuid, today, reference_id, label, now],
            )?;
        }
    }
    Ok(())
}

fn parse_hhmm_minutes(val: &str) -> Option<i32> {
    let trimmed = val.trim();
    if trimmed.len() < 5 || !trimmed.is_char_boundary(5) {
        return None;
    }
    let bytes = trimmed.as_bytes();
    if bytes[2] != b':' {
        return None;
    }
    let h = trimmed[0..2].parse::<i32>().ok()?;
    let m = trimmed[3..5].parse::<i32>().ok()?;
    if (0..=23).contains(&h) && (0..=59).contains(&m) {
        Some(h * 60 + m)
    } else {
        None
    }
}

fn rfc3339_local_minutes(ts: &str) -> Option<i32> {
    let dt = DateTime::parse_from_rfc3339(ts).ok()?.with_timezone(&Local);
    Some((dt.hour() as i32) * 60 + (dt.minute() as i32))
}

/// Returns songs, verses, and alerts emitted during a service, matched by date and approximate
/// time window (`start_time - 30 min` to `end_time + 30 min`, or `start_time + 2h30m + 30 min` if
/// no end time is set). If no start_time is provided, returns all items emitted on `event_date`.
pub fn get_service_emitted_activity(
    conn: &Connection,
    event_date: &str,
    start_time: Option<&str>,
    end_time: Option<&str>,
) -> AppResult<ServiceEmittedActivity> {
    ensure_user_activity_table(conn)?;
    let clean_date = event_date.trim().to_string();
    let clean_start = start_time.map(str::trim).filter(|s| !s.is_empty()).map(String::from);
    let clean_end = end_time.map(str::trim).filter(|s| !s.is_empty()).map(String::from);

    let window_bounds: Option<(i32, i32)> = clean_start
        .as_deref()
        .and_then(parse_hhmm_minutes)
        .map(|s_min| {
            let e_min = clean_end
                .as_deref()
                .and_then(parse_hhmm_minutes)
                .filter(|&e| e >= s_min)
                .unwrap_or(s_min + 150);
            ((s_min - 30).max(0), (e_min + 30).min(24 * 60))
        });

    let matches_window = |ts: &str| -> bool {
        match window_bounds {
            None => true,
            Some((lo, hi)) => match rfc3339_local_minutes(ts) {
                Some(m) => m >= lo && m <= hi,
                None => true,
            },
        }
    };

    let aggregate = |rows: Vec<(String, String, String)>| -> Vec<ServiceActivityItem> {
        let mut order: Vec<String> = Vec::new();
        let mut map: std::collections::HashMap<String, ServiceActivityItem> =
            std::collections::HashMap::new();
        for (ref_id, label, ts) in rows {
            if !matches_window(&ts) {
                continue;
            }
            let key = format!("{}::{}", ref_id, label.to_lowercase());
            if let Some(entry) = map.get_mut(&key) {
                entry.count += 1;
            } else {
                order.push(key.clone());
                map.insert(
                    key,
                    ServiceActivityItem {
                        reference_id: ref_id,
                        label,
                        count: 1,
                        emitted_at: ts,
                    },
                );
            }
        }
        order.into_iter().filter_map(|k| map.remove(&k)).collect()
    };

    let raw_songs: Vec<(String, String, String)> = {
        let mut stmt = conn.prepare(
            r#"
            SELECT referencia_id, etiqueta, creado_en
            FROM actividad_diaria_usuario
            WHERE fecha = ?1 AND tipo = 'cancion'
            ORDER BY creado_en ASC
            "#,
        )?;
        let rows = stmt
            .query_map(params![clean_date], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let raw_verses: Vec<(String, String, String)> = {
        let mut stmt = conn.prepare(
            r#"
            SELECT referencia_id, etiqueta, creado_en
            FROM actividad_diaria_usuario
            WHERE fecha = ?1 AND tipo = 'versiculo'
            ORDER BY creado_en ASC
            "#,
        )?;
        let rows = stmt
            .query_map(params![clean_date], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let raw_alerts: Vec<(String, String, String)> = {
        let mut stmt = conn.prepare(
            r#"
            SELECT referencia_id, etiqueta, creado_en
            FROM actividad_alertas_emitidas
            WHERE fecha = ?1
            ORDER BY creado_en ASC
            "#,
        )?;
        let rows = stmt
            .query_map(params![clean_date], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    Ok(ServiceEmittedActivity {
        event_date: clean_date,
        start_time: clean_start,
        end_time: clean_end,
        window_applied: window_bounds.is_some(),
        songs: aggregate(raw_songs),
        verses: aggregate(raw_verses),
        alerts: aggregate(raw_alerts),
    })
}

/// Returns per-day songs & verses opened for a user over the last `days_count` days.
/// Non-admin users can ONLY query their own activity; administrators can query any user
/// (defaulting to themselves when `requested_user_uuid` is None).
pub fn get_user_daily_activity(
    conn: &Connection,
    actor: &User,
    requested_user_uuid: Option<&str>,
    days_count: i64,
) -> AppResult<UserDailyActivityStats> {
    ensure_user_activity_table(conn)?;

    let target_uuid = if actor.role == UserRole::Administrator {
        requested_user_uuid
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&actor.uuid)
            .to_string()
    } else {
        actor.uuid.clone()
    };

    let target_name: String = conn
        .query_row(
            "SELECT nombre_mostrar FROM usuarios WHERE uuid = ?1",
            params![target_uuid],
            |row| row.get(0),
        )
        .unwrap_or_else(|_| actor.display_name.clone());

    let clamped_days = days_count.clamp(1, 90);
    let today = Local::now().date_naive();
    let start_date = today - Duration::days(clamped_days - 1);
    let start_str = start_date.format("%Y-%m-%d").to_string();

    let mut stmt = conn.prepare(
        r#"
        SELECT fecha,
               SUM(CASE WHEN tipo = 'cancion' THEN 1 ELSE 0 END) AS canciones,
               SUM(CASE WHEN tipo = 'versiculo' THEN 1 ELSE 0 END) AS versiculos
        FROM actividad_diaria_usuario
        WHERE usuario_uuid = ?1 AND fecha >= ?2
        GROUP BY fecha
        ORDER BY fecha ASC
        "#,
    )?;

    let mut by_date = std::collections::HashMap::<String, (i64, i64)>::new();
    let rows = stmt.query_map(params![target_uuid, start_str], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, i64>(1)?,
            row.get::<_, i64>(2)?,
        ))
    })?;
    for row in rows {
        let (date, songs, verses) = row?;
        by_date.insert(date, (songs, verses));
    }

    let mut days = Vec::with_capacity(clamped_days as usize);
    let mut total_songs_opened = 0i64;
    let mut total_verses_opened = 0i64;

    for offset in 0..clamped_days {
        let d = (start_date + Duration::days(offset))
            .format("%Y-%m-%d")
            .to_string();
        let (songs, verses) = by_date.get(&d).copied().unwrap_or((0, 0));
        total_songs_opened += songs;
        total_verses_opened += verses;
        days.push(DailyActivityPoint {
            date: d,
            songs_opened: songs,
            verses_opened: verses,
        });
    }

    Ok(UserDailyActivityStats {
        user_uuid: target_uuid,
        user_display_name: target_name,
        total_songs_opened,
        total_verses_opened,
        days,
    })
}

/// Returns the detailed list of songs opened and Bible chapters opened on a specific `YYYY-MM-DD` date.
pub fn get_user_daily_activity_detail(
    conn: &Connection,
    actor: &User,
    requested_user_uuid: Option<&str>,
    date: &str,
) -> AppResult<DailyActivityDetail> {
    ensure_user_activity_table(conn)?;

    let target_uuid = if actor.role == UserRole::Administrator {
        requested_user_uuid
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&actor.uuid)
            .to_string()
    } else {
        actor.uuid.clone()
    };

    let mut song_stmt = conn.prepare(
        r#"
        SELECT referencia_id, MAX(etiqueta) AS etiqueta, COUNT(1) AS cnt, MAX(creado_en) AS last_at
        FROM actividad_diaria_usuario
        WHERE usuario_uuid = ?1 AND fecha = ?2 AND tipo = 'cancion'
        GROUP BY referencia_id
        ORDER BY last_at DESC
        "#,
    )?;
    let songs = song_stmt
        .query_map(params![target_uuid, date], |row| {
            Ok(DailyActivityDetailItem {
                reference_id: row.get(0)?,
                label: row.get(1)?,
                count: row.get(2)?,
                last_opened_at: row.get(3)?,
                extra: None,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut verse_stmt = conn.prepare(
        r#"
        SELECT referencia_id, etiqueta, creado_en
        FROM actividad_diaria_usuario
        WHERE usuario_uuid = ?1 AND fecha = ?2 AND tipo = 'versiculo'
        ORDER BY creado_en DESC
        "#,
    )?;
    let raw_verses = verse_stmt
        .query_map(params![target_uuid, date], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    // Group opened verses by chapter: reference_id is "BIBLE:BOOK_IDX:CHAPTER:VERSE"
    let mut chapter_order: Vec<String> = Vec::new();
    let mut chapter_map: std::collections::HashMap<
        String,
        (String, i64, String, Vec<String>),
    > = std::collections::HashMap::new();

    for (ref_id, label, created_at) in raw_verses {
        let parts: Vec<&str> = ref_id.split(':').collect();
        let (chapter_key, chapter_label, verse_num) = if parts.len() >= 4 {
            let key = format!("{}:{}:{}", parts[0], parts[1], parts[2]);
            // label looks like "Juan 3:16 (RV1909)" -> strip ":16" to get "Juan 3 (RV1909)"
            let ch_label = if let Some(colon_pos) = label.rfind(':') {
                let before = &label[..colon_pos];
                let after = &label[colon_pos + 1..];
                let suffix = after
                    .find(' ')
                    .map(|sp| &after[sp..])
                    .unwrap_or("");
                format!("{before}{suffix}")
            } else {
                label.clone()
            };
            (key, ch_label, Some(parts[3].to_string()))
        } else {
            (ref_id.clone(), label.clone(), None)
        };

        let entry = chapter_map.entry(chapter_key.clone()).or_insert_with(|| {
            chapter_order.push(chapter_key.clone());
            (chapter_label, 0, created_at.clone(), Vec::new())
        });
        entry.1 += 1;
        if created_at > entry.2 {
            entry.2 = created_at;
        }
        if let Some(v) = verse_num {
            if !entry.3.contains(&v) {
                entry.3.push(v);
            }
        }
    }

    let chapters = chapter_order
        .into_iter()
        .filter_map(|key| {
            chapter_map.remove(&key).map(|(label, count, last_opened_at, mut verses)| {
                verses.sort_by_key(|v| v.parse::<u32>().unwrap_or(0));
                let extra = if verses.is_empty() {
                    None
                } else {
                    Some(format!("v. {}", verses.join(", ")))
                };
                DailyActivityDetailItem {
                    reference_id: key,
                    label,
                    count,
                    last_opened_at,
                    extra,
                }
            })
        })
        .collect();

    Ok(DailyActivityDetail {
        date: date.to_string(),
        user_uuid: target_uuid,
        songs,
        chapters,
    })
}

/// Returns scoped stats for Viewer / "Mi Iglesia" and full stats for Editor / Administrator.
pub fn get_dashboard_stats(conn: &Connection, actor: &User) -> AppResult<DashboardStats> {
    let total_songs: i64 = conn.query_row(
        "SELECT COUNT(1) FROM canciones WHERE vigencia = 1 AND borrador = 0 AND visible = 1",
        [],
        |row| row.get(0),
    )?;
    let total_song_types: i64 = conn.query_row(
        "SELECT COUNT(1) FROM tipos_cancion WHERE vigencia = 1",
        [],
        |row| row.get(0),
    )?;
    let total_authors: i64 =
        conn.query_row("SELECT COUNT(1) FROM autores WHERE vigencia = 1", [], |row| {
            row.get(0)
        })?;
    let total_tags: i64 = conn.query_row(
        "SELECT COUNT(1) FROM etiquetas WHERE vigencia = 1",
        [],
        |row| row.get(0),
    )?;
    let total_views: i64 = conn.query_row(
        "SELECT COALESCE(SUM(vistas), 0) FROM canciones WHERE vigencia = 1 AND borrador = 0 AND visible = 1",
        [],
        |row| row.get(0),
    )?;
    let total_slides: i64 = conn.query_row(
        r#"
        SELECT COUNT(d.uuid)
        FROM cancion_diapositivas d
        INNER JOIN canciones c ON c.uuid = d.cancion_uuid
        WHERE c.vigencia = 1 AND c.borrador = 0 AND c.visible = 1
        "#,
        [],
        |row| row.get(0),
    )?;
    let songs_with_chords: i64 = conn.query_row(
        r#"
        SELECT COUNT(DISTINCT d.cancion_uuid)
        FROM cancion_diapositivas d
        INNER JOIN canciones c ON c.uuid = d.cancion_uuid
        WHERE c.vigencia = 1 AND c.borrador = 0 AND c.visible = 1 AND d.tiene_acordes = 1
        "#,
        [],
        |row| row.get(0),
    )?;
    let songs_with_media: i64 = conn.query_row(
        r#"
        SELECT COUNT(DISTINCT c.uuid)
        FROM canciones c
        LEFT JOIN cancion_medios_locales m ON m.cancion_uuid = c.uuid AND m.activo = 1 AND m.vigencia = 1
        WHERE c.vigencia = 1 AND c.borrador = 0 AND c.visible = 1
          AND (m.id IS NOT NULL OR (c.video_url IS NOT NULL AND TRIM(c.video_url) != ''))
        "#,
        [],
        |row| row.get(0),
    )?;
    let mix_songs: i64 = conn.query_row(
        "SELECT COUNT(1) FROM canciones WHERE vigencia = 1 AND borrador = 0 AND visible = 1 AND es_mix = 1",
        [],
        |row| row.get(0),
    )?;
    let note_songs: i64 = conn.query_row(
        "SELECT COUNT(1) FROM canciones WHERE vigencia = 1 AND borrador = 0 AND visible = 1 AND es_nota = 1",
        [],
        |row| row.get(0),
    )?;
    let total_bibles: i64 = conn.query_row(
        "SELECT COUNT(1) FROM biblias WHERE activa = 1",
        [],
        |row| row.get(0),
    )?;
    let public_domain_bibles: i64 = conn.query_row(
        "SELECT COUNT(1) FROM biblias WHERE activa = 1 AND es_dominio_publico = 1",
        [],
        |row| row.get(0),
    )?;
    let licensed_bibles = (total_bibles - public_domain_bibles).max(0);
    let total_bible_favorites: i64 = conn
        .query_row("SELECT COUNT(1) FROM biblia_favoritos", [], |row| row.get(0))
        .unwrap_or(0);
    let total_song_favorites: i64 = conn
        .query_row("SELECT COUNT(1) FROM cancion_favoritos", [], |row| row.get(0))
        .unwrap_or(0);
    let total_alerts: i64 = conn
        .query_row("SELECT COUNT(1) FROM alertas", [], |row| row.get(0))
        .unwrap_or(0);
    let total_custom_styles: i64 = conn
        .query_row("SELECT COUNT(1) FROM estilos_proyector", [], |row| row.get(0))
        .unwrap_or(0);
    let total_languages: i64 = conn.query_row(
        "SELECT COUNT(1) FROM idiomas WHERE vigencia = 1",
        [],
        |row| row.get(0),
    )?;
    let total_genres: i64 = conn.query_row(
        "SELECT COUNT(1) FROM generos_musicales WHERE vigencia = 1",
        [],
        |row| row.get(0),
    )?;

    let mut lang_stmt = conn.prepare(
        r#"
        SELECT COALESCE(i.nombre, 'Sin idioma') AS label, COUNT(c.uuid) AS cnt
        FROM canciones c
        LEFT JOIN idiomas i ON i.uuid = c.idioma_uuid
        WHERE c.vigencia = 1 AND c.borrador = 0 AND c.visible = 1
        GROUP BY label
        ORDER BY cnt DESC
        LIMIT 8
        "#,
    )?;
    let distribution_by_language = lang_stmt
        .query_map([], |row| {
            Ok(StatBucket {
                label: row.get(0)?,
                count: row.get(1)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut genre_stmt = conn.prepare(
        r#"
        SELECT g.nombre AS label, COUNT(c.uuid) AS cnt
        FROM canciones c
        INNER JOIN generos_musicales g ON g.uuid = c.genero_musical_uuid
        WHERE c.vigencia = 1 AND c.borrador = 0 AND c.visible = 1
        GROUP BY g.nombre
        ORDER BY cnt DESC
        LIMIT 8
        "#,
    )?;
    let distribution_by_genre = genre_stmt
        .query_map([], |row| {
            Ok(StatBucket {
                label: row.get(0)?,
                count: row.get(1)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut type_stmt = conn.prepare(
        r#"
        SELECT COALESCE(tc.nombre, 'Sin tipo') AS label, COUNT(c.uuid) AS cnt
        FROM canciones c
        LEFT JOIN tipos_cancion tc ON tc.uuid = c.tipo_cancion_uuid
        WHERE c.vigencia = 1 AND c.borrador = 0 AND c.visible = 1
        GROUP BY label
        ORDER BY cnt DESC
        "#,
    )?;
    let distribution_by_type = type_stmt
        .query_map([], |row| {
            Ok(StatBucket {
                label: row.get(0)?,
                count: row.get(1)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut top_stmt = conn.prepare(
        r#"
        SELECT uuid, titulo, vistas
        FROM canciones
        WHERE vigencia = 1 AND borrador = 0 AND visible = 1
        ORDER BY vistas DESC, titulo ASC
        LIMIT 10
        "#,
    )?;
    let top_songs = top_stmt
        .query_map([], |row| {
            Ok(TopSongStat {
                uuid: row.get(0)?,
                title: row.get(1)?,
                views: row.get(2)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut tone_stmt = conn.prepare(
        r#"
        SELECT t.nombre, COUNT(c.uuid) AS cnt
        FROM canciones c
        INNER JOIN tonos t ON t.id = c.tono_id
        WHERE c.vigencia = 1 AND c.borrador = 0 AND c.visible = 1
        GROUP BY t.nombre
        ORDER BY cnt DESC
        LIMIT 8
        "#,
    )?;
    let top_tones = tone_stmt
        .query_map([], |row| {
            Ok(StatBucket {
                label: row.get(0)?,
                count: row.get(1)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut recent_stmt = conn.prepare(
        r#"
        SELECT uuid, titulo, fecha_creacion
        FROM canciones
        WHERE vigencia = 1 AND borrador = 0 AND visible = 1
        ORDER BY fecha_creacion DESC
        LIMIT 10
        "#,
    )?;
    let recent_songs = recent_stmt
        .query_map([], |row| {
            Ok(RecentSongStat {
                uuid: row.get(0)?,
                title: row.get(1)?,
                created_at: row.get(2)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let is_elevated = actor.role.can_edit_songs();
    let (
        draft_songs,
        hidden_songs,
        deleted_songs,
        total_setlists,
        total_local_media_bytes,
        total_users,
    ) = if is_elevated {
        let drafts: i64 = conn.query_row(
            "SELECT COUNT(1) FROM canciones WHERE vigencia = 1 AND borrador = 1",
            [],
            |row| row.get(0),
        )?;
        let hidden: i64 = conn.query_row(
            "SELECT COUNT(1) FROM canciones WHERE vigencia = 1 AND visible = 0",
            [],
            |row| row.get(0),
        )?;
        let deleted: i64 = conn.query_row(
            "SELECT COUNT(1) FROM canciones WHERE vigencia = 0",
            [],
            |row| row.get(0),
        )?;
        let setlists: i64 =
            conn.query_row("SELECT COUNT(1) FROM listas_culto", [], |row| row.get(0))?;
        let media_bytes: i64 = conn.query_row(
            "SELECT COALESCE(SUM(tamano_bytes), 0) FROM cancion_medios_locales WHERE activo = 1 AND vigencia = 1",
            [],
            |row| row.get(0),
        )?;
        let users: i64 = conn.query_row(
            "SELECT COUNT(1) FROM usuarios WHERE activo = 1",
            [],
            |row| row.get(0),
        )?;
        (
            Some(drafts),
            Some(hidden),
            Some(deleted),
            Some(setlists),
            Some(media_bytes),
            Some(users),
        )
    } else {
        (None, None, None, None, None, None)
    };

    let today_str = Local::now().format("%Y-%m-%d").to_string();
    let total_people: i64 = conn
        .query_row(
            "SELECT COUNT(1) FROM personas WHERE vigencia = 1 AND activo = 1",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    let total_ministries: i64 = conn
        .query_row(
            "SELECT COUNT(1) FROM ministerios_iglesia WHERE activo = 1",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    let total_services_held: i64 = conn
        .query_row(
            "SELECT COUNT(1) FROM eventos_culto WHERE vigencia = 1 AND tipo_evento = 'culto' AND fecha IS NOT NULL AND TRIM(fecha) != '' AND fecha <= ?1",
            params![today_str],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let people_by_ministry: Vec<StatBucket> = conn
        .prepare(
            r#"
            SELECT m.nombre, COUNT(DISTINCT p.uuid) AS cnt
            FROM ministerios_iglesia m
            LEFT JOIN ministerio_miembros mm ON mm.ministerio_uuid = m.uuid
            LEFT JOIN personas p ON p.uuid = mm.persona_uuid AND p.vigencia = 1 AND p.activo = 1
            WHERE m.activo = 1
            GROUP BY m.uuid, m.nombre
            ORDER BY cnt DESC, m.nombre ASC
            LIMIT 12
            "#,
        )
        .and_then(|mut stmt| {
            stmt.query_map([], |row| {
                Ok(StatBucket {
                    label: row.get(0)?,
                    count: row.get(1)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()
        })
        .unwrap_or_default();

    // Build last 6 months (YYYY-MM) series for services held
    let now_local = Local::now().date_naive();
    let mut month_keys: Vec<String> = Vec::with_capacity(6);
    let mut cur_y = now_local.year();
    let mut cur_m = now_local.month() as i32;
    for _ in 0..6 {
        month_keys.push(format!("{cur_y:04}-{cur_m:02}"));
        cur_m -= 1;
        if cur_m == 0 {
            cur_m = 12;
            cur_y -= 1;
        }
    }
    month_keys.reverse();
    let mut services_map: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
    if let Ok(mut stmt) = conn.prepare(
        r#"
        SELECT substr(fecha, 1, 7) AS ym, COUNT(1) AS cnt
        FROM eventos_culto
        WHERE vigencia = 1
          AND tipo_evento = 'culto'
          AND fecha IS NOT NULL
          AND TRIM(fecha) != ''
          AND fecha <= ?1
          AND substr(fecha, 1, 7) >= ?2
        GROUP BY ym
        "#,
    ) {
        if let Ok(rows) = stmt.query_map(params![today_str, month_keys[0]], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
        }) {
            for r in rows.flatten() {
                services_map.insert(r.0, r.1);
            }
        }
    }
    let services_by_month: Vec<StatBucket> = month_keys
        .into_iter()
        .map(|ym| StatBucket {
            count: services_map.get(&ym).copied().unwrap_or(0),
            label: ym,
        })
        .collect();

    Ok(DashboardStats {
        total_songs,
        total_song_types,
        total_authors,
        total_tags,
        total_views,
        total_slides,
        songs_with_chords,
        songs_with_media,
        mix_songs,
        note_songs,
        total_bibles,
        public_domain_bibles,
        licensed_bibles,
        total_bible_favorites,
        total_song_favorites,
        total_alerts,
        total_custom_styles,
        total_languages,
        total_genres,
        distribution_by_type,
        distribution_by_language,
        distribution_by_genre,
        top_songs,
        top_tones,
        recent_songs,
        draft_songs,
        hidden_songs,
        deleted_songs,
        total_setlists,
        total_local_media_bytes,
        total_users,
        total_people,
        total_ministries,
        total_services_held,
        people_by_ministry,
        services_by_month,
    })
}

fn escape_csv_cell(val: &str) -> String {
    if val.contains(',') || val.contains('"') || val.contains('\n') || val.contains('\r') {
        format!("\"{}\"", val.replace('"', "\"\""))
    } else {
        val.to_string()
    }
}

/// Generates a CCLI usage report (summary rows + Excel-compatible UTF-8 BOM CSV).
/// Restricted to Administrators at the command layer.
pub fn generate_ccli_report(
    conn: &Connection,
    start_date: Option<&str>,
    end_date: Option<&str>,
    exclude_public_domain: bool,
) -> AppResult<CcliReport> {
    ensure_user_activity_table(conn)?;

    let (church_name, church_ccli_number): (String, Option<String>) = conn
        .query_row(
            "SELECT nombre, ccli_numero FROM configuracion_iglesia LIMIT 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .unwrap_or_else(|_| ("Iglesia Local".to_string(), None));

    let clean_start = start_date
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);
    let clean_end = end_date
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    let rows: Vec<CcliReportRow> = if clean_start.is_some() || clean_end.is_some() {
        let mut sql = String::from(
            r#"
            SELECT
                c.uuid,
                c.ccli_cancion,
                c.titulo,
                c.titulo_alternativo,
                COALESCE((
                    SELECT GROUP_CONCAT(a.nombre, '; ')
                    FROM autores a INNER JOIN cancion_autores ca ON ca.autor_uuid = a.uuid
                    WHERE ca.cancion_uuid = c.uuid
                ), '') AS autores,
                c.copyright,
                c.dominio_publico,
                c.album,
                c.anio,
                COUNT(act.id) AS usos,
                MAX(act.fecha) AS ultima_fecha
            FROM actividad_diaria_usuario act
            INNER JOIN canciones c ON c.uuid = act.referencia_id
            WHERE act.tipo = 'cancion'
              AND c.vigencia = 1
            "#,
        );
        let mut bind_vals: Vec<rusqlite::types::Value> = Vec::new();
        if let Some(ref s) = clean_start {
            bind_vals.push(s.clone().into());
            sql.push_str(&format!(" AND act.fecha >= ?{} ", bind_vals.len()));
        }
        if let Some(ref e) = clean_end {
            bind_vals.push(e.clone().into());
            sql.push_str(&format!(" AND act.fecha <= ?{} ", bind_vals.len()));
        }
        if exclude_public_domain {
            sql.push_str(" AND c.dominio_publico = 0 ");
        }
        sql.push_str(" GROUP BY c.uuid ORDER BY usos DESC, c.titulo COLLATE NOCASE ASC ");

        let mut stmt = conn.prepare(&sql)?;
        let mapped = stmt
            .query_map(rusqlite::params_from_iter(bind_vals.iter()), |row| {
                Ok(CcliReportRow {
                    song_uuid: row.get(0)?,
                    ccli_song: row.get(1)?,
                    title: row.get(2)?,
                    alt_title: row.get(3)?,
                    authors: row.get(4)?,
                    copyright: row.get(5)?,
                    public_domain: row.get::<_, i64>(6)? != 0,
                    album: row.get(7)?,
                    year: row.get(8)?,
                    usages_in_period: row.get(9)?,
                    last_used_date: row.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        mapped
    } else {
        // Full history: use max of recorded daily activity count and song.views
        let mut sql = String::from(
            r#"
            SELECT
                c.uuid,
                c.ccli_cancion,
                c.titulo,
                c.titulo_alternativo,
                COALESCE((
                    SELECT GROUP_CONCAT(a.nombre, '; ')
                    FROM autores a INNER JOIN cancion_autores ca ON ca.autor_uuid = a.uuid
                    WHERE ca.cancion_uuid = c.uuid
                ), '') AS autores,
                c.copyright,
                c.dominio_publico,
                c.album,
                c.anio,
                MAX(c.vistas, COALESCE((
                    SELECT COUNT(1) FROM actividad_diaria_usuario act
                    WHERE act.tipo = 'cancion' AND act.referencia_id = c.uuid
                ), 0)) AS usos,
                (
                    SELECT MAX(act.fecha) FROM actividad_diaria_usuario act
                    WHERE act.tipo = 'cancion' AND act.referencia_id = c.uuid
                ) AS ultima_fecha
            FROM canciones c
            WHERE c.vigencia = 1
              AND c.borrador = 0
            "#,
        );
        if exclude_public_domain {
            sql.push_str(" AND c.dominio_publico = 0 ");
        }
        sql.push_str(" ORDER BY usos DESC, c.titulo COLLATE NOCASE ASC ");

        let mut stmt = conn.prepare(&sql)?;
        let mapped = stmt
            .query_map([], |row| {
                Ok(CcliReportRow {
                    song_uuid: row.get(0)?,
                    ccli_song: row.get(1)?,
                    title: row.get(2)?,
                    alt_title: row.get(3)?,
                    authors: row.get(4)?,
                    copyright: row.get(5)?,
                    public_domain: row.get::<_, i64>(6)? != 0,
                    album: row.get(7)?,
                    year: row.get(8)?,
                    usages_in_period: row.get(9)?,
                    last_used_date: row.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?
            .into_iter()
            .filter(|r| r.usages_in_period > 0)
            .collect();
        mapped
    };

    let total_songs = rows.len();
    let total_usages: i64 = rows.iter().map(|r| r.usages_in_period).sum();
    let songs_with_ccli = rows
        .iter()
        .filter(|r| r.ccli_song.as_deref().is_some_and(|s| !s.trim().is_empty()))
        .count();

    let period_label = match (&clean_start, &clean_end) {
        (Some(s), Some(e)) => format!("{s} a {e}"),
        (Some(s), None) => format!("Desde {s}"),
        (None, Some(e)) => format!("Hasta {e}"),
        (None, None) => "Todo el historial".to_string(),
    };

    // Build UTF-8 BOM CSV for direct opening in Excel / Google Sheets / CCLI Reporting
    let mut csv = String::from("\u{FEFF}");
    csv.push_str(&format!(
        "Iglesia,{}\nLicencia CCLI Iglesia,{}\nPeríodo,{}\n\n",
        escape_csv_cell(&church_name),
        escape_csv_cell(church_ccli_number.as_deref().unwrap_or("No configurado")),
        escape_csv_cell(&period_label)
    ));
    csv.push_str(
        "N° CCLI Canción,Título,Segundo Título,Autores,Copyright / Licencia,Dominio Público,Álbum,Año,Usos en Período,Última Fecha de Uso\n",
    );

    for r in &rows {
        let line = [
            escape_csv_cell(r.ccli_song.as_deref().unwrap_or("")),
            escape_csv_cell(&r.title),
            escape_csv_cell(r.alt_title.as_deref().unwrap_or("")),
            escape_csv_cell(&r.authors),
            escape_csv_cell(r.copyright.as_deref().unwrap_or("")),
            if r.public_domain { "Sí" } else { "No" }.to_string(),
            escape_csv_cell(r.album.as_deref().unwrap_or("")),
            r.year.map(|y| y.to_string()).unwrap_or_default(),
            r.usages_in_period.to_string(),
            escape_csv_cell(r.last_used_date.as_deref().unwrap_or("")),
        ]
        .join(",");
        csv.push_str(&line);
        csv.push('\n');
    }

    Ok(CcliReport {
        church_name,
        church_ccli_number,
        start_date: clean_start,
        end_date: clean_end,
        total_songs,
        total_usages,
        songs_with_ccli,
        rows,
        csv_content: csv,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::DatabaseManager;

    fn make_user(uuid: &str, role: UserRole) -> User {
        User {
            uuid: uuid.to_string(),
            username: uuid.to_string(),
            first_name: Some("User".into()),
            last_name: Some(uuid.to_string()),
            mother_last_name: None,
            person_uuid: None,
            person_reference: None,
            display_name: format!("User {uuid}"),
            role,
            roles: vec![role],
            is_church_account: false,
            has_password: true,
            active: true,
            updated_at: "2026-01-01T00:00:00Z".into(),
        }
    }

    #[test]
    fn records_daily_activity_and_enforces_admin_vs_user_scope() {
        let conn = DatabaseManager::in_memory().open_and_migrate().unwrap();
        let admin = make_user("u-admin", UserRole::Administrator);
        let editor = make_user("u-editor", UserRole::Editor);

        record_user_activity(&conn, &admin, "song", "s-1", "Sublime Gracia").unwrap();
        record_user_activity(&conn, &admin, "verse", "RV1909:43:3:16", "Juan 3:16").unwrap();
        record_user_activity(&conn, &editor, "song", "s-2", "Cuán Grande").unwrap();

        // Admin defaults to self
        let admin_self = get_user_daily_activity(&conn, &admin, None, 7).unwrap();
        assert_eq!(admin_self.user_uuid, "u-admin");
        assert_eq!(admin_self.total_songs_opened, 1);
        assert_eq!(admin_self.total_verses_opened, 1);
        assert_eq!(admin_self.days.len(), 7);

        // Admin can inspect another user
        let admin_viewing_editor =
            get_user_daily_activity(&conn, &admin, Some("u-editor"), 7).unwrap();
        assert_eq!(admin_viewing_editor.user_uuid, "u-editor");
        assert_eq!(admin_viewing_editor.total_songs_opened, 1);
        assert_eq!(admin_viewing_editor.total_verses_opened, 0);

        // Non-admin is always restricted to own activity even if requesting another uuid
        let editor_forced = get_user_daily_activity(&conn, &editor, Some("u-admin"), 7).unwrap();
        assert_eq!(editor_forced.user_uuid, "u-editor");
        assert_eq!(editor_forced.total_songs_opened, 1);
    }
}
