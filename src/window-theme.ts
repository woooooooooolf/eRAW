import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AppTheme } from "./theme-catalog";

type NativeTheme = "light" | "dark";
let requestedNativeTheme: NativeTheme | null = null;
let attemptedNativeTheme: NativeTheme | null = null;
let nativeThemeSync = Promise.resolve();

export function nativeThemeFor(theme: AppTheme): NativeTheme {
  return theme.startsWith("light-") ? "light" : "dark";
}

/** Apply CSS immediately; serialize native hints and skip repeated state updates. */
export function applyWindowTheme(theme: AppTheme): Promise<void> {
  if (document.documentElement.dataset.theme !== theme) {
    document.documentElement.dataset.theme = theme;
  }
  if (!isTauri()) return Promise.resolve();
  const target = nativeThemeFor(theme);
  if (requestedNativeTheme === target) return nativeThemeSync;
  requestedNativeTheme = target;
  nativeThemeSync = nativeThemeSync.then(async () => {
    if (target !== requestedNativeTheme || target === attemptedNativeTheme) return;
    attemptedNativeTheme = target;
    try {
      await getCurrentWindow().setTheme(target);
    } catch {
      // Some window managers do not support native hints. Keep the CSS theme
      // usable and do not retry a failed hint on every statistics/hover update.
    }
  });
  return nativeThemeSync;
}
