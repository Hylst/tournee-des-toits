import { expect, test } from "@playwright/test";
import { debugState, trackErrors, waitForPlaying } from "./helpers";

test("accueil, credits et depart au clavier", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await expect(page.locator("h1")).toContainText("LA TOURNÉE");
  await expect(page.locator("h1")).toContainText("DES TOITS");
  await expect(page.locator(".t-sub")).toHaveText("DRIFT SUR NEIGE");
  await expect(page.getByText("Geoffroy Streit (Hylst)").first()).toBeVisible();
  await expect(page.getByText("Graphismes 3D et musiques générés par IA").first()).toBeVisible();
  await expect(page.locator("#titleBest")).toContainText("RECORD");

  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  const start = await debugState(page);
  expect(start.state).toBe("PLAYING");

  await page.keyboard.down("KeyZ");
  await expect.poll(async () => (await debugState(page)).speed, { timeout: 10_000, intervals: [100, 250] }).toBeGreaterThan(30);
  await page.keyboard.down("ArrowRight");
  await expect.poll(async () => Math.abs((await debugState(page)).heading - start.heading), { timeout: 10_000, intervals: [100, 250] }).toBeGreaterThan(0.05);
  await page.keyboard.up("ArrowRight");
  await page.keyboard.up("KeyZ");

  await page.keyboard.press("Space");
  await expect.poll(async () => (await debugState(page)).jumps, { timeout: 5_000 }).toBeGreaterThan(0);
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await debugState(page)).gifts, { timeout: 5_000 }).toBeGreaterThan(0);
  await page.keyboard.press("KeyF");
  await expect.poll(async () => (await debugState(page)).snows, { timeout: 5_000 }).toBeGreaterThan(0);

  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("mobile 390 x 844 : commandes tactiles nommees, 44 px et utilisables", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await expect(page.locator(".t-touch-hint")).toBeVisible();
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).tap();
  await waitForPlaying(page);

  const controls = await page.evaluate(() => {
    const names = [
      "Tourner à gauche",
      "Tourner à droite",
      "Freiner",
      "Accélérer",
      "Drift",
      "Sauter",
      "Lancer un cadeau",
      "Lancer une boule de neige",
    ];
    return names.map((name) => {
      const button = document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
      if (!button) return { name, found: false, width: 0, height: 0 };
      const box = button.getBoundingClientRect();
      return { name, found: true, width: box.width, height: box.height };
    });
  });
  for (const control of controls) {
    expect(control.found, `${control.name} present`).toBe(true);
    expect(control.width, `${control.name} largeur`).toBeGreaterThanOrEqual(44);
    expect(control.height, `${control.name} hauteur`).toBeGreaterThanOrEqual(44);
  }

  const layout = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(layout.scroll).toBeLessThanOrEqual(layout.inner + 1);

  // Drift immediat en tournant a droite : le traineau part a 26 m/s.
  const right = page.locator('button[aria-label="Tourner à droite"]');
  const drift = page.locator('button[aria-label="Drift"]');
  await right.dispatchEvent("pointerdown", { pointerId: 21, pointerType: "touch", isPrimary: true, button: 0 });
  await drift.dispatchEvent("pointerdown", { pointerId: 22, pointerType: "touch", isPrimary: true, button: 0 });
  await expect.poll(async () => (await debugState(page)).drifts, { timeout: 8_000, intervals: [100, 250] }).toBeGreaterThan(0);
  await right.dispatchEvent("pointerup", { pointerId: 21, pointerType: "touch", isPrimary: true, button: 0 });
  await drift.dispatchEvent("pointerup", { pointerId: 22, pointerType: "touch", isPrimary: true, button: 0 });

  const throttle = page.locator('button[aria-label="Accélérer"]');
  await throttle.dispatchEvent("pointerdown", { pointerId: 23, pointerType: "touch", isPrimary: true, button: 0 });
  await expect.poll(async () => (await debugState(page)).touch.throttle, { timeout: 3_000 }).toBe(true);
  await expect.poll(async () => (await debugState(page)).speed, { timeout: 8_000, intervals: [100, 250] }).toBeGreaterThan(30);
  await throttle.dispatchEvent("pointerup", { pointerId: 23, pointerType: "touch", isPrimary: true, button: 0 });
  await expect.poll(async () => (await debugState(page)).touch.throttle, { timeout: 3_000 }).toBe(false);

  await page.getByRole("button", { name: "Sauter" }).tap();
  await expect.poll(async () => (await debugState(page)).jumps, { timeout: 5_000 }).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Lancer un cadeau" }).tap();
  await expect.poll(async () => (await debugState(page)).gifts, { timeout: 5_000 }).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Lancer une boule de neige" }).tap();
  await expect.poll(async () => (await debugState(page)).snows, { timeout: 5_000 }).toBeGreaterThan(0);

  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
  await context.close();
});

