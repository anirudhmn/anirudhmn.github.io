"use strict";

const { cols, rows, cells } = window.fountainPlate;
const plate = Uint8Array.from(atob(cells), character => character.charCodeAt(0));
const cellWidth = 6;
const cellHeight = 9;
const width = cols * cellWidth;
const height = rows * cellHeight;
const background = "#080808";
const canvas = document.querySelector("canvas");
canvas.width = width;
canvas.height = height;
const context = canvas.getContext("2d", { alpha: false });

// Matte coordinates follow the original 950 × 712 composition.
const sky = [[72,167],[87,122],[117,66],[171,0],[588,0],[583,58],[566,94],[553,101],
  [551,126],[535,145],[522,145],[499,155],[487,119],[478,129],[471,170],[463,184],
  [452,151],[445,157],[438,188],[420,200],[415,249],[410,213],[409,191],[400,174],
  [392,186],[385,232],[373,222],[366,257],[328,276],[305,286],[272,277],[225,261],
  [198,244],[180,228],[175,213],[183,193],[198,179],[197,169],[181,160],[173,166],
  [174,151],[184,134],[169,130],[143,134],[118,146],[102,169],[104,191],[90,181]];
function inside(points, x, y) {
  let hit = false;
  for (let i = 0, last = points.length - 1; i < points.length; last = i++) {
    const [ax, ay] = points[last];
    const [bx, by] = points[i];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) hit = !hit;
  }
  return hit;
}

const sigil = [[244,509],[251,503],[263,491],[273,495],[269,509],[260,523],[250,532],[240,532]];
const streams = [
  [572,393,489,1.4], [590,386,490,.8], [599,387,491,1.2], [668,386,493,1.5],
  [697,386,489,.7], [725,393,490,1.4], [458,505,572,1.2], [501,501,579,.8],
  [523,502,585,1.6], [650,502,588,1.7], [770,503,585,1.5], [793,504,584,.9],
  [845,506,573,1.3]
];

const size = cols * rows;
const scene = new Uint16Array(size);
const frameCells = new Uint16Array(size);
const displayed = new Uint16Array(size);
const skyCells = [];
const reflections = [];
const waterCells = [];
const haloCells = [];

const waterHighlight = 16384;
const stepX = 950 / cols;
const stepY = 712 / rows;
const encode = (glyph, light, gold = false) =>
  glyph | Math.round(Math.max(0, Math.min(255, light)) / 4.05) << 7 | (gold ? 8192 : 0);
const sample = (x, y) => Math.floor(y / stepY) * cols + Math.floor(x / stepX);
const clamp = value => Math.max(0, Math.min(1, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
function hash(x, y) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = smooth(x - i), v = smooth(y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), u),
    mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

function distanceToEdge(points, x, y) {
  let nearest = Infinity;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[j], [bx, by] = points[i];
    const dx = bx - ax, dy = by - ay;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, Math.hypot(x - ax - dx * u, y - ay - dy * u));
  }
  return nearest;
}

for (let i = 0; i < size; i++) {
  const x = (i % cols + .5) * stepX;
  const y = (Math.floor(i / cols) + .5) * stepY;
  const offset = i * 3;
  const glyph = plate[offset];
  const light = plate[offset + 1];
  scene[i] = encode(glyph, light);

  if (x < 600 && y < 300 && inside(sky, x, y)) {
    skyCells.push({ i, x, y, glyph, light, reach: smooth(distanceToEdge(sky, x, y) / 22) });
  }

  if (y > 648 && x > 349 && x < 918 && light > 75 && glyph > 32) {
    reflections.push({ i, x, y, glyph, light });
  }
  if (inside(sigil, x, y)) {
    // Continue the actual neighboring folds along their diagonal grain.
    const neighbor = sample(x - 10, y + 13) * 3;
    scene[i] = encode(plate[neighbor], plate[neighbor + 1]);
  }

  if (x > 440 && y > 376 && y < 603 && plate[offset + 2] > 157) {
    const wet = streams.some(([sx, top, bottom]) =>
      (Math.abs(x - sx) < 13 && y >= top - 5 && y <= bottom + 4) ||
      (Math.abs(y - bottom) < 8 && Math.abs(x - sx) < 25));
    const rim = Math.abs(y - (384 + .0013 * (x - 650) ** 2)) < 6 ||
      Math.abs(y - (493 + .00021 * (x - 650) ** 2)) < 9;
    if (wet || rim) waterCells.push({ i, x, y, glyph, light });
  }
}

// Scatter the bright water into nearby character cells with a soft falloff.
const halo = new Float32Array(size);
const waterCore = new Uint8Array(size);
for (const { i, light } of waterCells) {
  waterCore[i] = 1;
  const strength = clamp((light - 130) / 115);
  const col = i % cols, row = Math.floor(i / cols);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (col + dx < 0 || col + dx >= cols || row + dy < 0 || row + dy >= rows) continue;
      const falloff = Math.exp(-.5 * ((dx / .95) ** 2 + (dy / .65) ** 2));
      halo[i + dy * cols + dx] += strength * falloff;
    }
  }
}
for (let i = 0; i < size; i++) {
  if (!waterCore[i] && halo[i] > .16) {
    haloCells.push({ i, glow: 1 - Math.exp(-halo[i] * .26) });
  }
}

const palette = Array.from({ length: 128 }, (_, index) => {
  const light = Math.round((index & 63) * 255 / 63);
  const gray = Math.round(light * .81);
  return index < 64
    ? `rgb(${gray},${gray},${gray})`
    : `rgb(${light},${Math.round(light * .935)},${Math.round(light * .67)})`;
});

