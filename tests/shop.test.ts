import { describe, expect, it } from "vitest";
import { makeOrder, menuItem } from "../src/game/engine.ts";
import { caliMikes } from "../src/game/restaurants/caliMikes.ts";
import { CUSTOMER_SPOTS, PLAYER_START, STATIONS, moveCircle, station, facingToward, stationAt, type StationId } from "../src/game/shop/layout.ts";
import * as S from "../src/game/shop/sim.ts";

const r = caliMikes;

/** Stand at a station (tests teleport; the game walks). */
const goTo = (s: S.ShopState, id: StationId) => {
  s.player.pos = { ...station(id).spot };
  s.player.facing = facingToward(s.player.pos, station(id));
};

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

/** Fetch a loaf (or use a leftover already on the board), open it and cut it for the ticket. */
function cutFor(s: S.ShopState, t: S.Ticket, bread: string, size: S.Ticket["size"]) {
  let piece = s.board.find((p) => p.bread === bread && p.inches + 0.01 >= S.TUNING.cutInches[size]);
  if (!piece) {
    goTo(s, "breadRack");
    expect(S.grabLoaf(s, bread).ok).toBe(true);
    goTo(s, "breadBoard");
    expect(S.setLoafDown(s).ok).toBe(true);
    piece = s.board[s.board.length - 1];
  }
  goTo(s, "breadBoard");
  if (!piece.split) {
    expect(S.cutPiece(s, piece.id, size, t.id).ok).toBe(false); // open it lengthwise first
    expect(S.splitPiece(s, piece.id).ok).toBe(true);
  }
  expect(S.cutPiece(s, piece.id, size, t.id).ok).toBe(true);
}

