// ============================================================================
//  VFXAndCameraRig : caméra spring-damper, FOV dynamique, speed lines, hitstop,
//  particules poolées (étincelles, neige, fumée, étoiles), débris, mini Père Noël
// ============================================================================
import * as THREE from 'three';
import { clamp, damp, lerp, wrapPi, Rng } from './core';

const P_VERT = /* glsl */ `
attribute float aSize;
attribute vec4 aColor;
attribute float aShape;
uniform float uScale;
varying vec4 vColor;
varying float vShape;
void main(){
  vColor = aColor;
  vShape = aShape;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(aSize * uScale / max(0.3, -mv.z), 160.0);
}`;
const P_FRAG = /* glsl */ `
varying vec4 vColor;
varying float vShape;
void main(){
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p);
  float a;
  if (vShape > 0.5) {
    float cross = max(0.0, 1.0 - abs(p.x) * abs(p.y) * 38.0);
    a = cross * (1.0 - smoothstep(0.0, 0.5, d)) + (1.0 - smoothstep(0.0, 0.16, d));
  } else {
    a = (1.0 - smoothstep(0.05, 0.5, d));
  }
  float al = vColor.a * a;
  if (al < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb, al);
}`;

export class ParticleSystem {
  readonly points: THREE.Points;
  readonly material: THREE.ShaderMaterial;
  private n: number;
  private head = 0;
  private px: Float32Array;
  private py: Float32Array;
  private pz: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private vz: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private s0: Float32Array;
  private s1: Float32Array;
  private c0: Float32Array;
  private c1: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private a0: Float32Array;
  private posA: Float32Array;
  private sizeA: Float32Array;
  private colA: Float32Array;
  private shapeA: Float32Array;
  private geo = new THREE.BufferGeometry();
  quality = 1;

  constructor(capacity: number, additive: boolean) {
    const n = (this.n = capacity);
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.pz = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n).fill(1);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.c0 = new Float32Array(n * 3);
    this.c1 = new Float32Array(n * 3);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.posA = new Float32Array(n * 3);
    this.sizeA = new Float32Array(n);
    this.colA = new Float32Array(n * 4);
    this.shapeA = new Float32Array(n);
    const pos = new THREE.BufferAttribute(this.posA, 3).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', pos);
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizeA, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.colA, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aShape', new THREE.BufferAttribute(this.shapeA, 1).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      vertexShader: P_VERT,
      fragmentShader: P_FRAG,
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.material);
    this.points.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, col0: number, col1: number, grav = 0, drag = 0, shape = 0, alpha = 1) {
    if (this.quality < 1 && Math.random() > this.quality) return;
    const i = this.head;
    this.head = (this.head + 1) % this.n;
    this.px[i] = x;
    this.py[i] = y;
    this.pz[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.s0[i] = s0;
    this.s1[i] = s1;
    this.c0[i * 3] = ((col0 >> 16) & 255) / 255;
    this.c0[i * 3 + 1] = ((col0 >> 8) & 255) / 255;
    this.c0[i * 3 + 2] = (col0 & 255) / 255;
    this.c1[i * 3] = ((col1 >> 16) & 255) / 255;
    this.c1[i * 3 + 1] = ((col1 >> 8) & 255) / 255;
    this.c1[i * 3 + 2] = (col1 & 255) / 255;
    this.grav[i] = grav;
    this.drag[i] = drag;
    this.shapeA[i] = shape;
    this.a0[i] = alpha;
  }

  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        this.sizeA[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.sizeA[i] = 0;
        continue;
      }
      const dr = Math.exp(-this.drag[i] * dt);
      this.vx[i] *= dr;
      this.vy[i] = this.vy[i] * dr - this.grav[i] * dt;
      this.vz[i] *= dr;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      const t = 1 - this.life[i] / this.maxLife[i];
      this.posA[i * 3] = this.px[i];
      this.posA[i * 3 + 1] = this.py[i];
      this.posA[i * 3 + 2] = this.pz[i];
      this.sizeA[i] = lerp(this.s0[i], this.s1[i], t);
      this.colA[i * 4] = lerp(this.c0[i * 3], this.c1[i * 3], t);
      this.colA[i * 4 + 1] = lerp(this.c0[i * 3 + 1], this.c1[i * 3 + 1], t);
      this.colA[i * 4 + 2] = lerp(this.c0[i * 3 + 2], this.c1[i * 3 + 2], t);
      this.colA[i * 4 + 3] = this.a0[i] * Math.min(1, t * 10) * (1 - t);
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aShape as THREE.BufferAttribute).needsUpdate = true;
  }
}

