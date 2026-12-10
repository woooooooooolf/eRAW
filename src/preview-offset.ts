export const MIN_PREVIEW_OFFSET = -65535;
export const MAX_PREVIEW_OFFSET = 65535;

export function normalizePreviewOffset(value: unknown, fallback = 0): number {
  if (typeof value !== "number" && typeof value !== "string") return fallback;
  if (typeof value === "string" && !value.trim()) return fallback;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  const integer = Math.trunc(numeric);
  return Math.max(MIN_PREVIEW_OFFSET, Math.min(MAX_PREVIEW_OFFSET, integer)) || 0;
}
