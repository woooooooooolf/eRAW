import { Channel, invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { t } from "./i18n";
import type { UpdateResult } from "./update-check";
import type {
  AnalysisRequest,
  AnalysisResult,
  DocumentInfo,
  ExportRequest,
  ExportProgress,
  ExportResult,
  PixelInspectionRequest,
  PixelSample,
  RawDisplayRangeRequest,
  RawDisplayRangeResult,
  RawDescriptor,
  StartupDocument,
  TileRequest,
  WhiteBalanceRequest,
  WhiteBalanceResult,
} from "./types";

export function takeStartupDocument(): Promise<StartupDocument | null> {
  return invoke("take_startup_document");
}

export function getSystemUiLanguages(): Promise<string[]> {
  return invoke("get_system_ui_languages");
}

export function openProjectRepository(): Promise<void> {
  return invoke("open_project_repository");
}

export function checkForUpdates(): Promise<UpdateResult> {
  return invoke("check_for_updates");
}

export function openUpdateTarget(target: "download" | "release" | "latest"): Promise<void> {
  return invoke("open_update_target", { target });
}

export async function chooseRawFiles(): Promise<string[] | null> {
  const result = await open({
    title: t("empty.open"),
    multiple: true,
    directory: false,
    filters: [
      { name: t("empty.open"), extensions: ["raw", "bin"] },
      { name: t("file.allFiles"), extensions: ["*"] },
    ],
  });
  return Array.isArray(result) ? result : null;
}

export async function chooseExportFile(defaultPath: string): Promise<string | null> {
  const result = await save({
    title: t("toolbar.export"),
    defaultPath,
    filters: [{ name: "RAW", extensions: ["raw"] }],
  });
  return result ?? null;
}

export async function choosePngFile(defaultPath: string): Promise<string | null> {
  const result = await save({
    title: t("capture.saveTitle"),
    defaultPath,
    filters: [{ name: "PNG", extensions: ["png"] }],
  });
  return result ?? null;
}

export function openDocument(path: string, descriptor: RawDescriptor): Promise<DocumentInfo> {
  return invoke("open_document", { path, descriptor });
}

export function closeDocument(): Promise<void> {
  return invoke("close_document");
}

export function updateDescriptor(descriptor: RawDescriptor): Promise<DocumentInfo> {
  return invoke("update_descriptor", { descriptor });
}

export async function renderTile(request: TileRequest): Promise<Uint8Array> {
  const result = await invoke<ArrayBuffer | Uint8Array | number[]>("render_raw_tile", { request });
  if (result instanceof ArrayBuffer) return new Uint8Array(result);
  if (result instanceof Uint8Array) return result;
  return new Uint8Array(result);
}

export async function renderCaptureTile(request: TileRequest, captureRevision: number): Promise<Uint8Array> {
  const result = await invoke<ArrayBuffer | Uint8Array | number[]>("render_raw_tile", { request, captureRevision });
  return result instanceof Uint8Array ? result : new Uint8Array(result);
}

export function cancelRawCapture(captureRevision: number): Promise<void> {
  return invoke("cancel_raw_capture", { captureRevision });
}

export async function inspectPixels(request: PixelInspectionRequest): Promise<Uint8Array> {
  const result = await invoke<ArrayBuffer | Uint8Array | number[]>("inspect_raw_pixels", { request });
  if (result instanceof ArrayBuffer) return new Uint8Array(result);
  if (result instanceof Uint8Array) return result;
  return new Uint8Array(result);
}

export function samplePixel(x: number, y: number, frame: number): Promise<PixelSample> {
  return invoke("sample_raw_pixel", { x, y, frame });
}

export function analyzeRawImage(request: AnalysisRequest): Promise<AnalysisResult> {
  return invoke("analyze_raw_image", { request });
}

export function cancelRawAnalysis(analysisRevision: number): Promise<void> {
  return invoke("cancel_raw_analysis", { analysisRevision });
}

export function calculateRawDisplayRange(
  request: RawDisplayRangeRequest,
): Promise<RawDisplayRangeResult> {
  return invoke("calculate_raw_display_range", { request });
}

export function cancelRawDisplayRange(displayRangeRevision: number): Promise<void> {
  return invoke("cancel_raw_display_range", { displayRangeRevision });
}

export function estimateRawWhiteBalance(request: WhiteBalanceRequest): Promise<WhiteBalanceResult> {
  return invoke("estimate_raw_white_balance", { request });
}

export function cancelRawWhiteBalance(whiteBalanceRevision: number): Promise<void> {
  return invoke("cancel_raw_white_balance", { whiteBalanceRevision });
}

export function exportDocument(
  request: ExportRequest,
  exportRevision: number,
  onProgress: (progress: ExportProgress) => void,
): Promise<ExportResult> {
  const progressChannel = new Channel<ExportProgress>();
  progressChannel.onmessage = onProgress;
  return invoke("export_document", { request, exportRevision, onProgress: progressChannel });
}

export function cancelRawExport(exportRevision: number): Promise<void> {
  return invoke("cancel_raw_export", { exportRevision });
}

export function savePng(path: string, png: Uint8Array): Promise<void> {
  return invoke("save_png", { path, png });
}

export function getFileListMetadata(paths: string[]): Promise<import("./file-list-state").FileListMetadata[]> {
  return invoke("get_file_list_metadata", { paths });
}
