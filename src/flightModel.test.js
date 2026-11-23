import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceFlyer, createFlightProfile, scatterFlyers, updateChases } from './flightModel.js';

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

// Observed: between beats butterflies briefly glide with their wings almost closed on the back.
test('butterflies sometimes pause between beats with wings closed over the back', () => {
  let longest = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const samples = fly(makeFlyer({ style: 'glider' }, seed), 6, { random: seededRandom(seed) });
    let run = 0;
    for (const sample of samples) {
      run = sample.fold > 1.2 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
  }
  // A slow stroke alone lingers ~80 ms near the top; a real pause holds the wings longer.
  assert.ok(longest / 120 >= .15, `wings never held closed longer than ${(longest / 120 * 1000).toFixed(0)} ms`);
});

test('a gliding butterfly holds its wings still and open in a shallow V', () => {
  const flyer = makeFlyer({ mode: 'glide', modeTime: 100 });
  fly(flyer, .4);
  const held = fly(flyer, .5, { start: .4 }).map(sample => sample.fold);
  const spread = Math.max(...held) - Math.min(...held);
  const mean = held.reduce((sum, value) => sum + value, 0) / held.length;
  assert.ok(spread < .08, `wings still moving by ${spread} rad while gliding`);
  assert.ok(mean > .1 && mean < .7, `glide pose ${mean} rad is not an open V`);
});

test('wings never snap, including into and out of glides and pauses', () => {
  const flyer = makeFlyer({ style: 'glider', poweredDuration: .9, glideDuration: .9, hoverDuration: .8, modeTime: .3 }, 31, 150);
  const samples = fly(flyer, 10, { fps: 240 });
  let switches = 0;
  for (let index = 1; index < samples.length; index++) {
    if (samples[index].mode !== samples[index - 1].mode) switches++;
    const jump = Math.abs(samples[index].fold - samples[index - 1].fold);
    assert.ok(jump < .12, `wing jumped ${jump} rad in 4 ms (${samples[index - 1].mode} → ${samples[index].mode})`);
  }
  assert.ok(switches >= 4, `only ${switches} flight mode changes in 10 s`);
  assert.ok(samples.some(sample => sample.mode === 'glide'));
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

test('cruising butterflies drift slowly, about a third of a wingspan a second', () => {
  const rates = [];
  for (let seed = 1; seed <= 12; seed++) {
    const samples = fly(makeFlyer({}, seed, 110), 4);
    let path = 0;
    for (let index = 1; index < samples.length; index++) {
      path += Math.hypot(samples[index].x - samples[index - 1].x, samples[index].y - samples[index - 1].y);
    }
    rates.push(path / 4 / 110);
  }
  rates.sort((a, b) => a - b);
  assert.ok(rates[0] >= .15, `slowest butterfly only covers ${rates[0]} wingspans/s`);
  assert.ok(rates[6] >= .22 && rates[6] <= .45, `typical butterfly covers ${rates[6]} wingspans/s`);
  assert.ok(rates[11] <= .75, `fastest butterfly rushes at ${rates[11]} wingspans/s`);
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

// Even at the edge of the screen a calm butterfly swings round in a wide, slow arc.
test('butterflies turn back from the screen edge in a wide, unhurried curve', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const flyer = makeFlyer({ x: .8, y: .5, angle: 0, heading: 0, mode: 'powered', modeTime: 100 }, seed * 31 + 3);
    flyer.vx = flyer.cruiseSpeed;
    const rates = turnRates(flyer, seededRandom(seed));
    const fastest = Math.max(...rates.map(Math.abs));
    assert.ok(fastest < .65, `${flyer.style} whips round at ${fastest.toFixed(2)} rad/s near the edge`);
    assert.ok(flyer.x < 1.02, `${flyer.style} flew off the edge to x=${flyer.x.toFixed(3)}`);
  }
});

// Canopy Morphos and paper kites float: a few strokes, then long glides.
test('calm butterflies spend about half their time gliding', () => {
  const picked = new Map();
  for (let seed = 1; seed < 500 && [...picked.values()].filter(list => list.length >= 2).length < 4; seed++) {
    const flyer = makeFlyer({ modeTime: .4 }, seed * 104729 + 7);
    const list = picked.get(flyer.style) || [];
    if (list.length < 2) picked.set(flyer.style, [...list, flyer]);
  }
  let gliding = 0;
  let total = 0;
  [...picked.values()].flat().forEach((flyer, index) => {
    for (const sample of fly(flyer, 30, { fps: 30, random: seededRandom(index + 1) })) {
      total++;
      if (sample.mode === 'glide') gliding++;
    }
  });
  assert.equal(picked.size, 4, 'every flight style was flown');
  assert.ok(gliding / total >= .45, `only ${(gliding / total * 100).toFixed(0)}% of the time gliding`);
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

  assert.ok(flyer.x >= -.06 && flyer.x <= 1.06);
  assert.ok(flyer.y >= -.08 && flyer.y <= 1.08);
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

test('mixed personalities transition independently and stay on screen over 20 seconds', () => {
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
      assert.ok(flyer.x >= -.06 && flyer.x <= 1.06, `${flyer.id} left the screen at x=${flyer.x}`);
      assert.ok(flyer.y >= -.08 && flyer.y <= 1.08, `${flyer.id} left the screen at y=${flyer.y}`);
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
    const before = flyers.map(flyer => flyer.angle);
    for (const flyer of flyers) advanceFlyer(flyer, flyers, at);
    if (now >= 2) onFrame(flyers, before, at, dt);
  }
}

const percentile = (values, share) => [...values].sort((a, b) => a - b)[Math.floor(share * (values.length - 1))];

// In a crowd neighbours nudge each other and pairs circle, but at this slow pace a small
// sideways nudge must not swing the body round: bodies turn slowly, always.
test('in a crowd and in courtship circles, bodies never whip round', () => {
  let fastest = 0;
  let chased = 0;
  flyCrowd(20, (flyers, before, at, dt) => flyers.forEach((flyer, which) => {
    if (at.time < flyer.exciteUntil) return;
    if (flyer.chase) chased++;
    fastest = Math.max(fastest, Math.abs(angleDelta(before[which], flyer.angle)) / dt);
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
    for (const flyer of flyers) {
      if (flyer.chase || at.time < flyer.exciteUntil || Math.hypot(flyer.vx, flyer.vy) < 5) continue;
      slips.push(Math.abs(angleDelta(flyer.angle, Math.atan2(flyer.vy, flyer.vx))));
    }
    for (let a = 0; a < flyers.length; a++) {
      for (let b = a + 1; b < flyers.length; b++) {
        const first = flyers[a];
        const second = flyers[b];
        if (first.chase && first.chase === second.chase) continue;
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
