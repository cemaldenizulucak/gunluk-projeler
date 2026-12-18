import { linearToRgb, parseHex, rgbToHex, rgbToLinear, type Vec3 } from './color';

export const VISIONS = ['normal', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'] as const;
export type Vision = (typeof VISIONS)[number];

export const VISION_LABELS: Record<Vision, string> = {
  normal: 'Normal vision',
  protanopia: 'Protanopia (no red cones)',
  deuteranopia: 'Deuteranopia (no green cones)',
  tritanopia: 'Tritanopia (no blue cones)',
  achromatopsia: 'Achromatopsia (no colour)',
};

type Mat3 = [Vec3, Vec3, Vec3];

/** Machado, Oliveira & Fernandes (2009), severity 1.0, applied to linear RGB. */
const MATRICES: Record<'protanopia' | 'deuteranopia' | 'tritanopia', Mat3> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** How `hex` looks to someone with the given colour vision deficiency. */
export function simulate(hex: string, vision: Vision): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  if (vision === 'normal') return rgbToHex(rgb);
  const lin = rgbToLinear(rgb);
  if (vision === 'achromatopsia') {
    const y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return rgbToHex(linearToRgb([y, y, y]));
  }
  const m = MATRICES[vision];
  const out = m.map((row) => clamp01(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])) as Vec3;
  return rgbToHex(linearToRgb(out));
}
