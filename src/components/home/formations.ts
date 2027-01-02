import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import { ASK_COUNT, TASK_COUNT } from "./faces";

/**
 * The homepage scene is one set of blocks that is rearranged for each part of the story.
 * A keyframe says where every block goes. Blocks keep their index throughout, so the
 * "feature" block, the part of the page that keeps changing, can be followed from start to end.
 */
export interface Pose {
  position: Vector3;
  rotation: Quaternion;
  size: Vector3;
  /** 0 is neutral, 1 is the full accent colour. */
  accent: number;
  /** What is printed on the front and back, or after "back:" on the back only. See faces.ts. */
  face?: string;
}

export interface Keyframe {
  poses: Pose[];
  /** How the whole group is turned and raised, and how much room it needs in world units. */
  tilt: [x: number, y: number];
  lift: number;
  width: number;
  height: number;
  /** For pages that can be dealt like cards: the way from one to the next. */
  step?: Vector3;
}

export const VERSIONS = 5;
type Box = [x: number, y: number, w: number, h: number, d: number];

/** One web page, 4.4 × 5.6, drawn as blocks. The feature comes first and differs per version. */
const FEATURE: Box[] = [
  [1.05, 1.15, 1.9, 1.7, 0.34],
  [1.2, 1.3, 1.6, 1.4, 0.3],
  [1.05, 0.95, 1.9, 1.1, 0.3],
  [1.35, 1.25, 1.3, 1.3, 0.3],
  [1.05, 1.45, 1.9, 0.9, 0.3],
];
/** Too thin to see: only what is printed on it shows. */
const PRINT = 0.006;
const PAGE: Box[] = [
  [-1.72, 2.45, 0.56, 0.22, PRINT],
  [1.3, 2.45, 1.4, 0.16, PRINT],
  [-1.05, 1.72, 1.9, 0.34, PRINT],
  [-1.3, 1.26, 1.4, 0.34, PRINT],
  [-1.2, 0.84, 1.6, 0.14, PRINT],
  [-1.6, 0.46, 0.8, 0.28, 0.07],
  [-1.39, -0.7, 1.22, 1.3, 0.18],
  [0, -0.7, 1.22, 1.3, 0.18],
  [1.39, -0.7, 1.22, 1.3, 0.18],
  [-0.5, -1.72, 3, 0.16, PRINT],
  [0, -2.35, 4, 0.5, 0.1],
];
export const SLOTS = PAGE.length + 1;
const PAGE_DEPTH = 0.08;

/** The blocks that others lie on come first. */
export const SHEETS = VERSIONS;
export const BLOCKS = VERSIONS * SLOTS;
const LINKS = VERSIONS - 1;
export const COUNT = VERSIONS + BLOCKS + LINKS + VERSIONS;
/** The newest version's feature: the block that stays in colour everywhere. */
export const LEAD = VERSIONS;

const pose = (x: number, y: number, z: number, w: number, h: number, d: number, accent = 0, face?: string, rotation?: Euler): Pose => ({
  position: new Vector3(x, y, z),
  rotation: rotation ? new Quaternion().setFromEuler(rotation) : new Quaternion(),
  size: new Vector3(w, h, d),
  accent,
  face,
});
const hidden = (x = 0, y = 0, z = 0) => pose(x, y, z, 0, 0, 0);

/** Repeatable, so the scene looks the same on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

interface Parts {
  panel: (version: number) => Pose;
  block: (version: number, slot: number) => Pose;
  link?: (index: number) => Pose;
  label?: (version: number) => Pose;
}

/** Builds the full list in index order: panels, blocks by version, links, labels. */
function build({ panel, block, link = () => hidden(), label = () => hidden() }: Parts): Pose[] {
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  return [
    ...range(VERSIONS).map(panel),
    ...range(VERSIONS).flatMap((v) => range(SLOTS).map((s) => block(v, s))),
    ...range(LINKS).map(link),
    ...range(VERSIONS).map(label),
  ];
}

const featureAccent = (version: number) => 1 - version * 0.17;
/** Cards of the deck stay stronger, since white is printed on all of them. */
export const deckAccent = (place: number) => 1 - place * 0.1;
/** Which page a block belongs to, or -1 for links and labels. */
export const pageOf = (i: number) => (i < SHEETS ? i : i < SHEETS + BLOCKS ? Math.floor((i - SHEETS) / SLOTS) : -1);
/** A page this far back in the stack, seen from its middle. */
export const stackPlace = (place: number, step: Vector3, out: Vector3) => {
  const o = place - (VERSIONS - 1) / 2;
  return out.set(o * step.x, o * step.y, -o * step.z);
};

