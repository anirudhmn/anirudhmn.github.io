"use strict";

const cols = 151, rows = 120;
const cellW = 9, cellH = 15;
const photoWidth = 1536, photoHeight = 2048;
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d", { alpha: false });
canvas.width = 1359;
canvas.height = 1812;
const left = Math.floor((canvas.width - cols * cellW) / 2);
const gridTop = Math.floor((canvas.height - rows * cellH) / 2);

const photo = Uint8Array.from(atob(window.firePlate), ch => ch.charCodeAt(0));
const saturate = n => Math.max(0, Math.min(1, n));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(n) {
  n = saturate(n);
  return n * n * (3 - 2 * n);
}
function hash(x, y) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

const glyphs = ".,:`'-~;=+*irsxovcz%#@";
const ramps = [".,:`'", "-~;=+", "*irsx", "ovcz%", "z%#@@"];
const palettes = [
  [[15,20,28], [48,61,79], [106,132,149], [184,201,205]],
  [[14,19,36], [35,53,97], [72,106,151], [162,185,216]],
  [[21,17,34], [66,49,85], [117,86,124], [184,153,177]],
  [[74,20,68], [154,31,98], [223,47,67], [255,96,43], [255,166,49], [255,224,99], [255,250,198]],
  [[18,24,30], [45,63,66], [92,120,116], [179,191,171]],
  [[24,19,28], [66,47,62], [132,90,101], [193,160,159]],
  [[18,23,37], [49,65,85], [111,133,157], [226,228,220]]
];
const levels = 48;
const atlas = document.createElement("canvas");
atlas.width = glyphs.length * cellW;
atlas.height = palettes.length * levels * cellH;
const ink = atlas.getContext("2d");
ink.font = '16px Menlo, "DejaVu Sans Mono", monospace';
ink.textAlign = "center";
ink.textBaseline = "alphabetic";
for (const [paletteIndex, stops] of palettes.entries()) {
  for (let level = 0; level < levels; level++) {
    const position = level / (levels - 1) * (stops.length - 1);
    const lower = Math.min(stops.length - 2, Math.floor(position));
    const rgb = stops[lower].map((v, i) => Math.round(mix(v, stops[lower + 1][i], position - lower)));
    ink.fillStyle = `rgb(${rgb.join(",")})`;
    for (let g = 0; g < glyphs.length; g++) {
      ink.fillText(glyphs[g], g * cellW + cellW / 2, (paletteIndex * levels + level) * cellH + 12.7, cellW);
    }
  }
}

const size = cols * rows;
const base = new Float32Array(size);
const material = new Uint8Array(size);
const starlight = new Float32Array(size);
const flames = [];
const heat = new Float32Array(size);
const skyEdge = [[0,478],[470,500],[574,774],[559,982],[640,1008],[680,1056],
  [712,1070],[720,1142],[814,1180],[910,1164],[956,1196],[1130,1179],[1330,1198],[1536,1184]];
const xAt = col => (col + .5) * photoWidth / cols;
const yAt = row => (row + .5) * photoHeight / rows;
const baseX = 640, baseY = 1149;

const maria = [[-.63, -.28, .29], [-.45, .24, .27], [-.19, -.48, .19], [-.57, .59, .18]];
function moonSurface(x, y, grain) {
  const radius = Math.hypot(x, y);
  const depth = Math.sqrt(Math.max(0, 1 - radius ** 2));
  const sunlight = Math.max(0, -.75 * x - .31 * y - .58 * depth);
  let albedo = .92 + .18 * (grain - .5);
  for (const [mx, my, size] of maria) {
    albedo -= .19 * Math.exp(-(((x - mx) ** 2 + (y - my) ** 2) / size ** 2));
  }
  return .125 + Math.pow(sunlight, .64) * albedo * .92;
}

