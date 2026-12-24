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

function createHallWindow(
  width: number,
  height: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, height + 0.18, 0.12), frameMat);
  g.add(frame);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.15), glassMat);
  g.add(glass);
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, 0.18), frameMat);
  g.add(vBar);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.18), frameMat);
  g.add(hBar);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.28, 0.09, 0.24), frameMat);
  sill.position.set(0, -height / 2 - 0.09, 0.06);
  g.add(sill);
  return g;
}

/**
 * Computes exact local dining bench seating coordinates matching the Cookhouse's
 * live dynamic building & table size (supports up to 36 seated villagers cleanly!).
 */
export function getCookhouseDiningSeat(
  dinerIndex: number,
  totalVillagePop: number,
  diningLevel = 1
): { x: number; z: number; rotY: number } {
  const spec = getCookhouseSizeSpec(totalVillagePop, diningLevel);
  const rowZs =
    spec.tableRows === 1
      ? [0.05]
      : spec.tableRows === 2
      ? [-0.82, 0.85]
      : [-1.26, 0.0, 1.26];

  const diningCenterX = spec.width * 0.22;
  const colsPerSide = spec.colsPerSide;
  const seatsPerRow = colsPerSide * 2;
  const rowIdx = Math.floor(dinerIndex / seatsPerRow) % rowZs.length;
  const inRow = dinerIndex % seatsPerRow;
  const isNorthSide = inRow < colsPerSide;
  const colIdx = inRow % colsPerSide;

  const usableSpan = spec.tableLength - 0.42;
  const stepX = colsPerSide > 1 ? usableSpan / (colsPerSide - 1) : 0;
  const seatX = diningCenterX - usableSpan / 2 + colIdx * stepX;
  const tableZ = rowZs[rowIdx];
  const seatZ = isNorthSide ? tableZ - 0.42 : tableZ + 0.42;
  const rotY = isNorthSide ? 0 : Math.PI;
  return { x: seatX, z: seatZ, rotY };
}

/**
 * Returns local kitchen/serving coordinates dynamically aligned with the current
 * Cookhouse building width so cooks always stand flush in front of the stove & counter!
 */
