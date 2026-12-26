import * as THREE from 'three';
import { HouseTierSpec } from './hunzaHousing';
import { DoorLeaf, SolidBox2D } from './navAndDoors';

export interface LocalDoorRecord {
  localX: number;
  localZ: number;
  leaves: DoorLeaf[];
}

export interface LocalSleepSlot {
  x: number;
  z: number;
  pillowX: number;
  pillowZ: number;
  footX: number;
  footZ: number;
  approachX: number;
  approachZ: number;
  bedTopY: number;
  rotY: number;
}

export interface LocalSeatSlot {
  x: number;
  z: number;
  approachX: number;
  approachZ: number;
  seatY: number;
  rotY: number;
  category: 'dining' | 'sofa' | 'armchair' | 'hujra' | 'dastarkhwan' | 'veranda';
}

export interface LocalStandSlot {
  x: number;
  z: number;
  rotY: number;
  category: 'kitchen' | 'sink' | 'bathroom' | 'yard' | 'veranda';
}

// --- Shared Unit Geometries (created once) ---
const U_BOX = new THREE.BoxGeometry(1, 1, 1);
const U_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const U_CONE = new THREE.ConeGeometry(0.5, 1, 12);
const U_SPH = new THREE.SphereGeometry(0.5, 10, 8);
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

export interface InteriorPalette {
  plank: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  partitionPlaster: THREE.MeshStandardMaterial;
  baseboard: THREE.MeshStandardMaterial;
  timberCap: THREE.MeshStandardMaterial;
  walnut: THREE.MeshStandardMaterial;
  deodar: THREE.MeshStandardMaterial;
  carved: THREE.MeshStandardMaterial;
  catorWood: THREE.MeshStandardMaterial;
  rusticStone: THREE.MeshStandardMaterial;
  slateHearth: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  fire: THREE.MeshStandardMaterial;
  rug: THREE.MeshStandardMaterial;
  runnerRug: THREE.MeshStandardMaterial;
  fringe: THREE.MeshStandardMaterial;
  linen: THREE.MeshStandardMaterial;
  mattress: THREE.MeshStandardMaterial;
  duvetCrimson: THREE.MeshStandardMaterial;
  duvetPine: THREE.MeshStandardMaterial;
  pillowGold: THREE.MeshStandardMaterial;
  pillowCrimson: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  counter: THREE.MeshStandardMaterial;
  backsplash: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  cooktop: THREE.MeshStandardMaterial;
  tvScreen: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  fridge: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  ceramicBowl: THREE.MeshStandardMaterial;
  lampShade: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  bathTile: THREE.MeshStandardMaterial;
  wetDado: THREE.MeshStandardMaterial;
  porcelain: THREE.MeshStandardMaterial;
  showerGlass: THREE.MeshStandardMaterial;
  mirror: THREE.MeshStandardMaterial;
  frostedGlass: THREE.MeshStandardMaterial;
  vanityGlow: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  towelSoft: THREE.MeshStandardMaterial;
  towelSage: THREE.MeshStandardMaterial;
  mountainArt: THREE.MeshStandardMaterial;
  shadow: THREE.MeshBasicMaterial;
}

let cachedPalette: InteriorPalette | null = null;

export function getInteriorPalette(): InteriorPalette {
  if (cachedPalette) return cachedPalette;

  const plankTex = makeTex(256, 256, (ctx) => {
    ctx.fillStyle = '#9E6F43';
    ctx.fillRect(0, 0, 256, 256);
    const rh = 32;
    for (let r = 0; r < 8; r++) {
      const y = r * rh;
      const sh = ((r * 19) % 5) - 2;
      ctx.fillStyle = `rgb(${158 + sh * 4},${111 + sh * 3},${67 + sh * 2})`;
      ctx.fillRect(0, y, 256, rh - 1);
      ctx.fillStyle = 'rgba(72,42,18,0.10)';
      for (let g = 0; g < 4; g++) ctx.fillRect(0, y + 4 + g * 7, 256, 1.5);
      ctx.fillStyle = 'rgba(48,26,10,0.42)';
      ctx.fillRect(0, y + rh - 1, 256, 1.2);
      ctx.fillRect(((r * 83 + 40) % 210) + 20, y, 1.4, rh);
    }
  }, 4, 4);

  const plasterTex = makeTex(128, 128, (ctx) => {
    ctx.fillStyle = '#EFE8DC';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130,115,92,0.06)' : 'rgba(255,252,245,0.08)';
      ctx.fillRect((i * 53) % 128, (i * 97) % 128, 3, 2);
    }
  }, 2, 2);

  const drawRugPattern = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#8A2626';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#EFE6D5';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#D49A3A';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.fillStyle = '#EFE6D5';
    for (let x = 28; x < w - 28; x += 20) {
      for (const y of [15, h - 15]) {
        ctx.beginPath();
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x + 5, y);
        ctx.lineTo(x, y + 4);
        ctx.lineTo(x - 5, y);
        ctx.fill();
      }
    }
    const cx = w / 2;
    const cy = h / 2;
    for (const [col, rx, ry] of [
      ['#D49A3A', 0.24, 0.28],
      ['#EFE6D5', 0.13, 0.16],
      ['#6B1A1A', 0.06, 0.08]
    ] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * ry);
      ctx.lineTo(cx + w * rx, cy);
      ctx.lineTo(cx, cy + h * ry);
      ctx.lineTo(cx - w * rx, cy);
      ctx.closePath();
      ctx.fill();
    }
  };
  const rugTex = makeTex(256, 192, (ctx) => drawRugPattern(ctx, 256, 192));
  const runnerTex = makeTex(128, 256, (ctx) => drawRugPattern(ctx, 128, 256));

  const tileTex = makeTex(128, 64, (ctx) => {
    ctx.fillStyle = '#E6E2D8';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = '#B8B1A3';
    ctx.lineWidth = 2;
    for (let y = 0; y < 64; y += 16) {
      for (let x = 0; x < 128; x += 32) {
        ctx.fillStyle = (x + y) % 48 === 0 ? '#EAE6DC' : '#DFDAD0';
        ctx.fillRect(x + 1, y + 1, 30, 14);
        ctx.strokeRect(x, y, 32, 16);
      }
    }
  }, 3, 1);

  const bathTileTex = makeTex(128, 128, (ctx) => {
    ctx.fillStyle = '#CBD3D8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#9BA5AC';
    ctx.lineWidth = 2;
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        ctx.fillStyle = (x + y) % 64 === 0 ? '#D1D9DE' : '#C6CFD5';
        ctx.fillRect(x + 1, y + 1, 30, 30);
        ctx.strokeRect(x, y, 32, 32);
      }
    }
  }, 4, 4);

  // Minimalist Karakoram mountain wall art canvas texture
  const artTex = makeTex(128, 80, (ctx) => {
    const grd = ctx.createLinearGradient(0, 0, 0, 80);
    grd.addColorStop(0, '#D9E4EC');
    grd.addColorStop(1, '#F2E7D5');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 80);
    ctx.fillStyle = '#536878';
    ctx.beginPath();
    ctx.moveTo(0, 80);
    ctx.lineTo(42, 24);
    ctx.lineTo(74, 52);
    ctx.lineTo(98, 18);
    ctx.lineTo(128, 80);
    ctx.fill();
    ctx.fillStyle = '#F5F7FA';
    ctx.beginPath();
    ctx.moveTo(42, 24);
    ctx.lineTo(54, 40);
    ctx.lineTo(31, 40);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(98, 18);
    ctx.lineTo(110, 36);
    ctx.lineTo(86, 36);
    ctx.fill();
  });

  cachedPalette = {
    plank: new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.78, metalness: 0.0 }),
    plaster: new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xf6f1e7, roughness: 0.92 }),
    partitionPlaster: new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xece5d8, roughness: 0.92 }),
    baseboard: new THREE.MeshStandardMaterial({ color: 0x5e3d26, roughness: 0.78 }),
    timberCap: new THREE.MeshStandardMaterial({ color: 0x7a5033, roughness: 0.8 }),
    walnut: new THREE.MeshStandardMaterial({ color: 0x6e472b, roughness: 0.76 }),
    deodar: new THREE.MeshStandardMaterial({ color: 0x764b2c, roughness: 0.78 }),
    carved: new THREE.MeshStandardMaterial({ color: 0x865635, roughness: 0.74 }),
    catorWood: new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.86 }),
    rusticStone: new THREE.MeshStandardMaterial({ color: 0x7f7b72, roughness: 0.94 }),
    slateHearth: new THREE.MeshStandardMaterial({ color: 0x4a4e54, roughness: 0.86, metalness: 0.08 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.6, metalness: 0.5 }),
    fire: new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7b1a, emissiveIntensity: 2.6, roughness: 0.25 }),
    rug: new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.94 }),
    runnerRug: new THREE.MeshStandardMaterial({ map: runnerTex, roughness: 0.94 }),
    fringe: new THREE.MeshStandardMaterial({ color: 0xefe6d5, roughness: 0.95 }),
    linen: new THREE.MeshStandardMaterial({ color: 0xe4ddd0, roughness: 0.88 }),
    mattress: new THREE.MeshStandardMaterial({ color: 0xf2efea, roughness: 0.86 }),
    duvetCrimson: new THREE.MeshStandardMaterial({ color: 0xc84638, roughness: 0.9 }),
    duvetPine: new THREE.MeshStandardMaterial({ color: 0x3f6a5e, roughness: 0.9 }),
    pillowGold: new THREE.MeshStandardMaterial({ color: 0xd49a3a, roughness: 0.86 }),
    pillowCrimson: new THREE.MeshStandardMaterial({ color: 0x9b2d28, roughness: 0.86 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.34, metalness: 0.72 }),
    counter: new THREE.MeshStandardMaterial({ color: 0xdcd7ce, roughness: 0.56 }),
    backsplash: new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.42 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9ea5ad, roughness: 0.26, metalness: 0.74 }),
    cooktop: new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.22, metalness: 0.35 }),
    tvScreen: new THREE.MeshStandardMaterial({ color: 0x121820, roughness: 0.12, metalness: 0.65 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xb8683a, roughness: 0.35, metalness: 0.68 }),
    fridge: new THREE.MeshStandardMaterial({ color: 0xc8ced4, roughness: 0.38, metalness: 0.28 }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0xb8613c, roughness: 0.75 }),
    ceramicBowl: new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.45 }),
    lampShade: new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffd27a, emissiveIntensity: 1.5, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfe7f7, emissive: 0xffe0a8, emissiveIntensity: 0.18, roughness: 0.14, metalness: 0.32 }),
    bathTile: new THREE.MeshStandardMaterial({ map: bathTileTex, roughness: 0.45, metalness: 0.05 }),
    wetDado: new THREE.MeshStandardMaterial({ color: 0xdce2e6, roughness: 0.42 }),
    porcelain: new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.22, metalness: 0.05 }),
    showerGlass: new THREE.MeshStandardMaterial({ color: 0xd8eef5, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.15, depthWrite: false }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xdbe9f2, roughness: 0.06, metalness: 0.9 }),
    frostedGlass: new THREE.MeshStandardMaterial({ color: 0xe2eef2, emissive: 0xc8dce6, emissiveIntensity: 0.25, roughness: 0.55 }),
    vanityGlow: new THREE.MeshStandardMaterial({ color: 0xf5fbff, emissive: 0xe8f4ff, emissiveIntensity: 1.7, roughness: 0.2 }),
    foliage: new THREE.MeshStandardMaterial({ color: 0x457540, roughness: 0.82 }),
    towelSoft: new THREE.MeshStandardMaterial({ color: 0xe8d5c8, roughness: 0.92 }),
    towelSage: new THREE.MeshStandardMaterial({ color: 0xa8c2b5, roughness: 0.92 }),
    mountainArt: new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.6 }),
    shadow: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false })
  };
  return cachedPalette;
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

function addContactShadow(parent: THREE.Object3D, w: number, d: number, x: number, floorY: number, z: number, p: InteriorPalette): void {
  const m = new THREE.Mesh(U_PLANE, p.shadow);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(w, d, 1);
  m.position.set(x, floorY + 0.005, z);
  parent.add(m);
}

/**
 * Unified Double-Sided Window Assembly:
 * Outer & inner wooden frames flush on both wall faces, visible mullions from both sides,
 * recessed reflective/night-glowing glass pane, and projecting wooden sills on BOTH sides.
 */
export function buildDoubleSidedWindow(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  rotY: number,
  w: number,
  h: number,
  wallT: number,
  p: InteriorPalette,
  glassMat?: THREE.Material,
  frosted = false
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const fDepth = wallT + 0.08;
  // Outer + inner flush timber surround framing the real wall cutout
  bx(g, w + 0.16, 0.08, fDepth, 0, h * 0.5 + 0.04, 0, p.timberCap);
  bx(g, 0.08, h, fDepth, -w * 0.5 - 0.04, 0, 0, p.timberCap);
  bx(g, 0.08, h, fDepth, w * 0.5 + 0.04, 0, 0, p.timberCap);
  // Projecting wooden window sills on BOTH exterior and interior sides
  bx(g, w + 0.24, 0.075, wallT + 0.22, 0, -h * 0.5 - 0.035, 0, p.walnut);
  // Recessed glass pane (visible cleanly from BOTH sides!) + double-sided mullions
  const paneMat = frosted ? p.frostedGlass : glassMat ?? p.glass;
  bx(g, w, h, 0.035, 0, 0, 0, paneMat);
  bx(g, 0.05, h, 0.09, 0, 0, 0, p.timberCap);
  bx(g, w, 0.05, 0.09, 0, 0, 0, p.timberCap);
  parent.add(g);
}

export interface WallWindowSpec {
  /** Distance along the wall from (x1, z1) to window center */
  offset: number;
  w: number;
  h: number;
  sillY?: number;
  frosted?: boolean;
}

