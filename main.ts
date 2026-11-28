// THE WORLD TODAY — one-day world news image, Saturday 28 November 2026.
// A single-file Node 22 program (stdlib only). Draws a 1024x1024 PNG newspaper
// front page with its own hand-built 5x7 pixel font and a tiny PNG encoder.
// No network, no clock, no randomness: two runs write identical bytes.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;
const img = new Uint8Array(W * H * 3);

type RGB = [number, number, number];

function rgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ---- palette ----
const PAPER = rgb("#f6f1e5");
const INK = rgb("#191919");
const NAVY = rgb("#131b2e");
const NAVY2 = rgb("#1d2947");
const GOLD = rgb("#c9a227");
const GOLD_LT = rgb("#e3c766");
const RED = rgb("#b3271e");
const RED_BR = rgb("#d43d2a");
const WHITE = rgb("#ffffff");
const CREAM = rgb("#efe6cf");
const GRAY = rgb("#6b6b6b");

// ---- pixel primitives ----
function px(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  img[i] = c[0]; img[i + 1] = c[1]; img[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) px(xx, yy, c);
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r * r) px(x, y, c);
    }
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) px(x, y, c);
    }
  }
}

// Scanline polygon fill.
function fillPoly(pts: Array<[number, number]>, c: RGB): void {
  let minY = H, maxY = 0;
  for (const [, y] of pts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(H - 1, Math.ceil(maxY)); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.max(0, Math.ceil(xs[k])); x <= Math.min(W - 1, Math.floor(xs[k + 1])); x++) px(x, y, c);
    }
  }
}

function line(x0: number, y0: number, x1: number, y1: number, c: RGB, w = 1): void {
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = Math.round(x0 + dx * t), y = Math.round(y0 + dy * t);
    const r = Math.floor(w / 2);
    for (let yy = y - r; yy <= y + r; yy++)
      for (let xx = x - r; xx <= x + r; xx++) px(xx, yy, c);
  }
}

// Vertical gradient band.
function vgrad(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
  for (let yy = 0; yy < h; yy++) {
    const t = h <= 1 ? 0 : yy / (h - 1);
    const c: RGB = [
      Math.round(top[0] + (bot[0] - top[0]) * t),
      Math.round(top[1] + (bot[1] - top[1]) * t),
      Math.round(top[2] + (bot[2] - top[2]) * t),
    ];
    fillRect(x, y + yy, w, 1, c);
  }
}

// ---- 5x7 pixel font (own design). '#' = ink, '.' = empty. ----
const FONT: Record<string, string[]> = {
  "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  "J": ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  "Z": ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  ">": ["10000", "01000", "00100", "00010", "00100", "01000", "10000"],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawChar(ch: string, x: number, y: number, scale: number, c: RGB): void {
  const g = FONT[ch] || FONT["?"];
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (g[r][col] === "1") fillRect(x + col * scale, y + r * scale, scale, scale, c);
    }
  }
}

function drawText(s: string, x: number, y: number, scale: number, c: RGB): void {
  for (let i = 0; i < s.length; i++) drawChar(s[i], x + i * 6 * scale, y, scale, c);
}

function drawTextCentered(s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, Math.round(cx - textWidth(s, scale) / 2), y, scale, c);
}

function wrapText(s: string, maxW: number, scale: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, scale) <= maxW || cur === "") cur = trial;
    else { lines.push(cur); cur = w; }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// Small filled chip with white text.
function chip(text: string, x: number, y: number, bg: RGB, scale = 1): number {
  const w = textWidth(text, scale) + 12;
  const h = 7 * scale + 8;
  fillRect(x, y, w, h, bg);
  drawText(text, x + 6, y + 4, scale, WHITE);
  return w;
}

// Upward triangle (market rise marker).
function upTriangle(cx: number, y: number, s: number, c: RGB): void {
  fillPoly([[cx, y], [cx + s, y + s], [cx - s, y + s]], c);
}

