// Idle → gallery transition, played inside the 3D flight scene: every butterfly keeps
// flying from exactly where it is (same position, speed, heading, depth, wing beat),
// curves over to its gallery tile, hovers just above it while its wings slow, settles
// down and gives a few lazy flaps before resting flat and upright. The final pose is
// the tile itself (screen plane, no tilt/bank, open wings, tile-sized), so the gallery
// can replace the canvas without a visible jump.

import { BEAT_BOB, DEFAULT_BEAT_HZ, FOLD_BOTTOM, FOLD_TOP, PITCH_SWING, strokeFold } from './flightModel.js';

const TAU = Math.PI * 2;
const FOLD_MID = (FOLD_TOP + FOLD_BOTTOM) / 2;
const SHUTTER = 1 / 200; // motion-blur trail, as in flight
const RESTING_HZ = 1.4; // slow open-and-close flaps once settled on the tile
export const FLIGHT_END = .6; // fraction of the landing spent travelling to the hover point
export const TOUCHDOWN = .82; // ...then settling onto the tile; the remainder is resting flaps

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (from, to, amount) => from + (to - from) * amount;
const smooth = (start, end, value) => {
  const t = clamp((value - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
};
const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const UPRIGHT = -Math.PI / 2; // heading at which the butterfly is drawn nose-up, unrotated

function hashId(id) {
  let hash = 2166136261;
  for (const char of String(id)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash;
}

// Pair flyers with slots, closest pairs first, so each flyer takes a tile near where it is.
function pairNearest(flyers, slots, frame, order) {
  const pairs = [];
  flyers.forEach((flyer, f) => slots.forEach((slot, s) => pairs.push({
    f,
    s,
    distance: Math.hypot((flyer.x - slot.x) * frame.width, (flyer.y - slot.y) * frame.height)
  })));
  pairs.sort((a, b) => a.distance - b.distance);
  const usedFlyers = new Set();
  const usedSlots = new Set();
  for (const { f, s } of pairs) {
    if (usedFlyers.has(f) || usedSlots.has(s)) continue;
    usedFlyers.add(f);
    usedSlots.add(s);
    order.set(slots[s], flyers[f]);
  }
  return flyers.filter((_, f) => !usedFlyers.has(f));
}

/**
 * Assign nearby tiles when opening the gallery, or restore each butterfly's tile
 * after it has scattered from the gallery.
 * @param {object[]} flyers
 * @param {{x: number, y: number, width: number, height: number}[]} slots tile picture boxes
 *   in gallery order: centre (0–1 of the screen) and size (px)
 * @param {{width: number, height: number}} frame
 * @param {boolean} restore use the butterfly ids on the existing slots
 * @returns {{order: (string|null)[], targets: Record<string, {x: number, y: number, width: number}>}}
 *   the flyer id for each slot (null if none), and each flyer's landing target
 */
export function assignTiles(flyers, slots, frame, restore = false) {
  const order = new Map();
  if (restore) {
    const byId = new Map(flyers.map(flyer => [flyer.id, flyer]));
    for (const slot of slots) {
      const flyer = byId.get(slot.id);
      if (flyer) order.set(slot, flyer);
    }
  } else {
    const visible = slots.filter(slot => slot.x >= 0 && slot.x <= 1);
    const left = slots.filter(slot => slot.x < 0);
    const right = slots.filter(slot => slot.x > 1);
    const rest = pairNearest(flyers, visible, frame, order).sort((a, b) => a.x - b.x);
    pairNearest(rest.slice(0, left.length), left, frame, order);
    pairNearest(rest.slice(left.length), right, frame, order);
  }
  const targets = {};
  for (const [slot, flyer] of order) {
    const image = flyer.image;
    const ratio = image?.naturalWidth ? image.naturalHeight / image.naturalWidth : slot.height / Math.max(slot.width, 1);
    targets[flyer.id] = { x: slot.x, y: slot.y, width: Math.min(slot.width, slot.height / ratio) };
  }
  return { order: slots.map(slot => order.get(slot)?.id ?? null), targets };
}

/**
 * Give every flyer a landing plan towards its tile.
 * @param {object[]} flyers
 * @param {Record<string, {x: number, y: number, width: number}>} targets tile centres (0–1 of the
 *   screen) and on-screen image width (px)
 * @param {{time: number, width: number, height: number, visualScale: number}} frame
 * @returns {number} time (ms) at which the last butterfly has settled
 */
export function startLanding(flyers, targets, frame) {
  let finish = frame.time;
  for (const flyer of flyers) {
    const target = targets[flyer.id];
    if (!target) continue;
    const seed = hashId(flyer.id);
    const rand = shift => ((seed >>> shift) % 997) / 997;
    const parallax = flyer.layerScale || 1;
    // Current on-screen velocity in screen fractions per second, so the curve leaves
    // in the direction (and at the speed) the butterfly was already flying.
    let vx = ((flyer.vx || 0) * parallax * frame.visualScale + (flyer.windDriftX || 0)) / frame.width + (flyer.ix || 0);
    let vy = ((flyer.vy || 0) * parallax * frame.visualScale + (flyer.windDriftY || 0)) / frame.height + (flyer.iy || 0);
    const speed = Math.hypot(vx * frame.width, vy * frame.height);
    const maxSpeed = 420 * frame.visualScale;
    if (speed > maxSpeed) {
      vx *= maxSpeed / speed;
      vy *= maxSpeed / speed;
    }
    const distance = Math.hypot((target.x - flyer.x) * frame.width, (target.y - flyer.y) * frame.height) / frame.visualScale;
    const duration = 2600 + Math.min(distance, 1500) * .7 + rand(3) * 700;
    const hoverHeight = target.width * (.5 + rand(11) * .4) / frame.height;
    const hoverSide = (rand(17) - .5) * target.width * .6 / frame.width;
    const excited = frame.time < (flyer.exciteUntil || 0) || flyer.dragging;
    flyer.dragging = false;
    flyer.chase = null;
    flyer.swipeAt = 0;
    flyer.swipeKick = 0;
    flyer.windX = 0;
    flyer.windY = 0;
    flyer.windDriftX = 0;
    flyer.windDriftY = 0;
    flyer.pause = 0;
    // Resting when the tap came: it takes off from its perch, wings easing out of the rest pose.
    const perched = Boolean(flyer.perch) || Boolean(flyer.unperch);
    flyer.perch = null;
    flyer.unperch = null;
    flyer.pass = null;
    flyer.passedBy = null;
    if (flyer.takeoff) {
      flyer.angle = flyer.takeoff.angle;
      flyer.takeoff = null;
    }
    flyer.landing = {
      start: frame.time,
      duration,
      target,
      targetSize: target.width / frame.visualScale,
      from: { x: flyer.x, y: flyer.y, vx, vy },
      hover: { x: target.x + hoverSide, y: target.y - hoverHeight },
      size: flyer.size,
      depth: flyer.depth || 0,
      layer: flyer.renderedLayer || 0,
      tilt: flyer.tilt || 0,
      bank: flyer.bank || 0,
      viewAngle: flyer.viewAngle || 0,
      pitch: flyer.renderedPitch || 0,
      brightness: excited ? 1 : flyer.opacity,
      hz: flyer.beatHz || DEFAULT_BEAT_HZ,
      strokeScale: flyer.strokeScale || 1,
      // Gliding or pausing when the tap came: ease out of the held wing pose.
      hold: perched || (flyer.glideBlend || 0) > .5 || flyer.pause > 0 ? flyer.leftFold || 0 : null,
      pathAngle: flyer.angle,
      body: Number.isFinite(flyer.bodyScale) ? flyer.bodyScale : 1,
      flat: flyer.flatShade || 0,
      done: false
    };
    finish = Math.max(finish, frame.time + duration);
  }
  return finish;
}

// Hermite curve: position and velocity continuous with the flight at the start, coming
// to a gentle stop at the hover point.
function hermite(p0, v0, p1, u, span) {
  const u2 = u * u;
  const u3 = u2 * u;
  return p0 * (2 * u3 - 3 * u2 + 1) + v0 * span * (u3 - 2 * u2 + u) + p1 * (-2 * u3 + 3 * u2);
}

/** Advance one landing flyer. Returns true once it is resting on its tile. */
export function advanceLanding(flyer, frame) {
  const plan = flyer.landing;
  const elapsed = Math.max(0, frame.elapsed);
  const t = clamp((frame.time - plan.start) / plan.duration, 0, 1);
  const seconds = plan.duration / 1000;
  const { from, hover, target } = plan;
  const previousX = flyer.x;
  const previousY = flyer.y;

  if (t <= FLIGHT_END) {
    const u = t / FLIGHT_END;
    const span = seconds * FLIGHT_END;
    flyer.x = hermite(from.x, from.vx, hover.x, u, span);
    flyer.y = hermite(from.y, from.vy, hover.y, u, span);
  } else {
    const u = smooth(FLIGHT_END, TOUCHDOWN, t);
    flyer.x = lerp(hover.x, target.x, u);
    flyer.y = lerp(hover.y, target.y, u);
  }

  // Heading follows the flight path, then turns nose-up as it comes in to land.
  const upright = smooth(FLIGHT_END * .55, TOUCHDOWN - .04, t);
  const dx = (flyer.x - previousX) * frame.width;
  const dy = (flyer.y - previousY) * frame.height;
  if (Math.hypot(dx, dy) > .35 * Math.max(elapsed * 60, .01)) {
    const pathAngle = Math.atan2(dy, dx);
    plan.pathAngle += angleDelta(plan.pathAngle, pathAngle) * (1 - Math.exp(-8 * elapsed));
  }
  flyer.tilt = plan.tilt * (1 - upright);
  flyer.angle = plan.pathAngle + angleDelta(plan.pathAngle, UPRIGHT - flyer.tilt) * upright;

  // Out of the pond's depth layers and onto the screen plane, growing/shrinking to tile size.
  const settle = smooth(0, TOUCHDOWN, t);
  flyer.size = lerp(plan.size, plan.targetSize, settle);
  flyer.depth = plan.depth * (1 - settle);
  flyer.depthVelocity = 0;
  flyer.renderedDepth = flyer.depth;
  flyer.renderedLayer = plan.layer * (1 - settle);
  flyer.layerScale = 1 / (1 - flyer.renderedLayer);
  flyer.layerMix = 1 - settle;
  flyer.bank = plan.bank * (1 - upright);
  flyer.renderedBank = flyer.bank + plan.viewAngle * (1 - upright);
  flyer.opacity = lerp(plan.brightness, 1, settle);
  // The gallery image has no 3D body: it shrinks away right after the tap. The wings'
  // shading eases from lit 3D to the flat gallery look before touchdown, so nothing
  // changes when the gallery takes over.
  flyer.bodyScale = plan.body * (1 - smooth(0, BODY_FADE_MS, frame.time - plan.start));
  flyer.flatShade = lerp(plan.flat, 1, smooth(.2, TOUCHDOWN, t));
  flyer.exciteUntil = 0;

  // Wing beats: the butterfly's own stroke all the way to the hover, gentler while it
  // hovers over the tile, then a few slow resting flaps that die away so it ends with
  // its wings open flat.
  const hz = t < FLIGHT_END ? plan.hz
    : t < TOUCHDOWN ? lerp(plan.hz, plan.hz * .55, smooth(FLIGHT_END, TOUCHDOWN, t))
      : lerp(plan.hz * .55, RESTING_HZ, smooth(TOUCHDOWN, TOUCHDOWN + .06, t));
  flyer.wingPhase += elapsed * hz * TAU;
  const cycle = flyer.wingPhase / TAU;
  const flying = 1 - smooth(FLIGHT_END, TOUCHDOWN, t);
  const amplitude = plan.strokeScale * lerp(.6, 1, flying);
  const resting = smooth(TOUCHDOWN - .04, TOUCHDOWN + .04, t);
  const fade = 1 - smooth(TOUCHDOWN, .97, t);
  const unhold = plan.hold === null ? 1 : smooth(0, 150, frame.time - plan.start);
  const foldAt = at => {
    const flight = FOLD_MID + (strokeFold(at) - FOLD_MID) * amplitude;
    // Resting flaps open and close above the tile, never below it.
    const rest = (strokeFold(at) - FOLD_BOTTOM) / (FOLD_TOP - FOLD_BOTTOM) * 1.1;
    const live = lerp(flight, rest, resting) * fade;
    return plan.hold === null ? live : lerp(plan.hold, live, unhold);
  };
  const fold = t >= 1 ? 0 : foldAt(cycle);
  const trail = t >= 1 ? 0 : foldAt(cycle - hz * SHUTTER);
  flyer.foldVelocity = elapsed > 0 && Number.isFinite(flyer.leftFold) ? (fold - flyer.leftFold) / elapsed : 0;
  flyer.leftFold = fold;
  flyer.rightFold = fold;
  flyer.trailLeft = trail;
  flyer.trailRight = trail;
  const stroke = Math.cos(TAU * cycle);
  flyer.sweep = -stroke * .13 * flying * fade;
  flyer.abdomenBend = (35 + 20 * stroke * flying) * Math.PI / 180;
  const lift = -Math.sin(TAU * cycle) * flying;
  flyer.renderedPitch = (plan.pitch + lift * PITCH_SWING * flying) * (1 - upright);
  flyer.renderedDepth = flyer.depth + lift * flyer.size * BEAT_BOB;
  flyer.renderedBob = 0;

  if (t >= 1) {
    // Exact resting pose, matching the gallery tile.
    flyer.x = target.x;
    flyer.y = target.y;
    flyer.angle = UPRIGHT;
    flyer.tilt = 0;
    flyer.leftFold = 0;
    flyer.rightFold = 0;
    flyer.trailLeft = 0;
    flyer.trailRight = 0;
    flyer.foldVelocity = 0;
    flyer.sweep = 0;
    flyer.renderedBob = 0;
    flyer.renderedDepth = 0;
    flyer.renderedPitch = 0;
    flyer.size = plan.targetSize;
    flyer.bodyScale = 0;
    flyer.flatShade = 1;
    plan.done = true;
  }
  flyer.renderedSpeed = 0;
  return plan.done;
}

/** Let rested butterflies take off again (e.g. when returning to the idle screen). */
export function endLanding(flyers) {
  for (const flyer of flyers) {
    if (!flyer.landing) continue;
    flyer.landing = null;
    const speed = flyer.cruiseSpeed || 40;
    flyer.vx = Math.cos(flyer.angle) * speed;
    flyer.vy = Math.sin(flyer.angle) * speed;
    flyer.airspeed = speed;
    flyer.ix = 0;
    flyer.iy = 0;
    // A fresh journey from the tile it rested on.
    flyer.route = null;
    flyer.stops = null;
    flyer.entering = false;
    flyer.offstageUntil = 0;
    flyer.perch = null;
    flyer.unperch = null;
    flyer.pass = null;
    flyer.passedBy = null;
  }
}

// Gallery → discovery (a wave): butterflies lift off their tiles. They start in the exact
// resting pose of the tile (flat, upright, on the screen plane) and ease into their normal
// flight — wing beats, heading, bank, pitch and pond depth — instead of popping into it.
export const TAKEOFF_MS = 1300;
export const BODY_FADE_MS = 450;

export function startTakeoff(flyers, time, origins = {}) {
  for (const flyer of flyers) {
    const [left = 0, right = 0] = origins[flyer.id]?.folds || [];
    const pitch = origins[flyer.id]?.pitch || 0;
    flyer.landing = null;
    const swipe = Boolean(flyer.swipeAt);
    flyer.takeoff = { start: flyer.swipeAt || time, duration: swipe ? 490 : TAKEOFF_MS, swipe, angle: flyer.angle, left, right, pitch };
    flyer.angle = UPRIGHT - (flyer.tilt || 0);
    flyer.depth = 0;
    flyer.depthVelocity = 0;
    flyer.layerMix = 0;
    flyer.bank = 0;
    flyer.chase = null;
    flyer.perch = null;
    flyer.unperch = null;
    flyer.pass = null;
    flyer.passedBy = null;
    flyer.pause = 0;
    flyer.turnVelocity = 0;
    flyer.leftFold = left;
    flyer.rightFold = right;
    flyer.trailLeft = left;
    flyer.trailRight = right;
    flyer.foldVelocity = 0;
    flyer.sweep = 0;
    flyer.renderedLayer = 0;
    flyer.renderedDepth = 0;
    flyer.renderedBob = 0;
    flyer.renderedPitch = pitch;
    flyer.renderedBank = 0;
    flyer.renderedSpeed = 0;
    flyer.bodyScale = 0;
    flyer.flatShade = 1;
  }
}

// Call before advanceFlyer: hands the flight model its own (unblended) heading back.
export function beforeTakeoffStep(flyer, time) {
  if (flyer.takeoff && time >= flyer.takeoff.start) flyer.angle = flyer.takeoff.angle;
}

// Call after advanceFlyer: blends the rendered pose from the tile pose into flight.
export function afterTakeoffStep(flyer, time, elapsed = 0) {
  const plan = flyer.takeoff;
  if (!plan) {
    // Not taking off (e.g. back on the idle screen after the gallery): settle back to
    // full 3D shading with a body.
    const ease = 1 - Math.exp(-2.5 * Math.max(0, elapsed));
    if (flyer.flatShade) flyer.flatShade = flyer.flatShade < .002 ? 0 : flyer.flatShade * (1 - ease);
    if (Number.isFinite(flyer.bodyScale) && flyer.bodyScale < 1) flyer.bodyScale = Math.min(1, flyer.bodyScale + (1 - flyer.bodyScale) * ease + .001);
    return;
  }
  if (time < plan.start) return;
  plan.angle = flyer.angle;
  const t = clamp((time - plan.start) / plan.duration, 0, 1);
  const pose = smooth(0, 1, t);
  const turn = plan.swipe ? smooth(0, .24, t) : pose;
  const wings = smooth(0, .3, t);
  flyer.angle = UPRIGHT - (flyer.tilt || 0) + angleDelta(UPRIGHT - (flyer.tilt || 0), plan.angle) * turn;
  flyer.leftFold = lerp(plan.left, flyer.leftFold, wings);
  flyer.rightFold = lerp(plan.right, flyer.rightFold, wings);
  flyer.trailLeft = lerp(plan.left, flyer.trailLeft, wings);
  flyer.trailRight = lerp(plan.right, flyer.trailRight, wings);
  flyer.foldVelocity *= wings;
  flyer.sweep *= wings;
  flyer.renderedBob *= wings;
  flyer.renderedBank *= pose;
  flyer.renderedPitch = lerp(plan.pitch, flyer.renderedPitch, pose);
  flyer.renderedDepth *= pose;
  flyer.flatShade = 1 - smooth(0, .7, t);
  flyer.bodyScale = smooth(.1, .6, t);
  if (t >= 1) {
    flyer.angle = plan.angle;
    flyer.takeoff = null;
  }
}
