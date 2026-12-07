"use strict";

const { sin, cos, hypot, atan2, floor, exp, abs, max, min } = Math;
const sat = x => min(1, max(0, x));
const mix = (a, b, f) => a + (b - a) * f;
const ease = f => sat(f) ** 2 * (3 - 2 * sat(f));

function rand(x, y) {
  const product = sin(x * 127.1 + y * 311.7) * 43758.5453;
  return product - floor(product);
}

function noise(x, y) {
  const i = floor(x), j = floor(y);
  const u = ease(x - i), v = ease(y - j);
  return mix(mix(rand(i, j), rand(i + 1, j), u),
    mix(rand(i, j + 1), rand(i + 1, j + 1), u), v);
}

function grain(x, y) {
  return .55 * noise(x * .056, y * .077) + .29 * noise(x * .17, y * .19)
    + .16 * noise(x * .51, y * .56);
}

function inside(x, y, points) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = points[i], [c, d] = points[j];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) hit = !hit;
  }
  return hit;
}

const columns = 302, rows = 151, cellWidth = 6, cellHeight = 9;
const canvas = document.querySelector("canvas");
const width = canvas.width = columns * cellWidth;
const height = canvas.height = rows * cellHeight;
const context = canvas.getContext("2d", { alpha: false });
const ink = "#080808";
const ramps = [" .',:;!+*x%#@", ".,`.;:|=+*#%@", "`,.:;i!+xo%&M"];
const TAU = 2 * Math.PI;

function layer(w, h) {
  const surface = document.createElement("canvas");
  surface.width = w;
  surface.height = h;
  return surface.getContext("2d");
}

// Keep the lower runout and upper lip smooth enough for the rock to roll on.
function track(x) {
  const intoSlope = ease((x - 59) / 44);
  const crest = ease((x - 239) / 49);
  const hill = 111 - 78 * (sat(x / 292) ** 1.35);
  return mix(mix(103, hill, intoSlope), 38, crest);
}

function ridge(x) {
  return track(x) + .62 * sin(x * .115) + .48 * sin(x * .31) + (noise(x * .6, 3) - .5) * 1.1;
}

function fracture(x, y) {
  const col = floor(x), row = floor(y);
  let nearest = Infinity, next = Infinity, face = 0;
  for (let j = row - 1; j <= row + 1; j++) {
    for (let i = col - 1; i <= col + 1; i++) {
      const dx = x - i - .16 - .68 * rand(i, j);
      const dy = y - j - .16 - .68 * rand(j + 15, i);
      const distance = dx * dx + dy * dy;
      if (distance < nearest) {
        next = nearest;
        nearest = distance;
        face = rand(i + 31, j - 19);
      } else if (distance < next) {
        next = distance;
      }
    }
  }
  return { seam: next - nearest, face };
}

