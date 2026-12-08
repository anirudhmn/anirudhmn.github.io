"use strict";

const { cols, rows, cells, regions } = window.fordPlate;
const source = Uint8Array.from(atob(cells), character => character.charCodeAt(0));
const surface = Uint8Array.from(atob(regions), character => character.charCodeAt(0));
const cellWidth = 6;
const cellHeight = 9;
const canvas = document.querySelector("canvas");
const width = canvas.width = cols * cellWidth;
const height = canvas.height = rows * cellHeight;
const ctx = canvas.getContext("2d", { alpha: false });
const size = cols * rows;

const dry = 0, sky = 1, river = 2, pool = 3;
const ink = [".,`", ":';", "-~_", "/\\|", "+=x", "o*?", "%#&", "@MW"];
const waterInk = ["_-", "~=", "~-", "=-"];
const alternate = { "|": ":", ".": ",", "~": "-", "/": ";", "\\": ";" };
const glyphs = [...new Set([...ink.join(""), ...waterInk.join(""), ">", "v"])];
const masks = {};
ctx.font = '9px monospace';
ctx.textBaseline = "alphabetic";
for (const glyph of glyphs) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, cellWidth, cellHeight);
  ctx.fillStyle = "#fff";
  ctx.fillText(glyph, 0, 7);
  const sample = ctx.getImageData(0, 0, cellWidth, cellHeight).data;
  masks[glyph] = Uint8Array.from({ length: cellWidth * cellHeight }, (_, i) => sample[i * 4]);
}

const frame = ctx.createImageData(width, height);
const pixels = new Uint32Array(frame.data.buffer);
const light = new Float32Array(size);
const palette = new Uint8Array(size);
const marks = new Array(size);
const phase = new Float32Array(size);
const rate = new Float32Array(size);
const points = { river: [], pool: [], sky: [] };
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const wrap = (n, range) => n - Math.floor(n / range) * range;
const mix = (a, b, t) => a + (b - a) * t;

function hash(x, y) {
  let bits = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  bits = Math.imul(bits ^ (bits >>> 16), 2246822519);
  return ((bits ^ (bits >>> 13)) >>> 0) / 4294967296;
}

function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return mix(mix(hash(ix, iy), hash(ix + 1, iy), u),
    mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
}

// Soften the original cape fringe locally, preserving the horse and the mist.
const original = source.slice();
for (let y = 72; y <= 78; y++) {
  for (let x = 21; x <= 31; x++) {
    const samples = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        samples.push(original[((y + dy) * cols + x + dx) * 2]);
      }
    }
    samples.sort((a, b) => a - b);
    const offset = (y * cols + x) * 2;
    const edge = Math.min(1, (32 - x) / 3, (79 - y) / 2);
    source[offset] = Math.round(mix(original[offset], samples[4], edge));
  }
}

for (let i = 0; i < size; i++) {
  const x = i % cols, y = Math.floor(i / cols);
  phase[i] = hash(x, y) * 100;
  rate[i] = 1.7 + hash(y + 319, x) * 2.5;
  if (surface[i] === river) points.river.push({ i, x, y });
  if (surface[i] === pool) points.pool.push({ i, x, y });
  if (surface[i] === sky) points.sky.push({ i, x, y });
}

// Quantized glyph colors preserve the same ASCII cell footprint even during a strike.
const tints = [[1, 1, 1], [.99, 1, .89], [1.05, .98, .88], [.89, .96, 1.04],
  [.91, .86, 1.10], [.77, .87, 1.22], [.85, .81, 1.15], [.89, .94, 1.08],
  [.81, .94, 1.16], [.82, .94, 1.24]];
const colors = tints.map(tint => Array.from({ length: 64 }, (_, level) => {
  const channels = tint.map(multiplier => Math.min(255, Math.round(level * 4.1 * multiplier)));
  return Uint32Array.from({ length: 256 }, (_, opacity) => {
    const alpha = opacity / 255;
    const [r, g, b] = channels.map((value, i) => Math.round(mix(i === 0 ? 8 : 9, value, alpha)));
    return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
  });
}));

function mark(x, y, brightness, glyph, tint) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || x >= cols || y < 0 || y >= rows) return;
  const i = y * cols + x;
  if (brightness <= light[i]) return;
  light[i] = brightness;
  marks[i] = glyph;
  palette[i] = tint;
}

const drops = Array.from({ length: 1160 }, (_, i) => {
  const depth = hash(i, 17);
  return {
    startX: hash(i, 51) * (cols + 34),
    startY: hash(i, 92) * (rows + 10),
    speed: mix(40, 158, depth),
    length: 1 + Math.floor(depth * depth * 5),
    depth
  };
});

