export interface FileListColumnRange { start: number; end: number; }

export function fileListRowCapacity(height: number, rowHeight: number): number {
  return Math.max(1, Math.floor(Math.max(0, height) / Math.max(1, rowHeight)));
}

export function fileListColumnRanges(count: number, rows: number): FileListColumnRange[] {
  const capacity = Math.max(1, Math.floor(rows));
  const result: FileListColumnRange[] = [];
  for (let start = 0; start < count; start += capacity) result.push({ start, end: Math.min(count, start + capacity) });
  return result;
}

export function fileListAutomaticWidths(names: readonly string[], rows: number, measure: (name: string) => number, chrome: number, minimum = 120): number[] {
  return fileListColumnRanges(names.length, rows).map(range => {
    let width = 0;
    for (let index = range.start; index < range.end; index++) width = Math.max(width, measure(names[index]));
    return Math.max(minimum, Math.ceil(width + chrome));
  });
}

interface ColumnView {
  element: HTMLElement;
  rows: HTMLElement;
  resizer: HTMLElement;
  automaticWidth: number;
}

/** Column-first list view. Rows remain the same DOM nodes across selection updates. */
export class FileListColumns {
  rowsPerColumn = 1;
  private enabled = false;
  private rows: readonly HTMLElement[] = [];
  private columns: ColumnView[] = [];
  private readonly manualWidths = new Map<number, number>();
  private readonly nameWidths = new Map<string, number>();
  private readonly canvas = document.createElement("canvas");
  private fontKey = "";
  private orderKey = "";
  private baseCapacity = 0;
  private frame = 0;
  private resizing: { index: number; x: number; width: number } | null = null;

  constructor(private readonly list: HTMLElement, private readonly label: (column: number) => string) {
    new ResizeObserver(() => this.schedule()).observe(list, { box: "border-box" });
    void document.fonts?.ready.then(() => { this.fontKey = ""; this.schedule(); });
    list.addEventListener("wheel", event => {
      if (!this.enabled || event.ctrlKey || list.scrollWidth <= list.clientWidth || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      list.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? list.clientWidth : 1);
    }, { passive: false });
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.list.classList.toggle("file-list-columns", enabled);
    if (enabled) this.schedule(); else this.singleColumn();
  }

  setRows(rows: readonly HTMLElement[]): void {
    const key = rows.map(row => row.dataset.id).join(",");
    if (key !== this.orderKey) {
      this.orderKey = key;
      this.manualWidths.clear();
      this.resizing = null;
    }
    this.rows = rows;
    if (this.enabled) this.schedule(); else this.singleColumn();
  }

  resetWidths(): void { this.manualWidths.clear(); this.schedule(); }

  private schedule(): void {
    if (!this.enabled || this.frame) return;
    this.frame = requestAnimationFrame(() => { this.frame = 0; this.layout(); });
  }

  private singleColumn(): void {
    this.resizing = null;
    this.list.style.overflowX = "";
    for (const [index, row] of this.rows.entries()) {
      if (this.list.children[index] !== row) this.list.insertBefore(row, this.list.children[index] ?? null);
    }
    for (const column of this.columns) column.element.remove();
    this.columns = [];
  }

  private textMetrics(): { rowHeight: number; chrome: number; measure(name: string): number } {
    const probe = document.createElement("div");
    probe.className = "file-list-row current";
    probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;height:auto;flex-basis:auto;width:max-content";
    const marker = document.createElement("span");
    marker.className = "file-list-marker";
    const name = document.createElement("span");
    name.className = "file-list-name";
    name.textContent = "M";
    probe.append(marker, name);
    this.list.append(probe);
    const rowStyle = getComputedStyle(probe);
    const nameStyle = getComputedStyle(name);
    const font = `${nameStyle.fontWeight} ${nameStyle.fontSize} ${nameStyle.fontFamily}`;
    const spacing = Number.parseFloat(nameStyle.letterSpacing) || 0;
    const key = `${font}|${spacing}`;
    if (key !== this.fontKey) { this.fontKey = key; this.nameWidths.clear(); this.manualWidths.clear(); }
    const context = this.canvas.getContext("2d")!;
    context.font = font;
    const number = (value: string) => Number.parseFloat(value) || 0;
    const chrome = number(rowStyle.paddingLeft) + number(rowStyle.paddingRight) + number(rowStyle.borderLeftWidth)
      + number(rowStyle.borderRightWidth) + number(rowStyle.columnGap) + number(getComputedStyle(marker).width) + 10;
    const rowHeight = Math.ceil(probe.getBoundingClientRect().height);
    probe.remove();
    return { rowHeight, chrome, measure: text => {
      let width = this.nameWidths.get(text);
      if (width === undefined) {
        width = context.measureText(text).width + Math.max(0, Array.from(text).length - 1) * spacing;
        this.nameWidths.set(text, width);
      }
      return width;
    } };
  }

