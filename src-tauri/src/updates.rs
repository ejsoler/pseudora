//! Update check and installer download. It asks GitHub for the newest published release and, when it
//! is newer than this build, downloads the installer for this computer to the Downloads folder and
//! checks its SHA-256 (GitHub records one for every release file). The builds are not signed by
//! Apple or Microsoft, so they cannot replace themselves silently: the user opens the installer when
//! it suits them.
//!
//! The page never passes a URL. This module keeps the release it found and downloads only its files,
//! and only from GitHub's own servers.
use std::{
    cmp::Ordering,
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering as AtomicOrdering},
        Mutex,
    },
    time::{Duration, Instant},
};

use futures_util::StreamExt;
use reqwest::{redirect::Policy, Client};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;
use tokio::io::AsyncWriteExt;

const REPO: &str = "ejsoler/pseudora";
const HOSTS: [&str; 3] = ["github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"];

#[derive(Clone, Debug, PartialEq)]
struct Asset {
    name: String,
    size: u64,
    url: String,
    sha256: Option<String>,
}

struct Latest {
    file: Option<Asset>,
}

#[derive(Default)]
pub struct UpdateState {
    latest: Mutex<Option<Latest>>,
    downloaded: Mutex<Option<PathBuf>>,
    cancel: AtomicBool,
    busy: AtomicBool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileInfo {
    name: String,
    size: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    current: String,
    available: bool,
    version: Option<String>,
    url: Option<String>,
    notes: Option<String>,
    published_at: Option<String>,
    file: Option<FileInfo>,
}

#[derive(Serialize, Clone)]
struct Progress {
    got: u64,
    total: u64,
}

/// For trying the flow in development: PSEUDORA_FAKE_VERSION=0.0.1 npm run app:dev
fn current_version(app: &AppHandle) -> String {
    if cfg!(debug_assertions) {
        if let Ok(v) = std::env::var("PSEUDORA_FAKE_VERSION") {
            return v;
        }
    }
    app.package_info().version.to_string()
}

/// Ignores a leading "v" and anything after "-" (pre-release tags are not offered anyway).
fn compare_versions(a: &str, b: &str) -> Ordering {
    let parts = |v: &str| -> Vec<u64> { v.trim_start_matches('v').split('-').next().unwrap_or("").split('.').map(|n| n.parse().unwrap_or(0)).collect() };
    let (x, y) = (parts(a), parts(b));
    for i in 0..x.len().max(y.len()) {
        let (p, q) = (x.get(i).copied().unwrap_or(0), y.get(i).copied().unwrap_or(0));
        if p != q {
            return p.cmp(&q);
        }
    }
    Ordering::Equal
}

/// Only https, and only GitHub's own hosts.
fn trusted(url: &reqwest::Url) -> bool {
    url.scheme() == "https" && url.host_str().map(|h| HOSTS.contains(&h) || h == "api.github.com").unwrap_or(false)
}

fn rpm_based() -> bool {
    fs::read_to_string("/etc/os-release")
        .map(|t| {
            let t = t.to_lowercase();
            ["fedora", "rhel", "suse", "centos"].iter().any(|d| t.contains(d))
        })
        .unwrap_or(false)
}

/// The installer that fits this computer.
fn pick_asset(assets: &[Asset], os: &str, arch: &str, appimage: bool, rpm: bool) -> Option<Asset> {
    let tokens: &[&str] = match arch {
        "x86_64" => &["x86_64", "amd64", "x64"],
        "aarch64" => &["aarch64", "arm64"],
        _ => &[],
    };
    let with = |ext: &str| assets.iter().filter(|a| a.name.to_lowercase().ends_with(ext)).collect::<Vec<_>>();
    let for_arch = |list: Vec<&Asset>| list.into_iter().find(|a| tokens.iter().any(|t| a.name.to_lowercase().contains(t))).cloned();
    match os {
        // One universal disk image runs on Apple Silicon and Intel.
        "macos" => with(".dmg").into_iter().find(|a| a.name.to_lowercase().contains("universal")).cloned().or_else(|| for_arch(with(".dmg"))),
        // The x64 installer also runs on Windows on ARM.
        "windows" => with(".exe").into_iter().find(|a| a.name.to_lowercase().contains("setup")).or_else(|| with(".exe").into_iter().next()).cloned(),
        "linux" => for_arch(with(if appimage { ".appimage" } else if rpm { ".rpm" } else { ".deb" })),
        _ => None,
    }
}

fn client() -> Result<Client, String> {
    let ua = format!("Pseudora/{} (+https://github.com/{REPO})", env!("CARGO_PKG_VERSION"));
    Client::builder()
        .user_agent(ua)
        // Follow redirects only to GitHub's own download servers.
        .redirect(Policy::custom(|attempt| if trusted(attempt.url()) { attempt.follow() } else { attempt.stop() }))
        .build()
        .map_err(|e| e.to_string())
}

fn download_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if cfg!(debug_assertions) {
        if let Ok(d) = std::env::var("PSEUDORA_DOWNLOAD_DIR") {
            return Ok(PathBuf::from(d));
        }
    }
    app.path().download_dir().map_err(|e| format!("Could not find the Downloads folder: {e}"))
}

