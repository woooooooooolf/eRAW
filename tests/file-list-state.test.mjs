import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/file-list-state.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
function loadFileList(windowsPaths) {
  const code = `const __ERAW_WINDOWS_PATHS__ = ${windowsPaths};\n${outputText}`;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
}
const { FileListModel, filePathKey, defaultFileListView, fileListNavigationIndex } = await loadFileList(false);
const windows = await loadFileList(true);
const names = model => model.entries.map(entry => entry.name);
const selected = model => model.entries.filter(entry => model.selected.has(entry.id)).map(entry => entry.name);

test("append accepts arbitrary suffixes and suffixless paths, preserving append order", () => {
  const model = new FileListModel();
  model.append(["/a/frame10.raw", "/a/无后缀", "/a/frame2.dat"]);
  model.sort("name");
  model.append(["/b/frame1.bin"]);
  assert.deepEqual(names(model), ["frame2.dat", "frame10.raw", "无后缀", "frame1.bin"]);
});

test("Windows treats drive-letter and separator variants as one file without changing the open path", () => {
  const model = new windows.FileListModel();
  const original = "C:\\data\\frame.raw";
  const key = "c:/data/frame.raw";
  const rows = model.append([original, key, "D:\\data\\frame.raw"]);
  assert.equal(windows.filePathKey(original), key);
  assert.deepEqual(names(model), ["frame.raw", "frame.raw"]);
  assert.equal(rows[0].path, original);
  assert.equal(model.append([key, original]).length, 0);
  model.applyMetadata(rows, [{ path: key, isFile: true, size: 42, modified: 10 }]);
  assert.equal(rows[0].size, 42);
  assert.equal(rows[1].size, undefined);
});

test("Linux retains literal backslashes, case and drive-like names in keys and metadata", () => {
  const model = new FileListModel();
  const paths = ["/tmp/a\\b.raw", "/tmp/a/b.raw", "/tmp/A/b.raw", "C:sample.raw", "c:sample.raw"];
  const rows = model.append(paths);
  assert.deepEqual(paths.map(path => filePathKey(path)), paths);
  assert.deepEqual(rows.map(row => row.path), paths);
  assert.deepEqual(names(model), ["a\\b.raw", "b.raw", "b.raw", "C:sample.raw", "c:sample.raw"]);
  assert.equal(model.append(paths).length, 0);
  model.applyMetadata(rows, paths.map((path, size) => ({ path, size, isFile: true, modified: 0 })).reverse());
  assert.deepEqual(rows.map(row => row.size), [0, 1, 2, 3, 4]);
});

test("ordinary, ctrl and shift selection use a stable anchor", () => {
  const model = new FileListModel();
  const rows = model.append(["/1", "/2", "/3", "/4", "/5"]);
  model.select(rows[1].id);
  model.select(rows[3].id, { shift: true });
  assert.deepEqual(selected(model), ["2", "3", "4"]);
  model.select(rows[0].id, { ctrl: true });
  assert.deepEqual(selected(model), ["1", "2", "3", "4"]);
  model.select(rows[2].id, { ctrl: true });
  assert.deepEqual(selected(model), ["1", "2", "4"]);
});

test("ctrl-shift extends a range and sorting preserves selected identities", () => {
  const model = new FileListModel();
  const rows = model.append(["/frame10", "/frame2", "/frame1", "/frame20"]);
  model.select(rows[0].id);
  model.sort("name");
  model.select(rows[3].id, { ctrl: true, shift: true });
  assert.deepEqual(selected(model), ["frame10", "frame20"]);
  model.sort("name", true);
  assert.deepEqual(selected(model), ["frame20", "frame10"]);
  model.select(rows[2].id, { shift: true });
  assert.deepEqual(selected(model), ["frame10", "frame2", "frame1"]);
});

test("removing selected rows changes only the list and repairs focus", () => {
  const model = new FileListModel();
  const rows = model.append(["/a", "/b", "/c"]);
  model.select(rows[1].id);
  model.remove(new Set(model.selected));
  assert.deepEqual(names(model), ["a", "c"]);
  assert.equal(model.focused, rows[2].id);
  assert.equal(model.anchor, null);
  assert.equal(model.selected.size, 0);
});

test("late metadata cannot resurrect a cleared or replaced item", () => {
  const model = new FileListModel();
  const old = model.append(["/same"]);
  model.replace(["/same"]);
  assert.notEqual(model.entries[0].id, old[0].id);
  model.applyMetadata(old, [{ path: "/same", isFile: true, size: 42, modified: 10 }]);
  assert.equal(model.entries[0].size, undefined);
  model.clear();
  model.applyMetadata(old, [{ path: "/same", isFile: true, size: 42, modified: 10 }]);
  assert.equal(model.entries.length, 0);
});

test("metadata rejects directories but retains missing files for explicit retry", () => {
  const model = new FileListModel();
  const rows = model.append(["/folder", "/file", "/missing"]);
  model.applyMetadata(rows, [
    { path: "/folder", isFile: false, size: 0, modified: 1 },
    { path: "/file", isFile: true, size: 3, modified: 2 },
    { path: "/missing", isFile: null, size: null, modified: null },
  ]);
  assert.deepEqual(names(model), ["file", "missing"]);
  assert.equal(model.entries[1].error, true);
});