function landscape(x, y, depth) {
  const cloud = grain(x * .58 + y * .74, y * 1.72 + 25);
  const haze = noise(x * .017 + y * .021, y * .052 + 41);
  const glow = exp(-((x - 174) ** 2 / 53000 + (y - 66) ** 2 / 5100));
  // A break in the storm silhouettes the climber and the near ridge.
  const opening = exp(-((x - 159 - .75 * (y - 46)) ** 2 / 6100 + (y - 57) ** 2 / 1500));
  const bank = grain(x * .48 + y * .95, y * 1.25 + 52);
  const scallop = noise(x * .039 + y * .041, y * .091 + 11);
  const storm = sat((bank + scallop * .24 - opening * .52 - .35) * 2.7);
  const shafts = max(0, 1 - abs(x + 1.18 * y - 189 + 7 * haze) / 30);
  const highLight = exp(-((x - 244 + y * .71) ** 2 / 5700 + (y - 42) ** 2 / 1080));
  let value = .10 + .37 * opening + .11 * glow + .075 * (cloud - .5)
    - .19 * storm + .10 * shafts * opening + .42 * highLight;
  value += .43 * exp(-((x - 276) ** 2 / 1170 + (y - 24) ** 2 / 490));
  const cloudLip = .31 + .16 * sin(x * .019) + .09 * sin(x * .045 + 2);
  if (y < 61) value -= .22 * ease((cloudLip - (y / 93 + bank * .33)) / .2);

  const farRidge = 87 + 6 * sin(x * .051) + 9 * sin(x * .093 + 2) + 5 * noise(x * .20, 8)
    - 16 * exp(-((x - 45) ** 2) / 49) - 11 * exp(-((x - 63) ** 2) / 32);
  if (x < 127 && y > farRidge) {
    const fog = sat((y - farRidge) / 24);
    value = mix(.12 + .14 * grain(x + y * .35, y * .78), value, fog);
  }
  const hazeBand = exp(-((y - 91 - x * .041 + 6 * cloud) ** 2) / 105);
  if (x < 103) value += .11 * hazeBand;

  if (depth >= 0) {
    const warp = 6 * noise(x * .051, y * .048) + 2 * noise(x * .19, y * .18);
    const slab = fracture((x + y * .52 + warp) / 23, (y - .11 * x + warp * .6) / 21);
    const chips = fracture((x + y * .38 + warp) / 8.1, (y - .16 * x) / 7.3);
    const mineral = grain(x * 1.05 + y * .33, y * 1.05);
    const largeShadow = noise((x + y * .33) * .033, y * .027);
    const atFoot = 1 - ease((x - 87) / 46);
    const shoulder = exp(-(((depth - 3.2) / 4.8) ** 2));
    value = .085 + slab.face * .20 + chips.face * .046 + mineral * .21;
    value *= mix(.56, 1.18, largeShadow);
    value += shoulder * (.065 + .18 * atFoot);
    if (slab.seam < .032) value *= .39;
    else if (slab.seam < .082 && slab.face > .44) value += .085;
    if (chips.seam < .029 && atFoot < .8) value *= .70;
    if (depth < 1.3) value += .095 + .07 * atFoot;
    if (depth > 7 && depth < 13 && atFoot > .55) value *= .64;
  }

  const vignette = ((x - 152) / 235) ** 2 + ((y - 76) / 135) ** 2;
  return value - .10 * vignette;
}

const levels = 96;
const atlas = layer(levels * cellWidth, cellHeight * ramps.length);
atlas.font = "bold 9px ui-monospace, Menlo, monospace";
atlas.textBaseline = "alphabetic";
for (let variant = 0; variant < ramps.length; variant++) {
  const ramp = ramps[variant];
  for (let i = 0; i < levels; i++) {
    const intensity = i / (levels - 1);
    const shade = Math.round(255 * mix(.043, 1, intensity ** .49));
    atlas.fillStyle = `rgb(${shade},${shade},${shade})`;
    const index = min(ramp.length - 1, floor(intensity ** .76 * ramp.length));
    atlas.fillText(ramp[index], i * cellWidth, variant * cellHeight + 7, cellWidth);
  }
}

const coveredAtlas = layer(atlas.canvas.width, atlas.canvas.height);
coveredAtlas.fillStyle = ink;
coveredAtlas.fillRect(0, 0, coveredAtlas.canvas.width, coveredAtlas.canvas.height);
coveredAtlas.drawImage(atlas.canvas, 0, 0);

let glyphClock = null;
function glyph(target, x, y, value, cover = false) {
  const px = x * cellWidth, py = y * cellHeight;
  const tile = Math.round(sat(value) * (levels - 1));
  const phase = Math.imul(x + 19, 73856093) ^ Math.imul(y + 31, 19349663);
  const variant = glyphClock === null ? 0 : (floor(glyphClock + (phase & 255) / 256) + ((phase >>> 8) & 255)) % ramps.length;
  target.drawImage(cover ? coveredAtlas.canvas : atlas.canvas, tile * cellWidth, variant * cellHeight,
    cellWidth, cellHeight, px, py, cellWidth, cellHeight);
}