// ============================ MASTHEAD ============================
function drawMasthead(): void {
  fillRect(8, 8, 1008, 96, NAVY);
  fillRect(8, 100, 1008, 4, GOLD);
  drawTextCentered("THE WORLD TODAY", 512, 22, 5, GOLD_LT);
  // Edition details, small gold, flanking the date line.
  drawText("WORLD EDITION", 28, 74, 1, GOLD);
  const no = "NO. 332";
  drawText(no, 1024 - 28 - textWidth(no, 1), 74, 1, GOLD);
  drawTextCentered("SATURDAY 28 NOVEMBER 2026", 512, 70, 2, WHITE);
  fillRect(8, 108, 1008, 2, INK);
}

// ============================ LEAD ============================
function drawLead(): void {
  const x = 8, y = 112, w = 1008, h = 312;
  fillRect(x, y, w, h, PAPER);
  const ix = x, iy = y, iw = w, ih = 188; // illustration area

  // Layered dusk sky: deep violet at top, through magenta and burnt orange
  // to a hot horizon — several strata, not one flat gradient.
  vgrad(ix, iy, iw, 52, rgb("#22143d"), rgb("#3d1e52"));
  vgrad(ix, iy + 52, iw, 46, rgb("#3d1e52"), rgb("#6e2b52"));
  vgrad(ix, iy + 98, iw, 44, rgb("#6e2b52"), rgb("#b04a38"));
  vgrad(ix, iy + 142, iw, 46, rgb("#b04a38"), rgb("#e07a34"));
  // Cloud strata: long dark-violet streaks high up, warm orange streaks low.
  const clouds: Array<[number, number, number, number, RGB]> = [
    [60, 128, 190, 7, rgb("#2c1c48")], [300, 140, 240, 8, rgb("#331f4e")],
    [620, 126, 180, 7, rgb("#2c1c48")], [840, 142, 150, 7, rgb("#331f4e")],
    [120, 176, 220, 8, rgb("#57244e")], [480, 168, 260, 8, rgb("#5e274f")],
    [820, 180, 170, 8, rgb("#57244e")],
    [40, 236, 260, 7, rgb("#d96a2e")], [380, 246, 300, 7, rgb("#e07a34")],
    [700, 238, 280, 7, rgb("#d96a2e")],
    [180, 262, 200, 6, rgb("#f09a44")], [560, 266, 240, 6, rgb("#f09a44")],
  ];
  for (const [cx, cy, rx, ry, c] of clouds) fillEllipse(cx, cy, rx, ry, c);

  // Layered mountains, far then near.
  fillPoly([[ix, iy + ih], [ix, iy + 150], [140, iy + 128], [260, iy + 152], [420, iy + 126],
    [560, iy + 154], [700, iy + 130], [860, iy + 152], [ix + iw, iy + 128], [ix + iw, iy + ih]], rgb("#3a2a55"));
  fillPoly([[ix, iy + ih], [ix, iy + 168], [110, iy + 148], [240, iy + 168], [380, iy + 146],
    [520, iy + 170], [660, iy + 148], [820, iy + 168], [ix + iw, iy + 148], [ix + iw, iy + ih]], rgb("#2a1f3d"));

  // School at left, cream walls, dark roof, flagpole with flag.
  const sx = 58, sy = 208;
  fillRect(sx, sy + 34, 250, 58, CREAM);            // main block
  fillRect(sx + 20, sy + 14, 210, 24, rgb("#d9cba6")); // upper floor
  fillPoly([[sx - 8, sy + 36], [sx + 258, sy + 36], [sx + 238, sy + 12], [sx + 12, sy + 12]], rgb("#4a2c22")); // roof
  fillRect(sx + 118, sy + 62, 26, 30, rgb("#5a3a28")); // door
  for (let i = 0; i < 5; i++) fillRect(sx + 16 + i * 48, sy + 46, 26, 20, rgb("#2e3a4a")); // windows
  for (let i = 0; i < 4; i++) fillRect(sx + 34 + i * 54, sy + 22, 20, 12, rgb("#2e3a4a"));
  // Flagpole + flag (black-red-green vertical stripes).
  fillRect(sx + 8, sy - 58, 4, 92, rgb("#3a3a3a"));
  fillRect(sx + 12, sy - 58, 26, 10, rgb("#111111"));
  fillRect(sx + 38, sy - 58, 26, 10, rgb("#a52a2a"));
  fillRect(sx + 64, sy - 58, 26, 10, rgb("#1e6b34"));
  // Small trees.
  fillCircle(sx + 268, sy + 78, 12, rgb("#2e4a26"));
  fillRect(sx + 266, sy + 78, 4, 14, rgb("#4a2c22"));
  fillCircle(sx - 18, sy + 80, 10, rgb("#2e4a26"));
  fillRect(sx - 20, sy + 80, 4, 12, rgb("#4a2c22"));

  // THE single bright point: one big fireball at right, layered smoke above it.
  const fx = 780, fy = 218;
  fillCircle(fx, fy, 92, rgb("#ff8c2a"));
  fillCircle(fx, fy, 70, rgb("#ffb03a"));
  fillCircle(fx, fy, 48, rgb("#ffd23a"));
  fillCircle(fx, fy, 28, rgb("#fff3a0"));
  fillCircle(fx, fy, 14, rgb("#fffbe0"));
  // Layered smoke plumes rising and drifting left over the fireball.
  const smoke: Array<[number, number, number, number, RGB]> = [
    [742, 150, 52, 22, rgb("#4a4038")], [800, 138, 58, 24, rgb("#3a3230")],
    [856, 152, 46, 20, rgb("#4a4038")], [716, 158, 42, 18, rgb("#5a4a40")],
    [782, 146, 50, 20, rgb("#3a3230")], [838, 156, 40, 18, rgb("#5a4a40")],
    [688, 166, 38, 16, rgb("#5a4a40")], [880, 168, 34, 16, rgb("#4a4038")],
  ];
  for (const [cx, cy, rx, ry, c] of smoke) fillEllipse(cx, cy, rx, ry, c);
  // Embers rising from the blast.
  const embers: Array<[number, number]> = [
    [700, 150], [726, 138], [758, 128], [800, 124], [842, 130], [868, 142],
    [694, 186], [716, 168], [852, 168], [872, 186], [740, 140], [820, 132],
  ];
  for (const [ex, ey] of embers) fillRect(ex, ey, 4, 4, rgb("#ffd23a"));
  // Ground + rubble at the foot of the blast.
  fillRect(ix, iy + ih - 8, iw, 8, rgb("#241a30"));
  fillPoly([[700, iy + ih - 8], [740, iy + ih - 26], [790, iy + ih - 10], [840, iy + ih - 24], [900, iy + ih - 8]], rgb("#3a2f28"));
  fillPoly([[620, iy + ih - 8], [660, iy + ih - 20], [700, iy + ih - 8]], rgb("#4a3a30"));

  // Headline band (white) under the illustration.
  const by = iy + ih;
  fillRect(x, by, w, h - ih, PAPER);
  fillRect(x, by, w, 3, GOLD);
  let cx = x + 16;
  cx += chip("AFGHANISTAN", cx, by + 12, NAVY) + 10;
  chip("7 DEAD", cx, by + 12, RED);
  drawText("BLAST BESIDE AFGHAN SCHOOL", x + 16, by + 34, 3, INK);
  drawText("KILLS 7 PUPILS", x + 16, by + 62, 3, RED);
  drawText("EXPLOSIVES DEPOT BLAST IN KUNAR INJURES NEARLY 100", x + 16, by + 98, 1, GRAY);
  fillRect(x, y, w, 2, INK);
  fillRect(x, y + h - 2, w, 2, INK);
  fillRect(x, y, 2, h, INK);
  fillRect(x + w - 2, y, 2, h, INK);
}

