// NDI sources on the network, as pictures for the page. The NDI library itself is not part of this app: it is looked
// up on the computer (NDI Tools or the NDI runtime install it). NDI® is a registered trademark of Vizrt NDI AB.
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use grafton_ndi::{Finder, FinderOptions, Ndi, PixelFormat, Receiver, ReceiverColorFormat, ReceiverOptions, RuntimeOptions, Source};

const HEAD: usize = 12; // width, height, number of the picture, each a little-endian u32; then RGBA
const WIDEST: u32 = 1920; // shortcut: a wider source is thinned by whole steps (4K shows as 1920); send it whole if the page can keep up
const FORGET: Duration = Duration::from_secs(5); // nobody asked for a picture this long: stop receiving

#[derive(Default)]
struct Latest { number: u32, bytes: Arc<Vec<u8>>, error: Option<String> }
struct Feed { latest: Mutex<Latest>, arrived: Condvar, asked: Mutex<Instant> }
struct Hub { ndi: Ndi, finder: Finder, feeds: HashMap<String, Arc<Feed>> }
static HUB: Mutex<Option<Hub>> = Mutex::new(None);

// Where the installers put the library, for when the usual search misses it. On a Mac only the NDI runtime puts it in a shared
// place; NDI Tools keeps it inside its own apps. On Windows both set NDI_RUNTIME_DIR_V6, which an app that was already open doesn't see.
const PLACES: &[&str] = if cfg!(target_os = "macos") {
  &["/usr/local/lib/libndi.dylib", "/Library/NDI SDK for Apple/lib/macOS/libndi.dylib", "/Applications/NDI Scan Converter.app/Contents/Frameworks/libndi.dylib"]
} else if cfg!(windows) {
  &[r"C:\Program Files\NDI\NDI 6 Tools\Runtime\Processing.NDI.Lib.x64.dll", r"C:\Program Files\NDI\NDI 6 Runtime\v6\Processing.NDI.Lib.x64.dll"]
} else { &[] };

fn start() -> grafton_ndi::Result<Ndi> {
  Ndi::new().or_else(|e| PLACES.iter().filter(|p| Path::new(p).exists()).find_map(|p| Ndi::with_options(&RuntimeOptions::new().library_path(p)).ok()).ok_or(e))
}

fn with_hub<T>(work: impl FnOnce(&mut Hub) -> Result<T, String>) -> Result<T, String> {
  let mut hub = HUB.lock().unwrap_or_else(|e| e.into_inner());
  if hub.is_none() {
    let ndi = start().map_err(|e| format!("no-ndi: {e}"))?;
    let finder = Finder::new(&ndi, &FinderOptions::new()).map_err(|e| e.to_string())?;
    *hub = Some(Hub { ndi, finder, feeds: HashMap::new() });
  }
  work(hub.as_mut().unwrap())
}

// The names of the sources seen so far; the list fills over a second or two, so the page asks again.
pub fn sources() -> Result<Vec<String>, String> {
  with_hub(|h| h.finder.current_sources().map(|l| l.iter().map(|s| s.name().to_owned()).collect()).map_err(|e| e.to_string()))
}

// The newest picture of a source after number `after`, or nothing when none came in a quarter of a second.
pub fn frame(name: &str, after: u32) -> Result<Arc<Vec<u8>>, String> {
  let feed = with_hub(|h| {
    if let Some(f) = h.feeds.get(name) { return Ok(f.clone()); }
    let source = Source::new(name).map_err(|e| e.to_string())?;
    let receiver = Receiver::new(&h.ndi, &ReceiverOptions::new(source).color_format(ReceiverColorFormat::RgbxRgba).allow_video_fields(false).name("PJxSim")).map_err(|e| e.to_string())?;
    let feed = Arc::new(Feed { latest: Mutex::default(), arrived: Condvar::new(), asked: Mutex::new(Instant::now()) });
    h.feeds.insert(name.to_owned(), feed.clone());
    let (name, f) = (name.to_owned(), feed.clone());
    std::thread::spawn(move || {
      receive(&receiver, &f);
      let _ = with_hub(|h| { h.feeds.remove(&name); Ok(()) });
    });
    Ok(feed)
  })?;
  *feed.asked.lock().unwrap() = Instant::now();
  let latest = feed.latest.lock().unwrap();
  let (latest, _) = feed.arrived.wait_timeout_while(latest, Duration::from_millis(250), |l| (l.number == after || l.number == 0) && l.error.is_none()).unwrap();
  if let Some(e) = &latest.error { return Err(e.clone()); }
  Ok(if latest.number == after { Arc::default() } else { latest.bytes.clone() })
}

