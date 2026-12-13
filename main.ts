// One Image: The Cat Is Innocent
// A serene orange tabby sits in perfect composure, gift-wrapped in the
// entire toilet roll it definitely did not unroll. The paper drapes over
// its head like a bridal veil, wraps its body, and loops across the floor
// to the empty cardboard tube. It has never done anything wrong, ever.
//
// Pure Node builtins only: a tiny rasterizer + PNG encoder, no deps,
// no network. Renders at 2x and downscales for anti-aliasing.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

type RGB = [number, number, number];

const OUT_W = 1024;
const OUT_H = 1024;
const SS = 2; // supersample factor

// ---------------------------------------------------------------- palette
const WALL_TOP: RGB = [38, 122, 128];
const WALL_BOT: RGB = [24, 92, 102];
const FLOOR: RGB = [17, 68, 80];
const FLOOR_LINE: RGB = [13, 54, 66];
const TILE_LINE: RGB = [46, 140, 146];
const SHADOW: RGB = [8, 42, 52];
const FUR: RGB = [245, 154, 60];
const FUR_DARK: RGB = [214, 110, 32];
const FUR_DEEP: RGB = [184, 86, 24];
const CREAM: RGB = [255, 238, 214];
const PINK: RGB = [244, 130, 140];
const PINK_SOFT: RGB = [250, 170, 160];
const INK: RGB = [58, 36, 28];
const PAPER: RGB = [255, 255, 252];
const PAPER_SHADE: RGB = [206, 222, 228];
const PAPER_EDGE: RGB = [170, 196, 206];
const PERF: RGB = [168, 188, 198];
const TUBE: RGB = [196, 152, 104];
const TUBE_DARK: RGB = [150, 108, 66];
const METAL: RGB = [150, 176, 184];
const SPARK: RGB = [255, 232, 160];

// ---------------------------------------------------------------- canvas
class Canvas {
  w: number;
  h: number;
  data: Uint8ClampedArray;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 3);
  }

  px(x: number, y: number, c: RGB, a: number = 1): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    if (a >= 1) {
      this.data[i] = c[0];
      this.data[i + 1] = c[1];
      this.data[i + 2] = c[2];
    } else {
      this.data[i] = this.data[i] * (1 - a) + c[0] * a;
      this.data[i + 1] = this.data[i + 1] * (1 - a) + c[1] * a;
      this.data[i + 2] = this.data[i + 2] * (1 - a) + c[2] * a;
    }
  }

  // All shape coordinates below are in final-image (1024) space and are
  // scaled up by SS internally.

  fillRect(x: number, y: number, w: number, h: number, c: RGB, a: number = 1): void {
    const x0 = Math.round(x * SS), y0 = Math.round(y * SS);
    const x1 = Math.round((x + w) * SS), y1 = Math.round((y + h) * SS);
    for (let yy = y0; yy < y1; yy++)
      for (let xx = x0; xx < x1; xx++) this.px(xx, yy, c, a);
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a: number = 1): void {
    const x0 = Math.floor((cx - rx) * SS), x1 = Math.ceil((cx + rx) * SS);
    const y0 = Math.floor((cy - ry) * SS), y1 = Math.ceil((cy + ry) * SS);
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const dx = (xx / SS - cx) / rx;
        const dy = (yy / SS - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(xx, yy, c, a);
      }
    }
  }

  circle(cx: number, cy: number, r: number, c: RGB, a: number = 1): void {
    this.ellipse(cx, cy, r, r, c, a);
  }

  poly(points: Array<[number, number]>, c: RGB, a: number = 1): void {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of points) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const x0 = Math.floor(minX * SS), x1 = Math.ceil(maxX * SS);
    const y0 = Math.floor(minY * SS), y1 = Math.ceil(maxY * SS);
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const px = xx / SS, py = yy / SS;
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const [xi, yi] = points[i];
          const [xj, yj] = points[j];
          if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)
            inside = !inside;
        }
        if (inside) this.px(xx, yy, c, a);
      }
    }
  }

  line(x1: number, y1: number, x2: number, y2: number, width: number, c: RGB, a: number = 1): void {
    const r = width / 2;
    const minX = Math.min(x1, x2) - r, maxX = Math.max(x1, x2) + r;
    const minY = Math.min(y1, y2) - r, maxY = Math.max(y1, y2) + r;
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1;
    for (let yy = Math.floor(minY * SS); yy <= Math.ceil(maxY * SS); yy++) {
      for (let xx = Math.floor(minX * SS); xx <= Math.ceil(maxX * SS); xx++) {
        const px = xx / SS, py = yy / SS;
        let t = ((px - x1) * dx + (py - y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const ex = x1 + t * dx - px, ey = y1 + t * dy - py;
        if (ex * ex + ey * ey <= r * r) this.px(xx, yy, c, a);
      }
    }
  }

  path(points: Array<[number, number]>, width: number, c: RGB, a: number = 1): void {
    for (let i = 0; i + 1 < points.length; i++)
      this.line(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], width, c, a);
    for (const [x, y] of points) this.circle(x, y, width / 2, c, a);
  }

  arc(cx: number, cy: number, r: number, a0: number, a1: number, width: number, c: RGB, a: number = 1): void {
    const steps = Math.max(8, Math.floor(Math.abs(a1 - a0) * r / 4));
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const t = a0 + ((a1 - a0) * i) / steps;
      pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
    }
    this.path(pts, width, c, a);
  }

  // Elliptical arc (for closed serene eyes and the mouth).
  earc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, width: number, c: RGB, a: number = 1): void {
    const steps = 40;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const t = a0 + ((a1 - a0) * i) / steps;
      pts.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]);
    }
    this.path(pts, width, c, a);
  }
}

