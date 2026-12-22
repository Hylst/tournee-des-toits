import { describe, expect, it } from "vitest";
import { DAILY_THRESHOLDS, dailyMedal, dailyStreak, recentDays, recordDaily, shiftDateKey } from "./daily";

describe("defi du jour : medailles, serie et calendrier", () => {
  it("attribue les paliers bronze, argent et or", () => {
    expect(dailyMedal(0)).toBe("none");
    expect(dailyMedal(DAILY_THRESHOLDS.bronze - 1)).toBe("none");
    expect(dailyMedal(DAILY_THRESHOLDS.bronze)).toBe("bronze");
    expect(dailyMedal(DAILY_THRESHOLDS.silver - 1)).toBe("bronze");
    expect(dailyMedal(DAILY_THRESHOLDS.silver)).toBe("silver");
    expect(dailyMedal(DAILY_THRESHOLDS.gold)).toBe("gold");
    expect(dailyMedal(Number.NaN)).toBe("none");
    expect(dailyMedal(-50)).toBe("none");
  });

  it("decale les dates sans derapage de mois, d annee ou de bissextile", () => {
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateKey("2027-01-01", -1)).toBe("2026-12-31");
    expect(shiftDateKey("2024-02-28", 1)).toBe("2024-02-29");
    expect(shiftDateKey("2024-03-01", -1)).toBe("2024-02-29");
    expect(shiftDateKey("2026-12-22", -30)).toBe("2026-11-22");
    expect(shiftDateKey("bad", 1)).toBe("bad");
  });

  it("enregistre le meilleur score du jour, garde les jours joues a zero et taille le journal", () => {
    let log: Record<string, number> = {};
    log = recordDaily(log, "2026-12-22", 1200);
    log = recordDaily(log, "2026-12-22", 900);
    expect(log["2026-12-22"]).toBe(1200);
    log = recordDaily(log, "2026-12-22", 2400);
    expect(log["2026-12-22"]).toBe(2400);
    log = recordDaily(log, "2026-12-23", 0);
    expect(log["2026-12-23"]).toBe(0);
    log = recordDaily(log, "bad", 999);
    expect(log["bad"]).toBeUndefined();
    let many: Record<string, number> = {};
    for (let i = 0; i < 70; i++) many = recordDaily(many, shiftDateKey("2026-12-31", i - 69), i);
    expect(Object.keys(many)).toHaveLength(60);
    expect(many["2026-10-23"]).toBeUndefined();
    expect(many["2026-12-31"]).toBe(69);
  });

  it("compte les series consecutives en cours ou terminees hier", () => {
    const log = { "2026-12-20": 4000, "2026-12-21": 9000, "2026-12-22": 17000 };
    expect(dailyStreak(log, "2026-12-22")).toBe(3);
    expect(dailyStreak(log, "2026-12-23")).toBe(3);
    expect(dailyStreak(log, "2026-12-24")).toBe(0);
    expect(dailyStreak({}, "2026-12-22")).toBe(0);
    expect(dailyStreak({ "2026-12-22": 0 }, "2026-12-22")).toBe(1);
    expect(dailyStreak(log, "bad")).toBe(0);
  });

  it("retourne les sept derniers jours du plus ancien au plus recent", () => {
    const log = { "2026-12-20": 4000, "2026-12-22": 17000 };
    const days = recentDays(log, "2026-12-22", 7);
    expect(days).toHaveLength(7);
    expect(days[0].dateKey).toBe("2026-12-16");
    expect(days[6]).toEqual({ dateKey: "2026-12-22", played: true, score: 17000, medal: "gold" });
    expect(days[4]).toEqual({ dateKey: "2026-12-20", played: true, score: 4000, medal: "bronze" });
    expect(days[5]).toEqual({ dateKey: "2026-12-21", played: false, score: 0, medal: "none" });
  });
});
