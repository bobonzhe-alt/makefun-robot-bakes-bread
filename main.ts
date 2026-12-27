// One Image: A Friendly Robot Trying to Bake Bread
// Pure Node (no dependencies): hand-drawn vector-style scene rasterised
// at 2x supersampling, downsampled, and encoded as a 1024x1024 PNG.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024, H = 1024, SS = 2, SW = W * SS, SH = H * SS;
const buf = new Uint8ClampedArray(SW * SH * 4);

// deterministic rng
let seed = 20261227;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function rr(a, b) { return a + rnd() * (b - a); }

function px(x, y, c, a = 1) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= SW || y >= SH || a <= 0) return;
  const i = (y * SW + x) * 4, ia = 1 - a;
  buf[i] = c[0] * a + buf[i] * ia;
  buf[i + 1] = c[1] * a + buf[i + 1] * ia;
  buf[i + 2] = c[2] * a + buf[i + 2] * ia;
  buf[i + 3] = 255;
}
const C = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function lerpC(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

function rect(x, y, w, h, c, a = 1) {
  for (let j = Math.floor(y * SS); j < (y + h) * SS; j++)
    for (let i = Math.floor(x * SS); i < (x + w) * SS; i++) px(i, j, c, a);
}
function gradRect(x, y, w, h, top, bot) {
  for (let j = 0; j < h * SS; j++) {
    const c = lerpC(top, bot, j / (h * SS));
    for (let i = 0; i < w * SS; i++) px(x * SS + i, y * SS + j, c);
  }
}
function ellipse(cx, cy, rx, ry, c, a = 1) {
  for (let j = Math.floor((cy - ry) * SS); j <= (cy + ry) * SS; j++)
    for (let i = Math.floor((cx - rx) * SS); i <= (cx + rx) * SS; i++) {
      const dx = (i / SS - cx) / rx, dy = (j / SS - cy) / ry;
      if (dx * dx + dy * dy <= 1) px(i, j, c, a);
    }
}
function circle(cx, cy, r, c, a = 1) { ellipse(cx, cy, r, r, c, a); }
function rrect(x, y, w, h, r, c, a = 1) {
  rect(x + r, y, w - 2 * r, h, c, a); rect(x, y + r, w, h - 2 * r, c, a);
  circle(x + r, y + r, r, c, a); circle(x + w - r, y + r, r, c, a);
  circle(x + r, y + h - r, r, c, a); circle(x + w - r, y + h - r, r, c, a);
}
function poly(pts, c, a = 1) {
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  for (let j = Math.floor(minY * SS); j <= maxY * SS; j++)
    for (let i = Math.floor(minX * SS); i <= maxX * SS; i++) {
      const X = i / SS, Y = j / SS; let inside = false;
      for (let k = 0, n = pts.length - 1; k < pts.length; n = k++) {
        const [xi, yi] = pts[k], [xj, yj] = pts[n];
        if ((yi > Y) !== (yj > Y) && X < ((xj - xi) * (Y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) px(i, j, c, a);
    }
}
function line(x1, y1, x2, y2, w, c, a = 1) {
  const steps = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * SS));
  for (let s = 0; s <= steps; s++) circle(x1 + (x2 - x1) * s / steps, y1 + (y2 - y1) * s / steps, w / 2, c, a);
}
function curve(p0, p1, p2, p3, w, c, a = 1) {
  let prev = p0;
  for (let s = 1; s <= 60; s++) {
    const t = s / 60, u = 1 - t;
    const p = [u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0],
               u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1]];
    line(prev[0], prev[1], p[0], p[1], w, c, a); prev = p;
  }
}
function arc(cx, cy, rx, ry, a0, a1, w, c, alpha = 1) {
  let prev = null;
  for (let s = 0; s <= 60; s++) {
    const t = a0 + (a1 - a0) * s / 60;
    const p = [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry];
    if (prev) line(prev[0], prev[1], p[0], p[1], w, c, alpha);
    prev = p;
  }
}
function ellipseStroke(cx, cy, rx, ry, w, c, a = 1) { arc(cx, cy, rx, ry, 0, Math.PI * 2, w, c, a); }
function blob(cx, cy, rx, ry, wobble, phase, c, a = 1) {
  const pts = [];
  for (let s = 0; s < 72; s++) {
    const t = s / 72 * Math.PI * 2;
    const k = 1 + wobble * Math.sin(t * 3 + phase) + wobble * 0.6 * Math.sin(t * 5 + phase * 2);
    pts.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]);
  }
  poly(pts, c, a);
}
function sparkle(cx, cy, r, c, a = 0.9) {
  poly([[cx, cy - r], [cx + r * 0.22, cy - r * 0.22], [cx + r, cy], [cx + r * 0.22, cy + r * 0.22],
        [cx, cy + r], [cx - r * 0.22, cy + r * 0.22], [cx - r, cy], [cx - r * 0.22, cy - r * 0.22]], c, a);
}

