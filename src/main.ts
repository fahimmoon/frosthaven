import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ARMY_CAMP_UPGRADE_ORDER,
  ARMY_CAMP_UPGRADES,
  ArmyCampUpgradeKey,
  ArmyDuty,
  BUILD_ARMY_CAMP_WOOD_COST,
  BUILD_CARPENTRY_WOOD_COST,
  BUILD_PRISON_WOOD_COST,
  BUILD_COAL_MINE_WOOD_COST,
  BUILD_COAL_REFINERY_WOOD_COST,
  BUILD_COOKHOUSE_WOOD_COST,
  BUILD_DORM_WOOD_COST,
  BUILD_EXPORT_WOOD_COST,
  BUILD_GREENHOUSE_WOOD_COST,
  BUILD_HOSPITAL_WOOD_COST,
  BUILD_HUNTER_WOOD_COST,
  BUILD_SAWMILL_WOOD_COST,
  CARPENTRY_UPGRADE_ORDER,
  CARPENTRY_UPGRADES,
  CarpentryUpgradeKey,
  COAL_MINE_UPGRADE_ORDER,
  COAL_MINE_UPGRADES,
  COAL_REFINERY_UPGRADE_ORDER,
  COAL_REFINERY_UPGRADES,
  CoalMineUpgradeKey,
  CoalRefineryUpgradeKey,
  COOKHOUSE_UPGRADE_ORDER,
  COOKHOUSE_UPGRADES,
  CookhouseUpgradeKey,
  DORM_TIERS,
  DormData,
  EXPORT_UPGRADE_ORDER,
  EXPORT_UPGRADES,
  ExportUpgradeKey,
  EXTERIOR_ITEM_ORDER,
  EXTERIOR_ITEMS,
  ExteriorItemKey,
  FURNACE_LEVELS,
  FurnaceLevel,
  HOSPITAL_UPGRADE_ORDER,
  HOSPITAL_UPGRADES,
  HospitalUpgradeKey,
  HOUSE_STYLES,
  HouseStyle,
  HUNTER_UPGRADE_ORDER,
  HUNTER_UPGRADES,
  HunterUpgradeKey,
  INTERIOR_ITEM_ORDER,
  INTERIOR_ITEMS,
  InteriorItemKey,
  InteriorLevel,
  PRISON_UPGRADE_ORDER,
  PRISON_UPGRADES,
  PrisonUpgradeKey,
  GREENHOUSE_UPGRADE_ORDER,
  GREENHOUSE_UPGRADES,
  GreenhouseUpgradeKey,
  SAWMILL_UPGRADE_ORDER,
  SAWMILL_UPGRADES,
  SawmillUpgradeKey
} from './game/types';
import { createProceduralTextures } from './game/textures';
import { ArcticEnvironment } from './game/environment';
import {
  createBuildingMaterials,
  DormActor,
  FurnaceActor,
  PlacementVisualizer
} from './game/buildings';
import { HunterLodgeActor } from './game/hunters';
import { CookhouseActor } from './game/cookhouse';
import { CarpentryActor, SawmillActor } from './game/workshops';
import { ExportHouseActor, ExportWagonActor } from './game/exportHouse';
import { HospitalActor } from './game/hospital';
import { CoalMineActor, CoalRefineryActor } from './game/coalIndustry';
import { ArmyCampActor, ArmyPatrolRiderActor } from './game/armyCamp';
import { PrisonActor } from './game/prison';
import { GreenhouseActor } from './game/greenhouse';
import { WildlifeManager } from './game/wildlife';
import { CitizenManager } from './game/citizens';
import {
  getCookhouseSizeSpec,
  getFactorySizeSpec,
  SettlementSimulation,
  ToastEvent
} from './game/simulation';

// --- DOM Elements ---
const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
const elCoal = document.getElementById('res-coal')!;
const elCoalRate = document.getElementById('res-coal-rate')!;
const elWood = document.getElementById('res-wood')!;
const elWoodRate = document.getElementById('res-wood-rate')!;
const elMeat = document.getElementById('res-meat')!;
const elMeatRate = document.getElementById('res-meat-rate')!;
const elMeals = document.getElementById('res-meals')!;
const elMealsRate = document.getElementById('res-meals-rate')!;
const elGold = document.getElementById('res-gold')!;
const elGoldRate = document.getElementById('res-gold-rate')!;
const elPop = document.getElementById('res-pop')!;
const elHealth = document.getElementById('res-health')!;
const elTemp = document.getElementById('hud-temp')!;
const elWeather = document.getElementById('hud-weather')!;
const elTime = document.getElementById('hud-time')!;
const elSchedule = document.getElementById('hud-schedule')!;
const elDayNightMarker = document.getElementById('hud-daynight-marker')!;
const elForecast = document.getElementById('hud-forecast')!;
const elTopCenter = document.querySelector('.hud-top-center')!;
const elModeBanner = document.getElementById('mode-banner')!;
const elModeBannerText = document.getElementById('mode-banner-text')!;
const elToastStack = document.getElementById('toast-stack')!;
const elHoverTooltip = document.getElementById('hover-tooltip')!;
const elInspector = document.getElementById('inspector-panel')!;
const elInspKicker = document.getElementById('insp-kicker')!;
const elInspTitle = document.getElementById('insp-title')!;
const elInspBody = document.getElementById('insp-body')!;

const btnBuildDorm = document.getElementById('btn-build-dorm')!;
const btnBuildRoad = document.getElementById('btn-build-road')!;
const elHouseStyleBar = document.getElementById('house-style-bar')!;
const btnBuildHunter = document.getElementById('btn-build-hunter')!;
const btnBuildCookhouse = document.getElementById('btn-build-cookhouse')!;
const btnBuildSawmill = document.getElementById('btn-build-sawmill')!;
const btnBuildCarpentry = document.getElementById('btn-build-carpentry')!;
const btnBuildExport = document.getElementById('btn-build-export')!;
const btnBuildHospital = document.getElementById('btn-build-hospital')!;
const btnBuildCoalMine = document.getElementById('btn-build-coalmine')!;
const btnBuildRefinery = document.getElementById('btn-build-refinery')!;
const btnBuildArmy = document.getElementById('btn-build-army')!;
const btnBuildPrison = document.getElementById('btn-build-prison')!;
const btnBuildGreenhouse = document.getElementById('btn-build-greenhouse')!;
const elMobileZoomPad = document.getElementById('mobile-zoom-pad');
const btnMZoomIn = document.getElementById('btn-mzoom-in');
const btnMZoomOut = document.getElementById('btn-mzoom-out');
const btnMZoomRot = document.getElementById('btn-mzoom-rot');
const btnMZoomReset = document.getElementById('btn-mzoom-reset');
const elBuildingLabels = document.getElementById('building-labels')!;
const btnSelectFurnace = document.getElementById('btn-select-furnace')!;
const btnHeatOverlay = document.getElementById('btn-heat-overlay')!;
const btnGatherCoal = document.getElementById('btn-gather-coal')!;
const btnResetCam = document.getElementById('btn-reset-cam')!;
const btnCancelBuild = document.getElementById('btn-cancel-build')!;
const btnCloseInspector = document.getElementById('btn-close-inspector')!;
const btnPause = document.getElementById('btn-pause')!;
const btnSpeed1 = document.getElementById('btn-speed-1')!;
const btnSpeed2 = document.getElementById('btn-speed-2')!;
const btnSpeed4 = document.getElementById('btn-speed-4')!;
const btnSandbox = document.getElementById('btn-sandbox')!;
const btnWeatherCycle = document.getElementById('btn-weather-cycle')!;
const btnTimeCycle = document.getElementById('btn-time-cycle')!;
const elDockFurnaceLvl = document.getElementById('dock-furnace-lvl')!;
const elDockHeatState = document.getElementById('dock-heat-state')!;

