import { readFile } from "node:fs/promises";
import ts from "typescript";

// Small dependency-aware loader for pure frontend modules in Node tests.
export async function loadTsModule(file, overrides = {}) {
  const cache = new Map();
  const dataUrl = source => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
  async function compile(url) {
    if (cache.has(url.href)) return cache.get(url.href);
    let source = ts.transpileModule(await readFile(url, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    for (const match of source.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      const specifier = match[1];
      const dependency = overrides[specifier] === undefined
        ? await compile(new URL(specifier + ".ts", url))
        : dataUrl(overrides[specifier]);
      source = source.replaceAll(JSON.stringify(specifier), JSON.stringify(dependency));
    }
    const result = dataUrl(source);
    cache.set(url.href, result);
    return result;
  }
  return import(await compile(new URL("../src/" + file + ".ts", import.meta.url)));
}

// Compile a dependency-ordered group for a single WebDriver execution scope.
export async function nativeModuleScript(files) {
  const modules = await Promise.all(files.map(async file => ts.transpileModule(
    await readFile(new URL("../src/" + file + ".ts", import.meta.url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      transformers: { before: [context => source => ts.visitEachChild(source,
        node => ts.isImportDeclaration(node) ? undefined : node, context)] },
    }).outputText.replace(/^export /gm, "")));
  return modules.join("\n");
}

// Run the production CPU capture code inside the native WebView with real binary IPC.
export async function nativeCaptureScript() {
  const files = ["channel-rendering", "display-adjustment", "display-white-balance", "display-pipeline", "missing-pixel-rendering", "image-capture"];
  const modules = await nativeModuleScript(files);
  return "window.__renderFullPreview = async function(snapshot) {\n"
    + "async function renderTile(request) {const r=await window.__TAURI_INTERNALS__.invoke('render_raw_tile',{request});return r instanceof Uint8Array?r:new Uint8Array(r); }\n"
    + modules + "\nreturn renderPreviewCanvas(snapshot);\n};";
}
