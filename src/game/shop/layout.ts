// Cali Mike's floor plan in world units (same coordinates as docs/mockups/floor.html).
// The UI draws it and the sim uses it for collision and "which station am I at".

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export type StationId =
  | "deli"
  | "breadBoard"
  | "slicer"
  | "toppings"
  | "wrap"
  | "register"
  | "pickup"
  | "hot"
  | "backStock"
  | "breadRack"
  | "bag"
  | "trash"
  | "chips"
  | "rtd";

export interface Station {
  id: StationId;
  label: string;
  rect: Rect;
  /** Where you stand to use it. */
  spot: Point;
  color: string;
}

export const WORLD = { w: 1600, h: 912, top: 76 };
export const PLAYER_RADIUS = 22;
export const USE_RANGE = 80;

export const STATIONS: Station[] = [
  { id: "deli", label: "Deli case · order here", rect: { x: 136, y: 440, w: 250, h: 74 }, spot: { x: 261, y: 556 }, color: "#dce9f2" },
  { id: "breadBoard", label: "Bread board", rect: { x: 396, y: 444, w: 110, h: 66 }, spot: { x: 451, y: 556 }, color: "#e8c99a" },
  { id: "slicer", label: "Slicer", rect: { x: 516, y: 442, w: 100, h: 70 }, spot: { x: 566, y: 556 }, color: "#c7ccd4" },
  { id: "toppings", label: "Toppings · Cali Way", rect: { x: 626, y: 444, w: 300, h: 66 }, spot: { x: 776, y: 556 }, color: "#cfe9c3" },
  { id: "wrap", label: "Wrap", rect: { x: 936, y: 444, w: 130, h: 66 }, spot: { x: 1001, y: 556 }, color: "#fbf6e6" },
  { id: "register", label: "Register", rect: { x: 1076, y: 444, w: 144, h: 66 }, spot: { x: 1148, y: 556 }, color: "#f2d64b" },
  { id: "pickup", label: "Pick-up", rect: { x: 1230, y: 434, w: 70, h: 316 }, spot: { x: 1196, y: 640 }, color: "#e9e2d6" },
  { id: "hot", label: "Hot station", rect: { x: 20, y: 815, w: 280, h: 85 }, spot: { x: 160, y: 772 }, color: "#d9725a" },
  { id: "backStock", label: "Back stock", rect: { x: 320, y: 820, w: 250, h: 80 }, spot: { x: 445, y: 772 }, color: "#e6dccb" },
  { id: "breadRack", label: "Bread rack", rect: { x: 590, y: 820, w: 230, h: 80 }, spot: { x: 705, y: 772 }, color: "#d9a35f" },
  { id: "bag", label: "Bag counter", rect: { x: 840, y: 820, w: 220, h: 80 }, spot: { x: 950, y: 772 }, color: "#f3ead8" },
  { id: "trash", label: "Trash", rect: { x: 1076, y: 828, w: 62, h: 72 }, spot: { x: 1107, y: 772 }, color: "#a3acb6" },
  // Guest side: you walk out through the flap to refill these.
  { id: "chips", label: "Chip rack", rect: { x: 660, y: 400, w: 232, h: 20 }, spot: { x: 776, y: 362 }, color: "#f0b44c" },
  { id: "rtd", label: "Drinks cooler", rect: { x: 10, y: 74, w: 140, h: 150 }, spot: { x: 80, y: 262 }, color: "#bfe3f3" },
];

export const station = (id: StationId) => STATIONS.find((s) => s.id === id)!;

/** Things nobody walks through. */
export const SOLIDS: Rect[] = [
  { x: 130, y: 420, w: 1100, h: 100 }, // the line (counter + sneeze guard)
  { x: 1230, y: 420, w: 82, h: 492 }, // pick-up leg + fountain
  { x: 0, y: 800, w: 1230, h: 112 }, // back wall stations
  { x: 0, y: 420, w: 10, h: 100 }, // wall left of the flap
  { x: 10, y: 74, w: 140, h: 150 }, // RTD cooler
  { x: 290, y: 76, w: 80, h: 150 }, // tables, top wall
  { x: 570, y: 76, w: 80, h: 86 },
  { x: 850, y: 76, w: 80, h: 150 },
  { x: 1130, y: 76, w: 80, h: 86 },
  { x: 1438, y: 520, w: 150, h: 80 }, // tables, right wall
  { x: 1502, y: 740, w: 86, h: 80 },
  { x: 660, y: 400, w: 232, h: 20 }, // chip rack
];

