import { describe, expect, it } from "vitest";
import { GHOST_MAX_SAMPLES, appendGhostSample, sampleGhostAt, validateGhost, type GhostSample } from "./ghost";

describe("fantome du record", () => {
  it("ajoute des echantillons valides, refuses les invalides et plafonne", () => {
    const samples: GhostSample[] = [];
    expect(appendGhostSample(samples, 0, 1, 2, 3, 0)).toBe(true);
    expect(appendGhostSample(samples, Number.NaN, 1, 2, 3, 0)).toBe(false);
    expect(appendGhostSample(samples, -1, 1, 2, 3, 0)).toBe(false);
    expect(appendGhostSample(samples, 0.2, Number.POSITIVE_INFINITY, 2, 3, 0)).toBe(false);
    expect(appendGhostSample(samples, 0.1, 4, 5, 6, 0.5)).toBe(true);
    expect(samples).toHaveLength(2);
    for (let i = 0; i < GHOST_MAX_SAMPLES + 10; i++) appendGhostSample(samples, 1 + i * 0.2, 0, 0, 0, 0);
    expect(samples).toHaveLength(GHOST_MAX_SAMPLES);
  });

  it("interpole la position et le cap entre deux echantillons", () => {
    const samples = [
      { t: 0, x: 0, y: 1, z: 0, h: 3.0 },
      { t: 1, x: 10, y: 3, z: -4, h: -3.0 },
    ];
    expect(sampleGhostAt([], 0)).toBeNull();
    expect(sampleGhostAt(samples, -1)).toEqual({ x: 0, y: 1, z: 0, h: 3.0 });
    const mid = sampleGhostAt(samples, 0.5);
    expect(mid).not.toBeNull();
    expect(mid!.x).toBeCloseTo(5, 5);
    expect(mid!.y).toBeCloseTo(2, 5);
    expect(mid!.z).toBeCloseTo(-2, 5);
    // cap le plus court : 3.0 vers -3.0 equivaut a 3.0 vers 3.283 ; a mi-chemin ~3.14
    expect(Math.abs(mid!.h)).toBeGreaterThan(3.0);
    expect(sampleGhostAt(samples, 1.2)).toBeNull();
  });

  it("valide et nettoie un fantome stocke", () => {
    const valid = {
      mode: "tournee",
      seed: 42,
      score: 1234,
      dateKey: "2026-12-22",
      samples: [
        { t: 0, x: 1, y: 2, z: 3, h: 0.1 },
        { t: 0.2, x: 4, y: 5, z: 6, h: 0.2 },
      ],
    };
    expect(validateGhost(valid)).toEqual(valid);
    expect(validateGhost({ ...valid, mode: "inconnu" })).toBeNull();
    expect(validateGhost({ ...valid, seed: -1 })).toBeNull();
    expect(validateGhost({ ...valid, samples: [] })).toBeNull();
    expect(validateGhost({ ...valid, samples: [{ t: 0, x: "x", y: 2, z: 3, h: 0 }] })).toBeNull();
    expect(validateGhost({ ...valid, dateKey: "bad" })).toBeNull();
    const cleaned = validateGhost({ ...valid, score: -10, samples: [...valid.samples, { t: 0.4, x: Number.NaN, y: 0, z: 0, h: 0 }] });
    expect(cleaned).not.toBeNull();
    expect(cleaned!.score).toBe(0);
    expect(cleaned!.samples).toHaveLength(2);
  });
});
