import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { InfoViewMode, TerraformTool, WorldGrid } from './world/WorldGrid';
import { TerrainRenderer } from './world/TerrainRenderer';
import {
  ROAD_SPECS,
  RoadDrawMode,
  RoadElevationMode,
  RoadNetwork,
  RoadSnapOptions,
  RoadType,
  Vec3
} from './roads/RoadNetwork';
import { RoadRenderer } from './roads/RoadRenderer';
import { ZoneBuildingManager } from './city/ZoneBuildingManager';
import { CitizenSystem } from './agents/CitizenSystem';
import { HunzaHouseholdManager } from './agents/hunzaNPC';
import { TrafficManager } from './roads/TrafficManager';
import { computeNightFactor, HOUSE_TIER_SPECS, HouseTier, HousingManager } from './housing/hunzaHousing';
import { HunzaSupermarketManager } from './housing/hunzaSupermarket';

type PlaceableOption = HouseTier | 'supermarket';

type PrimaryCategory = 'inspect' | 'roads' | 'terrain' | 'water' | 'housing' | 'bulldoze';

interface UndoAction {
  kind: 'terrain' | 'road' | 'house';
  heightBefore?: Float32Array;
  heightAfter?: Float32Array;
}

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

// --- Lighting Rig (Daytime Sun + Cool Alpine Moonlight Contrast!) ---
const hemiDaySky = new THREE.Color(0xdaf0ff);
const hemiDayGnd = new THREE.Color(0x3f5438);
const hemiNightSky = new THREE.Color(0x2c4063);
const hemiNightGnd = new THREE.Color(0x151e29);
const hemiLight = new THREE.HemisphereLight(0xdaf0ff, 0x3f5438, 0.92);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0x6a8fc4, 0.0);
moonLight.position.set(-140, 120, -85);
scene.add(moonLight);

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

// --- Core World, Road Graph, RCI Zoning, Citizen Agents & Traffic ---
const world = new WorldGrid();
const terrain = new TerrainRenderer(world);
scene.add(terrain.group);

const roadNet = new RoadNetwork(world);
const roadRenderer = new RoadRenderer(roadNet, world);
roadRenderer.setShowZoningGrid(false);
scene.add(roadRenderer.group);

const housingMgr = new HousingManager(world, roadNet);
scene.add(housingMgr.group);

const marketMgr = new HunzaSupermarketManager(world, roadNet);
scene.add(marketMgr.group);

const hunzaNPCs = new HunzaHouseholdManager();
scene.add(hunzaNPCs.group);

roadRenderer.setZoningClearanceCheck(
  (wx, wz) => housingMgr.isPointInsideAnyHouse(wx, wz, 3.2) || marketMgr.isPointInsideAnyMarket(wx, wz, 2.5)
);

terrain.setForestClearanceCheck(
  (wx, wz) =>
    roadNet.isPointNearAnyRoad(wx, wz, 1.8) ||
    housingMgr.isPointInsideAnyHouse(wx, wz, 1.4) ||
    marketMgr.isPointInsideAnyMarket(wx, wz, 1.4)
);

const zoneMgr = new ZoneBuildingManager(roadNet, world);
scene.add(zoneMgr.group);

const citizenSys = new CitizenSystem(roadNet, world, zoneMgr);
scene.add(citizenSys.group);

const trafficMgr = new TrafficManager(roadNet, world, zoneMgr);
scene.add(trafficMgr.group);

// --- Strict HUD Input Isolation (clicks, drags & scroll over HUD never hit 3D canvas!) ---
document.querySelectorAll<HTMLElement>('.hud-surface-group').forEach((el) => {
  for (const evName of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'contextmenu']) {
    el.addEventListener(evName, (ev) => ev.stopPropagation());
  }
});

// --- Application State ---
let activeCategory: PrimaryCategory = 'inspect';
let activeRoadType: RoadType = 'local';
let roadDrawMode: RoadDrawMode = 'straight';
let roadElevationMode: RoadElevationMode = 'auto';
const roadSnapOpts: RoadSnapOptions = { angleSnap: true, nodeSnap: true, gridSnap: false };
let busStopSubActive = false;

let activeSculptTool: Exclude<TerraformTool, 'none' | 'water_source' | 'water_remove'> = 'raise';
let activeWaterTool: 'water_source' | 'water_remove' = 'water_source';
let activeHouseTier: PlaceableOption = 'medium';
let houseAutoFaceRoad = true;
let houseManualYaw = 0;
let inspectedMarketId: number | null = null;
let activeView: InfoViewMode = 'normal';
let showZoning = false;

let brushRadius = 12;
let brushStrength = 0.8;
let waterFlowStrength = 1.2;
let simSpeed = 1; // 0 = paused, 1 = 1x, 2 = 2x, 3 = 3x
let timeOfDay = 11.5;

let roadStartPt: Vec3 | null = null;
let roadControlPt: Vec3 | null = null;
let selectedCitizenId: number | null = null;
let inspectedHouseId: number | null = null;

let isSculpting = false;
let levelAnchorY = 5.0;
let forestRefreshPending = false;
let lastHitWorld: THREE.Vector3 | null = null;
let sculptUndoSnapshot: Float32Array | null = null;

const undoStack: UndoAction[] = [];
const redoStack: UndoAction[] = [];

// --- DOM Elements ---
const elPop = document.getElementById('stat-pop')!;
const elRoads = document.getElementById('stat-roads')!;
const elSoil = document.getElementById('stat-soil')!;
const elTiles = document.getElementById('stat-tiles')!;
const elClock = document.getElementById('stat-clock')!;
const elSunSlider = document.getElementById('sun-slider') as HTMLInputElement;

