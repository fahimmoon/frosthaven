import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { InfoViewMode, TerraformTool, WorldGrid } from './world/WorldGrid';
import { TerrainRenderer } from './world/TerrainRenderer';
import { ROAD_SPECS, RoadDrawMode, RoadNetwork, RoadType, Vec3 } from './roads/RoadNetwork';
import { RoadRenderer } from './roads/RoadRenderer';
import { ZoneBuildingManager, ZoneType } from './city/ZoneBuildingManager';
import { CitizenSystem } from './agents/CitizenSystem';
import { TrafficManager } from './roads/TrafficManager';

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

// --- Core Road Graph, RCI Zoning, Citizen Agents & Kinematic Traffic ---
const roadNet = new RoadNetwork(world);
const roadRenderer = new RoadRenderer(roadNet, world);
scene.add(roadRenderer.group);

const zoneMgr = new ZoneBuildingManager(roadNet, world);
scene.add(zoneMgr.group);

const citizenSys = new CitizenSystem(roadNet, world, zoneMgr);
scene.add(citizenSys.group);

const trafficMgr = new TrafficManager(roadNet, world, zoneMgr);
scene.add(trafficMgr.group);

// --- Interaction & UI State ---
let activeTool: TerraformTool = 'none';
let activeRoadType: RoadType | null = null;
let activeZoneTool: ZoneType = 'none';
let busStopToolActive = false;
let roadDrawMode: RoadDrawMode = 'straight';
let roadStartPt: Vec3 | null = null;
let roadControlPt: Vec3 | null = null;
let activeView: InfoViewMode = 'normal';
let showZoning = true;
let selectedCitizenId: number | null = null;

let brushRadius = 12;
let brushStrength = 0.8;
let timeOfDay = 11.5;
let isSculpting = false;
let isZonePainting = false;
let levelAnchorY = 5.0;
let forestRefreshPending = false;
let lastHitWorld: THREE.Vector3 | null = null;

// --- DOM Elements ---
const elPop = document.getElementById('stat-pop')!;
const elRoads = document.getElementById('stat-roads')!;
const elSoil = document.getElementById('stat-soil')!;
const elTiles = document.getElementById('stat-tiles')!;
const elClock = document.getElementById('stat-clock')!;
const elSunSlider = document.getElementById('sun-slider') as HTMLInputElement;
const elBrushRadius = document.getElementById('brush-radius') as HTMLInputElement;
const elBrushStrength = document.getElementById('brush-strength') as HTMLInputElement;
const btnTilesToggle = document.getElementById('btn-tiles-toggle')!;
const btnZoningToggle = document.getElementById('btn-zoning-toggle')!;
const btnCurveMode = document.getElementById('btn-curve-mode')!;
const btnBusStop = document.getElementById('btn-bus-stop')!;
const elCurveModeLabel = document.getElementById('curve-mode-label')!;
const elRoadBanner = document.getElementById('road-banner')!;
const elRoadBannerText = document.getElementById('road-banner-text')!;

const elCitizenCard = document.getElementById('citizen-card')!;
const elCitName = document.getElementById('cit-name')!;
const elCitEdu = document.getElementById('cit-edu')!;
const elCitState = document.getElementById('cit-state')!;
const elCitMode = document.getElementById('cit-mode')!;
const elCitWealth = document.getElementById('cit-wealth')!;
const elCitHappy = document.getElementById('cit-happy')!;
const btnCitClose = document.getElementById('btn-cit-close')!;

const elTeleBuildable = document.getElementById('tele-buildable')!;
const elTeleElev = document.getElementById('tele-elev')!;
const elTeleSlope = document.getElementById('tele-slope')!;
const elTeleWater = document.getElementById('tele-water')!;
const elTeleGw = document.getElementById('tele-gw')!;
const elTeleWind = document.getElementById('tele-wind')!;
const elTeleLv = document.getElementById('tele-lv')!;
const elTeleRes = document.getElementById('tele-res')!;

function updateHeaderStats(): void {
  elPop.textContent = `${citizenSys.getTotalPopulation()} · ${citizenSys.getActivePedestrianCount()} walk`;
  elRoads.textContent = `${roadNet.segments.size} segs · ${trafficMgr.getActiveVehicleCount()} veh`;
  elSoil.textContent = `${world.soilBalance.toLocaleString()} m³`;
  const unlockedCount = world.unlockedTiles.filter(Boolean).length;
  elTiles.textContent = `${unlockedCount} / ${world.unlockedTiles.length}`;
}

