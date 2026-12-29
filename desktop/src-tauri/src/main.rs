#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashMap;
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use tauri::Manager;

const DEFAULT_WIN_WIDTH: f64 = 1380.0;
const DEFAULT_WIN_HEIGHT: f64 = 860.0;
const MIN_WIN_WIDTH: f64 = 900.0;
const MIN_WIN_HEIGHT: f64 = 600.0;

#[derive(Clone, Copy, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct SavedWindowSize {
    width: f64,
    height: f64,
}

struct EngineState {
    port: Mutex<u16>,
    data_dir: PathBuf,
    config_dir: PathBuf,
    log_path: PathBuf,
    window_state_path: PathBuf,
    last_window_size: Mutex<SavedWindowSize>,
    child: Mutex<Option<Child>>,
    stdin_guard: Mutex<Option<ChildStdin>>,
    last_spawn_error: Mutex<Option<String>>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineStatusPayload {
    api_base: String,
    port: u16,
    ready: bool,
    alive: bool,
    exit_code: Option<i32>,
    spawn_error: Option<String>,
    log_tail: String,
    log_path: String,
    in_dmg_or_translocated: bool,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineFetchResponse {
    status: u16,
    headers: HashMap<String, String>,
    body: String,
}

fn load_saved_window_size(path: &Path) -> Option<SavedWindowSize> {
    let raw = fs::read_to_string(path).ok()?;
    let parsed: SavedWindowSize = serde_json::from_str(&raw).ok()?;
    if parsed.width.is_finite()
        && parsed.height.is_finite()
        && parsed.width >= MIN_WIN_WIDTH
        && parsed.height >= MIN_WIN_HEIGHT
    {
        Some(SavedWindowSize {
            width: parsed.width.round(),
            height: parsed.height.round(),
        })
    } else {
        None
    }
}

fn write_saved_window_size(path: &Path, size: SavedWindowSize) {
    if !size.width.is_finite()
        || !size.height.is_finite()
        || size.width < MIN_WIN_WIDTH
        || size.height < MIN_WIN_HEIGHT
    {
        return;
    }
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(&SavedWindowSize {
        width: size.width.round(),
        height: size.height.round(),
    }) {
        let _ = fs::write(path, json);
    }
}

fn clamp_size_to_monitor(
    window: &tauri::WebviewWindow,
    desired: SavedWindowSize,
) -> SavedWindowSize {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    if let Some(mon) = monitor {
        let scale = mon.scale_factor();
        if scale.is_finite() && scale > 0.0 {
            let work = mon.work_area().size;
            let max_w = (work.width as f64 / scale).floor().max(MIN_WIN_WIDTH);
            let max_h = (work.height as f64 / scale).floor().max(MIN_WIN_HEIGHT);
            return SavedWindowSize {
                width: desired.width.clamp(MIN_WIN_WIDTH, max_w).round(),
                height: desired.height.clamp(MIN_WIN_HEIGHT, max_h).round(),
            };
        }
    }
    SavedWindowSize {
        width: desired.width.clamp(MIN_WIN_WIDTH, 7680.0).round(),
        height: desired.height.clamp(MIN_WIN_HEIGHT, 4320.0).round(),
    }
}

fn capture_window_logical_size(window: &tauri::WebviewWindow) -> Option<SavedWindowSize> {
    if window.is_fullscreen().unwrap_or(false) || window.is_minimized().unwrap_or(false) {
        return None;
    }
    let phys = window.inner_size().ok()?;
    let scale = window
        .scale_factor()
        .ok()
        .filter(|s| s.is_finite() && *s > 0.0)
        .unwrap_or(1.0);
    let width = (phys.width as f64 / scale).round();
    let height = (phys.height as f64 / scale).round();
    if width >= MIN_WIN_WIDTH && height >= MIN_WIN_HEIGHT {
        Some(SavedWindowSize { width, height })
    } else {
        None
    }
}

fn record_live_window_size(app_handle: &tauri::AppHandle, flush_to_disk: bool) {
    let Some(state) = app_handle.try_state::<EngineState>() else {
        return;
    };
    if let Some(main_win) = app_handle.get_webview_window("main") {
        if let Some(sz) = capture_window_logical_size(&main_win) {
            if let Ok(mut guard) = state.last_window_size.lock() {
                *guard = sz;
            }
        }
    }
    if flush_to_disk {
        if let Ok(guard) = state.last_window_size.lock() {
            write_saved_window_size(&state.window_state_path, *guard);
        }
    }
}

fn is_port_listening(port: u16, timeout_ms: u64) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&addr, Duration::from_millis(timeout_ms)).is_ok()
}

