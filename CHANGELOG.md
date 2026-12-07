# Changelog

What changed in each version of Marklet. Installed copies from 0.2.0 on update themselves.

## Unreleased

The release candidate for 1.0: fixes only.

- **Tables in Rich view keep your layout:** typing in a cell now changes that cell and nothing else in the file. A table whose columns you lined up stays lined up; adding or removing a row or column lines the table up.
- Fixed: a table row with more cells than the header lost the extra cells when the table was edited in Rich view.
- **Mac:** Ctrl+P, Ctrl+N, Ctrl+F, Ctrl+H, Ctrl+T and Ctrl+W are the Mac's own text keys again. Marklet's shortcuts there use Cmd only; Ctrl+Tab still switches tabs.
- **Saving is sturdier:** two notes with the same name and different extensions can no longer trip over each other while saving, a note that is a link to a file elsewhere stays a link, and the saved text is on the disk before it replaces the old version.
- Fixed: `marklet notes.md` typed in a terminal while Marklet was already open looked for the file in the wrong folder.
- **Closed a gap in the network-picture block:** one unusual spelling of a network path still got through in 0.8.0.
- Fixed: a note that a sync tool or virus scanner had locked for a moment could stop autosaving until it was saved by hand.
- Fixed: restoring unsaved text for a note that had been deleted, and then recreated by another app, could replace the new file without asking.
- A private note keeps its access mode when saved (Mac), and temp files left by a crash in the middle of a save are cleared the next time the note is opened.
- Mac: Open With now offers Marklet only files it can save back (Markdown, text and HTML). Marklet needs macOS 13.3 or later.

## 0.8.0 (2026-12-04)

Safer with notes that come from someone else, and two fixes for not losing your own work.

- **A second line of defence for notes you did not write:** the app now runs under a strict content security policy, so even if markup in a note got past the cleaner, it could not run as code.
- **Pictures only, from places you opened:** notes can show picture, audio and video files, and nothing else on your computer. A note can no longer make Windows contact a network server by naming a picture on it; pictures on a network share appear once you have opened a note or folder from that share.
- **The window stays on Marklet:** image maps are removed from notes, and the window refuses to load a web page in place of the app.
- **HTML export embeds pictures only:** an image link that names some other file is no longer packed into the exported page.
- **Marklet writes notes and pictures only:** it saves Markdown, text and HTML files, and picture files into a note's folder, and refuses any other kind.
- Fixed: if an update failed to install, unsaved notes lost their crash protection until the next launch.
- Fixed: restoring unsaved changes after a crash could overwrite a note you had since changed in another app. Marklet now asks before replacing the newer version.

## 0.7.5 (2026-12-04)

- **What’s New:** after an update, Marklet shows what changed in the versions you skipped. Open it any time from the menu or the command palette.
- **A welcome on first launch:** new installations on Windows and Mac are greeted with a short introduction and a button into the tour, instead of the tour note opening by itself.
- **Updates in Marklet’s own look:** the update prompt is now part of the app, with formatted release notes and a progress bar while the update downloads. A failed install is always reported.

## 0.7.4 (2026-12-04)

- **Windows, installing for all users:** the all-users installer (`Marklet-Windows-AllUsers.msi`) now always offers Program Files. Before, on a PC where the usual per-user installer had been run first, it offered that copy's folder inside the user's own profile.

## 0.7.3 (2026-12-04)

- **Windows, installing for all users:** copies installed from the `.msi` (for every user of the PC, in Program Files) now update from the `.msi`. Before, they were offered the per-user installer, which put a second copy in one user's profile. The update prompt says when an administrator will be asked to approve. Each release also carries the installer as `Marklet-Windows-AllUsers.msi`.

## 0.7.2 (2026-12-03)

- **Safer saving:** before saving, Marklet checks whether the note was changed by another app since it was opened or last saved, and asks before replacing that version. Autosave no longer overwrites those changes, even for notes outside the open folder.
- Fixed: while Marklet was checking for an update on a slow network, Save, Open, Close Tab and closing the window could do nothing. The check now runs in the background and gives up after 20 seconds.

