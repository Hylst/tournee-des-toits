import { expect, test } from "@playwright/test";

test("PWA : manifeste, service worker et partie hors ligne", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("./?debug");
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) throw new Error("lien manifeste absent");
    const response = await fetch(link.href);
    return { status: response.status, type: response.headers.get("content-type") ?? "", data: await response.json() };
  });
  expect(manifest.status).toBe(200);
  expect(manifest.type).toContain("application/manifest+json");
  expect(manifest.data.display).toBe("fullscreen");
  expect(manifest.data.display_override[0]).toBe("fullscreen");
  expect(manifest.data.start_url).toBe("./");
  expect(manifest.data.scope).toBe("./");
  expect(manifest.data.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(
    expect.arrayContaining(["192x192", "512x512"]),
  );
  expect(manifest.data.icons.some((icon: { purpose?: string }) => icon.purpose === "maskable")).toBe(true);

  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 30_000 }).toBe(true);
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(keys.find((key) => key.startsWith("tournee-des-toits-")) ?? "");
    const requests = await cache.keys();
    return { keys, urls: requests.map((request) => new URL(request.url).pathname) };
  });
  expect(cached.keys.some((key) => /^tournee-des-toits-[0-9a-f]{12}$/.test(key))).toBe(true);
  expect(cached.urls.some((url) => url.endsWith("/index.html"))).toBe(true);
  expect(cached.urls.some((url) => url.endsWith("/manifest.webmanifest"))).toBe(true);
  expect(cached.urls.some((url) => url.endsWith("/audio/tempete.mp3"))).toBe(true);

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("h1")).toContainText("LA TOURNÉE");
  await page.getByRole("button", { name: "LANCER LES RÉACTEURS" }).click();
  await page.waitForFunction(
    () => (window as unknown as { __tournee?: { debug: { state: string } } }).__tournee?.debug.state === "PLAYING",
    null,
    { timeout: 20_000 },
  );
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as unknown as { __tournee?: { debug: { audio: { loaded: string[] } } } }).__tournee?.debug.audio
              .loaded.length ?? 0,
        ),
      { timeout: 20_000, intervals: [250, 500] },
    )
    .toBeGreaterThanOrEqual(5);
  expect(errors).toEqual([]);
  await context.close();
});
