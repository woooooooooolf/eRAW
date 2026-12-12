import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import { loadTsModule } from "./ts-module-loader.mjs";

const { ExportDialog, exportDialogTemplate } = await loadTsModule("export-dialog", {
  "./api": `
    export const chooseExportFile = (...args) => globalThis.exportApi.choose(...args);
    export const exportDocument = (...args) => globalThis.exportApi.write(...args);
    export const cancelRawExport = (...args) => globalThis.exportApi.cancel(...args);
  `,
  "./i18n": "export const t = key => key;",
});
const { DEFAULT_DESCRIPTOR, DEFAULT_PROCESSING_SETTINGS } = await loadTsModule("types");
const source = {
  path: "sample.raw", name: "sample.raw", descriptor: DEFAULT_DESCRIPTOR, generation: 7,
  layout: { frameCount: 3, completeFrameCount: 3 },
};
const success = {
  bytesWritten: 128, outputCfa: "RGGB", outputBitDepth: 10, clippedValues: 0,
  filledPixels: { red: 0, greenBlue: 0, greenRed: 0, blue: 0, mono: 0, rgb: 0 },
};

function control() {
  return Object.assign(new EventTarget(), {
    value: "", disabled: false, hidden: false, open: false,
    showModal() { this.open = true; },
    close() { this.open = false; },
    toggleAttribute(name, value) { this[name] = value; },
    setAttribute(name, value) { this[name] = value; },
    querySelectorAll() { return []; },
  });
}

// Use production dialog listeners, validation and request building. Only native
// calls and the small part of the DOM touched by these scenarios are simulated.
function setup(t) {
  const choices = [], writes = [], cancels = [], messages = [];
  function start(queue, details) {
    const pending = Promise.withResolvers();
    queue.push({ ...pending, ...details });
    return pending.promise;
  }
  globalThis.exportApi = {
    choose: path => start(choices, { path }),
    write: (request, revision, progress) => start(writes, { request, revision, progress }),
    cancel: revision => start(cancels, { revision }),
  };
  t.after(() => { delete globalThis.exportApi; });

  const fields = [];
  const elements = new Map();
  for (const [, tag, id] of exportDialogTemplate().matchAll(/<(\w+)[^>]*\bid="([^"]+)"/g)) {
    const element = control();
    elements.set(id, element);
    if (tag === "input" || tag === "select") fields.push(element);
  }
  const get = id => elements.get(id);
  const modal = get("export-dialog");
  const rangeButton = control();
  get("export-form").querySelectorAll = selector => {
    assert.equal(selector, "input, select, [data-range-mode]");
    return [...fields, rangeButton];
  };
  const root = {
    querySelector: selector => selector.startsWith("#") ? get(selector.slice(1)) : null,
    querySelectorAll: () => [],
  };
  const dialog = new ExportDialog(root, { onSuccess: message => messages.push(message) });
  const open = (file = source) => dialog.open(file, 1, DEFAULT_PROCESSING_SETTINGS, "originalCfa");
  open();
  const submit = () => get("export-form").dispatchEvent(new Event("submit", { cancelable: true }));
  const escape = () => {
    // Model the default browser action for an unhandled HTMLDialogElement cancel.
    if (modal.dispatchEvent(new Event("cancel", { cancelable: true }))) modal.close();
  };
  async function beginWrite() {
    submit();
    choices.at(-1).resolve("out.raw");
    await settle();
    return writes.at(-1);
  }
  return { choices, writes, cancels, messages, get, modal, rangeButton, dialog, open, submit, escape, beginWrite };
}

test("idle Escape still closes and one pending save dialog owns the validated form", async t => {
  const h = setup(t);
  h.escape();
  assert.equal(h.dialog.isOpen, false);
  h.open();
  h.get("crop-width").value = "50";
  h.submit();
  h.submit();
  assert.equal(h.choices.length, 1);
  assert.equal(h.choices[0].path, "sample_extracted.raw");
  assert.equal(h.get("crop-width").disabled, true);
  assert.equal(h.get("export-packing").disabled, true);
  assert.equal(h.rangeButton.disabled, true);
  assert.equal(h.get("confirm-export").disabled, true);
  h.open({ ...source, generation: 8 });
  h.get("crop-width").value = "60"; // Programmatic change during the native prompt.
  h.choices[0].resolve("out.raw");
  await settle();
  assert.equal(h.writes.length, 1);
  const { request, resolve } = h.writes[0];
  assert.equal(request.sourceGeneration, 7);
  assert.equal(request.currentFrame, 1);
  assert.equal(request.cropWidth, 50);
  h.writes[0].progress({ completedRows: 1000, totalRows: 1000 });
  assert.equal(h.get("export-progress").value, 100);
  assert.equal(h.get("crop-width").disabled, true);
  resolve(success);
  await settle();
  assert.deepEqual(h.messages, ["export.success"]);
  assert.equal(h.dialog.isOpen, false);
});

