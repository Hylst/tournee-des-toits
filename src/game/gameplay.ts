// ============================================================================
//  Gameplay : logique pure des etoiles, voeux, figures, climax et quartiers
// ============================================================================
import type { District, GameMode } from './core';

export const STORM_GRAPPINS = 3;

export interface ModeInfo {
  name: string;
  short: string;
  description: string;
}

export const MODE_INFO: Record<GameMode, ModeInfo> = {
  tournee: { name: 'Tournée 60 s', short: 'TOURNÉE 60 s', description: '60 secondes, étoiles, vœux et Dernière Tournée.' },
  tempete: { name: 'Tempête sans fin', short: 'TEMPÊTE', description: 'Survivez sans fin avec trois grappins en réserve.' },
  defi: { name: 'Défi du jour', short: 'DÉFI DU JOUR', description: 'La même ville pour tous aujourd’hui, 60 secondes.' },
};

/** Clé de date locale YYYY-MM-DD, utilisée par le Défi du jour. */
export function localDateKey(d: Date = new Date()): string {
  if (!(d instanceof Date) || !Number.isFinite(d.getTime())) return '1970-01-01';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Hash FNV-1a 32 bits d'une clé de date : graine déterministe du Défi du jour. */
export function seedForDateKey(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dailySeed(d: Date = new Date()): number {
  return seedForDateKey(localDateKey(d));
}

export const DISTRICT_LENGTH = 4;
const DISTRICTS: readonly District[] = ['marche', 'vieille', 'quais'];

/** Alterne les quartiers tous les quatre troncons, de facon deterministe. */
export function districtForChunk(k: number): District {
  const idx = Number.isFinite(k) ? Math.floor(Math.max(0, k) / DISTRICT_LENGTH) : 0;
  return DISTRICTS[idx % DISTRICTS.length];
}

export const WISH_NEEDED = 10;
export const TRICK_CHAIN_WINDOW = 3.5;
export const CLIMAX_TIME = 10;

export type WishEffect = "frost" | "time" | "gifts";

export interface WishContext {
  timeLeft: number;
  burningNear: number;
  giftTargetsNear: number;
}

/** Choisit le voeu le plus utile selon la situation, sans choix au joueur. */
export function pickWishEffect(ctx: WishContext): WishEffect {
  if (ctx.burningNear > 0) return "frost";
  if (ctx.timeLeft <= 20) return "time";
  if (ctx.giftTargetsNear > 0) return "gifts";
  return "time";
}

export class WishMeter {
  stars = 0;
  wishes = 0;

  get frac(): number {
    return this.stars / WISH_NEEDED;
  }

  /** Ajoute des etoiles (1 pour une normale, 3 pour une doree). Renvoie true si un voeu est exauce. */
  add(count = 1): boolean {
    const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
    this.stars += n;
    if (this.stars < WISH_NEEDED) return false;
    this.stars -= WISH_NEEDED;
    this.wishes += 1;
    return true;
  }

  reset() {
    this.stars = 0;
    this.wishes = 0;
  }
}

export interface TrickResult {
  chained: boolean;
  chain: number;
}

export class TrickTracker {
  tricks = 0;
  bestChain = 0;
  private lastAt = -99;
  private chain = 0;

  /** Enregistre une figure a l'instant `now` (secondes de jeu). */
  register(now: number): TrickResult {
    const chained = this.tricks > 0 && now - this.lastAt <= TRICK_CHAIN_WINDOW;
    this.chain = chained ? this.chain + 1 : 1;
    this.lastAt = now;
    this.tricks += 1;
    this.bestChain = Math.max(this.bestChain, this.chain);
    return { chained, chain: this.chain };
  }

  reset() {
    this.tricks = 0;
    this.bestChain = 0;
    this.lastAt = -99;
    this.chain = 0;
  }
}

/** Le climax ne se declenche qu'une fois, sur les modes a chrono decroissant. */
export function shouldStartClimax(timeLeft: number, already: boolean, modeAllows: boolean): boolean {
  return modeAllows && !already && timeLeft > 0 && timeLeft <= CLIMAX_TIME;
}

export const EXPRESS_FIRST = 6;
export const EXPRESS_PERIOD = 16;
export const EXPRESS_DURATION = 12;

/** Le colis express apparait a echeance s'il n'y en a pas deja un actif. */
export function shouldSpawnExpress(playTime: number, nextAt: number, hasActive: boolean): boolean {
  return !hasActive && Number.isFinite(playTime) && Number.isFinite(nextAt) && playTime >= nextAt;
}

/** Position stéréo (-0.8 gauche à +0.8 droite) d'une cible relative au cap du traîneau. */
export function spatialPan(dx: number, dz: number, heading: number): number {
  if (!Number.isFinite(dx) || !Number.isFinite(dz) || !Number.isFinite(heading)) return 0;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.01) return 0;
  const right = dx * Math.cos(heading) - dz * Math.sin(heading);
  return Math.max(-0.8, Math.min(0.8, right / Math.max(4, dist)));
}
