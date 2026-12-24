import * as THREE from 'three';
import {
  GreenhouseData,
  GreenhouseUpgradeKey,
  GreenhouseUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

export interface GreenhouseWorkSlot {
  x: number;
  z: number;
  rotY: number;
  label: string;
}

/**
 * Exact non-overlapping Farmer working positions standing cleanly on the
 * wide 1.20 m central gravel walkway or open harvest packing floor!
 */
export const GREENHOUSE_WORK_SLOTS: GreenhouseWorkSlot[] = [
  { x: -1.95, z: -0.02, rotY: Math.PI, label: 'Tending north tomato & herb beds' },
  { x: -0.62, z: 0.04, rotY: 0, label: 'Weeding cabbage & grain beds' },
  { x: 0.72, z: -0.02, rotY: Math.PI, label: 'Checking copper mist irrigation' },
  { x: 1.62, z: 0.86, rotY: Math.PI / 2, label: 'Crating harvest crops for kitchen & export' }
];

// 6 symmetrical raised cedar planter beds arranged cleanly in 2 rows along central walkway!
const BED_SLOTS: Array<{ x: number; z: number; north: boolean; cropKind: 'wheat' | 'tomato' | 'cabbage' }> = [
  { x: -2.02, z: -1.48, north: true, cropKind: 'tomato' },
  { x: -0.66, z: -1.48, north: true, cropKind: 'wheat' },
  { x: -2.02, z: 1.48, north: false, cropKind: 'cabbage' },
  { x: -0.66, z: 1.48, north: false, cropKind: 'tomato' },
  { x: 0.7, z: -1.48, north: true, cropKind: 'cabbage' },
  { x: 0.7, z: 1.48, north: false, cropKind: 'wheat' }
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
 * Grand 3D Arctic Glass Greenhouse / Botanical Crop Conservatory (7.15 × 5.10 m):
 * - Larger civic footprint matching the Hospital while strictly inside plot envelope!
 * - Stone knee-wall base with arched iron glazing mullions & translucent frost-tinted glass
 *   conservatory roof so glowing crops remain softly visible even before zoom cutaway!
 * - Zero-overlap diorama interior:
 *   1. 4 → 6 Raised Cedar Hydroponic Planter Beds with multi-stage animated crops
 *      (tomatoes, golden wheat & emerald cabbages scaling smoothly with `growthProgress`!)
 *   2. Grounded Automated Copper Misting Irrigation Bridge (4 stanchion poles, gliding
 *      sprinkler bar & shimmering falling water mist droplets!)
 *   3. Warm Amber Botanical Grow Lamps on curved brass posts (Lv.2+ — ZERO extra PointLights!)
 *   4. Potting & Harvest Packing Workbench (terracotta pots, seed sacks, dynamic green crates!)
 *   5. Brick-Apron Conservatory Steam Boiler (copper stovepipe aligned straight to roof stack,
 *      anchored wall manifold, brass pressure dial & flickering ember grate!)
 */
export class GreenhouseActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly cropCrateGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly cedarMat: THREE.MeshStandardMaterial;
  private readonly soilMat: THREE.MeshStandardMaterial;
  private readonly ironMat: THREE.MeshStandardMaterial;
  private readonly copperMat: THREE.MeshStandardMaterial;
  private readonly leafMat: THREE.MeshStandardMaterial;
  private readonly wheatMat: THREE.MeshStandardMaterial;
  private readonly tomatoMat: THREE.MeshStandardMaterial;
  private readonly terracottaMat: THREE.MeshStandardMaterial;
  private readonly glassMat: THREE.MeshStandardMaterial;
  private readonly coolantMat: THREE.MeshStandardMaterial;
  private readonly lampMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly mistMat: THREE.MeshBasicMaterial;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private cropRigs: Array<{ group: THREE.Group; phase: number; kind: 'wheat' | 'tomato' | 'cabbage' }> = [];
  private mistBridge: THREE.Group | null = null;
  private mistDrops: Array<{ mesh: THREE.Mesh; lx: number; phase: number }> = [];
  private emberMesh: THREE.Mesh | null = null;
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: GreenhouseUpgradeState;
  private lastCropCrateTier = -1;
  private pulseTimer = 1;
  private roofOpenFactor = 0;
  private chimneyLocalPos = new THREE.Vector3(2.78, 6.08, -1.52);

  private popTimers: Record<GreenhouseUpgradeKey, number> = {
    beds: 1,
    irrigation: 1,
    lighting: 1,
    hearth: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<GreenhouseUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      GreenhouseUpgradeKey,
      { group: THREE.Group; mat: THREE.MeshStandardMaterial; ringMat: THREE.MeshBasicMaterial; baseY: number }
    >
  > = {};

  constructor(data: GreenhouseData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.8, data.z);

    this.cedarMat = new THREE.MeshStandardMaterial({ color: 0x7c5030, roughness: 0.88 });
    this.soilMat = new THREE.MeshStandardMaterial({ color: 0x2f231b, roughness: 0.96 });
    this.ironMat = new THREE.MeshStandardMaterial({ color: 0x2a3532, roughness: 0.52, metalness: 0.7 });
    this.copperMat = new THREE.MeshStandardMaterial({ color: 0xc27746, roughness: 0.34, metalness: 0.8 });
    this.leafMat = new THREE.MeshStandardMaterial({ color: 0x4ca64e, roughness: 0.72 });
    this.wheatMat = new THREE.MeshStandardMaterial({
      color: 0xe6be4c,
      emissive: 0x6b4f0c,
      emissiveIntensity: 0.25,
      roughness: 0.75
    });
    this.tomatoMat = new THREE.MeshStandardMaterial({ color: 0xd9382e, roughness: 0.45 });
    this.terracottaMat = new THREE.MeshStandardMaterial({ color: 0xb85f3c, roughness: 0.85 });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: 0xd7f4eb,
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.coolantMat = new THREE.MeshStandardMaterial({
      color: 0x4ad6e6,
      emissive: 0x1b7c8a,
      emissiveIntensity: 0.55,
      roughness: 0.2
    });
    this.lampMat = new THREE.MeshStandardMaterial({
      color: 0xffe9a6,
      emissive: 0xffc64d,
      emissiveIntensity: 2.0
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa03b,
      emissive: 0xff5a12,
      emissiveIntensity: 2.6
    });
    this.mistMat = new THREE.MeshBasicMaterial({
      color: 0xc2f2ff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.cropCrateGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0x62e07c,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 26), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0, 0.56, 0.05);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.4, 0.08, 6.2)),
      new THREE.LineBasicMaterial({ color: 0x62e07c, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.35);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
    this.rebuildCropCrates(data.storedCrops);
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
    const anchors: Record<GreenhouseUpgradeKey, [number, number, number]> = {
      beds: [-1.34, 2.38, -1.48],
      irrigation: [-0.66, 2.65, 0.0],
      lighting: [0.7, 2.55, -1.48],
      hearth: [2.78, 2.48, -1.52],
      exterior: [2.05, 2.85, 2.65]
    };
    for (const k of ['beds', 'irrigation', 'lighting', 'hearth', 'exterior'] as GreenhouseUpgradeKey[]) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x7ef095,
        emissive: 0x2ca84d,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.92
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 4), mat);
      cone.position.y = 0.08;
      g.add(cone);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x7ef095,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.18;
      g.add(ring);
      g.traverse((ch) => {
        ch.userData = { pickType: 'greenhouse_beacon', greenhouseId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private tagStation(group: THREE.Group, key: GreenhouseUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'greenhouse_item', greenhouseId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: GreenhouseUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const m = this.mats;
    const rIron = this.cloneRoofMat(this.ironMat);
    const rBrass = this.cloneRoofMat(m.brass);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rGlass = this.cloneRoofMat(this.glassMat);

    const bodyW = 7.15;
    const bodyD = 5.1;
    const bodyH = 2.45;
    const kneeH = 0.72;
    const wallT = 0.2;
    const floorY = 0.46;
    const doorX = 2.02; // right-wing entry straight to clear garden walkway!

    // Stone Plinth & Warm Gravel/Flagstone Floor
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.22, floorY, bodyD + 0.22), m.stone);
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - 0.34, 0.05, bodyD - 0.34),
      new THREE.MeshStandardMaterial({ color: 0x8a877d, roughness: 0.94 })
    );
    floor.position.set(0, floorY + 0.025, 0);
    floor.receiveShadow = true;
    this.shellGroup.add(floor);

    // Wide Central Flagstone Walkway + crisp stone curb edging trims!
    const walk = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.018, 0.96),
      m.stone
    );
    walk.position.set(-0.25, floorY + 0.058, 0);
    this.shellGroup.add(walk);
    for (const wz of [-0.5, 0.5]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(5.62, 0.045, 0.08), this.ironMat);
      curb.position.set(-0.25, floorY + 0.068, wz);
      this.shellGroup.add(curb);
    }

    // Low Stone Knee-Walls + Glass Mullion Upper Panels (back, left, right, front!)
    const kneeY = floorY + kneeH / 2;
    const glassH = bodyH - kneeH;
    const glassY = floorY + kneeH + glassH / 2;
    const backKnee = new THREE.Mesh(new THREE.BoxGeometry(bodyW, kneeH, wallT), m.stone);
    backKnee.position.set(0, kneeY, -bodyD / 2 + wallT / 2);
    this.shellGroup.add(backKnee);
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.3, glassH, 0.05), this.glassMat);
    backGlass.position.set(0, glassY, -bodyD / 2 + wallT / 2);
    this.shellGroup.add(backGlass);

    const leftKnee = new THREE.Mesh(new THREE.BoxGeometry(wallT, kneeH, bodyD), m.stone);
    leftKnee.position.set(-bodyW / 2 + wallT / 2, kneeY, 0);
    this.shellGroup.add(leftKnee);
    const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, glassH, bodyD - 0.3), this.glassMat);
    leftGlass.position.set(-bodyW / 2 + wallT / 2, glassY, 0);
    this.shellGroup.add(leftGlass);

    const rightKnee = new THREE.Mesh(new THREE.BoxGeometry(wallT, kneeH, bodyD), m.stone);
    rightKnee.position.set(bodyW / 2 - wallT / 2, kneeY, 0);
    this.shellGroup.add(rightKnee);
    const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, glassH, bodyD - 0.3), this.glassMat);
    rightGlass.position.set(bodyW / 2 - wallT / 2, glassY, 0);
    this.shellGroup.add(rightGlass);

    // Front wall split cleanly for doorway at doorX = +2.02
    const doorOpenW = 1.44;
    const fLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const fLeftKnee = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, kneeH, wallT), m.stone);
    fLeftKnee.position.set(-bodyW / 2 + fLeftW / 2, kneeY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fLeftKnee);
    const fLeftGlass = new THREE.Mesh(new THREE.BoxGeometry(fLeftW - 0.2, glassH, 0.05), this.glassMat);
    fLeftGlass.position.set(-bodyW / 2 + fLeftW / 2, glassY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fLeftGlass);

    const fRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const fRightKnee = new THREE.Mesh(new THREE.BoxGeometry(fRightW, kneeH, wallT), m.stone);
    fRightKnee.position.set(bodyW / 2 - fRightW / 2, kneeY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fRightKnee);
    const fRightGlass = new THREE.Mesh(new THREE.BoxGeometry(fRightW - 0.1, glassH, 0.05), this.glassMat);
    fRightGlass.position.set(bodyW / 2 - fRightW / 2, glassY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fRightGlass);

    // Iron/Brass Conservatory Structural Mullion Posts
    const frameMat = u.exterior >= 3 ? m.brass : this.ironMat;
    for (const cx of [-bodyW / 2 + 0.08, -1.34, 0.02, 1.38, bodyW / 2 - 0.08]) {
      for (const cz of [-bodyD / 2 + 0.08, bodyD / 2 - 0.08]) {
        if (cz > 0 && cx > doorX - 0.72 && cx < doorX + 0.72) continue;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, bodyH, 0.14), frameMat);
        post.position.set(cx, floorY + bodyH / 2, cz);
        this.shellGroup.add(post);
      }
    }

    // Top horizontal eaves cornice beam
    const eaveBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.1, 0.14, 0.18), frameMat);
    eaveBack.position.set(0, floorY + bodyH, -bodyD / 2 + wallT / 2);
    this.shellGroup.add(eaveBack);
    const eaveFront = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.1, 0.14, 0.18), frameMat);
    eaveFront.position.set(0, floorY + bodyH, bodyD / 2 - wallT / 2);
    this.shellGroup.add(eaveFront);

    // Stone Entry Porch, Brass Botanical Lanterns & Wooden Wheelbarrow!
    const porch = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.24, 0.72), m.stone);
    porch.position.set(doorX, 0.12, bodyD / 2 + 0.36);
    this.shellGroup.add(porch);
    for (const gx of [doorX - 0.88, doorX + 0.88]) {
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.lampMat);
      lamp.position.set(gx, floorY + 1.82, bodyD / 2 + 0.22);
      this.shellGroup.add(lamp);
    }

    // Removable Translucent Glass Conservatory Roof + Iron Truss Ribs + Central Cupola!
    const gableH = 1.78;
    const slopeLen = 3.2;
    const roofW = bodyW + 0.36;
    const pitch = Math.atan2(gableH, bodyD / 2);
    for (const side of [-1, 1]) {
      const glassPane = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.08, slopeLen), rGlass);
      glassPane.position.set(0, 3.74, side * 1.32);
      glassPane.rotation.x = side * pitch;
      this.roofGroup.add(glassPane);
      // Light snow trim along lower eaves only (keeps glasshouse bright & transparent!)
      const eaveSnow = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.06, 0.12, 0.38), rSnow);
      eaveSnow.position.set(0, 3.04, side * 2.52);
      eaveSnow.rotation.x = side * pitch;
      this.roofGroup.add(eaveSnow);
      // Arched conservatory roof ribs!
      for (const rx of [-3.3, -1.65, 0, 1.65, 3.3]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, slopeLen + 0.06), u.exterior >= 3 ? rBrass : rIron);
        rib.position.set(rx, 3.78, side * 1.32);
        rib.rotation.x = side * pitch;
        this.roofGroup.add(rib);
      }
    }
    const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.1, 0.18, 0.22), u.exterior >= 3 ? rBrass : rIron);
    ridgeBeam.position.set(0, 4.72, 0);
    this.roofGroup.add(ridgeBeam);

    // Ornate Botanical Glass Cupola Finial at Lv.2+!
    if (u.exterior >= 2) {
      const dome = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.65, 0.68, 8),
        u.exterior === 3 ? rBrass : rIron
      );
      dome.position.set(-0.6, 4.98, 0);
      this.roofGroup.add(dome);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.45, 8), rGlass);
      cap.position.set(-0.6, 5.5, 0);
      this.roofGroup.add(cap);
    }

    // Aligned Copper-Rimmed Smokestack above Conservatory Boiler (2.78, -1.52)!
    const stack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.22, 2.05, 8),
      u.hearth === 3 ? rBrass : rIron
    );
    stack.position.set(2.78, 4.86, -1.52);
    this.roofGroup.add(stack);
    const stackCap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.2, 8), rIron);
    stackCap.position.set(2.78, 5.96, -1.52);
    this.roofGroup.add(stackCap);
    this.chimneyLocalPos.set(2.78, 6.08, -1.52);

    const tagObj = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'greenhouse', greenhouseId: this.id };
      });
    };
    tagObj(this.shellGroup);
    tagObj(this.roofGroup);
  }

  private rebuildInterior(u: GreenhouseUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.cropRigs = [];
    this.mistBridge = null;
    this.mistDrops = [];
    this.emberMesh = null;

    const floorY = 0.52;
    const m = this.mats;

    // --- 1. 4 -> 6 RAISED CEDAR HYDROPONIC CROP PLANTER BEDS (`beds`) ---
    const bedsGrp = new THREE.Group();
    const bedCount = u.beds === 1 ? 4 : 6;
    for (let i = 0; i < bedCount; i++) {
      const slot = BED_SLOTS[i];
      const bed = new THREE.Group();
      bed.position.set(slot.x, floorY, slot.z);

      // Cedar planter box + corner brass brackets + dark soil
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 1.32), this.cedarMat);
      box.position.y = 0.18;
      bed.add(box);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 1.2), this.soilMat);
      soil.position.y = 0.36;
      bed.add(soil);
      for (const cx of [-0.57, 0.57]) {
        for (const cz of [-0.64, 0.64]) {
          const br = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), m.brass);
          br.position.set(cx, 0.19, cz);
          bed.add(br);
        }
      }

      // Multi-part sculpted crop rows growing smoothly with `growthProgress`!
      const darkLeafMat = new THREE.MeshStandardMaterial({ color: 0x2d7536, roughness: 0.8 });
      const lightLeafMat = new THREE.MeshStandardMaterial({ color: 0x70cf5d, roughness: 0.68 });
      const cropCluster = new THREE.Group();
      cropCluster.position.y = 0.4;
      for (let r = -1; r <= 1; r++) {
        for (let c = -1; c <= 1; c++) {
          const px = c * 0.32;
          const pz = r * 0.34;
          if (slot.cropKind === 'wheat') {
            // Fanned 3-stalk golden wheat sheaf!
            for (const [ox, tilt] of [[-0.04, -0.16], [0, 0], [0.04, 0.16]] as Array<[number, number]>) {
              const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.52, 5), this.wheatMat);
              stalk.position.set(px + ox, 0.25, pz);
              stalk.rotation.z = tilt;
              cropCluster.add(stalk);
              const head = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 5), this.wheatMat);
              head.position.set(px + ox * 1.4, 0.54, pz);
              head.rotation.z = tilt;
              cropCluster.add(head);
            }
          } else if (slot.cropKind === 'tomato') {
            // Layered leafy bush + stake + 3 ripe crimson tomatoes!
            const bush = new THREE.Mesh(new THREE.SphereGeometry(0.115, 7, 6), darkLeafMat);
            bush.position.set(px, 0.2, pz);
            cropCluster.add(bush);
            const crown = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), this.leafMat);
            crown.position.set(px + 0.02, 0.3, pz - 0.02);
            cropCluster.add(crown);
            for (const [tx, ty, tz] of [[0.08, 0.22, 0.06], [-0.07, 0.26, 0.06], [0.04, 0.18, -0.09]]) {
              const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), this.tomatoMat);
              fruit.position.set(px + tx, ty, pz + tz);
              cropCluster.add(fruit);
            }
            if (u.beds >= 2) {
              const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.58, 5), m.darkTimber);
              stake.position.set(px - 0.04, 0.29, pz);
              cropCluster.add(stake);
            }
          } else {
            // Layered ruffled cabbage (dark outer leaves + lime rosette head!)
            const outer = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 5), darkLeafMat);
            outer.scale.set(1.0, 0.55, 1.0);
            outer.position.set(px, 0.08, pz);
            cropCluster.add(outer);
            const inner = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), lightLeafMat);
            inner.scale.set(1.0, 0.78, 1.0);
            inner.position.set(px, 0.12, pz);
            cropCluster.add(inner);
          }
        }
      }
      bed.add(cropCluster);
      this.cropRigs.push({ group: cropCluster, phase: i * 0.9, kind: slot.cropKind });

      // Copper drip-irrigation pipe laid neatly along the bed edge at Lv.3!
      if (u.irrigation >= 3) {
        const drip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.16, 6), this.copperMat);
        drip.rotation.z = Math.PI / 2;
        drip.position.set(0, 0.42, slot.north ? 0.54 : -0.54);
        bed.add(drip);
      }
      bedsGrp.add(bed);
    }
    this.tagStation(bedsGrp, 'beds');
    this.interiorGroup.add(bedsGrp);
    this.stationGroups.beds = bedsGrp;

    // --- 2. GROUNDED AUTOMATED COPPER MISTING IRRIGATION BRIDGE (`irrigation`) ---
    const irrGrp = new THREE.Group();
    const valveRedMat = new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.5 });
    // Detailed Copper Rainwater Cistern Tank tucked cleanly on far-west wall (-3.02, 0.0)
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.72), m.darkTimber);
    cradle.position.set(-3.02, floorY + 0.08, 0.0);
    irrGrp.add(cradle);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.12, 14), this.copperMat);
    tank.position.set(-3.02, floorY + 0.7, 0.0);
    irrGrp.add(tank);
    for (const ry of [0.32, 0.72, 1.12]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.022, 6, 14), m.brass);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(-3.02, floorY + ry, 0.0);
      irrGrp.add(hoop);
    }
    const tankLid = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.32, 0.16, 12), this.copperMat);
    tankLid.position.set(-3.02, floorY + 1.32, 0.0);
    irrGrp.add(tankLid);
    const sg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.68, 7), this.coolantMat);
    sg.position.set(-2.68, floorY + 0.72, 0.12);
    irrGrp.add(sg);
    // Horizontal copper feeder pipe connecting tank straight to irrigation stanchion!
    const feedPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 6), this.copperMat);
    feedPipe.rotation.x = Math.PI / 2;
    feedPipe.position.set(-2.72, floorY + 0.32, -0.32);
    irrGrp.add(feedPipe);
    const rWheel = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 5, 10), valveRedMat);
    rWheel.rotation.y = Math.PI / 2;
    rWheel.position.set(-2.64, floorY + 0.32, -0.2);
    irrGrp.add(rWheel);

    // 4 grounded vertical brass stanchions + twin parallel overhead rails!
    for (const px of [-2.55, 1.25]) {
      for (const pz of [-2.12, 2.12]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.98, 6), m.brass);
        post.position.set(px, floorY + 0.99, pz);
        irrGrp.add(post);
      }
    }
    for (const rz of [-2.12, 2.12]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 3.88, 6), this.copperMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(-0.65, floorY + 1.96, rz);
      irrGrp.add(rail);
    }

    // Gliding overhead misting sprinkler bar + shimmering falling mist drops!
    const bridge = new THREE.Group();
    bridge.position.set(-0.65, floorY + 1.96, 0);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.28, 7), this.copperMat);
    bar.rotation.x = Math.PI / 2;
    bridge.add(bar);
    for (const nz of [-1.48, 1.48]) {
      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.1, 6), m.brass);
      nozzle.position.set(0, -0.06, nz);
      bridge.add(nozzle);
      for (let d = 0; d < 3; d++) {
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.032, 5, 5), this.mistMat);
        drop.position.set(0, -0.25 - d * 0.4, nz);
        bridge.add(drop);
        this.mistDrops.push({ mesh: drop, lx: nz, phase: d * 0.33 });
      }
    }
    irrGrp.add(bridge);
    this.mistBridge = bridge;
    this.tagStation(irrGrp, 'irrigation');
    this.interiorGroup.add(irrGrp);
    this.stationGroups.irrigation = irrGrp;

    // --- 3. BALANCED NORTH + SOUTH AMBER BOTANICAL GROW LAMPS (`lighting`) ---
    const lightGrp = new THREE.Group();
    const lampXs = u.lighting === 1 ? [-1.34] : u.lighting === 2 ? [-2.02, 0.0] : [-2.02, -0.66, 0.7];
    const lampSides = u.lighting >= 3 ? [-1, 1] : [-1];
    for (const side of lampSides) {
      for (const lx of lampXs) {
        const zWall = side * 2.26;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.88, 6), this.ironMat);
        post.position.set(lx, floorY + 0.94, zWall);
        lightGrp.add(post);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.62), m.brass);
        arm.position.set(lx, floorY + 1.86, zWall - side * 0.3);
        lightGrp.add(arm);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.11, 8), m.brass);
        shade.position.set(lx, floorY + 1.76, zWall - side * 0.6);
        lightGrp.add(shade);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 6), this.lampMat);
        bulb.position.set(lx, floorY + 1.68, zWall - side * 0.6);
        lightGrp.add(bulb);
      }
    }
    this.tagStation(lightGrp, 'lighting');
    this.interiorGroup.add(lightGrp);
    this.stationGroups.lighting = lightGrp;

    // --- 4. ZERO-OVERLAP POTTING & HARVEST PACKING WORKBENCH (right wing x = +2.38, z = +0.55) ---
    const benchGrp = new THREE.Group();
    benchGrp.position.set(2.38, floorY, 0.55);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.72, 1.76), m.darkTimber);
    bench.position.y = 0.36;
    benchGrp.add(bench);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 1.82), this.cedarMat);
    top.position.y = 0.75;
    benchGrp.add(top);

    // 3 Terracotta seedling pots neatly aligned along back-west edge (x = -0.34, ZERO overlap with crates!)
    for (let pi = 0; pi < 3; pi++) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.06, 0.16, 8), this.terracottaMat);
      pot.position.set(-0.34, 0.86, -0.56 + pi * 0.36);
      benchGrp.add(pot);
      const sprout = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 5), this.leafMat);
      sprout.position.set(-0.34, 0.97, -0.56 + pi * 0.36);
      benchGrp.add(sprout);
    }

    // Sculpted Brass Watering Can with Spout & Curved Handle (front-right corner!)
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.095, 0.22, 9), m.brass);
    can.position.set(0.28, 0.89, 0.62);
    benchGrp.add(can);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.028, 0.2, 6), m.brass);
    spout.rotation.z = 0.75;
    spout.position.set(0.16, 0.91, 0.62);
    benchGrp.add(spout);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 5, 8, Math.PI), m.brass);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.37, 0.89, 0.62);
    benchGrp.add(handle);

    // Plump burlap seed sacks sitting neatly on floor beside bench!
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xa68c60, roughness: 0.94 });
    for (const [sx, sz] of [[0.22, -1.06], [0.46, -0.96]]) {
      const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.34, 8), sackMat);
      sack.position.set(sx, 0.17, sz);
      benchGrp.add(sack);
    }
    this.interiorGroup.add(benchGrp);

    // --- 5. DETAILED BRICK-APRON CONSERVATORY STEAM BOILER (far-right back x = +2.78, z = -1.52) ---
    const hearth = new THREE.Group();
    hearth.position.set(2.78, floorY, -1.52);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.08, 1.04), m.stone);
    apron.position.y = 0.04;
    hearth.add(apron);
    const boiler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.4, u.hearth >= 2 ? 1.46 : 1.18, 14),
      u.hearth === 3 ? m.brass : this.ironMat
    );
    boiler.position.y = u.hearth >= 2 ? 0.77 : 0.63;
    hearth.add(boiler);
    const bHoop = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.022, 6, 14), m.brass);
    bHoop.rotation.x = Math.PI / 2;
    bHoop.position.y = 0.92;
    hearth.add(bHoop);
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.035, 10),
      new THREE.MeshStandardMaterial({ color: 0xf4f0e4, roughness: 0.85 })
    );
    dial.rotation.z = Math.PI / 2;
    dial.position.set(-0.35, 1.06, 0);
    hearth.add(dial);
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.1), this.emberMat);
    grate.position.set(-0.33, 0.38, 0);
    grate.rotation.y = Math.PI / 2;
    hearth.add(grate);
    this.emberMesh = grate;
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 1.54, 8),
      u.hearth >= 2 ? this.copperMat : this.ironMat
    );
    pipe.position.set(0, 1.9, 0);
    hearth.add(pipe);
    if (u.hearth >= 2) {
      const mPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.44, 7), this.copperMat);
      mPipe.rotation.z = Math.PI / 2;
      mPipe.position.set(0.4, 0.88, 0);
      hearth.add(mPipe);
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10), m.brass);
      flange.rotation.z = Math.PI / 2;
      flange.position.set(0.6, 0.88, 0);
      hearth.add(flange);
      const wValve = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 5, 10), valveRedMat);
      wValve.position.set(0.42, 1.0, 0);
      hearth.add(wValve);
    }
    this.tagStation(hearth, 'hearth');
    this.interiorGroup.add(hearth);
    this.stationGroups.hearth = hearth;
  }

  private rebuildCropCrates(storedCrops: number): void {
    const tier = Math.min(3, Math.max(1, Math.ceil(storedCrops / 4)));
    if (tier === this.lastCropCrateTier) return;
    this.lastCropCrateTier = tier;
    disposeGroupGeometries(this.cropCrateGroup);

    // Cleanly positioned right half of potting bench (x = 2.66, z = -0.05..+0.68 -> ZERO overlap with pots at x = 2.04!)
    const benchTopY = 1.41;
    for (let i = 0; i < tier; i++) {
      const cz = 0.02 + i * 0.36;
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.3), this.cedarMat);
      crate.position.set(2.66, benchTopY, cz);
      this.cropCrateGroup.add(crate);
      const mat = i === 0 ? this.tomatoMat : i === 1 ? this.leafMat : this.wheatMat;
      for (const ox of [-0.07, 0.07]) {
        const veg = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 5), mat);
        veg.position.set(2.66 + ox, benchTopY + 0.12, cz);
        this.cropCrateGroup.add(veg);
      }
    }
  }

  update(
    dt: number,
    elapsed: number,
    data: GreenhouseData,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<GreenhouseUpgradeKey, boolean>
  ): void {
    const keys: GreenhouseUpgradeKey[] = ['beds', 'irrigation', 'lighting', 'hearth', 'exterior'];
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
    this.rebuildCropCrates(data.storedCrops);

    const s = THREE.MathUtils.clamp(data.buildProgress, 0.05, 1);
    this.contentGroup.scale.set(1, 1 - Math.pow(1 - s, 3), 1);

    const distToCam = cameraPos.distanceTo(this.worldCenter);
    const distToFocus = cameraTarget.distanceTo(this.worldCenter);
    const shouldReveal = forceRoofOpen || distToCam < 18.0 || (distToFocus < 6.0 && distToCam < 23.0);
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
      this.roofGroup.position.y = this.roofOpenFactor * 2.4;
      const op = 1 - this.roofOpenFactor;
      for (const rm of this.roofMats) {
        rm.transparent = true;
        rm.opacity = Math.min(op, 0.36);
        rm.depthWrite = false;
      }
    }

    // Smooth growing crop scale synced to live `growthProgress` + gentle breeze sway!
    const gScale = 0.42 + THREE.MathUtils.clamp(data.growthProgress, 0, 1) * 0.62;
    for (const cr of this.cropRigs) {
      cr.group.scale.set(0.82 + gScale * 0.22, gScale, 0.82 + gScale * 0.22);
      cr.group.rotation.z = Math.sin(elapsed * 1.4 + cr.phase) * 0.03;
    }

    // Sweeping overhead copper misting irrigation bridge + falling mist droplets!
    if (this.mistBridge) {
      this.mistBridge.position.x = -0.65 + Math.sin(elapsed * 0.52) * 1.55;
    }
    const showMist = data.upgrades.irrigation >= 1 && this.roofOpenFactor > 0.2;
    for (const md of this.mistDrops) {
      md.mesh.visible = showMist;
      if (!showMist) continue;
      const cyc = (elapsed * 1.25 + md.phase) % 1;
      md.mesh.position.y = -0.14 - cyc * 1.32;
      md.mesh.scale.setScalar(0.65 + (1 - cyc) * 0.55);
    }

    if (this.emberMesh) {
      this.emberMat.emissiveIntensity = 2.3 + Math.sin(elapsed * 9.0) * 0.35;
    }

    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.65);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 4.0);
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

    const warmthGlow: Record<WarmthBand, number> = { warm: 2.15, chilly: 1.5, cold: 0.85, freezing: 0.4 };
    this.lampMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.9 + nightFactor * 0.55);
  }
}
