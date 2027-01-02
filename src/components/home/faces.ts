import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, Vector4 } from "three";
import { STATUS_LABELS } from "@/lib/domain/constants";
import { LOGO_PATH } from "@/components/layout/brand";
import { BOARD_STATUSES } from "./board";
import { ASKS, CHAIN, DECK, OWN_ID, TASKS } from "./sample";

/**
 * What is printed on the blocks. Everything is drawn once into one texture.
 * The colour channels are not colours but inks, which the shader fills in for the current theme:
 * red is paper white, green is text, blue is the accent.
 */
const PAPER = "#f00";
const TEXT = "#0f0";
const ACCENT = "#00f";
/** No ink, to cut something out of what is already drawn. */
const NONE = "#000";

const PX = 236;
const SIZE = 2048;
/** The texture is this many times as wide as it is high. */
export const ASPECT = 2;
const WIDTH = SIZE * ASPECT;
const GAP = 8;

export const ASK_COUNT = ASKS.length;
export const TASK_COUNT = TASKS.length;

/** Sizes match FEATURE in formations.ts. */
const CHAIN_SIZES = [
  [1.9, 1.7, 0.3],
  [1.6, 1.4, 0.27],
  [1.9, 1.1, 0.23],
  [1.3, 1.3, 0.23],
  [1.9, 0.9, 0.17],
] as const;

class Pen {
  constructor(
    readonly c: CanvasRenderingContext2D,
    readonly w: number,
    readonly h: number,
    private readonly font: string,
  ) {}

  /** Coordinates run from the centre of the block, in world units, y down. */
  text(s: string, x: number, y: number, size: number, ink = TEXT, options: { weight?: number; alpha?: number; align?: CanvasTextAlign; spacing?: number } = {}) {
    const { c } = this;
    c.save();
    c.translate(x, y);
    // Drawn large and scaled down, because browsers round the letter widths of tiny type.
    c.scale(size / 100, size / 100);
    c.font = `${options.weight ?? 500} 100px ${this.font}`;
    c.letterSpacing = `${options.spacing ?? 0}px`;
    c.textAlign = options.align ?? "left";
    c.textBaseline = "middle";
    c.globalAlpha = options.alpha ?? 1;
    c.fillStyle = ink;
    c.fillText(s, 0, 0);
    c.restore();
  }
  /** Breaks a text into at most `lines` lines that fit the width, and ends it with an ellipsis if it is longer. */
  wrap(s: string, width: number, size: number, lines: number, weight = 600): string[] {
    const { c } = this;
    // Measured large, because browsers round the widths of tiny type.
    c.font = `${weight} 100px ${this.font}`;
    const fits = (t: string) => (c.measureText(t).width / 100) * size <= width;
    const out: string[] = [];
    let rest = s.trim().split(/\s+/);
    while (rest.length && out.length < lines) {
      let count = rest.length;
      while (count > 1 && !fits(rest.slice(0, count).join(" "))) count--;
      let line = rest.slice(0, count).join(" ");
      rest = rest.slice(count);
      const cut = !fits(line) || (rest.length > 0 && out.length === lines - 1);
      if (cut) {
        while (line.length > 1 && !fits(`${line}…`)) line = line.slice(0, -1);
        line = `${line.trimEnd()}…`;
      }
      out.push(line);
    }
    return out;
  }
  fill(ink: string, alpha: number, path: () => void) {
    const { c } = this;
    c.beginPath();
    path();
    c.globalAlpha = alpha;
    c.fillStyle = ink;
    c.fill();
    c.globalAlpha = 1;
  }
  stroke(ink: string, width: number, path: () => void, alpha = 1) {
    const { c } = this;
    c.beginPath();
    path();
    c.globalAlpha = alpha;
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.lineCap = c.lineJoin = "round";
    c.stroke();
    c.globalAlpha = 1;
  }
  disc(ink: string, x: number, y: number, r: number, alpha = 1) {
    this.fill(ink, alpha, () => this.c.arc(x, y, r, 0, Math.PI * 2));
  }
  box(ink: string, x: number, y: number, w: number, h: number, r: number, alpha = 1) {
    this.fill(ink, alpha, () => this.c.roundRect(x, y, w, h, r));
  }
  icon(name: string, x: number, y: number, size: number, ink: string) {
    const { c } = this;
    c.save();
    c.translate(x - size / 2, y - size / 2);
    c.scale(size / 24, size / 24);
    this.stroke(ink, 2.2, () => {
      if (name === "mail") {
        c.roundRect(2, 4, 20, 16, 2.5);
        c.moveTo(3, 7);
        c.lineTo(12, 13.5);
        c.lineTo(21, 7);
      } else if (name === "chat") {
        c.roundRect(2, 3, 20, 14, 3);
        c.moveTo(7, 17);
        c.lineTo(7, 22);
        c.lineTo(12.5, 17);
      } else if (name === "phone") {
        c.roundRect(6, 2, 12, 20, 2.5);
        c.moveTo(11, 18);
        c.lineTo(13, 18);
      } else if (name === "pen") {
        c.moveTo(4, 20);
        c.lineTo(5.5, 14.5);
        c.lineTo(16.5, 3.5);
        c.lineTo(20.5, 7.5);
        c.lineTo(9.5, 18.5);
        c.closePath();
      } else {
        c.arc(9, 8, 4, 0, Math.PI * 2);
        c.moveTo(2, 21);
        c.bezierCurveTo(2, 13, 16, 13, 16, 21);
        c.moveTo(16, 4.5);
        c.bezierCurveTo(20, 5.5, 20, 10.5, 16, 11.5);
        c.moveTo(19, 15);
        c.bezierCurveTo(21, 16, 22, 18, 22, 21);
      }
    });
    c.restore();
  }
}

