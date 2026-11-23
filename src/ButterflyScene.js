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
    sheen: .3,
    sheenRoughness: .8,
    sheenColor: new THREE.Color(0x91a7ba)
  });

  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 atlasRect;\nvarying vec4 vAtlasRect;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvAtlasRect = atlasRect;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vAtlasRect;')
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D(map, vMapUv * vAtlasRect.zw + vAtlasRect.xy);
          diffuseColor *= sampledDiffuseColor;
        #endif
      `);
  };
  material.customProgramCacheKey = () => 'butterfly-atlas';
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

    this.scene.add(new THREE.HemisphereLight(0xdcecff, 0x21170f, 2.25));
    const key = new THREE.DirectionalLight(0xffedda, 3.1);
    key.position.set(-350, 500, 700);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x8bbcff, 1.8);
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
    this.atlas.colorSpace = THREE.SRGBColorSpace;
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
      if (!flyer.image.complete || !flyer.image.naturalWidth) {
        this.leftWings.setMatrixAt(index, HIDDEN_MATRIX);
        this.rightWings.setMatrixAt(index, HIDDEN_MATRIX);
        this.bodies.setMatrixAt(index, HIDDEN_MATRIX);
        continue;
      }

      const width = flyer.renderedWidth;
      const height = flyer.renderedHeight;
      const depth = flyer.depth * this.unit;
      const perspective = (this.camera.position.z - depth) / this.camera.position.z;
      root.position.set(
        (flyer.x - .5) * this.worldWidth * perspective,
        (.5 - flyer.y) * this.worldHeight * perspective - flyer.renderedBob * this.unit,
        depth
      );
      root.scale.set(width * this.unit * perspective, height * this.unit * perspective, width * this.unit * perspective);
      root.rotation.set(
        THREE.MathUtils.degToRad(flyer.renderedPitch),
        flyer.bank,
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
      this.bodies.setMatrixAt(index, root.matrix);

      const brightness = time < flyer.exciteUntil || flyer.dragging ? 1 : flyer.opacity;
      this.color.setScalar(brightness);
      this.leftWings.setColorAt(index, this.color);
      this.rightWings.setColorAt(index, this.color);
    }

    this.leftWings.instanceMatrix.needsUpdate = true;
    this.rightWings.instanceMatrix.needsUpdate = true;
    this.bodies.instanceMatrix.needsUpdate = true;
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
