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
// - (real butterflies also glide, briefly with the wings closed on the back and longer on
//   wings held in a V; here they never do: while moving, the wings always beat);
// - every beat sways the heading a little;
// - pairs occasionally circle each other, climbing, then drift apart.
//
// Calm tempo. Above, the stroke shape and the phase of every body motion are measured;
// the tempo starts from the calm, floating flight of large butterflies — canopy Morphos
// (flapping well under 8 Hz, long glides; Le Roy et al., Science 2021) and paper kites
// (Idea: lazy flaps between long glides) — and is slowed well beyond them, like gentle
// slow motion, so the scene feels calm on a big screen: 1.6–3.2 lazy beats/s, bouts of
// full flapping between softer, smaller flutters, wide unhurried curves with no darting, slow rises and sinks, a
// soft surge and body rock, and slow courtship circles. Everything is slowed together,
// so the distance covered per wingbeat stays about the same and it still reads as flight.
// Forward speed (well under a wingspan a second on average) is far slower than nature
// (~12 wingspans/s) so the butterflies drift across the screen slowly enough to watch.
//
// Where they go. Tracked butterflies move as a correlated random walk (Pieris rapae:
// Kareiva & Shigesada, Oecologia 1983; Root & Kareiva, Ecology 1984): the heading
// persists from one move to the next, but the turning keeps changing irregularly; on the
// way their height over the ground rises and falls too. Moving between patches they range
// widely rather than circling one spot. So here:
// - the turn rate takes a slow random walk (straight stretches, long bends either way, the
//   odd loop) on top of a steady pull towards the next far-off stop on a journey;
// - a journey comes in over an edge, crosses the pond by way of a few far-apart stops and
//   flies out of the frame; out of sight, the butterfly waits a moment and comes back in
//   over another edge, at a new height;
// - height over the pond changes on the way: it climbs towards the viewer while flapping
//   (growing in perspective) and sinks back towards the water more gently (shrinking);
// - and it never holds one height for long: butterfly flight is erratic in all three
//   dimensions, the path bobbing up and down as much as it swerves side to side (Dudley,
//   The Biomechanics of Insect Flight, 2000), so on top of those slow changes the climb
//   rate takes its own random walk, as the turn rate does — a climb, then a dip, every few
//   seconds — and the butterfly keeps growing and shrinking as it flies;
// - meeting another on the wing, it often doesn't turn aside but passes over or under it,
//   climbing past or dipping below its height just as their paths cross, so one is seen
//   to go beneath the other and come up above it (males fly up to inspect passing
//   butterflies, and paths cross in all three dimensions: Rutowski, Am. Nat. 1991);
// - full flapping builds speed, so a flapping butterfly covers more ground, and now and
//   then a longer bout goes faster still; a soft flutter carries it on more slowly.
//
// Resting. Butterflies spend much of the day perched, not flying, and at rest they are not
// spread open and still: many hold their wings closed up over the back, or raised in a V,
// and slowly open and close them, warming in the sun (dorsal, lateral and V-shaped
// "reflectance" basking: Clench, Ecology 1966; Kingsolver, J. Res. Lepid. 1985). So here:
// - each butterfly now and then glides in, slows, brakes with a few flaps and settles on
//   the spot (at its height over the pond), then rests for a while and flies on, so the
//   group at rest keeps changing; at any time a good share of the pond is resting;
// - at rest its forewings are drawn back and the wings come up over the back, opening and
//   closing slowly, like breathing: some mostly closed and opening now and then, others
//   basking in a wider V; the wings never stop — shallow part-way breaths run on between
//   the deep ones;
// - a take-off starts from the raised wings with a first downstroke (Pieris: Sunada et al.,
//   J. Exp. Biol. 1993); a calm one eases into flight, but a resting butterfly can also
//   startle — at a touch, a neighbour brushing past, or for no visible reason — and burst
//   away with quick beats, climbing towards the viewer.

import { WAVE_WINDOW_MS } from './waveGesture.js';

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
// Height over the pond, as a share of the camera distance: negative is farther away, down
// towards the water; positive is up towards the viewer.
const LAYER_MIN = -1.4;
const LAYER_MAX = .4;
export const DEPTH_NEAR = .09; // butterflies closer than this in height can meet; farther apart, one just overlaps the other
const RISE_LIMIT = .06; // camera distances/s: a flapping climb, about as steep as it flies
const SINK_LIMIT = .04; // sinking back down, mostly in glides, is gentler
const LAYER_RATE = .22; // 1/s: how readily it closes on the height it is making for
const HEIGHT_DRIFT = .3; // how far the height it makes for wanders (camera distances)…
const HEIGHT_DRIFT_TIME = 10; // …and how slowly (s)
// The climb-or-dive rate laid over that, in log camera distance per second (so a share of
// its size per second, the same near or far)…
const HEIGHT_SWAY = .16;
const HEIGHT_SWAY_TIME = 1.1; // …and how long one climb or dip runs before it changes (s)
const HEIGHT_ROOM = .25; // near the top or bottom of the pond it can only turn back
const SIZE_RATE_LIMIT = .2; // calm: it never grows or shrinks by more than ~a fifth a second
const GLIDE_DRAG = 1.2; // s: how quickly a glide bleeds off the speed flapping built up
const ARRIVE = .13; // share of the shorter screen side: close enough to a stop on a journey

