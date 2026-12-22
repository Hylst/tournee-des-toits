// ============================================================================
//  CityViews : toutes les vues 3D procédurales de la ville (aucun asset externe)
// ============================================================================
import * as THREE from 'three';
import { GROUND_Y, Rng, slabTopY, type ChimneyData, type ChimneyType, type District, type Garland, type MailboxData, type ObstacleKind, type Slab, type StarData, type StarKind } from './core';

export const FOG_HEX = 0x10224a;
export const FOG_DENSITY = 0.0032;
export const GARLAND_POINTS = 26;

const hexVec = (h: number) => new THREE.Vector3(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);

// ---------------------------------------------------------------- Shaders
const FACADE_VERT = /* glsl */ `
varying vec3 vW;
varying vec3 vN;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FACADE_FRAG = /* glsl */ `
uniform vec3 uFog;
uniform float uFogD;
uniform float uTime;
uniform vec3 uWallA;
uniform vec3 uWallB;
uniform vec3 uWinA;
uniform vec3 uWinB;
uniform float uLit;
varying vec3 vW;
varying vec3 vN;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 n = normalize(vN);
  vec3 col;
  if (n.y > 0.5) {
    col = vec3(0.40, 0.50, 0.70);
  } else {
    vec2 uv = abs(n.x) > abs(n.z) ? vec2(vW.z, vW.y) : vec2(vW.x, vW.y);
    vec2 cell = vec2(3.4, 3.8);
    vec2 id = floor(uv / cell);
    vec2 f = fract(uv / cell);
    float salt = floor(vW.x * 0.071) + floor(vW.z * 0.053) * 3.0;
    float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.22, f.y) * step(f.y, 0.78);
    float r = h21(id + salt * 13.1 + sign(n.x + n.z) * 7.0);
    float lit = step(uLit, r);
    float tintR = h21(vec2(salt, 3.3));
    vec3 wallBase = mix(uWallA, uWallB, tintR);
    float shade = 0.6 + 0.5 * max(dot(n, normalize(vec3(-0.4, 0.3, 0.6))), 0.0);
    vec3 wall = wallBase * shade;
    float tw = 0.88 + 0.12 * sin(uTime * 1.5 + r * 60.0);
    vec3 winCol = mix(uWinA, uWinB, h21(id + 4.7)) * (0.75 + 0.5 * r) * tw;
    col = mix(wall, mix(wallBase * 0.5, winCol, lit), win);
    col += vec3(0.8, 0.5, 0.2) * 0.09 * (1.0 - smoothstep(-56.0, -30.0, vW.y));
  }
  float d = length(vW - cameraPosition);
  float fogF = 1.0 - exp(-uFogD * uFogD * d * d);
  col = mix(col, uFog, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}`;

const GARLAND_VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aPhase;
uniform float uTime;
uniform float uFever;
uniform float uScale;
varying vec3 vC;
void main(){
  float pulse = 0.72 + 0.28 * sin(uTime * 3.0 + aPhase);
  float beat = pow(0.5 + 0.5 * sin(uTime * 10.0 - aPhase * 1.5), 3.0);
  float inten = mix(pulse, 0.45 + 1.15 * beat, uFever);
  vC = aColor * inten;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float sz = (1.5 + 1.0 * uFever * beat) * uScale / max(0.5, -mv.z);
  gl_PointSize = min(sz, 90.0);
}`;
const GARLAND_FRAG = /* glsl */ `
varying vec3 vC;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float glow = (1.0 - smoothstep(0.0, 0.5, d));
  float core = (1.0 - smoothstep(0.0, 0.16, d));
  vec3 col = vC * glow * glow * 1.4 + vec3(1.0) * core * 0.7;
  gl_FragColor = vec4(col, glow);
}`;