// ============================ STORY PANELS ============================
interface Panel {
  chip: string;
  headline: string;
  sub: string;
  draw: (ox: number, oy: number, w: number, h: number) => void;
}

function drawPanel(p: Panel, ox: number, oy: number, w: number, h: number): void {
  fillRect(ox, oy, w, h, PAPER);
  p.draw(ox, oy, w, 96);
  chip(p.chip, ox + 10, oy + 10, NAVY);
  const lines = wrapText(p.headline, w - 32, 2);
  let ty = oy + 104;
  for (const ln of lines) { drawText(ln, ox + 16, ty, 2, INK); ty += 17; }
  fillRect(ox + 16, oy + h - 26, w - 32, 1, GOLD);
  drawText(p.sub, ox + 16, oy + h - 20, 1, rgb("#8a6d1a"));
  fillRect(ox, oy, w, 2, INK);
  fillRect(ox, oy + h - 2, w, 2, INK);
  fillRect(ox, oy, 2, h, INK);
  fillRect(ox + w - 2, oy, 2, h, INK);
}

function panelDrones(ox: number, oy: number, w: number, h: number): void {
  vgrad(ox, oy, w, h, rgb("#0b1330"), rgb("#22304f"));
  // Stars.
  const stars: Array<[number, number]> = [
    [30, 14], [80, 26], [140, 10], [210, 22], [280, 12], [350, 26], [420, 14],
    [60, 44], [170, 40], [250, 48], [330, 38], [450, 44], [110, 60], [300, 62],
  ];
  for (const [sx, sy] of stars) fillRect(ox + sx, oy + sy, 2, 2, WHITE);
  // Crescent moon.
  fillCircle(ox + 428, oy + 30, 17, rgb("#f5eeda"));
  fillCircle(ox + 436, oy + 25, 15, rgb("#16223f"));
  // Drones: small dark craft with red lights, scattered across the sky.
  const drones: Array<[number, number, number]> = [
    [90, 34, 1], [180, 52, 1], [260, 28, 1], [330, 56, 1], [140, 68, 0], [380, 40, 0],
  ];
  for (const [dx, dy, big] of drones) {
    const s = big ? 1 : 0;
    fillRect(ox + dx, oy + dy, 16, 3, rgb("#05070d"));
    fillRect(ox + dx + 4, oy + dy - 3, 8, 3, rgb("#05070d"));
    fillRect(ox + dx + 2, oy + dy + 3, 3, 3, rgb("#05070d"));
    fillRect(ox + dx + 11, oy + dy + 3, 3, 3, rgb("#05070d"));
    px(ox + dx + 7, oy + dy + 1, RED_BR);
    if (s) { fillRect(ox + dx - 2, oy + dy + 1, 2, 2, rgb("#ff5a3a")); }
  }
  // Anti-air tracer lines rising from the ground.
  line(ox + 60, oy + h, ox + 120, oy + 30, rgb("#e3c766"), 1);
  line(ox + 200, oy + h, ox + 250, oy + 40, rgb("#e3c766"), 1);
  line(ox + 420, oy + h, ox + 380, oy + 46, rgb("#e3c766"), 1);
  // Ground city silhouette.
  fillRect(ox, oy + h - 14, w, 14, rgb("#05070d"));
  const blds: Array<[number, number, number]> = [[20, 22, 26], [70, 14, 34], [130, 26, 22], [300, 18, 30], [380, 24, 24], [440, 16, 28]];
  for (const [bx, bw, bh] of blds) fillRect(ox + bx, oy + h - 14 - bh, bw, bh, rgb("#0a0f1e"));
}