// Speeds are in wingspans per second; hz scales the size-based wingbeat; beats and the
// durations are the length of each flapping bout / (unused) glide / soft flutter; kick is
// the heading sway per beat (radians); glideAngle is the V a glide would hold, also the
// still pose for reduced motion. flap is the speed flapping builds up (× cruise); burst is the chance
// that a bout is a longer, faster one, and burstBoost how much faster; meander is how
// much the turn rate wanders (rad/s); stops is how many far-off spots a journey visits
// before it heads out of the frame. fly is how long it flies between rests and rest how
// long it rests (s); bask is the chance it basks in a wide V rather than resting with
// its wings mostly closed.
const STYLE_TRAITS = {
  // Large and floaty: a few slow, strong beats, then long soft flutters.
  glider: {
    hz: [.86, .95], cruise: [.28, .42], beats: [2, 4], glide: [3, 5], hover: [1.2, 2],
    kick: [.01, .02], agility: [.8, 1.1], glideAngle: [.35, .6],
    flap: [1.8, 2.2], burst: .22, burstBoost: [1.35, 1.6], meander: [.26, .36], stops: [1, 2],
    fly: [30, 75], rest: [8, 20], bask: .6
  },
  // Medium: easy flapping broken by softer flutters.
  wanderer: {
    hz: [.95, 1.05], cruise: [.3, .48], beats: [2, 4], glide: [2, 3.4], hover: [1.2, 2.2],
    kick: [.012, .025], agility: [.9, 1.3], glideAngle: [.2, .45],
    flap: [1.7, 2.1], burst: .25, burstBoost: [1.4, 1.7], meander: [.32, .44], stops: [1, 3],
    fly: [20, 60], rest: [8, 22], bask: .5
  },
  // Small: longer bouts of fluttering.
  flutterer: {
    hz: [1.05, 1.15], cruise: [.24, .38], beats: [4, 7], glide: [1.8, 2.8], hover: [1.6, 3],
    kick: [.015, .03], agility: [1, 1.4], glideAngle: [.15, .35],
    flap: [1.5, 1.8], burst: .18, burstBoost: [1.3, 1.5], meander: [.38, .5], stops: [2, 3],
    fly: [12, 40], rest: [10, 26], bask: .3
  },
  // Steady and direct: the quickest of them, holding a straighter line.
  darter: {
    hz: [1, 1.1], cruise: [.4, .56], beats: [3, 5], glide: [1.6, 2.6], hover: [.5, .9],
    kick: [.008, .016], agility: [1, 1.4], glideAngle: [.15, .35],
    flap: [1.7, 2], burst: .35, burstBoost: [1.4, 1.75], meander: [.2, .28], stops: [0, 2],
    fly: [20, 55], rest: [6, 18], bask: .3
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

// Share of the time spent in a soft flutter rather than full flapping.
const SOFT_SHARE = { glider: .55, wanderer: .5, flutterer: .6, darter: .4 };

function initialMode(style, random) {
  return random() < (SOFT_SHARE[style] ?? .5) ? 'hover' : 'powered';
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
    maxSpeed: cruiseSpeed * 3.8,
    acceleration: cruiseSpeed * range(random, 1.6, 2.4),
    flapBoost: range(random, ...traits.flap),
    burstChance: traits.burst * range(random, .7, 1.3),
    burstBoost: range(random, ...traits.burstBoost),
    meander: range(random, ...traits.meander),
    meanderTime: range(random, 1.2, 2.6),
    wander: 0,
    agility: range(random, ...traits.agility),
    kick: range(random, ...traits.kick),
    glideAngle: range(random, ...traits.glideAngle),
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
    ...createLayerTraits(random),
    ...createRestTraits(random, traits)
  };
}

// How it rests: a basker holds its wings in a wide V and opens them nearly flat; the
// others keep them mostly closed over the back and open them part-way now and then.
// restIn is the flying time left before it looks for a spot to settle (the first rest
// comes soon for some, so the pond starts with a mix).
function createRestTraits(random, traits) {
  const bask = random() < traits.bask ? 1 : 0;
  return {
    bask,
    restClosed: bask ? range(random, .75, .95) : range(random, 1.1, 1.25),
    restOpen: bask ? range(random, .15, .3) : range(random, .45, .65),
    restIn: range(random, 1, 40),
    restShape: 0 // how far into the resting pose (0–1): the renderer's soft wing shape
  };
}

// Pond depth: far butterflies fly low over the water, well behind the screen plane; near
// ones are up close to the viewer. layerOffset is a fraction of the camera distance
// (negative = farther away). It changes as the butterfly climbs and sinks; layerTarget is
// the height it is making for. Far heights are picked most, since far butterflies look
// small and it takes more of them to fill the pond.
function pickLayer(random) {
  const pick = random();
  return pick < .35 ? range(random, -1.35, -.9)
    : pick < .8 ? range(random, -.45, 0)
    : range(random, .12, .38);
}

function createLayerTraits(random) {
  const layerOffset = pickLayer(random);
  // Climb and pass timing start out on every butterfly, so they all share one shape.
  return { layerOffset, layerTarget: layerOffset, layerVelocity: 0, layerMix: 0, layerScale: 1,
    climb: 0, passAfter: 0, passScanAt: 0, screenVx: 0, screenVy: 0 };
}

// Close enough in height to meet (and to steer round each other).
function sameDepth(first, second) {
  return Math.abs((first.layerOffset || 0) - (second.layerOffset || 0)) < DEPTH_NEAR;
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

// Wings in a glide: held in a V, but never still on screen — they rock softly up and down
// about the held pose, a slow, shallow movement (about one every 2 s), far gentler than a
// beat. (A real glide holds the wings nearly still; here they always keep moving.)
// Each glide's rocking starts as the glide does, rising with the last upstroke, so the
// beat winding down and the rocking never cancel out into a still moment.
const GLIDE_ROCK = .12; // rad
const GLIDE_ROCK_RATE = 3.3; // rad/s
function glidePose(flyer, seconds) {
  const since = seconds - (Number.isFinite(flyer.rockFrom) ? flyer.rockFrom : 0);
  return (Number.isFinite(flyer.glideAngle) ? flyer.glideAngle : .3)
    + Math.sin(since * GLIDE_ROCK_RATE * (.9 + .2 * (flyer.strokeScale || 1))) * GLIDE_ROCK;
}

const SHUTTER = 1 / 200; // motion-blur trail: where the wings were a moment ago
const SOFT_ARC = .72; // a soft flutter beats through about three quarters of the full arc…
const SOFT_SPEED = .5; // …and carries the butterfly on at a gentler speed (× cruise)

function advanceWings(flyer, frame, busy, elapsed, random) {
  const gliding = flyer.mode === 'glide' && !flyer.dragging;
  if (gliding && !flyer.rocking) flyer.rockFrom = frame.seconds;
  flyer.rocking = gliding;
  if (!Number.isFinite(flyer.glideBlend)) flyer.glideBlend = gliding ? 1 : 0;
  if (!Number.isFinite(flyer.beatRate)) flyer.beatRate = gliding ? 0 : 1;
  if (!Number.isFinite(flyer.wingPhase)) flyer.wingPhase = 0;
  // Into a glide the wings settle onto the held pose; out of it they pick the beat back
  // up from that pose, so neither direction snaps.
  flyer.glideBlend += ((gliding ? 1 : 0) - flyer.glideBlend) * (1 - Math.exp(-elapsed / (gliding ? .35 : .2)));
  const rateTarget = gliding ? 0 : 1;
  flyer.beatRate += (rateTarget - flyer.beatRate) * (1 - Math.exp(-elapsed / (rateTarget > flyer.beatRate ? .2 : .3)));

  let hz = (flyer.beatHz || DEFAULT_BEAT_HZ) * (flyer.mode === 'hover' ? .92 : 1); // soft flutter: a touch slower
  // Startled: quicker. A faster bout beats a little quicker too, but stays a lazy beat.
  if (busy) hz *= flyer.swipeAt ? 1.9 : 1.3;
  else if (flyer.burst && flyer.mode === 'powered') hz = Math.max(hz, Math.min(hz * 1.12, 3.2));
  // Coming in to settle, the beat slows.
  if (flyer.perch) hz *= flyer.perch.beat ?? 1;
  // The wings never stop between beats: no pauses with them held over the back.
  flyer.pause = 0;
  const before = flyer.wingPhase / TAU;
  flyer.wingPhase += TAU * hz * flyer.beatRate * elapsed;
  const newBeat = Math.floor(flyer.wingPhase / TAU) > Math.floor(before);
  const cycle = flyer.wingPhase / TAU;

  // In a turn the outer wing sweeps a little wider.
  const turn = clamp(flyer.turnSignal || 0, -1, 1);
  const blend = flyer.glideBlend;
  const hold = glidePose(flyer, frame.seconds);
  flyer.holdFold = hold;
  const asymmetry = flyer.wingAsymmetry || 0;
  // A soft flutter beats through a smaller arc than full flapping; it eases between the two.
  const arc = flyer.mode === 'hover' && !busy ? SOFT_ARC : 1;
  flyer.strokeArc = Number.isFinite(flyer.strokeArc) ? flyer.strokeArc + (arc - flyer.strokeArc) * (1 - Math.exp(-elapsed / .5)) : arc;
  const scale = (flyer.strokeScale || 1) * flyer.strokeArc;
  const fold = (at, offset, amplitude) => {
    const stroke = FOLD_MID + (strokeFold(at + offset) - FOLD_MID) * amplitude * scale;
    return stroke + (hold - stroke) * blend;
  };
  const left = fold(cycle, -asymmetry, 1 + turn * .08);
  const right = fold(cycle, asymmetry, 1 - turn * .08);
  const trail = cycle - hz * flyer.beatRate * SHUTTER;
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
    surge: strokeSurge(cycle) * beating,
    lift: strokeLift(cycle) * beating,
    newBeat,
    reachedBottom: Math.floor(cycle - DOWNSTROKE) > Math.floor(before - DOWNSTROKE)
  };
}

// ---------------------------------------------------------------------------------------
// Flight modes: full flapping ('powered') and a soft, slower flutter ('hover'). The glide
// machinery (wings held in a V) is kept for a butterfly put into 'glide' directly, but none
// chooses to glide: the wings are always beating.

// Moving, a butterfly always beats its wings: it never glides on held wings. After a
// bout of full flapping it either flaps on or eases into a soft flutter; a soft flutter
// is followed by full flapping again.
function selectNextMode(flyer, random) {
  if (flyer.mode !== 'powered') return 'powered';
  return random() < (SOFT_SHARE[flyer.style] ?? .5) ? 'hover' : 'powered';
}

// Flying in the layered pond (where height over the water shows as size).
const inPond = flyer => (flyer.layerMix || 0) > .5;
// Climbing well up towards the viewer: that takes flapping.
const rising = flyer => inPond(flyer) && (flyer.layerGoal ?? flyer.layerTarget ?? flyer.layerOffset ?? 0) - (flyer.layerOffset || 0) > .2;

function resetModeTimer(flyer, random) {
  const duration = flyer.mode === 'powered' ? flyer.poweredDuration
    : flyer.mode === 'glide' ? flyer.glideDuration : flyer.hoverDuration;
  // Now and then a bout of flapping is a longer, faster one (more likely on a climb), and
  // the glide after it carries the butterfly on for longer.
  const afterBurst = Boolean(flyer.burst);
  flyer.burst = flyer.mode === 'powered' && random() < (flyer.burstChance || 0) * (rising(flyer) ? 1.8 : 1);
  const stretch = flyer.burst ? range(random, 1.7, 2.4) : flyer.mode === 'glide' && afterBurst ? range(random, 1.8, 2.5) : 1;
  flyer.modeTime = Math.max(.05, (duration || 1) * range(random, .7, 1.3) * stretch);
  // A fast bout often climbs up towards the viewer; a long glide drifts down towards the water.
  if (inPond(flyer) && !flyer.chase) {
    const layer = flyer.layerOffset || 0;
    if (flyer.burst && random() < .5) flyer.layerTarget = Math.min(LAYER_MAX, Math.max(flyer.layerTarget ?? layer, layer + range(random, .2, .55)));
    else if (flyer.mode === 'glide' && random() < .15) flyer.layerTarget = Math.max(LAYER_MIN, Math.min(flyer.layerTarget ?? layer, layer - range(random, .1, .3)));
  }
}

function enterGlide(flyer, random) {
  flyer.glideQueued = false;
  flyer.mode = 'glide';
  resetModeTimer(flyer, random);
}

function leaveGlide(flyer, next, random) {
  // Settled on the held pose: pick the beat back up on the upstroke from that pose. Cut
  // short before the wings had settled, the stroke simply carries on from where it is.
  if ((flyer.glideBlend ?? 1) > .97) {
    const resume = upstrokeCycleAt(flyer.holdFold ?? glidePose(flyer, 0));
    const cycle = flyer.wingPhase / TAU;
    let target = Math.floor(cycle) + resume;
    if (target < cycle) target += 1;
    flyer.wingPhase = target * TAU;
  }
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
  if (next === 'glide' && flyer.mode !== 'glide' && rising(flyer) && random() < .25) next = 'powered';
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

function applyLayer(flyer) {
  const offset = (flyer.layerOffset || 0) * (Number.isFinite(flyer.layerMix) ? flyer.layerMix : 1);
  flyer.layerScale = 1 / (1 - offset);
  flyer.renderedLayer = offset;
}

function updateLayer(flyer, frame) {
  const blend = target => 1 - Math.exp(-target * Math.max(0, frame.elapsed));
  const mixTarget = frame.layered ? 1 : 0;
  flyer.layerMix = Number.isFinite(flyer.layerMix) ? flyer.layerMix + (mixTarget - flyer.layerMix) * blend(LAYER_EASE) : mixTarget;
  if (frame.reducedMotion) flyer.layerMix = mixTarget;
  applyLayer(flyer);
}

// Climbing towards the viewer and sinking back towards the water, smoothly, on the way to
// the height it is making for — which itself drifts slowly up and down, so the height is
// never quite still. Climbing takes flapping; sinking comes most easily in a glide.
function moveLayer(flyer, elapsed, random, excited = false) {
  const layer = Number.isFinite(flyer.layerOffset) ? flyer.layerOffset : 0;
  if (!Number.isFinite(flyer.layerTarget)) flyer.layerTarget = layer;
  if (!Number.isFinite(flyer.layerVelocity)) flyer.layerVelocity = 0;
  const memory = Math.exp(-elapsed / HEIGHT_DRIFT_TIME);
  const pass = flyer.pass;
  const drift = flyer.chase ? 0 : HEIGHT_DRIFT; // a courting pair keeps to one height
  flyer.heightDrift = (Number.isFinite(flyer.heightDrift) ? flyer.heightDrift : 0) * memory
    + drift * Math.sqrt(1 - memory * memory) * gaussian(random);
  flyer.layerGoal = pass ? pass.target : clamp(flyer.layerTarget + flyer.heightDrift, LAYER_MIN, LAYER_MAX);
  const glide = clamp(flyer.glideBlend || 0, 0, 1);
  let want = pass ? passClimb(pass, layer)
    : clamp((flyer.layerGoal - layer) * LAYER_RATE, -SINK_LIMIT, RISE_LIMIT);
  if (!pass) want *= want > 0 ? .2 + .8 * (1 - glide) : .45 + .55 * glide;
  // The climb and dip of an erratic path, as fast near the water as up by the viewer in
  // how quickly the size changes; a courting pair keeps to one height together.
  const swayMemory = Math.exp(-elapsed / HEIGHT_SWAY_TIME);
  const sway = flyer.chase || pass || flyer.passedBy ? 0 : HEIGHT_SWAY * (flyer.mode === 'hover' ? .8 : 1);
  flyer.climb = (Number.isFinite(flyer.climb) ? flyer.climb : 0) * swayMemory
    + sway * Math.sqrt(1 - swayMemory * swayMemory) * gaussian(random);
  // A startled butterfly escapes upwards: no dips until it has calmed down.
  let climb = (excited ? Math.max(0, flyer.climb) : flyer.climb) * (1 - layer);
  climb *= clamp((climb > 0 ? LAYER_MAX - layer : layer - LAYER_MIN) / HEIGHT_ROOM, 0, 1);
  const limit = (pass ? PASS_SIZE_RATE : SIZE_RATE_LIMIT) * (1 - layer);
  want = clamp(want + climb, -limit, limit);
  flyer.layerVelocity += (want - flyer.layerVelocity) * (1 - Math.exp(-elapsed / (pass ? PASS_EASE : 1.6)));
  if (!flyer.perch) flyer.layerVelocity = clamp(flyer.layerVelocity, -limit, limit);
  flyer.layerOffset = clamp(layer + flyer.layerVelocity * elapsed, LAYER_MIN, LAYER_MAX);
}

// Over and under: as a butterfly's picture starts to overlap another's, a little above or
// below it, it often climbs over it or dips under it there and then, so one is seen to go
// beneath the other or come up over it while they cross.
const PASS_DEPTH = .3; // only one within this much of its height is passed (camera distances)
const PASS_GAP = .16; // how far past the other's height it ends up
const PASS_START = 1.1; // it starts across once they are this close (in their mean apparent wingspan)
const PASS_RATE = 2.4; // 1/s: how firmly it makes for the new height
const PASS_EASE = .5; // s: how quickly its climb follows
const PASS_SIZE_RATE = .28; // a pass may change its size a little faster than a calm climb
const PASS_CHANCE = .95; // share of meetings it turns into a pass
const PASS_REST = [2, 6]; // s before it passes another again
const PASS_SCAN = 70; // ms between looks for one to pass (a meeting lasts far longer)

// On a pass it makes for the far side of the other's height.
function passClimb(pass, layer) {
  return (pass.target - layer) * PASS_RATE;
}

// How far apart the two are, in their mean apparent wingspan, and when they will be
// closest (s from now).
function meeting(flyer, other, frame) {
  const span = (flyer.size * (flyer.layerScale || 1) + other.size * (other.layerScale || 1)) / 2 * (frame.visualScale || 1);
  const rx = (other.x - flyer.x) * frame.width;
  const ry = (other.y - flyer.y) * frame.height;
  const ux = (other.screenVx || 0) - (flyer.screenVx || 0);
  const uy = (other.screenVy || 0) - (flyer.screenVy || 0);
  const closing = ux * ux + uy * uy;
  return { distance: Math.hypot(rx, ry) / span, time: closing < 1 ? -1 : -(rx * ux + ry * uy) / closing };
}

function endPass(flyer, random, time) {
  const pass = flyer.pass;
  flyer.pass = null;
  if (!pass) return;
  if (pass.other.passedBy === flyer) pass.other.passedBy = null;
  flyer.passAfter = time + range(random, ...PASS_REST) * 1000;
  // Stay at the new height for now rather than drifting straight back through the other.
  flyer.layerTarget = clamp(pass.target - (flyer.heightDrift || 0), LAYER_MIN, LAYER_MAX);
}

function planPass(flyer, flyers, frame, random, busy) {
  const time = frame.time || 0;
  const pass = flyer.pass;
  if (pass) {
    const other = pass.other;
    if (busy || time > pass.until || other.perch || other.hidden || other.dragging || other.landing || (other.offstageUntil || 0) > time) endPass(flyer, random, time);
    // Keep to the far side of the other's height as it rises and falls.
    else pass.target = clamp((other.layerOffset || 0) + pass.side * PASS_GAP, LAYER_MIN, LAYER_MAX);
    return;
  }
  if (flyer.passedBy && flyer.passedBy.pass?.other !== flyer) flyer.passedBy = null;
  if (busy || flyer.passedBy || time < (flyer.passAfter || 0) || (flyer.offstageUntil || 0) > time) return;
  if (time < (flyer.passScanAt || 0)) return;
  flyer.passScanAt = time + PASS_SCAN;
  const layer = flyer.layerOffset || 0;
  const reach = flyer.size * (flyer.layerScale || 1);
  const scale = (frame.visualScale || 1) * PASS_START;
  for (const other of flyers) {
    // Cheap first: is it anywhere near on screen, and at about its height?
    const near = (reach + other.size * (other.layerScale || 1)) * scale;
    if (Math.abs(other.x - flyer.x) * frame.width > near || Math.abs(other.y - flyer.y) * frame.height > near) continue;
    const dz = (other.layerOffset || 0) - layer;
    if (other === flyer || Math.abs(dz) > PASS_DEPTH) continue;
    if (other.perch || other.unperch || other.hidden || other.dragging || other.landing || other.pass || other.passedBy || (other.offstageUntil || 0) > time) continue;
    if (other.chase && !other.chase.ended) continue;
    const { distance, time: meet } = meeting(flyer, other, frame);
    // Just coming over it, and still closing.
    if (distance > PASS_START || distance < PASS_START * .75 || meet < .3) continue;
    // From above it dips under; from below it climbs over.
    const side = dz < 0 ? -1 : 1;
    const target = (other.layerOffset || 0) + side * PASS_GAP;
    if (target < LAYER_MIN + .05 || target > LAYER_MAX - .02) continue;
    if (random() > PASS_CHANCE) {
      flyer.passAfter = time + 1500;
      return;
    }
    flyer.pass = { other, side, target, until: time + 4000 };
    // The one being passed holds its height meanwhile.
    other.passedBy = flyer;
    return;
  }
}

// ---------------------------------------------------------------------------------------
// Journeys: in over an edge, across the pond by way of a few far-apart stops, and out of
// the frame; then, out of sight, back in over another edge a moment later.

// How far past an edge the centre must be before none of the butterfly shows: half its
// picture's diagonal, in perspective, with room for its height bob.
function sightReach(flyer, frame) {
  const picture = Math.max(flyer.renderedWidth || 0, flyer.renderedHeight || 0, (flyer.size || SPAN_UNIT) * frame.visualScale);
  const perspective = Math.max(flyer.layerScale || 1, 1 / (1 - clamp(flyer.layerOffset || 0, LAYER_MIN, LAYER_MAX)));
  return picture * perspective * .8 + 8;
}

function outOfSight(flyer, frame) {
  const reach = sightReach(flyer, frame);
  const x = flyer.x * frame.width;
  const y = flyer.y * frame.height;
  return x < -reach || x > frame.width + reach || y < -reach || y > frame.height + reach;
}

function stopCount(flyer, random) {
  const [fewest, most] = STYLE_TRAITS[flyer.style]?.stops || [0, 2];
  return fewest + Math.floor(random() * (most - fewest + 1));
}

// Gathering spots: a few sunny, nectar-rich patches over the pond that drift slowly
// across it over minutes. Real butterflies bunch where the flowers and sun are and leave
// stretches of open water between, so many journeys make for one of these, and a
// butterfly passing through one is more likely to come down there. The patches depend
// only on the time, so every butterfly sees the same ones.
const GATHER_SPOTS = [
  // periods (s) of the x and y drift, their starting phases, and the patch's radius
  // (share of the screen height)
  { px: 1300, py: 950, ax: 1.3, ay: 4.1, spread: .12 },
  { px: 1650, py: 1200, ax: 3.6, ay: .7, spread: .15 },
  { px: 2050, py: 1500, ax: 5.2, ay: 2.6, spread: .1 }
];
const GATHER_CHANCE = .8; // share of stops made at a gathering spot
const GATHER_HOPS = [4, 8]; // short hops across a patch before it travels on
const HOP_TIME = 12000; // ms: giving up on a hop that it keeps looping past
const GATHER_REST = 4; // how much sooner a butterfly at a gathering spot comes down
const FORAGE_SPEED = .6; // share of its usual speed while foraging about a patch…
const FORAGE_TURN = .5; // …and how much tighter (rad/s) it can turn there
const FLOWER_HOP = [3, 8]; // s: flying time between rests while flower-hopping at a patch

/** Where the gathering spots are at a moment (0–1 of the screen), and how wide each is. */
export function gatheringSpots(time = 0) {
  const seconds = time / 1000;
  return GATHER_SPOTS.map(spot => ({
    x: .5 + .34 * Math.sin(seconds * 2 * Math.PI / spot.px + spot.ax),
    y: .5 + .3 * Math.sin(seconds * 2 * Math.PI / spot.py + spot.ay),
    spread: spot.spread
  }));
}

// How far a butterfly is from a patch, in patch widths (screen heights / spread).
function fromSpot(flyer, spot, frame) {
  return Math.hypot((flyer.x - spot.x) * frame.width / frame.height, flyer.y - spot.y) / spot.spread;
}

// A spot in one of the patches. Butterflies are drawn to where others already are, so a
// busy patch pulls in more; one it is already at is passed over, so it travels on.
function gatherStop(flyer, flyers, frame, random) {
  const spots = gatheringSpots(frame.time || 0);
  const weights = spots.map(spot => fromSpot(flyer, spot, frame) < 2 ? 0
    : 1 + flyers.reduce((count, other) => count + (other !== flyer && fromSpot(other, spot, frame) < 1.6 ? 1 : 0), 0));
  let pick = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const index = Math.max(0, weights.findIndex(weight => (pick -= weight) <= 0));
  return { ...aroundSpot(spots[index], frame, random), spot: index };
}

function aroundSpot(spot, frame, random) {
  const aspect = frame.height / frame.width;
  return {
    x: clamp(spot.x + gaussian(random) * spot.spread * .6 * aspect, .08, .92),
    y: clamp(spot.y + gaussian(random) * spot.spread * .6, .1, .9)
  };
}

// Lingering at a patch: a short hop over to its far side.
function hopAcross(flyer, frame, random, index) {
  const spot = gatheringSpots(frame.time || 0)[index];
  const aspect = frame.height / frame.width;
  const away = Math.atan2(spot.y - flyer.y, (spot.x - flyer.x) * frame.width / frame.height) + gaussian(random) * .5;
  const reach = spot.spread * range(random, .6, 1);
  return {
    x: clamp(spot.x + Math.cos(away) * reach * aspect, .08, .92),
    y: clamp(spot.y + Math.sin(away) * reach, .1, .9),
    spot: index
  };
}

// Now and then a journey makes for a patch, to linger there for a few hops.
function gatherRoute(flyer, flyers, frame, random, time) {
  if (!frame.layered || random() >= GATHER_CHANCE) return null;
  const stop = gatherStop(flyer, flyers, frame, random);
  if (blocked(frame, stop.x, stop.y)) return null;
  flyer.hops = GATHER_HOPS[0] + Math.floor(random() * (GATHER_HOPS[1] - GATHER_HOPS[0] + 1));
  return { ...stop, exit: false, start: time };
}

function atGathering(flyer, frame) {
  return gatheringSpots(frame.time || 0).some(spot => fromSpot(flyer, spot, frame) < 1.3);
}

// A stop inside (or right beside) the text being shown would leave the butterfly pressing
// against it, so stops are kept clear of it.
function blocked(frame, x, y) {
  const zone = frame.avoid;
  if (!zone) return false;
  const pad = 90 * (frame.visualScale || 1);
  const px = x * frame.width;
  const py = y * frame.height;
  return px > zone.left - pad && px < zone.right + pad && py > zone.top - pad && py < zone.bottom + pad;
}

// Coming in: a spot well inside, across the middle from where it enters.
function inwardStop(flyer, flyers, frame, random, time) {
  const x = clamp(flyer.x, .1, .9);
  const y = clamp(flyer.y, .1, .9);
  let stop = null;
  const gather = gatherRoute(flyer, flyers, frame, random, time);
  if (gather) return gather;
  for (let tries = 0; tries < 5 && (!stop || blocked(frame, stop.x, stop.y)); tries++) {
    stop = {
      x: clamp(x + (.5 - x) * range(random, .8, 1.6) + range(random, -.2, .2), .12, .88),
      y: clamp(y + (.5 - y) * range(random, .8, 1.6) + range(random, -.2, .2), .12, .88),
      exit: false,
      start: time
    };
  }
  return stop;
}

function planLeg(flyer, flyers, frame, random) {
  const time = frame.time || 0;
  if (flyer.entering) {
    flyer.route = inwardStop(flyer, flyers, frame, random, time);
    return flyer.route;
  }
  // At a patch it lingers a while, hopping about it, before travelling on.
  const last = flyer.route;
  if (last && Number.isInteger(last.spot) && flyer.hops > 0) {
    flyer.hops--;
    const hop = hopAcross(flyer, frame, random, last.spot);
    if (!blocked(frame, hop.x, hop.y)) {
      flyer.route = { ...hop, exit: false, start: time, hop: true };
      return flyer.route;
    }
  }
  if (!Number.isFinite(flyer.stops)) flyer.stops = stopCount(flyer, random);
  let route = null;
  if (flyer.stops > 0) {
    flyer.stops--;
    // Often one of the gathering spots…
    route = gatherRoute(flyer, flyers, frame, random, time);
    // …otherwise a far-off spot on the pond, preferably somewhere ahead, so it travels on
    // rather than doubling back.
    const gathering = Boolean(route);
    let best = -Infinity;
    const diagonal = Math.hypot(frame.width, frame.height);
    for (let tries = 0; tries < 6 && !gathering; tries++) {
      const x = range(random, .1, .9);
      const y = range(random, .12, .88);
      if (blocked(frame, x, y)) continue;
      const dx = (x - flyer.x) * frame.width;
      const dy = (y - flyer.y) * frame.height;
      const score = Math.hypot(dx, dy) / diagonal + Math.cos(angleDelta(flyer.heading || 0, Math.atan2(dy, dx))) * .25;
      if (score > best) {
        best = score;
        route = { x, y, exit: false, start: time };
      }
    }
  }
  if (!route) {
    // Out of the frame, roughly the way it is already going.
    const direction = (flyer.heading || 0) + gaussian(random) * .35;
    const reach = 3 * Math.hypot(frame.width, frame.height);
    route = {
      x: flyer.x + Math.cos(direction) * reach / frame.width,
      y: flyer.y + Math.sin(direction) * reach / frame.height,
      exit: true,
      start: time
    };
  }
  // Often a new height to make for on the way: up towards the viewer or down to the water.
  if (frame.layered && random() < .7) flyer.layerTarget = pickLayer(random);
  flyer.route = route;
  return route;
}

// The stop it is flying towards, moving on to the next once it gets there (or has
// clearly gone past it, or given up on it).
function currentRoute(flyer, flyers, frame, random) {
  const route = flyer.route;
  if (!route) return planLeg(flyer, flyers, frame, random);
  const age = (frame.time || 0) - route.start;
  if (route.exit) return age > 60000 ? planLeg(flyer, flyers, frame, random) : route;
  if (blocked(frame, route.x, route.y)) return planLeg(flyer, flyers, frame, random);
  const dx = (route.x - flyer.x) * frame.width;
  const dy = (route.y - flyer.y) * frame.height;
  const distance = Math.hypot(dx, dy);
  const arrive = ARRIVE * Math.min(frame.width, frame.height);
  // Passing it by (off to the side or behind) counts too: a stop only gives the journey
  // its direction, and aiming for it exactly would set the butterfly circling round it.
  const passing = Math.abs(angleDelta(flyer.heading || 0, Math.atan2(dy, dx))) > 1.15;
  // A hop about a patch is a loop round it, not a line through it: only getting there
  // counts, or a while spent trying.
  if (route.hop) {
    if (distance < arrive || age > HOP_TIME) return planLeg(flyer, flyers, frame, random);
    return route;
  }
  if (distance < arrive || (passing && distance < arrive * 3) || age > 40000) return planLeg(flyer, flyers, frame, random);
  return route;
}

// Out of sight past an edge: bring it round to another edge, at a new height, to fly back
// in after a moment. Nothing of it is on screen at either end, so the move can't be seen.
function reEnter(flyer, flyers, frame, random) {
  const time = frame.time || 0;
  const { width, height } = frame;
  if (flyer.chase) {
    flyer.chase.ended = true;
    flyer.chase = null;
  }
  flyer.pass = null;
  if (frame.layered) {
    flyer.layerOffset = pickLayer(random);
    flyer.layerTarget = flyer.layerOffset;
    flyer.layerVelocity = 0;
    flyer.heightDrift = 0;
    applyLayer(flyer);
  }
  const reach = sightReach(flyer, frame) + 6;
  // Any edge, the longer ones more often.
  const along = range(random, .06, .94);
  let pick = random() * 2 * (width + height);
  if (pick < width) {
    flyer.x = along;
    flyer.y = -reach / height;
  } else if ((pick -= width) < height) {
    flyer.x = 1 + reach / width;
    flyer.y = along;
  } else if ((pick -= height) < width) {
    flyer.x = along;
    flyer.y = 1 + reach / height;
  } else {
    flyer.x = -reach / width;
    flyer.y = along;
  }
  flyer.entering = true;
  flyer.stops = stopCount(flyer, random);
  flyer.route = inwardStop(flyer, flyers, frame, random, time);
  const heading = Math.atan2((flyer.route.y - flyer.y) * height, (flyer.route.x - flyer.x) * width) + range(random, -.2, .2);
  flyer.heading = heading;
  flyer.angle = heading;
  flyer.turnVelocity = 0;
  flyer.turnSignal = 0;
  flyer.wander = 0;
  flyer.bank = 0;
  flyer.ix = 0;
  flyer.iy = 0;
  flyer.windX = 0;
  flyer.windY = 0;
  flyer.windDriftX = 0;
  flyer.windDriftY = 0;
  flyer.pause = 0;
  // It keeps its rhythm of flapping and gliding, and comes in at its flapping speed.
  flyer.airspeed = Math.min(flyer.maxSpeed || Infinity, flyer.cruiseSpeed * (flyer.flapBoost || 1.8));
  flyer.vx = Math.cos(heading) * flyer.airspeed;
  flyer.vy = Math.sin(heading) * flyer.airspeed;
  flyer.depth = Number.isFinite(flyer.cruiseDepth) ? flyer.cruiseDepth : 0;
  flyer.depthVelocity = 0;
  flyer.offstageUntil = time + range(random, 300, 2000);
  flyer.enterBy = flyer.offstageUntil + 15000;
}

// After each step: a butterfly that has flown out of the frame comes back in elsewhere.
// One still coming in is left alone until it is properly in view (or never makes it).
function keepJourney(flyer, flyers, frame, random, chase) {
  if (flyer.x < -.6 || flyer.x > 1.6 || flyer.y < -.6 || flyer.y > 1.6) {
    reEnter(flyer, flyers, frame, random);
    return;
  }
  if (chase || flyer.takeoff) return;
  if (flyer.entering) {
    if (flyer.x > 0 && flyer.x < 1 && flyer.y > 0 && flyer.y < 1) flyer.entering = false;
    // Taking too long about it: try another edge — but only if it can't be seen; if part
    // of it shows, it just carries on as usual and leaves when it leaves.
    else if ((frame.time || 0) > (flyer.enterBy || 0)) {
      if (outOfSight(flyer, frame)) reEnter(flyer, flyers, frame, random);
      else flyer.entering = false;
    }
    return;
  }
  if (outOfSight(flyer, frame)) reEnter(flyer, flyers, frame, random);
}

// ---------------------------------------------------------------------------------------
// Scatter from the gallery

export function scatterFlyers(flyers, origins, time, reducedMotion = false, swipe = null) {
  const swipeX = swipe ? (swipe.x1 - swipe.x0) * (swipe.width || 1) : 0;
  const swipeY = swipe ? (swipe.y1 - swipe.y0) * (swipe.height || 1) : 0;
  const directional = !reducedMotion && Math.hypot(swipeX, swipeY) > .001;
  const horizontal = Math.abs(swipeX) >= Math.abs(swipeY);
  const forward = (horizontal ? swipeX : swipeY) > 0;
  const swipeAngle = horizontal ? (forward ? 0 : Math.PI) : (forward ? Math.PI / 2 : -Math.PI / 2);
  flyers.forEach((flyer, index) => {
    const origin = origins[flyer.id];
    const hasVisibleOrigin = !reducedMotion && origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)
      && origin.x >= 0 && origin.x <= 1 && origin.y >= 0 && origin.y <= 1;
    const seed = hashId(flyer.id);
    // Tiles scrolled off the side of the gallery: those butterflies fly in from just past
    // that edge of the screen rather than appearing out of nowhere.
    const offSide = !reducedMotion && !hasVisibleOrigin && origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)
      ? (origin.x > 1 ? 1 : origin.x < 0 ? -1 : 0) : 0;
    const reactsToSwipe = directional && !offSide;
    if (hasVisibleOrigin) {
      flyer.x = origin.x;
      flyer.y = origin.y;
    } else if (offSide) {
      const margin = directional ? .09 : .04;
      flyer.x = offSide > 0 ? 1 + margin : -margin;
      flyer.y = .08 + ((seed % 1013) / 1013 + index * .41421356237) % 1 * .84;
    } else {
      flyer.x = .08 + ((seed % 1009) / 1009 + index * .61803398875) % 1 * .84;
      flyer.y = .08 + ((Math.floor(seed / 1009) % 1013) / 1013 + index * .41421356237) % 1 * .84;
    }
    if (origin && Number.isFinite(origin.size) && origin.size > 0) flyer.size = origin.size;

    const spread = reactsToSwipe
      ? (Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0) % 997 / 997
      : ((seed >>> 7) % 997) / 997;
    const angle = offSide ? (offSide > 0 ? Math.PI : 0) + (spread - .5) * 1.1
      : reactsToSwipe ? swipeAngle + (spread - .5) * .9
      : (seed + index * 977) * 2.399963229728653;
    const speed = Math.min(flyer.maxSpeed * (reactsToSwipe ? 1.4 : 1),
      Math.max(1, flyer.cruiseSpeed * (offSide ? .8 + spread * .9 : reactsToSwipe ? .65 + spread * 4 : 1.45)));
    flyer.angle = angle;
    flyer.heading = angle;
    flyer.vx = Math.cos(angle) * speed;
    flyer.vy = Math.sin(angle) * speed;
    flyer.ix = 0;
    flyer.iy = 0;
    flyer.windX = 0;
    flyer.windY = 0;
    flyer.windDriftX = 0;
    flyer.windDriftY = 0;
    flyer.turnVelocity = 0;
    flyer.wander = 0;
    flyer.airspeed = speed;
    flyer.chase = null;
    flyer.dragging = false;
    flyer.exciteUntil = time + 1200;
    // Start each column (or row) in order, with a small variation within the group.
    const position = horizontal ? flyer.x : flyer.y;
    const progress = clamp(forward ? position : 1 - position, 0, 1);
    const across = reactsToSwipe ? Math.abs(horizontal ? flyer.y - swipe.y1 : flyer.x - swipe.x1) : 0;
    flyer.swipeAt = reactsToSwipe ? time + progress * 590 + Math.min(350, across * 650) + spread * 20 : 0;
    flyer.swipeKick = reactsToSwipe ? 9 + spread * spread * 30 : 0;
    flyer.swipeSpeed = (590 + spread * 570) * (1.12 - progress * .32);
    flyer.swipeDuration = 350 + spread * 285;
    flyer.swipeHeading = swipeAngle;
    flyer.swipeFan = (spread - .5) * .9;
    flyer.swipeBend = Math.sin(seed) * .47;
    // A fresh journey; those coming in from past an edge first fly well into view.
    flyer.route = null;
    flyer.stops = null;
    flyer.entering = Boolean(offSide);
    flyer.offstageUntil = directional && offSide ? time + 850 : 0;
    flyer.enterBy = time + 15000;
    // Everyone is in the air after a wave; some settle again before long.
    flyer.perch = null;
    flyer.unperch = null;
    flyer.restIn = 6 + (seed >>> 3) % 31;
    flyer.pass = null;
    flyer.passedBy = null;
  });
}

