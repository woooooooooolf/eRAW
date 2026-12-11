import { normalizeDisplayExposure } from "./display-adjustment";
import { whiteBalanceDisplayGains } from "./display-white-balance";
import type { CfaPattern, DisplayMode, DisplayWhiteBalance, DisplayWindow } from "./types";

export interface DisplayMapping {
  black: number;
  span: number;
  gains: [number, number, number];
  neutral: boolean;
}

export function displayTileIsRgb(cfa: CfaPattern, mode: DisplayMode): boolean {
  return cfa !== "MONO" && mode === "demosaic";
}

export function displayMapping(
  window: DisplayWindow,
  exposure: number,
  balance: DisplayWhiteBalance,
  cfa: CfaPattern,
  mode: DisplayMode,
): DisplayMapping {
  const gain = 2 ** normalizeDisplayExposure(exposure);
  const gains = whiteBalanceDisplayGains(balance, cfa, mode).map(value => value * gain) as [number, number, number];
  return {
    black: window.blackPoint,
    span: Math.max(1, window.whitePoint - window.blackPoint),
    gains,
    neutral: gains.every(value => value === 1),
  };
}

/** DN is kept intact until this final screen/PNG quantization. */
export function displayByte(value: number, channel: number, mapping: DisplayMapping): number {
  const signal = Math.max(0, value - mapping.black);
  if (mapping.neutral) {
    return Math.floor((Math.min(signal, mapping.span) * 255 + Math.floor(mapping.span / 2)) / mapping.span);
  }
  return Math.round(Math.min(255, signal * mapping.gains[channel] * 255 / mapping.span));
}

/** Supported native targets are little-endian x64; IPC fields are explicitly LE u16. */
export function displayTileWords(bytes: Uint8Array, rgb: boolean, pixels: number): Uint16Array {
  const expected = pixels * (rgb ? 8 : 4);
  if (bytes.byteLength !== expected) throw new Error("display_tile_invalid_length");
  const aligned = bytes.byteOffset % 2 === 0 ? bytes : bytes.slice();
  return new Uint16Array(aligned.buffer, aligned.byteOffset, aligned.byteLength / 2);
}