// Cubic bezier sampled into a polyline, for flowing paper ribbons.
function bezier(
  p0: [number, number], p1: [number, number],
  p2: [number, number], p3: [number, number], steps: number = 36
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return pts;
}

// A toilet-paper ribbon: shaded edge pass, white pass, perforation dashes
// across it at intervals so it reads as paper, not ribbon/cloth.
function paperRibbon(cv: Canvas, pts: Array<[number, number]>, width: number): void {
  cv.path(pts, width + 10, PAPER_EDGE);
  cv.path(pts, width, PAPER);
  // soft inner shading along one side
  const shifted = pts.map(([x, y]): [number, number] => [x + width * 0.22, y + width * 0.18]);
  cv.path(shifted, width * 0.34, PAPER_SHADE, 0.55);
  cv.path(pts, width * 0.72, PAPER);
  // perforations: short dashed lines perpendicular to travel direction
  for (let i = 4; i < pts.length - 2; i += 7) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 2];
    let dx = nx - x, dy = ny - y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const pxn = -dy, pyn = dx;
    for (let d = -0.42; d <= 0.42; d += 0.21) {
      const cxp = x + pxn * width * d, cyp = y + pyn * width * d;
      cv.line(
        cxp - pxn * width * 0.07, cyp - pyn * width * 0.07,
        cxp + pxn * width * 0.07, cyp + pyn * width * 0.07,
        5, PERF
      );
    }
  }
}

function sparkle(cv: Canvas, cx: number, cy: number, r: number, c: RGB): void {
  cv.poly(
    [[cx, cy - r], [cx + r * 0.22, cy - r * 0.22], [cx + r, cy],
     [cx + r * 0.22, cy + r * 0.22], [cx, cy + r],
     [cx - r * 0.22, cy + r * 0.22], [cx - r, cy],
     [cx - r * 0.22, cy - r * 0.22]],
    c
  );
}