/** Decorative bits the renderer draws (no gameplay). */
export const DECOR = {
  flap: { x: 10, y: 434, w: 120, h: 86 },
  fountain: { x: 1230, y: 750, w: 80, h: 150 },
  rtd: { x: 10, y: 74, w: 140, h: 150 },
  chipRack: { x: 660, y: 400, w: 232, h: 20 },
  entrance: { x: 1580, y: 110, w: 20, h: 170 },
  tipJar: { x: 1190, y: 452, w: 22, h: 26 },
  employeeFloor: { x: 10, y: 520, w: 1220, h: 280 },
  tables: [
    { x: 290, y: 76, w: 80, h: 150 },
    { x: 570, y: 76, w: 80, h: 86 },
    { x: 850, y: 76, w: 80, h: 150 },
    { x: 1130, y: 76, w: 80, h: 86 },
    { x: 1438, y: 520, w: 150, h: 80 },
    { x: 1502, y: 740, w: 86, h: 80 },
  ],
};

export const ENTRANCE: Point = { x: 1560, y: 195 };
export const PLAYER_START: Point = { x: 600, y: 660 };

/** Where walk-ins stand: waiting to order (front first), and beside each step of the line. */
export const CUSTOMER_SPOTS = {
  queue: [
    { x: 261, y: 380 },
    { x: 261, y: 320 },
    { x: 200, y: 290 },
    { x: 330, y: 290 },
    { x: 400, y: 290 },
    { x: 470, y: 290 },
  ],
  making: { x: 520, y: 370 },
  toppings: { x: 776, y: 360 },
  register: { x: 1148, y: 380 },
};

export function inside(p: Point, r: Rect, pad = 0): boolean {
  return p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad;
}

/** Move a circle by (dx, dy), sliding along walls and solids. */
export function moveCircle(p: Point, dx: number, dy: number, r = PLAYER_RADIUS): Point {
  const blocked = (q: Point) =>
    q.x < r || q.x > WORLD.w - r || q.y < WORLD.top + r || q.y > WORLD.h - r || SOLIDS.some((s) => inside(q, s, r - 2));
  let next = { x: p.x + dx, y: p.y };
  if (blocked(next)) next = { x: p.x, y: p.y };
  const withY = { x: next.x, y: next.y + dy };
  return blocked(withY) ? next : withY;
}

/** Facing weight: a station must be in front of you (within 90° of where you face). */
const centre = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/**
 * The station you'd use: close enough to its use spot and in front of you.
 * Nearest wins, nudged toward the one you're facing most squarely.
 * Without a facing it's simply the nearest in range.
 */
export function stationAt(p: Point, facing?: Point): Station | null {
  let best: Station | null = null;
  let bestScore = Infinity;
  for (const s of STATIONS) {
    const d = Math.hypot(p.x - s.spot.x, p.y - s.spot.y);
    if (d >= USE_RANGE) continue;
    let score = d;
    if (facing) {
      const c = centre(s.rect);
      const len = Math.hypot(c.x - p.x, c.y - p.y) || 1;
      const dot = ((c.x - p.x) * facing.x + (c.y - p.y) * facing.y) / len;
      if (dot <= 0) continue;
      score = d * (1.5 - dot);
    }
    if (score < bestScore) {
      best = s;
      bestScore = score;
    }
  }
  return best;
}

/** Unit vector from a point toward a station (tests teleport and face it, as walking up would). */
export function facingToward(p: Point, st: Station): Point {
  const c = centre(st.rect);
  const len = Math.hypot(c.x - p.x, c.y - p.y) || 1;
  return { x: (c.x - p.x) / len, y: (c.y - p.y) / len };
}
