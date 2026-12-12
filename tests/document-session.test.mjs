import assert from "node:assert/strict";
import test from "node:test";
import { loadTsModule, nativeModuleScript } from "./ts-module-loader.mjs";

const noop = () => {};
const deferred = () => Promise.withResolvers();
const tick = () => new Promise(resolve => setImmediate(resolve));
const { StatisticsSession } = await loadTsModule("statistics-session", {
  "./backend-error": "export const backendErrorCode = error => error.code;",
});
const { defaultDisplayWindow, normalizeDisplayWindow } = await loadTsModule("display-adjustment");
const { DEFAULT_DESCRIPTOR } = await loadTsModule("types");
const { savePreferenceChanges } = await loadTsModule("preference-storage");
const baseInfo = { descriptor: DEFAULT_DESCRIPTOR, layout: { frameCount: 2 }, generation: 1 };
const events = [];
const stored = new Map();
globalThis.localStorage = {
  getItem: key => stored.get(key) ?? null,
  setItem: (key, value) => stored.set(key, value),
  removeItem: key => stored.delete(key),
};
globalThis.ResizeObserver = class { observe() {} };
const { StatisticsPanel } = await loadTsModule("statistics-panel", {
  "./i18n": "export const t = key => key;",
  "./statistics-chart": "export const groupLabel = key => key; export class StatisticsCharts { setLinkedPixel() {} dispose() {} }",
});
const state = await loadTsModule("statistics-view-state");
function panel(detached) {
  const root = { classList: { toggle: noop }, dataset: {}, querySelectorAll: () => [], querySelector: () => null };
  return new StatisticsPanel(root, { detached, onAction: noop });
}
const panelState = (viewResetRevision, chartHeightResetRevision = 0) => ({
  result: null, documentName: "example.raw", loading: false, error: null, roi: null,
  imageWidth: 40, imageHeight: 20, sideDockAvailable: true,
  viewResetRevision, viewResetLayout: "detached", chartHeightResetRevision,
});

test.beforeEach(() => {
  stored.clear();
  events.length = 0;
});

test("recreating a detached panel never replays an already applied format reset", () => {
  const main = panel(false), first = panel(true);
  for (const revision of [0, 1]) {
    main.setState(panelState(revision));
    first.setState(panelState(revision));
  }
  const saved = state.loadStatisticsViewState();
  saved.charts.histogram.visibleGroups = ["R"];
  saved.charts.histogram.xRange = { start: 2, end: 32 };
  saved.heights.detached.histogram = 444;
  state.saveStatisticsViewState(saved);
  const reopened = panel(true);
  reopened.setState(panelState(1));
  assert.deepEqual(state.loadStatisticsViewState(), saved);
  assert.deepEqual(reopened.viewState, saved);
  main.setState(panelState(1, 1));
  reopened.setState(panelState(1, 1));
  assert.deepEqual(reopened.viewState.charts, saved.charts);
  assert.equal(reopened.viewState.heights.detached.histogram, 240);
});

test("a format change while the detached window is closed resets its layout once", () => {
  const main = panel(false);
  main.setState(panelState(0));
  const saved = state.loadStatisticsViewState();
  saved.charts.row.visibleGroups = ["R"];
  saved.heights.detached.row = 470;
  saved.heights.side.row = 390;
  state.saveStatisticsViewState(saved);
  main.setState(panelState(1));
  const persisted = state.loadStatisticsViewState();
  assert.equal(persisted.heights.detached.row, 240);
  assert.equal(persisted.heights.side.row, 390);
  assert.equal(persisted.charts.row.visibleGroups, null);
});

