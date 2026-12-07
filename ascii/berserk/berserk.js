"use strict";

const columns = 149;
const rows = 151;
const cellWidth = 6;
const cellHeight = 9;
const paperWidth = 736;
const paperHeight = 1118;
const display = document.querySelector("canvas");
display.width = columns * cellWidth;
display.height = rows * cellHeight;
const output = display.getContext("2d", { alpha: false });
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const background = "#080808";
const panel = Uint8Array.from(atob(window.berserkPlate), char => char.charCodeAt(0));
const sourceScale = 4;
const stride = columns * sourceScale;
const families = [" ", ".'`", ":;,", "il!", "/|r", "vxs", "YJC", "OQ0", "NMW", "8B#", "#B&", "@#@"];
const variants = 3;
const shades = 48;
const state = new Int16Array(columns * rows).fill(-1);
const tones = new Float32Array(state.length);
const edges = new Float32Array(state.length);
const rhythms = new Uint8Array(state.length);
const currents = new Float32Array(state.length);
const field = new Float32Array(state.length);
const streams = [];
const skyCells = [];
const skyBottom = 326;
const stepX = paperWidth / columns;
const stepY = paperHeight / rows;
const atlas = document.createElement("canvas");
atlas.width = variants * families.length * cellWidth;
atlas.height = shades * cellHeight;
const glyphs = atlas.getContext("2d");
const clamp = value => Math.max(0, Math.min(1, value));
const mix = (a, b, weight) => a + (b - a) * weight;
const smooth = value => {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
};

function hash(index, seed) {
  const mixed = Math.imul(index ^ Math.imul(seed, 0x45d9f3b), 0x5bd1e995);
  return ((mixed ^ (mixed >>> 13)) >>> 0) / 4294967296;
}

// These masks follow the drawn faces. The cliffs, eclipsed sun and Griffith anchor the panel.
const sky = [[-80,-70],[318,-70],[312,51],[285,99],[210,166],[168,200],
  [155,227],[119,221],[96,244],[63,260],[42,289],[14,312],[-80,336],[-80,-70]];
const skyEast = [[320,-80],[816,-80],[816,259],[686,238],[672,194],[656,171],[623,193],[581,179],[501,183],
  [461,116],[413,114],[365,133],[324,117],[310,86],[334,68],[448,61],[449,-65]];
const skyCenter = [[-80,-80],[816,-80],[816,112],[588,128],[513,147],
  [466,146],[446,125],[414,118],[390,142],[364,169],[337,174],[308,155],
  [255,151],[223,173],[202,159],[155,146],[-80,130]];
const left = [[-80,904],[0,919],[53,930],[111,944],[173,956],[227,969],[268,979],
  [290,989],[295,998],[283,1010],[258,1035],[226,1065],[201,1095],
  [185,1121],[159,1190],[-80,1190]];
const right = [[805,542],[733,631],[694,674],[650,719],[604,767],[544,833],
  [501,900],[463,955],[446,1006],[468,1050],[522,1090],[559,1127],
  [638,1190],[805,1190]];

function matte(points, x, y, feather) {
  let inside = false;
  let nearest = Infinity;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[j];
    const [bx, by] = points[i];
    const dx = bx - ax;
    const dy = by - ay;
    if (!dx && !dy) continue;
    if ((ay > y) !== (by > y) && x < ax + dx * (y - ay) / dy) inside = !inside;
    const along = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    nearest = Math.min(nearest, (x - ax - dx * along) ** 2 + (y - ay - dy * along) ** 2);
  }
  return inside ? smooth(Math.sqrt(nearest) / feather) : 0;
}

