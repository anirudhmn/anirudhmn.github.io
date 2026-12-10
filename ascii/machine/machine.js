"use strict";

const cols = 302;
const rows = 151;
const cellWidth = 6;
const cellHeight = 9;
const canvas = document.querySelector("canvas");
canvas.width = cols * cellWidth;
canvas.height = rows * cellHeight;
const ctx = canvas.getContext("2d", { alpha: false });
ctx.font = "9px monospace";
ctx.textBaseline = "top";

const tau = 2 * Math.PI;
const scale = 55;
const tilt = .57;
const elevation = Math.sqrt(1 - tilt * tilt);
const centerX = 151;
const centerY = 88;
const wallZ = -2.8;
const wallY = centerY + wallZ * scale * tilt;
const count = cols * rows;
const depth = new Float32Array(count);
const value = new Float32Array(count);
const material = new Uint8Array(count);
const wetness = new Float32Array(count);
const grain = Float32Array.from({ length: count }, (_, i) => hash(i));
const floorTone = new Float32Array(count);
const stain = new Float32Array(count);
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

function hash(i) {
  i = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  i = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  return ((i ^ (i >>> 16)) >>> 0) / 4294967296;
}

const palettes = [
  [[12, 12, 17], [101, 108, 116], [239, 234, 219]], // porcelain and glass
  [[18, 7, 15], [116, 20, 39], [173, 58, 59]],     // oxblood and garnet
  [[7, 9, 14], [48, 57, 68], [155, 174, 176]],      // graphite
  [[21, 20, 26], [102, 109, 111], [242, 228, 201]], // brushed steel
  [[7, 23, 22], [27, 113, 98], [161, 241, 194]],    // status lamps
  [[37, 18, 23], [112, 62, 63], [178, 132, 126]]   // residue on the white floor
];
const shades = palettes.map(([dark, mid, light]) => Array.from({ length: 64 }, (_, i) => {
  const t = i / 63 * 2;
  const a = t < 1 ? dark : mid;
  const b = t < 1 ? mid : light;
  const mix = t < 1 ? t : t - 1;
  return '#' + a.map((channel, k) => Math.round(channel + (b[k] - channel) * mix)
    .toString(16).padStart(2, '0')).join('');
}));

for (let row = 0; row < rows; row++) {
  for (let col = 0; col < cols; col++) {
    const i = row * cols + col;
    const x = (col + .5 - centerX) / scale;
    const z = (row + .5 - centerY) / (scale * tilt);
    const sideGlass = Math.min(Math.abs(x + 2.43), Math.abs(x - 2.42));
    const glass = sideGlass < .025 ? -.105 : sideGlass < .044 ? .057 : 0;
    const light = Math.exp(-((x + .74) ** 2) / 1.7);
    if (row < wallY) {
      const wallHeight = (wallY - row) / (scale * elevation);
      const seam = Math.min(Math.abs(x + 1.86), Math.abs(x - 1.79));
      floorTone[i] = .51 + .24 * light - .15 * wallHeight + glass
        + (seam < .024 ? -.1 : seam < .043 ? .055 : 0);
      const spray = hash(Math.floor(col / 2) + 321 * row);
      stain[i] = spray > .91 + Math.min(.09, wallHeight * .22)
        ? .23 + grain[i] * .17 : 0;
    } else {
      const joint = Math.abs(row - wallY) < 1 || Math.abs(x + .07 * z - 1.8) < .014;
      floorTone[i] = .61 + .18 * light + glass - (joint ? .21 : 0)
        - .035 * Math.max(0, z);
    }
  }
}

// A shallow layer on the floor. Neighboring cells exchange the same amount
// of liquid in opposite directions, so neither spreading nor scraping adds mass.
const fluidSize = 112;
const fluidSpacing = .05;
const fluidCenter = (fluidSize - 1) / 2;
const fluidCount = fluidSize ** 2;
const floorHeight = new Float32Array(fluidCount);
const liquid = new Float32Array(fluidCount);
const change = new Float32Array(fluidCount);
const underBlade = new Float32Array(fluidCount);
const disturbance = new Float32Array(fluidCount);
const residue = new Float32Array(fluidCount);
const fluidStep = 1 / 60;
const sectorCount = 72;
const sectorAngle = tau / sectorCount;
const radialWeight = new Float32Array(fluidCount);
const sectorByCell = new Uint8Array(fluidCount);
const spillBySector = new Float32Array(sectorCount);

