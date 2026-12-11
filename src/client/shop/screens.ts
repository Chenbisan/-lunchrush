// Station close-up screens: open with E at a station, worked with the mouse.
// Grey-box: plain DOM, drag interactions kept simple until the art pass.
import { ingredient, menuItem } from "../../game/engine.ts";
import type { StationId } from "../../game/shop/layout.ts";
import * as S from "../../game/shop/sim.ts";
import type { ShopState, Slot, Ticket } from "../../game/shop/sim.ts";
import type { Size } from "../../game/types.ts";
import { h, money, tapButton, type Child } from "../ui/dom.ts";

export interface ScreenCtx {
  s: ShopState;
  act: (fn: () => S.Result) => void;
  /** True while a drag is in progress, so the screen isn't redrawn under the pointer. */
  setDragging: (d: boolean) => void;
}

const btn = (label: Child, fn: () => void, cls = "btn") => tapButton({ class: cls }, fn, label);

function ticketLine(c: ScreenCtx, t: Ticket, showToppings = true): HTMLElement {
  const { s } = c;
  const item = menuItem(s.r, t.itemId);
  const cust = S.customerOf(s, t);
  return h(
    "div",
    { class: "tk" },
    h("b", {}, `#${t.id} ${cust.name}`),
    ` · ${S.sizeName(t.size)} #${item.number} ${item.name} on ${ingredient(s.r, t.bread).name}`,
    showToppings ? h("div", { class: "muted small" }, t.toppingsKnown ? `Toppings: ${S.toppingsText(s, t)}` : "Toppings: ask at the topping counter") : null,
  );
}

/** "Put sub down" / "Pick up sub" for stations that hold one sub. */
function slotControls(c: ScreenCtx, slot: Slot): HTMLElement {
  const { s } = c;
  const id = s.slots[slot];
  const holdingSub = s.player.held?.kind === "sub";
  return h(
    "div",
    { class: "row wrap" },
    id === null && holdingSub ? btn("Put sub down here", () => c.act(() => S.putDownSub(s, slot)), "btn primary") : null,
    id !== null ? btn("Pick up sub", () => c.act(() => S.pickUpSub(s, slot))) : null,
  );
}

function subSummary(c: ScreenCtx, subId: number): HTMLElement {
  const { s } = c;
  const sub = s.subs[subId];
  const t = s.tickets.find((x) => x.id === sub.orderId);
  const need = S.slicesNeeded(sub);
  const sliced = Object.entries(sub.slices).map(([id, n]) => `${ingredient(s.r, id).name} ${n}/${need}`);
  return h(
    "div",
    { class: "sub-card" },
    t ? ticketLine(c, t) : h("b", {}, "Nobody's waiting for this sub (toss it)"),
    h("div", { class: "small" }, `On it: ${S.sizeName(sub.size)} ${ingredient(s.r, sub.bread).name.toLowerCase()}`, sliced.length ? ` · ${sliced.join(", ")}` : "", sub.toppings.length || sub.sauces.length ? ` · ${[...sub.toppings, ...sub.sauces].map((x) => ingredient(s.r, x).name.toLowerCase()).join(", ")}` : "", sub.wrapped ? " · wrapped" : ""),
  );
}

// ---- deli case ----
function deli(c: ScreenCtx): Child[] {
  const { s } = c;
  const front = S.queue(s)[0];
  const logs = s.r.ingredients.filter((i) => i.kind === "meat" || i.kind === "cheese");
  const holdingLog = s.player.held?.kind === "log";
  return [
    h("p", { class: "muted" }, "Customers order here: size and sandwich. Meat and cheese logs live in the case."),
    front ? btn(`Take ${front.name}'s order`, () => c.act(() => S.takeOrder(s)), "btn primary big") : h("p", {}, "Nobody waiting to order."),
    h("h4", {}, "Logs"),
    h("div", { class: "ings" }, logs.map((l) => tapButton({ class: "ing", style: `--c:${l.color}` }, () => c.act(() => S.grabLog(s, l.id)), h("span", { class: "dot" }), l.name))),
    holdingLog ? btn("Put the log back", () => c.act(() => S.returnLog(s))) : null,
  ];
}

// ---- bread rack ----
function breadRack(c: ScreenCtx): Child[] {
  const { s } = c;
  return [
    h("p", { class: "muted" }, "Grab a loaf, then cut it on the bread board."),
    h("div", { class: "ings" }, s.r.ingredients.filter((i) => i.kind === "bread").map((b) => tapButton({ class: "ing", style: `--c:${b.color}` }, () => c.act(() => S.grabLoaf(s, b.id)), b.icon ? h("span", { class: "icon" }, b.icon) : null, `${b.name} loaf`))),
  ];
}

// ---- bread board ----
let chosenTicket: number | null = null;
const CUTS: [Size, number][] = [["mini", 0.35], ["regular", 0.55], ["giant", 1]];

