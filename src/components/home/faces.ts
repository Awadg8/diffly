import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, Vector4 } from "three";
import { STATUS_LABELS } from "@/lib/domain/constants";
import { BOARD_STATUSES } from "./board";

/**
 * What is printed on the front of the blocks. Everything is drawn once into one texture.
 * The colour channels are not colours but inks, which the shader fills in for the current theme:
 * red is paper white, green is text, blue is the accent.
 */
const PAPER = "#f00";
const TEXT = "#0f0";
const ACCENT = "#00f";

const PX = 236;
const SIZE = 2048;
const GAP = 8;

/** Example requests for an imaginary coffee shop's website. */
const ASKS = [
  ["mail", "Email", "Change the", "hero image"],
  ["chat", "WhatsApp", "The logo looks", "blurry on phones"],
  ["phone", "Phone call", "Update our", "opening hours"],
  ["pen", "Figma", "New footer", "design is ready"],
  ["people", "Meeting", "Add a page", "for careers"],
  ["mail", "Email", "Checkout button", "does nothing"],
  ["chat", "Verbal", "Make the menu", "easier to find"],
  ["people", "Meeting", "Show prices", "with tax"],
] as const;
export const ASK_COUNT = ASKS.length;

const TASKS = [
  "Fix mobile menu",
  "New footer",
  "Opening hours",
  "Careers page",
  "Sharper logo",
  "Checkout button",
  "Prices with tax",
  "Faster homepage",
  "Contact form",
  "Page titles",
];
export const TASK_COUNT = TASKS.length;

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
  /** A cup seen from the side, standing on y. */
  cup(ink: string, x: number, y: number, s: number) {
    const { c } = this;
    this.fill(ink, 1, () => {
      c.moveTo(x - s * 0.5, y - s * 0.7);
      c.lineTo(x + s * 0.5, y - s * 0.7);
      c.bezierCurveTo(x + s * 0.5, y - s * 0.1, x + s * 0.3, y, x, y);
      c.bezierCurveTo(x - s * 0.3, y, x - s * 0.5, y - s * 0.1, x - s * 0.5, y - s * 0.7);
    });
    this.stroke(ink, s * 0.09, () => c.arc(x + s * 0.5, y - s * 0.44, s * 0.17, -Math.PI / 2, Math.PI / 2));
    for (const dx of [-0.2, 0.05, 0.3])
      this.stroke(ink, s * 0.055, () => {
        c.moveTo(x + dx * s, y - s * 0.85);
        c.bezierCurveTo(x + (dx - 0.15) * s, y - s, x + (dx + 0.12) * s, y - s * 1.1, x + (dx - 0.04) * s, y - s * 1.28);
      }, 0.8);
  }
  waves(ink: string, y: number, alpha: number) {
    const { c, w, h } = this;
    this.fill(ink, alpha, () => {
      c.moveTo(-w / 2, y);
      const step = w / 4;
      for (let i = 0; i < 4; i++) {
        const x = -w / 2 + i * step;
        c.bezierCurveTo(x + step * 0.35, y - 0.09, x + step * 0.65, y + 0.09, x + step, y);
      }
      c.lineTo(w / 2, h / 2);
      c.lineTo(-w / 2, h / 2);
    });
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

const product = (name: string, draw: (p: Pen) => void): Face => ({
  w: 1.22,
  h: 1.3,
  draw: (p) => {
    draw(p);
    p.text(name, -0.5, 0.42, 0.14, TEXT, { weight: 600 });
  },
});

/** Sizes match the blocks in formations.ts. */
const FACES: Record<string, Face> = {
  "page:1": line(0.56, 0.22, "harbour", 0.125, { weight: 700 }),
  "page:2": {
    w: 1.4,
    h: 0.16,
    draw: (p) => ["Shop", "Stories", "Visit"].forEach((s, i) => p.text(s, -0.6 + i * 0.44, 0.005, 0.1, TEXT, { alpha: 0.75 })),
  },
  "page:3": line(1.9, 0.34, "Good coffee,", 0.25, { weight: 700 }),
  "page:4": line(1.4, 0.34, "by the sea", 0.25, { weight: 700 }),
  "page:5": line(1.6, 0.14, "Roasted in small batches", 0.1, { alpha: 0.75 }),
  "page:6": {
    w: 0.8,
    h: 0.28,
    draw: (p) => p.text("Shop beans", 0, 0.005, 0.118, ACCENT, { weight: 600, align: "center" }),
  },
  "page:7": product("House blend", (p) => {
    p.box(TEXT, -0.24, -0.5, 0.48, 0.68, 0.05, 0.72);
    p.box(PAPER, -0.16, -0.24, 0.32, 0.24, 0.03, 0.95);
    p.disc(ACCENT, 0, -0.12, 0.07);
  }),
  "page:8": product("Stoneware", (p) => p.cup(ACCENT, -0.04, 0.16, 0.5)),
  "page:9": product("Visit us", (p) => {
    p.stroke(TEXT, 0.05, () => {
      p.c.moveTo(0, 0.18);
      p.c.bezierCurveTo(-0.5, -0.3, -0.25, -0.54, 0, -0.54);
      p.c.bezierCurveTo(0.25, -0.54, 0.5, -0.3, 0, 0.18);
    }, 0.72);
    p.disc(ACCENT, 0, -0.27, 0.09);
  }),
  "page:10": line(3, 0.16, "Open every day from seven, right on the harbour wall.", 0.105, { alpha: 0.75 }),
  "page:11": {
    w: 4,
    h: 0.5,
    draw: (p) => {
      p.text("harbour", -1.85, 0, 0.15, TEXT, { weight: 700 });
      ["Delivery", "Returns", "Contact"].forEach((s, i) => p.text(s, 0.35 + i * 0.58, 0, 0.11, TEXT, { alpha: 0.75 }));
    },
  },
  // The feature, redrawn by each request. Newest first.
  "feature:0": {
    w: 1.9,
    h: 1.7,
    draw: (p) => {
      p.disc(PAPER, 0.42, -0.3, 0.3, 0.35);
      p.waves(PAPER, 0.42, 0.22);
      p.waves(PAPER, 0.58, 0.25);
      p.cup(PAPER, -0.18, 0.46, 0.72);
      p.text("New season", -0.8, -0.66, 0.15, PAPER, { weight: 600 });
    },
  },
  "feature:1": { w: 1.6, h: 1.4, draw: (p) => p.cup(PAPER, -0.05, 0.42, 0.8) },
  "feature:2": {
    w: 1.9,
    h: 1.1,
    draw: (p) => {
      p.text("Summer", -0.78, -0.16, 0.34, TEXT, { weight: 700 });
      p.text("sale", -0.78, 0.18, 0.34, TEXT, { weight: 700 });
    },
  },
  "feature:3": {
    w: 1.3,
    h: 1.3,
    draw: (p) => {
      p.disc(TEXT, 0.1, -0.12, 0.26, 0.55);
      p.waves(TEXT, 0.24, 0.4);
    },
  },
  "feature:4": {
    w: 1.9,
    h: 0.9,
    draw: (p) => {
      p.disc(TEXT, 0.5, -0.18, 0.1, 0.5);
      p.fill(TEXT, 0.45, () => {
        p.c.moveTo(-0.7, 0.3);
        p.c.lineTo(-0.2, -0.24);
        p.c.lineTo(0.12, 0.1);
        p.c.lineTo(0.3, -0.06);
        p.c.lineTo(0.7, 0.3);
      });
    },
  },
  lead: {
    w: 1.1,
    h: 0.6,
    draw: (p) => {
      p.text("CR-0087", -0.46, -0.14, 0.11, PAPER, { alpha: 0.8 });
      p.text("Hero image", -0.46, 0.08, 0.165, PAPER, { weight: 600 });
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
  return { texture, rect: (name: string | undefined) => (name && rects.get(name)) || blank };
}
