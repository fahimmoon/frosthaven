import * as THREE from 'three';
import {
  CarpentryData,
  CarpentryUpgradeKey,
  CarpentryUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

/**
 * 4 dedicated Banker & Financial Officer stations inside the Modern City Bank:
 * 0: Main Teller Window 1, 1: Main Teller Window 2,
 * 2: Account Opening Client Desk, 3: Steel Gold Vault Audit!
 */
export function getCarpentryWorkSlot(
  slotIdx: number,
  _assignedWorkers: number,
  _benchLevel: number
): { x: number; z: number; rotY: number } {
  const slots = [
    { x: -2.18, z: -0.45, rotY: 0 }, // Teller Window 1 facing lobby
    { x: -0.92, z: -0.45, rotY: 0 }, // Teller Window 2 facing lobby
    { x: 2.08, z: 1.05, rotY: -Math.PI / 2 }, // Account Opening Desk
    { x: 2.15, z: -1.42, rotY: Math.PI } // Vault Inspection & Gold Audit
  ];
  return slots[slotIdx % slots.length];
}

function createBankSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#121b28';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e5b84b';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  // Gold coin / vault emblem on left
  ctx.fillStyle = '#e5b84b';
  ctx.beginPath();
  ctx.arc(62, 64, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#121b28';
  ctx.font = '900 34px "Inter", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', 62, 66);
  // Crisp "CITY BANK" lettering
  ctx.fillStyle = '#f8f3e3';
  ctx.font = '800 54px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CITY BANK', 112, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBankWindow(
  w: number,
  h: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.11), frameMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), glassMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.16), frameMat));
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
 * Modern Architectural City Bank (replaces Carpentry, 7.20 × 5.20 m):
 * - Limestone-marble facade with bronze/gold perimeter trim, illuminated "CITY BANK" signboard,
 *   fluted entrance columns, panoramic glass, and removable flat skylight roof!
 * - 4 Dedicated Interior Zones:
 *   1. Main Marble & Walnut Teller Counter (3 glass teller windows, POS terminals, digital ticker board)
 *   2. Account Opening & Personal Banking Desks (where new employees open City Bank accounts)
 *   3. 24/7 ATM Vestibule & Navy Velvet Waiting Lounge
 *   4. Enclosed Reinforced Steel Gold Vault (circular spinning vault wheel + gleaming gold bullion bars!)
 * - Zero extra PointLights -> locked 60 FPS!
 */
