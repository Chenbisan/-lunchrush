// The walkable shop: player, customers, items and the line. Pure logic, no DOM.
// The UI (src/client/shop/) calls tick() every frame and the action functions from
// station screens; tests drive it the same way.
import { arrivalRate, clockText, ingredient, makeOrder, menuItem } from "../engine.ts";
import { mulberry32, pick, type Rng } from "../rng.ts";
import type { Order, Restaurant, Size } from "../types.ts";
import { CUSTOMER_SPOTS, ENTRANCE, PLAYER_START, moveCircle, stationAt, type Point, type StationId } from "./layout.ts";

export type Held =
  | { kind: "loaf"; bread: string }
  | { kind: "log"; ingredient: string }
  | { kind: "sub"; subId: number };

export interface Sub {
  id: number;
  orderId: number;
  bread: string;
  size: Size;
  /** Slices on the sub, by meat/cheese id. */
  slices: Record<string, number>;
  /** Where each slice was laid, in order: `at` runs 0 (left end of the bread) to 1 (right end). For coverage scoring later. */
  layout: { id: string; at: number }[];
  toppings: string[];
  sauces: string[];
  wrapped: boolean;
}

/** Where a sub can sit on the line. */
/** Bread on the bread board: a fresh loaf or what's left after cutting a sub from it. */
export interface Piece {
  id: number;
  bread: string;
  inches: number;
  /** Sliced open lengthwise yet? */
  split: boolean;
}

/** Where a sub can sit. The bread board and the slicer are one bench: subs get their meat right on the board. */
export type Slot = "breadBoard" | "toppings" | "wrap";
export const SLOTS: Slot[] = ["breadBoard", "toppings", "wrap"];

export interface Ticket extends Order {
  customerId: number;
  /** Toppings are only known once you've asked at the topping counter. */
  toppingsKnown: boolean;
  subId: number | null;
}

export type CustomerPhase = "entering" | "queue" | "line" | "leaving";

export interface Customer {
  id: number;
  name: string;
  color: string;
  pos: Point;
  phase: CustomerPhase;
  patience: number;
  patienceMax: number;
  /** Set once you've taken their order. */
  ticketId: number | null;
  /** Floating speech text and when it disappears. */
  say: { text: string; until: number } | null;
}

export interface ShopEvent {
  t: number;
  kind: "good" | "bad" | "warn" | "info";
  text: string;
}

export interface ShopState {
  r: Restaurant;
  t: number;
  rng: Rng;
  arrivals: number[];
  player: { pos: Point; facing: Point; held: Held | null };
  customers: Customer[];
  tickets: Ticket[];
  subs: Record<number, Sub>;
  slots: Record<Slot, number | null>;
  /** Logs racked by the slicer, the one on the carriage, and cut slices waiting on the tray. */
  slicer: { rack: (string | null)[]; loaded: string | null; tray: string[] };
  /** Bread rack, top shelf first: which bread each tray holds. Shuffled each shift, so you go by look. */
  breadTrays: string[];
  /** Loaves and leftovers sitting on the bread board. */
  board: Piece[];
  /** Logs out of the deli case (in hands, on the rack or the carriage): when each came out, and whether you've been warned. */
  logsOut: Record<string, { since: number; warned: boolean; spoiled: boolean }>;
  stars: number;
  cash: { sales: number; tips: number };
  stats: { served: number; perfect: number; wrong: number; refused: number; walkouts: number; wasted: number; spoiled: number };
  events: ShopEvent[];
  over: "closed" | "sent-home" | null;
  nextId: number;
  /** Bumped when anything a station screen shows changes. */
  rev: number;
}

export type Result = { ok: true } | { ok: false; reason: string };
const ok: Result = { ok: true };
const no = (reason: string): Result => ({ ok: false, reason });

