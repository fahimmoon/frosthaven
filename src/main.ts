import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { InfoViewMode, TerraformTool, WorldGrid } from './world/WorldGrid';
import { TerrainRenderer } from './world/TerrainRenderer';

const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;

// --- Renderer ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

// --- Scene & Sky ---
const scene = new THREE.Scene();
const cDaySky = new THREE.Color('#7cb8ea');
const cSunsetSky = new THREE.Color('#df9168');
const cNightSky = new THREE.Color('#0c172a');
const skyColor = cDaySky.clone();
scene.background = skyColor;
const fog = new THREE.FogExp2(skyColor.getHex(), 0.0018);
scene.fog = fog;

// --- Camera & OrbitControls ---
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 620);
camera.position.set(54, 62, 88);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = false;
controls.panSpeed = 1.15;
controls.zoomSpeed = 1.15;
controls.rotateSpeed = 0.72;
controls.touches = {
  ONE: THREE.TOUCH.PAN,
  TWO: THREE.TOUCH.DOLLY_ROTATE
};
controls.minPolarAngle = Math.PI * 0.08;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 12;
controls.maxDistance = 240;
controls.target.set(0, 6, 4);
controls.update();

// --- Lighting Rig ---
const hemiLight = new THREE.HemisphereLight(0xdaf0ff, 0x3f5438, 0.92);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff6e5, 1.85);
sunLight.position.set(70, 95, 45);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 360;
const sb = 155;
sunLight.shadow.camera.left = -sb;
sunLight.shadow.camera.right = sb;
sunLight.shadow.camera.top = sb;
sunLight.shadow.camera.bottom = -sb;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// --- Core World Stack: Mesh · Fluids · Masks · Grid ---
const world = new WorldGrid();
const terrain = new TerrainRenderer(world);
scene.add(terrain.group);

// --- Interaction & UI State ---
let activeTool: TerraformTool = 'none';
let activeView: InfoViewMode = 'normal';
let brushRadius = 12;
let brushStrength = 0.8;
let timeOfDay = 11.5;
let isSculpting = false;
let levelAnchorY = 5.0;
let forestRefreshPending = false;
let lastHitWorld: THREE.Vector3 | null = null;

// --- DOM Elements ---
const elSoil = document.getElementById('stat-soil')!;
const elTiles = document.getElementById('stat-tiles')!;
const elClock = document.getElementById('stat-clock')!;
const elSunSlider = document.getElementById('sun-slider') as HTMLInputElement;
const elBrushRadius = document.getElementById('brush-radius') as HTMLInputElement;
const elBrushStrength = document.getElementById('brush-strength') as HTMLInputElement;
const btnTilesToggle = document.getElementById('btn-tiles-toggle')!;

const elTeleBuildable = document.getElementById('tele-buildable')!;
const elTeleElev = document.getElementById('tele-elev')!;
const elTeleSlope = document.getElementById('tele-slope')!;
const elTeleWater = document.getElementById('tele-water')!;
const elTeleGw = document.getElementById('tele-gw')!;
const elTeleWind = document.getElementById('tele-wind')!;
const elTeleLv = document.getElementById('tele-lv')!;
const elTeleRes = document.getElementById('tele-res')!;

function updateHeaderStats(): void {
  elSoil.textContent = `${world.soilBalance.toLocaleString()} m³`;
  const unlockedCount = world.unlockedTiles.filter(Boolean).length;
  elTiles.textContent = `${unlockedCount} / ${world.unlockedTiles.length}`;
}

function setTool(tool: TerraformTool): void {
  activeTool = tool;
  document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
  // Automatically show crisp topographic contour lines while terraforming (just like Cities: Skylines!)
  terrain.setContourOpacity(activeView === 'contours' || tool !== 'none' ? 0.78 : 0.0);
  if (tool === 'none') {
    terrain.updateBrushRing(0, 0, brushRadius, false);
  }
}

function setInfoView(view: InfoViewMode): void {
  activeView = view;
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  terrain.setInfoView(view);
  terrain.setContourOpacity(view === 'contours' || activeTool !== 'none' ? 0.78 : 0.0);
}

document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => setTool(btn.dataset.tool as TerraformTool));
});

document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => setInfoView(btn.dataset.view as InfoViewMode));
});

