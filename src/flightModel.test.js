import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import ButterflyScene from './ButterflyScene.js';
import { advanceFlyer, createFlightProfile, scatterFlyers } from './flightModel.js';

function seededRandom(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

test('profiles cover distinct flight styles, tempos, and glide durations', () => {
  const random = seededRandom(42);
  const profiles = Array.from({ length: 48 }, () => createFlightProfile(random));
  const styles = new Set(profiles.map(profile => profile.style));

  assert.deepEqual(styles, new Set(['wanderer', 'glider', 'darter', 'hoverer']));
  assert.ok(new Set(profiles.map(profile => profile.cruiseSpeed)).size > 40);
  assert.ok(new Set(profiles.map(profile => profile.flapSpeed)).size > 40);
  assert.ok(new Set(profiles.map(profile => profile.modeTime)).size > 40);

  const gliderGlides = profiles.filter(profile => profile.style === 'glider').map(profile => profile.glideDuration);
  const darterGlides = profiles.filter(profile => profile.style === 'darter').map(profile => profile.glideDuration);
  assert.ok(Math.min(...gliderGlides) > Math.max(...darterGlides));
});

test('profile numbers are finite and viewing traits stay within natural ranges', () => {
  const random = seededRandom(7);
  const profiles = Array.from({ length: 48 }, () => createFlightProfile(random));

  for (const profile of profiles) {
    for (const [key, value] of Object.entries(profile)) {
      if (key !== 'style' && key !== 'mode') assert.ok(Number.isFinite(value), `${key} must be finite`);
    }
    assert.ok(profile.pitch >= -10 && profile.pitch <= 38);
    assert.ok(profile.viewAngle >= -.4 && profile.viewAngle <= .4);
    assert.ok(profile.depth >= -150 && profile.depth <= 150);
    assert.ok(profile.modeTime > 0);
    assert.ok(['powered', 'glide', 'hover'].includes(profile.mode));
  }
});

function makeFlyer(overrides = {}) {
  return {
    ...createFlightProfile(seededRandom(19)),
    id: 'flyer',
    x: .5,
    y: .5,
    angle: 0,
    size: 100,
    opacity: 1,
    ix: 0,
    iy: 0,
    dragging: false,
    exciteUntil: 0,
    bank: 0,
    wingPhase: 1,
    vx: 20,
    vy: 0,
    depthVelocity: 0,
    mode: 'powered',
    modeTime: 10,
    cruiseSpeed: 40,
    maxSpeed: 100,
    acceleration: 60,
    agility: 2,
    flapSpeed: 8,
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

test('reduced motion freezes flight and holds stationary open wings', () => {
  const flyer = makeFlyer({ ix: .1, iy: -.1 });
  const before = [flyer.x, flyer.y, flyer.depth, flyer.wingPhase];

  advanceFlyer(flyer, [flyer], frame({ reducedMotion: true }));

  assert.deepEqual([flyer.x, flyer.y, flyer.depth, flyer.wingPhase], before);
  assert.equal(flyer.leftFold, .06);
  assert.equal(flyer.rightFold, .06);
  assert.equal(flyer.feather, 0);
  assert.equal(flyer.renderedBob, 0);
});

test('dragging freezes autonomous translation while wings stay excited', () => {
  const flyer = makeFlyer({ dragging: true, ix: .1, iy: -.1, exciteUntil: 1000 });
  const before = [flyer.x, flyer.y, flyer.depth, flyer.wingPhase];

  advanceFlyer(flyer, [flyer], frame());

  assert.deepEqual([flyer.x, flyer.y, flyer.depth], before.slice(0, 3));
  assert.ok(flyer.wingPhase > before[3]);
});

test('coincident butterflies separate without zero-distance numerical errors', () => {
  const first = makeFlyer({ id: 'a', vx: 0, vy: 0 });
  const second = makeFlyer({ id: 'b', vx: 0, vy: 0 });
  const flyers = [first, second];

  advanceFlyer(first, flyers, frame());
  advanceFlyer(second, flyers, frame());

  assert.notDeepEqual([first.vx, first.vy], [second.vx, second.vy]);
  for (const flyer of flyers) {
    assert.ok(Number.isFinite(flyer.vx));
    assert.ok(Number.isFinite(flyer.vy));
  }
});

test('powered flight travels and flaps, and gliding keeps flapping more gently', () => {
  const powered = makeFlyer({ vx: 40 });
  const glider = makeFlyer({ mode: 'glide', vx: 40 });
  const poweredStart = [powered.x, powered.y, powered.wingPhase];
  const glideStart = glider.wingPhase;

  advanceFlyer(powered, [powered], frame());
  advanceFlyer(glider, [glider], frame());

  assert.notDeepEqual([powered.x, powered.y], poweredStart.slice(0, 2));
  assert.ok(powered.wingPhase > poweredStart[2]);
  assert.ok(glider.wingPhase > glideStart, 'gliding butterflies must still flap');
  assert.ok(glider.wingPhase - glideStart < powered.wingPhase - poweredStart[2], 'glide flaps are slower');
});

test('hovering covers less distance than powered flight', () => {
  const powered = makeFlyer({ vx: 0, vy: 0 });
  const hoverer = makeFlyer({ mode: 'hover', vx: 0, vy: 0 });

  advanceFlyer(powered, [powered], frame({ elapsed: .2 }));
  advanceFlyer(hoverer, [hoverer], frame({ elapsed: .2 }));

  const poweredDistance = Math.hypot(powered.x - .5, powered.y - .5);
  const hoverDistance = Math.hypot(hoverer.x - .5, hoverer.y - .5);
  assert.ok(hoverDistance < poweredDistance);
});

test('extreme positions, depth, and impulses recover to finite safe bounds', () => {
  const flyer = makeFlyer({ x: 2, y: -1, depth: 1000, depthVelocity: 500, ix: 10, iy: -10, vx: 500, vy: -500 });

  advanceFlyer(flyer, [flyer], frame());

  assert.ok(flyer.x >= -.04 && flyer.x <= 1.04);
  assert.ok(flyer.y >= -.06 && flyer.y <= 1.06);
  assert.ok(flyer.depth >= -150 && flyer.depth <= 150);
  assert.ok(Math.abs(flyer.ix) <= .15);
  assert.ok(Math.abs(flyer.iy) <= .15);
  for (const value of Object.values(flyer)) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value));
  }
});