const btnHelp = document.getElementById('btn-help')!;
const elHelpPopover = document.getElementById('help-popover')!;
const btnHelpClose = document.getElementById('btn-help-close')!;

const elInfoViews = document.getElementById('info-views')!;
const btnCollapseViews = document.getElementById('btn-collapse-views')!;
const btnTilesToggle = document.getElementById('btn-tiles-toggle')!;
const btnZoningToggle = document.getElementById('btn-zoning-toggle')!;
const elViewLegend = document.getElementById('view-legend')!;
const elLegendTitle = document.getElementById('legend-title')!;
const elLegendBar = document.getElementById('legend-bar')!;
const elLegendLabels = document.getElementById('legend-labels')!;

const elSubbar = document.getElementById('subbar')!;
const elRoadBanner = document.getElementById('road-banner')!;
const elRoadBannerText = document.getElementById('road-banner-text')!;
const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement;

const btnBusStop = document.getElementById('btn-bus-stop')!;
const btnSnapAngle = document.getElementById('snap-angle')!;
const btnSnapNode = document.getElementById('snap-node')!;
const btnSnapGrid = document.getElementById('snap-grid')!;
const btnHouseAutoFace = document.getElementById('btn-house-autoface')!;
const btnHouseRotL = document.getElementById('btn-house-rot-l')!;
const btnHouseRotR = document.getElementById('btn-house-rot-r')!;

const elHouseCard = document.getElementById('house-card')!;
const elHouseTitle = document.getElementById('house-title')!;
const elHouseSize = document.getElementById('house-size')!;
const elHouseRooms = document.getElementById('house-rooms')!;
const elHouseRes = document.getElementById('house-res')!;
const elHouseRoad = document.getElementById('house-road')!;
const elHouseRoster = document.getElementById('house-roster')!;
const btnHouseClose = document.getElementById('btn-house-close')!;

const elBrushRadius = document.getElementById('brush-radius') as HTMLInputElement;
const elBrushRadiusVal = document.getElementById('brush-radius-val')!;
const elBrushStrength = document.getElementById('brush-strength') as HTMLInputElement;
const elBrushStrengthVal = document.getElementById('brush-strength-val')!;
const elWaterFlow = document.getElementById('water-flow') as HTMLInputElement;
const elWaterFlowVal = document.getElementById('water-flow-val')!;

const elTeleCard = document.getElementById('telemetry-card')!;
const btnTeleMin = document.getElementById('btn-tele-min')!;
const elTeleBuildable = document.getElementById('tele-buildable')!;
const elTeleElev = document.getElementById('tele-elev')!;
const elTeleSlope = document.getElementById('tele-slope')!;
const elTeleWater = document.getElementById('tele-water')!;
const elTeleGw = document.getElementById('tele-gw')!;
const elTeleWind = document.getElementById('tele-wind')!;
const elTeleLv = document.getElementById('tele-lv')!;
const elTeleRes = document.getElementById('tele-res')!;

const elCitizenCard = document.getElementById('citizen-card')!;
const elCitName = document.getElementById('cit-name')!;
const elCitEdu = document.getElementById('cit-edu')!;
const elCitState = document.getElementById('cit-state')!;
const elCitMode = document.getElementById('cit-mode')!;
const elCitWealth = document.getElementById('cit-wealth')!;
const elCitHappy = document.getElementById('cit-happy')!;
const btnCitClose = document.getElementById('btn-cit-close')!;

// --- Color Scale Legends for Left Info Views ---
const VIEW_LEGENDS: Record<
  Exclude<InfoViewMode, 'normal'>,
  { title: string; gradient: string; labels: [string, string, string] }
> = {
  contours: {
    title: 'Slope Grade',
    gradient: 'linear-gradient(90deg, #469e52 0%, #d9b44a 52%, #c44536 100%)',
    labels: ['Flat', 'Moderate', 'Cliff']
  },
  water: {
    title: 'Aquifer & Flow',
    gradient: 'linear-gradient(90deg, #d2d8de 0%, #2874b8 55%, #6cf0ff 100%)',
    labels: ['Dry', 'Aquifer', 'Rapid']
  },
  resources: {
    title: 'Deposits',
    gradient: 'linear-gradient(90deg, #b8d638 0%, #1f6e3a 35%, #3b73c9 70%, #212429 100%)',
    labels: ['Fertile', 'Forest / Ore', 'Oil']
  },
  wind: {
    title: 'Wind Speed',
    gradient: 'linear-gradient(90deg, #dce4ec 0%, #6ea6dc 50%, #1a66c4 100%)',
    labels: ['3 m/s', '9 m/s', '16 m/s']
  },
  landValue: {
    title: 'Land Value',
    gradient: 'linear-gradient(90deg, #8f99a3 0%, #4db36b 52%, #22d6b8 100%)',
    labels: ['Low', 'Mid', 'Prime']
  }
};

function updateLegend(): void {
  if (activeView === 'normal') {
    elViewLegend.classList.add('hidden');
    return;
  }
  const cfg = VIEW_LEGENDS[activeView];
  elViewLegend.classList.remove('hidden');
  elLegendTitle.textContent = cfg.title;
  elLegendBar.style.background = cfg.gradient;
  elLegendLabels.innerHTML = cfg.labels.map((l) => `<span>${l}</span>`).join('');
}

function updateUndoRedoButtons(): void {
  btnUndo.disabled = undoStack.length === 0;
  btnRedo.disabled = redoStack.length === 0;
}

