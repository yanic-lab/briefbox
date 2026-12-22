#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use tauri::Manager;

struct EngineState {
    port: u16,
    child: Mutex<Option<Child>>,
    stdin_guard: Mutex<Option<ChildStdin>>,
}

fn pick_free_port() -> u16 {
    if let Ok(listener) = TcpListener::bind("127.0.0.1:18092") {
        if let Ok(addr) = listener.local_addr() {
            return addr.port();
        }
    }
    TcpListener::bind("127.0.0.1:0")
        .and_then(|listener| listener.local_addr())
        .map(|addr| addr.port())
        .unwrap_or(18092)
}

fn configure_command_env(cmd: &mut Command, port: u16, data_dir: &Path, config_dir: &Path) {
    cmd.env("EDITION", "desktop")
        .env("PORT", port.to_string())
        .env("DATA_DIR", data_dir)
        .env("CONFIG_DIR", config_dir)
        .env("BRIEFBOX_PARENT_PID", std::process::id().to_string())
        .env("PYTHONUNBUFFERED", "1")
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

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

fn spawn_local_engine(
    port: u16,
    data_dir: &Path,
    config_dir: &Path,
) -> (Option<Child>, Option<ChildStdin>) {
    if let Some(sidecar) = resolve_bundled_sidecar() {
        let mut cmd = Command::new(sidecar);
        configure_command_env(&mut cmd, port, data_dir, config_dir);
        if let Ok(mut child) = cmd.spawn() {
            let stdin_handle = child.stdin.take();
            return (Some(child), stdin_handle);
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
        for py in py_candidates {
            let mut cmd = Command::new(py);
            cmd.arg("-u").arg(&dev_script);
            configure_command_env(&mut cmd, port, data_dir, config_dir);
            if let Ok(mut child) = cmd.spawn() {
                let stdin_handle = child.stdin.take();
                return (Some(child), stdin_handle);
            }
        }
    }

    (None, None)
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
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

#[tauri::command]
fn get_engine_api_base(state: tauri::State<'_, EngineState>) -> String {
    format!("http://127.0.0.1:{}", state.port)
}

#[tauri::command]
fn get_engine_url(state: tauri::State<'_, EngineState>) -> String {
    format!("http://127.0.0.1:{}/desktop", state.port)
}

#[tauri::command]
fn check_engine_ready(state: tauri::State<'_, EngineState>) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], state.port));
    TcpStream::connect_timeout(&addr, Duration::from_millis(45)).is_ok()
}

fn main() {
    let port = pick_free_port();

    let app = tauri::Builder::default()
        .setup(move |app| {
            let base_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("briefbox"));
            let data_dir = base_dir.join("data");
            let config_dir = base_dir.join("config");
            let _ = std::fs::create_dir_all(&data_dir);
            let _ = std::fs::create_dir_all(&config_dir);

            let (child, stdin_handle) = spawn_local_engine(port, &data_dir, &config_dir);
            app.manage(EngineState {
                port,
                child: Mutex::new(child),
                stdin_guard: Mutex::new(stdin_handle),
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::CloseRequested { .. }) && window.label() == "main"
            {
                let handle = window.app_handle().clone();
                shutdown_engine(&handle);
                handle.exit(0);
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_engine_api_base,
            get_engine_url,
            check_engine_ready
        ])
        .build(tauri::generate_context!())
        .expect("error while building BriefBox desktop application");

    app.run(|app_handle, event| {
        if matches!(
            event,
            tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit
        ) {
            shutdown_engine(app_handle);
        }
    });
}
