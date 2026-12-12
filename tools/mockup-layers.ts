// Free layout mockup for the layered painted art. Draws the real floor plan from
// src/game/shop/layout.ts in the game's 3/4 camera as flat colour blocks.
//   NODE_PATH=$(npm root -g) node tools/mockup-layers.ts
// Writes docs/mockups/layers-labeled.png (for review) and art/refs/layers-ref.png
// (same picture with no text, used as the image generator's layout reference).
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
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
}

const S = Object.fromEntries(STATIONS.map((s) => [s.id, s]));
const blocks: Block[] = [];
const counter = (r: Rect, top: string, label?: string, h = 40) =>
  blocks.push({ r, h, top, front: shade(top), label });

// The line: one counter body, station tops painted on it.
blocks.push({ r: { x: 10, y: 420, w: 120, h: 100 }, h: 40, top: "#cfc6b8", front: "#a99f90", label: "Flap (lifts)" });
blocks.push({ r: S.deli.rect, h: 70, top: "#dce9f2", front: "#9fb6c6", label: "Deli case (glass, faces guests)", glass: true });
// Counter body is drawn before the station tops that sit on it.
blocks.push({ r: { x: 386, y: 420, w: 844, h: 100 }, h: 38, top: "#efe9de", front: "#bdb3a3", z: 419 });
for (const id of ["breadBoard", "slicer", "toppings", "wrap", "register"] as const) counter(S[id].rect, S[id].color, S[id].label);
// Sneeze guard along the guest side.
blocks.push({ r: { x: 386, y: 420, w: 844, h: 8 }, h: 78, top: "rgba(190,225,240,.55)", front: "rgba(150,200,225,.45)", glass: true });
blocks.push({ r: DECOR.chipRack, h: 56, top: "#f0b44c", front: "#c98a2a", label: "Chip rack (guest side, in front of toppings)" });
blocks.push({ r: DECOR.tipJar, h: 50, top: "#e8f4fa", front: "#b7d4e2" });

// Pick-up leg and fountain.
blocks.push({ r: S.pickup.rect, h: 40, top: "#e9e2d6", front: "#bdb3a3", label: "Pick-up" });
blocks.push({
  r: DECOR.fountain, h: 90, top: "#9aa7b4", front: "#6f7c89", label: "Fountain",
  arrow: { dx: 70, dy: 0, text: "nozzles face the dining room" },
});

// Back wall row (camera side; the bottom wall itself is cut away).
for (const id of ["hot", "backStock", "bag"] as const) counter(S[id].rect, S[id].color, S[id].label);
blocks.push({ r: S.breadRack.rect, h: 120, top: "#d9a35f", front: "#a8763a", label: "Bread rack (tall, pans of loaves)" });
blocks.push({ r: S.trash.rect, h: 44, top: "#5d666f", front: "#7d8790", label: "Trash (set in the counter, by the bags)" });
blocks.push({ r: { x: 1060, y: 820, w: 16, h: 80 }, h: 40, top: "#f3ead8", front: shade("#f3ead8") });
blocks.push({ r: { x: 1138, y: 820, w: 92, h: 80 }, h: 40, top: "#e6dccb", front: shade("#e6dccb") });

// Dining room.
blocks.push({ r: DECOR.rtd, h: 130, top: "#bfe3f3", front: "#8fb9cc", label: "Drinks cooler", arrow: { dx: 0, dy: 60, text: "doors face guests" } });
for (const t of DECOR.tables) {
  blocks.push({ r: t, h: 34, top: "#c8955a", front: "#9a6c3a" });
  const tall = t.h > t.w;
  const chairs: Rect[] = tall
    ? [ { x: t.x - 28, y: t.y + 12, w: 22, h: 26 }, { x: t.x + t.w + 6, y: t.y + 12, w: 22, h: 26 },
        { x: t.x - 28, y: t.y + t.h - 38, w: 22, h: 26 }, { x: t.x + t.w + 6, y: t.y + t.h - 38, w: 22, h: 26 } ]
    : [ { x: t.x + 12, y: t.y - 30, w: 26, h: 22 }, { x: t.x + t.w - 38, y: t.y - 30, w: 26, h: 22 },
        { x: t.x + 12, y: t.y + t.h + 8, w: 26, h: 22 }, { x: t.x + t.w - 38, y: t.y + t.h + 8, w: 26, h: 22 } ];
  for (const c of chairs) if (c.y > WORLD.top) blocks.push({ r: c, h: 24, top: "#8a5f36", front: "#6a4526" });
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

function page(labels: boolean): string {
  return `<!doctype html><html><body style="margin:0;background:#222">
<canvas id="c" width="${WORLD.w}" height="${WORLD.h}"></canvas>
<script>
const K=${K}, W=${WORLD.w}, H=${WORLD.h}, TOP=${WORLD.top}, LABELS=${labels};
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
const items=[...blocks.map(b=>({k:b.z??b.r.y+b.r.h,b})),...people.map(p=>({k:p.y,p}))].sort((a,b)=>a.k-b.k);
for(const it of items){
  if(it.b){const {r,h,top,front,glass}=it.b, lift=h*K;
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
</script></body></html>`;
}

// Playwright is preinstalled globally (not a project dependency): NODE_PATH=$(npm root -g)
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const pg = await browser.newPage({ viewport: { width: WORLD.w, height: WORLD.h }, deviceScaleFactor: 1 });
mkdirSync("art/refs", { recursive: true });
for (const [labels, out] of [[true, "docs/mockups/layers-labeled.png"], [false, "art/refs/layers-ref.png"]] as const) {
  await pg.setContent(page(labels));
  await pg.locator("#c").screenshot({ path: out });
  console.log("wrote", out);
}
await browser.close();