function titleCase(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

function pushToast(ev: ToastEvent): void {
  const div = document.createElement('div');
  div.className = `toast ${ev.tone}`;
  div.textContent = ev.text;
  elToastStack.appendChild(div);
  while (elToastStack.children.length > 4) {
    elToastStack.removeChild(elToastStack.firstChild!);
  }
  window.setTimeout(() => {
    div.style.opacity = '0';
    div.style.transition = 'opacity 280ms ease';
    window.setTimeout(() => div.remove(), 300);
  }, 4200);
}

const tmpProjVec = new THREE.Vector3();
function spawnWorldPopup(
  worldPos: THREE.Vector3,
  text: string,
  tone: 'meat' | 'coal' | 'wood' | 'meals' | 'gold' | 'heal'
): void {
  tmpProjVec.copy(worldPos).project(camera);
  if (tmpProjVec.z > 1) return;
  const sx = (tmpProjVec.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-tmpProjVec.y * 0.5 + 0.5) * window.innerHeight;
  if (sx < 0 || sx > window.innerWidth || sy < 0 || sy > window.innerHeight) return;

  const el = document.createElement('div');
  el.className = `world-popup ${tone}`;
  el.textContent = text;
  el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
  el.style.opacity = '1';
  document.body.appendChild(el);

  requestAnimationFrame(() => {
    el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy - 34)}px, 0) translate(-50%, -50%)`;
    el.style.opacity = '0';
  });
  window.setTimeout(() => el.remove(), 980);
}

// --- Three.js Scene Setup ---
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
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.35, 220);

const DEFAULT_CAM_POS = new THREE.Vector3(28, 24, 31);
const DEFAULT_CAM_TARGET = new THREE.Vector3(2, 1.5, 2);

function getDefaultCamOffset(): THREE.Vector3 {
  const base = DEFAULT_CAM_POS.clone().sub(DEFAULT_CAM_TARGET);
  const isPortrait = window.innerWidth < window.innerHeight;
  return isPortrait ? base.multiplyScalar(1.26) : base;
}

camera.position.copy(DEFAULT_CAM_TARGET).add(getDefaultCamOffset());

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = false; // Glide cleanly over ground plane when panning on mobile & desktop!
controls.panSpeed = 1.15;
controls.zoomSpeed = 1.15;
controls.rotateSpeed = 0.72;
// Native mobile city-builder defaults: 1-finger drag moves/pans the map, 2-finger pinch zooms & rotates!
controls.touches = {
  ONE: THREE.TOUCH.PAN,
  TWO: THREE.TOUCH.DOLLY_ROTATE
};
controls.maxPolarAngle = Math.PI * 0.445;
controls.minPolarAngle = Math.PI * 0.1;
controls.minDistance = 5.5;
controls.maxDistance = 128;
controls.target.copy(DEFAULT_CAM_TARGET);
controls.update();

let camAnimTargetPos: THREE.Vector3 | null = null;
let camAnimLookTarget: THREE.Vector3 | null = null;

function smoothFocusCamera(lookAt: THREE.Vector3, offset: THREE.Vector3): void {
  camAnimLookTarget = lookAt.clone();
  camAnimTargetPos = lookAt.clone().add(offset);
}

function focusBuildingInterior(b: { x: number; z: number }): void {
  const dir = new THREE.Vector3(-b.x, 0, -b.z).normalize();
  const right = new THREE.Vector3(-dir.z, 0, dir.x);
  const camOffset = dir
    .multiplyScalar(5.8)
    .add(right.multiplyScalar(3.2))
    .add(new THREE.Vector3(0, 7.6, 0));
  smoothFocusCamera(new THREE.Vector3(b.x, 1.15, b.z), camOffset);
}

function focusBuildingExterior(b: { x: number; z: number }): void {
  forceOpenRoofBuildingId = null;
  const dir = new THREE.Vector3(-b.x, 0, -b.z).normalize();
  const right = new THREE.Vector3(-dir.z, 0, dir.x);
  const camOffset = dir
    .multiplyScalar(14.5)
    .add(right.multiplyScalar(8.5))
    .add(new THREE.Vector3(0, 9.2, 0));
  smoothFocusCamera(new THREE.Vector3(b.x, 2.0, b.z), camOffset);
}

function focusDormInterior(dorm: DormData): void {
  focusBuildingInterior(dorm);
}

function focusDormExterior(dorm: DormData): void {
  focusBuildingExterior(dorm);
}

controls.addEventListener('start', () => {
  camAnimTargetPos = null;
  camAnimLookTarget = null;
});

// --- World & Simulation Systems ---
const textures = createProceduralTextures();
const buildingMats = createBuildingMaterials(textures);
const env = new ArcticEnvironment(scene, textures);
const sim = new SettlementSimulation(pushToast);

const furnaceActor = new FurnaceActor(buildingMats);
scene.add(furnaceActor.group);

// Single shared warm interior PointLight that glides into whichever building has its roof open!
// Keeps total WebGL PointLights fixed at 2 forever -> zero shader recompiles, locked 60 FPS!
const focusInteriorLight = new THREE.PointLight(0xffc978, 0, 15, 1.55);
focusInteriorLight.position.set(0, 2.5, 0);
scene.add(focusInteriorLight);

const dormActors = new Map<string, DormActor>();
const dormGroup = new THREE.Group();
scene.add(dormGroup);

const hunterActors = new Map<string, HunterLodgeActor>();
const hunterGroup = new THREE.Group();
scene.add(hunterGroup);

const cookhouseActors = new Map<string, CookhouseActor>();
const cookhouseGroup = new THREE.Group();
scene.add(cookhouseGroup);

const sawmillActors = new Map<string, SawmillActor>();
const sawmillGroup = new THREE.Group();
scene.add(sawmillGroup);

const carpentryActors = new Map<string, CarpentryActor>();
const carpentryGroup = new THREE.Group();
scene.add(carpentryGroup);

const exportActors = new Map<string, ExportHouseActor>();
const exportWagons = new Map<string, ExportWagonActor>();
const exportGroup = new THREE.Group();
scene.add(exportGroup);
const wagonGroup = new THREE.Group();
scene.add(wagonGroup);

const hospitalActors = new Map<string, HospitalActor>();
const hospitalGroup = new THREE.Group();
scene.add(hospitalGroup);

const coalMineActors = new Map<string, CoalMineActor>();
const coalMineGroup = new THREE.Group();
scene.add(coalMineGroup);

const coalRefineryActors = new Map<string, CoalRefineryActor>();
const coalRefineryGroup = new THREE.Group();
scene.add(coalRefineryGroup);

const armyCampActors = new Map<string, ArmyCampActor>();
const armyCampGroup = new THREE.Group();
scene.add(armyCampGroup);

const patrolRiders = new Map<number, ArmyPatrolRiderActor>();
const patrolGroup = new THREE.Group();
scene.add(patrolGroup);

function syncPatrolRiders(): void {
  const activePatrolIds = new Set<number>();
  let idxByCamp = new Map<string, number>();
  for (const c of sim.citizenRoster) {
    if (c.role !== 'soldier' || !c.workplaceId || (c.armyDuty ?? 'garrison') !== 'patrol') continue;
    const ac = sim.armyCamps.find((e) => e.id === c.workplaceId);
    if (!ac) continue;
    activePatrolIds.add(c.id);
    if (!patrolRiders.has(c.id)) {
      const pIdx = idxByCamp.get(ac.id) ?? 0;
      idxByCamp.set(ac.id, pIdx + 1);
      const rider = new ArmyPatrolRiderActor(ac, c.id, pIdx, buildingMats);
      patrolRiders.set(c.id, rider);
      patrolGroup.add(rider.group);
    } else {
      const pIdx = idxByCamp.get(ac.id) ?? 0;
      idxByCamp.set(ac.id, pIdx + 1);
    }
  }
  for (const [cid, rider] of patrolRiders.entries()) {
    if (!activePatrolIds.has(cid)) {
      patrolGroup.remove(rider.group);
      patrolRiders.delete(cid);
    }
  }
}

const prisonActors = new Map<string, PrisonActor>();
const prisonGroup = new THREE.Group();
scene.add(prisonGroup);

const greenhouseActors = new Map<string, GreenhouseActor>();
const greenhouseGroup = new THREE.Group();
scene.add(greenhouseGroup);

const wildlifeMgr = new WildlifeManager(10);
scene.add(wildlifeMgr.group);

const placementViz = new PlacementVisualizer(sim.plots);
placementViz.group.visible = false; // Cities: Skylines freeform 3D Ghost Pre-Detection replaces fixed ring dots!
scene.add(placementViz.group);

const citizenMgr = new CitizenManager();
scene.add(citizenMgr.group);

function syncDormActorsAndEnvironment(): void {
  for (const dorm of sim.dorms) {
    if (!dormActors.has(dorm.id)) {
      const actor = new DormActor(dorm, buildingMats);
      dormActors.set(dorm.id, actor);
      dormGroup.add(actor.group);
      if (!dorm.plotId.startsWith('free-')) {
        env.ensureDormWalkway(dorm, 'dorm');
      }
    }
  }
  env.syncCustomRoads(sim.customRoads);
  citizenMgr.setCustomRoads(sim.customRoads);
  for (const lodge of sim.hunterLodges) {
    if (!hunterActors.has(lodge.id)) {
      const actor = new HunterLodgeActor(lodge, buildingMats);
      hunterActors.set(lodge.id, actor);
      hunterGroup.add(actor.group);
      if (!lodge.plotId.startsWith('free-')) env.ensureDormWalkway(lodge, 'shop');
    }
  }
  for (const ch of sim.cookhouses) {
    if (!cookhouseActors.has(ch.id)) {
      const actor = new CookhouseActor(ch, buildingMats, sim.citizens);
      cookhouseActors.set(ch.id, actor);
      cookhouseGroup.add(actor.group);
      if (!ch.plotId.startsWith('free-')) env.ensureDormWalkway(ch, 'shop');
    }
  }
  for (const sm of sim.sawmills) {
    if (!sawmillActors.has(sm.id)) {
      const actor = new SawmillActor(sm, buildingMats, sim.getSawmillAssignedWorkers(sm.id).length);
      sawmillActors.set(sm.id, actor);
      sawmillGroup.add(actor.group);
      if (!sm.plotId.startsWith('free-')) env.ensureDormWalkway(sm, 'industrial');
    }
  }
  for (const cp of sim.carpentries) {
    if (!carpentryActors.has(cp.id)) {
      const actor = new CarpentryActor(cp, buildingMats, sim.getCarpentryAssignedWorkers(cp.id).length);
      carpentryActors.set(cp.id, actor);
      carpentryGroup.add(actor.group);
      if (!cp.plotId.startsWith('free-')) env.ensureDormWalkway(cp, 'industrial');
    }
  }
  for (const eh of sim.exportHouses) {
    if (!exportActors.has(eh.id)) {
      const actor = new ExportHouseActor(eh, buildingMats);
      exportActors.set(eh.id, actor);
      exportGroup.add(actor.group);
      const wagon = new ExportWagonActor(eh, buildingMats);
      exportWagons.set(eh.id, wagon);
      wagonGroup.add(wagon.group);
      if (!eh.plotId.startsWith('free-')) env.ensureDormWalkway(eh, 'industrial');
    }
  }
  for (const h of sim.hospitals) {
    if (!hospitalActors.has(h.id)) {
      const actor = new HospitalActor(h, buildingMats);
      hospitalActors.set(h.id, actor);
      hospitalGroup.add(actor.group);
      if (!h.plotId.startsWith('free-')) env.ensureDormWalkway(h, 'civic');
    }
  }
  for (const cm of sim.coalMines) {
    if (!coalMineActors.has(cm.id)) {
      const actor = new CoalMineActor(cm, buildingMats);
      coalMineActors.set(cm.id, actor);
      coalMineGroup.add(actor.group);
      if (!cm.plotId.startsWith('free-')) env.ensureDormWalkway(cm, 'industrial');
    }
  }
  for (const cr of sim.coalRefineries) {
    if (!coalRefineryActors.has(cr.id)) {
      const actor = new CoalRefineryActor(cr, buildingMats);
      coalRefineryActors.set(cr.id, actor);
      coalRefineryGroup.add(actor.group);
      if (!cr.plotId.startsWith('free-')) env.ensureDormWalkway(cr, 'industrial');
    }
  }
  for (const ac of sim.armyCamps) {
    if (!armyCampActors.has(ac.id)) {
      const actor = new ArmyCampActor(ac, buildingMats);
      armyCampActors.set(ac.id, actor);
      armyCampGroup.add(actor.group);
      if (!ac.plotId.startsWith('free-')) env.ensureDormWalkway(ac, 'police');
    }
  }
  syncPatrolRiders();
  for (const pr of sim.prisons) {
    if (!prisonActors.has(pr.id)) {
      const actor = new PrisonActor(pr, buildingMats);
      prisonActors.set(pr.id, actor);
      prisonGroup.add(actor.group);
      if (!pr.plotId.startsWith('free-')) env.ensureDormWalkway(pr, 'civic');
    }
  }
  for (const gh of sim.greenhouses) {
    if (!greenhouseActors.has(gh.id)) {
      const actor = new GreenhouseActor(gh, buildingMats);
      greenhouseActors.set(gh.id, actor);
      greenhouseGroup.add(actor.group);
      if (!gh.plotId.startsWith('free-')) env.ensureDormWalkway(gh, 'civic');
    }
  }
  dormGroup.updateMatrixWorld(true);
  hunterGroup.updateMatrixWorld(true);
  cookhouseGroup.updateMatrixWorld(true);
  sawmillGroup.updateMatrixWorld(true);
  carpentryGroup.updateMatrixWorld(true);
  exportGroup.updateMatrixWorld(true);
  hospitalGroup.updateMatrixWorld(true);
  coalMineGroup.updateMatrixWorld(true);
  coalRefineryGroup.updateMatrixWorld(true);
  armyCampGroup.updateMatrixWorld(true);
  prisonGroup.updateMatrixWorld(true);
  greenhouseGroup.updateMatrixWorld(true);
  const furnaceMelt =
    sim.furnaceLevel === 0 ? 5.2 : FURNACE_LEVELS[sim.furnaceLevel].warmRadius * 0.62;
  env.updateTerrainWarmth(
    furnaceMelt,
    sim.dorms,
    sim.hunterLodges,
    sim.cookhouses,
    sim.sawmills,
    sim.carpentries,
    sim.exportHouses,
    sim.hospitals,
    sim.coalMines,
    sim.coalRefineries,
    sim.armyCamps,
    sim.prisons,
    sim.greenhouses
  );
  citizenMgr.syncWithRoster(sim.citizenRoster, sim.dorms);
}

syncDormActorsAndEnvironment();

// --- Interaction State ---
let buildMode: 'dorm' | 'road' | 'hunter' | 'cookhouse' | 'sawmill' | 'carpentry' | 'export' | 'hospital' | 'coalmine' | 'refinery' | 'army' | 'prison' | 'greenhouse' | null = null;
let selectedHouseStyle: HouseStyle = 'villa';
let roadDrawStart: { x: number; z: number } | null = null;
let heatOverlayManual = false;
let hoveredPlotId: string | null = null;
type Selection =
  | { type: 'furnace' }
  | { type: 'dorm'; id: string }
  | { type: 'hunter'; id: string }
  | { type: 'cookhouse'; id: string }
  | { type: 'sawmill'; id: string }
  | { type: 'carpentry'; id: string }
  | { type: 'export'; id: string }
  | { type: 'hospital'; id: string }
  | { type: 'coalmine'; id: string }
  | { type: 'refinery'; id: string }
  | { type: 'army'; id: string }
  | { type: 'prison'; id: string }
  | { type: 'greenhouse'; id: string }
  | { type: 'citizen'; id: number }
  | null;
let selection: Selection = null;
let dormInspectorTab: 'interior' | 'residents' | 'shell' = 'interior';
let hunterInspectorTab: 'workers' | 'upgrades' = 'workers';
let cookhouseInspectorTab: 'cooks' | 'upgrades' = 'cooks';
let sawmillInspectorTab: 'workers' | 'upgrades' = 'workers';
let carpentryInspectorTab: 'workers' | 'upgrades' = 'workers';
let exportInspectorTab: 'workers' | 'upgrades' = 'workers';
let hospitalInspectorTab: 'doctors' | 'upgrades' = 'doctors';
let coalMineInspectorTab: 'workers' | 'upgrades' = 'workers';
let refineryInspectorTab: 'workers' | 'upgrades' = 'workers';
let armyInspectorTab: 'guards' | 'upgrades' = 'guards';
let prisonInspectorTab: 'jailers' | 'upgrades' = 'jailers';
let greenhouseInspectorTab: 'farmers' | 'upgrades' = 'farmers';
let highlightedInteriorItem: InteriorItemKey | null = null;
let highlightedHunterItem: HunterUpgradeKey | null = null;
let highlightedCookhouseItem: CookhouseUpgradeKey | null = null;
let highlightedSawmillItem: SawmillUpgradeKey | null = null;
let highlightedCarpentryItem: CarpentryUpgradeKey | null = null;
let forceOpenRoofBuildingId: string | null = null;
let lastInspectorKey = '';

function setHouseStyle(style: HouseStyle): void {
  selectedHouseStyle = style;
  elHouseStyleBar.querySelectorAll<HTMLButtonElement>('[data-house-style]').forEach((b) => {
    b.classList.toggle('active', b.dataset.houseStyle === style);
  });
  if (buildMode === 'dorm') {
    const sp = HOUSE_STYLES[style];
    elModeBannerText.textContent = `${sp.label} (${sp.subtitle} · ${sp.woodCost}W) · Tap plot or along any road`;
  }
}

function setBuildMode(
  mode: 'dorm' | 'road' | 'hunter' | 'cookhouse' | 'sawmill' | 'carpentry' | 'export' | 'hospital' | 'coalmine' | 'refinery' | 'army' | 'prison' | 'greenhouse' | null
): void {
  buildMode = mode;
  hoveredPlotId = null;
  roadDrawStart = null;
  env.hideBuildPreview();
  btnBuildDorm.classList.toggle('active', mode === 'dorm');
  btnBuildRoad.classList.toggle('active', mode === 'road');
  btnBuildHunter.classList.toggle('active', mode === 'hunter');
  btnBuildCookhouse.classList.toggle('active', mode === 'cookhouse');
  btnBuildSawmill.classList.toggle('active', mode === 'sawmill');
  btnBuildCarpentry.classList.toggle('active', mode === 'carpentry');
  btnBuildExport.classList.toggle('active', mode === 'export');
  btnBuildHospital.classList.toggle('active', mode === 'hospital');
  btnBuildCoalMine.classList.toggle('active', mode === 'coalmine');
  btnBuildRefinery.classList.toggle('active', mode === 'refinery');
  btnBuildArmy.classList.toggle('active', mode === 'army');
  btnBuildPrison.classList.toggle('active', mode === 'prison');
  btnBuildGreenhouse.classList.toggle('active', mode === 'greenhouse');
  elModeBanner.classList.toggle('hidden', mode === null);
  elHouseStyleBar.classList.toggle('hidden', mode !== 'dorm');
  elHouseStyleBar.style.display = mode === 'dorm' ? 'inline-flex' : 'none';
  if (mode === 'dorm') {
    const sp = HOUSE_STYLES[selectedHouseStyle];
    elModeBannerText.textContent = `${sp.label} (${sp.subtitle} · ${sp.woodCost}W) · Place anywhere along a road`;
  } else if (mode === 'road') {
    elModeBannerText.textContent = 'Road builder · Click ground or road to draw a 2-lane boulevard (Esc to stop)';
  } else if (mode === 'hunter') {
    elModeBannerText.textContent = 'Place along any road · Market shop (30 wood)';
  } else if (mode === 'cookhouse') {
    elModeBannerText.textContent = 'Place along any road · Burger King (35 wood)';
  } else if (mode === 'sawmill') {
    elModeBannerText.textContent = 'Place along any road · Medical Store (28 wood)';
  } else if (mode === 'carpentry') {
    elModeBannerText.textContent = 'Place along any road · City Bank (32 wood)';
  } else if (mode === 'export') {
    elModeBannerText.textContent = 'Place along any road · Export Hub (36 wood)';
  } else if (mode === 'hospital') {
    elModeBannerText.textContent = 'Place along any road · City Hospital (42 wood)';
  } else if (mode === 'coalmine') {
    elModeBannerText.textContent = 'Place along any road · Coal Mine (34 wood)';
  } else if (mode === 'refinery') {
    elModeBannerText.textContent = 'Place along any road · Coal Refinery (38 wood)';
  } else if (mode === 'army') {
    elModeBannerText.textContent = 'Place along any road · Police HQ (40 wood)';
  } else if (mode === 'prison') {
    elModeBannerText.textContent = 'Place along any road · City Prison (36 wood)';
  } else if (mode === 'greenhouse') {
    elModeBannerText.textContent = 'Place along any road · Greenhouse (38 wood)';
  }
  updateHeatOverlayVisibility();
  if (mode !== null) {
    setSelection(null);
  }
  elMobileZoomPad?.classList.toggle('sheet-hidden', mode !== null || selection !== null);
}

function updateHeatOverlayVisibility(): void {
  const show = heatOverlayManual || buildMode !== null || selection?.type === 'furnace';
  furnaceActor.setHeatOverlayVisible(show);
  btnHeatOverlay.classList.toggle('active', heatOverlayManual);
  elDockHeatState.textContent = heatOverlayManual ? 'On' : 'Off';
}

function setSelection(next: Selection, highlightItem: InteriorItemKey | null = null): void {
  selection = next;
  highlightedInteriorItem = highlightItem;
  if (highlightItem) {
    dormInspectorTab = 'interior';
  }
  const activeBuildingId =
    next?.type === 'dorm' ||
    next?.type === 'hunter' ||
    next?.type === 'cookhouse' ||
    next?.type === 'sawmill' ||
    next?.type === 'carpentry' ||
    next?.type === 'export'
      ? next.id
      : null;
  if (!activeBuildingId || (forceOpenRoofBuildingId && forceOpenRoofBuildingId !== activeBuildingId)) {
    forceOpenRoofBuildingId = null;
  }

  elMobileZoomPad?.classList.toggle('sheet-hidden', next !== null || buildMode !== null);
  furnaceActor.setSelected(next?.type === 'furnace');
  for (const [id, actor] of dormActors) {
    actor.setSelected(next?.type === 'dorm' && next.id === id);
  }
  for (const [id, actor] of hunterActors) {
    actor.setSelected(next?.type === 'hunter' && next.id === id);
  }
  for (const [id, actor] of cookhouseActors) {
    actor.setSelected(next?.type === 'cookhouse' && next.id === id);
  }
  for (const [id, actor] of sawmillActors) {
    actor.setSelected(next?.type === 'sawmill' && next.id === id);
  }
  for (const [id, actor] of carpentryActors) {
    actor.setSelected(next?.type === 'carpentry' && next.id === id);
  }
  for (const [id, actor] of exportActors) {
    actor.setSelected(next?.type === 'export' && next.id === id);
  }
  for (const [id, actor] of hospitalActors) {
    actor.setSelected(next?.type === 'hospital' && next.id === id);
  }
  for (const [id, actor] of coalMineActors) {
    actor.setSelected(next?.type === 'coalmine' && next.id === id);
  }
  for (const [id, actor] of coalRefineryActors) {
    actor.setSelected(next?.type === 'refinery' && next.id === id);
  }
  for (const [id, actor] of armyCampActors) {
    actor.setSelected(next?.type === 'army' && next.id === id);
  }
  for (const [id, actor] of prisonActors) {
    actor.setSelected(next?.type === 'prison' && next.id === id);
  }
  for (const [id, actor] of greenhouseActors) {
    actor.setSelected(next?.type === 'greenhouse' && next.id === id);
  }
  citizenMgr.setSelectedCitizen(next?.type === 'citizen' ? next.id : null);

  updateHeatOverlayVisibility();
  lastInspectorKey = '';
  renderInspector(true);
}

// --- Raycasting ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let pointerDownX = 0;
let pointerDownY = 0;

function updatePointerNDC(ev: MouseEvent): void {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
}

function isObjectVisibleInHierarchy(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function hideTooltip(): void {
  elHoverTooltip.classList.add('hidden');
}

function showTooltip(ev: MouseEvent, kicker: string, title: string, sub: string): void {
  elHoverTooltip.innerHTML = `
    <div class="tt-kicker">${kicker}</div>
    <div class="tt-title">${title}</div>
    <div class="tt-sub">${sub}</div>
  `;
  elHoverTooltip.style.left = `${Math.min(window.innerWidth - 255, ev.clientX + 16)}px`;
  elHoverTooltip.style.top = `${Math.min(window.innerHeight - 95, ev.clientY + 14)}px`;
  elHoverTooltip.classList.remove('hidden');
}

function showInteriorTooltip(
  ev: MouseEvent,
  dormId: string,
  itemKey: InteriorItemKey,
  isBeacon: boolean
): void {
  const dorm = sim.dorms.find((d) => d.id === dormId);
  if (!dorm) {
    hideTooltip();
    return;
  }
  const def = INTERIOR_ITEMS[itemKey];
  const curLvl = dorm.interior[itemKey];
  const curCfg = def.levels[curLvl];
  const nextLvl = curLvl < 3 ? ((curLvl + 1) as InteriorLevel) : null;
  const nextCfg = nextLvl ? def.levels[nextLvl] : null;

  let sub = 'Max level';
  if (nextCfg) {
    const cost = `${nextCfg.woodCost} timber${nextCfg.coalCost > 0 ? `, ${nextCfg.coalCost} coal` : ''}`;
    const actionVerb = isBeacon ? 'Click chevron to upgrade' : 'Click to inspect';
    sub = `${actionVerb} → ${nextCfg.label} (${cost})`;
  }
  showTooltip(ev, `${def.title} · Lv.${curLvl}`, curCfg.label, sub);
}

function showHunterStationTooltip(
  ev: MouseEvent,
  lodgeId: string,
  uKey: HunterUpgradeKey,
  isBeacon: boolean
): void {
  const lodge = sim.hunterLodges.find((l) => l.id === lodgeId);
  if (!lodge) {
    hideTooltip();
    return;
  }
  const def = HUNTER_UPGRADES[uKey];
  const curLvl = lodge.upgrades[uKey];
  const curCfg = def.levels[curLvl];
  const nextLvl = curLvl < 3 ? ((curLvl + 1) as InteriorLevel) : null;
  const nextCfg = nextLvl ? def.levels[nextLvl] : null;
  let sub = 'Max level';
  if (nextCfg) {
    const cost = sim.unlimitedResources
      ? 'Free'
      : `${nextCfg.woodCost}W${nextCfg.coalCost > 0 ? ` · ${nextCfg.coalCost}C` : ''}`;
    sub = `${isBeacon ? 'Click chevron to upgrade' : 'Click to inspect'} → ${nextCfg.label} (${cost})`;
  }
  showTooltip(ev, `${def.title} · Lv.${curLvl}`, curCfg.label, sub);
}

function showCookhouseStationTooltip(
  ev: MouseEvent,
  cookhouseId: string,
  uKey: CookhouseUpgradeKey,
  isBeacon: boolean
): void {
  const ch = sim.cookhouses.find((c) => c.id === cookhouseId);
  if (!ch) {
    hideTooltip();
    return;
  }
  const def = COOKHOUSE_UPGRADES[uKey];
  const curLvl = ch.upgrades[uKey];
  const curCfg = def.levels[curLvl];
  const nextLvl = curLvl < 3 ? ((curLvl + 1) as InteriorLevel) : null;
  const nextCfg = nextLvl ? def.levels[nextLvl] : null;
  let sub = 'Max level';
  if (nextCfg) {
    const cost = sim.unlimitedResources
      ? 'Free'
      : `${nextCfg.woodCost}W${nextCfg.coalCost > 0 ? ` · ${nextCfg.coalCost}C` : ''}`;
    sub = `${isBeacon ? 'Click chevron to upgrade' : 'Click to inspect'} → ${nextCfg.label} (${cost})`;
  }
  showTooltip(ev, `${def.title} · Lv.${curLvl}`, curCfg.label, sub);
}

let lastHoverRaycastMs = 0;
const activeTouchPointers = new Set<number>();
let wasMultiTouchGesture = false;
let lastTouchTapTime = 0;
let lastTouchTapX = 0;
let lastTouchTapY = 0;

canvas.addEventListener('pointerdown', (ev) => {
  if (ev.pointerType === 'touch') {
    activeTouchPointers.add(ev.pointerId);
    if (activeTouchPointers.size > 1) {
      wasMultiTouchGesture = true;
    } else {
      wasMultiTouchGesture = false;
    }
  }
  pointerDownX = ev.clientX;
  pointerDownY = ev.clientY;
});

canvas.addEventListener('pointercancel', (ev) => {
  activeTouchPointers.delete(ev.pointerId);
  if (activeTouchPointers.size === 0) {
    wasMultiTouchGesture = false;
  }
});

canvas.addEventListener('pointermove', (ev) => {
  // Never run hover tooltips on touch screens, or while orbiting/panning, or faster than ~25Hz
  if (ev.pointerType === 'touch' || ev.buttons !== 0 || pressedMoveKeys.size > 0) {
    hideTooltip();
    return;
  }
  const now = performance.now();
  if (now - lastHoverRaycastMs < 40) return;
  lastHoverRaycastMs = now;

  updatePointerNDC(ev);
  raycaster.setFromCamera(pointerNDC, camera);

  if (buildMode) {
    hideTooltip();
    const groundHits = raycaster.intersectObject(env.terrainMesh, false);
    if (groundHits.length === 0) return;
    const pt = groundHits[0].point;

    if (buildMode === 'road') {
      const snapped = sim.snapRoadPoint(pt.x, pt.z, roadDrawStart);
      if (roadDrawStart) {
        const check = sim.validateCustomRoad(roadDrawStart.x, roadDrawStart.z, snapped.x, snapped.z);
        env.updateRoadPreview(roadDrawStart.x, roadDrawStart.z, snapped.x, snapped.z, check.valid);
        elModeBannerText.textContent = `Road · ${check.reason}`;
        canvas.classList.toggle('pointer', check.valid);
      } else {
        env.updateRoadPreview(snapped.x, snapped.z, null, null, true);
        elModeBannerText.textContent = snapped.snapped
          ? 'Road · Snapped to road/plaza — click to start drawing'
          : 'Road · Click anywhere on ground to start drawing a 2-lane road';
        canvas.classList.add('pointer');
      }
      return;
    }

    if (buildMode === 'dorm') {
      const sp = HOUSE_STYLES[selectedHouseStyle];
      const check = sim.validateFreeHousePlacement(pt.x, pt.z, selectedHouseStyle);
      env.updateHousePreview(pt.x, pt.z, check.rotY, sp.width, sp.depth, check.valid, check.nearestRoadPt);
      elModeBannerText.textContent = `${sp.label} · ${check.reason}`;
      canvas.classList.toggle('pointer', check.valid);
      return;
    }

    // Live 3D Pre-Detection Ghost Preview for ALL civic, commercial & industrial buildings!
    const dims: Record<string, { w: number; d: number; label: string }> = {
      hunter: { w: 7.1, d: 5.1, label: 'Market Shop' },
      cookhouse: { w: 7.2, d: 5.2, label: 'Burger King' },
      sawmill: { w: 7.2, d: 5.2, label: 'Medical Store' },
      carpentry: { w: 7.2, d: 5.2, label: 'City Bank' },
      export: { w: 8.8, d: 6.2, label: 'Global Export Hub' },
      hospital: { w: 8.2, d: 5.8, label: 'City Hospital' },
      coalmine: { w: 7.0, d: 5.0, label: 'Coal Mine' },
      refinery: { w: 7.0, d: 5.0, label: 'Coal Refinery' },
      army: { w: 7.2, d: 5.2, label: 'Police Station' },
      prison: { w: 7.2, d: 5.2, label: 'City Prison' },
      greenhouse: { w: 7.4, d: 5.4, label: 'Greenhouse' }
    };
    const spec = dims[buildMode] ?? { w: 7.2, d: 5.2, label: buildMode };
    const check = sim.validateFreeBuildingPlacement(pt.x, pt.z, spec.w, spec.d, spec.label);
    env.updateHousePreview(pt.x, pt.z, check.rotY, spec.w, spec.d, check.valid, check.nearestRoadPt);
    elModeBannerText.textContent = `${spec.label} · ${check.reason}`;
    canvas.classList.toggle('pointer', check.valid);
    return;
  }

  const pickables: THREE.Object3D[] = [
    citizenMgr.group,
    furnaceActor.group,
    dormGroup,
    hunterGroup,
    cookhouseGroup,
    sawmillGroup,
    carpentryGroup,
    exportGroup,
    wagonGroup,
    hospitalGroup,
    coalMineGroup,
    coalRefineryGroup,
    armyCampGroup,
    patrolGroup,
    prisonGroup,
    greenhouseGroup,
    wildlifeMgr.group,
    ...env.resourceNodes.map((n) => n.mesh)
  ];
  const hits = raycaster.intersectObjects(pickables, true);
  const hitPick = hits.find(
    (h) => h.object.userData?.pickType && isObjectVisibleInHierarchy(h.object)
  );
  canvas.classList.toggle('pointer', Boolean(hitPick));

  if (!hitPick) {
    hideTooltip();
    return;
  }

  const ud = hitPick.object.userData;
  if (ud.pickType === 'beacon' || ud.pickType === 'interior') {
    showInteriorTooltip(
      ev,
      ud.dormId as string,
      ud.itemKey as InteriorItemKey,
      ud.pickType === 'beacon'
    );
  } else if (ud.pickType === 'hunter_beacon' || ud.pickType === 'hunter_item') {
    showHunterStationTooltip(
      ev,
      ud.lodgeId as string,
      ud.upgradeKey as HunterUpgradeKey,
      ud.pickType === 'hunter_beacon'
    );
  } else if (ud.pickType === 'cookhouse_beacon' || ud.pickType === 'cookhouse_item') {
    showCookhouseStationTooltip(
      ev,
      ud.cookhouseId as string,
      ud.upgradeKey as CookhouseUpgradeKey,
      ud.pickType === 'cookhouse_beacon'
    );
  } else if (ud.pickType === 'sawmill_beacon' || ud.pickType === 'sawmill_item') {
    const sm = sim.sawmills.find((s) => s.id === ud.sawmillId);
    const uKey = ud.upgradeKey as SawmillUpgradeKey;
    if (sm && SAWMILL_UPGRADES[uKey]) {
      const def = SAWMILL_UPGRADES[uKey];
      const curLvl = sm.upgrades[uKey];
      const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
      showTooltip(
        ev,
        `${def.title} · Lv.${curLvl}`,
        def.levels[curLvl].label,
        nextCfg ? `Click to upgrade → ${nextCfg.label}` : 'Max level'
      );
    }
  } else if (ud.pickType === 'carpentry_beacon' || ud.pickType === 'carpentry_item') {
    const cp = sim.carpentries.find((c) => c.id === ud.carpentryId);
    const uKey = ud.upgradeKey as CarpentryUpgradeKey;
    if (cp && CARPENTRY_UPGRADES[uKey]) {
      const def = CARPENTRY_UPGRADES[uKey];
      const curLvl = cp.upgrades[uKey];
      const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
      showTooltip(
        ev,
        `${def.title} · Lv.${curLvl}`,
        def.levels[curLvl].label,
        nextCfg ? `Click to upgrade → ${nextCfg.label}` : 'Max level'
      );
    }
  } else if (ud.pickType === 'army_rider') {
    const rec = sim.citizenRoster.find((c) => c.id === ud.citizenId);
    if (rec) {
      showTooltip(ev, 'Cavalry patrol', rec.name, `${rec.activity} · Click to inspect soldier`);
    }
  } else if (ud.pickType === 'export_ready') {
    const eh = sim.exportHouses.find((e) => e.id === ud.exportId);
    if (eh) {
      showTooltip(
        ev,
        'Export ready',
        eh.name,
        `Click to open & dispatch horse-drawn wagon (+${eh.packedBoxes * sim.getExportGoldPerBox(eh)} gold)`
      );
    }
  } else if (ud.pickType === 'hospital' || ud.pickType === 'hospital_item' || ud.pickType === 'hospital_beacon') {
    const h = sim.hospitals.find((e) => e.id === ud.hospitalId);
    if (h) {
      showTooltip(
        ev,
        `Hospital · Tier ${h.tier}`,
        h.name,
        `${h.patientsInside}/${h.maxBeds} beds occupied · ${h.doctorsInside} doctor(s) · ${h.totalCured} cured`
      );
    }
  } else if (ud.pickType === 'coalmine' || ud.pickType === 'coalmine_item' || ud.pickType === 'coalmine_beacon') {
    const cm = sim.coalMines.find((e) => e.id === ud.coalMineId);
    if (cm) {
      showTooltip(ev, `Coal mine · Tier ${cm.tier}`, cm.name, `${cm.rawCoalStock} raw coal · ${cm.insideCount} mining`);
    }
  } else if (ud.pickType === 'refinery' || ud.pickType === 'refinery_item' || ud.pickType === 'refinery_beacon') {
    const cr = sim.coalRefineries.find((e) => e.id === ud.refineryId);
    if (cr) {
      showTooltip(ev, `Refinery · Tier ${cr.tier}`, cr.name, `${cr.refinedCoalStock} briquettes · ${cr.rawCoalInput} raw input`);
    }
  } else if (ud.pickType === 'armycamp' || ud.pickType === 'armycamp_item' || ud.pickType === 'armycamp_beacon') {
    const ac = sim.armyCamps.find((e) => e.id === ud.armyCampId);
    if (ac) {
      showTooltip(ev, `Police station · Tier ${ac.tier}`, ac.name, `Security ${sim.getArmyCampSecurity(ac)}% · ${ac.guardsInside} on duty`);
    }
  } else if (ud.pickType === 'prison' || ud.pickType === 'prison_item' || ud.pickType === 'prison_beacon') {
    const pr = sim.prisons.find((e) => e.id === ud.prisonId);
    if (pr) {
      showTooltip(ev, `Prison · Tier ${pr.tier}`, pr.name, `${pr.prisonersCount}/${pr.maxPrisoners} cells · ${pr.reformedCount} reformed`);
    }
  } else if (ud.pickType === 'greenhouse' || ud.pickType === 'greenhouse_item' || ud.pickType === 'greenhouse_beacon') {
    const gh = sim.greenhouses.find((e) => e.id === ud.greenhouseId);
    if (gh) {
      showTooltip(ev, `Greenhouse · Tier ${gh.tier}`, gh.name, `${gh.storedCrops} crops · ${Math.round(gh.growthProgress * 100)}% grown`);
    }
  } else if (ud.pickType === 'citizen') {
    const rec = sim.citizenRoster.find((c) => c.id === ud.citizenId);
    if (rec) {
      const role =
        rec.role === 'cook'
          ? 'Cook'
          : rec.role === 'hunter'
          ? 'Hunter'
          : rec.role === 'sawyer'
          ? 'Sawyer'
          : rec.role === 'carpenter'
          ? 'Carpenter'
          : rec.role === 'exporter'
          ? 'Export packer'
          : rec.role === 'doctor'
          ? 'Doctor'
          : rec.role === 'coal_factory_worker'
          ? 'Mine operator'
          : rec.role === 'coal_refiner'
          ? 'Refinery engineer'
          : rec.role === 'soldier'
          ? 'Soldier'
          : rec.role === 'coal_miner'
          ? 'Coal miner'
          : 'Timber cutter';
      showTooltip(
        ev,
        role,
        rec.name,
        `${rec.activity} · Fed ${Math.round(rec.hunger)}% · Warmth ${Math.round(rec.warmth)}%`
      );
    }
  } else if (ud.pickType === 'animal') {
    showTooltip(
      ev,
      'Wild game',
      'Arctic caribou',
      "Roams the outer forest. Build a hunter's lodge and assign hunters to harvest meat"
    );
  } else {
    hideTooltip();
  }
});

canvas.addEventListener('pointerleave', hideTooltip);

canvas.addEventListener('pointerup', (ev) => {
  const isTouch = ev.pointerType === 'touch';
  if (isTouch) {
    activeTouchPointers.delete(ev.pointerId);
    if (wasMultiTouchGesture) {
      if (activeTouchPointers.size === 0) wasMultiTouchGesture = false;
      return;
    }
  }
  const tapSlop = isTouch ? 12 : 6;
  if (Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY) > tapSlop) return;

  // Detect native mobile double-tap on a building to zoom smoothly inside its interior!
  if (isTouch && buildMode === null) {
    const now = performance.now();
    if (
      now - lastTouchTapTime < 340 &&
      Math.hypot(ev.clientX - lastTouchTapX, ev.clientY - lastTouchTapY) < 30
    ) {
      lastTouchTapTime = 0;
      canvas.dispatchEvent(
        new MouseEvent('dblclick', { clientX: ev.clientX, clientY: ev.clientY, bubbles: true })
      );
      return;
    }
    lastTouchTapTime = now;
    lastTouchTapX = ev.clientX;
    lastTouchTapY = ev.clientY;
  }

  updatePointerNDC(ev);
  raycaster.setFromCamera(pointerNDC, camera);

  if (buildMode !== null) {
    const groundHits = raycaster.intersectObject(env.terrainMesh, false);
    if (groundHits.length === 0) return;
    const pt = groundHits[0].point;

    if (buildMode === 'road') {
      const snapped = sim.snapRoadPoint(pt.x, pt.z, roadDrawStart);
      if (!roadDrawStart) {
        roadDrawStart = { x: snapped.x, z: snapped.z };
        env.updateRoadPreview(snapped.x, snapped.z, null, null, true);
        elModeBannerText.textContent = 'Road · Move cursor to set direction & length, then click to build!';
      } else {
        const seg = sim.addCustomRoad(roadDrawStart.x, roadDrawStart.z, snapped.x, snapped.z);
        if (seg) {
          env.syncCustomRoads(sim.customRoads);
          citizenMgr.setCustomRoads(sim.customRoads);
          roadDrawStart = { x: seg.x2, z: seg.z2 };
          env.updateRoadPreview(seg.x2, seg.z2, null, null, true);
        }
      }
      return;
    }

    if (buildMode === 'dorm') {
      const check = sim.validateFreeHousePlacement(pt.x, pt.z, selectedHouseStyle);
      const built = sim.establishFreeHouse(pt.x, pt.z, selectedHouseStyle);
      if (built) {
        if (check.nearestRoadPt) {
          env.addFreeHouseDriveway(built.x, built.z, check.nearestRoadPt);
        }
        syncDormActorsAndEnvironment();
        setBuildMode(null);
        setSelection({ type: 'dorm', id: built.id });
      }
      return;
    }

    // Freeform placement for ALL other buildings cleanly aligned with user-drawn roads!
    const dims: Record<string, { w: number; d: number; label: string }> = {
      hunter: { w: 7.1, d: 5.1, label: 'Market Shop' },
      cookhouse: { w: 7.2, d: 5.2, label: 'Burger King' },
      sawmill: { w: 7.2, d: 5.2, label: 'Medical Store' },
      carpentry: { w: 7.2, d: 5.2, label: 'City Bank' },
      export: { w: 8.8, d: 6.2, label: 'Global Export Hub' },
      hospital: { w: 8.2, d: 5.8, label: 'City Hospital' },
      coalmine: { w: 7.0, d: 5.0, label: 'Coal Mine' },
      refinery: { w: 7.0, d: 5.0, label: 'Coal Refinery' },
      army: { w: 7.2, d: 5.2, label: 'Police Station' },
      prison: { w: 7.2, d: 5.2, label: 'City Prison' },
      greenhouse: { w: 7.4, d: 5.4, label: 'Greenhouse' }
    };
    const spec = dims[buildMode] ?? { w: 7.2, d: 5.2, label: buildMode };
    const check = sim.validateFreeBuildingPlacement(pt.x, pt.z, spec.w, spec.d, spec.label);
    if (!check.valid) {
      pushToast({ text: check.reason, tone: 'warn' });
      return;
    }
    const dynPlot = sim.createDynamicPlotAt(pt.x, pt.z);
    const plotId = dynPlot.id;
    let builtId: string | null = null;
    let selType: Selection = null;
    if (buildMode === 'hunter') {
      const b = sim.establishHunterLodgeOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'hunter', id: b.id }; }
    } else if (buildMode === 'cookhouse') {
      const b = sim.establishCookhouseOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'cookhouse', id: b.id }; }
    } else if (buildMode === 'sawmill') {
      const b = sim.establishSawmillOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'sawmill', id: b.id }; }
    } else if (buildMode === 'carpentry') {
      const b = sim.establishCarpentryOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'carpentry', id: b.id }; }
    } else if (buildMode === 'export') {
      const b = sim.establishExportHouseOnPlot(plotId);
      if (b) { b.customRotY = check.rotY; builtId = b.id; selType = { type: 'export', id: b.id }; }
    } else if (buildMode === 'hospital') {
      const b = sim.establishHospitalOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'hospital', id: b.id }; }
    } else if (buildMode === 'coalmine') {
      const b = sim.establishCoalMineOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'coalmine', id: b.id }; }
    } else if (buildMode === 'refinery') {
      const b = sim.establishCoalRefineryOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'refinery', id: b.id }; }
    } else if (buildMode === 'army') {
      const b = sim.establishArmyCampOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'army', id: b.id }; }
    } else if (buildMode === 'prison') {
      const b = sim.establishPrisonOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'prison', id: b.id }; }
    } else if (buildMode === 'greenhouse') {
      const b = sim.establishGreenhouseOnPlot(plotId);
      if (b) { builtId = b.id; selType = { type: 'greenhouse', id: b.id }; }
    }
    if (builtId && selType) {
      syncDormActorsAndEnvironment();
      // Auto-orient the newly placed building straight toward the nearest road & pave its driveway!
      const actorMap: Record<string, { group: THREE.Group } | undefined> = {
        hunter: hunterActors.get(builtId),
        cookhouse: cookhouseActors.get(builtId),
        sawmill: sawmillActors.get(builtId),
        carpentry: carpentryActors.get(builtId),
        export: exportActors.get(builtId),
        hospital: hospitalActors.get(builtId),
        coalmine: coalMineActors.get(builtId),
        refinery: coalRefineryActors.get(builtId),
        army: armyCampActors.get(builtId),
        prison: prisonActors.get(builtId),
        greenhouse: greenhouseActors.get(builtId)
      };
      const actor = actorMap[buildMode];
      if (actor) actor.group.rotation.y = check.rotY;
      if (check.nearestRoadPt) {
        env.addFreeHouseDriveway(pt.x, pt.z, check.nearestRoadPt);
      }
      setBuildMode(null);
      setSelection(selType);
    }
    return;
  }

  const pickables: THREE.Object3D[] = [
    citizenMgr.group,
    furnaceActor.group,
    dormGroup,
    hunterGroup,
    cookhouseGroup,
    sawmillGroup,
    carpentryGroup,
    exportGroup,
    wagonGroup,
    hospitalGroup,
    coalMineGroup,
    coalRefineryGroup,
    armyCampGroup,
    patrolGroup,
    prisonGroup,
    greenhouseGroup,
    ...env.resourceNodes.map((n) => n.mesh)
  ];
  const hits = raycaster.intersectObjects(pickables, true);
  const hit = hits.find(
    (h) => h.object.userData?.pickType && isObjectVisibleInHierarchy(h.object)
  );

  if (!hit) {
    setSelection(null);
    return;
  }

  const ud = hit.object.userData;
  if (ud.pickType === 'citizen') {
    setSelection({ type: 'citizen', id: ud.citizenId as number });
  } else if (ud.pickType === 'furnace') {
    setSelection({ type: 'furnace' });
  } else if (ud.pickType === 'export_ready' || ud.pickType === 'export_house') {
    setSelection({ type: 'export', id: ud.exportId as string });
  } else if (ud.pickType === 'hospital_beacon') {
    const hId = ud.hospitalId as string;
    const uKey = ud.upgradeKey as HospitalUpgradeKey;
    hospitalInspectorTab = 'upgrades';
    setSelection({ type: 'hospital', id: hId });
    if (sim.upgradeHospital(hId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'hospital' || ud.pickType === 'hospital_item') {
    setSelection({ type: 'hospital', id: ud.hospitalId as string });
  } else if (ud.pickType === 'coalmine_beacon') {
    const cmId = ud.coalMineId as string;
    const uKey = ud.upgradeKey as CoalMineUpgradeKey;
    coalMineInspectorTab = 'upgrades';
    setSelection({ type: 'coalmine', id: cmId });
    if (sim.upgradeCoalMine(cmId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'coalmine' || ud.pickType === 'coalmine_item') {
    setSelection({ type: 'coalmine', id: ud.coalMineId as string });
  } else if (ud.pickType === 'refinery_beacon') {
    const crId = ud.refineryId as string;
    const uKey = ud.upgradeKey as CoalRefineryUpgradeKey;
    refineryInspectorTab = 'upgrades';
    setSelection({ type: 'refinery', id: crId });
    if (sim.upgradeCoalRefinery(crId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'refinery' || ud.pickType === 'refinery_item') {
    setSelection({ type: 'refinery', id: ud.refineryId as string });
  } else if (ud.pickType === 'armycamp_beacon') {
    const acId = ud.armyCampId as string;
    const uKey = ud.upgradeKey as ArmyCampUpgradeKey;
    armyInspectorTab = 'upgrades';
    setSelection({ type: 'army', id: acId });
    if (sim.upgradeArmyCamp(acId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'army_rider') {
    setSelection({ type: 'citizen', id: ud.citizenId as number });
  } else if (ud.pickType === 'armycamp' || ud.pickType === 'armycamp_item') {
    setSelection({ type: 'army', id: ud.armyCampId as string });
  } else if (ud.pickType === 'prison_beacon') {
    const prId = ud.prisonId as string;
    const uKey = ud.upgradeKey as PrisonUpgradeKey;
    prisonInspectorTab = 'upgrades';
    setSelection({ type: 'prison', id: prId });
    if (sim.upgradePrison(prId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'prison' || ud.pickType === 'prison_item') {
    setSelection({ type: 'prison', id: ud.prisonId as string });
  } else if (ud.pickType === 'greenhouse_beacon') {
    const ghId = ud.greenhouseId as string;
    const uKey = ud.upgradeKey as GreenhouseUpgradeKey;
    greenhouseInspectorTab = 'upgrades';
    setSelection({ type: 'greenhouse', id: ghId });
    if (sim.upgradeGreenhouse(ghId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'greenhouse' || ud.pickType === 'greenhouse_item') {
    setSelection({ type: 'greenhouse', id: ud.greenhouseId as string });
  } else if (ud.pickType === 'sawmill_beacon') {
    const smId = ud.sawmillId as string;
    const uKey = ud.upgradeKey as SawmillUpgradeKey;
    highlightedSawmillItem = uKey;
    sawmillInspectorTab = 'upgrades';
    setSelection({ type: 'sawmill', id: smId });
    if (sim.upgradeSawmill(smId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'sawmill_item') {
    highlightedSawmillItem = ud.upgradeKey as SawmillUpgradeKey;
    sawmillInspectorTab = 'upgrades';
    setSelection({ type: 'sawmill', id: ud.sawmillId as string });
  } else if (ud.pickType === 'sawmill') {
    highlightedSawmillItem = null;
    setSelection({ type: 'sawmill', id: ud.sawmillId as string });
  } else if (ud.pickType === 'carpentry_beacon') {
    const cpId = ud.carpentryId as string;
    const uKey = ud.upgradeKey as CarpentryUpgradeKey;
    highlightedCarpentryItem = uKey;
    carpentryInspectorTab = 'upgrades';
    setSelection({ type: 'carpentry', id: cpId });
    if (sim.upgradeCarpentry(cpId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'carpentry_item') {
    highlightedCarpentryItem = ud.upgradeKey as CarpentryUpgradeKey;
    carpentryInspectorTab = 'upgrades';
    setSelection({ type: 'carpentry', id: ud.carpentryId as string });
  } else if (ud.pickType === 'carpentry') {
    highlightedCarpentryItem = null;
    setSelection({ type: 'carpentry', id: ud.carpentryId as string });
  } else if (ud.pickType === 'cookhouse_beacon') {
    const chId = ud.cookhouseId as string;
    const uKey = ud.upgradeKey as CookhouseUpgradeKey;
    highlightedCookhouseItem = uKey;
    cookhouseInspectorTab = 'upgrades';
    setSelection({ type: 'cookhouse', id: chId });
    if (sim.upgradeCookhouse(chId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'cookhouse_item') {
    highlightedCookhouseItem = ud.upgradeKey as CookhouseUpgradeKey;
    cookhouseInspectorTab = 'upgrades';
    setSelection({ type: 'cookhouse', id: ud.cookhouseId as string });
  } else if (ud.pickType === 'cookhouse') {
    highlightedCookhouseItem = null;
    setSelection({ type: 'cookhouse', id: ud.cookhouseId as string });
  } else if (ud.pickType === 'hunter_beacon') {
    const lodgeId = ud.lodgeId as string;
    const uKey = ud.upgradeKey as HunterUpgradeKey;
    highlightedHunterItem = uKey;
    hunterInspectorTab = 'upgrades';
    setSelection({ type: 'hunter', id: lodgeId });
    if (sim.upgradeHunterLodge(lodgeId, uKey)) {
      syncDormActorsAndEnvironment();
      renderInspector(true);
    }
  } else if (ud.pickType === 'hunter_item') {
    highlightedHunterItem = ud.upgradeKey as HunterUpgradeKey;
    hunterInspectorTab = 'upgrades';
    setSelection({ type: 'hunter', id: ud.lodgeId as string });
  } else if (ud.pickType === 'hunter_lodge') {
    highlightedHunterItem = null;
    setSelection({ type: 'hunter', id: ud.lodgeId as string });
  } else if (ud.pickType === 'beacon') {
    const dormId = ud.dormId as string;
    const itemKey = ud.itemKey as InteriorItemKey;
    setSelection({ type: 'dorm', id: dormId }, itemKey);
    sim.upgradeDormInterior(dormId, itemKey);
    renderInspector(true);
  } else if (ud.pickType === 'interior') {
    setSelection({ type: 'dorm', id: ud.dormId as string }, ud.itemKey as InteriorItemKey);
  } else if (ud.pickType === 'dorm') {
    setSelection({ type: 'dorm', id: ud.dormId as string });
  } else if (ud.pickType === 'resource') {
    sim.gatherManual(ud.resourceKind as 'coal' | 'wood');
  }
});

canvas.addEventListener('dblclick', (ev) => {
  if (buildMode !== null) return;
  updatePointerNDC(ev);
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(
    [dormGroup, hunterGroup, cookhouseGroup, sawmillGroup, carpentryGroup, exportGroup, hospitalGroup, coalMineGroup, coalRefineryGroup, armyCampGroup, prisonGroup, greenhouseGroup],
    true
  );
  const hit = hits.find(
    (h) =>
      h.object.userData?.dormId ||
      h.object.userData?.lodgeId ||
      h.object.userData?.cookhouseId ||
      h.object.userData?.sawmillId ||
      h.object.userData?.carpentryId ||
      h.object.userData?.exportId ||
      h.object.userData?.hospitalId ||
      h.object.userData?.coalMineId ||
      h.object.userData?.refineryId ||
      h.object.userData?.armyCampId ||
      h.object.userData?.prisonId ||
      h.object.userData?.greenhouseId
  );
  if (!hit) return;
  if (hit.object.userData?.dormId) {
    const dorm = sim.dorms.find((d) => d.id === hit.object.userData.dormId);
    if (dorm) {
      setSelection({ type: 'dorm', id: dorm.id });
      focusDormInterior(dorm);
    }
  } else if (hit.object.userData?.lodgeId) {
    const lodge = sim.hunterLodges.find((l) => l.id === hit.object.userData.lodgeId);
    if (lodge) {
      setSelection({ type: 'hunter', id: lodge.id });
      focusBuildingInterior(lodge);
    }
  } else if (hit.object.userData?.cookhouseId) {
    const ch = sim.cookhouses.find((c) => c.id === hit.object.userData.cookhouseId);
    if (ch) {
      setSelection({ type: 'cookhouse', id: ch.id });
      focusBuildingInterior(ch);
    }
  } else if (hit.object.userData?.sawmillId) {
    const sm = sim.sawmills.find((s) => s.id === hit.object.userData.sawmillId);
    if (sm) {
      setSelection({ type: 'sawmill', id: sm.id });
      focusBuildingInterior(sm);
    }
  } else if (hit.object.userData?.carpentryId) {
    const cp = sim.carpentries.find((c) => c.id === hit.object.userData.carpentryId);
    if (cp) {
      setSelection({ type: 'carpentry', id: cp.id });
      focusBuildingInterior(cp);
    }
  } else if (hit.object.userData?.hospitalId) {
    const h = sim.hospitals.find((e) => e.id === hit.object.userData.hospitalId);
    if (h) {
      setSelection({ type: 'hospital', id: h.id });
      focusBuildingInterior(h);
    }
  } else if (hit.object.userData?.coalMineId) {
    const cm = sim.coalMines.find((e) => e.id === hit.object.userData.coalMineId);
    if (cm) {
      setSelection({ type: 'coalmine', id: cm.id });
      focusBuildingInterior(cm);
    }
  } else if (hit.object.userData?.refineryId) {
    const cr = sim.coalRefineries.find((e) => e.id === hit.object.userData.refineryId);
    if (cr) {
      setSelection({ type: 'refinery', id: cr.id });
      focusBuildingInterior(cr);
    }
  } else if (hit.object.userData?.armyCampId) {
    const ac = sim.armyCamps.find((e) => e.id === hit.object.userData.armyCampId);
    if (ac) {
      setSelection({ type: 'army', id: ac.id });
      focusBuildingInterior(ac);
    }
  } else if (hit.object.userData?.prisonId) {
    const pr = sim.prisons.find((e) => e.id === hit.object.userData.prisonId);
    if (pr) {
      setSelection({ type: 'prison', id: pr.id });
      focusBuildingInterior(pr);
    }
  } else if (hit.object.userData?.greenhouseId) {
    const gh = sim.greenhouses.find((e) => e.id === hit.object.userData.greenhouseId);
    if (gh) {
      setSelection({ type: 'greenhouse', id: gh.id });
      focusBuildingInterior(gh);
    }
  } else if (hit.object.userData?.exportId) {
    const eh = sim.exportHouses.find((e) => e.id === hit.object.userData.exportId);
    if (eh) {
      setSelection({ type: 'export', id: eh.id });
      focusBuildingInterior(eh);
    }
  }
});

// --- Inspector Panel Rendering (scroll-preserving, zero-flicker!) ---
function setInspectorBodyPreservingScroll(html: string): void {
  const prevScroll = elInspBody.scrollTop;
  elInspBody.innerHTML = html;
  elInspBody.scrollTop = prevScroll;
}

function renderInspector(force = false): void {
  if (!selection) {
    elInspector.classList.add('hidden');
    return;
  }

  // 1. CITIZEN INSPECTOR
  if (selection.type === 'citizen') {
    const selectedCitId = selection.id;
    const rec = sim.citizenRoster.find((c) => c.id === selectedCitId);
    if (!rec) {
      setSelection(null);
      return;
    }
    const home = sim.dorms.find((d) => d.id === rec.dormId);
    const key = `cit-${rec.id}-${Math.round(rec.warmth)}-${Math.round(rec.energy)}-${Math.round(rec.hunger)}-${Math.round(rec.health)}-${rec.activity}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    const roleLabel =
      rec.role === 'cook'
        ? 'Cook'
        : rec.role === 'hunter'
        ? 'Hunter'
        : rec.role === 'sawyer'
        ? 'Sawyer'
        : rec.role === 'carpenter'
        ? 'Carpenter'
        : rec.role === 'exporter'
        ? 'Export packer'
        : rec.role === 'doctor'
        ? 'Doctor'
        : rec.role === 'coal_factory_worker'
        ? 'Mine operator'
        : rec.role === 'coal_refiner'
        ? 'Refinery engineer'
        : rec.role === 'soldier'
        ? 'Soldier'
        : rec.role === 'jailer'
        ? 'Prison warden'
        : rec.role === 'farmer'
        ? 'Farmer'
        : rec.role === 'coal_miner'
        ? 'Coal miner'
        : 'Timber cutter';
    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `${roleLabel} · ${home?.name ?? 'Outpost'}`;
    elInspTitle.textContent = rec.name;

    const healthClass =
      rec.healthState === 'healthy' ? 'warm' : rec.healthState === 'chilled' ? 'chilly' : 'sick';

    setInspectorBodyPreservingScroll(`
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Status</div>
          <div class="stat-v ${healthClass}">${titleCase(rec.healthState)}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Activity</div>
          <div class="stat-v" style="font-size:15px;">${rec.activity}</div>
        </div>
      </div>
      <div class="need-row">
        <div class="need-head"><span>Hunger & nourishment</span><span>${Math.round(rec.hunger)}%</span></div>
        <div class="need-bar"><div class="need-fill hunger" style="width:${Math.round(rec.hunger)}%"></div></div>
      </div>
      <div class="need-row">
        <div class="need-head"><span>Body warmth</span><span>${Math.round(rec.warmth)}%</span></div>
        <div class="need-bar"><div class="need-fill warmth" style="width:${Math.round(rec.warmth)}%"></div></div>
      </div>
      <div class="need-row">
        <div class="need-head"><span>Rest and energy</span><span>${Math.round(rec.energy)}%</span></div>
        <div class="need-bar"><div class="need-fill energy" style="width:${Math.round(rec.energy)}%"></div></div>
      </div>
      <div class="need-row">
        <div class="need-head"><span>Health</span><span>${Math.round(rec.health)}%</span></div>
        <div class="need-bar"><div class="need-fill health" style="width:${Math.round(rec.health)}%"></div></div>
      </div>
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-follow-citizen">
          <span>Focus on citizen</span>
          <span>View</span>
        </button>
        <button class="action-btn secondary" id="insp-open-home" style="width:auto;">
          <span>Home dorm</span>
        </button>
      </div>
    `);

    elInspBody.querySelector('#insp-follow-citizen')?.addEventListener('click', () => {
      const pos = citizenMgr.getCitizenWorldPosition(rec.id);
      if (pos) {
        smoothFocusCamera(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), new THREE.Vector3(5.5, 6.2, 6.2));
      }
    });

    elInspBody.querySelector('#insp-open-home')?.addEventListener('click', () => {
      if (home) {
        setSelection({ type: 'dorm', id: home.id });
        focusDormInterior(home);
      }
    });
    return;
  }

  // 2. FURNACE INSPECTOR
  if (selection.type === 'furnace') {
    const cfg = FURNACE_LEVELS[sim.furnaceLevel];
    const key = `furnace-${sim.furnaceLevel}-${Math.floor(sim.coal)}-${sim.weather}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = 'Civic geothermal hub';
    elInspTitle.textContent = 'City Center';

    const powerButtons = ([0, 1, 2, 3] as FurnaceLevel[])
      .map(
        (lvl) =>
          `<button class="power-btn ${sim.furnaceLevel === lvl ? 'active' : ''}" data-furnace-lvl="${lvl}">${titleCase(FURNACE_LEVELS[lvl].label)}</button>`
      )
      .join('');

    elInspBody.innerHTML = `
      <p class="insp-desc">Modern civic hub and geothermal core keeping the city warm and connected. Higher output expands the heated zone during blizzards.</p>
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Heat output</div>
          <div class="stat-v warm">+${cfg.heatBonus}°C</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Warm radius</div>
          <div class="stat-v">${cfg.warmRadius.toFixed(0)} m</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Coal burn</div>
          <div class="stat-v">${cfg.coalPerMinute}/min</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Outside temp</div>
          <div class="stat-v cold">${sim.getAmbientTemp()}°C</div>
        </div>
      </div>
      <div>
        <div class="stat-k" style="margin-bottom:6px;">Power level</div>
        <div class="power-row">${powerButtons}</div>
      </div>
      <button class="action-btn secondary" id="insp-focus-btn">
        <span>Focus camera on furnace</span>
        <span>View</span>
      </button>
    `;

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-furnace-lvl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.dataset.furnaceLvl) as FurnaceLevel;
        sim.setFurnaceLevel(lvl);
        syncDormActorsAndEnvironment();
        renderInspector(true);
      });
    });

    elInspBody.querySelector('#insp-focus-btn')?.addEventListener('click', () => {
      smoothFocusCamera(new THREE.Vector3(0, 2.4, 0), new THREE.Vector3(12, 9.5, 13));
    });
    return;
  }

  // 2b. HUNTER'S LODGE INSPECTOR
  if (selection.type === 'hunter') {
    const selectedLodgeId = selection.id;
    const lodge = sim.hunterLodges.find((l) => l.id === selectedLodgeId);
    if (!lodge) {
      setSelection(null);
      return;
    }

    const lodgeActor = hunterActors.get(lodge.id);
    const isRoofForced = forceOpenRoofBuildingId === lodge.id;
    const roofStatus = lodgeActor?.isRoofOpen() ? 'open' : 'auto';
    const assigned = sim.getHunterLodgeAssignedWorkers(lodge.id);
    const maxWorkers = sim.getHunterLodgeMaxWorkers(lodge);
    const yieldPerHunt = sim.getHunterLodgeMeatYield(lodge);
    const availableCount = sim.citizenRoster.filter((c) => c.role !== 'hunter').length;

    const upgSig = HUNTER_UPGRADE_ORDER.map((k) => lodge.upgrades[k]).join('');
    const workerSig = assigned.map((w) => `${w.id}:${w.activity}`).join('|');
    const key = `hunter-${lodge.id}-${hunterInspectorTab}-${upgSig}-${lodge.storedMeat}-${lodge.insideCount}-${lodge.interiorTemp}-${availableCount}-${roofStatus}-${highlightedHunterItem ?? ''}-${workerSig}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `Market shop · Tier ${lodge.tier} · ${titleCase(lodge.ring)} ring · +${yieldPerHunt} stock/run`;
    elInspTitle.textContent = lodge.name;

    const insideWorkLabel =
      lodge.insideCount > 0
        ? `${lodge.insideCount} working inside`
        : assigned.length > 0
        ? `0/${assigned.length} out hunting`
        : 'No hunters assigned';

    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Stored meat</div>
          <div class="stat-v warm">${lodge.storedMeat} / ∞</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Inside workshop</div>
          <div class="stat-v" style="font-size:16px;">${insideWorkLabel}</div>
        </div>
      </div>
    `;

    const camBtnsHtml = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-hunter-zoom">
          <span>Zoom inside workshop</span>
          <span>Auto roof</span>
        </button>
        <button class="action-btn secondary" id="insp-hunter-peek" style="width:auto;">
          <span>${isRoofForced ? 'Show roof' : 'Peek'}</span>
        </button>
      </div>
    `;

    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${hunterInspectorTab === 'workers' ? 'active' : ''}" data-htab="workers">Hunters (${assigned.length}/${maxWorkers})</button>
        <button class="insp-tab-btn ${hunterInspectorTab === 'upgrades' ? 'active' : ''}" data-htab="upgrades">Upgrades (T${lodge.tier})</button>
      </div>
    `;

    let tabBody = '';
    if (hunterInspectorTab === 'workers') {
      const assignBar = `
        <div class="worker-assign-bar">
          <div>
            <div class="interior-item-label">Assigned hunters</div>
            <div class="resident-meta">${assigned.length} of ${maxWorkers} slots · ${availableCount} free citizens</div>
          </div>
          <div class="worker-assign-btns">
            <button class="assign-step-btn" id="btn-unassign-hunter" ${assigned.length <= 0 ? 'disabled' : ''}>−</button>
            <button class="assign-step-btn add" id="btn-assign-hunter" ${assigned.length >= maxWorkers || availableCount <= 0 ? 'disabled' : ''}>+ Assign</button>
          </div>
        </div>
      `;

      const workerRows = assigned
        .map(
          (w) => `
          <button class="resident-row" data-pick-citizen="${w.id}">
            <div>
              <div class="resident-name">${w.name}</div>
              <div class="resident-meta">${w.activity}</div>
            </div>
            <div class="resident-status">
              <div>Warmth ${Math.round(w.warmth)}%</div>
              <div>Energy ${Math.round(w.energy)}%</div>
            </div>
          </button>
        `
        )
        .join('');

      tabBody = `
        ${assignBar}
        <p class="insp-desc">Assigned hunters stalk live Arctic caribou beyond the outer trail, haul game back along dedicated roads, and extract meat indoors into unlimited storage.</p>
        <div class="interior-list">${workerRows || '<p class="insp-desc">No hunters assigned yet. Click + Assign above to send citizens hunting.</p>'}</div>
      `;
    } else {
      const cards = HUNTER_UPGRADE_ORDER.map((uKey) => {
        const def = HUNTER_UPGRADES[uKey];
        const curLvl = lodge.upgrades[uKey];
        const curCfg = def.levels[curLvl];
        const nextLvl = curLvl < 3 ? ((curLvl + 1) as InteriorLevel) : null;
        const nextCfg = nextLvl ? def.levels[nextLvl] : null;
        const canAfford = sim.canAffordHunterUpgrade(lodge, uKey);

        const pips = ([1, 2, 3] as InteriorLevel[])
          .map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`)
          .join('');

        let sub = 'Max level active';
        if (nextCfg) {
          const gains: string[] = [];
          const dMeat = nextCfg.meatPerHunt - curCfg.meatPerHunt;
          const dSlots = nextCfg.workerSlotsBonus - curCfg.workerSlotsBonus;
          const dMult = Math.round((nextCfg.yieldMultiplier - curCfg.yieldMultiplier) * 100);
          const dHeat = nextCfg.warmthBonus - curCfg.warmthBonus;
          if (dSlots > 0) gains.push(`+${dSlots} hunters`);
          if (dMeat > 0) gains.push(`+${dMeat} meat/hunt`);
          if (dMult > 0) gains.push(`+${dMult}% yield`);
          if (dHeat > 0) gains.push(`+${dHeat}°C`);
          sub = `Next: ${nextCfg.label}${gains.length ? ` (${gains.join(', ')})` : ''}`;
        }

        const costText = sim.unlimitedResources
          ? 'Free'
          : nextCfg
          ? `${nextCfg.woodCost}W${nextCfg.coalCost > 0 ? ` · ${nextCfg.coalCost}C` : ''}`
          : '';

        const btnHtml = nextCfg
          ? `<button class="mini-upgrade-btn" data-upgrade-hunter="${uKey}" ${canAfford ? '' : 'disabled'}>Upgrade · ${costText}</button>`
          : `<span class="mini-max-tag">Max Lv.3</span>`;

        return `
          <div class="interior-card ${highlightedHunterItem === uKey ? 'highlighted' : ''}">
            <div class="interior-top">
              <div class="interior-name-col">
                <span class="interior-kicker">${def.title}</span>
                <span class="interior-item-label">${curCfg.label}</span>
              </div>
              <div class="lvl-pips">${pips}</div>
            </div>
            <div class="interior-bottom">
              <span class="interior-bonus">${sub}</span>
              ${btnHtml}
            </div>
          </div>
        `;
      }).join('');

      const allMax = HUNTER_UPGRADE_ORDER.every((k) => lodge.upgrades[k] === 3);
      const nextTierTarget = lodge.tier === 1 ? 2 : 3;
      const bulkHtml = allMax
        ? `<div class="stat-cell" style="text-align:center;color:var(--status-warm);font-size:12px;">All workshop systems at Max Lv.3</div>`
        : `<button class="action-btn" id="btn-upgrade-all-hunter">
             <span>Upgrade all workshop to Lv.${nextTierTarget}</span>
             <span>${sim.unlimitedResources ? 'Free' : `Tier ${nextTierTarget}`}</span>
           </button>`;

      tabBody = `${bulkHtml}<div class="interior-list">${cards}</div>`;
    }

    setInspectorBodyPreservingScroll(`${statsHtml}${camBtnsHtml}${tabsHtml}${tabBody}`);

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-htab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        hunterInspectorTab = btn.dataset.htab as 'workers' | 'upgrades';
        renderInspector(true);
      });
    });

    elInspBody.querySelector('#insp-hunter-zoom')?.addEventListener('click', () => {
      focusBuildingInterior(lodge);
    });

    elInspBody.querySelector('#insp-hunter-peek')?.addEventListener('click', () => {
      forceOpenRoofBuildingId = forceOpenRoofBuildingId === lodge.id ? null : lodge.id;
      renderInspector(true);
    });

    elInspBody.querySelector('#btn-assign-hunter')?.addEventListener('click', () => {
      if (sim.assignHunterToLodge(lodge.id)) {
        renderInspector(true);
      }
    });

    elInspBody.querySelector('#btn-unassign-hunter')?.addEventListener('click', () => {
      if (sim.unassignHunterFromLodge(lodge.id)) {
        renderInspector(true);
      }
    });

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setSelection({ type: 'citizen', id: Number(btn.dataset.pickCitizen) });
      });
    });

    elInspBody.querySelector('#btn-upgrade-all-hunter')?.addEventListener('click', () => {
      if (sim.upgradeAllHunterLodge(lodge.id)) {
        syncDormActorsAndEnvironment();
        renderInspector(true);
      }
    });

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-hunter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uKey = btn.dataset.upgradeHunter as HunterUpgradeKey;
        if (sim.upgradeHunterLodge(lodge.id, uKey)) {
          syncDormActorsAndEnvironment();
          if (uKey === 'exterior') {
            focusBuildingExterior(lodge);
          } else if (!lodgeActor?.isRoofOpen()) {
            focusBuildingInterior(lodge);
          }
          renderInspector(true);
        }
      });
    });
    return;
  }

  // 2c. BURGER KING 24/7 RESTAURANT INSPECTOR
  if (selection.type === 'cookhouse') {
    const selectedChId = selection.id;
    const ch = sim.cookhouses.find((c) => c.id === selectedChId);
    if (!ch) {
      setSelection(null);
      return;
    }

    const chActor = cookhouseActors.get(ch.id);
    const isRoofForced = forceOpenRoofBuildingId === ch.id;
    const roofStatus = chActor?.isRoofOpen() ? 'open' : 'auto';
    const assigned = sim.getCookhouseAssignedCooks(ch.id);
    const dayCrew = sim.getCookhouseDayCooks(ch.id);
    const nightCrew = sim.getCookhouseNightCooks(ch.id);
    const maxDay = sim.getCookhouseMaxCooks(ch);
    const maxNight = sim.getCookhouseMaxNightCooks(ch);
    const is247 = nightCrew.length > 0;
    const mealsPerBatch = sim.getCookhouseMealsPerBatch(ch);
    const availableCount = sim.citizenRoster.filter((c) => c.role !== 'cook').length;
    const sizeSpec = getCookhouseSizeSpec(sim.citizens, ch.upgrades.dining);
    const advice = sim.getCookhouseAdvice(ch);

    const upgSig = COOKHOUSE_UPGRADE_ORDER.map((k) => ch.upgrades[k]).join('');
    const cookSig = assigned.map((w) => `${w.id}:${w.workShift ?? 'day'}:${w.activity}`).join('|');
    const key = `cookhouse-${ch.id}-${cookhouseInspectorTab}-${upgSig}-${sizeSpec.stage}-${ch.rawMeatStock}-${ch.cookedMeals}-${ch.insideCooks}-${ch.insideDiners}-${dayCrew.length}-${nightCrew.length}-${sim.citizens}-${availableCount}-${roofStatus}-${highlightedCookhouseItem ?? ''}-${cookSig}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `Burger King · ${is247 ? 'Open 24/7' : 'Daytime Only'} · ${mealsPerBatch} meals/batch`;
    elInspTitle.textContent = ch.name;

    const insideSummary =
      ch.insideDiners > 0
        ? `${ch.insideCooks} crew · ${ch.insideDiners} dining`
        : ch.insideCooks > 0
        ? `${ch.insideCooks} working inside`
        : assigned.length > 0
        ? `0/${assigned.length} on duty`
        : 'No staff assigned';

    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Fresh meals</div>
          <div class="stat-v warm">${ch.cookedMeals} ready</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Cold store</div>
          <div class="stat-v">${ch.rawMeatStock} beef</div>
        </div>
      </div>
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Inside restaurant</div>
          <div class="stat-v" style="font-size:15px;">${insideSummary}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Hours & rooms</div>
          <div class="stat-v" style="font-size:14px;">${is247 ? '24/7 Open' : 'Daytime'} · 16 seats</div>
        </div>
      </div>
      ${advice.needsExpansion ? `<div class="advice-banner urgent">${advice.message}</div>` : ''}
    `;

    const camBtnsHtml = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-ch-zoom">
          <span>Zoom inside Burger King</span>
          <span>Auto roof</span>
        </button>
        <button class="action-btn secondary" id="insp-ch-peek" style="width:auto;">
          <span>${isRoofForced ? 'Show roof' : 'Peek'}</span>
        </button>
      </div>
    `;

    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${cookhouseInspectorTab === 'cooks' ? 'active' : ''}" data-ctab="cooks">Staff (${dayCrew.length}D / ${nightCrew.length}N)</button>
        <button class="insp-tab-btn ${cookhouseInspectorTab === 'upgrades' ? 'active' : ''}" data-ctab="upgrades">Upgrades (T${ch.tier})</button>
      </div>
    `;

    let tabBody = '';
    if (cookhouseInspectorTab === 'cooks') {
      const assignBar = `
        <div class="worker-assign-bar">
          <div>
            <div class="interior-item-label">Day shift crew</div>
            <div class="resident-meta">${dayCrew.length} of ${maxDay} slots · Off at night · Eats lunch on-site</div>
          </div>
          <div class="worker-assign-btns">
            <button class="assign-step-btn" id="btn-unassign-cook-day" ${dayCrew.length <= 0 ? 'disabled' : ''}>−</button>
            <button class="assign-step-btn add" id="btn-assign-cook-day" ${dayCrew.length >= maxDay || availableCount <= 0 ? 'disabled' : ''}>+ Day</button>
          </div>
        </div>
        <div class="worker-assign-bar" style="margin-top:6px;">
          <div>
            <div class="interior-item-label">Extra night shift (24/7)</div>
            <div class="resident-meta">${nightCrew.length} of ${maxNight} slots · Runs Burger King all night</div>
          </div>
          <div class="worker-assign-btns">
            <button class="assign-step-btn" id="btn-unassign-cook-night" ${nightCrew.length <= 0 ? 'disabled' : ''}>−</button>
            <button class="assign-step-btn add" id="btn-assign-cook-night" ${nightCrew.length >= maxNight || availableCount <= 0 ? 'disabled' : ''}>+ Night</button>
          </div>
        </div>
      `;

      const cookRows = assigned
        .map(
          (w) => `
          <button class="resident-row" data-pick-citizen="${w.id}">
            <div>
              <div class="resident-name">${w.name} <span class="rec-badge" style="margin-left:4px;">${w.workShift === 'night' ? 'Night 24/7' : 'Day Shift'}</span></div>
              <div class="resident-meta">${w.activity}</div>
            </div>
            <div class="resident-status">
              <div>Fed ${Math.round(w.hunger)}%</div>
              <div>Warmth ${Math.round(w.warmth)}%</div>
            </div>
          </button>
        `
        )
        .join('');

      tabBody = `
        ${assignBar}
        <p class="insp-desc">Includes Flame-Broiler Kitchen, Walk-In Cold Store, Customer Washroom & Red-Booth Dining Hall. Burger King employees eat their lunch & dinner right here (never walk home). Day staff rest at night; add Extra Night Shift staff to run 24/7. Other citizens choose freely between Burger King and Home.</p>
        <div class="interior-list">${cookRows || '<p class="insp-desc">No staff assigned yet. Click + Day or + Night above to open the grill.</p>'}</div>
      `;
    } else {
      const cards = COOKHOUSE_UPGRADE_ORDER.map((uKey) => {
        const def = COOKHOUSE_UPGRADES[uKey];
        const curLvl = ch.upgrades[uKey];
        const curCfg = def.levels[curLvl];
        const nextLvl = curLvl < 3 ? ((curLvl + 1) as InteriorLevel) : null;
        const nextCfg = nextLvl ? def.levels[nextLvl] : null;
        const canAfford = sim.canAffordCookhouseUpgrade(ch, uKey);

        const pips = ([1, 2, 3] as InteriorLevel[])
          .map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`)
          .join('');

        let sub = 'Max level active';
        if (nextCfg) {
          const gains: string[] = [];
          const dSlots = nextCfg.cookSlotsBonus - curCfg.cookSlotsBonus;
          const dBatch = nextCfg.mealsPerBatch - curCfg.mealsPerBatch;
          const dCarry = nextCfg.carryMeatBonus - curCfg.carryMeatBonus;
          const dQual = nextCfg.mealQualityBonus - curCfg.mealQualityBonus;
          const dHeat = nextCfg.warmthBonus - curCfg.warmthBonus;
          if (dSlots > 0) gains.push(`+${dSlots} day & night staff`);
          if (dBatch > 0) gains.push(`+${dBatch} meals/batch`);
          if (dCarry > 0) gains.push(`+${dCarry} beef carry`);
          if (dQual > 0) gains.push(`+${dQual} meal quality`);
          if (dHeat > 0) gains.push(`+${dHeat}°C`);
          sub = `Next: ${nextCfg.label}${gains.length ? ` (${gains.join(', ')})` : ''}`;
        }

        const costText = sim.unlimitedResources
          ? 'Free'
          : nextCfg
          ? `${nextCfg.woodCost}W${nextCfg.coalCost > 0 ? ` · ${nextCfg.coalCost}C` : ''}`
          : '';

        const btnHtml = nextCfg
          ? `<button class="mini-upgrade-btn" data-upgrade-cookhouse="${uKey}" ${canAfford ? '' : 'disabled'}>Upgrade · ${costText}</button>`
          : `<span class="mini-max-tag">Max Lv.3</span>`;

        const recTag = advice.upgradeKey === uKey ? `<span class="rec-badge">Recommended</span>` : '';

        return `
          <div class="interior-card ${highlightedCookhouseItem === uKey || advice.upgradeKey === uKey ? 'highlighted' : ''}">
            <div class="interior-top">
              <div class="interior-name-col">
                <span class="interior-kicker">${def.title}${recTag}</span>
                <span class="interior-item-label">${curCfg.label}</span>
              </div>
              <div class="lvl-pips">${pips}</div>
            </div>
            <div class="interior-bottom">
              <span class="interior-bonus">${sub}</span>
              ${btnHtml}
            </div>
          </div>
        `;
      }).join('');

      const allMax = COOKHOUSE_UPGRADE_ORDER.every((k) => ch.upgrades[k] === 3);
      const nextTierTarget = ch.tier === 1 ? 2 : 3;
      const bulkHtml = allMax
        ? `<div class="stat-cell" style="text-align:center;color:var(--status-warm);font-size:12px;">All Burger King rooms at Max Lv.3</div>`
        : `<button class="action-btn" id="btn-upgrade-all-cookhouse">
             <span>Upgrade all Burger King to Lv.${nextTierTarget}</span>
             <span>${sim.unlimitedResources ? 'Free' : `Tier ${nextTierTarget}`}</span>
           </button>`;

      tabBody = `${!advice.needsExpansion ? `<div class="advice-banner">${advice.message}</div>` : ''}${bulkHtml}<div class="interior-list">${cards}</div>`;
    }

    setInspectorBodyPreservingScroll(`${statsHtml}${camBtnsHtml}${tabsHtml}${tabBody}`);

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-ctab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cookhouseInspectorTab = btn.dataset.ctab as 'cooks' | 'upgrades';
        renderInspector(true);
      });
    });

    elInspBody.querySelector('#insp-ch-zoom')?.addEventListener('click', () => {
      focusBuildingInterior(ch);
    });

    elInspBody.querySelector('#insp-ch-peek')?.addEventListener('click', () => {
      forceOpenRoofBuildingId = forceOpenRoofBuildingId === ch.id ? null : ch.id;
      renderInspector(true);
    });

    elInspBody.querySelector('#btn-assign-cook-day')?.addEventListener('click', () => {
      if (sim.assignCookToCookhouse(ch.id, 'day')) {
        renderInspector(true);
      }
    });

    elInspBody.querySelector('#btn-unassign-cook-day')?.addEventListener('click', () => {
      if (sim.unassignCookFromCookhouse(ch.id, 'day')) {
        renderInspector(true);
      }
    });

    elInspBody.querySelector('#btn-assign-cook-night')?.addEventListener('click', () => {
      if (sim.assignCookToCookhouse(ch.id, 'night')) {
        renderInspector(true);
      }
    });

    elInspBody.querySelector('#btn-unassign-cook-night')?.addEventListener('click', () => {
      if (sim.unassignCookFromCookhouse(ch.id, 'night')) {
        renderInspector(true);
      }
    });

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setSelection({ type: 'citizen', id: Number(btn.dataset.pickCitizen) });
      });
    });

    elInspBody.querySelector('#btn-upgrade-all-cookhouse')?.addEventListener('click', () => {
      if (sim.upgradeAllCookhouse(ch.id)) {
        syncDormActorsAndEnvironment();
        renderInspector(true);
      }
    });

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-cookhouse]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uKey = btn.dataset.upgradeCookhouse as CookhouseUpgradeKey;
        if (sim.upgradeCookhouse(ch.id, uKey)) {
          syncDormActorsAndEnvironment();
          if (uKey === 'exterior') {
            focusBuildingExterior(ch);
          } else if (!chActor?.isRoofOpen()) {
            focusBuildingInterior(ch);
          }
          renderInspector(true);
        }
      });
    });
    return;
  }

  // 2d. MODERN 24/7 MEDICAL STORE / PHARMACY INSPECTOR
  if (selection.type === 'sawmill') {
    const selectedSmId = selection.id;
    const sm = sim.sawmills.find((s) => s.id === selectedSmId);
    if (!sm) {
      setSelection(null);
      return;
    }

    const smActor = sawmillActors.get(sm.id);
    const isRoofForced = forceOpenRoofBuildingId === sm.id;
    const roofStatus = smActor?.isRoofOpen() ? 'open' : 'auto';
    const assigned = sim.getSawmillAssignedWorkers(sm.id);
    const dayStaff = sim.getSawmillDayWorkers(sm.id);
    const nightStaff = sim.getSawmillNightWorkers(sm.id);
    const maxDay = sim.getSawmillMaxWorkers(sm);
    const maxNight = sim.getSawmillMaxNightWorkers(sm);
    const is247 = nightStaff.length > 0;
    const yieldPerBatch = sim.getSawmillWoodYield(sm);
    const availableCount = sim.citizenRoster.filter((c) => c.role !== 'sawyer').length;

    const upgSig = SAWMILL_UPGRADE_ORDER.map((k) => sm.upgrades[k]).join('');
    const wSig = assigned.map((w) => `${w.id}:${w.workShift ?? 'day'}:${w.activity}`).join('|');
    const key = `sawmill-${sm.id}-${sawmillInspectorTab}-${upgSig}-${sm.storedWood}-${sm.insideCount}-${dayStaff.length}-${nightStaff.length}-${availableCount}-${roofStatus}-${highlightedSawmillItem ?? ''}-${wSig}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `Medical store · ${is247 ? 'Open 24/7' : 'Daytime Pharmacy'} · +${yieldPerBatch} packs/cycle`;
    elInspTitle.textContent = sm.name;

    const stockPct = Math.min(100, Math.round((sm.storedWood / 72) * 100));
    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Medicine stock</div>
          <div class="stat-v warm">${sm.storedWood} / ∞</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Pharmacy hours</div>
          <div class="stat-v" style="font-size:15px;">${is247 ? '24/7 Open' : 'Daytime'}</div>
        </div>
      </div>
      <div class="room-progress" style="margin-top:8px;">
        <div class="progress-head">
          <span>Cold-vault & Rx shelf stock</span>
          <span>${sm.storedWood >= 72 ? 'Fully stocked (∞)' : `${stockPct}% stocked`}</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${stockPct}%;"></div></div>
      </div>
    `;

    const camBtnsHtml = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-sm-zoom">
          <span>Zoom inside pharmacy</span>
          <span>Auto roof</span>
        </button>
        <button class="action-btn secondary" id="insp-sm-peek" style="width:auto;">
          <span>${isRoofForced ? 'Show roof' : 'Peek'}</span>
        </button>
      </div>
    `;

    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${sawmillInspectorTab === 'workers' ? 'active' : ''}" data-stab="workers">Staff (${dayStaff.length}D / ${nightStaff.length}N)</button>
        <button class="insp-tab-btn ${sawmillInspectorTab === 'upgrades' ? 'active' : ''}" data-stab="upgrades">Upgrades (T${sm.tier})</button>
      </div>
    `;

    let tabBody = '';
    if (sawmillInspectorTab === 'workers') {
      const assignBar = `
        <div class="worker-assign-bar">
          <div>
            <div class="interior-item-label">Day shift pharmacists</div>
            <div class="resident-meta">${dayStaff.length} of ${maxDay} slots · Rx counter & retail aisles</div>
          </div>
          <div class="worker-assign-btns">
            <button class="assign-step-btn" id="btn-unassign-sawyer-day" ${dayStaff.length <= 0 ? 'disabled' : ''}>−</button>
            <button class="assign-step-btn add" id="btn-assign-sawyer-day" ${dayStaff.length >= maxDay || availableCount <= 0 ? 'disabled' : ''}>+ Day</button>
          </div>
        </div>
        <div class="worker-assign-bar" style="margin-top:6px;">
          <div>
            <div class="interior-item-label">Extra night shift (24/7)</div>
            <div class="resident-meta">${nightStaff.length} of ${maxNight} slots · Night pharmacy, sleep daytime</div>
          </div>
          <div class="worker-assign-btns">
            <button class="assign-step-btn" id="btn-unassign-sawyer-night" ${nightStaff.length <= 0 ? 'disabled' : ''}>−</button>
            <button class="assign-step-btn add" id="btn-assign-sawyer-night" ${nightStaff.length >= maxNight || availableCount <= 0 ? 'disabled' : ''}>+ Night</button>
          </div>
        </div>
      `;
      const rows = assigned
        .map(
          (w) => `
          <button class="resident-row" data-pick-citizen="${w.id}">
            <div>
              <div class="resident-name">${w.name} <span class="rec-badge" style="margin-left:4px;">${w.workShift === 'night' ? 'Night 24/7' : 'Day Shift'}</span></div>
              <div class="resident-meta">${w.activity}</div>
            </div>
            <div class="resident-status">
              <div>Fed ${Math.round(w.hunger)}%</div>
              <div>Warmth ${Math.round(w.warmth)}%</div>
            </div>
          </button>
        `
        )
        .join('');
      tabBody = `
        ${assignBar}
        <p class="insp-desc">Modern Medical Store featuring Rx Dispensing Counter, illuminated medicine shelves, retail gondolas, refrigerated vaccine cooler, health kiosk, and enclosed -2°C cold stockroom. Assign Day & Night Shift staff for 24/7 service!</p>
        <div class="interior-list">${rows || '<p class="insp-desc">No pharmacists assigned yet. Click + Day or + Night above to open the pharmacy.</p>'}</div>
      `;
    } else {
      const cards = SAWMILL_UPGRADE_ORDER.map((uKey) => {
        const def = SAWMILL_UPGRADES[uKey];
        const curLvl = sm.upgrades[uKey];
        const curCfg = def.levels[curLvl];
        const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
        const canAfford = sim.canAffordSawmillUpgrade(sm, uKey);
        const pips = ([1, 2, 3] as InteriorLevel[])
          .map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`)
          .join('');
        const costText = sim.unlimitedResources
          ? 'Free'
          : nextCfg
          ? `${nextCfg.woodCost}W${nextCfg.coalCost > 0 ? ` · ${nextCfg.coalCost}C` : ''}`
          : '';
        const btnHtml = nextCfg
          ? `<button class="mini-upgrade-btn" data-upgrade-sawmill="${uKey}" ${canAfford ? '' : 'disabled'}>Upgrade · ${costText}</button>`
          : `<span class="mini-max-tag">Max Lv.3</span>`;
        return `
          <div class="interior-card ${highlightedSawmillItem === uKey ? 'highlighted' : ''}">
            <div class="interior-top">
              <div class="interior-name-col">
                <span class="interior-kicker">${def.title}</span>
                <span class="interior-item-label">${curCfg.label}</span>
              </div>
              <div class="lvl-pips">${pips}</div>
            </div>
            <div class="interior-bottom">
              <span class="interior-bonus">${nextCfg ? `Next: ${nextCfg.label}` : 'Max level active'}</span>
              ${btnHtml}
            </div>
          </div>
        `;
      }).join('');
      const allMax = SAWMILL_UPGRADE_ORDER.every((k) => sm.upgrades[k] === 3);
      const bulkHtml = allMax
        ? `<div class="stat-cell" style="text-align:center;color:var(--status-warm);font-size:12px;">All sawmill systems at Max Lv.3</div>`
        : `<button class="action-btn" id="btn-upgrade-all-sawmill">
             <span>Upgrade all sawmill to Lv.${sm.tier === 1 ? 2 : 3}</span>
             <span>${sim.unlimitedResources ? 'Free' : `Tier ${sm.tier === 1 ? 2 : 3}`}</span>
           </button>`;
      tabBody = `${bulkHtml}<div class="interior-list">${cards}</div>`;
    }

    setInspectorBodyPreservingScroll(`${statsHtml}${camBtnsHtml}${tabsHtml}${tabBody}`);

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-stab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sawmillInspectorTab = btn.dataset.stab as 'workers' | 'upgrades';
        renderInspector(true);
      });
    });
    elInspBody.querySelector('#insp-sm-zoom')?.addEventListener('click', () => focusBuildingInterior(sm));
    elInspBody.querySelector('#insp-sm-peek')?.addEventListener('click', () => {
      forceOpenRoofBuildingId = forceOpenRoofBuildingId === sm.id ? null : sm.id;
      renderInspector(true);
    });
    elInspBody.querySelector('#btn-burn-sawmill-wood')?.addEventListener('click', () => {
      const gained = sim.burnSawmillWoodInFurnace(sm.id);
      if (gained > 0) {
        spawnWorldPopup(new THREE.Vector3(0, 4.4, 0), `+${gained} fuel`, 'coal');
        renderInspector(true);
      }
    });
    elInspBody.querySelector('#btn-assign-sawyer-day')?.addEventListener('click', () => {
      if (sim.assignSawyerToSawmill(sm.id, 'day')) renderInspector(true);
    });
    elInspBody.querySelector('#btn-unassign-sawyer-day')?.addEventListener('click', () => {
      if (sim.unassignSawyerFromSawmill(sm.id, 'day')) renderInspector(true);
    });
    elInspBody.querySelector('#btn-assign-sawyer-night')?.addEventListener('click', () => {
      if (sim.assignSawyerToSawmill(sm.id, 'night')) renderInspector(true);
    });
    elInspBody.querySelector('#btn-unassign-sawyer-night')?.addEventListener('click', () => {
      if (sim.unassignSawyerFromSawmill(sm.id, 'night')) renderInspector(true);
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((btn) => {
      btn.addEventListener('click', () => setSelection({ type: 'citizen', id: Number(btn.dataset.pickCitizen) }));
    });
    elInspBody.querySelector('#btn-upgrade-all-sawmill')?.addEventListener('click', () => {
      if (sim.upgradeAllSawmill(sm.id)) {
        syncDormActorsAndEnvironment();
        renderInspector(true);
      }
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-sawmill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uKey = btn.dataset.upgradeSawmill as SawmillUpgradeKey;
        if (sim.upgradeSawmill(sm.id, uKey)) {
          syncDormActorsAndEnvironment();
          if (uKey === 'exterior') focusBuildingExterior(sm);
          else if (!smActor?.isRoofOpen()) focusBuildingInterior(sm);
          renderInspector(true);
        }
      });
    });
    return;
  }

  // 2e. CARPENTRY WORKSHOP (TABLES, CHAIRS & FIREWOOD FUEL) INSPECTOR
  if (selection.type === 'carpentry') {
    const selectedCpId = selection.id;
    const cp = sim.carpentries.find((c) => c.id === selectedCpId);
    if (!cp) {
      setSelection(null);
      return;
    }

    const cpActor = carpentryActors.get(cp.id);
    const isRoofForced = forceOpenRoofBuildingId === cp.id;
    const roofStatus = cpActor?.isRoofOpen() ? 'open' : 'auto';
    const assigned = sim.getCarpentryAssignedWorkers(cp.id);
    const maxWorkers = sim.getCarpentryMaxWorkers(cp);
    const totalAccounts = sim.getTotalBankAccounts();
    const totalDeposits = sim.getTotalBankDeposits();
    const availableCount = sim.citizenRoster.filter((c) => c.role !== 'carpenter').length;

    const upgSig = CARPENTRY_UPGRADE_ORDER.map((k) => cp.upgrades[k]).join('');
    const wSig = assigned.map((w) => `${w.id}:${w.activity}`).join('|');
    const key = `carpentry-${cp.id}-${carpentryInspectorTab}-${upgSig}-${totalAccounts}-${totalDeposits}-${cp.insideCount}-${availableCount}-${roofStatus}-${highlightedCarpentryItem ?? ''}-${wSig}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `City bank · Tier ${cp.tier} · Auto salary deposits`;
    elInspTitle.textContent = cp.name;

    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Open accounts</div>
          <div class="stat-v warm">${totalAccounts} / ${sim.citizens}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Total deposits</div>
          <div class="stat-v">$${totalDeposits}</div>
        </div>
      </div>
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Bank staff</div>
          <div class="stat-v" style="font-size:15px;">${assigned.length} / ${maxWorkers} bankers</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Account perks</div>
          <div class="stat-v" style="font-size:14px;">Auto-open on job</div>
        </div>
      </div>
    `;

    const camBtnsHtml = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-cp-zoom">
          <span>Zoom inside bank</span>
          <span>Auto roof</span>
        </button>
        <button class="action-btn secondary" id="insp-cp-peek" style="width:auto;">
          <span>${isRoofForced ? 'Show roof' : 'Peek'}</span>
        </button>
      </div>
    `;

    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${carpentryInspectorTab === 'workers' ? 'active' : ''}" data-cptab="workers">Bankers (${assigned.length}/${maxWorkers})</button>
        <button class="insp-tab-btn ${carpentryInspectorTab === 'upgrades' ? 'active' : ''}" data-cptab="upgrades">Upgrades (T${cp.tier})</button>
      </div>
    `;

    let tabBody = '';
    if (carpentryInspectorTab === 'workers') {
      const assignBar = `
        <div class="worker-assign-bar">
          <div>
            <div class="interior-item-label">Assigned bankers</div>
            <div class="resident-meta">${assigned.length} of ${maxWorkers} slots · ${availableCount} free citizens</div>
          </div>
          <div class="worker-assign-btns">
            <button class="assign-step-btn" id="btn-unassign-carpenter" ${assigned.length <= 0 ? 'disabled' : ''}>−</button>
            <button class="assign-step-btn add" id="btn-assign-carpenter" ${assigned.length >= maxWorkers || availableCount <= 0 ? 'disabled' : ''}>+ Assign</button>
          </div>
        </div>
      `;
      const acctRows = sim.citizenRoster
        .filter((c) => c.bankAccountNumber)
        .map(
          (w) => `
          <button class="resident-row" data-pick-citizen="${w.id}">
            <div>
              <div class="resident-name">${w.name} <span class="rec-badge" style="margin-left:4px;">${w.bankAccountNumber}</span></div>
              <div class="resident-meta">Cash $${Math.round(w.money)} · Bank $${Math.round(w.bankBalance)}</div>
            </div>
            <div class="resident-status">
              <div>${w.role.replace(/_/g, ' ')}</div>
            </div>
          </button>
        `
        )
        .join('');
      tabBody = `
        ${assignBar}
        <p class="insp-desc">Every citizen assigned to a job automatically opens a numbered City Bank account (FH-10XX) with direct occupation salary deposits ($50–$140/day). Citizens spend earnings on Burger King meals, Market groceries, and Medical Store prescriptions!</p>
        <div class="interior-list">${acctRows || '<p class="insp-desc">Assign citizens to jobs to automatically open their City Bank accounts.</p>'}</div>
      `;
    } else {
      const cards = CARPENTRY_UPGRADE_ORDER.map((uKey) => {
        const def = CARPENTRY_UPGRADES[uKey];
        const curLvl = cp.upgrades[uKey];
        const curCfg = def.levels[curLvl];
        const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
        const canAfford = sim.canAffordCarpentryUpgrade(cp, uKey);
        const pips = ([1, 2, 3] as InteriorLevel[])
          .map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`)
          .join('');
        const costText = sim.unlimitedResources
          ? 'Free'
          : nextCfg
          ? `${nextCfg.woodCost}W${nextCfg.coalCost > 0 ? ` · ${nextCfg.coalCost}C` : ''}`
          : '';
        const btnHtml = nextCfg
          ? `<button class="mini-upgrade-btn" data-upgrade-carpentry="${uKey}" ${canAfford ? '' : 'disabled'}>Upgrade · ${costText}</button>`
          : `<span class="mini-max-tag">Max Lv.3</span>`;
        return `
          <div class="interior-card ${highlightedCarpentryItem === uKey ? 'highlighted' : ''}">
            <div class="interior-top">
              <div class="interior-name-col">
                <span class="interior-kicker">${def.title}</span>
                <span class="interior-item-label">${curCfg.label}</span>
              </div>
              <div class="lvl-pips">${pips}</div>
            </div>
            <div class="interior-bottom">
              <span class="interior-bonus">${nextCfg ? `Next: ${nextCfg.label}` : 'Max level active'}</span>
              ${btnHtml}
            </div>
          </div>
        `;
      }).join('');
      const allMax = CARPENTRY_UPGRADE_ORDER.every((k) => cp.upgrades[k] === 3);
      const bulkHtml = allMax
        ? `<div class="stat-cell" style="text-align:center;color:var(--status-warm);font-size:12px;">All carpentry systems at Max Lv.3</div>`
        : `<button class="action-btn" id="btn-upgrade-all-carpentry">
             <span>Upgrade all carpentry to Lv.${cp.tier === 1 ? 2 : 3}</span>
             <span>${sim.unlimitedResources ? 'Free' : `Tier ${cp.tier === 1 ? 2 : 3}`}</span>
           </button>`;
      tabBody = `${bulkHtml}<div class="interior-list">${cards}</div>`;
    }

    setInspectorBodyPreservingScroll(`${statsHtml}${camBtnsHtml}${tabsHtml}${tabBody}`);

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-cptab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        carpentryInspectorTab = btn.dataset.cptab as 'workers' | 'upgrades';
        renderInspector(true);
      });
    });
    elInspBody.querySelector('#insp-cp-zoom')?.addEventListener('click', () => focusBuildingInterior(cp));
    elInspBody.querySelector('#insp-cp-peek')?.addEventListener('click', () => {
      forceOpenRoofBuildingId = forceOpenRoofBuildingId === cp.id ? null : cp.id;
      renderInspector(true);
    });
    elInspBody.querySelector('#btn-assign-carpenter')?.addEventListener('click', () => {
      if (sim.assignCarpenterToWorkshop(cp.id)) renderInspector(true);
    });
    elInspBody.querySelector('#btn-unassign-carpenter')?.addEventListener('click', () => {
      if (sim.unassignCarpenterFromWorkshop(cp.id)) renderInspector(true);
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((btn) => {
      btn.addEventListener('click', () => setSelection({ type: 'citizen', id: Number(btn.dataset.pickCitizen) }));
    });
    elInspBody.querySelector('#btn-upgrade-all-carpentry')?.addEventListener('click', () => {
      if (sim.upgradeAllCarpentry(cp.id)) {
        syncDormActorsAndEnvironment();
        renderInspector(true);
      }
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-carpentry]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uKey = btn.dataset.upgradeCarpentry as CarpentryUpgradeKey;
        if (sim.upgradeCarpentry(cp.id, uKey)) {
          syncDormActorsAndEnvironment();
          if (uKey === 'exterior') focusBuildingExterior(cp);
          else if (!cpActor?.isRoofOpen()) focusBuildingInterior(cp);
          renderInspector(true);
        }
      });
    });
    return;
  }

  // 2f. EXPORT HOUSE (BOX PACKING & HORSE-DRAWN GOLD CARAVAN) INSPECTOR
  if (selection.type === 'export') {
    const selectedExId = selection.id;
    const eh = sim.exportHouses.find((e) => e.id === selectedExId);
    if (!eh) {
      setSelection(null);
      return;
    }

    const ehActor = exportActors.get(eh.id);
    const isRoofForced = forceOpenRoofBuildingId === eh.id;
    const roofStatus = ehActor?.isRoofOpen() ? 'open' : 'auto';
    const assigned = sim.getExportAssignedWorkers(eh.id);
    const maxWorkers = sim.getExportMaxWorkers(eh);
    const goldPerBox = sim.getExportGoldPerBox(eh);
    const canExport = sim.canDispatchExport(eh);
    const availableCount = sim.citizenRoster.filter((c) => c.role !== 'exporter').length;
    const fillPct = Math.round((eh.packedBoxes / Math.max(1, eh.maxBoxes)) * 100);

    const upgSig = EXPORT_UPGRADE_ORDER.map((k) => eh.upgrades[k]).join('');
    const wSig = assigned.map((w) => `${w.id}:${w.activity}`).join('|');
    const key = `export-${eh.id}-${exportInspectorTab}-${upgSig}-${eh.packedBoxes}-${eh.maxBoxes}-${eh.unpackedFurniture}-${eh.unpackedCoal}-${eh.unpackedCrops ?? 0}-${eh.unpackedMeat ?? 0}-${eh.unpackedLumber ?? 0}-${eh.wagonState}-${eh.totalGoldEarned}-${eh.insideCount}-${availableCount}-${roofStatus}-${wSig}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `Global export hub · Tier ${eh.tier} · ${goldPerBox} gold/pallet`;
    elInspTitle.textContent = eh.name;

    const furnBoxes = Math.max(0, eh.packedBoxes - eh.packedCoalBoxes - (eh.packedCropBoxes ?? 0) - (eh.packedMeatBoxes ?? 0) - (eh.packedLumberBoxes ?? 0));
    const wagonLabel =
      eh.wagonState === 'departing'
        ? 'EV Semi on highway'
        : eh.wagonState === 'returning'
        ? 'EV Semi returning'
        : canExport
        ? 'Ready to dispatch'
        : 'Docked & loading';

    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Packed pallets</div>
          <div class="stat-v ${canExport ? 'warm' : ''}">${eh.packedBoxes} / ${eh.maxBoxes}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Gold earned</div>
          <div class="stat-v warm">${eh.totalGoldEarned} g</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">EV Freight Semi</div>
          <div class="stat-v" style="font-size:14px;">${wagonLabel}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Commodities</div>
          <div class="stat-v" style="font-size:12px;">${furnBoxes}F·${eh.packedCoalBoxes}C·${eh.packedCropBoxes ?? 0}V·${eh.packedMeatBoxes ?? 0}M·${eh.packedLumberBoxes ?? 0}L</div>
        </div>
      </div>
      <div class="need-row">
        <div class="need-head"><span>Shipment crate progress</span><span>${fillPct}%</span></div>
        <div class="need-bar"><div class="need-fill hunger" style="width:${fillPct}%"></div></div>
      </div>
      <button class="action-btn" id="btn-dispatch-export" ${canExport ? '' : 'disabled'}>
        <span>${canExport ? 'Dispatch export wagon' : eh.wagonState !== 'docked' ? 'Wagon traveling to outside city' : `Pack ${eh.maxBoxes - eh.packedBoxes} more box(es) to export`}</span>
        <span>+${(canExport ? eh.packedBoxes : eh.maxBoxes) * goldPerBox} gold</span>
      </button>
    `;

    const camBtnsHtml = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-ex-zoom">
          <span>Zoom inside depot</span>
          <span>Auto roof</span>
        </button>
        <button class="action-btn secondary" id="insp-ex-peek" style="width:auto;">
          <span>${isRoofForced ? 'Show roof' : 'Peek'}</span>
        </button>
      </div>
    `;

    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${exportInspectorTab === 'workers' ? 'active' : ''}" data-extab="workers">Packers (${assigned.length}/${maxWorkers})</button>
        <button class="insp-tab-btn ${exportInspectorTab === 'upgrades' ? 'active' : ''}" data-extab="upgrades">Upgrades (T${eh.tier})</button>
      </div>
    `;

    let tabBody = '';
    if (exportInspectorTab === 'workers') {
      const assignBar = `
        <div class="worker-assign-bar">
          <div>
            <div class="interior-item-label">Assigned packers</div>
            <div class="resident-meta">${assigned.length} of ${maxWorkers} slots · ${availableCount} free citizens</div>
          </div>
          <div class="worker-assign-btns">
            <button class="assign-step-btn" id="btn-unassign-exporter" ${assigned.length <= 0 ? 'disabled' : ''}>−</button>
            <button class="assign-step-btn add" id="btn-assign-exporter" ${assigned.length >= maxWorkers || availableCount <= 0 ? 'disabled' : ''}>+ Assign</button>
          </div>
        </div>
      `;
      const rows = assigned
        .map(
          (w) => `
          <button class="resident-row" data-pick-citizen="${w.id}">
            <div>
              <div class="resident-name">${w.name}</div>
              <div class="resident-meta">${w.activity}</div>
            </div>
            <div class="resident-status">
              <div>Fed ${Math.round(w.hunger)}%</div>
              <div>Warmth ${Math.round(w.warmth)}%</div>
            </div>
          </button>
        `
        )
        .join('');
      tabBody = `
        ${assignBar}
        <p class="insp-desc">Packers collect crafted <strong>tables & chairs</strong> (packed into golden-oak crates) and <strong>coal briquettes</strong> (packed into dark iron-bound drums with copper straps). Ready at ${eh.maxBoxes} boxes — currently ${eh.packedBoxes - eh.packedCoalBoxes} furniture · ${eh.packedCoalBoxes} coal.</p>
        <div class="interior-list">${rows || '<p class="insp-desc">No packers assigned yet. Click + Assign above to begin collecting & boxing furniture.</p>'}</div>
      `;
    } else {
      const cards = EXPORT_UPGRADE_ORDER.map((uKey) => {
        const def = EXPORT_UPGRADES[uKey];
        const curLvl = eh.upgrades[uKey];
        const curCfg = def.levels[curLvl];
        const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
        const canAfford = sim.canAffordExportUpgrade(eh, uKey);
        const pips = ([1, 2, 3] as InteriorLevel[])
          .map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`)
          .join('');
        const costText = sim.unlimitedResources
          ? 'Free'
          : nextCfg
          ? `${nextCfg.woodCost}W${nextCfg.coalCost > 0 ? ` · ${nextCfg.coalCost}C` : ''}`
          : '';
        const btnHtml = nextCfg
          ? `<button class="mini-upgrade-btn" data-upgrade-export="${uKey}" ${canAfford ? '' : 'disabled'}>Upgrade · ${costText}</button>`
          : `<span class="mini-max-tag">Max Lv.3</span>`;
        return `
          <div class="interior-card">
            <div class="interior-top">
              <div class="interior-name-col">
                <span class="interior-kicker">${def.title}</span>
                <span class="interior-item-label">${curCfg.label}</span>
              </div>
              <div class="lvl-pips">${pips}</div>
            </div>
            <div class="interior-bottom">
              <span class="interior-bonus">${nextCfg ? `Next: ${nextCfg.label}` : 'Max level active'}</span>
              ${btnHtml}
            </div>
          </div>
        `;
      }).join('');
      const allMax = EXPORT_UPGRADE_ORDER.every((k) => eh.upgrades[k] === 3);
      const bulkHtml = allMax
        ? `<div class="stat-cell" style="text-align:center;color:var(--status-warm);font-size:12px;">All export depot systems at Max Lv.3</div>`
        : `<button class="action-btn" id="btn-upgrade-all-export">
             <span>Upgrade all export depot to Lv.${eh.tier === 1 ? 2 : 3}</span>
             <span>${sim.unlimitedResources ? 'Free' : `Tier ${eh.tier === 1 ? 2 : 3}`}</span>
           </button>`;
      tabBody = `${bulkHtml}<div class="interior-list">${cards}</div>`;
    }

    setInspectorBodyPreservingScroll(`${statsHtml}${camBtnsHtml}${tabsHtml}${tabBody}`);

    elInspBody.querySelector('#btn-dispatch-export')?.addEventListener('click', () => {
      const coalSent = eh.packedCoalBoxes;
      const boxes = sim.dispatchExportWagon(eh.id);
      if (boxes > 0) {
        const wagon = exportWagons.get(eh.id);
        wagon?.dispatch(boxes, coalSent);
        renderInspector(true);
        updateHUD();
      }
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-extab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        exportInspectorTab = btn.dataset.extab as 'workers' | 'upgrades';
        renderInspector(true);
      });
    });
    elInspBody.querySelector('#insp-ex-zoom')?.addEventListener('click', () => focusBuildingInterior(eh));
    elInspBody.querySelector('#insp-ex-peek')?.addEventListener('click', () => {
      forceOpenRoofBuildingId = forceOpenRoofBuildingId === eh.id ? null : eh.id;
      renderInspector(true);
    });
    elInspBody.querySelector('#btn-assign-exporter')?.addEventListener('click', () => {
      if (sim.assignExporterToHouse(eh.id)) renderInspector(true);
    });
    elInspBody.querySelector('#btn-unassign-exporter')?.addEventListener('click', () => {
      if (sim.unassignExporterFromHouse(eh.id)) renderInspector(true);
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((btn) => {
      btn.addEventListener('click', () => setSelection({ type: 'citizen', id: Number(btn.dataset.pickCitizen) }));
    });
    elInspBody.querySelector('#btn-upgrade-all-export')?.addEventListener('click', () => {
      if (sim.upgradeAllExportHouse(eh.id)) {
        syncDormActorsAndEnvironment();
        renderInspector(true);
      }
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uKey = btn.dataset.upgradeExport as ExportUpgradeKey;
        if (sim.upgradeExportHouse(eh.id, uKey)) {
          syncDormActorsAndEnvironment();
          renderInspector(true);
        }
      });
    });
    return;
  }

  // 2g. GRAND HOSPITAL / ARCTIC INFIRMARY INSPECTOR
  if (selection.type === 'hospital') {
    const selectedHId = selection.id;
    const h = sim.hospitals.find((e) => e.id === selectedHId);
    if (!h) {
      setSelection(null);
      return;
    }
    const hActor = hospitalActors.get(h.id);
    const isRoofForced = forceOpenRoofBuildingId === h.id;
    const roofStatus = hActor?.isRoofOpen() ? 'open' : 'auto';
    const doctors = sim.getHospitalAssignedDoctors(h.id);
    const dayDocs = sim.getHospitalDayDoctors(h.id);
    const nightDocs = sim.getHospitalNightDoctors(h.id);
    const maxDayDocs = sim.getHospitalMaxDoctors(h);
    const maxNightDocs = sim.getHospitalMaxNightDoctors(h);
    const is247ER = nightDocs.length > 0;
    const availableCount = sim.citizenRoster.filter((c) => c.role !== 'doctor').length;
    const sickTotal = sim.getSickCount();
    const healRate = sim.getHospitalHealRate(h);

    const upgSig = HOSPITAL_UPGRADE_ORDER.map((k) => h.upgrades[k]).join('');
    const dSig = doctors.map((w) => `${w.id}:${w.workShift ?? 'day'}:${w.activity}`).join('|');
    const key = `hosp-${h.id}-${hospitalInspectorTab}-${upgSig}-${h.patientsInside}-${h.maxBeds}-${h.medicineStock}-${h.totalCured}-${dayDocs.length}-${nightDocs.length}-${sickTotal}-${availableCount}-${roofStatus}-${dSig}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `City hospital · ${is247ER ? '24/7 ER Active' : 'Daytime Clinic'} · ${healRate.toFixed(1)} HP/s`;
    elInspTitle.textContent = h.name;

    const bedPct = Math.min(100, Math.round((h.patientsInside / Math.max(1, h.maxBeds)) * 100));
    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Patients in beds</div>
          <div class="stat-v ${h.patientsInside > 0 ? 'warm' : ''}">${h.patientsInside} / ${h.maxBeds}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Total cured</div>
          <div class="stat-v warm">${h.totalCured}</div>
        </div>
      </div>
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Medicine tonics</div>
          <div class="stat-v" style="font-size:15px;">${h.medicineStock} vials</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Village sick</div>
          <div class="stat-v" style="font-size:15px;color:${sickTotal > 0 ? '#ff8b8e' : 'var(--status-warm)'};">${sickTotal} sick</div>
        </div>
      </div>
      <div class="room-progress" style="margin-top:8px;">
        <div class="progress-head">
          <span>Ward occupancy</span>
          <span>${bedPct}%</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${bedPct}%;"></div></div>
      </div>
    `;

    const camBtnsHtml = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-h-zoom">
          <span>Zoom inside ward</span>
          <span>Auto roof</span>
        </button>
        <button class="action-btn secondary" id="insp-h-peek" style="width:auto;">
          <span>${isRoofForced ? 'Show roof' : 'Peek'}</span>
        </button>
      </div>
    `;

    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${hospitalInspectorTab === 'doctors' ? 'active' : ''}" data-htab="doctors">Doctors (${dayDocs.length}D / ${nightDocs.length}N)</button>
        <button class="insp-tab-btn ${hospitalInspectorTab === 'upgrades' ? 'active' : ''}" data-htab="upgrades">Upgrades (T${h.tier})</button>
      </div>
    `;

    let tabBody = '';
    if (hospitalInspectorTab === 'doctors') {
      const assignBar = `
        <div class="worker-assign-bar">
          <div>
            <div class="interior-item-label">Day shift doctors</div>
            <div class="resident-meta">${dayDocs.length} of ${maxDayDocs} slots · OPD, OT, Lab & General Ward</div>
          </div>
          <div class="worker-assign-btns">
            <button class="assign-step-btn" id="btn-unassign-doctor-day" ${dayDocs.length <= 0 ? 'disabled' : ''}>−</button>
            <button class="assign-step-btn add" id="btn-assign-doctor-day" ${dayDocs.length >= maxDayDocs || availableCount <= 0 ? 'disabled' : ''}>+ Day</button>
          </div>
        </div>
        <div class="worker-assign-bar" style="margin-top:6px;">
          <div>
            <div class="interior-item-label">Extra night ER shift (24/7)</div>
            <div class="resident-meta">${nightDocs.length} of ${maxNightDocs} slots · On duty all night, sleep daytime</div>
          </div>
          <div class="worker-assign-btns">
            <button class="assign-step-btn" id="btn-unassign-doctor-night" ${nightDocs.length <= 0 ? 'disabled' : ''}>−</button>
            <button class="assign-step-btn add" id="btn-assign-doctor-night" ${nightDocs.length >= maxNightDocs || availableCount <= 0 ? 'disabled' : ''}>+ Night</button>
          </div>
        </div>
      `;
      const rows = doctors
        .map(
          (w) => `
          <button class="resident-row" data-pick-citizen="${w.id}">
            <div>
              <div class="resident-name">Dr. ${w.name} <span class="rec-badge" style="margin-left:4px;">${w.workShift === 'night' ? 'Night ER 24/7' : 'Day Shift'}</span></div>
              <div class="resident-meta">${w.activity}</div>
            </div>
            <div class="resident-status">
              <div>Fed ${Math.round(w.hunger)}%</div>
              <div>Warmth ${Math.round(w.warmth)}%</div>
            </div>
          </button>
        `
        )
        .join('');
      tabBody = `
        ${assignBar}
        <p class="insp-desc">5 dedicated hospital rooms: Operation Theater (OT), OPD Consultation Room, Doctor's Office & Lab, Front Reception Desk, and General Ward. Assign Day Shift doctors and Extra Night ER Shift doctors for 24/7 care!</p>
        <div class="interior-list">${rows || '<p class="insp-desc">No doctors assigned yet. Click + Day or + Night above to staff the hospital.</p>'}</div>
      `;
    } else {
      const cards = HOSPITAL_UPGRADE_ORDER.map((uKey) => {
        const def = HOSPITAL_UPGRADES[uKey];
        const curLvl = h.upgrades[uKey];
        const curCfg = def.levels[curLvl];
        const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
        const canAfford = sim.canAffordHospitalUpgrade(h, uKey);
        const pips = ([1, 2, 3] as InteriorLevel[])
          .map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`)
          .join('');
        const costText = sim.unlimitedResources
          ? 'Free'
          : nextCfg
          ? `${nextCfg.woodCost}W${nextCfg.coalCost > 0 ? ` · ${nextCfg.coalCost}C` : ''}`
          : '';
        const btnHtml = nextCfg
          ? `<button class="mini-upgrade-btn" data-upgrade-hospital="${uKey}" ${canAfford ? '' : 'disabled'}>Upgrade · ${costText}</button>`
          : `<span class="mini-max-tag">Max Lv.3</span>`;
        return `
          <div class="interior-card">
            <div class="interior-top">
              <div class="interior-name-col">
                <span class="interior-kicker">${def.title}</span>
                <span class="interior-item-label">${curCfg.label}</span>
              </div>
              <div class="lvl-pips">${pips}</div>
            </div>
            <div class="interior-bottom">
              <span class="interior-bonus">${nextCfg ? `Next: ${nextCfg.label}` : 'Max level active'}</span>
              ${btnHtml}
            </div>
          </div>
        `;
      }).join('');
      const allMax = HOSPITAL_UPGRADE_ORDER.every((k) => h.upgrades[k] === 3);
      const bulkHtml = allMax
        ? `<div class="stat-cell" style="text-align:center;color:var(--status-warm);font-size:12px;">All hospital wings at Max Lv.3</div>`
        : `<button class="action-btn" id="btn-upgrade-all-hospital">
             <span>Upgrade all hospital to Lv.${h.tier === 1 ? 2 : 3}</span>
             <span>${sim.unlimitedResources ? 'Free' : `Tier ${h.tier === 1 ? 2 : 3}`}</span>
           </button>`;
      tabBody = `${bulkHtml}<div class="interior-list">${cards}</div>`;
    }

    setInspectorBodyPreservingScroll(`${statsHtml}${camBtnsHtml}${tabsHtml}${tabBody}`);

    elInspBody.querySelectorAll<HTMLButtonElement>('[data-htab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        hospitalInspectorTab = btn.dataset.htab as 'doctors' | 'upgrades';
        renderInspector(true);
      });
    });
    elInspBody.querySelector('#insp-h-zoom')?.addEventListener('click', () => focusBuildingInterior(h));
    elInspBody.querySelector('#insp-h-peek')?.addEventListener('click', () => {
      forceOpenRoofBuildingId = forceOpenRoofBuildingId === h.id ? null : h.id;
      renderInspector(true);
    });
    elInspBody.querySelector('#btn-assign-doctor-day')?.addEventListener('click', () => {
      if (sim.assignDoctorToHospital(h.id, 'day')) renderInspector(true);
    });
    elInspBody.querySelector('#btn-unassign-doctor-day')?.addEventListener('click', () => {
      if (sim.unassignDoctorFromHospital(h.id, 'day')) renderInspector(true);
    });
    elInspBody.querySelector('#btn-assign-doctor-night')?.addEventListener('click', () => {
      if (sim.assignDoctorToHospital(h.id, 'night')) renderInspector(true);
    });
    elInspBody.querySelector('#btn-unassign-doctor-night')?.addEventListener('click', () => {
      if (sim.unassignDoctorFromHospital(h.id, 'night')) renderInspector(true);
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((btn) => {
      btn.addEventListener('click', () => setSelection({ type: 'citizen', id: Number(btn.dataset.pickCitizen) }));
    });
    elInspBody.querySelector('#btn-upgrade-all-hospital')?.addEventListener('click', () => {
      if (sim.upgradeAllHospital(h.id)) {
        syncDormActorsAndEnvironment();
        renderInspector(true);
      }
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-hospital]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uKey = btn.dataset.upgradeHospital as HospitalUpgradeKey;
        if (sim.upgradeHospital(h.id, uKey)) {
          syncDormActorsAndEnvironment();
          renderInspector(true);
        }
      });
    });
    return;
  }

  // 2h. COAL EXTRACTION MINE INSPECTOR
  if (selection.type === 'coalmine') {
    const cmId = selection.id;
    const cm = sim.coalMines.find((e) => e.id === cmId);
    if (!cm) {
      setSelection(null);
      return;
    }
    const actor = coalMineActors.get(cm.id);
    const isRoofForced = forceOpenRoofBuildingId === cm.id;
    const assigned = sim.getCoalMineAssignedWorkers(cm.id);
    const maxW = sim.getCoalMineMaxWorkers(cm);
    const freeCount = sim.citizenRoster.filter((c) => c.role !== 'coal_factory_worker').length;
    const upgSig = COAL_MINE_UPGRADE_ORDER.map((k) => cm.upgrades[k]).join('');
    const key = `cm-${cm.id}-${coalMineInspectorTab}-${upgSig}-${cm.rawCoalStock}-${cm.insideCount}-${assigned.length}-${freeCount}-${actor?.isRoofOpen() ? 1 : 0}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `Coal mine · Tier ${cm.tier} · 4 machines`;
    elInspTitle.textContent = cm.name;
    const hopperPct = Math.min(100, Math.round((cm.rawCoalStock / 50) * 100));
    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell"><div class="stat-k">Raw coal hopper</div><div class="stat-v warm">${cm.rawCoalStock} / ∞</div></div>
        <div class="stat-cell"><div class="stat-k">Total mined</div><div class="stat-v">${cm.totalMined}</div></div>
      </div>
      <div class="room-progress" style="margin-top:8px;">
        <div class="progress-head"><span>Hopper fill</span><span>${hopperPct}%</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${hopperPct}%;"></div></div>
      </div>
      <button class="action-btn" id="btn-burn-raw-coal" style="margin-top:8px;" ${cm.rawCoalStock < 8 ? 'disabled' : ''}>
        <span>Feed raw coal to furnace</span><span>-8 coal → +16 fuel</span>
      </button>
    `;
    const camBtns = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-cm-zoom"><span>Zoom inside mine</span><span>Auto roof</span></button>
        <button class="action-btn secondary" id="insp-cm-peek" style="width:auto;"><span>${isRoofForced ? 'Show roof' : 'Peek'}</span></button>
      </div>
    `;
    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${coalMineInspectorTab === 'workers' ? 'active' : ''}" data-cmtab="workers">Miners (${assigned.length}/${maxW})</button>
        <button class="insp-tab-btn ${coalMineInspectorTab === 'upgrades' ? 'active' : ''}" data-cmtab="upgrades">Upgrades (T${cm.tier})</button>
      </div>
    `;
    let body = '';
    if (coalMineInspectorTab === 'workers') {
      const assignBar = `<div class="worker-assign-bar"><div><div class="interior-item-label">Mine operators</div><div class="resident-meta">${assigned.length} of ${maxW} slots · ${freeCount} free</div></div><div class="worker-assign-btns"><button class="assign-step-btn" id="btn-unassign-cm" ${assigned.length <= 0 ? 'disabled' : ''}>−</button><button class="assign-step-btn add" id="btn-assign-cm" ${assigned.length >= maxW || freeCount <= 0 ? 'disabled' : ''}>+ Assign</button></div></div>`;
      const rows = assigned.map((w) => `<button class="resident-row" data-pick-citizen="${w.id}"><div><div class="resident-name">${w.name}</div><div class="resident-meta">${w.activity}</div></div><div class="resident-status"><div>Fed ${Math.round(w.hunger)}%</div><div>Warmth ${Math.round(w.warmth)}%</div></div></button>`).join('');
      body = `${assignBar}<p class="insp-desc">Miners run the steam auger drill, belt conveyor, jaw crusher, and rail ore cart to supply raw coal to Coal Refineries and the Furnace.</p><div class="interior-list">${rows}</div>`;
    } else {
      const cards = COAL_MINE_UPGRADE_ORDER.map((uKey) => {
        const def = COAL_MINE_UPGRADES[uKey];
        const curLvl = cm.upgrades[uKey];
        const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
        const canAff = sim.canAffordCoalMineUpgrade(cm, uKey);
        const pips = ([1, 2, 3] as InteriorLevel[]).map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`).join('');
        return `<div class="interior-card"><div class="interior-top"><div class="interior-name-col"><span class="interior-kicker">${def.title}</span><span class="interior-item-label">${def.levels[curLvl].label}</span></div><div class="lvl-pips">${pips}</div></div><div class="interior-bottom"><span class="interior-bonus">${nextCfg ? `Next: ${nextCfg.label}` : 'Max level'}</span>${nextCfg ? `<button class="mini-upgrade-btn" data-upgrade-cm="${uKey}" ${canAff ? '' : 'disabled'}>Upgrade · ${sim.unlimitedResources ? 'Free' : `${nextCfg.woodCost}W`}</button>` : '<span class="mini-max-tag">Max Lv.3</span>'}</div></div>`;
      }).join('');
      const allMax = COAL_MINE_UPGRADE_ORDER.every((k) => cm.upgrades[k] === 3);
      body = `${allMax ? '' : `<button class="action-btn" id="btn-upgrade-all-cm"><span>Upgrade all mine</span><span>${sim.unlimitedResources ? 'Free' : `T${cm.tier + 1}`}</span></button>`}<div class="interior-list">${cards}</div>`;
    }
    setInspectorBodyPreservingScroll(`${statsHtml}${camBtns}${tabsHtml}${body}`);
    elInspBody.querySelector('#btn-burn-raw-coal')?.addEventListener('click', () => {
      if (sim.burnRawCoalInFurnace(cm.id) > 0) {
        spawnWorldPopup(new THREE.Vector3(0, 4.4, 0), '+16 fuel', 'coal');
        renderInspector(true);
      }
    });
    elInspBody.querySelector('#insp-cm-zoom')?.addEventListener('click', () => focusBuildingInterior(cm));
    elInspBody.querySelector('#insp-cm-peek')?.addEventListener('click', () => { forceOpenRoofBuildingId = forceOpenRoofBuildingId === cm.id ? null : cm.id; renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-cmtab]').forEach((b) => b.addEventListener('click', () => { coalMineInspectorTab = b.dataset.cmtab as 'workers' | 'upgrades'; renderInspector(true); }));
    elInspBody.querySelector('#btn-assign-cm')?.addEventListener('click', () => { if (sim.assignCoalMineWorker(cm.id)) renderInspector(true); });
    elInspBody.querySelector('#btn-unassign-cm')?.addEventListener('click', () => { if (sim.unassignCoalMineWorker(cm.id)) renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((b) => b.addEventListener('click', () => setSelection({ type: 'citizen', id: Number(b.dataset.pickCitizen) })));
    elInspBody.querySelector('#btn-upgrade-all-cm')?.addEventListener('click', () => { if (sim.upgradeAllCoalMine(cm.id)) { syncDormActorsAndEnvironment(); renderInspector(true); } });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-cm]').forEach((b) => b.addEventListener('click', () => { if (sim.upgradeCoalMine(cm.id, b.dataset.upgradeCm as CoalMineUpgradeKey)) { syncDormActorsAndEnvironment(); renderInspector(true); } }));
    return;
  }

  // 2i. COAL REFINERY / BRIQUETTE WORKS INSPECTOR
  if (selection.type === 'refinery') {
    const crId = selection.id;
    const cr = sim.coalRefineries.find((e) => e.id === crId);
    if (!cr) {
      setSelection(null);
      return;
    }
    const actor = coalRefineryActors.get(cr.id);
    const isRoofForced = forceOpenRoofBuildingId === cr.id;
    const assigned = sim.getCoalRefineryAssignedWorkers(cr.id);
    const maxW = sim.getCoalRefineryMaxWorkers(cr);
    const freeCount = sim.citizenRoster.filter((c) => c.role !== 'coal_refiner').length;
    const upgSig = COAL_REFINERY_UPGRADE_ORDER.map((k) => cr.upgrades[k]).join('');
    const key = `cr-${cr.id}-${refineryInspectorTab}-${upgSig}-${cr.rawCoalInput}-${cr.refinedCoalStock}-${cr.insideCount}-${assigned.length}-${freeCount}-${actor?.isRoofOpen() ? 1 : 0}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `Coal refinery · Tier ${cr.tier} · 4 machines`;
    elInspTitle.textContent = cr.name;
    const rawPct = Math.min(100, Math.round((cr.rawCoalInput / 24) * 100));
    const refPct = Math.min(100, Math.round((cr.refinedCoalStock / 40) * 100));
    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell"><div class="stat-k">Refined briquettes</div><div class="stat-v warm">${cr.refinedCoalStock}</div></div>
        <div class="stat-cell"><div class="stat-k">Raw coal input</div><div class="stat-v">${cr.rawCoalInput}</div></div>
      </div>
      <div class="room-progress" style="margin-top:8px;">
        <div class="progress-head"><span>Raw coal intake</span><span>${cr.rawCoalInput}</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${rawPct}%;"></div></div>
      </div>
      <div class="room-progress" style="margin-top:6px;">
        <div class="progress-head"><span>Briquette output rack</span><span>${cr.refinedCoalStock}</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${refPct}%;"></div></div>
      </div>
      <button class="action-btn" id="btn-burn-refined-coal" style="margin-top:8px;" ${cr.refinedCoalStock < 6 ? 'disabled' : ''}>
        <span>Burn briquettes in furnace</span><span>-6 → +${36 + cr.upgrades.kiln * 10} fuel</span>
      </button>
    `;
    const camBtns = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-cr-zoom"><span>Zoom inside refinery</span><span>Auto roof</span></button>
        <button class="action-btn secondary" id="insp-cr-peek" style="width:auto;"><span>${isRoofForced ? 'Show roof' : 'Peek'}</span></button>
      </div>
    `;
    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${refineryInspectorTab === 'workers' ? 'active' : ''}" data-crtab="workers">Refiners (${assigned.length}/${maxW})</button>
        <button class="insp-tab-btn ${refineryInspectorTab === 'upgrades' ? 'active' : ''}" data-crtab="upgrades">Upgrades (T${cr.tier})</button>
      </div>
    `;
    let body = '';
    if (refineryInspectorTab === 'workers') {
      const assignBar = `<div class="worker-assign-bar"><div><div class="interior-item-label">Refinery engineers</div><div class="resident-meta">${assigned.length} of ${maxW} slots · ${freeCount} free</div></div><div class="worker-assign-btns"><button class="assign-step-btn" id="btn-unassign-cr" ${assigned.length <= 0 ? 'disabled' : ''}>−</button><button class="assign-step-btn add" id="btn-assign-cr" ${assigned.length >= maxW || freeCount <= 0 ? 'disabled' : ''}>+ Assign</button></div></div>`;
      const rows = assigned.map((w) => `<button class="resident-row" data-pick-citizen="${w.id}"><div><div class="resident-name">${w.name}</div><div class="resident-meta">${w.activity}</div></div><div class="resident-status"><div>Fed ${Math.round(w.hunger)}%</div><div>Warmth ${Math.round(w.warmth)}%</div></div></button>`).join('');
      body = `${assignBar}<p class="insp-desc">Refiners pull raw coal from Coal Mines, run the rotary coking kiln, briquette molding press, and steam scrubber to produce high-grade furnace briquettes.</p><div class="interior-list">${rows}</div>`;
    } else {
      const cards = COAL_REFINERY_UPGRADE_ORDER.map((uKey) => {
        const def = COAL_REFINERY_UPGRADES[uKey];
        const curLvl = cr.upgrades[uKey];
        const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
        const canAff = sim.canAffordCoalRefineryUpgrade(cr, uKey);
        const pips = ([1, 2, 3] as InteriorLevel[]).map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`).join('');
        return `<div class="interior-card"><div class="interior-top"><div class="interior-name-col"><span class="interior-kicker">${def.title}</span><span class="interior-item-label">${def.levels[curLvl].label}</span></div><div class="lvl-pips">${pips}</div></div><div class="interior-bottom"><span class="interior-bonus">${nextCfg ? `Next: ${nextCfg.label}` : 'Max level'}</span>${nextCfg ? `<button class="mini-upgrade-btn" data-upgrade-cr="${uKey}" ${canAff ? '' : 'disabled'}>Upgrade · ${sim.unlimitedResources ? 'Free' : `${nextCfg.woodCost}W`}</button>` : '<span class="mini-max-tag">Max Lv.3</span>'}</div></div>`;
      }).join('');
      const allMax = COAL_REFINERY_UPGRADE_ORDER.every((k) => cr.upgrades[k] === 3);
      body = `${allMax ? '' : `<button class="action-btn" id="btn-upgrade-all-cr"><span>Upgrade all refinery</span><span>${sim.unlimitedResources ? 'Free' : `T${cr.tier + 1}`}</span></button>`}<div class="interior-list">${cards}</div>`;
    }
    setInspectorBodyPreservingScroll(`${statsHtml}${camBtns}${tabsHtml}${body}`);
    elInspBody.querySelector('#btn-burn-refined-coal')?.addEventListener('click', () => {
      const fuel = sim.burnRefinedCoalInFurnace(cr.id);
      if (fuel > 0) {
        spawnWorldPopup(new THREE.Vector3(0, 4.4, 0), `+${fuel} fuel`, 'coal');
        renderInspector(true);
      }
    });
    elInspBody.querySelector('#insp-cr-zoom')?.addEventListener('click', () => focusBuildingInterior(cr));
    elInspBody.querySelector('#insp-cr-peek')?.addEventListener('click', () => { forceOpenRoofBuildingId = forceOpenRoofBuildingId === cr.id ? null : cr.id; renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-crtab]').forEach((b) => b.addEventListener('click', () => { refineryInspectorTab = b.dataset.crtab as 'workers' | 'upgrades'; renderInspector(true); }));
    elInspBody.querySelector('#btn-assign-cr')?.addEventListener('click', () => { if (sim.assignCoalRefiner(cr.id)) renderInspector(true); });
    elInspBody.querySelector('#btn-unassign-cr')?.addEventListener('click', () => { if (sim.unassignCoalRefiner(cr.id)) renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((b) => b.addEventListener('click', () => setSelection({ type: 'citizen', id: Number(b.dataset.pickCitizen) })));
    elInspBody.querySelector('#btn-upgrade-all-cr')?.addEventListener('click', () => { if (sim.upgradeAllCoalRefinery(cr.id)) { syncDormActorsAndEnvironment(); renderInspector(true); } });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-cr]').forEach((b) => b.addEventListener('click', () => { if (sim.upgradeCoalRefinery(cr.id, b.dataset.upgradeCr as CoalRefineryUpgradeKey)) { syncDormActorsAndEnvironment(); renderInspector(true); } }));
    return;
  }

  // 2j. ARMY CAMP / SECURITY GARRISON INSPECTOR
  if (selection.type === 'army') {
    const acId = selection.id;
    const ac = sim.armyCamps.find((e) => e.id === acId);
    if (!ac) { setSelection(null); return; }
    const actor = armyCampActors.get(ac.id);
    const isRoofForced = forceOpenRoofBuildingId === ac.id;
    const guards = sim.getArmyCampAssignedGuards(ac.id);
    const maxG = sim.getArmyCampMaxGuards(ac);
    const sec = sim.getArmyCampSecurity(ac);
    const duties = sim.getArmyCampSoldiersByDuty(ac.id);
    const freeCount = sim.citizenRoster.filter((c) => c.role !== 'soldier').length;
    const upgSig = ARMY_CAMP_UPGRADE_ORDER.map((k) => ac.upgrades[k]).join('');
    const dutySig = guards.map((g) => `${g.id}:${g.armyDuty ?? 'garrison'}`).join(',');
    const key = `ac-${ac.id}-${armyInspectorTab}-${upgSig}-${dutySig}-${sec}-${ac.drillsCompleted}-${ac.guardsInside}-${ac.guardsOutside}-${ac.patrolsActive}-${guards.length}-${freeCount}-${actor?.isRoofOpen() ? 1 : 0}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `Police station · Tier ${ac.tier} · City security`;
    elInspTitle.textContent = ac.name;
    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell"><div class="stat-k">Security rating</div><div class="stat-v warm">${sec}%</div></div>
        <div class="stat-cell"><div class="stat-k">Mounted patrols</div><div class="stat-v">${duties.patrol} riding</div></div>
        <div class="stat-cell"><div class="stat-k">Gate guards</div><div class="stat-v">${duties.guard} watch</div></div>
        <div class="stat-cell"><div class="stat-k">Drills done</div><div class="stat-v">${ac.drillsCompleted}</div></div>
      </div>
      <div class="room-progress" style="margin-top:8px;">
        <div class="progress-head"><span>Outpost security</span><span>${sec}%</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${sec}%;"></div></div>
      </div>
    `;
    const camBtns = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-ac-zoom"><span>Zoom inside camp</span><span>Auto roof</span></button>
        <button class="action-btn secondary" id="insp-ac-peek" style="width:auto;"><span>${isRoofForced ? 'Show roof' : 'Peek'}</span></button>
      </div>
    `;
    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${armyInspectorTab === 'guards' ? 'active' : ''}" data-actab="guards">Soldiers (${guards.length}/${maxG})</button>
        <button class="insp-tab-btn ${armyInspectorTab === 'upgrades' ? 'active' : ''}" data-actab="upgrades">Upgrades (T${ac.tier})</button>
      </div>
    `;
    let body = '';
    if (armyInspectorTab === 'guards') {
      const assignBar = `<div class="worker-assign-bar"><div><div class="interior-item-label">Garrison soldiers</div><div class="resident-meta">${guards.length} of ${maxG} slots · ${freeCount} free</div></div><div class="worker-assign-btns"><button class="assign-step-btn" id="btn-unassign-ac" ${guards.length <= 0 ? 'disabled' : ''}>−</button><button class="assign-step-btn add" id="btn-assign-ac" ${guards.length >= maxG || freeCount <= 0 ? 'disabled' : ''}>+ Assign</button></div></div>`;
      const balanceBar = guards.length > 0
        ? `<div class="duty-summary-bar"><span class="duty-summary-txt">Patrol <strong>${duties.patrol}</strong> · Guard <strong>${duties.guard}</strong> · Drill <strong>${duties.garrison}</strong></span><button class="mini-upgrade-btn" id="btn-balance-ac">Auto-balance</button></div>`
        : '';
      const rows = guards.map((w) => {
        const curDuty: ArmyDuty = w.armyDuty ?? 'garrison';
        return `<div class="soldier-duty-card"><button class="soldier-head-btn" data-pick-citizen="${w.id}"><div><div class="resident-name">${w.name}</div><div class="resident-meta">${w.activity}</div></div><div class="resident-status"><div>Fed ${Math.round(w.hunger)}%</div><div>Warm ${Math.round(w.warmth)}%</div></div></button><div class="duty-pills"><button class="duty-pill ${curDuty === 'patrol' ? 'active' : ''}" data-duty-cid="${w.id}" data-duty-val="patrol">Patrol</button><button class="duty-pill ${curDuty === 'guard' ? 'active' : ''}" data-duty-cid="${w.id}" data-duty-val="guard">Guard</button><button class="duty-pill ${curDuty === 'garrison' ? 'active' : ''}" data-duty-cid="${w.id}" data-duty-val="garrison">Drill</button></div></div>`;
      }).join('');
      body = `${assignBar}${balanceBar}<p class="insp-desc">Assign each soldier to <strong>Patrol</strong> on horseback along the stone rings, <strong>Guard</strong> outside the camp gate, or <strong>Drill</strong> inside at the sparring ring, armory & tactical map.</p><div class="interior-list">${rows}</div>`;
    } else {
      const cards = ARMY_CAMP_UPGRADE_ORDER.map((uKey) => {
        const def = ARMY_CAMP_UPGRADES[uKey];
        const curLvl = ac.upgrades[uKey];
        const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
        const canAff = sim.canAffordArmyCampUpgrade(ac, uKey);
        const pips = ([1, 2, 3] as InteriorLevel[]).map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`).join('');
        return `<div class="interior-card"><div class="interior-top"><div class="interior-name-col"><span class="interior-kicker">${def.title}</span><span class="interior-item-label">${def.levels[curLvl].label}</span></div><div class="lvl-pips">${pips}</div></div><div class="interior-bottom"><span class="interior-bonus">${nextCfg ? `Next: ${nextCfg.label}` : 'Max level'}</span>${nextCfg ? `<button class="mini-upgrade-btn" data-upgrade-ac="${uKey}" ${canAff ? '' : 'disabled'}>Upgrade · ${sim.unlimitedResources ? 'Free' : `${nextCfg.woodCost}W`}</button>` : '<span class="mini-max-tag">Max Lv.3</span>'}</div></div>`;
      }).join('');
      const allMax = ARMY_CAMP_UPGRADE_ORDER.every((k) => ac.upgrades[k] === 3);
      body = `${allMax ? '' : `<button class="action-btn" id="btn-upgrade-all-ac"><span>Upgrade all camp</span><span>${sim.unlimitedResources ? 'Free' : `T${ac.tier + 1}`}</span></button>`}<div class="interior-list">${cards}</div>`;
    }
    setInspectorBodyPreservingScroll(`${statsHtml}${camBtns}${tabsHtml}${body}`);
    elInspBody.querySelector('#insp-ac-zoom')?.addEventListener('click', () => focusBuildingInterior(ac));
    elInspBody.querySelector('#insp-ac-peek')?.addEventListener('click', () => { forceOpenRoofBuildingId = forceOpenRoofBuildingId === ac.id ? null : ac.id; renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-actab]').forEach((b) => b.addEventListener('click', () => { armyInspectorTab = b.dataset.actab as 'guards' | 'upgrades'; renderInspector(true); }));
    elInspBody.querySelector('#btn-assign-ac')?.addEventListener('click', () => { if (sim.assignSoldierToCamp(ac.id)) { syncPatrolRiders(); renderInspector(true); } });
    elInspBody.querySelector('#btn-unassign-ac')?.addEventListener('click', () => { if (sim.unassignSoldierFromCamp(ac.id)) { syncPatrolRiders(); renderInspector(true); } });
    elInspBody.querySelector('#btn-balance-ac')?.addEventListener('click', () => { sim.autoBalanceArmyDuties(ac.id); syncPatrolRiders(); renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-duty-cid]').forEach((b) => {
      b.addEventListener('click', () => {
        const cid = Number(b.dataset.dutyCid);
        const duty = b.dataset.dutyVal as ArmyDuty;
        if (sim.setSoldierDuty(cid, duty)) {
          syncPatrolRiders();
          renderInspector(true);
        }
      });
    });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((b) => b.addEventListener('click', () => setSelection({ type: 'citizen', id: Number(b.dataset.pickCitizen) })));
    elInspBody.querySelector('#btn-upgrade-all-ac')?.addEventListener('click', () => { if (sim.upgradeAllArmyCamp(ac.id)) { syncDormActorsAndEnvironment(); renderInspector(true); } });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-ac]').forEach((b) => b.addEventListener('click', () => { if (sim.upgradeArmyCamp(ac.id, b.dataset.upgradeAc as ArmyCampUpgradeKey)) { syncDormActorsAndEnvironment(); renderInspector(true); } }));
    return;
  }

  // 2k. PRISON / DETENTION CELLBLOCK INSPECTOR
  if (selection.type === 'prison') {
    const prId = selection.id;
    const pr = sim.prisons.find((e) => e.id === prId);
    if (!pr) { setSelection(null); return; }
    const actor = prisonActors.get(pr.id);
    const isRoofForced = forceOpenRoofBuildingId === pr.id;
    const jailers = sim.getPrisonAssignedGuards(pr.id);
    const maxG = sim.getPrisonMaxGuards(pr);
    const freeCount = sim.citizenRoster.filter((c) => c.role !== 'jailer').length;
    const upgSig = PRISON_UPGRADE_ORDER.map((k) => pr.upgrades[k]).join('');
    const key = `pr-${pr.id}-${prisonInspectorTab}-${upgSig}-${pr.prisonersCount}-${pr.maxPrisoners}-${pr.reformedCount}-${pr.guardsInside}-${jailers.length}-${freeCount}-${actor?.isRoofOpen() ? 1 : 0}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `City prison · Tier ${pr.tier} · Detention block`;
    elInspTitle.textContent = pr.name;
    const cellPct = Math.min(100, Math.round((pr.prisonersCount / Math.max(1, pr.maxPrisoners)) * 100));
    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell"><div class="stat-k">Prisoners</div><div class="stat-v warm">${pr.prisonersCount} / ${pr.maxPrisoners}</div></div>
        <div class="stat-cell"><div class="stat-k">Wardens inside</div><div class="stat-v">${pr.guardsInside} / ${jailers.length}</div></div>
        <div class="stat-cell"><div class="stat-k">Reformed</div><div class="stat-v">${pr.reformedCount}</div></div>
        <div class="stat-cell"><div class="stat-k">Block temp</div><div class="stat-v">${Math.round(pr.interiorTemp)}°C</div></div>
      </div>
      <div class="room-progress" style="margin-top:8px;">
        <div class="progress-head"><span>Cell occupancy</span><span>${cellPct}%</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${cellPct}%;"></div></div>
      </div>
      <div class="insp-btn-row" style="margin-top:8px;">
        <button class="action-btn" id="btn-detain-prisoner" ${pr.prisonersCount >= pr.maxPrisoners ? 'disabled' : ''}><span>Detain offender</span><span>+1 cell</span></button>
        <button class="action-btn secondary" id="btn-reform-prisoner" ${pr.prisonersCount <= 0 ? 'disabled' : ''}><span>Release</span></button>
      </div>
    `;
    const camBtns = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-pr-zoom"><span>Zoom inside cells</span><span>Auto roof</span></button>
        <button class="action-btn secondary" id="insp-pr-peek" style="width:auto;"><span>${isRoofForced ? 'Show roof' : 'Peek'}</span></button>
      </div>
    `;
    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${prisonInspectorTab === 'jailers' ? 'active' : ''}" data-prtab="jailers">Wardens (${jailers.length}/${maxG})</button>
        <button class="insp-tab-btn ${prisonInspectorTab === 'upgrades' ? 'active' : ''}" data-prtab="upgrades">Upgrades (T${pr.tier})</button>
      </div>
    `;
    let body = '';
    if (prisonInspectorTab === 'jailers') {
      const assignBar = `<div class="worker-assign-bar"><div><div class="interior-item-label">Prison wardens</div><div class="resident-meta">${jailers.length} of ${maxG} slots · ${freeCount} free</div></div><div class="worker-assign-btns"><button class="assign-step-btn" id="btn-unassign-pr" ${jailers.length <= 0 ? 'disabled' : ''}>−</button><button class="assign-step-btn add" id="btn-assign-pr" ${jailers.length >= maxG || freeCount <= 0 ? 'disabled' : ''}>+ Assign</button></div></div>`;
      const rows = jailers.map((w) => `<button class="resident-row" data-pick-citizen="${w.id}"><div><div class="resident-name">${w.name}</div><div class="resident-meta">${w.activity}</div></div><div class="resident-status"><div>Fed ${Math.round(w.hunger)}%</div><div>Warmth ${Math.round(w.warmth)}%</div></div></button>`).join('');
      body = `${assignBar}<p class="insp-desc">Expanded granite citadel with two facing cell rows (2 → 4 → 6 barred cells), wide central inspection aisle, pacing inmates, warden booking & key suite, heated boiler stove with radiator pipes, and uniformed wardens patrolling inside.</p><div class="interior-list">${rows}</div>`;
    } else {
      const cards = PRISON_UPGRADE_ORDER.map((uKey) => {
        const def = PRISON_UPGRADES[uKey];
        const curLvl = pr.upgrades[uKey];
        const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
        const canAff = sim.canAffordPrisonUpgrade(pr, uKey);
        const pips = ([1, 2, 3] as InteriorLevel[]).map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`).join('');
        return `<div class="interior-card"><div class="interior-top"><div class="interior-name-col"><span class="interior-kicker">${def.title}</span><span class="interior-item-label">${def.levels[curLvl].label}</span></div><div class="lvl-pips">${pips}</div></div><div class="interior-bottom"><span class="interior-bonus">${nextCfg ? `Next: ${nextCfg.label}` : 'Max level'}</span>${nextCfg ? `<button class="mini-upgrade-btn" data-upgrade-pr="${uKey}" ${canAff ? '' : 'disabled'}>Upgrade · ${sim.unlimitedResources ? 'Free' : `${nextCfg.woodCost}W`}</button>` : '<span class="mini-max-tag">Max Lv.3</span>'}</div></div>`;
      }).join('');
      const allMax = PRISON_UPGRADE_ORDER.every((k) => pr.upgrades[k] === 3);
      body = `${allMax ? '' : `<button class="action-btn" id="btn-upgrade-all-pr"><span>Upgrade all prison</span><span>${sim.unlimitedResources ? 'Free' : `T${pr.tier + 1}`}</span></button>`}<div class="interior-list">${cards}</div>`;
    }
    setInspectorBodyPreservingScroll(`${statsHtml}${camBtns}${tabsHtml}${body}`);
    elInspBody.querySelector('#btn-detain-prisoner')?.addEventListener('click', () => {
      if (sim.detainPrisoner(pr.id)) { prisonActors.get(pr.id)?.triggerCompletionPulse(); renderInspector(true); }
    });
    elInspBody.querySelector('#btn-reform-prisoner')?.addEventListener('click', () => {
      if (sim.reformPrisoner(pr.id)) { prisonActors.get(pr.id)?.triggerCompletionPulse(); renderInspector(true); }
    });
    elInspBody.querySelector('#insp-pr-zoom')?.addEventListener('click', () => focusBuildingInterior(pr));
    elInspBody.querySelector('#insp-pr-peek')?.addEventListener('click', () => { forceOpenRoofBuildingId = forceOpenRoofBuildingId === pr.id ? null : pr.id; renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-prtab]').forEach((b) => b.addEventListener('click', () => { prisonInspectorTab = b.dataset.prtab as 'jailers' | 'upgrades'; renderInspector(true); }));
    elInspBody.querySelector('#btn-assign-pr')?.addEventListener('click', () => { if (sim.assignJailerToPrison(pr.id)) renderInspector(true); });
    elInspBody.querySelector('#btn-unassign-pr')?.addEventListener('click', () => { if (sim.unassignJailerFromPrison(pr.id)) renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((b) => b.addEventListener('click', () => setSelection({ type: 'citizen', id: Number(b.dataset.pickCitizen) })));
    elInspBody.querySelector('#btn-upgrade-all-pr')?.addEventListener('click', () => { if (sim.upgradeAllPrison(pr.id)) { syncDormActorsAndEnvironment(); renderInspector(true); } });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-pr]').forEach((b) => b.addEventListener('click', () => { if (sim.upgradePrison(pr.id, b.dataset.upgradePr as PrisonUpgradeKey)) { syncDormActorsAndEnvironment(); renderInspector(true); } }));
    return;
  }

  // 2l. GRAND GLASS GREENHOUSE / BOTANICAL CONSERVATORY INSPECTOR
  if (selection.type === 'greenhouse') {
    const ghId = selection.id;
    const gh = sim.greenhouses.find((e) => e.id === ghId);
    if (!gh) { setSelection(null); return; }
    const actor = greenhouseActors.get(gh.id);
    const isRoofForced = forceOpenRoofBuildingId === gh.id;
    const farmers = sim.getGreenhouseAssignedFarmers(gh.id);
    const maxF = sim.getGreenhouseMaxFarmers(gh);
    const freeCount = sim.citizenRoster.filter((c) => c.role !== 'farmer').length;
    const upgSig = GREENHOUSE_UPGRADE_ORDER.map((k) => gh.upgrades[k]).join('');
    const growPct = Math.min(100, Math.round(gh.growthProgress * 100));
    const key = `gh-${gh.id}-${greenhouseInspectorTab}-${upgSig}-${gh.storedCrops}-${gh.totalHarvested}-${gh.totalUsedByCook}-${gh.totalExported}-${growPct}-${farmers.length}-${freeCount}-${actor?.isRoofOpen() ? 1 : 0}`;
    if (!force && key === lastInspectorKey) return;
    lastInspectorKey = key;

    elInspector.classList.remove('hidden');
    elInspKicker.textContent = `Greenhouse · Tier ${gh.tier} · Crop conservatory`;
    elInspTitle.textContent = gh.name;
    const statsHtml = `
      <div class="stat-grid">
        <div class="stat-cell"><div class="stat-k">Stored crops</div><div class="stat-v warm">${gh.storedCrops}</div></div>
        <div class="stat-cell"><div class="stat-k">Growth temp</div><div class="stat-v">${Math.round(gh.interiorTemp)}°C</div></div>
        <div class="stat-cell"><div class="stat-k">Used by cook</div><div class="stat-v">${gh.totalUsedByCook}</div></div>
        <div class="stat-cell"><div class="stat-k">Exported</div><div class="stat-v">${gh.totalExported}</div></div>
      </div>
      <div class="room-progress" style="margin-top:8px;">
        <div class="progress-head"><span>Harvest growth</span><span>${growPct}%</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${growPct}%;"></div></div>
      </div>
    `;
    const camBtns = `
      <div class="insp-btn-row">
        <button class="action-btn secondary" id="insp-gh-zoom"><span>Zoom inside glasshouse</span><span>Auto roof</span></button>
        <button class="action-btn secondary" id="insp-gh-peek" style="width:auto;"><span>${isRoofForced ? 'Show glass' : 'Peek'}</span></button>
      </div>
    `;
    const tabsHtml = `
      <div class="insp-tabs" style="grid-template-columns:1fr 1fr;">
        <button class="insp-tab-btn ${greenhouseInspectorTab === 'farmers' ? 'active' : ''}" data-ghtab="farmers">Farmers (${farmers.length}/${maxF})</button>
        <button class="insp-tab-btn ${greenhouseInspectorTab === 'upgrades' ? 'active' : ''}" data-ghtab="upgrades">Upgrades (T${gh.tier})</button>
      </div>
    `;
    let body = '';
    if (greenhouseInspectorTab === 'farmers') {
      const assignBar = `<div class="worker-assign-bar"><div><div class="interior-item-label">Greenhouse farmers</div><div class="resident-meta">${farmers.length} of ${maxF} slots · ${freeCount} free</div></div><div class="worker-assign-btns"><button class="assign-step-btn" id="btn-unassign-gh" ${farmers.length <= 0 ? 'disabled' : ''}>−</button><button class="assign-step-btn add" id="btn-assign-gh" ${farmers.length >= maxF || freeCount <= 0 ? 'disabled' : ''}>+ Assign</button></div></div>`;
      const rows = farmers.map((w) => `<button class="resident-row" data-pick-citizen="${w.id}"><div><div class="resident-name">${w.name}</div><div class="resident-meta">${w.activity}</div></div><div class="resident-status"><div>Fed ${Math.round(w.hunger)}%</div><div>Warm ${Math.round(w.warmth)}%</div></div></button>`).join('');
      body = `${assignBar}<p class="insp-desc">Farmers cultivate tomatoes, wheat & cabbages under heated glass. Harvested crops automatically boost Cookhouse stew (+40% meals) and get packed into green crates at the Export Depot for gold.</p><div class="interior-list">${rows}</div>`;
    } else {
      const cards = GREENHOUSE_UPGRADE_ORDER.map((uKey) => {
        const def = GREENHOUSE_UPGRADES[uKey];
        const curLvl = gh.upgrades[uKey];
        const nextCfg = curLvl < 3 ? def.levels[(curLvl + 1) as InteriorLevel] : null;
        const canAff = sim.canAffordGreenhouseUpgrade(gh, uKey);
        const pips = ([1, 2, 3] as InteriorLevel[]).map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`).join('');
        return `<div class="interior-card"><div class="interior-top"><div class="interior-name-col"><span class="interior-kicker">${def.title}</span><span class="interior-item-label">${def.levels[curLvl].label}</span></div><div class="lvl-pips">${pips}</div></div><div class="interior-bottom"><span class="interior-bonus">${nextCfg ? `Next: ${nextCfg.label}` : 'Max level'}</span>${nextCfg ? `<button class="mini-upgrade-btn" data-upgrade-gh="${uKey}" ${canAff ? '' : 'disabled'}>Upgrade · ${sim.unlimitedResources ? 'Free' : `${nextCfg.woodCost}W`}</button>` : '<span class="mini-max-tag">Max Lv.3</span>'}</div></div>`;
      }).join('');
      const allMax = GREENHOUSE_UPGRADE_ORDER.every((k) => gh.upgrades[k] === 3);
      body = `${allMax ? '' : `<button class="action-btn" id="btn-upgrade-all-gh"><span>Upgrade all greenhouse</span><span>${sim.unlimitedResources ? 'Free' : `T${gh.tier + 1}`}</span></button>`}<div class="interior-list">${cards}</div>`;
    }
    setInspectorBodyPreservingScroll(`${statsHtml}${camBtns}${tabsHtml}${body}`);
    elInspBody.querySelector('#insp-gh-zoom')?.addEventListener('click', () => focusBuildingInterior(gh));
    elInspBody.querySelector('#insp-gh-peek')?.addEventListener('click', () => { forceOpenRoofBuildingId = forceOpenRoofBuildingId === gh.id ? null : gh.id; renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-ghtab]').forEach((b) => b.addEventListener('click', () => { greenhouseInspectorTab = b.dataset.ghtab as 'farmers' | 'upgrades'; renderInspector(true); }));
    elInspBody.querySelector('#btn-assign-gh')?.addEventListener('click', () => { if (sim.assignFarmerToGreenhouse(gh.id)) renderInspector(true); });
    elInspBody.querySelector('#btn-unassign-gh')?.addEventListener('click', () => { if (sim.unassignFarmerFromGreenhouse(gh.id)) renderInspector(true); });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((b) => b.addEventListener('click', () => setSelection({ type: 'citizen', id: Number(b.dataset.pickCitizen) })));
    elInspBody.querySelector('#btn-upgrade-all-gh')?.addEventListener('click', () => { if (sim.upgradeAllGreenhouse(gh.id)) { syncDormActorsAndEnvironment(); renderInspector(true); } });
    elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-gh]').forEach((b) => b.addEventListener('click', () => { if (sim.upgradeGreenhouse(gh.id, b.dataset.upgradeGh as GreenhouseUpgradeKey)) { syncDormActorsAndEnvironment(); renderInspector(true); } }));
    return;
  }

  // 3. DORM INSPECTOR
  const selectedDormId = selection.id;
  const dorm = sim.dorms.find((d) => d.id === selectedDormId);
  if (!dorm) {
    setSelection(null);
    return;
  }

  const dormActor = dormActors.get(dorm.id);
  const isRoofForced = forceOpenRoofBuildingId === dorm.id;
  const roofStatus = dormActor?.isRoofOpen() ? 'open' : 'auto';

  const totalCap = sim.getDormCapacity(dorm);
  const extWarmth = sim.getDormExteriorWarmthBonus(dorm);
  const meltRadius = sim.getDormSnowMeltRadius(dorm);

  const dormResidents = sim.citizenRoster.filter((c) => c.dormId === dorm.id);
  const residentSig = dormResidents.map((r) => `${r.id}:${r.activity}:${Math.round(r.warmth)}`).join('|');
  const interiorSig = INTERIOR_ITEM_ORDER.map((k) => dorm.interior[k]).join('');
  const exteriorSig = EXTERIOR_ITEM_ORDER.map((k) => dorm.exterior[k]).join('');
  const key = `dorm-${dorm.id}-${dormInspectorTab}-${dorm.tier}-${exteriorSig}-${interiorSig}-${dorm.interiorTemp}-${dorm.insideCount}-${dorm.sleepingCount}-${Math.floor(sim.wood)}-${Math.floor(sim.coal)}-${sim.unlimitedResources}-${roofStatus}-${highlightedInteriorItem ?? ''}-${residentSig}`;
  if (!force && key === lastInspectorKey) return;
  lastInspectorKey = key;

  elInspector.classList.remove('hidden');
  elInspKicker.textContent = `${DORM_TIERS[dorm.tier].name} · ${titleCase(dorm.ring)} ring · ${dorm.occupants}/${totalCap} beds`;
  elInspTitle.textContent = dorm.name;

  const tabsHtml = `
    <div class="insp-tabs">
      <button class="insp-tab-btn ${dormInspectorTab === 'interior' ? 'active' : ''}" data-tab="interior">Interior ${dorm.comfortScore}%</button>
      <button class="insp-tab-btn ${dormInspectorTab === 'shell' ? 'active' : ''}" data-tab="shell">Exterior T${dorm.tier}</button>
      <button class="insp-tab-btn ${dormInspectorTab === 'residents' ? 'active' : ''}" data-tab="residents">Residents (${dorm.occupants})</button>
    </div>
  `;

  const insideLabel =
    dorm.sleepingCount > 0
      ? `${dorm.insideCount}/${dorm.occupants} sleeping`
      : dorm.insideCount > 0
      ? `${dorm.insideCount}/${dorm.occupants} indoors`
      : `0/${dorm.occupants} at work`;

  const topStatsHtml = `
    <div class="stat-grid">
      <div class="stat-cell">
        <div class="stat-k">Interior temp</div>
        <div class="stat-v ${dorm.warmthBand}">${dorm.interiorTemp}°C · ${titleCase(dorm.warmthBand)}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-k">Inside home</div>
        <div class="stat-v" style="font-size:17px;">${insideLabel}</div>
      </div>
    </div>
  `;

  const cameraActionsHtml = `
    <div class="insp-btn-row">
      <button class="action-btn secondary" id="insp-zoom-interior">
        <span>Zoom inside home</span>
        <span>Auto roof</span>
      </button>
      <button class="action-btn secondary" id="insp-toggle-roof" style="width:auto;">
        <span>${isRoofForced ? 'Show roof' : 'Peek'}</span>
      </button>
    </div>
  `;

  let bodyTabHtml = '';
  if (dormInspectorTab === 'interior') {
    const advice = sim.getRoomAdvice(dorm);
    const cardsHtml = INTERIOR_ITEM_ORDER.map((itemKey) => {
      const def = INTERIOR_ITEMS[itemKey];
      const curLvl = dorm.interior[itemKey];
      const curCfg = def.levels[curLvl];
      const nextLvl = curLvl < 3 ? ((curLvl + 1) as InteriorLevel) : null;
      const nextItemCfg = nextLvl ? def.levels[nextLvl] : null;
      const canAfford =
        nextItemCfg !== null &&
        (sim.unlimitedResources ||
          (sim.wood >= nextItemCfg.woodCost && sim.coal >= nextItemCfg.coalCost));

      const pips = ([1, 2, 3] as InteriorLevel[])
        .map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`)
        .join('');

      let bonusLine = `Warmth +${curCfg.warmthBonus}°C`;
      if (nextItemCfg) {
        const dHeat = nextItemCfg.warmthBonus - curCfg.warmthBonus;
        const dCap = nextItemCfg.capacityBonus - curCfg.capacityBonus;
        const gains: string[] = [];
        if (dHeat > 0) gains.push(`+${dHeat}°C`);
        if (dCap > 0) gains.push(`+${dCap} ${dCap === 1 ? 'bed' : 'beds'}`);
        bonusLine = `Next: ${nextItemCfg.label}${gains.length ? ` (${gains.join(', ')})` : ''}`;
      }

      const costText = nextItemCfg
        ? `${nextItemCfg.woodCost}W${nextItemCfg.coalCost > 0 ? ` · ${nextItemCfg.coalCost}C` : ''}`
        : '';

      const actionMarkup = nextItemCfg
        ? `<button class="mini-upgrade-btn" data-upgrade-item="${itemKey}" ${canAfford ? '' : 'disabled'}>Upgrade · ${costText}</button>`
        : `<span class="mini-max-tag">Max Lv.3</span>`;

      const recTag = advice.itemKey === itemKey ? `<span class="rec-badge">Recommended</span>` : '';

      return `
        <div class="interior-card ${highlightedInteriorItem === itemKey || advice.itemKey === itemKey ? 'highlighted' : ''}">
          <div class="interior-top">
            <div class="interior-name-col">
              <span class="interior-kicker">${def.title}${recTag}</span>
              <span class="interior-item-label">${curCfg.label}</span>
            </div>
            <div class="lvl-pips" title="Level ${curLvl} of 3">${pips}</div>
          </div>
          <div class="interior-bottom">
            <span class="interior-bonus">${bonusLine}</span>
            ${actionMarkup}
          </div>
        </div>
      `;
    }).join('');

    bodyTabHtml = `
      <div class="advice-banner ${advice.urgent ? 'urgent' : ''}">${advice.message}</div>
      <div class="interior-list">${cardsHtml}</div>
    `;
  } else if (dormInspectorTab === 'residents') {
    const rows = dormResidents
      .map((r) => {
        const role =
          r.role === 'cook'
            ? 'Cook'
            : r.role === 'hunter'
            ? 'Hunter'
            : r.role === 'sawyer'
            ? 'Sawyer'
            : r.role === 'carpenter'
            ? 'Carpenter'
            : r.role === 'exporter'
            ? 'Export packer'
            : r.role === 'coal_miner'
            ? 'Coal miner'
            : 'Timber cutter';
        return `
          <button class="resident-row" data-pick-citizen="${r.id}">
            <div>
              <div class="resident-name">${r.name}</div>
              <div class="resident-meta">${role} · ${r.activity}</div>
            </div>
            <div class="resident-status">
              <div>Fed ${Math.round(r.hunger)}%</div>
              <div>Warmth ${Math.round(r.warmth)}%</div>
            </div>
          </button>
        `;
      })
      .join('');
    bodyTabHtml = `
      <p class="insp-desc">Citizens assigned to ${dorm.name}. Click any resident to inspect their personal warmth, rest, and work.</p>
      <div class="interior-list">${rows || '<p class="insp-desc">Awaiting new arrivals.</p>'}</div>
    `;
  } else {
    const extCardsHtml = EXTERIOR_ITEM_ORDER.map((extKey) => {
      const def = EXTERIOR_ITEMS[extKey];
      const curLvl = dorm.exterior[extKey];
      const curCfg = def.levels[curLvl];
      const nextLvl = curLvl < 3 ? ((curLvl + 1) as InteriorLevel) : null;
      const nextItemCfg = nextLvl ? def.levels[nextLvl] : null;
      const canAfford = sim.canAffordExteriorUpgrade(dorm, extKey);

      const pips = ([1, 2, 3] as InteriorLevel[])
        .map((n) => `<span class="lvl-pip ${n <= curLvl ? 'filled' : ''}"></span>`)
        .join('');

      let bonusLine = `Warmth +${curCfg.warmthBonus}°C`;
      if (nextItemCfg) {
        const dHeat = nextItemCfg.warmthBonus - curCfg.warmthBonus;
        const dCap = nextItemCfg.capacityBonus - curCfg.capacityBonus;
        const dMelt = nextItemCfg.meltBonus - curCfg.meltBonus;
        const gains: string[] = [];
        if (dHeat > 0) gains.push(`+${dHeat}°C`);
        if (dCap > 0) gains.push(`+${dCap} bed`);
        if (dMelt >= 0.6) gains.push(`+${dMelt.toFixed(1)}m melt`);
        bonusLine = `Next: ${nextItemCfg.label}${gains.length ? ` (${gains.join(', ')})` : ''}`;
      }

      const costText = sim.unlimitedResources
        ? 'Free'
        : nextItemCfg
        ? `${nextItemCfg.woodCost}W${nextItemCfg.coalCost > 0 ? ` · ${nextItemCfg.coalCost}C` : ''}`
        : '';

      const actionMarkup = nextItemCfg
        ? `<button class="mini-upgrade-btn" data-upgrade-ext="${extKey}" ${canAfford ? '' : 'disabled'}>Upgrade · ${costText}</button>`
        : `<span class="mini-max-tag">Max Lv.3</span>`;

      return `
        <div class="interior-card">
          <div class="interior-top">
            <div class="interior-name-col">
              <span class="interior-kicker">${def.title}</span>
              <span class="interior-item-label">${curCfg.label}</span>
            </div>
            <div class="lvl-pips" title="Level ${curLvl} of 3">${pips}</div>
          </div>
          <div class="interior-bottom">
            <span class="interior-bonus">${bonusLine}</span>
            ${actionMarkup}
          </div>
        </div>
      `;
    }).join('');

    const allMaxed = EXTERIOR_ITEM_ORDER.every((k) => dorm.exterior[k] === 3);
    const nextTierTarget = dorm.tier === 1 ? 2 : 3;
    const bulkBtn = allMaxed
      ? `<div class="stat-cell" style="text-align:center;color:var(--status-warm);font-size:12px;">All exterior systems at Max Lv.3</div>`
      : `<button class="action-btn" id="insp-upgrade-btn">
           <span>Upgrade all exterior to Lv.${nextTierTarget}</span>
           <span>${sim.unlimitedResources ? 'Free' : `Tier ${nextTierTarget}`}</span>
         </button>`;

    bodyTabHtml = `
      <div class="stat-grid">
        <div class="stat-cell">
          <div class="stat-k">Exterior warmth</div>
          <div class="stat-v warm">+${extWarmth}°C</div>
        </div>
        <div class="stat-cell">
          <div class="stat-k">Snow melt apron</div>
          <div class="stat-v">${meltRadius.toFixed(1)} m</div>
        </div>
      </div>
      ${bulkBtn}
      <div class="interior-list">${extCardsHtml}</div>
    `;
  }

  setInspectorBodyPreservingScroll(`${topStatsHtml}${cameraActionsHtml}${tabsHtml}${bodyTabHtml}`);

  elInspBody.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dormInspectorTab = btn.dataset.tab as 'interior' | 'residents' | 'shell';
      if (dormInspectorTab === 'shell' && dormActor?.isRoofOpen()) {
        focusDormExterior(dorm);
      }
      renderInspector(true);
    });
  });

  elInspBody.querySelectorAll<HTMLButtonElement>('[data-pick-citizen]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = Number(btn.dataset.pickCitizen);
      setSelection({ type: 'citizen', id: cid });
    });
  });

  elInspBody.querySelector('#insp-zoom-interior')?.addEventListener('click', () => {
    dormInspectorTab = 'interior';
    focusDormInterior(dorm);
    renderInspector(true);
  });

  elInspBody.querySelector('#insp-toggle-roof')?.addEventListener('click', () => {
    forceOpenRoofBuildingId = forceOpenRoofBuildingId === dorm.id ? null : dorm.id;
    renderInspector(true);
  });

  elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const itemKey = btn.dataset.upgradeItem as InteriorItemKey;
      if (sim.upgradeDormInterior(dorm.id, itemKey)) {
        highlightedInteriorItem = itemKey;
        if (!dormActor?.isRoofOpen()) {
          focusDormInterior(dorm);
        }
        renderInspector(true);
      }
    });
  });

  elInspBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-ext]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const extKey = btn.dataset.upgradeExt as ExteriorItemKey;
      if (sim.upgradeDormExterior(dorm.id, extKey)) {
        syncDormActorsAndEnvironment();
        if (dormActor?.isRoofOpen()) {
          focusDormExterior(dorm);
        }
        renderInspector(true);
      }
    });
  });

  elInspBody.querySelector('#insp-upgrade-btn')?.addEventListener('click', () => {
    if (sim.upgradeDorm(dorm.id)) {
      syncDormActorsAndEnvironment();
      if (dormActor?.isRoofOpen()) {
        focusDormExterior(dorm);
      }
      renderInspector(true);
    }
  });
}

const buildingLabelEls = new Map<string, HTMLButtonElement>();
const buildingLabelActions = new Map<string, () => void>();
const labelProjVec = new THREE.Vector3();

const BLDG_ICONS = {
  furnace: `<svg viewBox="0 0 24 24" fill="none" stroke="#ff9642" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1.6 3.2 4.8 5.2 4.8 9.2a4.8 4.8 0 0 1-9.6 0c0-1.6.6-3 1.6-4.2.3 1.2 1.1 2 2.2 2 0-2.6-.5-4.4 1-7Z"/></svg>`,
  dorm: `<svg viewBox="0 0 24 24" fill="none" stroke="#e0a458" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/></svg>`,
  hunter: `<svg viewBox="0 0 24 24" fill="none" stroke="#d97254" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20 19 5"/><path d="M14 5h5v5"/></svg>`,
  cook: `<svg viewBox="0 0 24 24" fill="none" stroke="#62c488" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16a7.5 7.5 0 0 1-16 0Z"/><path d="M8 20h8"/></svg>`,
  sawmill: `<svg viewBox="0 0 24 24" fill="none" stroke="#78c494" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>`,
  carpentry: `<svg viewBox="0 0 24 24" fill="none" stroke="#cfa063" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16"/><path d="M6 11v9M18 11v9"/></svg>`,
  export: `<svg viewBox="0 0 24 24" fill="none" stroke="#ffd25a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8.5 12 3.5 3 8.5v7l9 5 9-5v-7Z"/><path d="M3 8.5 12 13.5l9-5"/></svg>`,
  hospital: `<svg viewBox="0 0 24 24" fill="none" stroke="#5be8b2" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>`,
  coalmine: `<svg viewBox="0 0 24 24" fill="none" stroke="#e09a4e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4 20 10"/><path d="M17 7 6 18"/></svg>`,
  refinery: `<svg viewBox="0 0 24 24" fill="none" stroke="#e68448" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V11l4-2v11M11 20V7l4 2v11M17 20V4h2v16"/></svg>`,
  army: `<svg viewBox="0 0 24 24" fill="none" stroke="#e66f58" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6.5v5.5c0 4.8 3.4 8.2 8 9.5 4.6-1.3 8-4.7 8-9.5V6.5L12 3Z"/></svg>`,
  prison: `<svg viewBox="0 0 24 24" fill="none" stroke="#8ea8c4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 4v16M15 4v16M4 12h16"/></svg>`,
  greenhouse: `<svg viewBox="0 0 24 24" fill="none" stroke="#62e07c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V9"/><path d="M12 13c0-4 3-7 8-7 0 4-3 7-8 7Z"/><path d="M12 15c0-3.5-2.6-6-7-6 0 3.5 2.6 6 7 6Z"/></svg>`
};

function updateBuildingLabels(): void {
  const entries: Array<{
    key: string;
    x: number;
    y: number;
    z: number;
    icon: string;
    text: string;
    alertCls?: string;
    dotCls?: string;
    onClick: () => void;
  }> = [
    {
      key: 'furnace',
      x: 0,
      y: 9.8,
      z: 0,
      icon: BLDG_ICONS.furnace,
      text: `City Center`,
      onClick: () => setSelection({ type: 'furnace' })
    }
  ];

  for (const d of sim.dorms) {
    entries.push({
      key: d.id,
      x: d.x,
      y: 4.8,
      z: d.z,
      icon: BLDG_ICONS.dorm,
      text: `Dorm ${d.occupants}/${sim.getDormCapacity(d)}`,
      onClick: () => setSelection({ type: 'dorm', id: d.id })
    });
  }
  for (const l of sim.hunterLodges) {
    entries.push({
      key: l.id,
      x: l.x,
      y: 4.9,
      z: l.z,
      icon: BLDG_ICONS.hunter,
      text: `Market Shop`,
      onClick: () => setSelection({ type: 'hunter', id: l.id })
    });
  }
  for (const ch of sim.cookhouses) {
    entries.push({
      key: ch.id,
      x: ch.x,
      y: 5.1,
      z: ch.z,
      icon: BLDG_ICONS.cook,
      text: `Cook ${ch.cookedMeals}`,
      onClick: () => setSelection({ type: 'cookhouse', id: ch.id })
    });
  }
  for (const sm of sim.sawmills) {
    entries.push({
      key: sm.id,
      x: sm.x,
      y: 4.9,
      z: sm.z,
      icon: BLDG_ICONS.sawmill,
      text: `Sawmill`,
      onClick: () => setSelection({ type: 'sawmill', id: sm.id })
    });
  }
  for (const cp of sim.carpentries) {
    entries.push({
      key: cp.id,
      x: cp.x,
      y: 4.9,
      z: cp.z,
      icon: BLDG_ICONS.carpentry,
      text: `Carpentry`,
      onClick: () => setSelection({ type: 'carpentry', id: cp.id })
    });
  }
  for (const eh of sim.exportHouses) {
    const ready = sim.canDispatchExport(eh);
    entries.push({
      key: eh.id,
      x: eh.x,
      y: 5.0,
      z: eh.z,
      icon: BLDG_ICONS.export,
      text: ready ? `Export!` : `Export ${eh.packedBoxes}/${eh.maxBoxes}`,
      alertCls: ready ? 'alert' : '',
      dotCls: ready ? 'bldg-badge-dot' : '',
      onClick: () => setSelection({ type: 'export', id: eh.id })
    });
  }
  const sickTotal = sim.getSickCount();
  for (const h of sim.hospitals) {
    entries.push({
      key: h.id,
      x: h.x,
      y: 6.2,
      z: h.z,
      icon: BLDG_ICONS.hospital,
      text: `Hospital ${h.patientsInside}/${h.maxBeds}`,
      alertCls: sickTotal > 0 ? 'sick-alert' : '',
      dotCls: sickTotal > 0 ? 'bldg-badge-dot red' : '',
      onClick: () => setSelection({ type: 'hospital', id: h.id })
    });
  }
  for (const cm of sim.coalMines) {
    entries.push({
      key: cm.id,
      x: cm.x,
      y: 5.8,
      z: cm.z,
      icon: BLDG_ICONS.coalmine,
      text: `Mine ${cm.rawCoalStock}`,
      onClick: () => setSelection({ type: 'coalmine', id: cm.id })
    });
  }
  for (const cr of sim.coalRefineries) {
    entries.push({
      key: cr.id,
      x: cr.x,
      y: 6.0,
      z: cr.z,
      icon: BLDG_ICONS.refinery,
      text: `Refinery ${cr.refinedCoalStock}`,
      onClick: () => setSelection({ type: 'refinery', id: cr.id })
    });
  }
  for (const ac of sim.armyCamps) {
    entries.push({
      key: ac.id,
      x: ac.x,
      y: 5.9,
      z: ac.z,
      icon: BLDG_ICONS.army,
      text: `Police ${sim.getArmyCampSecurity(ac)}%`,
      onClick: () => setSelection({ type: 'army', id: ac.id })
    });
  }
  for (const pr of sim.prisons) {
    entries.push({
      key: pr.id,
      x: pr.x,
      y: 5.8,
      z: pr.z,
      icon: BLDG_ICONS.prison,
      text: `Prison ${pr.prisonersCount}/${pr.maxPrisoners}`,
      onClick: () => setSelection({ type: 'prison', id: pr.id })
    });
  }
  for (const gh of sim.greenhouses) {
    entries.push({
      key: gh.id,
      x: gh.x,
      y: 6.2,
      z: gh.z,
      icon: BLDG_ICONS.greenhouse,
      text: `Crops ${gh.storedCrops}`,
      onClick: () => setSelection({ type: 'greenhouse', id: gh.id })
    });
  }

  const w = window.innerWidth;
  const hScreen = window.innerHeight;
  const activeKeys = new Set<string>();

  for (const e of entries) {
    activeKeys.add(e.key);
    buildingLabelActions.set(e.key, e.onClick);
    let btn = buildingLabelEls.get(e.key);
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bldg-badge';
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const k = btn?.dataset.clickKey;
        if (k) buildingLabelActions.get(k)?.();
      });
      elBuildingLabels.appendChild(btn);
      buildingLabelEls.set(e.key, btn);
    }
    btn.dataset.clickKey = e.key;
    const html = `${e.icon}<span>${e.text}</span>${e.dotCls ? `<span class="${e.dotCls}"></span>` : ''}`;
    if (btn.dataset.sig !== html) {
      btn.dataset.sig = html;
      btn.innerHTML = html;
    }
    btn.className = `bldg-badge${e.alertCls ? ` ${e.alertCls}` : ''}`;

    labelProjVec.set(e.x, e.y, e.z);
    const camDist = camera.position.distanceTo(labelProjVec);
    // Cleanly show icon labels when zoomed out (>17m) and fade out smoothly when zooming inside roofs!
    if (camDist < 17.0 || buildMode !== null) {
      btn.style.display = 'none';
      continue;
    }
    labelProjVec.project(camera);
    if (labelProjVec.z > 1 || labelProjVec.x < -1.05 || labelProjVec.x > 1.05 || labelProjVec.y < -1.05 || labelProjVec.y > 1.05) {
      btn.style.display = 'none';
      continue;
    }
    const alpha = Math.min(1, (camDist - 17.0) / 8.0);
    btn.style.display = 'flex';
    btn.style.opacity = alpha.toFixed(2);
    btn.style.left = `${(labelProjVec.x * 0.5 + 0.5) * w}px`;
    btn.style.top = `${(-labelProjVec.y * 0.5 + 0.5) * hScreen}px`;
  }

  for (const [k, el] of buildingLabelEls) {
    if (!activeKeys.has(k)) {
      el.remove();
      buildingLabelEls.delete(k);
    }
  }
}

