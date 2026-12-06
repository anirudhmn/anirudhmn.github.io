"use strict";

const cols = 302;
const rows = 151;
const cellWidth = 6;
const cellHeight = 8;
const background = "#060906";
const canvas = document.querySelector("canvas");
canvas.width = cols * cellWidth;
canvas.height = rows * cellHeight;
const context = canvas.getContext("2d", { alpha: false });

const forest = document.createElement("canvas");
forest.width = canvas.width;
forest.height = canvas.height;
const forestContext = forest.getContext("2d", { alpha: false });
forestContext.fillStyle = background;
forestContext.fillRect(0, 0, forest.width, forest.height);

// The atlas holds several marks of similar visual coverage for each shade.
const marks = [" .,", ".:`", ":-~", "+=x", "osv", "hkn", "MWK"];
const ink = [[.94, 1, .96], [.88, 1, .77], [1, .89, .68], [1, .46, .16]];
const atlas = document.createElement("canvas");
atlas.width = 3 * cellWidth;
atlas.height = 128 * cellHeight;
const atlasContext = atlas.getContext("2d");
atlasContext.font = "9px Menlo, monospace";
atlasContext.textBaseline = "alphabetic";

function setInk(ctx, color, level) {
  const [red, green, blue] = color.map(channel => Math.min(255, Math.round(channel * level)));
  ctx.fillStyle = `rgb(${red},${green},${blue})`;
}

const plate = Uint8Array.from(atob(foxPlate), char => char.charCodeAt(0));
for (let value = 0; value < 128; value++) {
  const tone = value % 32;
  const glyphs = marks[Math.min(marks.length - 1, Math.floor(tone / 4))];
  const lightness = 15 + 8.5 * tone;
  setInk(atlasContext, ink[value >> 5], lightness);
  for (let variant = 0; variant < 3; variant++) {
    const x = variant * cellWidth;
    const y = value * cellHeight;
    atlasContext.save();
    atlasContext.beginPath();
    atlasContext.rect(x, y, cellWidth, cellHeight);
    atlasContext.clip();
    atlasContext.fillText(glyphs[variant], x, y + 7, cellWidth);
    atlasContext.restore();
  }
}

let seed = 19341;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

const batches = Array.from({ length: 24 }, () => []);
const variants = new Uint8Array(plate.length);
for (let i = 0; i < plate.length; i++) {
  batches[Math.floor(random() * batches.length)].push(i);
  variants[i] = Math.floor(random() * 3);
}

function paintBatch(batch, initial = false) {
  for (const i of batch) {
    if (!initial) variants[i] = (variants[i] + 1 + (random() < .5)) % 3;
    const x = (i % cols) * cellWidth;
    const y = Math.floor(i / cols) * cellHeight;
    forestContext.fillRect(x, y, cellWidth, cellHeight);
    forestContext.drawImage(atlas, variants[i] * cellWidth, plate[i] * cellHeight,
      cellWidth, cellHeight, x, y, cellWidth, cellHeight);
  }
}

for (const batch of batches) paintBatch(batch, true);

const tau = 2 * Math.PI;
const strands = 26;
const beadsPerStrand = 26;
const lights = Array.from({ length: strands * beadsPerStrand }, (_, i) => {
  const strand = i % strands;
  const bead = Math.floor(i / strands);
  return {
    progress: (bead + (strand % 2) * .48 + random() * .16) / beadsPerStrand,
    phase: (strand + (random() - .5) * .18) * tau / strands,
    shimmer: random() * tau,
    brightness: .83 + random() * .28,
    size: .72 + random() * .56
  };
});

const leaves = Array.from({ length: 32 }, () => ({
  x: 21 + random() * 260,
  top: 3 + random() * 47,
  progress: random(),
  speed: .052 + random() * .050,
  phase: random() * tau,
  sway: 1 + random() * 4,
  drift: (random() - .48) * 26,
  brightness: .68 + random() * .52
}));

const air = new Map();
function deposit(x, y, strength, glyph, gold, size = 9) {
  if (strength <= .012 || x < 0 || x >= cols || y < 0 || y >= rows) return;
  const index = y * cols + x;
  if (strength > (air.get(index)?.strength ?? 0)) air.set(index, { strength, glyph, gold, size });
}

// Distribute light across neighbouring cells so motion reads between grid steps.
function splat(x, y, strength, glyph, gold = false) {
  const col = Math.floor(x);
  const row = Math.floor(y);
  const right = x - col;
  const down = y - row;
  deposit(col, row, strength * (1 - right) * (1 - down), glyph, gold);
  deposit(col + 1, row, strength * right * (1 - down), glyph, gold);
  deposit(col, row + 1, strength * (1 - right) * down, glyph, gold);
  deposit(col + 1, row + 1, strength * right * down, glyph, gold);
}