for (let z = 0; z < fluidSize; z++) {
  for (let x = 0; x < fluidSize; x++) {
    const i = z * fluidSize + x;
    const px = (x - fluidCenter) * fluidSpacing;
    const pz = (z - fluidCenter) * fluidSpacing;
    const r = Math.hypot(px, pz);
    const a = Math.atan2(pz, px);
    floorHeight[i] = .16 * r + .13 * r ** 2 + .19 * Math.max(0, r - 1.95)
      + .065 * Math.sin(a * 5) * r + .033 * Math.sin(a * 9 - .4) * r
      + 1.1 * Math.max(0, .6 - r);
    liquid[i] = Math.max(0, .83 - floorHeight[i]);
    sectorByCell[i] = Math.round((a + tau) / sectorAngle) % sectorCount;
    radialWeight[i] = Math.max(0, r - 1.10) ** 2.6;
  }
}

const pullDuration = 1.45;
const liftDuration = .30;
const outerReach = 2.22;
const innerReach = 1.08;
const raisedHeight = .22;
const minimumTurn = .53; // Move the center of the blade at least one blade width at the rim.

function chooseSpill(previousAngle) {
  spillBySector.fill(0);
  for (let i = 0; i < fluidCount; i++) {
    // Score liquid volume toward the rim. A thin stray droplet carries little weight.
    spillBySector[sectorByCell[i]] += radialWeight[i] * Math.max(0, liquid[i] - .032);
  }
  let bestOffset = 0;
  let bestScore = -Infinity;
  for (let sector = 0; sector < sectorCount; sector++) {
    const angle = sector * sectorAngle;
    const offset = previousAngle === undefined ? angle :
      Math.atan2(Math.sin(angle - previousAngle), Math.cos(angle - previousAngle));
    if (previousAngle !== undefined && Math.abs(offset) < minimumTurn) continue;

    // Look across the width of the shovel, favoring liquid near its center.
    let score = 0;
    for (let side = -2; side <= 2; side++) {
      score += (1 - Math.abs(side) * .24) * spillBySector[(sector + side + sectorCount) % sectorCount];
    }
    score /= 1 + .06 * Math.abs(offset);
    if (score > bestScore) {
      bestScore = score;
      bestOffset = offset;
    }
  }
  return (previousAngle ?? 0) + bestOffset;
}

const turnStart = pullDuration + liftDuration;
let strokeElapsed = 0;
let strokeHeading = chooseSpill();
let nextHeading;

function ease(progress) {
  const t = clamp(progress);
  return t * t * (3 - 2 * t);
}

function pose(elapsed, returnDuration) {
  const pulled = ease(elapsed / pullDuration);
  const lifted = ease((elapsed - pullDuration) / liftDuration);
  const returned = ease((elapsed - turnStart) / returnDuration);
  const lowered = ease((elapsed - turnStart - returnDuration) / liftDuration);
  return {
    angle: strokeHeading + ((nextHeading ?? strokeHeading) - strokeHeading) * returned,
    reach: outerReach - (outerReach - innerReach) * (pulled - returned),
    lift: raisedHeight * (lifted - lowered)
  };
}

function returnTime() {
  return Math.max(.90, Math.abs((nextHeading ?? strokeHeading) - strokeHeading) * .65);
}