// ---------- palette ----------
const cream = C("#fbeed3"), wallBot = C("#f3cf9e"), wood = C("#b9743f"), woodD = C("#8a5128");
const teal = C("#3fa7a0"), tealD = C("#2b7d78"), tealL = C("#8fd8cf"), ink = C("#33302e");
const white = C("#fffaf0"), flour = C("#ffffff"), pink = C("#ff9d9d"), coral = C("#e85d4a");
const crust = C("#d98a3d"), crustD = C("#a85f22"), crustL = C("#f2b96e"), dough = C("#f7dcab");

// ---------- room ----------
gradRect(0, 0, W, 800, cream, wallBot);
// backsplash tiles
for (let ty = 470; ty < 800; ty += 55)
  for (let tx = -20; tx < W; tx += 92) {
    const off = ((ty / 55) | 0) % 2 ? 46 : 0;
    rrect(tx + off + 3, ty + 3, 86, 49, 8, C("#f6dfba"), 0.55);
  }
// floor
gradRect(0, 800, W, 224, C("#c98a52"), C("#9c6536"));
for (let i = 0; i < 9; i++) line(0, 826 + i * 26, W, 818 + i * 28, 3, woodD, 0.35);
for (let i = 0; i < 12; i++) line(i * 96 + 20, 800, i * 78 - 30, 1024, 3, woodD, 0.25);
rect(0, 792, W, 12, woodD, 0.5);
// rug
ellipse(512, 950, 360, 62, C("#c94f42"));
ellipse(512, 950, 322, 50, C("#e8a06a"));
ellipse(512, 950, 282, 40, C("#c94f42"), 0.85);
for (let i = -5; i <= 5; i++) circle(512 + i * 48, 950, 7, cream, 0.8);

// window (morning light), upper left
rrect(58, 62, 252, 318, 26, woodD);
gradRect(76, 80, 216, 282, C("#bfe6f2"), C("#fff0bd"));
circle(238, 150, 40, C("#ffd95e")); circle(238, 150, 56, C("#ffd95e"), 0.35);
ellipse(140, 150, 52, 22, white, 0.95); ellipse(178, 138, 38, 20, white, 0.95);
ellipse(140, 344, 72, 34, C("#9ccb7a")); ellipse(248, 350, 62, 30, C("#7fb85e"));
circle(238, 306, 17, C("#5da653")); rect(234, 316, 8, 22, woodD);
rect(176, 80, 12, 282, woodD); rect(76, 212, 216, 12, woodD);
poly([[58, 62], [128, 62], [104, 250], [58, 300]], coral, 0.95);       // curtain L
poly([[310, 62], [244, 62], [266, 250], [310, 300]], coral, 0.95);     // curtain R
for (let i = 0; i < 4; i++) { circle(84 + i * 8, 120 + i * 42, 6, white, 0.75); circle(284 - i * 8, 120 + i * 42, 6, white, 0.75); }
rrect(44, 372, 280, 22, 10, wood);                                     // sill
rrect(120, 330, 54, 44, 8, C("#c96f4a"));                              // herb pot
for (let i = 0; i < 7; i++) line(147, 334, 116 + i * 10, 292 + (i % 3) * 10, 6, C("#5da653"));
circle(147, 296, 12, C("#6fbf5f")); circle(124, 308, 10, C("#6fbf5f")); circle(170, 308, 10, C("#6fbf5f"));
// sunbeams
poly([[310, 120], [640, 420], [520, 520], [310, 330]], C("#fff3b0"), 0.16);
poly([[310, 260], [760, 560], [640, 640], [310, 390]], C("#fff3b0"), 0.12);

