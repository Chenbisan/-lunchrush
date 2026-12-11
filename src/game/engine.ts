// The shift engine: pure game logic, no DOM. The UI calls tick() every frame and
// the action functions on taps; tests drive it the same way (see tests/).
import { mulberry32, pick, weighted, type Rng } from "./rng.ts";
import type { Ingredient, Order, Restaurant, Size } from "./types.ts";

export interface Customer {
  id: number;
  name: string;
  icon: string;
  /** "line": waiting to order. "waiting": ordered, waiting for food. */
  phase: "line" | "waiting";
  patience: number;
  patienceMax: number;
}

export interface Build {
  bread: string | null;
  meats: string[];
  cheeses: string[];
  toppings: string[];
  sauces: string[];
}

export interface Board extends Build {
  orderId: number | null;
  /** null: not wrapped. A number: wrapping, done at that time. "done": ready to serve. */
  wrap: number | "done" | null;
}

export interface SliceJob {
  board: number;
  orderId: number;
  ingredient: string;
  start: number;
  end: number;
}

export interface ShiftEvent {
  t: number;
  kind: "good" | "bad" | "info";
  text: string;
}

export interface ShiftStats {
  served: number;
  perfect: number;
  wrong: number;
  walkouts: number;
  turnedAway: number;
  sales: number;
  tips: number;
}

export type ShiftEnd = "closed" | "sent-home";

export interface ShiftState {
  restaurant: Restaurant;
  seed: number;
  /** Seconds since the doors opened. */
  t: number;
  /** Arrival times still to come, ascending. */
  arrivals: number[];
  customers: Customer[];
  orders: Record<number, Order>;
  /** Tickets waiting for a free board, oldest first. */
  rail: number[];
  boards: Board[];
  active: number;
  slicer: SliceJob | null;
  stars: number;
  stats: ShiftStats;
  events: ShiftEvent[];
  over: ShiftEnd | null;
  /** Bumped whenever something the UI lays out changes (not on plain timer movement). */
  rev: number;
  rng: Rng;
  nextName: number;
  nextId: number;
}

export type ActionResult = { ok: true } | { ok: false; reason: string };
const ok: ActionResult = { ok: true };
const no = (reason: string): ActionResult => ({ ok: false, reason });

const emptyBuild = (): Build => ({ bread: null, meats: [], cheeses: [], toppings: [], sauces: [] });
const emptyBoard = (): Board => ({ ...emptyBuild(), orderId: null, wrap: null });
const round2 = (n: number) => Math.round(n * 100) / 100;
const sorted = (a: Iterable<string>) => [...new Set(a)].sort();

export function ingredient(r: Restaurant, id: string): Ingredient {
  const found = r.ingredients.find((i) => i.id === id);
  if (!found) throw new Error(`Unknown ingredient ${id}`);
  return found;
}

export function menuItem(r: Restaurant, id: string) {
  const found = r.menu.find((m) => m.id === id);
  if (!found) throw new Error(`Unknown menu item ${id}`);
  return found;
}

/** Customers per second at time t (a bell-shaped rush on top of a steady trickle). */
export function arrivalRate(r: Restaurant, t: number): number {
  const s = r.shift;
  const f = t / s.lengthSec;
  return (s.baseRate + s.peakRate * Math.exp(-(((f - s.peakAt) / 0.22) ** 2))) / 60;
}

/** Arrival times for the whole shift: a Poisson process following arrivalRate. */
export function scheduleArrivals(r: Restaurant, rng: Rng): number[] {
  const out: number[] = [];
  let t = 2; // first customer is at the door as you open
  while (t < r.shift.lengthSec) {
    out.push(t);
    t += -Math.log(1 - rng()) / arrivalRate(r, t);
  }
  return out;
}