function performUndo(): void {
  const act = undoStack.pop();
  if (!act) return;
  if (act.kind === 'terrain' && act.heightBefore) {
    world.height.set(act.heightBefore);
    world.recomputeSlopes();
    world.recomputeLandValue();
    world.terrainDirty = true;
    terrain.rebuildForests();
    redoStack.push(act);
  } else if (act.kind === 'road') {
    if (roadNet.removeLastSegment()) {
      roadRenderer.rebuildAll();
      terrain.rebuildForests();
    }
  } else if (act.kind === 'house') {
    const removedId = housingMgr.removeLastHouse();
    if (removedId !== null) {
      hunzaNPCs.removeHouseholdForHouse(removedId);
      terrain.rebuildForests();
      roadRenderer.rebuildZoneGridMesh();
      updateHouseInspector();
    }
  }
  updateUndoRedoButtons();
  updateHeaderStats();
}

function performRedo(): void {
  const act = redoStack.pop();
  if (!act) return;
  if (act.kind === 'terrain' && act.heightAfter) {
    world.height.set(act.heightAfter);
    world.recomputeSlopes();
    world.recomputeLandValue();
    world.terrainDirty = true;
    terrain.rebuildForests();
    undoStack.push(act);
  }
  updateUndoRedoButtons();
  updateHeaderStats();
}

function updateHeaderStats(): void {
  const popTotal = citizenSys.getTotalPopulation() + hunzaNPCs.getTotalPopulation();
  elPop.textContent = `${popTotal} · ${housingMgr.getTotalHouseCount()} homes`;
  elRoads.textContent = `${roadNet.segments.size} segs · ${trafficMgr.getActiveVehicleCount()} cars`;
  elSoil.textContent = `${world.soilBalance.toLocaleString()} m³`;
  const unlockedCount = world.unlockedTiles.filter(Boolean).length;
  elTiles.textContent = `${unlockedCount} / ${world.unlockedTiles.length}`;
}

function updateHouseInspector(): void {
  if (inspectedMarketId !== null) {
    const m = marketMgr.markets.get(inspectedMarketId);
    if (!m) {
      inspectedMarketId = null;
      elHouseCard.classList.add('hidden');
      return;
    }
    elHouseCard.classList.remove('hidden');
    elHouseTitle.textContent = `Hunza Mart #${m.id}`;
    elHouseSize.textContent = '22m × 15m';
    elHouseRooms.textContent = `Staff: ${m.workers.length} / 2`;
    elHouseRes.textContent = `Shoppers: ${m.activeShopperIds.size}`;
    elHouseRoad.textContent = m.meta.nearestRoadSegmentId !== null ? 'Road Connected' : 'Off-road';
    const staffLines = m.workers.map((id) => {
      const a = hunzaNPCs.npcs.get(id);
      return a ? `• ${a.name} (${a.job?.role}) — ${a.currentActivity}` : '';
    });
    elHouseRoster.textContent = staffLines.length > 0 ? staffLines.join('\n') : 'No staff assigned yet (place houses!)';
    return;
  }
  if (inspectedHouseId === null) {
    elHouseCard.classList.add('hidden');
    return;
  }
  const h = housingMgr.houses.get(inspectedHouseId);
  if (!h) {
    inspectedHouseId = null;
    elHouseCard.classList.add('hidden');
    return;
  }
  const spec = HOUSE_TIER_SPECS[h.tier];
  elHouseCard.classList.remove('hidden');
  elHouseTitle.textContent = `${spec.label} #${h.id}`;
  elHouseSize.textContent = `${spec.plotW}m × ${spec.plotD}m`;
  elHouseRooms.textContent = `${spec.rooms} rooms · Food Stock: ${h.foodStock}`;
  elHouseRes.textContent = h.householdLabel
    ? `${h.residents} · ${h.householdLabel}`
    : `${h.residents} / ${h.capacity} residents`;
  elHouseRoad.textContent = h.meta.nearestRoadSegmentId !== null ? 'Connected (Driveway + Path)' : 'Off-road';
  const residents = hunzaNPCs.getResidentsForHouse(h.id);
  elHouseRoster.textContent = residents
    .map((r) => `• ${r.name} (${r.job ? `Mart ${r.job.role}` : r.familyRole}) — ${r.currentActivity}`)
    .join('\n');
}

function updateClockDisplay(): void {
  const hh = Math.floor(timeOfDay) % 24;
  const mm = Math.floor((timeOfDay - Math.floor(timeOfDay)) * 60);
  elClock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  elSunSlider.value = String(timeOfDay.toFixed(1));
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
  const show = activeView === 'contours' || activeCategory === 'terrain' || activeCategory === 'roads';
  terrain.setContourOpacity(show ? 0.72 : 0.0);
}

function clearRoadPlacement(): void {
  roadStartPt = null;
  roadControlPt = null;
  roadRenderer.hidePreview();
}

function syncZoningGridToggles(): void {
  roadRenderer.setShowZoningGrid(showZoning);
  btnZoningToggle.classList.toggle('active', showZoning);
}