// shelf + jars, upper right
rrect(700, 196, 286, 18, 8, wood); rrect(724, 214, 14, 34, 5, woodD); rrect(948, 214, 14, 34, 5, woodD);
for (const [jx, jc, jh] of [[726, "#e8a06a", 74], [796, "#9ccb7a", 92], [872, "#f2d38a", 66]]) {
  rrect(jx, 196 - jh, 56, jh, 12, C(jc)); rrect(jx + 4, 196 - jh - 14, 48, 18, 7, woodD);
  ellipse(jx + 18, 196 - jh + 26, 9, 20, white, 0.45);
}
rrect(700, 356, 286, 18, 8, wood);
for (const [bx, bc] of [[716, "#3fa7a0"], [782, "#e85d4a"], [848, "#f2b96e"]]) {
  rrect(bx, 300, 52, 56, 10, C(bc)); ellipse(bx + 26, 300, 26, 9, white, 0.85);
}
// wheat in a vase on shelf
rrect(924, 292, 44, 64, 12, C("#7a9cc4"));
for (let i = -2; i <= 2; i++) {
  curve([946, 296], [946 + i * 12, 250], [946 + i * 22, 222], [946 + i * 26, 196], 5, C("#d9a84e"));
  for (let g = 0; g < 5; g++) {
    const gx = 946 + i * 26 + (g % 2 ? 9 : -9), gy = 196 + g * 13;
    ellipse(gx, gy, 8, 14, C("#eec25e"));
  }
}
// hanging utensils
line(664, 70, 664, 150, 5, woodD); ellipse(664, 176, 24, 30, C("#c9ccd1")); ellipse(664, 176, 15, 20, C("#a9adb5"));
line(724, 70, 724, 140, 5, woodD); rrect(706, 140, 36, 58, 14, wood);
line(784, 70, 784, 150, 5, woodD); circle(784, 172, 24, C("#c9ccd1")); circle(784, 172, 7, C("#8f949c"));

// ---------- oven (arched, glowing, door swung open) ----------
ellipse(512, 852, 330, 34, C("#000000"), 0.18);
rrect(636, 430, 330, 372, 36, C("#6e6259"));                          // oven body right
rrect(652, 446, 298, 340, 28, C("#85776a"));
rrect(682, 500, 238, 196, 90, C("#3a2c26"));                          // mouth
ellipse(801, 614, 100, 76, C("#7a3418"));                             // inner glow, kept inside arch
ellipse(801, 640, 82, 50, C("#c65a1e"));
for (let i = 0; i < 5; i++) blob(740 + i * 31, 652 - (i % 2) * 14, 17, 30, 0.25, i, i % 2 ? C("#ff7b2e") : C("#ffb03a"), 0.95);
for (let i = 0; i < 3; i++) line(706, 586 + i * 26, 896, 586 + i * 26, 5, C("#2c211c"), 0.8); // rack bars
arc(801, 598, 119, 98, Math.PI, Math.PI * 2, 14, C("#5d5049"));
for (let i = 0; i < 4; i++) { circle(692 + i * 42, 472, 13, ink); circle(692 + i * 42, 472, 5, C("#c9ccd1")); }
rrect(856, 458, 66, 26, 12, C("#ffd166"));                            // timer light panel
circle(872, 471, 6, coral); circle(894, 471, 6, C("#5da653"));
// open door leaning out
poly([[682, 696], [920, 696], [978, 806], [724, 812]], C("#5d5049"));
poly([[700, 710], [902, 710], [944, 790], [738, 794]], C("#8a7a6c"));
ellipse(832, 752, 62, 26, C("#4a3a32"), 0.9);
line(724, 812, 978, 806, 10, ink, 0.6);
// heat waves from oven
for (const hx of [736, 801, 866])
  curve([hx, 486], [hx - 18, 448], [hx + 18, 420], [hx, 382], 7, white, 0.55);