/** Prototype tuning. Walking makes every sub slower than the tap version, so fewer, more patient customers. */
export const TUNING = {
  lengthSec: 420,
  linePatience: 75,
  foodPatience: 170,
  walkSpeed: 300,
  customerSpeed: 160,
  /** Arrival rate scale relative to the restaurant's tap-mode rates. */
  rateScale: 0.35,
  /** Slices needed per meat or cheese, by size. */
  slices: { mini: 3, regular: 4, giant: 6 } as Record<Size, number>,
  /**
   * A cutting pass faster than this tears the slice. Commercial automatic slicers top out around
   * 58 strokes a minute (about 0.5 s for the cutting half of the stroke), so pushing harder than the
   * machine's fastest setting shreds the slice.
   */
  minStrokeSec: 0.45,
  /** A fresh loaf is one giant. */
  loafInches: 15,
  /** How much bread each size takes: a giant is the whole loaf, a regular half, a mini a quarter. */
  cutInches: { mini: 3.75, regular: 7.5, giant: 15 } as Record<Size, number>,
  /** Loaves and leftovers the bread board holds at once (it's a big board). */
  boardPieces: 12,
  /**
   * A log out of the deli case longer than this spoils and goes in the bin. The shift squeezes three hours into
   * seven minutes, so 60 s here is about 25 minutes on the shop clock. You're warned at logWarnSec.
   */
  logSpoilSec: 60,
  logWarnSec: 40,
  /** Slices the slicer tray holds before you must lay them on bread. */
  trayMax: 8,
};

/** Just inside the entrance, where the aisle along the dining room starts. */
const DOORWAY: Point = { x: 1400, y: 300 };

const COLORS = ["#f4a6a6", "#ffc24b", "#7ad0c8", "#b9a7e0", "#9ad46b", "#7aa9c9", "#f2b8b0", "#e8c99a"];

export function newShop(r: Restaurant, seed = Date.now() >>> 0): ShopState {
  const rng = mulberry32(seed);
  const arrivals: number[] = [];
  let t = 3;
  while (t < TUNING.lengthSec) {
    arrivals.push(t);
    t += -Math.log(1 - rng()) / (arrivalRate(r, (t / TUNING.lengthSec) * r.shift.lengthSec) * TUNING.rateScale);
  }
  const breadTrays: string[] = [];
  for (const b of r.ingredients.filter((i) => i.kind === "bread")) for (let n = Math.max(1, Math.ceil((b.orderWeight ?? 3) / 3)); n > 0; n--) breadTrays.push(b.id);
  for (let i = breadTrays.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [breadTrays[i], breadTrays[j]] = [breadTrays[j], breadTrays[i]];
  }
  return {
    r,
    t: 0,
    rng,
    breadTrays,
    board: [],
    logsOut: {},
    arrivals,
    player: { pos: { ...PLAYER_START }, facing: { x: 0, y: -1 }, held: null },
    customers: [],
    tickets: [],
    subs: {},
    slots: { breadBoard: null, toppings: null, wrap: null },
    slicer: { rack: [null, null, null], loaded: null, tray: [] },
    stars: r.shift.startStars,
    cash: { sales: 0, tips: 0 },
    stats: { served: 0, perfect: 0, wrong: 0, refused: 0, walkouts: 0, wasted: 0, spoiled: 0 },
    events: [],
    over: null,
    nextId: 1,
    rev: 0,
  };
}

function say(s: ShopState, kind: ShopEvent["kind"], text: string) {
  s.events.push({ t: s.t, kind, text });
  if (s.events.length > 30) s.events.shift();
}

function addStars(s: ShopState, d: number) {
  s.stars = Math.max(0, Math.min(5, Math.round((s.stars + d) * 100) / 100));
}

export const clock = (s: ShopState) => clockText(s.r, (s.t / TUNING.lengthSec) * s.r.shift.lengthSec);
export const ticketOf = (s: ShopState, c: Customer) => s.tickets.find((t) => t.id === c.ticketId) ?? null;
export const customerOf = (s: ShopState, t: Ticket) => s.customers.find((c) => c.id === t.customerId)!;
export const queue = (s: ShopState) => s.customers.filter((c) => c.phase === "queue");
/** The customer standing at the deli case, ready to order, if any. */
export function readyToOrder(s: ShopState): Customer | null {
  const c = queue(s)[0];
  return c && Math.hypot(c.pos.x - CUSTOMER_SPOTS.queue[0].x, c.pos.y - CUSTOMER_SPOTS.queue[0].y) <= 30 ? c : null;
}
export const slicesNeeded = (sub: Sub) => TUNING.slices[sub.size];

/** Where a sub is right now: a slot, in your hands, or nowhere. */
export function whereIs(s: ShopState, subId: number): Slot | "hands" | null {
  for (const slot of SLOTS) if (s.slots[slot] === subId) return slot;
  return s.player.held?.kind === "sub" && s.player.held.subId === subId ? "hands" : null;
}

