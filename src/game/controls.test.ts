import { describe, expect, it } from "vitest";
import { GAMEPAD_DEADZONE, mapGamepad, mergeSteer } from "./controls";

function pad(axes: number[], buttons: Record<number, number | boolean> = {}) {
  const list = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  for (const [idx, v] of Object.entries(buttons)) {
    const i = Number(idx);
    list[i] = typeof v === "boolean" ? { pressed: v, value: v ? 1 : 0 } : { pressed: v > 0, value: v };
  }
  return { axes, buttons: list };
}

describe("manette : mappage pur", () => {
  it("renvoie un etat neutre sans manette", () => {
    const neutral = { steer: 0, throttle: false, brake: false, drift: false, jump: false, gift: false, snow: false, pause: false };
    expect(mapGamepad(null)).toEqual(neutral);
    expect(mapGamepad(undefined)).toEqual(neutral);
    expect(mapGamepad({})).toEqual(neutral);
    expect(mapGamepad({ axes: [Number.NaN], buttons: [] })).toEqual(neutral);
  });

  it("applique la zone morte et normalise le stick", () => {
    expect(mapGamepad(pad([GAMEPAD_DEADZONE * 0.5, 0])).steer).toBe(0);
    expect(mapGamepad(pad([1, 0])).steer).toBe(1);
    expect(mapGamepad(pad([-1, 0])).steer).toBe(-1);
    expect(mapGamepad(pad([5, 0])).steer).toBe(1);
    const mid = mapGamepad(pad([0.6, 0])).steer;
    expect(mid).toBeCloseTo((0.6 - GAMEPAD_DEADZONE) / (1 - GAMEPAD_DEADZONE), 5);
    expect(mapGamepad(pad([-0.6, 0])).steer).toBeCloseTo(-mid, 5);
  });

  it("mappe les boutons standard et les gachettes analogiques", () => {
    expect(mapGamepad(pad([0], { 0: true })).jump).toBe(true);
    expect(mapGamepad(pad([0], { 1: true })).snow).toBe(true);
    expect(mapGamepad(pad([0], { 2: true })).gift).toBe(true);
    expect(mapGamepad(pad([0], { 4: true })).drift).toBe(true);
    expect(mapGamepad(pad([0], { 5: true })).drift).toBe(true);
    expect(mapGamepad(pad([0], { 9: true })).pause).toBe(true);
    expect(mapGamepad(pad([0], { 7: 0.19 })).throttle).toBe(false);
    expect(mapGamepad(pad([0], { 7: 0.21 })).throttle).toBe(true);
    expect(mapGamepad(pad([0], { 6: 0.19 })).brake).toBe(false);
    expect(mapGamepad(pad([0], { 6: 0.21 })).brake).toBe(true);
  });

  it("utilise la croix directionnelle quand le stick est au repos", () => {
    expect(mapGamepad(pad([0], { 14: true })).steer).toBe(-1);
    expect(mapGamepad(pad([0], { 15: true })).steer).toBe(1);
    expect(mapGamepad(pad([0.6], { 15: true })).steer).toBeGreaterThan(0);
    expect(mapGamepad(pad([0.6], { 15: true })).steer).toBeLessThan(1);
  });
});

describe("fusion du braquage", () => {
  it("additionne les entrees et borne entre -1 et 1", () => {
    expect(mergeSteer(0, 0.5, 0.2)).toBeCloseTo(0.7, 5);
    expect(mergeSteer(1, 0.5)).toBe(1);
    expect(mergeSteer(-1, -0.5)).toBe(-1);
    expect(mergeSteer(Number.NaN, 0.4)).toBeCloseTo(0.4, 5);
    expect(mergeSteer()).toBe(0);
  });
});