// --- HUD Updates ---
function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function updateHUD(): void {
  if (sim.unlimitedResources) {
    elCoal.textContent = '∞';
    elCoalRate.textContent = 'Unlimited';
    elCoalRate.className = 'res-rate positive';

    elWood.textContent = '∞';
    elWoodRate.textContent = 'Unlimited';
    elWoodRate.className = 'res-rate positive';
  } else {
    elCoal.textContent = String(Math.floor(sim.coal));
    const coalRate = sim.getCoalNetRatePerMin();
    elCoalRate.textContent = `${coalRate >= 0 ? '+' : ''}${coalRate.toFixed(1)}/m`;
    elCoalRate.className = `res-rate ${coalRate >= 0 ? 'positive' : 'negative'}`;

    elWood.textContent = String(Math.floor(sim.wood));
    const woodRate = sim.getWoodRatePerMin();
    elWoodRate.textContent = `+${woodRate.toFixed(1)}/m`;
    elWoodRate.className = 'res-rate positive';
  }
  btnSandbox.classList.toggle('active', sim.unlimitedResources);
  btnSandbox.textContent = sim.unlimitedResources ? 'Unlimited' : 'Limited';

  elMeat.textContent = String(sim.getTotalMeat());
  const activeHunters = sim.citizenRoster.filter((c) => c.role === 'hunter').length;
  elMeatRate.textContent =
    activeHunters > 0 ? `${activeHunters} hunting · ∞` : '∞ storage';

  const totalMeals = sim.getTotalCookedMeals();
  const activeCooks = sim.citizenRoster.filter((c) => c.role === 'cook').length;
  const anyHallNeedsUpgrade = sim.cookhouses.some((ch) => sim.getCookhouseAdvice(ch).needsExpansion);
  elMeals.textContent = String(totalMeals);
  if (sim.cookhouses.length === 0) {
    elMealsRate.textContent = 'No cookhouse';
    elMealsRate.className = 'res-rate';
  } else if (anyHallNeedsUpgrade) {
    elMealsRate.textContent = 'Upgrade hall';
    elMealsRate.className = 'res-rate chilly';
  } else {
    elMealsRate.textContent =
      activeCooks > 0 ? `${activeCooks} cooking` : 'Assign cooks';
    elMealsRate.className = `res-rate ${totalMeals > 0 ? 'positive' : 'chilly'}`;
  }

  elGold.textContent = String(sim.gold);
  if (sim.exportHouses.length === 0) {
    elGoldRate.textContent = 'No depot';
    elGoldRate.className = 'res-rate';
  } else if (sim.hasAnyExportReady()) {
    elGoldRate.textContent = 'Export ready';
    elGoldRate.className = 'res-rate positive';
  } else {
    const boxes = sim.getTotalExportBoxesReady();
    elGoldRate.textContent = `${boxes} boxes`;
    elGoldRate.className = 'res-rate';
  }

  elPop.textContent = `${sim.citizens} / ${sim.getTotalCapacity()}`;
  const sickCount = sim.getSickCount();
  const band = sim.getAverageWarmthBand();
  if (sickCount > 0) {
    elHealth.textContent = `${sickCount} sick`;
    elHealth.className = 'res-rate negative';
  } else {
    elHealth.textContent = `${titleCase(band)} · ${sim.getAverageComfort()}%`;
    elHealth.className = `res-rate ${band}`;
  }

  const ambient = sim.getAmbientTemp();
  elTemp.textContent = `${ambient}°C`;

  const weatherLabel =
    sim.weather === 'blizzard'
      ? 'Whiteout blizzard'
      : sim.weather === 'snowfall'
      ? 'Arctic snowfall'
      : 'Clear frost';
  elWeather.textContent = weatherLabel;
  elTopCenter.classList.toggle('blizzard', sim.weather === 'blizzard');
  elTime.textContent = `Day ${sim.day} · ${formatClock(sim.timeOfDay)}`;
  const phase = sim.getSchedulePhase();
  elSchedule.textContent = sim.getScheduleLabel();
  elSchedule.className = `schedule-line ${phase}`;
  elDayNightMarker.style.left = `${(sim.timeOfDay / 24) * 100}%`;

  const nextWeather =
    sim.weather === 'calm'
      ? 'Snowfall'
      : sim.weather === 'snowfall'
      ? 'Blizzard front'
      : 'Storm clearing';
  elForecast.textContent = `${nextWeather} in ${formatCountdown(sim.weatherCountdown)}`;

  const fCfg = FURNACE_LEVELS[sim.furnaceLevel];
  elDockFurnaceLvl.textContent = `Lv.${fCfg.level} · ${titleCase(fCfg.label)}`;

  btnBuildDorm.classList.toggle('disabled', !sim.canBuildDorm());
  btnBuildHunter.classList.toggle('disabled', !sim.canBuildHunterLodge());
  btnBuildCookhouse.classList.toggle('disabled', !sim.canBuildCookhouse());
  btnBuildSawmill.classList.toggle('disabled', !sim.canBuildSawmill());
  btnBuildCarpentry.classList.toggle('disabled', !sim.canBuildCarpentry());
  btnBuildExport.classList.toggle('disabled', !sim.canBuildExportHouse());
  btnBuildHospital.classList.toggle('disabled', !sim.canBuildHospital());
  btnBuildCoalMine.classList.toggle('disabled', !sim.canBuildCoalMine());
  btnBuildRefinery.classList.toggle('disabled', !sim.canBuildCoalRefinery());
  btnBuildArmy.classList.toggle('disabled', !sim.canBuildArmyCamp());
  btnBuildPrison.classList.toggle('disabled', !sim.canBuildPrison());
  btnBuildGreenhouse.classList.toggle('disabled', !sim.canBuildGreenhouse());
  btnPause.classList.toggle('active', sim.paused);
  btnPause.textContent = sim.paused ? 'Resume' : 'Pause';
  btnSpeed1.classList.toggle('active', !sim.paused && sim.speedMultiplier === 1);
  btnSpeed2.classList.toggle('active', !sim.paused && sim.speedMultiplier === 2);
  btnSpeed4.classList.toggle('active', !sim.paused && sim.speedMultiplier === 4);

  renderInspector(false);
}