/** Where a walk-in stands while their sub is being made: they follow it down the line. */
function lineSpot(s: ShopState, c: Customer): Point {
  const t = ticketOf(s, c);
  const sub = t?.subId != null ? s.subs[t.subId] : null;
  const at = sub ? whereIs(s, sub.id) : null;
  const others = s.customers.filter((x) => x.phase === "line" && x.id < c.id).length;
  const jitter = (base: Point) => ({ x: base.x + (others % 3) * 46 - 46, y: base.y - Math.floor(others / 3) * 50 });
  if (sub?.wrapped) return jitter(CUSTOMER_SPOTS.register);
  if (at === "toppings" || at === "wrap" || (at === "hands" && sub && (sub.toppings.length || sub.sauces.length))) return jitter(CUSTOMER_SPOTS.toppings);
  return jitter(CUSTOMER_SPOTS.making);
}

function walkToward(c: Customer, target: Point, dt: number): boolean {
  const dx = target.x - c.pos.x;
  const dy = target.y - c.pos.y;
  const d = Math.hypot(dx, dy);
  const step = TUNING.customerSpeed * dt;
  if (d <= step) {
    c.pos = { ...target };
    return true;
  }
  c.pos = { x: c.pos.x + (dx / d) * step, y: c.pos.y + (dy / d) * step };
  return false;
}

/** Advance the shop by dt seconds. `move` is the player's input direction (each axis -1..1). */
export function tick(s: ShopState, dt: number, move: Point = { x: 0, y: 0 }) {
  if (s.over) return;
  const readyBefore = readyToOrder(s)?.id;
  s.t += dt;

  // player
  const len = Math.hypot(move.x, move.y);
  if (len > 0) {
    const ux = move.x / len;
    const uy = move.y / len;
    s.player.facing = { x: ux, y: uy };
    s.player.pos = moveCircle(s.player.pos, ux * TUNING.walkSpeed * dt, uy * TUNING.walkSpeed * dt);
  }

  // arrivals
  while (s.arrivals.length && s.arrivals[0] <= s.t) {
    s.arrivals.shift();
    const name = pick(s.rng, s.r.customers.names);
    s.customers.push({
      id: s.nextId++,
      name,
      color: pick(s.rng, COLORS),
      pos: { ...ENTRANCE },
      phase: "entering",
      patience: TUNING.linePatience,
      patienceMax: TUNING.linePatience,
      ticketId: null,
      say: null,
    });
    s.rev++;
  }

  // customers
  const q = queue(s);
  for (const c of [...s.customers]) {
    if (c.say && s.t > c.say.until) c.say = null;
    if (c.phase === "leaving") {
      const target = c.pos.x < DOORWAY.x - 1 ? DOORWAY : ENTRANCE;
      if (walkToward(c, target, dt) && target === ENTRANCE) {
        s.customers = s.customers.filter((x) => x !== c);
        s.rev++;
      }
      continue;
    }
    if (c.phase === "entering") {
      // In through the door, then along the aisle to the back of the deli line.
      if (walkToward(c, DOORWAY, dt)) {
        c.phase = "queue";
        s.rev++;
      }
      continue;
    }
    const target = c.phase === "queue" ? CUSTOMER_SPOTS.queue[Math.min(q.indexOf(c), CUSTOMER_SPOTS.queue.length - 1)] : lineSpot(s, c);
    walkToward(c, target, dt);

    c.patience -= dt;
    if (c.patience <= 0) walkOut(s, c);
  }

  if (readyToOrder(s)?.id !== readyBefore) s.rev++; // the deli screen shows who can order
  checkLogs(s);

  if (s.stars < s.r.shift.failStars) {
    s.over = "sent-home";
    s.rev++;
  } else if (s.t >= TUNING.lengthSec && !s.arrivals.length && !s.customers.length) {
    s.over = "closed";
    s.rev++;
  }
}

/** Seconds a log has been out of the deli case. */
export const logOutFor = (s: ShopState, id: string) => (s.logsOut[id] ? s.t - s.logsOut[id].since : 0);
export const isSpoiled = (s: ShopState, id: string | null) => !!id && !!s.logsOut[id]?.spoiled;

