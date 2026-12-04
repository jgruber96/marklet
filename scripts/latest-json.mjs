// Writes installers/latest.json, the file installed copies of Marklet read to
// find an update: one entry per platform whose signed update file is found.
//
//   node scripts/latest-json.mjs ["Release notes shown in the update prompt"] [--dir <folder>] [--out <file>]
//
// With --dir (the release workflow), the update files and their .sig files
// are read from that folder, under the names the release attaches them as.
// Without it, from this PC's build output (src-tauri/target/release/bundle).

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { version, productName } = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8"));
const repo = "jgruber96/marklet";

const args = process.argv.slice(2);
/** Takes `--name value` out of the arguments. */
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : null;
};
const dir = flag("--dir");
const outFile = flag("--out");
const notes = args[0] ?? "";

/**
 * Each platform: the file installed copies download (as attached to the
 * release), and where the build leaves its signature on this PC.
 * Windows has two installers, and a copy updates from the kind it was
 * installed with: the setup .exe installs for one user, in their own profile,
 * with no administrator; the .msi installs for everyone on the PC, in Program
 * Files, and an administrator approves it. The updater looks for
 * "windows-x86_64-msi" in a copy installed from the .msi and falls back to
 * "windows-x86_64"; without the -msi entry such a copy would run the per-user
 * installer and end up installed twice. macOS replaces the app from a
 * .app.tar.gz.
 */
const platforms = {
  "windows-x86_64": {
    file: `${productName}_${version}_x64-setup.exe`,
    localSig: join(root, "src-tauri", "target", "release", "bundle", "nsis", `${productName}_${version}_x64-setup.exe.sig`),
  },
  "windows-x86_64-msi": {
    file: `${productName}_${version}_x64_en-US.msi`,
    localSig: join(root, "src-tauri", "target", "release", "bundle", "msi", `${productName}_${version}_x64_en-US.msi.sig`),
  },
  "darwin-aarch64": {
    file: `${productName}_${version}_aarch64.app.tar.gz`,
    localSig: join(root, "src-tauri", "target", "release", "bundle", "macos", `${productName}.app.tar.gz.sig`),
  },
};

const entries = {};
for (const [platform, { file, localSig }] of Object.entries(platforms)) {
  const sigPath = dir ? join(dir, `${file}.sig`) : localSig;
  if (!existsSync(sigPath)) continue;
  entries[platform] = {
    signature: readFileSync(sigPath, "utf8").trim(),
    url: `https://github.com/${repo}/releases/download/v${version}/${file}`,
  };
}

if (Object.keys(entries).length === 0) {
  const where = dir ?? "the build output";
  const found = dir && existsSync(dir) ? `\nFiles there: ${readdirSync(dir).join(", ")}` : "";
  console.error(`No update signatures in ${where}.${found}\nBuild with TAURI_SIGNING_PRIVATE_KEY set (see README, "Releasing an update").`);
  process.exit(1);
}

const latest = { version, notes, pub_date: new Date().toISOString(), platforms: entries };
const out = outFile ?? join(root, "installers", "latest.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(latest, null, 2) + "\n");
console.log(`Wrote ${out} for ${productName} ${version}: ${Object.keys(entries).join(", ")}`);