function setCategory(cat: PrimaryCategory): void {
  activeCategory = cat;
  clearRoadPlacement();
  housingMgr.hidePreview();
  marketMgr.hidePreview();
  terrain.updateBrushRing(0, 0, brushRadius, false);

  document.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cat === cat);
  });

  // Show contextual subbar ONLY for categories that have sub-controls!
  const hasSubbar = cat === 'roads' || cat === 'terrain' || cat === 'water' || cat === 'housing';
  elSubbar.classList.toggle('hidden', !hasSubbar);
  document.querySelectorAll<HTMLElement>('[data-subbar]').forEach((grp) => {
    grp.classList.toggle('hidden', grp.dataset.subbar !== cat);
  });

  if (cat === 'inspect') {
    elRoadBanner.classList.add('hidden');
  } else if (cat === 'roads') {
    elRoadBanner.classList.remove('hidden');
    if (busStopSubActive) {
      elRoadBannerText.textContent = 'Bus Stop · Click near 2+ road junctions to create a City Bus Line';
    } else {
      const spec = ROAD_SPECS[activeRoadType];
      elRoadBannerText.textContent = `${spec.label} (${spec.speedKmh} km/h · ${roadDrawMode}) · Click start point`;
    }
  } else if (cat === 'terrain') {
    elRoadBanner.classList.remove('hidden');
    elRoadBannerText.textContent = `Terrain Sculpt: ${activeSculptTool.toUpperCase()} · Drag on valley to sculpt`;
  } else if (cat === 'water') {
    elRoadBanner.classList.remove('hidden');
    elRoadBannerText.textContent =
      activeWaterTool === 'water_source'
        ? `Water: Add Glacial Spring (${waterFlowStrength.toFixed(1)}x flow) · Click terrain`
        : `Water: Remove Spring · Click near a custom spring`;
  } else if (cat === 'housing') {
    elRoadBanner.classList.remove('hidden');
    if (activeHouseTier === 'supermarket') {
      elRoadBannerText.textContent = 'Modern Hunza Mart (22×15m · solar roof, parking, 2 jobs) · Click to place · Q/E to rotate';
    } else {
      const spec = HOUSE_TIER_SPECS[activeHouseTier];
      elRoadBannerText.textContent = `${spec.label} (${spec.plotW}×${spec.plotD}m · ${spec.rooms} rooms) · Click to place · Q/E to rotate`;
    }
  } else if (cat === 'bulldoze') {
    elRoadBanner.classList.remove('hidden');
    elRoadBannerText.textContent = 'Bulldoze · Click any house, road segment, or bus stop to demolish';
  }

  updateContourVisibility();
}

function setSimSpeed(speed: number): void {
  simSpeed = speed;
  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.speed) === speed);
  });
}

function setInfoView(view: InfoViewMode): void {
  activeView = view;
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  terrain.setInfoView(view);
  updateLegend();
  updateContourVisibility();
}

// --- Bind All HUD Controls ---
document.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((btn) => {
  btn.addEventListener('click', () => setCategory(btn.dataset.cat as PrimaryCategory));
});

document.querySelectorAll<HTMLButtonElement>('[data-road-type]').forEach((btn) => {
  btn.addEventListener('click', () => {
    busStopSubActive = false;
    btnBusStop.classList.remove('active');
    activeRoadType = btn.dataset.roadType as RoadType;
    document.querySelectorAll<HTMLButtonElement>('[data-road-type]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    setCategory('roads');
  });
});

document.querySelectorAll<HTMLButtonElement>('[data-draw-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    busStopSubActive = false;
    btnBusStop.classList.remove('active');
    roadDrawMode = btn.dataset.drawMode as RoadDrawMode;
    roadControlPt = null;
    document.querySelectorAll<HTMLButtonElement>('[data-draw-mode]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    setCategory('roads');
  });
});

document.querySelectorAll<HTMLButtonElement>('[data-elev-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    roadElevationMode = btn.dataset.elevMode as RoadElevationMode;
    document.querySelectorAll<HTMLButtonElement>('[data-elev-mode]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
  });
});

btnSnapAngle.addEventListener('click', () => {
  roadSnapOpts.angleSnap = !roadSnapOpts.angleSnap;
  btnSnapAngle.classList.toggle('active', roadSnapOpts.angleSnap);
});
btnSnapNode.addEventListener('click', () => {
  roadSnapOpts.nodeSnap = !roadSnapOpts.nodeSnap;
  btnSnapNode.classList.toggle('active', roadSnapOpts.nodeSnap);
});
btnSnapGrid.addEventListener('click', () => {
  roadSnapOpts.gridSnap = !roadSnapOpts.gridSnap;
  btnSnapGrid.classList.toggle('active', roadSnapOpts.gridSnap);
});

btnBusStop.addEventListener('click', () => {
  busStopSubActive = !busStopSubActive;
  btnBusStop.classList.toggle('active', busStopSubActive);
  clearRoadPlacement();
  setCategory('roads');
});

document.querySelectorAll<HTMLButtonElement>('[data-sculpt]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeSculptTool = btn.dataset.sculpt as typeof activeSculptTool;
    document.querySelectorAll<HTMLButtonElement>('[data-sculpt]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    setCategory('terrain');
  });
});

document.querySelectorAll<HTMLButtonElement>('[data-water-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeWaterTool = btn.dataset.waterTool as 'water_source' | 'water_remove';
    document.querySelectorAll<HTMLButtonElement>('[data-water-tool]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    setCategory('water');
  });
});