/** Warn about logs sitting out; a log out too long spoils where it is and has to be carried to the trash. */
function checkLogs(s: ShopState) {
  for (const [id, out] of Object.entries(s.logsOut)) {
    if (out.spoiled) continue;
    const name = ingredient(s.r, id).name.toLowerCase();
    const age = s.t - out.since;
    if (age >= TUNING.logSpoilSec) {
      out.spoiled = true;
      s.stats.spoiled++;
      addStars(s, -0.3);
      say(s, "bad", `The ${name} sat out too long and spoiled. Throw it in the trash by the bag counter.`);
      s.rev++;
    } else if (age >= TUNING.logWarnSec && !out.warned) {
      out.warned = true;
      say(s, "warn", `The ${name} has been out a while. Get it back in the deli case before it spoils.`);
      s.rev++;
    }
  }
}

function walkOut(s: ShopState, c: Customer) {
  const t = ticketOf(s, c);
  if (t) {
    s.tickets = s.tickets.filter((x) => x !== t);
    if (t.subId != null) {
      // Their half-made sub is now waste: leave it where it is but mark it orphaned by dropping the ticket.
      s.stats.wasted++;
    }
  }
  c.phase = "leaving";
  c.ticketId = null;
  c.say = { text: "Forget it!", until: s.t + 2 };
  s.stats.walkouts++;
  addStars(s, -0.5);
  say(s, "bad", `${c.name} got tired of waiting and left.`);
  s.rev++;
}

const held = (s: ShopState) => s.player.held;
/** The station Yina would use right now: in range and in front of her. */
export const target = (s: ShopState) => stationAt(s.player.pos, s.player.facing);
/** Standing at a station. The bread board and the slicer count as one bench. */
const at = (s: ShopState, id: StationId) => {
  const here = target(s)?.id;
  const bench = (x: StationId | undefined) => x === "breadBoard" || x === "slicer";
  return here === id || (bench(here) && bench(id));
};

// ---- deli case ----

/** Talk to the customer at the front of the deli line: they tell you the size and sandwich. */
export function takeOrder(s: ShopState): Result {
  if (!at(s, "deli")) return no("Walk up to the deli case first.");
  const c = readyToOrder(s);
  if (!c) return no(queue(s).length ? `${queue(s)[0].name} is still walking up.` : "Nobody's at the deli case yet.");
  const o = makeOrder(s.r, s.rng, s.nextId++);
  const ticket: Ticket = { ...o, customerId: c.id, toppingsKnown: false, subId: null };
  s.tickets.push(ticket);
  c.ticketId = ticket.id;
  c.phase = "line";
  c.patienceMax = c.patience = TUNING.foodPatience + (o.size === "giant" ? 15 : 0);
  const item = menuItem(s.r, o.itemId);
  c.say = { text: `${sizeName(o.size)} #${item.number} on ${ingredient(s.r, o.bread).name.toLowerCase()}`, until: s.t + 4 };
  s.rev++;
  return ok;
}

export function grabLog(s: ShopState, id: string): Result {
  if (!at(s, "deli")) return no("The logs are in the deli case.");
  if (held(s)) return no("Your hands are full.");
  const kind = ingredient(s.r, id).kind;
  if (kind !== "meat" && kind !== "cheese") return no("That's not in the deli case.");
  if (s.logsOut[id]?.spoiled) return no(`Throw out the spoiled ${ingredient(s.r, id).name.toLowerCase()} first.`);
  if (s.logsOut[id]) return no(`The ${ingredient(s.r, id).name.toLowerCase()} log is already out. Bring it back first.`);
  s.player.held = { kind: "log", ingredient: id };
  s.logsOut[id] = { since: s.t, warned: false, spoiled: false };
  s.rev++;
  return ok;
}

export function returnLog(s: ShopState): Result {
  const h = held(s);
  if (h?.kind !== "log") return no("You're not holding a log.");
  if (isSpoiled(s, h.ingredient)) return no("That's spoiled. It goes in the trash, not back in the case.");
  if (!at(s, "deli")) return no("Logs go back in the deli case.");
  delete s.logsOut[h.ingredient];
  s.player.held = null;
  s.rev++;
  return ok;
}

// ---- bread ----

