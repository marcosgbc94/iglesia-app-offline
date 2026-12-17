use crate::domain::{KeyboardShortcut, ProjectorPreferences, User};
use crate::error::{AppError, AppResult};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};

const PREFS_SELECT: &str = r#"
    SELECT usuario_uuid, es_predeterminado_iglesia, tema_interfaz, color_fondo, color_texto,
           color_acento, fuente, tamano_base_cancion, tamano_base_biblia, negrita,
           sombra_activa, sombra_color, borde_activo, borde_color, borde_grosor,
           autoavance_segundos, bucle, mostrar_contador, mostrar_creditos,
           modo_desborde_himnario, modo_desborde_biblia, ajuste_linea_himnario,
           fondo_tipo, fondo_ruta, fondo_overlay_color, fondo_overlay_opacidad, fondo_desenfoque,
           salvapantallas_tipo, salvapantallas_ruta, ruta_biblioteca_local,
           monitor_proyector, monitor_retorno, autobloqueo_minutos, estilo_barra_inferior, actualizado_en
    FROM preferencias_proyector
"#;

fn map_prefs_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ProjectorPreferences> {
    Ok(ProjectorPreferences {
        user_uuid: row.get(0)?,
        is_church_default: row.get::<_, i64>(1)? != 0,
        ui_theme: row.get(2)?,
        background_color: row.get(3)?,
        text_color: row.get(4)?,
        accent_color: row.get(5)?,
        font_family: row.get(6)?,
        song_base_font_size: row.get(7)?,
        bible_base_font_size: row.get(8)?,
        bold: row.get::<_, i64>(9)? != 0,
        shadow_enabled: row.get::<_, i64>(10)? != 0,
        shadow_color: row.get(11)?,
        stroke_enabled: row.get::<_, i64>(12)? != 0,
        stroke_color: row.get(13)?,
        stroke_width: row.get(14)?,
        autoplay_seconds: row.get(15)?,
        loop_enabled: row.get::<_, i64>(16)? != 0,
        show_slide_counter: row.get::<_, i64>(17)? != 0,
        show_credits: row.get::<_, i64>(18)? != 0,
        hymnal_overflow_mode: row.get(19)?,
        bible_overflow_mode: row.get(20)?,
        hymnal_word_wrap: row.get::<_, i64>(21)? != 0,
        background_type: row.get(22)?,
        background_path: row.get(23)?,
        background_overlay_color: row.get(24)?,
        background_overlay_opacity: row.get(25)?,
        background_blur: row.get(26)?,
        screensaver_type: row.get(27)?,
        screensaver_path: row.get(28)?,
        local_media_dir: row.get(29)?,
        projector_monitor: row.get(30)?,
        stage_monitor: row.get(31)?,
        auto_lock_minutes: row.get(32)?,
        live_bar_style: row.get(33)?,
        updated_at: row.get(34)?,
    })
}

/// Gets preferences for the active user, falling back to church defaults if none exist.
pub fn get_effective_preferences(
    conn: &Connection,
    user_uuid: &str,
) -> AppResult<ProjectorPreferences> {
    let user_sql = format!("{PREFS_SELECT} WHERE usuario_uuid = ?1");
    if let Some(prefs) = conn
        .query_row(&user_sql, params![user_uuid], map_prefs_row)
        .optional()?
    {
        return Ok(prefs);
    }

    let church_sql = format!("{PREFS_SELECT} WHERE es_predeterminado_iglesia = 1 LIMIT 1");
    if let Some(mut church_prefs) = conn.query_row(&church_sql, [], map_prefs_row).optional()? {
        church_prefs.user_uuid = user_uuid.to_string();
        church_prefs.is_church_default = false;
        return Ok(church_prefs);
    }

    Ok(ProjectorPreferences::default_for(user_uuid, false))
}

