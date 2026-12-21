import { describe, expect, it } from "vitest";
import {
  Pool,
  Rng,
  clamp,
  damp,
  lerp,
  slabSlopeAt,
  slabTiltProfile,
  slabTopY,
  smoothstep,
  wrapPi,
  type Slab,
} from "./core";

function slab(partial: Partial<Slab> = {}): Slab {
  return {
    minX: -10,
    maxX: 10,
    minZ: -100,
    maxZ: 0,
    y: 0,
    cx: 0,
    slope: 0,
    walls: false,
    icy: false,
    ramp: null,
    view: null,
    ...partial,
  };
}

describe("outils mathematiques", () => {
  it("borne, interpole et lisse les valeurs", () => {
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(0.5)).toBeCloseTo(0.5, 6);
    expect(damp(0, 10, 4, 0.25)).toBeCloseTo(10 * (1 - Math.exp(-1)), 6);
  });

  it("ramene un angle dans ]-pi, pi]", () => {
    expect(wrapPi(0)).toBe(0);
    expect(wrapPi(Math.PI * 3)).toBeCloseTo(Math.PI, 6);
    expect(wrapPi(-Math.PI * 2.5)).toBeCloseTo(-Math.PI * 0.5, 6);
  });
});

describe("Rng deterministe", () => {
  it("produit la meme suite pour la meme graine", () => {
    const a = new Rng(20261225);
    const b = new Rng(20261225);
    const suiteA = Array.from({ length: 8 }, () => a.next());
    const suiteB = Array.from({ length: 8 }, () => b.next());
    expect(suiteA).toEqual(suiteB);
    expect(new Set(suiteA).size).toBe(8);
    for (const value of suiteA) expect(value).toBeGreaterThanOrEqual(0);
    for (const value of suiteA) expect(value).toBeLessThan(1);
  });

  it("respecte les bornes de range, int et chance", () => {
    const rng = new Rng(7);
    for (let i = 0; i < 200; i += 1) {
      const v = rng.range(-2, 5);
      expect(v).toBeGreaterThanOrEqual(-2);
      expect(v).toBeLessThanOrEqual(5);
      const n = rng.int(3, 6);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(6);
    }
    expect(rng.chance(0)).toBe(false);
    expect(rng.chance(1)).toBe(true);
  });

  it("choisit toujours dans le tableau fourni", () => {
    const rng = new Rng(99);
    const items = ["a", "b", "c"] as const;
    for (let i = 0; i < 50; i += 1) expect(items).toContain(rng.pick(items));
  });
});

describe("Pool", () => {
  it("prechauffe, recycle et cree a la demande", () => {
    let created = 0;
    const pool = new Pool(() => ({ id: ++created }), 2);
    expect(created).toBe(2);
    expect(pool.all).toHaveLength(2);
    const first = pool.acquire();
    const second = pool.acquire();
    expect(first).not.toBe(second);
    expect(created).toBe(2);
    pool.release(first);
    expect(pool.acquire()).toBe(first);
    const third = pool.acquire();
    expect(created).toBe(3);
    expect(pool.all).toContain(third);
  });
});

describe("toits inclines", () => {
  it("reste plat sur un toit sans pente", () => {
    const s = slab();
    expect(slabTiltProfile(s, -50)).toBe(0);
    expect(slabTopY(s, 5, -50)).toBe(0);
    expect(slabSlopeAt(s, -50)).toBe(0);
  });

  it("annule la pente aux extremites et l applique au milieu", () => {
    const s = slab({ slope: 0.25, cx: 2, y: 1 });
    expect(slabTiltProfile(s, 0)).toBe(0);
    expect(slabTiltProfile(s, -100)).toBe(0);
    expect(slabTiltProfile(s, -50)).toBe(1);
    expect(slabSlopeAt(s, -50)).toBeCloseTo(0.25, 6);
    expect(slabTopY(s, 6, -50)).toBeCloseTo(1 + 0.25 * 4, 6);
    expect(slabTopY(s, 6, 0)).toBeCloseTo(1, 6);
    expect(slabTiltProfile(s, -10)).toBeGreaterThan(0);
    expect(slabTiltProfile(s, -10)).toBeLessThan(1);
  });
});
