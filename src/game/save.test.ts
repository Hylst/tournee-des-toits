import { describe, expect, it } from "vitest";
import { SAVE_KEY, parseSave, readSave, writeSave } from "./save";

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

describe("sauvegarde de La Tournée des Toits", () => {
  it("retombe sur les valeurs par defaut sans sauvegarde", () => {
    expect(parseSave(null)).toEqual({ version: 1, best: 0, muted: false });
    expect(readSave(memoryStorage())).toEqual({ version: 1, best: 0, muted: false });
  });

  it("relit un record et le son coupe", () => {
    const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify({ version: 1, best: 12345.9, muted: true }) });
    expect(readSave(storage)).toEqual({ version: 1, best: 12345, muted: true });
  });

  it("tolere une sauvegarde abimee, vide ou d un autre type", () => {
    for (const raw of ["{broken", "null", "[]", "42", "\"texte\"", "{}"]) {
      expect(parseSave(raw)).toEqual({ version: 1, best: 0, muted: false });
    }
  });

  it("refuse les records negatifs, infinis ou non numeriques", () => {
    expect(parseSave(JSON.stringify({ best: -50 })).best).toBe(0);
    expect(parseSave(JSON.stringify({ best: "999" })).best).toBe(0);
    expect(parseSave(JSON.stringify({ best: 1e999 })).best).toBe(0);
    expect(parseSave(JSON.stringify({ best: 0 })).best).toBe(0);
  });

  it("ecrit une sauvegarde propre et garde les valeurs valides", () => {
    const storage = memoryStorage();
    const saved = writeSave({ version: 1, best: 4321.8, muted: true }, storage);
    expect(saved).toEqual({ version: 1, best: 4321, muted: true });
    expect(JSON.parse(storage.dump()[SAVE_KEY])).toEqual({ version: 1, best: 4321, muted: true });
  });

  it("nettoie un record invalide a l ecriture", () => {
    const storage = memoryStorage();
    expect(writeSave({ version: 1, best: Number.NaN, muted: false }, storage)).toEqual({ version: 1, best: 0, muted: false });
    expect(writeSave({ version: 1, best: -10, muted: true }, storage)).toEqual({ version: 1, best: 0, muted: true });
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
    expect(readSave(broken)).toEqual({ version: 1, best: 0, muted: false });
    expect(writeSave({ version: 1, best: 10, muted: false }, broken)).toEqual({ version: 1, best: 10, muted: false });
  });
});