// ---------------------------------------------------------------- Assets partagés
export class CityAssets {
  readonly facadeMat: THREE.ShaderMaterial;
  readonly facadeMats: Record<District, THREE.ShaderMaterial>;
  readonly garlandMat: THREE.ShaderMaterial;
  readonly snowMat = new THREE.MeshStandardMaterial({ color: 0xd6e6ff, roughness: 0.85, metalness: 0.0, emissive: 0x0a1a38, emissiveIntensity: 0.6 });
  readonly iceMat = new THREE.MeshPhysicalMaterial({
    color: 0x5fc8ff,
    emissive: 0x1166aa,
    emissiveIntensity: 0.55,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });
  readonly iceEdgeMat = new THREE.LineBasicMaterial({ color: 0x9ff3ff });
  readonly blackMat = new THREE.MeshBasicMaterial({ color: 0x05070d });
  readonly cableMat = new THREE.LineBasicMaterial({ color: 0x3a4a60 });
  readonly poleMat = new THREE.MeshStandardMaterial({ color: 0x59657a, roughness: 0.6, metalness: 0.6 });
  readonly doneMat = new THREE.MeshBasicMaterial({ color: 0x50ff8a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  readonly flameMats: THREE.MeshBasicMaterial[] = [
    new THREE.MeshBasicMaterial({ color: 0xff3a1a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
  ];
  readonly beamMat: THREE.MeshBasicMaterial;
  readonly chimneyMats: Record<ChimneyType, THREE.MeshStandardMaterial> = {
    classic: new THREE.MeshStandardMaterial({ color: 0x8a4a38, roughness: 0.85, emissive: 0x1a0a06, emissiveIntensity: 0.6 }),
    burning: new THREE.MeshStandardMaterial({ color: 0x5a3028, roughness: 0.9, emissive: 0x2a0a00, emissiveIntensity: 0.8 }),
    vip: new THREE.MeshStandardMaterial({ color: 0xffc83a, roughness: 0.28, metalness: 0.85, emissive: 0x6a4400, emissiveIntensity: 0.8 }),
    giant: new THREE.MeshStandardMaterial({ color: 0x6a5560, roughness: 0.8, emissive: 0x150a14, emissiveIntensity: 0.6 }),
  };
  readonly mats = {
    black: new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.6 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xff8a1a, roughness: 0.5, emissive: 0x552200, emissiveIntensity: 0.5 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.5, emissive: 0x330000, emissiveIntensity: 0.5 }),
    ac: new THREE.MeshStandardMaterial({ color: 0x7d8da3, roughness: 0.55, metalness: 0.4 }),
    acDark: new THREE.MeshStandardMaterial({ color: 0x2b3340, roughness: 0.7, metalness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fe6ff, emissive: 0xffcf66, emissiveIntensity: 0.55, transparent: true, opacity: 0.55, roughness: 0.1 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x3a465a, roughness: 0.5, metalness: 0.6 }),
    beacon: new THREE.MeshBasicMaterial({ color: 0xff3030 }),
    boxes: [0xd94d4d, 0x3a9d5d, 0xe8b33b, 0x3f7be0, 0xb04fd9].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, emissive: c, emissiveIntensity: 0.12 }),
    ),
    ribbon: new THREE.MeshStandardMaterial({ color: 0xffd34d, metalness: 0.7, roughness: 0.3 }),
  };

  readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  readonly cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
  readonly cylOpen = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
  readonly sphere = new THREE.SphereGeometry(1, 14, 10);
  readonly cone = new THREE.ConeGeometry(1, 1, 8);
  readonly circleUp: THREE.CircleGeometry;
  readonly wedge: THREE.BufferGeometry;
  readonly wedgeEdges: THREE.EdgesGeometry;
  readonly beamTex: THREE.CanvasTexture;

  constructor() {
    const mkFacade = (wallA: number[], wallB: number[], winA: number[], winB: number[], lit: number) =>
      new THREE.ShaderMaterial({
        vertexShader: FACADE_VERT,
        fragmentShader: FACADE_FRAG,
        uniforms: {
          uFog: { value: hexVec(FOG_HEX) },
          uFogD: { value: FOG_DENSITY },
          uTime: { value: 0 },
          uWallA: { value: new THREE.Vector3(wallA[0], wallA[1], wallA[2]) },
          uWallB: { value: new THREE.Vector3(wallB[0], wallB[1], wallB[2]) },
          uWinA: { value: new THREE.Vector3(winA[0], winA[1], winA[2]) },
          uWinB: { value: new THREE.Vector3(winB[0], winB[1], winB[2]) },
          uLit: { value: lit },
        },
      });
    this.facadeMats = {
      marche: mkFacade([0.2, 0.09, 0.06], [0.34, 0.16, 0.08], [1.0, 0.78, 0.38], [1.0, 0.55, 0.25], 0.52),
      vieille: mkFacade([0.09, 0.1, 0.15], [0.16, 0.15, 0.2], [1.0, 0.72, 0.35], [1.0, 0.45, 0.3], 0.44),
      quais: mkFacade([0.05, 0.1, 0.17], [0.09, 0.16, 0.23], [1.0, 0.86, 0.55], [0.62, 0.84, 1.0], 0.34),
    };
    this.facadeMat = this.facadeMats.marche;
    this.garlandMat = new THREE.ShaderMaterial({
      vertexShader: GARLAND_VERT,
      fragmentShader: GARLAND_FRAG,
      uniforms: { uTime: { value: 0 }, uFever: { value: 0 }, uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.circleUp = new THREE.CircleGeometry(1, 18);
    this.circleUp.rotateX(-Math.PI / 2);

    // Coin de glace unitaire : pointe haute à z=0, base basse à z=1
    const p = [
      -0.5, 0, 0, -0.5, 0, 1, -0.5, 1, 0,
      0.5, 0, 0, 0.5, 1, 0, 0.5, 0, 1,
      -0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 0, 0.5, 1, 0, 0.5, 0, 0,
      -0.5, 1, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5, 1, 0, 0.5, 0, 1, 0.5, 1, 0,
      -0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1,
    ];
    this.wedge = new THREE.BufferGeometry();
    this.wedge.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.wedge.computeVertexNormals();
    this.wedgeEdges = new THREE.EdgesGeometry(this.wedge, 20);

    const cv = document.createElement('canvas');
    cv.width = 8;
    cv.height = 64;
    const g = cv.getContext('2d') as CanvasRenderingContext2D;
    const grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(255,214,90,0)');
    grad.addColorStop(1, 'rgba(255,214,90,0.9)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 8, 64);
    this.beamTex = new THREE.CanvasTexture(cv);
    this.beamMat = new THREE.MeshBasicMaterial({
      map: this.beamTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0.6,
    });
  }

  update(time: number, fever: number, viewH: number, fovDeg: number) {
    for (const mat of Object.values(this.facadeMats)) mat.uniforms.uTime.value = time;
    this.garlandMat.uniforms.uTime.value = time;
    this.garlandMat.uniforms.uFever.value = fever;
    this.garlandMat.uniforms.uScale.value = (viewH * 0.5) / Math.tan((fovDeg * Math.PI) / 360);
  }
}

// ---------------------------------------------------------------- Dalle de toit déformable (pool)
export class SlabView {
  readonly group = new THREE.Group();
  private geo: THREE.BoxGeometry;
  private base: Float32Array;
  private mesh: THREE.Mesh;
  private parapets: THREE.Mesh[] = [];
  private ramp: THREE.Mesh;
  private rampEdges: THREE.LineSegments;
  private rim: THREE.Mesh[] = [];
  private rimMats: THREE.MeshBasicMaterial[] = [];
  private a: CityAssets;

  constructor(a: CityAssets) {
    this.a = a;
    this.geo = new THREE.BoxGeometry(1, 1, 1, 1, 1, 12);
    this.base = ((this.geo.attributes.position as THREE.BufferAttribute).array as Float32Array).slice();
    this.mesh = new THREE.Mesh(this.geo, [a.facadeMats.marche, a.facadeMats.marche, a.snowMat, a.facadeMats.marche, a.facadeMats.marche, a.facadeMats.marche]);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    for (let i = 0; i < 2; i++) {
      const p = new THREE.Mesh(a.unitBox, a.snowMat);
      p.frustumCulled = false;
      this.parapets.push(p);
      this.group.add(p);
    }
    // liserés néon de bord de toit (avant / arrière)
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffc46b : 0xff5a4a });
      this.rimMats.push(mat);
      const r = new THREE.Mesh(a.unitBox, mat);
      r.frustumCulled = false;
      this.rim.push(r);
      this.group.add(r);
    }
    this.ramp = new THREE.Mesh(a.wedge, a.iceMat);
    this.ramp.frustumCulled = false;
    this.rampEdges = new THREE.LineSegments(a.wedgeEdges, a.iceEdgeMat);
    this.rampEdges.frustumCulled = false;
    this.group.add(this.ramp, this.rampEdges);
  }

  configure(s: Slab, district: District = 'marche') {
    const fm = this.a.facadeMats[district];
    this.mesh.material = [fm, fm, this.a.snowMat, fm, fm, fm];
    const rimCols: Record<District, [number, number]> = { marche: [0xffc46b, 0xff5a4a], vieille: [0xffb060, 0x9a7bff], quais: [0x8fe8ff, 0xffd08a] };
    this.rimMats[0].color.setHex(rimCols[district][0]);
    this.rimMats[1].color.setHex(rimCols[district][1]);
    const pos = this.geo.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const bottom = GROUND_Y - 2;
    for (let i = 0; i < pos.count; i++) {
      const ux = this.base[i * 3];
      const uy = this.base[i * 3 + 1];
      const uz = this.base[i * 3 + 2];
      const x = ux > 0 ? s.maxX : s.minX;
      const z = s.minZ + (uz + 0.5) * (s.maxZ - s.minZ);
      arr[i * 3] = x;
      arr[i * 3 + 1] = uy > 0 ? slabTopY(s, x, z) : bottom;
      arr[i * 3 + 2] = z;
    }
    pos.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
    this.geo.computeBoundingBox();

    const len = s.maxZ - s.minZ;
    const midZ = (s.maxZ + s.minZ) / 2;
    for (let i = 0; i < 2; i++) {
      const p = this.parapets[i];
      p.visible = s.walls;
      if (s.walls) {
        const x = i === 0 ? s.minX + 0.3 : s.maxX - 0.3;
        p.position.set(x, s.y + 0.45, midZ);
        p.scale.set(0.6, 0.9, len);
      }
    }
    // néons avant/arrière
    const w = s.maxX - s.minX;
    const cx = (s.maxX + s.minX) / 2;
    const rf = this.rim[0];
    rf.position.set(cx, s.y + 0.06, s.minZ + 0.2);
    rf.scale.set(w, 0.12, 0.35);
    const rb = this.rim[1];
    rb.position.set(cx, s.y + 0.06, s.maxZ - 0.2);
    rb.scale.set(w, 0.12, 0.35);

    const r = s.ramp;
    this.ramp.visible = this.rampEdges.visible = !!r;
    if (r) {
      const px = (r.minX + r.maxX) / 2;
      this.ramp.position.set(px, s.y, s.minZ);
      this.ramp.scale.set(r.maxX - r.minX, r.height, r.length);
      this.rampEdges.position.copy(this.ramp.position);
      this.rampEdges.scale.copy(this.ramp.scale);
    }
  }
}

