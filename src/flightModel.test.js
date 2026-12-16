import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceFlyer, advanceGalleryRest, advanceRoosts, applyWind, createFlightProfile, DEPTH_NEAR, gatheringSpots, reactToSwipe, repelFromPointer, scatterFlyers, startleAt, sweepFlyers, updateChases } from './flightModel.js';

function seededRandom(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

test('profiles cover distinct flight styles, tempos, and glide durations', () => {
  const random = seededRandom(42);
  const profiles = Array.from({ length: 48 }, () => createFlightProfile(random, 110));
  const styles = new Set(profiles.map(profile => profile.style));

  assert.deepEqual(styles, new Set(['wanderer', 'glider', 'flutterer', 'darter']));
  assert.ok(new Set(profiles.map(profile => profile.cruiseSpeed)).size > 40);
  assert.ok(new Set(profiles.map(profile => profile.beatHz)).size > 40);
  assert.ok(new Set(profiles.map(profile => profile.modeTime)).size > 40);

  const gliderGlides = profiles.filter(profile => profile.style === 'glider').map(profile => profile.glideDuration);
  const darterGlides = profiles.filter(profile => profile.style === 'darter').map(profile => profile.glideDuration);
  assert.ok(Math.min(...gliderGlides) > Math.max(...darterGlides));
});

test('gust strength scales the wind a pointer movement creates', () => {
  const makeTarget = () => ({ x: .5, y: .5, windX: 0, windY: 0 });
  const from = { x: 300, y: 500, time: 0 };
  const to = { x: 700, y: 500, time: 100 };
  const frame = { time: 100, width: 1000, height: 1000, visualScale: 1 };
  const gentle = makeTarget();
  const strong = makeTarget();

  applyWind([gentle], from, to, { ...frame, gustStrength: .5 });
  applyWind([strong], from, to, { ...frame, gustStrength: 1.5 });

  assert.ok(gentle.windX > 0);
  assert.ok(Math.abs(strong.windX - gentle.windX * 3) < .001);
});

test('repel moves nearby butterflies away from the hand on both sides', () => {
  const left = makeFlyer({ x: .45, y: .5, ix: 0, iy: 0 });
  const right = makeFlyer({ x: .55, y: .5, ix: 0, iy: 0 });
  const far = makeFlyer({ x: .9, y: .5, ix: 0, iy: 0 });
  repelFromPointer([left, right, far], { x: 500, y: 400 }, frame({ width: 1000, height: 800, time: 1000 }), 65);

  assert.ok(left.ix < 0, 'the left butterfly moves left');
  assert.ok(right.ix > 0, 'the right butterfly moves right');
  assert.equal(far.ix, 0, 'a distant butterfly stays unaffected');
  assert.equal(left.windX || 0, 0, 'repel does not start a wind gust');
});

test('repel strength changes the outward impulse', () => {
  const weak = makeFlyer({ x: .6, y: .5, ix: 0 });
  const strong = makeFlyer({ x: .6, y: .5, ix: 0 });
  const point = { x: 500, y: 400 };
  const step = frame({ width: 1000, height: 800, time: 1000 });
  repelFromPointer([weak], point, { ...step, handStrength: .5 }, 40);
  repelFromPointer([strong], point, { ...step, handStrength: 1.5 }, 40);

  assert.ok(weak.ix > 0);
  assert.ok(Math.abs(strong.ix - weak.ix * 3) < .001);
});

test('profile numbers are finite and viewing traits stay within natural ranges', () => {
  const random = seededRandom(7);
  const profiles = Array.from({ length: 48 }, () => createFlightProfile(random, 110));

  for (const profile of profiles) {
    for (const [key, value] of Object.entries(profile)) {
      if (key !== 'style' && key !== 'mode') assert.ok(Number.isFinite(value), `${key} must be finite`);
    }
    assert.ok(profile.viewAngle >= -.2 && profile.viewAngle <= .2);
    assert.ok(profile.depth >= -150 && profile.depth <= 150);
    assert.ok(profile.modeTime > 0);
    assert.ok(['powered', 'glide', 'hover'].includes(profile.mode));
  }
});

function makeFlyer(overrides = {}, seed = 19, size = 110) {
  return {
    ...createFlightProfile(seededRandom(seed), size),
    id: 'flyer',
    x: .5,
    y: .5,
    angle: 0,
    heading: 0,
    size,
    baseSize: size,
    opacity: 1,
    ix: 0,
    iy: 0,
    dragging: false,
    exciteUntil: 0,
    bank: 0,
    wingPhase: 0,
    vx: 0,
    vy: 0,
    depth: 0,
    depthVelocity: 0,
    mode: 'powered',
    modeTime: 100,
    ...overrides
  };
}

function frame(overrides = {}) {
  return {
    seconds: .4,
    elapsed: .1,
    width: 1000,
    height: 800,
    visualScale: 1,
    reducedMotion: false,
    time: 500,
    ...overrides
  };
}

// Flies one butterfly (or a group) on a 1920x1080 screen and records what it did.
function fly(flyer, seconds, { fps = 120, start = 0, flyers = [flyer], random = seededRandom(3), extra = {}, record = null } = {}) {
  const dt = 1 / fps;
  const samples = [];
  for (let index = 1; index <= Math.round(seconds * fps); index++) {
    const now = start + index * dt;
    advanceFlyer(flyer, flyers, frame({ seconds: now, elapsed: dt, time: now * 1000, width: 1920, height: 1080, random, ...extra }));
    samples.push({ x: flyer.x * 1920, y: flyer.y * 1080, fold: flyer.leftFold, angle: flyer.angle, depth: flyer.depth, mode: flyer.mode, bank: flyer.renderedBank, extra: record ? record() : null });
  }
  return samples;
}

function beatsPerSecond(samples, seconds) {
  let beats = 0;
  for (let index = 1; index < samples.length; index++) {
    if (samples[index - 1].fold < .6 && samples[index].fold >= .6) beats++;
  }
  return beats / seconds;
}

// Calm, floating flight of large butterflies (canopy Morphos, paper kites) — far slower than
// the ~10 Hz of a cruising swallowtail, slowed further so the screen feels calm: lazy strokes.
test('wings beat lazily, about 1.5–3 times a second, bigger butterflies more slowly', () => {
  const rates = { small: [], large: [] };
  for (let seed = 1; seed <= 8; seed++) {
    for (const [kind, size] of [['small', 80], ['large', 180]]) {
      const flyer = makeFlyer({}, seed, size);
      rates[kind].push(beatsPerSecond(fly(flyer, 4), 4));
    }
  }
  for (const rate of [...rates.small, ...rates.large]) assert.ok(rate >= 1.4 && rate <= 3.4, `wingbeat ${rate}/s is not calm`);
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  assert.ok(mean(rates.large) < mean(rates.small) - .3, `large ${mean(rates.large)}/s vs small ${mean(rates.small)}/s`);
});

// Measured stroke: about +80° (wings almost clapped over the back) to −40° below the body.
test('a full stroke claps the wings overhead and sweeps them well below the body', () => {
  const samples = fly(makeFlyer(), 1);
  const folds = samples.map(sample => sample.fold);
  assert.ok(Math.max(...folds) >= 1.3, `wings only rise to ${Math.max(...folds)}`);
  assert.ok(Math.min(...folds) <= -.55, `wings only fall to ${Math.min(...folds)}`);
});

// Measured: thoracic pitch oscillates ±30° per beat, a quarter-beat behind the wings —
// lowest at mid-downstroke, highest at mid-upstroke.
test('the body pitches nose-down on the downstroke and nose-up on the upstroke', () => {
  const flyer = makeFlyer();
  const down = [];
  const up = [];
  let previous = null;
  for (const sample of fly(flyer, 1.5, { record: () => flyer.renderedPitch })) {
    if (previous) (sample.fold < previous.fold ? down : up).push(sample.extra);
    previous = sample;
  }
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  const swing = mean(up) - mean(down);
  assert.ok(swing > 8, `pitch ${mean(down).toFixed(1)}° on the downstroke vs ${mean(up).toFixed(1)}° on the upstroke`);
  // …but gently: a calm floater rocks, it does not see-saw.
  assert.ok(swing < 15, `body see-saws by ${swing.toFixed(1)}° between half-strokes`);
});

// Measured: the abdomen swings ±20° in antiphase with the wings, bent down most when they are up.
test('the abdomen swings against the wings', () => {
  const flyer = makeFlyer();
  const raised = [];
  const lowered = [];
  for (const sample of fly(flyer, 1.5, { record: () => flyer.abdomenBend })) {
    (sample.fold > .35 ? raised : lowered).push(sample.extra);
  }
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  assert.ok(mean(raised) > mean(lowered) + .3, `abdomen ${mean(lowered)} rad vs ${mean(raised)} rad`);
});

// Measured: the forewings sweep forward through the downstroke and back through the upstroke.
test('the wings sweep forward on the downstroke and back on the upstroke', () => {
  const flyer = makeFlyer();
  const top = [];
  const bottom = [];
  for (const sample of fly(flyer, 1.5, { record: () => flyer.sweep })) {
    if (sample.fold > 1.1) top.push(sample.extra);
    else if (sample.fold < -.4) bottom.push(sample.extra);
  }
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  assert.ok(mean(bottom) > mean(top) + .15, `sweep ${mean(top)} at the top vs ${mean(bottom)} at the bottom`);
});

// Moving, a butterfly always beats its wings: no glides on held wings, no pauses with the
// wings held over the back.
test('flying butterflies never glide or hold their wings between beats', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const flyer = makeFlyer({ modeTime: .4 }, seed * 7 + 3);
    const samples = fly(flyer, 30, { fps: 60, random: seededRandom(seed) });
    assert.ok(samples.every(sample => sample.mode !== 'glide'), `${flyer.style} glided`);
    for (let start = 0; start + 30 <= samples.length; start += 10) {
      const folds = samples.slice(start, start + 30).map(sample => sample.fold);
      const swing = Math.max(...folds) - Math.min(...folds);
      assert.ok(swing > .5, `${flyer.style} (seed ${seed}) wings only moved ${swing.toFixed(2)} rad in half a second`);
    }
  }
});
test('a gliding butterfly keeps its wings open in a V, rocking them gently', () => {
  const flyer = makeFlyer({ mode: 'glide', modeTime: 100 });
  fly(flyer, .4);
  const held = fly(flyer, 2, { start: .4 }).map(sample => sample.fold);
  const spread = Math.max(...held) - Math.min(...held);
  const mean = held.reduce((sum, value) => sum + value, 0) / held.length;
  assert.ok(spread > .12 && spread < .3, `gliding wings move by ${spread.toFixed(2)} rad: should rock gently, not beat or freeze`);
  assert.ok(mean > .1 && mean < .7, `glide pose ${mean} rad is not an open V`);
  assert.ok(Math.min(...held) > 0, 'gliding wings stay above the body');
});

