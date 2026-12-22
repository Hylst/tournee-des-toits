// ============================================================================
//  Gameplay : logique pure des etoiles, voeux, figures, climax et quartiers
// ============================================================================
import type { District } from './core';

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