// ---------------------------------------------------------------- Obstacles
export function makeObstacleView(kind: ObstacleKind, a: CityAssets): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    g.add(m);
    return m;
  };
  switch (kind) {
    case 'snowman': {
      add(a.sphere, a.snowMat, 0, 0.85, 0, 0.85, 0.85, 0.85);
      add(a.sphere, a.snowMat, 0, 1.95, 0, 0.62, 0.62, 0.62);
      add(a.sphere, a.snowMat, 0, 2.78, 0, 0.45, 0.45, 0.45);
      const nose = add(a.cone, a.mats.orange, 0, 2.78, -0.5, 0.09, 0.5, 0.09);
      nose.rotation.x = -Math.PI / 2;
      add(a.cyl, a.mats.black, 0, 3.28, 0, 0.34, 0.4, 0.34);
      add(a.cyl, a.mats.black, 0, 3.08, 0, 0.5, 0.06, 0.5);
      add(a.sphere, a.mats.black, -0.16, 2.88, -0.37, 0.05, 0.05, 0.05);
      add(a.sphere, a.mats.black, 0.16, 2.88, -0.37, 0.05, 0.05, 0.05);
      const scarf = add(new THREE.TorusGeometry(0.42, 0.1, 6, 12), a.mats.red, 0, 2.38, 0, 1, 1, 1);
      scarf.rotation.x = Math.PI / 2;
      break;
    }
    case 'boxes': {
      add(a.unitBox, a.mats.boxes[0], 0, 0.6, 0, 1.8, 1.2, 1.8);
      add(a.unitBox, a.mats.boxes[2], 0.1, 1.5, 0.05, 1.3, 0.9, 1.3);
      add(a.unitBox, a.mats.boxes[3], -0.1, 2.15, 0, 0.9, 0.7, 0.9);
      add(a.unitBox, a.mats.ribbon, 0, 0.6, 0, 1.84, 1.24, 0.22);
      add(a.unitBox, a.mats.ribbon, 0.1, 1.5, 0.05, 0.2, 0.94, 1.34);
      break;
    }
    case 'antenna': {
      add(a.cyl, a.mats.frame, 0, 2.75, 0, 0.08, 5.5, 0.08);
      add(a.unitBox, a.mats.frame, 0, 4.2, 0, 1.6, 0.07, 0.07);
      add(a.unitBox, a.mats.frame, 0, 3.4, 0, 1.1, 0.07, 0.07);
      add(a.sphere, a.mats.beacon, 0, 5.55, 0, 0.16, 0.16, 0.16);
      break;
    }
    case 'ac': {
      add(a.unitBox, a.mats.ac, 0, 0.85, 0, 3.2, 1.7, 2.4);
      add(a.unitBox, a.snowMat, 0, 1.75, 0, 3.3, 0.18, 2.5);
      add(a.cyl, a.mats.acDark, 0, 1.68, 0, 0.8, 0.08, 0.8);
      for (let i = 0; i < 4; i++) add(a.unitBox, a.mats.acDark, 0, 0.35 + i * 0.28, -1.21, 2.6, 0.08, 0.04);
      break;
    }
    case 'skylight': {
      add(a.unitBox, a.mats.frame, 0, 0.18, 0, 4.4, 0.36, 3.2);
      add(a.unitBox, a.mats.glass, 0, 0.72, 0, 4.0, 0.76, 2.8);
      add(a.unitBox, a.mats.frame, 0, 0.72, 0, 0.12, 0.8, 2.9);
      add(a.unitBox, a.snowMat, 0, 1.14, 0, 4.1, 0.1, 2.9);
      break;
    }
    default:
      break;
  }
  g.visible = false;
  return g;
}

