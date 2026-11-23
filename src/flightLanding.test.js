import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceFlyer, createFlightProfile } from './flightModel.js';
import { advanceLanding, afterTakeoffStep, beforeTakeoffStep, endLanding, FLIGHT_END, startLanding, startTakeoff, TAKEOFF_MS, BODY_FADE_MS } from './flightLanding.js';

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
    size: 120, depth: 80, depthVelocity: 0, renderedLayer: -.4, layerScale: 1 / 1.4, side: .6,
    wingPhase: 1, leftFold: .8, rightFold: .7, feather: 3, opacity: .85, exciteUntil: 0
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
  assert.deepEqual([flyer.leftFold, flyer.rightFold, flyer.feather, flyer.renderedBob], [0, 0, 0, 0]);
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
  const flyer = flyingButterfly(seededRandom(4));
  Object.assign(flyer, { x: .4, y: .5, vx: 80, vy: 40, angle: Math.atan2(40, 80), renderedLayer: 0 });
  startTakeoff([flyer], 0);
  const step = 1000 / 60;
  const frameAt = time => ({ ...frame, time, seconds: time / 1000, elapsed: step / 1000, layered: true, reducedMotion: false });
  const poses = [];
  for (let time = step; time <= TAKEOFF_MS + step * 2; time += step) {
    beforeTakeoffStep(flyer);
    advanceFlyer(flyer, [flyer], frameAt(time));
    afterTakeoffStep(flyer, time);
    poses.push({ angle: flyer.angle + Math.PI / 2 + flyer.tilt, fold: flyer.leftFold, bank: flyer.renderedBank });
  }
  assert.ok(Math.abs(poses[0].angle) < .05, 'starts upright like the tile');
  assert.ok(poses[0].fold < .1 && Math.abs(poses[0].bank) < .05, 'starts flat');
  for (let index = 1; index < poses.length; index++) {
    const turn = Math.abs(Math.atan2(Math.sin(poses[index].angle - poses[index - 1].angle), Math.cos(poses[index].angle - poses[index - 1].angle)));
    assert.ok(turn < .12, `no sudden turn (${turn})`);
  }
  assert.equal(flyer.takeoff, null);
  assert.ok(poses.some(pose => pose.fold > .6), 'wings are beating by the end');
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
