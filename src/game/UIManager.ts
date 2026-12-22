// ============================================================================
//  UIManager : HUD arcade, réticules 3D vers 2D, radar, commandes tactiles et bilan
// ============================================================================
import * as THREE from 'three';
import type { ChimneyType, GameMode, Vec3 } from './core';
import { MODE_INFO, WISH_NEEDED, localDateKey } from './gameplay';
import { TROPHIES } from './progression';
import type { UiSound } from './ProceduralAudioSynth';
import type { QualityLevel, SaveData } from './save';
import { DAILY_THRESHOLDS, dailyMedal, dailyStreak, recentDays, type DailyMedal } from './daily';
import { SKINS, skinUnlocked, type SleighSkin } from './cosmetics';

export type TouchAction = 'left' | 'right' | 'throttle' | 'brake' | 'drift' | 'jump' | 'gift' | 'snow';
export type SettingKey = 'steerAnalog' | 'autoAccel' | 'leftHanded' | 'vibration' | 'showGhost';

export interface RadarBlip {
  dx: number;
  dz: number;
  type: ChimneyType;
  express?: boolean;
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
  timeAscending: boolean;
  timeLabel: string;
  grappins: number;
}

export interface TitleState {
  mode: GameMode;
  best: number;
  bestTempete: number;
  bestDefi: number;
  dailyToday: number;
  dailyDate: string;
  save: SaveData;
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
  mode: GameMode;
  unlocked: string[];
  contracts: { label: string; progress: number; target: number; done: boolean; points: number }[];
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
    <div class="timer-label" id="timerLabel">SECONDES</div>
    <div class="grappins" id="grappins" hidden></div>
    <div class="timepops" id="timePops"></div>
  </div>

  <div class="hud-tl">
    <div class="lbl">SCORE</div>
    <div class="score" id="score">0</div>
    <div class="wish" id="wishBox">
      <span class="wish-ico" aria-hidden="true">★</span><span class="wish-t">VOEU</span><span class="wish-n" id="wishN">0/10</span>
      <div class="wish-bar"><i id="wishBar"></i></div>
    </div>
    <div class="combo" id="combo">
      <span class="combo-t">COMBO</span><span class="combo-n" id="comboN">x1</span>
      <div class="combo-bar"><i id="comboBar"></i></div>
    </div>
  </div>

  <div class="hud-tr">
    <div class="lbl">CHEMINÉES</div>
    <div class="deliv"><span id="deliv">0</span><svg class="gift" viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="12" fill="#ff3a5c"/><rect x="2" y="6" width="20" height="4" fill="#ff6a85"/><rect x="10.5" y="6" width="3" height="15" fill="#ffd34d"/><path d="M12 6 C 8 0, 3 3, 8 6 Z M12 6 C 16 0, 21 3, 16 6 Z" fill="#ffd34d"/></svg></div>
    <div class="hud-btns">
      <button class="mute" id="muteBtn" type="button">COUPER LE SON <u>M</u></button>
      <button class="pause-btn" id="pauseBtn" type="button">Pause</button>
    </div>
  </div>

  <div class="hud-bl">
    <div class="ctl-title">COMMANDES</div>
    <div class="ctl"><b>ZQSD / ←↑↓→</b> Piloter</div>
    <div class="ctl"><b>SHIFT</b> Drift · Tonneau en l'air</div>
    <div class="ctl"><b>ESPACE</b> Saut</div>
    <div class="ctl"><b>CLIC G / E</b> Cadeau</div>
    <div class="ctl"><b>CLIC D / F</b> Boule de neige</div>
    <div class="ctl"><b>P / ÉCHAP</b> Pause</div>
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
  <div class="district-banner" id="districtBanner" aria-live="polite"></div>
  <div class="countdown" id="countdown"></div>
  <div class="invuln" id="invBanner">ULTRA-BOOST · INVINCIBLE</div>

