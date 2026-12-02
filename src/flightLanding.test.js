import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceFlyer, createFlightProfile } from './flightModel.js';
import { advanceLanding, afterTakeoffStep, assignTiles, beforeTakeoffStep, endLanding, FLIGHT_END, startLanding, startTakeoff, TAKEOFF_MS, BODY_FADE_MS } from './flightLanding.js';

function seededRandom(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const frame = { width: 1920, height: 1080, visualScale: 1 };

function flyingButterfly(random) {
  return {
    ...createFlightProfile(random),
    id: 'YW-01', x: .2, y: .7, vx: 60, vy: -20, ix: 0, iy: 0, angle: -.32, tilt: .2, bank: .3,
    size: 120, depth: 80, depthVelocity: 0, renderedLayer: -.4, layerScale: 1 / 1.4,
    wingPhase: 1, leftFold: .8, rightFold: .7, trailLeft: .9, trailRight: .8, sweep: .1, opacity: .85, exciteUntil: 0
  };
}

function run(flyer, start, until, step = 1000 / 60) {
  const path = [];
  for (let time = start + step; time <= until; time += step) {
    advanceLanding(flyer, { ...frame, time, elapsed: step / 1000 });
    path.push({ x: flyer.x, y: flyer.y, t: (time - start) / flyer.landing.duration });
  }
  return path;
}

test('a landing flyer continues smoothly from its current flight', () => {
  const flyer = flyingButterfly(seededRandom(1));
  const start = { x: flyer.x, y: flyer.y };
  startLanding([flyer], { 'YW-01': { x: .7, y: .3, width: 110 } }, { ...frame, time: 0 });
  const [first] = run(flyer, 0, 1000 / 60);
  const moved = Math.hypot((first.x - start.x) * 1920, (first.y - start.y) * 1080);
  assert.ok(moved < 4, `first frame jumped ${moved}px`);
  assert.ok(first.x > start.x && first.y < start.y, 'keeps flying the way it was heading');
});

test('landing keeps the direction of a gust and clears the remaining wind', () => {
  const flyer = flyingButterfly(seededRandom(1));
  flyer.windX = -700;
  flyer.windY = 120;
  flyer.windDriftX = -160;
  flyer.windDriftY = 40;
  startLanding([flyer], { 'YW-01': { x: .7, y: .3, width: 110 } }, { ...frame, time: 0 });
  assert.ok(flyer.landing.from.vx < 0, 'the initial landing motion continues left with the gust');
  assert.ok(flyer.landing.from.vy > 0, 'the initial landing motion continues down with the gust');
  assert.ok(flyer.landing.from.vx * frame.width > -230, 'landing continues the resisted drift, not the full wind speed');
  assert.equal(flyer.windX, 0);
  assert.equal(flyer.windY, 0);
  assert.equal(flyer.windDriftX, 0);
  assert.equal(flyer.windDriftY, 0);
});

test('it hovers above the tile, then rests flat, upright and tile-sized exactly on it', () => {
  const flyer = flyingButterfly(seededRandom(2));
  const target = { x: .55, y: .45, width: 110 };
  const finish = startLanding([flyer], { 'YW-01': target }, { ...frame, time: 0 });
  const path = run(flyer, 0, finish + 50);
  const hover = path.find(point => point.t >= FLIGHT_END);
  assert.ok(hover.y < target.y - 30 / 1080, 'arrives above the tile before settling');
  for (let index = 1; index < path.length; index++) {
    const jump = Math.hypot((path[index].x - path[index - 1].x) * 1920, (path[index].y - path[index - 1].y) * 1080);
    assert.ok(jump < 25, `no teleporting (${jump}px)`);
  }
  assert.equal(flyer.landing.done, true);
  assert.deepEqual([flyer.x, flyer.y, flyer.size], [target.x, target.y, 110]);
  assert.equal(flyer.angle + Math.PI / 2 + flyer.tilt, 0);
  assert.deepEqual([flyer.leftFold, flyer.rightFold, flyer.sweep, flyer.renderedBob], [0, 0, 0, 0]);
  assert.deepEqual([flyer.trailLeft, flyer.trailRight, flyer.foldVelocity], [0, 0, 0], 'no motion trail on the tile');
  assert.ok(Math.abs(flyer.renderedDepth) < 1e-9 && Math.abs(flyer.renderedLayer) < 1e-9);
  assert.ok(Math.abs(flyer.renderedBank) < 1e-9 && Math.abs(flyer.renderedPitch) < 1e-9);
  assert.equal(flyer.opacity, 1);
});

test('ending a landing lets butterflies take off from their tiles', () => {
  const flyer = flyingButterfly(seededRandom(3));
  const finish = startLanding([flyer], { 'YW-01': { x: .5, y: .5, width: 100 } }, { ...frame, time: 0 });
  run(flyer, 0, finish + 50);
  endLanding([flyer]);
  assert.equal(flyer.landing, null);
  assert.ok(flyer.vy < 0 && Math.abs(flyer.vx) < 1e-6);
});

test('after a wave, butterflies lift off their tiles from the resting pose without a jump', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const flyer = flyingButterfly(seededRandom(seed));
    Object.assign(flyer, { x: .4, y: .5, vx: 80, vy: 40, angle: Math.atan2(40, 80), renderedLayer: 0, exciteUntil: 1200 });
    startTakeoff([flyer], 0);
    const step = 1000 / 60;
    const random = seededRandom(seed * 31);
    const frameAt = time => ({ ...frame, time, seconds: time / 1000, elapsed: step / 1000, layered: true, reducedMotion: false, random });
    const poses = [];
    for (let time = step; time <= TAKEOFF_MS + step * 2; time += step) {
      beforeTakeoffStep(flyer, time);
      advanceFlyer(flyer, [flyer], frameAt(time));
      afterTakeoffStep(flyer, time);
      poses.push({ angle: flyer.angle + Math.PI / 2 + flyer.tilt, fold: flyer.leftFold, bank: flyer.renderedBank });
    }
    assert.ok(Math.abs(poses[0].angle) < .05, 'starts upright like the tile');
    assert.ok(poses[0].fold < .1 && Math.abs(poses[0].bank) < .05, 'starts flat');
    for (let index = 1; index < poses.length; index++) {
      const turn = Math.abs(Math.atan2(Math.sin(poses[index].angle - poses[index - 1].angle), Math.cos(poses[index].angle - poses[index - 1].angle)));
      assert.ok(turn < .12, `seed ${seed}: sudden turn of ${turn} rad at frame ${index}`);
    }
    assert.equal(flyer.takeoff, null);
    assert.ok(poses.some(pose => pose.fold > .6), 'wings are beating by the end');
  }
});