function panelRiyadh(ox: number, oy: number, w: number, h: number): void {
  vgrad(ox, oy, w, h, rgb("#c85a28"), rgb("#f2b25e"));
  fillEllipse(ox + 120, oy + 78, 150, 10, rgb("#e88a3a"));
  fillEllipse(ox + 360, oy + 60, 160, 9, rgb("#e88a3a"));
  // Interception burst high in the sky, with rays and a missile trail.
  const bx = ox + 330, by = oy + 34;
  fillCircle(bx, by, 22, rgb("#ff9a2a"));
  fillCircle(bx, by, 13, rgb("#ffd23a"));
  fillCircle(bx, by, 6, rgb("#fffbe0"));
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    line(bx, by, Math.round(bx + Math.cos(a) * 34), Math.round(by + Math.sin(a) * 34), rgb("#ffd23a"), 2);
  }
  line(ox + 60, oy + 8, bx - 20, by - 6, WHITE, 1);
  line(bx + 20, by + 4, ox + 430, oy + 70, rgb("#fff3a0"), 1);
  // City skyline with a tall tower (arched top) and smaller blocks.
  fillRect(ox, oy + h - 12, w, 12, rgb("#3a2418"));
  fillRect(ox + 30, oy + 52, 46, 32, rgb("#4a2c1c"));
  fillRect(ox + 96, oy + 62, 60, 22, rgb("#4a2c1c"));
  fillRect(ox + 180, oy + 44, 40, 40, rgb("#4a2c1c"));
  fillRect(ox + 240, oy + 58, 52, 26, rgb("#4a2c1c"));
  fillRect(ox + 400, oy + 56, 56, 28, rgb("#4a2c1c"));
  // Tall tower with an arch cut out of its crown.
  fillRect(ox + 330, oy + 6, 34, 78, rgb("#33200f"));
  fillPoly([[ox + 330, oy + 6], [ox + 364, oy + 6], [ox + 364, oy + 22], [ox + 347, oy + 30], [ox + 330, oy + 22]], rgb("#ce6730"));
  for (let i = 0; i < 4; i++) fillRect(ox + 336, oy + 36 + i * 10, 6, 5, rgb("#ffd23a"));
  // Windows on the blocks.
  for (let i = 0; i < 3; i++) fillRect(ox + 40 + i * 12, oy + 60, 5, 5, rgb("#ffd23a"));
  for (let i = 0; i < 3; i++) fillRect(ox + 250 + i * 12, oy + 64, 5, 5, rgb("#ffd23a"));
}