function stepStroke() {
  if (nextHeading === undefined && strokeElapsed + fluidStep >= turnStart) {
    nextHeading = chooseSpill(strokeHeading);
  }
  const duration = returnTime();
  const strokeEnd = turnStart + duration + liftDuration;
  const elapsed = strokeElapsed + fluidStep;
  advanceLiquid(pose(strokeElapsed, duration), pose(Math.min(elapsed, strokeEnd), duration));
  if (elapsed >= strokeEnd) {
    strokeHeading = nextHeading;
    nextHeading = undefined;
    strokeElapsed = elapsed - strokeEnd;
  } else {
    strokeElapsed = elapsed;
  }
}

function exchange(a, b) {
  const difference = liquid[a] + floorHeight[a] - liquid[b] - floorHeight[b];
  const upstream = difference >= 0 ? liquid[a] : liquid[b];
  const resistance = 1 - .94 * Math.max(underBlade[a], underBlade[b]);
  const mobility = .22 + .12 * clamp(upstream * 4);
  const flow = Math.sign(difference) * Math.min(upstream * .22,
    Math.abs(difference) * (.06 + .15 * clamp(upstream * 4))) * resistance * mobility;
  change[a] -= flow;
  change[b] += flow;
  const ripple = Math.abs(flow) * .5;
  disturbance[a] += ripple;
  disturbance[b] += ripple;
}

function advanceLiquid(previous, current) {
  change.fill(0);
  underBlade.fill(0);
  for (let i = 0; i < fluidCount; i++) {
    disturbance[i] *= .945;
    residue[i] *= .997;
  }
  if (current.lift < .095) {
    const cos = Math.cos(current.angle);
    const sin = Math.sin(current.angle);
    const lip = current.reach + .023;
    const inward = Math.max(0, previous.reach - current.reach);
    const contact = 1 - clamp((current.lift - .018) / .077);
    const bladeX = fluidCenter + lip * cos / fluidSpacing;
    const bladeZ = fluidCenter + lip * sin / fluidSpacing;
    for (let z = Math.max(2, Math.floor(bladeZ - 14)); z <= Math.min(fluidSize - 3, bladeZ + 14); z++) {
      for (let x = Math.max(2, Math.floor(bladeX - 14)); x <= Math.min(fluidSize - 3, bladeX + 14); x++) {
        const dx = (x - bladeX) * fluidSpacing;
        const dz = (z - bladeZ) * fluidSpacing;
        const across = -dx * sin + dz * cos;
        const offset = dx * cos + dz * sin;
        const edge = clamp((.49 - Math.abs(across)) / .092);
        const i = z * fluidSize + x;
        underBlade[i] = edge * contact * clamp(1 - Math.abs(offset) / .070);
        if (offset < -.052 || offset > .18 || inward <= 0 || !edge) continue;
        const swept = clamp((.18 - offset) / .09) * clamp((offset + .052) / .028);
        const moved = liquid[i] * edge * contact * clamp(inward / .027) * swept;
        // Transfer to the wet side of the lip with a little slip toward each end.
        const slide = across * .23;
        const targetX = bladeX + (-.115 * cos - (across + slide) * sin) / fluidSpacing;
        const targetZ = bladeZ + (-.115 * sin + (across + slide) * cos) / fluidSpacing;
        const ix = Math.floor(targetX);
        const iz = Math.floor(targetZ);
        const fx = targetX - ix;
        const fz = targetZ - iz;
        const target = iz * fluidSize + ix;
        change[i] -= moved;
        residue[i] = clamp(residue[i] + moved * 1.8);
        change[target] += moved * (1 - fx) * (1 - fz);
        change[target + 1] += moved * fx * (1 - fz);
        change[target + fluidSize] += moved * (1 - fx) * fz;
        change[target + fluidSize + 1] += moved * fx * fz;
        disturbance[target] += moved * (1 - fx) * (1 - fz);
        disturbance[target + 1] += moved * fx * (1 - fz);
        disturbance[target + fluidSize] += moved * (1 - fx) * fz;
        disturbance[target + fluidSize + 1] += moved * fx * fz;
      }
    }
  }
  for (let i = 0; i < fluidCount; i++) liquid[i] += change[i];
  change.fill(0);
  for (let z = 0; z < fluidSize; z++) {
    for (let x = 0; x < fluidSize; x++) {
      const i = z * fluidSize + x;
      if (x + 1 < fluidSize) exchange(i, i + 1);
      if (z + 1 < fluidSize) exchange(i, i + fluidSize);
    }
  }
  for (let i = 0; i < fluidCount; i++) liquid[i] += change[i];
}

