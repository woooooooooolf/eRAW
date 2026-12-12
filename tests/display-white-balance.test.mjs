import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const [source, appSource, displaySource, keyboardSource] = await Promise.all([
  readFile(new URL("../src/display-white-balance.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/app.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/display-adjustment.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/keyboard-shortcuts.ts", import.meta.url), "utf8"),
]);
const compile = source => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const importSource = source => import("data:text/javascript;base64," + Buffer.from(compile(source)).toString("base64"));
const balance = await importSource(source);
const display = await importSource(displaySource);
const keyboard = await importSource(keyboardSource);

test("white-balance input commits preserve invalid entries' previous value and accept sub-unit gains", () => {
  assert.deepEqual(balance.defaultWhiteBalance(), { red: 1, blue: 1 });
  assert.equal(balance.normalizeWhiteBalanceGain("", 2.5), 2.5);
  assert.equal(balance.normalizeWhiteBalanceGain("invalid", 2.5), 2.5);
  assert.equal(balance.normalizeWhiteBalanceGain(null, 2.5), 2.5);
  assert.equal(balance.normalizeWhiteBalanceGain(Infinity, 2.5), 2.5);
  assert.equal(balance.normalizeWhiteBalanceGain(-5), 0.01);
  assert.equal(balance.normalizeWhiteBalanceGain(99), 16);
  assert.equal(balance.normalizeWhiteBalanceGain("0.125"), 0.125);
  assert.equal(balance.normalizeWhiteBalanceGain(2.3456), 2.346);
});

test("display white balance applies only to reconstructed color and single-channel intensities", () => {
  const gains = { red: 2, blue: 4 };
  for (const cfa of ["RGGB", "BGGR", "GBRG", "GRBG", "QRGGB", "QBGGR", "QGBRG", "QGRBG"]) {
    assert.deepEqual(balance.whiteBalanceGains(gains, cfa, "demosaic"), [2, 1, 4]);
    assert.deepEqual(balance.whiteBalanceGains(gains, cfa, "red"), [2, 2, 2]);
    assert.deepEqual(balance.whiteBalanceGains(gains, cfa, "green"), [1, 1, 1]);
    assert.deepEqual(balance.whiteBalanceGains(gains, cfa, "blue"), [4, 4, 4]);
    for (const mode of ["raw", "bayer", "remosaic"]) {
      assert.equal(balance.whiteBalanceAvailable(cfa, mode), false);
      assert.deepEqual(balance.whiteBalanceGains(gains, cfa, mode), [1, 1, 1]);
    }
  }
  for (const mode of ["raw", "bayer", "remosaic", "demosaic", "red", "green", "blue"]) {
    assert.equal(balance.whiteBalanceAvailable("MONO", mode), false);
    assert.deepEqual(balance.whiteBalanceGains(gains, "MONO", mode), [1, 1, 1]);
  }
});

test("spot sampling uses bounded source coordinates independent of zoom and preserves small-image edges", () => {
  assert.deepEqual(balance.whiteBalanceSampleRect({ x: 100.9, y: 200.7 }, 400, 300), { x: 84, y: 184, width: 32, height: 32 });
  assert.deepEqual(balance.whiteBalanceSampleRect({ x: 0, y: 0 }, 400, 300), { x: 0, y: 0, width: 32, height: 32 });
  assert.deepEqual(balance.whiteBalanceSampleRect({ x: 399, y: 299 }, 400, 300), { x: 368, y: 268, width: 32, height: 32 });
  assert.deepEqual(balance.whiteBalanceSampleRect({ x: 1, y: 3 }, 8, 6), { x: 0, y: 0, width: 8, height: 6 });
  for (const point of [{ x: -1, y: 0 }, { x: 400, y: 0 }, { x: NaN, y: 0 }]) {
    assert.equal(balance.whiteBalanceSampleRect(point, 400, 300), null);
  }
});

test("display contrast uses gain after black subtraction and before clipping", () => {
  assert.equal(display.displayValueToUnit(600, { blackPoint: 64, whitePoint: 464 }, 0, 0.5), 0.67);
  assert.equal(display.displayValueToUnit(164, { blackPoint: 64, whitePoint: 464 }, 0, 2), 0.5);
});

const ast = ts.createSourceFile("app.ts", appSource, ts.ScriptTarget.ES2022, true);
const appClass = ast.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === "ErawApp");
const methodNames = ["cancelWhiteBalanceOperation", "setWhiteBalanceGain", "estimateWhiteBalance", "resetDisplayAdjustment", "whiteBalanceIsAvailable", "onKeyDown"];
const methods = methodNames.map(name => {
  const method = appClass.members.find(node => node.name?.getText(ast) === name);
  assert.ok(method, name);
  return method.getText(ast);
});
const harnessSource = compile("class WhiteBalanceHarness {\n" + methods.join("\n") + "\n}");
const createClass = new Function("estimateRawWhiteBalance", "cancelRawWhiteBalance", "t", "backendErrorCode",
  "localizeBackendError", "normalizeWhiteBalanceGain", "defaultDisplayWindow", "whiteBalanceAvailable", "matchesShortcut",
  harnessSource + "\nreturn WhiteBalanceHarness;");