test('different personalities diverge in path, wing timing, and orientation', () => {
  const first = makeFlyer({ ...createFlightProfile(seededRandom(11)) });
  const second = makeFlyer({ ...createFlightProfile(seededRandom(12)) });

  advanceFlyer(first, [first], frame());
  advanceFlyer(second, [second], frame());

  assert.notDeepEqual([first.x, first.y], [second.x, second.y]);
  assert.notEqual(first.wingPhase, second.wingPhase);
  assert.notDeepEqual(
    [first.renderedPitch, first.renderedBank],
    [second.renderedPitch, second.renderedBank]
  );
});

test('wing folds and feather ease through a glide-to-powered transition', () => {
  const flyer = makeFlyer({ mode: 'glide', wingPhase: Math.PI / 2 + .1 });
  advanceFlyer(flyer, [flyer], frame({ elapsed: 1 / 60 }));
  const before = { left: flyer.leftFold, right: flyer.rightFold, feather: flyer.feather };
  flyer.mode = 'powered';

  advanceFlyer(flyer, [flyer], frame({ seconds: .5, elapsed: 1 / 60 }));

  assert.ok(Math.abs(flyer.leftFold - before.left) < .3, 'left wing must not snap');
  assert.ok(Math.abs(flyer.rightFold - before.right) < .3, 'right wing must not snap');
  assert.ok(Math.abs(flyer.feather - before.feather) < 2, 'feathering must ease');
});

