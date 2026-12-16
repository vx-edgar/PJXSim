// The desktop shell: one window running the same web app as dist/, plus native file dialogs.
use tauri_plugin_opener::OpenerExt;

// The report is a printable HTML page. The system webview has no reliable pop-up tab or
// print-to-PDF, so it goes to a temp file and opens in the default browser.
#[tauri::command]
fn open_report(app: tauri::AppHandle, name: String, html: String) -> Result<(), String> {
  let safe: String = name.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).collect();
  let path = std::env::temp_dir().join(format!("{}-report.html", if safe.is_empty() { "pjx" } else { &safe }));
  std::fs::write(&path, html).map_err(|e| e.to_string())?;
  app.opener().open_path(path.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_process::init())
    .plugin(tauri_plugin_updater::Builder::new().build()) // Settings → Update: signed builds from the public PJXSim-releases repo
    .invoke_handler(tauri::generate_handler![open_report])
    .run(tauri::generate_context!())
    .expect("error while starting PJX Sim");
}