/**
 * Shared Exterior Wall Builder with Real Rectangular Window Cutouts:
 * Splits the wall cleanly into left/right/sill/header segments around every window and inserts
 * one unified double-sided window assembly with zero solid wall blocking the glass!
 */
export function buildWallWithWindow(
  parent: THREE.Object3D,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  wallH: number,
  wallT: number,
  wallMat: THREE.Material,
  capMat: THREE.Material,
  beamMat: THREE.Material,
  p: InteriorPalette,
  windows: WallWindowSpec[],
  glassMat?: THREE.Material,
  beamSideSign: 1 | -1 = 1
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.1) return;
  const ang = Math.atan2(dx, dz);
  const g = new THREE.Group();
  g.position.set(x1, 0, z1);
  g.rotation.y = ang;

  const solidH = wallH - 0.1;
  const sorted = [...windows]
    .filter((w) => w.offset - w.w * 0.5 > 0.25 && w.offset + w.w * 0.5 < len - 0.25)
    .sort((a, b) => a.offset - b.offset);

  const addFullSpan = (s0: number, s1: number) => {
    const sl = s1 - s0;
    if (sl < 0.04) return;
    bx(g, wallT, solidH, sl, 0, solidH * 0.5, (s0 + s1) * 0.5, wallMat, true);
  };

  let cursor = 0;
  for (const win of sorted) {
    const w0 = win.offset - win.w * 0.5;
    const w1 = win.offset + win.w * 0.5;
    if (w0 < cursor) continue;
    addFullSpan(cursor, w0);

    const sillY = win.sillY ?? 1.02;
    const topY = Math.min(solidH - 0.12, sillY + win.h);
    const actualH = topY - sillY;
    const mid = (w0 + w1) * 0.5;

    // Sill wall below window + header wall above window (real cutout between them!)
    if (sillY > 0.04) bx(g, wallT, sillY, w1 - w0, 0, sillY * 0.5, mid, wallMat, true);
    if (solidH - topY > 0.04) bx(g, wallT, solidH - topY, w1 - w0, 0, topY + (solidH - topY) * 0.5, mid, wallMat, true);

    // Unified double-sided window assembly aligned perpendicular to wall normal
    buildDoubleSidedWindow(g, 0, sillY + actualH * 0.5, mid, Math.PI / 2, win.w, actualH, wallT, p, glassMat, win.frosted);
    cursor = w1;
  }
  addFullSpan(cursor, len);

  // Continuous timber wall cap along top + horizontal exterior cator timber beams (skipping window glass band)
  bx(g, wallT + 0.04, 0.1, len + 0.04, 0, wallH - 0.05, len * 0.5, capMat);
  for (const by of [0.82, wallH - 0.12]) {
    bx(g, 0.09, 0.14, len + 0.06, beamSideSign * (wallT * 0.5 + 0.02), by, len * 0.5, beamMat);
  }
  parent.add(g);
}

export interface DoorOpeningSpec {
  offset: number;
  width?: number;
  height?: number;
  /** Which side of the wall the door opens toward (+1 or -1 in wall local X) */
  swingDir?: 1 | -1;
  /** Hinge at start ('start') or end ('end') of doorway opening */
  hingeSide?: 'start' | 'end';
}

/**
 * Shared 3-Piece Real Doorway Cutout Wall Builder (left segment, right segment, top header lintel):
 * Used by all interior partitions so every doorway is a real pass-through opening from BOTH sides.
 */
export function buildWallWithDoorOpening(
  parent: THREE.Object3D,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  floorY: number,
  wallH: number,
  p: InteriorPalette,
  doors: Array<number | DoorOpeningSpec> = [],
  solidOut?: SolidBox2D[],
  doorOut?: LocalDoorRecord[]
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.1) return;
  const ang = Math.atan2(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const g = new THREE.Group();
  g.position.set(x1, floorY, z1);
  g.rotation.y = ang;
  const wallT = 0.14;

  const specs: DoorOpeningSpec[] = doors
    .map((d) => (typeof d === 'number' ? { offset: d } : d))
    .sort((a, b) => a.offset - b.offset);

  let cursor = 0;
  const addSolidSpan = (s0: number, s1: number) => {
    const sl = s1 - s0;
    if (sl < 0.06) return;
    const mid = (s0 + s1) * 0.5;
    bx(g, wallT, wallH - 0.1, sl, 0, (wallH - 0.1) * 0.5, mid, p.partitionPlaster);
    bx(g, 0.04, 0.14, sl, wallT * 0.5 + 0.015, 0.07, mid, p.baseboard);
    bx(g, 0.04, 0.14, sl, -wallT * 0.5 - 0.015, 0.07, mid, p.baseboard);
    if (solidOut) {
      const ax = x1 + ux * s0;
      const az = z1 + uz * s0;
      const bx2 = x1 + ux * s1;
      const bz2 = z1 + uz * s1;
      solidOut.push({
        minX: Math.min(ax, bx2) - wallT * 0.5,
        maxX: Math.max(ax, bx2) + wallT * 0.5,
        minZ: Math.min(az, bz2) - wallT * 0.5,
        maxZ: Math.max(az, bz2) + wallT * 0.5,
        label: 'wall'
      });
    }
  };

  for (const ds of specs) {
    const doorW = ds.width ?? 0.95;
    const doorH = Math.min(ds.height ?? 2.1, wallH - 0.18);
    const d0 = Math.max(0.08, ds.offset - doorW * 0.5);
    const d1 = Math.min(len - 0.08, ds.offset + doorW * 0.5);
    if (d0 < cursor) continue;
    addSolidSpan(cursor, d0);

    // 3rd piece: Top header lintel spanning above doorHeight to wall top
    const headH = wallH - 0.1 - doorH;
    if (headH > 0.04) {
      bx(g, wallT, headH, d1 - d0, 0, doorH + headH * 0.5, (d0 + d1) * 0.5, p.partitionPlaster);
    }
    // Timber jambs, header trim & wooden threshold strip
    bx(g, wallT + 0.05, doorH, 0.06, 0, doorH * 0.5, d0 + 0.03, p.walnut);
    bx(g, wallT + 0.05, doorH, 0.06, 0, doorH * 0.5, d1 - 0.03, p.walnut);
    bx(g, wallT + 0.05, 0.07, d1 - d0, 0, doorH - 0.02, (d0 + d1) * 0.5, p.walnut);
    bx(g, wallT + 0.06, 0.022, d1 - d0, 0, 0.011, (d0 + d1) * 0.5, p.baseboard);

    // Movable paneled wooden door hinged strictly at its side jamb (0 closed -> +-1.48 rad open!)
    const leafW = d1 - d0 - 0.12;
    const swingDir = ds.swingDir ?? 1;
    const fromEnd = ds.hingeSide === 'end';
    const doorPivot = new THREE.Group();
    doorPivot.position.set(0, 0.02, fromEnd ? d1 - 0.06 : d0 + 0.06);
    doorPivot.rotation.y = 0; // Starts cleanly closed; opens dynamically on NPC proximity!
    const dirZ = fromEnd ? -1 : 1;
    bx(doorPivot, 0.045, doorH - 0.06, leafW, 0, (doorH - 0.06) * 0.5, dirZ * leafW * 0.5, p.deodar);
    bx(doorPivot, 0.055, 0.65, leafW * 0.68, 0, 0.55, dirZ * leafW * 0.5, p.carved);
    bx(doorPivot, 0.055, 0.72, leafW * 0.68, 0, 1.42, dirZ * leafW * 0.5, p.carved);
    bx(doorPivot, 0.11, 0.04, 0.08, 0, 0.98, dirZ * (leafW - 0.11), p.brass);
    g.add(doorPivot);
    if (doorOut) {
      const mid = (d0 + d1) * 0.5;
      doorOut.push({
        localX: x1 + ux * mid,
        localZ: z1 + uz * mid,
        leaves: [{ pivot: doorPivot, closedAngle: 0, openAngle: (fromEnd ? -1 : 1) * swingDir * 1.48 }]
      });
    }
    cursor = d1;
  }
  addSolidSpan(cursor, len);
  bx(g, wallT + 0.04, 0.1, len, 0, wallH - 0.05, len * 0.5, p.timberCap);
  parent.add(g);
}

// --- Reusable Furniture & Decor Helpers ---
let activeSolidOut: SolidBox2D[] | null = null;

function pushActiveBox(cx: number, cz: number, w: number, d: number, label: string): void {
  if (!activeSolidOut) return;
  activeSolidOut.push({ minX: cx - w * 0.5, maxX: cx + w * 0.5, minZ: cz - d * 0.5, maxZ: cz + d * 0.5, label });
}

function buildPottedPlant(parent: THREE.Object3D, x: number, floorY: number, z: number, scale: number, p: InteriorPalette): void {
  if (scale >= 0.5 && parent.name === 'interiorRoot') pushActiveBox(x, z, 0.56, 0.56, 'pottedPlant');
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.scale.setScalar(scale);
  cyl(g, 0.16, 0.28, 0, 0.14, 0, p.terracotta);
  cyl(g, 0.18, 0.05, 0, 0.29, 0, p.terracotta);
  for (const [ox, oy, oz, r] of [
    [0, 0.52, 0, 0.22],
    [-0.14, 0.45, 0.1, 0.16],
    [0.14, 0.48, -0.08, 0.17],
    [0.04, 0.68, 0.04, 0.15]
  ]) {
    const lf = new THREE.Mesh(U_SPH, p.foliage);
    lf.scale.setScalar(r * 2);
    lf.position.set(ox, oy, oz);
    g.add(lf);
  }
  parent.add(g);
}

function buildFloorLamp(parent: THREE.Object3D, x: number, floorY: number, z: number, p: InteriorPalette): void {
  pushActiveBox(x, z, 0.5, 0.5, 'floorLamp');
  cyl(parent, 0.16, 0.04, x, floorY + 0.02, z, p.walnut);
  cyl(parent, 0.018, 1.42, x, floorY + 0.74, z, p.brass);
  const sh = new THREE.Mesh(U_CONE, p.lampShade);
  sh.scale.set(0.38, 0.28, 0.38);
  sh.position.set(x, floorY + 1.52, z);
  parent.add(sh);
}

function buildWallArt(parent: THREE.Object3D, x: number, y: number, z: number, rotY: number, w: number, h: number, p: InteriorPalette): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  bx(g, w + 0.08, h + 0.08, 0.035, 0, 0, 0, p.walnut);
  bx(g, w, h, 0.042, 0, 0, 0.005, p.mountainArt);
  parent.add(g);
}

function buildArmchair(parent: THREE.Object3D, x: number, floorY: number, z: number, rotY: number, p: InteriorPalette): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = rotY;
  addContactShadow(g, 0.84, 0.82, 0, 0, 0, p);
  for (const lx of [-0.32, 0.32]) {
    for (const lz of [-0.3, 0.3]) bx(g, 0.055, 0.14, 0.055, lx, 0.07, lz, p.walnut);
  }
  bx(g, 0.76, 0.14, 0.74, 0, 0.2, 0, p.walnut, true);
  bx(g, 0.09, 0.4, 0.74, -0.34, 0.38, 0, p.walnut);
  bx(g, 0.09, 0.4, 0.74, 0.34, 0.38, 0, p.walnut);
  bx(g, 0.58, 0.15, 0.62, 0, 0.34, 0.04, p.linen);
  const back = bx(g, 0.58, 0.42, 0.13, 0, 0.56, -0.24, p.linen);
  back.rotation.x = -0.15;
  bx(g, 0.24, 0.22, 0.09, 0, 0.5, -0.1, p.pillowCrimson);
  parent.add(g);
}

function buildTvConsole(parent: THREE.Object3D, x: number, floorY: number, z: number, rotY: number, p: InteriorPalette): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = rotY;
  const w = 1.65;
  addContactShadow(g, w + 0.08, 0.48, 0, 0, 0, p);
  bx(g, w, 0.46, 0.42, 0, 0.26, 0, p.walnut, true);
  bx(g, 0.48, 0.36, 0.03, -0.52, 0.26, 0.215, p.carved);
  bx(g, 0.48, 0.36, 0.03, 0.52, 0.26, 0.215, p.carved);
  // Modern flat-screen TV (stand + dark bevel frame + glossy screen)
  bx(g, 0.36, 0.04, 0.18, 0, 0.51, 0, p.iron);
  bx(g, 0.08, 0.12, 0.06, 0, 0.57, -0.02, p.iron);
  bx(g, 1.24, 0.72, 0.045, 0, 0.96, -0.02, p.iron, true);
  bx(g, 1.16, 0.64, 0.052, 0, 0.96, -0.012, p.tvScreen);
  // Small stack of books beside TV
  bx(g, 0.22, 0.04, 0.16, -0.66, 0.51, 0.06, p.duvetCrimson);
  bx(g, 0.2, 0.04, 0.14, -0.66, 0.55, 0.06, p.linen);
  parent.add(g);
}

function buildBookshelf(parent: THREE.Object3D, x: number, floorY: number, z: number, rotY: number, p: InteriorPalette): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = rotY;
  const w = 0.88;
  const h = 1.68;
  addContactShadow(g, w + 0.06, 0.38, 0, 0, 0, p);
  bx(g, 0.05, h, 0.32, -w * 0.47, h * 0.5, 0, p.walnut, true);
  bx(g, 0.05, h, 0.32, w * 0.47, h * 0.5, 0, p.walnut, true);
  bx(g, w, h, 0.03, 0, h * 0.5, -0.15, p.deodar);
  for (let s = 0; s < 5; s++) {
    const sy = 0.08 + s * 0.39;
    bx(g, w, 0.04, 0.32, 0, sy, 0, p.carved);
    if (s < 4) {
      const bookMats = [p.duvetCrimson, p.duvetPine, p.pillowGold, p.linen];
      for (let b = 0; b < 5; b++) {
        bx(g, 0.06, 0.22 + (b % 2) * 0.04, 0.2, -0.28 + b * 0.09, sy + 0.14, 0, bookMats[(s + b) % 4]);
      }
      cyl(g, 0.055, 0.12, 0.26, sy + 0.08, 0.02, p.terracotta);
    }
  }
  parent.add(g);
}

