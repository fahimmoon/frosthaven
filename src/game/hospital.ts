import * as THREE from 'three';
import {
  HospitalData,
  HospitalUpgradeKey,
  HospitalUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

/**
 * 8 mathematically spaced ward beds inside the 7.05 × 5.00 m Grand Hospital!
 * Interior clear floor: x ∈ [-3.30, +3.30], z ∈ [-2.28, +2.28].
 * - Bed dimensions: 0.60 × 1.24 m (center spacing X = 0.82 m -> crisp 0.22 m gap for nightstands & curtains!)
 * - North row z = -1.46 (z ∈ [-2.08, -0.84])
 * - Central nursing aisle rug z ∈ [-0.43, +0.43] (0.41 m clear floor buffer on BOTH sides!)
 * - South row z = +1.46 (z ∈ [+0.84, +2.08]), rightmost bed ends at x = -0.04 (clear of doorway x ∈ [+0.10, +1.60]!)
 */
export const HOSPITAL_WARD_BEDS: Array<{ x: number; z: number; rotY: number }> = [
  { x: -2.8, z: -1.46, rotY: 0 }, // 0: NW
  { x: -1.98, z: -1.46, rotY: 0 }, // 1: N-mid
  { x: -2.8, z: 1.46, rotY: Math.PI }, // 2: SW
  { x: -1.98, z: 1.46, rotY: Math.PI }, // 3: S-mid
  { x: -1.16, z: -1.46, rotY: 0 }, // 4: N-3
  { x: -1.16, z: 1.46, rotY: Math.PI }, // 5: S-3
  { x: -0.34, z: -1.46, rotY: 0 }, // 6: NE
  { x: -0.34, z: 1.46, rotY: Math.PI } // 7: SE
];

/**
 * Exact non-overlapping Doctor standing positions (every slot sits on open floor, NEVER inside tables or beds!)
 */
export const HOSPITAL_DOCTOR_SLOTS: Array<{ x: number; z: number; rotY: number }> = [
  { x: 1.42, z: -0.96, rotY: Math.PI }, // Standing in FRONT of Apothecary bench (bench z <= -1.32)
  { x: 1.62, z: 0.34, rotY: Math.PI / 2 }, // Standing BESIDE Surgical table (table x >= +1.97)
  { x: -1.57, z: 0.0, rotY: Math.PI }, // Center nursing corridor tending North beds
  { x: -0.75, z: 0.0, rotY: 0 } // Center nursing corridor tending South beds
];

function createHospitalWindow(
  width: number,
  height: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, height + 0.16, 0.12), frameMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.15), glassMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.055, height, 0.18), frameMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(width, 0.055, 0.18), frameMat));
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.08, 0.22), frameMat);
  sill.position.set(0, -height / 2 - 0.08, 0.05);
  g.add(sill);
  return g;
}

function createRedCross(
  size: number,
  depth: number,
  mat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.34, depth), mat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(size * 0.34, size, depth), mat));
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
 * Grand 3D Arctic Hospital / Infirmary Actor (Precision Floorplan):
 * - Larger civic footprint (7.05 × 5.00 m, taller 2.6 m walls, clerestory cupola & glowing red cross!)
 * - Strictly stays inside plot envelope (|x| <= 3.70, z ∈ [-2.75, +3.75]).
 * - Automatic zoom-triggered roof cutaway revealing zero-overlap diorama zones:
 *   1. Left Ward Wing: 4 → 6 → 8 facing iron/brass cots with crisp linens, red blankets,
 *      grounded nightstands + pitchers, brass overhead privacy curtain rails with floor stanchions,
 *      and IV tonic stands aligned beside headboards!
 *   2. Clear Central Nursing Corridor (`z ∈ [-0.43, +0.43]`) + inlaid red-cross entry emblem!
 *   3. Back-Right Apothecary & Herbal Elixir Lab (6 corked vials, bubbling flasks, brass centrifuge housing!)
 *   4. Mid-Right Surgical & Examination Bay (pedestal exam table, bolster, wheeled tray, anchored
 *      articulated surgical lamp post, and FLOOR-GROUNDED vital monitor stand with pulsing needle!)
 *   5. Far-Right Boiler Sterilizer Hearth (brick apron, copper stovepipe aligned straight to roof stack,
 *      flickering grate, brass pressure dial & steam puffs!)
 *   6. Front-Right Reception Desk welcoming incoming patients cleanly beside the doorway!
 * - Zero extra PointLights!
 */