fn pick_free_port(preferred: u16) -> u16 {
    if let Ok(listener) = TcpListener::bind(("127.0.0.1", preferred)) {
        if let Ok(addr) = listener.local_addr() {
            return addr.port();
        }
    }
    TcpListener::bind("127.0.0.1:0")
        .and_then(|listener| listener.local_addr())
        .map(|addr| addr.port())
        .unwrap_or(preferred)
}

fn is_macos_dmg_or_translocated() -> bool {
    #[cfg(target_os = "macos")]
    {
        if let Ok(exe) = std::env::current_exe() {
            let s = exe.to_string_lossy();
            if s.starts_with("/Volumes/") || s.contains("/AppTranslocation/") {
                return true;
            }
        }
    }
    false
}

fn open_log_stdio(log_path: &Path) -> (Stdio, Stdio) {
    if let Some(parent) = log_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    match OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(log_path)
    {
        Ok(file) => match file.try_clone() {
            Ok(err_file) => (Stdio::from(file), Stdio::from(err_file)),
            Err(_) => (Stdio::from(file), Stdio::null()),
        },
        Err(_) => (Stdio::null(), Stdio::null()),
    }
}

fn read_log_tail(log_path: &Path, max_bytes: usize) -> String {
    let Ok(bytes) = fs::read(log_path) else {
        return String::new();
    };
    let start = bytes.len().saturating_sub(max_bytes);
    String::from_utf8_lossy(&bytes[start..]).trim().to_string()
}

fn configure_command_env(
    cmd: &mut Command,
    port: u16,
    data_dir: &Path,
    config_dir: &Path,
    log_path: &Path,
) {
    let (out_stdio, err_stdio) = open_log_stdio(log_path);
    cmd.env("EDITION", "desktop")
        .env("PORT", port.to_string())
        .env("DATA_DIR", data_dir)
        .env("CONFIG_DIR", config_dir)
        .env("BRIEFBOX_PARENT_PID", std::process::id().to_string())
        .env("PYTHONUNBUFFERED", "1")
        .stdin(Stdio::piped())
        .stdout(out_stdio)
        .stderr(err_stdio);

    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        // Put PyInstaller bootloader + Python child in a dedicated process group
        // so quitting BriefBox cleanly reaps the entire sidecar process tree.
        cmd.process_group(0);
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
}

fn resolve_bundled_sidecar() -> Option<PathBuf> {
    let exe_path = std::env::current_exe().ok()?;
    let exe_dir = exe_path.parent()?;
    let bin_name = if cfg!(target_os = "windows") {
        "briefbox-engine.exe"
    } else {
        "briefbox-engine"
    };
    let candidate = exe_dir.join(bin_name);
    if candidate.is_file() {
        return Some(candidate);
    }
    None
}

fn clear_macos_sidecar_quarantine(sidecar: &Path) {
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("xattr")
            .args(["-d", "com.apple.quarantine"])
            .arg(sidecar)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = sidecar;
    }
}

fn spawn_local_engine(
    port: u16,
    data_dir: &Path,
    config_dir: &Path,
    log_path: &Path,
) -> (Option<Child>, Option<ChildStdin>, Option<String>) {
    if let Some(sidecar) = resolve_bundled_sidecar() {
        clear_macos_sidecar_quarantine(&sidecar);
        let mut cmd = Command::new(&sidecar);
        configure_command_env(&mut cmd, port, data_dir, config_dir, log_path);
        match cmd.spawn() {
            Ok(mut child) => {
                let stdin_handle = child.stdin.take();
                return (Some(child), stdin_handle, None);
            }
            Err(err) => {
                return (
                    None,
                    None,
                    Some(format!("Failed to launch sidecar ({}): {}", sidecar.display(), err)),
                );
            }
        }
    }

    // Local development fallback (`cargo tauri dev` without prebuilt PyInstaller binary)
    let dev_script = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("..")
        .join("app")
        .join("briefbox_service.py");

    if dev_script.is_file() {
        let py_candidates: &[&str] = if cfg!(target_os = "windows") {
            &["python", "python3"]
        } else {
            &["python3", "python"]
        };
        let mut last_err = None;
        for py in py_candidates {
            let mut cmd = Command::new(py);
            cmd.arg("-u").arg(&dev_script);
            configure_command_env(&mut cmd, port, data_dir, config_dir, log_path);
            match cmd.spawn() {
                Ok(mut child) => {
                    let stdin_handle = child.stdin.take();
                    return (Some(child), stdin_handle, None);
                }
                Err(e) => {
                    last_err = Some(format!("{}: {}", py, e));
                }
            }
        }
        return (None, None, last_err);
    }

    (
        None,
        None,
        Some("Bundled briefbox-engine binary was not found inside application directory.".to_string()),
    )
}

