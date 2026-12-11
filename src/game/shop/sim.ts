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
  toppings: string[];
  sauces: string[];
  wrapped: boolean;
}

/** Where a sub can sit on the line. */
export type Slot = "breadBoard" | "slicer" | "toppings" | "wrap";
export const SLOTS: Slot[] = ["breadBoard", "slicer", "toppings", "wrap"];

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
  kind: "good" | "bad" | "info";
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
  slicer: { rack: (string | null)[]; loaded: string | null };
  stars: number;
  cash: { sales: number; tips: number };
  stats: { served: number; perfect: number; wrong: number; walkouts: number; wasted: number };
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
  /** A slicer stroke faster than this tears the slice. */
  minStrokeSec: 0.18,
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
  return {
    r,
    t: 0,
    rng,
    arrivals,
    player: { pos: { ...PLAYER_START }, facing: { x: 0, y: -1 }, held: null },
    customers: [],
    tickets: [],
    subs: {},
    slots: { breadBoard: null, slicer: null, toppings: null, wrap: null },
    slicer: { rack: [null, null, null], loaded: null },
    stars: r.shift.startStars,
    cash: { sales: 0, tips: 0 },
    stats: { served: 0, perfect: 0, wrong: 0, walkouts: 0, wasted: 0 },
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

  if (s.stars < s.r.shift.failStars) {
    s.over = "sent-home";
    s.rev++;
  } else if (s.t >= TUNING.lengthSec && !s.arrivals.length && !s.customers.length) {
    s.over = "closed";
    s.rev++;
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
const at = (s: ShopState, id: StationId) => stationAt(s.player.pos)?.id === id;

// ---- deli case ----

/** Talk to the customer at the front of the deli line: they tell you the size and sandwich. */
export function takeOrder(s: ShopState): Result {
  if (!at(s, "deli")) return no("Walk up to the deli case first.");
  const c = queue(s)[0];
  if (!c || Math.hypot(c.pos.x - CUSTOMER_SPOTS.queue[0].x, c.pos.y - CUSTOMER_SPOTS.queue[0].y) > 30) return no("Nobody's at the deli case yet.");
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
  s.player.held = { kind: "log", ingredient: id };
  s.rev++;
  return ok;
}

export function returnLog(s: ShopState): Result {
  const h = held(s);
  if (h?.kind !== "log") return no("You're not holding a log.");
  if (!at(s, "deli")) return no("Logs go back in the deli case.");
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

/** Cut the loaf you're holding to a size for a ticket. The sub starts on the bread board. */
export function cutBread(s: ShopState, size: Size, ticketId: number): Result {
  if (!at(s, "breadBoard")) return no("Cut bread on the bread board.");
  const h = held(s);
  if (h?.kind !== "loaf") return no("Grab a loaf from the bread rack first.");
  if (s.slots.breadBoard !== null) return no("The bread board is taken. Move that sub along first.");
  const t = s.tickets.find((x) => x.id === ticketId);
  if (!t) return no("Pick a ticket for this sub.");
  if (t.subId !== null) return no("That ticket already has a sub.");
  const sub: Sub = { id: s.nextId++, orderId: t.id, bread: h.bread, size, slices: {}, toppings: [], sauces: [], wrapped: false };
  s.subs[sub.id] = sub;
  t.subId = sub.id;
  s.slots.breadBoard = sub.id;
  s.player.held = null;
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

/** One forward stroke of the carriage that took `seconds`. Returns what happened. */
export function sliceStroke(s: ShopState, seconds: number): Result & { torn?: boolean } {
  if (!at(s, "slicer")) return no("Walk over to the slicer.");
  const log = s.slicer.loaded;
  if (!log) return no("Load a log onto the carriage first.");
  const subId = s.slots.slicer;
  if (seconds < TUNING.minStrokeSec) {
    s.stats.wasted++;
    s.rev++;
    return { ok: true, torn: true };
  }
  if (subId === null) {
    s.stats.wasted++;
    s.rev++;
    return no("No sub under the slicer. That slice hit the counter.");
  }
  const sub = s.subs[subId];
  sub.slices[log] = (sub.slices[log] ?? 0) + 1;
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
export function checkSub(s: ShopState, t: Ticket, sub: Sub): string[] {
  const r = s.r;
  const item = menuItem(r, t.itemId);
  const name = (id: string) => ingredient(r, id).name.toLowerCase();
  const out: string[] = [];
  if (sub.bread !== t.bread) out.push(`Wrong bread (wanted ${name(t.bread)})`);
  if (sub.size !== t.size) out.push(`Wrong size (wanted ${sizeName(t.size).toLowerCase()})`);
  const need = slicesNeeded({ ...sub, size: t.size });
  for (const id of [...item.meats, ...item.cheeses]) {
    const n = sub.slices[id] ?? 0;
    if (n === 0) out.push(`Missing ${name(id)}`);
    else if (n < need) out.push(`Skimpy on ${name(id)} (${n}/${need})`);
  }
  for (const id of Object.keys(sub.slices)) if (![...item.meats, ...item.cheeses].includes(id)) out.push(`Extra ${name(id)}`);
  for (const id of t.toppings) if (!sub.toppings.includes(id)) out.push(`Missing ${name(id)}`);
  for (const id of sub.toppings) if (!t.toppings.includes(id)) out.push(`Extra ${name(id)}`);
  for (const id of t.sauces) if (!sub.sauces.includes(id)) out.push(`Missing ${name(id)}`);
  for (const id of sub.sauces) if (!t.sauces.includes(id)) out.push(`Extra ${name(id)}`);
  return out;
}

/** Ring up the customer whose wrapped sub you're holding and hand it over. */
export function ringUp(s: ShopState): Result & { mistakes?: string[]; tip?: number } {
  if (!at(s, "register")) return no("Walk over to the register.");
  const h = held(s);
  if (h?.kind !== "sub") return no("Bring their wrapped sub to the register.");
  const sub = s.subs[h.subId];
  if (!sub.wrapped) return no("Wrap it first.");
  const t = s.tickets.find((x) => x.id === sub.orderId);
  if (!t) return no("Whoever ordered this sub has left.");
  const c = customerOf(s, t);
  if (Math.hypot(c.pos.x - CUSTOMER_SPOTS.register.x, c.pos.y - CUSTOMER_SPOTS.register.y) > 140) return no(`${c.name} is still on the way to the register.`);
  const mistakes = checkSub(s, t, sub);
  const price = menuItem(s.r, t.itemId).price[t.size];
  const happy = c.patience / c.patienceMax;
  const tip = mistakes.length ? 0 : Math.round(price * (0.08 + 0.17 * happy) * 100) / 100;
  s.cash.sales = Math.round((s.cash.sales + price) * 100) / 100;
  s.cash.tips = Math.round((s.cash.tips + tip) * 100) / 100;
  s.stats.served++;
  if (mistakes.length) {
    s.stats.wrong++;
    addStars(s, -0.3);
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
export function trash(s: ShopState): Result {
  const h = held(s);
  if (!h) return no("Nothing to throw away.");
  if (h.kind === "log") return no("Put logs back in the deli case.");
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
  if (h.kind === "loaf") return `${ingredient(s.r, h.bread).name.toLowerCase()} loaf`;
  if (h.kind === "log") return `${ingredient(s.r, h.ingredient).name.toLowerCase()} log`;
  const sub = s.subs[h.subId];
  const t = s.tickets.find((x) => x.id === sub.orderId);
  const who = t ? customerOf(s, t).name : "nobody";
  return `${who}'s sub${sub.wrapped ? " (wrapped)" : ""}`;
}
