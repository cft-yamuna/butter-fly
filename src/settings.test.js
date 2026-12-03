import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, applyFlightSettings, readSettings, saveSettings } from './settings.js';

test('settings persist and restore the selected values', () => {
  const storage = new Map();
  const localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  };
  const chosen = {
    ambientMotion: 'monarch-clusters',
    handMode: 'repel', flightSpeed: 1.3, wingBeat: .8, gustStrength: 1.4, waveSweeps: 3,
    alignedBreathing: 'some', breathingSpeed: 1.5, brightness: .75, reducedMotion: true, idleSeconds: 180
  };

  assert.equal(saveSettings(chosen, localStorage), true);
  assert.deepEqual(readSettings(localStorage), chosen);
});

test('invalid saved values fall back to safe defaults', () => {
  const storage = { getItem: () => JSON.stringify({
    ambientMotion: 'unknown',
    handMode: 'bounce', flightSpeed: 100, wingBeat: 'fast', waveSweeps: 4, alignedBreathing: 'sometimes', breathingSpeed: 0,
    reducedMotion: 'yes', idleSeconds: -1
  }) };
  assert.deepEqual(readSettings(storage), DEFAULT_SETTINGS);
});

test('older saved settings retain the original movement and gesture defaults', () => {
  const storage = { getItem: () => JSON.stringify({ flightSpeed: 1.2, gustStrength: .8 }) };
  assert.deepEqual(readSettings(storage), { ...DEFAULT_SETTINGS, flightSpeed: 1.2, gustStrength: .8 });
  assert.equal(readSettings(storage).ambientMotion, 'free-flight');
  assert.equal(readSettings(storage).waveSweeps, 2);
});

test('changing flight settings updates existing flyers from their original profile', () => {
  const flyer = { cruiseSpeed: 40, maxSpeed: 150, acceleration: 80, beatHz: 2, vx: 20, vy: -10, airspeed: 30 };
  applyFlightSettings(flyer, { ...DEFAULT_SETTINGS, flightSpeed: 1.5, wingBeat: .5 });
  assert.equal(flyer.cruiseSpeed, 60);
  assert.equal(flyer.beatHz, 1);
  assert.equal(flyer.vx, 30);
  applyFlightSettings(flyer, DEFAULT_SETTINGS);
  assert.equal(flyer.cruiseSpeed, 40);
  assert.equal(flyer.vx, 20);
  assert.equal(flyer.airspeed, 30);
});
