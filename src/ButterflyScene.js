import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ATLAS_COLUMNS = 16;
const MAX_BLUR = 1.9; // mip levels of softening for butterflies lowest over the water
// The key light: from the upper left of the screen, about 38° above the water, low enough
// that a wing raised in a V shades the inside of the other one. Its shadows (each wing on
// the other, the body on the wings) fall down and to the right.
const KEY_LIGHT = new THREE.Vector3(-573, 819, 781);
// Brighter than at 50° (3.1), so a wing seen face-on gets the same light as before.
const KEY_INTENSITY = 3.8;
const WING_SHADOW = .4; // how much a shadow darkens the wing (of its final colour)

// Both wings in one mesh. Each vertex knows its side; the shader folds it about the body.
// x spans 0 (body) to ±.5 (tip), y runs from the tail (−.5) to the head (+.5), z is a
// gentle camber that the shader flattens when the butterfly rests on a gallery tile.
function createWingGeometry() {
  const parts = [-1, 1].map(side => {
    const geometry = new THREE.PlaneGeometry(.5, 1, 12, 18);
    const positions = geometry.attributes.position;
    const uvs = geometry.attributes.uv;
    for (let index = 0; index < positions.count; index++) {
      const originalX = positions.getX(index);
      const span = side < 0 ? .5 - originalX * 2 : .5 + originalX * 2;
      const x = side < 0 ? originalX - .25 : originalX + .25;
      const y = positions.getY(index);
      const camber = Math.sin(span * Math.PI) * .045;
      const arch = (1 - Math.pow(y * 2, 2)) * .018;
      const twist = span * y * .075;
      positions.setXYZ(index, x, y, camber + arch + twist);
      uvs.setX(index, (side < 0 ? 0 : .5) + uvs.getX(index) * .5);
    }
    geometry.computeVertexNormals();
    geometry.setAttribute('wingSide', new THREE.BufferAttribute(new Float32Array(positions.count).fill(side), 1));
    return geometry;
  });
  const wings = mergeGeometries(parts, false);
  parts.forEach(part => part.dispose());
  return wings;
}

function tube(points, radius = .004) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 7, radius, 4, false);
}

// Marks which vertices belong to the abdomen, so the shader can swing it at the waist.
function tagAbdomen(geometry, weight) {
  geometry.setAttribute('abdomen', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(weight), 1));
  return geometry;
}

function createBodyGeometry() {
  const abdomen = new THREE.CapsuleGeometry(.024, .22, 4, 8);
  abdomen.translate(0, -.105, .018);

  const thorax = new THREE.SphereGeometry(1, 10, 8);
  thorax.scale(.038, .09, .035);
  thorax.translate(0, .055, .024);

  const head = new THREE.SphereGeometry(.032, 10, 8);
  head.scale(1, .9, .95);
  head.translate(0, .15, .025);

  const parts = [tagAbdomen(abdomen, 1), tagAbdomen(thorax, 0), tagAbdomen(head, 0)];
  for (const side of [-1, 1]) {
    parts.push(tagAbdomen(tube([
      new THREE.Vector3(side * .014, .165, .026),
      new THREE.Vector3(side * .035, .215, .035),
      new THREE.Vector3(side * .07, .26, .028),
      new THREE.Vector3(side * .09, .275, .018)
    ], .0035), 0));

    // Legs tucked in under the thorax, as in flight.
    for (let leg = 0; leg < 3; leg++) {
      const y = .085 - leg * .045;
      parts.push(tagAbdomen(tube([
        new THREE.Vector3(side * .022, y, .012),
        new THREE.Vector3(side * .045, y - .03, -.008),
        new THREE.Vector3(side * .052, y - .07, -.02)
      ], .0026), 0));
    }
  }

  const body = mergeGeometries(parts, false);
  parts.forEach(part => part.dispose());
  return body;
}