function rain(time, flash) {
  const sway = 3.7 * Math.sin(time * .79) + 1.8 * Math.sin(time * 1.69);
  const slant = .23 + .055 * Math.cos(time * .79);
  for (const drop of drops) {
    const travel = drop.startY + time * drop.speed;
    const x = wrap(drop.startX + travel * .23 + sway * drop.depth, cols + 34) - 17;
    const y = wrap(travel, rows + 10) - 6;
    const gust = noise(x * .048 - time * .50, y * .045 - time * .75);
    for (let k = 0; k < drop.length; k++) {
      const px = x - k * slant;
      const py = y - k;
      const edge = 1 - .52 * k / drop.length;
      const brightness = (21 + drop.depth * 49 + gust * 34 + flash * 33) * edge;
      mark(px, py, brightness, Math.round(px) !== Math.round(px - slant) ? "\\" : "|", flash > .17 ? 5 : 3);
    }
  }
}

const reducedFlashes = matchMedia("(prefers-reduced-motion: reduce)").matches;
let nextStrike = 3 + Math.random() * 5;
let strike = null;

function traceBolt(path, vertices, strength) {
  for (let i = 1; i < vertices.length; i++) {
    const [ax, ay] = vertices[i - 1];
    const [bx, by] = vertices[i];
    const steps = Math.max(Math.abs(bx - ax), by - ay);
    const glyph = ax === bx ? "|" : bx > ax ? "\\" : "/";
    for (let step = 0; step <= steps; step++) {
      path.push([Math.round(mix(ax, bx, step / steps)),
        Math.round(mix(ay, by, step / steps)), glyph, strength]);
    }
  }
}

function lightning(time) {
  if (time >= nextStrike) {
    // Aim the main channel down the opening between the cliff edges.
    const x = 178 + Math.floor(Math.random() * 35);
    const loud = Math.random() < .79;
    const path = [];
    const turn = Math.floor(Math.random() * 9) - 4;
    const fork = x + turn - 4;
    const lower = Math.round(mix(x, 207, .75));
    traceBolt(path, [[x, 1], [x + turn + 7, 8], [x + turn + 2, 14],
      [fork, 17], [fork + 4, 23], [lower + 7, 29], [lower + 4, 36],
      [lower + 8, 40], [lower + 5, 48]], 1);
    traceBolt(path, [[fork, 17], [fork - 10, 20], [fork - 15, 26],
      [fork - 24, 29], [fork - 26, 36]], .7);
    traceBolt(path, [[lower + 7, 29], [lower + 17, 31], [lower + 21, 37]], .6);
    strike = { time, loud, x, path };
    nextStrike = time + 8 + Math.random() * 13;
  }
  if (!strike) return 0;
  const age = time - strike.time;
  if (age > 1) return 0;
  const rise = Math.min(1, age / .065);
  const power = rise * Math.exp(-Math.max(0, age - .065) / .19);
  return power * (strike.loud ? 1 : .57) * (reducedFlashes ? .29 : 1);
}

function flowingWater(time, flash) {
  for (const { i, x, y } of points.river) {
    const depth = clamp((y - rows * .62) / (rows * .38), 0, 1);
    const speed = 12 + depth * 21;
    const ox = x - time * speed;
    const oy = y - time * (3 + depth * 4);
    const swell = noise(ox * .078, oy * .54);
    const veil = noise(ox * .026, oy * .12);
    const foam = clamp((swell * .69 + veil * .31 - .56) * 3.6, 0, 1);
    let wake = 0;
    // The two central piers shed bright, broken wakes into the current.
    for (const pier of [148, 218]) {
      const downstream = x - pier;
      if (downstream < -3 || downstream > 67) continue;
      const distance = y - (106 + downstream * .24);
      const spread = 1.3 + downstream * .075;
      const wakeEdge = Math.max(0, 1 - Math.abs(Math.abs(distance) - spread) / (spread + 1));
      wake = Math.max(wake, wakeEdge * Math.max(0, 1 - downstream / 67) * swell * 41);
    }
    const crossflow = noise((ox + swell * 4) * .16, (oy - veil * 2) * 1.24);
    const crest = clamp((crossflow - .49) * 2.4, 0, 1);
    const seams = clamp((veil - .44) * 2, 0, 1) * crest * (20 + depth * 16);
    const glint = foam * (43 + depth * 33) + wake + seams;
    light[i] += glint + flash * (12 + veil * 28) - (1 - crest) * 6;
    if (glint > 12) marks[i] = waterInk[(x + y) & 3][crest > .72 ? 1 : 0];
    palette[i] = flash > .11 ? 6 : glint > 34 ? 9 : 8;
  }
}

