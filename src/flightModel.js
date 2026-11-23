// Butterfly flight, seen from straight above, as if looking down into a pond.
//
// Units: x/y are fractions of the screen; speeds are px per second on a 1920x1080 screen
// (scaled by frame.visualScale); depth is height towards the viewer in the same px units.
// Wing folds are radians about the body: 0 = wings open flat, ~1.4 = clapped together
// over the back, negative = tips swept below the body.
//
// Kinematics follow high-speed free-flight measurements of real butterflies (Chilasa
// clytia, Appl. Sci. 2021, 11, 2620; Pieris rapae and Danaus wingbeat studies):
// - ~10 Hz wingbeats (7–13 Hz here, big butterflies slower), a near-cosine stroke from
//   about +80° (wings almost clapped over the back) to −40° below the body;
// - the thorax pitches ±30° every beat around ~34° nose-up, lowest at mid-downstroke and
//   highest at mid-upstroke; the abdomen swings ±20° against the wings;
// - lift peaks mid-downstroke (the body rises), thrust peaks at the upstroke and clap
//   (the body surges forward), so paths pulse and wobble at the wingbeat;
// - forewings sweep forward ~15° through the downstroke and back through the upstroke;
// - short glides with wings nearly closed on the back between beats, and longer glides on
//   outspread wings held in a V, losing height;
// - every beat sways the heading a little;
// - pairs occasionally circle each other, climbing, then drift apart.
//
// Calm tempo. Above, the stroke shape and the phase of every body motion are measured;
// the tempo starts from the calm, floating flight of large butterflies — canopy Morphos
// (flapping well under 8 Hz, long glides; Le Roy et al., Science 2021) and paper kites
// (Idea: lazy flaps between long glides) — and is slowed well beyond them, like gentle
// slow motion, so the scene feels calm on a big screen: 1.6–3.2 lazy beats/s, gliding
// about half the time, wide unhurried curves with no darting, slow rises and sinks, a
// soft surge and body rock, and slow courtship circles. Everything is slowed together,
// so the distance covered per wingbeat stays about the same and it still reads as flight.
// Forward speed (about a third of a wingspan a second) is far slower than nature
// (~12 wingspans/s) so the butterflies drift across the screen slowly enough to watch.

const TAU = Math.PI * 2;
export const DOWNSTROKE = .5; // measured strokes are close to a cosine: down ≈ up
export const FOLD_TOP = 1.4; // +80°: wings almost touching over the back
export const FOLD_BOTTOM = -.7; // −40°: wing tips well below the body
const FOLD_MID = (FOLD_TOP + FOLD_BOTTOM) / 2;
const SPAN_UNIT = 110; // reference wingspan (px at 1080p)
const DEG = Math.PI / 180;
// Thoracic pitch oscillation per beat, in degrees: measured ±22–30° at 10 Hz; a calm
// floater rocks more gently.
export const PITCH_SWING = 11;
// How far the body rises and falls with each beat, as a fraction of the wingspan.
export const BEAT_BOB = .035;
const ABDOMEN_BEND = 35 * DEG; // abdomen hangs below the thorax line…
const ABDOMEN_SWING = 20 * DEG; // …and swings against the wings
const SWEEP = .13; // forewing lead-lag, ±7.5°
const SURGE = .12; // forward push at the clap, as a share of the cruising speed
const TURN_LIMIT = .55; // rad/s: calm butterflies sweep round in long, wide curves…
const STARTLED_TURN_LIMIT = 2; // …unless something startles them
const TURN_EASE = .9; // s: how gently the turn rate follows the wanted turn
const MAX_CRAB = Math.tan(30 * Math.PI / 180); // most a calm butterfly drifts off its axis
export const DEFAULT_BEAT_HZ = 2.5; // a mid-sized butterfly's calm wingbeat

// Speeds are in wingspans per second; hz scales the size-based wingbeat; beats and the
// durations are the length of each flapping bout / glide / slow hover; pause is the
// chance per beat of a short closed-wing glide; kick is the heading sway per beat
// (radians); glideAngle is the V held in long glides (swallowtails glide with more than
// 30° of dihedral).
const STYLE_TRAITS = {
  // Large and floaty: a few slow, strong beats, then long glides on held wings.
  glider: {
    hz: [.86, .95], cruise: [.28, .42], beats: [2, 4], glide: [3, 5], hover: [1.2, 2], pause: .06,
    kick: [.01, .02], agility: [.8, 1.1], glideAngle: [.35, .6]
  },
  // Medium: easy flapping broken by glides.
  wanderer: {
    hz: [.95, 1.05], cruise: [.3, .48], beats: [2, 4], glide: [2, 3.4], hover: [1.2, 2.2], pause: .05,
    kick: [.012, .025], agility: [.9, 1.3], glideAngle: [.2, .45]
  },
  // Small: longer bouts of soft fluttering, short glides.
  flutterer: {
    hz: [1.05, 1.15], cruise: [.24, .38], beats: [4, 7], glide: [1.8, 2.8], hover: [1.6, 3], pause: .03,
    kick: [.015, .03], agility: [1, 1.4], glideAngle: [.15, .35]
  },
  // Steady and direct: the quickest of them, holding a straighter line.
  darter: {
    hz: [1, 1.1], cruise: [.4, .56], beats: [3, 5], glide: [1.6, 2.6], hover: [.5, .9], pause: .02,
    kick: [.008, .016], agility: [1, 1.4], glideAngle: [.15, .35]
  }
};

// Calm tempo by size: about 3 beats/s for the smallest butterflies on screen, under 2 for
// the largest (bigger wings beat more slowly).
function sizeBeatHz(span) {
  return DEFAULT_BEAT_HZ * Math.pow(SPAN_UNIT / span, .55);
}