function createBodyMaterial() {
  const material = new THREE.MeshStandardMaterial({ color: 0x211b16, roughness: .82, metalness: .03 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float abdomen;
        attribute float abdomenBend;
        // The abdomen hinges at the waist and swings down/up against the wingbeat.
        vec3 swingAbdomen(vec3 p, float bend) {
          vec2 q = p.yz - vec2(.01, .02);
          float c = cos(bend);
          float s = sin(bend);
          return vec3(p.x, vec2(q.x * c - q.y * s, q.x * s + q.y * c) + vec2(.01, .02));
        }
      `)
      .replace('#include <beginnormal_vertex>', `
        float abdomenAngle = abdomenBend * abdomen;
        vec3 objectNormal = vec3(normal);
        objectNormal = vec3(objectNormal.x,
          objectNormal.y * cos(abdomenAngle) - objectNormal.z * sin(abdomenAngle),
          objectNormal.y * sin(abdomenAngle) + objectNormal.z * cos(abdomenAngle));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif
      `)
      .replace('#include <begin_vertex>', 'vec3 transformed = swingAbdomen(vec3(position), abdomenAngle);');
  };
  material.customProgramCacheKey = () => 'butterfly-body-abdomen';
  return material;
}

function createWingMaterial(atlas, { trail = false } = {}) {
  const material = new THREE.MeshPhysicalMaterial({
    map: atlas,
    side: THREE.DoubleSide,
    // One pass in instance order (farthest first) rather than all back faces, then all fronts.
    forceSinglePass: true,
    transparent: true,
    alphaTest: .03,
    depthWrite: !trail,
    roughness: .68,
    metalness: .015,
    clearcoat: .12,
    clearcoatRoughness: .72,
    sheen: .15,
    sheenRoughness: .8,
    sheenColor: new THREE.Color(0xf2e6d8)
  });

  material.onBeforeCompile = shader => {
    shader.uniforms.wingLightDir = { value: KEY_LIGHT.clone().normalize() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 atlasRect;
        attribute vec4 wingPose; // left fold, right fold, forewing sweep, fold speed (rad/s)
        attribute vec4 wingLook; // flat (gallery) shading, depth blur, opacity, resting shape
        attribute float wingSide;
        attribute float wingBody; // how much of the 3D body is there (shrinks onto a tile)
        attribute float galleryShadow;
        uniform vec3 wingLightDir; // towards the key light, world space
        varying vec4 vAtlasRect;
        varying vec4 vWingLook;
        varying float vWingShade;
        varying float vGalleryShadow;
        varying vec4 vWingPose;
        varying float vWingSide;
        varying float vWingBody;
        varying float vWingAspect;
        varying vec3 vWingPos; // folded wing point, body frame (y in units of the width)
        varying vec3 vWingLight; // towards the key light, body frame
      `)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vAtlasRect = atlasRect;
        vWingLook = wingLook;
        vWingPose = wingPose;
        vWingSide = wingSide;
        vWingBody = wingBody;
        vGalleryShadow = galleryShadow;
      `)
      // Wings are flexible: the tip and the trailing hindwing lag the stroke, the forewing
      // sweeps fore and aft, and the whole wing folds about the body.
      .replace('#include <beginnormal_vertex>', `
        float wingSpan = clamp(abs(position.x) * 2.0, 0.0, 1.0);
        float hindwing = 1.0 - smoothstep(-0.4, 0.05, position.y);
        float wingLag = clamp(wingPose.w, -45.0, 45.0)
          * (0.004 * wingSpan * wingSpan + 0.005 * hindwing * (0.4 + 0.6 * wingSpan));
        float wingBase = wingSide < 0.0 ? wingPose.x : wingPose.y;
        // At rest the wing is a soft membrane, not a card hinged at the body: stiff veins
        // along the front edge, a flexible trailing edge (Combes & Daniel, J. Exp. Biol.
        // 2003). The outer wing curls up a little more than the root, most when spread, and
        // the hindwing lies lower than the forewing once the wings are raised. Seen from
        // above, the picture then foreshortens unevenly as the wings open and close, rather
        // than squashing sideways like a flat image.
        float wingRest = wingLook.w * (1.0 - wingLook.x);
        float breathing = galleryShadow * smoothstep(0.12, 0.85, wingBase);
        float wingCurl = wingRest * mix(0.2, 0.08, smoothstep(0.6, 1.2, wingBase)) + breathing * 0.095;
        float wingDroop = wingRest * 0.2 * smoothstep(0.1, 1.0, wingBase) * hindwing + breathing * 0.075 * hindwing;
        float wingFold = min(wingBase - wingLag * (1.0 - wingLook.x) + wingCurl * wingSpan * wingSpan - wingDroop, 1.5);
        // The curled surface tilts more steeply than its angle from the body.
        float wingSlope = wingFold + atan(2.0 * wingCurl * wingSpan * wingSpan);
        // From straight above, a raised wing turns away from the light overhead, and near
        // the body it lies in the shade of the other wing: shading that changes with every
        // breath is what reads as depth when nothing else on the wing moves.
        float wingFacing = max(cos(wingSlope), 0.0);
        float wingRoot = (1.0 - wingSpan) * (1.0 - wingSpan);
        vWingShade = 1.0 - wingRest * (0.34 * (1.0 - wingFacing) + 0.2 * sin(clamp(wingFold, 0.0, 1.5)) * wingRoot);
        // The hinge stays dark while the soft shadow reaches farther along a raised wing.
        float lift = smoothstep(0.16, 0.78, wingBase);
        float shadowEdge = mix(0.12, 0.68, lift) + 0.09 * hindwing;
        float penumbra = 1.0 - smoothstep(shadowEdge - 0.17, shadowEdge + 0.2, wingSpan);
        float hingeShade = exp(-6.0 * wingSpan);
        float surfaceShadow = lift * (0.08 + 0.36 * penumbra + 0.13 * hingeShade);
        float litEdge = 0.08 * lift * (1.0 - penumbra) * (1.0 - hindwing);
        vWingShade *= 1.0 - galleryShadow * (surfaceShadow - litEdge);
        float wingSweep = wingPose.z * smoothstep(0.0, 0.7, wingSpan) * (1.0 - 0.6 * hindwing);
        float cosFold = cos(wingFold);
        float sinFold = sin(wingFold);
        float cosSlope = cos(wingSlope);
        float sinSlope = sin(wingSlope);
        vec3 objectNormal = vec3(normal);
        float normalOut = objectNormal.x * wingSide;
        objectNormal = vec3(wingSide * (normalOut * cosSlope - objectNormal.z * sinSlope), objectNormal.y,
          normalOut * sinSlope + objectNormal.z * cosSlope);
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif
      `)
      .replace('#include <begin_vertex>', `
        float wingReach = abs(position.x);
        float wingChord = position.y + sin(wingSweep) * wingReach;
        wingReach *= cos(wingSweep);
        float wingCamber = position.z * (1.0 - wingLook.x);
        vec3 transformed = vec3(wingSide * (wingReach * cosFold - wingCamber * sinFold), wingChord,
          wingReach * sinFold + wingCamber * cosFold);
        // For the shadows: this point and the light, in the butterfly's own frame with true
        // proportions (the instance is scaled by its picture's width and height).
        mat3 wingBasis = mat3(instanceMatrix);
        vec3 wingScale = vec3(length(wingBasis[0]), length(wingBasis[1]), length(wingBasis[2]));
        mat3 wingTurn = mat3(wingBasis[0] / wingScale.x, wingBasis[1] / wingScale.y, wingBasis[2] / wingScale.z);
        vWingAspect = wingScale.y / max(wingScale.x, 1e-5);
        vWingPos = vec3(transformed.x, transformed.y * vWingAspect, transformed.z);
        vWingLight = normalize(transpose(wingTurn) * wingLightDir);
        if (galleryShadow > 0.0) {
          // Keep the wing lift centered over its tile even away from the camera center.
          vec3 toCamera = cameraPosition - instanceMatrix[3].xyz;
          float liftTowardCamera = (wingBasis * transformed).z;
          vec3 anchorShift = vec3(toCamera.xy * liftTowardCamera / toCamera.z, 0.0);
          transformed += (transpose(wingTurn) * anchorShift) / wingScale;
        }
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vAtlasRect;
        varying vec4 vWingLook;
        varying float vWingShade;
        varying float vGalleryShadow;
        varying vec4 vWingPose;
        varying float vWingSide;
        varying float vWingBody;
        varying float vWingAspect;
        varying vec3 vWingPos;
        varying vec3 vWingLight;
        const float WING_SHADOW = ${WING_SHADOW.toFixed(3)};

        // Shadows cast by the key light within one butterfly: the other wing, cut to its real
        // outline from the picture, and the body along the wing roots. Traced from this point
        // towards the light, in the butterfly's own frame (x across, y along the body in units
        // of the width, z up from the back). 0 = lit, 1 = fully shadowed.
        float wingShadow(sampler2D atlas) {
          vec3 p = vWingPos;
          vec3 l = vWingLight;
          float other = -sign(vWingSide);
          // The other wing, taken as the plane through the body at its fold (plus a little of
          // its resting curl).
          float otherBase = other < 0.0 ? vWingPose.x : vWingPose.y;
          float otherRest = vWingLook.w * (1.0 - vWingLook.x);
          float otherFold = otherBase + 0.35 * otherRest * mix(0.2, 0.08, smoothstep(0.6, 1.2, otherBase));
          vec3 along = vec3(other * cos(otherFold), 0.0, sin(otherFold));
          vec3 across = vec3(-sin(otherFold), 0.0, other * cos(otherFold));
          float facing = dot(across, l);
          float t = -dot(across, p) / (abs(facing) < 1e-4 ? 1e-4 : facing);
          vec3 hit = p + t * l;
          float reach = dot(hit, along);
          // Undo the forewing sweep to find where on the picture the ray met the wing.
          float sweep = vWingPose.z * smoothstep(0.0, 0.7, reach * 2.0);
          float reach0 = reach / cos(sweep);
          vec2 uv = vec2(other * reach0 + 0.5, hit.y / vWingAspect - sin(sweep) * reach0 + 0.5);
          // Farther from the wing that casts it, the shadow is softer.
          // (Capped so the blur never reaches the neighbouring pictures in the atlas.)
          float lod = 2.0 + clamp(t * 3.0, 0.0, 1.8);
          float cover = textureLod(atlas, clamp(uv, 0.02, 0.98) * vAtlasRect.zw + vAtlasRect.xy, lod).a;
          vec2 edge = min(uv, 1.0 - uv);
          float inside = smoothstep(-0.01, 0.03, reach0) * smoothstep(-0.02, 0.03, min(edge.x, edge.y));
          float wing = cover * inside * smoothstep(0.004, 0.04, t);

          // The body: a rod along y, raised a little above the wing hinge.
          vec2 q = vec2(p.x, p.z - 0.024);
          vec2 l2 = l.xz;
          float tb = -dot(q, l2) / max(dot(l2, l2), 1e-5);
          float miss = length(q + tb * l2);
          float yb = (p.y + tb * l.y) / vWingAspect;
          float radius = mix(0.024, 0.036, smoothstep(-0.07, -0.01, yb));
          float soft = 0.008 + 0.12 * max(tb, 0.0);
          float onBody = smoothstep(-0.27, -0.22, yb) * (1.0 - smoothstep(0.15, 0.19, yb));
          float body = (1.0 - smoothstep(radius - soft, radius + soft, miss)) * onBody * step(0.0, tb) * vWingBody;

          return max(wing, body) * (1.0 - vWingLook.x);
        }

        // Same as the gallery's CSS --wing-filter (brightness(1.7) contrast(.9) saturate(.8),
        // in sRGB, clamped per step). The shared brightness(--scene-dim) is applied by CSS to
        // the whole canvas, just like to the flat images.
        vec3 galleryWing(vec3 c) {
          c = clamp(c * 1.7, 0.0, 1.0);
          c = clamp((c - .5) * .9 + .5, 0.0, 1.0);
          const float s = .8;
          mat3 saturation = mat3(
            .213 + .787 * s, .213 - .213 * s, .213 - .213 * s,
            .715 - .715 * s, .715 + .285 * s, .715 - .715 * s,
            .072 - .072 * s, .072 - .072 * s, .072 + .928 * s
          );
          return clamp(saturation * c, 0.0, 1.0);
        }
      `)
      .replace('#include <map_fragment>', `
        vec3 wingTexel = vec3(1.0);
        float wingShade = vWingShade;
        #ifdef USE_MAP
          // The atlas is sampled as raw sRGB (filtered in sRGB like the browser scales the
          // gallery <img>), then decoded to linear here for the lit 3D shading. A mip bias
          // softens butterflies flying low over the water, like a shallow depth of field.
          vec4 sampledDiffuseColor = texture2D(map, vMapUv * vAtlasRect.zw + vAtlasRect.xy, vWingLook.y);
          wingTexel = sampledDiffuseColor.rgb;
          diffuseColor *= sRGBTransferEOTF(sampledDiffuseColor);
          float wingShadowed = wingShadow(map);
          wingShade *= 1.0 - (WING_SHADOW + 0.20 * vGalleryShadow) * wingShadowed;
        #endif
        diffuseColor.a *= vWingLook.z;
      `)
      // The resting shading and the shadows darken the final colour: the wings are lit
      // bright enough that dimming the light itself would vanish in the tone mapping.
      // Landing on / taking off from a gallery tile: blend from lit 3D shading to the exact
      // look of the flat gallery image, so the hand-over shows no change in contrast.
      .replace('#include <colorspace_fragment>', `
        #include <colorspace_fragment>
        gl_FragColor.rgb *= wingShade;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, galleryWing(wingTexel), vWingLook.x);
      `)
      // A little of the wing's own colour glows through, so a wing turned away from
      // the lights keeps its pattern instead of going black or picking up the rim tint.
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * .42;
      `);
  };
  material.customProgramCacheKey = () => 'butterfly-wing-flex-gallery-light';
  return material;
}

