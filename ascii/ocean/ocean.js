"use strict";

const cols = 302, rows = 151;
const cellWidth = 6, cellHeight = 9;
const canvas = document.querySelector("canvas");
canvas.width = cols * cellWidth;
canvas.height = rows * cellHeight;
const ctx = canvas.getContext("2d", { alpha: false });
const background = "#070f17";
ctx.fillStyle = background;
ctx.fillRect(0, 0, canvas.width, canvas.height);
ctx.font = "9px monospace";
ctx.textAlign = "center";
ctx.textBaseline = "middle";

const random = (a, b) => a + Math.random() * (b - a);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const seed = Math.floor(random(0, 2147483647));
const tau = Math.PI * 2;
function hash(x, y) {
  let n = seed ^ Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let u = x - ix, v = y - iy;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  const top = hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u;
  const bottom = hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u;
  return top * (1 - v) + bottom * v;
}

const count = cols * rows;
const light = new Float32Array(count);
const base = new Float32Array(count);
const waterLight = new Float32Array(count);
const hue = new Uint8Array(count);
const terrain = new Uint8Array(count);
const grain = new Float32Array(count);
const displayed = new Uint16Array(count);
const pigments = [
  [64, 131, 150], [146, 179, 175], [98, 119, 139],
  [156, 151, 109], [104, 130, 147], [76, 107, 94], [100, 143, 173]
];
const shades = pigments.map(rgb => Array.from({ length: 32 }, (_, i) => {
  const strength = i / 31 * 1.43;
  return `rgb(${rgb.map((value, channel) => Math.min(255, Math.round(value * strength + [7,15,23][channel]))).join(",")})`;
}));
const ramps = ["'\x60.", ".,:", ":;~", "~-=+", "+ox", "x%#", "#%@"];

for (let x = 0; x < cols; x++) {
  const edge = Math.max(0, 1 - x / 87, (x - 237) / 65);
  const floor = 154 - edge ** 1.45 * 39 - 12 * noise(x / 19, 4);
  for (let y = 0; y < rows; y++) {
    const i = y * cols + x;
    grain[i] = hash(x, y);
    const depth = y / rows;
    const cloud = noise(x / 29, y / 15) * .65 + noise(x / 9, y / 6) * .35;
    base[i] = .095 + .30 * (1 - depth) ** 1.7 * (.48 + cloud) + .13 * cloud;
    if (y >= floor) {
      terrain[i] = 1;
      base[i] = .075 + .26 * noise(x / 5, y / 3) ** 2 + grain[i] * .07;
    }
  }
}

function plot(x, y, value, pigment, visibility = 1) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || x >= cols || y < 0 || y >= rows) return;
  const i = y * cols + x;
  // Blend with the water only. An opaque nearer body still hides the farther swimmer.
  light[i] = waterLight[i] + (value - waterLight[i]) * visibility;
  hue[i] = pigment;
}

const shafts = Array.from({ length: 9 }, () => ({
  origin: random(70, 225), slope: random(-.8, .45),
  width: random(2, 15), strength: random(.06, .23), phase: random(0, tau)
}));
const plankton = Array.from({ length: 230 }, () => ({
  x: random(0, cols), y: random(4, rows), speed: random(.25, 2.3),
  phase: random(0, tau), glow: random(.12, .42)
}));
const kelp = Array.from({ length: 23 }, () => {
  const x = Math.random() < .6 ? random(0, 45) : random(265, 302);
  let foot = rows;
  while (foot > 0 && terrain[(foot - 1) * cols + Math.floor(x)]) foot--;
  return { x, foot: foot + 3, height: random(4, 23), phase: random(0, tau) };
});

