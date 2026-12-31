use crate::error::{AppError, AppResult};
use crate::models::User;
use crate::services::alert_service::ensure_alerts_table_and_seed;
use crate::services::setlist_service::ensure_setlist_mixed_items_schema;
use crate::services::songs::fts::rebuild_song_fts;
use crate::services::source_service::{
    compute_field_projections, ensure_song_sources_tables_and_seed, list_fields_for_source,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use uuid::Uuid;

pub const CONTENT_PACKAGE_FORMAT: &str = "himnario-content-package";
pub const CONTENT_PACKAGE_VERSION: u32 = 1;
pub const MAX_CONTENT_PACKAGE_BYTES: u64 = 50 * 1024 * 1024; // 50 MB

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentPackageExportOptions {
    #[serde(default = "default_true")]
    pub include_alerts: bool,
    #[serde(default = "default_true")]
    pub include_setlists: bool,
}

fn default_true() -> bool {
    true
}

impl Default for ContentPackageExportOptions {
    fn default() -> Self {
        Self {
            include_alerts: true,
            include_setlists: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentPackageMeta {
    pub format: String,
    pub version: u32,
    pub exported_at: String,
    pub church_name: Option<String>,
    pub include_alerts: bool,
    pub include_setlists: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedSongType {
    pub uuid: String,
    pub name: String,
    pub color: String,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedMusicGenre {
    pub uuid: String,
    pub name: String,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedLanguage {
    pub uuid: String,
    pub name: String,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedAuthor {
    pub uuid: String,
    pub name: String,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedTag {
    pub uuid: String,
    pub name: String,
    pub color: String,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedSourceField {
    pub uuid: String,
    pub name: String,
    #[serde(default)]
    pub abbreviation: Option<String>,
    pub data_type: String,
    pub sort_order: i64,
    pub searchable: bool,
    pub show_in_list: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedSource {
    pub uuid: String,
    pub name: String,
    pub kind: String,
    pub base_url: Option<String>,
    pub active: bool,
    #[serde(default)]
    pub fields: Vec<ExportedSourceField>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedSongSlide {
    pub uuid: String,
    pub sort_order: i64,
    pub section: String,
    pub text: String,
    pub chord_text: Option<String>,
    pub has_chords: bool,
    pub duration_seconds: Option<f64>,
    pub mix_title: Option<String>,
    pub tone: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedSongSourceLink {
    pub uuid: String,
    pub source_uuid: String,
    pub is_primary: bool,
    pub values_json: String,
    pub search_text: String,
    pub visible_subtitle: String,
    pub cover_subtitle: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedSong {
    pub uuid: String,
    pub code: Option<String>,
    pub title: String,
    pub alt_title: Option<String>,
    pub song_type_uuid: Option<String>,
    pub music_genre_uuid: Option<String>,
    pub language_uuid: Option<String>,
    pub tone_name: Option<String>,
    pub year: Option<i64>,
    pub album: Option<String>,
    pub version_label: Option<String>,
    pub version_group_uuid: Option<String>,
    pub number: Option<String>,
    pub page: Option<String>,
    pub notes: Option<String>,
    pub is_mix: bool,
    pub is_note: bool,
    pub is_draft: bool,
    pub visible: bool,
    pub editable: bool,
    pub public_domain: bool,
    pub copyright: Option<String>,
    pub ccli_song: Option<String>,
    pub video_url: Option<String>,
    #[serde(default)]
    pub slides: Vec<ExportedSongSlide>,
    #[serde(default)]
    pub author_uuids: Vec<String>,
    #[serde(default)]
    pub tag_uuids: Vec<String>,
    #[serde(default)]
    pub source_links: Vec<ExportedSongSourceLink>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedAlert {
    pub uuid: String,
    pub title: String,
    pub text: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedSetlistItem {
    pub uuid: String,
    pub sort_order: i64,
    pub item_type: String,
    pub song_uuid: Option<String>,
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

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedSetlist {
    pub uuid: String,
    pub name: String,
    pub service_date: Option<String>,
    #[serde(default)]
    pub items: Vec<ExportedSetlistItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentPackage {
    #[serde(rename = "_meta")]
    pub meta: ContentPackageMeta,
    #[serde(default)]
    pub song_types: Vec<ExportedSongType>,
    #[serde(default)]
    pub music_genres: Vec<ExportedMusicGenre>,
    #[serde(default)]
    pub languages: Vec<ExportedLanguage>,
    #[serde(default)]
    pub authors: Vec<ExportedAuthor>,
    #[serde(default)]
    pub tags: Vec<ExportedTag>,
    #[serde(default)]
    pub sources: Vec<ExportedSource>,
    #[serde(default)]
    pub songs: Vec<ExportedSong>,
    #[serde(default)]
    pub alerts: Vec<ExportedAlert>,
    #[serde(default)]
    pub setlists: Vec<ExportedSetlist>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentPackageExportResult {
    pub bytes: u64,
    pub songs: usize,
    pub authors: usize,
    pub tags: usize,
    pub song_types: usize,
    pub music_genres: usize,
    pub languages: usize,
    pub sources: usize,
    pub alerts: usize,
    pub setlists: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentPackageImportResult {
    pub songs_imported: usize,
    pub songs_skipped: usize,
    pub authors_imported: usize,
    pub tags_imported: usize,
    pub song_types_imported: usize,
    pub music_genres_imported: usize,
    pub languages_imported: usize,
    pub sources_imported: usize,
    pub alerts_imported: usize,
    pub alerts_skipped: usize,
    pub setlists_imported: usize,
    pub setlists_skipped: usize,
}

pub fn export_content_package(
    conn: &Connection,
    output_path: &Path,
    options: &ContentPackageExportOptions,
) -> AppResult<ContentPackageExportResult> {
    ensure_alerts_table_and_seed(conn)?;
    ensure_song_sources_tables_and_seed(conn)?;
    ensure_setlist_mixed_items_schema(conn)?;

    let church_name: Option<String> = conn
        .query_row("SELECT nombre FROM configuracion_iglesia LIMIT 1", [], |r| {
            r.get(0)
        })
        .optional()?;

    // 1. Catalogs (only vigencia = 1)
    let mut stmt = conn.prepare(
        "SELECT uuid, nombre, color, activo FROM tipos_cancion WHERE vigencia = 1 ORDER BY nombre ASC",
    )?;
    let song_types: Vec<ExportedSongType> = stmt
        .query_map([], |r| {
            Ok(ExportedSongType {
                uuid: r.get(0)?,
                name: r.get(1)?,
                color: r.get(2)?,
                active: r.get::<_, i64>(3)? != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT uuid, nombre, activo FROM generos_musicales WHERE vigencia = 1 ORDER BY nombre ASC",
    )?;
    let music_genres: Vec<ExportedMusicGenre> = stmt
        .query_map([], |r| {
            Ok(ExportedMusicGenre {
                uuid: r.get(0)?,
                name: r.get(1)?,
                active: r.get::<_, i64>(2)? != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT uuid, nombre, activo FROM idiomas WHERE vigencia = 1 ORDER BY nombre ASC",
    )?;
    let languages: Vec<ExportedLanguage> = stmt
        .query_map([], |r| {
            Ok(ExportedLanguage {
                uuid: r.get(0)?,
                name: r.get(1)?,
                active: r.get::<_, i64>(2)? != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT uuid, nombre, activo FROM autores WHERE vigencia = 1 ORDER BY nombre ASC",
    )?;
    let authors: Vec<ExportedAuthor> = stmt
        .query_map([], |r| {
            Ok(ExportedAuthor {
                uuid: r.get(0)?,
                name: r.get(1)?,
                active: r.get::<_, i64>(2)? != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT uuid, nombre, color, activo FROM etiquetas WHERE vigencia = 1 ORDER BY nombre ASC",
    )?;
    let tags: Vec<ExportedTag> = stmt
        .query_map([], |r| {
            Ok(ExportedTag {
                uuid: r.get(0)?,
                name: r.get(1)?,
                color: r.get(2)?,
                active: r.get::<_, i64>(3)? != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    // 2. Sources & Fields (only eliminado = 0)
    let mut stmt = conn.prepare(
        "SELECT uuid, nombre, tipo, url_base, activo FROM fuentes_cancion WHERE eliminado = 0 ORDER BY nombre ASC",
    )?;
    let mut sources: Vec<ExportedSource> = stmt
        .query_map([], |r| {
            Ok(ExportedSource {
                uuid: r.get(0)?,
                name: r.get(1)?,
                kind: r.get(2)?,
                base_url: r.get(3)?,
                active: r.get::<_, i64>(4)? != 0,
                fields: Vec::new(),
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut field_stmt = conn.prepare(
        "SELECT uuid, nombre, abreviatura, tipo_dato, orden, es_buscable, mostrar_en_listado FROM fuente_campos WHERE fuente_uuid = ?1 ORDER BY orden ASC",
    )?;
    for src in &mut sources {
        src.fields = field_stmt
            .query_map(params![&src.uuid], |r| {
                Ok(ExportedSourceField {
                    uuid: r.get(0)?,
                    name: r.get(1)?,
                    abbreviation: r.get(2)?,
                    data_type: r.get(3)?,
                    sort_order: r.get(4)?,
                    searchable: r.get::<_, i64>(5)? != 0,
                    show_in_list: r.get::<_, i64>(6)? != 0,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
    }

    // 3. Songs (only vigencia = 1, no local media files, no user UUIDs)
    let mut stmt = conn.prepare(
        r#"
        SELECT
            c.uuid, c.codigo, c.titulo, c.titulo_alternativo,
            c.tipo_cancion_uuid, c.genero_musical_uuid, c.idioma_uuid,
            t.nombre AS tono_nombre,
            c.anio, c.album, c.etiqueta_version, c.grupo_version_uuid,
            c.numero, c.pagina, c.observaciones,
            c.es_mix, c.es_nota, c.borrador, c.visible, c.editable,
            c.dominio_publico, c.copyright, c.ccli_cancion, c.video_url
        FROM canciones c
        LEFT JOIN tonos t ON t.id = c.tono_id
        WHERE c.vigencia = 1
        ORDER BY c.titulo ASC
        "#,
    )?;
    let mut songs: Vec<ExportedSong> = stmt
        .query_map([], |r| {
            Ok(ExportedSong {
                uuid: r.get(0)?,
                code: r.get(1)?,
                title: r.get(2)?,
                alt_title: r.get(3)?,
                song_type_uuid: r.get(4)?,
                music_genre_uuid: r.get(5)?,
                language_uuid: r.get(6)?,
                tone_name: r.get(7)?,
                year: r.get(8)?,
                album: r.get(9)?,
                version_label: r.get(10)?,
                version_group_uuid: r.get(11)?,
                number: r.get(12)?,
                page: r.get(13)?,
                notes: r.get(14)?,
                is_mix: r.get::<_, i64>(15)? != 0,
                is_note: r.get::<_, i64>(16)? != 0,
                is_draft: r.get::<_, i64>(17)? != 0,
                visible: r.get::<_, i64>(18)? != 0,
                editable: r.get::<_, i64>(19)? != 0,
                public_domain: r.get::<_, i64>(20)? != 0,
                copyright: r.get(21)?,
                ccli_song: r.get(22)?,
                video_url: r.get(23)?,
                slides: Vec::new(),
                author_uuids: Vec::new(),
                tag_uuids: Vec::new(),
                source_links: Vec::new(),
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut slide_stmt = conn.prepare(
        "SELECT uuid, orden, seccion, texto, texto_acordes, tiene_acordes, duracion, mix_titulo, tono FROM cancion_diapositivas WHERE cancion_uuid = ?1 ORDER BY orden ASC",
    )?;
    let mut song_author_stmt =
        conn.prepare("SELECT autor_uuid FROM cancion_autores WHERE cancion_uuid = ?1")?;
    let mut song_tag_stmt =
        conn.prepare("SELECT etiqueta_uuid FROM cancion_etiquetas WHERE cancion_uuid = ?1")?;
    let mut song_source_stmt = conn.prepare(
        r#"
        SELECT cf.uuid, cf.fuente_uuid, cf.es_principal, cf.valores_json,
               cf.texto_busqueda, cf.subtitulo_visible, cf.subtitulo_portada
        FROM cancion_fuentes cf
        INNER JOIN fuentes_cancion f ON f.uuid = cf.fuente_uuid
        WHERE cf.cancion_uuid = ?1 AND f.eliminado = 0
        "#,
    )?;

    for song in &mut songs {
        song.slides = slide_stmt
            .query_map(params![&song.uuid], |r| {
                Ok(ExportedSongSlide {
                    uuid: r.get(0)?,
                    sort_order: r.get(1)?,
                    section: r.get(2)?,
                    text: r.get(3)?,
                    chord_text: r.get(4)?,
                    has_chords: r.get::<_, i64>(5)? != 0,
                    duration_seconds: r.get(6)?,
                    mix_title: r.get(7)?,
                    tone: r.get(8)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        song.author_uuids = song_author_stmt
            .query_map(params![&song.uuid], |r| r.get(0))?
            .collect::<Result<Vec<_>, _>>()?;

        song.tag_uuids = song_tag_stmt
            .query_map(params![&song.uuid], |r| r.get(0))?
            .collect::<Result<Vec<_>, _>>()?;

        song.source_links = song_source_stmt
            .query_map(params![&song.uuid], |r| {
                Ok(ExportedSongSourceLink {
                    uuid: r.get(0)?,
                    source_uuid: r.get(1)?,
                    is_primary: r.get::<_, i64>(2)? != 0,
                    values_json: r.get(3)?,
                    search_text: r.get(4)?,
                    visible_subtitle: r.get(5)?,
                    cover_subtitle: r.get(6)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
    }

    // 4. Alerts (optional)
    let alerts: Vec<ExportedAlert> = if options.include_alerts {
        let mut stmt = conn.prepare(
            "SELECT uuid, titulo, texto, es_predeterminada FROM alertas ORDER BY actualizado_en DESC",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(ExportedAlert {
                    uuid: r.get(0)?,
                    title: r.get(1)?,
                    text: r.get(2)?,
                    is_default: r.get::<_, i64>(3)? != 0,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    } else {
        Vec::new()
    };

    // 5. Setlists (optional; references songs/alerts/bible snapshots without Bible DB)
    let setlists: Vec<ExportedSetlist> = if options.include_setlists {
        let mut stmt = conn.prepare(
            "SELECT uuid, nombre, fecha_culto FROM listas_culto ORDER BY actualizado_en DESC",
        )?;
        let mut list: Vec<ExportedSetlist> = stmt
            .query_map([], |r| {
                Ok(ExportedSetlist {
                    uuid: r.get(0)?,
                    name: r.get(1)?,
                    service_date: r.get(2)?,
                    items: Vec::new(),
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let mut item_stmt = conn.prepare(
            r#"
            SELECT uuid, orden, tipo_item, cancion_uuid, semitonos_transposicion,
                   biblia_codigo, biblia_libro_indice, biblia_libro_nombre,
                   biblia_capitulo, biblia_versiculo_inicio, biblia_versiculo_fin,
                   alerta_uuid, titulo_snapshot, cuerpo_snapshot, notas
            FROM lista_culto_items
            WHERE lista_culto_uuid = ?1
            ORDER BY orden ASC
            "#,
        )?;
        for setlist in &mut list {
            setlist.items = item_stmt
                .query_map(params![&setlist.uuid], |r| {
                    Ok(ExportedSetlistItem {
                        uuid: r.get(0)?,
                        sort_order: r.get(1)?,
                        item_type: r.get(2)?,
                        song_uuid: r.get(3)?,
                        transpose_semitones: r.get(4)?,
                        bible_code: r.get(5)?,
                        bible_book_index: r.get(6)?,
                        bible_book_name: r.get(7)?,
                        bible_chapter: r.get(8)?,
                        bible_verse_start: r.get(9)?,
                        bible_verse_end: r.get(10)?,
                        alert_uuid: r.get(11)?,
                        title_snapshot: r.get(12)?,
                        body_snapshot: r.get(13)?,
                        notes: r.get(14)?,
                    })
                })?
                .collect::<Result<Vec<_>, _>>()?;
        }
        list
    } else {
        Vec::new()
    };

    let result = ContentPackageExportResult {
        bytes: 0,
        songs: songs.len(),
        authors: authors.len(),
        tags: tags.len(),
        song_types: song_types.len(),
        music_genres: music_genres.len(),
        languages: languages.len(),
        sources: sources.len(),
        alerts: alerts.len(),
        setlists: setlists.len(),
    };

    let package = ContentPackage {
        meta: ContentPackageMeta {
            format: CONTENT_PACKAGE_FORMAT.to_string(),
            version: CONTENT_PACKAGE_VERSION,
            exported_at: Utc::now().to_rfc3339(),
            church_name,
            include_alerts: options.include_alerts,
            include_setlists: options.include_setlists,
        },
        song_types,
        music_genres,
        languages,
        authors,
        tags,
        sources,
        songs,
        alerts,
        setlists,
    };

    if let Some(parent) = output_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let json = serde_json::to_string_pretty(&package)
        .map_err(|e| AppError::Validation(format!("No se pudo serializar el paquete JSON: {e}")))?;
    std::fs::write(output_path, json.as_bytes())?;

    let mut final_result = result;
    final_result.bytes = json.len() as u64;
    Ok(final_result)
}

fn find_catalog_by_uuid_or_name(
    conn: &Connection,
    table: &str,
    uuid: &str,
    name: &str,
) -> AppResult<Option<String>> {
    let by_uuid: Option<String> = conn
        .query_row(
            &format!("SELECT uuid FROM {table} WHERE uuid = ?1 LIMIT 1"),
            params![uuid],
            |r| r.get(0),
        )
        .optional()?;
    if by_uuid.is_some() {
        return Ok(by_uuid);
    }
    let by_name: Option<String> = conn
        .query_row(
            &format!("SELECT uuid FROM {table} WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?1)) LIMIT 1"),
            params![name],
            |r| r.get(0),
        )
        .optional()?;
    Ok(by_name)
}

pub fn import_content_package(
    conn: &Connection,
    input_path: &Path,
    actor: &User,
) -> AppResult<ContentPackageImportResult> {
    let meta = std::fs::metadata(input_path)?;
    if meta.len() > MAX_CONTENT_PACKAGE_BYTES {
        return Err(AppError::Validation(
            "El archivo de paquete de contenido supera el límite de 50 MB.".into(),
        ));
    }

    let raw = std::fs::read_to_string(input_path)?;
    let package: ContentPackage = serde_json::from_str(&raw).map_err(|e| {
        AppError::Validation(format!(
            "El archivo JSON no tiene un formato de paquete de contenido válido: {e}"
        ))
    })?;

    if package.meta.format != CONTENT_PACKAGE_FORMAT {
        return Err(AppError::Validation(
            "El archivo JSON no corresponde a un Paquete de Contenido de Himnario.".into(),
        ));
    }
    if package.meta.version == 0 || package.meta.version > CONTENT_PACKAGE_VERSION {
        return Err(AppError::Validation(format!(
            "Versión de paquete de contenido no soportada: {}",
            package.meta.version
        )));
    }

    ensure_alerts_table_and_seed(conn)?;
    ensure_song_sources_tables_and_seed(conn)?;
    ensure_setlist_mixed_items_schema(conn)?;

    let now = Utc::now().to_rfc3339();
    let church_uuid: Option<String> = conn
        .query_row("SELECT uuid FROM configuracion_iglesia LIMIT 1", [], |r| {
            r.get(0)
        })
        .optional()?;

    let mut summary = ContentPackageImportResult {
        songs_imported: 0,
        songs_skipped: 0,
        authors_imported: 0,
        tags_imported: 0,
        song_types_imported: 0,
        music_genres_imported: 0,
        languages_imported: 0,
        sources_imported: 0,
        alerts_imported: 0,
        alerts_skipped: 0,
        setlists_imported: 0,
        setlists_skipped: 0,
    };

    conn.execute_batch("BEGIN IMMEDIATE;")?;
    let tx_result: AppResult<()> = (|| {
        let mut type_map: HashMap<String, String> = HashMap::new();
        for item in &package.song_types {
            let trimmed = item.name.trim();
            if trimmed.is_empty() {
                continue;
            }
            if let Some(existing) =
                find_catalog_by_uuid_or_name(conn, "tipos_cancion", &item.uuid, trimmed)?
            {
                conn.execute(
                    "UPDATE tipos_cancion SET vigencia = 1, eliminado_en = NULL, eliminado_por = NULL WHERE uuid = ?1",
                    params![&existing],
                )?;
                type_map.insert(item.uuid.clone(), existing);
            } else {
                let new_uuid = if item.uuid.trim().is_empty() {
                    Uuid::new_v4().to_string()
                } else {
                    item.uuid.clone()
                };
                conn.execute(
                    "INSERT INTO tipos_cancion (uuid, nombre, color, activo, vigencia, actualizado_en) VALUES (?1, ?2, ?3, ?4, 1, ?5)",
                    params![&new_uuid, trimmed, &item.color, i64::from(item.active), &now],
                )?;
                type_map.insert(item.uuid.clone(), new_uuid);
                summary.song_types_imported += 1;
            }
        }

        let mut genre_map: HashMap<String, String> = HashMap::new();
        for item in &package.music_genres {
            let trimmed = item.name.trim();
            if trimmed.is_empty() {
                continue;
            }
            if let Some(existing) =
                find_catalog_by_uuid_or_name(conn, "generos_musicales", &item.uuid, trimmed)?
            {
                conn.execute(
                    "UPDATE generos_musicales SET vigencia = 1, eliminado_en = NULL, eliminado_por = NULL WHERE uuid = ?1",
                    params![&existing],
                )?;
                genre_map.insert(item.uuid.clone(), existing);
            } else {
                let new_uuid = if item.uuid.trim().is_empty() {
                    Uuid::new_v4().to_string()
                } else {
                    item.uuid.clone()
                };
                conn.execute(
                    "INSERT INTO generos_musicales (uuid, nombre, activo, vigencia, actualizado_en) VALUES (?1, ?2, ?3, 1, ?4)",
                    params![&new_uuid, trimmed, i64::from(item.active), &now],
                )?;
                genre_map.insert(item.uuid.clone(), new_uuid);
                summary.music_genres_imported += 1;
            }
        }

        let mut lang_map: HashMap<String, String> = HashMap::new();
        for item in &package.languages {
            let trimmed = item.name.trim();
            if trimmed.is_empty() {
                continue;
            }
            if let Some(existing) =
                find_catalog_by_uuid_or_name(conn, "idiomas", &item.uuid, trimmed)?
            {
                conn.execute(
                    "UPDATE idiomas SET vigencia = 1, eliminado_en = NULL, eliminado_por = NULL WHERE uuid = ?1",
                    params![&existing],
                )?;
                lang_map.insert(item.uuid.clone(), existing);
            } else {
                let new_uuid = if item.uuid.trim().is_empty() {
                    Uuid::new_v4().to_string()
                } else {
                    item.uuid.clone()
                };
                conn.execute(
                    "INSERT INTO idiomas (uuid, nombre, activo, vigencia, actualizado_en) VALUES (?1, ?2, ?3, 1, ?4)",
                    params![&new_uuid, trimmed, i64::from(item.active), &now],
                )?;
                lang_map.insert(item.uuid.clone(), new_uuid);
                summary.languages_imported += 1;
            }
        }

        let mut author_map: HashMap<String, String> = HashMap::new();
        for item in &package.authors {
            let trimmed = item.name.trim();
            if trimmed.is_empty() {
                continue;
            }
            if let Some(existing) =
                find_catalog_by_uuid_or_name(conn, "autores", &item.uuid, trimmed)?
            {
                conn.execute(
                    "UPDATE autores SET vigencia = 1, eliminado_en = NULL, eliminado_por = NULL WHERE uuid = ?1",
                    params![&existing],
                )?;
                author_map.insert(item.uuid.clone(), existing);
            } else {
                let new_uuid = if item.uuid.trim().is_empty() {
                    Uuid::new_v4().to_string()
                } else {
                    item.uuid.clone()
                };
                conn.execute(
                    "INSERT INTO autores (uuid, nombre, activo, vigencia, actualizado_en) VALUES (?1, ?2, ?3, 1, ?4)",
                    params![&new_uuid, trimmed, i64::from(item.active), &now],
                )?;
                author_map.insert(item.uuid.clone(), new_uuid);
                summary.authors_imported += 1;
            }
        }

        let mut tag_map: HashMap<String, String> = HashMap::new();
        for item in &package.tags {
            let trimmed = item.name.trim();
            if trimmed.is_empty() {
                continue;
            }
            if let Some(existing) =
                find_catalog_by_uuid_or_name(conn, "etiquetas", &item.uuid, trimmed)?
            {
                conn.execute(
                    "UPDATE etiquetas SET vigencia = 1, eliminado_en = NULL, eliminado_por = NULL WHERE uuid = ?1",
                    params![&existing],
                )?;
                tag_map.insert(item.uuid.clone(), existing);
            } else {
                let new_uuid = if item.uuid.trim().is_empty() {
                    Uuid::new_v4().to_string()
                } else {
                    item.uuid.clone()
                };
                conn.execute(
                    "INSERT INTO etiquetas (uuid, nombre, color, activo, vigencia, actualizado_en) VALUES (?1, ?2, ?3, ?4, 1, ?5)",
                    params![&new_uuid, trimmed, &item.color, i64::from(item.active), &now],
                )?;
                tag_map.insert(item.uuid.clone(), new_uuid);
                summary.tags_imported += 1;
            }
        }

        // Sources + field UUID remapping (accent- and case-insensitive name matching)
        let normalize_name = |raw: &str| -> String {
            raw.split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
                .to_lowercase()
                .chars()
                .map(|c| match c {
                    'á' | 'à' | 'â' | 'ä' | 'ã' => 'a',
                    'é' | 'è' | 'ê' | 'ë' => 'e',
                    'í' | 'ì' | 'î' | 'ï' => 'i',
                    'ó' | 'ò' | 'ô' | 'ö' | 'õ' => 'o',
                    'ú' | 'ù' | 'û' | 'ü' => 'u',
                    'ñ' => 'n',
                    other => other,
                })
                .collect()
        };

        let mut existing_source_by_uuid: HashSet<String> = HashSet::new();
        let mut existing_source_by_norm: HashMap<String, String> = HashMap::new();
        {
            let mut src_stmt = conn.prepare(
                "SELECT uuid, nombre FROM fuentes_cancion ORDER BY eliminado ASC, actualizado_en DESC",
            )?;
            let rows = src_stmt
                .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
                .collect::<Result<Vec<_>, _>>()?;
            for (u, n) in rows {
                existing_source_by_uuid.insert(u.clone());
                existing_source_by_norm.entry(normalize_name(&n)).or_insert(u);
            }
        }

        let mut source_map: HashMap<String, String> = HashMap::new();
        let mut field_map: HashMap<String, String> = HashMap::new();
        for src in &package.sources {
            let trimmed = src.name.trim();
            if trimmed.is_empty() {
                continue;
            }
            let norm_name = normalize_name(trimmed);
            let existing: Option<String> = if existing_source_by_uuid.contains(&src.uuid) {
                Some(src.uuid.clone())
            } else {
                existing_source_by_norm.get(&norm_name).cloned()
            };

            let target_source_uuid = if let Some(existing_uuid) = existing {
                conn.execute(
                    "UPDATE fuentes_cancion SET eliminado = 0 WHERE uuid = ?1",
                    params![&existing_uuid],
                )?;
                existing_uuid
            } else {
                let kind = if src.kind == "virtual" { "virtual" } else { "fisica" };
                let new_uuid = if src.uuid.trim().is_empty() {
                    Uuid::new_v4().to_string()
                } else {
                    src.uuid.clone()
                };
                conn.execute(
                    "INSERT INTO fuentes_cancion (uuid, nombre, tipo, url_base, activo, eliminado, actualizado_en) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)",
                    params![&new_uuid, trimmed, kind, &src.base_url, i64::from(src.active), &now],
                )?;
                existing_source_by_uuid.insert(new_uuid.clone());
                existing_source_by_norm.insert(norm_name, new_uuid.clone());
                summary.sources_imported += 1;
                new_uuid
            };

            source_map.insert(src.uuid.clone(), target_source_uuid.clone());

            let existing_fields_for_source = list_fields_for_source(conn, &target_source_uuid)?;
            let mut existing_field_by_uuid: HashSet<String> = HashSet::new();
            let mut existing_field_by_norm: HashMap<String, String> = HashMap::new();
            for ef in &existing_fields_for_source {
                existing_field_by_uuid.insert(ef.uuid.clone());
                existing_field_by_norm
                    .entry(normalize_name(&ef.name))
                    .or_insert_with(|| ef.uuid.clone());
            }

            for field in &src.fields {
                let field_name = field.name.trim();
                if field_name.is_empty() {
                    continue;
                }
                let norm_field = normalize_name(field_name);
                let existing_field: Option<String> = if existing_field_by_uuid.contains(&field.uuid) {
                    Some(field.uuid.clone())
                } else {
                    existing_field_by_norm.get(&norm_field).cloned()
                };
                if let Some(ef) = existing_field {
                    field_map.insert(field.uuid.clone(), ef);
                } else {
                    let dtype = match field.data_type.as_str() {
                        "number" | "url" => field.data_type.as_str(),
                        _ => "text",
                    };
                    let uuid_taken: i64 = conn.query_row(
                        "SELECT COUNT(1) FROM fuente_campos WHERE uuid = ?1",
                        params![&field.uuid],
                        |r| r.get(0),
                    )?;
                    let new_field_uuid = if uuid_taken > 0 || field.uuid.trim().is_empty() {
                        Uuid::new_v4().to_string()
                    } else {
                        field.uuid.clone()
                    };
                    let clean_abbrev = field
                        .abbreviation
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty());
                    conn.execute(
                        "INSERT INTO fuente_campos (uuid, fuente_uuid, nombre, abreviatura, tipo_dato, orden, es_buscable, mostrar_en_listado) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                        params![
                            &new_field_uuid,
                            &target_source_uuid,
                            field_name,
                            clean_abbrev,
                            dtype,
                            field.sort_order,
                            i64::from(field.searchable),
                            i64::from(field.show_in_list)
                        ],
                    )?;
                    existing_field_by_uuid.insert(new_field_uuid.clone());
                    existing_field_by_norm.insert(norm_field, new_field_uuid.clone());
                    field_map.insert(field.uuid.clone(), new_field_uuid);
                }
            }
        }

        // Cache fields per mapped source UUID to recompute fresh subtitles/abbreviations on import
        let mut fields_by_source_cache: HashMap<String, Vec<crate::models::SongSourceField>> =
            HashMap::new();

        // Preload tones by lowercase name
        let mut tone_stmt = conn.prepare("SELECT id, nombre FROM tonos")?;
        let tone_by_name: HashMap<String, i64> = tone_stmt
            .query_map([], |r| Ok((r.get::<_, String>(1)?.trim().to_lowercase(), r.get::<_, i64>(0)?)))?
            .collect::<Result<HashMap<_, _>, _>>()?;

        // Songs (skip if UUID already exists)
        let mut imported_song_uuids: Vec<String> = Vec::new();
        for song in &package.songs {
            let trimmed_title = song.title.trim();
            if trimmed_title.is_empty() {
                summary.songs_skipped += 1;
                continue;
            }
            let exists: i64 = conn.query_row(
                "SELECT COUNT(1) FROM canciones WHERE uuid = ?1",
                params![&song.uuid],
                |r| r.get(0),
            )?;
            if exists > 0 {
                summary.songs_skipped += 1;
                continue;
            }

            let song_uuid = if song.uuid.trim().is_empty() {
                Uuid::new_v4().to_string()
            } else {
                song.uuid.clone()
            };

            let resolved_type = song
                .song_type_uuid
                .as_ref()
                .and_then(|u| type_map.get(u).cloned());
            let resolved_genre = song
                .music_genre_uuid
                .as_ref()
                .and_then(|u| genre_map.get(u).cloned());
            let resolved_lang = song
                .language_uuid
                .as_ref()
                .and_then(|u| lang_map.get(u).cloned());
            let resolved_tone = song
                .tone_name
                .as_ref()
                .and_then(|n| tone_by_name.get(&n.trim().to_lowercase()).copied());

            conn.execute(
                r#"
                INSERT INTO canciones (
                    uuid, iglesia_uuid, codigo, titulo, titulo_alternativo,
                    tipo_cancion_uuid, genero_musical_uuid, idioma_uuid, tono_id,
                    anio, album, etiqueta_version, grupo_version_uuid,
                    numero, pagina, observaciones,
                    es_mix, es_nota, borrador, visible, editable, eliminable, vigencia,
                    dominio_publico, copyright, ccli_cancion, video_url,
                    creado_por, fecha_creacion, modificado_por, fecha_modificacion,
                    vistas, version, actualizado_en, estado_sincronizacion
                ) VALUES (
                    ?1, ?2, ?3, ?4, ?5,
                    ?6, ?7, ?8, ?9,
                    ?10, ?11, ?12, ?13,
                    ?14, ?15, ?16,
                    ?17, ?18, ?19, ?20, ?21, 1, 1,
                    ?22, ?23, ?24, ?25,
                    ?26, ?27, ?26, ?27,
                    0, 1, ?27, 'pending'
                )
                "#,
                params![
                    &song_uuid,
                    &church_uuid,
                    &song.code,
                    trimmed_title,
                    &song.alt_title,
                    &resolved_type,
                    &resolved_genre,
                    &resolved_lang,
                    &resolved_tone,
                    &song.year,
                    &song.album,
                    &song.version_label,
                    &song.version_group_uuid,
                    &song.number,
                    &song.page,
                    &song.notes,
                    i64::from(song.is_mix),
                    i64::from(song.is_note),
                    i64::from(song.is_draft),
                    i64::from(song.visible),
                    i64::from(song.editable),
                    i64::from(song.public_domain),
                    &song.copyright,
                    &song.ccli_song,
                    &song.video_url,
                    &actor.uuid,
                    &now,
                ],
            )?;

            // Slides
            for (idx, slide) in song.slides.iter().enumerate() {
                let slide_uuid_taken: i64 = conn.query_row(
                    "SELECT COUNT(1) FROM cancion_diapositivas WHERE uuid = ?1",
                    params![&slide.uuid],
                    |r| r.get(0),
                )?;
                let slide_uuid = if slide_uuid_taken > 0 || slide.uuid.trim().is_empty() {
                    Uuid::new_v4().to_string()
                } else {
                    slide.uuid.clone()
                };
                conn.execute(
                    r#"
                    INSERT INTO cancion_diapositivas (
                        uuid, cancion_uuid, orden, seccion, texto, texto_acordes,
                        tiene_acordes, duracion, mix_titulo, tono
                    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
                    "#,
                    params![
                        &slide_uuid,
                        &song_uuid,
                        if slide.sort_order > 0 { slide.sort_order } else { (idx + 1) as i64 },
                        &slide.section,
                        &slide.text,
                        &slide.chord_text,
                        i64::from(slide.has_chords),
                        &slide.duration_seconds,
                        &slide.mix_title,
                        &slide.tone,
                    ],
                )?;
            }

            // Authors
            let mut seen_authors: HashSet<String> = HashSet::new();
            for au in &song.author_uuids {
                if let Some(mapped) = author_map.get(au) {
                    if seen_authors.insert(mapped.clone()) {
                        conn.execute(
                            "INSERT OR IGNORE INTO cancion_autores (cancion_uuid, autor_uuid) VALUES (?1, ?2)",
                            params![&song_uuid, mapped],
                        )?;
                    }
                }
            }

            // Tags
            let mut seen_tags: HashSet<String> = HashSet::new();
            for tu in &song.tag_uuids {
                if let Some(mapped) = tag_map.get(tu) {
                    if seen_tags.insert(mapped.clone()) {
                        conn.execute(
                            "INSERT OR IGNORE INTO cancion_etiquetas (cancion_uuid, etiqueta_uuid) VALUES (?1, ?2)",
                            params![&song_uuid, mapped],
                        )?;
                    }
                }
            }

            // Source links (with remapped field UUIDs inside values_json + freshly computed projections)
            for link in &song.source_links {
                let Some(mapped_source) = source_map.get(&link.source_uuid) else {
                    continue;
                };
                let remapped_values = remap_values_json(&link.values_json, &field_map);
                let fields = if let Some(cached) = fields_by_source_cache.get(mapped_source) {
                    cached
                } else {
                    let loaded = list_fields_for_source(conn, mapped_source)?;
                    fields_by_source_cache.insert(mapped_source.clone(), loaded);
                    fields_by_source_cache.get(mapped_source).unwrap()
                };
                let values_map: HashMap<String, String> =
                    serde_json::from_str(&remapped_values).unwrap_or_default();
                let (computed_search, computed_visible, computed_cover) =
                    compute_field_projections(fields, &values_map);
                let link_uuid = Uuid::new_v4().to_string();
                conn.execute(
                    r#"
                    INSERT INTO cancion_fuentes (
                        uuid, cancion_uuid, fuente_uuid, es_principal,
                        valores_json, texto_busqueda, subtitulo_visible, subtitulo_portada,
                        actualizado_en
                    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
                    "#,
                    params![
                        &link_uuid,
                        &song_uuid,
                        mapped_source,
                        i64::from(link.is_primary),
                        &remapped_values,
                        &computed_search,
                        &computed_visible,
                        &computed_cover,
                        &now,
                    ],
                )?;
            }

            imported_song_uuids.push(song_uuid);
            summary.songs_imported += 1;
        }

        // Rebuild FTS index for all newly imported songs
        for song_uuid in &imported_song_uuids {
            rebuild_song_fts(conn, song_uuid)?;
        }

        // Alerts (match by uuid or case-insensitive title)
        let mut alert_map: HashMap<String, String> = HashMap::new();
        for alert in &package.alerts {
            let trimmed_title = alert.title.trim();
            if trimmed_title.is_empty() {
                summary.alerts_skipped += 1;
                continue;
            }
            let existing: Option<String> = conn
                .query_row(
                    "SELECT uuid FROM alertas WHERE uuid = ?1 OR LOWER(TRIM(titulo)) = LOWER(TRIM(?2)) LIMIT 1",
                    params![&alert.uuid, trimmed_title],
                    |r| r.get(0),
                )
                .optional()?;
            if let Some(existing_uuid) = existing {
                alert_map.insert(alert.uuid.clone(), existing_uuid);
                summary.alerts_skipped += 1;
            } else {
                let new_uuid = if alert.uuid.trim().is_empty() {
                    Uuid::new_v4().to_string()
                } else {
                    alert.uuid.clone()
                };
                conn.execute(
                    "INSERT INTO alertas (uuid, titulo, texto, es_predeterminada, creado_por, actualizado_en) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![
                        &new_uuid,
                        trimmed_title,
                        &alert.text,
                        i64::from(alert.is_default),
                        &actor.uuid,
                        &now
                    ],
                )?;
                alert_map.insert(alert.uuid.clone(), new_uuid);
                summary.alerts_imported += 1;
            }
        }

        // Setlists (skip if UUID already exists)
        for setlist in &package.setlists {
            let trimmed_name = setlist.name.trim();
            if trimmed_name.is_empty() {
                summary.setlists_skipped += 1;
                continue;
            }
            let exists: i64 = conn.query_row(
                "SELECT COUNT(1) FROM listas_culto WHERE uuid = ?1",
                params![&setlist.uuid],
                |r| r.get(0),
            )?;
            if exists > 0 {
                summary.setlists_skipped += 1;
                continue;
            }
            let setlist_uuid = if setlist.uuid.trim().is_empty() {
                Uuid::new_v4().to_string()
            } else {
                setlist.uuid.clone()
            };
            conn.execute(
                "INSERT INTO listas_culto (uuid, nombre, fecha_culto, creado_por, actualizado_en, estado_sincronizacion) VALUES (?1, ?2, ?3, ?4, ?5, 'pending')",
                params![&setlist_uuid, trimmed_name, &setlist.service_date, &actor.uuid, &now],
            )?;

            let mut order_counter: i64 = 1;
            for item in &setlist.items {
                let item_type = match item.item_type.as_str() {
                    "biblia" | "alerta" => item.item_type.as_str(),
                    _ => "cancion",
                };
                if item_type == "cancion" {
                    let Some(ref su) = item.song_uuid else {
                        continue;
                    };
                    let song_exists: i64 = conn.query_row(
                        "SELECT COUNT(1) FROM canciones WHERE uuid = ?1",
                        params![su],
                        |r| r.get(0),
                    )?;
                    if song_exists == 0 {
                        continue;
                    }
                }
                let mapped_alert = item
                    .alert_uuid
                    .as_ref()
                    .map(|au| alert_map.get(au).cloned().unwrap_or_else(|| au.clone()));

                let item_uuid = Uuid::new_v4().to_string();
                conn.execute(
                    r#"
                    INSERT INTO lista_culto_items (
                        uuid, lista_culto_uuid, orden, tipo_item,
                        cancion_uuid, semitonos_transposicion,
                        biblia_codigo, biblia_libro_indice, biblia_libro_nombre,
                        biblia_capitulo, biblia_versiculo_inicio, biblia_versiculo_fin,
                        alerta_uuid, titulo_snapshot, cuerpo_snapshot, notas
                    ) VALUES (
                        ?1, ?2, ?3, ?4,
                        ?5, ?6,
                        ?7, ?8, ?9,
                        ?10, ?11, ?12,
                        ?13, ?14, ?15, ?16
                    )
                    "#,
                    params![
                        &item_uuid,
                        &setlist_uuid,
                        order_counter,
                        item_type,
                        &item.song_uuid,
                        item.transpose_semitones,
                        &item.bible_code,
                        &item.bible_book_index,
                        &item.bible_book_name,
                        &item.bible_chapter,
                        &item.bible_verse_start,
                        &item.bible_verse_end,
                        &mapped_alert,
                        &item.title_snapshot,
                        &item.body_snapshot,
                        &item.notes,
                    ],
                )?;
                order_counter += 1;
            }
            summary.setlists_imported += 1;
        }

        Ok(())
    })();

    match tx_result {
        Ok(()) => {
            conn.execute_batch("COMMIT;")?;
            Ok(summary)
        }
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            Err(err)
        }
    }
}

fn remap_values_json(raw: &str, field_map: &HashMap<String, String>) -> String {
    let Ok(serde_json::Value::Object(map)) = serde_json::from_str::<serde_json::Value>(raw) else {
        return raw.to_string();
    };
    let mut out = serde_json::Map::new();
    for (k, v) in map {
        let new_key = field_map.get(&k).cloned().unwrap_or(k);
        out.insert(new_key, v);
    }
    serde_json::Value::Object(out).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::models::{AlertInput, SongInput, SongSlideInput, UserRole};
    use crate::services::{alert_service, catalog, songs};

    fn make_test_admin(conn: &Connection) -> User {
        let now = Utc::now().to_rfc3339();
        let uuid = "test-admin-uuid".to_string();
        conn.execute(
            "INSERT OR IGNORE INTO usuarios (uuid, usuario, nombre_visible, rol, es_cuenta_iglesia, activo, actualizado_en) VALUES (?1, 'admin', 'Admin', 'Administrador', 0, 1, ?2)",
            params![&uuid, &now],
        )
        .unwrap();
        User {
            uuid,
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
            active: true,
            has_password: false,
            updated_at: now,
        }
    }

    #[test]
    fn roundtrip_export_and_merge_import_preserves_songs_authors_alerts_without_bibles() {
        let src_dir = tempfile::tempdir().unwrap();
        let src_conn = db::DatabaseManager::in_memory().open_and_migrate().unwrap();
        let src_admin = make_test_admin(&src_conn);

        let _author = catalog::save_author(&src_conn, &src_admin, None, "Marcos Witt", true).unwrap();
        let tag = catalog::save_tag(&src_conn, &src_admin, None, "Adoración", "#10b981", true).unwrap();
        let song = songs::upsert_song(
            &src_conn,
            &src_admin,
            SongInput {
                uuid: None,
                code: Some("C-10".into()),
                title: "Renuévame".into(),
                alt_title: None,
                song_type_uuid: None,
                music_genre_uuid: None,
                language_uuid: None,
                tone_id: Some(1),
                year: Some(1991),
                album: Some("Proyecto AA".into()),
                version_label: None,
                version_group_uuid: None,
                linked_version_song_uuid: None,
                number: Some("10".into()),
                page: None,
                notes: Some("Nota de prueba".into()),
                is_mix: false,
                is_note: false,
                is_draft: false,
                visible: true,
                editable: true,
                deletable: true,
                public_domain: false,
                copyright: None,
                ccli_song: None,
                video_url: None,
                author_names: vec!["Marcos Witt".into()],
                tag_uuids: vec![tag.uuid.clone()],
                sources: Some(Vec::new()),
                slides: vec![SongSlideInput {
                    uuid: None,
                    sort_order: 1,
                    section: "Coro".into(),
                    text: "Renuévame Señor Jesús".into(),
                    chord_text: Some("[D]Renuévame [G]Señor Jesús".into()),
                    duration_seconds: Some(12.0),
                    mix_title: None,
                    tone: None,
                }],
            },
        )
        .unwrap();

        alert_service::save_alert(
            &src_conn,
            &src_admin,
            AlertInput {
                uuid: None,
                title: "Aviso Especial".into(),
                text: "Reunión de oración el miércoles".into(),
            },
        )
        .unwrap();

        let export_file = src_dir.path().join("contenido.json");
        let exported = export_content_package(
            &src_conn,
            &export_file,
            &ContentPackageExportOptions {
                include_alerts: true,
                include_setlists: true,
            },
        )
        .unwrap();
        assert!(exported.bytes > 0);
        assert!(exported.songs >= 1);
        assert!(exported.authors >= 1);
        assert!(exported.alerts >= 1);

        // Import into a brand-new database
        let dst_conn = db::DatabaseManager::in_memory().open_and_migrate().unwrap();
        let dst_admin = make_test_admin(&dst_conn);

        let first_import = import_content_package(&dst_conn, &export_file, &dst_admin).unwrap();
        assert!(first_import.songs_imported >= 1);
        assert!(first_import.authors_imported >= 1);
        assert!(first_import.alerts_imported >= 1);

        // Verify imported song exists and is searchable via FTS
        let fetched = songs::get_song_by_uuid(&dst_conn, &dst_admin, &song.uuid).unwrap();
        assert_eq!(fetched.title, "Renuévame");
        assert_eq!(fetched.authors.len(), 1);
        assert_eq!(fetched.authors[0].name, "Marcos Witt");
        assert_eq!(fetched.slides.len(), 1);

        // Re-importing the exact same package must be idempotent (0 duplicates)
        let second_import = import_content_package(&dst_conn, &export_file, &dst_admin).unwrap();
        assert_eq!(second_import.songs_imported, 0);
        assert!(second_import.songs_skipped >= 1);
        assert_eq!(second_import.alerts_imported, 0);
    }
}
