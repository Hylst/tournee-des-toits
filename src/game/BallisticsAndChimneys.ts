// ============================================================================
//  BallisticsAndChimneys : balistique prédictive inversée, verrouillage magnétique,
//  projectiles (cadeaux / boules de neige) et règles des 4 types de cheminées
// ============================================================================
import * as THREE from 'three';
import {
  GIFT_FLIGHT_TIME,
  GIFT_GRAVITY,
  GROUND_Y,
  LOCK_RANGE,
  SNOW_FLIGHT_TIME,
  SNOW_GRAVITY,
  v3,
  type ChimneyData,
  type MailboxData,
  type Obstacle,
  type Vec3,
} from './core';
import type { VerticalCityGenerator } from './VerticalCityGenerator';
import type { VFXAndCameraRig } from './VFXAndCameraRig';

/**
 * Balistique inversée : vélocité initiale pour atteindre `target` exactement à t = T
 * sous gravité g :   v0 = (target - p0)/T + (0, ½·g·T, 0)
 * Vérification verticale : y(T) = p0.y + v0.y·T − ½·g·T² = target.y  ✔
 */
export function solveBallistic(p0: Vec3, target: Vec3, T: number, g: number, out: Vec3) {
  out.x = (target.x - p0.x) / T;
  out.y = (target.y - p0.y) / T + 0.5 * g * T;
  out.z = (target.z - p0.z) / T;
}

export interface LockInfo {
  active: boolean;
  kind: 'chimney' | 'mailbox';
  chimney: ChimneyData | null;
  mailbox: MailboxData | null;
  slot: number;
  pos: Vec3;
  needsSnow: boolean;
  dist: number;
}

export type BallisticEventType = 'delivery' | 'mailbox' | 'extinguish' | 'burned' | 'splash' | 'poof' | 'smash' | 'giantExpired';
export interface BallisticEvent {
  type: BallisticEventType;
  chimney?: ChimneyData;
  mailbox?: MailboxData;
  slot?: number;
  x: number;
  y: number;
  z: number;
  first?: boolean;
  double?: boolean;
  obstacle?: Obstacle;
  kind?: 'gift' | 'snow';
}

interface Projectile {
  active: boolean;
  kind: 'gift' | 'snow';
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  g: number;
  age: number;
  flight: number;
  target: ChimneyData | null;
  mailbox: MailboxData | null;
  slot: number;
  tx: number;
  ty: number;
  tz: number;
  group: THREE.Group;
  gift: THREE.Group;
  giftMat: THREE.MeshStandardMaterial;
  snow: THREE.Mesh;
  spin: number;
}

