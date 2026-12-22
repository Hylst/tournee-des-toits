// ============================================================================
//  GameEngine : boucle principale (pas fixe accumulé), machine d'états, score / combo / fever,
//  difficulté adaptative. États : TITLE_ORBIT → COUNTDOWN → PLAYING ⇄ HITSTOP → TIME_OVER
// ============================================================================
import * as THREE from 'three';
import { CHUNK_PITCH, FIXED_DELTA, clamp, damp, lerp, v3, type ChimneyData, type District, type GameMode, type GameStateName, type SleighInput, type StarData, type Vec3 } from './core';
import { EXPRESS_DURATION, EXPRESS_FIRST, EXPRESS_PERIOD, STORM_GRAPPINS, TrickTracker, WishMeter, dailySeed, districtForChunk, localDateKey, pickWishEffect, shouldSpawnExpress, shouldStartClimax, spatialPan, type WishEffect } from './gameplay';
import { recordRun } from './progression';
import { SleighPhysicsEngine, type PhysEvent, type SleighState } from './SleighPhysicsEngine';
import { VerticalCityGenerator } from './VerticalCityGenerator';
import { BallisticsAndChimneys, type BallisticEvent } from './BallisticsAndChimneys';
import { VFXAndCameraRig } from './VFXAndCameraRig';
import { ProceduralAudioSynth } from './ProceduralAudioSynth';
import { UIManager, rankFor, type HudState, type RadarBlip, type SettingKey, type TouchAction } from './UIManager';
import { Atmosphere, buildEnvironmentMap } from './Atmosphere';
import { SleighModel } from './SleighModel';
import { defaultSave, readSave, writeSave, type QualityLevel, type SaveData } from './save';
import { mapGamepad, mergeSteer, type GamepadInput, type GamepadSnapshot } from './controls';
import { ContractTracker, makeContracts, type ContractDef } from './contracts';
import { GHOST_MAX_SAMPLES, GHOST_SAMPLE_INTERVAL, appendGhostSample, type GhostRun, type GhostSample } from './ghost';
import { skinById, skinUnlocked, type SleighSkin, type SkinDef } from './cosmetics';
import { resolveQuality, type QualitySettings } from './quality';
import { GhostView } from './GhostView';

const START_Z = -4;
const RUN_TIME = 60;
const TIER_TINT = [0xcfe6ff, 0x6ab4ff, 0xffa040, 0xc890ff];
const DISTRICT_LABELS: Record<District, string> = { marche: 'MARCHÉ DE NOËL', vieille: 'VIEILLE VILLE', quais: 'QUAIS GELÉS' };
const TUTORIAL_TIPS = [
  'Drift : maintiens Shift ou le bouton Drift en tournant pour monter les trois paliers.',
  'Saut : Espace ou Sauter. Saute sur une guirlande pour grinder et gagner du turbo.',
  'Lance tes cadeaux (E ou Cadeau) et une boule de neige (F ou Neige) sur les cheminées en feu.',
];

export class GameEngine {
  state: GameStateName = 'TITLE_ORBIT';

  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private atmosphere!: Atmosphere;
  private city!: VerticalCityGenerator;
  private physics = new SleighPhysicsEngine();
  private model!: SleighModel;
  private ballistics!: BallisticsAndChimneys;
  private vfx!: VFXAndCameraRig;
  private audio = new ProceduralAudioSynth();
  private ui!: UIManager;

  private raf = 0;
  private lastNow = 0;
  private time = 0;
  private acc = 0;
  private disposed = false;
  private w = 1;
  private h = 1;

  // entrées
  private keys = new Set<string>();
  private jumpQ = false;
  private giftQ = false;
  private snowQ = false;
  private mouseHeld = [false, false, false];
  private mouse = new THREE.Vector2();
  private mouseLast = -99;
  private raycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private aimVec = new THREE.Vector3();
  private aimPt: Vec3 = v3();
  private aimValid = false;

  // partie
  private timeLeft = RUN_TIME;
  private score = 0;
  private mult = 1;
  private comboTimer = 0;
  private fever = false;
  private delivered = 0;
  private bestMult = 1;
  private grinds = 0;
  private rolls = 0;
  private playTime = 0;
  private grindPopT = 0;
  private lastBump = -9;
  private lastWarnSec = 99;
  private cdT = 0;
  private cdStep = -1;
  private goT = 0;
  private overT = 0;
  private hitT = 0;
  private difficulty = 0;
  private seedCounter = (Math.random() * 1e9) >>> 0;
  private bestScore = 0;
  private save: SaveData = defaultSave();
  private mode: GameMode = 'tournee';
  private grappins = STORM_GRAPPINS;
  private runFeverTime = 0;
  private lastSeed = 0;
  private resultsUnlocked: string[] = [];
  private touch = { left: false, right: false, throttle: false, brake: false, drift: false };
  private touchSteer = 0;
  private gamepadInput: GamepadInput = { steer: 0, throttle: false, brake: false, drift: false, jump: false, gift: false, snow: false, pause: false };
  private resumeT = 0;
  private resumeStep = -1;
  private tutorialStep = 0;
  private tutorialT = 0;
  private counters = { gifts: 0, snows: 0, jumps: 0, drifts: 0 };
  private wish = new WishMeter();
  private tricks = new TrickTracker();
  private starsCollected = 0;
  private letters = 0;
  private climax = false;
  private driftDonut = false;
  private grindTime = 0;
  private grindGold = false;
  private contracts = new ContractTracker([]);
  private ghostSamples: GhostSample[] = [];
  private ghostClock = 0;
  private activeGhost: GhostRun | null = null;
  private ghostView!: GhostView;
  private nextExpressAt = EXPRESS_FIRST;
  private pendingSeed: number | null = null;
  private quality!: QualitySettings;
  private currentDistrict: District = 'marche';
  private currentSkin: SkinDef = skinById('classic');

  // scratch
  private tmpV = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private rescueTmp = v3();
  private hudState: HudState;
  private radarPool: RadarBlip[] = [];
  private vipPool: Vec3[] = [v3(), v3(), v3()];
  private input: SleighInput = { steer: 0, throttle: false, brake: false, drift: false, jumpPressed: false };
  private grapTo = v3();
  private rescueT = 0;

  constructor(private container: HTMLElement) {
    this.save = readSave();
    this.bestScore = this.save.best;
    this.audio.setMuted(this.save.muted);
    this.audio.setVolumes(this.save.musicVolume, this.save.sfxVolume, this.save.ambienceVolume);
    this.hudState = {
      time: RUN_TIME,
      score: 0,
      mult: 1,
      comboFrac: 0,
      fever: false,
      delivered: 0,
      speedKmh: 0,
      turbo: 0,
      drifting: false,
      driftTier: 0,
      driftFrac: 0,
      boosting: false,
      grinding: false,
      lockPos: null,
      lockSnow: false,
      lockDist: 0,
      lockLabel: '',
      radar: [],
      radarHeading: 0,
      vip: [],
      wishStars: 0,
      wishFrac: 0,
      climax: false,
      timeAscending: false,
      timeLabel: 'SECONDES',
      grappins: -1,
    };
    for (let i = 0; i < 80; i++) this.radarPool.push({ dx: 0, dz: 0, type: 'classic', express: false });

    this.w = container.clientWidth || window.innerWidth;
    this.h = container.clientHeight || window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const coarse = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)').matches : false;
    this.quality = resolveQuality(this.save.quality, window.devicePixelRatio || 1, this.w, coarse);
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    this.renderer.setSize(this.w, this.h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.domElement.className = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    this.atmosphere = new Atmosphere(this.scene);
    this.scene.add(this.atmosphere.group);
    const env = buildEnvironmentMap(this.renderer);

    this.city = new VerticalCityGenerator();
    this.scene.add(this.city.group);
    this.vfx = new VFXAndCameraRig(container, this.w / this.h);
    this.scene.add(this.vfx.group);
    this.model = new SleighModel(env);
    this.scene.add(this.model.group);
    this.ghostView = new GhostView();
    this.scene.add(this.ghostView.group);
    this.applySkin();
    this.ballistics = new BallisticsAndChimneys(this.city, this.vfx);
    this.scene.add(this.ballistics.group);
    this.vfx.resize(this.w, this.h);
    this.applyQuality();

    this.ui = new UIManager(container, {
      onStart: () => this.startFromTitle(),
      onRestart: () => this.restart(),
      onMenu: () => this.returnToTitle(),
      onSelectMode: (mode) => this.selectMode(mode),
      onVolume: (kind, value) => this.setVolume(kind, value),
      onMute: () => this.toggleMute(),
      onTouch: (action, pressed) => this.setTouch(action, pressed),
      onPause: () => this.pauseGame(false),
      onResume: () => this.resumeGame(),
      onSetting: (key, value) => this.setSetting(key, value),
      onSteer: (value) => this.setTouchSteer(value),
      onReplayTips: () => this.replayTips(),
      onTipClose: () => this.dismissTutorial(),
      onSelectSkin: (skin) => this.selectSkin(skin),
      onGhostChallenge: () => this.startGhostChallenge(),
      onReplaySeed: () => this.replaySeed(),
      onQuality: (level) => this.setQuality(level),
      onUi: (kind) => this.audio.ui(kind),
    });

    this.resetRun();
    this.ui.setMuteIcon(this.audio.muted);
    this.ui.setTitleState(this.titleState());
    this.ui.showTitle();
    this.installDebug();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('contextmenu', this.onContext);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  start() {
    this.lastNow = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    this.save = writeSave({ ...this.save, muted });
    return muted;
  }

  private setTouchSteer(value: number) {
    this.touchSteer = clamp(Number.isFinite(value) ? value : 0, -1, 1);
  }

  private setSetting(key: SettingKey, value: boolean) {
    const next: SaveData = { ...this.save };
    if (key === 'steerAnalog') next.steerAnalog = value;
    else if (key === 'autoAccel') next.autoAccel = value;
    else if (key === 'leftHanded') next.leftHanded = value;
    else if (key === 'showGhost') next.showGhost = value;
    else next.vibration = value;
    this.save = writeSave(next);
    if (key === 'steerAnalog' && !value) this.touchSteer = 0;
    if (key === 'vibration' && value) this.vibrate(30);
    this.ui.applySettings(this.save);
  }

  private applySkin() {
    const skin = skinById(this.save.skin);
    const unlocked = skinUnlocked(skin.id, this.save.trophies.length);
    this.currentSkin = unlocked ? skin : skinById('classic');
    this.model.setSkin(this.currentSkin);
  }

  private applyQuality() {
    const coarse = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)').matches : false;
    this.quality = resolveQuality(this.save.quality, window.devicePixelRatio || 1, this.w, coarse);
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    this.renderer.setSize(this.w, this.h);
    this.atmosphere.setQuality(this.quality.snowScale);
    this.vfx.setQuality(this.quality.vfxScale);
  }