export function makeOrder(r: Restaurant, rng: Rng, id: number): Order {
  const item = weighted(rng, r.menu.map((m) => [m, m.popularity] as const));
  let size = weighted<Size>(rng, [["mini", 2], ["regular", 5], ["giant", 2]]);
  const breads = r.ingredients.filter((i) => i.kind === "bread");
  const breadIng = weighted(rng, breads.map((b, i) => [b, b.orderWeight ?? (i === 0 ? 3 : 2)] as const));
  const bread = breadIng.id;
  if (breadIng.onlySizes && !breadIng.onlySizes.includes(size)) size = breadIng.onlySizes[0];
  const hs = r.houseStyle;
  const style = weighted(rng, [["house", 6], ["tweak", 3], ["custom", 2]] as const);

  let toppings: string[];
  let sauces: string[];
  let styleLabel: string | null = null;
  if (style === "custom") {
    const n = 1 + Math.floor(rng() * 3);
    toppings = [];
    while (toppings.length < n) toppings = sorted([...toppings, pick(rng, r.customToppings)]);
    sauces = sorted([pick(rng, r.customSauces), ...(rng() < 0.4 ? [pick(rng, r.customSauces)] : [])]);
  } else {
    toppings = [...hs.toppings];
    sauces = [...hs.sauces];
    const parts = [hs.name];
    if (style === "tweak") {
      const drop = rng() < 0.6;
      const add = !drop || rng() < 0.35;
      if (drop) {
        const gone = pick(rng, hs.toppings);
        toppings = toppings.filter((t) => t !== gone);
        parts.push(`no ${ingredient(r, gone).name.toLowerCase()}`);
      }
      if (add) {
        const options = r.customToppings.filter((t) => !hs.toppings.includes(t) && !item.extras.includes(t));
        const extra = pick(rng, options);
        toppings.push(extra);
        parts.push(`+ ${ingredient(r, extra).name.toLowerCase()}`);
      }
    }
    styleLabel = parts.join(", ");
  }
  return { id, itemId: item.id, size, bread, toppings: sorted([...item.extras, ...toppings]), sauces: sorted(sauces), styleLabel };
}

/** What's wrong with a finished sub, in plain words. Empty means perfect. */
export function checkSub(r: Restaurant, order: Order, build: Build): string[] {
  const item = menuItem(r, order.itemId);
  const out: string[] = [];
  const name = (id: string) => ingredient(r, id).name.toLowerCase();
  if (build.bread !== order.bread) out.push(build.bread ? `Wrong bread (wanted ${name(order.bread)})` : "No bread!");
  const compare = (want: string[], have: string[]) => {
    for (const w of want) if (!have.includes(w)) out.push(`Missing ${name(w)}`);
    for (const h of have) if (!want.includes(h)) out.push(`Extra ${name(h)}`);
  };
  compare(item.meats, build.meats);
  compare(item.cheeses, build.cheeses);
  compare(order.toppings, build.toppings);
  compare(order.sauces, build.sauces);
  return out;
}

export function newShift(r: Restaurant, seed = Date.now() >>> 0): ShiftState {
  const rng = mulberry32(seed);
  return {
    restaurant: r,
    seed,
    t: 0,
    arrivals: scheduleArrivals(r, rng),
    customers: [],
    orders: {},
    rail: [],
    boards: Array.from({ length: r.shift.boards }, emptyBoard),
    active: 0,
    slicer: null,
    stars: r.shift.startStars,
    stats: { served: 0, perfect: 0, wrong: 0, walkouts: 0, turnedAway: 0, sales: 0, tips: 0 },
    events: [],
    over: null,
    rev: 0,
    rng,
    nextName: Math.floor(rng() * r.customers.names.length),
    nextId: 1,
  };
}

function say(s: ShiftState, kind: ShiftEvent["kind"], text: string) {
  s.events.push({ t: s.t, kind, text });
  if (s.events.length > 30) s.events.shift();
}

function addStars(s: ShiftState, delta: number) {
  s.stars = Math.max(0, Math.min(5, Math.round((s.stars + delta) * 100) / 100));
}

/** Put waiting tickets on free boards; the active board follows if it was empty. */
function fillBoards(s: ShiftState) {
  for (let i = 0; i < s.boards.length && s.rail.length; i++) {
    if (s.boards[i].orderId !== null) continue;
    s.boards[i] = { ...emptyBoard(), orderId: s.rail.shift()! };
    if (s.boards[s.active].orderId === null) s.active = i;
  }
}

