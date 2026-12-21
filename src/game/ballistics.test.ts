import { describe, expect, it } from "vitest";
import { solveBallistic } from "./BallisticsAndChimneys";
import { v3 } from "./core";

describe("balistique inversee", () => {
  it("passe exactement par la cible au temps T", () => {
    const origin = v3(0, 2, 0);
    const target = v3(12, 5, -30);
    const T = 0.55;
    const g = 70;
    const v = v3();
    solveBallistic(origin, target, T, g, v);
    const x = origin.x + v.x * T;
    const y = origin.y + v.y * T - 0.5 * g * T * T;
    const z = origin.z + v.z * T;
    expect(x).toBeCloseTo(target.x, 6);
    expect(y).toBeCloseTo(target.y, 6);
    expect(z).toBeCloseTo(target.z, 6);
  });

  it("retombe sur la cible avec la gravite des boules de neige", () => {
    const origin = v3(-4, 1.6, 8);
    const target = v3(3, 4.4, -12);
    const T = 0.32;
    const g = 26;
    const v = v3();
    solveBallistic(origin, target, T, g, v);
    const y = origin.y + v.y * T - 0.5 * g * T * T;
    expect(y).toBeCloseTo(target.y, 6);
    expect(v.x).toBeCloseTo((target.x - origin.x) / T, 6);
    expect(v.z).toBeCloseTo((target.z - origin.z) / T, 6);
  });
});
