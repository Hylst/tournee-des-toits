// ============================================================================
//  VerticalCityGenerator : ville verticale infinie par tronçons, Object Pooling strict
//  Les tronçons (chunks) sont espacés de CHUNK_PITCH ; chaque gouffre (avenue) est
//  centré sur la ligne de grille  z = -(k+1)·PITCH.
// ============================================================================
import * as THREE from 'three';
import {
  CHUNKS_AHEAD,
  CHUNKS_BEHIND,
  CHUNK_PITCH,
  GROUND_Y,
  Pool,
  Rng,
  clamp,
  lerp,
  slabSlopeAt,
  slabTopY,
  v3,
  type Chunk,
  type ChunkKind,
  type ChimneyData,
  type ChimneyType,
  type District,
  type Garland,
  type MailboxData,
  type Obstacle,
  type ObstacleKind,
  type RampData,
  type Slab,
  type StarData,
  type Support,
  type Vec3,
  type WallPush,
  type WorldQuery,
} from './core';
import { CityAssets, ChimneyView, DistrictDecor, GARLAND_POINTS, GarlandView, MailboxView, SideBuilding, SlabView, StarView, StreetLife, makeObstacleView } from './CityViews';
import { districtForChunk } from './gameplay';

const STREET_SLOTS = 12;
const OBSTACLE_KINDS: ObstacleKind[] = ['snowman', 'boxes', 'antenna', 'ac', 'skylight'];

interface LastInfo {
  y: number;
  cx: number;
  gap: number;
  frontZ: number;
  poleXs: number[];
  rampCx: number | null;
  kind: ChunkKind;
}

export class VerticalCityGenerator implements WorldQuery {
  readonly group = new THREE.Group();
  readonly assets = new CityAssets();
  readonly chunkMap = new Map<number, Chunk>();
  /** liste à plat des cheminées actives (reconstruite quand les chunks changent) */
  readonly chimneys: ChimneyData[] = [];
  readonly stars: StarData[] = [];
  readonly mailboxes: MailboxData[] = [];
  difficulty = 0;
  fever = 0;
  climax = 0;

  private street = new StreetLife(STREET_SLOTS);
  private freeSlots: number[] = [];
  private rng = new Rng(1);
  private seed = 1;
  private nextIndex = 0;
  private chimneyCounter = 0;
  private mailboxCounter = 0;
  private chunksSinceMailbox = 0;
  private occ: number[] = [];
  private last: LastInfo = { y: 0, cx: 0, gap: 0, frontZ: 0, poleXs: [0], rampCx: null, kind: 'start' };
  private dirty = true;

  // --- pools de données
  private chunkPool = new Pool<Chunk>(
    () => ({ index: 0, kind: 'wide', district: 'marche', backZ: 0, frontZ: 0, latticeZ: 0, gapAfter: 0, slabs: [], obstacles: [], chimneys: [], garlands: [], stars: [], mailboxes: [], sideViews: [], decorView: null, streetSlot: -1 }),
    12,
  );
  private slabPool = new Pool<Slab>(
    () => ({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, y: 0, cx: 0, slope: 0, walls: false, icy: false, ramp: null, view: null }),
    20,
  );
  private obsPool = new Pool<Obstacle>(
    () => ({ kind: 'ac', destructible: false, solid: true, x: 0, y: 0, z: 0, hw: 1, hd: 1, h: 1, alive: true, seed: 0, view: null }),
    90,
  );
  private chimPool = new Pool<ChimneyData>(
    () => ({
      id: 0,
      type: 'classic',
      x: 0,
      y: 0,
      z: 0,
      hw: 1,
      hd: 1,
      h: 3,
      burning: false,
      done: false,
      delivered: 0,
      capacity: 1,
      doubleTimer: 0,
      slotCount: 1,
      slots: [v3(), v3()],
      smokeTimer: 0,
      phase: 0,
      extinguishedAt: -10,
      express: false,
      expressTimer: 0,
      obstacle: null,
      view: null,
    }),
    40,
  );
  private garPool = new Pool<Garland>(
    () => ({
      kind: 'low',
      pts: Array.from({ length: GARLAND_POINTS }, () => v3()),
      cum: new Array<number>(GARLAND_POINTS).fill(0),
      total: 0,
      capture: 2,
      poleA: v3(),
      poleB: v3(),
      view: null,
    }),
    10,
  );

  private starPool = new Pool<StarData>(
    () => ({ kind: 'star', x: 0, y: 0, z: 0, collected: false, phase: 0, view: null }),
    30,
  );
  private mailPool = new Pool<MailboxData>(
    () => ({ id: 0, x: 0, y: 0, z: 0, done: false, phase: 0, view: null }),
    8,
  );

