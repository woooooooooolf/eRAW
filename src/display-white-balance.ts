import type { AnalysisRect, CfaPattern, DisplayMode, DisplayWhiteBalance } from "./types";

export const MIN_WHITE_BALANCE_GAIN = 0.01;
export const MAX_WHITE_BALANCE_GAIN = 16;
export const WHITE_BALANCE_GAIN_STEP = 0.001;
export const WHITE_BALANCE_SAMPLE_SIZE = 32;

export function defaultWhiteBalance(): DisplayWhiteBalance {
  return { red: 1, blue: 1 };
}

export function normalizeWhiteBalanceGain(value: unknown, fallback = 1): number {
  if (typeof value !== "number" && typeof value !== "string") return fallback;
  if (typeof value === "string" && !value.trim()) return fallback;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  const bounded = Math.max(MIN_WHITE_BALANCE_GAIN, Math.min(MAX_WHITE_BALANCE_GAIN, numeric));
  return Math.round(bounded * 1000) / 1000;
}

export function whiteBalanceAvailable(cfa: CfaPattern, mode: DisplayMode): boolean {
  return cfa !== "MONO" && ["demosaic", "red", "green", "blue"].includes(mode);
}

export function whiteBalanceGains(
  balance: DisplayWhiteBalance | undefined,
  cfa: CfaPattern,
  mode: DisplayMode,
): [number, number, number] {
  if (!balance || !whiteBalanceAvailable(cfa, mode)) return [1, 1, 1];
  if (mode === "demosaic") return [balance.red, 1, balance.blue];
  const gain = mode === "red" ? balance.red : mode === "blue" ? balance.blue : 1;
  return [gain, gain, gain];
}

/** Common gain-only headroom; never depends on scene content or changes stored R/B/EV. */
export function whiteBalanceDisplayGains(
  balance: DisplayWhiteBalance,
  cfa: CfaPattern,
  mode: DisplayMode,
): [number, number, number] {
  const gains = whiteBalanceGains(balance, cfa, mode);
  if (!whiteBalanceAvailable(cfa, mode)) return gains;
  const headroom = 1 / Math.max(balance.red, 1, balance.blue);
  return gains.map(gain => gain * headroom) as [number, number, number];
}

export function whiteBalanceSampleRect(
  point: { x: number; y: number },
  width: number,
  height: number,
): AnalysisRect | null {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0
    || !Number.isFinite(point.x) || !Number.isFinite(point.y)
    || point.x < 0 || point.y < 0 || point.x >= width || point.y >= height) return null;
  const patchWidth = Math.min(WHITE_BALANCE_SAMPLE_SIZE, width);
  const patchHeight = Math.min(WHITE_BALANCE_SAMPLE_SIZE, height);
  return {
    x: Math.max(0, Math.min(width - patchWidth, Math.floor(point.x) - Math.floor(patchWidth / 2))),
    y: Math.max(0, Math.min(height - patchHeight, Math.floor(point.y) - Math.floor(patchHeight / 2))),
    width: patchWidth,
    height: patchHeight,
  };
}
