import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForPlaying } from "./helpers";

async function expectAxeClean(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const summary = results.violations.map(
    (violation) =>
      `${violation.id} [${violation.impact}] ${violation.nodes
        .map((node) => node.target.join(" "))
        .join(" | ")}`,
  );
  expect(summary, `${label} : ${summary.join(" ; ")}`).toEqual([]);
}

test("axe-core : accueil, partie et bilan sur bureau", async ({ page }) => {
  test.slow();
  await page.goto("./?debug");
  await expectAxeClean(page, "accueil 1440 x 900");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await waitForPlaying(page);
  await expectAxeClean(page, "partie 1440 x 900");
  await page.evaluate(() => {
    const api = (window as unknown as { __tournee: { debug: { addScore: (n: number) => void; endRun: () => void } } }).__tournee;
    api.debug.addScore(500);
    api.debug.endRun();
  });
  await expect(page.locator("#results")).toBeVisible({ timeout: 10_000 });
  await expectAxeClean(page, "bilan 1440 x 900");
});

test("axe-core : accueil et partie sur mobile 390 x 844", async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const mobile = await context.newPage();
  await mobile.goto("./?debug");
  await expectAxeClean(mobile, "accueil 390 x 844");
  await mobile.getByRole("button", { name: "LANCER LES RÉACTEURS" }).tap();
  await waitForPlaying(mobile);
  await expectAxeClean(mobile, "partie 390 x 844");
  await context.close();
});