test('wings never snap, including into and out of glides and soft flutters', () => {
  const flyer = makeFlyer({ style: 'glider', poweredDuration: .9, glideDuration: .9, hoverDuration: .8, modeTime: .3 }, 31, 150);
  const samples = fly(flyer, 10, { fps: 240 });
  let switches = 0;
  for (let index = 1; index < samples.length; index++) {
    if (samples[index].mode !== samples[index - 1].mode) switches++;
    const jump = Math.abs(samples[index].fold - samples[index - 1].fold);
    assert.ok(jump < .12, `wing jumped ${jump} rad in 4 ms (${samples[index - 1].mode} → ${samples[index].mode})`);
  }
  assert.ok(switches >= 4, `only ${switches} flight mode changes in 10 s`);
  assert.ok(samples.some(sample => sample.mode === 'hover'));
});

// Measured: lift peaks mid-downstroke, thrust near the upstroke and clap.
test('the clap at the top of each stroke nudges the butterfly gently forward', () => {
  const samples = fly(makeFlyer(), 3);
  const raised = [];
  const lowered = [];
  for (let index = 1; index < samples.length; index++) {
    const step = Math.hypot(samples[index].x - samples[index - 1].x, samples[index].y - samples[index - 1].y);
    (samples[index].fold > .35 ? raised : lowered).push(step);
  }
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  const ratio = mean(raised) / mean(lowered);
  assert.ok(ratio > 1.05, `wings up ${mean(raised)} vs wings down ${mean(lowered)} px per frame`);
  assert.ok(ratio < 1.22, `the body lurches ${ratio.toFixed(2)}× faster at the clap — not a calm glide`);
});

// Seen from above: the centre of the butterfly is at least half its (perspective) wingspan
// past an edge, so none of it can be on screen.
function hidden(sample, size) {
  const half = size * (sample.extra?.scale ?? 1) * .5;
  return sample.x < -half || sample.x > 1920 + half || sample.y < -half || sample.y > 1080 + half;
}

const mean = values => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

// A bout of full flapping builds speed; a soft flutter carries the butterfly on more
// slowly; now and then a longer, faster bout.
test('flapping carries a butterfly further than a soft flutter, and some bouts are faster still', () => {
  const speeds = { powered: [], burst: [], hover: [] };
  const overall = [];
  for (let seed = 1; seed <= 12; seed++) {
    const flyer = makeFlyer({ modeTime: .5 }, seed * 7 + 1, 110);
    const samples = fly(flyer, 60, { fps: 30, random: seededRandom(seed), record: () => ({ burst: flyer.burst }) });
    const own = [];
    for (let index = 61; index < samples.length; index++) {
      const step = Math.hypot(samples[index].x - samples[index - 1].x, samples[index].y - samples[index - 1].y);
      const sample = samples[index];
      if (step > 40 || hidden(sample, 110)) continue; // out of sight, or just come back in
      const rate = step * 30 / 110;
      own.push(rate);
      if (sample.mode === 'hover') speeds.hover.push(rate);
      else if (sample.mode === 'powered') (sample.extra.burst ? speeds.burst : speeds.powered).push(rate);
    }
    overall.push(mean(own));
  }
  assert.ok(speeds.burst.length > 300, `only ${speeds.burst.length} frames of faster flapping`);
  assert.ok(speeds.hover.length > 300, `only ${speeds.hover.length} frames of soft fluttering`);
  assert.ok(mean(speeds.powered) > mean(speeds.hover) * 1.2,
    `flapping ${mean(speeds.powered).toFixed(2)} vs soft flutter ${mean(speeds.hover).toFixed(2)} wingspans/s`);
  assert.ok(mean(speeds.burst) > mean(speeds.powered) * 1.15,
    `fast bouts ${mean(speeds.burst).toFixed(2)} vs ordinary flapping ${mean(speeds.powered).toFixed(2)} wingspans/s`);
  // Still calm: on average well under a wingspan a second.
  overall.sort((a, b) => a - b);
  assert.ok(overall[0] >= .2, `slowest butterfly only covers ${overall[0].toFixed(2)} wingspans/s`);
  assert.ok(overall[6] >= .35 && overall[6] <= .8, `typical butterfly covers ${overall[6].toFixed(2)} wingspans/s`);
  assert.ok(overall[11] <= 1.1, `fastest butterfly rushes at ${overall[11].toFixed(2)} wingspans/s`);
});

// Butterflies range across the pond rather than circling one spot: they come in over an
// edge, cross the scene and fly out of the frame, then come back in somewhere else.
test('butterflies travel across the pond, leave the frame and come back in from an edge', () => {
  let exits = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const flyer = makeFlyer({ x: .5, y: .5 }, seed * 13 + 5);
    const samples = fly(flyer, 150, { fps: 30, random: seededRandom(seed), extra: { layered: true }, record: () => ({ scale: flyer.layerScale }) });
    const seen = samples.filter(sample => !hidden(sample, flyer.size));
    const xs = seen.map(sample => sample.x);
    const ys = seen.map(sample => sample.y);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 1920 * .5, `seed ${seed} stayed within ${(Math.max(...xs) - Math.min(...xs)).toFixed(0)}px side to side`);
    assert.ok(Math.max(...ys) - Math.min(...ys) > 1080 * .4, `seed ${seed} stayed within ${(Math.max(...ys) - Math.min(...ys)).toFixed(0)}px up and down`);
    let own = 0;
    for (let index = 1; index < samples.length; index++) {
      const before = samples[index - 1];
      const after = samples[index];
      if (Math.hypot(after.x - before.x, after.y - before.y) <= 40) continue;
      // It only ever moves to its new edge while it is out of sight…
      assert.ok(hidden(before, flyer.size) && hidden(after, flyer.size),
        `seed ${seed} jumped from ${before.x.toFixed(0)},${before.y.toFixed(0)} to ${after.x.toFixed(0)},${after.y.toFixed(0)} in view`);
      // …and soon flies back into view.
      const back = samples.slice(index, index + 20 * 30).some(sample => !hidden(sample, flyer.size));
      if (index + 20 * 30 < samples.length) assert.ok(back, `seed ${seed} never came back after leaving at ${(index / 30).toFixed(1)}s`);
      own++;
    }
    assert.ok(own >= 1, `seed ${seed} never left the frame in 150 s`);
    exits += own;
  }
  assert.ok(exits >= 9, `only ${exits} exits in 15 minutes of flight`);
});

// Seen from above, height over the pond shows as size: butterflies rise towards the viewer
// and grow, sink back down towards the water and shrink — smoothly, never popping.
test('butterflies climb towards the viewer and sink away again, growing and shrinking', () => {
  const ratios = [];
  let smallest = Infinity;
  let largest = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const flyer = makeFlyer({ x: .5, y: .5 }, seed * 17 + 3);
    const samples = fly(flyer, 150, { fps: 30, random: seededRandom(seed + 40), extra: { layered: true }, record: () => ({ scale: flyer.layerScale, layer: flyer.layerOffset }) });
    let rising = 0;
    let sinking = 0;
    const scales = [];
    for (let index = 60; index < samples.length; index++) {
      const before = samples[index - 1];
      const after = samples[index];
      if (Math.hypot(after.x - before.x, after.y - before.y) > 40) continue;
      const change = (after.extra.layer - before.extra.layer) * 30;
      // Calm: never more than about a quarter of its size in a second.
      const grow = Math.log(after.extra.scale / before.extra.scale) * 30;
      assert.ok(Math.abs(grow) < .22, `seed ${seed} changed size by ${(grow * 100).toFixed(0)}% a second`);
      if (change > .004) rising++;
      if (change < -.004) sinking++;
      if (!hidden(after, flyer.size)) scales.push(after.extra.scale);
    }
    assert.ok(rising > 150 && sinking > 150, `seed ${seed}: ${rising} frames rising, ${sinking} sinking`);
    ratios.push(Math.max(...scales) / Math.min(...scales));
    smallest = Math.min(smallest, ...scales);
    largest = Math.max(largest, ...scales);
  }
  ratios.sort((a, b) => a - b);
  assert.ok(ratios[3] > 1.6, `a typical butterfly only changes size ${ratios[3].toFixed(2)}×`);
  assert.ok(smallest < .6 && largest > 1.2, `sizes only range ${smallest.toFixed(2)}–${largest.toFixed(2)}×`);
});

// Erratic flight bobs up and down about as often as it swerves: no long stretches at one
// height, so the size keeps visibly changing as it flies, not just now and then.
test('height keeps changing as often as the direction does', () => {
  let flips = 0;
  let turns = 0;
  let windows = 0;
  let changing = 0;
  let seconds = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const flyer = makeFlyer({ x: .5, y: .5 }, seed * 29 + 1);
    const samples = fly(flyer, 120, { fps: 30, random: seededRandom(seed + 70), extra: { layered: true }, record: () => ({ scale: flyer.layerScale, rate: flyer.layerVelocity, heading: flyer.heading }) });
    let climbing = 0;
    let turning = 0;
    for (let index = 150; index < samples.length; index++) {
      const { rate, heading, scale } = samples[index].extra;
      const way = Math.abs(rate) > .01 ? Math.sign(rate) : 0;
      if (way && climbing && way !== climbing) flips++;
      if (way) climbing = way;
      const turn = angleDelta(samples[index - 1].extra.heading, heading) * 30;
      const side = Math.abs(turn) > .08 ? Math.sign(turn) : 0;
      if (side && turning && side !== turning) turns++;
      if (side) turning = side;
      if (index % 30 === 0) {
        windows++;
        if (Math.abs(Math.log(scale / samples[index - 30].extra.scale)) > .05) changing++;
      }
    }
    seconds += (samples.length - 150) / 30;
  }
  const perMinute = flips / seconds * 60;
  assert.ok(perMinute > 8, `height only turned between climbing and sinking ${perMinute.toFixed(1)} times a minute`);
  assert.ok(flips > turns * .35, `${flips} climb/dip reversals vs ${turns} turn reversals`);
  assert.ok(changing / windows > .3, `size changed visibly in only ${(changing / windows * 100).toFixed(0)}% of seconds`);
});

