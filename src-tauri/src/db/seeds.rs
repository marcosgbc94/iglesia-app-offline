use crate::db::bible_adapters::BibleAdapterRegistry;
use crate::db::text_normalizer;
use crate::error::AppResult;
use chrono::Utc;
use rusqlite::{params, Connection};
use std::path::Path;
use uuid::Uuid;

const BUNDLED_RV1909_JSON: &str = include_str!("../../resources/rv1909_bundled.json");

pub fn seed_reference_catalogs(conn: &Connection) -> AppResult<()> {
    let now = Utc::now().to_rfc3339();

    let default_song_types = [
        ("Alabanza", "#10b981"),
        ("Adoración", "#8b5cf6"),
        ("Himno", "#3b82f6"),
        ("Coro", "#f59e0b"),
        ("Mix", "#ec4899"),
    ];
    for (name, color) in default_song_types {
        conn.execute(
            "INSERT OR IGNORE INTO tipos_cancion (uuid, nombre, color, activo, actualizado_en) VALUES (?1, ?2, ?3, 1, ?4)",
            params![Uuid::new_v4().to_string(), name, color, now],
        )?;
        // Backfill distinct curated colors for existing default types still on the fallback blue
        if color != "#3b82f6" {
            let _ = conn.execute(
                "UPDATE tipos_cancion SET color = ?1 WHERE LOWER(nombre) = LOWER(?2) AND color = '#3b82f6'",
                params![color, name],
            );
        }
    }

    let default_languages = [
        "Español",
        "Inglés",
        "Portugués",
        "Francés",
        "Italiano",
        "Alemán",
        "Coreano",
        "Chino",
        "Japonés",
        "Ruso",
        "Hebreo",
        "Griego",
        "Árabe",
        "Latín",
    ];
    for name in default_languages {
        conn.execute(
            "INSERT OR IGNORE INTO idiomas (uuid, nombre, activo, actualizado_en) VALUES (?1, ?2, 1, ?3)",
            params![Uuid::new_v4().to_string(), name, now],
        )?;
    }

    let default_tones = [
        ("C", 1),
        ("C#", 2),
        ("D", 3),
        ("D#", 4),
        ("E", 5),
        ("F", 6),
        ("F#", 7),
        ("G", 8),
        ("G#", 9),
        ("A", 10),
        ("A#", 11),
        ("B", 12),
    ];
    for (name, order) in default_tones {
        conn.execute(
            "INSERT OR IGNORE INTO tonos (nombre, orden, activo) VALUES (?1, ?2, 1)",
            params![name, order],
        )?;
    }

    let default_music_genres = [
        "Contemporáneo",
        "Balada",
        "Góspel",
        "Rock Cristiano",
        "Acústico",
        "Tradicional",
        "Pop Cristiano",
        "Folclórico",
        "Júbilo",
    ];
    for name in default_music_genres {
        conn.execute(
            "INSERT OR IGNORE INTO generos_musicales (uuid, nombre, activo, vigencia, actualizado_en) VALUES (?1, ?2, 1, 1, ?3)",
            params![Uuid::new_v4().to_string(), name, now],
        )?;
    }

    Ok(())
}