test("mobile 320 x 568 : accueil et partie sans debordement horizontal", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await expect(page.getByRole("button", { name: "LANCER LES RÉACTEURS" })).toBeVisible();
  await expect(page.getByText("Geoffroy Streit (Hylst)").first()).toBeVisible();
  const menuLayout = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(menuLayout.scroll).toBeLessThanOrEqual(menuLayout.inner + 1);

  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).tap();
  await waitForPlaying(page);
  const gameLayout = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(gameLayout.scroll).toBeLessThanOrEqual(gameLayout.inner + 1);
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
  await context.close();
});

test("paysage 844 x 390 : accueil et partie sans debordement", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await expect(page.getByRole("button", { name: "LANCER LES RÉACTEURS" })).toBeVisible();
  await expect(page.getByText("Geoffroy Streit (Hylst)").first()).toBeVisible();
  const menuLayout = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(menuLayout.scroll).toBeLessThanOrEqual(menuLayout.inner + 1);
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).tap();
  await waitForPlaying(page);
  const gameLayout = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(gameLayout.scroll).toBeLessThanOrEqual(gameLayout.inner + 1);
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
  await context.close();
});

test("audio : musiques locales chargees, mode fichier et mute conserve", async ({ page }) => {
  const tracker = await trackErrors(page);
  const audioResponses: { url: string; status: number }[] = [];
  page.on("response", (response) => {
    if (/\/audio\/[^/]+\.mp3$/.test(response.url())) audioResponses.push({ url: response.url(), status: response.status() });
  });
  await page.goto("./?debug");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  await expect.poll(async () => (await debugState(page)).audio.mode, { timeout: 20_000, intervals: [250, 500] }).toBe("file");
  const state = await debugState(page);
  expect(state.audio.loaded).toEqual(expect.arrayContaining(["normal", "fever", "tempete", "ambience", "fanfare"]));
  expect(state.audio.state).toBe("running");
  expect(state.audio.baseTrack).toBe("normal");
  const paths = audioResponses.filter((item) => item.status === 200).map((item) => new URL(item.url).pathname);
  for (const name of ["nuit-polaire.mp3", "mode-feerie.mp3", "tempete.mp3", "ambiance-hiver.mp3", "fanfare-victoire.mp3"]) {
    expect(paths.some((path) => path.endsWith(`/audio/${name}`)), name).toBe(true);
  }

  await page.keyboard.press("KeyM");
  await expect.poll(async () => (await debugState(page)).audio.muted, { timeout: 3_000 }).toBe(true);
  const saved = await page.evaluate(() => localStorage.getItem("tournee-des-toits-v1"));
  expect(JSON.parse(saved ?? "{}")).toMatchObject({ version: 3, muted: true });
  await page.keyboard.press("KeyM");
  await expect.poll(async () => (await debugState(page)).audio.muted, { timeout: 3_000 }).toBe(false);

  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("etoiles, voeux, figures et derniere tournee", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  await expect(page.locator("#wishBox")).toBeVisible();
  await expect(page.locator("#wishN")).toHaveText("0/10");

  // collecte reelle : le traineau est place sous une etoile generee par la ville
  const placed = await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { collectNearestStar: () => boolean } } }).__tournee;
    return api.debug.collectNearestStar();
  });
  expect(placed).toBe(true);
  await expect.poll(async () => (await debugState(page)).stars, { timeout: 3_000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await debugState(page)).wishStars, { timeout: 3_000 }).toBeGreaterThan(0);

  const addStars = (n: number) =>
    page.evaluate((count) => {
      const api = (window as unknown as { __tournee: { debug: { addStars: (n: number) => void } } }).__tournee;
      api.debug.addStars(count);
    }, n);
  const collectedWish = (await debugState(page)).wishStars;
  expect(collectedWish).toBeGreaterThan(0);
  await addStars(9 - collectedWish);
  await expect(page.locator("#wishN")).toHaveText("9/10");
  await addStars(1);
  await expect.poll(async () => (await debugState(page)).wishes, { timeout: 3_000 }).toBeGreaterThan(0);
  await expect(page.locator("#wishN")).toHaveText("0/10");

  const scoreBefore = (await debugState(page)).score;
  await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { awardTrick: (name?: string) => void } } }).__tournee;
    api.debug.awardTrick("DONUT POLAIRE");
    api.debug.awardTrick("GRIND D'OR");
  });
  await expect.poll(async () => (await debugState(page)).tricks, { timeout: 3_000 }).toBe(2);
  expect((await debugState(page)).score).toBeGreaterThan(scoreBefore);

  await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { setTime: (n: number) => void } } }).__tournee;
    api.debug.setTime(9.8);
  });
  await expect.poll(async () => (await debugState(page)).climax, { timeout: 3_000 }).toBe(true);
  await expect(page.locator("#climaxBanner")).toHaveClass(/on/);

  await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { endRun: () => void } } }).__tournee;
    api.debug.endRun();
  });
  await expect(page.locator("#results")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("#resTricks")).toHaveText("2");
  await expect(page.locator("#resLetters")).toHaveText("0");
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("modes, tempete, defi du jour, carnet et reglages", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./?debug");

  // carnet de tournee : trophees listes, fermeture par Echap
  const touchStyles = await page.evaluate(() => ({
    title: getComputedStyle(document.querySelector(".title-inner") as HTMLElement).touchAction,
    panel: getComputedStyle(document.querySelector("#carnetPanel .panel-inner") as HTMLElement).touchAction,
    results: getComputedStyle(document.querySelector("#results .res-inner") as HTMLElement).touchAction,
  }));
  expect(touchStyles).toEqual({ title: "pan-y", panel: "pan-y", results: "pan-y" });
  await page.getByRole("button", { name: "CARNET DE TOURNÉE" }).click();
  await expect(page.locator("#carnetPanel")).toBeVisible();
  await expect(page.locator("#title")).toHaveAttribute("inert", "");
  await expect(page.locator("#carnetTitle")).toHaveText("CARNET DE TOURNÉE");
  expect(await page.locator("#trophyList li").count()).toBeGreaterThanOrEqual(12);
  await expect(page.locator("#trophyList li.unlocked")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#carnetPanel")).toBeHidden();
  await expect(page.locator("#title")).not.toHaveAttribute("inert", "");

  // reglages : volume musique 40 %, persiste en sauvegarde v2
  await page.getByRole("button", { name: "RÉGLAGES" }).click();
  await expect(page.locator("#settingsPanel")).toBeVisible();
  for (const selector of ["#musicVol", "#sfxVol", "#ambVol"]) {
    const box = await page.locator(selector).boundingBox();
    expect(box?.height ?? 0, `${selector} hauteur`).toBeGreaterThanOrEqual(44);
  }
  await page.locator("#musicVol").evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = "40";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.locator("#sfxVol").evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = "50";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.locator("#ambVol").evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = "70";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page.locator("#musicVolVal")).toHaveText("40 %");
  await expect(page.locator("#sfxVolVal")).toHaveText("50 %");
  await expect(page.locator("#ambVolVal")).toHaveText("70 %");
  await expect.poll(async () => (await debugState(page)).save.musicVolume).toBeCloseTo(0.4, 3);
  await expect.poll(async () => (await debugState(page)).save.sfxVolume).toBeCloseTo(0.5, 3);
  await expect.poll(async () => (await debugState(page)).save.ambienceVolume).toBeCloseTo(0.7, 3);
  await page.getByRole("button", { name: "Fermer les réglages" }).click();
  await expect(page.locator("#settingsPanel")).toBeHidden();

  // mode Tempete sans fin : trois grappins, trois chutes
  await page.getByRole("button", { name: "TEMPÊTE", exact: true }).click();
  await expect(page.getByRole("button", { name: "TEMPÊTE", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#titleBest")).toContainText("MEILLEUR SCORE");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  let st = await debugState(page);
  expect(st.mode).toBe("tempete");
  expect(st.audio.baseTrack).toBe("tempete");
  expect(st.grappins).toBe(3);
  await expect(page.locator("#timerLabel")).toHaveText("DURÉE");
  await expect(page.locator("#grappins")).toBeVisible();
  await expect.poll(async () => (await debugState(page)).timer, { timeout: 5_000 }).toBeGreaterThan(0.3);

  const fall = () =>
    page.evaluate(() => {
      const api = (window as unknown as { __tournee: { debug: { fall: () => void } } }).__tournee;
      api.debug.fall();
    });
  await fall();
  await expect.poll(async () => (await debugState(page)).grappins, { timeout: 5_000 }).toBe(2);
  await expect.poll(async () => (await debugState(page)).rescuing, { timeout: 15_000 }).toBe(false);
  await fall();
  await expect.poll(async () => (await debugState(page)).grappins, { timeout: 5_000 }).toBe(1);
  await expect.poll(async () => (await debugState(page)).rescuing, { timeout: 15_000 }).toBe(false);
  await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { addScore: (n: number) => void } } }).__tournee;
    api.debug.addScore(321);
  });
  await fall();
  await expect.poll(async () => (await debugState(page)).state, { timeout: 3_000 }).toBe("TIME_OVER");
  await expect(page.locator("#results")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("#resKicker")).toHaveText("TEMPÊTE TERMINÉE");
  st = await debugState(page);
  expect(st.save.bestTempete).toBeGreaterThanOrEqual(321);
  expect(st.save.top5.tempete).toEqual([st.save.bestTempete]);

  // retour au menu puis Defi du jour : graine deterministe du jour
  await page.getByRole("button", { name: "Changer de mode" }).click();
  await expect(page.locator("#title")).toBeVisible();
  await page.getByRole("button", { name: "DÉFI DU JOUR", exact: true }).click();
  await expect(page.locator("#titleBest")).toContainText("DÉFI DU JOUR");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  st = await debugState(page);
  expect(st.mode).toBe("defi");
  expect(st.seed).toBe(st.dailySeed);
  await expect(page.locator("#timerLabel")).toHaveText("DÉFI DU JOUR");
  await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { addScore: (n: number) => void; endRun: () => void } } }).__tournee;
    api.debug.addScore(777);
    api.debug.endRun();
  });
  await expect(page.locator("#results")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("#resKicker")).toHaveText("DÉFI DU JOUR TERMINÉ");
  st = await debugState(page);
  expect(st.save.daily.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(st.save.daily.score).toBe(777);
  expect(st.save.trophies).toContain("defi-joue");
  expect(st.save.top5.defi).toEqual([777]);

  // rechargement : reglages et carnet conserves, trophees visibles
  await page.reload();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("tournee-des-toits-v1") ?? "{}"));
  expect(stored).toMatchObject({ version: 3 });
  expect(stored.musicVolume).toBeCloseTo(0.4, 3);
  expect(stored.sfxVolume).toBeCloseTo(0.5, 3);
  expect(stored.ambienceVolume).toBeCloseTo(0.7, 3);
  await page.getByRole("button", { name: "CARNET DE TOURNÉE" }).click();
  await expect(page.locator("#carnetPanel")).toBeVisible();
  await expect(page.locator("#trophyList li.unlocked")).toHaveCount(1);
  await expect(page.locator("#trophyList li.unlocked")).toContainText("Défi relevé");
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("HUD mobile sans chevauchement en Tempete", async ({ browser }) => {
  for (const vp of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 844, height: 390 },
  ]) {
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      viewport: vp,
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    const tracker = await trackErrors(page);
    await page.goto("./?debug");
    await page.getByRole("button", { name: "TEMPÊTE", exact: true }).tap();
    await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).tap();
    await waitForPlaying(page);
    const overlaps = await page.evaluate(() => {
      type Box = { l: number; t: number; r: number; b: number };
      const rect = (sel: string): Box | null => {
        const el = document.querySelector(sel) as HTMLElement | null;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom };
      };
      const hit = (a: Box | null, b: Box | null) => !!a && !!b && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;
      const items: Record<string, Box | null> = {
        wish: rect("#wishBox"),
        grappins: rect("#grappins"),
        mute: rect("#muteBtn"),
        fever: rect("#feverBanner"),
        climax: rect("#climaxBanner"),
        timerLabel: rect("#timerLabel"),
        radar: rect("#radar"),
      };
      const pairs: [string, string][] = [
        ["wish", "mute"],
        ["wish", "grappins"],
        ["wish", "fever"],
        ["wish", "climax"],
        ["grappins", "mute"],
        ["grappins", "fever"],
        ["grappins", "climax"],
        ["timerLabel", "fever"],
        ["timerLabel", "climax"],
        ["mute", "fever"],
        ["mute", "climax"],
        ["radar", "fever"],
        ["radar", "climax"],
      ];
      return pairs.filter(([a, b]) => hit(items[a], items[b])).map(([a, b]) => `${a}/${b}`);
    });
    expect(overlaps, `${vp.width}x${vp.height}`).toEqual([]);
    expect(tracker.errors).toEqual([]);
    expect(tracker.external).toEqual([]);
    await context.close();
  }
});