function range(random, min, max) {
  return min + random() * (max - min);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Roughly normally distributed, mean 0, standard deviation 1.
function gaussian(random) {
  return (random() + random() + random() + random() - 2) * 1.732;
}

function initialMode(style, random) {
  const value = random();
  if (style === 'glider') return value < .5 ? 'glide' : value < .9 ? 'powered' : 'hover';
  if (style === 'flutterer') return value < .45 ? 'hover' : value < .9 ? 'powered' : 'glide';
  if (style === 'darter') return value < .78 ? 'powered' : value < .94 ? 'glide' : 'hover';
  return value < .58 ? 'powered' : value < .84 ? 'glide' : 'hover';
}

export function createFlightProfile(random = Math.random, size = SPAN_UNIT) {
  const styles = Object.keys(STYLE_TRAITS);
  const style = styles[Math.floor(random() * styles.length)];
  const traits = STYLE_TRAITS[style];
  const span = clamp(Number.isFinite(size) ? size : SPAN_UNIT, 40, 300);
  const beatHz = clamp(range(random, ...traits.hz) * sizeBeatHz(span), 1.6, 3.2);
  const cruiseSpeed = range(random, ...traits.cruise) * span;
  const poweredDuration = range(random, ...traits.beats) / beatHz;
  const glideDuration = range(random, ...traits.glide);
  const hoverDuration = range(random, ...traits.hover);
  const mode = initialMode(style, random);
  const modeDuration = mode === 'powered' ? poweredDuration : mode === 'glide' ? glideDuration : hoverDuration;
  const depth = range(random, -110, 110);

  return {
    style,
    beatHz,
    cruiseSpeed,
    maxSpeed: cruiseSpeed * 2.4,
    acceleration: cruiseSpeed * range(random, 1.6, 2.4),
    agility: range(random, ...traits.agility),
    kick: range(random, ...traits.kick),
    glideAngle: range(random, ...traits.glideAngle),
    pauseChance: traits.pause * range(random, .6, 1.4),
    strokeScale: range(random, .94, 1.04),
    wingAsymmetry: range(random, .008, .03),
    pitch: range(random, 26, 38),
    viewAngle: range(random, -.15, .15),
    depth,
    cruiseDepth: depth,
    depthRange: range(random, 20, 60),
    depthRate: range(random, .03, .1),
    depthPhase: range(random, 0, TAU),
    climbRate: range(random, 12, 18),
    sinkRate: range(random, 12, 20),
    poweredDuration,
    glideDuration,
    hoverDuration,
    mode,
    modeTime: modeDuration * range(random, .55, 1.35),
    phase: range(random, 0, TAU),
    turnBias: range(random, -.08, .08),
    turnRate: range(random, .05, .18),
    turnStrength: range(random, .08, .25),
    ...createLayerTraits(random)
  };
}

// Pond depth: far butterflies fly low over the water, well behind the screen plane; near
// ones are up close to the viewer. layerOffset is a fraction of the camera distance
// (negative = farther away).
function createLayerTraits(random) {
  const pick = random();
  const layerOffset = pick < .35 ? range(random, -1.35, -.9)
    : pick < .8 ? range(random, -.45, 0)
    : range(random, .12, .3);
  return { layerOffset, layerMix: 0, layerScale: 1 };
}

// Which pond band a butterfly belongs to: 0 far, 1 mid, 2 near.
function layerBand(flyer) {
  const offset = flyer.layerOffset || 0;
  return offset < -.7 ? 0 : offset < .06 ? 1 : 2;
}

const LAYER_EASE = 1.4;

function hashId(id) {
  const text = String(id || 'flyer');
  let hash = 0;
  for (let index = 0; index < text.length; index++) hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  return hash;
}

// ---------------------------------------------------------------------------------------
// Wingbeat

const easeStroke = t => .5 - .5 * Math.cos(Math.PI * t);

/** Wing fold (radians) at a point in the beat; cycle 0 = top of the stroke. */
export function strokeFold(cycle) {
  const c = cycle - Math.floor(cycle);
  if (c < DOWNSTROKE) return FOLD_TOP + (FOLD_BOTTOM - FOLD_TOP) * easeStroke(c / DOWNSTROKE);
  return FOLD_BOTTOM + (FOLD_TOP - FOLD_BOTTOM) * easeStroke((c - DOWNSTROKE) / (1 - DOWNSTROKE));
}

// Forward push over one beat, averaging zero: thrust peaks at the clap at the top of the
// stroke, the downstroke mostly lifts.
function strokeSurge(cycle) {
  return Math.cos(TAU * cycle);
}

// Height of the body over one beat: it is driven up through the downstroke, so it is
// lowest at mid-downstroke and highest at mid-upstroke. The thorax pitch follows the
// same phase (measured: a quarter beat behind the wings).
function strokeLift(cycle) {
  return -Math.sin(TAU * cycle);
}

// Where in the upstroke the wings pass a given fold, to resume flapping from a glide pose.
function upstrokeCycleAt(fold) {
  const share = clamp((fold - FOLD_BOTTOM) / (FOLD_TOP - FOLD_BOTTOM), 0, 1);
  return DOWNSTROKE + Math.acos(1 - 2 * share) / Math.PI * (1 - DOWNSTROKE);
}

// Held wings in a glide, with the slow, small trimming adjustments of a gliding butterfly.
function glidePose(flyer, seconds) {
  return (Number.isFinite(flyer.glideAngle) ? flyer.glideAngle : .3) + Math.sin(seconds * 1.3 + (flyer.phase || 0)) * .02;
}

const SHUTTER = 1 / 200; // motion-blur trail: where the wings were a moment ago

function advanceWings(flyer, frame, busy, elapsed, random) {
  const gliding = flyer.mode === 'glide' && !flyer.dragging;
  if (!Number.isFinite(flyer.glideBlend)) flyer.glideBlend = gliding ? 1 : 0;
  if (!Number.isFinite(flyer.beatRate)) flyer.beatRate = gliding ? 0 : 1;
  if (!Number.isFinite(flyer.wingPhase)) flyer.wingPhase = 0;
  // Into a glide the wings settle onto the held pose; out of it they pick the beat back
  // up from that pose, so neither direction snaps.
  flyer.glideBlend += ((gliding ? 1 : 0) - flyer.glideBlend) * (1 - Math.exp(-elapsed / (gliding ? .35 : .2)));
  const rateTarget = gliding ? 0 : 1;
  flyer.beatRate += (rateTarget - flyer.beatRate) * (1 - Math.exp(-elapsed / (rateTarget > flyer.beatRate ? .2 : .3)));

  const hz = (flyer.beatHz || DEFAULT_BEAT_HZ) * (flyer.mode === 'hover' ? 1.08 : 1) * (busy ? 1.3 : 1);
  const before = flyer.wingPhase / TAU;
  let newBeat = false;
  if (flyer.pause > 0) {
    // A short glide with the wings held almost closed over the back.
    flyer.pause -= elapsed;
    if (flyer.pause <= 0 || busy || gliding) {
      flyer.pause = 0;
      flyer.beatRate = 0;
    }
  } else {
    flyer.wingPhase += TAU * hz * flyer.beatRate * elapsed;
    newBeat = Math.floor(flyer.wingPhase / TAU) > Math.floor(before);
    if (newBeat && !busy && !gliding && !flyer.glideQueued && random() < (flyer.pauseChance || 0)) {
      flyer.wingPhase = Math.floor(flyer.wingPhase / TAU) * TAU;
      flyer.pause = range(random, .2, .45);
    }
  }
  const cycle = flyer.wingPhase / TAU;
  const pausing = flyer.pause > 0;

  // In a turn the outer wing sweeps a little wider.
  const turn = clamp(flyer.turnSignal || 0, -1, 1);
  const blend = flyer.glideBlend;
  const hold = glidePose(flyer, frame.seconds);
  const asymmetry = pausing ? 0 : flyer.wingAsymmetry || 0;
  const scale = flyer.strokeScale || 1;
  const fold = (at, offset, amplitude) => {
    const stroke = FOLD_MID + (strokeFold(at + offset) - FOLD_MID) * amplitude * scale;
    return stroke + (hold - stroke) * blend;
  };
  const left = fold(cycle, -asymmetry, 1 + turn * .08);
  const right = fold(cycle, asymmetry, 1 - turn * .08);
  const trail = pausing ? cycle : cycle - hz * flyer.beatRate * SHUTTER;
  flyer.trailLeft = fold(trail, -asymmetry, 1 + turn * .08);
  flyer.trailRight = fold(trail, asymmetry, 1 - turn * .08);
  flyer.foldVelocity = Number.isFinite(flyer.leftFold) && elapsed > 0 ? (left - flyer.leftFold) / elapsed : 0;
  flyer.leftFold = left;
  flyer.rightFold = right;
  const beating = 1 - blend;
  // Forewings sweep forward through the downstroke and back through the upstroke.
  flyer.sweep = -Math.cos(TAU * cycle) * SWEEP * beating + .03 * blend;
  // The abdomen swings against the wings: bent down most with the wings up.
  flyer.abdomenBend = ABDOMEN_BEND + Math.cos(TAU * cycle) * ABDOMEN_SWING * beating - 5 * DEG * blend;

  return {
    cycle,
    surge: pausing ? 0 : strokeSurge(cycle) * beating,
    lift: pausing ? 0 : strokeLift(cycle) * beating,
    pausing,
    newBeat,
    reachedBottom: Math.floor(cycle - DOWNSTROKE) > Math.floor(before - DOWNSTROKE)
  };
}

// ---------------------------------------------------------------------------------------
// Flight modes: powered flapping, glides on held wings, and slow fluttering "hover".

function selectNextMode(flyer, random) {
  const value = random();
  if (flyer.mode === 'glide') return flyer.style === 'flutterer' && value < .3 ? 'hover' : 'powered';
  if (flyer.mode === 'hover') return flyer.style === 'flutterer' && value < .5 ? 'glide' : 'powered';
  if (flyer.style === 'glider') return value < .85 ? 'glide' : 'hover';
  if (flyer.style === 'flutterer') return value < .3 ? 'hover' : value < .9 ? 'glide' : 'powered';
  if (flyer.style === 'darter') return value < .55 ? 'glide' : value < .7 ? 'hover' : 'powered';
  return value < .6 ? 'glide' : value < .85 ? 'hover' : 'powered';
}

function resetModeTimer(flyer, random) {
  const duration = flyer.mode === 'powered' ? flyer.poweredDuration
    : flyer.mode === 'glide' ? flyer.glideDuration : flyer.hoverDuration;
  flyer.modeTime = Math.max(.05, (duration || 1) * range(random, .7, 1.3));
}

function enterGlide(flyer, random) {
  flyer.glideQueued = false;
  flyer.mode = 'glide';
  resetModeTimer(flyer, random);
}

function leaveGlide(flyer, next, random) {
  const resume = upstrokeCycleAt(glidePose(flyer, 0));
  const cycle = flyer.wingPhase / TAU;
  let target = Math.floor(cycle) + resume;
  if (target < cycle) target += 1;
  flyer.wingPhase = target * TAU;
  flyer.mode = next;
  resetModeTimer(flyer, random);
}

function updateMode(flyer, elapsed, busy, random) {
  // Startled, chasing, or about to brush a neighbour: no gliding — a few beats to
  // manoeuvre instead.
  const flapping = busy || flyer.brushing > .5;
  if (flapping) {
    flyer.glideQueued = false;
    if (flyer.mode === 'glide') {
      leaveGlide(flyer, 'powered', random);
      return;
    }
  }
  if (flyer.glideQueued) return;
  flyer.modeTime -= elapsed;
  if (flyer.modeTime > 0) return;
  let next = selectNextMode(flyer, random);
  if (next === 'glide' && flapping) next = 'powered';
  if (next === 'glide' && flyer.mode !== 'glide') {
    // Finish the downstroke first; the glide starts with the wings at the bottom.
    flyer.glideQueued = true;
    return;
  }
  if (flyer.mode === 'glide') leaveGlide(flyer, next, random);
  else {
    flyer.mode = next;
    resetModeTimer(flyer, random);
  }
}

function updateLayer(flyer, frame) {
  const blend = target => 1 - Math.exp(-target * Math.max(0, frame.elapsed));
  const mixTarget = frame.layered ? 1 : 0;
  flyer.layerMix = Number.isFinite(flyer.layerMix) ? flyer.layerMix + (mixTarget - flyer.layerMix) * blend(LAYER_EASE) : mixTarget;
  if (frame.reducedMotion) flyer.layerMix = mixTarget;
  const offset = (flyer.layerOffset || 0) * flyer.layerMix;
  flyer.layerScale = 1 / (1 - offset);
  flyer.renderedLayer = offset;
}

// ---------------------------------------------------------------------------------------
// Scatter from the gallery

export function scatterFlyers(flyers, origins, time, reducedMotion = false) {
  flyers.forEach((flyer, index) => {
    const origin = origins[flyer.id];
    const hasVisibleOrigin = !reducedMotion && origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)
      && origin.x >= 0 && origin.x <= 1 && origin.y >= 0 && origin.y <= 1;
    const seed = hashId(flyer.id);
    // Tiles scrolled off the side of the gallery: those butterflies fly in from just past
    // that edge of the screen rather than appearing out of nowhere.
    const offSide = !reducedMotion && !hasVisibleOrigin && origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)
      ? (origin.x > 1 ? 1 : origin.x < 0 ? -1 : 0) : 0;
    if (hasVisibleOrigin) {
      flyer.x = origin.x;
      flyer.y = origin.y;
    } else if (offSide) {
      flyer.x = offSide > 0 ? 1.04 : -.04;
      flyer.y = .08 + ((seed % 1013) / 1013 + index * .41421356237) % 1 * .84;
    } else {
      flyer.x = .08 + ((seed % 1009) / 1009 + index * .61803398875) % 1 * .84;
      flyer.y = .08 + ((Math.floor(seed / 1009) % 1013) / 1013 + index * .41421356237) % 1 * .84;
    }
    if (origin && Number.isFinite(origin.size) && origin.size > 0) flyer.size = origin.size;

    const spread = ((seed >>> 7) % 997) / 997;
    const angle = offSide ? (offSide > 0 ? Math.PI : 0) + (spread - .5) * 1.1
      : (seed + index * 977) * 2.399963229728653;
    const speed = Math.min(flyer.maxSpeed, Math.max(1, flyer.cruiseSpeed * (offSide ? .8 + spread * .9 : 1.45)));
    flyer.angle = angle;
    flyer.heading = angle;
    flyer.vx = Math.cos(angle) * speed;
    flyer.vy = Math.sin(angle) * speed;
    flyer.ix = 0;
    flyer.iy = 0;
    flyer.turnVelocity = 0;
    flyer.chase = null;
    flyer.dragging = false;
    flyer.exciteUntil = time + 1200;
  });
}

