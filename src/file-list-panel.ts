import { t } from "./i18n";
import { FileListColumns } from "./file-list-columns";
import { FileListModel, filePathKey, fileListNavigationIndex, type FileListEntry, type FileListMetadata, type FileListSort, type FileListViewMode } from "./file-list-state";

interface FileListOptions {
  onOpen(path: string): Promise<boolean>;
  onClose(): void;
  onViewModeChange(mode: FileListViewMode): void;
  metadata(paths: string[]): Promise<FileListMetadata[]>;
}

export class FileListPanel {
  readonly root = document.createElement("section");
  readonly model = new FileListModel();
  private readonly list = document.createElement("div");
  private readonly columns = new FileListColumns(this.list, column => t("fileList.resizeColumn", { column }));
  private readonly empty = document.createElement("p");
  private readonly count = document.createElement("span");
  private readonly title = document.createElement("strong");
  private readonly clear = document.createElement("button");
  private readonly close = document.createElement("button");
  private readonly sort = document.createElement("select");
  private readonly menu = document.createElement("div");
  private readonly remove = document.createElement("button");
  private readonly viewButton = document.createElement("button");
  private readonly viewMenu = document.createElement("div");
  private readonly viewOptions = [document.createElement("button"), document.createElement("button")];
  private viewMode: FileListViewMode = "single";
  private currentPath: string | null = null;
  private openingPath: string | null = null;