test("sauvegarde v1 migree en v3 au chargement", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await page.evaluate(() => localStorage.setItem("tournee-des-toits-v1", JSON.stringify({ version: 1, best: 2468, muted: true })));
  await page.reload();
  await expect(page.locator("#titleBest")).toContainText("2");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("tournee-des-toits-v1") ?? "{}"));
  expect(stored).toMatchObject({ version: 1, best: 2468, muted: true });
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  const st = await debugState(page);
  expect(st.save.version).toBe(3);
  expect(st.save.best).toBe(2468);
  expect(st.save.quality).toBe("auto");
  expect(st.muted).toBe(true);
  await page.keyboard.press("KeyM");
  await expect.poll(async () => (await debugState(page)).muted, { timeout: 3_000 }).toBe(false);
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem("tournee-des-toits-v1") ?? "{}"));
  expect(migrated).toMatchObject({ version: 3, best: 2468, muted: false });
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("fin de tournee, record sauvegarde et sauvegarde abimee", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { addScore: (n: number) => void; endRun: () => void } } }).__tournee;
    api.debug.addScore(1234);
    api.debug.endRun();
  });
  await expect(page.locator("#results")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("#resScore")).toContainText("234");
  await expect(page.locator("#resNew")).toBeVisible();
  await expect(page.locator("#results .res-credit")).toContainText("Geoffroy Streit (Hylst)");
  const stored = await page.evaluate(() => localStorage.getItem("tournee-des-toits-v1"));
  expect(JSON.parse(stored ?? "{}")).toMatchObject({ version: 3, best: 1234 });

  await page.reload();
  await expect(page.locator("#titleBest")).toContainText("234");
  await expect(page.locator("#titleBest")).toContainText("1");

  await page.evaluate(() => localStorage.setItem("tournee-des-toits-v1", "{broken"));
  await page.reload();
  await expect(page.getByRole("button", { name: "LANCER LES RÉACTEURS" })).toBeVisible();
  await expect(page.locator("#titleBest")).toContainText("RECORD");
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});