test('mixed personalities transition independently and stay finite over 1200 frames', () => {
  const styles = ['wanderer', 'glider', 'darter', 'hoverer'];
  const flyers = styles.flatMap((style, styleIndex) => [1, 2].map(copy => makeFlyer({
    ...createFlightProfile(seededRandom(100 + styleIndex * 10 + copy)),
    id: `${style}-${copy}`,
    style,
    x: .2 + styleIndex * .18,
    y: .3 + copy * .2
  })));
  const transitions = new Map(flyers.map(flyer => [flyer.id, []]));
  const previousModes = new Map(flyers.map(flyer => [flyer.id, flyer.mode]));
  const previousFolds = new Map();

  for (let frameIndex = 0; frameIndex < 1200; frameIndex++) {
    const seconds = frameIndex / 60;
    for (const flyer of flyers) {
      advanceFlyer(flyer, flyers, { seconds, elapsed: 1 / 60, width: 1000, height: 800, visualScale: 1, reducedMotion: false, time: seconds * 1000 });
      if (previousModes.get(flyer.id) !== flyer.mode) {
        transitions.get(flyer.id).push(frameIndex);
        previousModes.set(flyer.id, flyer.mode);
      }
      assert.ok(flyer.modeTime > 0, `${flyer.id} timer must reset positively`);
      assert.ok(flyer.x >= -.04 && flyer.x <= 1.04);
      assert.ok(flyer.y >= -.06 && flyer.y <= 1.06);
      assert.ok(flyer.depth >= -150 && flyer.depth <= 150);
      for (const value of Object.values(flyer)) {
        if (typeof value === 'number') assert.ok(Number.isFinite(value), `${flyer.id} produced a non-finite value`);
      }
      if (previousFolds.has(flyer.id)) {
        assert.ok(Math.abs(flyer.leftFold - previousFolds.get(flyer.id)) < .3, `${flyer.id} wing snapped at frame ${frameIndex}`);
      }
      previousFolds.set(flyer.id, flyer.leftFold);
    }
  }

  for (const style of styles) {
    const first = transitions.get(`${style}-1`);
    const second = transitions.get(`${style}-2`);
    assert.ok(first.length > 0 && second.length > 0, `${style} must change modes`);
    assert.notDeepEqual(first, second, `${style} copies must not switch in lockstep`);
  }
});

function apparentWidthAtDepth(depth) {
  const scene = Object.create(ButterflyScene.prototype);
  const mesh = () => ({
    instanceMatrix: {},
    instanceColor: null,
    matrix: null,
    setMatrixAt(index, matrix) { this.matrix = matrix.clone(); },
    setColorAt() {}
  });
  Object.assign(scene, {
    flyers: [{
      image: { complete: true, naturalWidth: 100 },
      renderedWidth: 100,
      renderedHeight: 100,
      renderedDepth: depth,
      renderedBob: 0,
      renderedPitch: 0,
      renderedBank: 0,
      leftFold: 0,
      rightFold: 0,
      feather: 0,
      angle: 0,
      tilt: 0,
      x: .5,
      y: .5,
      exciteUntil: 0,
      opacity: 1
    }],
    root: new Object3D(),
    wing: new Object3D(),
    matrix: new Matrix4(),
    bodyScale: new Matrix4(),
    flatShades: new Float32Array(1),
    flatAttribute: {},
    color: new Color(),
    camera: { position: { z: 900 } },
    scene: null,
    unit: 1,
    worldWidth: 1000,
    worldHeight: 800,
    leftWings: mesh(),
    rightWings: mesh(),
    bodies: mesh(),
    atlasAttribute: {},
    atlasDirty: false,
    renderer: { render() {} }
  });

  scene.render(0);
  const scale = new Vector3();
  scene.bodies.matrix.decompose(new Vector3(), new Quaternion(), scale);
  return scale.x / ((900 - depth) / 900);
}

test('dynamic depth changes apparent near and far butterfly sizes', () => {
  const near = apparentWidthAtDepth(150);
  const far = apparentWidthAtDepth(-150);

  assert.ok(near > 110, `near butterfly should appear larger, got ${near}`);
  assert.ok(far < 90, `far butterfly should appear smaller, got ${far}`);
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
  const first = makeFlyer({ id: 'first', vx: 0, vy: 0 });
  const second = makeFlyer({ id: 'second', vx: 0, vy: 0 });

  scatterFlyers([first, second], {}, 1000);

  for (const flyer of [first, second]) {
    assert.ok(Math.hypot(flyer.vx, flyer.vy) > 0);
    assert.ok(Math.hypot(flyer.vx, flyer.vy) <= flyer.maxSpeed);
    assert.ok(flyer.exciteUntil > 1000);
    for (const key of ['x', 'y', 'vx', 'vy', 'angle']) assert.ok(Number.isFinite(flyer[key]), `${key} must be finite`);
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
