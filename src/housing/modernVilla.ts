import * as THREE from 'three';
import {
  buildBathroom,
  buildBed,
  buildWallWithDoorOpening,
  buildWallWithWindow,
  ExteriorWindowLayout,
  getInteriorPalette,
  InteriorPalette,
  LocalDoorRecord,
  LocalSeatSlot,
  LocalSleepSlot,
  LocalStandSlot
} from './hunzaInterior';
import { DoorLeaf, SolidBox2D } from './navAndDoors';

const U_BOX = new THREE.BoxGeometry(1, 1, 1);
const U_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const U_SPH = new THREE.SphereGeometry(0.5, 10, 8);
const U_CONE4 = new THREE.ConeGeometry(1, 1, 4);
const U_PLANE = new THREE.PlaneGeometry(1, 1);

function makeTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, rx = 1, ry = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (rx > 1 || ry > 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  return t;
}

function bx(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = false): THREE.Mesh {
  const m = new THREE.Mesh(U_BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function cyl(parent: THREE.Object3D, r: number, h: number, x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(U_CYL, mat);
  m.scale.set(r * 2, h, r * 2);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

interface VillaPalette {
  plaster: THREE.MeshStandardMaterial;
  louverTimber: THREE.MeshStandardMaterial;
  blackSteel: THREE.MeshStandardMaterial;
  galvSteel: THREE.MeshStandardMaterial;
  gravel: THREE.MeshStandardMaterial;
  solar: THREE.MeshStandardMaterial;
  marble: THREE.MeshStandardMaterial;
  charcoalCab: THREE.MeshStandardMaterial;
  greyFabric: THREE.MeshStandardMaterial;
  whitePorcelain: THREE.MeshStandardMaterial;
  ledWarm: THREE.MeshStandardMaterial;
  evGreen: THREE.MeshStandardMaterial;
  screenGlow: THREE.MeshStandardMaterial;
  tvGlow: THREE.MeshStandardMaterial;
  whiteTank: THREE.MeshStandardMaterial;
  fireEmber: THREE.MeshStandardMaterial;
  darkGlass: THREE.MeshStandardMaterial;
  clothesMats: THREE.MeshStandardMaterial[];
}

let cachedVillaPal: VillaPalette | null = null;

export function getVillaPalette(): VillaPalette {
  if (cachedVillaPal) return cachedVillaPal;

  const solarTex = makeTex(128, 128, (ctx) => {
    ctx.fillStyle = '#13284A';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#9FB3CC';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 128; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
    }
    for (let y = 0; y <= 128; y += 21.33) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
    }
  });

  const gravelTex = makeTex(128, 128, (ctx) => {
    ctx.fillStyle = '#7C8085';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(55,58,62,0.22)' : 'rgba(210,214,218,0.18)';
      ctx.fillRect((i * 53) % 128, (i * 97) % 128, 2, 2);
    }
  }, 4, 3);

  const marbleTex = makeTex(128, 128, (ctx) => {
    ctx.fillStyle = '#EDEAE4';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(155,150,142,0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 64; i += 32) {
      ctx.strokeRect(i * 2, 0, 64, 64);
      ctx.strokeRect(i * 2, 64, 64, 64);
    }
    ctx.beginPath(); ctx.moveTo(8, 12); ctx.lineTo(54, 48); ctx.lineTo(118, 92); ctx.stroke();
  }, 3, 2);

  const screenTex = makeTex(128, 72, (ctx) => {
    const grd = ctx.createLinearGradient(0, 0, 128, 72);
    grd.addColorStop(0, '#1B3A5C');
    grd.addColorStop(1, '#2D6A74');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 72);
    ctx.fillStyle = '#3EE2B4';
    ctx.fillRect(10, 12, 46, 12);
    ctx.fillStyle = '#E6EEF5';
    ctx.fillRect(10, 30, 108, 6);
    ctx.fillRect(10, 42, 82, 6);
  });

  const tvTex = makeTex(128, 72, (ctx) => {
    const grd = ctx.createLinearGradient(0, 0, 0, 72);
    grd.addColorStop(0, '#2A4F6E');
    grd.addColorStop(1, '#E89B4E');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 72);
    ctx.fillStyle = '#1E2A36';
    ctx.beginPath();
    ctx.moveTo(0, 72); ctx.lineTo(44, 24); ctx.lineTo(80, 48); ctx.lineTo(108, 18); ctx.lineTo(128, 72);
    ctx.fill();
  });

  cachedVillaPal = {
    plaster: new THREE.MeshStandardMaterial({ color: 0xede7dc, roughness: 0.88 }),
    louverTimber: new THREE.MeshStandardMaterial({ color: 0x4c301d, roughness: 0.8 }),
    blackSteel: new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.42, metalness: 0.7 }),
    galvSteel: new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.35, metalness: 0.65 }),
    gravel: new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 0.94 }),
    solar: new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.25, metalness: 0.68 }),
    marble: new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.36 }),
    charcoalCab: new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.52 }),
    greyFabric: new THREE.MeshStandardMaterial({ color: 0x9ba0a6, roughness: 0.88 }),
    whitePorcelain: new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.22 }),
    ledWarm: new THREE.MeshStandardMaterial({ color: 0xffe4a8, emissive: 0xffba52, emissiveIntensity: 1.8, roughness: 0.3 }),
    evGreen: new THREE.MeshStandardMaterial({ color: 0x4cff9e, emissive: 0x2de880, emissiveIntensity: 2.0, roughness: 0.25 }),
    screenGlow: new THREE.MeshStandardMaterial({ map: screenTex, emissiveMap: screenTex, emissive: 0x9ad8ff, emissiveIntensity: 0.9, roughness: 0.2 }),
    tvGlow: new THREE.MeshStandardMaterial({ map: tvTex, emissiveMap: tvTex, emissive: 0xffd2a0, emissiveIntensity: 0.7, roughness: 0.18 }),
    whiteTank: new THREE.MeshStandardMaterial({ color: 0xeaeef2, roughness: 0.45 }),
    fireEmber: new THREE.MeshStandardMaterial({ color: 0xff8c28, emissive: 0xff6b14, emissiveIntensity: 2.4, roughness: 0.3 }),
    darkGlass: new THREE.MeshStandardMaterial({ color: 0x3b4f5e, emissive: 0xffb95a, emissiveIntensity: 0.12, roughness: 0.14, metalness: 0.45, transparent: true, opacity: 0.68 }),
    clothesMats: [0xc93b4b, 0x2e6b9e, 0xe8b23c, 0x4a8c5c, 0xf2ede4].map(
      (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85 })
    )
  };
  return cachedVillaPal;
}