test("metadata sorts are numeric and unknown values remain last in either direction", () => {
  const model = new FileListModel();
  const rows = model.append(["/large", "/missing", "/small"]);
  model.applyMetadata(rows, [
    { path: "/large", isFile: true, size: 100, modified: 1 },
    { path: "/missing", isFile: null, size: null, modified: null },
    { path: "/small", isFile: true, size: 2, modified: 20 },
  ]);
  model.sort("size");
  assert.deepEqual(names(model), ["small", "large", "missing"]);
  model.sort("size", true);
  assert.deepEqual(names(model), ["large", "small", "missing"]);
  model.sort("modified");
  assert.deepEqual(names(model), ["large", "small", "missing"]);
});

test("extension and added-order sorts remain stable for equal keys", () => {
  const model = new FileListModel();
  model.append(["/z/b.raw", "/a/a.raw", "/b/file.bin", "/a/no-suffix"]);
  model.sort("extension");
  assert.deepEqual(names(model), ["no-suffix", "file.bin", "b.raw", "a.raw"]);
  model.sort("added");
  assert.deepEqual(names(model), ["b.raw", "a.raw", "file.bin", "no-suffix"]);
});

test("selection and sorting remain correct for a large list without opening file data", () => {
  const model = new FileListModel();
  model.append(Array.from({ length: 5000 }, (_, index) => `/frames/frame${5000 - index}`));
  model.sort("name");
  assert.equal(model.entries[0].name, "frame1");
  assert.equal(model.entries.at(-1).name, "frame5000");
  model.select(model.entries[0].id);
  model.select(model.entries.at(-1).id, { shift: true });
  assert.equal(model.selected.size, 5000);
  model.clear();
  assert.equal(model.entries.length, 0);
});


test("position defaults choose multiple columns only for the bottom", () => {
  assert.equal(defaultFileListView("bottom"), "columns");
  assert.equal(defaultFileListView("parameters"), "single");
  assert.equal(defaultFileListView("opposite"), "single");
});

test("column-first keyboard movement follows vertical items and horizontal columns", () => {
  assert.equal(fileListNavigationIndex(4, "ArrowDown", 3, 8), 5);
  assert.equal(fileListNavigationIndex(4, "ArrowUp", 3, 8), 3);
  assert.equal(fileListNavigationIndex(4, "ArrowLeft", 3, 8), 1);
  assert.equal(fileListNavigationIndex(4, "ArrowRight", 3, 8), 7);
  assert.equal(fileListNavigationIndex(7, "ArrowDown", 3, 8), 7);
  assert.equal(fileListNavigationIndex(-1, "ArrowDown", 3, 8), 0);
  assert.equal(fileListNavigationIndex(4, "Home", 3, 8), 0);
  assert.equal(fileListNavigationIndex(4, "End", 3, 8), 7);
  assert.equal(fileListNavigationIndex(0, "ArrowDown", 3, 0), -1);
});

const columnsSource = await readFile(new URL("../src/file-list-columns.ts", import.meta.url), "utf8");
const columnsJs = ts.transpileModule(columnsSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { fileListRowCapacity, fileListColumnRanges, fileListAutomaticWidths } = await import(`data:text/javascript;base64,${Buffer.from(columnsJs).toString("base64")}`);

test("column capacity uses actual height and never splits a fitting first column", () => {
  assert.equal(fileListRowCapacity(95, 32), 2);
  assert.equal(fileListRowCapacity(96, 32), 3);
  assert.equal(fileListRowCapacity(0, 32), 1);
  assert.deepEqual(fileListColumnRanges(2, 3), [{start:0,end:2}]);
});

test("column ranges fill top-to-bottom before continuing in the next column", () => {
  const ranges = fileListColumnRanges(8, 3);
  assert.deepEqual(ranges, [{start:0,end:3},{start:3,end:6},{start:6,end:8}]);
  assert.deepEqual(ranges.flatMap(range => Array.from({length:range.end-range.start}, (_, index) => range.start+index)), [0,1,2,3,4,5,6,7]);
  assert.deepEqual(fileListColumnRanges(0, 3), []);
});

test("each automatic width fits the longest name in that specific column", () => {
  const names = ["a", "very-long-name", "b", "medium", "c", "last"];
  const widths = fileListAutomaticWidths(names, 2, name => name.length * 10, 30, 80);
  assert.deepEqual(widths, [170,90,80]);
  assert.ok(widths[0] > widths[1]);
  assert.deepEqual(fileListAutomaticWidths([], 2, () => 0, 30), []);
});

test("large column lists preserve every entry exactly once", () => {
  const ranges = fileListColumnRanges(5000, 7);
  assert.equal(ranges.length, Math.ceil(5000/7));
  assert.equal(ranges.at(-1).end, 5000);
  assert.equal(ranges.reduce((count, range) => count + range.end-range.start, 0), 5000);
});
