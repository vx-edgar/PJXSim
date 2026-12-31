// The desktop shell: one window running the same web app as dist/, plus native file dialogs.
mod google;
mod ndi;

use std::path::PathBuf;
use std::sync::Mutex;
#[cfg(target_os = "macos")]
use tauri::{menu, Manager};
use tauri_plugin_fs::FsExt;
use tauri_plugin_opener::OpenerExt;

// Project files double-clicked in Finder / Explorer, waiting for the page to take them. Windows and Linux pass the
// path to a new copy of the app; a Mac tells the running one (RunEvent::Opened), maybe before the page has loaded.
#[derive(Default)]
struct Opened(Mutex<Vec<PathBuf>>);

#[derive(serde::Serialize)]
struct OpenedFile { name: String, path: PathBuf }

fn is_project(p: &std::path::Path) -> bool {
  p.extension().is_some_and(|e| e.eq_ignore_ascii_case("pjx"))
}

#[tauri::command]
async fn take_opened(app: tauri::AppHandle, opened: tauri::State<'_, Opened>) -> Result<Vec<OpenedFile>, ()> {
  let paths = std::mem::take(&mut *opened.0.lock().unwrap());
  Ok(paths.into_iter().map(|p| {
    let name = p.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let _ = app.fs_scope().allow_file(&p); // so the page can read it and Save can write back to it, as for a file picked in a dialog
    OpenedFile { name, path: p }
  }).collect())
}

// Save: the pieces of the new file go in one beside the old one, which it replaces when it is complete on the disk. A crash or a
// full disk half way leaves the old file as it was.
fn save_piece(path: &std::path::Path, data: &[u8], first: bool, last: bool) -> std::io::Result<()> {
  use std::{fs, io::Write};
  let path = &path.canonicalize().unwrap_or_else(|_| path.to_path_buf()); // a link stays a link
  let mut name = path.file_name().unwrap_or_default().to_os_string();
  name.push(".saving");
  let beside = path.with_file_name(name);
  if first && fs::File::create(&beside).is_err() { fs::File::create(path)?; } // a folder where only this file may be written: over the old one
  let safe = beside.is_file();
  let to = if safe { &beside } else { path };
  let done = fs::OpenOptions::new().append(true).open(to).and_then(|mut f| { f.write_all(data)?; if last { f.sync_all()?; } Ok(()) }).and_then(|_| {
    if !(safe && last) { return Ok(()) }
    if let Ok(old) = fs::metadata(path) { let _ = fs::set_permissions(&beside, old.permissions()); }
    fs::rename(&beside, path)
  });
  if done.is_err() && safe { let _ = fs::remove_file(&beside); }
  done
}