test("Escape while choosing discards a late path without starting native output", async t => {
  const h = setup(t);
  h.submit();
  h.escape();
  assert.equal(h.modal.open, true);
  h.choices[0].resolve("late.raw");
  await settle();
  assert.equal(h.cancels.length, 0);
  assert.equal(h.writes.length, 0);
  assert.equal(h.get("confirm-export").disabled, false);
  h.escape();
  assert.equal(h.dialog.isOpen, false);
});

test("Escape and Cancel request cancellation once and keep the dialog locked until the writer exits", async t => {
  const h = setup(t);
  const write = await h.beginWrite();
  write.progress({ completedRows: 999, totalRows: 1000 });
  assert.equal(h.get("export-progress").value, 99);
  h.escape();
  h.escape();
  h.get("cancel-export").dispatchEvent(new Event("click"));
  assert.equal(h.modal.open, true);
  assert.equal(h.cancels.length, 1);
  assert.ok(h.cancels[0].revision > write.revision);
  h.cancels[0].resolve();
  await settle();
  write.progress({ completedRows: 5, totalRows: 10 });
  assert.equal(h.get("export-message").textContent, "export.cancelling");
  assert.equal(h.get("cancel-export").disabled, true);
  h.submit();
  assert.equal(h.choices.length, 1);
  write.reject({ code: "export_cancelled" });
  await settle();
  assert.equal(h.get("export-message").textContent, "export.cancelled");
  assert.equal(h.get("confirm-export").disabled, false);
  assert.equal(h.get("crop-width").disabled, false);
  assert.equal(h.rangeButton.disabled, false);
  assert.equal(h.modal.open, true);
});

test("a late cancellation failure and old progress cannot affect a retried write", async t => {
  const h = setup(t);
  const first = await h.beginWrite();
  h.get("cancel-export").dispatchEvent(new Event("click"));
  first.reject({ code: "export_cancelled" });
  await settle();
  const second = await h.beginWrite();
  assert.ok(second.revision > h.cancels[0].revision);
  first.progress({ completedRows: 6, totalRows: 10 });
  h.cancels[0].reject(new Error("late failure"));
  await settle();
  assert.equal(h.get("export-progress").value, 0);
  assert.equal(h.get("export-message").textContent, "export.writing");
  assert.equal(h.get("confirm-export").disabled, true);
  second.resolve(success);
  await settle();
  assert.deepEqual(h.messages, ["export.success"]);
});

test("cancellation IPC failures allow retry and an already committed result still reports success", async t => {
  const h = setup(t);
  const write = await h.beginWrite();
  h.get("cancel-export").dispatchEvent(new Event("click"));
  h.cancels[0].reject(new Error("cancel failed"));
  await settle();
  assert.equal(h.get("cancel-export").disabled, false);
  assert.equal(h.get("export-message").textContent, "cancel failed");
  h.escape();
  assert.ok(h.cancels[1].revision > h.cancels[0].revision);
  write.resolve(success);
  h.cancels[1].resolve();
  await settle();
  assert.deepEqual(h.messages, ["export.success"]);
  assert.equal(h.dialog.isOpen, false);
});

test("a failed native write keeps the dialog editable and reports the failure", async t => {
  const h = setup(t);
  const write = await h.beginWrite();
  write.reject({ code: "export_task_failed" });
  await settle();
  assert.equal(h.modal.open, true);
  assert.equal(h.get("export-message").textContent, "backend.exportTaskFailed");
  assert.equal(h.get("crop-width").disabled, false);
  assert.equal(h.get("confirm-export").disabled, false);
  assert.deepEqual(h.messages, []);
  h.escape();
  assert.equal(h.dialog.isOpen, false);
});

test("losing the modal does not release the file-operation guard while an export is active", async t => {
  const h = setup(t);
  const write = await h.beginWrite();
  h.modal.close();
  assert.equal(h.dialog.isOpen, true);
  h.open();
  assert.equal(h.modal.open, false);
  write.resolve(success);
  await settle();
  assert.equal(h.dialog.isOpen, false);
});

test("cancelled or failed path selection keeps packing-dependent fields locked correctly", async t => {
  const h = setup(t);
  const packing = h.get("export-packing"), depth = h.get("export-depth");
  for (const [format, bits] of [["unpacked8", 8], ["mipiRaw10", 10], ["mipiRaw12", 12], ["mipiRaw14", 14]]) {
    packing.value = format;
    packing.dispatchEvent(new Event("change"));
    assert.equal(depth.value, String(bits));
    h.submit();
    h.choices.at(-1).resolve(null);
    await settle();
    assert.equal(depth.disabled, true);
    assert.equal(h.get("export-endian").disabled, true);
    assert.equal(packing.disabled, false);
  }
  packing.value = "unpacked16";
  packing.dispatchEvent(new Event("change"));
  h.submit();
  h.choices.at(-1).reject(new Error("picker failed"));
  await settle();
  assert.equal(h.get("export-message").textContent, "picker failed");
  assert.equal(depth.disabled, false);
  assert.equal(h.get("export-endian").disabled, false);
  assert.equal(h.get("confirm-export").disabled, false);
  assert.equal(h.writes.length, 0);
});