/** Versions of one page, newest in front. */
function pages(stepX: number, stepY: number, stepZ: number, linked: boolean, deck = false): Pose[] {
  const origin = (v: number) => {
    const o = v - (VERSIONS - 1) / 2;
    return new Vector3(o * stepX, o * stepY, -o * stepZ);
  };
  /** Links run from top edge to top edge, clear of what is printed on the features. */
  const anchor = (v: number) => {
    const [x, y, , h, d] = FEATURE[v]!;
    return origin(v).add(new Vector3(x, y + h / 2, PAGE_DEPTH / 2 + d / 2));
  };
  return build({
    panel: (v) => {
      const o = origin(v);
      return pose(o.x, o.y, o.z, 4.4, 5.6, PAGE_DEPTH, 0, "back:logo");
    },
    block: (v, s) => {
      const [x, y, w, h, d] = s === 0 ? FEATURE[v]! : PAGE[s - 1]!;
      const o = origin(v);
      // The page's own head is the same everywhere.
      const face =
        deck && s !== 1 && s !== 2 ? `deck:${v}:${s}` : s === 0 ? `feature:${v}` : s === 8 ? `page:8:${v}` : `page:${s}`;
      return pose(o.x + x, o.y + y, o.z + PAGE_DEPTH / 2 + d / 2, w, h, d, s === 0 ? (deck ? deckAccent(v) : featureAccent(v)) : 0, face);
    },
    link: (i) => {
      const from = anchor(i);
      const to = anchor(i + 1);
      const along = to.clone().sub(from);
      const middle = from.clone().add(to).multiplyScalar(0.5);
      const rod = linked ? pose(middle.x, middle.y, middle.z, 0.07, 0.07, along.length(), 1) : hidden(from.x, from.y, from.z);
      rod.rotation.setFromUnitVectors(new Vector3(0, 0, 1), along.normalize());
      return rod;
    },
    label: (v) => {
      const o = origin(v);
      return linked ? pose(o.x - 1.25, o.y + 3.2, o.z, 1.9, 0.5, 0.12, 0, `id:${v}`) : hidden(o.x - 1.25, o.y + 2.8, o.z);
    },
  });
}

/** Lying down, face up. Turning a panel keeps it thin on the way, where resizing it would not. */
const FLAT = new Euler(-Math.PI / 2, 0, 0);
const TRAY = -2.9;
const CARD = { w: 1.15, h: 0.72, d: 0.07 };

/** Requests from everywhere, first loose in the air and then filed in the inbox tray. */
function arriving(filed: boolean): Pose[] {
  const random = seeded(77);
  const piles = Array.from({ length: 6 }, () => 0);
  return build({
    panel: (v) => pose(0, TRAY + v * 0.13, 0, 4.7 - v * 0.08, 2.5 - v * 0.08, 0.07, 0, undefined, FLAT),
    block: (v, s) => {
      const i = v * SLOTS + s;
      const lead = i === 0;
      const spin = [random(), random(), random(), random()] as const;
      // A third stays out of sight, which leaves room to read the others.
      if (i % 3 === 2) return hidden(0, TRAY + 0.6, 0);
      const face = lead ? "ask:0" : `ask:${1 + (i % (ASK_COUNT - 1))}`;
      if (filed) {
        const pile = lead ? 4 : (i - Math.floor(i / 3)) % 6;
        const layer = lead ? 9 : piles[pile]!++;
        const x = ((pile % 3) - 1) * 1.42;
        const z = pile < 3 ? -0.55 : 0.55;
        const turn = new Euler(-Math.PI / 2, 0, lead ? 0 : (spin[0] - 0.5) * 0.16);
        return pose(x, TRAY + 0.62 + layer * 0.085, z, CARD.w, CARD.h, CARD.d, lead ? 1 : 0, face, turn);
      }
      const angle = i * 2.39996;
      const rise = (i + 0.5) / BLOCKS;
      const radius = 1.1 + rise * 2 + spin[3] * 0.5;
      const turn = lead
        ? new Euler(-0.1, 0.25, -0.06)
        : new Euler((spin[0] - 0.5) * 0.9, (spin[1] - 0.5) * 1.1, (spin[2] - 0.5) * 0.6);
      const scale = lead ? 1.45 : 0.85 + spin[0] * 0.35;
      return pose(
        lead ? 0.3 : Math.cos(angle) * radius,
        lead ? -0.7 : -1.3 + rise * 4.5,
        lead ? 2.1 : Math.sin(angle) * radius * 0.7,
        CARD.w * scale,
        CARD.h * scale,
        0.09,
        lead ? 1 : 0,
        face,
        turn,
      );
    },
  });
}