test('a butterfly keeps its folded gallery pose until the sweep reaches it', () => {
  const flyer = flyingButterfly(seededRandom(9));
  Object.assign(flyer, { swipeAt: 400, angle: 0, renderedPitch: 36, renderedDepth: 44 });
  startTakeoff([flyer], 100, { [flyer.id]: { folds: [.6, .3], pitch: 14 } });
  beforeTakeoffStep(flyer, 350);
  advanceFlyer(flyer, [flyer], { ...frame, time: 350 });
  afterTakeoffStep(flyer, 350);

  assert.ok(Math.abs(flyer.angle + Math.PI / 2 + flyer.tilt) < 1e-9, 'upright in its tile');
  assert.deepEqual([flyer.leftFold, flyer.rightFold], [.6, .3]);
  assert.deepEqual([flyer.renderedPitch, flyer.renderedDepth, flyer.bodyScale], [14, 0, 0]);
});

test('a butterfly faces along its swipe within the first part of takeoff', () => {
  for (const direction of [0, Math.PI]) {
    const flyer = flyingButterfly(seededRandom(9));
    Object.assign(flyer, { swipeAt: 400, angle: direction });
    startTakeoff([flyer], 100);
    beforeTakeoffStep(flyer, 505);
    afterTakeoffStep(flyer, 505);
    assert.ok(Math.abs(Math.atan2(Math.sin(flyer.angle - direction), Math.cos(flyer.angle - direction))) < .1);
  }
});

test('the 3D body shrinks away right after the tap and the wings end in the flat gallery look', () => {
  const flyer = flyingButterfly(seededRandom(6));
  const finish = startLanding([flyer], { 'YW-01': { x: .5, y: .5, width: 100 } }, { ...frame, time: 0 });
  run(flyer, 0, BODY_FADE_MS + 20);
  assert.equal(flyer.bodyScale, 0, 'body gone long before landing');
  assert.ok(flyer.flatShade < .5, 'still mostly 3D-lit while flying');
  run(flyer, BODY_FADE_MS + 20, finish + 50);
  assert.equal(flyer.flatShade, 1);

  startTakeoff([flyer], 0);
  assert.deepEqual([flyer.bodyScale, flyer.flatShade], [0, 1], 'take-off starts looking exactly like the tile');
  afterTakeoffStep(flyer, TAKEOFF_MS);
  assert.deepEqual([flyer.bodyScale, flyer.flatShade], [1, 0]);
});

test('a landing butterfly keeps its own calm wingbeat on the way to its tile', () => {
  const flyer = { ...flyingButterfly(seededRandom(7)), beatHz: 3.6 };
  startLanding([flyer], { 'YW-01': { x: .8, y: .3, width: 110 } }, { ...frame, time: 0 });
  const step = 1000 / 240;
  let beats = 0;
  let previous = flyer.leftFold;
  const until = flyer.landing.duration * FLIGHT_END * .8;
  for (let time = step; time <= until; time += step) {
    advanceLanding(flyer, { ...frame, time, elapsed: step / 1000 });
    if (previous < .6 && flyer.leftFold >= .6) beats++;
    previous = flyer.leftFold;
  }
  const rate = beats / (until / 1000);
  assert.ok(rate > 2.8 && rate < 4.4, `landing flight beats ${rate}/s instead of 3.6`);
});