interface Face {
  w: number;
  h: number;
  draw: (pen: Pen) => void;
}

const line = (w: number, h: number, s: string, size: number, options: { weight?: number; alpha?: number } = {}): Face => ({
  w,
  h,
  draw: (p) => p.text(s, -w / 2 + 0.09, 0.005, size, TEXT, options),
});

const tile = (name: string, note: string, draw: (p: Pen) => void): Face => ({
  w: 1.22,
  h: 1.3,
  draw: (p) => {
    draw(p);
    p.text(name, -0.46, 0.3, 0.125, TEXT, { weight: 600 });
    p.text(note, -0.46, 0.46, 0.09, TEXT, { alpha: 0.55 });
  },
});

type Sheet = (typeof DECK)[number];

/** Overlapping portraits, the one who does the work in front. */
const assigned = (people: readonly string[], developer: string) =>
  tile("Assigned to", developer, (p) => {
    for (let i = people.length - 1; i >= 0; i--) {
      const x = -0.27 + i * 0.3;
      p.disc(NONE, x, -0.2, 0.215);
      p.disc(i ? TEXT : ACCENT, x, -0.2, 0.185, i ? 0.16 : 1);
      p.text(people[i]!, x, -0.195, 0.125, i ? TEXT : PAPER, { weight: 600, align: "center" });
    }
  });

const workLogs = (hours: string, share: number, logs: readonly number[]) =>
  tile("Work logs", "Time spent", (p) => {
    p.stroke(TEXT, 0.045, () => p.c.arc(-0.24, -0.2, 0.2, 0, Math.PI * 2), 0.16);
    p.stroke(ACCENT, 0.045, () => p.c.arc(-0.24, -0.2, 0.2, -Math.PI / 2, Math.PI * (2 * share - 0.5)));
    p.text(hours, -0.24, -0.195, hours.length > 3 ? 0.1 : 0.125, TEXT, { weight: 600, align: "center" });
    const most = Math.max(...logs);
    logs.forEach((log, i) => {
      const h = 0.34 * (log / most);
      const last = i === logs.length - 1;
      p.box(last ? ACCENT : TEXT, 0.09 + i * 0.1, -h, 0.055, h, 0.02, last ? 1 : 0.28);
    });
  });

const activity = (lengths: readonly number[], latest: string) =>
  tile("Activity", latest, (p) => {
    p.stroke(TEXT, 0.012, () => {
      p.c.moveTo(-0.41, -0.4);
      p.c.lineTo(-0.41, 0.04);
    }, 0.35);
    lengths.forEach((length, i) => {
      const y = -0.4 + i * 0.22;
      if (i === 0) p.disc(ACCENT, -0.41, y, 0.075, 0.3);
      p.disc(NONE, -0.41, y, 0.055);
      p.disc(i === 0 ? ACCENT : TEXT, -0.41, y, 0.042, i === 0 ? 1 : 0.6);
      p.box(TEXT, -0.27, y - 0.045, length, 0.036, 0.018, 0.75);
      p.box(TEXT, -0.27, y + 0.02, 0.75 - length, 0.026, 0.013, 0.25);
    });
  });