btnTilesToggle.addEventListener('click', () => {
  const next = !terrain.isTileOverlayVisible();
  terrain.setTileOverlayVisible(next);
  btnTilesToggle.classList.toggle('active', next);
});

elBrushRadius.addEventListener('input', () => {
  brushRadius = Number(elBrushRadius.value);
});
elBrushStrength.addEventListener('input', () => {
  brushStrength = Number(elBrushStrength.value);
});
elSunSlider.addEventListener('input', () => {
  timeOfDay = Number(elSunSlider.value);
  const hh = Math.floor(timeOfDay);
  const mm = Math.round((timeOfDay - hh) * 60);
  elClock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
});

// --- Raycasting & Sculpting ---
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function raycastTerrain(ev: PointerEvent): THREE.Vector3 | null {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObject(terrain.terrainMesh, false);
  return hits.length > 0 ? hits[0].point : null;
}

function updateTelemetryAt(pt: THREE.Vector3): void {
  const s = world.sampleAtWorld(pt.x, pt.z);
  elTeleElev.textContent = `${s.height.toFixed(1)} m`;
  const slopePct = Math.round(s.slope * 100);
  elTeleSlope.textContent = `${slopePct}%`;
  elTeleWater.textContent =
    s.waterDepth > 0.05 ? `${s.waterDepth.toFixed(2)} m · ${s.flowSpeed.toFixed(1)} m/s` : 'Dry';
  elTeleGw.textContent = `${Math.round(s.groundwater * 100)}%`;
  elTeleWind.textContent = `${s.windSpeed.toFixed(1)} m/s`;
  elTeleLv.textContent = `$${Math.round(s.landValue)}`;

  if (s.waterDepth > 0.12) {
    elTeleBuildable.textContent = 'River / Flooded';
    elTeleBuildable.className = 'tele-badge danger';
  } else if (s.slope > 0.42) {
    elTeleBuildable.textContent = 'Steep Cliff';
    elTeleBuildable.className = 'tele-badge danger';
  } else if (s.slope > 0.18) {
    elTeleBuildable.textContent = 'Moderate Slope';
    elTeleBuildable.className = 'tele-badge warn';
  } else {
    elTeleBuildable.textContent = s.tileUnlocked ? 'Buildable' : 'Locked Tile';
    elTeleBuildable.className = s.tileUnlocked ? 'tele-badge' : 'tele-badge warn';
  }

  const deposits: string[] = [];
  if (s.fertile > 0.35) deposits.push(`Fertile ${Math.round(s.fertile * 100)}%`);
  if (s.forest > 0.4) deposits.push(`Forest ${Math.round(s.forest * 100)}%`);
  if (s.ore > 0.15) deposits.push(`Ore ${Math.round(s.ore * 100)}%`);
  if (s.oil > 0.15) deposits.push(`Oil ${Math.round(s.oil * 100)}%`);
  elTeleRes.textContent = deposits.length > 0 ? deposits.join(' · ') : 'Alluvial Valley Ground';
}

canvas.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0) return;
  const pt = raycastTerrain(ev);
  if (!pt) return;
  lastHitWorld = pt;

  // Clicking a map tile while Map Tiles overlay is active toggles tile unlock!
  if (activeTool === 'none' && terrain.isTileOverlayVisible()) {
    const tIdx = world.getTileIndexAtWorld(pt.x, pt.z);
    world.toggleTileUnlock(tIdx);
    terrain.rebuildTileOverlay();
    updateHeaderStats();
    return;
  }

  if (activeTool !== 'none') {
    isSculpting = true;
    controls.enabled = false;
    levelAnchorY = world.sampleAtWorld(pt.x, pt.z).height;
    if (activeTool === 'water_source') {
      world.applyTerraform('water_source', pt.x, pt.z, brushRadius, brushStrength, 0.05);
      isSculpting = false;
      controls.enabled = true;
    }
  }
});

canvas.addEventListener('pointermove', (ev) => {
  const pt = raycastTerrain(ev);
  if (!pt) {
    terrain.updateBrushRing(0, 0, brushRadius, false);
    return;
  }
  lastHitWorld = pt;
  updateTelemetryAt(pt);

  if (activeTool !== 'none') {
    const color =
      activeTool === 'water_source'
        ? 0x38d9ff
        : activeTool === 'lower'
        ? 0xff9b54
        : activeTool === 'level'
        ? 0xf5d451
        : 0x3ee2b4;
    terrain.updateBrushRing(
      pt.x,
      pt.z,
      activeTool === 'water_source' ? 6 : brushRadius,
      true,
      color
    );
  }
});

