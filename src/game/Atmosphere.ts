// ============================================================================
//  Atmosphere : "Nuit Polaire & Néo-Noël" : ciel, lune, sol urbain, neige, lumières
// ============================================================================
import * as THREE from 'three';
import { CHUNK_PITCH, GROUND_Y, type District } from './core';
import { FOG_DENSITY, FOG_HEX } from './CityViews';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFever;
varying vec3 vDir;
float h31(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.3, 1.0);
  vec3 top = mix(vec3(0.024, 0.039, 0.078), vec3(0.10, 0.035, 0.16), uFever);
  vec3 mid = mix(vec3(0.045, 0.085, 0.19), vec3(0.30, 0.12, 0.28), uFever);
  vec3 hor = mix(vec3(0.075, 0.145, 0.30), vec3(0.62, 0.28, 0.20), uFever);
  vec3 col = mix(hor, mid, smoothstep(0.0, 0.22, h));
  col = mix(col, top, smoothstep(0.18, 0.85, h));
  col += mix(vec3(0.05, 0.12, 0.2), vec3(0.35, 0.16, 0.08), uFever) * exp(-abs(d.y) * 9.0) * 0.8;
  vec3 q = d * 160.0;
  vec3 id = floor(q);
  float r = h31(id);
  float dd = length(fract(q) - 0.5);
  float star = step(0.986, r) * (1.0 - smoothstep(0.0, 0.32, dd)) * (0.6 + 0.4 * sin(uTime * 2.0 + r * 100.0));
  col += mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.9, 0.72), uFever) * star * smoothstep(0.04, 0.3, d.y);
  // aurores boreales : rideaux verts et violets
  float auMask = smoothstep(0.10, 0.34, d.y) * (1.0 - smoothstep(0.42, 0.98, d.y));
  float w1 = sin(d.x * 5.0 + sin(d.z * 4.0 + uTime * 0.22) * 1.7 + uTime * 0.14);
  float w2 = sin(d.x * 9.5 - d.z * 3.2 + uTime * 0.19 + 1.3);
  float curtain = pow(clamp(0.5 + 0.5 * w1, 0.0, 1.0), 2.4);
  float rays = 0.55 + 0.45 * sin(d.z * 14.0 + uTime * 0.6 + d.x * 6.0);
  vec3 auCol = mix(vec3(0.08, 0.85, 0.55), vec3(0.42, 0.32, 0.98), smoothstep(-0.4, 0.8, w2));
  col += auCol * auMask * (0.12 + curtain * rays * 0.5) * (1.0 + uFever * 0.9);
  col += vec3(1.0, 0.55, 0.25) * auMask * curtain * uFever * 0.25;
  // etoile filante periodique
  float stT = mod(uTime, 7.0);
  float shoot = smoothstep(0.0, 0.12, stT) * (1.0 - smoothstep(0.25, 1.1, stT));
  vec3 sd = normalize(vec3(-0.55 + stT * 0.18, 0.62 - stT * 0.05, -0.72));
  float sd2 = length(d - sd);
  col += vec3(1.0, 0.93, 0.78) * shoot * (1.0 - smoothstep(0.0, 0.035, sd2)) * 1.6;
  gl_FragColor = vec4(col, 1.0);
}`;

const GROUND_VERT = /* glsl */ `
varying vec3 vW;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const GROUND_FRAG = /* glsl */ `
uniform vec3 uFog;
uniform float uFogD;
uniform float uPitch;
varying vec3 vW;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 p = vW.xz;
  vec3 col = vec3(0.03, 0.05, 0.10);
  float dz = abs(mod(p.y + uPitch * 0.5, uPitch) - uPitch * 0.5);
  float avenue = 1.0 - smoothstep(10.0, 11.0, dz);
  col = mix(col, vec3(0.075, 0.095, 0.15), avenue);
  float edge = (1.0 - smoothstep(0.0, 1.4, abs(dz - 11.5)));
  col += vec3(1.0, 0.7, 0.35) * edge * 0.5;
  float dash = step(0.5, fract(p.x / 6.0)) * (1.0 - smoothstep(0.25, 0.45, dz));
  col += vec3(0.9, 0.8, 0.5) * dash * 0.3 * avenue;
  float dx = abs(mod(p.x + 45.0, 90.0) - 45.0);
  float st = 1.0 - smoothstep(5.0, 6.0, dx);
  col = mix(col, vec3(0.07, 0.09, 0.14), st * (1.0 - avenue));
  col += vec3(1.0, 0.7, 0.35) * (1.0 - smoothstep(0.0, 1.2, abs(dx - 6.6))) * 0.35 * (1.0 - avenue);
  vec2 cell = floor(p / 14.0);
  float r = h21(cell);
  vec2 f = fract(p / 14.0) - 0.5;
  float dotL = step(0.8, r) * (1.0 - smoothstep(0.0, 0.2, length(f)));
  col += vec3(1.0, 0.78, 0.45) * dotL * 0.9;
  col += vec3(0.05, 0.07, 0.12) * (0.5 + 0.5 * h21(floor(p / 3.0)));
  float d = length(vW - cameraPosition);
  float fogF = 1.0 - exp(-uFogD * uFogD * d * d);
  col = mix(col, uFog, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}`;

