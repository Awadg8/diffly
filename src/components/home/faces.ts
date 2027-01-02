import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, Vector4 } from "three";
import { STATUS_LABELS } from "@/lib/domain/constants";
import { LOGO_PATH } from "@/components/layout/brand";
import { BOARD_STATUSES } from "./board";

/**
 * What is printed on the blocks. Everything is drawn once into one texture.
 * The colour channels are not colours but inks, which the shader fills in for the current theme:
 * red is paper white, green is text, blue is the accent.
 */
const PAPER = "#f00";
const TEXT = "#0f0";
const ACCENT = "#00f";

const PX = 236;
const SIZE = 2048;
const GAP = 8;

/** Example requests, the same ones that scripts/seed-local.ts adds to a local copy of Diffly. */
const ASKS = [
  ["mail", "Email", "Change the", "banner image"],
  ["chat", "WhatsApp", "Restore the", "previous layout"],
  ["phone", "Phone call", "Order export", "is failing"],
  ["pen", "Figma", "Simplify the", "application form"],
  ["people", "Meeting", "Show partner", "prices by region"],
  ["mail", "Email", "Update our", "office address"],
  ["chat", "Verbal", "New banner", "text and button"],
  ["people", "Meeting", "Filter the", "news by year"],
] as const;
export const ASK_COUNT = ASKS.length;

const TASKS = [
  "Application form",
  "Office address",
  "Cookie consent",
  "Newsroom filter",
  "Broken links",
  "Order export",
  "Sign-in session",
  "Press contact",
  "Currency switch",
  "Partner prices",
];
export const TASK_COUNT = TASKS.length;

/** One banner, changed five times: what each request in the chain asked for, and the hours it took. */
const CHAIN = [
  ["Change", "image", "Email", "3 h"],
  ["Restore", "layout", "WhatsApp", "3 h"],
  ["New text", "and button", "Verbal", "2 h"],
  ["Change", "image", "Email", "1.5 h"],
  ["Banner", "redesign", "Figma", "7 h"],
] as const;
/** Sizes match FEATURE in formations.ts. */
const CHAIN_SIZES = [
  [1.9, 1.7, 0.3],
  [1.6, 1.4, 0.27],
  [1.9, 1.1, 0.23],
  [1.3, 1.3, 0.23],
  [1.9, 0.9, 0.2],
] as const;

/** Newest first, like the versions in the scene. */
const CHAIN_IDS = ["CR-0087", "CR-0063", "CR-0041", "CR-0026", "CR-0012"];
const ORDINALS = ["5th", "4th", "3rd", "2nd", "1st"];

class Pen {
  constructor(
    readonly c: CanvasRenderingContext2D,
    readonly w: number,
    readonly h: number,
    private readonly font: string,
  ) {}