/** Per-instance buffers for up to `count` butterflies, shared with the GPU meshes. */
export function createLayoutBuffers(count) {
  return {
    order: [],
    wingMatrices: new Float32Array(count * 16),
    bodyMatrices: new Float32Array(count * 16),
    poses: new Float32Array(count * 4),
    trails: new Float32Array(count * 4),
    looks: new Float32Array(count * 4),
    trailLooks: new Float32Array(count * 4),
    rects: new Float32Array(count * 4),
    colors: new Float32Array(count * 3),
    abdomen: new Float32Array(count),
    bodySizes: new Float32Array(count),
    galleryShadows: new Float32Array(count)
  };
}

const scratch = {
  root: new THREE.Object3D(),
  matrix: new THREE.Matrix4(),
  bodyScale: new THREE.Matrix4()
};

function isDrawn(flyer) {
  return !flyer.hidden && flyer.image.complete && flyer.image.naturalWidth;
}

/**
 * Lays out every visible butterfly for drawing, farthest first so soft wing edges blend
 * over whatever is beneath them.
 * @param {object[]} flyers
 * @param {{cameraZ: number, unit: number, worldWidth: number, worldHeight: number}} view
 * @param {ReturnType<typeof createLayoutBuffers>} out
 * @param {number} time
 * @returns {number} how many butterflies were laid out
 */
