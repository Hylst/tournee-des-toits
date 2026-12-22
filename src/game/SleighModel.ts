// ============================================================================
//  SleighModel : "Sleigh-Jet X1" 100 % procédural
// ============================================================================
import * as THREE from 'three';
import { Rng, clamp, damp, lerp, wrapPi } from './core';
import type { SleighState } from './SleighPhysicsEngine';
import type { SkinDef } from './cosmetics';

const TIER_COLORS = [0x00f0ff, 0x3a8cff, 0xff8a1a, 0xb46bff];

export class SleighModel {
  readonly group = new THREE.Group();
  readonly root = new THREE.Group();
  private tilt = new THREE.Group();
  private santa = new THREE.Group();
  private hatTip = new THREE.Group();
  private hat = new THREE.Group();
  private flames: { outer: THREE.Mesh; inner: THREE.Mesh }[] = [];
  private jets: THREE.Mesh[] = [];
  private rings: THREE.Mesh[] = [];
  private ringMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
  private aura: THREE.Mesh;
  private reindeer = new THREE.Group();
  private reindeerMat: THREE.MeshBasicMaterial;
  private harnessMat: THREE.LineBasicMaterial;
  private lanternGlow: THREE.Mesh;
  private feverVis = 0;
  private shadow: THREE.Mesh;
  private shadowMat: THREE.MeshBasicMaterial;
  readonly light: THREE.PointLight;
  private rollVis = 0;
  private leanVis = 0;
  private tmp = new THREE.Vector3();
  private lightCol = new THREE.Color(0x00f0ff);
  private whiteCol = new THREE.Color(0xffffff);
  private cyanCol = new THREE.Color(0x00f0ff);
  private hullMat!: THREE.MeshStandardMaterial;
  private trimMat!: THREE.MeshStandardMaterial;
  private lanternGlassMat!: THREE.MeshBasicMaterial;
  private lanternGlowMat!: THREE.MeshBasicMaterial;
  private sack!: THREE.Mesh;
  private sackGifts: THREE.Mesh[] = [];

