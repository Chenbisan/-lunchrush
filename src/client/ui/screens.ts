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
            h("li", {}, h("b", {}, "Take the order"), " of whoever's at the front of the line. Their ticket lands on a free board."),
            h("li", {}, h("b", {}, "Bread first,"), " then ", h("b", {}, "slice"), " the meats and cheeses. The slicer does one at a time, so start the next sub while it runs."),
            h("li", {}, h("b", {}, "Toppings and sauces."), " Most people want it ", h("b", {}, "Cali Way"), ": one tap for onion, lettuce, tomato, vinegar, oil and spices. Read the ticket for changes like “no onion”."),
            h("li", {}, h("b", {}, "Wrap it"), " and ", h("b", {}, "serve"), " before their patience runs out."),
          ),
          h("p", { class: "muted small" }, "Walkouts and wrong orders cost stars; happy customers win them back. Finish with 3 stars to survive. Keys: Space take order · 1/2 boards · W wrap · S serve · P pause."),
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
