use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{IpAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const MAX_CONCURRENT_CONNECTIONS: usize = 32;
const MAX_PIN_FAILURES: u32 = 5;
const PIN_LOCKOUT_SECS: u64 = 60;

#[derive(Debug, Default)]
struct PinAttemptRecord {
    failures: u32,
    locked_until: Option<Instant>,
}

struct ConnectionGuard(Arc<AtomicUsize>);
impl Drop for ConnectionGuard {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (&x, &y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteServerStatus {
    pub running: bool,
    pub port: u16,
    pub url: Option<String>,
    pub stage_url: Option<String>,
    pub pin_enabled: bool,
}

pub struct RemoteServerState {
    running: Arc<AtomicBool>,
    port: Mutex<u16>,
    pin: Arc<Mutex<Option<String>>>,
    latest_payload: Arc<Mutex<serde_json::Value>>,
    active_connections: Arc<AtomicUsize>,
    pin_attempts: Arc<Mutex<HashMap<IpAddr, PinAttemptRecord>>>,
}

impl RemoteServerState {
    pub fn new() -> Self {
        Self {
            running: Arc::new(AtomicBool::new(false)),
            port: Mutex::new(8765),
            pin: Arc::new(Mutex::new(None)),
            latest_payload: Arc::new(Mutex::new(serde_json::json!({
                "source": "none",
                "panicMode": "screensaver",
                "currentSlide": null,
                "nextSlide": null,
                "slideIndex": 0,
                "totalSlides": 0
            }))),
            active_connections: Arc::new(AtomicUsize::new(0)),
            pin_attempts: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn update_payload(&self, payload: serde_json::Value) {
        if let Ok(mut guard) = self.latest_payload.lock() {
            *guard = payload;
        }
    }

    pub fn status(&self) -> RemoteServerStatus {
        let is_running = self.running.load(Ordering::SeqCst);
        let port = *self.port.lock().unwrap_or_else(|e| e.into_inner());
        let pin_enabled = self
            .pin
            .lock()
            .ok()
            .and_then(|g| g.clone())
            .map(|p| !p.is_empty())
            .unwrap_or(false);
        let (url, stage_url) = if is_running {
            let ip = detect_local_lan_ip().unwrap_or_else(|| "127.0.0.1".to_string());
            (
                Some(format!("http://{ip}:{port}")),
                Some(format!("http://{ip}:{port}/stage")),
            )
        } else {
            (None, None)
        };
        RemoteServerStatus {
            running: is_running,
            port,
            url,
            stage_url,
            pin_enabled,
        }
    }

    pub fn start(
        &self,
        app: AppHandle,
        requested_port: u16,
        requested_pin: Option<String>,
    ) -> Result<RemoteServerStatus, String> {
        let clean_pin = requested_pin
            .map(|p| p.trim().to_string())
            .filter(|p| !p.is_empty());
        if let Ok(mut guard) = self.pin.lock() {
            *guard = clean_pin;
        }
        if let Ok(mut attempts) = self.pin_attempts.lock() {
            attempts.clear();
        }

        if self.running.load(Ordering::SeqCst) {
            return Ok(self.status());
        }

        let port = if requested_port < 1024 {
            8765
        } else {
            requested_port
        };

        let listener = TcpListener::bind(("0.0.0.0", port))
            .map_err(|e| format!("No se pudo abrir el puerto {port}: {e}"))?;
        listener
            .set_nonblocking(true)
            .map_err(|e| format!("Error configurando socket: {e}"))?;

        if let Ok(mut p) = self.port.lock() {
            *p = port;
        }
        self.running.store(true, Ordering::SeqCst);

        let running_flag = Arc::clone(&self.running);
        let payload_ref = Arc::clone(&self.latest_payload);
        let pin_ref = Arc::clone(&self.pin);
        let active_conns_ref = Arc::clone(&self.active_connections);
        let pin_attempts_ref = Arc::clone(&self.pin_attempts);

        thread::spawn(move || {
            while running_flag.load(Ordering::SeqCst) {
                match listener.accept() {
                    Ok((mut stream, peer_addr)) => {
                        let prev = active_conns_ref.fetch_add(1, Ordering::SeqCst);
                        if prev >= MAX_CONCURRENT_CONNECTIONS {
                            active_conns_ref.fetch_sub(1, Ordering::SeqCst);
                            write_response(
                                &mut stream,
                                "503 Service Unavailable",
                                "application/json; charset=utf-8",
                                r#"{"ok":false,"error":"too_many_connections"}"#,
                            );
                            continue;
                        }
                        let guard = ConnectionGuard(Arc::clone(&active_conns_ref));
                        let app_clone = app.clone();
                        let payload_clone = Arc::clone(&payload_ref);
                        let pin_clone = Arc::clone(&pin_ref);
                        let attempts_clone = Arc::clone(&pin_attempts_ref);
                        let peer_ip = peer_addr.ip();
                        thread::spawn(move || {
                            let _conn_guard = guard;
                            handle_http_connection(
                                stream,
                                peer_ip,
                                &app_clone,
                                &payload_clone,
                                &pin_clone,
                                &attempts_clone,
                            );
                        });
                    }
                    Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        thread::sleep(Duration::from_millis(60));
                    }
                    Err(_) => {
                        thread::sleep(Duration::from_millis(120));
                    }
                }
            }
        });

        Ok(self.status())
    }

    pub fn stop(&self) -> RemoteServerStatus {
        self.running.store(false, Ordering::SeqCst);
        self.status()
    }
}

fn detect_local_lan_ip() -> Option<String> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("192.0.2.1:80").ok()?;
    let addr = socket.local_addr().ok()?;
    Some(addr.ip().to_string())
}

fn extract_header(request: &str, name: &str) -> Option<String> {
    let lower_name = name.to_ascii_lowercase();
    for line in request.lines().skip(1) {
        if line.trim().is_empty() {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().to_ascii_lowercase() == lower_name {
                return Some(v.trim().to_string());
            }
        }
    }
    None
}

fn handle_http_connection(
    mut stream: TcpStream,
    peer_ip: IpAddr,
    app: &AppHandle,
    payload_ref: &Arc<Mutex<serde_json::Value>>,
    pin_ref: &Arc<Mutex<Option<String>>>,
    pin_attempts_ref: &Arc<Mutex<HashMap<IpAddr, PinAttemptRecord>>>,
) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let mut buffer = [0u8; 2048];
    let bytes_read = match stream.read(&mut buffer) {
        Ok(n) if n > 0 => n,
        _ => return,
    };

    // Ignore raw TLS ClientHello packets (0x16 0x03 ...) when a browser tries HTTPS against plain HTTP
    if bytes_read >= 2 && buffer[0] == 0x16 && buffer[1] == 0x03 {
        return;
    }

    let request = String::from_utf8_lossy(&buffer[..bytes_read]);
    let first_line = request.lines().next().unwrap_or("");
    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or("GET");
    let raw_path = parts.next().unwrap_or("/");
    let path = raw_path.split('?').next().unwrap_or("/");

    match (method, path) {
        ("GET", "/") | ("GET", "/index.html") => {
            write_response(&mut stream, "200 OK", "text/html; charset=utf-8", REMOTE_HTML);
        }
        ("GET", "/stage") | ("GET", "/stage/") => {
            write_response(&mut stream, "200 OK", "text/html; charset=utf-8", STAGE_HTML);
        }
        ("GET", "/api/state") => {
            let pin_required = pin_ref
                .lock()
                .ok()
                .and_then(|g| g.clone())
                .map(|p| !p.is_empty())
                .unwrap_or(false);
            let mut val = payload_ref
                .lock()
                .map(|v| v.clone())
                .unwrap_or_else(|_| serde_json::json!({}));
            if let Some(obj) = val.as_object_mut() {
                obj.insert("pinRequired".to_string(), serde_json::json!(pin_required));
            }
            write_response(
                &mut stream,
                "200 OK",
                "application/json; charset=utf-8",
                &val.to_string(),
            );
        }
        ("POST", p) if p.starts_with("/api/action/") => {
            let expected_pin = pin_ref.lock().ok().and_then(|g| g.clone());
            if let Some(required) = expected_pin {
                // Check per-IP temporary lockout before verifying PIN
                if let Ok(mut attempts) = pin_attempts_ref.lock() {
                    if let Some(rec) = attempts.get_mut(&peer_ip) {
                        if let Some(until) = rec.locked_until {
                            if Instant::now() < until {
                                write_response(
                                    &mut stream,
                                    "429 Too Many Requests",
                                    "application/json; charset=utf-8",
                                    r#"{"ok":false,"error":"too_many_attempts"}"#,
                                );
                                return;
                            } else {
                                rec.failures = 0;
                                rec.locked_until = None;
                            }
                        }
                    }
                }

                let provided = extract_header(&request, "x-remote-pin").unwrap_or_default();
                if !constant_time_eq(&provided, &required) {
                    let mut locked_now = false;
                    if let Ok(mut attempts) = pin_attempts_ref.lock() {
                        if attempts.len() > 256 {
                            attempts.clear();
                        }
                        let rec = attempts.entry(peer_ip).or_default();
                        rec.failures += 1;
                        if rec.failures >= MAX_PIN_FAILURES {
                            rec.locked_until =
                                Some(Instant::now() + Duration::from_secs(PIN_LOCKOUT_SECS));
                            locked_now = true;
                        }
                    }
                    if locked_now {
                        write_response(
                            &mut stream,
                            "429 Too Many Requests",
                            "application/json; charset=utf-8",
                            r#"{"ok":false,"error":"too_many_attempts"}"#,
                        );
                    } else {
                        write_response(
                            &mut stream,
                            "401 Unauthorized",
                            "application/json; charset=utf-8",
                            r#"{"ok":false,"error":"pin_invalid"}"#,
                        );
                    }
                    return;
                }

                // Reset failed attempts counter on successful PIN
                if let Ok(mut attempts) = pin_attempts_ref.lock() {
                    attempts.remove(&peer_ip);
                }
            }
            let action = p.trim_start_matches("/api/action/");
            let allowed = ["next", "prev", "restart", "blackout", "clear_text", "screensaver"];
            if allowed.contains(&action) {
                let _ = app.emit("remote:control-action", action);
                write_response(
                    &mut stream,
                    "200 OK",
                    "application/json; charset=utf-8",
                    r#"{"ok":true}"#,
                );
            } else {
                write_response(
                    &mut stream,
                    "400 Bad Request",
                    "application/json; charset=utf-8",
                    r#"{"ok":false}"#,
                );
            }
        }
        _ => {
            write_response(&mut stream, "404 Not Found", "text/plain; charset=utf-8", "Not found");
        }
    }
}

fn write_response(stream: &mut TcpStream, status: &str, content_type: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{body}",
        body.as_bytes().len()
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

const REMOTE_HTML: &str = r#"<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <title>Himnario — Control Remoto LAN</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: #090d16; color: #f8fafc;
      min-height: 100dvh; display: flex; flex-direction: column; padding: 14px; gap: 12px;
    }
    header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #1e293b; padding-bottom: 10px; gap: 8px; }
    .title { font-weight: 700; font-size: 16px; color: #f59e0b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .meta { font-size: 12px; color: #94a3b8; display: flex; gap: 8px; align-items: center; shrink: 0; }
    .link { color: #38bdf8; text-decoration: none; font-size: 12px; font-weight: 600; }
    .pin-bar { display: none; background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 10px; gap: 8px; align-items: center; }
    .pin-bar.show { display: flex; }
    .pin-bar input { flex: 1; background: #090d16; border: 1px solid #475569; border-radius: 8px; padding: 8px 10px; color: #fff; font-size: 16px; letter-spacing: 4px; text-align: center; }
    .stage {
      flex: 1; background: #111827; border: 1px solid #1f2937; border-radius: 14px;
      padding: 18px; display: flex; flex-direction: column; justify-content: center; gap: 14px;
    }
    .current { font-size: 22px; line-height: 1.4; font-weight: 600; text-align: center; white-space: pre-line; }
    .next { border-top: 1px solid #1f2937; padding-top: 10px; font-size: 14px; color: #94a3b8; text-align: center; white-space: pre-line; }
    .controls { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .controls-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    button {
      border: 1px solid #334155; background: #1e293b; color: #f8fafc;
      border-radius: 12px; padding: 14px 10px; font-size: 14px; font-weight: 600;
      cursor: pointer; touch-action: manipulation; transition: background 120ms, border-color 120ms;
    }
    button.primary { background: #2563eb; border-color: #3b82f6; }
    button.active-red { background: #dc2626; border-color: #f87171; }
    button.active-amber { background: #d97706; border-color: #fbbf24; }
    button.active-sky { background: #0284c7; border-color: #38bdf8; }
    button:active { transform: scale(0.97); opacity: 0.9; }
    .err { color: #f87171; font-size: 12px; text-align: center; display: none; }
    .err.show { display: block; }
  </style>
</head>
<body>
  <header>
    <div class="title" id="songTitle">Himnario LAN</div>
    <div class="meta">
      <a class="link" href="/stage">Retorno</a>
      <span id="counter">0 / 0</span>
      <span id="clock">--:--</span>
    </div>
  </header>
  <div id="pinBar" class="pin-bar">
    <input id="pinInput" type="password" inputmode="numeric" maxlength="8" placeholder="PIN" />
    <button style="padding:8px 14px;" onclick="savePin()">OK</button>
  </div>
  <div id="pinErr" class="err">PIN incorrecto. Ingresa el PIN configurado en la computadora.</div>
  <main class="stage">
    <div class="current" id="currentSlide">En espera de proyección...</div>
    <div class="next" id="nextSlide"></div>
  </main>
  <section class="controls">
    <button onclick="send('prev')">◀ Anterior</button>
    <button onclick="send('restart')">↺ Inicio</button>
    <button class="primary" onclick="send('next')">Siguiente ▶</button>
  </section>
  <section class="controls-3">
    <button id="btnBlackout" onclick="send('blackout')">Negro</button>
    <button id="btnClearText" onclick="send('clear_text')">Solo fondo</button>
    <button id="btnScreensaver" onclick="send('screensaver')">Salvapant.</button>
  </section>
  <script>
    let savedPin = sessionStorage.getItem('himnario_pin') || '';
    function savePin() {
      savedPin = (document.getElementById('pinInput').value || '').trim();
      sessionStorage.setItem('himnario_pin', savedPin);
      document.getElementById('pinErr').classList.remove('show');
      if (savedPin) document.getElementById('pinBar').classList.remove('show');
    }
    async function send(action) {
      try {
        const res = await fetch('/api/action/' + action, {
          method: 'POST',
          headers: savedPin ? { 'X-Remote-Pin': savedPin } : {}
        });
        if (res.status === 429) {
          const errEl = document.getElementById('pinErr');
          errEl.textContent = 'Demasiados intentos fallidos. Espera 1 minuto antes de volver a intentar.';
          document.getElementById('pinBar').classList.add('show');
          errEl.classList.add('show');
          return;
        }
        if (res.status === 401) {
          const errEl = document.getElementById('pinErr');
          errEl.textContent = 'PIN incorrecto. Ingresa el PIN configurado en la computadora.';
          document.getElementById('pinBar').classList.add('show');
          errEl.classList.add('show');
          return;
        }
        document.getElementById('pinErr').classList.remove('show');
      } catch {}
      setTimeout(poll, 80);
    }
    async function poll() {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        const data = await res.json();
        if (data.pinRequired && !savedPin) {
          document.getElementById('pinBar').classList.add('show');
        }
        document.getElementById('songTitle').textContent =
          data.songTitle || (data.currentSlide && data.currentSlide.title) || 'En espera';
        document.getElementById('counter').textContent =
          data.totalSlides > 0 ? ((data.slideIndex + 1) + ' / ' + data.totalSlides) : '0 / 0';
        const mode = data.panicMode || 'normal';
        document.getElementById('btnBlackout').className = mode === 'blackout' ? 'active-red' : '';
        document.getElementById('btnClearText').className = mode === 'clear_text' ? 'active-amber' : '';
        document.getElementById('btnScreensaver').className = mode === 'screensaver' ? 'active-sky' : '';
        const cur = mode === 'blackout'
          ? 'PANTALLA NEGRA'
          : mode === 'clear_text'
            ? 'SOLO FONDO (LETRA OCULTA)'
            : mode === 'screensaver'
              ? 'SALVAPANTALLAS'
              : (data.currentSlide && data.currentSlide.text) || 'Sin contenido activo';
        document.getElementById('currentSlide').textContent = cur;
        document.getElementById('nextSlide').textContent =
          data.nextSlide && data.nextSlide.text ? ('Siguiente:\n' + data.nextSlide.text) : '';
      } catch {}
    }
    setInterval(() => {
      document.getElementById('clock').textContent =
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }, 1000);
    setInterval(poll, 500);
    poll();
  </script>
</body>
</html>"#;

const STAGE_HTML: &str = r#"<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <title>Himnario — Retorno Músicos</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: #050811; color: #f8fafc;
      min-height: 100dvh; display: flex; flex-direction: column; padding: 18px; gap: 16px;
    }
    header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #1e293b; padding-bottom: 12px; gap: 12px; }
    .left { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .title { font-weight: 800; font-size: clamp(18px, 3vw, 28px); color: #f59e0b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tone { background: rgba(245,158,11,0.18); color: #fbbf24; border: 1px solid rgba(245,158,11,0.4); border-radius: 8px; padding: 4px 10px; font-weight: 800; font-size: clamp(14px, 2.2vw, 20px); }
    .right { display: flex; align-items: center; gap: 14px; font-variant-numeric: tabular-nums; }
    .counter { font-size: 16px; color: #94a3b8; font-weight: 600; }
    .clock { font-size: clamp(18px, 3vw, 28px); font-weight: 800; color: #e2e8f0; }
    main { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 12px; padding: 8px 4px; }
    .line { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: center; gap: 2px; line-height: 1.3; }
    .seg { display: inline-flex; flex-direction: column; margin-right: 2px; }
    .chord { color: #fbbf24; font-weight: 800; font-size: clamp(15px, 2.6vw, 26px); min-height: 1.1em; }
    .lyric { color: #ffffff; font-weight: 700; font-size: clamp(22px, 4vw, 44px); white-space: pre-wrap; }
    footer { border-top: 1px solid #1e293b; padding-top: 12px; display: flex; flex-direction: column; gap: 6px; }
    .foot-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 12px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.06em; }
    .next-song { color: #fbbf24; font-weight: 700; }
    .next-text { font-size: clamp(15px, 2.4vw, 24px); color: #94a3b8; white-space: pre-line; text-align: center; }
  </style>
</head>
<body>
  <header>
    <div class="left">
      <div class="title" id="songTitle">Retorno de Escenario</div>
      <span class="tone" id="toneBadge" style="display:none;"></span>
    </div>
    <div class="right">
      <span class="counter" id="counter"></span>
      <span class="clock" id="clock">--:--</span>
    </div>
  </header>
  <main id="body"></main>
  <footer>
    <div id="stageMsg" style="display:none;margin-bottom:10px;padding:10px 14px;border-radius:10px;border:2px solid #34d399;background:rgba(6,78,59,0.92);color:#fff;font-size:20px;font-weight:700;"></div>
    <div class="foot-top">
      <span id="nextLabel">Siguiente</span>
      <span class="next-song" id="nextSong"></span>
    </div>
    <div class="next-text" id="nextText"></div>
  </footer>
  <script>
    function renderLine(text) {
      const div = document.createElement('div');
      div.className = 'line';
      const re = /\[([^\]]+)\]/g;
      let last = 0, chord = null, m;
      const segs = [];
      while ((m = re.exec(text)) !== null) {
        const before = text.slice(last, m.index);
        if (before.length > 0 || chord !== null) segs.push({ chord, lyric: before });
        chord = m[1];
        last = re.lastIndex;
      }
      const tail = text.slice(last);
      if (tail.length > 0 || chord !== null) segs.push({ chord, lyric: tail });
      if (segs.length === 0) segs.push({ chord: null, lyric: text });
      for (const s of segs) {
        const span = document.createElement('span');
        span.className = 'seg';
        if (s.chord) {
          const c = document.createElement('span');
          c.className = 'chord';
          c.textContent = s.chord;
          span.appendChild(c);
        }
        const l = document.createElement('span');
        l.className = 'lyric';
        l.textContent = s.lyric;
        span.appendChild(l);
        div.appendChild(span);
      }
      return div;
    }
    async function poll() {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        const data = await res.json();
        document.getElementById('songTitle').textContent =
          data.songTitle || (data.currentSlide && data.currentSlide.title) || 'En espera';
        const tone = (data.currentSlide && data.currentSlide.tone) || data.songTone;
        const tb = document.getElementById('toneBadge');
        if (tone && data.source === 'song') { tb.textContent = 'Tono: ' + tone; tb.style.display = 'inline-block'; }
        else { tb.style.display = 'none'; }
        document.getElementById('counter').textContent =
          data.totalSlides > 0 ? ((data.slideIndex + 1) + ' / ' + data.totalSlides) : '';
        const body = document.getElementById('body');
        body.innerHTML = '';
        const mode = data.panicMode || 'normal';
        if (mode === 'blackout') {
          body.appendChild(renderLine('PANTALLA NEGRA'));
        } else if (mode === 'screensaver') {
          body.appendChild(renderLine('En espera...'));
        } else {
          const raw = (data.currentSlide && (data.currentSlide.chordText || data.currentSlide.text)) || '';
          raw.split('\n').forEach(line => body.appendChild(renderLine(line)));
        }
        document.getElementById('nextText').textContent =
          (data.nextSlide && data.nextSlide.text) ? data.nextSlide.text : 'Fin de la presentación';
        document.getElementById('nextSong').textContent =
          data.nextSetlistItem
            ? ('Próximo: ' + data.nextSetlistItem.title + (data.nextSetlistItem.tone ? ' (' + data.nextSetlistItem.tone + ')' : ''))
            : '';
        const sm = document.getElementById('stageMsg');
        if (data.stageMessage && data.stageMessage.active && data.stageMessage.text) {
          sm.textContent = 'CABINA: ' + data.stageMessage.text;
          sm.style.display = 'block';
        } else {
          sm.style.display = 'none';
        }
      } catch {}
    }
    setInterval(() => {
      document.getElementById('clock').textContent =
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }, 1000);
    setInterval(poll, 500);
    poll();
  </script>
</body>
</html>"#;
