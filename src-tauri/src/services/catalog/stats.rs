use crate::domain::{DashboardStats, RecentSongStat, StatBucket, TopSongStat, User};
use crate::error::AppResult;
use rusqlite::Connection;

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
            "SELECT COALESCE(SUM(tamano_bytes), 0) FROM cancion_medios_locales",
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

    Ok(DashboardStats {
        total_songs,
        total_song_types,
        total_authors,
        total_tags,
        distribution_by_type,
        top_songs,
        top_tones,
        recent_songs,
        draft_songs,
        hidden_songs,
        deleted_songs,
        total_setlists,
        total_local_media_bytes,
        total_users,
    })
}