export function getCookhouseWorkSlot(
  slotIdx: number,
  isServing: boolean,
  totalVillagePop: number,
  diningLevel = 1
): { x: number; z: number; rotY: number } {
  const spec = getCookhouseSizeSpec(totalVillagePop, diningLevel);
  const halfW = spec.width / 2;
  const halfD = spec.depth / 2;
  const dividerX = -halfW * 0.24;

  if (isServing) {
    const zs = [-0.55, 0.12, 0.72, -1.05, 1.05];
    return {
      x: dividerX - 0.46,
      z: THREE.MathUtils.clamp(zs[slotIdx % zs.length], -halfD + 0.75, halfD - 0.75),
      rotY: Math.PI / 2
    };
  }

  const kitchenX = -halfW + 1.02;
  const stoveZ = -halfD + 1.15;
  const slots = [
    { x: kitchenX, z: stoveZ + 0.48, rotY: Math.PI }, // stirring cauldron at stove
    { x: kitchenX - 0.32, z: 0.12, rotY: -Math.PI / 2 }, // chopping meat & herbs at chef's prep block
    { x: dividerX - 0.46, z: -0.18, rotY: Math.PI / 2 }, // plating bowls onto serving pass-through
    { x: kitchenX + 0.34, z: stoveZ + 0.5, rotY: Math.PI }, // tending brick bake-oven
    { x: kitchenX + 0.12, z: halfD - 1.12, rotY: 0 } // pulling spices & meat from larder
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
 * Dynamic Population-Scaling 3D Cookhouse & Village Dining Hall:
 * - Actual building dimensions AND banquet table length/rows grow with population (Stages 1..4)
 * - Strictly inside plot envelope (|x| <= 3.70, z in [-2.75, +3.75]) — zero road/building overlap
 * - Floating roof-top expansion beacon shows when population warrants upgrading the hall
 * - Zero per-building PointLights (uses shared scene interior focus light + emissives) -> 60 FPS!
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
  private readonly hallTimberMat: THREE.MeshStandardMaterial;
  private readonly hallRoofMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly stewMat: THREE.MeshStandardMaterial;
  private readonly bowlMat: THREE.MeshStandardMaterial;
  private readonly runnerMat: THREE.MeshStandardMaterial;
  private readonly sackMat: THREE.MeshStandardMaterial;
  private readonly candleGlowMat: THREE.MeshStandardMaterial;
  private readonly flameGoldMat: THREE.MeshStandardMaterial;
  private readonly steamMat: THREE.MeshBasicMaterial;
  private readonly roofAlertMat: THREE.MeshStandardMaterial;
  private readonly roofAlertRingMat: THREE.MeshBasicMaterial;

  private flames: THREE.Mesh[] = [];
  private ladlePivots: THREE.Group[] = [];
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
  private chimneyLocalPos = new THREE.Vector3(-1.9, 5.4, -1.2);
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
      color: 0xffe6b0,
      emissive: 0xf7a23b,
      emissiveIntensity: 2.0,
      roughness: 0.25
    });
    this.hallTimberMat = mats.timber.clone();
    this.hallTimberMat.color.setHex(0xb8865c);
    this.hallRoofMat = new THREE.MeshStandardMaterial({
      color: 0x52312a,
      roughness: 0.82,
      metalness: 0.16
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa63d,
      emissive: 0xff5a12,
      emissiveIntensity: 2.8
    });
    this.stewMat = new THREE.MeshStandardMaterial({ color: 0xb85826, roughness: 0.45 });
    this.bowlMat = new THREE.MeshStandardMaterial({ color: 0xe2dbd0, roughness: 0.4 });
    this.runnerMat = new THREE.MeshStandardMaterial({ color: 0x8d2b2b, roughness: 0.88 });
    this.sackMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: 0.94 });
    this.candleGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfff0b8,
      emissive: 0xffa838,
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
      opacity: 0.45,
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
      color: 0xffd268,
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
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.35, 0.08, 6.4)),
      new THREE.LineBasicMaterial({
        color: 0xd99848,
        transparent: true,
        opacity: 0.92
      })
    );
    selLines.position.set(0, 0.08, 0.4);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildRoofAlertBeacon();
    this.buildUpgradeBeacons();

    const spec = getCookhouseSizeSpec(totalCitizens, data.upgrades.dining);
    this.lastHallStage = spec.stage;
    this.rebuildShellAndRoof(data.upgrades, totalCitizens);
    this.rebuildInterior(data.upgrades, totalCitizens);
    this.rebuildDiningHall(data.upgrades.dining, totalCitizens);
    this.rebuildMealTrays(data.cookedMeals, totalCitizens, data.upgrades.dining);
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
    const cloned = base.clone();
    this.roofMats.push(cloned);
    return cloned;
  }

  /**
   * Floating exterior upgrade indicator shown directly above the roof whenever
   * village population outgrows the current Dining Hall or Kitchen tier!
   */
  private buildRoofAlertBeacon(): void {
    const upper = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.36, 4), this.roofAlertMat);
    upper.position.y = 0.24;
    this.roofAlertBeacon.add(upper);

    const lower = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.28, 4), this.roofAlertMat);
    lower.position.y = -0.06;
    this.roofAlertBeacon.add(lower);

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.38, 18), this.roofAlertRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.26;
    this.roofAlertBeacon.add(ring);

    this.roofAlertBeacon.position.set(0.35, 5.25, 0.1);
    this.roofAlertBeacon.visible = false;
  }

  private buildUpgradeBeacons(): void {
    const anchors: Record<CookhouseUpgradeKey, [number, number, number]> = {
      kitchen: [-1.85, 2.35, -1.15],
      dining: [1.3, 2.25, 0.1],
      serving: [-0.65, 2.15, -0.15],
      larder: [-1.85, 2.1, 1.05],
      exterior: [0.25, 2.55, 2.45]
    };

    const keys: CookhouseUpgradeKey[] = ['kitchen', 'dining', 'serving', 'larder', 'exterior'];
    for (const k of keys) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);

      const mat = new THREE.MeshStandardMaterial({
        color: 0xffc66b,
        emissive: 0xf09d42,
        emissiveIntensity: 1.5,
        roughness: 0.25,
        metalness: 0.4,
        transparent: true,
        opacity: 0.92
      });

      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 4), mat);
      cone.position.y = 0.08;
      g.add(cone);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 4), mat);
      tail.rotation.x = Math.PI;
      tail.position.y = -0.1;
      g.add(tail);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffbe63,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.22;
      g.add(ring);

      g.traverse((ch) => {
        ch.userData = { pickType: 'cookhouse_beacon', cookhouseId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private rebuildShellAndRoof(u: CookhouseUpgradeState, totalCitizens: number): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const m = this.mats;
    const spec = getCookhouseSizeSpec(totalCitizens, u.dining);

    const rTimber = this.cloneRoofMat(this.hallTimberMat);
    const rRoof = this.cloneRoofMat(this.hallRoofMat);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(m.iron);
    const rBrass = this.cloneRoofMat(m.brass);
    const rStone = this.cloneRoofMat(m.stone);

    const bodyW = spec.width;
    const bodyD = spec.depth;
    const bodyH = 2.05 + (spec.stage - 1) * 0.12;
    const wallT = 0.2;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.2;

    // Update interior beacon positions to match live building width/depth!
    const halfW = bodyW / 2;
    const halfD = bodyD / 2;
    if (this.beaconMeshes.kitchen) {
      this.beaconMeshes.kitchen.group.position.set(-halfW + 1.0, 2.35, -halfD + 0.95);
    }
    if (this.beaconMeshes.dining) {
      this.beaconMeshes.dining.group.position.set(bodyW * 0.22, 2.25, 0.05);
    }
    if (this.beaconMeshes.serving) {
      this.beaconMeshes.serving.group.position.set(-halfW * 0.24, 2.15, -0.1);
    }
    if (this.beaconMeshes.larder) {
      this.beaconMeshes.larder.group.position.set(-halfW + 1.0, 2.1, halfD - 0.95);
    }

    // 1. Foundation & Hall Floorboards
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.3, floorY, bodyD + 0.3),
      m.stone
    );
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floorBoard = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - wallT * 1.4, 0.05, bodyD - wallT * 1.4),
      m.interiorFloor
    );
    floorBoard.position.set(0, floorY + 0.025, 0);
    floorBoard.receiveShadow = true;
    this.shellGroup.add(floorBoard);

    // 2. Four Hollow Perimeter Walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.hallTimberMat);
    backWall.position.set(0, wallY, -halfD + wallT / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    this.shellGroup.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.hallTimberMat);
    leftWall.position.set(-halfW + wallT / 2, wallY, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    this.shellGroup.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.hallTimberMat);
    rightWall.position.set(halfW - wallT / 2, wallY, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    this.shellGroup.add(rightWall);

    const doorOpenW = spec.stage >= 3 ? 1.38 : 1.16;
    const frontLeftW = Math.max(0.4, halfW + doorX - doorOpenW / 2);
    const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(frontLeftW, bodyH, wallT), this.hallTimberMat);
    frontLeft.position.set(-halfW + frontLeftW / 2, wallY, halfD - wallT / 2);
    frontLeft.castShadow = true;
    frontLeft.receiveShadow = true;
    this.shellGroup.add(frontLeft);

    const frontRightW = Math.max(0.4, halfW - doorX - doorOpenW / 2);
    const frontRight = new THREE.Mesh(new THREE.BoxGeometry(frontRightW, bodyH, wallT), this.hallTimberMat);
    frontRight.position.set(halfW - frontRightW / 2, wallY, halfD - wallT / 2);
    frontRight.castShadow = true;
    frontRight.receiveShadow = true;
    this.shellGroup.add(frontRight);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.08, 0.42, wallT), this.hallTimberMat);
    lintel.position.set(doorX, floorY + bodyH - 0.21, halfD - wallT / 2);
    this.shellGroup.add(lintel);

    for (const cx of [-halfW, halfW]) {
      for (const cz of [-halfD, halfD]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, bodyH + 0.08, 0.24),
          u.exterior >= 2 ? m.iron : m.darkTimber
        );
        post.position.set(cx, wallY, cz);
        this.shellGroup.add(post);

        if (u.exterior >= 3) {
          const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.35, 0.4), m.stone);
          buttress.position.set(cx * 1.01, 0.68, cz * 1.01);
          this.shellGroup.add(buttress);
        }
      }
    }

    // Warm Mullioned Dining Hall Windows (scale cleanly with building size!)
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.06, 1.72, 0.24), m.darkTimber);
    doorFrame.position.set(doorX, floorY + 0.86, halfD - wallT / 2);
    this.shellGroup.add(doorFrame);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW - 0.16, 1.6, 0.12), m.doorWood);
    doorPanel.position.set(doorX, floorY + 0.84, halfD - wallT / 2 + 0.03);
    this.shellGroup.add(doorPanel);

    const frontWinL = createHallWindow(0.78, 0.76, m.darkTimber, this.windowMat);
    frontWinL.position.set(-halfW + frontLeftW * 0.5, 1.56, halfD + 0.02);
    this.shellGroup.add(frontWinL);

    const frontWinR = createHallWindow(0.84, 0.76, m.darkTimber, this.windowMat);
    frontWinR.position.set(halfW - frontRightW * 0.5, 1.56, halfD + 0.02);
    this.shellGroup.add(frontWinR);

    const rightWinW = Math.min(1.85, bodyD * 0.34);
    const rightWin = createHallWindow(rightWinW, 0.82, m.darkTimber, this.windowMat);
    rightWin.rotation.y = Math.PI / 2;
    rightWin.position.set(halfW + 0.02, 1.58, 0);
    this.shellGroup.add(rightWin);

    const backWin = createHallWindow(Math.min(1.65, bodyW * 0.24), 0.78, m.darkTimber, this.windowMat);
    backWin.position.set(bodyW * 0.18, 1.58, -halfD - 0.02);
    this.shellGroup.add(backWin);

    // 3. Porch, Hanging Brass Stew-Pot Sign & Strict-Bounded Terrace (always <= z +3.72, |x| <= 3.70!)
    const porchDepth = Math.min(1.1, 3.55 - halfD);
    const porchW = Math.min(bodyW - 0.8, u.exterior >= 2 ? 2.9 : 2.45);
    const porchDeck = new THREE.Mesh(
      new THREE.BoxGeometry(porchW, 0.34, porchDepth),
      u.exterior >= 3 ? m.stone : m.darkTimber
    );
    porchDeck.position.set(doorX, 0.2, halfD + porchDepth * 0.5);
    porchDeck.receiveShadow = true;
    this.shellGroup.add(porchDeck);

    const step = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.36), m.stone);
    step.position.set(doorX, 0.08, Math.min(3.54, halfD + porchDepth + 0.14));
    this.shellGroup.add(step);

    const postOffset = porchW * 0.44;
    for (const side of [-1, 1]) {
      const pPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 1.9, 0.15),
        u.exterior >= 3 ? m.iron : m.darkTimber
      );
      pPost.position.set(doorX + side * postOffset, 1.28, halfD + porchDepth - 0.1);
      this.shellGroup.add(pPost);
    }

    const awning = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.15, 0.12, porchDepth + 0.22), this.hallRoofMat);
    awning.position.set(doorX, 2.28, halfD + porchDepth * 0.52);
    awning.rotation.x = 0.24;
    this.shellGroup.add(awning);

    const awningSnow = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.18, 0.13, porchDepth + 0.14), m.snowRoof);
    awningSnow.position.set(doorX, 2.38, halfD + porchDepth * 0.52);
    awningSnow.rotation.x = 0.24;
    this.shellGroup.add(awningSnow);

    // Signature Hanging Brass Stew-Pot Signboard
    const signZ = Math.min(3.64, halfD + porchDepth + 0.12);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.4, 0.1), m.darkTimber);
    signBoard.position.set(doorX, 2.34, signZ);
    this.shellGroup.add(signBoard);
    const signPot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), m.brass);
    signPot.scale.set(1.15, 0.85, 0.5);
    signPot.position.set(doorX, 2.32, signZ + 0.07);
    this.shellGroup.add(signPot);

    const lanternGlobe = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.windowMat);
    lanternGlobe.position.set(doorX + postOffset - 0.2, 2.0, halfD + porchDepth - 0.18);
    this.shellGroup.add(lanternGlobe);

    // Exterior Upgrade Terrace & Yard Lamps strictly tucked inside |x| <= 3.68, z in [-2.68, +3.68]
    const apronW = Math.min(7.35, bodyW + 0.45);
    const apronD = Math.min(6.3, bodyD + 1.35);
    const apronZ = Math.min(0.45, 3.65 - apronD / 2);
    if (u.exterior >= 2) {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(apronW, 0.09, apronD), m.stone);
      apron.position.set(0, 0.03, apronZ);
      apron.receiveShadow = true;
      this.shellGroup.add(apron);
      this.addYardLamp(-Math.min(3.15, halfW - 0.25), Math.min(3.38, halfD + 0.72));
    }

    if (u.exterior >= 3) {
      this.addYardLamp(Math.min(3.15, halfW - 0.25), Math.min(3.38, halfD + 0.72));

      const brazierX = Math.min(2.65, halfW - 0.75);
      const brazierZ = Math.min(3.35, halfD + 0.7);
      const brazierStand = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.8, 6), m.iron);
      brazierStand.position.set(brazierX, 0.4, brazierZ);
      this.shellGroup.add(brazierStand);

      const embers = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), this.emberMat);
      embers.position.set(brazierX, 0.88, brazierZ);
      this.shellGroup.add(embers);
    }

    // 4. REMOVABLE ROOF GROUP (scales smoothly with building size!)
    const gableH = 1.52 + (spec.stage - 1) * 0.16;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-halfD, 0);
    gableShape.lineTo(halfD, 0);
    gableShape.lineTo(0, gableH);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, {
      depth: bodyW - 0.06,
      bevelEnabled: false
    });
    gableGeom.rotateY(Math.PI / 2);
    gableGeom.translate(-(bodyW - 0.06) / 2, floorY + bodyH, 0);
    const gableMesh = new THREE.Mesh(gableGeom, rTimber);
    gableMesh.castShadow = true;
    this.roofGroup.add(gableMesh);

    const roofOverhangX = Math.min(0.45, 3.68 - halfW);
    const roofW = bodyW + roofOverhangX * 2;
    const slopeHalfRun = halfD + 0.28;
    const slopeLen = Math.hypot(slopeHalfRun, gableH);
    const pitch = Math.atan2(gableH, halfD);
    const slopeMidY = floorY + bodyH + gableH * 0.5;
    const slopeMidZ = halfD * 0.56;

    for (const side of [-1, 1]) {
      const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.14, slopeLen), rRoof);
      roofSlope.position.set(0, slopeMidY, side * slopeMidZ);
      roofSlope.rotation.x = side * pitch;
      roofSlope.castShadow = true;
      this.roofGroup.add(roofSlope);

      const snowSlab = new THREE.Mesh(
        new THREE.BoxGeometry(roofW + 0.06, 0.2, slopeLen - 0.1),
        rSnow
      );
      snowSlab.position.set(0, slopeMidY + 0.15, side * (slopeMidZ + 0.04));
      snowSlab.rotation.x = side * pitch;
      this.roofGroup.add(snowSlab);
    }
    const ridgeY = floorY + bodyH + gableH + 0.12;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.1, 0.22, 0.36), rSnow);
    ridge.position.set(0, ridgeY, 0);
    this.roofGroup.add(ridge);

    if (u.exterior >= 2 || spec.stage >= 3) {
      const ribCount = spec.stage >= 3 ? 4 : 3;
      for (let i = 0; i < ribCount; i++) {
        const rx = -halfW * 0.72 + (i / (ribCount - 1)) * (halfW * 1.44);
        for (const side of [-1, 1]) {
          const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, slopeLen + 0.06), rIron);
          brace.position.set(rx, slopeMidY + 0.2, side * (slopeMidZ + 0.04));
          brace.rotation.x = side * pitch;
          this.roofGroup.add(brace);
        }
      }
    }

    if (u.exterior >= 3 || spec.stage >= 4) {
      const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 0.8, 8), rBrass);
      cupola.position.set(bodyW * 0.18, ridgeY + 0.32, 0);
      this.roofGroup.add(cupola);
      const cupCap = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.44, 8), rIron);
      cupCap.position.set(bodyW * 0.18, ridgeY + 0.9, 0);
      this.roofGroup.add(cupCap);
    }

    // Kitchen Stone Chimney on back-left above the Cooking Cauldrons
    const chimX = -halfW + 1.0;
    const chimZ = -halfD + 0.9;
    const chimH = u.kitchen >= 2 ? 2.65 : 2.15;
    const chimStone = new THREE.Mesh(new THREE.BoxGeometry(0.88, chimH, 0.88), rStone);
    chimStone.position.set(chimX, floorY + bodyH + chimH * 0.45, chimZ);
    this.roofGroup.add(chimStone);
    const chimTopY = floorY + bodyH + chimH * 0.95;
    const chimCrown = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.22, 1.06),
      u.kitchen === 3 ? rBrass : rIron
    );
    chimCrown.position.set(chimX, chimTopY, chimZ);
    this.roofGroup.add(chimCrown);
    this.chimneyLocalPos.set(chimX, chimTopY + 0.2, chimZ);
    this.roofAlertBeacon.position.set(bodyW * 0.12, ridgeY + 1.1, 0);

    const tagHall = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'cookhouse', cookhouseId: this.id };
      });
    };
    tagHall(this.shellGroup);
    tagHall(this.roofGroup);
  }

  private addYardLamp(lx: number, lz: number): void {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 2.5, 6), this.mats.iron);
    pole.position.y = 1.25;
    g.add(pole);
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), this.windowMat);
    bulb.position.y = 2.58;
    g.add(bulb);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 6), this.mats.brass);
    cap.position.y = 2.75;
    g.add(cap);
    g.position.set(lx, 0, lz);
    this.shellGroup.add(g);
  }

  private tagStation(group: THREE.Group, key: CookhouseUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'cookhouse_item', cookhouseId: this.id, upgradeKey: key };
    });
  }

  private rebuildInterior(u: CookhouseUpgradeState, totalCitizens: number): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.flames = [];
    this.ladlePivots = [];
    this.prepKnife = null;
    this.steamPuffs = [];
    const floorY = 0.51;
    const m = this.mats;
    const spec = getCookhouseSizeSpec(totalCitizens, u.dining);
    const halfW = spec.width / 2;
    const halfD = spec.depth / 2;

    this.emberMat.emissiveIntensity = 2.5 + u.kitchen * 0.5;

    // Distinct Stone Hearth Floor Apron separating the Kitchen Working Zone from the Dining Hall!
    const kitchenZoneW = Math.max(1.85, halfW * 0.72);
    const kitchenTile = new THREE.Mesh(
      new THREE.BoxGeometry(kitchenZoneW, 0.024, spec.depth - 0.52),
      m.stone
    );
    kitchenTile.position.set(-halfW + kitchenZoneW / 2 + 0.18, floorY + 0.012, 0);
    kitchenTile.receiveShadow = true;
    this.interiorGroup.add(kitchenTile);

    // --- 1. KITCHEN STOVE, BAKE-OVEN HOOD & STEAMING CAULDRONS ---
    const kitchen = new THREE.Group();
    kitchen.position.set(-halfW + 1.02, floorY, -halfD + 0.92);

    const hearthBase = new THREE.Mesh(
      new THREE.BoxGeometry(u.kitchen >= 2 ? 1.52 : 1.18, 0.78, 0.98),
      u.kitchen >= 2 ? m.stone : m.iron
    );
    hearthBase.position.y = 0.39;
    kitchen.add(hearthBase);

    // Brick / Iron Stove Hood venting smoke up to the chimney
    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.74, 0.56, 4),
      u.kitchen >= 2 ? m.iron : m.stone
    );
    hood.rotation.y = Math.PI / 4;
    hood.position.set(0, 1.72, -0.05);
    kitchen.add(hood);

    const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.1), this.emberMat);
    firebox.position.set(0, 0.36, 0.49);
    kitchen.add(firebox);

    // Firewood log basket tucked beside the cooking range
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.36), m.darkTimber);
    basket.position.set(u.kitchen >= 2 ? 0.96 : 0.78, 0.14, 0.12);
    kitchen.add(basket);
    for (let fl = 0; fl < 3; fl++) {
      const fLog = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 6), m.timber);
      fLog.rotation.x = Math.PI / 2;
      fLog.position.set((u.kitchen >= 2 ? 0.96 : 0.78) + (fl - 1) * 0.09, 0.3, 0.12);
      kitchen.add(fLog);
    }

    const potXs = u.kitchen === 1 ? [0] : u.kitchen === 2 ? [-0.36, 0.36] : [-0.48, 0, 0.48];
    for (let i = 0; i < potXs.length; i++) {
      const px = potXs[i];
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.18, 0.32, 8),
        u.kitchen >= 2 ? m.brass : m.iron
      );
      pot.position.set(px, 0.92, 0.04);
      kitchen.add(pot);

      const stew = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 8), this.stewMat);
      stew.position.set(px, 1.08, 0.04);
      kitchen.add(stew);

      // Resting animated wooden stirring paddle circling inside cauldron
      const paddlePivot = new THREE.Group();
      paddlePivot.position.set(px, 1.09, 0.04);
      const ladleRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 5), m.timber);
      ladleRod.position.set(0.06, 0.14, 0);
      ladleRod.rotation.z = -0.35;
      paddlePivot.add(ladleRod);
      kitchen.add(paddlePivot);
      this.ladlePivots.push(paddlePivot);

      for (let s = 0; s < 2; s++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.06 + s * 0.02, 5, 5),
          this.steamMat
        );
        puff.position.set(px, 1.22 + s * 0.2, 0.04);
        kitchen.add(puff);
        this.steamPuffs.push({ mesh: puff, baseY: 1.2, phase: s * 0.5 + i * 0.27 });
      }
    }

    // Chef's Prep Butcher Block & Cutting Board along the left wall (z ~ 0.1)
    const prepBlock = new THREE.Group();
    prepBlock.position.set(-halfW + 0.62, floorY, 0.12);
    const blockBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 1.12), m.darkTimber);
    blockBase.position.y = 0.37;
    prepBlock.add(blockBase);
    const cuttingBoard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.72), m.timber);
    cuttingBoard.position.set(0.02, 0.77, 0);
    prepBlock.add(cuttingBoard);
    const roastCut = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.26, 7), this.stewMat);
    roastCut.rotation.x = Math.PI / 2;
    roastCut.position.set(0.02, 0.85, -0.14);
    prepBlock.add(roastCut);
    const knifeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.28), m.iron);
    knifeBlade.position.set(0.08, 0.84, 0.16);
    knifeBlade.rotation.y = 0.28;
    prepBlock.add(knifeBlade);
    this.prepKnife = knifeBlade;
    // Wall Spice Shelf & Hanging Copper Skillets above Prep Block
    const spiceShelf = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 1.15), m.darkTimber);
    spiceShelf.position.set(-0.22, 1.48, 0);
    prepBlock.add(spiceShelf);
    for (let sp = 0; sp < 4; sp++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 6), sp % 2 === 0 ? this.bowlMat : m.brass);
      jar.position.set(-0.2, 1.56, -0.36 + sp * 0.24);
      prepBlock.add(jar);
    }
    this.tagStation(prepBlock, 'kitchen');
    this.interiorGroup.add(prepBlock);

    if (u.kitchen >= 3) {
      for (const fx of [-0.16, 0, 0.16]) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 5), this.flameGoldMat);
        fl.position.set(fx, 0.48, 0.5);
        kitchen.add(fl);
        this.flames.push(fl);
      }
      const potRack = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.42), m.brass);
      potRack.position.set(0, 1.88, 0.28);
      kitchen.add(potRack);
      for (const px of [-0.46, 0, 0.46]) {
        const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 8), m.brass);
        pan.rotation.x = Math.PI / 2;
        pan.position.set(px, 1.66, 0.28);
        kitchen.add(pan);
      }
    }
    this.tagStation(kitchen, 'kitchen');
    this.interiorGroup.add(kitchen);
    this.stationGroups.kitchen = kitchen;

    // --- 2. PASS-THROUGH SERVING COUNTER WITH STACKED BOWLS & SOUP URN ---
    const serving = new THREE.Group();
    const dividerX = -halfW * 0.24;
    const counterLen = Math.max(1.9, spec.depth - 1.85);
    serving.position.set(dividerX, floorY, -0.1);

    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.1, counterLen),
      u.serving === 3 ? m.brass : m.timber
    );
    counterTop.position.y = 0.82;
    serving.add(counterTop);

    const counterBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.78, counterLen - 0.1),
      u.serving >= 2 ? m.darkTimber : m.timber
    );
    counterBody.position.y = 0.39;
    serving.add(counterBody);

    // Warm Baked Bread Loaf Tray resting on the serving counter
    const breadTray = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.22), m.darkTimber);
    breadTray.position.set(-0.08, 0.89, 0.04);
    serving.add(breadTray);
    const loaf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, 0.2, 7),
      new THREE.MeshStandardMaterial({ color: 0xc88d42, roughness: 0.88 })
    );
    loaf.rotation.z = Math.PI / 2;
    loaf.position.set(-0.08, 0.935, 0.04);
    serving.add(loaf);

    // Clean Bowl Stack ready for Lunch & Dinner service
    for (let st = 0; st < 4; st++) {
      const stackBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.045, 7), this.bowlMat);
      stackBowl.position.set(0.06, 0.89 + st * 0.038, counterLen * 0.34);
      serving.add(stackBowl);
    }

    if (u.serving >= 2) {
      const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.28, 8), m.brass);
      urn.position.set(0, 1.0, -counterLen * 0.34);
      serving.add(urn);
    }
    this.tagStation(serving, 'serving');
    this.interiorGroup.add(serving);
    this.stationGroups.serving = serving;

    // --- 3. MEAT LARDER & COLD PANTRY ---
    const larder = new THREE.Group();
    larder.position.set(-halfW + 1.0, floorY, halfD - 0.92);

    const larderBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, u.larder >= 2 ? 0.9 : 0.62, 0.92),
      u.larder === 3 ? m.stone : m.darkTimber
    );
    larderBox.position.y = u.larder >= 2 ? 0.45 : 0.31;
    larder.add(larderBox);

    for (const sx of [-0.28, 0.24]) {
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 5), this.sackMat);
      sack.scale.set(1.1, 0.75, 1.0);
      sack.position.set(sx, u.larder >= 2 ? 1.0 : 0.74, 0);
      larder.add(sack);
    }

    this.tagStation(larder, 'larder');
    this.interiorGroup.add(larder);
    this.stationGroups.larder = larder;
  }

  /**
   * Auto-Expanding Communal Dining Hall!
   * Grows table length (1.85m -> 2.48m -> 2.98m -> 3.28m) AND rows (1 -> 2 -> 3)
   * matching village population (6 -> 16 -> 30 -> 36 seats!).
   */
  rebuildDiningHall(diningLevel: InteriorLevel, totalCitizens: number): void {
    const spec = getCookhouseSizeSpec(totalCitizens, diningLevel);
    const sig = `${diningLevel}-${spec.stage}`;
    if (sig === this.lastDiningSignature) return;
    this.lastDiningSignature = sig;
    disposeGroupGeometries(this.diningGroup);

    const floorY = 0.51;
    const m = this.mats;
    const diningCenterX = spec.width * 0.22;
    const rowZs =
      spec.tableRows === 1
        ? [0.05]
        : spec.tableRows === 2
        ? [-0.82, 0.85]
        : [-1.26, 0.0, 1.26];

    if (diningLevel >= 2) {
      const carpet = new THREE.Mesh(
        new THREE.BoxGeometry(spec.tableLength + 0.35, 0.028, spec.depth - 1.15),
        diningLevel === 3 ? m.rugTier3 : m.rugTier2
      );
      carpet.position.set(diningCenterX, floorY + 0.015, 0.02);
      carpet.receiveShadow = true;
      this.diningGroup.add(carpet);
    }

    const usableSpan = spec.tableLength - 0.42;
    const stepX = spec.colsPerSide > 1 ? usableSpan / (spec.colsPerSide - 1) : 0;

    for (const tz of rowZs) {
      const tGroup = new THREE.Group();
      tGroup.position.set(diningCenterX, floorY, tz);

      // Long Banquet Table scaled to spec.tableLength!
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(spec.tableLength, 0.08, 0.58),
        diningLevel === 3 ? m.darkTimber : m.timber
      );
      top.position.y = 0.62;
      tGroup.add(top);

      const legOffset = spec.tableLength * 0.4;
      for (const lx of [-legOffset, legOffset]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.46), m.darkTimber);
        leg.position.set(lx, 0.3, 0);
        tGroup.add(leg);
      }

      // Flanking Communal Benches
      for (const side of [-1, 1]) {
        const bench = new THREE.Mesh(
          new THREE.BoxGeometry(spec.tableLength - 0.08, 0.06, 0.22),
          diningLevel >= 2 ? m.darkTimber : m.timber
        );
        bench.position.set(0, 0.34, side * 0.42);
        tGroup.add(bench);

        if (diningLevel === 3) {
          const cushion = new THREE.Mesh(
            new THREE.BoxGeometry(spec.tableLength - 0.14, 0.04, 0.18),
            this.runnerMat
          );
          cushion.position.set(0, 0.38, side * 0.42);
          tGroup.add(cushion);
        }
      }

      if (diningLevel === 3) {
        const runner = new THREE.Mesh(
          new THREE.BoxGeometry(spec.tableLength + 0.04, 0.02, 0.2),
          this.runnerMat
        );
        runner.position.y = 0.67;
        tGroup.add(runner);

        const candleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.14, 7), m.brass);
        candleBase.position.set(0, 0.74, 0);
        tGroup.add(candleBase);
        const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), this.candleGlowMat);
        flame.position.set(0, 0.85, 0);
        tGroup.add(flame);
      }

      // Stew Bowls aligned 1-to-1 with every seat column
      for (let c = 0; c < spec.colsPerSide; c++) {
        const bx = -usableSpan / 2 + c * stepX;
        for (const side of [-0.16, 0.16]) {
          const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.055, 6), this.bowlMat);
          bowl.position.set(bx, 0.675, side);
          tGroup.add(bowl);
          if (diningLevel >= 2) {
            const stew = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 6), this.stewMat);
            stew.position.set(bx, 0.705, side);
            tGroup.add(stew);
          }
        }
      }

      this.diningGroup.add(tGroup);
    }

    this.tagStation(this.diningGroup, 'dining');
    this.stationGroups.dining = this.diningGroup;
  }

  private rebuildMealTrays(
    cookedMeals: number,
    totalCitizens: number,
    diningLevel: InteriorLevel
  ): void {
    const spec = getCookhouseSizeSpec(totalCitizens, diningLevel);
    const tier = Math.min(6, Math.ceil(cookedMeals / 3));
    const key = tier * 10 + spec.stage;
    if (key === this.lastMealVisualTier) return;
    this.lastMealVisualTier = key;
    disposeGroupGeometries(this.mealTrayGroup);

    if (cookedMeals <= 0) return;
    const dividerX = -(spec.width / 2) * 0.24;
    for (let i = 0; i < tier; i++) {
      const tz = -0.58 + i * 0.26;
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.2), this.mats.darkTimber);
      tray.position.set(dividerX, 1.4, tz);
      this.mealTrayGroup.add(tray);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.075, 6), this.stewMat);
      bowl.position.set(dividerX, 1.45, tz);
      this.mealTrayGroup.add(bowl);
    }
    this.tagStation(this.mealTrayGroup, 'serving');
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
      this.rebuildShellAndRoof(data.upgrades, totalCitizens);
      this.rebuildInterior(data.upgrades, totalCitizens);
    }

    this.rebuildDiningHall(data.upgrades.dining, totalCitizens);
    this.rebuildMealTrays(data.cookedMeals, totalCitizens, data.upgrades.dining);

    // Smooth visual expansion bounce when the Cookhouse grows for population!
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

    // Floating Roof-Top Expansion Indicator (visible even when roof is closed!)
    const showRoofAlert = needsExpansionAlert && recommendedKey !== null && this.roofOpenFactor < 0.45;
    this.roofAlertBeacon.visible = showRoofAlert;
    if (showRoofAlert && recommendedKey) {
      this.roofAlertBeacon.rotation.y = elapsed * 1.8;
      this.roofAlertBeacon.position.y =
        4.9 + (spec.stage - 1) * 0.25 + Math.sin(elapsed * 4.2) * 0.14;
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

    // Animate Flames, Stirring Ladles, Chef Knife & Simmering Cauldron Steam (worker-driven!)
    const kitchenActive = data.insideCooks > 0;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      kitchenActive ? 1.0 : 0.0,
      1 - Math.exp(-(kitchenActive ? 4.5 : 2.8) * dt)
    );
    for (let i = 0; i < this.ladlePivots.length; i++) {
      this.ladlePivots[i].rotation.y += dt * 2.6 * this.workSpinFactor * (i % 2 === 0 ? 1 : -1);
    }
    if (this.prepKnife) {
      this.prepKnife.position.y =
        this.workSpinFactor > 0.15
          ? 0.83 + Math.abs(Math.sin(elapsed * 9.5)) * 0.12 * this.workSpinFactor
          : 0.82;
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
      fl.scale.set(1, 0.8 + Math.sin(elapsed * 13 + i * 2) * 0.28, 1);
      fl.rotation.y = elapsed * 2 + i;
    }
    for (const sp of this.steamPuffs) {
      const cyc = (elapsed * 0.58 + sp.phase) % 1;
      sp.mesh.position.y = sp.baseY + cyc * 0.54;
      sp.mesh.scale.setScalar(0.75 + cyc * 0.95);
    }
    this.steamMat.opacity = 0.34 + Math.sin(elapsed * 3.2) * 0.1;

    const warmthGlow: Record<WarmthBand, number> = {
      warm: 2.25,
      chilly: 1.6,
      cold: 0.9,
      freezing: 0.45
    };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