// Exercise the actual document and viewport methods with controlled IPC and no WebGL context.
async function loadClass(file, name, bindings) {
  const js = await nativeModuleScript([file]);
  return Function(...Object.keys(bindings), js + "\nreturn " + name)(...Object.values(bindings));
}
const RawViewport = await loadClass("viewport", "RawViewport", {});
function analysis(request) {
  const task = { request, ...deferred() };
  events.push(task);
  return task.promise;
}
let submit;
const ErawApp = await loadClass("app", "ErawApp", {
  DEFAULT_DESCRIPTOR, defaultDisplayWindow, normalizeDisplayWindow, t: key => key, __ERAW_BUILD_TIME__: "", __ERAW_VERSION__: "test",
  savePreferenceChanges,
  updateDescriptor: descriptor => submit(descriptor),
});
function setup() {
  const app = Object.create(ErawApp.prototype);
  const viewport = Object.assign(Object.create(RawViewport.prototype), {
    document: baseInfo, frame: 0, overlayLayer: { clearSelection: noop },
    captureSession: { invalidate: noop },
    callbacks: { onSelectionChange: (...args) => app.onRoiSelectionChange(...args) },
    updatePointerPosition: noop, clearTextures: noop, fit: noop, requestDraw: noop, getSelection: () => null,
  });
  submit = async descriptor => ({ ...baseInfo, descriptor, generation: 2 });
  Object.assign(app, {
    viewport, descriptor: DEFAULT_DESCRIPTOR, document: baseInfo, frame: 0,
    commitRevision: 0, settings: { rememberDescriptor: true }, statisticsOpen: true,
    statistics: new StatisticsSession(analysis, async () => {}, noop), statisticsViewResetRevision: 0, statisticsDockPlacement: "side",
    readDescriptor: () => ({ ...DEFAULT_DESCRIPTOR, width: 32 }),
    reportRuntimeError: (error, key, duration, scope) => { app.issue = scope; },
  });
  for (const key of ["writeDescriptor", "cancelDisplayRangeCalculation", "clearRuntimeDiagnostic",
    "resetCoordinateLinkState", "updateDisplay", "updatePackingDependentUi", "updateCfaDependentUi",
    "updateDocumentUi", "syncStatisticsState", "updateWhiteBalanceAvailability", "setCanvasContextMenuOpen",
    "writeDisplayAdjustmentControls", "cancelWhiteBalanceOperation", "updateRoiPresentation"]) app[key] = noop;
  return app;
}

test("preference failure cannot split a committed descriptor from the viewport, and saving is retried", async () => {
  const app = setup();
  const write = localStorage.setItem;
  localStorage.setItem = () => { throw new Error("storage unavailable"); };
  try {
    await app.commitDescriptor();
    assert.equal(app.document.generation, 2);
    assert.equal(app.viewport.document, app.document);
    assert.equal(events.length, 1);
    assert.match(app.issue, /preference/);
  } finally {
    localStorage.setItem = write;
  }
  await app.commitDescriptor();
  assert.equal(JSON.parse(stored.get("eraw.rawDescriptor.v1")).width, 32);
  assert.equal(events.length, 1);
});

test("backend rejection restores controls without changing the active document or preferences", async () => {
  const app = setup();
  submit = async () => { throw new Error("descriptor rejected"); };
  let restored;
  app.writeDescriptor = value => { restored = value; };
  await app.commitDescriptor();
  assert.equal(app.document, baseInfo);
  assert.equal(app.viewport.document, baseInfo);
  assert.equal(restored, DEFAULT_DESCRIPTOR);
  assert.equal(events.length, 0);
  assert.equal(stored.size, 0);
  assert.equal(app.statisticsViewResetRevision, 0);
});

test("a dimension edit clears ROI and requests exactly one scan for the committed document", async () => {
  const app = setup();
  app.roiSource = "mouse";
  await app.commitDescriptor();
  assert.equal(app.roiSource, null);
  assert.equal(app.statisticsViewResetRevision, 1);
  assert.deepEqual(events.map(({request}) => [request.generation, request.frame, request.roi]),
    [[2, 0, { x: 0, y: 0, width: 32, height: DEFAULT_DESCRIPTOR.height }]]);
});

