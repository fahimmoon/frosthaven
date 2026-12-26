import * as THREE from 'three';
import { HunzaHouseInstance } from '../housing/hunzaHousing';
import { HunzaSupermarketInstance } from '../housing/hunzaSupermarket';
import type { HunzaNPCAgent, HunzaNPCProfile } from './hunzaNPC';

// --- Shared Cached Geometries & Startup CanvasTextures (60 FPS) ---
const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 9);
const G_CONE = new THREE.ConeGeometry(0.5, 1, 10);
const G_SPH = new THREE.SphereGeometry(0.5, 10, 8);
const G_PLANE = new THREE.PlaneGeometry(1, 1);

function makeTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function getMat(hex: number, rough = 0.84, metal = 0.02): THREE.MeshStandardMaterial {
  const k = `${hex}_${rough}_${metal}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
    matCache.set(k, m);
  }
  return m;
}

let sharedFaceMat: THREE.MeshBasicMaterial | null = null;
let sharedIraaghiTex: THREE.CanvasTexture | null = null;
let sharedTrimTex: THREE.CanvasTexture | null = null;

function ensureWomanTextures(): void {
  if (sharedFaceMat) return;

  // Delicate facial accents (neat dark eyebrows + eyes)
  const faceTex = makeTex(64, 64, (ctx) => {
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = '#1E1614';
    // Brows
    ctx.fillRect(14, 21, 12, 2.5);
    ctx.fillRect(38, 21, 12, 2.5);
    // Eyes + soft specular glint
    ctx.beginPath(); ctx.arc(20, 29, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(44, 29, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(21, 27, 1.5, 1.5);
    ctx.fillRect(45, 27, 1.5, 1.5);
    // Subtle lip tint
    ctx.fillStyle = '#A85C5C';
    ctx.fillRect(25, 44, 14, 2.8);
  });
  sharedFaceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false });

  // Hand-embroidered geometric Iraaghi cap trim band
  sharedIraaghiTex = makeTex(128, 32, (ctx) => {
    ctx.fillStyle = '#7B2030';
    ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = '#E5B24C';
    for (let x = 0; x < 128; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x + 8, 4); ctx.lineTo(x + 14, 16); ctx.lineTo(x + 8, 28); ctx.lineTo(x + 2, 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2A8C64';
      ctx.fillRect(x + 6, 14, 4, 4);
      ctx.fillStyle = '#E5B24C';
    }
  });

  // Embroidered Kurti neckline & hem trim band
  sharedTrimTex = makeTex(128, 24, (ctx) => {
    ctx.fillStyle = '#D9B26F';
    ctx.fillRect(0, 0, 128, 24);
    ctx.fillStyle = '#8A2B36';
    for (let x = 4; x < 128; x += 12) {
      ctx.fillRect(x, 6, 6, 12);
    }
    ctx.fillStyle = '#F5EBDC';
    ctx.fillRect(0, 10, 128, 3);
  });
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
  matOrHex: number | THREE.Material,
  rough = 0.85
): THREE.Mesh {
  const mat = typeof matOrHex === 'number' ? getMat(matOrHex, rough) : matOrHex;
  const m = new THREE.Mesh(geom, mat);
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

export interface WomanProps {
  cookingSpatula: THREE.Group;
  servingTray: THREE.Group;
  shoppingBasket: THREE.Group;
  groceryBag: THREE.Mesh;
  wateringCan: THREE.Group;
}

/**
 * Graceful, clearly feminine low-poly articulated Hunza Woman rig (Adult & Elder):
 * - Shoe soles flush at y = 0.0
 * - 2-segment legs (hip + knee) & 2-segment arms (shoulder + elbow)
 * - Embroidered Kurti trim, flowing Dupatta/Chador, Iraaghi cap for elders, sculpted face & hair
 * - 5 toggleable lightweight hand props (cookingSpatula, servingTray, shoppingBasket, groceryBag, wateringCan)
 */
export function buildHunzaWomanMesh(profile: HunzaNPCProfile): THREE.Group {
  ensureWomanTextures();
  const g = new THREE.Group();
  const s = profile.id * 41 + profile.age * 17;
  const isElder = profile.ageGroup === 'elder';
  const targetH = isElder ? 1.62 + (s % 6) * 0.01 : 1.64 + (s % 9) * 0.01;
  const scale = targetH / 1.68;

  const skinHex = pick([0xdfa986, 0xd49d79, 0xe5b898], s);
  const hairHex = isElder ? pick([0x62666b, 0x8e9399], s) : pick([0x1a1514, 0x261d18], s);
  const shoeHex = isElder ? 0x3b2a20 : pick([0x4c362c, 0x2a2d33, 0xc8a47c], s);

  const kurtiHex = isElder
    ? pick([0x7b2838, 0x1f5c66, 0x5b2e52, 0x2d4a5e], s + 1)
    : pick([0xb85a42, 0x5f7d6a, 0xc9963b, 0x2c6e75, 0xa85e6b, 0x2b3f5e], s + 1);
  const trouserHex = isElder ? kurtiHex : pick([0x2d3a4d, 0x3a393c, 0xe8dfd0, 0x594a3f], s + 2);
  const dupattaHex = isElder
    ? pick([0xf2ece0, 0xe4d2ba, 0xd6c8c0], s + 3)
    : pick([0xf0e2d0, 0xe4b8a6, 0xbcd4c8, 0xd9a852, 0xd4a4b4], s + 3);
  const trimMat = new THREE.MeshStandardMaterial({ map: sharedTrimTex, roughness: 0.78 });

  // 1. Two-segment articulated legs (hip y=0.73 -> thigh 0.35 -> knee -> shin 0.34 -> flat shoe bottom strictly y=0.0!)
  const makeLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx, 0.73, 0);
    addPart(hip, G_CYL, isElder ? 0.13 : 0.105, 0.35, isElder ? 0.13 : 0.105, 0, -0.175, 0, trouserHex);
    const knee = new THREE.Group();
    knee.position.set(0, -0.35, 0);
    addPart(knee, G_CYL, isElder ? 0.12 : 0.092, 0.34, isElder ? 0.12 : 0.092, 0, -0.17, 0, trouserHex);
    // Neat khussa/flat or sneaker sitting strictly at y = -0.38 -> root y = 0.0
    addPart(knee, G_BOX, 0.085, 0.065, 0.16, 0, -0.347, 0.025, shoeHex, 0.72);
    hip.add(knee);
    return { hip, knee };
  };
  const lLeg = makeLeg(-0.082);
  const rLeg = makeLeg(0.082);
  g.add(lLeg.hip, rLeg.hip);

  // 2. Contoured feminine upper body inside bodyPivot
  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  // Narrower waist & flared knee-length Kurti/Kameez skirt + embroidered hem band
  addPart(bodyPivot, G_BOX, 0.28, 0.22, 0.155, 0, 1.15, 0, kurtiHex); // Upper bodice
  addPart(bodyPivot, G_CYL, 0.22, 0.16, 0.14, 0, 0.99, 0, kurtiHex); // Tapered waist
  addPart(bodyPivot, G_CONE, isElder ? 0.48 : 0.42, isElder ? 0.56 : 0.44, isElder ? 0.34 : 0.28, 0, isElder ? 0.68 : 0.74, 0, kurtiHex);
  addPart(bodyPivot, G_CYL, isElder ? 0.41 : 0.36, 0.055, isElder ? 0.29 : 0.24, 0, isElder ? 0.44 : 0.56, 0, trimMat);
  // Subtle embroidered neckline placket
  addPart(bodyPivot, G_BOX, 0.05, 0.16, 0.02, 0, 1.18, 0.08, trimMat);

  if (isElder) {
    // Warm woven wool shawl draped across shoulders
    addPart(bodyPivot, G_BOX, 0.35, 0.28, 0.21, 0, 1.14, -0.01, pick([0x8f7a68, 0x5c3638, 0x3b4858], s), 0.9);
  } else {
    // Graceful flowing Dupatta draped over left shoulder and down back/chest
    addPart(bodyPivot, G_BOX, 0.32, 0.075, 0.19, 0, 1.27, 0, dupattaHex, 0.88);
    addPart(bodyPivot, G_BOX, 0.085, 0.46, 0.03, -0.125, 1.04, 0.085, dupattaHex, 0.88);
    addPart(bodyPivot, G_BOX, 0.12, 0.52, 0.03, 0.08, 1.0, -0.09, dupattaHex, 0.88);
  }

  // Slender neck + articulated headPivot (for smooth +-0.45 rad gaze tracking!)
  addPart(bodyPivot, G_CYL, 0.075, 0.08, 0.075, 0, 1.31, 0, skinHex, 0.76);
  const headY = 1.44;
  const headPivot = new THREE.Group();
  headPivot.position.set(0, headY, 0);
  bodyPivot.add(headPivot);

  addPart(headPivot, G_SPH, 0.21, 0.23, 0.205, 0, 0, 0, skinHex, 0.75);
  addPart(headPivot, G_BOX, 0.028, 0.048, 0.032, 0, -0.005, 0.102, skinHex, 0.76); // Subtle nose
  const facePlane = new THREE.Mesh(G_PLANE, sharedFaceMat!);
  facePlane.scale.set(0.15, 0.15, 1);
  facePlane.position.set(0, 0, 0.103);
  headPivot.add(facePlane);

  // Subtle gold earring accents
  addPart(headPivot, G_SPH, 0.022, 0.028, 0.022, -0.104, -0.03, 0, 0xd9a84e, 0.32);
  addPart(headPivot, G_SPH, 0.022, 0.028, 0.022, 0.104, -0.03, 0, 0xd9a84e, 0.32);

  // Headgear & Hair
  if (isElder) {
    // Embroidered Iraaghi cap + colorful geometric trim band + flowing Chador down the back
    const capBandMat = new THREE.MeshStandardMaterial({ map: sharedIraaghiTex, roughness: 0.8 });
    addPart(headPivot, G_SPH, 0.215, 0.15, 0.215, 0, 0.05, -0.01, hairHex);
    addPart(headPivot, G_CYL, 0.215, 0.085, 0.215, 0, 0.11, 0, kurtiHex);
    addPart(headPivot, G_CYL, 0.222, 0.045, 0.222, 0, 0.08, 0, capBandMat);
    addPart(headPivot, G_BOX, 0.34, 0.64, 0.06, 0, -0.22, -0.11, dupattaHex, 0.9);
  } else {
    // Sculpted dark hair (low bun or braided plait down back)
    addPart(headPivot, G_SPH, 0.228, 0.2, 0.23, 0, 0.04, -0.02, hairHex);
    if (s % 2 === 0) {
      addPart(headPivot, G_SPH, 0.11, 0.1, 0.11, 0, -0.02, -0.13, hairHex); // Low bun
    } else {
      addPart(headPivot, G_CYL, 0.065, 0.32, 0.065, 0, -0.18, -0.11, hairHex); // Braid
    }
  }

  // 3. Two-segment articulated arms (shoulder -> upper arm -> elbow -> forearm -> hand + bangle + props!)
  const makeArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.185, 1.24, 0);
    addPart(sh, G_CYL, 0.078, 0.24, 0.078, 0, -0.12, 0, kurtiHex);
    const el = new THREE.Group();
    el.position.set(0, -0.24, 0);
    addPart(el, G_CYL, 0.068, 0.23, 0.068, 0, -0.115, 0, kurtiHex);
    addPart(el, G_CYL, 0.074, 0.025, 0.074, 0, -0.215, 0, 0xd9a84e, 0.35); // Gold bangle
    addPart(el, G_SPH, 0.068, 0.068, 0.068, 0, -0.245, 0, skinHex, 0.76);
    sh.add(el);
    return { sh, el };
  };
  const lArm = makeArm(-1);
  const rArm = makeArm(1);
  bodyPivot.add(lArm.sh, rArm.sh);

  // 4. Five Toggleable Interactive Hand Props (zero allocation during animation!)
  const cookingSpatula = new THREE.Group();
  addPart(cookingSpatula, G_CYL, 0.024, 0.32, 0.024, 0, -0.24, 0.12, 0x8a5a32);
  addPart(cookingSpatula, G_BOX, 0.07, 0.09, 0.02, 0, -0.24, 0.28, 0x8a5a32);
  cookingSpatula.rotation.x = Math.PI * 0.45;
  cookingSpatula.visible = false;
  rArm.el.add(cookingSpatula);

  const servingTray = new THREE.Group();
  addPart(servingTray, G_BOX, 0.42, 0.03, 0.3, -0.18, -0.22, 0.24, 0x7a4e2c);
  addPart(servingTray, G_CYL, 0.11, 0.12, 0.11, -0.12, -0.15, 0.24, 0xc9a24b, 0.34); // Brass teapot
  addPart(servingTray, G_CYL, 0.08, 0.06, 0.08, -0.26, -0.18, 0.24, 0xe8e0d0);
  servingTray.visible = false;
  rArm.el.add(servingTray);

  const shoppingBasket = new THREE.Group();
  addPart(shoppingBasket, G_BOX, 0.26, 0.18, 0.34, 0.08, -0.34, 0.05, s % 2 === 0 ? 0xc93b4b : 0x2f7d4c);
  addPart(shoppingBasket, G_BOX, 0.22, 0.06, 0.3, 0.08, -0.24, 0.05, 0xe89b32);
  shoppingBasket.visible = false;
  rArm.el.add(shoppingBasket);

  const groceryBag = new THREE.Mesh(G_BOX, getMat(0xc89658, 0.85));
  groceryBag.scale.set(0.18, 0.24, 0.12);
  groceryBag.position.set(0.11, -0.34, 0.05);
  groceryBag.visible = false;
  rArm.el.add(groceryBag);

  const wateringCan = new THREE.Group();
  addPart(wateringCan, G_CYL, 0.16, 0.18, 0.16, 0.06, -0.3, 0.14, 0x3b7a4b, 0.55);
  addPart(wateringCan, G_CYL, 0.035, 0.22, 0.035, 0.06, -0.26, 0.28, 0x3b7a4b, 0.55).rotation.x = 0.85;
  wateringCan.visible = false;
  rArm.el.add(wateringCan);

  const props: WomanProps = { cookingSpatula, servingTray, shoppingBasket, groceryBag, wateringCan };
  // Toggleable dark green "HUNZA MART" apron for female supermarket staff (hidden off-shift!)
  const apron = addPart(bodyPivot, G_BOX, 0.3, 0.62, 0.028, 0, 0.94, 0.1, 0x1e4a36, 0.82);
  apron.visible = false;
  g.scale.setScalar(scale);
  g.userData = {
    npcId: profile.id,
    homeId: profile.homeId,
    leftLeg: lLeg.hip,
    rightLeg: rLeg.hip,
    leftKnee: lLeg.knee,
    rightKnee: rLeg.knee,
    leftArm: lArm.sh,
    rightArm: rArm.sh,
    leftElbow: lArm.el,
    rightElbow: rArm.el,
    hipHeightLocal: 0.73 * scale,
    totalHeight: targetH,
    headPivot,
    bodyPivot,
    womanProps: props,
    apron
  };
  return g;
}

/** Smoothly hides all woman hand props except the active one */
export function setWomanProp(a: HunzaNPCAgent, active: keyof WomanProps | null): void {
  const props = a.mesh.userData.womanProps as WomanProps | undefined;
  if (!props) return;
  props.cookingSpatula.visible = active === 'cookingSpatula';
  props.servingTray.visible = active === 'servingTray';
  props.shoppingBasket.visible = active === 'shoppingBasket';
  props.groceryBag.visible = active === 'groceryBag';
  props.wateringCan.visible = active === 'wateringCan';
}

/** Animates articulated elbow & hand prop motions (stirring spatula, carrying tray, watering) */
export function animateWomanAction(a: HunzaNPCAgent, dt: number): void {
  const re = a.mesh.userData.rightElbow as THREE.Group | undefined;
  const le = a.mesh.userData.leftElbow as THREE.Group | undefined;
  const ra = a.mesh.userData.rightArm as THREE.Group | undefined;
  const la = a.mesh.userData.leftArm as THREE.Group | undefined;
  if (!re || !le || !ra || !la) return;

  const act = a.currentActivity;
  if (act.startsWith('Cooking')) {
    a.walkPhase += dt * 4.5;
    ra.rotation.x = -0.65;
    re.rotation.x = -0.55;
    re.rotation.z = Math.sin(a.walkPhase) * 0.28;
    la.rotation.x = -0.4;
    le.rotation.x = -0.45;
  } else if (act.startsWith('Serving') || act.startsWith('Cleaning')) {
    ra.rotation.x = -0.55;
    la.rotation.x = -0.55;
    re.rotation.x = -0.85;
    le.rotation.x = -0.85;
    re.rotation.z = 0;
  } else if (act === 'Tending Garden') {
    a.walkPhase += dt * 2.5;
    ra.rotation.x = -0.45 + Math.sin(a.walkPhase) * 0.14;
    re.rotation.x = -0.35;
    re.rotation.z = 0;
  } else {
    re.rotation.x *= 0.82;
    le.rotation.x *= 0.82;
    re.rotation.z *= 0.82;
  }
}

/**
 * Step-by-step 24h Behavioral AI Helper for Adult & Elder Hunza Women:
 * Handles multi-step cooking, serving, sink cleanup, 3-station Hunza Mart shopping,
 * garden watering, evening bukhari gathering, and returns true if it handled this tick.
 */
export function updateWomanDailyBehavior(
  a: HunzaNPCAgent,
  timeOfDay: number,
  house: HunzaHouseInstance,
  markets: Map<number, HunzaSupermarketInstance>,
  routeTo: (
    agent: HunzaNPCAgent,
    h: HunzaHouseInstance,
    dest: THREE.Vector3,
    zone: 'room' | 'hall' | 'outdoor' | 'market',
    spread?: number,
    mk?: HunzaSupermarketInstance | null
  ) => void
): boolean {
  const isHomemaker = a.gender === 'female' && a.ageGroup === 'adult' && a.job === null;
  if (!isHomemaker && !(a.gender === 'female' && a.ageGroup === 'elder')) return false;

  // 1. Multi-step Meal Cooking (Breakfast 06:55-07:45, Lunch 12:10-13:00, Dinner 18:05-18:50)
  const meal =
    timeOfDay >= 6.9 && timeOfDay < 7.75
      ? { name: 'Breakfast', start: 6.9 }
      : timeOfDay >= 12.15 && timeOfDay < 13.0
        ? { name: 'Lunch', start: 12.15 }
        : timeOfDay >= 18.08 && timeOfDay < 18.83
          ? { name: 'Dinner', start: 18.08 }
          : null;

  if (isHomemaker && meal && a.shopStage === 'none') {
    const elapsed = (timeOfDay - meal.start) * 60; // in-game minutes
    if (elapsed < 10) {
      setWomanProp(a, null);
      a.currentActivity = `Prepping ${meal.name}`;
      a.pose = 'stand';
      routeTo(a, house, house.meta.kitchenSlot, 'hall', 0.12);
    } else if (elapsed < 34) {
      setWomanProp(a, 'cookingSpatula');
      a.currentActivity = `Cooking ${meal.name}`;
      a.pose = 'stand';
      house.mealServingGroup.visible = true;
      routeTo(a, house, house.meta.kitchenSlot, 'hall', 0.08);
    } else {
      setWomanProp(a, 'servingTray');
      a.currentActivity = `Serving ${meal.name}`;
      a.pose = 'walk';
      house.mealServingGroup.visible = true;
      // Route strictly to a clear stand approachPos beside table/dastarkhwan (NEVER onto floor cushions!)
      const servePt =
        house.seatSlots.find((s) => s.category === 'dining' || s.category === 'dastarkhwan')?.approachPos ??
        house.meta.hallHubWorldPos;
      routeTo(a, house, servePt, 'hall', 0.12);
      a.faceTarget = house.meta.diningCenterWorldPos;
    }
    return true;
  }

  // 2. Post-meal Sink Cleanup (Breakfast 08:30-08:42, Lunch 13:50-14:02, Dinner 19:50-20:05)
  const cleaning =
    (timeOfDay >= 8.5 && timeOfDay < 8.7) ||
    (timeOfDay >= 13.83 && timeOfDay < 14.03) ||
    (timeOfDay >= 19.83 && timeOfDay < 20.08);
  if (isHomemaker && cleaning && a.shopStage === 'none') {
    setWomanProp(a, 'servingTray');
    a.currentActivity = 'Cleaning Kitchen';
    a.pose = 'stand';
    routeTo(a, house, house.meta.kitchenSlot, 'hall', 0.1);
    return true;
  }

  // 3. Detailed Multi-Station Hunza Mart Shopping Trip (Bakery -> Aisle -> Chilled Fridges -> Checkout)
  if (a.shopStage !== 'none' && a.shopMarketId !== null) {
    const mk = markets.get(a.shopMarketId);
    if (!mk) {
      setWomanProp(a, null);
      a.shopStage = 'none';
      return false;
    }
    if (a.shopStage === 'to_market') {
      setWomanProp(a, 'shoppingBasket');
      a.shopStage = 'aisle';
      a.currentActivity = 'Browsing Bakery & Produce';
      routeTo(a, house, mk.meta.bakerySlot, 'market', 0.18, mk);
    } else if (a.shopStage === 'aisle') {
      setWomanProp(a, 'shoppingBasket');
      a.shopStage = 'checkout';
      a.currentActivity = 'Picking Groceries';
      routeTo(a, house, mk.meta.aisleSlots[2 % mk.meta.aisleSlots.length], 'market', 0.18, mk);
    } else if (a.shopStage === 'checkout') {
      setWomanProp(a, 'groceryBag');
      a.groceryBag.visible = true;
      a.shopStage = 'to_kitchen';
      a.currentActivity = 'Putting Groceries Away';
      routeTo(a, house, house.meta.kitchenSlot, 'hall', 0.18);
    } else if (a.shopStage === 'to_kitchen') {
      house.foodStock += 4;
      setWomanProp(a, null);
      a.groceryBag.visible = false;
      a.shopStage = 'none';
      a.shopMarketId = null;
      a.currentActivity = 'In Kitchen';
    }
    return true;
  }

  // 4. Morning Garden Tending (non-shopping mornings 09:00-11:30)
  if (timeOfDay >= 9.0 && timeOfDay < 11.5 && a.shopStage === 'none' && Math.random() < 0.45) {
    setWomanProp(a, 'wateringCan');
    a.currentActivity = 'Tending Garden';
    a.pose = 'stand';
    routeTo(a, house, house.meta.yardSlotWorldPos, 'outdoor', 0.45);
    return true;
  }

  // 5. Evening Hearth Gathering (20:10-Bedtime) — claim unique radial hearth slot (zero stacking!)
  if (timeOfDay >= 20.15 && timeOfDay < (a.ageGroup === 'elder' ? 21.5 : 22.25)) {
    setWomanProp(a, null);
    a.currentActivity = 'Relaxing by Bukhari';
    a.pose = 'stand';
    const hearthSlot =
      (a.claimedStand?.category === 'hearth' ? a.claimedStand : null) ??
      house.standSlots.find((s) => s.category === 'hearth' && (s.occupantId === null || s.occupantId === a.id)) ??
      null;
    if (hearthSlot) {
      if (a.claimedStand && a.claimedStand !== hearthSlot && a.claimedStand.occupantId === a.id) {
        a.claimedStand.occupantId = null;
      }
      hearthSlot.occupantId = a.id;
      a.claimedStand = hearthSlot;
      routeTo(a, house, hearthSlot.pos, 'hall', 0);
    } else {
      routeTo(a, house, house.meta.hallHubWorldPos, 'hall', 0.45);
    }
    a.faceTarget = house.meta.bukhariWorldPos;
    return true;
  }

  setWomanProp(a, null);
  return false;
}
