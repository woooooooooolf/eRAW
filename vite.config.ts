import { defineConfig } from "vite";
import packageJson from "./package.json" with { type: "json" };

const host = process.env.TAURI_DEV_HOST;
const targetPlatform = process.env.TAURI_ENV_PLATFORM || process.platform;
const sourceDateEpoch = Number(process.env.SOURCE_DATE_EPOCH);
const buildDate = Number.isFinite(sourceDateEpoch) && sourceDateEpoch > 0
  ? new Date(sourceDateEpoch * 1000)
  : new Date();

export default defineConfig({
  clearScreen: false,
  define: {
    __ERAW_VERSION__: JSON.stringify(packageJson.version),
    __ERAW_BUILD_TIME__: JSON.stringify(buildDate.toISOString()),
    __ERAW_WINDOWS_PATHS__: JSON.stringify(targetPlatform === "windows" || targetPlatform === "win32"),
  },
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