// Keeps butterflies out of a screen rectangle (pixels), e.g. the text of a fact.
// A butterfly overlapping the zone is pushed out through the nearest on-screen edge
// with a growing impulse (so it visibly flies away); one just outside is steered off.
// Returns a unit-ish steering vector for the caller's acceleration.
function avoidZone(flyer, frame, screenX, screenY, elapsed) {
  const zone = frame.avoid;
  const halfW = (flyer.renderedWidth || flyer.size * frame.visualScale) / 2;
  const halfH = (flyer.renderedHeight || flyer.size * frame.visualScale) / 2;
  const left = zone.left - halfW;
  const right = zone.right + halfW;
  const top = zone.top - halfH;
  const bottom = zone.bottom + halfH;
  const buffer = 70 * frame.visualScale;

  if (screenX > left && screenX < right && screenY > top && screenY < bottom) {
    const edgeRoom = Math.max(50, halfW);
    const exits = [
      { distance: screenX - left, x: -1, y: 0, fits: left > edgeRoom },
      { distance: right - screenX, x: 1, y: 0, fits: right < frame.width - edgeRoom },
      { distance: screenY - top, x: 0, y: -1, fits: top > edgeRoom },
      { distance: bottom - screenY, x: 0, y: 1, fits: bottom < frame.height - edgeRoom }
    ];
    const exit = exits.reduce((best, candidate) => {
      const cost = candidate.distance + (candidate.fits ? 0 : 1e6);
      return cost < best.cost ? { ...candidate, cost } : best;
    }, { cost: Infinity });
    flyer.ix += exit.x * .9 * elapsed;
    flyer.iy += exit.y * .9 * elapsed;
    flyer.exciteUntil = Math.max(flyer.exciteUntil, frame.time + 600);
    return { x: exit.x, y: exit.y };
  }

  const nearestX = clamp(screenX, left, right);
  const nearestY = clamp(screenY, top, bottom);
  const dx = screenX - nearestX;
  const dy = screenY - nearestY;
  const distance = Math.hypot(dx, dy);
  if (distance >= buffer || distance < .001) return { x: 0, y: 0 };
  const strength = 1 - distance / buffer;
  return { x: dx / distance * strength, y: dy / distance * strength };
}