function buildDiningSet(
  parent: THREE.Object3D,
  x: number,
  floorY: number,
  z: number,
  rotY: number,
  chairs: 4 | 6 | 8,
  p: InteriorPalette,
  seatOut: LocalSeatSlot[],
  solidOut: SolidBox2D[]
): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = rotY;
  const tw = chairs === 8 ? 2.5 : chairs === 6 ? 1.9 : 1.48;
  const td = 0.94;
  const cG = Math.cos(rotY);
  const sG = Math.sin(rotY);
  addContactShadow(g, tw + 0.55, td + 0.75, 0, 0, 0, p);

  // Solid deodar dining table: tabletop top = 0.78m, apron bottom = 0.72m (>0.20m clearance above seated thighs!)
  bx(g, tw, 0.06, td, 0, 0.75, 0, p.deodar, true);
  bx(g, tw - 0.16, 0.015, 0.3, 0, 0.788, 0, p.rug);
  for (const lx of [-tw * 0.43, tw * 0.43]) {
    for (const lz of [-td * 0.4, td * 0.4]) bx(g, 0.07, 0.72, 0.07, lx, 0.36, lz, p.walnut);
  }
  solidOut.push({
    minX: x - (Math.abs(cG) > 0.5 ? tw : td) * 0.5,
    maxX: x + (Math.abs(cG) > 0.5 ? tw : td) * 0.5,
    minZ: z - (Math.abs(cG) > 0.5 ? td : tw) * 0.5,
    maxZ: z + (Math.abs(cG) > 0.5 ? td : tw) * 0.5,
    label: 'diningTable'
  });

  // Single source of truth: build each chair mesh AND emit its exact seatSlot from the same local transform!
  const placeChair = (lx: number, lz: number, chairRotY: number, plateX: number, plateZ: number) => {
    cyl(g, 0.11, 0.018, plateX, 0.79, plateZ, p.ceramicBowl);
    const ch = new THREE.Group();
    ch.position.set(lx, 0, lz);
    ch.rotation.y = chairRotY;
    // Chair seat plank top strictly at y = 0.42m (0.395 center + 0.025 half-height); backrest at local -Z
    bx(ch, 0.42, 0.05, 0.42, 0, 0.395, 0, p.carved);
    bx(ch, 0.42, 0.44, 0.05, 0, 0.62, -0.19, p.walnut);
    for (const clx of [-0.17, 0.17]) {
      for (const clz of [-0.17, 0.17]) bx(ch, 0.04, 0.395, 0.04, clx, 0.1975, clz, p.walnut);
    }
    g.add(ch);

    const totalRot = rotY + chairRotY;
    const wx = x + lx * cG + lz * sG;
    const wz = z - lx * sG + lz * cG;
    const fwdX = Math.sin(totalRot);
    const fwdZ = Math.cos(totalRot);
    seatOut.push({
      x: wx + fwdX * 0.03,
      z: wz + fwdZ * 0.03,
      approachX: wx - fwdX * 0.55,
      approachZ: wz - fwdZ * 0.55,
      seatY: floorY + 0.42,
      rotY: totalRot,
      category: 'dining'
    });
  };

  // Minimum >= 0.72m center-to-center spacing along both long sides
  const sideOffsets = chairs === 8 ? [-0.75, 0, 0.75] : chairs === 6 ? [-0.72, 0, 0.72] : [-0.38, 0.38];
  const sideZ = td * 0.5 + 0.24;
  for (const cx of sideOffsets) {
    placeChair(cx, -sideZ, 0, cx, -0.28);
    placeChair(cx, sideZ, Math.PI, cx, 0.28);
  }
  // Large compound (8 seats): add 1 chair at each head end of the table
  if (chairs === 8) {
    const endX = tw * 0.5 + 0.24;
    placeChair(-endX, 0, Math.PI / 2, -tw * 0.5 + 0.22, 0);
    placeChair(endX, 0, -Math.PI / 2, tw * 0.5 - 0.22, 0);
  }
  cyl(g, 0.12, 0.06, 0, 0.81, 0, p.terracotta); // Center serving bowl
  parent.add(g);
}

function buildDeskSet(parent: THREE.Object3D, x: number, floorY: number, z: number, rotY: number, p: InteriorPalette): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = rotY;
  addContactShadow(g, 1.18, 0.78, 0, 0, 0.1, p);
  bx(g, 1.12, 0.05, 0.56, 0, 0.74, 0, p.deodar, true);
  bx(g, 0.32, 0.72, 0.52, 0.38, 0.36, 0, p.walnut); // Drawer pedestal
  bx(g, 0.06, 0.72, 0.52, -0.5, 0.36, 0, p.walnut);
  // Open laptop + warm desk lamp
  bx(g, 0.34, 0.02, 0.24, -0.08, 0.775, 0.02, p.steel);
  const scr = bx(g, 0.34, 0.22, 0.02, -0.08, 0.88, -0.09, p.tvScreen);
  scr.rotation.x = -0.18;
  cyl(g, 0.07, 0.04, -0.4, 0.78, -0.12, p.brass);
  cyl(g, 0.014, 0.26, -0.4, 0.92, -0.12, p.brass);
  const sh = new THREE.Mesh(U_CONE, p.lampShade);
  sh.scale.set(0.18, 0.14, 0.18);
  sh.position.set(-0.4, 1.06, -0.12);
  g.add(sh);
  // Desk chair
  bx(g, 0.44, 0.06, 0.42, -0.08, 0.45, 0.46, p.linen);
  bx(g, 0.44, 0.42, 0.06, -0.08, 0.66, 0.65, p.walnut);
  for (const clx of [-0.18, 0.18]) {
    for (const clz of [0.28, 0.62]) bx(g, 0.04, 0.44, 0.04, -0.08 + clx, 0.22, clz, p.walnut);
  }
  parent.add(g);
}

function buildEntryConsole(parent: THREE.Object3D, x: number, floorY: number, z: number, p: InteriorPalette): void {
  addContactShadow(parent, 1.05, 0.38, x, floorY, z, p);
  bx(parent, 1.0, 0.38, 0.32, x, floorY + 0.19, z, p.walnut, true);
  bx(parent, 0.96, 0.06, 0.28, x, floorY + 0.41, z, p.linen);
  // Pair of shoes neatly underneath
  bx(parent, 0.11, 0.07, 0.22, x - 0.18, floorY + 0.04, z, p.catorWood);
  bx(parent, 0.11, 0.07, 0.22, x - 0.04, floorY + 0.04, z, p.catorWood);
  // Wall-mounted wooden coat rack & mirror above console
  bx(parent, 0.72, 0.56, 0.04, x, floorY + 1.48, z + 0.12, p.walnut);
  bx(parent, 0.62, 0.46, 0.05, x, floorY + 1.48, z + 0.11, p.mirror);
  bx(parent, 0.88, 0.08, 0.04, x, floorY + 1.05, z + 0.12, p.carved);
  for (const hx of [-0.3, -0.1, 0.1, 0.3]) cyl(parent, 0.016, 0.06, x + hx, floorY + 1.05, z + 0.08, p.brass);
}

export type WallSide = 'front' | 'back' | 'left' | 'right';

export interface BathroomConfig {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  floorY: number;
  hasShower: boolean;
  doorWall: WallSide;
  /** Coordinate along the door wall (X for front/back walls, Z for left/right walls) */
  doorPos: number;
  exteriorWall: WallSide;
}

/**
 * Orientation-Aware Non-Colliding Bathroom Builder:
 * - Real doorway cutout in the inner tiled wet wall dado so doors are open from BOTH sides!
 * - Vanity, mirror, toilet & glass shower placed strictly clear (>1.1m) of the doorway swing arc.
 * - Frosted exterior window is returned as a WallWindowSpec for the true exterior wall (never on an interior wall or mirror!).
 */
export function buildBathroom(
  parent: THREE.Object3D,
  cfg: BathroomConfig,
  p: InteriorPalette
): { slot: [number, number]; extWindow: { wall: WallSide; pos: number } } {
  const { x0, z0, x1, z1, floorY, hasShower, doorWall, doorPos, exteriorWall } = cfg;
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5;
  const w = Math.abs(x1 - x0) - 0.16;
  const d = Math.abs(z1 - z0) - 0.16;

  bx(parent, w, 0.022, d, cx, floorY + 0.011, cz, p.bathTile);

  // Lower tiled wet wall dado (#DCE2E6, 1.15m tall) with REAL doorway cutout gap on doorWall!
  const dadoH = 1.15;
  const addDado = (side: WallSide) => {
    const isH = side === 'back' || side === 'front';
    const a0 = isH ? x0 + 0.08 : z0 + 0.08;
    const a1 = isH ? x1 - 0.08 : z1 - 0.08;
    const fixed = side === 'back' ? z0 + 0.1 : side === 'front' ? z1 - 0.1 : side === 'left' ? x0 + 0.1 : x1 - 0.1;
    const putSpan = (s0: number, s1: number) => {
      if (s1 - s0 < 0.08) return;
      const mid = (s0 + s1) * 0.5;
      if (isH) bx(parent, s1 - s0, dadoH, 0.04, mid, floorY + dadoH * 0.5, fixed, p.wetDado);
      else bx(parent, 0.04, dadoH, s1 - s0, fixed, floorY + dadoH * 0.5, mid, p.wetDado);
    };
    if (side === doorWall) {
      putSpan(a0, doorPos - 0.5);
      putSpan(doorPos + 0.5, a1);
    } else {
      putSpan(a0, a1);
    }
  };
  for (const s of ['back', 'front', 'left', 'right'] as WallSide[]) addDado(s);

  // Choose clean non-colliding fixture positions based on doorWall & exteriorWall:
  const doorOnBack = doorWall === 'back';
  const doorOnLeft = doorWall === 'left';
  // Vanity sits on a solid non-door wall (right wall if door is on left; otherwise back/front wall opposite door)
  const vanW = Math.min(1.08, (doorOnLeft ? d : w) * 0.42);
  const vanG = new THREE.Group();
  let winPos = exteriorWall === 'left' || exteriorWall === 'right' ? cz : cx;

  if (doorOnLeft) {
    // Traditional Ha washroom (door on left at z = -3.6, back wall is exterior!)
    // Vanity on solid right wall, shower in rear-right corner? No: vanity on front wall (z1 - 0.36), shower in rear-right, toilet on right wall!
    vanG.position.set(x1 - 0.38, floorY + 0.02, z1 - 0.92);
    vanG.rotation.y = -Math.PI / 2;
    winPos = x0 + 0.95; // Frosted window cleanly on back exterior wall, clear of shower & vanity!
  } else if (doorOnBack) {
    // Large Front-Left En-Suite 2 (door on back wall z0, left wall x0 is exterior, front wall z1 is solid exterior!)
    vanG.position.set(x1 - 0.38, floorY + 0.02, z1 - 0.95);
    vanG.rotation.y = -Math.PI / 2;
    winPos = cz - 0.2; // Frosted window cleanly on left exterior wall, opposite vanity!
  } else {
    // Standard rear en-suite or common guest bath (door on front wall z1, back wall z0 is exterior)
    const vanX = hasShower ? x0 + 0.3 + vanW * 0.5 : x0 + 0.72;
    vanG.position.set(vanX, floorY + 0.02, z0 + 0.38);
    vanG.rotation.y = 0;
    winPos = hasShower ? cx + 0.15 : x1 - 0.65; // Offset cleanly away from vanity mirror & shower!
  }

  // Build Vanity + Washbasin + Soap Dispenser + Framed Mirror + Vanity Glow + Bath Mat
  addContactShadow(vanG, vanW + 0.06, 0.5, 0, 0, 0, p);
  bx(vanG, vanW, 0.78, 0.46, 0, 0.39, 0, p.timberCap, true);
  bx(vanG, vanW + 0.04, 0.05, 0.5, 0, 0.8, 0, p.porcelain);
  bx(vanG, 0.44, 0.04, 0.32, 0, 0.83, 0.02, p.porcelain);
  bx(vanG, 0.36, 0.042, 0.24, 0, 0.835, 0.02, p.wetDado);
  cyl(vanG, 0.016, 0.14, 0, 0.9, -0.12, p.steel);
  bx(vanG, 0.025, 0.025, 0.1, 0, 0.96, -0.07, p.steel);
  cyl(vanG, 0.032, 0.11, 0.32, 0.88, 0.06, p.towelSage);
  bx(vanG, vanW * 0.82 + 0.08, 0.74, 0.04, 0, 1.46, -0.24, p.walnut);
  bx(vanG, vanW * 0.82, 0.66, 0.05, 0, 1.46, -0.23, p.mirror);
  bx(vanG, vanW * 0.64, 0.045, 0.06, 0, 1.9, -0.22, p.vanityGlow);
  bx(vanG, 0.72, 0.02, 0.44, 0, 0.01, 0.62, p.towelSoft);
  parent.add(vanG);

  // Sculpted White Porcelain Toilet + Waste Bin (strictly >1.2m clear of doorway!)
  const tg = new THREE.Group();
  if (doorOnLeft) {
    tg.position.set(cx + 0.15, floorY + 0.02, z1 - 0.44);
    tg.rotation.y = Math.PI;
  } else if (doorOnBack) {
    tg.position.set(x0 + 0.46, floorY + 0.02, z1 - 0.72);
    tg.rotation.y = Math.PI / 2;
  } else {
    tg.position.set(hasShower ? x0 + 0.46 : x1 - 0.44, floorY + 0.02, hasShower ? cz + 0.35 : z0 + 0.72);
    tg.rotation.y = hasShower ? Math.PI / 2 : -Math.PI / 2;
  }
  addContactShadow(tg, 0.48, 0.68, 0, 0, 0, p);
  bx(tg, 0.42, 0.44, 0.18, 0, 0.56, -0.22, p.porcelain);
  bx(tg, 0.44, 0.04, 0.2, 0, 0.79, -0.22, p.porcelain);
  cyl(tg, 0.16, 0.34, 0, 0.17, 0.04, p.porcelain);
  cyl(tg, 0.2, 0.12, 0, 0.36, 0.06, p.porcelain);
  cyl(tg, 0.19, 0.03, 0, 0.43, 0.06, p.porcelain);
  bx(tg, 0.06, 0.02, 0.04, 0, 0.81, -0.22, p.steel);
  cyl(tg, 0.11, 0.26, 0.36, 0.13, -0.14, p.steel);
  parent.add(tg);

  // Chrome Towel Bar + 2 Folded Pastel Towels (clear of window & door!)
  const tbX = doorOnLeft ? x1 - 0.16 : hasShower && !doorOnBack ? x0 + 0.16 : x1 - 0.16;
  const tbZ = doorOnLeft ? z0 + 1.55 : cz - 0.3;
  bx(parent, 0.04, 0.025, 0.66, tbX, floorY + 1.18, tbZ, p.steel);
  bx(parent, 0.05, 0.34, 0.22, tbX + (tbX < cx ? 0.02 : -0.02), floorY + 1.02, tbZ - 0.14, p.towelSoft);
  bx(parent, 0.05, 0.34, 0.22, tbX + (tbX < cx ? 0.02 : -0.02), floorY + 1.02, tbZ + 0.14, p.towelSage);

  if (hasShower) {
    const shW = Math.min(1.22, w * 0.38);
    const shD = Math.min(1.22, d * 0.42);
    const shX = x1 - 0.14 - shW * 0.5;
    const shZ = doorOnBack ? z1 - 0.14 - shD * 0.5 : z0 + 0.14 + shD * 0.5;
    bx(parent, shW, 0.05, shD, shX, floorY + 0.035, shZ, p.porcelain);
    bx(parent, 0.16, 0.055, 0.16, shX, floorY + 0.038, shZ, p.iron);
    bx(parent, 0.035, 2.05, shD, shX - shW * 0.5, floorY + 1.05, shZ, p.showerGlass);
    bx(parent, 0.045, 2.05, 0.045, shX - shW * 0.5, floorY + 1.05, shZ + (doorOnBack ? -shD * 0.5 : shD * 0.5), p.steel);
    cyl(parent, 0.018, 1.85, shX + shW * 0.42, floorY + 1.05, shZ, p.steel);
    bx(parent, 0.28, 0.025, 0.025, shX + shW * 0.28, floorY + 1.96, shZ, p.steel);
    cyl(parent, 0.12, 0.025, shX + shW * 0.14, floorY + 1.93, shZ, p.steel);
    bx(parent, 0.72, 0.02, 0.46, shX, floorY + 0.03, shZ + (doorOnBack ? -shD * 0.5 - 0.34 : shD * 0.5 + 0.34), p.towelSage);
  }

  // Tiny potted green fern on sill of exterior window
  if (exteriorWall === 'back') buildPottedPlant(parent, winPos + 0.14, floorY + 1.44, z0 + 0.16, 0.3, p);
  else if (exteriorWall === 'left') buildPottedPlant(parent, x0 + 0.16, floorY + 1.44, winPos + 0.14, 0.3, p);
  else if (exteriorWall === 'right') buildPottedPlant(parent, x1 - 0.16, floorY + 1.44, winPos + 0.14, 0.3, p);

  return { slot: [cx, cz], extWindow: { wall: exteriorWall, pos: winPos } };
}

