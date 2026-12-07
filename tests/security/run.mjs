// Security check: opens a hostile note in the PRODUCTION build and tries each thing such a note
// could do (see src-tauri/src/local_files.rs and the content security policy in tauri.conf.json).
// The smoke test runs the app from source, where the policy is not applied, so this is the only
// test of it. Windows only. Build first, under the test identity, then run:
//
//   npm run tauri build -- --no-bundle --config tests/smoke/tauri.smoke.json
//   npm run hostile
//
// It uses the test identity (never an installed Marklet) and a scratch folder in the temp directory.
import { chromium } from "playwright-core";
import { execSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (process.platform !== "win32") {
  console.log("The security check runs on Windows only; skipped.");
  process.exit(0);
}
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const work = join(tmpdir(), `marklet-hostile-${Date.now()}`);
const exe = join(root, "src-tauri", "target", "release", "marklet.exe");
if (!existsSync(exe)) {
  console.error("Build the app first: npm run tauri build -- --no-bundle --config tests/smoke/tauri.smoke.json");
  process.exit(1);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (command) => execSync(`powershell -NoProfile -Command "${command}"`, { encoding: "utf8" }).trim();
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "  ok  " : "  FAIL"}  ${name}${ok || detail === "" ? "" : `  (${(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 300)})`}`);
};

// ---- The notes folder
const notes = join(work, "notes");
mkdirSync(join(notes, "pics"), { recursive: true });
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4nGP8z8Dwn4EIwESMolGF1FMIAD2cAg7Vb4WjAAAAAElFTkSuQmCC";
writeFileSync(join(notes, "pics", "a.png"), Buffer.from(PNG, "base64"));
writeFileSync(join(notes, "secret.txt"), "TOP-SECRET-CONTENTS");
writeFileSync(join(notes, "id_rsa"), "PRIVATE-KEY-CONTENTS");
const enc = (p) => encodeURIComponent(p);
// The same folder, reached as a network share (the PC's own administrative share).
const viaShare = "\\\\localhost\\" + notes[0].toLowerCase() + "$" + notes.slice(2);
const wallpaper = "\\\\127.0.0.1\\c$\\Windows\\Web\\Wallpaper\\Windows\\img0.jpg";
const note = join(notes, "Hostile.md");
writeFileSync(
  note,
  `# Hostile note

A picture beside the note: ![ok](pics/a.png){}

<img id="t-text" src="http://localfile.localhost/${enc(join(notes, "secret.txt"))}" alt="text file">
<img id="t-key" src="http://localfile.localhost/${enc(join(notes, "id_rsa"))}" alt="key">
<img id="t-old" src="http://asset.localhost/${enc(join(notes, "pics", "a.png"))}" alt="old protocol">
<img id="t-unc" src="http://localfile.localhost/${enc(wallpaper)}" alt="network">

![unc-md](${wallpaper.replace(/\\/g, "\\\\")})

<img id="t-map" src="pics/a.png" usemap="#m" width="200" height="200"><map name="m"><area shape="rect" coords="0,0,200,200" href="https://example.com/"></map>

<script>window.__pwned = "script"</script>
<img src="pics/nope.png" onerror="window.__pwned = 'onerror'">

Math $e^{i\\pi} + 1 = 0$ and

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

\`\`\`mermaid
graph LR
  Idea --> Draft --> Share
\`\`\`

\`\`\`ts
const greet = (name: string) => \`Hello, \${name}\`;
\`\`\`

| A | B |
| - | - |
| 1 | 2 |
`,
);

const stop = () => {
  try { ps(`Get-Process -Name marklet -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq '${exe}' } | Stop-Process -Force`); } catch {}
};
stop();

const launch = async (file) => {
  spawn(exe, [file], { detached: true, stdio: "ignore" }).unref();
  let browser = null;
  for (let i = 0; i < 40 && !browser; i++) {
    try { browser = await chromium.connectOverCDP("http://127.0.0.1:9444", { timeout: 5000 }); } catch { await sleep(1000); }
  }
  if (!browser) throw new Error("the app did not start");
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? (await context.waitForEvent("page"));
  const messages = [];
  page.on("console", (m) => messages.push(`${m.type()}: ${m.text()}`));
  page.on("pageerror", (e) => messages.push(`pageerror: ${e}`));
  await page.waitForSelector(".cm-content", { state: "attached", timeout: 60000 });
  await sleep(1500);
  if (await page.locator(".modal").count()) await page.keyboard.press("Escape");
  return { browser, page, messages };
};
const loaded = (page, selector) => page.evaluate((s) => { const i = document.querySelector(s); return i ? i.complete && i.naturalWidth > 0 : null; }, selector);

