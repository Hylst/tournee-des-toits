import { describe, expect, it } from "vitest";
import { resolveQuality } from "./quality";

describe("qualite graphique", () => {
  it("basse qualite : pixel ratio 1 et particules reduites", () => {
    const q = resolveQuality("low", 2, 390, true);
    expect(q).toMatchObject({ level: "low", pixelRatio: 1, snowScale: 0.4, vfxScale: 0.5 });
  });

  it("moyenne et haute qualite plafonnent le pixel ratio", () => {
    expect(resolveQuality("medium", 2, 390, true)).toMatchObject({ level: "medium", pixelRatio: 1.35, snowScale: 0.75, vfxScale: 0.8 });
    expect(resolveQuality("high", 2, 1440, false)).toMatchObject({ level: "high", pixelRatio: 1.75, snowScale: 1, vfxScale: 1 });
    expect(resolveQuality("high", 1, 1440, false).pixelRatio).toBe(1);
    expect(resolveQuality("medium", 1, 390, true).pixelRatio).toBe(1);
  });

  it("auto choisit moyen sur mobile ou petit ecran et haut sur bureau", () => {
    expect(resolveQuality("auto", 2, 390, true).level).toBe("medium");
    expect(resolveQuality("auto", 1, 844, true).level).toBe("medium");
    expect(resolveQuality("auto", 1, 1440, false).level).toBe("high");
    expect(resolveQuality("auto", 1, 320, false).level).toBe("medium");
  });

  it("tolere des valeurs invalides", () => {
    expect(resolveQuality("auto", Number.NaN, 1440, false).pixelRatio).toBe(1);
    const q = resolveQuality("inconnue" as never, 2, 1440, false);
    expect(q.level).toBe("medium");
    expect(q.pixelRatio).toBe(1.35);
  });
});
