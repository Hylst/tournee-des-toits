// ============================================================================
//  SleighPhysicsEngine : moteur arcade déterministe (pas fixe 1/60)
//  Séparation  headingAngle (nez)  /  velocityVector (déplacement réel)
//  Le grip latéral amortit la composante de vitesse perpendiculaire au nez :
//     vL(t+dt) = vL(t) · exp(-K · lateralGrip · dt)
// ============================================================================
import {
  GRAVITY,
  clamp,
  lerp,
  wrapPi,
  makeSupport,
  type Garland,
  type Obstacle,
  type SleighInput,
  type Support,
  type WallPush,
  type WorldQuery,
} from './core';

export const PHYS = {
  BASE_SPEED: 30,
  AFTERBURNER_SPEED: 44,
  BRAKE_SPEED: 12,
  GRIP_K: 10,
  LATERAL_GRIP: 0.88, // conduite normale
  DRIFT_GRIP: 0.35, // Shift enfoncé en tournant
  AIR_GRIP: 0.5,
  ICE_GRIP_MULT: 0.55,
  JUMP_V: 13.5,
  SLOPE_PULL: 110,
  SLEIGH_R: 1.0,
  TURBO_DRAIN: 26,
  DRIFT_TIERS: [1.0, 2.2, 3.5],
  BOOST_SPEED: [0, 10, 18, 26],
  BOOST_TIME: [0, 0.9, 1.5, 2.4],
  BOOST_GAUGE: [0, 8, 18, 35],
  ROLL_RATE: (Math.PI * 2) / 0.7,
};

export type PhysEventType =
  | 'jump'
  | 'land'
  | 'driftStart'
  | 'driftTier'
  | 'boost'
  | 'grindStart'
  | 'grindEnd'
  | 'bump'
  | 'smash'
  | 'wallHit'
  | 'rampLaunch'
  | 'fall'
  | 'rescueDone'
  | 'edgeBounce'
  | 'parapet';

export interface PhysEvent {
  type: PhysEventType;
  n?: number;
  m?: number;
  obstacle?: Obstacle;
  flag?: boolean;
}

export interface GrindState {
  garland: Garland;
  s: number;
  dir: number;
  speed: number;
}

export class SleighState {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  // état précédent (interpolation de rendu)
  px = 0;
  py = 0;
  pz = 0;
  prevHeading = 0;

  heading = 0;
  steerSm = 0;
  speed = 0;
  slip = 0;

  grounded = true;
  coyote = 0;
  jumpBuffer = 0;
  airTime = 0;
  jumpJet = 0;
  pinTimer = 0;

  drifting = false;
  driftDir = 0;
  driftTime = 0;
  driftTier = 0;
  driftAir = 0;

  boostSpeed = 0;
  boostTimer = 0;
  boostTier = 0;
  invuln = 0;
  afterburner = false;
  turbo = 45;

  grind: GrindState | null = null;
  grindCooldown = 0;

  roll = 0;
  pitch = 0;
  terrainRoll = 0;

  supSlope = 0;
  supIcy = false;
  onRamp = false;
  rampSlope = 0;
  lastVyGround = 0;
  rampVy = 0;
  groundY = 0;

  distance = 0;

  rescue = {
    active: false,
    t: 0,
    fx: 0,
    fy: 0,
    fz: 0,
    tx: 0,
    ty: 0,
    tz: 0,
  };
}

const tmpPt = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, s: 0, d: 0 };

/** Échantillonne le câble à l'abscisse curviligne s. */
export function sampleGarland(g: Garland, s: number, out: typeof tmpPt) {
  const n = g.pts.length;
  const ss = clamp(s, 0, g.total);
  let i = 0;
  while (i < n - 2 && g.cum[i + 1] < ss) i++;
  const a = g.pts[i];
  const b = g.pts[i + 1];
  const segLen = Math.max(1e-6, g.cum[i + 1] - g.cum[i]);
  const t = (ss - g.cum[i]) / segLen;
  out.x = lerp(a.x, b.x, t);
  out.y = lerp(a.y, b.y, t);
  out.z = lerp(a.z, b.z, t);
  out.tx = (b.x - a.x) / segLen;
  out.ty = (b.y - a.y) / segLen;
  out.tz = (b.z - a.z) / segLen;
  out.s = ss;
}