fn shutdown_engine(app_handle: &tauri::AppHandle) {
    if let Some(state) = app_handle.try_state::<EngineState>() {
        // 1. Closing stdin pipe immediately signals EOF to the Python watchdog thread.
        if let Ok(mut sg) = state.stdin_guard.lock() {
            let _ = sg.take();
        }
        // 2. Terminate the sidecar process group (both PyInstaller bootloader & Python server).
        if let Ok(mut guard) = state.child.lock() {
            if let Some(mut child) = guard.take() {
                #[cfg(unix)]
                {
                    let pgid = format!("-{}", child.id());
                    let _ = Command::new("kill")
                        .args(["-TERM", "--", &pgid])
                        .status();
                    for _ in 0..6 {
                        if let Ok(Some(_)) = child.try_wait() {
                            return;
                        }
                        std::thread::sleep(Duration::from_millis(45));
                    }
                    let _ = Command::new("kill")
                        .args(["-KILL", "--", &pgid])
                        .status();
                }
                #[cfg(target_os = "windows")]
                {
                    use std::os::windows::process::CommandExt;
                    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
                    for _ in 0..6 {
                        if let Ok(Some(_)) = child.try_wait() {
                            return;
                        }
                        std::thread::sleep(Duration::from_millis(45));
                    }
                    let pid_str = child.id().to_string();
                    let _ = Command::new("taskkill")
                        .args(["/F", "/T", "/PID", &pid_str])
                        .creation_flags(CREATE_NO_WINDOW)
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .status();
                }
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

fn current_port(state: &EngineState) -> u16 {
    *state.port.lock().unwrap_or_else(|e| e.into_inner())
}

fn build_engine_status(state: &EngineState) -> EngineStatusPayload {
    let port = current_port(state);
    let ready = is_port_listening(port, 60);
    let (alive, exit_code) = match state.child.lock() {
        Ok(mut guard) => match guard.as_mut() {
            Some(child) => match child.try_wait() {
                Ok(None) => (true, None),
                Ok(Some(status)) => (false, status.code()),
                Err(_) => (false, None),
            },
            None => (false, None),
        },
        Err(_) => (false, None),
    };
    let spawn_error = state
        .last_spawn_error
        .lock()
        .ok()
        .and_then(|g| g.clone());
    let log_tail = if ready {
        String::new()
    } else {
        read_log_tail(&state.log_path, 1400)
    };

    EngineStatusPayload {
        api_base: format!("http://127.0.0.1:{}", port),
        port,
        ready,
        alive,
        exit_code,
        spawn_error,
        log_tail,
        log_path: state.log_path.to_string_lossy().into_owned(),
        in_dmg_or_translocated: is_macos_dmg_or_translocated(),
    }
}

fn decode_chunked_body(raw: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    let mut pos = 0;
    while pos < raw.len() {
        let Some(rel_end) = raw[pos..].windows(2).position(|w| w == b"\r\n") else {
            break;
        };
        let line = std::str::from_utf8(&raw[pos..pos + rel_end]).unwrap_or("");
        let hex_part = line.split(';').next().unwrap_or("").trim();
        let Ok(chunk_len) = usize::from_str_radix(hex_part, 16) else {
            break;
        };
        pos += rel_end + 2;
        if chunk_len == 0 {
            break;
        }
        let end = (pos + chunk_len).min(raw.len());
        out.extend_from_slice(&raw[pos..end]);
        pos = (end + 2).min(raw.len());
    }
    out
}

fn perform_loopback_http(
    port: u16,
    path: String,
    method: Option<String>,
    headers: Option<HashMap<String, String>>,
    body: Option<String>,
) -> Result<EngineFetchResponse, String> {
    let method_upper = method
        .unwrap_or_else(|| "GET".to_string())
        .trim()
        .to_ascii_uppercase();
    if method_upper.is_empty() || method_upper.contains(['\r', '\n', ' ']) {
        return Err("Invalid HTTP method".to_string());
    }

    let clean_path = if path.starts_with('/') {
        path
    } else {
        format!("/{}", path)
    };
    if clean_path.contains(['\r', '\n']) {
        return Err("Invalid request path".to_string());
    }

    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_millis(2500))
        .map_err(|e| format!("Load failed ({})", e))?;
    let _ = stream.set_nodelay(true);
    let _ = stream.set_write_timeout(Some(Duration::from_secs(15)));
    let _ = stream.set_read_timeout(Some(Duration::from_secs(75)));

    let body_bytes = body.unwrap_or_default().into_bytes();
    let mut req_head = format!(
        "{} {} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\nAccept-Encoding: identity\r\nContent-Length: {}\r\n",
        method_upper,
        clean_path,
        port,
        body_bytes.len()
    );
    if let Some(hdrs) = headers {
        for (k, v) in hdrs {
            let ck = k.trim();
            if ck.is_empty()
                || ck.eq_ignore_ascii_case("host")
                || ck.eq_ignore_ascii_case("connection")
                || ck.eq_ignore_ascii_case("content-length")
                || ck.eq_ignore_ascii_case("accept-encoding")
                || ck.contains(['\r', '\n', ':'])
                || v.contains(['\r', '\n'])
            {
                continue;
            }
            req_head.push_str(ck);
            req_head.push_str(": ");
            req_head.push_str(v.trim());
            req_head.push_str("\r\n");
        }
    }
    req_head.push_str("\r\n");

    stream
        .write_all(req_head.as_bytes())
        .map_err(|e| format!("Write request failed: {}", e))?;
    if !body_bytes.is_empty() {
        stream
            .write_all(&body_bytes)
            .map_err(|e| format!("Write body failed: {}", e))?;
    }
    let _ = stream.flush();

    let mut raw = Vec::with_capacity(8192);
    let mut buf = [0u8; 8192];
    let mut header_end_idx: Option<usize> = None;
    let mut expected_total: Option<usize> = None;

    loop {
        let n = stream
            .read(&mut buf)
            .map_err(|e| format!("Read response failed: {}", e))?;
        if n == 0 {
            break;
        }
        raw.extend_from_slice(&buf[..n]);

        if header_end_idx.is_none() {
            if let Some(pos) = raw.windows(4).position(|w| w == b"\r\n\r\n") {
                let body_offset = pos + 4;
                header_end_idx = Some(body_offset);
                let head_txt = String::from_utf8_lossy(&raw[..pos]);
                for line in head_txt.lines().skip(1) {
                    if let Some((hk, hv)) = line.split_once(':') {
                        if hk.trim().eq_ignore_ascii_case("content-length") {
                            if let Ok(cl) = hv.trim().parse::<usize>() {
                                expected_total = Some(body_offset + cl);
                            }
                        }
                    }
                }
            }
        }

        if let Some(total) = expected_total {
            if raw.len() >= total {
                raw.truncate(total);
                break;
            }
        }
    }

    let Some(body_start) = header_end_idx else {
        return Err("Invalid HTTP response from local engine".to_string());
    };

    let head_str = String::from_utf8_lossy(&raw[..body_start - 4]);
    let mut lines = head_str.lines();
    let status_line = lines.next().unwrap_or("");
    let status = status_line
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(502);

    let mut resp_headers = HashMap::new();
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            resp_headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
    }

    let body_slice = &raw[body_start..];
    let decoded_bytes = if resp_headers
        .get("transfer-encoding")
        .map(|v| v.to_ascii_lowercase().contains("chunked"))
        .unwrap_or(false)
    {
        decode_chunked_body(body_slice)
    } else {
        body_slice.to_vec()
    };

    Ok(EngineFetchResponse {
        status,
        headers: resp_headers,
        body: String::from_utf8_lossy(&decoded_bytes).into_owned(),
    })
}

#[tauri::command]
fn get_host_platform() -> &'static str {
    std::env::consts::OS
}

#[tauri::command]
fn window_control(window: tauri::WebviewWindow, action: String) {
    match action.as_str() {
        "minimize" => {
            let _ = window.minimize();
        }
        "toggle_maximize" => {
            if window.is_maximized().unwrap_or(false) {
                let _ = window.unmaximize();
            } else {
                let _ = window.maximize();
            }
        }
        "close" => {
            let handle = window.app_handle().clone();
            record_live_window_size(&handle, true);
            shutdown_engine(&handle);
            handle.exit(0);
        }
        _ => {}
    }
}

#[tauri::command]
fn get_engine_api_base(state: tauri::State<'_, EngineState>) -> String {
    format!("http://127.0.0.1:{}", current_port(&state))
}

#[tauri::command]
fn get_engine_url(state: tauri::State<'_, EngineState>) -> String {
    format!("http://127.0.0.1:{}/desktop", current_port(&state))
}

#[tauri::command]
fn check_engine_ready(state: tauri::State<'_, EngineState>) -> bool {
    is_port_listening(current_port(&state), 45)
}

#[tauri::command]
fn get_engine_status(state: tauri::State<'_, EngineState>) -> EngineStatusPayload {
    build_engine_status(&state)
}

#[tauri::command]
async fn restart_engine(app_handle: tauri::AppHandle) -> Result<EngineStatusPayload, String> {
    tauri::async_runtime::spawn_blocking(move || {
        shutdown_engine(&app_handle);
        let state = app_handle
            .try_state::<EngineState>()
            .ok_or_else(|| "Engine state unavailable".to_string())?;

        let prev_port = current_port(&state);
        let next_port = pick_free_port(prev_port);
        if let Ok(mut p) = state.port.lock() {
            *p = next_port;
        }

        let (child, stdin_handle, spawn_err) = spawn_local_engine(
            next_port,
            &state.data_dir,
            &state.config_dir,
            &state.log_path,
        );
        if let Ok(mut cg) = state.child.lock() {
            *cg = child;
        }
        if let Ok(mut sg) = state.stdin_guard.lock() {
            *sg = stdin_handle;
        }
        if let Ok(mut eg) = state.last_spawn_error.lock() {
            *eg = spawn_err;
        }

        for _ in 0..8 {
            if is_port_listening(next_port, 50) {
                break;
            }
            std::thread::sleep(Duration::from_millis(75));
        }

        Ok::<EngineStatusPayload, String>(build_engine_status(&state))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn engine_fetch(
    state: tauri::State<'_, EngineState>,
    path: String,
    method: Option<String>,
    headers: Option<HashMap<String, String>>,
    body: Option<String>,
) -> Result<EngineFetchResponse, String> {
    let port = current_port(&state);
    tauri::async_runtime::spawn_blocking(move || {
        perform_loopback_http(port, path, method, headers, body)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn main() {
    let initial_port = pick_free_port(18092);

    let app = tauri::Builder::default()
        .setup(move |app| {
            let base_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("briefbox"));
            let data_dir = base_dir.join("data");
            let config_dir = base_dir.join("config");
            let logs_dir = base_dir.join("logs");
            let _ = fs::create_dir_all(&data_dir);
            let _ = fs::create_dir_all(&config_dir);
            let _ = fs::create_dir_all(&logs_dir);
            let log_path = logs_dir.join("engine.log");
            let window_state_path = config_dir.join("window-state.json");

            let mut initial_size = load_saved_window_size(&window_state_path).unwrap_or(
                SavedWindowSize {
                    width: DEFAULT_WIN_WIDTH,
                    height: DEFAULT_WIN_HEIGHT,
                },
            );

            if let Some(main_win) = app.get_webview_window("main") {
                #[cfg(target_os = "windows")]
                {
                    let _ = main_win.set_decorations(false);
                }
                initial_size = clamp_size_to_monitor(&main_win, initial_size);
                let _ = main_win.set_size(tauri::Size::Logical(tauri::LogicalSize::new(
                    initial_size.width,
                    initial_size.height,
                )));
                let _ = main_win.center();
                let _ = main_win.show();
                let _ = main_win.set_focus();
            }

            let (child, stdin_handle, spawn_err) =
                spawn_local_engine(initial_port, &data_dir, &config_dir, &log_path);
            app.manage(EngineState {
                port: Mutex::new(initial_port),
                data_dir,
                config_dir,
                log_path,
                window_state_path,
                last_window_size: Mutex::new(initial_size),
                child: Mutex::new(child),
                stdin_guard: Mutex::new(stdin_handle),
                last_spawn_error: Mutex::new(spawn_err),
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                tauri::WindowEvent::Resized(_) => {
                    record_live_window_size(window.app_handle(), false);
                }
                tauri::WindowEvent::Focused(false) => {
                    record_live_window_size(window.app_handle(), true);
                }
                tauri::WindowEvent::CloseRequested { .. } => {
                    let handle = window.app_handle().clone();
                    record_live_window_size(&handle, true);
                    shutdown_engine(&handle);
                    handle.exit(0);
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_host_platform,
            window_control,
            get_engine_api_base,
            get_engine_url,
            check_engine_ready,
            get_engine_status,
            restart_engine,
            engine_fetch
        ])
        .build(tauri::generate_context!())
        .expect("error while building BriefBox desktop application");

    app.run(|app_handle, event| {
        if matches!(
            event,
            tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit
        ) {
            record_live_window_size(app_handle, true);
            shutdown_engine(app_handle);
        }
    });
}
