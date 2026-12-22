import { describe, expect, it } from "vitest";
import { SAVE_KEY, parseSave, readSave, writeSave, type SaveData } from "./save";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    dump: () => Object.fromEntries(data),
  };
}

describe("sauvegarde v3 de La Tournee des Toits", () => {
  it("retombe sur les valeurs par defaut sans sauvegarde", () => {
    const s = parseSave(null);
    expect(s).toMatchObject({
      version: 3,
      best: 0,
      muted: false,
      musicVolume: 1,
      sfxVolume: 1,
      ambienceVolume: 1,
      bestTempete: 0,
      bestDefi: 0,
      daily: { date: "", score: 0 },
      top5: { tournee: [], tempete: [], defi: [] },
      trophies: [],
      quality: "auto",
      steerAnalog: false,
      autoAccel: false,
      leftHanded: false,
      vibration: false,
      tutorialSeen: false,
      skin: "classic",
      showGhost: true,
      dailyLog: {},
      ghosts: {},
    });
    expect(s.stats.runs).toBe(0);
    expect(readSave(memoryStorage())).toEqual(s);
  });

  it("migre une sauvegarde v1 en conservant record et son", () => {
    const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify({ version: 1, best: 12345.9, muted: true }) });
    const s = readSave(storage);
    expect(s.version).toBe(3);
    expect(s.best).toBe(12345);
    expect(s.muted).toBe(true);
    expect(s.top5.tournee).toEqual([]);
    expect(s.steerAnalog).toBe(false);
  });

  it("migre aussi une ancienne sauvegarde sans version", () => {
    expect(parseSave(JSON.stringify({ best: 4321, muted: true }))).toMatchObject({ version: 3, best: 4321, muted: true });
  });

  it("migre une sauvegarde v2 complete en v3 sans perdre les donnees", () => {
    const raw = JSON.stringify({
      version: 2,
      best: 1000.9,
      muted: true,
      musicVolume: 0.4,
      sfxVolume: 2,
      ambienceVolume: 0.3,
      bestTempete: 500,
      bestDefi: 300,
      daily: { date: "2026-12-22", score: 250 },
      top5: { tournee: [10, 900, 500, 400, 300, 200, -5, "x"], tempete: [50], defi: [] },
      stats: { runs: 3, delivered: 12, letters: 2, stars: 20, wishes: 1, tricks: 4, bestCombo: 9, distanceKm: 2.456, grinds: 5, rolls: 2, feverSeconds: 12.8 },
      trophies: ["first-delivery", "first-delivery", 42, ""],
    });
    const s = parseSave(raw);
    expect(s.version).toBe(3);
    expect(s.best).toBe(1000);
    expect(s.musicVolume).toBe(0.4);
    expect(s.sfxVolume).toBe(1);
    expect(s.ambienceVolume).toBe(0.3);
    expect(s.daily).toEqual({ date: "2026-12-22", score: 250 });
    expect(s.top5.tournee).toEqual([900, 500, 400, 300, 200]);
    expect(s.stats.runs).toBe(3);
    expect(s.stats.distanceKm).toBeCloseTo(2.456, 5);
    expect(s.stats.bestCombo).toBe(9);
    expect(s.trophies).toEqual(["first-delivery"]);
    expect(s.quality).toBe("auto");
    expect(s.tutorialSeen).toBe(false);
  });

  it("relit une sauvegarde v3 complete et borne les reglages", () => {
    const raw = JSON.stringify({
      version: 3,
      best: 1000,
      quality: "high",
      steerAnalog: true,
      autoAccel: true,
      leftHanded: true,
      vibration: true,
      tutorialSeen: true,
      muted: false,
      musicVolume: 0.5,
      sfxVolume: 0.5,
      bestTempete: 0,
      bestDefi: 0,
      daily: { date: "", score: 0 },
      top5: { tournee: [], tempete: [], defi: [] },
      stats: {},
      trophies: [],
    });
    const s = parseSave(raw);
    expect(s).toMatchObject({
      version: 3,
      quality: "high",
      steerAnalog: true,
      autoAccel: true,
      leftHanded: true,
      vibration: true,
      tutorialSeen: true,
    });
    const rich = parseSave(
      JSON.stringify({
        version: 3,
        skin: "gold",
        showGhost: false,
        dailyLog: { "2026-12-21": 4000, "2026-12-22": 17000.9, bad: 50, "2026-12-20": -3 },
        ghosts: {
          tournee: {
            mode: "tournee",
            seed: 42,
            score: 1234,
            dateKey: "2026-12-22",
            samples: [{ t: 0, x: 1, y: 2, z: 3, h: 0 }],
          },
          tempete: { mode: "tournee", seed: 1, score: 1, dateKey: "2026-12-22", samples: [{ t: 0, x: 0, y: 0, z: 0, h: 0 }] },
        },
      }),
    );
    expect(rich.skin).toBe("gold");
    expect(rich.showGhost).toBe(false);
    expect(rich.dailyLog).toEqual({ "2026-12-21": 4000, "2026-12-22": 17000 });
    expect(rich.ghosts.tournee?.seed).toBe(42);
    expect(rich.ghosts.tempete).toBeUndefined();
    const bad = parseSave(JSON.stringify({ version: 3, quality: "ultra", steerAnalog: "oui", autoAccel: 1, leftHanded: null, vibration: {}, tutorialSeen: "true", skin: "violet", showGhost: "non", dailyLog: "x", ghosts: [] }));
    expect(bad).toMatchObject({
      quality: "auto",
      steerAnalog: false,
      autoAccel: false,
      leftHanded: false,
      vibration: false,
      tutorialSeen: false,
      skin: "classic",
      showGhost: true,
      dailyLog: {},
      ghosts: {},
    });
  });

  it("tolere une sauvegarde abimee, vide ou d un autre type", () => {
    for (const raw of ["{broken", "null", "[]", "42", "\"texte\""]) {
      const s = parseSave(raw);
      expect(s.version).toBe(3);
      expect(s.best).toBe(0);
      expect(s.muted).toBe(false);
    }
    expect(parseSave("{}").best).toBe(0);
  });

  it("refuse les records negatifs, infinis ou non numeriques", () => {
    expect(parseSave(JSON.stringify({ version: 3, best: -50 })).best).toBe(0);
    expect(parseSave(JSON.stringify({ version: 3, best: "999" })).best).toBe(0);
    expect(parseSave(JSON.stringify({ version: 3, best: 1e999 })).best).toBe(0);
    expect(parseSave(JSON.stringify({ version: 3, best: 0 })).best).toBe(0);
    expect(parseSave(JSON.stringify({ version: 3, musicVolume: "x" })).musicVolume).toBe(1);
    expect(parseSave(JSON.stringify({ version: 3, musicVolume: -1 })).musicVolume).toBe(0);
  });

  it("ecrit une sauvegarde propre et garde les valeurs valides", () => {
    const storage = memoryStorage();
    const input: SaveData = {
      version: 3,
      best: 4321.8,
      muted: true,
      musicVolume: 0.75,
      sfxVolume: 0.25,
      ambienceVolume: 0.6,
      bestTempete: 800,
      bestDefi: 600,
      daily: { date: "2026-12-22", score: 550 },
      top5: { tournee: [900, 4321], tempete: [800], defi: [600] },
      stats: { runs: 2, delivered: 4, letters: 1, stars: 8, wishes: 0, tricks: 2, bestCombo: 4, distanceKm: 1.2, grinds: 1, rolls: 0, feverSeconds: 3 },
      trophies: ["first-delivery"],
      quality: "medium",
      steerAnalog: true,
      autoAccel: false,
      leftHanded: false,
      vibration: true,
      tutorialSeen: true,
      skin: "nordic",
      showGhost: false,
      dailyLog: { "2026-12-22": 550 },
      ghosts: {},
    };
    const saved = writeSave(input, storage);
    expect(saved).toMatchObject({ version: 3, best: 4321, muted: true, musicVolume: 0.75, sfxVolume: 0.25, ambienceVolume: 0.6, quality: "medium", steerAnalog: true, vibration: true, tutorialSeen: true, skin: "nordic", showGhost: false, dailyLog: { "2026-12-22": 550 } });
    expect(JSON.parse(storage.dump()[SAVE_KEY])).toEqual(saved);
  });

  it("nettoie les valeurs invalides a l ecriture", () => {
    const storage = memoryStorage();
    const base = parseSave(null);
    const saved = writeSave(
      {
        ...base,
        best: Number.NaN,
        bestTempete: -10,
        musicVolume: Number.NaN,
        sfxVolume: 5,
        top5: { tournee: [5, -1, Number.NaN], tempete: [], defi: [] },
        daily: { date: "bad", score: 10 },
      },
      storage,
    );
    expect(saved.best).toBe(0);
    expect(saved.bestTempete).toBe(0);
    expect(saved.musicVolume).toBe(1);
    expect(saved.sfxVolume).toBe(1);
    expect(saved.top5.tournee).toEqual([5]);
    expect(saved.daily).toEqual({ date: "", score: 0 });
  });

  it("ne plante pas si le stockage leve une exception", () => {
    const broken = {
      getItem: () => {
        throw new Error("stockage bloque");
      },
      setItem: () => {
        throw new Error("stockage bloque");
      },
    };
    expect(readSave(broken).version).toBe(3);
    const saved = writeSave({ ...parseSave(null), best: 10 }, broken);
    expect(saved.best).toBe(10);
  });
});