export class CarpentryActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly furnitureGroup = new THREE.Group();
  readonly inputWoodGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly marbleMat: THREE.MeshStandardMaterial;
  private readonly goldMat: THREE.MeshStandardMaterial;
  private readonly navyMat: THREE.MeshStandardMaterial;
  private readonly steelMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly tickerLedMat: THREE.MeshStandardMaterial;

  private vaultWheel: THREE.Object3D | null = null;
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: CarpentryUpgradeState;
  private lastGoldVisualTier = -1;
  private chimneyLocalPos = new THREE.Vector3(-2.1, 4.1, -1.6);
  private roofOpenFactor = 0;
  private workSpinFactor = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private popTimers: Record<CarpentryUpgradeKey, number> = {
    bench: 1,
    lathe: 1,
    showroom: 1,
    kiln: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<CarpentryUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      CarpentryUpgradeKey,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        ringMat: THREE.MeshBasicMaterial;
        baseY: number;
      }
    >
  > = {};

  constructor(data: CarpentryData, mats: BuildingMaterials, _assignedWorkers = 0) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.65, data.z);

    this.marbleMat = new THREE.MeshStandardMaterial({
      color: 0xece8df,
      roughness: 0.42,
      metalness: 0.08
    });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: 0xf0c24b,
      emissive: 0x996e14,
      emissiveIntensity: 0.55,
      roughness: 0.24,
      metalness: 0.85
    });
    this.navyMat = new THREE.MeshStandardMaterial({
      color: 0x1d2e45,
      roughness: 0.62
    });
    this.steelMat = new THREE.MeshStandardMaterial({
      color: 0xc2ccd6,
      roughness: 0.25,
      metalness: 0.88
    });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xe8b85a,
      emissiveIntensity: 1.35,
      roughness: 0.2
    });
    this.tickerLedMat = new THREE.MeshStandardMaterial({
      color: 0x4ef09a,
      emissive: 0x1cb868,
      emissiveIntensity: 1.7
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.inputWoodGroup);
    this.contentGroup.add(this.furnitureGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xf0c24b,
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
      new THREE.LineBasicMaterial({ color: 0xf0c24b, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.25);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
    this.rebuildVaultGold(data.craftedGoods);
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
    const anchors: Record<CarpentryUpgradeKey, [number, number, number]> = {
      bench: [-1.55, 2.3, -0.45],
      lathe: [2.15, 2.25, 1.1],
      showroom: [2.25, 2.3, -1.4],
      kiln: [-2.45, 2.25, 1.45],
      exterior: [0.25, 2.55, 2.5]
    };
    for (const k of ['bench', 'lathe', 'showroom', 'kiln', 'exterior'] as CarpentryUpgradeKey[]) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffd268,
        emissive: 0xd99b26,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.9
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), mat);
      g.add(gem);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffd268,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.25, 14), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.12;
      g.add(ring);
      g.traverse((ch) => {
        ch.userData = { pickType: 'carpentry_beacon', carpentryId: this.id, upgradeKey: k };
      });
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
    this.beaconsGroup.visible = false;
  }

  private tagStation(group: THREE.Group, key: CarpentryUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'carpentry_item', carpentryId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: CarpentryUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const m = this.mats;
    const bodyW = 7.2;
    const bodyD = 5.2;
    const bodyH = 2.75;
    const floorY = 0.44;
    const wallT = 0.2;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.15;

    const rMarble = this.cloneRoofMat(this.marbleMat);
    const rDark = this.cloneRoofMat(m.darkCladding);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rGold = this.cloneRoofMat(this.goldMat);
    const rSolar = this.cloneRoofMat(m.solarPanel);
    const rWin = this.cloneRoofMat(this.windowMat);

    // 1. Marble Architectural Plinth + Polished Light-Stone Bank Floor
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.18, floorY, bodyD + 0.18), m.concrete);
    plinth.position.y = floorY / 2;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - 0.18, 0.08, bodyD - 0.18),
      new THREE.MeshStandardMaterial({ color: 0xe6e3dc, roughness: 0.34, metalness: 0.06 })
    );
    floor.position.y = floorY + 0.04;
    floor.receiveShadow = true;
    this.shellGroup.add(floor);

    // 2. Neoclassical-Modern Limestone & Navy Bank Walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.marbleMat);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);

    for (const side of [-1, 1]) {
      const sWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.marbleMat);
      sWall.position.set(side * (bodyW / 2 - wallT / 2), wallY, 0);
      sWall.castShadow = true;
      this.shellGroup.add(sWall);
    }

    const fLeftW = doorX - 0.7 + bodyW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.marbleMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    fLeft.castShadow = true;
    this.shellGroup.add(fLeft);

    const fRightW = bodyW / 2 - (doorX + 0.7);
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.marbleMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    fRight.castShadow = true;
    this.shellGroup.add(fRight);

    const fHeader = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.72, wallT), this.marbleMat);
    fHeader.position.set(doorX, floorY + bodyH - 0.36, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fHeader);

    // 4 Thin Exterior Perimeter Gold & Navy Fascia Bars (open ceiling on zoom!)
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
    addTrim(floorY + bodyH - 0.14, 0.16, this.navyMat);
    addTrim(floorY + bodyH - 0.28, 0.06, this.goldMat);

    // Grand Fluted Marble Entrance Columns + Illuminated "CITY BANK" Portico Signboard!
    const porch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.38, 1.05), m.concrete);
    porch.position.set(doorX, 0.19, bodyD / 2 + 0.52);
    porch.receiveShadow = true;
    this.shellGroup.add(porch);

    for (const cx of [-1.25, -0.68, 0.98, 1.55]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.24, 12), this.marbleMat);
      col.position.set(cx, floorY + 1.12, bodyD / 2 + 0.88);
      col.castShadow = true;
      this.shellGroup.add(col);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.2, 1.15), this.navyMat);
    canopy.position.set(doorX, floorY + 2.28, bodyD / 2 + 0.56);
    this.shellGroup.add(canopy);

    const signTex = createBankSignTexture();
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.25
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.54, 0.08), signMat);
    signBoard.position.set(doorX, floorY + 2.66, bodyD / 2 + 1.12);
    this.shellGroup.add(signBoard);

    // Tall Bank Windows & Glass Double Doors
    const winFL = createBankWindow(1.55, 1.55, m.iron, this.windowMat);
    winFL.position.set(-2.45, floorY + 1.32, bodyD / 2 + 0.02);
    this.shellGroup.add(winFL);
    const winFR = createBankWindow(1.55, 1.55, m.iron, this.windowMat);
    winFR.position.set(2.55, floorY + 1.32, bodyD / 2 + 0.02);
    this.shellGroup.add(winFR);
    for (const side of [-1, 1]) {
      const sWin = createBankWindow(2.1, 1.45, m.iron, this.windowMat);
      sWin.rotation.y = Math.PI / 2;
      sWin.position.set(side * (bodyW / 2 + 0.03), floorY + 1.32, 0.35);
      this.shellGroup.add(sWin);
    }

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.98, 0.22), this.goldMat);
    doorFrame.position.set(doorX, floorY + 0.99, bodyD / 2 - 0.08);
    this.shellGroup.add(doorFrame);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.84, 0.1), this.windowMat);
    doorGlass.position.set(doorX, floorY + 0.96, bodyD / 2 - 0.08);
    this.shellGroup.add(doorGlass);

    // 3. REMOVABLE MODERN ARCHITECTURAL BANK ROOF (Skylight + Gold Coin Crest + Solar)
    const roofW = bodyW + 0.5;
    const roofD = bodyD + 0.5;
    const roofY = floorY + bodyH + 0.14;

    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.26, roofD), rMarble);
    roofSlab.position.set(0, roofY, 0);
    roofSlab.castShadow = true;
    this.roofGroup.add(roofSlab);

    const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.28, 0.1, roofD - 0.28), rSnow);
    snowRoof.position.set(0, roofY + 0.16, 0);
    this.roofGroup.add(snowRoof);

    // Grand Glass Atrium Skylight + Gold Rim
    const skyBase = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.42, 1.65), rDark);
    skyBase.position.set(0, roofY + 0.38, 0);
    this.roofGroup.add(skyBase);
    const skyGlass = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.3, 1.7), rWin);
    skyGlass.position.set(0, roofY + 0.4, 0);
    this.roofGroup.add(skyGlass);
    const goldCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18), rGold);
    goldCrest.position.set(0, roofY + 0.64, 0);
    this.roofGroup.add(goldCrest);

    if (u.exterior >= 2) {
      for (const sx of [-2.35, 2.35]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.07, 1.65), rSolar);
        panel.position.set(sx, roofY + 0.32, -1.1);
        panel.rotation.x = -0.14;
        this.roofGroup.add(panel);
      }
    }

    const tagAll = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'carpentry', carpentryId: this.id };
      });
    };
    tagAll(this.shellGroup);
    tagAll(this.roofGroup);
  }

  private rebuildInterior(u: CarpentryUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.vaultWheel = null;

    const m = this.mats;
    const floorY = 0.48;
    const partH = 2.02;
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xc2e6ff,
      transparent: true,
      opacity: 0.36,
      roughness: 0.1
    });

    // Navy & Gold Lobby Carpet Runner leading from Front Doors to Teller Hall
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.015, 2.45), this.navyMat);
    runner.position.set(0.15, floorY + 0.01, 0.98);
    this.interiorGroup.add(runner);
    for (const rx of [-0.46, 0.76]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 2.45), this.goldMat);
      trim.position.set(rx, floorY + 0.012, 0.98);
      this.interiorGroup.add(trim);
    }

    // =========================================================================
    // ZONE 1: MAIN MARBLE & WALNUT TELLER COUNTER (Back-Left: x: -3.35..+0.45, z: -2.35..+0.15)
    // =========================================================================
    const tellerG = new THREE.Group();
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.94, 0.62), m.timber);
    tBase.position.set(-1.45, floorY + 0.47, -0.05);
    tBase.castShadow = true;
    tellerG.add(tBase);
    const tTop = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.07, 0.72), this.marbleMat);
    tTop.position.set(-1.45, floorY + 0.97, -0.05);
    tellerG.add(tTop);
    // Bulletproof Glass Teller Partition + 3 Brass Teller Windows & POS Monitors
    const tGlass = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.68, 0.05), glassMat);
    tGlass.position.set(-1.45, floorY + 1.34, 0.2);
    tellerG.add(tGlass);
    for (const tx of [-2.45, -1.45, -0.45]) {
      const mon = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.04), m.ledCyan);
      mon.position.set(tx, floorY + 1.12, -0.15);
      tellerG.add(mon);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.08), this.goldMat);
      frame.position.set(tx + 0.5, floorY + 1.34, 0.2);
      tellerG.add(frame);
    }
    // Illuminated Financial Market & Interest Rate Ticker Board on Back Wall
    const tickerBox = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.48, 0.06), this.navyMat);
    tickerBox.position.set(-1.45, floorY + 1.72, -2.32);
    tellerG.add(tickerBox);
    const tickerLed = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.16, 0.07), this.tickerLedMat);
    tickerLed.position.set(-1.45, floorY + 1.72, -2.31);
    tellerG.add(tickerLed);

    this.tagStation(tellerG, 'bench');
    this.interiorGroup.add(tellerG);
    this.stationGroups.bench = tellerG;

    // =========================================================================
    // ZONE 2: ACCOUNT OPENING & PERSONAL BANKING DESKS (Front-Right)
    // =========================================================================
    const acctG = new THREE.Group();
    for (const dz of [0.65, 1.65]) {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 0.56), m.timber);
      desk.position.set(2.45, floorY + 0.36, dz);
      desk.castShadow = true;
      acctG.add(desk);
      const mon = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.04), m.ledCyan);
      mon.position.set(2.55, floorY + 0.84, dz);
      acctG.add(mon);
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.36), this.navyMat);
      chair.position.set(1.62, floorY + 0.22, dz);
      acctG.add(chair);
    }
    this.tagStation(acctG, 'lathe');
    this.interiorGroup.add(acctG);
    this.stationGroups.lathe = acctG;

    // =========================================================================
    // ZONE 3: 24/7 ATM VESTIBULE & WAITING LOUNGE (Front-Left)
    // =========================================================================
    const atmG = new THREE.Group();
    for (const az of [0.95, 1.72]) {
      const atm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.48, 0.56), this.navyMat);
      atm.position.set(-3.16, floorY + 0.74, az);
      atmG.add(atm);
      const aScreen = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.38), m.ledCyan);
      aScreen.position.set(-2.92, floorY + 1.06, az);
      atmG.add(aScreen);
      const aTrim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.46), this.goldMat);
      aTrim.position.set(-2.92, floorY + 1.38, az);
      atmG.add(aTrim);
    }
    const sofa = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.42, 0.52), this.navyMat);
    sofa.position.set(-1.68, floorY + 0.21, 1.98);
    atmG.add(sofa);
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.46, 0.12), this.navyMat);
    sofaBack.position.set(-1.68, floorY + 0.52, 2.2);
    atmG.add(sofaBack);
    this.tagStation(atmG, 'kiln');
    this.interiorGroup.add(atmG);
    this.stationGroups.kiln = atmG;

    // =========================================================================
    // ZONE 4: ENCLOSED REINFORCED STEEL GOLD VAULT (Back-Right: x: +0.95..+3.38, z: -2.38..-0.35)
    // =========================================================================
    const vaultG = new THREE.Group();
    const vFloor = new THREE.Mesh(
      new THREE.BoxGeometry(2.42, 0.025, 2.02),
      new THREE.MeshStandardMaterial({ color: 0x38424d, roughness: 0.5, metalness: 0.45 })
    );
    vFloor.position.set(2.16, floorY + 0.012, -1.36);
    vaultG.add(vFloor);

    const vWallL = new THREE.Mesh(new THREE.BoxGeometry(0.18, partH, 2.04), m.darkCladding);
    vWallL.position.set(0.95, floorY + partH / 2, -1.36);
    vaultG.add(vWallL);
    const vWallFR = new THREE.Mesh(new THREE.BoxGeometry(1.38, partH, 0.18), m.darkCladding);
    vWallFR.position.set(2.68, floorY + partH / 2, -0.35);
    vaultG.add(vWallFR);

    // Iconic Circular Brushed-Steel Bank Vault Door swung half-open with Spinning Locking Wheel!
    const vaultDoor = new THREE.Group();
    vaultDoor.position.set(1.48, floorY + 0.96, -0.45);
    vaultDoor.rotation.y = 0.52;
    const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.76, 0.14), this.steelMat);
    vaultDoor.add(doorSlab);
    const wheel = new THREE.Group();
    wheel.position.set(0, 0, 0.1);
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 16), this.goldMat));
    wheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.035), this.goldMat));
    wheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.46, 0.035), this.goldMat));
    vaultDoor.add(wheel);
    this.vaultWheel = wheel;
    vaultG.add(vaultDoor);

    // Safe Deposit Box Wall inside Vault
    const depBoxes = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.65, 1.62), this.steelMat);
    depBoxes.position.set(3.14, floorY + 0.84, -1.38);
    vaultG.add(depBoxes);

    this.tagStation(vaultG, 'showroom');
    this.interiorGroup.add(vaultG);
    this.stationGroups.showroom = vaultG;
    void u;
  }

  private rebuildVaultGold(amount: number): void {
    const tier = Math.max(3, Math.min(12, Math.ceil(amount / 3) + 3));
    if (tier === this.lastGoldVisualTier) return;
    this.lastGoldVisualTier = tier;

    disposeGroupGeometries(this.furnitureGroup);
    const floorY = 0.48;
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.82), this.mats.darkCladding);
    pallet.position.set(2.02, floorY + 0.08, -1.78);
    this.furnitureGroup.add(pallet);

    for (let i = 0; i < tier; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.44), this.goldMat);
      bar.position.set(1.62 + col * 0.26, floorY + 0.2 + row * 0.11, -1.78);
      this.furnitureGroup.add(bar);
    }
    this.tagStation(this.furnitureGroup, 'showroom');
  }

  update(
    dt: number,
    elapsed: number,
    data: CarpentryData,
    _assignedWorkers: number,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<CarpentryUpgradeKey, boolean>
  ): void {
    const keys: CarpentryUpgradeKey[] = ['bench', 'lathe', 'showroom', 'kiln', 'exterior'];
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
    this.rebuildVaultGold(data.craftedGoods);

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

    const working = data.insideCount > 0;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      working ? 1.0 : 0.0,
      1 - Math.exp(-(working ? 4.2 : 2.6) * dt)
    );
    if (this.vaultWheel) {
      this.vaultWheel.rotation.z += dt * 1.4 * this.workSpinFactor;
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
      this.furnitureGroup.scale.set(b, b, b);
    } else if (this.furnitureGroup.scale.x !== 1) {
      this.furnitureGroup.scale.set(1, 1, 1);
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
        b.mat.color.setHex(isAff ? 0xffd268 : 0x88adc7);
        b.mat.emissive.setHex(isAff ? 0xd99b26 : 0x3f6582);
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
