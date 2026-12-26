import * as THREE from 'three';
import { WorldGrid } from '../world/WorldGrid';
import { evalCubicBezier, evalCubicBezierTangent, ROAD_SPECS, RoadNetwork } from '../roads/RoadNetwork';
import { buildHunzaInterior, buildWallWithWindow, getInteriorPalette } from './hunzaInterior';
import { buildModernVillaInterior, buildModernVillaShell, getVillaPalette } from './modernVilla';
import {
  buildNavGrid,
  HingedDoor,
  HouseNavGrid,
  SeatSlot,
  SleepSlot,
  SolidBox2D,
  StandSlot,
  updateHingedDoors
} from './navAndDoors';

export type HouseTier = 'small' | 'medium' | 'large' | 'traditional' | 'modern_villa';

export interface HouseTierSpec {
  tier: HouseTier;
  label: string;
  rooms: number;
  plotW: number;
  plotD: number;
  bodyW: number;
  bodyD: number;
  bodyOffsetX: number;
  bodyOffsetZ: number;
  minResidents: number;
  maxResidents: number;
  carSlots: number;
  bedCount: number;
  hasCourtyard: boolean;
  hasHujra: boolean;
  isTraditional: boolean;
}

export const HOUSE_TIER_SPECS: Record<HouseTier, HouseTierSpec> = {
  small: {
    tier: 'small',
    label: 'Small Hunza Cottage',
    rooms: 3,
    plotW: 16,
    plotD: 14,
    bodyW: 12,
    bodyD: 10,
    bodyOffsetX: -1.4,
    bodyOffsetZ: -1.3,
    minResidents: 2,
    maxResidents: 3,
    carSlots: 1,
    bedCount: 1,
    hasCourtyard: false,
    hasHujra: false,
    isTraditional: false
  },
  medium: {
    tier: 'medium',
    label: 'Medium Hunza Family Home',
    rooms: 7,
    plotW: 20,
    plotD: 18,
    bodyW: 16,
    bodyD: 13,
    bodyOffsetX: -1.2,
    bodyOffsetZ: -1.6,
    minResidents: 4,
    maxResidents: 6,
    carSlots: 1,
    bedCount: 2,
    hasCourtyard: true,
    hasHujra: false,
    isTraditional: false
  },
  large: {
    tier: 'large',
    label: 'Large Hunza Courtyard Compound',
    rooms: 10,
    plotW: 24,
    plotD: 20,
    bodyW: 20,
    bodyD: 15,
    bodyOffsetX: -1.2,
    bodyOffsetZ: -1.6,
    minResidents: 7,
    maxResidents: 10,
    carSlots: 2,
    bedCount: 3,
    hasCourtyard: true,
    hasHujra: true,
    isTraditional: false
  },
  traditional: {
    tier: 'traditional',
    label: 'Traditional Hunza Heritage House (Ha)',
    rooms: 3,
    plotW: 18,
    plotD: 16,
    bodyW: 14,
    bodyD: 12,
    bodyOffsetX: -1.1,
    bodyOffsetZ: -1.4,
    minResidents: 4,
    maxResidents: 6,
    carSlots: 1,
    bedCount: 3,
    hasCourtyard: true,
    hasHujra: false,
    isTraditional: true
  },
  modern_villa: {
    tier: 'modern_villa',
    label: 'Modern Hunza Villa',
    rooms: 9,
    plotW: 24,
    plotD: 18,
    bodyW: 17,
    bodyD: 13,
    bodyOffsetX: 0.5,
    bodyOffsetZ: -2.2,
    minResidents: 4,
    maxResidents: 6,
    carSlots: 2,
    bedCount: 2,
    hasCourtyard: true,
    hasHujra: false,
    isTraditional: false
  }
};

export interface HunzaHouseMetadata {
  frontDoorWorldPos: THREE.Vector3;
  doorOutsidePos: THREE.Vector3;
  doorInsidePos: THREE.Vector3;
  roadAttachPos: THREE.Vector3;
  frontGateWorldPos: THREE.Vector3;
  drivewayEntryWorldPos: THREE.Vector3;
  carSlotWorldPos: THREE.Vector3;
  bukhariWorldPos: THREE.Vector3;
  livingSlot: THREE.Vector3;
  kitchenSlot: THREE.Vector3;
  verandaSlot: THREE.Vector3;
  hallHubWorldPos: THREE.Vector3;
  yardSlotWorldPos: THREE.Vector3;
  diningCenterWorldPos: THREE.Vector3;
  diningSlots: THREE.Vector3[];
  bedSlots: THREE.Vector3[];
  bathroomSlots: THREE.Vector3[];
  floorDiningSlots: THREE.Vector3[];
  kitchenFridgeSlot?: THREE.Vector3;
  kitchenPrepSlot?: THREE.Vector3;
  kitchenStoveSlot?: THREE.Vector3;
  kitchenSinkSlot?: THREE.Vector3;
  studySlot?: THREE.Vector3;
  parkingSlots?: THREE.Vector3[];
  nearestRoadSegmentId: number | null;
  nearestRoadNodeId: number | null;
}

export interface HunzaHouseInstance {
  id: number;
  tier: HouseTier;
  x: number;
  y: number;
  z: number;
  yaw: number;
  residents: number;
  capacity: number;
  householdLabel: string;
  foodStock: number;
  lastMealKey: string;
  mealServingGroup: THREE.Group;
  solidBoxes: SolidBox2D[];
  navGrid: HouseNavGrid;
  doors: HingedDoor[];
  sleepSlots: SleepSlot[];
  seatSlots: SeatSlot[];
  standSlots: StandSlot[];
  bodyOffsetX: number;
  bodyOffsetZ: number;
  floorY: number;
  roadNet: RoadNetwork;
  root: THREE.Group;
  foundationGroup: THREE.Group;
  yardGroup: THREE.Group;
  connectorsGroup: THREE.Group;
  interiorGroup: THREE.Group;
  backWallsGroup: THREE.Group;
  frontWallsGroup: THREE.Group;
  roofGroup: THREE.Group;
  roofFadeMaterials: THREE.MeshStandardMaterial[];
  baseRoofY: number;
  cutawayFactor: number;
  cutawayOpen: boolean;
  meta: HunzaHouseMetadata;
}

interface NearestRoadAttachment {
  segmentId: number;
  nodeId: number;
  faceRoadYaw: number;
  distance: number;
}

export interface HousePlacementCheck {
  valid: boolean;
  reason: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  roadAttachment: NearestRoadAttachment | null;
}

// --- Cached Shared Unit Geometries & Procedural Textures ---
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const UNIT_CONE4 = new THREE.ConeGeometry(1, 1, 4);
const UNIT_FLOWER = new THREE.DodecahedronGeometry(0.14, 0);
const UNIT_BLOSSOM = new THREE.DodecahedronGeometry(1, 1);
const UNIT_GLOW_PLANE = new THREE.PlaneGeometry(1, 1);
const UNIT_HALO = new THREE.SphereGeometry(0.5, 8, 6);
const FLOWER_COLORS = [0xe8922d, 0xc93b4b, 0xe8a6b8, 0xf4f1ea];

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Smooth nightFactor: 0.0 full daylight, 0->1 across dusk 17:30-19:30, 1->0 across dawn 05:30-07:30 */
export function computeNightFactor(timeOfDay: number): number {
  if (timeOfDay >= 19.5 || timeOfDay <= 5.5) return 1.0;
  if (timeOfDay >= 7.5 && timeOfDay <= 17.5) return 0.0;
  if (timeOfDay > 17.5) return smoothstep(17.5, 19.5, timeOfDay);
  return 1.0 - smoothstep(5.5, 7.5, timeOfDay);
}

function makeCanvasTex(draw: (ctx: CanvasRenderingContext2D) => void, repeat = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat > 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
  }
  return t;
}

function createPalette() {
  // 1. Dressed mountain stone masonry (#8A867D, #747169, #9B958A with dark mortar joints)
  const stoneColors = ['#8A867D', '#747169', '#9B958A', '#837F76'];
  const stoneTex = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#4B4843';
    ctx.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 8; r++) {
      const off = (r % 2) * 16;
      for (let c = -1; c < 5; c++) {
        ctx.fillStyle = stoneColors[(r * 3 + c + 4) % stoneColors.length];
        ctx.fillRect(c * 32 + off + 1.5, r * 16 + 1.5, 29, 13);
      }
    }
  }, 4);

  // 2. Charcoal slate roof shingles (#3F4750 & #4D5661 with subtle seams)
  const slateTex = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#2F363E';
    ctx.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 8; r++) {
      for (let c = -1; c < 5; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#3F4750' : '#4D5661';
        ctx.fillRect(c * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 14.5);
      }
    }
  }, 4);

  // 3. Stone flagstone pavers (#ACA69A with warm variation & grout seams)
  const paverCols = ['#ACA69A', '#A09A8E', '#B5AFA2', '#979185'];
  const flagstoneTex = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#6B665D';
    ctx.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 4; r++) {
      const off = (r % 2) * 18;
      for (let c = -1; c < 5; c++) {
        ctx.fillStyle = paverCols[(r * 5 + c + 8) % paverCols.length];
        ctx.fillRect(c * 32 + off + 2, r * 32 + 2, 28, 28);
      }
    }
  }, 4);

  // 4. Warm textured mud plaster (shared texture, tinted per house: #ECE4D6, #E2D8C7, #DDD0BA)
  const plasterTex = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#F2ECE0';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(120,104,84,0.08)' : 'rgba(255,252,245,0.09)';
      ctx.fillRect((i * 47) % 128, (i * 89) % 128, 4, 3);
    }
  }, 2);

  // 5. Textured rammed earth for Traditional Ha flat roof (#A3957E weathered clay grain)
  const rammedEarthTex = makeCanvasTex((ctx) => {
    ctx.fillStyle = '#A3957E';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(84,72,56,0.14)' : 'rgba(220,206,184,0.12)';
      ctx.fillRect((i * 59) % 128, (i * 101) % 128, 4, 2);
    }
  }, 3);

  // 6. Shared radial soft warm glow CanvasTexture (#FFD07A -> transparent black) for zero-cost exterior light pools & lantern halos
  const radialGlowTex = makeCanvasTex((ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0.0, 'rgba(255, 208, 122, 1.0)');
    g.addColorStop(0.35, 'rgba(255, 185, 90, 0.55)');
    g.addColorStop(0.75, 'rgba(255, 150, 50, 0.14)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });

  // Separate world-UV flagstone texture (repeat 1x1 so dynamic strip UVs tile crisply without stretching)
  const rampFlagstoneTex = flagstoneTex.clone();
  rampFlagstoneTex.needsUpdate = true;
  rampFlagstoneTex.wrapS = THREE.RepeatWrapping;
  rampFlagstoneTex.wrapT = THREE.RepeatWrapping;
  rampFlagstoneTex.repeat.set(1, 1);

  return {
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9, metalness: 0.04 }),
    coping: new THREE.MeshStandardMaterial({ color: 0xa49e93, roughness: 0.85, metalness: 0.04 }),
    rusticStone: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xc8c3b8, roughness: 0.94, metalness: 0.03 }),
    earthenRoof: new THREE.MeshStandardMaterial({ map: rammedEarthTex, roughness: 0.95, metalness: 0.02 }),
    reedMat: new THREE.MeshStandardMaterial({ color: 0xc9b07a, roughness: 0.92 }),
    apricotDry: new THREE.MeshStandardMaterial({ color: 0xe89a2c, roughness: 0.72 }),
    catorTimber: new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.86 }),
    doorWood: new THREE.MeshStandardMaterial({ color: 0x5a361e, roughness: 0.78 }),
    lanternGlow: new THREE.MeshStandardMaterial({ color: 0xffe8b0, emissive: 0xffa834, emissiveIntensity: 2.2, roughness: 0.25 }),
    timber: new THREE.MeshStandardMaterial({ color: 0x7a5033, roughness: 0.82 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x4b3424, roughness: 0.92 }),
    carved: new THREE.MeshStandardMaterial({ color: 0x8f5e3a, roughness: 0.78 }),
    slate: new THREE.MeshStandardMaterial({ map: slateTex, roughness: 0.82, metalness: 0.08 }),
    ridgeCap: new THREE.MeshStandardMaterial({ color: 0x2c333b, roughness: 0.75, metalness: 0.14 }),
    paver: new THREE.MeshStandardMaterial({
      map: flagstoneTex,
      roughness: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    }),
    rampPaver: new THREE.MeshStandardMaterial({
      map: rampFlagstoneTex,
      roughness: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    }),
    curbStone: new THREE.MeshStandardMaterial({ color: 0x8a867d, roughness: 0.88 }),
    carPaint: [
      new THREE.MeshStandardMaterial({ color: 0x2f3b47, roughness: 0.35, metalness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.32, metalness: 0.45 }),
      new THREE.MeshStandardMaterial({ color: 0x7c2e2a, roughness: 0.38, metalness: 0.5 })
    ],
    carTire: new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.85 }),
    plasterTones: [
      new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xece4d6, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xe2d8c7, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xddd0ba, roughness: 0.9 })
    ],
    glass: new THREE.MeshStandardMaterial({ color: 0x4a6275, emissive: 0xffb95a, emissiveIntensity: 0.08, roughness: 0.14, metalness: 0.45 }),
    glassWarmA: new THREE.MeshStandardMaterial({ color: 0x4a6275, emissive: 0xffb95a, emissiveIntensity: 0.08, roughness: 0.14, metalness: 0.45 }),
    glassWarmB: new THREE.MeshStandardMaterial({ color: 0x4a6275, emissive: 0xffc670, emissiveIntensity: 0.08, roughness: 0.14, metalness: 0.45 }),
    skylight: new THREE.MeshStandardMaterial({ color: 0x4a6275, emissive: 0xffb95a, emissiveIntensity: 0.1, roughness: 0.14, metalness: 0.4, transparent: true, opacity: 0.88 }),
    glowPool: new THREE.MeshBasicMaterial({
      map: radialGlowTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    lanternHalo: new THREE.MeshBasicMaterial({
      color: 0xffd07a,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    lawn: new THREE.MeshStandardMaterial({ color: 0x5d8f46, roughness: 0.92 }),
    moundGreen: new THREE.MeshStandardMaterial({ color: 0x4b7a3b, roughness: 0.88 }),
    blossomWhite: new THREE.MeshStandardMaterial({ color: 0xf7dce4, roughness: 0.8 }),
    blossomBlush: new THREE.MeshStandardMaterial({ color: 0xeca5bc, roughness: 0.82 }),
    leafGreen: new THREE.MeshStandardMaterial({ color: 0x6b9b54, roughness: 0.84 }),
    shrub: new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.88 }),
    flowerBase: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 })
  };
}
type Palette = ReturnType<typeof createPalette>;

