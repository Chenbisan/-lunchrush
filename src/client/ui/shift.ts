// The shift screen: counter, prep boards and stations. Redraws the layout when
// the engine's `rev` changes; timers and bars update every frame without a redraw.
import * as E from "../../game/engine.ts";
import type { ShiftState } from "../../game/engine.ts";
import type { Ingredient, Restaurant } from "../../game/types.ts";
import { h, money, starMeter, tapButton, type Child } from "./dom.ts";

const SIZE_NAME = { mini: "Mini", regular: "Regular", giant: "Giant" } as const;

export function runShift(app: HTMLElement, restaurant: Restaurant, onDone: (s: ShiftState) => void): () => void {
  const s = E.newShift(restaurant);
  const r = restaurant;
  const byKind = (k: Ingredient["kind"]) => r.ingredients.filter((i) => i.kind === k);
  const name = (id: string) => E.ingredient(r, id).name;

  let paused = false;
  let drawnRev = -1;
  let lastEvent: E.ShiftEvent | undefined;
  let last = performance.now();
  let frame = 0;
  let finished = false;

  const clock = h("span", { class: "clock" });
  const main = h("div", { class: "shift-main" });
  const toasts = h("div", { class: "toasts", "aria-live": "polite" });
  const pauseOverlay = h(
    "div",
    { class: "overlay", hidden: true },
    h("section", { class: "panel center" }, h("h2", {}, "On break"), h("p", { class: "muted" }, "The lunch rush waits for you."), tapButton({ class: "btn primary big" }, () => setPaused(false), "Back to work")),
  );
  const root = h("div", { class: "shift" }, main, toasts, pauseOverlay);
  app.replaceChildren(root);

  function setPaused(p: boolean) {
    if (s.over) return;
    paused = p;
    pauseOverlay.hidden = !p;
    last = performance.now();
  }

  function toast(text: string, kind: E.ShiftEvent["kind"]) {
    const el = h("div", { class: `toast ${kind}` }, text);
    toasts.append(el);
    while (toasts.children.length > 3) toasts.firstElementChild!.remove();
    setTimeout(() => el.remove(), kind === "info" ? 1800 : 3200);
  }

  function act(fn: () => E.ActionResult) {
    if (paused || s.over) return;
    const res = fn();
    if (!res.ok) toast(res.reason, "info");
    draw();
  }

  /** Select board i (if needed), then act on it. */
  const onBoard = (i: number, fn: () => E.ActionResult) => () =>
    act(() => {
      if (s.active !== i) E.selectBoard(s, i);
      return fn();
    });

  // ---- views ----

  function hud(): HTMLElement {
    return h(
      "header",
      { class: "hud" },
      h("span", { class: "brand" }, r.name),
      clock,
      starMeter(s.stars),
      h("span", { class: "cash", title: "Sales + tips" }, money(s.stats.sales + s.stats.tips)),
      h("span", { class: "spacer" }),
      tapButton({ class: "btn small ghost", "aria-label": "Pause", title: "Pause (P)" }, () => setPaused(true), "Pause"),
    );
  }

  const patienceBar = (c: E.Customer) => h("span", { class: "patience", "data-pat": c.id });

  function counter(): HTMLElement {
    const line = s.customers.filter((c) => c.phase === "line");
    const doorsClosed = s.t >= r.shift.lengthSec;
    return h(
      "section",
      { class: "counter" },
      h("h3", {}, "Counter", h("span", { class: "muted small" }, doorsClosed ? " · doors locked, finish up!" : ` · ${line.length} in line`)),
      h(
        "div",
        { class: "line" },
        line.length
          ? line.map((c, i) =>
              h(
                "div",
                { class: `customer${i === 0 ? " front" : ""}` },
                h("span", { class: "face" }, c.icon),
                h("span", { class: "who" }, c.name),
                patienceBar(c),
                i === 0 ? tapButton({ class: "btn tiny primary", title: "Take order (Space)" }, () => act(() => E.takeOrder(s)), "Take order") : null,
              ),
            )
          : h("p", { class: "muted small empty" }, doorsClosed ? "Nobody left in line." : "Nobody in line. Catch your breath!"),
      ),
      s.rail.length
        ? h(
            "div",
            { class: "rail" },
            h("span", { class: "muted small" }, "Tickets waiting:"),
            s.rail.map((id) => {
              const o = s.orders[id];
              const c = s.customers.find((x) => x.id === id)!;
              return h("span", { class: "ticket-chip" }, `#${E.menuItem(r, o.itemId).number} ${SIZE_NAME[o.size]} · ${c.name}`, patienceBar(c));
            }),
          )
        : null,
    );
  }

  function chip(id: string, state: "done" | "todo" | "slicing" | "wrong", label = name(id)): HTMLElement {
    const mark = { done: "✓ ", wrong: "✕ ", slicing: "🔪 ", todo: "" }[state];
    return h("span", { class: `need ${state}`, style: `--c:${E.ingredient(r, id).color}` }, mark + label);
  }

  function subView(b: E.Board): HTMLElement {
    const layer = (id: string, cls: string) => h("span", { class: `layer ${cls}`, style: `--c:${E.ingredient(r, id).color}`, title: name(id) });
    if (!b.bread) return h("div", { class: "sub empty" }, h("span", { class: "muted small" }, "No bread yet"));
    return h(
      "div",
      { class: `sub${b.wrap === "done" ? " wrapped" : ""}` },
      layer(b.bread, "bun top"),
      b.sauces.map((x) => layer(x, "sauce")),
      b.toppings.map((x) => layer(x, "top")),
      b.meats.map((x) => layer(x, "meat")),
      b.cheeses.map((x) => layer(x, "cheese")),
      layer(b.bread, "bun bottom"),
    );
  }

  function boardView(i: number): HTMLElement {
    const b = s.boards[i];
    const active = i === s.active;
    const attrs = { class: `board${active ? " active" : ""}`, "data-board": i };
    if (b.orderId === null) return h("article", attrs, h("h3", {}, `Board ${i + 1}`), h("p", { class: "muted small empty" }, "Free. Take an order to start a sub here."));
    const o = s.orders[b.orderId];
    const c = s.customers.find((x) => x.id === b.orderId)!;
    const item = E.menuItem(r, o.itemId);
    const slicing = s.slicer?.board === i ? s.slicer.ingredient : null;

    const needs: Child[] = [chip(o.bread, b.bread === o.bread ? "done" : "todo", `${name(o.bread)} bread`)];
    if (b.bread && b.bread !== o.bread) needs.push(chip(b.bread, "wrong", `${name(b.bread)} bread`));
    const list = (want: string[], have: string[]) => {
      for (const id of want) needs.push(chip(id, have.includes(id) ? "done" : slicing === id ? "slicing" : "todo"));
      for (const id of have) if (!want.includes(id)) needs.push(chip(id, "wrong"));
    };
    list(item.meats, b.meats);
    list(item.cheeses, b.cheeses);
    list(o.toppings, b.toppings);
    list(o.sauces, b.sauces);

    let actions: Child;
    if (b.wrap === "done") actions = tapButton({ class: "btn secondary", title: "Serve (S)" }, onBoard(i, () => E.serve(s)), `Serve ${c.name}`);
    else if (typeof b.wrap === "number") actions = h("span", { class: "progress", "data-wrap": i }, "Wrapping…");
    else actions = tapButton({ class: "btn", title: "Wrap (W)" }, onBoard(i, () => E.wrap(s)), "Wrap it");

    const el = h(
      "article",
      attrs,
      h("header", { class: "ticket" }, h("span", { class: "face" }, c.icon), h("b", {}, c.name), patienceBar(c), h("span", { class: "board-no" }, `Board ${i + 1}`)),
      h("div", { class: "order-name" }, h("b", {}, `#${item.number} ${item.name}`), ` · ${SIZE_NAME[o.size]}`),
      h("div", { class: "style muted small" }, o.styleLabel ?? "Custom order"),
      h("div", { class: "needs" }, needs),
      subView(b),
      h("footer", { class: "board-actions" }, actions, b.wrap === null ? tapButton({ class: "btn small ghost", title: "Start this sub over" }, onBoard(i, () => E.toss(s)), "Toss") : null),
    );
    el.addEventListener("pointerdown", () => {
      if (s.active !== i) act(() => E.selectBoard(s, i));
    });
    return el;
  }

  function ingredientButton(ing: Ingredient, fn: () => E.ActionResult, extraClass = ""): HTMLButtonElement {
    const b = s.boards[s.active];
    const on = [b.bread, ...b.meats, ...b.cheeses, ...b.toppings, ...b.sauces].includes(ing.id);
    return tapButton({ class: `ing${on ? " on" : ""} ${extraClass}`, style: `--c:${ing.color}` }, () => act(fn), ing.icon ? h("span", { class: "icon" }, ing.icon) : h("span", { class: "dot" }), h("span", {}, ing.name));
  }

  function stations(): HTMLElement {
    const b = s.boards[s.active];
    const ready = b.orderId !== null && b.wrap === null;
    const job = s.slicer;
    return h(
      "section",
      { class: `stations${ready ? "" : " idle"}` },
      h("h3", {}, "Line", h("span", { class: "muted small" }, ` · working on Board ${s.active + 1}`)),
      h("div", { class: "station" }, h("h4", {}, "Bread"), h("div", { class: "ings" }, byKind("bread").map((x) => ingredientButton(x, () => E.addBread(s, x.id))))),
      h(
        "div",
        { class: `station slicer${job ? " busy" : ""}` },
        h("h4", {}, "Slicer", job ? h("span", { class: "progress", "data-slicer": "" }, `${name(job.ingredient)} for Board ${job.board + 1}`) : h("span", { class: "muted small" }, " · ready")),
        h("div", { class: "ings" }, [...byKind("meat"), ...byKind("cheese")].map((x) => ingredientButton(x, () => E.slice(s, x.id)))),
      ),
      h(
        "div",
        { class: "station" },
        h("h4", {}, "Toppings"),
        h(
          "div",
          { class: "ings" },
          tapButton({ class: "ing house", title: `${r.houseStyle.name}: ${[...r.houseStyle.toppings, ...r.houseStyle.sauces].map(name).join(", ")}` }, () => act(() => E.houseStyle(s)), h("span", { class: "icon" }, "🌴"), h("span", {}, r.houseStyle.name)),
          byKind("topping").map((x) => ingredientButton(x, () => E.toggle(s, x.id))),
        ),
      ),
      h("div", { class: "station" }, h("h4", {}, "Sauces & spices"), h("div", { class: "ings" }, byKind("sauce").map((x) => ingredientButton(x, () => E.toggle(s, x.id))))),
    );
  }

  function draw() {
    drawnRev = s.rev;
    main.replaceChildren(
      hud(),
      h("div", { class: "front" }, counter(), h("div", { class: "boards" }, s.boards.map((_, i) => boardView(i)))),
      stations(),
    );
    live();
  }

  /** Per-frame updates that don't need a redraw. */
  function live() {
    clock.textContent = E.clockText(r, s.t);
    for (const el of main.querySelectorAll<HTMLElement>("[data-pat]")) {
      const c = s.customers.find((x) => x.id === Number(el.dataset.pat));
      const p = c ? Math.max(0, c.patience / c.patienceMax) : 0;
      el.style.setProperty("--p", p.toFixed(3));
      el.classList.toggle("low", p < 0.3);
    }
    const sl = main.querySelector<HTMLElement>("[data-slicer]");
    if (sl && s.slicer) sl.style.setProperty("--p", ((s.t - s.slicer.start) / (s.slicer.end - s.slicer.start)).toFixed(3));
    for (const el of main.querySelectorAll<HTMLElement>("[data-wrap]")) {
      const w = s.boards[Number(el.dataset.wrap)].wrap;
      if (typeof w === "number") el.style.setProperty("--p", (1 - (w - s.t) / r.shift.wrapSec).toFixed(3));
    }
  }

  function showEvents() {
    const from = lastEvent ? s.events.indexOf(lastEvent) + 1 : 0;
    for (const e of s.events.slice(from)) toast(e.text, e.kind);
    lastEvent = s.events[s.events.length - 1];
  }

  function loop(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused && !s.over) E.tick(s, dt);
    if (s.events[s.events.length - 1] !== lastEvent) showEvents();
    if (s.rev !== drawnRev) draw();
    else live();
    if (s.over && !finished) {
      finished = true;
      setTimeout(() => onDone(s), 900);
      return;
    }
    frame = requestAnimationFrame(loop);
  }

  function onKey(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "p" || k === "escape") return setPaused(!paused);
    if (k === " ") {
      e.preventDefault();
      act(() => E.takeOrder(s));
    } else if (/^[1-9]$/.test(k) && Number(k) <= s.boards.length) act(() => E.selectBoard(s, Number(k) - 1));
    else if (k === "w") act(() => E.wrap(s));
    else if (k === "s") act(() => E.serve(s));
  }
  const onVisibility = () => {
    if (document.hidden) setPaused(true);
  };

  document.addEventListener("keydown", onKey);
  document.addEventListener("visibilitychange", onVisibility);
  draw();
  frame = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