const impacts = Array.from({ length: 84 }, (_, i) => ({
  seed: i,
  period: .62 + hash(i, 25) * .65,
  offset: hash(i, 62)
}));

function splatter(time, flash) {
  for (const { seed, period, offset } of impacts) {
    const cycle = time / period + offset;
    const turn = Math.floor(cycle);
    const age = (cycle - turn) * period;
    const candidates = seed < 58 ? points.pool : points.river;
    if (candidates.length === 0 || age > .67) continue;
    const { x, y } = candidates[Math.floor(hash(seed, turn) * candidates.length)];
    const scale = mix(.58, 1.4, y / rows);
    const radius = (.55 + age * 13) * scale;
    const strength = (1 - age / .67) ** 1.5;
    for (let j = 0; j < 21; j++) {
      const angle = j * Math.PI * 2 / 21;
      const rx = Math.round(x + Math.cos(angle) * radius);
      const ry = Math.round(y + Math.sin(angle) * radius * .29);
      if (rx < 0 || rx >= cols || ry < 0 || ry >= rows) continue;
      const i = ry * cols + rx;
      if (surface[i] !== pool && surface[i] !== river) continue;
      mark(rx, ry, light[i] * .81 + strength * (46 + flash * 31), j % 4 === 0 ? "." : "~", 3);
    }
    if (age >= .24) continue;
    for (let j = -2; j <= 2; j++) {
      const rise = (18 + hash(seed, j) * 14) * age - 115 * age * age;
      if (rise < 0) continue;
      mark(x + j * age * 9, y - rise * scale, 75 + 65 * (1 - age / .24) + flash * 33,
        age < .085 ? (j < 0 ? "\\" : j > 0 ? "/" : "|") : ".", 3);
    }
  }
}

function paint(now) {
  const time = Math.max(0, (now - start) / 1000);
  const flash = lightning(time);
  marks.fill(undefined);

  for (let i = 0; i < size; i++) {
    const a = i * 2;
    light[i] = source[a];
    palette[i] = source[a + 1];
    if (surface[i] === pool) {
      const x = i % cols, y = Math.floor(i / cols);
      const reflected = noise(x * .045 + Math.sin(time * 1.6 + y) * .09, y * .49 - time * .8);
      light[i] += reflected * 10 + flash * 38 * reflected;
      if (flash > .10) palette[i] = 6;
    } else if (surface[i] === dry) {
      light[i] += flash * source[a] * .16;
    }
  }

  for (const { i, x, y } of points.sky) {
    const clouds = noise(x * .029 - time * .07, y * .071 + x * .016);
    const reach = flash * Math.max(0, 1 - Math.abs(x - (strike?.x ?? x)) / (cols * .46));
    light[i] += (clouds - .5) * 13 + reach * (32 + clouds * 70);
    if (reach > .09) palette[i] = clouds > .47 ? 4 : 5;
  }
  flowingWater(time, flash);
  splatter(time, flash);
  rain(time, flash);

  if (flash > .16 && strike.loud && !reducedFlashes) {
    for (const [x, y, glyph, strength] of strike.path) {
      const i = y * cols + x;
      if (surface[i] !== sky) continue;
      light[i] = Math.max(light[i], (175 + 80 * flash) * strength);
      palette[i] = 7;
      marks[i] = glyph;
    }
  }

  for (let y = 0, i = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++, i++) {
      // Every cell cycles its glyph or intensity independently, including silhouettes and effects.
      const cycle = time * rate[i] + phase[i];
      const tick = Math.floor(cycle);
      const fraction = cycle - tick;
      const shimmer = 1 - Math.abs(fraction * 2 - 1);
      const brightness = clamp(light[i] + (shimmer - .5) * 11, 11, 255);
      const band = ink[Math.min(ink.length - 1, Math.floor(brightness / 27))];
      const effect = marks[i];
      const glyph = effect ? (tick % 4 === 0 && palette[i] !== 7 ? alternate[effect] ?? effect : effect) :
        band[tick % band.length];
      const mask = masks[glyph];
      const shades = colors[palette[i]][Math.round(brightness * 63 / 255)];
      let destination = (y * width * cellHeight) + x * cellWidth;
      for (let row = 0, m = 0; row < cellHeight; row++, destination += width) {
        pixels[destination] = shades[mask[m++]];
        pixels[destination + 1] = shades[mask[m++]];
        pixels[destination + 2] = shades[mask[m++]];
        pixels[destination + 3] = shades[mask[m++]];
        pixels[destination + 4] = shades[mask[m++]];
        pixels[destination + 5] = shades[mask[m++]];
      }
    }
  }

  ctx.putImageData(frame, 0, 0);
  requestAnimationFrame(paint);
}

const start = performance.now();
requestAnimationFrame(paint);