// ---------------------------------------------------------------- scene
function drawScene(): Canvas {
  const cv = new Canvas(OUT_W * SS, OUT_H * SS);

  // Wall: vertical gradient + faint bathroom tiles.
  for (let y = 0; y < 780; y += 4) {
    const t = y / 780;
    const c: RGB = [
      WALL_TOP[0] + (WALL_BOT[0] - WALL_TOP[0]) * t,
      WALL_TOP[1] + (WALL_BOT[1] - WALL_TOP[1]) * t,
      WALL_TOP[2] + (WALL_BOT[2] - WALL_TOP[2]) * t,
    ];
    cv.fillRect(0, y, OUT_W, 4, c);
  }
  for (let x = 128; x < OUT_W; x += 128) cv.fillRect(x, 0, 3, 780, TILE_LINE, 0.5);
  for (let y = 128; y < 780; y += 128) cv.fillRect(0, y, OUT_W, 3, TILE_LINE, 0.5);

  // Floor + baseboard.
  cv.fillRect(0, 780, OUT_W, OUT_H - 780, FLOOR);
  cv.fillRect(0, 768, OUT_W, 14, PAPER_SHADE, 0.85);
  for (let x = -200; x < OUT_W + 200; x += 170)
    cv.line(x, OUT_H, x + 90, 782, 4, FLOOR_LINE, 0.8);

  // The crime scene's origin: wall holder, top-left, roll long gone.
  // Only the bare cardboard tube and one torn scrap remain.
  cv.fillRect(96, 176, 150, 16, METAL);
  cv.circle(104, 184, 15, METAL);
  cv.circle(238, 184, 15, METAL);
  cv.fillRect(118, 192, 106, 62, TUBE);
  cv.ellipse(118, 223, 13, 31, TUBE_DARK);
  cv.ellipse(224, 223, 13, 31, TUBE);
  cv.ellipse(224, 223, 7, 18, TUBE_DARK);
  // one last torn scrap dangling from the tube
  cv.poly([[150, 250], [196, 250], [190, 322], [172, 300], [158, 330], [146, 296]], PAPER);
  cv.line(150, 252, 196, 252, 4, PERF);

  // Paper trail on the floor behind the cat, looping out to both sides.
  paperRibbon(cv, bezier([300, 700], [120, 760], [90, 880], [300, 905]), 74);
  paperRibbon(cv, bezier([730, 700], [920, 740], [950, 860], [760, 895]), 74);

  // Soft shadow under the cat.
  cv.ellipse(512, 918, 330, 58, SHADOW, 0.55);

  // Body: a plump, upright, utterly composed sitting cat. (Tail tucked
  // neatly behind it, where no one can ask it any questions.)
  cv.ellipse(512, 688, 262, 248, FUR);
  cv.ellipse(512, 726, 168, 196, CREAM); // belly
  // haunch stripes
  cv.earc(300, 700, 52, 96, -1.2, 1.2, 20, FUR_DARK);
  cv.earc(724, 700, 52, 96, Math.PI - 1.2, Math.PI + 1.2, 20, FUR_DARK);

  // Veil drapes falling behind the head on both sides.
  paperRibbon(cv, bezier([392, 236], [300, 330], [292, 540], [338, 700]), 92);
  paperRibbon(cv, bezier([632, 236], [724, 330], [732, 540], [686, 700]), 92);

  // Ears (they poke out of the veil, naturally).
  cv.poly([[372, 300], [352, 128], [500, 214]], FUR);
  cv.poly([[652, 300], [672, 128], [524, 214]], FUR);
  cv.poly([[388, 272], [378, 172], [462, 224]], PINK);
  cv.poly([[636, 272], [646, 172], [562, 224]], PINK);

  // Head.
  cv.circle(512, 392, 196, FUR);
  // cheek stripes, kept low and short so they never cross the eyes
  cv.line(330, 472, 384, 482, 15, FUR_DARK);
  cv.line(340, 516, 390, 518, 15, FUR_DARK);
  cv.line(694, 472, 640, 482, 15, FUR_DARK);
  cv.line(684, 516, 634, 518, 15, FUR_DARK);
  // muzzle + chin
  cv.ellipse(512, 492, 108, 76, CREAM);
  // blush: the picture of modesty
  cv.ellipse(392, 486, 42, 24, PINK_SOFT, 0.75);
  cv.ellipse(632, 486, 42, 24, PINK_SOFT, 0.75);

  // Veil band across the forehead, between the ears.
  paperRibbon(cv, bezier([352, 318], [430, 206], [594, 206], [672, 318]), 84);

  // Face: closed serene eyes, tiny nose, the smallest possible smile.
  cv.earc(428, 420, 44, 30, 0.15 * Math.PI, 0.85 * Math.PI, 13, INK);
  cv.earc(596, 420, 44, 30, 0.15 * Math.PI, 0.85 * Math.PI, 13, INK);
  // raised innocent brows
  cv.earc(428, 372, 40, 24, 1.15 * Math.PI, 1.85 * Math.PI, 9, FUR_DEEP);
  cv.earc(596, 372, 40, 24, 1.15 * Math.PI, 1.85 * Math.PI, 9, FUR_DEEP);
  cv.poly([[492, 472], [532, 472], [512, 496]], PINK);
  cv.earc(490, 498, 24, 18, 0.1 * Math.PI, 0.95 * Math.PI, 8, INK);
  cv.earc(534, 498, 24, 18, 0.05 * Math.PI, 0.9 * Math.PI, 8, INK);
  // whiskers, perfectly tidy
  cv.line(408, 486, 300, 462, 6, CREAM);
  cv.line(408, 506, 304, 510, 6, CREAM);
  cv.line(616, 486, 724, 462, 6, CREAM);
  cv.line(616, 506, 720, 510, 6, CREAM);

  // Paper wrapped diagonally around the body, like a sash of honour.
  paperRibbon(cv, bezier([318, 596], [470, 660], [580, 730], [716, 806]), 88);
  paperRibbon(cv, bezier([706, 612], [580, 676], [452, 742], [322, 824]), 80);

  // One loose sheet dangling from the wrap, torn edge and all, so the
  // wrapping reads as toilet paper and not bandages.
  cv.poly(
    [[466, 692], [562, 718], [556, 834], [530, 804], [504, 842],
     [482, 806], [460, 828]],
    PAPER_EDGE
  );
  cv.poly(
    [[472, 698], [554, 722], [549, 824], [528, 796], [504, 832],
     [484, 798], [466, 818]],
    PAPER
  );
  cv.line(478, 744, 548, 764, 5, PERF);

  // Front legs straight down, paws placed neatly side by side in front
  // of the wrapping: a cat that has clearly been sitting like this,
  // motionless, the whole time.
  cv.ellipse(452, 830, 52, 96, FUR);
  cv.ellipse(572, 830, 52, 96, FUR);
  cv.line(420, 778, 484, 778, 9, FUR_DARK);
  cv.line(422, 802, 482, 802, 9, FUR_DARK);
  cv.line(540, 778, 604, 778, 9, FUR_DARK);
  cv.line(542, 802, 602, 802, 9, FUR_DARK);
  cv.ellipse(452, 912, 62, 34, CREAM);
  cv.ellipse(572, 912, 62, 34, CREAM);
  cv.line(434, 892, 434, 920, 6, FUR_DARK);
  cv.line(470, 892, 470, 920, 6, FUR_DARK);
  cv.line(554, 892, 554, 920, 6, FUR_DARK);
  cv.line(590, 892, 590, 920, 6, FUR_DARK);

  // Foreground paper loops spilling toward the viewer.
  paperRibbon(cv, bezier([330, 880], [180, 920], [210, 990], [420, 972]), 70);
  paperRibbon(cv, bezier([700, 884], [852, 916], [838, 988], [640, 974]), 70);

  // The empty tube, come to rest at the cat's side. Exhibit A.
  cv.poly([[792, 852], [906, 884], [892, 946], [778, 914]], TUBE);
  cv.ellipse(792, 883, 17, 33, TUBE_DARK);
  cv.ellipse(792, 883, 9, 19, FLOOR);
  cv.ellipse(899, 915, 17, 33, TUBE);
  cv.ellipse(899, 915, 9, 19, TUBE_DARK);
  // one final sheet still attached, trailing back to the cat
  paperRibbon(cv, bezier([800, 866], [726, 838], [688, 868], [640, 906]), 56);

  // Innocence sparkles. Obviously.
  sparkle(cv, 258, 330, 30, SPARK);
  sparkle(cv, 776, 300, 36, SPARK);
  sparkle(cv, 812, 452, 22, SPARK);
  sparkle(cv, 216, 520, 20, SPARK);

  return cv;
}

