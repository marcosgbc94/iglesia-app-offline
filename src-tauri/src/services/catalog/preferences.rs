use crate::domain::{
    KeyboardShortcut, ProjectorPreferences, ProjectorStyleInput, ProjectorStylePreset, User,
};
use crate::error::{AppError, AppResult};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

const PREFS_SELECT: &str = r#"
    SELECT usuario_uuid, es_predeterminado_iglesia, tema_interfaz, color_fondo, color_texto,
           color_acento, fuente, tamano_base_cancion, tamano_base_biblia, negrita,
           sombra_activa, sombra_color, borde_activo, borde_color, borde_grosor,
           autoavance_segundos, bucle, mostrar_contador, mostrar_creditos,
           modo_desborde_himnario, modo_desborde_biblia, ajuste_linea_himnario,
           fondo_tipo, fondo_ruta, fondo_overlay_color, fondo_overlay_opacidad, fondo_desenfoque,
           salvapantallas_tipo, salvapantallas_ruta, ruta_biblioteca_local,
           monitor_proyector, monitor_retorno, autobloqueo_minutos, estilo_barra_inferior,
           estilo_visor_interno_json, estilo_visor_retorno_json, actualizado_en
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
        internal_style_json: row.get(34)?,
        stage_style_json: row.get(35)?,
        updated_at: row.get(36)?,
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
            monitor_proyector, monitor_retorno, autobloqueo_minutos, estilo_barra_inferior,
            estilo_visor_interno_json, estilo_visor_retorno_json, actualizado_en
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15,
            ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32, ?33, ?34, ?35, ?36, ?37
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
            estilo_visor_interno_json = excluded.estilo_visor_interno_json,
            estilo_visor_retorno_json = excluded.estilo_visor_retorno_json,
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
            prefs.internal_style_json,
            prefs.stage_style_json,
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