const SNOW_VERT = /* glsl */ `
attribute float aEnd;
uniform vec3 uCam;
uniform vec3 uVel;
uniform float uTime;
uniform vec3 uBox;
varying float vA;
void main(){
  vec3 seed = position;
  float gust = 1.5 + sin(uTime * 0.6 + seed.z * 6.283) * 2.4 + sin(uTime * 1.7 + seed.y * 4.0) * 0.8;
  vec3 fall = vec3(gust, -5.0 - seed.x * 2.5, 0.0);
  vec3 p = seed * uBox + fall * uTime;
  vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
  vec3 world = uCam + rel;
  vec3 relVel = fall - uVel;
  world -= relVel * 0.028 * aEnd;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  float dist = length(rel);
  vA = (1.0 - smoothstep(28.0, 58.0, dist)) * (aEnd > 0.5 ? 0.1 : 0.85);
}`;
const SNOW_FRAG = /* glsl */ `
uniform float uFever;
varying float vA;
void main(){ gl_FragColor = vec4(mix(vec3(0.86, 0.93, 1.0), vec3(1.0, 0.9, 0.72), uFever), vA); }`;

function radialTexture(size: number, stops: [number, string][]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function moonTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const grad = g.createRadialGradient(s / 2 - 20, s / 2 - 20, 10, s / 2, s / 2, s / 2);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.8, '#dfe9ff');
  grad.addColorStop(1, '#b6c8ee');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(s / 2, s / 2, s / 2 - 4, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'source-atop';
  const seeds = [
    [90, 100, 26],
    [150, 80, 18],
    [160, 150, 30],
    [100, 170, 16],
    [70, 140, 12],
    [130, 120, 10],
    [185, 110, 12],
  ];
  for (const [x, y, r] of seeds) {
    const cg = g.createRadialGradient(x, y, 0, x, y, r);
    cg.addColorStop(0, 'rgba(120,140,185,0.45)');
    cg.addColorStop(1, 'rgba(120,140,185,0)');
    g.fillStyle = cg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

export function buildEnvironmentMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const sc = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(50, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: SKY_VERT,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        void main(){
          float h = normalize(vDir).y;
          vec3 c = mix(vec3(0.35, 0.55, 0.95), vec3(0.04, 0.08, 0.22), smoothstep(-0.1, 0.8, h));
          c = mix(c, vec3(0.02, 0.03, 0.08), (1.0 - smoothstep(-0.8, 0.0, h)));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  sc.add(sky);
  const mk = (col: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ color: col }));
    m.position.set(x, y, z);
    sc.add(m);
  };
  mk(0xffffff, -20, 30, -35, 14, 14, 2);
  mk(0x00f0ff, 30, 6, -10, 3, 14, 30);
  mk(0xffb060, -32, 4, 20, 3, 12, 28);
  mk(0xff4a7a, 10, 8, 38, 24, 4, 3);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(sc, 0.02);
  pm.dispose();
  return rt.texture;
}

