import * as THREE from 'three';
import type { HunzaNPCAgent, HunzaNPCProfile } from './hunzaNPC';

const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 9);
const G_CONE = new THREE.ConeGeometry(0.5, 1, 9);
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
function getMat(hex: number, rough = 0.85, metal = 0.02): THREE.MeshStandardMaterial {
  const k = `${hex}_${rough}_${metal}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
    matCache.set(k, m);
  }
  return m;
}

let texInit = false;
let matFacePlain: THREE.MeshBasicMaterial;
let matFaceRosy: THREE.MeshBasicMaterial;
let matPlaid: THREE.MeshStandardMaterial;
let matShuqaTrim: THREE.MeshStandardMaterial;
let matApron: THREE.MeshStandardMaterial;
let matKurtiTrim: THREE.MeshStandardMaterial;

function ensureArchetypeTextures(): void {
  if (texInit) return;
  texInit = true;

  const drawFace = (rosy: boolean) =>
    makeTex(64, 64, (ctx) => {
      ctx.clearRect(0, 0, 64, 64);
      if (rosy) {
        ctx.fillStyle = 'rgba(220,115,105,0.34)';
        ctx.beginPath(); ctx.arc(14, 36, 7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(50, 36, 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#201815';
      ctx.fillRect(14, 20, 12, 3);
      ctx.fillRect(38, 20, 12, 3);
      ctx.beginPath(); ctx.arc(20, 29, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(44, 29, 3.4, 0, Math.PI * 2); ctx.fill();
      // Soft specular eye glints
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(21, 27, 1.8, 1.8);
      ctx.fillRect(45, 27, 1.8, 1.8);
      // Gentle mouth
      ctx.fillStyle = '#8E524A';
      ctx.fillRect(25, 44, 14, 2.5);
    });

  matFacePlain = new THREE.MeshBasicMaterial({ map: drawFace(false), transparent: true, depthWrite: false });
  matFaceRosy = new THREE.MeshBasicMaterial({ map: drawFace(true), transparent: true, depthWrite: false });

  const plaidTex = makeTex(64, 64, (ctx) => {
    ctx.fillStyle = '#DCE4EC';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(46,72,102,0.42)';
    for (let x = 0; x < 64; x += 16) ctx.fillRect(x, 0, 4, 64);
    for (let y = 0; y < 64; y += 16) ctx.fillRect(0, y, 64, 4);
    ctx.fillStyle = 'rgba(165,68,54,0.35)';
    for (let x = 8; x < 64; x += 16) ctx.fillRect(x, 0, 2, 64);
  });
  matPlaid = new THREE.MeshStandardMaterial({ map: plaidTex, roughness: 0.84 });

  const shuqaTex = makeTex(64, 16, (ctx) => {
    ctx.fillStyle = '#6E2832';
    ctx.fillRect(0, 0, 64, 16);
    ctx.fillStyle = '#DDA84C';
    for (let x = 0; x < 64; x += 8) ctx.fillRect(x + 2, 4, 4, 8);
  });
  matShuqaTrim = new THREE.MeshStandardMaterial({ map: shuqaTex, roughness: 0.8 });

  const apronTex = makeTex(64, 96, (ctx) => {
    ctx.fillStyle = '#1E4A36';
    ctx.fillRect(0, 0, 64, 96);
    ctx.fillStyle = '#173A2A';
    ctx.fillRect(10, 52, 44, 30); // Front pocket
    ctx.strokeStyle = '#D9A84E';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 52, 44, 30);
    // Gold Karakoram emblem badge
    ctx.fillStyle = '#E5B24C';
    ctx.beginPath();
    ctx.moveTo(16, 36); ctx.lineTo(26, 18); ctx.lineTo(34, 28); ctx.lineTo(42, 20); ctx.lineTo(48, 36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFF3D4';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HUNZA MART', 32, 46);
  });
  matApron = new THREE.MeshStandardMaterial({ map: apronTex, roughness: 0.82 });

  const kurtiTex = makeTex(64, 16, (ctx) => {
    ctx.fillStyle = '#E0B25A';
    ctx.fillRect(0, 0, 64, 16);
    ctx.fillStyle = '#B83444';
    for (let x = 2; x < 64; x += 10) ctx.fillRect(x, 4, 5, 8);
  });
  matKurtiTrim = new THREE.MeshStandardMaterial({ map: kurtiTex, roughness: 0.78 });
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

export interface RoleProps {
  walkingCane?: THREE.Group;
  teaCup?: THREE.Group;
  restockBox?: THREE.Mesh;
  scanner?: THREE.Group;
  toyBall?: THREE.Mesh;
  notebook?: THREE.Group;
  groceryBag: THREE.Mesh;
  apron: THREE.Mesh;
}

/**
 * High-detail, layered, expressive Hunza NPC Builder for:
 * Elder Men (Farxin/Pakol + feather, beard, Waskat/Shuqa, walking cane),
 * Adult/Young Men (3 modern styles + optional beard + Hunza Mart apron + scanner/restock box),
 * Boys & Girls (hoodies/kurtis, backpacks/pigtails, toy ball & study notebook).
 * Anchored strictly at flat shoe soles y = 0.0 with exact hipHeightLocal & totalHeight!
 */
export function buildDetailedHunzaNPC(profile: HunzaNPCProfile): THREE.Group {
  ensureArchetypeTextures();
  const g = new THREE.Group();
  const s = profile.id * 37 + profile.age * 13;
  const isMale = profile.gender === 'male';
  const isElder = profile.ageGroup === 'elder';
  const isChild = profile.ageGroup === 'child';
  const isTeen = profile.ageGroup === 'teen';

  const targetH = isChild
    ? 1.06 + (s % 20) * 0.01
    : isTeen
      ? 1.5 + (s % 14) * 0.01
      : isElder
        ? 1.63 + (s % 9) * 0.01
        : 1.68 + (s % 11) * 0.01;
  const scale = targetH / 1.7;

  // Warm 4-shade Karakoram skin palette
  const skinHex = pick([0xd9a986, 0xce9c79, 0xe2b695, 0xc38e6c], s);
  const hairHex = isElder ? pick([0xd0d4d8, 0xa8aeb5], s) : pick([0x1a1513, 0x29201a], s);
  const shoulderW = isMale ? 0.37 : 0.31;
  const torsoD = isMale ? 0.2 : 0.17;

  const maleStyle = s % 3; // 0: Smart Casual Plaid, 1: Mountain Jacket/Hoodie, 2: Modern Shalwar Kameez
  const pakolHex = pick([0xede6d6, 0xb58d63, 0x484d54], s + 2);
  const tradTunic = pick([0xe6dfd1, 0x626b73, 0x5c664a, 0x7c5f48], s + 1);
  const vestHex = pick([0x2b2d30, 0x4e382a, 0x323b45], s + 3);
  const pantsHex = isElder
    ? tradTunic
    : isMale
      ? maleStyle === 2
        ? pick([0xe6dfd1, 0x5c664a, 0x4a5562], s + 1)
        : pick([0x2b415e, 0x363a40, 0x9b896c], s + 1)
      : pick([0x2e3c52, 0x3c3b40, 0x5c4650], s + 1);
  const shoeHex = isElder ? 0x36261d : pick([0x262a30, 0x4d372a, 0x324a68], s + 4);
  const topHex = isChild
    ? isMale
      ? pick([0xe05246, 0x2d88c4, 0xe5a235, 0x3b9c6e], s + 1)
      : pick([0xd95f86, 0xe89b32, 0x4aa38c, 0x8a5cb8], s + 1)
    : isElder
      ? tradTunic
      : isMale
        ? maleStyle === 0
          ? 0xdce4ec
          : maleStyle === 1
            ? pick([0x2d4a3e, 0x8c3b2b, 0x2d4462], s + 2)
            : pantsHex
        : pick([0xc86452, 0x5e8ca8, 0xd8a248, 0x6f9476], s + 1);

  // 1. Two-segment articulated legs (shoe soles strictly at y = 0.0!)
  const makeLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx, 0.74, 0);
    addPart(hip, G_CYL, isElder ? 0.145 : 0.115, 0.36, isElder ? 0.145 : 0.115, 0, -0.18, 0, pantsHex);
    const knee = new THREE.Group();
    knee.position.set(0, -0.36, 0);
    addPart(knee, G_CYL, isElder ? 0.132 : 0.1, 0.34, isElder ? 0.132 : 0.1, 0, -0.17, 0, pantsHex);
    // Cuffed hem / white-soled sneaker or dark leather boot
    addPart(knee, G_CYL, isElder ? 0.138 : 0.106, 0.038, isElder ? 0.138 : 0.106, 0, -0.32, 0, isElder ? tradTunic : 0xdde2e6);
    addPart(knee, G_BOX, 0.1, 0.052, 0.18, 0, -0.345, 0.03, shoeHex, 0.72);
    if (!isElder) addPart(knee, G_BOX, 0.105, 0.018, 0.186, 0, -0.371, 0.03, 0xf2f5f7, 0.65); // White sneaker sole at y = -0.38 -> 0.0!
    else addPart(knee, G_BOX, 0.102, 0.018, 0.182, 0, -0.371, 0.03, 0x1e1612, 0.8);
    hip.add(knee);
    return { hip, knee };
  };
  const lLeg = makeLeg(-0.095);
  const rLeg = makeLeg(0.095);
  g.add(lLeg.hip, rLeg.hip);

  // 2. Layered torso inside bodyPivot (breathing scale + yaw twist + walk bob!)
  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  if (isElder && isMale) {
    // Collared Shalwar Kameez + button placket + either tailored Waskat OR open Shuqa robe with embroidered trim!
    const isShuqa = s % 2 !== 0;
    addPart(bodyPivot, G_BOX, shoulderW, 0.72, torsoD + 0.02, 0, 0.96, 0, tradTunic);
    addPart(bodyPivot, G_BOX, 0.04, 0.24, 0.02, 0, 1.18, torsoD * 0.5 + 0.015, 0xd4cbb8); // Placket
    addPart(bodyPivot, G_CYL, 0.18, 0.055, 0.16, 0, 1.32, 0, tradTunic); // Band collar
    if (isShuqa) {
      addPart(bodyPivot, G_BOX, shoulderW + 0.04, 0.86, torsoD + 0.04, 0, 0.92, -0.01, vestHex);
      addPart(bodyPivot, G_BOX, 0.035, 0.84, 0.02, -0.075, 0.93, torsoD * 0.5 + 0.02, matShuqaTrim);
      addPart(bodyPivot, G_BOX, 0.035, 0.84, 0.02, 0.075, 0.93, torsoD * 0.5 + 0.02, matShuqaTrim);
    } else {
      addPart(bodyPivot, G_BOX, shoulderW + 0.025, 0.5, torsoD + 0.035, 0, 1.08, 0, vestHex);
      addPart(bodyPivot, G_BOX, 0.08, 0.03, 0.02, 0.1, 1.16, torsoD * 0.5 + 0.022, 0xd49a3a); // Pocket trim
    }
  } else if (isChild && !isMale) {
    // Girls: embroidered bright kurti + light neck scarf
    addPart(bodyPivot, G_BOX, shoulderW, 0.42, torsoD, 0, 1.12, 0, topHex);
    addPart(bodyPivot, G_CONE, shoulderW * 1.35, 0.36, torsoD * 1.35, 0, 0.82, 0, topHex);
    addPart(bodyPivot, G_CYL, shoulderW * 1.16, 0.045, torsoD * 1.16, 0, 0.66, 0, matKurtiTrim);
    addPart(bodyPivot, G_BOX, shoulderW + 0.04, 0.065, torsoD + 0.04, 0, 1.3, 0, pick([0xf5e8d2, 0xffe0e8, 0xd0f0e0], s));
  } else if (isChild && isMale) {
    // Boys: bright color-block hoodie + belt line + optional backpack
    addPart(bodyPivot, G_BOX, shoulderW, 0.52, torsoD + 0.02, 0, 1.04, 0, topHex);
    addPart(bodyPivot, G_BOX, shoulderW + 0.01, 0.14, torsoD + 0.03, 0, 0.94, 0, pick([0x262e38, 0xf2ede4], s));
    addPart(bodyPivot, G_SPH, 0.2, 0.12, 0.16, 0, 1.28, -0.1, topHex); // Hood resting behind neck
    if (s % 2 === 0) {
      addPart(bodyPivot, G_BOX, 0.24, 0.32, 0.14, 0, 1.05, -torsoD * 0.5 - 0.07, pick([0x2b3e58, 0xc94a38], s)); // Small backpack
    }
  } else if (isMale && maleStyle === 0) {
    // Smart Casual: Plaid button-down collared shirt + belt
    addPart(bodyPivot, G_BOX, shoulderW, 0.54, torsoD + 0.02, 0, 1.05, 0, matPlaid);
    addPart(bodyPivot, G_CYL, 0.18, 0.05, 0.16, 0, 1.32, 0, 0xdce4ec);
    addPart(bodyPivot, G_BOX, shoulderW + 0.015, 0.05, torsoD + 0.03, 0, 0.78, 0, 0x4b3222); // Leather belt
    addPart(bodyPivot, G_BOX, 0.06, 0.05, 0.02, 0, 0.78, torsoD * 0.5 + 0.02, 0xc9a24b, 0.35); // Buckle
  } else if (isMale && maleStyle === 1) {
    // Mountain Jacket / Quilted Puffer Vest over hoodie
    addPart(bodyPivot, G_BOX, shoulderW + 0.03, 0.54, torsoD + 0.04, 0, 1.05, 0, topHex);
    addPart(bodyPivot, G_BOX, 0.04, 0.52, 0.02, 0, 1.05, torsoD * 0.5 + 0.025, 0x202428); // Zipper seam
    addPart(bodyPivot, G_SPH, 0.22, 0.14, 0.16, 0, 1.29, -0.1, 0xd4cfc4); // Hood behind neck
  } else {
    // Modern Shalwar Kameez + dark quilted vest
    addPart(bodyPivot, G_BOX, shoulderW, 0.68, torsoD + 0.02, 0, 0.98, 0, topHex);
    addPart(bodyPivot, G_BOX, shoulderW + 0.025, 0.46, torsoD + 0.035, 0, 1.08, 0, vestHex);
  }

  // Toggleable dark forest green "HUNZA MART" Staff Apron (visible ONLY during work shift 08:30-17:30!)
  const apron = addPart(bodyPivot, G_BOX, shoulderW + 0.01, 0.66, 0.03, 0, 0.92, torsoD * 0.5 + 0.028, matApron);
  apron.visible = false;

  // 3. Articulated Head/Neck Pivot with ears, nose, expressive CanvasTexture face & cultural headwear!
  addPart(bodyPivot, G_CYL, 0.085, 0.09, 0.085, 0, 1.33, 0, skinHex, 0.76);
  const headR = isChild ? 0.245 : 0.22;
  const headY = 1.47;
  const headPivot = new THREE.Group();
  headPivot.position.set(0, headY, 0);
  bodyPivot.add(headPivot);

  addPart(headPivot, G_SPH, headR, headR * 1.08, headR, 0, 0, 0, skinHex, 0.75);
  addPart(headPivot, G_BOX, 0.028, 0.048, 0.034, 0, -0.005, headR * 0.48, skinHex, 0.76); // Nose
  addPart(headPivot, G_SPH, 0.036, 0.055, 0.028, -headR * 0.49, -0.01, 0, skinHex, 0.78); // Left ear
  addPart(headPivot, G_SPH, 0.036, 0.055, 0.028, headR * 0.49, -0.01, 0, skinHex, 0.78); // Right ear
  const facePlane = new THREE.Mesh(G_PLANE, isChild || isElder ? matFaceRosy : matFacePlain);
  facePlane.scale.set(headR * 0.72, headR * 0.72, 1);
  facePlane.position.set(0, 0, headR * 0.5 + 0.004);
  headPivot.add(facePlane);

  if (isElder && isMale) {
    // Silver hair, trimmed silver beard/mustache, Farxin/Pakol + optional gamburi feather (30%!)
    addPart(headPivot, G_CYL, 0.255, 0.09, 0.255, 0, 0.11, 0, pakolHex, 0.92);
    addPart(headPivot, G_CYL, 0.215, 0.08, 0.215, 0, 0.16, 0, pakolHex, 0.92);
    addPart(headPivot, G_BOX, 0.145, 0.09, 0.08, 0, -0.09, 0.075, hairHex, 0.9); // Beard
    addPart(headPivot, G_BOX, 0.09, 0.025, 0.04, 0, -0.04, 0.1, hairHex, 0.9); // Mustache
    if (s % 10 < 3) {
      const feather = addPart(headPivot, G_BOX, 0.025, 0.16, 0.015, 0.12, 0.19, 0.02, 0xf2ece0, 0.75);
      feather.rotation.z = -0.35; // Gamburi feather
    }
  } else if (isMale) {
    // Sculpted short dark hair + optional neat short dark beard on ~40% of adult men
    addPart(headPivot, G_SPH, headR * 1.04, headR * 0.66, headR * 1.05, 0, 0.06, -0.01, hairHex, 0.88);
    if (!isChild && s % 5 < 2) addPart(headPivot, G_BOX, 0.13, 0.06, 0.07, 0, -0.09, 0.08, hairHex, 0.9);
  } else {
    // Girls: twin pigtails or high ponytail with bright hair ties
    addPart(headPivot, G_SPH, headR * 1.06, headR * 0.84, headR * 1.08, 0, 0.04, -0.02, hairHex, 0.86);
    const tieHex = pick([0xe05246, 0xe8b23c, 0x4ca3e0], s);
    if (s % 2 === 0) {
      addPart(headPivot, G_SPH, 0.09, 0.13, 0.09, -0.145, -0.01, -0.04, hairHex);
      addPart(headPivot, G_SPH, 0.09, 0.13, 0.09, 0.145, -0.01, -0.04, hairHex);
      addPart(headPivot, G_CYL, 0.05, 0.025, 0.05, -0.13, 0.05, -0.03, tieHex);
      addPart(headPivot, G_CYL, 0.05, 0.025, 0.05, 0.13, 0.05, -0.03, tieHex);
    } else {
      addPart(headPivot, G_CYL, 0.065, 0.22, 0.065, 0, 0.05, -0.15, hairHex).rotation.x = 0.55;
      addPart(headPivot, G_CYL, 0.065, 0.03, 0.065, 0, 0.1, -0.1, tieHex);
    }
  }

  // 4. Two-segment articulated arms (upper + elbow + forearm + cuffed sleeve + hand)
  const makeArm = (side: -1 | 1) => {
    const sleeveHex = isElder && isMale ? (s % 2 !== 0 ? vestHex : tradTunic) : maleStyle === 0 && isMale && !isChild ? 0xdce4ec : topHex;
    const sh = new THREE.Group();
    sh.position.set(side * (shoulderW * 0.5 + 0.05), 1.27, 0);
    addPart(sh, G_CYL, 0.09, 0.24, 0.09, 0, -0.12, 0, sleeveHex);
    const el = new THREE.Group();
    el.position.set(0, -0.24, 0);
    addPart(el, G_CYL, 0.082, 0.22, 0.082, 0, -0.11, 0, isMale && maleStyle === 0 && !isChild ? skinHex : sleeveHex);
    addPart(el, G_SPH, 0.08, 0.08, 0.08, 0, -0.24, 0, skinHex, 0.76);
    sh.add(el);
    return { sh, el };
  };
  const lArm = makeArm(-1);
  const rArm = makeArm(1);
  bodyPivot.add(lArm.sh, rArm.sh);

  // 5. Contextual Toggleable Hand Props (zero runtime mesh allocation!)
  const walkingCane = new THREE.Group();
  addPart(walkingCane, G_CYL, 0.026, 0.86, 0.026, 0.04, -0.58, 0.04, 0x5c3a21);
  addPart(walkingCane, G_BOX, 0.035, 0.035, 0.14, 0.04, -0.16, 0.05, 0x422816);
  walkingCane.visible = false;
  rArm.el.add(walkingCane);

  const teaCup = new THREE.Group();
  addPart(teaCup, G_CYL, 0.075, 0.085, 0.075, 0, -0.24, 0.07, 0xf2ece0, 0.4);
  addPart(teaCup, G_CYL, 0.06, 0.015, 0.06, 0, -0.2, 0.07, 0x8a4822, 0.3);
  teaCup.visible = false;
  rArm.el.add(teaCup);

  const restockBox = addPart(rArm.el, G_BOX, 0.36, 0.26, 0.28, -0.18, -0.22, 0.18, 0xb88f60, 0.88);
  restockBox.visible = false;

  const scanner = new THREE.Group();
  addPart(scanner, G_BOX, 0.06, 0.14, 0.05, 0, -0.25, 0.05, 0x262a30);
  addPart(scanner, G_BOX, 0.07, 0.05, 0.1, 0, -0.19, 0.09, 0xe05246);
  scanner.visible = false;
  rArm.el.add(scanner);

  const toyBall = addPart(rArm.el, G_SPH, 0.18, 0.18, 0.18, 0.04, -0.28, 0.08, pick([0xe05246, 0x3b88d6, 0xf0b232], s), 0.42);
  toyBall.visible = false;

  const notebook = new THREE.Group();
  addPart(notebook, G_BOX, 0.22, 0.03, 0.16, -0.06, -0.24, 0.1, 0x2f5f96, 0.7);
  addPart(notebook, G_BOX, 0.2, 0.035, 0.14, -0.06, -0.23, 0.1, 0xf5f2ea, 0.8);
  notebook.visible = false;
  rArm.el.add(notebook);

  const groceryBag = new THREE.Mesh(G_BOX, getMat(0xc89658, 0.85));
  groceryBag.scale.set(0.18, 0.24, 0.12);
  groceryBag.position.set(0.11, -0.34, 0.05);
  groceryBag.visible = false;
  rArm.el.add(groceryBag);

  const roleProps: RoleProps = { walkingCane, teaCup, restockBox, scanner, toyBall, notebook, groceryBag, apron };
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
    headPivot,
    hipHeightLocal: 0.74 * scale,
    totalHeight: targetH,
    bodyPivot,
    roleProps,
    apron
  };
  return g;
}

export function setRoleProp(a: HunzaNPCAgent, active: Exclude<keyof RoleProps, 'apron'> | null): void {
  const rp = a.mesh.userData.roleProps as RoleProps | undefined;
  if (!rp) return;
  if (rp.walkingCane) rp.walkingCane.visible = active === 'walkingCane';
  if (rp.teaCup) rp.teaCup.visible = active === 'teaCup';
  if (rp.restockBox) rp.restockBox.visible = active === 'restockBox';
  if (rp.scanner) rp.scanner.visible = active === 'scanner';
  if (rp.toyBall) rp.toyBall.visible = active === 'toyBall';
  if (rp.notebook) rp.notebook.visible = active === 'notebook';
  rp.groceryBag.visible = active === 'groceryBag';
}

export function setWorkApron(a: HunzaNPCAgent, onShift: boolean): void {
  const ap = a.mesh.userData.apron as THREE.Mesh | undefined;
  if (ap && ap.visible !== onShift) ap.visible = onShift;
}