function panelGaza(ox: number, oy: number, w: number, h: number): void {
  // Warm bright sky, strong contrast against the white clinic.
  vgrad(ox, oy, w, h, rgb("#f7cf8e"), rgb("#f0a55e"));
  fillEllipse(ox + 90, oy + 22, 130, 8, rgb("#fbe3b0"));
  fillEllipse(ox + 360, oy + 34, 150, 8, rgb("#fbe3b0"));
  // The clinic: big, bright white, most of the panel.
  fillRect(ox + 66, oy + 22, 364, 58, WHITE);
  fillRect(ox + 66, oy + 22, 364, 6, rgb("#d8d8d8"));
  // Big red cross on the roof sign.
  fillRect(ox + 216, oy + 6, 64, 18, WHITE);
  fillRect(ox + 240, oy + 8, 16, 14, RED);
  fillRect(ox + 234, oy + 11, 28, 8, RED);
  // Windows and door.
  for (let i = 0; i < 6; i++) fillRect(ox + 84 + i * 56, oy + 38, 26, 18, rgb("#7a9ab0"));
  fillRect(ox + 226, oy + 58, 28, 22, rgb("#3a3a3a"));
  drawText("CLINIC", ox + 96, oy + 62, 1, rgb("#8a8a8a"));
  // Flagpole with a flag carrying a big red cross.
  fillRect(ox + 96, oy + 2, 3, 22, rgb("#3a3a3a"));
  fillRect(ox + 99, oy + 2, 34, 16, WHITE);
  fillRect(ox + 111, oy + 4, 8, 12, RED);
  fillRect(ox + 107, oy + 7, 16, 6, RED);
  // Cracked wall in front, with rubble at its foot.
  fillPoly([[ox, oy + h], [ox, oy + 82], [120, oy + 80], [180, oy + 86], [260, oy + 80],
    [340, oy + 86], [430, oy + 80], [w + ox, oy + 84], [w + ox, oy + h]], rgb("#b8a888"));
  line(ox + 60, oy + 82, ox + 90, oy + 96, rgb("#6b5a44"), 2);
  line(ox + 90, oy + 96, ox + 120, oy + 84, rgb("#6b5a44"), 2);
  line(ox + 300, oy + 84, ox + 330, oy + 96, rgb("#6b5a44"), 2);
  const rubble: Array<[number, number, number, number]> = [
    [30, 88, 26, 8], [120, 90, 34, 6], [210, 89, 28, 7], [300, 91, 30, 6], [400, 88, 32, 8],
  ];
  for (const [rx, ry, rw, rh] of rubble) fillRect(ox + rx, oy + ry, rw, rh, rgb("#7a6a52"));
  // Thin smoke wisps over the clinic.
  fillEllipse(ox + 380, oy + 12, 40, 10, rgb("#e8e0d0"));
  fillEllipse(ox + 410, oy + 6, 28, 8, rgb("#e8e0d0"));
}