// An abandoned gate marks the summit. Its empty opening stays the same
// color as the sky so the viewer can see the storm through it.
function summitGate(x, y) {
  const u = x - 278 + .07 * (y - 38);
  const cap = 7.8 + .22 * u;
  const breakInStone = x > 285 && y < 18 + sin(x * .78) * 2;
  if (y < cap || abs(u) > 15.7 || y > ridge(x) || breakInStone) return null;
  const opening = y >= 24 ? abs(u) < 7.1 : hypot(u / 7.1, (y - 24) / 9.1) < 1;
  if (opening) return null;
  const seam = abs((y + .9 * sin(x * .27)) % 5.8 - 1.1) < .5;
  const edge = abs(u) > 14.4 || abs(u + 7.8) < .8;
  return .053 + .17 * grain(x * 1.74, y * 1.5) + (edge ? .18 : 0) - (seam ? .07 : 0);
}

const plate = layer(width, height);
plate.fillStyle = ink;
plate.fillRect(0, 0, width, height);
const landscapeCells = [];
for (let x = 0; x < columns; x++) {
  const edge = ridge(x);
  for (let y = 0; y < rows; y++) {
    const seed = rand(x, y);
    const stone = summitGate(x, y);
    const value = (stone ?? landscape(x, y, y - edge)) + (seed - .5) * .085;
    glyph(plate, x, y, value);
    landscapeCells.push({ x, y, value, sky: stone === null && y < edge - 2 });
  }
}

// Sample arc length along the incline in square scene units. Each column
// is two-thirds of a row wide. The center follows the surface normal.
const aspect = cellHeight / cellWidth;
const radius = 18.6;
const runoutX = 54, crestX = 261;
const path = [];
let routeLength = 0;
for (let x = runoutX; x <= crestX; x += .25) {
  const y = track(x), last = path[path.length - 1];
  if (last) routeLength += hypot((x - last.x) / aspect, y - last.y);
  path.push({ x, y, distance: routeLength });
}

function atDistance(distance) {
  let low = 0, high = path.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (path[mid].distance < distance) low = mid;
    else high = mid;
  }
  const a = path[low], b = path[high];
  const u = sat((distance - a.distance) / (b.distance - a.distance));
  return mix(a.x, b.x, u);
}

function rockPosition(distance) {
  const x = atDistance(distance);
  const slope = (track(x + .5) - track(x - .5)) * aspect;
  const normal = radius / hypot(1, slope);
  // Minor irregularities show up at the contact patch without making the
  // entire rock vibrate as it crosses an individual glyph.
  return { x: x + slope * normal * aspect, y: track(x) - normal, contact: x };
}

// A rolling solid sphere accelerates at 5/7 of the tangential gravitational
// acceleration. Drag is concentrated on the shallow, dusty runout.
const descent = [{ distance: routeLength, speed: 0 }];
const dt = 1 / 120;
while (descent.length < 1200) {
  const last = descent[descent.length - 1];
  const x = atDistance(last.distance);
  const slope = (track(x - .5) - track(x + .5)) * aspect;
  const accel = 62 * (5 / 7) * max(0, slope) / hypot(1, slope);
  const resistance = 1.0 + 53 * (1 - ease((x - 117) / 67));
  const speed = max(0, last.speed + (max(1.5, accel) - resistance) * dt);
  const distance = max(0, last.distance - (speed + last.speed) * .5 * dt);
  descent.push({ distance, speed });
  if (distance === 0 || speed === 0) break;
}
const rollTime = (descent.length - 1) * dt;
const restingDistance = descent[descent.length - 1].distance;
const pushTime = 16.2, hesitation = .82, waitAtRidge = .72, returnTime = 9.5, braceTime = .85;
const walkStart = pushTime + hesitation + rollTime + waitAtRidge;
const loopDuration = walkStart + returnTime + braceTime;

function rollingState(seconds) {
  const frame = min(seconds / dt, descent.length - 1);
  const a = descent[floor(frame)], b = descent[min(floor(frame) + 1, descent.length - 1)];
  return { distance: mix(a.distance, b.distance, frame % 1), speed: mix(a.speed, b.speed, frame % 1) };
}