export function grabLoaf(s: ShopState, bread: string): Result {
  if (!at(s, "breadRack")) return no("Loaves are on the bread rack.");
  if (held(s)) return no("Your hands are full.");
  if (ingredient(s.r, bread).kind !== "bread") return no("That's not bread.");
  s.player.held = { kind: "loaf", bread };
  s.rev++;
  return ok;
}

/** Length of a fresh loaf of this bread, in inches. */
export const loafLength = (s: ShopState, bread: string) => ingredient(s.r, bread).loafLength ?? TUNING.loafInches;

/** Set the loaf you're carrying down on the bread board. */
export function setLoafDown(s: ShopState): Result {
  if (!at(s, "breadBoard")) return no("Walk over to the bread board.");
  const h = held(s);
  if (h?.kind !== "loaf") return no("Grab a loaf from the bread rack first.");
  if (s.board.length >= TUNING.boardPieces) return no("The bread board is full. Use or toss a leftover first.");
  s.board.push({ id: s.nextId++, bread: h.bread, inches: loafLength(s, h.bread), split: false });
  s.player.held = null;
  s.rev++;
  return ok;
}

/** First cut: slice a piece on the board open lengthwise. */
export function splitPiece(s: ShopState, pieceId: number): Result {
  if (!at(s, "breadBoard")) return no("Cut bread on the bread board.");
  const p = s.board.find((x) => x.id === pieceId);
  if (!p) return no("That bread isn't on the board.");
  if (p.split) return no("It's already open. Now cut it to size.");
  p.split = true;
  s.rev++;
  return ok;
}

/**
 * Second cut: cut an opened piece to a size for a ticket. The sub starts on the bread board;
 * what's left of the piece stays there for the next sub, unless it's too short for even a mini.
 */
export function cutPiece(s: ShopState, pieceId: number, size: Size, ticketId: number): Result {
  if (!at(s, "breadBoard")) return no("Cut bread on the bread board.");
  const p = s.board.find((x) => x.id === pieceId);
  if (!p) return no("That bread isn't on the board.");
  if (!p.split) return no("Slice it open lengthwise first.");
  const need = TUNING.cutInches[size];
  if (p.inches + 0.01 < need) return no(`Not enough bread left for a ${sizeName(size).toLowerCase()}.`);
  if (s.slots.breadBoard !== null) return no("A sub is already on the board. Move it along first.");
  const t = s.tickets.find((x) => x.id === ticketId);
  if (!t) return no("Pick a ticket for this sub.");
  if (t.subId !== null) return no("That ticket already has a sub.");
  const sub: Sub = { id: s.nextId++, orderId: t.id, bread: p.bread, size, slices: {}, layout: [], toppings: [], sauces: [], wrapped: false };
  s.subs[sub.id] = sub;
  t.subId = sub.id;
  s.slots.breadBoard = sub.id;
  p.inches = Math.round((p.inches - need) * 100) / 100;
  if (p.inches + 0.01 < TUNING.cutInches.mini) s.board = s.board.filter((x) => x !== p); // the heel goes in the bin
  s.rev++;
  return ok;
}

/** Toss a leftover piece off the bread board. */
export function tossPiece(s: ShopState, pieceId: number): Result {
  if (!at(s, "breadBoard")) return no("Walk over to the bread board.");
  if (!s.board.some((x) => x.id === pieceId)) return no("That bread isn't on the board.");
  s.board = s.board.filter((x) => x.id !== pieceId);
  s.stats.wasted++;
  s.rev++;
  return ok;
}

// ---- moving subs around ----

export function pickUpSub(s: ShopState, slot: Slot): Result {
  if (!at(s, slot)) return no("Walk over to it first.");
  if (held(s)) return no("Your hands are full.");
  const id = s.slots[slot];
  if (id === null) return no("Nothing here to pick up.");
  s.slots[slot] = null;
  s.player.held = { kind: "sub", subId: id };
  s.rev++;
  return ok;
}

export function putDownSub(s: ShopState, slot: Slot): Result {
  if (!at(s, slot)) return no("Walk over to it first.");
  const h = held(s);
  if (h?.kind !== "sub") return no("You're not holding a sub.");
  if (s.slots[slot] !== null) return no("There's already a sub here.");
  s.slots[slot] = h.subId;
  s.player.held = null;
  s.rev++;
  return ok;
}

// ---- slicer ----

