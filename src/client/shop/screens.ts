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

/** A loaf drawn by its look alone (crust, flecks, wrapper), never its name: telling breads apart is the job. */
const loafEl = (c: ScreenCtx, bread: string, cls = "") => h("div", { class: `loaf-look bread-${bread} ${cls}`, style: `--c:${ingredient(c.s.r, bread).color}` });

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
    h("div", { class: "small on-it" }, "On it: ", loafEl(c, sub.bread, "swatch"), ` ${S.sizeName(sub.size)}`, sliced.length ? ` · ${sliced.join(", ")}` : "", sub.toppings.length || sub.sauces.length ? ` · ${[...sub.toppings, ...sub.sauces].map((x) => ingredient(s.r, x).name.toLowerCase()).join(", ")}` : "", sub.wrapped ? " · wrapped" : ""),
  );
}

// ---- deli case ----
function deli(c: ScreenCtx): Child[] {
  const { s } = c;
  const front = S.readyToOrder(s);
  const coming = S.queue(s)[0];
  const logs = s.r.ingredients.filter((i) => i.kind === "meat" || i.kind === "cheese");
  const holdingLog = s.player.held?.kind === "log";
  return [
    h("p", { class: "muted" }, "Customers order here: size and sandwich. Meat and cheese logs live in the case."),
    front
      ? btn(`Take ${front.name}'s order`, () => c.act(() => S.takeOrder(s)), "btn primary big")
      : h("p", {}, coming ? `${coming.name} is walking up to the case…` : "Nobody waiting to order."),
    h("h4", {}, "Logs"),
    h("div", { class: "ings" }, logs.map((l) => {
      const out = s.logsOut[l.id];
      return tapButton({ class: `ing${out ? " out" : ""}`, style: `--c:${l.color}` }, () => c.act(() => S.grabLog(s, l.id)), h("span", { class: "dot" }), l.name, out ? h("small", {}, out.spoiled ? " spoiled" : " out") : null);
    })),
    holdingLog ? btn("Put the log back in the case", () => c.act(() => S.returnLog(s))) : null,
    h("p", { class: "muted small" }, `Logs left out of the case for ${S.TUNING.logSpoilSec}s spoil and have to go in the trash.`),
  ];
}

// ---- bread rack ----
function breadRack(c: ScreenCtx): Child[] {
  const { s } = c;
  const trays = [...s.breadTrays];
  while (trays.length % 2) trays.push(""); // an empty pan fills out the last shelf
  const holding = s.player.held !== null;
  return [
    h("p", { class: "muted" }, "Click a loaf to grab it. Nothing's labelled: know your breads by their look. Then cut it on the bread board."),
    h(
      "div",
      { class: `bread-rack${holding ? " full-hands" : ""}` },
      trays.map((bread) =>
        h(
          "div",
          { class: "pan" },
          bread
            ? Array.from({ length: 3 }, () => tapButton({ class: "loaf-btn", "aria-label": "Loaf" }, () => c.act(() => S.grabLoaf(s, bread)), loafEl(c, bread)))
            : null,
        ),
      ),
    ),
  ];
}

// ---- bench: bread board + slicer, one screen ----
let chosenTicket: number | null = null;
const SIZES: Size[] = ["mini", "regular", "giant"];
/** A board row is one full loaf long; pieces are drawn to scale inside it. */
const ROW_PAD = 0.03;
const rowFrac = (inches: number) => ROW_PAD + (inches / S.TUNING.loafInches) * (1 - 2 * ROW_PAD);

function ticketPicker(c: ScreenCtx): Child[] {
  const { s } = c;
  const open = s.tickets.filter((t) => t.subId === null);
  if (!open.some((t) => t.id === chosenTicket)) chosenTicket = open[0]?.id ?? null;
  return [
    h("h4", {}, "Cutting for"),
    open.length
      ? h("div", { class: "tickets-pick" }, open.map((t) => tapButton({ class: `pick${t.id === chosenTicket ? " on" : ""}` }, () => { chosenTicket = t.id; c.act(() => ({ ok: true })); }, ticketLine(c, t, false))))
      : h("p", { class: "muted" }, "No open tickets. Take an order at the deli case."),
  ];
}

/** Which loaf or leftover is in the work area (client-side: just what you've picked up to cut). */
let activePiece: number | null = null;

/** Bread drawn to scale in the work area: closed shows the crust; open shows the crumb inside both halves. */
function breadEl(c: ScreenCtx, bread: string, inches: number, open: boolean, cls = ""): HTMLElement {
  return h("div", {
    class: `loaf-look bread-${bread} ${open ? "open-face" : "closed"} ${cls}`,
    style: `--c:${ingredient(c.s.r, bread).color}; width:${(rowFrac(inches) - ROW_PAD) * 100}%`,
  });
}

