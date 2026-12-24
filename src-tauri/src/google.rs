// The two parts of the Google sign-in a web page can't do: taking the browser's answer on 127.0.0.1, and keeping the
// long-lived key in the Mac Keychain / Windows Credential Manager. Everything else is in src/drive/auth.ts.
use std::io::{ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::{Duration, Instant};
use tauri_plugin_opener::OpenerExt;

#[derive(serde::Serialize)]
pub struct Answer { query: String, redirect: String }

const DONE: &str = "<!DOCTYPE html><meta charset=utf-8><title>PJX Sim</title><body style='background:#161616;color:#e4e4e4;font:18px system-ui;display:grid;place-items:center;height:90vh'><p>Done. You can close this tab and go back to PJX Sim.</p>";

// The query of Google's answer ("GET /?state=…&code=… HTTP/1.1"); None for anything else, such as the browser asking for an icon.
fn query_of(request: &str) -> Option<String> {
  let path = request.lines().next()?.strip_prefix("GET /?")?.split(' ').next()?;
  (path.contains("state=") && (path.contains("code=") || path.contains("error="))).then(|| path.to_string())
}

fn answer(mut s: TcpStream) -> Option<String> {
  s.set_nonblocking(false).ok()?;
  s.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
  let (mut got, mut buf) = (Vec::new(), [0u8; 4096]);
  while !got.windows(4).any(|w| w == b"\r\n\r\n") && got.len() < 32_768 {
    match s.read(&mut buf) { Ok(0) | Err(_) => break, Ok(n) => got.extend_from_slice(&buf[..n]) }
  }
  let query = query_of(&String::from_utf8_lossy(&got));
  let (status, body) = if query.is_some() { ("200 OK", DONE) } else { ("404 Not Found", "") };
  let _ = write!(s, "HTTP/1.1 {status}\r\nContent-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
  query
}

fn wait(l: &TcpListener, limit: Duration) -> Result<String, String> {
  l.set_nonblocking(true).map_err(|e| e.to_string())?;
  let end = Instant::now() + limit;
  while Instant::now() < end {
    match l.accept() {
      Ok((s, _)) => if let Some(q) = answer(s) { return Ok(q) },
      Err(e) if e.kind() == ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(100)),
      Err(e) => return Err(e.to_string()),
    }
  }
  Err("Google sign-in took too long. Try again".into())
}

#[tauri::command]
pub async fn google_sign_in(app: tauri::AppHandle, url: String) -> Result<Answer, String> {
  if !url.starts_with("https://accounts.google.com/") { return Err("Not a Google address".into()); }
  let l = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
  let port = l.local_addr().map_err(|e| e.to_string())?.port();
  app.opener().open_url(format!("{url}&redirect_uri=http%3A%2F%2F127.0.0.1%3A{port}"), None::<&str>).map_err(|e| e.to_string())?;
  let query = tauri::async_runtime::spawn_blocking(move || wait(&l, Duration::from_secs(300))).await.map_err(|e| e.to_string())??;
  Ok(Answer { query, redirect: format!("http://127.0.0.1:{port}") })
}

fn entry() -> Result<keyring::Entry, String> { keyring::Entry::new("app.pjxsim.desktop", "google-drive").map_err(|e| e.to_string()) }

#[tauri::command]
pub async fn google_kept() -> Result<Option<String>, String> {
  match entry()?.get_password() { Ok(s) => Ok(Some(s)), Err(keyring::Error::NoEntry) => Ok(None), Err(e) => Err(e.to_string()) }
}

#[tauri::command]
pub async fn google_keep(secret: Option<String>) -> Result<(), String> {
  let e = entry()?;
  match secret {
    Some(s) => e.set_password(&s).map_err(|e| e.to_string()),
    None => match e.delete_credential() { Ok(()) | Err(keyring::Error::NoEntry) => Ok(()), Err(e) => Err(e.to_string()) },
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn takes_googles_answer_and_ignores_the_rest() {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let at = l.local_addr().unwrap();
    let ask = move |path: &str| {
      let mut s = TcpStream::connect(at).unwrap();
      write!(s, "GET {path} HTTP/1.1\r\nHost: x\r\n\r\n").unwrap();
      let mut out = String::new();
      let _ = s.read_to_string(&mut out);
      out
    };
    let browser = std::thread::spawn(move || (ask("/favicon.ico"), ask("/?state=a&code=4%2Fb&scope=x")));
    assert_eq!(wait(&l, Duration::from_secs(5)).unwrap(), "state=a&code=4%2Fb&scope=x");
    let (icon, done) = browser.join().unwrap();
    assert!(icon.starts_with("HTTP/1.1 404") && done.starts_with("HTTP/1.1 200") && done.contains("go back to PJX Sim"));
  }

  #[test]
  fn gives_up() {
    assert!(wait(&TcpListener::bind("127.0.0.1:0").unwrap(), Duration::from_millis(150)).is_err());
  }
}
