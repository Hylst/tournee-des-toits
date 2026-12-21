export const SAVE_KEY = "tournee-des-toits-v1";

export interface SaveData {
  version: 1;
  best: number;
  muted: boolean;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const DEFAULT_SAVE: SaveData = { version: 1, best: 0, muted: false };

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function parseSave(raw: string | null): SaveData {
  if (!raw) return { ...DEFAULT_SAVE };
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData> | null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ...DEFAULT_SAVE };
    const best = typeof parsed.best === "number" && Number.isFinite(parsed.best) && parsed.best > 0
      ? Math.floor(parsed.best)
      : 0;
    return { version: 1, best, muted: parsed.muted === true };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function readSave(storage: StorageLike | null = defaultStorage()): SaveData {
  try {
    return parseSave(storage?.getItem(SAVE_KEY) ?? null);
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function writeSave(data: SaveData, storage: StorageLike | null = defaultStorage()): SaveData {
  const clean: SaveData = {
    version: 1,
    best: Number.isFinite(data.best) && data.best > 0 ? Math.floor(data.best) : 0,
    muted: data.muted === true,
  };
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(clean));
  } catch {
    /* stockage indisponible : le record et le son restent en memoire de session */
  }
  return clean;
}
