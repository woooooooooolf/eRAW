import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadTsModule } from "./ts-module-loader.mjs";

function dataUrl(source) {
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}

const [captureSource, appSource, apiSource, outputSource, capabilitySource, exportDialogSource, commandsSource] = await Promise.all([
  readFile(new URL("../src/image-capture.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/app.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/api.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/image-output.ts", import.meta.url), "utf8"),
  readFile(new URL("../src-tauri/capabilities/default.json", import.meta.url), "utf8"),
  readFile(new URL("../src/export-dialog.ts", import.meta.url), "utf8"),
  readFile(new URL("../src-tauri/src/commands.rs", import.meta.url), "utf8"),
]);
const capture = await loadTsModule("image-capture", {
  "./api": "export async function renderTile() { return new Uint8Array(); }",
});

test("full preview selects the highest-resolution LOD whose long edge is at most 4096 px", () => {
  assert.deepEqual(capture.previewDimensions(1920, 1080), {
    level: 0,
    scale: 1,
    width: 1920,
    height: 1080,
  });
  assert.deepEqual(capture.previewDimensions(8192, 4096), {
    level: 1,
    scale: 2,
    width: 4096,
    height: 2048,
  });
  const huge = capture.previewDimensions(100000, 100000);
  assert.ok(Math.max(huge.width, huge.height) <= 4096);
  assert.equal(huge.level, 5);
});

test("preview maps DN once, preserves missing-pixel phase and uses explicit CFA sites", () => {
  const presentation = { cfa: "RGGB", mode: "raw", channelRendering: "color",
    displayWindow: { blackPoint: 0, whitePoint: 255 }, whiteBalance: { red: 1, blue: 1 },
    displayExposure: 0, missingPixelAppearance: { pattern: "darkCheckerboard", color: "#808080" } };
  const words = new Uint16Array(256 * 256 * 2);
  words.set([1, 254], 255 * 2);
  const rgba = capture.applyPreviewPresentation(new Uint8Array(words.buffer), 0, 0, presentation);
  const expectedAt255 = Math.floor(255 / 12) % 2 === 0 ? [73, 81, 92, 255] : [41, 47, 55, 255];
  assert.deepEqual([...rgba.slice(255 * 4, 256 * 4)], expectedAt255);
  assert.deepEqual([...rgba.slice(0, 4)], [0, 0, 0, 0]);
  const missing = new Uint8Array(new Uint16Array([0, 254]).buffer);
  const next = capture.applyPreviewPresentation(missing, 256, 0, presentation, 1);
  const expectedAt256 = Math.floor(256 / 12) % 2 === 0 ? [73, 81, 92, 255] : [41, 47, 55, 255];
  assert.deepEqual([...next], expectedAt256);
  for (const [site, expected] of [[0, [100,100,100,255]], [1, [100,0,0,255]], [2, [0,100,0,255]], [3, [0,0,100,255]]]) {
    const data = new Uint8Array(new Uint16Array([100, 255 | site << 8]).buffer);
    assert.deepEqual([...capture.applyPreviewPresentation(data, 0, 0, presentation, 1)], expected);
  }
  const channel = new Uint8Array(new Uint16Array([64, 255]).buffer);
  assert.deepEqual([...capture.applyPreviewPresentation(channel, 0, 0,
    { ...presentation, mode: "red", displayExposure: 1 }, 1)], [128,0,0,255]);
  const rgb = new Uint8Array(new Uint16Array([100,100,100,255]).buffer);
  assert.deepEqual([...capture.applyPreviewPresentation(rgb, 0, 0,
    { ...presentation, mode: "demosaic", whiteBalance: { red: 2, blue: 4 } }, 1)], [50,25,100,255]);
});

test("native context menus are suppressed globally and the canvas menu exposes only four capture actions", () => {
  assert.match(appSource, /document\.addEventListener\("contextmenu", \(event\) => this\.onContextMenu\(event\)\)/);
  assert.match(appSource, /private onContextMenu\(event: MouseEvent\): void \{\s*event\.preventDefault\(\)/);
  assert.match(appSource, /target\.closest\("#viewport"\)/);
  assert.match(appSource, /!this\.document\?\.layout\.frameCount/);
  assert.match(appSource, /this\.viewport\.consumeContextMenuSuppression\(\)/);
  const actions = [...appSource.matchAll(/data-capture-kind="(current|preview)" data-capture-destination="(save|copy)"/g)]
    .map((match) => `${match[1]}:${match[2]}`);
  assert.deepEqual(actions, ["current:save", "current:copy", "preview:save", "preview:copy"]);
  assert.doesNotMatch(appSource, /发送标签页到你的设备/);
});

test("save and clipboard actions consume the same captured canvas", () => {
  assert.match(appSource, /const canvas = kind === "current"[\s\S]*?this\.viewport\.captureFullPreview\(captureJob\)/);
  assert.match(appSource, /saveCanvasPng\(canvas, path, captureJob\)/);
  assert.match(appSource, /copyCanvasImage\(canvas, captureJob\)/);
  assert.match(apiSource, /invoke\("save_png", \{ path, png \}\)/);
  assert.match(outputSource, /canvasToPngBlob\(canvas\)/);
  assert.match(outputSource, /Image\.new\(canvasRgba\(canvas\), canvas\.width, canvas\.height\)/);
  assert.ok(JSON.parse(capabilitySource).permissions.includes("clipboard-manager:allow-write-image"));
});

test("RAW export reports progress and supports cooperative cancellation", () => {
  assert.match(apiSource, /new Channel<ExportProgress>\(\)/);
  assert.match(apiSource, /invoke\("cancel_raw_export", \{ exportRevision \}\)/);
  assert.match(exportDialogSource, /id="export-progress"/);
  assert.match(exportDialogSource, /cancelRawExport\(this\.exportRevision\)/);
  assert.match(exportDialogSource, /progressElement\.value = percent/);
  assert.match(commandsSource, /Channel<ExportProgress>/);
  assert.match(commandsSource, /export_raw_cancellable/);
});