  /** Coordinates run from the centre of the block, in world units, y down. */
  text(s: string, x: number, y: number, size: number, ink = TEXT, options: { weight?: number; alpha?: number; align?: CanvasTextAlign } = {}) {
    const { c } = this;
    c.font = `${options.weight ?? 500} ${size}px ${this.font}`;
    c.textAlign = options.align ?? "left";
    c.textBaseline = "middle";
    c.globalAlpha = options.alpha ?? 1;
    c.fillStyle = ink;
    c.fillText(s, x, y);
    c.globalAlpha = 1;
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

const tile = (name: string, draw: (p: Pen) => void): Face => ({
  w: 1.22,
  h: 1.3,
  draw: (p) => {
    draw(p);
    p.text(name, -0.46, 0.4, 0.14, TEXT, { weight: 600 });
  },
});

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
  "page:6": {
    w: 0.8,
    h: 0.28,
    draw: (p) => p.text("Follow-up", 0, 0.003, 0.12, ACCENT, { weight: 600, align: "center" }),
  },
  "page:7": tile("Assigned to", (p) => {
    [-0.2, 0.2].forEach((x) => {
      p.disc(TEXT, x, -0.3, 0.1, 0.6);
      p.fill(TEXT, 0.6, () => p.c.arc(x, 0.06, 0.18, Math.PI, 0));
    });
    p.disc(ACCENT, 0, -0.24, 0.12);
    p.fill(ACCENT, 1, () => p.c.arc(0, 0.16, 0.22, Math.PI, 0));
  }),
  "page:8": tile("Work logs", (p) => {
    p.stroke(TEXT, 0.05, () => p.c.arc(0, -0.16, 0.31, 0, Math.PI * 2), 0.72);
    p.stroke(ACCENT, 0.05, () => {
      p.c.moveTo(0, -0.34);
      p.c.lineTo(0, -0.16);
      p.c.lineTo(0.13, -0.08);
    });
  }),
  "page:9": tile("Activity", (p) => {
    p.stroke(TEXT, 0.03, () => {
      p.c.moveTo(-0.3, -0.4);
      p.c.lineTo(-0.3, 0.08);
    }, 0.5);
    [-0.4, -0.16, 0.08].forEach((y, i) => {
      p.disc(i === 0 ? ACCENT : TEXT, -0.3, y, 0.065);
      p.box(TEXT, -0.14, y - 0.025, 0.5 - i * 0.1, 0.05, 0.025, 0.6);
    });
  }),
  "page:10": line(3, 0.16, "Every edit is recorded, with who made it and when.", 0.095),
  "page:11": {
    w: 4,
    h: 0.5,
    draw: (p) => {
      p.text("Repeated changes", -1.85, 0, 0.14, TEXT, { weight: 600 });
      // The chain in small, the newest at the end.
      p.stroke(TEXT, 0.02, () => {
        p.c.moveTo(0.5, 0);
        p.c.lineTo(1.75, 0);
      }, 0.5);
      [0, 1, 2, 3, 4].forEach((i) => p.disc(i === 4 ? ACCENT : TEXT, 0.5 + i * 0.3125, 0, i === 4 ? 0.085 : 0.06));
    },
  },
  // The feature, as each request in the chain changed it. Newest first.
  ...Object.fromEntries(
    CHAIN.map(([first, second, source, hours], i): [string, Face] => {
      const [w, h, size] = CHAIN_SIZES[i]!;
      const ink = i < 2 ? PAPER : TEXT;
      const left = -w / 2 + 0.14;
      return [
        `feature:${i}`,
        {
          w,
          h,
          draw: (p) => {
            p.text(`${ORDINALS[i]} change`, left, -h / 2 + 0.19, 0.12, ink, { alpha: 0.85 });
            p.text(first, left, -size * 0.45, size, ink, { weight: 700 });
            p.text(second, left, size * 0.6, size, ink, { weight: 700 });
            p.text(source, left, h / 2 - 0.17, 0.12, ink, { alpha: 0.85 });
            p.text(hours, w / 2 - 0.14, h / 2 - 0.17, 0.12, ink, { weight: 600, align: "right" });
          },
        },
      ];
    }),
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
    ASKS.map(([icon, source, first, second], i): [string, Face] => {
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
    TASKS.map((task, i): [string, Face] => [
      `task:${i}`,
      {
        w: 1.1,
        h: 0.42,
        draw: (p) => {
          p.text(task, -0.47, -0.065, 0.113, TEXT, { weight: 600 });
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
    CHAIN_IDS.map((id, i): [string, Face] => [
      `id:${i}`,
      { w: 1.9, h: 0.5, draw: (p) => p.text(id, 0, 0.01, 0.34, TEXT, { weight: 600, align: "center" }) },
    ]),
  ),
  ...Object.fromEntries(
    ORDINALS.map((nth, i): [string, Face] => [
      `nth:${i}`,
      { w: 0.42, h: 0.42, draw: (p) => p.text(nth, 0, 0, 0.17, i < 2 ? PAPER : TEXT, { weight: 600, align: "center" }) },
    ]),
  ),
};

/** Packs the faces into rows, tallest first. `rect` gives a face's place as offset and size. */
export function createFaces(fontFamily: string, anisotropy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#000";
  c.fillRect(0, 0, SIZE, SIZE);

  const rects = new Map<string, Vector4>();
  let x = GAP * 2;
  let y = GAP * 2;
  let row = 0;
  for (const [name, face] of Object.entries(FACES).sort(([, a], [, b]) => b.h - a.h)) {
    const w = Math.round(face.w * PX);
    const h = Math.round(face.h * PX);
    if (x + w + GAP > SIZE) {
      x = GAP * 2;
      y += row + GAP;
      row = 0;
    }
    if (y + h > SIZE) throw new Error("The homepage block texture is full");
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x + w / 2, y + h / 2);
    c.scale(PX, PX);
    face.draw(new Pen(c, face.w, face.h, fontFamily));
    c.restore();
    rects.set(name, new Vector4(x / SIZE, 1 - (y + h) / SIZE, w / SIZE, h / SIZE));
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
  return { texture, rect };
}