function panelVictoria(ox: number, oy: number, w: number, h: number): void {
  vgrad(ox, oy, w, h, rgb("#a8c8e8"), rgb("#e8f0f8"));
  fillEllipse(ox + 100, oy + 20, 120, 9, WHITE);
  fillEllipse(ox + 360, oy + 30, 140, 9, WHITE);
  // Flagpole with a blue flag and white stars (clear of the AUSTRALIA chip).
  fillRect(ox + 112, oy + 8, 4, 76, rgb("#3a3a3a"));
  fillRect(ox + 116, oy + 8, 52, 28, rgb("#1a3a6e"));
  fillRect(ox + 122, oy + 14, 3, 3, WHITE);
  fillRect(ox + 134, oy + 12, 3, 3, WHITE);
  fillRect(ox + 148, oy + 16, 3, 3, WHITE);
  fillRect(ox + 128, oy + 24, 3, 3, WHITE);
  fillRect(ox + 144, oy + 26, 3, 3, WHITE);
  // Ballot box with a slot, a ballot paper, and a big green check.
  fillRect(ox + 210, oy + 40, 120, 44, rgb("#1a3a6e"));
  fillRect(ox + 210, oy + 40, 120, 6, rgb("#2a4a8e"));
  fillRect(ox + 240, oy + 38, 60, 5, rgb("#0a1a3a"));
  drawText("VOTE", ox + 252, oy + 58, 2, WHITE);
  // Ballot paper sliding into the slot.
  fillPoly([[ox + 300, oy + 40], [ox + 336, oy + 40], [ox + 330, oy + 12], [ox + 296, oy + 12]], WHITE);
  line(ox + 304, oy + 20, ox + 324, oy + 20, rgb("#8a8a8a"), 1);
  line(ox + 303, oy + 26, ox + 322, oy + 26, rgb("#8a8a8a"), 1);
  // Big green check mark beside the box.
  line(ox + 360, oy + 52, ox + 384, oy + 74, rgb("#1e8e3a"), 5);
  line(ox + 384, oy + 74, ox + 440, oy + 22, rgb("#1e8e3a"), 5);
  // Ground.
  fillRect(ox, oy + h - 10, w, 10, rgb("#7a9a5a"));
}

// ============================ IN BRIEF + TICKER ============================
const BRIEF: string[] = [
  "TAIWAN VOTES IN LOCAL POLLS AND A NUCLEAR REFERENDUM AS CHINA SENDS 33 WARPLANES AND 8 WARSHIPS.",
  "SPAIN HEADS TO A SNAP ELECTION ON SUNDAY WITH CONSERVATIVES AHEAD IN THE POLLS.",
  "GERMANY PASSES A 2027 BUDGET OF 556 BILLION EUROS, INCLUDING 12 BILLION EUROS IN AID FOR UKRAINE.",
  "KENYA: CULT LEADER PAUL MACKENZIE FOUND GUILTY OVER THE DEATHS OF 123 FOLLOWERS.",
  "PERU MILITARY HELICOPTER CRASH KILLS 8.",
  "US DISABLES THE PACIFIC ARCHER TANKER IN THE GULF OF OMAN.",
  "UGANDA BEGINS AFRICA'S FIRST MRNA EBOLA VACCINE TRIAL.",
  "MARKETS RISE: S&P 500 +1.6%, NASDAQ +2.3%.",
];