// --- Button & Keyboard Bindings ---
btnBuildDorm.addEventListener('click', () => {
  if (buildMode !== 'dorm' && !sim.canBuildDorm()) {
    pushToast({
      text: `Need ${BUILD_DORM_WOOD_COST} timber to establish a house`,
      tone: 'warn'
    });
    return;
  }
  setBuildMode(buildMode === 'dorm' ? null : 'dorm');
});

btnBuildRoad.addEventListener('click', () => {
  setBuildMode(buildMode === 'road' ? null : 'road');
});

elHouseStyleBar.querySelectorAll<HTMLButtonElement>('[data-house-style]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setHouseStyle(btn.dataset.houseStyle as HouseStyle);
  });
});

btnBuildHunter.addEventListener('click', () => {
  if (buildMode !== 'hunter' && !sim.canBuildHunterLodge()) {
    pushToast({
      text: `Need ${BUILD_HUNTER_WOOD_COST} timber to open a market shop`,
      tone: 'warn'
    });
    return;
  }
  setBuildMode(buildMode === 'hunter' ? null : 'hunter');
});

btnBuildCookhouse.addEventListener('click', () => {
  if (buildMode !== 'cookhouse' && !sim.canBuildCookhouse()) {
    pushToast({
      text: `Need ${BUILD_COOKHOUSE_WOOD_COST} timber to establish a cookhouse`,
      tone: 'warn'
    });
    return;
  }
  setBuildMode(buildMode === 'cookhouse' ? null : 'cookhouse');
});