test("overlapping edits and flush wait for the newest submitted descriptor", async () => {
  const app = setup();
  const first = deferred(), next = deferred();
  let width = 32;
  app.readDescriptor = () => ({ ...DEFAULT_DESCRIPTOR, width });
  submit = d => d.width === 32 ? first.promise : next.promise;
  const task = app.commitDescriptor();
  await tick();
  width = 64;
  const editing = app.commitDescriptor();
  assert.equal(editing, task);
  let flushed = false;
  const flush = app.commitDescriptor().then(() => { flushed = true; });
  first.resolve({ ...baseInfo, descriptor: { ...DEFAULT_DESCRIPTOR, width: 32 }, generation: 2 });
  await tick();
  assert.equal(flushed, false);
  next.resolve({ ...baseInfo, descriptor: { ...DEFAULT_DESCRIPTOR, width: 64 }, generation: 3 });
  await Promise.all([task, editing, flush]);
  assert.equal(app.viewport.document.generation, 3);
  assert.equal(app.pendingDescriptorCommit, null);
  assert.equal(JSON.parse(stored.get("eraw.rawDescriptor.v1")).width, 64);
});

test("a clamped frame input is corrected without reloading the current frame", () => {
  const app = setup();
  const input = { value: "99" };
  app.get = () => input;
  app.frame = 1;
  app.setFrame(98);
  assert.equal(input.value, "2");
  assert.equal(app.frame, 1);
  assert.equal(events.length, 0);
});


const target = { generation: 1, frame: 0, roi: { x: 0, y: 0, width: 10, height: 12 } };

test("statistics ignore old failures, duplicate work and late completions after cancellation", async () => {
  const cancelled = [];
  const stats = new StatisticsSession(analysis, async revision => cancelled.push(revision), noop);
  const old = stats.request(target);
  const newer = { ...target, frame: 1 };
  const current = stats.request(newer);
  await stats.request({ ...newer, roi: { height: 12, width: 10, y: 0, x: 0 } });
  assert.equal(events.length, 2);
  events[0].reject({ code: "analysis_task_failed" });
  await old;
  assert.equal(stats.loading, true);
  events[1].resolve({ snapshot: events[1].request });
  await current;
  assert.equal(stats.result.snapshot.frame, 1);
  assert.equal(stats.error, null);
  await stats.request(newer);
  assert.equal(events.length, 2);
  const next = stats.request(target);
  stats.cancel();
  events[2].resolve({ snapshot: events[2].request });
  await next;
  assert.equal(stats.loading, false);
  assert.equal(stats.result, null);
  assert.equal(cancelled.length, 1);
  assert.ok(cancelled[0] > events[2].request.analysisRevision);
});

test("statistics report current failures and reject an unrelated result", async () => {
  const stats = new StatisticsSession(analysis, async () => {}, noop);
  const task = stats.request(target);
  events[0].reject({ code: "analysis_task_failed" });
  await task;
  assert.equal(stats.error.code, "analysis_task_failed");
  const retry = stats.request(target);
  events[1].resolve({ snapshot: { ...events[1].request, generation: 2 } });
  await retry;
  assert.equal(stats.error, null);
  assert.equal(stats.result, null);
  assert.equal(stats.loading, false);
});

test("unchanged startup parameters and disabled remembering never overwrite preferences", async () => {
  const app = setup();
  const updated = app.readDescriptor;
  app.readDescriptor = () => DEFAULT_DESCRIPTOR;
  await app.commitDescriptor();
  app.readDescriptor = updated;
  app.settings.rememberDescriptor = false;
  await app.commitDescriptor();
  assert.equal(app.viewport.document.generation, 2);
  assert.equal(stored.size, 0);
});

test("an intervening export or file operation prevents opening a second export snapshot", async () => {
  const app = setup();
  let opened = 0;
  app.exportDialog = { isOpen: false, open() { opened++; } };
  const pending = deferred();
  app.commitDescriptor = () => pending.promise;
  const attempt = app.openExport("originalCfa");
  app.exportDialog.isOpen = true;
  pending.resolve();
  await attempt;
  app.exportDialog.isOpen = false;
  app.fileOperationInProgress = true;
  await app.openExport("originalCfa");
  assert.equal(opened, 0);
});