/// Ensures `parametros_sistema` exists and seeds default system parameters idempotently.
pub fn ensure_system_parameters_table_and_seed(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS parametros_sistema (
            clave TEXT PRIMARY KEY,
            categoria TEXT NOT NULL,
            nombre TEXT NOT NULL,
            descripcion TEXT NOT NULL,
            tipo_valor TEXT NOT NULL CHECK (tipo_valor IN ('number', 'boolean', 'string', 'select')),
            valor TEXT NOT NULL,
            valor_por_defecto TEXT NOT NULL,
            opciones_json TEXT,
            actualizado_en TEXT NOT NULL
        );
        "#,
    )?;

    let now = Utc::now().to_rfc3339();
    let defaults: &[(&str, &str, &str, &str, &str, &str, Option<&str>)] = &[
        (
            "paginacion_himnario",
            "Listados",
            "Canciones por página en Himnario",
            "Cantidad de canciones mostradas por página en el listado principal del Himnario.",
            "number",
            "20",
            None,
        ),
        (
            "paginacion_biblia",
            "Listados",
            "Lecturas por página en Biblia",
            "Cantidad de lecturas abiertas mostradas por página en el módulo de Biblia.",
            "number",
            "10",
            None,
        ),
        (
            "max_lecturas_biblia_abiertas",
            "Listados",
            "Máximo de lecturas bíblicas abiertas",
            "Límite simultáneo de lecturas abiertas permitidas en la pantalla de Biblia.",
            "number",
            "8",
            None,
        ),
        (
            "paginacion_catalogos",
            "Listados",
            "Registros por página en Catálogos",
            "Cantidad por defecto de registros por página en Autores, Etiquetas, Idiomas y Tipos.",
            "number",
            "10",
            None,
        ),
        (
            "limite_busqueda_biblia",
            "Búsqueda",
            "Límite de resultados de búsqueda bíblica (FTS5)",
            "Máximo de versículos devueltos por consulta en el buscador offline de Biblia.",
            "number",
            "50",
            None,
        ),
        (
            "autoavance_segundos_defecto",
            "Proyección",
            "Segundos por defecto de Autoplay",
            "Intervalo inicial entre diapositivas cuando no hay tiempos grabados.",
            "number",
            "8",
            None,
        ),
        (
            "mostrar_portada_cancion",
            "Proyección",
            "Mostrar diapositiva de portada al inicio",
            "Inserta automáticamente una diapositiva de portada con el título al proyectar canciones.",
            "boolean",
            "true",
            None,
        ),
        (
            "mostrar_fin_cancion",
            "Proyección",
            "Mostrar diapositiva FIN al concluir",
            "Agrega una diapositiva de cierre al final de cada canción (excepto notas).",
            "boolean",
            "true",
            None,
        ),
        (
            "max_caracteres_linea_slide",
            "Proyección",
            "Máximo de caracteres por línea en diapositivas",
            "Límite de caracteres por línea usado cuando se activa 'Forzar límite de caracteres' (divide por palabra sin cortar ninguna).",
            "number",
            "30",
            None,
        ),
        (
            "max_lineas_por_slide",
            "Proyección",
            "Máximo de líneas por diapositiva antes de dividir",
            "Cuando 'Dividir diapositivas largas' está activo, toda diapositiva que supere este número de líneas se divide automáticamente en partes.",
            "number",
            "5",
            None,
        ),
        (
            "reproducir_media_todos_visores",
            "Proyección",
            "Reproducir video/YouTube en todos los visores a la vez",
            "Si está desactivado (recomendado por rendimiento), cuando el visor externo está abierto el video o YouTube se reproduce solo en los visores externos y no en el visor interno.",
            "boolean",
            "false",
            None,
        ),
        (
            "prefijo_codigo_cancion_defecto",
            "Catálogo",
            "Prefijo de código por defecto",
            "Letra inicial usada al generar códigos automáticos cuando el título no contiene letras.",
            "string",
            "X",
            None,
        ),
        (
            "max_respaldos_previos",
            "Respaldos",
            "Máximo de respaldos automáticos pre-migración",
            "Número de copias de seguridad rotativas conservadas en la carpeta de respaldos.",
            "number",
            "5",
            None,
        ),
        (
            "carpeta_logs",
            "Respaldos",
            "Carpeta de registros del sistema (Logs)",
            "Ruta local donde se guardan los archivos diarios de registro (.log). Si está vacía usa Documentos/Himnario Desktop/Logs.",
            "string",
            "",
            None,
        ),
        (
            "autobloqueo_minutos_defecto",
            "Seguridad",
            "Auto-bloqueo por inactividad por defecto (minutos)",
            "Minutos de inactividad para perfiles nuevos (0 desactiva el bloqueo automático).",
            "number",
            "0",
            None,
        ),
        (
            "exigir_clave_fuerte",
            "Seguridad",
            "Bloquear contraseñas débiles en todo el sistema",
            "Impide registrar o cambiar contraseñas clasificadas como débiles en cualquier pantalla.",
            "boolean",
            "true",
            None,
        ),
        (
            "control_remoto_pin_obligatorio",
            "Seguridad",
            "Exigir PIN obligatorio en Control Remoto LAN",
            "Si está activado, ningún usuario podrá iniciar el Control Remoto LAN sin definir un PIN de acceso.",
            "boolean",
            "false",
            None,
        ),
        (
            "max_canciones_exportar_pdf",
            "Himnario",
            "Máximo de canciones por exportación PDF / impresión",
            "Cantidad máxima de canciones que se pueden exportar a PDF o imprimir en un mismo lote.",
            "number",
            "10",
            None,
        ),
        (
            "busqueda_letras_web_habilitada",
            "Himnario",
            "Búsqueda de letras en la web (APIs)",
            "Habilita la consulta de letras y tiempos sincronizados (LRC) desde las fuentes API configuradas por el administrador.",
            "boolean",
            "true",
            None,
        ),
        (
            "respaldo_auto_habilitado",
            "Respaldos",
            "Respaldos automáticos rotativos",
            "Crea copias de seguridad livianas (SQLite + Biblias) automáticamente al iniciar según la frecuencia configurada.",
            "boolean",
            "true",
            None,
        ),
        (
            "respaldo_auto_intervalo",
            "Respaldos",
            "Frecuencia de respaldo automático",
            "Cada cuánto tiempo se genera un nuevo respaldo automático (diario, semanal o mensual).",
            "select",
            "semanal",
            Some(r#"["diario","semanal","mensual"]"#),
        ),
        (
            "respaldo_auto_retencion",
            "Respaldos",
            "Máximo de respaldos automáticos a conservar",
            "Cantidad de copias rotativas que se mantienen en disco; las más antiguas se eliminan automáticamente.",
            "number",
            "5",
            None,
        ),
    ];

    for (key, category, name, description, value_type, default_val, options) in defaults {
        conn.execute(
            r#"
            INSERT OR IGNORE INTO parametros_sistema (
                clave, categoria, nombre, descripcion, tipo_valor, valor, valor_por_defecto, opciones_json, actualizado_en
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, ?7, ?8)
            "#,
            params![key, category, name, description, value_type, default_val, options, now],
        )?;
    }

    let _ = conn.execute(
        "DELETE FROM parametros_sistema WHERE clave IN ('interfaz_efecto_glass', 'barra_menu_con_fondo', 'estilo_barra_inferior_defecto')",
        [],
    );

    Ok(())
}