function prepare() {
  glyphs.textAlign = "center";
  glyphs.textBaseline = "alphabetic";
  glyphs.font = 'bold 10px Menlo, monospace';
  for (let shade = 0; shade < shades; shade++) {
    const gray = Math.round(46 + 209 * shade / (shades - 1));
    glyphs.fillStyle = `rgb(${gray},${gray},${gray})`;
    families.forEach((family, weight) => {
      for (let variant = 0; variant < variants; variant++) {
        const glyph = family[variant] || family[0];
        glyphs.fillText(glyph, (weight * variants + variant + .5) * cellWidth,
          shade * cellHeight + 7.7, cellWidth);
      }
    });
  }

  for (let row = 0, i = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++, i++) {
      const p = sourceScale * (row * stride + col);
      let leftLight = 0;
      let rightLight = 0;
      for (let dy = 0; dy < sourceScale; dy++) {
        const j = p + dy * stride;
        leftLight += panel[j] + panel[j + 1];
        rightLight += panel[j + 2] + panel[j + 3];
      }
      const mean = (leftLight + rightLight) / (sourceScale ** 2);
      tones[i] = clamp((mean - 14) / 225);
      edges[i] = (leftLight - rightLight) / (255 * 8);
      rhythms[i] = Math.floor(hash(i, 71) * 128);

      const x = (col + .5) * stepX;
      const y = (row + .5) * stepY;
      if (y < skyBottom) {
        const distance = Math.hypot(x - 379, y - 43);
        const eclipseGuard = smooth((distance - 29) / 29);
        const silhouetteGuard = 1 - smooth((x - 408) / 10) *
          smooth((462 - x) / 12) * smooth((y - 110) / 10);
        currents[i] = Math.max(matte(sky, x, y, 12), matte(skyEast, x, y, 12),
          matte(skyCenter, x, y, 12)) * eclipseGuard * silhouetteGuard;
      } else if (y > 610) {
        currents[i] = x < 310 ? matte(left, x, y, 3.5) : matte(right, x, y, 19);
      }
    }
  }

  // Restore some of the local ink contrast lost when the engraving is sampled.
  const source = tones.slice();
  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < columns - 2; col++) {
      const i = row * columns + col;
      const surround = (source[i - 2] + source[i + 2] +
        source[i - 2 * columns] + source[i + 2 * columns]) / 4;
      tones[i] = clamp(source[i] + .46 * (source[i] - surround));
    }
  }
}

const animated = new Float32Array(tones.length);

const skyEngravings = [
  [36, 83], [67, 117], [102, 54], [182, 73], [229, 44], [555, 100],
  [605, 84], [652, 110], [701, 85], [518, 1053], [609, 989], [686, 980],
];
const leftInk = { x: 2, y: 964, width: 165, height: 151 };
const rightInk = { x: 572, y: 854, width: 162, height: 261 };

function makeStream(index, x, y, reach) {
  const left = x < 310;
  const u = left ? .68 : -.47;
  const v = Math.sqrt(1 - u * u);
  return { index, opacity: smooth(reach * 1.65), tile: left ? leftInk : rightInk,
    along: (u * x + v * y) * .55, across: (v * x - u * y) * .55,
    speed: left ? 14 : 19 };
}

const wrap = (value, period) => value - period * Math.floor(value / period);

function sampleInk(x, y) {
  const px = Math.max(0, Math.min(stride - 2, x / paperWidth * stride - .5));
  const py = Math.max(0, Math.min(rows * sourceScale - 2, y / paperHeight * rows * sourceScale - .5));
  const col = Math.floor(px);
  const row = Math.floor(py);
  const i = row * stride + col;
  const a = panel[i], b = panel[i + 1], c = panel[i + stride], d = panel[i + stride + 1];
  const light = mix(mix(a, b, px - col), mix(c, d, px - col), py - row);
  const crease = (light - Math.min(a, b, c, d)) * .3;
  return clamp((light - crease - 25) / 202);
}

function faceContrast(ink) {
  return mix(ink, smooth((ink - .18) / .70), .54);
}