/** The work area: the sub you're building, or the loaf you're cutting. */
function workArea(c: ScreenCtx): HTMLElement {
  const { s } = c;
  const slot = s.slots.breadBoard;
  if (slot !== null) {
    // The opened sub: drop target for slices off the paper. Slices stay where you lay them.
    const sub = s.subs[slot];
    const bread = breadEl(c, sub.bread, S.TUNING.cutInches[sub.size], true, "sub-bread");
    sub.layout.forEach((l, n) => bread.append(h("span", { class: "slice-chip laid", style: `--c:${ingredient(s.r, l.id).color}; left:${l.at * 100}%; top:${44 + ((n * 37) % 24) - 12}%; --tilt:${(n * 53) % 30 - 15}deg` })));
    return h("div", { class: "work-board sub-target" }, bread);
  }
  const p = s.board.find((x) => x.id === activePiece);
  if (!p) return h("div", { class: "work-board empty" }, h("p", { class: "muted" }, s.board.length ? "Click a piece below to bring it here." : "Set a loaf down here to cut it."));
  if (!p.split) {
    const board = h("div", { class: "work-board split-step" }, breadEl(c, p.bread, p.inches, false), h("div", { class: "split-guide", style: `width:${(rowFrac(p.inches) - ROW_PAD - 0.02) * 100}%` }));
    board.addEventListener("pointerdown", () => c.act(() => S.splitPiece(s, p.id)));
    return board;
  }
  const fits = SIZES.filter((z) => S.TUNING.cutInches[z] <= p.inches + 0.01);
  const board = h(
    "div",
    { class: "work-board cutting" },
    breadEl(c, p.bread, p.inches, true),
    fits.map((z) => h("div", { class: `cut-mark${z === "giant" ? " end" : ""}`, style: `left:${rowFrac(S.TUNING.cutInches[z]) * 100}%` }, h("span", {}, S.sizeName(z)))),
    h("div", { class: "knife", hidden: true }),
  );
  // Drag the knife down through the bread at a size mark.
  const knife = board.querySelector<HTMLElement>(".knife")!;
  let start: { x: number; y: number } | null = null;
  board.addEventListener("pointerdown", (e) => {
    start = { x: e.clientX, y: e.clientY };
    board.setPointerCapture(e.pointerId);
    c.setDragging(true);
    knife.hidden = false;
    knife.style.left = `${e.clientX - board.getBoundingClientRect().left}px`;
    knife.style.height = "0px";
  });
  board.addEventListener("pointermove", (e) => {
    if (start) knife.style.height = `${Math.max(0, e.clientY - start.y)}px`;
  });
  board.addEventListener("pointerup", (e) => {
    c.setDragging(false);
    if (!start) return;
    const r = board.getBoundingClientRect();
    const dy = e.clientY - start.y;
    const fx = (start.x - r.left) / r.width;
    start = null;
    knife.hidden = true;
    if (dy < 60) return c.act(() => ({ ok: false, reason: "Drag the knife down through the bread." }));
    if (!fits.length) return;
    const size = fits.reduce((best, z) => (Math.abs(rowFrac(S.TUNING.cutInches[z]) - fx) < Math.abs(rowFrac(S.TUNING.cutInches[best]) - fx) ? z : best));
    if (chosenTicket === null) return c.act(() => ({ ok: false, reason: "No ticket to cut for. Take an order first." }));
    const id = chosenTicket;
    c.act(() => S.cutPiece(s, p.id, size, id));
  });
  return board;
}

/** Everything else on the board, small: click one to bring it to the work area, or toss it. */
function leftovers(c: ScreenCtx): HTMLElement | null {
  const { s } = c;
  const rest = s.board.filter((p) => p.id !== activePiece || s.slots.breadBoard !== null);
  if (!rest.length) return null;
  return h(
    "div",
    { class: "leftovers" },
    rest.map((p) =>
      h(
        "div",
        { class: "leftover" },
        tapButton(
          { class: "leftover-pick", "aria-label": "Bread on the board" },
          () => {
            if (s.slots.breadBoard !== null) return c.act(() => ({ ok: false, reason: "Move the sub along before cutting more bread." }));
            activePiece = p.id;
            c.act(() => ({ ok: true }));
          },
          h("div", { class: `loaf-look bread-${p.bread} ${p.split ? "open-face" : "closed"} thumb`, style: `--c:${ingredient(s.r, p.bread).color}; width:${p.inches * 9}px` }),
        ),
        tapButton({ class: "btn tiny ghost" }, () => c.act(() => S.tossPiece(s, p.id)), "Toss"),
      ),
    ),
  );
}

