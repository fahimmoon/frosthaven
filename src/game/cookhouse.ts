import * as THREE from 'three';
import {
  CookhouseData,
  CookhouseUpgradeKey,
  CookhouseUpgradeState,
  InteriorLevel,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';
import { getCookhouseSizeSpec } from './simulation';

const BK_BOOTH_TABLES: ReadonlyArray<{ x: number; z: number }> = [
  { x: -2.18, z: 1.48 },
  { x: -0.68, z: 1.48 },
  { x: 1.98, z: 1.48 },
  { x: 2.15, z: 0.16 }
];

function createBurgerKingSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  // Warm dark charcoal signboard background with glowing flame-orange border
  ctx.fillStyle = '#1b2028';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f07822';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  // Subtle red flame accent bar along bottom
  ctx.fillStyle = '#c92a2a';
  ctx.fillRect(14, 126, 484, 18);
  // Crisp bold "BURGER KING" lettering
  ctx.fillStyle = '#ffbe4f';
  ctx.font = '900 62px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BURGER KING', 256, 70);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStoreWindow(
  width: number,
  height: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, height + 0.14, 0.11), frameMat);
  g.add(frame);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.14), glassMat);
  g.add(glass);
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, height, 0.16), frameMat);
  g.add(vBar);
  return g;
}

/**
 * Computes exact local Burger King red-booth dining coordinates (16 spacious seats,
 * keeping clear aisles to the front door, order counter, and washroom!).
 */
export function getCookhouseDiningSeat(
  dinerIndex: number,
  _totalVillagePop: number,
  _diningLevel = 1
): { x: number; z: number; rotY: number } {
  const table = BK_BOOTH_TABLES[Math.floor(dinerIndex / 4) % BK_BOOTH_TABLES.length];
  const inTable = dinerIndex % 4;
  const isNorth = inTable < 2;
  const col = inTable % 2;
  const seatX = table.x + (col === 0 ? -0.32 : 0.32);
  const seatZ = table.z + (isNorth ? -0.44 : 0.44);
  const rotY = isNorth ? 0 : Math.PI;
  return { x: seatX, z: seatZ, rotY };
}

/**
 * Computes exact local Burger King crew work slots inside the Commercial Kitchen,
 * Front Order Counter, and Walk-In Cold Store!
 */
export function getCookhouseWorkSlot(
  slotIdx: number,
  isServing: boolean,
  _totalVillagePop: number,
  _diningLevel = 1
): { x: number; z: number; rotY: number } {
  if (isServing) {
    const xs = [-1.25, -2.05, -0.78, -2.65];
    return {
      x: xs[slotIdx % xs.length],
      z: -0.18,
      rotY: 0 // facing +Z toward dining hall & customers
    };
  }
  const slots = [
    { x: -2.42, z: -1.28, rotY: Math.PI }, // Flame-Broiler Grill
    { x: -1.18, z: -1.28, rotY: Math.PI }, // Commercial Deep Fryer
    { x: -1.62, z: -0.18, rotY: 0 }, // Front Order Counter & POS
    { x: 0.48, z: -1.42, rotY: -Math.PI / 2 }, // Walk-In Cold Store / Pantry
    { x: -2.72, z: -0.62, rotY: -Math.PI / 2 } // Whopper Assembly Station
  ];
  return slots[slotIdx % slots.length];
}

function disposeGroupGeometries(g: THREE.Group): void {
  g.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry?.dispose();
    }
  });
  while (g.children.length > 0) {
    g.remove(g.children[0]);
  }
}

/**
 * Flagship Modern 24/7 Burger King Restaurant:
 * - Signature matte-charcoal & warm cedar facade with illuminated flame-orange/red fascia & 3D Crown-Bun rooftop emblem
 * - 4 Dedicated Partitioned Interior Rooms (7.20 × 5.20 m, zero road/sidewalk overlap):
 *   1. Flame-Broiler Kitchen & Front Order Counter (digital menu boards, dual POS, sizzling grill, deep fryer)
 *   2. Enclosed Walk-In Cold Store / Pantry Room (-4°C display, bun & beef racks)
 *   3. Enclosed Customer & Staff Washroom (door opens from inside, toilet, vanity sink, backlit mirror, hand dryer)
 *   4. Modern Burger King Dining Hall (red booths, oak tables, self-order kiosks, soda fountain)
 * - Zero per-building PointLights -> locked 60 FPS!
 */