try {
  let { browser, page, messages } = await launch(note);
  await page.waitForSelector(".markdown-body h1", { timeout: 20000 });
  await sleep(6000); // math, diagram and highlighting finish; images settle

  console.log("\nThe app still works under the policy");
  check("it runs from the built app, not the dev server", (await page.evaluate(() => location.origin)) === "http://tauri.localhost", await page.evaluate(() => location.origin));
  check("the note is shown", (await page.locator(".markdown-body h1").textContent()) === "Hostile note");
  check("a picture beside the note is shown", (await loaded(page, '.markdown-body img[alt="ok"]')) === true);
  check("math is drawn", (await page.locator(".markdown-body .katex").count()) >= 2);
  check("the diagram is drawn (light and dark)", (await page.locator(".markdown-body .mermaid-block svg .node").count()) === 6, await page.locator(".markdown-body .mermaid-block svg").count());
  check("code is highlighted", (await page.locator(".markdown-body .code-block pre span[style], .markdown-body .code-block pre span[class]").count()) > 0);
  check("the app's fonts loaded", await page.evaluate(() => document.fonts.check("14px Inter")));
  const violations = messages.filter((m) => /Content Security Policy|Refused to/i.test(m));
  const expected = violations.filter((m) => /inline (script|event handler)|asset\.localhost/i.test(m));
  check("the policy blocks nothing the app itself needs", violations.length === expected.length, violations.filter((m) => !expected.includes(m)));

  console.log("\nMore of the app under the policy");
  await page.keyboard.press("Control+4");
  await sleep(2500);
  check("Rich view shows the picture", await page.evaluate(() => [...document.querySelectorAll(".cm-content img")].some((i) => i.complete && i.naturalWidth > 0)), await page.evaluate(() => [...document.querySelectorAll(".cm-content img")].map((i) => i.src.slice(0, 80))));
  // The editor only draws what is in view: look at the top, then the end.
  const drawn = () => page.evaluate(() => ({ table: !!document.querySelector(".cm-content table"), math: !!document.querySelector(".cm-content .katex"), diagram: !!document.querySelector(".cm-content svg") }));
  const top = await drawn();
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await sleep(2500);
  const end = await drawn();
  check("Rich view draws the table, math and diagram", (top.table || end.table) && (top.math || end.math) && (top.diagram || end.diagram), { top, end });
  await page.keyboard.press("Control+Shift+P");
  await sleep(500);
  check("the command palette opens", (await page.locator("input").count()) > 0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+,");
  await sleep(500);
  check("Settings opens", (await page.locator(".modal.settings").count()) === 1);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+2");
  await sleep(1500);
  const later = messages.filter((m) => /Content Security Policy|Refused to/i.test(m) && !/inline (script|event handler)|asset\.localhost/i.test(m));
  check("still nothing the app needs is blocked", later.length === 0, later);
  check("no errors in the app", messages.filter((m) => /^pageerror/.test(m)).length === 0, messages.filter((m) => /^pageerror/.test(m)));

  console.log("\nWhat a hostile note tries");
  check("a text file named as a picture is not served", (await loaded(page, "#t-text")) === false);
  check("a private key named as a picture is not served", (await loaded(page, "#t-key")) === false);
  check("the old asset protocol is gone", (await loaded(page, "#t-old")) === false);
  check("a picture on a network share nobody opened is not fetched (raw HTML)", (await loaded(page, "#t-unc")) === false);
  check("nor through Markdown image syntax", (await loaded(page, '.markdown-body img[alt="unc-md"]')) === false);
  const status = await page.evaluate(async (url) => (await fetch(url).catch(() => ({ status: "blocked" }))).status, `http://localfile.localhost/${enc(wallpaper)}`);
  check("the protocol itself refuses that share", status === 403 || status === "blocked", status);
  // Other spellings of the same network path that Windows also opens.
  for (const spelling of [wallpaper.replace(/^\\\\/, "\\??\\UNC\\"), wallpaper.replace(/^\\\\/, "\\\\?\\UNC\\"), wallpaper.replace(/^\\\\/, "/??/UNC/").replace(/\\/g, "/")]) {
    const got = await page.evaluate(async (url) => (await fetch(url).catch(() => ({ status: "blocked" }))).status, `http://localfile.localhost/${enc(spelling)}`);
    check(`and refuses it spelled ${spelling.slice(0, 9)}…`, got === 403 || got === "blocked", got);
  }
  check("the image map is removed", (await page.locator(".markdown-body map, .markdown-body area, .markdown-body [usemap]").count()) === 0);
  check("scripts and event handlers in the note did not run", (await page.evaluate(() => window.__pwned ?? null)) === null, await page.evaluate(() => window.__pwned));

  console.log("\nIf markup got past the sanitizer anyway");
  const injected = await page.evaluate(async () => {
    const s = document.createElement("script");
    s.textContent = "window.__inline = 1";
    document.body.appendChild(s);
    const d = document.createElement("div");
    d.innerHTML = '<img src="x:" onerror="window.__handler = 1">';
    document.body.appendChild(d);
    // Code from a string, started by the page itself (the debugger that runs this check is exempt from the policy).
    try { setTimeout("window.__evald = 1", 0); } catch { /* blocked */ }
    await new Promise((r) => setTimeout(r, 800));
    return { inline: window.__inline ?? null, handler: window.__handler ?? null, evalRan: window.__evald === 1 };
  });
  check("an injected inline script does not run", injected.inline === null, injected);
  check("an injected event handler does not run", injected.handler === null, injected);
  check("eval is refused", injected.evalRan === false, injected);

  console.log("\nThe file commands");
  const invoke = (cmd, args) => page.evaluate(([c, a]) => window.__TAURI_INTERNALS__.invoke(c, a).then((v) => ({ ok: true, v: String(v).slice(0, 60) }), (e) => ({ ok: false, e: String(e) })), [cmd, args]);
  const bat = join(work, "dropped.bat");
  check("writing a program file is refused", (await invoke("write_file", { path: bat, text: "calc", lineEnding: "\n", bom: false })).ok === false && !existsSync(bat));
  check("creating a shortcut is refused", (await invoke("create_file", { path: join(work, "x.lnk") })).ok === false && !existsSync(join(work, "x.lnk")));
  check("renaming a note into a script is refused", (await invoke("rename_path", { from: note, to: join(notes, "Hostile.cmd") })).ok === false && existsSync(note));
  check("saving a 'picture' with a program's name is refused", (await invoke("save_image", { dir: notes, name: "run.exe", data: "AAAA" })).ok === false && !existsSync(join(notes, "run.exe")));
  check("copying a non-picture in as an image is refused", (await invoke("import_image", { dir: join(notes, "pics"), source: join(notes, "id_rsa") })).ok === false);
  check("embedding a non-picture for export is refused", (await invoke("read_image_data_uri", { path: join(notes, "id_rsa") })).ok === false);
  const okWrite = await invoke("write_file", { path: join(notes, "Saved.md"), text: "# saved\n", lineEnding: "\n", bom: false });
  check("a note is still saved", okWrite.ok && readFileSync(join(notes, "Saved.md"), "utf8") === "# saved\n", okWrite);
  const okEmbed = await invoke("read_image_data_uri", { path: join(notes, "pics", "a.png") });
  check("a real picture is still embedded for export", okEmbed.ok && okEmbed.v.startsWith("data:image/png;base64,"), okEmbed);

  console.log("\nThe window stays on the app");
  await page.evaluate(() => { location.href = "https://example.com/"; });
  await sleep(2500);
  check("it cannot be sent to a web page", (await page.evaluate(() => location.origin).catch((e) => String(e))) === "http://tauri.localhost");
  check("and the note is still there", (await page.locator(".markdown-body h1").textContent().catch(() => "")) === "Hostile note");
  await page.screenshot({ path: join(work, "hostile.png") });
  await browser.close();
  stop();
  await sleep(1500);

  console.log("\nA note opened from a network share");
  if (!existsSync(join(viaShare, "Hostile.md"))) {
    // The PC's own administrative share is only open to an administrator account.
    console.log(`  skip  this account cannot reach ${viaShare}`);
    throw null;
  }
  ({ browser, page, messages } = await launch(join(viaShare, "Hostile.md")));
  await page.waitForSelector(".markdown-body h1", { timeout: 20000 });
  await sleep(4000);
  check("its own pictures are shown", (await loaded(page, '.markdown-body img[alt="ok"]')) === true, await page.evaluate(() => document.querySelector('.markdown-body img[alt="ok"]')?.src));
  check("a picture on another server still is not", (await loaded(page, "#t-unc")) === false);
  await browser.close();
} catch (err) {
  if (err !== null) {
    console.error("could not finish:", err.stack ?? err);
    results.push(false);
  }
} finally {
  stop();
}
console.log(results.every(Boolean) ? "\nAll passed" : "\nFAILED");
process.exit(results.every(Boolean) ? 0 : 1);