function bench(c: ScreenCtx): Child[] {
  const { s } = c;
  const slot = s.slots.breadBoard;
  const holding = s.player.held;
  // Keep a piece in the work area: the one you picked, else the newest.
  if (!s.board.some((p) => p.id === activePiece)) activePiece = s.board.at(-1)?.id ?? null;
  const active = s.board.find((p) => p.id === activePiece);

  // left: bread board
  const steps =
    slot !== null
      ? "Drag slices from the paper onto the bread, spread along it. Then pick it up for toppings."
      : !active
        ? ""
        : !active.split
          ? "Click the loaf to slice it open lengthwise."
          : "Drag the knife down through the bread at Mini (quarter), Regular (half) or Giant (whole loaf).";
  const boardCol: Child[] = [
    h("h3", {}, "Bread board"),
    ...(slot !== null ? [subSummary(c, slot)] : ticketPicker(c)),
    steps ? h("h4", {}, steps) : null,
    workArea(c),
    slotControls(c, "breadBoard"),
    holding?.kind === "loaf"
      ? btn("Set the loaf down on the board", () => c.act(() => { const res = S.setLoafDown(s); if (res.ok) activePiece = s.board.at(-1)!.id; return res; }), "btn primary")
      : null,
    leftovers(c),
    !s.board.length && slot === null && holding?.kind !== "loaf" ? h("p", { class: "muted" }, "No bread on the board. Grab a loaf from the bread rack (back wall).") : null,
  ];

  // right: slicer
  const holdingLog = holding?.kind === "log";
  const rack = s.slicer.rack.map((log, i) =>
    log
      ? h(
          "div",
          { class: `rack-slot${S.isSpoiled(s, log) ? " spoiled" : ""}`, style: `--c:${ingredient(s.r, log).color}` },
          h("b", {}, ingredient(s.r, log).name, S.isSpoiled(s, log) ? " (spoiled)" : ""),
          h("div", { class: "row" }, btn("Load", () => c.act(() => S.loadLog(s, i)), "btn tiny primary"), btn("Take", () => c.act(() => S.unrackLog(s, i)), "btn tiny")),
        )
      : holdingLog
        ? tapButton({ class: "rack-slot empty can" }, () => c.act(() => S.rackLog(s, i)), "Put log here")
        : h("div", { class: "rack-slot empty" }, "empty"),
  );
  const loaded = s.slicer.loaded;
  // Seen from where you stand: the paper on the left, then the blade, then the carriage on its track.
  // Push the carriage forward (up) past the blade, pull it back (down): the slice falls off the left of the blade onto the paper.
  const paper = h("div", { class: "slice-paper" }, s.slicer.tray.map((_, i) => trayChip(c, i)));
  const blade = h("div", { class: "blade" });
  // The log lies on the carriage with its round face against the blade; slices come off that face, same size.
  const carriage = h(
    "div",
    { class: `carriage${S.isSpoiled(s, loaded) ? " spoiled" : ""}`, style: loaded ? `--c:${ingredient(s.r, loaded).color}` : "" },
    h("span", { class: "handle" }),
    loaded ? h("div", { class: "log" }, h("span", { class: "log-face" })) : h("span", { class: "muted small" }, "no log"),
    loaded ? h("span", { class: "log-name" }, `${ingredient(s.r, loaded).name}${S.isSpoiled(s, loaded) ? " (spoiled)" : ""}`) : null,
  );
  const track = h("div", { class: "carriage-track" }, carriage);
  const machine = h("div", { class: "slicer-machine" }, paper, blade, track);
  let dragging = false;
  let pushStart: number | null = null; // when the carriage left the back stop
  let cut: number | null = null; // seconds the forward push took, once it passed the blade
  const setPos = (p: number) => (carriage.style.bottom = `calc(${p} * (100% - ${carriage.offsetHeight || 120}px))`);
  setPos(0);
  carriage.addEventListener("pointerdown", (e) => {
    dragging = true;
    carriage.setPointerCapture(e.pointerId);
    c.setDragging(true);
  });
  carriage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const r = track.getBoundingClientRect();
    const usable = r.height - carriage.offsetHeight;
    const p = Math.max(0, Math.min(1, (r.bottom - e.clientY - carriage.offsetHeight / 2) / usable));
    setPos(p);
    if (p < 0.08) {
      if (cut !== null) {
        // Back at the stop with a cut made: the slice comes off the blade.
        const res = S.sliceStroke(s, cut);
        cut = null;
        if (!res.ok) c.act(() => res);
        else if (res.torn) shred(blade);
        else paper.append(trayChip(c, s.slicer.tray.length - 1, true));
      }
      pushStart = performance.now();
    } else if (p > 0.92 && pushStart !== null && cut === null) {
      cut = (performance.now() - pushStart) / 1000;
      pushStart = null;
      blade.classList.remove("cutting");
      void blade.offsetWidth;
      blade.classList.add("cutting");
    }
  });
  const end = () => {
    dragging = false;
    c.setDragging(false);
  };
  carriage.addEventListener("pointerup", end);
  carriage.addEventListener("pointercancel", end);

  const slicerCol: Child[] = [
    h("h3", {}, "Slicer"),
    h("div", { class: "rack" }, rack),
    h("h4", {}, "Push the carriage forward past the blade and pull it back. Each full stroke drops a slice on the paper. Push too hard and it tears."),
    machine,
    loaded ? btn("Take the log off the carriage", () => c.act(() => S.unloadLog(s)), "btn tiny") : null,
    h("div", { class: "row" }, h("span", { class: "muted small" }, `On the paper: ${s.slicer.tray.length}/${S.TUNING.trayMax}. Drag each slice onto the bread.`), s.slicer.tray.length ? btn("Scrape it into the bin", () => c.act(() => S.clearTray(s)), "btn tiny ghost") : null),
  ];

  return [h("div", { class: "bench" }, h("div", { class: "bench-col" }, boardCol), h("div", { class: "bench-col" }, slicerCol))];
}