test('a landing butterfly rocks as gently as it does in free flight', () => {
  const flyer = { ...flyingButterfly(seededRandom(10)), beatHz: 3.6 };
  startLanding([flyer], { 'YW-01': { x: .8, y: .3, width: 110 } }, { ...frame, time: 0 });
  const step = 1000 / 240;
  const pitches = [];
  for (let time = step; time <= 1000; time += step) {
    advanceLanding(flyer, { ...frame, time, elapsed: step / 1000 });
    pitches.push(flyer.renderedPitch);
  }
  const rock = Math.max(...pitches) - Math.min(...pitches);
  assert.ok(rock > 10 && rock < 34, `body rocks through ${rock.toFixed(1)}° while flying in to land`);
});

test('a landing butterfly sweeps its wings well below the body while still flying', () => {
  const flyer = { ...flyingButterfly(seededRandom(8)), beatHz: 3.6 };
  startLanding([flyer], { 'YW-01': { x: .8, y: .3, width: 110 } }, { ...frame, time: 0 });
  const step = 1000 / 240;
  let lowest = Infinity;
  for (let time = step; time <= 600; time += step) {
    advanceLanding(flyer, { ...frame, time, elapsed: step / 1000 });
    lowest = Math.min(lowest, flyer.leftFold);
  }
  assert.ok(lowest < -.5, `wings only reach ${lowest} rad`);
});

test('a butterfly called to its tile leaves any chase or pause', () => {
  const flyer = { ...flyingButterfly(seededRandom(9)), chase: { members: [] }, pause: .1 };
  startLanding([flyer], { 'YW-01': { x: .5, y: .5, width: 100 } }, { ...frame, time: 0 });
  assert.deepEqual([flyer.chase, flyer.pause], [null, 0]);
});

// The gallery as laid out on landing: 4 rows, 14 columns per screen, opened on its second
// page, so some tiles sit on the visible screen and the rest on the pages either side.
function gallerySlots(count, firstVisibleColumn = 14) {
  const columns = Math.ceil(count / 4);
  return Array.from({ length: count }, (_, index) => ({
    x: (Math.floor(index / 4) - firstVisibleColumn + .5) / 14,
    y: .2 + (index % 4 + .5) * .16,
    width: 120,
    height: 140
  })).slice(0, columns * 4);
}

function scatteredFlyers(count, random) {
  return Array.from({ length: count }, (_, index) => ({ id: `B-${index}`, x: random(), y: random() }));
}

const onScreen = slot => slot.x >= 0 && slot.x <= 1;

test('every butterfly gets exactly one gallery tile', () => {
  const flyers = scatteredFlyers(127, seededRandom(7));
  const slots = gallerySlots(127);
  const { order, targets } = assignTiles(flyers, slots, frame);
  assert.equal(order.length, slots.length);
  assert.deepEqual([...order].sort(), flyers.map(flyer => flyer.id).sort());
  order.forEach((id, index) => assert.deepEqual([targets[id].x, targets[id].y], [slots[index].x, slots[index].y]));
});

test('the tiles on screen go to the butterflies already flying near them', () => {
  const flyers = scatteredFlyers(127, seededRandom(8));
  const slots = gallerySlots(127);
  const byId = Object.fromEntries(flyers.map(flyer => [flyer.id, flyer]));
  const { order } = assignTiles(flyers, slots, frame);
  const travel = order.flatMap((id, index) => onScreen(slots[index])
    ? [Math.hypot((byId[id].x - slots[index].x) * frame.width, (byId[id].y - slots[index].y) * frame.height)]
    : []).sort((a, b) => a - b);
  assert.equal(travel.length, 56);
  const median = travel[travel.length >> 1];
  assert.ok(median < 200, `on-screen butterflies travel only a short way (median ${median.toFixed(0)}px)`);
  assert.ok(travel.at(-1) < 700, `none crosses the whole screen (longest ${travel.at(-1).toFixed(0)}px)`);
});

test('butterflies without an on-screen tile leave by the nearer side, without crossing', () => {
  const flyers = scatteredFlyers(127, seededRandom(9));
  const slots = gallerySlots(127, 9);
  const byId = Object.fromEntries(flyers.map(flyer => [flyer.id, flyer]));
  const { order } = assignTiles(flyers, slots, frame);
  const left = order.filter((_, index) => slots[index].x < 0).map(id => byId[id].x);
  const right = order.filter((_, index) => slots[index].x > 1).map(id => byId[id].x);
  assert.ok(left.length && right.length);
  assert.ok(Math.max(...left) <= Math.min(...right), 'the leftmost butterflies go to the left page, the rightmost to the right');
});

test('a tile target fits the butterfly picture into the tile like the gallery image does', () => {
  const wide = { id: 'W', x: .5, y: .5, image: { naturalWidth: 200, naturalHeight: 100 } };
  const tall = { id: 'T', x: .51, y: .5, image: { naturalWidth: 100, naturalHeight: 200 } };
  const slots = [{ x: .5, y: .5, width: 120, height: 140 }, { x: .52, y: .5, width: 120, height: 140 }];
  const { targets } = assignTiles([wide, tall], slots, frame);
  assert.equal(targets.W.width, 120);
  assert.equal(targets.T.width, 70);
});
