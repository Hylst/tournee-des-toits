import { describe, expect, it } from "vitest";
import { TROPHIES, evaluateTrophies, recordRun, type RunSummary } from "./progression";
import { parseSave, type SaveData } from "./save";

function run(partial: Partial<RunSummary> = {}): RunSummary {
  return {
    mode: "tournee",
    score: 0,
    delivered: 0,
    letters: 0,
    stars: 0,
    wishes: 0,
    tricks: 0,
    bestCombo: 1,
    distanceKm: 0,
    grinds: 0,
    rolls: 0,
    feverSeconds: 0,
    duration: 60,
    dateKey: "2026-12-22",
    ...partial,
  };
}

function fresh(): SaveData {
  return parseSave(null);
}

describe("carnet de trophees", () => {
  it("contient au moins douze trophees uniques et documentes", () => {
    expect(TROPHIES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(TROPHIES.map((t) => t.id)).size).toBe(TROPHIES.length);
    for (const t of TROPHIES) {
      expect(t.name.length).toBeGreaterThan(2);
      expect(t.description.length).toBeGreaterThan(8);
    }
  });

  it("debloque les trophees d une tournee chargee", () => {
    const unlocked = evaluateTrophies(
      run({ delivered: 20, bestCombo: 12, feverSeconds: 31, letters: 3, wishes: 3, tricks: 5, score: 30000 }),
      fresh(),
    );
    expect(unlocked).toEqual(expect.arrayContaining(["first-delivery", "deliver-20", "combo-12", "fever-30", "letters-3", "wishes-3", "tricks-5", "score-10000", "score-30000"]));
  });

  it("debloque les trophees propres a la Tempete et au Defi", () => {
    expect(evaluateTrophies(run({ mode: "tempete", duration: 65 }), fresh())).toEqual(expect.arrayContaining(["tempete-60"]));
    expect(evaluateTrophies(run({ mode: "tempete", duration: 125 }), fresh())).toEqual(expect.arrayContaining(["tempete-60", "tempete-120"]));
    expect(evaluateTrophies(run({ mode: "defi" }), fresh())).toContain("defi-joue");
  });

  it("ne redebloque pas un trophee deja acquis", () => {
    const save = fresh();
    save.trophies.push("first-delivery");
    expect(evaluateTrophies(run({ delivered: 1 }), save)).not.toContain("first-delivery");
  });
});

describe("enregistrement d une tournee", () => {
  it("met a jour le record, le top 5 et les statistiques de la Tournee", () => {
    const r = recordRun(fresh(), run({ score: 1234, delivered: 5, letters: 1, stars: 8, wishes: 1, tricks: 2, bestCombo: 6, distanceKm: 1.234, grinds: 2, rolls: 1, feverSeconds: 4.5 }));
    expect(r.newBest).toBe(true);
    expect(r.save.best).toBe(1234);
    expect(r.save.top5.tournee).toEqual([1234]);
    expect(r.save.stats).toMatchObject({ runs: 1, delivered: 5, letters: 1, stars: 8, wishes: 1, tricks: 2, bestCombo: 6, grinds: 2, rolls: 1 });
    expect(r.save.stats.distanceKm).toBeCloseTo(1.23, 2);
    expect(r.unlocked).toContain("first-delivery");
    expect(r.save.trophies).toContain("first-delivery");
  });

  it("garde les cinq meilleurs scores tries et separes par mode", () => {
    let save = fresh();
    for (const score of [100, 500, 300, 900, 700, 200, 800]) save = recordRun(save, run({ score })).save;
    expect(save.top5.tournee).toEqual([900, 800, 700, 500, 300]);
    expect(save.top5.tempete).toEqual([]);
    expect(save.best).toBe(900);
    save = recordRun(save, run({ mode: "tempete", score: 50, duration: 40 })).save;
    expect(save.top5.tempete).toEqual([50]);
    expect(save.bestTempete).toBe(50);
    expect(save.best).toBe(900);
  });

  it("gere le record du jour et le change de date", () => {
    let r = recordRun(fresh(), run({ mode: "defi", score: 400, dateKey: "2026-12-22" }));
    expect(r.newBest).toBe(true);
    expect(r.save.daily).toEqual({ date: "2026-12-22", score: 400 });
    expect(r.save.bestDefi).toBe(400);
    r = recordRun(r.save, run({ mode: "defi", score: 300, dateKey: "2026-12-22" }));
    expect(r.newBest).toBe(false);
    expect(r.save.daily).toEqual({ date: "2026-12-22", score: 400 });
    r = recordRun(r.save, run({ mode: "defi", score: 100, dateKey: "2026-12-23" }));
    expect(r.newBest).toBe(true);
    expect(r.save.daily).toEqual({ date: "2026-12-23", score: 100 });
    expect(r.save.bestDefi).toBe(400);
    expect(r.save.dailyLog).toEqual({ "2026-12-22": 400, "2026-12-23": 100 });
    const tournee = recordRun(r.save, run({ mode: "tournee", score: 9999, dateKey: "2026-12-24" }));
    expect(tournee.save.dailyLog).toEqual({ "2026-12-22": 400, "2026-12-23": 100 });
    expect(r.save.dailyLog).toEqual({ "2026-12-22": 400, "2026-12-23": 100 });
  });

  it("debloque le trophee des dix tournees", () => {
    let save = fresh();
    for (let i = 0; i < 9; i += 1) save = recordRun(save, run({ score: 10 })).save;
    expect(save.trophies).not.toContain("runs-10");
    const last = recordRun(save, run({ score: 10 }));
    expect(last.unlocked).toContain("runs-10");
    expect(last.save.stats.runs).toBe(10);
  });

  it("ne modifie pas la sauvegarde d origine", () => {
    const save = fresh();
    recordRun(save, run({ score: 999, delivered: 3 }));
    expect(save.best).toBe(0);
    expect(save.stats.runs).toBe(0);
    expect(save.top5.tournee).toEqual([]);
  });
});
