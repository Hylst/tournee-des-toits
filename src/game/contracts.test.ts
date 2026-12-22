import { describe, expect, it } from "vitest";
import { CONTRACT_COUNT, ContractTracker, makeContracts } from "./contracts";

describe("contrats de tournee", () => {
  it("tire trois contrats deterministes et distincts depuis la graine", () => {
    const a = makeContracts(12345);
    const b = makeContracts(12345);
    const c = makeContracts(67890);
    expect(a).toEqual(b);
    expect(a).toHaveLength(CONTRACT_COUNT);
    expect(new Set(a.map((x) => x.kind)).size).toBe(CONTRACT_COUNT);
    expect(a).not.toEqual(c);
    for (const def of a) {
      expect(def.label.length).toBeGreaterThan(3);
      expect(def.target).toBeGreaterThan(0);
      expect(def.points).toBeGreaterThan(0);
    }
  });

  it("avance la progression, plafonne a la cible et ne complete qu une fois", () => {
    const defs = [
      { kind: "deliver" as const, target: 2, label: "Livrer 2 cheminées", points: 300 },
      { kind: "letters" as const, target: 1, label: "Livrer 1 boîte aux lettres", points: 200 },
    ];
    const tracker = new ContractTracker(defs);
    expect(tracker.advance("deliver", 1)).toEqual([]);
    expect(tracker.items[0].progress).toBe(1);
    expect(tracker.advance("deliver", 5)).toEqual([defs[0]]);
    expect(tracker.items[0].progress).toBe(2);
    expect(tracker.advance("deliver", 1)).toEqual([]);
    expect(tracker.advance("letters", 0)).toEqual([]);
    expect(tracker.advance("letters", -2)).toEqual([]);
    expect(tracker.advance("letters", Number.NaN)).toEqual([]);
    expect(tracker.advance("letters", 1)).toEqual([defs[1]]);
    expect(tracker.doneCount).toBe(2);
    expect(tracker.totalPoints).toBe(500);
  });

  it("gere un seuil de combo avec reach et un instantane lisible", () => {
    const defs = [
      { kind: "combo" as const, target: 8, label: "Atteindre le combo x8", points: 450 },
      { kind: "grind" as const, target: 2, label: "Grinder 2 guirlandes", points: 350 },
    ];
    const tracker = new ContractTracker(defs);
    expect(tracker.reach("combo", 5)).toEqual([]);
    expect(tracker.items[0].progress).toBe(5);
    expect(tracker.reach("combo", 3)).toEqual([]);
    expect(tracker.items[0].progress).toBe(5);
    expect(tracker.reach("combo", 8)).toEqual([defs[0]]);
    tracker.advance("grind", 1);
    expect(tracker.snapshot()).toEqual([
      { label: "Atteindre le combo x8", progress: 8, target: 8, done: true, points: 450 },
      { label: "Grinder 2 guirlandes", progress: 1, target: 2, done: false, points: 350 },
    ]);
    const snap = tracker.snapshot();
    snap[0].done = false;
    expect(tracker.items[0].done).toBe(true);
  });
});