for (let col = 0; col < cols; col++) {
  const x = xAt(col);
  const edge = skyEdge.findIndex(([px]) => px >= x);
  const [ax, ay] = skyEdge[edge - 1], [bx, by] = skyEdge[edge];
  const skyline = mix(ay, by, (x - ax) / (bx - ax));
  for (let row = 0; row < rows; row++) {
    const y = yAt(row);
    const i = row * cols + col;
    const r = photo[i * 3], g = photo[i * 3 + 1], b = photo[i * 3 + 2];
    const light = (r * .22 + g * .7 + b * .08) / 255;
    const grain = hash(col, row);
    if (y < skyline) {
      const gap = smooth((skyline - y) / 65);
      const dusk = smooth((y - 850 + 34 * Math.sin(x * .005)) / 310);
      const px = (x - 1220) / 76, py = (y - 464) / 76;
      const disk = Math.hypot(px, py);
      const moon = smooth((1.035 - disk) / .075);
      base[i] = .17 + (light - .58) * .52 + .13 * dusk;
      material[i] = dusk > .4 + grain * .32 ? 2 : 1;
      if (moon > 0) {
        base[i] = mix(base[i], moonSurface(px, py, grain), moon);
        material[i] = 6;
      } else if (grain > .991) {
        starlight[i] = gap * (.23 + .56 * hash(row, col + 8));
      }
    } else {
      const vignette = 1 - .22 * Math.abs(x - baseX) / 960 - .14 * smooth((y - 1710) / 230);
      base[i] = (.16 + .67 * Math.pow(light, .69)) * vignette;
      if (y > 1370 && r - g > 12 && r - b > 10) material[i] = 5;
      else if (g - b > 11 || (y >= 1230 && b <= g + 3 && light > .34)) material[i] = 4;
    }
    if (y <= baseY + 7 && y > 940 && Math.abs(x - baseX) < 100) {
      flames.push({ i, dx: x - baseX, h: (baseY - y) / 166 });
    }
  }
}

const embers = Array.from({ length: 18 }, (_, i) => ({
  phase: hash(i, 154), life: 1.2 + 1.8 * hash(i, 20),
  speed: 28 + 22 * hash(i, 7), drift: (hash(i, 17) - .42) * 52,
  offset: (hash(i, 19) - .5) * 72
}));

function animateFlame(t) {
  for (const { i, dx, h } of flames) {
    // The lower edge stays at the collar while the rounded crown rolls and curls.
    const lean = h * (12 + 9 * Math.sin(t * 3.1 - 4 * h));
    const x = (dx - lean) / 65;
    const y = (h - .47) / .51;
    const angle = Math.atan2(y, x);
    const radius = Math.hypot(x, y);
    const crown = smooth((h - .32) / .5);
    const edge = 1 + crown * (.085 * Math.sin(4 * angle + t * 4) +
      .06 * Math.sin(7 * angle - t * 3.7));
    if (radius > edge) continue;

    // Broad rotating bands keep ruby and orange visible alongside the hot core.
    const depth = saturate((edge - radius) * 1.35);
    const curl = .5 + .5 * Math.sin(x * 6 - h * 10 + t * 5 + 2 * Math.sin(angle + t * 2));
    const pulse = .5 + .5 * Math.sin(t * 3.7 - h * 4 + x * 2);
    heat[i] = .16 + depth ** .65 * (.48 + .20 * curl + .13 * pulse);
  }
  for (const { phase, life, speed, drift, offset } of embers) {
    const age = (t + phase * life) % life;
    const x = baseX + offset + age * drift;
    const y = baseY - 126 - age * speed;
    const i = Math.floor(y * rows / photoHeight) * cols + Math.floor(x * cols / photoWidth);
    const flash = (.65 + .35 * Math.sin(age * 14 + phase * 12)) * (1 - age / life);
    heat[i] = Math.max(heat[i], .58 * flash * smooth(age * 6));
  }
}

let last = -Infinity;
function render(now) {
  requestAnimationFrame(render);
  if (now - last < 31) return;
  last = now;
  const t = now / 1000;
  const tick = Math.floor(t * 18);
  ctx.fillStyle = "#090910";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  heat.fill(0);
  animateFlame(t);
  for (let i = 0; i < size; i++) {
    const x = i % cols, y = Math.floor(i / cols);
    const grain = hash(i, tick);
    let color = material[i];
    let light = base[i];
    if (starlight[i]) light += starlight[i] * (.72 + .28 * Math.sin(t * 1.9 + i));
    if (heat[i] > .09) {
      color = 3;
      light = heat[i] * .93 + .07;
    }
    light = saturate(light + (grain - .5) * .094);
    const level = Math.round(light * (levels - 1));
    let density = Math.min(4, Math.floor(light * 5));
    if (color === 3 && light > .42) density = Math.min(4, density + 1);
    const ramp = ramps[density];
    const glyph = glyphs.indexOf(ramp[Math.floor(grain * ramp.length)]);
    ctx.drawImage(atlas, glyph * cellW, (color * levels + level) * cellH, cellW, cellH,
      left + x * cellW, gridTop + y * cellH, cellW, cellH);
  }
}
requestAnimationFrame(render);