function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  cast = false
): THREE.Mesh {
  const m = new THREE.Mesh(UNIT_BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Builds a solid 3D sloped stone ramp connecting exact yard elevation (from.y) smoothly down to
 * exact road curb/sidewalk elevation (to.y) with dressed-stone retaining side cheeks so it NEVER floats!
 */
function buildSlopedRampGroup(
  world: WorldGrid,
  from: THREE.Vector3,
  to: THREE.Vector3,
  width: number,
  topMat: THREE.Material,
  sideMat: THREE.Material,
  curbMat: THREE.Material,
  stepped = false
): THREE.Group | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.35 || len > 26.0) return null;
  const rx = -dz / len;
  const rz = dx / len;
  const hw = width * 0.5;
  const g = new THREE.Group();

  const steps = Math.max(4, Math.ceil(len / 0.9));
  const topPos: number[] = [];
  const topUv: number[] = [];
  const topIdx: number[] = [];
  const sidePos: number[] = [];
  const sideIdx: number[] = [];
  const curbPos: number[] = [];
  const curbIdx: number[] = [];
  const tileScale = 2.4;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const smoothT = t * t * (3 - 2 * t);
    const cx = from.x + dx * t;
    const cz = from.z + dz * t;
    const lx = cx - rx * hw;
    const lz = cz - rz * hw;
    const rvx = cx + rx * hw;
    const rvz = cz + rz * hw;
    const deckY = from.y * (1 - smoothT) + to.y * smoothT + 0.06;
    const botL = Math.min(deckY - 0.3, world.getInterpolatedHeight(lx, lz) - 0.8);
    const botR = Math.min(deckY - 0.3, world.getInterpolatedHeight(rvx, rvz) - 0.8);

    topPos.push(lx, deckY, lz, rvx, deckY, rvz);
    topUv.push(0, (t * len) / tileScale, width / tileScale, (t * len) / tileScale);
    sidePos.push(lx, deckY, lz, lx, botL, lz, rvx, deckY, rvz, rvx, botR, rvz);

    // Raised stone curb borders (0.12m wide, 0.08m tall) along both sides
    const cY = deckY + 0.08;
    curbPos.push(
      lx - rx * 0.12, cY, lz - rz * 0.12,
      lx, cY, lz,
      rvx, cY, rvz,
      rvx + rx * 0.12, cY, rvz + rz * 0.12
    );

    if (i < steps) {
      const a = i * 2;
      topIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      const s = i * 4;
      sideIdx.push(s, s + 4, s + 1, s + 1, s + 4, s + 5);
      sideIdx.push(s + 2, s + 3, s + 6, s + 3, s + 7, s + 6);
      curbIdx.push(s, s + 1, s + 4, s + 1, s + 5, s + 4);
      curbIdx.push(s + 2, s + 3, s + 6, s + 3, s + 7, s + 6);
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
  topGeo.setIndex(topIdx);
  topGeo.computeVertexNormals();
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = true;
  g.add(topMesh);

  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
  sideGeo.setIndex(sideIdx);
  sideGeo.computeVertexNormals();
  const sideMesh = new THREE.Mesh(sideGeo, sideMat);
  sideMesh.castShadow = true;
  sideMesh.receiveShadow = true;
  g.add(sideMesh);

  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
  curbGeo.setIndex(curbIdx);
  curbGeo.computeVertexNormals();
  const curbMesh = new THREE.Mesh(curbGeo, curbMat);
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  g.add(curbMesh);

  const dy = Math.abs(from.y - to.y);
  if (stepped && dy > 0.45) {
    const treadCount = Math.min(12, Math.max(3, Math.round(dy / 0.22)));
    const ang = Math.atan2(dx, dz);
    for (let s = 0; s < treadCount; s++) {
      const t = (s + 0.5) / treadCount;
      const sx = from.x + dx * t;
      const sz = from.z + dz * t;
      const sy = from.y * (1 - t) + to.y * t + 0.08;
      const tread = new THREE.Mesh(UNIT_BOX, topMat);
      tread.scale.set(width + 0.08, 0.16, (len / treadCount) * 0.92);
      tread.position.set(sx, sy, sz);
      tread.rotation.y = ang;
      tread.receiveShadow = true;
      g.add(tread);
    }
  }

  return g;
}

function buildTerrainStoneStrip(
  world: WorldGrid,
  from: THREE.Vector3,
  to: THREE.Vector3,
  width: number,
  mat: THREE.Material,
  yOffset = 0.06
): THREE.Mesh | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.35 || len > 24.0) return null;
  const rx = -dz / len;
  const rz = dx / len;
  const hw = width * 0.5;
  const steps = Math.max(3, Math.ceil(len / 1.0));
  const pos: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = from.x + dx * t;
    const cz = from.z + dz * t;
    const lx = cx - rx * hw;
    const lz = cz - rz * hw;
    const rvx = cx + rx * hw;
    const rvz = cz + rz * hw;
    pos.push(
      lx,
      world.getInterpolatedHeight(lx, lz) + yOffset,
      lz,
      rvx,
      world.getInterpolatedHeight(rvx, rvz) + yOffset,
      rvz
    );
    if (i < steps) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Self-contained Ploppable Northern Pakistan (Hunza) Housing Manager:
 * - Single shared parametric 6-group builder for Small / Medium / Large tiers
 * - InstancedMesh for repeated flowers & timber posts + cached unit geometries & materials
 * - Automatic 3m stone driveway + 1.4m footpath snapping to nearest road (within 20m)
 * - Smooth 250ms zoom/inspect roof cutaway (<=35m) with shared warm bukhari PointLight
 */
export class HousingManager {
  readonly group = new THREE.Group();
  readonly housesGroup = new THREE.Group();
  readonly previewGroup = new THREE.Group();
  readonly houses = new Map<number, HunzaHouseInstance>();

  private readonly world: WorldGrid;
  private readonly roadNet: RoadNetwork;
  private readonly p: Palette;
  private readonly bukhariLight: THREE.PointLight;
  private readonly hallFillLight: THREE.PointLight;
  private readonly bedLights: THREE.PointLight[];
  private readonly bathLights: THREE.PointLight[];
  private readonly nightGlowGroups: THREE.Group[] = [];
  private flickerTime = 0;
  private nextId = 1;
  private clickedHouseId: number | null = null;
  private clickedAtDist = 0;