export class HospitalActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly sickAlertBeacon = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly ivoryWallMat: THREE.MeshStandardMaterial;
  private readonly roofSlateMat: THREE.MeshStandardMaterial;
  private readonly redCrossMat: THREE.MeshStandardMaterial;
  private readonly linenMat: THREE.MeshStandardMaterial;
  private readonly tealFlaskMat: THREE.MeshStandardMaterial;
  private readonly amberFlaskMat: THREE.MeshStandardMaterial;
  private readonly chromeMat: THREE.MeshStandardMaterial;
  private readonly copperMat: THREE.MeshStandardMaterial;
  private readonly corkMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly steamMat: THREE.MeshBasicMaterial;
  private readonly alertCrossMat: THREE.MeshStandardMaterial;
  private readonly alertRingMat: THREE.MeshBasicMaterial;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private centrifugeRotor: THREE.Object3D | null = null;
  private surgicalLampArm: THREE.Object3D | null = null;
  private monitorNeedle: THREE.Object3D | null = null;
  private emberMesh: THREE.Mesh | null = null;
  private steamPuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: HospitalUpgradeState;
  private popTimers: Record<HospitalUpgradeKey, number> = {
    beds: 1,
    apothecary: 1,
    surgery: 1,
    hearth: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<HospitalUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      HospitalUpgradeKey,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        ringMat: THREE.MeshBasicMaterial;
        baseY: number;
      }
    >
  > = {};

  private workSpinFactor = 0;
  private pulseTimer = 1;
  private roofOpenFactor = 0;

  constructor(data: HospitalData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.85, data.z);

    this.ivoryWallMat = new THREE.MeshStandardMaterial({ color: 0xe6e9ec, roughness: 0.85 });
    this.roofSlateMat = new THREE.MeshStandardMaterial({
      color: 0x2a4559,
      roughness: 0.78,
      metalness: 0.22
    });
    this.redCrossMat = new THREE.MeshStandardMaterial({
      color: 0xd13239,
      emissive: 0x7a1216,
      emissiveIntensity: 0.55,
      roughness: 0.38
    });
    this.linenMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.9 });
    this.tealFlaskMat = new THREE.MeshStandardMaterial({
      color: 0x45d1b5,
      emissive: 0x1a9c82,
      emissiveIntensity: 1.35,
      roughness: 0.22
    });
    this.amberFlaskMat = new THREE.MeshStandardMaterial({
      color: 0xffb84d,
      emissive: 0xd97d1c,
      emissiveIntensity: 1.2,
      roughness: 0.22
    });
    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd8e2ea,
      roughness: 0.2,
      metalness: 0.9
    });
    this.copperMat = new THREE.MeshStandardMaterial({
      color: 0xb6713d,
      roughness: 0.32,
      metalness: 0.82
    });
    this.corkMat = new THREE.MeshStandardMaterial({ color: 0x8f6239, roughness: 0.9 });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc873,
      emissiveIntensity: 2.0,
      roughness: 0.22
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa63d,
      emissive: 0xff5a12,
      emissiveIntensity: 2.5
    });
    this.steamMat = new THREE.MeshBasicMaterial({
      color: 0xf0f6fa,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.alertCrossMat = new THREE.MeshStandardMaterial({
      color: 0xff5259,
      emissive: 0xd9262e,
      emissiveIntensity: 2.0,
      transparent: true,
      opacity: 0.95
    });
    this.alertRingMat = new THREE.MeshBasicMaterial({
      color: 0xff6b72,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.contentGroup.add(this.sickAlertBeacon);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0x5be8b2,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.76, 28), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0, 0.56, 0.1);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.38, 0.08, 6.45)),
      new THREE.LineBasicMaterial({ color: 0x5be8b2, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.35);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    this.buildAlertBeacon();
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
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

  private cloneRoofMat(base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const cloned = base.clone();
    this.roofMats.push(cloned);
    return cloned;
  }

  private buildAlertBeacon(): void {
    const cross = createRedCross(0.7, 0.18, this.alertCrossMat);
    this.sickAlertBeacon.add(cross);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 20), this.alertRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.45;
    this.sickAlertBeacon.add(ring);
    this.sickAlertBeacon.position.set(0, 6.1, 0);
    this.sickAlertBeacon.visible = false;
    this.sickAlertBeacon.traverse((ch) => {
      ch.userData = { pickType: 'hospital', hospitalId: this.id };
    });
  }

  private buildUpgradeBeacons(): void {
    const anchors: Record<HospitalUpgradeKey, [number, number, number]> = {
      beds: [-1.98, 2.38, -0.82],
      apothecary: [1.52, 2.42, -1.68],
      surgery: [2.36, 2.42, 0.26],
      hearth: [2.84, 2.48, -1.52],
      exterior: [0.85, 2.9, 2.7]
    };
    const keys: HospitalUpgradeKey[] = ['beds', 'apothecary', 'surgery', 'hearth', 'exterior'];
    for (const k of keys) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);

      const mat = new THREE.MeshStandardMaterial({
        color: 0x7ef0c4,
        emissive: 0x26b084,
        emissiveIntensity: 1.4,
        roughness: 0.25,
        metalness: 0.35,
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
        color: 0x7ef0c4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.22;
      g.add(ring);

      g.traverse((ch) => {
        ch.userData = { pickType: 'hospital_beacon', hospitalId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private tagStation(group: THREE.Group, key: HospitalUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'hospital_item', hospitalId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: HospitalUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const m = this.mats;
    const rIvory = this.cloneRoofMat(this.ivoryWallMat);
    const rSlate = this.cloneRoofMat(this.roofSlateMat);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rBrass = this.cloneRoofMat(m.brass);
    const rIron = this.cloneRoofMat(m.iron);
    const rCross = this.cloneRoofMat(this.redCrossMat);

    const bodyW = 7.05;
    const bodyD = 5.0;
    const bodyH = 2.6;
    const wallT = 0.22;
    const floorY = 0.48;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.85; // Cleanly shifted right so ALL 4 South ward beds stay 100% clear of the doorway!

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.26, floorY, bodyD + 0.26), m.stone);
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    // Crisp sanitized stone/tile hospital floor
    const floorTile = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - wallT * 1.4, 0.05, bodyD - wallT * 1.4),
      new THREE.MeshStandardMaterial({ color: 0xcbd4dc, roughness: 0.65 })
    );
    floorTile.position.set(0, floorY + 0.025, 0);
    floorTile.receiveShadow = true;
    this.shellGroup.add(floorTile);

    // Interior wainscoting chair-rail molding wrapping all 3 walls
    const backRail = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.5, 0.08, 0.06), m.darkTimber);
    backRail.position.set(0, floorY + 0.92, -bodyD / 2 + 0.14);
    this.shellGroup.add(backRail);
    for (const wx of [-bodyW / 2 + 0.14, bodyW / 2 - 0.14]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, bodyD - 0.5), m.darkTimber);
      rail.position.set(wx, floorY + 0.92, 0);
      this.shellGroup.add(rail);
    }

    // Framed Medical Chart Poster on back wall cleanly above North Ward wing!
    const chartFrame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.52, 0.04), m.darkTimber);
    chartFrame.position.set(-1.57, floorY + 1.88, -bodyD / 2 + 0.14);
    this.shellGroup.add(chartFrame);
    const chartPaper = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.05), this.linenMat);
    chartPaper.position.set(-1.57, floorY + 1.88, -bodyD / 2 + 0.15);
    this.shellGroup.add(chartPaper);
    const chartCross = createRedCross(0.24, 0.02, this.redCrossMat);
    chartCross.position.set(-1.57, floorY + 1.88, -bodyD / 2 + 0.185);
    this.shellGroup.add(chartCross);

    // Cleanly centered Nursing Corridor Runner Rug (z ∈ [-0.43, +0.43] -> 0.41 m clear of BOTH bed rows!)
    const runnerRug = new THREE.Mesh(
      new THREE.BoxGeometry(3.45, 0.018, 0.86),
      new THREE.MeshStandardMaterial({ color: 0x3b6e78, roughness: 0.95 })
    );
    runnerRug.position.set(-1.57, floorY + 0.058, 0);
    this.shellGroup.add(runnerRug);

    // Signature Inlaid Red-Cross Floor Emblem in OPEN center junction (0.85, 0.0)!
    const emblem = createRedCross(0.74, 0.014, this.redCrossMat);
    emblem.rotation.x = -Math.PI / 2;
    emblem.position.set(0.85, floorY + 0.06, 0.0);
    this.shellGroup.add(emblem);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.ivoryWallMat);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.ivoryWallMat);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, 0);
    leftWall.castShadow = true;
    this.shellGroup.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.ivoryWallMat);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, 0);
    rightWall.castShadow = true;
    this.shellGroup.add(rightWall);

    const doorOpenW = 1.5;
    const fLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.ivoryWallMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fLeft);

    const fRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.ivoryWallMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fRight);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.12, 0.48, wallT), this.ivoryWallMat);
    lintel.position.set(doorX, floorY + bodyH - 0.24, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    // Timber & brass structural corner pilasters
    for (const cx of [-bodyW / 2, bodyW / 2]) {
      for (const cz of [-bodyD / 2, bodyD / 2]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, bodyH + 0.08, 0.28),
          u.exterior >= 2 ? m.brass : m.darkTimber
        );
        post.position.set(cx, wallY, cz);
        this.shellGroup.add(post);
      }
    }

    // Large tall ward windows letting warm light radiate across the snow!
    for (const wx of [-2.4, -1.16, 2.58]) {
      const win = createHospitalWindow(0.68, 1.05, m.darkTimber, this.windowMat);
      win.position.set(wx, 1.82, bodyD / 2 + 0.02);
      this.shellGroup.add(win);
    }

    // Civic Stone Entry Portico & Signature Red-Cross Hospital Signboard (z <= +3.70!)
    const porch = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.34, 1.02), m.stone);
    porch.position.set(doorX, 0.17, bodyD / 2 + 0.5);
    this.shellGroup.add(porch);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 0.36), m.stone);
    step.position.set(doorX, 0.07, bodyD / 2 + 1.08);
    this.shellGroup.add(step);

    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.115, 2.25, 8),
        u.exterior >= 2 ? m.brass : m.stone
      );
      col.position.set(doorX + side * 1.34, 1.44, bodyD / 2 + 0.92);
      this.shellGroup.add(col);
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), this.windowMat);
      lamp.position.set(doorX + side * 1.34, 2.2, bodyD / 2 + 1.04);
      this.shellGroup.add(lamp);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.14, 1.18), this.roofSlateMat);
    awning.position.set(doorX, 2.6, bodyD / 2 + 0.56);
    awning.rotation.x = 0.2;
    this.shellGroup.add(awning);

    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.1), this.linenMat);
    plaque.position.set(doorX, 2.86, bodyD / 2 + 1.14);
    this.shellGroup.add(plaque);
    const crossFront = createRedCross(0.46, 0.08, this.redCrossMat);
    crossFront.position.set(doorX, 2.86, bodyD / 2 + 1.2);
    this.shellGroup.add(crossFront);

    // Removable Grand Gable Roof + Central Clerestory Cupola & Red Cross Spire!
    const gableH = 1.9;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-bodyD / 2, 0);
    gableShape.lineTo(bodyD / 2, 0);
    gableShape.lineTo(0, gableH);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, { depth: bodyW - 0.08, bevelEnabled: false });
    gableGeom.rotateY(Math.PI / 2);
    gableGeom.translate(-(bodyW - 0.08) / 2, floorY + bodyH, 0);
    const gableMesh = new THREE.Mesh(gableGeom, rIvory);
    gableMesh.castShadow = true;
    this.roofGroup.add(gableMesh);

    const slopeLen = 3.55;
    const roofW = bodyW + 0.72;
    const pitch = Math.atan2(gableH, bodyD / 2);
    for (const side of [-1, 1]) {
      const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.15, slopeLen), rSlate);
      roofSlope.position.set(0, 4.02, side * 1.4);
      roofSlope.rotation.x = side * pitch;
      roofSlope.castShadow = true;
      this.roofGroup.add(roofSlope);

      const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.06, 0.2, slopeLen - 0.1), rSnow);
      snowSlab.position.set(0, 4.18, side * 1.44);
      snowSlab.rotation.x = side * pitch;
      this.roofGroup.add(snowSlab);
    }
    const ridgeSnow = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.12, 0.22, 0.36), rSnow);
    ridgeSnow.position.set(0, 5.02, 0);
    this.roofGroup.add(ridgeSnow);

    // Signature Grand Medical Cupola & Glowing Cross Crest
    const cupolaBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.7, 0.92, 8),
      u.exterior >= 3 ? rBrass : rIvory
    );
    cupolaBase.position.set(0, 5.28, 0);
    this.roofGroup.add(cupolaBase);
    const cupolaCap = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.56, 8), rSlate);
    cupolaCap.position.set(0, 5.96, 0);
    this.roofGroup.add(cupolaCap);
    const roofCross = createRedCross(0.58, 0.12, rCross);
    roofCross.position.set(0, 6.45, 0);
    this.roofGroup.add(roofCross);

    // Iron steam stack aligned EXACTLY over the Boiler Sterilizer at (2.84, -1.52)!
    const stack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.23, 1.9, 8),
      u.hearth === 3 ? rBrass : rIron
    );
    stack.position.set(2.84, 5.05, -1.52);
    this.roofGroup.add(stack);

    const tagObj = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'hospital', hospitalId: this.id };
      });
    };
    tagObj(this.shellGroup);
    tagObj(this.roofGroup);
  }

  private rebuildInterior(u: HospitalUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.centrifugeRotor = null;
    this.surgicalLampArm = null;
    this.monitorNeedle = null;
    this.emberMesh = null;
    this.steamPuffs = [];

    const floorY = 0.53;
    const m = this.mats;

    // --- 1. HOSPITAL WARD BEDS (4 -> 6 -> 8 ZERO-OVERLAP iron/brass cots!) ---
    const bedsGrp = new THREE.Group();
    const bedCount = u.beds === 1 ? 4 : u.beds === 2 ? 6 : 8;
    for (let i = 0; i < bedCount; i++) {
      const slot = HOSPITAL_WARD_BEDS[i];
      const isNorth = slot.z < 0;
      const cot = new THREE.Group();
      cot.position.set(slot.x, floorY, slot.z);

      // Clean 0.60 × 1.24 m iron/brass bed frame + 4 legs
      const frameMat = u.beds === 3 ? m.brass : this.chromeMat;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 1.24), frameMat);
      frame.position.y = 0.34;
      cot.add(frame);
      for (const lx of [-0.26, 0.26]) {
        for (const lz of [-0.56, 0.56]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.4, 6), this.chromeMat);
          leg.position.set(lx, 0.2, lz);
          cot.add(leg);
        }
      }
      // Headboard facing wall
      const hb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.05), frameMat);
      hb.position.set(0, 0.52, isNorth ? -0.59 : 0.59);
      cot.add(hb);
      // Crisp white mattress, pillow & folded crimson blanket
      const matt = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 1.16), this.linenMat);
      matt.position.y = 0.42;
      cot.add(matt);
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.24), this.linenMat);
      pillow.position.set(0, 0.5, isNorth ? -0.4 : 0.4);
      cot.add(pillow);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.06, 0.64), this.redCrossMat);
      blanket.position.set(0, 0.49, isNorth ? 0.22 : -0.22);
      cot.add(blanket);

      // Grounded Bedside IV Tonic Stand positioned cleanly inside the headboard gap (Lv.2+)
      if (u.beds >= 2 && i % 2 === 0) {
        const ivBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.03, 7), this.chromeMat);
        ivBase.position.set(0.37, 0.015, isNorth ? -0.34 : 0.34);
        cot.add(ivBase);
        const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 1.28, 6), this.chromeMat);
        ivPole.position.set(0.37, 0.64, isNorth ? -0.34 : 0.34);
        cot.add(ivPole);
        const ivArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.02), this.chromeMat);
        ivArm.position.set(0.32, 1.26, isNorth ? -0.34 : 0.34);
        cot.add(ivArm);
        const ivBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 7), this.tealFlaskMat);
        ivBottle.position.set(0.28, 1.18, isNorth ? -0.34 : 0.34);
        cot.add(ivBottle);
      }
      bedsGrp.add(cot);
    }

    // Nightstands & white water pitchers tucked EXACTLY centered in the 0.22 m gaps between beds!
    const gapXs = u.beds === 1 ? [-2.39] : u.beds === 2 ? [-2.39, -1.57] : [-2.39, -1.57, -0.75];
    for (const nx of gapXs) {
      for (const nz of [-1.9, 1.9]) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.4, 0.22), m.darkTimber);
        stand.position.set(nx, floorY + 0.2, nz);
        bedsGrp.add(stand);
        const pitcher = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.05, 0.13, 7), this.linenMat);
        pitcher.position.set(nx, floorY + 0.465, nz);
        bedsGrp.add(pitcher);
      }
    }

    // Grounded Privacy Curtain Frames (wall post + aisle-end floor stanchion + overhead brass rail — zero floating!)
    if (u.beds >= 2) {
      const curtainMat = new THREE.MeshStandardMaterial({
        color: 0xdcebf2,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide
      });
      for (const cx of gapXs) {
        const railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.32, 6), m.brass);
        railBar.rotation.x = Math.PI / 2;
        railBar.position.set(cx, floorY + 1.34, -1.46);
        bedsGrp.add(railBar);
        for (const pz of [-2.12, -0.8]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.34, 6), m.brass);
          post.position.set(cx, floorY + 0.67, pz);
          bedsGrp.add(post);
        }
        const cPanel = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.96, 1.2), curtainMat);
        cPanel.position.set(cx, floorY + 0.82, -1.46);
        bedsGrp.add(cPanel);
      }
    }
    this.tagStation(bedsGrp, 'beds');
    this.interiorGroup.add(bedsGrp);
    this.stationGroups.beds = bedsGrp;

    // --- 2. APOTHECARY & HERBAL ELIXIR LAB (back-right x ∈ [0.62, 2.42], z ∈ [-2.04, -1.32]) ---
    const apoth = new THREE.Group();
    apoth.position.set(1.52, floorY, -1.68);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.74, 0.72), m.darkTimber);
    bench.position.y = 0.37;
    apoth.add(bench);
    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.05, 0.76), m.timber);
    benchTop.position.y = 0.76;
    apoth.add(benchTop);

    // Corked bubbling glass flasks arranged neatly on left/center benchtop!
    const flaskCount = u.apothecary === 1 ? 2 : u.apothecary === 2 ? 4 : 5;
    for (let f = 0; f < flaskCount; f++) {
      const fx = -0.72 + f * 0.25;
      const fl = new THREE.Mesh(
        new THREE.ConeGeometry(0.085, 0.25, 8),
        f % 2 === 0 ? this.tealFlaskMat : this.amberFlaskMat
      );
      fl.position.set(fx, 0.91, 0.08);
      apoth.add(fl);
      const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.05, 6), this.corkMat);
      cork.position.set(fx, 1.04, 0.08);
      apoth.add(cork);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 5), this.steamMat);
      puff.position.set(fx, 1.15, 0.08);
      apoth.add(puff);
      this.steamPuffs.push({ mesh: puff, baseX: fx, baseY: 1.12, baseZ: 0.08, phase: f * 0.22 });
    }

    // Wall Medicine Bottle Cabinet anchored flush against back wall!
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.02, 0.18), this.ivoryWallMat);
    cab.position.set(0, 1.44, -0.46);
    apoth.add(cab);
    const shelfDiv = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.04, 0.18), m.darkTimber);
    shelfDiv.position.set(0, 1.42, -0.42);
    apoth.add(shelfDiv);
    for (let v = 0; v < 6; v++) {
      const vx = -0.65 + v * 0.26;
      const b1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.034, 0.034, 0.13, 6),
        v % 2 === 0 ? this.tealFlaskMat : this.amberFlaskMat
      );
      b1.position.set(vx, 1.24, -0.35);
      apoth.add(b1);
      const b2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6),
        v % 3 === 0 ? this.redCrossMat : this.tealFlaskMat
      );
      b2.position.set(vx, 1.54, -0.35);
      apoth.add(b2);
    }

    // Spinning Brass Tonic Centrifuge housed on clean cylindrical pedestal!
    const centBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.24, 0.2, 12),
      u.apothecary === 3 ? m.brass : m.iron
    );
    centBase.position.set(0.62, 0.88, 0.06);
    apoth.add(centBase);
    const rotor = new THREE.Group();
    rotor.position.set(0.62, 1.04, 0.06);
    for (let r = 0; r < 4; r++) {
      const ang = (r * Math.PI) / 2;
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.03, 0.04),
        u.apothecary === 3 ? m.brass : this.chromeMat
      );
      arm.rotation.y = ang;
      rotor.add(arm);
      const vial = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.13, 6),
        r % 2 === 0 ? this.tealFlaskMat : this.amberFlaskMat
      );
      vial.position.set(Math.cos(ang) * 0.17, 0.04, Math.sin(ang) * 0.17);
      rotor.add(vial);
    }
    apoth.add(rotor);
    this.centrifugeRotor = rotor;

    this.tagStation(apoth, 'apothecary');
    this.interiorGroup.add(apoth);
    this.stationGroups.apothecary = apoth;

    // --- 3. SURGICAL & EXAMINATION BAY (mid-right centered at x = +2.36, z = +0.26) ---
    const surg = new THREE.Group();
    surg.position.set(2.36, floorY, 0.26);

    const examBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.96), this.chromeMat);
    examBase.position.y = 0.03;
    surg.add(examBase);
    const examPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.62, 10), this.chromeMat);
    examPedestal.position.y = 0.36;
    surg.add(examPedestal);
    const examTable = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 1.48), this.linenMat);
    examTable.position.y = 0.7;
    surg.add(examTable);
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.22), this.redCrossMat);
    bolster.position.set(0, 0.78, -0.5);
    surg.add(bolster);

    // Rolling steel instrument tray anchored on wide tripod base (clear of table edge!)
    const trayBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 8), this.chromeMat);
    trayBase.position.set(-0.76, 0.02, -0.42);
    surg.add(trayBase);
    const trayStand = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.82, 6), this.chromeMat);
    trayStand.position.set(-0.76, 0.43, -0.42);
    surg.add(trayStand);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.035, 0.3), this.chromeMat);
    tray.position.set(-0.76, 0.84, -0.42);
    surg.add(tray);

    // Grounded Vertical Brass Surgical Lamp Post + Base Plate (never floating!)
    const lampMat = u.surgery >= 2 ? m.brass : this.chromeMat;
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.05, 8), lampMat);
    lampBase.position.set(0.56, 0.025, -0.44);
    surg.add(lampBase);
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 1.98, 8), lampMat);
    lampPost.position.set(0.56, 1.0, -0.44);
    surg.add(lampPost);
    const lampPivot = new THREE.Group();
    lampPivot.position.set(0.56, 1.96, -0.44);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.045, 0.045), lampMat);
    arm.position.set(-0.32, 0, 0.16);
    arm.rotation.y = -0.45;
    lampPivot.add(arm);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.15, 10), lampMat);
    shade.position.set(-0.56, -0.14, 0.32);
    lampPivot.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 7), this.windowMat);
    bulb.position.set(-0.56, -0.22, 0.32);
    lampPivot.add(bulb);
    surg.add(lampPivot);
    this.surgicalLampArm = lampPivot;

    // Grounded Vital Monitor Floor Stand & Brass Gauge Cabinet (Lv.2+ — ZERO floating boxes!)
    if (u.surgery >= 2) {
      const mBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 8), m.iron);
      mBase.position.set(0.56, 0.02, 0.32);
      surg.add(mBase);
      const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.92, 7), m.iron);
      mPole.position.set(0.56, 0.48, 0.32);
      surg.add(mPole);
      const monBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.36, 0.28),
        u.surgery === 3 ? m.brass : m.iron
      );
      monBox.position.set(0.56, 1.06, 0.32);
      surg.add(monBox);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.025, 10), this.linenMat);
      face.rotation.z = Math.PI / 2;
      face.position.set(0.41, 1.08, 0.32);
      surg.add(face);
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.085, 0.02), this.redCrossMat);
      needle.position.set(0.395, 1.08, 0.32);
      surg.add(needle);
      this.monitorNeedle = needle;
    }

    this.tagStation(surg, 'surgery');
    this.interiorGroup.add(surg);
    this.stationGroups.surgery = surg;

    // --- 4. BRICK-APRON STEAM BOILER STERILIZER HEARTH (far-right back x = +2.84, z = -1.52) ---
    const hearth = new THREE.Group();
    hearth.position.set(2.84, floorY, -1.52);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.96), m.stone);
    apron.position.y = 0.04;
    hearth.add(apron);
    const boiler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, u.hearth >= 2 ? 1.44 : 1.15, 10),
      u.hearth === 3 ? m.brass : m.iron
    );
    boiler.position.y = u.hearth >= 2 ? 0.76 : 0.62;
    hearth.add(boiler);
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.1), this.emberMat);
    grate.position.set(-0.31, 0.38, 0);
    grate.rotation.y = Math.PI / 2;
    hearth.add(grate);
    this.emberMesh = grate;

    // Vertical Copper Stovepipe rising straight into ceiling & aligned roof smokestack!
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 1.48, 8),
      u.hearth >= 2 ? this.copperMat : m.iron
    );
    pipe.position.set(0, 1.88, 0);
    hearth.add(pipe);
    // Brass pressure dial mounted cleanly on boiler front
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 10), this.linenMat);
    gauge.rotation.z = Math.PI / 2;
    gauge.position.set(-0.34, 0.98, 0);
    hearth.add(gauge);

    for (let s = 0; s < 2; s++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055, 5, 5), this.steamMat);
      puff.position.set(0, 1.65 + s * 0.2, 0);
      hearth.add(puff);
      this.steamPuffs.push({ mesh: puff, baseX: 0, baseY: 1.54, baseZ: 0, phase: s * 0.5 + 0.1 });
    }
    this.tagStation(hearth, 'hearth');
    this.interiorGroup.add(hearth);
    this.stationGroups.hearth = hearth;

    // --- 5. NURSE RECEPTION & ADMISSION DESK (cleanly right of doorway x = 2.02, z = 1.82!) ---
    const desk = new THREE.Group();
    desk.position.set(2.02, floorY, 1.82);
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.72, 0.44), m.darkTimber);
    dBody.position.y = 0.36;
    desk.add(dBody);
    const dTop = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.5), this.ivoryWallMat);
    dTop.position.y = 0.75;
    desk.add(dTop);
    const chart = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.24), this.linenMat);
    chart.position.set(-0.22, 0.79, 0);
    chart.rotation.y = 0.18;
    desk.add(chart);
    const deskLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), this.windowMat);
    deskLamp.position.set(0.34, 0.88, 0);
    desk.add(deskLamp);
    this.interiorGroup.add(desk);
  }

  update(
    dt: number,
    elapsed: number,
    data: HospitalData,
    anySickWaiting: boolean,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<HospitalUpgradeKey, boolean>
  ): void {
    const keys: HospitalUpgradeKey[] = ['beds', 'apothecary', 'surgery', 'hearth', 'exterior'];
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
    this.contentGroup.scale.set(1, 1 - Math.pow(1 - s, 3), 1);

    const distToCam = cameraPos.distanceTo(this.worldCenter);
    const distToFocus = cameraTarget.distanceTo(this.worldCenter);
    const shouldReveal =
      forceRoofOpen || distToCam < 17.5 || (distToFocus < 6.0 && distToCam < 23.0);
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
      this.roofGroup.position.y = this.roofOpenFactor * 2.4;
      const op = 1 - this.roofOpenFactor;
      for (const rm of this.roofMats) {
        rm.transparent = true;
        rm.opacity = op;
        rm.depthWrite = false;
      }
    }

    // Smooth worker-driven medical equipment inertia!
    const hospitalActive = data.doctorsInside > 0 || data.patientsInside > 0;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      hospitalActive ? 1.0 : 0.0,
      1 - Math.exp(-(hospitalActive ? 4.2 : 2.5) * dt)
    );
    if (this.centrifugeRotor) {
      this.centrifugeRotor.rotation.y += dt * 11.5 * this.workSpinFactor;
    }
    if (this.surgicalLampArm) {
      this.surgicalLampArm.rotation.y = Math.sin(elapsed * 1.4) * 0.22 * this.workSpinFactor;
    }
    if (this.monitorNeedle) {
      this.monitorNeedle.rotation.x =
        data.patientsInside > 0
          ? Math.sin(elapsed * 6.5) * 0.85
          : Math.sin(elapsed * 1.1) * 0.12;
    }
    if (this.emberMesh) {
      this.emberMat.emissiveIntensity = 2.3 + Math.sin(elapsed * 9.0) * 0.35;
    }
    for (const sp of this.steamPuffs) {
      const cyc = (elapsed * 0.62 + sp.phase) % 1;
      sp.mesh.position.set(sp.baseX, sp.baseY + cyc * 0.42, sp.baseZ);
      sp.mesh.scale.setScalar(0.75 + cyc * 0.85);
    }

    // Expanding emerald-gold healing pulse ring on patient cure / medicine batch!
    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.55);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 4.2);
      this.pulseRingMat.opacity = (1 - this.pulseTimer) * 0.78;
    } else {
      this.pulseRing.visible = false;
    }

    // Floating red-cross alert beacon when sick citizens are waiting for treatment!
    this.sickAlertBeacon.visible = anySickWaiting && this.roofOpenFactor < 0.45;
    if (this.sickAlertBeacon.visible) {
      this.sickAlertBeacon.rotation.y = elapsed * 1.9;
      this.sickAlertBeacon.position.y = 6.95 + Math.sin(elapsed * 4.0) * 0.16;
      this.alertRingMat.opacity = 0.45 + Math.sin(elapsed * 4.8) * 0.28;
    }

    // Upgrade beacons cleanly centered above each real interior station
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
        b.mat.color.setHex(isAff ? 0x7ef0c4 : 0x88adc7);
        b.mat.emissive.setHex(isAff ? 0x26b084 : 0x3f6582);
        b.mat.opacity = isAff ? 0.92 : 0.46;
        b.ringMat.opacity = isAff ? 0.56 : 0.22;
      }
    }

    const warmthGlow: Record<WarmthBand, number> = {
      warm: 2.2,
      chilly: 1.55,
      cold: 0.9,
      freezing: 0.45
    };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