// ---------------------------------------------------------------- PNG out
function downscale(cv: Canvas): Uint8ClampedArray {
  const out = new Uint8ClampedArray(OUT_W * OUT_H * 3);
  for (let y = 0; y < OUT_H; y++) {
    for (let x = 0; x < OUT_W; x++) {
      const o = (y * OUT_W + x) * 3;
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0;
        for (let dy = 0; dy < SS; dy++)
          for (let dx = 0; dx < SS; dx++)
            sum += cv.data[((y * SS + dy) * cv.w + (x * SS + dx)) * 3 + ch];
        out[o + ch] = sum / (SS * SS);
      }
    }
  }
  return out;
}

const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(pixels: Uint8ClampedArray): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(OUT_W, 0);
  ihdr.writeUInt32BE(OUT_H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  const raw = Buffer.alloc(OUT_H * (1 + OUT_W * 3));
  for (let y = 0; y < OUT_H; y++) {
    raw[y * (1 + OUT_W * 3)] = 0; // filter: none
    Buffer.from(pixels.buffer, y * OUT_W * 3, OUT_W * 3).copy(
      raw, y * (1 + OUT_W * 3) + 1
    );
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function main(): void {
  const outPath = process.env.OUTPUT_PATH || "/output/entry.png";
  const png = encodePng(downscale(drawScene()));
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${OUT_W}x${OUT_H}, ${png.length} bytes)`);
}

main();
