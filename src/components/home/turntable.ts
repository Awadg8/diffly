import { MathUtils } from "three";

const FULL = Math.PI * 2;
/** How far it can be tipped from where the section puts it. It turns all the way round, but never upside down. */
const MAX_PITCH = 0.9;

export interface Turntable {
  /** Added to how the scene is turned already, in radians. */
  yaw: number;
  pitch: number;
  /** Lets it spin on after a drag, and brings it back to the front as `travelled` sections go by. */
  update: (delta: number, travelled: number) => void;
  dispose: () => void;
}

/** A press that moves less than this, in pixels, is a click. */
const SLACK = 5;

/** Turns with a drag across the element: a little over half of its width is half a turn. */
export function createTurntable(element: HTMLElement, onTurn: () => void, onClick: (event: PointerEvent) => void): Turntable {
  let held: number | null = null;
  let turning = false;
  let x = 0;
  let y = 0;
  let movedAt = 0;
  let spin = 0;

  const turntable: Turntable = {
    yaw: 0,
    pitch: 0,
    update(delta, travelled) {
      if (held !== null) return;
      turntable.yaw += spin * delta;
      spin *= Math.exp(-delta * 2.6);
      // The nearest way back to the front.
      turntable.yaw = MathUtils.euclideanModulo(turntable.yaw + Math.PI, FULL) - Math.PI;
      const back = Math.exp(-Math.abs(travelled) * 7);
      turntable.yaw *= back;
      turntable.pitch *= back;
      spin *= back;
    },
    dispose() {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
    },
  };

  function onDown(event: PointerEvent) {
    if (held !== null || event.button !== 0) return;
    held = event.pointerId;
    turning = false;
    x = event.clientX;
    y = event.clientY;
    spin = 0;
    movedAt = event.timeStamp;
    element.setPointerCapture(held);
  }
  function onMove(event: PointerEvent) {
    if (event.pointerId !== held) return;
    if (!turning) {
      if (Math.hypot(event.clientX - x, event.clientY - y) < SLACK) return;
      turning = true;
      element.dataset.dragging = "";
      // Starts from here, so passing the slack does not make it jump.
      x = event.clientX;
      y = event.clientY;
      movedAt = event.timeStamp;
      return;
    }
    const scale = (Math.PI * 1.75) / Math.max(element.clientWidth, 1);
    const turned = (event.clientX - x) * scale;
    turntable.yaw += turned;
    // A finger moving up or down scrolls the page instead.
    if (event.pointerType !== "touch")
      turntable.pitch = MathUtils.clamp(turntable.pitch + (event.clientY - y) * scale * 0.6, -MAX_PITCH, MAX_PITCH);
    const seconds = Math.max((event.timeStamp - movedAt) / 1000, 0.004);
    spin = MathUtils.clamp(MathUtils.lerp(spin, turned / seconds, 0.4), -7, 7);
    x = event.clientX;
    y = event.clientY;
    movedAt = event.timeStamp;
    onTurn();
  }
  function onUp(event: PointerEvent) {
    if (event.pointerId !== held) return;
    held = null;
    delete element.dataset.dragging;
    // Held still before letting go: it stays where it was put.
    if (event.timeStamp - movedAt > 80) spin = 0;
    if (!turning && event.type === "pointerup") onClick(event);
  }

  element.addEventListener("pointerdown", onDown);
  element.addEventListener("pointermove", onMove);
  element.addEventListener("pointerup", onUp);
  element.addEventListener("pointercancel", onUp);
  return turntable;
}