function sceneAt(seconds) {
  const t = seconds % loopDuration;
  const push = sat(t / pushTime);
  const strokes = 14;
  // This wave modulates speed within a stride without reversing progress.
  const exertion = .54 + .14 * sin(push * TAU * 2);
  const pulses = push - exertion * sin(push * TAU * strokes) / (TAU * strokes);
  const progress = mix(pulses, ease(push), .22);
  const fall = sat((t - pushTime - hesitation) / rollTime);
  const rock = t < pushTime + hesitation
    ? { distance: mix(restingDistance, routeLength, progress), speed: 0 }
    : rollingState(fall * rollTime);
  const walk = sat((t - walkStart) / returnTime);
  const returnProgress = .78 * walk + .22 * ease(walk);
  const yieldToRock = ease((t - pushTime - .12) / .75);
  const brace = ease((t - walkStart - returnTime) / braceTime);
  const bodyDistance = t < pushTime ? rock.distance : mix(routeLength, restingDistance, returnProgress);
  return { t, rock, bodyDistance, yieldToRock, brace, walk, push };
}

const rockMapSize = 96;
const rockTexture = new Float32Array(rockMapSize * rockMapSize);
for (let j = 0; j < rockMapSize; j++) for (let i = 0; i < rockMapSize; i++) {
  const x = i * .75 + 139, y = j * .75 + 91;
  const pits = noise(x * .43, y * .51);
  const slab = fracture((x + y * .23) / 21, y / 17);
  const seam = slab.seam < .05 ? -.13 : 0;
  rockTexture[j * rockMapSize + i] = .24 * (grain(x, y) - .47)
    + .19 * (slab.face - .5) + .15 * (pits - .48) + seam - (pits < .22 ? .13 : 0);
}

function paintRock(rock, distance) {
  const theta = distance / radius;
  const c = cos(theta), s = sin(theta);
  for (let y = floor(rock.y - radius - 1); y <= rock.y + radius + 1; y++) {
    const Y = (y + .5 - rock.y) / radius;
    for (let x = floor(rock.x - aspect * (radius + 1)); x <= rock.x + aspect * (radius + 1); x++) {
      if (x < 0 || x >= columns || y < 0 || y >= rows) continue;
      const X = (x + .5 - rock.x) / (aspect * radius);
      const u = c * X + s * Y, v = -s * X + c * Y;
      const r = hypot(X, Y);
      if (r > 1.026) continue;
      const a = atan2(v, u);
      const edge = .993 + .012 * sin(a * 5 + .7) + .011 * cos(a * 8) + .006 * sin(a * 13);
      if (r > edge) continue;
      const z = Math.sqrt(max(0, 1 - r * r));
      const light = max(0, -.58 * X - .4 * Y + .66 * z);
      const i = floor(sat(.5 + u * .46) * (rockMapSize - 1));
      const j = floor(sat(.5 + v * .46) * (rockMapSize - 1));
      const weathered = rockTexture[j * rockMapSize + i];
      let value = .13 + .55 * light + weathered * (.52 + .48 * light);
      if (r > .93 && X + Y < -.72) value += .09;
      glyph(context, x, y, value, true);
    }
  }
}

function joint(a, b, upper, lower, bend) {
  const dx = (b.x - a.x) / aspect, dy = b.y - a.y;
  const span = max(.001, hypot(dx, dy));
  const d = min(span, upper + lower - .01);
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const offset = bend * Math.sqrt(max(0, upper * upper - along * along));
  return { x: a.x + aspect * (dx * along - dy * offset) / span, y: a.y + (dy * along + dx * offset) / span };
}

function polygon(points, value) {
  const left = max(0, floor(min(...points.map(p => p[0]))));
  const right = min(columns - 1, floor(max(...points.map(p => p[0]))));
  const top = max(0, floor(min(...points.map(p => p[1]))));
  const bottom = min(rows - 1, floor(max(...points.map(p => p[1]))));
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    if (!inside(x + .5, y + .5, points)) continue;
    const rim = !inside(x + 1.15, y + 1.0, points) ? .19 : 0;
    glyph(context, x, y, value + rim + (rand(x, y) - .5) * .11, true);
  }
}