  private layout(): void {
    if (!this.enabled || this.list.getBoundingClientRect().width === 0 || this.list.getBoundingClientRect().height === 0) return;
    const { rowHeight, chrome, measure } = this.textMetrics();
    const names = this.rows.map(row => row.querySelector(".file-list-name")?.textContent ?? "");
    this.list.style.overflowX = "hidden";
    const capacityWithoutScrollbar = fileListRowCapacity(this.list.clientHeight, rowHeight);
    if (capacityWithoutScrollbar !== this.baseCapacity && !this.resizing) this.manualWidths.clear();
    this.baseCapacity = capacityWithoutScrollbar;
    const widthsFor = (capacity: number) => fileListAutomaticWidths(names, capacity, measure, chrome)
      .map((width, index) => this.manualWidths.get(index) ?? width);
    const withoutScrollbar = widthsFor(capacityWithoutScrollbar);
    if (withoutScrollbar.reduce((sum, width) => sum + width, 0) > this.list.clientWidth + 1) this.list.style.overflowX = "scroll";
    const capacity = fileListRowCapacity(this.list.clientHeight, rowHeight);
    this.rowsPerColumn = capacity;
    const ranges = fileListColumnRanges(this.rows.length, capacity);
    const automatic = fileListAutomaticWidths(names, capacity, measure, chrome);
    this.list.style.setProperty("--file-list-item-height", `${rowHeight}px`);
    this.list.style.setProperty("--file-list-column-height", `${this.list.clientHeight}px`);
    for (const [index, range] of ranges.entries()) {
      const column = this.columns[index] ?? this.createColumn(index);
      this.columns[index] = column;
      column.automaticWidth = automatic[index];
      column.element.style.width = `${this.manualWidths.get(index) ?? column.automaticWidth}px`;
      column.resizer.setAttribute("aria-label", this.label(index + 1));
      column.resizer.setAttribute("aria-valuenow", String(Math.round(this.manualWidths.get(index) ?? column.automaticWidth)));
      if (this.list.children[index] !== column.element) this.list.insertBefore(column.element, this.list.children[index] ?? null);
      for (let source = range.start; source < range.end; source++) {
        const row = this.rows[source];
        const offset = source - range.start;
        if (column.rows.children[offset] !== row) column.rows.insertBefore(row, column.rows.children[offset] ?? null);
      }
    }
    for (const column of this.columns.splice(ranges.length)) column.element.remove();
  }

  private createColumn(index: number): ColumnView {
    const element = document.createElement("div");
    element.className = "file-list-column";
    element.dataset.column = String(index);
    const rows = document.createElement("div");
    rows.className = "file-list-column-rows";
    const resizer = document.createElement("div");
    resizer.className = "file-list-column-resizer";
    resizer.tabIndex = 0;
    resizer.setAttribute("role", "separator");
    resizer.setAttribute("aria-orientation", "vertical");
    resizer.setAttribute("aria-valuemin", "80");
    element.append(rows, resizer);
    const column = { element, rows, resizer, automaticWidth: 120 };
    const setWidth = (width: number) => {
      this.manualWidths.set(index, Math.max(80, Math.round(width)));
      element.style.width = `${this.manualWidths.get(index)}px`;
      this.schedule();
    };
    resizer.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      event.preventDefault(); event.stopPropagation();
      this.resizing = { index, x: event.clientX, width: element.getBoundingClientRect().width };
      resizer.setPointerCapture(event.pointerId);
    });
    resizer.addEventListener("pointermove", event => {
      if (this.resizing?.index === index) setWidth(this.resizing.width + event.clientX - this.resizing.x);
    });
    const finish = (event: PointerEvent) => {
      if (this.resizing?.index !== index) return;
      this.resizing = null;
      if (resizer.hasPointerCapture(event.pointerId)) resizer.releasePointerCapture(event.pointerId);
      this.schedule();
    };
    resizer.addEventListener("pointerup", finish);
    resizer.addEventListener("pointercancel", finish);
    resizer.addEventListener("dblclick", event => {
      event.preventDefault(); event.stopPropagation();
      this.manualWidths.delete(index); this.schedule();
    });
    resizer.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      if (event.key === "Home") { this.manualWidths.delete(index); this.schedule(); }
      else setWidth(element.getBoundingClientRect().width + (event.key === "ArrowRight" ? 16 : -16));
    });
    return column;
  }
}