pub fn save_preferences(
    conn: &Connection,
    actor: &User,
    prefs: ProjectorPreferences,
    as_church_default: bool,
) -> AppResult<ProjectorPreferences> {
    if as_church_default && !actor.role.is_admin() {
        return Err(AppError::Forbidden(
            "Only Administrators can modify church default preferences.".to_string(),
        ));
    }

    let target_uuid = if as_church_default {
        conn.query_row("SELECT uuid FROM configuracion_iglesia LIMIT 1", [], |row| {
            row.get::<_, String>(0)
        })
        .optional()?
        .unwrap_or_else(|| "church_default".to_string())
    } else {
        actor.uuid.clone()
    };

    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        INSERT INTO preferencias_proyector (
            usuario_uuid, es_predeterminado_iglesia, tema_interfaz, color_fondo, color_texto,
            color_acento, fuente, tamano_base_cancion, tamano_base_biblia, negrita,
            sombra_activa, sombra_color, borde_activo, borde_color, borde_grosor,
            autoavance_segundos, bucle, mostrar_contador, mostrar_creditos,
            modo_desborde_himnario, modo_desborde_biblia, ajuste_linea_himnario,
            fondo_tipo, fondo_ruta, fondo_overlay_color, fondo_overlay_opacidad, fondo_desenfoque,
            salvapantallas_tipo, salvapantallas_ruta, ruta_biblioteca_local,
            monitor_proyector, monitor_retorno, autobloqueo_minutos, estilo_barra_inferior, actualizado_en
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15,
            ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32, ?33, ?34, ?35
        )
        ON CONFLICT(usuario_uuid) DO UPDATE SET
            es_predeterminado_iglesia = excluded.es_predeterminado_iglesia,
            tema_interfaz = excluded.tema_interfaz,
            color_fondo = excluded.color_fondo,
            color_texto = excluded.color_texto,
            color_acento = excluded.color_acento,
            fuente = excluded.fuente,
            tamano_base_cancion = excluded.tamano_base_cancion,
            tamano_base_biblia = excluded.tamano_base_biblia,
            negrita = excluded.negrita,
            sombra_activa = excluded.sombra_activa,
            sombra_color = excluded.sombra_color,
            borde_activo = excluded.borde_activo,
            borde_color = excluded.borde_color,
            borde_grosor = excluded.borde_grosor,
            autoavance_segundos = excluded.autoavance_segundos,
            bucle = excluded.bucle,
            mostrar_contador = excluded.mostrar_contador,
            mostrar_creditos = excluded.mostrar_creditos,
            modo_desborde_himnario = excluded.modo_desborde_himnario,
            modo_desborde_biblia = excluded.modo_desborde_biblia,
            ajuste_linea_himnario = excluded.ajuste_linea_himnario,
            fondo_tipo = excluded.fondo_tipo,
            fondo_ruta = excluded.fondo_ruta,
            fondo_overlay_color = excluded.fondo_overlay_color,
            fondo_overlay_opacidad = excluded.fondo_overlay_opacidad,
            fondo_desenfoque = excluded.fondo_desenfoque,
            salvapantallas_tipo = excluded.salvapantallas_tipo,
            salvapantallas_ruta = excluded.salvapantallas_ruta,
            ruta_biblioteca_local = excluded.ruta_biblioteca_local,
            monitor_proyector = excluded.monitor_proyector,
            monitor_retorno = excluded.monitor_retorno,
            autobloqueo_minutos = excluded.autobloqueo_minutos,
            estilo_barra_inferior = excluded.estilo_barra_inferior,
            actualizado_en = excluded.actualizado_en
        "#,
        params![
            &target_uuid,
            as_church_default as i64,
            prefs.ui_theme,
            prefs.background_color,
            prefs.text_color,
            prefs.accent_color,
            prefs.font_family,
            prefs.song_base_font_size,
            prefs.bible_base_font_size,
            prefs.bold as i64,
            prefs.shadow_enabled as i64,
            prefs.shadow_color,
            prefs.stroke_enabled as i64,
            prefs.stroke_color,
            prefs.stroke_width.clamp(1, 6),
            prefs.autoplay_seconds.max(1),
            prefs.loop_enabled as i64,
            prefs.show_slide_counter as i64,
            prefs.show_credits as i64,
            prefs.hymnal_overflow_mode,
            prefs.bible_overflow_mode,
            prefs.hymnal_word_wrap as i64,
            prefs.background_type,
            prefs.background_path,
            prefs.background_overlay_color,
            prefs.background_overlay_opacity.clamp(0.0, 1.0),
            prefs.background_blur.clamp(0, 30),
            prefs.screensaver_type,
            prefs.screensaver_path,
            prefs.local_media_dir,
            prefs.projector_monitor,
            prefs.stage_monitor,
            prefs.auto_lock_minutes.max(0),
            prefs.live_bar_style,
            &now
        ],
    )?;

    get_effective_preferences(conn, &target_uuid)
}

pub fn reset_preferences_to_church_default(
    conn: &Connection,
    actor: &User,
) -> AppResult<ProjectorPreferences> {
    conn.execute(
        "DELETE FROM preferencias_proyector WHERE usuario_uuid = ?1 AND es_predeterminado_iglesia = 0",
        params![&actor.uuid],
    )?;
    get_effective_preferences(conn, &actor.uuid)
}

pub fn list_keyboard_shortcuts(
    conn: &Connection,
    user_uuid: &str,
) -> AppResult<Vec<KeyboardShortcut>> {
    let mut stmt = conn.prepare(
        "SELECT accion, combinacion FROM atajos_teclado WHERE usuario_uuid = ?1 ORDER BY accion ASC",
    )?;
    let list = stmt
        .query_map(params![user_uuid], |row| {
            Ok(KeyboardShortcut {
                action: row.get(0)?,
                shortcut: row.get(1)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

pub fn save_keyboard_shortcuts(
    conn: &Connection,
    actor: &User,
    shortcuts: Vec<KeyboardShortcut>,
) -> AppResult<()> {
    let now = Utc::now().to_rfc3339();
    for item in shortcuts {
        conn.execute(
            r#"
            INSERT INTO atajos_teclado (usuario_uuid, accion, combinacion, actualizado_en)
            VALUES (?1, ?2, ?3, ?4)
            ON CONFLICT(usuario_uuid, accion) DO UPDATE SET
                combinacion = excluded.combinacion,
                actualizado_en = excluded.actualizado_en
            "#,
            params![&actor.uuid, item.action, item.shortcut, &now],
        )?;
    }
    Ok(())
}