test("output failures preserve stage, recovery status, system codes and Unicode backup paths", async () => {
  const backend = await loadTsModule("backend-error");
  const message = args => backend.localizeBackendError({
    code: "output_io_failed",
    arguments: { ioKind: "PermissionDenied", osCode: 5, ...args },
    cause: "模拟系统错误",
  }).message;
  const stages = ["create", "write", "flush", "backup", "commit"].map(stage => message({ stage }));
  assert.equal(new Set(stages).size, stages.length);
  for (const text of stages) assert.match(text, /PermissionDenied · 5/);
  const restored = message({ stage: "commit", restored: true });
  assert.ok(!stages.includes(restored));
  const failed = message({ stage: "restore", restoreIoKind: "NotFound", restoreOsCode: 2, backupPath: "D:/试验/图像.backup" });
  assert.ok(failed.includes("D:/试验/图像.backup"));
  assert.match(failed, /PermissionDenied · 5/);
  assert.match(failed, /NotFound · 2/);
  assert.doesNotMatch(failed, /模拟系统错误/);
});


test("changing bit depth resets only the display window, other edits preserve it", async () => {
  const app = setup();
  app.displayWindow = { blackPoint: 20, whitePoint: 800 };
  app.whiteBalance = { red: 1.7, blue: 2.1 };
  app.displayExposure = -1;
  await app.commitDescriptor();
  assert.deepEqual(app.displayWindow, { blackPoint: 20, whitePoint: 800 });
  app.readDescriptor = () => ({ ...app.descriptor, bitDepth: 12 });
  submit = async descriptor => ({ ...baseInfo, descriptor, generation: 3 });
  await app.commitDescriptor();
  assert.deepEqual(app.displayWindow, { blackPoint: 0, whitePoint: 4095 });
  assert.equal(app.displayExposure, -1);
  assert.deepEqual(app.whiteBalance, { red: 1.7, blue: 2.1 });
});

test("opening a compatible file restores shared levels, an unshared open starts at full range", () => {
  const app = setup();
  app.statisticsOpen = false;
  app.setDisplayMode = app.showToast = noop;
  app.viewport.setDisplayExposure = value => { app.viewport.exposure = value; };
  app.viewport.setFrame = noop;
  const shared = { exposure: 1.5, window: { blackPoint: 17, whitePoint: 222 } };
  app.applyOpenedDocument(baseInfo, 0, "fit", shared);
  assert.equal(app.viewport.exposure, 1.5);
  assert.deepEqual(app.displayWindow, shared.window);
  app.applyOpenedDocument(baseInfo, 0, "fit");
  assert.equal(app.viewport.exposure, 0);
  assert.deepEqual(app.displayWindow, defaultDisplayWindow(DEFAULT_DESCRIPTOR.bitDepth));
});

test("changing ROI while closed drops the previous summary without scanning", async () => {
  const app = setup();
  const pending = app.statistics.request(target);
  events[0].resolve({ snapshot: events[0].request });
  await pending;
  assert.ok(app.statistics.result);
  app.statisticsOpen = false;
  app.onRoiSelectionChange(null);
  assert.equal(app.statistics.result, null);
  assert.equal(events.length, 1);
});

test("failed chart saves are reported and retried without discarding the current view", () => {
  const changes = [];
  const main = panel(false);
  main.options.onPreferenceSave = saved => changes.push(saved);
  main.setState(panelState(0));
  const write = localStorage.setItem;
  localStorage.setItem = () => { throw new Error("storage unavailable"); };
  try {
    assert.doesNotThrow(() => main.resetView());
  } finally {
    localStorage.setItem = write;
  }
  main.resetView();
  assert.deepEqual(changes, [false, true]);
});