function sampleSurface(x, z, field = liquid) {
  const sx = x / fluidSpacing + fluidCenter;
  const sz = z / fluidSpacing + fluidCenter;
  const ix = Math.floor(sx);
  const iz = Math.floor(sz);
  if (ix < 0 || iz < 0 || ix >= fluidSize - 1 || iz >= fluidSize - 1) return 0;
  const i = iz * fluidSize + ix;
  const fx = sx - ix;
  const fz = sz - iz;
  return (field[i] * (1 - fx) + field[i + 1] * fx) * (1 - fz)
    + (field[i + fluidSize] * (1 - fx) + field[i + fluidSize + 1] * fx) * fz;
}

function paintRoom() {
  depth.fill(-Infinity);
  wetness.fill(0);
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const texture = (grain[i] - .5) * .09;
    material[i] = 0;
    value[i] = floorTone[i] + texture;
    if (row < wallY) {
      if (stain[i]) {
        material[i] = 1;
        value[i] = stain[i];
      }
      continue;
    }
    const x = (i % cols + .5 - centerX) / scale;
    const z = (row + .5 - centerY) / (scale * tilt);
    const h = sampleSurface(x, z);
    const coverage = clamp((h - .014) / .055);
    if (coverage <= .20 + grain[i] * .58) {
      const streak = sampleSurface(x, z, residue);
      const smear = .62 + .38 * Math.sin(x * 27 + z * 19);
      if (grain[i] < streak * smear * .48 + coverage * .2) {
        material[i] = 5;
        value[i] = .54 - .23 * streak + texture;
      }
      continue;
    }

    wetness[i] = coverage;
    const gx = sampleSurface(x + .038, z) - sampleSurface(x - .038, z);
    const gz = sampleSurface(x, z + .038) - sampleSurface(x, z - .038);
    const reflectionX = x + gx * 2.3 + z * .065;
    const pane = Math.min(Math.abs(reflectionX + 1.86), Math.abs(reflectionX - 1.79));
    const reflection = .073 * Math.exp(-((reflectionX + .71) ** 2) / .21)
      + .095 * Math.exp(-(pane ** 2) / .0018);
    const slope = clamp((gx - gz) * 5.6);
    const moving = clamp(sampleSurface(x, z, disturbance) * 7);
    const meniscus = 1 - clamp(Math.abs(h - .075) / .045);
    const tone = .27 + .15 * Math.exp(-h * 5) + reflection
      + slope * (.09 + moving * .08) + meniscus * .09 + texture;
    material[i] = 1;
    value[i] = Math.min(.63, tone);
  }
}

const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (a, n) => a.map(v => v * n);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => mul(a, 1 / Math.hypot(...a));
const lightDirection = unit([-0.65, 1, .62]);
const model = [];
function face(a, b, c, palette, finish) {
  const normal = unit(cross(sub(b, a), sub(c, a)));
  const light = Math.max(0, dot(normal, lightDirection));
  model.push({ vertices: [a, b, c], palette, tone: finish + light * .48 });
}

function quad(a, b, c, d, palette, finish) {
  face(a, b, c, palette, finish);
  face(a, c, d, palette, finish);
}

function turned(start, end, profile, palette, finish, sides = 18, flatten = 1) {
  const direction = unit(sub(end, start));
  const transverse = unit(cross(direction, Math.abs(direction[1]) > .92 ? [0, 0, 1] : [0, 1, 0]));
  const binormal = cross(direction, transverse);
  const rings = profile.map(([fraction, radius]) => {
    const center = add(start, mul(sub(end, start), fraction));
    return Array.from({ length: sides }, (_, i) => {
      const a = i * tau / sides;
      return add(center, add(mul(transverse, Math.cos(a) * radius),
        mul(binormal, Math.sin(a) * radius * flatten)));
    });
  });
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    for (let r = 1; r < rings.length; r++) {
      quad(rings[r - 1][i], rings[r - 1][j], rings[r][j], rings[r][i], palette, finish);
    }
    face(start, rings[0][j], rings[0][i], palette, finish);
    face(end, rings.at(-1)[i], rings.at(-1)[j], palette, finish);
  }
}

