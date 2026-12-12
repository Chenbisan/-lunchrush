// Free layout mockup for the layered painted art. Draws the real floor plan from
// src/game/shop/layout.ts in the game's 3/4 camera as flat colour blocks.
//   NODE_PATH=$(npm root -g) node tools/mockup-layers.ts
// Writes docs/mockups/layers-labeled.png (for review), docs/mockups/layers-preview.png
// (painted layers that exist dropped into the room), art/refs/layers-ref.png
// (same picture with no text: the generator's layout reference), one text-free
// crop per painted layer in art/refs/layers/, and docs/mockups/layers-sheet.png
// (all layers side by side with captions, for review).
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { STATIONS, DECOR, WORLD, PLAYER_START, CUSTOMER_SPOTS, type Rect } from "../src/game/shop/layout.ts";

/** Height factor: a 1-unit-tall object rises 0.5 units on screen (steep ~60° camera). */
const K = 0.5;

interface Block {
  r: Rect;
  h: number; // height in world units
  top: string;
  front: string;
  label?: string;
  glass?: boolean;
  arrow?: { dx: number; dy: number; text: string };
  /** Sort key override (default: front edge). */
  z?: number;
  /** Which painted layer (one generated image) this block belongs to. */
  group?: string;
  /** Inside a layer: a part the game outlines when Yina faces it. */
  zone?: boolean;
}

const S = Object.fromEntries(STATIONS.map((s) => [s.id, s]));
const blocks: Block[] = [];
let group = "";
const add = (b: Block) => blocks.push({ ...b, group });
const counter = (r: Rect, top: string, label?: string, h = 40) =>
  add({ r, h, top, front: shade(top), label });

// The flap sits at the left end of the deli case and is painted with it.
group = "deli";
add({ r: { x: 10, y: 420, w: 120, h: 100 }, h: 40, top: "#cfc6b8", front: "#a99f90", label: "Flap (lifts)" });
group = "deli";
add({ r: S.deli.rect, h: 70, top: "#dce9f2", front: "#9fb6c6", label: "Deli case (glass, faces guests)", glass: true });
group = "line";
// Counter body is drawn before the station tops that sit on it.
add({ r: { x: 386, y: 420, w: 844, h: 100 }, h: 38, top: "#efe9de", front: "#bdb3a3", z: 419 });
for (const id of ["breadBoard", "slicer", "toppings", "wrap", "register"] as const) add({ r: S[id].rect, h: 40, top: S[id].color, front: shade(S[id].color), label: S[id].label, zone: true });
// Sneeze guard along the guest side.
add({ r: { x: 386, y: 420, w: 844, h: 8 }, h: 78, top: "rgba(190,225,240,.55)", front: "rgba(150,200,225,.45)", glass: true });
group = "chips";
add({ r: DECOR.chipRack, h: 56, top: "#f0b44c", front: "#c98a2a", label: "Chip rack (guest side, in front of toppings)" });
group = "line";
add({ r: DECOR.tipJar, h: 50, top: "#e8f4fa", front: "#b7d4e2" });

// Pick-up leg and fountain.
group = "pickup";
add({ r: S.pickup.rect, h: 40, top: "#e9e2d6", front: "#bdb3a3", label: "Pick-up" });
group = "fountain";
// Counter section, the dispenser on it (working face on its right edge), cups in front.
{
  const f = DECOR.fountain;
  add({ r: f, h: 40, top: "#e9e2d6", front: "#bdb3a3" });
  add({
    r: { x: f.x + 8, y: f.y + 14, w: f.w - 26, h: 66 }, h: 100, top: "#9aa7b4", front: "#6f7c89", label: "Fountain", z: f.y + f.h + 1,
    arrow: { dx: 70, dy: 0, text: "nozzles face the dining room" },
  });
  add({ r: { x: f.x + f.w - 18, y: f.y + 14, w: 12, h: 66 }, h: 40, top: "#5d666f", front: "#4a525a", z: f.y + f.h + 2 }); // drip tray
  add({ r: { x: f.x + 14, y: f.y + 100, w: 26, h: 26 }, h: 70, top: "#f3ead8", front: "#d8ccb4", z: f.y + f.h + 3 }); // cup stack
}

