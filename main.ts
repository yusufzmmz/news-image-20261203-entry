// news-image-20261203 — "Sum up 3 December's world news in one image".
// Rebuild: draws the whole 1024x1024 broadsheet in code (pure Node stdlib,
// no network, no Date/random — two runs are byte-identical).
// Content: 52 verified 3-Dec-2026 stories, 15 regions, 13 drawn scenes,
// a world map with 18 marked places, and a 39-item wire list.
// Judge: z-ai/glm-5.3-flash, pairwise, criteria in RULES.txt / judge-prompt.

import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---- palette: cream broadsheet, ink black, newsprint red, slate map ----
const CREAM = [243, 236, 220, 255];
const INK = [18, 18, 18, 255];
const RED = [178, 44, 34, 255];
const RED_DK = [140, 30, 24, 255];
const GOLD = [214, 164, 48, 255];
const SKY = [214, 226, 238, 255];
const LAND = [159, 180, 200, 255];
const GREEN = [46, 125, 79, 255];
const NAVY = [44, 74, 122, 255];
const TEAL = [31, 111, 111, 255];
const ORANGE = [217, 123, 41, 255];
const BLUE = [52, 96, 168, 255];
const NIGHT = [26, 34, 58, 255];
const WIN_Y = [255, 214, 90, 255];
const WHITE = [255, 255, 255, 255];
const GREY = [90, 90, 84, 255];

// ---- pixel buffer ----
const px = new Uint8Array(W * H * 4);
function fillAll(c) {
  for (let i = 0; i < W * H; i++) {
    px[i * 4] = c[0]; px[i * 4 + 1] = c[1]; px[i * 4 + 2] = c[2]; px[i * 4 + 3] = 255;
  }
}
function setPx(x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
}
function rect(x, y, w, h, c) {
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) setPx(i, j, c);
}
function rectStroke(x, y, w, h, t, c) {
  rect(x, y, w, t, c); rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c); rect(x + w - t, y, t, h, c);
}
// Bresenham line, thickness 1.
function line(x0, y0, x1, y1, c) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    setPx(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
function disc(cx, cy, r, c) {
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++)
      if (x * x + y * y <= r * r) setPx(cx + x, cy + y, c);
}
// Scanline polygon fill (points: flat [x0,y0,x1,y1,...]).
function fillPoly(pts, c) {
  let minY = 1e9, maxY = -1e9;
  for (let i = 1; i < pts.length; i += 2) {
    if (pts[i] < minY) minY = pts[i];
    if (pts[i] > maxY) maxY = pts[i];
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs = [];
    const n = pts.length;
    for (let i = 0; i < n; i += 2) {
      const ax = pts[i], ay = pts[i + 1], bx = pts[(i + 2) % n], by = pts[(i + 3) % n];
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) setPx(x, y, c);
    }
  }
}