export interface BuiltModernVillaInterior {
  fireplaceLocalX: number;
  fireplaceLocalZ: number;
  kitchenFridgeLocal: [number, number];
  kitchenPrepLocal: [number, number];
  kitchenStoveLocal: [number, number];
  kitchenSinkLocal: [number, number];
  studyLocal: [number, number];
  bedLocalSlots: Array<[number, number]>;
  bathroomLocalSlots: Array<[number, number]>;
  sleepLocalSlots: LocalSleepSlot[];
  seatLocalSlots: LocalSeatSlot[];
  standLocalSlots: LocalStandSlot[];
  solidBoxes: SolidBox2D[];
  doors: LocalDoorRecord[];
  exteriorWindows: ExteriorWindowLayout;
}

/** Builds ultra-detailed Modern Hunza Villa interior (open living/dining, marble island kitchen, master suite + soaking tub, bed 2 + bath, home office, laundry + powder room) */
export function buildModernVillaInterior(
  interiorGroup: THREE.Group,
  bodyW: number,
  bodyD: number,
  wallT: number,
  wallH: number
): BuiltModernVillaInterior {
  const p = getInteriorPalette();
  const vp = getVillaPalette();
  const innerW = bodyW - wallT * 2;
  const innerD = bodyD - wallT * 2;
  const halfW = innerW * 0.5; // 8.26
  const halfD = innerD * 0.5; // 6.26
  const flY = 0.08;
  const partH = wallH - 0.12;

  bx(interiorGroup, innerW + 0.08, flY, innerD + 0.08, 0, flY * 0.5, 0, p.plank);
  bx(interiorGroup, innerW, 0.12, 0.04, 0, flY + 0.06, -halfD + 0.02, p.baseboard);
  bx(interiorGroup, 0.04, 0.12, innerD, -halfW + 0.02, flY + 0.06, 0, p.baseboard);
  bx(interiorGroup, 0.04, 0.12, innerD, halfW - 0.02, flY + 0.06, 0, p.baseboard);

  const sleepLocalSlots: LocalSleepSlot[] = [];
  const seatLocalSlots: LocalSeatSlot[] = [];
  const standLocalSlots: LocalStandSlot[] = [];
  const solidBoxes: SolidBox2D[] = [];
  const doors: LocalDoorRecord[] = [];
  const bedLocalSlots: Array<[number, number]> = [];
  const bathroomLocalSlots: Array<[number, number]> = [];
  const exteriorWindows: ExteriorWindowLayout = { back: [], left: [], right: [] };

  const addBox = (cx: number, cz: number, w: number, d: number, label?: string) => {
    solidBoxes.push({ minX: cx - w * 0.5, maxX: cx + w * 0.5, minZ: cz - d * 0.5, maxZ: cz + d * 0.5, label });
  };
  const addPartWall = (x1: number, z1: number, x2: number, z2: number, dList: Array<number | { offset: number; swingDir?: 1 | -1 }> = []) => {
    buildWallWithDoorOpening(interiorGroup, x1, z1, x2, z2, flY, partH, p, dList, solidBoxes, doors);
  };
  const addExtWin = (wall: 'back' | 'left' | 'right', coord: number, w: number, h: number, sillY = 0.35, frosted = false) => {
    exteriorWindows[wall].push({ offset: coord + (wall === 'back' ? bodyW : bodyD) * 0.5, w, h, sillY, frosted });
  };
  const addBedSlots = (bx0: number, bz0: number, rotY: number) => {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const toBL = (lx: number, lz: number): [number, number] => [bx0 + lx * c + lz * s, bz0 - lx * s + lz * c];
    for (const side of [-0.4, 0.4]) {
      const [px, pz] = toBL(side, -0.66);
      const [fx, fz] = toBL(side, 0.86);
      const [cx, cz] = toBL(side, 0.1);
      const [ax, az] = toBL(side < 0 ? -1.18 : 1.18, 0.28);
      sleepLocalSlots.push({ x: cx, z: cz, pillowX: px, pillowZ: pz, footX: fx, footZ: fz, approachX: ax, approachZ: az, bedTopY: flY + 0.52, rotY });
    }
    addBox(bx0, bz0, Math.abs(c) > 0.5 ? 1.56 : 2.02, Math.abs(c) > 0.5 ? 2.02 : 1.56, 'bed');
  };

  // Perimeter wall solidBoxes leaving 1.6m double main entrance open (x = -0.8..+0.8 at z = +halfD)
  addBox(0, -halfD - wallT * 0.5, bodyW, wallT, 'extBack');
  addBox(-halfW - wallT * 0.5, 0, wallT, bodyD, 'extLeft');
  addBox(halfW + wallT * 0.5, 0, wallT, bodyD, 'extRight');
  addBox((-halfW - 0.8) * 0.5, halfD + wallT * 0.5, halfW - 0.8, wallT, 'extFrontL');
  addBox((0.8 + halfW) * 0.5, halfD + wallT * 0.5, halfW - 0.8, wallT, 'extFrontR');

  // Interior partition walls (every room has a real 3-piece doorway cutout + hinged door!)
  addPartWall(-3.8, -halfD, -3.8, halfD, [
    { offset: halfD + 1.35, swingDir: -1 }, // Master bed doorway
    { offset: halfD + 3.85, swingDir: -1 }  // Home office doorway
  ]);
  addPartWall(-halfW, 2.4, -3.8, 2.4, []); // Office / Master Bed divider
  addPartWall(-halfW, -2.8, -3.8, -2.8, [{ offset: 3.3, swingDir: 1 }]); // Master Bed / En-Suite 1 doorway
  addPartWall(3.8, -halfD, 3.8, halfD, [{ offset: halfD + 0.2, swingDir: 1 }]); // Bed 2 doorway
  addPartWall(3.8, -2.8, halfW, -2.8, [{ offset: 1.2, swingDir: 1 }]); // Bed 2 / En-Suite 2 doorway
  addPartWall(1.6, -halfD, 1.6, -3.8, []); // Kitchen / Powder Room divider
  addPartWall(1.6, -3.8, 3.8, -3.8, [{ offset: 0.75, swingDir: 1 }]); // Common Powder Room doorway

  // a. Open Central Living Lounge & Dining Hall
  bx(interiorGroup, 3.4, 0.018, 2.9, -1.65, flY + 0.01, 1.55, p.rug);
  // L-shaped grey sectional sofa (4 seatSlots directly from cushions!)
  bx(interiorGroup, 2.4, 0.36, 0.84, -1.65, flY + 0.18, 3.1, vp.greyFabric, true);
  bx(interiorGroup, 2.4, 0.42, 0.16, -1.65, flY + 0.46, 3.44, vp.greyFabric);
  addBox(-1.65, 3.1, 2.44, 0.88, 'sectionalBack');
  bx(interiorGroup, 0.84, 0.36, 1.7, -0.87, flY + 0.18, 1.85, vp.greyFabric, true);
  bx(interiorGroup, 0.16, 0.42, 1.7, -0.53, flY + 0.46, 1.85, vp.greyFabric);
  addBox(-0.87, 1.85, 0.88, 1.74, 'sectionalSide');
  for (const sx of [-2.35, -1.55]) {
    seatLocalSlots.push({ x: sx, z: 3.04, approachX: sx, approachZ: 2.32, seatY: flY + 0.38, rotY: Math.PI, category: 'sofa' });
  }
  for (const sz of [1.45, 2.25]) {
    seatLocalSlots.push({ x: -0.92, z: sz, approachX: -1.65, approachZ: sz, seatY: flY + 0.38, rotY: -Math.PI / 2, category: 'sofa' });
  }
  // Glass & oak coffee table + floating walnut media console + 65" Smart TV + stone glass-front fireplace
  bx(interiorGroup, 1.15, 0.32, 0.68, -2.05, flY + 0.16, 1.75, p.walnut, true);
  bx(interiorGroup, 1.18, 0.04, 0.72, -2.05, flY + 0.34, 1.75, vp.darkGlass);
  addBox(-2.05, 1.75, 1.2, 0.72, 'coffeeTable');
  bx(interiorGroup, 0.42, 0.42, 2.2, -3.5, flY + 0.24, 1.5, p.walnut, true);
  bx(interiorGroup, 0.06, 0.92, 1.65, -3.65, flY + 1.18, 1.5, vp.blackSteel);
  bx(interiorGroup, 0.07, 0.84, 1.55, -3.62, flY + 1.18, 1.5, vp.tvGlow);
  bx(interiorGroup, 0.12, 0.09, 1.1, -3.54, flY + 0.64, 1.5, vp.blackSteel); // Soundbar
  addBox(-3.5, 1.5, 0.48, 2.25, 'mediaConsole');

  const fpX = -1.65;
  const fpZ = -1.15;
  bx(interiorGroup, 1.65, 2.2, 0.56, fpX, flY + 1.1, fpZ, p.rusticStone, true);
  bx(interiorGroup, 1.05, 0.48, 0.58, fpX, flY + 0.52, fpZ + 0.02, p.fire);
  bx(interiorGroup, 1.12, 0.54, 0.6, fpX, flY + 0.52, fpZ + 0.02, vp.darkGlass);
  addBox(fpX, fpZ, 1.7, 0.62, 'fireplace');

  // 8-seat modern walnut dining table (2.4m long, >=0.72m chair spacing, seatY = flY+0.42, top = flY+0.78)
  const dtX = 2.05;
  const dtZ = 2.45;
  bx(interiorGroup, 0.94, 0.06, 2.4, dtX, flY + 0.75, dtZ, p.walnut, true);
  for (const lz of [-0.95, 0.95]) bx(interiorGroup, 0.76, 0.72, 0.08, dtX, flY + 0.36, dtZ + lz, vp.blackSteel);
  addBox(dtX, dtZ, 0.98, 2.44, 'diningTable');
  const placeChair = (cx: number, cz: number, ry: number, px: number, pz: number) => {
    cyl(interiorGroup, 0.11, 0.018, px, flY + 0.79, pz, vp.whitePorcelain);
    const ch = new THREE.Group();
    ch.position.set(cx, flY, cz);
    ch.rotation.y = ry;
    bx(ch, 0.42, 0.05, 0.42, 0, 0.395, 0, p.carved);
    bx(ch, 0.42, 0.44, 0.05, 0, 0.62, -0.19, p.walnut);
    for (const lx of [-0.17, 0.17]) for (const lz of [-0.17, 0.17]) bx(ch, 0.04, 0.395, 0.04, lx, 0.1975, lz, vp.blackSteel);
    interiorGroup.add(ch);
    const fx = Math.sin(ry);
    const fz = Math.cos(ry);
    seatLocalSlots.push({ x: cx + fx * 0.03, z: cz + fz * 0.03, approachX: cx - fx * 0.55, approachZ: cz - fz * 0.55, seatY: flY + 0.42, rotY: ry, category: 'dining' });
  };
  for (const oz of [-0.75, 0, 0.75]) {
    placeChair(dtX - 0.71, dtZ + oz, Math.PI / 2, dtX - 0.28, dtZ + oz);
    placeChair(dtX + 0.71, dtZ + oz, -Math.PI / 2, dtX + 0.28, dtZ + oz);
  }
  placeChair(dtX, dtZ - 1.44, 0, dtX, dtZ - 0.98);
  placeChair(dtX, dtZ + 1.44, Math.PI, dtX, dtZ + 0.98);

  // b. Designer Modern Kitchen w/ Marble Tile Floor, Center Island + 3 Barstools & Full Appliances
  bx(interiorGroup, 5.4, 0.022, 4.6, -1.1, flY + 0.011, -3.95, vp.marble);
  bx(interiorGroup, 5.2, 0.86, 0.68, -1.1, flY + 0.43, -halfD + 0.36, vp.charcoalCab, true);
  bx(interiorGroup, 5.24, 0.05, 0.72, -1.1, flY + 0.885, -halfD + 0.36, vp.marble);
  bx(interiorGroup, 4.2, 0.04, 0.06, -0.7, flY + 1.38, -halfD + 0.22, vp.ledWarm); // Under-cabinet warm LED strip!
  bx(interiorGroup, 3.6, 0.62, 0.36, -0.6, flY + 1.72, -halfD + 0.2, p.walnut, true); // Upper cabinets
  addBox(-1.1, -halfD + 0.38, 5.25, 0.74, 'kitchenCounter');
  // Appliances: Smart Double Fridge + Induction + Hood + Wall Oven/Microwave Tower + Espresso + Sink
  bx(interiorGroup, 0.88, 1.88, 0.68, -3.25, flY + 0.94, -halfD + 0.38, p.steel, true);
  bx(interiorGroup, 0.28, 0.36, 0.04, -3.45, flY + 1.15, -halfD + 0.73, vp.blackSteel); // Dispenser alcove
  bx(interiorGroup, 0.68, 1.92, 0.66, 1.12, flY + 0.96, -halfD + 0.36, vp.charcoalCab, true); // Oven + MW tower
  bx(interiorGroup, 0.48, 0.38, 0.04, 1.12, flY + 0.92, -halfD + 0.7, vp.tvGlow);
  bx(interiorGroup, 0.46, 0.26, 0.04, 1.12, flY + 1.42, -halfD + 0.7, vp.screenGlow);
  bx(interiorGroup, 0.68, 0.025, 0.52, -0.75, flY + 0.92, -halfD + 0.36, p.cooktop); // 4-zone induction
  bx(interiorGroup, 0.76, 0.16, 0.54, -0.75, flY + 1.85, -halfD + 0.36, p.steel); // Chimney hood
  bx(interiorGroup, 0.28, 0.32, 0.28, 0.25, flY + 1.06, -halfD + 0.32, vp.blackSteel); // Espresso machine
  bx(interiorGroup, 0.58, 0.03, 0.4, -2.05, flY + 0.92, -halfD + 0.36, p.steel); // Sink + gooseneck
  cyl(interiorGroup, 0.018, 0.28, -2.05, flY + 1.06, -halfD + 0.18, p.steel);
  // White marble center island + 3 modern barstools
  bx(interiorGroup, 2.5, 0.86, 0.88, -1.0, flY + 0.43, -3.55, vp.charcoalCab, true);
  bx(interiorGroup, 2.6, 0.06, 0.98, -1.0, flY + 0.89, -3.55, vp.marble);
  addBox(-1.0, -3.55, 2.64, 1.02, 'kitchenIsland');
  for (const bxo of [-0.78, 0, 0.78]) {
    cyl(interiorGroup, 0.18, 0.06, -1.0 + bxo, flY + 0.6, -2.85, p.carved);
    cyl(interiorGroup, 0.03, 0.58, -1.0 + bxo, flY + 0.3, -2.85, vp.blackSteel);
    seatLocalSlots.push({ x: -1.0 + bxo, z: -2.85, approachX: -1.0 + bxo, approachZ: -2.25, seatY: flY + 0.63, rotY: Math.PI, category: 'dining' });
  }
  standLocalSlots.push({ x: -1.0, z: -4.75, rotY: Math.PI, category: 'kitchen' });
  addExtWin('back', -2.05, 1.15, 0.88, 1.32);

  // c. Master Bedroom Suite + Glass-Front Illuminated Walk-In Wardrobe + Luxury En-Suite 1 w/ Soaking Tub
  buildBed(interiorGroup, -7.05, flY, -0.35, Math.PI / 2, p.duvetCrimson, true, p);
  addBedSlots(-7.05, -0.35, Math.PI / 2);
  bedLocalSlots.push([-7.05, -0.35]);
  // Illuminated glass-front walk-in wardrobe w/ colorful hanging clothes
  bx(interiorGroup, 2.4, 2.05, 0.62, -6.15, flY + 1.025, 1.98, p.walnut, true);
  bx(interiorGroup, 2.25, 1.85, 0.04, -6.15, flY + 1.02, 1.65, vp.darkGlass);
  bx(interiorGroup, 2.2, 0.04, 0.05, -6.15, flY + 1.88, 1.86, vp.ledWarm);
  for (let ci = 0; ci < 7; ci++) {
    bx(interiorGroup, 0.14, 0.85, 0.38, -7.0 + ci * 0.28, flY + 1.25, 1.95, vp.clothesMats[ci % vp.clothesMats.length]);
  }
  addBox(-6.15, 1.98, 2.45, 0.66, 'walkInWardrobe');
  addExtWin('left', -0.35, 1.65, 1.45, 0.45);
  const b1 = buildBathroom(interiorGroup, { x0: -halfW, z0: -halfD, x1: -3.8, z1: -2.8, floorY: flY, hasShower: true, doorWall: 'front', doorPos: -4.9, exteriorWall: 'back' }, p);
  // Add sculpted freestanding white soaking tub inside Master En-Suite 1
  bx(interiorGroup, 1.48, 0.56, 0.78, -7.25, flY + 0.28, -4.65, vp.whitePorcelain, true);
  addBox(-7.25, -4.65, 1.52, 0.82, 'soakingTub');
  bathroomLocalSlots.push(b1.slot);
  standLocalSlots.push({ x: b1.slot[0], z: b1.slot[1], rotY: 0, category: 'bathroom' });
  addExtWin('back', b1.extWindow.pos, 0.85, 0.62, 1.42, true);

  // d. Second Modern Bedroom + En-Suite Bath 2
  buildBed(interiorGroup, 7.05, flY, 1.2, -Math.PI / 2, p.duvetPine, true, p);
  addBedSlots(7.05, 1.2, -Math.PI / 2);
  bedLocalSlots.push([7.05, 1.2]);
  bx(interiorGroup, 1.45, 1.95, 0.58, 5.45, flY + 0.975, halfD - 0.36, p.walnut, true);
  addBox(5.45, halfD - 0.36, 1.5, 0.62, 'wardrobe2');
  addExtWin('right', 1.2, 1.65, 1.45, 0.45);
  const b2 = buildBathroom(interiorGroup, { x0: 3.8, z0: -halfD, x1: halfW, z1: -2.8, floorY: flY, hasShower: true, doorWall: 'front', doorPos: 5.0, exteriorWall: 'back' }, p);
  bathroomLocalSlots.push(b2.slot);
  standLocalSlots.push({ x: b2.slot[0], z: b2.slot[1], rotY: 0, category: 'bathroom' });
  addExtWin('back', b2.extWindow.pos, 0.85, 0.62, 1.42, true);

  // e. Modern Home Office / Study (L-shaped desk, dual glowing monitors, swivel chair, bookcase)
  bx(interiorGroup, 1.65, 0.74, 0.64, -6.55, flY + 0.37, 5.55, p.walnut, true);
  bx(interiorGroup, 0.62, 0.74, 1.35, -7.52, flY + 0.37, 4.9, p.walnut, true);
  addBox(-6.6, 5.55, 1.7, 0.68, 'officeDesk1');
  addBox(-7.52, 4.9, 0.66, 1.4, 'officeDesk2');
  for (const mx of [-6.85, -6.2]) bx(interiorGroup, 0.56, 0.36, 0.04, mx, flY + 1.02, 5.65, vp.screenGlow);
  bx(interiorGroup, 0.42, 0.03, 0.16, -6.55, flY + 0.76, 5.4, vp.blackSteel);
  bx(interiorGroup, 0.48, 0.48, 0.46, -6.45, flY + 0.38, 4.65, vp.blackSteel);
  seatLocalSlots.push({ x: -6.45, z: 4.65, approachX: -5.65, approachZ: 4.45, seatY: flY + 0.44, rotY: 0, category: 'armchair' });
  bx(interiorGroup, 0.4, 2.1, 1.5, -7.95, flY + 1.05, 3.35, p.walnut, true);
  addBox(-7.95, 3.35, 0.44, 1.54, 'bookcase');
  addExtWin('left', 4.35, 1.65, 1.65, 0.28);

  // f. Laundry Utility Alcove & Common Guest Powder Room
  bx(interiorGroup, 0.68, 0.86, 0.68, 2.15, flY + 0.43, -2.95, vp.whitePorcelain, true); // Washer
  cyl(interiorGroup, 0.22, 0.06, 1.81, flY + 0.46, -2.95, vp.blackSteel);
  bx(interiorGroup, 0.68, 0.86, 0.68, 2.15, flY + 0.43, -2.15, vp.whitePorcelain, true); // Dryer
  cyl(interiorGroup, 0.22, 0.06, 1.81, flY + 0.46, -2.15, vp.blackSteel);
  bx(interiorGroup, 0.36, 0.05, 1.45, 1.95, flY + 1.42, -2.55, p.walnut); // Overhead detergent shelf
  addBox(2.15, -2.55, 0.72, 1.55, 'laundry');
  const b3 = buildBathroom(interiorGroup, { x0: 1.6, z0: -halfD, x1: 3.8, z1: -3.8, floorY: flY, hasShower: false, doorWall: 'front', doorPos: 2.35, exteriorWall: 'back' }, p);
  bathroomLocalSlots.push(b3.slot);
  addExtWin('back', b3.extWindow.pos, 0.68, 0.54, 1.46, true);

  return {
    fireplaceLocalX: fpX,
    fireplaceLocalZ: fpZ,
    kitchenFridgeLocal: [-3.25, -halfD + 1.15],
    kitchenPrepLocal: [-1.0, -4.65],
    kitchenStoveLocal: [-0.75, -halfD + 1.15],
    kitchenSinkLocal: [-2.05, -halfD + 1.15],
    studyLocal: [-6.45, 4.65],
    bedLocalSlots,
    bathroomLocalSlots,
    sleepLocalSlots,
    seatLocalSlots,
    standLocalSlots,
    solidBoxes,
    doors,
    exteriorWindows
  };
}