fn receive(receiver: &Receiver, feed: &Feed) {
  let mut number = 0;
  while feed.asked.lock().unwrap().elapsed() < FORGET {
    match receiver.capture_video_ref(Duration::from_millis(500)) {
      Ok(Some(v)) => {
        let Some(plane) = v.plane(0) else { continue };
        let Some(bytes) = picture(|y| plane.row(y), v.width(), v.height(), v.pixel_format() == PixelFormat::Rgba, number + 1) else { continue };
        number += 1;
        *feed.latest.lock().unwrap() = Latest { number, bytes: Arc::new(bytes), error: None };
        feed.arrived.notify_all();
      }
      Ok(None) => {} // the source is quiet or gone: NDI connects again by itself when it returns
      Err(e) => { feed.latest.lock().unwrap().error = Some(e.to_string()); feed.arrived.notify_all(); return; }
    }
  }
}

// Header + tight RGBA, never see-through: over a see-through part the projector sends black.
fn picture<'a>(row: impl Fn(usize) -> Option<&'a [u8]>, w: u32, h: u32, alpha: bool, number: u32) -> Option<Vec<u8>> {
  let step = w.div_ceil(WIDEST).max(1);
  let (tw, th) = (w / step, h / step);
  let mut out = Vec::with_capacity(HEAD + (tw * th * 4) as usize);
  for n in [tw, th, number] { out.extend_from_slice(&n.to_le_bytes()); }
  for y in 0..th as usize {
    for p in row(y * step as usize)?.chunks_exact(4).step_by(step as usize).take(tw as usize) {
      let a = if alpha { p[3] as u16 } else { 255 };
      out.extend_from_slice(&if a == 255 { [p[0], p[1], p[2], 255] } else { [(p[0] as u16 * a / 255) as u8, (p[1] as u16 * a / 255) as u8, (p[2] as u16 * a / 255) as u8, 255] });
    }
  }
  Some(out)
}

#[tauri::command]
pub async fn ndi_sources() -> Result<Vec<String>, String> {
  tauri::async_runtime::spawn_blocking(sources).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ndi_frame(name: String, after: u32) -> Result<tauri::ipc::Response, String> {
  let bytes = tauri::async_runtime::spawn_blocking(move || frame(&name, after)).await.map_err(|e| e.to_string())??;
  Ok(tauri::ipc::Response::new(bytes.to_vec()))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn pictures_are_tight_opaque_and_at_most_1920_wide() {
    let data = [[200, 100, 50, 128, 1, 2, 3, 0], [10, 20, 30, 255, 40, 50, 60, 255]]; // the first pixel is half see-through
    let row = |y: usize| data.get(y).map(|r| &r[..]);
    assert_eq!(picture(row, 2, 2, true, 7).unwrap(), [2, 0, 0, 0, 2, 0, 0, 0, 7, 0, 0, 0, 100, 50, 25, 255, 0, 0, 0, 255, 10, 20, 30, 255, 40, 50, 60, 255]);
    assert_eq!(&picture(row, 2, 2, false, 7).unwrap()[12..20], [200, 100, 50, 255, 1, 2, 3, 255]);
    let wide = vec![0; 3840 * 4];
    assert_eq!(picture(|_| Some(&wide), 3840, 2160, false, 1).unwrap().len(), HEAD + 1920 * 1080 * 4);
    assert!(picture(row, 2, 3, true, 1).is_none()); // cut short
  }

  // The whole way from the library to the page's bytes, with a stand-in library (tests/fake-ndi.c): cc -shared builds it.
  #[test]
  #[cfg(target_os = "linux")]
  fn receives_from_a_library_and_stops_when_nobody_asks() {
    let dir = std::env::temp_dir().join("pjx-fake-ndi");
    std::fs::create_dir_all(&dir).unwrap();
    assert!(sources().unwrap_err().starts_with("no-ndi:")); // none installed: told apart, and tried again next time
    let built = std::process::Command::new("cc").args(["-shared", "-fPIC", "-w", "-o"]).arg(dir.join("libndi.so.6")).arg(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fake-ndi.c")).status().unwrap();
    assert!(built.success());
    unsafe { std::env::set_var("NDI_RUNTIME_DIR_V6", &dir) };
    assert_eq!(sources().unwrap(), ["TEST (Bars)"]);
    let word = |b: &[u8], i: usize| u32::from_le_bytes(b[i * 4..][..4].try_into().unwrap());
    let mut after = 0;
    for _ in 0..5 {
      let b = frame("TEST (Bars)", after).unwrap();
      assert_eq!((word(&b, 0), word(&b, 1), b.len()), (6, 4, 12 + 6 * 4 * 4));
      assert!(word(&b, 2) > after);
      assert_eq!(b[12 + (6 * 3 + 5) * 4..][1..], [5, 3, 255]); // the last pixel: the padding of each row is gone
      after = word(&b, 2);
    }
    assert_eq!(HUB.lock().unwrap().as_ref().unwrap().feeds.len(), 1);
    std::thread::sleep(FORGET + Duration::from_secs(1));
    assert_eq!(HUB.lock().unwrap().as_ref().unwrap().feeds.len(), 0);
  }
}