// Profiles face right. Fin roots overlap the body so the joints stay attached.
const fish = [
  [[-.49,0],[-.38,-.063],[-.24,-.126],[-.06,-.179],[.15,-.178],[.31,-.129],[.43,-.066],[.49,-.008],[.45,.048],[.34,.106],[.18,.151],[-.03,.154],[-.22,.116],[-.39,.058]],
  [[-.38,-.03],[-.53,-.089],[-.68,-.23],[-.66,-.124],[-.59,-.006],[-.66,.118],[-.68,.214],[-.52,.088],[-.38,.029]],
  [[-.21,-.112],[-.20,-.215],[-.09,-.265],[.079,-.169]],
  [[.21,.049],[.14,.152],[-.021,.216],[.018,.148],[.079,.062]]
];
const shark = [
  [[-.52,0],[-.43,-.041],[-.29,-.078],[-.14,-.12],[.041,-.147],[.202,-.144],[.32,-.12],[.424,-.082],[.51,-.037],[.53,-.017],[.482,.005],[.419,.019],[.403,.053],[.308,.092],[.158,.113],[-.019,.115],[-.22,.086],[-.393,.042]],
  [[-.43,-.026],[-.52,-.068],[-.599,-.144],[-.681,-.324],[-.701,-.36],[-.675,-.177],[-.604,-.048],[-.575,.012],[-.609,.117],[-.678,.226],[-.64,.207],[-.543,.117],[-.494,.042],[-.423,.027]],
  [[-.21,-.091],[-.147,-.202],[-.113,-.317],[-.123,-.365],[-.06,-.332],[-.018,-.262],[-.042,-.163],[.027,-.131]],
  [[.209,.045],[.137,.149],[-.023,.259],[-.179,.304],[-.122,.242],[-.066,.15],[.026,.07]]
];
const whale = [
  [[-.59,.004],[-.49,-.021],[-.39,-.048],[-.29,-.091],[-.17,-.126],[-.02,-.143],[.18,-.15],[.36,-.15],[.472,-.145],[.511,-.124],[.529,-.087],[.533,-.044],[.526,.003],[.507,.043],[.47,.066],[.398,.077],[.269,.087],[.101,.092],[-.075,.089],[-.207,.081],[-.334,.063],[-.445,.037],[-.54,.019]],
  [[-.49,-.017],[-.578,-.026],[-.65,-.066],[-.733,-.102],[-.803,-.096],[-.765,-.061],[-.702,-.022],[-.664,.002],[-.713,.034],[-.775,.082],[-.718,.078],[-.638,.052],[-.567,.025],[-.49,.018]],
  [[-.392,-.044],[-.354,-.083],[-.363,-.099],[-.331,-.088],[-.296,-.064],[-.263,-.056]],
  [[.203,.053],[.144,.112],[.062,.169],[-.048,.207],[-.089,.201],[-.072,.176],[-.025,.136],[.031,.073]]
];

function spawn(kind, opening = false) {
  const direction = Math.random() < .5 ? -1 : 1;
  const size = { whale: [110, 152], shark: [39, 63], school: [5, 11], fish: [5, 17] }[kind];
  const distance = random(0, 1);
  const length = random(...size) * (1 - .32 * distance);
  const speed = kind === "whale" ? random(4, 6) : kind === "shark" ? random(9, 13) : random(6, 14);
  const tint = kind === "whale" ? 6 : kind === "shark" ? 2 : Math.random() < .3 ? 3 : 1;
  const members = Array.from({ length: kind === "school" ? Math.floor(random(7, 19)) : 1 }, (_, i) => {
    const angle = i * 2.39996 + random(-.35, .35);
    const radius = Math.sqrt(i);
    return {
      x: Math.cos(angle) * radius * random(4.7, 7),
      y: Math.sin(angle) * radius * random(2.4, 3.5),
      size: length * random(.76, 1.13), phase: random(0, tau),
      evadeX: 0, evadeY: 0, flash: 0
    };
  });
  const front = Math.max(...members.map(member => member.x + member.size * .57));
  const entry = front + (kind === "school" ? 42 : 4) + (opening ? random(0, 26) : random(0, 14));
  return {
    kind, direction, speed, tint, members, distance, margin: length + 65,
    x: direction > 0 ? -entry : cols + entry,
    y: kind === "whale" ? random(42, 89) : kind === "shark" ? random(61, 111) : random(20, 129),
    phase: random(0, tau), brightness: random(.76, 1.04)
  };
}

const swimmers = [];
for (const [kind, amount] of [["whale", 2], ["shark", 3], ["school", 7], ["fish", 28]]) {
  for (let i = 0; i < amount; i++) swimmers.push(spawn(kind, true));
}
swimmers[0].y = random(46, 59);
swimmers[0].distance = Math.min(swimmers[0].distance, .32);