function rod(start, end, radius, palette, finish, sides = 12) {
  turned(start, end, [[0, radius], [1, radius]], palette, finish, sides);
}

function makeRobot(angle, reach, lift) {
  model.length = 0;
  const radial = [Math.cos(angle), 0, Math.sin(angle)];
  const tangent = [-Math.sin(angle), 0, Math.cos(angle)];
  const at = (r, y, lateral = 0) => add(add(mul(radial, r), [0, y, 0]), mul(tangent, lateral));
  const shoulder = at(-.17, .47);
  const wrist = at(reach - .04, .61 + lift);
  // Fixed-length links. The elbow stays on the upper branch of the two-link solution.
  const delta = sub(wrist, shoulder);
  const span = Math.hypot(...delta);
  const along = (1.29 ** 2 - 1.13 ** 2 + span ** 2) / (2 * span);
  const rise = Math.sqrt(Math.max(0, 1.29 ** 2 - along ** 2));
  const axis = unit(delta);
  const elbow = add(add(shoulder, mul(axis, along)), mul(cross(tangent, axis), rise));

  turned([0, .016, 0], [0, .19, 0], [[0, .57], [.16, .61], [.7, .61], [1, .53]], 2, .11, 32);
  turned([0, .17, 0], [0, .42, 0], [[0, .39], [.3, .38], [1, .30]], 2, .19, 24);
  for (let k = 0; k < 8; k++) {
    const a = k * tau / 8;
    const bolt = [.49 * Math.cos(a), .185, .49 * Math.sin(a)];
    rod(bolt, add(bolt, [0, .035, 0]), .036, 3, .21, 6);
  }

  turned(shoulder, elbow, [[0, .24], [.14, .255], [.40, .16], [.76, .145], [1, .18]], 2, .20, 20, .82);
  turned(elbow, wrist, [[0, .2], [.19, .21], [.65, .135], [.83, .12], [1, .15]], 2, .24, 20, .85);
  for (const [joint, hubRadius] of [[shoulder, .245], [elbow, .205], [wrist, .17]]) {
    const near = add(joint, mul(tangent, -.215));
    const far = add(joint, mul(tangent, .215));
    turned(near, far, [[0, hubRadius * .83], [.13, hubRadius], [.87, hubRadius], [1, hubRadius * .83]], 2, .17);
    for (const side of [-1, 1]) {
      const hub = add(joint, mul(tangent, side * .217));
      rod(hub, add(hub, mul(tangent, side * .028)), hubRadius * .64, 3, .24, 14);
      const cap = add(hub, mul(tangent, side * .031));
      rod(cap, add(cap, mul(tangent, side * .025)), hubRadius * .38, 2, .15, 10);
    }
  }

  const cablePoints = [add(shoulder, mul(tangent, .245)),
    add(add(shoulder, mul(sub(elbow, shoulder), .45)), add(mul(tangent, .22), mul(radial, -.13))),
    add(elbow, add(mul(tangent, .235), [0, .115, 0])),
    add(add(elbow, mul(sub(wrist, elbow), .35)), add(mul(tangent, .22), [0, .09, 0])),
    add(wrist, mul(tangent, .19))];
  for (let i = 1; i < cablePoints.length; i++) {
    rod(cablePoints[i - 1], cablePoints[i], .028, 2, .11, 8);
  }
  rod(add(wrist, [0, .147, 0]), add(wrist, [0, .195, 0]), .052, 4, .43, 10);
  rod(at(reach - .06, .25 + lift), wrist, .059, 3, .28);
  rod(at(reach - .06, .29 + lift), at(reach - .06, .39 + lift), .081, 2, .24);

  // Curved steel shovel, widening into the tangential scraping lip.
  const profile = [[-.10, .29, .19], [-.092, .21, .25], [-.055, .115, .37], [0, .044, .47], [.023, .023, .48]];
  for (let i = 1; i < profile.length; i++) {
    const [r0, h0, w0] = profile[i - 1];
    const [r1, h1, w1] = profile[i];
    const a = at(reach + r0, h0 + lift, -w0);
    const b = at(reach + r0, h0 + lift, w0);
    const c = at(reach + r1, h1 + lift, w1);
    const d = at(reach + r1, h1 + lift, -w1);
    quad(a, b, c, d, i === 4 && lift < .06 ? 1 : 3, i % 2 ? .39 : .30);
    quad(b, a, d, c, 3, .24);
  }
}