window.addEventListener('pointerup', () => {
  if (isSculpting) {
    isSculpting = false;
    controls.enabled = true;
    if (forestRefreshPending) {
      forestRefreshPending = false;
      terrain.rebuildForests();
    }
  }
});

// --- Keyboard Shortcuts & WASD Panning ---
const pressedKeys = new Set<string>();
const panForward = new THREE.Vector3();
const panRight = new THREE.Vector3();
const panDelta = new THREE.Vector3();

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) {
    pressedKeys.add(k);
    return;
  }
  if (ev.repeat) return;
  if (k === 'escape') setTool('none');
  else if (k === '1') setTool('raise');
  else if (k === '2') setTool('lower');
  else if (k === '3') setTool('level');
  else if (k === '4') setTool('smooth');
  else if (k === '5') setTool('water_source');
  else if (k === '[') {
    brushRadius = Math.max(4, brushRadius - 2);
    elBrushRadius.value = String(brushRadius);
  } else if (k === ']') {
    brushRadius = Math.min(28, brushRadius + 2);
    elBrushRadius.value = String(brushRadius);
  }
});

window.addEventListener('keyup', (ev) => pressedKeys.delete(ev.key.toLowerCase()));
window.addEventListener('blur', () => pressedKeys.clear());
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Main Real-Time Simulation & Render Loop ---
const clock = new THREE.Clock();
let waterTickAccum = 0;

function updateSunlight(): void {
  const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
  const elev = Math.sin(sunAngle);
  const dayT = THREE.MathUtils.clamp((elev + 0.14) / 0.72, 0, 1);
  const twilightT = Math.exp(-Math.pow((elev - 0.04) / 0.2, 2));

  skyColor.copy(cNightSky).lerp(cDaySky, dayT).lerp(cSunsetSky, twilightT * 0.6);
  fog.color.copy(skyColor);

  sunLight.position.set(Math.cos(sunAngle) * 115, Math.max(18, elev * 105 + 18), 52);
  sunLight.intensity = THREE.MathUtils.lerp(0.35, 1.9, dayT);
  hemiLight.intensity = THREE.MathUtils.lerp(0.28, 0.95, dayT);
}

updateHeaderStats();

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  // 1. Live Terraforming Brush Stroke
  if (isSculpting && lastHitWorld && activeTool !== 'none' && activeTool !== 'water_source') {
    world.applyTerraform(
      activeTool,
      lastHitWorld.x,
      lastHitWorld.z,
      brushRadius,
      brushStrength,
      dt,
      levelAnchorY
    );
    forestRefreshPending = true;
    updateHeaderStats();
    updateTelemetryAt(lastHitWorld);
  }

  // 2. Real-Time 2D Shallow-Water River Physics (30Hz sub-stepped for silky 60fps!)
  waterTickAccum += dt;
  if (waterTickAccum >= 0.033) {
    world.stepWaterPhysics(Math.min(0.06, waterTickAccum));
    terrain.syncWaterGeometry(elapsed);
    waterTickAccum = 0;
  }

  // 3. Sync 3D Terrain Mesh whenever Heightmap is Edited
  if (world.terrainDirty) {
    world.terrainDirty = false;
    terrain.syncTerrainGeometry();
  }

  // 4. Sunlight & WASD Camera Panning
  updateSunlight();

  if (pressedKeys.size > 0) {
    camera.getWorldDirection(panForward);
    panForward.y = 0;
    panForward.normalize();
    panRight.crossVectors(panForward, camera.up).normalize();
    panDelta.set(0, 0, 0);
    if (pressedKeys.has('w') || pressedKeys.has('arrowup')) panDelta.add(panForward);
    if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) panDelta.sub(panForward);
    if (pressedKeys.has('d') || pressedKeys.has('arrowright')) panDelta.add(panRight);
    if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) panDelta.sub(panRight);
    if (panDelta.lengthSq() > 0) {
      panDelta.normalize().multiplyScalar((24 + camera.position.y * 0.45) * dt);
      controls.target.add(panDelta);
      camera.position.add(panDelta);
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();