// Real tracks are a correlated random walk: the direction persists but the turning keeps
// changing irregularly — straight stretches, long bends both ways, the odd loop.
test('flight paths wander irregularly instead of repeating the same curve', () => {
  // Two butterflies of every flight style.
  const flown = new Map();
  const spreads = [];
  const allFlips = [];
  const done = () => flown.size === 4 && [...flown.values()].every(count => count >= 2);
  for (let seed = 1; seed < 500 && !done(); seed++) {
    const flyer = makeFlyer({ x: .5, y: .5 }, seed * 7907 + 11);
    if ((flown.get(flyer.style) || 0) >= 2) continue;
    flown.set(flyer.style, (flown.get(flyer.style) || 0) + 1);
    const samples = fly(flyer, 60, { fps: 30, random: seededRandom(seed + 70) });
    const rates = [];
    for (let index = 15; index < samples.length; index += 15) {
      const before = samples[index - 15];
      const after = samples[index];
      if (hidden(before, flyer.size) || hidden(after, flyer.size) || Math.hypot(after.x - before.x, after.y - before.y) > 200) {
        rates.push(null); // out of sight, or coming back in elsewhere
        continue;
      }
      rates.push(angleDelta(before.angle, after.angle) / .5);
    }
    // It never keeps circling round one spot: at most about one loop in any 20 s.
    for (let start = 0; start + 40 <= rates.length; start++) {
      const window = rates.slice(start, start + 40);
      if (window.includes(null)) continue;
      const looped = Math.abs(window.reduce((sum, rate) => sum + rate * .5, 0));
      assert.ok(looped < Math.PI * 2.2, `${flyer.style} (seed ${seed}) circled ${(looped / Math.PI / 2).toFixed(1)} times in 20 s`);
    }
    // Long bends one way and the other, of differing tightness, with straighter stretches.
    const seen = rates.filter(rate => rate !== null);
    let flips = 0;
    let turning = 0;
    for (const rate of seen) {
      if (Math.abs(rate) < .05) continue;
      if (turning && Math.sign(rate) !== turning) flips++;
      turning = Math.sign(rate);
    }
    const spread = Math.sqrt(mean(seen.map(rate => rate * rate)) - mean(seen) ** 2);
    assert.ok(flips >= 2, `${flyer.style} (seed ${seed}) only switched turning direction ${flips} times in a minute`);
    allFlips.push(flips);
    // (Darters, and gliders in long glides, hold the steadiest lines, but never uniform ones.)
    assert.ok(spread > .035, `${flyer.style} (seed ${seed}) turns almost uniformly (spread ${spread.toFixed(3)} rad/s)`);
    spreads.push(spread);
    assert.ok(seen.filter(rate => Math.abs(rate) < .05).length >= 4, `${flyer.style} (seed ${seed}) never flies straight`);
  }
  assert.ok(done(), 'two butterflies of every style were flown');
  assert.ok(mean(allFlips) >= 4, `turning direction changes only ${mean(allFlips).toFixed(1)} times a minute on average`);
  assert.ok(mean(spreads) > .08, `turning barely varies (mean spread ${mean(spreads).toFixed(3)} rad/s)`);
});

function turnRates(flyer, random) {
  const samples = fly(flyer, 6, { random });
  const rates = [];
  for (let index = 12; index < samples.length; index += 12) {
    rates.push(angleDelta(samples[index - 12].angle, samples[index].angle) / .1);
  }
  return rates;
}

// Calm flight: long, lazy curves — no darting, no beat-by-beat zig-zag.
test('flight paths follow smooth, sweeping curves', () => {
  const measured = new Set();
  for (let seed = 1; measured.size < 4 && seed < 500; seed++) {
    const flyer = makeFlyer({ x: .5, y: .5 }, seed * 7919 + 101);
    if (measured.has(flyer.style)) continue;
    measured.add(flyer.style);
    const rates = turnRates(flyer, seededRandom(seed * 7));
    const fastest = Math.max(...rates.map(Math.abs));
    let change = 0;
    for (let index = 1; index < rates.length; index++) change = Math.max(change, Math.abs(rates[index] - rates[index - 1]));
    assert.ok(fastest < .7, `${flyer.style} turns at up to ${fastest.toFixed(2)} rad/s`);
    assert.ok(change < .2, `${flyer.style} turn rate jumps by ${change.toFixed(2)} rad/s in a tenth of a second`);
  }
  assert.equal(measured.size, 4, 'every flight style was measured');
});

// Not one continuous flap: full flapping alternates with a softer flutter through a smaller arc.
test('full flapping alternates with a softer, smaller flutter', () => {
  const picked = new Map();
  for (let seed = 1; seed < 500 && [...picked.values()].filter(list => list.length >= 4).length < 4; seed++) {
    const flyer = makeFlyer({ modeTime: .4 }, seed * 104729 + 7);
    const list = picked.get(flyer.style) || [];
    if (list.length < 4) picked.set(flyer.style, [...list, flyer]);
  }
  let soft = 0;
  let total = 0;
  const arcs = { powered: [], hover: [] };
  [...picked.values()].flat().forEach((flyer, index) => {
    const samples = fly(flyer, 30, { fps: 60, random: seededRandom(index + 1) });
    for (const sample of samples) {
      total++;
      if (sample.mode === 'hover') soft++;
    }
    // The arc of each half-second window spent wholly in one mode.
    for (let start = 0; start + 30 <= samples.length; start += 30) {
      const window = samples.slice(start, start + 30);
      if (!window.every(sample => sample.mode === window[0].mode) || !arcs[window[0].mode]) continue;
      const folds = window.map(sample => sample.fold);
      arcs[window[0].mode].push(Math.max(...folds) - Math.min(...folds));
    }
  });
  assert.equal(picked.size, 4, 'every flight style was flown');
  assert.ok(soft / total > .25 && soft / total < .65, `${(soft / total * 100).toFixed(0)}% of the time in a soft flutter`);
  assert.ok(mean(arcs.hover) < mean(arcs.powered) * .85, `soft flutter arc ${mean(arcs.hover).toFixed(2)} vs full ${mean(arcs.powered).toFixed(2)} rad`);
});
test('butterflies are always seen from above, never rolled onto their side', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const flyer = makeFlyer({ sideViewer: 1 }, seed);
    for (const sample of fly(flyer, 2, { fps: 60, extra: { layered: true } })) {
      assert.ok(Math.abs(sample.bank) < 1, `rolled ${sample.bank} rad onto its side`);
    }
  }
});

test('butterflies sink while gliding and climb while flapping', () => {
  const glider = makeFlyer({ mode: 'glide', depth: 0, cruiseDepth: 0, depthRange: 0 });
  const flapper = makeFlyer({ mode: 'powered', depth: 0, cruiseDepth: 0, depthRange: 0 });
  const climb = { glider: 0, flapper: 0 };
  fly(glider, 3, { record: () => { climb.glider = Math.max(climb.glider, Math.abs(glider.depthVelocity)); } });
  fly(flapper, 3, { record: () => { climb.flapper = Math.max(climb.flapper, Math.abs(flapper.depthVelocity)); } });
  assert.ok(glider.depth < -15, `glider only sank to ${glider.depth}`);
  assert.ok(flapper.depth > 10, `flapper only climbed to ${flapper.depth}`);
  // …slowly: a calm butterfly drifts up and down, it does not bob.
  assert.ok(Math.max(climb.glider, climb.flapper) < 20, `height changes at ${Math.max(climb.glider, climb.flapper).toFixed(0)} px/s`);
});

test('reduced motion freezes flight and holds stationary open wings', () => {
  const flyer = makeFlyer({ ix: .1, iy: -.1, wingPhase: 1 });
  const before = [flyer.x, flyer.y, flyer.depth, flyer.wingPhase];

  advanceFlyer(flyer, [flyer], frame({ reducedMotion: true }));
  const pose = [flyer.leftFold, flyer.rightFold];
  advanceFlyer(flyer, [flyer], frame({ reducedMotion: true, seconds: .5, time: 600 }));

  assert.deepEqual([flyer.x, flyer.y, flyer.depth, flyer.wingPhase], before);
  assert.deepEqual([flyer.leftFold, flyer.rightFold], pose);
  assert.equal(flyer.leftFold, flyer.rightFold);
  assert.ok(flyer.leftFold >= 0 && flyer.leftFold < .4);
  assert.equal(flyer.renderedBob, 0);
});

test('dragging freezes autonomous translation while wings stay excited', () => {
  const flyer = makeFlyer({ dragging: true, ix: .1, iy: -.1, exciteUntil: 1000, wingPhase: 1 });
  const before = [flyer.x, flyer.y, flyer.depth, flyer.wingPhase];

  advanceFlyer(flyer, [flyer], frame());

  assert.deepEqual([flyer.x, flyer.y, flyer.depth], before.slice(0, 3));
  assert.ok(flyer.wingPhase > before[3]);
});

test('coincident butterflies separate without zero-distance numerical errors', () => {
  const first = makeFlyer({ id: 'a' });
  const second = makeFlyer({ id: 'b' });
  const flyers = [first, second];

  advanceFlyer(first, flyers, frame());
  advanceFlyer(second, flyers, frame());

  assert.notDeepEqual([first.vx, first.vy], [second.vx, second.vy]);
  for (const flyer of flyers) {
    assert.ok(Number.isFinite(flyer.vx));
    assert.ok(Number.isFinite(flyer.vy));
  }
});

test('hovering covers less distance than powered flight', () => {
  const powered = makeFlyer();
  const hoverer = makeFlyer({ mode: 'hover' });

  const path = samples => samples.reduce((sum, sample, index) => index ? sum + Math.hypot(sample.x - samples[index - 1].x, sample.y - samples[index - 1].y) : 0, 0);
  assert.ok(path(fly(hoverer, 1)) < path(fly(powered, 1)));
});

test('extreme positions, depth, and impulses recover to finite safe bounds', () => {
  const flyer = makeFlyer({ x: 2, y: -1, depth: 1000, depthVelocity: 500, ix: 10, iy: -10, vx: 500, vy: -500 });

  advanceFlyer(flyer, [flyer], frame());

  // Brought back to just outside an edge, ready to fly in again.
  assert.ok(flyer.x >= -.6 && flyer.x <= 1.6);
  assert.ok(flyer.y >= -.6 && flyer.y <= 1.6);
  assert.ok(flyer.depth >= -150 && flyer.depth <= 150);
  assert.ok(Math.abs(flyer.ix) <= .15);
  assert.ok(Math.abs(flyer.iy) <= .15);
  for (const value of Object.values(flyer)) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value));
  }
});

test('different personalities diverge in path, wing timing, and orientation', () => {
  const first = makeFlyer({}, 11);
  const second = makeFlyer({}, 12);

  fly(first, .3);
  fly(second, .3);

  assert.notDeepEqual([first.x, first.y], [second.x, second.y]);
  assert.notEqual(first.wingPhase, second.wingPhase);
  assert.notDeepEqual(
    [first.renderedPitch, first.renderedBank],
    [second.renderedPitch, second.renderedBank]
  );
});

test('mixed personalities transition independently and stay near the screen over 20 seconds', () => {
  const styles = ['wanderer', 'glider', 'flutterer', 'darter'];
  const flyers = styles.flatMap((style, styleIndex) => [1, 2].map(copy => makeFlyer({
    id: `${style}-${copy}`,
    style,
    x: .2 + styleIndex * .18,
    y: .3 + copy * .2,
    modeTime: .5 + copy * .3
  }, 100 + styleIndex * 10 + copy)));
  const transitions = new Map(flyers.map(flyer => [flyer.id, []]));
  const previousModes = new Map(flyers.map(flyer => [flyer.id, flyer.mode]));
  const random = seededRandom(9);

  for (let frameIndex = 0; frameIndex < 1200; frameIndex++) {
    const seconds = frameIndex / 60;
    for (const flyer of flyers) {
      advanceFlyer(flyer, flyers, { seconds, elapsed: 1 / 60, width: 1000, height: 800, visualScale: 1, reducedMotion: false, time: seconds * 1000, layered: true, random });
      if (previousModes.get(flyer.id) !== flyer.mode) {
        transitions.get(flyer.id).push(frameIndex);
        previousModes.set(flyer.id, flyer.mode);
      }
      assert.ok(flyer.modeTime > 0 || flyer.glideQueued, `${flyer.id} timer must reset positively`);
      assert.ok(flyer.x >= -.6 && flyer.x <= 1.6, `${flyer.id} strayed far from the screen to x=${flyer.x}`);
      assert.ok(flyer.y >= -.6 && flyer.y <= 1.6, `${flyer.id} strayed far from the screen to y=${flyer.y}`);
      assert.ok(flyer.depth >= -150 && flyer.depth <= 150);
      for (const value of Object.values(flyer)) {
        if (typeof value === 'number') assert.ok(Number.isFinite(value), `${flyer.id} produced a non-finite value`);
      }
    }
  }

  for (const style of styles) {
    const first = transitions.get(`${style}-1`);
    const second = transitions.get(`${style}-2`);
    assert.ok(first.length > 0 && second.length > 0, `${style} must change modes`);
    assert.notDeepEqual(first, second, `${style} copies must not switch in lockstep`);
  }
});

