import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadTsModule } from "./ts-module-loader.mjs";

const root = new URL("../", import.meta.url);
const [appSource, styleSource, i18nSource, packageSource, apiSource, commandsSource, backendSource] = await Promise.all([
  readFile(new URL("src/app.ts", root), "utf8"),
  readFile(new URL("src/styles.css", root), "utf8"),
  readFile(new URL("src/i18n.ts", root), "utf8"),
  readFile(new URL("package.json", root), "utf8"),
  readFile(new URL("src/api.ts", root), "utf8"),
  readFile(new URL("src-tauri/src/commands.rs", root), "utf8"),
  readFile(new URL("src-tauri/src/lib.rs", root), "utf8"),
]);

const aboutSource = await readFile(new URL("src/about-dialog.ts", root), "utf8");

test("About presents minimal branding and a localized repository link", () => {
  assert.doesNotMatch(appSource, /RAW SENSOR LAB|RAW 传感器实验室/);
  assert.doesNotMatch(i18nSource, /"about\.lab"/);
  assert.match(aboutSource, /<h2 class="about-product-name">eRAW<\/h2>/);
  assert.match(styleSource, /\.about-product-name\s*\{[^}]*linear-gradient\([^}]*background-clip:\s*text/s);
  assert.match(aboutSource, /id="about-repository"[^>]*href="https:\/\/github\.com\/woooooooooolf\/eRAW"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  assert.match(appSource, /text\("#about-repository strong", "about\.repository"\)/);
  assert.doesNotMatch(appSource + i18nSource, /repositoryAvailability|以仓库实际公开情况为准/);
  assert.match(apiSource, /invoke\("open_project_repository"\)/);
  assert.match(commandsSource, /pub fn open_project_repository\(app: tauri::AppHandle\)/);
  assert.match(commandsSource, /open_url\(env!\("CARGO_PKG_REPOSITORY"\), None::<&str>\)/);
  assert.match(backendSource, /open_js_links_on_click\(false\)/);
  assert.doesNotMatch(packageSource, /plugin-opener/);
});

test("About keeps each engineering model together when the credit wraps", async () => {
  const { aboutDialogTemplate } = await loadTsModule("about-dialog");
  const markup = aboutDialogTemplate(JSON.parse(packageSource).version, "2026-12-12T00:00:00Z", "icon.svg");
  const credit = markup.match(/<strong>Codex \((.*?)\)<\/strong>/)?.[1];
  assert.ok(credit);
  assert.deepEqual(credit.split("/<wbr>"), [
    "<bdi>GPT-5.6 Sol</bdi>", "<bdi>GPT-6.1 Sol</bdi>", "<bdi>GPT-6.3 Astra</bdi>",
  ]);
  assert.match(styleSource, /\.about-credits bdi\s*\{[^}]*white-space:\s*nowrap/);
});
