import { describe, expect, it } from "vitest";
import { menuItem } from "../src/game/engine.ts";
import { caliMikes } from "../src/game/restaurants/caliMikes.ts";
import { CUSTOMER_SPOTS, PLAYER_START, moveCircle, station, stationAt, type StationId } from "../src/game/shop/layout.ts";
import * as S from "../src/game/shop/sim.ts";

const r = caliMikes;

/** Stand at a station (tests teleport; the game walks). */
const goTo = (s: S.ShopState, id: StationId) => (s.player.pos = { ...station(id).spot });

function until(s: S.ShopState, cond: () => boolean, max = 120) {
  for (let i = 0; i < max * 20 && !cond(); i++) S.tick(s, 0.05);
  expect(cond()).toBe(true);
}

const near = (p: { x: number; y: number }, q: { x: number; y: number }, d: number) => Math.hypot(p.x - q.x, p.y - q.y) < d;

/** Open a shop and wait for the first customer to reach the deli case. */
function openWithCustomer(seed = 1) {
  const s = S.newShop(r, seed);
  until(s, () => S.queue(s).some((c) => near(c.pos, CUSTOMER_SPOTS.queue[0], 5)));
  return s;
}

/** Make the ticket's sub correctly, start to finish, and ring it up. */
function makeSub(s: S.ShopState, t: S.Ticket) {
  const item = menuItem(r, t.itemId);
  goTo(s, "breadRack");
  expect(S.grabLoaf(s, t.bread).ok).toBe(true);
  goTo(s, "breadBoard");
  expect(S.cutBread(s, t.size, t.id).ok).toBe(true);
  expect(S.pickUpSub(s, "breadBoard").ok).toBe(true);
  goTo(s, "slicer");
  expect(S.putDownSub(s, "slicer").ok).toBe(true);
  for (const id of [...item.meats, ...item.cheeses]) {
    goTo(s, "deli");
    expect(S.grabLog(s, id).ok).toBe(true);
    goTo(s, "slicer");
    expect(S.rackLog(s, 0).ok).toBe(true);
    expect(S.loadLog(s, 0).ok).toBe(true);
    for (let n = 0; n < S.TUNING.slices[t.size]; n++) expect(S.sliceStroke(s, 0.5).ok).toBe(true);
  }
  expect(S.pickUpSub(s, "slicer").ok).toBe(true);
  goTo(s, "toppings");
  expect(S.putDownSub(s, "toppings").ok).toBe(true);
  const c = S.customerOf(s, t);
  until(s, () => near(c.pos, CUSTOMER_SPOTS.toppings, 100));
  expect(S.askToppings(s).ok).toBe(true);
  expect(t.toppingsKnown).toBe(true);
  for (const x of [...t.toppings, ...t.sauces]) S.toggleTopping(s, x);
  expect(S.pickUpSub(s, "toppings").ok).toBe(true);
  goTo(s, "wrap");
  expect(S.putDownSub(s, "wrap").ok).toBe(true);
  expect(S.wrapSub(s).ok).toBe(true);
  expect(S.pickUpSub(s, "wrap").ok).toBe(true);
  goTo(s, "register");
  until(s, () => near(c.pos, CUSTOMER_SPOTS.register, 120));
  return S.ringUp(s);
}

describe("walking", () => {
  it("can't walk through the counter or the back wall", () => {
    let p = { ...PLAYER_START };
    for (let i = 0; i < 100; i++) p = moveCircle(p, 0, -10);
    expect(p.y).toBeGreaterThan(520);
    for (let i = 0; i < 100; i++) p = moveCircle(p, 0, 10);
    expect(p.y).toBeLessThan(800);
  });

  it("can get out to the dining room through the flap", () => {
    let p = { x: 70, y: 660 };
    for (let i = 0; i < 100; i++) p = moveCircle(p, 0, -10);
    expect(p.y).toBeLessThan(400);
  });

  it("every station's spot is reachable floor and finds that station", () => {
    for (const id of ["deli", "breadBoard", "slicer", "toppings", "wrap", "register", "pickup", "hot", "backStock", "breadRack", "bag"] as StationId[]) {
      const spot = station(id).spot;
      expect(moveCircle(spot, 0, 0)).toEqual(spot);
      expect(stationAt(spot)?.id).toBe(id);
    }
  });
});

describe("a walk-in order", () => {
  it("goes from the deli case to the register and pays", () => {
    const s = openWithCustomer();
    goTo(s, "deli");
    expect(S.takeOrder(s).ok).toBe(true);
    const t = s.tickets[0];
    expect(t.toppingsKnown).toBe(false);
    const res = makeSub(s, t);
    expect(res.ok).toBe(true);
    expect(res.ok && res.mistakes).toEqual([]);
    expect(s.stats.perfect).toBe(1);
    expect(s.cash.tips).toBeGreaterThan(0);
    expect(s.tickets).toHaveLength(0);
  });

  it("you have to be at the station to use it", () => {
    const s = openWithCustomer();
    s.player.pos = { ...PLAYER_START };
    expect(S.takeOrder(s).ok).toBe(false);
    goTo(s, "deli");
    expect(S.grabLoaf(s, "white").ok).toBe(false);
  });

  it("one thing in your hands at a time", () => {
    const s = S.newShop(r, 2);
    goTo(s, "deli");
    expect(S.grabLog(s, "ham").ok).toBe(true);
    expect(S.grabLog(s, "turkey").ok).toBe(false);
    expect(S.returnLog(s).ok).toBe(true);
    expect(s.player.held).toBeNull();
  });

  it("slicing too fast tears the slice", () => {
    const s = openWithCustomer();
    goTo(s, "deli");
    S.takeOrder(s);
    const t = s.tickets[0];
    goTo(s, "breadRack");
    S.grabLoaf(s, t.bread);
    goTo(s, "breadBoard");
    S.cutBread(s, t.size, t.id);
    S.pickUpSub(s, "breadBoard");
    goTo(s, "slicer");
    S.putDownSub(s, "slicer");
    goTo(s, "deli");
    S.grabLog(s, "ham");
    goTo(s, "slicer");
    S.rackLog(s, 0);
    S.loadLog(s, 0);
    expect(S.sliceStroke(s, 0.05)).toMatchObject({ ok: true, torn: true });
    expect(s.subs[t.subId!].slices.ham).toBeUndefined();
    expect(s.stats.wasted).toBe(1);
  });

  it("names what's wrong with a sloppy sub", () => {
    const s = openWithCustomer();
    goTo(s, "deli");
    S.takeOrder(s);
    const t = s.tickets[0];
    const item = menuItem(r, t.itemId);
    const sub: S.Sub = { id: 99, orderId: t.id, bread: t.bread === "white" ? "wheat" : "white", size: t.size, slices: {}, toppings: [], sauces: [], wrapped: true };
    const mistakes = S.checkSub(s, t, sub);
    expect(mistakes[0]).toMatch(/^Wrong bread/);
    for (const id of [...item.meats, ...item.cheeses]) expect(mistakes.some((m) => m.toLowerCase().includes(id === "roastbeef" ? "roast beef" : id))).toBe(true);
  });

  it("customers who wait too long walk out and cost stars", () => {
    const s = openWithCustomer();
    until(s, () => s.stats.walkouts > 0, 200);
    expect(s.stars).toBeLessThan(r.shift.startStars);
  });
});