  private setQuality(level: QualityLevel) {
    this.save = writeSave({ ...this.save, quality: level });
    this.applyQuality();
    this.ui.applySettings(this.save);
  }

  private selectSkin(skin: SleighSkin) {
    if (!skinUnlocked(skin, this.save.trophies.length)) return;
    this.save = writeSave({ ...this.save, skin });
    this.applySkin();
    this.ui.setTitleState(this.titleState());
  }

  private startGhostChallenge() {
    if (this.state !== 'TITLE_ORBIT') return;
    const g = this.save.ghosts[this.mode];
    if (!g) return;
    if (this.mode === 'defi' && g.dateKey !== localDateKey(new Date())) return;
    this.pendingSeed = g.seed >>> 0;
    this.startFromTitle();
  }

  private replaySeed() {
    if (this.state === 'TITLE_ORBIT' || !Number.isFinite(this.lastSeed)) return;
    this.pendingSeed = this.lastSeed >>> 0;
    this.restart();
  }

  private completeContracts(list: ContractDef[]) {
    for (const def of list) {
      this.addScore(def.points, false, false);
      this.ui.toast(`CONTRAT REMPLI · ${def.label} +${def.points}`, 'gold');
      this.vfx.firework(this.physics.s.x, this.physics.s.y + 2, this.physics.s.z, [0xffd34d, 0x70f0ff, 0xffffff]);
      this.ui.pulseScore();
    }
  }

  private spawnExpress(): boolean {
    if (this.state !== 'PLAYING') return false;
    const s = this.physics.s;
    let best: ChimneyData | null = null;
    let bestScore = Infinity;
    for (const c of this.city.chimneys) {
      if (c.done || c.express || c.burning || c.type === 'giant') continue;
      if (c.z > s.z - 20 || c.z < s.z - 140) continue;
      const score = Math.abs(c.z - (s.z - 65)) + Math.abs(c.x - s.x) * 0.3;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (!best) return false;
    best.express = true;
    best.expressTimer = EXPRESS_DURATION;
    this.ui.toast('COLIS EXPRESS !', 'gold');
    const sl = best.slots[0];
    this.vfx.ring(sl.x, sl.y, sl.z, 0xffd34d, 12, 0.7);
    this.audio.expressAlert(this.panTo(sl.x, sl.z));
    return true;
  }

  private updateExpress(dt: number) {
    const s = this.physics.s;
    for (const c of this.city.chimneys) {
      if (!c.express) continue;
      if (c.done) continue;
      c.expressTimer -= dt;
      if (c.expressTimer <= 0) {
        c.express = false;
        c.expressTimer = 0;
        if (Math.abs(c.z - s.z) < 120) {
          const sl = c.slots[0];
          this.tmpV.set(sl.x, sl.y + 1.5, sl.z);
          this.ui.popup('COLIS EXPRESS MANQUÉ', 'red', this.tmpV, this.vfx.camera);
        }
      }
    }
  }

  private replayTips() {
    this.save = writeSave({ ...this.save, tutorialSeen: false });
    this.ui.applySettings(this.save);
    this.ui.setSettingsStatus('Conseils réactivés pour la prochaine tournée.');
  }

  private dismissTutorial() {
    this.tutorialStep = 0;
    this.ui.hideTip();
    this.markTutorialSeen();
  }

  private markTutorialSeen() {
    if (!this.save.tutorialSeen) this.save = writeSave({ ...this.save, tutorialSeen: true });
  }

  private startTutorial() {
    if (this.save.tutorialSeen) return;
    this.tutorialStep = 1;
    this.tutorialT = 0;
    this.ui.showTip(TUTORIAL_TIPS[0]);
  }

  private advanceTutorial(next: number) {
    this.tutorialStep = next;
    this.tutorialT = 0;
    this.ui.showTip(TUTORIAL_TIPS[next - 1]);
  }

  private updateTutorial(dt: number) {
    if (this.tutorialStep === 0) return;
    this.tutorialT += dt;
    const s = this.physics.s;
    if (this.tutorialStep === 1) {
      if (s.drifting || this.counters.drifts > 0 || this.tutorialT > 7) this.advanceTutorial(2);
    } else if (this.tutorialStep === 2) {
      if (this.counters.jumps > 0 || s.grind || this.tutorialT > 8) this.advanceTutorial(3);
    } else if (this.tutorialStep === 3) {
      if (this.counters.gifts > 0 || this.counters.snows > 0 || this.tutorialT > 8) {
        this.tutorialStep = 0;
        this.ui.hideTip();
        this.markTutorialSeen();
      }
    }
  }

  private vibrate(pattern: number | number[]) {
    if (!this.save.vibration) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    } catch {
      /* vibration indisponible */
    }
  }

  setTouch(action: TouchAction, pressed: boolean) {
    if (action === 'jump') {
      if (pressed && this.state === 'PLAYING') this.jumpQ = true;
      return;
    }
    if (action === 'gift') {
      if (pressed && this.state === 'PLAYING') this.giftQ = true;
      return;
    }
    if (action === 'snow') {
      if (pressed && this.state === 'PLAYING') this.snowQ = true;
      return;
    }
    this.touch[action] = pressed;
  }

