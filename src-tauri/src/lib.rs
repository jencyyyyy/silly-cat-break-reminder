// Silly Cat Break Reminder — Tauri backend
//
// This replaces the old Electron `main.cjs` / `preload.cjs`. It keeps the
// same feature set: a transparent always-on-top click-through overlay
// window, a system tray with the same menu items, settings persisted to a
// JSON file in the app-data directory, autostart-with-Windows, and periodic
// idle-time polling for the "pause when idle" feature.
//
// Known simplification vs. the Electron version: there is no cross-platform
// sleep/resume ("power-suspend" / "power-resume") event in Tauri today, so
// that piece is not wired up. The idle-time check still causes the timer to
// pause after the machine has been locked/idle for a while, which covers
// most of the same ground.

use serde_json::{json, Value};
use std::fs;
use std::io::Write;
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_autostart::{ManagerExt, MacosLauncher};
use user_idle::UserIdle;

struct AppState {
    is_paused: Mutex<bool>,
}

fn default_settings() -> Value {
    json!({
        "reminderIntervalMinutes": 30,
        "snoozeMinutes": 5,
        "scale": 1.0,
        "enableSound": true,
        "volume": 0.6,
        "pauseWhenIdle": true,
        "startWithWindows": false,
        "isDarkMode": false,
        "firstLaunch": true,
        "customSounds": {},
        "stats": {
            "drinksToday": 0,
            "remindersToday": 0,
            "streakDays": 1,
            "lastDate": chrono::Local::now().format("%a %b %d %Y").to_string(),
        }
    })
}

fn settings_file_path(app: &AppHandle) -> std::path::PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .expect("could not resolve app data dir");
    let _ = fs::create_dir_all(&dir);
    dir.join("settings.json")
}

fn sounds_dir_path(app: &AppHandle) -> std::path::PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .expect("could not resolve app data dir")
        .join("sounds");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn log(app: &AppHandle, message: &str) {
    let dir = app
        .path()
        .app_data_dir()
        .expect("could not resolve app data dir");
    let _ = fs::create_dir_all(&dir);
    let log_path = dir.join("app.log");
    let timestamp = chrono::Local::now().to_rfc3339();
    if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true).open(log_path) {
        let _ = writeln!(file, "[{timestamp}] {message}");
    }
    #[cfg(debug_assertions)]
    println!("[LOG] {message}");
}

// Top-level-only merge, matching the original `{ ...existing, ...incoming }`
// semantics in main.cjs (nested objects like `stats` are replaced wholesale,
// not deep-merged).
fn shallow_merge(base: &Value, patch: &Value) -> Value {
    match (base, patch) {
        (Value::Object(b), Value::Object(p)) => {
            let mut merged = b.clone();
            for (k, v) in p {
                merged.insert(k.clone(), v.clone());
            }
            Value::Object(merged)
        }
        _ => patch.clone(),
    }
}

fn load_stored_settings(app: &AppHandle) -> Value {
    let path = settings_file_path(app);
    match fs::read_to_string(&path) {
        Ok(raw) => match serde_json::from_str::<Value>(&raw) {
            Ok(parsed) => shallow_merge(&default_settings(), &parsed),
            Err(err) => {
                log(app, &format!("Failed to parse settings: {err}"));
                default_settings()
            }
        },
        Err(_) => default_settings(),
    }
}

fn save_stored_settings(app: &AppHandle, incoming: &Value) -> Value {
    let existing = load_stored_settings(app);
    let merged = shallow_merge(&existing, incoming);
    let path = settings_file_path(app);
    match serde_json::to_string_pretty(&merged) {
        Ok(text) => {
            if let Err(err) = fs::write(&path, text) {
                log(app, &format!("Failed to save settings: {err}"));
            } else {
                log(app, "Settings successfully saved to userData");
            }
        }
        Err(err) => log(app, &format!("Failed to serialize settings: {err}")),
    }
    merged
}

#[tauri::command]
fn get_settings(app: AppHandle) -> Value {
    load_stored_settings(&app)
}

#[tauri::command]
fn save_settings(app: AppHandle, settings: Value) -> Value {
    save_stored_settings(&app, &settings)
}

#[tauri::command]
fn save_custom_audio(
    app: AppHandle,
    sound_type: String,
    base64_data: String,
    extension: Option<String>,
) -> Option<String> {
    use base64::{engine::general_purpose::STANDARD, Engine as _};

    let ext = extension.unwrap_or_else(|| "mp3".to_string());
    let file_name = format!(
        "{sound_type}_{}.{ext}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0)
    );
    let target_path = sounds_dir_path(&app).join(file_name);

    match STANDARD.decode(base64_data) {
        Ok(bytes) => match fs::write(&target_path, bytes) {
            Ok(_) => {
                log(&app, &format!("Saved custom audio file at: {}", target_path.display()));
                Some(target_path.to_string_lossy().to_string())
            }
            Err(err) => {
                log(&app, &format!("Failed to save custom audio: {err}"));
                None
            }
        },
        Err(err) => {
            log(&app, &format!("Failed to decode custom audio: {err}"));
            None
        }
    }
}

