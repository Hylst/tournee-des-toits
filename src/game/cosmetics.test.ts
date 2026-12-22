import { describe, expect, it } from "vitest";
import { SKINS, availableSkins, skinById, skinUnlocked } from "./cosmetics";

describe("livrees du traineau", () => {
  it("propose quatre palettes dont la classique debloquee d office", () => {
    expect(SKINS).toHaveLength(4);
    for (const skin of SKINS) {
      expect(typeof skin.trail).toBe('number');
      expect(typeof skin.lantern).toBe('number');
    }
    expect(skinById("classic").name).toBe("Rouge classique");
    expect(skinById("inconnue").id).toBe("classic");
    expect(skinById(null).id).toBe("classic");
    expect(skinUnlocked("classic", 0)).toBe(true);
  });

  it("debloque les livrees selon le nombre de trophees", () => {
    expect(skinUnlocked("nordic", 2)).toBe(false);
    expect(skinUnlocked("nordic", 3)).toBe(true);
    expect(skinUnlocked("gingerbread", 5)).toBe(false);
    expect(skinUnlocked("gingerbread", 6)).toBe(true);
    expect(skinUnlocked("gold", 9)).toBe(false);
    expect(skinUnlocked("gold", 10)).toBe(true);
    expect(skinUnlocked("gold", Number.NaN)).toBe(false);
    expect(availableSkins(0).map((s) => s.id)).toEqual(["classic"]);
    expect(availableSkins(10).map((s) => s.id)).toEqual(["classic", "nordic", "gingerbread", "gold"]);
  });
});