function breadBoard(c: ScreenCtx): Child[] {
  const { s } = c;
  const slot = s.slots.breadBoard;
  if (slot !== null) return [subSummary(c, slot), h("p", { class: "muted" }, "Take it to the slicer next."), slotControls(c, "breadBoard")];
  if (s.player.held?.kind !== "loaf") return [h("p", {}, "Bring a loaf from the bread rack (back wall) to cut it here."), slotControls(c, "breadBoard")];

  const open = s.tickets.filter((t) => t.subId === null);
  if (!open.some((t) => t.id === chosenTicket)) chosenTicket = open[0]?.id ?? null;
  const loaf = s.player.held.bread;
  const board = h(
    "div",
    { class: "loaf-board" },
    h("div", { class: "loaf", style: `--c:${ingredient(s.r, loaf).color}` }),
    CUTS.map(([size, at]) => h("div", { class: "cut-mark", style: `left:${at * 100}%` }, h("span", {}, S.sizeName(size)))),
    h("div", { class: "knife", hidden: true }),
  );
  // Drag the knife down across the loaf at a mark to cut that size.
  let start: { x: number; y: number } | null = null;
  const knife = board.querySelector<HTMLElement>(".knife")!;
  board.addEventListener("pointerdown", (e) => {
    start = { x: e.clientX, y: e.clientY };
    board.setPointerCapture(e.pointerId);
    c.setDragging(true);
    knife.hidden = false;
    knife.style.left = `${e.clientX - board.getBoundingClientRect().left}px`;
    knife.style.height = "0px";
  });
  board.addEventListener("pointermove", (e) => {
    if (!start) return;
    knife.style.height = `${Math.max(0, e.clientY - start.y)}px`;
  });
  board.addEventListener("pointerup", (e) => {
    c.setDragging(false);
    if (!start) return;
    const rect = board.getBoundingClientRect();
    const dy = e.clientY - start.y;
    const fx = (start.x - rect.left) / rect.width;
    start = null;
    knife.hidden = true;
    if (dy < 50) return c.act(() => ({ ok: false, reason: "Drag the knife down across the loaf." }));
    const [size] = CUTS.reduce((best, cur) => (Math.abs(cur[1] - fx) < Math.abs(best[1] - fx) ? cur : best));
    if (chosenTicket === null) return c.act(() => ({ ok: false, reason: "No ticket to cut for. Take an order first." }));
    const id = chosenTicket;
    c.act(() => S.cutBread(s, size, id));
  });

  return [
    h("h4", {}, "Which ticket is this for?"),
    open.length
      ? h("div", { class: "tickets-pick" }, open.map((t) => tapButton({ class: `pick${t.id === chosenTicket ? " on" : ""}` }, () => { chosenTicket = t.id; c.act(() => ({ ok: true })); }, ticketLine(c, t, false))))
      : h("p", {}, "No open tickets. Take an order at the deli case."),
    h("h4", {}, "Drag the knife down across the loaf at the size mark"),
    board,
  ];
}

// ---- slicer ----
function slicer(c: ScreenCtx): Child[] {
  const { s } = c;
  const slot = s.slots.slicer;
  const holdingLog = s.player.held?.kind === "log";
  const rack = s.slicer.rack.map((log, i) =>
    log
      ? h(
          "div",
          { class: "rack-slot", style: `--c:${ingredient(s.r, log).color}` },
          h("b", {}, ingredient(s.r, log).name),
          h("div", { class: "row" }, btn("Load", () => c.act(() => S.loadLog(s, i)), "btn tiny primary"), btn("Take", () => c.act(() => S.unrackLog(s, i)), "btn tiny")),
        )
      : holdingLog
        ? tapButton({ class: "rack-slot empty can" }, () => c.act(() => S.rackLog(s, i)), "Put log here")
        : h("div", { class: "rack-slot empty" }, "empty"),
  );

  const loaded = s.slicer.loaded;
  const track = h("div", { class: "carriage-track" }, h("div", { class: "blade" }), h("div", { class: "carriage", style: loaded ? `--c:${ingredient(s.r, loaded).color}` : "" }, loaded ? ingredient(s.r, loaded).name : "no log"));
  const carriage = track.querySelector<HTMLElement>(".carriage")!;
  // Drag the carriage across the blade and back. Each pass from the far left to the far right is one slice.
  let dragging = false;
  let armedAt: number | null = null;
  const setPos = (p: number) => (carriage.style.left = `${p * 70}%`);
  setPos(0);
  carriage.addEventListener("pointerdown", (e) => {
    dragging = true;
    carriage.setPointerCapture(e.pointerId);
    c.setDragging(true);
  });
  carriage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const r = track.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (e.clientX - r.left - carriage.offsetWidth / 2) / (r.width * 0.7)));
    setPos(p);
    if (p < 0.08) armedAt = performance.now();
    else if (p > 0.92 && armedAt !== null) {
      const secs = (performance.now() - armedAt) / 1000;
      armedAt = null;
      const res = S.sliceStroke(s, secs);
      flash(track, !res.ok ? "miss" : res.torn ? "torn" : "slice");
      if (!res.ok) c.act(() => res);
    }
  });
  const end = () => {
    dragging = false;
    c.setDragging(false);
  };
  carriage.addEventListener("pointerup", end);
  carriage.addEventListener("pointercancel", end);

  return [
    slot !== null ? subSummary(c, slot) : h("p", {}, "No sub under the slicer. Bring one from the bread board."),
    slotControls(c, "slicer"),
    h("h4", {}, "Log rack"),
    h("div", { class: "rack" }, rack),
    h("h4", {}, "Drag the carriage left to right across the blade, then back. Too fast tears the slice."),
    track,
  ];
}

