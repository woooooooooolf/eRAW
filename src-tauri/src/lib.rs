mod analysis;
mod cli;
mod commands;
mod console;
mod file_list;
mod raw;
mod update_check;
mod white_balance;

use commands::{
    AppState, analyze_raw_image, calculate_raw_display_range, cancel_raw_analysis,
    cancel_raw_capture, cancel_raw_display_range, cancel_raw_export, cancel_raw_white_balance,
    close_document, estimate_raw_white_balance, export_document, inspect_raw_pixels, open_document,
    open_project_repository, open_update_target, render_raw_tile, sample_raw_pixel, save_png,
    update_descriptor,
};
use serde::Serialize;
use std::{
    io::{self, Write},
    sync::Mutex,
};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct StartupDocument {
    paths: Vec<String>,
    document: commands::DocumentInfo,
    frame: u64,
    mode: raw::DisplayMode,
    view: String,
    processing: raw::ProcessingSettings,
}

#[derive(Default)]
struct StartupState(Mutex<Option<StartupDocument>>);

// One native UI-language snapshot per process, shared by all WebViews.
struct SystemUiLanguages(Vec<String>);

#[tauri::command]
fn get_system_ui_languages(state: tauri::State<'_, SystemUiLanguages>) -> Vec<String> {
    state.0.clone()
}

#[tauri::command]
fn take_startup_document(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, StartupState>,
) -> Result<Option<StartupDocument>, commands::CommandError> {
    if window.label() != "main" {
        return Ok(None);
    }
    state
        .0
        .lock()
        .map(|mut value| value.take())
        .map_err(|_| commands::CommandError::new("document_session_poisoned"))
}

fn print_output(message: &str, error: bool) {
    // A missing/broken caller pipe must not panic or prevent the viewer from opening.
    if error {
        let _ = io::stderr().lock().write_all(message.as_bytes());
    } else {
        let _ = io::stdout().lock().write_all(message.as_bytes());
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    if !args.is_empty() {
        console::attach();
    }
    let action = match cli::parse(args) {
        Ok(value) => value,
        Err(error) => {
            print_output(&error.report(), true);
            std::process::exit(error.exit_code);
        }
    };
    let app_state = AppState::default();
    let mut startup = None;
    match action {
        cli::Action::Help => {
            print_output(cli::HELP, false);
            return;
        }
        cli::Action::Skill => {
            print_output(cli::SKILL, false);
            return;
        }
        cli::Action::Version => {
            print_output(&format!("eRAW {}\n", env!("CARGO_PKG_VERSION")), false);
            return;
        }
        cli::Action::Gui => {}
        cli::Action::Open(options) => {
            if options.check {
                let mut failed = false;
                for (index, path) in options.paths.iter().enumerate() {
                    let mut current = options.clone();
                    current.paths = vec![path.clone()];
                    if index > 0 {
                        current.frame = 0;
                    }
                    match cli::preflight(&current) {
                        Ok(prepared) => {
                            print_output(&cli::preflight_report(&prepared.info(), &current), false)
                        }
                        Err(error) => {
                            print_output(&error.report(), true);
                            failed = true;
                        }
                    }
                }
                if failed {
                    std::process::exit(3);
                }
                return;
            }
            let paths = match cli::resolved_paths(&options) {
                Ok(paths) => paths,
                Err(error) => {
                    print_output(&error.report(), true);
                    std::process::exit(error.exit_code);
                }
            };
            let prepared = match cli::preflight(&options) {
                Ok(value) => value,
                Err(error) => {
                    print_output(&error.report(), true);
                    std::process::exit(error.exit_code);
                }
            };
            print_output(&cli::preflight_report(&prepared.info(), &options), false);
            let document = match app_state.install_prepared(prepared) {
                Ok(value) => value,
                Err(_) => {
                    print_output("eRAW: cannot initialize the document session.\n", true);
                    std::process::exit(1);
                }
            };
            startup = Some(StartupDocument {
                paths,
                document,
                frame: options.frame,
                mode: options.mode,
                view: options.view,
                processing: options.processing,
            });
        }
    }
    tauri::Builder::default()
        .manage(SystemUiLanguages(sys_locale::get_locales().collect()))
        .manage(app_state)
        .manage(StartupState(Mutex::new(startup)))
        .manage(update_check::UpdateCheckState::default())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build())
        .invoke_handler(tauri::generate_handler![
            get_system_ui_languages,
            file_list::get_file_list_metadata,
            take_startup_document,
            open_project_repository,
            update_check::check_for_updates,
            open_update_target,
            open_document,
            update_descriptor,
            close_document,
            render_raw_tile,
            cancel_raw_capture,
            inspect_raw_pixels,
            analyze_raw_image,
            cancel_raw_analysis,
            calculate_raw_display_range,
            cancel_raw_display_range,
            estimate_raw_white_balance,
            cancel_raw_white_balance,
            cancel_raw_export,
            sample_raw_pixel,
            export_document,
            save_png,
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|_| {
            #[cfg(target_os = "linux")]
            print_output("eRAW: viewer startup failed.\n  Check GTK/WebKitGTK, the desktop session, and graphics support.\n", true);
            #[cfg(not(target_os = "linux"))]
            print_output("eRAW: viewer startup failed.\n  Check WebView2, the desktop session, and graphics support.\n", true);
            std::process::exit(1);
        });
}
