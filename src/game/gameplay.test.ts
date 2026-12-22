import { describe, expect, it } from "vitest";
import { CLIMAX_TIME, DISTRICT_LENGTH, EXPRESS_DURATION, EXPRESS_FIRST, EXPRESS_PERIOD, STORM_GRAPPINS, TRICK_CHAIN_WINDOW, TrickTracker, WISH_NEEDED, WishMeter, dailySeed, districtForChunk, localDateKey, pickWishEffect, shouldSpawnExpress, shouldStartClimax, spatialPan } from "./gameplay";

describe("jauge de voeu", () => {
  it("demarre vide et ne declenche qu au seuil", () => {
    const w = new WishMeter();
    expect(w.stars).toBe(0);
    expect(w.wishes).toBe(0);
    expect(w.add(1)).toBe(false);
    expect(w.add(WISH_NEEDED - 2)).toBe(false);
    expect(w.stars).toBe(WISH_NEEDED - 1);
    expect(w.add(1)).toBe(true);
    expect(w.wishes).toBe(1);
    expect(w.stars).toBe(0);
    expect(w.frac).toBe(0);
  });

  it("accepte une etoile doree et garde le surplus", () => {
    const w = new WishMeter();
    w.add(8);
    expect(w.add(3)).toBe(true);
    expect(w.stars).toBe(1);
    expect(w.frac).toBeCloseTo(0.1, 6);
  });

  it("se remet a zero", () => {
    const w = new WishMeter();
    w.add(12);
    w.reset();
    expect(w.stars).toBe(0);
    expect(w.wishes).toBe(0);
  });
});

describe("choix du voeu", () => {
  it("priorite au souffle polaire quand un conduit brule", () => {
    expect(pickWishEffect({ timeLeft: 5, burningNear: 1, giftTargetsNear: 0 })).toBe("frost");
  });

  it("donne du temps quand le chrono est bas", () => {
    expect(pickWishEffect({ timeLeft: 20, burningNear: 0, giftTargetsNear: 4 })).toBe("time");
    expect(pickWishEffect({ timeLeft: 12, burningNear: 0, giftTargetsNear: 4 })).toBe("time");
  });

  it("offre une pluie de cadeaux sinon", () => {
    expect(pickWishEffect({ timeLeft: 30, burningNear: 0, giftTargetsNear: 2 })).toBe("gifts");
  });

  it("retombe sur le sablier sans cible a livrer", () => {
    expect(pickWishEffect({ timeLeft: 30, burningNear: 0, giftTargetsNear: 0 })).toBe("time");
  });
});

describe("figures et enchainements", () => {
  it("enchaine deux figures dans la fenetre puis repart", () => {
    const t = new TrickTracker();
    expect(t.register(1)).toEqual({ chained: false, chain: 1 });
    expect(t.register(1 + TRICK_CHAIN_WINDOW - 0.1)).toEqual({ chained: true, chain: 2 });
    expect(t.register(1 + TRICK_CHAIN_WINDOW * 2 + 1)).toEqual({ chained: false, chain: 1 });
    expect(t.tricks).toBe(3);
    expect(t.bestChain).toBe(2);
  });

  it("borne l enchainement et oublie tout au reset", () => {
    const t = new TrickTracker();
    t.register(0);
    t.register(1);
    t.register(2);
    t.register(3);
    t.register(4);
    expect(t.register(5).chain).toBe(6);
    t.reset();
    expect(t.tricks).toBe(0);
    expect(t.bestChain).toBe(0);
    expect(t.register(10).chained).toBe(false);
  });
});

describe("climax de fin de tournee", () => {
  it("ne demarre qu une fois dans les dix dernieres secondes", () => {
    expect(shouldStartClimax(CLIMAX_TIME, false, true)).toBe(true);
    expect(shouldStartClimax(CLIMAX_TIME + 0.1, false, true)).toBe(false);
    expect(shouldStartClimax(CLIMAX_TIME, true, true)).toBe(false);
    expect(shouldStartClimax(0, false, true)).toBe(false);
    expect(shouldStartClimax(-1, false, true)).toBe(false);
    expect(shouldStartClimax(CLIMAX_TIME, false, false)).toBe(false);
  });
});

describe("defi du jour", () => {
  it("formate la date locale avec des zeros", () => {
    expect(localDateKey(new Date(2026, 11, 22, 15, 30))).toBe("2026-12-22");
    expect(localDateKey(new Date(2027, 0, 5, 0, 5))).toBe("2027-01-05");
  });

  it("donne la meme graine toute la journee et une autre le lendemain", () => {
    const matin = new Date(2026, 11, 22, 8, 0);
    const soir = new Date(2026, 11, 22, 23, 59);
    const lendemain = new Date(2026, 11, 23, 8, 0);
    expect(dailySeed(matin)).toBe(dailySeed(soir));
    expect(dailySeed(matin)).not.toBe(dailySeed(lendemain));
    expect(Number.isInteger(dailySeed(matin))).toBe(true);
    expect(dailySeed(matin)).toBeGreaterThanOrEqual(0);
    expect(dailySeed(matin)).toBeLessThanOrEqual(0xffffffff);
  });

  it("garde trois grappins pour la Tempete", () => {
    expect(STORM_GRAPPINS).toBe(3);
  });
});

describe("quartiers thematiques", () => {
  it("alterne marche, vieille ville et quais tous les quatre troncons", () => {
    expect(DISTRICT_LENGTH).toBe(4);
    expect(districtForChunk(0)).toBe("marche");
    expect(districtForChunk(3)).toBe("marche");
    expect(districtForChunk(4)).toBe("vieille");
    expect(districtForChunk(7)).toBe("vieille");
    expect(districtForChunk(8)).toBe("quais");
    expect(districtForChunk(11)).toBe("quais");
    expect(districtForChunk(12)).toBe("marche");
    expect(districtForChunk(13)).toBe("marche");
  });

  it("tolere les index negatifs ou non entiers", () => {
    expect(districtForChunk(-3)).toBe("marche");
    expect(districtForChunk(4.9)).toBe("vieille");
    expect(districtForChunk(Number.NaN)).toBe("marche");
  });
});

describe("colis express", () => {
  it("planifie une fenetre periodique sans doublon actif", () => {
    expect(EXPRESS_FIRST).toBe(6);
    expect(EXPRESS_PERIOD).toBe(16);
    expect(EXPRESS_DURATION).toBe(12);
    expect(shouldSpawnExpress(5.9, 6, false)).toBe(false);
    expect(shouldSpawnExpress(6, 6, false)).toBe(true);
    expect(shouldSpawnExpress(20, 6, true)).toBe(false);
    expect(shouldSpawnExpress(Number.NaN, 6, false)).toBe(false);
  });
});

describe("panoramique spatial", () => {
  it("place une cible a droite, a gauche ou devant selon le cap", () => {
    expect(spatialPan(10, 0, 0)).toBeCloseTo(0.8, 5);
    expect(spatialPan(-10, 0, 0)).toBeCloseTo(-0.8, 5);
    expect(spatialPan(0, -10, 0)).toBeCloseTo(0, 5);
    expect(spatialPan(-10, 0, Math.PI / 2)).toBeCloseTo(0, 5);
    expect(spatialPan(0, 10, Math.PI / 2)).toBeCloseTo(-0.8, 5);
    expect(spatialPan(0, 0, 0)).toBe(0);
    expect(spatialPan(Number.NaN, 0, 0)).toBe(0);
  });
});