function drawBanks(time) {
  const overlap = 17;
  for (const { index, tile, along, across, speed, opacity } of streams) {
    const u = wrap(across, tile.width - overlap);
    const v = wrap(along - time * speed, tile.height - overlap);
    const mixU = 1 - smooth(u / overlap);
    const mixV = 1 - smooth(v / overlap);
    const x = tile.x + u;
    const y = tile.y + v;
    const near = sampleInk(x, y);
    const ink = mixU ? mix(near, sampleInk(x + tile.width - overlap, y), mixU) : near;
    let joined = ink;
    if (mixV) {
      const farY = y + tile.height - overlap;
      const far = mix(sampleInk(x, farY), sampleInk(x + tile.width - overlap, farY), mixU);
      joined = mix(ink, far, mixV);
    }
    animated[index] = mix(field[index], faceContrast(joined), opacity);
  }
}

// Each patch moves and turns as a rigid piece of the original engraving.
function skyPatch(x, y, size, tilt, sourceX, sourceY, opacity) {
  const radius = size * .55;
  if (x + radius < 0 || x - radius > paperWidth || y + radius < 0 || y - radius > skyBottom) return;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const scale = 35 / size;
  const firstCol = Math.max(0, Math.floor((x - radius) / stepX));
  const lastCol = Math.min(columns - 1, Math.floor((x + radius) / stepX));
  const firstRow = Math.max(0, Math.floor((y - radius) / stepY));
  const lastRow = Math.min(Math.floor(skyBottom / stepY), Math.floor((y + radius) / stepY));
  for (let row = firstRow; row <= lastRow; row++) {
    const dy = (row + .5) * stepY - y;
    for (let col = firstCol; col <= lastCol; col++) {
      const i = row * columns + col;
      if (!currents[i]) continue;
      const dx = (col + .5) * stepX - x;
      const radial = (dx * dx + dy * dy) / (radius * radius);
      if (radial >= 1) continue;
      const alpha = smooth((1 - radial) / .43) * currents[i] * opacity;
      const ink = sampleInk(sourceX + (dx * cos + dy * sin) * scale,
        sourceY + (-dx * sin + dy * cos) * scale);
      animated[i] = mix(animated[i], faceContrast(ink), alpha);
    }
  }
}

function drawSkyVeil(time) {
  for (const { index, reach, tone, bend, lift } of skyCells) {
    const trailing = Math.sin(bend - time * .56 + Math.sin(lift - time * .31) * .68);
    const leading = Math.cos(lift - time * .72 + Math.sin(bend + .8));
    const wash = clamp(tone - .065 + .055 * trailing + .028 * leading);
    animated[index] = mix(field[index], wash, smooth(reach * 1.46));
  }
}

function drawSky(time, distant) {
  const laneCount = distant ? 27 : 16;
  const length = 410;
  const facesPerLane = distant ? 10 : 7;
  for (let lane = 0; lane < laneCount; lane++) {
    const root = distant ? -9 + lane * 29 : 10 + lane * 47;
    const side = root < 379 ? -1 : 1;
    const spread = (43 + 57 * hash(lane, 24)) * (distant ? .56 : 1);
    const bend = 10 + 11 * hash(lane, 57);
    const speed = (21 + 13 * hash(lane, 13)) * (distant ? .53 : 1);
    // Paths emerge behind the lower matte so the first visible faces are already in motion.
    const bottom = 267 + 44 * hash(lane, 12) + 52 * (1 - smooth(root / 145));
    for (let slot = 0; slot < facesPerLane; slot++) {
      const seed = lane * facesPerLane + slot + (distant ? 700 : 0);
      const travel = wrap((slot + hash(lane, 72) + hash(seed, 17) * .37) *
        length / facesPerLane + time * speed, length);
      const height = travel / length;
      const curl = height * 6.8 + hash(lane, 20) * 6.28;
      const x = root + side * spread * height ** 1.45 + bend * Math.sin(curl) * height;
      const y = bottom - travel;
      const [sourceX, sourceY] = skyEngravings[Math.floor(hash(seed, 43) * skyEngravings.length)];
      const tilt = side * .60 * height + .36 * Math.cos(curl) * height;
      const size = (60 + 18 * height) * (.79 + .39 * hash(seed, 15)) * (distant ? .79 : 1);
      const opacity = smooth(travel / 31) * smooth((length - travel) / 34);
      skyPatch(x, y, size, tilt, sourceX, sourceY, opacity * (distant ? .61 : .98));
    }
  }
}