btnBuildSawmill.addEventListener('click', () => {
  if (buildMode !== 'sawmill' && !sim.canBuildSawmill()) {
    pushToast({
      text: `Need ${BUILD_SAWMILL_WOOD_COST} timber to establish a sawmill`,
      tone: 'warn'
    });
    return;
  }
  setBuildMode(buildMode === 'sawmill' ? null : 'sawmill');
});

btnBuildCarpentry.addEventListener('click', () => {
  if (buildMode !== 'carpentry' && !sim.canBuildCarpentry()) {
    pushToast({
      text: `Need ${BUILD_CARPENTRY_WOOD_COST} timber to establish a carpentry workshop`,
      tone: 'warn'
    });
    return;
  }
  setBuildMode(buildMode === 'carpentry' ? null : 'carpentry');
});

btnBuildExport.addEventListener('click', () => {
  if (buildMode !== 'export' && !sim.canBuildExportHouse()) {
    pushToast({
      text: `Need ${BUILD_EXPORT_WOOD_COST} timber to establish an export depot`,
      tone: 'warn'
    });
    return;
  }
  setBuildMode(buildMode === 'export' ? null : 'export');
});

btnBuildHospital.addEventListener('click', () => {
  if (buildMode !== 'hospital' && !sim.canBuildHospital()) {
    pushToast({
      text: `Need ${BUILD_HOSPITAL_WOOD_COST} timber to establish a hospital`,
      tone: 'warn'
    });
    return;
  }
  setBuildMode(buildMode === 'hospital' ? null : 'hospital');
});

