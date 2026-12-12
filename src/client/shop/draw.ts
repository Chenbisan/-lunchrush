// Grey-box renderer for the shop floor. Plain shapes and labels until the art pass.
import { ingredient } from "../../game/engine.ts";
import { DECOR, PLAYER_RADIUS, STATIONS, WORLD, stationAt, type Rect } from "../../game/shop/layout.ts";
import { SLOTS, isSpoiled, ticketOf, type ShopState } from "../../game/shop/sim.ts";

const INK = "#22303f";

function box(ctx: CanvasRenderingContext2D, r: Rect, fill: string, stroke = INK, lw = 3, radius = 6) {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size = 15, color = INK, align: CanvasTextAlign = "left") {
  ctx.font = `800 ${size}px Nunito, system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x, y);
}

function bubble(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.font = "800 13px Nunito, system-ui, sans-serif";
  const w = ctx.measureText(text).width + 16;
  box(ctx, { x: x - w / 2, y: y - 24, w, h: 22 }, "#fff", INK, 2, 8);
  label(ctx, text, x, y - 8, 13, INK, "center");
}

/** A small sub as seen from above: bun, layers peeking out, stripes when wrapped. */
function miniSub(ctx: CanvasRenderingContext2D, s: ShopState, subId: number, cx: number, cy: number) {
  const sub = s.subs[subId];
  const w = { mini: 40, regular: 56, giant: 80 }[sub.size];
  if (sub.wrapped) {
    box(ctx, { x: cx - w / 2, y: cy - 9, w, h: 18 }, "#fffdf6", INK, 2, 8);
    ctx.strokeStyle = "#d8cbb4";
    ctx.lineWidth = 2;
    for (let x = cx - w / 2 + 6; x < cx + w / 2; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, cy - 7);
      ctx.lineTo(x - 5, cy + 7);
      ctx.stroke();
    }
    return;
  }
  box(ctx, { x: cx - w / 2, y: cy - 9, w, h: 18 }, ingredient(s.r, sub.bread).color, INK, 2, 8);
  const layers = [...Object.keys(sub.slices), ...sub.toppings].slice(0, 6);
  layers.forEach((id, i) => {
    ctx.fillStyle = ingredient(s.r, id).color;
    ctx.fillRect(cx - w / 2 + 4, cy - 5 + i * 2, w - 8, 2);
  });
}

/** Grey-box palette for Yina, from the owner's reference photo (see docs/design.md). */
const YINA = { scrubs: "#7e57c2", shoes: "#f0c6d3", hair: "#2e2433", hairTint: "#8a5fb0", bun: "#4a3a56", skin: "#d9a57e", glasses: "#9a7b6a" };

export function drawShop(ctx: CanvasRenderingContext2D, s: ShopState, key = "F") {
  // floors
  ctx.fillStyle = "#ddd2be";
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.fillStyle = "#d3c6af";
  for (let y = WORLD.top; y < WORLD.h; y += 60) for (let x = 0; x < WORLD.w; x += 60) if (((x + y) / 60) % 2 < 1) ctx.fillRect(x, y, 30, 30);
  box(ctx, DECOR.employeeFloor, "#b7c4cc", INK, 0, 0);

  // walls
  ctx.fillStyle = "#6d6a72";
  ctx.fillRect(0, WORLD.top - 12, WORLD.w, 12);
  ctx.fillRect(WORLD.w - 12, WORLD.top, 12, WORLD.h);
  ctx.fillRect(0, WORLD.h - 12, WORLD.w, 12);
  box(ctx, DECOR.entrance, "#7aa9c9", INK, 3, 0);
  label(ctx, "ENTRANCE", 1560, 100, 14, INK, "right");

  // dining
  for (const t of DECOR.tables) box(ctx, t, "#c9965c");
  box(ctx, DECOR.rtd, "#bfe3f2");
  label(ctx, "RTD cooler", 18, 210, 14);
  box(ctx, DECOR.chipRack, "#f2b8b0", INK, 2, 3);
  label(ctx, "chips", DECOR.chipRack.x + 4, DECOR.chipRack.y - 4, 12);

  // counter, flap, back wall
  box(ctx, { x: 0, y: 420, w: 1312, h: 14 }, "#bfe3f2", INK, 0, 0);
  box(ctx, { x: 130, y: 434, w: 1100, h: 86 }, "#e9e2d6", INK, 3, 0);
  ctx.setLineDash([8, 6]);
  box(ctx, DECOR.flap, "#b7c4cc", INK, 3, 0);
  ctx.setLineDash([]);
  label(ctx, "flap", 22, 482, 14);
  box(ctx, { x: 0, y: 800, w: 1230, h: 100 }, "#8d7b68", INK, 3, 0);
  box(ctx, DECOR.fountain, "#c7ccd4");
  label(ctx, "fountain", 1236, 830, 12);

  // stations
  const near = stationAt(s.player.pos, s.player.facing);
  for (const st of STATIONS) {
    box(ctx, st.rect, st.color, near?.id === st.id ? "#ff7a3d" : INK, near?.id === st.id ? 5 : 3);
    label(ctx, st.label, st.rect.x + 8, st.rect.y + 20, st.rect.w < 120 ? 12 : 15);
  }
  // deli logs
  const logs = s.r.ingredients.filter((i) => i.kind === "meat" || i.kind === "cheese");
  logs.forEach((l, i) => box(ctx, { x: 146 + i * 33, y: 488, w: 28, h: 16 }, l.color, INK, 1.5, 6));
  // slicer blade and loaded log
  ctx.beginPath();
  ctx.arc(566, 486, 20, 0, Math.PI * 2);
  ctx.fillStyle = "#9aa3ae";
  ctx.fill();
  ctx.stroke();
  if (s.slicer.loaded) box(ctx, { x: 522, y: 494, w: 30, h: 14 }, ingredient(s.r, s.slicer.loaded).color, INK, 1.5, 6);
  // tip jar
  box(ctx, DECOR.tipJar, "#dff3ff", INK, 2, 4);
  // bread waiting on the board (left end) and slices on the slicer tray
  const bb = STATIONS.find((x) => x.id === "breadBoard")!.rect;
  s.board.forEach((p, i) => box(ctx, { x: bb.x + 6, y: bb.y + 26 + i * 11, w: 12 + p.inches * 2.6, h: 9 }, ingredient(s.r, p.bread).color, INK, 1.5, 4));
  s.slicer.tray.slice(0, 8).forEach((id, i) => {
    ctx.beginPath();
    ctx.arc(540 + (i % 4) * 11, 500 + Math.floor(i / 4) * 10, 5, 0, Math.PI * 2);
    ctx.fillStyle = ingredient(s.r, id).color;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  });
  // subs sitting on the line
  for (const slot of SLOTS) {
    const id = s.slots[slot];
    if (id === null) continue;
    const st = STATIONS.find((x) => x.id === slot)!;
    miniSub(ctx, s, id, st.rect.x + st.rect.w / 2, st.rect.y + st.rect.h - 14);
  }

  // customers
  for (const c of s.customers) {
    ctx.beginPath();
    ctx.ellipse(c.pos.x, c.pos.y + 22, 20, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgb(0 0 0 / .15)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c.pos.x, c.pos.y, 22, 0, Math.PI * 2);
    ctx.fillStyle = c.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (c.phase === "queue" || c.phase === "line") {
      const p = Math.max(0, c.patience / c.patienceMax);
      ctx.beginPath();
      ctx.arc(c.pos.x, c.pos.y, 28, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = p < 0.3 ? "#e2453c" : "#3aa65a";
      ctx.stroke();
    }
    const t = ticketOf(s, c);
    label(ctx, t ? `${c.name} #${t.id}` : c.name, c.pos.x, c.pos.y + 46, 12, INK, "center");
    if (c.say) bubble(ctx, c.say.text, c.pos.x, c.pos.y - 32);
  }

  // player
  const p = s.player.pos;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 24, 22, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgb(0 0 0 / .2)";
  ctx.fill();
  // Yina (grey-box): charcoal scrubs, pink sneakers, purple-tinted hair in a low bun, round glasses
  for (const dx of [-9, 9]) {
    ctx.beginPath();
    ctx.ellipse(p.x + dx, p.y + 25, 8, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = YINA.shoes;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  box(ctx, { x: p.x - PLAYER_RADIUS, y: p.y - 18, w: PLAYER_RADIUS * 2, h: 40 }, YINA.scrubs, INK, 3, 14);
  ctx.beginPath();
  ctx.moveTo(p.x - 8, p.y - 18);
  ctx.lineTo(p.x, p.y - 8);
  ctx.lineTo(p.x + 8, p.y - 18);
  ctx.strokeStyle = "rgb(255 255 255 / .35)";
  ctx.lineWidth = 2;
  ctx.stroke(); // V-neck
  // head: from behind (facing the counter) you see hair and the bun; otherwise her face
  const back = s.player.facing.y < -0.3;
  const hx = p.x, hy = p.y - 26;
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(hx, hy, 17, 0, Math.PI * 2);
  ctx.fillStyle = back ? YINA.hair : YINA.skin;
  ctx.fill();
  ctx.stroke();
  if (back) {
    ctx.beginPath();
    ctx.arc(hx - 4, hy - 4, 11, Math.PI * 1.0, Math.PI * 1.6);
    ctx.strokeStyle = YINA.hairTint;
    ctx.stroke(); // purple tint
    ctx.beginPath();
    ctx.arc(hx, hy + 6, 7, 0, Math.PI * 2); // low bun
    ctx.fillStyle = YINA.bun;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(hx, hy - 2, 17, Math.PI * 1.08, Math.PI * 1.92);
    ctx.closePath();
    ctx.fillStyle = YINA.hair;
    ctx.fill(); // hair parted over the forehead
    ctx.beginPath();
    ctx.arc(hx - 4, hy - 8, 9, Math.PI * 1.1, Math.PI * 1.6);
    ctx.strokeStyle = YINA.hairTint;
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const dx of [-6, 6]) {
      ctx.beginPath();
      ctx.arc(hx + dx, hy + 2, 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = YINA.glasses;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  // facing nub + what you're holding
  const fx = p.x + s.player.facing.x * 30;
  const fy = p.y + s.player.facing.y * 22;
  const h = s.player.held;
  if (h) {
    const color = h.kind === "loaf" ? ingredient(s.r, h.bread).color : h.kind === "log" ? (isSpoiled(s, h.ingredient) ? "#9fae6a" : ingredient(s.r, h.ingredient).color) : "#fffdf6";
    box(ctx, { x: fx - 16, y: fy - 7, w: 32, h: 14 }, color, INK, 2, 6);
  } else if (!back) {
    ctx.beginPath();
    ctx.arc(fx, fy + (s.player.facing.y < 0 ? 0 : 6), 5, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
  }

  // "press F" prompt
  if (near) bubble(ctx, `${key} · ${near.label}`, near.spot.x, near.spot.y - 52);
}
