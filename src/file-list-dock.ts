import { t } from "./i18n";
import type { FileListDockLocation } from "./file-list-state";
import type { FileListPanel } from "./file-list-panel";

interface DockOptions {
  onChange(): void;
  onLocationChange(location: FileListDockLocation): void;
  onHeightChange(height: number): void;
  onWidthChange(width: number): void;
}

/** Owns only file-list containers; parameter/statistics visibility stays independent. */
export class FileListDock {
  location: FileListDockLocation = "opposite";
  visible = false;
  private readonly workspace: HTMLElement;
  private readonly canvas: HTMLElement;
  private readonly imageWorkspace: HTMLElement;
  private readonly side = document.createElement("section");
  private readonly bottom = document.createElement("section");

  constructor(private readonly shell: HTMLElement, readonly panel: FileListPanel, private readonly options: DockOptions) {
    this.workspace = shell.querySelector<HTMLElement>(".workspace")!;
    this.canvas = shell.querySelector<HTMLElement>(".canvas-area")!;
    this.imageWorkspace = shell.querySelector<HTMLElement>(".image-workspace")!;
    this.side.id = "file-list-side";
    this.side.className = "file-list-side";
    this.bottom.id = "file-list-bottom";
    this.bottom.className = "file-list-bottom";
    const sideResizer = document.createElement("div");
    sideResizer.className = "file-list-side-resizer";
    const bottomResizer = document.createElement("div");
    bottomResizer.className = "file-list-bottom-resizer";
    for (const [resizer, orientation] of [[sideResizer, "vertical"], [bottomResizer, "horizontal"]] as const) {
      resizer.tabIndex = 0;
      resizer.setAttribute("role", "separator");
      resizer.setAttribute("aria-orientation", orientation);
    }
    this.side.append(sideResizer);
    this.bottom.append(bottomResizer);
    this.imageWorkspace.append(this.bottom);
    this.bindResize(sideResizer, true);
    this.bindResize(bottomResizer, false);
    this.bindDrag(panel.root.querySelector<HTMLElement>(".file-list-heading")!);
    this.mount();
    this.localize();
    this.render(false);
  }

  get active(): boolean { return this.visible; }
  isAttachedAt(location: FileListDockLocation): boolean { return this.visible && this.location === location; }
  isActiveAt(location: FileListDockLocation): boolean { return this.isAttachedAt(location); }
  occupiedWidth(): number { return this.visible && this.location !== "bottom" ? this.side.getBoundingClientRect().width : 0; }
  occupiedHeight(): number { return this.isActiveAt("bottom") ? this.bottom.getBoundingClientRect().height : 0; }
  show(): void { this.visible = true; this.render(); }
  hide(): void { this.visible = false; this.panel.closeMenu(); this.render(); }
  toggle(): void { this.visible ? this.hide() : this.show(); }

  setLocation(location: FileListDockLocation, notify = false, emitChange = true): void {
    if (this.location === location) return;
    this.location = location;
    this.panel.closeMenu();
    this.mount();
    this.render(emitChange);
    if (notify) this.options.onLocationChange(location);
  }

  setWidth(width: number, notify = true): void {
    const parameterWidth = this.shell.classList.contains("panel-hidden") ? 0
      : Number.parseFloat(getComputedStyle(this.shell).getPropertyValue("--sidebar-width")) || 0;
    const maximum = Math.max(200, Math.min(560, window.innerWidth * 0.4, window.innerWidth - parameterWidth - 240));
    const value = Math.round(Math.max(200, Math.min(maximum, width)));
    this.side.style.width = `${value}px`;
    this.side.style.flexBasis = `${value}px`;
    this.side.style.setProperty("--file-list-width", `${value}px`);
    this.side.querySelector("[role=separator]")?.setAttribute("aria-valuenow", String(value));
    if (notify) this.options.onChange();
  }

  setHeight(height: number, notify = true): void {
    const value = Math.round(Math.max(96, Math.min(window.innerHeight * 0.45, height)));
    this.bottom.style.height = `${value}px`;
    this.bottom.querySelector("[role=separator]")?.setAttribute("aria-valuenow", String(value));
    if (notify) this.options.onChange();
  }

  localize(): void {
    this.panel.localize();
    this.side.querySelector("[role=separator]")?.setAttribute("aria-label", t("fileList.resizeWidth"));
    this.bottom.querySelector("[role=separator]")?.setAttribute("aria-label", t("fileList.resize"));
  }

  private sideDirection(): number {
    const parameterOnRight = this.shell.classList.contains("sidebar-right");
    const listOnLeft = (this.location === "parameters") !== parameterOnRight;
    return listOnLeft ? 1 : -1;
  }

  private bindResize(resizer: HTMLElement, side: boolean): void {
    let start: { coordinate: number; size: number } | null = null;
    resizer.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      event.preventDefault();
      start = { coordinate: side ? event.clientX : event.clientY, size: side ? this.side.getBoundingClientRect().width : this.bottom.getBoundingClientRect().height };
      resizer.setPointerCapture(event.pointerId);
    });
    resizer.addEventListener("pointermove", event => {
      if (!start) return;
      if (side) this.setWidth(start.size + (event.clientX - start.coordinate) * this.sideDirection());
      else this.setHeight(start.size + start.coordinate - event.clientY);
    });
    const finish = (event: PointerEvent) => {
      if (!start) return;
      start = null;
      if (resizer.hasPointerCapture(event.pointerId)) resizer.releasePointerCapture(event.pointerId);
      if (side) this.options.onWidthChange(this.side.getBoundingClientRect().width);
      else this.options.onHeightChange(this.bottom.getBoundingClientRect().height);
    };
    resizer.addEventListener("pointerup", finish);
    resizer.addEventListener("pointercancel", finish);
    resizer.addEventListener("keydown", event => {
      const keys = side ? ["ArrowLeft", "ArrowRight", "Home"] : ["ArrowUp", "ArrowDown", "Home"];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (side) {
        this.setWidth(event.key === "Home" ? 280 : this.side.getBoundingClientRect().width + (event.key === "ArrowLeft" ? -16 : 16) * this.sideDirection());
        this.options.onWidthChange(this.side.getBoundingClientRect().width);
      } else {
        this.setHeight(event.key === "Home" ? 190 : this.bottom.getBoundingClientRect().height + (event.key === "ArrowUp" ? 16 : -16));
        this.options.onHeightChange(this.bottom.getBoundingClientRect().height);
      }
    });
  }

  private mount(): void {
    this.side.dataset.dock = this.location;
    if (this.location === "parameters") this.workspace.insertBefore(this.side, this.canvas);
    else this.workspace.append(this.side);
    (this.location === "bottom" ? this.bottom : this.side).append(this.panel.root);
  }

  private render(notify = true): void {
    this.side.hidden = !this.visible || this.location === "bottom";
    this.bottom.hidden = !this.visible || this.location !== "bottom";
    this.panel.root.hidden = !this.visible;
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
        const names = { parameters: t("fileList.dockParameters"), opposite: t("fileList.dockOpposite"), bottom: t("fileList.dockBottom") };
        for (const location of ["parameters", "opposite", "bottom"] as const) {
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
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      cleanup();
      if (destination) this.setLocation(destination, true);
    });
    handle.addEventListener("pointercancel", cleanup);
  }
}