export function reactToSwipe(flyer, dx, dy, time, strength = .8) {
  const direction = Math.atan2(Math.abs(dx) >= Math.abs(dy) * 2 ? dy * .22 : dy, dx);
  const pending = time < flyer.swipeAt;
  const flying = flyer.swipeAt > 0 && !pending && time - flyer.swipeAt < flyer.swipeDuration;
  const turn = Math.abs(angleDelta(flyer.swipeHeading || 0, direction));
  if (flying && turn < .24) return;

  flyer.swipeHeading = direction;
  flyer.swipeFan ??= Math.sin(flyer.phase || 0) * .32;
  flyer.swipeBend ??= Math.cos(flyer.phase || 0) * .38;
  if (flying && turn < 1.15) return;
  if (!pending) {
    flyer.swipeDuration = 260 + 170 * strength;
    flyer.swipeSpeed = 310 + 650 * strength;
    flyer.swipeKick = 5 + 14 * strength;
  }
  flyer.heading = direction + flyer.swipeFan;
  flyer.airspeed = Math.max(flyer.airspeed || 0, flyer.cruiseSpeed);
  flyer.chase = null;
  flyer.swipeAt = time;
  if (flyer.takeoff) {
    flyer.takeoff.angle = flyer.heading;
    if (pending) flyer.takeoff.start = time;
  }
}

