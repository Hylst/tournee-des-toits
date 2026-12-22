// ============================================================================
//  Controls : mappage pur de la manette (Gamepad API) et fusion du braquage
// ============================================================================

export interface GamepadSnapshot {
  axes?: readonly number[];
  buttons?: readonly { pressed?: boolean; value?: number }[];
}

export interface GamepadInput {
  steer: number;
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  jump: boolean;
  gift: boolean;
  snow: boolean;
  pause: boolean;
}

export const GAMEPAD_DEADZONE = 0.18;
export const GAMEPAD_TRIGGER_THRESHOLD = 0.2;

export function mergeSteer(...values: number[]): number {
  let sum = 0;
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v)) sum += v;
  }
  return Math.max(-1, Math.min(1, sum));
}

/** Mappe une manette au layout standard vers les entrees du traineau. */
export function mapGamepad(pad: GamepadSnapshot | null | undefined): GamepadInput {
  const out: GamepadInput = {
    steer: 0,
    throttle: false,
    brake: false,
    drift: false,
    jump: false,
    gift: false,
    snow: false,
    pause: false,
  };
  if (!pad) return out;
  const axes = pad.axes ?? [];
  const buttons = pad.buttons ?? [];
  const pressed = (i: number): boolean => {
    const b = buttons[i];
    if (!b) return false;
    return b.pressed === true || (typeof b.value === "number" && b.value > GAMEPAD_TRIGGER_THRESHOLD);
  };
  const value = (i: number): number => {
    const b = buttons[i];
    if (!b) return 0;
    if (typeof b.value === "number" && Number.isFinite(b.value)) return b.value;
    return b.pressed === true ? 1 : 0;
  };

  const raw = axes[0];
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const a = Math.max(-1, Math.min(1, raw));
    if (Math.abs(a) > GAMEPAD_DEADZONE) {
      const sign = a < 0 ? -1 : 1;
      out.steer = (sign * (Math.abs(a) - GAMEPAD_DEADZONE)) / (1 - GAMEPAD_DEADZONE);
    }
  }
  if (Math.abs(out.steer) < 0.05) {
    const left = pressed(14);
    const right = pressed(15);
    if (left && !right) out.steer = -1;
    else if (right && !left) out.steer = 1;
  }

  out.throttle = value(7) > GAMEPAD_TRIGGER_THRESHOLD;
  out.brake = value(6) > GAMEPAD_TRIGGER_THRESHOLD;
  out.drift = pressed(4) || pressed(5);
  out.jump = pressed(0);
  out.snow = pressed(1);
  out.gift = pressed(2);
  out.pause = pressed(9);
  return out;
}