  constructor(private readonly options: FileListOptions) {
    this.root.className = "file-list-panel";
    this.root.id = "file-list-panel";
    const header = document.createElement("header");
    header.className = "file-list-heading";
    this.title.className = "file-list-drag-handle";
    const actions = document.createElement("div");
    this.clear.type = this.close.type = "button";
    this.close.textContent = "×";
    actions.append(this.clear, this.close);
    header.append(this.title, actions);
    const toolbar = document.createElement("div");
    toolbar.className = "file-list-toolbar";
    this.viewButton.id = "file-list-view-button";
    this.viewButton.type = "button";
    this.viewButton.className = "file-list-view-button";
    this.viewButton.setAttribute("aria-haspopup", "menu");
    this.viewButton.setAttribute("aria-expanded", "false");
    this.viewButton.setAttribute("aria-controls", "file-list-view-menu");
    toolbar.append(this.sort, this.viewButton, this.count);
    this.list.className = "file-list-items";
    this.list.tabIndex = 0;
    this.list.setAttribute("role", "listbox");
    this.list.setAttribute("aria-multiselectable", "true");
    this.empty.className = "file-list-empty";
    this.root.append(header, toolbar, this.list, this.empty);
    this.menu.className = "file-list-menu";
    this.menu.hidden = true;
    this.menu.setAttribute("role", "menu");
    this.remove.type = "button";
    this.remove.setAttribute("role", "menuitem");
    this.menu.append(this.remove);
    this.viewMenu.id = "file-list-view-menu";
    this.viewMenu.className = "file-list-menu file-list-view-menu";
    this.viewMenu.hidden = true;
    this.viewMenu.setAttribute("role", "menu");
    for (const [index, mode] of (["single", "columns"] as const).entries()) {
      const button = this.viewOptions[index];
      button.type = "button";
      button.dataset.viewMode = mode;
      button.setAttribute("role", "menuitemradio");
      button.addEventListener("click", () => { this.setViewMode(mode, true); this.viewButton.focus(); });
      this.viewMenu.append(button);
    }
    document.body.append(this.menu, this.viewMenu);
    this.viewButton.addEventListener("click", () => {
      const wasOpen = !this.viewMenu.hidden;
      this.closeMenu();
      if (wasOpen) return;
      const bounds = this.viewButton.getBoundingClientRect();
      this.viewMenu.style.left = `${Math.max(4, Math.min(bounds.left, window.innerWidth - 240))}px`;
      this.viewMenu.style.top = `${Math.min(bounds.bottom + 4, window.innerHeight - 92)}px`;
      this.viewMenu.hidden = false;
      this.viewButton.setAttribute("aria-expanded", "true");
      this.viewOptions[this.viewMode === "single" ? 0 : 1].focus();
    });
    this.viewMenu.addEventListener("keydown", event => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); this.closeMenu(); this.viewButton.focus(); }
      else if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const index = event.key === "Home" ? 0 : event.key === "End" ? 1 : document.activeElement === this.viewOptions[0] ? 1 : 0;
        this.viewOptions[index].focus();
      }
    });
    this.clear.addEventListener("click", () => { this.model.clear(); this.closeMenu(); this.render(); });
    this.close.addEventListener("click", () => this.options.onClose());
    this.remove.addEventListener("click", () => { this.model.remove(new Set(this.model.selected)); this.closeMenu(); this.render(); this.list.focus(); });
    this.sort.addEventListener("change", () => {
      if (!this.sort.value) return;
      const [key, direction] = this.sort.value.split(":");
      this.model.sort(key as FileListSort, direction === "desc");
      this.sort.value = "";
      this.render();
    });
    this.list.addEventListener("click", event => {
      const row = this.row(event.target);
      if (!row) return;
      this.model.select(Number(row.dataset.id), { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey });
      this.render();
      this.list.focus({ preventScroll: true });
    });
    this.list.addEventListener("dblclick", event => {
      const row = this.row(event.target);
      const entry = this.model.entries.find(item => item.id === Number(row?.dataset.id));
      if (entry) void this.options.onOpen(entry.path);
    });
    this.list.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      const row = this.row(event.target);
      if (!row) return;
      const id = Number(row.dataset.id);
      if (!this.model.selected.has(id)) this.model.select(id);
      this.render();
      this.remove.textContent = t("fileList.remove", { count: this.model.selected.size });
      this.menu.hidden = false;
      this.menu.style.left = `${Math.max(4, Math.min(event.clientX, window.innerWidth - 240))}px`;
      this.menu.style.top = `${Math.max(4, Math.min(event.clientY, window.innerHeight - 54))}px`;
      this.remove.focus();
    });
    this.list.addEventListener("keydown", event => this.onKeyDown(event));
    this.menu.addEventListener("keydown", event => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); this.closeMenu(); this.list.focus(); }
    });
    document.addEventListener("pointerdown", event => {
      if (!(event.target instanceof Node)) { this.closeMenu(); return; }
      if (!this.menu.contains(event.target)) this.menu.hidden = true;
      if (!this.viewMenu.contains(event.target) && !this.viewButton.contains(event.target)) {
        this.viewMenu.hidden = true;
        this.viewButton.setAttribute("aria-expanded", "false");
      }
    });
    window.addEventListener("blur", () => this.closeMenu());
    this.localize();
  }

  replace(paths: readonly string[]): void { this.model.clear(); this.append(paths); }

  append(paths: readonly string[]): void {
    const added = this.model.append(paths);
    this.render();
    if (!added.length) return;
    void this.options.metadata(added.map(entry => entry.path)).then(results => {
      this.model.applyMetadata(added, results);
      this.render();
    }).catch(() => {
      for (const entry of added) {
        if (this.model.entries.some(item => item.id === entry.id)) { entry.size = null; entry.modified = null; }
      }
      this.render();
    });
  }

  setCurrentPath(path: string | null): void { this.currentPath = path; this.render(); }
  setOpeningPath(path: string | null): void { this.openingPath = path; this.render(); }
  resetColumnWidths(): void { this.columns.resetWidths(); }
  setDropHighlight(active: boolean): void { this.root.classList.toggle("file-list-drop-target", active); }
  closeMenu(): void {
    this.menu.hidden = this.viewMenu.hidden = true;
    this.viewButton.setAttribute("aria-expanded", "false");
  }

  setViewMode(mode: FileListViewMode, notify = false): void {
    const changed = mode !== this.viewMode;
    this.viewMode = mode;
    this.root.dataset.viewMode = mode;
    this.columns.setEnabled(mode === "columns");
    this.updateViewButton();
    this.closeMenu();
    if (changed && notify) this.options.onViewModeChange(mode);
  }

  private updateViewButton(): void {
    this.viewButton.title = `${t("fileList.viewMode")} · ${this.viewMode === "single" ? t("fileList.singleColumn") : t("fileList.multipleColumns")}`;
    this.viewButton.setAttribute("aria-label", this.viewButton.title);
    this.viewButton.innerHTML = this.viewMode === "columns"
      ? '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 4h8v7H3V4Zm10 0h8v7h-8V4ZM3 13h8v7H3v-7Zm10 0h8v7h-8v-7Z"/></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 5h18v3H3V5Zm0 6h18v3H3v-3Zm0 6h18v3H3v-3Z"/></svg>';
    this.viewOptions[0].textContent = t("fileList.singleColumn");
    this.viewOptions[1].textContent = t("fileList.multipleColumns");
    this.viewOptions[0].setAttribute("aria-checked", String(this.viewMode === "single"));
    this.viewOptions[1].setAttribute("aria-checked", String(this.viewMode === "columns"));
  }

  containsDrop(x: number, y: number): boolean {
    const bounds = this.root.getBoundingClientRect();
    return !this.root.hidden && bounds.width > 0 && bounds.height > 0 && x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
  }

  localize(): void {
    this.title.textContent = t("fileList.title");
    this.root.dataset.viewMode = this.viewMode;
    this.updateViewButton();
    this.clear.textContent = t("fileList.clear");
    this.close.title = this.close.ariaLabel = t("common.close");
    this.empty.textContent = t("fileList.empty");
    this.list.setAttribute("aria-label", t("fileList.title"));
    this.sort.setAttribute("aria-label", t("fileList.sort"));
    this.sort.replaceChildren();
    const placeholder = new Option(t("fileList.sort"), "");
    this.sort.add(placeholder);
    const keys: FileListSort[] = ["name", "path", "extension", "added", "size", "modified"];
    for (const key of keys) {
      const name = key === "name" ? t("fileList.byName") : key === "path" ? t("fileList.byPath") : key === "extension" ? t("fileList.byExtension") : key === "added" ? t("fileList.byAdded") : key === "size" ? t("fileList.bySize") : t("fileList.byModified");
      this.sort.add(new Option(`${name} ↑`, `${key}:asc`));
      this.sort.add(new Option(`${name} ↓`, `${key}:desc`));
    }
    this.render();
  }

  private row(target: EventTarget | null): HTMLElement | null {
    return target instanceof Element ? target.closest<HTMLElement>("[data-id]") : null;
  }

  private render(): void {
    const scroll = this.list.scrollTop;
    const existing = new Map(Array.from(this.list.querySelectorAll<HTMLElement>(".file-list-row")).map(child => [Number(child.dataset.id), child]));
    const orderedRows: HTMLElement[] = [];
    const wanted = new Set(this.model.entries.map(entry => entry.id));
    for (const [id, row] of existing) if (!wanted.has(id)) row.remove();
    for (const entry of this.model.entries) {
      const row = existing.get(entry.id) ?? document.createElement("div");
      row.className = "file-list-row";
      row.id = `file-list-row-${entry.id}`;
      row.dataset.id = String(entry.id);
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(this.model.selected.has(entry.id)));
      row.title = entry.path;
      const current = this.currentPath !== null && filePathKey(this.currentPath) === filePathKey(entry.path);
      row.classList.toggle("current", current);
      row.classList.toggle("focused", this.model.focused === entry.id);
      if (current) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
      const marker = row.querySelector<HTMLElement>(".file-list-marker") ?? document.createElement("span");
      marker.className = "file-list-marker";
      marker.setAttribute("aria-hidden", "true");
      marker.textContent = this.openingPath && filePathKey(entry.path) === filePathKey(this.openingPath) ? "…" : current ? "▶" : entry.error ? "!" : "";
      const name = row.querySelector<HTMLElement>(".file-list-name") ?? document.createElement("span");
      name.className = "file-list-name";
      name.textContent = entry.name;
      if (!marker.parentNode) row.append(marker, name);
      orderedRows.push(row);
    }
    this.columns.setRows(orderedRows);
    this.list.scrollTop = scroll;
    if (this.model.focused !== null) this.list.setAttribute("aria-activedescendant", `file-list-row-${this.model.focused}`);
    else this.list.removeAttribute("aria-activedescendant");
    this.empty.hidden = this.model.entries.length > 0;
    this.clear.disabled = this.model.entries.length === 0;
    this.count.textContent = t("fileList.count", { count: this.model.entries.length, selected: this.model.selected.size });
    const pending = this.model.entries.some(entry => entry.size === undefined || entry.modified === undefined);
    for (const option of this.sort.options) option.disabled = pending && /^(size|modified):/.test(option.value);
  }

  private onKeyDown(event: KeyboardEvent): void {
    const entries = this.model.entries;
    const current = entries.findIndex(entry => entry.id === this.model.focused);
    const rowsPerColumn = this.viewMode === "columns" ? this.columns.rowsPerColumn : 1;
    let destination: FileListEntry | undefined;
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) || (this.viewMode === "columns" && ["ArrowLeft", "ArrowRight"].includes(event.key))) {
      destination = entries[fileListNavigationIndex(current, event.key, rowsPerColumn, entries.length)];
    }
    else if (event.key.toLowerCase() === "a" && (event.ctrlKey || event.metaKey)) this.model.selectAll();
    else if (event.key === "Delete") this.model.remove(new Set(this.model.selected));
    else if (event.key === "Enter") { const entry = entries[Math.max(0, current)]; if (entry) void this.options.onOpen(entry.path); }
    else return;
    event.preventDefault();
    event.stopPropagation();
    if (destination) {
      if (event.ctrlKey && !event.shiftKey) this.model.focused = destination.id;
      else this.model.select(destination.id, { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey });
    }
    this.render();
    this.list.querySelector<HTMLElement>(`[data-id="${this.model.focused}"]`)?.scrollIntoView({ block: "nearest" });
  }
}