// Back wall row (camera side; the bottom wall itself is cut away).
for (const id of ["hot", "backStock", "bag"] as const) {
  group = id;
  counter(S[id].rect, S[id].color, S[id].label);
}
group = "breadRack";
add({ r: S.breadRack.rect, h: 120, top: "#d9a35f", front: "#a8763a", label: "Bread rack (tall, pans of loaves)" });
group = "trash";
add({ r: S.trash.rect, h: 44, top: "#5d666f", front: "#7d8790", label: "Trash (set in the counter, by the bags)" });
group = "bag";
add({ r: { x: 1060, y: 820, w: 16, h: 80 }, h: 40, top: "#f3ead8", front: shade("#f3ead8") });
group = "trash";
add({ r: { x: 1138, y: 820, w: 92, h: 80 }, h: 40, top: "#e6dccb", front: shade("#e6dccb") });

// Dining room.
group = "rtd";
add({ r: DECOR.rtd, h: 130, top: "#bfe3f3", front: "#8fb9cc", label: "Drinks cooler", arrow: { dx: 0, dy: 60, text: "doors face guests" } });
for (const [i, t] of DECOR.tables.entries()) {
  group = i === 0 ? "tableLong" : i === 1 ? "tableShort" : "";
  add({ r: t, h: 34, top: "#c8955a", front: "#9a6c3a" });
  const tall = t.h > t.w;
  const short = tall && t.h < 120;
  const chairs: Rect[] = short
    ? [ { x: t.x - 28, y: t.y + t.h / 2 - 13, w: 22, h: 26 }, { x: t.x + t.w + 6, y: t.y + t.h / 2 - 13, w: 22, h: 26 } ]
    : tall
    ? [ { x: t.x - 28, y: t.y + 12, w: 22, h: 26 }, { x: t.x + t.w + 6, y: t.y + 12, w: 22, h: 26 },
        { x: t.x - 28, y: t.y + t.h - 38, w: 22, h: 26 }, { x: t.x + t.w + 6, y: t.y + t.h - 38, w: 22, h: 26 } ]
    : [ { x: t.x + 12, y: t.y - 30, w: 26, h: 22 }, { x: t.x + t.w - 38, y: t.y - 30, w: 26, h: 22 },
        { x: t.x + 12, y: t.y + t.h + 8, w: 26, h: 22 }, { x: t.x + t.w - 38, y: t.y + t.h + 8, w: 26, h: 22 } ];
  for (const c of chairs) if (c.y > WORLD.top) add({ r: c, h: 24, top: "#8a5f36", front: "#6a4526" });
}