function drawBrief(): void {
  const y = 816;
  drawText("IN BRIEF", 24, y, 2, INK);
  fillRect(24, y + 18, 976, 2, INK);
  fillRect(24, y + 21, 976, 1, GOLD);
  const colW = 472;
  for (let col = 0; col < 2; col++) {
    let ty = y + 30;
    for (let i = 0; i < 4; i++) {
      const item = BRIEF[col * 4 + i];
      const lines = wrapText(item, colW - 16, 1);
      fillRect(24 + col * 504, ty + 1, 7, 7, GOLD);
      let ly = ty;
      for (const ln of lines) { drawText(ln, 24 + col * 504 + 14, ly, 1, INK); ly += 9; }
      ty += 30;
    }
  }
}

function drawTicker(): void {
  const y = 960;
  fillRect(8, y, 1008, 56, NAVY);
  fillRect(8, y, 1008, 3, GOLD);
  drawText("MARKETS", 28, y + 22, 2, GOLD_LT);
  // S&P 500 +1.6% — the plus sign is drawn by the font's '+' glyph.
  let tx = 190;
  drawText("S&P 500", tx, y + 22, 2, WHITE); tx += textWidth("S&P 500", 2) + 12;
  drawText("+1.6%", tx, y + 22, 2, rgb("#5ad07a")); tx += textWidth("+1.6%", 2) + 10;
  upTriangle(tx + 8, y + 30, 7, rgb("#5ad07a")); tx += 30;
  drawText("NASDAQ", tx, y + 22, 2, WHITE); tx += textWidth("NASDAQ", 2) + 12;
  drawText("+2.3%", tx, y + 22, 2, rgb("#5ad07a")); tx += textWidth("+2.3%", 2) + 10;
  upTriangle(tx + 8, y + 30, 7, rgb("#5ad07a"));
  const tail = "THE WORLD TODAY";
  drawText(tail, 1024 - 28 - textWidth(tail, 1), y + 26, 1, GOLD);
}

// ============================ PNG ENCODER ============================
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(img.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ============================ MAIN ============================
function main(): void {
  fillRect(0, 0, W, H, PAPER);
  drawMasthead();
  drawLead();
  const panels: Panel[] = [
    { chip: "RUSSIA-UKRAINE", headline: "RECORD DRONE NIGHT OVER RUSSIA", sub: "1,246 DRONES DOWNED IN ONE NIGHT", draw: panelDrones },
    { chip: "SAUDI ARABIA", headline: "HOUTHI MISSILE DOWNED OVER RIYADH", sub: "THIRD ATTACK ON KINGDOM IN 72 HOURS", draw: panelRiyadh },
    { chip: "GAZA", headline: "ISRAELI STRIKE KILLS 2 MSF STAFF IN GAZA", sub: "17 MSF STAFF NOW DEAD IN GAZA", draw: panelGaza },
    { chip: "AUSTRALIA", headline: "LIBERALS END 12 YEARS OF LABOR IN VICTORIA", sub: "FIRST ELECTED WOMAN PREMIER", draw: panelVictoria },
  ];
  drawPanel(panels[0], 8, 432, 496, 184);
  drawPanel(panels[1], 520, 432, 496, 184);
  drawPanel(panels[2], 8, 624, 496, 184);
  drawPanel(panels[3], 520, 624, 496, 184);
  drawBrief();
  drawTicker();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "entry.png"), encodePng());
}

main();
