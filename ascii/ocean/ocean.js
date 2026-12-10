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
ctx.font = '10.4px Menlo, "DejaVu Sans Mono", monospace';
ctx.textBaseline = "alphabetic";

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
  [156, 151, 109], [104, 130, 147], [76, 107, 94], [100, 143, 173], [154, 100, 112], [158, 104, 75]
];
const shades = pigments.map(rgb => Array.from({ length: 32 }, (_, i) => {
  const strength = i / 31 * 1.43;
  return `rgb(${rgb.map((value, channel) => Math.min(255, Math.round(value * strength + [7,15,23][channel]))).join(",")})`;
}));
const ramps = ["'\x60.", ".,:", ":;i", "+;x", "+ox", "x%#", "#%@"];

function seabedY(x) {
  x = clamp(x, 0, cols - 1);
  const edge = Math.max(0, 1 - x / 87, (x - 237) / 65);
  return 154 - edge ** 1.45 * 39 - 12 * noise(x / 19, 4);
}

for (let x = 0; x < cols; x++) {
  const floor = seabedY(x);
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

function updateSchool(school, schools, sharks, time, delta) {
  school.stretch = Math.abs(currentAt(school.x, school.y, time)) * .68;
  const partner = schools.find(other => other !== school && other.direction === school.direction
    && Math.abs(other.distance - school.distance) < .29 && Math.abs(other.y - school.y) < 18
    && Math.abs(other.x - school.x) < 47 && school.x > 40 && school.x < cols - 40);
  const gather = partner ? .8 * clamp(1 - Math.abs(partner.x - school.x) / 47, 0, 1) : 0;
  for (const member of school.members) {
    const x = school.x + school.direction * member.x * (1 + school.stretch);
    const y = school.y + member.y;
    const orbit = time * 1.75 + member.phase;
    let pressure = 0;
    let targetX = partner ? ((school.x + partner.x) / 2 - x + Math.cos(orbit) * 12) * gather : 0;
    let targetY = partner ? ((school.y + partner.y) / 2 - y + Math.sin(orbit) * 9) * gather : 0;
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
    member.flash = Math.max(member.flash * Math.exp(-delta * 5), bank * clamp(pressure * 3, 0, 1), gather * .47 * Math.max(0, Math.cos(orbit)) ** 3);
  }
}

let nextWhale = random(19, 31);
let closeWhale;
const visitorTypes = {
  ray: [1, 27, 33, 11, 15, 96, 104],
  dolphin: [4, 15, 22, 23, 27, 13, 26],
  flying: [7, 5, 8, 24, 29, 15, 20],
  puffer: [1, 12, 17, 8, 11, 88, 108],
  squid: [1, 23, 30, 11, 15, 73, 102],
  angler: [1, 12, 17, 9, 13, 103, 117],
  jelly: [5, 3, 6, 6, 9, 105, 130]
};
const openingVisitors = ["ray", "angler"];
let visitorQueue = [];
let nextVisitor = 1;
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
  if (time >= nextVisitor) {
    if (!visitorQueue.length) {
      visitorQueue = Object.keys(visitorTypes);
      for (let i = visitorQueue.length - 1; i > 0; i--) {
        const j = Math.floor(random(0, i + 1));
        [visitorQueue[i], visitorQueue[j]] = [visitorQueue[j], visitorQueue[i]];
      }
    }
    const kind = openingVisitors.shift() ?? visitorQueue.pop();
    const [count, minSize, maxSize, minSpeed, maxSpeed, top, bottom] = visitorTypes[kind];
    const direction = Math.random() < .5 ? -1 : 1;
    const band = random(top, bottom);
    const speed = random(minSpeed, maxSpeed);
    const depth = kind === "squid" ? .67 : random(.12, .38);
    for (let i = 0; i < count; i++) {
      const size = random(minSize, maxSize);
      const entry = maxSize * (kind === "squid" ? 2.1 : 1.25) + 5 + i * random(7, 12);
      visitors.push({
        kind, direction, size, speed: speed + random(-1, 1), distance: depth,
        phase: random(0, tau), x: direction > 0 ? -entry : cols + entry,
        y: band + random(-2, 2)
      });
    }
    nextVisitor = time + (openingVisitors.length ? random(4, 6) : random(9, 14));
  }
  for (const visitor of visitors) {
    const drift = currentAt(visitor.x, visitor.y, time);
    const progress = visitor.direction > 0 ? visitor.x : cols - visitor.x;
    visitor.x += delta * (drift * 2 + visitor.direction * visitor.speed);
    if (visitor.kind === "jelly" && progress > 0) visitor.y -= delta * 2.6;
  }
  visitors = visitors.filter(({ x, y, size, direction }) =>
    (direction > 0 ? x - cols : -x) < size * 2.4 + 8 && y > -20);
}

