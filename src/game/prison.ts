import * as THREE from 'three';
import {
  PrisonData,
  PrisonUpgradeKey,
  PrisonUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

/**
 * 6 spacious maximum-security holding cells arranged symmetrically flush
 * against North (z = -2.16) and South (z = +2.56) inner walls!
 * Wide 1.42 m central inspection corridor spans z ∈ [-0.51, +0.91] (center z = +0.20).
 */
export const PRISON_CELL_SLOTS: Array<{ x: number; z: number; north: boolean }> = [
  { x: -2.52, z: -1.32, north: true },
  { x: -1.16, z: -1.32, north: true },
  { x: 0.2, z: -1.32, north: true },
  { x: -2.52, z: 1.72, north: false },
  { x: -1.16, z: 1.72, north: false },
  { x: 0.2, z: 1.72, north: false }
];

export interface PrisonGuardSlot {
  x: number;
  z: number;
  rotY: number;
  label: string;
}

/**
 * 5 clear indoor warden patrol & inspection stations inside the 7.10 × 5.20 m Prison!
 * Every slot sits on open floor along the widened z = +0.20 corridor or clear warden bay.
 */
export const PRISON_GUARD_SLOTS: PrisonGuardSlot[] = [
  { x: -1.84, z: 0.2, rotY: Math.PI, label: 'Inspecting north cellblock bars' },
  { x: -0.46, z: 0.2, rotY: 0, label: 'Checking south cellblock locks' },
  { x: 1.48, z: -0.78, rotY: Math.PI * 0.65, label: 'Logging arrest ledger at desk' },
  { x: 1.62, z: -1.32, rotY: Math.PI, label: 'Checking brass cell-key cabinet' },
  { x: 1.96, z: 0.58, rotY: Math.PI / 2, label: 'Monitoring cellblock boiler stove' }
];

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
 * 3D Expanded Fortified City Prison & Detention Cellblock Actor (7.10 × 5.20 m):
 * - Strictly fits inside plot envelope (|x| <= 3.70, z ∈ [-2.75, +3.75]).
 * - Clean half-stone + upper wrought-iron barred cell partitions so EVERY cell, cot,
 *   bucket, stool, radiator, and pacing striped prisoner is unmistakably readable!
 * - Zero floating pipes: boiler steam elbow feeds directly into the right granite wall
 *   with a mounted brass flange collar; main copper stovepipe rises straight into roof stack!
 * - Clear 1.42 m central brass-lined inspection avenue: guard bench sits tucked flush
 *   against the far-west end wall looking straight down the aisle (ZERO obstruction!).
 * - Zero extra PointLights!
 */
export class PrisonActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly prisonerGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly graniteMat: THREE.MeshStandardMaterial;
  private readonly trimStoneMat: THREE.MeshStandardMaterial;
  private readonly roofSlateMat: THREE.MeshStandardMaterial;
  private readonly barIronMat: THREE.MeshStandardMaterial;
  private readonly copperMat: THREE.MeshStandardMaterial;
  private readonly valveRedMat: THREE.MeshStandardMaterial;
  private readonly prisonerMat: THREE.MeshStandardMaterial;
  private readonly prisonerStripeMat: THREE.MeshStandardMaterial;
  private readonly linenMat: THREE.MeshStandardMaterial;
  private readonly blanketMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private prisonerRigs: Array<{
    mesh: THREE.Group;
    leftArm: THREE.Mesh;
    rightArm: THREE.Mesh;
    baseX: number;
    baseZ: number;
    phase: number;
  }> = [];
  private searchLamps: THREE.Object3D[] = [];
  private bellPivots: THREE.Object3D[] = [];
  private emberMesh: THREE.Mesh | null = null;
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: PrisonUpgradeState;
  private lastPrisonerVis = -1;
  private lastCellLvl = -1;
  private pulseTimer = 1;
  private roofOpenFactor = 0;
  private chimneyLocalPos = new THREE.Vector3(2.68, 6.18, 0.58);

  private popTimers: Record<PrisonUpgradeKey, number> = {
    cells: 1,
    security: 1,
    yard: 1,
    hearth: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<PrisonUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      PrisonUpgradeKey,
      { group: THREE.Group; mat: THREE.MeshStandardMaterial; ringMat: THREE.MeshBasicMaterial; baseY: number }
    >
  > = {};

  constructor(data: PrisonData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.65, data.z);

    this.graniteMat = new THREE.MeshStandardMaterial({ color: 0x4b525c, roughness: 0.9 });
    this.trimStoneMat = new THREE.MeshStandardMaterial({ color: 0x39404a, roughness: 0.92 });
    this.roofSlateMat = new THREE.MeshStandardMaterial({ color: 0x242a32, roughness: 0.78, metalness: 0.25 });
    this.barIronMat = new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.5, metalness: 0.78 });
    this.copperMat = new THREE.MeshStandardMaterial({ color: 0xb6713d, roughness: 0.34, metalness: 0.8 });
    this.valveRedMat = new THREE.MeshStandardMaterial({ color: 0xb5342d, roughness: 0.55 });
    this.prisonerMat = new THREE.MeshStandardMaterial({ color: 0xc87a2e, roughness: 0.88 });
    this.prisonerStripeMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.9 });
    this.linenMat = new THREE.MeshStandardMaterial({ color: 0xded8c8, roughness: 0.92 });
    this.blanketMat = new THREE.MeshStandardMaterial({ color: 0x546273, roughness: 0.95 });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffd996,
      emissive: 0xe6952e,
      emissiveIntensity: 1.9
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xff9a38,
      emissive: 0xff5a12,
      emissiveIntensity: 2.6
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.prisonerGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0x8ea8c4,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.65, 24), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0, 0.56, 0.2);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.38, 0.08, 6.2)),
      new THREE.LineBasicMaterial({ color: 0x8ea8c4, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.35);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
    this.rebuildPrisoners(data.prisonersCount, data.maxPrisoners, data.upgrades.cells);
  }

  isRoofOpen(): boolean {
    return this.roofOpenFactor > 0.35;
  }

  setSelected(selected: boolean): void {
    this.selectionRing.visible = selected;
  }

  triggerCompletionPulse(): void {
    this.pulseTimer = 0;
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
    const anchors: Record<PrisonUpgradeKey, [number, number, number]> = {
      cells: [-1.16, 2.48, -0.55],
      security: [2.15, 2.42, -1.35],
      yard: [-2.85, 2.48, 0.2],
      hearth: [2.68, 2.48, 0.58],
      exterior: [1.65, 2.85, 2.95]
    };
    for (const k of ['cells', 'security', 'yard', 'hearth', 'exterior'] as PrisonUpgradeKey[]) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xa8c2dc,
        emissive: 0x4c6e91,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.92
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 4), mat);
      cone.position.y = 0.08;
      g.add(cone);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xa8c2dc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.18;
      g.add(ring);
      g.traverse((ch) => {
        ch.userData = { pickType: 'prison_beacon', prisonId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private tagStation(group: THREE.Group, key: PrisonUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'prison_item', prisonId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: PrisonUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];
    this.bellPivots = [];

    const m = this.mats;
    const rGranite = this.cloneRoofMat(this.graniteMat);
    const rRoof = this.cloneRoofMat(this.roofSlateMat);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(this.barIronMat);
    const rBrass = this.cloneRoofMat(m.brass);

    const bodyW = 7.1;
    const bodyD = 5.2;
    const bodyZ = 0.2;
    const frontZ = bodyZ + bodyD / 2; // +2.80
    const backZ = bodyZ - bodyD / 2; // -2.40
    const bodyH = 2.42;
    const wallT = 0.24;
    const floorY = 0.48;
    const wallY = floorY + bodyH / 2;
    const doorX = 1.65;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.22, floorY, bodyD + 0.22), m.stone);
    plinth.position.set(0, floorY / 2, bodyZ);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.36, 0.05, bodyD - 0.36), m.stone);
    floor.position.set(0, floorY + 0.025, bodyZ);
    floor.receiveShadow = true;
    this.shellGroup.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.graniteMat);
    backWall.position.set(0, wallY, backZ + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.graniteMat);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, bodyZ);
    leftWall.castShadow = true;
    this.shellGroup.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.graniteMat);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, bodyZ);
    rightWall.castShadow = true;
    this.shellGroup.add(rightWall);

    const doorOpenW = 1.44;
    const fLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.graniteMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, frontZ - wallT / 2);
    this.shellGroup.add(fLeft);
    const fRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.graniteMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, frontZ - wallT / 2);
    this.shellGroup.add(fRight);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.14, 0.44, wallT + 0.04), this.trimStoneMat);
    lintel.position.set(doorX, floorY + bodyH - 0.22, frontZ - wallT / 2);
    this.shellGroup.add(lintel);

    const wainH = 0.68;
    const wainBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.48, wainH, 0.06), this.trimStoneMat);
    wainBack.position.set(0, floorY + wainH / 2, backZ + wallT + 0.03);
    this.shellGroup.add(wainBack);
    const wainLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, wainH, bodyD - 0.48), this.trimStoneMat);
    wainLeft.position.set(-bodyW / 2 + wallT + 0.03, floorY + wainH / 2, bodyZ);
    this.shellGroup.add(wainLeft);
    const wainRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, wainH, bodyD - 0.48), this.trimStoneMat);
    wainRight.position.set(bodyW / 2 - wallT - 0.03, floorY + wainH / 2, bodyZ);
    this.shellGroup.add(wainRight);

    for (const cx of [-bodyW / 2, bodyW / 2]) {
      for (const cz of [backZ, frontZ]) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, bodyH + 0.16, 0.32),
          u.exterior >= 2 ? this.barIronMat : this.trimStoneMat
        );
        pillar.position.set(cx, wallY, cz);
        pillar.castShadow = true;
        this.shellGroup.add(pillar);
        if (u.exterior === 3) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.42), m.stone);
          cap.position.set(cx, floorY + bodyH + 0.18, cz);
          this.shellGroup.add(cap);
        }
      }
    }

    for (const wx of [-2.42, -1.16, 0.1]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.72, 0.12), this.trimStoneMat);
      frame.position.set(wx, 1.66, frontZ + 0.01);
      this.shellGroup.add(frame);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.58, 0.14), this.windowMat);
      win.position.set(wx, 1.66, frontZ + 0.02);
      this.shellGroup.add(win);
      for (let b = -2; b <= 2; b++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.66, 5), this.barIronMat);
        bar.position.set(wx + b * 0.13, 1.66, frontZ + 0.1);
        this.shellGroup.add(bar);
      }
    }

    const porch = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.24, 0.68), m.stone);
    porch.position.set(doorX, 0.12, frontZ + 0.34);
    this.shellGroup.add(porch);
    for (const gx of [doorX - 0.88, doorX + 0.88]) {
      const gPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.02, 0.24), this.barIronMat);
      gPost.position.set(gx, floorY + 0.96, frontZ + 0.18);
      this.shellGroup.add(gPost);
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.windowMat);
      lamp.position.set(gx, floorY + 1.88, frontZ + 0.34);
      this.shellGroup.add(lamp);
      const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.1, 4), m.brass);
      lCap.position.set(gx, floorY + 2.01, frontZ + 0.34);
      this.shellGroup.add(lCap);
    }

    const gableH = 1.65;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-bodyD / 2, 0);
    gableShape.lineTo(bodyD / 2, 0);
    gableShape.lineTo(0, gableH);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, { depth: bodyW - 0.08, bevelEnabled: false });
    gableGeom.rotateY(Math.PI / 2);
    gableGeom.translate(-(bodyW - 0.08) / 2, floorY + bodyH, bodyZ);
    this.roofGroup.add(new THREE.Mesh(gableGeom, rGranite));

    const slopeLen = 3.55;
    const roofW = bodyW + 0.56;
    const pitch = Math.atan2(gableH, bodyD / 2);
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.14, slopeLen), rRoof);
      slope.position.set(0, 3.68, bodyZ + side * 1.38);
      slope.rotation.x = side * pitch;
      slope.castShadow = true;
      this.roofGroup.add(slope);
      const snow = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.04, 0.18, slopeLen - 0.12), rSnow);
      snow.position.set(0, 3.82, bodyZ + side * 1.42);
      snow.rotation.x = side * pitch;
      this.roofGroup.add(snow);
    }

    const bellFrame = new THREE.Group();
    bellFrame.position.set(-0.4, 4.92, bodyZ);
    for (const px of [-0.46, 0.46]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.96, 0.11), rIron);
      post.position.set(px, 0.25, 0);
      bellFrame.add(post);
    }
    const bellTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.52), rRoof);
    bellTop.position.set(0, 0.78, 0);
    bellFrame.add(bellTop);
    const bellXs = u.yard === 3 ? [-0.22, 0.22] : [0];
    for (const bx of bellXs) {
      const bellPivot = new THREE.Group();
      bellPivot.position.set(bx, 0.66, 0);
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 9), rBrass);
      bell.position.y = -0.2;
      bellPivot.add(bell);
      bellFrame.add(bellPivot);
      this.bellPivots.push(bellPivot);
    }
    this.roofGroup.add(bellFrame);

    const stack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.23, 2.05, 8),
      u.hearth === 3 ? rBrass : rIron
    );
    stack.position.set(2.68, 4.95, 0.58);
    this.roofGroup.add(stack);
    const stackCap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 8), rIron);
    stackCap.position.set(2.68, 6.08, 0.58);
    this.roofGroup.add(stackCap);
    this.chimneyLocalPos.set(2.68, 6.18, 0.58);

    const tagObj = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'prison', prisonId: this.id };
      });
    };
    tagObj(this.shellGroup);
    tagObj(this.roofGroup);
  }

  private rebuildInterior(u: PrisonUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.searchLamps = [];
    this.emberMesh = null;

    const floorY = 0.53;
    const m = this.mats;

    // --- 0. WIDE 1.42 m CENTRAL STONE INSPECTION CORRIDOR (z = +0.20, ZERO OBSTRUCTIONS!) ---
    const aisle = new THREE.Mesh(
      new THREE.BoxGeometry(4.18, 0.014, 1.06),
      new THREE.MeshStandardMaterial({ color: 0x353c46, roughness: 0.94 })
    );
    aisle.position.set(-1.12, floorY + 0.007, 0.2);
    this.interiorGroup.add(aisle);
    const brassLine = new THREE.Mesh(new THREE.BoxGeometry(4.06, 0.018, 0.045), m.brass);
    brassLine.position.set(-1.12, floorY + 0.009, 0.2);
    this.interiorGroup.add(brassLine);
    const drain = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.022, 0.28), this.barIronMat);
    drain.position.set(-1.16, floorY + 0.01, 0.2);
    this.interiorGroup.add(drain);

    // Warden Entry Runner Mat cleanly leading inside front doorway (doorX = 1.65)
    const entryMat = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.018, 1.38),
      new THREE.MeshStandardMaterial({ color: 0x2e3b4e, roughness: 0.95 })
    );
    entryMat.position.set(1.65, floorY + 0.009, 1.84);
    this.interiorGroup.add(entryMat);

    // --- 1. 2 -> 4 -> 6 SPACIOUS CELLS WITH HALF-STONE + BARRED PARTITIONS! ---
    const cellsGrp = new THREE.Group();
    const cellCount = u.cells === 1 ? 2 : u.cells === 2 ? 4 : 6;
    const cellW = 1.3;
    const cellD = 1.62;
    for (let i = 0; i < cellCount; i++) {
      const slot = PRISON_CELL_SLOTS[i];
      const cell = new THREE.Group();
      cell.position.set(slot.x, floorY, slot.z);

      const pad = new THREE.Mesh(new THREE.BoxGeometry(cellW - 0.06, 0.012, cellD - 0.06), this.trimStoneMat);
      pad.position.y = 0.006;
      cell.add(pad);

      // Front wrought-iron bar grille facing central corridor!
      const barZ = slot.north ? cellD / 2 - 0.06 : -cellD / 2 + 0.06;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(cellW, 0.08, 0.08), this.barIronMat);
      topBar.position.set(0, 1.48, barZ);
      cell.add(topBar);
      const midBar = new THREE.Mesh(new THREE.BoxGeometry(cellW, 0.045, 0.07), this.barIronMat);
      midBar.position.set(0, 0.78, barZ);
      cell.add(midBar);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(cellW, 0.07, 0.08), this.barIronMat);
      botBar.position.set(0, 0.055, barZ);
      cell.add(botBar);
      for (let b = -4; b <= 4; b++) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.48, 5), this.barIronMat);
        rod.position.set(b * 0.145, 0.74, barZ);
        cell.add(rod);
      }
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.08), m.brass);
      lock.position.set(0.28, 0.82, barZ + (slot.north ? 0.04 : -0.04));
      cell.add(lock);

      // Half-height granite curb + UPPER wrought-iron divider bars (so every cell is 100% readable!)
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, cellD), this.graniteMat);
      curb.position.set(cellW / 2, 0.28, 0);
      cell.add(curb);
      const divTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, cellD), this.barIronMat);
      divTop.position.set(cellW / 2, 1.48, 0);
      cell.add(divTop);
      for (let db = -3; db <= 3; db++) {
        const dRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 5), this.barIronMat);
        dRod.position.set(cellW / 2, 1.02, db * 0.22);
        cell.add(dRod);
      }

      // Cleanly arranged Cell Furniture (cot on LEFT, stool + bucket on RIGHT, open pacing lane at front!)
      const cotZ = slot.north ? -0.28 : 0.28;
      const cotFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.22, 0.92),
        u.cells >= 2 ? this.barIronMat : m.darkTimber
      );
      cotFrame.position.set(-0.32, 0.16, cotZ);
      cell.add(cotFrame);
      const matt = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.84), this.linenMat);
      matt.position.set(-0.32, 0.29, cotZ);
      cell.add(matt);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.54), this.blanketMat);
      blanket.position.set(-0.32, 0.31, slot.north ? -0.41 : 0.41);
      cell.add(blanket);

      const bucket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.072, 0.18, 8),
        u.cells >= 2 ? m.iron : m.darkTimber
      );
      bucket.position.set(0.36, 0.09, slot.north ? -0.5 : 0.5);
      cell.add(bucket);

      if (u.cells >= 2) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.26, 8), this.barIronMat);
        stool.position.set(0.36, 0.13, slot.north ? -0.14 : 0.14);
        cell.add(stool);
      }
      if (u.cells === 3) {
        // Heated cell wall copper radiator pipe mounted flush on back/outer cell wall!
        const rad = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.82, 6), this.copperMat);
        rad.rotation.z = Math.PI / 2;
        rad.position.set(-0.08, 0.38, slot.north ? -cellD / 2 + 0.08 : cellD / 2 - 0.08);
        cell.add(rad);
      }

      cellsGrp.add(cell);
    }
    this.tagStation(cellsGrp, 'cells');
    this.interiorGroup.add(cellsGrp);
    this.stationGroups.cells = cellsGrp;

    // --- 2. WARDEN'S BOOKING, KEYS & RECORDS SUITE (back-right) ---
    const desk = new THREE.Group();
    desk.position.set(2.08, floorY, -1.32);
    const deskRug = new THREE.Mesh(
      new THREE.BoxGeometry(1.86, 0.018, 1.44),
      new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.95 })
    );
    deskRug.position.set(0.05, 0.009, 0.08);
    desk.add(deskRug);

    const dBody = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.74, 0.68), m.darkTimber);
    dBody.position.y = 0.37;
    desk.add(dBody);
    const dTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.74), m.timber);
    dTop.position.y = 0.76;
    desk.add(dTop);
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.035, 0.28), this.linenMat);
    ledger.position.set(-0.26, 0.805, 0.04);
    desk.add(ledger);
    const cuffs = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.016, 6, 10), m.iron);
    cuffs.rotation.x = Math.PI / 2;
    cuffs.position.set(0.14, 0.8, 0.12);
    desk.add(cuffs);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.22, 6), m.brass);
    lampBase.position.set(0.44, 0.9, -0.1);
    desk.add(lampBase);
    const dLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), this.windowMat);
    dLamp.position.set(0.44, 1.06, -0.1);
    desk.add(dLamp);
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.42), m.darkTimber);
    chair.position.set(-0.08, 0.2, -0.54);
    desk.add(chair);
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.08), m.darkTimber);
    chairBack.position.set(-0.08, 0.52, -0.72);
    desk.add(chairBack);

    const keyBoard = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.54, 0.06), m.darkTimber);
    keyBoard.position.set(0, 1.54, -0.79);
    desk.add(keyBoard);
    const keyCount = u.security >= 2 ? 6 : 4;
    for (let k = 0; k < keyCount; k++) {
      const kx = -0.42 + (k / Math.max(1, keyCount - 1)) * 0.84;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 5, 8), m.brass);
      ring.position.set(kx, 1.56, -0.75);
      desk.add(ring);
    }
    if (u.security >= 2) {
      // Filing cabinet neatly flush against right wall (clear of desk edge!)
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.08, 0.56), this.barIronMat);
      cab.position.set(1.01, 0.54, 0.05);
      desk.add(cab);
      for (let d = 0; d < 3; d++) {
        const knob = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.14), m.brass);
        knob.position.set(0.79, 0.34 + d * 0.26, 0.05);
        desk.add(knob);
      }
    }
    this.tagStation(desk, 'security');
    this.interiorGroup.add(desk);
    this.stationGroups.security = desk;

    // --- 3. BRICK-APRON CELLBLOCK BOILER STOVE (ZERO FLOATING PIPES!) ---
    const hearth = new THREE.Group();
    hearth.position.set(2.68, floorY, 0.58);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 1.32), m.stone);
    apron.position.y = 0.04;
    hearth.add(apron);
    const stove = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.42, 1.06, 12),
      u.hearth === 3 ? m.brass : this.barIronMat
    );
    stove.position.y = 0.57;
    hearth.add(stove);
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.1), this.emberMat);
    grate.position.set(-0.34, 0.36, 0);
    grate.rotation.y = Math.PI / 2;
    hearth.add(grate);
    this.emberMesh = grate;

    // Brass pressure dial mounted cleanly on stove front!
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), this.linenMat);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(-0.36, 0.84, 0);
    hearth.add(dial);

    // Main vertical copper stovepipe rising straight up into exact aligned roof stack!
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 1.48, 8),
      u.hearth >= 2 ? this.copperMat : this.barIronMat
    );
    pipe.position.set(0, 1.8, 0);
    hearth.add(pipe);

    if (u.hearth >= 2) {
      // Properly anchored short horizontal steam manifold feeding straight INTO right granite wall!
      const wallPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8), this.copperMat);
      wallPipe.rotation.z = Math.PI / 2;
      wallPipe.position.set(0.42, 0.82, 0);
      hearth.add(wallPipe);
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 10), m.brass);
      flange.rotation.z = Math.PI / 2;
      flange.position.set(0.61, 0.82, 0);
      hearth.add(flange);
      // Red boiler hand valve wheel
      const valve = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 10), this.valveRedMat);
      valve.position.set(0.44, 0.96, 0);
      hearth.add(valve);
    }

    const bin = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.28, 0.36), m.darkTimber);
    bin.position.set(0, 0.18, 0.72);
    hearth.add(bin);
    for (let li = 0; li < 3; li++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.32, 6), m.timber);
      log.rotation.x = Math.PI / 2;
      log.position.set(-0.12 + li * 0.12, 0.3, 0.72);
      hearth.add(log);
    }
    this.tagStation(hearth, 'hearth');
    this.interiorGroup.add(hearth);
    this.stationGroups.hearth = hearth;

    // --- 4. WALL-MOUNTED SECURITY SCONCES & END-OF-AISLE GUARD BENCH (`yard`) ---
    const yardGrp = new THREE.Group();
    // Sconce 1: Far-west end wall looking straight down the brass corridor!
    const wBracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.06), this.barIronMat);
    wBracket.position.set(-3.2, floorY + 1.56, 0.2);
    yardGrp.add(wBracket);
    const sconce1 = new THREE.Group();
    sconce1.position.set(-3.08, floorY + 1.52, 0.2);
    const b1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), this.windowMat);
    sconce1.add(b1);
    yardGrp.add(sconce1);
    this.searchLamps.push(sconce1);

    // Sconce 2: Corner iron arch post cleanly between cells & warden suite (NEVER blocking cell bars!)
    const cPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.58, 6), this.barIronMat);
    cPost.position.set(0.95, floorY + 0.79, -0.52);
    yardGrp.add(cPost);
    const sconce2 = new THREE.Group();
    sconce2.position.set(0.95, floorY + 1.62, -0.52);
    const b2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), this.windowMat);
    b2.position.z = 0.08;
    sconce2.add(b2);
    yardGrp.add(sconce2);
    this.searchLamps.push(sconce2);

    if (u.yard >= 2) {
      // Heavy oak-and-iron guard bench tucked FLUSH against far-west end wall (ZERO corridor blocking!)
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.92), this.barIronMat);
      bench.position.set(-3.06, floorY + 0.17, 0.2);
      yardGrp.add(bench);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.94), m.darkTimber);
      seat.position.set(-3.06, floorY + 0.36, 0.2);
      yardGrp.add(seat);
    }
    this.tagStation(yardGrp, 'yard');
    this.interiorGroup.add(yardGrp);
    this.stationGroups.yard = yardGrp;
  }

  private rebuildPrisoners(count: number, maxCap: number, cellLvl: number): void {
    const vis = Math.min(maxCap, Math.min(6, count));
    if (vis === this.lastPrisonerVis && cellLvl === this.lastCellLvl) return;
    this.lastPrisonerVis = vis;
    this.lastCellLvl = cellLvl;
    disposeGroupGeometries(this.prisonerGroup);
    this.prisonerRigs = [];

    const floorY = 0.53;
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3baa0, roughness: 0.8 });
    for (let i = 0; i < vis; i++) {
      const slot = PRISON_CELL_SLOTS[i];
      const p = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 7), this.prisonerMat);
      body.position.y = 0.36;
      p.add(body);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.1, 7), this.prisonerStripeMat);
      stripe.position.y = 0.44;
      p.add(stripe);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 7), skinMat);
      head.position.y = 0.72;
      p.add(head);
      const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.26, 5), this.prisonerMat);
      leftArm.position.set(-0.15, 0.48, 0.02);
      p.add(leftArm);
      const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.26, 5), this.prisonerMat);
      rightArm.position.set(0.15, 0.48, 0.02);
      p.add(rightArm);

      // Stand cleanly in the OPEN front strip behind the bars (zero bed/bar clipping!)
      const pz = slot.north ? slot.z + 0.46 : slot.z - 0.46;
      p.position.set(slot.x + 0.05, floorY, pz);
      this.prisonerGroup.add(p);
      this.prisonerRigs.push({
        mesh: p,
        leftArm,
        rightArm,
        baseX: slot.x + 0.05,
        baseZ: pz,
        phase: i * 1.45
      });
    }
  }

  update(
    dt: number,
    elapsed: number,
    data: PrisonData,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<PrisonUpgradeKey, boolean>
  ): void {
    const keys: PrisonUpgradeKey[] = ['cells', 'security', 'yard', 'hearth', 'exterior'];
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
    this.rebuildPrisoners(data.prisonersCount, data.maxPrisoners, data.upgrades.cells);

    const s = THREE.MathUtils.clamp(data.buildProgress, 0.05, 1);
    this.contentGroup.scale.set(1, 1 - Math.pow(1 - s, 3), 1);

    const distToCam = cameraPos.distanceTo(this.worldCenter);
    const distToFocus = cameraTarget.distanceTo(this.worldCenter);
    const shouldReveal = forceRoofOpen || distToCam < 17.5 || (distToFocus < 5.5 && distToCam < 22.5);
    this.roofOpenFactor = THREE.MathUtils.lerp(this.roofOpenFactor, shouldReveal ? 1 : 0, 1 - Math.exp(-7.5 * dt));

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

    // Smooth pacing inside each cell's clear front strip (zero clipping!)
    for (const pr of this.prisonerRigs) {
      const pace = Math.sin(elapsed * 1.3 + pr.phase);
      pr.mesh.position.x = pr.baseX + pace * 0.28;
      pr.mesh.position.y = 0.53 + Math.abs(Math.sin(elapsed * 2.6 + pr.phase)) * 0.025;
      pr.mesh.rotation.y = Math.cos(elapsed * 1.3 + pr.phase) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      const swing = Math.sin(elapsed * 2.6 + pr.phase) * 0.2;
      pr.leftArm.rotation.x = swing;
      pr.rightArm.rotation.x = -swing;
    }

    for (let i = 0; i < this.searchLamps.length; i++) {
      this.searchLamps[i].rotation.y = Math.sin(elapsed * 1.0 + i * 2.0) * 0.85;
    }
    for (let i = 0; i < this.bellPivots.length; i++) {
      this.bellPivots[i].rotation.z =
        data.prisonersCount > 0 ? Math.sin(elapsed * 3.1 + i * 1.3) * 0.14 : 0;
    }
    if (this.emberMesh) {
      this.emberMat.emissiveIntensity = 2.4 + Math.sin(elapsed * 9.0) * 0.35;
    }

    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.65);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 3.6);
      this.pulseRingMat.opacity = (1 - this.pulseTimer) * 0.72;
    } else {
      this.pulseRing.visible = false;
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
        b.group.position.y = b.baseY + Math.sin(elapsed * 3.8 + b.baseY * 2.2) * 0.08;
        b.group.rotation.y = elapsed * 1.6;
        b.group.scale.setScalar(isAff ? 1.0 : 0.72);
        b.mat.opacity = isAff ? 0.92 : 0.46;
        b.ringMat.opacity = isAff ? 0.56 : 0.22;
      }
    }

    const warmthGlow: Record<WarmthBand, number> = { warm: 2.15, chilly: 1.5, cold: 0.85, freezing: 0.35 };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
