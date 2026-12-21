import { describe, expect, it } from "vitest";
import { RANKS, rankFor } from "./UIManager";

describe("rangs de fin de tournee", () => {
  it("commence a Lutin Piéton et monte avec le score", () => {
    expect(rankFor(0).name).toBe("Lutin Piéton");
    expect(rankFor(-10).name).toBe("Lutin Piéton");
    expect(rankFor(2999).name).toBe("Lutin Piéton");
    expect(rankFor(3000).name).toBe("Apprenti Glisseur");
    expect(rankFor(16000).name).toBe("Pilote de Traîneau");
    expect(rankFor(120000).name).toBe("Légende Supersonique du Pôle Nord");
    expect(rankFor(999999).name).toBe("Légende Supersonique du Pôle Nord");
  });

  it("donne un index croissant coherent pour chaque palier", () => {
    let previous = -1;
    for (const rank of RANKS) {
      const found = rankFor(rank.min);
      expect(found.index).toBeGreaterThanOrEqual(previous);
      expect(found.name).toBe(rank.name);
      previous = found.index;
    }
  });
});