// Use the full pointer segment. A slow cursor can hold the group ahead briefly;
// a fast cursor can wake a butterfly even if the events skip over its position.
export function sweepFlyers(flyers, from, to, frame) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < .5) return;
  const ux = dx / length;
  const uy = dy / length;
  const reach = clamp(142 * frame.visualScale, 56, 150);
  for (const flyer of flyers) {
    if (flyer.hidden || flyer.dragging || flyer.landing || flyer.offstageUntil > frame.time) continue;
    if (flyer.x < 0 || flyer.x > 1 || flyer.y < 0 || flyer.y > 1) continue;
    const x = flyer.x * frame.width - to.x;
    const y = flyer.y * frame.height - to.y;
    const ahead = x * ux + y * uy;
    const along = clamp(ahead, -length, 0);
    const distance = Math.hypot(x - along * ux, y - along * uy);
    if (distance < reach) {
      reactToSwipe(flyer, dx, dy, frame.time, 1 - distance / reach);
    } else if (flyer.swipeAt > frame.time && ahead > 0 && Math.abs(y * ux - x * uy) < reach
      && ux * Math.cos(flyer.swipeHeading) + uy * Math.sin(flyer.swipeHeading) > .7) {
      flyer.swipeAt = Math.max(flyer.swipeAt, frame.time + 65 + ahead * .62);
      if (flyer.takeoff) flyer.takeoff.start = flyer.swipeAt;
    }
  }
}

