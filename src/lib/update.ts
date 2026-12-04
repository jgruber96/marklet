import { invoke, isTauri } from "@tauri-apps/api/core";
import { ask, message } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import { isMobile } from "./platform";

/*
 * Updates come from the newest GitHub release: the app reads its latest.json
 * (see scripts/latest-json.mjs), and the updater plugin only installs a
 * download whose signature matches the public key in tauri.conf.json.
 */

let checking = false;

/** The longest the check waits for GitHub to answer; a network that never answers must not leave it hanging. */
const CHECK_TIMEOUT_MS = 20_000;

/**
 * Looks for a newer version and offers to install it. A check at startup
 * stays quiet unless there is an update; a manual one (Settings › Check for
 * Updates) also reports "up to date" and errors. `beforeInstall` gives the
 * app the chance to save open files; resolving false cancels the install.
 *
 * The request to GitHub runs on its own, so the app stays fully usable while
 * it waits. `locked` runs what follows (the dialogs and the install) under
 * the app's file-action lock, so they never overlap another dialog.
 */
export async function checkForUpdate(
  manual: boolean,
  beforeInstall: () => Promise<boolean>,
  locked: (fn: () => Promise<void>) => Promise<void>,
): Promise<void> {
  // iOS gets updates from the App Store.
  if (!isTauri() || isMobile || checking) return;
  checking = true;
  const failed = async (err: unknown) => {
    if (manual) await message(`Could not check for updates.\n\n${String(err)}`, { title: "Marklet", kind: "error" });
    else console.warn("Update check failed", err);
  };
  try {
    let update: Awaited<ReturnType<typeof check>>;
    try {
      update = await check({ timeout: CHECK_TIMEOUT_MS });
    } catch (err) {
      if (manual) await locked(() => failed(err));
      else await failed(err);
      return;
    }
    await locked(async () => {
      try {
        if (!update) {
          if (manual) await message("You have the latest version of Marklet.", { title: "Marklet", kind: "info" });
          return;
        }
        const notes = update.body?.trim();
        // A copy installed for every user of the PC (the .msi) lives in Program Files: Windows asks an
        // administrator to approve each update, so say so before that prompt appears.
        const allUsers = await invoke<boolean>("all_users_install").catch(() => false);
        const install = await ask(
          `Marklet ${update.version} is available (you have ${update.currentVersion}).` +
            (notes ? `\n\n${notes.length > 600 ? notes.slice(0, 600) + "…" : notes}` : "") +
            (allUsers
              ? "\n\nThis copy of Marklet is installed for all users of this PC, so Windows will ask an administrator to approve the update."
              : "") +
            "\n\nInstall it now? Marklet will restart.",
          { title: "Update available", kind: "info", okLabel: "Install", cancelLabel: "Later" },
        );
        if (!install || !(await beforeInstall())) return;
        await update.downloadAndInstall();
        // Windows closes the app for the installer; elsewhere the new version starts here.
        await relaunch();
      } catch (err) {
        await failed(err);
      }
    });
  } finally {
    checking = false;
  }
}
