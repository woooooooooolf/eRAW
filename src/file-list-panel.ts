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
  private readonly view = document.createElement("select");
  private readonly sizingCanvas = document.createElement("canvas");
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
    this.view.id = "file-list-view";
    toolbar.append(this.sort, this.view, this.count);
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
    document.body.append(this.menu);
    this.view.addEventListener("change", () => this.setViewMode(this.view.value === "columns" ? "columns" : "single", true));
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
    });
    window.addEventListener("blur", () => this.closeMenu());
    void document.fonts?.ready.then(() => this.fitToolbarControls());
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
  closeMenu(): void { this.menu.hidden = true; }

  setViewMode(mode: FileListViewMode, notify = false): void {
    const changed = mode !== this.viewMode;
    this.viewMode = mode;
    this.root.dataset.viewMode = mode;
    this.columns.setEnabled(mode === "columns");
    this.updateViewSelect();
    this.fitToolbarControls();
    this.closeMenu();
    if (changed && notify) this.options.onViewModeChange(mode);
  }

  private updateViewSelect(): void {
    this.view.value = this.viewMode;
    this.view.title = t("fileList.viewMode");
    this.view.setAttribute("aria-label", this.view.title);
  }

  private fitToolbarControls(): void {
    if (!this.root.isConnected) return;
    const context = this.sizingCanvas.getContext("2d");
    if (!context) return;
    for (const control of [this.sort, this.view]) {
      const style = getComputedStyle(control);
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const labels = control === this.sort ? [t("fileList.sort")] : Array.from(control.options, option => option.text);
      const spacing = Number.parseFloat(style.letterSpacing) || 0;
      const textWidth = Math.max(0, ...labels.map(label => context.measureText(label).width + Math.max(0, Array.from(label).length - 1) * spacing));
      const chrome = [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth]
        .reduce((sum, value) => sum + (Number.parseFloat(value) || 0), 0);
      control.style.width = `${Math.ceil(textWidth + chrome + 2)}px`;
    }
  }

  containsDrop(x: number, y: number): boolean {
    const bounds = this.root.getBoundingClientRect();
    return !this.root.hidden && bounds.width > 0 && bounds.height > 0 && x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
  }

  localize(): void {
    this.title.textContent = t("fileList.title");
    this.root.dataset.viewMode = this.viewMode;
    this.view.replaceChildren(new Option(t("fileList.singleColumn"), "single"), new Option(t("fileList.multipleColumns"), "columns"));
    this.updateViewSelect();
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
      this.sort.add(new Option(t("fileList.ascending", { key: name }), `${key}:asc`));
      this.sort.add(new Option(t("fileList.descending", { key: name }), `${key}:desc`));
    }
    this.render();
    this.fitToolbarControls();
  }

  private row(target: EventTarget | null): HTMLElement | null {
    return target instanceof Element ? target.closest<HTMLElement>("[data-id]") : null;
  }

  private render(): void {
    const scroll = this.list.scrollTop;
    const existing = new Map(Array.from(this.list.querySelectorAll<HTMLElement>(".file-list-row")).map(child => [Number(child.dataset.id), child]));
    const orderedRows: HTMLElement[] = [];
    const currentKey = this.currentPath === null ? null : filePathKey(this.currentPath);
    const openingKey = this.openingPath === null ? null : filePathKey(this.openingPath);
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
      const key = filePathKey(entry.path);
      const current = currentKey === key;
      row.classList.toggle("current", current);
      row.classList.toggle("focused", this.model.focused === entry.id);
      if (current) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
      const marker = row.querySelector<HTMLElement>(".file-list-marker") ?? document.createElement("span");
      marker.className = "file-list-marker";
      marker.setAttribute("aria-hidden", "true");
      marker.textContent = openingKey === key ? "…" : current ? "▶" : entry.error ? "!" : "";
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