  // --- pools de vues
  private slabViews = new Pool<SlabView>(() => {
    const v = new SlabView(this.assets);
    v.group.visible = false;
    this.group.add(v.group);
    return v;
  }, 14);
  private chimViews = new Pool<ChimneyView>(() => {
    const v = new ChimneyView(this.assets);
    v.group.visible = false;
    this.group.add(v.group);
    return v;
  }, 24);
  private garViews = new Pool<GarlandView>(() => {
    const v = new GarlandView(this.assets);
    v.group.visible = false;
    this.group.add(v.group);
    return v;
  }, 8);
  private sidePool = new Pool<SideBuilding>(() => {
    const v = new SideBuilding(this.assets);
    v.mesh.visible = false;
    this.group.add(v.mesh);
    return v;
  }, 80);
  private starViews = new Pool<StarView>(() => {
    const v = new StarView(this.assets);
    v.group.visible = false;
    this.group.add(v.group);
    return v;
  }, 24);
  private mailViews = new Pool<MailboxView>(() => {
    const v = new MailboxView(this.assets);
    v.group.visible = false;
    this.group.add(v.group);
    return v;
  }, 6);
  private decorViews = new Pool<DistrictDecor>(() => {
    const v = new DistrictDecor(this.assets);
    v.group.visible = false;
    this.group.add(v.group);
    return v;
  }, 8);
  private obsViews: Record<string, Pool<THREE.Group>> = {};

  constructor() {
    for (const k of OBSTACLE_KINDS) {
      this.obsViews[k] = new Pool<THREE.Group>(() => {
        const g = makeObstacleView(k, this.assets);
        this.group.add(g);
        return g;
      }, k === 'antenna' ? 6 : 10);
    }
    for (let i = 0; i < STREET_SLOTS; i++) this.freeSlots.push(i);
    this.group.add(this.street.group);
  }

  // ------------------------------------------------------------------ cycle de vie
  reset(seed: number) {
    for (const c of Array.from(this.chunkMap.values())) this.recycle(c);
    this.chunkMap.clear();
    this.seed = seed >>> 0;
    this.nextIndex = 0;
    this.chimneyCounter = 0;
    this.mailboxCounter = 0;
    this.chunksSinceMailbox = 0;
    this.climax = 0;
    this.last = { y: 0, cx: 0, gap: 0, frontZ: 0, poleXs: [0], rampCx: null, kind: 'start' };
    this.dirty = true;
    this.update(0);
  }

  update(sleighZ: number) {
    const cur = Math.max(0, Math.floor(-sleighZ / CHUNK_PITCH));
    while (this.nextIndex <= cur + CHUNKS_AHEAD) {
      this.generateChunk(this.nextIndex);
      this.nextIndex++;
      this.dirty = true;
    }
    for (const [idx, c] of this.chunkMap) {
      if (idx < cur - CHUNKS_BEHIND) {
        this.recycle(c);
        this.dirty = true;
      }
    }
    if (this.dirty) {
      this.chimneys.length = 0;
      this.stars.length = 0;
      this.mailboxes.length = 0;
      for (const c of this.chunkMap.values()) {
        for (const ch of c.chimneys) this.chimneys.push(ch);
        for (const st of c.stars) this.stars.push(st);
        for (const mb of c.mailboxes) this.mailboxes.push(mb);
      }
      this.dirty = false;
    }
  }

