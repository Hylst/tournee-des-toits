import { describe, expect, it } from "vitest";
import { v3, type Garland } from "./core";
import { sampleGarland } from "./SleighPhysicsEngine";

function straightGarland(): Garland {
  const pts = [v3(0, 5, 0), v3(3, 5, 0), v3(3, 5, -4)];
  const cum = [0, 3, 7];
  return {
    kind: "low",
    pts,
    cum,
    total: 7,
    capture: 2,
    poleA: v3(0, 0, 0),
    poleB: v3(3, 0, -4),
    view: null,
  };
}

describe("echantillonnage des guirlandes", () => {
  it("suit la polyligne sur ses deux segments", () => {
    const g = straightGarland();
    const out = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, s: 0, d: 0 };
    sampleGarland(g, 0, out);
    expect([out.x, out.y, out.z]).toEqual([0, 5, 0]);
    expect([out.tx, out.ty, out.tz]).toEqual([1, 0, 0]);
    sampleGarland(g, 1.5, out);
    expect(out.x).toBeCloseTo(1.5, 6);
    expect(out.z).toBeCloseTo(0, 6);
    sampleGarland(g, 3, out);
    expect(out.x).toBeCloseTo(3, 6);
    expect(out.z).toBeCloseTo(0, 6);
    expect([out.tx, out.ty, out.tz]).toEqual([1, 0, 0]);
    sampleGarland(g, 3.01, out);
    expect([out.tx, out.ty, out.tz]).toEqual([0, 0, -1]);
    sampleGarland(g, 5, out);
    expect(out.x).toBeCloseTo(3, 6);
    expect(out.z).toBeCloseTo(-2, 6);
    expect(out.tx).toBeCloseTo(0, 6);
    expect(out.tz).toBeCloseTo(-1, 6);
  });

  it("borne les abscisses hors de la guirlande", () => {
    const g = straightGarland();
    const out = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, s: 0, d: 0 };
    sampleGarland(g, -5, out);
    expect(out.s).toBe(0);
    expect(out.x).toBe(0);
    sampleGarland(g, 99, out);
    expect(out.s).toBeCloseTo(7, 6);
    expect(out.x).toBeCloseTo(3, 6);
    expect(out.z).toBeCloseTo(-4, 6);
  });
});
