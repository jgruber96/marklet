//! Local pictures for the web view, and the rules for which files the front
//! end may read or write at all.
//!
//! A note can come from anyone, and what it contains ends up as HTML in the
//! web view. The sanitizer in the front end is the first barrier; this module
//! is a second one that does not depend on it:
//!
//! - Pictures (and audio or video) in a note are served by the `localfile`
//!   protocol below instead of Tauri's asset protocol. It serves media files
//!   only, so markup in a note cannot pull any other file into the page, and
//!   it refuses network paths (`\\server\share\…`): opening one makes Windows
//!   sign in to that server, which hands the user's sign-in hash to whoever
//!   runs it. A share the user has opened a note or folder from is trusted.
//! - The commands that write files only write the kinds of file Marklet
//!   makes: notes, exported pages and pictures. A script that did get past
//!   the sanitizer could not use them to drop a program or a shortcut.

use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::Mutex;
use tauri::http::{header, Request, Response, StatusCode};

/// The URI scheme of the protocol; the front end passes it to `convertFileSrc`.
pub const SCHEME: &str = "localfile";

/// Files a note may show: the extension, and the type it is served as.
const MEDIA: [(&str, &str); 24] = [
    ("png", "image/png"),
    ("apng", "image/apng"),
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
    ("gif", "image/gif"),
    ("webp", "image/webp"),
    ("svg", "image/svg+xml"),
    ("bmp", "image/bmp"),
    ("ico", "image/x-icon"),
    ("avif", "image/avif"),
    ("tif", "image/tiff"),
    ("tiff", "image/tiff"),
    ("heic", "image/heic"),
    ("heif", "image/heif"),
    ("mp4", "video/mp4"),
    ("m4v", "video/mp4"),
    ("mov", "video/quicktime"),
    ("webm", "video/webm"),
    ("mp3", "audio/mpeg"),
    ("m4a", "audio/mp4"),
    ("wav", "audio/wav"),
    ("ogg", "audio/ogg"),
    ("oga", "audio/ogg"),
    ("flac", "audio/flac"),
];

/// How many of `MEDIA` are pictures (the rest are video and audio).
const PICTURES: usize = 14;

/// The kinds of text file Marklet writes: notes, and exported pages.
const TEXT_EXTENSIONS: [&str; 9] = ["md", "markdown", "mdown", "mkd", "mdx", "txt", "text", "html", "htm"];

fn extension(path: &str) -> String {
    Path::new(path).extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase()
}

/// The type a media file is served as, or None for anything else.
pub fn media_type(path: &str) -> Option<&'static str> {
    let ext = extension(path);
    MEDIA.iter().find(|(e, _)| *e == ext).map(|(_, mime)| *mime)
}

fn is_picture(path: &str) -> bool {
    let ext = extension(path);
    MEDIA[..PICTURES].iter().any(|(e, _)| *e == ext)
}

/// Refuses to write `path` as text unless it is a note or an exported page.
pub fn check_text_target(path: &str) -> Result<(), String> {
    if TEXT_EXTENSIONS.contains(&extension(path).as_str()) {
        Ok(())
    } else {
        Err(format!("Marklet saves Markdown, text and HTML files only, so it will not write {path}."))
    }
}

/// Refuses to save a picture under a name that is not a picture's.
pub fn check_picture_name(name: &str) -> Result<(), String> {
    if is_picture(name) {
        Ok(())
    } else {
        Err(format!("{name} is not a picture Marklet can add."))
    }
}

/// For a Windows network path, its `\\server\share` in lower case. Device
/// paths (`\\.\…`, `\\?\…` other than a disk or `UNC`) give an empty string,
/// which is never trusted. None for an ordinary path.
fn network_root(path: &str) -> Option<String> {
    let mut path = path.replace('/', "\\");
    // `\??\…` is the same namespace as `\\?\…`, spelled the kernel's way; Windows opens both.
    if let Some(inner) = path.strip_prefix("\\??\\") {
        path = format!("\\\\?\\{inner}");
    }
    if !path.starts_with("\\\\") {
        return None;
    }
    let mut rest = path.trim_start_matches('\\');
    if let Some(inner) = rest.strip_prefix("?\\") {
        let bytes = inner.as_bytes();
        if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
            return None; // \\?\C:\… is a local disk, written the long way.
        }
        match inner.get(..4) {
            Some(unc) if unc.eq_ignore_ascii_case("UNC\\") => rest = &inner[4..],
            _ => return Some(String::new()),
        }
    } else if rest.starts_with(".\\") {
        return Some(String::new());
    }
    let mut parts = rest.split('\\').filter(|part| !part.is_empty());
    match (parts.next(), parts.next()) {
        (Some(server), Some(share)) => Some(format!("\\\\{server}\\{share}").to_lowercase()),
        _ => Some(String::new()),
    }
}