export function layoutButterflies(flyers, view, out, time) {
  const { root, matrix, bodyScale } = scratch;
  const order = out.order;
  order.length = 0;
  for (const flyer of flyers) {
    if (!isDrawn(flyer)) continue;
    flyer.renderedZ = flyer.renderedDepth * view.unit + (flyer.renderedLayer || 0) * view.cameraZ;
    order.push(flyer);
  }
  order.sort((a, b) => a.renderedZ - b.renderedZ);

  order.forEach((flyer, slot) => {
    const width = flyer.renderedWidth;
    const height = flyer.renderedHeight;
    const depth = flyer.renderedZ;
    const perspective = (view.cameraZ - depth) / view.cameraZ;
    root.position.set(
      (flyer.x - .5) * view.worldWidth * perspective,
      (.5 - flyer.y) * view.worldHeight * perspective - (flyer.renderedBob || 0) * view.unit,
      depth
    );
    root.scale.set(width * view.unit, height * view.unit, width * view.unit);
    root.rotation.set(
      THREE.MathUtils.degToRad(flyer.renderedPitch || 0),
      flyer.renderedBank || 0,
      -(flyer.angle + Math.PI / 2 + (flyer.tilt || 0)),
      'ZYX'
    );
    root.updateMatrix();
    root.matrix.toArray(out.wingMatrices, slot * 16);
    // The flat gallery image has no 3D body, so it shrinks away early in a landing (and
    // grows back on take-off) instead of vanishing at the hand-over.
    const body = Number.isFinite(flyer.bodyScale) ? flyer.bodyScale : 1;
    bodyScale.makeScale(body, body, body);
    matrix.multiplyMatrices(root.matrix, bodyScale);
    matrix.toArray(out.bodyMatrices, slot * 16);
    out.bodySizes[slot] = body;

    const flat = flyer.flatShade || 0;
    const sweep = flyer.sweep || 0;
    const flex = flyer.foldVelocity || 0;
    const at = slot * 4;
    out.poses[at] = flyer.leftFold || 0;
    out.poses[at + 1] = flyer.rightFold || 0;
    out.poses[at + 2] = sweep;
    out.poses[at + 3] = flex;
    const trailLeft = Number.isFinite(flyer.trailLeft) ? flyer.trailLeft : out.poses[at];
    const trailRight = Number.isFinite(flyer.trailRight) ? flyer.trailRight : out.poses[at + 1];
    out.trails[at] = trailLeft;
    out.trails[at + 1] = trailRight;
    out.trails[at + 2] = sweep;
    out.trails[at + 3] = flex;
    for (let corner = 0; corner < 4; corner++) out.rects[at + corner] = flyer.atlasRect[corner];

    // Distant layers (low over the water) fade into the dark and go soft.
    const farness = Math.max(0, Math.min(1, -(flyer.renderedLayer || 0) / 1.35));
    const sunk = Math.max(0, Math.min(1, -flyer.renderedDepth / 150));
    const blur = Math.min(MAX_BLUR, farness * 1.6 + sunk * .3) * (1 - flat);
    out.looks[at] = flat;
    out.looks[at + 1] = blur;
    out.looks[at + 2] = 1;
    // How far into its resting pose: the wings take on their soft resting shape and shading.
    const rest = Math.max(0, Math.min(1, flyer.restShape || 0)) * (1 - flat);
    out.looks[at + 3] = rest;
    out.galleryShadows[slot] = flyer.galleryBreathing ? rest : 0;
    // A faint smear where the wings were half a frame ago, like a camera's motion blur.
    const travel = Math.max(Math.abs(out.poses[at] - trailLeft), Math.abs(out.poses[at + 1] - trailRight));
    out.trailLooks[at] = flat;
    out.trailLooks[at + 1] = blur + 1.2;
    out.trailLooks[at + 2] = travel < .02 ? 0 : Math.min(1, travel / .3) * .34 * (1 - flat);
    out.trailLooks[at + 3] = rest;

    const brightness = (time < flyer.exciteUntil || flyer.dragging ? 1 : flyer.opacity) * (1 - farness * .62);
    out.colors[slot * 3] = brightness;
    out.colors[slot * 3 + 1] = brightness;
    out.colors[slot * 3 + 2] = brightness;
    out.abdomen[slot] = flyer.abdomenBend || 0;
  });
  return order.length;
}