function rasterize(reflected, time) {
  for (const { vertices, palette, tone } of model) {
    const points = vertices.map(([x, y, z]) => {
      const h = reflected ? -y : y;
      return [centerX + x * scale, centerY + (z * tilt - h * elevation) * scale,
        z * elevation + h * tilt];
    });
    const [a, b, c] = points;
    const denominator = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(denominator) < .001 || (reflected ? denominator < 0 : denominator > 0)) continue;
    const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 2);
    const right = Math.min(cols - 1, Math.ceil(Math.max(a[0], b[0], c[0])) + 2);
    const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const bottom = Math.min(rows - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let row = top; row <= bottom; row++) {
      const wobble = reflected ? Math.sin(row * .43 - time * 3.1) * 1.45 : 0;
      for (let col = left; col <= right; col++) {
        const i = row * cols + col;
        if (reflected && !wetness[i]) continue;
        const x = col + .5 + wobble - c[0];
        const y = row + .5 - c[1];
        const u = ((b[1] - c[1]) * x + (c[0] - b[0]) * y) / denominator;
        const v = ((c[1] - a[1]) * x + (a[0] - c[0]) * y) / denominator;
        const w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const z = a[2] * u + b[2] * v + c[2] * w;
        if (z <= depth[i]) continue;
        depth[i] = z;
        if (!reflected) material[i] = palette;
        if (!reflected) value[i] = tone + (grain[i] - .5) * .17;
      }
    }
  }
  if (reflected) {
    for (let i = 0; i < count; i++) {
      if (depth[i] > -Infinity) {
        value[i] *= 1 - wetness[i] * (.41 + .10 * Math.sin(i / cols * .61 - time * 3));
      }
    }
    depth.fill(-Infinity);
  }
}

const glyphs = [".,'", ".:;", "-~+", "=*o", "x%#", "#M@", "@&#"];
let lastFrame = -Infinity;
let lastUpdate;
let time = 0;
let accumulated = 0;
function render(now) {
  requestAnimationFrame(render);
  if (now - lastFrame < 32) return;
  lastFrame = now;
  lastUpdate ??= now;
  accumulated += Math.min(.10, (now - lastUpdate) / 1000);
  lastUpdate = now;
  while (accumulated >= fluidStep) {
    stepStroke();
    time += fluidStep;
    accumulated -= fluidStep;
  }
  const { angle, reach, lift } = pose(strokeElapsed, returnTime());
  paintRoom();
  makeRobot(angle, reach, lift);
  rasterize(true, time);
  rasterize(false, time);
  ctx.fillStyle = "#100e12";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tick = Math.floor(time * 20);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col;
      const shimmer = hash(i + Math.imul(tick + 1, 90281));
      const tone = clamp(value[i] + (shimmer - .5) * .065);
      const band = Math.min(glyphs.length - 1, Math.floor(tone * glyphs.length + grain[i] * .42));
      const glyph = glyphs[band][Math.floor(shimmer * 3)];
      ctx.fillStyle = shades[material[i]][Math.round(tone * 63)];
      ctx.fillText(glyph, col * cellWidth, row * cellHeight);
    }
  }
}
requestAnimationFrame(render);