export function rackLog(s: ShopState, i: number): Result {
  if (!at(s, "slicer")) return no("Walk over to the slicer.");
  const h = held(s);
  if (h?.kind !== "log") return no("Bring a log from the deli case.");
  if (s.slicer.rack[i] !== null) return no("That spot on the rack is taken.");
  s.slicer.rack[i] = h.ingredient;
  s.player.held = null;
  s.rev++;
  return ok;
}

/** Put a racked log on the carriage (the one already there goes back to the rack spot). */
export function loadLog(s: ShopState, i: number): Result {
  if (!at(s, "slicer")) return no("Walk over to the slicer.");
  const log = s.slicer.rack[i];
  if (!log) return no("No log in that spot.");
  if (isSpoiled(s, log)) return no("That's spoiled. Take it to the trash.");
  s.slicer.rack[i] = s.slicer.loaded;
  s.slicer.loaded = log;
  s.rev++;
  return ok;
}

/** Take a racked log back into your hands (to return it to the deli case). */
export function unrackLog(s: ShopState, i: number): Result {
  if (!at(s, "slicer")) return no("Walk over to the slicer.");
  if (held(s)) return no("Your hands are full.");
  const log = s.slicer.rack[i];
  if (!log) return no("No log in that spot.");
  s.slicer.rack[i] = null;
  s.player.held = { kind: "log", ingredient: log };
  s.rev++;
  return ok;
}

/** Take the log off the carriage into your hands. */
export function unloadLog(s: ShopState): Result {
  if (!at(s, "slicer")) return no("Walk over to the slicer.");
  if (held(s)) return no("Your hands are full.");
  const log = s.slicer.loaded;
  if (!log) return no("Nothing on the carriage.");
  s.slicer.loaded = null;
  s.player.held = { kind: "log", ingredient: log };
  s.rev++;
  return ok;
}

/**
 * One full stroke of the carriage: pushed forward past the blade (taking `seconds`) and pulled back.
 * The slice peels off the left of the blade onto the paper; a push faster than minStrokeSec tears it.
 */
export function sliceStroke(s: ShopState, seconds: number): Result & { torn?: boolean } {
  if (!at(s, "slicer")) return no("Walk over to the slicer.");
  const log = s.slicer.loaded;
  if (!log) return no("Load a log onto the carriage first.");
  if (isSpoiled(s, log)) return no("That log has spoiled. Take it off and throw it out.");
  if (s.slicer.tray.length >= TUNING.trayMax) return no("The paper's full. Lay those slices on the bread first.");
  if (seconds < TUNING.minStrokeSec) {
    s.stats.wasted++;
    s.rev++;
    return { ok: true, torn: true };
  }
  s.slicer.tray.push(log);
  s.rev++;
  return ok;
}

/** Lay a slice from the paper on the sub sitting on the bread board, `along` the bread (0 left end, 1 right end). */
export function placeSlice(s: ShopState, trayIndex: number, along = 0.5): Result {
  if (!at(s, "breadBoard")) return no("Walk over to the bread board.");
  const id = s.slicer.tray[trayIndex];
  if (id === undefined) return no("No slice there.");
  const subId = s.slots.breadBoard;
  if (subId === null) return no("Cut the bread first, then lay slices on it.");
  const sub = s.subs[subId];
  sub.slices[id] = (sub.slices[id] ?? 0) + 1;
  sub.layout.push({ id, at: Math.max(0, Math.min(1, along)) });
  s.slicer.tray.splice(trayIndex, 1);
  s.rev++;
  return ok;
}

/** Scrape the slice tray into the bin. */
export function clearTray(s: ShopState): Result {
  if (!at(s, "slicer")) return no("Walk over to the slicer.");
  if (!s.slicer.tray.length) return no("Nothing on the paper.");
  s.stats.wasted += s.slicer.tray.length;
  s.slicer.tray = [];
  s.rev++;
  return ok;
}

// ---- toppings ----

export function askToppings(s: ShopState): Result {
  if (!at(s, "toppings")) return no("Ask at the topping counter.");
  const subId = s.slots.toppings;
  if (subId === null) return no("Put their sub on the topping counter first.");
  const t = s.tickets.find((x) => x.id === s.subs[subId].orderId);
  if (!t) return no("Whoever ordered this sub has left.");
  const c = customerOf(s, t);
  if (Math.hypot(c.pos.x - CUSTOMER_SPOTS.toppings.x, c.pos.y - CUSTOMER_SPOTS.toppings.y) > 120) return no(`${c.name} is still walking over.`);
  t.toppingsKnown = true;
  c.say = { text: toppingsText(s, t), until: s.t + 5 };
  s.rev++;
  return ok;
}