export function buildBukhari(
  parent: THREE.Object3D,
  x: number,
  floorY: number,
  z: number,
  elbowDirX: number,
  elbowDirZ: number,
  p: InteriorPalette,
  withSamovar = false
): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  addContactShadow(g, 1.24, 1.24, 0, 0, 0, p);
  bx(g, 1.18, 0.08, 1.18, 0, 0.04, 0, p.slateHearth, true);
  bx(g, 1.22, 0.02, 1.22, 0, 0.08, 0, p.slateHearth);
  for (const lx of [-0.22, 0.22]) {
    for (const lz of [-0.18, 0.18]) bx(g, 0.05, 0.14, 0.05, lx, 0.15, lz, p.iron);
  }
  bx(g, 0.56, 0.58, 0.46, 0, 0.51, 0, p.iron, true);
  bx(g, 0.62, 0.05, 0.52, 0, 0.81, 0, p.iron);
  bx(g, 0.34, 0.3, 0.04, 0, 0.48, 0.24, p.iron);
  bx(g, 0.24, 0.2, 0.05, 0, 0.48, 0.245, p.fire);
  for (const gx of [-0.06, 0, 0.06]) bx(g, 0.015, 0.2, 0.06, gx, 0.48, 0.25, p.iron);
  bx(g, 0.03, 0.08, 0.05, 0.15, 0.48, 0.26, p.brass);

  if (withSamovar) {
    cyl(g, 0.11, 0.24, 0.12, 0.96, 0.06, p.copper);
    cyl(g, 0.07, 0.06, 0.12, 1.1, 0.06, p.brass);
  }

  const pipeH = elbowDirX === 0 && elbowDirZ === 0 ? 1.95 : 1.05;
  cyl(g, 0.075, pipeH, -0.06, 0.82 + pipeH * 0.5, -0.06, p.iron);
  if (elbowDirX !== 0 || elbowDirZ !== 0) {
    const elbowSphere = new THREE.Mesh(U_SPH, p.iron);
    elbowSphere.scale.setScalar(0.16);
    elbowSphere.position.set(-0.06, 1.88, -0.06);
    g.add(elbowSphere);
    const horiz = new THREE.Mesh(U_CYL, p.iron);
    horiz.scale.set(0.14, 0.58, 0.14);
    if (elbowDirX !== 0) {
      horiz.rotation.z = Math.PI / 2;
      horiz.position.set(-0.06 + elbowDirX * 0.28, 1.88, -0.06);
    } else {
      horiz.rotation.x = Math.PI / 2;
      horiz.position.set(-0.06, 1.88, -0.06 + elbowDirZ * 0.28);
    }
    g.add(horiz);
  }

  const rackX = 0.78;
  bx(g, 0.36, 0.04, 0.44, rackX, 0.03, 0, p.walnut);
  bx(g, 0.36, 0.34, 0.04, rackX, 0.19, -0.21, p.walnut);
  bx(g, 0.36, 0.34, 0.04, rackX, 0.19, 0.21, p.walnut);
  for (let i = 0; i < 6; i++) {
    const log = new THREE.Mesh(U_CYL, i % 2 === 0 ? p.deodar : p.carved);
    log.scale.set(0.085, 0.32, 0.085);
    log.rotation.z = Math.PI / 2;
    log.position.set(rackX, 0.095 + Math.floor(i / 3) * 0.085, -0.11 + (i % 3) * 0.11);
    g.add(log);
  }
  parent.add(g);
}

export function buildSofa(parent: THREE.Object3D, x: number, floorY: number, z: number, rotY: number, seatCount: 2 | 3, p: InteriorPalette): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = rotY;
  const w = seatCount === 3 ? 2.15 : 1.48;
  const d = 0.82;
  addContactShadow(g, w + 0.08, d + 0.08, 0, 0, 0, p);
  for (const lx of [-w * 0.45, w * 0.45]) {
    for (const lz of [-d * 0.4, d * 0.4]) bx(g, 0.06, 0.14, 0.06, lx, 0.07, lz, p.walnut);
  }
  bx(g, w, 0.14, d, 0, 0.2, 0, p.walnut, true);
  bx(g, 0.11, 0.42, d, -w * 0.5 + 0.055, 0.39, 0, p.walnut);
  bx(g, 0.11, 0.42, d, w * 0.5 - 0.055, 0.39, 0, p.walnut);
  bx(g, w, 0.38, 0.09, 0, 0.46, -d * 0.5 + 0.045, p.walnut);
  const innerW = w - 0.24;
  const cw = innerW / seatCount - 0.03;
  for (let i = 0; i < seatCount; i++) {
    const cx = -innerW * 0.5 + (i + 0.5) * (innerW / seatCount);
    bx(g, cw, 0.15, d - 0.14, cx, 0.34, 0.04, p.linen);
    const back = bx(g, cw, 0.38, 0.14, cx, 0.56, -d * 0.5 + 0.18, p.linen);
    back.rotation.x = -0.16;
  }
  const p1 = bx(g, 0.28, 0.26, 0.1, -innerW * 0.36, 0.52, -0.08, p.pillowCrimson);
  p1.rotation.set(-0.2, 0.32, 0.14);
  const p2 = bx(g, 0.28, 0.26, 0.1, innerW * 0.36, 0.52, -0.08, p.pillowGold);
  p2.rotation.set(-0.2, -0.28, -0.12);
  parent.add(g);
}

export function buildCoffeeTable(parent: THREE.Object3D, x: number, floorY: number, z: number, p: InteriorPalette): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  const w = 1.08;
  const d = 0.62;
  addContactShadow(g, w + 0.06, d + 0.06, 0, 0, 0, p);
  for (const lx of [-w * 0.42, w * 0.42]) {
    for (const lz of [-d * 0.38, d * 0.38]) bx(g, 0.05, 0.34, 0.05, lx, 0.17, lz, p.walnut);
  }
  bx(g, w - 0.12, 0.03, d - 0.12, 0, 0.12, 0, p.deodar);
  bx(g, w, 0.045, d, 0, 0.35, 0, p.carved, true);
  bx(g, w - 0.06, 0.02, d - 0.06, 0, 0.38, 0, p.carved);
  cyl(g, 0.18, 0.015, 0.04, 0.398, 0, p.brass);
  const pot = new THREE.Mesh(U_SPH, p.brass);
  pot.scale.set(0.11, 0.1, 0.11);
  pot.position.set(-0.02, 0.45, -0.02);
  g.add(pot);
  cyl(g, 0.03, 0.04, 0.11, 0.425, 0.04, p.ceramicBowl);
  cyl(g, 0.03, 0.04, 0.08, 0.425, -0.07, p.ceramicBowl);
  parent.add(g);
}

function buildRug(parent: THREE.Object3D, w: number, d: number, x: number, floorY: number, z: number, mat: THREE.Material, p: InteriorPalette): void {
  bx(parent, w, 0.018, d, x, floorY + 0.009, z, mat);
  bx(parent, 0.055, 0.012, d - 0.04, x - w * 0.5 - 0.025, floorY + 0.006, z, p.fringe);
  bx(parent, 0.055, 0.012, d - 0.04, x + w * 0.5 + 0.025, floorY + 0.006, z, p.fringe);
}