/** A slice on the tray. Drag it onto the bread on the board to lay it on. */
function trayChip(c: ScreenCtx, i: number, falling = false): HTMLElement {
  const { s } = c;
  const id = s.slicer.tray[i];
  // Slices pile up on the paper where they fall, overlapping like the real thing.
  const chip = h("span", { class: `slice-chip on-paper${falling ? " falling" : ""}`, style: `--c:${ingredient(s.r, id).color}; --tilt:${(i * 37) % 24 - 12}deg; left:${8 + (i % 4) * 36}px; top:${10 + Math.floor(i / 4) * 84}px` });
  chip.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    c.setDragging(true);
    const ghost = h("span", { class: "slice-chip ghost", style: `--c:${ingredient(s.r, id).color}` });
    document.body.append(ghost);
    const move = (ev: PointerEvent) => {
      ghost.style.left = `${ev.clientX}px`;
      ghost.style.top = `${ev.clientY}px`;
    };
    move(e);
    chip.style.visibility = "hidden";
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      ghost.remove();
      chip.style.visibility = "";
      c.setDragging(false);
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".sub-target");
      const index = [...chip.parentElement!.children].indexOf(chip);
      const bread = over?.querySelector(".sub-bread")?.getBoundingClientRect();
      if (over && bread) c.act(() => S.placeSlice(s, index, (ev.clientX - bread.left) / bread.width));
      else c.act(() => ({ ok: false, reason: s.slots.breadBoard === null ? "Cut the bread first, then lay slices on it." : "Drop the slice on the bread." }));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
  return chip;
}

/** A torn slice: shreds flick off the blade and vanish. */
function shred(blade: HTMLElement) {
  // Lives on <body> so a screen redraw (e.g. letting go of the carriage) doesn't cut it short.
  const r = blade.getBoundingClientRect();
  const bits = h("div", { class: "shreds", style: `left:${r.left}px; top:${r.top}px; width:${r.width}px; height:${r.height}px` }, h("i"), h("i"), h("i"));
  document.body.append(bits);
  setTimeout(() => bits.remove(), 750);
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

// ---- trash (counter next to the bag counter) ----
function trashCan(c: ScreenCtx): Child[] {
  const { s } = c;
  const held = s.player.held;
  return [
    h("p", { class: "muted" }, "Spoiled meat and cheese, ruined subs and spare bread go in here."),
    !held
      ? h("p", {}, "Your hands are empty.")
      : held.kind === "log" && !S.isSpoiled(s, held.ingredient)
        ? h("p", {}, `That ${S.heldText(s)} is still good. Put it back in the deli case.`)
        : btn(`Throw out the ${S.heldText(s)}`, () => c.act(() => S.trash(s)), "btn primary big"),
  ];
}

const SOON: Partial<Record<StationId, string>> = {
  pickup: "Online orders are handed over here. Coming next (issue #9).",
  bag: "Bag and hold online orders here. Coming next (issue #9).",
  hot: "The flat-top grill for cheesesteaks. Coming next (issue #5).",
  backStock: "Chip boxes, RTD cases and cups for refills. Coming next (issue #10).",
  chips: "Guests grab chips here. Restocking it from back stock is coming (issue #10).",
  rtd: "Bottled drinks for guests. Restocking it from back stock is coming (issue #10).",
};

export function stationScreen(id: StationId, c: ScreenCtx): Child[] {
  switch (id) {
    case "deli":
      return deli(c);
    case "breadRack":
      return breadRack(c);
    case "breadBoard":
    case "slicer":
      return bench(c);
    case "toppings":
      return toppings(c);
    case "wrap":
      return wrap(c);
    case "register":
      return register(c);
    case "trash":
      return trashCan(c);
    default:
      return [h("p", {}, SOON[id] ?? "Nothing to do here yet.")];
  }
}
