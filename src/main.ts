import "./styles.css";
import { isLanguagePreference, setLanguagePreference, t } from "./i18n";
import { isAppTheme } from "./theme-catalog";
import { applyWindowTheme } from "./window-theme";
import { isTauri } from "@tauri-apps/api/core";
import { getSystemUiLanguages, takeStartupDocument } from "./api";
import { initializeSystemLanguage } from "./system-language";

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error(t("error.rootMissing"));
const appRoot = root;

function showFatalError(error: unknown): void {
  const fatal = document.createElement("main");
  fatal.className = "fatal-error";
  const title = document.createElement("h1");
  title.textContent = t("runtime.fatalTitle");
  const detail = document.createElement("p");
  detail.textContent = String(error);
  const hint = document.createElement("small");
  hint.textContent = t("runtime.fatalHint");
  fatal.append(title, detail, hint);
  appRoot.replaceChildren(fatal);
}

function showHelpLoading(page: URLSearchParams): void {
  if (page.get("help") !== "1") return;
  const language = page.get("lang");
  if (isLanguagePreference(language)) setLanguagePreference(language);
  document.title = `eRAW - ${t("helpWindow.title")}`;
  const loading = document.createElement("main");
  loading.className = "startup-message";
  loading.setAttribute("role", "status");
  loading.textContent = t("helpWindow.loading");
  appRoot.replaceChildren(loading);
}

async function start(): Promise<void> {
  const page = new URLSearchParams(window.location.search);
  const theme = page.get("theme");
  if (isAppTheme(theme)) void applyWindowTheme(theme);
  showHelpLoading(page);
  await initializeSystemLanguage(isTauri() ? getSystemUiLanguages : null);
  if (page.get("help") === "1") {
    const { HelpWindowApp } = await import("./help-window");
    new HelpWindowApp(appRoot);
  } else if (page.get("statistics") === "1") {
    const { StatisticsWindowApp } = await import("./statistics-window");
    new StatisticsWindowApp(appRoot);
  } else {
    const [{ ErawApp }, startup] = await Promise.all([
      import("./app"),
      isTauri() ? takeStartupDocument() : null,
    ]);
    new ErawApp(appRoot, startup);
  }
}

void start().catch(showFatalError);