// ---------------------------------------------------------------------------------------
// Chases: two butterflies slowly circle each other for a few seconds, then drift apart.

function canChase(flyer) {
  return !flyer.hidden && !flyer.dragging && !flyer.landing && !flyer.takeoff;
}

function chaseCentre(chase, time) {
  const t = (time - chase.start) / 1000;
  return { x: chase.x + chase.driftX * t, y: chase.y + chase.driftY * t, t };
}

function startChase(first, second, frame, random) {
  const ax = first.x * frame.width;
  const ay = first.y * frame.height;
  const bx = second.x * frame.width;
  const by = second.y * frame.height;
  const x = (ax + bx) / 2;
  const y = (ay + by) / 2;
  const drift = Math.atan2(frame.height / 2 - y, frame.width / 2 - x) + range(random, -1.1, 1.1);
  const driftSpeed = range(random, .25, .5) * (first.cruiseSpeed + second.cruiseSpeed) / 2 * frame.visualScale;
  const scale = frame.visualScale * ((first.layerScale || 1) + (second.layerScale || 1)) / 2;
  const chase = {
    members: [first, second],
    start: frame.time,
    until: frame.time + range(random, 7000, 12000),
    x,
    y,
    driftX: Math.cos(drift) * driftSpeed,
    driftY: Math.sin(drift) * driftSpeed,
    psi: Math.atan2(ay - y, ax - x),
    spin: random() < .5 ? -1 : 1,
    omega: range(random, .65, 1),
    radius: Math.max(24, (first.size + second.size) / 2 * .55 * scale),
    ended: false
  };
  for (const member of chase.members) {
    member.chase = chase;
    member.glideQueued = false;
    if (member.mode === 'glide') leaveGlide(member, 'powered', random);
  }
}

