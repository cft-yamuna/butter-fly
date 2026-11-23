import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ATLAS_COLUMNS = 16;
const HIDDEN_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);

function createWingGeometry(side) {
  const geometry = new THREE.PlaneGeometry(.5, 1, 10, 16);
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
  return geometry;
}

function tube(points, radius = .004) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 7, radius, 4, false);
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

  const parts = [abdomen, thorax, head];
  for (const side of [-1, 1]) {
    parts.push(tube([
      new THREE.Vector3(side * .014, .165, .026),
      new THREE.Vector3(side * .035, .215, .035),
      new THREE.Vector3(side * .07, .26, .028),
      new THREE.Vector3(side * .09, .275, .018)
    ], .0035));

    for (let leg = 0; leg < 3; leg++) {
      const y = .085 - leg * .055;
      parts.push(tube([
        new THREE.Vector3(side * .025, y, .015),
        new THREE.Vector3(side * .07, y - .035, -.005),
        new THREE.Vector3(side * .105, y - .075, -.025)
      ], .0028));
    }
  }

  const body = mergeGeometries(parts, false);
  parts.forEach(part => part.dispose());
  return body;
}

function createWingMaterial(atlas) {
  const material = new THREE.MeshPhysicalMaterial({
    map: atlas,
    side: THREE.DoubleSide,
    alphaTest: .09,
    roughness: .68,
    metalness: .015,
    clearcoat: .12,
    clearcoatRoughness: .72,
    sheen: .15,
    sheenRoughness: .8,
    sheenColor: new THREE.Color(0xf2e6d8)
  });

  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 atlasRect;\nattribute float flatShade;\nvarying vec4 vAtlasRect;\nvarying float vFlatShade;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvAtlasRect = atlasRect;\nvFlatShade = flatShade;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vAtlasRect;
        varying float vFlatShade;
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
        #ifdef USE_MAP
          // The atlas is sampled as raw sRGB (filtered in sRGB like the browser scales the
          // gallery <img>), then decoded to linear here for the lit 3D shading.
          vec4 sampledDiffuseColor = texture2D(map, vMapUv * vAtlasRect.zw + vAtlasRect.xy);
          wingTexel = sampledDiffuseColor.rgb;
          diffuseColor *= sRGBTransferEOTF(sampledDiffuseColor);
        #endif
      `)
      // Landing on / taking off from a gallery tile: blend from lit 3D shading to the exact
      // look of the flat gallery image, so the hand-over shows no change in contrast.
      .replace('#include <colorspace_fragment>', `
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, galleryWing(wingTexel), vFlatShade);
      `)
      // A little of the wing's own colour glows through, so a wing turned away from
      // the lights keeps its pattern instead of going black or picking up the rim tint.
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * .42;
      `);
  };
  material.customProgramCacheKey = () => 'butterfly-atlas-flat';
  return material;
}

export default class ButterflyScene {
  constructor(container, flyers) {
    this.container = container;
    this.flyers = flyers;
    this.atlasDirty = false;
    this.imageHandlers = [];
    this.root = new THREE.Object3D();
    this.wing = new THREE.Object3D();
    this.matrix = new THREE.Matrix4();
    this.bodyScale = new THREE.Matrix4();
    this.color = new THREE.Color();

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
    const key = new THREE.DirectionalLight(0xffedda, 3.1);
    key.position.set(-350, 500, 700);
    this.scene.add(key);
    // Fill from below/behind so undersides are lit too; neutral so wings keep true colour.
    const fill = new THREE.DirectionalLight(0xfff2e4, 1.1);
    fill.position.set(250, -400, 500);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xfff4e8, 1.2);
    rim.position.set(450, -150, -350);
    this.scene.add(rim);

