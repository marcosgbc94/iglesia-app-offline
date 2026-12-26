use crate::error::{AppError, AppResult};
use crate::services::log_service;
use crate::state::AppState;
use chrono::Utc;
use reqwest::header::HeaderName;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::{Duration, Instant};
use tauri::State;
use uuid::Uuid;

const MAX_RESPONSE_BYTES: usize = 2 * 1024 * 1024; // 2 MB
const MAX_RESULTS_PER_SOURCE: usize = 30;
const FORBIDDEN_AUTH_HEADERS: &[&str] = &[
    "host",
    "content-length",
    "transfer-encoding",
    "connection",
    "user-agent",
    "cookie",
];

/// Internal DB row including the raw API key (never serialized directly to the frontend).
#[derive(Debug, Clone)]
struct LyricsApiSourceRecord {
    uuid: String,
    name: String,
    provider_type: String,
    base_url: String,
    search_path: String,
    api_key: Option<String>,
    auth_header: Option<String>,
    auth_prefix: Option<String>,
    timeout_seconds: i64,
    supports_timings: bool,
    priority: i64,
    active: bool,
    is_default: bool,
    notes: Option<String>,
    created_at: String,
    updated_at: String,
}

/// Public DTO returned to the Admin frontend (masks any stored API key).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsApiSource {
    pub uuid: String,
    pub name: String,
    pub provider_type: String, // "lrclib" | "lyrics_ovh" | "json_generico"
    pub base_url: String,
    pub search_path: String,
    pub has_api_key: bool,
    pub api_key_masked: Option<String>,
    pub auth_header: Option<String>,
    pub auth_prefix: Option<String>,
    pub timeout_seconds: i64,
    pub supports_timings: bool,
    pub priority: i64,
    pub active: bool,
    pub is_default: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

impl From<LyricsApiSourceRecord> for LyricsApiSource {
    fn from(rec: LyricsApiSourceRecord) -> Self {
        let has_api_key = rec.api_key.as_deref().is_some_and(|k| !k.is_empty());
        let api_key_masked = rec.api_key.as_deref().map(mask_api_key);
        Self {
            uuid: rec.uuid,
            name: rec.name,
            provider_type: rec.provider_type,
            base_url: rec.base_url,
            search_path: rec.search_path,
            has_api_key,
            api_key_masked,
            auth_header: rec.auth_header,
            auth_prefix: rec.auth_prefix,
            timeout_seconds: rec.timeout_seconds,
            supports_timings: rec.supports_timings,
            priority: rec.priority,
            active: rec.active,
            is_default: rec.is_default,
            notes: rec.notes,
            created_at: rec.created_at,
            updated_at: rec.updated_at,
        }
    }
}