function dropOrder(s: ShiftState, orderId: number) {
  s.rail = s.rail.filter((id) => id !== orderId);
  const i = s.boards.findIndex((b) => b.orderId === orderId);
  if (i >= 0) s.boards[i] = emptyBoard();
  if (s.slicer?.orderId === orderId) s.slicer = null;
  delete s.orders[orderId];
}

/** Advance the shift by dt seconds. */
export function tick(s: ShiftState, dt: number) {
  if (s.over) return;
  const r = s.restaurant;
  s.t += dt;

  while (s.arrivals.length && s.arrivals[0] <= s.t) {
    s.arrivals.shift();
    const id = s.nextId++;
    const name = r.customers.names[s.nextName++ % r.customers.names.length];
    if (s.customers.filter((c) => c.phase === "line").length >= r.shift.maxLine) {
      s.stats.turnedAway++;
      addStars(s, -0.25);
      say(s, "bad", `${name} saw the line out the door and left.`);
    } else {
      s.customers.push({ id, name, icon: pick(s.rng, r.customers.icons), phase: "line", patience: r.shift.linePatience, patienceMax: r.shift.linePatience });
    }
    s.rev++;
  }

  for (const c of [...s.customers]) {
    c.patience -= dt;
    if (c.patience > 0) continue;
    s.customers = s.customers.filter((x) => x !== c);
    if (c.phase === "waiting") dropOrder(s, c.id);
    s.stats.walkouts++;
    addStars(s, -0.5);
    say(s, "bad", c.phase === "line" ? `${c.name} got tired of waiting to order and left.` : `${c.name} gave up on their sub and walked out.`);
    fillBoards(s);
    s.rev++;
  }

  if (s.slicer && s.t >= s.slicer.end) {
    const job = s.slicer;
    s.slicer = null;
    const b = s.boards[job.board];
    if (b.orderId === job.orderId) (ingredient(r, job.ingredient).kind === "meat" ? b.meats : b.cheeses).push(job.ingredient);
    s.rev++;
  }

  for (const b of s.boards) {
    if (typeof b.wrap === "number" && s.t >= b.wrap) {
      b.wrap = "done";
      s.rev++;
    }
  }

  if (s.stars < r.shift.failStars) {
    s.over = "sent-home";
    s.rev++;
  } else if (s.t >= r.shift.lengthSec && !s.arrivals.length && !s.customers.length) {
    s.over = "closed";
    s.rev++;
  }
}

// ---- actions (the player's taps) ----

/** Take the order of whoever is at the front of the line. */
export function takeOrder(s: ShiftState): ActionResult {
  const c = s.customers.find((x) => x.phase === "line");
  if (!c) return no("Nobody is waiting to order.");
  const order = makeOrder(s.restaurant, s.rng, c.id);
  s.orders[c.id] = order;
  c.phase = "waiting";
  c.patienceMax = c.patience = s.restaurant.shift.foodPatience + (order.size === "giant" ? 10 : 0);
  s.rail.push(c.id);
  fillBoards(s);
  s.rev++;
  return ok;
}

export function selectBoard(s: ShiftState, i: number): ActionResult {
  if (i < 0 || i >= s.boards.length) return no("No such board.");
  s.active = i;
  s.rev++;
  return ok;
}

/** The active board, if it has an order that can still be built on. */
function buildable(s: ShiftState): Board | string {
  const b = s.boards[s.active];
  if (b.orderId === null) return "No order on this board yet. Take an order first.";
  if (b.wrap !== null) return "That sub is already wrapped.";
  return b;
}

export function addBread(s: ShiftState, bread: string): ActionResult {
  const b = buildable(s);
  if (typeof b === "string") return no(b);
  if (b.bread) return no("This sub already has bread. Toss it to start over.");
  b.bread = bread;
  s.rev++;
  return ok;
}

export function slice(s: ShiftState, id: string): ActionResult {
  const b = buildable(s);
  if (typeof b === "string") return no(b);
  if (s.slicer) return no("The slicer is busy.");
  const kind = ingredient(s.restaurant, id).kind;
  if (kind !== "meat" && kind !== "cheese") return no("Only meat and cheese go on the slicer.");
  if (b.meats.includes(id) || b.cheeses.includes(id)) return no("Already on this sub.");
  const size = s.orders[b.orderId!].size;
  s.slicer = { board: s.active, orderId: b.orderId!, ingredient: id, start: s.t, end: s.t + s.restaurant.shift.sliceSec[size] };
  s.rev++;
  return ok;
}

