import type { QualityLevel } from "./save";

export type QualityPreset = "low" | "medium" | "high";

export interface QualitySettings {
  level: QualityPreset;
  pixelRatio: number;
  snowScale: number;
  vfxScale: number;
}

/** Resout le preset graphique effectif (pixel ratio, neige, VFX). */
export function resolveQuality(level: QualityLevel | string, devicePixelRatio: number, width: number, coarse = false): QualitySettings {
  const dpr = typeof devicePixelRatio === "number" && Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const w = typeof width === "number" && Number.isFinite(width) && width > 0 ? width : 1024;
  let preset: QualityPreset;
  if (level === "low" || level === "medium" || level === "high") preset = level;
  else if (level === "auto") preset = w <= 700 || coarse ? "medium" : "high";
  else preset = "medium";
  if (preset === "low") return { level: "low", pixelRatio: 1, snowScale: 0.4, vfxScale: 0.5 };
  if (preset === "medium") return { level: "medium", pixelRatio: Math.min(dpr, 1.35), snowScale: 0.75, vfxScale: 0.8 };
  return { level: "high", pixelRatio: Math.min(dpr, 1.75), snowScale: 1, vfxScale: 1 };
}