    this.atlasRects = new Float32Array(flyers.length * 4);
    this.flyers.forEach((flyer, index) => {
      flyer.atlasRect = this.atlasRects.subarray(index * 4, index * 4 + 4);
    });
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
        const padding = Math.max(2, this.cellSize * .016);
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
    this.atlasAttribute = new THREE.InstancedBufferAttribute(this.atlasRects, 4);
    const material = createWingMaterial(this.atlas);
    this.leftWings = new THREE.InstancedMesh(createWingGeometry(-1), material, count);
    this.rightWings = new THREE.InstancedMesh(createWingGeometry(1), material, count);
    this.leftWings.geometry.setAttribute('atlasRect', this.atlasAttribute);
    this.rightWings.geometry.setAttribute('atlasRect', this.atlasAttribute);
    this.flatShades = new Float32Array(count);
    this.flatAttribute = new THREE.InstancedBufferAttribute(this.flatShades, 1);
    this.flatAttribute.setUsage(THREE.DynamicDrawUsage);
    this.leftWings.geometry.setAttribute('flatShade', this.flatAttribute);
    this.rightWings.geometry.setAttribute('flatShade', this.flatAttribute);

    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x211b16, roughness: .82, metalness: .03 });
    this.bodies = new THREE.InstancedMesh(createBodyGeometry(), bodyMaterial, count);

    for (const mesh of [this.leftWings, this.rightWings, this.bodies]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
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
    const { root, wing, matrix } = this;
    for (let index = 0; index < this.flyers.length; index++) {
      const flyer = this.flyers[index];
      if (flyer.hidden || !flyer.image.complete || !flyer.image.naturalWidth) {
        this.leftWings.setMatrixAt(index, HIDDEN_MATRIX);
        this.rightWings.setMatrixAt(index, HIDDEN_MATRIX);
        this.bodies.setMatrixAt(index, HIDDEN_MATRIX);
        continue;
      }

      const width = flyer.renderedWidth;
      const height = flyer.renderedHeight;
      const depth = flyer.renderedDepth * this.unit + (flyer.renderedLayer || 0) * this.camera.position.z;
      const perspective = (this.camera.position.z - depth) / this.camera.position.z;
      root.position.set(
        (flyer.x - .5) * this.worldWidth * perspective,
        (.5 - flyer.y) * this.worldHeight * perspective - flyer.renderedBob * this.unit,
        depth
      );
      root.scale.set(width * this.unit, height * this.unit, width * this.unit);
      root.rotation.set(
        THREE.MathUtils.degToRad(flyer.renderedPitch),
        flyer.renderedBank,
        -(flyer.angle + Math.PI / 2 + flyer.tilt),
        'ZYX'
      );
      root.updateMatrix();

      wing.rotation.set(THREE.MathUtils.degToRad(flyer.feather), flyer.leftFold, 0);
      wing.updateMatrix();
      matrix.multiplyMatrices(root.matrix, wing.matrix);
      this.leftWings.setMatrixAt(index, matrix);

      wing.rotation.set(THREE.MathUtils.degToRad(flyer.feather), -flyer.rightFold, 0);
      wing.updateMatrix();
      matrix.multiplyMatrices(root.matrix, wing.matrix);
      this.rightWings.setMatrixAt(index, matrix);
      // The flat gallery image has no 3D body, so it shrinks away early in a landing (and
      // grows back on take-off) instead of vanishing at the hand-over.
      const bodyScale = Number.isFinite(flyer.bodyScale) ? flyer.bodyScale : 1;
      if (bodyScale <= .001) this.bodies.setMatrixAt(index, HIDDEN_MATRIX);
      else {
        this.bodyScale.makeScale(bodyScale, bodyScale, bodyScale);
        matrix.multiplyMatrices(root.matrix, this.bodyScale);
        this.bodies.setMatrixAt(index, matrix);
      }
      this.flatShades[index] = flyer.flatShade || 0;

      // Distant layers fade into the dark like haze over water.
      const farness = Math.max(0, Math.min(1, -(flyer.renderedLayer || 0) / 1.35));
      const haze = 1 - farness * .62;
      const brightness = (time < flyer.exciteUntil || flyer.dragging ? 1 : flyer.opacity) * haze;
      this.color.setScalar(brightness);
      this.leftWings.setColorAt(index, this.color);
      this.rightWings.setColorAt(index, this.color);
    }

    this.leftWings.instanceMatrix.needsUpdate = true;
    this.rightWings.instanceMatrix.needsUpdate = true;
    this.bodies.instanceMatrix.needsUpdate = true;
    this.flatAttribute.needsUpdate = true;
    if (this.leftWings.instanceColor) this.leftWings.instanceColor.needsUpdate = true;
    if (this.rightWings.instanceColor) this.rightWings.instanceColor.needsUpdate = true;
    this.atlasAttribute.needsUpdate = true;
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