test('nearby butterflies sometimes circle each other slowly, then drift apart', () => {
  const random = seededRandom(5);
  const first = makeFlyer({ id: 'a', x: .5, y: .5, layerOffset: -.2 }, 21);
  const second = makeFlyer({ id: 'b', x: .53, y: .5, layerOffset: -.2 }, 22);
  const flyers = [first, second];
  const chases = { nextAt: 0 };
  const dt = 1 / 60;
  let now = 0;
  const at = () => frame({ seconds: now, elapsed: dt, time: now * 1000, width: 1920, height: 1080, layered: true, random });
  const step = () => {
    now += dt;
    updateChases(flyers, at(), chases);
    for (const flyer of flyers) advanceFlyer(flyer, flyers, at());
  };
  const bearing = () => Math.atan2((second.y - first.y) * 1080, (second.x - first.x) * 1920);
  const distance = () => Math.hypot((second.x - first.x) * 1920, (second.y - first.y) * 1080);

  updateChases(flyers, at(), chases);
  assert.ok(first.chase && first.chase === second.chase, 'the pair starts a chase');

  let turned = 0;
  let previous = bearing();
  let farthest = 0;
  for (let index = 0; index < 180; index++) {
    step();
    turned += angleDelta(previous, bearing());
    previous = bearing();
    farthest = Math.max(farthest, distance());
  }
  // A slow courtship dance: roughly one turn every 5–11 seconds, not a whirl.
  assert.ok(Math.abs(turned) > 1.6, `the pair only circled ${turned} rad in 3 s`);
  assert.ok(Math.abs(turned) < 3.8, `the pair whirled ${turned} rad in 3 s`);
  assert.ok(farthest < 360, `the pair drifted ${farthest}px apart while circling`);

  for (let index = 0; index < 900 && (first.chase || second.chase); index++) step();
  assert.ok(!first.chase && !second.chase, 'the chase ends');
  const parted = distance();
  for (let index = 0; index < 180; index++) step();
  assert.ok(distance() > parted * 1.5, `the pair stayed together (${parted} → ${distance()}px)`);
});

// A crowded pond: 40 butterflies of mixed sizes in one depth band, with pairs circling.
function flyCrowd(seconds, onFrame) {
  const random = seededRandom(12);
  const flyers = Array.from({ length: 40 }, (_, index) => makeFlyer({
    id: `crowd-${index}`,
    x: .3 + (index % 8) * .055,
    y: .3 + Math.floor(index / 8) * .1,
    angle: index * 2.4,
    heading: index * 2.4,
    layerOffset: -.2,
    modeTime: .5 + (index % 5) * .4
  }, 300 + index, 90 + (index % 4) * 20));
  const chases = { nextAt: 0, max: 3 };
  const dt = 1 / 60;
  for (let index = 1; index <= Math.round(seconds / dt); index++) {
    const now = index * dt;
    const at = frame({ seconds: now, elapsed: dt, time: now * 1000, width: 1920, height: 1080, layered: true, random });
    updateChases(flyers, at, chases);
    const before = flyers.map(flyer => ({ angle: flyer.angle, x: flyer.x, y: flyer.y }));
    for (const flyer of flyers) advanceFlyer(flyer, flyers, at);
    if (now >= 2) onFrame(flyers, before, at, dt);
  }
}

// On screen, and not just come back in from another edge.
const inView = (flyer, before) => flyer.x > 0 && flyer.x < 1 && flyer.y > 0 && flyer.y < 1
  && (!before || Math.hypot((flyer.x - before.x) * 1920, (flyer.y - before.y) * 1080) < 40);

const percentile = (values, share) => [...values].sort((a, b) => a - b)[Math.floor(share * (values.length - 1))];

// In a crowd neighbours nudge each other and pairs circle, but at this slow pace a small
// sideways nudge must not swing the body round: bodies turn slowly, always.
test('in a crowd and in courtship circles, bodies never whip round', () => {
  let fastest = 0;
  let chased = 0;
  flyCrowd(20, (flyers, before, at, dt) => flyers.forEach((flyer, which) => {
    if (at.time < flyer.exciteUntil || !inView(flyer, before[which])) return;
    if (flyer.chase) chased++;
    fastest = Math.max(fastest, Math.abs(angleDelta(before[which].angle, flyer.angle)) / dt);
  }));
  assert.ok(chased > 0, 'no pair circled during the run');
  assert.ok(fastest < 1.7, `a body spun round at ${fastest.toFixed(2)} rad/s`);
});

// Real butterflies veer away from each other; they are not shoved sideways or backwards.
test('crowded butterflies steer round each other instead of being shoved aside', () => {
  const slips = [];
  let close = 0;
  let pairs = 0;
  flyCrowd(20, (flyers, before, at) => {
    for (const [which, flyer] of flyers.entries()) {
      if (flyer.chase || at.time < flyer.exciteUntil || Math.hypot(flyer.vx, flyer.vy) < 5 || !inView(flyer, before[which])) continue;
      slips.push(Math.abs(angleDelta(flyer.angle, Math.atan2(flyer.vy, flyer.vx))));
    }
    for (let a = 0; a < flyers.length; a++) {
      for (let b = a + 1; b < flyers.length; b++) {
        const first = flyers[a];
        const second = flyers[b];
        if (first.chase && first.chase === second.chase) continue;
        // One climbing over or dipping under the other crosses its height on purpose.
        if (first.pass?.other === second || second.pass?.other === first) continue;
        // Only butterflies at about the same height can touch; one passing high over
        // another is just seen across it.
        if (!inView(first) || !inView(second) || Math.abs(first.layerOffset - second.layerOffset) > DEPTH_NEAR) continue;
        pairs++;
        const reach = (first.size * first.layerScale + second.size * second.layerScale) / 2;
        if (Math.hypot((first.x - second.x) * 1920, (first.y - second.y) * 1080) < reach * .9) close++;
      }
    }
  });
  const slip = percentile(slips, .99) * 180 / Math.PI;
  assert.ok(slip < 45, `1% of the time a body points ${slip.toFixed(0)}° away from where it is flying`);
  assert.ok(close / pairs < .004, `${(close / pairs * 100).toFixed(2)}% of pairs overlap`);
});

// Seen from above, one butterfly flying across another goes beneath it or comes up over
// it: while their pictures overlap, which one is on top changes.
test('butterflies pass over and under each other, swapping which is on top', () => {
  const onTop = new Map();
  let swaps = 0;
  let passing = 0;
  let fastest = 0;
  flyRestingPond(120, (flyers, before, at, dt) => {
    // However it climbs or dips, a passing butterfly grows and shrinks smoothly.
    for (const flyer of flyers) {
      if (flyer.pass && Number.isFinite(flyer.lastScale)) fastest = Math.max(fastest, Math.abs(Math.log(flyer.layerScale / flyer.lastScale)) / dt);
      flyer.lastScale = flyer.layerScale;
    }
    for (let a = 0; a < flyers.length; a++) {
      for (let b = a + 1; b < flyers.length; b++) {
        const first = flyers[a];
        const second = flyers[b];
        const key = a * 100 + b;
        const reach = (first.size * first.layerScale + second.size * second.layerScale) / 2;
        const apart = Math.hypot((first.x - second.x) * 1920, (first.y - second.y) * 1080);
        if (first.perch || second.perch || apart > reach * .7) {
          onTop.delete(key);
          continue;
        }
        const top = Math.sign(first.layerOffset - second.layerOffset);
        if (onTop.has(key) && onTop.get(key) !== top) {
          swaps++;
          if (first.pass?.other === second || second.pass?.other === first) passing++;
        }
        onTop.set(key, top);
      }
    }
  });
  assert.ok(swaps >= 15, `only ${swaps} times in 2 minutes did one go over or under another`);
  assert.ok(passing > swaps * .6, `only ${passing} of ${swaps} swaps came from a pass`);
  assert.ok(fastest < .3, `a pass changed a butterfly's size by ${(fastest * 100).toFixed(0)}% a second`);
});

test('a chase never starts for a dragged or landing butterfly', () => {
  const random = seededRandom(6);
  const held = makeFlyer({ id: 'held', dragging: true, layerOffset: -.2 }, 23);
  const landing = makeFlyer({ id: 'landing', x: .52, landing: { done: false }, layerOffset: -.2 }, 24);
  const free = makeFlyer({ id: 'free', x: .51, layerOffset: -.2 }, 25);
  updateChases([held, landing, free], frame({ time: 0, width: 1920, height: 1080, layered: true, random }), { nextAt: 0 });
  assert.ok(!held.chase && !landing.chase && !free.chase);
});

test('scatter uses visible gallery origins and clears interaction residue', () => {
  const flyer = makeFlyer({ id: 'visible', dragging: true, ix: .1, iy: -.1 });

  scatterFlyers([flyer], { visible: { x: .2, y: .3, size: 145 } }, 1000);

  assert.equal(flyer.x, .2);
  assert.equal(flyer.y, .3);
  assert.equal(flyer.size, 145);
  assert.equal(flyer.dragging, false);
  assert.equal(flyer.ix, 0);
  assert.equal(flyer.iy, 0);
});

test('scatter places missing origins deterministically in safe bounds', () => {
  const missing = makeFlyer({ id: 'missing' });
  const repeatedMissing = makeFlyer({ id: 'missing' });

  scatterFlyers([missing], {}, 1000);
  scatterFlyers([repeatedMissing], {}, 1000);

  assert.ok(missing.x >= .08 && missing.x <= .92);
  assert.ok(missing.y >= .08 && missing.y <= .92);
  assert.equal(missing.x, repeatedMissing.x);
  assert.equal(missing.y, repeatedMissing.y);
});

test('scatter sends butterflies whose tiles are scrolled off-screen in from that edge', () => {
  const right = makeFlyer({ id: 'right' });
  const left = makeFlyer({ id: 'left' });
  scatterFlyers([right, left], { right: { x: 1.4, y: .5, size: 100 }, left: { x: -.3, y: .5, size: 100 } }, 1000);

  assert.equal(right.x, 1.04);
  assert.ok(right.vx < 0, 'heads into the screen from the right');
  assert.equal(left.x, -.04);
  assert.ok(left.vx > 0, 'heads into the screen from the left');
  for (const flyer of [right, left]) assert.ok(flyer.y >= .08 && flyer.y <= .92);
});

