// ============================================================================
//  UIManager : HUD arcade, réticules 3D vers 2D, radar, commandes tactiles et bilan
// ============================================================================
import * as THREE from 'three';
import type { ChimneyType, Vec3 } from './core';
import { WISH_NEEDED } from './gameplay';
import type { UiSound } from './ProceduralAudioSynth';

export type TouchAction = 'left' | 'right' | 'throttle' | 'brake' | 'drift' | 'jump' | 'gift' | 'snow';

export interface RadarBlip {
  dx: number;
  dz: number;
  type: ChimneyType;
}

export interface HudState {
  time: number;
  score: number;
  mult: number;
  comboFrac: number;
  fever: boolean;
  delivered: number;
  speedKmh: number;
  turbo: number;
  drifting: boolean;
  driftTier: number;
  driftFrac: number;
  boosting: boolean;
  grinding: boolean;
  lockPos: Vec3 | null;
  lockSnow: boolean;
  lockDist: number;
  lockLabel: string;
  radar: RadarBlip[];
  radarHeading: number;
  vip: Vec3[];
  wishStars: number;
  wishFrac: number;
  climax: boolean;
}

export interface ResultStats {
  score: number;
  delivered: number;
  distanceKm: number;
  bestCombo: number;
  grinds: number;
  rolls: number;
  letters: number;
  tricks: number;
  best: number;
  newBest: boolean;
}

export const RANKS: { min: number; name: string }[] = [
  { min: 0, name: 'Lutin Piéton' },
  { min: 3000, name: 'Apprenti Glisseur' },
  { min: 8000, name: 'Livreur de Toit' },
  { min: 16000, name: 'Pilote de Traîneau' },
  { min: 30000, name: 'As du Drift Polaire' },
  { min: 50000, name: 'Maître des Cheminées' },
  { min: 80000, name: 'Père Noël Turbo' },
  { min: 120000, name: 'Légende Supersonique du Pôle Nord' },
];
export function rankFor(score: number) {
  let r = 0;
  for (let i = 0; i < RANKS.length; i++) if (score >= RANKS[i].min) r = i;
  return { index: r, name: RANKS[r].name };
}

const BLIP_COL: Record<ChimneyType, string> = { classic: '#ffffff', vip: '#ffd34d', burning: '#ff4a2a', giant: '#d68bff' };

