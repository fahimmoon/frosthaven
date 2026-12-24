import * as THREE from 'three';
import {
  SawmillData,
  SawmillUpgradeKey,
  SawmillUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

/**
 * 4 dedicated Pharmacist & Medical Store crew stations inside the Modern 24/7 Medical Store:
 * 0: Front Rx Dispensing Counter & POS, 1: Back-Wall Medicine Shelves,
 * 2: Retail Medicine Gondola Restocking, 3: Enclosed Back-Right Cold Vaccine Vault!
 */
export function getSawmillWorkSlot(
  slotIdx: number,
  _assignedWorkers: number,
  _sawbenchLevel: number
): { x: number; z: number; rotY: number } {
  const slots = [
    { x: -1.85, z: -0.32, rotY: 0 }, // Front Rx Dispensing Counter facing customers
    { x: -2.25, z: -1.62, rotY: Math.PI }, // Preparing prescriptions at Back-Wall Rx Shelves
    { x: -0.25, z: 0.92, rotY: Math.PI / 2 }, // Restocking Retail Medicine Gondolas
    { x: 2.15, z: -1.38, rotY: Math.PI } // Managing Enclosed Medicine Stockroom & Cold Vault
  ];
  return slots[slotIdx % slots.length];
}

function createMedicalStoreSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0e2824';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#22c982';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  // Crisp Glowing Emerald Pharmacy Cross on left
  ctx.fillStyle = '#22c982';
  ctx.fillRect(36, 48, 56, 20);
  ctx.fillRect(54, 30, 20, 56);
  // Bold "MEDICAL STORE" lettering
  ctx.fillStyle = '#f2faf6';
  ctx.font = '800 48px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MEDICAL STORE', 112, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPharmacyCross(size: number, depth: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.34, depth), mat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(size * 0.34, size, depth), mat));
  return g;
}

function createStoreWindow(
  width: number,
  height: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, height + 0.14, 0.11), frameMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.14), glassMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, height, 0.16), frameMat));
  return g;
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
 * Flagship Modern 24/7 Medical Store & Pharmacy (replaces Sawmill, 7.20 × 5.20 m):
 * - Modern crisp-white & emerald-green facade with illuminated "MEDICAL STORE" signboard & 3D Pharmacy Cross
 * - 3 Deeply Detailed Interior Zones (open ceiling on zoom):
 *   1. Front Rx Dispensing Counter, Dual POS, Overhead Queue Screen, Animated Pill Dispenser & Illuminated Rx Wall Shelves
 *   2. Customer Retail Aisles with 2 Stocked Medicine Gondolas, Glass Vaccine Cooler & Self-Check Health Kiosk
 *   3. Enclosed Back-Right Medicine Stockroom & -2°C Cold Vault with dynamic growing stock crates!
 * - Zero extra PointLights -> locked 60 FPS!
 */