test('a swipe still brings off-screen gallery butterflies in from their own edge', () => {
  const right = makeFlyer({ id: 'right' });
  const left = makeFlyer({ id: 'left' });
  scatterFlyers([right, left], {
    right: { x: 1.4, y: .5, size: 100 },
    left: { x: -.3, y: .5, size: 100 }
  }, 1000, false, { x0: .2, y0: .5, x1: .3, y1: .5 });
  assert.ok(right.vx < 0, 'the right tile enters from the right');
  assert.ok(left.vx > 0, 'the left tile enters from the left');
  assert.equal(right.swipeAt, 0);
  assert.equal(left.swipeAt, 0);
});

test('scatter starts bounded excited flight with finite state', () => {
  const first = makeFlyer({ id: 'first' });
  const second = makeFlyer({ id: 'second' });

  scatterFlyers([first, second], {}, 1000);

  for (const flyer of [first, second]) {
    assert.ok(Math.hypot(flyer.vx, flyer.vy) > 0);
    assert.ok(Math.hypot(flyer.vx, flyer.vy) <= flyer.maxSpeed);
    assert.ok(flyer.exciteUntil > 1000);
    for (const key of ['x', 'y', 'vx', 'vy', 'angle', 'heading']) assert.ok(Number.isFinite(flyer[key]), `${key} must be finite`);
  }
  assert.notDeepEqual([first.vx, first.vy], [second.vx, second.vy]);
});

test('a gallery swipe launches butterflies along the hand path at varied times and speeds', () => {
  const origins = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`swipe-${index}`, {
    x: .15 + index * .06, y: .5, size: 90
  }]));
  const swipe = { x0: .1, y0: .5, x1: .18, y1: .5 };
  const right = Array.from({ length: 12 }, (_, index) => makeFlyer({ id: `swipe-${index}` }));
  const left = Array.from({ length: 12 }, (_, index) => makeFlyer({ id: `swipe-${index}` }));

  scatterFlyers(right, origins, 1000, false, swipe);
  scatterFlyers(left, origins, 1000, false, { ...swipe, x0: .9, x1: .82 });

  assert.ok(right.every(flyer => flyer.vx > 0), 'left-to-right swipe pushes right');
  assert.ok(left.every(flyer => flyer.vx < 0), 'right-to-left swipe pushes left');
  assert.ok(right.at(-1).swipeAt - right[0].swipeAt > 150, 'the reaction continues across the arrangement after a short swipe');
  assert.ok(left[0].swipeAt - left.at(-1).swipeAt > 150, 'a reverse swipe clears the arrangement in reverse order');
  assert.ok(new Set(right.map(flyer => Math.round(flyer.vx))).size > 4, 'butterflies leave at different speeds');
  assert.ok(right.some(flyer => flyer.swipeKick > 25), 'some make a sharper initial escape');
});

test('a butterfly waits for the passing swipe, then jerks in its direction', () => {
  const flyer = makeFlyer({ id: 'late' });
  scatterFlyers([flyer], { late: { x: .65, y: .5, size: 90 } }, 1000, false,
    { x0: .1, y0: .5, x1: .9, y1: .5 });
  const startX = flyer.x;
  advanceFlyer(flyer, [flyer], frame({ time: flyer.swipeAt - 1 }));
  assert.equal(flyer.x, startX);
  advanceFlyer(flyer, [flyer], frame({ time: flyer.swipeAt + 1 }));
  assert.ok(flyer.x > startX + .005, 'the first movement is immediately visible');
});

test('a swipe started inside the grid sends a fast, ordered front across both sides', () => {
  for (const direction of [1, -1]) {
    const flyers = [.1, .25, .4, .55, .7, .85].map((x, index) => makeFlyer({ id: `front-${index}`, x }));
    const origins = Object.fromEntries(flyers.map(flyer => [flyer.id, { x: flyer.x, y: .5, size: 90 }]));
    const swipe = { x0: .5, y0: .5, x1: .5 + direction * .07, y1: .5, width: 1920, height: 1080 };
    scatterFlyers(flyers, origins, 1000, false, swipe);
    const ordered = direction > 0 ? flyers : flyers.toReversed();
    const launchTimes = ordered.map(flyer => flyer.swipeAt);

    for (let index = 1; index < launchTimes.length; index++) {
      assert.ok(launchTimes[index] - launchTimes[index - 1] > 40, 'each group takes its turn');
    }

    const first = ordered[0];
    const start = first.x;
    const random = seededRandom(17);
    for (let time = first.swipeAt; time < launchTimes[0] + 110; time += 1000 / 60) {
      advanceFlyer(first, flyers, frame({ time, seconds: time / 1000, elapsed: 1 / 60, width: 1920, height: 1080, random }));
    }
    assert.ok((first.x - start) * direction * 1920 > 60, 'the leading butterfly darts visibly in the swipe direction');
  }
});

test('the fastest swipe responders can leave the screen', () => {
  const flyers = Array.from({ length: 20 }, (_, index) => makeFlyer({ id: `escape-${index}` }));
  const origins = Object.fromEntries(flyers.map((flyer, index) => [flyer.id, {
    x: .74 + index * .01, y: .5, size: 90
  }]));
  scatterFlyers(flyers, origins, 1000, false, { x0: .1, y0: .5, x1: .9, y1: .5, width: 1920, height: 1080 });
  let furthest = 0;
  for (let step = 0; step < 120; step++) {
    const time = 1000 + step * 1000 / 60;
    for (const flyer of flyers) {
      advanceFlyer(flyer, flyers, frame({ time, seconds: time / 1000, elapsed: 1 / 60,
        width: 1920, height: 1080, random: seededRandom(12) }));
      furthest = Math.max(furthest, flyer.x);
    }
  }
  assert.ok(furthest > 1.05, `fastest flyer only reached ${furthest.toFixed(2)} of the screen`);
});

test('a delayed render frame still shows the first sideways dart', () => {
  const flyer = makeFlyer({ id: 'late-frame' });
  scatterFlyers([flyer], { [flyer.id]: { x: .5, y: .5, size: 95 } }, 1000, false,
    { x0: .7, y0: .5, x1: .5, y1: .5 });
  advanceFlyer(flyer, [flyer], frame({ time: 2500, elapsed: 1 / 60 }));
  assert.ok(flyer.x < .48);
  assert.ok(Math.abs(flyer.vy) < Math.abs(flyer.vx) * .1);
});

test('a butterfly can bend its escape path while continuing along the swipe', () => {
  const flyer = makeFlyer({ id: 'curving' });
  scatterFlyers([flyer], { curving: { x: .2, y: .5, size: 90 } }, 1000, false,
    { x0: .1, y0: .5, x1: .8, y1: .5, width: 1920, height: 1080 });
  const start = flyer.swipeAt;
  const initialHeading = flyer.heading;
  const random = seededRandom(5);
  for (let age = 0; age < 300; age += 1000 / 60) {
    advanceFlyer(flyer, [flyer], frame({ time: start + age, elapsed: 1 / 60, width: 1920, height: 1080, random }));
    assert.ok(flyer.vx > 0);
  }
  assert.ok(Math.abs(angleDelta(initialHeading, flyer.heading)) > .05);
});

test('a passing cursor starts a waiting butterfly and can redirect it on reversal', () => {
  const flyer = makeFlyer({ id: 'nearby' });
  scatterFlyers([flyer], { nearby: { x: .8, y: .5, size: 90 } }, 1000, false,
    { x0: .1, y0: .5, x1: .2, y1: .5 });
  const originalX = flyer.x;
  reactToSwipe(flyer, 30, 2, 1070);
  advanceFlyer(flyer, [flyer], frame({ time: 1070, elapsed: 1 / 60 }));
  assert.ok(flyer.x > originalX);
  const reachedX = flyer.x;
  reactToSwipe(flyer, -30, 1, 1110);
  advanceFlyer(flyer, [flyer], frame({ time: 1110, elapsed: 1 / 60 }));
  assert.ok(flyer.x < reachedX);
});

test('the cursor starts nearby butterflies immediately and keeps the group ahead queued', () => {
  const near = makeFlyer({ id: 'near', x: .45, y: .5 });
  const ahead = makeFlyer({ id: 'ahead', x: .65, y: .5 });
  const outside = makeFlyer({ id: 'outside', x: .45, y: .1 });
  const flyers = [near, ahead, outside];
  scatterFlyers(flyers, Object.fromEntries(flyers.map(flyer => [flyer.id, flyer])), 1000, false,
    { x0: .4, y0: .5, x1: .45, y1: .5 });
  const queued = ahead.swipeAt;
  const untouched = outside.swipeAt;
  const step = frame({ time: 1250 });
  sweepFlyers(flyers, { x: 390, y: 400 }, { x: 448, y: 400 }, step);
  assert.equal(near.swipeAt, step.time);
  assert.ok(ahead.swipeAt > queued);
  assert.equal(outside.swipeAt, untouched);
});

test('a new cursor pass makes a butterfly in free flight dart along a diagonal', () => {
  const flyer = makeFlyer({ x: .5, y: .5 });
  const step = frame({ width: 1000, height: 800, time: 1500, elapsed: 1 / 60 });
  sweepFlyers([flyer], { x: 526, y: 424 }, { x: 491, y: 394 }, step);
  advanceFlyer(flyer, [flyer], step);
  assert.ok(flyer.x < .5 && flyer.y < .5, 'the butterfly immediately follows both components of the cursor motion');
});

test('a fast hand sweep pushes nearby butterflies in its direction more than a slow sweep', () => {
  const fast = makeFlyer({ x: .5, y: .5 });
  const slow = makeFlyer({ x: .5, y: .5 });
  const far = makeFlyer({ x: .5, y: .1 });
  const step = frame({ time: 1000 });
  applyWind([fast, far], { x: 400, y: 400, time: 960 }, { x: 600, y: 400, time: 1000 }, step);
  applyWind([slow], { x: 400, y: 400, time: 750 }, { x: 600, y: 400, time: 1000 }, step);
  assert.ok(fast.windX > slow.windX * 3, `fast ${fast.windX}, slow ${slow.windX}`);
  assert.ok(fast.windX > 500, `fast sweep produces only ${fast.windX} px/s`);
  assert.equal(fast.windY, 0);
  assert.equal(far.windX, undefined);
});

test('repeated pointer samples do not amplify the same wind speed', () => {
  const flyer = makeFlyer({ x: .5, y: .5 });
  for (let i = 0; i < 10; i++) {
    applyWind([flyer], { x: 480, y: 400, time: i * 16 },
      { x: 520, y: 400, time: (i + 1) * 16 }, frame({ time: (i + 1) * 16 }));
  }
  assert.ok(flyer.windX < 1000, `sampling amplified a 2500 px/s hand speed to ${flyer.windX} px/s`);
});

test('a trailing pointer sample does not erase the strongest part of a gust', () => {
  const flyer = makeFlyer({ x: .5, y: .5 });
  applyWind([flyer], { x: 400, y: 400, time: 0 }, { x: 520, y: 400, time: 60 }, frame({ time: 60 }));
  const peak = flyer.windX;
  applyWind([flyer], { x: 600, y: 400, time: 60 }, { x: 720, y: 400, time: 120 }, frame({ time: 120 }));
  assert.ok(flyer.windX > peak * .8, `trailing sample reduced gust from ${peak} to ${flyer.windX}`);
});