btnBuildCoalMine.addEventListener('click', () => {
  if (buildMode !== 'coalmine' && !sim.canBuildCoalMine()) {
    pushToast({ text: `Need ${BUILD_COAL_MINE_WOOD_COST} timber to establish a coal mine`, tone: 'warn' });
    return;
  }
  setBuildMode(buildMode === 'coalmine' ? null : 'coalmine');
});

btnBuildRefinery.addEventListener('click', () => {
  if (buildMode !== 'refinery' && !sim.canBuildCoalRefinery()) {
    pushToast({ text: `Need ${BUILD_COAL_REFINERY_WOOD_COST} timber to establish a coal refinery`, tone: 'warn' });
    return;
  }
  setBuildMode(buildMode === 'refinery' ? null : 'refinery');
});

btnBuildArmy.addEventListener('click', () => {
  if (buildMode !== 'army' && !sim.canBuildArmyCamp()) {
    pushToast({ text: `Need ${BUILD_ARMY_CAMP_WOOD_COST} timber to build a police station`, tone: 'warn' });
    return;
  }
  setBuildMode(buildMode === 'army' ? null : 'army');
});

btnBuildPrison.addEventListener('click', () => {
  if (buildMode !== 'prison' && !sim.canBuildPrison()) {
    pushToast({ text: `Need ${BUILD_PRISON_WOOD_COST} timber to establish a prison`, tone: 'warn' });
    return;
  }
  setBuildMode(buildMode === 'prison' ? null : 'prison');
});