function drawAnimal(animal, member, time) {
  const { kind, direction, tint, brightness } = animal;
  const large = kind === "whale" || kind === "shark";
  const shape = kind === "whale" ? whale : kind === "shark" ? shark : fish;
  const length = member.size * (animal.scale ?? 1);
  const phase = time * (kind === "whale" ? 1.05 : kind === "shark" ? 2.4 : 5.3) + member.phase;
  const turn = time * .44 + animal.phase;
  const x = animal.x + direction * member.x * (1 + (animal.stretch ?? 0)) + member.evadeX + Math.sin(phase * .31) * (large ? .45 : 1.8);
  const y = animal.y + member.y + member.evadeY + Math.sin(turn) * (large ? 3 : 5) + Math.sin(phase * .4) * .7;
  const height = length * cellWidth / cellHeight;
  const stroke = Math.sin(phase);
  const tailLift = kind === "whale" ? .078 * stroke : .012 * stroke;
  const tailSwing = kind === "whale" ? 0 : .089 * stroke;
  const pitch = Math.cos(turn) * (large ? .062 : .11) + clamp(member.evadeY * direction * .016, -.38, .38);
  const depth = clamp(1.05 - y / rows * .53, .48, 1);
  const visibility = 1 - .70 * animal.distance;
  const bodyTint = animal.distance > .74 ? 0 : tint;

  if (!large && length < 6) {
    plot(x, y, (.66 + member.flash * .36) * depth * brightness, bodyTint, visibility);
    plot(x - direction, y + Math.sin(phase) * .7, .45 * depth, bodyTint, visibility);
    return;
  }

  for (const part of [2, 1, 0, 3]) {
    const points = shape[part].map(([u, v]) => {
      const flex = clamp((-u - .26) / .5, 0, 1) ** 2;
      const finSweep = part === 3 ? Math.sin(phase * .59) * Math.max(0, v - .08) * (kind === "whale" ? .08 : .20) : 0;
      return [
        x + direction * (u + flex * tailSwing + finSweep) * length,
        y + (v + u * pitch + flex * tailLift + finSweep * .53) * height
      ];
    });
    const top = Math.max(0, Math.ceil(Math.min(...points.map(p => p[1]))));
    const bottom = Math.min(rows - 1, Math.floor(Math.max(...points.map(p => p[1]))));
    for (let row = top; row <= bottom; row++) {
      const crossings = [];
      for (let a = 0, b = points.length - 1; a < points.length; b = a++) {
        const [ax, ay] = points[a], [bx, by] = points[b];
        if ((ay > row) !== (by > row)) crossings.push(ax + (bx - ax) * (row - ay) / (by - ay));
      }
      crossings.sort((a, b) => a - b);
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const left = Math.max(0, Math.ceil(crossings[k]));
        const right = Math.min(cols - 1, Math.floor(crossings[k + 1]));
        for (let col = left; col <= right; col++) {
          const u = (col - x) * direction / length;
          const v = (row - y) / height - u * pitch;
          const texture = grain[row * cols + col];
          const dorsalLight = Math.exp(-((v + .095) ** 2) / .009);
          let value = .41 + .16 * dorsalLight + texture * .075 + member.flash * .38;
          let pigment = member.flash > .23 ? 1 : bodyTint;
          if (part === 0) {
            const bellyEdge = kind === "shark" ? .02 + .085 * u ** 2 : .043;
            const belly = clamp((v - bellyEdge) * 22, 0, 1) * clamp((u + .36) * 6, 0, 1);
            value += (large ? .36 : .24) * belly;
            if (large && belly > .33 && animal.distance < .74) pigment = 4;

            if (kind === "whale") {
              // The jaw line arcs back from the snout above the pleated throat.
              const jaw = .024 + .10 * (.51 - u) - .24 * (.51 - u) ** 2;
              if (u > .22 && Math.abs(v - jaw) < 1 / height) value *= .53;
              if (u > .055 && belly > .48 && v < .093) {
                value -= .08 * Math.max(0, Math.cos((v + .09 * u ** 2) * 290)) ** 8;
              }
              // Blue whales have irregular blue-gray mottling across the back and flanks.
              const mottle = noise(u * 24 + animal.phase * 8, v * 31);
              value += (mottle - .46) * .19;
              if (v < -.08 && u > .34) value += .06;
            }
            if (kind === "shark") {
              const jaw = .023 + .20 * (.435 - u);
              if (u > .30 && u < .46 && Math.abs(v - jaw) < .68 / height) value *= .45;
              const gill = (u + .24 * v - .075) * 112;
              if (u > .068 && u < .255 && v > -.031 && v < .067 && Math.cos(gill) > .38) value *= .58;
            }
          } else {
            value *= part === 3 ? .88 : .81;
            if (kind === "whale" && part === 3 && v > .12 && u > .065 - v * .64) {
              value += .22;
              if (animal.distance < .74) pigment = 4;
            }
          }
          plot(col, row, depth * brightness * value * (large ? 1.59 : 1.28), pigment, visibility);
        }
      }
    }
  }

  const eye = kind === "whale" ? .355 : .39;
  const eyeX = x + direction * eye * length;
  const eyeY = y + ((kind === "whale" ? -.017 : -.057) + eye * pitch) * height;
  if (large) plot(eyeX - direction, eyeY - 1, .62 * depth, bodyTint, visibility);
  plot(eyeX, eyeY, .13, bodyTint, visibility);
}

