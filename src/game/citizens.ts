import * as THREE from 'three';
import {
  CarpentryData,
  ArmyCampData,
  CitizenRecord,
  CoalMineData,
  CoalRefineryData,
  CookhouseData,
  CustomRoadSegment,
  DormData,
  ExportHouseData,
  GreenhouseData,
  HospitalData,
  HunterLodgeData,
  PrisonData,
  SawmillData,
  SchedulePhase,
  WeatherType
} from './types';
import { getTerrainHeight, ResourceNode } from './environment';
import { DormActor } from './buildings';
import { HunterLodgeActor } from './hunters';
import { CookhouseActor, getCookhouseDiningSeat, getCookhouseWorkSlot } from './cookhouse';
import {
  CarpentryActor,
  getCarpentryWorkSlot,
  getSawmillWorkSlot,
  SawmillActor
} from './workshops';
import { EXPORT_WORK_SLOTS, ExportHouseActor } from './exportHouse';
import { HOSPITAL_DOCTOR_SLOTS, HOSPITAL_WARD_BEDS, HospitalActor } from './hospital';
import {
  COAL_MINE_WORK_SLOTS,
  COAL_REFINERY_WORK_SLOTS,
  CoalMineActor,
  CoalRefineryActor
} from './coalIndustry';
import { ARMY_CAMP_WORK_SLOTS, ArmyCampActor } from './armyCamp';
import { PRISON_GUARD_SLOTS, PrisonActor } from './prison';
import { GREENHOUSE_WORK_SLOTS, GreenhouseActor } from './greenhouse';
import { getCookhouseSizeSpec } from './simulation';
import { WildlifeManager } from './wildlife';

type CitizenState =
  | 'to_work'
  | 'working'
  | 'hauling_furnace'
  | 'warming_furnace'
  | 'returning_home'
  | 'inside_resting'
  | 'inside_sleeping'
  | 'to_lodge_gear'
  | 'gearing_indoor'
  | 'tracking_prey'
  | 'hunting_prey'
  | 'hauling_game'
  | 'butchering_indoor'
  | 'to_cookhouse_work'
  | 'to_lodge_collect_meat'
  | 'hauling_meat_kitchen'
  | 'cooking_indoor'
  | 'serving_indoor'
  | 'to_dining_hall'
  | 'dining_indoor'
  | 'to_forest_logs'
  | 'chopping_forest_logs'
  | 'hauling_logs_mill'
  | 'sawing_indoor'
  | 'to_carpentry_work'
  | 'to_sawmill_collect_wood'
  | 'hauling_wood_carpentry'
  | 'crafting_indoor'
  | 'to_export_work'
  | 'to_carpentry_collect_furniture'
  | 'hauling_furniture_export'
  | 'packing_indoor'
  | 'to_hospital_patient'
  | 'hospital_patient'
  | 'to_hospital_work'
  | 'hospital_doctor_indoor'
  | 'to_coal_mine_work'
  | 'mining_indoor'
  | 'to_refinery_work'
  | 'refining_indoor'
  | 'to_army_camp_work'
  | 'army_drill_indoor'
  | 'army_guard_outdoor'
  | 'army_patrol_mounted'
  | 'to_prison_work'
  | 'prison_patrol_indoor'
  | 'to_greenhouse_work'
  | 'farming_indoor';

interface CitizenAgent {
  id: number;
  mesh: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftBoot: THREE.Mesh;
  rightBoot: THREE.Mesh;
  tuckedQuilt: THREE.Mesh;
  sleepSprite: THREE.Sprite;
  coalCarryMesh: THREE.Mesh;
  woodCarryMesh: THREE.Group;
  gameCarryMesh: THREE.Group;
  furnitureCarryMesh: THREE.Group;
  spearMesh: THREE.Group;
  cleaverMesh: THREE.Group;
  chefHatMesh: THREE.Group;
  apronMesh: THREE.Mesh;
  craftApronMesh: THREE.Mesh;
  merchantApronMesh: THREE.Mesh;
  doctorCoatMesh: THREE.Group;
  soldierArmorMesh: THREE.Group;
  wardenCoatMesh: THREE.Group;
  farmerApronMesh: THREE.Group;
  ladleMesh: THREE.Group;
  axeMesh: THREE.Group;
  malletMesh: THREE.Group;
  lanternMesh: THREE.Mesh;
  selectionRing: THREE.Mesh;
  carryingKind: 'coal' | 'wood' | 'game' | 'furniture' | null;
  carriedMeatAmount: number;
  carriedWoodAmount: number;
  carriedFurnitureAmount: number;
  targetAnimalId: number | null;
  targetLodgeId: string | null;
  targetCookhouseId: string | null;
  targetSawmillId: string | null;
  targetCarpentryId: string | null;
  targetResourceId: string | null;
  targetHospitalId: string | null;
  mealEatenThisPeriod: boolean;
  lastMealPhase: SchedulePhase;
  indoorLocalX: number;
  indoorLocalZ: number;
  indoorRotY: number;
  armySlotIdx: number;
  armyStationTimer: number;
  prisonSlotIdx: number;
  prisonStationTimer: number;
  farmerSlotIdx: number;
  farmerStationTimer: number;
  x: number;
  z: number;
  facingY: number;
  waypoints: Array<{ x: number; z: number }>;
  state: CitizenState;
  waitTimer: number;
  wakeDelay: number;
  speed: number;
  walkPhase: number;
}

// Dedicated paved road + sidewalk network geometry (matches environment.ts!)
const RING_INNER = 8.4;
const RING_MID = 24.8;
const RING_OUTER = 40.4;
const SIDEWALK_OFFSET = 1.56; // Center of the 0.82m raised concrete sidewalk outside the asphalt lanes!
const AVENUE_ANGLES = [
  Math.PI * 0.25,
  Math.PI * 0.75,
  Math.PI * 1.25,
  Math.PI * 1.75
];

function wrapAngleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function smoothAngle(current: number, target: number, alpha: number): number {
  return current + wrapAngleDelta(current, target) * alpha;
}

function getNearestRingRadius(r: number): number {
  if (r < 21.2) return RING_INNER;
  if (r < 36.6) return RING_MID;
  return RING_OUTER;
}

function pushArcWaypoints(
  pts: Array<{ x: number; z: number }>,
  ringR: number,
  fromA: number,
  toA: number
): void {
  const delta = wrapAngleDelta(fromA, toA);
  const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.22));
  for (let i = 1; i <= steps; i++) {
    const a = fromA + (delta * i) / steps;
    pts.push({ x: Math.cos(a) * ringR, z: Math.sin(a) * ringR });
  }
}

/**
 * Projects a point onto a custom road segment and returns the closest point on
 * the road's raised concrete SIDEWALK (never in the asphalt car lanes!).
 */
function projectToRoadSidewalk(
  px: number,
  pz: number,
  rd: CustomRoadSegment
): { x: number; z: number; t: number; dist: number; side: number } {
  const dx = rd.x2 - rd.x1;
  const dz = rd.z2 - rd.z1;
  const lenSq = dx * dx + dz * dz;
  const len = Math.sqrt(lenSq) || 1;
  const t = lenSq > 0.001 ? Math.max(0, Math.min(1, ((px - rd.x1) * dx + (pz - rd.z1) * dz) / lenSq)) : 0;
  const cx = rd.x1 + dx * t;
  const cz = rd.z1 + dz * t;
  // Unit perpendicular vector pointing to the side of the road closest to (px, pz)
  const nx = -dz / len;
  const nz = dx / len;
  const sideDot = (px - cx) * nx + (pz - cz) * nz;
  const side = sideDot >= 0 ? 1 : -1;
  const swOffset = 1.72; // Center of the 0.95m raised concrete sidewalk outside 2.60m asphalt
  const sx = cx + nx * side * swOffset;
  const sz = cz + nz * side * swOffset;
  return { x: sx, z: sz, t, dist: Math.hypot(px - cx, pz - cz), side };
}

/**
 * Computes a clean, collision-free pedestrian path along the player's drawn
 * custom road concrete SIDEWALKS (using lightweight Dijkstra on the road graph),
 * falling back smoothly around the City Center Plaza when no road links two points.
 */
function buildDedicatedRoadPath(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  customRoads: CustomRoadSegment[] = []
): Array<{ x: number; z: number }> {
  const directDist = Math.hypot(toX - fromX, toZ - fromZ);
  if (directDist < 6.0) {
    return [{ x: toX, z: toZ }];
  }

  // If the player has built custom roads, route pedestrians along the concrete sidewalks!
  if (customRoads.length > 0) {
    let bestStartIdx = -1;
    let bestStartProj: ReturnType<typeof projectToRoadSidewalk> | null = null;
    let bestEndIdx = -1;
    let bestEndProj: ReturnType<typeof projectToRoadSidewalk> | null = null;

    for (let i = 0; i < customRoads.length; i++) {
      const sp = projectToRoadSidewalk(fromX, fromZ, customRoads[i]);
      if (!bestStartProj || sp.dist < bestStartProj.dist) {
        bestStartProj = sp;
        bestStartIdx = i;
      }
      const ep = projectToRoadSidewalk(toX, toZ, customRoads[i]);
      if (!bestEndProj || ep.dist < bestEndProj.dist) {
        bestEndProj = ep;
        bestEndIdx = i;
      }
    }

    if (bestStartProj && bestEndProj && bestStartProj.dist < 16 && bestEndProj.dist < 16) {
      // Same road segment: walk directly along its sidewalk!
      if (bestStartIdx === bestEndIdx) {
        const pts: Array<{ x: number; z: number }> = [];
        if (Math.hypot(fromX - bestStartProj.x, fromZ - bestStartProj.z) > 0.6) {
          pts.push({ x: bestStartProj.x, z: bestStartProj.z });
        }
        pts.push({ x: bestEndProj.x, z: bestEndProj.z });
        pts.push({ x: toX, z: toZ });
        return pts;
      }

      // Build lightweight node graph from road endpoints (merging nodes within 1.8m)
      const nodes: Array<{ x: number; z: number }> = [];
      const adj: Array<Array<{ to: number; cost: number }>> = [];
      const getOrAddNode = (x: number, z: number): number => {
        for (let i = 0; i < nodes.length; i++) {
          if (Math.hypot(nodes[i].x - x, nodes[i].z - z) < 1.8) return i;
        }
        const id = nodes.length;
        nodes.push({ x, z });
        adj.push([]);
        return id;
      };
      const addEdge = (a: number, b: number) => {
        if (a === b) return;
        const cost = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
        adj[a].push({ to: b, cost });
        adj[b].push({ to: a, cost });
      };

      const segEndpoints: Array<[number, number]> = [];
      for (const rd of customRoads) {
        const a = getOrAddNode(rd.x1, rd.z1);
        const b = getOrAddNode(rd.x2, rd.z2);
        segEndpoints.push([a, b]);
        addEdge(a, b);
      }

      // Also connect T-junctions where an endpoint touches the middle of another road
      for (let i = 0; i < nodes.length; i++) {
        for (let r = 0; r < customRoads.length; r++) {
          const [a, b] = segEndpoints[r];
          if (i === a || i === b) continue;
          const p = projectToRoadSidewalk(nodes[i].x, nodes[i].z, customRoads[r]);
          if (p.dist < 2.2) {
            addEdge(i, a);
            addEdge(i, b);
          }
        }
      }

      const startNode = nodes.length;
      nodes.push({ x: bestStartProj.x, z: bestStartProj.z });
      adj.push([]);
      addEdge(startNode, segEndpoints[bestStartIdx][0]);
      addEdge(startNode, segEndpoints[bestStartIdx][1]);

      const endNode = nodes.length;
      nodes.push({ x: bestEndProj.x, z: bestEndProj.z });
      adj.push([]);
      addEdge(endNode, segEndpoints[bestEndIdx][0]);
      addEdge(endNode, segEndpoints[bestEndIdx][1]);

      // Run Dijkstra from startNode -> endNode
      const dist = new Array(nodes.length).fill(Infinity);
      const prev = new Array(nodes.length).fill(-1);
      const visited = new Array(nodes.length).fill(false);
      dist[startNode] = 0;

      for (let iter = 0; iter < nodes.length; iter++) {
        let u = -1;
        let bestD = Infinity;
        for (let i = 0; i < nodes.length; i++) {
          if (!visited[i] && dist[i] < bestD) {
            bestD = dist[i];
            u = i;
          }
        }
        if (u === -1 || u === endNode) break;
        visited[u] = true;
        for (const e of adj[u]) {
          const nd = dist[u] + e.cost;
          if (nd < dist[e.to]) {
            dist[e.to] = nd;
            prev[e.to] = u;
          }
        }
      }

      if (dist[endNode] < Infinity && dist[endNode] < directDist * 2.8 + 18) {
        const chain: number[] = [];
        for (let cur = endNode; cur !== -1; cur = prev[cur]) {
          chain.push(cur);
        }
        chain.reverse();
        const pts: Array<{ x: number; z: number }> = [];
        for (let i = 0; i < chain.length; i++) {
          const n = nodes[chain[i]];
          // Offset intermediate road center nodes slightly onto the right-hand sidewalk
          if (i > 0 && i < chain.length - 1) {
            const pPrev = nodes[chain[i - 1]];
            const pNext = nodes[chain[i + 1]];
            const vx = pNext.x - pPrev.x;
            const vz = pNext.z - pPrev.z;
            const vl = Math.hypot(vx, vz) || 1;
            pts.push({ x: n.x + (-vz / vl) * 1.65, z: n.z + (vx / vl) * 1.65 });
          } else {
            pts.push({ x: n.x, z: n.z });
          }
        }
        pts.push({ x: toX, z: toZ });
        return pts;
      }
    }
  }

  // Fallback when no connected road exists: skirt around City Center Plaza (r = 8.4) cleanly
  const pts: Array<{ x: number; z: number }> = [];
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, (-fromX * dx - fromZ * dz) / lenSq));
  const closestX = fromX + dx * t;
  const closestZ = fromZ + dz * t;
  if (Math.hypot(closestX, closestZ) < 8.4) {
    const startA = Math.atan2(fromZ, fromX);
    const endA = Math.atan2(toZ, toX);
    pushArcWaypoints(pts, 8.8, startA, endA);
  }
  pts.push({ x: toX, z: toZ });
  return pts;
}

const MINER_COATS = [0x385873, 0x475c78, 0x2f5e64, 0x4b536b];
const CUTTER_COATS = [0x3b6352, 0x8f4938, 0x7d653d, 0x6b475f];

// Up to 10 spacious non-overlapping awake indoor spots inside the expanded 6.2 × 4.6 Dorm!
const AWAKE_INDOOR_SLOTS: Array<{ x: number; z: number; rotY: number }> = [
  { x: 1.52, z: -0.68, rotY: Math.atan2(2.15 - 1.52, -1.42 - -0.68) }, // warming by stove
  { x: 0.42, z: 0.48, rotY: Math.PI / 2 }, // dining at table left
  { x: 2.15, z: -0.32, rotY: Math.PI }, // stove front-right
  { x: 2.02, z: 0.56, rotY: -Math.PI / 2 }, // dining at table right
  { x: -0.35, z: -0.82, rotY: 1.25 }, // beside Bay A & hearth
  { x: 0.25, z: 1.25, rotY: 0.45 }, // center carpet
  { x: 0.72, z: -1.18, rotY: 0.85 }, // back hearth area
  { x: -0.42, z: 0.96, rotY: 1.0 }, // beside Bay B
  { x: -0.22, z: 0.12, rotY: 1.5 }, // center aisle
  { x: 1.18, z: 1.38, rotY: 3.0 } // near front table
];

/**
 * Maps every citizen slot (0..7) 1-to-1 to a real physical bed/bunk inside
 * the Dormitory House — ZERO citizens ever sleep on the ground!
 */
function getDormSleepSlot(
  slotIndex: number,
  bedLevel: number
): { x: number; y: number; z: number; rotY: number } {
  const maxSlots = bedLevel === 1 ? 4 : bedLevel === 2 ? 6 : 8;
  const s = Math.min(slotIndex, maxSlots - 1);
  if (s === 0) return { x: -2.02, y: 0.95, z: -1.46, rotY: -Math.PI / 2 };
  if (s === 1) return { x: -2.02, y: 0.95, z: -0.78, rotY: -Math.PI / 2 };
  if (s === 2) return { x: -2.02, y: 0.95, z: 0.74, rotY: -Math.PI / 2 };
  if (s === 3) return { x: -2.02, y: 0.95, z: 1.42, rotY: -Math.PI / 2 };
  if (s === 4) return { x: -2.02, y: 1.77, z: -1.46, rotY: -Math.PI / 2 };
  if (s === 5) return { x: -2.02, y: 1.77, z: -0.78, rotY: -Math.PI / 2 };
  if (s === 6) return { x: -2.02, y: 1.77, z: 0.74, rotY: -Math.PI / 2 };
  return { x: -2.02, y: 1.77, z: 1.42, rotY: -Math.PI / 2 };
}

function createSleepZTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.font = '600 32px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d8eeff';
  ctx.shadowColor = 'rgba(80, 160, 230, 0.85)';
  ctx.shadowBlur = 8;
  ctx.fillText('Z', 32, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CitizenManager {
  readonly group = new THREE.Group();
  private readonly agents = new Map<number, CitizenAgent>();
  private readonly coalMat = new THREE.MeshStandardMaterial({
    color: 0x1c2128,
    roughness: 0.48,
    metalness: 0.35,
    flatShading: true
  });
  private readonly woodLogMat = new THREE.MeshStandardMaterial({
    color: 0x9b6e44,
    roughness: 0.88
  });
  private readonly lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd58c,
    emissive: 0xff9a36,
    emissiveIntensity: 2.2
  });
  private readonly chefWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf0ece2,
    roughness: 0.85
  });
  private readonly leatherApronMat = new THREE.MeshStandardMaterial({
    color: 0x6e4429,
    roughness: 0.88
  });
  private readonly merchantApronMat = new THREE.MeshStandardMaterial({
    color: 0x2f6b70,
    roughness: 0.86
  });
  private readonly furnitureOakMat = new THREE.MeshStandardMaterial({
    color: 0xc9985a,
    roughness: 0.78
  });
  private readonly furMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.95 });
  private readonly bootMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.9 });
  private readonly skinMat = new THREE.MeshStandardMaterial({ color: 0xe3baa0, roughness: 0.78 });
  private readonly beltMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.85 });
  private readonly packMinerMat = new THREE.MeshStandardMaterial({ color: 0x383d45, roughness: 0.9 });
  private readonly packCutterMat = new THREE.MeshStandardMaterial({ color: 0x6f5137, roughness: 0.9 });
  private readonly carcassMat = new THREE.MeshStandardMaterial({ color: 0x874336, roughness: 0.82 });
  private readonly twineMat = new THREE.MeshStandardMaterial({ color: 0xd4c39c, roughness: 0.9 });
  private readonly steelMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd6,
    roughness: 0.28,
    metalness: 0.85
  });
  private readonly selectionRingMat = new THREE.MeshBasicMaterial({
    color: 0xe6a14c,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92
  });
  private readonly minerCoatMats = MINER_COATS.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88 })
  );
  private readonly cutterCoatMats = CUTTER_COATS.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88 })
  );
  private readonly sleepZTex = createSleepZTexture();
  private readonly tmpVec = new THREE.Vector3();
  private selectedCitizenId: number | null = null;
  private activeCustomRoads: CustomRoadSegment[] = [];

  setCustomRoads(roads: CustomRoadSegment[]): void {
    this.activeCustomRoads = roads;
  }

  setSelectedCitizen(citizenId: number | null): void {
    this.selectedCitizenId = citizenId;
    for (const [id, agent] of this.agents) {
      agent.selectionRing.visible = id === citizenId;
    }
  }

  getCitizenWorldPosition(citizenId: number): THREE.Vector3 | null {
    const a = this.agents.get(citizenId);
    if (!a) return null;
    return a.mesh.position.clone();
  }

  syncWithRoster(roster: CitizenRecord[], dorms: DormData[]): void {
    const dormMap = new Map(dorms.map((d) => [d.id, d]));
    for (const rec of roster) {
      if (!this.agents.has(rec.id)) {
        const home = dormMap.get(rec.dormId) ?? dorms[0];
        if (home) {
          this.spawnCitizen(rec, home);
        }
      }
    }
  }

  private spawnCitizen(rec: CitizenRecord, dorm: DormData): void {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();

    const coatPalette = rec.role === 'coal_miner' ? this.minerCoatMats : this.cutterCoatMats;
    const coatMat = coatPalette[rec.id % coatPalette.length];

    // Distinct animated Left & Right Boots
    const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.16), this.bootMat);
    leftBoot.position.set(-0.08, 0.12, 0);
    bodyGroup.add(leftBoot);

    const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.16), this.bootMat);
    rightBoot.position.set(0.08, 0.12, 0);
    bodyGroup.add(rightBoot);

    // Parka coat torso + leather belt
    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.66, 7), coatMat);
    torso.position.y = 0.54;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.08, 8), this.beltMat);
    belt.position.y = 0.44;
    bodyGroup.add(belt);

    // Cook's white linen apron (visible only for assigned Cooks!)
    const apronMesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.08), this.chefWhiteMat);
    apronMesh.position.set(0, 0.46, 0.17);
    apronMesh.visible = false;
    bodyGroup.add(apronMesh);

    // Craftsman brown leather apron (visible for Sawyers & Carpenters!)
    const craftApronMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.44, 0.08),
      this.leatherApronMat
    );
    craftApronMesh.position.set(0, 0.45, 0.17);
    craftApronMesh.visible = false;
    bodyGroup.add(craftApronMesh);

    // Export Packer merchant-teal apron!
    const merchantApronMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.44, 0.08),
      this.merchantApronMat
    );
    merchantApronMesh.position.set(0, 0.45, 0.17);
    merchantApronMesh.visible = false;
    bodyGroup.add(merchantApronMesh);

    // Doctor's white lab coat + crimson medical cross badge!
    const doctorCoatMesh = new THREE.Group();
    const dCoat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.24), this.chefWhiteMat);
    dCoat.position.set(0, 0.48, 0.04);
    doctorCoatMesh.add(dCoat);
    const crossMat = new THREE.MeshStandardMaterial({ color: 0xd13239, roughness: 0.4 });
    const dH = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.025), crossMat);
    dH.position.set(0.06, 0.62, 0.17);
    doctorCoatMesh.add(dH);
    const dV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.025), crossMat);
    dV.position.set(0.06, 0.62, 0.17);
    doctorCoatMesh.add(dV);
    doctorCoatMesh.visible = false;
    bodyGroup.add(doctorCoatMesh);

    // Modern City Police Officer uniform: midnight-navy tactical jacket, silver badge, peaked police cap!
    const soldierArmorMesh = new THREE.Group();
    const policeJacket = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.52, 0.27),
      new THREE.MeshStandardMaterial({ color: 0x16263d, roughness: 0.52, metalness: 0.25 })
    );
    policeJacket.position.set(0, 0.54, 0.02);
    soldierArmorMesh.add(policeJacket);
    const sBelt = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.07, 0.285),
      new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.6 })
    );
    sBelt.position.set(0, 0.44, 0.02);
    soldierArmorMesh.add(sBelt);
    const pBadge = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.09, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xd8e4f0, roughness: 0.22, metalness: 0.9 })
    );
    pBadge.position.set(0.09, 0.65, 0.16);
    soldierArmorMesh.add(pBadge);
    const shoulderPatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.37, 0.06, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x2674e8, roughness: 0.4 })
    );
    shoulderPatch.position.set(0, 0.72, 0.02);
    soldierArmorMesh.add(shoulderPatch);
    const policeCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.15, 0.11, 10),
      new THREE.MeshStandardMaterial({ color: 0x16263d, roughness: 0.48 })
    );
    policeCap.position.set(0, 1.07, 0.01);
    soldierArmorMesh.add(policeCap);
    const capBrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.025, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x11151b, roughness: 0.35 })
    );
    capBrim.position.set(0, 1.03, 0.12);
    soldierArmorMesh.add(capBrim);
    const capEmblem = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xd8e4f0, roughness: 0.22, metalness: 0.9 })
    );
    capEmblem.position.set(0, 1.08, 0.16);
    soldierArmorMesh.add(capEmblem);
    // Shoulder tactical radio with glowing cyan mic LED + Modern Patrol Carbine carried at ready!
    const radioMic = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.07, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x38d8ff, emissive: 0x1cb8f0, emissiveIntensity: 1.8 })
    );
    radioMic.position.set(-0.12, 0.72, 0.15);
    soldierArmorMesh.add(radioMic);
    const carbine = new THREE.Group();
    carbine.position.set(0.18, 0.54, 0.19);
    carbine.rotation.set(0.15, -0.35, -0.18);
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.35, metalness: 0.78 });
    const cBody = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, 0.28), gunMat);
    carbine.add(cBody);
    const cBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.016, 0.26, 6),
      new THREE.MeshStandardMaterial({ color: 0xb8c4d0, roughness: 0.25, metalness: 0.85 })
    );
    cBarrel.rotation.x = Math.PI / 2;
    cBarrel.position.set(0, 0.01, 0.24);
    carbine.add(cBarrel);
    const cMag = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.055), gunMat);
    cMag.position.set(0, -0.07, 0.06);
    carbine.add(cMag);
    const cOptic = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.04, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x38a8ff, emissive: 0x1c78ff, emissiveIntensity: 1.4 })
    );
    cOptic.position.set(0, 0.055, 0.02);
    carbine.add(cOptic);
    soldierArmorMesh.add(carbine);
    soldierArmorMesh.visible = false;
    bodyGroup.add(soldierArmorMesh);

    // City Prison Warden uniform: slate-navy greatcoat, peaked cap & brass badge!
    const wardenCoatMesh = new THREE.Group();
    const wCoat = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.56, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.72, metalness: 0.2 })
    );
    wCoat.position.set(0, 0.5, 0.02);
    wardenCoatMesh.add(wCoat);
    const wBadge = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xe6b655, roughness: 0.3, metalness: 0.85 })
    );
    wBadge.position.set(0.08, 0.64, 0.16);
    wardenCoatMesh.add(wBadge);
    const wCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.16, 0.1, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e2630, roughness: 0.75 })
    );
    wCap.position.set(0, 1.07, 0.01);
    wardenCoatMesh.add(wCap);
    const wBrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.03, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x11151b, roughness: 0.6 })
    );
    wBrim.position.set(0, 1.03, 0.11);
    wardenCoatMesh.add(wBrim);
    wardenCoatMesh.visible = false;
    bodyGroup.add(wardenCoatMesh);

    // Greenhouse Farmer uniform: botanical green apron & straw garden brim!
    const farmerApronMesh = new THREE.Group();
    const fApron = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.48, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x3b7a47, roughness: 0.85 })
    );
    fApron.position.set(0, 0.46, 0.03);
    farmerApronMesh.add(fApron);
    const fHat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.24, 0.08, 10),
      new THREE.MeshStandardMaterial({ color: 0xd9b86c, roughness: 0.9 })
    );
    fHat.position.set(0, 1.07, 0);
    farmerApronMesh.add(fHat);
    farmerApronMesh.visible = false;
    bodyGroup.add(farmerApronMesh);

    // Backpack / role pouch on back
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.28, 0.14),
      rec.role === 'coal_miner' ? this.packMinerMat : this.packCutterMat
    );
    pack.position.set(0, 0.58, -0.17);
    bodyGroup.add(pack);

    // Distinct animated Left & Right Arms
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.32, 6), coatMat);
    leftArm.position.set(-0.2, 0.58, 0.05);
    bodyGroup.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.32, 6), coatMat);
    rightArm.position.set(0.2, 0.58, 0.05);
    bodyGroup.add(rightArm);

    // Fur hood collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 6, 10), this.furMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.82;
    bodyGroup.add(collar);

    // Face + Hooded head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 7), this.skinMat);
    head.position.set(0, 0.94, 0.02);
    bodyGroup.add(head);

    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.156, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62),
      coatMat
    );
    hood.position.set(0, 0.96, -0.01);
    hood.rotation.x = -0.25;
    bodyGroup.add(hood);

    // White pleated Chef Toque cap (visible only for assigned Cooks!)
    const chefHatMesh = new THREE.Group();
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.11, 8), this.chefWhiteMat);
    hatBand.position.y = 1.07;
    chefHatMesh.add(hatBand);
    const hatPuff = new THREE.Mesh(new THREE.SphereGeometry(0.165, 8, 6), this.chefWhiteMat);
    hatPuff.scale.set(1.05, 0.72, 1.05);
    hatPuff.position.y = 1.18;
    chefHatMesh.add(hatPuff);
    chefHatMesh.visible = false;
    bodyGroup.add(chefHatMesh);

    // Wooden Cooking Ladle held when cooking/serving inside Cookhouse!
    const ladleMesh = new THREE.Group();
    const lStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.44, 5), this.woodLogMat);
    ladleMesh.add(lStem);
    const lCup = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), this.woodLogMat);
    lCup.scale.set(1, 0.55, 1);
    lCup.position.set(0, 0.22, 0.02);
    ladleMesh.add(lCup);
    ladleMesh.position.set(0.22, 0.6, 0.24);
    ladleMesh.rotation.x = 1.1;
    ladleMesh.visible = false;
    bodyGroup.add(ladleMesh);

    // Woodcutter's Splitting Axe (held by Sawyers!)
    const axeMesh = new THREE.Group();
    const axeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.56, 5), this.woodLogMat);
    axeMesh.add(axeShaft);
    const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.14, 0.16), this.steelMat);
    axeBlade.position.set(0, 0.24, 0.06);
    axeMesh.add(axeBlade);
    axeMesh.position.set(0.22, 0.6, 0.22);
    axeMesh.rotation.x = 0.85;
    axeMesh.visible = false;
    bodyGroup.add(axeMesh);

    // Carpenter's Wooden Mallet (held by Carpenters!)
    const malletMesh = new THREE.Group();
    const mHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.34, 5), this.woodLogMat);
    malletMesh.add(mHandle);
    const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.09), this.beltMat);
    mHead.position.set(0, 0.17, 0);
    malletMesh.add(mHead);
    malletMesh.position.set(0.22, 0.6, 0.22);
    malletMesh.rotation.x = 0.9;
    malletMesh.visible = false;
    bodyGroup.add(malletMesh);

    // Role-specific carried loads: Coal chunk vs Stacked Timber logs
    const coalCarryMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), this.coalMat);
    coalCarryMesh.scale.set(1.2, 0.85, 1.0);
    coalCarryMesh.position.set(0, 0.56, 0.28);
    coalCarryMesh.visible = false;
    bodyGroup.add(coalCarryMesh);

    const woodCarryMesh = new THREE.Group();
    for (let l = 0; l < 3; l++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 6), this.woodLogMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, l === 2 ? 0.07 : 0, l === 2 ? 0 : l === 0 ? -0.05 : 0.05);
      woodCarryMesh.add(log);
    }
    woodCarryMesh.position.set(0, 0.55, 0.26);
    woodCarryMesh.visible = false;
    bodyGroup.add(woodCarryMesh);

    // Carried hunted game / raw meat crate bundle
    const gameCarryMesh = new THREE.Group();
    const carcassBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.56, 7),
      this.carcassMat
    );
    carcassBody.rotation.z = Math.PI / 2;
    gameCarryMesh.add(carcassBody);
    const twine = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 5, 8), this.twineMat);
    twine.rotation.y = Math.PI / 2;
    gameCarryMesh.add(twine);
    gameCarryMesh.position.set(0, 0.72, 0.24);
    gameCarryMesh.visible = false;
    bodyGroup.add(gameCarryMesh);

    // Carried Crafted Furniture Bundle (miniature oak chair/table slats carried to Export House!)
    const furnitureCarryMesh = new THREE.Group();
    const fSeat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.32), this.furnitureOakMat);
    furnitureCarryMesh.add(fSeat);
    const fBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.05), this.beltMat);
    fBack.position.set(0, 0.16, -0.13);
    furnitureCarryMesh.add(fBack);
    for (const lx of [-0.12, 0.12]) {
      const fLeg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.045), this.beltMat);
      fLeg.position.set(lx, -0.12, 0.1);
      furnitureCarryMesh.add(fLeg);
    }
    furnitureCarryMesh.position.set(0, 0.62, 0.3);
    furnitureCarryMesh.visible = false;
    bodyGroup.add(furnitureCarryMesh);

    // Hunter's Spear held at right hand when assigned to a Hunter's Lodge
    const spearMesh = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.024, 1.38, 5),
      this.woodLogMat
    );
    shaft.position.y = 0.25;
    spearMesh.add(shaft);
    const spearHead = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 4), this.steelMat);
    spearHead.position.y = 1.02;
    spearMesh.add(spearHead);
    spearMesh.position.set(0.24, 0.55, 0.1);
    spearMesh.rotation.x = 0.28;
    spearMesh.visible = false;
    bodyGroup.add(spearMesh);

    // Steel Butcher Cleaver held in right hand when visibly extracting meat inside the Hunter's Lodge!
    const cleaverMesh = new THREE.Group();
    const cHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.022, 0.16, 5),
      this.woodLogMat
    );
    cleaverMesh.add(cHandle);
    const cBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.13), this.steelMat);
    cBlade.position.set(0, 0.16, 0.04);
    cleaverMesh.add(cBlade);
    cleaverMesh.position.set(0.22, 0.62, 0.24);
    cleaverMesh.rotation.x = 0.9;
    cleaverMesh.visible = false;
    bodyGroup.add(cleaverMesh);

    // Handheld lantern (lights up at dusk/night)
    const lanternMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), this.lanternMat);
    lanternMesh.position.set(0.24, 0.46, 0.16);
    lanternMesh.visible = false;
    bodyGroup.add(lanternMesh);

    root.add(bodyGroup);

    // Cozy pulled-up quilt cover tucked neatly over the citizen while sleeping in bed!
    const tuckedQuilt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.78), coatMat);
    tuckedQuilt.position.set(0, 0.15, -0.06);
    tuckedQuilt.visible = false;
    root.add(tuckedQuilt);

    // Floating "Z" Sleep Icon
    const sleepMat = new THREE.SpriteMaterial({
      map: this.sleepZTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    const sleepSprite = new THREE.Sprite(sleepMat);
    sleepSprite.scale.setScalar(0.34);
    sleepSprite.visible = false;
    root.add(sleepSprite);

    // Ground selection ring under citizen when inspected
    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.36, 0.46, 18),
      this.selectionRingMat
    );
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.position.y = 0.06;
    selectionRing.visible = this.selectedCitizenId === rec.id;
    root.add(selectionRing);

    // Tag all citizen meshes for click-to-inspect
    root.traverse((child) => {
      if (child !== selectionRing && child !== sleepSprite) {
        child.userData = { pickType: 'citizen', citizenId: rec.id };
      }
    });

    const isNewcomer = rec.id > 4;
    const rotY = dorm.customRotY ?? Math.atan2(-dorm.x, -dorm.z);
    const doorOffset = 3.4 + (rec.slotIndex % 3) * 0.45;
    const startX = dorm.x + Math.sin(rotY) * doorOffset;
    const startZ = dorm.z + Math.cos(rotY) * doorOffset;
    root.position.set(startX, getTerrainHeight(startX, startZ), startZ);
    this.group.add(root);

    const agent: CitizenAgent = {
      id: rec.id,
      mesh: root,
      bodyGroup,
      leftArm,
      rightArm,
      leftBoot,
      rightBoot,
      tuckedQuilt,
      sleepSprite,
      coalCarryMesh,
      woodCarryMesh,
      gameCarryMesh,
      furnitureCarryMesh,
      spearMesh,
      cleaverMesh,
      chefHatMesh,
      apronMesh,
      craftApronMesh,
      merchantApronMesh,
      doctorCoatMesh,
      soldierArmorMesh,
      wardenCoatMesh,
      farmerApronMesh,
      ladleMesh,
      axeMesh,
      malletMesh,
      lanternMesh,
      selectionRing,
      carryingKind: null,
      carriedMeatAmount: 0,
      carriedWoodAmount: 0,
      carriedFurnitureAmount: 0,
      targetAnimalId: null,
      targetLodgeId: null,
      targetCookhouseId: null,
      targetSawmillId: null,
      targetCarpentryId: null,
      targetResourceId: null,
      targetHospitalId: null,
      mealEatenThisPeriod: false,
      lastMealPhase: 'morning_work',
      indoorLocalX: 0.25,
      indoorLocalZ: 2.05,
      indoorRotY: Math.PI,
      armySlotIdx: rec.id % ARMY_CAMP_WORK_SLOTS.length,
      armyStationTimer: 7.5 + (rec.id % 3) * 1.4,
      prisonSlotIdx: rec.id % PRISON_GUARD_SLOTS.length,
      prisonStationTimer: 6.8 + (rec.id % 3) * 1.2,
      farmerSlotIdx: rec.id % GREENHOUSE_WORK_SLOTS.length,
      farmerStationTimer: 5.5 + (rec.id % 3) * 1.1,
      x: startX,
      z: startZ,
      facingY: 0,
      waypoints: [],
      state: 'hauling_furnace',
      waitTimer: 0.4 + Math.random() * 0.6,
      wakeDelay: rec.slotIndex * 0.45 + Math.random() * 0.3,
      speed: 2.55 + Math.random() * 0.45,
      walkPhase: Math.random() * Math.PI * 2
    };

    this.setPathTo(
      agent,
      Math.cos(dorm.angle + 0.35) * RING_INNER,
      Math.sin(dorm.angle + 0.35) * RING_INNER
    );

    this.agents.set(rec.id, agent);
  }

  private setPathTo(c: CitizenAgent, destX: number, destZ: number): void {
    c.waypoints = buildDedicatedRoadPath(c.x, c.z, destX, destZ, this.activeCustomRoads);
  }

  /**
   * Smoothly walks a citizen indoors across the building's floorboards from
   * the doorway threshold (0.25, 2.05) to their assigned workstation or table seat!
   * Returns true once they have reached their station.
   */
  private advanceIndoorWalk(
    c: CitizenAgent,
    targetX: number,
    targetZ: number,
    targetRotY: number,
    buildingGroup: THREE.Group,
    dt: number
  ): boolean {
    const dx = targetX - c.indoorLocalX;
    const dz = targetZ - c.indoorLocalZ;
    const dist = Math.hypot(dx, dz);
    let arrived = false;

    if (dist > 0.08) {
      const step = Math.min(dist, 2.85 * Math.max(dt, 0.001));
      c.indoorLocalX += (dx / dist) * step;
      c.indoorLocalZ += (dz / dist) * step;
      const walkYaw = Math.atan2(dx, dz);
      c.indoorRotY = smoothAngle(c.indoorRotY, walkYaw, 1 - Math.exp(-12 * Math.max(dt, 0.016)));
      c.walkPhase += dt * 13.5;
      const stride = Math.sin(c.walkPhase);
      c.leftBoot.rotation.x = stride * 0.52;
      c.rightBoot.rotation.x = -stride * 0.52;
      c.leftArm.rotation.x = -stride * 0.42;
      c.rightArm.rotation.x = stride * 0.42;
      c.bodyGroup.position.set(0, Math.abs(stride) * 0.05, 0);
      c.bodyGroup.rotation.set(0, 0, stride * 0.03);
    } else {
      arrived = true;
      c.indoorLocalX = targetX;
      c.indoorLocalZ = targetZ;
      c.indoorRotY = smoothAngle(c.indoorRotY, targetRotY, 1 - Math.exp(-10 * Math.max(dt, 0.016)));
      c.leftBoot.rotation.x = THREE.MathUtils.lerp(c.leftBoot.rotation.x, 0, 1 - Math.exp(-12 * dt));
      c.rightBoot.rotation.x = THREE.MathUtils.lerp(c.rightBoot.rotation.x, 0, 1 - Math.exp(-12 * dt));
    }

    this.tmpVec.set(c.indoorLocalX, 0.51, c.indoorLocalZ).applyMatrix4(buildingGroup.matrixWorld);
    c.mesh.position.copy(this.tmpVec);
    c.mesh.rotation.set(0, buildingGroup.rotation.y + c.indoorRotY, 0);
    return arrived;
  }

  private resetIndoorDoorwayStart(c: CitizenAgent, startX = 0.22): void {
    c.indoorLocalX = startX;
    c.indoorLocalZ = 2.02;
    c.indoorRotY = Math.PI;
  }

  /**
   * Hard safety guard ensuring no outdoor NPC can ever clip through
   * the Central Furnace, any Dorm, any Hunter's Lodge, or any Cookhouse!
   */
  private resolveSolidCollisions(
    c: CitizenAgent,
    dorms: DormData[],
    hunterLodges: HunterLodgeData[],
    cookhouses: CookhouseData[],
    sawmills: SawmillData[],
    carpentries: CarpentryData[],
    exportHouses: ExportHouseData[],
    enteringBuildingId: string | null,
    hospitals: HospitalData[] = [],
    coalMines: CoalMineData[] = [],
    coalRefineries: CoalRefineryData[] = [],
    armyCamps: ArmyCampData[] = [],
    prisons: PrisonData[] = [],
    greenhouses: GreenhouseData[] = []
  ): void {
    const r = Math.hypot(c.x, c.z);
    if (r < 5.35 && r > 0.001) {
      c.x = (c.x / r) * 5.35;
      c.z = (c.z / r) * 5.35;
    }

    // Exact Oriented-Rectangle (OBB) building collision guard matching expanded modern footprints (7.20 × 5.20m + porches)
    // so NO citizen ever cuts through or clips ANY wall, corner, carport, or annex!
    const pushOutside = (id: string, bx: number, bz: number) => {
      if (id === enteringBuildingId) return;
      const dx = c.x - bx;
      const dz = c.z - bz;
      if (Math.abs(dx) > 5.2 && Math.abs(dz) > 5.2) return;
      const yaw = Math.atan2(-bx, -bz);
      const cos = Math.cos(-yaw);
      const sin = Math.sin(-yaw);
      // Transform citizen offset into building-local (lx, lz)
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const halfW = 3.92;
      const halfD = 3.18;
      if (Math.abs(lx) < halfW && Math.abs(lz) < halfD) {
        const penX = halfW - Math.abs(lx);
        const penZ = halfD - Math.abs(lz);
        let nlx = lx;
        let nlz = lz;
        if (penX < penZ) {
          nlx = lx >= 0 ? halfW : -halfW;
        } else {
          nlz = lz >= 0 ? halfD : -halfD;
        }
        const cosW = Math.cos(yaw);
        const sinW = Math.sin(yaw);
        c.x = bx + (nlx * cosW - nlz * sinW);
        c.z = bz + (nlx * sinW + nlz * cosW);
      }
    };

    for (const d of dorms) pushOutside(d.id, d.x, d.z);
    for (const l of hunterLodges) pushOutside(l.id, l.x, l.z);
    for (const ch of cookhouses) pushOutside(ch.id, ch.x, ch.z);
    for (const sm of sawmills) pushOutside(sm.id, sm.x, sm.z);
    for (const cp of carpentries) pushOutside(cp.id, cp.x, cp.z);
    for (const eh of exportHouses) pushOutside(eh.id, eh.x, eh.z);
    for (const h of hospitals) pushOutside(h.id, h.x, h.z);
    for (const cm of coalMines) pushOutside(cm.id, cm.x, cm.z);
    for (const cr of coalRefineries) pushOutside(cr.id, cr.x, cr.z);
    for (const ac of armyCamps) pushOutside(ac.id, ac.x, ac.z);
    for (const pr of prisons) pushOutside(pr.id, pr.x, pr.z);
    for (const gh of greenhouses) pushOutside(gh.id, gh.x, gh.z);
  }

  private getBuildingDoorWorldPos(b: { x: number; z: number; radius: number }): { x: number; z: number } {
    const invR = 1 / Math.max(1, b.radius);
    return {
      x: b.x - b.x * invR * 3.85,
      z: b.z - b.z * invR * 3.85
    };
  }

  private getDormDoorWorldPos(dorm: DormData): { x: number; z: number } {
    return this.getBuildingDoorWorldPos(dorm);
  }

  private pickCookhouseForDiner(
    citizenId: number,
    x: number,
    z: number,
    cookhouses: CookhouseData[],
    totalPop: number
  ): CookhouseData | null {
    if (cookhouses.length === 0) return null;
    if (cookhouses.length === 1) return cookhouses[0];
    // Spread crowds cleanly across multiple Cookhouses while favoring the nearest open hall
    let best: CookhouseData = cookhouses[citizenId % cookhouses.length];
    let bestScore = Infinity;
    for (const ch of cookhouses) {
      const cap = getCookhouseSizeSpec(totalPop, ch.upgrades.dining).seatCapacity;
      const dist = Math.hypot(ch.x - x, ch.z - z);
      const crowdPenalty = ch.insideDiners >= cap ? 40 : ch.insideDiners * 1.6;
      const score = dist + crowdPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = ch;
      }
    }
    return best;
  }

  private findBestMeatLodge(hunterLodges: HunterLodgeData[]): HunterLodgeData | null {
    let best: HunterLodgeData | null = null;
    for (const l of hunterLodges) {
      if (l.storedMeat <= 0) continue;
      if (!best || l.storedMeat > best.storedMeat) best = l;
    }
    return best;
  }

  private findBestWoodSawmill(sawmills: SawmillData[]): SawmillData | null {
    let best: SawmillData | null = null;
    for (const sm of sawmills) {
      if (sm.storedWood <= 0) continue;
      if (!best || sm.storedWood > best.storedWood) best = sm;
    }
    return best;
  }

  private findBestFurnitureCarpentry(carpentries: CarpentryData[]): CarpentryData | null {
    let best: CarpentryData | null = null;
    for (const cp of carpentries) {
      if (cp.craftedGoods <= 0) continue;
      if (!best || cp.craftedGoods > best.craftedGoods) best = cp;
    }
    return best;
  }

  private dispatchSawyerToForest(c: CitizenAgent, resourceNodes: ResourceNode[]): void {
    const woodNodes = resourceNodes.filter((n) => n.kind === 'wood');
    const pool = woodNodes.length > 0 ? woodNodes : resourceNodes;
    if (pool.length > 0) {
      const node = pool[Math.floor(Math.random() * pool.length)];
      c.targetResourceId = node.id;
      const nAngle = Math.atan2(node.z, node.x);
      const destR = Math.hypot(node.x, node.z) - 1.35;
      this.setPathTo(
        c,
        Math.cos(nAngle) * destR + (Math.random() - 0.5) * 0.6,
        Math.sin(nAngle) * destR + (Math.random() - 0.5) * 0.6
      );
      c.state = 'to_forest_logs';
    }
  }

  update(
    dt: number,
    elapsed: number,
    roster: CitizenRecord[],
    dorms: DormData[],
    dormActors: Map<string, DormActor>,
    hunterLodges: HunterLodgeData[],
    hunterActors: Map<string, HunterLodgeActor>,
    cookhouses: CookhouseData[],
    cookhouseActors: Map<string, CookhouseActor>,
    sawmills: SawmillData[],
    sawmillActors: Map<string, SawmillActor>,
    carpentries: CarpentryData[],
    carpentryActors: Map<string, CarpentryActor>,
    exportHouses: ExportHouseData[],
    exportActors: Map<string, ExportHouseActor>,
    wildlife: WildlifeManager,
    resourceNodes: ResourceNode[],
    weather: WeatherType,
    schedulePhase: SchedulePhase,
    nightFactor: number,
    onDeliver: (citizenId: number, kind: 'coal' | 'wood') => void,
    onExtractMeat: (lodgeId: string, hunterId: number) => void,
    getLodgeSpeedMult: (lodge: HunterLodgeData) => number,
    onCollectMeat: (lodgeId: string, maxAmount: number) => number,
    onDepositMeat: (cookhouseId: string, amount: number) => void,
    onCookBatch: (cookhouseId: string) => number,
    onEatMeal: (cookhouseId: string, citizenId: number) => boolean,
    getCookhouseSpeedMult: (ch: CookhouseData) => number,
    getCookhouseCarryCap: (ch: CookhouseData) => number,
    onSawmillCut: (sawmillId: string, workerId: number) => number,
    getSawmillSpeedMult: (sm: SawmillData) => number,
    onCollectWood: (sawmillId: string, maxAmount: number) => number,
    onDepositWoodCarpentry: (carpentryId: string, amount: number) => void,
    onCarpentryCraft: (carpentryId: string) => { goods: number; fuel: number },
    getCarpentrySpeedMult: (cp: CarpentryData) => number,
    onCollectFurniture: (carpentryId: string, maxAmount: number) => number,
    onDepositFurnitureExport: (exportId: string, amount: number) => void,
    onPackExportBox: (exportId: string) => 'furniture' | 'coal' | 'crops' | 'meat' | 'lumber' | boolean | null,
    getExportPackSpeedMult: (eh: ExportHouseData) => number,
    onDepositRawLog?: (sawmillId: string, logs: number) => void,
    hospitals: HospitalData[] = [],
    hospitalActors?: Map<string, HospitalActor>,
    onTreatPatient?: (hospitalId: string, citizenId: number, dt: number) => boolean,
    onBrewMedicine?: (hospitalId: string) => number,
    coalMines: CoalMineData[] = [],
    coalMineActors?: Map<string, CoalMineActor>,
    onCoalMineExtract?: (mineId: string) => number,
    coalRefineries: CoalRefineryData[] = [],
    coalRefineryActors?: Map<string, CoalRefineryActor>,
    onCollectRawCoal?: (mineId: string, maxAmount: number) => number,
    onDepositRawCoal?: (refineryId: string, amount: number) => void,
    onRefineCoal?: (refineryId: string) => number,
    onCollectCoalExport?: (maxAmount: number) => number,
    onDepositCoalExport?: (exportId: string, amount: number) => void,
    armyCamps: ArmyCampData[] = [],
    armyCampActors?: Map<string, ArmyCampActor>,
    onArmyDrill?: (campId: string) => void,
    prisons: PrisonData[] = [],
    prisonActors?: Map<string, PrisonActor>,
    greenhouses: GreenhouseData[] = [],
    greenhouseActors?: Map<string, GreenhouseActor>,
    onGreenhouseHarvest?: (ghId: string) => number,
    onCollectCropsExport?: (maxAmount: number) => number,
    onDepositCropsExport?: (exportId: string, amount: number) => void,
    onCollectMeatExport?: (maxAmount: number) => number,
    onDepositMeatExport?: (exportId: string, amount: number) => void,
    onCollectLumberExport?: (maxAmount: number) => number,
    onDepositLumberExport?: (exportId: string, amount: number) => void
  ): void {
    const dormMap = new Map(dorms.map((d) => [d.id, d]));
    const lodgeMap = new Map(hunterLodges.map((l) => [l.id, l]));
    const cookhouseMap = new Map(cookhouses.map((ch) => [ch.id, ch]));
    const sawmillMap = new Map(sawmills.map((sm) => [sm.id, sm]));
    const carpentryMap = new Map(carpentries.map((cp) => [cp.id, cp]));
    const exportMap = new Map(exportHouses.map((eh) => [eh.id, eh]));
    const hospitalMap = new Map(hospitals.map((h) => [h.id, h]));
    const coalMineMap = new Map(coalMines.map((cm) => [cm.id, cm]));
    const coalRefineryMap = new Map(coalRefineries.map((cr) => [cr.id, cr]));
    const armyCampMap = new Map(armyCamps.map((ac) => [ac.id, ac]));
    const prisonMap = new Map(prisons.map((pr) => [pr.id, pr]));
    const greenhouseMap = new Map(greenhouses.map((gh) => [gh.id, gh]));

    // Pre-count assigned workers per Sawmill & Carpentry so indoor machine slots match live building expansion!
    const sawmillAssignedCounts = new Map<string, number>();
    const carpentryAssignedCounts = new Map<string, number>();
    for (const r of roster) {
      if (r.role === 'sawyer' && r.workplaceId) {
        sawmillAssignedCounts.set(r.workplaceId, (sawmillAssignedCounts.get(r.workplaceId) ?? 0) + 1);
      } else if (r.role === 'carpenter' && r.workplaceId) {
        carpentryAssignedCounts.set(r.workplaceId, (carpentryAssignedCounts.get(r.workplaceId) ?? 0) + 1);
      }
    }

    for (const d of dorms) {
      d.insideCount = 0;
      d.sleepingCount = 0;
    }
    for (const l of hunterLodges) l.insideCount = 0;
    for (const ch of cookhouses) {
      ch.insideCooks = 0;
      ch.insideDiners = 0;
    }
    for (const sm of sawmills) sm.insideCount = 0;
    for (const cp of carpentries) cp.insideCount = 0;
    for (const eh of exportHouses) eh.insideCount = 0;
    for (const h of hospitals) {
      h.doctorsInside = 0;
      h.patientsInside = 0;
    }
    for (const cm of coalMines) cm.insideCount = 0;
    for (const cr of coalRefineries) cr.insideCount = 0;
    for (const ac of armyCamps) {
      ac.guardsInside = 0;
      ac.guardsOutside = 0;
      ac.patrolsActive = 0;
    }
    for (const pr of prisons) pr.guardsInside = 0;
    for (const gh of greenhouses) gh.insideCount = 0;

    // 24/7 BURGER KING & HOME-DINING SCHEDULE:
    // - Lunch (12:00-13:30) & Dinner (19:00-20:30): BK staff eat at Burger King; other citizens choose Burger King OR Home!
    // - Evening (20:30-21:30) & Bedtime (21:30-05:30): Regular staff & Day-Shift BK rest at Home; Night-Shift BK runs 24/7!
    // - Dawn & Work Shifts (05:30-12:00, 13:30-19:00): Day workers on duty; Night-Shift BK crew sleep at Home!
    const isMealTime = schedulePhase === 'lunch' || schedulePhase === 'dinner';
    const isNightOff = schedulePhase === 'bedtime' || schedulePhase === 'evening';
    const isBedtime = schedulePhase === 'bedtime';
    const isDayWorkPhase =
      schedulePhase === 'morning' ||
      schedulePhase === 'morning_work' ||
      schedulePhase === 'afternoon_work';

    // Track per-cookhouse serving cooks so extra cooks (2nd+) sit & dine right with everyone else!
    const servingCountByCookhouse = new Map<string, number>();

    for (const rec of roster) {
      const c = this.agents.get(rec.id);
      const home = dormMap.get(rec.dormId) ?? dorms[0];
      if (!c || !home) continue;

      // Track meal phase changes so everyone eats fresh at Lunch AND again at Dinner!
      if (c.lastMealPhase !== schedulePhase) {
        c.lastMealPhase = schedulePhase;
        if (schedulePhase === 'lunch' || schedulePhase === 'dinner') {
          c.mealEatenThisPeriod = false;
        }
      }

      const homeActor = dormActors.get(home.id);
      const assignedLodge =
        rec.role === 'hunter' && rec.workplaceId ? lodgeMap.get(rec.workplaceId) ?? null : null;
      const lodgeActor = assignedLodge ? hunterActors.get(assignedLodge.id) ?? null : null;
      const assignedCookhouse =
        rec.role === 'cook' && rec.workplaceId ? cookhouseMap.get(rec.workplaceId) ?? null : null;
      const assignedCookActor = assignedCookhouse
        ? cookhouseActors.get(assignedCookhouse.id) ?? null
        : null;
      const assignedSawmill =
        rec.role === 'sawyer' && rec.workplaceId ? sawmillMap.get(rec.workplaceId) ?? null : null;
      const assignedSawmillActor = assignedSawmill
        ? sawmillActors.get(assignedSawmill.id) ?? null
        : null;
      const assignedCarpentry =
        rec.role === 'carpenter' && rec.workplaceId
          ? carpentryMap.get(rec.workplaceId) ?? null
          : null;
      const assignedCarpentryActor = assignedCarpentry
        ? carpentryActors.get(assignedCarpentry.id) ?? null
        : null;
      const assignedExport =
        rec.role === 'exporter' && rec.workplaceId ? exportMap.get(rec.workplaceId) ?? null : null;
      const assignedExportActor = assignedExport
        ? exportActors.get(assignedExport.id) ?? null
        : null;
      const assignedHospital =
        rec.role === 'doctor' && rec.workplaceId ? hospitalMap.get(rec.workplaceId) ?? null : null;
      const assignedHospitalActor = assignedHospital
        ? hospitalActors?.get(assignedHospital.id) ?? null
        : null;
      const assignedCoalMine =
        rec.role === 'coal_factory_worker' && rec.workplaceId
          ? coalMineMap.get(rec.workplaceId) ?? null
          : null;
      const assignedCoalMineActor = assignedCoalMine
        ? coalMineActors?.get(assignedCoalMine.id) ?? null
        : null;
      const assignedRefinery =
        rec.role === 'coal_refiner' && rec.workplaceId
          ? coalRefineryMap.get(rec.workplaceId) ?? null
          : null;
      const assignedRefineryActor = assignedRefinery
        ? coalRefineryActors?.get(assignedRefinery.id) ?? null
        : null;
      const assignedArmyCamp =
        rec.role === 'soldier' && rec.workplaceId ? armyCampMap.get(rec.workplaceId) ?? null : null;
      const assignedArmyCampActor = assignedArmyCamp
        ? armyCampActors?.get(assignedArmyCamp.id) ?? null
        : null;
      const assignedPrison =
        rec.role === 'jailer' && rec.workplaceId ? prisonMap.get(rec.workplaceId) ?? null : null;
      const assignedPrisonActor = assignedPrison
        ? prisonActors?.get(assignedPrison.id) ?? null
        : null;
      const assignedGreenhouse =
        rec.role === 'farmer' && rec.workplaceId ? greenhouseMap.get(rec.workplaceId) ?? null : null;
      const assignedGreenhouseActor = assignedGreenhouse
        ? greenhouseActors?.get(assignedGreenhouse.id) ?? null
        : null;

      // Toggle role workwear
      c.chefHatMesh.visible = rec.role === 'cook';
      c.apronMesh.visible = rec.role === 'cook';
      c.craftApronMesh.visible = rec.role === 'carpenter';
      c.merchantApronMesh.visible = rec.role === 'exporter';
      c.doctorCoatMesh.visible = rec.role === 'doctor' || rec.role === 'sawyer';
      c.soldierArmorMesh.visible = rec.role === 'soldier';
      c.wardenCoatMesh.visible = rec.role === 'jailer';
      c.farmerApronMesh.visible = rec.role === 'farmer';

      // 24/7 Shift (Burger King, Hospital ER & Medical Store) & Citizen Free Dining Choice Rules:
      // - Night-Shift crew (Burger King, Hospital ER Doctors & Medical Store Pharmacists) work Evening & Bedtime (24/7!) and sleep at Home during Daytime!
      // - Day-Shift BK crew work Daytime, eat Lunch/Dinner RIGHT AT BURGER KING (never go home), and rest at Night!
      // - All other citizens choose freely between dining at Burger King or eating at Home during Lunch/Dinner!
      const isBkEmployee = rec.role === 'cook' && assignedCookhouse !== null;
      const isHospitalDoctor = rec.role === 'doctor' && assignedHospital !== null;
      const isPharmacyStaff = rec.role === 'sawyer' && assignedSawmill !== null;
      const isNightShiftWorker =
        (isBkEmployee || isHospitalDoctor || isPharmacyStaff) && rec.workShift === 'night';
      const prefersBurgerKing =
        cookhouses.length > 0 &&
        (isBkEmployee || (rec.id * 5 + (schedulePhase === 'dinner' ? 3 : 0)) % 2 === 0);

      const shouldBeIndoors = isNightShiftWorker
        ? isDayWorkPhase
        : isNightOff || (isMealTime && !prefersBurgerKing);
      const shouldSleepAtHome = isNightShiftWorker ? isDayWorkPhase : isBedtime;
      const isInDorm = c.state === 'inside_resting' || c.state === 'inside_sleeping';
      const isInLodge = c.state === 'gearing_indoor' || c.state === 'butchering_indoor';
      const isInCookhouseCook = c.state === 'cooking_indoor' || c.state === 'serving_indoor';
      const isInDiningHall = c.state === 'dining_indoor';
      const isInSawmill = c.state === 'sawing_indoor';
      const isInCarpentry = c.state === 'crafting_indoor';
      const isInExport = c.state === 'packing_indoor';
      const isInHospitalPatient = c.state === 'hospital_patient';
      const isInHospitalDoctor = c.state === 'hospital_doctor_indoor';
      const isHospitalPatientState =
        c.state === 'to_hospital_patient' || isInHospitalPatient;
      const isDoctorState =
        c.state === 'to_hospital_work' || isInHospitalDoctor;
      const isCoalMineState =
        c.state === 'to_coal_mine_work' || c.state === 'mining_indoor';
      const isRefineryState =
        c.state === 'to_refinery_work' || c.state === 'refining_indoor';
      const isArmyState =
        c.state === 'to_army_camp_work' ||
        c.state === 'army_drill_indoor' ||
        c.state === 'army_guard_outdoor' ||
        c.state === 'army_patrol_mounted';
      const isPrisonState =
        c.state === 'to_prison_work' || c.state === 'prison_patrol_indoor';
      const isGreenhouseState =
        c.state === 'to_greenhouse_work' || c.state === 'farming_indoor';

      const isHunterState =
        c.state === 'to_lodge_gear' ||
        c.state === 'gearing_indoor' ||
        c.state === 'tracking_prey' ||
        c.state === 'hunting_prey' ||
        c.state === 'hauling_game' ||
        c.state === 'butchering_indoor';

      const isCookState =
        c.state === 'to_cookhouse_work' ||
        c.state === 'to_lodge_collect_meat' ||
        c.state === 'hauling_meat_kitchen' ||
        c.state === 'cooking_indoor' ||
        c.state === 'serving_indoor';

      const isSawyerState =
        c.state === 'to_forest_logs' ||
        c.state === 'chopping_forest_logs' ||
        c.state === 'hauling_logs_mill' ||
        c.state === 'sawing_indoor';

      const isCarpentryState =
        c.state === 'to_carpentry_work' ||
        c.state === 'to_sawmill_collect_wood' ||
        c.state === 'hauling_wood_carpentry' ||
        c.state === 'crafting_indoor';

      const isExportState =
        c.state === 'to_export_work' ||
        c.state === 'to_carpentry_collect_furniture' ||
        c.state === 'hauling_furniture_export' ||
        c.state === 'packing_indoor';

      const isDiningState = c.state === 'to_dining_hall' || c.state === 'dining_indoor';

      // Helper to step cleanly outside if exiting a workplace/dining hall
      const stepOutIfIndoorWorkplace = () => {
        if (isInLodge && assignedLodge) {
          const dPos = this.getBuildingDoorWorldPos(assignedLodge);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (isInCookhouseCook && assignedCookhouse) {
          const dPos = this.getBuildingDoorWorldPos(assignedCookhouse);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (isInSawmill && assignedSawmill) {
          const dPos = this.getBuildingDoorWorldPos(assignedSawmill);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (isInCarpentry && assignedCarpentry) {
          const dPos = this.getBuildingDoorWorldPos(assignedCarpentry);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (isInExport && assignedExport) {
          const dPos = this.getBuildingDoorWorldPos(assignedExport);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if ((c.state === 'army_drill_indoor' || c.state === 'army_patrol_mounted') && assignedArmyCamp) {
          const dPos = this.getBuildingDoorWorldPos(assignedArmyCamp);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (c.state === 'mining_indoor' && assignedCoalMine) {
          const dPos = this.getBuildingDoorWorldPos(assignedCoalMine);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (c.state === 'refining_indoor' && assignedRefinery) {
          const dPos = this.getBuildingDoorWorldPos(assignedRefinery);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (c.state === 'hospital_doctor_indoor' && assignedHospital) {
          const dPos = this.getBuildingDoorWorldPos(assignedHospital);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (c.state === 'prison_patrol_indoor' && assignedPrison) {
          const dPos = this.getBuildingDoorWorldPos(assignedPrison);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (c.state === 'farming_indoor' && assignedGreenhouse) {
          const dPos = this.getBuildingDoorWorldPos(assignedGreenhouse);
          c.x = dPos.x;
          c.z = dPos.z;
        } else if (isInDiningHall) {
          const ch = c.targetCookhouseId ? cookhouseMap.get(c.targetCookhouseId) : cookhouses[0];
          if (ch) {
            const dPos = this.getBuildingDoorWorldPos(ch);
            c.x = dPos.x;
            c.z = dPos.z;
          }
        }
      };

      const dispatchByRole = () => {
        if (rec.role === 'hunter' && assignedLodge) {
          this.dispatchHunterToPrey(c, rec, assignedLodge, wildlife);
        } else if (rec.role === 'cook' && assignedCookhouse) {
          const cDoor = this.getBuildingDoorWorldPos(assignedCookhouse);
          this.setPathTo(c, cDoor.x, cDoor.z);
          c.state = 'to_cookhouse_work';
        } else if (rec.role === 'sawyer' && assignedSawmill) {
          const smDoor = this.getBuildingDoorWorldPos(assignedSawmill);
          this.setPathTo(c, smDoor.x, smDoor.z);
          c.state = 'hauling_logs_mill'; // Walk straight into Medical Store pharmacy!
        } else if (rec.role === 'carpenter' && assignedCarpentry) {
          const cpDoor = this.getBuildingDoorWorldPos(assignedCarpentry);
          this.setPathTo(c, cpDoor.x, cpDoor.z);
          c.state = 'to_carpentry_work';
        } else if (rec.role === 'exporter' && assignedExport) {
          const exDoor = this.getBuildingDoorWorldPos(assignedExport);
          this.setPathTo(c, exDoor.x, exDoor.z);
          c.state = 'to_export_work';
        } else if (rec.role === 'doctor' && assignedHospital) {
          const hDoor = this.getBuildingDoorWorldPos(assignedHospital);
          this.setPathTo(c, hDoor.x, hDoor.z);
          c.state = 'to_hospital_work';
        } else if (rec.role === 'coal_factory_worker' && assignedCoalMine) {
          const mDoor = this.getBuildingDoorWorldPos(assignedCoalMine);
          this.setPathTo(c, mDoor.x, mDoor.z);
          c.state = 'to_coal_mine_work';
        } else if (rec.role === 'coal_refiner' && assignedRefinery) {
          const rDoor = this.getBuildingDoorWorldPos(assignedRefinery);
          this.setPathTo(c, rDoor.x, rDoor.z);
          c.state = 'to_refinery_work';
        } else if (rec.role === 'soldier' && assignedArmyCamp) {
          const duty = rec.armyDuty ?? 'garrison';
          if (duty === 'patrol') {
            c.state = 'army_patrol_mounted';
          } else if (duty === 'guard') {
            c.state = 'army_guard_outdoor';
          } else {
            const aDoor = this.getBuildingDoorWorldPos(assignedArmyCamp);
            this.setPathTo(c, aDoor.x, aDoor.z);
            c.state = 'to_army_camp_work';
          }
        } else if (rec.role === 'jailer' && assignedPrison) {
          const pDoor = this.getBuildingDoorWorldPos(assignedPrison);
          this.setPathTo(c, pDoor.x, pDoor.z);
          c.state = 'to_prison_work';
        } else if (rec.role === 'farmer' && assignedGreenhouse) {
          const gDoor = this.getBuildingDoorWorldPos(assignedGreenhouse);
          this.setPathTo(c, gDoor.x, gDoor.z);
          c.state = 'to_greenhouse_work';
        } else {
          this.assignRoleWork(c, rec, resourceNodes);
        }
      };

      // --- 0a. AUTOMATIC SICK ADMISSION TO HOSPITAL (takes priority over work/meals/sleep!) ---
      if (rec.healthState === 'sick' && hospitals.length > 0 && !isHospitalPatientState) {
        const openHosp = hospitals.find((h) => h.patientsInside < h.maxBeds) ?? hospitals[0];
        if (openHosp) {
          wildlife.releaseClaim(rec.id);
          c.targetAnimalId = null;
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          c.targetHospitalId = openHosp.id;
          const hDoor = this.getBuildingDoorWorldPos(openHosp);
          this.setPathTo(c, hDoor.x, hDoor.z);
          c.state = 'to_hospital_patient';
        }
      }

      // --- 0. LIVE ROLE REASSIGNMENT HANDLERS ---
      if (!isInDorm && !shouldBeIndoors && !isDiningState && !isHospitalPatientState) {
        if (rec.role === 'doctor' && assignedHospital && !isDoctorState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'doctor' && isDoctorState) {
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'coal_factory_worker' && assignedCoalMine && !isCoalMineState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'coal_factory_worker' && isCoalMineState) {
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'coal_refiner' && assignedRefinery && !isRefineryState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'coal_refiner' && isRefineryState) {
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'soldier' && assignedArmyCamp && !isArmyState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'soldier' && isArmyState) {
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'jailer' && assignedPrison && !isPrisonState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'jailer' && isPrisonState) {
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'farmer' && assignedGreenhouse && !isGreenhouseState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'farmer' && isGreenhouseState) {
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'hunter' && assignedLodge && !isHunterState) {
          stepOutIfIndoorWorkplace();
          c.carryingKind = null;
          dispatchByRole();
        } else if (rec.role !== 'hunter' && isHunterState) {
          wildlife.releaseClaim(rec.id);
          c.targetAnimalId = null;
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'cook' && assignedCookhouse && !isCookState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'cook' && isCookState) {
          c.carryingKind = null;
          c.carriedMeatAmount = 0;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'sawyer' && assignedSawmill && !isSawyerState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'sawyer' && isSawyerState) {
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'carpenter' && assignedCarpentry && !isCarpentryState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'carpenter' && isCarpentryState) {
          c.carryingKind = null;
          c.carriedWoodAmount = 0;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role === 'exporter' && assignedExport && !isExportState) {
          wildlife.releaseClaim(rec.id);
          c.carryingKind = null;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        } else if (rec.role !== 'exporter' && isExportState) {
          c.carryingKind = null;
          c.carriedFurnitureAmount = 0;
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        }
      }

      // --- 0b. LIVE ARMY DUTY SWITCHING (Patrol / Gate Guard / Garrison Drill) ---
      if (rec.role === 'soldier' && assignedArmyCamp && !isHospitalPatientState) {
        const duty = rec.armyDuty ?? 'garrison';
        const onWrongDuty =
          (duty === 'patrol' && c.state !== 'army_patrol_mounted') ||
          (duty === 'guard' && c.state !== 'army_guard_outdoor') ||
          (duty === 'garrison' && (c.state === 'army_patrol_mounted' || c.state === 'army_guard_outdoor'));
        if (onWrongDuty && !isInDorm && !isDiningState && !shouldBeIndoors) {
          stepOutIfIndoorWorkplace();
          dispatchByRole();
        }
      }

      // --- 1. STRICT SCHEDULE TRANSITIONS (HOME TIME vs MEAL TIME vs WORK TIME) ---
      // Mounted cavalry patrols stay vigilant through night shifts; gate guards hold watch in evening!
      const isNightPatrol =
        rec.role === 'soldier' && assignedArmyCamp !== null && (rec.armyDuty ?? 'garrison') === 'patrol';
      if (shouldBeIndoors && !isNightPatrol) {
        // EVENING & BEDTIME ONLY -> go home to Dorm!
        if (!isInDorm && c.state !== 'returning_home') {
          // If hunter was carrying game or mid-butchering, preserve the meat in their Lodge!
          if ((c.state === 'hauling_game' || c.state === 'butchering_indoor') && assignedLodge) {
            onExtractMeat(assignedLodge.id, rec.id);
          }
          wildlife.releaseClaim(rec.id);
          c.targetAnimalId = null;
          stepOutIfIndoorWorkplace();
          const door = this.getDormDoorWorldPos(home);
          this.setPathTo(c, door.x, door.z);
          c.state = 'returning_home';
          c.carryingKind = null;
        } else if (isInDorm) {
          c.state = shouldSleepAtHome ? 'inside_sleeping' : 'inside_resting';
        }
      } else if (isMealTime) {
        // LUNCH & DINNER: Burger King staff eat on-site (never go home); citizens who chose Burger King dine in the booths!
        if (isInDorm) {
          const door = this.getDormDoorWorldPos(home);
          c.x = door.x;
          c.z = door.z;
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          c.tuckedQuilt.visible = false;
          c.sleepSprite.visible = false;
        }

        // For Cooks: 1 cook per Cookhouse serves at the counter; any additional cooks sit & dine at the tables too!
        let cookShouldServe = false;
        if (rec.role === 'cook' && assignedCookhouse) {
          const curServers = servingCountByCookhouse.get(assignedCookhouse.id) ?? 0;
          if (curServers < 1) {
            servingCountByCookhouse.set(assignedCookhouse.id, curServers + 1);
            cookShouldServe = true;
          }
        }

        if (cookShouldServe && assignedCookhouse) {
          if (
            c.state !== 'serving_indoor' &&
            c.state !== 'cooking_indoor' &&
            c.state !== 'to_cookhouse_work' &&
            c.state !== 'hauling_meat_kitchen'
          ) {
            const cDoor = this.getBuildingDoorWorldPos(assignedCookhouse);
            this.setPathTo(c, cDoor.x, cDoor.z);
            c.state = 'to_cookhouse_work';
          }
        } else if (!isDiningState) {
          // If hunter already hunted a caribou, store its meat in the Lodge before heading to lunch/dinner!
          if ((c.state === 'hauling_game' || c.state === 'butchering_indoor') && assignedLodge) {
            onExtractMeat(assignedLodge.id, rec.id);
          }
          wildlife.releaseClaim(rec.id);
          c.targetAnimalId = null;
          stepOutIfIndoorWorkplace();
          const targetCh =
            assignedCookhouse ??
            this.pickCookhouseForDiner(rec.id, c.x, c.z, cookhouses, roster.length);
          if (targetCh) {
            c.targetCookhouseId = targetCh.id;
            const chDoor = this.getBuildingDoorWorldPos(targetCh);
            this.setPathTo(c, chDoor.x, chDoor.z);
            c.carryingKind = null;
            c.state = 'to_dining_hall';
          }
        }
      } else {
        // WORK TIME (05:30–12:00 & 13:30–19:00): STRICTLY WORK! Nobody goes home or eats!
        if (isDiningState) {
          stepOutIfIndoorWorkplace();
          c.targetCookhouseId = null;
          dispatchByRole();
        } else if (c.state === 'returning_home') {
          // Immediately cancel walking home if Work Time has started!
          c.carryingKind = null;
          dispatchByRole();
        } else if (isInDorm) {
          c.wakeDelay -= dt;
          if (c.wakeDelay <= 0) {
            const door = this.getDormDoorWorldPos(home);
            c.x = door.x;
            c.z = door.z;
            c.bodyGroup.rotation.set(0, 0, 0);
            c.bodyGroup.position.set(0, 0, 0);
            c.tuckedQuilt.visible = false;
            c.sleepSprite.visible = false;
            dispatchByRole();
          }
        }
      }

      // --- 2a. HANDLE CITIZENS INSIDE THEIR DORM ---
      if (c.state === 'inside_resting' || c.state === 'inside_sleeping') {
        home.insideCount += 1;
        if (c.state === 'inside_sleeping') home.sleepingCount += 1;
        rec.isInside = true;
        rec.isSleeping = c.state === 'inside_sleeping';
        rec.activity = rec.isSleeping
          ? 'Sleeping at home'
          : isMealTime
          ? rec.slotIndex === 0
            ? `Cooking ${schedulePhase} in home kitchen`
            : `Eating ${schedulePhase} at home table`
          : rec.healthState === 'sick'
          ? 'Recovering indoors'
          : weather === 'blizzard'
          ? 'Sheltering from storm'
          : 'Relaxing at home';

        if (isMealTime) {
          rec.hunger = Math.min(100, rec.hunger + dt * 28);
          c.mealEatenThisPeriod = true;
        }

        const roofOpen = homeActor ? homeActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.lanternMesh.visible = false;

        if (roofOpen && homeActor) {
          const dormRotY = homeActor.group.rotation.y;
          c.leftBoot.rotation.x = 0;
          c.rightBoot.rotation.x = 0;

          if (c.state === 'inside_sleeping') {
            const slot = getDormSleepSlot(rec.slotIndex, home.interior.bed);
            this.tmpVec.set(slot.x, slot.y, slot.z).applyMatrix4(homeActor.group.matrixWorld);
            c.mesh.position.copy(this.tmpVec);
            c.mesh.rotation.set(0, dormRotY + slot.rotY, 0);

            c.bodyGroup.rotation.set(Math.PI / 2, 0, 0);
            const breathe = Math.sin(elapsed * 2.1 + c.id) * 0.015;
            c.bodyGroup.position.set(0, 0.12 + breathe, -0.45);
            c.leftArm.rotation.x = 0.15;
            c.rightArm.rotation.x = 0.15;
            c.tuckedQuilt.visible = true;
            c.tuckedQuilt.position.set(0, 0.15 + breathe, -0.06);

            c.sleepSprite.visible = true;
            const zCycle = (elapsed * 0.55 + c.id * 0.27) % 1;
            c.sleepSprite.position.set(
              Math.sin(elapsed * 2 + c.id) * 0.08,
              0.44 + zCycle * 0.52,
              0.38
            );
            (c.sleepSprite.material as THREE.SpriteMaterial).opacity =
              Math.sin(zCycle * Math.PI) * 0.92;
          } else if (isMealTime) {
            // HOME COOKING & HOME FAMILY DINING around the population-scaled dining table at (0.92, 0.42)!
            if (rec.slotIndex === 0) {
              // Resident #0 cooks hot lunch/dinner at the Home Kitchen Induction Cooktop!
              this.tmpVec.set(2.15, 0.51, 1.48).applyMatrix4(homeActor.group.matrixWorld);
              c.mesh.position.copy(this.tmpVec);
              c.mesh.rotation.set(0, dormRotY, 0);
              c.bodyGroup.rotation.set(0, 0, 0);
              c.bodyGroup.position.set(0, 0, 0);
              const stir = Math.sin(elapsed * 6.5 + c.id);
              c.rightArm.rotation.x = 0.85 + stir * 0.3;
              c.leftArm.rotation.x = 0.7;
              c.ladleMesh.visible = true;
            } else {
              // Seated cleanly in the exact Home Dining Table chairs matching buildTable()!
              const seatCount = Math.max(4, Math.min(8, home.occupants));
              const tableW = seatCount <= 4 ? 1.32 : seatCount <= 6 ? 1.68 : 2.02;
              const perSide = Math.ceil(seatCount / 2);
              const seatIdx = (rec.slotIndex - 1) % seatCount;
              const sideRow = seatIdx % 2; // 0 = north side (-Z), 1 = south side (+Z)
              const colIdx = Math.floor(seatIdx / 2) % perSide;
              const localX =
                0.92 +
                (perSide === 1 ? 0 : -tableW * 0.36 + (colIdx / (perSide - 1)) * (tableW * 0.72));
              const localZ = 0.42 + (sideRow === 0 ? -0.68 : 0.68);
              const faceRot = sideRow === 0 ? 0 : Math.PI;
              this.tmpVec.set(localX, 0.51, localZ).applyMatrix4(homeActor.group.matrixWorld);
              c.mesh.position.copy(this.tmpVec);
              c.mesh.rotation.set(0, dormRotY + faceRot, 0);
              c.bodyGroup.rotation.set(0, 0, 0);
              c.bodyGroup.position.set(0, -0.14, 0);
              const eatBob = Math.sin(elapsed * 5.2 + c.id * 1.3);
              c.rightArm.rotation.x = 0.95 + eatBob * 0.25;
              c.leftArm.rotation.x = 0.75;
            }
            c.tuckedQuilt.visible = false;
            c.sleepSprite.visible = false;
          } else {
            const slot = AWAKE_INDOOR_SLOTS[rec.slotIndex % AWAKE_INDOOR_SLOTS.length];
            this.tmpVec.set(slot.x, 0.51, slot.z).applyMatrix4(homeActor.group.matrixWorld);
            c.mesh.position.copy(this.tmpVec);
            c.mesh.rotation.set(0, dormRotY + slot.rotY, 0);

            const shivering = home.warmthBand === 'cold' || home.warmthBand === 'freezing';
            c.bodyGroup.rotation.set(0, 0, Math.sin(elapsed * 2.2 + c.id) * 0.04);
            c.bodyGroup.position.set(
              shivering ? Math.sin(elapsed * 28 + c.id) * 0.016 : 0,
              0,
              0
            );
            c.leftArm.rotation.x = 0.72 + Math.sin(elapsed * 3.5 + c.id) * 0.1;
            c.rightArm.rotation.x = 0.72 - Math.sin(elapsed * 3.5 + c.id) * 0.1;
            c.tuckedQuilt.visible = false;
            c.sleepSprite.visible = false;
          }
        }
        continue;
      }

      // --- 2b. MARKET SHOP STAFF: 4 SPECIALIZED ROLES (OUTSIDE COLLECTOR, CASHIER, CLEANER, BUTCHER/RESTOCKER!) ---
      if ((c.state === 'gearing_indoor' || c.state === 'butchering_indoor') && assignedLodge) {
        const lodgeSlotIdx = assignedLodge.insideCount;
        assignedLodge.insideCount += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        const isButchering = c.state === 'butchering_indoor';

        // Determine specialized shop duty among this Market Shop's assigned staff!
        let shopStaffRank = 0;
        for (const other of roster) {
          if (other.role === 'hunter' && other.workplaceId === assignedLodge.id) {
            if (other.id === rec.id) break;
            shopStaffRank += 1;
          }
        }
        const shopDuty: 'collector' | 'cashier' | 'cleaner' | 'restocker' =
          shopStaffRank === 1
            ? 'cashier'
            : shopStaffRank === 2
            ? 'cleaner'
            : shopStaffRank === 3
            ? 'restocker'
            : 'collector';

        const roofOpen = lodgeActor ? lodgeActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;

        let arrived = true;
        if (lodgeActor) {
          if (shopDuty === 'cashier') {
            // Staff #1: Cashier standing behind the Smart Cash Register / Checkout Counter!
            rec.activity = 'Operating cash register';
            arrived = this.advanceIndoorWalk(c, 2.18, 0.72, 0, lodgeActor.group, dt);
            if (arrived) {
              c.bodyGroup.rotation.set(0, 0, 0);
              c.bodyGroup.position.set(0, 0, 0);
              const scan = Math.sin(elapsed * 5.2 + c.id);
              c.rightArm.rotation.x = 0.85 + scan * 0.25;
              c.leftArm.rotation.x = 0.7 - scan * 0.15;
            }
          } else if (shopDuty === 'cleaner') {
            // Staff #2: Shop Cleaner smoothly sweeping all open supermarket aisles!
            rec.activity = 'Cleaning & sanitizing shop floor';
            const cleanPts: Array<[number, number, number]> = [
              [0.25, 1.35, Math.PI],
              [-0.85, 0.22, -Math.PI / 2],
              [1.25, -0.78, Math.PI / 2],
              [1.15, 0.65, 0]
            ];
            const cleanIdx = Math.floor((elapsed * 0.22 + c.id) % cleanPts.length);
            const [cx, cz, cry] = cleanPts[cleanIdx];
            arrived = this.advanceIndoorWalk(c, cx, cz, cry, lodgeActor.group, dt);
            const sweep = Math.sin(elapsed * 7.5 + c.id);
            c.rightArm.rotation.x = 0.72 + sweep * 0.35;
            c.leftArm.rotation.x = 0.68 - sweep * 0.3;
          } else if (shopDuty === 'restocker') {
            // Staff #3: Shop Butcher & Restocker — tends fresh meat display & walks into the Cold-Storage Meat Room to fetch stock!
            const cyclePhase = (elapsed * 0.12 + c.id * 0.37) % 1;
            if (cyclePhase < 0.45) {
              rec.activity = 'Tending fresh meat display counter';
              arrived = this.advanceIndoorWalk(c, -2.05, 0.46, 0, lodgeActor.group, dt);
              c.cleaverMesh.visible = arrived;
              if (arrived) {
                const chop = Math.sin(elapsed * 8.5 + c.id);
                c.rightArm.rotation.x = 0.9 + chop * 0.45;
                c.leftArm.rotation.x = 0.72;
                c.cleaverMesh.rotation.x = 0.8 + chop * 0.55;
                c.cleaverMesh.position.y = 0.62 + chop * 0.06;
              }
            } else if (cyclePhase < 0.62) {
              rec.activity = 'Walking to cold-storage meat room';
              this.advanceIndoorWalk(c, -0.92, -1.32, -Math.PI / 2, lodgeActor.group, dt);
            } else if (cyclePhase < 0.82) {
              rec.activity = 'Fetching fresh meat from cold room';
              arrived = this.advanceIndoorWalk(c, -2.02, -1.25, -Math.PI / 2, lodgeActor.group, dt);
              c.gameCarryMesh.visible = arrived;
              if (arrived) {
                c.rightArm.rotation.x = 0.9;
                c.leftArm.rotation.x = 0.9;
              }
            } else {
              rec.activity = 'Restocking meat display counter';
              c.gameCarryMesh.visible = true;
              this.advanceIndoorWalk(c, -1.12, 0.35, Math.PI, lodgeActor.group, dt);
            }
          } else {
            // Staff #0 (and #4+): Outside Meat Collector — deposits fresh meat into the Cold-Storage Room & goes back out!
            rec.activity = isButchering
              ? 'Storing fresh meat in cold room'
              : 'Preparing for meat supply run';
            const slotX = isButchering ? -2.02 + (lodgeSlotIdx % 2) * 0.36 : -0.82;
            const slotZ = isButchering ? -1.18 : -1.32;
            arrived = this.advanceIndoorWalk(c, slotX, slotZ, -Math.PI / 2, lodgeActor.group, dt);
            c.gameCarryMesh.visible = isButchering && !arrived;
            if (arrived) {
              c.bodyGroup.rotation.set(0, 0, 0);
              c.bodyGroup.position.set(0, 0, 0);
              const prep = Math.sin(elapsed * 5.0 + c.id);
              c.rightArm.rotation.x = 0.72 + prep * 0.25;
              c.leftArm.rotation.x = 0.62 - prep * 0.2;
              c.waitTimer -= dt;
            }
          }
        }

        // Only Outside Collectors leave the shop for supply runs; Cashier, Cleaner & Restocker stay working inside!
        if (shopDuty === 'collector' && arrived && c.waitTimer <= 0) {
          if (isButchering) {
            onExtractMeat(assignedLodge.id, rec.id);
          }
          const lDoor = this.getBuildingDoorWorldPos(assignedLodge);
          c.x = lDoor.x;
          c.z = lDoor.z;
          c.cleaverMesh.visible = false;
          this.dispatchHunterToPrey(c, rec, assignedLodge, wildlife);
        }
        continue;
      }

      // --- 2c. COOKS VISIBLY COOKING & SERVING INSIDE THE COOKHOUSE ---
      if ((c.state === 'cooking_indoor' || c.state === 'serving_indoor') && assignedCookhouse) {
        const cookSlotIdx = assignedCookhouse.insideCooks;
        assignedCookhouse.insideCooks += 1;
        rec.isInside = true;
        rec.isSleeping = false;

        // Automatically switch between serving counter during Lunch/Dinner and kitchen stove during work shifts!
        if (isMealTime) {
          c.state = 'serving_indoor';
          if (!c.mealEatenThisPeriod) {
            rec.hunger = Math.min(100, rec.hunger + 35);
            c.mealEatenThisPeriod = true;
          }
        } else if (c.state === 'serving_indoor') {
          c.state = 'cooking_indoor';
        }

        const isServing = c.state === 'serving_indoor';
        rec.activity = isServing
          ? 'Serving hot meals at counter'
          : assignedCookhouse.rawMeatStock >= 2
          ? 'Cooking meat stew in kitchen'
          : 'Waiting for raw meat';

        const roofOpen = assignedCookActor ? assignedCookActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedCookActor) {
          // Alternate cooks cleanly across stove, prep block & serving pass-through!
          const choreIdx = isServing ? cookSlotIdx : (cookSlotIdx + Math.floor(elapsed / 8)) % 4;
          const slot = getCookhouseWorkSlot(
            choreIdx,
            isServing,
            roster.length,
            assignedCookhouse.upgrades.dining
          );
          arrived = this.advanceIndoorWalk(c, slot.x, slot.z, slot.rotY, assignedCookActor.group, dt);
        }
        c.ladleMesh.visible = arrived;

        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          const stir = Math.sin(elapsed * (isServing ? 5.2 : 7.5) + c.id);
          c.rightArm.rotation.x = 0.85 + stir * 0.35;
          c.leftArm.rotation.x = 0.62 - stir * 0.15;
          c.ladleMesh.rotation.z = stir * 0.45;
          c.waitTimer -= dt;
        }

        if (arrived && c.waitTimer <= 0) {
          const speedMult = getCookhouseSpeedMult(assignedCookhouse);
          const mealTarget = Math.max(12, roster.length * 2);
          if (assignedCookhouse.rawMeatStock >= 2 && assignedCookhouse.cookedMeals < mealTarget) {
            onCookBatch(assignedCookhouse.id);
            c.waitTimer = Math.max(2.6, 5.2 / speedMult);
          } else if (!isMealTime && assignedCookhouse.cookedMeals < mealTarget) {
            // Only fetch more meat from Hunter's Lodge when Cookhouse needs meals — lets surplus meat accumulate cleanly in Hunter's Lodge!
            const meatLodge = this.findBestMeatLodge(hunterLodges);
            if (meatLodge) {
              const chDoor = this.getBuildingDoorWorldPos(assignedCookhouse);
              c.x = chDoor.x;
              c.z = chDoor.z;
              c.ladleMesh.visible = false;
              c.targetLodgeId = meatLodge.id;
              const lDoor = this.getBuildingDoorWorldPos(meatLodge);
              this.setPathTo(c, lDoor.x, lDoor.z);
              c.state = 'to_lodge_collect_meat';
              continue;
            }
            c.waitTimer = 2.0;
          } else {
            // Meals are stocked or currently serving Lunch/Dinner
            c.waitTimer = 2.4;
          }
        }
        continue;
      }

      // --- 2d. VILLAGERS DINING TOGETHER INSIDE THE COOKHOUSE DINING HALL ---
      if (c.state === 'dining_indoor') {
        const diningCh =
          (c.targetCookhouseId ? cookhouseMap.get(c.targetCookhouseId) : null) ?? cookhouses[0];
        if (!diningCh) {
          this.assignRoleWork(c, rec, resourceNodes);
          continue;
        }
        const dinerIdx = diningCh.insideDiners;
        diningCh.insideDiners += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        rec.activity = c.mealEatenThisPeriod
          ? schedulePhase === 'lunch'
            ? 'Finished lunch in dining hall'
            : 'Finished dinner in dining hall'
          : diningCh.cookedMeals > 0
          ? schedulePhase === 'lunch'
            ? 'Eating hot lunch'
            : 'Eating hot dinner'
          : 'Waiting for hot meal';

        const diningActor = cookhouseActors.get(diningCh.id);
        const roofOpen = diningActor ? diningActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (diningActor) {
          const seat = getCookhouseDiningSeat(dinerIdx, roster.length, diningCh.upgrades.dining);
          arrived = this.advanceIndoorWalk(c, seat.x, seat.z, seat.rotY, diningActor.group, dt);
        }

        if (arrived) {
          // Cozy seated dining posture on the wooden bench!
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, -0.14, 0);
          const eatMotion = Math.sin(elapsed * 5.2 + c.id);
          c.rightArm.rotation.x = 0.92 + eatMotion * 0.25;
          c.leftArm.rotation.x = 0.72;

          if (!c.mealEatenThisPeriod) {
            c.waitTimer -= dt;
            if (c.waitTimer <= 0) {
              if (onEatMeal(diningCh.id, rec.id)) {
                c.mealEatenThisPeriod = true;
              } else {
                // Retry soon if a cook finishes a fresh stew batch
                c.waitTimer = 1.4;
              }
            }
          }
        }
        continue;
      }

      // --- 2e. MEDICAL STORE PHARMACISTS DISPENSING MEDICINE & RESTOCKING SHELVES ---
      if (c.state === 'sawing_indoor' && assignedSawmill) {
        const millSlotIdx = assignedSawmill.insideCount;
        assignedSawmill.insideCount += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        const pharmLabels = [
          'Dispensing prescriptions at Rx counter',
          'Sorting medicine bottles on Rx shelves',
          'Restocking retail pharmacy gondolas',
          'Checking vaccines in -2°C cold vault'
        ];
        const rotIdx = (millSlotIdx + Math.floor(elapsed / 8.0)) % pharmLabels.length;
        rec.activity = pharmLabels[rotIdx];

        const roofOpen = assignedSawmillActor ? assignedSawmillActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedSawmillActor) {
          const assignedN = sawmillAssignedCounts.get(assignedSawmill.id) ?? 1;
          const slot = getSawmillWorkSlot(rotIdx, assignedN, assignedSawmill.upgrades.sawbench);
          arrived = this.advanceIndoorWalk(c, slot.x, slot.z, slot.rotY, assignedSawmillActor.group, dt);
        }

        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          const wave = Math.sin(elapsed * 5.4 + c.id);
          c.rightArm.rotation.x = 0.78 + wave * 0.3;
          c.leftArm.rotation.x = 0.65 - wave * 0.16;
          c.waitTimer -= dt;
        }

        if (arrived && c.waitTimer <= 0) {
          onSawmillCut(assignedSawmill.id, rec.id);
          c.waitTimer = 5.2;
        }
        continue;
      }

      // --- 2f. CITY BANK STAFF OPERATING TELLER WINDOWS, ACCOUNT DESKS & GOLD VAULT ---
      if (c.state === 'crafting_indoor' && assignedCarpentry) {
        const cpSlotIdx = assignedCarpentry.insideCount;
        assignedCarpentry.insideCount += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        const bankLabels = [
          'Serving customers at Teller Window 1',
          'Processing deposits at Teller Window 2',
          'Opening new citizen bank accounts',
          'Auditing gold bullion in Steel Vault'
        ];
        const rotIdx = (cpSlotIdx + Math.floor(elapsed / 8.0)) % bankLabels.length;
        rec.activity = bankLabels[rotIdx];

        const roofOpen = assignedCarpentryActor ? assignedCarpentryActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedCarpentryActor) {
          const assignedN = carpentryAssignedCounts.get(assignedCarpentry.id) ?? 1;
          const slot = getCarpentryWorkSlot(rotIdx, assignedN, assignedCarpentry.upgrades.bench);
          arrived = this.advanceIndoorWalk(c, slot.x, slot.z, slot.rotY, assignedCarpentryActor.group, dt);
        }

        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          const tap = Math.sin(elapsed * 4.8 + c.id);
          c.rightArm.rotation.x = 0.72 + tap * 0.22;
          c.leftArm.rotation.x = 0.68 - tap * 0.14;
          c.waitTimer -= dt;
        }

        if (arrived && c.waitTimer <= 0) {
          onCarpentryCraft(assignedCarpentry.id);
          c.waitTimer = 6.0;
        }
        continue;
      }

      // --- 2g. EXPORT PACKERS BOXING TABLES & CHAIRS INSIDE THE EXPORT HOUSE ---
      if (c.state === 'packing_indoor' && assignedExport) {
        const exSlotIdx = assignedExport.insideCount;
        assignedExport.insideCount += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        rec.activity =
          assignedExport.packedBoxes >= assignedExport.maxBoxes
            ? 'Shipment ready · awaiting export'
            : assignedExport.unpackedCoal >= 3 && assignedExport.unpackedFurniture < 2
            ? 'Packing coal briquettes into drums'
            : assignedExport.unpackedFurniture >= 2
            ? 'Packing chairs & tables into crates'
            : 'Collecting furniture & coal';

        const roofOpen = assignedExportActor ? assignedExportActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedExportActor) {
          const slot = EXPORT_WORK_SLOTS[exSlotIdx % EXPORT_WORK_SLOTS.length];
          arrived = this.advanceIndoorWalk(c, slot.x, slot.z, slot.rotY, assignedExportActor.group, dt);
        }
        c.malletMesh.visible = arrived && assignedExport.packedBoxes < assignedExport.maxBoxes;

        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          const packAnim = Math.sin(elapsed * 8.2 + c.id);
          c.rightArm.rotation.x = 0.85 + packAnim * 0.42;
          c.leftArm.rotation.x = 0.7;
          c.waitTimer -= dt;
        }

        if (arrived && c.waitTimer <= 0) {
          const speedMult = getExportPackSpeedMult(assignedExport);
          if (assignedExport.packedBoxes >= assignedExport.maxBoxes) {
            c.waitTimer = 2.0;
          } else if (
            assignedExport.unpackedFurniture >= 2 ||
            assignedExport.unpackedCoal >= 3 ||
            (assignedExport.unpackedCrops ?? 0) >= 2 ||
            (assignedExport.unpackedMeat ?? 0) >= 2 ||
            (assignedExport.unpackedLumber ?? 0) >= 2
          ) {
            onPackExportBox(assignedExport.id);
            c.waitTimer = Math.max(2.0, 4.0 / speedMult);
          } else {
            const cropPulled = onCollectCropsExport ? onCollectCropsExport(4) : 0;
            if (cropPulled > 0 && onDepositCropsExport) {
              onDepositCropsExport(assignedExport.id, cropPulled);
              c.waitTimer = 1.5;
              continue;
            }
            const meatPulled = onCollectMeatExport ? onCollectMeatExport(4) : 0;
            if (meatPulled > 0 && onDepositMeatExport) {
              onDepositMeatExport(assignedExport.id, meatPulled);
              c.waitTimer = 1.5;
              continue;
            }
            const lumberPulled = onCollectLumberExport ? onCollectLumberExport(4) : 0;
            if (lumberPulled > 0 && onDepositLumberExport) {
              onDepositLumberExport(assignedExport.id, lumberPulled);
              c.waitTimer = 1.5;
              continue;
            }
            const coalPulled = onCollectCoalExport ? onCollectCoalExport(6) : 0;
            if (coalPulled > 0 && onDepositCoalExport) {
              onDepositCoalExport(assignedExport.id, coalPulled);
              c.waitTimer = 1.6;
              continue;
            }
            const bestCp = this.findBestFurnitureCarpentry(carpentries);
            if (bestCp) {
              const exDoor = this.getBuildingDoorWorldPos(assignedExport);
              c.x = exDoor.x;
              c.z = exDoor.z;
              c.malletMesh.visible = false;
              c.targetCarpentryId = bestCp.id;
              const cpDoor = this.getBuildingDoorWorldPos(bestCp);
              this.setPathTo(c, cpDoor.x, cpDoor.z);
              c.state = 'to_carpentry_collect_furniture';
              continue;
            }
            c.waitTimer = 2.0;
          }
        }
        continue;
      }

      // --- 2h. HOSPITAL WARD PATIENTS (lying in bed recovering until 100% cured!) ---
      if (isInHospitalPatient) {
        const h = c.targetHospitalId ? hospitalMap.get(c.targetHospitalId) ?? null : null;
        if (!h) {
          c.targetHospitalId = null;
          dispatchByRole();
          continue;
        }
        const hActor = hospitalActors?.get(h.id) ?? null;
        const bedSlot = HOSPITAL_WARD_BEDS[h.patientsInside % Math.min(HOSPITAL_WARD_BEDS.length, h.maxBeds)];
        h.patientsInside += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        rec.activity = `Receiving treatment (${Math.round(rec.health)}%)`;

        const roofOpen = hActor ? hActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.lanternMesh.visible = false;
        c.sleepSprite.visible = false;
        c.tuckedQuilt.visible = true;

        if (hActor) {
          const wp = new THREE.Vector3(bedSlot.x, 1.0, bedSlot.z).applyMatrix4(hActor.group.matrixWorld);
          c.mesh.position.set(wp.x, wp.y, wp.z);
          c.mesh.rotation.set(0, hActor.group.rotation.y + bedSlot.rotY, 0);
          c.bodyGroup.rotation.set(-Math.PI / 2, 0, 0);
          c.bodyGroup.position.set(0, 0.06, -0.32);
        }

        const cured = onTreatPatient ? onTreatPatient(h.id, rec.id, dt) : false;
        if (cured) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          c.tuckedQuilt.visible = false;
          const hDoor = this.getBuildingDoorWorldPos(h);
          c.x = hDoor.x;
          c.z = hDoor.z;
          c.targetHospitalId = null;
          dispatchByRole();
        }
        continue;
      }

      // --- 2i. HOSPITAL DOCTORS (rotating across OT, OPD, Doctor Office/Lab, Front Desk & General Ward!) ---
      if (isInHospitalDoctor && assignedHospital) {
        const dIdx = assignedHospital.doctorsInside;
        assignedHospital.doctorsInside += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        const rotIdx = (dIdx + Math.floor(elapsed / 7.5)) % HOSPITAL_DOCTOR_SLOTS.length;
        const docSlot = HOSPITAL_DOCTOR_SLOTS[rotIdx];
        rec.activity =
          assignedHospital.patientsInside > 0 && dIdx === 0
            ? 'Treating sick patients in General Ward'
            : docSlot.label;

        const roofOpen = assignedHospitalActor ? assignedHospitalActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedHospitalActor) {
          const targetSlot =
            assignedHospital.patientsInside > 0 && dIdx === 0
              ? HOSPITAL_DOCTOR_SLOTS[4] // General Ward Rounds when patients are admitted!
              : docSlot;
          arrived = this.advanceIndoorWalk(
            c,
            targetSlot.x,
            targetSlot.z,
            targetSlot.rotY,
            assignedHospitalActor.group,
            dt
          );
        }
        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          const workWave = Math.sin(elapsed * 5.2 + c.id);
          c.rightArm.rotation.x = 0.78 + workWave * 0.35;
          c.leftArm.rotation.x = 0.65 - workWave * 0.18;
          c.waitTimer -= dt;
          if (c.waitTimer <= 0) {
            onBrewMedicine?.(assignedHospital.id);
            c.waitTimer = 6.5;
          }
        }
        continue;
      }

      // --- 2j. COAL MINE WORKERS (operating auger drill, belt conveyor, jaw crusher & ore cart!) ---
      if (c.state === 'mining_indoor' && assignedCoalMine) {
        const idx = assignedCoalMine.insideCount;
        assignedCoalMine.insideCount += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        const labels = [
          'Running steam auger core drill',
          'Loading ore belt conveyor',
          'Crushing ore at jaw breaker',
          'Hauling rail ore cart to hopper'
        ];
        rec.activity = labels[idx % labels.length];
        const roofOpen = assignedCoalMineActor ? assignedCoalMineActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedCoalMineActor) {
          const slot = COAL_MINE_WORK_SLOTS[idx % COAL_MINE_WORK_SLOTS.length];
          arrived = this.advanceIndoorWalk(c, slot.x, slot.z, slot.rotY, assignedCoalMineActor.group, dt);
        }
        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          const swing = Math.sin(elapsed * 7.8 + c.id);
          c.rightArm.rotation.x = 0.85 + swing * 0.48;
          c.leftArm.rotation.x = 0.65 - swing * 0.22;
          c.waitTimer -= dt;
          if (c.waitTimer <= 0) {
            onCoalMineExtract?.(assignedCoalMine.id);
            c.waitTimer = 4.6;
          }
        }
        continue;
      }

      // --- 2k. COAL REFINERS (operating rotary kiln, briquette press & steam scrubber!) ---
      if (c.state === 'refining_indoor' && assignedRefinery) {
        const idx = assignedRefinery.insideCount;
        assignedRefinery.insideCount += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        const labels = [
          'Feeding rotary coking kiln',
          'Molding briquettes at press',
          'Checking scrubber gauge',
          'Quenching refined briquettes'
        ];
        rec.activity =
          assignedRefinery.rawCoalInput >= 3
            ? labels[idx % labels.length]
            : 'Fetching raw coal from mine';
        const roofOpen = assignedRefineryActor ? assignedRefineryActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedRefineryActor) {
          const slot = COAL_REFINERY_WORK_SLOTS[idx % COAL_REFINERY_WORK_SLOTS.length];
          arrived = this.advanceIndoorWalk(c, slot.x, slot.z, slot.rotY, assignedRefineryActor.group, dt);
        }
        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          const swing = Math.sin(elapsed * 6.4 + c.id);
          c.rightArm.rotation.x = 0.8 + swing * 0.4;
          c.leftArm.rotation.x = 0.68;
          c.waitTimer -= dt;
          if (c.waitTimer <= 0) {
            if (assignedRefinery.rawCoalInput < 6) {
              const bestMine = coalMines.find((m) => m.rawCoalStock >= 3);
              if (bestMine && onCollectRawCoal && onDepositRawCoal) {
                const pulled = onCollectRawCoal(bestMine.id, 9);
                if (pulled > 0) onDepositRawCoal(assignedRefinery.id, pulled);
              }
            }
            if (assignedRefinery.rawCoalInput >= 3) {
              onRefineCoal?.(assignedRefinery.id);
            }
            c.waitTimer = 4.6;
          }
        }
        continue;
      }

      // --- 2l. ARMY CAMP SOLDIERS: MOUNTED PATROL, GATE GUARD & CYCLING INTERIOR DRILLS ---
      if (c.state === 'army_patrol_mounted' && assignedArmyCamp) {
        const pIdx = assignedArmyCamp.patrolsActive;
        assignedArmyCamp.patrolsActive += 1;
        rec.isInside = false;
        rec.isSleeping = false;
        const ringLabel = pIdx % 3 === 0 ? 'Inner ring' : pIdx % 3 === 1 ? 'Outer ring' : 'Rim trail';
        rec.activity = `Mounted cavalry patrol (${ringLabel})`;
        // Foot mesh hidden while ArmyPatrolRiderActor displays this exact citizen riding their war horse!
        c.mesh.visible = false;
        continue;
      }

      if (c.state === 'army_guard_outdoor' && assignedArmyCamp) {
        const gIdx = assignedArmyCamp.guardsOutside;
        assignedArmyCamp.guardsOutside += 1;
        rec.isInside = false;
        rec.isSleeping = false;
        rec.activity = nightFactor > 0.35 ? 'Night watch at Police HQ' : 'Guarding Police HQ entrance';
        c.mesh.visible = true;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false; // Modern police carry Patrol Carbines on soldierArmorMesh — NEVER old spears!
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = nightFactor > 0.32 || weather === 'blizzard';
        c.bodyGroup.rotation.set(0, 0, 0);
        c.bodyGroup.position.set(0, 0, 0);

        if (assignedArmyCampActor) {
          const post = assignedArmyCampActor.getGuardPostWorldPos(gIdx, elapsed);
          const dx = post.x - c.x;
          const dz = post.z - c.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.14) {
            const step = Math.min(dist, c.speed * 0.9 * dt);
            c.x += (dx / dist) * step;
            c.z += (dz / dist) * step;
            c.facingY = smoothAngle(c.facingY, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt));
            const stride = Math.sin(elapsed * 8.5 + c.id) * 0.32;
            c.leftBoot.rotation.x = stride;
            c.rightBoot.rotation.x = -stride;
          } else {
            c.facingY = smoothAngle(c.facingY, post.yaw, 1 - Math.exp(-6 * dt));
            c.leftBoot.rotation.x = THREE.MathUtils.lerp(c.leftBoot.rotation.x, 0, 1 - Math.exp(-10 * dt));
            c.rightBoot.rotation.x = THREE.MathUtils.lerp(c.rightBoot.rotation.x, 0, 1 - Math.exp(-10 * dt));
          }
          c.mesh.position.set(c.x, getTerrainHeight(c.x, c.z), c.z);
          c.mesh.rotation.set(0, c.facingY, 0);
          c.rightArm.rotation.x = 0.52;
          c.leftArm.rotation.x = 0.18 + Math.sin(elapsed * 1.4 + c.id) * 0.08;
        }
        continue;
      }

      if (c.state === 'army_drill_indoor' && assignedArmyCamp) {
        const idx = assignedArmyCamp.guardsInside;
        assignedArmyCamp.guardsInside += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        const slotIdx = c.armySlotIdx % ARMY_CAMP_WORK_SLOTS.length;
        const slot = ARMY_CAMP_WORK_SLOTS[slotIdx];
        rec.activity = slot.label;
        const roofOpen = assignedArmyCampActor ? assignedArmyCampActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false; // Modern police use Patrol Carbines — no medieval spears!
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedArmyCampActor) {
          arrived = this.advanceIndoorWalk(c, slot.x, slot.z, slot.rotY, assignedArmyCampActor.group, dt);
        }
        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          if (slot.kind === 'spar') {
            const swing = Math.sin(elapsed * 8.2 + c.id);
            c.rightArm.rotation.x = 0.9 + swing * 0.55;
            c.leftArm.rotation.x = 0.65;
            if (swing > 0.92 && assignedArmyCampActor) {
              assignedArmyCampActor.triggerSparImpact();
            }
          } else if (slot.kind === 'map') {
            c.rightArm.rotation.x = 0.65 + Math.sin(elapsed * 2.8 + c.id) * 0.16;
            c.leftArm.rotation.x = 0.35;
          } else if (slot.kind === 'armory') {
            c.rightArm.rotation.x = 0.72 + Math.sin(elapsed * 4.2 + c.id) * 0.25;
            c.leftArm.rotation.x = 0.55;
          } else {
            c.rightArm.rotation.x = 0.45 + Math.sin(elapsed * 2.2 + c.id) * 0.1;
            c.leftArm.rotation.x = 0.38;
          }

          c.armyStationTimer -= dt;
          if (c.armyStationTimer <= 0) {
            onArmyDrill?.(assignedArmyCamp.id);
            c.armySlotIdx = (c.armySlotIdx + 1 + (idx % 2)) % ARMY_CAMP_WORK_SLOTS.length;
            c.armyStationTimer = 7.2 + Math.random() * 2.5;
          }
        }
        continue;
      }

      // --- 2m. PRISON WARDENS (patrolling cellblock corridor, booking desk, keys & boiler!) ---
      if (c.state === 'prison_patrol_indoor' && assignedPrison) {
        assignedPrison.guardsInside += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        const slotIdx = c.prisonSlotIdx % PRISON_GUARD_SLOTS.length;
        const slot = PRISON_GUARD_SLOTS[slotIdx];
        rec.activity = slot.label;
        const roofOpen = assignedPrisonActor ? assignedPrisonActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false; // Modern corrections wardens — no medieval spears!
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedPrisonActor) {
          arrived = this.advanceIndoorWalk(c, slot.x, slot.z, slot.rotY, assignedPrisonActor.group, dt);
        }
        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          c.rightArm.rotation.x = 0.56 + Math.sin(elapsed * 2.5 + c.id) * 0.14;
          c.leftArm.rotation.x = 0.34;
          c.prisonStationTimer -= dt;
          if (c.prisonStationTimer <= 0) {
            c.prisonSlotIdx = (c.prisonSlotIdx + 1) % PRISON_GUARD_SLOTS.length;
            c.prisonStationTimer = 6.2 + Math.random() * 2.2;
          }
        }
        continue;
      }

      // --- 2n. GREENHOUSE FARMERS (tending beds, checking irrigation & crating crops!) ---
      if (c.state === 'farming_indoor' && assignedGreenhouse) {
        assignedGreenhouse.insideCount += 1;
        rec.isInside = true;
        rec.isSleeping = false;
        const slotIdx = c.farmerSlotIdx % GREENHOUSE_WORK_SLOTS.length;
        const slot = GREENHOUSE_WORK_SLOTS[slotIdx];
        rec.activity = slot.label;
        const roofOpen = assignedGreenhouseActor ? assignedGreenhouseActor.isRoofOpen() : false;
        c.mesh.visible = roofOpen;
        c.coalCarryMesh.visible = false;
        c.woodCarryMesh.visible = false;
        c.gameCarryMesh.visible = false;
        c.furnitureCarryMesh.visible = false;
        c.spearMesh.visible = false;
        c.cleaverMesh.visible = false;
        c.ladleMesh.visible = false;
        c.axeMesh.visible = false;
        c.malletMesh.visible = false;
        c.tuckedQuilt.visible = false;
        c.sleepSprite.visible = false;
        c.lanternMesh.visible = false;

        let arrived = true;
        if (assignedGreenhouseActor) {
          arrived = this.advanceIndoorWalk(c, slot.x, slot.z, slot.rotY, assignedGreenhouseActor.group, dt);
        }
        if (arrived) {
          c.bodyGroup.rotation.set(0, 0, 0);
          c.bodyGroup.position.set(0, 0, 0);
          const tend = Math.sin(elapsed * 5.0 + c.id);
          c.rightArm.rotation.x = 0.78 + tend * 0.38;
          c.leftArm.rotation.x = 0.62 - tend * 0.18;
          c.farmerStationTimer -= dt;
          if (c.farmerStationTimer <= 0) {
            if (assignedGreenhouse.growthProgress >= 0.85) {
              onGreenhouseHarvest?.(assignedGreenhouse.id);
            }
            c.farmerSlotIdx = (c.farmerSlotIdx + 1) % GREENHOUSE_WORK_SLOTS.length;
            c.farmerStationTimer = 5.4 + Math.random() * 2.0;
          }
        }
        continue;
      }

      // --- 3. HANDLE OUTDOOR CITIZENS ---
      rec.isInside = false;
      rec.isSleeping = false;
      c.mesh.visible = true;
      c.tuckedQuilt.visible = false;
      c.sleepSprite.visible = false;
      c.cleaverMesh.visible = false;
      c.ladleMesh.visible = false;
      c.malletMesh.visible = false;
      c.axeMesh.visible = rec.role === 'sawyer' && c.carryingKind !== 'wood';
      c.bodyGroup.rotation.set(0, 0, 0);
      c.bodyGroup.position.set(0, 0, 0);
      c.coalCarryMesh.visible = c.carryingKind === 'coal';
      c.woodCarryMesh.visible = c.carryingKind === 'wood';
      c.gameCarryMesh.visible = c.carryingKind === 'game';
      c.furnitureCarryMesh.visible = c.carryingKind === 'furniture';
      c.spearMesh.visible = rec.role === 'hunter' && c.carryingKind !== 'game';
      c.lanternMesh.visible = nightFactor > 0.38 || weather === 'blizzard';

      if (c.state === 'returning_home') {
        rec.activity = rec.healthState === 'sick' ? 'Heading home (sick)' : 'Returning to dorm';
      } else if (c.state === 'to_dining_hall') {
        rec.activity =
          schedulePhase === 'lunch' ? 'Walking to cookhouse (lunch)' : 'Walking to cookhouse (dinner)';
      } else if (c.state === 'to_cookhouse_work') {
        rec.activity = 'Heading to cookhouse kitchen';
      } else if (c.state === 'to_lodge_collect_meat') {
        rec.activity = 'Fetching raw meat from lodge';
      } else if (c.state === 'hauling_meat_kitchen') {
        rec.activity = 'Carrying meat to kitchen';
      } else if (c.state === 'to_forest_logs') {
        rec.activity = 'Walking to pine timber';
      } else if (c.state === 'chopping_forest_logs') {
        rec.activity = 'Felling pine logs';
      } else if (c.state === 'hauling_logs_mill') {
        rec.activity = 'Hauling logs to sawmill';
      } else if (c.state === 'to_carpentry_work') {
        rec.activity = 'Heading to carpentry shop';
      } else if (c.state === 'to_sawmill_collect_wood') {
        rec.activity = 'Fetching cut wood from sawmill';
      } else if (c.state === 'hauling_wood_carpentry') {
        rec.activity = 'Carrying lumber to carpentry';
      } else if (c.state === 'to_export_work') {
        rec.activity = 'Heading to export depot';
      } else if (c.state === 'to_hospital_patient') {
        rec.activity = 'Walking to hospital for treatment';
      } else if (c.state === 'to_hospital_work') {
        rec.activity = 'Reporting to hospital ward';
      } else if (c.state === 'to_coal_mine_work') {
        rec.activity = 'Walking to coal mine';
      } else if (c.state === 'to_refinery_work') {
        rec.activity = 'Walking to coal refinery';
      } else if (c.state === 'to_army_camp_work') {
        rec.activity = 'Marching to army camp';
      } else if (c.state === 'to_prison_work') {
        rec.activity = 'Reporting to prison ward';
      } else if (c.state === 'to_greenhouse_work') {
        rec.activity = 'Walking to greenhouse';
      } else if (c.state === 'to_carpentry_collect_furniture') {
        rec.activity = 'Fetching tables & chairs';
      } else if (c.state === 'hauling_furniture_export') {
        rec.activity = 'Hauling furniture to export';
      } else if (c.state === 'to_lodge_gear') {
        rec.activity = 'Heading to hunter lodge';
      } else if (c.state === 'tracking_prey') {
        rec.activity = 'Tracking Arctic caribou';
      } else if (c.state === 'hunting_prey') {
        rec.activity = 'Hunting caribou';
      } else if (c.state === 'hauling_game') {
        rec.activity = 'Carrying game to lodge';
      } else if (c.state === 'to_work') {
        rec.activity = rec.role === 'coal_miner' ? 'Walking to coal seam' : 'Walking to timber';
      } else if (c.state === 'working') {
        rec.activity = rec.role === 'coal_miner' ? 'Mining coal' : 'Cutting timber';
      } else if (c.state === 'hauling_furnace') {
        rec.activity =
          c.carryingKind === 'coal'
            ? 'Hauling coal to furnace'
            : c.carryingKind === 'wood'
            ? 'Hauling timber'
            : 'Heading to furnace';
      } else {
        rec.activity = 'Warming at furnace';
      }

      // Stationary outdoor actions (mining/chopping, felling logs, hunting prey, warming at furnace)
      if (
        c.state === 'working' ||
        c.state === 'warming_furnace' ||
        c.state === 'hunting_prey' ||
        c.state === 'chopping_forest_logs'
      ) {
        c.waitTimer -= dt;
        const groundY = getTerrainHeight(c.x, c.z);
        c.mesh.position.set(c.x, groundY, c.z);
        c.leftBoot.rotation.x = THREE.MathUtils.lerp(c.leftBoot.rotation.x, 0, 1 - Math.exp(-12 * dt));
        c.rightBoot.rotation.x = THREE.MathUtils.lerp(c.rightBoot.rotation.x, 0, 1 - Math.exp(-12 * dt));

        if (c.state === 'chopping_forest_logs') {
          const swing = Math.sin(elapsed * 9.0 + c.id);
          c.bodyGroup.rotation.x = swing * 0.14;
          c.rightArm.rotation.x = 0.85 + swing * 0.65;
          c.leftArm.rotation.x = 0.58 - swing * 0.3;
          c.axeMesh.rotation.x = 0.8 + swing * 0.6;
          // Visually shake the standing pine tree on each axe strike!
          if (swing > 0.72 && c.targetResourceId) {
            const rn = resourceNodes.find((n) => n.id === c.targetResourceId);
            if (rn && rn.kind === 'wood') rn.chopShake = 1.0;
          }
          if (c.waitTimer <= 0) {
            c.carryingKind = 'wood';
            c.targetResourceId = null;
            if (assignedSawmill) {
              const smDoor = this.getBuildingDoorWorldPos(assignedSawmill);
              this.setPathTo(c, smDoor.x, smDoor.z);
              c.state = 'hauling_logs_mill';
            } else {
              this.assignRoleWork(c, rec, resourceNodes);
            }
          }
          continue;
        }

        if (c.state === 'hunting_prey') {
          const prey = wildlife.animals.find((a) => a.id === c.targetAnimalId);
          if (prey && prey.state !== 'respawning') {
            c.facingY = smoothAngle(
              c.facingY,
              Math.atan2(prey.x - c.x, prey.z - c.z),
              1 - Math.exp(-10 * dt)
            );
            c.mesh.rotation.y = c.facingY;
          }
          const thrust = Math.sin(elapsed * 9.5 + c.id);
          c.rightArm.rotation.x = 1.15 + thrust * 0.45;
          c.leftArm.rotation.x = 0.6;
          if (c.waitTimer <= 0) {
            if (c.targetAnimalId !== null) {
              wildlife.harvestAnimal(c.targetAnimalId);
              c.targetAnimalId = null;
            }
            c.carryingKind = 'game';
            if (assignedLodge) {
              const lDoor = this.getBuildingDoorWorldPos(assignedLodge);
              this.setPathTo(c, lDoor.x, lDoor.z);
              c.state = 'hauling_game';
            } else {
              this.assignRoleWork(c, rec, resourceNodes);
            }
          }
          continue;
        }

        if (c.state === 'working') {
          const swing = Math.sin(elapsed * 8.5 + c.id);
          c.bodyGroup.rotation.x = swing * 0.14;
          c.rightArm.rotation.x = 0.8 + swing * 0.65;
          c.leftArm.rotation.x = 0.55 - swing * 0.35;
        } else {
          c.leftArm.rotation.x = 0.85 + Math.sin(elapsed * 4 + c.id) * 0.12;
          c.rightArm.rotation.x = 0.85 - Math.sin(elapsed * 4 + c.id) * 0.12;
        }

        const warmedUp = c.state !== 'warming_furnace' || rec.warmth >= 78 || c.waitTimer <= -3;
        if (c.waitTimer <= 0 && warmedUp) {
          if (c.state === 'working') {
            c.carryingKind = rec.role === 'coal_miner' ? 'coal' : 'wood';
            const fa = Math.atan2(c.z, c.x) + (Math.random() - 0.5) * 0.5;
            this.setPathTo(c, Math.cos(fa) * RING_INNER, Math.sin(fa) * RING_INNER);
            c.state = 'hauling_furnace';
          } else if (rec.role === 'hunter' && assignedLodge) {
            this.dispatchHunterToPrey(c, rec, assignedLodge, wildlife);
          } else if (rec.role === 'cook' && assignedCookhouse) {
            const cDoor = this.getBuildingDoorWorldPos(assignedCookhouse);
            this.setPathTo(c, cDoor.x, cDoor.z);
            c.state = 'to_cookhouse_work';
          } else if (rec.role === 'sawyer' && assignedSawmill) {
            this.dispatchSawyerToForest(c, resourceNodes);
          } else if (rec.role === 'carpenter' && assignedCarpentry) {
            const cpDoor = this.getBuildingDoorWorldPos(assignedCarpentry);
            this.setPathTo(c, cpDoor.x, cpDoor.z);
            c.state = 'to_carpentry_work';
          } else if (rec.role === 'exporter' && assignedExport) {
            const exDoor = this.getBuildingDoorWorldPos(assignedExport);
            this.setPathTo(c, exDoor.x, exDoor.z);
            c.state = 'to_export_work';
          } else if (rec.role === 'doctor' && assignedHospital) {
            const hDoor = this.getBuildingDoorWorldPos(assignedHospital);
            this.setPathTo(c, hDoor.x, hDoor.z);
            c.state = 'to_hospital_work';
          } else if (rec.role === 'coal_factory_worker' && assignedCoalMine) {
            const mDoor = this.getBuildingDoorWorldPos(assignedCoalMine);
            this.setPathTo(c, mDoor.x, mDoor.z);
            c.state = 'to_coal_mine_work';
          } else if (rec.role === 'coal_refiner' && assignedRefinery) {
            const rDoor = this.getBuildingDoorWorldPos(assignedRefinery);
            this.setPathTo(c, rDoor.x, rDoor.z);
            c.state = 'to_refinery_work';
          } else if (rec.role === 'soldier' && assignedArmyCamp) {
            const duty = rec.armyDuty ?? 'garrison';
            if (duty === 'patrol') {
              c.state = 'army_patrol_mounted';
            } else if (duty === 'guard') {
              c.state = 'army_guard_outdoor';
            } else {
              const aDoor = this.getBuildingDoorWorldPos(assignedArmyCamp);
              this.setPathTo(c, aDoor.x, aDoor.z);
              c.state = 'to_army_camp_work';
            }
          } else {
            this.assignRoleWork(c, rec, resourceNodes);
          }
        }
        continue;
      }

      // Dynamic prey tracking: follow roads out to the outer trail (r >= 28.0), then actively intercept the live caribou!
      if (c.state === 'tracking_prey') {
        let prey =
          c.targetAnimalId !== null
            ? wildlife.animals.find((a) => a.id === c.targetAnimalId)
            : null;
        if (!prey || prey.state === 'respawning') {
          if (assignedLodge) {
            this.dispatchHunterToPrey(c, rec, assignedLodge, wildlife);
          }
        } else {
          const distPrey = Math.hypot(prey.x - c.x, prey.z - c.z);
          if (distPrey < 3.2) {
            c.waypoints = [];
            c.state = 'hunting_prey';
            const speedMult = assignedLodge ? getLodgeSpeedMult(assignedLodge) : 1;
            c.waitTimer = Math.max(1.2, 2.0 / speedMult);
            continue;
          }
          // Once outside the outer circular road (r >= 28.0), steer directly toward the live caribou's current position!
          if (Math.hypot(c.x, c.z) >= 28.0) {
            c.waypoints = [{ x: prey.x, z: prey.z }];
          }
        }
      }

      // Advance along dedicated road waypoints
      const currentWp = c.waypoints[0];
      if (!currentWp) {
        if (c.state === 'returning_home') {
          c.state = shouldSleepAtHome ? 'inside_sleeping' : 'inside_resting';
          c.wakeDelay = rec.slotIndex * 0.55 + Math.random() * 0.4;
          c.carryingKind = null;
        } else if (c.state === 'to_dining_hall') {
          // Step smoothly through Cookhouse front door into the Dining Hall!
          this.resetIndoorDoorwayStart(c, 0.25);
          c.state = 'dining_indoor';
          c.waitTimer = 3.6 + Math.random() * 1.4;
        } else if (c.state === 'to_cookhouse_work' && assignedCookhouse) {
          this.resetIndoorDoorwayStart(c, -0.35);
          c.state = isMealTime ? 'serving_indoor' : 'cooking_indoor';
          const speedMult = getCookhouseSpeedMult(assignedCookhouse);
          c.waitTimer = Math.max(2.6, 4.8 / speedMult);
        } else if (c.state === 'to_lodge_collect_meat' && assignedCookhouse) {
          const lodgeId = c.targetLodgeId;
          const cap = getCookhouseCarryCap(assignedCookhouse);
          const taken = lodgeId ? onCollectMeat(lodgeId, cap) : 0;
          c.targetLodgeId = null;
          const chDoor = this.getBuildingDoorWorldPos(assignedCookhouse);
          this.setPathTo(c, chDoor.x, chDoor.z);
          if (taken > 0) {
            c.carriedMeatAmount = taken;
            c.carryingKind = 'game';
            c.state = 'hauling_meat_kitchen';
          } else {
            c.state = 'to_cookhouse_work';
          }
        } else if (c.state === 'hauling_meat_kitchen' && assignedCookhouse) {
          if (c.carriedMeatAmount > 0) {
            onDepositMeat(assignedCookhouse.id, c.carriedMeatAmount);
            c.carriedMeatAmount = 0;
          }
          c.carryingKind = null;
          this.resetIndoorDoorwayStart(c, -0.35);
          c.state = isMealTime ? 'serving_indoor' : 'cooking_indoor';
          const speedMult = getCookhouseSpeedMult(assignedCookhouse);
          c.waitTimer = Math.max(2.6, 4.8 / speedMult);
        } else if (c.state === 'to_forest_logs' && assignedSawmill) {
          c.state = 'chopping_forest_logs';
          const speedMult = getSawmillSpeedMult(assignedSawmill);
          c.waitTimer = Math.max(2.0, 3.6 / speedMult);
        } else if (c.state === 'hauling_logs_mill' && assignedSawmill) {
          c.carryingKind = null;
          onDepositRawLog?.(assignedSawmill.id, 1);
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'sawing_indoor';
          const speedMult = getSawmillSpeedMult(assignedSawmill);
          c.waitTimer = Math.max(3.2, 5.6 / speedMult);
        } else if (c.state === 'to_carpentry_work' && assignedCarpentry) {
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'crafting_indoor';
          const speedMult = getCarpentrySpeedMult(assignedCarpentry);
          c.waitTimer = Math.max(2.8, 5.0 / speedMult);
        } else if (c.state === 'to_sawmill_collect_wood' && assignedCarpentry) {
          const smId = c.targetSawmillId;
          const taken = smId ? onCollectWood(smId, 9) : 0;
          c.targetSawmillId = null;
          const cpDoor = this.getBuildingDoorWorldPos(assignedCarpentry);
          this.setPathTo(c, cpDoor.x, cpDoor.z);
          if (taken > 0) {
            c.carriedWoodAmount = taken;
            c.carryingKind = 'wood';
            c.state = 'hauling_wood_carpentry';
          } else {
            c.state = 'to_carpentry_work';
          }
        } else if (c.state === 'hauling_wood_carpentry' && assignedCarpentry) {
          if (c.carriedWoodAmount > 0) {
            onDepositWoodCarpentry(assignedCarpentry.id, c.carriedWoodAmount);
            c.carriedWoodAmount = 0;
          }
          c.carryingKind = null;
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'crafting_indoor';
          const speedMult = getCarpentrySpeedMult(assignedCarpentry);
          c.waitTimer = Math.max(2.8, 5.0 / speedMult);
        } else if (c.state === 'to_export_work' && assignedExport) {
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'packing_indoor';
          const speedMult = getExportPackSpeedMult(assignedExport);
          c.waitTimer = Math.max(2.2, 4.2 / speedMult);
        } else if (c.state === 'to_hospital_patient') {
          c.state = 'hospital_patient';
        } else if (c.state === 'to_hospital_work' && assignedHospital) {
          this.resetIndoorDoorwayStart(c, 0.85);
          c.state = 'hospital_doctor_indoor';
          c.waitTimer = 6.5;
        } else if (c.state === 'to_coal_mine_work' && assignedCoalMine) {
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'mining_indoor';
          c.waitTimer = 4.6;
        } else if (c.state === 'to_refinery_work' && assignedRefinery) {
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'refining_indoor';
          c.waitTimer = 5.0;
        } else if (c.state === 'to_army_camp_work' && assignedArmyCamp) {
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'army_drill_indoor';
          c.waitTimer = 6.0;
        } else if (c.state === 'to_prison_work' && assignedPrison) {
          this.resetIndoorDoorwayStart(c, 1.65);
          c.state = 'prison_patrol_indoor';
          c.prisonStationTimer = 6.4;
        } else if (c.state === 'to_greenhouse_work' && assignedGreenhouse) {
          this.resetIndoorDoorwayStart(c, 2.02);
          c.state = 'farming_indoor';
          c.farmerStationTimer = 5.2;
        } else if (c.state === 'to_carpentry_collect_furniture' && assignedExport) {
          const cpId = c.targetCarpentryId;
          const taken = cpId ? onCollectFurniture(cpId, 6) : 0;
          c.targetCarpentryId = null;
          const exDoor = this.getBuildingDoorWorldPos(assignedExport);
          this.setPathTo(c, exDoor.x, exDoor.z);
          if (taken > 0) {
            c.carriedFurnitureAmount = taken;
            c.carryingKind = 'furniture';
            c.state = 'hauling_furniture_export';
          } else {
            c.state = 'to_export_work';
          }
        } else if (c.state === 'hauling_furniture_export' && assignedExport) {
          if (c.carriedFurnitureAmount > 0) {
            onDepositFurnitureExport(assignedExport.id, c.carriedFurnitureAmount);
            c.carriedFurnitureAmount = 0;
          }
          c.carryingKind = null;
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'packing_indoor';
          const speedMult = getExportPackSpeedMult(assignedExport);
          c.waitTimer = Math.max(2.2, 4.2 / speedMult);
        } else if (c.state === 'to_lodge_gear' && assignedLodge) {
          // Smooth doorway walk-in across Hunter's Lodge floorboards to gear rack!
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'gearing_indoor';
          c.waitTimer = 3.4 + Math.random() * 1.2;
        } else if (c.state === 'tracking_prey' && assignedLodge) {
          this.dispatchHunterToPrey(c, rec, assignedLodge, wildlife);
        } else if (c.state === 'hauling_game' && assignedLodge) {
          c.carryingKind = null;
          // Smooth doorway walk-in across Hunter's Lodge floorboards to butcher table & store meat!
          this.resetIndoorDoorwayStart(c, 0.22);
          c.state = 'butchering_indoor';
          const speedMult = getLodgeSpeedMult(assignedLodge);
          c.waitTimer = Math.max(2.2, 3.8 / speedMult);
        } else if (c.state === 'to_work') {
          c.state = 'working';
          c.waitTimer = 2.8 + Math.random() * 2.2;
        } else if (c.state === 'hauling_furnace') {
          if (c.carryingKind === 'coal' || c.carryingKind === 'wood') {
            onDeliver(rec.id, c.carryingKind);
            c.carryingKind = null;
          }
          c.state = 'warming_furnace';
          c.waitTimer = rec.warmth < 55 ? 3.2 : 1.6 + Math.random() * 1.4;
          c.mesh.rotation.y = Math.atan2(-c.x, -c.z);
        }
        continue;
      }

      const dx = currentWp.x - c.x;
      const dz = currentWp.z - c.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.5) {
        c.waypoints.shift();
        continue;
      }

      const energySpeedMult = 0.85 + (rec.energy / 100) * 0.24;
      const hunterGearBoost =
        rec.role === 'hunter' && assignedLodge
          ? Math.min(1.65, 1.25 * getLodgeSpeedMult(assignedLodge))
          : 1;
      const hurryBoost =
        c.state === 'returning_home' && isBedtime
          ? 1.45
          : c.state === 'to_dining_hall' ||
            (isMealTime && (c.state === 'to_cookhouse_work' || c.state === 'hauling_meat_kitchen'))
          ? 1.5
          : 1.0;
      const step = Math.min(dist, c.speed * energySpeedMult * hunterGearBoost * hurryBoost * dt);
      c.x += (dx / dist) * step;
      c.z += (dz / dist) * step;

      let enteringId: string | null = null;
      if (c.waypoints.length <= 1) {
        if (c.state === 'returning_home') enteringId = home.id;
        else if ((c.state === 'hauling_game' || c.state === 'to_lodge_gear') && assignedLodge) {
          enteringId = assignedLodge.id;
        } else if (c.state === 'to_lodge_collect_meat' && c.targetLodgeId) {
          enteringId = c.targetLodgeId;
        } else if (
          (c.state === 'to_cookhouse_work' || c.state === 'hauling_meat_kitchen') &&
          assignedCookhouse
        ) {
          enteringId = assignedCookhouse.id;
        } else if (c.state === 'to_dining_hall' && c.targetCookhouseId) {
          enteringId = c.targetCookhouseId;
        } else if (c.state === 'hauling_logs_mill' && assignedSawmill) {
          enteringId = assignedSawmill.id;
        } else if (c.state === 'to_sawmill_collect_wood' && c.targetSawmillId) {
          enteringId = c.targetSawmillId;
        } else if (
          (c.state === 'to_carpentry_work' || c.state === 'hauling_wood_carpentry') &&
          assignedCarpentry
        ) {
          enteringId = assignedCarpentry.id;
        } else if (c.state === 'to_carpentry_collect_furniture' && c.targetCarpentryId) {
          enteringId = c.targetCarpentryId;
        } else if (
          (c.state === 'to_export_work' || c.state === 'hauling_furniture_export') &&
          assignedExport
        ) {
          enteringId = assignedExport.id;
        } else if (c.state === 'to_hospital_patient' && c.targetHospitalId) {
          enteringId = c.targetHospitalId;
        } else if (c.state === 'to_hospital_work' && assignedHospital) {
          enteringId = assignedHospital.id;
        } else if (c.state === 'to_coal_mine_work' && assignedCoalMine) {
          enteringId = assignedCoalMine.id;
        } else if (c.state === 'to_refinery_work' && assignedRefinery) {
          enteringId = assignedRefinery.id;
        } else if (c.state === 'to_army_camp_work' && assignedArmyCamp) {
          enteringId = assignedArmyCamp.id;
        } else if (c.state === 'to_prison_work' && assignedPrison) {
          enteringId = assignedPrison.id;
        } else if (c.state === 'to_greenhouse_work' && assignedGreenhouse) {
          enteringId = assignedGreenhouse.id;
        }
      }
      this.resolveSolidCollisions(
        c,
        dorms,
        hunterLodges,
        cookhouses,
        sawmills,
        carpentries,
        exportHouses,
        enteringId,
        hospitals,
        coalMines,
        coalRefineries,
        armyCamps,
        prisons,
        greenhouses
      );

      c.walkPhase += dt * c.speed * 5.6;

      const stride = Math.sin(c.walkPhase);
      c.leftBoot.rotation.x = stride * 0.55;
      c.rightBoot.rotation.x = -stride * 0.55;
      if (c.carryingKind) {
        c.leftArm.rotation.x = 0.85;
        c.rightArm.rotation.x = 0.85;
      } else {
        c.leftArm.rotation.x = -stride * 0.48;
        c.rightArm.rotation.x = stride * 0.48;
      }

      const groundY = getTerrainHeight(c.x, c.z);
      const bob = Math.abs(stride) * 0.065;
      c.mesh.position.set(c.x, groundY + bob, c.z);
      const targetYaw = Math.atan2(dx, dz);
      c.facingY = smoothAngle(c.facingY, targetYaw, 1 - Math.exp(-11 * Math.max(dt, 0.016)));
      c.mesh.rotation.set(0, c.facingY, stride * 0.04);
    }
  }

  private dispatchHunterToPrey(
    c: CitizenAgent,
    rec: CitizenRecord,
    lodge: HunterLodgeData,
    wildlife: WildlifeManager
  ): void {
    const prey = wildlife.claimNearestAnimal(c.x, c.z, rec.id);
    if (prey) {
      c.targetAnimalId = prey.id;
      this.setPathTo(c, prey.x, prey.z);
      c.state = 'tracking_prey';
    } else {
      const a = lodge.angle + (Math.random() - 0.5) * 1.1;
      this.setPathTo(c, Math.cos(a) * (RING_OUTER + 2.4), Math.sin(a) * (RING_OUTER + 2.4));
      c.state = 'tracking_prey';
    }
  }

  private assignRoleWork(
    c: CitizenAgent,
    rec: CitizenRecord,
    resourceNodes: ResourceNode[]
  ): void {
    const desiredKind = rec.role === 'coal_miner' ? 'coal' : 'wood';
    const matching = resourceNodes.filter((n) => n.kind === desiredKind);
    const pool = matching.length > 0 ? matching : resourceNodes;
    if (pool.length > 0) {
      const node = pool[Math.floor(Math.random() * pool.length)];
      const nAngle = Math.atan2(node.z, node.x);
      const destR = Math.hypot(node.x, node.z) - 1.35;
      this.setPathTo(
        c,
        Math.cos(nAngle) * destR + (Math.random() - 0.5) * 0.6,
        Math.sin(nAngle) * destR + (Math.random() - 0.5) * 0.6
      );
      c.state = 'to_work';
    }
  }
}