test("pause au clavier, bouton, auto-pause et reprise avec decompte", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  const t0 = (await debugState(page)).timer;
  await page.keyboard.press("KeyP");
  await expect.poll(async () => (await debugState(page)).state, { timeout: 3_000 }).toBe("PAUSED");
  await expect(page.locator("#pauseScreen")).toBeVisible();
  await expect(page.locator("#pauseTitle")).toHaveText("PAUSE");
  const pausedAudio = await debugState(page);
  expect(pausedAudio.audio.paused).toBe(true);
  const tPaused = pausedAudio.timer;
  await page.waitForTimeout(700);
  expect((await debugState(page)).timer).toBeCloseTo(tPaused, 5);
  expect(tPaused).toBeLessThanOrEqual(t0);

  await page.keyboard.press("Escape");
  await expect.poll(async () => (await debugState(page)).state, { timeout: 2_000 }).toBe("RESUMING");
  await waitForPlaying(page);
  await expect(page.locator("#pauseScreen")).toBeHidden();
  await expect.poll(async () => (await debugState(page)).audio.paused, { timeout: 3_000 }).toBe(false);
  await expect.poll(async () => (await debugState(page)).timer, { timeout: 5_000 }).toBeLessThan(tPaused);

  await page.locator("#pauseBtn").click();
  await expect.poll(async () => (await debugState(page)).state, { timeout: 3_000 }).toBe("PAUSED");
  await page.getByRole("button", { name: "Reprendre" }).click();
  await waitForPlaying(page);

  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect.poll(async () => (await debugState(page)).state, { timeout: 3_000 }).toBe("PAUSED");
  await expect(page.locator("#pauseKicker")).toHaveText("PAUSE AUTOMATIQUE");
  await page.getByRole("button", { name: "Recommencer" }).click();
  await expect.poll(async () => (await debugState(page)).state, { timeout: 8_000 }).toBe("PLAYING");
  await expect(page.locator("#pauseScreen")).toBeHidden();

  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("tactile analogique, acceleration auto, gaucher, tutoriel et manette simulee", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await page.getByRole("button", { name: "RÉGLAGES" }).tap();
  await expect(page.locator("#settingsPanel")).toBeVisible();
  await page.locator("label[for=optSteerAnalog]").tap();
  await page.locator("label[for=optAutoAccel]").tap();
  await page.locator("label[for=optLeftHanded]").tap();
  await page.locator("label[for=optVibration]").tap();
  const rowSizes = await page.evaluate(() =>
    [...document.querySelectorAll("#settingsPanel .check-row")].map((el) => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height };
    }),
  );
  expect(rowSizes.length).toBe(5);
  for (const r of rowSizes) expect(r.h).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "Fermer les réglages" }).tap();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("tournee-des-toits-v1") ?? "{}"));
  expect(saved).toMatchObject({ steerAnalog: true, autoAccel: true, leftHanded: true, vibration: true });

  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).tap();
  await waitForPlaying(page);
  await expect(page.locator(".ui-root")).toHaveClass(/left-handed/);
  await expect(page.locator("#touchSteer")).toBeVisible();
  await expect(page.locator('button[aria-label="Tourner à droite"]')).toBeHidden();
  const box = await page.locator("#touchSteer").boundingBox();
  if (!box) throw new Error("pad de glissement absent");
  await page.locator("#touchSteer").dispatchEvent("pointerdown", { pointerId: 31, pointerType: "touch", isPrimary: true, button: 0, clientX: box.x + box.width * 0.9, clientY: box.y + box.height / 2 });
  await expect.poll(async () => (await debugState(page)).steer, { timeout: 4_000, intervals: [100, 200] }).toBeGreaterThan(0.4);
  await page.locator("#touchSteer").dispatchEvent("pointerup", { pointerId: 31, pointerType: "touch", isPrimary: true, button: 0 });
  await expect.poll(async () => (await debugState(page)).steer, { timeout: 3_000 }).toBe(0);
  await expect.poll(async () => (await debugState(page)).speed, { timeout: 8_000, intervals: [100, 250] }).toBeGreaterThan(30);

  await expect(page.locator("#tutorialTip")).toBeVisible();
  await expect(page.locator("#tutorialText")).toContainText("Drift");
  await page.getByRole("button", { name: "Compris" }).tap();
  await expect(page.locator("#tutorialTip")).toBeHidden();
  await expect.poll(async () => (await debugState(page)).save.tutorialSeen, { timeout: 3_000 }).toBe(true);
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
  await context.close();

  // Manette simulee : stick, gachette et bouton Start.
  const padContext = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const padPage = await padContext.newPage();
  await padPage.addInitScript(() => {
    const state = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
    (window as unknown as { __fakePad: typeof state }).__fakePad = state;
    navigator.getGamepads = () => [
      {
        connected: true,
        id: "Manette test",
        index: 0,
        mapping: "standard",
        timestamp: 0,
        axes: state.axes,
        buttons: state.buttons,
      } as unknown as Gamepad,
    ];
  });
  const padTracker = await trackErrors(padPage);
  await padPage.goto("./?debug");
  await padPage.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(padPage);
  await padPage.evaluate(() => {
    const pad = (window as unknown as { __fakePad: { axes: number[]; buttons: { pressed: boolean; value: number }[] } }).__fakePad;
    pad.axes[0] = -0.8;
    pad.buttons[7] = { pressed: true, value: 1 };
  });
  await expect.poll(async () => (await debugState(padPage)).gamepad.steer, { timeout: 3_000, intervals: [100, 200] }).toBeLessThan(-0.3);
  await expect.poll(async () => (await debugState(padPage)).gamepad.throttle, { timeout: 3_000 }).toBe(true);
  await expect.poll(async () => (await debugState(padPage)).speed, { timeout: 8_000, intervals: [100, 250] }).toBeGreaterThan(30);
  await padPage.evaluate(() => {
    const pad = (window as unknown as { __fakePad: { axes: number[]; buttons: { pressed: boolean; value: number }[] } }).__fakePad;
    pad.buttons[9] = { pressed: true, value: 1 };
  });
  await expect.poll(async () => (await debugState(padPage)).state, { timeout: 3_000 }).toBe("PAUSED");
  await padPage.evaluate(() => {
    const pad = (window as unknown as { __fakePad: { axes: number[]; buttons: { pressed: boolean; value: number }[] } }).__fakePad;
    pad.buttons[9] = { pressed: false, value: 0 };
  });
  await expect.poll(async () => (await debugState(padPage)).gamepad.pause, { timeout: 3_000 }).toBe(false);
  await padPage.evaluate(() => {
    const pad = (window as unknown as { __fakePad: { axes: number[]; buttons: { pressed: boolean; value: number }[] } }).__fakePad;
    pad.buttons[9] = { pressed: true, value: 1 };
  });
  await expect.poll(async () => (await debugState(padPage)).state, { timeout: 3_000 }).toBe("RESUMING");
  await padPage.evaluate(() => {
    const pad = (window as unknown as { __fakePad: { axes: number[]; buttons: { pressed: boolean; value: number }[] } }).__fakePad;
    pad.buttons[9] = { pressed: false, value: 0 };
  });
  await waitForPlaying(padPage);
  expect(padTracker.errors).toEqual([]);
  expect(padTracker.external).toEqual([]);
  await padContext.close();
});