fn mask_api_key(key: &str) -> String {
    let chars: Vec<char> = key.chars().collect();
    if chars.len() <= 4 {
        "••••".to_string()
    } else {
        let tail: String = chars[chars.len() - 4..].iter().collect();
        format!("••••{tail}")
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveLyricsApiSourceInput {
    pub uuid: Option<String>,
    pub name: String,
    pub provider_type: String,
    pub base_url: String,
    pub search_path: String,
    pub api_key: Option<String>,
    pub clear_api_key: Option<bool>,
    pub auth_header: Option<String>,
    pub auth_prefix: Option<String>,
    pub timeout_seconds: Option<i64>,
    pub supports_timings: Option<bool>,
    pub priority: Option<i64>,
    pub active: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WebLyricsSearchQuery {
    pub query: String,
    pub artist: Option<String>,
    pub source_uuid: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WebLyricsResult {
    pub source_uuid: String,
    pub source_name: String,
    pub provider_type: String,
    pub external_id: String,
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub duration_seconds: Option<f64>,
    pub plain_lyrics: String,
    pub synced_lyrics: Option<String>,
    pub has_synced_timings: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsApiTestResult {
    pub ok: bool,
    pub status_code: Option<u16>,
    pub latency_ms: u64,
    pub sample_count: usize,
    pub message: String,
}

fn map_source_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<LyricsApiSourceRecord> {
    Ok(LyricsApiSourceRecord {
        uuid: row.get(0)?,
        name: row.get(1)?,
        provider_type: row.get(2)?,
        base_url: row.get(3)?,
        search_path: row.get(4)?,
        api_key: row.get(5)?,
        auth_header: row.get(6)?,
        auth_prefix: row.get(7)?,
        timeout_seconds: row.get(8)?,
        supports_timings: row.get::<_, i64>(9)? != 0,
        priority: row.get(10)?,
        active: row.get::<_, i64>(11)? != 0,
        is_default: row.get::<_, i64>(12)? != 0,
        notes: row.get(13)?,
        created_at: row.get(14)?,
        updated_at: row.get(15)?,
    })
}

fn query_all_source_records(conn: &Connection) -> AppResult<Vec<LyricsApiSourceRecord>> {
    let mut stmt = conn.prepare(
        r#"
        SELECT uuid, nombre, tipo_proveedor, url_base, ruta_busqueda,
               clave_api, cabecera_auth, prefijo_auth, timeout_segundos,
               soporta_tiempos, prioridad, activo, es_predeterminada, notas,
               creado_en, actualizado_en
        FROM fuentes_api_letras
        ORDER BY prioridad ASC, LOWER(nombre) ASC
        "#,
    )?;
    let rows = stmt
        .query_map([], map_source_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn query_source_record_by_uuid(conn: &Connection, uuid: &str) -> AppResult<LyricsApiSourceRecord> {
    conn.query_row(
        r#"
        SELECT uuid, nombre, tipo_proveedor, url_base, ruta_busqueda,
               clave_api, cabecera_auth, prefijo_auth, timeout_segundos,
               soporta_tiempos, prioridad, activo, es_predeterminada, notas,
               creado_en, actualizado_en
        FROM fuentes_api_letras
        WHERE uuid = ?1
        "#,
        params![uuid],
        map_source_row,
    )
    .map_err(|_| AppError::NotFound("Fuente API de letras no encontrada.".into()))
}

fn is_web_lyrics_enabled(conn: &Connection) -> bool {
    conn.query_row(
        "SELECT valor FROM parametros_sistema WHERE clave = 'busqueda_letras_web_habilitada'",
        [],
        |row| row.get::<_, String>(0),
    )
    .map(|v| v.trim().eq_ignore_ascii_case("true"))
    .unwrap_or(true)
}

fn normalize_clean_opt(val: Option<String>) -> Option<String> {
    val.and_then(|s| {
        let trimmed = s.trim().to_string();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        }
    })
}

fn validate_auth_header(header: Option<&str>) -> AppResult<()> {
    let Some(h) = header else {
        return Ok(());
    };
    let lower = h.trim().to_ascii_lowercase();
    if FORBIDDEN_AUTH_HEADERS.contains(&lower.as_str()) {
        return Err(AppError::Validation(format!(
            "La cabecera '{h}' está reservada y no puede sobrescribirse."
        )));
    }
    HeaderName::from_bytes(h.trim().as_bytes()).map_err(|_| {
        AppError::Validation(format!(
            "El nombre de cabecera HTTP '{h}' contiene caracteres inválidos."
        ))
    })?;
    Ok(())
}

#[tauri::command]
pub async fn list_lyrics_api_sources(state: State<'_, AppState>) -> AppResult<Vec<LyricsApiSource>> {
    state.with_admin(|conn, _| {
        Ok(query_all_source_records(conn)?
            .into_iter()
            .map(LyricsApiSource::from)
            .collect())
    })
}

#[tauri::command]
pub async fn save_lyrics_api_source(
    state: State<'_, AppState>,
    input: SaveLyricsApiSourceInput,
) -> AppResult<LyricsApiSource> {
    state.with_admin(|conn, admin| {
        let name = input.name.trim().to_string();
        if name.is_empty() {
            return Err(AppError::Validation(
                "El nombre de la fuente API es obligatorio.".into(),
            ));
        }

        let provider_type = input.provider_type.trim().to_lowercase();
        if !matches!(
            provider_type.as_str(),
            "lrclib" | "lyrics_ovh" | "json_generico"
        ) {
            return Err(AppError::Validation(
                "Tipo de proveedor inválido. Usa 'lrclib', 'lyrics_ovh' o 'json_generico'.".into(),
            ));
        }

        let base_url = input.base_url.trim().trim_end_matches('/').to_string();
        if !(base_url.starts_with("https://") || base_url.starts_with("http://")) {
            return Err(AppError::Validation(
                "La URL base debe comenzar con https:// o http://.".into(),
            ));
        }

        let search_path_raw = input.search_path.trim();
        let search_path = if search_path_raw.is_empty() {
            match provider_type.as_str() {
                "lrclib" => "/api/search".to_string(),
                "lyrics_ovh" => "/v1".to_string(),
                _ => "/search".to_string(),
            }
        } else if search_path_raw.starts_with('/') {
            search_path_raw.to_string()
        } else {
            format!("/{search_path_raw}")
        };

        let existing_uuid_opt = normalize_clean_opt(input.uuid);
        let existing_record = if let Some(ref existing_uuid) = existing_uuid_opt {
            Some(query_source_record_by_uuid(conn, existing_uuid)?)
        } else {
            None
        };

        // Preserve existing API key on edit unless explicitly cleared or replaced
        let effective_api_key = if input.clear_api_key.unwrap_or(false) {
            None
        } else if let Some(new_key) = normalize_clean_opt(input.api_key) {
            Some(new_key)
        } else {
            existing_record.as_ref().and_then(|r| r.api_key.clone())
        };

        if effective_api_key.is_some() && !base_url.starts_with("https://") {
            return Err(AppError::Validation(
                "Por seguridad, las fuentes con Clave API deben usar https:// (cifrado).".into(),
            ));
        }

        let auth_header = normalize_clean_opt(input.auth_header);
        validate_auth_header(auth_header.as_deref())?;

        let auth_prefix = input
            .auth_prefix
            .and_then(|s| if s.is_empty() { None } else { Some(s) });
        let timeout_seconds = input.timeout_seconds.unwrap_or(10).clamp(3, 30);
        let supports_timings = input.supports_timings.unwrap_or(provider_type == "lrclib");
        let priority = input.priority.unwrap_or(10).clamp(1, 999);
        let active = input.active.unwrap_or(true);
        let notes = normalize_clean_opt(input.notes);
        let now = Utc::now().to_rfc3339();

        let target_uuid = if let Some(existing_uuid) = existing_uuid_opt {
            conn.execute(
                r#"
                UPDATE fuentes_api_letras
                SET nombre = ?1,
                    tipo_proveedor = ?2,
                    url_base = ?3,
                    ruta_busqueda = ?4,
                    clave_api = ?5,
                    cabecera_auth = ?6,
                    prefijo_auth = ?7,
                    timeout_segundos = ?8,
                    soporta_tiempos = ?9,
                    prioridad = ?10,
                    activo = ?11,
                    notas = ?12,
                    actualizado_en = ?13
                WHERE uuid = ?14
                "#,
                params![
                    name,
                    provider_type,
                    base_url,
                    search_path,
                    effective_api_key,
                    auth_header,
                    auth_prefix,
                    timeout_seconds,
                    supports_timings as i64,
                    priority,
                    active as i64,
                    notes,
                    now,
                    existing_uuid
                ],
            )?;
            existing_uuid
        } else {
            let new_uuid = Uuid::new_v4().to_string();
            conn.execute(
                r#"
                INSERT INTO fuentes_api_letras (
                    uuid, nombre, tipo_proveedor, url_base, ruta_busqueda,
                    clave_api, cabecera_auth, prefijo_auth, timeout_segundos,
                    soporta_tiempos, prioridad, activo, es_predeterminada, notas,
                    creado_en, actualizado_en
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 0, ?13, ?14, ?14)
                "#,
                params![
                    new_uuid,
                    name,
                    provider_type,
                    base_url,
                    search_path,
                    effective_api_key,
                    auth_header,
                    auth_prefix,
                    timeout_seconds,
                    supports_timings as i64,
                    priority,
                    active as i64,
                    notes,
                    now
                ],
            )?;
            new_uuid
        };

        let logs_dir = state.resolve_logs_dir(conn);
        let _ = log_service::append_log(
            &logs_dir,
            "INFO",
            "lyrics_api",
            &format!(
                "Admin '{}' guardó fuente API de letras '{}' ({}, {}).",
                admin.username, name, provider_type, base_url
            ),
        );

        Ok(LyricsApiSource::from(query_source_record_by_uuid(
            conn,
            &target_uuid,
        )?))
    })
}

#[tauri::command]
pub async fn toggle_lyrics_api_source(
    state: State<'_, AppState>,
    source_uuid: String,
    active: bool,
) -> AppResult<LyricsApiSource> {
    state.with_admin(|conn, admin| {
        let now = Utc::now().to_rfc3339();
        let affected = conn.execute(
            "UPDATE fuentes_api_letras SET activo = ?1, actualizado_en = ?2 WHERE uuid = ?3",
            params![active as i64, now, source_uuid],
        )?;
        if affected == 0 {
            return Err(AppError::NotFound("Fuente API no encontrada.".into()));
        }
        let updated = query_source_record_by_uuid(conn, &source_uuid)?;
        let logs_dir = state.resolve_logs_dir(conn);
        let _ = log_service::append_log(
            &logs_dir,
            "INFO",
            "lyrics_api",
            &format!(
                "Admin '{}' {} la fuente API '{}'.",
                admin.username,
                if active { "activó" } else { "desactivó" },
                updated.name
            ),
        );
        Ok(LyricsApiSource::from(updated))
    })
}

#[tauri::command]
pub async fn delete_lyrics_api_source(
    state: State<'_, AppState>,
    source_uuid: String,
) -> AppResult<()> {
    state.with_admin(|conn, admin| {
        let existing = query_source_record_by_uuid(conn, &source_uuid)?;
        conn.execute(
            "DELETE FROM fuentes_api_letras WHERE uuid = ?1",
            params![source_uuid],
        )?;
        let logs_dir = state.resolve_logs_dir(conn);
        let _ = log_service::append_log(
            &logs_dir,
            "INFO",
            "lyrics_api",
            &format!(
                "Admin '{}' eliminó la fuente API de letras '{}'.",
                admin.username, existing.name
            ),
        );
        Ok(())
    })
}

fn build_http_client(timeout_secs: i64) -> AppResult<reqwest::Client> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(timeout_secs.clamp(3, 30) as u64))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("HimnarioDesktop/1.0 (https://github.com/himnario-desktop)")
        .build()
        .map_err(|e| AppError::Internal(format!("No se pudo crear el cliente HTTP: {e}")))
}

fn apply_auth_header(
    mut req: reqwest::RequestBuilder,
    source: &LyricsApiSourceRecord,
) -> reqwest::RequestBuilder {
    if let Some(key) = source.api_key.as_deref() {
        let header_name = source
            .auth_header
            .as_deref()
            .filter(|h| !h.trim().is_empty())
            .unwrap_or("Authorization");
        let lower = header_name.trim().to_ascii_lowercase();
        if !FORBIDDEN_AUTH_HEADERS.contains(&lower.as_str()) {
            let prefix = source.auth_prefix.as_deref().unwrap_or("");
            let header_val = format!("{prefix}{key}");
            req = req.header(header_name.trim(), header_val);
        }
    }
    req
}

async fn read_limited_json(mut resp: reqwest::Response, source_name: &str) -> Result<Value, String> {
    if let Some(len) = resp.content_length() {
        if len as usize > MAX_RESPONSE_BYTES {
            return Err(format!(
                "{source_name} devolvió una respuesta demasiado grande (> 2 MB)."
            ));
        }
    }
    let mut buf: Vec<u8> = Vec::new();
    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("Error leyendo respuesta de {source_name}: {e}"))?
    {
        if buf.len().saturating_add(chunk.len()) > MAX_RESPONSE_BYTES {
            return Err(format!(
                "{source_name} excedió el límite máximo de respuesta (2 MB)."
            ));
        }
        buf.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&buf)
        .map_err(|e| format!("Respuesta JSON inválida de {source_name}: {e}"))
}

fn value_as_string(v: &Value, keys: &[&str]) -> Option<String> {
    for k in keys {
        if let Some(s) = v.get(*k).and_then(|x| x.as_str()) {
            let trimmed = s.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    None
}

fn value_as_f64(v: &Value, keys: &[&str]) -> Option<f64> {
    for k in keys {
        if let Some(val) = v.get(*k) {
            if let Some(n) = val.as_f64() {
                return Some(n);
            }
            if let Some(n) = val.as_i64() {
                return Some(n as f64);
            }
        }
    }
    None
}

fn parse_lrclib_results(source: &LyricsApiSourceRecord, json: &Value) -> Vec<WebLyricsResult> {
    let Some(items) = json.as_array() else {
        return Vec::new();
    };
    let mut results = Vec::new();
    for (idx, item) in items.iter().enumerate() {
        if results.len() >= MAX_RESULTS_PER_SOURCE {
            break;
        }
        if item
            .get("instrumental")
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
        {
            continue;
        }
        let plain = item
            .get("plainLyrics")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let synced = item
            .get("syncedLyrics")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        if plain.is_empty() && synced.is_none() {
            continue;
        }

        let external_id = item
            .get("id")
            .map(|v| v.to_string())
            .unwrap_or_else(|| format!("lrclib-{idx}"));
        let title = value_as_string(item, &["trackName", "name", "title"])
            .unwrap_or_else(|| "Sin título".into());
        let artist = value_as_string(item, &["artistName", "artist"])
            .unwrap_or_else(|| "Desconocido".into());
        let album = value_as_string(item, &["albumName", "album"]);
        let duration_seconds = value_as_f64(item, &["duration"]);
        let has_synced_timings = synced.is_some();

        results.push(WebLyricsResult {
            source_uuid: source.uuid.clone(),
            source_name: source.name.clone(),
            provider_type: source.provider_type.clone(),
            external_id,
            title,
            artist,
            album,
            duration_seconds,
            plain_lyrics: if plain.is_empty() {
                synced.clone().unwrap_or_default()
            } else {
                plain
            },
            synced_lyrics: synced,
            has_synced_timings,
        });
    }
    results
}

fn parse_generic_json_results(source: &LyricsApiSourceRecord, json: &Value) -> Vec<WebLyricsResult> {
    let arr: Vec<&Value> = if let Some(a) = json.as_array() {
        a.iter().collect()
    } else if let Some(a) = json
        .get("results")
        .or_else(|| json.get("data"))
        .or_else(|| json.get("items"))
        .and_then(|v| v.as_array())
    {
        a.iter().collect()
    } else if json.is_object() {
        vec![json]
    } else {
        Vec::new()
    };

    let mut results = Vec::new();
    for (idx, item) in arr.iter().enumerate() {
        if results.len() >= MAX_RESULTS_PER_SOURCE {
            break;
        }
        let plain = value_as_string(item, &["plainLyrics", "lyrics", "letra", "text"])
            .unwrap_or_default();
        let synced = value_as_string(item, &["syncedLyrics", "lrc", "synced_lyrics"]);
        if plain.is_empty() && synced.is_none() {
            continue;
        }
        let external_id = item
            .get("id")
            .or_else(|| item.get("uuid"))
            .map(|v| v.to_string().trim_matches('"').to_string())
            .unwrap_or_else(|| format!("generic-{idx}"));
        let title = value_as_string(item, &["trackName", "title", "titulo", "name"])
            .unwrap_or_else(|| "Sin título".into());
        let artist = value_as_string(item, &["artistName", "artist", "artista", "author"])
            .unwrap_or_else(|| "Desconocido".into());
        let album = value_as_string(item, &["albumName", "album"]);
        let duration_seconds = value_as_f64(item, &["duration", "duracion", "durationSeconds"]);
        let has_synced_timings = synced.is_some();

        results.push(WebLyricsResult {
            source_uuid: source.uuid.clone(),
            source_name: source.name.clone(),
            provider_type: source.provider_type.clone(),
            external_id,
            title,
            artist,
            album,
            duration_seconds,
            plain_lyrics: if plain.is_empty() {
                synced.clone().unwrap_or_default()
            } else {
                plain
            },
            synced_lyrics: synced,
            has_synced_timings,
        });
    }
    results
}

async fn query_single_source(
    source: &LyricsApiSourceRecord,
    query: &str,
    artist: Option<&str>,
) -> Result<(u16, Vec<WebLyricsResult>), String> {
    let client = build_http_client(source.timeout_seconds).map_err(|e| e.to_string())?;
    let base = source.base_url.trim_end_matches('/');
    let path = if source.search_path.starts_with('/') {
        source.search_path.clone()
    } else {
        format!("/{}", source.search_path)
    };

    match source.provider_type.as_str() {
        "lrclib" => {
            let url = format!("{base}{path}");
            let mut params_vec: Vec<(&str, String)> = Vec::new();
            if let Some(art) = artist.filter(|a| !a.trim().is_empty()) {
                params_vec.push(("track_name", query.trim().to_string()));
                params_vec.push(("artist_name", art.trim().to_string()));
            } else {
                params_vec.push(("q", query.trim().to_string()));
            }
            let req = apply_auth_header(client.get(&url).query(&params_vec), source);
            let resp = req
                .send()
                .await
                .map_err(|e| format!("Error de conexión con {}: {e}", source.name))?;
            let status = resp.status().as_u16();
            if resp.status().is_redirection() {
                return Err(format!(
                    "{} devolvió una redirección HTTP {status} (bloqueada por seguridad).",
                    source.name
                ));
            }
            if !resp.status().is_success() {
                return Err(format!("{} respondió HTTP {status}", source.name));
            }
            let json = read_limited_json(resp, &source.name).await?;
            Ok((status, parse_lrclib_results(source, &json)))
        }
        "lyrics_ovh" => {
            let art = artist
                .map(|a| a.trim())
                .filter(|a| !a.is_empty())
                .ok_or_else(|| {
                    format!(
                        "{} requiere indicar el artista además del título.",
                        source.name
                    )
                })?;
            let encoded_artist = urlencoding_segment(art);
            let encoded_title = urlencoding_segment(query.trim());
            let url = format!("{base}{path}/{encoded_artist}/{encoded_title}");
            let req = apply_auth_header(client.get(&url), source);
            let resp = req
                .send()
                .await
                .map_err(|e| format!("Error de conexión con {}: {e}", source.name))?;
            let status = resp.status().as_u16();
            if status == 404 {
                return Ok((status, Vec::new()));
            }
            if resp.status().is_redirection() {
                return Err(format!(
                    "{} devolvió una redirección HTTP {status} (bloqueada por seguridad).",
                    source.name
                ));
            }
            if !resp.status().is_success() {
                return Err(format!("{} respondió HTTP {status}", source.name));
            }
            let json = read_limited_json(resp, &source.name).await?;
            let lyrics = json
                .get("lyrics")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if lyrics.is_empty() {
                return Ok((status, Vec::new()));
            }
            Ok((
                status,
                vec![WebLyricsResult {
                    source_uuid: source.uuid.clone(),
                    source_name: source.name.clone(),
                    provider_type: source.provider_type.clone(),
                    external_id: format!("ovh-{art}-{}", query.trim()),
                    title: query.trim().to_string(),
                    artist: art.to_string(),
                    album: None,
                    duration_seconds: None,
                    plain_lyrics: lyrics,
                    synced_lyrics: None,
                    has_synced_timings: false,
                }],
            ))
        }
        _ => {
            // json_generico
            let url = format!("{base}{path}");
            let mut params_vec: Vec<(&str, String)> = vec![("q", query.trim().to_string())];
            if let Some(art) = artist.filter(|a| !a.trim().is_empty()) {
                params_vec.push(("artist", art.trim().to_string()));
            }
            let req = apply_auth_header(client.get(&url).query(&params_vec), source);
            let resp = req
                .send()
                .await
                .map_err(|e| format!("Error de conexión con {}: {e}", source.name))?;
            let status = resp.status().as_u16();
            if resp.status().is_redirection() {
                return Err(format!(
                    "{} devolvió una redirección HTTP {status} (bloqueada por seguridad).",
                    source.name
                ));
            }
            if !resp.status().is_success() {
                return Err(format!("{} respondió HTTP {status}", source.name));
            }
            let json = read_limited_json(resp, &source.name).await?;
            Ok((status, parse_generic_json_results(source, &json)))
        }
    }
}

fn urlencoding_segment(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.as_bytes() {
        let ch = *byte as char;
        if ch.is_ascii_alphanumeric() || matches!(ch, '-' | '_' | '.' | '~') {
            out.push(ch);
        } else {
            out.push_str(&format!("%{:02X}", byte));
        }
    }
    out
}

#[tauri::command]
pub async fn test_lyrics_api_source(
    state: State<'_, AppState>,
    source_uuid: String,
) -> AppResult<LyricsApiTestResult> {
    let source = state.with_admin(|conn, _| query_source_record_by_uuid(conn, &source_uuid))?;

    let started = Instant::now();
    let sample_artist = if source.provider_type == "lyrics_ovh" {
        Some("Marcos Witt")
    } else {
        None
    };
    let sample_query = "Renuévame";

    match query_single_source(&source, sample_query, sample_artist).await {
        Ok((status_code, results)) => {
            let latency_ms = started.elapsed().as_millis() as u64;
            Ok(LyricsApiTestResult {
                ok: true,
                status_code: Some(status_code),
                latency_ms,
                sample_count: results.len(),
                message: format!(
                    "Conexión exitosa (HTTP {status_code}) en {latency_ms} ms. {} resultado(s) de prueba.",
                    results.len()
                ),
            })
        }
        Err(err) => {
            let latency_ms = started.elapsed().as_millis() as u64;
            Ok(LyricsApiTestResult {
                ok: false,
                status_code: None,
                latency_ms,
                sample_count: 0,
                message: err,
            })
        }
    }
}

#[tauri::command]
pub async fn search_web_lyrics(
    state: State<'_, AppState>,
    input: WebLyricsSearchQuery,
) -> AppResult<Vec<WebLyricsResult>> {
    let query_text = input.query.trim().to_string();
    if query_text.len() < 2 {
        return Err(AppError::Validation(
            "Escribe al menos 2 caracteres para buscar letras en la web.".into(),
        ));
    }

    let (sources, admin_username, logs_dir) = state.with_admin(|conn, admin| {
        if !is_web_lyrics_enabled(conn) {
            return Err(AppError::Forbidden(
                "La búsqueda de letras en la web está desactivada en los Parámetros del Sistema."
                    .into(),
            ));
        }
        let all = query_all_source_records(conn)?;
        let selected: Vec<LyricsApiSourceRecord> = if let Some(ref target_uuid) = input.source_uuid
        {
            all.into_iter()
                .filter(|s| s.uuid == *target_uuid && s.active)
                .collect()
        } else {
            all.into_iter().filter(|s| s.active).collect()
        };
        if selected.is_empty() {
            return Err(AppError::Validation(
                "No hay fuentes API de letras activas. Activa o agrega una en Configuración → APIs de Letras."
                    .into(),
            ));
        }
        Ok((selected, admin.username.clone(), state.resolve_logs_dir(conn)))
    })?;

    let mut combined: Vec<WebLyricsResult> = Vec::new();
    let mut errors: Vec<String> = Vec::new();
    let artist_opt = input
        .artist
        .as_deref()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty());

    for source in &sources {
        match query_single_source(source, &query_text, artist_opt).await {
            Ok((_, mut items)) => combined.append(&mut items),
            Err(err) => errors.push(err),
        }
    }

    let _ = log_service::append_log(
        &logs_dir,
        "INFO",
        "lyrics_api",
        &format!(
            "Admin '{}' buscó letras web '{}' ({} resultado(s), {} error(es)).",
            admin_username,
            query_text,
            combined.len(),
            errors.len()
        ),
    );

    if combined.is_empty() && !errors.is_empty() {
        return Err(AppError::Internal(errors.join(" | ")));
    }

    // Prioritize results that include synced LRC timings
    combined.sort_by(|a, b| b.has_synced_timings.cmp(&a.has_synced_timings));

    Ok(combined)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masks_api_keys_safely() {
        assert_eq!(mask_api_key("sk_live_abcdef1234"), "••••1234");
        assert_eq!(mask_api_key("1234"), "••••");
        assert_eq!(mask_api_key("ab"), "••••");
    }

    #[test]
    fn blocks_reserved_and_invalid_auth_headers() {
        assert!(validate_auth_header(Some("Authorization")).is_ok());
        assert!(validate_auth_header(Some("X-API-Key")).is_ok());
        assert!(validate_auth_header(Some("Host")).is_err());
        assert!(validate_auth_header(Some("User-Agent")).is_err());
        assert!(validate_auth_header(Some("Bad Header\r\n")).is_err());
    }
}