/// Network shares the user has opened a note or a folder from.
static TRUSTED_SHARES: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// Called when the user's own action reads, lists or saves `path`: if it is on
/// a network share, pictures on that share may be shown from now on.
pub fn trust_share_of(path: &str) {
    if let Some(root) = network_root(path).filter(|root| !root.is_empty()) {
        let mut shares = TRUSTED_SHARES.lock().unwrap_or_else(|e| e.into_inner());
        if !shares.contains(&root) {
            shares.push(root);
        }
    }
}

/// Whether `path` is a network path on a share the user has not opened anything from.
fn untrusted_network_path(path: &str) -> bool {
    if !cfg!(windows) {
        return false; // Only Windows opens `\\server\share` paths.
    }
    match network_root(path) {
        None => false,
        Some(root) => root.is_empty() || !TRUSTED_SHARES.lock().unwrap_or_else(|e| e.into_inner()).contains(&root),
    }
}

/// The media type of `path` if a note may show it, or why not.
pub fn check_media(path: &str) -> Result<&'static str, String> {
    if untrusted_network_path(path) {
        return Err(format!("{path} is on a network share that no note has been opened from."));
    }
    media_type(path).ok_or_else(|| format!("{path} is not a picture, audio or video file."))
}

/// The most of a file sent for one ranged request (video and audio are fetched in pieces).
const MAX_RANGE: u64 = 4 * 1024 * 1024;

/// The largest file sent whole, for a request with no range.
const MAX_WHOLE: u64 = 256 * 1024 * 1024;

/// `bytes=a-b`, `bytes=a-` or `bytes=-n` against a file of `len` bytes: the first and last byte to send.
fn parse_range(value: &str, len: u64) -> Option<(u64, u64)> {
    let spec = value.trim().strip_prefix("bytes=")?;
    let (start, end) = spec.split_once('-')?;
    if spec.contains(',') || len == 0 {
        return None;
    }
    let (first, last) = match (start.trim(), end.trim()) {
        ("", "") => return None,
        ("", suffix) => (len.saturating_sub(suffix.parse::<u64>().ok()?), len - 1),
        (first, "") => (first.parse().ok()?, len - 1),
        (first, last) => (first.parse().ok()?, last.parse::<u64>().ok()?.min(len - 1)),
    };
    (first <= last && first < len).then_some((first, last))
}

fn status(code: StatusCode) -> Response<Vec<u8>> {
    let mut response = Response::new(Vec::new());
    *response.status_mut() = code;
    response
}