function instanced(array, size, mesh, name) {
  const attribute = new THREE.InstancedBufferAttribute(array, size);
  attribute.setUsage(THREE.DynamicDrawUsage);
  mesh.geometry.setAttribute(name, attribute);
  return attribute;
}

export default class ButterflyScene {
  constructor(container, flyers) {
    this.container = container;
    this.flyers = flyers;
    this.atlasDirty = false;
    this.imageHandlers = [];

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.domElement.className = 'flight-webgl';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, .1, 2500);
    this.camera.position.z = 900;

    this.scene.add(new THREE.HemisphereLight(0xfff8f0, 0x3a2e24, 2.1));
    const key = new THREE.DirectionalLight(0xffedda, KEY_INTENSITY);
    key.position.copy(KEY_LIGHT);
    this.scene.add(key);
    // Fill from below/behind so undersides are lit too; neutral so wings keep true colour.
    const fill = new THREE.DirectionalLight(0xfff2e4, 1.1);
    fill.position.set(250, -400, 500);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xfff4e8, 1.2);
    rim.position.set(450, -150, -350);
    this.scene.add(rim);

    this.flyers.forEach(flyer => {
      flyer.atlasRect = new Float32Array(4);
    });
    this.buffers = createLayoutBuffers(flyers.length);
    this.createAtlas();
    this.createMeshes();
  }

  createAtlas() {
    const size = Math.min(4096, this.renderer.capabilities.maxTextureSize);
    this.atlasSize = size;
    this.cellSize = size / ATLAS_COLUMNS;
    this.atlasCanvas = document.createElement('canvas');
    this.atlasCanvas.width = size;
    this.atlasCanvas.height = size;
    this.atlasContext = this.atlasCanvas.getContext('2d');
    this.atlas = new THREE.CanvasTexture(this.atlasCanvas);
    // Decoded to linear in the shader (see createWingMaterial), so mipmaps/filtering
    // average in sRGB exactly like the browser does for the flat gallery images.
    this.atlas.colorSpace = THREE.NoColorSpace;
    this.atlas.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    this.flyers.forEach((flyer, index) => {
      const draw = () => {
        const column = index % ATLAS_COLUMNS;
        const row = Math.floor(index / ATLAS_COLUMNS);
        // Generous padding so the depth-blur mip levels don't bleed between cells.
        const padding = Math.max(2, this.cellSize * .05);
        const targetSize = this.cellSize - padding * 2;
        this.atlasContext.drawImage(
          flyer.image,
          column * this.cellSize + padding,
          row * this.cellSize + padding,
          targetSize,
          targetSize
        );
        const rect = flyer.atlasRect;
        rect[0] = (column * this.cellSize + padding) / size;
        rect[1] = 1 - (row * this.cellSize + padding + targetSize) / size;
        rect[2] = targetSize / size;
        rect[3] = targetSize / size;
        this.atlasDirty = true;
      };
      if (flyer.image.complete && flyer.image.naturalWidth) draw();
      else {
        flyer.image.addEventListener('load', draw, { once: true });
        this.imageHandlers.push([flyer.image, draw]);
      }
    });
  }

  createMeshes() {
    const count = this.flyers.length;
    const buffers = this.buffers;
    const geometry = createWingGeometry();

    // Motion-blur trails draw first and don't hide what is behind them.
    this.trailWings = new THREE.InstancedMesh(geometry.clone(), createWingMaterial(this.atlas, { trail: true }), count);
    this.trailWings.renderOrder = 1;
    this.wings = new THREE.InstancedMesh(geometry, createWingMaterial(this.atlas), count);
    this.wings.renderOrder = 2;
    this.bodies = new THREE.InstancedMesh(createBodyGeometry(), createBodyMaterial(), count);

    this.wings.instanceMatrix = new THREE.InstancedBufferAttribute(buffers.wingMatrices, 16);
    this.trailWings.instanceMatrix = new THREE.InstancedBufferAttribute(buffers.wingMatrices, 16);
    this.bodies.instanceMatrix = new THREE.InstancedBufferAttribute(buffers.bodyMatrices, 16);
    this.wings.instanceColor = new THREE.InstancedBufferAttribute(buffers.colors, 3);
    this.trailWings.instanceColor = new THREE.InstancedBufferAttribute(buffers.colors, 3);

    this.attributes = [
      instanced(buffers.rects, 4, this.wings, 'atlasRect'),
      instanced(buffers.poses, 4, this.wings, 'wingPose'),
      instanced(buffers.looks, 4, this.wings, 'wingLook'),
      instanced(buffers.bodySizes, 1, this.wings, 'wingBody'),
      instanced(buffers.galleryShadows, 1, this.wings, 'galleryShadow'),
      instanced(buffers.rects, 4, this.trailWings, 'atlasRect'),
      instanced(buffers.trails, 4, this.trailWings, 'wingPose'),
      instanced(buffers.trailLooks, 4, this.trailWings, 'wingLook'),
      instanced(buffers.bodySizes, 1, this.trailWings, 'wingBody'),
      instanced(buffers.galleryShadows, 1, this.trailWings, 'galleryShadow'),
      instanced(buffers.abdomen, 1, this.bodies, 'abdomenBend')
    ];

    for (const mesh of [this.trailWings, this.wings, this.bodies]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.scene.add(mesh);
    }
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.worldHeight = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.position.z;
    this.worldWidth = this.worldHeight * this.camera.aspect;
    this.unit = this.worldHeight / height;
  }

  render(time) {
    const count = layoutButterflies(this.flyers, {
      cameraZ: this.camera.position.z,
      unit: this.unit,
      worldWidth: this.worldWidth,
      worldHeight: this.worldHeight
    }, this.buffers, time);
    for (const mesh of [this.trailWings, this.wings, this.bodies]) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    for (const attribute of this.attributes) attribute.needsUpdate = true;
    if (this.atlasDirty) {
      this.atlas.needsUpdate = true;
      this.atlasDirty = false;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.imageHandlers.forEach(([image, handler]) => image.removeEventListener('load', handler));
    const geometries = new Set();
    const materials = new Set();
    this.scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    this.atlas.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
