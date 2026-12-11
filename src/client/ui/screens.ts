// Title and results screens.
import * as E from "../../game/engine.ts";
import type { ShiftState } from "../../game/engine.ts";
import type { Restaurant } from "../../game/types.ts";
import { versionTag } from "./changelog.ts";
import { h, money, starMeter, storage, tapButton } from "./dom.ts";

interface Best {
  stars: number;
  earned: number;
}

const bestKey = (r: Restaurant) => `lunchrush.best.${r.id}`;

function loadBest(r: Restaurant): Best | null {
  try {
    return JSON.parse(storage.get(bestKey(r)) ?? "null") as Best | null;
  } catch {
    return null;
  }
}

/** Saves the result if it's a new best; returns true if it was. */
function saveBest(r: Restaurant, s: ShiftState): boolean {
  if (!E.survived(s)) return false;
  const earned = s.stats.sales + s.stats.tips;
  const best = loadBest(r);
  if (best && (best.stars > s.stars || (best.stars === s.stars && best.earned >= earned))) return false;
  storage.set(bestKey(r), JSON.stringify({ stars: s.stars, earned }));
  return true;
}

export function renderTitle(app: HTMLElement, restaurants: Restaurant[], start: (r: Restaurant) => void) {
  app.replaceChildren(
    h(
      "div",
      { class: "title-screen" },
      h(
        "div",
        { class: "title-card" },
        h("h1", { class: "logo" }, h("span", { class: "logo-a" }, "Lunch"), h("span", { class: "logo-b" }, "Rush")),
        h("p", { class: "tagline" }, "Real restaurants. Real lunch rushes. Can you survive one?"),
        restaurants.map((r) => {
          const best = loadBest(r);
          return h(
            "article",
            { class: "restaurant-card" },
            h("h2", {}, r.name),
            h("p", { class: "muted small" }, r.tagline),
            best ? h("p", { class: "small" }, "Best shift: ", starMeter(best.stars), ` ${money(best.earned)}`) : null,
            tapButton({ class: "btn primary big" }, () => start(r), "Start shift"),
          );
        }),
        h(
          "details",
          { class: "how" },
          h("summary", {}, "How to play"),
          h(
            "ol",
            {},
            h("li", {}, h("b", {}, "WASD"), " to walk. Walk up to a station and press ", h("b", {}, "F"), " to step in (and F or Esc to step back). Inside, use the mouse."),
            h("li", {}, "Customers line up at the ", h("b", {}, "deli case"), ". Take their order: they tell you the size and sandwich."),
            h("li", {}, "Grab a loaf from the ", h("b", {}, "bread rack"), " (back wall), cut it on the ", h("b", {}, "bread board"), " for their ticket."),
            h("li", {}, "Grab the meat and cheese logs from the deli case, rack them on the ", h("b", {}, "slicer"), " and drag the carriage to slice onto the sub."),
            h("li", {}, "At the ", h("b", {}, "topping counter"), ", ask what they want. Most say ", h("b", {}, "Cali Way"), "."),
            h("li", {}, h("b", {}, "Wrap"), " it, carry it to the ", h("b", {}, "register"), ", ring them up and hand it over."),
          ),
          h("p", { class: "muted small" }, "Grey-box prototype: shapes only, no art yet. P pauses; you can change the station key there."),
        ),
      ),
      versionTag(),
    ),
  );
}

export function renderResults(app: HTMLElement, s: ShiftState, again: () => void, home: () => void) {
  const r = s.restaurant;
  const ok = E.survived(s);
  const newBest = saveBest(r, s);
  const st = s.stats;
  const row = (label: string, value: string) => h("tr", {}, h("th", {}, label), h("td", {}, value));
  app.replaceChildren(
    h(
      "div",
      { class: "title-screen" },
      h(
        "div",
        { class: "title-card results" },
        h("h1", { class: `verdict ${ok ? "win" : "lose"}` }, ok ? "You survived the rush!" : s.over === "sent-home" ? "Sent home early" : "Rough shift"),
        h("p", { class: "tagline" }, ok ? `${r.name} thanks you. Same time tomorrow?` : s.over === "sent-home" ? "Too many unhappy customers. The manager took over the line." : `You needed ${r.shift.passStars} stars to survive.`),
        h("div", { class: "big-stars" }, starMeter(s.stars), h("span", {}, s.stars.toFixed(1))),
        newBest ? h("p", { class: "new-best" }, "New best shift!") : null,
        h(
          "table",
          { class: "stats" },
          row("Subs served", `${st.served} (${st.perfect} perfect)`),
          row("Wrong orders", String(st.wrong)),
          row("Walkouts", String(st.walkouts + st.turnedAway)),
          row("Sales", money(st.sales)),
          row("Tips", money(st.tips)),
        ),
        h("div", { class: "row" }, tapButton({ class: "btn primary big" }, again, "Work another shift"), tapButton({ class: "btn ghost big" }, home, "Home")),
      ),
      versionTag(),
    ),
  );
}