/** Populates exterior facade (stone base, louver slats, floor-to-ceiling windows, walnut double entrance, EV carport, pergola firepit & flat solar roof) */
export function buildModernVillaShell(
  foundationGroup: THREE.Group,
  yardGroup: THREE.Group,
  roofGroup: THREE.Group,
  backWallsGroup: THREE.Group,
  frontWallsGroup: THREE.Group,
  exteriorWindows: ExteriorWindowLayout,
  nightGlowGroup: THREE.Group,
  seatLocalOut: LocalSeatSlot[],
  solidBoxes: SolidBox2D[],
  doors: LocalDoorRecord[],
  plotW: number,
  plotD: number,
  bodyW: number,
  bodyD: number,
  bxOff: number,
  bzOff: number,
  wallH: number,
  wallT: number,
  floorY: number,
  stoneMat: THREE.Material,
  paverMat: THREE.Material,
  lawnMat: THREE.Material,
  glassMat: THREE.Material,
  lanternMat: THREE.Material,
  glowPoolMat: THREE.Material,
  haloMat: THREE.Material
): { roofFadeMaterials: THREE.MeshStandardMaterial[]; parkingLocalSlots: Array<[number, number]>; firepitLocal: [number, number] } {
  const ip: InteriorPalette = getInteriorPalette();
  const vp = getVillaPalette();

  // 1. Stone Foundation Plinth + Raised Body + Pergola Patio Slab
  bx(foundationGroup, plotW, 3.5, plotD, 0, -1.75, 0, stoneMat, true);
  bx(foundationGroup, bodyW + 0.34, floorY + 0.4, bodyD + 0.34, bxOff, floorY * 0.5 - 0.2, bzOff, stoneMat, true);
  bx(yardGroup, plotW - 0.3, 0.08, plotD - 0.3, 0, 0.04, 0, paverMat);

  // Front Courtyard Lawn, Planters & Illuminated Gate Piers
  bx(yardGroup, 9.5, 0.1, 3.8, 0.5, 0.08, 6.2, lawnMat);
  bx(yardGroup, 0.34, 0.62, plotD - 0.4, -plotW * 0.5 + 0.2, 0.31, 0, stoneMat, true);
  bx(yardGroup, 0.34, 0.62, plotD - 0.4, plotW * 0.5 - 0.2, 0.31, 0, stoneMat, true);
  bx(yardGroup, plotW - 0.4, 0.62, 0.34, 0, 0.31, -plotD * 0.5 + 0.2, stoneMat, true);
  for (const gx of [bxOff - 1.25, bxOff + 1.25]) {
    bx(yardGroup, 0.54, 1.25, 0.54, gx, 0.625, plotD * 0.5 - 0.22, stoneMat, true);
    bx(yardGroup, 0.2, 0.28, 0.2, gx, 1.4, plotD * 0.5 - 0.22, lanternMat);
  }
  bx(yardGroup, 1.9, 0.95, 0.08, bxOff, 0.52, plotD * 0.5 - 0.22, vp.louverTimber); // Dark slatted entry gate

  // 2. Left Wing Cantilevered Double EV Carport (x = -11.6..-5.6, z = +3.2..+8.4)
  const cpX = -8.6;
  const cpZ = 5.8;
  bx(yardGroup, 6.0, 0.12, 5.2, cpX, 0.06, cpZ, paverMat);
  for (const sx of [-2.75, 2.75]) {
    bx(yardGroup, 0.22, 2.65, 0.22, cpX + sx, 1.38, cpZ - 2.35, vp.blackSteel, true);
  }
  bx(yardGroup, 6.3, 0.18, 5.5, cpX, 2.78, cpZ, vp.blackSteel, true);
  bx(yardGroup, 5.9, 0.08, 5.1, cpX, 2.66, cpZ, vp.louverTimber); // Warm timber ceiling underside
  // Wall-mounted EV Charger unit w/ glowing green status LED & coiled cable
  bx(yardGroup, 0.34, 0.68, 0.22, cpX + 2.55, 1.35, cpZ - 2.2, vp.whitePorcelain, true);
  bx(yardGroup, 0.22, 0.14, 0.24, cpX + 2.55, 1.48, cpZ - 2.18, vp.evGreen);
  cyl(yardGroup, 0.12, 0.06, cpX + 2.55, 1.05, cpZ - 2.12, vp.blackSteel);
  const parkingLocalSlots: Array<[number, number]> = [[cpX - 1.3, cpZ], [cpX + 1.3, cpZ]];

  // 3. Right Wing Outdoor Firepit Pergola Terrace (x = +6.6..+11.6, z = +3.6..+8.2)
  const pgX = 9.1;
  const pgZ = 5.9;
  bx(yardGroup, 5.0, 0.26, 4.6, pgX, 0.13, pgZ, stoneMat);
  for (const px of [-2.3, 2.3]) for (const pz of [-2.1, 2.1]) bx(yardGroup, 0.16, 2.5, 0.16, pgX + px, 1.5, pgZ + pz, vp.blackSteel, true);
  for (let sl = -5; sl <= 5; sl++) bx(yardGroup, 5.0, 0.09, 0.1, pgX, 2.78, pgZ + sl * 0.4, vp.louverTimber, true);
  // Outdoor L-shaped grey lounge sofa + low stone firepit table (+ solidBoxes so NPCs walk cleanly around them!)
  bx(yardGroup, 2.6, 0.36, 0.78, pgX, 0.44, pgZ - 1.45, vp.greyFabric, true);
  bx(yardGroup, 0.78, 0.36, 1.95, pgX + 1.45, 0.44, pgZ - 0.15, vp.greyFabric, true);
  bx(yardGroup, 1.15, 0.32, 0.95, pgX - 0.15, 0.42, pgZ + 0.15, stoneMat, true);
  bx(yardGroup, 0.56, 0.14, 0.46, pgX - 0.15, 0.59, pgZ + 0.15, vp.fireEmber);
  solidBoxes.push(
    { minX: pgX - 1.32 - bxOff, maxX: pgX + 1.32 - bxOff, minZ: pgZ - 1.86 - bzOff, maxZ: pgZ - 1.04 - bzOff, label: 'pergolaSofa1' },
    { minX: pgX + 1.04 - bxOff, maxX: pgX + 1.86 - bxOff, minZ: pgZ - 1.15 - bzOff, maxZ: pgZ + 0.85 - bzOff, label: 'pergolaSofa2' },
    { minX: pgX - 0.75 - bxOff, maxX: pgX + 0.45 - bxOff, minZ: pgZ - 0.35 - bzOff, maxZ: pgZ + 0.65 - bzOff, label: 'pergolaFirepit' }
  );
  seatLocalOut.push(
    { x: pgX - 0.55 - bxOff, z: pgZ - 1.4 - bzOff, approachX: pgX - 0.55 - bxOff, approachZ: pgZ - 0.65 - bzOff, seatY: 0.62 - floorY, rotY: 0, category: 'sofa' },
    { x: pgX + 0.55 - bxOff, z: pgZ - 1.4 - bzOff, approachX: pgX + 0.55 - bxOff, approachZ: pgZ - 0.65 - bzOff, seatY: 0.62 - floorY, rotY: 0, category: 'sofa' }
  );

  // 4. Exterior Two-Tone Back & Side Walls + Louver Timber Accents + Front Walnut Double Doors!
  backWallsGroup.position.set(bxOff, floorY, bzOff);
  buildWallWithWindow(backWallsGroup, -bodyW * 0.5, -bodyD * 0.5 + wallT * 0.5, bodyW * 0.5, -bodyD * 0.5 + wallT * 0.5, wallH, wallT, vp.plaster, vp.blackSteel, vp.louverTimber, ip, exteriorWindows.back, glassMat, -1);
  buildWallWithWindow(backWallsGroup, -bodyW * 0.5 + wallT * 0.5, -bodyD * 0.5, -bodyW * 0.5 + wallT * 0.5, bodyD * 0.5, wallH, wallT, vp.plaster, vp.blackSteel, vp.louverTimber, ip, exteriorWindows.left, glassMat, -1);
  buildWallWithWindow(backWallsGroup, bodyW * 0.5 - wallT * 0.5, -bodyD * 0.5, bodyW * 0.5 - wallT * 0.5, bodyD * 0.5, wallH, wallT, vp.plaster, vp.blackSteel, vp.louverTimber, ip, exteriorWindows.right, glassMat, 1);
  // Lower mountain stone band wrapping base + vertical timber louvers at corners
  bx(backWallsGroup, bodyW + 0.08, 0.72, 0.06, 0, 0.36, -bodyD * 0.5 - 0.02, stoneMat);
  for (const sx of [-bodyW * 0.5, bodyW * 0.5]) {
    bx(backWallsGroup, 0.06, 0.72, bodyD + 0.08, sx, 0.36, 0, stoneMat);
    for (const cz of [-bodyD * 0.5 + 0.3, bodyD * 0.5 - 0.3]) bx(backWallsGroup, 0.28, wallH, 0.48, sx, wallH * 0.5, cz, vp.louverTimber);
  }

  frontWallsGroup.position.set(bxOff, floorY, bzOff);
  const fZ = bodyD * 0.5 - wallT * 0.5;
  const doorW = 1.6;
  const sideW = (bodyW - doorW) * 0.5;
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -bodyW * 0.5 : doorW * 0.5;
    const x1 = side < 0 ? -doorW * 0.5 : bodyW * 0.5;
    buildWallWithWindow(frontWallsGroup, x0, fZ, x1, fZ, wallH, wallT, vp.plaster, vp.blackSteel, vp.louverTimber, ip, [{ offset: sideW * 0.5, w: 3.4, h: 2.15, sillY: 0.24 }], glassMat, 1);
    bx(frontWallsGroup, 0.14, 0.36, 0.14, side * (doorW * 0.5 + 0.35), 1.85, bodyD * 0.5 + 0.08, vp.ledWarm); // Architectural sconce
  }
  bx(frontWallsGroup, doorW + 0.2, wallH - 2.35, wallT, 0, wallH - (wallH - 2.35) * 0.5, fZ, vp.plaster);
  const frontLeaves: DoorLeaf[] = [];
  for (const ls of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(ls * (doorW * 0.5 - 0.02), 0.02, fZ);
    const dir = -ls;
    bx(pivot, doorW * 0.48, 2.28, 0.1, dir * doorW * 0.24, 1.14, 0, ip.walnut, true);
    bx(pivot, doorW * 0.24, 1.75, 0.12, dir * doorW * 0.24, 1.18, 0, glassMat);
    frontWallsGroup.add(pivot);
    frontLeaves.push({ pivot, closedAngle: 0, openAngle: ls < 0 ? 1.48 : -1.48 });
  }
  doors.push({ localX: 0, localZ: fZ, leaves: frontLeaves });

  // 5. Flat Modern Parapet Roof + 2 Angled Solar Arrays + Skylight + Water Tank + HVAC (roofGroup)
  roofGroup.position.set(bxOff, floorY + wallH, bzOff);
  const rGravel = vp.gravel.clone();
  const rStone = (stoneMat as THREE.MeshStandardMaterial).clone();
  const rSolar = vp.solar.clone();
  const rGlass = vp.darkGlass.clone();
  const rSteel = vp.galvSteel.clone();
  const rTank = vp.whiteTank.clone();
  const roofFadeMaterials = [rGravel, rStone, rSolar, rGlass, rSteel, rTank];

  bx(roofGroup, bodyW + 0.4, 0.26, bodyD + 0.4, 0, 0.13, 0, rGravel, true);
  bx(roofGroup, bodyW + 0.5, 0.45, 0.3, 0, 0.48, -bodyD * 0.5, rStone, true);
  bx(roofGroup, bodyW + 0.5, 0.45, 0.3, 0, 0.48, bodyD * 0.5, rStone, true);
  bx(roofGroup, 0.3, 0.45, bodyD + 0.5, -bodyW * 0.5, 0.48, 0, rStone, true);
  bx(roofGroup, 0.3, 0.45, bodyD + 0.5, bodyW * 0.5, 0.48, 0, rStone, true);

  for (const rz of [-2.4, 2.2]) {
    for (let pi = 0; pi < 5; pi++) {
      const px = -5.6 + pi * 2.05;
      bx(roofGroup, 0.08, 0.52, 0.08, px, 0.48, rz - 0.55, rSteel);
      const pnl = bx(roofGroup, 1.65, 0.06, 2.25, px, 0.84, rz, rSolar, true);
      pnl.rotation.x = 0.42;
    }
  }
  // Central modern pitched glass skylight over living hall
  bx(roofGroup, 2.4, 0.32, 2.2, -1.0, 0.42, 0.6, rSteel, true);
  const skyCone = new THREE.Mesh(U_CONE4, rGlass);
  skyCone.rotation.y = Math.PI / 4;
  skyCone.scale.set(1.65, 0.65, 1.55);
  skyCone.position.set(-1.0, 0.88, 0.6);
  roofGroup.add(skyCone);
  cyl(roofGroup, 0.72, 1.35, 6.2, 0.94, -4.2, rTank);
  bx(roofGroup, 1.4, 0.88, 1.05, 6.2, 0.7, 2.4, rSteel, true);

  // Nighttime exterior additive light pools
  for (const [gx, gz, sc] of [[bxOff, bzOff + bodyD * 0.5 + 1.2, 4.8], [pgX, pgZ, 4.2], [cpX + 2.55, cpZ - 2.0, 2.4]] as const) {
    const gp = new THREE.Mesh(U_PLANE, glowPoolMat);
    gp.rotation.x = -Math.PI / 2;
    gp.scale.set(sc, sc, 1);
    gp.position.set(gx, 0.22, gz);
    nightGlowGroup.add(gp);
    const hl = new THREE.Mesh(U_SPH, haloMat);
    hl.scale.setScalar(0.45);
    hl.position.set(gx, 1.65, gz);
    nightGlowGroup.add(hl);
  }

  return { roofFadeMaterials, parkingLocalSlots, firepitLocal: [pgX, pgZ] };
}
