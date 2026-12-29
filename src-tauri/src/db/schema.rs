use crate::error::AppResult;
use rusqlite::Connection;

pub const CURRENT_SCHEMA_VERSION: i64 = 11;

/// Applies all Spanish-named SQLite tables, indexes, and FTS5 virtual tables idempotently.
pub fn apply_migrations(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS configuracion_iglesia (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL,
            direccion TEXT,
            pastor TEXT,
            ccli_numero TEXT,
            hash_codigo_recuperacion TEXT NOT NULL,
            id_remoto INTEGER,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS usuarios (
            uuid TEXT PRIMARY KEY,
            usuario TEXT NOT NULL UNIQUE,
            nombre_visible TEXT NOT NULL,
            hash_contrasena TEXT,
            nombres TEXT,
            paterno TEXT,
            materno TEXT,
            rol TEXT NOT NULL CHECK (rol IN ('Administrador', 'Editor', 'Visualizador')),
            es_cuenta_iglesia INTEGER NOT NULL DEFAULT 0,
            activo INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tipos_cancion (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL UNIQUE,
            color TEXT NOT NULL DEFAULT '#3b82f6',
            activo INTEGER NOT NULL DEFAULT 1,
            vigencia INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS idiomas (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL UNIQUE,
            activo INTEGER NOT NULL DEFAULT 1,
            vigencia INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tonos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL UNIQUE,
            orden INTEGER NOT NULL,
            activo INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS generos_musicales (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL UNIQUE,
            activo INTEGER NOT NULL DEFAULT 1,
            vigencia INTEGER NOT NULL DEFAULT 1,
            eliminado_en TEXT,
            eliminado_por TEXT,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS autores (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL UNIQUE,
            activo INTEGER NOT NULL DEFAULT 1,
            vigencia INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS etiquetas (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL UNIQUE,
            color TEXT NOT NULL DEFAULT '#3b82f6',
            activo INTEGER NOT NULL DEFAULT 1,
            vigencia INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS canciones (
            uuid TEXT PRIMARY KEY,
            id_remoto INTEGER,
            iglesia_uuid TEXT,
            codigo TEXT,
            titulo TEXT NOT NULL,
            titulo_alternativo TEXT,
            tipo_cancion_uuid TEXT REFERENCES tipos_cancion(uuid) ON DELETE SET NULL,
            genero_musical_uuid TEXT REFERENCES generos_musicales(uuid) ON DELETE SET NULL,
            idioma_uuid TEXT REFERENCES idiomas(uuid) ON DELETE SET NULL,
            tono_id INTEGER REFERENCES tonos(id) ON DELETE SET NULL,
            anio INTEGER,
            album TEXT,
            etiqueta_version TEXT,
            grupo_version_uuid TEXT,
            numero TEXT,
            pagina TEXT,
            observaciones TEXT,
            es_mix INTEGER NOT NULL DEFAULT 0,
            es_nota INTEGER NOT NULL DEFAULT 0,
            borrador INTEGER NOT NULL DEFAULT 0,
            visible INTEGER NOT NULL DEFAULT 1,
            editable INTEGER NOT NULL DEFAULT 1,
            eliminable INTEGER NOT NULL DEFAULT 1,
            vigencia INTEGER NOT NULL DEFAULT 1,
            dominio_publico INTEGER NOT NULL DEFAULT 0,
            copyright TEXT,
            ccli_cancion TEXT,
            video_url TEXT,
            audio_ruta_remota TEXT,
            audio_tamano_remoto INTEGER,
            audio_estado_sincronizacion TEXT DEFAULT 'local',
            creado_por TEXT REFERENCES usuarios(uuid) ON DELETE SET NULL,
            fecha_creacion TEXT NOT NULL,
            modificado_por TEXT REFERENCES usuarios(uuid) ON DELETE SET NULL,
            fecha_modificacion TEXT NOT NULL,
            vistas INTEGER NOT NULL DEFAULT 0,
            version INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL,
            estado_sincronizacion TEXT NOT NULL DEFAULT 'synced'
        );

        CREATE INDEX IF NOT EXISTS idx_canciones_titulo ON canciones(titulo);
        CREATE INDEX IF NOT EXISTS idx_canciones_vigencia ON canciones(vigencia);

        CREATE TABLE IF NOT EXISTS cancion_medios_locales (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            cancion_uuid TEXT NOT NULL REFERENCES canciones(uuid) ON DELETE CASCADE,
            tipo_medio TEXT NOT NULL CHECK (tipo_medio IN ('audio', 'video')),
            nombre TEXT,
            ruta_relativa TEXT NOT NULL,
            nombre_archivo_original TEXT NOT NULL,
            tamano_bytes INTEGER NOT NULL DEFAULT 0,
            sincronizar_nube INTEGER NOT NULL DEFAULT 0,
            creado_por TEXT,
            fecha_creacion TEXT,
            modificado_por TEXT,
            fecha_modificacion TEXT,
            activo INTEGER NOT NULL DEFAULT 1,
            vigencia INTEGER NOT NULL DEFAULT 1,
            eliminado_en TEXT,
            eliminado_por TEXT,
            actualizado_en TEXT NOT NULL
        );

        CREATE UNIQUE INDEX IF NOT EXISTS idx_cancion_medios_locales_activo
            ON cancion_medios_locales (cancion_uuid, tipo_medio)
            WHERE activo = 1 AND vigencia = 1;

        CREATE TABLE IF NOT EXISTS cancion_diapositivas (
            uuid TEXT PRIMARY KEY,
            cancion_uuid TEXT NOT NULL REFERENCES canciones(uuid) ON DELETE CASCADE,
            orden INTEGER NOT NULL,
            seccion TEXT NOT NULL DEFAULT 'Estrofa',
            texto TEXT NOT NULL,
            texto_acordes TEXT,
            tiene_acordes INTEGER NOT NULL DEFAULT 0,
            duracion REAL,
            mix_titulo TEXT,
            tono TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_diapositivas_cancion ON cancion_diapositivas(cancion_uuid, orden);

        CREATE VIRTUAL TABLE IF NOT EXISTS canciones_fts USING fts5(
            cancion_uuid UNINDEXED,
            titulo,
            autores,
            codigo,
            numero,
            letra_normalizada
        );

        CREATE TABLE IF NOT EXISTS cancion_autores (
            cancion_uuid TEXT NOT NULL REFERENCES canciones(uuid) ON DELETE CASCADE,
            autor_uuid TEXT NOT NULL REFERENCES autores(uuid) ON DELETE CASCADE,
            PRIMARY KEY (cancion_uuid, autor_uuid)
        );

        CREATE TABLE IF NOT EXISTS cancion_etiquetas (
            cancion_uuid TEXT NOT NULL REFERENCES canciones(uuid) ON DELETE CASCADE,
            etiqueta_uuid TEXT NOT NULL REFERENCES etiquetas(uuid) ON DELETE CASCADE,
            PRIMARY KEY (cancion_uuid, etiqueta_uuid)
        );

        CREATE TABLE IF NOT EXISTS cancion_favoritos (
            usuario_uuid TEXT NOT NULL REFERENCES usuarios(uuid) ON DELETE CASCADE,
            cancion_uuid TEXT NOT NULL REFERENCES canciones(uuid) ON DELETE CASCADE,
            creado_en TEXT NOT NULL,
            PRIMARY KEY (usuario_uuid, cancion_uuid)
        );

        CREATE TABLE IF NOT EXISTS biblia_favoritos (
            uuid TEXT PRIMARY KEY,
            usuario_uuid TEXT NOT NULL REFERENCES usuarios(uuid) ON DELETE CASCADE,
            biblia_codigo TEXT NOT NULL,
            libro_indice INTEGER NOT NULL,
            libro_nombre TEXT NOT NULL,
            capitulo_indice INTEGER NOT NULL,
            capitulo INTEGER NOT NULL,
            versiculo_indice INTEGER NOT NULL,
            versiculo INTEGER NOT NULL,
            extracto TEXT NOT NULL,
            creado_en TEXT NOT NULL,
            actualizado_en TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_biblia_favoritos_usuario ON biblia_favoritos(usuario_uuid);

        CREATE TABLE IF NOT EXISTS listas_culto (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL,
            fecha_culto TEXT,
            token_publico TEXT,
            creado_por TEXT REFERENCES usuarios(uuid) ON DELETE SET NULL,
            actualizado_en TEXT NOT NULL,
            estado_sincronizacion TEXT NOT NULL DEFAULT 'synced'
        );

        CREATE TABLE IF NOT EXISTS lista_culto_items (
            uuid TEXT PRIMARY KEY,
            lista_culto_uuid TEXT NOT NULL REFERENCES listas_culto(uuid) ON DELETE CASCADE,
            orden INTEGER NOT NULL,
            cancion_uuid TEXT NOT NULL REFERENCES canciones(uuid) ON DELETE CASCADE,
            semitonos_transposicion INTEGER NOT NULL DEFAULT 0,
            notas TEXT
        );

        CREATE TABLE IF NOT EXISTS biblias (
            codigo TEXT PRIMARY KEY,
            nombre TEXT NOT NULL,
            idioma_nombre TEXT NOT NULL DEFAULT 'Español',
            ruta_json_local TEXT,
            formato TEXT NOT NULL CHECK (formato IN ('legacy_books', 'only_bible_flat')),
            tiene_titulos INTEGER NOT NULL DEFAULT 0,
            es_dominio_publico INTEGER NOT NULL DEFAULT 0,
            atribucion TEXT,
            aviso_copyright TEXT,
            activa INTEGER NOT NULL DEFAULT 1,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS biblia_libros (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            biblia_codigo TEXT NOT NULL REFERENCES biblias(codigo) ON DELETE CASCADE,
            libro_indice INTEGER NOT NULL,
            nombre TEXT NOT NULL,
            testamento TEXT NOT NULL CHECK (testamento IN ('AT', 'NT')),
            total_capitulos INTEGER NOT NULL DEFAULT 1,
            UNIQUE (biblia_codigo, libro_indice)
        );

        CREATE TABLE IF NOT EXISTS biblia_versiculos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            biblia_codigo TEXT NOT NULL REFERENCES biblias(codigo) ON DELETE CASCADE,
            libro_indice INTEGER NOT NULL,
            libro_nombre TEXT NOT NULL,
            capitulo INTEGER NOT NULL,
            versiculo INTEGER NOT NULL,
            titulo_seccion TEXT,
            texto TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_biblia_versiculos_lookup
            ON biblia_versiculos(biblia_codigo, libro_indice, capitulo, versiculo);

        CREATE VIRTUAL TABLE IF NOT EXISTS biblia_versiculos_fts USING fts5(
            biblia_codigo UNINDEXED,
            libro_indice UNINDEXED,
            libro_nombre UNINDEXED,
            capitulo UNINDEXED,
            versiculo UNINDEXED,
            titulo_seccion,
            texto
        );

        CREATE TABLE IF NOT EXISTS preferencias_proyector (
            usuario_uuid TEXT PRIMARY KEY,
            es_predeterminado_iglesia INTEGER NOT NULL DEFAULT 0,
            tema_interfaz TEXT NOT NULL DEFAULT 'system',
            color_fondo TEXT NOT NULL DEFAULT '#090d16',
            color_texto TEXT NOT NULL DEFAULT '#ffffff',
            color_acento TEXT NOT NULL DEFAULT '#f59e0b',
            fuente TEXT NOT NULL DEFAULT 'Montserrat',
            tamano_base_cancion INTEGER NOT NULL DEFAULT 56,
            tamano_base_biblia INTEGER NOT NULL DEFAULT 46,
            negrita INTEGER NOT NULL DEFAULT 1,
            sombra_activa INTEGER NOT NULL DEFAULT 1,
            sombra_color TEXT NOT NULL DEFAULT '#000000',
            borde_activo INTEGER NOT NULL DEFAULT 0,
            borde_color TEXT NOT NULL DEFAULT '#000000',
            borde_grosor INTEGER NOT NULL DEFAULT 2,
            autoavance_segundos INTEGER NOT NULL DEFAULT 8,
            bucle INTEGER NOT NULL DEFAULT 0,
            mostrar_contador INTEGER NOT NULL DEFAULT 1,
            mostrar_creditos INTEGER NOT NULL DEFAULT 1,
            modo_desborde_himnario TEXT NOT NULL DEFAULT 'auto_fit',
            modo_desborde_biblia TEXT NOT NULL DEFAULT 'auto_paginate',
            ajuste_linea_himnario INTEGER NOT NULL DEFAULT 1,
            fondo_tipo TEXT NOT NULL DEFAULT 'solid',
            fondo_ruta TEXT,
            fondo_overlay_color TEXT NOT NULL DEFAULT '#000000',
            fondo_overlay_opacidad REAL NOT NULL DEFAULT 0.35,
            fondo_desenfoque INTEGER NOT NULL DEFAULT 0,
            salvapantallas_tipo TEXT NOT NULL DEFAULT 'solid',
            salvapantallas_ruta TEXT,
            ruta_biblioteca_local TEXT,
            monitor_proyector TEXT,
            monitor_retorno TEXT,
            autobloqueo_minutos INTEGER NOT NULL DEFAULT 0,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS atajos_teclado (
            usuario_uuid TEXT NOT NULL,
            accion TEXT NOT NULL,
            combinacion TEXT NOT NULL,
            actualizado_en TEXT NOT NULL,
            PRIMARY KEY (usuario_uuid, accion)
        );

        CREATE TABLE IF NOT EXISTS estilos_proyector (
            uuid TEXT PRIMARY KEY,
            usuario_uuid TEXT NOT NULL REFERENCES usuarios(uuid) ON DELETE CASCADE,
            nombre TEXT NOT NULL,
            color_fondo TEXT NOT NULL,
            color_texto TEXT NOT NULL,
            color_acento TEXT NOT NULL,
            fuente TEXT NOT NULL,
            tamano_base_cancion INTEGER NOT NULL,
            tamano_base_biblia INTEGER NOT NULL,
            negrita INTEGER NOT NULL DEFAULT 1,
            sombra_activa INTEGER NOT NULL DEFAULT 1,
            sombra_color TEXT NOT NULL DEFAULT '#000000',
            borde_activo INTEGER NOT NULL DEFAULT 0,
            borde_color TEXT NOT NULL DEFAULT '#000000',
            borde_grosor INTEGER NOT NULL DEFAULT 2,
            fondo_tipo TEXT NOT NULL DEFAULT 'solid',
            fondo_ruta TEXT,
            fondo_overlay_opacidad REAL NOT NULL DEFAULT 0.35,
            fondo_desenfoque INTEGER NOT NULL DEFAULT 0,
            actualizado_en TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_estilos_proyector_usuario
            ON estilos_proyector(usuario_uuid);

        CREATE TABLE IF NOT EXISTS fuentes_api_letras (
            uuid TEXT PRIMARY KEY,
            nombre TEXT NOT NULL UNIQUE,
            tipo_proveedor TEXT NOT NULL CHECK (tipo_proveedor IN ('lrclib', 'lyrics_ovh', 'json_generico')),
            url_base TEXT NOT NULL,
            ruta_busqueda TEXT NOT NULL DEFAULT '/api/search',
            clave_api TEXT,
            cabecera_auth TEXT,
            prefijo_auth TEXT,
            timeout_segundos INTEGER NOT NULL DEFAULT 10,
            soporta_tiempos INTEGER NOT NULL DEFAULT 1,
            prioridad INTEGER NOT NULL DEFAULT 10,
            activo INTEGER NOT NULL DEFAULT 1,
            es_predeterminada INTEGER NOT NULL DEFAULT 0,
            notas TEXT,
            creado_en TEXT NOT NULL,
            actualizado_en TEXT NOT NULL
        );
        "#,
    )?;

    #[cfg(feature = "cloud-sync")]
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS capacidades_servidor (
            iglesia_uuid TEXT PRIMARY KEY,
            audio_habilitado INTEGER NOT NULL DEFAULT 0,
            tamano_max_audio_bytes INTEGER NOT NULL DEFAULT 0,
            cuota_audio_iglesia_bytes INTEGER NOT NULL DEFAULT 0,
            cuota_audio_personal_bytes INTEGER NOT NULL DEFAULT 0,
            transferencia_habilitada INTEGER NOT NULL DEFAULT 0,
            actualizado_en TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS estado_sincronizacion (
            iglesia_uuid TEXT PRIMARY KEY,
            ultimo_pull_en TEXT,
            ultimo_estado TEXT NOT NULL DEFAULT 'idle',
            ultimo_error TEXT
        );

        CREATE TABLE IF NOT EXISTS cola_sincronizacion (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tipo_entidad TEXT NOT NULL,
            entidad_uuid TEXT NOT NULL,
            operacion TEXT NOT NULL,
            carga_json TEXT NOT NULL,
            intentos INTEGER NOT NULL DEFAULT 0,
            creado_en TEXT NOT NULL,
            ultimo_error TEXT
        );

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

    // Idempotent incremental column additions for older databases
    for (table, column, definition) in [
        ("tipos_cancion", "color", "TEXT NOT NULL DEFAULT '#3b82f6'"),
        ("tipos_cancion", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("tipos_cancion", "eliminado_en", "TEXT"),
        ("tipos_cancion", "eliminado_por", "TEXT"),
        ("idiomas", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("idiomas", "eliminado_en", "TEXT"),
        ("idiomas", "eliminado_por", "TEXT"),
        ("autores", "activo", "INTEGER NOT NULL DEFAULT 1"),
        ("autores", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("autores", "eliminado_en", "TEXT"),
        ("autores", "eliminado_por", "TEXT"),
        ("etiquetas", "activo", "INTEGER NOT NULL DEFAULT 1"),
        ("etiquetas", "vigencia", "INTEGER NOT NULL DEFAULT 1"),
        ("etiquetas", "eliminado_en", "TEXT"),
        ("etiquetas", "eliminado_por", "TEXT"),
        ("canciones", "eliminado_en", "TEXT"),
        ("canciones", "eliminado_por", "TEXT"),
        ("canciones", "titulo_alternativo", "TEXT"),
        ("canciones", "genero_musical_uuid", "TEXT"),
        ("canciones", "anio", "INTEGER"),
        ("canciones", "album", "TEXT"),
        ("canciones", "etiqueta_version", "TEXT"),
        ("canciones", "grupo_version_uuid", "TEXT"),
        (
            "biblias",
            "tipo_licencia",
            "TEXT NOT NULL DEFAULT 'dominio_publico'",
        ),
        (
            "biblias",
            "certificacion_aceptada",
            "INTEGER NOT NULL DEFAULT 0",
        ),
        ("biblias", "certificado_en", "TEXT"),
        ("biblias", "certificado_por", "TEXT"),
        ("biblias", "color", "TEXT"),
        ("biblias", "por_defecto", "INTEGER NOT NULL DEFAULT 0"),
        (
            "preferencias_proyector",
            "estilo_barra_inferior",
            "TEXT NOT NULL DEFAULT 'blue_glass'",
        ),
        (
            "preferencias_proyector",
            "estilo_visor_interno_json",
            "TEXT",
        ),
        (
            "preferencias_proyector",
            "estilo_visor_retorno_json",
            "TEXT",
        ),
    ] {
        ensure_column_exists(conn, table, column, definition)?;
    }

    conn.execute_batch(
        "CREATE INDEX IF NOT EXISTS idx_canciones_grupo_version ON canciones(grupo_version_uuid);",
    )?;

    Ok(())
}

pub fn ensure_column_exists(
    conn: &Connection,
    table: &str,
    column: &str,
    definition: &str,
) -> AppResult<()> {
    let mut stmt = conn.prepare(&format!("PRAGMA table_info({table})"))?;
    let existing: Vec<String> = stmt
        .query_map([], |row| row.get(1))?
        .collect::<Result<Vec<_>, _>>()?;
    if !existing.iter().any(|c| c == column) {
        conn.execute(
            &format!("ALTER TABLE {table} ADD COLUMN {column} {definition}"),
            [],
        )?;
    }
    Ok(())
}