pub fn seed_bundled_rv1909(conn: &Connection) -> AppResult<()> {
    let existing_verses: i64 = conn.query_row(
        "SELECT COUNT(1) FROM biblia_versiculos WHERE biblia_codigo = 'RV1909'",
        [],
        |row| row.get(0),
    )?;
    // If RV1909 is already fully indexed (or matches a small bundled test fixture), skip.
    // If the bundled JSON was upgraded to the full Bible (>1MB) while DB still has the old sample (<30k verses), re-index automatically.
    let bundled_is_full = BUNDLED_RV1909_JSON.len() > 1_000_000;
    if existing_verses > 0 && (!bundled_is_full || existing_verses >= 30_000) {
        return Ok(());
    }
    index_bible_from_json(conn, BUNDLED_RV1909_JSON, Some("RV1909"), None)?;
    Ok(())
}

/// Parses and indexes a Bible JSON string into SQLite (`biblias`, `biblia_libros`,
/// `biblia_versiculos`, and `biblia_versiculos_fts`) using `BibleAdapterRegistry`.
pub fn index_bible_from_json(
    conn: &Connection,
    raw_json: &str,
    fallback_code: Option<&str>,
    local_json_path: Option<&Path>,
) -> AppResult<String> {
    index_bible_from_json_with_overrides(conn, raw_json, fallback_code, None, None, local_json_path)
}