const ARC_POINTS = 30;
const ARC_VERT = /* glsl */ `
attribute float aIdx;
uniform float uScale;
uniform float uTime;
varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float wave = 0.5 + 0.5 * sin(aIdx * 0.9 - uTime * 14.0);
  float sz = 0.45 + 0.6 * wave;
  gl_PointSize = min(sz * uScale / max(0.5, -mv.z), 56.0);
  vA = 0.3 + 0.7 * wave;
}`;
const ARC_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.0, 0.5, d));
  gl_FragColor = vec4(uColor * (0.8 + 0.6 * a), a * vA);
}`;

export class BallisticsAndChimneys {
  readonly group = new THREE.Group();
  readonly events: BallisticEvent[] = [];
  readonly lock: LockInfo = { active: false, kind: 'chimney', chimney: null, mailbox: null, slot: 0, pos: v3(), needsSnow: false, dist: 0 };

  private projectiles: Projectile[] = [];
  private giftCd = 0;
  private snowCd = 0;
  private v0 = v3();
  private origin = v3();
  private tmpObs: Obstacle[] = [];
  private arc: THREE.Points;
  private arcMat: THREE.ShaderMaterial;
  private arcPos = new Float32Array(ARC_POINTS * 3);
  private arcGeo = new THREE.BufferGeometry();
  private palette = [0xd94d4d, 0x3a9d5d, 0xe8b33b, 0x3f7be0, 0xb04fd9, 0x40d0c0];
  private pi = 0;

  constructor(
    private world: VerticalCityGenerator,
    private vfx: VFXAndCameraRig,
  ) {
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xffd34d, metalness: 0.8, roughness: 0.3, emissive: 0x553300, emissiveIntensity: 0.6 });
    const boxGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const r1 = new THREE.BoxGeometry(0.64, 0.12, 0.64);
    const r2 = new THREE.BoxGeometry(0.12, 0.64, 0.64);
    const snowGeo = new THREE.SphereGeometry(0.34, 10, 8);
    const snowMat = new THREE.MeshBasicMaterial({ color: 0xf4faff });
    for (let i = 0; i < 18; i++) {
      const group = new THREE.Group();
      const gift = new THREE.Group();
      const giftMat = new THREE.MeshStandardMaterial({ color: 0xd94d4d, roughness: 0.4, emissive: 0x330000, emissiveIntensity: 0.5 });
      gift.add(new THREE.Mesh(boxGeo, giftMat), new THREE.Mesh(r1, ribbonMat), new THREE.Mesh(r2, ribbonMat));
      const snow = new THREE.Mesh(snowGeo, snowMat);
      group.add(gift, snow);
      group.visible = false;
      this.group.add(group);
      this.projectiles.push({
        active: false,
        kind: 'gift',
        x: 0,
        y: 0,
        z: 0,
        px: 0,
        py: 0,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        g: GIFT_GRAVITY,
        age: 0,
        flight: 0.55,
        target: null,
        mailbox: null,
        slot: 0,
        tx: 0,
        ty: 0,
        tz: 0,
        group,
        gift,
        giftMat,
        snow,
        spin: 0,
      });
    }

    // arche prédictive en pointillés lumineux
    const idx = new Float32Array(ARC_POINTS);
    for (let i = 0; i < ARC_POINTS; i++) idx[i] = i;
    this.arcGeo.setAttribute('position', new THREE.BufferAttribute(this.arcPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.arcGeo.setAttribute('aIdx', new THREE.BufferAttribute(idx, 1));
    this.arcMat = new THREE.ShaderMaterial({
      vertexShader: ARC_VERT,
      fragmentShader: ARC_FRAG,
      uniforms: { uScale: { value: 600 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(1, 0.82, 0.25) } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.arc = new THREE.Points(this.arcGeo, this.arcMat);
    this.arc.frustumCulled = false;
    this.arc.visible = false;
    this.arc.renderOrder = 20;
    this.group.add(this.arc);
  }

  reset() {
    for (const p of this.projectiles) {
      p.active = false;
      p.group.visible = false;
    }
    this.events.length = 0;
    this.lock.active = false;
    this.lock.kind = 'chimney';
    this.lock.chimney = null;
    this.lock.mailbox = null;
    this.arc.visible = false;
    this.giftCd = this.snowCd = 0;
  }

  // ---------------------------------------------------------------- verrouillage
  /** Choisit la cheminée à verrouiller dans le cône de portée (45 m). */
  updateLock(sx: number, sy: number, sz: number, vx: number, vz: number, heading: number) {
    const spd = Math.hypot(vx, vz);
    let fx: number;
    let fz: number;
    if (spd > 6) {
      fx = vx / spd;
      fz = vz / spd;
    } else {
      fx = -Math.sin(heading);
      fz = -Math.cos(heading);
    }
    let best: ChimneyData | null = null;
    let bestMailbox: MailboxData | null = null;
    let bestScore = Infinity;
    let bestSlot = 0;
    const list = this.world.chimneys;
    const cur = this.lock.chimney;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.done) continue;
      const slot = c.capacity === 2 ? Math.min(c.delivered, 1) : 0;
      const tp = c.slots[slot];
      const dx = tp.x - sx;
      const dz = tp.z - sz;
      const dy = tp.y - (sy + 1.6);
      const dist = Math.hypot(dx, dy, dz);
      if (dist > LOCK_RANGE || dist < 2) continue;
      const hd = Math.hypot(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / hd;
      if (dot < -0.25) continue;
      let score = dist * (1 + 0.7 * (1 - dot));
      if (c === cur) score *= 0.8;
      if (score < bestScore) {
        bestScore = score;
        best = c;
        bestMailbox = null;
        bestSlot = slot;
      }
    }
    const boxes = this.world.mailboxes;
    for (let i = 0; i < boxes.length; i++) {
      const m = boxes[i];
      if (m.done) continue;
      const dx = m.x - sx;
      const dz = m.z - sz;
      const dy = m.y + 2.1 - (sy + 1.6);
      const dist = Math.hypot(dx, dy, dz);
      if (dist > LOCK_RANGE * 0.92 || dist < 2) continue;
      const hd = Math.hypot(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / hd;
      if (dot < -0.25) continue;
      const score = dist * (1 + 0.7 * (1 - dot));
      if (score < bestScore) {
        bestScore = score;
        best = null;
        bestMailbox = m;
        bestSlot = 0;
      }
    }
    const L = this.lock;
    if (best) {
      const tp = best.slots[bestSlot];
      L.active = true;
      L.kind = 'chimney';
      L.chimney = best;
      L.mailbox = null;
      L.slot = bestSlot;
      L.pos.x = tp.x;
      L.pos.y = tp.y;
      L.pos.z = tp.z;
      L.needsSnow = best.burning;
      L.dist = Math.hypot(tp.x - sx, tp.z - sz);
    } else if (bestMailbox) {
      L.active = true;
      L.kind = 'mailbox';
      L.chimney = null;
      L.mailbox = bestMailbox;
      L.slot = 0;
      L.pos.x = bestMailbox.x;
      L.pos.y = bestMailbox.y + 2.1;
      L.pos.z = bestMailbox.z;
      L.needsSnow = false;
      L.dist = Math.hypot(bestMailbox.x - sx, bestMailbox.z - sz);
    } else {
      L.active = false;
      L.kind = 'chimney';
      L.chimney = null;
      L.mailbox = null;
    }
  }

  /** Met à jour l'arche pointillée (sleigh = position de rendu). */
  updateArc(sx: number, sy: number, sz: number, time: number, viewH: number, fovDeg: number) {
    this.arcMat.uniforms.uTime.value = time;
    this.arcMat.uniforms.uScale.value = (viewH * 0.5) / Math.tan((fovDeg * Math.PI) / 360);
    const L = this.lock;
    if (!L.active) {
      this.arc.visible = false;
      return;
    }
    this.arc.visible = true;
    const snow = L.needsSnow;
    const T = snow ? SNOW_FLIGHT_TIME : GIFT_FLIGHT_TIME;
    const g = snow ? SNOW_GRAVITY : GIFT_GRAVITY;
    this.origin.x = sx;
    this.origin.y = sy + 1.6;
    this.origin.z = sz;
    solveBallistic(this.origin, L.pos, T, g, this.v0);
    for (let i = 0; i < ARC_POINTS; i++) {
      const t = (i / (ARC_POINTS - 1)) * T;
      this.arcPos[i * 3] = this.origin.x + this.v0.x * t;
      this.arcPos[i * 3 + 1] = this.origin.y + this.v0.y * t - 0.5 * g * t * t;
      this.arcPos[i * 3 + 2] = this.origin.z + this.v0.z * t;
    }
    (this.arcGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    const col = this.arcMat.uniforms.uColor.value as THREE.Color;
    if (snow) col.setRGB(0.5, 0.9, 1);
    else col.setRGB(1, 0.82, 0.25);
  }

  // ---------------------------------------------------------------- tir
  canFire(kind: 'gift' | 'snow') {
    return kind === 'gift' ? this.giftCd <= 0 : this.snowCd <= 0;
  }

  /**
   * Lance un projectile. Si une cible est verrouillée : tir parfaitement balistique garanti.
   * Sinon vise `aim` (curseur) ou droit devant.
   */
  fire(kind: 'gift' | 'snow', sx: number, sy: number, sz: number, heading: number, aim: Vec3 | null): boolean {
    if (!this.canFire(kind)) return false;
    const p = this.projectiles.find((q) => !q.active) ?? this.projectiles[this.pi++ % this.projectiles.length];
    if (kind === 'gift') this.giftCd = 0.2;
    else this.snowCd = 0.26;
    p.active = true;
    p.kind = kind;
    p.age = 0;
    p.g = kind === 'gift' ? GIFT_GRAVITY : SNOW_GRAVITY;
    p.flight = kind === 'gift' ? GIFT_FLIGHT_TIME : SNOW_FLIGHT_TIME;
    p.x = p.px = sx;
    p.y = p.py = sy + 1.6;
    p.z = p.pz = sz;
    this.origin.x = p.x;
    this.origin.y = p.y;
    this.origin.z = p.z;
    const L = this.lock;
    let tgt: Vec3;
    if (L.active && (L.chimney || L.mailbox)) {
      tgt = L.pos;
      p.target = L.chimney;
      p.mailbox = L.mailbox;
      p.slot = L.slot;
      p.tx = L.pos.x;
      p.ty = L.pos.y;
      p.tz = L.pos.z;
    } else {
      p.target = null;
      p.mailbox = null;
      if (aim) tgt = aim;
      else tgt = { x: sx - Math.sin(heading) * 26, y: sy + 0.2, z: sz - Math.cos(heading) * 26 };
    }
    solveBallistic(this.origin, tgt, p.flight, p.g, this.v0);
    p.vx = this.v0.x;
    p.vy = this.v0.y;
    p.vz = this.v0.z;
    p.group.visible = true;
    p.gift.visible = kind === 'gift';
    p.snow.visible = kind === 'snow';
    p.giftMat.color.setHex(this.palette[Math.floor(Math.random() * this.palette.length)]);
    p.giftMat.emissive.setHex(p.giftMat.color.getHex());
    p.giftMat.emissiveIntensity = 0.2;
    p.spin = Math.random() * 6;
    return true;
  }

  // ---------------------------------------------------------------- pas fixe
  step(dt: number) {
    this.giftCd = Math.max(0, this.giftCd - dt);
    this.snowCd = Math.max(0, this.snowCd - dt);
    const list = this.world.chimneys;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.capacity === 2 && c.delivered === 1 && !c.done) {
        c.doubleTimer -= dt;
        if (c.doubleTimer <= 0) {
          c.done = true;
          this.events.push({ type: 'giantExpired', chimney: c, x: c.x, y: c.y + c.h, z: c.z });
        }
      }
    }
    for (const p of this.projectiles) if (p.active) this.stepOne(p, dt);
  }

  private kill(p: Projectile) {
    p.active = false;
    p.group.visible = false;
  }

  private stepOne(p: Projectile, dt: number) {
    p.px = p.x;
    p.py = p.y;
    p.pz = p.z;
    p.age += dt;
    // tir verrouillé : on atterrit PILE au centre à t = T (snap garanti)
    if (p.mailbox && p.age >= p.flight - dt * 0.5) {
      p.x = p.tx;
      p.y = p.ty;
      p.z = p.tz;
      this.resolveMailbox(p, p.mailbox);
      return;
    }
    if (p.target && p.age >= p.flight - dt * 0.5) {
      p.x = p.tx;
      p.y = p.ty;
      p.z = p.tz;
      this.resolve(p, p.target, p.slot);
      return;
    }
    p.vy -= p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    if (!p.target && !p.mailbox) {
      const boxes = this.world.mailboxes;
      for (let i = 0; i < boxes.length; i++) {
        const m = boxes[i];
        if (m.done || Math.abs(m.x - p.x) > 3 || Math.abs(m.z - p.z) > 3) continue;
        if (Math.hypot(m.x - p.x, m.y + 2.1 - p.y, m.z - p.z) < 1.9 && p.vy < 4) {
          p.x = m.x;
          p.y = m.y + 2.1;
          p.z = m.z;
          this.resolveMailbox(p, m);
          return;
        }
      }
      const list = this.world.chimneys;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.done || Math.abs(c.x - p.x) > 4 || Math.abs(c.z - p.z) > 4) continue;
        for (let s = 0; s < c.slotCount; s++) {
          const sp = c.slots[s];
          if (c.capacity === 2 && s !== Math.min(c.delivered, 1)) continue;
          if (Math.hypot(sp.x - p.x, sp.y - p.y, sp.z - p.z) < 1.7 && p.vy < 4) {
            p.x = sp.x;
            p.y = sp.y;
            p.z = sp.z;
            this.resolve(p, c, s);
            return;
          }
        }
      }
    }

    if (p.kind === 'snow') {
      this.world.obstaclesNear(p.x, p.z, 1.5, this.tmpObs);
      for (let i = 0; i < this.tmpObs.length; i++) {
        const o = this.tmpObs[i];
        if (!o.alive || !o.destructible) continue;
        if (p.y < o.y + o.h + 0.4 && p.y > o.y - 0.5 && Math.abs(p.x - o.x) < o.hw + 0.5 && Math.abs(p.z - o.z) < o.hd + 0.5) {
          this.events.push({ type: 'smash', obstacle: o, x: p.x, y: p.y, z: p.z, kind: 'snow' });
          this.kill(p);
          return;
        }
      }
    }

    if (!p.target && p.age > 0.08) {
      const ry = this.world.roofYAt(p.x, p.z);
      if (ry !== null && p.y < ry + 0.2) {
        this.events.push({ type: 'poof', x: p.x, y: ry + 0.2, z: p.z, kind: p.kind });
        this.kill(p);
        return;
      }
    }
    if (p.age > 2.4 || p.y < GROUND_Y) this.kill(p);
  }

  /** Livraison bonus d'une boite aux lettres du Pere Noel. */
  private resolveMailbox(p: Projectile, m: MailboxData) {
    this.kill(p);
    if (p.kind === 'gift' && !m.done) {
      m.done = true;
      this.events.push({ type: 'mailbox', mailbox: m, x: p.x, y: p.y, z: p.z });
    } else {
      this.events.push({ type: 'poof', x: p.x, y: p.y, z: p.z, kind: p.kind });
    }
  }

  /** Livraison instantanee (voeu pluie de cadeaux). */
  forceDeliver(c: ChimneyData): boolean {
    if (c.done || c.burning) return false;
    c.delivered++;
    const slot = c.capacity === 2 ? Math.min(c.delivered - 1, 1) : 0;
    const first = c.capacity === 2 && c.delivered === 1;
    const dbl = c.capacity === 2 && c.delivered >= 2;
    if (first) c.doubleTimer = 4.0;
    else c.done = true;
    const sp = c.slots[slot];
    this.events.push({ type: 'delivery', chimney: c, slot, x: sp.x, y: sp.y, z: sp.z, first, double: dbl });
    return true;
  }

  /** Règles des 4 types de cheminées. */
  private resolve(p: Projectile, c: ChimneyData, slot: number) {
    this.kill(p);
    const x = p.x;
    const y = p.y;
    const z = p.z;
    if (p.kind === 'gift') {
      if (c.done) {
        this.events.push({ type: 'poof', x, y, z, kind: 'gift' });
        return;
      }
      if (c.burning) {
        this.events.push({ type: 'burned', chimney: c, slot, x, y, z });
        return;
      }
      c.delivered++;
      const first = c.capacity === 2 && c.delivered === 1;
      const dbl = c.capacity === 2 && c.delivered >= 2;
      if (first) c.doubleTimer = 4.0;
      else c.done = true;
      this.events.push({ type: 'delivery', chimney: c, slot, x, y, z, first, double: dbl });
    } else if (c.burning) {
      c.burning = false;
      c.type = 'classic';
      this.events.push({ type: 'extinguish', chimney: c, slot, x, y, z });
    } else {
      this.events.push({ type: 'splash', chimney: c, slot, x, y, z });
    }
  }

  /** rendu interpolé des projectiles */
  render(alpha: number, t: number, emit: boolean) {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.group.position.set(p.px + (p.x - p.px) * alpha, p.py + (p.y - p.py) * alpha, p.pz + (p.z - p.pz) * alpha);
      p.gift.rotation.set(t * 6 + p.spin, t * 9 + p.spin, 0);
      if (!emit) continue;
      if (p.kind === 'gift') this.vfx.trail(p.group.position.x, p.group.position.y, p.group.position.z, 0xffd060);
      else this.vfx.trail(p.group.position.x, p.group.position.y, p.group.position.z, 0xbfe8ff);
    }
  }
}