/** Add or remove a topping or sauce. Needs bread down first. */
export function toggle(s: ShiftState, id: string): ActionResult {
  const b = buildable(s);
  if (typeof b === "string") return no(b);
  if (!b.bread) return no("Bread first!");
  const kind = ingredient(s.restaurant, id).kind;
  if (kind !== "topping" && kind !== "sauce") return no("That isn't a topping.");
  const list = kind === "topping" ? b.toppings : b.sauces;
  const at = list.indexOf(id);
  if (at >= 0) list.splice(at, 1);
  else list.push(id);
  s.rev++;
  return ok;
}

/** One tap for the house style's toppings and sauces. */
export function houseStyle(s: ShiftState): ActionResult {
  const b = buildable(s);
  if (typeof b === "string") return no(b);
  if (!b.bread) return no("Bread first!");
  const hs = s.restaurant.houseStyle;
  b.toppings = [...new Set([...b.toppings, ...hs.toppings])];
  b.sauces = [...new Set([...b.sauces, ...hs.sauces])];
  s.rev++;
  return ok;
}

export function wrap(s: ShiftState): ActionResult {
  const b = buildable(s);
  if (typeof b === "string") return no(b);
  if (!b.bread) return no("There's nothing to wrap yet.");
  if (s.slicer?.board === s.active) return no("Wait for the slicer to finish.");
  b.wrap = s.t + s.restaurant.shift.wrapSec;
  s.rev++;
  return ok;
}

/** Start the active board over (same order). */
export function toss(s: ShiftState): ActionResult {
  const b = s.boards[s.active];
  if (b.orderId === null) return no("Nothing to toss.");
  if (s.slicer?.board === s.active) s.slicer = null;
  Object.assign(b, emptyBuild(), { wrap: null });
  s.rev++;
  return ok;
}

export interface ServeResult {
  mistakes: string[];
  paid: number;
  tip: number;
}

export function serve(s: ShiftState): ActionResult & { result?: ServeResult } {
  const b = s.boards[s.active];
  if (b.orderId === null) return no("No order on this board.");
  if (b.wrap !== "done") return no("Wrap it first.");
  const order = s.orders[b.orderId];
  const c = s.customers.find((x) => x.id === b.orderId)!;
  const mistakes = checkSub(s.restaurant, order, b);
  const paid = menuItem(s.restaurant, order.itemId).price[order.size];
  const happy = c.patience / c.patienceMax;
  const tip = mistakes.length ? 0 : round2(paid * (0.08 + 0.17 * happy));
  s.stats.served++;
  s.stats.sales = round2(s.stats.sales + paid);
  s.stats.tips = round2(s.stats.tips + tip);
  if (mistakes.length) {
    s.stats.wrong++;
    addStars(s, -0.3);
    say(s, "bad", `${c.name}: "${mistakes[0]}${mistakes.length > 1 ? `, and ${mistakes.length - 1} more` : ""}…"`);
  } else {
    s.stats.perfect++;
    addStars(s, happy > 0.5 ? 0.1 : 0.05);
    say(s, "good", `${c.name} loved it! +$${tip.toFixed(2)} tip`);
  }
  s.customers = s.customers.filter((x) => x !== c);
  delete s.orders[order.id];
  s.boards[s.active] = emptyBoard();
  fillBoards(s);
  s.rev++;
  return { ok: true, result: { mistakes, paid, tip } };
}

/** Clock text for time t, e.g. "12:15 PM". */
export function clockText(r: Restaurant, t: number): string {
  const s = r.shift;
  const mins = Math.floor(s.openHour * 60 + (Math.min(t, s.lengthSec) / s.lengthSec) * (s.closeHour - s.openHour) * 60);
  const h24 = Math.floor(mins / 60);
  const h12 = ((h24 + 11) % 12) + 1;
  return `${h12}:${String(mins % 60).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
}

export const survived = (s: ShiftState) => s.over === "closed" && s.stars >= s.restaurant.shift.passStars;