function helmet(x, y) {
  const u = (x - 362.5) / 12.5;
  const v = (y - 685) / 18;
  const oval = u * u + v * v;
  if (oval > 1) return null;
  const visor = Math.abs(v - (.23 - .47 * Math.abs(u)));
  const brow = Math.abs(v - (.03 - .55 * Math.abs(u)));
  const crown = smooth((-v - .40) * 3);
  const rim = smooth((oval - .55) * 4);
  return clamp(.20 + crown * .85 + rim * .46 + .65 * smooth((.15 - brow) * 7)
    - .46 * smooth((.19 - visor) * 6) + .28 * smooth((.28 - Math.abs(u)) * 4) * smooth(v));
}

function skyPaper(x, y) {
  let sum = 0;
  for (let dy = -24; dy <= 24; dy += 8) {
    for (let dx = -24; dx <= 24; dx += 8) {
      sum += sampleInk(x + dx, y + dy);
    }
  }
  return sum / 49;
}

prepare();

for (let i = 0; i < field.length; i++) {
  const x = (i % columns + .5) * stepX;
  const y = (Math.floor(i / columns) + .5) * stepY;
  const reach = currents[i];
  field[i] = clamp(tones[i] + .17 * reach * (tones[i] - .50));
  if (reach > .001 && y < skyBottom) {
    skyCells.push({ index: i, reach, tone: skyPaper(x, y),
      bend: x * .064 + y * .051, lift: y * .072 - Math.abs(x - 379) * .023 });
  } else if (reach > .001 && y > 610) {
    streams.push(makeStream(i, x, y, reach));
  }
  if (x > 347 && x < 378 && y > 665 && y < 706) {
    const steel = helmet(x, y);
    if (steel !== null) field[i] = mix(tones[i], steel, .84);
  }
}

function paint(time) {
  animated.set(field);
  drawSkyVeil(time);
  drawSky(time, true);
  drawSky(time, false);
  drawBanks(time);

  for (let i = 0; i < animated.length; i++) {
    const tone = animated[i];
    const rhythm = rhythms[i];
    const weight = Math.min(families.length - 1, Math.floor(tone ** .77 * families.length + rhythm / 228));
    let variant = rhythm % variants;
    if (weight === 4 && Math.abs(edges[i]) > .12) variant = edges[i] > 0 ? 0 : 1;
    if (time !== 0) {
      const beat = Math.floor(time * (3 + (rhythm & 7) * .46) + rhythm / 128);
      const choice = hash(i, beat + 137);
      // Rapid swaps in the moving ink obscure small features at this grid size.
      const flicker = currents[i] > .25 ? .87 : .72;
      if (choice > flicker) variant = Math.min(2, Math.floor((choice - flicker) / (1 - flicker) * variants));
    }
    const shade = Math.round((shades - 1) * tone ** .72);
    const glyph = weight * variants + variant;
    const code = weight ? glyph + shade * families.length * variants + 1 : 0;
    if (state[i] === code) continue;
    state[i] = code;

    const x = i % columns * cellWidth;
    const y = Math.floor(i / columns) * cellHeight;
    output.fillStyle = background;
    output.fillRect(x, y, cellWidth, cellHeight);
    if (weight) {
      output.drawImage(atlas, glyph * cellWidth, shade * cellHeight, cellWidth, cellHeight,
        x, y, cellWidth, cellHeight);
    }
  }
}

let request;
let lastFrame = -Infinity;
let start;

function frame(now) {
  start ??= now;
  if (now - lastFrame >= 30) {
    paint((now - start) / 1000);
    lastFrame = now;
  }
  request = requestAnimationFrame(frame);
}

function syncMotion() {
  cancelAnimationFrame(request);
  if (motion.matches) paint(0);
  else if (!document.hidden) request = requestAnimationFrame(frame);
}

paint(0);
motion.addEventListener("change", syncMotion);
document.addEventListener("visibilitychange", syncMotion);
syncMotion();