const TEMPLATE = /* html */ `
<div class="hud" id="hud">
  <div class="vignette" id="vignette"></div>
  <div class="hud-tc">
    <div class="timer" id="timer">60.0</div>
    <div class="timer-label">SECONDES</div>
    <div class="timepops" id="timePops"></div>
  </div>

  <div class="hud-tl">
    <div class="lbl">SCORE</div>
    <div class="score" id="score">0</div>
    <div class="combo" id="combo">
      <span class="combo-t">COMBO</span><span class="combo-n" id="comboN">x1</span>
      <div class="combo-bar"><i id="comboBar"></i></div>
    </div>
    <div class="wish" id="wishBox">
      <span class="wish-ico" aria-hidden="true">★</span><span class="wish-t">VOEU</span><span class="wish-n" id="wishN">0/10</span>
      <div class="wish-bar"><i id="wishBar"></i></div>
    </div>
  </div>

  <div class="hud-tr">
    <div class="lbl">CHEMINÉES</div>
    <div class="deliv"><span id="deliv">0</span><svg class="gift" viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="12" fill="#ff3a5c"/><rect x="2" y="6" width="20" height="4" fill="#ff6a85"/><rect x="10.5" y="6" width="3" height="15" fill="#ffd34d"/><path d="M12 6 C 8 0, 3 3, 8 6 Z M12 6 C 16 0, 21 3, 16 6 Z" fill="#ffd34d"/></svg></div>
    <button class="mute" id="muteBtn" type="button">COUPER LE SON <u>M</u></button>
  </div>

  <div class="hud-bl">
    <div class="ctl-title">COMMANDES</div>
    <div class="ctl"><b>ZQSD / ←↑↓→</b> Piloter</div>
    <div class="ctl"><b>SHIFT</b> Drift · Tonneau en l'air</div>
    <div class="ctl"><b>ESPACE</b> Saut</div>
    <div class="ctl"><b>CLIC G / E</b> Cadeau</div>
    <div class="ctl"><b>CLIC D / F</b> Boule de neige</div>
  </div>

  <div class="hud-bc">
    <canvas id="radar" width="260" height="260"></canvas>
    <div class="drift" id="driftBox"><div class="drift-lbl" id="driftLbl">DRIFT</div><div class="drift-bar"><i id="driftBar"></i><s></s><s></s><s></s></div></div>
  </div>

  <div class="hud-br">
    <svg viewBox="0 0 200 200" class="gauge">
      <path d="M 43.43 156.57 A 80 80 0 1 1 156.57 156.57" class="g-bg" pathLength="100"/>
      <path d="M 43.43 156.57 A 80 80 0 1 1 156.57 156.57" class="g-fg" id="gaugeFg" pathLength="100" stroke-dasharray="0 100"/>
    </svg>
    <div class="speed"><b id="speedNum">0</b><span>KM/H</span></div>
    <div class="turbo-lbl" id="turboLbl">TURBO</div>
  </div>

  <div class="reticle" id="reticle"><div class="dia"></div><div class="dia d2"></div><div class="rt-label" id="rtLabel"></div></div>
  <div id="arrows"></div>
  <div id="toasts"></div>
  <div id="popups"></div>
  <div class="fever" id="feverBanner">✦ MODE FÉERIE ×2 ✦</div>
  <div class="climax" id="climaxBanner">DERNIÈRE TOURNÉE !</div>
  <div class="countdown" id="countdown"></div>
  <div class="invuln" id="invBanner">ULTRA-BOOST · INVINCIBLE</div>

  <div class="touch-controls" aria-label="Commandes tactiles">
    <div class="touch-pad touch-pad-left" role="group" aria-label="Piloter le traîneau">
      <button type="button" class="touch-btn wide" data-touch="brake" aria-label="Freiner">Freiner</button>
      <button type="button" class="touch-btn" data-touch="left" aria-label="Tourner à gauche"><span aria-hidden="true">◀</span></button>
      <button type="button" class="touch-btn" data-touch="right" aria-label="Tourner à droite"><span aria-hidden="true">▶</span></button>
    </div>
    <div class="touch-pad touch-pad-right" role="group" aria-label="Actions du traîneau">
      <button type="button" class="touch-btn small" data-touch="jump" aria-label="Sauter">Sauter</button>
      <button type="button" class="touch-btn small" data-touch="gift" aria-label="Lancer un cadeau">Cadeau</button>
      <button type="button" class="touch-btn small" data-touch="snow" aria-label="Lancer une boule de neige">Neige</button>
      <button type="button" class="touch-btn" data-touch="drift" aria-label="Drift">Drift</button>
      <button type="button" class="touch-btn accel" data-touch="throttle" aria-label="Accélérer">Accélérer</button>
    </div>
  </div>
</div>

<div class="screen title" id="title">
  <div class="title-inner">
    <div class="t-kicker">★ ÉDITION ARCADE ★ NUIT POLAIRE</div>
    <h1 class="t-main"><span>LA TOURNÉE</span><span class="t2">DES TOITS</span></h1>
    <div class="t-sub">DRIFT SUR NEIGE</div>
    <div class="t-best" id="titleBest">RECORD : 0 PTS</div>
    <button class="btn-start" id="startBtn" type="button"><span>LANCER LES RÉACTEURS</span></button>
    <div class="t-keys">
      <div><b>ZQSD</b> / <b>FLÈCHES</b> piloter</div>
      <div><b>SHIFT</b> drift (3 paliers) · tonneau en l'air</div>
      <div><b>ESPACE</b> saut · sautez sur les guirlandes pour le <b>GRIND</b></div>
      <div><b>CLIC G</b> / <b>E</b> cadeau · <b>CLIC D</b> / <b>F</b> boule de neige</div>
    </div>
    <div class="t-touch-hint">Commandes tactiles à l'écran : pilotez, accélérez, sautez, lancez cadeaux et boules de neige.</div>
    <div class="t-hint">Appuyez sur ENTRÉE ou ESPACE pour démarrer</div>
    <div class="t-credit">Création : Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes 3D et musiques générés par IA, effets sonores synthétisés en Web Audio.</div>
  </div>
</div>

<div class="screen results" id="results">
  <div class="res-inner">
    <div class="res-kicker">TOURNÉE TERMINÉE</div>
    <div class="res-rank" id="resRank">Lutin Piéton</div>
    <div class="res-score"><span id="resScore">0</span><em>PTS</em></div>
    <div class="res-newbest" id="resNew">NOUVEAU RECORD !</div>
    <div class="res-grid">
      <div><b id="resDeliv">0</b><span>Cheminées livrées</span></div>
      <div><b id="resDist">0.0</b><span>Distance (km)</span></div>
      <div><b id="resCombo">x1</b><span>Meilleur combo</span></div>
      <div><b id="resGrinds">0</b><span>Grinds</span></div>
      <div><b id="resRolls">0</b><span>Tonneaux</span></div>
      <div><b id="resLetters">0</b><span>Lettres livrées</span></div>
      <div><b id="resTricks">0</b><span>Figures</span></div>
      <div><b id="resBest">0</b><span>Record</span></div>
    </div>
    <button class="btn-start" id="restartBtn" type="button"><span>Relancer instantanément</span></button>
    <div class="res-credit">Création : Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes 3D et musiques générés par IA, effets sonores synthétisés en Web Audio.</div>
  </div>
</div>
`;

