export type SleighSkin = "classic" | "nordic" | "gingerbread" | "gold";

export interface SkinDef {
  id: SleighSkin;
  name: string;
  hull: number;
  trim: number;
  lantern: number;
  trail: number;
  unlockTrophies: number;
}

export const SKINS: readonly SkinDef[] = [
  { id: "classic", name: "Rouge classique", hull: 0xe0281c, trim: 0xffcf40, lantern: 0xffd27a, trail: 0xcfe6ff, unlockTrophies: 0 },
  { id: "nordic", name: "Nuit polaire", hull: 0x1b4fd8, trim: 0xbfe6ff, lantern: 0x9fe8ff, trail: 0x7fd4ff, unlockTrophies: 3 },
  { id: "gingerbread", name: "Pain d'épices", hull: 0x9a5a24, trim: 0xfff0d0, lantern: 0xffb347, trail: 0xffc27a, unlockTrophies: 6 },
  { id: "gold", name: "Or des toits", hull: 0xffcf40, trim: 0xfff6d0, lantern: 0xffe08a, trail: 0xffe08a, unlockTrophies: 10 },
];

export function skinById(id: unknown): SkinDef {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}

export function skinUnlocked(skin: SleighSkin | string, trophyCount: number): boolean {
  const def = skinById(skin);
  const count = typeof trophyCount === "number" && Number.isFinite(trophyCount) ? Math.max(0, Math.floor(trophyCount)) : 0;
  return count >= def.unlockTrophies;
}

export function availableSkins(trophyCount: number): SkinDef[] {
  return SKINS.filter((s) => skinUnlocked(s.id, trophyCount));
}
