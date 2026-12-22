import type { GameMode } from "./core";
import { isDateKey } from "./daily";

export interface GhostSample {
  t: number;
  x: number;
  y: number;
  z: number;
  h: number;
}

export interface GhostRun {
  mode: GameMode;
  seed: number;
  score: number;
  dateKey: string;
  samples: GhostSample[];
}

export interface GhostPose {
  x: number;
  y: number;
  z: number;
  h: number;
}

export const GHOST_SAMPLE_INTERVAL = 0.2;
export const GHOST_MAX_SAMPLES = 600;

const MODES: readonly GameMode[] = ["tournee", "tempete", "defi"];

function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function wrapPi(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function appendGhostSample(samples: GhostSample[], t: number, x: number, y: number, z: number, h: number): boolean {
  if (!Array.isArray(samples) || samples.length >= GHOST_MAX_SAMPLES) return false;
  if (!finite(t) || t < 0 || !finite(x) || !finite(y) || !finite(z) || !finite(h)) return false;
  samples.push({ t, x, y, z, h });
  return true;
}

export function sampleGhostAt(samples: readonly GhostSample[], t: number): GhostPose | null {
  if (!Array.isArray(samples) || samples.length === 0 || !finite(t)) return null;
  const first = samples[0];
  if (t < first.t) return { x: first.x, y: first.y, z: first.z, h: first.h };
  const last = samples[samples.length - 1];
  if (t > last.t) return null;
  if (t === last.t) return { x: last.x, y: last.y, z: last.z, h: last.h };
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = b.t - a.t;
  const k = span > 1e-9 ? (t - a.t) / span : 0;
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    z: a.z + (b.z - a.z) * k,
    h: a.h + wrapPi(b.h - a.h) * k,
  };
}

export function validateGhost(raw: unknown): GhostRun | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.mode !== "string" || !(MODES as readonly string[]).includes(o.mode)) return null;
  if (!finite(o.seed) || o.seed < 0 || o.seed > 0xffffffff) return null;
  if (!isDateKey(o.dateKey)) return null;
  if (!Array.isArray(o.samples)) return null;
  const samples: GhostSample[] = [];
  for (const item of o.samples) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    if (!finite(s.t) || s.t < 0 || !finite(s.x) || !finite(s.y) || !finite(s.z) || !finite(s.h)) continue;
    if (samples.length >= GHOST_MAX_SAMPLES) break;
    samples.push({ t: s.t, x: s.x, y: s.y, z: s.z, h: s.h });
  }
  if (samples.length === 0) return null;
  samples.sort((a, b) => a.t - b.t);
  const score = finite(o.score) && o.score > 0 ? Math.floor(o.score) : 0;
  return { mode: o.mode as GameMode, seed: Math.floor(o.seed) >>> 0, score, dateKey: o.dateKey, samples };
}