// counter left with bowl + rolling pin
rrect(28, 690, 300, 26, 10, wood); rrect(48, 716, 26, 92, 8, woodD); rrect(282, 716, 26, 92, 8, woodD);
ellipse(150, 692, 104, 20, C("#000000"), 0.15);
poly([[58, 624], [242, 624], [214, 694], [86, 694]], C("#7a9cc4"));   // mixing bowl
ellipse(150, 624, 92, 20, C("#9dbede"));
blob(150, 612, 74, 30, 0.12, 1.2, dough);                              // dough mound
blob(118, 596, 34, 22, 0.15, 3, C("#fbe9c4"));
for (let i = 0; i < 26; i++) circle(rr(76, 224), rr(580, 630), rr(2, 5), flour, 0.9);
line(196, 606, 268, 540, 13, wood); circle(272, 536, 12, woodD);      // spoon
// rolling pin on counter
line(238, 676, 322, 656, 30, C("#e3b778")); line(222, 680, 244, 674, 13, woodD); line(318, 657, 340, 651, 13, woodD);
ellipse(280, 664, 44, 7, white, 0.5);
// flour sack on floor
poly([[66, 872], [86, 796], [168, 796], [188, 872]], C("#e8d9b8"));
ellipse(127, 798, 44, 14, C("#cbb488")); blob(127, 792, 38, 16, 0.15, 2, flour);
circle(127, 840, 24, C("#d9a84e")); ellipse(127, 840, 10, 17, C("#eec25e")); // wheat emblem (no text)
ellipse(127, 884, 76, 14, flour, 0.75);

