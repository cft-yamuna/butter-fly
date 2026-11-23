// Idle → gallery transition, played inside the 3D flight scene: every butterfly keeps
// flying from exactly where it is (same position, speed, heading, depth, wing beat),
// curves over to its gallery tile, hovers just above it while its wings slow, settles
// down and gives a few lazy flaps before resting flat and upright. The final pose is
// the tile itself (screen plane, no tilt/bank, open wings, tile-sized), so the gallery
// can replace the canvas without a visible jump.

const TAU = Math.PI * 2;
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
    let vx = (flyer.vx || 0) * frame.visualScale * parallax / frame.width + (flyer.ix || 0);
    let vy = (flyer.vy || 0) * frame.visualScale * parallax / frame.height + (flyer.iy || 0);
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
      side: flyer.side || 0,
      tilt: flyer.tilt || 0,
      bank: flyer.bank || 0,
      viewAngle: flyer.viewAngle || 0,
      pitch: flyer.renderedPitch || 0,
      brightness: excited ? 1 : flyer.opacity,
      tempo: flyer.flapSpeed || 14,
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
  flyer.side = plan.side * (1 - smooth(0, FLIGHT_END, t));
  flyer.bank = plan.bank * (1 - upright);
  flyer.renderedBank = (flyer.bank + plan.viewAngle * (1 - upright)) * (1 - flyer.side * .75) + flyer.side * Math.PI / 2 * (1 - upright);
  flyer.renderedPitch = plan.pitch * (1 - upright);
  flyer.opacity = lerp(plan.brightness, 1, settle);
  // The gallery image has no 3D body: it shrinks away right after the tap. The wings'
  // shading eases from lit 3D to the flat gallery look before touchdown, so nothing
  // changes when the gallery takes over.
  flyer.bodyScale = plan.body * (1 - smooth(0, BODY_FADE_MS, frame.time - plan.start));
  flyer.flatShade = lerp(plan.flat, 1, smooth(.2, TOUCHDOWN, t));
  flyer.exciteUntil = 0;

  // Wing beats: flight tempo, slowing through the hover, then a few slow resting flaps
  // that die away so it ends with its wings open flat.
  const tempo = t < FLIGHT_END ? plan.tempo
    : t < TOUCHDOWN ? lerp(plan.tempo, plan.tempo * .4, smooth(FLIGHT_END, TOUCHDOWN, t))
      : lerp(plan.tempo * .4, 4.2, smooth(TOUCHDOWN, 1, t));
  flyer.wingPhase += elapsed * tempo;
  const amplitude = t < FLIGHT_END ? 1.2
    : t < TOUCHDOWN ? lerp(1.2, .85, smooth(FLIGHT_END, TOUCHDOWN, t))
      : .85 * (1 - smooth(TOUCHDOWN, .97, t));
  const stroke = (Math.sin(flyer.wingPhase) + 1) / 2;
  const base = (.06 + (.2 - .06) * flyer.side) * (1 - smooth(TOUCHDOWN, 1, t));
  const fold = t >= 1 ? 0 : base + stroke * amplitude;
  const blend = 1 - Math.exp(-14 * elapsed);
  flyer.leftFold = Number.isFinite(flyer.leftFold) ? flyer.leftFold + (fold - flyer.leftFold) * blend : fold;
  flyer.rightFold = Number.isFinite(flyer.rightFold) ? flyer.rightFold + (fold - flyer.rightFold) * blend : fold;
  flyer.feather = Math.sin(flyer.wingPhase - .55) * 6 * (1 - smooth(FLIGHT_END, TOUCHDOWN, t));
  flyer.renderedBob = Math.sin(flyer.wingPhase - .55) * 2.5 * frame.visualScale * (1 - smooth(TOUCHDOWN - .08, TOUCHDOWN, t));

  if (t >= 1) {
    // Exact resting pose, matching the gallery tile.
    flyer.x = target.x;
    flyer.y = target.y;
    flyer.angle = UPRIGHT;
    flyer.tilt = 0;
    flyer.leftFold = 0;
    flyer.rightFold = 0;
    flyer.feather = 0;
    flyer.renderedBob = 0;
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
    flyer.ix = 0;
    flyer.iy = 0;
  }
}

// Gallery → discovery (a wave): butterflies lift off their tiles. They start in the exact
// resting pose of the tile (flat, upright, on the screen plane) and ease into their normal
// flight — wing beats, heading, bank, pitch and pond depth — instead of popping into it.
export const TAKEOFF_MS = 1300;
export const BODY_FADE_MS = 450;

export function startTakeoff(flyers, time) {
  for (const flyer of flyers) {
    flyer.landing = null;
    flyer.takeoff = { start: time, angle: flyer.angle };
    flyer.angle = UPRIGHT - (flyer.tilt || 0);
    flyer.depth = 0;
    flyer.depthVelocity = 0;
    flyer.layerMix = 0;
    flyer.side = 0;
    flyer.bank = 0;
    flyer.leftFold = 0;
    flyer.rightFold = 0;
    flyer.feather = 0;
    flyer.bodyScale = 0;
    flyer.flatShade = 1;
  }
}

// Call before advanceFlyer: hands the flight model its own (unblended) heading back.
export function beforeTakeoffStep(flyer) {
  if (flyer.takeoff) flyer.angle = flyer.takeoff.angle;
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
  plan.angle = flyer.angle;
  const t = clamp((time - plan.start) / TAKEOFF_MS, 0, 1);
  const pose = smooth(0, 1, t);
  const wings = smooth(0, .3, t);
  flyer.angle = UPRIGHT - (flyer.tilt || 0) + angleDelta(UPRIGHT - (flyer.tilt || 0), plan.angle) * pose;
  flyer.leftFold *= wings;
  flyer.rightFold *= wings;
  flyer.feather *= wings;
  flyer.renderedBob *= wings;
  flyer.renderedBank *= pose;
  flyer.renderedPitch *= pose;
  flyer.renderedDepth *= pose;
  flyer.flatShade = 1 - smooth(0, .7, t);
  flyer.bodyScale = smooth(.1, .6, t);
  if (t >= 1) {
    flyer.angle = plan.angle;
    flyer.takeoff = null;
  }
}