## 0.7.1 (2026-11-14)

- **macOS:** the title bar blends into the app: the background reaches the top of the window, and the window buttons sit in the toolbar.
- **iPhone and iPad:** notes open from the Files app (including when Marklet wasn't running), and Export as PDF makes the PDF and opens the share sheet, with no more blank pages.

## 0.7.0 (2026-11-13)

- **Command palette:** Ctrl+T jumps to any note by a few letters of its name; Ctrl+Shift+P (or `>` in the box) finds any command.
- **Focus mode** (F11, or Cmd+Shift+Enter on a Mac): full screen with only the text; everything but the paragraph being written is dimmed, and the cursor line stays in the middle.
- **Smart editing:** brackets, quotes and backticks close themselves; typing `*`, `_` or `~` over a selection wraps it; pasting a web address over a selection makes a link.
- **Welcome note:** a short tour opens on the first launch, and is always under Settings › Welcome Note.

## 0.6.0 (2026-11-13)

- **Accessibility:** the editor, tabs, outline, file tree and task boxes are named for screen readers; tabs work from the keyboard (Left / Right, Enter, Delete); text on the glow and the document title in the light theme are easier to read; animations stop when the system asks for reduced motion; current items are outlined in Windows high-contrast themes.
- **Safety net:** a smoke test drives the real app through its main features before a release can be published.
- Fixed: if the diagram library failed to start, the app retried in an endless loop.

## 0.5.0 (2026-11-12)

- **Marklet for Mac:** runs on macOS 13 or later on Apple Silicon, signed and notarized by Apple. It uses the system title bar and menu bar, and Cmd in place of Ctrl.
- Macs update themselves, like Windows.

## 0.4.3 (2026-11-11)

- The app menu, the Export dropdown and the file tree's right-click menu are drawn in the Aurora look, following the theme and accent.
- Open Recent shows each file's name with its folder.

## 0.4.2 (2026-11-11)

- **Custom title bar on Windows:** the toolbar is the top of the window, with the icon, a menu button (F10), the file name and the window buttons.

## 0.4.1 (2026-11-11)

- A new app icon: a white M on the Aurora gradient.

## 0.4.0 (2026-11-10)

- **Crash recovery:** unsaved work, including notes never saved, is offered back after the app or PC goes down.
- **Settings window** (Ctrl+,): theme, accent, editor and reading fonts, text size, line width, autosave and spell check.
- **Rich view:** tables are edited in place, cell by cell; tables, diagrams and formulas inside lists and quotes are drawn.
- **Search in folder** (Ctrl+Shift+F), **Open Recent**, **drag and drop** (notes, folders, images) and **zoom** (Ctrl+= / Ctrl+- / Ctrl+0).
- Releases are built, tested, signed and published by GitHub from a version tag.

## 0.3.0 (2026-11-10)

- **A new look, Aurora:** indigo-tinted light and dark themes, a three-color glow on the active view, tab and document title, and more color for headings, links, code and icons.
- Accent presets change the glow as well; the default is Aurora.

## 0.2.1 (2026-11-10)

- Rich view draws tables, math and diagrams in place; Ctrl+click follows a link.
- Fixed: a `$` next to inline code was taken for math.

## 0.2.0 (2026-11-10)

- **Rich view** (Ctrl+4): edit with the Markdown symbols hidden.
- **Math** (`$…$`, `$$…$$`) and **Mermaid diagrams** in the preview and in exports.
- **Image paste:** a pasted screenshot is saved in an `assets` folder next to the note and linked.
- **Spell check**, **find and replace** (Ctrl+F) and **automatic updates**.

## 0.1.0 (2026-10-31)

- The first version: live preview with scroll sync, a folder workspace with a file tree, tabs with session restore, an outline, syntax highlighting, formatting buttons, autosave, HTML and PDF export, and light and dark themes.