// ---------------------------------------------------------------- Cheminées
export class ChimneyView {
  readonly group = new THREE.Group();
  private body: THREE.Mesh;
  private cap: THREE.Mesh;
  private hole1: THREE.Mesh;
  private hole2: THREE.Mesh;
  private beam: THREE.Mesh;
  private done: THREE.Mesh;
  private flames: THREE.Mesh[] = [];
  private expressBeam: THREE.Mesh;
  private expressMat: THREE.MeshBasicMaterial;
  private roofGlow: THREE.Mesh;
  private roofGlowMat: THREE.MeshBasicMaterial;
  private giant = false;
  private h = 3;

  constructor(private a: CityAssets) {
    this.body = new THREE.Mesh(a.unitBox, a.chimneyMats.classic);
    this.cap = new THREE.Mesh(a.unitBox, a.snowMat);
    this.hole1 = new THREE.Mesh(a.circleUp, a.blackMat);
    this.hole2 = new THREE.Mesh(a.circleUp, a.blackMat);
    this.beam = new THREE.Mesh(a.cylOpen, a.beamMat);
    this.beam.scale.set(1.0, 70, 1.0);
    this.expressMat = new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.expressBeam = new THREE.Mesh(a.cylOpen, this.expressMat);
    this.expressBeam.visible = false;
    this.roofGlowMat = new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.roofGlow = new THREE.Mesh(a.circleUp, this.roofGlowMat);
    this.roofGlow.position.y = 0.05;
    this.done = new THREE.Mesh(a.circleUp, a.doneMat);
    this.group.add(this.body, this.cap, this.hole1, this.hole2, this.beam, this.expressBeam, this.roofGlow, this.done);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(a.cone, a.flameMats[i % 2]);
      this.flames.push(f);
      this.group.add(f);
    }
  }

  configure(c: ChimneyData) {
    this.giant = c.type === 'giant';
    this.h = c.h;
    const g = this.group;
    g.position.set(c.x, c.y, c.z);
    this.body.scale.set(c.hw * 2, c.h, c.hd * 2);
    this.body.position.y = c.h / 2;
    this.cap.scale.set(c.hw * 2 + 0.4, 0.32, c.hd * 2 + 0.4);
    this.cap.position.y = c.h + 0.16;
    const hy = c.h + 0.34;
    this.hole1.position.set(this.giant ? -1.1 : 0, hy, 0);
    this.hole1.scale.set(this.giant ? 0.62 : 0.55, 1, this.giant ? 0.62 : 0.55);
    this.hole2.position.set(1.1, hy, 0);
    this.hole2.scale.set(0.62, 1, 0.62);
    this.hole2.visible = this.giant;
    this.done.position.set(0, hy + 0.04, 0);
    this.done.scale.set(c.hw * 0.9, 1, c.hd * 0.9);
    this.beam.position.set(0, hy + 35, 0);
    this.roofGlow.scale.set(c.hw * 3.4, 1, c.hd * 3.4);
    this.body.material = this.a.chimneyMats[c.type];
    this.flames.forEach((f, i) => {
      f.position.set((i - 1) * (c.hw * 0.55), hy + 0.6, (i % 2 === 0 ? 0.15 : -0.15) * c.hd);
    });
  }

  animate(c: ChimneyData, t: number) {
    this.body.material = this.a.chimneyMats[c.type];
    this.beam.visible = c.type === 'vip' && !c.done;
    if (this.beam.visible) {
      const s = 1.0 + 0.12 * Math.sin(t * 5 + c.phase);
      this.beam.scale.x = s;
      this.beam.scale.z = s;
    }
    this.done.visible = c.done;
    this.roofGlow.visible = !c.done;
    if (!c.done) {
      this.roofGlowMat.color.setHex(c.express ? 0xffd34d : c.type === 'vip' ? 0xffe08a : c.burning ? 0xff7a30 : 0xffb45a);
      this.roofGlowMat.opacity = 0.12 + 0.05 * Math.sin(t * 2.4 + c.phase) + (c.express ? 0.08 : 0);
    }
    this.expressBeam.visible = c.express && !c.done;
    if (this.expressBeam.visible) {
      const k = 0.5 + 0.5 * Math.sin(t * 8 + c.phase);
      const w = 1.2 + 0.7 * k;
      this.expressBeam.scale.set(w, 16, w);
      this.expressBeam.position.set(0, c.h + 0.4 + 8, 0);
      this.expressMat.opacity = 0.28 + 0.32 * k;
    }
    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      f.visible = c.burning;
      if (c.burning) {
        const k = 0.8 + 0.5 * Math.sin(t * 17 + i * 2.1 + c.phase) * Math.sin(t * 9 + i);
        f.scale.set(0.42, 1.5 * k, 0.42);
        f.position.y = this.h + 0.34 + 0.6 * k;
      }
    }
  }
}

// ---------------------------------------------------------------- Etoiles de Noel
export class StarView {
  readonly group = new THREE.Group();
  private star: THREE.Mesh;
  private halo: THREE.Mesh;
  private mat: THREE.MeshStandardMaterial;
  private haloMat: THREE.MeshBasicMaterial;
  private kind: StarKind = 'star';