function endChase(chase, frame, random) {
  chase.ended = true;
  const [first, second] = chase.members;
  for (const member of chase.members) {
    if (member.chase !== chase) continue;
    member.chase = null;
    member.chaseCooldownUntil = frame.time + range(random, 15000, 30000);
    if (!canChase(member)) continue;
    const other = member === first ? second : first;
    const away = Math.atan2((member.y - other.y) * frame.height, (member.x - other.x) * frame.width) + range(random, -.5, .5);
    const speed = Math.min(member.maxSpeed, member.cruiseSpeed * 1.3);
    member.heading = away;
    member.turnVelocity = 0;
    member.vx = Math.cos(away) * speed;
    member.vy = Math.sin(away) * speed;
    member.exciteUntil = Math.max(member.exciteUntil || 0, frame.time + 700);
  }
}

/**
 * Starts and ends chases. Call once per frame before advancing the flyers.
 * @param {object[]} flyers the flyers currently in free flight
 * @param {object} frame the frame passed to advanceFlyer
 * @param {{nextAt?: number, max?: number}} state scheduling state kept by the caller
 */
export function updateChases(flyers, frame, state) {
  const random = frame.random || Math.random;
  const time = frame.time;
  for (const flyer of flyers) {
    const chase = flyer.chase;
    if (!chase) continue;
    if (chase.ended || !chase.members.includes(flyer)) {
      flyer.chase = null;
      continue;
    }
    const centre = chaseCentre(chase, time);
    const offScreen = centre.x < frame.width * .05 || centre.x > frame.width * .95
      || centre.y < frame.height * .05 || centre.y > frame.height * .95;
    if (time >= chase.until || offScreen || frame.reducedMotion || chase.members.some(member => !canChase(member))) {
      endChase(chase, frame, random);
    }
  }

  if (!state || frame.reducedMotion || time < (state.nextAt ?? 0)) return;
  state.nextAt = time + range(random, 6000, 12000);
  const active = new Set(flyers.map(flyer => flyer.chase).filter(Boolean)).size;
  if (active >= (state.max ?? 2)) return;
  const free = flyers.filter(flyer => canChase(flyer) && !flyer.chase && time >= (flyer.chaseCooldownUntil || 0));
  if (free.length < 2) return;
  const first = free[Math.floor(random() * free.length)];
  const band = layerBand(first);
  const reach = first.size * 4 * frame.visualScale * (first.layerScale || 1);
  let partner = null;
  let best = reach;
  for (const other of free) {
    if (other === first || layerBand(other) !== band) continue;
    const distance = Math.hypot((other.x - first.x) * frame.width, (other.y - first.y) * frame.height);
    if (distance < best) {
      best = distance;
      partner = other;
    }
  }
  if (partner) startChase(first, partner, frame, random);
}

// Desired on-screen velocity (px/s) to follow the chase orbit.
function chaseVelocity(flyer, chase, frame) {
  const { x, y, t } = chaseCentre(chase, frame.time);
  const lead = chase.members[0] === flyer;
  const spin = chase.spin * chase.omega;
  const angle = chase.psi + spin * t + (lead ? 0 : Math.PI) + Math.sin(t * .5 + (lead ? 0 : 1.7)) * .25;
  const radius = chase.radius * (1 + Math.sin(t * .7 + (lead ? .5 : 2.4)) * .2);
  const targetX = x + Math.cos(angle) * radius;
  const targetY = y + Math.sin(angle) * radius;
  return {
    x: chase.driftX - Math.sin(angle) * radius * spin + (targetX - flyer.x * frame.width) * 3,
    y: chase.driftY + Math.cos(angle) * radius * spin + (targetY - flyer.y * frame.height) * 3
  };
}