export class Atmosphere {
  readonly group = new THREE.Group();
  readonly hemi: THREE.HemisphereLight;
  readonly moonLight: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private ground: THREE.Mesh;
  private groundMat: THREE.ShaderMaterial;
  private moon: THREE.Sprite;
  private halo: THREE.Sprite;
  private snow: THREE.LineSegments;
  private snowMat: THREE.ShaderMaterial;
  private moonDir = new THREE.Vector3(-0.38, 0.36, -0.85).normalize();
  private fog: THREE.FogExp2;
  private haloMat: THREE.SpriteMaterial;
  private moonMat: THREE.SpriteMaterial;
  private coldFog = new THREE.Color(FOG_HEX);
  private warmFog = new THREE.Color(0x3a1f3a);
  private coldSky = new THREE.Color(0x5a7fc0);
  private warmSky = new THREE.Color(0xc47a9a);
  private coldMoon = new THREE.Color(0xb8cfff);
  private warmMoon = new THREE.Color(0xffd2a0);
  private coldHalo = new THREE.Color(0xffffff);
  private warmHalo = new THREE.Color(0xffb060);
  private snowTotal = 0;
  private skyline: THREE.Group;

  constructor(scene: THREE.Scene) {
    this.fog = new THREE.FogExp2(FOG_HEX, FOG_DENSITY);
    scene.fog = this.fog;

    this.hemi = new THREE.HemisphereLight(0x5a7fc0, 0x101a30, 1.35);
    this.moonLight = new THREE.DirectionalLight(0xb8cfff, 1.7);
    this.moonLight.position.copy(this.moonDir).multiplyScalar(100);
    this.moonLight.target.position.set(0, 0, 0);
    this.group.add(this.hemi, this.moonLight, this.moonLight.target);

    this.skyMat = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: { uTime: { value: 0 }, uFever: { value: 0 } }, side: THREE.BackSide, depthWrite: false, fog: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.group.add(this.sky);

    const moonMat = new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, transparent: true });
    this.moonMat = moonMat;
    this.moon = new THREE.Sprite(moonMat);
    this.moon.scale.set(190, 190, 1);
    this.moon.renderOrder = -9;
    const haloMat = new THREE.SpriteMaterial({
      map: radialTexture(256, [
        [0, 'rgba(190,215,255,0.65)'],
        [0.25, 'rgba(120,160,255,0.28)'],
        [0.6, 'rgba(60,100,200,0.08)'],
        [1, 'rgba(40,70,160,0)'],
      ]),
      fog: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
    });
    this.haloMat = haloMat;
    this.halo = new THREE.Sprite(haloMat);
    this.halo.scale.set(1100, 1100, 1);
    this.halo.renderOrder = -9;
    this.group.add(this.moon, this.halo);

    this.groundMat = new THREE.ShaderMaterial({
      vertexShader: GROUND_VERT,
      fragmentShader: GROUND_FRAG,
      uniforms: { uFog: { value: new THREE.Vector3(((FOG_HEX >> 16) & 255) / 255, ((FOG_HEX >> 8) & 255) / 255, (FOG_HEX & 255) / 255) }, uFogD: { value: FOG_DENSITY }, uPitch: { value: CHUNK_PITCH } },
    });
    const pg = new THREE.PlaneGeometry(2600, 2600);
    pg.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(pg, this.groundMat);
    this.ground.position.y = GROUND_Y;
    this.ground.frustumCulled = false;
    this.group.add(this.ground);

    // neige : segments dont la queue s'incline avec la vitesse
    const N = 2400;
    const pos = new Float32Array(N * 2 * 3);
    const end = new Float32Array(N * 2);
    let s = 1234567;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < N; i++) {
      const x = rnd();
      const y = rnd();
      const z = rnd();
      for (let k = 0; k < 2; k++) {
        pos[(i * 2 + k) * 3] = x;
        pos[(i * 2 + k) * 3 + 1] = y;
        pos[(i * 2 + k) * 3 + 2] = z;
        end[i * 2 + k] = k;
      }
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.snowMat = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      uniforms: { uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uTime: { value: 0 }, uBox: { value: new THREE.Vector3(80, 50, 80) }, uFever: { value: 0 } },
      transparent: true,
      depthWrite: false,
    });
    this.snow = new THREE.LineSegments(sg, this.snowMat);
    this.snow.frustumCulled = false;
    this.snowTotal = N * 2;
    this.group.add(this.snow);

    // skyline lointaine : silhouettes et fenetres scintillantes autour de la camera
    this.skyline = new THREE.Group();
    const count = 64;
    const bMat = new THREE.MeshBasicMaterial({ color: 0x0a1430 });
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const buildings = new THREE.InstancedMesh(bGeo, bMat, count);
    const dotGeo = new THREE.SphereGeometry(0.75, 5, 4);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffd28a, toneMapped: false });
    const dots = new THREE.InstancedMesh(dotGeo, dotMat, count * 3);
    const dummy = new THREE.Object3D();
    let seed = 0x51c0ffee;
    const rndSky = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (rndSky() - 0.5) * 0.06;
      const radius = 430 + rndSky() * 90;
      const w = 18 + rndSky() * 24;
      const h = 20 + rndSky() * 62;
      const x = Math.cos(ang) * radius;
      const z = Math.sin(ang) * radius;
      dummy.position.set(x, GROUND_Y + h / 2, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);
      for (let k = 0; k < 3; k++) {
        const dot = i * 3 + k;
        const ox = (rndSky() - 0.5) * w * 0.7;
        const oz = (rndSky() - 0.5) * w * 0.7;
        const oy = GROUND_Y + h * (0.35 + rndSky() * 0.55);
        dummy.position.set(x + ox, oy, z + oz);
        dummy.scale.setScalar(0.8 + rndSky() * 0.9);
        dummy.updateMatrix();
        dots.setMatrixAt(dot, dummy.matrix);
      }
    }
    buildings.frustumCulled = false;
    dots.frustumCulled = false;
    this.skyline.add(buildings, dots);
    this.group.add(this.skyline);
  }

  /** Densite de neige selon le preset graphique. */
  setQuality(scale: number) {
    const s = Number.isFinite(scale) ? Math.max(0.05, Math.min(1, scale)) : 1;
    const even = Math.max(2, Math.floor((this.snowTotal * s) / 2) * 2);
    this.snow.geometry.setDrawRange(0, even);
  }

  /** Teinte de brouillard froide propre au quartier. */
  setDistrict(district: District) {
    this.coldFog.setHex(district === 'marche' ? 0x1b2348 : district === 'vieille' ? 0x161c3e : 0x0d2a4c);
  }

  update(camera: THREE.Camera, time: number, vx: number, vy: number, vz: number, fever = 0) {
    const cp = camera.position;
    const f = Math.max(0, Math.min(1, fever));
    this.sky.position.copy(cp);
    this.skyline.position.set(cp.x, 0, cp.z);
    this.skyMat.uniforms.uTime.value = time;
    this.skyMat.uniforms.uFever.value = f;
    this.moon.position.copy(cp).addScaledVector(this.moonDir, 1200);
    this.halo.position.copy(cp).addScaledVector(this.moonDir, 1250);
    this.ground.position.x = cp.x;
    this.ground.position.z = cp.z;
    this.snowMat.uniforms.uCam.value.copy(cp);
    this.snowMat.uniforms.uVel.value.set(vx, vy, vz);
    this.snowMat.uniforms.uTime.value = time;
    this.snowMat.uniforms.uFever.value = f;
    this.fog.color.lerpColors(this.coldFog, this.warmFog, f);
    const gf = this.groundMat.uniforms.uFog.value as THREE.Vector3;
    gf.set(this.fog.color.r, this.fog.color.g, this.fog.color.b);
    this.hemi.color.lerpColors(this.coldSky, this.warmSky, f);
    this.hemi.intensity = 1.35 + 0.25 * f;
    this.moonLight.color.lerpColors(this.coldMoon, this.warmMoon, f);
    this.moonLight.intensity = 1.7 + 0.35 * f;
    this.haloMat.color.lerpColors(this.coldHalo, this.warmHalo, f);
    this.moonMat.color.lerpColors(this.coldHalo, this.warmMoon, f);
  }
}
