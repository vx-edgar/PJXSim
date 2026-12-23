// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
  // Windows: WebView2 draws the 3D view in its own msedgewebview2.exe, which Windows puts on the built-in
  // graphics chip of a two-GPU laptop whatever is chosen for PJX Sim.exe. These flags send it to the fast GPU
  // (and skip Chromium's GPU blocklist). Set for the whole process so the Home and main windows match, as
  // WebView2 requires; wry's own defaults are repeated because this value replaces them. A value the user set wins.
  if cfg!(windows) && std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_none() {
    // SAFETY: first line of main, before any other thread exists.
    unsafe {
      std::env::set_var(
        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
        "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --force_high_performance_gpu --ignore-gpu-blocklist",
      );
    }
  }
  pjx_sim_lib::run();
}