test("contrats de tournee, carnet du defi du jour et livrees", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  const initial = await debugState(page);
  expect(initial.contracts).toHaveLength(3);
  expect(new Set(initial.contracts.map((c) => c.label)).size).toBe(3);
  await page.getByRole("button", { name: "DÉFI DU JOUR" }).click();
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  expect((await debugState(page)).contracts).toHaveLength(3);

  await page.keyboard.press("KeyP");
  await expect.poll(async () => (await debugState(page)).state, { timeout: 3_000 }).toBe("PAUSED");
  await expect(page.locator("#pauseContracts")).toBeVisible();
  await expect(page.locator("#pauseContracts li")).toHaveCount(3);
  await page.getByRole("button", { name: "Reprendre" }).click();
  await waitForPlaying(page);

  await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { addScore: (n: number) => void; endRun: () => void } } }).__tournee;
    api.debug.addScore(9000);
    api.debug.endRun();
  });
  await expect(page.locator("#results")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("#resContracts")).toBeVisible();
  await expect(page.locator("#resContracts li")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Rejouer la même ville" })).toBeVisible();

  await page.getByRole("button", { name: "Changer de mode" }).click();
  await expect(page.locator("#title")).toBeVisible();
  await page.getByRole("button", { name: "CARNET DE TOURNÉE" }).click();
  await expect(page.locator("#carnetPanel")).toBeVisible();
  await expect(page.locator("#dailyStreak")).toContainText("Série : 1 jour");
  await expect(page.locator("#dailyStreak")).toContainText("9 000 pts");
  await expect(page.locator("#dailyGrid .daily-day")).toHaveCount(7);
  await expect(page.locator("#dailyGrid .daily-day.medal-silver")).toHaveCount(1);
  await expect(page.locator("#skinList .skin-btn")).toHaveCount(4);
  await expect(page.locator('#skinList button[data-skin="nordic"]')).toBeDisabled();
  await page.getByRole("button", { name: "Fermer le carnet" }).click();

  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem("tournee-des-toits-v1") ?? "{}");
    save.trophies = ["first-delivery", "deliver-20", "combo-12", "fever-30", "letters-3", "wishes-3", "tricks-5", "score-10000", "score-30000", "defi-joue"];
    localStorage.setItem("tournee-des-toits-v1", JSON.stringify(save));
  });
  await page.reload();
  await page.getByRole("button", { name: "CARNET DE TOURNÉE" }).click();
  await page.locator('#skinList button[data-skin="gold"]').click();
  await expect(page.locator('#skinList button[data-skin="gold"]')).toHaveAttribute("aria-pressed", "true");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("tournee-des-toits-v1") ?? "{}"));
  expect(saved.skin).toBe("gold");
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("colis express, fantome du record et rejouer la meme ville", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  await page.waitForTimeout(500);
  const spawned = await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { spawnExpress: () => boolean } } }).__tournee;
    return api.debug.spawnExpress();
  });
  expect(spawned).toBe(true);
  await expect.poll(async () => (await debugState(page)).express.length, { timeout: 3_000 }).toBe(1);
  const timer1 = (await debugState(page)).express[0].timer;
  await page.waitForTimeout(400);
  const timer2 = (await debugState(page)).express[0].timer;
  expect(timer2).toBeLessThan(timer1);

  const before = await debugState(page);
  const delivered = await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { deliverExpress: () => boolean } } }).__tournee;
    return api.debug.deliverExpress();
  });
  expect(delivered).toBe(true);
  await expect.poll(async () => (await debugState(page)).express.length, { timeout: 3_000 }).toBe(0);
  await expect.poll(async () => (await debugState(page)).delivered, { timeout: 3_000 }).toBe(before.delivered + 1);
  const after = await debugState(page);
  expect(after.score).toBeGreaterThan(before.score + 700);

  await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { addScore: (n: number) => void; endRun: () => void } } }).__tournee;
    api.debug.addScore(3000);
    api.debug.endRun();
  });
  await expect(page.locator("#results")).toBeVisible({ timeout: 10_000 });
  const st = await debugState(page);
  const ghostSeed = st.save.ghosts.tournee?.seed ?? 0;
  expect(ghostSeed).toBe(st.seed);
  expect(st.save.ghosts.tournee?.samples.length ?? 0).toBeGreaterThan(0);
  const seedBefore = st.seed;

  await page.getByRole("button", { name: "Rejouer la même ville" }).click();
  await waitForPlaying(page);
  const replay = await debugState(page);
  expect(replay.seed).toBe(seedBefore);
  expect(replay.ghost.active).toBe(true);
  await expect.poll(async () => (await debugState(page)).ghost.visible, { timeout: 3_000 }).toBe(true);

  await page.keyboard.press("KeyP");
  await expect.poll(async () => (await debugState(page)).state, { timeout: 3_000 }).toBe("PAUSED");
  await page.getByRole("button", { name: "Quitter vers le titre" }).click();
  await expect(page.locator("#title")).toBeVisible();
  await expect(page.locator("#ghostBtn")).toBeVisible();
  await page.locator("#ghostBtn").click();
  await waitForPlaying(page);
  const challenge = await debugState(page);
  expect(challenge.seed).toBe(ghostSeed);
  expect(challenge.ghost.active).toBe(true);
  await expect.poll(async () => (await debugState(page)).ghost.visible, { timeout: 3_000 }).toBe(true);

  await page.keyboard.press("KeyP");
  await expect.poll(async () => (await debugState(page)).state, { timeout: 3_000 }).toBe("PAUSED");
  await page.getByRole("button", { name: "Quitter vers le titre" }).click();
  await page.getByRole("button", { name: "RÉGLAGES" }).click();
  await page.locator("label[for=optShowGhost]").click();
  await page.getByRole("button", { name: "Fermer les réglages" }).click();
  const disabled = await page.evaluate(() => JSON.parse(localStorage.getItem("tournee-des-toits-v1") ?? "{}"));
  expect(disabled.showGhost).toBe(false);
  await page.locator("#ghostBtn").click();
  await waitForPlaying(page);
  await page.waitForTimeout(250);
  expect((await debugState(page)).ghost.visible).toBe(false);
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});


