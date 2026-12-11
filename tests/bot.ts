// A scripted player for tests: taps the right thing every `reaction` seconds.
// Used to prove a shift is survivable (and not trivially so).
import * as E from "../src/game/engine.ts";
import type { ShiftState } from "../src/game/engine.ts";

/** The next useful step for a board, or null if it's waiting on something. */
function nextStep(s: ShiftState, i: number): (() => E.ActionResult) | null {
  const b = s.boards[i];
  if (b.orderId === null || b.wrap !== null) return null;
  const order = s.orders[b.orderId];
  const item = E.menuItem(s.restaurant, order.itemId);
  if (!b.bread) return () => E.addBread(s, order.bread);
  const hs = s.restaurant.houseStyle;
  if (order.styleLabel !== null && !hs.sauces.every((x) => b.sauces.includes(x))) return () => E.houseStyle(s);
  const wrongTopping = [...b.toppings, ...b.sauces].find((x) => !order.toppings.includes(x) && !order.sauces.includes(x));
  if (wrongTopping) return () => E.toggle(s, wrongTopping);
  const missing = [...order.toppings, ...order.sauces].find((x) => !b.toppings.includes(x) && !b.sauces.includes(x));
  if (missing) return () => E.toggle(s, missing);
  const toSlice = [...item.meats, ...item.cheeses].find((x) => !b.meats.includes(x) && !b.cheeses.includes(x));
  if (toSlice) {
    if (s.slicer) return null;
    return () => E.slice(s, toSlice);
  }
  if (s.slicer?.board === i) return null;
  return () => E.wrap(s);
}

/** One decision: returns the action to take now, or null to wait. */
export function decide(s: ShiftState): (() => E.ActionResult) | null {
  const done = s.boards.findIndex((b) => b.wrap === "done");
  if (done >= 0) return s.active === done ? () => E.serve(s) : () => E.selectBoard(s, done);

  const line = s.customers.filter((c) => c.phase === "line");
  const freeBoard = s.boards.some((b) => b.orderId === null);
  if (line.length && ((freeBoard && !s.rail.length) || line[0].patience < 8)) return () => E.takeOrder(s);

  // Prefer whichever board needs the slicer next while it's free, then the active board.
  const order = [s.active, ...s.boards.map((_, i) => i).filter((i) => i !== s.active)];
  for (const i of order) {
    const step = nextStep(s, i);
    if (step) return i === s.active ? step : () => E.selectBoard(s, i);
  }
  if (line.length) return () => E.takeOrder(s);
  return null;
}

/** Play a whole shift with one tap every `reaction` seconds. */
export function playShift(s: ShiftState, reaction: number, dt = 0.05) {
  let cooldown = 0;
  let guard = 0;
  while (!s.over && guard++ < 200000) {
    E.tick(s, dt);
    cooldown -= dt;
    if (cooldown > 0) continue;
    const act = decide(s);
    if (act) {
      act();
      cooldown = reaction;
    }
  }
  return s;
}