// ---------- ROBOT (focal, centre) ----------
const RX = 452; // robot centre x (oven frames the right, window the left)
ellipse(RX, 936, 190, 30, C("#000000"), 0.22);
// legs + big shoes
rrect(RX - 92, 820, 52, 78, 20, tealD); rrect(RX + 40, 820, 52, 78, 20, tealD);
ellipse(RX - 72, 910, 62, 26, coral); ellipse(RX + 78, 910, 62, 26, coral);
ellipse(RX - 72, 900, 58, 20, C("#f2765f")); ellipse(RX + 78, 900, 58, 20, C("#f2765f"));
ellipse(RX - 72, 930, 60, 9, C("#f7ecd6")); ellipse(RX + 78, 930, 60, 9, C("#f7ecd6"));
// body
rrect(RX - 142, 560, 284, 288, 74, teal);
rrect(RX - 142, 560, 284, 288, 74, tealL, 0.0);
ellipse(RX - 84, 650, 44, 96, tealL, 0.55);                           // body sheen
ellipse(RX + 104, 760, 40, 80, tealD, 0.45);                          // body shade
// chest lights peeking between tray and apron
for (let i = 0; i < 3; i++) circle(RX - 34 + i * 34, 668, 8, [C("#ffd166"), C("#5da653"), C("#7a9cc4")][i]);
// apron (flour-dusted) over lower body, below the tray
poly([[RX - 104, 682], [RX + 104, 682], [RX + 126, 846], [RX - 126, 846]], white, 0.97);
poly([[RX - 104, 682], [RX + 104, 682], [RX + 108, 714], [RX - 108, 714]], C("#f3e2c8"));
line(RX - 104, 684, RX - 146, 600, 14, white); line(RX + 104, 684, RX + 146, 600, 14, white); // apron straps
// stitched heart on apron chest
circle(RX - 15, 742, 15, coral); circle(RX + 15, 742, 15, coral);
poly([[RX - 28, 748], [RX + 28, 748], [RX, 788]], coral);
circle(RX - 10, 738, 5, white, 0.9);
// floury handprint beside the heart (warm tan so it reads on the white apron)
ellipse(RX + 66, 756, 17, 20, C("#ecd9b4"), 0.95);
for (let f = 0; f < 4; f++) ellipse(RX + 50 + f * 11, 730 - (f % 2) * 4, 5, 11, C("#ecd9b4"), 0.95);
rrect(RX - 52, 792, 104, 44, 12, C("#f7ecd6"));                       // pocket
line(RX - 52, 806, RX + 52, 806, 5, C("#dcc39c"));
// neck + head
rrect(RX - 36, 528, 72, 48, 16, tealD);
circle(RX - 158, 402, 34, tealD); circle(RX + 158, 402, 34, tealD);   // ear knobs
circle(RX - 158, 402, 16, C("#ffd166")); circle(RX + 158, 402, 16, C("#ffd166"));
rrect(RX - 156, 258, 312, 282, 96, C("#fdf6e9"));                     // head
ellipse(RX - 96, 340, 52, 84, white, 0.8);
ellipse(RX + 118, 452, 40, 70, C("#ecd9ba"), 0.65);
rrect(RX - 156, 258, 312, 282, 96, ink, 0.0);
// face screen
rrect(RX - 124, 300, 248, 196, 72, C("#2e3b3a"));
ellipse(RX - 62, 348, 66, 34, C("#49625e"), 0.8);                     // screen gloss
// big happy eyes (looking up at bread, proud)
for (const ex of [RX - 58, RX + 58]) {
  ellipse(ex, 382, 34, 42, white);
  ellipse(ex + 6, 372, 19, 25, ink);
  circle(ex + 13, 360, 8, white); circle(ex - 2, 384, 4, white);
  arc(ex, 356, 36, 30, Math.PI * 1.08, Math.PI * 1.92, 9, ink);       // eyelid smile line
}
// raised proud brows
arc(RX - 58, 330, 34, 18, Math.PI * 1.1, Math.PI * 1.9, 8, C("#ffd166"));
arc(RX + 58, 330, 34, 18, Math.PI * 1.1, Math.PI * 1.9, 8, C("#ffd166"));
// cheeks + open delighted mouth
ellipse(RX - 92, 438, 26, 16, pink, 0.95); ellipse(RX + 92, 438, 26, 16, pink, 0.95);
ellipse(RX, 452, 34, 27, C("#7a2e22"));
ellipse(RX, 466, 22, 13, C("#e87a7a"));                               // tongue
arc(RX, 440, 36, 24, Math.PI * 0.05, Math.PI * 0.95, 7, white);       // teeth hint
circle(RX, 420, 7, pink);                                             // nose dot
// flour smudge on face
blob(RX + 104, 330, 30, 20, 0.3, 4, flour, 0.9);
blob(RX - 118, 470, 24, 15, 0.3, 1, flour, 0.85);
circle(RX - 30, 318, 7, flour, 0.9); circle(RX + 44, 486, 6, flour, 0.9);
// chef hat, tilted jauntily
const hatTilt = -14;
blob(RX - 6 + hatTilt, 196, 118, 74, 0.10, 0.6, white);
circle(RX - 92 + hatTilt, 222, 52, white); circle(RX + 82 + hatTilt, 214, 56, white);
circle(RX - 6 + hatTilt, 168, 62, white);
ellipse(RX - 40 + hatTilt, 176, 44, 30, C("#ffffff"));
ellipse(RX + 58 + hatTilt, 226, 52, 26, C("#e9dcc4"), 0.8);
poly([[RX - 118, 252], [RX + 104, 232], [RX + 108, 284], [RX - 112, 304]], C("#f7ecd6")); // hat band (tilted)
poly([[RX - 118, 252], [RX + 104, 232], [RX + 106, 252], [RX - 114, 272]], white);
blob(RX + 60, 206, 30, 18, 0.3, 2.5, flour, 0.95);                     // flour on hat
// antenna with wheat sprig poking through hat
curve([RX + 88, 200], [RX + 116, 168], [RX + 128, 152], [RX + 140, 132], 7, tealD);
for (let g = 0; g < 4; g++) ellipse(RX + 140 + (g % 2 ? 10 : -10), 132 - g * 4, 8, 14, C("#eec25e"));
circle(RX + 140, 116, 9, C("#ffd166"));