test('a wind gust carries a butterfly after the hand passes, then fades', () => {
  const flyer = makeFlyer({ x: .5, y: .5, vx: 0, vy: 0 });
  const step = frame({ time: 1000, elapsed: 1 / 60, ambient: true, random: seededRandom(7) });
  applyWind([flyer], { x: 400, y: 400, time: 940 }, { x: 600, y: 400, time: 1000 }, step);
  const startingWind = flyer.windX;
  const start = flyer.x;
  for (let i = 0; i < 60; i++) {
    advanceFlyer(flyer, [flyer], step);
    step.time += 1000 / 60;
    step.seconds += 1 / 60;
  }
  assert.ok(flyer.x - start > .15, `wind carried butterfly only ${(flyer.x - start) * 1000} px`);
  assert.ok(flyer.windX < startingWind * .2, `wind kept ${flyer.windX} of ${startingWind}`);
});

test('a butterfly initially resists a gust instead of instantly matching its speed', () => {
  const flyer = makeFlyer({ x: .5, y: .5, vx: 0, vy: 0 });
  const step = frame({ time: 1000, elapsed: 1 / 60, random: seededRandom(7) });
  applyWind([flyer], { x: 400, y: 400, time: 940 }, { x: 600, y: 400, time: 1000 }, step);
  const gustSpeed = flyer.windX;
  advanceFlyer(flyer, [flyer], step);
  assert.ok(flyer.screenVx > 0 && flyer.screenVx < gustSpeed * .45,
    `initial motion ${flyer.screenVx} px/s matched the ${gustSpeed} px/s gust too easily`);
});

test('a butterfly faces into a rightward gust while still being carried right', () => {
  const flyer = makeFlyer({ x: .5, y: .5, angle: -Math.PI / 2, heading: -Math.PI / 2, vx: 0, vy: -70 });
  const step = frame({ time: 1000, seconds: 1, elapsed: 1 / 60, random: seededRandom(7) });
  applyWind([flyer], { x: 400, y: 400, time: 940 }, { x: 600, y: 400, time: 1000 }, step);
  const start = flyer.x;
  for (let i = 0; i < 30; i++) {
    advanceFlyer(flyer, [flyer], step);
    step.time += 1000 / 60;
    step.seconds += 1 / 60;
  }
  assert.ok(flyer.x > start + .04, 'the wind still carries it right');
  assert.ok(Math.cos(flyer.angle) < -.05, `body faces downwind at ${flyer.angle} radians`);
});

test('a strong gust lifts a resting butterfly into the wind', () => {
  const flyer = makeFlyer({ x: .5, y: .5, perch: {
    phase: 'rest', restStart: 0, until: 10000, closed: 1.1,
    touch: { left: 1, right: 1, sweep: 0, abdomen: 0, pitch: 0, bank: 0, depth: 0 },
    breath: { start: 0, length: 5000, depth: .2 }
  } });
  const step = frame({ time: 1000, elapsed: 1 / 60, ambient: true, layered: true, resting: true, random: seededRandom(7) });
  applyWind([flyer], { x: 600, y: 400, time: 950 }, { x: 400, y: 400, time: 1000 }, step);
  advanceFlyer(flyer, [flyer], step);
  assert.equal(flyer.perch, null);
  assert.ok(Math.cos(flyer.heading) > 0, 'it takes off facing into the leftward wind');
  for (let i = 0; i < 20; i++) {
    step.time += 1000 / 60;
    step.seconds += 1 / 60;
    advanceFlyer(flyer, [flyer], step);
  }
  assert.ok(flyer.x < .5, 'the butterfly eventually drifts with the leftward gust');
});

test('a nearby gust startles a resting butterfly while a faint gust leaves it resting', () => {
  const perch = () => ({
    phase: 'rest', restStart: 0, until: 10000, closed: 1.1,
    touch: { left: 1, right: 1, sweep: 0, abdomen: 0, pitch: 0, bank: 0, depth: 0 },
    breath: { start: 0, length: 5000, depth: .2 }
  });
  const near = makeFlyer({ x: .5, y: .59, perch: perch() });
  const faint = makeFlyer({ x: .5, y: .63, perch: perch() });
  const step = frame({ time: 1000, elapsed: 1 / 60, layered: true, resting: true, random: seededRandom(7) });
  applyWind([near, faint], { x: 400, y: 400, time: 800 }, { x: 600, y: 400, time: 1000 }, step);
  advanceFlyer(near, [near], step);
  advanceFlyer(faint, [faint], step);
  assert.equal(near.perch, null, 'nearby hand movement causes an immediate takeoff');
  assert.equal(faint.perch?.phase, 'rest', 'faint wind does not repeatedly startle resting butterflies');
});

test('touching a resting butterfly startles it without disturbing one farther away', () => {
  const near = makeFlyer({ x: .5, y: .5, perch: {
    phase: 'rest', restStart: 0, until: 10000, closed: 1.1,
    touch: { left: 1, right: 1, sweep: 0, abdomen: 0, pitch: 0, bank: 0, depth: 0 },
    breath: { start: 0, length: 5000, depth: .2 }
  } });
  const far = makeFlyer({ x: .8, y: .5, perch: { phase: 'rest' } });
  const step = frame({ time: 1000, elapsed: 1 / 60, layered: true, resting: true, random: seededRandom(7) });
  assert.equal(startleAt([near, far], { x: 480, y: 400 }, step), near);
  assert.equal(far.exciteUntil, 0);
  advanceFlyer(near, [near], step);
  assert.equal(near.perch, null, 'touch triggers takeoff on the next frame');
  assert.ok(near.vx > 0, 'it flees away from the touch');
  for (let i = 0; i < 18; i++) {
    step.time += 1000 / 60;
    step.seconds += 1 / 60;
    advanceFlyer(near, [near], step);
  }
  assert.ok((near.x - .5) * step.width > 20, 'the startle makes it visibly fly away');
});

test('an Explore butterfly eases into a fixed tilt and breathes on its tile', () => {
  const tile = makeFlyer();
  const slowTile = makeFlyer();
  const random = () => .2;
  const perch = advanceGalleryRest(tile, frame({ time: 1000, random }));
  const slowPerch = advanceGalleryRest(slowTile, frame({ time: 1000, random }));
  assert.deepEqual([tile.leftFold, tile.rightFold, tile.flatShade, tile.renderedPitch], [0, 0, 1, 0]);
  const folds = [];
  for (let i = 1; i <= 1200; i++) {
    const step = frame({ time: 1000 + i * 1000 / 60, elapsed: 1 / 60, random });
    advanceGalleryRest(tile, step, perch);
    advanceGalleryRest(slowTile, { ...step, breathingSpeed: .5 }, slowPerch);
    folds.push(tile.leftFold);
    if (i % 2 === 0) assert.ok(Math.abs(slowTile.leftFold - folds[i / 2 - 1]) < 1e-9);
    assert.deepEqual([tile.x, tile.y], [.5, .5]);
    assert.deepEqual([tile.sweep, tile.renderedBank], [0, 0]);
    if (i > 100) assert.equal(tile.renderedPitch, 14);
  }
  assert.ok(Math.max(...folds) < .8);
  assert.ok(Math.min(...folds.slice(100)) < .25);
  assert.ok(folds.slice(1).every((fold, i) => Math.abs(fold - folds[i]) < .025));
  assert.ok(folds.slice(100).some((fold, i, late) => fold < .25 && fold === late[i + 6]), 'the open pose can pause briefly');
  assert.equal(tile.flatShade, 0);
});

test('aligned butterflies have independent, irregular breathing rhythms without abrupt wing movement', () => {
  const tiles = Array.from({ length: 8 }, (_, index) => {
    const flyer = makeFlyer({ phase: 0 });
    const random = seededRandom(index + 1);
    return { flyer, random, perch: advanceGalleryRest(flyer, frame({ time: 0, random })), peaks: [], falling: false };
  });
  const spreads = [];
  const openingTimes = [];
  for (let i = 1; i <= 10800; i++) {
    const time = i * 1000 / 60;
    for (const tile of tiles) {
      const previous = tile.flyer.leftFold;
      const previousRight = tile.flyer.rightFold;
      advanceGalleryRest(tile.flyer, frame({ time, elapsed: 1 / 60, random: tile.random }), tile.perch);
      const delta = tile.flyer.leftFold - previous;
      assert.ok(Math.abs(delta) < .1, 'even the quickest breaths move smoothly between frames');
      assert.ok(Math.abs(tile.flyer.rightFold - previousRight) < .1, 'the trailing wing also stays smooth');
      if (!tile.falling && delta < 0) tile.opening = { time, fold: previous };
      if (time > 15000 && tile.falling && delta >= 0 && tile.opening.fold - tile.flyer.leftFold > .2) {
        openingTimes.push(time - tile.opening.time);
      }
      if (time > 15000 && tile.falling && delta >= 0) tile.peaks.push(time);
      tile.falling = delta < 0;
      assert.deepEqual([tile.flyer.x, tile.flyer.y], [.5, .5]);
    }
    if (time > 15000) {
      const folds = tiles.map(tile => tile.flyer.leftFold);
      spreads.push(Math.max(...folds) - Math.min(...folds));
    }
  }
  const allIntervals = [];
  for (const tile of tiles) {
    const intervals = tile.peaks.slice(1).map((peak, index) => peak - tile.peaks[index]);
    allIntervals.push(...intervals);
    assert.ok(intervals.length >= 4, 'each butterfly continues breathing');
    assert.ok(Math.max(...intervals) - Math.min(...intervals) > 1000, 'successive breaths vary visibly in timing');
  }
  assert.ok(Math.max(...allIntervals) - Math.min(...allIntervals) > 4000, 'the group has a broad range of breathing tempos');
  assert.ok(allIntervals.some(interval => interval < 4000), 'some breaths happen in quick succession');
  assert.ok(allIntervals.some(interval => interval > 14000), 'some butterflies take long irregular rests');
  assert.ok(Math.max(...openingTimes) / Math.min(...openingTimes) > 12, 'active wing movements vary more than twelvefold in pace');
  assert.ok(spreads.filter(spread => spread > .3).length > spreads.length * .7,
    'butterflies spend most of their time in visibly different wing poses');
});

test('the first dart follows a horizontal swipe and butterflies farther from the hand wait longer', () => {
  for (const sign of [-1, 1]) {
    const near = makeFlyer({ id: 'on-path', x: .5, y: .5 });
    const far = makeFlyer({ id: 'over-path', x: .5, y: .14 });
    const flyers = [near, far];
    scatterFlyers(flyers, Object.fromEntries(flyers.map(flyer => [flyer.id, flyer])), 1000, false,
      { x0: .5 - sign * .06, y0: .5, x1: .5, y1: .51 });
    assert.ok(far.swipeAt - near.swipeAt > 180);
    const step = frame({ time: 1000, elapsed: 1 / 60 });
    sweepFlyers(flyers, { x: 500 - sign * 60, y: 400 }, { x: 500, y: 409 }, step);
    advanceFlyer(near, flyers, step);
    const dx = (near.x - .5) * step.width;
    const dy = (near.y - .5) * step.height;
    assert.ok(dx * sign > 12, 'immediate sideways dart');
    assert.ok(Math.abs(dy / dx) < .12, 'a little hand wobble never turns into an upward gust');
  }
});