// Side-on profiles in body lengths. The second contour carries the moving fin or tail.
const visitorProfiles = {
  ray: [
    [[-.79,.01],[-.52,-.05],[-.22,-.15],[.12,-.19],[.43,-.14],[.73,-.045],[.82,.018],[.50,.095],[.22,.11],[-.08,.14],[-.43,.096]],
    [[-.58,.035],[-.28,.08],[.09,.06],[-.21,.25],[-.53,.36],[-.82,.38],[-.68,.24]]
  ],
  dolphin: [
    [[-.76,.012],[-.55,-.062],[-.30,-.145],[.02,-.185],[.31,-.166],[.49,-.102],[.55,-.027],[.73,-.006],[.76,.033],[.55,.065],[.32,.133],[.04,.143],[-.28,.103],[-.53,.049]],
    [[-.24,-.122],[-.12,-.23],[-.10,-.35],[-.025,-.32],[.025,-.24],[.002,-.162]],
    [[.16,.072],[.05,.184],[-.16,.258],[-.13,.205],[-.042,.103]],
    [[-.69,0],[-.92,-.17],[-1.04,-.19],[-.94,-.069],[-.90,.008],[-1.015,.15],[-.91,.128]]
  ],
  flying: [
    [[-.72,0],[-.29,-.105],[.18,-.14],[.58,-.066],[.7,0],[.49,.09],[.04,.11],[-.39,.063]],
    [[-.53,0],[-.91,-.23],[-.84,-.034],[-.94,.29],[-.65,.09]],
    [[.31,.04],[.04,.16],[-.34,.40],[-.62,.45],[-.53,.29],[-.21,.08]]
  ],
  puffer: [
    [[-.72,.015],[-.50,-.12],[-.33,-.32],[-.06,-.43],[.23,-.42],[.49,-.31],[.65,-.16],[.73,-.066],[.80,-.049],[.80,.031],[.71,.083],[.59,.24],[.36,.36],[.11,.41],[-.18,.37],[-.41,.24],[-.57,.09]],
    [[-.64,.01],[-.84,-.17],[-.99,-.21],[-.93,-.05],[-.98,.17],[-.85,.15]],
    [[.18,.07],[.01,.12],[-.18,.24],[-.19,.14],[-.10,.064]]
  ],
  squid: [
    [[-.80,-.01],[-.56,-.21],[-.21,-.22],[.27,-.15],[.46,-.09],[.65,-.11],[.77,-.04],[.78,.07],[.57,.13],[.39,.10],[-.05,.151],[-.51,.117]],
    [[-.80,-.02],[-.60,-.37],[-.46,-.35],[-.18,-.12],[-.51,.11],[-.63,.27]]
  ],
  angler: [
    [[-.73,.02],[-.49,-.10],[-.30,-.28],[-.04,-.42],[.28,-.43],[.56,-.33],[.72,-.17],[.77,-.07],[.57,-.05],[.37,.02],[.69,.06],[.79,.16],[.67,.29],[.40,.38],[.02,.38],[-.31,.24],[-.55,.10]],
    [[-.55,.01],[-.85,-.19],[-.93,-.11],[-.86,.02],[-.93,.21],[-.79,.16]]
  ]
};