pub fn list_projector_styles(
    conn: &Connection,
    user_uuid: &str,
) -> AppResult<Vec<ProjectorStylePreset>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, usuario_uuid, nombre, color_fondo, color_texto, color_acento, fuente,
               tamano_base_cancion, tamano_base_biblia, negrita, sombra_activa, sombra_color,
               borde_activo, borde_color, borde_grosor, fondo_tipo, fondo_ruta,
               fondo_overlay_opacidad, fondo_desenfoque, actualizado_en
        FROM estilos_proyector
        WHERE usuario_uuid = ?1 AND vigencia = 1
        ORDER BY nombre COLLATE NOCASE ASC
        "#,
    )?;
    let list = stmt
        .query_map(params![user_uuid], |row| {
            Ok(ProjectorStylePreset {
                uuid: row.get(0)?,
                user_uuid: row.get(1)?,
                name: row.get(2)?,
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
                background_type: row.get(15)?,
                background_path: row.get(16)?,
                background_overlay_opacity: row.get(17)?,
                background_blur: row.get(18)?,
                updated_at: row.get(19)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(list)
}

const BUILTIN_STYLE_NAMES: &[&str] = &[
    "noche",
    "santuario",
    "santidad",
    "aguas",
    "oro",
    "la sangre",
    "adoración",
    "adoracion",
    "bosque",
    "personalizado",
];

pub fn save_projector_style(
    conn: &Connection,
    actor: &User,
    input: ProjectorStyleInput,
) -> AppResult<ProjectorStylePreset> {
    let clean_name = input.name.trim();
    if clean_name.is_empty() {
        return Err(AppError::Validation(
            "El nombre del estilo es obligatorio.".to_string(),
        ));
    }
    let lower = clean_name.to_lowercase();
    if BUILTIN_STYLE_NAMES.contains(&lower.as_str()) {
        return Err(AppError::Validation(format!(
            "\"{clean_name}\" está reservado para los estilos predeterminados del sistema."
        )));
    }

    let now = Utc::now().to_rfc3339();
    let existing_same_name: Option<String> = conn
        .query_row(
            "SELECT uuid FROM estilos_proyector WHERE usuario_uuid = ?1 AND lower(nombre) = lower(?2) AND vigencia = 1 LIMIT 1",
            params![&actor.uuid, clean_name],
            |row| row.get(0),
        )
        .optional()?;

    let style_uuid = match (input.uuid.filter(|u| !u.is_empty()), existing_same_name) {
        (Some(edit_id), Some(other_id)) if edit_id != other_id => {
            return Err(AppError::Validation(format!(
                "Ya tienes otro estilo guardado llamado \"{clean_name}\"."
            )));
        }
        (None, Some(_)) => {
            return Err(AppError::Validation(format!(
                "Ya tienes un estilo guardado llamado \"{clean_name}\"."
            )));
        }
        (Some(edit_id), _) => {
            conn.execute(
                r#"
                UPDATE estilos_proyector SET
                    nombre = ?1, color_fondo = ?2, color_texto = ?3, color_acento = ?4, fuente = ?5,
                    tamano_base_cancion = ?6, tamano_base_biblia = ?7, negrita = ?8,
                    sombra_activa = ?9, sombra_color = ?10, borde_activo = ?11, borde_color = ?12,
                    borde_grosor = ?13, fondo_tipo = ?14, fondo_ruta = ?15,
                    fondo_overlay_opacidad = ?16, fondo_desenfoque = ?17,
                    modificado_por = ?20, fecha_modificacion = ?18, actualizado_en = ?18
                WHERE uuid = ?19 AND usuario_uuid = ?20 AND vigencia = 1
                "#,
                params![
                    clean_name,
                    &input.background_color,
                    &input.text_color,
                    &input.accent_color,
                    &input.font_family,
                    input.song_base_font_size,
                    input.bible_base_font_size,
                    input.bold as i64,
                    input.shadow_enabled as i64,
                    &input.shadow_color,
                    input.stroke_enabled as i64,
                    &input.stroke_color,
                    input.stroke_width.clamp(1, 6),
                    &input.background_type,
                    &input.background_path,
                    input.background_overlay_opacity.clamp(0.0, 1.0),
                    input.background_blur.clamp(0, 30),
                    &now,
                    &edit_id,
                    &actor.uuid
                ],
            )?;
            let _ = crate::services::audit_service::record_audit_event(
                conn,
                actor,
                "modificar",
                "estilo_proyector",
                &edit_id,
                clean_name,
                None,
            );
            edit_id
        }
        (None, None) => {
            let new_id = Uuid::new_v4().to_string();
            conn.execute(
                r#"
                INSERT INTO estilos_proyector (
                    uuid, usuario_uuid, nombre, color_fondo, color_texto, color_acento, fuente,
                    tamano_base_cancion, tamano_base_biblia, negrita, sombra_activa, sombra_color,
                    borde_activo, borde_color, borde_grosor, fondo_tipo, fondo_ruta,
                    fondo_overlay_opacidad, fondo_desenfoque,
                    creado_por, fecha_creacion, modificado_por, fecha_modificacion,
                    activo, vigencia, actualizado_en
                ) VALUES (
                    ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19,
                    ?2, ?20, ?2, ?20, 1, 1, ?20
                )
                "#,
                params![
                    &new_id,
                    &actor.uuid,
                    clean_name,
                    &input.background_color,
                    &input.text_color,
                    &input.accent_color,
                    &input.font_family,
                    input.song_base_font_size,
                    input.bible_base_font_size,
                    input.bold as i64,
                    input.shadow_enabled as i64,
                    &input.shadow_color,
                    input.stroke_enabled as i64,
                    &input.stroke_color,
                    input.stroke_width.clamp(1, 6),
                    &input.background_type,
                    &input.background_path,
                    input.background_overlay_opacity.clamp(0.0, 1.0),
                    input.background_blur.clamp(0, 30),
                    &now
                ],
            )?;
            let _ = crate::services::audit_service::record_audit_event(
                conn,
                actor,
                "crear",
                "estilo_proyector",
                &new_id,
                clean_name,
                None,
            );
            new_id
        }
    };

    Ok(ProjectorStylePreset {
        uuid: style_uuid,
        user_uuid: actor.uuid.clone(),
        name: clean_name.to_string(),
        background_color: input.background_color,
        text_color: input.text_color,
        accent_color: input.accent_color,
        font_family: input.font_family,
        song_base_font_size: input.song_base_font_size,
        bible_base_font_size: input.bible_base_font_size,
        bold: input.bold,
        shadow_enabled: input.shadow_enabled,
        shadow_color: input.shadow_color,
        stroke_enabled: input.stroke_enabled,
        stroke_color: input.stroke_color,
        stroke_width: input.stroke_width.clamp(1, 6),
        background_type: input.background_type,
        background_path: input.background_path,
        background_overlay_opacity: input.background_overlay_opacity.clamp(0.0, 1.0),
        background_blur: input.background_blur.clamp(0, 30),
        updated_at: now,
    })
}

pub fn delete_projector_style(conn: &Connection, actor: &User, style_uuid: &str) -> AppResult<()> {
    let name: String = conn
        .query_row(
            "SELECT nombre FROM estilos_proyector WHERE uuid = ?1 AND usuario_uuid = ?2 AND vigencia = 1",
            params![style_uuid, &actor.uuid],
            |row| row.get(0),
        )
        .unwrap_or_else(|_| style_uuid.to_string());
    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE estilos_proyector
        SET vigencia = 0, eliminado_en = ?3, eliminado_por = ?2,
            modificado_por = ?2, fecha_modificacion = ?3, actualizado_en = ?3
        WHERE uuid = ?1 AND usuario_uuid = ?2
        "#,
        params![style_uuid, &actor.uuid, &now],
    )?;
    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "eliminar_logico",
        "estilo_proyector",
        style_uuid,
        &name,
        None,
    );
    Ok(())
}

pub fn ensure_background_assets_table(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS assets_fondo (
            uuid TEXT PRIMARY KEY,
            usuario_uuid TEXT NOT NULL,
            nombre TEXT NOT NULL,
            tipo TEXT NOT NULL,
            ruta_relativa TEXT NOT NULL,
            es_sistema INTEGER NOT NULL DEFAULT 0,
            creado_por TEXT,
            fecha_creacion TEXT NOT NULL,
            modificado_por TEXT,
            fecha_modificacion TEXT NOT NULL,
            eliminado_en TEXT,
            eliminado_por TEXT,
            activo INTEGER NOT NULL DEFAULT 1,
            vigencia INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_assets_fondo_vigencia ON assets_fondo(vigencia, activo, tipo);
        "#,
    )?;
    Ok(())
}

pub fn list_background_assets(
    conn: &Connection,
    library_root: &std::path::Path,
) -> AppResult<Vec<crate::domain::BackgroundAsset>> {
    ensure_background_assets_table(conn)?;
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, usuario_uuid, nombre, tipo, ruta_relativa, es_sistema, actualizado_en
        FROM assets_fondo
        WHERE vigencia = 1 AND activo = 1
        ORDER BY nombre COLLATE NOCASE ASC
        "#,
    )?;
    let rows = stmt
        .query_map([], |row| {
            let relative_path: String = row.get(4)?;
            let full_path = library_root.join(&relative_path);
            let file_path = full_path.to_string_lossy().to_string();
            Ok(crate::domain::BackgroundAsset {
                uuid: row.get(0)?,
                user_uuid: row.get(1)?,
                name: row.get(2)?,
                kind: row.get(3)?,
                file_path,
                relative_path,
                is_system: row.get::<_, i64>(5)? != 0,
                updated_at: row.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn create_background_asset(
    conn: &Connection,
    actor: &User,
    library_root: &std::path::Path,
    name: &str,
    kind: &str,
    source_path: &str,
) -> AppResult<crate::domain::BackgroundAsset> {
    ensure_background_assets_table(conn)?;
    let clean_name = name.trim();
    if clean_name.is_empty() {
        return Err(AppError::Validation(
            "El nombre del fondo es obligatorio.".to_string(),
        ));
    }
    let clean_kind = match kind {
        "image" | "video" => kind,
        _ => {
            return Err(AppError::Validation(
                "El tipo de archivo debe ser imagen o video.".to_string(),
            ))
        }
    };

    let src = std::path::Path::new(source_path);
    if !src.exists() || !src.is_file() {
        return Err(AppError::Validation(
            "El archivo seleccionado no existe.".to_string(),
        ));
    }

    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    let allowed_exts: &[&str] = if clean_kind == "image" {
        &["png", "jpg", "jpeg", "webp", "gif"]
    } else {
        &["mp4", "webm", "mov", "mkv"]
    };
    if !allowed_exts.contains(&ext.as_str()) {
        return Err(AppError::Validation(format!(
            "Formato de archivo no soportado (.{ext})."
        )));
    }

    let duplicate: Option<String> = conn
        .query_row(
            "SELECT uuid FROM assets_fondo WHERE lower(nombre) = lower(?1) AND tipo = ?2 AND vigencia = 1 LIMIT 1",
            params![clean_name, clean_kind],
            |row| row.get(0),
        )
        .optional()?;
    if duplicate.is_some() {
        return Err(AppError::Validation(format!(
            "Ya existe un fondo con el nombre \"{clean_name}\"."
        )));
    }

    let new_id = Uuid::new_v4().to_string();
    let assets_dir = library_root.join("assets").join("backgrounds");
    std::fs::create_dir_all(&assets_dir)?;

    let relative_path = format!("assets/backgrounds/{new_id}.{ext}");
    let target_path = library_root.join(&relative_path);
    std::fs::copy(src, &target_path)?;

    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        INSERT INTO assets_fondo (
            uuid, usuario_uuid, nombre, tipo, ruta_relativa, es_sistema,
            creado_por, fecha_creacion, modificado_por, fecha_modificacion,
            activo, vigencia, actualizado_en
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5, 0,
            ?2, ?6, ?2, ?6,
            1, 1, ?6
        )
        "#,
        params![
            &new_id,
            &actor.uuid,
            clean_name,
            clean_kind,
            &relative_path,
            &now,
        ],
    )?;

    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "crear",
        "asset_fondo",
        &new_id,
        clean_name,
        None,
    );

    Ok(crate::domain::BackgroundAsset {
        uuid: new_id,
        user_uuid: actor.uuid.clone(),
        name: clean_name.to_string(),
        kind: clean_kind.to_string(),
        file_path: target_path.to_string_lossy().to_string(),
        relative_path,
        is_system: false,
        updated_at: now,
    })
}

pub fn delete_background_asset(
    conn: &Connection,
    actor: &User,
    library_root: &std::path::Path,
    asset_uuid: &str,
) -> AppResult<()> {
    ensure_background_assets_table(conn)?;
    let row: Option<(String, String, i64)> = conn
        .query_row(
            "SELECT nombre, ruta_relativa, es_sistema FROM assets_fondo WHERE uuid = ?1 AND vigencia = 1",
            params![asset_uuid],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;

    let Some((name, relative_path, is_system)) = row else {
        return Ok(());
    };
    if is_system != 0 {
        return Err(AppError::Validation(
            "Los fondos del sistema no se pueden eliminar.".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    conn.execute(
        r#"
        UPDATE assets_fondo
        SET vigencia = 0, activo = 0, eliminado_en = ?3, eliminado_por = ?2,
            modificado_por = ?2, fecha_modificacion = ?3, actualizado_en = ?3
        WHERE uuid = ?1
        "#,
        params![asset_uuid, &actor.uuid, &now],
    )?;

    let full_path = library_root.join(&relative_path);
    if full_path.exists() {
        let _ = std::fs::remove_file(&full_path);
    }

    let _ = crate::services::audit_service::record_audit_event(
        conn,
        actor,
        "eliminar_logico",
        "asset_fondo",
        asset_uuid,
        &name,
        None,
    );
    Ok(())
}