function refreshBuildingPreview(pt: THREE.Vector3): void {
  if (activeHouseTier === 'supermarket') {
    housingMgr.hidePreview();
    const chk = marketMgr.validatePlacement(pt.x, pt.z, houseManualYaw, houseAutoFaceRoad, (x, z, pad) =>
      housingMgr.isPointInsideAnyHouse(x, z, pad)
    );
    marketMgr.updatePreview(chk);
    elRoadBannerText.textContent = chk.valid ? chk.reason : `Blocked: ${chk.reason}`;
  } else {
    marketMgr.hidePreview();
    const chk = housingMgr.validatePlacement(activeHouseTier, pt.x, pt.z, houseManualYaw, houseAutoFaceRoad);
    housingMgr.updatePreview(activeHouseTier, chk);
    elRoadBannerText.textContent = chk.valid ? chk.reason : `Blocked: ${chk.reason}`;
  }
}

document.querySelectorAll<HTMLButtonElement>('[data-house-tier]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeHouseTier = btn.dataset.houseTier as PlaceableOption;
    document.querySelectorAll<HTMLButtonElement>('[data-house-tier]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    setCategory('housing');
  });
});

btnHouseAutoFace.addEventListener('click', () => {
  houseAutoFaceRoad = !houseAutoFaceRoad;
  btnHouseAutoFace.classList.toggle('active', houseAutoFaceRoad);
  if (houseAutoFaceRoad) houseManualYaw = 0;
});
btnHouseRotL.addEventListener('click', () => {
  houseManualYaw += Math.PI / 8;
  if (activeCategory === 'housing' && lastHitWorld) refreshBuildingPreview(lastHitWorld);
});
btnHouseRotR.addEventListener('click', () => {
  houseManualYaw -= Math.PI / 8;
  if (activeCategory === 'housing' && lastHitWorld) refreshBuildingPreview(lastHitWorld);
});
btnHouseClose.addEventListener('click', () => {
  inspectedHouseId = housingMgr.toggleClickedHouse(null);
  inspectedMarketId = marketMgr.toggleClickedMarket(null);
  updateHouseInspector();
});

document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
  btn.addEventListener('click', () => setSimSpeed(Number(btn.dataset.speed)));
});

document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => setInfoView(btn.dataset.view as InfoViewMode));
});

btnCollapseViews.addEventListener('click', () => {
  const collapsed = elInfoViews.classList.toggle('collapsed');
  btnCollapseViews.textContent = collapsed ? '›' : '‹';
});

btnTilesToggle.addEventListener('click', () => {
  const next = !terrain.isTileOverlayVisible();
  terrain.setTileOverlayVisible(next);
  btnTilesToggle.classList.toggle('active', next);
});

const toggleZoningGrid = () => {
  showZoning = !showZoning;
  syncZoningGridToggles();
};
btnZoningToggle.addEventListener('click', toggleZoningGrid);

btnHelp.addEventListener('click', () => {
  const hidden = elHelpPopover.classList.toggle('hidden');
  btnHelp.classList.toggle('active', !hidden);
});
btnHelpClose.addEventListener('click', () => {
  elHelpPopover.classList.add('hidden');
  btnHelp.classList.remove('active');
});

btnTeleMin.addEventListener('click', () => {
  const min = elTeleCard.classList.toggle('minimized');
  btnTeleMin.textContent = min ? '+' : '−';
});

btnCitClose.addEventListener('click', () => {
  selectedCitizenId = null;
  updateCitizenInspector();
});

btnUndo.addEventListener('click', performUndo);
btnRedo.addEventListener('click', performRedo);

elBrushRadius.addEventListener('input', () => {
  brushRadius = Number(elBrushRadius.value);
  elBrushRadiusVal.textContent = `${brushRadius}m`;
});
elBrushStrength.addEventListener('input', () => {
  brushStrength = Number(elBrushStrength.value);
  elBrushStrengthVal.textContent = `${Math.round(brushStrength * 100)}%`;
});
elWaterFlow.addEventListener('input', () => {
  waterFlowStrength = Number(elWaterFlow.value);
  elWaterFlowVal.textContent = `${waterFlowStrength.toFixed(1)}x`;
});
elSunSlider.addEventListener('input', () => {
  timeOfDay = Number(elSunSlider.value);
  updateClockDisplay();
});