test('reduced-motion scatter leaves the aligned origin and then stays static', () => {
  const flyer = makeFlyer({ id: 'reduced' });
  const origin = { reduced: { x: .2, y: .3, size: 145 } };

  scatterFlyers([flyer], origin, 1000, true);

  assert.notDeepEqual([flyer.x, flyer.y], [.2, .3]);
  assert.ok(flyer.x >= .08 && flyer.x <= .92);
  assert.ok(flyer.y >= .08 && flyer.y <= .92);
  assert.equal(flyer.size, 145);
  const scatteredPosition = [flyer.x, flyer.y];
  advanceFlyer(flyer, [flyer], frame({ reducedMotion: true }));
  assert.deepEqual([flyer.x, flyer.y], scatteredPosition);
});

test('butterflies inside an avoid zone fly out of it and stay clear', () => {
  const avoid = { left: 800, right: 1200, top: 400, bottom: 700 };
  const flyer = makeFlyer({ x: 1000 / 1920, y: 520 / 1080, size: 80 });
  const others = [flyer];
  for (let step = 0; step < 240; step++) {
    advanceFlyer(flyer, others, frame({ avoid, width: 1920, height: 1080, elapsed: 1 / 60, seconds: step / 60, time: step * 1000 / 60 }));
  }
  const x = flyer.x * 1920;
  const y = flyer.y * 1080;
  const inside = x > avoid.left - 40 && x < avoid.right + 40 && y > avoid.top - 40 && y < avoid.bottom + 40;
  assert.equal(inside, false, `flyer still overlaps text at ${x.toFixed(0)},${y.toFixed(0)}`);
});

test('text clearance follows the swipe instead of the nearest vertical exit', () => {
  const flyer = makeFlyer({ x: .5, y: .5, size: 80 });
  advanceFlyer(flyer, [flyer], frame({
    avoid: { left: 300, right: 700, top: 300, bottom: 500 },
    swipeDirection: { x: 1, y: 0 },
    width: 1000, height: 800, elapsed: 1 / 60
  }));
  assert.ok(flyer.ix > 0, 'the text pushes the butterfly right with the swipe');
  assert.ok(Math.abs(flyer.iy) < flyer.ix * .1, 'the text does not blow it upward or downward');
});

// A pond where butterflies settle and rest: up to 40 of them at their own heights, spread out.
function flyRestingPond(seconds, onFrame, { fps = 30, seed = 21, extra = {}, count = 40 } = {}) {
  const random = seededRandom(seed);
  const flyers = Array.from({ length: count }, (_, index) => makeFlyer({
    id: `pond-${index}`,
    x: .1 + (index % 8) * .11,
    y: .15 + Math.floor(index / 8) * .17,
    angle: index * 2.4,
    heading: index * 2.4,
    modeTime: .5 + (index % 5) * .4
  }, 500 + index, 80 + (index % 5) * 18));
  const chases = { nextAt: 0, max: 2 };
  const dt = 1 / fps;
  for (let index = 1; index <= Math.round(seconds / dt); index++) {
    const now = index * dt;
    const more = typeof extra === 'function' ? extra(now * 1000) : extra;
    const at = frame({ seconds: now, elapsed: dt, time: now * 1000, width: 1920, height: 1080, layered: true, resting: true, random, ...more });
    updateChases(flyers, at, chases);
    const before = flyers.map(flyer => ({ x: flyer.x, y: flyer.y, perch: flyer.perch?.phase || null, fold: flyer.leftFold, angle: flyer.angle }));
    for (const flyer of flyers) advanceFlyer(flyer, flyers, at);
    onFrame(flyers, before, at, dt);
  }
  return flyers;
}

function createRoostTest() {
  const flyers = Array.from({ length: 20 }, (_, index) => makeFlyer({
    id: `roost-${index}`,
    x: .15 + index % 5 * .14,
    y: .2 + Math.floor(index / 5) * .14,
    restIn: 100
  }, 200 + index));
  const step = frame({ time: 0, elapsed: .02, seconds: 0, width: 1920, height: 1080,
    layered: true, resting: true, roosting: true, random: seededRandom(17) });
  const state = { nextAt: 0, site: 0 };
  advanceRoosts(flyers, step, state);
  const members = flyers.filter(flyer => flyer.perch?.roost);
  function advanceTo(time) {
    while (step.time < time) {
      step.time += step.elapsed * 1000;
      step.seconds = step.time / 1000;
      for (const flyer of flyers) advanceFlyer(flyer, flyers, step);
    }
  }
  return { flyers, members, step, state, advanceTo };
}

test('monarchs breathe their wings in a tight cluster, flash them in order, and burst away', () => {
  const { flyers, members, advanceTo } = createRoostTest();
  assert.ok(members.length >= 3 && members.length < flyers.length);
  advanceTo(4500);
  const breaths = members.map(() => []);
  for (let time = 4500; time <= 6100; time += 40) {
    advanceTo(time);
    members.forEach((flyer, index) => breaths[index].push([flyer.leftFold, flyer.rightFold]));
  }
  const peaks = new Set();
  for (const samples of breaths) {
    const left = samples.map(([fold]) => fold);
    const right = samples.map(([, fold]) => fold);
    for (const folds of [left, right]) {
      assert.ok(Math.min(...folds) > .8, 'resting wings stay mostly folded');
      assert.ok(Math.max(...folds) - Math.min(...folds) > .14, 'each wing visibly breathes');
    }
    peaks.add(left.indexOf(Math.min(...left)));
  }
  assert.ok(peaks.size > 1, 'resting butterflies breathe at different times');
  for (const flyer of members) {
    assert.equal(flyer.perch.phase, 'rest');
    assert.ok(Math.hypot((flyer.x - .27) * 1920, (flyer.y - .37) * 1080) < 100);
  }
  members.sort((a, b) => a.perch.roost.delay - b.perch.roost.delay);
  const [first] = members;
  const last = members.at(-1);
  const { cueAt } = first.perch.roost.group;
  advanceTo(cueAt + 155);
  assert.ok(first.leftFold < .4 && last.leftFold > .8);
  advanceTo(cueAt + 370);
  assert.equal(first.perch, null);
  assert.ok(first.burst && first.vy < 0);
  assert.equal(last.perch.phase, 'rest');
  advanceTo(cueAt + 1040);
  assert.ok(members.every(flyer => !flyer.perch));
});

test('a tap cues the roost and switching modes clears its remaining perches', () => {
  const { flyers, members, step, state, advanceTo } = createRoostTest();
  advanceTo(5700);
  const tapped = members[0];
  assert.equal(startleAt(flyers, { x: tapped.x * step.width, y: tapped.y * step.height }, step), tapped);
  assert.equal(tapped.perch.roost.group.cueAt, step.time);
  advanceTo(5750);
  assert.equal(tapped.perch, null);
  assert.ok(members.some(flyer => flyer.perch?.roost));

  step.roosting = false;
  advanceRoosts(flyers, step, state);
  advanceTo(5800);
  assert.equal(state.nextAt, 0);
  assert.ok(members.every(flyer => !flyer.perch));
});

// Butterflies spend much of their day perched; the pond should never all flap at once.
test('some butterflies rest while others fly, and who is resting keeps changing', () => {
  const shares = [];
  const started = new Map();
  const rests = [];
  const rested = new Set();
  let startled = 0;
  let calm = 0;
  flyRestingPond(240, (flyers, before, at) => {
    flyers.forEach((flyer, which) => {
      const was = before[which].perch === 'rest';
      const now = flyer.perch?.phase === 'rest';
      if (!was && now) started.set(flyer, at.time);
      if (was && !now) {
        if (started.has(flyer)) rests.push((at.time - started.get(flyer)) / 1000);
        rested.add(flyer.id);
        if (at.time < flyer.exciteUntil) startled++;
        else calm++;
      }
    });
    if (at.time >= 30000 && Math.round(at.time) % 1000 < 34) shares.push(flyers.filter(flyer => flyer.perch?.phase === 'rest').length / flyers.length);
  });
  const share = mean(shares);
  assert.ok(share > .12 && share < .45, `on average ${(share * 100).toFixed(0)}% resting`);
  assert.ok(Math.min(...shares) > 0, `at one point only ${(Math.min(...shares) * 100).toFixed(0)}% resting`);
  assert.ok(Math.max(...shares) <= .6, `at one point ${(Math.max(...shares) * 100).toFixed(0)}% resting`);
  assert.ok(rested.size >= 30, `only ${rested.size} of 40 butterflies ever rested and flew on`);
  assert.ok(rests.length >= 40, `only ${rests.length} rests in 4 minutes`);
  assert.ok(Math.min(...rests) >= 1.5 && Math.max(...rests) <= 30, `rests lasted ${Math.min(...rests).toFixed(1)}–${Math.max(...rests).toFixed(1)} s`);
  assert.ok(startled >= 5, `only ${startled} rests ended in a startle`);
  assert.ok(calm > startled, `${calm} calm take-offs vs ${startled} startles`);
});

// At rest the wings are folded back and up, opening and closing slowly, never spread flat
// and still; the body itself stays put.
test('a resting butterfly sits still with its wings folded up, slowly opening and closing', () => {
  const folds = { 0: [], 1: [] };
  const spans = { 0: [], 1: [] };
  let fastest = 0;
  let drift = 0;
  let sweep = -Infinity;
  const perRest = new Map();
  flyRestingPond(180, (flyers, before, at, dt) => flyers.forEach((flyer, which) => {
    const perch = flyer.perch;
    if (perch?.phase !== 'rest' || before[which].perch !== 'rest' || at.time - perch.restStart < 1000) return;
    drift = Math.max(drift, Math.hypot((flyer.x - before[which].x) * 1920, (flyer.y - before[which].y) * 1080));
    folds[flyer.bask].push(flyer.leftFold);
    fastest = Math.max(fastest, Math.abs(flyer.leftFold - before[which].fold) / dt);
    sweep = Math.max(sweep, flyer.sweep);
    const record = perRest.get(perch) || { flyer, low: Infinity, high: -Infinity, start: perch.restStart, end: 0 };
    record.low = Math.min(record.low, flyer.leftFold);
    record.high = Math.max(record.high, flyer.leftFold);
    record.end = at.time;
    perRest.set(perch, record);
  }));
  for (const record of perRest.values()) if (record.end - record.start > 9000) spans[record.flyer.bask].push(record.high - record.low);
  assert.equal(drift, 0, 'a resting butterfly must not drift');
  for (const bask of [0, 1]) {
    assert.ok(folds[bask].length > 500, `too few resting frames (bask ${bask})`);
    assert.ok(Math.min(...folds[bask]) > .1, `wings opened flat (${Math.min(...folds[bask]).toFixed(2)} rad)`);
    assert.ok(spans[bask].length >= 3, `too few long rests (bask ${bask})`);
    assert.ok(Math.min(...spans[bask]) > .25, `wings hardly moved in a long rest (${Math.min(...spans[bask]).toFixed(2)} rad)`);
  }
  assert.ok(mean(folds[0]) > .85, `closers hold their wings up (mean ${mean(folds[0]).toFixed(2)} rad)`);
  assert.ok(mean(folds[1]) > .45 && mean(folds[1]) < mean(folds[0]), `baskers hold a wider V (mean ${mean(folds[1]).toFixed(2)} rad)`);
  assert.ok(fastest < 1.6, `resting wings moved at ${fastest.toFixed(2)} rad/s`);
  assert.ok(sweep < 0, 'forewings are drawn back at rest');
});

