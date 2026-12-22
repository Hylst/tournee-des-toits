import { Rng } from "./core";

export type ContractKind = "deliver" | "letters" | "tricks" | "grind" | "stars" | "wishes" | "combo" | "vip" | "rolls";

export interface ContractDef {
  kind: ContractKind;
  target: number;
  label: string;
  points: number;
}

export interface ContractProgress {
  def: ContractDef;
  progress: number;
  done: boolean;
}

export interface ContractSnapshot {
  label: string;
  progress: number;
  target: number;
  done: boolean;
  points: number;
}

export const CONTRACT_COUNT = 3;

const CONTRACT_POOL: readonly ContractDef[] = [
  { kind: "deliver", target: 14, label: "Livrer 14 cheminées", points: 400 },
  { kind: "letters", target: 2, label: "Livrer 2 boîtes aux lettres", points: 400 },
  { kind: "tricks", target: 3, label: "Réussir 3 figures", points: 400 },
  { kind: "grind", target: 2, label: "Grinder 2 guirlandes", points: 350 },
  { kind: "stars", target: 14, label: "Collecter 14 étoiles", points: 350 },
  { kind: "wishes", target: 1, label: "Exaucer 1 vœu", points: 400 },
  { kind: "combo", target: 8, label: "Atteindre le combo x8", points: 450 },
  { kind: "vip", target: 3, label: "Livrer 3 cheminées dorées", points: 450 },
  { kind: "rolls", target: 2, label: "Réussir 2 tonneaux", points: 400 },
];

/** Tire trois contrats distincts et deterministes depuis la graine de la tournee. */
export function makeContracts(seed: number): ContractDef[] {
  const rng = new Rng((Number.isFinite(seed) ? seed : 0) >>> 0);
  const pool = CONTRACT_POOL.map((c) => ({ ...c }));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, CONTRACT_COUNT);
}

export class ContractTracker {
  readonly items: ContractProgress[];

  constructor(defs: ContractDef[]) {
    this.items = defs.map((def) => ({ def: { ...def }, progress: 0, done: false }));
  }

  advance(kind: ContractKind, amount = 1): ContractDef[] {
    const n = Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0;
    const completed: ContractDef[] = [];
    if (n <= 0) return completed;
    for (const item of this.items) {
      if (item.def.kind !== kind || item.done) continue;
      item.progress = Math.min(item.def.target, item.progress + n);
      if (item.progress >= item.def.target) {
        item.done = true;
        completed.push({ ...item.def });
      }
    }
    return completed;
  }

  reach(kind: ContractKind, value: number): ContractDef[] {
    const v = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
    const completed: ContractDef[] = [];
    for (const item of this.items) {
      if (item.def.kind !== kind || item.done) continue;
      if (v > item.progress) item.progress = Math.min(item.def.target, v);
      if (item.progress >= item.def.target) {
        item.done = true;
        completed.push({ ...item.def });
      }
    }
    return completed;
  }

  get doneCount(): number {
    return this.items.filter((i) => i.done).length;
  }

  get totalPoints(): number {
    return this.items.reduce((sum, i) => sum + (i.done ? i.def.points : 0), 0);
  }

  snapshot(): ContractSnapshot[] {
    return this.items.map((i) => ({ label: i.def.label, progress: i.progress, target: i.def.target, done: i.done, points: i.def.points }));
  }
}