// The original hand response: nearby butterflies move radially away from the pointer.
export function repelFromPointer(flyers, point, frame, force = 120) {
  const radius = Math.max(120, 280 * frame.visualScale);
  for (const flyer of flyers) {
    if (flyer.hidden || flyer.dragging || flyer.landing || flyer.offstageUntil > frame.time) continue;
    const dx = flyer.x * frame.width - point.x;
    const dy = flyer.y * frame.height - point.y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius) continue;
    const impulse = force * frame.visualScale * (1 - distance / radius) * (frame.handStrength ?? 1);
    const safeDistance = Math.max(distance, 1);
    flyer.ix = clamp((flyer.ix || 0) + dx / safeDistance * impulse / frame.width, -.15, .15);
    flyer.iy = clamp((flyer.iy || 0) + dy / safeDistance * impulse / frame.height, -.15, .15);
    flyer.exciteUntil = Math.max(flyer.exciteUntil || 0, frame.time + 1000);
  }
}

export function applyWind(flyers, from, to, frame, { wave = false } = {}) {
  const duration = to.time - from.time;
  if (duration <= 0 || duration > (wave ? WAVE_WINDOW_MS : 300)) return;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 2) return;
  const speed = length * 1000 / duration;
  const shortSide = Math.min(frame.width, frame.height);
  const force = (wave ? clamp(speed * .9, shortSide * 1.8, shortSide * 3)
    : clamp((speed - 80) * .4, 0, 1500)) * (frame.gustStrength ?? 1);
  if (!force) return;
  const ux = dx / length;
  const uy = dy / length;
  const radius = wave ? shortSide * .9 : clamp((140 + speed * .03) * frame.visualScale, 110, 330);
  for (const flyer of flyers) {
    if (flyer.hidden || flyer.dragging || flyer.landing || flyer.swipeAt || flyer.offstageUntil > frame.time) continue;
    if (flyer.x < 0 || flyer.x > 1 || flyer.y < 0 || flyer.y > 1) continue;
    const px = flyer.x * frame.width - from.x;
    const py = flyer.y * frame.height - from.y;
    const along = clamp((px * dx + py * dy) / (length * length), 0, 1);
    const distance = Math.hypot(px - along * dx, py - along * dy);
    if (distance >= radius) continue;
    const strength = force * Math.pow(1 - distance / radius, 1.5);
    const previousX = flyer.windX || 0;
    const previousY = flyer.windY || 0;
    const previousSpeed = Math.hypot(previousX, previousY);
    if (previousSpeed <= strength || previousX * ux + previousY * uy < previousSpeed * .75) {
      flyer.windX = ux * strength;
      flyer.windY = uy * strength;
    }
    flyer.exciteUntil = Math.max(flyer.exciteUntil || 0, frame.time + 650);
  }
}

