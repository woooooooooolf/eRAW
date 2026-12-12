export type FileListSort = "name" | "path" | "extension" | "added" | "size" | "modified";
export type FileListDockLocation = "parameters" | "opposite" | "bottom";
export type FileListViewMode = "single" | "columns";

export function defaultFileListView(location: FileListDockLocation): FileListViewMode {
  return location === "bottom" ? "columns" : "single";
}

export function fileListNavigationIndex(current: number, key: string, rowsPerColumn: number, count: number): number {
  if (count === 0) return -1;
  if (current < 0) return key === "End" || key === "ArrowUp" ? count - 1 : 0;
  const step = Math.max(1, rowsPerColumn);
  const next = key === "Home" ? 0 : key === "End" ? count - 1 : key === "ArrowDown" ? current + 1
    : key === "ArrowUp" ? current - 1 : key === "ArrowRight" ? current + step : key === "ArrowLeft" ? current - step : current;
  return Math.max(0, Math.min(count - 1, next));
}

export interface FileListEntry {
  id: number;
  path: string;
  name: string;
  added: number;
  size?: number | null;
  modified?: number | null;
  error?: boolean;
}

export interface FileListMetadata {
  path: string;
  isFile: boolean | null;
  size: number | null;
  modified: number | null;
}

// Use the target OS, since a backslash is a valid filename character on Linux.
export function filePathKey(path: string): string {
  if (!__ERAW_WINDOWS_PATHS__) return path;
  return path.replaceAll("\\", "/").replace(/^([A-Z]):/, (_, drive: string) => `${drive.toLowerCase()}:`);
}

export function fileName(path: string): string {
  const separator = __ERAW_WINDOWS_PATHS__ ? /[\\/]/ : "/";
  return path.split(separator).at(-1) || path;
}

export class FileListModel {
  entries: FileListEntry[] = [];
  readonly selected = new Set<number>();
  anchor: number | null = null;
  focused: number | null = null;
  private sequence = 0;

  append(paths: readonly string[]): FileListEntry[] {
    const known = new Set(this.entries.map(entry => filePathKey(entry.path)));
    const added: FileListEntry[] = [];
    for (const path of paths) {
      const key = filePathKey(path);
      if (!key || known.has(key)) continue;
      known.add(key);
      const entry = { id: ++this.sequence, path, name: fileName(path), added: this.sequence };
      this.entries.push(entry);
      added.push(entry);
    }
    return added;
  }

  replace(paths: readonly string[]): FileListEntry[] {
    this.clear();
    return this.append(paths);
  }

  clear(): void {
    this.entries = [];
    this.selected.clear();
    this.anchor = null;
    this.focused = null;
  }

  select(id: number, modifiers: { ctrl?: boolean; shift?: boolean } = {}): void {
    const index = this.entries.findIndex(entry => entry.id === id);
    if (index < 0) return;
    const anchorIndex = this.entries.findIndex(entry => entry.id === this.anchor);
    if (modifiers.shift && anchorIndex >= 0) {
      if (!modifiers.ctrl) this.selected.clear();
      for (let i = Math.min(index, anchorIndex); i <= Math.max(index, anchorIndex); i++) {
        this.selected.add(this.entries[i].id);
      }
    } else {
      if (modifiers.ctrl) {
        if (this.selected.has(id)) this.selected.delete(id);
        else this.selected.add(id);
      } else {
        this.selected.clear();
        this.selected.add(id);
      }
      this.anchor = id;
    }
    this.focused = id;
  }

  selectAll(): void {
    this.entries.forEach(entry => this.selected.add(entry.id));
    this.focused ??= this.entries[0]?.id ?? null;
    this.anchor ??= this.focused;
  }

  remove(ids: ReadonlySet<number>): void {
    const oldIndex = this.entries.findIndex(entry => entry.id === this.focused);
    this.entries = this.entries.filter(entry => !ids.has(entry.id));
    for (const id of ids) this.selected.delete(id);
    if (this.anchor !== null && ids.has(this.anchor)) this.anchor = null;
    if (this.focused !== null && ids.has(this.focused)) {
      this.focused = this.entries[Math.max(0, Math.min(oldIndex, this.entries.length - 1))]?.id ?? null;
    }
  }

  applyMetadata(requested: readonly FileListEntry[], results: readonly FileListMetadata[]): void {
    const metadata = new Map(results.map(result => [filePathKey(result.path), result]));
    const requestedIds = new Set(requested.map(entry => entry.id));
    const directories = new Set<number>();
    for (const entry of this.entries) {
      if (!requestedIds.has(entry.id)) continue;
      const result = metadata.get(filePathKey(entry.path));
      if (!result) continue;
      if (result.isFile === false) directories.add(entry.id);
      else {
        entry.size = result.size;
        entry.modified = result.modified;
        entry.error = result.isFile === null;
      }
    }
    this.remove(directories);
  }

  sort(key: FileListSort, descending = false): void {
    const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
    const direction = descending ? -1 : 1;
    const extension = (entry: FileListEntry) => {
      const index = entry.name.lastIndexOf(".");
      return index > 0 ? entry.name.slice(index + 1) : "";
    };
    this.entries.sort((left, right) => {
      let result: number;
      if (key === "size" || key === "modified") {
        const a = left[key], b = right[key];
        if (a == null || b == null) return a == null && b == null ? left.added - right.added : a == null ? 1 : -1;
        result = a - b;
      } else if (key === "added") result = left.added - right.added;
      else result = collator.compare(key === "extension" ? extension(left) : left[key], key === "extension" ? extension(right) : right[key]);
      return result * direction || left.added - right.added;
    });
  }
}
