import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { createLayoutBuffers, layoutButterflies } from './ButterflyScene.js';

const view = { cameraZ: 900, unit: 1, worldWidth: 1000, worldHeight: 800 };

function butterfly(overrides = {}) {
  return {
    image: { complete: true, naturalWidth: 100 },
    atlasRect: new Float32Array([.1, .2, .3, .4]),
    renderedWidth: 100,
    renderedHeight: 100,
    renderedDepth: 0,
    renderedLayer: 0,
    renderedBob: 0,
    renderedPitch: 0,
    renderedBank: 0,
    leftFold: 0,
    rightFold: 0,
    trailLeft: 0,
    trailRight: 0,
    sweep: 0,
    foldVelocity: 0,
    abdomenBend: .6,
    angle: 0,
    tilt: 0,
    x: .5,
    y: .5,
    exciteUntil: 0,
    opacity: 1,
    ...overrides
  };
}

function layout(flyers) {
  const out = createLayoutBuffers(flyers.length);
  const count = layoutButterflies(flyers, view, out, 0);
  return { out, count };
}

function bodyWidth(out, slot) {
  const scale = new Vector3();
  new Matrix4().fromArray(out.bodyMatrices, slot * 16).decompose(new Vector3(), new Quaternion(), scale);
  return scale.x;
}

test('dynamic depth changes apparent near and far butterfly sizes', () => {
  const near = layout([butterfly({ renderedDepth: 150 })]);
  const far = layout([butterfly({ renderedDepth: -150 })]);
  const apparent = (result, depth) => bodyWidth(result.out, 0) / ((900 - depth) / 900);

  assert.ok(apparent(near, 150) > 110, `near butterfly should appear larger, got ${apparent(near, 150)}`);
  assert.ok(apparent(far, -150) < 90, `far butterfly should appear smaller, got ${apparent(far, -150)}`);
});

test('butterflies are drawn from the farthest to the nearest', () => {
  const flyers = [
    butterfly({ renderedLayer: -1, atlasRect: new Float32Array([1, 1, 1, 1]) }),
    butterfly({ renderedLayer: .2, atlasRect: new Float32Array([3, 3, 3, 3]) }),
    butterfly({ renderedLayer: -.4, atlasRect: new Float32Array([2, 2, 2, 2]) })
  ];
  const { out, count } = layout(flyers);
  assert.equal(count, 3);
  assert.deepEqual([out.rects[0], out.rects[4], out.rects[8]], [1, 2, 3]);
});

test('butterflies low over the water look hazier and softer than near ones', () => {
  const { out } = layout([butterfly({ renderedLayer: .2 }), butterfly({ renderedLayer: -1.2 })]);
  // slot 0 is the far one (drawn first)
  const farBlur = out.looks[1];
  const nearBlur = out.looks[5];
  assert.ok(farBlur > nearBlur + .8, `far blur ${farBlur} vs near ${nearBlur}`);
  assert.ok(out.colors[0] < out.colors[3] - .3, `far brightness ${out.colors[0]} vs near ${out.colors[3]}`);
});

test('beating wings leave a faint motion trail and still wings leave none', () => {
  const { out } = layout([
    butterfly({ renderedLayer: -.2, leftFold: 0, rightFold: 0, trailLeft: .6, trailRight: .6 }),
    butterfly({ renderedLayer: .1, leftFold: .3, rightFold: .3, trailLeft: .3, trailRight: .3 })
  ]);
  assert.ok(out.trailLooks[2] > .15 && out.trailLooks[2] < .6, `moving trail opacity ${out.trailLooks[2]}`);
  assert.deepEqual([out.trails[0], out.trails[1]], [.6, .6].map(Math.fround));
  assert.equal(out.trailLooks[6], 0);
  assert.equal(out.looks[2], 1, 'the wings themselves stay fully opaque');
});

test('a butterfly resting on its tile renders flat, sharp and with its gallery colours', () => {
  const { out } = layout([butterfly({ renderedLayer: -1.2, flatShade: 1, bodyScale: 0 })]);
  assert.equal(out.looks[0], 1);
  assert.equal(out.looks[1], 0, 'no depth blur on the tile');
  assert.equal(out.trailLooks[2], 0, 'no motion trail on the tile');
});

test('a resting butterfly gets its soft wing shape, but never on its gallery tile', () => {
  const { out } = layout([
    butterfly({ renderedLayer: -.2, restShape: .7 }),
    butterfly({ renderedLayer: -.1 }),
    butterfly({ renderedLayer: 0, restShape: 1, flatShade: 1 })
  ]);
  assert.equal(out.looks[3], Math.fround(.7));
  assert.equal(out.trailLooks[3], Math.fround(.7), 'the motion trail keeps the same shape');
  assert.equal(out.looks[7], 0, 'a flying butterfly keeps its flight wings');
  assert.equal(out.looks[11], 0, 'flat on the tile');
});

test('the body casts its shadow only while it is there', () => {
  const { out } = layout([butterfly({ renderedLayer: -.1 }), butterfly({ renderedLayer: 0, bodyScale: .25 })]);
  assert.deepEqual(Array.from(out.bodySizes.slice(0, 2)), [1, .25]);
});

test('the extra wing shadow only builds as an Explore butterfly settles', () => {
  const { out } = layout([
    butterfly({ restShape: 1 }),
    butterfly({ galleryBreathing: true, restShape: 1, flatShade: 1 }),
    butterfly({ galleryBreathing: true, restShape: .5, flatShade: .5 }),
    butterfly({ galleryBreathing: true, restShape: 1 })
  ]);
  assert.deepEqual(Array.from(out.galleryShadows), [0, 0, .25, 1]);
});

test('wing poses, sweep, flex and abdomen reach the GPU buffers', () => {
  const { out } = layout([butterfly({ leftFold: .9, rightFold: .8, sweep: -.1, foldVelocity: 20, abdomenBend: .7 })]);
  assert.deepEqual(Array.from(out.poses.slice(0, 4)), [.9, .8, -.1, 20].map(Math.fround));
  assert.equal(out.abdomen[0], Math.fround(.7));
});

test('hidden and unloaded butterflies are not drawn', () => {
  const { count } = layout([
    butterfly(),
    butterfly({ hidden: true }),
    butterfly({ image: { complete: false, naturalWidth: 0 } })
  ]);
  assert.equal(count, 1);
});
