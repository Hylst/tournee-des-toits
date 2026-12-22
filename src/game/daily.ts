export type DailyMedal = "none" | "bronze" | "silver" | "gold";

export const DAILY_THRESHOLDS = { bronze: 3000, silver: 8000, gold: 16000 } as const;
export const DAILY_LOG_MAX = 60;

export interface DailyDay {
  dateKey: string;
  played: boolean;
  score: number;
  medal: DailyMedal;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function formatUTC(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function shiftDateKey(key: string, days: number): string {
  if (!isDateKey(key) || !Number.isFinite(days)) return key;
  const m = DATE_RE.exec(key);
  if (!m) return key;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() + Math.trunc(days));
  return formatUTC(d);
}

export function dailyMedal(score: number): DailyMedal {
  if (typeof score !== "number" || !Number.isFinite(score)) return "none";
  if (score >= DAILY_THRESHOLDS.gold) return "gold";
  if (score >= DAILY_THRESHOLDS.silver) return "silver";
  if (score >= DAILY_THRESHOLDS.bronze) return "bronze";
  return "none";
}

/** Enregistre le meilleur score du jour et ne garde que les 60 derniers jours. */
export function recordDaily(log: Record<string, number>, dateKey: string, score: number): Record<string, number> {
  const next: Record<string, number> = {};
  if (log && typeof log === "object") {
    for (const [k, v] of Object.entries(log)) {
      if (isDateKey(k) && typeof v === "number" && Number.isFinite(v) && v >= 0) next[k] = Math.floor(v);
    }
  }
  if (!isDateKey(dateKey)) return next;
  const safe = typeof score === "number" && Number.isFinite(score) && score > 0 ? Math.floor(score) : 0;
  next[dateKey] = Math.max(next[dateKey] ?? 0, safe);
  const keys = Object.keys(next).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - DAILY_LOG_MAX))) delete next[old];
  return next;
}

export function dailyStreak(log: Record<string, number>, todayKey: string): number {
  if (!isDateKey(todayKey) || !log || typeof log !== "object") return 0;
  let cursor = todayKey;
  if (!(cursor in log)) cursor = shiftDateKey(todayKey, -1);
  let count = 0;
  while (cursor in log && count < 3660) {
    count++;
    cursor = shiftDateKey(cursor, -1);
  }
  return count;
}

export function recentDays(log: Record<string, number>, todayKey: string, count = 7): DailyDay[] {
  const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 7;
  const out: DailyDay[] = [];
  if (!isDateKey(todayKey)) return out;
  for (let i = n - 1; i >= 0; i--) {
    const dateKey = shiftDateKey(todayKey, -i);
    const played = !!log && typeof log === "object" && dateKey in log;
    const raw = played ? log[dateKey] : 0;
    const score = typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
    out.push({ dateKey, played, score, medal: played ? dailyMedal(score) : "none" });
  }
  return out;
}
