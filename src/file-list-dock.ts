import { t } from "./i18n";
import type { FileListDockLocation } from "./file-list-state";
import type { FileListPanel } from "./file-list-panel";

interface DockOptions {
  onChange(): void;
  onLocationChange(location: FileListDockLocation): void;
  onStatistics(): void;
  onHeightChange(height: number): void;
}

export class FileListDock {
  location: FileListDockLocation = "statistics";
  visible = false;
  active = false;
  private readonly parameterContent = document.createElement("div");
  private readonly parameterMount = document.createElement("div");
  private readonly statisticsMount = document.createElement("div");
  private readonly bottom = document.createElement("section");
  private readonly parameterTabs = document.createElement("nav");
  private readonly statisticsTabs = document.createElement("nav");
  private readonly parameterTab = document.createElement("button");
  private readonly statisticsTab = document.createElement("button");
  private readonly fileTabs = [document.createElement("button"), document.createElement("button")];
  private readonly parameterHost: HTMLElement;
  private readonly statisticsHost: HTMLElement;
  private readonly statisticsContent: HTMLElement;
  private suppressClick = false;

  constructor(private readonly shell: HTMLElement, readonly panel: FileListPanel, private readonly options: DockOptions) {
    this.parameterHost = shell.querySelector<HTMLElement>(".sidebar")!;
    this.statisticsHost = shell.querySelector<HTMLElement>("#statistics-dock")!;
    this.statisticsContent = shell.querySelector<HTMLElement>("#statistics-panel")!;
    this.parameterContent.className = "file-list-parameter-content";
    this.parameterContent.append(...Array.from(this.parameterHost.childNodes));
    this.parameterMount.className = this.statisticsMount.className = "file-list-mount";
    this.parameterTabs.className = this.statisticsTabs.className = "file-list-tabs";
    this.parameterTabs.setAttribute("role", "tablist");
    this.statisticsTabs.setAttribute("role", "tablist");
    this.parameterTabs.append(this.parameterTab, this.fileTabs[0]);
    this.statisticsTabs.append(this.statisticsTab, this.fileTabs[1]);
    this.parameterHost.append(this.parameterTabs, this.parameterContent, this.parameterMount);
    this.statisticsHost.classList.add("file-list-statistics-host");
    this.statisticsHost.insertBefore(this.statisticsTabs, this.statisticsContent);
    this.statisticsHost.append(this.statisticsMount);
    this.bottom.id = "file-list-bottom";
    this.bottom.className = "file-list-bottom";
    const resizer = document.createElement("div");
    resizer.className = "file-list-bottom-resizer";
    resizer.tabIndex = 0;
    resizer.setAttribute("role", "separator");
    resizer.setAttribute("aria-orientation", "horizontal");
    this.bottom.append(resizer);
    shell.insertBefore(this.bottom, shell.querySelector(".statusbar"));
    for (const button of [this.parameterTab, this.statisticsTab, ...this.fileTabs]) {
      button.type = "button";
      button.setAttribute("role", "tab");
    }
    this.parameterTab.addEventListener("click", () => this.showHostContent("parameters"));
    this.statisticsTab.addEventListener("click", () => this.options.onStatistics());
    this.fileTabs.forEach(button => {
      button.addEventListener("click", () => { if (!this.suppressClick) this.show(); });
      this.bindDrag(button);
    });
    this.bindDrag(panel.root.querySelector<HTMLElement>(".file-list-heading")!);
    let resizeStart: { y: number; height: number } | null = null;
    resizer.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      event.preventDefault();
      resizeStart = { y: event.clientY, height: this.bottom.getBoundingClientRect().height };
      resizer.setPointerCapture(event.pointerId);
    });
    resizer.addEventListener("pointermove", event => {
      if (!resizeStart) return;
      this.setHeight(resizeStart.height + resizeStart.y - event.clientY);
    });
    const stopResize = (event: PointerEvent) => {
      if (!resizeStart) return;
      resizeStart = null;
      if (resizer.hasPointerCapture(event.pointerId)) resizer.releasePointerCapture(event.pointerId);
      this.options.onHeightChange(this.bottom.getBoundingClientRect().height);
    };
    resizer.addEventListener("pointerup", stopResize);
    resizer.addEventListener("pointercancel", stopResize);
    resizer.addEventListener("keydown", event => {
      if (!["ArrowUp", "ArrowDown", "Home"].includes(event.key)) return;
      event.preventDefault();
      const height = event.key === "Home" ? 190 : this.bottom.getBoundingClientRect().height + (event.key === "ArrowUp" ? 16 : -16);
      this.setHeight(height);
      this.options.onHeightChange(Number.parseFloat(this.bottom.style.height));
    });
    this.mount();
    this.localize();
    this.render(false);
  }

  isAttachedAt(location: FileListDockLocation): boolean { return this.visible && this.location === location; }
  isActiveAt(location: FileListDockLocation): boolean { return this.isAttachedAt(location) && this.active; }
  show(): void { this.visible = this.active = true; this.render(); }
  hide(): void { this.visible = this.active = false; this.panel.closeMenu(); this.render(); }
  toggle(): void { if (this.visible && this.active && this.panel.root.getBoundingClientRect().width > 0) this.hide(); else this.show(); }

  showHostContent(location: FileListDockLocation): void {
    if (this.location !== location || !this.active) return;
    this.active = false;
    this.panel.closeMenu();
    this.render();
  }

  setLocation(location: FileListDockLocation, notify = false): void {
    if (this.location === location) return;
    this.location = location;
    this.active = this.visible;
    this.panel.closeMenu();
    this.mount();
    this.render();
    if (notify) this.options.onLocationChange(location);
  }

  setHeight(height: number): void {
    const value = Math.round(Math.max(96, Math.min(window.innerHeight * 0.45, height)));
    this.bottom.style.height = `${value}px`;
    this.shell.style.setProperty("--file-list-bottom-height", `${value}px`);
    this.options.onChange();
  }

  localize(): void {
    this.panel.localize();
    this.parameterTab.textContent = t("fileList.parameters");
    this.statisticsTab.textContent = t("statistics.title");
    this.fileTabs.forEach(button => { button.textContent = t("fileList.title"); });
    this.bottom.querySelector("[role=separator]")?.setAttribute("aria-label", t("fileList.resize"));
    this.parameterTabs.setAttribute("aria-label", t("fileList.dockParameters"));
    this.statisticsTabs.setAttribute("aria-label", t("fileList.dockStatistics"));
  }

  private mount(): void {
    const destination = this.location === "parameters" ? this.parameterMount : this.location === "statistics" ? this.statisticsMount : this.bottom;
    destination.append(this.panel.root);
  }

  private render(notify = true): void {
    this.parameterTabs.hidden = !this.isAttachedAt("parameters");
    this.statisticsTabs.hidden = !this.isAttachedAt("statistics");
    this.parameterContent.hidden = this.isActiveAt("parameters");
    this.parameterMount.hidden = !this.isActiveAt("parameters");
    this.statisticsMount.hidden = !this.isActiveAt("statistics");
    this.statisticsContent.hidden = this.isActiveAt("statistics");
    this.bottom.hidden = !this.isActiveAt("bottom");
    this.panel.root.hidden = !this.visible || !this.active;
    this.shell.classList.toggle("file-list-bottom-open", this.isActiveAt("bottom"));
    if (this.isActiveAt("parameters")) this.shell.classList.remove("panel-hidden");
    this.parameterTab.setAttribute("aria-selected", String(!this.isActiveAt("parameters")));
    this.statisticsTab.setAttribute("aria-selected", String(!this.isActiveAt("statistics")));
    this.fileTabs[0].setAttribute("aria-selected", String(this.isActiveAt("parameters")));
    this.fileTabs[1].setAttribute("aria-selected", String(this.isActiveAt("statistics")));
    if (notify) this.options.onChange();
  }

  private bindDrag(handle: HTMLElement): void {
    let start: { x: number; y: number; pointer: number } | null = null;
    let overlay: HTMLElement | null = null;
    let targets: Array<{ location: FileListDockLocation; element: HTMLElement }> = [];
    const cleanup = () => { overlay?.remove(); overlay = null; targets = []; start = null; window.removeEventListener("keydown", cancel, true); };
    const cancel = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); cleanup(); } };
    handle.addEventListener("pointerdown", event => {
      if (event.button !== 0 || (event.target instanceof Element && event.target.closest("button,select") && event.target !== handle)) return;
      start = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", event => {
      if (!start) return;
      if (!overlay && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) {
        overlay = document.createElement("div");
        overlay.className = "file-list-docking-overlay";
        const names = { parameters: t("fileList.dockParameters"), statistics: t("fileList.dockStatistics"), bottom: t("fileList.dockBottom") };
        for (const location of ["parameters", "statistics", "bottom"] as const) {
          const element = document.createElement("div");
          element.className = `file-list-docking-target target-${location}`;
          element.textContent = names[location];
          overlay.append(element);
          targets.push({ location, element });
        }
        overlay.classList.toggle("sidebar-right", this.shell.classList.contains("sidebar-right"));
        document.body.append(overlay);
        window.addEventListener("keydown", cancel, true);
      }
      for (const target of targets) {
        const rect = target.element.getBoundingClientRect();
        target.element.classList.toggle("active", event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom);
      }
    });
    handle.addEventListener("pointerup", event => {
      if (!start) return;
      const destination = targets.find(target => target.element.classList.contains("active"))?.location;
      if (overlay) { this.suppressClick = true; setTimeout(() => { this.suppressClick = false; }, 0); }
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      cleanup();
      if (destination) this.setLocation(destination, true);
    });
    handle.addEventListener("pointercancel", cleanup);
  }
}
