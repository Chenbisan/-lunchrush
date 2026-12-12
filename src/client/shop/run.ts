// The walkable shift: canvas floor, HUD with tickets, station screens over the floor.
import { ingredient, menuItem } from "../../game/engine.ts";
import { STATIONS, WORLD, stationAt, type StationId } from "../../game/shop/layout.ts";
import * as S from "../../game/shop/sim.ts";
import type { ShopState } from "../../game/shop/sim.ts";
import type { Restaurant } from "../../game/types.ts";
import { h, money, starMeter, storage, tapButton } from "../ui/dom.ts";
import { drawShop } from "./draw.ts";
import { stationScreen, type ScreenCtx } from "./screens.ts";

const KEY_STORE = "lunchrush.key.action";

/** The key that enters and leaves a station (rebindable, default F). Stored as KeyboardEvent.code. */
export const actionKey = {
  get: (): string => storage.get(KEY_STORE) ?? "KeyF",
  set: (code: string) => storage.set(KEY_STORE, code),
  label: (code?: string): string => (code ?? storage.get(KEY_STORE) ?? "KeyF").replace(/^Key|^Digit/, ""),
};

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};

export function runShop(app: HTMLElement, r: Restaurant, onDone: (s: ShopState) => void): () => void {
  const s = S.newShop(r);
  const down = new Set<string>();
  let open: StationId | null = null;
  let dragging = false;
  let paused = false;
  let rebinding = false;
  let drawnRev = -1;
  let lastEvent: S.ShopEvent | undefined;
  let last = performance.now();
  let frame = 0;
  let finished = false;

  const canvas = h("canvas", { class: "shop-canvas" });
  const ctx = canvas.getContext("2d")!;
  const hud = h("header", { class: "hud shop-hud" });
  const tickets = h("div", { class: "ticket-rail" });
  const panel = h("section", { class: "station-panel", hidden: true });
  const toasts = h("div", { class: "toasts", "aria-live": "polite" });
  const pauseOverlay = h("div", { class: "overlay", hidden: true });
  const stage = h("div", { class: "shop-stage" }, canvas, panel);
  app.replaceChildren(h("div", { class: "shop" }, hud, tickets, stage, toasts, pauseOverlay));

  function toast(text: string, kind: S.ShopEvent["kind"]) {
    const el = h("div", { class: `toast ${kind}` }, text);
    toasts.append(el);
    while (toasts.children.length > 3) toasts.firstElementChild!.remove();
    setTimeout(() => el.remove(), kind === "info" ? 1800 : 3200);
  }

  const act = (fn: () => S.Result) => {
    if (paused || s.over) return;
    const res = fn();
    if (!res.ok) toast(res.reason, "info");
    redraw();
  };

  const screenCtx: ScreenCtx = {
    s,
    act,
    setDragging: (d) => {
      dragging = d;
      if (!d && drawnRev !== s.rev) redraw();
    },
  };

  function enterOrLeave() {
    if (open) return closeStation();
    const st = stationAt(s.player.pos);
    if (!st) return toast("Walk up to a station first.", "info");
    open = st.id;
    redraw();
  }

  function closeStation() {
    open = null;
    dragging = false;
    redraw();
  }

  function setPaused(p: boolean) {
    if (s.over) return;
    paused = p;
    rebinding = false;
    last = performance.now();
    drawPause();
    pauseOverlay.hidden = !p;
  }

  function drawPause() {
    pauseOverlay.replaceChildren(
      h(
        "section",
        { class: "panel center" },
        h("h2", {}, "On break"),
        h("p", { class: "muted" }, "WASD to walk. Mouse to work inside a station."),
        h(
          "p",
          {},
          "Enter / leave a station: ",
          tapButton({ class: "btn small" }, () => {
            rebinding = true;
            drawPause();
          }, rebinding ? "press a key…" : actionKey.label()),
        ),
        tapButton({ class: "btn primary big" }, () => setPaused(false), "Back to work"),
      ),
    );
  }

  // ---- HUD and tickets ----
  function drawHud() {
    hud.replaceChildren(
      h("span", { class: "brand" }, r.name),
      h("span", { class: "clock" }, S.clock(s)),
      starMeter(s.stars),
      h("span", { class: "cash" }, money(s.cash.sales + s.cash.tips)),
      h("span", { class: "hands" }, `Hands: ${S.heldText(s)}`),
      h("span", { class: "spacer" }),
      h("span", { class: "muted-light small" }, `${actionKey.label()}: station · WASD: walk`),
      h("span", { class: "logs-out" }),
      tapButton({ class: "btn small ghost" }, () => setPaused(true), "Pause"),
    );
    tickets.replaceChildren(
      ...(s.tickets.length
        ? s.tickets.map((t) => {
            const c = S.customerOf(s, t);
            const item = menuItem(s.r, t.itemId);
            return h(
              "div",
              { class: "ticket-card" },
              h("b", {}, `#${t.id} ${c.name}`),
              h("div", {}, `${S.sizeName(t.size)} #${item.number} ${item.name}`),
              h("div", { class: "muted" }, `${ingredient(s.r, t.bread).name} · ${t.toppingsKnown ? S.toppingsText(s, t) : "toppings: ask"}`),
              h("span", { class: "patience", "data-pat": c.id }),
            );
          })
        : [h("span", { class: "muted small" }, "No tickets. Customers order at the deli case.")]),
    );
  }

  function drawPanel() {
    if (!open || dragging) return;
    const st = STATIONS.find((x) => x.id === open)!;
    const isBench = open === "breadBoard" || open === "slicer";
    panel.hidden = false;
    panel.classList.toggle("wide", isBench);
    panel.replaceChildren(
      h("header", { class: "panel-head" }, h("h2", {}, isBench ? "Bread board & slicer" : st.label), h("span", { class: "muted small" }, `Hands: ${S.heldText(s)} · ${actionKey.label()} or Esc to step back`)),
      h("div", { class: "panel-body" }, stationScreen(open, screenCtx)),
    );
  }

  function redraw() {
    drawnRev = s.rev;
    drawHud();
    if (open) drawPanel();
    else panel.hidden = true;
  }

  function live() {
    for (const el of tickets.querySelectorAll<HTMLElement>("[data-pat]")) {
      const c = s.customers.find((x) => x.id === Number(el.dataset.pat));
      const p = c ? Math.max(0, c.patience / c.patienceMax) : 0;
      el.style.setProperty("--p", p.toFixed(3));
      el.classList.toggle("low", p < 0.3);
    }
    const clockEl = hud.querySelector(".clock");
    if (clockEl) clockEl.textContent = S.clock(s);
    // Logs out of the deli case, with how long they've been out: they spoil if left too long.
    const outEl = hud.querySelector<HTMLElement>(".logs-out");
    if (outEl) {
      const out = Object.entries(s.logsOut);
      outEl.hidden = !out.length;
      outEl.textContent = out.length
        ? `Out of the case: ${out.map(([id, o]) => `${ingredient(s.r, id).name} ${o.spoiled ? "SPOILED" : `${Math.floor(s.t - o.since)}s`}`).join(" · ")}`
        : "";
      outEl.classList.toggle("warn", out.some(([, o]) => !o.spoiled && s.t - o.since >= S.TUNING.logWarnSec));
      outEl.classList.toggle("bad", out.some(([, o]) => o.spoiled));
    }
  }

  // ---- canvas sizing ----
  function resize() {
    const box = stage.getBoundingClientRect();
    const scale = Math.min(box.width / WORLD.w, box.height / WORLD.h);
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = `${WORLD.w * scale}px`;
    canvas.style.height = `${WORLD.h * scale}px`;
    canvas.width = Math.round(WORLD.w * scale * dpr);
    canvas.height = Math.round(WORLD.h * scale * dpr);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  }

  // ---- loop ----
  function loop(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused && !s.over) {
      let mx = 0;
      let my = 0;
      if (!open) for (const k of down) if (MOVE[k]) [mx, my] = [mx + MOVE[k][0], my + MOVE[k][1]];
      S.tick(s, dt, { x: Math.sign(mx), y: Math.sign(my) });
    }
    if (open && stationAt(s.player.pos)?.id !== open) closeStation();
    if (s.events[s.events.length - 1] !== lastEvent) {
      const from = lastEvent ? s.events.indexOf(lastEvent) + 1 : 0;
      for (const e of s.events.slice(from)) toast(e.text, e.kind);
      lastEvent = s.events[s.events.length - 1];
    }
    if (s.rev !== drawnRev && !dragging) redraw();
    live();
    drawShop(ctx, s, actionKey.label());
    if (s.over && !finished) {
      finished = true;
      setTimeout(() => onDone(s), 900);
      return;
    }
    frame = requestAnimationFrame(loop);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (rebinding) {
      e.preventDefault();
      if (e.code !== "Escape" && !MOVE[e.code]) actionKey.set(e.code);
      rebinding = false;
      drawPause();
      redraw();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "KeyP" || (e.code === "Escape" && !open)) return setPaused(!paused);
    if (paused) return;
    if (e.code === "Escape" && open) return closeStation();
    if (e.code === actionKey.get()) {
      if (!e.repeat) enterOrLeave();
      e.preventDefault();
      return;
    }
    if (MOVE[e.code]) {
      down.add(e.code);
      e.preventDefault();
    }
  }
  const onKeyUp = (e: KeyboardEvent) => down.delete(e.code);
  const onBlur = () => {
    down.clear();
    setPaused(true);
  };
  const onVisibility = () => document.hidden && onBlur();

  // Clicking a station on the floor opens it too, if you're standing at it.
  canvas.addEventListener("pointerdown", (e) => {
    if (open) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * WORLD.w;
    const y = ((e.clientY - rect.top) / rect.height) * WORLD.h;
    const hit = STATIONS.find((st) => x > st.rect.x && x < st.rect.x + st.rect.w && y > st.rect.y && y < st.rect.y + st.rect.h);
    if (hit && stationAt(s.player.pos)?.id === hit.id) enterOrLeave();
  });

  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  // The stage's size depends on the HUD and ticket rail above it, so watch the stage itself.
  const sizer = new ResizeObserver(() => { resize(); redraw(); });
  sizer.observe(stage);
  document.addEventListener("visibilitychange", onVisibility);
  resize();
  redraw();
  frame = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    sizer.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export function renderShopResults(app: HTMLElement, s: ShopState, again: () => void, home: () => void) {
  const ok = s.over === "closed" && s.stars >= s.r.shift.passStars;
  const row = (label: string, value: string) => h("tr", {}, h("th", {}, label), h("td", {}, value));
  app.replaceChildren(
    h(
      "div",
      { class: "title-screen" },
      h(
        "div",
        { class: "title-card results" },
        h("h1", { class: `verdict ${ok ? "win" : "lose"}` }, ok ? "You survived the rush!" : s.over === "sent-home" ? "Sent home early" : "Rough shift"),
        h("div", { class: "big-stars" }, starMeter(s.stars), h("span", {}, s.stars.toFixed(1))),
        h(
          "table",
          { class: "stats" },
          row("Subs served", `${s.stats.served} (${s.stats.perfect} perfect)`),
          row("Refused (remade)", String(s.stats.refused)),
          row("Accepted with slips", String(s.stats.wrong)),
          row("Walkouts", String(s.stats.walkouts)),
          row("Wasted (torn slices, tossed food)", String(s.stats.wasted)),
          row("Deli spoiled (left out of the case)", String(s.stats.spoiled)),
          row("Sales", money(s.cash.sales)),
          row("Tip jar", money(s.cash.tips)),
        ),
        h("div", { class: "row" }, tapButton({ class: "btn primary big" }, again, "Work another shift"), tapButton({ class: "btn ghost big" }, home, "Home")),
      ),
    ),
  );
}