function drawLights(time) {
  for (const light of lights) {
    const rise = (light.progress + time * .054) % 1;
    const height = 1 - rise;
    const angle = light.phase + rise * tau * .80 + time * .28;
    const depth = Math.sin(angle);
    const radius = 7 + 61 * height ** 2.45;
    const centerX = 117 + 22 * rise + 107 * rise ** 2.7;
    const centerY = 11 + 101 * height ** 1.30;
    const x = centerX + Math.cos(angle) * radius;
    const y = centerY + depth * radius * .105;
    const fade = Math.min(rise * 27, height * 6, 1);
    const shimmer = .91 + .09 * Math.sin(time * 4 + light.shimmer);
    const rim = Math.abs(Math.cos(angle)) ** 7;
    const strength = light.brightness * fade * shimmer *
      (.31 + .46 * Math.max(0, depth) + .43 * rim) * (.55 + .45 * height);
    const size = Math.round(5 + 14 * height ** 1.25 * light.size * (.84 + .16 * depth));
    // Each bead gets a single core. Splitting it into several marks makes the rows look smeared.
    deposit(Math.round(x), Math.round(y), strength, ".", true, size);
  }
}

let lastTime = 0;
function drawLeaves(time) {
  for (const leaf of leaves) {
    leaf.progress += (time - lastTime) * leaf.speed;
    if (leaf.progress >= 1) {
      leaf.progress %= 1;
      leaf.x = 21 + random() * 260;
      leaf.top = 3 + random() * 47;
      leaf.drift = (random() - .48) * 26;
      leaf.phase = random() * tau;
    }
    const turn = time * 2.2 + leaf.phase;
    const x = leaf.x + leaf.progress * leaf.drift + Math.sin(turn) * leaf.sway;
    const y = leaf.top + leaf.progress * (147 - leaf.top) + Math.sin(turn) * .55;
    const fade = Math.min(1, leaf.progress * 12, (1 - leaf.progress) * 9);
    const tilt = Math.sin(turn);
    const glyph = tilt < -.42 ? "/" : tilt > .42 ? "\\" : tilt < 0 ? "<" : ">";
    const strength = leaf.brightness * fade * (.82 + .18 * Math.abs(tilt));
    splat(x, y, strength, glyph);
    splat(x + Math.cos(turn), y + .8, strength * .62, tilt < 0 ? "," : "'");
  }
}

context.font = "9px Menlo, monospace";
context.textBaseline = "alphabetic";
function render(time) {
  air.clear();
  drawLeaves(time);
  drawLights(time);
  lastTime = time;
  context.drawImage(forest, 0, 0);
  for (const [index, mote] of air) {
    const x = (index % cols) * cellWidth;
    const y = Math.floor(index / cols) * cellHeight;
    // Fade the glyph in over the base cell without shifting its position.
    context.globalAlpha = Math.min(.83, mote.strength * 1.15);
    context.fillStyle = background;
    context.fillRect(x, y, cellWidth, cellHeight);
    context.globalAlpha = Math.min(1, mote.strength * (mote.gold ? 2.85 : 2.25));
    context.fillStyle = mote.gold ? "#fffdf6" : "#d6b77c";
    context.font = mote.gold ? `bold ${mote.size}px Menlo, monospace` : "9px Menlo, monospace";
    context.fillText(mote.glyph, x, y + (mote.gold ? 4 + mote.size * .12 : 7), cellWidth);
  }
  context.globalAlpha = 1;
}

const motion = matchMedia("(prefers-reduced-motion: reduce)");
let frame;
let previous;
let elapsed = 0;
let batchStep = 0;
let batch = 0;
function animate(now) {
  const dt = previous === undefined ? 0 : Math.min((now - previous) / 1000, .05);
  previous = now;
  elapsed += dt;
  // Spread the asynchronous flicker over frames and keep its rate display-independent.
  while (batchStep < elapsed * 58) {
    paintBatch(batches[batch]);
    batch = (batch + 1) % batches.length;
    batchStep++;
  }
  render(elapsed);
  frame = requestAnimationFrame(animate);
}

function updateMotion() {
  cancelAnimationFrame(frame);
  previous = undefined;
  if (!motion.matches) frame = requestAnimationFrame(animate);
}

render(0);
updateMotion();
motion.addEventListener("change", updateMotion);
