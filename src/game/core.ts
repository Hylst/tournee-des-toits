// ============================================================================
//  CORE : constantes, types partagés, RNG déterministe, Object Pool
// ============================================================================

export const FIXED_DELTA = 1 / 60;
export const GRAVITY = 30;
export const CHUNK_PITCH = 120; // distance entre deux "avenues" (axes de gouffre)
export const GROUND_Y = -56; // niveau de la rue
export const CHUNKS_AHEAD = 6;
export const CHUNKS_BEHIND = 2;

export const GIFT_FLIGHT_TIME = 0.55; // temps de vol garanti du cadeau verrouillé
export const SNOW_FLIGHT_TIME = 0.32;
export const GIFT_GRAVITY = 70;
export const SNOW_GRAVITY = 26;
export const LOCK_RANGE = 45;

export type GameStateName = 'TITLE_ORBIT' | 'COUNTDOWN' | 'PLAYING' | 'HITSTOP' | 'PAUSED' | 'RESUMING' | 'TIME_OVER';
export type ChimneyType = 'classic' | 'vip' | 'burning' | 'giant';
export type ObstacleKind = 'snowman' | 'boxes' | 'antenna' | 'ac' | 'skylight' | 'chimney';
export type ChunkKind = 'start' | 'wide' | 'slope' | 'ramp' | 'crossing';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (t: number) => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};
export const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const wrapPi = (a: number) => {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
};

// ---------------------------------------------------------------- RNG
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0;
  }
  reseed(seed: number) {
    this.s = seed >>> 0;
  }
  next(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number) {
    return Math.floor(this.range(a, b + 1));
  }
  chance(p: number) {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length) % arr.length];
  }
}

// ---------------------------------------------------------------- Pool
export class Pool<T> {
  private free: T[] = [];
  readonly all: T[] = [];
  constructor(private factory: () => T, prewarm = 0) {
    for (let i = 0; i < prewarm; i++) {
      const o = this.factory();
      this.all.push(o);
      this.free.push(o);
    }
  }
  acquire(): T {
    const o = this.free.pop();
    if (o !== undefined) return o;
    const n = this.factory();
    this.all.push(n);
    return n;
  }
  release(o: T) {
    this.free.push(o);
  }
}

// ---------------------------------------------------------------- Données monde
export interface RampData {
  minX: number;
  maxX: number;
  length: number;
  height: number;
}

export interface Slab {
  minX: number;
  maxX: number;
  minZ: number; // bord avant (plus négatif)
  maxZ: number; // bord arrière
  y: number; // hauteur de surface à x = cx
  cx: number;
  slope: number; // dy/dx
  walls: boolean;
  icy: boolean;
  ramp: RampData | null;
  view: unknown;
}

/** Profil d'inclinaison le long du toit : 0 aux extrémités (raccord sans marche), 1 au milieu. */
export function slabTiltProfile(s: Slab, z: number): number {
  if (s.slope === 0) return 0;
  const u = clamp((s.maxZ - z) / Math.max(1, s.maxZ - s.minZ), 0, 1);
  return smoothstep(u / 0.22) * smoothstep((1 - u) / 0.22);
}
export function slabTopY(s: Slab, x: number, z: number): number {
  return s.y + s.slope * slabTiltProfile(s, z) * (x - s.cx);
}
export function slabSlopeAt(s: Slab, z: number): number {
  return s.slope * slabTiltProfile(s, z);
}

export interface Obstacle {
  kind: ObstacleKind;
  destructible: boolean;
  solid: boolean;
  x: number;
  y: number;
  z: number;
  hw: number;
  hd: number;
  h: number;
  alive: boolean;
  seed: number;
  view: unknown;
}

export interface ChimneyData {
  id: number;
  type: ChimneyType;
  x: number;
  y: number; // surface du toit
  z: number;
  hw: number;
  hd: number;
  h: number;
  burning: boolean;
  done: boolean;
  delivered: number;
  capacity: number;
  doubleTimer: number;
  slotCount: number;
  slots: Vec3[];
  smokeTimer: number;
  phase: number;
  extinguishedAt: number;
  express: boolean;
  expressTimer: number;
  obstacle: Obstacle | null;
  view: unknown;
}

export interface Garland {
  kind: 'low' | 'high' | 'rail';
  pts: Vec3[];
  cum: number[];
  total: number;
  capture: number;
  poleA: Vec3; // base du poteau A
  poleB: Vec3;
  view: unknown;
}

export type StarKind = 'star' | 'gold';
export type District = 'marche' | 'vieille' | 'quais';
export type GameMode = 'tournee' | 'tempete' | 'defi';

export interface StarData {
  kind: StarKind;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  phase: number;
  view: unknown;
}

export interface MailboxData {
  id: number;
  x: number;
  y: number;
  z: number;
  done: boolean;
  phase: number;
  view: unknown;
}

export interface Chunk {
  index: number;
  kind: ChunkKind;
  district: District;
  backZ: number;
  frontZ: number;
  latticeZ: number;
  gapAfter: number;
  slabs: Slab[];
  obstacles: Obstacle[];
  chimneys: ChimneyData[];
  garlands: Garland[];
  stars: StarData[];
  mailboxes: MailboxData[];
  sideViews: unknown[];
  decorView: unknown;
  streetSlot: number;
}

export interface Support {
  y: number;
  slope: number;
  icy: boolean;
  onRamp: boolean;
  rampSlope: number;
  px: number;
  pz: number;
  outside: number;
  walls: boolean;
  slab: Slab | null;
}
export const makeSupport = (): Support => ({
  y: 0,
  slope: 0,
  icy: false,
  onRamp: false,
  rampSlope: 0,
  px: 0,
  pz: 0,
  outside: 0,
  walls: false,
  slab: null,
});

export interface WallPush {
  x: number;
  z: number;
  nx: number;
  nz: number;
}

export interface WorldQuery {
  supportAt(x: number, y: number, z: number, margin: number, out: Support): boolean;
  obstaclesNear(x: number, z: number, r: number, out: Obstacle[]): void;
  garlandsNear(x: number, z: number, out: Garland[]): void;
  buildingPush(x: number, y: number, z: number, r: number, out: WallPush): boolean;
  fallY(z: number): number;
}

export interface SleighInput {
  steer: number; // -1 gauche … +1 droite
  throttle: boolean;
  brake: boolean;
  drift: boolean; // Shift
  jumpPressed: boolean; // front montant
}