const COLUMN = 1.36;
const ROWS = [6, 4, 5, 6, 7];
/** Where the lead card sits in a board column. It moves between these. */
export const boardColumn = (column: number, out: Vector3) => out.set((column - 2) * COLUMN, 1.72, 0.2);

/** A status board. Only the lead card moves. */
function board(column: number): Pose[] {
  const cells = ROWS.flatMap((rows, c) => Array.from({ length: rows }, (_, r) => [c, r] as const));
  return build({
    panel: (v) => pose((v - 2) * COLUMN, 0, 0, 1.26, 5.4, PAGE_DEPTH, 0, `back:status:${v}`),
    block: (v, s) => {
      const i = v * SLOTS + s;
      if (i === 0) {
        const at = boardColumn(column, new Vector3());
        return pose(at.x, at.y, at.z, 1.1, 0.6, 0.22, 1, "lead");
      }
      const cell = cells[i - 1];
      if (!cell) return hidden();
      const [c, r] = cell;
      return pose((c - 2) * COLUMN, 1.1 - r * 0.53, 0.1, 1.1, 0.42, 0.12, 0, `task:${(i * 3) % TASK_COUNT}`);
    },
    label: (v) => pose((v - 2) * COLUMN, 2.4, 0.06, 1.1, 0.26, 0.05, 0, `status:${v}`),
  });
}

/** Where the bars stand. */
export const FLOOR = -2.5;
/** Column heights by feature. The feature that keeps changing costs the most. */
const TOTALS = [4.9, 1.5, 0.9, 2.1, 1.2, 2.7, 1.7, 0.7, 1.4, 2.3, 1, 1.8];
const ORDER = [7, 0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11];
const SHARE = [0.16, 0.26, 0.18, 0.24, 0.16];

/** The same blocks stacked into a chart: one bar per feature, one segment per version. */
function bars(grown: boolean): Pose[] {
  return build({
    panel: (v) => pose((v - 2) * 1.44, FLOOR - 0.06, 0, 1.38, 1.7, 0.1, 0, undefined, FLAT),
    block: (v, s) => {
      const fromBottom = VERSIONS - 1 - v;
      const total = TOTALS[s]! * (grown ? 1 : 0.12);
      const below = SHARE.slice(0, fromBottom).reduce((a, b) => a + b, 0);
      const h = SHARE[fromBottom]! * total;
      const x = (ORDER[s]! - 5.5) * 0.58;
      const face = s === 0 && grown ? `nth:${v}` : undefined;
      return pose(x, FLOOR + below * total + h / 2, 0, 0.42, Math.max(h - 0.035, 0.01), 0.42, s === 0 ? featureAccent(v) : 0, face);
    },
  });
}

const key = (poses: Pose[], tiltX: number, tiltY: number, width: number, height: number, lift = 0): Keyframe => ({
  poses,
  tilt: [MathUtils.degToRad(tiltX), MathUtils.degToRad(tiltY)],
  width,
  height,
  lift,
});

/** Two keyframes per section: how it looks when it arrives, and after scrolling through it. */
export const KEYFRAMES: Keyframe[] = [
  { ...key(pages(0.42, 0.2, 0.95, false, true), 12, -30, 8, 8), step: new Vector3(0.42, 0.2, 0.95) },
  { ...key(pages(0.62, 0.34, 1.4, false, true), 20, -42, 10.5, 9), step: new Vector3(0.62, 0.34, 1.4) },
  key(arriving(false), 12, -14, 8, 8.6, -0.3),
  key(arriving(true), 44, 12, 6.4, 5.6, 1.9),
  key(board(0), 8, -26, 7.6, 6.8),
  key(board(4), 8, 20, 7.6, 6.8),
  key(pages(0.5, 0.1, 1, false), 10, -30, 9, 8.4),
  key(pages(0.95, 0.12, 2.1, true), 12, -48, 14, 8.8, -0.2),
  key(bars(false), 30, -44, 8, 6.8, 1),
  key(bars(true), 14, -20, 7.8, 6.8),
];
/** What each section shows when motion is turned off: whichever end says more. */
export const STILLS = [0, 2, 5, 7, 9];
export const LOOSE = 2;
export const BOARD = 4;
export const CHART = 8;