/** Upgraded Kitchen with breakfast bar peninsula + 2 stools, microwave, kettle/samovar, toaster, knife block, upper cabinets & trash bin */
export function buildKitchenUnit(
  parent: THREE.Object3D,
  centerX: number,
  backZ: number,
  floorY: number,
  width: number,
  isUShaped: boolean,
  p: InteriorPalette
): void {
  const g = new THREE.Group();
  g.position.set(centerX, floorY, backZ);

  const counterD = 0.64;
  const cabH = 0.84;
  const fridgeW = 0.62;
  const mainCabW = width - fridgeW - 0.36;
  const cabX = -fridgeW * 0.5 - 0.18;

  addContactShadow(g, width + 0.06, counterD + 0.08, 0, 0, counterD * 0.5, p);
  bx(g, mainCabW - 0.04, 0.1, counterD - 0.08, cabX, 0.05, counterD * 0.5 - 0.02, p.baseboard);
  bx(g, mainCabW, cabH - 0.1, counterD, cabX, 0.1 + (cabH - 0.1) * 0.5, counterD * 0.5, p.deodar, true);
  const doorCount = Math.max(3, Math.floor(mainCabW / 0.58));
  const dw = mainCabW / doorCount;
  for (let i = 0; i < doorCount; i++) {
    const dx = cabX - mainCabW * 0.5 + (i + 0.5) * dw;
    bx(g, dw - 0.05, 0.16, 0.03, dx, 0.72, counterD + 0.01, p.carved);
    bx(g, 0.12, 0.02, 0.03, dx, 0.72, counterD + 0.03, p.iron);
    bx(g, dw - 0.05, 0.48, 0.03, dx, 0.37, counterD + 0.01, p.carved);
    bx(g, 0.02, 0.1, 0.03, dx + dw * 0.32, 0.52, counterD + 0.03, p.iron);
  }

  bx(g, mainCabW + 0.04, 0.055, counterD + 0.05, cabX, cabH + 0.027, counterD * 0.5 + 0.015, p.counter);
  bx(g, mainCabW + 0.04, 0.48, 0.03, cabX, cabH + 0.29, 0.02, p.backsplash);

  // Stainless steel sink + faucet + cutting board + knife block + toaster + matte black microwave + brass kettle
  const sinkX = cabX - mainCabW * 0.16;
  bx(g, 0.54, 0.03, 0.38, sinkX, cabH + 0.058, counterD * 0.5, p.steel);
  bx(g, 0.46, 0.032, 0.3, sinkX, cabH + 0.06, counterD * 0.5, p.iron);
  cyl(g, 0.018, 0.24, sinkX, cabH + 0.18, 0.14, p.steel);
  bx(g, 0.03, 0.03, 0.15, sinkX, cabH + 0.29, 0.2, p.steel);
  bx(g, 0.34, 0.025, 0.24, sinkX + 0.5, cabH + 0.068, counterD * 0.54, p.carved); // Cutting board
  bx(g, 0.12, 0.2, 0.14, sinkX + 0.52, cabH + 0.16, 0.2, p.walnut); // Knife block
  // Matte black microwave oven + brass kettle + toaster
  const mwX = cabX + mainCabW * 0.34;
  bx(g, 0.48, 0.28, 0.34, mwX, cabH + 0.2, 0.24, p.cooktop, true);
  bx(g, 0.32, 0.18, 0.02, mwX - 0.05, cabH + 0.2, 0.42, p.tvScreen);
  bx(g, 0.24, 0.16, 0.15, sinkX - 0.46, cabH + 0.14, 0.26, p.steel); // Toaster
  cyl(g, 0.085, 0.18, mwX - 0.38, cabH + 0.15, 0.24, p.brass); // Brass kettle/samovar

  // Fridge + brushed metal trash bin tucked neatly beside it
  const frX = width * 0.5 - fridgeW * 0.5 - 0.28;
  bx(g, fridgeW, 1.56, 0.6, frX, 0.78, 0.32, p.fridge, true);
  bx(g, fridgeW + 0.01, 0.02, 0.03, frX, 1.06, 0.62, p.iron);
  bx(g, 0.025, 0.22, 0.035, frX - fridgeW * 0.36, 1.28, 0.64, p.steel);
  bx(g, 0.025, 0.28, 0.035, frX - fridgeW * 0.36, 0.8, 0.64, p.steel);
  cyl(g, 0.13, 0.44, width * 0.5 - 0.14, 0.22, 0.36, p.steel); // Brushed metal trash bin

  // Upper wooden wall cabinets strictly RIGHT of kitchen window & open shelves strictly LEFT of kitchen window (zero overlap!)
  const winGap = 1.05;
  const cabRightX = sinkX + winGap * 0.5 + 0.46;
  if (cabRightX + 0.4 < frX - fridgeW * 0.5) {
    bx(g, 0.78, 0.62, 0.32, cabRightX, 1.72, 0.18, p.deodar, true);
    bx(g, 0.35, 0.54, 0.03, cabRightX - 0.19, 1.72, 0.35, p.carved);
    bx(g, 0.35, 0.54, 0.03, cabRightX + 0.19, 1.72, 0.35, p.carved);
  }
  const shX = sinkX - winGap * 0.5 - 0.46;
  const shelfW = 0.78;
  for (const sy of [1.46, 1.84]) {
    bx(g, shelfW, 0.045, 0.22, shX, sy, 0.12, p.carved);
    for (const brX of [shX - 0.28, shX + 0.28]) bx(g, 0.04, 0.14, 0.18, brX, sy - 0.09, 0.1, p.walnut);
  }
  cyl(g, 0.06, 0.14, shX - 0.2, 1.55, 0.12, p.terracotta);
  cyl(g, 0.07, 0.07, shX + 0.14, 1.52, 0.12, p.ceramicBowl);
  for (let j = 0; j < 3; j++) cyl(g, 0.035, 0.09, shX - 0.18 + j * 0.16, 1.91, 0.12, j % 2 === 0 ? p.brass : p.ceramicBowl);

  if (isUShaped) {
    const wingLen = 1.65;
    const wingD = 0.56;
    const lx = -width * 0.5 + wingD * 0.5;
    pushActiveBox(centerX + lx, backZ + counterD + wingLen * 0.5, wingD + 0.08, wingLen + 0.08, 'kitchenWing');
    addContactShadow(g, wingD + 0.06, wingLen, lx, 0, counterD + wingLen * 0.5, p);
    bx(g, wingD, cabH, wingLen, lx, cabH * 0.5, counterD + wingLen * 0.5, p.deodar, true);
    bx(g, wingD + 0.05, 0.055, wingLen + 0.04, lx, cabH + 0.027, counterD + wingLen * 0.5, p.counter);
    const ckZ = counterD + wingLen * 0.5;
    bx(g, 0.44, 0.022, 0.56, lx, cabH + 0.062, ckZ, p.cooktop);
    for (const bxOff of [-0.1, 0.1]) {
      for (const bzOff of [-0.14, 0.14]) cyl(g, 0.065, 0.008, lx + bxOff, cabH + 0.075, ckZ + bzOff, p.iron);
    }
    cyl(g, 0.09, 0.11, lx + 0.1, cabH + 0.13, ckZ - 0.14, p.copper);

    // Compact wooden breakfast bar / prep peninsula + 2 wooden bar stools tucked underneath
    const barW = Math.min(1.95, width * 0.48);
    const barX = lx + barW * 0.5 + 0.24;
    const barZ = counterD + wingLen + 0.22;
    pushActiveBox(centerX + barX, backZ + barZ + 0.14, barW + 0.14, 0.92, 'kitchenPeninsula');
    addContactShadow(g, barW + 0.08, 0.58, barX, 0, barZ, p);
    bx(g, barW, 0.9, 0.42, barX, 0.45, barZ, p.deodar, true);
    bx(g, barW + 0.08, 0.055, 0.58, barX, 0.93, barZ + 0.06, p.counter);
    for (const sx of [barX - 0.42, barX + 0.42]) {
      cyl(g, 0.16, 0.05, sx, 0.62, barZ + 0.36, p.carved);
      cyl(g, 0.035, 0.6, sx, 0.3, barZ + 0.36, p.walnut);
    }
  } else {
    const ckX = cabX + mainCabW * 0.06;
    bx(g, 0.46, 0.022, 0.42, ckX, cabH + 0.062, counterD * 0.5, p.cooktop);
    cyl(g, 0.08, 0.1, ckX - 0.08, cabH + 0.125, counterD * 0.5 - 0.06, p.copper);
  }
  parent.add(g);
}

export function buildBed(
  parent: THREE.Object3D,
  x: number,
  floorY: number,
  z: number,
  rotY: number,
  duvetMat: THREE.Material,
  bothNightstands: boolean,
  p: InteriorPalette
): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = rotY;
  const bw = 1.48;
  const bd = 1.98;
  // Wider graceful bedroom rug tucked under lower half of bed
  buildRug(g, bw + 1.1, 1.55, 0, 0, 0.58, p.rug, p);
  addContactShadow(g, bw + 0.1, bd + 0.1, 0, 0, 0, p);

  for (const lx of [-bw * 0.45, bw * 0.45]) {
    for (const lz of [-bd * 0.45, bd * 0.45]) bx(g, 0.07, 0.18, 0.07, lx, 0.09, lz, p.deodar);
  }
  bx(g, bw, 0.18, bd, 0, 0.24, 0, p.deodar, true);
  bx(g, 0.08, 0.88, 0.08, -bw * 0.46, 0.52, -bd * 0.47, p.deodar);
  bx(g, 0.08, 0.88, 0.08, bw * 0.46, 0.52, -bd * 0.47, p.deodar);
  for (const sy of [0.46, 0.64, 0.82]) bx(g, bw - 0.1, 0.11, 0.05, 0, sy, -bd * 0.47, p.carved);

  bx(g, bw - 0.1, 0.18, bd - 0.1, 0, 0.41, 0.02, p.mattress);
  bx(g, bw - 0.06, 0.2, bd * 0.64, 0, 0.42, 0.28, duvetMat);
  bx(g, bw - 0.04, 0.21, 0.34, 0, 0.425, bd * 0.34, p.rug);
  bx(g, 0.48, 0.11, 0.3, -0.33, 0.54, -0.66, p.mattress);
  bx(g, 0.48, 0.11, 0.3, 0.33, 0.54, -0.66, p.mattress);
  const bolster = new THREE.Mesh(U_CYL, p.pillowGold);
  bolster.scale.set(0.11, 0.56, 0.11);
  bolster.rotation.z = Math.PI / 2;
  bolster.position.set(0, 0.56, -0.46);
  g.add(bolster);
  // Framed minimalist Karakoram mountain art centered above headboard
  buildWallArt(g, 0, 1.56, -bd * 0.54, 0, 0.96, 0.62, p);

  const sides = bothNightstands ? [-1, 1] : [1];
  for (const side of sides) {
    const nsX = side * (bw * 0.5 + 0.28);
    const nsZ = -bd * 0.34;
    addContactShadow(g, 0.46, 0.44, nsX, 0, nsZ, p);
    bx(g, 0.42, 0.46, 0.4, nsX, 0.23, nsZ, p.walnut, true);
    bx(g, 0.34, 0.15, 0.03, nsX, 0.33, nsZ + 0.2, p.carved);
    bx(g, 0.34, 0.15, 0.03, nsX, 0.14, nsZ + 0.2, p.carved);
    bx(g, 0.08, 0.02, 0.03, nsX, 0.33, nsZ + 0.22, p.brass);
    bx(g, 0.08, 0.02, 0.03, nsX, 0.14, nsZ + 0.22, p.brass);
    cyl(g, 0.065, 0.1, nsX, 0.51, nsZ, p.ceramicBowl);
    cyl(g, 0.015, 0.14, nsX, 0.61, nsZ, p.brass);
    const shade = new THREE.Mesh(U_CONE, p.lampShade);
    shade.scale.set(0.24, 0.18, 0.24);
    shade.position.set(nsX, 0.72, nsZ);
    g.add(shade);
  }
  parent.add(g);
}

export function buildWardrobe(parent: THREE.Object3D, x: number, floorY: number, z: number, rotY: number, p: InteriorPalette): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = rotY;
  const w = 1.15;
  const h = 1.86;
  const d = 0.54;
  addContactShadow(g, w + 0.08, d + 0.08, 0, 0, 0, p);
  bx(g, w, h, d, 0, h * 0.5, 0, p.walnut, true);
  bx(g, w + 0.1, 0.09, d + 0.08, 0, h + 0.03, 0, p.baseboard);
  bx(g, 0.48, h - 0.26, 0.03, -0.27, h * 0.5, d * 0.5 + 0.01, p.carved);
  bx(g, 0.48, h - 0.26, 0.03, 0.27, h * 0.5, d * 0.5 + 0.01, p.carved);
  bx(g, 0.02, h - 0.18, 0.04, 0, h * 0.5, d * 0.5 + 0.01, p.baseboard);
  bx(g, 0.025, 0.12, 0.04, -0.06, h * 0.52, d * 0.53, p.brass);
  bx(g, 0.025, 0.12, 0.04, 0.06, h * 0.52, d * 0.53, p.brass);
  // Woven round laundry hamper neatly beside wardrobe
  cyl(g, 0.19, 0.48, w * 0.5 + 0.26, 0.24, 0, p.carved);
  cyl(g, 0.17, 0.04, w * 0.5 + 0.26, 0.48, 0, p.linen);
  parent.add(g);
}

export function buildSandook(parent: THREE.Object3D, x: number, floorY: number, z: number, rotY: number, p: InteriorPalette): void {
  const g = new THREE.Group();
  g.position.set(x, floorY, z);
  g.rotation.y = rotY;
  const w = 0.96;
  const h = 0.44;
  const d = 0.44;
  addContactShadow(g, w + 0.06, d + 0.06, 0, 0, 0, p);
  bx(g, w, h, d, 0, h * 0.5, 0, p.carved, true);
  bx(g, w + 0.04, 0.05, d + 0.04, 0, h + 0.01, 0, p.walnut);
  for (const sx of [-w * 0.47, w * 0.47]) bx(g, 0.05, h + 0.02, d + 0.02, sx, h * 0.5, 0, p.iron);
  bx(g, 0.1, 0.1, 0.04, 0, h * 0.72, d * 0.51, p.brass);
  parent.add(g);
}

/** Authentic Large House Front-Right Guest Hujra: wrapped wooden diwan benches, large carpet, samovar table, display cabinet & tapestry */
function buildHujraDivan(parent: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, floorY: number, p: InteriorPalette): void {
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5 - 0.35;
  // Large centered crimson & gold Hunza carpet
  buildRug(parent, 3.2, 3.0, cx, floorY, cz, p.rug, p);
  // Cushioned wooden diwan benches wrapping back (z0) and right (x1) walls
  const addDiwan = (w: number, d: number, x: number, z: number, bolAxis: 'x' | 'z') => {
    bx(parent, w, 0.34, d, x, floorY + 0.17, z, p.walnut, true);
    bx(parent, w - 0.08, 0.12, d - 0.08, x, floorY + 0.38, z, p.duvetCrimson);
    for (let i = -1; i <= 1; i++) {
      const bol = new THREE.Mesh(U_CYL, i === 0 ? p.pillowGold : p.pillowCrimson);
      bol.scale.set(0.16, 0.72, 0.16);
      if (bolAxis === 'x') {
        bol.rotation.z = Math.PI / 2;
        bol.position.set(x + i * (w * 0.3), floorY + 0.5, z - d * 0.32);
      } else {
        bol.rotation.x = Math.PI / 2;
        bol.position.set(x + w * 0.32, floorY + 0.5, z + i * (d * 0.3));
      }
      parent.add(bol);
    }
  };
  addDiwan(3.6, 0.84, cx - 0.3, z0 + 0.52, 'x');
  addDiwan(0.84, 3.4, x1 - 0.52, cz + 0.3, 'z');

  // Long low carved wooden tea table holding brass samovar, teapot, cups & fruit bowl
  addContactShadow(parent, 1.55, 0.82, cx - 0.1, floorY, cz + 0.1, p);
  bx(parent, 1.48, 0.055, 0.76, cx - 0.1, floorY + 0.32, cz + 0.1, p.carved, true);
  for (const lx of [-0.62, 0.62]) {
    for (const lz of [-0.28, 0.28]) bx(parent, 0.07, 0.3, 0.07, cx - 0.1 + lx, floorY + 0.15, cz + 0.1 + lz, p.walnut);
  }
  cyl(parent, 0.11, 0.24, cx - 0.45, floorY + 0.46, cz + 0.1, p.brass); // Brass samovar
  cyl(parent, 0.14, 0.06, cx + 0.25, floorY + 0.38, cz + 0.1, p.copper); // Fruit bowl
  cyl(parent, 0.032, 0.04, cx - 0.1, floorY + 0.37, cz + 0.22, p.ceramicBowl);
  cyl(parent, 0.032, 0.04, cx + 0.02, floorY + 0.37, cz - 0.04, p.ceramicBowl);

  // Carved display cabinet moved cleanly clear of the interior doorway at z = 2.85!
  buildBookshelf(parent, x0 + 0.28, floorY, z1 - 1.35, Math.PI / 2, p);
  buildPottedPlant(parent, x1 - 0.55, floorY, z1 - 0.65, 1.1, p);
  buildWallArt(parent, cx - 0.3, floorY + 1.55, z0 + 0.14, 0, 1.35, 0.82, p);
}