export function toppingsText(s: ShopState, t: Ticket): string {
  if (t.styleLabel) return t.styleLabel;
  const names = [...t.toppings, ...t.sauces].map((x) => ingredient(s.r, x).name.toLowerCase());
  return names.join(", ");
}

export function toggleTopping(s: ShopState, id: string): Result {
  if (!at(s, "toppings")) return no("Walk over to the topping counter.");
  const subId = s.slots.toppings;
  if (subId === null) return no("Put a sub on the topping counter first.");
  const sub = s.subs[subId];
  const kind = ingredient(s.r, id).kind;
  if (kind !== "topping" && kind !== "sauce") return no("That isn't a topping.");
  const list = kind === "topping" ? sub.toppings : sub.sauces;
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  else list.push(id);
  s.rev++;
  return ok;
}

export function caliWay(s: ShopState): Result {
  if (!at(s, "toppings")) return no("Walk over to the topping counter.");
  const subId = s.slots.toppings;
  if (subId === null) return no("Put a sub on the topping counter first.");
  const sub = s.subs[subId];
  const hs = s.r.houseStyle;
  sub.toppings = [...new Set([...sub.toppings, ...hs.toppings])];
  sub.sauces = [...new Set([...sub.sauces, ...hs.sauces])];
  s.rev++;
  return ok;
}

// ---- wrap & register ----

export function wrapSub(s: ShopState): Result {
  if (!at(s, "wrap")) return no("Walk over to the wrap station.");
  const subId = s.slots.wrap;
  if (subId === null) return no("Put a sub on the wrap station first.");
  s.subs[subId].wrapped = true;
  s.rev++;
  return ok;
}

/** What's wrong with a sub against its ticket. Empty means perfect. */
export interface Mistake {
  text: string;
  /** A deal-breaker: wrong bread, wrong size, or the wrong meat or cheese. The customer refuses the sub. */
  major: boolean;
}

/** Everything wrong with a sub, worst first. */
export function reviewSub(s: ShopState, t: Ticket, sub: Sub): Mistake[] {
  const r = s.r;
  const item = menuItem(r, t.itemId);
  const name = (id: string) => ingredient(r, id).name.toLowerCase();
  const major: string[] = [];
  const minor: string[] = [];
  if (sub.bread !== t.bread) major.push(`Wrong bread (wanted ${name(t.bread)})`);
  if (sub.size !== t.size) major.push(`Wrong size (wanted ${sizeName(t.size).toLowerCase()})`);
  const need = slicesNeeded({ ...sub, size: t.size });
  for (const id of [...item.meats, ...item.cheeses]) {
    const n = sub.slices[id] ?? 0;
    if (n === 0) major.push(`Missing ${name(id)}`);
    else if (n < need) minor.push(`Skimpy on ${name(id)} (${n}/${need})`);
  }
  for (const id of Object.keys(sub.slices)) if (![...item.meats, ...item.cheeses].includes(id)) major.push(`Extra ${name(id)}`);
  for (const id of t.toppings) if (!sub.toppings.includes(id)) minor.push(`Missing ${name(id)}`);
  for (const id of sub.toppings) if (!t.toppings.includes(id)) minor.push(`Extra ${name(id)}`);
  for (const id of t.sauces) if (!sub.sauces.includes(id)) minor.push(`Missing ${name(id)}`);
  for (const id of sub.sauces) if (!t.sauces.includes(id)) minor.push(`Extra ${name(id)}`);
  return [...major.map((text) => ({ text, major: true })), ...minor.map((text) => ({ text, major: false }))];
}

export const checkSub = (s: ShopState, t: Ticket, sub: Sub): string[] => reviewSub(s, t, sub).map((m) => m.text);

/**
 * Ring up the customer whose wrapped sub you're holding and hand it over.
 * A deal-breaker (wrong bread, size, meat or cheese) gets refused: no sale, the sub is wasted,
 * and the customer goes back down the line to wait for a remake. Smaller slips are paid for, without a tip.
 */