  animate(time: number, viewH: number, fovDeg: number) {
    this.assets.update(time, this.fever, viewH, fovDeg);
    this.street.update(time);
    for (const c of this.chunkMap.values()) {
      if (c.decorView) (c.decorView as DistrictDecor).animate(time);
    }
    for (let i = 0; i < this.chimneys.length; i++) {
      const c = this.chimneys[i];
      (c.view as ChimneyView).animate(c, time);
    }
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      if (!st.collected) (st.view as StarView).animate(time, st.phase);
    }
    for (let i = 0; i < this.mailboxes.length; i++) {
      const mb = this.mailboxes[i];
      (mb.view as MailboxView).animate(mb, time);
    }
  }

  /** Retire une etoile collectee du rendu. */
  collectStar(st: StarData) {
    st.collected = true;
    const v = st.view as StarView;
    v.group.visible = false;
  }

  destroyObstacle(o: Obstacle) {
    o.alive = false;
    if (o.view) (o.view as THREE.Group).visible = false;
  }

  private recycle(c: Chunk) {
    for (const s of c.slabs) {
      const v = s.view as SlabView;
      v.group.visible = false;
      this.slabViews.release(v);
      s.view = null;
      this.slabPool.release(s);
    }
    for (const o of c.obstacles) {
      if (o.view) {
        const g = o.view as THREE.Group;
        g.visible = false;
        this.obsViews[o.kind].release(g);
        o.view = null;
      }
      o.alive = false;
      this.obsPool.release(o);
    }
    for (const ch of c.chimneys) {
      const v = ch.view as ChimneyView;
      v.group.visible = false;
      this.chimViews.release(v);
      ch.view = null;
      ch.obstacle = null;
      this.chimPool.release(ch);
    }
    for (const g of c.garlands) {
      const v = g.view as GarlandView;
      v.group.visible = false;
      this.garViews.release(v);
      g.view = null;
      this.garPool.release(g);
    }
    for (const st of c.stars) {
      const v = st.view as StarView;
      v.group.visible = false;
      this.starViews.release(v);
      st.view = null;
      this.starPool.release(st);
    }
    for (const mb of c.mailboxes) {
      const v = mb.view as MailboxView;
      v.group.visible = false;
      this.mailViews.release(v);
      mb.view = null;
      this.mailPool.release(mb);
    }
    for (const sv of c.sideViews) {
      const b = sv as SideBuilding;
      b.mesh.visible = false;
      this.sidePool.release(b);
    }
    if (c.decorView) {
      const d = c.decorView as DistrictDecor;
      d.group.visible = false;
      this.decorViews.release(d);
      c.decorView = null;
    }
    if (c.streetSlot >= 0) {
      this.street.release(c.streetSlot);
      this.freeSlots.push(c.streetSlot);
      c.streetSlot = -1;
    }
    c.slabs.length = 0;
    c.obstacles.length = 0;
    c.chimneys.length = 0;
    c.garlands.length = 0;
    c.stars.length = 0;
    c.mailboxes.length = 0;
    c.sideViews.length = 0;
    c.decorView = null;
    this.chunkMap.delete(c.index);
    this.chunkPool.release(c);
  }

  // ------------------------------------------------------------------ génération
  private pickKind(rng: Rng, d: number, k: number): ChunkKind {
    const r = rng.next();
    let kind: ChunkKind;
    const wSlope = 0.2 + 0.1 * d;
    if (r < 0.3) kind = 'wide';
    else if (r < 0.3 + wSlope) kind = 'slope';
    else if (r < 0.3 + wSlope + 0.24) kind = 'ramp';
    else kind = k >= 3 ? 'crossing' : 'ramp';
    if (kind === this.last.kind && kind !== 'wide') kind = 'wide';
    return kind;
  }

  private makeSlab(c: Chunk, minX: number, maxX: number, minZ: number, maxZ: number, y: number, cx: number, slope: number, walls: boolean, icy: boolean, ramp: RampData | null): Slab {
    const s = this.slabPool.acquire();
    s.minX = minX;
    s.maxX = maxX;
    s.minZ = minZ;
    s.maxZ = maxZ;
    s.y = y;
    s.cx = cx;
    s.slope = slope;
    s.walls = walls;
    s.icy = icy;
    s.ramp = ramp;
    const v = this.slabViews.acquire();
    v.configure(s, c.district);
    v.group.visible = true;
    s.view = v;
    c.slabs.push(s);
    // zone d'atterrissage du grappin d'urgence : toujours dégagée
    if (c.slabs.length === 1) this.occ.push((minX + maxX) / 2, maxZ - 16, 6);
    return s;
  }

  private generateChunk(k: number) {
    const rng = this.rng;
    rng.reseed(this.seed + k * 7919 + 101);
    const d = clamp(this.difficulty, 0, 1);
    const P = CHUNK_PITCH;
    const c = this.chunkPool.acquire();
    c.slabs.length = 0;
    c.obstacles.length = 0;
    c.chimneys.length = 0;
    c.garlands.length = 0;
    c.stars.length = 0;
    c.mailboxes.length = 0;
    c.sideViews.length = 0;
    c.index = k;
    const district = districtForChunk(k);
    c.district = district;
    const kind: ChunkKind = k === 0 ? 'start' : k === 1 ? 'wide' : this.pickKind(rng, d, k);
    c.kind = kind;

    let gap: number;
    if (kind === 'start') gap = 24;
    else if (kind === 'ramp') gap = rng.range(30, 37);
    else if (kind === 'crossing') gap = rng.range(22, 27);
    else gap = rng.range(19, 23 + 4 * d);
    const prevGap = k === 0 ? 0 : this.last.gap;
    c.backZ = -k * P - prevGap / 2;
    c.frontZ = -(k + 1) * P + gap / 2;
    c.latticeZ = -(k + 1) * P;
    c.gapAfter = gap;

    let y = 0;
    if (k > 0) {
      const lo = this.last.y < -4 ? -1 : -4.5;
      const hi = this.last.y > 4 ? 0.5 : this.last.rampCx !== null ? 3 : 1.8;
      y = clamp(this.last.y + rng.range(lo, hi), -10, 9);
    }
    const cx = k === 0 ? 0 : clamp(this.last.cx + rng.range(-7, 7), -12, 12);
    const pendingVipX = this.last.rampCx;
    const prev = this.last;
    this.occ.length = 0;

    let poleXs: number[] = [cx];
    let rampCx: number | null = null;
    let railX: number | null = null;
    let slabRange: [number, number] = [cx - 12, cx + 12];

    if (kind === 'start') {
      const s = this.makeSlab(c, -17, 17, c.frontZ, 24, 0, 0, 0, true, false, null);
      slabRange = [-17, 17];
      this.addChimney(c, s, 'classic', -6, -52);
      this.addChimney(c, s, 'classic', 7, -80);
      this.scatter(c, s, 4, d, c.backZ - 46, c.frontZ + 14, 0.2);
      poleXs = [-8, 8];
    } else if (kind === 'wide') {
      const w = rng.range(26, 34);
      const s = this.makeSlab(c, cx - w / 2, cx + w / 2, c.frontZ, c.backZ, y, cx, 0, true, false, null);
      slabRange = [s.minX, s.maxX];
      const n = rng.int(2, 3) + (d > 0.5 ? 1 : 0);
      this.spreadChimneys(c, s, n, d, true, true, c.backZ - 14, c.frontZ + 16);
      this.scatter(c, s, rng.int(5, 7) + Math.round(d * 3), d, c.backZ - 10, c.frontZ + 14, 0.4);
      poleXs = [cx - w / 4, cx + w / 4];
    } else if (kind === 'slope') {
      const w = rng.range(20, 24);
      const dir = rng.chance(0.5) ? 1 : -1;
      const slope = dir * Math.tan((rng.range(15, 20) * Math.PI) / 180);
      const s = this.makeSlab(c, cx - w / 2, cx + w / 2, c.frontZ, c.backZ, y, cx, slope, false, false, null);
      slabRange = [s.minX, s.maxX];
      this.spreadChimneys(c, s, 2, d, false, false, c.backZ - 24, c.frontZ + 24);
      this.scatter(c, s, rng.int(3, 4), d, c.backZ - 24, c.frontZ + 24, 0.2);
      poleXs = [cx];
    } else if (kind === 'ramp') {
      const w = rng.range(22, 26);
      const rw = 9;
      const rcx = cx + rng.range(-3, 3);
      const ramp: RampData = { minX: rcx - rw / 2, maxX: rcx + rw / 2, length: 9, height: 4.2 };
      const s = this.makeSlab(c, cx - w / 2, cx + w / 2, c.frontZ, c.backZ, y, cx, 0, true, false, ramp);
      slabRange = [s.minX, s.maxX];
      this.occ.push(rcx, c.frontZ + 12, 7);
      this.spreadChimneys(c, s, 2, d, false, false, c.backZ - 14, c.frontZ + 26);
      this.scatter(c, s, rng.int(2, 3), d, c.backZ - 12, c.frontZ + 26, 0.3);
      rampCx = rcx;
      poleXs = [cx - w / 3];
    } else {
      // carrefour à double voie : large et sûre à gauche, étroite et glacée à droite
      const L = this.makeSlab(c, cx - 14, cx - 2, c.frontZ, c.backZ, y, cx - 8, 0, true, false, null);
      const R = this.makeSlab(c, cx + 4, cx + 12.5, c.frontZ, c.backZ, y, cx + 8.25, 0, false, true, null);
      slabRange = [L.minX, R.maxX];
      this.addChimney(c, L, 'classic', cx - 8, c.backZ - 30);
      this.addChimney(c, L, rng.chance(0.5) ? 'burning' : 'classic', cx - 8 + rng.range(-2, 2), c.backZ - 62);
      this.scatter(c, L, 3, d, c.backZ - 12, c.frontZ + 14, 0.3);
      const nVip = rng.int(2, 3);
      for (let i = 0; i < nVip; i++) {
        const z = lerp(c.backZ - 22, c.frontZ + 24, (i + 0.5) / nVip);
        this.addChimney(c, R, i === 1 && nVip === 3 ? 'burning' : 'vip', cx + 8.25 + rng.range(-1.5, 1.5), z);
      }
      this.scatter(c, R, rng.int(1, 2), d, c.backZ - 12, c.frontZ + 14, 1);
      railX = cx + 8.25;
      poleXs = [cx - 8, cx + 8.25];
    }

    // VIP de récompense après une rampe
    if (pendingVipX !== null && kind !== 'crossing' && kind !== 'start' && c.slabs.length > 0) {
      const s = c.slabs[0];
      this.addChimney(c, s, 'vip', clamp(pendingVipX + rng.range(-2, 2), s.minX + 3.2, s.maxX - 3.2), c.backZ - 30);
    }

    // guirlandes : au-dessus du gouffre précédent
    if (k >= 1) {
      if (prev.rampCx !== null && rng.chance(0.85)) {
        const side = rng.chance(0.5) ? 1 : -1;
        const ax = prev.rampCx + side * 5.8;
        const bx = clamp(prev.rampCx + rng.range(-1.5, 1.5), slabRange[0] + 2, slabRange[1] - 2);
        this.addGarland(c, 'high', v3(ax, prev.y + 9.5, prev.frontZ + 6), v3(bx, y + 9.5, c.backZ - 6), 1.8, prev.y, y);
      } else if (prev.kind !== 'start' && rng.chance(0.4 + 0.1 * d)) {
        const ax = rng.pick(prev.poleXs);
        const bx = clamp(ax + rng.range(-3, 3), slabRange[0] + 2, slabRange[1] - 2);
        this.addGarland(c, 'low', v3(ax, prev.y + 3.6, prev.frontZ + 8), v3(bx, y + 3.6, c.backZ - 8), 2.2, prev.y, y);
      }
    }
    if (railX !== null) {
      this.addGarland(c, 'rail', v3(railX, y + 3.0, c.backZ - 10), v3(railX, y + 3.0, c.frontZ + 12), 0.5, y, y);
    }

    this.addStarsAndMailboxes(c, rng, k, kind, rampCx);

    this.addSideBuildings(c, rng, k, district);

    // decor de quartier (marche, beffroi, patinoire)
    const decor = this.decorViews.acquire();
    decor.configure(district, c.latticeZ, k);
    decor.group.visible = true;
    c.decorView = decor;

    // slot de rue (voitures / lampadaires / sapins)
    const slot = this.freeSlots.pop();
    c.streetSlot = slot === undefined ? -1 : slot;
    if (slot !== undefined) this.street.assign(slot, c.latticeZ, district);

    this.chunkMap.set(k, c);
    this.last = { y, cx, gap, frontZ: c.frontZ, poleXs, rampCx, kind };
  }

  // ------------------------------------------------------------------ peuplement
  private freePoint(s: Slab, zLo: number, zHi: number, margin: number, r: number, out: Vec3): boolean {
    const rng = this.rng;
    for (let t = 0; t < 14; t++) {
      const x = rng.range(s.minX + margin, s.maxX - margin);
      const z = rng.range(Math.min(zLo, zHi), Math.max(zLo, zHi));
      let ok = true;
      for (let i = 0; i < this.occ.length; i += 3) {
        const dx = x - this.occ[i];
        const dz = z - this.occ[i + 1];
        const rr = r + this.occ[i + 2];
        if (dx * dx + dz * dz < rr * rr) {
          ok = false;
          break;
        }
      }
      if (ok) {
        out.x = x;
        out.z = z;
        return true;
      }
    }
    return false;
  }

  private tmpPt = v3();

  private pickChimneyType(d: number, allowGiant: boolean, allowVip: boolean): ChimneyType {
    const r = this.rng.next();
    const cl = clamp(this.climax, 0, 1);
    if (allowGiant && r < 0.12) return 'giant';
    if (allowVip && r < 0.2 + 0.15 * cl) return 'vip';
    if (r < 0.28 + 0.2 * d + 0.25 * cl) return 'burning';
    return 'classic';
  }

  // ------------------------------------------------------------------ etoiles et boites aux lettres
  private addStar(c: Chunk, x: number, y: number, z: number, kind: 'star' | 'gold' = 'star') {
    const st = this.starPool.acquire();
    st.kind = kind;
    st.x = x;
    st.y = y;
    st.z = z;
    st.collected = false;
    st.phase = this.rng.range(0, 6.28);
    const v = this.starViews.acquire();
    v.configure(st);
    v.group.visible = true;
    st.view = v;
    c.stars.push(st);
  }

  private addMailbox(c: Chunk, x: number, y: number, z: number) {
    const mb = this.mailPool.acquire();
    mb.id = ++this.mailboxCounter;
    mb.x = x;
    mb.y = y;
    mb.z = z;
    mb.done = false;
    mb.phase = this.rng.range(0, 6.28);
    const v = this.mailViews.acquire();
    v.configure(mb);
    v.group.visible = true;
    mb.view = v;
    c.mailboxes.push(mb);
    this.occ.push(x, z, 2.0);
  }

  private addStarsAndMailboxes(c: Chunk, rng: Rng, k: number, kind: ChunkKind, rampCx: number | null) {
    const cl = clamp(this.climax, 0, 1);
    let goldUsed = false;
    // etoiles le long des guirlandes du troncon : accessibles en grind
    for (const g of c.garlands) {
      const n = g.pts.length;
      for (const idx of [Math.floor(n * 0.34), Math.floor(n * 0.68)]) {
        const p = g.pts[idx];
        const gold = !goldUsed && rng.chance(0.12 + 0.08 * cl);
        if (gold) goldUsed = true;
        this.addStar(c, p.x, p.y + 0.35, p.z, gold ? 'gold' : 'star');
      }
    }
    if (k >= 1) {
      const s = c.slabs[0];
      // etoiles au-dessus de la rampe
      if (kind === 'ramp' && rampCx !== null && s.ramp) {
        for (const dz of [1.4, 4.4]) {
          const z = s.minZ + dz;
          const t = clamp(dz / s.ramp.length, 0, 1);
          const base = slabTopY(s, rampCx, z) + s.ramp.height * (1 - t);
          const gold = !goldUsed && rng.chance(0.16 + 0.08 * cl);
          if (gold) goldUsed = true;
          this.addStar(c, rampCx, base + 2.0, z, gold ? 'gold' : 'star');
        }
      }
      // etoiles libres sur le toit
      const freeCount = 1 + (cl > 0.5 ? 1 : 0);
      for (let i = 0; i < freeCount; i++) {
        if (!this.freePoint(s, c.backZ - 8, c.frontZ + 10, 2.4, 1.5, this.tmpPt)) continue;
        const gold = !goldUsed && rng.chance(0.14 + 0.08 * cl);
        if (gold) goldUsed = true;
        const y = slabTopY(s, this.tmpPt.x, this.tmpPt.z) + 2.05;
        this.addStar(c, this.tmpPt.x, y, this.tmpPt.z, gold ? 'gold' : 'star');
      }
    }
    // boites aux lettres : au moins une tous les trois troncons apres le depart
    if (k >= 2) {
      const place = this.chunksSinceMailbox >= 2 || rng.chance(0.45);
      if (place) {
        const s = c.slabs[0];
        const r = 2.2;
        if (this.freePoint(s, c.backZ - 12, c.frontZ + 12, r + 1.5, r, this.tmpPt)) {
          const y = slabTopY(s, this.tmpPt.x, this.tmpPt.z);
          this.addMailbox(c, this.tmpPt.x, y, this.tmpPt.z);
          this.chunksSinceMailbox = 0;
        } else this.chunksSinceMailbox++;
      } else this.chunksSinceMailbox++;
    }
  }

  private spreadChimneys(c: Chunk, s: Slab, n: number, d: number, allowGiant: boolean, allowVip: boolean, zLo: number, zHi: number) {
    for (let i = 0; i < n; i++) {
      const zMid = lerp(zLo, zHi, (i + this.rng.range(0.2, 0.8)) / n);
      const type = this.pickChimneyType(d, allowGiant, allowVip);
      const r = type === 'giant' ? 3.9 : 2.55; // rayon = demi-taille + 1,6 m de dégagement (passage garanti)
      const zz = (zHi - zLo) / n / 2;
      if (this.freePoint(s, zMid - zz, zMid + zz, r + 1.2, r, this.tmpPt)) {
        this.addChimney(c, s, type, this.tmpPt.x, this.tmpPt.z);
      }
    }
  }

  private addChimney(c: Chunk, s: Slab, type: ChimneyType, x: number, z: number) {
    const ch = this.chimPool.acquire();
    const giant = type === 'giant';
    ch.id = ++this.chimneyCounter;
    ch.type = type;
    ch.x = x;
    ch.z = z;
    ch.y = slabTopY(s, x, z);
    ch.h = giant ? 3.8 : 3.0;
    ch.hw = giant ? 2.3 : 0.95;
    ch.hd = giant ? 1.3 : 0.95;
    ch.burning = type === 'burning';
    ch.done = false;
    ch.delivered = 0;
    ch.capacity = giant ? 2 : 1;
    ch.doubleTimer = 0;
    ch.slotCount = giant ? 2 : 1;
    ch.phase = this.rng.range(0, 6.28);
    ch.smokeTimer = this.rng.range(0, 0.4);
    ch.extinguishedAt = -10;
    ch.express = false;
    ch.expressTimer = 0;
    const topY = ch.y + ch.h + 0.4;
    if (giant) {
      ch.slots[0].x = x - 1.1;
      ch.slots[0].y = topY;
      ch.slots[0].z = z;
      ch.slots[1].x = x + 1.1;
      ch.slots[1].y = topY;
      ch.slots[1].z = z;
    } else {
      ch.slots[0].x = x;
      ch.slots[0].y = topY;
      ch.slots[0].z = z;
    }
    const v = this.chimViews.acquire();
    v.configure(ch);
    v.group.visible = true;
    ch.view = v;
    // obstacle solide associé
    const o = this.obsPool.acquire();
    o.kind = 'chimney';
    o.destructible = false;
    o.solid = true;
    o.x = x;
    o.y = ch.y;
    o.z = z;
    o.hw = ch.hw;
    o.hd = ch.hd;
    o.h = ch.h + 0.35;
    o.alive = true;
    o.seed = 0;
    o.view = null;
    ch.obstacle = o;
    c.obstacles.push(o);
    c.chimneys.push(ch);
    this.occ.push(x, z, giant ? 3.9 : 2.55);
  }

  private scatter(c: Chunk, s: Slab, n: number, d: number, zLo: number, zHi: number, solidBias: number) {
    const rng = this.rng;
    for (let i = 0; i < n; i++) {
      const destructible = !rng.chance(solidBias + 0.15 * d);
      let kind: ObstacleKind;
      if (destructible) kind = rng.pick(['snowman', 'boxes', 'antenna'] as const);
      else kind = rng.chance(0.55) ? 'ac' : 'skylight';
      const r = kind === 'skylight' ? 3.9 : kind === 'ac' ? 3.3 : kind === 'antenna' ? 1.95 : kind === 'boxes' ? 2.6 : 2.5;
      if (!this.freePoint(s, zLo, zHi, r + 1.2, r, this.tmpPt)) continue;
      const o = this.obsPool.acquire();
      o.kind = kind;
      o.destructible = destructible;
      o.solid = !destructible;
      o.x = this.tmpPt.x;
      o.z = this.tmpPt.z;
      o.y = slabTopY(s, o.x, o.z);
      o.alive = true;
      o.seed = rng.next();
      switch (kind) {
        case 'snowman':
          o.hw = o.hd = 0.9;
          o.h = 3.4;
          break;
        case 'boxes':
          o.hw = o.hd = 1.0;
          o.h = 2.5;
          break;
        case 'antenna':
          o.hw = o.hd = 0.35;
          o.h = 5.5;
          break;
        case 'ac':
          o.hw = 1.7;
          o.hd = 1.3;
          o.h = 1.85;
          break;
        default:
          o.hw = 2.3;
          o.hd = 1.7;
          o.h = 1.2;
          break;
      }
      const g = this.obsViews[kind].acquire();
      g.position.set(o.x, o.y, o.z);
      g.rotation.y = kind === 'ac' || kind === 'skylight' ? 0 : o.seed * 6.28;
      g.visible = true;
      o.view = g;
      c.obstacles.push(o);
      this.occ.push(o.x, o.z, r);
    }
  }

  private addGarland(c: Chunk, kind: 'low' | 'high' | 'rail', a: Vec3, b: Vec3, sag: number, baseAy: number, baseBy: number) {
    const g = this.garPool.acquire();
    g.kind = kind;
    g.capture = kind === 'high' ? 2.4 : 2.0;
    const n = GARLAND_POINTS;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const p = g.pts[i];
      p.x = lerp(a.x, b.x, u);
      p.y = lerp(a.y, b.y, u) - sag * 4 * u * (1 - u);
      p.z = lerp(a.z, b.z, u);
    }
    g.cum[0] = 0;
    for (let i = 1; i < n; i++) {
      g.cum[i] = g.cum[i - 1] + Math.hypot(g.pts[i].x - g.pts[i - 1].x, g.pts[i].y - g.pts[i - 1].y, g.pts[i].z - g.pts[i - 1].z);
    }
    g.total = g.cum[n - 1];
    g.poleA.x = a.x;
    g.poleA.y = baseAy;
    g.poleA.z = a.z;
    g.poleB.x = b.x;
    g.poleB.y = baseBy;
    g.poleB.z = b.z;
    const v = this.garViews.acquire();
    v.configure(g);
    v.group.visible = true;
    g.view = v;
    c.garlands.push(g);
  }

  private addSideBuildings(c: Chunk, rng: Rng, k: number, district: District) {
    const zTop = -k * CHUNK_PITCH - 24;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const b = this.sidePool.acquire();
        const w = rng.range(14, 26);
        const x = side * (40 + i * 20 + rng.range(0, 12));
        const z = zTop - (i + 0.5) * 24 + rng.range(-1, 1);
        b.configure(x, rng.range(-44, -8), z, w, rng.range(16, 21), district);
        b.mesh.visible = true;
        c.sideViews.push(b);
      }
      const t = this.sidePool.acquire();
      t.configure(side * rng.range(120, 200), rng.range(8, 58), zTop - rng.range(10, 60), rng.range(22, 30), rng.range(22, 30), district);
      t.mesh.visible = true;
      c.sideViews.push(t);
    }
  }

  // ------------------------------------------------------------------ requêtes monde
  private forNear(z: number, fn: (c: Chunk) => void) {
    const idx = Math.floor(-z / CHUNK_PITCH);
    for (let ci = idx - 1; ci <= idx + 1; ci++) {
      const c = this.chunkMap.get(ci);
      if (c) fn(c);
    }
  }

  supportAt(x: number, _y: number, z: number, margin: number, out: Support): boolean {
    let found = false;
    let best = -Infinity;
    const idx = Math.floor(-z / CHUNK_PITCH);
    for (let ci = idx - 1; ci <= idx + 1; ci++) {
      const c = this.chunkMap.get(ci);
      if (!c) continue;
      for (let si = 0; si < c.slabs.length; si++) {
        const s = c.slabs[si];
        if (x < s.minX - margin || x > s.maxX + margin || z < s.minZ - margin || z > s.maxZ + margin) continue;
        const px = clamp(x, s.minX, s.maxX);
        const pz = clamp(z, s.minZ, s.maxZ);
        let sy = slabTopY(s, px, pz);
        let onRamp = false;
        let rs = 0;
        const r = s.ramp;
        if (r && px >= r.minX && px <= r.maxX && pz < s.minZ + r.length) {
          const t = (pz - s.minZ) / r.length;
          sy += r.height * (1 - t);
          onRamp = true;
          rs = r.height / r.length;
        }
        if (sy > best) {
          best = sy;
          found = true;
          out.y = sy;
          out.slope = slabSlopeAt(s, pz);
          out.icy = s.icy;
          out.onRamp = onRamp;
          out.rampSlope = rs;
          out.px = px;
          out.pz = pz;
          out.outside = Math.hypot(x - px, z - pz);
          out.walls = s.walls;
          out.slab = s;
        }
      }
    }
    return found;
  }

  obstaclesNear(x: number, z: number, r: number, out: Obstacle[]) {
    out.length = 0;
    this.forNear(z, (c) => {
      for (let i = 0; i < c.obstacles.length; i++) {
        const o = c.obstacles[i];
        if (Math.abs(x - o.x) < o.hw + r && Math.abs(z - o.z) < o.hd + r) out.push(o);
      }
    });
  }

  garlandsNear(_x: number, z: number, out: Garland[]) {
    out.length = 0;
    this.forNear(z, (c) => {
      for (let i = 0; i < c.garlands.length; i++) out.push(c.garlands[i]);
    });
  }

  buildingPush(x: number, y: number, z: number, r: number, out: WallPush): boolean {
    let hit = false;
    this.forNear(z, (c) => {
      if (hit) return;
      for (let si = 0; si < c.slabs.length; si++) {
        const s = c.slabs[si];
        if (x < s.minX - r || x > s.maxX + r || z < s.minZ - r || z > s.maxZ + r) continue;
        const px = clamp(x, s.minX, s.maxX);
        const pz = clamp(z, s.minZ, s.maxZ);
        const top = slabTopY(s, px, pz);
        if (y >= top - 1.9) continue;
        const dl = x - (s.minX - r);
        const dr = s.maxX + r - x;
        const df = z - (s.minZ - r);
        const db = s.maxZ + r - z;
        const m = Math.min(dl, dr, df, db);
        out.x = x;
        out.z = z;
        out.nx = 0;
        out.nz = 0;
        if (m === dl) {
          out.x = s.minX - r;
          out.nx = -1;
        } else if (m === dr) {
          out.x = s.maxX + r;
          out.nx = 1;
        } else if (m === df) {
          out.z = s.minZ - r;
          out.nz = -1;
        } else {
          out.z = s.maxZ + r;
          out.nz = 1;
        }
        hit = true;
        return;
      }
    });
    return hit;
  }

  fallY(z: number): number {
    let m = Infinity;
    this.forNear(z, (c) => {
      for (const s of c.slabs) m = Math.min(m, s.y);
    });
    return (Number.isFinite(m) ? m : GROUND_Y + 30) - 14;
  }

  /** Cible du grappin d'urgence : le toit suivant (voie sûre) devant la position z. */
  rescueTarget(z: number, out: Vec3) {
    const idx = Math.max(0, Math.floor(-z / CHUNK_PITCH));
    for (let ci = idx - 1; ci <= idx + 6; ci++) {
      const c = this.chunkMap.get(ci);
      if (!c) continue;
      const s = c.slabs[0];
      if (s.maxZ < z - 3) {
        out.x = (s.minX + s.maxX) / 2;
        out.z = s.maxZ - 16;
        out.y = slabTopY(s, out.x, out.z) + 0.1;
        return;
      }
    }
    out.x = 0;
    out.z = z - 40;
    out.y = 0;
  }

  /** hauteur de surface du toit (hors rampe) : utile pour projectiles / debris */
  private roofTmp: Support = { y: 0, slope: 0, icy: false, onRamp: false, rampSlope: 0, px: 0, pz: 0, outside: 0, walls: false, slab: null };
  roofYAt(x: number, z: number): number | null {
    return this.supportAt(x, 0, z, 0, this.roofTmp) ? this.roofTmp.y : null;
  }
}