function limb(a, b, startWidth, endWidth, value, muscle = .35) {
  const dx = (b.x - a.x) / aspect, dy = b.y - a.y;
  const length = max(.01, hypot(dx, dy));
  const nx = dy / length, ny = -dx / length;
  const profile = (t, side, bulge) => [
    mix(a.x, b.x, t) + nx * aspect * side * (mix(startWidth, endWidth, t) + bulge),
    mix(a.y, b.y, t) + ny * side * (mix(startWidth, endWidth, t) + bulge)
  ];
  polygon([
    profile(0, 1, 0), profile(.32, 1, muscle), profile(.71, 1, muscle * .43), profile(1, 1, 0),
    profile(1, -1, 0), profile(.62, -1, muscle * .29), profile(.28, -1, muscle * .74), profile(0, -1, 0)
  ], value);
  if (muscle > .22) {
    polygon([profile(.05, .18, 0), profile(.38, .87, muscle * .73),
      profile(.74, .4, 0), profile(.43, .09, 0)], value + .11);
  }
}

function paintClimber(state) {
  const anchor = rockPosition(state.bodyDistance);
  const released = state.yieldToRock * (1 - state.brace);
  const passing = released * (1 - ease(state.walk / .20));
  const heading = state.walk > 0 && state.walk < 1 ? -1 : 1;
  const x = anchor.x - mix(49, 43, released);
  const depth = 10 * passing;
  const travel = heading > 0 ? state.bodyDistance - restingDistance : routeLength - state.bodyDistance;
  const stepLength = 11.5;
  const footfall = travel / stepLength;
  const pushStride = ease(state.t / .45) * (1 - ease((state.t - pushTime + .62) / .62));
  const walkStride = ease(state.walk / .068) * (1 - ease((state.walk - .91) / .09));
  const stride = max(pushStride, walkStride);
  const sway = sin(footfall * TAU);
  const strain = (1 - released) * stride * (.5 + .5 * cos(footfall * TAU * 2));
  const hip = { x, y: track(x) - 13.1 + depth + 1.5 * strain };
  const shoulder = { x: x + mix(11.1 + 1.1 * strain, -1.5 * heading, released), y: hip.y - mix(8.25 - strain, 11.4, released) };
  const head = { x: shoulder.x + 2.4 * heading, y: shoulder.y - 3.2 + .33 * sway * stride };
  function foot(offset) {
    const phase = (footfall + offset) % 1;
    const swing = sat((phase - .55) / .45);
    const planted = stepLength * (.42 - phase);
    const position = planted + stepLength * ease(swing);
    const fx = x + heading * aspect * mix(offset ? -3.3 : 2.7, position, stride);
    return { x: fx, y: ridge(fx) + depth - sin(Math.PI * swing) * 2.45 * stride - .35 };
  }
  function paintArm(far) {
    const upper = 7.0, lower = 6.8;
    const shoulderPivot = {
      x: shoulder.x + (far ? 2.45 : -.65),
      y: shoulder.y + (far ? -1.4 : .5)
    };
    // Both hands use separate contact points on the rock's visible face.
    const reachAngle = far ? .56 : .64;
    const palm = {
      x: anchor.x - radius * aspect * cos(reachAngle) + (far ? .95 : 1.4),
      y: anchor.y + radius * sin(reachAngle)
    };
    const pushWrist = { x: palm.x - 1.9, y: palm.y + .4 };
    const braced = joint(shoulderPivot, pushWrist, upper, lower, 1);
    const swing = (far ? -1 : 1) * sway * walkStride;
    // Downhill arms are built outward from the shoulder. The hands
    // continue the forearm angle, including on the back swing.
    const upperAngle = heading * (.07 - .34 * swing);
    const lowerAngle = upperAngle + heading * (.21 - .09 * swing);
    const walkElbow = {
      x: shoulderPivot.x + aspect * upper * sin(upperAngle),
      y: shoulderPivot.y + upper * cos(upperAngle)
    };
    const walkWrist = {
      x: walkElbow.x + aspect * lower * sin(lowerAngle),
      y: walkElbow.y + lower * cos(lowerAngle)
    };
    const elbow = { x: mix(braced.x, walkElbow.x, released), y: mix(braced.y, walkElbow.y, released) };
    const wrist = { x: mix(pushWrist.x, walkWrist.x, released), y: mix(pushWrist.y, walkWrist.y, released) };
    const fingers = {
      x: mix(palm.x, walkWrist.x + 1.65 * aspect * sin(lowerAngle), released),
      y: mix(palm.y - .15, walkWrist.y + 1.65 * cos(lowerAngle), released)
    };
    limb(shoulderPivot, elbow, far ? 1.06 : 1.33, .79, far ? .48 : .67);
    limb(elbow, wrist, .88, .52, far ? .55 : .65);
    limb(wrist, fingers, .66, .44, far ? .65 : .77, .08);
  }
  paintArm(true);

  for (const offset of [.5, 0]) {
    const heel = foot(offset);
    const start = { x: hip.x + (offset ? 1 : -1), y: hip.y };
    const knee = joint(start, heel, 7.5, 7.4, -heading);
    limb(start, knee, 1.77, .94, offset ? .47 : .63, .56);
    limb(knee, heel, .97, .55, offset ? .40 : .54);
    limb(heel, { x: heel.x + 2.8 * heading, y: heel.y - .15 }, .61, .35, .51);
  }

  limb(hip, shoulder, 2.28, 2.92, .66, .57);
  const sash = (dx, dy) => [hip.x + heading * dx, hip.y + dy];
  const flutter = sin(state.t * 7.5) * .9 + sin(state.t * 14.7) * .32;
  polygon([sash(-3.3, -1.8), sash(3.5, -.75), sash(1.75, 2.9),
    sash(-2.9, 3.75), sash(-6.4, 4.8 + flutter), sash(-5.05, 1.05)], .32);
  polygon([sash(-2.9, -.9), sash(2.45, -.30), sash(1.15, 1.1), sash(-3.8, .6)], .56);
  limb(shoulder, head, 1.0, .85, .54);
  const h = (dx, dy) => [head.x + heading * dx, head.y + dy];
  polygon([h(-2.6, 1.3), h(-2.8, -1.35), h(-.9, -2.65), h(1.5, -2.4),
    h(2.65, -.9), h(3.45, -.05), h(2.55, .45), h(2.25, 1.65), h(.8, 2.1)], .65);
  polygon([h(-3.1, 1), h(-3.25, -1.2), h(-1.3, -2.8), h(1.3, -2.7), h(2.3, -1.8), h(.2, -1.3), h(-1.4, 1.55)], .24);
  polygon([h(.45, .72), h(2.6, .48), h(2.25, 1.7), h(.8, 2.55), h(-.50, 1.85)], .34);
  paintArm(false);
}