/// Answers a `localfile` request from the web view.
pub fn serve(request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    // The path is everything after the host, percent-encoded by `convertFileSrc`.
    let raw = request.uri().path();
    let path = percent_encoding::percent_decode(raw.strip_prefix('/').unwrap_or(raw).as_bytes())
        .decode_utf8_lossy()
        .into_owned();
    let mime = match check_media(&path) {
        Ok(mime) => mime,
        Err(_) => return status(StatusCode::FORBIDDEN),
    };
    let mut file = match std::fs::File::open(&path) {
        Ok(file) => file,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return status(StatusCode::NOT_FOUND),
        Err(_) => return status(StatusCode::FORBIDDEN),
    };
    let len = match file.metadata() {
        Ok(meta) if meta.is_file() => meta.len(),
        _ => return status(StatusCode::NOT_FOUND),
    };

    let mut builder = Response::builder().header(header::CONTENT_TYPE, mime).header(header::ACCEPT_RANGES, "bytes");
    if let Some(origin) = request.headers().get(header::ORIGIN) {
        builder = builder.header(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin);
    }

    let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok());
    let (first, last, partial) = match range {
        // A picture is asked for whole. A file too big to be one (a long video named as a picture)
        // is refused rather than read into memory in one piece.
        None if len > MAX_WHOLE => return status(StatusCode::PAYLOAD_TOO_LARGE),
        None => (0, len.saturating_sub(1), false),
        Some(value) => match parse_range(value, len) {
            Some((first, last)) => (first, last.min(first + MAX_RANGE - 1), true),
            None => {
                return builder
                    .status(StatusCode::RANGE_NOT_SATISFIABLE)
                    .header(header::CONTENT_RANGE, format!("bytes */{len}"))
                    .body(Vec::new())
                    .unwrap_or_else(|_| status(StatusCode::RANGE_NOT_SATISFIABLE));
            }
        },
    };

    let count = if len == 0 { 0 } else { last - first + 1 };
    let mut body = Vec::with_capacity(count as usize);
    let read = file.seek(SeekFrom::Start(first)).and_then(|_| file.take(count).read_to_end(&mut body));
    if read.is_err() {
        return status(StatusCode::INTERNAL_SERVER_ERROR);
    }
    if partial {
        builder = builder.status(StatusCode::PARTIAL_CONTENT).header(header::CONTENT_RANGE, format!("bytes {first}-{last}/{len}"));
    }
    builder
        .header(header::CONTENT_LENGTH, body.len())
        .body(body)
        .unwrap_or_else(|_| status(StatusCode::INTERNAL_SERVER_ERROR))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_share_of_a_network_path() {
        assert_eq!(network_root(r"\\Server\Share\notes\a.png").as_deref(), Some(r"\\server\share"));
        assert_eq!(network_root("//server/share/a.png").as_deref(), Some(r"\\server\share"));
        assert_eq!(network_root(r"\\?\UNC\server\share\a.png").as_deref(), Some(r"\\server\share"));
        assert_eq!(network_root(r"\??\UNC\server\share\a.png").as_deref(), Some(r"\\server\share"));
        assert_eq!(network_root("/??/unc/server/share/a.png").as_deref(), Some(r"\\server\share"));
        assert_eq!(network_root(r"\??\GLOBALROOT\Device\Mup\server\share\a.png").as_deref(), Some(""));
        assert_eq!(network_root(r"\??\C:\Users\me\a.png"), None);
        assert_eq!(network_root(r"\\server@SSL\DavWWWRoot\a.png").as_deref(), Some(r"\\server@ssl\davwwwroot"));
    }

    #[test]
    fn ordinary_paths_are_not_network_paths() {
        assert_eq!(network_root(r"C:\Users\me\a.png"), None);
        assert_eq!(network_root(r"\\?\C:\Users\me\a.png"), None);
        assert_eq!(network_root("/Users/me/a.png"), None);
        assert_eq!(network_root(r"Z:\mapped\a.png"), None);
    }

    #[test]
    fn device_and_incomplete_paths_are_never_trusted() {
        assert_eq!(network_root(r"\\.\pipe\x").as_deref(), Some(""));
        assert_eq!(network_root(r"\\?\Volume{1}\a.png").as_deref(), Some(""));
        assert_eq!(network_root(r"\\server").as_deref(), Some(""));
    }

    #[cfg(windows)]
    #[test]
    fn a_share_is_trusted_once_the_user_opens_something_from_it() {
        assert!(check_media(r"\\elsewhere\pics\a.png").is_err());
        assert!(check_media(r"\\NAS1\Notes\pics\a.png").is_err());
        trust_share_of(r"\\nas1\notes\Journal.md");
        assert_eq!(check_media(r"\\NAS1\Notes\pics\a.png"), Ok("image/png"));
        assert!(check_media(r"\\nas1\other\a.png").is_err());
        assert!(check_media(r"\\elsewhere\pics\a.png").is_err());
    }

    #[test]
    fn only_media_files_are_shown() {
        assert_eq!(check_media("/Users/me/pic.JPG"), Ok("image/jpeg"));
        assert_eq!(check_media("/Users/me/clip.mp4"), Ok("video/mp4"));
        assert!(check_media("/Users/me/.ssh/id_rsa").is_err());
        assert!(check_media("/Users/me/notes.md").is_err());
        assert!(check_media("/Users/me/key.pem").is_err());
    }

    #[test]
    fn only_notes_pages_and_pictures_are_written() {
        assert!(check_text_target(r"C:\notes\a.md").is_ok());
        assert!(check_text_target("/notes/a.Markdown").is_ok());
        assert!(check_text_target("/notes/export.html").is_ok());
        assert!(check_text_target(r"C:\Users\me\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\x.bat").is_err());
        assert!(check_text_target(r"C:\x.lnk").is_err());
        assert!(check_text_target("/Users/me/.zshrc").is_err());
        assert!(check_picture_name("shot.png").is_ok());
        assert!(check_picture_name("clip.mp4").is_err());
        assert!(check_picture_name("run.exe").is_err());
    }

    #[test]
    fn reads_byte_ranges() {
        assert_eq!(parse_range("bytes=0-99", 1000), Some((0, 99)));
        assert_eq!(parse_range("bytes=900-", 1000), Some((900, 999)));
        assert_eq!(parse_range("bytes=-100", 1000), Some((900, 999)));
        assert_eq!(parse_range("bytes=0-5000", 1000), Some((0, 999)));
        assert_eq!(parse_range("bytes=1000-", 1000), None);
        assert_eq!(parse_range("bytes=5-2", 1000), None);
        assert_eq!(parse_range("bytes=0-1,5-6", 1000), None);
        assert_eq!(parse_range("items=0-1", 1000), None);
    }
}
