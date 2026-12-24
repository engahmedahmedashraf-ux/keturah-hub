import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';

const TOWER_PLOTS = [
  { id: 'G-01', x: -71, z: -7, width: 12, depth: 13, floors: 9 },
  { id: 'G-02', x: -47, z: -31, width: 12, depth: 13, floors: 10 },
  { id: 'F', x: -26, z: -34, width: 11, depth: 12, floors: 11 },
  { id: 'C-02', x: -23, z: -7, width: 12, depth: 13, floors: 9 },
  { id: 'C-03', x: 1, z: -7, width: 12, depth: 13, floors: 10 },
  { id: 'C-04', x: 25, z: -7, width: 12, depth: 13, floors: 9 },
  { id: 'B-01', x: 51, z: -7, width: 12, depth: 13, floors: 10 },
  { id: 'B-02', x: 76, z: -7, width: 12, depth: 13, floors: 9 },
];

const VILLA_PLOTS = Array.from({ length: 12 }, (_, index) => ({
  id: `M-${String(13 - index).padStart(2, '0')}`,
  x: -82 + index * 14.9,
  z: 15,
  width: 10.8,
  depth: 11.5,
}));

const PLOT_INFO = new Map([
  ...TOWER_PLOTS.map((plot) => [plot.id, { ...plot, kind: 'Residential tower', floors: plot.floors }]),
  ...VILLA_PLOTS.map((plot) => [plot.id, { ...plot, kind: 'Waterfront villa', floors: 2 }]),
]);