  <div class="touch-controls" aria-label="Commandes tactiles">
    <div class="touch-pad touch-pad-left" role="group" aria-label="Piloter le traîneau">
      <button type="button" class="touch-btn wide" data-touch="brake" aria-label="Freiner">Freiner</button>
      <button type="button" class="touch-btn" data-touch="left" aria-label="Tourner à gauche"><span aria-hidden="true">◀</span></button>
      <button type="button" class="touch-btn" data-touch="right" aria-label="Tourner à droite"><span aria-hidden="true">▶</span></button>
      <div class="touch-steer" id="touchSteer" role="group" aria-label="Piloter par glissement" hidden>
        <span class="touch-steer-knob" id="touchSteerKnob" aria-hidden="true"></span>
        <span class="touch-steer-label" aria-hidden="true">GLISSER</span>
      </div>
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
    <div class="modes" role="group" aria-label="Mode de jeu">
      <button type="button" class="mode-btn active" data-mode="tournee" aria-pressed="true">TOURNÉE 60 s</button>
      <button type="button" class="mode-btn" data-mode="tempete" aria-pressed="false">TEMPÊTE</button>
      <button type="button" class="mode-btn" data-mode="defi" aria-pressed="false">DÉFI DU JOUR</button>
    </div>
    <div class="mode-desc" id="modeDesc">60 secondes, étoiles, vœux et Dernière Tournée.</div>
    <button class="btn-start" id="startBtn" type="button"><span>LANCER LES RÉACTEURS</span></button>
    <div class="t-tools">
      <button type="button" class="tool-btn" id="ghostBtn" hidden>DÉFIER LE RECORD</button>
      <button type="button" class="tool-btn" id="carnetBtn">CARNET DE TOURNÉE</button>
      <button type="button" class="tool-btn" id="settingsBtn">RÉGLAGES</button>
    </div>
    <div class="t-keys">
      <div><b>ZQSD</b> / <b>FLÈCHES</b> piloter</div>
      <div><b>SHIFT</b> drift (3 paliers) · tonneau en l'air</div>
      <div><b>ESPACE</b> saut · sautez sur les guirlandes pour le <b>GRIND</b></div>
      <div><b>CLIC G</b> / <b>E</b> cadeau · <b>CLIC D</b> / <b>F</b> boule de neige</div>
      <div><b>P / ÉCHAP</b> pause · <b>MANETTE</b> compatible</div>
    </div>
    <div class="t-touch-hint">Commandes tactiles à l'écran : pilotez, accélérez, sautez, lancez cadeaux et boules de neige.</div>
    <div class="t-hint">Appuyez sur ENTRÉE ou ESPACE pour démarrer</div>
    <div class="t-credit">Création : Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes 3D et musiques générés par IA, effets sonores synthétisés en Web Audio.</div>
  </div>
</div>

<div class="screen results" id="results">
  <div class="res-inner">
    <div class="res-kicker" id="resKicker">TOURNÉE TERMINÉE</div>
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
    <div class="res-actions">
      <button class="btn-start" id="restartBtn" type="button"><span>Relancer instantanément</span></button>
      <button class="btn-secondary" id="replaySeedBtn" type="button">Rejouer la même ville</button>
      <button class="btn-secondary" id="menuBtn" type="button">Changer de mode</button>
    </div>
    <div class="res-trophies" id="resTrophies"></div>
    <div class="res-contracts" id="resContracts" hidden></div>
    <div class="res-credit">Création : Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes 3D et musiques générés par IA, effets sonores synthétisés en Web Audio.</div>
  </div>
</div>

<div class="screen pause" id="pauseScreen" role="dialog" aria-modal="true" aria-labelledby="pauseTitle" hidden>
  <div class="pause-inner">
    <div class="pause-kicker" id="pauseKicker">PARTIE SUSPENDUE</div>
    <h2 id="pauseTitle">PAUSE</h2>
    <div class="pause-actions">
      <button class="btn-start" id="pauseResume" type="button"><span>Reprendre</span></button>
      <button class="btn-secondary" id="pauseRestart" type="button">Recommencer</button>
      <button class="btn-secondary" id="pauseMenu" type="button">Quitter vers le titre</button>
    </div>
    <p class="pause-note">La partie reprend après un court décompte.</p>
    <div class="pause-contracts" id="pauseContracts" hidden></div>
  </div>
</div>

<div class="tutorial-tip" id="tutorialTip" hidden>
  <span id="tutorialText"></span>
  <button type="button" id="tutorialClose">Compris</button>
</div>

<div class="panel" id="carnetPanel" role="dialog" aria-modal="true" aria-labelledby="carnetTitle" hidden>
  <div class="panel-inner">
    <div class="panel-head">
      <h2 id="carnetTitle">CARNET DE TOURNÉE</h2>
      <button type="button" class="panel-close" id="carnetClose" aria-label="Fermer le carnet">✕</button>
    </div>
    <div class="panel-stats" id="carnetStats"></div>
    <h3 class="panel-sub">DÉFI DU JOUR</h3>
    <div class="daily-box">
      <div class="daily-streak" id="dailyStreak"></div>
      <div class="daily-grid" id="dailyGrid"></div>
      <p class="panel-note" id="dailyNote"></p>
    </div>
    <h3 class="panel-sub">LIVRÉE DU TRAÎNEAU</h3>
    <div class="skin-list" id="skinList"></div>
    <h3 class="panel-sub">TROPHÉES <span id="trophyCount"></span></h3>
    <ul class="trophy-list" id="trophyList"></ul>
    <h3 class="panel-sub">MEILLEURS SCORES</h3>
    <div class="top5" id="top5List"></div>
  </div>
</div>

<div class="panel" id="settingsPanel" role="dialog" aria-modal="true" aria-labelledby="settingsTitle" hidden>
  <div class="panel-inner small">
    <div class="panel-head">
      <h2 id="settingsTitle">RÉGLAGES</h2>
      <button type="button" class="panel-close" id="settingsClose" aria-label="Fermer les réglages">✕</button>
    </div>
    <label class="slider-row" for="musicVol">Musique <span id="musicVolVal">100 %</span></label>
    <input type="range" id="musicVol" min="0" max="100" step="5" value="100" aria-label="Volume de la musique" />
    <label class="slider-row" for="sfxVol">Effets <span id="sfxVolVal">100 %</span></label>
    <input type="range" id="sfxVol" min="0" max="100" step="5" value="100" aria-label="Volume des effets" />
    <label class="slider-row" for="ambVol">Ambiance <span id="ambVolVal">100 %</span></label>
    <input type="range" id="ambVol" min="0" max="100" step="5" value="100" aria-label="Volume de l'ambiance" />
    <h3 class="panel-sub">AFFICHAGE</h3>
    <label class="select-row" for="qualitySelect">Qualité graphique</label>
    <select id="qualitySelect">
      <option value="auto">Automatique</option>
      <option value="low">Basse</option>
      <option value="medium">Moyenne</option>
      <option value="high">Haute</option>
    </select>
    <h3 class="panel-sub">COMMANDES</h3>
    <label class="check-row" for="optSteerAnalog"><input type="checkbox" id="optSteerAnalog" /><span>Pilotage tactile par glissement</span></label>
    <label class="check-row" for="optAutoAccel"><input type="checkbox" id="optAutoAccel" /><span>Accélération automatique</span></label>
    <label class="check-row" for="optLeftHanded"><input type="checkbox" id="optLeftHanded" /><span>Mode gaucher</span></label>
    <label class="check-row" for="optVibration"><input type="checkbox" id="optVibration" /><span>Vibration (Android)</span></label>
    <label class="check-row" for="optShowGhost"><input type="checkbox" id="optShowGhost" /><span>Fantôme du record</span></label>
    <button type="button" class="btn-secondary tip-replay" id="replayTipsBtn">Revoir les conseils</button>
    <p class="panel-note" id="settingsStatus" aria-live="polite"></p>
    <p class="panel-note">Le bouton M ou COUPER LE SON coupe tout immédiatement. La manette est reconnue automatiquement.</p>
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
  private last = { score: -1, mult: -1, deliv: -1, timeTxt: '', speed: -1, danger: false, fever: false, inv: false, climax: false, wishStars: -1, timeLabel: '', grappins: -2 };
  private muteBtn!: HTMLElement;
  private titleBest!: HTMLElement;
  private timerLabel!: HTMLElement;
  private grappinsEl!: HTMLElement;
  private modeDesc!: HTMLElement;
  private modeButtons: HTMLButtonElement[] = [];
  private carnetPanel!: HTMLElement;
  private settingsPanel!: HTMLElement;
  private carnetStats!: HTMLElement;
  private trophyCount!: HTMLElement;
  private trophyList!: HTMLElement;
  private top5List!: HTMLElement;
  private musicSlider!: HTMLInputElement;
  private sfxSlider!: HTMLInputElement;
  private ambSlider!: HTMLInputElement;
  private musicVal!: HTMLElement;
  private sfxVal!: HTMLElement;
  private ambVal!: HTMLElement;
  private resKicker!: HTMLElement;
  private resTrophies!: HTMLElement;
  private lastPanelOpener: HTMLElement | null = null;
  private mode: GameMode = 'tournee';
  private wrap!: HTMLElement;
  private pauseEl!: HTMLElement;
  private pauseKicker!: HTMLElement;
  private touchSteer!: HTMLElement;
  private touchSteerKnob!: HTMLElement;
  private optSteerAnalog!: HTMLInputElement;
  private optAutoAccel!: HTMLInputElement;
  private optLeftHanded!: HTMLInputElement;
  private optVibration!: HTMLInputElement;
  private tutorialTip!: HTMLElement;
  private tutorialText!: HTMLElement;
  private ghostBtn!: HTMLElement;
  private optShowGhost!: HTMLInputElement;
  private resContracts!: HTMLElement;
  private pauseContracts!: HTMLElement;
  private dailyStreak!: HTMLElement;
  private dailyGrid!: HTMLElement;
  private dailyNote!: HTMLElement;
  private skinList!: HTMLElement;
  private qualitySelect!: HTMLSelectElement;
  private districtBanner!: HTMLElement;
  private settingsStatus!: HTMLElement;

