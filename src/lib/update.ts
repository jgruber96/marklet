import { invoke, isTauri } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import type { PromptSpec } from "../components/PromptDialog";
import { isMobile } from "./platform";

/*
 * Updates come from the newest GitHub release: the app reads its latest.json
 * (see scripts/latest-json.mjs), and the updater plugin only installs a
 * download whose signature matches the public key in tauri.conf.json.
 */

let checking = false;

/** The longest the check waits for GitHub to answer; a network that never answers must not leave it hanging. */
const CHECK_TIMEOUT_MS = 20_000;

/** How the update check talks to the person: the app's own dialogs. */
export interface UpdatePrompts {
  /** Shows a question or a message and resolves with the answer (true for the main button). */
  ask(spec: PromptSpec): Promise<boolean>;
  /** Shows a notice that stays up, with no buttons, while work is under way; null takes it down. */
  busy(spec: PromptSpec | null): void;
  /** The install did not happen after all, and the app carries on: undo what `beforeInstall` prepared. */
  installFailed(): void;
}

/** The release notes as Markdown: the tag message is a plain list, which already is Markdown. */
const trimNotes = (notes: string | undefined) => {
  const text = notes?.trim() ?? "";
  return text.length > 1500 ? text.slice(0, 1500) + "…" : text;
};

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
  prompts: UpdatePrompts,
): Promise<void> {
  // iOS gets updates from the App Store.
  if (!isTauri() || isMobile || checking) return;
  checking = true;
  const failed = async (err: unknown, doing = "check for updates") => {
    if (manual) await prompts.ask({ title: `Could not ${doing}`, text: err instanceof Error ? err.message : String(err) });
    else console.warn(`Could not ${doing}`, err);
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
          if (manual) await prompts.ask({ title: "Marklet is up to date", text: "You have the latest version." });
          return;
        }
        // A copy installed for every user of the PC (the .msi) lives in Program Files: Windows asks an
        // administrator to approve each update, so say so before that prompt appears.
        const allUsers = await invoke<boolean>("all_users_install").catch(() => false);
        const install = await prompts.ask({
          title: `Marklet ${update.version} is available`,
          text: `You have ${update.currentVersion}.`,
          notes: trimNotes(update.body),
          footnote:
            (allUsers ? "This copy of Marklet is installed for all users of this PC, so Windows will ask an administrator to approve the update. " : "") +
            "Marklet restarts to finish installing.",
          ok: "Install",
          cancel: "Later",
        });
        if (!install || !(await beforeInstall())) return;
        // The update was asked for, so a failure from here on is always reported.
        manual = true;
        prompts.busy({ title: `Installing Marklet ${update.version}`, text: "Downloading the update…", busy: true });
        try {
          await update.downloadAndInstall();
          // Windows closes the app for the installer; elsewhere the new version starts here.
          await relaunch();
        } catch (err) {
          prompts.installFailed();
          throw err;
        } finally {
          prompts.busy(null);
        }
      } catch (err) {
        await failed(err, "install the update");
      }
    });
  } finally {
    checking = false;
  }
}