export function startleAt(flyers, point, frame) {
  let chosen = null;
  let nearest = Infinity;
  for (const flyer of flyers) {
    if (flyer.perch?.phase !== 'rest' || flyer.hidden || flyer.dragging || flyer.landing) continue;
    const dx = flyer.x * frame.width - point.x;
    const dy = flyer.y * frame.height - point.y;
    const distance = Math.hypot(dx, dy);
    const radius = Math.max(28, flyer.size * (flyer.layerScale || 1) * frame.visualScale * .55);
    if (distance > radius || distance >= nearest) continue;
    chosen = flyer;
    nearest = distance;
  }
  if (!chosen) return null;
  const dx = chosen.x * frame.width - point.x;
  const dy = chosen.y * frame.height - point.y;
  const away = nearest > 1 ? Math.atan2(dy, dx) : chosen.angle || 0;
  chosen.ix = Math.cos(away) * .04;
  chosen.iy = Math.sin(away) * .04;
  chosen.exciteUntil = Math.max(chosen.exciteUntil || 0, frame.time + 1200);
  const roost = chosen.perch.roost;
  if (roost) roost.group.cueAt = Math.min(roost.group.cueAt, frame.time);
  return chosen;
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
    const direction = frame.swipeDirection;
    const exit = direction && Math.hypot(direction.x, direction.y) > .001
      ? (Math.abs(direction.x) >= Math.abs(direction.y)
        ? exits[direction.x > 0 ? 1 : 0]
        : exits[direction.y > 0 ? 3 : 2])
      : exits.reduce((best, candidate) => {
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
  return !flyer.hidden && !flyer.dragging && !flyer.landing && !flyer.takeoff && !flyer.swipeAt && !flyer.entering && !flyer.perch;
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
  // The pair circles at one height, between their two.
  const height = ((first.layerOffset || 0) + (second.layerOffset || 0)) / 2;
  for (const member of chase.members) {
    member.chase = chase;
    member.glideQueued = false;
    member.layerTarget = height;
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
    member.airspeed = speed;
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
  const reach = first.size * 4 * frame.visualScale * (first.layerScale || 1);
  let partner = null;
  let best = reach;
  for (const other of free) {
    if (other === first || !sameDepth(first, other)) continue;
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
// Resting: settle on the spot, breathe the wings slowly, then fly on (or startle away).

const SETTLE = .7; // s: the wings coming down from the last beat onto the resting pose
const REST_PITCH = 3; // degrees: the body lies almost flat on its perch…
const GALLERY_REST_PITCH = 14; // degrees once settled, so the wings lift toward the viewer
const REST_ABDOMEN = 12 * DEG; // …with the abdomen nearly in line with it
const REST_SWEEP = -.06; // forewings drawn back at rest, more so when the wings open
const STARTLE_SHARE = .2; // rests that end in a startle rather than a calm take-off
// At rest the wings never stop: one slow open-and-close after another, from the raised
// resting pose and back. Most are shallow (part-way open, ~1.4–2 s each); now and then a
// deep, slower one opens them right out to the basking pose (~2.6–3.4 s). Baskers breathe
// deep more often.
const SHALLOW_BREATH = [.2, .35]; // rad
const SHALLOW_TIME = [1.4, 2]; // s
const DEEP_TIME = [2.6, 3.4]; // s
const DEEP_CHANCE = { basker: .55, closer: .25 };
const REST_LAG = 100; // ms (50–150): the right wing trails the left a little
const ROOST_SITES = [{ x: .27, y: .37 }, { x: .72, y: .52 }, { x: .47, y: .70 }];
const ROOST_FLASH = 320; // ms from the start of a wing flash to lift-off

const smoothstep = (start, end, value) => {
  const t = clamp((value - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
};

// Position and velocity continuous with the flight at the start, coming to rest at the end.
function hermite(p0, v0, p1, u, span) {
  const u2 = u * u;
  const u3 = u2 * u;
  return p0 * (2 * u3 - 3 * u2 + 1) + v0 * span * (u3 - 2 * u2 + u) + p1 * (-2 * u3 + 3 * u2);
}

const restTraits = flyer => STYLE_TRAITS[flyer.style] || STYLE_TRAITS.wanderer;
const resting = flyer => flyer.perch?.phase === 'rest';

// Where in the downstroke the wings pass a given fold, to start beating from a resting pose.
function downstrokeCycleAt(fold) {
  const share = clamp((FOLD_TOP - fold) / (FOLD_TOP - FOLD_BOTTOM), 0, 1);
  return DOWNSTROKE * Math.acos(1 - 2 * share) / Math.PI;
}

function onPerchSpot(flyer, flyers, frame, x, y) {
  if (x < .06 || x > .94 || y < .08 || y > .92 || blocked(frame, x, y)) return false;
  for (const other of flyers) {
    if (other === flyer || !other.perch || !sameDepth(flyer, other)) continue;
    const spot = other.perch.phase === 'rest' ? other : other.perch.to;
    // Room enough that the two don't sit on top of each other; wingtips may overlap.
    const room = (flyer.size * (flyer.layerScale || 1) + other.size * (other.layerScale || 1)) * frame.visualScale * .38;
    if (Math.hypot((spot.x - x) * frame.width, (spot.y - y) * frame.height) < room) return false;
  }
  return true;
}

export function advanceRoosts(flyers, frame, state) {
  if (!frame.roosting || frame.reducedMotion) {
    state.nextAt = 0;
    state.site = 0;
    return;
  }
  if (frame.time < state.nextAt) return;
  const random = frame.random || Math.random;
  const { width, height, visualScale } = frame;
  const site = ROOST_SITES[state.site];
  const nearby = flyers.filter(flyer => !flyer.hidden && !flyer.perch && !flyer.unperch && !flyer.chase
    && !flyer.landing && !flyer.takeoff && !flyer.swipeAt && !flyer.dragging && !flyer.entering
    && frame.time >= (flyer.offstageUntil || 0) && frame.time >= (flyer.exciteUntil || 0)
    && flyer.x > .03 && flyer.x < .97 && flyer.y > .05 && flyer.y < .95);
  const distance = ({ x, y }) => Math.hypot((x - site.x) * width, (y - site.y) * height);
  nearby.sort((a, b) => distance(a) - distance(b));
  const count = Math.min(22, Math.max(6, Math.round(flyers.length * .18)), nearby.length);
  if (count < 3) {
    state.nextAt = frame.time + 500;
    return;
  }

  const group = { cueAt: frame.time + range(random, 6200, 7500) };
  const spread = Math.min(width, height) * (.055 + Math.sqrt(count) * .014);
  // Space the overlapping perches across a loose oval, with a small variation in each position.
  const slots = Array.from({ length: count }, (_, index) => {
    const angle = index * Math.PI * (3 - Math.sqrt(5)) + range(random, -.2, .2);
    const radius = Math.sqrt((index + .5) / count) * spread;
    return { dx: Math.cos(angle) * radius, dy: Math.sin(angle) * radius };
  });
  // Match left to right so approaches cross less and the takeoff ripples across the roost.
  slots.sort((a, b) => a.dx - b.dx);
  nearby.slice(0, count).sort((a, b) => a.x - b.x).forEach((flyer, index) => {
    const { dx, dy } = slots[index];
    const to = { x: site.x + (dx + dy * .22) / width, y: site.y + dy * .77 / height };
    const from = perchApproach(flyer, frame);
    const travel = Math.hypot((to.x - from.x) * width, (to.y - from.y) * height);
    const duration = clamp(travel / (visualScale * flyer.cruiseSpeed * 1.7), 1.5, 3.1) + range(random, 0, .45);
    beginPerch(flyer, frame, random, duration, from, to);
    flyer.perch.roost = {
      group,
      delay: index / (count - 1) * 640,
      pose: -Math.PI / 2 + range(random, -.55, .55),
      way: Math.atan2(-spread * .55, dx) + range(random, -.36, .36)
    };
  });
  state.nextAt = frame.time + range(random, 4500, 5700);
  state.site = (state.site + 1) % ROOST_SITES.length;
}

// Flying calmly in the pond, now and then it comes down to rest a little way ahead:
// slowing, the beat easing, braking with a last few flaps, then settling.
function seekPerch(flyer, flyers, frame, elapsed, random, excited, chase) {
  if (!Number.isFinite(flyer.restIn)) flyer.restIn = range(random, ...restTraits(flyer).fly);
  // Over a gathering spot it is readier to come down, so those spots fill up.
  flyer.restIn -= elapsed * (atGathering(flyer, frame) ? GATHER_REST : 1);
  if (flyer.restIn > 0 || excited || chase || flyer.takeoff || flyer.entering || flyer.burst || flyer.brushing > .2
    || !inPond(flyer) || (flyer.offstageUntil || 0) > frame.time) return;
  const duration = range(random, 1.6, 2.6);
  const from = perchApproach(flyer, frame);
  const { vx, vy } = from;
  // A little short of where it would coast to, a touch to one side: it comes to a stop
  // without doubling back.
  const side = gaussian(random) * .12;
  const x = flyer.x + (vx - vy * side * frame.height / frame.width) * duration * .45;
  const y = flyer.y + (vy + vx * side * frame.width / frame.height) * duration * .45;
  if (!onPerchSpot(flyer, flyers, frame, x, y)) {
    flyer.restIn = range(random, 1, 3);
    return;
  }
  beginPerch(flyer, frame, random, duration, from, { x, y });
}

function perchApproach(flyer, frame) {
  const scale = frame.visualScale * (flyer.layerScale || 1);
  return {
    x: flyer.x,
    y: flyer.y,
    vx: (flyer.vx || 0) * scale / frame.width + (flyer.ix || 0),
    vy: (flyer.vy || 0) * scale / frame.height + (flyer.iy || 0)
  };
}

function beginPerch(flyer, frame, random, duration, from, to) {
  endPass(flyer, random, frame.time || 0);
  if (flyer.passedBy?.pass?.other === flyer) endPass(flyer.passedBy, random, frame.time || 0);
  flyer.passedBy = null;
  flyer.perch = {
    phase: 'settling',
    start: frame.time,
    duration,
    from,
    to,
    layer: flyer.layerOffset || 0,
    layerVelocity: flyer.layerVelocity || 0,
    drop: range(random, .03, .08),
    beat: 1
  };
  flyer.glideQueued = false;
  flyer.ix = 0;
  flyer.iy = 0;
}

// What would make a resting (or settling) butterfly start up: a touch or a hand passing,
// a neighbour brushing past at its height, or the text of a fact appearing over it.
// Returns the way to flee (radians), NaN for no particular way, or null if undisturbed.
function disturbance(flyer, flyers, frame, elapsed, random) {
  if (flyer.dragging) return NaN;
  if (frame.time < (flyer.exciteUntil || 0)) {
    const push = Math.hypot(flyer.ix || 0, flyer.iy || 0);
    if (push > 1e-4) return Math.atan2(flyer.iy * frame.height, flyer.ix * frame.width);
  }
  const x = flyer.x * frame.width;
  const y = flyer.y * frame.height;
  const zone = frame.avoid;
  if (zone) {
    const half = Math.max(flyer.renderedWidth || 0, flyer.renderedHeight || 0, flyer.size * frame.visualScale) / 2;
    if (x > zone.left - half && x < zone.right + half && y > zone.top - half && y < zone.bottom + half) {
      if (frame.swipeDirection) return Math.atan2(frame.swipeDirection.y, frame.swipeDirection.x);
      return Math.atan2(y - (zone.top + zone.bottom) / 2, x - (zone.left + zone.right) / 2);
    }
  }
  // Passing butterflies can startle an individual perch once it has settled.
  if (!resting(flyer) || flyer.perch.roost || frame.time - flyer.perch.restStart < 1500) return null;
  for (const other of flyers) {
    if (other === flyer || other.perch || other.hidden || (other.offstageUntil || 0) > frame.time || !sameDepth(flyer, other)) continue;
    const dx = x - other.x * frame.width;
    const dy = y - other.y * frame.height;
    const reach = (flyer.size * (flyer.layerScale || 1) + other.size * (other.layerScale || 1)) * frame.visualScale * .45;
    if (dx * dx + dy * dy < reach * reach && random() < 3 * elapsed) return Math.atan2(dy, dx);
  }
  return null;
}

// Coming in to settle: a smooth curve to the spot, slowing to a stop, a little lower.
function settle(flyer, frame, elapsed, random) {
  const perch = flyer.perch;
  const age = Math.max(0, (frame.time - perch.start) / 1000);
  const u = clamp(age / perch.duration, 0, 1);
  // Gliding in, it brakes with a few last flaps; the beat slows as it comes in.
  if (flyer.mode === 'glide' && u > .55) leaveGlide(flyer, 'powered', random);
  perch.beat = 1 - .3 * u;
  const wings = advanceWings(flyer, frame, false, elapsed, random);
  const previousX = flyer.x;
  const previousY = flyer.y;
  const previousAngle = flyer.angle;
  flyer.x = hermite(perch.from.x, perch.from.vx, perch.to.x, u, perch.duration);
  flyer.y = hermite(perch.from.y, perch.from.vy, perch.to.y, u, perch.duration);
  const layer = flyer.layerOffset;
  flyer.layerOffset = hermite(perch.layer, perch.layerVelocity, perch.layer - perch.drop, u, perch.duration);
  flyer.layerVelocity = elapsed > 0 ? (flyer.layerOffset - layer) / elapsed : 0;
  applyLayer(flyer);
  const dx = (flyer.x - previousX) * frame.width;
  const dy = (flyer.y - previousY) * frame.height;
  const moved = Math.hypot(dx, dy);
  const scale = frame.visualScale * (flyer.layerScale || 1);
  flyer.vx = elapsed > 0 ? dx / elapsed / scale : 0;
  flyer.vy = elapsed > 0 ? dy / elapsed / scale : 0;
  flyer.airspeed = Math.hypot(flyer.vx, flyer.vy);
  if (moved > 1e-3) {
    const bodyTurn = angleDelta(flyer.angle, Math.atan2(dy, dx)) * (1 - Math.exp(-4 * elapsed));
    flyer.angle += clamp(bodyTurn, -elapsed, elapsed);
  }
  if (perch.roost) {
    flyer.angle += angleDelta(flyer.angle, perch.roost.pose) * smoothstep(.45, 1, u) * (1 - Math.exp(-5 * elapsed));
  }
  flyer.heading = flyer.angle;
  flyer.turnVelocity = 0;
  const turnVelocity = angleDelta(previousAngle, flyer.angle) / Math.max(elapsed, .001);
  flyer.turnSignal = clamp(turnVelocity, -1, 1);
  flyer.bank += (clamp(-turnVelocity * .3, -.3, .3) - flyer.bank) * (1 - Math.exp(-2 * elapsed));
  flyer.renderedSpeed = elapsed > 0 ? moved / elapsed : 0;
  flyer.depthVelocity = (flyer.depthVelocity || 0) * Math.exp(-2 * elapsed);
  flyer.depth += flyer.depthVelocity * elapsed;
  flightPose(flyer, frame, wings);
  // Down, with the wings up at the top of a beat (where they are still for a moment).
  if ((u >= 1 && wings.newBeat) || age > perch.duration + 1.2) touchDown(flyer, frame, random);
}

function touchDown(flyer, frame, random) {
  const perch = flyer.perch;
  perch.phase = 'rest';
  perch.restStart = frame.time;
  if (perch.roost) {
    perch.closed = range(random, 1.25, 1.36);
  } else {
    perch.startle = random() < STARTLE_SHARE;
    const rest = range(random, ...restTraits(flyer).rest) * (perch.startle ? range(random, .35, 1) : 1);
    perch.until = frame.time + rest * 1000;
    perch.closed = (flyer.restClosed ?? 1.15) * range(random, .96, 1.04);
  }
  perch.breath = nextBreath(flyer, perch, frame.time, random);
  perch.touch = {
    left: flyer.leftFold,
    right: flyer.rightFold,
    sweep: flyer.sweep || 0,
    abdomen: flyer.abdomenBend ?? ABDOMEN_BEND,
    pitch: flyer.renderedPitch || 0,
    bank: (flyer.renderedBank || 0) - (flyer.viewAngle || 0),
    depth: flyer.renderedDepth ?? flyer.depth ?? 0
  };
  flyer.vx = 0;
  flyer.vy = 0;
  flyer.airspeed = 0;
  flyer.layerVelocity = 0;
  flyer.depthVelocity = 0;
  flyer.turnSignal = 0;
  flyer.renderedSpeed = 0;
}

// The next breath: shallow or deep, never quite the same as the last.
function nextBreath(flyer, perch, start, random) {
  if (perch.gallery) {
    const quick = random() < .35;
    const depth = random() < .6 ? perch.closed - range(random, .02, .2) : range(random, .04, .18);
    const wait = quick ? range(random, 0, 180) : range(random, 0, 1800);
    const opening = quick ? range(random, 450, 850) : range(random, 900, 2000);
    const hold = quick ? range(random, 40, 160) : range(random, 100, 1500);
    const closing = quick ? range(random, 500, 950) : range(random, 800, 2300);
    const pause = quick ? range(random, 260, 500) : range(random, 400, 1800);
    const length = wait + opening + hold + closing + pause;
    // Sample a fresh tempo for every breath, from lingering openings to quick flutters.
    const tempo = .2 * 16 ** random();
    return {
      start, length: length / tempo, depth, lag: range(random, 45, 240) / tempo,
      beginAt: wait / length, openAt: (wait + opening) / length,
      closeAt: (wait + opening + hold) / length, closedAt: (length - pause) / length
    };
  }
  if (perch.roost) return { start, length: range(random, 1750, 2600), depth: range(random, .24, .4) };
  const deep = random() < DEEP_CHANCE[flyer.bask ? 'basker' : 'closer'];
  const depth = deep ? Math.max(.4, perch.closed - (flyer.restOpen ?? .55) * range(random, .9, 1.1)) : range(random, ...SHALLOW_BREATH);
  return { start, length: range(random, ...(deep ? DEEP_TIME : SHALLOW_TIME)) * 1000, depth };
}

// The resting wings: open part-way (or right out) and close again, one breath straight
// after another, so they are always moving.
function breathe(flyer, perch, time, random) {
  let breath = perch.breath;
  while (time >= breath.start + breath.length) {
    breath = nextBreath(flyer, perch, breath.start + breath.length, random);
    perch.breath = breath;
  }
  return breathAt(perch, time);
}

// Where the current breath has the wings at `time` (held closed before it began).
function breathAt(perch, time) {
  const breath = perch.breath;
  const t = clamp((time - breath.start) / breath.length, 0, 1);
  if (perch.gallery) {
    const open = smoothstep(breath.beginAt, breath.openAt, t) * (1 - smoothstep(breath.closeAt, breath.closedAt, t));
    return perch.closed - breath.depth * open;
  }
  return perch.closed - breath.depth * (.5 - .5 * Math.cos(TAU * t));
}

function flashFold(perch, time, fold) {
  const { group, delay } = perch.roost;
  const age = time - group.cueAt - delay;
  const flash = smoothstep(0, 130, age) * (1 - smoothstep(175, ROOST_FLASH, age));
  return fold + (.27 - fold) * flash;
}

function rest(flyer, frame, elapsed, random, perch = flyer.perch) {
  const { touch } = perch;
  const settled = smoothstep(0, SETTLE, (frame.time - perch.restStart) / 1000);
  const mix = (from, to) => from + (to - from) * settled;
  const seconds = frame.seconds || frame.time / 1000;
  let fold = breathe(flyer, perch, frame.time, random);
  // The right wing follows slightly behind the left.
  const lag = perch.gallery ? perch.breath.lag : REST_LAG * (1 + .5 * Math.sin((flyer.phase || 0) * 3));
  let rightFold = breathAt(perch, frame.time - lag);
  if (perch.roost) {
    fold = flashFold(perch, frame.time, fold);
    rightFold = flashFold(perch, frame.time - 26, rightFold);
  }
  const open = clamp(((flyer.restClosed ?? 1.15) - fold) / Math.max(.1, (flyer.restClosed ?? 1.15) - (flyer.restOpen ?? .55)), 0, 1);
  const left = mix(touch.left, fold);
  const right = mix(touch.right, rightFold + Math.sin(seconds * .7 + (flyer.phase || 0) * 2) * .012);
  flyer.restShape = settled;
  flyer.foldVelocity = elapsed > 0 && Number.isFinite(flyer.leftFold) ? (left - flyer.leftFold) / elapsed : 0;
  flyer.leftFold = left;
  flyer.rightFold = right;
  flyer.trailLeft = left - flyer.foldVelocity * SHUTTER;
  flyer.trailRight = right - flyer.foldVelocity * SHUTTER;
  flyer.sweep = mix(touch.sweep, REST_SWEEP * (1 + open));
  flyer.abdomenBend = mix(touch.abdomen, REST_ABDOMEN);
  flyer.renderedPitch = mix(touch.pitch, REST_PITCH);
  flyer.bank = mix(touch.bank, 0);
  flyer.renderedBank = flyer.bank + (flyer.viewAngle || 0);
  flyer.renderedDepth = mix(touch.depth, flyer.depth || 0);
  flyer.renderedBob = 0;
  flyer.renderedSpeed = 0;
  flyer.vx = 0;
  flyer.vy = 0;
  flyer.ix = 0;
  flyer.iy = 0;
}

// Explore uses a relaxed V, with independent tempos and irregular pauses between breaths.
export function advanceGalleryRest(flyer, frame, perch) {
  const random = frame.random || Math.random;
  if (!perch) {
    perch = {
      restStart: frame.time,
      motionAge: 0,
      pace: range(random, .36, .66),
      gallery: true,
      closed: clamp((flyer.restClosed ?? 1.15) * .64, .60, .76) * range(random, .95, 1.05),
      touch: { left: 0, right: 0, sweep: 0, abdomen: ABDOMEN_BEND, pitch: 0, bank: 0, depth: 0 }
    };
    perch.breath = nextBreath(flyer, perch, frame.time, random);
    perch.breath.start -= perch.breath.length * random();
  } else {
    perch.motionAge += frame.elapsed * 1000 * perch.pace * (frame.breathingSpeed ?? 1);
  }
  // Use the same breath shape at a slower tempo, including the initial fold.
  const time = perch.restStart + perch.motionAge;
  const slowFrame = { ...frame, time, seconds: time / 1000 };
  rest(flyer, slowFrame, frame.elapsed, random, perch);
  // Ease from the flat tile into a fixed viewing angle. Only the wings breathe.
  flyer.sweep = 0;
  flyer.renderedBank = 0;
  flyer.renderedPitch = GALLERY_REST_PITCH * flyer.restShape;
  flyer.flatShade = 1 - flyer.restShape;
  flyer.bodyScale = flyer.restShape;
  return perch;
}

// Off again: calmly, easing into its flight, or startled, bursting away with quick beats
// and climbing (way: the direction to flee in, NaN for none in particular).
function takeOff(flyer, frame, random, startle, way = NaN) {
  const time = frame.time;
  flyer.perch = null;
  // Lingering at a patch it flower-hops: a short flight and down again close by.
  const hopping = !startle && frame.layered && Number.isInteger(flyer.route?.spot) && flyer.hops > 0 && atGathering(flyer, frame);
  flyer.restIn = hopping ? range(random, ...FLOWER_HOP) : range(random, ...restTraits(flyer).fly);
  if (hopping) flyer.hops--;
  flyer.unperch = {
    start: time,
    length: startle ? .12 : .35,
    left: flyer.leftFold,
    right: flyer.rightFold,
    trailLeft: flyer.trailLeft,
    trailRight: flyer.trailRight,
    sweep: flyer.sweep || 0,
    abdomen: flyer.abdomenBend ?? ABDOMEN_BEND,
    pitch: flyer.renderedPitch || 0,
    bank: flyer.renderedBank || 0,
    depth: flyer.renderedDepth ?? flyer.depth ?? 0,
    restShape: flyer.restShape || 0
  };
  // The first downstroke starts from the raised wings.
  const scale = flyer.strokeScale || 1;
  const stroke = FOLD_MID + ((flyer.leftFold ?? FOLD_TOP) - FOLD_MID) / scale;
  flyer.wingPhase = (Math.floor((flyer.wingPhase || 0) / TAU) + 1 + downstrokeCycleAt(stroke)) * TAU;
  flyer.mode = 'powered';
  flyer.glideQueued = false;
  flyer.glideBlend = 0;
  flyer.beatRate = startle ? 1 : .35;
  flyer.pause = 0;
  flyer.burst = startle;
  flyer.modeTime = (flyer.poweredDuration || 1) * (startle ? range(random, 2, 3) : range(random, 1.3, 2));
  const heading = startle && Number.isFinite(way) ? way + gaussian(random) * .3 : (flyer.angle || 0) + gaussian(random) * (startle ? .6 : .3);
  const speed = startle ? flyer.cruiseSpeed * (flyer.flapBoost || 1.8) : flyer.cruiseSpeed * .25;
  flyer.heading = heading;
  flyer.vx = Math.cos(heading) * speed;
  flyer.vy = Math.sin(heading) * speed;
  flyer.airspeed = speed;
  flyer.turnVelocity = 0;
  flyer.wander = 0;
  if (startle) flyer.exciteUntil = Math.max(flyer.exciteUntil || 0, time + range(random, 1200, 1900));
  // Up and away, a startled one steeply, towards the viewer.
  const layer = flyer.layerOffset || 0;
  flyer.layerTarget = Math.min(LAYER_MAX, layer + (startle ? range(random, .3, .55) : range(random, .08, .25)));
  flyer.layerVelocity = startle ? .05 : .01;
  flyer.heightDrift = 0;
  if (flyer.route) flyer.route.start = time;
}

// Settling or resting this frame (true), or flying (false: taken off, or startled out of
// coming in to settle).
function perchStep(flyer, flyers, frame, elapsed, random) {
  const perch = flyer.perch;
  const roost = perch.roost;
  if (!frame.resting || !frame.layered || (roost && !frame.roosting)) {
    if (perch.phase === 'rest') takeOff(flyer, frame, random, false);
    else flyer.perch = null;
    return false;
  }
  const way = disturbance(flyer, flyers, frame, elapsed, random);
  if (way !== null) {
    if (perch.phase === 'rest') takeOff(flyer, frame, random, true, way);
    else {
      flyer.perch = null;
      flyer.restIn = range(random, 4, 10);
    }
    return false;
  }
  if (roost && frame.time >= roost.group.cueAt + roost.delay + ROOST_FLASH) {
    takeOff(flyer, frame, random, true, roost.way);
    return false;
  }
  if (perch.phase === 'settling') {
    settle(flyer, frame, elapsed, random);
    return true;
  }
  if (!roost && frame.time >= perch.until) {
    takeOff(flyer, frame, random, perch.startle, perch.startle ? (flyer.angle || 0) + range(random, -1.2, 1.2) : NaN);
    return false;
  }
  rest(flyer, frame, elapsed, random);
  return true;
}

// Just off its perch: the pose blends from how it sat into its flight.
function blendUnperch(flyer, frame, elapsed, lastLeft) {
  const lift = flyer.unperch;
  const blend = smoothstep(0, lift.length, (frame.time - lift.start) / 1000);
  if (blend >= 1) {
    flyer.unperch = null;
    flyer.restShape = 0;
    return;
  }
  const mix = (from, to) => from + (to - from) * blend;
  flyer.restShape = mix(lift.restShape || 0, 0);
  flyer.leftFold = mix(lift.left, flyer.leftFold);
  flyer.rightFold = mix(lift.right, flyer.rightFold);
  flyer.trailLeft = mix(lift.trailLeft ?? lift.left, flyer.trailLeft);
  flyer.trailRight = mix(lift.trailRight ?? lift.right, flyer.trailRight);
  flyer.sweep = mix(lift.sweep, flyer.sweep);
  flyer.abdomenBend = mix(lift.abdomen, flyer.abdomenBend);
  flyer.renderedPitch = mix(lift.pitch, flyer.renderedPitch);
  flyer.renderedBank = mix(lift.bank, flyer.renderedBank);
  flyer.renderedDepth = mix(lift.depth, flyer.renderedDepth);
  flyer.foldVelocity = elapsed > 0 && Number.isFinite(lastLeft) ? (flyer.leftFold - lastLeft) / elapsed : 0;
}

// The thorax pitches with every beat (nose-down mid-downstroke, nose-up mid-upstroke)
// around a steep nose-up attitude; flatter in glides, steeper when slow or climbing.
function flightPose(flyer, frame, wings) {
  const glide = flyer.glideBlend || 0;
  const pace = clamp((flyer.renderedSpeed || 0) / Math.max(1, flyer.cruiseSpeed * frame.visualScale), 0, 1.5);
  flyer.renderedBob = 0;
  flyer.renderedPitch = (flyer.pitch || 0) * (1 - glide * .6) + (1 - Math.min(pace, 1)) * 10 + wings.lift * PITCH_SWING
    + clamp((flyer.depthVelocity || 0) * .08, -8, 8) + clamp((flyer.layerVelocity || 0) * 100, -5, 6);
  flyer.renderedBank = (flyer.bank || 0) + (flyer.viewAngle || 0) + Math.sin(TAU * wings.cycle + 1.2) * .03 * (1 - glide);
  flyer.renderedDepth = flyer.depth + wings.lift * flyer.size * BEAT_BOB;
}

// ---------------------------------------------------------------------------------------

export function advanceFlyer(flyer, flyers, frame) {
  let swipeAge = frame.time - flyer.swipeAt;
  if (flyer.swipeAt && swipeAge < 0 && !frame.reducedMotion) return;
  // A delayed frame must still show the first dart instead of skipping the whole burst.
  if (!frame.reducedMotion && flyer.swipeAt && flyer.swipeKick && swipeAge > 75) {
    flyer.swipeAt = frame.time;
    if (flyer.takeoff) flyer.takeoff.start = frame.time;
    swipeAge = 0;
  }
  if (flyer.swipeAt && (swipeAge >= flyer.swipeDuration || frame.reducedMotion)) flyer.swipeAt = 0;
  if (flyer.swipeAt && flyer.swipeKick) {
    if (flyer.perch) {
      takeOff(flyer, frame, frame.random || Math.random, true, flyer.swipeHeading);
    }
    flyer.heading = flyer.swipeHeading + flyer.swipeFan * .15;
    flyer.x += Math.cos(flyer.heading) * flyer.swipeKick * frame.visualScale / frame.width;
    flyer.y += Math.sin(flyer.heading) * flyer.swipeKick * frame.visualScale / frame.height;
    flyer.exciteUntil = frame.time + 1000;
    flyer.swipeKick = 0;
  }
  updateLayer(flyer, frame);
  if (frame.reducedMotion) {
    flyer.perch = null;
    flyer.unperch = null;
    const rest = clamp(Number.isFinite(flyer.glideAngle) ? flyer.glideAngle : .15, 0, .35);
    flyer.leftFold = rest;
    flyer.rightFold = rest;
    flyer.trailLeft = rest;
    flyer.trailRight = rest;
    flyer.foldVelocity = 0;
    flyer.sweep = 0;
    flyer.restShape = 0;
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
  const windX = flyer.windX || 0;
  const windY = flyer.windY || 0;
  const windSpeed = Math.hypot(windX, windY);
  const windDecay = Math.exp(-2.6 * elapsed);
  flyer.windX = windX * windDecay;
  flyer.windY = windY * windDecay;
  // The wings resist the gust, so the body is carried only after a short lag.
  const driftMix = 1 - Math.exp(-elapsed / .12);
  flyer.windDriftX = (flyer.windDriftX || 0) + (windX * .65 - (flyer.windDriftX || 0)) * driftMix;
  flyer.windDriftY = (flyer.windDriftY || 0) + (windY * .65 - (flyer.windDriftY || 0)) * driftMix;
  const driftX = flyer.windDriftX;
  const driftY = flyer.windDriftY;
  if (flyer.perch && windSpeed > 100) takeOff(flyer, frame, random, true, Math.atan2(-windY, -windX));
  if (flyer.perch && perchStep(flyer, flyers, frame, elapsed, random)) return;
  // Pulled off its perch some other way (e.g. called to a gallery tile): ease out of it.
  if (flyer.restShape && !flyer.unperch) flyer.restShape = flyer.restShape < .01 ? 0 : flyer.restShape * Math.exp(-elapsed / .3);
  const lastLeft = flyer.leftFold;
  const excited = frame.time < flyer.exciteUntil || flyer.dragging || windSpeed > 80;
  const chase = flyer.chase && !flyer.chase.ended && !flyer.dragging ? flyer.chase : null;
  const busy = excited || Boolean(chase);
  if (!Number.isFinite(flyer.heading)) flyer.heading = flyer.angle || 0;

  if (!flyer.dragging) updateMode(flyer, elapsed, busy, random);
  const wings = advanceWings(flyer, frame, busy, elapsed, random);
  if (flyer.swipeAt) {
    // A quick dash, a small course correction, then back into free flight.
    const progress = swipeAge / flyer.swipeDuration;
    const burst = Math.pow(1 - progress, 1.5) * (1 + wings.surge * .28);
    const speed = flyer.airspeed + flyer.swipeSpeed * burst;
    const spread = .15 + .85 * smoothstep(.1, .65, progress);
    flyer.heading = flyer.swipeHeading + flyer.swipeFan * spread
      + flyer.swipeBend * smoothstep(.12, .75, progress) + .075 * Math.sin(TAU * wings.cycle) * Math.sin(Math.PI * progress);
    flyer.angle = flyer.heading;
    flyer.vx = Math.cos(flyer.heading) * speed;
    flyer.vy = Math.sin(flyer.heading) * speed;
    flyer.screenVx = flyer.vx * frame.visualScale;
    flyer.screenVy = flyer.vy * frame.visualScale;
    flyer.x += flyer.screenVx * elapsed / frame.width;
    flyer.y += flyer.screenVy * elapsed / frame.height;
    flyer.ix = 0;
    flyer.iy = 0;
    flyer.renderedSpeed = speed * frame.visualScale;
    flightPose(flyer, frame, wings);
    if (flyer.unperch) blendUnperch(flyer, frame, elapsed, lastLeft);
    return;
  }
  if (!flyer.dragging && flyer.glideQueued && wings.reachedBottom) enterGlide(flyer, random);
  const glide = flyer.glideBlend;
  // Out of sight past an edge, waiting to fly back in.
  const waiting = !flyer.dragging && (flyer.offstageUntil || 0) > frame.time;

  if (!flyer.dragging && !waiting) {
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
    // Foraging about a patch: slower, in tighter loops that keep it there.
    let foraging = false;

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
      const route = currentRoute(flyer, flyers, frame, random);
      // Lifting off a gallery tile, or just coming in over an edge, it keeps a steadier line.
      const calm = flyer.takeoff ? .3 : flyer.entering ? .4 : 1;

      // Meandering: the turn rate itself takes a slow random walk (a correlated random walk,
      // as in tracked butterflies), so there are straight stretches, long bends both ways
      // and the odd loop, never the same curve twice. Glides hold a steadier line.
      const memory = Math.exp(-elapsed / (flyer.meanderTime || 1.8));
      const meander = (Number.isFinite(flyer.meander) ? flyer.meander : .2) * (mode === 'glide' ? .65 : mode === 'hover' ? 1.3 : 1) * calm;
      flyer.wander = (Number.isFinite(flyer.wander) ? flyer.wander : 0) * memory + meander * Math.sqrt(1 - memory * memory) * gaussian(random);
      turn = flyer.turnBias * .3 + flyer.wander + Math.sin(frame.seconds * flyer.turnRate + flyer.phase) * flyer.turnStrength * .35;

      // …while it keeps making, unhurriedly, for the next stop on its journey (more firmly
      // the longer it has been on the way, and when coming into view).
      const age = Math.max(0, (frame.time - route.start) / 1000);
      const lingering = Number.isInteger(route.spot) && flyer.hops > 0;
      foraging = lingering && !excited && fromSpot(flyer, gatheringSpots(frame.time || 0)[route.spot], frame) < 2.2;
      const pull = (flyer.entering ? .5 : route.exit ? .16 : foraging ? .9 : lingering ? .4 : .24) * (1 + age / 25);
      turn += angleDelta(flyer.heading, Math.atan2((route.y - flyer.y) * frame.height, (route.x - flyer.x) * frame.width)) * pull;

      // Each wingbeat sways the heading a little, so the path breathes beat by beat. It
      // goes into the turn rate (not the heading), so the sway is a soft curve, not a kink.
      if (wings.newBeat && mode !== 'glide') {
        const kick = gaussian(random) * flyer.kick * (mode === 'hover' ? 1.5 : 1) * (excited ? 1.4 : 1) * (flyer.takeoff ? .3 : 1);
        flyer.turnVelocity += kick / TURN_EASE;
      }

      // Flap-gliding: flapping builds up speed (more in a fast bout), a glide carries the
      // butterfly on while slowly bleeding it off, slow fluttering barely makes headway.
      const flapSpeed = flyer.cruiseSpeed * (flyer.flapBoost || 1.8);
      let airTarget = mode === 'hover' ? flyer.cruiseSpeed * SOFT_SPEED
        : mode === 'glide' ? flyer.cruiseSpeed * .5
          : flapSpeed * (flyer.burst ? flyer.burstBoost || 1.5 : 1);
      if (excited) airTarget = Math.max(airTarget, flapSpeed) * 1.3;
      if (foraging) airTarget *= FORAGE_SPEED;
      airTarget = Math.min(airTarget, flyer.maxSpeed);
      if (!Number.isFinite(flyer.airspeed)) flyer.airspeed = Math.hypot(flyer.vx || 0, flyer.vy || 0);
      const airEase = excited ? .6 : mode === 'glide' ? GLIDE_DRAG : airTarget > flyer.airspeed ? .35 : mode === 'hover' ? .7 : 1.2;
      flyer.airspeed += (airTarget - flyer.airspeed) * (1 - Math.exp(-elapsed / airEase));
      targetSpeed = flyer.airspeed;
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
      if ((other.offstageUntil || 0) > frame.time) continue;
      // Passing over or under each other: they cross heights, they don't collide.
      if (layered && (flyer.pass?.other === other || other.pass?.other === flyer)) continue;
      const dx = (flyer.x - other.x) * frame.width;
      const dy = (flyer.y - other.y) * frame.height;
      let radius;
      let contact = 0;
      if (layered) {
        // Only those at about the same height can meet; one far above or below just
        // passes over or under.
        if (!sameDepth(flyer, other)) continue;
        // Apparent wingspans on screen; centres closer than half their sum would touch.
        const reach = (flyer.size * (flyer.layerScale || 1) + other.size * (other.layerScale || 1)) * frame.visualScale;
        // They only start to veer when about to meet, so they can fly close together.
        contact = reach * .45;
        radius = reach * .75;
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
      const limit = excited ? STARTLED_TURN_LIMIT : TURN_LIMIT + crowded * .4 + (foraging ? FORAGE_TURN : 0);
      const wanted = clamp(turn, -limit, limit);
      flyer.turnVelocity += (wanted - flyer.turnVelocity) * (1 - Math.exp(-elapsed / TURN_EASE));
      flyer.turnVelocity = clamp(flyer.turnVelocity, -limit, limit);
      flyer.heading += flyer.turnVelocity * elapsed;
      if (windSpeed > 80) {
        const intoWind = Math.atan2(-windY, -windX);
        const correction = angleDelta(flyer.heading, intoWind) * (1 - Math.exp(-2.5 * elapsed));
        flyer.heading += clamp(correction, -2.2 * elapsed, 2.2 * elapsed);
      }
    }
    // Intent follows where the butterfly is actually going once something has pushed it.
    const speedNow = Math.hypot(flyer.vx, flyer.vy);
    if (speedNow > 5 && !chase) flyer.heading += angleDelta(flyer.heading, Math.atan2(flyer.vy, flyer.vx)) * Math.min(1, elapsed);
    // Sideways drift off the heading dies away with the butterfly's agility; its speed
    // along the heading follows its airspeed promptly (airspeed is already the smooth,
    // built-up speed), so flapping visibly carries it further.
    const headX = Math.cos(flyer.heading);
    const headY = Math.sin(flyer.heading);
    const along = flyer.vx * headX + flyer.vy * headY;
    const across = flyer.vy * headX - flyer.vx * headY;
    const speedUp = (targetSpeed - along) * (chase ? agility : Math.max(agility, 3));
    ax += headX * speedUp + headY * across * agility;
    ay += headY * speedUp - headX * across * agility;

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
    // Parallax affects flight; the gust carries the butterfly across the screen.
    const flightX = flyer.vx * visualScale * parallax;
    const flightY = flyer.vy * visualScale * parallax;
    flyer.screenVx = flightX + flyer.ix * frame.width + driftX;
    flyer.screenVy = flightY + flyer.iy * frame.height + driftY;
    flyer.x += (flyer.screenVx + flightX * (surge - 1)) * elapsed / frame.width;
    flyer.y += (flyer.screenVy + flightY * (surge - 1)) * elapsed / frame.height;
    const decay = Math.exp(-2.6 * elapsed);
    flyer.ix *= decay;
    flyer.iy *= decay;

    // Height: flapping climbs, gliding sinks, both drawn back to a preferred height.
    const cruiseDepth = Number.isFinite(flyer.cruiseDepth) ? flyer.cruiseDepth : 0;
    const preferred = cruiseDepth + Math.sin(frame.seconds * (flyer.depthRate || 0) + (flyer.depthPhase || 0)) * (flyer.depthRange || 0);
    const sinking = glide;
    const drive = chase ? 18
      : (flyer.climbRate || 15) * (flyer.mode === 'hover' ? .3 : 1) * (1 - sinking) - (flyer.sinkRate || 16) * sinking;
    const climbTarget = drive + (preferred - flyer.depth) * .45;
    flyer.depthVelocity += (climbTarget - flyer.depthVelocity) * (1 - Math.exp(-1.2 * elapsed));
    flyer.depth += flyer.depthVelocity * elapsed;
    if (flyer.depth < -150 || flyer.depth > 150) {
      flyer.depth = clamp(flyer.depth, -150, 150);
      flyer.depthVelocity *= -.35;
    }

    const motionX = flyer.vx * surge * visualScale + flyer.ix * frame.width + driftX;
    const motionY = flyer.vy * surge * visualScale + flyer.iy * frame.height + driftY;
    const facingX = flyWhereFacing && windSpeed < 40 ? aimX * visualScale + flyer.ix * frame.width : motionX;
    const facingY = flyWhereFacing && windSpeed < 40 ? aimY * visualScale + flyer.iy * frame.height : motionY;
    if (Math.hypot(facingX, facingY) > .5) {
      // The body turns towards where it is going, but never faster than a calm turn: at
      // this slow pace a nudge from a neighbour moves the butterfly, it doesn't spin it.
      const bodyLimit = (excited ? 5 : chase ? 1.5 : 1) * elapsed;
      const bearing = windSpeed > 80 ? Math.atan2(-windY, -windX) : Math.atan2(facingY, facingX);
      const bodyTurn = angleDelta(flyer.angle, bearing) * (1 - Math.exp(-4 * elapsed));
      flyer.angle += clamp(bodyTurn, -bodyLimit, bodyLimit);
    }
    const turnVelocity = angleDelta(previousAngle, flyer.angle) / Math.max(elapsed, .001);
    flyer.turnSignal = clamp(turnVelocity, -1, 1);
    const targetBank = clamp(-turnVelocity * .3, -.3, .3);
    flyer.bank += (targetBank - flyer.bank) * (1 - Math.exp(-2 * elapsed));
    flyer.renderedSpeed = Math.hypot(motionX, motionY);

    if (layered) planPass(flyer, flyers, frame, random, busy);
    else flyer.pass = null;
    if (layered) moveLayer(flyer, elapsed, random, excited);
    keepJourney(flyer, flyers, frame, random, chase);
    if (frame.resting && layered && !flyer.unperch && windSpeed < 40) seekPerch(flyer, flyers, frame, elapsed, random, excited, chase);
  }

  flightPose(flyer, frame, wings);
  if (flyer.unperch) blendUnperch(flyer, frame, elapsed, lastLeft);
}