let surge = { start: 3, y: random(44, 118), direction: 1 };
function currentAt(x, y, time) {
  const age = time - surge.start;
  if (age < 0 || age > 22) return 0;
  const center = surge.direction > 0 ? -75 + age * 21 : cols + 75 - age * 21;
  const dx = (x - center) / 57;
  const dy = (y - surge.y) / 39;
  return surge.direction * Math.exp(-dx * dx - dy * dy) * Math.sin(Math.PI * age / 22);
}

function updateSchool(school, sharks, time, delta) {
  school.stretch = Math.abs(currentAt(school.x, school.y, time)) * .68;
  for (const member of school.members) {
    const x = school.x + school.direction * member.x * (1 + school.stretch);
    const y = school.y + member.y;
    let pressure = 0, targetX = 0, targetY = 0;
    for (const shark of sharks) {
      const nose = shark.x + shark.direction * shark.members[0].size * .43;
      const dx = x - nose;
      const dy = y - shark.y - Math.sin(time * .44 + shark.phase) * 3;
      const proximity = Math.hypot(dx / 37, dy / 22);
      const threat = clamp(1 - proximity, 0, 1)
        * clamp(1 - Math.abs(shark.distance - school.distance) / .36, 0, 1);
      if (threat <= pressure) continue;
      pressure = threat;
      targetX = shark.direction * 21 * threat + dx * .24 * threat;
      targetY = (dy < 0 ? -1 : 1) * 32 * threat;
    }
    const response = 1 - Math.exp(-delta * (pressure > .01 ? 4 : 1.25));
    const previousY = member.evadeY;
    member.evadeX += (targetX - member.evadeX) * response;
    member.evadeY += (targetY - member.evadeY) * response;
    const bank = clamp(Math.abs(member.evadeY - previousY) / (25 * delta), 0, 1);
    member.flash = Math.max(member.flash * Math.exp(-delta * 5), bank * clamp(pressure * 3, 0, 1));
  }
}

let nextWhale = random(19, 31);
let closeWhale;
let nextVisitor = random(7, 14);
let visitors = [];