// Only files picked in the app, as with the fs plugin's own write.
#[tauri::command]
async fn save_file(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
  let tauri::ipc::InvokeBody::Raw(data) = request.body() else { return Err("nothing to save".into()) };
  let header = |name: &str| request.headers().get(name).map(|h| h.as_bytes());
  let path: PathBuf = header("path").and_then(|h| serde_json::from_slice(h).ok()).ok_or("no path")?;
  if !app.fs_scope().is_allowed(&path) { return Err("this file was not picked in PJxSim".into()) }
  save_piece(&path, data, header("first") == Some(b"true"), header("last") == Some(b"true")).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
  use super::save_piece;
  use std::fs;

  #[test]
  fn a_save_replaces_the_file_only_when_it_is_complete() {
    let dir = std::env::temp_dir().join(format!("pjx-save-{}", std::process::id()));
    fs::create_dir_all(&dir).unwrap();
    let file = dir.join("Show.pjx");
    save_piece(&file, b"first, longer", true, true).unwrap();
    save_piece(&file, b"cut off", true, false).unwrap(); // the app stopped here
    assert_eq!(fs::read(&file).unwrap(), b"first, longer");
    save_piece(&file, b"sec", true, false).unwrap();
    save_piece(&file, b"ond", false, true).unwrap();
    assert_eq!(fs::read(&file).unwrap(), b"second");
    assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
    fs::create_dir(dir.join("Full.pjx.saving")).unwrap(); // no room for the file beside it: written as before
    save_piece(&dir.join("Full.pjx"), b"a", true, false).unwrap();
    save_piece(&dir.join("Full.pjx"), b"b", false, true).unwrap();
    assert_eq!(fs::read(dir.join("Full.pjx")).unwrap(), b"ab");
    fs::remove_dir_all(&dir).unwrap();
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

// ⌘Q on a Mac ends the app at once, unseen by the page. So Quit closes the main window instead: src/ui/close-window.ts keeps the last
// edit, ends an upload and lets it close.
#[cfg(target_os = "macos")]
fn with_our_quit(app: &tauri::AppHandle) -> tauri::Result<menu::Menu<tauri::Wry>> {
  let all = menu::Menu::default(app)?;
  if let Some(first) = all.items()?.first().and_then(|m| m.as_submenu()) {
    first.remove_at(first.items()?.len() - 1)?; // Quit is the last one
    first.append(&menu::MenuItem::with_id(app, "quit", "Quit PJxSim", true, Some("Cmd+Q"))?)?;
  }
  Ok(all)
}

// Dragging a number holds the pointer, so it never meets the edge of the screen (src/ui/Stepper.tsx). A Mac's web view asks the app
// first, through a method that wry's delegate does not have, and takes that as a no: this adds it, with yes as the answer.
#[cfg(target_os = "macos")]
fn hold_pointer(view: tauri::webview::PlatformWebview) {
  use objc2::{ffi::class_addMethod, msg_send, runtime::{AnyObject, Bool, Imp, Sel}, sel};
  extern "C-unwind" fn yes(_: &AnyObject, _: Sel, _: &AnyObject, answer: &block2::Block<dyn Fn(Bool)>) { answer.call((Bool::YES,)); }
  type Yes = extern "C-unwind" fn(&AnyObject, Sel, &AnyObject, &block2::Block<dyn Fn(Bool)>);
  // Safe: runs on the main thread with the live web view, and the method has the shape of WebKit's _webViewDidRequestPointerLock:completionHandler:.
  unsafe {
    let view = &*view.inner().cast::<AnyObject>();
    let delegate: *mut AnyObject = msg_send![view, UIDelegate];
    let Some(d) = delegate.as_ref() else { return };
    class_addMethod((d.class() as *const objc2::runtime::AnyClass).cast_mut(), sel!(_webViewDidRequestPointerLock:completionHandler:), std::mem::transmute::<Yes, Imp>(yes), c"v@:@@?".as_ptr());
    let _: () = msg_send![view, setUIDelegate: delegate]; // the web view looks only now which methods there are
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default();
  #[cfg(target_os = "macos")]
  let builder = builder.menu(with_our_quit).on_menu_event(|app, e| if e.id() == "quit" {
    match app.get_webview_window("main") { Some(w) => { let _ = w.close(); } None => app.exit(0) }
  });
  #[cfg(target_os = "macos")]
  let builder = builder.setup(|app| { if let Some(w) = app.get_webview_window("main") { w.with_webview(hold_pointer)?; } Ok(()) });
  builder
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
      if let tauri::RunEvent::Reopen { has_visible_windows: false, .. } = _event { // a click in the Dock while a closed one still uploads
        use tauri::Emitter;
        let _ = _app.emit_to("main", "app:reopen", ());
      }
      #[cfg(target_os = "macos")]
      if let tauri::RunEvent::Opened { urls } = _event {
        use tauri::Emitter;
        let files = urls.iter().filter_map(|u| u.to_file_path().ok()).filter(|p| is_project(p));
        _app.state::<Opened>().0.lock().unwrap().extend(files);
        let _ = _app.emit_to("main", "file:opened", ());
      }
    });
}