// --- Raycasting & Canvas Interaction ---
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
    elTeleBuildable.className = 'tele-badge water';
  } else if (s.slope > 0.28) {
    elTeleBuildable.textContent = 'Steep Slope';
    elTeleBuildable.className = 'tele-badge warn';
  } else {
    elTeleBuildable.textContent = s.tileUnlocked ? 'Buildable Ground' : 'Locked Tile';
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
  if (ev.button === 2 && activeCategory === 'roads') {
    clearRoadPlacement();
    return;
  }
  if (ev.button !== 0) return;

  // Inspect mode: click any Hunza house (opens cutaway!), walking pedestrian, or Map Tile!
  if (activeCategory === 'inspect') {
    setRayFromEvent(ev);
    const marketHits = raycaster.intersectObject(marketMgr.marketsGroup, true);
    const hitMarket = marketHits.find((h) => h.object.userData?.marketId !== undefined);
    if (hitMarket) {
      const mId = hitMarket.object.userData.marketId as number;
      inspectedMarketId = marketMgr.toggleClickedMarket(mId, camera.position);
      inspectedHouseId = housingMgr.toggleClickedHouse(null);
      selectedCitizenId = null;
      updateCitizenInspector();
      updateHouseInspector();
      return;
    }
    const houseHits = raycaster.intersectObject(housingMgr.housesGroup, true);
    const hitHouse = houseHits.find((h) => h.object.userData?.houseId !== undefined);
    if (hitHouse) {
      const hitId = hitHouse.object.userData.houseId as number;
      inspectedHouseId = housingMgr.toggleClickedHouse(hitId, camera.position);
      inspectedMarketId = marketMgr.toggleClickedMarket(null);
      selectedCitizenId = null;
      updateCitizenInspector();
      updateHouseInspector();
      return;
    }
    const citHits = raycaster.intersectObject(citizenSys.group, true);
    const hitCit = citHits.find((h) => h.object.userData?.citizenId !== undefined);
    if (hitCit) {
      selectedCitizenId = hitCit.object.userData.citizenId as number;
      inspectedHouseId = housingMgr.toggleClickedHouse(null);
      updateHouseInspector();
      updateCitizenInspector();
      return;
    }
    // Clicking empty ground clears any clicked house/market cutaway override so roofs close cleanly
    if (inspectedHouseId !== null || inspectedMarketId !== null) {
      inspectedHouseId = housingMgr.toggleClickedHouse(null);
      inspectedMarketId = marketMgr.toggleClickedMarket(null);
      updateHouseInspector();
    }
    if (terrain.isTileOverlayVisible()) {
      const pt = raycastTerrain(ev);
      if (pt) {
        world.toggleTileUnlock(world.getTileIndexAtWorld(pt.x, pt.z));
        terrain.rebuildTileOverlay();
        updateHeaderStats();
      }
    }
    return;
  }

  const pt = raycastTerrain(ev);
  if (!pt) return;
  lastHitWorld = pt;

  if (activeCategory === 'bulldoze') {
    const removedMarketId = marketMgr.bulldozeAt(pt.x, pt.z);
    if (removedMarketId !== null) hunzaNPCs.clearJobsForSupermarket(removedMarketId);
    const removedHouseId = removedMarketId === null ? housingMgr.bulldozeAt(pt.x, pt.z) : null;
    const removedHouse = removedHouseId !== null || removedMarketId !== null;
    if (removedHouseId !== null) hunzaNPCs.removeHouseholdForHouse(removedHouseId);
    const removedRoad = !removedHouse && roadNet.bulldozeSegmentAt(pt.x, pt.z);
    const removedBldg = !removedHouse && !removedRoad && zoneMgr.bulldozeAt(pt.x, pt.z);
    if (removedRoad) {
      roadRenderer.rebuildAll();
    } else if (removedHouse) {
      roadRenderer.rebuildZoneGridMesh();
    }
    if (removedHouse || removedRoad || removedBldg) {
      hunzaNPCs.assignSupermarketJobs(housingMgr.houses, marketMgr.markets);
      terrain.rebuildForests();
      roadRenderer.rebuildZoneGridMesh();
      updateHeaderStats();
      updateHouseInspector();
    }
    return;
  }

  if (activeCategory === 'housing') {
    if (activeHouseTier === 'supermarket') {
      const check = marketMgr.validatePlacement(pt.x, pt.z, houseManualYaw, houseAutoFaceRoad, (x, z, pad) =>
        housingMgr.isPointInsideAnyHouse(x, z, pad)
      );
      const placedM = marketMgr.placeSupermarket(check);
      if (placedM) {
        hunzaNPCs.assignSupermarketJobs(housingMgr.houses, marketMgr.markets);
        terrain.rebuildForests();
        roadRenderer.rebuildZoneGridMesh();
        updateHeaderStats();
        elRoadBannerText.textContent = `Placed Hunza Mart #${placedM.id} (${placedM.workers.length}/2 staff assigned) — zoom in to inspect!`;
      } else {
        elRoadBannerText.textContent = `Blocked: ${check.reason}`;
      }
      return;
    }
    const check = housingMgr.validatePlacement(
      activeHouseTier,
      pt.x,
      pt.z,
      houseManualYaw,
      houseAutoFaceRoad
    );
    const placed = housingMgr.placeHouse(activeHouseTier, check);
    if (placed) {
      hunzaNPCs.spawnHouseholdForHouse(placed);
      hunzaNPCs.assignSupermarketJobs(housingMgr.houses, marketMgr.markets);
      undoStack.push({ kind: 'house' });
      redoStack.length = 0;
      updateUndoRedoButtons();
      terrain.rebuildForests();
      roadRenderer.rebuildZoneGridMesh();
      updateHeaderStats();
      elRoadBannerText.textContent = `Placed ${HOUSE_TIER_SPECS[activeHouseTier].label} #${placed.id} (${placed.householdLabel}) — zoom in to inspect!`;
    } else {
      elRoadBannerText.textContent = `Blocked: ${check.reason}`;
    }
    return;
  }

  if (activeCategory === 'roads' && busStopSubActive) {
    const stop = zoneMgr.placeBusStopAt(pt.x, pt.z);
    if (stop) {
      elRoadBannerText.textContent = `Bus Stop #${stop.id} placed (${zoneMgr.busStops.length} stops on line)!`;
      updateHeaderStats();
    } else {
      elRoadBannerText.textContent = 'Click closer to a ground road intersection to place a Bus Stop';
    }
    return;
  }

  if (activeCategory === 'water') {
    world.applyTerraform(activeWaterTool, pt.x, pt.z, 6, waterFlowStrength, 0.05);
    return;
  }

  if (activeCategory === 'terrain') {
    isSculpting = true;
    controls.enabled = false;
    levelAnchorY = world.getInterpolatedHeight(pt.x, pt.z);
    sculptUndoSnapshot = new Float32Array(world.height);
  }
});

