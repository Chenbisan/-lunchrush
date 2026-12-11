export type Child = Node | string | number | false | null | undefined;
type Attrs = Record<string, string | number | boolean | EventListener | undefined | null>;

/** Tiny hyperscript helper. Strings become text nodes (never parsed as HTML). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/**
 * A game button that fires on press (pointerdown), not release, so taps feel
 * instant and aren't lost when the screen redraws mid-tap. Keyboard Enter/Space
 * still work through click.
 */
export function tapButton(attrs: Attrs, action: () => void, ...children: (Child | Child[])[]): HTMLButtonElement {
  const el = h("button", { type: "button", ...attrs }, ...children);
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    action();
  });
  el.addEventListener("click", (e) => {
    if (e.detail === 0) action();
  });
  return el;
}

export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* private mode, quota, etc. */
    }
  },
};

export const money = (n: number) => `$${n.toFixed(2)}`;

/** A 0–5 star meter (gold fill over grey stars), filled to the exact rating. */
export function starMeter(stars: number): HTMLSpanElement {
  return h("span", { class: "stars", style: `--fill:${(stars / 5).toFixed(3)}`, role: "img", "aria-label": `${stars.toFixed(1)} out of 5 stars` }, "★★★★★");
}