/** The chain in small, the newest at the end. */
const chain = (changes: number): Face => ({
  w: 4,
  h: 0.5,
  draw: (p) => {
    p.text(changes > 1 ? "Repeated changes" : "Changed once", -1.82, 0, 0.135, TEXT, { weight: 600 });
    const at = (i: number) => 1.75 - (changes - 1 - i) * 0.3125;
    p.stroke(TEXT, 0.014, () => {
      p.c.moveTo(at(0), 0);
      p.c.lineTo(1.75, 0);
    }, 0.5);
    for (let i = 0; i < changes; i++) {
      const last = i === changes - 1;
      if (last) p.disc(ACCENT, at(i), 0, 0.12, 0.28);
      p.disc(NONE, at(i), 0, 0.07);
      p.disc(last ? ACCENT : TEXT, at(i), 0, last ? 0.07 : 0.042, last ? 1 : 0.75);
    }
  },
});

/** A faint picture in the corner of a feature that says what it is about. */
function art(p: Pen, kind: Sheet["art"], ink: string) {
  const { c, w, h } = p;
  c.save();
  c.beginPath();
  c.rect(-w / 2, -h / 2, w, h);
  c.clip();
  if (kind === "picture") {
    p.disc(ink, w * 0.3, -h * 0.24, h * 0.11, 0.2);
    [0.1, 0.13].forEach((alpha, k) =>
      p.fill(ink, alpha, () => {
        c.moveTo(w * (0.02 + k * 0.2), h / 2);
        c.lineTo(w * (0.28 + k * 0.1), h * (-0.04 + k * 0.12));
        c.lineTo(w * (0.62 + k * 0.1), h / 2);
      }),
    );
  } else if (kind === "prices") {
    [0.3, 0.52, 0.4, 0.78].forEach((part, i) => p.box(ink, w * (-0.04 + i * 0.135), h * (0.5 - part), w * 0.1, h, 0.03, 0.1 + i * 0.025));
  } else if (kind === "filter") {
    [0.5, 0.36, 0.22].forEach((part, i) => p.box(ink, w * (0.22 - part / 2), h * (-0.3 + i * 0.2), w * part, h * 0.1, h * 0.05, 0.13 + i * 0.03));
  } else if (kind === "export") {
    p.stroke(ink, 0.08, () => {
      c.moveTo(w * 0.25, -h * 0.3);
      c.lineTo(w * 0.25, h * 0.06);
      c.moveTo(w * 0.13, -h * 0.06);
      c.lineTo(w * 0.25, h * 0.06);
      c.lineTo(w * 0.37, -h * 0.06);
      c.moveTo(w * 0.08, h * 0.1);
      c.lineTo(w * 0.08, h * 0.22);
      c.lineTo(w * 0.42, h * 0.22);
      c.lineTo(w * 0.42, h * 0.1);
    }, 0.2);
  } else {
    // A pin: a drop with a hole in it.
    p.fill(ink, 0.2, () => {
      c.arc(w * 0.3, -h * 0.1, h * 0.22, Math.PI * 0.85, Math.PI * 0.15);
      c.lineTo(w * 0.3, h * 0.34);
      c.closePath();
      c.moveTo(w * 0.3 + h * 0.08, -h * 0.1);
      c.arc(w * 0.3, -h * 0.1, h * 0.08, 0, Math.PI * 2, true);
    });
  }
  c.restore();
}

const feature = (version: number, ink: string, kind: Sheet["art"], top: string, [first, second]: readonly [string, string], source: string, hours: string): Face => {
  const [w, h, size] = CHAIN_SIZES[version]!;
  const left = -w / 2 + 0.14;
  return {
    w,
    h,
    draw: (p) => {
      art(p, kind, ink);
      p.text(top, left, -h / 2 + 0.19, 0.12, ink, { alpha: 0.85 });
      p.text(first, left, -size * 0.45, size, ink, { weight: 700 });
      p.text(second, left, size * 0.6, size, ink, { weight: 700 });
      p.text(source, left, h / 2 - 0.17, 0.12, ink, { alpha: 0.85 });
      p.text(hours, w / 2 - 0.14, h / 2 - 0.17, 0.12, ink, { weight: 600, align: "right" });
    },
  };
};

const pill = (name: string): Face => ({
  w: 0.8,
  h: 0.28,
  draw: (p) => p.text(name, 0, 0.003, 0.115, ACCENT, { weight: 600, align: "center" }),
});