function updateCitizenInspector(): void {
  if (selectedCitizenId === null) {
    elCitizenCard.classList.add('hidden');
    return;
  }
  const c = citizenSys.citizens.get(selectedCitizenId);
  if (!c) {
    selectedCitizenId = null;
    elCitizenCard.classList.add('hidden');
    return;
  }
  elCitizenCard.classList.remove('hidden');
  elCitName.textContent = c.name;
  elCitEdu.textContent = `${c.age}y · ${c.education}`;
  elCitState.textContent = c.isJaywalking ? 'Jaywalking!' : c.state.replace(/_/g, ' ');
  elCitMode.textContent = c.mode === 'bus' ? 'City Bus (Multimodal)' : c.mode === 'car' ? 'Personal Car' : 'Walking';
  elCitWealth.textContent = `$${Math.round(c.wealth)}`;
  elCitHappy.textContent = `${Math.round(c.happiness)}%`;
}

function updateContourVisibility(): void {
  const show = activeView === 'contours' || activeTool !== 'none' || activeRoadType !== null;
  terrain.setContourOpacity(show ? 0.72 : 0.0);
}

function clearRoadPlacement(): void {
  roadStartPt = null;
  roadControlPt = null;
  roadRenderer.hidePreview();
}

function clearAllDockHighlights(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll<HTMLButtonElement>('[data-road-type]').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll<HTMLButtonElement>('[data-zone]').forEach((b) => b.classList.remove('active'));
  btnBusStop.classList.remove('active');
}

function setTool(tool: TerraformTool): void {
  activeTool = tool;
  activeRoadType = null;
  activeZoneTool = 'none';
  busStopToolActive = false;
  clearRoadPlacement();
  clearAllDockHighlights();
  elRoadBanner.classList.add('hidden');
  document.querySelector<HTMLButtonElement>(`[data-tool="${tool}"]`)?.classList.add('active');
  updateContourVisibility();
  if (tool === 'none') {
    terrain.updateBrushRing(0, 0, brushRadius, false);
  }
}

function setRoadType(type: RoadType): void {
  activeRoadType = type;
  activeTool = 'none';
  activeZoneTool = 'none';
  busStopToolActive = false;
  clearRoadPlacement();
  clearAllDockHighlights();
  terrain.updateBrushRing(0, 0, brushRadius, false);
  document.querySelector<HTMLButtonElement>(`[data-road-type="${type}"]`)?.classList.add('active');

  const spec = ROAD_SPECS[type];
  elRoadBanner.classList.remove('hidden');
  elRoadBannerText.textContent = `${spec.label} (${spec.speedKmh} km/h · ${roadDrawMode === 'curve' ? 'Curve' : 'Straight'}) · Click start point`;
  updateContourVisibility();
}

function setZoneTool(zone: Exclude<ZoneType, 'none'>): void {
  activeZoneTool = zone;
  activeTool = 'none';
  activeRoadType = null;
  busStopToolActive = false;
  clearRoadPlacement();
  clearAllDockHighlights();
  document.querySelector<HTMLButtonElement>(`[data-zone="${zone}"]`)?.classList.add('active');
  showZoning = true;
  roadRenderer.setShowZoningGrid(true);
  btnZoningToggle.classList.add('active');
  elRoadBanner.classList.remove('hidden');
  elRoadBannerText.textContent = `Paint ${zone.toUpperCase()} Zone · Drag along road zoning cells!`;
  updateContourVisibility();
}

function setBusStopTool(): void {
  busStopToolActive = true;
  activeTool = 'none';
  activeRoadType = null;
  activeZoneTool = 'none';
  clearRoadPlacement();
  clearAllDockHighlights();
  btnBusStop.classList.add('active');
  elRoadBanner.classList.remove('hidden');
  elRoadBannerText.textContent = `Bus Stop · Click near 2+ road junctions to create a live Multimodal Bus Line!`;
  updateContourVisibility();
}

function toggleRoadDrawMode(): void {
  roadDrawMode = roadDrawMode === 'straight' ? 'curve' : 'straight';
  roadControlPt = null;
  elCurveModeLabel.textContent = roadDrawMode === 'curve' ? 'Curve' : 'Straight';
  btnCurveMode.classList.toggle('active', roadDrawMode === 'curve');
  if (activeRoadType) {
    const spec = ROAD_SPECS[activeRoadType];
    elRoadBannerText.textContent = `${spec.label} (${roadDrawMode === 'curve' ? 'Curve: Start → Bend → End' : 'Straight: Start → End'})`;
  }
}

function setInfoView(view: InfoViewMode): void {
  activeView = view;
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  terrain.setInfoView(view);
  updateContourVisibility();
}