const windPeriod = 240;
const cloudSheet = new Float32Array(windPeriod * rows);
for (let y = 0; y < rows; y++) for (let x = 0; x < windPeriod; x++) {
  const angle = TAU * x / windPeriod;
  cloudSheet[y * windPeriod + x] = grain(42 * cos(angle) + y * .59, 42 * sin(angle) + y * .96);
}

const atmosphere = layer(width, height);
// Spread the full grid refresh across frames. Moving sprites are still
// redrawn at display cadence, and no part of the backdrop is left frozen.
const atmospherePasses = 12;
let atmospherePass = 0;

function paintAir(seconds) {
  const drift = seconds * 3.1 % windPeriod;
  const tick = floor(seconds * 7);
  for (let i = atmospherePass; i < landscapeCells.length; i += atmospherePasses) {
    const { x, y, value, sky } = landscapeCells[i];
    let delta = (rand(x + tick, y - tick) - .5) * .033;
    if (sky) {
      const col = (x + windPeriod - drift) % windPeriod;
      const row = y * windPeriod;
      const a = floor(col);
      const cloud = mix(cloudSheet[row + a], cloudSheet[row + (a + 1) % windPeriod], col - a);
      const gust = sin(x * .021 + y * .084 - seconds * .38);
      delta += (cloud - .49) * (.20 + .07 * gust);
    }
    glyph(atmosphere, x, y, value + delta, true);
  }
  atmospherePass = (atmospherePass + 1) % atmospherePasses;
  context.drawImage(atmosphere.canvas, 0, 0);
}

