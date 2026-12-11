import assert from "node:assert/strict";

// WebKitWebDriver DELETE /window closes only the WebKit page, leaving an empty
// Tauri/GTK window. Always close the native window through the normal API.
export async function closeNativeWindow({ label, mainWindow, session, request, execute, waitFor }) {
  const initialCount = (await request("GET", `/session/${session}/window/handles`)).length;
  await request("POST", `/session/${session}/window`, { handle: mainWindow });
  await execute(`window.__nativeCloseResult = null;
    window.__TAURI_INTERNALS__.invoke("plugin:window|close", { label: arguments[0] })
      .then(() => window.__nativeCloseResult = true,
        error => window.__nativeCloseResult = String(error));`, [label]);
  await waitFor(() => execute("return window.__nativeCloseResult !== null"), `close ${label} requested`);
  assert.equal(await execute("return window.__nativeCloseResult"), true);
  await waitFor(async () => (await request("GET", `/session/${session}/window/handles`)).length === initialCount - 1, `${label} WebView removed`);
  await waitFor(async () => {
    await execute(`window.__nativeWindowLabels = null;
      window.__TAURI_INTERNALS__.invoke("plugin:window|get_all_windows")
        .then(labels => window.__nativeWindowLabels = labels,
          error => window.__nativeWindowLabels = String(error));`);
    await waitFor(() => execute("return window.__nativeWindowLabels !== null"), "native window registry");
    const labels = await execute("return window.__nativeWindowLabels");
    assert.ok(Array.isArray(labels), "native window query succeeded");
    return !labels.includes(label);
  }, `${label} native window removed`);
}