function drawVisitor(visitor, time) {
  const { x, y, size, phase, direction, distance, kind } = visitor;
  const beat = Math.sin(time * 2.3 + phase);
  const visibility = 1 - distance * .54;
  // Jet propulsion carries the squid mantle-first, with its arms streaming behind.
  const facing = kind === "squid" ? -direction : direction;
  const ink = (u, v, light, tint = 4, opacity = visibility) => plot(x + facing * u, y + v, light, tint, opacity);
  const line = (x0, y0, x1, y1, value, tint) => {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5);
    for (let i = 0; i <= steps; i++) {
      const t = i / Math.max(1, steps);
      ink(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, value, tint);
    }
  };

  if (kind !== "jelly") {
    const progress = direction > 0 ? x : cols - x;
    const jump = Math.max(0, 1 - ((progress - cols * (.43 + .07 * Math.sin(phase))) / 31) ** 2);
    const lift = kind === "flying" ? (2 - y) * jump : kind === "dolphin" ? 6 * Math.sin(progress * .031 + phase) : beat * 1.2;
    const scaleY = size * cellWidth / cellHeight;
    if (kind === "ray") {
      let previous = [-size * .69, lift + .8];
      for (let u = 1; u <= size * 1.16; u++) {
        const next = [-size * .69 - u, lift + .8 + Math.sin(u * .16 - time * 2) * u * .095];
        line(...previous, ...next, .44, 4);
        previous = next;
      }
    }

    const profiles = visitorProfiles[kind];
    for (let part = 0; part < profiles.length; part++) {
      const contour = profiles[part].map(([u, v]) => {
        const flex = kind === "ray" ? beat * Math.abs(v) * .33
          : kind === "dolphin" ? beat * clamp((-u - .28) / .76, 0, 1) ** 2 * .16
          : kind === "flying" && part === 2 ? v * (jump - 1) * .72
          : kind === "puffer" && part > 0 ? beat * Math.abs(u) * .12 : 0;
        return [u, v + flex];
      });
      const top = Math.floor(Math.min(...contour.map(point => point[1])) * scaleY);
      const bottom = Math.ceil(Math.max(...contour.map(point => point[1])) * scaleY);
      for (let row = top; row <= bottom; row++) {
        const v = row / scaleY;
        const crossings = [];
        for (let i = 0, j = contour.length - 1; i < contour.length; j = i++) {
          const [ax, ay] = contour[j], [bx, by] = contour[i];
          if ((ay > v) !== (by > v)) crossings.push((ax + (bx - ax) * (v - ay) / (by - ay)) * size);
        }
        crossings.sort((a, b) => a - b);
        for (let i = 0; i + 1 < crossings.length; i += 2) {
          for (let u = Math.ceil(crossings[i]); u <= crossings[i + 1]; u++) {
            const grain = noise(u * .26 + phase, row * .5);
            const flank = Math.exp(-((v + .075) ** 2) / .027);
            let value = .42 + .29 * flank + .09 * grain - .09 * Math.min(1, part);
            const tint = kind === "squid" ? 7 : kind === "puffer" && v < .17 ? 3 : v > .065 && part === 0 ? 1 : 4;
            if (kind === "puffer" && part === 0 && v < .22 && grain > .58) value -= .21;
            if (kind === "angler") value += .12 * u / size;
            ink(u, lift + row, value, tint);
          }
        }
      }
    }

    if (kind === "squid") {
      const reach = size * 1.35;
      for (let arm = -3; arm <= 3; arm++) {
        for (let u = 0; u < reach * (1 - Math.abs(arm) * .15); u += .45) {
          ink(size * .66 + u, lift + arm * (.65 + u * .085) + Math.sin(u * .32 - time * 4 + phase) * u * .115, .63 - u / reach * .16, 7);
        }
      }
    }
    if (kind === "angler") {
      let previous = [size * .12, lift - size * .25];
      for (let i = 1; i <= 16; i++) {
        const t = i / 16;
        const next = [size * (.12 + .76 * t), lift - size * (.25 + .46 * Math.sin(t * 2.22))];
        line(...previous, ...next, .61, 1);
        previous = next;
      }
      const [tipX, tipY] = previous;
      for (let u = -2; u <= 2; u++) {
        for (let v = -2; v <= 2; v++) {
          const radius = Math.hypot(u, v * 1.45);
          if (radius < 2.8) ink(tipX + u, tipY + v, 1.19 - radius * .20 + beat * .08, 1);
        }
      }
      for (let u = .48; u < .75; u += .1) ink(size * u, lift + 1, .68, 1);
    }
    if (kind === "flying" && Math.abs(jump - .48) < .21) {
      for (let n = 1; n <= 4; n++) ink(-n * 1.8, 8 - y - Math.sin(n + phase) * 2, .67 - n * .06, 1);
    }
    const eye = kind === "ray" ? .47 : .51;
    ink(size * eye, lift - 1, .22, 4);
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

function spawnStarfish(direction, delay) {
  const radius = random(4.8, 7.1);
  return { direction, radius, x: direction > 0 ? -radius - 1 : cols + radius,
    speed: random(.65, 1.2), angle: random(0, tau), delay };
}

const starfish = [spawnStarfish(1, 0), spawnStarfish(-1, 3), spawnStarfish(1, 17)];

function drawStarfish(time, delta) {
  for (let i = 0; i < starfish.length; i++) {
    const star = starfish[i];
    if (time < star.delay) continue;
    const { direction, radius, angle } = star;
    star.x += direction * star.speed * delta;
    if ((direction > 0 ? star.x - cols : -star.x) > radius + 2) {
      starfish[i] = spawnStarfish(-direction, time + random(3, 12));
      continue;
    }
    const y = seabedY(star.x) + 4;
    const spin = angle + .07 * Math.sin(time * .6 + angle);
    const armAngle = tau / 5;
    const heightRatio = cellWidth / cellHeight;
    for (let row = Math.ceil(y - radius * heightRatio); row <= y + radius * heightRatio; row++) {
      for (let col = Math.ceil(star.x - radius); col <= star.x + radius; col++) {
        const dx = col - star.x;
        const dy = (row - y) / heightRatio;
        const theta = Math.atan2(dy, dx) - spin;
        const arm = Math.round(theta / armAngle);
        const gap = theta - arm * armAngle;
        const distance = Math.hypot(dx, dy);
        const reach = radius * (.91 + .07 * Math.sin(arm * armAngle + time * 1.3 + angle));
        const along = distance * Math.cos(gap);
        const across = distance * Math.abs(Math.sin(gap));
        const width = radius * .24 * (1 - along / reach) ** .7;
        if (distance > radius * .31 && (along >= reach || across > width)) continue;
        const ridge = Math.max(0, 1 - across / (radius * .20));
        plot(col, row, .43 + .17 * ridge + .09 * hash(col, row), 8);
      }
    }
  }
}

const crabs = [
  { x: -13, direction: 1, size: 5.8, phase: random(0, tau) },
  { x: cols + 23, direction: -1, size: 5.1, phase: random(0, tau) }
];

function drawCrabs(time, delta) {
  for (const crab of crabs) {
    const { direction, size, phase } = crab;
    const step = time * 7 + phase;
    crab.x += direction * delta * (2.0 + .85 * Math.sin(step));
    if ((direction > 0 ? crab.x - cols : -crab.x) > 16) {
      crab.x = direction > 0 ? -random(14, 35) : cols + random(14, 35);
    }
    const y = seabedY(crab.x) + 3;
    for (const side of [-1, 1]) {
      for (let leg = 0; leg < 4; leg++) {
        const stride = Math.sin(step + leg * 1.38 + side);
        const hip = side * (size - leg * .85);
        const foot = side * (size + 3.8 - leg * 1.05 + stride);
        const drop = 4.1 + leg * .40 - Math.max(0, stride);
        for (let t = 0; t <= 1; t += .13) {
          plot(crab.x + hip + (foot - hip) * t, y + 1 + drop * t - Math.sin(t * Math.PI) * 1.4, .49, 8);
        }
      }
      const clawX = crab.x + side * (size + 1);
      const clawY = y - 2.5 + Math.sin(step * .45 + side) * .8;
      plot(clawX - side, clawY + 1, .59, 8);
      plot(clawX, clawY, .71, 8);
      plot(clawX + side, clawY - 1, .69, 8);
      plot(clawX + side * 1.7, clawY + .5, .64, 8);
    }
    for (let u = -size; u <= size; u += .7) {
      const shell = Math.sqrt(Math.max(0, 1 - (u / size) ** 2));
      for (let v = -2.7 * shell; v <= 1.8 * shell; v += .65) {
        plot(crab.x + u, y + v, .52 + .15 * shell - .045 * v + .08 * hash(Math.round(u), Math.round(v)), 8);
      }
    }
    for (const side of [-1, 1]) plot(crab.x + side * size * .39, y - 2.7, .22, 8);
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
    ctx.fillText(String.fromCharCode(glyph), x, y + 7.6, cellWidth);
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
  const schools = swimmers.filter(animal => animal.kind === "school");
  for (const school of schools) updateSchool(school, schools, sharks, time, delta);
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
  drawStarfish(time, delta);
  drawCrabs(time, delta);
  drawKelp(time);
  drawGrid(Math.floor(time * 17));
}
requestAnimationFrame(frame);