  /** API de test, active seulement avec ?debug dans l'URL. */
  private installDebug() {
    if (typeof window === 'undefined' || !window.location.search.includes('debug')) return;
    const engine = this;
    const api = {
      debug: {
        get state() {
          return engine.state;
        },
        get score() {
          return engine.score;
        },
        get delivered() {
          return engine.delivered;
        },
        get gifts() {
          return engine.counters.gifts;
        },
        get snows() {
          return engine.counters.snows;
        },
        get jumps() {
          return engine.counters.jumps;
        },
        get drifts() {
          return engine.counters.drifts;
        },
        get speed() {
          return engine.physics.s.speed;
        },
        get x() {
          return engine.physics.s.x;
        },
        get z() {
          return engine.physics.s.z;
        },
        get heading() {
          return engine.physics.s.heading;
        },
        get timer() {
          return engine.timeLeft;
        },
        get best() {
          return engine.bestScore;
        },
        get muted() {
          return engine.audio.muted;
        },
        get audio() {
          return engine.audio.info();
        },
        get touch() {
          return { ...engine.touch };
        },
        get touchSteer() {
          return engine.touchSteer;
        },
        get steer() {
          return engine.input.steer;
        },
        get gamepad() {
          return { ...engine.gamepadInput };
        },
        get tutorialStep() {
          return engine.tutorialStep;
        },
        get contracts() {
          return engine.contracts.snapshot();
        },
        get ghost() {
          return {
            active: !!engine.activeGhost,
            seed: engine.activeGhost?.seed ?? 0,
            score: engine.activeGhost?.score ?? 0,
            samples: engine.activeGhost?.samples.length ?? 0,
            recorded: engine.ghostSamples.length,
            visible: engine.ghostView.group.visible,
          };
        },
        get express() {
          return engine.city.chimneys.filter((c) => c.express && !c.done).map((c) => ({ id: c.id, z: c.z, timer: c.expressTimer }));
        },
        get dailyLog() {
          return { ...engine.save.dailyLog };
        },
        get district() {
          return engine.currentDistrict;
        },
        get quality() {
          return { level: engine.save.quality, resolved: { ...engine.quality } };
        },
        get stars() {
          return engine.starsCollected;
        },
        get wishStars() {
          return engine.wish.stars;
        },
        get wishes() {
          return engine.wish.wishes;
        },
        get tricks() {
          return engine.tricks.tricks;
        },
        get letters() {
          return engine.letters;
        },
        get climax() {
          return engine.climax;
        },
        get rescuing() {
          return engine.physics.s.rescue.active;
        },
        get mode() {
          return engine.mode;
        },
        get grappins() {
          return engine.grappins;
        },
        get seed() {
          return engine.lastSeed;
        },
        get dailySeed() {
          return dailySeed(new Date());
        },
        get feverSeconds() {
          return engine.runFeverTime;
        },
        get unlocked() {
          return [...engine.resultsUnlocked];
        },
        get save() {
          return JSON.parse(JSON.stringify(engine.save)) as SaveData;
        },
        selectMode(mode: string) {
          if (mode === 'tournee' || mode === 'tempete' || mode === 'defi') engine.selectMode(mode);
        },
        fall() {
          engine.debugFall();
        },
        addStars(n: number) {
          engine.debugAddStars(n);
        },
        setTime(sec: number) {
          engine.timeLeft = Number.isFinite(sec) ? sec : engine.timeLeft;
        },
        awardTrick(name?: string) {
          engine.registerTrick(name || 'FIGURE', 100, 'cyan');
        },
        collectNearestStar() {
          return engine.debugCollectNearestStar();
        },
        addScore(points: number) {
          engine.addScore(Number.isFinite(points) ? points : 0, false, false);
        },
        endRun() {
          if (engine.state === 'COUNTDOWN') engine.state = 'PLAYING';
          if (engine.state === 'PLAYING' || engine.state === 'HITSTOP') engine.finishRun();
        },
        pause() {
          engine.pauseGame(false);
        },
        resume() {
          engine.resumeGame();
        },
        spawnExpress() {
          return engine.spawnExpress();
        },
        deliverExpress() {
          const c = engine.city.chimneys.find((ch) => ch.express && !ch.done);
          return c ? engine.ballistics.forceDeliver(c) : false;
        },
        selectSkin(skin: string) {
          engine.selectSkin(skin as SleighSkin);
        },
        startGhostChallenge() {
          engine.startGhostChallenge();
        },
        replaySeed() {
          engine.replaySeed();
        },
      },
    };
    (window as unknown as { __tournee?: typeof api }).__tournee = api;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('contextmenu', this.onContext);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.audio.dispose();
    this.ui.dispose();
    this.ghostView.dispose();
    this.vfx.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ===================================================================== ENTRÉES
  private onKeyDown = (e: KeyboardEvent) => {
    const c = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault();
    if (e.repeat) return;
    if (this.ui.isPanelOpen()) return;
    this.keys.add(c);
    if (c === 'KeyM') {
      this.ui.setMuteIcon(this.toggleMute());
      return;
    }
    if (c === 'KeyP' || c === 'Escape') {
      if (this.state === 'PAUSED') {
        this.resumeGame();
        return;
      }
      if (this.canPause()) {
        this.pauseGame(false);
        return;
      }
    }
    if (this.state === 'TITLE_ORBIT') {
      if (c === 'Enter' || c === 'Space') this.startFromTitle();
      return;
    }
    if (c === 'KeyR') {
      this.restart();
      return;
    }
    if (c === 'Space') this.jumpQ = true;
    if (c === 'Enter' || c === 'KeyE') this.giftQ = true;
    if (c === 'KeyF') this.snowQ = true;
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  private onMouseDown = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    this.mouseHeld[e.button] = true;
    if (this.state === 'TITLE_ORBIT') return;
    if (e.button === 0) this.giftQ = true;
    if (e.button === 2) this.snowQ = true;
  };
  private onMouseUp = (e: MouseEvent) => {
    this.mouseHeld[e.button] = false;
  };
  private onMouseMove = (e: MouseEvent) => {
    this.mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    this.mouseLast = this.time;
  };
  private onContext = (e: Event) => e.preventDefault();
  private onBlur = () => {
    this.keys.clear();
    this.mouseHeld = [false, false, false];
    this.touch = { left: false, right: false, throttle: false, brake: false, drift: false };
    this.touchSteer = 0;
    if (this.canPause()) this.pauseGame(true);
  };
  private onVisibility = () => {
    if (document.hidden && this.canPause()) this.pauseGame(true);
  };

  private canPause(): boolean {
    return this.state === 'PLAYING' || this.state === 'HITSTOP';
  }

  private pauseGame(auto = false) {
    if (!this.canPause()) return;
    this.state = 'PAUSED';
    this.keys.clear();
    this.mouseHeld = [false, false, false];
    this.touch = { left: false, right: false, throttle: false, brake: false, drift: false };
    this.touchSteer = 0;
    this.audio.setPaused(true);
    this.audio.setGrind(false);
    this.audio.setDrift(0, 0);
    this.ui.setPauseContracts(this.contracts.snapshot());
    this.ui.showPause(auto);
  }

  private resumeGame() {
    if (this.state !== 'PAUSED') return;
    this.ui.hidePause();
    this.audio.setPaused(false);
    this.state = 'RESUMING';
    this.resumeT = 0;
    this.resumeStep = -1;
  }

  private updateResume(dt: number) {
    this.resumeT += dt;
    const step = Math.min(3, Math.floor(this.resumeT / 0.5));
    if (step === this.resumeStep) return;
    this.resumeStep = step;
    if (step < 3) {
      this.ui.setCountdown(String(3 - step));
      this.audio.countdown(false);
    } else {
      this.ui.setCountdown('GO!');
      this.audio.countdown(true);
      this.goT = 0.6;
      this.state = 'PLAYING';
    }
  }

  private pollGamepad() {
    let snap: GamepadSnapshot | null = null;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
        const pads = navigator.getGamepads();
        if (pads) {
          for (const p of pads) {
            if (p && p.connected) {
              snap = {
                axes: Array.from(p.axes),
                buttons: Array.from(p.buttons, (b) => ({ pressed: b.pressed, value: b.value })),
              };
              break;
            }
          }
        }
      }
    } catch {
      snap = null;
    }
    const next = mapGamepad(snap);
    const prev = this.gamepadInput;
    if (next.pause && !prev.pause) {
      if (this.state === 'PAUSED') this.resumeGame();
      else if (this.canPause()) this.pauseGame(false);
    }
    if (next.jump && !prev.jump && this.state === 'PLAYING') this.jumpQ = true;
    if (next.gift && !prev.gift && this.state === 'PLAYING') this.giftQ = true;
    if (next.snow && !prev.snow && this.state === 'PLAYING') this.snowQ = true;
    this.gamepadInput = next;
  }
  private onResize = () => {
    this.w = this.container.clientWidth || window.innerWidth;
    this.h = this.container.clientHeight || window.innerHeight;
    this.applyQuality();
    this.vfx.resize(this.w, this.h);
  };

  private readInput(): SleighInput {
    const k = this.keys;
    const t = this.touch;
    const left = k.has('KeyA') || k.has('KeyQ') || k.has('ArrowLeft') || t.left;
    const right = k.has('KeyD') || k.has('ArrowRight') || t.right;
    const inp = this.input;
    const pad = this.gamepadInput;
    inp.steer = mergeSteer((right ? 1 : 0) - (left ? 1 : 0), this.touchSteer, pad.steer);
    inp.throttle = k.has('KeyW') || k.has('KeyZ') || k.has('ArrowUp') || t.throttle || pad.throttle || this.save.autoAccel;
    inp.brake = k.has('KeyS') || k.has('ArrowDown') || t.brake || pad.brake;
    inp.drift = k.has('ShiftLeft') || k.has('ShiftRight') || t.drift || pad.drift;
    inp.jumpPressed = this.jumpQ;
    return inp;
  }

  // ===================================================================== ÉTATS
  private titleState() {
    const today = localDateKey(new Date());
    return {
      mode: this.mode,
      best: this.save.best,
      bestTempete: this.save.bestTempete,
      bestDefi: this.save.bestDefi,
      dailyToday: this.save.daily.date === today ? this.save.daily.score : 0,
      dailyDate: today,
      save: this.save,
    };
  }

  private selectMode(mode: GameMode) {
    if (this.state !== 'TITLE_ORBIT') return;
    this.mode = mode;
    this.ui.setTitleState(this.titleState());
  }

  private setVolume(kind: 'music' | 'sfx' | 'ambience', value: number) {
    const v = clamp(value, 0, 1);
    if (kind === 'music') this.save = writeSave({ ...this.save, musicVolume: v });
    else if (kind === 'sfx') this.save = writeSave({ ...this.save, sfxVolume: v });
    else this.save = writeSave({ ...this.save, ambienceVolume: v });
    this.audio.setVolumes(this.save.musicVolume, this.save.sfxVolume, this.save.ambienceVolume);
  }

  private returnToTitle() {
    this.ui.hidePause();
    this.ui.hideTip();
    this.tutorialStep = 0;
    this.audio.setPaused(false);
    this.audio.stopMusic(0.4);
    this.audio.setFever(false);
    this.audio.setGrind(false);
    this.audio.setDrift(0, 0);
    this.vfx.grapple(false);
    this.ui.hideResults();
    this.resetRun();
    this.state = 'TITLE_ORBIT';
    this.resultsShown = false;
    this.ui.setTitleState(this.titleState());
    this.ui.showTitle();
  }

  private startFromTitle() {
    if (this.state !== 'TITLE_ORBIT') return;
    this.ui.hidePause();
    this.audio.setPaused(false);
    this.audio.setFever(false);
    this.audio.init();
    this.audio.setVolumes(this.save.musicVolume, this.save.sfxVolume, this.save.ambienceVolume);
    this.audio.startMusic(this.mode === 'tempete' ? 'tempete' : 'normal');
    this.ui.showHud();
    this.beginCountdown();
  }

  private restart() {
    if (this.state === 'TITLE_ORBIT') return;
    this.ui.hidePause();
    this.audio.setPaused(false);
    this.audio.setFever(false);
    this.audio.init();
    this.audio.setVolumes(this.save.musicVolume, this.save.sfxVolume, this.save.ambienceVolume);
    this.audio.startMusic(this.mode === 'tempete' ? 'tempete' : 'normal');
    this.ui.hideResults();
    this.ui.showHud();
    this.beginCountdown();
  }

  private resetRun() {
    if (this.pendingSeed !== null) {
      this.lastSeed = this.pendingSeed >>> 0;
      this.pendingSeed = null;
    } else if (this.mode === 'defi') {
      this.lastSeed = dailySeed(new Date());
    } else {
      this.seedCounter = (this.seedCounter * 1664525 + 1013904223) >>> 0;
      this.lastSeed = this.seedCounter;
    }
    this.city.difficulty = 0;
    this.city.reset(this.lastSeed);
    this.currentDistrict = 'marche';
    this.atmosphere.setDistrict('marche');
    this.contracts = new ContractTracker(makeContracts(this.lastSeed));
    this.ghostSamples = [];
    this.ghostClock = 0;
    const savedGhost = this.save.ghosts[this.mode];
    this.activeGhost = savedGhost && savedGhost.seed === this.lastSeed ? savedGhost : null;
    this.ghostView.setGhost(this.activeGhost);
    this.nextExpressAt = EXPRESS_FIRST;
    this.physics.reset(0, 0, START_Z);
    this.physics.place(0, 0, START_Z, 0);
    this.ballistics.reset();
    this.timeLeft = this.mode === 'tempete' ? 0 : RUN_TIME;
    this.grappins = STORM_GRAPPINS;
    this.runFeverTime = 0;
    this.resultsUnlocked = [];
    this.score = 0;
    this.mult = 1;
    this.comboTimer = 0;
    this.fever = false;
    this.delivered = 0;
    this.bestMult = 1;
    this.grinds = 0;
    this.rolls = 0;
    this.playTime = 0;
    this.difficulty = 0;
    this.acc = 0;
    this.jumpQ = this.giftQ = this.snowQ = false;
    this.counters = { gifts: 0, snows: 0, jumps: 0, drifts: 0 };
    this.wish.reset();
    this.tricks.reset();
    this.starsCollected = 0;
    this.letters = 0;
    this.climax = false;
    this.driftDonut = false;
    this.grindTime = 0;
    this.grindGold = false;
    this.city.climax = 0;
    this.vfx.grapple(false);
    this.rescueT = 0;
    this.touchSteer = 0;
    this.resumeT = 0;
    this.resumeStep = -1;
    this.tutorialStep = 0;
    this.tutorialT = 0;
    this.ui.hideTip();
    this.audio.setFever(false);
    this.audio.setGrind(false);
  }

  private beginCountdown() {
    this.resetRun();
    this.state = 'COUNTDOWN';
    this.cdT = 0;
    this.cdStep = -1;
    this.goT = 0;
  }

  private beginPlaying() {
    this.state = 'PLAYING';
    this.physics.launch(26);
    this.physics.giveBoost(12, 1.2);
    this.vfx.fovKick = 0.7;
    this.goT = 0.8;
    this.startTutorial();
  }

  private finishRun() {
    if (this.state === 'TIME_OVER') return;
    this.state = 'TIME_OVER';
    this.overT = 0;
    this.tutorialStep = 0;
    this.ui.hideTip();
    this.markTutorialSeen();
    const s = this.physics.s;
    appendGhostSample(this.ghostSamples, this.playTime, s.x, s.y, s.z, s.heading);
    this.audio.timeUp();
    this.ui.toast(this.mode === 'tempete' ? 'TOURNÉE TERMINÉE !' : 'TEMPS ÉCOULÉ !', 'big');
    this.audio.setGrind(false);
    this.audio.setDrift(0, 0);
  }

  // ===================================================================== BOUCLE
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const rawReal = Math.max(0, (now - this.lastNow) / 1000);
    this.lastNow = now;
    const real = Math.min(0.1, rawReal);
    const uiDt = Math.min(0.5, rawReal);
    const wasHalted = this.state === 'PAUSED' || this.state === 'RESUMING';
    if (!wasHalted) this.time += real;
    this.pollGamepad();
    if (this.state === 'RESUMING') this.updateResume(uiDt);
    const halted = this.state === 'PAUSED' || this.state === 'RESUMING';

    // slow-mo / hitstop
    let scale = 1;
    if (this.vfx.slowmoTimer > 0) {
      this.vfx.slowmoTimer -= real;
      scale = this.vfx.slowmoScale;
    }
    if (this.vfx.hitstopRequest > 0) {
      if (this.state === 'PLAYING') {
        this.state = 'HITSTOP';
        this.hitT = this.vfx.hitstopRequest;
      }
      this.vfx.hitstopRequest = 0;
    }
    if (this.state === 'HITSTOP') {
      this.hitT -= real;
      if (this.hitT <= 0) this.state = 'PLAYING';
    }
    const frozen = this.state === 'HITSTOP';
    const simDt = frozen || halted ? 0 : real * scale;

    if (this.state === 'COUNTDOWN') this.updateCountdown(uiDt);
    else if (this.state === 'PLAYING' || this.state === 'TIME_OVER') {
      this.acc += simDt;
      let steps = 0;
      while (this.acc >= FIXED_DELTA && steps < 6) {
        this.simStep(FIXED_DELTA);
        this.acc -= FIXED_DELTA;
        steps++;
      }
      if (steps >= 6) this.acc = 0;
    }
    if (this.goT > 0) {
      this.goT -= uiDt;
      if (this.goT <= 0) this.ui.setCountdown('');
    }
    if (this.state === 'TIME_OVER') {
      this.overT += uiDt;
      if (this.overT > 1.7 && !this.resultsShown) this.showResults();
    }
    this.render(halted ? 0 : real, simDt, frozen);
  };
  private resultsShown = false;

  private updateCountdown(dt: number) {
    this.cdT += dt;
    const step = Math.min(3, Math.floor(this.cdT / 0.75));
    if (step !== this.cdStep) {
      this.cdStep = step;
      if (step < 3) {
        this.ui.setCountdown(String(3 - step));
        this.audio.countdown(false);
      } else {
        this.ui.setCountdown('GO!');
        this.audio.countdown(true);
        this.beginPlaying();
      }
    }
    this.resultsShown = false;
  }

  private showResults() {
    this.resultsShown = true;
    const s = this.physics.s;
    const rounded = Math.round(this.score);
    const today = localDateKey(new Date());
    const rec = recordRun(this.save, {
      mode: this.mode,
      score: rounded,
      delivered: this.delivered,
      letters: this.letters,
      stars: this.starsCollected,
      wishes: this.wish.wishes,
      tricks: this.tricks.tricks,
      bestCombo: this.bestMult,
      distanceKm: s.distance / 1000,
      grinds: this.grinds,
      rolls: this.rolls,
      feverSeconds: this.runFeverTime,
      duration: this.mode === 'tempete' ? this.timeLeft : Math.max(0, RUN_TIME - this.timeLeft),
      dateKey: today,
    });
    const prevGhost = rec.save.ghosts[this.mode];
    let nextSave = rec.save;
    if (this.ghostSamples.length > 0 && (!prevGhost || rounded > prevGhost.score)) {
      const ghost: GhostRun = {
        mode: this.mode,
        seed: this.lastSeed >>> 0,
        score: rounded,
        dateKey: today,
        samples: this.ghostSamples.slice(0, GHOST_MAX_SAMPLES),
      };
      nextSave = { ...rec.save, ghosts: { ...rec.save.ghosts, [this.mode]: ghost } };
    }
    this.save = writeSave(nextSave);
    this.resultsUnlocked = rec.unlocked;
    this.bestScore = this.save.best;
    const modeBest = this.mode === 'tournee' ? this.save.best : this.mode === 'tempete' ? this.save.bestTempete : this.save.daily.date === today ? this.save.daily.score : 0;
    this.ui.showResults(
      {
        score: this.score,
        delivered: this.delivered,
        distanceKm: s.distance / 1000,
        bestCombo: this.bestMult,
        grinds: this.grinds,
        rolls: this.rolls,
        letters: this.letters,
        tricks: this.tricks.tricks,
        best: modeBest,
        newBest: rec.newBest,
        mode: this.mode,
        unlocked: rec.unlocked,
        contracts: this.contracts.snapshot(),
      },
      rankFor(this.score),
    );
    this.audio.playResults();
  }

  // ===================================================================== SIMULATION (pas fixe)
  private simStep(dt: number) {
    const s = this.physics.s;
    const playing = this.state === 'PLAYING';
    let input: SleighInput;
    if (playing) input = this.readInput();
    else {
      input = this.input;
      input.steer = 0;
      input.throttle = false;
      input.brake = true;
      input.drift = false;
      input.jumpPressed = false;
    }
    this.physics.step(input, this.city, dt);
    this.jumpQ = false;
    for (const e of this.physics.events) this.handlePhysEvent(e);
    this.city.update(s.z);

    if (playing) {
      this.playTime += dt;
      this.ghostClock += dt;
      while (this.ghostClock >= GHOST_SAMPLE_INTERVAL) {
        this.ghostClock -= GHOST_SAMPLE_INTERVAL;
        appendGhostSample(this.ghostSamples, this.playTime, s.x, s.y, s.z, s.heading);
      }
      if (this.mode === 'tempete') this.timeLeft += dt;
      else this.timeLeft -= dt;
      if (this.fever) this.runFeverTime += dt;
      const district = districtForChunk(Math.floor(Math.max(0, -s.z / CHUNK_PITCH)));
      if (district !== this.currentDistrict) {
        this.currentDistrict = district;
        this.atmosphere.setDistrict(district);
        this.ui.showDistrict(DISTRICT_LABELS[district]);
      }
      const hasExpress = this.city.chimneys.some((c) => c.express && !c.done);
      if (shouldSpawnExpress(this.playTime, this.nextExpressAt, hasExpress)) {
        this.nextExpressAt = this.spawnExpress() ? this.playTime + EXPRESS_PERIOD : this.playTime + 2;
      }
      this.updateExpress(dt);
      // difficulté adaptative : pression selon la progression, clémence quand le chrono est bas
      let d = clamp(this.playTime / 100, 0, 1);
      if (this.mode === 'tempete') {
        d = clamp(this.playTime / 150, 0, 1);
        this.city.climax = 0;
      } else if (this.timeLeft < 14) d -= 0.3;
      else if (this.timeLeft > 40) d += 0.15;
      this.difficulty = damp(this.difficulty, clamp(d, 0, 1), 1, dt);
      this.city.difficulty = this.difficulty;

      // climax : derniere tournee dans les dix dernieres secondes
      if (shouldStartClimax(this.timeLeft, this.climax, this.allowClimax())) {
        this.climax = true;
        this.city.climax = 1;
        this.setFever(true, true);
        this.ui.toast('DERNIÈRE TOURNÉE !', 'big');
        this.audio.feverStart();
        this.vfx.ring(s.x, s.y + 0.4, s.z, 0xffd34d, 18, 0.9);
      }

      // combo : barre de déclin
      if (this.mult > 1) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.resetCombo(true);
      }
      // figure de drift soutenu
      if (s.drifting && s.grounded && s.driftTime >= 4.2 && !this.driftDonut) {
        this.driftDonut = true;
        this.registerTrick('DONUT POLAIRE', 300, 'pink');
      }
      // grind : points continus +50/s et figure au-dela de 2,5 s
      if (s.grind) {
        this.addScore(50 * dt, false, false);
        this.comboTimer = Math.min(this.comboWindow(), this.comboTimer + dt * 0.8);
        this.grindTime += dt;
        if (!this.grindGold && this.grindTime >= 2.5) {
          this.grindGold = true;
          this.physics.addTurbo(20);
          this.registerTrick("GRIND D'OR", 350, 'gold');
        }
        this.grindPopT -= dt;
        if (this.grindPopT <= 0) {
          this.grindPopT = 0.6;
          this.popAtSleigh('GRIND +50/s', 'cyan');
        }
      }
      // tirs
      const wantGift = this.giftQ || this.mouseHeld[0] || this.keys.has('KeyE') || this.keys.has('Enter');
      const wantSnow = this.snowQ || this.mouseHeld[2] || this.keys.has('KeyF');
      this.giftQ = this.snowQ = false;
      this.ballistics.updateLock(s.x, s.y, s.z, s.vx, s.vz, s.heading);
      this.collectStars(s);
      if (!s.rescue.active) {
        if (wantGift) this.tryFire('gift');
        if (wantSnow) this.tryFire('snow');
      }
      // alerte chrono et fin de tournee (modes a chrono decroissant uniquement)
      if (this.mode !== 'tempete') {
        if (this.timeLeft < 10 && this.timeLeft > 0) {
          const sec = Math.ceil(this.timeLeft);
          if (sec !== this.lastWarnSec) {
            this.lastWarnSec = sec;
            this.audio.warn();
          }
        } else this.lastWarnSec = 99;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.finishRun();
        }
      }
    }
    if (playing) this.updateTutorial(dt);
    this.ballistics.step(dt);
    for (const e of this.ballistics.events) this.handleBallisticEvent(e);
    this.ballistics.events.length = 0;
  }

  private comboWindow() {
    return Math.max(4, 7 - 0.25 * this.mult);
  }

  private allowClimax(): boolean {
    return this.mode !== 'tempete';
  }

  private resetCombo(announce: boolean) {
    if (this.mult > 1 && announce) this.ui.toast('COMBO PERDU', 'red');
    this.mult = 1;
    this.comboTimer = 0;
    if (!this.climax) this.setFever(false);
  }

  private setFever(on: boolean, silent = false) {
    if (on === this.fever) return;
    this.fever = on;
    this.audio.setFever(on);
    if (on) {
      this.audio.feverStart();
      if (!silent) this.ui.toast('MODE FÉERIE !', 'pink');
    }
  }

  /** Collecte les etoiles proches et declenche les voeux. */
  private collectStars(s: SleighState) {
    const list = this.city.stars;
    const cx = s.x;
    const cy = s.y + 1.2;
    const cz = s.z;
    for (let i = 0; i < list.length; i++) {
      const st = list[i];
      if (st.collected || Math.abs(st.z - cz) > 6) continue;
      const dx = st.x - cx;
      const dy = st.y - cy;
      const dz = st.z - cz;
      if (dx * dx + dy * dy + dz * dz > 2.6 * 2.6) continue;
      this.city.collectStar(st);
      this.starsCollected++;
      this.completeContracts(this.contracts.advance('stars', 1));
      const gold = st.kind === 'gold';
      const pts = this.addScore(gold ? 150 : 50, false);
      this.tmpV.set(st.x, st.y, st.z);
      this.ui.popup('+' + Math.round(pts) + ' ★', gold ? 'gold' : 'white', this.tmpV, this.vfx.camera);
      this.audio.star(gold, this.panTo(st.x, st.z));
      this.vfx.sparkle(st.x, st.y, st.z, gold ? 0xffc030 : 0xfff2a8);
      if (gold) this.vfx.stars(st.x, st.y, st.z, 10, 8);
      if (this.wish.add(gold ? 3 : 1)) this.triggerWish();
    }
  }

  /** Exauce le voeu courant selon le contexte. */
  private triggerWish() {
    this.completeContracts(this.contracts.advance('wishes', 1));
    const s = this.physics.s;
    const burning: ChimneyData[] = [];
    const targets: { c: ChimneyData; d: number }[] = [];
    for (const c of this.city.chimneys) {
      if (c.done) continue;
      const dz = Math.abs(c.z - s.z);
      const d = Math.hypot(c.x - s.x, c.z - s.z);
      if (c.burning && dz < 130 && d < 150) burning.push(c);
      if (!c.burning && d < 130) targets.push({ c, d });
    }
    const picked = pickWishEffect({ timeLeft: this.mode === 'tempete' ? 99 : this.timeLeft, burningNear: burning.length, giftTargetsNear: targets.length });
    const effect: WishEffect = picked;
    this.audio.wish();
    this.vfx.ring(s.x, s.y + 0.6, s.z, 0xffd34d, 20, 0.9);
    this.vfx.firework(s.x, s.y + 2.0, s.z, [0xffd34d, 0xff5a8a, 0x70f0ff, 0xffffff]);
    this.vfx.stars(s.x, s.y + 1.2, s.z, 24, 12);
    if (effect === 'frost') {
      for (const c of burning) {
        c.burning = false;
        c.type = 'classic';
        this.addScore(150, true, false);
        const sl = c.slots[0];
        this.vfx.puff(sl.x, sl.y, sl.z, 12, 0xffffff);
        this.vfx.ring(sl.x, sl.y, sl.z, 0x70e8ff, 8, 0.5);
      }
      this.audio.extinguish();
      this.ui.toast('SOUFFLE POLAIRE !', 'cyan');
    } else if (effect === 'time') {
      if (this.mode === 'tempete') {
        const bonus = this.addScore(500, true);
        this.tmpV.set(s.x, s.y + 2.2, s.z);
        this.ui.popup('+' + Math.round(bonus) + ' VŒU', 'gold', this.tmpV, this.vfx.camera);
        this.ui.toast('VOEU EXAUCÉ : +500 PTS', 'gold');
      } else {
        this.timeLeft += 3;
        this.ui.timePop('+3.0s', true);
        this.ui.toast('VOEU EXAUCÉ : SABLIER +3 s', 'gold');
      }
    } else {
      targets.sort((a, b) => a.d - b.d);
      let n = 0;
      for (const t of targets) {
        if (n >= 3) break;
        if (this.ballistics.forceDeliver(t.c)) n++;
      }
      if (n === 0) {
        if (this.mode === 'tempete') {
          const bonus = this.addScore(500, true);
          this.ui.toast('VOEU EXAUCÉ : +' + Math.round(bonus) + ' PTS', 'gold');
        } else {
          this.timeLeft += 3;
          this.ui.timePop('+3.0s', true);
          this.ui.toast('VOEU EXAUCÉ : SABLIER +3 s', 'gold');
        }
      } else this.ui.toast('VOEU EXAUCÉ : PLUIE DE CADEAUX !', 'pink');
    }
    this.ui.pulseScore();
  }

  /** Enregistre une figure : points, enchainement et popup. */
  private registerTrick(name: string, pts: number, cls: string) {
    const res = this.tricks.register(this.time);
    this.completeContracts(this.contracts.advance('tricks', 1));
    const gained = this.addScore(pts, true);
    if (res.chained) {
      const bonus = this.addScore(100 * Math.min(4, res.chain - 1), true, false);
      this.ui.toast(`ENCHAÎNEMENT x${res.chain} · ${name}`, 'gold');
      this.popAtSleigh('+' + Math.round(gained + bonus), 'gold');
    } else {
      this.ui.toast(`${name} +${Math.round(gained)}`, cls);
      this.popAtSleigh(name, cls);
    }
    this.comboTimer = Math.min(this.comboWindow(), this.comboTimer + 1.2);
    this.vfx.ring(this.physics.s.x, this.physics.s.y + 0.4, this.physics.s.z, 0xffd34d, 10, 0.5);
  }

  private debugAddStars(n: number) {
    const count = Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
    for (let i = 0; i < count; i++) {
      if (this.wish.add(1)) this.triggerWish();
    }
  }

  private debugFall() {
    if (this.state === 'PLAYING') this.startRescue();
  }

  /** API de test : place le traineau sous l'etoile la plus proche pour verifier la collecte reelle. */
  private debugCollectNearestStar(): boolean {
    const s = this.physics.s;
    let best: StarData | null = null;
    let bd = Infinity;
    for (const st of this.city.stars) {
      if (st.collected) continue;
      const d = Math.hypot(st.x - s.x, st.z - s.z);
      if (d < bd) {
        bd = d;
        best = st;
      }
    }
    if (!best) return false;
    this.physics.place(best.x, best.y - 1.2, best.z + 0.6, 0);
    this.physics.s.vx = 0;
    this.physics.s.vz = -12;
    this.physics.s.grounded = true;
    return true;
  }

  private addScore(pts: number, useMult: boolean, show = true): number {
    const v = pts * (useMult ? this.mult : 1) * (this.fever ? 2 : 1);
    this.score += v;
    if (show) this.ui.pulseScore();
    return v;
  }

  private panTo(x: number, z: number): number {
    const s = this.physics.s;
    return spatialPan(x - s.x, z - s.z, s.heading);
  }

  private popAtSleigh(text: string, cls: string) {
    const s = this.physics.s;
    this.tmpV.set(s.x, s.y + 3, s.z);
    this.ui.popup(text, cls, this.tmpV, this.vfx.camera);
  }

  private tryFire(kind: 'gift' | 'snow') {
    const s = this.physics.s;
    const aim = this.ballistics.lock.active ? null : this.aimValid ? this.aimPt : null;
    if (this.ballistics.fire(kind, s.x, s.y, s.z, s.heading, aim)) {
      if (kind === 'gift') {
        this.counters.gifts++;
        this.audio.whoosh();
      } else {
        this.counters.snows++;
        this.audio.snowThrow();
      }
      this.vfx.puff(s.x, s.y + 1.8, s.z, 3, kind === 'gift' ? 0xffe9a0 : 0xffffff);
    }
  }

  // ===================================================================== ÉVÉNEMENTS PHYSIQUE
  private handlePhysEvent(e: PhysEvent) {
    const s = this.physics.s;
    const vfx = this.vfx;
    switch (e.type) {
      case 'jump':
        this.counters.jumps++;
        this.audio.jump();
        vfx.puff(s.x, s.y + 0.3, s.z, 6, 0xdce9ff);
        break;
      case 'driftStart':
        this.counters.drifts++;
        this.driftDonut = false;
        break;
      case 'land': {
        const n = e.n ?? 0;
        if (e.m === -1) {
          this.popAtSleigh('ATTERRISSAGE RATÉ', 'red');
          break;
        }
        if (n > 7) {
          this.audio.land(n);
          vfx.puff(s.x, s.y + 0.2, s.z, 8, 0xdce9ff);
          vfx.shake(Math.min(0.35, n * 0.015));
        }
        if (e.flag) {
          const rolls = e.m ?? 1;
          this.rolls += rolls;
          this.completeContracts(this.contracts.advance('rolls', rolls));
          this.registerTrick(rolls > 1 ? 'DOUBLE TONNEAU' : 'TONNEAU PARFAIT', 250 * rolls, 'cyan');
          this.audio.barrelRoll();
          vfx.stars(s.x, s.y + 1, s.z, 16, 9);
          vfx.ring(s.x, s.y + 0.2, s.z, 0x00f0ff, 12);
          vfx.fovKick = Math.max(vfx.fovKick, 0.5);
        }
        break;
      }
      case 'driftTier':
        this.audio.tierUp(e.n ?? 1);
        vfx.ring(s.x, s.y + 0.15, s.z, [0xffffff, 0x4aa8ff, 0xffa020, 0xc46bff][e.n ?? 1], 5, 0.4);
        break;
      case 'boost': {
        const t = e.n ?? 1;
        this.audio.boost(t);
        vfx.fovKick = 0.6 + 0.2 * t;
        vfx.shake(0.12 * t);
        this.addScore(50 * t, false);
        this.comboTimer = Math.min(this.comboWindow(), this.comboTimer + 1.2);
        if (t >= 2) vfx.ring(s.x, s.y + 0.4, s.z, t === 3 ? 0xc46bff : 0xffa020, 14 + t * 4, 0.7);
        if (t === 3) {
          this.ui.toast('ULTRA-BOOST !', 'violet');
          this.vibrate(20);
          vfx.stars(s.x, s.y + 1, s.z, 24, 12);
        } else this.ui.toast(t === 2 ? 'GROS BOOST !' : 'MINI-TURBO', t === 2 ? 'orange' : 'blue');
        break;
      }
      case 'grindStart':
        this.grinds++;
        this.completeContracts(this.contracts.advance('grind', 1));
        this.grindTime = 0;
        this.grindGold = false;
        this.audio.grindStart();
        this.audio.setGrind(true);
        this.ui.toast('GRIND !', 'cyan');
        this.grindPopT = 0.3;
        vfx.stars(s.x, s.y + 1, s.z, 10, 7);
        break;
      case 'grindEnd':
        this.grindTime = 0;
        this.grindGold = false;
        this.audio.setGrind(false);
        break;
      case 'bump': {
        const n = e.n ?? 0;
        if (this.time - this.lastBump < 0.2) break;
        this.lastBump = this.time;
        this.audio.bump(n);
        if (n > 4) this.vibrate(15);
        vfx.shake(Math.min(0.6, 0.1 + n * 0.03));
        vfx.puff(s.x, s.y + 0.8, s.z, 5, 0xdce9ff);
        if (n > 12 && e.obstacle?.kind !== 'chimney') {
          vfx.hitstop(0.06);
          vfx.debrisBurst(s.x, s.y + 0.8, s.z, 6, 0.8);
        }
        break;
      }
      case 'parapet':
        this.audio.bump((e.n ?? 0) * 0.5);
        vfx.shake(0.12);
        break;
      case 'wallHit': {
        const n = e.n ?? 0;
        this.audio.bump(n);
        vfx.shake(Math.min(0.8, 0.2 + n * 0.03));
        vfx.puff(s.x, s.y + 0.8, s.z, 8, 0xdce9ff);
        if (n > 9) vfx.hitstop(0.06);
        break;
      }
      case 'smash': {
        const o = e.obstacle;
        if (!o) break;
        this.city.destroyObstacle(o);
        this.audio.smash();
        const col = o.kind === 'snowman' ? 0xffffff : 0xe8b33b;
        vfx.debrisBurst(o.x, o.y + o.h * 0.4, o.z, o.kind === 'antenna' ? 5 : 10);
        vfx.puff(o.x, o.y + 1, o.z, 6, col);
        vfx.shake(e.flag ? 0.25 : 0.12);
        if (e.flag) vfx.stars(o.x, o.y + 1, o.z, 8, 8);
        this.addScore(25, false, false);
        break;
      }
      case 'rampLaunch':
        vfx.fovKick = 1;
        this.audio.jump();
        vfx.stars(s.x, s.y + 0.5, s.z, 14, 8);
        vfx.shake(0.15);
        break;
      case 'edgeBounce':
        this.audio.land(4);
        vfx.puff(s.x, s.y + 0.2, s.z, 6, 0xdce9ff);
        this.popAtSleigh('REBOND !', 'cyan');
        break;
      case 'fall':
        this.startRescue();
        break;
      case 'rescueDone':
        vfx.grapple(false);
        vfx.ring(s.x, s.y + 0.3, s.z, 0xffd34d, 12, 0.6);
        vfx.stars(s.x, s.y + 1, s.z, 14, 8);
        this.audio.chime(0);
        break;
    }
  }

  /** Filet de sécurité : grappin-renne d'urgence. En Tempête, chaque chute consomme un grappin. */
  private startRescue() {
    const s = this.physics.s;
    if (s.rescue.active || this.state !== 'PLAYING') return;
    if (this.mode === 'tempete') {
      this.grappins = Math.max(0, this.grappins - 1);
      this.resetCombo(false);
      this.mult = 1;
      if (this.grappins <= 0) {
        this.audio.setGrind(false);
        this.finishRun();
        return;
      }
      this.ui.toast(`GRAPPIN ${this.grappins}/3`, 'gold');
    } else {
      this.timeLeft = Math.max(0.2, this.timeLeft - 4);
      this.resetCombo(false);
      this.mult = 1;
      this.ui.timePop('-4.0s', false);
      this.ui.toast('GRAPPIN MAGIQUE !', 'gold');
    }
    this.city.rescueTarget(s.z, this.rescueTmp);
    this.physics.beginRescue(this.rescueTmp.x, this.rescueTmp.y, this.rescueTmp.z);
    this.audio.rescue();
    this.vibrate(40);
    this.vfx.shake(0.3);
    this.audio.setGrind(false);
  }

  // ===================================================================== ÉVÉNEMENTS BALISTIQUE
  private handleBallisticEvent(e: BallisticEvent) {
    const vfx = this.vfx;
    switch (e.type) {
      case 'delivery': {
        const c = e.chimney;
        if (!c) break;
        const vip = c.type === 'vip';
        if (c.express) {
          c.express = false;
          c.expressTimer = 0;
          const expressPts = this.addScore(800, true, false);
          if (this.mode !== 'tempete') {
            this.timeLeft += 2;
            this.ui.timePop('+2.0s', true);
          } else this.addScore(300, false, false);
          this.physicsAddTurbo(30);
          this.ui.toast('COLIS EXPRESS LIVRÉ +' + Math.round(expressPts) + ' PTS', 'gold');
          this.audio.expressDelivered(this.panTo(e.x, e.z));
          vfx.firework(e.x, e.y + 1.4, e.z, [0xffd34d, 0xfff2a8, 0xffffff]);
          vfx.ring(e.x, e.y + 0.5, e.z, 0xffd34d, 16, 0.8);
          this.vibrate(25);
        }
        this.completeContracts(this.contracts.advance('deliver', 1));
        if (vip) this.completeContracts(this.contracts.advance('vip', 1));
        let base = vip ? 350 : 100;
        let timeBonus = vip ? 5.0 : 2.5;
        const pts0 = this.addScore(base, true);
        let extra = 0;
        if (e.double) {
          extra = this.addScore(500, true, false);
          timeBonus += 1.5;
          this.ui.toast('DOUBLE LIVRAISON +500', 'pink');
        }
        base = pts0 + extra;
        if (this.mode !== 'tempete') {
          this.timeLeft += timeBonus;
          this.ui.timePop('+' + timeBonus.toFixed(1) + 's', true);
        }
        if (vip) this.physicsAddTurbo(50);
        else this.physicsAddTurbo(6);
        this.delivered++;
        this.mult = Math.min(12, this.mult + 1);
        this.bestMult = Math.max(this.bestMult, this.mult);
        this.completeContracts(this.contracts.reach('combo', this.bestMult));
        this.comboTimer = this.comboWindow();
        this.ui.pulseCombo();
        if (this.mult >= 8) this.setFever(true);
        const wp = v3(e.x, e.y + 1.5, e.z);
        this.tmpV.set(wp.x, wp.y, wp.z);
        this.ui.popup('+' + Math.round(pts0), vip ? 'gold' : 'white', this.tmpV, vfx.camera);
        // VFX / audio
        this.audio.plop();
        this.audio.chime(Math.min(11, this.mult - 1), vip || !!e.double, this.panTo(e.x, e.z));
        vfx.stars(e.x, e.y + 0.5, e.z, vip ? 46 : 14, vip ? 14 : 9);
        vfx.firework(e.x, e.y + 1.0, e.z, vip ? [0xffd34d, 0xff5cf0, 0xffffff, 0x70f0ff] : [0xffd34d, 0xff5a8a, 0xffffff]);
        vfx.puff(e.x, e.y, e.z, 6, 0xffffff);
        vfx.ring(e.x, e.y, e.z, vip ? 0xffd34d : 0xffffff, vip ? 10 : 6, 0.5);
        vfx.shake(vip ? 0.3 : 0.12);
        this.vibrate(vip ? 30 : 12);
        if (vip) {
          vfx.santaPop(e.x, e.y, e.z);
          vfx.slowmo(0.12, 0.22);
          vfx.fovKick = Math.max(vfx.fovKick, 0.4);
        }
        if (c.type === 'giant' && !e.double) this.ui.toast('2e CONDUIT ! VITE !', 'pink');
        break;
      }
      case 'mailbox': {
        const m = e.mailbox;
        if (!m) break;
        this.letters++;
        this.completeContracts(this.contracts.advance('letters', 1));
        const pts = this.addScore(400, true);
        if (this.mode !== 'tempete') {
          this.timeLeft += 4;
          this.ui.timePop('+4.0s', true);
        }
        this.physicsAddTurbo(30);
        this.mult = Math.min(12, this.mult + 1);
        this.bestMult = Math.max(this.bestMult, this.mult);
        this.completeContracts(this.contracts.reach('combo', this.bestMult));
        this.comboTimer = this.comboWindow();
        this.ui.pulseCombo();
        if (this.mult >= 8) this.setFever(true);
        this.tmpV.set(e.x, e.y + 1.2, e.z);
        this.ui.popup('+' + Math.round(pts) + ' LETTRE', 'gold', this.tmpV, vfx.camera);
        this.ui.toast('LETTRE LIVRÉE +4 s', 'gold');
        this.audio.chime(Math.min(11, this.mult - 1), true, this.panTo(e.x, e.z));
        this.audio.plop();
        this.vibrate(18);
        vfx.stars(e.x, e.y, e.z, 30, 12);
        vfx.firework(e.x, e.y + 1.0, e.z, [0xffd34d, 0xff5a8a, 0x70f0ff, 0xffffff]);
        vfx.ring(e.x, e.y, e.z, 0xffd34d, 10, 0.6);
        vfx.puff(e.x, e.y, e.z, 8, 0xfff0c0);
        vfx.shake(0.22);
        break;
      }
      case 'extinguish': {
        const pts = this.addScore(150, true);
        this.tmpV.set(e.x, e.y + 1.5, e.z);
        this.ui.popup('+' + Math.round(pts) + ' ÉTEINTE !', 'cyan', this.tmpV, vfx.camera);
        this.audio.extinguish();
        vfx.puff(e.x, e.y, e.z, 14, 0xffffff);
        vfx.ring(e.x, e.y, e.z, 0x70e8ff, 7, 0.45);
        vfx.shake(0.15);
        break;
      }
      case 'burned':
        this.audio.burned();
        this.comboTimer = Math.max(0, this.comboTimer - this.comboWindow() * 0.4);
        this.tmpV.set(e.x, e.y + 1.5, e.z);
        this.ui.popup('GRILLÉ ! ❄ BOULE DE NEIGE', 'red', this.tmpV, vfx.camera);
        for (let i = 0; i < 6; i++) vfx.smoke(e.x, e.y, e.z, true, 1.2);
        break;
      case 'splash':
        vfx.puff(e.x, e.y, e.z, 5, 0xffffff);
        break;
      case 'poof':
        vfx.puff(e.x, e.y, e.z, 4, e.kind === 'gift' ? 0xffd060 : 0xffffff);
        break;
      case 'smash': {
        const o = e.obstacle;
        if (!o) break;
        this.city.destroyObstacle(o);
        this.audio.smash();
        vfx.debrisBurst(o.x, o.y + o.h * 0.4, o.z, 10);
        vfx.puff(o.x, o.y + 1, o.z, 6, 0xffffff);
        this.addScore(20, false, false);
        break;
      }
      case 'giantExpired':
        this.tmpV.set(e.x, e.y + 2, e.z);
        this.ui.popup('TROP TARD…', 'red', this.tmpV, vfx.camera);
        break;
    }
  }

  private physicsAddTurbo(v: number) {
    this.physics.addTurbo(v);
  }

  // ===================================================================== RENDU
  private computeAim(ix: number, iy: number, iz: number) {
    this.aimValid = false;
    if (this.time - this.mouseLast > 4) return;
    this.raycaster.setFromCamera(this.mouse, this.vfx.camera);
    this.aimPlane.constant = -(iy + 1.0);
    const hit = this.raycaster.ray.intersectPlane(this.aimPlane, this.aimVec);
    if (!hit) return;
    const dx = hit.x - ix;
    const dz = hit.z - iz;
    const d = Math.hypot(dx, dz);
    if (d < 0.01) return;
    const dd = clamp(d, 10, 44);
    this.aimPt.x = ix + (dx / d) * dd;
    this.aimPt.y = iy + 0.4;
    this.aimPt.z = iz + (dz / d) * dd;
    this.aimValid = true;
  }

  private render(real: number, simDt: number, frozen: boolean) {
    const s = this.physics.s;
    const vfx = this.vfx;
    const alpha = this.state === 'PLAYING' || this.state === 'TIME_OVER' || this.state === 'HITSTOP' ? this.acc / FIXED_DELTA : 1;
    const a = clamp(alpha, 0, 1);
    const ix = lerp(s.px, s.x, a);
    const iy = lerp(s.py, s.y, a);
    const iz = lerp(s.pz, s.z, a);
    const boostFrac = clamp((s.speed - 30) / 34, 0, 1);
    const throttle = this.state === 'PLAYING' && (this.keys.has('KeyW') || this.keys.has('KeyZ') || this.keys.has('ArrowUp') || this.touch.throttle || this.gamepadInput.throttle || this.save.autoAccel);

    // palette jour/nuit : feerie chaleureuse en Mode Feerie et derniere tournee
    const feverVis = (this.city.fever = damp(this.city.fever, this.fever ? 1 : 0, 4, real));

    // modèle + fantôme du record
    this.model.update(real, this.time, a, s, throttle, s.steerSm, boostFrac, feverVis, this.delivered);
    this.ghostView.update(
      this.time,
      this.playTime,
      this.save.showGhost && !!this.activeGhost && (this.state === 'PLAYING' || this.state === 'HITSTOP' || this.state === 'PAUSED' || this.state === 'RESUMING'),
    );

    // caméra
    if (this.state === 'TITLE_ORBIT') {
      vfx.orbit(real, s.x, s.y, s.z, this.time);
    } else if (this.state === 'PAUSED' || this.state === 'RESUMING') {
      /* camera figee pendant la pause et le decompte de reprise */
    } else if (frozen) {
      vfx.shakeOnly(real);
    } else {
      vfx.chase(
        real,
        {
          x: ix,
          y: iy,
          z: iz,
          heading: lerp(s.prevHeading, s.heading, a),
          vx: s.vx,
          vz: s.vz,
          speed: s.speed,
          drifting: s.drifting,
          driftDir: s.driftDir,
          boost: boostFrac,
          airborne: !s.grounded && !s.grind,
        },
        this.time,
      );
    }
    vfx.camera.updateMatrixWorld();

    if (this.state === 'PLAYING') this.computeAim(ix, iy, iz);

    // monde
    this.city.animate(this.time, this.h, vfx.camera.fov);
    this.atmosphere.update(vfx.camera, this.time, s.vx, s.vy, s.vz, feverVis);

    // grappin visuel
    if (s.rescue.active) {
      this.rescueT += real;
      this.grapTo.x = s.rescue.tx;
      this.grapTo.y = s.rescue.ty + 26;
      this.grapTo.z = s.rescue.tz - 6;
      vfx.grapple(true, s.x, s.y + 1.2, s.z, this.grapTo.x, this.grapTo.y, this.grapTo.z, this.time);
    }

    // projectiles + arche
    this.ballistics.render(a, this.time, simDt > 0);
    this.ballistics.updateArc(ix, iy, iz, this.time, this.h, vfx.camera.fov);
    if (this.state !== 'PLAYING' && this.state !== 'HITSTOP') this.ballistics.lock.active = false;

    // VFX continus
    if (simDt > 0) this.emitContinuous(simDt, boostFrac);
    vfx.update(simDt, this.h);
    const tint = s.boostTimer > 0 ? TIER_TINT[s.boostTier] : s.drifting ? TIER_TINT[s.driftTier] : this.currentSkin.trail;
    vfx.drawSpeedLines(clamp((s.speed - 34) / 30, 0, 1) * 0.9 + (s.grind ? 0.35 : 0), this.time, tint);

    // audio
    if (this.audio.ready) {
      const active = this.state === 'PLAYING' || this.state === 'HITSTOP' || this.state === 'COUNTDOWN';
      const rpm = this.state === 'COUNTDOWN' ? 0.35 + Math.sin(this.time * 20) * 0.05 : clamp(s.speed / 60, 0, 1);
      this.audio.updateEngine(rpm, this.state === 'PLAYING' ? boostFrac : 0, active);
      const slipA = Math.abs(s.slip);
      let ice = 0;
      if (s.grounded && this.state === 'PLAYING') ice = s.drifting ? clamp(slipA / 0.6, 0.3, 1) : slipA > 0.28 ? 0.3 : 0;
      this.audio.setDrift(ice, clamp(slipA / 0.8, 0, 1));
    }

    // HUD
    this.updateHud(s, boostFrac);

    // rendu 3D
    this.renderer.render(this.scene, vfx.camera);
  }

  private emitContinuous(dt: number, boostFrac: number) {
    const s = this.physics.s;
    const vfx = this.vfx;
    const r = Math.random;
    const playing = this.state === 'PLAYING' || this.state === 'TIME_OVER';
    // patins : étincelles de drift (3 paliers) / neige / grind
    if (playing && !s.rescue.active) {
      const L = this.tmpV;
      const R = this.tmpV2;
      this.model.runnerWorld(-1, L);
      this.model.runnerWorld(1, R);
      if (s.grind) {
        for (const p of [L, R]) {
          vfx.spark(p.x, p.y, p.z, 1, s.vx, s.vz);
          if (r() < 0.6) vfx.sparkle(p.x, p.y + 0.2, p.z, 0xfff070);
        }
      } else if (s.grounded) {
        if (s.drifting) {
          const tier = s.driftTier;
          for (const p of [L, R]) {
            vfx.spark(p.x, p.y, p.z, tier, s.vx, s.vz);
            vfx.driftRibbon(p.x, p.y, p.z, s.vx, s.vz, tier, this.currentSkin.trail);
            if (tier >= 3) vfx.spark(p.x, p.y, p.z, 3, s.vx, s.vz);
          }
          if (r() < 0.6) vfx.snowSpray(L.x, L.y, L.z, s.vx, s.vz);
        } else if (s.speed > 10 && r() < clamp(s.speed / 45, 0.2, 0.9)) {
          vfx.snowSpray(L.x, L.y, L.z, s.vx, s.vz);
          vfx.snowSpray(R.x, R.y, R.z, s.vx, s.vz);
          if (r() < 0.75) {
            vfx.snowTrack(L.x, L.y, L.z, s.vx, s.vz);
            vfx.snowTrack(R.x, R.y, R.z, s.vx, s.vz);
          }
        }
      }
    }
    // réacteurs
    if (this.state !== 'TITLE_ORBIT' && !s.rescue.active) {
      const sinH = Math.sin(s.heading);
      const cosH = Math.cos(s.heading);
      for (const side of [-1, 1]) {
        if (r() < 0.55 + boostFrac * 0.45) {
          const N = this.tmpV;
          this.model.nozzleWorld(side, N);
          vfx.exhaust(N.x, N.y, N.z, s.vx * 0.55 + sinH * 7, 0, s.vz * 0.55 + cosH * 7, boostFrac, this.currentSkin.trail);
        }
      }
    }
    // cheminées : fumée, flammes, étincelles VIP
    const list = this.city.chimneys;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (Math.abs(c.z - s.z) > 110) continue;
      c.smokeTimer -= dt;
      if (c.smokeTimer > 0) continue;
      const sl = c.slots;
      if (c.burning) {
        c.smokeTimer = 0.07;
        vfx.smoke(sl[0].x, sl[0].y + 1.2, sl[0].z, true, 1.3);
        if (r() < 0.5) vfx.ember(sl[0].x, sl[0].y + 0.5, sl[0].z);
      } else if (c.type === 'vip' && !c.done) {
        c.smokeTimer = 0.08;
        vfx.sparkle(sl[0].x, sl[0].y + 0.5, sl[0].z);
      } else {
        c.smokeTimer = c.done ? 0.9 : c.type === 'giant' ? 0.2 : 0.32;
        for (let k = 0; k < c.slotCount; k++) vfx.smoke(sl[k].x, sl[k].y, sl[k].z, false, c.type === 'giant' ? 1.3 : 1);
      }
    }
  }

  private updateHud(s: SleighState, boostFrac: number) {
    const h = this.hudState;
    h.time = this.timeLeft;
    h.score = this.score;
    h.mult = this.mult;
    h.comboFrac = this.mult > 1 ? this.comboTimer / this.comboWindow() : 0;
    h.fever = this.fever;
    h.delivered = this.delivered;
    h.speedKmh = s.speed * 4;
    h.turbo = s.turbo / 100;
    h.drifting = s.drifting;
    h.driftTier = s.driftTier;
    h.driftFrac = clamp(s.driftTime / 3.5, 0, 1);
    h.boosting = s.boostTimer > 0 || s.afterburner || boostFrac > 0.5;
    h.grinding = !!s.grind;
    const L = this.ballistics.lock;
    if (L.active && (L.chimney || L.mailbox) && this.state === 'PLAYING') {
      h.lockPos = L.pos;
      h.lockSnow = L.needsSnow;
      h.lockDist = L.dist;
      const c = L.chimney;
      if (L.kind === 'mailbox') h.lockLabel = 'LETTRE · CADEAU';
      else if (c) h.lockLabel = c.burning ? '❄ BOULE DE NEIGE' : c.type === 'vip' ? '★ VIP · CADEAU' : c.type === 'giant' ? (c.delivered === 1 ? '2e CONDUIT' : 'DOUBLE · CADEAU') : 'CADEAU';
      else h.lockLabel = 'CADEAU';
    } else h.lockPos = null;

    // radar + flèches VIP
    const list = this.city.chimneys;
    let n = 0;
    let vn = 0;
    const near: { d: number; c: (typeof list)[number] }[] = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.done) continue;
      const dx = c.x - s.x;
      const dz = c.z - s.z;
      const d = Math.hypot(dx, dz);
      if (d < 130 && n < this.radarPool.length) {
        const b = this.radarPool[n];
        b.dx = dx;
        b.dz = dz;
        b.type = c.type;
        b.express = c.express;
        h.radar[n] = b;
        n++;
      }
      if (c.type === 'vip' && d < 260 && dz < 30) near.push({ d, c });
    }
    h.radar.length = n;
    near.sort((p, q) => p.d - q.d);
    for (let i = 0; i < Math.min(3, near.length); i++) {
      const sp = near[i].c.slots[0];
      const v = this.vipPool[i];
      v.x = sp.x;
      v.y = sp.y;
      v.z = sp.z;
      h.vip[i] = v;
      vn++;
    }
    h.vip.length = vn;
    h.radarHeading = s.heading;
    h.wishStars = this.wish.stars;
    h.wishFrac = this.wish.frac;
    h.climax = this.climax;
    h.timeAscending = this.mode === 'tempete';
    h.timeLabel = this.mode === 'tempete' ? 'DURÉE' : this.mode === 'defi' ? 'DÉFI DU JOUR' : 'SECONDES';
    h.grappins = this.mode === 'tempete' ? this.grappins : -1;
    this.ui.setInvuln(s.invuln > 0 && s.boostTier === 3 && this.state === 'PLAYING');
    this.ui.update(h, this.vfx.camera, this.time);
  }
}