test("qualite graphique persistee et resolution appliquee", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./?debug");
  await page.getByRole("button", { name: "RÉGLAGES" }).click();
  const selectSize = await page.locator("#qualitySelect").evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { h: r.height, options: (el as HTMLSelectElement).options.length };
  });
  expect(selectSize.h).toBeGreaterThanOrEqual(44);
  expect(selectSize.options).toBe(4);
  await page.locator("#qualitySelect").selectOption("low");
  await page.getByRole("button", { name: "Fermer les réglages" }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("tournee-des-toits-v1") ?? "{}"));
  expect(saved.quality).toBe("low");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  const st = await debugState(page);
  expect(st.quality.level).toBe("low");
  expect(st.quality.resolved.level).toBe("low");
  expect(st.quality.resolved.pixelRatio).toBe(1);
  expect(st.district).toBe("marche");
  await page.keyboard.press("KeyP");
  await expect.poll(async () => (await debugState(page)).state, { timeout: 3_000 }).toBe("PAUSED");
  await page.getByRole("button", { name: "Quitter vers le titre" }).click();
  await page.getByRole("button", { name: "RÉGLAGES" }).click();
  await expect(page.locator("#qualitySelect")).toHaveValue("low");
  await page.locator("#qualitySelect").selectOption("auto");
  await page.getByRole("button", { name: "Fermer les réglages" }).click();
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem("tournee-des-toits-v1") ?? "{}"));
  expect(restored.quality).toBe("auto");
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});