function setCell(i, value) {
  frameCells[i] = value;
}

const glyphFamilies = [
  " .,:", ";!ilr", "/\\|", "vxsz", "CJUY", "XQO0", "8#%&@"
];
const alternatives = new Array(128);
for (const family of glyphFamilies) {
  for (const glyph of family) alternatives[glyph.charCodeAt(0)] = family;
}
const rhythms = Uint8Array.from({ length: size }, (_, i) => Math.floor(hash(i, 71) * 128));

function flutter(value, i, time) {
  const glyph = value & 127;
  const family = alternatives[glyph];
  if (!family || time === 0) return value;
  const rhythm = rhythms[i];
  const beat = Math.floor(time * (4 + (rhythm & 7) * .53) + rhythm / 128);
  const choice = hash(i, beat + 137);
  // Most cells retain their engraved mark at any instant; the rest trade
  // it for a character of similar weight so the scene retains its contours.
  if (choice < .58) return value;
  const alternate = family.charCodeAt(Math.floor((choice - .58) / .42 * family.length));
  return (value & ~127) | alternate;
}

function drawClouds(time) {
  for (const { i, x, y, glyph, light, reach } of skyCells) {
    // Translate two continuous cloud fields east at different speeds. The sky
    // matte feathers their contrast out against the fixed towers and arch.
    const along = x - time * 12;
    const across = y + x * .16 - time * .9;
    const mass = noise(along * .012, across * .023);
    const vapor = noise((x - time * 17) * .024, across * .046 + 21);
    const cover = smooth((mass * .79 + vapor * .21 - .28) / .45);
    const openSky = 160 + light * .37;
    const cloudShadow = 54 + light * .33;
    const skyLight = mix(openSky, cloudShadow, cover);
    const tone = mix(light, skyLight, reach);
    const cloudRamp = ".:;irvsCJXQ";
    const cloudMark = cloudRamp.charCodeAt(Math.min(cloudRamp.length - 1,
      Math.floor(clamp((tone - 35) / 218) * (cloudRamp.length - 1) + (1 - cover) * .65)));
    const text = reach > .42 ? cloudMark : glyph;
    setCell(i, encode(text, tone));
  }
}

function drawReflections(time) {
  for (const { i, x, y, glyph, light } of reflections) {
    const ripple = noise(x * .046, (y - time * 11) * .19);
    const attenuation = 1 - smooth((y - 653) / 60);
    setCell(i, encode(glyph, light + (ripple - .44) * 28 * attenuation));
  }
}

function drawHalo(time) {
  for (const { i, glow } of haloCells) {
    const original = scene[i];
    const light = ((original >> 7) & 63) * 4.05;
    const pulse = .90 + .10 * Math.sin(time * 2.1 - Math.floor(i / cols) * .39);
    const lift = glow * 67 * pulse;
    const glyph = original & 127;
    const visible = lift > 27 && glyph <= 46 ? 58 : glyph;
    setCell(i, encode(visible, light + lift, true));
  }
}

function drawWater(time) {
  for (const { i, x, y, glyph, light } of waterCells) {
    // Keep the photographed contours of the rivulets, and advect light down them.
    const current = noise(x * .077, (y - time * 35) * .068);
    const spray = noise(x * .21 + 77, (y - time * 48) * .14);
    const exposure = 249 + current * 5 + 3 * spray;
    const luminous = light > 185 ? (current > .41 ? 64 : 35) : glyph;
    setCell(i, encode(luminous, exposure, true) | waterHighlight);
  }
}

context.textBaseline = "alphabetic";
const regularFont = '10.4px Menlo, "DejaVu Sans Mono", monospace';
const boldFont = `bold ${regularFont}`;
function paint(time) {
  drawClouds(time);
  drawReflections(time);
  drawHalo(time);
  drawWater(time);
  for (let i = 0; i < size; i++) {
    const value = flutter(frameCells[i], i, time);
    if (value === displayed[i]) continue;
    displayed[i] = value;
    const x = i % cols * cellWidth;
    const y = Math.floor(i / cols) * cellHeight;
    context.fillStyle = background;
    context.fillRect(x, y, cellWidth, cellHeight);
    const glyph = value & 127;
    if (glyph <= 32) continue;
    const luminous = (value & waterHighlight) !== 0;
    const level = ((value >> 7) & 63) / 63;
    context.fillStyle = luminous
      ? `rgb(${Math.round(255 * level)},${Math.round(251 * level)},${Math.round(221 * level)})`
      : palette[(value >> 7) & 127];
    context.font = luminous ? boldFont : regularFont;
    context.fillText(String.fromCharCode(glyph), x, y + 7.6, cellWidth);
  }
}

context.fillStyle = background;
context.fillRect(0, 0, width, height);
for (let i = 0; i < size; i++) setCell(i, scene[i]);

const motion = matchMedia("(prefers-reduced-motion: reduce)");
let request;
let lastFrame = -Infinity;
function frame(now) {
  if (now - lastFrame >= 38) {
    paint(now / 1000);
    lastFrame = now;
  }
  request = requestAnimationFrame(frame);
}
function syncMotion() {
  cancelAnimationFrame(request);
  paint(0);
  if (!motion.matches && !document.hidden) request = requestAnimationFrame(frame);
}
motion.addEventListener("change", syncMotion);
document.addEventListener("visibilitychange", syncMotion);
syncMotion();