  constructor(a: CityAssets) {
    const shape = new THREE.Shape();
    const spikes = 5;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 0.62 : 0.27;
      const ang = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
    geo.center();
    this.mat = new THREE.MeshStandardMaterial({ color: 0xfff2a8, emissive: 0xffcf40, emissiveIntensity: 1.7, roughness: 0.25, metalness: 0.5 });
    this.star = new THREE.Mesh(geo, this.mat);
    this.haloMat = new THREE.MeshBasicMaterial({ color: 0xffd970, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
    this.halo = new THREE.Mesh(a.sphere, this.haloMat);
    this.halo.scale.setScalar(1.45);
    this.group.add(this.star, this.halo);
  }

  configure(st: StarData) {
    this.kind = st.kind;
    const gold = st.kind === 'gold';
    this.mat.color.setHex(gold ? 0xffc030 : 0xfff2a8);
    this.mat.emissive.setHex(gold ? 0xff8a00 : 0xffcf40);
    this.haloMat.color.setHex(gold ? 0xffa030 : 0xffd970);
    this.haloMat.opacity = gold ? 0.32 : 0.22;
    this.star.scale.setScalar(gold ? 1.28 : 1);
    this.group.position.set(st.x, st.y, st.z);
    this.group.visible = !st.collected;
  }

  animate(t: number, phase: number) {
    const bob = Math.sin(t * 2.4 + phase) * 0.18;
    this.star.rotation.y = t * 2 + phase;
    this.star.position.y = bob;
    this.halo.position.y = bob;
    const pulse = 1.3 + 0.25 * Math.sin(t * 4 + phase);
    this.halo.scale.setScalar(pulse * (this.kind === 'gold' ? 1.35 : 1));
  }
}

// ---------------------------------------------------------------- Boite aux lettres du Pere Noel
export class MailboxView {
  readonly group = new THREE.Group();
  private body: THREE.Mesh;
  private post: THREE.Mesh;
  private cap: THREE.Mesh;
  private slot: THREE.Mesh;
  private glow: THREE.Mesh;
  private doneRing: THREE.Mesh;

  constructor(a: CityAssets) {
    this.post = new THREE.Mesh(a.cyl, a.poleMat);
    this.post.scale.set(0.16, 1.55, 0.16);
    this.post.position.y = 0.78;
    this.body = new THREE.Mesh(a.unitBox, a.mats.red);
    this.body.scale.set(1.25, 0.95, 1.45);
    this.body.position.y = 1.95;
    this.cap = new THREE.Mesh(a.unitBox, a.snowMat);
    this.cap.scale.set(1.35, 0.2, 1.55);
    this.cap.position.y = 2.5;
    this.slot = new THREE.Mesh(a.unitBox, a.mats.ribbon);
    this.slot.scale.set(0.75, 0.12, 0.08);
    this.slot.position.set(0, 2.1, 0.74);
    this.glow = new THREE.Mesh(a.sphere, new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.glow.position.y = 2.05;
    this.glow.scale.setScalar(1.5);
    this.doneRing = new THREE.Mesh(a.circleUp, a.doneMat);
    this.doneRing.scale.set(1.5, 1, 1.5);
    this.doneRing.position.y = 0.08;
    this.group.add(this.post, this.body, this.cap, this.slot, this.glow, this.doneRing);
  }

  configure(m: MailboxData) {
    this.group.position.set(m.x, m.y, m.z);
    this.group.visible = true;
    this.doneRing.visible = false;
    this.glow.visible = !m.done;
  }

  animate(m: MailboxData, t: number) {
    this.doneRing.visible = m.done;
    this.glow.visible = !m.done;
    if (!m.done) {
      const pulse = 1.35 + 0.25 * Math.sin(t * 3.2 + m.phase);
      this.glow.scale.setScalar(pulse);
      (this.glow.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.08 * Math.sin(t * 3.2 + m.phase);
    }
  }
}

// ---------------------------------------------------------------- Guirlandes
export class GarlandView {
  readonly group = new THREE.Group();
  private posArr = new Float32Array(GARLAND_POINTS * 3);
  private geo = new THREE.BufferGeometry();
  private points: THREE.Points;
  private line: THREE.Line;
  private poleA: THREE.Mesh;
  private poleB: THREE.Mesh;
  private static palette = [
    [0.0, 0.94, 1.0],
    [1.0, 0.15, 0.22],
    [0.2, 1.0, 0.35],
    [1.0, 0.85, 0.3],
    [1.0, 0.3, 0.9],
  ];

  constructor(a: CityAssets) {
    const col = new Float32Array(GARLAND_POINTS * 3);
    const ph = new Float32Array(GARLAND_POINTS);
    for (let i = 0; i < GARLAND_POINTS; i++) {
      const c = GarlandView.palette[i % GarlandView.palette.length];
      col[i * 3] = c[0];
      col[i * 3 + 1] = c[1];
      col[i * 3 + 2] = c[2];
      ph[i] = i * 0.9;
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    this.geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    this.points = new THREE.Points(this.geo, a.garlandMat);
    this.points.frustumCulled = false;
    this.line = new THREE.Line(this.geo, a.cableMat);
    this.line.frustumCulled = false;
    this.poleA = new THREE.Mesh(a.cyl, a.poleMat);
    this.poleB = new THREE.Mesh(a.cyl, a.poleMat);
    this.poleA.frustumCulled = false;
    this.poleB.frustumCulled = false;
    this.group.add(this.line, this.points, this.poleA, this.poleB);
  }

  configure(g: Garland) {
    for (let i = 0; i < GARLAND_POINTS; i++) {
      this.posArr[i * 3] = g.pts[i].x;
      this.posArr[i * 3 + 1] = g.pts[i].y;
      this.posArr[i * 3 + 2] = g.pts[i].z;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.geo.computeBoundingSphere();
    const a = g.pts[0];
    const b = g.pts[GARLAND_POINTS - 1];
    const setPole = (m: THREE.Mesh, base: { x: number; y: number; z: number }, top: { x: number; y: number; z: number }) => {
      const h = Math.max(0.5, top.y - base.y);
      m.position.set(base.x, base.y + h / 2, base.z);
      m.scale.set(0.16, h, 0.16);
    };
    setPole(this.poleA, g.poleA, a);
    setPole(this.poleB, g.poleB, b);
  }
}

// ---------------------------------------------------------------- Immeubles de décor (pool)
export class SideBuilding {
  readonly mesh: THREE.Mesh;
  constructor(private a: CityAssets) {
    this.mesh = new THREE.Mesh(a.unitBox, a.facadeMats.marche);
    this.mesh.frustumCulled = false;
  }
  configure(x: number, topY: number, z: number, w: number, d: number, district: District = 'marche') {
    const h = topY - (GROUND_Y - 2);
    this.mesh.material = this.a.facadeMats[district];
    this.mesh.position.set(x, GROUND_Y - 2 + h / 2, z);
    this.mesh.scale.set(w, h, d);
  }
}

// ---------------------------------------------------------------- Decors de quartier (marche, beffroi, patinoire)
export class DistrictDecor {
  readonly group = new THREE.Group();
  private variants: Record<District, THREE.Group>;
  private wheel: THREE.Group | null = null;

  constructor(a: CityAssets) {
    const warm = new THREE.MeshBasicMaterial({ color: 0xffc46b, toneMapped: false });
    const bulb = new THREE.MeshBasicMaterial({ color: 0xffe2a0, toneMapped: false });
    const mk = () => {
      const g = new THREE.Group();
      g.visible = false;
      this.group.add(g);
      return g;
    };
    const marche = mk();
    const vieille = mk();
    const quais = mk();
    this.variants = { marche, vieille, quais };

    // --- Marche de Noel : chalets, etals et guirlandes de lumieres
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a2e1c, roughness: 0.8, emissive: 0x2a1206, emissiveIntensity: 0.45 });
    const awningA = new THREE.MeshStandardMaterial({ color: 0xb52a2a, roughness: 0.6, emissive: 0x3a0808, emissiveIntensity: 0.45 });
    const awningB = new THREE.MeshStandardMaterial({ color: 0x1f6b3a, roughness: 0.6, emissive: 0x082a12, emissiveIntensity: 0.45 });
    for (let i = 0; i < 4; i++) {
      const x = -45 + i * 30;
      const z = (i % 2 === 0 ? 1 : -1) * 15;
      const stall = new THREE.Group();
      const counter = new THREE.Mesh(a.unitBox, wood);
      counter.scale.set(7.5, 2.6, 4.2);
      counter.position.y = 1.3;
      const roof = new THREE.Mesh(a.unitBox, i % 2 === 0 ? awningA : awningB);
      roof.scale.set(8.4, 0.5, 5.2);
      roof.position.y = 3.1;
      const snow = new THREE.Mesh(a.unitBox, a.snowMat);
      snow.scale.set(8.5, 0.28, 5.3);
      snow.position.y = 3.45;
      const glow = new THREE.Mesh(a.unitBox, warm);
      glow.scale.set(6.6, 0.24, 0.3);
      glow.position.set(0, 2.3, 2.18);
      const goods = new THREE.Mesh(a.unitBox, i % 2 === 0 ? a.mats.ribbon : a.mats.red);
      goods.scale.set(2.2, 0.5, 1.2);
      goods.position.set((i - 1.5) * 1.2, 2.9, 0);
      stall.add(counter, roof, snow, glow, goods);
      stall.position.set(x, 0, z);
      marche.add(stall);
      for (let b = 0; b < 3; b++) {
        const lb = new THREE.Mesh(a.sphere, bulb);
        lb.scale.setScalar(0.34);
        lb.position.set(x - 2.5 + b * 2.5, 4.05, z + 2.4);
        marche.add(lb);
      }
    }
    for (let i = 0; i < 9; i++) {
      const lb = new THREE.Mesh(a.sphere, bulb);
      lb.scale.setScalar(0.32);
      lb.position.set(-64 + i * 16, 9.2 + Math.sin(i * 1.3) * 0.8, 11.5);
      marche.add(lb);
    }
    // grande roue illuminée du marché
    const wheel = new THREE.Group();
    const wheelMat = new THREE.MeshBasicMaterial({ color: 0xffd08a, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.32, 8, 36), wheelMat);
    wheel.add(ring);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(a.unitBox, wheelMat);
      spoke.scale.set(0.18, 18, 0.18);
      spoke.rotation.z = ang;
      wheel.add(spoke);
      const cabin = new THREE.Mesh(a.unitBox, i % 2 === 0 ? a.mats.red : a.mats.ribbon);
      cabin.scale.set(2.6, 2.2, 2.2);
      cabin.position.set(Math.cos(ang) * 9, Math.sin(ang) * 9, 0);
      wheel.add(cabin);
    }
    const hub = new THREE.Mesh(a.sphere, wheelMat);
    hub.scale.setScalar(1.1);
    wheel.add(hub);
    wheel.position.set(-34, 13, -20);
    this.wheel = wheel;
    marche.add(wheel);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(a.unitBox, a.poleMat);
      leg.scale.set(0.6, 15, 0.6);
      leg.position.set(-34 + sx * 3.5, 6.5, -20);
      leg.rotation.z = sx * 0.22;
      marche.add(leg);
    }

    // --- Vieille ville : beffroi et horloge lumineuse
    const stone = new THREE.MeshStandardMaterial({ color: 0x565b72, roughness: 0.85, emissive: 0x10121e, emissiveIntensity: 0.5 });
    const slate = new THREE.MeshStandardMaterial({ color: 0x24283a, roughness: 0.7, emissive: 0x080a14 });
    const tower = new THREE.Group();
    const base = new THREE.Mesh(a.unitBox, stone);
    base.scale.set(10, 62, 10);
    base.position.y = 31;
    const roof = new THREE.Mesh(a.cone, slate);
    roof.scale.set(8.4, 13, 8.4);
    roof.position.y = 68.5;
    const clockMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false });
    const clock = new THREE.Mesh(a.unitBox, clockMat);
    clock.scale.set(3.2, 3.2, 0.3);
    clock.position.set(0, 54, 5.1);
    const clock2 = new THREE.Mesh(a.unitBox, clockMat);
    clock2.scale.set(0.3, 3.2, 3.2);
    clock2.position.set(5.1, 54, 0);
    tower.add(base, roof, clock, clock2);
    for (let i = 0; i < 3; i++) {
      const w = new THREE.Mesh(a.unitBox, warm);
      w.scale.set(1.6, 3.2, 0.2);
      w.position.set(0, 20 + i * 12, 5.1);
      tower.add(w);
    }
    tower.position.set(-56, 0, 24);
    vieille.add(tower);
    // cathédrale : nef, deux tours, flèches et vitraux
    const cathedral = new THREE.Group();
    const nave = new THREE.Mesh(a.unitBox, stone);
    nave.scale.set(20, 38, 30);
    nave.position.y = 19;
    cathedral.add(nave);
    const naveRoof = new THREE.Mesh(a.cone, slate);
    naveRoof.scale.set(11, 14, 22);
    naveRoof.position.y = 45;
    cathedral.add(naveRoof);
    for (const sx of [-1, 1]) {
      const t2 = new THREE.Mesh(a.unitBox, stone);
      t2.scale.set(7.5, 54, 7.5);
      t2.position.set(sx * 10.5, 27, 0);
      const spire = new THREE.Mesh(a.cone, slate);
      spire.scale.set(6.2, 16, 6.2);
      spire.position.set(sx * 10.5, 62, 0);
      cathedral.add(t2, spire);
    }
    for (let i = 0; i < 3; i++) {
      const vit = new THREE.Mesh(a.unitBox, warm);
      vit.scale.set(1.5, 8, 0.3);
      vit.position.set(-5 + i * 5, 22, 15.1);
      cathedral.add(vit);
    }
    const rose = new THREE.Mesh(a.unitBox, warm);
    rose.scale.set(4.2, 4.2, 0.3);
    rose.position.set(0, 34, 15.1);
    cathedral.add(rose);
    cathedral.position.set(46, 0, -12);
    vieille.add(cathedral);

    // --- Quais geles : patinoire et lampadaires
    const rinkMat = new THREE.MeshPhysicalMaterial({
      color: 0x9fe6ff,
      emissive: 0x2a88bb,
      emissiveIntensity: 0.55,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.72,
    });
    const rink = new THREE.Mesh(a.circleUp, rinkMat);
    rink.scale.set(17, 1, 10);
    rink.position.set(0, 0.08, 26);
    quais.add(rink);
    const boardMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.5, emissive: 0x334466, emissiveIntensity: 0.35 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const b = new THREE.Mesh(a.unitBox, boardMat);
      b.scale.set(3.2, 0.7, 0.35);
      b.position.set(Math.cos(ang) * 14.5, 0.35, 26 + Math.sin(ang) * 8.2);
      b.rotation.y = -ang + Math.PI / 2;
      quais.add(b);
    }
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const lx = Math.cos(ang) * 18.5;
      const lz = 26 + Math.sin(ang) * 11;
      const post = new THREE.Mesh(a.cyl, a.poleMat);
      post.scale.set(0.12, 4.2, 0.12);
      post.position.set(lx, 2.1, lz);
      const lp = new THREE.Mesh(a.sphere, warm);
      lp.scale.setScalar(0.5);
      lp.position.set(lx, 4.3, lz);
      quais.add(post, lp);
    }
    // péniches gelées et grues du port
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x2a3142, roughness: 0.7, emissive: 0x0a0e18, emissiveIntensity: 0.4 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.7, emissive: 0x2a1608, emissiveIntensity: 0.45 });
    for (const [bx, bz, rot] of [[-38, 20, 0.1], [36, -6, -0.18]] as const) {
      const barge = new THREE.Group();
      const hull = new THREE.Mesh(a.unitBox, hullMat);
      hull.scale.set(26, 3.6, 7);
      hull.position.y = 1.8;
      const deck = new THREE.Mesh(a.unitBox, a.snowMat);
      deck.scale.set(25, 0.4, 6.2);
      deck.position.y = 3.8;
      const cabin = new THREE.Mesh(a.unitBox, cabinMat);
      cabin.scale.set(8, 4.6, 5);
      cabin.position.set(-7, 6.2, 0);
      const cabinSnow = new THREE.Mesh(a.unitBox, a.snowMat);
      cabinSnow.scale.set(8.4, 0.35, 5.4);
      cabinSnow.position.set(-7, 8.7, 0);
      const win = new THREE.Mesh(a.unitBox, warm);
      win.scale.set(2.2, 1.3, 0.25);
      win.position.set(-7, 6.4, 2.6);
      barge.add(hull, deck, cabin, cabinSnow, win);
      barge.position.set(bx, 0, bz);
      barge.rotation.y = rot;
      quais.add(barge);
    }
    for (const [cx, cz, rot] of [[-52, -10, 0.4], [50, 14, -0.7]] as const) {
      const crane = new THREE.Group();
      const mast = new THREE.Mesh(a.unitBox, a.poleMat);
      mast.scale.set(1.5, 28, 1.5);
      mast.position.y = 14;
      const arm = new THREE.Mesh(a.unitBox, a.poleMat);
      arm.scale.set(24, 1.3, 1.3);
      arm.position.set(7, 27.5, 0);
      const cable = new THREE.Mesh(a.unitBox, a.poleMat);
      cable.scale.set(0.18, 10, 0.18);
      cable.position.set(16, 22, 0);
      const beacon = new THREE.Mesh(a.sphere, a.mats.beacon);
      beacon.scale.setScalar(0.45);
      beacon.position.set(19, 27.5, 0);
      crane.add(mast, arm, cable, beacon);
      crane.position.set(cx, 0, cz);
      crane.rotation.y = rot;
      quais.add(crane);
    }
  }

  animate(t: number) {
    if (this.wheel) this.wheel.rotation.z = t * 0.22;
  }

  configure(district: District, latticeZ: number, k: number) {
    this.group.position.set(0, GROUND_Y, latticeZ);
    for (const key of Object.keys(this.variants) as District[]) {
      const g = this.variants[key];
      g.visible = key === district;
      if (!g.visible) continue;
      const side = k % 2 === 0 ? -1 : 1;
      if (district === 'marche') g.position.x = side * 6;
      else if (district === 'vieille') g.position.x = side * 4;
      else g.position.x = side * 8;
    }
  }
}

