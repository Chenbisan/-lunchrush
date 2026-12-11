import { describe, expect, it } from "vitest";
import * as E from "../src/game/engine.ts";
import { caliMikes } from "../src/game/restaurants/caliMikes.ts";
import { mulberry32 } from "../src/game/rng.ts";
import { playShift } from "./bot.ts";

const r = caliMikes;

/** Open a shift and fast-forward until the first customer is in line. */
function openWithCustomer(seed = 1) {
  const s = E.newShift(r, seed);
  while (!s.customers.length) E.tick(s, 0.1);
  return s;
}

describe("orders", () => {
  it("only ever asks for things the restaurant has", () => {
    const rng = mulberry32(42);
    const ids = new Set(r.ingredients.map((i) => i.id));
    for (let n = 0; n < 2000; n++) {
      const o = E.makeOrder(r, rng, n);
      const item = E.menuItem(r, o.itemId);
      expect(E.ingredient(r, o.bread).kind).toBe("bread");
      for (const t of o.toppings) expect(E.ingredient(r, t).kind).toBe("topping");
      for (const x of o.sauces) expect(E.ingredient(r, x).kind).toBe("sauce");
      for (const x of [...item.meats, ...item.cheeses, ...item.extras]) expect(ids.has(x)).toBe(true);
      for (const x of item.extras) expect(o.toppings).toContain(x);
      expect(new Set(o.toppings).size).toBe(o.toppings.length);
      expect(o.sauces.length).toBeGreaterThan(0);
    }
  });

  it("labels house-style orders and their changes", () => {
    const rng = mulberry32(7);
    const labels = Array.from({ length: 300 }, (_, n) => E.makeOrder(r, rng, n).styleLabel);
    expect(labels).toContain("Cali Way");
    expect(labels.some((l) => l?.startsWith("Cali Way, no "))).toBe(true);
    expect(labels.some((l) => l?.includes("+ "))).toBe(true);
    expect(labels).toContain(null);
  });

  it("every menu item can be built from the stations", () => {
    for (const item of r.menu) {
      for (const id of [...item.meats, ...item.cheeses]) expect(["meat", "cheese"]).toContain(E.ingredient(r, id).kind);
      for (const id of item.extras) expect(E.ingredient(r, id).kind).toBe("topping");
      expect(item.price.mini).toBeLessThan(item.price.regular);
      expect(item.price.regular).toBeLessThan(item.price.giant);
    }
  });
});

describe("building a sub", () => {
  it("a correct sub is perfect and earns a tip", () => {
    const s = openWithCustomer();
    expect(E.takeOrder(s).ok).toBe(true);
    const b = s.boards[s.active];
    const order = s.orders[b.orderId!];
    const item = E.menuItem(r, order.itemId);
    expect(E.toggle(s, "onion").ok).toBe(false); // bread first
    E.addBread(s, order.bread);
    for (const x of [...item.meats, ...item.cheeses]) {
      expect(E.slice(s, x).ok).toBe(true);
      expect(E.slice(s, x).ok).toBe(false); // slicer busy
      while (s.slicer) E.tick(s, 0.1);
    }
    for (const x of [...order.toppings, ...order.sauces]) E.toggle(s, x);
    expect(E.checkSub(r, order, b)).toEqual([]);
    expect(E.serve(s).ok).toBe(false); // not wrapped
    E.wrap(s);
    while (b.wrap !== "done") E.tick(s, 0.1);
    const res = E.serve(s);
    expect(res.ok && res.result?.mistakes).toEqual([]);
    expect(s.stats.perfect).toBe(1);
    expect(s.stats.tips).toBeGreaterThan(0);
  });

  it("names what's wrong with a bad sub", () => {
    const order = { id: 1, itemId: "northbeach", size: "regular" as const, bread: "rosemary", toppings: ["lettuce"], sauces: ["oil"], styleLabel: null };
    const mistakes = E.checkSub(r, order, { bread: "white", meats: ["ham"], cheeses: ["provolone"], toppings: ["lettuce", "onion"], sauces: ["oil"] });
    expect(mistakes).toEqual(["Wrong bread (wanted rosemary parm)", "Missing salami", "Missing pepperoni", "Extra onion"]);
  });

  it("house style adds its toppings and sauces in one tap", () => {
    const s = openWithCustomer();
    E.takeOrder(s);
    E.addBread(s, "white");
    E.houseStyle(s);
    const b = s.boards[s.active];
    expect(b.toppings.sort()).toEqual([...r.houseStyle.toppings].sort());
    expect(b.sauces.sort()).toEqual([...r.houseStyle.sauces].sort());
  });

  it("toss starts the board over and cancels its slicing", () => {
    const s = openWithCustomer();
    E.takeOrder(s);
    E.addBread(s, "white");
    E.slice(s, "ham");
    E.toss(s);
    expect(s.slicer).toBeNull();
    expect(s.boards[s.active].bread).toBeNull();
    expect(s.boards[s.active].orderId).not.toBeNull();
  });
});

describe("the shift", () => {
  it("has a lunch rush: more customers in the middle than at the edges", () => {
    const s = E.newShift(r, 3);
    const third = r.shift.lengthSec / 3;
    const counts = [0, 1, 2].map((k) => s.arrivals.filter((t) => t >= k * third && t < (k + 1) * third).length);
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts[1]).toBeGreaterThan(counts[2]);
    expect(s.arrivals.length).toBeGreaterThan(14);
    expect(s.arrivals.length).toBeLessThan(40);
  });

  it("customers who wait too long walk out and cost stars", () => {
    const s = openWithCustomer();
    for (let i = 0; i < (r.shift.linePatience + 1) * 10; i++) E.tick(s, 0.1);
    expect(s.stats.walkouts).toBeGreaterThan(0);
    expect(s.stars).toBeLessThan(r.shift.startStars);
  });

  it("doing nothing gets you sent home", () => {
    const s = E.newShift(r, 5);
    while (!s.over) E.tick(s, 0.1);
    expect(s.over).toBe("sent-home");
  });

  it("the clock runs 11 AM to 2 PM", () => {
    expect(E.clockText(r, 0)).toBe("11:00 AM");
    expect(E.clockText(r, r.shift.lengthSec / 3)).toBe("12:00 PM");
    expect(E.clockText(r, r.shift.lengthSec)).toBe("2:00 PM");
  });

  // Solvability: a steady player survives every seed; a slow one struggles.
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("a steady player survives the rush (seed %i)", (seed) => {
    const s = playShift(E.newShift(r, seed), 0.6);
    expect(s.over).toBe("closed");
    expect(E.survived(s)).toBe(true);
    expect(s.stats.wrong).toBe(0);
  });

  it("is not a pushover: a very slow player usually fails", () => {
    const results = [1, 2, 3, 4, 5, 6].map((seed) => E.survived(playShift(E.newShift(r, seed), 2.2)));
    expect(results.filter(Boolean).length).toBeLessThanOrEqual(2);
  });
});