test('settling down and taking off never snap the wings or jump the body', () => {
  let settles = 0;
  let takeoffs = 0;
  flyRestingPond(120, (flyers, before, at) => flyers.forEach((flyer, which) => {
    const was = before[which].perch;
    const now = flyer.perch?.phase || null;
    if (was !== 'settling' && now === 'settling') settles++;
    if (was === 'rest' && !now) takeoffs++;
    if (!was && !now) return;
    const jump = Math.abs(flyer.leftFold - before[which].fold);
    assert.ok(jump < .12, `wing jumped ${jump.toFixed(3)} rad in one frame (${was} → ${now})`);
    const moved = Math.hypot((flyer.x - before[which].x) * 1920, (flyer.y - before[which].y) * 1080);
    assert.ok(moved < 4, `moved ${moved.toFixed(1)} px in one frame (${was} → ${now})`);
    assert.ok(Math.abs(angleDelta(before[which].angle, flyer.angle)) < .03, 'body whipped round');
  }), { fps: 240, count: 16 });
  assert.ok(settles >= 10 && takeoffs >= 8, `${settles} settles, ${takeoffs} take-offs`);
});

test('a resting butterfly startles at a touch and bursts away, climbing towards the viewer', () => {
  const random = seededRandom(5);
  const flyer = makeFlyer({ x: .4, y: .5, vx: 50, restIn: .2, layerOffset: -.3, layerTarget: -.3 }, 23, 110);
  const flyers = [flyer];
  const dt = 1 / 120;
  let now = 0;
  const step = () => {
    now += dt;
    advanceFlyer(flyer, flyers, frame({ seconds: now, elapsed: dt, time: now * 1000, width: 1920, height: 1080, layered: true, resting: true, random }));
  };
  while (flyer.perch?.phase !== 'rest' && now < 20) step();
  assert.equal(flyer.perch?.phase, 'rest', 'it should settle to rest');
  for (let index = 0; index < 120; index++) step();
  assert.equal(flyer.perch?.phase, 'rest');
  const start = { x: flyer.x * 1920, y: flyer.y * 1080, layer: flyer.layerOffset };
  // A hand comes down on its left.
  flyer.exciteUntil = now * 1000 + 1000;
  flyer.ix = .02;
  flyer.iy = 0;
  step();
  assert.equal(flyer.perch, null, 'it takes off at once');
  let beats = 0;
  let last = flyer.leftFold;
  for (let index = 0; index < 120; index++) {
    step();
    if (last < .6 && flyer.leftFold >= .6) beats++;
    last = flyer.leftFold;
  }
  const dx = flyer.x * 1920 - start.x;
  const dy = flyer.y * 1080 - start.y;
  assert.ok(Math.hypot(dx, dy) > 80, `only ${Math.hypot(dx, dy).toFixed(0)} px in the first second`);
  assert.ok(dx > 0, 'it flees away from the hand');
  assert.ok(flyer.layerOffset - start.layer > .03, 'it climbs towards the viewer');
  assert.ok(beats >= 2, `only ${beats} beats in its first second of escape`);
});

test('butterflies never settle on the text, and one resting there leaves when it appears', () => {
  const zone = { left: 700, right: 1220, top: 380, bottom: 700 };
  let over = 0;
  let before = 0;
  const inZone = flyer => {
    const x = flyer.x * 1920;
    const y = flyer.y * 1080;
    return x > zone.left && x < zone.right && y > zone.top && y < zone.bottom;
  };
  flyRestingPond(90, (flyers, _, at) => {
    const count = flyers.filter(flyer => flyer.perch?.phase === 'rest' && inZone(flyer)).length;
    if (at.time < 60000) before = Math.max(before, count);
    else if (at.time > 61000) over += count;
  }, { extra: time => ({ avoid: time >= 60000 ? zone : null }) });
  assert.ok(before > 0, 'nobody rested there before the text came up');
  assert.equal(over, 0, 'butterflies rest on the text');
});

// The renderer gives resting wings a soft, curled shape. It must come and go smoothly, be
// fully on through a rest and gone in flight; and the two wings are not a mirror image.
test('resting wings ease into their soft shape and out again, the right wing trailing the left', () => {
  let jump = 0;
  let restFrames = 0;
  let fullRest = 0;
  let flying = 0;
  let flyingShaped = 0;
  let apart = 0;
  let widest = 0;
  const last = new Map();
  flyRestingPond(120, (flyers, before, at) => flyers.forEach(flyer => {
    const shape = flyer.restShape;
    assert.ok(Number.isFinite(shape) && shape >= 0 && shape <= 1, `rest shape ${shape}`);
    jump = Math.max(jump, Math.abs(shape - (last.get(flyer) ?? shape)));
    last.set(flyer, shape);
    const phase = flyer.perch?.phase;
    if (phase === 'rest' && at.time - flyer.perch.restStart > 1000) {
      restFrames++;
      if (shape > .99) fullRest++;
      const gap = Math.abs(flyer.leftFold - flyer.rightFold);
      widest = Math.max(widest, gap);
      if (gap > .02) apart++;
    }
    if (!phase && !flyer.unperch) {
      flying++;
      if (shape > .05) flyingShaped++;
    }
  }), { fps: 60, count: 24 });
  assert.ok(restFrames > 1000, `only ${restFrames} resting frames`);
  assert.equal(fullRest, restFrames, 'the shape should be fully on through a rest');
  assert.ok(flyingShaped / flying < .01, `${(flyingShaped / flying * 100).toFixed(1)}% of flying frames kept the resting shape`);
  // A startled take-off sheds it in about a tenth of a second, a few frames.
  assert.ok(jump < .3, `rest shape jumped ${jump.toFixed(2)} in one frame`);
  assert.ok(apart / restFrames > .2, `wings mirror each other (${(apart / restFrames * 100).toFixed(0)}% of frames apart)`);
  assert.ok(widest < .2, `wings ${widest.toFixed(2)} rad apart`);
});

test('resting is off unless the frame asks for it', () => {
  const flyer = makeFlyer({ restIn: 0 }, 23, 110);
  fly(flyer, 20, { fps: 60, extra: { layered: true } });
  assert.equal(flyer.perch ?? null, null);
});

// The wings are never still, not even for a second: flapping, gliding or resting.
test('wings never stay still for a second, flying, gliding or resting', () => {
  const windows = new Map();
  const stillest = { rest: Infinity, glide: Infinity, flight: Infinity };
  let checked = 0;
  flyRestingPond(150, (flyers, before, at) => flyers.forEach(flyer => {
    const recent = windows.get(flyer) || [];
    const kind = flyer.perch?.phase === 'rest' ? 'rest' : flyer.mode === 'glide' ? 'glide' : 'flight';
    recent.push({ time: at.time, fold: flyer.leftFold, kind });
    while (recent.length && at.time - recent[0].time > 1000) recent.shift();
    windows.set(flyer, recent);
    if (at.time < 3000 || at.time - recent[0].time < 950) return;
    const folds = recent.map(sample => sample.fold);
    const kinds = new Set(recent.map(sample => sample.kind));
    const range = Math.max(...folds) - Math.min(...folds);
    for (const each of kinds) if (kinds.size === 1) stillest[each] = Math.min(stillest[each], range);
    if (kinds.size > 1) stillest.flight = Math.min(stillest.flight, range);
    checked++;
  }), { fps: 60 });
  assert.ok(checked > 100000, `only ${checked} windows checked`);
  for (const [kind, range] of Object.entries(stillest)) {
    assert.ok(range > .08, `${kind}: wings moved only ${range.toFixed(3)} rad in one second`);
  }
});

// Real butterflies bunch where the flowers and sun are and leave open water between, so the
// pond must not look evenly spread: nearest neighbours closer than in a random scatter
// (Clark–Evans ratio below 1; an even spread is above 1), rests piling up in the patches,
// and some wings overlapping.
test('butterflies gather in clusters with open stretches between, not an even spread', () => {
  const ratios = [];
  let restsInPatch = 0;
  let rests = 0;
  let overlaps = 0;
  let samples = 0;
  const inPatch = (flyer, time) => gatheringSpots(time).some(spot => Math.hypot((flyer.x - spot.x) * 1920 / 1080, flyer.y - spot.y) < spot.spread * 1.3);
  flyRestingPond(180, (flyers, before, at) => {
    if (at.time < 30000 || Math.round(at.time) % 1000 >= 34) return;
    const seen = flyers.filter(flyer => flyer.x > 0 && flyer.x < 1 && flyer.y > 0 && flyer.y < 1);
    const nearest = seen.map(flyer => Math.min(...seen.filter(other => other !== flyer)
      .map(other => Math.hypot((other.x - flyer.x) * 1920, (other.y - flyer.y) * 1080))));
    ratios.push(mean(nearest) / (.5 * Math.sqrt(1920 * 1080 / seen.length)));
    for (const flyer of seen) {
      if (flyer.perch?.phase !== 'rest') continue;
      rests++;
      if (inPatch(flyer, at.time)) restsInPatch++;
    }
    for (let a = 0; a < seen.length; a++) {
      for (let b = a + 1; b < seen.length; b++) {
        const first = seen[a];
        const second = seen[b];
        const apart = Math.hypot((first.x - second.x) * 1920, (first.y - second.y) * 1080);
        if (apart < (first.size * first.layerScale + second.size * second.layerScale) * .4) overlaps++;
      }
    }
    samples++;
  });
  let area = 0;
  const random = seededRandom(5);
  for (let index = 0; index < 20000; index++) if (inPatch({ x: random(), y: random() }, 60000)) area++;
  area /= 20000;
  assert.ok(mean(ratios) < .97, `butterflies spread evenly (Clark–Evans ratio ${mean(ratios).toFixed(2)})`);
  assert.ok(Math.min(...ratios) < .8, `never a real cluster (lowest Clark–Evans ratio ${Math.min(...ratios).toFixed(2)})`);
  assert.ok(restsInPatch / rests > area * 2.5, `${(restsInPatch / rests * 100).toFixed(0)}% of rests in patches covering ${(area * 100).toFixed(0)}% of the pond`);
  assert.ok(overlaps / samples > 4, `only ${(overlaps / samples).toFixed(1)} overlapping pairs at a time`);
});

test('gathering spots drift slowly and stay on the pond', () => {
  for (let time = 0; time < 3600000; time += 7000) {
    const now = gatheringSpots(time);
    const later = gatheringSpots(time + 1000);
    assert.deepEqual(gatheringSpots(time), now);
    now.forEach((spot, index) => {
      assert.ok(spot.x > .1 && spot.x < .9 && spot.y > .15 && spot.y < .85, `spot ${index} at ${spot.x.toFixed(2)},${spot.y.toFixed(2)}`);
      assert.ok(Math.hypot((later[index].x - spot.x) * 1920, (later[index].y - spot.y) * 1080) < 5, `spot ${index} drifts faster than a few pixels a second`);
    });
  }
});