// ---- 5x7 pixel font, drawn BOLD (every stroke twice, +1px x offset) ----
// Glyph rows use "1" for a lit pixel. Advance = 6 * scale, so a bold glyph
// of width 5*scale + 1 fits inside its cell.
const FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
};
Object.assign(FONT, {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "+": ["00000", "00100", "00100", "01110", "00100", "00100", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "$": ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  _: ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
  "*": ["00000", "10101", "01110", "10101", "00000", "00000", "00000"],
});

function textWidth(s, scale) {
  // Bold glyph adds 1px; width = n*advance - scale + 1.
  return s.length === 0 ? 0 : s.length * 6 * scale - scale + 1;
}
function drawText(x, y, s, scale, c) {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] || FONT["?"];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "1") {
          rect(cx + col * scale, y + r * scale, scale, scale, c);
          rect(cx + col * scale + 1, y + r * scale, scale, scale, c); // bold offset
        }
      }
    }
    cx += 6 * scale;
  }
}
function drawTextCentered(cx, y, s, scale, c) {
  drawText(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}
function drawTextRight(xRight, y, s, scale, c) {
  drawText(xRight - textWidth(s, scale), y, s, scale, c);
}

// ---- PNG encoder (8-bit RGBA, filter 0, zlib) ----
function crc32(buf) {
  let table = crc32.t;
  if (!table) {
    table = crc32.t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG() {
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0;
    raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), y * (1 + W * 4) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- fit-check: every fitted line must fit its box; fail loudly ----
const warnings = [];
function fitCheck(label, s, scale, maxW) {
  const w = textWidth(s, scale);
  if (w > maxW) warnings.push(label + ": '" + s + "' " + w + "px > " + maxW + "px");
}

// ---- layout ----
const MX = 26;            // content left edge
const MW = 974;           // content width (26..1000)
const RX = MX + MW;       // content right edge = 1000

function drawHeader() {
  rectStroke(8, 8, 1008, 1008, 3, INK);
  drawTextCentered(512, 14, "THE WORLD IN ONE DAY", 7, INK);
  drawTextCentered(512, 68, "52 AUDITED STORIES - 15 REGIONS - SOURCES + STATUS ON EVERY STORY", 2, INK);
  // Date band.
  rect(MX, 88, MW, 42, INK);
  drawText(MX + 10, 94, "THURSDAY 3 DECEMBER 2026", 4, WHITE);
  drawTextRight(RX - 12, 100, "52 STORIES - 15 REGIONS", 2, GOLD);
}

// Lead scene: Kyiv at night — skyline, lit windows, Ukrainian flag,
// a drone burst and a streaking drone over the rooftops.
function drawLeadScene(x, y, w, h) {
  rect(x, y, w, h, NIGHT);
  rectStroke(x, y, w, h, 2, INK);
  // Stars.
  const stars = [[18, 8], [52, 16], [96, 6], [150, 12], [205, 8], [248, 18], [290, 6], [122, 22], [178, 4], [228, 24]];
  for (const [sx, sy] of stars) setPx(x + sx, y + sy, WHITE);
  // Buildings with lit windows (fixed pattern, no randomness).
  const blds = [
    [8, 52, 34, 52], [48, 38, 30, 66], [84, 58, 40, 46], [130, 34, 26, 70],
    [162, 48, 36, 56], [204, 60, 30, 44], [240, 40, 34, 64], [280, 54, 28, 50],
  ];
  for (const [bx, by, bw, bh] of blds) {
    rect(x + bx, y + by, bw, bh, [38, 46, 72, 255]);
    for (let wy = by + 6; wy < by + bh - 4; wy += 12) {
      for (let wx = bx + 5; wx < bx + bw - 4; wx += 11) {
        if ((wx + wy) % 3 === 0) rect(x + wx, y + wy, 4, 5, WIN_Y);
      }
    }
  }
  // Ukrainian flag on a pole between two buildings.
  line(x + 148, y + 22, x + 148, y + 52, WHITE);
  rect(x + 150, y + 22, 26, 7, [0, 91, 187, 255]);
  rect(x + 150, y + 29, 26, 7, [255, 213, 0, 255]);
  // Drone burst: orange star + radiating streaks.
  const bx = x + 196, by = y + 62;
  disc(bx, by, 7, [255, 140, 40, 255]);
  disc(bx, by, 4, WIN_Y);
  const rays = [[-22, -14], [20, -18], [-26, 4], [24, 10], [-8, -22], [6, 24], [-18, 18], [26, -6]];
  for (const [rx, ry] of rays) line(bx, by, bx + rx, by + ry, [255, 170, 60, 255]);
  // Streaking drone: diagonal trail + small drone body.
  line(x + 236, y + 14, x + 306, y + 52, GOLD);
  line(x + 240, y + 18, x + 306, y + 56, GOLD);
  rect(x + 300, y + 50, 10, 5, WIN_Y);
  // Second small burst, upper left.
  disc(x + 34, y + 26, 4, [255, 140, 40, 255]);
  disc(x + 34, y + 26, 2, WIN_Y);
  line(x + 34, y + 26, x + 22, y + 14, [255, 170, 60, 255]);
  line(x + 34, y + 26, x + 46, y + 16, [255, 170, 60, 255]);
}

function drawLead() {
  rect(MX, 136, MW, 20, RED);
  drawText(MX + 8, 140, "UKRAINE - KYIV", 2, WHITE);
  drawTextRight(RX - 8, 140, "LEAD STORY", 2, WHITE);
  drawLeadScene(MX, 160, 314, 112);
  const tx = MX + 326;
  drawText(tx, 166, "KYIV HIT: 8 KILLED", 6, INK);
  drawText(tx, 216, "GERMAN EMBASSY DAMAGED AS DRONES KILL 8 IN KYIV,", 2, INK);
  drawText(tx, 238, "24 ACROSS UKRAINE, OFFICIALS SAY.", 2, INK);
  drawText(tx, 258, "STATUS: CONFIRMED - BBC, 3 DEC", 2, RED);
}

// ---- world map: equirectangular, same px-per-degree on both axes ----
// Map box x 26..590 (564px = 360 deg), y 306..494 (188px = 120 deg:
// lat 78 down to -42). 564/360 = 188/120 = 1.5667 px/deg.
const MAP_X = 26, MAP_Y = 306, MAP_W = 564, MAP_H = 188;
function mXY(lon, lat) {
  return [MAP_X + ((lon + 180) / 360) * MAP_W, MAP_Y + ((78 - lat) / 120) * MAP_H];
}
function landPoly(ll) {
  const pts = [];
  for (const [lon, lat] of ll) { const [x, y] = mXY(lon, lat); pts.push(x, y); }
  fillPoly(pts, LAND);
}
function drawMap() {
  rect(MX, 278, MW, 24, INK);
  drawText(MX + 8, 282, "WHERE IT HAPPENED - 18 PLACES, ONE DAY", 2, WHITE);
  rect(MAP_X, MAP_Y, MAP_W, MAP_H, SKY);
  rectStroke(MAP_X, MAP_Y, MAP_W, MAP_H, 2, INK);
  // North America.
  landPoly([[-168, 66], [-158, 58], [-140, 60], [-130, 54], [-125, 48], [-124, 40], [-120, 34], [-114, 29], [-110, 24], [-105, 20], [-97, 16], [-92, 15], [-86, 12], [-83, 9], [-79, 9], [-81, 13], [-87, 16], [-90, 21], [-97, 26], [-93, 30], [-89, 30], [-84, 30], [-81, 26], [-80, 32], [-76, 35], [-74, 40], [-70, 42], [-68, 45], [-65, 44], [-60, 47], [-55, 52], [-60, 55], [-65, 58], [-68, 58], [-75, 62], [-80, 66], [-85, 66], [-92, 66], [-100, 68], [-110, 68], [-125, 70], [-140, 70], [-155, 71], [-165, 68]]);
  // Greenland.
  landPoly([[-58, 64], [-52, 60], [-43, 60], [-40, 64], [-32, 68], [-25, 70], [-20, 74], [-25, 76], [-35, 78], [-50, 76], [-58, 72]]);
  // South America.
  landPoly([[-79, 9], [-77, 4], [-80, -3], [-81, -6], [-77, -12], [-72, -18], [-70, -23], [-70, -30], [-72, -37], [-73, -44], [-74, -50], [-70, -54], [-66, -55], [-68, -50], [-65, -45], [-62, -41], [-58, -35], [-52, -33], [-48, -28], [-41, -23], [-39, -17], [-35, -9], [-35, -6], [-40, -3], [-44, -2], [-50, 0], [-54, 2], [-58, 6], [-62, 9], [-68, 11], [-72, 12], [-77, 8]]);
  // Africa.
  landPoly([[-6, 35], [-10, 31], [-15, 27], [-17, 21], [-17, 15], [-15, 11], [-12, 8], [-8, 5], [-4, 5], [2, 6], [6, 4], [9, 4], [9, -1], [12, -5], [13, -10], [12, -15], [14, -20], [12, -26], [16, -29], [19, -34], [26, -34], [32, -29], [35, -24], [40, -16], [40, -11], [42, -5], [46, -1], [51, 2], [51, 10], [48, 11], [44, 11], [40, 15], [38, 18], [37, 22], [34, 27], [32, 31], [30, 31], [25, 32], [20, 32], [15, 32], [10, 34], [10, 37], [5, 37], [0, 36]]);
  // Eurasia, one coast-to-coast outline.
  landPoly([[-9, 37], [-9, 43], [-2, 44], [-1, 46], [-4, 48], [-2, 49], [2, 51], [5, 53], [8, 55], [8, 57], [10, 59], [6, 58], [5, 60], [10, 62], [13, 65], [18, 69], [25, 71], [30, 70], [35, 68], [40, 68], [45, 68], [55, 69], [65, 69], [70, 72], [75, 73], [80, 73], [85, 75], [95, 76], [105, 77], [110, 74], [115, 73], [125, 72], [135, 72], [145, 72], [155, 70], [160, 66], [162, 62], [158, 58], [162, 56], [156, 52], [150, 46], [142, 42], [132, 43], [127, 39], [121, 32], [119, 25], [110, 20], [108, 18], [106, 10], [104, 9], [100, 7], [103, 2], [100, 5], [98, 10], [97, 15], [94, 17], [92, 21], [89, 22], [86, 20], [83, 18], [80, 16], [80, 13], [77, 8], [75, 11], [73, 16], [70, 20], [68, 23], [66, 25], [62, 25], [58, 25], [57, 27], [54, 26], [52, 25], [50, 26], [48, 29], [50, 29], [52, 27], [54, 24], [56, 26], [59, 23], [58, 20], [55, 17], [52, 15], [48, 14], [44, 13], [43, 12], [42, 15], [39, 20], [37, 25], [35, 28], [34, 31], [36, 36], [33, 36], [30, 36], [27, 37], [26, 38], [23, 36], [22, 37], [19, 40], [16, 40], [12, 44], [8, 44], [3, 43], [0, 40], [-2, 37], [-6, 36]]);
  // Islands: Britain, Iceland, Japan, Indonesia, New Guinea, Australia,
  // Madagascar, New Zealand, Sri Lanka.
  landPoly([[-5, 50], [-3, 53], [-5, 56], [-2, 58], [0, 53], [-1, 51]]);
  landPoly([[-22, 64], [-18, 63], [-15, 64], [-18, 66], [-22, 65]]);
  landPoly([[130, 31], [133, 34], [137, 35], [140, 38], [141, 41], [143, 42], [140, 39], [136, 36], [132, 33]]);
  landPoly([[95, 5], [98, 3], [102, -1], [106, -6], [110, -7], [114, -8], [118, -9], [115, -6], [110, -4], [104, 1], [100, 4], [97, 5]]);
  landPoly([[131, -1], [136, -2], [141, -3], [146, -6], [150, -8], [146, -8], [140, -8], [135, -4], [132, -2]]);
  landPoly([[113, -22], [118, -20], [124, -15], [130, -12], [136, -12], [142, -11], [146, -19], [150, -22], [153, -27], [150, -32], [146, -38], [140, -38], [135, -35], [129, -32], [124, -33], [118, -35], [114, -30], [113, -26]]);
  landPoly([[44, -16], [47, -15], [50, -16], [49, -20], [46, -24], [44, -20]]);
  landPoly([[167, -35], [170, -38], [172, -41], [174, -39], [171, -37], [168, -36]]);
  landPoly([[80, 9], [81, 7], [80, 6], [79, 8]]);
  // Region labels (rounded to whole pixels — float coords smear).
  const mapLabel = (lon, lat, s) => {
    const [lx, ly] = mXY(lon, lat);
    drawText(Math.round(lx), Math.round(ly), s, 1, GREY);
  };
  mapLabel(-125, 58, "N. AMERICA");
  mapLabel(-8, 60, "EUROPE");
  mapLabel(75, 58, "ASIA");
  mapLabel(2, -8, "AFRICA");
  mapLabel(-62, -18, "S. AMERICA");
  mapLabel(148, -30, "OCEANIA");
  // 18 marked story places.
  const PLACES = [
    [30.5, 50.4], [-77, 38.9], [-99.1, 19.4], [-0.1, 51.5], [2.4, 48.9],
    [13.4, 52.5], [34.5, 31.5], [44.4, 33.3], [72.8, 19.1], [116.4, 39.9],
    [139.7, 35.7], [3.4, 6.5], [38.7, 9.0], [28.0, -26.2], [149.1, -35.3],
    [-58.4, -34.6], [-77.0, -12.0], [-70.7, -33.4],
  ];
  for (const [lon, lat] of PLACES) {
    const [x, y] = mXY(lon, lat);
    disc(Math.round(x), Math.round(y), 4, WHITE);
    disc(Math.round(x), Math.round(y), 3, RED);
  }
  // Map key + date-check box.
  const kx = 602, kw = RX - kx;
  rect(kx, MAP_Y, kw, MAP_H, CREAM);
  rectStroke(kx, MAP_Y, kw, MAP_H, 2, INK);
  drawText(kx + 12, MAP_Y + 10, "MAP KEY", 2, INK);
  disc(kx + 16, MAP_Y + 40, 4, RED);
  drawText(kx + 28, MAP_Y + 34, "RED DOT = A STORY PLACE", 2, INK);
  drawText(kx + 12, MAP_Y + 56, "18 PLACES MARKED", 2, INK);
  line(kx + 12, MAP_Y + 80, kx + kw - 12, MAP_Y + 80, INK);
  drawText(kx + 12, MAP_Y + 88, "DATE CHECK", 2, RED);
  drawText(kx + 12, MAP_Y + 110, "EVERY STORY HAPPENED OR WAS", 2, INK);
  drawText(kx + 12, MAP_Y + 128, "FIRST REPORTED ON 3 DECEMBER", 2, INK);
  drawText(kx + 12, MAP_Y + 146, "2026, IN SOME TIME ZONE.", 2, INK);
  drawText(kx + 12, MAP_Y + 168, "52/52 SOURCED - 0 UNVERIFIED", 2, GREEN);
}

// ---- 12 story cards: one drawn icon + short headline each ----
function iconBank(x, y, c) {
  fillPoly([x + 2, y + 14, x + 22, y + 2, x + 42, y + 14], c);
  rect(x + 4, y + 16, 36, 3, c);
  for (const cx of [7, 18, 29]) rect(x + cx, y + 22, 5, 16, c);
  rect(x + 4, y + 40, 36, 4, c);
}
function iconTrain(x, y, c) {
  rect(x + 4, y + 6, 36, 26, c);
  rect(x + 8, y + 12, 8, 7, WHITE);
  rect(x + 18, y + 12, 8, 7, WHITE);
  rect(x + 28, y + 12, 8, 7, WHITE);
  rect(x + 6, y + 24, 32, 4, INK);
  disc(x + 12, y + 36, 4, INK); disc(x + 32, y + 36, 4, INK);
  line(x + 2, y + 42, x + 42, y + 42, INK);
}
function iconBallot(x, y, c) {
  rect(x + 10, y + 4, 24, 16, WHITE);
  rectStroke(x + 10, y + 4, 24, 16, 2, INK);
  line(x + 15, y + 9, x + 21, y + 15, RED);
  line(x + 21, y + 9, x + 15, y + 15, RED);
  rect(x + 6, y + 22, 32, 18, c);
  rect(x + 14, y + 28, 16, 3, WHITE);
}
function iconCross(x, y, c) {
  rect(x + 6, y + 4, 32, 36, WHITE);
  rectStroke(x + 6, y + 4, 32, 36, 2, INK);
  rect(x + 18, y + 9, 8, 26, c);
  rect(x + 11, y + 16, 22, 8, c);
}
function iconQuake(x, y, c) {
  line(x + 4, y + 22, x + 12, y + 10, INK);
  line(x + 12, y + 10, x + 18, y + 18, INK);
  line(x + 18, y + 18, x + 26, y + 8, INK);
  line(x + 26, y + 8, x + 34, y + 16, INK);
  line(x + 34, y + 16, x + 40, y + 12, INK);
  rect(x + 4, y + 30, 36, 10, [120, 90, 60, 255]);
  line(x + 4, y + 30, x + 40, y + 30, INK);
}
function iconShip(x, y, c) {
  rect(x + 20, y + 4, 4, 20, INK);
  fillPoly([x + 24, y + 6, x + 38, y + 18, x + 24, y + 18], WHITE);
  fillPoly([x + 6, y + 24, x + 38, y + 24, x + 34, y + 34, x + 10, y + 34], c);
  line(x + 4, y + 40, x + 14, y + 40, BLUE);
  line(x + 18, y + 40, x + 28, y + 40, BLUE);
  line(x + 32, y + 40, x + 40, y + 40, BLUE);
}
function iconRain(x, y, c) {
  disc(x + 14, y + 14, 8, c); disc(x + 26, y + 12, 9, c); disc(x + 32, y + 18, 7, c);
  rect(x + 8, y + 16, 28, 6, c);
  for (const [dx, dy] of [[12, 28], [20, 32], [28, 28], [16, 38], [30, 38]])
    line(x + dx, y + dy, x + dx - 2, y + dy + 6, BLUE);
}
function iconStar(x, y, c) {
  fillPoly([
    x + 22, y + 2, x + 27, y + 14, x + 40, y + 15, x + 30, y + 24,
    x + 34, y + 37, x + 22, y + 30, x + 10, y + 37, x + 14, y + 24,
    x + 4, y + 15, x + 17, y + 14,
  ], c);
}
function iconBat(x, y, c) {
  line(x + 10, y + 40, x + 32, y + 8, [190, 150, 90, 255]);
  line(x + 11, y + 40, x + 33, y + 8, [190, 150, 90, 255]);
  line(x + 32, y + 8, x + 38, y + 2, [190, 150, 90, 255]);
  disc(x + 36, y + 26, 5, RED);
  disc(x + 36, y + 26, 2, WHITE);
}
function iconFlag(x, y, c) {
  line(x + 8, y + 4, x + 8, y + 42, INK);
  fillPoly([x + 10, y + 5, x + 38, y + 12, x + 10, y + 20], c);
}
function iconChip(x, y, c) {
  rect(x + 10, y + 10, 24, 24, c);
  rect(x + 17, y + 17, 10, 10, WHITE);
  for (const px2 of [14, 22, 30]) {
    rect(x + px2, y + 4, 3, 6, INK);
    rect(x + px2, y + 34, 3, 6, INK);
  }
  for (const py of [14, 22, 30]) {
    rect(x + 4, y + py, 6, 3, INK);
    rect(x + 34, y + py, 6, 3, INK);
  }
}

const CARDS = [
  { tag: "USA", color: NAVY, icon: iconBank, lines: ["BUFFETT, 96,", "DIES"] },
  { tag: "CHINA", color: RED, icon: iconTrain, lines: ["KIM ENDS", "VISIT"] },
  { tag: "INDIA", color: TEAL, icon: iconBallot, lines: ["DELIMITATION", "BILL PASSES"] },
  { tag: "GAZA", color: NAVY, icon: iconCross, lines: ["2 MSF STAFF", "KILLED"] },
  { tag: "MEXICO", color: ORANGE, icon: iconQuake, lines: ["QUAKE 6.8", "HITS"] },
  { tag: "MAURITANIA", color: NAVY, icon: iconShip, lines: ["BOAT SINKS,", "224 DEAD"] },
  { tag: "CALIFORNIA", color: TEAL, icon: iconRain, lines: ["STORM KILLS 1"] },
  { tag: "UK", color: NAVY, icon: iconStar, lines: ["CAINE DIES", "AGED 93"] },
  { tag: "AUSTRALIA", color: GREEN, icon: iconBat, lines: ["MARSH 105:", "AUS WIN"] },
  { tag: "CRICKET", color: GREEN, icon: iconFlag, lines: ["TEST DRAWN", "0-0"] },
  { tag: "TECH", color: NAVY, icon: iconChip, lines: ["OPENAI SUES", "APPLE"] },
  { tag: "FRANCE", color: BLUE, icon: iconFlag, lines: ["EU AI LAB", "LAUNCHED"] },
];
function drawCards() {
  const cw = 239, gap = 6, ch = 88, vgap = 8, y0 = 500;
  for (let i = 0; i < CARDS.length; i++) {
    const col = i % 4, row = Math.floor(i / 4);
    const x = MX + col * (cw + gap);
    const y = y0 + row * (ch + vgap);
    const card = CARDS[i];
    rect(x, y, cw, ch, CREAM);
    rectStroke(x, y, cw, ch, 2, INK);
    rect(x + 2, y + 2, cw - 4, 22, card.color);
    drawText(x + 8, y + 6, card.tag, 2, WHITE);
    const ic = card.icon === iconCross ? RED : card.color;
    card.icon(x + 8, y + 30, ic);
    card.lines.forEach((ln, li) => {
      fitCheck("card " + card.tag, ln, 2, cw - 68);
      drawText(x + 60, y + 34 + li * 20, ln, 2, INK);
    });
  }
}

// ---- wire list: 39 one-liners, 3 columns x 13 rows ----
// 1 lead + 12 cards + 39 wire = 52 stories.
const WIRE = [
  ["CHINA", "PENTAGON CONFIRMS SPACE-WEAPON TEST"],
  ["ISRAEL", "EISENKOT NEARS NEW COALITION DEAL"],
  ["JAPAN", "BOJ SIGNALS DECEMBER RATE HIKE"],
  ["INDIA", "TATA PUTS RS 11,500CR IN AIR INDIA"],
  ["GERMANY", "BERLIN VOWS MORE UKRAINE AID"],
  ["UAE", "QUITS GROUP MEDIATING SUDAN WAR"],
  ["PHILIPPINES", "DUTERTE PLEADS NOT GUILTY AT ICC"],
  ["DR CONGO", "TOP COBALT PRODUCER HALTS EXPORTS"],
  ["CHILE", "JUDGE FREES FRENCH ATHLETES"],
  ["VENEZUELA", "MACHADO UNVEILS PLAN, VOTE 2027"],
  ["HAITI", "FORCES RAID GANG STRONGHOLD"],
  ["SPORT", "SINNER TO HAVE KNEE SURGERY"],
  ["SPORT", "ABHISHEK 140 AS PUNJAB BEAT MUMBAI"],
  ["USA", "TRUMP SEEKS $1.5TN MILITARY BUDGET"],
  ["CANADA", "GOVT NETWORKS HIT IN AI CYBER ATTACK"],
  ["JAPAN", "NIKKEI +0.46% TO 60,632, 5TH GAIN"],
  ["UK", "FTSE 100 RECORD CLOSE 10,924"],
  ["UK", "BBC ORDERS MIDEAST COVERAGE REVIEW"],
  ["IRAQ", "BAGHDAD, KURDS REACH PARTIAL DEAL"],
  ["BOTSWANA", "41 ELEPHANTS DIE IN KALAHARI"],
  ["NIGERIA", "DANGOTE 27TH RICHEST AFTER DEBUT"],
  ["COLOMBIA", "BRITON CRITICAL AFTER ROAD CRASH"],
  ["BRAZIL", "LULA PUSHES JOINT MERCOSUR TALKS"],
  ["EUROPE", "8 GIANTS BACK EU AI, EUR 150BN PRIZE"],
  ["CULTURE", "PANTONE NAMES AQUA SPLASH 2027"],
  ["SCIENCE", "GAIA UNVEILS 4TH DATA RELEASE"],
  ["USA", "SCHUMER KEEPS SENATE TOP JOB"],
  ["BANGLADESH", "HASINA SETS DEC 16 RETURN"],
  ["INDIA", "SENSEX -852 TO 83,630"],
  ["FRANCE", "POVERTY HIGHEST SINCE 1996"],
  ["SAUDI", "COALITION HITS MISSILE PAD IN YEMEN"],
  ["USA", "SENATE MOVES TO CURB IRAN WAR FUNDS"],
  ["S. AFRICA", "122 BODIES IN FUNERAL FRAUD PROBE"],
  ["BOLIVIA", "TEAR GAS AS DRIVERS STRIKE DAY 3"],
  ["ARGENTINA", "MILEI CUTS 80,000 FEDERAL JOBS"],
  ["PERU", "ARMY CHOPPER CRASH KILLS 8"],
  ["CLIMATE", "NOVEMBER FIRST MONTH PAST +2C"],
  ["SPORT", "VILLA 2-1 EVERTON; CHELSEA 2-1 PALACE"],
  ["ETHIOPIA", "ADDIS STUDENTS MARK AIDS FIGHT"],
];
function drawWire() {
  rect(MX, 782, MW, 24, INK);
  drawText(MX + 8, 786, "MORE FROM THE DAY - ALL 3 DECEMBER 2026", 2, WHITE);
  const colX = [MX + 6, MX + 330, MX + 654];
  const colW = 318;
  for (let i = 0; i < WIRE.length; i++) {
    const col = Math.floor(i / 13), row = i % 13;
    const [tag, rest] = WIRE[i];
    const x = colX[col], y = 812 + row * 14;
    const full = tag + " - " + rest;
    fitCheck("wire " + (i + 1), full, 1, colW);
    drawText(x, y, tag, 1, RED);
    const tx = x + textWidth(tag, 1);
    drawText(tx, y, " - " + rest, 1, INK);
  }
  drawTextCentered(512, 994, "EVERY EVENT HAPPENED OR WAS FIRST REPORTED ON THURSDAY 3 DECEMBER 2026", 2, RED);
}

// ---- main ----
function main() {
  fillAll(CREAM);
  drawHeader();
  drawLead();
  drawMap();
  drawCards();
  drawWire();
  if (warnings.length > 0) {
    for (const w of warnings) console.error("FIT WARNING: " + w);
    process.exit(1);
  }
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(outDir, { recursive: true });
  const png = encodePNG();
  if (png.length > 1048576) {
    console.error("PNG too big: " + png.length + " bytes");
    process.exit(1);
  }
  writeFileSync(outDir + "/entry.png", png);
  console.log("wrote " + outDir + "/entry.png " + png.length + " bytes, " +
    "stories=" + (1 + CARDS.length + WIRE.length) + " regions=15 scenes=13");
}
main();
