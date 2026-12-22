import type { GameMode } from "./core";
import { isDateKey } from "./daily";
import { validateGhost, type GhostRun } from "./ghost";
import { skinById, type SleighSkin } from "./cosmetics";

export const SAVE_KEY = "tournee-des-toits-v1";
export const SAVE_VERSION = 3;
export const MAX_TOP = 5;

export type QualityLevel = "auto" | "low" | "medium" | "high";

export interface SaveStats {
  runs: number;
  delivered: number;
  letters: number;
  stars: number;
  wishes: number;
  tricks: number;
  bestCombo: number;
  distanceKm: number;
  grinds: number;
  rolls: number;
  feverSeconds: number;
}

export interface SaveData {
  version: 3;
  best: number;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  bestTempete: number;
  bestDefi: number;
  daily: { date: string; score: number };
  top5: Record<GameMode, number[]>;
  stats: SaveStats;
  trophies: string[];
  quality: QualityLevel;
  steerAnalog: boolean;
  autoAccel: boolean;
  leftHanded: boolean;
  vibration: boolean;
  tutorialSeen: boolean;
  skin: SleighSkin;
  showGhost: boolean;
  dailyLog: Record<string, number>;
  ghosts: Partial<Record<GameMode, GhostRun>>;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const QUALITIES: readonly QualityLevel[] = ["auto", "low", "medium", "high"];

function defaultStats(): SaveStats {
  return { runs: 0, delivered: 0, letters: 0, stars: 0, wishes: 0, tricks: 0, bestCombo: 0, distanceKm: 0, grinds: 0, rolls: 0, feverSeconds: 0 };
}

export function defaultSave(): SaveData {
  return {
    version: 3,
    best: 0,
    muted: false,
    musicVolume: 1,
    sfxVolume: 1,
    ambienceVolume: 1,
    bestTempete: 0,
    bestDefi: 0,
    daily: { date: "", score: 0 },
    top5: { tournee: [], tempete: [], defi: [] },
    stats: defaultStats(),
    trophies: [],
    quality: "auto",
    steerAnalog: false,
    autoAccel: false,
    leftHanded: false,
    vibration: false,
    tutorialSeen: false,
    skin: "classic",
    showGhost: true,
    dailyLog: {},
    ghosts: {},
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function toCount(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function toFloat(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

function toVolume(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return 1;
  return Math.min(1, Math.max(0, v));
}

function toQuality(v: unknown): QualityLevel {
  return typeof v === "string" && (QUALITIES as readonly string[]).includes(v) ? (v as QualityLevel) : "auto";
}

function parseTop5(raw: unknown): Record<GameMode, number[]> {
  const out: Record<GameMode, number[]> = { tournee: [], tempete: [], defi: [] };
  if (!isRecord(raw)) return out;
  for (const mode of ["tournee", "tempete", "defi"] as const) {
    const arr = raw[mode];
    if (!Array.isArray(arr)) continue;
    out[mode] = arr
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0)
      .map((v) => Math.floor(v))
      .sort((a, b) => b - a)
      .slice(0, MAX_TOP);
  }
  return out;
}

function parseStats(raw: unknown): SaveStats {
  const s = defaultStats();
  if (!isRecord(raw)) return s;
  s.runs = toCount(raw.runs);
  s.delivered = toCount(raw.delivered);
  s.letters = toCount(raw.letters);
  s.stars = toCount(raw.stars);
  s.wishes = toCount(raw.wishes);
  s.tricks = toCount(raw.tricks);
  s.bestCombo = toCount(raw.bestCombo);
  s.distanceKm = toFloat(raw.distanceKm);
  s.grinds = toCount(raw.grinds);
  s.rolls = toCount(raw.rolls);
  s.feverSeconds = toFloat(raw.feverSeconds);
  return s;
}

function parseDaily(raw: unknown): { date: string; score: number } {
  if (!isRecord(raw)) return { date: "", score: 0 };
  const date = typeof raw.date === "string" && DATE_RE.test(raw.date) ? raw.date : "";
  const score = date ? toCount(raw.score) : 0;
  return { date, score };
}

function parseDailyLog(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!isDateKey(k)) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) continue;
    out[k] = Math.floor(v);
  }
  const keys = Object.keys(out).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - 60))) delete out[old];
  return out;
}

function parseGhosts(raw: unknown): Partial<Record<GameMode, GhostRun>> {
  const out: Partial<Record<GameMode, GhostRun>> = {};
  if (!isRecord(raw)) return out;
  for (const mode of ["tournee", "tempete", "defi"] as const) {
    const g = validateGhost(raw[mode]);
    if (g && g.mode === mode) out[mode] = g;
  }
  return out;
}

function parseTrophies(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const id = item.trim().slice(0, 48);
    if (!id || out.includes(id)) continue;
    out.push(id);
    if (out.length >= 64) break;
  }
  return out;
}

export function parseSave(raw: string | null): SaveData {
  if (!raw) return defaultSave();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return defaultSave();
    const version = typeof parsed.version === "number" && Number.isFinite(parsed.version) ? parsed.version : 1;
    // migration v1 (ou ancienne sauvegarde sans version) : record et son seulement
    if (version < 2) {
      const base = defaultSave();
      base.best = toCount(parsed.best);
      base.muted = parsed.muted === true;
      return base;
    }
    return {
      version: 3,
      best: toCount(parsed.best),
      muted: parsed.muted === true,
      musicVolume: toVolume(parsed.musicVolume),
      sfxVolume: toVolume(parsed.sfxVolume),
      ambienceVolume: toVolume(parsed.ambienceVolume),
      bestTempete: toCount(parsed.bestTempete),
      bestDefi: toCount(parsed.bestDefi),
      daily: parseDaily(parsed.daily),
      top5: parseTop5(parsed.top5),
      stats: parseStats(parsed.stats),
      trophies: parseTrophies(parsed.trophies),
      quality: toQuality(parsed.quality),
      steerAnalog: parsed.steerAnalog === true,
      autoAccel: parsed.autoAccel === true,
      leftHanded: parsed.leftHanded === true,
      vibration: parsed.vibration === true,
      tutorialSeen: parsed.tutorialSeen === true,
      skin: skinById(parsed.skin).id,
      showGhost: typeof parsed.showGhost === "boolean" ? parsed.showGhost : true,
      dailyLog: parseDailyLog(parsed.dailyLog),
      ghosts: parseGhosts(parsed.ghosts),
    };
  } catch {
    return defaultSave();
  }
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readSave(storage: StorageLike | null = defaultStorage()): SaveData {
  try {
    return parseSave(storage?.getItem(SAVE_KEY) ?? null);
  } catch {
    return defaultSave();
  }
}

export function writeSave(data: SaveData, storage: StorageLike | null = defaultStorage()): SaveData {
  let clean: SaveData;
  try {
    clean = parseSave(JSON.stringify(data));
  } catch {
    clean = defaultSave();
  }
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(clean));
  } catch {
    /* stockage indisponible : le record et le son restent en memoire de session */
  }
  return clean;
}