export class CookhouseActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly diningGroup = new THREE.Group();
  readonly mealTrayGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly roofAlertBeacon = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly bkOrangeMat: THREE.MeshStandardMaterial;
  private readonly bkRedMat: THREE.MeshStandardMaterial;
  private readonly bkBunMat: THREE.MeshStandardMaterial;
  private readonly bkGreenMat: THREE.MeshStandardMaterial;
  private readonly bkBoothRedMat: THREE.MeshStandardMaterial;
  private readonly chromeMat: THREE.MeshStandardMaterial;
  private readonly porcelainMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly flameGoldMat: THREE.MeshStandardMaterial;
  private readonly steamMat: THREE.MeshBasicMaterial;
  private readonly roofAlertMat: THREE.MeshStandardMaterial;
  private readonly roofAlertRingMat: THREE.MeshBasicMaterial;

  private flames: THREE.Mesh[] = [];
  private prepKnife: THREE.Object3D | null = null;
  private workSpinFactor = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;
  private steamPuffs: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: CookhouseUpgradeState;
  private lastHallStage = -1;
  private lastDiningSignature = '';
  private lastMealVisualTier = -1;
  private expansionPop = 1;
  private chimneyLocalPos = new THREE.Vector3(-2.45, 5.15, -1.85);
  private roofOpenFactor = 0;

  private popTimers: Record<CookhouseUpgradeKey, number> = {
    kitchen: 1,
    dining: 1,
    serving: 1,
    larder: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<CookhouseUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      CookhouseUpgradeKey,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        ringMat: THREE.MeshBasicMaterial;
        baseY: number;
      }
    >
  > = {};

  constructor(data: CookhouseData, mats: BuildingMaterials, totalCitizens: number) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.6, data.z);

    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe8b8,
      emissive: 0xf7a23b,
      emissiveIntensity: 1.9,
      roughness: 0.22
    });
    this.bkOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xf07822,
      emissive: 0xc94e0c,
      emissiveIntensity: 0.95,
      roughness: 0.35
    });
    this.bkRedMat = new THREE.MeshStandardMaterial({
      color: 0xc92a2a,
      emissive: 0x7c1212,
      emissiveIntensity: 0.65,
      roughness: 0.42
    });
    this.bkBunMat = new THREE.MeshStandardMaterial({
      color: 0xf2a73b,
      emissive: 0xa65c08,
      emissiveIntensity: 0.45,
      roughness: 0.48
    });
    this.bkGreenMat = new THREE.MeshStandardMaterial({
      color: 0x3b8c47,
      roughness: 0.72
    });
    this.bkBoothRedMat = new THREE.MeshStandardMaterial({
      color: 0xb82e2a,
      roughness: 0.62
    });
    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd4dde6,
      roughness: 0.22,
      metalness: 0.88
    });
    this.porcelainMat = new THREE.MeshStandardMaterial({
      color: 0xf6f8fa,
      roughness: 0.24
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa63d,
      emissive: 0xff5a12,
      emissiveIntensity: 2.8
    });
    this.flameGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffe28a,
      emissive: 0xff9426,
      emissiveIntensity: 3.4
    });
    this.steamMat = new THREE.MeshBasicMaterial({
      color: 0xf7f9fc,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.roofAlertMat = new THREE.MeshStandardMaterial({
      color: 0xffd272,
      emissive: 0xf09d42,
      emissiveIntensity: 1.85,
      roughness: 0.25,
      metalness: 0.35,
      transparent: true,
      opacity: 0.95
    });
    this.roofAlertRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc66b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.diningGroup);
    this.contentGroup.add(this.mealTrayGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.contentGroup.add(this.roofAlertBeacon);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0, 0.56, 0.1);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.45, 0.08, 6.2)),
      new THREE.LineBasicMaterial({
        color: 0xf07822,
        transparent: true,
        opacity: 0.92
      })
    );
    selLines.position.set(0, 0.08, 0.25);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildRoofAlertBeacon();
    this.buildUpgradeBeacons();

    const spec = getCookhouseSizeSpec(totalCitizens, data.upgrades.dining);
    this.lastHallStage = spec.stage;
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
    this.rebuildDiningHall(data.upgrades.dining, totalCitizens);
    this.rebuildMealTrays(data.cookedMeals);
  }

  isRoofOpen(): boolean {
    return this.roofOpenFactor > 0.35;
  }

  setSelected(selected: boolean): void {
    this.selectionRing.visible = selected;
  }

  triggerCompletionPulse(): void {
    this.pulseTimer = 0;
    this.outputPop = 0.05;
  }

  getChimneyWorldPosition(target = new THREE.Vector3()): THREE.Vector3 {
    return target.copy(this.chimneyLocalPos).applyMatrix4(this.group.matrixWorld);
  }

  getFocusCenter(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(this.worldCenter);
  }

  private buildRoofAlertBeacon(): void {
    const g = this.roofAlertBeacon;
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), this.roofAlertMat);
    g.add(diamond);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.44, 18), this.roofAlertRingMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.18;
    g.add(halo);
    g.position.set(0, 4.9, 0.2);
    g.visible = false;
  }

  private buildUpgradeBeacons(): void {
    const spots: Array<{ key: CookhouseUpgradeKey; x: number; y: number; z: number }> = [
      { key: 'kitchen', x: -2.15, y: 2.3, z: -1.45 },
      { key: 'serving', x: -1.65, y: 2.2, z: 0.25 },
      { key: 'larder', x: 0.58, y: 2.2, z: -1.52 },
      { key: 'dining', x: 0.65, y: 2.2, z: 1.42 }
    ];
    for (const s of spots) {
      const grp = new THREE.Group();
      grp.position.set(s.x, s.y, s.z);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffd278,
        emissive: 0xf09d42,
        emissiveIntensity: 1.6,
        roughness: 0.25,
        transparent: true,
        opacity: 0.9
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mat);
      grp.add(gem);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffd278,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 14), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.12;
      grp.add(ring);
      grp.traverse((ch) => {
        ch.userData = {
          pickType: 'cookhouse_beacon',
          cookhouseId: this.id,
          upgradeKey: s.key
        };
      });
      this.beaconsGroup.add(grp);
      this.beaconMeshes[s.key] = { group: grp, mat, ringMat, baseY: s.y };
    }
    this.beaconsGroup.visible = false;
  }

  /**
   * Builds the iconic 3D Burger King Crown-Bun Emblem (golden top & bottom buns,
   * flame-red patty stripe, crisp green lettuce, glowing orange accent).
   */
  private createBurgerKingEmblem(scale: number, mats: {
    bun: THREE.Material;
    red: THREE.Material;
    orange: THREE.Material;
    green: THREE.Material;
    iron: THREE.Material;
  }): THREE.Group {
    const g = new THREE.Group();
    const backDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68 * scale, 0.68 * scale, 0.1 * scale, 18),
      mats.iron
    );
    backDisc.rotation.x = Math.PI / 2;
    g.add(backDisc);

    // Bottom toasted bun
    const botBun = new THREE.Mesh(
      new THREE.BoxGeometry(0.86 * scale, 0.16 * scale, 0.16 * scale),
      mats.bun
    );
    botBun.position.set(0, -0.26 * scale, 0.06 * scale);
    g.add(botBun);

    // Flame-broiled red-orange emblem core stripe
    const patty = new THREE.Mesh(
      new THREE.BoxGeometry(0.96 * scale, 0.22 * scale, 0.18 * scale),
      mats.red
    );
    patty.position.set(0, -0.02 * scale, 0.08 * scale);
    g.add(patty);

    // Lettuce green accent strip
    const lettuce = new THREE.Mesh(
      new THREE.BoxGeometry(0.92 * scale, 0.07 * scale, 0.17 * scale),
      mats.green
    );
    lettuce.position.set(0, 0.12 * scale, 0.07 * scale);
    g.add(lettuce);

    // Golden rounded top bun
    const topBun = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44 * scale, 0.46 * scale, 0.16 * scale, 16, 1, false, 0, Math.PI),
      mats.bun
    );
    topBun.rotation.z = Math.PI / 2;
    topBun.rotation.y = Math.PI / 2;
    topBun.scale.set(0.4, 1, 0.95);
    topBun.position.set(0, 0.17 * scale, 0.06 * scale);
    g.add(topBun);

    // Glowing orange crown ring accent
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.64 * scale, 0.045 * scale, 8, 22),
      mats.orange
    );
    ring.position.z = 0.06 * scale;
    g.add(ring);

    return g;
  }

  private rebuildShellAndRoof(u: CookhouseUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    this.roofMats = [];

    const m = this.mats;
    const bodyW = 7.2;
    const bodyD = 5.2;
    const bodyH = 2.65;
    const floorY = 0.42;
    const wallT = 0.2;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.55;

    // Cloned materials for smooth roof opacity cutaway
    const rDark = m.darkCladding.clone();
    const rSnow = m.snowRoof.clone();
    const rIron = m.iron.clone();
    const rSolar = m.solarPanel.clone();
    const rOrange = this.bkOrangeMat.clone();
    const rRed = this.bkRedMat.clone();
    const rBun = this.bkBunMat.clone();
    const rGreen = this.bkGreenMat.clone();
    const rLed = m.ledWarm.clone();
    this.roofMats = [rDark, rSnow, rIron, rSolar, rOrange, rRed, rBun, rGreen, rLed];

    // 1. Raised Architectural Concrete Plinth + Warm Oak Main Dining Floor
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.16, floorY, bodyD + 0.16), m.concrete);
    plinth.position.y = floorY / 2;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - 0.18, 0.08, bodyD - 0.18),
      m.interiorFloor
    );
    floorMesh.position.y = floorY + 0.04;
    floorMesh.receiveShadow = true;
    this.shellGroup.add(floorMesh);

    // 2. Modern Charcoal & Warm Cedar Exterior Walls (with interior plaster liners)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), m.darkCladding);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);

    const backLiner = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.28, bodyH - 0.12, 0.04), m.plasterWall);
    backLiner.position.set(0, wallY, -bodyD / 2 + wallT + 0.02);
    this.shellGroup.add(backLiner);

    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), m.darkCladding);
      sideWall.position.set(side * (bodyW / 2 - wallT / 2), wallY, 0);
      sideWall.castShadow = true;
      this.shellGroup.add(sideWall);

      const liner = new THREE.Mesh(new THREE.BoxGeometry(0.04, bodyH - 0.12, bodyD - 0.28), m.plasterWall);
      liner.position.set(side * (bodyW / 2 - wallT - 0.02), wallY, 0);
      this.shellGroup.add(liner);

      // Warm cedar wood accent panels on exterior side facades
      const cedarPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, bodyH - 0.45, bodyD - 1.2), m.timber);
      cedarPanel.position.set(side * (bodyW / 2 + 0.02), wallY, 0.1);
      this.shellGroup.add(cedarPanel);
    }

    // Front wall split around wide Glass Double Entry Doors (doorX = +0.55, gap = 1.26 m)
    const fLeftW = doorX - 0.63 + bodyW / 2; // 3.52 m
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), m.darkCladding);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    fLeft.castShadow = true;
    this.shellGroup.add(fLeft);

    const fRightW = bodyW / 2 - (doorX + 0.63); // 2.42 m
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), m.darkCladding);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    fRight.castShadow = true;
    this.shellGroup.add(fRight);

    const fHeader = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, wallT), m.darkCladding);
    fHeader.position.set(doorX, floorY + bodyH - 0.36, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fHeader);

    // Signature Burger King Illuminated Flame-Orange & Royal-Red PERIMETER Fascia Trim (4 thin exterior bars — NEVER blocks open ceiling!)
    const addPerimeterTrim = (yPos: number, h: number, mat: THREE.Material, pad: number) => {
      const fBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW + pad * 2, h, 0.08), mat);
      fBar.position.set(0, yPos, bodyD / 2 + pad);
      this.shellGroup.add(fBar);
      const bBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW + pad * 2, h, 0.08), mat);
      bBar.position.set(0, yPos, -bodyD / 2 - pad);
      this.shellGroup.add(bBar);
      const lBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, bodyD + pad * 2), mat);
      lBar.position.set(-bodyW / 2 - pad, yPos, 0);
      this.shellGroup.add(lBar);
      const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, bodyD + pad * 2), mat);
      rBar.position.set(bodyW / 2 + pad, yPos, 0);
      this.shellGroup.add(rBar);
    };
    addPerimeterTrim(floorY + bodyH - 0.14, 0.2, this.bkOrangeMat, 0.06);
    addPerimeterTrim(floorY + bodyH - 0.3, 0.07, this.bkRedMat, 0.08);

    // Illuminated Front "BURGER KING" Signboard mounted cleanly above the front storefront!
    const bkSignTex = createBurgerKingSignTexture();
    const bkSignMat = new THREE.MeshStandardMaterial({
      map: bkSignTex,
      emissiveMap: bkSignTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.3
    });
    const frontSign = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.62, 0.08), bkSignMat);
    frontSign.position.set(-1.35, floorY + bodyH + 0.12, bodyD / 2 + 0.08);
    this.shellGroup.add(frontSign);

    // Panoramic Storefront Windows
    const winFL = createStoreWindow(2.45, 1.55, m.iron, this.windowMat);
    winFL.position.set(-1.82, floorY + 1.25, bodyD / 2 + 0.02);
    this.shellGroup.add(winFL);

    const winFR = createStoreWindow(1.55, 1.55, m.iron, this.windowMat);
    winFR.position.set(2.38, floorY + 1.25, bodyD / 2 + 0.02);
    this.shellGroup.add(winFR);

    for (const side of [-1, 1]) {
      const sideWin = createStoreWindow(1.85, 1.35, m.iron, this.windowMat);
      sideWin.rotation.y = Math.PI / 2;
      sideWin.position.set(side * (bodyW / 2 + 0.03), floorY + 1.28, 0.65);
      this.shellGroup.add(sideWin);
    }

    // Modern Glass Double Entry Doors + Illuminated Burger King Entry Awning + Planters
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.92, 0.22), m.iron);
    doorFrame.position.set(doorX, floorY + 0.96, bodyD / 2 - 0.08);
    this.shellGroup.add(doorFrame);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.78, 0.1), this.windowMat);
    doorGlass.position.set(doorX, floorY + 0.94, bodyD / 2 - 0.08);
    this.shellGroup.add(doorGlass);
    const doorSplit = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.8, 0.14), m.iron);
    doorSplit.position.set(doorX, floorY + 0.94, bodyD / 2 - 0.06);
    this.shellGroup.add(doorSplit);

    const porch = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.36, 0.95), m.concrete);
    porch.position.set(doorX, 0.18, bodyD / 2 + 0.48);
    porch.receiveShadow = true;
    this.shellGroup.add(porch);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.16, 1.05), m.darkCladding);
    awning.position.set(doorX, floorY + 2.15, bodyD / 2 + 0.52);
    awning.castShadow = true;
    this.shellGroup.add(awning);
    const awningEdge = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.07, 0.06), this.bkOrangeMat);
    awningEdge.position.set(doorX, floorY + 2.15, bodyD / 2 + 1.04);
    this.shellGroup.add(awningEdge);

    // Compact Front Entry Burger King Emblem mounted over the entrance awning!
    const frontEmblem = this.createBurgerKingEmblem(0.62, {
      bun: this.bkBunMat,
      red: this.bkRedMat,
      orange: this.bkOrangeMat,
      green: this.bkGreenMat,
      iron: m.iron
    });
    frontEmblem.position.set(doorX, floorY + 2.58, bodyD / 2 + 0.98);
    this.shellGroup.add(frontEmblem);

    // Outdoor Storefront Evergreen Planters & Warm Bollards
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2c6449, roughness: 0.82 });
    for (const px of [-3.1, -0.75, 1.88, 3.1]) {
      const pBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.42), m.concrete);
      pBox.position.set(px, 0.18, bodyD / 2 + 0.36);
      this.shellGroup.add(pBox);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), bushMat);
      bush.position.set(px, 0.46, bodyD / 2 + 0.36);
      this.shellGroup.add(bush);
    }

    if (u.exterior >= 2) {
      for (const bx of [-3.42, 3.42]) {
        const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.62, 8), m.iron);
        bol.position.set(bx, 0.31, bodyD / 2 + 0.82);
        this.shellGroup.add(bol);
        const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.1, 8), this.bkOrangeMat);
        glow.position.set(bx, 0.56, bodyD / 2 + 0.82);
        this.shellGroup.add(glow);
      }
    }

    // 3. REMOVABLE MODERN BURGER KING ROOF + GIANT ILLUMINATED CROWN-BUN ROOFTOP SIGN!
    const roofW = bodyW + 0.64;
    const roofD = bodyD + 0.64;
    const roofBaseY = floorY + bodyH;

    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.24, roofD), rDark);
    roofSlab.position.set(0, roofBaseY + 0.12, 0);
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    this.roofGroup.add(roofSlab);

    const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.35, 0.12, roofD - 0.35), rSnow);
    roofSnow.position.set(0, roofBaseY + 0.28, 0);
    roofSnow.receiveShadow = true;
    this.roofGroup.add(roofSnow);

    // Rooftop Kitchen Stainless Exhaust Stack (above Flame-Broiler Grill!)
    const exhaustBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.76), rIron);
    exhaustBase.position.set(-2.45, roofBaseY + 0.52, -1.85);
    exhaustBase.castShadow = true;
    this.roofGroup.add(exhaustBase);
    const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.15, 10), rIron);
    exhaustPipe.position.set(-2.45, roofBaseY + 1.25, -1.85);
    this.roofGroup.add(exhaustPipe);
    this.chimneyLocalPos.set(-2.45, roofBaseY + 1.9, -1.85);

    // Rooftop Illuminated Burger King Crown-Bun Billboard Tower!
    const signPylon = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.38, 0.42), rDark);
    signPylon.position.set(0, roofBaseY + 0.44, 1.55);
    this.roofGroup.add(signPylon);
    const roofEmblem = this.createBurgerKingEmblem(u.exterior >= 3 ? 1.28 : 1.05, {
      bun: rBun,
      red: rRed,
      orange: rOrange,
      green: rGreen,
      iron: rIron
    });
    roofEmblem.position.set(0, roofBaseY + 1.24, 1.55);
    this.roofGroup.add(roofEmblem);

    // Rooftop Solar Panels & Commercial HVAC Unit (exterior >= 2)
    if (u.exterior >= 2) {
      for (const sx of [-1.2, 0.8, 2.2]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 1.55), rSolar);
        panel.position.set(sx, roofBaseY + 0.42, -0.55);
        panel.rotation.x = -0.14;
        this.roofGroup.add(panel);
      }
    }
    if (u.exterior >= 3) {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.55, 0.92), rIron);
      hvac.position.set(2.35, roofBaseY + 0.54, -1.55);
      this.roofGroup.add(hvac);
      const neonRim = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.08, 0.06, roofD + 0.08), rLed);
      neonRim.position.set(0, roofBaseY + 0.24, 0);
      this.roofGroup.add(neonRim);
    }

    const tagAll = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'cookhouse', cookhouseId: this.id };
      });
    };
    tagAll(this.shellGroup);
    tagAll(this.roofGroup);
  }

  /**
   * Builds all 3 Back-of-House Partitioned Rooms + Front Order Counter:
   * - Room 1: Commercial Flame-Broiler Kitchen & Front Order Counter (Back-Left)
   * - Room 2: Enclosed Walk-In Cold Store / Pantry Room (Back-Center)
   * - Room 3: Enclosed Customer & Staff Washroom / Restroom (Back-Right, door opens from inside!)
   */
  private rebuildInterior(u: CookhouseUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.flames = [];
    this.steamPuffs = [];
    this.prepKnife = null;

    const m = this.mats;
    const floorY = 0.46;
    const partH = 1.98;
    const tileMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe2, roughness: 0.42 });
    const kitchenFloorMat = new THREE.MeshStandardMaterial({ color: 0x3a424d, roughness: 0.65 });
    const coldFloorMat = new THREE.MeshStandardMaterial({ color: 0x8ea6ba, roughness: 0.35 });
    const counterDarkMat = new THREE.MeshStandardMaterial({ color: 0x242a33, roughness: 0.45 });
    const bunCrateMat = new THREE.MeshStandardMaterial({ color: 0xe6a844, roughness: 0.72 });
    const meatBoxMat = new THREE.MeshStandardMaterial({ color: 0xb53c34, roughness: 0.75 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x1e2c3a,
      emissive: 0xeb7824,
      emissiveIntensity: 0.85,
      roughness: 0.2
    });
    const kioskScreenMat = new THREE.MeshStandardMaterial({
      color: 0x1a3248,
      emissive: 0x2ca8e0,
      emissiveIntensity: 0.9,
      roughness: 0.2
    });

    // =========================================================================
    // ROOM 1: COMMERCIAL FLAME-BROILER KITCHEN (x: -3.40 .. -0.32, z: -2.40 .. +0.30)
    // =========================================================================
    const kitchenG = new THREE.Group();
    const kFloor = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.03, 2.7), kitchenFloorMat);
    kFloor.position.set(-1.86, floorY + 0.015, -1.05);
    kitchenG.add(kFloor);

    // Commercial Stainless Flame-Broiler Grill (back-left wall)
    const grillBody = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.86, 0.72), this.chromeMat);
    grillBody.position.set(-2.48, floorY + 0.43, -1.96);
    grillBody.castShadow = true;
    kitchenG.add(grillBody);

    const grillGrate = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.48), m.iron);
    grillGrate.position.set(-2.48, floorY + 0.88, -1.94);
    kitchenG.add(grillGrate);

    const flameBed = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.42), this.emberMat);
    flameBed.position.set(-2.48, floorY + 0.86, -1.94);
    kitchenG.add(flameBed);

    // Animated sizzling orange flames & burger patties on the Flame-Broiler!
    const pattyMat = new THREE.MeshStandardMaterial({ color: 0x5c2e18, roughness: 0.7 });
    for (let i = 0; i < 4; i++) {
      const px = -2.86 + i * 0.25;
      const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.035, 8), pattyMat);
      patty.position.set(px, floorY + 0.93, -1.92);
      kitchenG.add(patty);

      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 5), this.flameGoldMat);
      fl.position.set(px, floorY + 0.98, -1.96);
      kitchenG.add(fl);
      this.flames.push(fl);
    }

    // Stainless Exhaust Canopy Hood above Flame-Broiler + Rising Grill Steam Puffs
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.28, 0.82), this.chromeMat);
    hood.position.set(-2.48, floorY + 1.88, -1.94);
    kitchenG.add(hood);
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), this.steamMat);
      puff.position.set(-2.65 + s * 0.22, floorY + 1.18, -1.94);
      kitchenG.add(puff);
      this.steamPuffs.push({ mesh: puff, baseY: floorY + 1.15, phase: s * 0.33 });
    }

    // Commercial Deep Fryer Station (golden fries!) beside Flame-Broiler
    const fryer = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 0.72), this.chromeMat);
    fryer.position.set(-1.18, floorY + 0.43, -1.96);
    kitchenG.add(fryer);
    const oilVat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.46), this.bkBunMat);
    oilVat.position.set(-1.18, floorY + 0.87, -1.94);
    kitchenG.add(oilVat);
    for (const fx of [-1.34, -1.02]) {
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.28), m.iron);
      basket.position.set(fx, floorY + 0.94, -1.94);
      kitchenG.add(basket);
    }

    // Stainless Whopper Assembly & Prep Table along Left Wall with animated Chef Knife!
    const prepTable = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 1.32), this.chromeMat);
    prepTable.position.set(-3.04, floorY + 0.41, -0.78);
    kitchenG.add(prepTable);
    const cuttingBoard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.56), m.timber);
    cuttingBoard.position.set(-3.0, floorY + 0.84, -0.72);
    kitchenG.add(cuttingBoard);
    const knife = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.28), this.chromeMat);
    knife.position.set(-2.98, floorY + 0.92, -0.72);
    kitchenG.add(knife);
    this.prepKnife = knife;

    this.stationGroups.kitchen = kitchenG;
    this.interiorGroup.add(kitchenG);

    // =========================================================================
    // FRONT ORDER COUNTER, DIGITAL MENU BOARDS & SELF-ORDER KIOSKS (serving)
    // =========================================================================
    const servingG = new THREE.Group();
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.88, 0.58), counterDarkMat);
    counter.position.set(-1.82, floorY + 0.44, 0.26);
    counter.castShadow = true;
    servingG.add(counter);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.06, 0.66), m.timber);
    counterTop.position.set(-1.82, floorY + 0.91, 0.26);
    servingG.add(counterTop);

    const counterOrangeTrim = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.08, 0.04), this.bkOrangeMat);
    counterOrangeTrim.position.set(-1.82, floorY + 0.72, 0.56);
    servingG.add(counterOrangeTrim);

    // Dual POS Cash Registers on Front Counter
    for (const px of [-2.45, -1.25]) {
      const posStand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.22), m.iron);
      posStand.position.set(px, floorY + 1.06, 0.26);
      servingG.add(posStand);
      const posScreen = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.04), kioskScreenMat);
      posScreen.position.set(px, floorY + 1.18, 0.22);
      posScreen.rotation.x = -0.22;
      servingG.add(posScreen);
    }

    // 3 Overhead Illuminated Digital Menu Boards suspended above the Order Counter!
    for (const mx of [-2.55, -1.82, -1.09]) {
      const mBoard = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.42, 0.06), m.iron);
      mBoard.position.set(mx, floorY + 1.92, 0.22);
      servingG.add(mBoard);
      const mScreen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.07), screenMat);
      mScreen.position.set(mx, floorY + 1.92, 0.23);
      servingG.add(mScreen);
    }

    // Self-Order Digital Kiosks near Entrance (serving >= 2 adds 2nd kiosk!)
    const kioskXs = u.serving >= 2 ? [-3.12, -3.12] : [-3.12];
    const kioskZs = u.serving >= 2 ? [0.95, 1.55] : [1.15];
    for (let k = 0; k < kioskXs.length; k++) {
      const kBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.38, 0.42), counterDarkMat);
      kBody.position.set(kioskXs[k], floorY + 0.69, kioskZs[k]);
      servingG.add(kBody);
      const kSc = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.34), kioskScreenMat);
      kSc.position.set(kioskXs[k] + 0.12, floorY + 0.96, kioskZs[k]);
      servingG.add(kSc);
    }

    // Soda Fountain & Condiment Island along the Right Dining Wall
    const sodaBase = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.84, 1.05), counterDarkMat);
    sodaBase.position.set(3.16, floorY + 0.42, 1.12);
    servingG.add(sodaBase);
    const sodaMach = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.54), this.bkRedMat);
    sodaMach.position.set(3.18, floorY + 1.1, 1.12);
    servingG.add(sodaMach);

    this.stationGroups.serving = servingG;
    this.interiorGroup.add(servingG);

    // =========================================================================
    // ROOM 2: ENCLOSED WALK-IN COLD STORE / PANTRY (x: -0.28 .. +1.46, z: -2.40 .. -0.62)
    // =========================================================================
    const storeG = new THREE.Group();
    const sFloor = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.03, 1.78), coldFloorMat);
    sFloor.position.set(0.59, floorY + 0.015, -1.51);
    storeG.add(sFloor);

    // Partition walls enclosing the Cold Store (open doorway on left facing Kitchen!)
    const sWallFront = new THREE.Mesh(new THREE.BoxGeometry(1.78, partH, 0.12), m.plasterWall);
    sWallFront.position.set(0.59, floorY + partH / 2, -0.62);
    storeG.add(sWallFront);
    const sWallRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, partH, 1.82), m.plasterWall);
    sWallRight.position.set(1.46, floorY + partH / 2, -1.51);
    storeG.add(sWallRight);
    // Left wall with walk-in doorway opening into the kitchen
    const sWallLeftBack = new THREE.Mesh(new THREE.BoxGeometry(0.12, partH, 0.62), m.plasterWall);
    sWallLeftBack.position.set(-0.28, floorY + partH / 2, -2.09);
    storeG.add(sWallLeftBack);
    const sWallLeftFront = new THREE.Mesh(new THREE.BoxGeometry(0.12, partH, 0.36), m.plasterWall);
    sWallLeftFront.position.set(-0.28, floorY + partH / 2, -0.8);
    storeG.add(sWallLeftFront);

    // Cold-Store Digital Temperature Display (-4°C cyan LED) on front partition
    const tempDisp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.04), m.ledCyan);
    tempDisp.position.set(0.25, floorY + 1.56, -0.54);
    storeG.add(tempDisp);

    // Stainless Shelving Racks stacked with Frozen Beef Patty Boxes & Golden Bun Crates!
    for (const sy of [0.42, 0.96, 1.48]) {
      const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.42), this.chromeMat);
      shelfBack.position.set(0.62, floorY + sy, -2.14);
      storeG.add(shelfBack);

      // Beef patty & bun cartons on shelves
      const box1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.3), meatBoxMat);
      box1.position.set(0.18, floorY + sy + 0.14, -2.14);
      storeG.add(box1);
      const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.3), bunCrateMat);
      box2.position.set(0.64, floorY + sy + 0.14, -2.14);
      storeG.add(box2);
      if (u.larder >= 2) {
        const box3 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.3), meatBoxMat);
        box3.position.set(1.08, floorY + sy + 0.14, -2.14);
        storeG.add(box3);
      }
    }

    // Side freezer chest inside Walk-In Cold Store
    const freezerChest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 0.88), this.porcelainMat);
    freezerChest.position.set(1.14, floorY + 0.34, -1.24);
    storeG.add(freezerChest);

    this.stationGroups.larder = storeG;
    this.interiorGroup.add(storeG);

    // =========================================================================
    // ROOM 3: ENCLOSED CUSTOMER & STAFF WASHROOM (x: +1.52 .. +3.40, z: -2.40 .. -0.62)
    // =========================================================================
    const bathG = new THREE.Group();
    const bFloor = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.03, 1.78), tileMat);
    bFloor.position.set(2.46, floorY + 0.015, -1.51);
    bathG.add(bFloor);

    // Front washroom partition wall with interior doorway opening from inside Dining Hall (x = +2.05)
    const bWallL = new THREE.Mesh(new THREE.BoxGeometry(0.24, partH, 0.12), m.plasterWall);
    bWallL.position.set(1.62, floorY + partH / 2, -0.62);
    bathG.add(bWallL);
    const bWallR = new THREE.Mesh(new THREE.BoxGeometry(0.92, partH, 0.12), m.plasterWall);
    bWallR.position.set(2.94, floorY + partH / 2, -0.62);
    bathG.add(bWallR);
    // Open wooden washroom door hinged inward into the washroom!
    const bathDoor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.72, 0.66), m.timber);
    bathDoor.position.set(1.76, floorY + 0.86, -0.98);
    bathG.add(bathDoor);
    // Illuminated Restroom Sign on outer wall beside doorway
    const wcSign = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.04), kioskScreenMat);
    wcSign.position.set(2.68, floorY + 1.48, -0.54);
    bathG.add(wcSign);

    // Modern Porcelain Toilet & Privacy Stall Panel (back-left of washroom)
    const toiletTank = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.18), this.porcelainMat);
    toiletTank.position.set(2.05, floorY + 0.42, -2.18);
    bathG.add(toiletTank);
    const toiletBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 10), this.porcelainMat);
    toiletBowl.position.set(2.05, floorY + 0.18, -1.94);
    bathG.add(toiletBowl);
    const stallDiv = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.42, 0.86), counterDarkMat);
    stallDiv.position.set(2.44, floorY + 0.72, -1.94);
    bathG.add(stallDiv);

    // Floating Oak Handwash Vanity, Ceramic Sink, Backlit Mirror & Chrome Hand Dryer (right wall)
    const vanity = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.92), m.timber);
    vanity.position.set(3.16, floorY + 0.54, -1.52);
    bathG.add(vanity);
    const sink = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.09, 10), this.porcelainMat);
    sink.position.set(3.14, floorY + 0.78, -1.52);
    bathG.add(sink);
    const mirrorLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.58, 0.76), m.ledWarm);
    mirrorLed.position.set(3.36, floorY + 1.28, -1.52);
    bathG.add(mirrorLed);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.68), this.chromeMat);
    mirror.position.set(3.35, floorY + 1.28, -1.52);
    bathG.add(mirror);
    const handDryer = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.18), this.chromeMat);
    handDryer.position.set(3.32, floorY + 0.96, -0.88);
    bathG.add(handDryer);

    this.interiorGroup.add(bathG);

    const tagStation = (grp: THREE.Group, key: CookhouseUpgradeKey) => {
      grp.traverse((ch) => {
        ch.userData = { pickType: 'cookhouse_station', cookhouseId: this.id, upgradeKey: key };
      });
    };
    tagStation(kitchenG, 'kitchen');
    tagStation(servingG, 'serving');
    tagStation(storeG, 'larder');
  }

  /**
   * Builds Room 4: Modern Burger King Red-Booth Dining Hall (16 comfortable seats!)
   */
  private rebuildDiningHall(diningLevel: InteriorLevel, totalCitizens: number): void {
    const sig = `${diningLevel}-${Math.min(4, Math.max(2, Math.ceil(totalCitizens / 4)))}`;
    if (sig === this.lastDiningSignature) return;
    this.lastDiningSignature = sig;

    disposeGroupGeometries(this.diningGroup);

    const floorY = 0.46;
    const m = this.mats;
    const cupMat = new THREE.MeshStandardMaterial({ color: 0xd93025, roughness: 0.45 });
    const trayMat = new THREE.MeshStandardMaterial({ color: 0x2c323b, roughness: 0.55 });

    for (const t of BK_BOOTH_TABLES) {
      const tg = new THREE.Group();
      tg.position.set(t.x, floorY, t.z);

      // Sleek oak tabletop + black steel pedestal base
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.56), m.timber);
      top.position.y = 0.62;
      top.castShadow = true;
      tg.add(top);

      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 0.36), m.iron);
      ped.position.y = 0.3;
      tg.add(ped);

      // Iconic Burger King Red Upholstered Booth Benches on both sides (-Z and +Z)
      for (const side of [-1, 1]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 0.34), this.bkBoothRedMat);
        seat.position.set(0, 0.36, side * 0.46);
        tg.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.42, 0.09), this.bkBoothRedMat);
        back.position.set(0, 0.58, side * 0.6);
        tg.add(back);
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.3, 0.3), m.darkCladding);
        base.position.set(0, 0.15, side * 0.46);
        tg.add(base);
      }

      // Burger King meal trays & red soda cups on table (more detailed at Lv.2+)
      if (diningLevel >= 2) {
        for (const ox of [-0.28, 0.28]) {
          const tray = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.2), trayMat);
          tray.position.set(ox, 0.66, 0);
          tg.add(tray);
          const burger = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 8), this.bkBunMat);
          burger.position.set(ox - 0.05, 0.69, 0);
          tg.add(burger);
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.025, 0.1, 8), cupMat);
          cup.position.set(ox + 0.07, 0.72, 0);
          tg.add(cup);
        }
      }

      // Warm amber hanging pendant lamp glow at Lv.3
      if (diningLevel >= 3) {
        const pendant = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.12, 10), this.bkOrangeMat);
        pendant.position.set(0, 1.78, 0);
        tg.add(pendant);
      }

      this.diningGroup.add(tg);
    }

    this.stationGroups.dining = this.diningGroup;
    this.diningGroup.traverse((ch) => {
      ch.userData = { pickType: 'cookhouse_station', cookhouseId: this.id, upgradeKey: 'dining' };
    });
  }

  /**
   * Displays stacked fresh Whopper burger boxes & red fries cartons on the Front Order Counter!
   */
  private rebuildMealTrays(cookedMeals: number): void {
    const tier = Math.min(8, Math.ceil(cookedMeals / 2));
    if (tier === this.lastMealVisualTier) return;
    this.lastMealVisualTier = tier;

    disposeGroupGeometries(this.mealTrayGroup);
    if (tier <= 0) return;

    const floorY = 0.46;
    const trayMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.55 });
    for (let i = 0; i < tier; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const tx = -2.62 + col * 0.52;
      const ty = floorY + 0.96 + row * 0.12;
      const tz = 0.34;

      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.022, 0.22), trayMat);
      tray.position.set(tx, ty, tz);
      this.mealTrayGroup.add(tray);

      const burger = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.065, 8), this.bkBunMat);
      burger.position.set(tx - 0.06, ty + 0.04, tz);
      this.mealTrayGroup.add(burger);

      const fries = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.05), this.bkRedMat);
      fries.position.set(tx + 0.08, ty + 0.05, tz);
      this.mealTrayGroup.add(fries);
    }
  }

  update(
    dt: number,
    elapsed: number,
    data: CookhouseData,
    totalCitizens: number,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<CookhouseUpgradeKey, boolean>,
    recommendedKey: CookhouseUpgradeKey | null = null,
    needsExpansionAlert = false
  ): void {
    const keys: CookhouseUpgradeKey[] = ['kitchen', 'dining', 'serving', 'larder', 'exterior'];
    const spec = getCookhouseSizeSpec(totalCitizens, data.upgrades.dining);
    let changed = false;
    for (const k of keys) {
      if (data.upgrades[k] !== this.upgradeSnapshot[k]) {
        changed = true;
        this.upgradeSnapshot[k] = data.upgrades[k];
        this.popTimers[k] = 0.05;
      }
    }

    const stageChanged = spec.stage !== this.lastHallStage;
    if (stageChanged) {
      this.lastHallStage = spec.stage;
      this.expansionPop = 0.05;
    }

    if (changed || stageChanged) {
      this.rebuildShellAndRoof(data.upgrades);
      this.rebuildInterior(data.upgrades);
    }

    this.rebuildDiningHall(data.upgrades.dining, totalCitizens);
    this.rebuildMealTrays(data.cookedMeals);

    if (this.expansionPop < 1) {
      this.expansionPop = Math.min(1, this.expansionPop + dt * 2.8);
    }
    const popScale = this.expansionPop < 1 ? 1 + Math.sin(this.expansionPop * Math.PI) * 0.07 : 1;

    for (const k of keys) {
      if (this.popTimers[k] < 1) {
        this.popTimers[k] = Math.min(1, this.popTimers[k] + dt * 3.4);
        const grp = this.stationGroups[k];
        if (grp) {
          const t = this.popTimers[k];
          grp.scale.setScalar(t < 1 ? 1 + Math.sin(t * Math.PI) * 0.14 : 1);
        }
      }
    }

    const s = THREE.MathUtils.clamp(data.buildProgress, 0.05, 1);
    const eased = 1 - Math.pow(1 - s, 3);
    this.contentGroup.scale.set(popScale, eased * popScale, popScale);

    // Silky automatic roof cutaway on zoom
    const distToCam = cameraPos.distanceTo(this.worldCenter);
    const distToFocus = cameraTarget.distanceTo(this.worldCenter);
    const shouldReveal =
      forceRoofOpen || distToCam < 16.5 || (distToFocus < 5.5 && distToCam < 21.5);
    const targetOpen = shouldReveal ? 1 : 0;
    this.roofOpenFactor = THREE.MathUtils.lerp(
      this.roofOpenFactor,
      targetOpen,
      1 - Math.exp(-7.5 * dt)
    );

    if (this.roofOpenFactor < 0.015) {
      this.roofOpenFactor = 0;
      this.roofGroup.visible = true;
      this.roofGroup.position.y = 0;
      for (const rm of this.roofMats) {
        if (rm.transparent) {
          rm.transparent = false;
          rm.opacity = 1;
          rm.depthWrite = true;
          rm.needsUpdate = true;
        }
      }
    } else if (this.roofOpenFactor > 0.96) {
      this.roofOpenFactor = 1;
      this.roofGroup.visible = false;
    } else {
      this.roofGroup.visible = true;
      this.roofGroup.position.y = this.roofOpenFactor * 2.2;
      const op = 1 - this.roofOpenFactor;
      for (const rm of this.roofMats) {
        rm.transparent = true;
        rm.opacity = op;
        rm.depthWrite = false;
      }
    }

    // Floating Roof-Top Alert Indicator
    const showRoofAlert = needsExpansionAlert && recommendedKey !== null && this.roofOpenFactor < 0.45;
    this.roofAlertBeacon.visible = showRoofAlert;
    if (showRoofAlert && recommendedKey) {
      this.roofAlertBeacon.rotation.y = elapsed * 1.8;
      this.roofAlertBeacon.position.y = 5.1 + Math.sin(elapsed * 4.2) * 0.14;
      this.roofAlertBeacon.traverse((ch) => {
        ch.userData = {
          pickType: 'cookhouse_beacon',
          cookhouseId: this.id,
          upgradeKey: recommendedKey
        };
      });
    }

    // Interior 3D Upgrade Beacons when roof is open
    const showBeacons = this.roofOpenFactor > 0.45;
    this.beaconsGroup.visible = showBeacons;
    if (showBeacons) {
      for (const k of keys) {
        const b = this.beaconMeshes[k];
        if (!b) continue;
        const canUpg = data.upgrades[k] < 3 && k !== 'exterior';
        b.group.visible = canUpg;
        if (!canUpg) continue;

        const isRec = k === recommendedKey;
        const isAff = affordableMap[k];
        b.group.position.y = b.baseY + Math.sin(elapsed * 3.8 + b.baseY * 2.5) * 0.08;
        b.group.rotation.y = elapsed * (isRec ? 2.4 : 1.6);
        b.group.scale.setScalar(isRec ? 1.24 : isAff ? 1.0 : 0.72);
        b.mat.color.setHex(isRec ? 0xffe27a : isAff ? 0xffd278 : 0x88adc7);
        b.mat.emissive.setHex(isRec ? 0xffa638 : isAff ? 0xf09d42 : 0x3f6582);
        b.mat.opacity = isRec ? 0.98 : isAff ? 0.88 : 0.46;
        b.ringMat.opacity = isRec ? 0.82 : isAff ? 0.52 : 0.22;
      }
    }

    // Animate Flame-Broiler Grill, Prep Knife & Rising Grill Steam (worker-driven!)
    const kitchenActive = data.insideCooks > 0;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      kitchenActive ? 1.0 : 0.0,
      1 - Math.exp(-(kitchenActive ? 4.5 : 2.8) * dt)
    );
    if (this.prepKnife) {
      this.prepKnife.position.y =
        this.workSpinFactor > 0.15
          ? 1.38 + Math.abs(Math.sin(elapsed * 9.5)) * 0.1 * this.workSpinFactor
          : 1.36;
      this.prepKnife.rotation.x = Math.sin(elapsed * 9.5) * 0.25 * this.workSpinFactor;
    }
    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.65);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 3.6);
      this.pulseRingMat.opacity = (1 - this.pulseTimer) * 0.72;
    } else {
      this.pulseRing.visible = false;
    }
    if (this.outputPop < 1) {
      this.outputPop = Math.min(1, this.outputPop + dt * 3.2);
      const b = 1 + Math.sin(this.outputPop * Math.PI) * 0.16;
      this.mealTrayGroup.scale.set(b, b, b);
    } else if (this.mealTrayGroup.scale.x !== 1) {
      this.mealTrayGroup.scale.set(1, 1, 1);
    }
    for (let i = 0; i < this.flames.length; i++) {
      const fl = this.flames[i];
      const fScale = 0.65 + 0.45 * this.workSpinFactor;
      fl.scale.set(1, (0.75 + Math.sin(elapsed * 13 + i * 2) * 0.28) * fScale, 1);
      fl.rotation.y = elapsed * 2 + i;
    }
    for (const sp of this.steamPuffs) {
      const cyc = (elapsed * 0.58 + sp.phase) % 1;
      sp.mesh.position.y = sp.baseY + cyc * 0.5;
      sp.mesh.scale.setScalar((0.6 + cyc * 0.85) * (0.4 + 0.6 * this.workSpinFactor));
    }
    this.steamMat.opacity = (0.28 + Math.sin(elapsed * 3.2) * 0.1) * (0.35 + 0.65 * this.workSpinFactor);

    const warmthGlow: Record<WarmthBand, number> = {
      warm: 2.25,
      chilly: 1.6,
      cold: 0.9,
      freezing: 0.45
    };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
