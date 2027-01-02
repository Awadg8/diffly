import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import { deckAccent, stackPlace, VERSIONS } from "./formations";

/** Seconds for the front page to go to the back. */
const DEAL = 1.35;
/** How far down it goes, how small it gets and how far it leans on the way. */
const DROP = 4.7;
const SHRINK = 0.38;
const LEAN = 0.55;

const { smoothstep } = MathUtils;

/** The pages of the opening scene as a stack of cards: the front one goes down, under the others and up behind them. */
export function createDeck() {
  /** Where each page is in the stack, 0 in front. */
  let places = Array.from({ length: VERSIONS }, (_, v) => v);
  let waiting = 0;
  let t = 0;
  const middle = new Vector3();
  const lean = new Quaternion();
  const euler = new Euler();

  /** How far below the stack the moving page is. It only goes back while it is all the way down. */
  const below = () => smoothstep(t, 0, 0.4) * (1 - smoothstep(t, 0.58, 1));
  const placeOf = (page: number) => {
    const place = places[page]!;
    return place === 0 ? (VERSIONS - 1) * smoothstep(t, 0.34, 0.64) : place - smoothstep(t, 0.22, 0.9);
  };
  const next = () => {
    places = places.map((place) => (place + VERSIONS - 1) % VERSIONS);
    waiting--;
    t = 0;
  };

  return {
    get moving() {
      return waiting > 0;
    },
    /** How much room the move needs, from 0 to 1. */
    get room() {
      return waiting > 0 ? below() : 0;
    },
    /** Sends the front page to the back. For a page further back, all those before it, one after the other. */
    deal(page: number, still: boolean) {
      if (waiting > 0) {
        waiting = Math.min(waiting + 1, VERSIONS);
        return;
      }
      waiting = Math.max(places[page]!, 1);
      if (still) while (waiting > 0) next();
    },
    update(delta: number) {
      if (waiting === 0) return;
      // Several in a row go faster.
      t += (delta / DEAL) * (1 + (waiting - 1) * 0.6);
      if (t >= 1) next();
    },
    placeOf,
    accentOf: (page: number) => deckAccent(placeOf(page)),
    /** Moves a block from its own page's usual place to where that page is now. */
    carry(page: number, step: Vector3, position: Vector3, rotation: Quaternion, size: Vector3) {
      position.sub(stackPlace(page, step, middle));
      const down = waiting > 0 && places[page] === 0 ? below() : 0;
      if (down > 0) {
        const scale = 1 - SHRINK * down;
        lean.setFromEuler(euler.set(LEAN * down, 0, -0.06 * down));
        position.multiplyScalar(scale).applyQuaternion(lean);
        rotation.premultiply(lean);
        size.multiplyScalar(scale);
        position.y -= DROP * down;
        // Clear of the next page, which is already coming forward.
        position.z += 1.1 * down * (1 - smoothstep(t, 0.3, 0.6));
      }
      position.add(stackPlace(placeOf(page), step, middle));
    },
  };
}