btnBuildGreenhouse.addEventListener('click', () => {
  if (buildMode !== 'greenhouse' && !sim.canBuildGreenhouse()) {
    pushToast({ text: `Need ${BUILD_GREENHOUSE_WOOD_COST} timber to establish a greenhouse`, tone: 'warn' });
    return;
  }
  setBuildMode(buildMode === 'greenhouse' ? null : 'greenhouse');
});

btnMZoomIn?.addEventListener('click', () => {
  const dir = camera.position.clone().sub(controls.target);
  const nextLen = Math.max(controls.minDistance, dir.length() * 0.74);
  dir.setLength(nextLen);
  smoothFocusCamera(controls.target.clone(), dir);
});
btnMZoomOut?.addEventListener('click', () => {
  const dir = camera.position.clone().sub(controls.target);
  const nextLen = Math.min(controls.maxDistance, dir.length() * 1.32);
  dir.setLength(nextLen);
  smoothFocusCamera(controls.target.clone(), dir);
});
btnMZoomRot?.addEventListener('click', () => {
  const dir = camera.position.clone().sub(controls.target);
  dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4);
  smoothFocusCamera(controls.target.clone(), dir);
});
btnMZoomReset?.addEventListener('click', () => btnResetCam.click());

btnCancelBuild.addEventListener('click', () => setBuildMode(null));

btnSelectFurnace.addEventListener('click', () => {
  setBuildMode(null);
  setSelection({ type: 'furnace' });
});

btnHeatOverlay.addEventListener('click', () => {
  heatOverlayManual = !heatOverlayManual;
  updateHeatOverlayVisibility();
});

btnGatherCoal.addEventListener('click', () => sim.gatherManual('both'));

btnResetCam.addEventListener('click', () => {
  forceOpenRoofBuildingId = null;
  smoothFocusCamera(DEFAULT_CAM_TARGET, getDefaultCamOffset());
});

btnCloseInspector.addEventListener('click', () => setSelection(null));

btnPause.addEventListener('click', () => {
  sim.paused = !sim.paused;
  updateHUD();
});

btnSpeed1.addEventListener('click', () => {
  sim.paused = false;
  sim.speedMultiplier = 1;
  updateHUD();
});

btnSpeed2.addEventListener('click', () => {
  sim.paused = false;
  sim.speedMultiplier = 2;
  updateHUD();
});

btnSpeed4.addEventListener('click', () => {
  sim.paused = false;
  sim.speedMultiplier = 4;
  updateHUD();
});

btnSandbox.addEventListener('click', () => {
  sim.toggleUnlimitedResources();
  renderInspector(true);
  updateHUD();
});

btnWeatherCycle.addEventListener('click', () => sim.cycleWeather());
btnTimeCycle.addEventListener('click', () => sim.advanceTimePhase());

const pressedMoveKeys = new Set<string>();
const panForward = new THREE.Vector3();
const panRight = new THREE.Vector3();
const panDelta = new THREE.Vector3();

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) {
    pressedMoveKeys.add(k);
    camAnimTargetPos = null;
    camAnimLookTarget = null;
    return;
  }
  if (ev.repeat) return;
  if (k === 'b') btnBuildDorm.click();
  else if (k === 't') btnBuildRoad.click();
  else if (buildMode === 'dorm' && k === '1') setHouseStyle('cottage');
  else if (buildMode === 'dorm' && k === '2') setHouseStyle('villa');
  else if (buildMode === 'dorm' && k === '3') setHouseStyle('mansion');
  else if (k === 'n') btnBuildHunter.click();
  else if (k === 'c') btnBuildCookhouse.click();
  else if (k === 'l') btnBuildSawmill.click();
  else if (k === 'p') btnBuildCarpentry.click();
  else if (k === 'e') btnBuildExport.click();
  else if (k === 'm') btnBuildHospital.click();
  else if (k === 'k') btnBuildCoalMine.click();
  else if (k === 'v') btnBuildRefinery.click();
  else if (k === 'a') btnBuildArmy.click();
  else if (k === 'j') btnBuildPrison.click();
  else if (k === 'y') btnBuildGreenhouse.click();
  else if (k === 'f') btnSelectFurnace.click();
  else if (k === 'h') btnHeatOverlay.click();
  else if (k === 'g') btnGatherCoal.click();
  else if (k === 'r') btnResetCam.click();
  else if (k === 'escape') {
    setBuildMode(null);
    setSelection(null);
  } else if (k === ' ') {
    ev.preventDefault();
    btnPause.click();
  }
});