canvas.addEventListener('pointermove', (ev) => {
  const pt = raycastTerrain(ev);
  if (!pt) {
    terrain.updateBrushRing(0, 0, brushRadius, false);
    if (activeCategory === 'roads') roadRenderer.hidePreview();
    return;
  }
  lastHitWorld = pt;
  updateTelemetryAt(pt);

  if (activeCategory === 'bulldoze') {
    terrain.updateBrushRing(pt.x, pt.z, 4.2, true, 0xff6b6b);
    return;
  }

  if (activeCategory === 'housing') {
    refreshBuildingPreview(pt);
    return;
  }

  if (activeCategory === 'water') {
    terrain.updateBrushRing(pt.x, pt.z, 6.0, true, activeWaterTool === 'water_source' ? 0x38d9ff : 0xff6b6b);
    return;
  }

  if (activeCategory === 'roads') {
    if (busStopSubActive) {
      terrain.updateBrushRing(pt.x, pt.z, 4.0, true, 0x1eb8a6);
      return;
    }
    const opts =
      roadDrawMode === 'freeform'
        ? { angleSnap: false, nodeSnap: roadSnapOpts.nodeSnap, gridSnap: false }
        : roadSnapOpts;
    const snapped = roadNet.snapPoint(pt.x, pt.z, roadControlPt ?? roadStartPt, opts);
    const curPt: Vec3 = { x: snapped.x, y: snapped.y, z: snapped.z };
    if (!roadStartPt) {
      roadRenderer.updatePreview(activeRoadType, null, null, curPt, null);
      elRoadBannerText.textContent = snapped.snapped
        ? `${ROAD_SPECS[activeRoadType].label} · Snapped — click to start`
        : `${ROAD_SPECS[activeRoadType].label} · Click anywhere to start road`;
    } else if (roadDrawMode === 'curve' && !roadControlPt) {
      const prev = roadNet.previewRoad(activeRoadType, roadStartPt, curPt, null, roadElevationMode);
      roadRenderer.updatePreview(activeRoadType, roadStartPt, prev, curPt, null);
      elRoadBannerText.textContent = 'Curved Road (Step 2/3) · Click to set curve bend';
    } else {
      const prev = roadNet.previewRoad(activeRoadType, roadStartPt, curPt, roadControlPt, roadElevationMode);
      roadRenderer.updatePreview(activeRoadType, roadStartPt, prev, curPt, roadControlPt);
      elRoadBannerText.textContent = prev.valid
        ? `${prev.reason} · Click to build (Right-click to stop)`
        : `Blocked: ${prev.reason}`;
    }
    return;
  }

  if (activeCategory === 'terrain') {
    const col =
      activeSculptTool === 'lower'
        ? 0xff9b54
        : activeSculptTool === 'level'
        ? 0xf5d451
        : 0x3ee2b4;
    terrain.updateBrushRing(pt.x, pt.z, brushRadius, true, col);
  }
});

canvas.addEventListener('pointerup', (ev) => {
  if (ev.button !== 0 || activeCategory !== 'roads' || busStopSubActive) return;
  if (Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY) > 7) return;

  const pt = raycastTerrain(ev);
  if (!pt) return;
  const opts =
    roadDrawMode === 'freeform'
      ? { angleSnap: false, nodeSnap: roadSnapOpts.nodeSnap, gridSnap: false }
      : roadSnapOpts;
  const snapped = roadNet.snapPoint(pt.x, pt.z, roadControlPt ?? roadStartPt, opts);
  const curPt: Vec3 = { x: snapped.x, y: snapped.y, z: snapped.z };

  if (!roadStartPt) {
    roadStartPt = curPt;
    roadControlPt = null;
    roadRenderer.updatePreview(activeRoadType, roadStartPt, null, curPt, null);
  } else if (roadDrawMode === 'curve' && !roadControlPt) {
    roadControlPt = curPt;
    elRoadBannerText.textContent = 'Curved Road (Step 3/3) · Click destination to complete';
  } else {
    const prev = roadNet.previewRoad(activeRoadType, roadStartPt, curPt, roadControlPt, roadElevationMode);
    if (prev.valid && roadNet.commitRoad(activeRoadType, prev)) {
      undoStack.push({ kind: 'road' });
      redoStack.length = 0;
      updateUndoRedoButtons();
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
  if (isSculpting) {
    isSculpting = false;
    controls.enabled = true;
    if (sculptUndoSnapshot) {
      undoStack.push({
        kind: 'terrain',
        heightBefore: sculptUndoSnapshot,
        heightAfter: new Float32Array(world.height)
      });
      if (undoStack.length > 20) undoStack.shift();
      redoStack.length = 0;
      sculptUndoSnapshot = null;
      updateUndoRedoButtons();
    }
    if (forestRefreshPending) {
      forestRefreshPending = false;
      terrain.rebuildForests();
    }
  }
});

// --- Keyboard Shortcuts & WASD Camera Panning ---
const pressedKeys = new Set<string>();
const panForward = new THREE.Vector3();
const panRight = new THREE.Vector3();
const panDelta = new THREE.Vector3();

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if ((ev.ctrlKey || ev.metaKey) && k === 'z') {
    ev.preventDefault();
    performUndo();
    return;
  }
  if ((ev.ctrlKey || ev.metaKey) && k === 'y') {
    ev.preventDefault();
    performRedo();
    return;
  }
  if (k === 'w' && activeCategory === 'inspect' && !ev.repeat) {
    // Allow W for Water tool when pressed cleanly, or WASD panning while held
  }
  if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) {
    pressedKeys.add(k);
    return;
  }
  if (ev.repeat) return;
  if (k === 'escape') {
    inspectedHouseId = housingMgr.toggleClickedHouse(null);
    inspectedMarketId = marketMgr.toggleClickedMarket(null);
    updateHouseInspector();
    setCategory('inspect');
  } else if (k === 'r') setCategory('roads');
  else if (k === 't') setCategory('terrain');
  else if (k === 'h') setCategory('housing');
  else if (k === 'b') setCategory('bulldoze');
  else if (activeCategory === 'housing' && (k === '1' || k === '2' || k === '3' || k === '4' || k === '5' || k === '6')) {
    activeHouseTier =
      k === '1' ? 'small' : k === '2' ? 'medium' : k === '3' ? 'large' : k === '4' ? 'traditional' : k === '5' ? 'modern_villa' : 'supermarket';
    document.querySelectorAll<HTMLButtonElement>('[data-house-tier]').forEach((b) => {
      b.classList.toggle('active', b.dataset.houseTier === activeHouseTier);
    });
    if (lastHitWorld) refreshBuildingPreview(lastHitWorld);
  } else if (activeCategory === 'housing' && k === 'q') {
    houseManualYaw += Math.PI / 8;
    if (lastHitWorld) refreshBuildingPreview(lastHitWorld);
  } else if (activeCategory === 'housing' && k === 'e') {
    houseManualYaw -= Math.PI / 8;
    if (lastHitWorld) refreshBuildingPreview(lastHitWorld);
  } else if (k === ' ') {
    ev.preventDefault();
    setSimSpeed(simSpeed === 0 ? 1 : 0);
  } else if (k === '?') {
    const hidden = elHelpPopover.classList.toggle('hidden');
    btnHelp.classList.toggle('active', !hidden);
  } else if (k === '[') {
    brushRadius = Math.max(4, brushRadius - 2);
    elBrushRadius.value = String(brushRadius);
    elBrushRadiusVal.textContent = `${brushRadius}m`;
  } else if (k === ']') {
    brushRadius = Math.min(28, brushRadius + 2);
    elBrushRadius.value = String(brushRadius);
    elBrushRadiusVal.textContent = `${brushRadius}m`;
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
  const nightF = computeNightFactor(timeOfDay);

  skyColor.copy(cNightSky).lerp(cDaySky, dayT).lerp(cSunsetSky, twilightT * 0.6);
  fog.color.copy(skyColor);

  sunLight.position.set(Math.cos(sunAngle) * 115, Math.max(18, elev * 105 + 18), 52);
  sunLight.intensity = THREE.MathUtils.lerp(0.05, 1.9, dayT);
  // Cool silver-blue alpine moonlight (#6A8FC4) & cool alpine HemisphereLight so stone & slate stay crisp at night!
  moonLight.intensity = nightF * 0.42;
  hemiLight.color.copy(hemiDaySky).lerp(hemiNightSky, nightF);
  hemiLight.groundColor.copy(hemiDayGnd).lerp(hemiNightGnd, nightF);
  hemiLight.intensity = THREE.MathUtils.lerp(0.95, 0.45, nightF);
}