  constructor(
    private root: HTMLElement,
    private handlers: {
      onStart: () => void;
      onRestart: () => void;
      onMenu: () => void;
      onSelectMode: (mode: GameMode) => void;
      onVolume: (kind: 'music' | 'sfx' | 'ambience', value: number) => void;
      onMute: () => boolean;
      onTouch: (action: TouchAction, pressed: boolean) => void;
      onPause: () => void;
      onResume: () => void;
      onSetting: (key: SettingKey, value: boolean) => void;
      onSteer: (value: number) => void;
      onReplayTips: () => void;
      onTipClose: () => void;
      onSelectSkin: (skin: SleighSkin) => void;
      onGhostChallenge: () => void;
      onReplaySeed: () => void;
      onQuality: (quality: QualityLevel) => void;
      onUi?: (kind: UiSound) => void;
    },
  ) {
    const wrap = document.createElement('div');
    wrap.className = 'ui-root';
    wrap.innerHTML = TEMPLATE;
    root.appendChild(wrap);
    this.wrap = wrap;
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
    this.timerLabel = this.el('timerLabel');
    this.grappinsEl = this.el('grappins');
    this.modeDesc = this.el('modeDesc');
    this.carnetPanel = this.el('carnetPanel');
    this.settingsPanel = this.el('settingsPanel');
    this.carnetStats = this.el('carnetStats');
    this.trophyCount = this.el('trophyCount');
    this.trophyList = this.el('trophyList');
    this.top5List = this.el('top5List');
    this.musicSlider = this.el('musicVol') as unknown as HTMLInputElement;
    this.sfxSlider = this.el('sfxVol') as unknown as HTMLInputElement;
    this.ambSlider = this.el('ambVol') as unknown as HTMLInputElement;
    this.musicVal = this.el('musicVolVal');
    this.sfxVal = this.el('sfxVolVal');
    this.ambVal = this.el('ambVolVal');
    this.resKicker = this.el('resKicker');
    this.resTrophies = this.el('resTrophies');
    this.modeButtons = Array.from(this.root.querySelectorAll<HTMLButtonElement>('.mode-btn'));
    this.pauseEl = this.el('pauseScreen');
    this.pauseKicker = this.el('pauseKicker');
    this.touchSteer = this.el('touchSteer');
    this.touchSteerKnob = this.el('touchSteerKnob');
    this.optSteerAnalog = this.el('optSteerAnalog') as unknown as HTMLInputElement;
    this.optAutoAccel = this.el('optAutoAccel') as unknown as HTMLInputElement;
    this.optLeftHanded = this.el('optLeftHanded') as unknown as HTMLInputElement;
    this.optVibration = this.el('optVibration') as unknown as HTMLInputElement;
    this.tutorialTip = this.el('tutorialTip');
    this.tutorialText = this.el('tutorialText');
    this.ghostBtn = this.el('ghostBtn');
    this.optShowGhost = this.el('optShowGhost') as unknown as HTMLInputElement;
    this.resContracts = this.el('resContracts');
    this.pauseContracts = this.el('pauseContracts');
    this.dailyStreak = this.el('dailyStreak');
    this.dailyGrid = this.el('dailyGrid');
    this.dailyNote = this.el('dailyNote');
    this.skinList = this.el('skinList');
    this.qualitySelect = this.el('qualitySelect') as unknown as HTMLSelectElement;
    this.districtBanner = this.el('districtBanner');
    this.settingsStatus = this.el('settingsStatus');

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
    this.el('menuBtn').addEventListener('click', () => {
      this.handlers.onUi?.('back');
      this.handlers.onMenu();
    });
    for (const btn of this.modeButtons) {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as GameMode;
        this.handlers.onUi?.('click');
        this.handlers.onSelectMode(mode);
      });
    }
    const carnetBtn = this.el('carnetBtn');
    carnetBtn.addEventListener('click', () => {
      this.handlers.onUi?.('click');
      this.openPanel(this.carnetPanel, carnetBtn);
    });
    const settingsBtn = this.el('settingsBtn');
    settingsBtn.addEventListener('click', () => {
      this.handlers.onUi?.('click');
      this.openPanel(this.settingsPanel, settingsBtn);
    });
    this.el('carnetClose').addEventListener('click', () => {
      this.handlers.onUi?.('back');
      this.closePanels();
    });
    this.el('settingsClose').addEventListener('click', () => {
      this.handlers.onUi?.('back');
      this.closePanels();
    });
    this.el('pauseBtn').addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.handlers.onPause();
    });
    this.el('pauseResume').addEventListener('click', () => {
      this.handlers.onUi?.('click');
      this.handlers.onResume();
    });
    this.el('pauseRestart').addEventListener('click', () => {
      this.handlers.onUi?.('confirm');
      this.handlers.onRestart();
    });
    this.el('pauseMenu').addEventListener('click', () => {
      this.handlers.onUi?.('back');
      this.handlers.onMenu();
    });
    const bindOpt = (input: HTMLInputElement, key: SettingKey) => {
      input.addEventListener('change', () => {
        this.handlers.onUi?.('click');
        this.handlers.onSetting(key, input.checked);
      });
    };
    bindOpt(this.optSteerAnalog, 'steerAnalog');
    bindOpt(this.optAutoAccel, 'autoAccel');
    bindOpt(this.optLeftHanded, 'leftHanded');
    bindOpt(this.optVibration, 'vibration');
    bindOpt(this.optShowGhost, 'showGhost');
    this.qualitySelect.addEventListener('change', () => {
      this.handlers.onUi?.('click');
      this.handlers.onQuality(this.qualitySelect.value as QualityLevel);
    });
    this.el('ghostBtn').addEventListener('click', () => {
      this.handlers.onUi?.('start');
      this.handlers.onGhostChallenge();
    });
    this.el('replaySeedBtn').addEventListener('click', () => {
      this.handlers.onUi?.('confirm');
      this.handlers.onReplaySeed();
    });
    this.skinList.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-skin]');
      if (!btn || btn.disabled) return;
      this.handlers.onUi?.('confirm');
      this.handlers.onSelectSkin(btn.dataset.skin as SleighSkin);
    });
    this.el('replayTipsBtn').addEventListener('click', () => {
      this.handlers.onUi?.('click');
      this.handlers.onReplayTips();
    });
    this.el('tutorialClose').addEventListener('click', () => {
      this.handlers.onUi?.('back');
      this.handlers.onTipClose();
    });
    this.musicSlider.addEventListener('input', () => {
      const v = Math.max(0, Math.min(100, Number(this.musicSlider.value) || 0));
      this.musicVal.textContent = `${v} %`;
      this.handlers.onVolume('music', v / 100);
    });
    this.sfxSlider.addEventListener('input', () => {
      const v = Math.max(0, Math.min(100, Number(this.sfxSlider.value) || 0));
      this.sfxVal.textContent = `${v} %`;
      this.handlers.onVolume('sfx', v / 100);
    });
    this.ambSlider.addEventListener('input', () => {
      const v = Math.max(0, Math.min(100, Number(this.ambSlider.value) || 0));
      this.ambVal.textContent = `${v} %`;
      this.handlers.onVolume('ambience', v / 100);
    });
    window.addEventListener('keydown', this.onWindowKey);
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

    // Pilotage tactile analogique par glissement horizontal.
    let steerActive = false;
    const updateSteer = (clientX: number) => {
      const rect = this.touchSteer.getBoundingClientRect();
      if (rect.width <= 0) return;
      let raw = ((clientX - rect.left) / rect.width) * 2 - 1;
      raw = Math.max(-1, Math.min(1, raw));
      const dead = 0.12;
      const value = Math.abs(raw) <= dead ? 0 : Math.sign(raw) * ((Math.abs(raw) - dead) / (1 - dead));
      const travel = Math.max(8, rect.width / 2 - 18);
      this.touchSteerKnob.style.transform = `translate(-50%, -50%) translateX(${(value * travel).toFixed(1)}px)`;
      this.handlers.onSteer(value);
    };
    const endSteer = () => {
      if (!steerActive) return;
      steerActive = false;
      this.touchSteer.classList.remove('active');
      this.touchSteerKnob.style.transform = 'translate(-50%, -50%)';
      this.handlers.onSteer(0);
    };
    this.touchSteer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      steerActive = true;
      this.touchSteer.classList.add('active');
      try {
        this.touchSteer.setPointerCapture(e.pointerId);
      } catch {
        /* pointeur synthetique sans capture */
      }
      updateSteer(e.clientX);
    });
    this.touchSteer.addEventListener('pointermove', (e) => {
      if (!steerActive) return;
      e.preventDefault();
      updateSteer(e.clientX);
    });
    this.touchSteer.addEventListener('pointerup', (e) => {
      e.preventDefault();
      endSteer();
    });
    this.touchSteer.addEventListener('pointercancel', endSteer);
    this.touchSteer.addEventListener('lostpointercapture', endSteer);
    this.touchSteer.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  dispose() {
    window.removeEventListener('keydown', this.onWindowKey);
    this.root.querySelector('.ui-root')?.remove();
  }

  private onWindowKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape' && this.isPanelOpen()) {
      e.preventDefault();
      this.handlers.onUi?.('back');
      this.closePanels();
    }
  };

  isPanelOpen(): boolean {
    return !this.carnetPanel.hidden || !this.settingsPanel.hidden;
  }

  /** Applique les options persistees aux controles et a la mise en page. */
  applySettings(save: SaveData) {
    this.optSteerAnalog.checked = save.steerAnalog;
    this.optAutoAccel.checked = save.autoAccel;
    this.optLeftHanded.checked = save.leftHanded;
    this.optVibration.checked = save.vibration;
    this.optShowGhost.checked = save.showGhost;
    this.qualitySelect.value = save.quality;
    this.wrap.classList.toggle('left-handed', save.leftHanded);
    for (const btn of Array.from(this.root.querySelectorAll<HTMLElement>('[data-touch="left"], [data-touch="right"]'))) {
      btn.hidden = save.steerAnalog;
    }
    this.touchSteer.hidden = !save.steerAnalog;
    if (!save.steerAnalog) {
      this.touchSteer.classList.remove('active');
      this.touchSteerKnob.style.transform = 'translate(-50%, -50%)';
    }
  }

  showPause(auto = false) {
    this.pauseKicker.textContent = auto ? 'PAUSE AUTOMATIQUE' : 'PARTIE SUSPENDUE';
    this.pauseEl.hidden = false;
    this.hud.setAttribute('inert', '');
    this.tutorialTip.setAttribute('inert', '');
    (this.el('pauseResume') as HTMLElement).focus();
  }

  hidePause() {
    if (this.pauseEl.hidden) return;
    this.pauseEl.hidden = true;
    this.hud.removeAttribute('inert');
    this.tutorialTip.removeAttribute('inert');
    const active = document.activeElement as HTMLElement | null;
    if (active && this.pauseEl.contains(active)) active.blur();
  }

  setPauseContracts(items: { label: string; progress: number; target: number; done: boolean; points: number }[]) {
    this.pauseContracts.replaceChildren();
    if (!items.length) {
      this.pauseContracts.hidden = true;
      return;
    }
    const title = document.createElement('b');
    title.textContent = 'CONTRATS DE LA TOURNÉE';
    const ul = document.createElement('ul');
    for (const it of items) {
      const li = document.createElement('li');
      li.textContent = `${it.done ? '✓' : '○'} ${it.label} (${Math.min(it.progress, it.target)}/${it.target})${it.done ? ' +' + it.points : ''}`;
      li.className = it.done ? 'done' : '';
      ul.append(li);
    }
    this.pauseContracts.append(title, ul);
    this.pauseContracts.hidden = false;
  }

  setSettingsStatus(text: string) {
    this.settingsStatus.textContent = text;
  }

  showDistrict(text: string) {
    this.districtBanner.textContent = text;
    this.districtBanner.classList.remove('on');
    void this.districtBanner.offsetWidth;
    this.districtBanner.classList.add('on');
  }

  showTip(text: string) {
    this.tutorialText.textContent = text;
    this.tutorialTip.hidden = false;
  }

  hideTip() {
    this.tutorialTip.hidden = true;
  }

  private openPanel(panel: HTMLElement, opener: HTMLElement) {
    this.closePanels();
    this.lastPanelOpener = opener;
    this.titleEl.setAttribute('inert', '');
    panel.hidden = false;
    const close = panel.querySelector('.panel-close') as HTMLElement | null;
    close?.focus();
  }

  private closePanels() {
    const wasOpen = this.isPanelOpen();
    this.carnetPanel.hidden = true;
    this.settingsPanel.hidden = true;
    this.titleEl.removeAttribute('inert');
    if (wasOpen) this.lastPanelOpener?.focus();
  }

  private renderCarnet(save: SaveData) {
    const st = save.stats;
    const tiles: [string, string][] = [
      [String(st.runs), 'Tournées'],
      [String(st.delivered), 'Cheminées livrées'],
      [String(st.letters), 'Lettres'],
      [String(st.stars), 'Étoiles'],
      [String(st.wishes), 'Vœux exaucés'],
      [String(st.tricks), 'Figures'],
      ['x' + Math.max(1, st.bestCombo), 'Meilleur combo'],
      [st.distanceKm.toFixed(1) + ' km', 'Distance'],
    ];
    this.carnetStats.replaceChildren();
    for (const [val, label] of tiles) {
      const d = document.createElement('div');
      const b = document.createElement('b');
      b.textContent = val;
      const sp = document.createElement('span');
      sp.textContent = label;
      d.append(b, sp);
      this.carnetStats.append(d);
    }
    const today = localDateKey(new Date());
    const streak = dailyStreak(save.dailyLog, today);
    const todayScore = save.dailyLog[today] ?? 0;
    const todayMedal = todayScore > 0 ? dailyMedal(todayScore) : 'none';
    const medalName = (m: DailyMedal) => (m === 'gold' ? 'Or' : m === 'silver' ? 'Argent' : m === 'bronze' ? 'Bronze' : '');
    this.dailyStreak.textContent = `Série : ${streak} jour${streak > 1 ? 's' : ''} · Aujourd'hui : ${Math.round(todayScore).toLocaleString('fr-FR')} pts${todayMedal !== 'none' ? ' · ' + medalName(todayMedal) : ''}`;
    this.dailyNote.textContent = `Paliers : Bronze ${DAILY_THRESHOLDS.bronze.toLocaleString('fr-FR')} pts · Argent ${DAILY_THRESHOLDS.silver.toLocaleString('fr-FR')} pts · Or ${DAILY_THRESHOLDS.gold.toLocaleString('fr-FR')} pts`;
    this.dailyGrid.replaceChildren();
    for (const day of recentDays(save.dailyLog, today, 7)) {
      const cell = document.createElement('div');
      cell.className = `daily-day${day.played ? ' played' : ''}${day.medal !== 'none' ? ' medal-' + day.medal : ''}`;
      cell.setAttribute('aria-label', `${day.dateKey} : ${day.played ? Math.round(day.score).toLocaleString('fr-FR') + ' points' : 'non joué'}`);
      const wd = document.createElement('span');
      wd.className = 'daily-wd';
      wd.textContent = new Date(day.dateKey + 'T00:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'UTC' });
      const num = document.createElement('b');
      num.textContent = day.dateKey.slice(8);
      const sc = document.createElement('span');
      sc.className = 'daily-sc';
      sc.textContent = day.played ? (day.score >= 1000 ? (day.score / 1000).toFixed(1).replace('.', ',') + 'k' : String(Math.round(day.score))) : '·';
      cell.append(wd, num, sc);
      this.dailyGrid.append(cell);
    }
    this.skinList.replaceChildren();
    const trophies = save.trophies.length;
    const effectiveSkin = skinUnlocked(save.skin, trophies) ? save.skin : 'classic';
    for (const skin of SKINS) {
      const unlocked = skinUnlocked(skin.id, trophies);
      const active = unlocked && effectiveSkin === skin.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skin-btn${active ? ' active' : ''}`;
      btn.dataset.skin = skin.id;
      btn.disabled = !unlocked;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      const sw = document.createElement('span');
      sw.className = 'skin-swatch';
      sw.style.background = `#${skin.hull.toString(16).padStart(6, '0')}`;
      sw.setAttribute('aria-hidden', 'true');
      const nm = document.createElement('span');
      nm.className = 'skin-name';
      nm.textContent = skin.name;
      const st = document.createElement('span');
      st.className = 'skin-state';
      st.textContent = unlocked ? (active ? 'Équipée' : 'Choisir') : `Verrouillée, ${skin.unlockTrophies} trophées`;
      btn.append(sw, nm, st);
      this.skinList.append(btn);
    }
    const unlockedCount = TROPHIES.filter((tr) => save.trophies.includes(tr.id)).length;
    this.trophyCount.textContent = `${unlockedCount}/${TROPHIES.length}`;
    this.trophyList.replaceChildren();
    for (const tr of TROPHIES) {
      const unlocked = save.trophies.includes(tr.id);
      const li = document.createElement('li');
      li.className = unlocked ? 'unlocked' : '';
      const badge = document.createElement('span');
      badge.textContent = unlocked ? '★' : '☆';
      badge.setAttribute('aria-hidden', 'true');
      const body = document.createElement('div');
      const name = document.createElement('b');
      name.textContent = tr.name;
      const desc = document.createElement('span');
      desc.textContent = tr.description + (unlocked ? ' (débloqué)' : ' (verrouillé)');
      body.append(name, desc);
      li.append(badge, body);
      this.trophyList.append(li);
    }
    this.top5List.replaceChildren();
    for (const mode of ['tournee', 'tempete', 'defi'] as const) {
      const box = document.createElement('div');
      const title = document.createElement('b');
      title.textContent = MODE_INFO[mode].name;
      box.append(title);
      const scores = save.top5[mode];
      if (scores.length === 0) {
        const p = document.createElement('span');
        p.textContent = 'Aucun score';
        box.append(p);
      } else {
        const ol = document.createElement('ol');
        for (const sc of scores) {
          const li = document.createElement('li');
          li.textContent = Math.floor(sc).toLocaleString('fr-FR') + ' pts';
          ol.append(li);
        }
        box.append(ol);
      }
      this.top5List.append(box);
    }
  }

  /** Met a jour l'ecran titre : mode selectionne, records et panneaux. */
  setTitleState(state: TitleState) {
    this.mode = state.mode;
    for (const btn of this.modeButtons) {
      const on = btn.dataset.mode === state.mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    this.modeDesc.textContent = MODE_INFO[state.mode].description;
    if (state.mode === 'tournee') this.titleBest.textContent = `RECORD : ${Math.floor(state.best).toLocaleString('fr-FR')} PTS`;
    else if (state.mode === 'tempete') this.titleBest.textContent = `MEILLEUR SCORE : ${Math.floor(state.bestTempete).toLocaleString('fr-FR')} PTS`;
    else this.titleBest.textContent = `DÉFI DU JOUR : ${Math.floor(state.dailyToday).toLocaleString('fr-FR')} PTS`;
    const ghost = state.save.ghosts[state.mode];
    const ghostAvailable = !!ghost && (state.mode !== 'defi' || ghost.dateKey === state.dailyDate);
    this.ghostBtn.hidden = !ghostAvailable;
    this.renderCarnet(state.save);
    const mv = Math.round(state.save.musicVolume * 100);
    const sv = Math.round(state.save.sfxVolume * 100);
    const av = Math.round(state.save.ambienceVolume * 100);
    this.musicSlider.value = String(mv);
    this.sfxSlider.value = String(sv);
    this.ambSlider.value = String(av);
    this.musicVal.textContent = `${mv} %`;
    this.sfxVal.textContent = `${sv} %`;
    this.ambVal.textContent = `${av} %`;
    this.applySettings(state.save);
  }

  /** Volume courant du mode (pour le debug). */
  getMode(): GameMode {
    return this.mode;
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
  showTitle() {
    this.closePanels();
    this.hidePause();
    this.hideTip();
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
    this.hidePause();
    this.resKicker.textContent = r.mode === 'tempete' ? 'TEMPÊTE TERMINÉE' : r.mode === 'defi' ? 'DÉFI DU JOUR TERMINÉ' : 'TOURNÉE TERMINÉE';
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
    const names = r.unlocked.map((id) => TROPHIES.find((tr) => tr.id === id)?.name).filter((n): n is string => !!n);
    this.resTrophies.textContent = names.length > 0 ? `TROPHÉE${names.length > 1 ? 'S' : ''} DÉBLOQUÉ${names.length > 1 ? 'S' : ''} : ${names.join(' · ')}` : '';
    this.resTrophies.style.display = names.length > 0 ? 'block' : 'none';
    this.resContracts.replaceChildren();
    if (r.contracts.length > 0) {
      const title = document.createElement('b');
      title.textContent = 'CONTRATS DE LA TOURNÉE';
      const ul = document.createElement('ul');
      for (const it of r.contracts) {
        const li = document.createElement('li');
        li.className = it.done ? 'done' : '';
        li.textContent = `${it.done ? '✓' : '○'} ${it.label} (${Math.min(it.progress, it.target)}/${it.target})${it.done ? ' +' + it.points + ' pts' : ''}`;
        ul.append(li);
      }
      this.resContracts.append(title, ul);
      this.resContracts.hidden = false;
    } else this.resContracts.hidden = true;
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
    const danger = !h.timeAscending && secs < 10 && secs > 0;
    if (danger !== L.danger) {
      this.timer.classList.toggle('danger', danger);
      L.danger = danger;
    }
    if (h.timeLabel !== L.timeLabel) {
      this.timerLabel.textContent = h.timeLabel;
      L.timeLabel = h.timeLabel;
    }
    if (h.grappins !== L.grappins) {
      if (h.grappins >= 0) {
        this.grappinsEl.hidden = false;
        this.grappinsEl.textContent = `GRAPPINS ${'❄'.repeat(h.grappins)}${'·'.repeat(Math.max(0, 3 - h.grappins))}`;
      } else this.grappinsEl.hidden = true;
      L.grappins = h.grappins;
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
      if (b.express) {
        c.globalAlpha = 1;
        c.strokeStyle = '#ffd34d';
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(cx + px, cy(py, cx), 11 + Math.sin(t * 9) * 2, 0, Math.PI * 2);
        c.stroke();
      }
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