export function mountProgressVisualization(root) {
  if (!root || root.dataset.sceneMounted === 'true') return;

  const canvas = root.querySelector('[data-progress-canvas]');
  const status = root.querySelector('[data-scene-status]');
  if (!canvas) return;

  root.dataset.sceneMounted = 'true';

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    root.dataset.sceneMounted = 'false';
    if (status) status.textContent = 'WebGL is not available in this browser. Try opening the preview in a browser with 3D graphics enabled.';
    return;
  }

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.domElement.className = 'progress-label-layer';
  labelRenderer.domElement.setAttribute('aria-hidden', 'true');
  root.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc6d3d2);
  scene.fog = new THREE.Fog(0xc6d3d2, 320, 820);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 800);
  camera.position.set(0, 104, 142);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.matchMedia('(pointer: coarse)').matches ? 1.35 : 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const hemisphere = new THREE.HemisphereLight(0xd9eeff, 0x3e4931, 2.15);
  scene.add(hemisphere);

  const sunlight = new THREE.DirectionalLight(0xffedcf, 3.15);
  sunlight.position.set(-76, 118, 84);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  sunlight.shadow.camera.left = -140;
  sunlight.shadow.camera.right = 140;
  sunlight.shadow.camera.top = 145;
  sunlight.shadow.camera.bottom = -145;
  sunlight.shadow.camera.near = 1;
  sunlight.shadow.camera.far = 350;
  sunlight.shadow.bias = -0.00018;
  sunlight.shadow.normalBias = 0.035;
  scene.add(sunlight);

  const ambient = new THREE.AmbientLight(0xffffff, 0.28);
  scene.add(ambient);

  const textureLoader = new THREE.TextureLoader();
  const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const loadTiledTexture = (url, repeatX, repeatY) => {
    const texture = textureLoader.load(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = maxAnisotropy;
    return texture;
  };
  const groundTexture = loadTiledTexture('/textures/resort-landscape.png', 22, 22);
  const waterTexture = loadTiledTexture('/textures/marina-water.png', 16, 14);
  const facadeTexture = loadTiledTexture('/textures/waterfront-facade.png', 2.1, 1);
  facadeTexture.wrapT = THREE.ClampToEdgeWrapping;
  const facadeMaterial = new THREE.MeshStandardMaterial({
    map: facadeTexture,
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  const standardMaterials = {
    ground: new THREE.MeshStandardMaterial({ map: groundTexture, color: 0xffffff, roughness: 1 }),
    water: new THREE.MeshStandardMaterial({ map: waterTexture, color: 0xffffff, roughness: 0.52, metalness: 0.02 }),
    promenade: new THREE.MeshStandardMaterial({ color: 0xd1cbbb, roughness: 0.88 }),
    road: new THREE.MeshStandardMaterial({ color: 0x333b3b, roughness: 0.94 }),
    roadLine: new THREE.MeshStandardMaterial({ color: 0xd6d0b8, roughness: 0.86 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x8a8d7c, roughness: 0.9 }),
    pier: new THREE.MeshStandardMaterial({ color: 0x80694a, roughness: 0.9 }),
    boat: new THREE.MeshStandardMaterial({ color: 0xf1eee4, roughness: 0.5 }),
  };

  const batchSpecs = {
    concrete: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.74 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.42 }),
    balcony: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 }),
    rail: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.52 }),
    roof: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
    pool: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.16 }),
  };

  const batchParts = Object.fromEntries(Object.keys(batchSpecs).map((key) => [key, []]));
  const pickableMeshes = [];
  const plotBounds = new Map();
  const buildingFootprints = [];
  const facadePanels = [];
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();
  const identityQuaternion = new THREE.Quaternion();

  function addPart(kind, plotId, x, y, z, width, height, depth, color) {
    batchParts[kind].push({ plotId, x, y, z, width, height, depth, color });
  }

  function addStaticBox(material, x, y, z, width, height, depth, options = {}) {
    const mesh = new THREE.Mesh(unitBox, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.castShadow = Boolean(options.castShadow);
    mesh.receiveShadow = options.receiveShadow !== false;
    scene.add(mesh);
    return mesh;
  }

  function addGroundPlane(material, x, y, z, width, depth) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  function addPlotLabel(text, x, y, z) {
    const element = document.createElement('span');
    element.className = `progress-asset-label ${text.startsWith('M-') ? 'progress-asset-label--villa' : 'progress-asset-label--tower'}`;
    element.textContent = text;

    const label = new CSS2DObject(element);
    label.position.set(x, y, z);
    scene.add(label);
  }

  function addFacadePanel(x, y, z, width, height, rotationY = 0) {
    facadePanels.push({ x, y, z, width, height, rotationY });
  }

  function registerPlot(plot, maxY, labelY) {
    plotBounds.set(plot.id, new THREE.Box3(
      new THREE.Vector3(plot.x - plot.width / 2 - 1.8, 0, plot.z - plot.depth / 2 - 1.8),
      new THREE.Vector3(plot.x + plot.width / 2 + 1.8, maxY, plot.z + plot.depth / 2 + 2.4),
    ));
    buildingFootprints.push({ id: plot.id, x: plot.x, z: plot.z, width: plot.width, depth: plot.depth, entryWidth: plot.id.startsWith('M-') ? 2.4 : 3.2 });
    addPlotLabel(plot.id, plot.x, labelY, plot.z);
  }

  function buildTower(plot, index) {
    const lobbyHeight = 3.6;
    const floorHeight = 3.05;
    const frontZ = plot.z + plot.depth / 2;
    const bodyColor = index % 2 === 0 ? 0xe2e5df : 0xd7ddd9;
    const glassColor = index % 3 === 0 ? 0x577b86 : 0x638690;

    addPart('balcony', plot.id, plot.x, 0.18, plot.z, plot.width + 2.2, 0.36, plot.depth + 2.2, 0xb6b9ac);
    addPart('balcony', plot.id, plot.x, lobbyHeight, plot.z, plot.width + 1.1, 0.32, plot.depth + 1.1, 0xe4e5dc);
    addPart('balcony', plot.id, plot.x, 0.24, frontZ, plot.width + 2.4, 0.22, 1.5, 0xd8d8cc);

    const wallHeight = lobbyHeight - 0.2;
    const wallY = wallHeight / 2 + 0.18;
    const sideWall = 0.48;
    const frontWingWidth = (plot.width - 3.3) / 2;
    addPart('concrete', plot.id, plot.x - plot.width / 2 + sideWall / 2, wallY, plot.z, sideWall, wallHeight, plot.depth, bodyColor);
    addPart('concrete', plot.id, plot.x + plot.width / 2 - sideWall / 2, wallY, plot.z, sideWall, wallHeight, plot.depth, bodyColor);
    addPart('concrete', plot.id, plot.x - 1.65 - frontWingWidth / 2, wallY, frontZ, frontWingWidth, wallHeight, 0.38, bodyColor);
    addPart('concrete', plot.id, plot.x + 1.65 + frontWingWidth / 2, wallY, frontZ, frontWingWidth, wallHeight, 0.38, bodyColor);
    addPart('glass', plot.id, plot.x, wallY, plot.z - plot.depth / 2, plot.width - 0.9, wallHeight * 0.76, 0.18, glassColor);
    addPart('glass', plot.id, plot.x - plot.width / 2 + 0.35, wallY, frontZ - 0.12, 0.16, wallHeight * 0.68, 0.18, glassColor);
    addPart('glass', plot.id, plot.x + plot.width / 2 - 0.35, wallY, frontZ - 0.12, 0.16, wallHeight * 0.68, 0.18, glassColor);
    addPart('concrete', plot.id, plot.x, lobbyHeight - 0.18, plot.z, plot.width + 1.25, 0.35, plot.depth + 1.25, 0xe7e7df);

    for (let floor = 0; floor < plot.floors; floor += 1) {
      const profile = [0.88, 0.94, 1, 0.96, 0.91, 0.86, 0.9, 0.98, 0.93, 0.87];
      const ratio = profile[(floor + index) % profile.length];
      const floorWidth = plot.width * ratio;
      const floorDepth = plot.depth * (0.9 + ((floor + index) % 3) * 0.035);
      const offsetX = Math.sin((floor + index) * 0.7) * 0.34;
      const offsetZ = Math.cos((floor + index) * 0.45) * 0.24;
      const floorBaseY = lobbyHeight + floor * floorHeight;
      const windowY = floorBaseY + 1.55;
      const tint = floor % 3 === 0 ? 0x86a3a6 : glassColor;

      addPart('glass', plot.id, plot.x + offsetX, windowY, plot.z + offsetZ, floorWidth * 0.86, 2.44, floorDepth * 0.78, tint);
      addPart('concrete', plot.id, plot.x + offsetX, floorBaseY + 0.08, plot.z + offsetZ, floorWidth + 0.9, 0.28, floorDepth + 0.9, bodyColor);
      addPart('balcony', plot.id, plot.x + offsetX, floorBaseY + 0.56, plot.z + offsetZ + floorDepth * 0.55, floorWidth * 0.84, 0.14, 1.45, 0xe6e5dc);
      addPart('rail', plot.id, plot.x + offsetX, floorBaseY + 1.03, plot.z + offsetZ + floorDepth * 1.02, floorWidth * 0.82, 0.72, 0.08, 0xb8c8c8);
      addPart('balcony', plot.id, plot.x + offsetX + floorWidth * 0.53, floorBaseY + 0.56, plot.z + offsetZ, 1.4, 0.14, floorDepth * 0.66, 0xe6e5dc);
      addPart('rail', plot.id, plot.x + offsetX + floorWidth * 1.02, floorBaseY + 1.02, plot.z + offsetZ, 0.08, 0.7, floorDepth * 0.64, 0xb8c8c8);
      addPart('concrete', plot.id, plot.x + offsetX - floorWidth * 0.42, windowY, plot.z + offsetZ, 0.26, 2.5, floorDepth * 0.82, 0xe5e6df);

      const frontFace = plot.z + offsetZ + floorDepth * 0.39 + 0.035;
      const backFace = plot.z + offsetZ - floorDepth * 0.39 - 0.035;
      const sideFace = floorWidth * 0.43 + 0.035;
      addFacadePanel(plot.x + offsetX, windowY, frontFace, floorWidth * 0.86, 2.38);
      addFacadePanel(plot.x + offsetX, windowY, backFace, floorWidth * 0.86, 2.38, Math.PI);
      addFacadePanel(plot.x + offsetX - sideFace, windowY, plot.z + offsetZ, floorDepth * 0.78, 2.38, -Math.PI / 2);
      addFacadePanel(plot.x + offsetX + sideFace, windowY, plot.z + offsetZ, floorDepth * 0.78, 2.38, Math.PI / 2);
    }

    const towerTop = lobbyHeight + plot.floors * floorHeight;
    addPart('roof', plot.id, plot.x, towerTop + 0.22, plot.z, plot.width * 0.9, 0.36, plot.depth * 0.88, 0x617d4f);
    addPart('roof', plot.id, plot.x - plot.width * 0.25, towerTop + 0.62, plot.z - plot.depth * 0.2, 2.2, 0.55, 2.1, 0x557548);
    addPart('roof', plot.id, plot.x + plot.width * 0.28, towerTop + 0.62, plot.z + plot.depth * 0.18, 2.4, 0.55, 2.3, 0x678552);

    registerPlot(plot, towerTop + 2.2, towerTop + 1.85);
  }

  function buildVilla(plot, index) {
    const wallColor = index % 2 === 0 ? 0xe8e4da : 0xd8dedb;
    const frontZ = plot.z + plot.depth / 2;
    const wallHeight = 3.05;
    const wallY = wallHeight / 2;
    const entryWidth = 2.4;
    const frontWingWidth = (plot.width - entryWidth) / 2;

    addPart('balcony', plot.id, plot.x, 0.12, plot.z, plot.width + 1.1, 0.24, plot.depth + 1.1, 0xc0bfb3);
    addPart('concrete', plot.id, plot.x, 0.18, plot.z - plot.depth / 2, plot.width, 0.36, 0.28, wallColor);
    addPart('concrete', plot.id, plot.x - plot.width / 2 + 0.22, wallY, plot.z, 0.44, wallHeight, plot.depth, wallColor);
    addPart('concrete', plot.id, plot.x + plot.width / 2 - 0.22, wallY, plot.z, 0.44, wallHeight, plot.depth, wallColor);
    addPart('concrete', plot.id, plot.x - entryWidth / 2 - frontWingWidth / 2, wallY, frontZ, frontWingWidth, wallHeight, 0.3, wallColor);
    addPart('concrete', plot.id, plot.x + entryWidth / 2 + frontWingWidth / 2, wallY, frontZ, frontWingWidth, wallHeight, 0.3, wallColor);
    addPart('glass', plot.id, plot.x - 3.05, wallY, frontZ + 0.02, 2.3, 2.15, 0.14, 0x68858a);
    addPart('glass', plot.id, plot.x + 3.05, wallY, frontZ + 0.02, 2.3, 2.15, 0.14, 0x68858a);
    addPart('concrete', plot.id, plot.x, wallHeight + 0.12, plot.z, plot.width + 0.9, 0.32, plot.depth + 0.9, 0xf0eee5);
    addPart('roof', plot.id, plot.x - 2.7, wallHeight + 0.42, plot.z - 2.6, 2.6, 0.28, 2.4, 0x5e7b4a);
    addPart('roof', plot.id, plot.x + 2.8, wallHeight + 0.42, plot.z + 2.3, 2.1, 0.28, 2, 0x63824c);
    addPart('pool', plot.id, plot.x, 0.08, plot.z + plot.depth / 2 + 3.2, 4.2, 0.13, 5.4, 0x478595);
    addPart('balcony', plot.id, plot.x - 4.5, 0.18, plot.z + plot.depth / 2 + 3.2, 0.5, 0.35, 5.8, 0xd3cdbd);
    addPart('balcony', plot.id, plot.x + 4.5, 0.18, plot.z + plot.depth / 2 + 3.2, 0.5, 0.35, 5.8, 0xd3cdbd);

    registerPlot(plot, wallHeight + 1.8, wallHeight + 1.75);
  }

  function buildGround() {
    addGroundPlane(standardMaterials.ground, 0, -0.48, -440, 1000, 1000);
    addGroundPlane(standardMaterials.water, 0, -0.32, 500, 1000, 900);

    addStaticBox(standardMaterials.promenade, 0, -0.04, 35.2, 204, 0.32, 6.2);
    addStaticBox(standardMaterials.stone, 0, -0.09, 39.1, 204, 0.5, 1.2);
    addStaticBox(standardMaterials.road, 0, -0.12, -46, 204, 0.24, 7.2);
    addStaticBox(standardMaterials.road, 0, -0.12, 3.2, 196, 0.24, 4.2);
    addStaticBox(standardMaterials.road, -94, -0.1, -10, 5.2, 0.2, 69);
    addStaticBox(standardMaterials.road, 94, -0.1, -10, 5.2, 0.2, 69);

    for (let index = 0; index < 23; index += 1) {
      const x = -97 + index * 8.8;
      addStaticBox(standardMaterials.roadLine, x, 0.015, -46, 3.2, 0.025, 0.16);
    }

    for (let index = 0; index < 8; index += 1) {
      const x = -84 + index * 24;
      addStaticBox(standardMaterials.pier, x, 0.03, 52.3, 1.25, 0.26, 18.5, { castShadow: true });
      for (const side of [-0.42, 0.42]) {
        addStaticBox(standardMaterials.pier, x + side, -0.1, 49.5, 0.17, 1.1, 0.17);
        addStaticBox(standardMaterials.pier, x + side, -0.1, 58.7, 0.17, 1.1, 0.17);
      }
    }

    for (let index = 0; index < 5; index += 1) {
      const x = -63 + index * 31;
      addStaticBox(standardMaterials.boat, x, 0.12, 78 + (index % 2) * 12, 2.2, 0.64, 7.5, { castShadow: true });
      addStaticBox(standardMaterials.boat, x, 0.63, 77.7 + (index % 2) * 12, 1.15, 0.55, 2.2);
    }
  }

  function createTrees() {
    let seed = 24122026;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const trees = [];

    for (let index = 0; index < 440; index += 1) {
      const x = -108 + random() * 216;
      const z = -55 - random() * 82;
      trees.push({ x, z, scale: 0.68 + random() * 0.8, shade: random() });
    }

    for (let index = 0; index < 80; index += 1) {
      const x = random() < 0.5 ? -91 - random() * 10 : 91 + random() * 10;
      const z = -39 + random() * 73;
      if (!isNearBuilding(x, z)) trees.push({ x, z, scale: 0.62 + random() * 0.62, shade: random() });
    }

    const trunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.34, 2.8, 10),
      new THREE.MeshStandardMaterial({ color: 0x66513d, roughness: 1 }),
      trees.length,
    );
    const crownMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1.7, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 }),
      trees.length,
    );
    trunkMesh.castShadow = true;
    crownMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    crownMesh.receiveShadow = true;

    const treeColors = [0x344d35, 0x405b37, 0x526b3c, 0x637742, 0x394e33];
    trees.forEach((tree, index) => {
      dummy.position.set(tree.x, 1.35 * tree.scale, tree.z);
      dummy.rotation.set(0, random() * Math.PI, 0);
      dummy.scale.set(tree.scale, tree.scale, tree.scale);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(index, dummy.matrix);

      dummy.position.set(tree.x, 3.1 * tree.scale, tree.z);
      dummy.rotation.set(random() * 0.2, random() * Math.PI, random() * 0.2);
      dummy.scale.set(tree.scale * 1.16, tree.scale * 1.08, tree.scale * 1.16);
      dummy.updateMatrix();
      crownMesh.setMatrixAt(index, dummy.matrix);
      crownMesh.setColorAt(index, new THREE.Color(treeColors[Math.floor(tree.shade * treeColors.length)]));
    });

    trunkMesh.instanceMatrix.needsUpdate = true;
    crownMesh.instanceMatrix.needsUpdate = true;
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
    scene.add(trunkMesh, crownMesh);
  }

  function isNearBuilding(x, z) {
    return [...TOWER_PLOTS, ...VILLA_PLOTS].some((plot) => Math.abs(x - plot.x) < plot.width / 2 + 4 && Math.abs(z - plot.z) < plot.depth / 2 + 5);
  }

  function flushBuildingBatches() {
    Object.entries(batchParts).forEach(([kind, parts]) => {
      if (!parts.length) return;
      const mesh = new THREE.InstancedMesh(unitBox, batchSpecs[kind], parts.length);
      mesh.castShadow = kind === 'concrete' || kind === 'balcony' || kind === 'roof';
      mesh.receiveShadow = true;
      mesh.userData.plotIds = [];

      parts.forEach((part, index) => {
        dummy.position.set(part.x, part.y, part.z);
        dummy.quaternion.copy(identityQuaternion);
        dummy.scale.set(part.width, part.height, part.depth);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        mesh.setColorAt(index, new THREE.Color(part.color));
        mesh.userData.plotIds[index] = part.plotId;
      });

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh);
      pickableMeshes.push(mesh);
    });
  }

  function flushFacadePanels() {
    if (!facadePanels.length) return;
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), facadeMaterial, facadePanels.length);
    mesh.receiveShadow = true;

    facadePanels.forEach((panel, index) => {
      dummy.position.set(panel.x, panel.y, panel.z);
      dummy.rotation.set(0, panel.rotationY, 0);
      dummy.scale.set(panel.width, panel.height, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });

    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }

  function buildSiteModel() {
    buildGround();
    TOWER_PLOTS.forEach(buildTower);
    VILLA_PLOTS.forEach(buildVilla);
    flushBuildingBatches();
    flushFacadePanels();
    createTrees();
  }

  buildSiteModel();

  const orbitControls = new OrbitControls(camera, renderer.domElement);
  orbitControls.enableDamping = true;
  orbitControls.dampingFactor = 0.075;
  orbitControls.enablePan = true;
  orbitControls.screenSpacePanning = true;
  orbitControls.minDistance = 15;
  orbitControls.maxDistance = 265;
  orbitControls.maxPolarAngle = Math.PI * 0.49;
  orbitControls.target.set(0, 9, -27);
  orbitControls.update();

  const selectionTitle = root.querySelector('[data-selected-plot]');
  const selectionDescription = root.querySelector('[data-selected-description]');
  const sceneSelection = root.querySelector('[data-scene-selection]');
  const sceneSelectionDetail = root.querySelector('[data-scene-selection-detail]');
  const plotSelect = root.querySelector('[data-plot-select]');
  const walkPad = root.querySelector('[data-walk-pad]');
  const movementKeys = new Set();
  const keyToMove = new Map([
    ['w', 'forward'], ['arrowup', 'forward'],
    ['s', 'back'], ['arrowdown', 'back'],
    ['a', 'left'], ['arrowleft', 'left'],
    ['d', 'right'], ['arrowright', 'right'],
  ]);
  const walkDirection = new THREE.Vector3();
  const walkRight = new THREE.Vector3();
  const walkMovement = new THREE.Vector3();

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clock = new THREE.Clock();
  let selectedPlotId = '';
  let selectionHighlight = null;
  let walkMode = false;
  let lookDragging = false;
  let lastPointer = null;
  let pointerStart = null;
  let yaw = 0;
  let pitch = 0;
  let disposed = false;

  function updatePlotSelection(plotId, focusCamera = false) {
    const plot = PLOT_INFO.get(plotId);
    if (!plot) return;
    selectedPlotId = plotId;

    if (selectionTitle) selectionTitle.textContent = `${plot.id} · ${plot.kind}`;
    if (selectionDescription) selectionDescription.textContent = `${plot.floors} levels shown in the concept model. Click a different building or choose another plot to inspect it.`;
    if (sceneSelection) sceneSelection.textContent = `${plot.id} · ${plot.kind}`;
    if (sceneSelectionDetail) sceneSelectionDetail.textContent = `${plot.floors} levels in the navigable concept model.`;
    if (plotSelect && plotSelect.value !== plotId) plotSelect.value = plotId;

    if (selectionHighlight) scene.remove(selectionHighlight);
    const bounds = plotBounds.get(plotId);
    if (bounds) {
      selectionHighlight = new THREE.Box3Helper(bounds.clone(), new THREE.Color(0xeab308));
      scene.add(selectionHighlight);
    }

    if (focusCamera && !walkMode && bounds) {
      const currentDirection = camera.position.clone().sub(orbitControls.target).normalize();
      const target = bounds.getCenter(new THREE.Vector3());
      orbitControls.target.copy(target);
      camera.position.copy(target).add(currentDirection.multiplyScalar(Math.max(plot.width * 3.8, 32)));
      orbitControls.update();
    }
  }

  function populatePlotSelector() {
    if (!plotSelect) return;
    [...TOWER_PLOTS, ...VILLA_PLOTS].forEach((plot) => {
      const option = document.createElement('option');
      option.value = plot.id;
      option.textContent = `${plot.id} · ${plot.id.startsWith('M-') ? 'Villa' : 'Tower'}`;
      plotSelect.append(option);
    });
    plotSelect.addEventListener('change', () => updatePlotSelection(plotSelect.value, true));
  }

  function setSceneMode(mode) {
    walkMode = mode === 'walk';
    orbitControls.enabled = !walkMode;
    root.classList.toggle('is-walking', walkMode);
    if (walkPad) {
      walkPad.classList.toggle('is-visible', walkMode);
      walkPad.setAttribute('aria-hidden', String(!walkMode));
      walkPad.inert = !walkMode;
    }

    root.querySelectorAll('[data-scene-mode]').forEach((button) => {
      const isActive = button.getAttribute('data-scene-mode') === mode;
      button.setAttribute('aria-pressed', String(isActive));
      if (button.getAttribute('data-scene-mode') === 'walk') button.textContent = walkMode ? 'Exit walkthrough' : 'Walkthrough';
    });
    root.querySelectorAll('[data-scene-action^="zoom-"]').forEach((button) => {
      button.disabled = walkMode;
    });

    movementKeys.clear();
    if (walkMode) {
      camera.position.set(0, 1.72, 34);
      yaw = 0;
      pitch = -0.02;
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pitch, yaw, 0);
      if (sceneSelectionDetail) sceneSelectionDetail.textContent = 'Walk between the labeled plots; drag in the scene to look around.';
    } else {
      camera.rotation.order = 'XYZ';
      camera.position.set(0, 104, 142);
      orbitControls.target.set(0, 9, -27);
      orbitControls.update();
      if (sceneSelectionDetail) sceneSelectionDetail.textContent = selectedPlotId ? `${PLOT_INFO.get(selectedPlotId).floors} levels in the navigable concept model.` : 'Click a building or choose a plot from the side panel.';
    }
  }

  function handleSceneButtons(event) {
    const modeButton = event.target.closest('[data-scene-mode]');
    if (modeButton) {
      setSceneMode(modeButton.getAttribute('data-scene-mode'));
      modeButton.blur();
      return;
    }

    const actionButton = event.target.closest('[data-scene-action]');
    if (!actionButton || actionButton.disabled) return;
    const action = actionButton.getAttribute('data-scene-action');

    if (action === 'reset') {
      setSceneMode('orbit');
      if (selectedPlotId) updatePlotSelection(selectedPlotId, false);
      return;
    }

    const offset = camera.position.clone().sub(orbitControls.target);
    offset.multiplyScalar(action === 'zoom-in' ? 0.78 : 1.28);
    const distance = THREE.MathUtils.clamp(offset.length(), orbitControls.minDistance, orbitControls.maxDistance);
    offset.setLength(distance);
    camera.position.copy(orbitControls.target).add(offset);
    orbitControls.update();
  }

  function pickPlot(event) {
    const bounds = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const intersections = raycaster.intersectObjects(pickableMeshes, false);
    const hit = intersections.find((intersection) => intersection.object.userData.plotIds?.[intersection.instanceId]);
    if (hit) updatePlotSelection(hit.object.userData.plotIds[hit.instanceId]);
  }

  function onCanvasPointerDown(event) {
    if (event.button !== 0) return;
    pointerStart = { x: event.clientX, y: event.clientY };
    if (walkMode) {
      lookDragging = true;
      lastPointer = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture?.(event.pointerId);
    }
  }

  function onCanvasPointerMove(event) {
    if (!walkMode || !lookDragging || !lastPointer) return;
    const deltaX = event.clientX - lastPointer.x;
    const deltaY = event.clientY - lastPointer.y;
    lastPointer = { x: event.clientX, y: event.clientY };
    yaw -= deltaX * 0.0042;
    pitch = THREE.MathUtils.clamp(pitch - deltaY * 0.0032, -1.15, 1.05);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  function onCanvasPointerUp(event) {
    lookDragging = false;
    lastPointer = null;
    if (!pointerStart) return;
    const moved = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
    pointerStart = null;
    if (moved < 5) pickPlot(event);
  }

  function isInsideBuilding(x, z) {
    return buildingFootprints.some((plot) => {
      const localX = Math.abs(x - plot.x);
      const localZ = Math.abs(z - plot.z);
      const insideFootprint = localX < plot.width / 2 + 0.35 && localZ < plot.depth / 2 + 0.35;
      const lobbyPassage = localX < plot.entryWidth / 2 && localZ < plot.depth / 2 + 0.7;
      return insideFootprint && !lobbyPassage;
    });
  }

  function moveWalkCamera(delta) {
    const forward = movementKeys.has('forward');
    const backward = movementKeys.has('back');
    const left = movementKeys.has('left');
    const right = movementKeys.has('right');
    if (!forward && !backward && !left && !right) return;

    walkDirection.set(Math.sin(yaw), 0, -Math.cos(yaw));
    walkRight.set(Math.cos(yaw), 0, Math.sin(yaw));
    walkMovement.set(0, 0, 0);
    if (forward) walkMovement.add(walkDirection);
    if (backward) walkMovement.sub(walkDirection);
    if (left) walkMovement.sub(walkRight);
    if (right) walkMovement.add(walkRight);
    if (walkMovement.lengthSq() === 0) return;

    const speed = movementKeys.has('shift') ? 13 : 8;
    walkMovement.normalize().multiplyScalar(speed * delta);
    const nextX = THREE.MathUtils.clamp(camera.position.x + walkMovement.x, -105, 105);
    if (!isInsideBuilding(nextX, camera.position.z)) camera.position.x = nextX;
    const nextZ = THREE.MathUtils.clamp(camera.position.z + walkMovement.z, -137, 38);
    if (!isInsideBuilding(camera.position.x, nextZ)) camera.position.z = nextZ;
  }

  function onKeyDown(event) {
    if (!walkMode) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input, select, textarea, [contenteditable="true"]')) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      event.preventDefault();
      setSceneMode('orbit');
      return;
    }
    if (keyToMove.has(key)) {
      movementKeys.add(keyToMove.get(key));
      event.preventDefault();
    }
    if (key === 'shift') movementKeys.add('shift');
  }

  function onKeyUp(event) {
    if (keyToMove.has(event.key.toLowerCase())) movementKeys.delete(keyToMove.get(event.key.toLowerCase()));
    if (event.key.toLowerCase() === 'shift') movementKeys.delete('shift');
  }

  function bindWalkPad() {
    root.querySelectorAll('[data-move]').forEach((button) => {
      const key = button.getAttribute('data-move');
      const press = (event) => {
        event.preventDefault();
        movementKeys.add(key);
        button.setPointerCapture?.(event.pointerId);
      };
      const release = () => movementKeys.delete(key);
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
    });
  }

  function resizeRenderer() {
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    labelRenderer.setSize(width, height);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    renderer.setAnimationLoop(null);
    resizeObserver.disconnect();
    orbitControls.dispose();
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('pointerdown', onCanvasPointerDown);
    canvas.removeEventListener('pointermove', onCanvasPointerMove);
    canvas.removeEventListener('pointerup', onCanvasPointerUp);
    canvas.removeEventListener('pointercancel', onCanvasPointerUp);
    labelRenderer.domElement.remove();
    renderer.dispose();
  }

  const resizeObserver = new ResizeObserver(resizeRenderer);
  resizeObserver.observe(root);
  resizeRenderer();
  populatePlotSelector();
  bindWalkPad();

  root.querySelector('.progress-scene-controls')?.addEventListener('click', handleSceneButtons);
  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointermove', onCanvasPointerMove);
  canvas.addEventListener('pointerup', onCanvasPointerUp);
  canvas.addEventListener('pointercancel', onCanvasPointerUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);

  if (status) status.classList.add('is-hidden');

  renderer.setAnimationLoop(() => {
    if (!root.isConnected) {
      dispose();
      return;
    }
    if (!root.clientWidth || !root.clientHeight) return;
    const delta = Math.min(clock.getDelta(), 0.05);
    if (walkMode) moveWalkCamera(delta);
    else orbitControls.update();
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  });
}