/** One page of the opening scene, by the same numbers as the blocks of every page. */
const sheet = (s: Sheet, version: number): [string, Face][] =>
  (
    [
      [0, feature(version, PAPER, s.art, s.top, s.lines, s.source, s.hours)],
      [3, line(1.9, 0.34, s.title, 0.19, { weight: 700 })],
      [4, line(1.4, 0.34, s.project, 0.14, { weight: 600 })],
      [5, line(1.6, 0.14, `Affected page: ${s.page}`, 0.088)],
      [6, pill(s.tag)],
      [7, assigned(s.people, s.developer)],
      [8, workLogs(s.hours, s.share, s.logs)],
      [9, activity(s.activity, s.latest)],
      [10, line(3, 0.16, s.note, 0.095)],
      [11, chain(s.changes)],
    ] as const
  ).map(([slot, face]) => [`deck:${version}:${slot}`, face]);

/** Sizes match the blocks in formations.ts. */
const FACES: Record<string, Face> = {
  // The page of one change request.
  "page:1": {
    w: 0.56,
    h: 0.22,
    draw: (p) => {
      p.text("diffly", -0.03, 0, 0.125, TEXT, { weight: 700, align: "center" });
      p.disc(ACCENT, 0.163, 0.038, 0.017);
    },
  },
  "page:2": {
    w: 1.4,
    h: 0.16,
    draw: (p) => ["Projects", "Requests", "Reports"].forEach((s, i) => p.text(s, -0.44 + i * 0.45, 0.003, 0.088, TEXT, { align: "center" })),
  },
  "page:3": line(1.9, 0.34, "Homepage banner", 0.19, { weight: 700 }),
  "page:4": line(1.4, 0.34, "Corporate website", 0.14, { weight: 600 }),
  "page:5": line(1.6, 0.14, "Affected page: Home", 0.088),
  "page:6": pill("Follow-up"),
  "page:7": assigned(DECK[0].people, DECK[0].developer),
  // Every version took its own time.
  ...Object.fromEntries(CHAIN.map(({ hours }, i) => [`page:8:${i}`, workLogs(hours, Math.min(parseFloat(hours) / 8, 1), [[1, 2], [1, 1.5, 0.5], [0.5, 1.5], [1.5], [5, 2]][i]!)])),
  "page:9": activity(DECK[0].activity, "Newest first"),
  "page:10": line(3, 0.16, "Every edit is recorded, with who made it and when.", 0.095),
  "page:11": chain(CHAIN.length),
  ...Object.fromEntries(DECK.flatMap(sheet)),
  // The feature, as each request in the chain changed it. Newest first.
  ...Object.fromEntries(
    CHAIN.map(({ nth, lines, source, hours }, i) => [`feature:${i}`, feature(i, i < 2 ? PAPER : TEXT, "picture", `${nth} change`, lines, source, hours)]),
  ),
  /** For the back of a page. */
  logo: {
    w: 2.6,
    h: 0.9,
    draw: (p) => {
      p.c.save();
      p.c.translate(-0.68, -0.2);
      p.c.scale(0.4 / 32, 0.4 / 32);
      p.c.fillStyle = ACCENT;
      p.c.fill(new Path2D(LOGO_PATH), "evenodd");
      p.c.restore();
      p.text("diffly", -0.22, -0.01, 0.38, TEXT, { weight: 600 });
      p.disc(ACCENT, 0.77, 0.1, 0.035);
    },
  },
  lead: {
    w: 1.1,
    h: 0.6,
    draw: (p) => {
      p.text("CR-0087", -0.46, -0.14, 0.11, PAPER, { alpha: 0.8 });
      p.text("Banner image", -0.46, 0.08, 0.145, PAPER, { weight: 600 });
    },
  },
  ...Object.fromEntries(
    ASKS.map(({ icon, source, lines: [first, second] }, i): [string, Face] => {
      const ink = i === 0 ? PAPER : TEXT;
      return [
        `ask:${i}`,
        {
          w: 1.15,
          h: 0.72,
          draw: (p) => {
            p.icon(icon, -0.42, -0.2, 0.15, i === 0 ? PAPER : ACCENT);
            p.text(source, -0.3, -0.195, 0.1, ink, { alpha: 0.75 });
            p.text(first, -0.49, 0.03, 0.125, ink, { weight: 600 });
            p.text(second, -0.49, 0.19, 0.125, ink, { weight: 600 });
          },
        },
      ];
    }),
  ),
  ...Object.fromEntries(
    TASKS.map(({ title }, i): [string, Face] => [
      `task:${i}`,
      {
        w: 1.1,
        h: 0.42,
        draw: (p) => {
          p.text(title, -0.47, -0.065, 0.113, TEXT, { weight: 600 });
          p.box(TEXT, -0.47, 0.07, 0.3 + ((i * 7) % 4) * 0.07, 0.035, 0.017, 0.3);
          p.disc(i % 4 === 1 ? ACCENT : TEXT, 0.43, 0.088, 0.045, i % 4 === 1 ? 1 : 0.35);
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    BOARD_STATUSES.map((status, i): [string, Face] => [`status:${i}`, line(1.1, 0.26, STATUS_LABELS[status], 0.13, { weight: 600 })]),
  ),
  ...Object.fromEntries(
    CHAIN.map(({ id }, i): [string, Face] => [
      `id:${i}`,
      { w: 1.9, h: 0.5, draw: (p) => p.text(id, 0, 0.01, 0.34, TEXT, { weight: 600, align: "center" }) },
    ]),
  ),
  ...Object.fromEntries(
    CHAIN.map(({ nth }, i): [string, Face] => [
      `nth:${i}`,
      { w: 0.42, h: 0.42, draw: (p) => p.text(nth, 0, 0, 0.17, i < 2 ? PAPER : TEXT, { weight: 600, align: "center" }) },
    ]),
  ),
};

/** The blocks that the reader's own request is printed on, once there is one. */
const ownFaces = (request: string): Record<string, Face> => ({
  "ask:0": {
    w: 1.15,
    h: 0.72,
    draw: (p) => {
      p.icon("people", -0.42, -0.2, 0.15, PAPER);
      p.text("You", -0.3, -0.195, 0.1, PAPER, { alpha: 0.75 });
      p.wrap(request, 0.98, 0.125, 2).forEach((text, i) => p.text(text, -0.49, 0.03 + i * 0.16, 0.125, PAPER, { weight: 600 }));
    },
  },
  lead: {
    w: 1.1,
    h: 0.6,
    draw: (p) => {
      p.text(OWN_ID, -0.46, -0.18, 0.1, PAPER, { alpha: 0.8 });
      p.wrap(request, 0.92, 0.12, 2).forEach((text, i) => p.text(text, -0.46, 0.01 + i * 0.15, 0.12, PAPER, { weight: 600 }));
    },
  },
});

/** Packs the faces into rows, tallest first. `rect` gives a face's place as offset and size. */
export function createFaces(fontFamily: string, anisotropy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = SIZE;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#000";
  c.fillRect(0, 0, WIDTH, SIZE);

  const print = (face: Face, x: number, y: number, w: number, h: number) => {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.fillStyle = "#000";
    c.fillRect(x, y, w, h);
    c.translate(x + w / 2, y + h / 2);
    c.scale(PX, PX);
    face.draw(new Pen(c, face.w, face.h, fontFamily));
    c.restore();
  };

  const rects = new Map<string, Vector4>();
  let x = GAP * 2;
  let y = GAP * 2;
  let row = 0;
  for (const [name, face] of Object.entries(FACES).sort(([, a], [, b]) => b.h - a.h)) {
    const w = Math.round(face.w * PX);
    const h = Math.round(face.h * PX);
    if (x + w + GAP > WIDTH) {
      x = GAP * 2;
      y += row + GAP;
      row = 0;
    }
    if (y + h > SIZE) throw new Error("The homepage block texture is full");
    print(face, x, y, w, h);
    rects.set(name, new Vector4(x / WIDTH, 1 - (y + h) / SIZE, w / WIDTH, h / SIZE));
    x += w + GAP;
    row = Math.max(row, h);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = anisotropy;
  /** The corner of the texture is left empty for blocks with nothing on them. */
  const blank = new Vector4(0, 1, 0, 0);
  const backs = new Map([...rects].map(([name, { x, y, z, w }]) => [`back:${name}`, new Vector4(x, y, -z, w)]));
  /** With "back:" before its name a face is printed on the back only, which a negative width tells the shader. */
  const rect = (name: string | undefined) => (name && (rects.get(name) ?? backs.get(name))) || blank;
  const setRequest = (request: string) => {
    for (const [name, face] of Object.entries(ownFaces(request))) {
      const { x, y, z, w } = rects.get(name)!;
      print(face, x * WIDTH, (1 - y - w) * SIZE, z * WIDTH, w * SIZE);
    }
    texture.needsUpdate = true;
  };
  return { texture, rect, setRequest };
}