// ---------------------------------------------------------------------------------------

export function advanceFlyer(flyer, flyers, frame) {
  updateLayer(flyer, frame);
  if (frame.reducedMotion) {
    const rest = clamp(Number.isFinite(flyer.glideAngle) ? flyer.glideAngle : .15, 0, .35);
    flyer.leftFold = rest;
    flyer.rightFold = rest;
    flyer.trailLeft = rest;
    flyer.trailRight = rest;
    flyer.foldVelocity = 0;
    flyer.sweep = 0;
    flyer.abdomenBend = ABDOMEN_BEND;
    flyer.renderedBob = 0;
    flyer.renderedPitch = flyer.pitch;
    flyer.renderedBank = (flyer.viewAngle || 0) + (flyer.bank || 0);
    flyer.renderedDepth = flyer.depth;
    flyer.renderedSpeed = 0;
    return;
  }

  const elapsed = Math.max(0, frame.elapsed);
  const random = frame.random || Math.random;
  const excited = frame.time < flyer.exciteUntil || flyer.dragging;
  const chase = flyer.chase && !flyer.chase.ended && !flyer.dragging ? flyer.chase : null;
  const busy = excited || Boolean(chase);
  if (!Number.isFinite(flyer.heading)) flyer.heading = flyer.angle || 0;

  if (!flyer.dragging) updateMode(flyer, elapsed, busy, random);
  const wings = advanceWings(flyer, frame, busy, elapsed, random);
  if (!flyer.dragging && flyer.glideQueued && wings.reachedBottom) enterGlide(flyer, random);
  const glide = flyer.glideBlend;

  if (!flyer.dragging) {
    const previousAngle = flyer.angle;
    const parallax = flyer.layerScale || 1;
    const visualScale = frame.visualScale;
    const screenX = flyer.x * frame.width;
    const screenY = flyer.y * frame.height;
    let maxAcceleration = flyer.acceleration * (excited ? 1.5 : 1);
    let agility = flyer.agility;
    let targetSpeed;
    let speedLimit = flyer.maxSpeed;
    let turn = 0;

    if (!Number.isFinite(flyer.turnVelocity)) flyer.turnVelocity = 0;
    if (chase) {
      const desired = chaseVelocity(flyer, chase, frame);
      flyer.heading = Math.atan2(desired.y, desired.x);
      flyer.turnVelocity = 0;
      targetSpeed = Math.hypot(desired.x, desired.y) / (visualScale * parallax);
      speedLimit = flyer.maxSpeed * 3;
      agility = 4;
      maxAcceleration = Math.max(maxAcceleration, targetSpeed * 6);
    } else {
      const mode = flyer.mode;
      turn = flyer.turnBias * .6 + Math.sin(frame.seconds * flyer.turnRate + flyer.phase) * flyer.turnStrength
        + Math.sin(frame.seconds * .15 + flyer.phase * 2) * .06;
      if (mode === 'glide') turn *= .5;
      else if (mode === 'hover') turn *= 1.2;

      // Each wingbeat sways the heading a little, so the path breathes beat by beat. It
      // goes into the turn rate (not the heading), so the sway is a soft curve, not a kink.
      // Lifting off a gallery tile is kept calm until the butterfly is properly airborne.
      const calm = flyer.takeoff ? .3 : 1;
      if (wings.newBeat && mode !== 'glide') {
        const kick = gaussian(random) * flyer.kick * (mode === 'hover' ? 1.5 : 1) * (excited ? 1.4 : 1) * calm;
        flyer.turnVelocity += kick / TURN_EASE;
      }

      // Turn back from the edges of the screen in a wide curve, starting well before it.
      const margin = Math.max(180, flyer.size * visualScale * 2.6);
      let inX = 0;
      let inY = 0;
      if (screenX < margin) inX += Math.min(2, 1 - screenX / margin);
      else if (screenX > frame.width - margin) inX -= Math.min(2, 1 - (frame.width - screenX) / margin);
      if (screenY < margin) inY += Math.min(2, 1 - screenY / margin);
      else if (screenY > frame.height - margin) inY -= Math.min(2, 1 - (frame.height - screenY) / margin);
      const pull = Math.hypot(inX, inY);
      if (pull > 0) {
        turn += angleDelta(flyer.heading, Math.atan2(inY, inX)) * Math.min(pull, 1.5) * 1.1;
        if (screenX < 0 || screenX > frame.width || screenY < 0 || screenY > frame.height) {
          flyer.vx += inX / pull * maxAcceleration * 1.2 * elapsed;
          flyer.vy += inY / pull * maxAcceleration * 1.2 * elapsed;
        }
      }

      targetSpeed = flyer.cruiseSpeed * (mode === 'hover' ? .35 : mode === 'glide' ? .85 : flyer.style === 'darter' ? 1.15 : 1);
      if (excited) targetSpeed *= 1.6;
      targetSpeed = Math.min(targetSpeed, flyer.maxSpeed);
      if (mode === 'glide') agility *= .6;
    }

    let ax = 0;
    let ay = 0;
    if (frame.avoid) {
      const steer = avoidZone(flyer, frame, screenX, screenY, elapsed);
      const strength = Math.hypot(steer.x, steer.y);
      if (strength > 0) {
        ax += steer.x * maxAcceleration * 2.5;
        ay += steer.y * maxAcceleration * 2.5;
        turn += angleDelta(flyer.heading, Math.atan2(steer.y, steer.x)) * 3 * Math.min(1, strength);
      }
    }

    // In the layered pond, butterflies sharing a band keep a clear gap. Like real ones they
    // mostly veer away and ease off when a neighbour comes close (steering, below); only
    // just before touching does a strong repulsion take over, plus a hard push if they touch.
    const layered = frame.layered;
    const band = layered ? layerBand(flyer) : 0;
    let sx = 0;
    let sy = 0;
    let steerX = 0;
    let steerY = 0;
    let brushing = 0;
    let pushX = 0;
    let pushY = 0;
    for (const other of flyers) {
      if (other === flyer) continue;
      if (chase && other.chase === chase) continue;
      const dx = (flyer.x - other.x) * frame.width;
      const dy = (flyer.y - other.y) * frame.height;
      let radius;
      let contact = 0;
      if (layered) {
        if (layerBand(other) !== band) continue;
        // Apparent wingspans on screen; centres closer than half their sum would touch.
        const reach = (flyer.size * (flyer.layerScale || 1) + other.size * (other.layerScale || 1)) * frame.visualScale;
        contact = reach * .52;
        radius = reach * 1.05;
      } else {
        if (Math.abs(flyer.depth - other.depth) > 85) continue;
        if (Math.abs((flyer.renderedLayer || 0) - (other.renderedLayer || 0)) > .12) continue;
        radius = clamp((flyer.size + other.size) * .32 * frame.visualScale, 38, 135);
      }
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared >= radius * radius) continue;

      let nx = dx;
      let ny = dy;
      let distance = Math.sqrt(distanceSquared);
      if (distance < .001) {
        const separationAngle = hashId(flyer.id) * 2.399963229728653;
        nx = Math.cos(separationAngle);
        ny = Math.sin(separationAngle);
        distance = 1;
      }
      const closeness = 1 - Math.min(distance, radius) / radius;
      if (layered) {
        // Veer from neighbours on a collision course; one drifting alongside hardly matters.
        const closing = ((other.vx - flyer.vx) * nx + (other.vy - flyer.vy) * ny) / distance;
        const weight = closeness * (.2 + .8 * clamp(closing / Math.max(10, flyer.cruiseSpeed * .6), 0, 1));
        steerX += nx / distance * weight;
        steerY += ny / distance * weight;
        // Just before wingtips touch, a strong repulsion takes over.
        const inner = clamp((contact * 1.35 - distance) / (contact * .35), 0, 1);
        brushing = Math.max(brushing, inner);
        const force = inner * inner * maxAcceleration * 4;
        sx += nx / distance * force;
        sy += ny / distance * force;
        // Each butterfly resolves half the overlap; its partner does the other half.
        if (distance < contact) {
          const overlap = (contact - distance) * .5;
          pushX += nx / distance * overlap;
          pushY += ny / distance * overlap;
        }
      } else {
        const force = closeness * maxAcceleration * 1.35;
        ax += nx / distance * force;
        ay += ny / distance * force;
      }
    }

    let crowded = 0;
    const avoidStrength = Math.hypot(steerX, steerY);
    if (avoidStrength > 0 && !chase) {
      crowded = Math.min(1, avoidStrength * 2);
      const away = angleDelta(flyer.heading, Math.atan2(steerY, steerX));
      turn += away * crowded * 1.5;
      // A neighbour ahead: slow down rather than be pushed back.
      const ahead = Math.max(0, -Math.cos(away));
      targetSpeed *= 1 - .5 * crowded * ahead;
    }
    flyer.brushing = brushing;

    if (!chase) {
      // The turn rate eases towards the wanted turn and is capped, so paths are long,
      // continuous curves; a little quicker when veering round a neighbour.
      const limit = excited ? STARTLED_TURN_LIMIT : TURN_LIMIT + crowded * .4;
      const wanted = clamp(turn, -limit, limit);
      flyer.turnVelocity += (wanted - flyer.turnVelocity) * (1 - Math.exp(-elapsed / TURN_EASE));
      flyer.turnVelocity = clamp(flyer.turnVelocity, -limit, limit);
      flyer.heading += flyer.turnVelocity * elapsed;
    }
    // Intent follows where the butterfly is actually going once something has pushed it.
    const speedNow = Math.hypot(flyer.vx, flyer.vy);
    if (speedNow > 5 && !chase) flyer.heading += angleDelta(flyer.heading, Math.atan2(flyer.vy, flyer.vx)) * Math.min(1, elapsed);
    ax += (Math.cos(flyer.heading) * targetSpeed - flyer.vx) * agility;
    ay += (Math.sin(flyer.heading) * targetSpeed - flyer.vy) * agility;

    const accelerationMagnitude = Math.hypot(ax, ay);
    if (accelerationMagnitude > maxAcceleration) {
      ax = ax / accelerationMagnitude * maxAcceleration;
      ay = ay / accelerationMagnitude * maxAcceleration;
    }
    flyer.vx += (ax + sx) * elapsed;
    flyer.vy += (ay + sy) * elapsed;
    if (pushX || pushY) {
      // Ease contacts apart (capped per second) so first entering the pond doesn't snap.
      const pushLength = Math.hypot(pushX, pushY);
      const pushLimit = 260 * frame.visualScale * elapsed;
      const pushScale = pushLength > pushLimit ? pushLimit / pushLength : 1;
      flyer.x += pushX * pushScale / frame.width;
      flyer.y += pushY * pushScale / frame.height;
    }
    const speed = Math.hypot(flyer.vx, flyer.vy);
    if (speed > speedLimit) {
      flyer.vx = flyer.vx / speed * speedLimit;
      flyer.vy = flyer.vy / speed * speedLimit;
    }
    // Where steering and the crowd are pushing the butterfly.
    const aimX = flyer.vx;
    const aimY = flyer.vy;
    const flyWhereFacing = !excited && !chase && Number.isFinite(flyer.angle);
    if (flyWhereFacing) {
      // Butterflies fly where they face. Jostled in a crowd, a calm one may crab a little
      // or slow right down, but it is never carried sideways or backwards; instead its
      // body turns (below) towards where it is being pushed, and it flies off that way.
      const fx = Math.cos(flyer.angle);
      const fy = Math.sin(flyer.angle);
      const forward = Math.max(0, flyer.vx * fx + flyer.vy * fy);
      const lateral = clamp(flyer.vy * fx - flyer.vx * fy, -forward * MAX_CRAB, forward * MAX_CRAB);
      flyer.vx = fx * forward - fy * lateral;
      flyer.vy = fy * forward + fx * lateral;
    }

    flyer.ix = clamp(flyer.ix, -.15, .15);
    flyer.iy = clamp(flyer.iy, -.15, .15);
    // The body is pushed forward at the clap and eases through the downstroke.
    const surge = 1 + wings.surge * SURGE * (flyer.mode === 'hover' ? .6 : 1) * (chase ? .5 : 1);
    // Parallax: distant butterflies cross the screen more slowly, near ones faster.
    flyer.x += (flyer.vx * surge * visualScale * parallax / frame.width + flyer.ix) * elapsed;
    flyer.y += (flyer.vy * surge * visualScale * parallax / frame.height + flyer.iy) * elapsed;
    const decay = Math.exp(-2.6 * elapsed);
    flyer.ix *= decay;
    flyer.iy *= decay;

    // Height: flapping climbs, gliding sinks, both drawn back to a preferred height.
    const cruiseDepth = Number.isFinite(flyer.cruiseDepth) ? flyer.cruiseDepth : 0;
    const preferred = cruiseDepth + Math.sin(frame.seconds * (flyer.depthRate || 0) + (flyer.depthPhase || 0)) * (flyer.depthRange || 0);
    const sinking = Math.max(glide, wings.pausing ? .6 : 0);
    const drive = chase ? 18
      : (flyer.climbRate || 15) * (flyer.mode === 'hover' ? .3 : 1) * (1 - sinking) - (flyer.sinkRate || 16) * sinking;
    const climbTarget = drive + (preferred - flyer.depth) * .45;
    flyer.depthVelocity += (climbTarget - flyer.depthVelocity) * (1 - Math.exp(-1.2 * elapsed));
    flyer.depth += flyer.depthVelocity * elapsed;
    if (flyer.depth < -150 || flyer.depth > 150) {
      flyer.depth = clamp(flyer.depth, -150, 150);
      flyer.depthVelocity *= -.35;
    }

    if (flyer.x < -.06 || flyer.x > 1.06) {
      flyer.x = clamp(flyer.x, -.06, 1.06);
      flyer.vx = (flyer.x === -.06 ? Math.abs(flyer.vx) : -Math.abs(flyer.vx)) * .45;
    }
    if (flyer.y < -.08 || flyer.y > 1.08) {
      flyer.y = clamp(flyer.y, -.08, 1.08);
      flyer.vy = (flyer.y === -.08 ? Math.abs(flyer.vy) : -Math.abs(flyer.vy)) * .45;
    }

    const motionX = flyer.vx * surge * visualScale + flyer.ix * frame.width;
    const motionY = flyer.vy * surge * visualScale + flyer.iy * frame.height;
    const facingX = flyWhereFacing ? aimX * visualScale + flyer.ix * frame.width : motionX;
    const facingY = flyWhereFacing ? aimY * visualScale + flyer.iy * frame.height : motionY;
    if (Math.hypot(facingX, facingY) > .5) {
      // The body turns towards where it is going, but never faster than a calm turn: at
      // this slow pace a nudge from a neighbour moves the butterfly, it doesn't spin it.
      const bodyLimit = (excited ? 5 : chase ? 1.5 : 1) * elapsed;
      const bodyTurn = angleDelta(flyer.angle, Math.atan2(facingY, facingX)) * (1 - Math.exp(-4 * elapsed));
      flyer.angle += clamp(bodyTurn, -bodyLimit, bodyLimit);
    }
    const turnVelocity = angleDelta(previousAngle, flyer.angle) / Math.max(elapsed, .001);
    flyer.turnSignal = clamp(turnVelocity, -1, 1);
    const targetBank = clamp(-turnVelocity * .3, -.3, .3);
    flyer.bank += (targetBank - flyer.bank) * (1 - Math.exp(-2 * elapsed));
    flyer.renderedSpeed = Math.hypot(motionX, motionY);
  }

  // The thorax pitches with every beat (nose-down mid-downstroke, nose-up mid-upstroke)
  // around a steep nose-up attitude; flatter in glides, steeper when slow or climbing.
  const pace = clamp((flyer.renderedSpeed || 0) / Math.max(1, flyer.cruiseSpeed * frame.visualScale), 0, 1.5);
  flyer.renderedBob = 0;
  flyer.renderedPitch = (flyer.pitch || 0) * (1 - glide * .6) + (1 - Math.min(pace, 1)) * 10 + wings.lift * PITCH_SWING
    + clamp((flyer.depthVelocity || 0) * .08, -8, 8);
  flyer.renderedBank = (flyer.bank || 0) + (flyer.viewAngle || 0) + Math.sin(TAU * wings.cycle + 1.2) * .03 * (1 - glide);
  flyer.renderedDepth = flyer.depth + wings.lift * flyer.size * BEAT_BOB;
}