/** Point le plus proche d'un point sur la polyligne du câble. */
function nearestOnGarland(g: Garland, x: number, y: number, z: number, out: typeof tmpPt) {
  let best = Infinity;
  for (let i = 0; i < g.pts.length - 1; i++) {
    const a = g.pts[i];
    const b = g.pts[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const l2 = abx * abx + aby * aby + abz * abz;
    let t = ((x - a.x) * abx + (y - a.y) * aby + (z - a.z) * abz) / Math.max(1e-6, l2);
    t = clamp(t, 0, 1);
    const cx = a.x + abx * t;
    const cy = a.y + aby * t;
    const cz = a.z + abz * t;
    const d = Math.hypot(x - cx, y - cy, z - cz);
    if (d < best) {
      best = d;
      out.d = d;
      out.s = g.cum[i] + t * Math.sqrt(l2);
    }
  }
}

export class SleighPhysicsEngine {
  readonly s = new SleighState();
  readonly events: PhysEvent[] = [];
  private sup: Support = makeSupport();
  private tmpObs: Obstacle[] = [];
  private tmpGar: Garland[] = [];
  private wp: WallPush = { x: 0, z: 0, nx: 0, nz: 0 };
  private pt = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, s: 0, d: 0 };

  reset(x: number, y: number, z: number) {
    const o = new SleighState();
    o.x = o.px = x;
    o.y = o.py = y;
    o.z = o.pz = z;
    o.groundY = y;
    Object.assign(this.s, o);
    this.s.rescue = o.rescue;
    this.events.length = 0;
  }

  /** Place le traîneau sans simuler (écran titre / compte à rebours). */
  place(x: number, y: number, z: number, heading: number) {
    const s = this.s;
    s.x = s.px = x;
    s.y = s.py = y;
    s.z = s.pz = z;
    s.vx = s.vy = s.vz = 0;
    s.heading = s.prevHeading = heading;
    s.grounded = true;
  }

  private ev(type: PhysEventType, n?: number, m?: number, obstacle?: Obstacle, flag?: boolean) {
    this.events.push({ type, n, m, obstacle, flag });
  }

  beginRescue(tx: number, ty: number, tz: number) {
    const s = this.s;
    s.rescue.active = true;
    s.rescue.t = 0;
    s.rescue.fx = s.x;
    s.rescue.fy = s.y;
    s.rescue.fz = s.z;
    s.rescue.tx = tx;
    s.rescue.ty = ty;
    s.rescue.tz = tz;
    s.vx = s.vy = s.vz = 0;
    s.grind = null;
    s.drifting = false;
    s.driftTier = 0;
    s.driftTime = 0;
    s.boostTimer = 0;
    s.boostSpeed = 0;
  }

  /** Lance le traîneau (départ de course). */
  launch(speed: number) {
    const s = this.s;
    s.vx = -Math.sin(s.heading) * speed;
    s.vz = -Math.cos(s.heading) * speed;
  }

  addTurbo(v: number) {
    this.s.turbo = clamp(this.s.turbo + v, 0, 100);
  }

  /** Impose un boost (récompenses). */
  giveBoost(speed: number, time: number) {
    const s = this.s;
    if (speed >= s.boostSpeed || s.boostTimer <= 0) {
      s.boostSpeed = speed;
      s.boostTimer = Math.max(s.boostTimer, time);
    }
  }

  cancelDrift() {
    const s = this.s;
    s.drifting = false;
    s.driftTier = 0;
    s.driftTime = 0;
  }

  // ------------------------------------------------------------------ STEP
  step(input: SleighInput, world: WorldQuery, dt: number) {
    const s = this.s;
    this.events.length = 0;
    s.px = s.x;
    s.py = s.y;
    s.pz = s.z;
    s.prevHeading = s.heading;

    if (s.rescue.active) {
      this.stepRescue(dt);
      return;
    }

    s.invuln = Math.max(0, s.invuln - dt);
    if (s.boostTimer > 0) {
      s.boostTimer -= dt;
      if (s.boostTimer <= 0) {
        s.boostTimer = 0;
        s.boostSpeed = 0;
        s.boostTier = 0;
      }
    }
    s.grindCooldown = Math.max(0, s.grindCooldown - dt);
    s.coyote = Math.max(0, s.coyote - dt);
    s.jumpBuffer = Math.max(0, s.jumpBuffer - dt);
    s.jumpJet = Math.max(0, s.jumpJet - dt);
    if (input.jumpPressed) s.jumpBuffer = 0.14;
    s.steerSm += (input.steer - s.steerSm) * Math.min(1, 14 * dt);
    s.turbo = clamp(s.turbo + 1.2 * dt, 0, 100);

    if (s.grind) {
      this.stepGrind(input, dt);
      s.speed = Math.hypot(s.vx, s.vz);
      return;
    }

    // ---- Saut (impulsion des propulseurs inférieurs) avec coyote time
    if (s.jumpBuffer > 0 && (s.grounded || s.coyote > 0)) {
      s.vy = PHYS.JUMP_V;
      s.grounded = false;
      s.coyote = 0;
      s.jumpBuffer = 0;
      s.airTime = 0;
      s.jumpJet = 0.4;
      s.roll = 0;
      this.ev('jump');
    }

    // ---- Drift (machine à états)
    const speed0 = Math.hypot(s.vx, s.vz);
    this.updateDrift(input, speed0, dt);

    // ---- Direction du nez
    const sf = clamp(speed0 / 48, 0, 1);
    let omega: number;
    if (s.drifting) omega = -(s.driftDir * 0.8 + s.steerSm * 2.6);
    else omega = -s.steerSm * lerp(3.1, 2.3, sf) * (s.grounded ? 1 : 0.8);
    const maxH = s.drifting ? 0.9 : 1.25;
    if ((s.heading > maxH && omega > 0) || (s.heading < -maxH && omega < 0)) omega = 0;
    omega *= clamp(speed0 / 8, 0.25, 1);
    s.heading += omega * dt;
    if (!s.drifting && Math.abs(s.steerSm) < 0.05 && s.grounded) s.heading *= Math.exp(-1.2 * dt);

    // ---- Pente : traction vers le vide
    if (s.grounded && s.supSlope !== 0) s.vx += -s.supSlope * PHYS.SLOPE_PULL * dt;

    // ---- Décomposition du vecteur vitesse dans le repère du nez
    const sinH = Math.sin(s.heading);
    const cosH = Math.cos(s.heading);
    const fx = -sinH;
    const fz = -cosH;
    const rx = cosH;
    const rz = -sinH;
    let vF = s.vx * fx + s.vz * fz;
    let vL = s.vx * rx + s.vz * rz;
    const S = Math.hypot(vF, vL);

    // ---- Poussée / réacteurs
    let target = PHYS.BASE_SPEED;
    s.afterburner = false;
    if (input.brake) target = PHYS.BRAKE_SPEED;
    else if (input.throttle) {
      if (s.turbo > 0.5) {
        target = PHYS.AFTERBURNER_SPEED;
        s.afterburner = true;
        s.turbo = Math.max(0, s.turbo - PHYS.TURBO_DRAIN * dt);
      } else target = 34;
    }
    if (s.boostTimer > 0) target += s.boostSpeed;
    const airMul = s.grounded ? 1 : 0.55;
    if (S < target) {
      const rate = s.boostTimer > 0 || s.afterburner ? 3.4 : s.drifting ? 3.2 : 1.5;
      vF += (target - S) * Math.min(1, rate * airMul * dt);
    } else if (S > 0.01) {
      const rate = input.brake ? 3.2 : 1.1;
      const k = 1 - Math.min(0.9, (rate * dt * (S - target)) / S);
      vF *= k;
      vL *= k;
    }

    // ---- Grip latéral (glace / neige)
    let grip = s.drifting ? PHYS.DRIFT_GRIP : PHYS.LATERAL_GRIP;
    if (!s.grounded) grip = PHYS.AIR_GRIP;
    else if (s.supIcy) grip *= PHYS.ICE_GRIP_MULT;
    vL *= Math.exp(-PHYS.GRIP_K * grip * dt);

    s.vx = fx * vF + rx * vL;
    s.vz = fz * vF + rz * vL;
    s.slip = Math.atan2(vL, Math.max(1, vF));

    // ---- Intégration
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    if (!s.grounded) {
      s.vy -= GRAVITY * dt;
      s.airTime += dt;
      s.y += s.vy * dt;
    }

    // ---- Tonneau aérien
    if (!s.grounded && input.drift && s.y - s.groundY > 0.8) s.roll += PHYS.ROLL_RATE * dt;

    this.resolveWorld(world, dt);

    // ---- Anti-blocage : cloué plus d'1 s au sol (sans freiner) => bouclier d'urgence + petit boost
    if (s.grounded && Math.hypot(s.vx, s.vz) < 4 && !input.brake) s.pinTimer += dt;
    else s.pinTimer = 0;
    if (s.pinTimer > 1.0) {
      s.pinTimer = 0;
      s.invuln = Math.max(s.invuln, 0.9);
      this.giveBoost(10, 0.7);
      s.vx -= Math.sin(s.heading) * 10;
      s.vz -= Math.cos(s.heading) * 10;
    }

    // ---- Capture sur guirlande
    if (!s.grounded && s.grindCooldown <= 0 && s.airTime > 0.1) this.tryGrind(world);

    // ---- Chute
    if (!s.grounded && !s.grind && s.y < world.fallY(s.z)) this.ev('fall');

    s.speed = Math.hypot(s.vx, s.vz);
    s.distance += s.speed * dt;
    this.updateVisualAngles();
  }

  // ------------------------------------------------------------------ DRIFT
  private updateDrift(input: SleighInput, speed: number, dt: number) {
    const s = this.s;
    if (!s.drifting) {
      if (input.drift && s.grounded && Math.abs(input.steer) > 0.25 && speed > 16) {
        s.drifting = true;
        s.driftDir = input.steer > 0 ? 1 : -1;
        s.driftTime = 0;
        s.driftTier = 0;
        s.driftAir = 0;
        s.heading -= s.driftDir * 0.1;
        this.ev('driftStart');
      }
      return;
    }
    if (!s.grounded) s.driftAir += dt;
    else s.driftAir = 0;
    if (!input.drift || speed < 10 || s.driftAir > 0.4) {
      this.releaseDrift(speed >= 10);
      return;
    }
    if (s.grounded) {
      s.driftTime += dt * (Math.abs(s.slip) > 0.12 ? 1 : 0.5);
      let tier = 0;
      if (s.driftTime >= PHYS.DRIFT_TIERS[2]) tier = 3;
      else if (s.driftTime >= PHYS.DRIFT_TIERS[1]) tier = 2;
      else if (s.driftTime >= PHYS.DRIFT_TIERS[0]) tier = 1;
      if (tier > s.driftTier) {
        s.driftTier = tier;
        this.ev('driftTier', tier);
      }
    }
  }

  private releaseDrift(allowBoost: boolean) {
    const s = this.s;
    const tier = s.driftTier;
    if (allowBoost && tier > 0) {
      s.boostSpeed = PHYS.BOOST_SPEED[tier];
      s.boostTimer = PHYS.BOOST_TIME[tier];
      s.boostTier = tier;
      s.turbo = clamp(s.turbo + PHYS.BOOST_GAUGE[tier], 0, 100);
      if (tier === 3) s.invuln = Math.max(s.invuln, 2.6);
      this.ev('boost', tier);
    }
    s.drifting = false;
    s.driftTier = 0;
    s.driftTime = 0;
  }

  // ------------------------------------------------------------------ MONDE
  private resolveWorld(world: WorldQuery, dt: number) {
    const s = this.s;
    const R = PHYS.SLEIGH_R;
    const prevY = s.py;

    // -- Obstacles (AABB cercle/boîte, sommet praticable)
    world.obstaclesNear(s.x, s.z, 6, this.tmpObs);
    let topY = -Infinity;
    for (let i = 0; i < this.tmpObs.length; i++) {
      const o = this.tmpObs[i];
      if (!o.alive) continue;
      const top = o.y + o.h;
      const dx0 = Math.abs(s.x - o.x) - o.hw;
      const dz0 = Math.abs(s.z - o.z) - o.hd;
      if (dx0 > R || dz0 > R) continue;
      if (o.kind === 'chimney' && s.invuln > 0) continue;
      if (o.solid && !o.destructible && s.y >= top - 0.55) {
        if (dx0 < 0.4 && dz0 < 0.4 && top > topY) topY = top;
        continue;
      }
      if (s.y > top + 0.1) continue;
      const cx = clamp(s.x, o.x - o.hw, o.x + o.hw);
      const cz = clamp(s.z, o.z - o.hd, o.z + o.hd);
      let nx = s.x - cx;
      let nz = s.z - cz;
      const d2 = nx * nx + nz * nz;
      if (d2 >= R * R) continue;

      if (o.destructible || (s.invuln > 0 && o.kind !== 'chimney')) {
        o.alive = false;
        s.vx *= o.destructible ? 0.96 : 0.99;
        s.vz *= o.destructible ? 0.96 : 0.99;
        this.ev('smash', 0, 0, o, s.invuln > 0);
        continue;
      }
      let pen: number;
      const dist = Math.sqrt(d2);
      if (dist > 1e-4) {
        nx /= dist;
        nz /= dist;
        pen = R - dist;
      } else {
        const px = o.hw - Math.abs(s.x - o.x);
        const pz = o.hd - Math.abs(s.z - o.z);
        if (px < pz) {
          nx = s.x >= o.x ? 1 : -1;
          nz = 0;
          pen = px + R;
        } else {
          nx = 0;
          nz = s.z >= o.z ? 1 : -1;
          pen = pz + R;
        }
      }
      s.x += nx * pen;
      s.z += nz * pen;
      const vn = s.vx * nx + s.vz * nz;
      if (vn < 0) {
        const rest = o.kind === 'chimney' ? 0.15 : 0.35;
        s.vx -= (1 + rest) * vn * nx;
        s.vz -= (1 + rest) * vn * nz;
        s.vx *= 0.92;
        s.vz *= 0.92;
        // glissement assisté : le choc dévie le traîneau autour de l'angle de l'obstacle
        const tx = -nz;
        const tz = nx;
        const side = (s.x - o.x) * tx + (s.z - o.z) * tz >= 0 ? 1 : -1;
        const nudge = clamp(-vn * 0.4, 2, 9);
        s.vx += tx * side * nudge;
        s.vz += tz * side * nudge;
        if (-vn > 1.5) this.ev('bump', -vn, 0, o);
        if (s.drifting && -vn > 8) this.cancelDrift();
      }
    }

    // -- Parapets latéraux (toits plats)
    // -- Support : toit + sommet d'obstacle
    const margin = s.grounded ? 0.6 : 1.2;
    const hasRoof = world.supportAt(s.x, s.y, s.z, margin, this.sup);
    let gy = hasRoof ? this.sup.y : -Infinity;
    let onTop = false;
    if (topY > gy) {
      gy = topY;
      onTop = true;
    }

    if (s.grounded) {
      if (gy > -Infinity && gy - s.y <= 1.4) {
        s.lastVyGround = (gy - s.y) / dt;
        if (!onTop && this.sup.onRamp && this.sup.outside < 0.01) s.rampVy = s.lastVyGround;
        s.y = gy;
        s.vy = 0;
        this.applySupportInfo(onTop);
        // parapets
        const sl = hasRoof && !onTop ? this.sup.slab : null;
        if (sl && sl.walls) {
          const lo = sl.minX + 0.9;
          const hi = sl.maxX - 0.9;
          if (s.x < lo || s.x > hi) {
            const nx = s.x < lo ? 1 : -1;
            s.x = clamp(s.x, lo, hi);
            if (s.vx * nx < 0) {
              const imp = -s.vx * nx;
              s.vx = -s.vx * 0.35;
              s.vx *= 0.97;
              this.ev('parapet', imp);
              if (s.drifting && imp > 14) this.cancelDrift();
            }
          }
        }
      } else if (gy > -Infinity) {
        // marche trop haute (flanc de rampe / obstacle) : on annule le mouvement
        s.x = s.px;
        s.vx *= -0.2;
        const h2 = world.supportAt(s.x, s.y, s.z, 0.6, this.sup);
        if (h2 && this.sup.y - s.y <= 1.4) {
          s.y = this.sup.y;
          this.applySupportInfo(false);
        } else {
          s.z = s.pz;
          s.vz *= 0.5;
        }
      } else {
        // perte de support : décollage
        s.grounded = false;
        s.coyote = 0.12;
        s.airTime = 0;
        if (s.onRamp) {
          s.vy = Math.max(10, s.rampVy * 1.08);
          this.ev('rampLaunch', s.vy);
        } else s.vy = Math.max(0, Math.min(6, s.lastVyGround));
        s.onRamp = false;
        s.supSlope = 0;
        s.supIcy = false;
      }
    } else {
      let handled = false;
      if (gy > -Infinity && s.vy <= 0 && s.y <= gy + 0.02 && prevY >= gy - 1.9) {
        handled = true;
        const popped = gy - s.y > 0.4;
        s.y = gy;
        // ramener le traîneau sur le toit si on a atterri dans la marge de chanfrein
        if (!onTop && this.sup.outside > 0.45) {
          const k = 0.45 / this.sup.outside;
          s.x = this.sup.px + (s.x - this.sup.px) * k;
          s.z = this.sup.pz + (s.z - this.sup.pz) * k;
        }
        if (popped) {
          s.vy = 5.5;
          this.ev('edgeBounce', gy - prevY);
        } else this.land(onTop);
      }
      if (!handled && world.buildingPush(s.x, s.y, s.z, 0.9, this.wp)) {
        const nx = this.wp.nx;
        const nz = this.wp.nz;
        s.x = this.wp.x;
        s.z = this.wp.z;
        const vn = s.vx * nx + s.vz * nz;
        if (vn < 0) {
          s.vx -= 1.25 * vn * nx;
          s.vz -= 1.25 * vn * nz;
          s.vx *= 0.8;
          s.vz *= 0.8;
          this.ev('wallHit', -vn);
          if (s.drifting) this.cancelDrift();
        }
      }
      if (!onTop && hasRoof) s.groundY = this.sup.y;
    }
    if (s.grounded) s.groundY = s.y;
  }

  private applySupportInfo(onTop: boolean) {
    const s = this.s;
    if (onTop) {
      s.supSlope = 0;
      s.supIcy = false;
      s.onRamp = false;
      s.rampSlope = 0;
    } else {
      s.supSlope = this.sup.slope;
      s.supIcy = this.sup.icy;
      s.onRamp = this.sup.onRamp;
      s.rampSlope = this.sup.rampSlope;
    }
  }

  private land(onTop: boolean) {
    const s = this.s;
    const impact = -s.vy;
    s.grounded = true;
    s.vy = 0;
    s.coyote = 0;
    this.applySupportInfo(onTop);
    const rolls = Math.floor((s.roll + 0.9) / (Math.PI * 2));
    let clean = false;
    let sloppy = false;
    if (rolls >= 1) {
      clean = true;
      this.giveBoost(8, 0.9);
      s.turbo = clamp(s.turbo + 12 * rolls, 0, 100);
    } else if (s.roll > 0.9) {
      sloppy = true;
      s.vx *= 0.88;
      s.vz *= 0.88;
    }
    this.ev('land', impact, rolls, undefined, clean);
    if (sloppy) this.ev('land', impact, -1);
    s.roll = 0;
    s.airTime = 0;
  }

  // ------------------------------------------------------------------ GRIND
  private tryGrind(world: WorldQuery) {
    const s = this.s;
    world.garlandsNear(s.x, s.z, this.tmpGar);
    for (let i = 0; i < this.tmpGar.length; i++) {
      const g = this.tmpGar[i];
      nearestOnGarland(g, s.x, s.y + 0.8, s.z, this.pt);
      if (this.pt.d < g.capture) {
        sampleGarland(g, this.pt.s, this.pt);
        const spd = Math.hypot(s.vx, s.vz);
        const dot = s.vx * this.pt.tx + s.vz * this.pt.tz;
        const dir = dot >= 0 ? 1 : -1;
        s.grind = { garland: g, s: this.pt.s, dir, speed: Math.max(spd, 28) };
        s.vy = 0;
        s.roll = 0;
        s.grounded = false;
        this.cancelDrift();
        this.ev('grindStart');
        return;
      }
    }
  }

  private stepGrind(input: SleighInput, dt: number) {
    const s = this.s;
    const gr = s.grind as GrindState;
    const g = gr.garland;
    let tgt = 34 + (input.throttle ? 8 : 0) + (s.boostTimer > 0 ? s.boostSpeed : 0);
    if (input.brake) tgt = 20;
    gr.speed += (tgt - gr.speed) * Math.min(1, 1.6 * dt);
    gr.s += gr.dir * gr.speed * dt;
    s.turbo = clamp(s.turbo + 45 * dt, 0, 100);
    const ended = gr.s <= 0 || gr.s >= g.total;
    sampleGarland(g, gr.s, this.pt);
    s.x = this.pt.x;
    s.y = this.pt.y - 0.9;
    s.z = this.pt.z;
    s.vx = this.pt.tx * gr.dir * gr.speed;
    s.vy = this.pt.ty * gr.dir * gr.speed;
    s.vz = this.pt.tz * gr.dir * gr.speed;
    const hT = Math.atan2(-s.vx, -s.vz);
    s.heading += wrapPi(hT - s.heading) * Math.min(1, 10 * dt);
    s.slip = 0;
    s.airTime = 0.2;
    s.groundY = s.y - 1;
    if (ended || s.jumpBuffer > 0) {
      const jumped = s.jumpBuffer > 0 && !ended;
      s.vy = jumped ? 11 : Math.max(0, s.vy);
      s.jumpBuffer = 0;
      s.grind = null;
      s.grindCooldown = 0.45;
      s.grounded = false;
      s.coyote = 0;
      s.airTime = 0.15;
      this.ev('grindEnd', 0, 0, undefined, jumped);
      if (jumped) this.ev('jump');
    }
    this.updateVisualAngles();
  }

  // ------------------------------------------------------------------ RESCUE
  private stepRescue(dt: number) {
    const s = this.s;
    const r = s.rescue;
    r.t += dt / 0.8;
    const k = clamp(r.t, 0, 1);
    const e = k * k * (3 - 2 * k);
    s.x = lerp(r.fx, r.tx, e);
    s.z = lerp(r.fz, r.tz, e);
    s.y = lerp(r.fy, r.ty, e) + Math.sin(Math.PI * e) * 5;
    s.heading += (0 - s.heading) * Math.min(1, 6 * dt);
    s.roll = 0;
    s.speed = 0;
    if (r.t >= 1) {
      r.active = false;
      s.x = r.tx;
      s.y = r.ty;
      s.z = r.tz;
      s.heading = 0;
      s.vx = 0;
      s.vz = -24;
      s.vy = 0;
      s.grounded = true;
      s.groundY = s.y;
      s.invuln = 1.8;
      s.airTime = 0;
      this.ev('rescueDone');
    }
  }

  private updateVisualAngles() {
    const s = this.s;
    const S = Math.max(1, Math.hypot(s.vx, s.vz));
    if (s.grounded) {
      s.pitch = s.onRamp ? Math.atan(s.rampSlope) : 0;
      s.terrainRoll = Math.atan(s.supSlope * Math.cos(s.heading));
    } else {
      s.pitch = clamp(Math.atan2(s.vy, S) * 0.7, -0.5, 0.6);
      s.terrainRoll *= 0.9;
    }
  }
}