function flash(el: HTMLElement, cls: string) {
  el.classList.remove("slice", "torn", "miss");
  void el.offsetWidth;
  el.classList.add(cls);
}

// ---- toppings ----
function toppings(c: ScreenCtx): Child[] {
  const { s } = c;
  const slot = s.slots.toppings;
  if (slot === null) return [h("p", {}, "Bring a sub here, then ask the customer what they want on it."), slotControls(c, "toppings")];
  const sub = s.subs[slot];
  const t = s.tickets.find((x) => x.id === sub.orderId);
  const on = new Set([...sub.toppings, ...sub.sauces]);
  const ing = (kind: "topping" | "sauce") =>
    s.r.ingredients.filter((i) => i.kind === kind).map((i) => tapButton({ class: `ing${on.has(i.id) ? " on" : ""}`, style: `--c:${i.color}` }, () => c.act(() => S.toggleTopping(s, i.id)), i.icon ? h("span", { class: "icon" }, i.icon) : h("span", { class: "dot" }), i.name));
  return [
    subSummary(c, slot),
    t && !t.toppingsKnown ? btn(`Ask ${S.customerOf(s, t).name} what they want`, () => c.act(() => S.askToppings(s)), "btn primary big") : null,
    h("div", { class: "ings" }, tapButton({ class: "ing house" }, () => c.act(() => S.caliWay(s)), h("span", { class: "icon" }, "🌴"), s.r.houseStyle.name), ing("topping")),
    h("div", { class: "ings" }, ing("sauce")),
    slotControls(c, "toppings"),
  ];
}

// ---- wrap ----
function wrap(c: ScreenCtx): Child[] {
  const { s } = c;
  const slot = s.slots.wrap;
  if (slot === null) return [h("p", {}, "Bring a finished sub here to wrap it."), slotControls(c, "wrap")];
  const sub = s.subs[slot];
  const paper = h("div", { class: "paper" }, "drag the paper up over the sub ↑");
  let startY: number | null = null;
  paper.addEventListener("pointerdown", (e) => {
    startY = e.clientY;
    paper.setPointerCapture(e.pointerId);
    c.setDragging(true);
  });
  paper.addEventListener("pointermove", (e) => {
    if (startY !== null) paper.style.transform = `translateY(${Math.min(0, e.clientY - startY)}px)`;
  });
  paper.addEventListener("pointerup", (e) => {
    c.setDragging(false);
    if (startY === null) return;
    const dy = startY - e.clientY;
    startY = null;
    paper.style.transform = "";
    if (dy > 90) c.act(() => S.wrapSub(s));
  });
  return [subSummary(c, slot), sub.wrapped ? h("p", {}, "Wrapped. Pick it up and take it to the register.") : h("div", { class: "wrap-area" }, paper), slotControls(c, "wrap")];
}

// ---- register ----
function register(c: ScreenCtx): Child[] {
  const { s } = c;
  const held = s.player.held;
  return [
    held?.kind === "sub" ? subSummary(c, held.subId) : h("p", {}, "Bring a wrapped sub here. The customer pays and takes it."),
    held?.kind === "sub" ? btn("Ring up and hand it over", () => c.act(() => S.ringUp(s)), "btn primary big") : null,
    h("p", { class: "muted small" }, `Tip jar: ${money(s.cash.tips)}`),
  ];
}

const SOON: Partial<Record<StationId, string>> = {
  pickup: "Online orders are handed over here. Coming next (issue #9).",
  bag: "Bag and hold online orders here. Coming next (issue #9).",
  hot: "The flat-top grill for cheesesteaks. Coming next (issue #5).",
  backStock: "Chip boxes, RTD cases and cups for refills. Coming next (issue #10).",
};

export function stationScreen(id: StationId, c: ScreenCtx): Child[] {
  switch (id) {
    case "deli":
      return deli(c);
    case "breadRack":
      return breadRack(c);
    case "breadBoard":
      return breadBoard(c);
    case "slicer":
      return slicer(c);
    case "toppings":
      return toppings(c);
    case "wrap":
      return wrap(c);
    case "register":
      return register(c);
    default:
      return [h("p", {}, SOON[id] ?? "Nothing to do here yet.")];
  }
}
