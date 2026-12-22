import type { GameMode } from "./core";
import { localDateKey } from "./gameplay";
import { recordDaily } from "./daily";
import type { SaveData } from "./save";

export interface RunSummary {
  mode: GameMode;
  score: number;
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
  duration: number;
  dateKey?: string;
}

export interface TrophyDef {
  id: string;
  name: string;
  description: string;
}

export const TROPHIES: TrophyDef[] = [
  { id: "first-delivery", name: "Première hotte", description: "Livrer une première cheminée." },
  { id: "deliver-20", name: "Tournée généreuse", description: "Livrer 20 cheminées en une tournée." },
  { id: "combo-12", name: "Combo parfait", description: "Atteindre le combo x12." },
  { id: "fever-30", name: "Féerie durable", description: "Passer 30 secondes en Mode Féerie." },
  { id: "letters-3", name: "Facteur du pôle", description: "Livrer 3 boîtes aux lettres en une tournée." },
  { id: "wishes-3", name: "Trois vœux", description: "Exaucer 3 vœux en une tournée." },
  { id: "tricks-5", name: "As de la figure", description: "Réussir 5 figures en une tournée." },
  { id: "score-10000", name: "Livreur de toit", description: "Marquer 10 000 points en une tournée." },
  { id: "score-30000", name: "As du drift polaire", description: "Marquer 30 000 points en une tournée." },
  { id: "tempete-60", name: "Tempête tenue", description: "Survivre 60 secondes en Tempête." },
  { id: "tempete-120", name: "Vent debout", description: "Survivre 120 secondes en Tempête." },
  { id: "defi-joue", name: "Défi relevé", description: "Terminer un Défi du jour." },
  { id: "runs-10", name: "Habitué des toits", description: "Terminer 10 tournées." },
  { id: "stars-50", name: "Cueilleur d'étoiles", description: "Collecter 50 étoiles au total." },
];

export function evaluateTrophies(run: RunSummary, save: SaveData): string[] {
  const unlocked: string[] = [];
  const has = (id: string) => save.trophies.includes(id) || unlocked.includes(id);
  const add = (id: string, cond: boolean) => {
    if (cond && !has(id)) unlocked.push(id);
  };
  add("first-delivery", run.delivered >= 1);
  add("deliver-20", run.delivered >= 20);
  add("combo-12", run.bestCombo >= 12);
  add("fever-30", run.feverSeconds >= 30);
  add("letters-3", run.letters >= 3);
  add("wishes-3", run.wishes >= 3);
  add("tricks-5", run.tricks >= 5);
  add("score-10000", run.score >= 10000);
  add("score-30000", run.score >= 30000);
  add("tempete-60", run.mode === "tempete" && run.duration >= 60);
  add("tempete-120", run.mode === "tempete" && run.duration >= 120);
  add("defi-joue", run.mode === "defi");
  add("runs-10", save.stats.runs + 1 >= 10);
  add("stars-50", save.stats.stars + run.stars >= 50);
  return unlocked;
}

export interface RecordResult {
  save: SaveData;
  newBest: boolean;
  unlocked: string[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const count = (v: number) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Met à jour une copie de la sauvegarde avec le bilan d'une tournée. */
export function recordRun(save: SaveData, run: RunSummary): RecordResult {
  const score = count(run.score);
  const dateKey = run.dateKey && DATE_RE.test(run.dateKey) ? run.dateKey : localDateKey(new Date());
  const s: SaveData = {
    ...save,
    daily: { ...save.daily },
    top5: {
      tournee: [...save.top5.tournee],
      tempete: [...save.top5.tempete],
      defi: [...save.top5.defi],
    },
    stats: { ...save.stats },
    trophies: [...save.trophies],
    dailyLog: { ...save.dailyLog },
    ghosts: { ...save.ghosts },
  };
  let newBest = false;
  if (run.mode === "tournee") {
    if (score > s.best) {
      s.best = score;
      newBest = true;
    }
  } else if (run.mode === "tempete") {
    if (score > s.bestTempete) {
      s.bestTempete = score;
      newBest = true;
    }
  } else {
    if (s.daily.date !== dateKey) s.daily = { date: dateKey, score: 0 };
    if (score > s.daily.score) {
      s.daily.score = score;
      newBest = true;
    }
    if (score > s.bestDefi) s.bestDefi = score;
    s.dailyLog = recordDaily(s.dailyLog, dateKey, score);
  }
  if (score > 0) {
    s.top5[run.mode] = [...s.top5[run.mode], score].sort((a, b) => b - a).slice(0, 5);
  }
  s.stats.runs += 1;
  s.stats.delivered += count(run.delivered);
  s.stats.letters += count(run.letters);
  s.stats.stars += count(run.stars);
  s.stats.wishes += count(run.wishes);
  s.stats.tricks += count(run.tricks);
  s.stats.bestCombo = Math.max(s.stats.bestCombo, Math.max(1, count(run.bestCombo)));
  s.stats.distanceKm = Math.round((s.stats.distanceKm + (Number.isFinite(run.distanceKm) && run.distanceKm > 0 ? run.distanceKm : 0)) * 100) / 100;
  s.stats.grinds += count(run.grinds);
  s.stats.rolls += count(run.rolls);
  s.stats.feverSeconds += Number.isFinite(run.feverSeconds) && run.feverSeconds > 0 ? run.feverSeconds : 0;
  const unlocked = evaluateTrophies(run, save);
  s.trophies.push(...unlocked);
  return { save: s, newBest, unlocked };
}