  constructor(env: THREE.Texture | null) {
    const rng = new Rng(99);
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xe0281c, metalness: 0.6, roughness: 0.28, envMap: env, envMapIntensity: 1.3, emissive: 0x3a0500, emissiveIntensity: 0.5 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcf40, metalness: 0.9, roughness: 0.25, envMap: env, envMapIntensity: 1.4, emissive: 0x4a3000, emissiveIntensity: 0.5 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, metalness: 1.0, roughness: 0.12, envMap: env, envMapIntensity: 1.8 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x20252f, metalness: 0.8, roughness: 0.35, envMap: env, envMapIntensity: 1.0 });
    const redSuit = new THREE.MeshStandardMaterial({ color: 0xd81818, roughness: 0.7, emissive: 0x300000, emissiveIntensity: 0.5 });
    const whiteFur = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, emissive: 0x4a4a4a, emissiveIntensity: 0.5 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xffcfa8, roughness: 0.7, emissive: 0x401a10, emissiveIntensity: 0.4 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.5 });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.9, emissive: 0x2a1500, emissiveIntensity: 0.4 });

    // ---------------- coque
    const sh = new THREE.Shape();
    sh.moveTo(-1.8, 0.25);
    sh.lineTo(1.0, 0.12);
    sh.quadraticCurveTo(1.95, 0.15, 2.05, 0.85);
    sh.quadraticCurveTo(1.85, 1.0, 1.3, 0.9);
    sh.lineTo(-0.5, 1.0);
    sh.quadraticCurveTo(-1.5, 1.1, -1.85, 1.6);
    sh.lineTo(-2.0, 1.55);
    sh.lineTo(-1.95, 0.5);
    sh.closePath();
    const hullGeo = new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 3, curveSegments: 12 });
    hullGeo.rotateY(Math.PI / 2);
    hullGeo.translate(-0.55, 0, 0);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    this.tilt.add(hull);

    // liserés dorés
    for (const sx of [-1, 1]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 3.5), goldMat);
      trim.position.set(sx * 0.67, 0.62, -0.1);
      this.tilt.add(trim);
      const trim2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 2.6), goldMat);
      trim2.position.set(sx * 0.67, 0.94, -0.3);
      this.tilt.add(trim2);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff6d0 }));
    nose.position.set(0, 0.85, -2.2);
    this.tilt.add(nose);

    // lanterne chaleureuse a l'avant
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0x2a1c10, metalness: 0.6, roughness: 0.4 });
    const lanternGlass = new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false });
    const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 6), lanternMat);
    lanternPost.position.set(0.62, 1.05, -1.55);
    lanternPost.rotation.x = 0.35;
    const lanternBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.22), lanternGlass);
    lanternBox.position.set(0.62, 1.38, -1.7);
    this.lanternGlow = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lanternGlow.position.copy(lanternBox.position);
    this.tilt.add(lanternPost, lanternBox, this.lanternGlow);
    this.hullMat = hullMat;
    this.trimMat = goldMat;
    this.lanternGlassMat = lanternGlass;
    this.lanternGlowMat = this.lanternGlow.material as THREE.MeshBasicMaterial;

    // ---------------- patins chromés recourbés
    for (const sx of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.55, -0.12, 1.95),
        new THREE.Vector3(sx * 0.55, -0.12, 0.5),
        new THREE.Vector3(sx * 0.55, -0.12, -1.2),
        new THREE.Vector3(sx * 0.55, -0.02, -1.95),
        new THREE.Vector3(sx * 0.55, 0.45, -2.35),
        new THREE.Vector3(sx * 0.52, 0.85, -2.3),
      ]);
      const runner = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.07, 8, false), chromeMat);
      this.tilt.add(runner);
      for (const z of [0.9, -0.8]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 6), chromeMat);
        strut.position.set(sx * 0.55, 0.12, z);
        this.tilt.add(strut);
      }
    }

    // ---------------- Père Noël
    this.santa.position.set(0, 1.0, 0.3);
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), redSuit);
    body.scale.set(0.5, 0.6, 0.46);
    body.position.y = 0.55;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.06, 6, 16), blackMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.5;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), goldMat);
    buckle.position.set(0, 0.5, -0.46);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), skin);
    head.position.y = 1.2;
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), whiteFur);
    beard.scale.set(1, 1.1, 0.8);
    beard.position.set(0, 1.07, -0.13);
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.11, 0.1), visorMat);
    goggles.position.set(0, 1.25, -0.2);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 4, 14), blackMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.y = 1.25;
    // bonnet + pompon flottant
    this.hat.position.set(0, 1.36, 0.02);
    this.hat.rotation.x = 0.15;
    const hatBase = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.38, 10), redSuit);
    hatBase.position.y = 0.16;
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 6, 14), whiteFur);
    brim.rotation.x = Math.PI / 2;
    this.hatTip.position.set(0, 0.3, 0);
    const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 8), redSuit);
    tipCone.position.y = 0.19;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), whiteFur);
    pom.position.y = 0.42;
    this.hatTip.add(tipCone, pom);
    this.hat.add(hatBase, brim, this.hatTip);
    // bras + guidon
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.75, 6), redSuit);
      arm.position.set(sx * 0.42, 0.7, -0.38);
      arm.rotation.x = -1.15;
      arm.rotation.z = sx * 0.15;
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), whiteFur);
      glove.position.set(sx * 0.4, 0.5, -0.72);
      this.santa.add(arm, glove);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), chromeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.5, -0.72);
    this.santa.add(body, belt, buckle, head, beard, goggles, strap, this.hat, bar);
    this.tilt.add(this.santa);

    // ---------------- hotte débordante de cadeaux
    const sack = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), sackMat);
    sack.scale.set(0.78, 0.62, 0.85);
    sack.position.set(0, 1.35, 1.3);
    this.sack = sack;
    this.tilt.add(sack);
    for (let i = 0; i < 3; i++) {
      const gift = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.4, 0.44), i === 0 ? goldMat : i === 1 ? redSuit : sackMat);
      gift.position.set((i - 1) * 0.38, 1.86 + (i % 2) * 0.08, 1.16 + (i === 1 ? 0.12 : 0));
      gift.rotation.y = i * 0.5;
      this.tilt.add(gift);
      this.sackGifts.push(gift);
    }
    const palette = [0xd94d4d, 0x3a9d5d, 0xe8b33b, 0x3f7be0, 0xb04fd9, 0x40d0c0];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const r = i < 6 ? 0.55 : 0.2;
      const s = rng.range(0.34, 0.55);
      const col = palette[i % palette.length];
      const g = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, emissive: col, emissiveIntensity: 0.18 }));
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.04, s * 0.14, s * 1.04), goldMat);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(s * 0.14, s * 1.04, s * 1.04), goldMat);
      g.add(box, r1, r2);
      g.position.set(Math.cos(a) * r, 1.72 + (i < 6 ? rng.range(0, 0.15) : 0.3 + i * 0.03), 1.3 + Math.sin(a) * r * 0.9);
      g.rotation.set(rng.range(-0.4, 0.4), rng.range(0, 3), rng.range(-0.4, 0.4));
      this.tilt.add(g);
    }

    // ---------------- réacteurs arrière
    const engGeo = new THREE.CylinderGeometry(0.24, 0.3, 1.1, 14);
    engGeo.rotateX(Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.27, 0.05, 8, 20);
    const coneGeo = new THREE.ConeGeometry(1, 1, 12, 1, true);
    const outerMat = new THREE.MeshBasicMaterial({ color: 0x00c8ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xcffcff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const eng = new THREE.Mesh(engGeo, darkMat);
      eng.position.set(sx * 0.78, 0.62, 1.95);
      this.tilt.add(eng);
      const ring = new THREE.Mesh(ringGeo, this.ringMat);
      ring.position.set(sx * 0.78, 0.62, 2.52);
      this.tilt.add(ring);
      this.rings.push(ring);
      const outer = new THREE.Mesh(coneGeo, outerMat);
      outer.rotation.x = Math.PI / 2;
      const inner = new THREE.Mesh(coneGeo, innerMat);
      inner.rotation.x = Math.PI / 2;
      outer.position.set(sx * 0.78, 0.62, 3);
      inner.position.set(sx * 0.78, 0.62, 3);
      this.tilt.add(outer, inner);
      this.flames.push({ outer, inner });
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.9), hullMat);
      fin.position.set(sx * 0.98, 0.98, 1.75);
      fin.rotation.z = -sx * 0.35;
      this.tilt.add(fin);
      // propulseurs inférieurs (saut)
      const jet = new THREE.Mesh(coneGeo, outerMat);
      jet.rotation.x = Math.PI;
      jet.position.set(sx * 0.45, -0.3, 0.3);
      jet.visible = false;
      this.tilt.add(jet);
      this.jets.push(jet);
    }

    // aura d'invulnérabilité
    this.aura = new THREE.Mesh(new THREE.SphereGeometry(2.8, 18, 12), new THREE.MeshBasicMaterial({ color: 0xc46bff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.aura.position.set(0, 1.0, 0.1);
    this.aura.scale.set(0.8, 0.7, 1.3);
    this.aura.visible = false;
    this.tilt.add(this.aura);

    this.light = new THREE.PointLight(0x00f0ff, 16, 24, 2);
    this.light.position.set(0, 1.5, 0.5);
    this.tilt.add(this.light);

    // rennes spectraux du Mode Feerie (visibles seulement en Feerie)
    this.reindeerMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const deerGeo = new THREE.SphereGeometry(1, 10, 8);
    const mkDeer = (sx: number, sz: number) => {
      const d = new THREE.Group();
      const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, ax: number, ay: number, az: number, rx = 0, rz = 0) => {
        const m = new THREE.Mesh(geo, this.reindeerMat);
        m.position.set(x, y, z);
        m.scale.set(ax, ay, az);
        m.rotation.x = rx;
        m.rotation.z = rz;
        d.add(m);
        return m;
      };
      add(deerGeo, 0, 1.25, 0, 0.52, 0.48, 1.0);
      add(new THREE.CylinderGeometry(0.17, 0.24, 0.95, 6), 0, 1.72, -0.78, 1, 1, 1, -0.55);
      add(deerGeo, 0, 2.22, -1.08, 0.27, 0.3, 0.42);
      for (const lx of [-0.27, 0.27]) {
        for (const lz of [-0.55, 0.55]) add(new THREE.CylinderGeometry(0.06, 0.05, 0.95, 5), lx, 0.5, lz, 1, 1, 1);
        add(new THREE.CylinderGeometry(0.035, 0.05, 0.6, 5), lx * 0.55, 2.58, -1.02, 1, 1, 1, 0.25, lx > 0 ? -0.55 : 0.55);
        add(new THREE.CylinderGeometry(0.025, 0.035, 0.34, 4), lx * 0.9, 2.72, -1.12, 1, 1, 1, 0.1, lx > 0 ? -1.05 : 1.05);
      }
      add(deerGeo, 0, 1.55, 1.02, 0.16, 0.16, 0.22);
      d.position.set(sx, 0, sz);
      return d;
    };
    this.reindeer.add(mkDeer(-0.72, -4.5), mkDeer(0.72, -4.5), mkDeer(0, -6.2));
    const harnessGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.15, -2.1),
      new THREE.Vector3(-0.72, 1.55, -4.1),
      new THREE.Vector3(0, 1.9, -5.9),
      new THREE.Vector3(0.72, 1.55, -4.1),
      new THREE.Vector3(0, 1.15, -2.1),
    ]);
    this.harnessMat = new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const harness = new THREE.Line(harnessGeo, this.harnessMat);
    this.reindeer.add(harness);
    this.reindeer.visible = false;
    this.root.add(this.reindeer);

    this.tilt.position.y = 0.19;
    this.root.add(this.tilt);
    this.group.add(this.root);

    // ombre portée simplifiée
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.85)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
    const sg = new THREE.PlaneGeometry(4.2, 5.2);
    sg.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(sg, this.shadowMat);
    this.group.add(this.shadow);
  }

  /** Applique une livree de traineau (palette de materiaux, sans texture). */
  setSkin(def: SkinDef) {
    this.hullMat.color.setHex(def.hull);
    this.hullMat.emissive.setHex(def.hull);
    this.hullMat.emissiveIntensity = 0.22;
    this.trimMat.color.setHex(def.trim);
    this.trimMat.emissive.setHex(def.trim);
    this.trimMat.emissiveIntensity = 0.25;
    this.lanternGlassMat.color.setHex(def.lantern);
    this.lanternGlowMat.color.setHex(def.lantern);
  }

  /** interpolation de rendu + animations (réacteurs, Père Noël, tonneau, inclinaisons) */
  update(dt: number, t: number, alpha: number, s: SleighState, throttle: boolean, steer: number, boostFrac: number, fever = 0, delivered = 0) {
    const x = lerp(s.px, s.x, alpha);
    const y = lerp(s.py, s.y, alpha);
    const z = lerp(s.pz, s.z, alpha);
    const h = s.prevHeading + wrapPi(s.heading - s.prevHeading) * alpha;
    this.root.position.set(x, y, z);
    this.root.rotation.y = h;

    // roulis : terrain + lean + tonneau
    const leanT = s.drifting ? -s.driftDir * 0.28 : -steer * 0.14;
    this.leanVis = damp(this.leanVis, leanT, 9, dt);
    if (!s.grounded && s.roll > 0) this.rollVis = s.roll;
    else {
      this.rollVis = wrapPi(this.rollVis);
      this.rollVis = damp(this.rollVis, 0, 12, dt);
    }
    this.tilt.rotation.set(s.pitch, 0, s.terrainRoll + this.leanVis + this.rollVis);

    // Père Noël
    const spd = clamp(s.speed / 50, 0, 1);
    this.santa.rotation.z = -steer * 0.3 - (s.drifting ? s.driftDir * 0.25 : 0);
    this.santa.rotation.x = -0.1 - 0.3 * boostFrac;
    this.hat.rotation.x = 0.15 + 0.4 * spd;
    this.hatTip.rotation.x = 0.5 + 0.7 * spd + Math.sin(t * 15) * 0.14 * spd;
    this.hatTip.rotation.z = -steer * 0.5 * spd + Math.sin(t * 11) * 0.12 * spd;

    // flammes
    const thr = throttle ? 1 : 0.35;
    const len = 0.8 + 1.0 * thr + 3.2 * boostFrac + (s.afterburner ? 1.0 : 0);
    for (let i = 0; i < 2; i++) {
      const f = this.flames[i];
      const fl = len * (1 + 0.14 * Math.sin(t * 52 + i * 1.7));
      const w = 0.2 * (1 + 0.5 * boostFrac);
      f.outer.scale.set(w, fl, w);
      f.outer.position.z = 2.52 + fl / 2;
      f.inner.scale.set(w * 0.5, fl * 0.55, w * 0.5);
      f.inner.position.z = 2.52 + (fl * 0.55) / 2;
    }
    this.ringMat.color.lerpColors(this.cyanCol, this.whiteCol, clamp(boostFrac * 1.2, 0, 1));
    const jetOn = s.jumpJet > 0;
    for (const j of this.jets) {
      j.visible = jetOn;
      if (jetOn) j.scale.set(0.2, 1.2 + Math.sin(t * 60) * 0.25, 0.2);
      if (jetOn) j.position.y = -0.3 - 0.45;
    }

    // aura + clignotement post-grappin
    const inv = s.invuln > 0;
    this.aura.visible = inv;
    if (inv) {
      const k = 1 + 0.08 * Math.sin(t * 20);
      this.aura.scale.set(0.8 * k, 0.7 * k, 1.3 * k);
      (this.aura.material as THREE.MeshBasicMaterial).color.setHex(s.boostTier === 3 ? 0xc46bff : 0xffd34d);
    }
    this.tilt.visible = !(inv && s.boostTier !== 3 && Math.floor(t * 18) % 2 === 0 && s.invuln < 1.8);

    // lumière sous le traîneau (couleur du palier de drift)
    const tier = s.drifting ? s.driftTier : s.boostTimer > 0 ? s.boostTier : 0;
    this.lightCol.setHex(TIER_COLORS[tier]);
    this.light.color.lerp(this.lightCol, 1 - Math.exp(-12 * dt));
    this.light.intensity = 14 + 10 * boostFrac;

    // rennes spectraux et lanterne
    this.feverVis = damp(this.feverVis, clamp(fever, 0, 1), 4, dt);
    const showDeer = this.feverVis > 0.04;
    this.reindeer.visible = showDeer;
    if (showDeer) {
      this.reindeerMat.opacity = this.feverVis * 0.78;
      this.harnessMat.opacity = this.feverVis * 0.5;
      this.reindeer.position.y = Math.sin(t * 3.2) * 0.12;
      this.reindeer.position.z = Math.sin(t * 2.3) * 0.16;
    }
    this.lanternGlow.scale.setScalar(0.95 + 0.12 * Math.sin(t * 6.5) + 0.25 * this.feverVis + 0.16 * boostFrac);
    // la hotte se vide visiblement au fil des livraisons
    const load = clamp(1 - delivered / 14, 0.35, 1);
    this.sack.scale.set(0.78 * (0.72 + 0.28 * load), 0.62 * load, 0.85 * (0.72 + 0.28 * load));
    this.sack.position.y = 1.35 - (1 - load) * 0.2;
    for (let i = 0; i < this.sackGifts.length; i++) {
      this.sackGifts[i].visible = delivered < (i + 1) * 4;
    }

    // ombre
    const hh = y - s.groundY;
    this.shadow.position.set(x, s.groundY + 0.07, z);
    this.shadow.rotation.y = h;
    this.shadowMat.opacity = clamp(1 - hh / 16, 0, 0.7) * (s.rescue.active ? 0 : 1);
    this.root.updateMatrixWorld(true);
  }

  runnerWorld(side: number, out: THREE.Vector3) {
    this.tmp.set(side * 0.55, -0.1, 0.9);
    out.copy(this.tmp);
    this.tilt.localToWorld(out);
  }
  nozzleWorld(side: number, out: THREE.Vector3) {
    this.tmp.set(side * 0.78, 0.62, 2.7);
    out.copy(this.tmp);
    this.tilt.localToWorld(out);
  }
  santaHeadWorld(out: THREE.Vector3) {
    this.tmp.set(0, 2.4, 0.3);
    out.copy(this.tmp);
    this.tilt.localToWorld(out);
  }
}