pub fn index_bible_from_json_with_overrides(
    conn: &Connection,
    raw_json: &str,
    fallback_code: Option<&str>,
    override_code: Option<&str>,
    override_name: Option<&str>,
    local_json_path: Option<&Path>,
) -> AppResult<String> {
    let registry = BibleAdapterRegistry::new();
    let mut parsed = registry.parse_json(raw_json, fallback_code)?;
    if let Some(custom_code) = override_code.map(str::trim).filter(|s| !s.is_empty()) {
        parsed.code = custom_code.to_uppercase();
    }
    if let Some(custom_name) = override_name.map(str::trim).filter(|s| !s.is_empty()) {
        parsed.name = custom_name.to_string();
    }
    let now = Utc::now().to_rfc3339();
    let path_str = local_json_path.map(|p| p.to_string_lossy().to_string());

    // Wrap the entire bulk delete + insert + FTS5 index inside a SAVEPOINT so indexing 31k+ verses takes < 1s
    conn.execute_batch("SAVEPOINT bible_index_tx;")?;
    let tx_res: AppResult<()> = (|| {
        // Ensure the Bible's language exists in the unified `idiomas` catalog table
        if !parsed.language_name.trim().is_empty() {
            conn.execute(
                "INSERT OR IGNORE INTO idiomas (uuid, nombre, activo, actualizado_en) VALUES (?1, ?2, 1, ?3)",
                params![Uuid::new_v4().to_string(), parsed.language_name.trim(), &now],
            )?;
        }

        conn.execute(
            "DELETE FROM biblia_versiculos_fts WHERE biblia_codigo = ?1",
            params![&parsed.code],
        )?;
        conn.execute(
            "DELETE FROM biblia_versiculos WHERE biblia_codigo = ?1",
            params![&parsed.code],
        )?;
        conn.execute(
            "DELETE FROM biblia_libros WHERE biblia_codigo = ?1",
            params![&parsed.code],
        )?;

        conn.execute(
            r#"
            INSERT INTO biblias (
                codigo, nombre, idioma_nombre, ruta_json_local, formato,
                tiene_titulos, es_dominio_publico, atribucion, aviso_copyright, activa, actualizado_en
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, ?10)
            ON CONFLICT(codigo) DO UPDATE SET
                nombre = excluded.nombre,
                idioma_nombre = excluded.idioma_nombre,
                ruta_json_local = excluded.ruta_json_local,
                formato = excluded.formato,
                tiene_titulos = excluded.tiene_titulos,
                es_dominio_publico = excluded.es_dominio_publico,
                atribucion = excluded.atribucion,
                aviso_copyright = excluded.aviso_copyright,
                activa = 1,
                actualizado_en = excluded.actualizado_en
            "#,
            params![
                parsed.code,
                parsed.name,
                parsed.language_name,
                path_str,
                parsed.format,
                parsed.has_titles as i64,
                parsed.is_public_domain as i64,
                parsed.attribution,
                parsed.copyright_notice,
                now
            ],
        )?;

        for book in &parsed.books {
            conn.execute(
                "INSERT INTO biblia_libros (biblia_codigo, libro_indice, nombre, testamento, total_capitulos) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![&parsed.code, book.book_index, &book.name, &book.testament, book.total_chapters],
            )?;
        }

        let mut insert_verse = conn.prepare(
            "INSERT INTO biblia_versiculos (biblia_codigo, libro_indice, libro_nombre, capitulo, versiculo, titulo_seccion, texto) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )?;
        let mut insert_fts = conn.prepare(
            "INSERT INTO biblia_versiculos_fts (biblia_codigo, libro_indice, libro_nombre, capitulo, versiculo, titulo_seccion, texto) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )?;

        for verse in &parsed.verses {
            insert_verse.execute(params![
                &parsed.code,
                verse.book_index,
                &verse.book_name,
                verse.chapter,
                verse.verse,
                &verse.section_title,
                &verse.text
            ])?;
            let norm_title = verse
                .section_title
                .as_deref()
                .map(text_normalizer::normalize_for_search)
                .unwrap_or_default();
            let norm_text = text_normalizer::normalize_for_search(&verse.text);
            insert_fts.execute(params![
                &parsed.code,
                verse.book_index,
                &verse.book_name,
                verse.chapter,
                verse.verse,
                norm_title,
                norm_text
            ])?;
        }
        Ok(())
    })();

    match tx_res {
        Ok(()) => {
            conn.execute_batch("RELEASE SAVEPOINT bible_index_tx;")?;
            Ok(parsed.code)
        }
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK TO SAVEPOINT bible_index_tx; RELEASE SAVEPOINT bible_index_tx;");
            Err(err)
        }
    }
}

/// Ensures `fuentes_api_letras` exists and seeds default LRCLIB source idempotently.
pub fn ensure_lyrics_api_sources_table_and_seed(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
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

    let existing_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM fuentes_api_letras", [], |row| row.get(0))?;
    if existing_count == 0 {
        let now = Utc::now().to_rfc3339();
        conn.execute(
            r#"
            INSERT OR IGNORE INTO fuentes_api_letras (
                uuid, nombre, tipo_proveedor, url_base, ruta_busqueda,
                clave_api, cabecera_auth, prefijo_auth, timeout_segundos,
                soporta_tiempos, prioridad, activo, es_predeterminada, notas,
                creado_en, actualizado_en
            ) VALUES (
                ?1, 'LRCLIB', 'lrclib', 'https://lrclib.net', '/api/search',
                NULL, NULL, NULL, 10,
                1, 1, 1, 1,
                'API pública open-source de letras con soporte de tiempos sincronizados (LRC).',
                ?2, ?2
            )
            "#,
            params![Uuid::new_v4().to_string(), now],
        )?;
    }

    Ok(())
}