function updateEncounters(time, delta) {
  if (!closeWhale && time >= nextWhale) {
    closeWhale = spawn("whale");
    closeWhale.x = closeWhale.direction > 0 ? -135 : cols + 135;
    closeWhale.y = random(53, 90);
    closeWhale.speed = random(15, 20);
  }
  if (closeWhale) {
    closeWhale.x += closeWhale.direction * closeWhale.speed * delta;
    const approach = Math.exp(-(((closeWhale.x - cols / 2) / 145) ** 2));
    closeWhale.distance = .86 - .82 * approach;
    closeWhale.scale = .76 + .98 * approach;
    if (closeWhale.x < -150 || closeWhale.x > cols + 150) {
      closeWhale = undefined;
      nextWhale = time + random(42, 78);
    }
  }
  if (!visitors.length && time >= nextVisitor) {
    const kind = Math.random() < .5 ? "ray" : "jelly";
    const direction = Math.random() < .5 ? -1 : 1;
    visitors = Array.from({ length: kind === "ray" ? 1 : Math.floor(random(3, 7)) }, () => ({
      kind, direction, distance: random(.25, .67), phase: random(0, tau),
      size: kind === "ray" ? random(13, 20) : random(2.6, 5.4),
      speed: kind === "ray" ? random(8, 12) : random(2.7, 4.4),
      x: direction > 0 ? -random(10, 38) : cols + random(10, 38),
      y: kind === "ray" ? random(107, 119) : random(112, 150)
    }));
    nextVisitor = time + random(39, 65);
  }
  for (const visitor of visitors) {
    const drift = currentAt(visitor.x, visitor.y, time);
    visitor.x += delta * (drift * 2 + visitor.direction * visitor.speed + (visitor.kind === "jelly" ? Math.sin(time * .5 + visitor.phase) * .55 : 0));
    if (visitor.kind === "jelly") visitor.y -= delta * visitor.speed * (.85 + .3 * Math.sin(time * 2 + visitor.phase));
  }
  visitors = visitors.filter(visitor => visitor.x > -45 && visitor.x < cols + 45 && visitor.y > -10);
}

function drawVisitor(visitor, time) {
  const { x, y, size, phase, direction, distance } = visitor;
  const beat = Math.sin(time * 2.3 + phase);
  const visibility = 1 - distance * .68;
  if (visitor.kind === "ray") {
    for (let trail = 0; trail < size * 1.15; trail++) {
      plot(x - direction * (size * .57 + trail), y + Math.sin(trail * .18 - time * 2) * trail * .08, .32, 2, visibility);
    }
    for (let dx = -size; dx <= size; dx++) {
      const profile = 1 - Math.abs(dx / size);
      const wing = Math.sin(time * 2.5 - dx * .14 + phase) * (1 - profile) * 4;
      const thickness = 1 + profile * 4.1;
      for (let dy = -thickness; dy <= thickness; dy++) {
        plot(x + direction * dx, y + wing + dy, .38 + profile * .30 - Math.abs(dy) * .036, 4, visibility);
      }
    }
    return;
  }
  const radius = size * (1 + beat * .13);
  for (let tentacle = -2; tentacle <= 2; tentacle++) {
    for (let h = 0; h < size * (2.1 - Math.abs(tentacle) * .22); h += .75) {
      const sway = Math.sin(h * .48 - time * 2 + tentacle + phase) * h * .22;
      plot(x + tentacle * radius * .31 + sway, y + h, .39 - h * .009, 4, visibility * .65);
    }
  }
  for (let dx = -radius; dx <= radius; dx++) {
    const crown = Math.sqrt(Math.max(0, 1 - (dx / radius) ** 2)) * size * .76;
    for (let dy = -crown; dy <= .5; dy++) {
      plot(x + dx, y + dy, dy < -crown + 1 || dy > -.8 ? .66 : .41, 4, visibility);
    }
  }
}

function paintWater(time, delta) {
  const beams = shafts.map(beam => ({
    ...beam, center: beam.origin + Math.sin(time * .18 + beam.phase) * 8,
    glow: beam.strength * (.72 + .28 * Math.sin(time * .57 + beam.phase))
  }));
  for (let y = 0; y < rows; y++) {
    const fade = (1 - y / rows) ** 2.4;
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      light[i] = base[i];
      hue[i] = terrain[i] ? 5 : 0;
      if (terrain[i]) continue;
      let glow = 0;
      for (const beam of beams) {
        const distance = Math.abs(x - beam.center - beam.slope * y);
        const weight = Math.max(0, 1 - distance / (beam.width + y * .16));
        glow += weight ** 2 * beam.glow;
      }
      const surface = 8 + Math.sin(x * .039 - time * .55) * 2.4 + Math.sin(x * .111 + time * .8) * .95;
      const ripple = Math.sin(x * .161 + y * 1.18 - time * 1.62 + Math.sin(x * .063 + time * .69) * 2.7);
      light[i] += glow * fade + Math.max(0, 1 - Math.abs(y - surface) / 12) * (.12 + Math.max(0, ripple) ** 4 * .22);
      if (y < surface + 3 && ripple > .4) hue[i] = 1;
    }
  }

  for (const mote of plankton) {
    mote.x = (mote.x + delta * (mote.speed + currentAt(mote.x, mote.y, time) * 7) + cols) % cols;
    const x = mote.x;
    const y = mote.y + Math.sin(mote.phase + time * .46) * 2;
    const col = Math.round(x) % cols;
    const row = Math.round(y);
    const i = row * cols + col;
    if (row >= 0 && row < rows && !terrain[i]) plot(col, row, Math.max(light[i], mote.glow * (.73 + .27 * Math.sin(time * 1.3 + mote.phase))), 0);
  }
}