#[tauri::command]
fn close_app(app: AppHandle) {
    log(&app, "Close app requested");
    app.exit(0);
}

fn open_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
    let _ = app.emit("open-settings", ());
}

fn build_tray_menu(app: &AppHandle, is_paused: bool) -> tauri::Result<Menu<tauri::Wry>> {
    let header = MenuItem::with_id(app, "header", "Silly Cat Break Reminder", false, None::<&str>)?;
    let drink = MenuItem::with_id(app, "drink", "I Got Up (+1)", true, None::<&str>)?;
    let test = MenuItem::with_id(app, "test", "Test Reminder", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
    let pause_label = if is_paused { "Resume Reminders" } else { "Pause Reminders" };
    let toggle_pause = MenuItem::with_id(app, "toggle-pause", pause_label, true, None::<&str>)?;
    let exit = MenuItem::with_id(app, "exit", "Exit", true, None::<&str>)?;
    let sep = || PredefinedMenuItem::separator(app);

    Menu::with_items(
        app,
        &[
            &header,
            &sep()?,
            &drink,
            &test,
            &settings,
            &sep()?,
            &toggle_pause,
            &sep()?,
            &exit,
        ],
    )
}

fn refresh_tray_menu(app: &AppHandle, is_paused: bool) {
    if let Some(tray) = app.tray_by_id("main-tray") {
        if let Ok(menu) = build_tray_menu(app, is_paused) {
            let _ = tray.set_menu(Some(menu));
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            log(app, "Second instance attempted to launch. Bringing main window to front.");
            open_settings(app);
        }))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .manage(AppState {
            is_paused: Mutex::new(false),
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            save_settings,
            save_custom_audio,
            close_app
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            log(&handle, "Application starting...");

            // Apply the stored auto-start-with-Windows preference. The
            // onboarding/settings UI only writes this flag to settings.json;
            // the actual OS registration is applied here at launch, mirroring
            // the original Electron app.whenReady() behaviour.
            let stored = load_stored_settings(&handle);
            let should_autostart = stored
                .get("startWithWindows")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            let autolaunch = handle.autolaunch();
            if should_autostart {
                let _ = autolaunch.enable();
            } else {
                let _ = autolaunch.disable();
            }

            // Overlay window sized to cover the primary display, transparent
            // and click-through except where the frontend explicitly opts
            // back in (see setIgnoreCursorEvents calls from the renderer).
            let monitor_size = handle
                .primary_monitor()
                .ok()
                .flatten()
                .map(|m| *m.size())
                .unwrap_or(PhysicalSize::new(1920, 1080));

            let window = WebviewWindowBuilder::new(&handle, "main", WebviewUrl::App("index.html".into()))
                .title("Silly Cat Break Reminder")
                .transparent(true)
                .decorations(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .resizable(false)
                .shadow(false)
                .visible_on_all_workspaces(true)
                .visible(false)
                .build()?;

            window.set_size(monitor_size)?;
            window.set_position(PhysicalPosition::new(0, 0))?;
            window.show()?;

            // System tray, mirroring the Electron tray menu 1:1.
            let menu = build_tray_menu(&handle, false)?;
            let icon = app.default_window_icon().cloned();
            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .menu(&menu)
                .tooltip("Silly Cat Break Reminder")
                .on_menu_event(|app, event| {
                    let state = app.state::<AppState>();
                    match event.id().as_ref() {
                        "drink" => {
                            let _ = app.emit("action-drink", ());
                        }
                        "test" => {
                            let _ = app.emit("trigger-reminder", Option::<String>::None);
                        }
                        "settings" => open_settings(app),
                        "toggle-pause" => {
                            let mut paused = state.is_paused.lock().unwrap();
                            *paused = !*paused;
                            log(app, &format!("Break reminders {}", if *paused { "paused" } else { "resumed" }));
                            let _ = app.emit("toggle-pause", *paused);
                            refresh_tray_menu(app, *paused);
                        }
                        "exit" => {
                            log(app, "User initiated exit from System Tray");
                            app.exit(0);
                        }
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    }
                    | TrayIconEvent::DoubleClick {
                        button: MouseButton::Left,
                        ..
                    } = event
                    {
                        open_settings(tray.app_handle());
                    }
                });
            if let Some(icon) = icon {
                tray_builder = tray_builder.icon(icon);
            }
            tray_builder.build(app)?;

            // Idle-time polling for the "pause when idle" feature — the
            // closest cross-platform equivalent of Electron's
            // powerMonitor.getSystemIdleTime().
            let idle_handle = handle.clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_secs(2));
                if let Ok(idle) = UserIdle::get_time() {
                    let _ = idle_handle.emit("idle-status", idle.as_seconds());
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the Silly Cat Break Reminder application");
}