window.addEventListener('keyup', (ev) => {
  pressedMoveKeys.delete(ev.key.toLowerCase());
});

window.addEventListener('blur', () => {
  pressedMoveKeys.clear();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Main Animation Loop ---
const clock = new THREE.Clock();
let hudAccum = 0;

pushToast({
  text: 'Fresh city canvas! Press T to draw your first modern road, then press B to build a Cottage, Villa, or Mansion.',
  tone: 'info'
});

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  sim.update(dt);
  citizenMgr.syncWithRoster(sim.citizenRoster, sim.dorms);

  const sunAngle = ((sim.timeOfDay - 6) / 24) * Math.PI * 2;
  const nightFactor = THREE.MathUtils.clamp((-Math.sin(sunAngle) + 0.25) / 0.85, 0, 1);

  // Subtle adaptive tone-mapping exposure so night firelight & cutaway rooms stay luminous
  renderer.toneMappingExposure = THREE.MathUtils.lerp(1.06, 1.18, nightFactor);

  furnaceActor.update(dt, elapsed, sim.furnaceLevel);

  let openRoomCenter: THREE.Vector3 | null = null;
  let openRoomDist = Infinity;

  const chimneyPoints: Array<{ x: number; y: number; z: number; scale: number }> = [];
  for (const dorm of sim.dorms) {
    const actor = dormActors.get(dorm.id);
    if (!actor) continue;
    const advice = sim.getRoomAdvice(dorm);
    const affordableMap: Record<InteriorItemKey, boolean> = {
      bed: sim.canAffordInteriorUpgrade(dorm, 'bed'),
      stove: sim.canAffordInteriorUpgrade(dorm, 'stove'),
      insulation: sim.canAffordInteriorUpgrade(dorm, 'insulation'),
      carpet: sim.canAffordInteriorUpgrade(dorm, 'carpet'),
      table: sim.canAffordInteriorUpgrade(dorm, 'table'),
      lamp: sim.canAffordInteriorUpgrade(dorm, 'lamp')
    };
    actor.update(
      dt,
      elapsed,
      dorm,
      nightFactor,
      camera.position,
      controls.target,
      forceOpenRoofBuildingId === dorm.id,
      affordableMap,
      advice.itemKey,
      sim.weather === 'blizzard'
    );
    if (actor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(actor.worldCenter);
      if (dCam < openRoomDist) {
        openRoomDist = dCam;
        openRoomCenter = actor.worldCenter;
      }
    }
    if (dorm.buildProgress > 0.85 && !actor.isRoofOpen()) {
      const chPos = actor.getChimneyWorldPosition();
      chimneyPoints.push({
        x: chPos.x,
        y: chPos.y,
        z: chPos.z,
        scale: 0.42 + dorm.tier * 0.08
      });
    }
  }

  for (const lodge of sim.hunterLodges) {
    const hActor = hunterActors.get(lodge.id);
    if (!hActor) continue;
    const hAffordable: Record<HunterUpgradeKey, boolean> = {
      butcher: sim.canAffordHunterUpgrade(lodge, 'butcher'),
      storage: sim.canAffordHunterUpgrade(lodge, 'storage'),
      gear: sim.canAffordHunterUpgrade(lodge, 'gear'),
      hearth: sim.canAffordHunterUpgrade(lodge, 'hearth'),
      exterior: sim.canAffordHunterUpgrade(lodge, 'exterior')
    };
    hActor.update(
      dt,
      elapsed,
      lodge,
      nightFactor,
      camera.position,
      controls.target,
      forceOpenRoofBuildingId === lodge.id,
      hAffordable
    );
    if (hActor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(hActor.worldCenter);
      if (dCam < openRoomDist) {
        openRoomDist = dCam;
        openRoomCenter = hActor.worldCenter;
      }
    }
    if (lodge.buildProgress > 0.85 && !hActor.isRoofOpen()) {
      const chPos = hActor.getChimneyWorldPosition();
      chimneyPoints.push({
        x: chPos.x,
        y: chPos.y,
        z: chPos.z,
        scale: 0.48 + lodge.upgrades.hearth * 0.08
      });
    }
  }

  for (const ch of sim.cookhouses) {
    const cActor = cookhouseActors.get(ch.id);
    if (!cActor) continue;
    const cAdvice = sim.getCookhouseAdvice(ch);
    const cAffordable: Record<CookhouseUpgradeKey, boolean> = {
      kitchen: sim.canAffordCookhouseUpgrade(ch, 'kitchen'),
      dining: sim.canAffordCookhouseUpgrade(ch, 'dining'),
      serving: sim.canAffordCookhouseUpgrade(ch, 'serving'),
      larder: sim.canAffordCookhouseUpgrade(ch, 'larder'),
      exterior: sim.canAffordCookhouseUpgrade(ch, 'exterior')
    };
    cActor.update(
      dt,
      elapsed,
      ch,
      sim.citizens,
      nightFactor,
      camera.position,
      controls.target,
      forceOpenRoofBuildingId === ch.id,
      cAffordable,
      cAdvice.upgradeKey,
      cAdvice.needsExpansion
    );
    if (cActor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(cActor.worldCenter);
      if (dCam < openRoomDist) {
        openRoomDist = dCam;
        openRoomCenter = cActor.worldCenter;
      }
    }
    if (ch.buildProgress > 0.85 && !cActor.isRoofOpen()) {
      const chPos = cActor.getChimneyWorldPosition();
      chimneyPoints.push({
        x: chPos.x,
        y: chPos.y,
        z: chPos.z,
        scale: 0.52 + ch.upgrades.kitchen * 0.08
      });
    }
  }

  for (const sm of sim.sawmills) {
    const sActor = sawmillActors.get(sm.id);
    if (!sActor) continue;
    const sAffordable: Record<SawmillUpgradeKey, boolean> = {
      sawbench: sim.canAffordSawmillUpgrade(sm, 'sawbench'),
      splitter: sim.canAffordSawmillUpgrade(sm, 'splitter'),
      storage: sim.canAffordSawmillUpgrade(sm, 'storage'),
      hearth: sim.canAffordSawmillUpgrade(sm, 'hearth'),
      exterior: sim.canAffordSawmillUpgrade(sm, 'exterior')
    };
    const assignedSawyers = sim.getSawmillAssignedWorkers(sm.id).length;
    sActor.update(
      dt,
      elapsed,
      sm,
      assignedSawyers,
      nightFactor,
      camera.position,
      controls.target,
      forceOpenRoofBuildingId === sm.id,
      sAffordable
    );
    if (sActor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(sActor.worldCenter);
      if (dCam < openRoomDist) {
        openRoomDist = dCam;
        openRoomCenter = sActor.worldCenter;
      }
    }
    if (sm.buildProgress > 0.85 && !sActor.isRoofOpen()) {
      const chPos = sActor.getChimneyWorldPosition();
      chimneyPoints.push({
        x: chPos.x,
        y: chPos.y,
        z: chPos.z,
        scale: 0.48 + sm.upgrades.hearth * 0.08
      });
    }
  }

  for (const cp of sim.carpentries) {
    const cpActor = carpentryActors.get(cp.id);
    if (!cpActor) continue;
    const cpAffordable: Record<CarpentryUpgradeKey, boolean> = {
      bench: sim.canAffordCarpentryUpgrade(cp, 'bench'),
      lathe: sim.canAffordCarpentryUpgrade(cp, 'lathe'),
      kiln: sim.canAffordCarpentryUpgrade(cp, 'kiln'),
      showroom: sim.canAffordCarpentryUpgrade(cp, 'showroom'),
      exterior: sim.canAffordCarpentryUpgrade(cp, 'exterior')
    };
    const assignedCarpenters = sim.getCarpentryAssignedWorkers(cp.id).length;
    cpActor.update(
      dt,
      elapsed,
      cp,
      assignedCarpenters,
      nightFactor,
      camera.position,
      controls.target,
      forceOpenRoofBuildingId === cp.id,
      cpAffordable
    );
    if (cpActor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(cpActor.worldCenter);
      if (dCam < openRoomDist) {
        openRoomDist = dCam;
        openRoomCenter = cpActor.worldCenter;
      }
    }
    if (cp.buildProgress > 0.85 && !cpActor.isRoofOpen()) {
      const chPos = cpActor.getChimneyWorldPosition();
      chimneyPoints.push({
        x: chPos.x,
        y: chPos.y,
        z: chPos.z,
        scale: 0.5 + cp.upgrades.kiln * 0.08
      });
    }
  }

  for (const eh of sim.exportHouses) {
    const eActor = exportActors.get(eh.id);
    if (!eActor) continue;
    eActor.update(
      dt,
      elapsed,
      eh,
      nightFactor,
      camera.position,
      controls.target,
      forceOpenRoofBuildingId === eh.id
    );
    if (eActor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(eActor.worldCenter);
      if (dCam < openRoomDist) {
        openRoomDist = dCam;
        openRoomCenter = eActor.worldCenter;
      }
    }
  }

  const anySickInVillage = sim.getSickCount() > 0;
  for (const h of sim.hospitals) {
    const hActor = hospitalActors.get(h.id);
    if (!hActor) continue;
    const hAffordable: Record<HospitalUpgradeKey, boolean> = {
      beds: sim.canAffordHospitalUpgrade(h, 'beds'),
      apothecary: sim.canAffordHospitalUpgrade(h, 'apothecary'),
      surgery: sim.canAffordHospitalUpgrade(h, 'surgery'),
      hearth: sim.canAffordHospitalUpgrade(h, 'hearth'),
      exterior: sim.canAffordHospitalUpgrade(h, 'exterior')
    };
    hActor.update(
      dt,
      elapsed,
      h,
      anySickInVillage,
      nightFactor,
      camera.position,
      controls.target,
      forceOpenRoofBuildingId === h.id,
      hAffordable
    );
    if (hActor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(hActor.worldCenter);
      if (dCam < openRoomDist) {
        openRoomDist = dCam;
        openRoomCenter = hActor.worldCenter;
      }
    }
  }

  for (const cm of sim.coalMines) {
    const actor = coalMineActors.get(cm.id);
    if (!actor) continue;
    const aff: Record<CoalMineUpgradeKey, boolean> = {
      drill: sim.canAffordCoalMineUpgrade(cm, 'drill'),
      conveyor: sim.canAffordCoalMineUpgrade(cm, 'conveyor'),
      crusher: sim.canAffordCoalMineUpgrade(cm, 'crusher'),
      hearth: sim.canAffordCoalMineUpgrade(cm, 'hearth'),
      exterior: sim.canAffordCoalMineUpgrade(cm, 'exterior')
    };
    actor.update(dt, elapsed, cm, nightFactor, camera.position, controls.target, forceOpenRoofBuildingId === cm.id, aff);
    if (actor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(actor.worldCenter);
      if (dCam < openRoomDist) { openRoomDist = dCam; openRoomCenter = actor.worldCenter; }
    }
    if (cm.buildProgress > 0.85 && !actor.isRoofOpen()) {
      const ch = actor.getChimneyWorldPosition();
      chimneyPoints.push({ x: ch.x, y: ch.y, z: ch.z, scale: 0.56 });
    }
  }

  for (const cr of sim.coalRefineries) {
    const actor = coalRefineryActors.get(cr.id);
    if (!actor) continue;
    const aff: Record<CoalRefineryUpgradeKey, boolean> = {
      kiln: sim.canAffordCoalRefineryUpgrade(cr, 'kiln'),
      press: sim.canAffordCoalRefineryUpgrade(cr, 'press'),
      scrubber: sim.canAffordCoalRefineryUpgrade(cr, 'scrubber'),
      hearth: sim.canAffordCoalRefineryUpgrade(cr, 'hearth'),
      exterior: sim.canAffordCoalRefineryUpgrade(cr, 'exterior')
    };
    actor.update(dt, elapsed, cr, nightFactor, camera.position, controls.target, forceOpenRoofBuildingId === cr.id, aff);
    if (actor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(actor.worldCenter);
      if (dCam < openRoomDist) { openRoomDist = dCam; openRoomCenter = actor.worldCenter; }
    }
    if (cr.buildProgress > 0.85 && !actor.isRoofOpen()) {
      const ch = actor.getChimneyWorldPosition();
      chimneyPoints.push({ x: ch.x, y: ch.y, z: ch.z, scale: 0.7 });
    }
  }

  for (const ac of sim.armyCamps) {
    const actor = armyCampActors.get(ac.id);
    if (!actor) continue;
    const aff: Record<ArmyCampUpgradeKey, boolean> = {
      barracks: sim.canAffordArmyCampUpgrade(ac, 'barracks'),
      watchtower: sim.canAffordArmyCampUpgrade(ac, 'watchtower'),
      armory: sim.canAffordArmyCampUpgrade(ac, 'armory'),
      hearth: sim.canAffordArmyCampUpgrade(ac, 'hearth'),
      exterior: sim.canAffordArmyCampUpgrade(ac, 'exterior')
    };
    actor.update(dt, elapsed, ac, nightFactor, camera.position, controls.target, forceOpenRoofBuildingId === ac.id, aff);
    if (actor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(actor.worldCenter);
      if (dCam < openRoomDist) { openRoomDist = dCam; openRoomCenter = actor.worldCenter; }
    }
  }

  for (const pr of sim.prisons) {
    const actor = prisonActors.get(pr.id);
    if (!actor) continue;
    const aff: Record<PrisonUpgradeKey, boolean> = {
      cells: sim.canAffordPrisonUpgrade(pr, 'cells'),
      security: sim.canAffordPrisonUpgrade(pr, 'security'),
      yard: sim.canAffordPrisonUpgrade(pr, 'yard'),
      hearth: sim.canAffordPrisonUpgrade(pr, 'hearth'),
      exterior: sim.canAffordPrisonUpgrade(pr, 'exterior')
    };
    actor.update(dt, elapsed, pr, nightFactor, camera.position, controls.target, forceOpenRoofBuildingId === pr.id, aff);
    if (actor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(actor.worldCenter);
      if (dCam < openRoomDist) { openRoomDist = dCam; openRoomCenter = actor.worldCenter; }
    }
    if (pr.buildProgress > 0.85 && !actor.isRoofOpen()) {
      const ch = actor.getChimneyWorldPosition();
      chimneyPoints.push({ x: ch.x, y: ch.y, z: ch.z, scale: 0.5 });
    }
  }

  for (const gh of sim.greenhouses) {
    const actor = greenhouseActors.get(gh.id);
    if (!actor) continue;
    const aff: Record<GreenhouseUpgradeKey, boolean> = {
      beds: sim.canAffordGreenhouseUpgrade(gh, 'beds'),
      irrigation: sim.canAffordGreenhouseUpgrade(gh, 'irrigation'),
      lighting: sim.canAffordGreenhouseUpgrade(gh, 'lighting'),
      hearth: sim.canAffordGreenhouseUpgrade(gh, 'hearth'),
      exterior: sim.canAffordGreenhouseUpgrade(gh, 'exterior')
    };
    actor.update(dt, elapsed, gh, nightFactor, camera.position, controls.target, forceOpenRoofBuildingId === gh.id, aff);
    if (actor.isRoofOpen()) {
      const dCam = camera.position.distanceTo(actor.worldCenter);
      if (dCam < openRoomDist) { openRoomDist = dCam; openRoomCenter = actor.worldCenter; }
    }
    if (gh.buildProgress > 0.85 && !actor.isRoofOpen()) {
      const ch = actor.getChimneyWorldPosition();
      chimneyPoints.push({ x: ch.x, y: ch.y, z: ch.z, scale: 0.48 });
    }
  }

  // Smoothly position the single shared warm interior focus light inside the closest cutaway room!
  if (openRoomCenter) {
    const lightAlpha = 1 - Math.exp(-8 * dt);
    focusInteriorLight.position.lerp(
      tmpProjVec.set(openRoomCenter.x, openRoomCenter.y + 0.9, openRoomCenter.z),
      lightAlpha
    );
    focusInteriorLight.intensity = THREE.MathUtils.lerp(
      focusInteriorLight.intensity,
      19 + Math.sin(elapsed * 8.5) * 1.1,
      lightAlpha
    );
  } else {
    focusInteriorLight.intensity = THREE.MathUtils.lerp(
      focusInteriorLight.intensity,
      0,
      1 - Math.exp(-8 * dt)
    );
  }

  const simDt = sim.paused ? 0 : dt * sim.speedMultiplier;
  wildlifeMgr.update(simDt, elapsed);

  // Update Mounted Army Cavalry Horse Patrol Riders (strictly synced to live mounted patrol state!)
  for (const [cid, rider] of patrolRiders.entries()) {
    const rec = sim.citizenRoster.find((c) => c.id === cid);
    const active = Boolean(
      rec &&
      rec.role === 'soldier' &&
      (rec.armyDuty ?? 'garrison') === 'patrol' &&
      rec.activity.startsWith('Mounted cavalry patrol')
    );
    rider.update(simDt, elapsed, active, nightFactor, sim.customRoads);
  }

  // Update Horse-Drawn Export Wagons traveling between Export Depots & outside city!
  for (const eh of sim.exportHouses) {
    const wagon = exportWagons.get(eh.id);
    if (!wagon) continue;
    wagon.update(
      simDt,
      elapsed,
      eh,
      sim.getExportWagonSpeed(eh),
      (exportId, boxesSent) => {
        const goldEarned = sim.completeExportDelivery(exportId, boxesSent);
        if (goldEarned > 0) {
          spawnWorldPopup(new THREE.Vector3(eh.x, 4.4, eh.z), `+${goldEarned} gold`, 'gold');
          updateHUD();
        }
      },
      (exportId) => {
        sim.completeWagonReturn(exportId);
        renderInspector(true);
      },
      sim.customRoads
    );
  }

  const fCfg = FURNACE_LEVELS[sim.furnaceLevel];
  env.update(
    dt,
    elapsed,
    sim.timeOfDay,
    sim.weather,
    sim.furnaceLevel > 0,
    fCfg.emberRate,
    chimneyPoints
  );

  placementViz.group.visible = false;
  citizenMgr.update(
    simDt,
    elapsed,
    sim.citizenRoster,
    sim.dorms,
    dormActors,
    sim.hunterLodges,
    hunterActors,
    sim.cookhouses,
    cookhouseActors,
    sim.sawmills,
    sawmillActors,
    sim.carpentries,
    carpentryActors,
    sim.exportHouses,
    exportActors,
    wildlifeMgr,
    env.resourceNodes,
    sim.weather,
    sim.getSchedulePhase(),
    nightFactor,
    (citizenId, kind) => {
      const amt = sim.recordCitizenDelivery(citizenId, kind);
      if (!sim.unlimitedResources) {
        spawnWorldPopup(
          new THREE.Vector3(0, 4.2, 0),
          `+${amt} ${kind === 'coal' ? 'coal' : 'timber'}`,
          kind
        );
      }
    },
    (lodgeId, hunterId) => {
      const amount = sim.recordMeatExtraction(lodgeId, hunterId);
      if (amount > 0) {
        hunterActors.get(lodgeId)?.triggerCompletionPulse();
        const lodge = sim.hunterLodges.find((l) => l.id === lodgeId);
        if (lodge) {
          spawnWorldPopup(new THREE.Vector3(lodge.x, 3.8, lodge.z), `+${amount} meat`, 'meat');
        }
      }
    },
    (lodge) => sim.getHunterLodgeSpeedMult(lodge),
    (lodgeId, maxAmount) => sim.collectMeatFromLodge(lodgeId, maxAmount),
    (cookhouseId, amount) => sim.depositMeatToCookhouse(cookhouseId, amount),
    (cookhouseId) => {
      const cooked = sim.cookMealBatch(cookhouseId);
      if (cooked > 0) {
        cookhouseActors.get(cookhouseId)?.triggerCompletionPulse();
        const ch = sim.cookhouses.find((c) => c.id === cookhouseId);
        if (ch) {
          spawnWorldPopup(new THREE.Vector3(ch.x, 4.0, ch.z), `+${cooked} meals`, 'meals');
        }
      }
      return cooked;
    },
    (cookhouseId, citizenId) => sim.serveMealToCitizen(cookhouseId, citizenId),
    (ch) => sim.getCookhouseSpeedMult(ch),
    (ch) => sim.getCookhouseCarryCapacity(ch),
    (sawmillId, workerId) => {
      const cutAmt = sim.recordSawmillCut(sawmillId, workerId);
      if (cutAmt > 0) {
        sawmillActors.get(sawmillId)?.triggerCompletionPulse();
        const sm = sim.sawmills.find((s) => s.id === sawmillId);
        if (sm) {
          spawnWorldPopup(new THREE.Vector3(sm.x, 3.9, sm.z), `+${cutAmt} wood`, 'wood');
        }
      }
      return cutAmt;
    },
    (sm) => sim.getSawmillSpeedMult(sm),
    (sawmillId, maxAmount) => sim.collectWoodFromSawmill(sawmillId, maxAmount),
    (carpentryId, amount) => sim.depositWoodToCarpentry(carpentryId, amount),
    (carpentryId) => {
      const res = sim.completeCarpentryCraft(carpentryId);
      if (res.goods > 0) {
        carpentryActors.get(carpentryId)?.triggerCompletionPulse();
        const cp = sim.carpentries.find((c) => c.id === carpentryId);
        if (cp) {
          spawnWorldPopup(
            new THREE.Vector3(cp.x, 4.0, cp.z),
            `+${res.goods} furniture · +${res.fuel} fuel`,
            'meals'
          );
        }
      }
      return res;
    },
    (cp) => sim.getCarpentrySpeedMult(cp),
    (carpentryId, maxAmount) => sim.collectFurnitureFromCarpentry(carpentryId, maxAmount),
    (exportId, amount) => sim.depositFurnitureToExport(exportId, amount),
    (exportId) => {
      const packedKind = sim.packExportBox(exportId);
      if (packedKind) {
        exportActors.get(exportId)?.triggerCompletionPulse();
        const eh = sim.exportHouses.find((e) => e.id === exportId);
        if (eh) {
          spawnWorldPopup(
            new THREE.Vector3(eh.x, 4.0, eh.z),
            packedKind === 'coal'
              ? `Coal drum ${eh.packedBoxes}/${eh.maxBoxes}`
              : packedKind === 'crops'
              ? `Crop crate ${eh.packedBoxes}/${eh.maxBoxes}`
              : packedKind === 'meat'
              ? `Meat barrel ${eh.packedBoxes}/${eh.maxBoxes}`
              : packedKind === 'lumber'
              ? `Lumber pack ${eh.packedBoxes}/${eh.maxBoxes}`
              : `Furniture box ${eh.packedBoxes}/${eh.maxBoxes}`,
            packedKind === 'coal' ? 'coal' : packedKind === 'crops' ? 'heal' : 'gold'
          );
        }
      }
      return packedKind;
    },
    (eh) => sim.getExportPackSpeedMult(eh),
    (sawmillId, logs) => sim.depositRawLogToSawmill(sawmillId, logs),
    sim.hospitals,
    hospitalActors,
    (hospitalId, citizenId, dtArg) => {
      const cured = sim.treatPatientInHospital(hospitalId, citizenId, dtArg);
      if (cured) {
        hospitalActors.get(hospitalId)?.triggerCompletionPulse();
        const h = sim.hospitals.find((e) => e.id === hospitalId);
        if (h) spawnWorldPopup(new THREE.Vector3(h.x, 4.6, h.z), '+1 cured', 'heal');
      }
      return cured;
    },
    (hospitalId) => {
      const brewed = sim.brewMedicineBatch(hospitalId);
      if (brewed > 0) {
        hospitalActors.get(hospitalId)?.triggerCompletionPulse();
      }
      return brewed;
    },
    sim.coalMines,
    coalMineActors,
    (mineId) => {
      const mined = sim.recordCoalMineExtraction(mineId);
      if (mined > 0) {
        coalMineActors.get(mineId)?.triggerCompletionPulse();
        const cm = sim.coalMines.find((e) => e.id === mineId);
        if (cm) spawnWorldPopup(new THREE.Vector3(cm.x, 4.1, cm.z), `+${mined} raw coal`, 'coal');
      }
      return mined;
    },
    sim.coalRefineries,
    coalRefineryActors,
    (mineId, maxAmt) => sim.collectRawCoalFromMine(mineId, maxAmt),
    (refId, amt) => sim.depositRawCoalToRefinery(refId, amt),
    (refId) => {
      const ref = sim.completeCoalRefining(refId);
      if (ref > 0) {
        coalRefineryActors.get(refId)?.triggerCompletionPulse();
        const cr = sim.coalRefineries.find((e) => e.id === refId);
        if (cr) spawnWorldPopup(new THREE.Vector3(cr.x, 4.3, cr.z), `+${ref} briquettes`, 'gold');
      }
      return ref;
    },
    (maxAmt) => sim.collectCoalForExport(maxAmt),
    (exportId, amt) => sim.depositCoalToExport(exportId, amt),
    sim.armyCamps,
    armyCampActors,
    (campId) => {
      sim.recordArmyDrill(campId);
      armyCampActors.get(campId)?.triggerCompletionPulse();
    },
    sim.prisons,
    prisonActors,
    sim.greenhouses,
    greenhouseActors,
    (ghId) => {
      const harvested = sim.recordGreenhouseHarvest(ghId);
      if (harvested > 0) {
        greenhouseActors.get(ghId)?.triggerCompletionPulse();
        const gh = sim.greenhouses.find((e) => e.id === ghId);
        if (gh) spawnWorldPopup(new THREE.Vector3(gh.x, 4.4, gh.z), `+${harvested} crops`, 'heal');
      }
      return harvested;
    },
    (maxAmt) => sim.collectCropsForExport(maxAmt),
    (exportId, amt) => sim.depositCropsToExport(exportId, amt),
    (maxAmt) => sim.collectMeatForExport(maxAmt),
    (exportId, amt) => sim.depositMeatToExport(exportId, amt),
    (maxAmt) => sim.collectLumberForExport(maxAmt),
    (exportId, amt) => sim.depositLumberToExport(exportId, amt)
  );

  // Update Zoom-Out Building Icon Labels (cleanly auto-hides when zoomed close!)
  updateBuildingLabels();

  // Smooth WASD / Arrow-Key camera panning (camera-relative, clamped inside crater!)
  if (pressedMoveKeys.size > 0) {
    camera.getWorldDirection(panForward);
    panForward.y = 0;
    panForward.normalize();
    panRight.crossVectors(panForward, camera.up).normalize();
    panDelta.set(0, 0, 0);
    if (pressedMoveKeys.has('w') || pressedMoveKeys.has('arrowup')) panDelta.add(panForward);
    if (pressedMoveKeys.has('s') || pressedMoveKeys.has('arrowdown')) panDelta.sub(panForward);
    if (pressedMoveKeys.has('d') || pressedMoveKeys.has('arrowright')) panDelta.add(panRight);
    if (pressedMoveKeys.has('a') || pressedMoveKeys.has('arrowleft')) panDelta.sub(panRight);
    if (panDelta.lengthSq() > 0) {
      const panSpeed = (16 + camera.position.y * 0.42) * dt;
      panDelta.normalize().multiplyScalar(panSpeed);
      controls.target.add(panDelta);
      camera.position.add(panDelta);
      // Keep camera target inside the crater bowl
      const tr = Math.hypot(controls.target.x, controls.target.z);
      if (tr > 68) {
        const clampScale = 68 / tr;
        const clampedX = controls.target.x * clampScale;
        const clampedZ = controls.target.z * clampScale;
        camera.position.x += clampedX - controls.target.x;
        camera.position.z += clampedZ - controls.target.z;
        controls.target.x = clampedX;
        controls.target.z = clampedZ;
      }
    }
  }

  // Silky frame-rate-independent exponential camera focus glide
  if (camAnimTargetPos && camAnimLookTarget) {
    const alpha = 1 - Math.exp(-6.2 * dt);
    camera.position.lerp(camAnimTargetPos, alpha);
    controls.target.lerp(camAnimLookTarget, alpha);
    if (
      camera.position.distanceTo(camAnimTargetPos) < 0.08 &&
      controls.target.distanceTo(camAnimLookTarget) < 0.08
    ) {
      camAnimTargetPos = null;
      camAnimLookTarget = null;
    }
  }

  controls.update();

  // Keep touch & mouse panning strictly inside the crater bowl & above ground!
  const targetR = Math.hypot(controls.target.x, controls.target.z);
  if (targetR > 68) {
    const clampScale = 68 / targetR;
    const clampedX = controls.target.x * clampScale;
    const clampedZ = controls.target.z * clampScale;
    camera.position.x += clampedX - controls.target.x;
    camera.position.z += clampedZ - controls.target.z;
    controls.target.x = clampedX;
    controls.target.z = clampedZ;
  }
  if (controls.target.y < 0.6 || controls.target.y > 4.2) {
    const clampedY = THREE.MathUtils.clamp(controls.target.y, 0.6, 4.2);
    camera.position.y += clampedY - controls.target.y;
    controls.target.y = clampedY;
  }
  renderer.render(scene, camera);

  hudAccum += dt;
  if (hudAccum >= 0.22) {
    hudAccum = 0;
    updateHUD();
  }
}

updateHUD();
animate();