export function ringUp(s: ShopState): Result & { mistakes?: string[]; tip?: number; refused?: boolean } {
  if (!at(s, "register")) return no("Walk over to the register.");
  const h = held(s);
  if (h?.kind !== "sub") return no("Bring their wrapped sub to the register.");
  const sub = s.subs[h.subId];
  if (!sub.wrapped) return no("Wrap it first.");
  const t = s.tickets.find((x) => x.id === sub.orderId);
  if (!t) return no("Whoever ordered this sub has left.");
  const c = customerOf(s, t);
  if (Math.hypot(c.pos.x - CUSTOMER_SPOTS.register.x, c.pos.y - CUSTOMER_SPOTS.register.y) > 140) return no(`${c.name} is still on the way to the register.`);
  const review = reviewSub(s, t, sub);
  const mistakes = review.map((m) => m.text);
  if (review.some((m) => m.major)) {
    s.stats.refused++;
    s.stats.wasted++;
    addStars(s, -0.3);
    c.say = { text: `This isn't what I ordered. ${mistakes[0]}.`, until: s.t + 4 };
    say(s, "bad", `${c.name} refused it: "${mistakes[0]}". Make it again.`);
    delete s.subs[sub.id];
    t.subId = null;
    s.player.held = null;
    s.rev++;
    return { ok: true, mistakes, tip: 0, refused: true };
  }
  const price = menuItem(s.r, t.itemId).price[t.size];
  const happy = c.patience / c.patienceMax;
  const tip = mistakes.length ? 0 : Math.round(price * (0.08 + 0.17 * happy) * 100) / 100;
  s.cash.sales = Math.round((s.cash.sales + price) * 100) / 100;
  s.cash.tips = Math.round((s.cash.tips + tip) * 100) / 100;
  s.stats.served++;
  if (mistakes.length) {
    s.stats.wrong++;
    addStars(s, -0.15);
    c.say = { text: `${mistakes[0]}…`, until: s.t + 3 };
    say(s, "bad", `${c.name}: "${mistakes[0]}${mistakes.length > 1 ? `, and ${mistakes.length - 1} more` : ""}"`);
  } else {
    s.stats.perfect++;
    addStars(s, happy > 0.5 ? 0.1 : 0.05);
    c.say = { text: "Thanks!", until: s.t + 2 };
    say(s, "good", `${c.name} loved it! +$${tip.toFixed(2)} in the tip jar`);
  }
  s.tickets = s.tickets.filter((x) => x !== t);
  delete s.subs[sub.id];
  s.player.held = null;
  c.phase = "leaving";
  c.ticketId = null;
  s.rev++;
  return { ok: true, mistakes, tip };
}

/** Throw away whatever you're holding (a ruined sub, a loaf). Logs go back in the case instead. */
/** Throw what you're holding in the trash (by the bag counter): spoiled logs, ruined subs, a loaf you don't need. */
export function trash(s: ShopState): Result {
  if (!at(s, "trash")) return no("The trash is on the counter next to the bag counter.");
  const h = held(s);
  if (!h) return no("Nothing to throw away.");
  if (h.kind === "log") {
    if (!isSpoiled(s, h.ingredient)) return no("That's still good. Put it back in the deli case.");
    delete s.logsOut[h.ingredient];
    s.player.held = null;
    s.rev++;
    return ok;
  }
  if (h.kind === "sub") {
    const sub = s.subs[h.subId];
    const t = s.tickets.find((x) => x.id === sub.orderId);
    if (t) t.subId = null;
    delete s.subs[h.subId];
  }
  s.stats.wasted++;
  s.player.held = null;
  s.rev++;
  return ok;
}

export const sizeName = (z: Size) => ({ mini: "Mini", regular: "Regular", giant: "Giant" })[z];

/** Short text for what you're holding. */
export function heldText(s: ShopState): string {
  const h = held(s);
  if (!h) return "empty hands";
  if (h.kind === "loaf") return "a loaf"; // you know bread by its look, not a label
  if (h.kind === "log") return `${isSpoiled(s, h.ingredient) ? "spoiled " : ""}${ingredient(s.r, h.ingredient).name.toLowerCase()} log`;
  const sub = s.subs[h.subId];
  const t = s.tickets.find((x) => x.id === sub.orderId);
  const who = t ? customerOf(s, t).name : "nobody";
  return `${who}'s sub${sub.wrapped ? " (wrapped)" : ""}`;
}