function drawKelp(time) {
  for (const stalk of kelp) {
    const drift = currentAt(stalk.x, stalk.foot - stalk.height * .6, time);
    for (let h = 0; h < stalk.height; h += .65) {
      const bend = (Math.sin(time * 1.2 - h * .19 + stalk.phase) * .24 + drift * .42) * h;
      const x = stalk.x + bend;
      const y = stalk.foot - h;
      plot(x, y, .31 - h * .004, 5);
      const leaf = Math.sin(h * 1.18 + stalk.phase);
      for (let tip = 1; tip < Math.abs(leaf) * (1 + h * .18); tip++) {
        plot(x + Math.sign(leaf) * tip, y - tip * .44, .31 - tip * .045, 5);
      }
    }
  }
}

function drawGrid(tick) {
  for (let i = 0; i < count; i++) {
    // Independent phases keep even the deepest water and all silhouettes flickering.
    const flicker = hash(i, tick + Math.floor(grain[i] * 313));
    const value = clamp(.018 + light[i] + (flicker - .5) * .085, .035, 1);
    const ramp = ramps[Math.floor(clamp(value * 7, 0, 6))];
    const glyph = ramp.charCodeAt(Math.floor(hash(i + 892, tick) * ramp.length));
    const shade = Math.max(2, Math.round(value * 31));
    const color = hue[i] * 32 + shade;
    const cell = color * 128 + glyph;
    if (displayed[i] === cell) continue;
    displayed[i] = cell;
    const x = i % cols * cellWidth;
    const y = Math.floor(i / cols) * cellHeight;
    ctx.fillStyle = background;
    ctx.fillRect(x, y, cellWidth, cellHeight);
    ctx.fillStyle = shades[hue[i]][shade];
    ctx.fillText(String.fromCharCode(glyph), x + cellWidth / 2, y + cellHeight / 2);
  }
}

let lastTime;
let time = 0;
function frame(now) {
  requestAnimationFrame(frame);
  lastTime ??= now - 42;
  const elapsed = (now - lastTime) / 1000;
  if (elapsed < .04) return;
  lastTime = now;
  const delta = Math.min(elapsed, .085);
  time += delta;
  if (time > surge.start + 22) {
    surge = { start: time + random(5, 15), y: random(44, 123), direction: Math.random() < .5 ? -1 : 1 };
  }
  paintWater(time, delta);
  waterLight.set(light);
  for (let i = 0; i < swimmers.length; i++) {
    const animal = swimmers[i];
    animal.x += animal.direction * animal.speed * delta;
    const exit = animal.direction > 0 ? animal.x - cols : -animal.x;
    if (exit > animal.margin) {
      swimmers[i] = spawn(animal.kind);
    }
  }
  const sharks = swimmers.filter(animal => animal.kind === "shark");
  for (const school of swimmers) {
    if (school.kind === "school") updateSchool(school, sharks, time, delta);
  }
  updateEncounters(time, delta);
  const backToFront = [...swimmers, ...visitors];
  if (closeWhale) backToFront.push(closeWhale);
  backToFront.sort((a, b) => b.distance - a.distance);
  for (const animal of backToFront) {
    if (animal.members) {
      for (const member of animal.members) drawAnimal(animal, member, time);
    } else {
      drawVisitor(animal, time);
    }
  }
  drawKelp(time);
  drawGrid(Math.floor(time * 17));
}
requestAnimationFrame(frame);
