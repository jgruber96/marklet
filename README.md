# Marklet

A desktop Markdown editor for Windows and macOS (Apple Silicon), built with Tauri 2, React + TypeScript and CodeMirror 6. See [BRIEF.md](BRIEF.md) for the full spec and build order.

![Marklet in dark mode: file tree and outline on the left, Markdown source and live preview side by side](docs/screenshots/split-dark.png)

**[Download](https://github.com/jgruber96/marklet/releases/latest)** for Windows (the `.exe` installer, about 7 MB) or macOS 13.3+ on Apple Silicon (the `.dmg`, about 10 MB).

## Features

- **Live preview** beside the editor, updated as you type, with scroll kept in sync both ways
- **Rich view**: edit with the Markdown symbols hidden (headings, bold, links, bullets, task boxes, images, tables, math and diagrams shown as they will read); the source comes back where the cursor is, tables are edited cell by cell in place, Ctrl+click follows a link, and the file stays plain Markdown
- **Folder workspace**: a tree of every Markdown file with new, rename and delete, which follows changes made outside the app
- **Command palette**: Ctrl+T jumps to any note by a few letters of its name, and Ctrl+Shift+P finds any command
- **Focus mode** (F11): full screen with only your text, the current paragraph lit and kept in the middle
- **Smart editing**: lists and tasks continue on Enter, brackets and quotes pair up, typing `**` over a selection wraps it, and pasting a web address over a selection makes a link
- **Welcome**: a greeting on first launch with the way into a short hands-on tour, which is also under Settings › Welcome Note any time
- **What's New**: after an update, the release notes for the versions you skipped
- **Search in folder**: a search box above the file tree lists every matching line in the folder's notes; click one to jump to it
- **Drag and drop**: drop a note to open it, a folder to browse it, or an image onto the editor to add it
- **Open Recent** in the File menu, and **zoom** for the editor and preview text
- **Tabs** with an unsaved dot, a save prompt on close, and session restore on the next launch
- **Outline** of the current file's headings; click one to jump both panes there
- **Syntax highlighting** for Markdown and for code in 12 languages, with the same colors in the editor and the preview
- **Math**: `$…$` inline and `$$…$$` blocks, rendered with KaTeX
- **Diagrams**: a `mermaid` code block renders as a diagram, redrawn as you type
- **Image paste**: paste a screenshot or a copied image into the editor; it is saved in an `assets` folder next to the file and linked
- **Spell check** in the editor with the system dictionaries, skipping code, links and HTML; turn it off in Settings
- **Auto-update**: checks for a new version at startup and installs it when you agree
- **Find and replace** in the editor, with match case, whole word and regular expressions
- **Crash recovery**: unsaved work, including notes never saved, is offered back if the app or PC goes down
- **Formatting** buttons and shortcuts, plus autosave after 2 seconds idle
- **Export** to a standalone HTML file or to PDF
- **Settings window** (Ctrl+,): theme, accent, editor and reading fonts, text size, line width, autosave and spell check
- **Its own title bar**: the toolbar is the top of the window, drawn in the app's own look. On Windows the menus are behind a button (F10); on macOS they stay in the menu bar, and the window buttons sit in the toolbar
- **Light and dark** themes that follow the OS, with an override and six accent presets (Aurora by default), each with its own glow

## Screenshots

| Light | Rich view |
| --- | --- |
| ![Split view in the light theme](docs/screenshots/split-light.png) | ![Rich view in the dark theme: Markdown symbols hidden, task boxes and code drawn in place](docs/screenshots/rich-dark.png) |

![The app menu open on View, drawn in the app's own look](docs/screenshots/menu-dark.png)

## Prerequisites

- Node.js 20+ and npm
- Rust (stable, via rustup)
- Windows: Visual Studio 2022 Build Tools with the "Desktop development with C++" workload, and the WebView2 runtime (preinstalled on Windows 11)
- macOS: Xcode Command Line Tools (`xcode-select --install`)

## Run

```bash
npm install
npm run tauri dev
```

## Tests

```bash
npm test          # unit tests: paths, outline, tables, rendering and sanitizing, links, the update feed
npm run smoke     # Windows: starts the real app and drives it through its main features
npm run hostile   # Windows: opens a hostile note in a production build and tries what it could do
```

The smoke test (`tests/smoke/run.mjs`) runs the app from source under its own identifier, so it never touches an installed Marklet's settings or files. It opens a scratch folder, edits and saves, edits a table in the Rich view (checking exactly what reaches the file), finds and replaces, uses the menus and Settings, searches the folder, drops an image, and kills the app to check that unsaved work is offered back. GitHub runs both on every push, and a release is not published unless they pass.

The security check (`tests/security/run.mjs`) needs a production build under the test identity first (`npm run tauri build -- --no-bundle --config tests/smoke/tauri.smoke.json`), because the content security policy is only applied to a built app. Run it before a release that touches rendering, the file commands or `tauri.conf.json`.

## Build installers

```bash
npm run tauri build
```

Each platform builds its own installers: on Windows, an `.msi` and an NSIS `.exe` under `src-tauri/target/release/bundle/`; on macOS, a `.dmg` for Apple Silicon:

```bash
npm run tauri build -- --target aarch64-apple-darwin
```

The two Windows installers differ in who they install for:

- **`Marklet-Windows-Setup.exe`** installs for the person running it, in their own profile (`%LOCALAPPDATA%Marklet`), with no administrator. Other accounts on the PC cannot use that copy.
- **`Marklet-Windows-AllUsers.msi`** installs for everyone, in Program Files. An administrator approves the install and each update; after that any account can run it. Use this one on managed PCs where an administrator account does the installing, or where programs may not run from a user profile.

A copy updates from the kind of installer it came from (see `scripts/latest-json.mjs`). The `.msi` is built from `src-tauri/windows/main.wxs`, Tauri's stock template with one change (marked `MARKLET:`) so it never takes its folder from a per-user install; bring that file up to date when the Tauri CLI is upgraded.

Both register `.md` and `.markdown` files to open in Marklet. Released Mac builds are signed with a Developer ID and notarized by Apple, so they open without a warning; local builds and the Windows installer are not code-signed, so Gatekeeper or SmartScreen warns on first launch.

## Releasing an update

Installed copies check the newest GitHub release at startup (and from Settings › Check for Updates) and offer to install it. An update is only accepted if it was signed with the project's private update key, so a build needs that key.

**Automated** (`.github/workflows/release.yml`): set the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, commit, then push a tag. GitHub builds Windows and macOS side by side, tests, signs and notarizes them, and publishes one release with both; the tag's message becomes the release notes and the text of the update prompt.

```bash
git tag -a v0.4.0 -m "What changed"
git push origin main v0.4.0
```

Running the workflow by hand (Actions › Release › Run workflow) makes a test build instead: the installers are attached to the run, and nothing is published.

It needs these repository secrets, set once:

| Secret | What it is |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | The update signing key (`~/.tauri/marklet.key`). Required. |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD` | The Developer ID Application certificate with its private key, as a base64 `.p12`, and that file's password. |
| `APPLE_SIGNING_IDENTITY` | The certificate's name, `Developer ID Application: <name> (<team id>)`. |
| `APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_KEY_P8` | An App Store Connect API key: its issuer ID, key ID, and the contents of its `AuthKey_<key id>.p8`. The macOS release notarizes with it. The TestFlight workflow (below) would also sign and upload the iOS app with it, which needs the key to have the Admin role. |

Without the Apple secrets the Mac app is still built, unsigned. The certificate's private key, the certificate and the `.p8` are kept in `~/.apple` on the release PC and backed up with the update key; the certificate expires in December 2027, when a new one has to be made and the Apple secrets set again.

Every push also runs the checks in `.github/workflows/ci.yml` on Windows and macOS: type check, front-end tests (`npm test`), production build and `cargo test`.

**By hand**, on a PC that has the key file:

1. Set the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`.
2. Build with the key (PowerShell; the key file is kept outside the repo):

   ```powershell
   $env:TAURI_SIGNING_PRIVATE_KEY = "$HOME\.tauri\marklet.key"
   $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
   npm run tauri build
   ```

3. Write `installers/latest.json`: `node scripts/latest-json.mjs "What changed"`.
4. Create the GitHub release tagged `v<version>` and attach `Marklet_<version>_x64-setup.exe`, `Marklet_<version>_x64_en-US.msi`, and `latest.json`. (This covers Windows only; a Mac build needs a Mac, so use the automated release for both.)

Back up the key file. If it is lost, installed copies can no longer be updated automatically and need a manual reinstall with a new key. Version 0.1.0 has no updater; it is replaced by installing 0.2.0 by hand. Macs auto-update from the first release that includes the Mac build (0.5.0).

## Releasing to TestFlight (iPhone and iPad)

There are two ways to upload: by hand from a Mac (the steps below, and the way every build so far has gone out), or the **TestFlight workflow** (`.github/workflows/testflight.yml`).

The workflow is written to run on every version tag, build and sign the app with the App Store Connect API key, and upload it with build number 100 + its run number (clear of hand uploads). **It is switched off** in the repository's Actions settings: its only run, started by hand on 15 November 2026, failed at the build-and-sign step, and it has not been fixed. So a desktop release does not send an iOS build; until the workflow is repaired and switched back on (Actions › TestFlight › Enable workflow), upload by hand. It is also not gated by the tests the way the desktop release is.

By hand, the iOS app is built and uploaded from a Mac with Xcode, Rust's iOS targets and the `src-tauri/gen/apple` project (see `docs/IOS-BRIEF.md`). It is signed with the DarkstarDEV team (`developmentTeam` in `tauri.conf.json`) and listed in App Store Connect as `us.darkstardev.marklet`. The iOS app has no updater: testers get new builds from TestFlight, and later customers from the App Store.

1. **Build** from an up-to-date `main`, raising the build number by one each upload:

   ```bash
   git switch main && git pull
   npm run tauri ios build -- --export-method app-store-connect --build-number 3
   ```

   The build number is added to the version (`0.7.0` with build `3` is `0.7.0.3`), and App Store Connect only accepts a number higher than the last upload of that version. A new version (set as for a desktop release) can start again at 1. The last lines of the output name the `.ipa`, usually under `src-tauri/gen/apple/build/arm64/`.

2. **Upload** the `.ipa` with Apple's **Transporter** app (free, Mac App Store): sign in, drag it in, **Deliver**. App Store Connect processes it in about 10–20 minutes.

3. **Testers.** Internal testers (App Store Connect users) get the build as soon as it is processed. External testers (any Apple ID, by email or public link) get it after Beta App Review, which the first build of a version goes through; later builds of the same version usually pass straight away.

The upload needs two things already in the project: the privacy manifest (`src-tauri/gen/apple/marklet_iOS/PrivacyInfo.xcprivacy`) and `ITSAppUsesNonExemptEncryption = NO` in `Info.plist` and `project.yml`. To try a build on a device first, plug it in, unlock it and run `npm run tauri ios dev` with it selected; the simulators (`npm run tauri ios dev "iPhone Duo"`) need no signing at all.

The App Store listing text, privacy answers and screenshot list are in `docs/APP-STORE-LISTING.md`.

## Keyboard shortcuts

Ctrl on Windows, Cmd on macOS and on an iPad or iPhone keyboard. Ctrl+Tab switches tabs everywhere. On a Mac the other Ctrl keys are left alone: Ctrl+P, Ctrl+N, Ctrl+F and the like are the system's text keys (previous line, next line, forward).

| Action | Shortcut |
| --- | --- |
| New / Open / Open Folder | Ctrl+N / Ctrl+O / Ctrl+Shift+O |
| Save / Save As | Ctrl+S / Ctrl+Shift+S |
| Close tab / next tab / previous tab | Ctrl+W / Ctrl+Tab / Ctrl+Shift+Tab |
| Tab strip (when focused) | Left / Right to move, Enter to show, Delete to close |
| Export as HTML / PDF | Ctrl+Shift+E / Ctrl+P |
| Editor only / Split / Preview only / Rich | Ctrl+1 / Ctrl+2 / Ctrl+3 / Ctrl+4 |
| Go to note / command palette | Ctrl+T / Ctrl+Shift+P |
| Focus mode | F11 (Cmd+Shift+Enter on macOS) |
| Menu (File, Edit, View, Settings) | F10 |
| Settings | Ctrl+, |
| Find in folder | Ctrl+Shift+F |
| Zoom in / out / actual size | Ctrl+= / Ctrl+- / Ctrl+0 |
| Find and replace | Ctrl+F (Enter / Shift+Enter for next / previous, Esc to close) |
| Bold / Italic / Link | Ctrl+B / Ctrl+I / Ctrl+K |
| Follow a link in Rich view | Ctrl+click |
| Move focus out of the editor | Esc, then Tab |
| Back to the editor from the sidebar | Esc |
| File tree | Arrows to move and open or close folders, Enter to open, F2 to rename, Delete to delete |

## macOS test checklist

Run on macOS 13.3+ (Apple Silicon) with the first signed build (November 2026); repeat it for changes that touch menus, files or export. On the Mac, the toolbar doubles as the title bar (the system title bar is see-through, with the window buttons over the toolbar's left end) and the menus stay in the system menu bar; the popup app menu and drawn window buttons are Windows-only.

- [x] The signed, notarized app opens without a Gatekeeper warning
- [x] The app menu holds Settings (Theme, Accent Color, Autosave) and Quit; Cmd+C/V/X/Z work in the editor
- [x] Open Folder, tree new/rename/delete (to the Trash), and outside edits appearing without a restart
- [x] Closing an unsaved tab and quitting with Cmd+Q both ask to save
- [x] Export as PDF opens the print dialog; its PDF button saves a light-themed copy of the preview
- [x] Export as HTML opens in Safari looking like the preview
- [x] Double-clicking a `.md` file in Finder opens it, both when Marklet is closed and when it is running

## Status

- [x] 1. Shell and editor: five-band layout, theme tokens, single-file open/save
- [x] 2. Live preview: markdown-it + DOMPurify, view modes, two-way scroll sync
- [x] 3. Highlighting: Markdown styles and fenced-code packs in the editor, Shiki in the preview
- [x] 4. Workspace and tabs: folder tree with new/rename/delete, folder watcher, multiple tabs, session and window-size restore
- [x] 5. Outline, toolbar and status bar: outline with jump and in-view highlight, formatting buttons and Ctrl/Cmd+B/I/K, autosave setting, status bar
- [x] 6. Export and polish: HTML and PDF export, theme and accent settings, View menu, keyboard pass, file associations (tested on Windows; macOS checklist above)
- [x] 7. Math and diagrams: KaTeX and Mermaid in the preview and in HTML and PDF export, loaded on first use
- [x] 8. Image paste: pasted images saved beside the document in `assets/` and linked with a relative path
- [x] 9. Spell check: the web view's checker on prose only, with a Settings toggle
- [x] 10. Auto-update: signed updates from GitHub Releases, checked at startup and from the Settings menu
- [x] 24. Safety: a content security policy, an app-owned picture protocol, limits on what the app writes, and a security check that attacks a production build (see Security below)
- [x] 23. Command palette and quick open, focus mode, smart editing, and a welcome note on first launch
- [x] 22. Release safety net: a smoke test of the running app and wider unit tests, both required before a release is published
- [x] 21. Accessibility pass: automated audit (axe) clean in both themes and all accents apart from one false alarm on the editor's scroll area; named controls and landmarks, keyboard-operable tabs, readable contrast on the glow, reduced-motion and high-contrast support
- [x] 20. macOS: signed and notarized Apple Silicon builds from the release workflow, with auto-update; tested on a Mac
- [x] 19. Custom title bar and new icon: on Windows the window has no native frame; the toolbar carries the icon, a menu button, the title and the window buttons
- [x] 18. Rich view finish: tables edited in place (Tab between cells, add and remove rows and columns), and tables, diagrams and formulas drawn inside lists and quotes
- [x] 17. Settings window: one dialog for appearance, fonts, text size, line width and editing options (the Settings menu keeps its quick toggles)
- [x] 16. Everyday basics: Open Recent, drag and drop (notes, folders, images), text zoom, and search across the open folder
- [x] 15. Automated checks and releases: GitHub Actions run the tests on every push and build, sign and publish a release from a version tag
- [x] 14. Crash recovery: unsaved work is kept in a recovery copy and offered back after an unclean exit
- [x] 13. Aurora redesign: indigo surfaces, a three-color glow, pop colors for Markdown structure and icons, rounded tabs and an icon toolbar
- [x] 12. Find and replace: a search bar above the editor, from Ctrl/Cmd+F or the Edit menu
- [x] 11. Rich view: a fourth view mode that hides Markdown symbols away from the cursor and draws images, bullets, task boxes, tables, math and diagrams in place, with Ctrl/Cmd+click to follow links; raw HTML stays as source there

## Security

A note can come from anyone, and its content becomes HTML in the app's window. Three barriers stand between a note and your files, each independent of the others:

1. **The cleaner.** Rendered Markdown passes through DOMPurify (`src/lib/preview/render.ts`): scripts, event handlers, frames, forms, styles and image maps are removed.
2. **The content security policy** (`src-tauri/tauri.conf.json`). The window runs only the app's own script files: no inline script, no event-handler attributes, no `eval`. Markup that got past the cleaner could not run.
3. **The file rules** (`src-tauri/src/local_files.rs`). Pictures in notes are served by the app's own `localfile` protocol, which serves picture, audio and video files only and refuses network paths (`\\server\share\…`) unless you have opened a note or folder from that share. The commands that write files write notes, exported pages and pictures, and nothing else.

The window also refuses to load any page but the app itself (`navigation_guard` in `src-tauri/src/lib.rs`).

## Privacy

Marklet works on files on your computer and has no account, analytics or telemetry. It contacts the internet in two cases only:

- **Update checks.** At startup, and when you choose Check for Updates, it asks GitHub (`github.com/jgruber96/marklet`) for the latest release, and downloads the update from there if you choose to install it. GitHub sees your IP address, as it would for any download. Nothing about you or your notes is sent.
- **Content your notes point to.** A note that shows an image from a web address loads it from that address, and a link you click opens in your browser.

Settings, the list of recent files and recovery copies of unsaved work are stored on your computer only, in the app's data folder.

See [CHANGELOG.md](CHANGELOG.md) for what changed in each version.

## License

[MIT](LICENSE) © DarkstarDEV. The bundled Inter and JetBrains Mono fonts are under the SIL Open Font License.