export class UIManager {
  private el = (id: string) => this.root.querySelector('#' + id) as HTMLElement;
  private timer!: HTMLElement;
  private score!: HTMLElement;
  private comboN!: HTMLElement;
  private comboBar!: HTMLElement;
  private comboBox!: HTMLElement;
  private deliv!: HTMLElement;
  private speedNum!: HTMLElement;
  private gauge!: SVGElement;
  private reticle!: HTMLElement;
  private rtLabel!: HTMLElement;
  private radar!: HTMLCanvasElement;
  private rctx!: CanvasRenderingContext2D;
  private driftBar!: HTMLElement;
  private driftLbl!: HTMLElement;
  private driftBox!: HTMLElement;
  private feverBanner!: HTMLElement;
  private climaxBanner!: HTMLElement;
  private wishBox!: HTMLElement;
  private wishN!: HTMLElement;
  private wishBar!: HTMLElement;
  private invBanner!: HTMLElement;
  private vignette!: HTMLElement;
  private countdown!: HTMLElement;
  private turboLbl!: HTMLElement;
  private hud!: HTMLElement;
  private titleEl!: HTMLElement;
  private resultsEl!: HTMLElement;
  private arrows: HTMLElement[] = [];
  private popups: HTMLElement[] = [];
  private toasts: HTMLElement[] = [];
  private timePops: HTMLElement[] = [];
  private pi = 0;
  private ti = 0;
  private tpi = 0;
  private tmpV = new THREE.Vector3();
  private last = { score: -1, mult: -1, deliv: -1, timeTxt: '', speed: -1, danger: false, fever: false, inv: false, climax: false, wishStars: -1 };
  private muteBtn!: HTMLElement;
  private titleBest!: HTMLElement;