/** Expanded Traditional Floor Dining (Dastarkhwan & Choki with 6 embroidered cushions, copper trays, clay bowls & tea set) */
export function buildTraditionalFloorSeating(
  parent: THREE.Object3D,
  cx: number,
  cz: number,
  floorY: number,
  p: InteriorPalette
): void {
  buildRug(parent, 2.85, 2.15, cx, floorY, cz, p.rug, p);
  addContactShadow(parent, 1.55, 0.9, cx, floorY, cz, p);
  bx(parent, 1.48, 0.05, 0.84, cx, floorY + 0.255, cz, p.catorWood, true);
  for (const lx of [-0.6, 0.6]) {
    for (const lz of [-0.32, 0.32]) bx(parent, 0.07, 0.24, 0.07, cx + lx, floorY + 0.12, cz + lz, p.walnut);
  }
  cyl(parent, 0.2, 0.015, cx, floorY + 0.29, cz, p.brass);
  const pot = new THREE.Mesh(U_SPH, p.brass);
  pot.scale.set(0.11, 0.1, 0.11);
  pot.position.set(cx - 0.04, floorY + 0.34, cz - 0.03);
  parent.add(pot);
  cyl(parent, 0.11, 0.05, cx - 0.46, floorY + 0.31, cz + 0.1, p.copper);
  cyl(parent, 0.11, 0.05, cx + 0.46, floorY + 0.31, cz - 0.08, p.copper);
  cyl(parent, 0.095, 0.02, cx + 0.32, floorY + 0.295, cz + 0.2, p.terracotta);
  cyl(parent, 0.095, 0.02, cx - 0.32, floorY + 0.295, cz - 0.2, p.terracotta);
  cyl(parent, 0.03, 0.04, cx + 0.1, floorY + 0.315, cz + 0.06, p.ceramicBowl);
  cyl(parent, 0.03, 0.04, cx + 0.06, floorY + 0.315, cz - 0.09, p.ceramicBowl);

  // 6 embroidered floor sitting cushions around the dastarkhwan
  for (const [ox, oz, w, d] of [
    [-1.1, 0, 0.46, 0.62],
    [1.1, 0, 0.46, 0.62],
    [-0.45, -0.78, 0.56, 0.44],
    [0.45, -0.78, 0.56, 0.44],
    [-0.45, 0.78, 0.56, 0.44],
    [0.45, 0.78, 0.56, 0.44]
  ]) {
    bx(parent, w, 0.075, d, cx + ox, floorY + 0.05, cz + oz, p.duvetCrimson);
    bx(parent, w - 0.08, 0.08, d - 0.08, cx + ox, floorY + 0.055, cz + oz, p.pillowGold);
  }
}

function buildManPlatform(
  parent: THREE.Object3D,
  x: number,
  z: number,
  w: number,
  d: number,
  floorY: number,
  bolsterEdge: 'left' | 'right' | 'back',
  p: InteriorPalette,
  withFoldedBedding = false
): void {
  const mh = 0.28;
  bx(parent, w, mh, d, x, floorY + mh * 0.5, z, p.catorWood, true);
  bx(parent, w - 0.12, 0.022, d - 0.12, x, floorY + mh + 0.011, z, p.rug);
  bx(parent, w * 0.72, 0.09, d * 0.76, x, floorY + mh + 0.065, z, p.duvetCrimson);
  bx(parent, w * 0.55, 0.11, d * 0.36, x, floorY + mh + 0.12, z + (bolsterEdge === 'back' ? 0.12 : 0), p.duvetPine);
  for (let i = 0; i < 3; i++) {
    const frac = -0.32 + i * 0.32;
    const bol = new THREE.Mesh(U_CYL, i % 2 === 0 ? p.pillowGold : p.pillowCrimson);
    bol.scale.set(0.16, 0.72, 0.16);
    if (bolsterEdge === 'back') {
      bol.rotation.z = Math.PI / 2;
      bol.position.set(x + frac * w, floorY + mh + 0.18, z - d * 0.38);
    } else {
      bol.rotation.x = Math.PI / 2;
      const sx = bolsterEdge === 'left' ? -w * 0.36 : w * 0.36;
      bol.position.set(x + sx, floorY + mh + 0.18, z + frac * d);
    }
    parent.add(bol);
  }
  // Neatly stacked folded razai quilts & rolled wool blankets on rear platform
  if (withFoldedBedding) {
    bx(parent, 0.72, 0.12, 0.54, x - w * 0.32, floorY + mh + 0.14, z - 0.25, p.duvetCrimson);
    bx(parent, 0.68, 0.12, 0.5, x - w * 0.32, floorY + mh + 0.26, z - 0.25, p.linen);
    bx(parent, 0.64, 0.11, 0.46, x - w * 0.32, floorY + mh + 0.37, z - 0.25, p.duvetPine);
    const roll = new THREE.Mesh(U_CYL, p.pillowGold);
    roll.scale.set(0.24, 0.65, 0.24);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(x + w * 0.3, floorY + mh + 0.22, z - 0.32);
    parent.add(roll);
  }
}

export interface ExteriorWindowLayout {
  back: WallWindowSpec[];
  left: WallWindowSpec[];
  right: WallWindowSpec[];
}

export interface BuiltInteriorInfo {
  bukhariLocalX: number;
  bukhariLocalZ: number;
  kitchenLocalZ: number;
  bedLocalSlots: Array<[number, number]>;
  bathroomLocalSlots: Array<[number, number]>;
  floorDiningLocalSlots: Array<[number, number]>;
  sleepLocalSlots: LocalSleepSlot[];
  seatLocalSlots: LocalSeatSlot[];
  standLocalSlots: LocalStandSlot[];
  solidBoxes: SolidBox2D[];
  doors: LocalDoorRecord[];
  exteriorWindows: ExteriorWindowLayout;
}