function shade(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(v * 0.78);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const people = [
  { x: PLAYER_START.x, y: PLAYER_START.y, body: "#7e57c2", head: "#2e2433", label: "Yina (scale)" },
  { x: CUSTOMER_SPOTS.queue[0].x, y: CUSTOMER_SPOTS.queue[0].y, body: "#5aa9a0", head: "#5a3b2a", label: "Guest" },
  { x: CUSTOMER_SPOTS.register.x, y: CUSTOMER_SPOTS.register.y, body: "#e0a43c", head: "#3a2a20" },
];

type Sprites = Record<string, { url: string; box: Rect; k: number }>;

/** Painted layers that exist (art/layers/<group>.png), placed at their blocks' screen bounds. */
function sprites(): Sprites {
  const out: Sprites = {};
  for (const g of new Set(blocks.map((b) => b.group))) {
    const f = `art/layers/${g}.png`;
    if (!g || !existsSync(f)) continue;
    const bs = blocks.filter((b) => b.group === g);
    out[g] = { url: "data:image/png;base64," + readFileSync(f).toString("base64"), box: bounds(bs), k: Math.max(...bs.map((b) => b.z ?? b.r.y + b.r.h)) };
  }
  return out;
}

function page(labels: boolean, art: Sprites = {}): string {
  return `<!doctype html><html><body style="margin:0;background:#222">
<canvas id="c" width="${WORLD.w}" height="${WORLD.h}"></canvas>
<script>(async()=>{
const K=${K}, W=${WORLD.w}, H=${WORLD.h}, TOP=${WORLD.top}, LABELS=${labels};
const art=${JSON.stringify(art)};
for(const a of Object.values(art)){a.img=new Image();a.img.src=a.url;await a.img.decode();}
const blocks=${JSON.stringify(blocks)}, people=${JSON.stringify(people)};
const floor=${JSON.stringify(DECOR.employeeFloor)}, door=${JSON.stringify(DECOR.entrance)};
const c=document.getElementById('c').getContext('2d');
// Floors: guest checker, employee tile.
for(let y=TOP;y<H;y+=40)for(let x=0;x<W;x+=40){c.fillStyle=((x+y)/40)%2?'#efe2c8':'#f8efdc';c.fillRect(x,y,40,40);}
c.fillStyle='#b9c3cc';c.fillRect(floor.x,floor.y,floor.w,H-floor.y);c.fillRect(0,800,1230,H-800);
c.strokeStyle='rgba(0,0,0,.06)';for(let x=0;x<1230;x+=40){c.beginPath();c.moveTo(x,520);c.lineTo(x,H);c.stroke();}
for(let y=520;y<H;y+=40){c.beginPath();c.moveTo(0,y);c.lineTo(1230,y);c.stroke();}
// Walls: back (top) wall face, side walls; bottom wall is cut away.
c.fillStyle='#f1c9b0';c.fillRect(0,0,W,TOP);c.fillStyle='#d9a98f';c.fillRect(0,TOP-10,W,10);
c.fillStyle='#d9a98f';c.fillRect(0,TOP,10,H-TOP);c.fillRect(W-12,TOP,12,H-TOP);
c.fillStyle='#8fc6e0';c.fillRect(door.x-4,door.y,16,door.h);c.fillRect(W-12,380,12,300);
c.setLineDash([10,8]);c.strokeStyle='#333';c.lineWidth=3;c.beginPath();c.moveTo(0,H-2);c.lineTo(W,H-2);c.stroke();c.setLineDash([]);
// Painter's order: by front edge.
const items=[...blocks.filter(b=>!art[b.group]).map(b=>({k:b.z??b.r.y+b.r.h,b})),...Object.values(art).map(a=>({k:a.k,a})),...people.map(p=>({k:p.y,p}))].sort((a,b)=>a.k-b.k);
for(const it of items){
  if(it.a){const a=it.a;c.drawImage(a.img,a.box.x,a.box.y,a.box.w,a.box.h);}
  else if(it.b){const {r,h,top,front,glass}=it.b, lift=h*K;
    c.fillStyle=front;c.fillRect(r.x,r.y+r.h-lift,r.w,lift);
    c.fillStyle=top;c.fillRect(r.x,r.y-lift,r.w,r.h);
    c.strokeStyle=glass?'rgba(60,110,140,.6)':'rgba(40,30,20,.55)';c.lineWidth=2;
    c.strokeRect(r.x,r.y-lift,r.w,r.h);c.strokeRect(r.x,r.y+r.h-lift,r.w,lift);
  } else {const p=it.p;
    c.fillStyle='rgba(0,0,0,.18)';c.beginPath();c.ellipse(p.x,p.y,22,9,0,0,7);c.fill();
    c.fillStyle=p.body;c.fillRect(p.x-16,p.y-62,32,58);
    c.fillStyle='#d9a57e';c.beginPath();c.arc(p.x,p.y-76,16,0,7);c.fill();
    c.fillStyle=p.head;c.beginPath();c.arc(p.x,p.y-82,15,Math.PI,0);c.fill();}
}
if(LABELS){
  c.font='bold 15px system-ui';c.textAlign='center';c.textBaseline='middle';
  const tag=(t,x,y)=>{const w=c.measureText(t).width+12;c.fillStyle='rgba(255,255,255,.92)';c.fillRect(x-w/2,y-11,w,22);
    c.strokeStyle='#333';c.lineWidth=1;c.strokeRect(x-w/2,y-11,w,22);c.fillStyle='#222';c.fillText(t,x,y);};
  for(const b of blocks){
    if(b.arrow){const r=b.r,cx=r.x+r.w/2,cy=r.y+r.h/2-b.h*K;
      c.strokeStyle='#d6336c';c.fillStyle='#d6336c';c.lineWidth=5;c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+b.arrow.dx,cy+b.arrow.dy);c.stroke();
      const a=Math.atan2(b.arrow.dy,b.arrow.dx),ex=cx+b.arrow.dx,ey=cy+b.arrow.dy;
      c.beginPath();c.moveTo(ex+12*Math.cos(a),ey+12*Math.sin(a));c.lineTo(ex+12*Math.cos(a+2.4),ey+12*Math.sin(a+2.4));c.lineTo(ex+12*Math.cos(a-2.4),ey+12*Math.sin(a-2.4));c.fill();
      tag(b.arrow.text,ex+(b.arrow.dx?90:0)+ (b.arrow.dx>0?40:0),ey+(b.arrow.dy?24:-26));}
  }
  for(const b of blocks) if(b.label){const r=b.r;let y=r.y+r.h/2-b.h*K;
    if(b.label.startsWith('Chip'))y=r.y-b.h*K-16;
    if(b.label.startsWith('Deli case'))y=r.y-b.h*K-18;
    if(b.label.startsWith('Trash'))y=r.y-b.h*K-40;
    if(b.label.startsWith('Bag'))y=r.y+r.h/2;
    tag(b.label,r.x+r.w/2-(b.label.startsWith('Trash')?70:0),y);}
  for(const p of people) if(p.label) tag(p.label,p.x+(p.label==='Guest'?-80:0),p.y+(p.label==='Guest'?-40:22));
  tag('Bottom wall cut away (camera side)',1400,H-20);
  tag('Entrance',door.x-50,door.y+door.h/2);
}
document.title="done";})();
</script></body></html>`;
}

/** One generated image each. `glow`: the game outlines it when Yina faces it. */
const LAYERS: { id: string; title: string; note: string; glow: boolean }[] = [
  { id: "deli", title: "Deli case + flap", note: "Glass front faces guests; logs on shelves inside. Lift-up flap at its left end.", glow: true },
  { id: "line", title: "Line counter", note: "Board, slicer, toppings, wrap, register, sneeze guard, tip jar. Each station section (dashed) glows on its own.", glow: true },
  { id: "chips", title: "Chip rack", note: "Thin wire rack on the guest side, in front of the toppings.", glow: true },
  { id: "pickup", title: "Pick-up counter", note: "Plain counter leg down the right side.", glow: true },
  { id: "fountain", title: "Fountain", note: "Built into the end of the pick-up leg; nozzles face the dining room (right).", glow: false },
  { id: "hot", title: "Hot station", note: "Flat-top grill against the back wall.", glow: true },
  { id: "backStock", title: "Back stock", note: "Shelf with chip boxes, drink cases, cups.", glow: true },
  { id: "breadRack", title: "Bread rack", note: "Tall rack of pans with loaves.", glow: true },
  { id: "bag", title: "Bag counter", note: "Counter with bags and held online orders.", glow: true },
  { id: "trash", title: "Trash", note: "Bin set into the counter right of the bag counter.", glow: true },
  { id: "rtd", title: "Drinks cooler", note: "Glass doors face the guests (down).", glow: true },
  { id: "tableLong", title: "Long table + 4 chairs", note: "Reused for the long tables.", glow: false },
  { id: "tableShort", title: "Short table + 2 chairs", note: "Reused for the short tables.", glow: false },
];

/** Screen bounds of a set of blocks (tops are lifted by height). */
function bounds(bs: Block[]): Rect {
  const x0 = Math.min(...bs.map((b) => b.r.x)), x1 = Math.max(...bs.map((b) => b.r.x + b.r.w));
  const y0 = Math.min(...bs.map((b) => b.r.y - b.h * K)), y1 = Math.max(...bs.map((b) => b.r.y + b.r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Draws blocks, translated so `box` starts at (pad, pad). Shared by the crop and sheet pages. */
const DRAW_JS = `function drawBlocks(c,bs,box,pad,zones){
  c.save();c.translate(pad-box.x,pad-box.y);
  bs=[...bs].sort((a,b)=>(a.z??a.r.y+a.r.h)-(b.z??b.r.y+b.r.h));
  for(const b of bs){const {r,h,top,front,glass}=b, lift=h*${K};
    c.fillStyle=front;c.fillRect(r.x,r.y+r.h-lift,r.w,lift);
    c.fillStyle=top;c.fillRect(r.x,r.y-lift,r.w,r.h);
    c.strokeStyle=glass?'rgba(60,110,140,.6)':'rgba(40,30,20,.55)';c.lineWidth=2;
    c.strokeRect(r.x,r.y-lift,r.w,r.h);c.strokeRect(r.x,r.y+r.h-lift,r.w,lift);}
  if(zones)for(const b of bs)if(b.zone){const r=b.r,lift=b.h*${K};c.setLineDash([8,6]);c.strokeStyle='#ff7a3d';c.lineWidth=3;c.strokeRect(r.x-3,r.y-lift-3,r.w+6,r.h+lift+6);c.setLineDash([]);}
  c.restore();}`;

function cropPage(id: string): { html: string; w: number; h: number } {
  const bs = blocks.filter((b) => b.group === id);
  const box = bounds(bs), pad = 16;
  const w = Math.ceil(box.w + pad * 2), h = Math.ceil(box.h + pad * 2);
  return {
    w, h,
    html: `<!doctype html><body style="margin:0;background:transparent"><canvas id="c" width="${w}" height="${h}"></canvas>
<script>${DRAW_JS};drawBlocks(document.getElementById('c').getContext('2d'),${JSON.stringify(bs)},${JSON.stringify(box)},${pad},false)</script>`,
  };
}

function sheetPage(): string {
  const figs = LAYERS.map((l) => {
    const bs = blocks.filter((b) => b.group === l.id);
    const box = bounds(bs), pad = 14;
    const scale = Math.min(1, 560 / (box.w + pad * 2));
    return { ...l, bs, box, pad, scale, w: Math.ceil(box.w + pad * 2), h: Math.ceil(box.h + pad * 2) };
  });
  return `<!doctype html><html><head><style>
body{margin:0;padding:24px;background:#f6f1e7;font:15px system-ui;color:#222;width:1552px}
h1{margin:0 0 4px;font-size:24px} p.sub{margin:0 0 18px;color:#555}
.grid{display:flex;flex-wrap:wrap;gap:16px}
figure{margin:0;background:#fff;border:2px solid #333;border-radius:10px;padding:10px;width:356px;box-sizing:border-box}
figure.wide{width:740px}
.art{background:repeating-conic-gradient(#e9e9e9 0 25%,#fff 0 50%) 0 0/16px 16px;border-radius:6px;display:flex;align-items:center;justify-content:center;min-height:120px}
canvas{max-width:100%;height:auto}
figcaption b{display:block;margin-top:8px} .glow{color:#d4561c;font-weight:700}
small{color:#555}
</style></head><body>
<h1>Painted layers: one image each</h1>
<p class="sub">Exact size, position and facing come from the game's floor plan. <span class="glow">★ glows</span> = outlined in orange when Yina faces it, so you know what the action key opens. Plus one empty-room background (floor, walls, door, windows).</p>
<div class="grid">${figs.map((f, i) => `<figure class="${f.w > 400 ? "wide" : ""}"><div class="art"><canvas id="f${i}" width="${f.w}" height="${f.h}"></canvas></div>
<figcaption><b>${i + 1}. ${f.title} ${f.glow ? '<span class="glow">★ glows</span>' : ""}</b><small>${f.note} · ${Math.round(f.box.w)}×${Math.round(f.box.h)} px in game</small></figcaption></figure>`).join("")}</div>
<script>${DRAW_JS};
const figs=${JSON.stringify(figs.map(({ bs, box, pad }) => ({ bs, box, pad })))};
figs.forEach((f,i)=>drawBlocks(document.getElementById('f'+i).getContext('2d'),f.bs,f.box,f.pad,true));
</script></body></html>`;
}

// Playwright is preinstalled globally (not a project dependency): NODE_PATH=$(npm root -g)
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const pg = await browser.newPage({ viewport: { width: WORLD.w, height: WORLD.h }, deviceScaleFactor: 1 });
mkdirSync("art/refs", { recursive: true });
const art = sprites();
const pages = [[true, "docs/mockups/layers-labeled.png", {}], [false, "art/refs/layers-ref.png", {}]] as [boolean, string, Sprites][];
if (Object.keys(art).length) pages.push([false, "docs/mockups/layers-preview.png", art]);
for (const [labels, out, withArt] of pages) {
  await pg.setContent(page(labels, withArt));
  await pg.waitForFunction(() => document.title === "done");
  await pg.locator("#c").screenshot({ path: out });
  console.log("wrote", out);
}
mkdirSync("art/refs/layers", { recursive: true });
for (const l of LAYERS) {
  const { html, w, h } = cropPage(l.id);
  await pg.setViewportSize({ width: w, height: h });
  await pg.setContent(html);
  await pg.locator("#c").screenshot({ path: `art/refs/layers/${l.id}.png`, omitBackground: true });
}
console.log("wrote art/refs/layers/*.png");
await pg.setViewportSize({ width: 1600, height: 900 });
await pg.setContent(sheetPage());
await pg.screenshot({ path: "docs/mockups/layers-sheet.png", fullPage: true });
console.log("wrote docs/mockups/layers-sheet.png");
await browser.close();