  constructor(
    private root: HTMLElement,
    private handlers: {
      onStart: () => void;
      onRestart: () => void;
      onMute: () => boolean;
      onTouch: (action: TouchAction, pressed: boolean) => void;
      onUi?: (kind: UiSound) => void;
    },
  ) {
    const wrap = document.createElement('div');
    wrap.className = 'ui-root';
    wrap.innerHTML = TEMPLATE;
    root.appendChild(wrap);
    this.hud = this.el('hud');
    this.timer = this.el('timer');
    this.score = this.el('score');
    this.comboN = this.el('comboN');
    this.comboBar = this.el('comboBar');
    this.comboBox = this.el('combo');
    this.deliv = this.el('deliv');
    this.speedNum = this.el('speedNum');
    this.gauge = this.root.querySelector('#gaugeFg') as unknown as SVGElement;
    this.reticle = this.el('reticle');
    this.rtLabel = this.el('rtLabel');
    this.radar = this.root.querySelector('#radar') as HTMLCanvasElement;
    this.rctx = this.radar.getContext('2d') as CanvasRenderingContext2D;
    this.driftBar = this.el('driftBar');
    this.driftLbl = this.el('driftLbl');
    this.driftBox = this.el('driftBox');
    this.feverBanner = this.el('feverBanner');
    this.climaxBanner = this.el('climaxBanner');
    this.wishBox = this.el('wishBox');
    this.wishN = this.el('wishN');
    this.wishBar = this.el('wishBar');
    this.invBanner = this.el('invBanner');
    this.vignette = this.el('vignette');
    this.countdown = this.el('countdown');
    this.turboLbl = this.el('turboLbl');
    this.titleEl = this.el('title');
    this.resultsEl = this.el('results');
    this.muteBtn = this.el('muteBtn');
    this.titleBest = this.el('titleBest');

    // pools DOM
    const mk = (parent: string, cls: string, n: number, arr: HTMLElement[], html = '') => {
      const p = this.el(parent);
      for (let i = 0; i < n; i++) {
        const d = document.createElement('div');
        d.className = cls;
        d.innerHTML = html;
        d.style.display = 'none';
        p.appendChild(d);
        arr.push(d);
      }
    };
    mk('arrows', 'vip-arrow', 3, this.arrows, '<span class="va-star">★</span><i class="va-tip"></i>');
    mk('popups', 'popup', 14, this.popups);
    mk('toasts', 'toast', 4, this.toasts);
    mk('timePops', 'timepop', 4, this.timePops);

    this.el('startBtn').addEventListener('click', () => {
      this.handlers.onUi?.('start');
      this.handlers.onStart();
    });
    this.el('restartBtn').addEventListener('click', () => {
      this.handlers.onUi?.('confirm');
      this.handlers.onRestart();
    });
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onUi?.('click');
      this.setMuteIcon(this.handlers.onMute());
      (e.currentTarget as HTMLElement).blur();
    });
    this.bindTouchControls();
    this.hud.style.display = 'none';
    this.resultsEl.style.display = 'none';
  }

  private bindTouchControls() {
    const buttons = Array.from(this.root.querySelectorAll<HTMLElement>('[data-touch]'));
    for (const btn of buttons) {
      const action = btn.dataset.touch as TouchAction;
      const release = () => {
        if (!btn.classList.contains('pressed')) return;
        btn.classList.remove('pressed');
        this.handlers.onTouch(action, false);
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          /* pointeur synthetique sans capture : le bouton reste utilisable */
        }
        btn.classList.add('pressed');
        this.handlers.onTouch(action, true);
      });
      btn.addEventListener('pointerup', (e) => {
        e.preventDefault();
        release();
      });
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  dispose() {
    this.root.querySelector('.ui-root')?.remove();
  }

  setMuteIcon(muted: boolean) {
    this.muteBtn.innerHTML = (muted ? 'ACTIVER LE SON' : 'COUPER LE SON') + ' <u>M</u>';
    this.muteBtn.classList.toggle('muted', muted);
  }

  setBest(best: number) {
    const safe = Number.isFinite(best) && best > 0 ? Math.floor(best) : 0;
    this.titleBest.textContent = `RECORD : ${safe.toLocaleString('fr-FR')} PTS`;
  }

  // ------------------------------------------------------------- écrans
  showTitle(best = 0) {
    this.setBest(best);
    this.titleEl.style.display = 'flex';
    this.resultsEl.style.display = 'none';
    this.hud.style.display = 'none';
  }
  showHud() {
    this.titleEl.style.display = 'none';
    this.resultsEl.style.display = 'none';
    this.hud.style.display = 'block';
  }
  setCountdown(text: string) {
    this.countdown.textContent = text;
    this.countdown.classList.remove('pop');
    void this.countdown.offsetWidth;
    if (text) this.countdown.classList.add('pop');
  }
  banner(text: string) {
    this.toast(text, 'big');
  }
  showResults(r: ResultStats, rank: { index: number; name: string }) {
    this.el('resRank').textContent = rank.name;
    this.el('resScore').textContent = Math.round(r.score).toLocaleString('fr-FR');
    this.el('resDeliv').textContent = String(r.delivered);
    this.el('resDist').textContent = r.distanceKm.toFixed(2);
    this.el('resCombo').textContent = 'x' + r.bestCombo;
    this.el('resGrinds').textContent = String(r.grinds);
    this.el('resRolls').textContent = String(r.rolls);
    this.el('resLetters').textContent = String(r.letters);
    this.el('resTricks').textContent = String(r.tricks);
    this.el('resBest').textContent = Math.round(r.best).toLocaleString('fr-FR');
    this.el('resNew').style.display = r.newBest ? 'block' : 'none';
    this.resultsEl.dataset.rank = String(rank.index);
    this.resultsEl.style.display = 'flex';
    this.reticle.style.display = 'none';
    this.arrows.forEach((a) => (a.style.display = 'none'));
  }
  hideResults() {
    this.resultsEl.style.display = 'none';
  }

  // ------------------------------------------------------------- popups
  private fire(el: HTMLElement, text: string, cls: string) {
    el.textContent = text;
    el.className = el.className.split(' ')[0] + ' ' + cls;
    el.style.display = 'block';
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  }
  /** popup flottant (si worldPos → projeté à l'écran) */
  popup(text: string, cls: string, wp: Vec3 | null, camera: THREE.Camera) {
    const el = this.popups[this.pi++ % this.popups.length];
    this.fire(el, text, cls);
    let x = window.innerWidth / 2;
    let y = window.innerHeight * 0.42;
    if (wp) {
      const p = this.project(wp, camera);
      if (!p.behind) {
        x = p.x;
        y = p.y;
      }
    }
    el.style.left = x + (Math.random() - 0.5) * 70 + 'px';
    el.style.top = y + (Math.random() - 0.5) * 40 + 'px';
    el.addEventListener('animationend', () => (el.style.display = 'none'), { once: true });
  }
  toast(text: string, cls = '') {
    const lane = this.ti++ % this.toasts.length;
    const el = this.toasts[lane];
    this.fire(el, text, cls);
    // chaque message occupe sa propre "voie" verticale : plus de superposition illisible
    el.style.top = (cls === 'big' ? 0 : lane * 58) + 'px';
    el.addEventListener('animationend', () => (el.style.display = 'none'), { once: true });
  }
  timePop(text: string, good: boolean) {
    const el = this.timePops[this.tpi++ % this.timePops.length];
    this.fire(el, text, good ? 'good' : 'bad');
    el.addEventListener('animationend', () => (el.style.display = 'none'), { once: true });
  }
  pulseScore() {
    this.score.classList.remove('bump');
    void this.score.offsetWidth;
    this.score.classList.add('bump');
  }
  pulseCombo() {
    this.comboBox.classList.remove('bump');
    void this.comboBox.offsetWidth;
    this.comboBox.classList.add('bump');
  }

  // ------------------------------------------------------------- projection
  project(v: Vec3, camera: THREE.Camera) {
    this.tmpV.set(v.x, v.y, v.z).applyMatrix4(camera.matrixWorldInverse);
    const behind = this.tmpV.z > -0.1;
    this.tmpV.applyMatrix4((camera as THREE.PerspectiveCamera).projectionMatrix);
    return {
      x: (this.tmpV.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this.tmpV.y * 0.5 + 0.5) * window.innerHeight,
      nx: this.tmpV.x,
      ny: this.tmpV.y,
      behind,
    };
  }

  // ------------------------------------------------------------- mise à jour HUD
  update(h: HudState, camera: THREE.Camera, t: number) {
    const L = this.last;
    const secs = Math.max(0, h.time);
    const timeTxt = secs.toFixed(1);
    if (timeTxt !== L.timeTxt) {
      this.timer.textContent = timeTxt;
      L.timeTxt = timeTxt;
    }
    const danger = secs < 10 && secs > 0;
    if (danger !== L.danger) {
      this.timer.classList.toggle('danger', danger);
      L.danger = danger;
    }
    const sc = Math.round(h.score);
    if (sc !== L.score) {
      this.score.textContent = sc.toLocaleString('fr-FR');
      L.score = sc;
    }
    if (h.mult !== L.mult) {
      this.comboN.textContent = 'x' + h.mult;
      this.comboBox.classList.toggle('on', h.mult > 1);
      L.mult = h.mult;
    }
    this.comboBar.style.transform = `scaleX(${Math.max(0, Math.min(1, h.comboFrac)).toFixed(3)})`;
    if (h.delivered !== L.deliv) {
      this.deliv.textContent = String(h.delivered);
      L.deliv = h.delivered;
    }
    const sp = Math.round(h.speedKmh);
    if (sp !== L.speed) {
      this.speedNum.textContent = String(sp);
      L.speed = sp;
    }
    this.gauge.setAttribute('stroke-dasharray', `${(h.turbo * 100).toFixed(1)} 100`);
    this.turboLbl.classList.toggle('boost', h.boosting);
    if (h.fever !== L.fever) {
      this.feverBanner.classList.toggle('on', h.fever);
      this.hud.classList.toggle('is-fever', h.fever);
      L.fever = h.fever;
    }
    if (h.climax !== L.climax) {
      this.climaxBanner.classList.toggle('on', h.climax);
      this.hud.classList.toggle('is-climax', h.climax);
      L.climax = h.climax;
    }
    if (h.wishStars !== L.wishStars) {
      this.wishN.textContent = `${h.wishStars}/${WISH_NEEDED}`;
      L.wishStars = h.wishStars;
    }
    this.wishBar.style.transform = `scaleX(${Math.max(0, Math.min(1, h.wishFrac)).toFixed(3)})`;
    this.wishBox.classList.toggle('full', h.wishStars >= 9);
    // drift
    this.driftBox.classList.toggle('on', h.drifting);
    if (h.drifting) {
      this.driftBar.style.transform = `scaleX(${h.driftFrac.toFixed(3)})`;
      const names = ['DRIFT', 'MINI-TURBO 1', 'MINI-TURBO 2', 'ULTRA-BOOST'];
      this.driftLbl.textContent = names[h.driftTier];
      this.driftBox.dataset.tier = String(h.driftTier);
    }
    this.vignette.style.opacity = h.boosting ? '1' : h.grinding ? '0.7' : '0';

    // réticule
    if (h.lockPos) {
      const p = this.project(h.lockPos, camera);
      if (!p.behind && Math.abs(p.nx) < 1.1 && Math.abs(p.ny) < 1.1) {
        this.reticle.style.display = 'block';
        this.reticle.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
        this.reticle.classList.toggle('snow', h.lockSnow);
        this.rtLabel.textContent = `${Math.round(h.lockDist)} m · ${h.lockLabel}`;
      } else this.reticle.style.display = 'none';
    } else this.reticle.style.display = 'none';

    // flèches VIP hors champ
    for (let i = 0; i < this.arrows.length; i++) {
      const a = this.arrows[i];
      const v = h.vip[i];
      if (!v) {
        a.style.display = 'none';
        continue;
      }
      const p = this.project(v, camera);
      const inside = !p.behind && Math.abs(p.nx) < 0.96 && Math.abs(p.ny) < 0.92;
      if (inside) {
        a.style.display = 'none';
        continue;
      }
      let dx = p.nx;
      let dy = p.ny;
      if (p.behind) {
        dx = -dx;
        dy = -dy;
        if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) dy = -1;
      }
      const m = Math.max(Math.abs(dx) / 0.9, Math.abs(dy) / 0.82, 0.001);
      const ex = (dx / m) * 0.5 + 0.5;
      const ey = (-dy / m) * 0.5 + 0.5;
      a.style.display = 'flex';
      a.style.left = (ex * window.innerWidth).toFixed(0) + 'px';
      a.style.top = (ey * window.innerHeight).toFixed(0) + 'px';
      const ang = (Math.atan2(-dy, dx) * 180) / Math.PI;
      (a.lastElementChild as HTMLElement).style.transform = `rotate(${ang.toFixed(0)}deg)`;
    }

    this.drawRadar(h, t);
  }

  setInvuln(on: boolean) {
    if (on !== this.last.inv) {
      this.invBanner.classList.toggle('on', on);
      this.last.inv = on;
    }
  }

  private drawRadar(h: HudState, t: number) {
    const c = this.rctx;
    const S = 260;
    const cx = S / 2;
    const R = S / 2 - 8;
    c.clearRect(0, 0, S, S);
    c.save();
    c.beginPath();
    c.arc(cx, cx, R, 0, Math.PI * 2);
    c.fillStyle = 'rgba(6,14,32,0.62)';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = h.fever ? '#ff5cf0' : '#00f0ff';
    c.stroke();
    c.clip();
    c.strokeStyle = 'rgba(0,240,255,0.2)';
    c.lineWidth = 1;
    for (const r of [R * 0.33, R * 0.66]) {
      c.beginPath();
      c.arc(cx, cx, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(cx, cx - R);
    c.lineTo(cx, cx + R);
    c.moveTo(cx - R, cx);
    c.lineTo(cx + R, cx);
    c.stroke();
    // balayage
    const sw = t * 2.2;
    const grad = c.createConicGradient(sw, cx, cx);
    grad.addColorStop(0, 'rgba(0,240,255,0.28)');
    grad.addColorStop(0.12, 'rgba(0,240,255,0)');
    grad.addColorStop(1, 'rgba(0,240,255,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, S, S);
    const sinH = Math.sin(h.radarHeading);
    const cosH = Math.cos(h.radarHeading);
    const range = 120;
    for (const b of h.radar) {
      const fwd = b.dx * -sinH + b.dz * -cosH;
      const right = b.dx * cosH + b.dz * -sinH;
      let px = (right / range) * R;
      let py = (-fwd / range) * R;
      const d = Math.hypot(px, py);
      let edge = false;
      if (d > R - 10) {
        px *= (R - 10) / d;
        py *= (R - 10) / d;
        edge = true;
      }
      c.fillStyle = BLIP_COL[b.type];
      c.globalAlpha = edge ? 0.55 : 1;
      c.beginPath();
      if (b.type === 'vip') {
        const s = 9 + Math.sin(t * 8) * 1.5;
        c.moveTo(cx + px, cy(py, cx) - s);
        c.lineTo(cx + px + s, cy(py, cx));
        c.lineTo(cx + px, cy(py, cx) + s);
        c.lineTo(cx + px - s, cy(py, cx));
        c.closePath();
      } else c.arc(cx + px, cy(py, cx), b.type === 'giant' ? 8 : 6, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    c.restore();
    // traîneau
    c.fillStyle = '#ff3a2a';
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(cx, cx - 13);
    c.lineTo(cx + 9, cx + 10);
    c.lineTo(cx, cx + 5);
    c.lineTo(cx - 9, cx + 10);
    c.closePath();
    c.fill();
    c.stroke();
  }
}

const cy = (py: number, cx: number) => cx + py;