// ---------------------------------------------------------------- Débris
interface Debris {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  life: number;
  max: number;
  size: number;
}

interface SantaPop {
  group: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  age: number;
  active: boolean;
  x: number;
  y: number;
  z: number;
}

interface Ring {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  size: number;
  active: boolean;
}

export interface CamInput {
  x: number;
  y: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  speed: number;
  drifting: boolean;
  driftDir: number;
  boost: number;
  airborne: boolean;
}

export class VFXAndCameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly group = new THREE.Group();
  readonly add: ParticleSystem;
  readonly norm: ParticleSystem;

  hitstopRequest = 0;
  slowmoTimer = 0;
  slowmoScale = 1;
  trauma = 0;
  fovKick = 0;

  private rng = new Rng(4242);
  private pos = new THREE.Vector3(0, 8, 20);
  private vel = new THREE.Vector3();
  private look = new THREE.Vector3();
  private yaw = 0;
  private driftBlend = 0;
  private fov = 65;
  private roll = 0;
  private debris: Debris[] = [];
  private santas: SantaPop[] = [];
  private rings: Ring[] = [];
  private beam: THREE.Mesh;
  private beamDir = new THREE.Vector3();
  private beamTmp = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private lines: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private lw = 0;
  private lh = 0;
  private shakeT = 0;
  private reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(container: HTMLElement, aspect: number) {
    this.camera = new THREE.PerspectiveCamera(65, aspect, 0.3, 1800);
    this.add = new ParticleSystem(3600, true);
    this.norm = new ParticleSystem(1400, false);
    this.group.add(this.norm.points, this.add.points);

    // débris
    const colors = [0xd94d4d, 0x3a9d5d, 0xe8b33b, 0x3f7be0, 0xffffff, 0x8899aa];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 56; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.6, emissive: colors[i % colors.length], emissiveIntensity: 0.15 }));
      m.visible = false;
      this.group.add(m);
      this.debris.push({ mesh: m, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, life: 0, max: 1, size: 0.3 });
    }

    // mini Pères Noël
    const red = new THREE.MeshStandardMaterial({ color: 0xe02020, roughness: 0.6, emissive: 0x330000 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xffcfa8, roughness: 0.7 });
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, emissive: 0x555555 });
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 10), red);
      body.position.y = 0.55;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), skin);
      head.position.y = 1.3;
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), white);
      beard.position.set(0, 1.2, -0.14);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 8), red);
      hat.position.y = 1.7;
      hat.rotation.x = -0.25;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), white);
      pom.position.set(0, 1.98, 0.1);
      const armGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6);
      const armL = new THREE.Mesh(armGeo, red);
      const armR = new THREE.Mesh(armGeo, red);
      armL.position.set(-0.5, 0.95, 0);
      armR.position.set(0.5, 0.95, 0);
      g.add(body, head, beard, hat, pom, armL, armR);
      g.scale.setScalar(1.5);
      g.visible = false;
      this.group.add(g);
      this.santas.push({ group: g, armL, armR, age: 0, active: false, x: 0, y: 0, z: 0 });
    }

    // anneaux (ondes de choc)
    const ringGeo = new THREE.RingGeometry(0.85, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false;
      this.group.add(m);
      this.rings.push({ mesh: m, age: 0, life: 0.6, size: 10, active: false });
    }

    // grappin magique
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.beam.visible = false;
    this.beam.frustumCulled = false;
    this.group.add(this.beam);

    // canvas speed lines
    this.lines = document.createElement('canvas');
    this.lines.className = 'speedlines';
    container.appendChild(this.lines);
    this.lctx = this.lines.getContext('2d') as CanvasRenderingContext2D;
  }

  dispose() {
    this.lines.remove();
  }

  setQuality(scale: number) {
    const q = Number.isFinite(scale) ? Math.max(0.1, Math.min(1, scale)) : 1;
    this.add.quality = q;
    this.norm.quality = q;
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.lw = this.lines.width = Math.floor(w / 2);
    this.lh = this.lines.height = Math.floor(h / 2);
  }

  // ---------------------------------------------------------------- caméra
  hitstop(sec: number) {
    this.hitstopRequest = Math.max(this.hitstopRequest, sec);
  }
  slowmo(sec: number, scale: number) {
    this.slowmoTimer = Math.max(this.slowmoTimer, sec);
    this.slowmoScale = scale;
  }
  shake(v: number) {
    if (this.reducedMotion) return;
    this.trauma = Math.min(1, this.trauma + v);
  }

  orbit(dt: number, cx: number, cy: number, cz: number, t: number) {
    const a = t * 0.35 + 0.6;
    const r = 11.5;
    const target = new THREE.Vector3(cx + Math.cos(a) * r, cy + 4.2 + Math.sin(t * 0.5) * 0.8, cz + Math.sin(a) * r);
    this.pos.lerp(target, 1 - Math.exp(-4 * dt));
    this.vel.set(0, 0, 0);
    this.look.set(cx, cy + 1.2, cz);
    this.fov = damp(this.fov, 55, 4, dt);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
    this.yaw = 0;
  }

  chase(dt: number, p: CamInput, time: number) {
    const velAng = p.speed > 6 ? Math.atan2(-p.vx, -p.vz) : p.heading;
    const target = p.heading * 0.55 + velAng * 0.45;
    this.yaw += wrapPi(target - this.yaw) * (1 - Math.exp(-5.5 * dt));
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    const fx = -sy;
    const fz = -cy;
    const rx = cy;
    const rz = -sy;
    this.driftBlend = damp(this.driftBlend, p.drifting ? p.driftDir : 0, 5, dt);
    const dist = 9.2 + 3.2 * p.boost + (p.airborne ? 0.8 : 0);
    const height = 4.0 + 1.2 * p.boost + (p.airborne ? 0.6 : 0);
    const lateral = -this.driftBlend * 3.6;
    const dx = p.x - fx * dist + rx * lateral;
    const dy = p.y + height;
    const dz = p.z - fz * dist + rz * lateral;

    const K = 80;
    const C = 2 * Math.sqrt(K) * 0.92;
    let rem = Math.min(dt, 0.1);
    while (rem > 0) {
      const h = Math.min(rem, 1 / 120);
      this.vel.x += (K * (dx - this.pos.x) - C * this.vel.x) * h;
      this.vel.y += (K * (dy - this.pos.y) - C * this.vel.y) * h;
      this.vel.z += (K * (dz - this.pos.z) - C * this.vel.z) * h;
      this.pos.x += this.vel.x * h;
      this.pos.y += this.vel.y * h;
      this.pos.z += this.vel.z * h;
      rem -= h;
    }
    if (this.pos.y < p.y + 2.2) this.pos.y = p.y + 2.2;

    const lx = p.x + fx * 9;
    const ly = p.y + 1.4;
    const lz = p.z + fz * 9;
    const kk = 1 - Math.exp(-9 * dt);
    this.look.x += (lx - this.look.x) * kk;
    this.look.y += (ly - this.look.y) * kk;
    this.look.z += (lz - this.look.z) * kk;

    this.fovKick = Math.max(0, this.fovKick - dt * 1.1);
    const boostF = Math.max(p.boost, this.fovKick);
    this.fov = damp(this.fov, 65 + 23 * boostF, 4, dt);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();

    this.shakeT += dt;
    const tr = this.trauma * this.trauma;
    const st = this.shakeT * 38;
    const sx = Math.sin(st * 1.3) * Math.sin(st * 0.7) * tr * 0.55;
    const sy2 = Math.sin(st * 1.7 + 1.0) * Math.sin(st * 0.9) * tr * 0.45;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);

    this.camera.position.set(this.pos.x + sx, this.pos.y + sy2, this.pos.z);
    this.camera.lookAt(this.look);
    const rollT = -this.driftBlend * 0.045 + Math.sin(st * 1.1) * tr * 0.04;
    this.roll = damp(this.roll, rollT, 8, dt);
    this.camera.rotateZ(this.roll);
    void time;
  }

  /** secousse seule (pendant le hitstop) */
  shakeOnly(dt: number) {
    this.shakeT += dt;
    const tr = this.trauma * this.trauma;
    const st = this.shakeT * 55;
    this.camera.position.set(
      this.pos.x + Math.sin(st * 1.3) * Math.sin(st * 0.7) * tr * 0.35,
      this.pos.y + Math.sin(st * 1.7) * tr * 0.3,
      this.pos.z,
    );
  }

  // ---------------------------------------------------------------- speed lines
  drawSpeedLines(intensity: number, t: number, tint: number) {
    const ctx = this.lctx;
    const w = this.lw;
    const h = this.lh;
    ctx.clearRect(0, 0, w, h);
    if (intensity < 0.03 || this.reducedMotion) return;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(cx, cy);
    const count = 54;
    const r = (tint >> 16) & 255;
    const g = (tint >> 8) & 255;
    const b = tint & 255;
    for (let i = 0; i < count; i++) {
      const seed = i * 12.9898;
      const ang = (Math.sin(seed) * 43758.5453) % 1;
      const a = Math.abs(ang) * Math.PI * 2;
      const ph = (Math.abs(Math.sin(seed * 1.7) * 9731.1) + t * (1.6 + (i % 5) * 0.35)) % 1;
      const r0 = maxR * (0.5 + 0.42 * ph);
      const len = maxR * (0.06 + 0.2 * intensity) * (0.5 + (i % 7) / 7);
      ctx.strokeStyle = `rgba(${r},${g},${b},${(0.55 * intensity * (0.3 + 0.7 * ph)).toFixed(3)})`;
      ctx.lineWidth = 1 + 2.2 * intensity;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
      ctx.stroke();
    }
  }

  // ---------------------------------------------------------------- émetteurs
  spark(x: number, y: number, z: number, tier: number, vx: number, vz: number) {
    const r = this.rng;
    const cols = [
      [0xffffff, 0xaaccff],
      [0x4aa8ff, 0x1030ff],
      [0xffa020, 0xff3a00],
      [0xc46bff, 0x6a00ff],
    ][tier];
    const n = tier >= 3 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      this.add.emit(x, y, z, vx * -0.2 + r.range(-3, 3), r.range(1.5, 5.5), vz * -0.2 + r.range(-3, 3), r.range(0.18, 0.42), tier >= 3 ? 0.7 : 0.45, 0.05, cols[0], cols[1], 14, 1.2, tier >= 3 ? 1 : 0, 1);
    }
  }

  snowTrack(x: number, y: number, z: number, vx: number, vz: number) {
    const r = this.rng;
    this.norm.emit(x, y + 0.04, z, vx * -0.05 + r.range(-0.4, 0.4), 0.2, vz * -0.05 + r.range(-0.4, 0.4), r.range(0.9, 1.4), 0.35, 0.95, 0xf2f8ff, 0xa8c0e8, 0, 0.8, 0, 0.35);
  }

  driftRibbon(x: number, y: number, z: number, vx: number, vz: number, tier: number, baseTint = 0xffffff) {
    const r = this.rng;
    const cols = [
      [baseTint, 0xaaccff],
      [0x4aa8ff, 0x1030ff],
      [0xffa020, 0xff3a00],
      [0xc46bff, 0x6a00ff],
    ][Math.max(0, Math.min(3, tier))];
    this.add.emit(x, y + 0.1, z, vx * -0.15 + r.range(-0.8, 0.8), r.range(0.6, 2.0), vz * -0.15 + r.range(-0.8, 0.8), r.range(0.35, 0.6), 0.75, 0.25, cols[0], cols[1], 4, 1.0, 0, 0.85);
  }

  firework(x: number, y: number, z: number, colors: number[] = [0xffd34d, 0xff5a8a, 0x70f0ff, 0xffffff]) {
    const r = this.rng;
    for (let k = 0; k < 3; k++) {
      const col = colors[k % colors.length];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + k * 0.7;
        const e = r.range(0.2, 0.9);
        const s = r.range(6, 11);
        this.add.emit(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 2, Math.sin(a) * Math.cos(e) * s, r.range(0.5, 0.9), 0.55, 0.05, col, 0xff8a00, 9, 1.1, 1, 1);
      }
    }
  }

  snowSpray(x: number, y: number, z: number, vx: number, vz: number) {
    const r = this.rng;
    this.norm.emit(x, y + 0.1, z, vx * -0.12 + r.range(-2.5, 2.5), r.range(1, 3.2), vz * -0.12 + r.range(-2.5, 2.5), r.range(0.35, 0.7), 0.5, 1.4, 0xdce9ff, 0x90a8d0, 6, 1.5, 0, 0.55);
  }

  exhaust(x: number, y: number, z: number, vx: number, vy: number, vz: number, boost: number, tint = 0x66f8ff) {
    const r = this.rng;
    const col0 = boost > 0.2 ? 0xffffff : tint;
    const col1 = boost > 0.2 ? 0x0070ff : 0x102040;
    this.add.emit(x, y, z, vx + r.range(-0.6, 0.6), vy + r.range(-0.6, 0.6), vz + r.range(-0.6, 0.6), 0.28 + boost * 0.2, 0.55 + boost * 0.4, 0.05, col0, col1, 0, 1.5, 0, 0.9);
  }

  smoke(x: number, y: number, z: number, dark: boolean, scale = 1) {
    const r = this.rng;
    this.norm.emit(x + r.range(-0.2, 0.2), y, z + r.range(-0.2, 0.2), r.range(-0.5, 0.9), r.range(2.2, 3.6), r.range(-0.5, 0.5), r.range(1.6, 2.6), 0.9 * scale, 3.4 * scale, dark ? 0x1a1a22 : 0xf4f8ff, dark ? 0x0a0a10 : 0xaab8d8, -0.3, 0.5, 0, dark ? 0.75 : 0.5);
  }

  ember(x: number, y: number, z: number) {
    const r = this.rng;
    this.add.emit(x + r.range(-0.4, 0.4), y, z + r.range(-0.4, 0.4), r.range(-1, 1), r.range(3, 6), r.range(-1, 1), r.range(0.5, 1.0), 0.28, 0.05, 0xffa030, 0xff2000, 0, 0.3, 0, 1);
  }

  sparkle(x: number, y: number, z: number, col = 0xffe070) {
    const r = this.rng;
    this.add.emit(x + r.range(-0.7, 0.7), y, z + r.range(-0.7, 0.7), r.range(-0.4, 0.4), r.range(2, 5), r.range(-0.4, 0.4), r.range(0.8, 1.5), 0.55, 0.05, col, 0xff9a00, 0, 0.4, 1, 1);
  }

  stars(x: number, y: number, z: number, n: number, speed = 11) {
    const r = this.rng;
    const palette = [0xffe070, 0xffffff, 0xffb830, 0xff7ad9, 0x70f0ff];
    for (let i = 0; i < n; i++) {
      const a = r.range(0, Math.PI * 2);
      const e = r.range(0.2, 1.1);
      const s = r.range(speed * 0.5, speed);
      this.add.emit(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 3, Math.sin(a) * Math.cos(e) * s, r.range(0.7, 1.3), r.range(0.7, 1.3), 0.1, palette[i % palette.length], 0xff9a00, 12, 1.2, 1, 1);
    }
  }

  puff(x: number, y: number, z: number, n: number, color: number) {
    const r = this.rng;
    for (let i = 0; i < n; i++) {
      this.norm.emit(x, y, z, r.range(-4, 4), r.range(1, 5), r.range(-4, 4), r.range(0.4, 0.8), 0.6, 1.8, color, 0x8090b0, 8, 2, 0, 0.7);
    }
  }

  trail(x: number, y: number, z: number, color: number) {
    const r = this.rng;
    this.add.emit(x, y, z, r.range(-0.5, 0.5), r.range(-0.5, 0.5), r.range(-0.5, 0.5), 0.35, 0.55, 0.05, color, 0xff8a00, 0, 1, 1, 0.9);
  }

  ring(x: number, y: number, z: number, color: number, size: number, life = 0.6) {
    const rg = this.rings.find((q) => !q.active) ?? this.rings[0];
    rg.active = true;
    rg.age = 0;
    rg.life = life;
    rg.size = size;
    rg.mesh.visible = true;
    rg.mesh.position.set(x, y, z);
    (rg.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
  }

  debrisBurst(x: number, y: number, z: number, n: number, sx = 1) {
    const r = this.rng;
    let c = 0;
    for (const d of this.debris) {
      if (d.life > 0) continue;
      d.life = d.max = r.range(0.9, 1.5);
      d.size = r.range(0.2, 0.5) * sx;
      d.mesh.position.set(x + r.range(-0.5, 0.5), y + r.range(0, 1.5), z + r.range(-0.5, 0.5));
      d.vx = r.range(-8, 8);
      d.vy = r.range(5, 12);
      d.vz = r.range(-8, 8);
      d.wx = r.range(-9, 9);
      d.wy = r.range(-9, 9);
      d.mesh.scale.setScalar(d.size);
      d.mesh.visible = true;
      if (++c >= n) break;
    }
  }

  santaPop(x: number, y: number, z: number) {
    const s = this.santas.find((q) => !q.active) ?? this.santas[0];
    s.active = true;
    s.age = 0;
    s.x = x;
    s.y = y;
    s.z = z;
    s.group.visible = true;
  }

  grapple(active: boolean, fx = 0, fy = 0, fz = 0, tx = 0, ty = 0, tz = 0, time = 0) {
    this.beam.visible = active;
    if (!active) return;
    this.beamTmp.set(fx, fy, fz);
    this.beamDir.set(tx - fx, ty - fy, tz - fz);
    const len = this.beamDir.length();
    this.beam.position.set((fx + tx) / 2, (fy + ty) / 2, (fz + tz) / 2);
    this.beam.quaternion.setFromUnitVectors(this.up, this.beamDir.normalize());
    const w = 0.22 + 0.08 * Math.sin(time * 40);
    this.beam.scale.set(w, len, w);
  }

  // ---------------------------------------------------------------- mise à jour
  update(dt: number, viewH: number) {
    const scale = (viewH * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360);
    this.add.material.uniforms.uScale.value = scale;
    this.norm.material.uniforms.uScale.value = scale;
    this.add.update(dt);
    this.norm.update(dt);

    for (const d of this.debris) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }
      d.vy -= 28 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.wx * dt;
      d.mesh.rotation.y += d.wy * dt;
      d.mesh.scale.setScalar(d.size * clamp(d.life / (d.max * 0.4), 0, 1));
    }

    for (const s of this.santas) {
      if (!s.active) continue;
      s.age += dt;
      const t = s.age;
      const up = Math.sin(Math.min(t / 0.45, 1) * Math.PI * 0.5) * 2.4;
      const down = t > 1.0 ? ((t - 1.0) / 0.3) * 2.6 : 0;
      s.group.position.set(s.x, s.y - 1.2 + up - down, s.z);
      s.group.rotation.y = Math.sin(t * 6) * 0.25;
      s.armL.rotation.z = -2.5 + Math.sin(t * 18) * 0.5;
      s.armR.rotation.z = 2.5 - Math.sin(t * 18 + 1) * 0.5;
      s.armL.position.set(-0.55, 1.05, 0);
      s.armR.position.set(0.55, 1.05, 0);
      if (t > 1.3) {
        s.active = false;
        s.group.visible = false;
      }
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.age += dt;
      const k = r.age / r.life;
      if (k >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const sc = r.size * (0.15 + 0.85 * (1 - Math.pow(1 - k, 3)));
      r.mesh.scale.set(sc, sc, sc);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
    }
  }
}
