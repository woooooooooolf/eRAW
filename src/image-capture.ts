import { renderTile } from "./api";
import type { CaptureJob } from "./image-capture-session";
import {
  channelTint,
  type ChannelRenderingMode,
} from "./channel-rendering";
import { displayByte, displayMapping, displayTileIsRgb, displayTileWords } from "./display-pipeline";
import {
  normalizeMissingPixelColor,
  type MissingPixelAppearance,
} from "./missing-pixel-rendering";
import type {
  CfaPattern,
  DisplayMode,
  DisplayWindow,
  DisplayWhiteBalance,
  ProcessingSettings,
  TileRequest,
} from "./types";

export const CAPTURE_TILE_SIZE = 256;
export const PREVIEW_MAX_EDGE = 4096;
const PREVIEW_CONCURRENCY = 4;

const DARK_CHECKER: readonly [readonly [number, number, number], readonly [number, number, number]] = [
  [73, 81, 92],
  [41, 47, 55],
];
const LIGHT_CHECKER: readonly [readonly [number, number, number], readonly [number, number, number]] = [
  [232, 236, 241],
  [198, 204, 212],
];

export interface PreviewCaptureSnapshot {
  generation: number;
  renderRevision: number;
  frame: number;
  imageWidth: number;
  imageHeight: number;
  mode: DisplayMode;
  cfa: CfaPattern;
  processing: ProcessingSettings;
  previewOffset: number;
  displayWindow: DisplayWindow;
  whiteBalance: DisplayWhiteBalance;
  channelRendering: ChannelRenderingMode;
  displayExposure: number;
  missingPixelAppearance: MissingPixelAppearance;
}

export interface PreviewDimensions {
  level: number;
  scale: number;
  width: number;
  height: number;
}

type TileRenderer = (request: TileRequest) => Promise<Uint8Array>;

export function previewDimensions(
  imageWidth: number,
  imageHeight: number,
  maxEdge = PREVIEW_MAX_EDGE,
): PreviewDimensions {
  const safeWidth = Math.max(1, Math.trunc(imageWidth));
  const safeHeight = Math.max(1, Math.trunc(imageHeight));
  const safeMaxEdge = Math.max(1, Math.trunc(maxEdge));
  let level = 0;
  while (
    Math.ceil(safeWidth / 2 ** level) > safeMaxEdge
    || Math.ceil(safeHeight / 2 ** level) > safeMaxEdge
  ) {
    level += 1;
  }
  const scale = 2 ** level;
  return {
    level,
    scale,
    width: Math.ceil(safeWidth / scale),
    height: Math.ceil(safeHeight / scale),
  };
}

function solidColor(color: string): [number, number, number] {
  const normalized = normalizeMissingPixelColor(color);
  return [
    Number.parseInt(normalized.slice(1, 3), 16),
    Number.parseInt(normalized.slice(3, 5), 16),
    Number.parseInt(normalized.slice(5, 7), 16),
  ];
}

type PreviewPresentation = Pick<PreviewCaptureSnapshot, "cfa" | "mode" | "channelRendering" | "displayWindow" | "whiteBalance" | "displayExposure" | "missingPixelAppearance">;

function previewTileMapper(
  presentation: PreviewPresentation,
): (bytes: Uint8Array, tileX: number, tileY: number, tileSize?: number) => Uint8Array {
  const { mode, cfa, channelRendering, missingPixelAppearance: missing } = presentation;
  const rgb = displayTileIsRgb(cfa, mode);
  const stride = rgb ? 4 : 2;
  const tint = channelTint(mode, channelRendering);
  const mapping = displayMapping(presentation.displayWindow, presentation.displayExposure, presentation.whiteBalance, cfa, mode);
  const solid = solidColor(missing.color);
  // A snapshot has at most three 64 KiB tables. Reuse them across all tiles
  // instead of performing millions of floating-point mappings on the UI thread.
  const tables = new Map<number, Uint8Array>();
  const channels = mapping.gains.map((gain, channel) => {
    let table = tables.get(gain);
    if (!table) {
      table = new Uint8Array(65536);
      for (let dn = 0; dn < table.length; dn += 1) table[dn] = displayByte(dn, channel, mapping);
      tables.set(gain, table);
    }
    return table;
  });
  return (bytes, tileX, tileY, tileSize = CAPTURE_TILE_SIZE) => {
    const words = displayTileWords(bytes, rgb, tileSize * tileSize);
    const output = new Uint8Array(tileSize * tileSize * 4);
    for (let pixel = 0; pixel < tileSize * tileSize; pixel += 1) {
      const offset = pixel * 4;
      const source = pixel * stride;
      const metadata = words[source + stride - 1];
      const status = metadata & 255;
      if (status === 0) continue;
      if (status === 254) {
        const x = tileX * tileSize + pixel % tileSize;
        const y = tileY * tileSize + Math.floor(pixel / tileSize);
        const lightSquare = (Math.floor(x / 12) + Math.floor(y / 12)) % 2 === 0;
        const replacement = missing.pattern === "solid"
          ? solid
          : (missing.pattern === "lightCheckerboard" ? LIGHT_CHECKER : DARK_CHECKER)[lightSquare ? 0 : 1];
        output.set(replacement, offset);
      } else {
        const site = metadata >> 8;
        for (let channel = 0; channel < 3; channel += 1) {
          const value = words[source + (rgb ? channel : 0)];
          const visible = rgb || site === 0 ? tint[channel] : Number(site === channel + 1);
          output[offset + channel] = channels[channel][value] * visible;
        }
      }
      output[offset + 3] = 255;
    }
    return output;
  };
}

