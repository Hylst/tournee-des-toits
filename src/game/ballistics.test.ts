import { describe, expect, it } from "vitest";
import { BallisticsAndChimneys, solveBallistic } from "./BallisticsAndChimneys";
import { v3, type ChimneyData, type MailboxData } from "./core";
import type { VerticalCityGenerator } from "./VerticalCityGenerator";
import type { VFXAndCameraRig } from "./VFXAndCameraRig";

function mailbox(partial: Partial<MailboxData> = {}): MailboxData {
  return { id: 1, x: 0, y: 0, z: -20, done: false, phase: 0, view: null, ...partial };
}

function chimney(partial: Partial<ChimneyData> = {}): ChimneyData {
  return {
    id: 1,
    type: "classic",
    x: 0,
    y: 0,
    z: -20,
    hw: 0.95,
    hd: 0.95,
    h: 3,
    burning: false,
    done: false,
    delivered: 0,
    capacity: 1,
    doubleTimer: 0,
    slotCount: 1,
    slots: [v3(0, 3.4, -20), v3(1, 3.4, -20)],
    smokeTimer: 0,
    phase: 0,
    extinguishedAt: -10,
    express: false,
    expressTimer: 0,
    obstacle: null,
    view: null,
    ...partial,
  };
}

function makeBallistics(world: { chimneys: ChimneyData[]; mailboxes: MailboxData[] }) {
  const w = {
    chimneys: world.chimneys,
    mailboxes: world.mailboxes,
    obstaclesNear() {},
    roofYAt() {
      return null;
    },
  } as unknown as VerticalCityGenerator;
  const vfx = { trail() {} } as unknown as VFXAndCameraRig;
  return new BallisticsAndChimneys(w, vfx);
}

describe("balistique inversee", () => {
  it("passe exactement par la cible au temps T", () => {
    const origin = v3(0, 2, 0);
    const target = v3(12, 5, -30);
    const T = 0.55;
    const g = 70;
    const v = v3();
    solveBallistic(origin, target, T, g, v);
    const x = origin.x + v.x * T;
    const y = origin.y + v.y * T - 0.5 * g * T * T;
    const z = origin.z + v.z * T;
    expect(x).toBeCloseTo(target.x, 6);
    expect(y).toBeCloseTo(target.y, 6);
    expect(z).toBeCloseTo(target.z, 6);
  });

  it("retombe sur la cible avec la gravite des boules de neige", () => {
    const origin = v3(-4, 1.6, 8);
    const target = v3(3, 4.4, -12);
    const T = 0.32;
    const g = 26;
    const v = v3();
    solveBallistic(origin, target, T, g, v);
    const y = origin.y + v.y * T - 0.5 * g * T * T;
    expect(y).toBeCloseTo(target.y, 6);
    expect(v.x).toBeCloseTo((target.x - origin.x) / T, 6);
    expect(v.z).toBeCloseTo((target.z - origin.z) / T, 6);
  });
});

describe("boites aux lettres et livraisons forcees", () => {
  it("verrouille une boite aux lettres et la livre d un cadeau", () => {
    const mb = mailbox();
    const b = makeBallistics({ chimneys: [], mailboxes: [mb] });
    b.updateLock(0, 0, 0, 0, -30, 0);
    expect(b.lock.active).toBe(true);
    expect(b.lock.kind).toBe("mailbox");
    expect(b.lock.mailbox).toBe(mb);
    expect(b.lock.needsSnow).toBe(false);
    expect(b.fire("gift", 0, 0, 0, 0, null)).toBe(true);
    for (let i = 0; i < 40; i += 1) b.step(1 / 60);
    expect(mb.done).toBe(true);
    expect(b.events.some((e) => e.type === "mailbox" && e.mailbox === mb)).toBe(true);
  });

  it("refuse une boule de neige sur une boite et ignore une boite deja livree", () => {
    const mb = mailbox();
    const b = makeBallistics({ chimneys: [], mailboxes: [mb] });
    b.updateLock(0, 0, 0, 0, -30, 0);
    expect(b.fire("snow", 0, 0, 0, 0, null)).toBe(true);
    for (let i = 0; i < 30; i += 1) b.step(1 / 60);
    expect(mb.done).toBe(false);
    expect(b.events.some((e) => e.type === "mailbox")).toBe(false);
    mb.done = true;
    b.updateLock(0, 0, 0, 0, -30, 0);
    expect(b.lock.active).toBe(false);
  });

  it("forceDeliver ignore les conduits en feu et gere la cheminée geante", () => {
    const burning = chimney({ id: 1, burning: true });
    const classic = chimney({ id: 2, z: -24, slots: [v3(0, 3.4, -24)] });
    const giant = chimney({ id: 3, type: "giant", capacity: 2, delivered: 1, slotCount: 2, z: -28, slots: [v3(-1, 3.8, -28), v3(1, 3.8, -28)] });
    const b = makeBallistics({ chimneys: [burning, classic, giant], mailboxes: [] });
    expect(b.forceDeliver(burning)).toBe(false);
    expect(b.forceDeliver(classic)).toBe(true);
    expect(classic.done).toBe(true);
    expect(b.forceDeliver(giant)).toBe(true);
    expect(giant.done).toBe(true);
    const deliveries = b.events.filter((e) => e.type === "delivery");
    expect(deliveries).toHaveLength(2);
    expect(deliveries[1].double).toBe(true);
    expect(b.forceDeliver(classic)).toBe(false);
  });
});