fn sha256_of(path: &Path) -> Result<String, String> {
    let mut file = fs::File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex(&hasher.finalize()))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// "sha256:abc..." as GitHub records it, to just the hex part.
fn digest_hex(digest: &str) -> Option<String> {
    digest.strip_prefix("sha256:").map(|h| h.to_lowercase())
}

fn parse_assets(release: &Value) -> Vec<Asset> {
    release["assets"]
        .as_array()
        .map(|list| {
            list.iter()
                .filter_map(|a| {
                    Some(Asset {
                        name: a["name"].as_str()?.to_string(),
                        size: a["size"].as_u64().unwrap_or(0),
                        url: a["browser_download_url"].as_str()?.to_string(),
                        sha256: a["digest"].as_str().and_then(digest_hex),
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

#[tauri::command]
pub async fn update_check(app: AppHandle, state: State<'_, UpdateState>) -> Result<UpdateInfo, String> {
    let current = current_version(&app);
    let empty = |current: String| UpdateInfo { current, available: false, version: None, url: None, notes: None, published_at: None, file: None };
    let res = client()?
        .get(format!("https://api.github.com/repos/{REPO}/releases/latest"))
        .header("Accept", "application/vnd.github+json")
        .timeout(Duration::from_secs(15))
        .send()
        .await
        .map_err(|e| format!("Could not reach GitHub ({e})"))?;
    // 404 means there is no published release yet.
    if res.status().as_u16() == 404 {
        *state.latest.lock().unwrap() = None;
        return Ok(empty(current));
    }
    if !res.status().is_success() {
        return Err(format!("GitHub answered {}", res.status().as_u16()));
    }
    let bytes = res.bytes().await.map_err(|e| e.to_string())?;
    let r: Value = serde_json::from_slice(&bytes).map_err(|e| format!("Unexpected answer from GitHub ({e})"))?;
    let version = r["tag_name"].as_str().unwrap_or("").trim_start_matches('v').to_string();
    let available = !r["draft"].as_bool().unwrap_or(false) && !r["prerelease"].as_bool().unwrap_or(false) && !version.is_empty() && compare_versions(&version, &current) == Ordering::Greater;
    let assets = parse_assets(&r);
    let file = pick_asset(&assets, std::env::consts::OS, std::env::consts::ARCH, std::env::var("APPIMAGE").is_ok(), rpm_based());
    let page = r["html_url"].as_str().filter(|u| u.starts_with("https://github.com/")).map(String::from).unwrap_or_else(|| format!("https://github.com/{REPO}/releases"));
    *state.latest.lock().unwrap() = if available { Some(Latest { file: file.clone() }) } else { None };
    Ok(UpdateInfo {
        current,
        available,
        version: Some(version),
        url: Some(page),
        notes: Some(r["body"].as_str().unwrap_or("").chars().take(4000).collect()),
        published_at: r["published_at"].as_str().map(String::from),
        file: file.map(|f| FileInfo { name: f.name, size: f.size }),
    })
}

#[tauri::command]
pub async fn update_download(app: AppHandle, state: State<'_, UpdateState>) -> Result<String, String> {
    let file = state
        .latest
        .lock()
        .unwrap()
        .as_ref()
        .and_then(|l| l.file.clone())
        .ok_or("No installer for this computer in the release")?;
    if state.busy.swap(true, AtomicOrdering::SeqCst) {
        return Err("A download is already running".into());
    }
    let result = fetch_installer(&app, &state, &file).await;
    state.busy.store(false, AtomicOrdering::SeqCst);
    result
}

async fn fetch_installer(app: &AppHandle, state: &UpdateState, file: &Asset) -> Result<String, String> {
    let dir = download_dir(app)?;
    state.cancel.store(false, AtomicOrdering::SeqCst);
    let dest = download_to(file, &dir, &state.cancel, |got, total| {
        let _ = app.emit("update:progress", Progress { got, total });
    })
    .await?;
    *state.downloaded.lock().unwrap() = Some(dest.clone());
    Ok(dest.to_string_lossy().into_owned())
}

/// Downloads `file` into `dir`, checking its SHA-256. Returns the path of the finished file.
/// `progress(got, total)` is called while it downloads; setting `cancel` stops it and removes the partial file.
async fn download_to(file: &Asset, dir: &Path, cancel: &AtomicBool, mut progress: impl FnMut(u64, u64)) -> Result<PathBuf, String> {
    let url = reqwest::Url::parse(&file.url).map_err(|_| "Unexpected download address")?;
    if !trusted(&url) {
        return Err("Unexpected download address".into());
    }
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    // The name comes from GitHub; keep only its last part so it can never point outside the folder.
    let dest = dir.join(Path::new(&file.name).file_name().ok_or("Unexpected file name")?);

    // Already downloaded (and intact)? Do not fetch it twice.
    if dest.exists() && fs::metadata(&dest).map(|m| m.len()).unwrap_or(0) == file.size {
        let ok = match &file.sha256 {
            Some(want) => sha256_of(&dest).map(|h| &h == want).unwrap_or(false),
            None => true,
        };
        if ok {
            return Ok(dest);
        }
    }

    let res = client()?.get(url).send().await.map_err(|e| format!("Download failed ({e})"))?;
    if !res.status().is_success() {
        return Err(format!("Download failed ({})", res.status().as_u16()));
    }
    let total = res.content_length().filter(|n| *n > 0).unwrap_or(file.size);
    let part = PathBuf::from(format!("{}.part", dest.display()));
    let mut out = tokio::fs::File::create(&part).await.map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut got: u64 = 0;
    let mut last = Instant::now() - Duration::from_secs(1);
    let mut stream = res.bytes_stream();
    let fail = |part: &Path, msg: String| -> Result<PathBuf, String> {
        let _ = fs::remove_file(part);
        Err(msg)
    };
    while let Some(chunk) = stream.next().await {
        if cancel.load(AtomicOrdering::SeqCst) {
            drop(out);
            return fail(&part, "Download cancelled".into());
        }
        let chunk = match chunk {
            Ok(c) => c,
            Err(e) => {
                drop(out);
                return fail(&part, format!("Download failed ({e})"));
            }
        };
        hasher.update(&chunk);
        got += chunk.len() as u64;
        if let Err(e) = out.write_all(&chunk).await {
            drop(out);
            return fail(&part, e.to_string());
        }
        if last.elapsed() > Duration::from_millis(250) {
            last = Instant::now();
            progress(got, total);
        }
    }
    if let Err(e) = out.flush().await {
        drop(out);
        return fail(&part, e.to_string());
    }
    drop(out);
    progress(got, total.max(got));
    if let Some(want) = &file.sha256 {
        if &hex(&hasher.finalize()) != want {
            return fail(&part, "The download does not match the release's checksum. Try again.".into());
        }
    }
    fs::rename(&part, &dest).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    if dest.to_string_lossy().to_lowercase().ends_with(".appimage") {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&dest, fs::Permissions::from_mode(0o755));
    }
    Ok(dest)
}

#[tauri::command]
pub fn update_cancel(state: State<'_, UpdateState>) {
    state.cancel.store(true, AtomicOrdering::SeqCst);
}

/// Opens the downloaded installer: a mounted disk image on macOS, the setup program on Windows.
#[tauri::command]
pub fn update_install(app: AppHandle, state: State<'_, UpdateState>, file: String) -> Result<String, String> {
    let known = state.downloaded.lock().unwrap().as_ref().map(|p| p.to_string_lossy() == file).unwrap_or(false);
    if !known {
        return Err("Download the update first".into());
    }
    if cfg!(target_os = "linux") && file.to_lowercase().ends_with(".appimage") {
        app.opener().reveal_item_in_dir(&file).map_err(|e| e.to_string())?;
        return Ok("shown".into());
    }
    app.opener().open_path(&file, None::<&str>).map_err(|e| e.to_string())?;
    // The Windows installer replaces the app's files, which it cannot do while Pseudora is running.
    if cfg!(target_os = "windows") {
        let handle = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(1500));
            handle.exit(0);
        });
    }
    Ok("opened".into())
}

#[tauri::command]
pub fn update_reveal(app: AppHandle, state: State<'_, UpdateState>) -> Result<(), String> {
    let path = state.downloaded.lock().unwrap().clone().ok_or("Nothing downloaded yet")?;
    app.opener().reveal_item_in_dir(path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn asset(name: &str) -> Asset {
        Asset { name: name.into(), size: 1, url: format!("https://github.com/x/{name}"), sha256: None }
    }
    fn release() -> Vec<Asset> {
        ["Pseudora-0.2.0-1.x86_64.rpm", "Pseudora_0.2.0_amd64.AppImage", "Pseudora_0.2.0_amd64.deb", "Pseudora_0.2.0_universal.dmg", "Pseudora_0.2.0_x64-setup.exe", "Pseudora_0.2.0_x64_en-US.msi"]
            .iter()
            .map(|n| asset(n))
            .collect()
    }
    fn name(a: Option<Asset>) -> String {
        a.map(|a| a.name).unwrap_or_default()
    }

    #[test]
    fn compares_versions_numerically() {
        assert_eq!(compare_versions("0.1.10", "0.1.9"), Ordering::Greater);
        assert_eq!(compare_versions("v0.2.0", "0.1.4"), Ordering::Greater);
        assert_eq!(compare_versions("0.1.4", "v0.1.4"), Ordering::Equal);
        assert_eq!(compare_versions("0.1", "0.1.0"), Ordering::Equal);
        assert_eq!(compare_versions("0.1.4", "1.0.0"), Ordering::Less);
        assert_eq!(compare_versions("0.2.0-beta", "0.2.0"), Ordering::Equal);
    }

    #[test]
    fn picks_the_installer_for_each_system() {
        let r = release();
        assert_eq!(name(pick_asset(&r, "macos", "aarch64", false, false)), "Pseudora_0.2.0_universal.dmg");
        assert_eq!(name(pick_asset(&r, "macos", "x86_64", false, false)), "Pseudora_0.2.0_universal.dmg");
        assert_eq!(name(pick_asset(&r, "windows", "x86_64", false, false)), "Pseudora_0.2.0_x64-setup.exe");
        assert_eq!(name(pick_asset(&r, "windows", "aarch64", false, false)), "Pseudora_0.2.0_x64-setup.exe");
        assert_eq!(name(pick_asset(&r, "linux", "x86_64", true, false)), "Pseudora_0.2.0_amd64.AppImage");
        assert_eq!(name(pick_asset(&r, "linux", "x86_64", false, false)), "Pseudora_0.2.0_amd64.deb");
        assert_eq!(name(pick_asset(&r, "linux", "x86_64", false, true)), "Pseudora-0.2.0-1.x86_64.rpm");
    }

    #[test]
    fn offers_nothing_when_the_release_has_no_installer_for_this_computer() {
        let r = release();
        assert_eq!(pick_asset(&r, "linux", "aarch64", false, false), None);
        assert_eq!(pick_asset(&[], "macos", "aarch64", false, false), None);
        assert_eq!(pick_asset(&r, "freebsd", "x86_64", false, false), None);
    }

    #[test]
    fn downloads_only_from_github_over_https() {
        let ok = |u: &str| trusted(&reqwest::Url::parse(u).unwrap());
        assert!(ok("https://github.com/ejsoler/pseudora/releases/download/v1/a.dmg"));
        assert!(ok("https://release-assets.githubusercontent.com/x"));
        assert!(!ok("http://github.com/x"));
        assert!(!ok("https://github.com.evil.example/x"));
        assert!(!ok("https://example.com/x"));
    }

    fn temp_dir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("pseudora-update-test-{}-{}", std::process::id(), tag));
        let _ = fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn refuses_to_download_from_anywhere_but_github() {
        let dir = temp_dir("untrusted");
        let bad = Asset { name: "a.dmg".into(), size: 1, url: "https://example.com/a.dmg".into(), sha256: None };
        let err = tauri::async_runtime::block_on(download_to(&bad, &dir, &AtomicBool::new(false), |_, _| {})).unwrap_err();
        assert_eq!(err, "Unexpected download address");
        let plain = Asset { url: "http://github.com/a.dmg".into(), ..bad };
        assert!(tauri::async_runtime::block_on(download_to(&plain, &dir, &AtomicBool::new(false), |_, _| {})).is_err());
        assert!(!dir.join("a.dmg").exists());
    }

    #[test]
    fn keeps_a_file_name_inside_the_downloads_folder() {
        let dir = temp_dir("name");
        let sneaky = Asset { name: "../../escape.dmg".into(), size: 3, url: "https://github.com/x/escape.dmg".into(), sha256: Some(hex(&Sha256::digest(b"abc"))) };
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("escape.dmg"), b"abc").unwrap();
        // Only the last part of the name is used, so this finds the intact file in `dir` and needs no network.
        let path = tauri::async_runtime::block_on(download_to(&sneaky, &dir, &AtomicBool::new(false), |_, _| {})).unwrap();
        assert_eq!(path, dir.join("escape.dmg"));
    }

    #[test]
    fn does_not_download_a_file_that_is_already_there_and_intact() {
        let dir = temp_dir("reuse");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("Pseudora_9.9.9_universal.dmg"), b"installer bytes").unwrap();
        let file = Asset {
            name: "Pseudora_9.9.9_universal.dmg".into(),
            size: 15,
            url: "https://github.com/ejsoler/pseudora/releases/download/v9.9.9/does-not-exist.dmg".into(),
            sha256: Some(hex(&Sha256::digest(b"installer bytes"))),
        };
        let path = tauri::async_runtime::block_on(download_to(&file, &dir, &AtomicBool::new(false), |_, _| panic!("no download expected"))).unwrap();
        assert_eq!(path, dir.join("Pseudora_9.9.9_universal.dmg"));
        let _ = fs::remove_dir_all(&dir);
    }

    /// Against the real release on GitHub (needs the internet):  cargo test live_ -- --ignored --nocapture
    fn real_installer() -> Asset {
        let release: Value = tauri::async_runtime::block_on(async {
            let bytes = client().unwrap().get(format!("https://api.github.com/repos/{REPO}/releases/latest")).send().await.unwrap().bytes().await.unwrap();
            serde_json::from_slice(&bytes).unwrap()
        });
        pick_asset(&parse_assets(&release), "windows", "x86_64", false, false).expect("the release has a Windows installer")
    }

    #[test]
    #[ignore]
    fn live_download_is_checked_against_its_checksum() {
        let dir = temp_dir("live-ok");
        let file = real_installer();
        assert!(file.sha256.is_some(), "GitHub gave no digest for {}", file.name);
        let mut calls = 0;
        let mut last = (0, 0);
        let path = tauri::async_runtime::block_on(download_to(&file, &dir, &AtomicBool::new(false), |g, t| {
            calls += 1;
            last = (g, t);
        }))
        .unwrap();
        assert_eq!(sha256_of(&path).unwrap(), file.sha256.clone().unwrap());
        assert_eq!(last.0, file.size);
        assert!(calls >= 1);
        assert!(!dir.join(format!("{}.part", file.name)).exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    #[ignore]
    fn live_a_download_with_the_wrong_checksum_is_rejected_and_removed() {
        let dir = temp_dir("live-bad");
        let file = Asset { sha256: Some("0".repeat(64)), ..real_installer() };
        let err = tauri::async_runtime::block_on(download_to(&file, &dir, &AtomicBool::new(false), |_, _| {})).unwrap_err();
        assert!(err.contains("checksum"), "{err}");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 0, "nothing should be left in the folder");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    #[ignore]
    fn live_a_download_can_be_cancelled() {
        let dir = temp_dir("live-cancel");
        let file = real_installer();
        let cancel = AtomicBool::new(false);
        let err = tauri::async_runtime::block_on(download_to(&file, &dir, &cancel, |_, _| cancel.store(true, AtomicOrdering::SeqCst))).unwrap_err();
        assert_eq!(err, "Download cancelled");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 0, "nothing should be left in the folder");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn reads_github_digests() {
        assert_eq!(digest_hex("sha256:ABCDEF"), Some("abcdef".into()));
        assert_eq!(digest_hex("md5:abc"), None);
    }
}