// arms out and up, proudly presenting the tray at chest height
curve([RX - 128, 636], [RX - 216, 676], [RX - 248, 668], [RX - 240, 622], 46, teal);
curve([RX + 128, 636], [RX + 220, 680], [RX + 252, 672], [RX + 244, 626], 46, teal);
curve([RX - 128, 636], [RX - 216, 676], [RX - 248, 668], [RX - 240, 622], 18, tealL, 0.5);
curve([RX + 128, 636], [RX + 220, 680], [RX + 252, 672], [RX + 244, 626], 18, tealL, 0.5);
// oven mitts gripping the tray ends
for (const [mx, my, flip] of [[RX - 242, 618, -1], [RX + 246, 622, 1]]) {
  blob(mx, my, 42, 48, 0.08, flip, coral);
  circle(mx + flip * 34, my + 6, 20, coral);                          // thumb
  ellipse(mx - 10, my - 16, 18, 24, C("#f2765f"), 0.9);
  arc(mx, my + 26, 34, 20, Math.PI * 0.1, Math.PI * 0.9, 7, white, 0.85);
  for (let i = 0; i < 8; i++) circle(mx + rr(-30, 30), my + rr(-34, 30), rr(2, 5), flour, 0.95);
}

// ---------- THE BREAD: gloriously lopsided sourdough on a tray ----------
// tray at chest height so the whole proud face stays visible above it
ellipse(RX + 2, 654, 236, 28, C("#000000"), 0.16);
ellipse(RX + 2, 643, 238, 30, C("#8f959e"));
ellipse(RX + 2, 634, 238, 30, C("#c9ccd1"));
ellipse(RX + 2, 632, 206, 23, C("#e6e8eb"));
ellipse(RX + 2, 635, 178, 17, flour, 0.85);                           // flour dusting on tray
// lopsided loaf, flat base on tray: round over-risen dome left, small deflated bump right
const loafTop = [
  [RX - 192, 628], [RX - 202, 592], [RX - 200, 552], [RX - 184, 518],
  [RX - 156, 494], [RX - 116, 480], [RX - 72, 478], [RX - 32, 490],
  [RX + 2, 514], [RX + 30, 542], [RX + 64, 556], [RX + 104, 558],
  [RX + 142, 568], [RX + 174, 586], [RX + 194, 606], [RX + 198, 628],
];
poly(loafTop, crust);
// darker crust outline along the top silhouette
for (let i = 0; i < loafTop.length - 1; i++)
  line(loafTop[i][0], loafTop[i][1], loafTop[i + 1][0], loafTop[i + 1][1], 7, crustD, 0.55);
blob(RX - 104, 544, 92, 52, 0.06, 0.4, crustL, 0.85);                 // golden dome light
blob(RX - 128, 516, 50, 30, 0.1, 2, C("#f8cf8e"), 0.9);
blob(RX + 128, 600, 66, 24, 0.12, 1, crustD, 0.5);                    // deflated side shade
ellipse(RX + 2, 626, 192, 15, crustD, 0.45);                          // base shade
// scoring marks (slashes) marching down the big dome
for (let i = 0; i < 3; i++) {
  const sx = RX - 164 + i * 54, sy = 528 + i * 22;
  curve([sx, sy], [sx + 20, sy - 15], [sx + 44, sy - 13], [sx + 62, sy + 2], 13, dough);
  curve([sx, sy], [sx + 20, sy - 15], [sx + 44, sy - 13], [sx + 62, sy + 2], 5, C("#fff3d6"));
}
// one sad little score on the flat side, drooping
curve([RX + 92, 588], [RX + 120, 579], [RX + 146, 583], [RX + 164, 596], 9, dough, 0.9);
// flour dusting + speckles on crust
for (let i = 0; i < 60; i++) {
  const a = rr(0, Math.PI * 2), rad = Math.sqrt(rnd());
  circle(RX - 84 + Math.cos(a) * rad * 104, 552 + Math.sin(a) * rad * 44, rr(1.5, 4.5), flour, rr(0.35, 0.9));
}
for (let i = 0; i < 36; i++) circle(rr(RX - 180, RX + 180), rr(512, 622), rr(1.5, 3.5), crustD, 0.3);
// a brave little bubble / ear on top of the dome
blob(RX - 150, 484, 28, 20, 0.2, 5, crustL);
curve([RX - 166, 490], [RX - 150, 472], [RX - 132, 478], [RX - 126, 494], 6, crustD, 0.7);
// steam curls rising beside the face, never across it
for (const sx of [RX - 196, RX + 198]) {
  curve([sx, 540], [sx - 26, 500], [sx + 24, 472], [sx - 4, 428], 11, white, 0.7);
  curve([sx, 540], [sx - 26, 500], [sx + 24, 472], [sx - 4, 428], 5, white, 0.9);
}
curve([RX + 120, 556], [RX + 100, 522], [RX + 138, 500], [RX + 124, 466], 9, white, 0.65);
sparkle(RX - 232, 486, 20, C("#ffd166")); sparkle(RX + 238, 512, 17, C("#ffd166"));
sparkle(RX - 206, 398, 13, C("#ffd166")); sparkle(RX + 216, 416, 12, white);
// mitt fingers curled over the front rim of the tray
for (const [mx, flip] of [[RX - 228, -1], [RX + 232, 1]]) {
  for (let f = 0; f < 3; f++) ellipse(mx + flip * f * 13, 640 + f * 3, 13, 17, coral);
  ellipse(mx, 632, 12, 14, C("#f2765f"));
}