document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => setTool(btn.dataset.tool as TerraformTool));
});
document.querySelectorAll<HTMLButtonElement>('[data-road-type]').forEach((btn) => {
  btn.addEventListener('click', () => setRoadType(btn.dataset.roadType as RoadType));
});
document.querySelectorAll<HTMLButtonElement>('[data-zone]').forEach((btn) => {
  btn.addEventListener('click', () => setZoneTool(btn.dataset.zone as Exclude<ZoneType, 'none'>));
});
btnBusStop.addEventListener('click', setBusStopTool);
btnCurveMode.addEventListener('click', toggleRoadDrawMode);
btnCitClose.addEventListener('click', () => {
  selectedCitizenId = null;
  updateCitizenInspector();
});

document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => setInfoView(btn.dataset.view as InfoViewMode));
});

btnTilesToggle.addEventListener('click', () => {
  const next = !terrain.isTileOverlayVisible();
  terrain.setTileOverlayVisible(next);
  btnTilesToggle.classList.toggle('active', next);
});

btnZoningToggle.addEventListener('click', () => {
  showZoning = !showZoning;
  roadRenderer.setShowZoningGrid(showZoning);
  btnZoningToggle.classList.toggle('active', showZoning);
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

// --- Raycasting, Road Placement, Zoning, Bus Stops & Terraforming ---
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function setRayFromEvent(ev: PointerEvent): void {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
}

function raycastTerrain(ev: PointerEvent): THREE.Vector3 | null {
  setRayFromEvent(ev);
  const hits = raycaster.intersectObject(terrain.terrainMesh, false);
  return hits.length > 0 ? hits[0].point : null;
}

function updateTelemetryAt(pt: THREE.Vector3): void {
  const s = world.sampleAtWorld(pt.x, pt.z);
  elTeleElev.textContent = `${s.height.toFixed(1)} m`;
  elTeleSlope.textContent = `${Math.round(s.slope * 100)}%`;
  elTeleWater.textContent =
    s.waterDepth > 0.05 ? `${s.waterDepth.toFixed(2)} m · ${s.flowSpeed.toFixed(1)} m/s` : 'Dry';
  elTeleGw.textContent = `${Math.round(s.groundwater * 100)}%`;
  elTeleWind.textContent = `${s.windSpeed.toFixed(1)} m/s`;
  elTeleLv.textContent = `$${Math.round(s.landValue)}`;

  if (s.waterDepth > 0.12) {
    elTeleBuildable.textContent = 'River / Bridge';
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

let pointerDownX = 0;
let pointerDownY = 0;

canvas.addEventListener('pointerdown', (ev) => {
  pointerDownX = ev.clientX;
  pointerDownY = ev.clientY;
  if (ev.button === 2 && activeRoadType) {
    clearRoadPlacement();
    return;
  }
  if (ev.button !== 0) return;

  // Click any walking pedestrian in Inspect mode to open the CS2 Citizen Agent Card!
  if (activeTool === 'none' && !activeRoadType && activeZoneTool === 'none' && !busStopToolActive) {
    setRayFromEvent(ev);
    const citHits = raycaster.intersectObject(citizenSys.group, true);
    const hitCit = citHits.find((h) => h.object.userData?.citizenId !== undefined);
    if (hitCit) {
      selectedCitizenId = hitCit.object.userData.citizenId as number;
      updateCitizenInspector();
      return;
    }
  }

  const pt = raycastTerrain(ev);
  if (!pt) return;
  lastHitWorld = pt;

  if (busStopToolActive) {
    const stop = zoneMgr.placeBusStopAt(pt.x, pt.z);
    if (stop) {
      elRoadBannerText.textContent = `Bus Stop #${stop.id} placed (${zoneMgr.busStops.length} total stops on line)!`;
      updateHeaderStats();
    } else {
      elRoadBannerText.textContent = `Click closer to a ground road intersection to place a Bus Stop`;
    }
    return;
  }

  if (activeZoneTool !== 'none') {
    isZonePainting = true;
    controls.enabled = false;
    zoneMgr.paintZoneAt(pt.x, pt.z, activeZoneTool, 7.0);
    return;
  }

  if (activeTool === 'none' && !activeRoadType && terrain.isTileOverlayVisible()) {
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
    if (activeRoadType) roadRenderer.hidePreview();
    return;
  }
  lastHitWorld = pt;
  updateTelemetryAt(pt);

  if (activeZoneTool !== 'none') {
    const col = activeZoneTool === 'residential' ? 0x3ad678 : activeZoneTool === 'commercial' ? 0x3b9eff : 0xf2b738;
    terrain.updateBrushRing(pt.x, pt.z, 7.0, true, col);
    if (isZonePainting) {
      zoneMgr.paintZoneAt(pt.x, pt.z, activeZoneTool, 7.0);
    }
    return;
  }

  if (busStopToolActive) {
    terrain.updateBrushRing(pt.x, pt.z, 4.0, true, 0x1eb8a6);
    return;
  }

  if (activeRoadType) {
    const snapped = roadNet.snapPoint(pt.x, pt.z, roadControlPt ?? roadStartPt);
    const curPt: Vec3 = { x: snapped.x, y: snapped.y, z: snapped.z };
    if (!roadStartPt) {
      roadRenderer.updatePreview(activeRoadType, null, null, curPt, null);
      elRoadBannerText.textContent = snapped.snapped
        ? `${ROAD_SPECS[activeRoadType].label} · Snapped to road — click to start`
        : `${ROAD_SPECS[activeRoadType].label} · Click anywhere to start road`;
    } else if (roadDrawMode === 'curve' && !roadControlPt) {
      const prev = roadNet.previewRoad(activeRoadType, roadStartPt, curPt, null);
      roadRenderer.updatePreview(activeRoadType, roadStartPt, prev, curPt, null);
      elRoadBannerText.textContent = `Curve Step 2/3 · Click to set bend control point`;
    } else {
      const prev = roadNet.previewRoad(activeRoadType, roadStartPt, curPt, roadControlPt);
      roadRenderer.updatePreview(activeRoadType, roadStartPt, prev, curPt, roadControlPt);
      elRoadBannerText.textContent = prev.valid
        ? `${prev.reason} · Click to build (Right-click to stop)`
        : `Blocked: ${prev.reason}`;
    }
    return;
  }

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

canvas.addEventListener('pointerup', (ev) => {
  if (ev.button !== 0 || !activeRoadType) return;
  if (Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY) > 7) return;

  const pt = raycastTerrain(ev);
  if (!pt) return;
  const snapped = roadNet.snapPoint(pt.x, pt.z, roadControlPt ?? roadStartPt);
  const curPt: Vec3 = { x: snapped.x, y: snapped.y, z: snapped.z };

  if (!roadStartPt) {
    roadStartPt = curPt;
    roadControlPt = null;
    roadRenderer.updatePreview(activeRoadType, roadStartPt, null, curPt, null);
  } else if (roadDrawMode === 'curve' && !roadControlPt) {
    roadControlPt = curPt;
    elRoadBannerText.textContent = `Curve Step 3/3 · Click destination to complete curved road`;
  } else {
    const prev = roadNet.previewRoad(activeRoadType, roadStartPt, curPt, roadControlPt);
    if (prev.valid && roadNet.commitRoad(activeRoadType, prev)) {
      roadRenderer.rebuildAll();
      terrain.rebuildForests();
      roadStartPt = { ...prev.p3 };
      roadControlPt = null;
      roadRenderer.updatePreview(activeRoadType, roadStartPt, null, roadStartPt, null);
      updateHeaderStats();
    }
  }
});

window.addEventListener('pointerup', () => {
  if (isZonePainting) {
    isZonePainting = false;
    controls.enabled = true;
  }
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
  else if (k === 'q') setRoadType('local');
  else if (k === 'e') setRoadType('arterial');
  else if (k === 'r') setRoadType('highway');
  else if (k === 'c') toggleRoadDrawMode();
  else if (k === 'z') setZoneTool('residential');
  else if (k === 'x') setZoneTool('commercial');
  else if (k === 'v') setZoneTool('industrial');
  else if (k === 'b') setBusStopTool();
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
let statsAccum = 0;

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

  // 2. Real-Time 2D Shallow-Water River Physics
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

  // 4. RCI Building Growth -> Citizen Agents (Decide/Mode/Pathfind/Curve) -> Kinematic Traffic!
  const newlyGrown = zoneMgr.update(dt);
  if (newlyGrown.length > 0) {
    citizenSys.onNewBuildings(newlyGrown);
  }

  roadNet.updateSignals(dt);
  roadRenderer.updateSignalLights();

  citizenSys.update(dt, elapsed, timeOfDay, (req) => trafficMgr.spawnCommuterCar(req));
  trafficMgr.update(dt, citizenSys.getJaywalkers(), (busId, stopId) =>
    citizenSys.handleBusAtStop(busId, stopId)
  );

  statsAccum += dt;
  if (statsAccum > 0.4) {
    statsAccum = 0;
    updateHeaderStats();
    updateCitizenInspector();
  }

  // 5. Sunlight & WASD Camera Panning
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