function harness() {
  const requests = [];
  const cancellations = [];
  const Klass = createClass(
    request => new Promise((resolve, reject) => requests.push({ request, resolve, reject })),
    revision => { cancellations.push(revision); return Promise.resolve(); },
    (key, values) => key + JSON.stringify(values ?? {}),
    error => error?.code,
    error => ({ message: error?.code ?? String(error) }),
    balance.normalizeWhiteBalanceGain, display.defaultDisplayWindow, balance.whiteBalanceAvailable, keyboard.matchesShortcut,
  );
  const app = new Klass();
  Object.assign(app, {
    previewOffset: 0, whiteBalance: { red: 1, blue: 1 }, whiteBalanceRevision: 0, whiteBalanceLoading: false, whiteBalancePicking: false,
    document: { generation: 7, layout: { frameCount: 3 }, descriptor: { bitDepth: 10 } },
    descriptor: { cfa: "RGGB", bitDepth: 10 }, displayMode: "demosaic", frame: 0,
    displayWindow: { blackPoint: 64, whitePoint: 464 }, fileOperationInProgress: false, pendingDescriptorCommit: null,
    viewport: { setWhiteBalancePicker() {}, setDisplayExposure() {}, cancelSelection: () => false },
    modalOpen: false, menuOpen: false, diagnosticsOpen: false,
    root: { querySelector(selector) {
      if (selector === "dialog[open]") return app.modalOpen ? {} : null;
      if (selector === ".app-shell") return { classList: { contains: () => app.diagnosticsOpen } };
      return null;
    } },
    shortcutMenuIsOpen() { return this.menuOpen; },
    shortcutTargetIsEditable: () => false,
    setLanguageMenuOpen() { this.menuOpen = false; }, setThemeMenuOpen() {},
    setUtilityMenuOpen() {}, setExportMenuOpen() {}, setCanvasContextMenuOpen() {},
    setDiagnosticsOpen(value) { this.diagnosticsOpen = value; },
    updateWhiteBalanceAvailability() {}, writeWhiteBalanceControls() {}, updateDisplay() {},
    writeDisplayAdjustmentControls() {}, showToast() {},
    cancelDisplayRangeCalculation() { this.cancelWhiteBalanceOperation(); },
  });
  return { app, requests, cancellations };
}
function result(request, gains = { red: 2, blue: 4 }) {
  return { generation: request.generation, whiteBalanceRevision: request.whiteBalanceRevision,
    previewOffset: request.previewOffset, frame: request.frame, whiteBalance: gains };
}

test("manual gain edits cancel only pending estimation and cannot be overwritten by its late result", async () => {
  const { app, requests, cancellations } = harness();
  const pending = app.estimateWhiteBalance(null, "frame");
  assert.equal(app.whiteBalanceLoading, true);
  app.setWhiteBalanceGain("red", "1.75");
  requests[0].resolve(result(requests[0].request));
  await pending;
  assert.deepEqual(app.whiteBalance, { red: 1.75, blue: 1 });
  assert.equal(app.whiteBalanceLoading, false);
  assert.equal(cancellations.length, 1);
});

test("stale file/frame/black-point/preview-offset results never replace already applied gains", async () => {
  for (const change of [
    app => { app.document = { ...app.document, generation: 8 }; },
    app => { app.frame = 1; },
    app => { app.previewOffset = 17; },
    app => { app.displayWindow = { blackPoint: 65, whitePoint: 464 }; },
  ]) {
    const { app, requests } = harness();
    app.whiteBalance = { red: 1.5, blue: 2.25 };
    const pending = app.estimateWhiteBalance(null, "frame");
    change(app);
    requests[0].resolve(result(requests[0].request));
    await pending;
    assert.deepEqual(app.whiteBalance, { red: 1.5, blue: 2.25 });
  }
});

test("an older task completing cannot clear or overwrite a newer task's state", async () => {
  const { app, requests } = harness();
  const first = app.estimateWhiteBalance(null, "frame");
  const second = app.estimateWhiteBalance({ x: 10, y: 20, width: 32, height: 32 }, "roi");
  requests[0].resolve(result(requests[0].request, { red: 9, blue: 8 }));
  await first;
  assert.equal(app.whiteBalanceLoading, true);
  assert.deepEqual(app.whiteBalance, { red: 1, blue: 1 });
  requests[1].resolve(result(requests[1].request));
  await second;
  assert.deepEqual(app.whiteBalance, { red: 2, blue: 4 });
  assert.equal(app.whiteBalanceLoading, false);
});

test("ordinary display resets and bit-depth changes preserve session-wide white balance", () => {
  const { app } = harness();
  app.whiteBalance = { red: 2.5, blue: 3.75 };
  for (const depth of [8, 16, 10, 12]) {
    app.resetDisplayAdjustment(depth);
    assert.deepEqual(app.whiteBalance, { red: 2.5, blue: 3.75 });
    assert.equal(app.displayWindow.whitePoint, 2 ** depth - 1);
  }
});

test("Escape gives foreground dialogs, menus and diagnostics priority over a background white-balance picker", () => {
  for (const overlay of ["modalOpen", "menuOpen", "diagnosticsOpen", null]) {
    const { app, cancellations } = harness();
    app.whiteBalancePicking = true;
    app.whiteBalance = { red: 1.75, blue: 2.25 };
    if (overlay) app[overlay] = true;
    const event = { key: "Escape", defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; } };
    app.onKeyDown(event);
    assert.deepEqual(app.whiteBalance, { red: 1.75, blue: 2.25 });
    if (overlay === "modalOpen") {
      assert.equal(event.defaultPrevented, false, "native dialog cancel must remain available");
      assert.equal(app.whiteBalancePicking, true);
    } else if (overlay) {
      assert.equal(app[overlay], false);
      assert.equal(app.whiteBalancePicking, true);
    } else {
      assert.equal(app.whiteBalancePicking, false);
      assert.equal(event.defaultPrevented, true);
    }
    assert.equal(cancellations.length, overlay ? 0 : 1);
  }
});