updateUndoRedoButtons();
updateHeaderStats();
updateClockDisplay();

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const simDt = dt * simSpeed;
  const elapsed = clock.elapsedTime;

  // 1. Live Terraforming Brush Stroke (works smoothly even while simulation is paused!)
  if (isSculpting && lastHitWorld && activeCategory === 'terrain') {
    world.applyTerraform(
      activeSculptTool,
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
  if (simDt > 0) {
    waterTickAccum += simDt;
    if (waterTickAccum >= 0.033) {
      world.stepWaterPhysics(Math.min(0.06, waterTickAccum));
      terrain.syncWaterGeometry(elapsed);
      waterTickAccum = 0;
    }
  }

  // 3. Sync 3D Terrain Mesh whenever Heightmap is Edited
  if (world.terrainDirty) {
    world.terrainDirty = false;
    terrain.syncTerrainGeometry();
  }

  // 4. Hunza House & Supermarket Zoom Cutaway, Hysteresis, Auto-Clear, Hinged Doors & Night Lighting
  const npcPts = hunzaNPCs.getWorldPositions();
  if (housingMgr.update(dt, camera.position, timeOfDay, npcPts)) {
    inspectedHouseId = null;
    updateHouseInspector();
  }
  if (marketMgr.update(dt, camera.position, timeOfDay, npcPts)) {
    inspectedMarketId = null;
    updateHouseInspector();
  }

  // 5. Building Growth, Signals, Citizen Agents, Hunza Economy & Kinematic Traffic
  if (simDt > 0) {
    const newlyGrown = zoneMgr.update(simDt);
    if (newlyGrown.length > 0) {
      citizenSys.onNewBuildings(newlyGrown);
    }

    roadNet.updateSignals(simDt);
    roadRenderer.updateSignalLights();

    citizenSys.update(simDt, elapsed, timeOfDay, (req) => trafficMgr.spawnCommuterCar(req));
    // Calibrated live game clock: at 1x speed, 1 in-game hour = 24 real seconds (full day = 9.6 min)
    timeOfDay = (timeOfDay + simDt / 24.0) % 24;
    updateClockDisplay();
    hunzaNPCs.update(simDt, timeOfDay, housingMgr.houses, marketMgr.markets);
    trafficMgr.update(simDt, citizenSys.getJaywalkers(), (busId, stopId) =>
      citizenSys.handleBusAtStop(busId, stopId)
    );
  }

  statsAccum += dt;
  if (statsAccum > 0.35) {
    statsAccum = 0;
    updateHeaderStats();
    updateCitizenInspector();
    if (inspectedHouseId !== null || inspectedMarketId !== null) updateHouseInspector();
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
