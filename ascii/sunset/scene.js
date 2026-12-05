"use strict";

const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d", { alpha: false });
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = value => Math.max(0, Math.min(1, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, value) => {
  const t = clamp((value - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const color = hex => hex.match(/../g).map(byte => parseInt(byte, 16));
const blend = (a, b, t) => a.map((channel, i) => mix(channel, b[i], t));
const rgb = (channels, alpha = 1) => `rgba(${channels.map(Math.round).join(",")},${alpha})`;

function hash(x, y) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

// Zenith, upper air, haze, horizon, western glow, cloud light and cloud shadow.
const keys = [
  [0,  "28558c 427cae 78a6c2 b3c4bd ffe4af e9edf2 415e87"],
  [7,  "28558c 427cae 78a6c2 b3c4bd ffe4af e9edf2 415e87"],
  [16, "344b75 637d9b bca2a1 f2ad81 ffe09a ffd2ac 59526e"],
  [24, "292f5c 5d537c c26970 f06b3e ffc269 ff9966 52354d"],
  [33, "232b59 4b4b86 9c5490 f76679 ffa56e ff81ad 463458"],
  [43, "142044 343976 6a4d95 bd6d94 e8a188 c280b9 302a55"],
  [53, "090e25 161f47 31355c 635170 916279 77618a 191933"],
  [60, "050713 090e23 141b35 292944 3b3048 363752 101225"]
].map(([time, colors]) => ({ time, colors: colors.split(" ").map(color) }));

function palette(time) {
  const right = keys.findIndex(key => key.time > time);
  if (right < 0) return keys.at(-1).colors;
  const left = keys[right - 1], next = keys[right];
  const t = smooth(left.time, next.time, time);
  return left.colors.map((value, i) => blend(value, next.colors[i], t));
}

// The drawing lives on a single character lattice. Geometry below classifies
// a cell as sky, stone, glass, steel or water; it never paints a silhouette.
const paper = "#070911";
const shore = 450;
const cityCenter = 600;
const cityWidth = 1.08;
const cityHeight = 1.14;
const beaconRed = [255, 102, 86];
const spireWhite = [205, 226, 255];
const sunX = 830;
const faceRamp = " .,:;i!l/|tfrxvc%#";
const skyRamp = " .,:;~+ovx%&#@";
const waveRamp = "  .,-~=_";
const waterfrontLights = [
  [204, 224, 23, 1, [255, 162, 83]],
  [320, 315, 14, .53, [192, 208, 243]],
  [475, 474, 18, .43, [248, 208, 154]],
  [600, 604, 19, .95, [237, 224, 191]],
  [663, 658, 13, .45, [232, 204, 159]],
  [945, 947, 12, .48, [255, 181, 117]],
  [1025, 1024, 12, .52, [206, 219, 241]]
];

// The Brooklyn-side landing projects into the river. Across the channel,
// small interruptions in the bulkhead let water and sky meet between buildings.
function waterline(x) {
  const landing = 13 * (1 - smooth(273, 336, x));
  const variation = 2.6 * noise(x * .053, 28) + 1.9 * noise(x * .014, 36);
  return shore + landing + variation - 3;
}
const skyline = [
  [316,36,36,"warehouse"], [357,28,64,"setback"], [379,23,93,"gothic"],
  [398,46,69,"glass"], [433,24,98,"setback"], [455,37,111,"glass"],
  [484,21,77,"warehouse"], [505,25,137,"gothic"], [528,37,114,"setback"],
  [558,25,68,"warehouse"], [577,33,126,"glass"], [605,22,104,"setback"],
  [624,43,191,"spire"], [659,25,138,"glass"], [684,34,111,"glass"],
  [711,18,93,"gothic"], [739,36,74,"setback"], [770,29,41,"warehouse"],
  [802,45,25,"warehouse"], [862,36,31,"warehouse"], [914,24,72,"setback"],
  [942,45,49,"glass"], [986,16,71,"gothic"], [1001,32,58,"glass"],
  [1033,37,26,"warehouse"], [1070,31,34,"setback"]
].map(([x, width, height, style]) => ({ x, width, top: shore - height, style }));
const distant = Array.from({ length: 95 }, (_, i) => ({
  x: i * 12 - 14, width: 8 + 14 * hash(i, 39),
  top: shore - 5 - hash(i, 61) * (14 + 54 * Math.exp(-(((i - 42) / 20) ** 2))),
  style: "distant"
}));
const waterfront = [
  [315,75,19], [399,46,30], [461,71,24], [553,66,35], [622,48,18],
  [685,47,27], [741,55,15], [920,49,17], [991,73,12]
].map(([x, width, height]) => ({ x, width, top: shore - height, style: "warehouse" }));

function glyph(ramp, tone, grain) {
  return ramp[Math.min(ramp.length - 1, Math.floor(clamp(tone + grain) * ramp.length))];
}

function buildingAt(x, y, building, seed) {
  const { width, top, style } = building;
  const dx = x - building.x, dy = y - top;
  const u = dx / width;
  if (style === "spire" && Math.abs(u - .55) < .058 && dy >= -43 && dy < 4) {
    if (dy < -36) return [".", .33, .94, 3, beaconRed];
    const marker = (dy > -29 && dy < -22) || (dy > -15 && dy < -8);
    return [marker ? "." : "|", .48, marker ? .52 : 0, 3, spireWhite];
  }
  if (dx < 0 || dx > width || dy < 0 || y > shore) return;
  let inset = 0;
  if (style === "gothic") {
    inset = dy < 19 ? .24 * (1 - dy / 20) + .09 : dy < 28 ? .12 : 0;
  } else if (style === "setback") {
    inset = dy < 9 ? .29 : dy < 24 ? .15 : 0;
  } else if (style === "spire") {
    inset = .16 * (1 - dy / (shore - top));
  }
  if (u < inset || u > 1 - inset) return;
  if (style === "distant") return [glyph(faceRamp, .21 + .26 * seed, 0), .27, 0, 0];
  const glass = style === "glass" || style === "spire";
  const seam = style === "spire" ? .49 + .11 * dy / (shore - top) : .69;
  const side = u > seam;
  const cornice = dy % (style === "warehouse" ? 16 : 22) < 2.15;
  const upright = dx % (glass ? 6 : 8) < 2.6;
  const window = !upright && !cornice && dy > 5 && hash(Math.floor(x / 7), Math.floor(y / 7)) > .65;
  const edge = u - inset < .08 || Math.abs(u - seam) < .051 || dy < 3;
  const tone = (side ? .13 : .37) + (edge ? .33 : 0) + (cornice ? .18 : 0) + seed * .13;
  const hatch = glass ? (upright ? "|" : side ? ":" : "i")
    : cornice ? "=" : edge ? "|" : side ? (seed > .5 ? "." : "/") : seed > .39 ? "/" : "x";
  return [window ? ":" : seed > .21 ? hatch : glyph(faceRamp, tone, 0),
    tone, window ? .41 + seed * .57 : 0, 1];
}

const bridgeAmber = [255, 197, 120];
const cableWhite = [249, 229, 191];
const towerWhite = [255, 241, 210];
const spacingDistance = (x, spacing) => Math.abs(x - spacing * Math.round(x / spacing));
const deck = x => 356 + .073 * x + .000061 * x * x;
function bridgeAt(x, y, seed) {
  const towerX = 215, farX = 601;
  for (const [cx, top, half] of [[towerX, 242, 41], [farX, 353, 20]]) {
    const dx = x - cx, dy = y - top;
    const ledge = dy % 23 < 2.7;
    if (dy >= -12 && y <= shore + 2 && Math.abs(dx) < half + (ledge ? 2 : 0)) {
      const archX = Math.min(Math.abs(dx + half * .39), Math.abs(dx - half * .39));
      const archHeight = half * .4 + Math.min(1, archX / (half * .29)) * half * .73;
      if (dy < 0 && (Math.abs(dx) < half * .65 || Math.abs(dx) > half * .89)) continue;
      if (archX < half * .28 && dy > archHeight && y < deck(cx) - 5) continue;
      const border = Math.abs(archHeight - dy) < 6 && archX < half * .36;
      const front = dx < half * .55;
      const course = (y + (front ? -.12 : .29) * dx) % 9 < 2;
      const tone = (front ? .51 : .17) + (border ? .25 : 0) + (ledge ? .17 : 0);
      const char = border ? (dx < 0 ? ")" : "(") : ledge ? "=" : course ? "_" : seed > .4 ? "/" : "x";
      const flood = front ? (.51 + .31 * smooth(0, half, dy)) * (1 - .68 * smooth(deck(cx), shore, y))
        : .13 * (1 - smooth(deck(cx), shore, y));
      return [char, tone * (.77 + .31 * seed), flood, 2, towerWhite];
    }
  }
  if (x > 715 || x < -40) return;
  const d = deck(x);
  if (y >= d - 2 && y < d + 10) {
    return [y < d + 2 ? "=" : x % 13 < 6 ? "/" : "X", y < d + 2 ? .66 : .36,
      spacingDistance(x, 19) < 3 && y < d + 3 ? .97 : 0, 2, bridgeAmber];
  }
  const span = (x - towerX) / (farX - towerX);
  const cable = x < towerX ? 243 + (towerX - x) * .44
    : x > farX ? 354 + (x - farX) * .48
    : mix(244, 354, span) + 296 * span * (1 - span);
  const cable2 = cable - 5 + span * 2;
  if (y < d && (Math.abs(y - cable) < 2.5 || Math.abs(y - cable2) < 1.8)) {
    return [x < towerX ? "/" : x < 490 ? "\\" : "-", .74, spacingDistance(x, 16) < 3.3 ? .94 : 0, 2, cableWhite];
  }
  if (y > cable && y < d && (((x - (d - y) * .031) % 13 + 13) % 13 < 2.4
    || (y > d - 34 && ((x + y * .72) % 24) < 2))) {
    return [y > d - 34 && (x + y * .72) % 24 < 2 ? "/" : "|", .42, 0, 2];
  }
}

function architecture(x, y, seed) {
  if (y > shore + 15 || y < 175) return;
  const bridge = bridgeAt(x, y, seed);
  if (bridge) return bridge;
  const edge = waterline(x);
  if (y >= shore - 4 && y < edge && seed > .16 + .42 * smooth(edge - 6, edge, y)) {
    const lamp = waterfrontLights.find(([source, , spread]) => Math.abs(x - source) < spread * .7);
    return [seed > .66 ? "-" : ".", .24 + .28 * seed, lamp && seed > .6 ? lamp[3] : 0, 1];
  }
  const cityX = cityCenter + (x - cityCenter) / cityWidth;
  const cityY = shore + (y - shore) / cityHeight;
  for (const layer of [waterfront, skyline, distant]) {
    const sampleX = layer === skyline ? cityX : x;
    for (const building of layer) {
      if (sampleX < building.x || sampleX > building.x + building.width) continue;
      const detail = buildingAt(sampleX, layer === skyline ? cityY : y, building, seed);
      if (detail) return detail;
    }
  }
}

const clouds = [
  [42,126,255,25,.55], [318,110,242,22,.85], [780,116,237,28,.65],
  [992,188,183,23,.93], [114,199,258,31,.89], [452,215,212,17,.8],
  [717,260,297,17,.91], [884,309,332,13,.84], [379,316,355,13,.81],
  [693,365,472,9,.73], [917,416,382,6,.85]
];

function atmosphere(x, y, drift) {
  const u = x - drift * .92;
  const broad = noise(u * .014, y * .038);
  const wisps = noise(u * .035, y * .105);
  let body = 0, rim = 0;
  for (const [center, altitude, width, thickness, strength] of clouds) {
    if (Math.abs(y - altitude) > thickness + 54 || Math.abs(u - center) > width) continue;
    const dx = (u - center) / width;
    const spine = altitude + 20 * dx + 13 * Math.sin(u * .013 + altitude)
      + 29 * (noise(u * .006 + altitude, 13) - .5);
    const cover = (1 - smooth(.25, 1, Math.abs(dx))) * strength;
    const edge = (y - spine) / thickness + (broad - .5) * 1.23 + (wisps - .5) * .41;
    const fragments = smooth(.19, .66, broad * .7 + wisps * .3);
    body = Math.max(body, cover * fragments * (1 - smooth(.13, 1, Math.abs(edge))));
    rim = Math.max(rim, cover * fragments * (1 - smooth(.04, .46, Math.abs(edge - .74))));
  }
  return [body, rim, broad];
}

let width, height, cells = [], fontSize;
function resize() {
  const cssWidth = canvas.clientWidth, cssHeight = canvas.clientHeight;
  if (!cssWidth || !cssHeight) {
    cells = [];
    return;
  }
  const dpr = Math.min(devicePixelRatio, 2);
  width = canvas.width = Math.round(cssWidth * dpr);
  height = canvas.height = Math.round(cssHeight * dpr);
  const scale = Math.max(cssWidth / 1100, cssHeight / 700);
  const visibleWidth = cssWidth / scale;
  const visibleHeight = cssHeight / scale;
  const cameraX = (1100 - visibleWidth) * (cssWidth / cssHeight < 1 ? .69 : .5);
  const cameraY = shore - visibleHeight * .77;
  const stepX = Math.max(4.15, 4.2 / scale), stepY = stepX * 1.52;
  fontSize = stepX * scale * dpr / .602;
  cells = [];
  for (let y = Math.floor(cameraY / stepY) * stepY; y < cameraY + visibleHeight + stepY; y += stepY) {
    for (let x = Math.floor(cameraX / stepX) * stepX; x < cameraX + visibleWidth + stepX; x += stepX) {
      const seed = hash(Math.round(x * 8), Math.round(y * 8));
      const bank = waterline(x);
      const depth = Math.max(0, y - bank);
      // Sample the actual skyline upside down, with vertical foreshortening
      // and varying lateral offsets so its outline breaks into small facets.
      const reflectedX = x + (noise(x * .043, y * .112) - .5) * (7 + .21 * depth);
      const reflectedY = shore - depth * 1.64;
      const reflection = depth > 0 ? architecture(reflectedX, reflectedY,
        hash(Math.round(reflectedX * 8), Math.round(reflectedY * 8))) : undefined;
      cells.push({
        x, y, seed, px: (x - cameraX) * scale * dpr, py: (y - cameraY) * scale * dpr,
        bank, reflection, detail: architecture(x, y, seed)
      });
    }
  }
}

const chalk = [239, 215, 181], ink = [26, 33, 53], gold = [255, 196, 124];
const airStops = [0, .39, .77, 1];
function frame(elapsed, still = false) {
  if (!cells.length) return;
  const time = elapsed % 60;
  const colors = palette(time);
  const night = smooth(30, 60, time);
  const illumination = smooth(22, 51, time);
  const sunY = mix(179, 490, time / 32);
  const fade = still ? 1 : 1 - Math.max(
    elapsed >= 60 ? 1 - smooth(0, 1.4, time) : 0, smooth(58.7, 60, time)
  );
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.font = `600 ${fontSize}px monospace`;
  ctx.textBaseline = "middle";
  const wash = blend(colors[1], chalk, .35);
  const afterglow = smooth(13, 25, time) * (1 - smooth(35, 54, time));
  let skyColor, previousY;
  for (const { x, y, px, py, seed, bank, reflection, detail } of cells) {
    let mark, tint, alpha;
    if (detail) {
      const [character, tone, lamp, material, lightColor = gold] = detail;
      const lit = illumination * lamp;
      const pinpoint = lit > .52 && (lightColor === cableWhite || lightColor === bridgeAmber);
      mark = pinpoint ? (lightColor === cableWhite ? "*" : "+") : character;
      tint = blend(material === 0 ? colors[2] : wash, lightColor, clamp(lit * 1.28));
      alpha = tone * (1 - .79 * night) + lit * .73;
    } else if (y < Math.min(shore, bank) - 3 * seed) {
      if (previousY !== y) {
        const altitude = clamp(y / shore);
        const band = altitude < airStops[1] ? 0 : altitude < airStops[2] ? 1 : 2;
        skyColor = blend(colors[band], colors[band + 1],
          (altitude - airStops[band]) / (airStops[band + 1] - airStops[band]));
        previousY = y;
      }
      const radius = Math.hypot(x - sunX, (y - sunY) * 1.12);
      const flare = Math.exp(-(((x - sunX) / 270) ** 2 + ((y - Math.min(shore, sunY)) / 124) ** 2))
        * (1 - smooth(36, 57, time));
      const [density, rim, grain] = atmosphere(x, y, elapsed);
      const screen = mix(.51, .81, y / shore) + .19 * flare + .13 * grain;
      const scatteredLight = afterglow * smooth(110, 425, y) * (.32 + .25 * grain);
      if (radius < 16.5 && y < shore && time < 31) {
        mark = radius < 10 ? "#" : "*";
        tint = chalk;
        alpha = .97;
      } else if (seed > .9975 && y < 280 && night > .24) {
        mark = seed > .9993 ? "+" : ".";
        tint = chalk;
        alpha = night * (.65 + .27 * Math.sin(elapsed * 1.4 + x));
      } else if (density > .23 && density > rim * .9) {
        mark = density > .53 ? (seed < .31 ? "x" : "/") : seed > .62 ? "/" : ":";
        tint = blend(colors[6], skyColor, .17);
        alpha = (.86 + .14 * grain) * (1 - .61 * night);
      } else {
        mark = glyph(skyRamp, screen + .24 * rim, (seed - .5) * .14);
        const horizonLight = blend(skyColor, colors[5], scatteredLight);
        tint = blend(blend(horizonLight, colors[4], flare * .69), colors[5], rim * .81);
        alpha = (.88 + .12 * flare) * (1 - .59 * night);
      }
    } else {
      const depth = clamp((y - bank) / 245);
      // Compress the wave spacing into the distance. Crossing waves and
      // short-lived patches of chop break up crests before they span the river.
      const projected = 29 * Math.log1p(Math.max(0, y - bank) / 28);
      const warp = noise(x * .012 - elapsed * .16, projected * .08) - .5;
      const patch = noise(x / (11 + depth * 25) - elapsed * .21, projected * .29 + elapsed * .17);
      const primary = Math.sin(projected * .96 + x * .032 + warp * 5.2 - elapsed * 1.76);
      const cross = Math.sin(projected * 1.74 - x * .061 + warp * 3.2 - elapsed * 2.65);
      const fine = Math.sin(projected * 2.77 + x * .147 + elapsed * 3.24);
      const crest = smooth(-.22, 1.05, (.59 * primary + .32 * cross + .15 * fine) * (.65 + patch * .63));
      const facet = smooth(.33, .76, patch + .15 * cross);
      const displaced = x + (warp * 25 + cross * 8) * (.24 + depth);
      const sunPath = Math.exp(-(((displaced - sunX) / (24 + depth * 112)) ** 2))
        * (1 - smooth(36, 55, time));
      let luminance = 0;
      let reflectedLight = gold;
      for (const [source, tail, spread, power, hue] of waterfrontLights) {
        const beam = (displaced - mix(source, tail, depth)) / (spread + depth * 30);
        if (Math.abs(beam) > 2.3) continue;
        const intensity = power * Math.exp(-(beam ** 2)) * (1 - depth * .58);
        if (intensity > luminance) {
          luminance = intensity;
          reflectedLight = hue;
        }
      }
      const mirroredTone = reflection ? reflection[1] : 0;
      const mirroredLamp = reflection ? reflection[2] : 0;
      const decay = 1 - smooth(13, 135, Math.max(0, y - bank));
      const reflectedWindow = mirroredLamp * decay * (.28 + facet * .72);
      const glint = illumination * luminance * (.16 + facet * .84) * (.16 + crest * .84);
      const cityGlint = illumination * reflectedWindow * (.19 + crest * .81);
      const fromBank = Math.max(0, y - bank);
      const shallows = 1 - smooth(0, 62, fromBank);
      const bankBreak = noise(x * .029, projected * .12);
      const silhouette = (1 - smooth(0, 34, fromBank)) * smooth(.2, .77, bankBreak);
      const airReflection = blend(colors[1], colors[3], .54 + .34 * bankBreak);
      const openWater = blend(colors[1], ink, .24 + depth * .47);
      const ambient = blend(blend(openWater, airReflection, shallows * .91), ink, silhouette * .8);
      const reflectedFacade = blend(ambient, ink, mirroredTone * decay * (.48 + .52 * crest));
      tint = blend(blend(blend(reflectedFacade, colors[4], sunPath * (.27 + facet * .63)),
        reflectedLight, glint), reflection?.[4] ?? gold, clamp(cityGlint * 1.42));
      alpha = (.2 + crest * .63) * (1 - depth * .27) * (1 - night * .59)
        + glint * .77 + cityGlint * .92 + shallows * (.12 + .22 * facet) - silhouette * .15;
      const density = .19 + .53 * crest + .17 * facet + .2 * glint + .27 * cityGlint;
      mark = glyph(waveRamp, density, (seed - .5) * .18);
      if (fromBank < 29 && seed < shallows * .73) {
        mark = silhouette > .53 ? (seed > .24 ? ":" : ".") : crest + glint > .79 ? "-" : seed > .31 ? ":" : ".";
      }
      if (glint > .48 && crest > .59) mark = facet > .71 ? "=" : "-";
    }
    if (mark === " ") continue;
    ctx.fillStyle = rgb(tint, clamp(alpha * fade));
    ctx.fillText(mark, px, py);
  }
}

let request, start, last = -Infinity;
function animate(now) {
  start ??= now;
  if (now - last >= 1000 / 24) {
    frame((now - start) / 1000);
    last = now;
  }
  request = requestAnimationFrame(animate);
}

function play() {
  cancelAnimationFrame(request);
  resize();
  if (motion.matches) {
    frame(32, true);
  } else {
    frame(start === undefined ? 0 : (last - start) / 1000);
    request = requestAnimationFrame(animate);
  }
}

addEventListener("resize", play);
motion.addEventListener("change", play);
play();
