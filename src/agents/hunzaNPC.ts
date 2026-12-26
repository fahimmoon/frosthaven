import * as THREE from 'three';
import { HunzaHouseInstance } from '../housing/hunzaHousing';
import { HunzaSupermarketInstance } from '../housing/hunzaSupermarket';
import { clampOutsideSolidBoxes, findLocalNavPath, SeatSlot, SleepSlot, SolidBox2D, StandSlot } from '../housing/navAndDoors';
import { evalCubicBezier, evalCubicBezierTangent, ROAD_SPECS, RoadNetwork } from '../roads/RoadNetwork';
import { buildHunzaWomanMesh, updateWomanDailyBehavior } from './hunzaWoman';
import { buildDetailedHunzaNPC, setRoleProp, setWorkApron } from './hunzaArchetypes';

export type NPCGender = 'male' | 'female';
export type NPCAgeGroup = 'elder' | 'adult' | 'teen' | 'child';
export type NPCAttireStyle = 'traditional' | 'modern';
export type NPCPose = 'walk' | 'stand' | 'sit' | 'sleep';

export interface NPCJob {
  type: 'supermarket';
  workplaceId: number;
  role: 'cashier' | 'stocker';
}

export interface HunzaNPCProfile {
  id: number;
  name: string;
  gender: NPCGender;
  ageGroup: NPCAgeGroup;
  age: number;
  attire: NPCAttireStyle;
  familyRole: string;
  householdLabel: string;
  homeId: number;
  bedSlotIndex: number;
  bedOffsetX: number;
  walkSpeed: number; // multiplier: elder 0.75x, adult 1.0x, teen 1.1x, child 1.15x
}

export interface HunzaNPCAgent extends HunzaNPCProfile {
  mesh: THREE.Group;
  groceryBag: THREE.Mesh;
  scheduleOffset: number; // -0.35h to +0.35h
  currentActivity: string;
  pose: NPCPose;
  faceTarget: THREE.Vector3 | null;
  job: NPCJob | null;
  isOutdoor: boolean;
  zone: 'room' | 'hall' | 'outdoor' | 'market';
  waypointQueue: THREE.Vector3[];
  decisionTimer: number;
  walkPhase: number;
  inBathroomKey: string | null;
  shopStage: 'none' | 'to_market' | 'aisle' | 'checkout' | 'to_kitchen';
  shopMarketId: number | null;
  shopTimer: number;
  seatIndex: number;
  hipHeightLocal: number;
  totalHeight: number;
  claimedSleep: SleepSlot | null;
  claimedSeat: SeatSlot | null;
  claimedStand: StandSlot | null;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  relaxSepTimer: number;
  greetTimer: number;
  greetCooldown: number;
  doorYieldTimer: number;
  doorYieldCooldown: number;
  crossCheckTimer: number;
  crossDone: boolean;
  finalDest: THREE.Vector3 | null;
  blendTargetPos: THREE.Vector3 | null;
  blendTargetQuat: THREE.Quaternion | null;
  blendTimer: number;
  insideBuildingId: number | null;
  isTransitioningToSlot: boolean;
  stockerStage: 'to_stockroom' | 'picking' | 'to_aisle' | 'stocking';
  stockerTimer: number;
  stockerAisleIdx: number;
}

