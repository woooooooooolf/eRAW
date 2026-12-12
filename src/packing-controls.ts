import type { Packing } from "./types";

export interface PackingControlState {
  bitDepth: number;
  bitDepthLocked: boolean;
  endiannessVisible: boolean;
  bitAlignmentVisible: boolean;
}

const FIXED_BIT_DEPTHS: Record<Packing, number | undefined> = {
  unpacked8: 8,
  unpacked16: undefined,
  mipiRaw10: 10,
  mipiRaw12: 12,
  mipiRaw14: 14,
};

export function fixedPackingBitDepth(packing: Packing): number | undefined {
  return FIXED_BIT_DEPTHS[packing];
}

export function packingControlState(packing: Packing, bitDepth: number): PackingControlState {
  const fixedBitDepth = fixedPackingBitDepth(packing);
  const effectiveBitDepth = fixedBitDepth ?? bitDepth;
  const unpacked16 = packing === "unpacked16";
  return {
    bitDepth: effectiveBitDepth,
    bitDepthLocked: fixedBitDepth !== undefined,
    endiannessVisible: unpacked16,
    bitAlignmentVisible: unpacked16 && effectiveBitDepth < 16,
  };
}