export function buildHunzaInterior(
  interiorGroup: THREE.Group,
  spec: HouseTierSpec,
  wallT: number,
  wallH: number
): BuiltInteriorInfo {
  interiorGroup.name = 'interiorRoot';
  const p = getInteriorPalette();
  const { tier, bodyW, bodyD } = spec;
  const innerW = bodyW - wallT * 2;
  const innerD = bodyD - wallT * 2;
  const halfW = innerW * 0.5;
  const halfD = innerD * 0.5;
  const flY = 0.08;
  const partH = wallH - 0.12;

  bx(interiorGroup, innerW + 0.08, flY, innerD + 0.08, 0, flY * 0.5, 0, p.plank);
  bx(interiorGroup, innerW, 0.14, 0.04, 0, flY + 0.07, -halfD + 0.02, p.baseboard);
  bx(interiorGroup, 0.04, 0.14, innerD, -halfW + 0.02, flY + 0.07, 0, p.baseboard);
  bx(interiorGroup, 0.04, 0.14, innerD, halfW - 0.02, flY + 0.07, 0, p.baseboard);
  bx(interiorGroup, 1.18, 0.018, 0.62, 0, flY + 0.009, halfD - 0.42, p.runnerRug);

  const bedLocalSlots: Array<[number, number]> = [];
  const bathroomLocalSlots: Array<[number, number]> = [];
  const floorDiningLocalSlots: Array<[number, number]> = [];
  const sleepLocalSlots: LocalSleepSlot[] = [];
  const seatLocalSlots: LocalSeatSlot[] = [];
  const standLocalSlots: LocalStandSlot[] = [];
  const solidBoxes: SolidBox2D[] = [];
  activeSolidOut = solidBoxes;
  const doors: LocalDoorRecord[] = [];
  const exteriorWindows: ExteriorWindowLayout = { back: [], left: [], right: [] };

  const addBox = (cx: number, cz: number, w: number, d: number, label?: string) => {
    solidBoxes.push({ minX: cx - w * 0.5, maxX: cx + w * 0.5, minZ: cz - d * 0.5, maxZ: cz + d * 0.5, label });
  };
  const addDoubleBedSlots = (bx0: number, bz0: number, rotY: number) => {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const toBedLocal = (lx: number, lz: number): [number, number] => [bx0 + lx * c + lz * s, bz0 - lx * s + lz * c];
    for (const side of [-0.4, 0.4]) {
      // Exact white pillow center (local z = -0.66) and footboard end (local z = +0.86)
      const [px, pz] = toBedLocal(side, -0.66);
      const [fx, fz] = toBedLocal(side, 0.86);
      const [cx, cz] = toBedLocal(side, 0.1);
      // Approach cleanly on the bed's side edge (clear of any sandook chest at the foot!)
      const sideSign = side < 0 ? -1 : 1;
      const [ax, az] = toBedLocal(sideSign * 1.18, 0.28);
      sleepLocalSlots.push({
        x: cx,
        z: cz,
        pillowX: px,
        pillowZ: pz,
        footX: fx,
        footZ: fz,
        approachX: ax,
        approachZ: az,
        bedTopY: flY + 0.52,
        rotY
      });
    }
    addBox(bx0, bz0, Math.abs(c) > 0.5 ? 1.56 : 2.02, Math.abs(c) > 0.5 ? 2.02 : 1.56, 'bed');
  };
  const addSofaSeats = (sx: number, sz: number, rotY: number) => {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    addBox(sx, sz, Math.abs(c) > 0.5 ? 2.18 : 0.88, Math.abs(c) > 0.5 ? 0.88 : 2.18, 'sofa');
    for (const off of [-0.62, 0, 0.62]) {
      seatLocalSlots.push({
        x: sx + off * c + 0.09 * s,
        z: sz - off * s + 0.09 * c,
        approachX: sx + off * c + 0.85 * s,
        approachZ: sz - off * s + 0.85 * c,
        seatY: flY + 0.415,
        rotY,
        category: 'sofa'
      });
    }
  };
  const addArmchairSlot = (ax: number, az: number, rotY: number) => {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    addBox(ax, az, 0.76, 0.76, 'armchair');
    seatLocalSlots.push({
      x: ax + 0.09 * s,
      z: az + 0.09 * c,
      approachX: ax + 0.72 * s,
      approachZ: az + 0.72 * c,
      seatY: flY + 0.415,
      rotY,
      category: 'armchair'
    });
  };
  const addPartWall = (x1: number, z1: number, x2: number, z2: number, dList: Array<number | DoorOpeningSpec> = []) => {
    buildWallWithDoorOpening(interiorGroup, x1, z1, x2, z2, flY, partH, p, dList, solidBoxes, doors);
  };

  // Helper to convert local wall coordinate to offset along each exterior wall (back: -halfW..+halfW, left/right: -halfD..+halfD)
  const addExtWin = (wall: WallSide, localCoord: number, w: number, h: number, sillY = 1.02, frosted = false) => {
    if (wall === 'back') exteriorWindows.back.push({ offset: localCoord + bodyW * 0.5, w, h, sillY, frosted });
    else if (wall === 'left') exteriorWindows.left.push({ offset: localCoord + bodyD * 0.5, w, h, sillY, frosted });
    else if (wall === 'right') exteriorWindows.right.push({ offset: localCoord + bodyD * 0.5, w, h, sillY, frosted });
  };
  const registerBath = (cfg: BathroomConfig) => {
    const res = buildBathroom(interiorGroup, cfg, p);
    bathroomLocalSlots.push(res.slot);
    standLocalSlots.push({ x: res.slot[0], z: res.slot[1], rotY: 0, category: 'bathroom' });
    addExtWin(res.extWindow.wall, res.extWindow.pos, 0.72, 0.54, 1.46, true);
  };

  // Solid perimeter wall colliders (front wall leaves clean 1.5m open gap at center x=-0.75..+0.75 for main door!)
  addBox(0, -halfD - wallT * 0.5, bodyW, wallT, 'extBack');
  addBox(-halfW - wallT * 0.5, 0, wallT, bodyD, 'extLeft');
  addBox(halfW + wallT * 0.5, 0, wallT, bodyD, 'extRight');
  addBox((-halfW - 0.75) * 0.5, halfD + wallT * 0.5, halfW - 0.75, wallT, 'extFrontL');
  if (spec.hasHujra) {
    // Large compound front-right has a second direct doorway into Hujra at x=+6.8 (gap x=+6.27..+7.33)!
    addBox((0.75 + 6.27) * 0.5, halfD + wallT * 0.5, 6.27 - 0.75, wallT, 'extFrontR1');
    addBox((7.33 + halfW) * 0.5, halfD + wallT * 0.5, halfW - 7.33, wallT, 'extFrontR2');
  } else {
    addBox((0.75 + halfW) * 0.5, halfD + wallT * 0.5, halfW - 0.75, wallT, 'extFrontR');
  }

  let bukX = -1.3;
  let bukZ = -1.25;
  const kitchenLocalZ = -halfD + 0.72;

  if (tier === 'small') {
    const splitX = -1.6;
    const bathZ = -1.2;
    addPartWall(splitX, -halfD, splitX, halfD, [{ offset: halfD + 2.2, swingDir: -1 }]);
    addPartWall(-halfW, bathZ, splitX, bathZ, [{ offset: 2.2, swingDir: 1 }]);
    registerBath({ x0: -halfW, z0: -halfD, x1: splitX, z1: bathZ, floorY: flY, hasShower: true, doorWall: 'front', doorPos: -halfW + 2.2, exteriorWall: 'back' });

    // Bedroom Suite (desk inset >=0.2m from walls; exterior window at z=+2.8 clear of Karakoram painting at z=+0.45!)
    buildBed(interiorGroup, -4.55, flY, 0.45, Math.PI / 2, p.duvetCrimson, true, p);
    addDoubleBedSlots(-4.55, 0.45, Math.PI / 2);
    // Small woven floor mattress + pillow beside the bed for child resident (zero sleeping on bare floorboards!)
    bx(interiorGroup, 1.38, 0.08, 0.78, -4.55, flY + 0.04, 2.38, p.mattress);
    bx(interiorGroup, 0.94, 0.095, 0.72, -4.34, flY + 0.048, 2.38, p.duvetPine);
    bx(interiorGroup, 0.28, 0.08, 0.46, -5.06, flY + 0.1, 2.38, p.mattress);
    sleepLocalSlots.push({
      x: -4.55,
      z: 2.38,
      pillowX: -5.06,
      pillowZ: 2.38,
      footX: -3.94,
      footZ: 2.38,
      approachX: -3.32,
      approachZ: 2.38,
      bedTopY: flY + 0.1,
      rotY: -Math.PI / 2
    });
    addBox(-4.55, 2.38, 1.4, 0.8, 'childMattress');
    buildSandook(interiorGroup, -3.1, flY, 0.45, Math.PI / 2, p);
    addBox(-3.1, 0.45, 0.48, 0.98, 'sandook');
    buildWardrobe(interiorGroup, -4.95, flY, halfD - 0.42, Math.PI, p);
    addBox(-4.95, halfD - 0.42, 1.2, 0.58, 'wardrobe');
    buildDeskSet(interiorGroup, -3.15, flY, halfD - 0.52, Math.PI, p);
    addBox(-3.15, halfD - 0.52, 1.15, 0.62, 'desk');
    buildPottedPlant(interiorGroup, -5.25, flY, 3.15, 0.88, p);
    addExtWin('left', 2.75, 1.15, 0.92);
    bedLocalSlots.push([-4.55, 0.45]);

    buildKitchenUnit(interiorGroup, 2.05, -halfD, flY, 4.4, false, p);
    addBox(2.05, -halfD + 0.34, 4.4, 0.68, 'kitchen');
    standLocalSlots.push({ x: 2.05, z: -halfD + 1.05, rotY: Math.PI, category: 'kitchen' });
    addExtWin('back', 1.05, 0.92, 0.76, 1.38);
    buildDiningSet(interiorGroup, 3.25, flY, -2.05, 0, 4, p, seatLocalSlots, solidBoxes);

    bukX = -0.92;
    bukZ = -0.65;
    buildBukhari(interiorGroup, bukX, flY, bukZ, -1, 0, p);
    addBox(bukX + 0.2, bukZ, 1.66, 1.26, 'bukhari');

    buildRug(interiorGroup, 2.65, 2.25, 3.45, flY, 2.25, p.rug, p);
    buildSofa(interiorGroup, 3.45, flY, 0.95, 0, 3, p);
    addSofaSeats(3.45, 0.95, 0);
    buildCoffeeTable(interiorGroup, 3.45, flY, 2.25, p);
    addBox(3.45, 2.25, 1.08, 0.62, 'coffeeTable');
    buildArmchair(interiorGroup, 1.85, flY, 2.15, Math.PI / 2, p);
    addArmchairSlot(1.85, 2.15, Math.PI / 2);
    buildTvConsole(interiorGroup, 3.45, flY, halfD - 0.34, Math.PI, p);
    addBox(3.45, halfD - 0.34, 1.65, 0.44, 'tvConsole');
    buildFloorLamp(interiorGroup, 4.95, flY, 0.95, p);
    buildPottedPlant(interiorGroup, 5.2, flY, 4.15, 0.95, p);
    buildEntryConsole(interiorGroup, 1.45, flY, halfD - 0.28, p);
    addBox(1.45, halfD - 0.28, 1.0, 0.34, 'entryConsole');
    addExtWin('right', 1.5, 1.2, 0.94);
  } else if (tier === 'medium') {
    const wingX = 3.4;
    const ensZ = -2.5;
    const guestX = 1.0;
    const guestZ = -3.8;

    addPartWall(-wingX, -halfD, -wingX, halfD, [{ offset: halfD + 2.4, swingDir: -1 }]);
    addPartWall(wingX, -halfD, wingX, halfD, [{ offset: halfD + 2.4, swingDir: 1 }]);
    addPartWall(-halfW, ensZ, -wingX, ensZ, [{ offset: 2.2, swingDir: 1 }]);
    addPartWall(wingX, ensZ, halfW, ensZ, [{ offset: 2.1, swingDir: 1 }]);
    addPartWall(guestX, -halfD, guestX, guestZ, []);
    addPartWall(guestX, guestZ, wingX, guestZ, [{ offset: 1.2, swingDir: 1 }]);
    addPartWall(-2.55, -2.0, -0.25, -2.0, []);

    buildKitchenUnit(interiorGroup, -1.2, -halfD, flY, 4.15, true, p);
    addBox(-1.2, -halfD + 0.34, 4.15, 0.68, 'kitchen');
    standLocalSlots.push({ x: -1.2, z: -halfD + 1.08, rotY: Math.PI, category: 'kitchen' });
    addExtWin('back', -2.18, 0.94, 0.78, 1.38);
    registerBath({ x0: guestX, z0: -halfD, x1: wingX, z1: guestZ, floorY: flY, hasShower: false, doorWall: 'front', doorPos: guestX + 1.2, exteriorWall: 'back' });

    bukX = -1.4;
    bukZ = -1.28;
    buildBukhari(interiorGroup, bukX, flY, bukZ, 0, -1, p);
    addBox(bukX + 0.2, bukZ, 1.66, 1.26, 'bukhari');

    buildRug(interiorGroup, 2.95, 2.35, 0.72, flY, 0.05, p.rug, p);
    buildSofa(interiorGroup, wingX - 0.56, flY, -0.05, -Math.PI / 2, 3, p);
    addSofaSeats(wingX - 0.56, -0.05, -Math.PI / 2);
    buildCoffeeTable(interiorGroup, 0.92, flY, -0.05, p);
    addBox(0.92, -0.05, 1.08, 0.62, 'coffeeTable');
    buildArmchair(interiorGroup, 0.92, flY, 1.25, Math.PI, p);
    addArmchairSlot(0.92, 1.25, Math.PI);
    buildArmchair(interiorGroup, 0.92, flY, -1.35, 0, p);
    addArmchairSlot(0.92, -1.35, 0);
    buildTvConsole(interiorGroup, -wingX + 0.36, flY, 0.15, Math.PI / 2, p);
    addBox(-wingX + 0.36, 0.15, 0.44, 1.65, 'tvConsole');
    buildBookshelf(interiorGroup, -wingX + 0.3, flY, 1.38, Math.PI / 2, p);
    addBox(-wingX + 0.3, 1.38, 0.36, 0.9, 'bookshelf');
    buildFloorLamp(interiorGroup, wingX - 0.45, flY, -1.45, p);
    buildPottedPlant(interiorGroup, wingX - 0.48, flY, 1.28, 0.95, p);

    buildDiningSet(interiorGroup, -1.58, flY, 4.25, 0, 6, p, seatLocalSlots, solidBoxes);
    buildEntryConsole(interiorGroup, 1.95, flY, halfD - 0.28, p);
    addBox(1.95, halfD - 0.28, 1.0, 0.34, 'entryConsole');

    // Master Bedroom 1
    buildBed(interiorGroup, -6.55, flY, 0.35, Math.PI / 2, p.duvetCrimson, true, p);
    addDoubleBedSlots(-6.55, 0.35, Math.PI / 2);
    buildSandook(interiorGroup, -4.95, flY, 0.35, Math.PI / 2, p);
    addBox(-4.95, 0.35, 0.48, 0.98, 'sandook');
    buildWardrobe(interiorGroup, -6.65, flY, halfD - 0.44, Math.PI, p);
    addBox(-6.65, halfD - 0.44, 1.2, 0.58, 'wardrobe');
    buildDeskSet(interiorGroup, -4.85, flY, halfD - 0.54, Math.PI, p);
    addBox(-4.85, halfD - 0.54, 1.15, 0.62, 'desk');
    buildArmchair(interiorGroup, -6.8, flY, 3.55, Math.PI * 0.35, p);
    addArmchairSlot(-6.8, 3.55, Math.PI * 0.35);
    buildPottedPlant(interiorGroup, -7.2, flY, 4.95, 0.9, p);
    addExtWin('left', 3.45, 1.25, 0.95);
    bedLocalSlots.push([-6.55, 0.35]);
    registerBath({ x0: -halfW, z0: -halfD, x1: -wingX, z1: ensZ, floorY: flY, hasShower: true, doorWall: 'front', doorPos: -halfW + 2.2, exteriorWall: 'back' });

    // Bedroom 2
    buildBed(interiorGroup, 6.55, flY, 0.35, -Math.PI / 2, p.duvetPine, true, p);
    addDoubleBedSlots(6.55, 0.35, -Math.PI / 2);
    buildSandook(interiorGroup, 4.95, flY, 0.35, -Math.PI / 2, p);
    addBox(4.95, 0.35, 0.48, 0.98, 'sandook');
    buildWardrobe(interiorGroup, 6.65, flY, halfD - 0.44, Math.PI, p);
    addBox(6.65, halfD - 0.44, 1.2, 0.58, 'wardrobe');
    buildDeskSet(interiorGroup, 4.85, flY, halfD - 0.54, Math.PI, p);
    addBox(4.85, halfD - 0.54, 1.15, 0.62, 'desk');
    buildArmchair(interiorGroup, 6.8, flY, 3.55, -Math.PI * 0.35, p);
    addArmchairSlot(6.8, 3.55, -Math.PI * 0.35);
    buildPottedPlant(interiorGroup, 7.2, flY, 4.95, 0.9, p);
    addExtWin('right', 3.45, 1.25, 0.95);
    bedLocalSlots.push([6.55, 0.35]);
    registerBath({ x0: wingX, z0: -halfD, x1: halfW, z1: ensZ, floorY: flY, hasShower: true, doorWall: 'front', doorPos: wingX + 2.1, exteriorWall: 'back' });
  } else if (tier === 'large') {
    const wingX = 4.0;
    const guestX = 1.2;
    const guestZ = -4.2;

    addPartWall(-wingX, -halfD, -wingX, halfD, [
      { offset: halfD - 1.5, swingDir: -1 },
      { offset: halfD + 2.2, swingDir: -1 }
    ]);
    // FIXED: Real interior doorway connecting Front-Right Hujra to central living hall at z = +2.85 (plus Rear Bed 3 at z = -1.5)!
    addPartWall(wingX, -halfD, wingX, halfD, [
      { offset: halfD - 1.5, swingDir: 1 },
      { offset: halfD + 2.85, swingDir: 1 }
    ]);
    addPartWall(-halfW, 0.0, -wingX, 0.0, []);
    addPartWall(-halfW, -4.2, -wingX, -4.2, [{ offset: 2.8, swingDir: 1 }]);
    addPartWall(-halfW, 4.3, -wingX, 4.3, [{ offset: 2.8, swingDir: -1 }]);
    addPartWall(wingX, 0.6, halfW, 0.6, []);
    addPartWall(wingX, -4.2, halfW, -4.2, [{ offset: 2.8, swingDir: 1 }]);
    addPartWall(guestX, -halfD, guestX, guestZ, []);
    addPartWall(guestX, guestZ, wingX, guestZ, [{ offset: 1.4, swingDir: 1 }]);
    addPartWall(-2.9, -2.3, -0.5, -2.3, []);

    buildKitchenUnit(interiorGroup, -1.4, -halfD, flY, 4.9, true, p);
    addBox(-1.4, -halfD + 0.34, 4.9, 0.68, 'kitchen');
    standLocalSlots.push({ x: -1.4, z: -halfD + 1.08, rotY: Math.PI, category: 'kitchen' });
    addExtWin('back', -2.55, 0.96, 0.78, 1.38);
    registerBath({ x0: guestX, z0: -halfD, x1: wingX, z1: guestZ, floorY: flY, hasShower: false, doorWall: 'front', doorPos: guestX + 1.4, exteriorWall: 'back' });

    bukX = -1.7;
    bukZ = -1.58;
    buildBukhari(interiorGroup, bukX, flY, bukZ, 0, -1, p);
    addBox(bukX + 0.2, bukZ, 1.66, 1.26, 'bukhari');

    buildRug(interiorGroup, 3.3, 2.55, 1.15, flY, 0.85, p.rug, p);
    buildSofa(interiorGroup, wingX - 0.56, flY, 0.85, -Math.PI / 2, 3, p);
    addSofaSeats(wingX - 0.56, 0.85, -Math.PI / 2);
    buildCoffeeTable(interiorGroup, 1.35, flY, 0.85, p);
    addBox(1.35, 0.85, 1.08, 0.62, 'coffeeTable');
    buildArmchair(interiorGroup, 1.35, flY, -0.55, 0, p);
    addArmchairSlot(1.35, -0.55, 0);
    buildArmchair(interiorGroup, 1.35, flY, 2.25, Math.PI, p);
    addArmchairSlot(1.35, 2.25, Math.PI);
    buildTvConsole(interiorGroup, -wingX + 0.36, flY, 0.45, Math.PI / 2, p);
    addBox(-wingX + 0.36, 0.45, 0.44, 1.65, 'tvConsole');
    buildFloorLamp(interiorGroup, wingX - 0.45, flY, -0.65, p);
    buildPottedPlant(interiorGroup, wingX - 0.48, flY, 4.95, 1.0, p);
    // Moved hall bookshelf to z=+5.65 so the Hujra doorway at z=+2.85 has full 1.4m clearance!
    buildBookshelf(interiorGroup, wingX - 0.32, flY, 5.65, -Math.PI / 2, p);
    addBox(wingX - 0.32, 5.65, 0.36, 0.9, 'bookshelf');
    buildDiningSet(interiorGroup, -1.85, flY, 4.55, 0, 8, p, seatLocalSlots, solidBoxes);
    buildEntryConsole(interiorGroup, 2.25, flY, halfD - 0.28, p);
    addBox(2.25, halfD - 0.28, 1.0, 0.34, 'entryConsole');

    // Bedroom 1 (Rear-Left) + En-Suite 1
    buildBed(interiorGroup, -8.5, flY, -2.0, Math.PI / 2, p.duvetCrimson, true, p);
    addDoubleBedSlots(-8.5, -2.0, Math.PI / 2);
    buildWardrobe(interiorGroup, -6.7, flY, -0.54, Math.PI, p);
    addBox(-6.7, -0.54, 1.2, 0.58, 'wardrobe');
    buildDeskSet(interiorGroup, -5.3, flY, -3.55, 0, p);
    addBox(-5.3, -3.55, 1.15, 0.62, 'desk');
    buildPottedPlant(interiorGroup, -9.15, flY, -0.5, 0.85, p);
    bedLocalSlots.push([-8.5, -2.0]);
    registerBath({ x0: -halfW, z0: -halfD, x1: -wingX, z1: -4.2, floorY: flY, hasShower: true, doorWall: 'front', doorPos: -halfW + 2.8, exteriorWall: 'back' });

    // Bedroom 2 (Front-Left) + En-Suite 2
    buildBed(interiorGroup, -8.5, flY, 2.15, Math.PI / 2, p.duvetPine, true, p);
    addDoubleBedSlots(-8.5, 2.15, Math.PI / 2);
    buildSandook(interiorGroup, -6.7, flY, 2.15, Math.PI / 2, p);
    addBox(-6.7, 2.15, 0.48, 0.98, 'sandook');
    buildDeskSet(interiorGroup, -5.6, flY, 0.62, 0, p);
    addBox(-5.6, 0.62, 1.15, 0.62, 'desk');
    buildPottedPlant(interiorGroup, -9.15, flY, 0.62, 0.85, p);
    bedLocalSlots.push([-8.5, 2.15]);
    registerBath({ x0: -halfW, z0: 4.3, x1: -wingX, z1: halfD, floorY: flY, hasShower: true, doorWall: 'back', doorPos: -halfW + 2.8, exteriorWall: 'left' });

    // Bedroom 3 (Rear-Right) + En-Suite 3
    buildBed(interiorGroup, 8.5, flY, -1.8, -Math.PI / 2, p.duvetCrimson, true, p);
    addDoubleBedSlots(8.5, -1.8, -Math.PI / 2);
    buildWardrobe(interiorGroup, 6.7, flY, 0.05, Math.PI, p);
    addBox(6.7, 0.05, 1.2, 0.58, 'wardrobe');
    buildDeskSet(interiorGroup, 5.3, flY, -3.55, 0, p);
    addBox(5.3, -3.55, 1.15, 0.62, 'desk');
    buildPottedPlant(interiorGroup, 9.15, flY, 0.05, 0.85, p);
    bedLocalSlots.push([8.5, -1.8]);
    registerBath({ x0: wingX, z0: -halfD, x1: halfW, z1: -4.2, floorY: flY, hasShower: true, doorWall: 'front', doorPos: wingX + 2.8, exteriorWall: 'back' });

    // Front-Right Guest Hujra (interior doorway at x=+4.0, z=+2.85 + front veranda door at x=+6.8, z=+7.26!)
    buildHujraDivan(interiorGroup, wingX, 0.6, halfW, halfD, flY, p);
    addBox(6.75, 3.68, 1.5, 0.78, 'hujraTable');
    // Diwan cushions top = flY + 0.44m, nudged +0.05m forward from backrest bolsters toward tea table (6.78, 3.68)
    seatLocalSlots.push(
      { x: 6.0, z: 1.17, approachX: 6.0, approachZ: 2.05, seatY: flY + 0.44, rotY: 0, category: 'hujra' },
      { x: 7.2, z: 1.17, approachX: 7.2, approachZ: 2.05, seatY: flY + 0.44, rotY: 0, category: 'hujra' },
      { x: 9.19, z: 3.15, approachX: 8.35, approachZ: 3.15, seatY: flY + 0.44, rotY: -Math.PI / 2, category: 'hujra' },
      { x: 9.19, z: 4.45, approachX: 8.35, approachZ: 4.45, seatY: flY + 0.44, rotY: -Math.PI / 2, category: 'hujra' }
    );
    addExtWin('right', 3.45, 1.3, 0.95);
    floorDiningLocalSlots.push([6.85, 3.45]);
  } else {
    // 4TH HOUSE TYPE: OLD TRADITIONAL HUNZA HERITAGE HOUSE (HA)
    for (const px of [-2.15, 2.15]) {
      for (const pz of [-1.85, 1.45]) {
        bx(interiorGroup, 0.24, partH, 0.24, px, flY + partH * 0.5, pz, p.catorWood, true);
        bx(interiorGroup, 0.38, 0.14, 0.38, px, flY + partH - 0.14, pz, p.carved);
        addBox(px, pz, 0.28, 0.28, 'pillar');
      }
    }
    bx(interiorGroup, 4.55, 0.16, 0.22, 0, flY + partH - 0.08, -1.85, p.catorWood);
    bx(interiorGroup, 4.55, 0.16, 0.22, 0, flY + partH - 0.08, 1.45, p.catorWood);
    bx(interiorGroup, 0.22, 0.16, 3.55, -2.15, flY + partH - 0.08, -0.2, p.catorWood);
    bx(interiorGroup, 0.22, 0.16, 3.55, 2.15, flY + partH - 0.08, -0.2, p.catorWood);

    buildRug(interiorGroup, 0.92, 1.55, 0, flY, 4.42, p.runnerRug, p);
    bukX = 0.0;
    bukZ = -0.25;
    bx(interiorGroup, 1.85, 0.06, 1.85, bukX, flY + 0.03, bukZ, p.rusticStone);
    buildBukhari(interiorGroup, bukX, flY + 0.05, bukZ, 0, 0, p, true);
    addBox(bukX, bukZ, 1.45, 1.45, 'bukhari');

    buildManPlatform(interiorGroup, -5.25, 0.15, 2.65, 6.6, flY, 'left', p, false);
    buildManPlatform(interiorGroup, 5.25, 0.85, 2.65, 5.2, flY, 'right', p, false);
    buildManPlatform(interiorGroup, -1.65, -4.35, 4.2, 2.25, flY, 'back', p, true);
    bedLocalSlots.push([-5.25, 0.15], [5.25, 0.85], [-1.65, -4.35]);
    // Exact pillowPos (at bolster edge!) & footPos (strictly inside green quilted mattress!) — bedTopY = flY + 0.28 + 0.175 = flY + 0.455
    sleepLocalSlots.push(
      // Left platform (bolsters on left x = -6.20, foot on right x = -4.30)
      { x: -5.25, z: -0.45, pillowX: -6.12, pillowZ: -0.45, footX: -4.38, footZ: -0.45, approachX: -3.45, approachZ: -0.45, bedTopY: flY + 0.455, rotY: -Math.PI / 2 },
      { x: -5.25, z: 0.75, pillowX: -6.12, pillowZ: 0.75, footX: -4.38, footZ: 0.75, approachX: -3.45, approachZ: 0.75, bedTopY: flY + 0.455, rotY: -Math.PI / 2 },
      // Right platform (bolsters on right x = +6.20, foot on left x = +4.30)
      { x: 5.25, z: 0.25, pillowX: 6.12, pillowZ: 0.25, footX: 4.38, footZ: 0.25, approachX: 3.45, approachZ: 0.25, bedTopY: flY + 0.455, rotY: Math.PI / 2 },
      { x: 5.25, z: 1.45, pillowX: 6.12, pillowZ: 1.45, footX: 4.38, footZ: 1.45, approachX: 3.45, approachZ: 1.45, bedTopY: flY + 0.455, rotY: Math.PI / 2 },
      // Back platform (bolsters on back z = -5.20, foot toward front z = -3.50)
      { x: -2.0, z: -4.35, pillowX: -2.0, pillowZ: -5.12, footX: -2.0, footZ: -3.55, approachX: -2.0, approachZ: -2.85, bedTopY: flY + 0.455, rotY: 0 },
      { x: -1.1, z: -4.35, pillowX: -1.1, pillowZ: -5.12, footX: -1.1, footZ: -3.55, approachX: -1.1, approachZ: -2.85, bedTopY: flY + 0.455, rotY: 0 }
    );
    addBox(-5.25, 0.15, 2.65, 6.6, 'manL');
    addBox(5.25, 0.85, 2.65, 5.2, 'manR');
    addBox(-1.65, -4.35, 4.2, 2.25, 'manB');

    buildTraditionalFloorSeating(interiorGroup, 0.0, 2.55, flY, p);
    addBox(0.0, 2.55, 1.5, 0.86, 'choki');
    for (const [ox, oz, ry] of [
      [-1.1, 0, Math.PI / 2],
      [1.1, 0, -Math.PI / 2],
      [-0.45, -0.78, 0],
      [0.45, -0.78, 0],
      [-0.45, 0.78, Math.PI],
      [0.45, 0.78, Math.PI]
    ] as const) {
      // Exact dastarkhwan cushion top = flY + 0.095m, nudged +0.05m toward choki center
      seatLocalSlots.push({
        x: ox + 0.05 * Math.sin(ry),
        z: 2.55 + oz + 0.05 * Math.cos(ry),
        approachX: ox * 1.15,
        approachZ: 2.55 + oz * 1.15,
        seatY: flY + 0.095,
        rotY: ry,
        category: 'dastarkhwan'
      });
    }
    floorDiningLocalSlots.push([0.0, 2.55]);

    for (const [nx, nz, side] of [
      [-halfW + 0.12, -2.2, 1],
      [-halfW + 0.12, 2.4, 1],
      [halfW - 0.12, 2.4, -1]
    ] as const) {
      bx(interiorGroup, 0.16, 0.68, 0.72, nx, flY + 1.48, nz, p.catorWood);
      bx(interiorGroup, 0.12, 0.56, 0.6, nx + side * 0.03, flY + 1.48, nz, p.rusticStone);
      cyl(interiorGroup, 0.06, 0.16, nx + side * 0.05, flY + 1.3, nz - 0.14, p.copper);
      cyl(interiorGroup, 0.055, 0.13, nx + side * 0.05, flY + 1.29, nz + 0.14, p.brass);
    }
    addExtWin('left', 0.15, 0.88, 0.68, 1.15);
    addExtWin('right', 0.45, 0.88, 0.68, 1.15);
    addExtWin('back', -1.65, 0.92, 0.68, 1.15);

    buildSandook(interiorGroup, -5.25, flY, -5.25, 0, p);
    buildSandook(interiorGroup, -4.15, flY, -5.25, 0, p);
    addBox(-4.7, -5.25, 2.1, 0.48, 'sandooks');
    bx(interiorGroup, 2.15, 0.62, 0.65, 2.15, flY + 0.31, -halfD + 0.38, p.rusticStone, true);
    addBox(2.15, -halfD + 0.38, 2.15, 0.68, 'hearthCounter');
    standLocalSlots.push({ x: 2.15, z: -halfD + 1.1, rotY: Math.PI, category: 'kitchen' });
    bx(interiorGroup, 2.22, 0.06, 0.7, 2.15, flY + 0.64, -halfD + 0.38, p.slateHearth);
    cyl(interiorGroup, 0.14, 0.24, 1.6, flY + 0.78, -halfD + 0.38, p.terracotta);
    cyl(interiorGroup, 0.09, 0.28, 2.05, flY + 0.8, -halfD + 0.38, p.copper);
    cyl(interiorGroup, 0.15, 0.28, 2.55, flY + 0.8, -halfD + 0.38, p.terracotta);
    cyl(interiorGroup, 0.17, 0.34, 0.82, flY + 0.17, -halfD + 0.42, p.terracotta);
    bx(interiorGroup, 0.76, 0.52, 0.48, 0.95, flY + 0.26, -halfD + 1.05, p.catorWood);
    addBox(0.95, -halfD + 1.05, 0.76, 0.48, 'flourChest');
    bx(interiorGroup, 1.9, 0.05, 0.24, 2.15, flY + 1.48, -halfD + 0.16, p.catorWood);

    addPartWall(3.6, -halfD, 3.6, -2.55, [{ offset: 1.55, swingDir: -1, hingeSide: 'start' }]);
    addPartWall(3.6, -2.55, halfW, -2.55, []);
    registerBath({ x0: 3.6, z0: -halfD, x1: halfW, z1: -2.55, floorY: flY, hasShower: true, doorWall: 'left', doorPos: -halfD + 1.55, exteriorWall: 'back' });
  }

  activeSolidOut = null;
  return {
    bukhariLocalX: bukX,
    bukhariLocalZ: bukZ,
    kitchenLocalZ,
    bedLocalSlots,
    bathroomLocalSlots,
    floorDiningLocalSlots,
    sleepLocalSlots,
    seatLocalSlots,
    standLocalSlots,
    solidBoxes,
    doors,
    exteriorWindows
  };
}
