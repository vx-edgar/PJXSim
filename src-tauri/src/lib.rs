// The desktop shell: one window running the same web app as dist/, plus native file dialogs.
mod google;
mod ndi;

use std::path::PathBuf;
use std::sync::Mutex;
#[cfg(target_os = "macos")]
use tauri::Manager;
use tauri_plugin_fs::FsExt;
use tauri_plugin_opener::OpenerExt;

// Project files double-clicked in Finder / Explorer, waiting for the page to take them. Windows and Linux pass the
// path to a new copy of the app; a Mac tells the running one (RunEvent::Opened), maybe before the page has loaded.
#[derive(Default)]
struct Opened(Mutex<Vec<PathBuf>>);

#[derive(serde::Serialize)]
struct OpenedFile { name: String, path: PathBuf, text: Option<String>, error: Option<String> }

fn is_project(p: &std::path::Path) -> bool {
  p.extension().is_some_and(|e| e.eq_ignore_ascii_case("pjx"))
}

#[tauri::command]
async fn take_opened(app: tauri::AppHandle, opened: tauri::State<'_, Opened>) -> Result<Vec<OpenedFile>, ()> {
  let paths = std::mem::take(&mut *opened.0.lock().unwrap());
  Ok(paths.into_iter().map(|p| {
    let name = p.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let _ = app.fs_scope().allow_file(&p); // so Save can write back to it, as for a file picked in a dialog
    match std::fs::read_to_string(&p) {
      Ok(text) => OpenedFile { name, path: p, text: Some(text), error: None },
      Err(e) => OpenedFile { name, path: p, text: None, error: Some(e.to_string()) },
    }
  }).collect())
}

// Save: the new file is complete on the disk, beside the old one, before it takes its place. A crash or a full disk
// half way leaves the old file as it was. Only files picked in the app, as with the fs plugin's own write.
fn replace_file(path: &std::path::Path, data: &[u8]) -> std::io::Result<()> {
  use std::io::Write;
  let path = &path.canonicalize().unwrap_or_else(|_| path.to_path_buf()); // a link stays a link
  let mut name = path.file_name().unwrap_or_default().to_os_string();
  name.push(".saving");
  let beside = path.with_file_name(name);
  let Ok(mut file) = std::fs::File::create(&beside) else { return std::fs::write(path, data) }; // a folder where only this file may be written
  let done = file.write_all(data).and_then(|_| file.sync_all()).and_then(|_| {
    drop(file); // Windows moves no open file
    if let Ok(old) = std::fs::metadata(path) { let _ = std::fs::set_permissions(&beside, old.permissions()); }
    std::fs::rename(&beside, path)
  });
  if done.is_err() { let _ = std::fs::remove_file(&beside); }
  done
}

#[tauri::command]
async fn save_file(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
  let tauri::ipc::InvokeBody::Raw(data) = request.body() else { return Err("nothing to save".into()) };
  let path: PathBuf = request.headers().get("path").and_then(|h| serde_json::from_slice(h.as_bytes()).ok()).ok_or("no path")?;
  if !app.fs_scope().is_allowed(&path) { return Err("this file was not picked in PJxSim".into()) }
  replace_file(&path, data).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
  #[test]
  fn a_save_replaces_the_file_and_leaves_nothing_beside_it() {
    let dir = std::env::temp_dir().join(format!("pjx-save-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("Show.pjx");
    for text in ["first, longer", "second"] {
      super::replace_file(&file, text.as_bytes()).unwrap();
      assert_eq!(std::fs::read_to_string(&file).unwrap(), text);
    }
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
    std::fs::create_dir(dir.join("Full.pjx.saving")).unwrap(); // no room for the file beside it: written as before
    super::replace_file(&dir.join("Full.pjx"), b"x").unwrap();
    assert_eq!(std::fs::read(dir.join("Full.pjx")).unwrap(), b"x");
    std::fs::remove_dir_all(&dir).unwrap();
  }
}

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
    .plugin(tauri_plugin_persisted_scope::init()) // after fs: files picked before stay writable after a restart, so Save need not ask again
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_process::init())
    .plugin(tauri_plugin_updater::Builder::new().build()) // Settings → Update: signed builds from this repo's public releases
    .manage(Opened(Mutex::new(std::env::args_os().skip(1).map(PathBuf::from).filter(|p| is_project(p)).collect())))
    .invoke_handler(tauri::generate_handler![open_report, take_opened, save_file, google::google_sign_in, google::google_kept, google::google_keep, ndi::ndi_sources, ndi::ndi_frame])
    .build(tauri::generate_context!())
    .expect("error while starting PJxSim")
    .run(|_app, _event| {
      #[cfg(target_os = "macos")]
      if let tauri::RunEvent::Opened { urls } = _event {
        use tauri::Emitter;
        let files = urls.iter().filter_map(|u| u.to_file_path().ok()).filter(|p| is_project(p));
        _app.state::<Opened>().0.lock().unwrap().extend(files);
        let _ = _app.emit_to("main", "file:opened", ());
      }
    });
}
