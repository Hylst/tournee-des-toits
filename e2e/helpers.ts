import { test, type Page } from "@playwright/test";

export interface DebugState {
  state: string;
  score: number;
  delivered: number;
  gifts: number;
  snows: number;
  jumps: number;
  drifts: number;
  speed: number;
  x: number;
  z: number;
  heading: number;
  timer: number;
  best: number;
  muted: boolean;
  stars: number;
  wishStars: number;
  wishes: number;
  tricks: number;
  letters: number;
  climax: boolean;
  rescuing: boolean;
  mode: string;
  grappins: number;
  seed: number;
  dailySeed: number;
  feverSeconds: number;
  unlocked: string[];
  save: {
    version: number;
    best: number;
    muted: boolean;
    musicVolume: number;
    sfxVolume: number;
    bestTempete: number;
    bestDefi: number;
    daily: { date: string; score: number };
    top5: Record<string, number[]>;
    stats: Record<string, number>;
    trophies: string[];
    quality: string;
    steerAnalog: boolean;
    autoAccel: boolean;
    leftHanded: boolean;
    vibration: boolean;
    tutorialSeen: boolean;
  };
  audio: { state: string; mode: string; loaded: string[]; musicWanted: boolean; playing: boolean; fever: boolean; muted: boolean; musicVolume: number; sfxVolume: number; paused: boolean };
  touch: { left: boolean; right: boolean; throttle: boolean; brake: boolean; drift: boolean };
  touchSteer: number;
  steer: number;
  gamepad: { steer: number; throttle: boolean; brake: boolean; drift: boolean; jump: boolean; gift: boolean; snow: boolean; pause: boolean };
  tutorialStep: number;
}

export async function trackErrors(page: Page) {
  const errors: string[] = [];
  const external: string[] = [];
  const baseURL = test.info().project.use.baseURL;
  const allowedOrigin = baseURL ? new URL(baseURL).origin : "http://127.0.0.1:4175";
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    const url = request.url();
    if (!/^https?:/i.test(url)) return;
    try {
      if (new URL(url).origin !== allowedOrigin) external.push(url);
    } catch {
      external.push(url);
    }
  });
  return { errors, external };
}

export async function debugState(page: Page): Promise<DebugState> {
  return page.evaluate(() => {
    const api = (window as unknown as { __tournee?: { debug: Record<string, unknown> } }).__tournee;
    if (!api) throw new Error("API debug absente");
    const d = api.debug as unknown as DebugState;
    return {
      state: d.state,
      score: d.score,
      delivered: d.delivered,
      gifts: d.gifts,
      snows: d.snows,
      jumps: d.jumps,
      drifts: d.drifts,
      speed: d.speed,
      x: d.x,
      z: d.z,
      heading: d.heading,
      timer: d.timer,
      best: d.best,
      muted: d.muted,
      stars: d.stars,
      wishStars: d.wishStars,
      wishes: d.wishes,
      tricks: d.tricks,
      letters: d.letters,
      climax: d.climax,
      rescuing: d.rescuing,
      mode: d.mode,
      grappins: d.grappins,
      seed: d.seed,
      dailySeed: d.dailySeed,
      feverSeconds: d.feverSeconds,
      unlocked: d.unlocked,
      save: d.save,
      audio: d.audio,
      touch: d.touch,
      touchSteer: d.touchSteer,
      steer: d.steer,
      gamepad: d.gamepad,
      tutorialStep: d.tutorialStep,
    };
  });
}

export async function waitForPlaying(page: Page) {
  await page.waitForFunction(
    () => {
      const api = (window as unknown as { __tournee?: { debug: { state: string } } }).__tournee;
      return api?.debug.state === "PLAYING";
    },
    null,
    { timeout: 20_000 },
  );
}