/** Make the ticket's sub correctly, start to finish, and ring it up. */
function makeSub(s: S.ShopState, t: S.Ticket) {
  const item = menuItem(r, t.itemId);
  cutFor(s, t, t.bread, t.size);
  for (const id of [...item.meats, ...item.cheeses]) {
    goTo(s, "deli");
    expect(S.grabLog(s, id).ok).toBe(true);
    goTo(s, "slicer");
    // Loading swaps the log on the carriage back into the rack, so keep the rack clear by returning logs.
    const spot = s.slicer.rack.indexOf(null);
    expect(S.rackLog(s, spot).ok).toBe(true);
    expect(S.loadLog(s, spot).ok).toBe(true);
    if (s.slicer.rack[spot]) {
      expect(S.unrackLog(s, spot).ok).toBe(true);
      goTo(s, "deli");
      expect(S.returnLog(s).ok).toBe(true);
      goTo(s, "slicer");
    }
    for (let n = 0; n < S.TUNING.slices[t.size]; n++) expect(S.sliceStroke(s, 0.5).ok).toBe(true);
    goTo(s, "breadBoard");
    while (s.slicer.tray.length) expect(S.placeSlice(s, 0).ok).toBe(true);
  }
  goTo(s, "breadBoard");
  expect(S.pickUpSub(s, "breadBoard").ok).toBe(true);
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
    for (const st of STATIONS) {
      const spot = st.spot;
      expect(moveCircle(spot, 0, 0), st.id).toEqual(spot);
      expect(stationAt(spot)?.id, st.id).toBe(st.id);
      expect(stationAt(spot, facingToward(spot, st))?.id, st.id).toBe(st.id);
    }
  });

  it("only targets a station you're facing", () => {
    const spot = station("breadRack").spot;
    expect(stationAt(spot, { x: 0, y: 1 })?.id).toBe("breadRack");
    expect(stationAt(spot, { x: 0, y: -1 })).toBeNull();
  });

  it("the chip rack and drinks cooler are reachable from the dining room", () => {
    for (const id of ["chips", "rtd"] as StationId[]) {
      const st = station(id);
      expect(moveCircle(st.spot, 0, 0)).toEqual(st.spot);
      expect(stationAt(st.spot, facingToward(st.spot, st))?.id).toBe(id);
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
    cutFor(s, t, t.bread, t.size);
    goTo(s, "deli");
    S.grabLog(s, "ham");
    goTo(s, "slicer");
    S.rackLog(s, 0);
    S.loadLog(s, 0);
    expect(S.sliceStroke(s, 0.4)).toMatchObject({ ok: true, torn: true });
    expect(s.slicer.tray).toEqual([]);
    expect(s.stats.wasted).toBe(1);
    expect(S.sliceStroke(s, 0.5).ok).toBe(true);
    expect(s.slicer.tray).toEqual(["ham"]);
    expect(s.subs[t.subId!].slices.ham).toBeUndefined(); // not on the bread until you lay it there
  });

  it("names what's wrong with a sloppy sub", () => {
    const s = openWithCustomer();
    goTo(s, "deli");
    S.takeOrder(s);
    const t = s.tickets[0];
    const item = menuItem(r, t.itemId);
    const sub: S.Sub = { id: 99, orderId: t.id, bread: t.bread === "white" ? "wheat" : "white", size: t.size, slices: {}, layout: [], toppings: [], sauces: [], wrapped: true };
    const mistakes = S.checkSub(s, t, sub);
    expect(mistakes[0]).toMatch(/^Wrong bread/);
    for (const id of [...item.meats, ...item.cheeses]) expect(mistakes.some((m) => m.toLowerCase().includes(id === "roastbeef" ? "roast beef" : id))).toBe(true);
  });

  it("leftover bread stays on the board for the next sub (giant = loaf, regular = half, mini = quarter)", () => {
    const s = openWithCustomer(3);
    goTo(s, "deli");
    S.takeOrder(s);
    const t = s.tickets[0];
    goTo(s, "breadRack");
    S.grabLoaf(s, "white");
    goTo(s, "breadBoard");
    S.setLoafDown(s);
    const p = s.board[0];
    S.splitPiece(s, p.id);
    expect(S.cutPiece(s, p.id, "mini", t.id).ok).toBe(true);
    expect(s.board).toEqual([{ ...p, inches: 11.25 }]);
    // the sub on the board has to move along before the next cut
    S.pickUpSub(s, "breadBoard");
    goTo(s, "toppings");
    S.putDownSub(s, "toppings");
    t.subId = null; // pretend it's a second ticket wanting a regular
    goTo(s, "breadBoard");
    expect(S.cutPiece(s, p.id, "giant", t.id).ok).toBe(false);
    expect(S.cutPiece(s, p.id, "regular", t.id).ok).toBe(true);
    expect(s.board).toEqual([{ ...p, inches: 3.75 }]); // one more mini's worth stays on the board
  });

  it("you pick bread by its look, and the customer refuses the wrong one", () => {
    const s = openWithCustomer(4);
    goTo(s, "deli");
    S.takeOrder(s);
    const t = s.tickets[0];
    expect(S.heldText(s)).toBe("empty hands");
    const wrong = s.r.ingredients.find((i) => i.kind === "bread" && i.id !== t.bread)!.id;
    goTo(s, "breadRack");
    S.grabLoaf(s, wrong);
    expect(S.heldText(s)).toBe("a loaf"); // no label to save you
    goTo(s, "breadBoard");
    S.setLoafDown(s);
    t.size = "regular"; // so any bread can be cut for it
    S.splitPiece(s, s.board[0].id);
    S.cutPiece(s, s.board[0].id, "regular", t.id);
    S.pickUpSub(s, "breadBoard");
    goTo(s, "wrap");
    S.putDownSub(s, "wrap");
    S.wrapSub(s);
    S.pickUpSub(s, "wrap");
    goTo(s, "register");
    const c = S.customerOf(s, t);
    until(s, () => Math.hypot(c.pos.x - CUSTOMER_SPOTS.register.x, c.pos.y - CUSTOMER_SPOTS.register.y) < 120);
    const res = S.ringUp(s);
    expect(res).toMatchObject({ ok: true, refused: true });
    expect(s.cash.sales).toBe(0);
    expect(s.stats.refused).toBe(1);
    expect(s.tickets).toContain(t); // still waiting for the remake
    expect(t.subId).toBeNull();
    expect(s.player.held).toBeNull();
  });

  it("slices stay where you lay them on the bread", () => {
    const s = openWithCustomer(6);
    goTo(s, "deli");
    S.takeOrder(s);
    const t = s.tickets[0];
    cutFor(s, t, t.bread, t.size);
    s.slicer.tray = ["turkey", "turkey", "provolone"];
    expect(S.placeSlice(s, 0, 0.1).ok).toBe(true);
    expect(S.placeSlice(s, 1, 1.4).ok).toBe(true); // dropped past the end: clamps to the end
    expect(s.subs[t.subId!].layout).toEqual([{ id: "turkey", at: 0.1 }, { id: "provolone", at: 1 }]);
    expect(s.slicer.tray).toEqual(["turkey"]);
  });

  it("small slips get paid for, without a tip", () => {
    const s = openWithCustomer(5);
    goTo(s, "deli");
    S.takeOrder(s);
    const t = s.tickets[0];
    const item = menuItem(r, t.itemId);
    const sub: S.Sub = { id: 99, orderId: t.id, bread: t.bread, size: t.size, slices: {}, layout: [], toppings: [], sauces: [], wrapped: true };
    for (const id of [...item.meats, ...item.cheeses]) sub.slices[id] = S.TUNING.slices[t.size];
    const review = S.reviewSub(s, t, sub);
    expect(review.length).toBeGreaterThan(0); // toppings and sauces missing
    expect(review.every((m) => !m.major)).toBe(true);
  });

  it("the bread rack holds every bread, shuffled per shift", () => {
    const breads = r.ingredients.filter((i) => i.kind === "bread").map((i) => i.id).sort();
    const a = S.newShop(r, 1).breadTrays;
    expect([...new Set(a)].sort()).toEqual(breads);
    const layouts = new Set([1, 2, 3, 4, 5, 6].map((seed) => S.newShop(r, seed).breadTrays.join()));
    expect(layouts.size).toBeGreaterThan(1);
  });

  it("gluten-free only comes as a regular", () => {
    const s = S.newShop(r, 9);
    for (let i = 0; i < 400; i++) {
      const o = makeOrder(r, s.rng, i);
      if (o.bread === "glutenfree") expect(o.size).toBe("regular");
    }
  });

  it("deli has to go back in the case: one log of each out at a time", () => {
    const s = S.newShop(r, 7);
    goTo(s, "deli");
    expect(S.grabLog(s, "turkey").ok).toBe(true);
    expect(s.logsOut.turkey).toBeDefined();
    goTo(s, "slicer");
    S.rackLog(s, 0);
    goTo(s, "deli");
    expect(S.grabLog(s, "turkey").ok).toBe(false); // it's sitting on the rack
    goTo(s, "slicer");
    S.unrackLog(s, 0);
    goTo(s, "deli");
    expect(S.returnLog(s).ok).toBe(true);
    expect(s.logsOut).toEqual({});
  });

  it("deli left out spoils, can't be used or put back, and has to go in the trash", () => {
    const s = S.newShop(r, 8);
    goTo(s, "deli");
    S.grabLog(s, "ham");
    goTo(s, "slicer");
    S.rackLog(s, 0);
    S.loadLog(s, 0);
    const stars = s.stars;
    for (let i = 0; i < (S.TUNING.logWarnSec + 1) * 20; i++) S.tick(s, 0.05);
    expect(s.events.some((e) => e.kind === "warn" && e.text.includes("ham"))).toBe(true);
    for (let i = 0; i < (S.TUNING.logSpoilSec - S.TUNING.logWarnSec) * 20; i++) S.tick(s, 0.05);
    expect(S.isSpoiled(s, "ham")).toBe(true);
    expect(s.stats.spoiled).toBe(1);
    expect(s.stars).toBeLessThan(stars);
    expect(S.sliceStroke(s, 0.6).ok).toBe(false);
    expect(S.unloadLog(s).ok).toBe(true);
    expect(S.heldText(s)).toBe("spoiled ham log");
    goTo(s, "deli");
    expect(S.returnLog(s).ok).toBe(false); // not back in the case
    expect(S.trash(s).ok).toBe(false); // the trash is by the bag counter
    goTo(s, "trash");
    expect(S.trash(s).ok).toBe(true);
    expect(s.logsOut).toEqual({});
    goTo(s, "deli");
    expect(S.grabLog(s, "ham").ok).toBe(true); // a fresh one
  });

  it("good deli doesn't go in the trash", () => {
    const s = S.newShop(r, 9);
    goTo(s, "deli");
    S.grabLog(s, "swiss");
    goTo(s, "trash");
    expect(S.trash(s).ok).toBe(false);
  });

  it("customers who wait too long walk out and cost stars", () => {
    const s = openWithCustomer();
    until(s, () => s.stats.walkouts > 0, 200);
    expect(s.stars).toBeLessThan(r.shift.startStars);
  });
});
