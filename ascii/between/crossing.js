"use strict";

const cols = 302, rows = 151;
const cellWidth = 6, cellHeight = 9;
const canvas = document.querySelector("canvas");
canvas.width = cols * cellWidth;
canvas.height = rows * cellHeight;
const context = canvas.getContext("2d", { alpha: false });
context.font = "10px monospace";
context.textBaseline = "top";

const source = Uint8Array.from(atob(window.crossingPlate), byte => byte.charCodeAt(0));
const light = new Float32Array(cols * rows);
const overlayLight = new Float32Array(light.length);
const overlayHues = new Uint8Array(light.length);
const coverage = new Float32Array(light.length);
const glyphs = ".,:`;'-~+*i=<>/\\oxv?%#@";
const pigments = [
  [142, 149, 155], [195, 84, 47], [244, 211, 160],
  [151, 164, 174], [166, 137, 112], [222, 136, 69]
];
const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
const mix = (a, b, t) => a + (b - a) * t;

function hash(x, y) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

function cell(x, y, value, hue, opacity) {
  if (x < 0 || x >= cols || y < 0 || y >= rows) return;
  const index = y * cols + x;
  overlayLight[index] = value;
  overlayHues[index] = hue;
  coverage[index] = opacity;
}

const embers = Array.from({ length: 60 }, (_, i) => ({
  x: 170 + hash(i, 30) * 122,
  seed: hash(i, 31),
  speed: .9 + hash(i, 32) * 2.4
}));

const inkSteps = [-9, -4, 0, 4, 9];
const plateInks = inkSteps.map(step => Array.from(light, (_, index) => {
  const offset = index * 3;
  const channels = [0, 1, 2].map(channel =>
    Math.round(clamp(source[offset + channel] * 1.88 + 17 + step, 0, 255)));
  return `rgb(${channels.join(",")})`;
}));
for (let i = 0; i < light.length; i++) {
  const j = i * 3;
  light[i] = (source[j] * .24 + source[j + 1] * .64 + source[j + 2] * .12) / 255;
}

function paint(t, tick) {
  coverage.fill(0);
  for (const ember of embers) {
    const phase = (ember.seed + t * ember.speed / 98) % 1;
    const x = Math.round(ember.x + Math.sin(phase * 7 + ember.x) * 3 - phase * 12);
    const y = Math.round(105 - phase * 83);
    const opacity = Math.sin(phase * Math.PI) ** 2 * .55;
    cell(x, y, .27 + ember.speed * .1, 5, opacity);
  }

  context.fillStyle = "#100e0d";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const index = y * cols + x;
      const flutter = hash(index, tick);
      const inkStep = Math.floor(flutter * inkSteps.length);
      const river = y > 82 && x > Math.max(60 - (y - 82) * .62, (y - 102) * 1.9)
        && x < Math.min(224 + (y - 82) * 1.7, 305 - (y - 106) * 1.55);
      const flow = river ? Math.sin(x * .13 + y * 2.3 - t * 1.4) * .025 : 0;
      const tone = clamp(light[index] * 1.38 + flow);
      const alpha = coverage[index];
      const value = clamp(mix(tone, overlayLight[index], alpha) + (flutter - .5) * .062);
      const glyph = Math.floor(clamp(Math.sqrt(value) * .84 + hash(index + 494, tick) * .14) * (glyphs.length - 1));
      if (alpha > 0) {
        const rgb = pigments[overlayHues[index]].map((channel, c) =>
          Math.round(clamp(mix(source[index * 3 + c] * 1.88 + 17, channel * overlayLight[index] + 17, alpha) + inkSteps[inkStep], 0, 255)));
        context.fillStyle = `rgb(${rgb.join(",")})`;
      } else {
        context.fillStyle = plateInks[inkStep][index];
      }
      context.fillText(glyphs[glyph], x * cellWidth, y * cellHeight);
    }
  }
}

const start = performance.now();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let previousTick = -1;
function animate(now) {
  const elapsed = (now - start) / 1000 + 7;
  const tick = Math.floor(elapsed * 12);
  if (tick !== previousTick) {
    paint(reducedMotion.matches ? 28 : elapsed, tick);
    previousTick = tick;
  }
  if (!reducedMotion.matches) requestAnimationFrame(animate);
}
reducedMotion.addEventListener("change", () => {
  if (!reducedMotion.matches) requestAnimationFrame(animate);
  else paint(28, 0);
});
requestAnimationFrame(animate);