export function applyPreviewPresentation(
  bytes: Uint8Array, tileX: number, tileY: number, presentation: PreviewPresentation,
  tileSize = CAPTURE_TILE_SIZE,
): Uint8Array {
  return previewTileMapper(presentation)(bytes, tileX, tileY, tileSize);
}

export async function renderPreviewCanvas(
  snapshot: PreviewCaptureSnapshot,
  renderer: TileRenderer = renderTile,
  job?: CaptureJob,
): Promise<HTMLCanvasElement> {
  job?.check();
  const dimensions = previewDimensions(snapshot.imageWidth, snapshot.imageHeight);
  const presentTile = previewTileMapper(snapshot);
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext("2d", { alpha: true });
  if (!context) throw new Error("preview_canvas_unavailable");
  const columns = Math.ceil(dimensions.width / CAPTURE_TILE_SIZE);
  const rows = Math.ceil(dimensions.height / CAPTURE_TILE_SIZE);
  const coordinates: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) coordinates.push({ x, y });
  }
  let next = 0;
  let failed = false;
  const worker = async () => {
    try {
      while (!failed && next < coordinates.length) {
        job?.check();
        const coordinate = coordinates[next];
        next += 1;
        const bytes = await renderer({
          generation: snapshot.generation,
          renderRevision: snapshot.renderRevision,
          frame: snapshot.frame,
          level: dimensions.level,
          tileX: coordinate.x,
          tileY: coordinate.y,
          tileSize: CAPTURE_TILE_SIZE,
          mode: snapshot.mode,
          processing: snapshot.processing,
          previewOffset: snapshot.previewOffset,
        });
        job?.check();
        if (failed) return;
        const rgba = presentTile(bytes, coordinate.x, coordinate.y);
        context.putImageData(
          new ImageData(new Uint8ClampedArray(rgba), CAPTURE_TILE_SIZE, CAPTURE_TILE_SIZE),
          coordinate.x * CAPTURE_TILE_SIZE, coordinate.y * CAPTURE_TILE_SIZE,
        );
      }
    } catch (error) {
      failed = true;
      job?.cancel();
      throw error;
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(PREVIEW_CONCURRENCY, coordinates.length) }, () => worker()),
  );
  job?.check();
  return canvas;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("png_encoding_failed"));
    }, "image/png");
  });
}

export function canvasRgba(canvas: HTMLCanvasElement): Uint8Array {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("capture_canvas_unavailable");
  return new Uint8Array(context.getImageData(0, 0, canvas.width, canvas.height).data);
}

export function drawViewportBackground(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  cssWidth: number,
  cssHeight: number,
  colors: { surface: string; pattern: string; glow: string },
): void {
  context.fillStyle = colors.surface;
  context.fillRect(0, 0, width, height);

  const scaleX = width / Math.max(1, cssWidth);
  const scaleY = height / Math.max(1, cssHeight);
  const gradient = context.createRadialGradient(
    width * 0.5,
    height * 0.42,
    0,
    width * 0.5,
    height * 0.42,
    Math.max(width, height) * 0.5,
  );
  gradient.addColorStop(0, colors.glow);
  gradient.addColorStop(1, "transparent");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  const cellWidth = 6 * scaleX;
  const cellHeight = 6 * scaleY;
  context.fillStyle = colors.pattern;
  for (let y = 0, row = 0; y < height; y += cellHeight, row += 1) {
    for (let x = row % 2 === 0 ? 0 : cellWidth; x < width; x += cellWidth * 2) {
      context.fillRect(x, y, cellWidth, cellHeight);
    }
  }
}
