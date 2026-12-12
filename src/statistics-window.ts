import { applyWindowTheme } from "./window-theme";
import { isTauri } from "@tauri-apps/api/core";
import { emit, emitTo, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  setLanguagePreference,
  t,
  type LanguagePreference,
} from "./i18n";
import {
  StatisticsPanel,
  type StatisticsPanelAction,
  type StatisticsPanelState,
  type StatisticsWindowActionMessage,
} from "./statistics-panel";
import { bindNumberInputWheel } from "./number-input-wheel";
import type { AppTheme } from "./theme-catalog";
import type {
  StatisticsLinkedPixel,
  StatisticsWindowHoverMessage,
} from "./statistics-link";

interface StatisticsWindowPayload {
  state: StatisticsPanelState;
  language: LanguagePreference;
  theme: AppTheme;
}

export class StatisticsWindowApp {
  private readonly panel: StatisticsPanel;
  private readonly appWindow = getCurrentWindow();

  constructor(root: HTMLElement) {
    bindNumberInputWheel(root);
    root.addEventListener("contextmenu", (event) => event.preventDefault());
    root.innerHTML = '<main id="statistics-window-panel" class="statistics-panel statistics-window-panel detached"></main>';
    this.panel = new StatisticsPanel(
      root.querySelector<HTMLElement>("#statistics-window-panel")!,
      {
        detached: true,
        onAction: (action) => void this.handleAction(action),
        onPreferenceSave: saved => void emitTo("main", "statistics:preference-save", saved),
        onProfileHover: (hover) => void this.emitProfileHover(hover),
      },
    );
    if (isTauri()) void this.initialize();
  }

  private async initialize(): Promise<void> {
    await listen<StatisticsWindowPayload>("statistics:state", (event) => {
      setLanguagePreference(event.payload.language);
      void applyWindowTheme(event.payload.theme);
      this.panel.setState(event.payload.state);
      document.title = event.payload.state.documentName
        ? `${event.payload.state.documentName} — ${t("statistics.title")}`
        : t("statistics.title");
    });
    await listen<StatisticsLinkedPixel | null>("statistics:link", (event) => {
      this.panel.setLinkedPixel(event.payload);
    });
    await this.appWindow.onCloseRequested((event) => {
      event.preventDefault();
      void this.handleAction("close");
    });
    await emit("statistics:ready");
  }

  private emitAction(action: StatisticsPanelAction): Promise<void> {
    const message: StatisticsWindowActionMessage = { action, source: "detached" };
    return emit("statistics:action", message);
  }

  private emitProfileHover(hover: StatisticsWindowHoverMessage["hover"]): Promise<void> {
    const message: StatisticsWindowHoverMessage = { hover, source: "detached" };
    return emitTo("main", "statistics:hover", message);
  }

  private async handleAction(action: StatisticsPanelAction): Promise<void> {
    try {
      await this.emitAction(action);
      if (action === "close" || action === "dock") {
        await this.appWindow.destroy();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await emit("statistics:window-error", message);
    }
  }
}