// ---------------------------------------------------------------- Vie des rues (voitures, lampadaires, sapins)
const CARS = 6;
const LAMPS = 18;
const TREES = 2;
const TREE_LIGHTS = 12;

export class StreetLife {
  readonly group = new THREE.Group();
  private bodies: THREE.InstancedMesh;
  private lights: THREE.InstancedMesh;
  private beams: THREE.InstancedMesh;
  private lamps: THREE.InstancedMesh;
  private trees: THREE.InstancedMesh;
  private treeLights: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  private lat: number[];
  private active: boolean[];
  private carX0: Float32Array;
  private carDir: Float32Array;
  private carSpd: Float32Array;
  private carLane: Float32Array;
  private rng = new Rng(777);

  constructor(private slots: number) {
    const n = slots * CARS;
    this.lat = new Array(slots).fill(0);
    this.active = new Array(slots).fill(false);
    this.carX0 = new Float32Array(n);
    this.carDir = new Float32Array(n);
    this.carSpd = new Float32Array(n);
    this.carLane = new Float32Array(n);

    const box = new THREE.BoxGeometry(1, 1, 1);
    this.bodies = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.4, emissive: 0x111111 }), n);
    this.lights = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ toneMapped: false }), n * 4);
    const plane = new THREE.PlaneGeometry(1, 1);
    plane.rotateX(-Math.PI / 2);
    this.beams = new THREE.InstancedMesh(
      plane,
      new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
      n,
    );
    this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd28a, toneMapped: false }), slots * LAMPS);
    this.trees = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 9), new THREE.MeshStandardMaterial({ color: 0x1c6b3c, roughness: 0.8, emissive: 0x062a14 }), slots * TREES);
    this.treeLights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 6, 5), new THREE.MeshBasicMaterial({ toneMapped: false }), slots * TREES * TREE_LIGHTS);
    for (const m of [this.bodies, this.lights, this.beams, this.lamps, this.trees, this.treeLights]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let s = 0; s < slots; s++) this.hide(s);
    // couleurs des feux (fixes)
    for (let i = 0; i < n; i++) {
      this.color.set(0xfff3c4);
      this.lights.setColorAt(i * 4, this.color);
      this.lights.setColorAt(i * 4 + 1, this.color);
      this.color.set(0xff2a2a);
      this.lights.setColorAt(i * 4 + 2, this.color);
      this.lights.setColorAt(i * 4 + 3, this.color);
      this.bodies.setColorAt(i, this.color.set(0xffffff));
    }
  }

  private hide(slot: number) {
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let j = 0; j < CARS; j++) {
      const i = slot * CARS + j;
      this.bodies.setMatrixAt(i, this.dummy.matrix);
      this.beams.setMatrixAt(i, this.dummy.matrix);
      for (let k = 0; k < 4; k++) this.lights.setMatrixAt(i * 4 + k, this.dummy.matrix);
    }
    for (let j = 0; j < LAMPS; j++) this.lamps.setMatrixAt(slot * LAMPS + j, this.dummy.matrix);
    for (let j = 0; j < TREES; j++) {
      this.trees.setMatrixAt(slot * TREES + j, this.dummy.matrix);
      for (let k = 0; k < TREE_LIGHTS; k++) this.treeLights.setMatrixAt((slot * TREES + j) * TREE_LIGHTS + k, this.dummy.matrix);
    }
    this.markDirty();
  }

  private markDirty() {
    this.bodies.instanceMatrix.needsUpdate = true;
    this.lights.instanceMatrix.needsUpdate = true;
    this.beams.instanceMatrix.needsUpdate = true;
    this.lamps.instanceMatrix.needsUpdate = true;
    this.trees.instanceMatrix.needsUpdate = true;
    this.treeLights.instanceMatrix.needsUpdate = true;
  }

  assign(slot: number, latticeZ: number, district: District = 'marche') {
    const r = this.rng;
    this.active[slot] = true;
    this.lat[slot] = latticeZ;
    const treePalettes: Record<District, number[]> = {
      marche: [0xffd23a, 0xff3a5c, 0x3dff7a, 0xffe9a8, 0xffb020],
      vieille: [0xffd23a, 0xff8a3a, 0xc46bff, 0xffe9a8, 0x8f7bff],
      quais: [0x8fe8ff, 0xffffff, 0xffd23a, 0x70b8ff, 0xffe9a8],
    };
    const lanes = [-8, -4, 4, 8, -6, 6];
    const carColors = [0xd33a3a, 0x3a6fd3, 0xe0b030, 0xf0f0f0, 0x30b070, 0x8a4ad0];
    for (let j = 0; j < CARS; j++) {
      const i = slot * CARS + j;
      this.carLane[i] = lanes[j];
      this.carDir[i] = lanes[j] < 0 ? 1 : -1;
      this.carSpd[i] = r.range(9, 17);
      this.carX0[i] = r.range(-100, 100);
      this.bodies.setColorAt(i, this.color.set(carColors[r.int(0, carColors.length - 1)]));
    }
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    // lampadaires
    for (let j = 0; j < LAMPS; j++) {
      const side = j < LAMPS / 2 ? -1 : 1;
      const k = j % (LAMPS / 2);
      this.dummy.position.set(-72 + k * 18, GROUND_Y + 4.2, latticeZ + side * 11);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.lamps.setMatrixAt(slot * LAMPS + j, this.dummy.matrix);
    }
    // sapins de place
    for (let t = 0; t < TREES; t++) {
      const tx = (t === 0 ? -1 : 1) * r.range(38, 62);
      const tz = latticeZ + (r.chance(0.5) ? 1 : -1) * r.range(15, 22);
      const H = 12;
      const R = 4.4;
      this.dummy.position.set(tx, GROUND_Y + H / 2, tz);
      this.dummy.scale.set(R, H, R);
      this.dummy.updateMatrix();
      this.trees.setMatrixAt(slot * TREES + t, this.dummy.matrix);
      const pal = treePalettes[district];
      for (let k = 0; k < TREE_LIGHTS; k++) {
        const f = (k + 0.5) / TREE_LIGHTS;
        const y = f * H * 0.88;
        const rad = R * (1 - y / H) * 1.02;
        const ang = k * 2.4 + t;
        this.dummy.position.set(tx + Math.cos(ang) * rad, GROUND_Y + y + 0.4, tz + Math.sin(ang) * rad);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        const idx = (slot * TREES + t) * TREE_LIGHTS + k;
        this.treeLights.setMatrixAt(idx, this.dummy.matrix);
        this.treeLights.setColorAt(idx, this.color.set(pal[k % pal.length]));
      }
    }
    if (this.treeLights.instanceColor) this.treeLights.instanceColor.needsUpdate = true;
    this.markDirty();
  }

  release(slot: number) {
    this.active[slot] = false;
    this.hide(slot);
  }

  update(t: number) {
    const d = this.dummy;
    for (let s = 0; s < this.slots; s++) {
      if (!this.active[s]) continue;
      const lz = this.lat[s];
      for (let j = 0; j < CARS; j++) {
        const i = s * CARS + j;
        const dir = this.carDir[i];
        let x = this.carX0[i] + dir * this.carSpd[i] * t;
        x = ((((x + 100) % 200) + 200) % 200) - 100;
        const z = lz + this.carLane[i];
        d.rotation.set(0, 0, 0);
        d.position.set(x, GROUND_Y + 1.1, z);
        d.scale.set(4.8, 1.6, 2.4);
        d.updateMatrix();
        this.bodies.setMatrixAt(i, d.matrix);
        d.scale.set(0.35, 0.4, 0.55);
        for (let k = 0; k < 4; k++) {
          const front = k < 2 ? 1 : -1;
          d.position.set(x + dir * front * 2.4, GROUND_Y + 1.2, z + (k % 2 === 0 ? -0.8 : 0.8));
          d.updateMatrix();
          this.lights.setMatrixAt(i * 4 + k, d.matrix);
        }
        d.position.set(x + dir * 8.5, GROUND_Y + 0.2, z);
        d.scale.set(11, 1, 3.4);
        d.updateMatrix();
        this.beams.setMatrixAt(i, d.matrix);
      }
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.lights.instanceMatrix.needsUpdate = true;
    this.beams.instanceMatrix.needsUpdate = true;
  }
}
