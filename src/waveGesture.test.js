import test from 'node:test';
import assert from 'node:assert/strict';
import { applyWind } from './flightModel.js';
import { trackWave } from './waveGesture.js';

const viewport = { width: 200, height: 200 };
const left = { x: 0, y: 0, time: 0, id: 1 };
const right = { ...left, x: 180, time: 150 };
const back = { ...left, time: 300 };

test('two sweeps trigger on the return stroke and one further sweep changes the fact', () => {
  const trace = {};
  const next = { ...right, time: 450 };
  assert.equal(trackWave(trace, left, viewport, 2), null);
  assert.equal(trackWave(trace, right, viewport, 2), null);
  assert.deepEqual(trackWave(trace, back, viewport, 2), { from: right, to: back });
  assert.deepEqual(trackWave(trace, next, viewport, 1), { from: back, to: next });
});

test('three sweeps require a full additional reversal', () => {
  const trace = {};
  assert.equal(trackWave(trace, left, viewport, 3), null);
  assert.equal(trackWave(trace, right, viewport, 3), null);
  assert.equal(trackWave(trace, back, viewport, 3), null);
  assert.equal(trackWave(trace, { ...left, x: 110, time: 400 }, viewport, 3), null);
  const end = { ...left, x: 120, time: 420 };
  assert.deepEqual(trackWave(trace, end, viewport, 3), { from: back, to: end });
});

test('three diagonal sweeps qualify when the final stroke reverses direction', () => {
  const trace = {};
  const diagonal = { ...right, x: 120, y: 120 };
  trackWave(trace, left, viewport, 3);
  trackWave(trace, diagonal, viewport, 3);
  trackWave(trace, back, viewport, 3);
  assert.equal(trackWave(trace, { ...left, x: -120, y: 120, time: 400 }, viewport, 3), null);
  assert.ok(trackWave(trace, { ...diagonal, time: 450 }, viewport, 3));
});

test('short swipes cannot enter discovery or advance a fact on a widescreen display', () => {
  const wide = { width: 1920, height: 1080 };
  for (const count of [1, 2, 3]) {
    const trace = {};
    for (const [index, x] of [240, 950, 240, 950].entries()) {
      assert.equal(trackWave(trace, { x, y: 540, time: index * 250 }, wide, count), null);
    }
  }
  const trace = {};
  const from = { x: 240, y: 540, time: 0 };
  const to = { ...from, x: 1440, time: 300 };
  trackWave(trace, from, wide, 1);
  assert.deepEqual(trackWave(trace, to, wide, 1), { from, to });
});

test('vertical sweeps measure against the height of a portrait display', () => {
  const portrait = { width: 400, height: 800 };
  const trace = {};
  const from = { x: 200, y: 100, time: 0 };
  const to = { ...from, y: 580, time: 500 };
  trackWave(trace, from, portrait, 1);
  assert.equal(trackWave(trace, { ...from, y: 550, time: 400 }, portrait, 1), null);
  assert.deepEqual(trackWave(trace, to, portrait, 1), { from, to });
});

test('a continuous sweep advances once and a separate sweep can advance again', () => {
  const trace = {};
  assert.equal(trackWave(trace, left, viewport, 1), null);
  assert.ok(trackWave(trace, right, viewport, 1));
  const farther = { ...right, x: 330, time: 290 };
  assert.equal(trackWave(trace, farther, viewport, 1), null);
  const afterPause = { ...right, x: 480, time: 700 };
  assert.deepEqual(trackWave(trace, afterPause, viewport, 1), { from: farther, to: afterPause });
});

test('a reverse sweep starts its gust at the actual turning point', () => {
  const trace = {};
  const turn = { ...right, x: 330, time: 290 };
  const end = { ...right, x: 40, time: 430 };
  trackWave(trace, left, viewport, 1);
  trackWave(trace, right, viewport, 1);
  assert.equal(trackWave(trace, turn, viewport, 1), null);
  assert.deepEqual(trackWave(trace, end, viewport, 1), { from: turn, to: end });
});

test('samples from a different pointer or outside the wave window cannot complete a wave', () => {
  const trace = {};
  trackWave(trace, left, viewport, 2);
  trackWave(trace, right, viewport, 2);
  assert.equal(trackWave(trace, { ...back, id: 2 }, viewport, 2), null);
  assert.equal(trackWave(trace, { ...right, id: 2, time: 1900 }, viewport, 1), null);
});

test('a qualifying wave drives a strong gust across several rows of butterflies', () => {
  const trace = {};
  const frame = { time: 900, width: 1920, height: 1080, visualScale: 1 };
  trackWave(trace, { x: 1550, y: 540, time: 0 }, frame, 1);
  const { from, to } = trackWave(trace, { x: 300, y: 540, time: 900 }, frame, 1);
  const nearby = { x: .5, y: .5 };
  const distant = { x: .5, y: .85 };

  applyWind([nearby, distant], from, to, frame, { wave: true });

  assert.ok(nearby.windX < -1800);
  assert.equal(nearby.windY, 0);
  assert.ok(distant.windX < -800);
  assert.ok(nearby.windX < distant.windX);
});

test('a deliberate slow sweep still produces strong screen-relative wind on a small screen', () => {
  const trace = {};
  const frame = { time: 1500, width: 320, height: 600, visualScale: .3 };
  trackWave(trace, { x: 55, y: 300, time: 0 }, frame, 1);
  const { from, to } = trackWave(trace, { x: 260, y: 300, time: 1500 }, frame, 1);
  const flyer = { x: .5, y: .5 };

  applyWind([flyer], from, to, frame, { wave: true });

  assert.ok(flyer.windX > frame.width * 1.5);
});
