import { expect, test, type Browser } from "@playwright/test";
import { trackErrors, waitForPlaying } from "./helpers";

const TOUCH_BUTTONS = [
  "Tourner à gauche",
  "Tourner à droite",
  "Freiner",
  "Accélérer",
  "Drift",
  "Sauter",
  "Lancer un cadeau",
  "Lancer une boule de neige",
];

interface Viewport {
  name: string;
  width: number;
  height: number;
  touch: boolean;
}

const MOBILE_VIEWPORTS: Viewport[] = [
  { name: "360x640", width: 360, height: 640, touch: true },
  { name: "412x915", width: 412, height: 915, touch: true },
  { name: "768x1024", width: 768, height: 1024, touch: true },
  { name: "844x390", width: 844, height: 390, touch: true },
  { name: "915x412", width: 915, height: 412, touch: true },
];

const DESKTOP_VIEWPORTS: Viewport[] = [
  { name: "1280x720", width: 1280, height: 720, touch: false },
  { name: "1920x1080", width: 1920, height: 1080, touch: false },
];

async function openContext(browser: Browser, viewport: Viewport) {
  return browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: viewport.width, height: viewport.height },
    hasTouch: viewport.touch,
    isMobile: viewport.touch,
    deviceScaleFactor: viewport.touch ? 2 : 1,
  });
}

async function checkPlaying(page: import("@playwright/test").Page, touch: boolean) {
  const start = page.getByRole("button", { name: "LANCER LES RÉACTEURS" });
  if (touch) await start.tap();
  else await start.click();
  await waitForPlaying(page);
  const layout = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scroll: doc.scrollWidth,
      inner: window.innerWidth,
      height: window.innerHeight,
      rootScroll: doc.scrollHeight,
    };
  });
  expect(layout.scroll, "debordement horizontal").toBeLessThanOrEqual(layout.inner + 1);
  if (!touch) return;
  const controls = await page.evaluate((names) => {
    return names.map((name) => {
      const button = document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
      if (!button) return { name, found: false, width: 0, height: 0, left: 0, right: 0, top: 0, bottom: 0 };
      const box = button.getBoundingClientRect();
      return {
        name,
        found: true,
        width: box.width,
        height: box.height,
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
      };
    });
  }, TOUCH_BUTTONS);
  for (const control of controls) {
    expect(control.found, `${control.name} present`).toBe(true);
    expect(control.width, `${control.name} largeur`).toBeGreaterThanOrEqual(44);
    expect(control.height, `${control.name} hauteur`).toBeGreaterThanOrEqual(44);
    expect(control.left, `${control.name} bord gauche`).toBeGreaterThanOrEqual(-1);
    expect(control.right, `${control.name} bord droit`).toBeLessThanOrEqual(layout.inner + 1);
    expect(control.top, `${control.name} bord haut`).toBeGreaterThanOrEqual(-1);
    expect(control.bottom, `${control.name} bord bas`).toBeLessThanOrEqual(layout.height + 1);
  }
}

for (const viewport of MOBILE_VIEWPORTS) {
  test(`mobile ${viewport.name} : accueil, partie et commandes tactiles dans l'ecran`, async ({ browser }) => {
    const context = await openContext(browser, viewport);
    const page = await context.newPage();
    const tracker = await trackErrors(page);
    await page.goto("./?debug");
    await expect(page.getByRole("button", { name: "LANCER LES RÉACTEURS" })).toBeVisible();
    const menuLayout = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      inner: window.innerWidth,
    }));
    expect(menuLayout.scroll).toBeLessThanOrEqual(menuLayout.inner + 1);
    await checkPlaying(page, true);
    expect(tracker.errors).toEqual([]);
    expect(tracker.external).toEqual([]);
    await context.close();
  });
}

for (const viewport of DESKTOP_VIEWPORTS) {
  test(`bureau ${viewport.name} : accueil et partie sans debordement`, async ({ browser }) => {
    const context = await openContext(browser, viewport);
    const page = await context.newPage();
    const tracker = await trackErrors(page);
    await page.goto("./?debug");
    await expect(page.getByRole("button", { name: "LANCER LES RÉACTEURS" })).toBeVisible();
    await checkPlaying(page, false);
    expect(tracker.errors).toEqual([]);
    expect(tracker.external).toEqual([]);
    await context.close();
  });
}