export class SawmillActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly rawLogsGroup = new THREE.Group();
  readonly woodStackGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly whiteWallMat: THREE.MeshStandardMaterial;
  private readonly emeraldMat: THREE.MeshStandardMaterial;
  private readonly cyanLedMat: THREE.MeshStandardMaterial;
  private readonly chromeMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly pillAmberMat: THREE.MeshStandardMaterial;
  private readonly pillRedMat: THREE.MeshStandardMaterial;
  private readonly pillBlueMat: THREE.MeshStandardMaterial;

  private pillSpinner: THREE.Object3D | null = null;
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: SawmillUpgradeState;
  private lastWoodVisualTier = -1;
  private chimneyLocalPos = new THREE.Vector3(-2.1, 4.1, -1.6);
  private roofOpenFactor = 0;
  private workSpinFactor = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private popTimers: Record<SawmillUpgradeKey, number> = {
    sawbench: 1,
    splitter: 1,
    storage: 1,
    hearth: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<SawmillUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      SawmillUpgradeKey,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        ringMat: THREE.MeshBasicMaterial;
        baseY: number;
      }
    >
  > = {};

  constructor(data: SawmillData, mats: BuildingMaterials, _assignedWorkers = 0) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.6, data.z);

    this.whiteWallMat = new THREE.MeshStandardMaterial({
      color: 0xf0f5f3,
      roughness: 0.48,
      metalness: 0.08
    });
    this.emeraldMat = new THREE.MeshStandardMaterial({
      color: 0x1fc77e,
      emissive: 0x0e8c54,
      emissiveIntensity: 1.35,
      roughness: 0.28
    });
    this.cyanLedMat = new THREE.MeshStandardMaterial({
      color: 0x4ae0ff,
      emissive: 0x169cc4,
      emissiveIntensity: 1.5,
      roughness: 0.22
    });
    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd6e0e8,
      roughness: 0.22,
      metalness: 0.88
    });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xe2faf2,
      emissive: 0x7ae2c2,
      emissiveIntensity: 1.4,
      roughness: 0.18
    });
    this.pillAmberMat = new THREE.MeshStandardMaterial({ color: 0xf4a836, roughness: 0.4 });
    this.pillRedMat = new THREE.MeshStandardMaterial({ color: 0xe64848, roughness: 0.42 });
    this.pillBlueMat = new THREE.MeshStandardMaterial({ color: 0x3a98e6, roughness: 0.4 });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.rawLogsGroup);
    this.contentGroup.add(this.woodStackGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0x38e89e,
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
      new THREE.LineBasicMaterial({ color: 0x22c982, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.25);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
    this.rebuildMedicineStock(data.storedWood);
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

  getChimneyWorldPosition(): THREE.Vector3 {
    return this.chimneyLocalPos.clone().applyMatrix4(this.group.matrixWorld);
  }

  private cloneRoofMat(base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const c = base.clone();
    this.roofMats.push(c);
    return c;
  }

  private buildUpgradeBeacons(): void {
    const anchors: Record<SawmillUpgradeKey, [number, number, number]> = {
      sawbench: [-1.85, 2.3, -1.25],
      splitter: [-0.25, 2.2, 1.1],
      storage: [2.25, 2.25, -1.35],
      hearth: [-2.8, 2.25, 1.3],
      exterior: [0.35, 2.55, 2.5]
    };
    for (const k of ['sawbench', 'splitter', 'storage', 'hearth', 'exterior'] as SawmillUpgradeKey[]) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x5ef0b2,
        emissive: 0x1cb876,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.9
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), mat);
      g.add(gem);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x5ef0b2,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.25, 14), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.12;
      g.add(ring);
      g.traverse((ch) => {
        ch.userData = { pickType: 'sawmill_beacon', sawmillId: this.id, upgradeKey: k };
      });
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
    this.beaconsGroup.visible = false;
  }

  private tagStation(group: THREE.Group, key: SawmillUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'sawmill_item', sawmillId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: SawmillUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const m = this.mats;
    const bodyW = 7.2;
    const bodyD = 5.2;
    const bodyH = 2.65;
    const floorY = 0.42;
    const wallT = 0.2;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.52;

    const rWhite = this.cloneRoofMat(this.whiteWallMat);
    const rDark = this.cloneRoofMat(m.darkCladding);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(m.iron);
    const rSolar = this.cloneRoofMat(m.solarPanel);
    const rEmerald = this.cloneRoofMat(this.emeraldMat);

    // 1. Architectural Concrete Plinth & Clean Light Clinical Pharmacy Flooring
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.16, floorY, bodyD + 0.16), m.concrete);
    plinth.position.y = floorY / 2;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - 0.18, 0.08, bodyD - 0.18),
      new THREE.MeshStandardMaterial({ color: 0xeaf2ef, roughness: 0.42 })
    );
    floor.position.y = floorY + 0.04;
    floor.receiveShadow = true;
    this.shellGroup.add(floor);

    // 2. Crisp-White Modern Pharmacy Storefront Walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.whiteWallMat);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);

    for (const side of [-1, 1]) {
      const sWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.whiteWallMat);
      sWall.position.set(side * (bodyW / 2 - wallT / 2), wallY, 0);
      sWall.castShadow = true;
      this.shellGroup.add(sWall);
    }

    const fLeftW = doorX - 0.68 + bodyW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.whiteWallMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    fLeft.castShadow = true;
    this.shellGroup.add(fLeft);

    const fRightW = bodyW / 2 - (doorX + 0.68);
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.whiteWallMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    fRight.castShadow = true;
    this.shellGroup.add(fRight);

    const fHeader = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.72, wallT), this.whiteWallMat);
    fHeader.position.set(doorX, floorY + bodyH - 0.36, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fHeader);

    // 4 Thin Exterior Perimeter Emerald-Green Fascia Bars (open ceiling on zoom!)
    const addTrim = (yPos: number, h: number, mat: THREE.Material) => {
      const fb = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.14, h, 0.07), mat);
      fb.position.set(0, yPos, bodyD / 2 + 0.05);
      this.shellGroup.add(fb);
      const bb = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.14, h, 0.07), mat);
      bb.position.set(0, yPos, -bodyD / 2 - 0.05);
      this.shellGroup.add(bb);
      const lb = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, bodyD + 0.14), mat);
      lb.position.set(-bodyW / 2 - 0.05, yPos, 0);
      this.shellGroup.add(lb);
      const rb = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, bodyD + 0.14), mat);
      rb.position.set(bodyW / 2 + 0.05, yPos, 0);
      this.shellGroup.add(rb);
    };
    addTrim(floorY + bodyH - 0.14, 0.18, this.emeraldMat);
    addTrim(floorY + bodyH - 0.28, 0.06, this.cyanLedMat);

    // Panoramic Pharmacy Storefront Windows
    const winFL = createStoreWindow(2.35, 1.52, m.iron, this.windowMat);
    winFL.position.set(-1.82, floorY + 1.28, bodyD / 2 + 0.02);
    this.shellGroup.add(winFL);
    const winFR = createStoreWindow(1.52, 1.52, m.iron, this.windowMat);
    winFR.position.set(2.38, floorY + 1.28, bodyD / 2 + 0.02);
    this.shellGroup.add(winFR);
    for (const side of [-1, 1]) {
      const sWin = createStoreWindow(1.85, 1.34, m.iron, this.windowMat);
      sWin.rotation.y = Math.PI / 2;
      sWin.position.set(side * (bodyW / 2 + 0.03), floorY + 1.28, 0.62);
      this.shellGroup.add(sWin);
    }

    // Automatic Glass Sliding Doors + Canopy + Illuminated "MEDICAL STORE" Signboard!
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.94, 0.22), m.iron);
    doorFrame.position.set(doorX, floorY + 0.97, bodyD / 2 - 0.08);
    this.shellGroup.add(doorFrame);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.8, 0.1), this.windowMat);
    doorGlass.position.set(doorX, floorY + 0.95, bodyD / 2 - 0.08);
    this.shellGroup.add(doorGlass);
    const doorSplit = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.8, 0.14), m.iron);
    doorSplit.position.set(doorX, floorY + 0.95, bodyD / 2 - 0.06);
    this.shellGroup.add(doorSplit);

    const porch = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.36, 0.95), m.concrete);
    porch.position.set(doorX, 0.18, bodyD / 2 + 0.48);
    porch.receiveShadow = true;
    this.shellGroup.add(porch);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.16, 1.04), m.darkCladding);
    awning.position.set(doorX, floorY + 2.16, bodyD / 2 + 0.52);
    this.shellGroup.add(awning);

    const signTex = createMedicalStoreSignTexture();
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.75,
      roughness: 0.28
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.56, 0.08), signMat);
    signBoard.position.set(-1.35, floorY + bodyH + 0.12, bodyD / 2 + 0.08);
    this.shellGroup.add(signBoard);

    // Outdoor Storefront Planters
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2c6449, roughness: 0.82 });
    for (const px of [-3.1, -0.78, 1.88, 3.1]) {
      const pBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.4), m.concrete);
      pBox.position.set(px, 0.17, bodyD / 2 + 0.36);
      this.shellGroup.add(pBox);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 0), bushMat);
      bush.position.set(px, 0.44, bodyD / 2 + 0.36);
      this.shellGroup.add(bush);
    }

    // 3. REMOVABLE MODERN PHARMACY ROOF + GLOWING 3D EMERALD PHARMACY CROSS + SOLAR PANELS!
    const roofW = bodyW + 0.5;
    const roofD = bodyD + 0.5;
    const roofY = floorY + bodyH + 0.12;

    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.24, roofD), rWhite);
    roofSlab.position.set(0, roofY, 0);
    roofSlab.castShadow = true;
    this.roofGroup.add(roofSlab);

    const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.26, 0.1, roofD - 0.26), rSnow);
    snowRoof.position.set(0, roofY + 0.15, 0);
    this.roofGroup.add(snowRoof);

    // Glowing Emerald Pharmacy Cross Billboard on Rooftop
    const crossPylon = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.36, 0.36), rDark);
    crossPylon.position.set(0.5, roofY + 0.36, 1.45);
    this.roofGroup.add(crossPylon);
    const roofCross = createPharmacyCross(0.95, 0.16, rEmerald);
    roofCross.position.set(0.5, roofY + 1.06, 1.45);
    this.roofGroup.add(roofCross);

    // Flush HVAC & Solar Array on Roof
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.85), rIron);
    hvac.position.set(-2.1, roofY + 0.38, -1.55);
    this.roofGroup.add(hvac);
    if (u.exterior >= 2) {
      for (const sx of [0.25, 1.55]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.07, 1.48), rSolar);
        panel.position.set(sx, roofY + 0.32, -1.15);
        panel.rotation.x = -0.14;
        this.roofGroup.add(panel);
      }
    }

    const tagAll = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'sawmill', sawmillId: this.id };
      });
    };
    tagAll(this.shellGroup);
    tagAll(this.roofGroup);
  }

  private rebuildInterior(u: SawmillUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.pillSpinner = null;

    const m = this.mats;
    const floorY = 0.46;
    const partH = 1.96;
    const deskWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f8f6, roughness: 0.32 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x222a33, roughness: 0.45 });
    const coldFloorMat = new THREE.MeshStandardMaterial({ color: 0xbcd6e2, roughness: 0.38 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbceeff,
      transparent: true,
      opacity: 0.36,
      roughness: 0.1
    });
    const pillMats = [this.emeraldMat, this.pillAmberMat, this.pillRedMat, this.pillBlueMat];

    // =========================================================================
    // ZONE 1: FRONT Rx DISPENSING COUNTER & ILLUMINATED MEDICINE WALL (Back-Left)
    // =========================================================================
    const rxG = new THREE.Group();
    const rxCounter = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.9, 0.56), deskWhiteMat);
    rxCounter.position.set(-1.72, floorY + 0.45, 0.18);
    rxCounter.castShadow = true;
    rxG.add(rxCounter);
    const rxTrim = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.1, 0.05), this.emeraldMat);
    rxTrim.position.set(-1.72, floorY + 0.76, 0.48);
    rxG.add(rxTrim);
    const rxCross = createPharmacyCross(0.32, 0.05, this.emeraldMat);
    rxCross.position.set(-1.72, floorY + 0.44, 0.48);
    rxG.add(rxCross);

    // Dual POS Registers + Overhead Illuminated Prescription Queue Screen
    for (const px of [-2.45, -1.05]) {
      const pos = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.18), darkMat);
      pos.position.set(px, floorY + 1.02, 0.18);
      rxG.add(pos);
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.04), this.cyanLedMat);
      sc.position.set(px, floorY + 1.12, 0.14);
      rxG.add(sc);
    }
    const queueBoard = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.34, 0.06), darkMat);
    queueBoard.position.set(-1.72, floorY + 1.92, 0.18);
    rxG.add(queueBoard);
    const queueScreen = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.26, 0.07), this.emeraldMat);
    queueScreen.position.set(-1.72, floorY + 1.92, 0.19);
    rxG.add(queueScreen);

    // Animated Automated Pill-Counting & Compounding Carousel on Rx Counter!
    const spinBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 12), this.chromeMat);
    spinBase.position.set(-1.72, floorY + 0.98, 0.18);
    rxG.add(spinBase);
    const spinner = new THREE.Group();
    spinner.position.set(-1.72, floorY + 1.08, 0.18);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.11, 8),
        pillMats[i % pillMats.length]
      );
      bottle.position.set(Math.cos(a) * 0.1, 0.02, Math.sin(a) * 0.1);
      spinner.add(bottle);
    }
    rxG.add(spinner);
    this.pillSpinner = spinner;

    // Full-Height Illuminated Back-Wall Rx Medicine Shelving packed with colorful medicine vials & boxes!
    const backRack = new THREE.Mesh(new THREE.BoxGeometry(3.48, 1.88, 0.36), deskWhiteMat);
    backRack.position.set(-1.58, floorY + 0.94, -2.22);
    rxG.add(backRack);
    for (const sy of [0.52, 0.96, 1.4]) {
      for (let i = 0; i < 9; i++) {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.18, 0.16),
          pillMats[(i + Math.round(sy * 3)) % pillMats.length]
        );
        box.position.set(-3.04 + i * 0.36, floorY + sy, -2.02);
        rxG.add(box);
      }
    }

    this.tagStation(rxG, 'sawbench');
    this.interiorGroup.add(rxG);
    this.stationGroups.sawbench = rxG;

    // =========================================================================
    // ZONE 2: BRIGHT ILLUMINATED RETAIL MEDICINE GONDOLAS, GLASS VACCINE COOLER & LOUNGE (Front & Center)
    // =========================================================================
    const retailG = new THREE.Group();
    const oakMat = m.timber;
    // Crisp light-oak & emerald floor accent mat along the central customer shopping aisle
    const aisleRug = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.014, 0.76),
      new THREE.MeshStandardMaterial({ color: 0xd6ece4, roughness: 0.78 })
    );
    aisleRug.position.set(-0.65, floorY + 0.01, 0.78);
    retailG.add(aisleRug);

    // 2 Sleek Multi-Tier White & Oak Medicine Gondolas with glass top trim & colorful bottles!
    for (const gx of [-1.55, -0.25]) {
      const gond = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.12, 1.36), deskWhiteMat);
      gond.position.set(gx, floorY + 0.56, 1.62);
      gond.castShadow = true;
      retailG.add(gond);
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 1.4), oakMat);
      topTrim.position.set(gx, floorY + 1.14, 1.62);
      retailG.add(topTrim);
      const emeraldStrip = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.035, 1.38), this.emeraldMat);
      emeraldStrip.position.set(gx, floorY + 0.14, 1.62);
      retailG.add(emeraldStrip);
      // Two tiers of colorful OTC medicine boxes & vitamin bottles on BOTH sides of each gondola!
      for (const ty of [0.54, 0.88]) {
        for (let r = 0; r < 4; r++) {
          const prod = new THREE.Mesh(
            new THREE.BoxGeometry(0.6, 0.14, 0.22),
            pillMats[(r + Math.round(ty * 4) + (gx > -1 ? 2 : 0)) % pillMats.length]
          );
          prod.position.set(gx, floorY + ty, 1.12 + r * 0.33);
          retailG.add(prod);
        }
      }
    }

    // Crisp White-Framed Illuminated Glass Double-Door Vaccine & Insulin Cooler (Front-Left Wall!)
    const cooler = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.72, 1.24), deskWhiteMat);
    cooler.position.set(-3.12, floorY + 0.86, 1.52);
    retailG.add(cooler);
    const coolerInterior = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.52, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xcff5ff, emissive: 0x3ec8e8, emissiveIntensity: 0.45 })
    );
    coolerInterior.position.set(-3.04, floorY + 0.86, 1.52);
    retailG.add(coolerInterior);
    const coolerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 1.08), glassMat);
    coolerGlass.position.set(-2.83, floorY + 0.86, 1.52);
    retailG.add(coolerGlass);
    const coolerDivider = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.52, 0.05), this.chromeMat);
    coolerDivider.position.set(-2.82, floorY + 0.86, 1.52);
    retailG.add(coolerDivider);
    for (const sy of [0.56, 0.96, 1.34]) {
      const shelfGlow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 1.02), this.cyanLedMat);
      shelfGlow.position.set(-3.02, floorY + sy, 1.52);
      retailG.add(shelfGlow);
    }

    // Self-Check Blood Pressure & Health Kiosk + Cushioned Oak-and-Emerald Waiting Sofa + Indoor Plant!
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.42, 0.46), deskWhiteMat);
    kiosk.position.set(2.96, floorY + 0.71, 1.88);
    retailG.add(kiosk);
    const kScreen = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.34), this.cyanLedMat);
    kScreen.position.set(2.74, floorY + 1.02, 1.88);
    retailG.add(kScreen);
    const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.46), oakMat);
    sofaBase.position.set(2.35, floorY + 0.12, 0.82);
    retailG.add(sofaBase);
    const sofaCush = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.42), this.emeraldMat);
    sofaCush.position.set(2.35, floorY + 0.3, 0.82);
    retailG.add(sofaCush);
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 0.1), this.emeraldMat);
    sofaBack.position.set(2.35, floorY + 0.48, 0.62);
    retailG.add(sofaBack);
    // Decorative indoor Nordic plant beside waiting sofa
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.26, 8), deskWhiteMat);
    pot.position.set(3.15, floorY + 0.13, 0.82);
    retailG.add(pot);
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({ color: 0x2e7d52, roughness: 0.8 })
    );
    foliage.position.set(3.15, floorY + 0.42, 0.82);
    retailG.add(foliage);

    this.tagStation(retailG, 'splitter');
    this.interiorGroup.add(retailG);
    this.stationGroups.splitter = retailG;

    // =========================================================================
    // ZONE 3: ENCLOSED MEDICINE STOCKROOM & -2°C COLD VAULT (Back-Right)
    // =========================================================================
    const stockG = new THREE.Group();
    const sFloor = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.025, 1.98), coldFloorMat);
    sFloor.position.set(2.27, floorY + 0.012, -1.4);
    stockG.add(sFloor);

    const sWallL = new THREE.Mesh(new THREE.BoxGeometry(0.1, partH, 1.98), this.whiteWallMat);
    sWallL.position.set(1.16, floorY + partH / 2, -1.4);
    stockG.add(sWallL);
    const sWallFR = new THREE.Mesh(new THREE.BoxGeometry(1.25, partH, 0.1), this.whiteWallMat);
    sWallFR.position.set(2.76, floorY + partH / 2, -0.42);
    stockG.add(sWallFR);
    // Open doorway at x ∈ [1.22, 2.12], glowing -2°C cold-vault LED display!
    const tempLed = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.04), this.cyanLedMat);
    tempLed.position.set(2.68, floorY + 1.62, -0.35);
    stockG.add(tempLed);

    // Stainless Cold-Vault Shelving along Back-Right wall
    for (const sy of [0.46, 1.02, 1.54]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.04, 0.44), this.chromeMat);
      sh.position.set(2.28, floorY + sy, -2.14);
      stockG.add(sh);
    }

    this.tagStation(stockG, 'storage');
    this.interiorGroup.add(stockG);
    this.stationGroups.storage = stockG;
    void u;
  }

  private rebuildMedicineStock(stockAmount: number): void {
    const tier = Math.min(10, Math.ceil(stockAmount / 4));
    if (tier === this.lastWoodVisualTier) return;
    this.lastWoodVisualTier = tier;

    disposeGroupGeometries(this.woodStackGroup);
    if (tier <= 0) return;

    const floorY = 0.46;
    for (let i = 0; i < tier; i++) {
      const col = i % 4;
      const shelf = Math.floor(i / 4);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.24, 0.32),
        i % 2 === 0 ? this.emeraldMat : this.whiteWallMat
      );
      box.position.set(1.56 + col * 0.46, floorY + 0.62 + shelf * 0.56, -2.14);
      this.woodStackGroup.add(box);
    }
    this.tagStation(this.woodStackGroup, 'storage');
  }

  update(
    dt: number,
    elapsed: number,
    data: SawmillData,
    _assignedWorkers: number,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<SawmillUpgradeKey, boolean>
  ): void {
    const keys: SawmillUpgradeKey[] = ['sawbench', 'splitter', 'storage', 'hearth', 'exterior'];
    let changed = false;
    for (const k of keys) {
      if (data.upgrades[k] !== this.upgradeSnapshot[k]) {
        changed = true;
        this.upgradeSnapshot[k] = data.upgrades[k];
        this.popTimers[k] = 0.05;
      }
    }
    if (changed) {
      this.rebuildShellAndRoof(data.upgrades);
      this.rebuildInterior(data.upgrades);
    }
    this.rebuildMedicineStock(data.storedWood);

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
    this.contentGroup.scale.set(1, eased, 1);

    const distToCam = cameraPos.distanceTo(this.worldCenter);
    const distToFocus = cameraTarget.distanceTo(this.worldCenter);
    const shouldReveal =
      forceRoofOpen || distToCam < 16.5 || (distToFocus < 5.5 && distToCam < 21.5);
    this.roofOpenFactor = THREE.MathUtils.lerp(
      this.roofOpenFactor,
      shouldReveal ? 1 : 0,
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

    // Smooth pharmacist-driven automated pill carousel animation!
    const working = data.insideCount > 0;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      working ? 1.0 : 0.0,
      1 - Math.exp(-(working ? 4.2 : 2.6) * dt)
    );
    if (this.pillSpinner) {
      this.pillSpinner.rotation.y += dt * 4.5 * this.workSpinFactor;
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
      const b = 1 + Math.sin(this.outputPop * Math.PI) * 0.14;
      this.woodStackGroup.scale.set(b, b, b);
    } else if (this.woodStackGroup.scale.x !== 1) {
      this.woodStackGroup.scale.set(1, 1, 1);
    }

    const showBeacons = this.roofOpenFactor > 0.45;
    this.beaconsGroup.visible = showBeacons;
    if (showBeacons) {
      for (const k of keys) {
        const b = this.beaconMeshes[k];
        if (!b) continue;
        const canUpg = data.upgrades[k] < 3 && k !== 'exterior';
        b.group.visible = canUpg;
        if (!canUpg) continue;
        const isAff = affordableMap[k];
        b.group.position.y = b.baseY + Math.sin(elapsed * 3.8 + b.baseY * 2.5) * 0.08;
        b.group.rotation.y = elapsed * 1.6;
        b.group.scale.setScalar(isAff ? 1.0 : 0.72);
        b.mat.color.setHex(isAff ? 0x5ef0b2 : 0x88adc7);
        b.mat.emissive.setHex(isAff ? 0x1cb876 : 0x3f6582);
        b.mat.opacity = isAff ? 0.92 : 0.46;
        b.ringMat.opacity = isAff ? 0.56 : 0.22;
      }
    }

    const warmthGlow: Record<WarmthBand, number> = {
      warm: 1.9,
      chilly: 1.4,
      cold: 0.85,
      freezing: 0.4
    };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