function paintBirds(seconds) {
  for (let i = 0; i < 3; i++) {
    const x = floor((seconds * (6 - i * .75) + 31 + i * 28) % (columns + 24) - 12);
    const y = floor(32 + i * 5 + sin(seconds * .52 + i * 1.9) * 2.6);
    const wing = sin(seconds * 5.6 + i * 2) > .58 ? -1 : 0;
    for (let j = -2; j <= 2; j++) {
      const col = x + j, row = y + (abs(j) === 2 ? wing : 0);
      if (col >= 0 && col < columns && row < ridge(col) - 2) glyph(context, col, row, .14, true);
    }
  }
}

// Evaluate the source at emission time so grit stays behind as the rock
// moves away. The finest dust hangs in the wind after the heavier chips land.
function paintGrit(state) {
  const tick = floor(state.t * 34);
  for (let i = 0; i < 57; i++) {
    const emission = tick - i;
    const age = state.t - emission / 34;
    if (emission < 0) continue;
    const past = sceneAt(emission / 34);
    const falling = past.rock.speed > 3;
    if (!falling && (past.t > pushTime || emission % 5)) continue;
    const seed = rand(emission, 28);
    const { contact } = rockPosition(past.rock.distance);
    const source = contact + (falling ? 1 : -37) + 8 * (seed - .5);
    const x = floor(source + age * (falling ? 5 + past.rock.speed * .24 + seed * 10 : -6 + seed * 6));
    const fine = seed < .72;
    const y = floor(ridge(source) - 1 - age * (3 + 8 * seed) + (fine ? 3 : 20) * age * age);
    if (x < 0 || x >= columns || y < 0 || y >= rows || y > ridge(x) + 2) continue;
    const alpha = sat(1 - age / (fine ? 1.65 : .67)) * (falling ? .73 : .46);
    if (alpha > .12) glyph(context, x, y, alpha);
  }
}

function render(seconds, motion = true) {
  glyphClock = motion ? seconds * 7 : null;
  const state = sceneAt(seconds);
  context.drawImage(plate.canvas, 0, 0);
  if (motion) paintAir(seconds);
  paintBirds(seconds);
  const rock = rockPosition(state.rock.distance);
  for (let x = floor(rock.contact) - 7; x <= rock.contact + 12; x++) {
    const y = Math.ceil(ridge(x));
    const shadow = ease(1 - abs(x - rock.contact - 2) / 12);
    glyph(context, x, y, .26 - shadow * .16, true);
    if (shadow > .52) glyph(context, x, y + 1, .16, true);
  }
  paintRock(rock, state.rock.distance);
  paintClimber(state);
  if (motion) paintGrit(state);
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let request = 0, previousFrame = null, elapsed = 0;
function animate(now) {
  if (previousFrame !== null) elapsed += (now - previousFrame) / 1000;
  previousFrame = now;
  render(elapsed);
  request = requestAnimationFrame(animate);
}

function updatePlayback() {
  cancelAnimationFrame(request);
  previousFrame = null;
  if (document.hidden) return;
  if (reducedMotion.matches) render(6.2, false);
  else request = requestAnimationFrame(animate);
}

document.addEventListener("visibilitychange", updatePlayback);
reducedMotion.addEventListener("change", updatePlayback);
render(reducedMotion.matches ? 6.2 : elapsed, false);
updatePlayback();