// --- Cached Shared Low-Poly Geometries & Material Lookup Maps (60 FPS!) ---
const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const G_CONE = new THREE.ConeGeometry(0.5, 1, 8);
const G_SPH = new THREE.SphereGeometry(0.5, 9, 7);

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function getMat(hex: number, roughness = 0.85, metalness = 0.02): THREE.MeshStandardMaterial {
  const key = `${hex}_${roughness}_${metalness}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    matCache.set(key, m);
  }
  return m;
}

function addPart(
  parent: THREE.Object3D,
  geom: THREE.BufferGeometry,
  sx: number,
  sy: number,
  sz: number,
  x: number,
  y: number,
  z: number,
  hex: number,
  rough = 0.86
): THREE.Mesh {
  const m = new THREE.Mesh(geom, getMat(hex, rough));
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function pick<T>(arr: readonly T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

// Authentic Hunza / Gilgit-Baltistan names
const MALE_NAMES = ['Karim', 'Salman', 'Fida', 'Nazir', 'Rehmat', 'Imran', 'Sherbaz', 'Zafar', 'Aman', 'Nadeem', 'Tariq', 'Jamil'];
const FEMALE_NAMES = ['Gulshan', 'Bibi', 'Zubaida', 'Saima', 'Mehreen', 'Naila', 'Parveen', 'Amina', 'Sana', 'Farida', 'Shabnam', 'Hina'];
const SURNAMES = ['Baig', 'Khan', 'Shah', 'Mirza', 'Hunzaie', 'Ali', 'Jan', 'Karim'];

/**
 * Procedural Low-Poly Hunza NPC Builder:
 * Visually differentiates elders, adults, teens, and children across male & female silhouettes,
 * traditional Hunza attire (Farxin/Pakol, Shuqa/Waskat, Iraaghi cap + Dupatta/Chador), and modern Pakistani wear.
 */
export function buildHunzaNPC(profile: HunzaNPCProfile): THREE.Group {
  const g = new THREE.Group();
  const s = profile.id * 37 + profile.age * 13;
  const isMale = profile.gender === 'male';
  const isElder = profile.ageGroup === 'elder';
  const isChild = profile.ageGroup === 'child';
  const isTeen = profile.ageGroup === 'teen';
  const isTrad = profile.attire === 'traditional';

  // Target height by age group
  const targetH = isChild
    ? 1.05 + (s % 23) * 0.01
    : isTeen
      ? 1.48 + (s % 16) * 0.01
      : isElder
        ? 1.62 + (s % 10) * 0.01
        : 1.66 + (s % 12) * 0.01;
  const scale = targetH / 1.7;

  const skinHex = pick([0xd9a986, 0xce9c79, 0xe2b695], s);
  const hairHex = isElder ? pick([0xc8ccd0, 0x9fa5ad], s) : pick([0x1c1816, 0x2b221c], s);
  const shoeHex = isTrad ? 0x3b2c22 : pick([0x252930, 0xe8e4dc, 0x4b382c], s);

  // Outfit color palettes
  const pakolHex = pick([0xede6d6, 0x6b523e, 0x4a4d52], s);
  const tradMaleTunic = pick([0xe6dfd1, 0x626b73, 0x5c664a, 0x7a5b42], s + 1);
  const tradMaleVest = pick([0x2b2d30, 0x4a382b, 0x363b42], s + 2);
  const tradFemTunic = pick([0x7b2838, 0x1f5c66, 0x243754, 0x5b2e52], s + 1);
  const iraaghiBand = pick([0xc93b4b, 0xd49a3a, 0x2b7a52], s + 2);
  const modMalePants = pick([0x2e4563, 0x36393f, 0x9e8b6e], s + 1);
  const modMaleTop = pick([0x2d4a3e, 0x8c3b2b, 0x324c6b, 0xd6cfc2], s + 2);
  const modFemTop = pick([0x709475, 0xd49b38, 0xd46a57, 0x4a6b8c, 0xede5d8, 0x7d293a], s + 1);
  const modFemPants = pick([0x2b3a4f, 0x34363b, 0x5e4d42], s + 2);
  const childTop = pick([0xe05246, 0x2d88c4, 0xe5a235, 0x3b9c6e, 0xc75b8f], s + 1);

  const shoulderW = isMale ? 0.38 : 0.31;
  const torsoD = isMale ? 0.2 : 0.17;
  const legHex = isTrad ? (isMale ? tradMaleTunic : tradFemTunic) : isMale ? modMalePants : modFemPants;
  const topHex = isChild ? childTop : isTrad ? (isMale ? tradMaleTunic : tradFemTunic) : isMale ? modMaleTop : modFemTop;

  // Exact Shoe-Sole Origin (y = 0.0) with Articulated Thigh + Knee/Shin Pivots & Torso Body Pivot!
  const thighH = 0.36;
  const shinH = 0.34;
  const shoeH = 0.07; // Bottom of shoe sits strictly at y = 0.0 (hip 0.74 - thigh 0.36 - shin 0.34 - 0.04 = 0.0)!
  const makeLeg = (sideX: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, 0.74, 0);
    addPart(hip, G_CYL, isTrad ? 0.14 : 0.115, thighH, isTrad ? 0.14 : 0.115, 0, -thighH * 0.5, 0, legHex);
    const knee = new THREE.Group();
    knee.position.set(0, -thighH, 0);
    addPart(knee, G_CYL, isTrad ? 0.13 : 0.1, shinH, isTrad ? 0.13 : 0.1, 0, -shinH * 0.5, 0, legHex);
    addPart(knee, G_BOX, 0.1, shoeH, 0.18, 0, -shinH - 0.005, 0.03, shoeHex, 0.75);
    hip.add(knee);
    return { hip, knee };
  };
  const lLeg = makeLeg(-0.095);
  const rLeg = makeLeg(0.095);
  const leftLeg = lLeg.hip;
  const rightLeg = rLeg.hip;
  g.add(leftLeg, rightLeg);

  // Upper body wrapped in bodyPivot for subtle torso yaw twist (+-0.06 rad) and gentle walk bob!
  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  // Torso / Tunic / Kameez / Kurti silhouette
  if (isTrad) {
    if (isMale) {
      addPart(bodyPivot, G_BOX, shoulderW, 0.74, torsoD + 0.02, 0, 0.96, 0, topHex);
      addPart(bodyPivot, G_BOX, shoulderW + 0.02, s % 2 === 0 ? 0.52 : 0.88, torsoD + 0.04, 0, s % 2 === 0 ? 1.08 : 0.92, -0.005, tradMaleVest);
    } else {
      addPart(bodyPivot, G_BOX, shoulderW, 0.44, torsoD, 0, 1.12, 0, topHex);
      addPart(bodyPivot, G_CONE, shoulderW * 1.48, 0.58, torsoD * 1.55, 0, 0.74, 0, topHex);
      addPart(bodyPivot, G_BOX, shoulderW + 0.05, 0.34, torsoD + 0.05, 0, 1.16, -0.01, pick([0x9c8b78, 0x6b3a3a, 0x3b4d5c], s));
    }
  } else {
    if (isMale) {
      addPart(bodyPivot, G_BOX, shoulderW, 0.56, torsoD + 0.02, 0, 1.04, 0, topHex);
    } else {
      addPart(bodyPivot, G_BOX, shoulderW, 0.42, torsoD, 0, 1.11, 0, topHex);
      addPart(bodyPivot, G_CONE, shoulderW * 1.32, 0.36, torsoD * 1.35, 0, 0.82, 0, topHex);
      if (!isChild) {
        const scarfHex = pick([0xf2e8d8, 0xe8b4a0, 0xb8d4c8, 0xd4a44a], s + 3);
        addPart(bodyPivot, G_BOX, shoulderW + 0.06, 0.08, torsoD + 0.06, 0, 1.3, 0, scarfHex);
        addPart(bodyPivot, G_BOX, 0.09, 0.42, 0.04, -shoulderW * 0.42, 1.08, torsoD * 0.52, scarfHex);
      }
    }
  }

  // Articulated 2-segment arms (shoulder y = 1.28 -> upper arm 0.24 -> elbow -> forearm 0.24 -> hand)
  const makeArm = (side: -1 | 1) => {
    const sleeveHex = isTrad && isMale && s % 2 !== 0 ? tradMaleVest : topHex;
    const sh = new THREE.Group();
    sh.position.set(side * (shoulderW * 0.5 + 0.05), 1.28, 0);
    addPart(sh, G_CYL, 0.09, 0.24, 0.09, 0, -0.12, 0, sleeveHex);
    const el = new THREE.Group();
    el.position.set(0, -0.24, 0);
    addPart(el, G_CYL, 0.082, 0.24, 0.082, 0, -0.12, 0, sleeveHex);
    addPart(el, G_SPH, 0.08, 0.08, 0.08, 0, -0.26, 0, skinHex, 0.78);
    sh.add(el);
    return { sh, el };
  };
  const lArm = makeArm(-1);
  const rArm = makeArm(1);
  const leftArm = lArm.sh;
  const rightArm = rArm.sh;
  bodyPivot.add(leftArm, rightArm);

  // Head wrapped inside headPivot (for smooth +-0.45 rad dynamic gaze tracking!)
  const headR = isChild ? 0.25 : 0.22;
  const headY = 1.47;
  const headPivot = new THREE.Group();
  headPivot.position.set(0, headY, 0);
  bodyPivot.add(headPivot);
  addPart(headPivot, G_SPH, headR, headR * 1.08, headR, 0, 0, 0, skinHex, 0.76);

  // Headgear & Hair
  if (isElder && isMale) {
    addPart(headPivot, G_CYL, 0.25, 0.09, 0.25, 0, 0.11, 0, pakolHex, 0.92);
    addPart(headPivot, G_CYL, 0.21, 0.08, 0.21, 0, 0.16, 0, pakolHex, 0.92);
    addPart(headPivot, G_BOX, 0.13, 0.08, 0.08, 0, -0.08, 0.08, hairHex, 0.9);
  } else if (isElder && !isMale) {
    addPart(headPivot, G_CYL, 0.22, 0.1, 0.22, 0, 0.11, 0, tradFemTunic, 0.88);
    addPart(headPivot, G_CYL, 0.23, 0.04, 0.23, 0, 0.08, 0, iraaghiBand, 0.8);
    const chadorHex = pick([0xf2ece0, 0xe8d5b8, 0xd8c8c0], s);
    addPart(headPivot, G_BOX, 0.34, 0.62, 0.07, 0, -0.22, -0.11, chadorHex, 0.9);
  } else if (isMale) {
    addPart(headPivot, G_SPH, headR * 1.02, headR * 0.68, headR * 1.02, 0, 0.06, -0.01, hairHex, 0.88);
  } else {
    addPart(headPivot, G_SPH, headR * 1.06, headR * 0.86, headR * 1.08, 0, 0.04, -0.02, hairHex, 0.86);
    if (isChild) {
      addPart(headPivot, G_SPH, 0.09, 0.13, 0.09, -0.14, 0, -0.05, hairHex);
      addPart(headPivot, G_SPH, 0.09, 0.13, 0.09, 0.14, 0, -0.05, hairHex);
    } else if (s % 2 === 0) {
      addPart(headPivot, G_SPH, 0.11, 0.11, 0.11, 0, 0.02, -0.14, hairHex);
    } else {
      addPart(headPivot, G_CYL, 0.08, 0.26, 0.08, 0, -0.14, -0.11, hairHex);
    }
  }

  g.scale.setScalar(scale);
  g.userData = {
    npcId: profile.id,
    homeId: profile.homeId,
    leftLeg,
    rightLeg,
    leftKnee: lLeg.knee,
    rightKnee: rLeg.knee,
    leftArm,
    rightArm,
    leftElbow: lArm.el,
    rightElbow: rArm.el,
    headPivot,
    hipHeightLocal: 0.74 * scale,
    totalHeight: targetH,
    bodyPivot
  };
  return g;
}

interface MemberBlueprint {
  gender: NPCGender;
  ageGroup: NPCAgeGroup;
  attire: NPCAttireStyle;
  role: string;
  bedIdx: number;
  bedOffX: number;
}

interface HouseholdScenario {
  label: string;
  members: MemberBlueprint[];
}

/** Rolls a culturally authentic, bed-aware household scenario matching exact tier probabilities */
function rollScenarioForHouse(house: HunzaHouseInstance): HouseholdScenario {
  const r = Math.random();
  const pickAdultAttire = (tradBias = 0.25): NPCAttireStyle => (Math.random() < tradBias ? 'traditional' : 'modern');

  if (house.tier === 'small') {
    // Small Cottage: 1 bed, max 3 people, ZERO elders allowed!
    if (r < 0.6) {
      return {
        label: 'Young Couple + 1 Child',
        members: [
          { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Husband', bedIdx: 0, bedOffX: -0.32 },
          { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Wife', bedIdx: 0, bedOffX: 0.32 },
          { gender: Math.random() < 0.5 ? 'male' : 'female', ageGroup: 'child', attire: 'modern', role: 'Child', bedIdx: 1, bedOffX: 0 }
        ]
      };
    }
    return {
      label: 'Young Couple',
      members: [
        { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Husband', bedIdx: 0, bedOffX: -0.32 },
        { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Wife', bedIdx: 0, bedOffX: 0.32 }
      ]
    };
  }

  if (house.tier === 'medium') {
    // Medium Family Home: 2 bedrooms (40% Nuclear 4, 25% Young 3, 20% Older Couple 2, 15% Multi-Gen 4)
    if (r < 0.4) {
      return {
        label: 'Nuclear Family (4)',
        members: [
          { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Husband', bedIdx: 0, bedOffX: -0.32 },
          { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Wife', bedIdx: 0, bedOffX: 0.32 },
          { gender: 'male', ageGroup: 'teen', attire: 'modern', role: 'Son', bedIdx: 1, bedOffX: -0.3 },
          { gender: 'female', ageGroup: 'child', attire: 'modern', role: 'Daughter', bedIdx: 1, bedOffX: 0.3 }
        ]
      };
    }
    if (r < 0.65) {
      return {
        label: 'Young Family (3)',
        members: [
          { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Husband', bedIdx: 0, bedOffX: -0.32 },
          { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Wife', bedIdx: 0, bedOffX: 0.32 },
          { gender: Math.random() < 0.5 ? 'male' : 'female', ageGroup: 'child', attire: 'modern', role: 'Child', bedIdx: 1, bedOffX: 0 }
        ]
      };
    }
    if (r < 0.85) {
      return {
        label: 'Older Couple (Traditional)',
        members: [
          { gender: 'male', ageGroup: 'elder', attire: 'traditional', role: 'Elder Husband', bedIdx: 0, bedOffX: -0.32 },
          { gender: 'female', ageGroup: 'elder', attire: 'traditional', role: 'Elder Wife', bedIdx: 0, bedOffX: 0.32 }
        ]
      };
    }
    return {
      label: 'Multi-Generational Family (4)',
      members: [
        { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Husband', bedIdx: 0, bedOffX: -0.32 },
        { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Wife', bedIdx: 0, bedOffX: 0.32 },
        { gender: Math.random() < 0.5 ? 'male' : 'female', ageGroup: 'elder', attire: 'traditional', role: 'Elder Parent', bedIdx: 1, bedOffX: 0 },
        { gender: 'female', ageGroup: 'child', attire: 'modern', role: 'Child', bedIdx: 1, bedOffX: 0.3 }
      ]
    };
  }

  if (house.tier === 'large') {
    // Large Courtyard Compound: 3 beds + hujra (45% Joint 7-8, 35% Large Nuclear 5-7, 20% Extended w/ Elder 6)
    if (r < 0.45) {
      const members: MemberBlueprint[] = [
        { gender: 'male', ageGroup: 'elder', attire: 'traditional', role: 'Grandfather', bedIdx: 0, bedOffX: -0.32 },
        { gender: 'female', ageGroup: 'elder', attire: 'traditional', role: 'Grandmother', bedIdx: 0, bedOffX: 0.32 },
        { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Husband', bedIdx: 1, bedOffX: -0.32 },
        { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Wife', bedIdx: 1, bedOffX: 0.32 },
        { gender: 'male', ageGroup: 'teen', attire: 'modern', role: 'Son', bedIdx: 2, bedOffX: -0.3 },
        { gender: 'female', ageGroup: 'teen', attire: 'modern', role: 'Daughter', bedIdx: 2, bedOffX: 0.3 },
        { gender: 'male', ageGroup: 'child', attire: 'modern', role: 'Young Son', bedIdx: 2, bedOffX: 0 }
      ];
      if (Math.random() < 0.5) {
        members.push({ gender: 'female', ageGroup: 'child', attire: 'modern', role: 'Young Daughter', bedIdx: 2, bedOffX: 0 });
      }
      return { label: `Joint Family with Elders (${members.length})`, members };
    }
    if (r < 0.8) {
      const members: MemberBlueprint[] = [
        { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Husband', bedIdx: 0, bedOffX: -0.32 },
        { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Wife', bedIdx: 0, bedOffX: 0.32 },
        { gender: 'male', ageGroup: 'teen', attire: 'modern', role: 'Son', bedIdx: 1, bedOffX: -0.3 },
        { gender: 'female', ageGroup: 'teen', attire: 'modern', role: 'Daughter', bedIdx: 1, bedOffX: 0.3 },
        { gender: 'male', ageGroup: 'child', attire: 'modern', role: 'Child', bedIdx: 2, bedOffX: -0.3 },
        { gender: 'female', ageGroup: 'child', attire: 'modern', role: 'Child', bedIdx: 2, bedOffX: 0.3 }
      ];
      return { label: `Large Nuclear Family (${members.length})`, members };
    }
    return {
      label: 'Extended Family with Elder (6)',
      members: [
        { gender: Math.random() < 0.5 ? 'male' : 'female', ageGroup: 'elder', attire: 'traditional', role: 'Elder Parent', bedIdx: 0, bedOffX: 0 },
        { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Husband', bedIdx: 1, bedOffX: -0.32 },
        { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(), role: 'Wife', bedIdx: 1, bedOffX: 0.32 },
        { gender: 'male', ageGroup: 'teen', attire: 'modern', role: 'Son', bedIdx: 2, bedOffX: -0.3 },
        { gender: 'female', ageGroup: 'child', attire: 'modern', role: 'Daughter', bedIdx: 2, bedOffX: 0.3 },
        { gender: 'male', ageGroup: 'child', attire: 'modern', role: 'Child', bedIdx: 2, bedOffX: 0 }
      ]
    };
  }

  if (house.tier === 'modern_villa') {
    if (r < 0.6) {
      return {
        label: 'Modern Hunza Family (4)',
        members: [
          { gender: 'male', ageGroup: 'adult', attire: 'modern', role: 'Husband', bedIdx: 0, bedOffX: -0.32 },
          { gender: 'female', ageGroup: 'adult', attire: 'modern', role: 'Wife', bedIdx: 0, bedOffX: 0.32 },
          { gender: 'male', ageGroup: 'teen', attire: 'modern', role: 'Youth Son', bedIdx: 1, bedOffX: -0.3 },
          { gender: 'female', ageGroup: 'child', attire: 'modern', role: 'Daughter', bedIdx: 1, bedOffX: 0.3 }
        ]
      };
    }
    return {
      label: 'Modern Multi-Gen Villa (5)',
      members: [
        { gender: 'male', ageGroup: 'adult', attire: 'modern', role: 'Husband', bedIdx: 0, bedOffX: -0.32 },
        { gender: 'female', ageGroup: 'adult', attire: 'modern', role: 'Wife', bedIdx: 0, bedOffX: 0.32 },
        { gender: Math.random() < 0.5 ? 'male' : 'female', ageGroup: 'elder', attire: 'traditional', role: 'Elder Parent', bedIdx: 1, bedOffX: -0.3 },
        { gender: 'male', ageGroup: 'teen', attire: 'modern', role: 'Son', bedIdx: 1, bedOffX: 0.3 },
        { gender: 'female', ageGroup: 'child', attire: 'modern', role: 'Daughter', bedIdx: 1, bedOffX: 0.3 }
      ]
    };
  }

  // Traditional Heritage Ha (50% Joint 5-6, 35% Older Couple 2, 15% Extended 4)
  if (r < 0.5) {
    const members: MemberBlueprint[] = [
      { gender: 'male', ageGroup: 'elder', attire: 'traditional', role: 'Elder Grandfather', bedIdx: 0, bedOffX: -0.32 },
      { gender: 'female', ageGroup: 'elder', attire: 'traditional', role: 'Elder Grandmother', bedIdx: 0, bedOffX: 0.32 },
      { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(0.55), role: 'Adult Son', bedIdx: 1, bedOffX: -0.32 },
      { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(0.55), role: 'Daughter-in-Law', bedIdx: 1, bedOffX: 0.32 },
      { gender: 'male', ageGroup: 'child', attire: 'modern', role: 'Grandchild', bedIdx: 2, bedOffX: 0 }
    ];
    if (Math.random() < 0.5) {
      members.push({ gender: 'female', ageGroup: 'child', attire: 'modern', role: 'Grandchild', bedIdx: 2, bedOffX: 0.3 });
    }
    return { label: `Traditional Joint Family (${members.length})`, members };
  }
  if (r < 0.85) {
    return {
      label: 'Older Traditional Couple (2)',
      members: [
        { gender: 'male', ageGroup: 'elder', attire: 'traditional', role: 'Elder Husband', bedIdx: 0, bedOffX: -0.32 },
        { gender: 'female', ageGroup: 'elder', attire: 'traditional', role: 'Elder Wife', bedIdx: 0, bedOffX: 0.32 }
      ]
    };
  }
  return {
    label: 'Traditional Extended Family (4)',
    members: [
      { gender: 'female', ageGroup: 'elder', attire: 'traditional', role: 'Elder Mother', bedIdx: 0, bedOffX: 0 },
      { gender: 'male', ageGroup: 'adult', attire: pickAdultAttire(0.5), role: 'Husband', bedIdx: 1, bedOffX: -0.32 },
      { gender: 'female', ageGroup: 'adult', attire: pickAdultAttire(0.5), role: 'Wife', bedIdx: 1, bedOffX: 0.32 },
      { gender: 'male', ageGroup: 'child', attire: 'modern', role: 'Child', bedIdx: 2, bedOffX: 0 }
    ]
  };
}

/**
 * Manages all Hunza Valley household NPCs, doorway-aware daily routines, supermarket jobs & shifts,
 * grocery shopping trips, and coordinated family meals (Breakfast, Lunch, Dinner) at 60 FPS!
 */
export class HunzaHouseholdManager {
  readonly group = new THREE.Group();
  readonly npcs = new Map<number, HunzaNPCAgent>();
  private readonly houseResidents = new Map<number, number[]>();
  private readonly occupiedBathrooms = new Map<string, number>(); // key = `${houseId}_${bathIdx}` -> npcId
  private readonly worldPositionsBuf: Array<{ x: number; z: number }> = [];
  private readonly steamPuffs: Array<{ mesh: THREE.Mesh; phase: number; active: boolean }> = [];
  private readonly steamMat = new THREE.MeshBasicMaterial({ color: 0xf4f7fa, transparent: true, opacity: 0.34, depthWrite: false });
  private animClock = 0;
  private nextNpcId = 1;

  getWorldPositions(): ReadonlyArray<{ x: number; z: number }> {
    const out = this.worldPositionsBuf;
    let i = 0;
    for (const a of this.npcs.values()) {
      if (i < out.length) {
        out[i].x = a.mesh.position.x;
        out[i].z = a.mesh.position.z;
      } else {
        out.push({ x: a.mesh.position.x, z: a.mesh.position.z });
      }
      i++;
    }
    out.length = i;
    return out;
  }

  private worldToHouseLocal(h: HunzaHouseInstance, wx: number, wz: number): [number, number] {
    const dx = wx - h.x;
    const dz = wz - h.z;
    const c = Math.cos(-h.yaw);
    const s = Math.sin(-h.yaw);
    return [dx * c + dz * s - h.bodyOffsetX, -dx * s + dz * c - h.bodyOffsetZ];
  }

  private houseLocalToWorld(h: HunzaHouseInstance, lx: number, lz: number, wy: number): THREE.Vector3 {
    const px = h.bodyOffsetX + lx;
    const pz = h.bodyOffsetZ + lz;
    const c = Math.cos(h.yaw);
    const s = Math.sin(h.yaw);
    return new THREE.Vector3(h.x + px * c + pz * s, wy, h.z - px * s + pz * c);
  }

  private resetAllProps(a: HunzaNPCAgent): void {
    const wp = a.mesh.userData.womanProps as Record<string, THREE.Object3D> | undefined;
    if (wp) for (const k of Object.keys(wp)) wp[k].visible = false;
    const rp = a.mesh.userData.roleProps as Record<string, THREE.Object3D> | undefined;
    if (rp) for (const k of Object.keys(rp)) if (k !== 'apron') rp[k].visible = false;
    a.groceryBag.visible = false;
  }

  private beginPoseBlend(a: HunzaNPCAgent, pos: THREE.Vector3, quat: THREE.Quaternion): void {
    a.blendTargetPos = pos.clone();
    a.blendTargetQuat = quat.clone();
    a.blendTimer = 0.35;
  }

  private ensureSteamPuffs(): void {
    if (this.steamPuffs.length > 0) return;
    const g = new THREE.SphereGeometry(0.11, 6, 5);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(g, this.steamMat);
      m.visible = false;
      this.group.add(m);
      this.steamPuffs.push({ mesh: m, phase: i * 0.33, active: false });
    }
  }

  private releaseClaimedSlots(a: HunzaNPCAgent): void {
    this.resetAllProps(a);
    const resetLimbs = () => {
      const ud = a.mesh.userData;
      for (const k of ['leftLeg', 'rightLeg', 'leftKnee', 'rightKnee', 'leftArm', 'rightArm', 'leftElbow', 'rightElbow']) {
        const g = ud[k] as THREE.Group | undefined;
        if (g) {
          g.rotation.x = 0;
          g.rotation.z = 0;
        }
      }
      const bp = ud.bodyPivot as THREE.Group | undefined;
      if (bp) {
        bp.rotation.set(0, 0, 0);
        bp.position.y = 0;
        bp.scale.y = 1;
      }
      const hp = ud.headPivot as THREE.Group | undefined;
      if (hp) {
        hp.rotation.set(0, 0, 0);
      }
      a.mesh.rotation.set(0, 0, 0);
      a.blendTargetPos = null;
      a.blendTargetQuat = null;
      a.blendTimer = 0;
      a.isTransitioningToSlot = false;
    };
    if (a.claimedSleep) {
      if (a.claimedSleep.occupantId === a.id) a.claimedSleep.occupantId = null;
      const app = a.claimedSleep.approachPos.clone();
      a.claimedSleep = null;
      a.pose = 'stand';
      resetLimbs();
      a.mesh.position.copy(app);
    }
    if (a.claimedSeat) {
      if (a.claimedSeat.occupantId === a.id) a.claimedSeat.occupantId = null;
      const app = a.claimedSeat.approachPos.clone();
      a.claimedSeat = null;
      a.pose = 'stand';
      resetLimbs();
      a.mesh.position.copy(app);
    }
    if (a.claimedStand) {
      if (a.claimedStand.occupantId === a.id) a.claimedStand.occupantId = null;
      a.claimedStand = null;
    }
  }

  getTotalPopulation(): number {
    return this.npcs.size;
  }

  getResidentsForHouse(houseId: number): HunzaNPCAgent[] {
    const ids = this.houseResidents.get(houseId) ?? [];
    return ids.map((id) => this.npcs.get(id)).filter((a): a is HunzaNPCAgent => Boolean(a));
  }

  /** Assigns up to 2 unemployed Adult/Teen NPCs per supermarket (never Elders/Children; prefers max 1 per small home) */
  assignSupermarketJobs(houses: Map<number, HunzaHouseInstance>, markets: Map<number, HunzaSupermarketInstance>): void {
    for (const m of markets.values()) {
      m.workers = m.workers.filter((id) => {
        const a = this.npcs.get(id);
        return Boolean(a && a.job?.workplaceId === m.id);
      });

      while (m.workers.length < 2) {
        let candidate: HunzaNPCAgent | null = null;
        for (const h of houses.values()) {
          const members = this.getResidentsForHouse(h.id);
          const employedInHome = members.filter((r) => r.job !== null).length;
          if (h.tier === 'small' && employedInHome >= 1) continue;
          const avail = members.find((r) => r.job === null && (r.ageGroup === 'adult' || r.ageGroup === 'teen'));
          if (avail) {
            candidate = avail;
            break;
          }
        }
        if (!candidate) break;
        const role: 'cashier' | 'stocker' = m.workers.length === 0 ? 'cashier' : 'stocker';
        candidate.job = { type: 'supermarket', workplaceId: m.id, role };
        m.workers.push(candidate.id);
      }
    }
  }

  clearJobsForSupermarket(marketId: number): void {
    for (const a of this.npcs.values()) {
      if (a.job?.workplaceId === marketId) {
        a.job = null;
        a.currentActivity = 'Returning Home';
      }
      if (a.shopMarketId === marketId) {
        a.shopStage = 'none';
        a.shopMarketId = null;
        a.groceryBag.visible = false;
      }
    }
  }

  spawnHouseholdForHouse(house: HunzaHouseInstance): HunzaNPCAgent[] {
    this.removeHouseholdForHouse(house.id);
    const scenario = rollScenarioForHouse(house);
    const surname = pick(SURNAMES, house.id * 7 + 3);
    const spawnSlots: THREE.Vector3[] = [
      house.meta.livingSlot.clone(),
      house.meta.hallHubWorldPos.clone(),
      house.meta.verandaSlot.clone(),
      house.meta.kitchenSlot.clone()
    ];

    const spawned: HunzaNPCAgent[] = [];
    const ids: number[] = [];

    scenario.members.forEach((bp, idx) => {
      const id = this.nextNpcId++;
      const first = pick(bp.gender === 'male' ? MALE_NAMES : FEMALE_NAMES, id * 5 + idx);
      const age =
        bp.ageGroup === 'elder'
          ? 60 + ((id * 7) % 19)
          : bp.ageGroup === 'adult'
            ? 22 + ((id * 11) % 20)
            : bp.ageGroup === 'teen'
              ? 13 + ((id * 5) % 7)
              : 5 + ((id * 3) % 7);
      const walkSpeed =
        bp.ageGroup === 'elder' ? 0.75 : bp.ageGroup === 'child' ? 1.15 : bp.ageGroup === 'teen' ? 1.1 : 1.0;

      const profile: HunzaNPCProfile = {
        id,
        name: `${first} ${surname}`,
        gender: bp.gender,
        ageGroup: bp.ageGroup,
        age,
        attire: bp.attire,
        familyRole: bp.role,
        householdLabel: scenario.label,
        homeId: house.id,
        bedSlotIndex: Math.min(bp.bedIdx * 2 + (bp.bedOffX > 0 ? 1 : 0), Math.max(0, house.sleepSlots.length - 1)),
        bedOffsetX: bp.bedOffX,
        walkSpeed
      };

      const isWoman = profile.gender === 'female' && (profile.ageGroup === 'adult' || profile.ageGroup === 'elder');
      const mesh = isWoman ? buildHunzaWomanMesh(profile) : buildDetailedHunzaNPC(profile);
      let groceryBag: THREE.Mesh;
      if (isWoman && mesh.userData.womanProps?.groceryBag) {
        groceryBag = mesh.userData.womanProps.groceryBag as THREE.Mesh;
      } else if (mesh.userData.roleProps?.groceryBag) {
        groceryBag = mesh.userData.roleProps.groceryBag as THREE.Mesh;
      } else {
        // Grocery bag attached slightly outward from lower right elbow/hand pivot so it never clips leg/coat
        const rightElbow = (mesh.userData.rightElbow ?? mesh.userData.rightArm) as THREE.Group;
        groceryBag = new THREE.Mesh(G_BOX, getMat(0xc89658, 0.85));
        groceryBag.scale.set(0.18, 0.24, 0.12);
        groceryBag.position.set(0.11, mesh.userData.rightElbow ? -0.34 : -0.58, 0.04);
        groceryBag.visible = false;
        rightElbow.add(groceryBag);
      }

      const slot = spawnSlots[idx % spawnSlots.length].clone();
      const ang = (idx / Math.max(1, scenario.members.length)) * Math.PI * 2;
      slot.x += Math.cos(ang) * 0.4;
      slot.z += Math.sin(ang) * 0.4;
      mesh.position.copy(slot);
      mesh.rotation.y = house.yaw;
      this.group.add(mesh);

      const agent: HunzaNPCAgent = {
        ...profile,
        mesh,
        groceryBag,
        scheduleOffset: (((id * 17) % 70) - 35) * 0.01, // -0.35h to +0.35h
        currentActivity: 'Relaxing in Hall',
        pose: 'stand',
        faceTarget: house.meta.bukhariWorldPos.clone(),
        job: null,
        isOutdoor: false,
        zone: 'hall',
        waypointQueue: [],
        decisionTimer: 1.0 + (idx % 4) * 1.2,
        walkPhase: idx * 1.3,
        inBathroomKey: null,
        shopStage: 'none',
        shopMarketId: null,
        shopTimer: 0,
        seatIndex: idx,
        hipHeightLocal: (mesh.userData.hipHeightLocal as number | undefined) ?? 0.74,
        totalHeight: (mesh.userData.totalHeight as number | undefined) ?? 1.68,
        claimedSleep: null,
        claimedSeat: null,
        claimedStand: null,
        stuckTimer: 0,
        lastCheckX: slot.x,
        lastCheckZ: slot.z,
        relaxSepTimer: 0,
        greetTimer: 0,
        greetCooldown: 0,
        doorYieldTimer: 0,
        doorYieldCooldown: 0,
        crossCheckTimer: 0,
        crossDone: false,
        finalDest: null,
        blendTargetPos: null,
        blendTargetQuat: null,
        blendTimer: 0,
        insideBuildingId: house.id,
        isTransitioningToSlot: false,
        stockerStage: 'to_stockroom',
        stockerTimer: 0,
        stockerAisleIdx: 0
      };
      this.npcs.set(id, agent);
      ids.push(id);
      spawned.push(agent);
    });

    this.houseResidents.set(house.id, ids);
    house.residents = spawned.length;
    house.householdLabel = scenario.label;
    return spawned;
  }

  removeHouseholdForHouse(houseId: number): void {
    const ids = this.houseResidents.get(houseId);
    if (!ids) return;
    for (const id of ids) {
      const a = this.npcs.get(id);
      if (a) {
        this.releaseClaimedSlots(a);
        if (a.inBathroomKey) this.occupiedBathrooms.delete(a.inBathroomKey);
        this.group.remove(a.mesh);
        this.npcs.delete(id);
      }
    }
    this.houseResidents.delete(houseId);
  }

  /** Traces concrete road sidewalk centerline points between two roadAttach points (ZERO diagonal grass cutting!) */
  private pushSidewalkPath(
    q: THREE.Vector3[],
    roadNet: RoadNetwork,
    segIdA: number | null,
    ptA: THREE.Vector3,
    segIdB: number | null,
    ptB: THREE.Vector3
  ): void {
    if (segIdA === null || segIdB === null) return;
    const sampleSidewalkOnSeg = (segId: number, refX: number, refZ: number, tStart: number, tEnd: number) => {
      const seg = roadNet.segments.get(segId);
      if (!seg) return;
      const spec = ROAD_SPECS[seg.type];
      const swOff = spec.asphaltHalfWidth + spec.sidewalkWidth * 0.5;
      const midPt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, (tStart + tEnd) * 0.5);
      const midTan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, (tStart + tEnd) * 0.5);
      const tl = Math.hypot(midTan.x, midTan.z) || 1;
      const side = (refX - midPt.x) * (-midTan.z / tl) + (refZ - midPt.z) * (midTan.x / tl) >= 0 ? 1 : -1;
      const steps = Math.max(2, Math.ceil((Math.abs(tEnd - tStart) * seg.length) / 3.5));
      for (let i = 0; i <= steps; i++) {
        const t = tStart + ((tEnd - tStart) * i) / steps;
        const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tn = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const l = Math.hypot(tn.x, tn.z) || 1;
        q.push(new THREE.Vector3(p.x + (-tn.z / l) * side * swOff, p.y + 0.14, p.z + (tn.x / l) * side * swOff));
      }
    };
    const closestT = (segId: number, wx: number, wz: number): number => {
      const seg = roadNet.segments.get(segId);
      if (!seg) return 0.5;
      let bestT = 0.5;
      let bestD = Infinity;
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const d = Math.hypot(wx - p.x, wz - p.z);
        if (d < bestD) { bestD = d; bestT = t; }
      }
      return bestT;
    };
    const tA = closestT(segIdA, ptA.x, ptA.z);
    const tB = closestT(segIdB, ptB.x, ptB.z);
    if (segIdA === segIdB) {
      sampleSidewalkOnSeg(segIdA, (ptA.x + ptB.x) * 0.5, (ptA.z + ptB.z) * 0.5, tA, tB);
      return;
    }
    const sA = roadNet.segments.get(segIdA);
    const sB = roadNet.segments.get(segIdB);
    if (!sA || !sB) return;
    // BFS over roadNet nodes from segA endpoints to segB endpoints
    const targetNodes = new Set([sB.startNodeId, sB.endNodeId]);
    const queue: Array<{ node: number; segs: Array<{ id: number; forward: boolean }> }> = [
      { node: sA.startNodeId, segs: [] },
      { node: sA.endNodeId, segs: [] }
    ];
    const visited = new Set<number>([sA.startNodeId, sA.endNodeId]);
    let foundPath: Array<{ id: number; forward: boolean }> | null = null;
    let firstNode = sA.endNodeId;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (targetNodes.has(cur.node)) {
        foundPath = cur.segs;
        firstNode = cur.segs.length > 0
          ? (() => {
              const firstSeg = roadNet.segments.get(cur.segs[0].id)!;
              return cur.segs[0].forward ? firstSeg.startNodeId : firstSeg.endNodeId;
            })()
          : cur.node;
        break;
      }
      const nodeObj = roadNet.nodes.get(cur.node);
      if (!nodeObj) continue;
      for (const sid of nodeObj.connectedSegments) {
        const sg = roadNet.segments.get(sid);
        if (!sg) continue;
        const nextN = sg.startNodeId === cur.node ? sg.endNodeId : sg.startNodeId;
        if (!visited.has(nextN)) {
          visited.add(nextN);
          queue.push({ node: nextN, segs: [...cur.segs, { id: sid, forward: sg.startNodeId === cur.node }] });
        }
      }
    }
    if (foundPath) {
      sampleSidewalkOnSeg(segIdA, ptA.x, ptA.z, tA, firstNode === sA.startNodeId ? 0 : 1);
      for (const step of foundPath) {
        sampleSidewalkOnSeg(step.id, ptA.x, ptA.z, step.forward ? 0 : 1, step.forward ? 1 : 0);
      }
      const lastNode = foundPath.length > 0
        ? (() => {
            const ls = roadNet.segments.get(foundPath[foundPath.length - 1].id)!;
            return foundPath[foundPath.length - 1].forward ? ls.endNodeId : ls.startNodeId;
          })()
        : firstNode;
      sampleSidewalkOnSeg(segIdB, ptB.x, ptB.z, lastNode === sB.startNodeId ? 0 : 1, tB);
    }
  }

  /** NavGrid BFS/A* routing so NPCs ALWAYS walk around furniture, through door portals & along sidewalks! */
  private routeTo(
    a: HunzaNPCAgent,
    house: HunzaHouseInstance,
    dest: THREE.Vector3,
    destZone: 'room' | 'hall' | 'outdoor' | 'market',
    spread = 0.0,
    market?: HunzaSupermarketInstance | null
  ): void {
    const q: THREE.Vector3[] = [];
    const curOutdoor = a.isOutdoor || a.zone === 'outdoor' || a.zone === 'market';
    const nextOutdoor = destZone === 'outdoor' || destZone === 'market';
    const floorWorldY = house.y + house.floorY + 0.08;

    const pushLocalNav = (fromW: THREE.Vector3, toW: THREE.Vector3) => {
      const [sx, sz] = this.worldToHouseLocal(house, fromW.x, fromW.z);
      const [tx, tz] = this.worldToHouseLocal(house, toW.x, toW.z);
      const pts = findLocalNavPath(house.navGrid, sx, sz, tx, tz);
      for (const [px, pz] of pts) {
        q.push(this.houseLocalToWorld(house, px, pz, floorWorldY));
      }
    };

    const pushMarketNav = (mk: HunzaSupermarketInstance, fromW: THREE.Vector3, toW: THREE.Vector3) => {
      const dxF = fromW.x - mk.x;
      const dzF = fromW.z - mk.z;
      const c = Math.cos(-mk.yaw);
      const s = Math.sin(-mk.yaw);
      const sx = dxF * c + dzF * s - 2.8;
      const sz = -dxF * s + dzF * c + 1.4;
      const dxT = toW.x - mk.x;
      const dzT = toW.z - mk.z;
      const tx = dxT * c + dzT * s - 2.8;
      const tz = -dxT * s + dzT * c + 1.4;
      const pts = findLocalNavPath(mk.navGrid, sx, sz, tx, tz);
      const cW = Math.cos(mk.yaw);
      const sW = Math.sin(mk.yaw);
      for (const [px, pz] of pts) {
        const rx = 2.8 + px;
        const rz = -1.4 + pz;
        q.push(new THREE.Vector3(mk.x + rx * cW + rz * sW, mk.y + 0.63, mk.z - rx * sW + rz * cW));
      }
    };

    const hDoorOut = house.meta.doorOutsidePos;
    const hDoorIn = house.meta.doorInsidePos;

    if (curOutdoor && !nextOutdoor) {
      if (a.insideBuildingId !== null && a.insideBuildingId !== house.id && market) {
        pushMarketNav(market, a.mesh.position, market.meta.doorInsidePos);
        q.push(market.meta.doorInsidePos.clone(), market.meta.doorOutsidePos.clone(), market.meta.roadAttachPos.clone());
        this.pushSidewalkPath(q, house.roadNet, market.meta.nearestRoadSegmentId, market.meta.roadAttachPos, house.meta.nearestRoadSegmentId, house.meta.roadAttachPos);
        q.push(house.meta.roadAttachPos.clone());
      } else if (market && a.zone === 'market') {
        q.push(market.meta.roadAttachPos.clone());
        this.pushSidewalkPath(q, house.roadNet, market.meta.nearestRoadSegmentId, market.meta.roadAttachPos, house.meta.nearestRoadSegmentId, house.meta.roadAttachPos);
        q.push(house.meta.roadAttachPos.clone());
      }
      // Strictly chain: doorOutside -> doorInside -> house.navGrid -> targetSlot
      q.push(hDoorOut.clone(), hDoorIn.clone());
      pushLocalNav(hDoorIn, dest);
    } else if (!curOutdoor && nextOutdoor) {
      // Strictly chain: house.navGrid -> doorInside -> doorOutside
      pushLocalNav(a.mesh.position, hDoorIn);
      q.push(hDoorIn.clone(), hDoorOut.clone());
      if (destZone === 'market' && market) {
        q.push(house.meta.roadAttachPos.clone());
        this.pushSidewalkPath(q, house.roadNet, house.meta.nearestRoadSegmentId, house.meta.roadAttachPos, market.meta.nearestRoadSegmentId, market.meta.roadAttachPos);
        q.push(market.meta.roadAttachPos.clone(), market.meta.doorOutsidePos.clone(), market.meta.doorInsidePos.clone());
        pushMarketNav(market, market.meta.doorInsidePos, dest);
      }
    } else if (!curOutdoor && !nextOutdoor) {
      pushLocalNav(a.mesh.position, dest);
    } else if (destZone === 'market' && market) {
      if (a.insideBuildingId !== market.id) {
        q.push(house.meta.roadAttachPos.clone());
        this.pushSidewalkPath(q, house.roadNet, house.meta.nearestRoadSegmentId, house.meta.roadAttachPos, market.meta.nearestRoadSegmentId, market.meta.roadAttachPos);
        q.push(market.meta.roadAttachPos.clone(), market.meta.doorOutsidePos.clone(), market.meta.doorInsidePos.clone());
        pushMarketNav(market, market.meta.doorInsidePos, dest);
      } else {
        pushMarketNav(market, a.mesh.position, dest);
      }
    } else if (destZone === 'outdoor' && a.insideBuildingId !== null && a.insideBuildingId !== house.id && market) {
      pushMarketNav(market, a.mesh.position, market.meta.doorInsidePos);
      q.push(market.meta.doorInsidePos.clone(), market.meta.doorOutsidePos.clone(), market.meta.roadAttachPos.clone());
      this.pushSidewalkPath(q, house.roadNet, market.meta.nearestRoadSegmentId, market.meta.roadAttachPos, house.meta.nearestRoadSegmentId, house.meta.roadAttachPos);
      q.push(house.meta.roadAttachPos.clone());
    }

    const finalPt = dest.clone();
    if (spread > 0) {
      const ang = (a.id * 2.39996) % (Math.PI * 2);
      finalPt.x += Math.cos(ang) * spread;
      finalPt.z += Math.sin(ang) * spread;
    }
    // Never let random spread land inside a solid wall/lamp/plant/furniture box!
    if (!nextOutdoor) {
      const [lx, lz] = this.worldToHouseLocal(house, finalPt.x, finalPt.z);
      const [clx, clz] = clampOutsideSolidBoxes(lx, lz, house.solidBoxes, 0.28);
      const clampedW = this.houseLocalToWorld(house, clx, clz, finalPt.y);
      finalPt.x = clampedW.x;
      finalPt.z = clampedW.z;
    } else if (destZone === 'market' && market) {
      const dxM = finalPt.x - market.x;
      const dzM = finalPt.z - market.z;
      const cM = Math.cos(-market.yaw);
      const sM = Math.sin(-market.yaw);
      const lx = dxM * cM + dzM * sM - 2.8;
      const lz = -dxM * sM + dzM * cM + 1.4;
      const [clx, clz] = clampOutsideSolidBoxes(lx, lz, market.solidBoxes, 0.28);
      const rx = 2.8 + clx;
      const rz = -1.4 + clz;
      const cW = Math.cos(market.yaw);
      const sW = Math.sin(market.yaw);
      finalPt.x = market.x + rx * cW + rz * sW;
      finalPt.z = market.z - rx * sW + rz * cW;
    }
    q.push(finalPt);
    a.finalDest = finalPt.clone();
    a.crossDone = false;
    a.crossCheckTimer = 0;
    a.waypointQueue = q;
    a.zone = destZone;
    a.isOutdoor = nextOutdoor;
  }

  /** Lightweight 2D geometric solid-box test for forward 3-ray feelers (zero Raycaster overhead!) */
  private isWorldBlocked(
    wx: number,
    wz: number,
    house: HunzaHouseInstance,
    market: HunzaSupermarketInstance | null
  ): boolean {
    const b = market ?? house;
    const dx = wx - b.x;
    const dz = wz - b.z;
    const c = Math.cos(-b.yaw);
    const s = Math.sin(-b.yaw);
    const ox = market ? 2.8 : house.bodyOffsetX;
    const oz = market ? -1.4 : house.bodyOffsetZ;
    const lx = dx * c + dz * s - ox;
    const lz = -dx * s + dz * c - oz;
    const pad = 0.16;
    for (const box of b.solidBoxes) {
      if (lx > box.minX - pad && lx < box.maxX + pad && lz > box.minZ - pad && lz < box.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  private releaseBathroom(a: HunzaNPCAgent): void {
    if (a.inBathroomKey) {
      if (this.occupiedBathrooms.get(a.inBathroomKey) === a.id) this.occupiedBathrooms.delete(a.inBathroomKey);
      a.inBathroomKey = null;
    }
  }

  private isSleepingTime(a: HunzaNPCAgent, h: number): boolean {
    const t = (h + a.scheduleOffset + 24) % 24;
    if (a.ageGroup === 'child') return t >= 21.0 || t < 7.0;
    if (a.ageGroup === 'elder') return t >= 21.5 || t < 6.0;
    return t >= 22.5 || t < 6.5;
  }

  private getBedTarget(a: HunzaNPCAgent, house: HunzaHouseInstance): THREE.Vector3 {
    const base = (house.meta.bedSlots[a.bedSlotIndex] ?? house.meta.livingSlot).clone();
    const cos = Math.cos(house.yaw);
    const sin = Math.sin(house.yaw);
    // Offset couples +-0.32m left/right cleanly on the mattress
    base.x += a.bedOffsetX * cos;
    base.z -= a.bedOffsetX * sin;
    base.y = house.y + 0.42 + 0.56; // Exact top of mattress!
    return base;
  }

  private applyPose(a: HunzaNPCAgent, dt: number, moving: boolean, skipLimbAnim: boolean, actualSpeed = 0): void {
    const ll = a.mesh.userData.leftLeg as THREE.Group;
    const rl = a.mesh.userData.rightLeg as THREE.Group;
    const lk = a.mesh.userData.leftKnee as THREE.Group;
    const rk = a.mesh.userData.rightKnee as THREE.Group;
    const la = a.mesh.userData.leftArm as THREE.Group;
    const ra = a.mesh.userData.rightArm as THREE.Group;
    const le = a.mesh.userData.leftElbow as THREE.Group | undefined;
    const re = a.mesh.userData.rightElbow as THREE.Group | undefined;
    const bp = a.mesh.userData.bodyPivot as THREE.Group;
    const hp = a.mesh.userData.headPivot as THREE.Group | undefined;
    const k = Math.min(1, dt * 10);
    const lr = (cur: number, tgt: number) => cur + (tgt - cur) * k;

    // Smooth 0.35s position/quaternion transition into seated or sleeping poses (zero teleporting!)
    if (a.blendTimer > 0 && a.blendTargetPos && a.blendTargetQuat) {
      a.blendTimer = Math.max(0, a.blendTimer - dt);
      const bt = Math.min(1, dt / Math.max(0.05, a.blendTimer + dt));
      a.mesh.position.lerp(a.blendTargetPos, bt);
      a.mesh.quaternion.slerp(a.blendTargetQuat, bt);
      if (a.blendTimer === 0) {
        a.mesh.position.copy(a.blendTargetPos);
        a.mesh.quaternion.copy(a.blendTargetQuat);
        a.blendTargetPos = null;
        a.blendTargetQuat = null;
      }
    }

    if (skipLimbAnim) return;

    // Target joint angles blended smoothly every frame
    let llx = 0, rlx = 0, llz = 0, rlz = 0, lkx = 0, rkx = 0, lkz = 0, rkz = 0;
    let lax = 0, rax = 0, lex = 0, rex = 0, rez = 0;
    let bpy = 0, bpx = 0, bpPosY = 0, hpx = 0, bpScaleY = 1;
    const act = a.currentActivity;

    if (a.pose === 'sleep') {
      bpScaleY = 1.0 + Math.sin(this.animClock * 1.4 + a.id * 1.9) * 0.015;
    } else if (moving) {
      // Sync walkPhase strictly to real ground speed so feet never slide!
      a.walkPhase += Math.max(0.4, actualSpeed) * dt * 3.8;
      const s = Math.sin(a.walkPhase);
      const sw = s * 0.44;
      llx = sw;
      rlx = -sw;
      lkx = Math.max(0, -s) * 0.58;
      rkx = Math.max(0, s) * 0.58;
      bpy = s * 0.06;
      bpPosY = Math.abs(s) * 0.032; // Strictly >= 0
      if (act.startsWith('Serving')) {
        lax = rax = -0.55;
        lex = rex = -1.25; // Carry servingTray level!
      } else if (a.job?.role === 'stocker' && a.insideBuildingId === a.job.workplaceId && a.stockerStage === 'to_aisle') {
        lax = rax = -0.62;
        lex = rex = -1.05; // Carry cardboardBox ONLY inside Hunza Mart during Step 3!
      } else if (a.ageGroup === 'elder' && a.isOutdoor) {
        lax = -sw * 0.55;
        rax = -0.25 + s * 0.14; // Walking cane taps rhythmically with right stride!
        rex = -0.45;
      } else {
        lax = -sw * 0.72;
        lex = -Math.max(0, -sw) * 0.35;
        if (a.groceryBag.visible) {
          rax = -0.24 + s * 0.08;
          rex = -0.22;
        } else {
          rax = sw * 0.72;
          rex = -Math.max(0, sw) * 0.35;
        }
      }
    } else if (a.pose === 'sit' && a.claimedSeat) {
      const cat = a.claimedSeat.category;
      if (cat === 'dastarkhwan') {
        llz = -0.45; rlz = 0.45; llx = rlx = -1.42; lkz = 1.35; rkz = -1.35; lkx = rkx = 0.08;
      } else {
        llx = rlx = -Math.PI * 0.5; lkx = rkx = Math.PI * 0.5;
      }
      if (cat === 'dining' || cat === 'dastarkhwan') {
        lax = -0.45; lex = -0.85;
        if (act === 'Eating Together') {
          const wave = Math.sin(this.animClock * 1.65 + a.id * 1.7);
          const lift = wave > 0.25 ? (wave - 0.25) / 0.75 : 0;
          const sm = lift * lift * (3 - 2 * lift);
          rax = -0.45 - sm * 0.2;
          rex = -0.85 - sm * 0.72;
          hpx = sm * 0.14; // Tiny head nod per bite!
        } else {
          rax = -0.45; rex = -0.85;
        }
      } else {
        // Relaxing by Bukhari / Veranda: slow tea sip every ~11s!
        const sipWave = Math.sin(this.animClock * 0.55 + a.id * 2.3);
        const sip = sipWave > 0.86 ? (sipWave - 0.86) / 0.14 : 0;
        lax = -0.25; lex = -0.7;
        rax = -0.25 - sip * 0.35;
        rex = -0.7 - sip * 0.75;
        bpy = Math.sin(this.animClock * 0.35 + a.id * 2.1) * 0.07;
        bpScaleY = 1.0 + Math.sin(this.animClock * 1.5 + a.id) * 0.012;
      }
    } else {
      // Dedicated standing micro-activity animations!
      bpScaleY = 1.0 + Math.sin(this.animClock * 1.5 + a.id) * 0.012;
      if (act.startsWith('Prepping')) {
        hpx = 0.2;
        lax = rax = -0.55;
        lex = -1.1 + Math.sin(this.animClock * 7.5) * 0.18;
        rex = -1.1 - Math.sin(this.animClock * 7.5) * 0.18;
      } else if (act.startsWith('Cooking') || act.startsWith('Stirring')) {
        bpx = 0.08;
        lax = -0.42; lex = -0.55;
        rax = -0.68 + Math.sin(this.animClock * 4.5) * 0.1;
        rex = -0.58;
        rez = Math.cos(this.animClock * 4.5) * 0.28; // Smooth circular stirring!
      } else if (act.startsWith('Cleaning')) {
        bpx = 0.1;
        lax = rax = -0.55;
        lex = -0.82 + Math.sin(this.animClock * 4.0) * 0.15;
        rex = -0.82 - Math.sin(this.animClock * 4.0) * 0.15;
      } else if (act === 'Scanning Checkout' && a.insideBuildingId === a.job?.workplaceId) {
        rax = -0.58; rex = -0.65; rez = Math.sin(this.animClock * 4.2) * 0.3;
        lax = -0.52; lex = -0.9 + Math.sin(this.animClock * 3.1) * 0.1;
      } else if (act === 'Restocking Aisles' && a.insideBuildingId === a.job?.workplaceId) {
        lax = rax = -0.78 + Math.sin(this.animClock * 2.4) * 0.16;
        lex = rex = -0.55;
      } else if (act === 'Tending Garden') {
        rax = -0.55; rex = -0.35; rez = Math.sin(this.animClock * 2.8) * 0.22;
      } else if (act === 'Playing in Garden') {
        bpPosY = Math.abs(Math.sin(this.animClock * 5.2 + a.id)) * 0.055;
        lax = rax = -0.65 - Math.abs(Math.sin(this.animClock * 4.8)) * 0.45;
        lex = rex = -0.45;
      } else if (act === 'Studying at Desk') {
        hpx = 0.28;
        lax = -0.5; lex = -0.95;
        rax = -0.55; rex = -0.98; rez = Math.sin(this.animClock * 6.0) * 0.1;
      }
    }

    ll.rotation.x = lr(ll.rotation.x, llx);
    rl.rotation.x = lr(rl.rotation.x, rlx);
    ll.rotation.z = lr(ll.rotation.z, llz);
    rl.rotation.z = lr(rl.rotation.z, rlz);
    lk.rotation.x = lr(lk.rotation.x, lkx);
    rk.rotation.x = lr(rk.rotation.x, rkx);
    lk.rotation.z = lr(lk.rotation.z, lkz);
    rk.rotation.z = lr(rk.rotation.z, rkz);
    la.rotation.x = lr(la.rotation.x, lax);
    ra.rotation.x = lr(ra.rotation.x, rax);
    if (le) le.rotation.x = lr(le.rotation.x, lex);
    if (re) {
      re.rotation.x = lr(re.rotation.x, rex);
      re.rotation.z = lr(re.rotation.z, rez);
    }
    bp.rotation.y = lr(bp.rotation.y, bpy);
    bp.rotation.x = lr(bp.rotation.x, bpx);
    bp.position.y = lr(bp.position.y, bpPosY);
    bp.scale.y = lr(bp.scale.y, bpScaleY);
    if (hp) hp.rotation.x = lr(hp.rotation.x, hpx);
  }

  private claimHearthSlot(a: HunzaNPCAgent, house: HunzaHouseInstance): THREE.Vector3 {
    const slot =
      (a.claimedStand?.category === 'hearth' ? a.claimedStand : null) ??
      house.standSlots.find((s) => s.category === 'hearth' && (s.occupantId === null || s.occupantId === a.id)) ??
      null;
    if (slot) {
      if (a.claimedStand && a.claimedStand !== slot && a.claimedStand.occupantId === a.id) {
        a.claimedStand.occupantId = null;
      }
      slot.occupantId = a.id;
      a.claimedStand = slot;
      a.faceTarget = house.meta.bukhariWorldPos;
      return slot.pos;
    }
    return house.meta.hallHubWorldPos;
  }

  /** Computes intelligent gaze target (active fixture > nearby neighbor <=2.5m > open room center away from walls) */
  private pickSmartGazeTarget(
    a: HunzaNPCAgent,
    house: HunzaHouseInstance,
    markets: Map<number, HunzaSupermarketInstance>
  ): THREE.Vector3 | null {
    if (a.job && a.zone === 'market') {
      const mk = markets.get(a.job.workplaceId);
      if (mk && a.job.role === 'cashier') {
        const cust = [...this.npcs.values()].find(
          (o) => o.id !== a.id && o.shopMarketId === mk.id && o.shopStage === 'checkout'
        );
        if (cust) return cust.mesh.position;
        return mk.meta.checkoutQueueSlots[0];
      }
    }
    if (a.pose === 'sit' && a.claimedSeat) {
      if (a.claimedSeat.category === 'dining' || a.claimedSeat.category === 'dastarkhwan') {
        return house.meta.diningCenterWorldPos;
      }
      return house.meta.bukhariWorldPos;
    }
    // Turn head toward nearby family member or neighbor within 2.5m
    let bestD = 2.5;
    let bestP: THREE.Vector3 | null = null;
    for (const other of this.npcs.values()) {
      if (other.id === a.id || other.pose === 'sleep') continue;
      if (other.homeId !== a.homeId && !a.isOutdoor) continue;
      const d = Math.hypot(other.mesh.position.x - a.mesh.position.x, other.mesh.position.z - a.mesh.position.z);
      if (d > 0.3 && d < bestD) {
        bestD = d;
        bestP = other.mesh.position;
      }
    }
    if (bestP) return bestP;
    return a.faceTarget ?? house.meta.hallHubWorldPos;
  }

  private shortestAngleLerp(cur: number, target: number, t: number): number {
    let diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * Math.min(1, t);
  }

  /** Full Daily Routine, Forward Vision Perception, Doorway Yielding, Sidewalk Discipline & Gaze (60 FPS!) */
  update(
    dt: number,
    timeOfDay: number,
    houses: Map<number, HunzaHouseInstance>,
    markets: Map<number, HunzaSupermarketInstance>,
    vehiclePositions?: ReadonlyArray<{ x: number; z: number }>
  ): void {
    if (dt <= 0) return;
    const stepDt = Math.min(dt, 0.05);
    this.animClock += stepDt;
    this.ensureSteamPuffs();
    let cookingHouse: HunzaHouseInstance | null = null;

    // Clear active shopper tracking each frame (re-populated below)
    for (const m of markets.values()) m.activeShopperIds.clear();

    // Synchronized 24h Meal Timeline:
    // Breakfast: Cook 07:15-07:45 -> Eat 07:45-08:30
    // Lunch: Cook 12:30-13:00 -> Eat 13:00-13:50
    // Dinner: Cook 18:15-18:50 -> Eat 18:50-19:50
    const cookingMeal =
      timeOfDay >= 7.25 && timeOfDay < 7.75
        ? 'Breakfast'
        : timeOfDay >= 12.5 && timeOfDay < 13.0
          ? 'Lunch'
          : timeOfDay >= 18.25 && timeOfDay < 18.83
            ? 'Dinner'
            : null;
    const eatingMeal =
      timeOfDay >= 7.75 && timeOfDay < 8.5
        ? 'Breakfast'
        : timeOfDay >= 13.0 && timeOfDay < 13.83
          ? 'Lunch'
          : timeOfDay >= 18.83 && timeOfDay < 19.83
            ? 'Dinner'
            : null;

    // Update house meal dishes & decrement foodStock once per cooked meal
    for (const h of houses.values()) {
      h.mealServingGroup.visible = Boolean(cookingMeal || eatingMeal);
      if (eatingMeal) {
        const mealKey = `${eatingMeal}_${Math.floor(timeOfDay)}`;
        if (h.lastMealKey !== mealKey) {
          h.lastMealKey = mealKey;
          h.foodStock = Math.max(0, h.foodStock - 1);
          // Coordinate family meals: wake idle timers so everyone joins dining table within 3-5s!
          for (const m of this.getResidentsForHouse(h.id)) {
            if (m.shopStage === 'none' && (!m.job || timeOfDay < 8.5 || timeOfDay >= 17.5)) {
              m.decisionTimer = Math.min(m.decisionTimer, 0.8 + (m.id % 5) * 0.4);
            }
          }
        }
      }

      // Trigger a grocery shopping trip when foodStock <= 1 during store open hours (09:00-17:30)
      if (h.foodStock <= 1 && timeOfDay >= 9.0 && timeOfDay <= 17.5 && markets.size > 0) {
        const members = this.getResidentsForHouse(h.id);
        const alreadyShopping = members.some((m) => m.shopStage !== 'none');
        if (!alreadyShopping) {
          const shopper = members.find((m) => m.ageGroup === 'adult' && m.job === null);
          const nearest = [...markets.values()].sort(
            (a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)
          )[0];
          if (shopper && nearest) {
            this.releaseBathroom(shopper);
            shopper.shopStage = 'to_market';
            shopper.shopMarketId = nearest.id;
            shopper.currentActivity = 'Going to Supermarket';
            shopper.pose = 'walk';
            this.routeTo(shopper, h, nearest.meta.aisleSlots[0], 'market', 0.25, nearest);
          }
        }
      }
    }

    // Calibrated walking speed (at 1x): Elder 1.25 m/s, Adult/Youth 1.65 m/s, Child 1.85 m/s
    const baseSpeed = 1.65;

    for (const a of this.npcs.values()) {
      const house = houses.get(a.homeId);
      if (!house) continue;

      if (a.shopMarketId !== null && a.shopStage !== 'none') {
        markets.get(a.shopMarketId)?.activeShopperIds.add(a.id);
      }

      // Compute exact actual physical building containment (strict workplace prop & outdoor containment gate!)
      a.insideBuildingId = null;
      for (const h of houses.values()) {
        const [lx, lz] = this.worldToHouseLocal(h, a.mesh.position.x, a.mesh.position.z);
        if (Math.abs(lx) < 10.2 && Math.abs(lz) < 7.6) {
          a.insideBuildingId = h.id;
          break;
        }
      }
      if (a.insideBuildingId === null) {
        for (const m of markets.values()) {
          const dxM = a.mesh.position.x - m.x;
          const dzM = a.mesh.position.z - m.z;
          const cM = Math.cos(-m.yaw);
          const sM = Math.sin(-m.yaw);
          const lx = dxM * cM + dzM * sM - 2.8;
          const lz = -dxM * sM + dzM * cM + 1.4;
          if (Math.abs(lx) <= 7.8 && Math.abs(lz) <= 5.3) {
            a.insideBuildingId = m.id;
            break;
          }
        }
      }
      a.isOutdoor = a.insideBuildingId === null;

      // Nighttime Indoors Rule: after 20:30 or before 06:00 route via front door portal (never exterior bedroom wall!)
      if ((timeOfDay >= 20.5 || timeOfDay < 6.0) && a.isOutdoor && a.shopStage === 'none' && a.waypointQueue.length === 0) {
        this.routeTo(a, house, house.meta.doorInsidePos, 'hall', 0);
      }

      // Daytime Neighbor Greeting (1.8m proximity, 20s cooldown, 1.2s pause)
      if (a.greetCooldown > 0) a.greetCooldown -= dt;
      if (a.greetTimer > 0) {
        a.greetTimer -= dt;
        this.applyPose(a, dt, false, !a.isOutdoor && house.cutawayFactor < 0.02);
        continue;
      }

      // 1. Follow active navGrid waypoint queue smoothly with solid-box clamping, anti-stuck recovery & 0.45m separation!
      if (a.relaxSepTimer > 0) a.relaxSepTimer -= dt;
      let moving = false;
      if (a.waypointQueue.length > 0) {
        const nextPt = a.waypointQueue[0];
        const dx = nextPt.x - a.mesh.position.x;
        const dz = nextPt.z - a.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        const speed = baseSpeed * a.walkSpeed;

        if (dist < 0.22) {
          a.mesh.position.x = nextPt.x;
          a.mesh.position.z = nextPt.z;
          a.mesh.position.y = THREE.MathUtils.lerp(a.mesh.position.y, nextPt.y, Math.min(1, dt * 14));
          a.waypointQueue.shift();
          a.stuckTimer = 0;
        } else {
          moving = true;
          const fwdX = dx / dist;
          const fwdZ = dz / dist;
          const rightX = -fwdZ;
          const rightZ = fwdX;
          const activeMk =
            a.zone === 'market' && (a.shopMarketId !== null || a.job)
              ? markets.get(a.shopMarketId ?? a.job!.workplaceId) ?? null
              : null;

          // A. Look Left / Look Right Curb Check (0.6s sweep + wait if vehicle within 11m!)
          if (a.isOutdoor && !a.crossDone && a.waypointQueue.length > 1) {
            const dGate = Math.hypot(a.mesh.position.x - house.meta.frontGateWorldPos.x, a.mesh.position.z - house.meta.frontGateWorldPos.z);
            const mkRef = activeMk ?? (a.shopMarketId !== null ? markets.get(a.shopMarketId) ?? null : null);
            const dRoad = mkRef ? Math.hypot(a.mesh.position.x - mkRef.meta.roadAttachPos.x, a.mesh.position.z - mkRef.meta.roadAttachPos.z) : 99;
            if (dGate < 0.65 || dRoad < 0.65) {
              const carNear = Boolean(
                vehiclePositions?.some(
                  (v) => Math.hypot(v.x - a.mesh.position.x, v.z - a.mesh.position.z) < 11.0
                )
              );
              if (a.crossCheckTimer < 0.6 || carNear) {
                a.crossCheckTimer += dt;
                moving = false;
                const hp = a.mesh.userData.headPivot as THREE.Group | undefined;
                if (hp) hp.rotation.y = Math.sin(a.crossCheckTimer * 5.2) * 0.6;
                this.applyPose(a, dt, false, false);
                continue;
              }
              a.crossDone = true;
            }
          }

          // B. Narrow Doorway Yielding (pause 0.9m back, look at oncoming NPC, 2.0s max timeout!)
          if (a.doorYieldCooldown > 0) a.doorYieldCooldown -= dt;
          if (!a.isOutdoor && a.doorYieldCooldown <= 0) {
            const nearDoor = (activeMk ?? house).doors.find(
              (dr) => Math.hypot(dr.worldPos.x - a.mesh.position.x, dr.worldPos.z - a.mesh.position.z) < 1.35
            );
            if (nearDoor) {
              const oncoming = [...this.npcs.values()].find(
                (o) =>
                  o.id !== a.id &&
                  o.waypointQueue.length > 0 &&
                  Math.hypot(o.mesh.position.x - nearDoor.worldPos.x, o.mesh.position.z - nearDoor.worldPos.z) < 0.95 &&
                  (o.mesh.position.x - a.mesh.position.x) * fwdX + (o.mesh.position.z - a.mesh.position.z) * fwdZ > 0.25 &&
                  Math.sin(o.mesh.rotation.y) * fwdX + Math.cos(o.mesh.rotation.y) * fwdZ < -0.2
              );
              if (oncoming && a.doorYieldTimer < 2.0) {
                a.doorYieldTimer += dt;
                const hp = a.mesh.userData.headPivot as THREE.Group | undefined;
                if (hp) {
                  const wy = Math.atan2(oncoming.mesh.position.x - a.mesh.position.x, oncoming.mesh.position.z - a.mesh.position.z);
                  let df = wy - a.mesh.rotation.y;
                  while (df > Math.PI) df -= Math.PI * 2;
                  while (df < -Math.PI) df += Math.PI * 2;
                  hp.rotation.y = THREE.MathUtils.clamp(df, -0.5, 0.5);
                }
                this.applyPose(a, dt, false, house.cutawayFactor < 0.02);
                continue;
              } else if (a.doorYieldTimer >= 2.0) {
                a.doorYieldTimer = 0;
                a.doorYieldCooldown = 2.5;
              }
            } else {
              a.doorYieldTimer = 0;
            }
          }

          // C. Lightweight 2D Forward 3-Ray Feelers (center 2.0m, left -30° 1.6m, right +30° 1.6m)
          let steerX = fwdX;
          let steerZ = fwdZ;
          if (!a.isOutdoor && !a.claimedSleep && !a.claimedSeat) {
            const cHit = this.isWorldBlocked(a.mesh.position.x + fwdX * 1.15, a.mesh.position.z + fwdZ * 1.15, house, activeMk);
            if (cHit) {
              const ang = 0.5236; // 30 degrees
              const ca = Math.cos(ang);
              const sa = Math.sin(ang);
              const lDirX = fwdX * ca + fwdZ * sa;
              const lDirZ = -fwdX * sa + fwdZ * ca;
              const rDirX = fwdX * ca - fwdZ * sa;
              const rDirZ = fwdX * sa + fwdZ * ca;
              const lHit = this.isWorldBlocked(a.mesh.position.x + lDirX * 1.25, a.mesh.position.z + lDirZ * 1.25, house, activeMk);
              const rHit = this.isWorldBlocked(a.mesh.position.x + rDirX * 1.25, a.mesh.position.z + rDirZ * 1.25, house, activeMk);
              if (!rHit && lHit) { steerX = rDirX; steerZ = rDirZ; }
              else if (!lHit && rHit) { steerX = lDirX; steerZ = lDirZ; }
              else if (!rHit) { steerX = rDirX; steerZ = rDirZ; }
            }
          }

          const step = Math.min(dist, speed * dt);
          let nx = a.mesh.position.x + steerX * step;
          let nz = a.mesh.position.z + steerZ * step;

          if (a.relaxSepTimer <= 0) {
            for (const other of this.npcs.values()) {
              if (other.id === a.id || other.pose === 'sleep') continue;
              if (a.isOutdoor !== other.isOutdoor && Math.abs(other.mesh.position.x - nx) > 3) continue;
              if (!a.isOutdoor && other.homeId !== a.homeId && a.zone !== 'market') continue;
              const ox = nx - other.mesh.position.x;
              const oz = nz - other.mesh.position.z;
              const od = Math.hypot(ox, oz);
              if (od > 0.01 && od < 0.55) {
                const push = (0.55 - od) * 0.55;
                nx += (ox / od) * push;
                nz += (oz / od) * push;
              } else if (od >= 0.55 && od < 2.0) {
                // Proactive forward-cone right-hand passing curve (+0.45m lateral nudge)
                const dotFwd = (other.mesh.position.x - a.mesh.position.x) * fwdX + (other.mesh.position.z - a.mesh.position.z) * fwdZ;
                if (dotFwd > 0.1) {
                  const curve = (2.0 - od) * 0.25 * 0.45;
                  nx += rightX * curve;
                  nz += rightZ * curve;
                }
              }
              if (
                od < 1.8 &&
                a.isOutdoor &&
                other.isOutdoor &&
                timeOfDay >= 8 &&
                timeOfDay < 18 &&
                a.greetCooldown <= 0 &&
                other.greetCooldown <= 0
              ) {
                a.greetTimer = 1.2;
                a.greetCooldown = 20.0;
                other.greetCooldown = 20.0;
                a.mesh.rotation.y = Math.atan2(other.mesh.position.x - a.mesh.position.x, other.mesh.position.z - a.mesh.position.z);
                break;
              }
            }
          }

          // UNIVERSAL Wall & Furniture Collision Clamp across ALL nearby buildings within 18m (exempt only when transitioning onto/sitting/sleeping on claimed slot!)
          if (!a.isTransitioningToSlot && !a.claimedSleep && !a.claimedSeat) {
            const clampBuilding = (
              bx: number,
              bz: number,
              yaw: number,
              ox: number,
              oz: number,
              boxes: SolidBox2D[]
            ) => {
              const dxB = nx - bx;
              const dzB = nz - bz;
              const cB = Math.cos(-yaw);
              const sB = Math.sin(-yaw);
              const lx = dxB * cB + dzB * sB - ox;
              const lz = -dxB * sB + dzB * cB - oz;
              const [clx, clz] = clampOutsideSolidBoxes(lx, lz, boxes, 0.24);
              if (clx !== lx || clz !== lz) {
                const pxW = ox + clx;
                const pzW = oz + clz;
                const cW = Math.cos(yaw);
                const sW = Math.sin(yaw);
                nx = bx + pxW * cW + pzW * sW;
                nz = bz - pxW * sW + pzW * cW;
              }
            };
            for (const h of houses.values()) {
              if (Math.hypot(nx - h.x, nz - h.z) < 18.0) {
                clampBuilding(h.x, h.z, h.yaw, h.bodyOffsetX, h.bodyOffsetZ, h.solidBoxes);
              }
            }
            for (const m of markets.values()) {
              if (Math.hypot(nx - m.x, nz - m.z) < 18.0) {
                clampBuilding(m.x, m.z, m.yaw, 2.8, -1.4, m.solidBoxes);
              }
            }
          }

          a.mesh.position.x = nx;
          a.mesh.position.z = nz;
          a.mesh.position.y = THREE.MathUtils.lerp(a.mesh.position.y, nextPt.y, Math.min(1, dt * 14));
          a.mesh.rotation.y = this.shortestAngleLerp(a.mesh.rotation.y, Math.atan2(steerX, steerZ), dt * 10);

          // Instant repath on blockage / zero progress > 2.0s!
          a.stuckTimer += dt;
          if (a.stuckTimer >= 2.0) {
            if (Math.hypot(a.mesh.position.x - a.lastCheckX, a.mesh.position.z - a.lastCheckZ) < 0.18) {
              a.relaxSepTimer = 1.0;
              if (a.finalDest && !a.isOutdoor) {
                this.routeTo(a, house, a.finalDest, a.zone, 0, activeMk);
              } else {
                a.waypointQueue.shift();
              }
            }
            a.stuckTimer = 0;
            a.lastCheckX = a.mesh.position.x;
            a.lastCheckZ = a.mesh.position.z;
          }
        }
      } else if (a.faceTarget && a.pose !== 'sleep' && a.pose !== 'sit') {
        let tgtYaw = Math.atan2(a.faceTarget.x - a.mesh.position.x, a.faceTarget.z - a.mesh.position.z);
        // Smart wall-stare prevention: if NOT actively using a kitchen/workstation fixture, ensure >=0.8m open view!
        const usingFixture =
          a.currentActivity.startsWith('Cooking') ||
          a.currentActivity.startsWith('Prepping') ||
          a.currentActivity.startsWith('Cleaning') ||
          a.currentActivity === 'Scanning Checkout' ||
          a.currentActivity === 'Restocking Aisles';
        if (!usingFixture && !a.isOutdoor) {
          const activeMk = a.insideBuildingId !== house.id ? markets.get(a.insideBuildingId ?? -1) ?? null : null;
          const blockedAt = (yaw: number, r: number) =>
            this.isWorldBlocked(a.mesh.position.x + Math.sin(yaw) * r, a.mesh.position.z + Math.cos(yaw) * r, house, activeMk);
          if (blockedAt(tgtYaw, 0.72) || blockedAt(tgtYaw, 1.15)) {
            const hub = activeMk ? activeMk.meta.produceSlot : house.meta.hallHubWorldPos;
            const hubYaw = Math.atan2(hub.x - a.mesh.position.x, hub.z - a.mesh.position.z);
            let bestYaw = tgtYaw;
            let bestScore = -1e9;
            for (let di = 0; di < 8; di++) {
              const cand = (di / 8) * Math.PI * 2;
              if (blockedAt(cand, 0.65)) continue;
              const clearFar = !blockedAt(cand, 1.25) ? 10 : 0;
              const diff = Math.abs(Math.atan2(Math.sin(cand - hubYaw), Math.cos(cand - hubYaw)));
              const score = clearFar - diff;
              if (score > bestScore) { bestScore = score; bestYaw = cand; }
            }
            tgtYaw = bestYaw;
          }
        }
        a.mesh.rotation.y = this.shortestAngleLerp(a.mesh.rotation.y, tgtYaw, dt * 8);
      }

      // Standing hard 0.55m personal space enforcement (never stack inside each other!)
      if (!moving && a.pose === 'stand') {
        for (const other of this.npcs.values()) {
          if (other.id <= a.id || other.pose !== 'stand') continue;
          if (!a.isOutdoor && other.homeId !== a.homeId && a.zone !== 'market') continue;
          const ox = a.mesh.position.x - other.mesh.position.x;
          const oz = a.mesh.position.z - other.mesh.position.z;
          const od = Math.hypot(ox, oz);
          if (od > 0.005 && od < 0.55) {
            const halfPush = (0.55 - od) * 0.25;
            a.mesh.position.x += (ox / od) * halfPush;
            a.mesh.position.z += (oz / od) * halfPush;
            other.mesh.position.x -= (ox / od) * halfPush;
            other.mesh.position.z -= (oz / od) * halfPush;
          }
        }
      }

      // Widen arrival trigger radius to 0.48m at claimed bed/seat approachPos -> exempt collider & blend onto slot!
      if (!a.isTransitioningToSlot && a.claimedSleep && a.mesh.position.distanceTo(a.claimedSleep.approachPos) < 0.48) {
        a.isTransitioningToSlot = true;
        a.waypointQueue.length = 0;
        moving = false;
      }
      if (!a.isTransitioningToSlot && a.claimedSeat && a.mesh.position.distanceTo(a.claimedSeat.approachPos) < 0.48) {
        a.isTransitioningToSlot = true;
        a.waypointQueue.length = 0;
        moving = false;
      }

      // 2. Skip limb swing updates when inside a closed roof house for locked 60 FPS!
      const skipLimbAnim = !a.isOutdoor && house.cutawayFactor < 0.02;
      if ((a.currentActivity.startsWith('Cooking') || a.currentActivity.startsWith('Stirring')) && !skipLimbAnim) {
        cookingHouse = house;
      }
      const actualSpeed = a.currentActivity.startsWith('Serving')
        ? baseSpeed * a.walkSpeed * 0.85
        : baseSpeed * a.walkSpeed;
      this.applyPose(a, stepDt, moving, skipLimbAnim, actualSpeed);

      // STRICT Workplace Prop & Apron Gate: work props ONLY inside Hunza Mart (never outdoors/at home!)
      const onShift = Boolean(a.job && timeOfDay >= 8.5 && timeOfDay < 17.5);
      const atWorkplace = Boolean(onShift && a.job && a.insideBuildingId === a.job.workplaceId);
      setWorkApron(a, atWorkplace);
      if (!(a.gender === 'female' && (a.ageGroup === 'adult' || a.ageGroup === 'elder'))) {
        if (!atWorkplace) {
          if (a.shopStage === 'checkout' || a.shopStage === 'to_kitchen') {
            setRoleProp(a, 'groceryBag');
          } else if (a.ageGroup === 'elder' && (a.isOutdoor || a.currentActivity === 'On Veranda')) {
            setRoleProp(a, a.pose === 'sit' ? 'teaCup' : 'walkingCane');
          } else if (a.ageGroup === 'elder' && a.pose === 'sit') {
            setRoleProp(a, 'teaCup');
          } else if (a.ageGroup === 'child' && timeOfDay >= 15.5 && timeOfDay < 17.0 && a.pose !== 'sleep') {
            setRoleProp(a, 'notebook');
          } else if (a.ageGroup === 'child' && (a.currentActivity === 'Playing in Garden' || a.currentActivity === 'Relaxing in Hall')) {
            setRoleProp(a, 'toyBall');
          } else if (a.ageGroup === 'adult' && a.pose === 'sit' && timeOfDay >= 19.5) {
            setRoleProp(a, 'teaCup');
          } else {
            setRoleProp(a, null);
          }
        } else if (a.job?.role === 'cashier') {
          const mk = markets.get(a.job.workplaceId);
          const atCounter = mk ? a.mesh.position.distanceTo(mk.meta.cashierSlot) < 0.75 : false;
          setRoleProp(a, atCounter ? 'scanner' : null);
        } else {
          setRoleProp(a, a.stockerStage === 'to_aisle' ? 'restockBox' : null);
        }
      }
      // Subtle cashier scanning / stocker restocking hand motion handled smoothly inside applyPose!
      // Subtle dynamic anticipatory head gaze (look-ahead waypoint / doorway / passing neighbor, clamped +-0.50 rad!)
      if (!skipLimbAnim && a.pose !== 'sleep') {
        const hp = a.mesh.userData.headPivot as THREE.Group | undefined;
        if (hp) {
          const gaze = moving && a.waypointQueue.length > 0
            ? (a.waypointQueue[1] ?? a.waypointQueue[0])
            : this.pickSmartGazeTarget(a, house, markets);
          let targetRel = 0;
          if (gaze) {
            const worldYaw = Math.atan2(gaze.x - a.mesh.position.x, gaze.z - a.mesh.position.z);
            let diff = worldYaw - a.mesh.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            targetRel = THREE.MathUtils.clamp(diff, -0.5, 0.5);
          }
          hp.rotation.y = THREE.MathUtils.lerp(hp.rotation.y, targetRel, Math.min(1, dt * 6));
        }
      }

      // 3. Staggered per-NPC routine & economy state machine
      a.decisionTimer -= dt;
      if (moving || a.decisionTimer > 0) continue;
      a.decisionTimer = 1.8 + ((a.id * 13) % 10) * 0.22;

      // Priority A: Active Grocery Shopping State Machine
      if (a.shopStage !== 'none' && a.shopMarketId !== null) {
        const mk = markets.get(a.shopMarketId);
        if (!mk) {
          a.shopStage = 'none';
          a.groceryBag.visible = false;
          continue;
        }
        if (a.shopStage === 'to_market') {
          a.shopStage = 'aisle';
          a.currentActivity = 'Shopping at Mart';
          a.shopTimer = 3.5;
          const aisle = mk.meta.aisleSlots[(a.id + 1) % mk.meta.aisleSlots.length];
          this.routeTo(a, house, aisle, 'market', 0.2, mk);
        } else if (a.shopStage === 'aisle') {
          a.shopStage = 'checkout';
          a.currentActivity = 'Checkout at Mart';
          // Queue awareness: if checkoutQueueSlots[0] is occupied, wait 0.9m behind at slot[1]!
          const q0 = mk.meta.checkoutQueueSlots[0];
          const q0Busy = [...this.npcs.values()].some(
            (o) =>
              o.id !== a.id &&
              o.shopMarketId === mk.id &&
              o.shopStage === 'checkout' &&
              Math.hypot(o.mesh.position.x - q0.x, o.mesh.position.z - q0.z) < 0.75
          );
          const qSlot = q0Busy && mk.meta.checkoutQueueSlots[1] ? mk.meta.checkoutQueueSlots[1] : q0;
          this.routeTo(a, house, qSlot, 'market', 0.0, mk);
          a.faceTarget = mk.meta.cashierSlot;
        } else if (a.shopStage === 'checkout') {
          a.groceryBag.visible = true;
          a.shopStage = 'to_kitchen';
          a.currentActivity = 'Bringing Groceries Home';
          this.routeTo(a, house, house.meta.kitchenSlot, 'hall', 0.2, mk);
        } else if (a.shopStage === 'to_kitchen') {
          house.foodStock += 4;
          a.groceryBag.visible = false;
          a.shopStage = 'none';
          a.shopMarketId = null;
          a.currentActivity = 'In Kitchen';
        }
        continue;
      }

      // Priority B: Night Sleep OR Peaceful Elder Afternoon Nap (14:00-15:30)!
      const elderNap = a.ageGroup === 'elder' && timeOfDay >= 14.0 && timeOfDay < 15.5 && a.shopStage === 'none';
      if (this.isSleepingTime(a, timeOfDay) || elderNap) {
        this.releaseBathroom(a);
        if (!a.claimedSleep) {
          const free =
            house.sleepSlots.find((s, si) => si === a.bedSlotIndex && (s.occupantId === null || s.occupantId === a.id)) ??
            house.sleepSlots.find((s) => s.occupantId === null || s.occupantId === a.id) ??
            null;
          if (free) {
            this.releaseClaimedSlots(a);
            free.occupantId = a.id;
            a.claimedSleep = free;
            a.pose = 'walk';
            a.currentActivity = 'Going to Bed';
            this.routeTo(a, house, free.approachPos, 'room', 0);
          }
        } else if (a.pose !== 'sleep' && a.isTransitioningToSlot) {
          // Exact head-on-pillow sleeping transform using orthonormal basis (local +Y = headDir, local +Z = worldUp!)
          const slot = a.claimedSleep;
          const headDir = new THREE.Vector3().subVectors(slot.pillowPos, slot.footPos);
          headDir.y = 0;
          if (headDir.lengthSq() < 1e-4) headDir.set(0, 0, -1);
          headDir.normalize();
          const headAnchor = slot.pillowPos.clone().addScaledVector(headDir, -0.05);
          const footRoot = headAnchor.clone().addScaledVector(headDir, -(a.totalHeight - 0.14));
          this.resetAllProps(a);
          const targetPos = new THREE.Vector3(footRoot.x, slot.bedTopY + 0.11, footRoot.z);
          const up = new THREE.Vector3(0, 1, 0);
          const right = new THREE.Vector3().crossVectors(headDir, up).normalize();
          const targetQuat = new THREE.Quaternion().setFromRotationMatrix(
            new THREE.Matrix4().makeBasis(right, headDir, up)
          );
          this.beginPoseBlend(a, targetPos, targetQuat);
          a.pose = 'sleep';
          a.currentActivity = 'Sleeping';
        }
        continue;
      }

      // Leaving sleep/meal cleanly releases claimed bed/seat back to approachPos!
      if (a.claimedSleep) this.releaseClaimedSlots(a);

      // Priority C: Supermarket Work Shift (08:30 to 17:30 — exact Stocker 5-step & Cashier cycle!)
      if (a.job && timeOfDay >= 8.5 && timeOfDay < 17.5) {
        const mk = markets.get(a.job.workplaceId);
        if (mk) {
          this.releaseBathroom(a);
          this.releaseClaimedSlots(a);
          const atMk = a.insideBuildingId === mk.id;
          if (!atMk) {
            a.stockerStage = 'to_stockroom';
            a.stockerTimer = 0;
            a.pose = 'walk';
            a.currentActivity = 'Commuting to Mart';
            this.routeTo(a, house, a.job.role === 'cashier' ? mk.meta.cashierSlot : mk.meta.stockroomSlot, 'market', 0, mk);
            continue;
          }
          if (a.job.role === 'cashier') {
            a.pose = 'stand';
            if (a.mesh.position.distanceTo(mk.meta.cashierSlot) > 0.55) {
              a.currentActivity = 'Walking to Counter';
              this.routeTo(a, house, mk.meta.cashierSlot, 'market', 0, mk);
            } else {
              const cust = [...this.npcs.values()].find(
                (o) =>
                  o.id !== a.id &&
                  o.shopMarketId === mk.id &&
                  o.shopStage === 'checkout' &&
                  mk.meta.checkoutQueueSlots.some((qPt) => o.mesh.position.distanceTo(qPt) < 1.2)
              );
              a.currentActivity = cust ? 'Scanning Checkout' : 'Cashier Ready';
              a.faceTarget = cust ? cust.mesh.position : mk.meta.checkoutQueueSlots[0];
            }
          } else {
            // Exact 5-step Stocker cycle strictly inside Hunza Mart!
            a.pose = 'stand';
            if (a.stockerStage === 'to_stockroom') {
              if (a.mesh.position.distanceTo(mk.meta.stockroomSlot) > 0.6) {
                a.currentActivity = 'Walking to Stockroom';
                this.routeTo(a, house, mk.meta.stockroomSlot, 'market', 0, mk);
              } else {
                a.stockerStage = 'picking';
                a.stockerTimer = 2.5;
                a.currentActivity = 'Picking Stock Box';
                a.faceTarget = mk.meta.stockroomSlot;
              }
            } else if (a.stockerStage === 'picking') {
              a.stockerTimer -= 1.8;
              a.currentActivity = 'Picking Stock Box';
              if (a.stockerTimer <= 0) {
                a.stockerStage = 'to_aisle';
                a.stockerAisleIdx = (a.stockerAisleIdx + 1) % mk.meta.aisleSlots.length;
                a.currentActivity = 'Carrying Stock';
                this.routeTo(a, house, mk.meta.aisleSlots[a.stockerAisleIdx], 'market', 0, mk);
              }
            } else if (a.stockerStage === 'to_aisle') {
              const targetAisle = mk.meta.aisleSlots[a.stockerAisleIdx % mk.meta.aisleSlots.length];
              if (a.mesh.position.distanceTo(targetAisle) > 0.6) {
                a.currentActivity = 'Carrying Stock';
                this.routeTo(a, house, targetAisle, 'market', 0, mk);
              } else {
                a.stockerStage = 'stocking';
                a.stockerTimer = 4.0;
                a.currentActivity = 'Restocking Aisles';
              }
            } else {
              a.stockerTimer -= 1.8;
              a.currentActivity = 'Restocking Aisles';
              if (a.stockerTimer <= 0) {
                a.stockerStage = 'to_stockroom';
                a.currentActivity = 'Walking to Stockroom';
                this.routeTo(a, house, mk.meta.stockroomSlot, 'market', 0, mk);
              }
            }
          }
          continue;
        }
      } else if (a.insideBuildingId !== null && a.job && a.insideBuildingId === a.job.workplaceId) {
        // Shift ended at 17:30 -> drop apron & exit cleanly back to house via door portal & sidewalks!
        a.stockerStage = 'to_stockroom';
        setWorkApron(a, false);
        setRoleProp(a, null);
        a.currentActivity = 'Walking Home';
        const mkExit = markets.get(a.job.workplaceId) ?? null;
        this.routeTo(a, house, house.meta.doorInsidePos, 'hall', 0, mkExit);
        continue;
      }

      // Priority D: Shared Family Meals (Cooking -> Eating Together!)
      if (!eatingMeal && a.claimedSeat && (a.claimedSeat.category === 'dining' || a.claimedSeat.category === 'dastarkhwan')) {
        this.releaseClaimedSlots(a);
      }
      if (
        !this.isSleepingTime(a, timeOfDay) &&
        updateWomanDailyBehavior(a, timeOfDay, house, markets, (ag, h, d, z, sp, mk) =>
          this.routeTo(ag, h, d, z, sp, mk)
        )
      ) {
        continue;
      }
      if (cookingMeal) {
        const members = this.getResidentsForHouse(house.id);
        const cook = members.find((m) => m.ageGroup === 'adult' && m.shopStage === 'none' && (!m.job || timeOfDay < 8.5 || timeOfDay >= 18.0));
        if (cook && cook.id === a.id) {
          this.releaseBathroom(a);
          a.currentActivity = `Cooking ${cookingMeal}`;
          a.pose = 'stand';
          if (a.mesh.position.distanceTo(house.meta.kitchenSlot) > 0.5) {
            this.routeTo(a, house, house.meta.kitchenSlot, 'hall', 0.15);
          }
          continue;
        }
      }
      if (eatingMeal) {
        this.releaseBathroom(a);
        if (!a.claimedSeat || (a.claimedSeat.category !== 'dining' && a.claimedSeat.category !== 'dastarkhwan')) {
          const seat =
            house.seatSlots.find((s) => (s.category === 'dining' || s.category === 'dastarkhwan') && (s.occupantId === null || s.occupantId === a.id)) ??
            house.seatSlots.find((s) => s.occupantId === null || s.occupantId === a.id) ??
            null;
          if (seat) {
            this.releaseClaimedSlots(a);
            seat.occupantId = a.id;
            a.claimedSeat = seat;
            a.currentActivity = 'Eating Together';
            a.pose = 'walk';
            this.routeTo(a, house, seat.approachPos, 'hall', 0);
            continue;
          }
        } else if (a.pose !== 'sit' && a.isTransitioningToSlot) {
          a.currentActivity = 'Eating Together';
          a.pose = 'sit';
          const tp = new THREE.Vector3(
            a.claimedSeat.pos.x,
            a.claimedSeat.seatY - a.hipHeightLocal + 0.02,
            a.claimedSeat.pos.z
          );
          const tq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.claimedSeat.rotY);
          this.beginPoseBlend(a, tp, tq);
          a.faceTarget = house.meta.diningCenterWorldPos;
          continue;
        } else {
          continue;
        }
      } else if (a.claimedSeat && (a.claimedSeat.category === 'dining' || a.claimedSeat.category === 'dastarkhwan')) {
        this.releaseClaimedSlots(a);
      }

      // Priority E: Morning Routine (Wake -> 09:30) — 1-at-a-time bathroom visit then hall/kitchen
      if (timeOfDay < 9.5) {
        if (!a.inBathroomKey && house.meta.bathroomSlots.length > 0 && Math.random() < 0.35) {
          const bIdx = a.id % house.meta.bathroomSlots.length;
          const bKey = `${house.id}_${bIdx}`;
          if (!this.occupiedBathrooms.has(bKey)) {
            this.occupiedBathrooms.set(bKey, a.id);
            a.inBathroomKey = bKey;
            a.currentActivity = 'Morning Routine';
            a.pose = 'stand';
            this.routeTo(a, house, house.meta.bathroomSlots[bIdx], 'room', 0.12);
            continue;
          }
        } else if (a.inBathroomKey) {
          this.releaseBathroom(a);
        }
        a.currentActivity = 'Morning Routine';
        a.pose = 'stand';
        this.routeTo(a, house, this.claimHearthSlot(a, house), 'hall', 0);
        continue;
      }

      // Priority F: Evening Gathering (17:30 -> Bedtime) — Return indoors and relax on sofa/armchair/hujra or near Bukhari
      if (timeOfDay >= 17.5) {
        this.releaseBathroom(a);
        const relaxSeat =
          a.claimedSeat && (a.claimedSeat.category === 'sofa' || a.claimedSeat.category === 'armchair' || a.claimedSeat.category === 'hujra')
            ? a.claimedSeat
            : house.seatSlots.find(
                (s) =>
                  (s.category === 'sofa' || s.category === 'armchair' || s.category === 'hujra') &&
                  (s.occupantId === null || s.occupantId === a.id)
              ) ?? null;
        if (relaxSeat) {
          if (a.claimedSeat !== relaxSeat) {
            this.releaseClaimedSlots(a);
            relaxSeat.occupantId = a.id;
            a.claimedSeat = relaxSeat;
            a.currentActivity = 'Relaxing in Hall';
            a.pose = 'walk';
            this.routeTo(a, house, relaxSeat.approachPos, 'hall', 0);
          } else if (a.pose !== 'sit' && a.isTransitioningToSlot) {
            a.currentActivity = 'Relaxing in Hall';
            a.pose = 'sit';
            const tp = new THREE.Vector3(relaxSeat.pos.x, relaxSeat.seatY - a.hipHeightLocal + 0.02, relaxSeat.pos.z);
            const tq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), relaxSeat.rotY);
            this.beginPoseBlend(a, tp, tq);
          }
          a.decisionTimer = 6.0;
          continue;
        }
        this.releaseClaimedSlots(a);
        const target = Math.random() < 0.72 ? this.claimHearthSlot(a, house) : house.meta.kitchenSlot;
        a.currentActivity = target === house.meta.kitchenSlot ? 'In Kitchen' : 'Relaxing in Hall';
        a.pose = 'stand';
        this.routeTo(a, house, target, 'hall', target === house.meta.kitchenSlot ? 0.15 : 0);
        a.faceTarget = house.meta.bukhariWorldPos;
        a.decisionTimer = 5.0;
        continue;
      }

      // Priority G: Daytime Activity (09:30 -> 17:30) tailored by age group
      this.releaseBathroom(a);
      if (a.claimedSeat && a.claimedSeat.category === 'veranda' && a.pose !== 'sit') {
        if (a.isTransitioningToSlot) {
          a.currentActivity = 'On Veranda';
          a.pose = 'sit';
          const tp = new THREE.Vector3(
            a.claimedSeat.pos.x,
            a.claimedSeat.seatY - a.hipHeightLocal + 0.02,
            a.claimedSeat.pos.z
          );
          const tq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.claimedSeat.rotY);
          this.beginPoseBlend(a, tp, tq);
          a.decisionTimer = 14.0;
        }
        continue;
      }
      this.releaseClaimedSlots(a);
      a.pose = 'stand';
      a.decisionTimer = 6.5 + Math.random() * 6.0;
      const roll = Math.random();
      if (a.ageGroup === 'elder') {
        if (roll < 0.4) {
          a.currentActivity = 'Relaxing in Hall';
          this.routeTo(a, house, this.claimHearthSlot(a, house), 'hall', 0);
        } else if (roll < 0.75) {
          const vSeat = house.seatSlots.find((s) => s.category === 'veranda' && s.occupantId === null);
          if (vSeat) {
            vSeat.occupantId = a.id;
            a.claimedSeat = vSeat;
            a.currentActivity = 'On Veranda';
            a.pose = 'walk';
            this.routeTo(a, house, vSeat.approachPos, 'outdoor', 0);
          } else {
            a.currentActivity = 'On Veranda';
            this.routeTo(a, house, house.meta.verandaSlot, 'outdoor', 0.3);
          }
        } else {
          a.currentActivity = 'Strolling in Courtyard';
          this.routeTo(a, house, house.meta.yardSlotWorldPos, 'outdoor', 0.45);
        }
      } else if (a.ageGroup === 'child') {
        const childBedApproach = house.sleepSlots[a.bedSlotIndex]?.approachPos ?? house.meta.hallHubWorldPos;
        if (timeOfDay >= 15.5 && timeOfDay < 17.0) {
          a.currentActivity = 'Studying at Desk';
          this.routeTo(a, house, childBedApproach, 'room', 0.15);
          a.faceTarget = house.meta.hallHubWorldPos;
        } else if (roll < 0.45) {
          a.currentActivity = 'Playing in Garden';
          this.routeTo(a, house, house.meta.yardSlotWorldPos, 'outdoor', 0.55);
        } else if (roll < 0.75) {
          a.currentActivity = 'Relaxing in Hall';
          this.routeTo(a, house, this.claimHearthSlot(a, house), 'hall', 0);
        } else {
          a.currentActivity = 'In Bedroom';
          this.routeTo(a, house, childBedApproach, 'room', 0.15);
          a.faceTarget = house.meta.hallHubWorldPos;
        }
      } else {
        if (roll < 0.3) {
          a.currentActivity = 'In Kitchen';
          this.routeTo(a, house, house.meta.kitchenSlot, 'hall', 0.15);
          a.faceTarget = house.meta.diningCenterWorldPos;
        } else if (roll < 0.6) {
          a.currentActivity = 'Relaxing in Hall';
          this.routeTo(a, house, this.claimHearthSlot(a, house), 'hall', 0);
        } else if (roll < 0.82) {
          a.currentActivity = 'In Yard';
          this.routeTo(a, house, house.meta.yardSlotWorldPos, 'outdoor', 0.45);
        } else {
          a.currentActivity = 'Walking Outside';
          this.routeTo(a, house, house.meta.frontGateWorldPos, 'outdoor', 0.35);
        }
      }
    }

    // Subtle rising low-poly translucent cooking steam puffs above active open-cutaway kitchen stove!
    for (let i = 0; i < this.steamPuffs.length; i++) {
      const sp = this.steamPuffs[i];
      if (!cookingHouse) {
        sp.mesh.visible = false;
        continue;
      }
      sp.phase = (sp.phase + stepDt * 0.65) % 1;
      sp.mesh.visible = true;
      sp.mesh.position.set(
        cookingHouse.meta.kitchenSlot.x + Math.sin(this.animClock * 2.1 + i * 2) * 0.12,
        cookingHouse.y + cookingHouse.floorY + 1.05 + sp.phase * 0.95,
        cookingHouse.meta.kitchenSlot.z + Math.cos(this.animClock * 1.7 + i) * 0.1
      );
      sp.mesh.scale.setScalar(0.5 + sp.phase * 1.25);
    }
  }
}
