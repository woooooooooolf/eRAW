import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function transpile(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  return ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
}

function dataUrl(source) {
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}

const [i18nSource, missingSource, themeSource, settingsSource] = await Promise.all([
  transpile("../src/i18n.ts"),
  transpile("../src/missing-pixel-rendering.ts"),
  transpile("../src/theme-catalog.ts"),
  transpile("../src/app-settings.ts"),
]);
const pixelGridSource = await transpile("../src/pixel-grid-rendering.ts");
const settingsWithDependencies = settingsSource
  .replaceAll('"./i18n"', JSON.stringify(dataUrl(i18nSource)))
  .replaceAll('"./missing-pixel-rendering"', JSON.stringify(dataUrl(missingSource)))
  .replaceAll('"./pixel-grid-rendering"', JSON.stringify(dataUrl(pixelGridSource)))
  .replaceAll('"./theme-catalog"', JSON.stringify(dataUrl(themeSource)));
const settings = await import(dataUrl(settingsWithDependencies));

test("legacy settings gain new presentation defaults without losing valid values", () => {
  const parsed = settings.parseAppSettings({
    theme: "dark-violet",
    language: "fr",
    sidebarWidth: 412.9,
    openView: "actual",
  });

  assert.equal(parsed.theme, "dark-violet");
  assert.equal(parsed.language, "fr");
  assert.equal(parsed.sidebarWidth, 412);
  assert.equal(parsed.openView, "actual");
  assert.equal(parsed.fileListDock, "bottom");
  assert.equal(parsed.fileListViewMode, "columns");
  assert.equal(parsed.pixelGridColor, "#8ecde4");
  assert.equal(parsed.missingPixelPattern, "darkCheckerboard");
  assert.equal(parsed.missingPixelColor, "#808080");
});

test("new themes and presentation preferences survive settings parsing", () => {
  const parsed = settings.parseAppSettings({
    theme: "light-flat",
    channelRendering: "grayscale",
    pixelGridColor: "#Ff00Aa",
    missingPixelPattern: "solid",
    missingPixelColor: "#A1b2C3",
  });

  assert.equal(parsed.theme, "light-flat");
  assert.equal(parsed.channelRendering, "grayscale");
  assert.equal(parsed.pixelGridColor, "#ff00aa");
  assert.equal(parsed.missingPixelPattern, "solid");
  assert.equal(parsed.missingPixelColor, "#a1b2c3");
});

test("invalid settings fall back and sidebar width stays bounded", () => {
  const invalid = settings.parseAppSettings({
    theme: "unknown",
    language: "ko",
    wheelSpeed: "instant",
    pixelGridColor: "cyan",
    missingPixelColor: "red",
    sidebarWidth: Number.NaN,
  });
  assert.deepEqual(invalid, settings.DEFAULT_SETTINGS);

  assert.equal(
    settings.parseAppSettings({ sidebarWidth: -100 }).sidebarWidth,
    settings.MIN_SIDEBAR_WIDTH,
  );
  assert.equal(
    settings.parseAppSettings({ sidebarWidth: 10_000 }).sidebarWidth,
    settings.MAX_SIDEBAR_WIDTH,
  );
  assert.deepEqual(settings.parseAppSettings(null), settings.DEFAULT_SETTINGS);
});

test("file-list legacy docking migrates without enabling statistics", () => {
  const parsed = settings.parseAppSettings({ fileListDock: "statistics" });
  assert.equal(parsed.fileListDock, "opposite");
  assert.equal(parsed.fileListViewMode, "single");
  assert.equal(parsed.fileListWidth, 280);
  assert.equal(parsed.fileListHeight, 190);
});

test("file-list mode defaults follow position and explicit saved choices survive", () => {
  assert.equal(settings.parseAppSettings({ fileListDock: "bottom" }).fileListViewMode, "columns");
  assert.equal(settings.parseAppSettings({ fileListDock: "opposite" }).fileListViewMode, "single");
  const saved = settings.parseAppSettings({ fileListDock: "bottom", fileListViewMode: "single", fileListWidth: 376.6, fileListHeight: 240 });
  assert.equal(saved.fileListDock, "bottom");
  assert.equal(saved.fileListViewMode, "single");
  assert.equal(saved.fileListWidth, 377);
  assert.equal(saved.fileListHeight, 240);
  assert.equal(settings.parseAppSettings({ fileListDock: "parameters", fileListViewMode: "columns" }).fileListViewMode, "columns");
});

test("file-list preferences reject invalid modes and keep side dimensions bounded", () => {
  assert.equal(settings.parseAppSettings({ fileListDock: "bottom", fileListViewMode: "tiles" }).fileListViewMode, "columns");
  assert.equal(settings.parseAppSettings({ fileListWidth: -10 }).fileListWidth, 200);
  assert.equal(settings.parseAppSettings({ fileListWidth: 10000 }).fileListWidth, 560);
  assert.deepEqual(settings.parseAppSettings({ fileListDock: "bad", fileListViewMode: "bad", fileListWidth: Number.NaN }), settings.DEFAULT_SETTINGS);
});