// ---------- flour everywhere: body dust, air, footprints ----------
for (let i = 0; i < 90; i++) circle(rr(RX - 150, RX + 150), rr(560, 850), rr(2, 7), flour, rr(0.25, 0.85));
blob(RX - 104, 700, 44, 30, 0.35, 1, flour, 0.75);
blob(RX + 96, 800, 52, 34, 0.35, 3, flour, 0.7);
blob(RX - 40, 838, 60, 26, 0.3, 5, flour, 0.65);
// airborne flour puffs + drifting specks
for (const [fx, fy, fr] of [[210, 470, 34], [716, 330, 28], [300, 240, 24], [820, 180, 22], [150, 760, 30]]) {
  blob(fx, fy, fr, fr * 0.62, 0.3, fx, flour, 0.5);
  blob(fx + fr * 0.5, fy + 8, fr * 0.6, fr * 0.4, 0.3, fy, flour, 0.45);
}
for (let i = 0; i < 160; i++) circle(rr(30, 994), rr(60, 900), rr(1.2, 4), flour, rr(0.2, 0.75));
// floury footprints trailing in from the left, clear of the shoes
for (let i = 0; i < 4; i++) {
  const fx = 196 + i * 54, fy = 966 - i * 16 + (i % 2 ? 18 : -4);
  ellipse(fx, fy, 22, 11, flour, 0.75);
  for (let tI = 0; tI < 3; tI++) circle(fx + 20, fy - 9 + tI * 9, 5, flour, 0.75);
}
// scattered wheat stalks on floor
for (const [wx, wy, ang] of [[806, 912, 0.4], [250, 972, -0.3], [700, 966, 0.2]]) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  line(wx - dx * 44, wy - dy * 44, wx + dx * 44, wy + dy * 44, 5, C("#d9a84e"));
  for (let g = 0; g < 5; g++) ellipse(wx + dx * (14 + g * 8) + (g % 2 ? 8 : -8), wy + dy * (14 + g * 8), 7, 12, C("#eec25e"));
}
// soft vignette
for (let j = 0; j < SH; j += 4)
  for (let i = 0; i < SW; i += 4) {
    const dx = (i / SW - 0.5) * 2, dy = (j / SH - 0.46) * 2;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 0.92) { const a = Math.min(0.22, (d - 0.92) * 0.55); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) px(i + x, j + y, C("#5a3418"), a); }
  }

// ---------- downsample + PNG encode ----------
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
      const i = ((y * SS + dy) * SW + x * SS + dx) * 4;
      r += buf[i]; g += buf[i + 1]; b += buf[i + 2];
    }
    const o = y * (1 + W * 3) + 1 + x * 3, n = SS * SS;
    raw[o] = r / n; raw[o + 1] = g / n; raw[o + 2] = b / n;
  }
}
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c; }
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = (c >>> 8) ^ crcTable[(c ^ b[i]) & 0xff]; return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png ${W}x${H} ${png.length} bytes`);