  private readonly ghostOkMat = new THREE.MeshBasicMaterial({ color: 0x3ee2b4, transparent: true, opacity: 0.36, depthWrite: false });
  private readonly ghostBadMat = new THREE.MeshBasicMaterial({ color: 0xff5757, transparent: true, opacity: 0.38, depthWrite: false });
  private readonly ghostPathMat = new THREE.MeshBasicMaterial({
    color: 0x62f2d2,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  constructor(world: WorldGrid, roadNet: RoadNetwork) {
    this.world = world;
    this.roadNet = roadNet;
    this.p = createPalette();
    // Pooled multi-zone cutaway interior PointLights (active ONLY when a house is open at night — zero cost on closed houses!)
    this.bukhariLight = new THREE.PointLight(0xff7a1a, 0, 7.5, 1.8);
    this.hallFillLight = new THREE.PointLight(0xffd494, 0, 12.0, 1.5);
    this.bedLights = [
      new THREE.PointLight(0xffc878, 0, 7.5, 1.6),
      new THREE.PointLight(0xffc878, 0, 7.5, 1.6),
      new THREE.PointLight(0xffc878, 0, 7.5, 1.6)
    ];
    this.bathLights = [
      new THREE.PointLight(0xe6f2ff, 0, 5.5, 1.7),
      new THREE.PointLight(0xe6f2ff, 0, 5.5, 1.7)
    ];
    for (const l of [this.bukhariLight, this.hallFillLight, ...this.bedLights, ...this.bathLights]) {
      l.visible = false;
    }
    this.group.add(
      this.housesGroup,
      this.previewGroup,
      this.bukhariLight,
      this.hallFillLight,
      ...this.bedLights,
      ...this.bathLights
    );
  }

  getTotalHouseCount(): number {
    return this.houses.size;
  }

  getTotalResidentCapacity(): number {
    let sum = 0;
    for (const h of this.houses.values()) sum += h.capacity;
    return sum;
  }

  private toWorld(x: number, y: number, z: number, yaw: number, lx: number, ly: number, lz: number): THREE.Vector3 {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return new THREE.Vector3(x + lx * c + lz * s, y + ly, z - lx * s + lz * c);
  }

  private findNearestRoad(wx: number, wz: number, maxRange = 20.0): NearestRoadAttachment | null {
    let bestD = maxRange;
    let best: NearestRoadAttachment | null = null;
    for (const seg of this.roadNet.segments.values()) {
      if (seg.isBridge) continue;
      const steps = Math.max(8, Math.ceil(seg.length / 2.0));
      for (let i = 0; i <= steps; i++) {
        const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / steps);
        const d = Math.hypot(wx - pt.x, wz - pt.z);
        if (d < bestD) {
          bestD = d;
          const sN = this.roadNet.nodes.get(seg.startNodeId);
          const eN = this.roadNet.nodes.get(seg.endNodeId);
          const dS = sN ? Math.hypot(wx - sN.x, wz - sN.z) : Infinity;
          const dE = eN ? Math.hypot(wx - eN.x, wz - eN.z) : Infinity;
          best = {
            segmentId: seg.id,
            nodeId: dS <= dE ? seg.startNodeId : seg.endNodeId,
            faceRoadYaw: Math.atan2(pt.x - wx, pt.z - wz),
            distance: d
          };
        }
      }
    }
    return best;
  }

  private projectToRoadEdge(segId: number, ax: number, az: number, edge: 'curb' | 'sidewalk'): THREE.Vector3 | null {
    const seg = this.roadNet.segments.get(segId);
    if (!seg) return null;
    const spec = ROAD_SPECS[seg.type];
    const off = edge === 'curb' ? spec.asphaltHalfWidth : spec.asphaltHalfWidth + spec.sidewalkWidth;
    let bestD = Infinity;
    let bestPt: THREE.Vector3 | null = null;
    const steps = Math.max(10, Math.ceil(seg.length / 1.5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
      const d = Math.hypot(ax - pt.x, az - pt.z);
      if (d < bestD) {
        bestD = d;
        const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tl = Math.hypot(tan.x, tan.z) || 1;
        const rx = -tan.z / tl;
        const rz = tan.x / tl;
        const side = (ax - pt.x) * rx + (az - pt.z) * rz >= 0 ? 1 : -1;
        bestPt = new THREE.Vector3(pt.x + rx * side * off, pt.y, pt.z + rz * side * off);
      }
    }
    return bestPt;
  }

  validatePlacement(
    tier: HouseTier,
    wx: number,
    wz: number,
    manualYaw: number,
    autoFaceRoad: boolean
  ): HousePlacementCheck {
    const spec = HOUSE_TIER_SPECS[tier];
    const roadAttachment = this.findNearestRoad(wx, wz, 20.0);
    const yaw = (autoFaceRoad && roadAttachment ? roadAttachment.faceRoadYaw : 0) + manualYaw;
    const hw = spec.plotW * 0.5;
    const hd = spec.plotD * 0.5;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const bound = this.world.worldSize * 0.47;

    const pts: Array<[number, number]> = [
      [wx, wz],
      [wx - hw * c - hd * s, wz + hw * s - hd * c],
      [wx + hw * c - hd * s, wz - hw * s - hd * c],
      [wx - hw * c + hd * s, wz + hw * s + hd * c],
      [wx + hw * c + hd * s, wz - hw * s + hd * c]
    ];

    let maxY = -Infinity;
    let minY = Infinity;
    for (const [px, pz] of pts) {
      if (Math.abs(px) > bound || Math.abs(pz) > bound) {
        return { valid: false, reason: 'Outside valley bounds', x: wx, y: 5, z: wz, yaw, roadAttachment };
      }
      const smp = this.world.sampleAtWorld(px, pz);
      const h = this.world.getInterpolatedHeight(px, pz);
      maxY = Math.max(maxY, h);
      minY = Math.min(minY, h);
      if (smp.waterDepth > 0.12) {
        return { valid: false, reason: 'Blocked by river water', x: wx, y: maxY, z: wz, yaw, roadAttachment };
      }
      if (smp.slope > 0.5) {
        return { valid: false, reason: 'Slope too steep', x: wx, y: maxY, z: wz, yaw, roadAttachment };
      }
    }

    // Anchor house yard elevation close to road curb height when near a road so plinth never towers as a cliff!
    let y = (maxY + minY) * 0.5 + 0.25;
    if (roadAttachment) {
      const curbRef = this.projectToRoadEdge(roadAttachment.segmentId, wx, wz, 'curb');
      if (curbRef) {
        const curbY = Math.max(curbRef.y, this.world.getInterpolatedHeight(curbRef.x, curbRef.z));
        y = THREE.MathUtils.clamp(y, curbY - 1.1, curbY + 1.55);
      }
    }
    if (maxY - minY > 3.6) {
      return { valid: false, reason: 'Terrain too uneven', x: wx, y, z: wz, yaw, roadAttachment };
    }

    const clearR = Math.max(hw, hd) * 0.88;
    for (const seg of this.roadNet.segments.values()) {
      const rSpec = ROAD_SPECS[seg.type];
      const minC = rSpec.asphaltHalfWidth + rSpec.sidewalkWidth + clearR * 0.72;
      const steps = Math.max(6, Math.ceil(seg.length / 2.5));
      for (let i = 0; i <= steps; i++) {
        const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / steps);
        if (Math.hypot(wx - pt.x, wz - pt.z) < minC) {
          return { valid: false, reason: 'Overlaps road or sidewalk', x: wx, y, z: wz, yaw, roadAttachment };
        }
      }
    }

    for (const h of this.houses.values()) {
      const eSpec = HOUSE_TIER_SPECS[h.tier];
      const minD = (Math.max(spec.plotW, spec.plotD) + Math.max(eSpec.plotW, eSpec.plotD)) * 0.48;
      if (Math.hypot(wx - h.x, wz - h.z) < minD) {
        return { valid: false, reason: 'Overlaps existing house', x: wx, y, z: wz, yaw, roadAttachment };
      }
    }

    return {
      valid: true,
      reason: roadAttachment
        ? `${spec.label} · Auto-attaches driveway & footpath`
        : `${spec.label} · Click to place (Q/E rotate)`,
      x: wx,
      y,
      z: wz,
      yaw,
      roadAttachment
    };
  }

  hidePreview(): void {
    this.previewGroup.traverse((o) => {
      if (o instanceof THREE.LineSegments) o.geometry?.dispose();
    });
    while (this.previewGroup.children.length > 0) this.previewGroup.remove(this.previewGroup.children[0]);
  }

  updatePreview(tier: HouseTier, check: HousePlacementCheck): void {
    this.hidePreview();
    const spec = HOUSE_TIER_SPECS[tier];
    const mat = check.valid ? this.ghostOkMat : this.ghostBadMat;
    const g = new THREE.Group();
    g.position.set(check.x, check.y, check.z);
    g.rotation.y = check.yaw;

    box(g, spec.plotW, 0.35, spec.plotD, 0, 0.175, 0, mat);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(spec.plotW, 0.35, spec.plotD)),
      new THREE.LineBasicMaterial({ color: check.valid ? 0x3ee2b4 : 0xff5757 })
    );
    edges.position.y = 0.175;
    g.add(edges);
    box(g, spec.bodyW, 3.0, spec.bodyD, spec.bodyOffsetX, 1.9, spec.bodyOffsetZ, mat);
    const arrow = new THREE.Mesh(UNIT_CONE4, mat);
    arrow.scale.set(0.65, 1.25, 0.65);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 0.45, spec.plotD * 0.5 + 0.9);
    g.add(arrow);
    this.previewGroup.add(g);

    if (check.valid && check.roadAttachment) {
      const cpW = spec.carSlots === 2 ? 5.2 : 3.2;
      const cpX = spec.plotW * 0.5 - cpW * 0.5 - 0.35;
      const dMouth = this.toWorld(check.x, check.y, check.z, check.yaw, cpX, 0, spec.plotD * 0.5);
      const gMouth = this.toWorld(check.x, check.y, check.z, check.yaw, spec.bodyOffsetX, 0, spec.plotD * 0.5);
      const curbPt = this.projectToRoadEdge(check.roadAttachment.segmentId, dMouth.x, dMouth.z, 'curb');
      const swPt = this.projectToRoadEdge(check.roadAttachment.segmentId, gMouth.x, gMouth.z, 'sidewalk');
      if (curbPt) {
        const ds = buildTerrainStoneStrip(this.world, dMouth, curbPt, 3.0, this.ghostPathMat, 0.1);
        if (ds) this.previewGroup.add(ds);
      }
      if (swPt) {
        const fs = buildTerrainStoneStrip(this.world, gMouth, swPt, 1.4, this.ghostPathMat, 0.1);
        if (fs) this.previewGroup.add(fs);
      }
    }
  }

  placeHouse(tier: HouseTier, check: HousePlacementCheck): HunzaHouseInstance | null {
    if (!check.valid) return null;
    if (tier === 'modern_villa') return this.placeModernVilla(check);
    const spec = HOUSE_TIER_SPECS[tier];
    const id = this.nextId++;
    const p = this.p;
    const { plotW, plotD, bodyW, bodyD, bodyOffsetX: bx, bodyOffsetZ: bz } = spec;
    const wallH = 2.8;
    const wallT = 0.24;
    const floorY = 0.42;

    const root = new THREE.Group();
    const foundationGroup = new THREE.Group();
    const yardGroup = new THREE.Group();
    const connectorsGroup = new THREE.Group();
    const interiorGroup = new THREE.Group();
    const backWallsGroup = new THREE.Group();
    const frontWallsGroup = new THREE.Group();
    const roofGroup = new THREE.Group();
    yardGroup.add(connectorsGroup);
    root.add(foundationGroup, yardGroup, interiorGroup, backWallsGroup, frontWallsGroup, roofGroup);

    this.gradeTerrainPad(check, plotW, plotD);

    // 1. FOUNDATION GROUP (3.5m deep dressed mountain stone plinth, veranda slab & stone steps)
    box(foundationGroup, plotW, 3.5, plotD, 0, -1.75, 0, p.stone, true);
    box(foundationGroup, bodyW + 0.28, floorY + 0.4, bodyD + 0.28, bx, floorY * 0.5 - 0.2, bz, p.stone, true);
    const verD = 1.65;
    const verW = Math.min(bodyW * 0.72, 5.2);
    const verZ = bz + bodyD * 0.5 + verD * 0.5;
    box(foundationGroup, verW, floorY, verD, bx, floorY * 0.5, verZ, p.stone);
    for (let s = 0; s < 3; s++) {
      const sh = floorY * ((3 - s) / 3);
      box(foundationGroup, 2.0, sh, 0.36, bx, sh * 0.5, bz + bodyD * 0.5 + verD + 0.18 + s * 0.34, p.paver);
    }

    // 2. YARD GROUP (Veranda, Instanced Posts, Car Porch, Stone Wall, Lawn, Instanced Flowers & Apricot Tree)
    box(yardGroup, plotW - 0.3, 0.08, plotD - 0.3, 0, 0.04, 0, p.paver);

    // Collect unobstructed veranda posts + stone post bases + angled knee braces + balustrade + sloped porch roof!
    const postPositions: Array<[number, number, number, number]> = [];
    const postZ = bz + bodyD * 0.5 + verD - 0.18;
    const verPostXs = [bx - verW * 0.46, bx - 1.45, bx + 1.45, bx + verW * 0.46];
    const vBeamMat = spec.isTraditional ? p.catorTimber : p.carved;
    for (const vpx of verPostXs) {
      postPositions.push([vpx, floorY + 1.24, postZ, 2.2]);
      // Dressed stone post base + angled decorative wooden knee braces
      box(yardGroup, 0.34, 0.28, 0.34, vpx, floorY + 0.14, postZ, p.stone);
      for (const bSide of [-1, 1]) {
        const kb = box(yardGroup, 0.46, 0.08, 0.1, vpx + bSide * 0.2, floorY + 2.16, postZ, p.timber);
        kb.rotation.z = bSide * 0.72;
      }
    }
    box(yardGroup, verW + 0.24, 0.22, 0.24, bx, floorY + 2.38, postZ, vBeamMat, true);
    // Sloped timber & charcoal slate veranda porch roof overhang
    const verRoof = box(yardGroup, verW + 0.55, 0.12, verD + 0.48, bx, floorY + 2.56, verZ + 0.08, p.slate, true);
    verRoof.rotation.x = 0.16;
    const verFascia = box(yardGroup, verW + 0.6, 0.12, 0.08, bx, floorY + 2.42, postZ + 0.3, vBeamMat);
    verFascia.rotation.x = 0.16;
    // Low carved wooden balustrade railings on left & right sides (leaving central entrance steps wide open!)
    for (const rSide of [-1, 1]) {
      const railSpan = verW * 0.46 - 1.45;
      if (railSpan > 0.35) {
        const rxMid = bx + rSide * (1.45 + railSpan * 0.5);
        box(yardGroup, railSpan, 0.08, 0.1, rxMid, floorY + 0.86, postZ, vBeamMat);
        box(yardGroup, railSpan, 0.06, 0.08, rxMid, floorY + 0.24, postZ, p.timber);
        const balCount = Math.max(2, Math.floor(railSpan / 0.36));
        for (let bi = 0; bi < balCount; bi++) {
          const balX = rxMid - railSpan * 0.42 + (railSpan * 0.84 * bi) / Math.max(1, balCount - 1);
          box(yardGroup, 0.06, 0.58, 0.06, balX, floorY + 0.55, postZ, p.timber);
        }
      }
    }
    // Warm glowing hanging lantern centered under veranda roof + wooden planter box beside steps
    box(yardGroup, 0.04, 0.28, 0.04, bx, floorY + 2.34, verZ + 0.25, p.catorTimber);
    box(yardGroup, 0.2, 0.24, 0.2, bx, floorY + 2.12, verZ + 0.25, p.lanternGlow);

    // Zero-PointLight exterior night glow pools & soft lantern halo shells (additive radial texture, hidden during daytime!)
    const nightGlowG = new THREE.Group();
    nightGlowG.visible = false;
    const addGlowPool = (gx: number, gy: number, gz: number, size: number) => {
      const gp = new THREE.Mesh(UNIT_GLOW_PLANE, p.glowPool);
      gp.rotation.x = -Math.PI / 2;
      gp.scale.set(size, size, 1);
      gp.position.set(gx, gy, gz);
      nightGlowG.add(gp);
    };
    const addLanternHalo = (hx: number, hy: number, hz: number, r = 0.42) => {
      const hl = new THREE.Mesh(UNIT_HALO, p.lanternHalo);
      hl.scale.setScalar(r);
      hl.position.set(hx, hy, hz);
      nightGlowG.add(hl);
    };
    // Veranda lantern halo + warm porch floor light pool + flanking front door sconce halos & window yard spill
    addLanternHalo(bx, floorY + 2.12, verZ + 0.25, 0.55);
    addGlowPool(bx, floorY + 0.03, verZ + 0.15, 4.4);
    for (const sSide of [-1, 1]) {
      addLanternHalo(bx + sSide * 1.07, floorY + 1.88, bz + bodyD * 0.5 + 0.12, 0.36);
      addGlowPool(bx + sSide * 1.07, floorY + 0.03, bz + bodyD * 0.5 + 0.55, 2.2);
      // Warm window light spill onto front courtyard/lawn
      addGlowPool(bx + sSide * (bodyW * 0.32), 0.15, bz + bodyD * 0.5 + 2.2, 3.4);
    }
    yardGroup.add(nightGlowG);
    this.nightGlowGroups.push(nightGlowG);

    box(yardGroup, 0.52, 0.36, 0.44, bx - 1.38, 0.22, bz + bodyD * 0.5 + verD + 0.42, p.timber);
    const plLeaf = new THREE.Mesh(UNIT_BLOSSOM, p.moundGreen);
    plLeaf.scale.set(0.26, 0.22, 0.22);
    plLeaf.position.set(bx - 1.38, 0.5, bz + bodyD * 0.5 + verD + 0.42);
    yardGroup.add(plLeaf);

    // Wooden veranda bench flush against front exterior wall (zero narrow gap behind bench!)
    const benchLocalZ = bodyD * 0.5 + 0.24;
    box(yardGroup, 1.35, 0.38, 0.44, bx - verW * 0.34, floorY + 0.19, bz + benchLocalZ, p.timber);
    for (let l = 0; l < 4; l++) {
      const fw = new THREE.Mesh(UNIT_CYL, p.timber);
      fw.scale.set(0.14, 0.55, 0.14);
      fw.rotation.z = Math.PI / 2;
      fw.position.set(bx + verW * 0.34, floorY + 0.1 + (l % 2) * 0.13, verZ - 0.3 + Math.floor(l / 2) * 0.14);
      yardGroup.add(fw);
    }

    // Real Timber Car Porch (+X flank: stone post bases, angled knee braces, rafters + solid charcoal slate roof deck!)
    const cpW = spec.carSlots === 2 ? 5.2 : 3.4;
    const cpD = 4.8;
    const cpX = plotW * 0.5 - cpW * 0.5 - 0.35;
    const cpZ = plotD * 0.5 - cpD * 0.5 - 0.35;
    box(yardGroup, cpW, 0.1, cpD, cpX, 0.06, cpZ, p.paver);
    box(yardGroup, 0.32, 0.62, cpD, cpX + cpW * 0.5 - 0.16, 0.31, cpZ, p.stone);
    box(yardGroup, 0.4, 0.08, cpD + 0.06, cpX + cpW * 0.5 - 0.16, 0.65, cpZ, p.coping);
    if (tier !== 'small' && !spec.isTraditional) {
      const cpH = 2.45;
      for (const sx of [-cpW * 0.46, cpW * 0.46]) {
        for (const sz of [-cpD * 0.44, 0, cpD * 0.44]) {
          postPositions.push([cpX + sx, cpH * 0.5 + 0.12, cpZ + sz, cpH - 0.24]);
          box(yardGroup, 0.34, 0.32, 0.34, cpX + sx, 0.16, cpZ + sz, p.stone); // Stone post base
          const kb = box(yardGroup, 0.09, 0.09, 0.46, cpX + sx, cpH - 0.18, cpZ + sz + (sz >= 0 ? -0.18 : 0.18), p.timber);
          kb.rotation.x = sz >= 0 ? 0.72 : -0.72;
        }
        box(yardGroup, 0.18, 0.2, cpD + 0.2, cpX + sx, cpH + 0.06, cpZ, p.carved);
      }
      for (let r = 0; r < 6; r++) {
        const rz = cpZ - cpD * 0.45 + (cpD * 0.9 * r) / 5;
        const rL = box(yardGroup, cpW * 0.58, 0.12, 0.12, cpX - cpW * 0.24, cpH + 0.42, rz, p.timber, true);
        rL.rotation.z = 0.28;
        const rR = box(yardGroup, cpW * 0.58, 0.12, 0.12, cpX + cpW * 0.24, cpH + 0.42, rz, p.timber, true);
        rR.rotation.z = -0.28;
      }
      box(yardGroup, 0.16, 0.16, cpD + 0.24, cpX, cpH + 0.72, cpZ, p.carved);
      // Solid pitched charcoal slate roof deck resting cleanly on top of carport rafters!
      const deckL = box(yardGroup, cpW * 0.62, 0.09, cpD + 0.44, cpX - cpW * 0.25, cpH + 0.52, cpZ, p.slate, true);
      deckL.rotation.z = 0.28;
      const deckR = box(yardGroup, cpW * 0.62, 0.09, cpD + 0.44, cpX + cpW * 0.25, cpH + 0.52, cpZ, p.slate, true);
      deckR.rotation.z = -0.28;

      // Low-poly parked car sitting neatly inside the car porch on occupied Medium & Large houses
      const carG = new THREE.Group();
      carG.position.set(cpX - (spec.carSlots === 2 ? 1.15 : 0), 0.12, cpZ);
      const carMat = p.carPaint[id % p.carPaint.length];
      box(carG, 1.72, 0.54, 3.65, 0, 0.44, 0, carMat, true);
      box(carG, 1.48, 0.46, 1.85, 0, 0.88, -0.15, carMat, true);
      box(carG, 1.52, 0.34, 1.55, 0, 0.88, -0.15, p.glass);
      box(carG, 1.54, 0.12, 0.06, 0, 0.46, 1.83, p.lanternGlow);
      for (const wx of [-0.82, 0.82]) {
        for (const wz of [-1.15, 1.15]) {
          const wh = new THREE.Mesh(UNIT_CYL, p.carTire);
          wh.scale.set(0.56, 0.24, 0.56);
          wh.rotation.z = Math.PI / 2;
          wh.position.set(wx, 0.28, wz);
          carG.add(wh);
        }
      }
      yardGroup.add(carG);
    }

    const postsInst = new THREE.InstancedMesh(UNIT_BOX, p.carved, postPositions.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < postPositions.length; i++) {
      dummy.position.set(postPositions[i][0], postPositions[i][1], postPositions[i][2]);
      dummy.scale.set(0.17, postPositions[i][3], 0.17);
      dummy.updateMatrix();
      postsInst.setMatrixAt(i, dummy.matrix);
    }
    postsInst.castShadow = true;
    postsInst.instanceMatrix.needsUpdate = true;
    yardGroup.add(postsInst);

    // Dressed Stone Perimeter Wall + Flat Coping Capstones (#A49E93) + Chunky Gate Piers w/ Warm Gate Lamp!
    const gardenW = Math.max(2.6, plotW * 0.5 + bx - bodyW * 0.5 - 0.4);
    box(yardGroup, gardenW, 0.1, plotD - 1.4, -plotW * 0.5 + gardenW * 0.5 + 0.35, 0.08, 0.4, p.lawn);
    box(yardGroup, plotW * 0.34, 0.1, 1.8, bx - 1.6, 0.08, plotD * 0.5 - 1.25, p.lawn);

    const addWallWithCoping = (w: number, d: number, x: number, z: number) => {
      box(yardGroup, w, 0.64, d, x, 0.32, z, p.stone, true);
      box(yardGroup, w + 0.08, 0.09, d + 0.08, x, 0.685, z, p.coping);
    };
    addWallWithCoping(0.34, plotD - 0.2, -plotW * 0.5 + 0.18, 0);
    addWallWithCoping(plotW - 0.2, 0.34, 0, -plotD * 0.5 + 0.18);
    addWallWithCoping(plotW * 0.32, 0.34, -plotW * 0.33, plotD * 0.5 - 0.18);

    // Chunky stone gate piers flanking footpath gate & driveway opening + warm exterior gate lamp
    const addGatePier = (px: number, pz: number, withLamp = false, withPlaque = false) => {
      box(yardGroup, 0.56, 1.15, 0.56, px, 0.575, pz, p.stone, true);
      box(yardGroup, 0.68, 0.12, 0.68, px, 1.21, pz, p.coping);
      if (withPlaque) {
        box(yardGroup, 0.28, 0.14, 0.04, px, 0.86, pz + 0.29, p.apricotDry);
      }
      if (withLamp) {
        box(yardGroup, 0.18, 0.26, 0.18, px, 1.4, pz, p.lanternGlow);
        box(yardGroup, 0.24, 0.06, 0.24, px, 1.55, pz, p.catorTimber);
        addLanternHalo(px, 1.4, pz, 0.48);
        addGlowPool(px, 0.12, pz + 0.35, 3.0);
      }
    };
    const fzEdge = plotD * 0.5 - 0.22;
    addGatePier(bx - 1.05, fzEdge, true, true);
    addGatePier(bx + 1.05, fzEdge, false, false);
    addGatePier(cpX - cpW * 0.5 - 0.24, fzEdge, false, false);
    addGatePier(cpX + cpW * 0.5 + 0.1, fzEdge, true, false);

    // Upgraded Branching Apricot Blossom Tree (tapered trunk, 3 angled branches, 10 varied blossom & leaf clusters)
    if (spec.hasCourtyard) {
      const treeG = new THREE.Group();
      treeG.position.set(-plotW * 0.5 + 1.35, 0.08, plotD * 0.5 - 2.65);
      treeG.rotation.y = (id * 1.37) % (Math.PI * 2);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 1.65, 7), p.bark);
      trunk.position.y = 0.82;
      trunk.castShadow = true;
      treeG.add(trunk);
      const branches: Array<[number, number, number, number, number]> = [
        [-0.36, 1.72, 0.22, 0.45, 0.55],
        [0.38, 1.78, -0.18, -0.48, -0.45],
        [0.08, 1.85, 0.34, 0.42, -0.35]
      ];
      for (const [bxp, byp, bzp, rx, rz] of branches) {
        const br = new THREE.Mesh(UNIT_CYL, p.bark);
        br.scale.set(0.12, 0.95, 0.12);
        br.position.set(bxp, byp, bzp);
        br.rotation.set(rx, 0, rz);
        treeG.add(br);
      }
      const clusters: Array<[number, number, number, number, THREE.Material]> = [
        [0, 2.48, 0, 0.52, p.blossomWhite],
        [-0.62, 2.18, 0.38, 0.44, p.blossomBlush],
        [0.64, 2.24, -0.34, 0.46, p.blossomWhite],
        [0.18, 2.74, 0.36, 0.42, p.blossomBlush],
        [-0.38, 2.58, -0.35, 0.4, p.blossomWhite],
        [0.48, 2.52, 0.42, 0.38, p.blossomBlush],
        [-0.78, 1.98, -0.12, 0.34, p.leafGreen],
        [0.72, 1.96, 0.22, 0.34, p.leafGreen],
        [-0.12, 2.15, 0.65, 0.38, p.blossomWhite],
        [0.14, 2.28, -0.62, 0.36, p.blossomBlush],
        [0.0, 2.02, 0.12, 0.32, p.leafGreen]
      ];
      for (const [cxp, cyp, czp, r, mat] of clusters) {
        const cl = new THREE.Mesh(UNIT_BLOSSOM, mat);
        cl.scale.setScalar(r);
        cl.position.set(cxp, cyp, czp);
        cl.castShadow = true;
        treeG.add(cl);
      }
      yardGroup.add(treeG);
    }

    // Lush Clustered Flower Patches: leafy green mound bases (#4B7A3B) topped with 5 varied blossom buds each!
    const patchCount = tier === 'small' ? 5 : 10;
    const budsPerPatch = 5;
    const moundsInst = new THREE.InstancedMesh(UNIT_BLOSSOM, p.moundGreen, patchCount);
    const flowersInst = new THREE.InstancedMesh(UNIT_FLOWER, p.flowerBase, patchCount * budsPerPatch);
    const cTmp = new THREE.Color();
    for (let pi = 0; pi < patchCount; pi++) {
      const alongLeft = pi < Math.ceil(patchCount * 0.65);
      const px = alongLeft
        ? -plotW * 0.5 + 0.78 + (pi % 2) * 0.34
        : -plotW * 0.42 + (pi - Math.ceil(patchCount * 0.65)) * 1.15;
      const pz = alongLeft
        ? -plotD * 0.34 + (pi / Math.max(1, Math.ceil(patchCount * 0.65) - 1)) * (plotD * 0.68)
        : plotD * 0.5 - 0.76;
      dummy.position.set(px, 0.16, pz);
      dummy.scale.set(0.46, 0.22, 0.42);
      dummy.updateMatrix();
      moundsInst.setMatrixAt(pi, dummy.matrix);

      for (let bi = 0; bi < budsPerPatch; bi++) {
        const ang = (bi / budsPerPatch) * Math.PI * 2 + pi * 0.7;
        const rad = bi === 0 ? 0.04 : 0.24;
        dummy.position.set(px + Math.cos(ang) * rad, 0.32 + (bi === 0 ? 0.06 : 0), pz + Math.sin(ang) * rad);
        dummy.scale.setScalar(0.8 + ((pi + bi) % 3) * 0.2);
        dummy.updateMatrix();
        const fi = pi * budsPerPatch + bi;
        flowersInst.setMatrixAt(fi, dummy.matrix);
        flowersInst.setColorAt(fi, cTmp.setHex(FLOWER_COLORS[(pi + bi) % FLOWER_COLORS.length]));
      }
    }
    moundsInst.instanceMatrix.needsUpdate = true;
    flowersInst.instanceMatrix.needsUpdate = true;
    if (flowersInst.instanceColor) flowersInst.instanceColor.needsUpdate = true;
    yardGroup.add(moundsInst, flowersInst);

    for (let s = 0; s < 5; s++) {
      const sh = new THREE.Mesh(UNIT_FLOWER, p.shrub);
      sh.scale.setScalar(2.2);
      sh.position.set(-plotW * 0.5 + 0.85, 0.28, -plotD * 0.34 + s * (plotD * 0.17));
      yardGroup.add(sh);
    }

    // 3. INTERIOR GROUP (Detailed room-by-room Hunza cultural interior)
    const ip = getInteriorPalette();
    interiorGroup.position.set(bx, floorY, bz);
    const interiorInfo = buildHunzaInterior(interiorGroup, spec, wallT, wallH);
    const bukX = interiorInfo.bukhariLocalX;
    const bukZ = interiorInfo.bukhariLocalZ;
    const kZ = interiorInfo.kitchenLocalZ;
    const bedSlots: THREE.Vector3[] = interiorInfo.bedLocalSlots.map(([lx, lz]) =>
      this.toWorld(check.x, check.y, check.z, check.yaw, bx + lx, floorY, bz + lz)
    );
    const bathroomSlots: THREE.Vector3[] = interiorInfo.bathroomLocalSlots.map(([lx, lz]) =>
      this.toWorld(check.x, check.y, check.z, check.yaw, bx + lx, floorY, bz + lz)
    );
    const floorDiningSlots: THREE.Vector3[] = interiorInfo.floorDiningLocalSlots.map(([lx, lz]) =>
      this.toWorld(check.x, check.y, check.z, check.yaw, bx + lx, floorY, bz + lz)
    );
    interiorGroup.visible = false;

    // 4. BACK WALLS GROUP (Real window cutouts + unified double-sided windows on back, left & right exterior walls!)
    const extWallMat = spec.isTraditional ? p.rusticStone : p.plasterTones[id % p.plasterTones.length];
    const beamMat = spec.isTraditional ? p.catorTimber : p.timber;
    const winW = spec.isTraditional ? 0.85 : 1.25;
    const winH = spec.isTraditional ? 0.68 : 0.95;

    // Subtle per-house/room window warm tone variation at night
    const houseGlassMat = id % 3 === 0 ? p.glass : id % 3 === 1 ? p.glassWarmA : p.glassWarmB;
    backWallsGroup.position.set(bx, floorY, bz);
    buildWallWithWindow(
      backWallsGroup,
      -bodyW * 0.5,
      -bodyD * 0.5 + wallT * 0.5,
      bodyW * 0.5,
      -bodyD * 0.5 + wallT * 0.5,
      wallH,
      wallT,
      extWallMat,
      ip.timberCap,
      beamMat,
      ip,
      interiorInfo.exteriorWindows.back,
      houseGlassMat,
      -1
    );
    buildWallWithWindow(
      backWallsGroup,
      -bodyW * 0.5 + wallT * 0.5,
      -bodyD * 0.5,
      -bodyW * 0.5 + wallT * 0.5,
      bodyD * 0.5,
      wallH,
      wallT,
      extWallMat,
      ip.timberCap,
      beamMat,
      ip,
      interiorInfo.exteriorWindows.left,
      p.glassWarmA,
      -1
    );
    buildWallWithWindow(
      backWallsGroup,
      bodyW * 0.5 - wallT * 0.5,
      -bodyD * 0.5,
      bodyW * 0.5 - wallT * 0.5,
      bodyD * 0.5,
      wallH,
      wallT,
      extWallMat,
      ip.timberCap,
      beamMat,
      ip,
      interiorInfo.exteriorWindows.right,
      p.glassWarmB,
      1
    );

    // 5. FRONT WALLS GROUP (Real double-sided front window cutouts + 1.5m x 2.2m double-leaf carved deodar door + lanterns!)
    frontWallsGroup.position.set(bx, floorY, bz);
    const doorW = 1.5;
    const doorH = 2.2;
    const fSideW = (bodyW - doorW) * 0.5;
    const frontZ = bodyD * 0.5 - wallT * 0.5;
    for (const side of [-1, 1]) {
      const xStart = side < 0 ? -bodyW * 0.5 : doorW * 0.5;
      const xEnd = side < 0 ? -doorW * 0.5 : bodyW * 0.5;
      const fx = (xStart + xEnd) * 0.5;
      const fWinOff = spec.hasHujra && side > 0 ? 2.5 : fSideW * 0.5;
      const fWinList = [{ offset: fWinOff, w: Math.min(winW, fSideW * 0.48), h: winH, sillY: 1.02 }];
      buildWallWithWindow(frontWallsGroup, xStart, frontZ, xEnd, frontZ, wallH, wallT, extWallMat, ip.timberCap, beamMat, ip, fWinList, side < 0 ? houseGlassMat : p.glassWarmB, 1);
      box(frontWallsGroup, fSideW, 0.14, 0.04, fx, 0.15, bodyD * 0.5 - wallT - 0.02, ip.baseboard);
      // Warm glowing exterior wall lanterns flanking the main entrance door
      const lx = side * (doorW * 0.5 + 0.32);
      box(frontWallsGroup, 0.12, 0.24, 0.12, lx, 1.88, bodyD * 0.5 + 0.08, ip.iron);
      box(frontWallsGroup, 0.08, 0.16, 0.08, lx, 1.88, bodyD * 0.5 + 0.1, p.lanternGlow);
    }
    // Overhead transom window & wall lintel above main door
    box(frontWallsGroup, doorW + 0.18, wallH - doorH - 0.34, wallT, 0, wallH - (wallH - doorH - 0.34) * 0.5, frontZ, extWallMat);
    box(frontWallsGroup, doorW + 0.16, 0.32, wallT + 0.04, 0, doorH + 0.16, frontZ, p.doorWood);
    box(frontWallsGroup, doorW - 0.12, 0.22, wallT + 0.07, 0, doorH + 0.16, frontZ, p.glass); // Transom glass
    // Prominent 1.5m x 2.2m carved double-leaf deodar entrance door with OPPOSING SIDE HINGE PIVOTS (symmetrical inward swing!)
    box(frontWallsGroup, doorW + 0.18, 0.12, 0.42, 0, 0.06, bodyD * 0.5 + 0.06, p.stone); // Threshold step
    const frontDoorLeaves: HingedDoor['leaves'] = [];
    for (const leafSide of [-1, 1]) {
      const leafW = doorW * 0.48;
      const hingeX = leafSide * (doorW * 0.5 - 0.02);
      const pivot = new THREE.Group();
      pivot.position.set(hingeX, 0.02, frontZ);
      const dirX = -leafSide;
      box(pivot, leafW, doorH, 0.12, dirX * leafW * 0.5, doorH * 0.5, 0, p.doorWood, true);
      box(pivot, leafW * 0.72, 0.72, 0.15, dirX * leafW * 0.5, 0.62, 0, p.carved);
      box(pivot, leafW * 0.72, 0.78, 0.15, dirX * leafW * 0.5, 1.54, 0, p.carved);
      box(pivot, 0.04, 0.16, 0.18, dirX * (leafW - 0.1), 1.06, 0, ip.brass);
      frontWallsGroup.add(pivot);
      frontDoorLeaves.push({
        pivot,
        closedAngle: 0,
        openAngle: leafSide < 0 ? 1.48 : -1.48
      });
    }
    const houseDoors: HingedDoor[] = [
      ...interiorInfo.doors.map((d) => ({
        localX: d.localX,
        localZ: d.localZ,
        worldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + d.localX, floorY, bz + d.localZ),
        leaves: d.leaves,
        openProgress: 0
      })),
      {
        localX: 0,
        localZ: frontZ,
        worldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY, bz + frontZ),
        leaves: frontDoorLeaves,
        openProgress: 0
      }
    ];
    // Separate direct entrance door off the front veranda for Large tier Guest Hujra with real side hinge pivot!
    if (spec.hasHujra) {
      const hPivot = new THREE.Group();
      hPivot.position.set(6.8 - 0.52, 0.02, frontZ);
      box(hPivot, 1.04, 2.08, 0.14, 0.52, 1.04, 0, p.doorWood, true);
      box(hPivot, 0.05, 0.14, 0.18, 0.9, 1.02, 0, ip.brass);
      frontWallsGroup.add(hPivot);
      houseDoors.push({
        localX: 6.8,
        localZ: frontZ,
        worldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + 6.8, floorY, bz + frontZ),
        leaves: [{ pivot: hPivot, closedAngle: 0, openAngle: 1.48 }],
        openProgress: 0
      });
    }

    // 6. ROOF GROUP (Traditional Ha: Flat Earthen & Timber Beam Roof + Stepped Shingri; Modern: Hipped Charcoal Slate Roof)
    roofGroup.position.set(bx, floorY + wallH, bz);
    const rSlate = p.slate.clone();
    const rTimber = (spec.isTraditional ? p.catorTimber : p.carved).clone();
    const rStone = (spec.isTraditional ? p.rusticStone : p.stone).clone();
    const rGlass = p.skylight.clone();
    const rEarth = p.earthenRoof.clone();
    const roofFadeMaterials = [rSlate, rTimber, rStone, rGlass, rEarth];

    if (spec.isTraditional) {
      // Textured rammed-earth flat roof (#A3957E) + 0.20m raised perimeter parapet lip + 2 wooden rain spouts (parnala)
      box(roofGroup, bodyW + 0.5, 0.28, bodyD + 0.5, 0, 0.14, 0, rEarth, true);
      box(roofGroup, bodyW + 0.66, 0.16, bodyD + 0.66, 0, 0.02, 0, rTimber);
      const parH = 0.2;
      box(roofGroup, bodyW + 0.52, parH, 0.24, 0, 0.28 + parH * 0.5, -(bodyD + 0.26) * 0.5, rEarth);
      box(roofGroup, bodyW + 0.52, parH, 0.24, 0, 0.28 + parH * 0.5, (bodyD + 0.26) * 0.5, rEarth);
      box(roofGroup, 0.24, parH, bodyD + 0.52, -(bodyW + 0.26) * 0.5, 0.28 + parH * 0.5, 0, rEarth);
      box(roofGroup, 0.24, parH, bodyD + 0.52, (bodyW + 0.26) * 0.5, 0.28 + parH * 0.5, 0, rEarth);
      // Two projecting wooden rain spouts (parnala) on the side parapet
      for (const spZ of [-2.4, 2.4]) {
        box(roofGroup, 0.95, 0.1, 0.14, -(bodyW + 0.95) * 0.5, 0.34, spZ, rTimber);
      }
      for (let j = -5; j <= 5; j++) {
        box(roofGroup, 0.14, 0.14, bodyD + 0.95, j * (bodyW / 11), 0.08, 0, rTimber);
      }
      // Wider stepped traditional wooden skylight lantern (shingri) with recessed glass panes & mullions
      box(roofGroup, 3.25, 0.28, 3.25, 0, 0.42, 0, rTimber, true);
      box(roofGroup, 2.42, 0.34, 2.42, 0, 0.72, 0, rTimber, true);
      box(roofGroup, 1.65, 0.34, 1.65, 0, 1.04, 0, rGlass);
      box(roofGroup, 1.72, 0.06, 0.08, 0, 1.04, 0, rTimber);
      box(roofGroup, 0.08, 0.06, 1.72, 0, 1.04, 0, rTimber);
      box(roofGroup, 1.88, 0.12, 1.88, 0, 1.24, 0, rTimber);

      // Authentic rooftop touches: woven reed drying mat with golden dried apricots (#E89A2C) + firewood bundle near chimney
      box(roofGroup, 2.2, 0.03, 1.5, 3.2, 0.295, 1.8, p.reedMat);
      for (let ai = 0; ai < 14; ai++) {
        const ax = 2.35 + (ai % 5) * 0.42;
        const az = 1.3 + Math.floor(ai / 5) * 0.46;
        box(roofGroup, 0.14, 0.045, 0.12, ax, 0.325, az, p.apricotDry);
      }
      for (let li = 0; li < 5; li++) {
        const log = new THREE.Mesh(UNIT_CYL, rTimber);
        log.scale.set(0.11, 0.72, 0.11);
        log.rotation.z = Math.PI / 2;
        log.position.set(bukX - 1.15, 0.34 + Math.floor(li / 3) * 0.1, bukZ - 0.18 + (li % 3) * 0.14);
        roofGroup.add(log);
      }
      // Stone chimney with wider stone crown rim
      box(roofGroup, 0.68, 1.55, 0.68, bukX, 0.85, bukZ, rStone, true);
      box(roofGroup, 0.86, 0.14, 0.86, bukX, 1.64, bukZ, rStone);
    } else {
      const roofH = 2.25;
      // Size hipped slate roof base 0.24m wider/deeper than timber fascia so slate eaves cleanly overhang with ZERO protruding brown corners!
      const hipWrap = new THREE.Group();
      hipWrap.scale.set((bodyW + 1.56) / Math.SQRT2, roofH, (bodyD + 1.56) / Math.SQRT2);
      hipWrap.position.y = roofH * 0.5 - 0.06;
      const hip = new THREE.Mesh(UNIT_CONE4, rSlate);
      hip.rotation.y = Math.PI / 4;
      hip.castShadow = true;
      hipWrap.add(hip);
      roofGroup.add(hipWrap);

      // Crisp dark ridge cap beam along roof peak
      box(roofGroup, Math.max(1.2, (bodyW - bodyD) * 0.45), 0.14, 0.18, 0, roofH - 0.04, 0, p.ridgeCap);

      // Warm deodar timber fascia trim & rafter tails tucked cleanly underneath the slate overhang
      box(roofGroup, bodyW + 1.12, 0.16, bodyD + 1.12, 0, -0.05, 0, rTimber);
      const rCountX = Math.max(6, Math.floor(bodyW / 1.4));
      for (let i = 0; i <= rCountX; i++) {
        const rx = -bodyW * 0.48 + (bodyW * 0.96 * i) / rCountX;
        box(roofGroup, 0.1, 0.11, bodyD + 1.32, rx, -0.12, 0, rTimber);
      }
      const rCountZ = Math.max(5, Math.floor(bodyD / 1.4));
      for (let i = 0; i <= rCountZ; i++) {
        const rz = -bodyD * 0.48 + (bodyD * 0.96 * i) / rCountZ;
        box(roofGroup, bodyW + 1.32, 0.11, 0.1, 0, -0.12, rz, rTimber);
      }

      // Authentic Central Shingri Skylight Lantern: dark timber frame, recessed glass panes with wooden mullions & pitched slate cap
      box(roofGroup, 2.08, 0.6, 2.08, 0, roofH - 0.18, 0, rTimber, true);
      box(roofGroup, 1.84, 0.34, 2.12, 0, roofH - 0.16, 0, rGlass);
      box(roofGroup, 2.12, 0.34, 1.84, 0, roofH - 0.16, 0, rGlass);
      for (const mOff of [-0.45, 0, 0.45]) {
        box(roofGroup, 0.06, 0.36, 2.15, mOff, roofH - 0.16, 0, rTimber);
        box(roofGroup, 2.15, 0.36, 0.06, 0, roofH - 0.16, mOff, rTimber);
      }
      const sCap = new THREE.Mesh(UNIT_CONE4, rSlate);
      sCap.rotation.y = Math.PI / 4;
      sCap.scale.set(1.66, 0.72, 1.66);
      sCap.position.y = roofH + 0.44;
      sCap.castShadow = true;
      roofGroup.add(sCap);

      // Dressed stone chimney with wider stone crown rim aligned directly above bukhari stove
      box(roofGroup, 0.7, 1.95, 0.7, bukX, 1.2, bukZ, rStone, true);
      box(roofGroup, 0.9, 0.14, 0.9, bukX, 2.22, bukZ, rStone);
      const cCap = new THREE.Mesh(UNIT_CONE4, rSlate);
      cCap.rotation.y = Math.PI / 4;
      cCap.scale.set(0.62, 0.28, 0.62);
      cCap.position.set(bukX, 2.42, bukZ);
      roofGroup.add(cCap);
    }

    root.position.set(check.x, check.y, check.z);
    root.rotation.y = check.yaw;
    root.traverse((ch) => {
      ch.userData = { houseId: id, houseTier: tier };
    });
    this.housesGroup.add(root);

    // Attach terrain-conforming 3.0m driveway & 1.4m footpath (+0.06 Y offset) to nearest road!
    const frontDoorWorldPos = this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY, bz + bodyD * 0.5 + 0.2);
    const doorOutsidePos = this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY, bz + bodyD * 0.5 + 1.15);
    const doorInsidePos = this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY + 0.08, bz + bodyD * 0.5 - 1.0);
    const frontGateWorldPos = this.toWorld(check.x, check.y, check.z, check.yaw, bx, 0, plotD * 0.5);
    const driveMouthWorld = this.toWorld(check.x, check.y, check.z, check.yaw, cpX, 0, plotD * 0.5);
    let drivewayEntryWorldPos = driveMouthWorld.clone();
    let roadAttachPos = frontGateWorldPos.clone();

    if (check.roadAttachment) {
      const curbPt = this.projectToRoadEdge(check.roadAttachment.segmentId, driveMouthWorld.x, driveMouthWorld.z, 'curb');
      const swPt = this.projectToRoadEdge(check.roadAttachment.segmentId, frontGateWorldPos.x, frontGateWorldPos.z, 'sidewalk');
      const inv = new THREE.Matrix4()
        .compose(
          root.position,
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), check.yaw),
          new THREE.Vector3(1, 1, 1)
        )
        .invert();

      if (curbPt) {
        curbPt.y = Math.max(curbPt.y, this.world.getInterpolatedHeight(curbPt.x, curbPt.z)) + 0.08;
        drivewayEntryWorldPos = curbPt.clone();
        const dm = buildSlopedRampGroup(this.world, driveMouthWorld, curbPt, 3.0, p.rampPaver, p.stone, p.curbStone, false);
        if (dm) {
          dm.applyMatrix4(inv);
          dm.traverse((ch) => {
            ch.userData = { houseId: id, houseTier: tier };
          });
          connectorsGroup.add(dm);
        }
      }
      if (swPt) {
        swPt.y = Math.max(swPt.y, this.world.getInterpolatedHeight(swPt.x, swPt.z)) + 0.14;
        roadAttachPos = swPt.clone();
        const fm = buildSlopedRampGroup(this.world, frontGateWorldPos, swPt, 1.4, p.rampPaver, p.stone, p.curbStone, true);
        if (fm) {
          fm.applyMatrix4(inv);
          fm.traverse((ch) => {
            ch.userData = { houseId: id, houseTier: tier };
          });
          connectorsGroup.add(fm);
        }
      }
    }

    // Radial dining slots around the dining table (Small/Medium/Large) or central Dastarkhwan (Traditional Ha)
    const dinLocal: [number, number] =
      tier === 'small' ? [3.25, -2.05] : tier === 'medium' ? [-1.58, 4.25] : tier === 'large' ? [-1.75, 4.55] : [0.0, 2.55];
    const diningCenterWorldPos = this.toWorld(check.x, check.y, check.z, check.yaw, bx + dinLocal[0], floorY + 0.08, bz + dinLocal[1]);
    const diningSlots: THREE.Vector3[] = [];
    const seatCount = tier === 'large' ? 8 : 6;
    const seatRx = tier === 'large' ? 1.35 : 1.05;
    const seatRz = tier === 'traditional' ? 1.05 : 0.88;
    for (let si = 0; si < seatCount; si++) {
      const ang = (si / seatCount) * Math.PI * 2;
      diningSlots.push(
        this.toWorld(check.x, check.y, check.z, check.yaw, bx + dinLocal[0] + Math.cos(ang) * seatRx, floorY + 0.08, bz + dinLocal[1] + Math.sin(ang) * seatRz)
      );
    }

    // Subtle meal serving dish & cooking pot group (visible during cooking & eating windows!)
    const mealServingGroup = new THREE.Group();
    mealServingGroup.visible = false;
    const dishY = tier === 'traditional' ? 0.39 : 0.86;
    const dish = new THREE.Mesh(UNIT_CYL, p.apricotDry);
    dish.scale.set(0.36, 0.09, 0.36);
    dish.position.set(dinLocal[0], dishY, dinLocal[1]);
    mealServingGroup.add(dish);
    interiorGroup.add(mealServingGroup);

    // Merge veranda bench solidBox directly into the front wall collider (zero gap trap behind bench!)
    interiorInfo.solidBoxes.push({
      minX: -verW * 0.34 - 0.72,
      maxX: -verW * 0.34 + 0.72,
      minZ: bodyD * 0.5 - wallT,
      maxZ: bodyD * 0.5 + 0.48,
      label: 'verandaBench'
    });

    // Precompute local 2D walkable navGrid (0.35m cells padded by 0.28m NPC radius so tight corners stay unwalkable!)
    const navGrid = buildNavGrid(
      -bodyW * 0.5 - 0.6,
      bodyW * 0.5 + 0.6,
      -bodyD * 0.5 - 0.4,
      bodyD * 0.5 + 1.8,
      interiorInfo.solidBoxes,
      0.35,
      0.28
    );

    const sleepSlots: SleepSlot[] = interiorInfo.sleepLocalSlots.map((sl) => ({
      pos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.x, floorY + sl.bedTopY, bz + sl.z),
      pillowPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.pillowX, floorY + sl.bedTopY, bz + sl.pillowZ),
      footPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.footX, floorY + sl.bedTopY, bz + sl.footZ),
      approachPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.approachX, floorY + 0.08, bz + sl.approachZ),
      bedTopY: check.y + floorY + sl.bedTopY,
      rotY: check.yaw + sl.rotY,
      occupantId: null
    }));

    const seatSlots: SeatSlot[] = [
      ...interiorInfo.seatLocalSlots.map((sl) => ({
        pos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.x, floorY + sl.seatY, bz + sl.z),
        approachPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.approachX, floorY + 0.08, bz + sl.approachZ),
        seatY: check.y + floorY + sl.seatY,
        rotY: check.yaw + sl.rotY,
        category: sl.category,
        occupantId: null
      })),
      // Veranda bench seat slot (flush against front wall; approachPos strictly in front on open veranda!)
      {
        pos: this.toWorld(check.x, check.y, check.z, check.yaw, bx - verW * 0.34, floorY + 0.38, bz + benchLocalZ + 0.05),
        approachPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx - verW * 0.34, floorY, bz + benchLocalZ + 0.68),
        seatY: check.y + floorY + 0.38,
        rotY: check.yaw,
        category: 'veranda',
        occupantId: null
      }
    ];

    // Generate 6 distinct, occupancy-tracked radial hearth/idle slots on OPEN front/side walkable cells with clear LOS to fire!
    const hearthSlots: StandSlot[] = [];
    const hasWallBetween = (ax: number, az: number, bxT: number, bzT: number): boolean => {
      for (let s = 1; s <= 5; s++) {
        const t = s / 6;
        const sx = ax + (bxT - ax) * t;
        const sz = az + (bzT - az) * t;
        for (const sb of interiorInfo.solidBoxes) {
          if (sb.label === 'bukhari') continue;
          if (sx > sb.minX - 0.08 && sx < sb.maxX + 0.08 && sz > sb.minZ - 0.08 && sz < sb.maxZ + 0.08) return true;
        }
      }
      return false;
    };
    for (let hi = 0; hi < 16 && hearthSlots.length < 6; hi++) {
      const ang = (hi / 16) * Math.PI * 2;
      const rad = hi % 2 === 0 ? 1.55 : 2.15;
      const lx = bukX + Math.cos(ang) * rad;
      const lz = bukZ + Math.sin(ang) * rad;
      const c = Math.floor((lx - navGrid.minX) / navGrid.cellSize);
      const r = Math.floor((lz - navGrid.minZ) / navGrid.cellSize);
      if (c < 1 || c >= navGrid.cols - 1 || r < 1 || r >= navGrid.rows - 1) continue;
      // Require cell + 4 orthogonal neighbors walkable (wide open floor space, zero tight nooks!)
      if (
        !navGrid.walkable[r * navGrid.cols + c] ||
        !navGrid.walkable[r * navGrid.cols + c - 1] ||
        !navGrid.walkable[r * navGrid.cols + c + 1] ||
        !navGrid.walkable[(r - 1) * navGrid.cols + c] ||
        !navGrid.walkable[(r + 1) * navGrid.cols + c]
      ) continue;
      if (hasWallBetween(lx, lz, bukX, bukZ)) continue;
      const wp = this.toWorld(check.x, check.y, check.z, check.yaw, bx + lx, floorY + 0.08, bz + lz);
      if (hearthSlots.some((s) => Math.hypot(s.pos.x - wp.x, s.pos.z - wp.z) < 0.85)) continue;
      const faceYaw = check.yaw + Math.atan2(bukX - lx, bukZ - lz);
      hearthSlots.push({ pos: wp, rotY: faceYaw, category: 'hearth', occupantId: null });
    }

    const standSlots: StandSlot[] = [
      ...interiorInfo.standLocalSlots.map((sl) => ({
        pos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.x, floorY + 0.08, bz + sl.z),
        rotY: check.yaw + sl.rotY,
        category: sl.category,
        occupantId: null
      })),
      ...hearthSlots,
      {
        pos: this.toWorld(check.x, check.y, check.z, check.yaw, -plotW * 0.5 + 2.2, 0.12, plotD * 0.5 - 2.4),
        rotY: check.yaw,
        category: 'yard',
        occupantId: null
      },
      {
        pos: this.toWorld(check.x, check.y, check.z, check.yaw, -plotW * 0.5 + 2.6, 0.12, plotD * 0.5 - 4.0),
        rotY: check.yaw + Math.PI * 0.35,
        category: 'yard',
        occupantId: null
      }
    ];

    const inst: HunzaHouseInstance = {
      id,
      tier,
      x: check.x,
      y: check.y,
      z: check.z,
      yaw: check.yaw,
      residents: spec.minResidents,
      capacity: spec.maxResidents,
      householdLabel: '',
      foodStock: 3,
      lastMealKey: '',
      mealServingGroup,
      solidBoxes: interiorInfo.solidBoxes,
      navGrid,
      doors: houseDoors,
      sleepSlots,
      seatSlots,
      standSlots,
      bodyOffsetX: bx,
      bodyOffsetZ: bz,
      floorY,
      roadNet: this.roadNet,
      root,
      foundationGroup,
      yardGroup,
      connectorsGroup,
      interiorGroup,
      backWallsGroup,
      frontWallsGroup,
      roofGroup,
      roofFadeMaterials,
      baseRoofY: roofGroup.position.y,
      cutawayFactor: 0,
      cutawayOpen: false,
      meta: {
        frontDoorWorldPos,
        doorOutsidePos,
        doorInsidePos,
        roadAttachPos,
        frontGateWorldPos,
        drivewayEntryWorldPos,
        carSlotWorldPos: this.toWorld(check.x, check.y, check.z, check.yaw, cpX, 0.12, cpZ),
        bukhariWorldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + bukX, floorY + 0.75, bz + bukZ),
        livingSlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx + 0.2, floorY + 0.08, bz + 0.6),
        kitchenSlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx + (tier === 'small' ? 2.0 : -1.2), floorY + 0.08, bz + kZ + 0.85),
        verandaSlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY, verZ),
        hallHubWorldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY + 0.08, bz + 1.8),
        yardSlotWorldPos: this.toWorld(check.x, check.y, check.z, check.yaw, -plotW * 0.5 + 2.2, 0.12, plotD * 0.5 - 2.4),
        diningCenterWorldPos,
        diningSlots,
        bedSlots,
        bathroomSlots,
        floorDiningSlots,
        nearestRoadSegmentId: check.roadAttachment?.segmentId ?? null,
        nearestRoadNodeId: check.roadAttachment?.nodeId ?? null
      }
    };
    this.houses.set(id, inst);
    return inst;
  }

  bulldozeAt(wx: number, wz: number): number | null {
    for (const [id, h] of this.houses) {
      const spec = HOUSE_TIER_SPECS[h.tier];
      if (Math.hypot(wx - h.x, wz - h.z) < Math.max(spec.plotW, spec.plotD) * 0.52) {
        this.removeHouse(id);
        return id;
      }
    }
    return null;
  }

  removeLastHouse(): number | null {
    if (this.houses.size === 0) return null;
    const ids = [...this.houses.keys()];
    const lastId = ids[ids.length - 1];
    this.removeHouse(lastId);
    return lastId;
  }

  private removeHouse(id: number): void {
    const h = this.houses.get(id);
    if (!h) return;
    for (const rm of h.roofFadeMaterials) rm.dispose();
    this.housesGroup.remove(h.root);
    this.houses.delete(id);
  }

  isPointInsideAnyHouse(wx: number, wz: number, pad = 1.2): boolean {
    for (const h of this.houses.values()) {
      const spec = HOUSE_TIER_SPECS[h.tier];
      if (Math.hypot(wx - h.x, wz - h.z) < Math.hypot(spec.plotW * 0.5, spec.plotD * 0.5) + pad) return true;
    }
    return false;
  }

  getClickedHouseId(): number | null {
    return this.clickedHouseId;
  }

  toggleClickedHouse(id: number | null, cameraPos?: THREE.Vector3): number | null {
    if (id === null || id === this.clickedHouseId) {
      this.clickedHouseId = null;
      this.clickedAtDist = 0;
      return null;
    }
    const h = this.houses.get(id);
    if (!h) {
      this.clickedHouseId = null;
      return null;
    }
    // Clicking an already-open house closes it cleanly
    if (h.cutawayOpen && h.cutawayFactor > 0.5) {
      this.clickedHouseId = null;
      h.cutawayOpen = false;
      return null;
    }
    this.clickedHouseId = id;
    this.clickedAtDist = cameraPos ? Math.hypot(cameraPos.x - h.x, cameraPos.y - h.y, cameraPos.z - h.z) : 0;
    return id;
  }

  /** Returns true if a previously clicked house was auto-cleared on zoom-out */
  update(
    dt: number,
    cameraPos: THREE.Vector3,
    timeOfDay = 12,
    npcPositions?: ReadonlyArray<{ x: number; z: number }>
  ): boolean {
    this.flickerTime += dt;
    const nightFactor = computeNightFactor(timeOfDay);

    // 1. Exterior warm glowing windows, shingri skylight, lanterns & additive ground light pools (ZERO PointLight cost!)
    this.p.glass.emissiveIntensity = 0.08 + nightFactor * 1.48;
    this.p.glassWarmA.emissiveIntensity = 0.08 + nightFactor * 1.32;
    this.p.glassWarmB.emissiveIntensity = 0.08 + nightFactor * 1.65;
    this.p.skylight.emissiveIntensity = 0.1 + nightFactor * 1.65;
    this.p.lanternGlow.emissiveIntensity = 0.45 + nightFactor * 2.4;
    this.p.glowPool.opacity = nightFactor * 0.48;
    this.p.lanternHalo.opacity = nightFactor * 0.42;
    const showGlow = nightFactor > 0.02;
    for (const ng of this.nightGlowGroups) {
      if (ng.visible !== showGlow) ng.visible = showGlow;
    }

    // Sync villa warm LED strips, dark glass windows & firepit ember intensity with nightFactor!
    const vp = getVillaPalette();
    vp.ledWarm.emissiveIntensity = 0.35 + nightFactor * 1.9;
    vp.fireEmber.emissiveIntensity = 1.4 + nightFactor * 1.8;
    vp.darkGlass.emissiveIntensity = 0.12 + nightFactor * 1.45;

    // Sync interior emissive lamp shades & bathroom vanity mirror lights with nightFactor
    const ip = getInteriorPalette();
    ip.lampShade.emissiveIntensity = 0.45 + nightFactor * 2.1;
    ip.vanityGlow.emissiveIntensity = 0.5 + nightFactor * 2.2;

    const OPEN_DIST = 34.0;
    const CLOSE_DIST = 38.0;
    const rate = 1 / 0.25; // ~250ms smooth cutaway transition
    let autoCleared = false;

    if (this.clickedHouseId !== null) {
      const ch = this.houses.get(this.clickedHouseId);
      if (!ch) {
        this.clickedHouseId = null;
        autoCleared = true;
      } else {
        const cDist = Math.hypot(cameraPos.x - ch.x, cameraPos.y - ch.y, cameraPos.z - ch.z);
        if (cDist > CLOSE_DIST || cDist > this.clickedAtDist + 12.0) {
          this.clickedHouseId = null;
          autoCleared = true;
        }
      }
    }

    let closestDist = Infinity;
    let activeOpenHouse: HunzaHouseInstance | null = null;

    for (const h of this.houses.values()) {
      const dist = Math.hypot(cameraPos.x - h.x, cameraPos.y - h.y, cameraPos.z - h.z);

      // Keep cloned roof shingri skylight glass in sync with nightFactor!
      const rGlass = h.roofFadeMaterials[3];
      if (rGlass) rGlass.emissiveIntensity = 0.1 + nightFactor * 1.65;

      if (h.id === this.clickedHouseId) {
        h.cutawayOpen = true;
      } else if (dist < OPEN_DIST) {
        h.cutawayOpen = true;
      } else if (dist > CLOSE_DIST) {
        h.cutawayOpen = false;
      }

      const target = h.cutawayOpen ? 1 : 0;
      if (h.cutawayFactor !== target) {
        h.cutawayFactor =
          target > h.cutawayFactor
            ? Math.min(1, h.cutawayFactor + dt * rate)
            : Math.max(0, h.cutawayFactor - dt * rate);

        const f = h.cutawayFactor;
        const sf = f * f * (3 - 2 * f);

        if (f <= 0.001) {
          h.cutawayFactor = 0;
          h.roofGroup.position.y = h.baseRoofY;
          h.roofGroup.visible = true;
          for (const rm of h.roofFadeMaterials) {
            rm.transparent = false;
            rm.opacity = 1.0;
            rm.depthWrite = true;
            rm.needsUpdate = true;
          }
          h.frontWallsGroup.scale.y = 1.0;
          h.interiorGroup.visible = false;
        } else {
          h.interiorGroup.visible = f > 0.01;
          const wallRefH = h.tier === 'modern_villa' ? 3.1 : 2.8;
          h.frontWallsGroup.scale.y = 1.0 - sf * (1.0 - 1.1 / wallRefH);
          h.roofGroup.position.y = h.baseRoofY + sf * 2.0;
          const opacity = 1.0 - sf;
          if (opacity < 0.02) {
            h.roofGroup.visible = false;
          } else {
            h.roofGroup.visible = true;
            for (const rm of h.roofFadeMaterials) {
              if (!rm.transparent) {
                rm.transparent = true;
                rm.depthWrite = false;
                rm.needsUpdate = true;
              }
              rm.opacity = opacity;
            }
          }
        }
      }

      if (h.cutawayFactor > 0.05 && dist < closestDist) {
        closestDist = dist;
        activeOpenHouse = h;
      }

      // Smoothly swing hinged interior & front exterior doors based on nearby NPC proximity!
      if (npcPositions) {
        updateHingedDoors(h.doors, npcPositions, dt);
      }
    }

    // 2. Full Multi-Zone Cutaway Interior Night Lighting (active STRICTLY when open & nightFactor > 0.05!)
    if (activeOpenHouse && activeOpenHouse.cutawayFactor > 0.05 && nightFactor > 0.05) {
      const scale = activeOpenHouse.cutawayFactor * nightFactor;
      const t = this.flickerTime;
      const flicker = 1.0 + 0.11 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.7);

      // a. Bukhari Firelight (#FF7A1A, intensity 2.2, organic flicker)
      this.bukhariLight.visible = true;
      this.bukhariLight.position.copy(activeOpenHouse.meta.bukhariWorldPos);
      this.bukhariLight.intensity = 2.2 * scale * flicker;

      // b. Living, Dining & Kitchen Warm Tungsten Fill (#FFD494, intensity 2.4, y = +2.4m)
      this.hallFillLight.visible = true;
      this.hallFillLight.position.set(
        activeOpenHouse.meta.livingSlot.x,
        activeOpenHouse.y + 2.4,
        activeOpenHouse.meta.livingSlot.z
      );
      this.hallFillLight.intensity = 2.4 * scale;

      // c. Bedroom Warm Lamp Glows (#FFC878, intensity 1.6)
      const beds = activeOpenHouse.meta.bedSlots;
      for (let i = 0; i < this.bedLights.length; i++) {
        const bl = this.bedLights[i];
        if (i < beds.length) {
          bl.visible = true;
          bl.position.set(beds[i].x, activeOpenHouse.y + 1.85, beds[i].z);
          bl.intensity = 1.6 * scale;
        } else {
          bl.intensity = 0;
          bl.visible = false;
        }
      }

      // d. Crisp Bathroom Vanity Lights (#E6F2FF, intensity 1.5)
      const baths = activeOpenHouse.meta.bathroomSlots;
      for (let i = 0; i < this.bathLights.length; i++) {
        const btl = this.bathLights[i];
        if (i < baths.length) {
          btl.visible = true;
          btl.position.set(baths[i].x, activeOpenHouse.y + 1.95, baths[i].z);
          btl.intensity = 1.5 * scale;
        } else {
          btl.intensity = 0;
          btl.visible = false;
        }
      }
    } else {
      for (const l of [this.bukhariLight, this.hallFillLight, ...this.bedLights, ...this.bathLights]) {
        l.intensity = 0;
        l.visible = false;
      }
    }

    return autoCleared;
  }

  private gradeTerrainPad(check: HousePlacementCheck, plotW: number, plotD: number): void {
    const gradeR = Math.hypot(plotW * 0.5, plotD * 0.5) + 3.2;
    const cGrid = this.world.worldToGrid(check.x, check.z);
    const rCells = Math.ceil(gradeR / this.world.cellSize);
    for (let dz = -rCells; dz <= rCells; dz++) {
      const gz = cGrid.gz + dz;
      if (gz < 1 || gz >= this.world.gridSize - 1) continue;
      for (let dx = -rCells; dx <= rCells; dx++) {
        const gx = cGrid.gx + dx;
        if (gx < 1 || gx >= this.world.gridSize - 1) continue;
        const { wx: cwX, wz: cwZ } = this.world.gridToWorld(gx, gz);
        const relX = cwX - check.x;
        const relZ = cwZ - check.z;
        const cYaw = Math.cos(-check.yaw);
        const sYaw = Math.sin(-check.yaw);
        const lx = relX * cYaw + relZ * sYaw;
        const lz = -relX * sYaw + relZ * cYaw;
        const overX = Math.max(0, Math.abs(lx) - plotW * 0.48);
        const overZ = Math.max(0, Math.abs(lz) - plotD * 0.48);
        const dPad = Math.hypot(overX, overZ);
        if (dPad < 3.6) {
          const blend = 1 - dPad / 3.6;
          const sm = blend * blend * (3 - 2 * blend);
          const idx = this.world.idx(gx, gz);
          this.world.height[idx] = this.world.height[idx] * (1 - sm) + (check.y - 0.08) * sm;
        }
      }
    }
    this.world.recomputeSlopes();
    this.world.terrainDirty = true;
  }

  private placeModernVilla(check: HousePlacementCheck): HunzaHouseInstance {
    const spec = HOUSE_TIER_SPECS.modern_villa;
    const id = this.nextId++;
    const p = this.p;
    const { plotW, plotD, bodyW, bodyD, bodyOffsetX: bx, bodyOffsetZ: bz } = spec;
    const wallH = 3.1;
    const wallT = 0.24;
    const floorY = 0.42;

    const root = new THREE.Group();
    const foundationGroup = new THREE.Group();
    const yardGroup = new THREE.Group();
    const connectorsGroup = new THREE.Group();
    const interiorGroup = new THREE.Group();
    const backWallsGroup = new THREE.Group();
    const frontWallsGroup = new THREE.Group();
    const roofGroup = new THREE.Group();
    const nightGlowG = new THREE.Group();
    nightGlowG.visible = false;
    yardGroup.add(connectorsGroup, nightGlowG);
    root.add(foundationGroup, yardGroup, interiorGroup, backWallsGroup, frontWallsGroup, roofGroup);
    this.nightGlowGroups.push(nightGlowG);

    this.gradeTerrainPad(check, plotW, plotD);

    interiorGroup.position.set(bx, floorY, bz);
    const vInt = buildModernVillaInterior(interiorGroup, bodyW, bodyD, wallT, wallH);
    interiorGroup.visible = false;

    const shell = buildModernVillaShell(
      foundationGroup, yardGroup, roofGroup, backWallsGroup, frontWallsGroup,
      vInt.exteriorWindows, nightGlowG, vInt.seatLocalSlots, vInt.solidBoxes, vInt.doors,
      plotW, plotD, bodyW, bodyD, bx, bz, wallH, wallT, floorY,
      p.stone, p.paver, p.lawn, p.glass, p.lanternGlow, p.glowPool, p.lanternHalo
    );

    const mealServingGroup = new THREE.Group();
    mealServingGroup.visible = false;
    const dish = new THREE.Mesh(UNIT_CYL, p.apricotDry);
    dish.scale.set(0.38, 0.09, 0.38);
    dish.position.set(2.05, 0.86, 2.45);
    mealServingGroup.add(dish);
    interiorGroup.add(mealServingGroup);

    root.position.set(check.x, check.y, check.z);
    root.rotation.y = check.yaw;
    root.traverse((ch) => { ch.userData = { houseId: id, houseTier: 'modern_villa' }; });
    this.housesGroup.add(root);

    const frontDoorWorldPos = this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY, bz + bodyD * 0.5 + 0.2);
    const doorOutsidePos = this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY, bz + bodyD * 0.5 + 1.1);
    const doorInsidePos = this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY + 0.08, bz + bodyD * 0.5 - 1.0);
    const frontGateWorldPos = this.toWorld(check.x, check.y, check.z, check.yaw, bx, 0, plotD * 0.5);
    const driveMouthWorld = this.toWorld(check.x, check.y, check.z, check.yaw, -8.6, 0.08, plotD * 0.5);
    let drivewayEntryWorldPos = driveMouthWorld.clone();
    let roadAttachPos = frontGateWorldPos.clone();

    if (check.roadAttachment) {
      const inv = new THREE.Matrix4()
        .compose(root.position, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), check.yaw), new THREE.Vector3(1, 1, 1))
        .invert();
      const curbPt = this.projectToRoadEdge(check.roadAttachment.segmentId, driveMouthWorld.x, driveMouthWorld.z, 'curb');
      if (curbPt) {
        // Overlap +0.45m flush into road asphalt/curb
        const dirLen = Math.hypot(curbPt.x - driveMouthWorld.x, curbPt.z - driveMouthWorld.z) || 1;
        curbPt.x += ((curbPt.x - driveMouthWorld.x) / dirLen) * 0.45;
        curbPt.z += ((curbPt.z - driveMouthWorld.z) / dirLen) * 0.45;
        curbPt.y = Math.max(curbPt.y, this.world.getInterpolatedHeight(curbPt.x, curbPt.z)) + 0.06;
        drivewayEntryWorldPos = curbPt.clone();
        const dm = buildSlopedRampGroup(this.world, driveMouthWorld, curbPt, 4.2, p.rampPaver, p.stone, p.curbStone, false);
        if (dm) { dm.applyMatrix4(inv); dm.traverse((c) => { c.userData = { houseId: id, houseTier: 'modern_villa' }; }); connectorsGroup.add(dm); }
      }
      const swPt = this.projectToRoadEdge(check.roadAttachment.segmentId, frontGateWorldPos.x, frontGateWorldPos.z, 'sidewalk');
      if (swPt) {
        const dirLen = Math.hypot(swPt.x - frontGateWorldPos.x, swPt.z - frontGateWorldPos.z) || 1;
        swPt.x += ((swPt.x - frontGateWorldPos.x) / dirLen) * 0.45;
        swPt.z += ((swPt.z - frontGateWorldPos.z) / dirLen) * 0.45;
        swPt.y = Math.max(swPt.y, this.world.getInterpolatedHeight(swPt.x, swPt.z)) + 0.14;
        roadAttachPos = swPt.clone();
        const fm = buildSlopedRampGroup(this.world, frontGateWorldPos, swPt, 1.5, p.rampPaver, p.stone, p.curbStone, true);
        if (fm) { fm.applyMatrix4(inv); fm.traverse((c) => { c.userData = { houseId: id, houseTier: 'modern_villa' }; }); connectorsGroup.add(fm); }
      }
    }

    const navGrid = buildNavGrid(-bodyW * 0.5 - 0.6, bodyW * 0.5 + 0.6, -bodyD * 0.5 - 0.4, bodyD * 0.5 + 1.8, vInt.solidBoxes, 0.35, 0.22);

    const houseDoors: HingedDoor[] = vInt.doors.map((d) => ({
      localX: d.localX,
      localZ: d.localZ,
      worldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + d.localX, floorY, bz + d.localZ),
      leaves: d.leaves,
      openProgress: 0
    }));

    const sleepSlots: SleepSlot[] = vInt.sleepLocalSlots.map((sl) => ({
      pos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.x, floorY + sl.bedTopY, bz + sl.z),
      pillowPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.pillowX, floorY + sl.bedTopY, bz + sl.pillowZ),
      footPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.footX, floorY + sl.bedTopY, bz + sl.footZ),
      approachPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.approachX, floorY + 0.08, bz + sl.approachZ),
      bedTopY: check.y + floorY + sl.bedTopY,
      rotY: check.yaw + sl.rotY,
      occupantId: null
    }));

    const seatSlots: SeatSlot[] = vInt.seatLocalSlots.map((sl) => ({
      pos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.x, floorY + sl.seatY, bz + sl.z),
      approachPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.approachX, floorY + 0.08, bz + sl.approachZ),
      seatY: check.y + floorY + sl.seatY,
      rotY: check.yaw + sl.rotY,
      category: sl.category,
      occupantId: null
    }));

    const hearthSlots: StandSlot[] = [];
    for (let hi = 0; hi < 12 && hearthSlots.length < 6; hi++) {
      const ang = (hi / 12) * Math.PI * 2;
      const lx = vInt.fireplaceLocalX + Math.cos(ang) * (hi % 2 === 0 ? 1.5 : 2.2);
      const lz = vInt.fireplaceLocalZ + Math.sin(ang) * (hi % 2 === 0 ? 1.5 : 2.2);
      const c = Math.floor((lx - navGrid.minX) / navGrid.cellSize);
      const r = Math.floor((lz - navGrid.minZ) / navGrid.cellSize);
      if (c < 0 || c >= navGrid.cols || r < 0 || r >= navGrid.rows || !navGrid.walkable[r * navGrid.cols + c]) continue;
      const wp = this.toWorld(check.x, check.y, check.z, check.yaw, bx + lx, floorY + 0.08, bz + lz);
      if (hearthSlots.some((s) => Math.hypot(s.pos.x - wp.x, s.pos.z - wp.z) < 0.85)) continue;
      hearthSlots.push({ pos: wp, rotY: check.yaw + Math.atan2(vInt.fireplaceLocalX - lx, vInt.fireplaceLocalZ - lz), category: 'hearth', occupantId: null });
    }

    const standSlots: StandSlot[] = [
      ...vInt.standLocalSlots.map((sl) => ({
        pos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + sl.x, floorY + 0.08, bz + sl.z),
        rotY: check.yaw + sl.rotY,
        category: sl.category,
        occupantId: null
      })),
      ...hearthSlots
    ];

    const inst: HunzaHouseInstance = {
      id,
      tier: 'modern_villa',
      x: check.x,
      y: check.y,
      z: check.z,
      yaw: check.yaw,
      residents: spec.minResidents,
      capacity: spec.maxResidents,
      householdLabel: '',
      foodStock: 4,
      lastMealKey: '',
      mealServingGroup,
      solidBoxes: vInt.solidBoxes,
      navGrid,
      doors: houseDoors,
      sleepSlots,
      seatSlots,
      standSlots,
      bodyOffsetX: bx,
      bodyOffsetZ: bz,
      floorY,
      roadNet: this.roadNet,
      root,
      foundationGroup,
      yardGroup,
      connectorsGroup,
      interiorGroup,
      backWallsGroup,
      frontWallsGroup,
      roofGroup,
      roofFadeMaterials: shell.roofFadeMaterials,
      baseRoofY: roofGroup.position.y,
      cutawayFactor: 0,
      cutawayOpen: false,
      meta: {
        frontDoorWorldPos,
        doorOutsidePos,
        doorInsidePos,
        roadAttachPos,
        frontGateWorldPos,
        drivewayEntryWorldPos,
        carSlotWorldPos: this.toWorld(check.x, check.y, check.z, check.yaw, shell.parkingLocalSlots[0][0], 0.12, shell.parkingLocalSlots[0][1]),
        bukhariWorldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + vInt.fireplaceLocalX, floorY + 0.6, bz + vInt.fireplaceLocalZ),
        livingSlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx - 1.6, floorY + 0.08, bz + 2.1),
        kitchenSlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx + vInt.kitchenPrepLocal[0], floorY + 0.08, bz + vInt.kitchenPrepLocal[1]),
        kitchenFridgeSlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx + vInt.kitchenFridgeLocal[0], floorY + 0.08, bz + vInt.kitchenFridgeLocal[1]),
        kitchenPrepSlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx + vInt.kitchenPrepLocal[0], floorY + 0.08, bz + vInt.kitchenPrepLocal[1]),
        kitchenStoveSlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx + vInt.kitchenStoveLocal[0], floorY + 0.08, bz + vInt.kitchenStoveLocal[1]),
        kitchenSinkSlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx + vInt.kitchenSinkLocal[0], floorY + 0.08, bz + vInt.kitchenSinkLocal[1]),
        studySlot: this.toWorld(check.x, check.y, check.z, check.yaw, bx + vInt.studyLocal[0], floorY + 0.08, bz + vInt.studyLocal[1]),
        parkingSlots: shell.parkingLocalSlots.map(([px, pz]) => this.toWorld(check.x, check.y, check.z, check.yaw, px, 0.12, pz)),
        verandaSlot: this.toWorld(check.x, check.y, check.z, check.yaw, shell.firepitLocal[0], 0.28, shell.firepitLocal[1] - 0.8),
        hallHubWorldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx, floorY + 0.08, bz + 1.2),
        yardSlotWorldPos: this.toWorld(check.x, check.y, check.z, check.yaw, 0.5, 0.12, 6.2),
        diningCenterWorldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bx + 2.05, floorY + 0.08, bz + 2.45),
        diningSlots: seatSlots.filter((s) => s.category === 'dining').map((s) => s.pos.clone()),
        bedSlots: vInt.bedLocalSlots.map(([lx, lz]) => this.toWorld(check.x, check.y, check.z, check.yaw, bx + lx, floorY, bz + lz)),
        bathroomSlots: vInt.bathroomLocalSlots.map(([lx, lz]) => this.toWorld(check.x, check.y, check.z, check.yaw, bx + lx, floorY, bz + lz)),
        floorDiningSlots: [],
        nearestRoadSegmentId: check.roadAttachment?.segmentId ?? null,
        nearestRoadNodeId: check.roadAttachment?.nodeId ?? null
      }
    };
    this.houses.set(id, inst);
    return inst;
  }
}
