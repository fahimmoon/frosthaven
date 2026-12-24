import * as THREE from 'three';
import {
  ArmyCampData,
  ArmyCampUpgradeKey,
  ArmyCampUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

export interface ArmyCampWorkSlot {
  x: number;
  z: number;
  rotY: number;
  kind: 'spar' | 'map' | 'armory' | 'bunks' | 'hearth';
  label: string;
}

/**
 * 5 rich indoor work/drill stations inside the fortified Army Camp!
 * Soldiers cycle between sparring, reading the tactical map, maintaining weapons,
 * inspecting quarters, and warming by the boiler kettle.
 */
export const ARMY_CAMP_WORK_SLOTS: ArmyCampWorkSlot[] = [
  { x: -1.52, z: 0.32, rotY: 0, kind: 'spar', label: 'Sparring at combat dummy' },
  { x: 0.25, z: -0.32, rotY: Math.PI, kind: 'map', label: 'Reviewing tactical patrol map' },
  { x: -1.58, z: -0.95, rotY: Math.PI, kind: 'armory', label: 'Inspecting armory weapons & shields' },
  { x: 1.18, z: 0.72, rotY: Math.PI / 2, kind: 'bunks', label: 'Checking garrison quarters' },
  { x: 1.55, z: -0.82, rotY: Math.PI * 0.75, kind: 'hearth', label: 'Warming rations by camp stove' }
];

/**
 * Exterior guard sentry posts right outside the palisade gate (strictly inside plot envelope).
 */
export const ARMY_CAMP_GUARD_POSTS: Array<{ x: number; z: number; paceSpan: number; rotY: number }> = [
  { x: -1.18, z: 3.12, paceSpan: 0.55, rotY: 0 },
  { x: 1.58, z: 3.12, paceSpan: 0.55, rotY: 0 },
  { x: -2.42, z: 3.18, paceSpan: 0.38, rotY: -0.35 },
  { x: 2.55, z: 3.18, paceSpan: 0.38, rotY: 0.35 }
];

function createCampWindow(
  w: number,
  h: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.12), frameMat);
  g.add(frame);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.15), glassMat);
  g.add(glass);
  const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.18), frameMat);
  g.add(m1);
  const m2 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.18), frameMat);
  g.add(m2);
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
 * 3D Fortified Army Camp & Security Garrison Actor (Diorama-grade interior!):
 * - Olive-timber & stone-quoin fortified hall with twin gate lanterns, palisade bollards
 *   (bastion parapet + twin banners at Lv.3), hitching rail & horse trough, guard-post mats,
 *   fluttering crimson garrison banner, watchtower turret with sweeping searchlight cone & alarm bell!
 * - Auto roof cutaway revealing 5 richly crafted interior stations:
 *   1. Weapon Armory & Munitions Bench (halberds/rifles/sabers, shields, helmets, ammo crates)
 *   2. Tactical Crater Command Sandtable (relief snow map, live orbiting brass patrol pins, lamp!)
 *   3. Circular Sparring Ring & Impact-Recoil Combat Dummy (swings & wobbles on hits!)
 *   4. Guard Barracks Quarters (cots → double-tier iron bunks + footlockers → officer desk!)
 *   5. Brick-Apron Garrison Boiler Stove (copper stovepipe, kettle, glowing embers, firewood!)
 * - Strictly zero extra PointLights; worker-driven inertia; crimson security pulse ring!
 */
export class ArmyCampActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly oliveWallMat: THREE.MeshStandardMaterial;
  private readonly oliveTrimMat: THREE.MeshStandardMaterial;
  private readonly roofMat: THREE.MeshStandardMaterial;
  private readonly bannerMat: THREE.MeshStandardMaterial;
  private readonly rugMat: THREE.MeshStandardMaterial;
  private readonly steelMat: THREE.MeshStandardMaterial;
  private readonly copperMat: THREE.MeshStandardMaterial;
  private readonly creamMat: THREE.MeshStandardMaterial;
  private readonly chalkMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private bannerFlags: THREE.Object3D[] = [];
  private searchlightHead: THREE.Object3D | null = null;
  private alarmBell: THREE.Object3D | null = null;
  private sparringDummy: THREE.Object3D | null = null;
  private dummyImpact = 0;
  private dummySpinVel = 0;
  private mapPatrolPins: THREE.Group[] = [];
  private kettleSteam: THREE.Mesh | null = null;
  private emberMesh: THREE.Mesh | null = null;
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: ArmyCampUpgradeState;
  private workSpinFactor = 0;
  private pulseTimer = 1;
  private roofOpenFactor = 0;
  private chimneyLocalPos = new THREE.Vector3(2.15, 5.8, -1.25);

  private popTimers: Record<ArmyCampUpgradeKey, number> = {
    barracks: 1,
    watchtower: 1,
    armory: 1,
    hearth: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<ArmyCampUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      ArmyCampUpgradeKey,
      { group: THREE.Group; mat: THREE.MeshStandardMaterial; ringMat: THREE.MeshBasicMaterial; baseY: number }
    >
  > = {};

  constructor(data: ArmyCampData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.65, data.z);

    this.oliveWallMat = new THREE.MeshStandardMaterial({ color: 0x4b5642, roughness: 0.88 });
    this.oliveTrimMat = new THREE.MeshStandardMaterial({ color: 0x3b4434, roughness: 0.9 });
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0x2c332a, roughness: 0.82, metalness: 0.18 });
    this.bannerMat = new THREE.MeshStandardMaterial({
      color: 0xa82e2e,
      roughness: 0.82,
      side: THREE.DoubleSide
    });
    this.rugMat = new THREE.MeshStandardMaterial({ color: 0x7b2525, roughness: 0.95 });
    this.steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd4dc, roughness: 0.24, metalness: 0.88 });
    this.copperMat = new THREE.MeshStandardMaterial({ color: 0xb5713d, roughness: 0.34, metalness: 0.8 });
    this.creamMat = new THREE.MeshStandardMaterial({ color: 0xd9d1bb, roughness: 0.9 });
    this.chalkMat = new THREE.MeshStandardMaterial({ color: 0x222c28, roughness: 0.92 });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a8,
      emissive: 0xf59e38,
      emissiveIntensity: 2.0
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa03b,
      emissive: 0xff5a12,
      emissiveIntensity: 2.7
    });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xffdf99,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xf06b58,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.65, 24), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0, 0.56, 0.1);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.28, 0.08, 6.45)),
      new THREE.LineBasicMaterial({ color: 0xe66f58, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.42);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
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

  triggerSparImpact(): void {
    this.dummyImpact = 1.0;
    this.dummySpinVel = 9.5;
  }

  getGuardPostWorldPos(postIdx: number, elapsed: number): { x: number; z: number; yaw: number } {
    const post = ARMY_CAMP_GUARD_POSTS[postIdx % ARMY_CAMP_GUARD_POSTS.length];
    const pace = Math.sin(elapsed * 0.72 + postIdx * 1.9);
    const lx = post.x + pace * post.paceSpan;
    const lz = post.z;
    const v = new THREE.Vector3(lx, 0, lz).applyMatrix4(this.group.matrixWorld);
    const facing = Math.cos(elapsed * 0.72 + postIdx * 1.9) >= 0 ? Math.PI * 0.18 : -Math.PI * 0.18;
    return { x: v.x, z: v.z, yaw: this.group.rotation.y + post.rotY + facing };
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
    const anchors: Record<ArmyCampUpgradeKey, [number, number, number]> = {
      armory: [-1.75, 2.38, -1.25],
      watchtower: [-1.52, 2.72, 1.15],
      barracks: [1.95, 2.35, 0.75],
      hearth: [2.15, 2.42, -1.25],
      exterior: [0.25, 2.75, 2.65]
    };
    for (const k of ['barracks', 'watchtower', 'armory', 'hearth', 'exterior'] as ArmyCampUpgradeKey[]) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff8b75,
        emissive: 0xd94832,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.92
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 4), mat);
      cone.position.y = 0.08;
      g.add(cone);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff8b75,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.18;
      g.add(ring);
      g.traverse((ch) => {
        ch.userData = { pickType: 'armycamp_beacon', armyCampId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private tagStation(group: THREE.Group, key: ArmyCampUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'armycamp_item', armyCampId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: ArmyCampUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];
    this.bannerFlags = [];
    this.searchlightHead = null;
    this.alarmBell = null;

    const m = this.mats;
    const rOlive = this.cloneRoofMat(this.oliveWallMat);
    const rRoof = this.cloneRoofMat(this.roofMat);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(m.iron);
    const rBrass = this.cloneRoofMat(m.brass);

    const bodyW = 6.4;
    const bodyD = 4.65;
    const bodyH = 2.3;
    const wallT = 0.22;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.25;

    // Stone foundation plinth + front entry steps
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.34, floorY, bodyD + 0.34), m.stone);
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.2, 0.55), m.stone);
    step1.position.set(doorX, 0.1, bodyD / 2 + 0.38);
    this.shellGroup.add(step1);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.3, 0.05, bodyD - 0.3), m.interiorFloor);
    floor.position.set(0, floorY + 0.025, 0);
    floor.receiveShadow = true;
    this.shellGroup.add(floor);

    // Walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.oliveWallMat);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.oliveWallMat);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, 0);
    leftWall.castShadow = true;
    this.shellGroup.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.oliveWallMat);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, 0);
    rightWall.castShadow = true;
    this.shellGroup.add(rightWall);

    const doorOpenW = 1.5;
    const fLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.oliveWallMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fLeft);
    const fRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.oliveWallMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fRight);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.14, 0.44, wallT + 0.04), m.darkTimber);
    lintel.position.set(doorX, floorY + bodyH - 0.22, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    // Timber corner pilasters & interior wainscoting trim!
    for (const cx of [-bodyW / 2 + 0.08, bodyW / 2 - 0.08]) {
      for (const cz of [-bodyD / 2 + 0.08, bodyD / 2 - 0.08]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, bodyH + 0.06, 0.24),
          u.exterior === 3 ? m.stone : m.darkTimber
        );
        post.position.set(cx, wallY, cz);
        this.shellGroup.add(post);
      }
    }
    const wainBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.44, 0.68, 0.06), m.darkTimber);
    wainBack.position.set(0, floorY + 0.36, -bodyD / 2 + wallT + 0.03);
    this.shellGroup.add(wainBack);
    const wainLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, bodyD - 0.44), m.darkTimber);
    wainLeft.position.set(-bodyW / 2 + wallT + 0.03, floorY + 0.36, 0);
    this.shellGroup.add(wainLeft);
    const wainRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, bodyD - 0.44), m.darkTimber);
    wainRight.position.set(bodyW / 2 - wallT - 0.03, floorY + 0.36, 0);
    this.shellGroup.add(wainRight);

    // Twin front gate pillars with warm hanging brass lanterns!
    for (const gx of [doorX - 0.92, doorX + 0.92]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.95, 0.24), u.exterior >= 2 ? m.iron : m.darkTimber);
      pillar.position.set(gx, floorY + 0.97, bodyD / 2 + 0.22);
      this.shellGroup.add(pillar);
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.windowMat);
      lamp.position.set(gx, floorY + 1.85, bodyD / 2 + 0.36);
      this.shellGroup.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.1, 4), m.brass);
      cap.position.set(gx, floorY + 1.98, bodyD / 2 + 0.36);
      this.shellGroup.add(cap);
    }

    // Windows
    const winL = createCampWindow(0.84, 0.72, m.darkTimber, this.windowMat);
    winL.position.set(-1.85, 1.62, bodyD / 2 + 0.02);
    this.shellGroup.add(winL);
    const winR = createCampWindow(0.84, 0.72, m.darkTimber, this.windowMat);
    winR.position.set(2.15, 1.62, bodyD / 2 + 0.02);
    this.shellGroup.add(winR);

    // Exterior Palisade Bollards / Bastion Parapets (strictly inside plot envelope!)
    const palisadeMat = u.exterior >= 2 ? m.iron : m.darkTimber;
    for (const bx of [-3.25, -2.55, 2.55, 3.25]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 1.05, 6), palisadeMat);
      bollard.position.set(bx, 0.52, bodyD / 2 + 0.65);
      bollard.castShadow = true;
      this.shellGroup.add(bollard);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 6), u.exterior === 3 ? m.brass : palisadeMat);
      tip.position.set(bx, 1.15, bodyD / 2 + 0.65);
      this.shellGroup.add(tip);
    }
    if (u.exterior >= 2) {
      // Horizontal iron-banded rail & sandbag parapet!
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.08), m.iron);
        rail.position.set(side * 2.9, 0.78, bodyD / 2 + 0.65);
        this.shellGroup.add(rail);
      }
    }
    if (u.exterior === 3) {
      // Bastion stone wing blocks flanking doorway
      for (const side of [-1, 1]) {
        const bastion = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.42), m.stone);
        bastion.position.set(side * 2.9, 0.31, bodyD / 2 + 0.55);
        this.shellGroup.add(bastion);
      }
    }

    // Two carved stone Guard-Post mats right outside the gate!
    for (const gp of [ARMY_CAMP_GUARD_POSTS[0], ARMY_CAMP_GUARD_POSTS[1]]) {
      const matSlab = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.52), m.stone);
      matSlab.position.set(gp.x, 0.03, gp.z);
      this.shellGroup.add(matSlab);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.06), this.bannerMat);
      trim.position.set(gp.x, 0.035, gp.z + 0.2);
      this.shellGroup.add(trim);
    }

    // Horse Hitching Rail & Watering Trough (front-right courtyard, strictly inside |x|<=3.7)
    const hitchGroup = new THREE.Group();
    hitchGroup.position.set(2.55, 0, bodyD / 2 + 0.42);
    for (const hx of [-0.45, 0.45]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.85, 6), m.darkTimber);
      p.position.set(hx, 0.42, 0);
      hitchGroup.add(p);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 0.06), m.darkTimber);
    bar.position.set(0, 0.78, 0);
    hitchGroup.add(bar);
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.3), m.darkTimber);
    trough.position.set(0, 0.13, -0.05);
    hitchGroup.add(trough);
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.04, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x3f7b9b, roughness: 0.2, metalness: 0.35 })
    );
    water.position.set(0, 0.25, -0.05);
    hitchGroup.add(water);
    this.shellGroup.add(hitchGroup);

    // Fluttering Crimson Garrison Banner Flagpole(s) outside entrance!
    const flagCount = u.exterior === 3 ? 2 : 1;
    const flagXs = flagCount === 2 ? [-2.0, 2.05] : [-2.0];
    for (const fx of flagXs) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 3.85, 6), m.iron);
      pole.position.set(fx, 1.92, bodyD / 2 + 0.72);
      this.shellGroup.add(pole);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 6), m.brass);
      finial.position.set(fx, 3.88, bodyD / 2 + 0.72);
      this.shellGroup.add(finial);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.03), this.bannerMat);
      flag.position.set(fx + (fx < 0 ? 0.48 : -0.48), 3.45, bodyD / 2 + 0.72);
      this.shellGroup.add(flag);
      this.bannerFlags.push(flag);
    }

    // Removable roof + raised corner Watchtower, sweeping brass searchlight & translucent light cone!
    const gableH = 1.65;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-bodyD / 2, 0);
    gableShape.lineTo(bodyD / 2, 0);
    gableShape.lineTo(0, gableH);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, { depth: bodyW - 0.08, bevelEnabled: false });
    gableGeom.rotateY(Math.PI / 2);
    gableGeom.translate(-(bodyW - 0.08) / 2, floorY + bodyH, 0);
    this.roofGroup.add(new THREE.Mesh(gableGeom, rOlive));

    const slopeLen = 3.25;
    const roofW = bodyW + 0.72;
    const pitch = Math.atan2(gableH, bodyD / 2);
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.14, slopeLen), rRoof);
      slope.position.set(0, 3.58, side * 1.28);
      slope.rotation.x = side * pitch;
      slope.castShadow = true;
      this.roofGroup.add(slope);
      const snow = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.06, 0.18, slopeLen - 0.12), rSnow);
      snow.position.set(0, 3.72, side * 1.32);
      snow.rotation.x = side * pitch;
      this.roofGroup.add(snow);
    }

    // Watchtower Turret + Sweeping Searchlight + Optional Brass Alarm Bell!
    const wt = new THREE.Group();
    wt.position.set(-1.75, 4.95, 0.45);
    const towerBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 1.4, 1.18),
      u.watchtower === 3 ? rBrass : rIron
    );
    wt.add(towerBase);
    const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.55, 4), rRoof);
    towerRoof.rotation.y = Math.PI / 4;
    towerRoof.position.set(0, 1.26, 0);
    wt.add(towerRoof);

    const lightPivot = new THREE.Group();
    lightPivot.position.set(0, 0.85, 0);
    const lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.46), rBrass);
    lightPivot.add(lampBox);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 8), this.windowMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0, 0.25);
    lightPivot.add(lens);
    if (u.watchtower >= 2) {
      // Subtle translucent volumetric light cone (zero extra PointLight!)
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 6.2, 10, 1, true), this.beamMat);
      cone.rotation.x = -Math.PI / 2 - 0.36;
      cone.position.set(0, -1.05, 2.95);
      lightPivot.add(cone);
    }
    wt.add(lightPivot);
    this.searchlightHead = lightPivot;

    if (u.watchtower === 3) {
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.19, 0.26, 10), rBrass);
      bell.position.set(0.68, 0.42, 0.45);
      wt.add(bell);
      this.alarmBell = bell;
    }
    this.roofGroup.add(wt);

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.9, 8), u.hearth === 3 ? rBrass : rIron);
    stack.position.set(2.15, 4.82, -1.25);
    this.roofGroup.add(stack);
    const stackCap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 8), rIron);
    stackCap.position.set(2.15, 5.88, -1.25);
    this.roofGroup.add(stackCap);
    this.chimneyLocalPos.set(2.15, 5.95, -1.25);

    const tagObj = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'armycamp', armyCampId: this.id };
      });
    };
    tagObj(this.shellGroup);
    tagObj(this.roofGroup);
  }

  private rebuildInterior(u: ArmyCampUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.sparringDummy = null;
    this.mapPatrolPins = [];
    this.kettleSteam = null;
    this.emberMesh = null;

    const floorY = 0.51;
    const m = this.mats;

    // --- 0. COMMAND RUNNER CARPET, ROSTER BOARD & BACK WALL CREST ---
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.02, 2.75), this.rugMat);
    runner.position.set(0.25, floorY + 0.01, 0.72);
    this.interiorGroup.add(runner);
    const runnerTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 2.75), m.brass);
    runnerTrimL.position.set(-0.31, floorY + 0.01, 0.72);
    this.interiorGroup.add(runnerTrimL);
    const runnerTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 2.75), m.brass);
    runnerTrimR.position.set(0.81, floorY + 0.01, 0.72);
    this.interiorGroup.add(runnerTrimR);

    // Duty Roster Chalkboard on back wall (patrol shift schedule!)
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.06), m.darkTimber);
    boardFrame.position.set(0.25, floorY + 1.55, -2.06);
    this.interiorGroup.add(boardFrame);
    const boardFace = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.58, 0.07), this.chalkMat);
    boardFace.position.set(0.25, floorY + 1.55, -2.055);
    this.interiorGroup.add(boardFace);
    for (let li = 0; li < 4; li++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.08), this.creamMat);
      line.position.set(0.25, floorY + 1.72 - li * 0.11, -2.05);
      this.interiorGroup.add(line);
    }

    // Wall crimson garrison pennant above bunk wall
    const wallBanner = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.92, 0.04), this.bannerMat);
    wallBanner.position.set(2.94, floorY + 1.48, 0.55);
    wallBanner.rotation.y = Math.PI / 2;
    this.interiorGroup.add(wallBanner);

    // --- 1. WEAPON ARMORY RACK, SHIELDS & MUNITIONS BENCH (back-left) ---
    const armory = new THREE.Group();
    armory.position.set(-1.72, floorY, -1.56);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.38, 0.2), m.darkTimber);
    rack.position.set(0, 0.72, -0.2);
    armory.add(rack);
    const rackBar = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 0.24), m.iron);
    rackBar.position.set(0, 1.15, -0.16);
    armory.add(rackBar);

    const wpnCount = u.armory === 1 ? 4 : u.armory === 2 ? 6 : 8;
    for (let i = 0; i < wpnCount; i++) {
      const wx = -0.78 + (i / Math.max(1, wpnCount - 1)) * 1.56;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.03, u.armory >= 2 ? 1.48 : 1.34, 6),
        u.armory === 2 ? m.iron : m.darkTimber
      );
      pole.position.set(wx, 0.74, 0.0);
      armory.add(pole);
      const blade = new THREE.Mesh(
        u.armory === 3
          ? new THREE.BoxGeometry(0.09, 0.28, 0.03)
          : new THREE.ConeGeometry(0.055, 0.24, 4),
        u.armory === 3 ? m.brass : this.steelMat
      );
      blade.position.set(wx, u.armory >= 2 ? 1.54 : 1.44, 0.0);
      armory.add(blade);
    }

    // Round crimson shields with brass boss
    for (const sx of [-0.58, 0.58]) {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 12), this.bannerMat);
      shield.rotation.x = Math.PI / 2;
      shield.position.set(sx, 0.88, 0.09);
      armory.add(shield);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 6, 12), u.armory === 3 ? m.brass : this.steelMat);
      rim.position.set(sx, 0.88, 0.11);
      armory.add(rim);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 6), m.brass);
      boss.position.set(sx, 0.88, 0.12);
      armory.add(boss);
    }

    // Side munitions workbench + ammo crates + steel helmet on stand!
    const ammoCrate = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.36, 0.42),
      u.armory >= 2 ? this.oliveTrimMat : m.darkTimber
    );
    ammoCrate.position.set(-0.42, 0.18, 0.42);
    armory.add(ammoCrate);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.05, 0.44), m.brass);
    band.position.set(-0.42, 0.26, 0.42);
    armory.add(band);
    if (u.armory >= 2) {
      const helmStand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.22, 6), m.darkTimber);
      helmStand.position.set(0.42, 0.11, 0.4);
      armory.add(helmStand);
      const displayHelm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.18, 8), this.steelMat);
      displayHelm.position.set(0.42, 0.28, 0.4);
      armory.add(displayHelm);
    }
    this.tagStation(armory, 'armory');
    this.interiorGroup.add(armory);
    this.stationGroups.armory = armory;

    // --- 2. TACTICAL CRATER COMMAND SANDTABLE (back-center) ---
    const cmd = new THREE.Group();
    cmd.position.set(0.25, floorY, -1.08);
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.72, 1.02), m.darkTimber);
    tBase.position.y = 0.36;
    cmd.add(tBase);
    // Corner brass brackets
    for (const bx of [-0.74, 0.74]) {
      for (const bz of [-0.47, 0.47]) {
        const br = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.74, 0.12), m.brass);
        br.position.set(bx, 0.37, bz);
        cmd.add(br);
      }
    }
    const mapTop = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.88), this.creamMat);
    mapTop.position.y = 0.75;
    cmd.add(mapTop);
    // Concentric stone avenue rings drawn on map!
    for (const r of [0.2, 0.34]) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.014, r + 0.014, 24),
        new THREE.MeshBasicMaterial({ color: 0x454e59, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.785, 0);
      cmd.add(ring);
    }
    // Miniature glowing Furnace spire in center
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.2, 6), m.brass);
    spire.position.set(0, 0.88, 0);
    cmd.add(spire);
    const spireGlow = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), this.emberMat);
    spireGlow.position.set(0, 0.82, 0.03);
    cmd.add(spireGlow);
    // Live orbiting brass cavalry patrol pins (synced to data.patrolsActive!)
    for (let i = 0; i < 3; i++) {
      const pinPivot = new THREE.Group();
      pinPivot.position.set(0, 0.81, 0);
      const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.09, 6), this.bannerMat);
      marker.position.set(i % 2 === 0 ? 0.2 : 0.34, 0.02, 0);
      pinPivot.add(marker);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), m.brass);
      head.position.set(i % 2 === 0 ? 0.2 : 0.34, 0.08, 0);
      pinPivot.add(head);
      cmd.add(pinPivot);
      this.mapPatrolPins.push(pinPivot);
    }
    // Warm brass gooseneck map lamp!
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.36, 5), m.brass);
    lampStem.position.set(-0.56, 0.96, -0.32);
    cmd.add(lampStem);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 8), m.brass);
    shade.position.set(-0.5, 1.12, -0.26);
    shade.rotation.z = -0.35;
    cmd.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), this.windowMat);
    bulb.position.set(-0.48, 1.08, -0.25);
    cmd.add(bulb);
    this.tagStation(cmd, 'armory');
    this.interiorGroup.add(cmd);

    // --- 3. CIRCULAR SPARRING RING & IMPACT-RECOIL COMBAT DUMMY (front-left) ---
    const dummyBase = new THREE.Group();
    dummyBase.position.set(-1.52, floorY, 1.08);
    // Planked sparring mat circle + low corner rope posts
    const matDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.85, 0.05, 16),
      new THREE.MeshStandardMaterial({ color: 0x6f5a44, roughness: 0.95 })
    );
    matDisk.position.y = 0.025;
    dummyBase.add(matDisk);
    const matRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.84, 16),
      new THREE.MeshBasicMaterial({ color: 0xa82e2e, side: THREE.DoubleSide })
    );
    matRing.rotation.x = -Math.PI / 2;
    matRing.position.y = 0.055;
    dummyBase.add(matRing);

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 8), m.darkTimber);
    stand.position.y = 0.08;
    dummyBase.add(stand);
    const dummy = new THREE.Group();
    dummy.position.y = 0.14;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.38, 7), m.timber);
    post.position.y = 0.69;
    dummy.add(post);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.56, 8), this.creamMat);
    pad.position.y = 0.88;
    dummy.add(pad);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.08, 8), this.bannerMat);
    belt.position.y = 0.72;
    dummy.add(belt);
    const arms = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.12), m.darkTimber);
    arms.position.y = 1.02;
    dummy.add(arms);
    const dShield = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 8), m.darkTimber);
    dShield.rotation.z = Math.PI / 2;
    dShield.position.set(0.49, 1.02, 0.08);
    dummy.add(dShield);
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 8), this.steelMat);
    helm.position.y = 1.44;
    dummy.add(helm);
    dummyBase.add(dummy);
    this.sparringDummy = dummy;
    this.tagStation(dummyBase, 'watchtower');
    this.interiorGroup.add(dummyBase);
    this.stationGroups.watchtower = dummyBase;

    // --- 4. GUARD BARRACKS QUARTERS & FOOTLOCKERS (right wing) ---
    const bunks = new THREE.Group();
    bunks.position.set(2.0, floorY, 0.58);
    const bunkRug = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.02, 2.02), this.oliveTrimMat);
    bunkRug.position.set(-0.1, 0.01, 0);
    bunks.add(bunkRug);

    const bunkCount = u.barracks === 1 ? 2 : 3;
    const doubleTier = u.barracks >= 2;
    for (let i = 0; i < bunkCount; i++) {
      const bz = -0.68 + i * 0.68;
      // Lower cot
      const cot = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.22, 0.52), doubleTier ? m.iron : m.darkTimber);
      cot.position.set(0, 0.16, bz);
      bunks.add(cot);
      const matt = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.09, 0.46), this.creamMat);
      matt.position.set(0, 0.3, bz);
      bunks.add(matt);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.48), this.oliveWallMat);
      blanket.position.set(0.16, 0.32, bz);
      bunks.add(blanket);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.105, 0.48), this.bannerMat);
      stripe.position.set(-0.1, 0.325, bz);
      bunks.add(stripe);

      if (doubleTier) {
        // Vertical iron bunk posts + upper bunk!
        for (const px of [-0.56, 0.56]) {
          for (const pz of [-0.23, 0.23]) {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.96, 5), m.iron);
            p.position.set(px, 0.48, bz + pz);
            bunks.add(p);
          }
        }
        const topCot = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 0.52), m.iron);
        topCot.position.set(0, 0.9, bz);
        bunks.add(topCot);
        const topMatt = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.46), this.creamMat);
        topMatt.position.set(0, 0.97, bz);
        bunks.add(topMatt);
        const topBlanket = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.09, 0.48), this.bannerMat);
        topBlanket.position.set(0.18, 0.98, bz);
        bunks.add(topBlanket);
      }

      // Timber Footlocker at end of bunk
      if (i < 2) {
        const chest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.44), m.darkTimber);
        chest.position.set(-0.74, 0.11, bz);
        bunks.add(chest);
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.08), m.brass);
        clasp.position.set(-0.88, 0.16, bz);
        bunks.add(clasp);
      }
    }
    this.tagStation(bunks, 'barracks');
    this.interiorGroup.add(bunks);
    this.stationGroups.barracks = bunks;

    // --- 5. BRICK-APRON GARRISON BOILER STOVE & KETTLE (back-right) ---
    const hearth = new THREE.Group();
    hearth.position.set(2.15, floorY, -1.25);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 1.18), m.stone);
    apron.position.y = 0.04;
    hearth.add(apron);
    const stove = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.46, 1.05, 10),
      u.hearth === 3 ? m.brass : m.iron
    );
    stove.position.y = 0.56;
    hearth.add(stove);
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.1), this.emberMat);
    grate.position.set(0, 0.36, 0.42);
    hearth.add(grate);
    this.emberMesh = grate;
    // Copper stovepipe running straight up through ceiling!
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 1.45, 8),
      u.hearth >= 2 ? this.copperMat : m.iron
    );
    pipe.position.set(0, 1.78, 0);
    hearth.add(pipe);
    // Steaming copper tea kettle sitting on stove!
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), this.copperMat);
    kettle.position.set(-0.1, 1.16, 0.12);
    hearth.add(kettle);
    const steam = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xeaf4fa, transparent: true, opacity: 0.35 })
    );
    steam.position.set(-0.1, 1.38, 0.12);
    hearth.add(steam);
    this.kettleSteam = steam;
    // Firewood bin
    const logBin = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.34), m.darkTimber);
    logBin.position.set(-0.46, 0.18, 0.38);
    hearth.add(logBin);
    for (let li = 0; li < 3; li++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 6), m.timber);
      log.rotation.x = Math.PI / 2;
      log.position.set(-0.56 + li * 0.1, 0.29, 0.38);
      hearth.add(log);
    }
    this.tagStation(hearth, 'hearth');
    this.interiorGroup.add(hearth);
    this.stationGroups.hearth = hearth;
  }

  update(
    dt: number,
    elapsed: number,
    data: ArmyCampData,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<ArmyCampUpgradeKey, boolean>
  ): void {
    const keys: ArmyCampUpgradeKey[] = ['barracks', 'watchtower', 'armory', 'hearth', 'exterior'];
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

    const s = THREE.MathUtils.clamp(data.buildProgress, 0.05, 1);
    this.contentGroup.scale.set(1, 1 - Math.pow(1 - s, 3), 1);

    const distToCam = cameraPos.distanceTo(this.worldCenter);
    const distToFocus = cameraTarget.distanceTo(this.worldCenter);
    const shouldReveal = forceRoofOpen || distToCam < 16.5 || (distToFocus < 5.5 && distToCam < 21.5);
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

    for (let i = 0; i < this.bannerFlags.length; i++) {
      this.bannerFlags[i].rotation.y = Math.sin(elapsed * 3.8 + i * 1.1) * 0.24;
    }
    if (this.searchlightHead) {
      this.searchlightHead.rotation.y = Math.sin(elapsed * 0.72) * 1.25;
    }
    this.beamMat.opacity = 0.05 + nightFactor * 0.14;
    if (this.alarmBell) {
      this.alarmBell.rotation.z = data.patrolsActive > 0 ? Math.sin(elapsed * 2.5) * 0.08 : 0;
    }

    // Live tactical sandtable cavalry patrol markers!
    for (let i = 0; i < this.mapPatrolPins.length; i++) {
      const pin = this.mapPatrolPins[i];
      const active = i < Math.max(1, data.patrolsActive);
      pin.visible = active;
      if (active) {
        pin.rotation.y = elapsed * (i % 2 === 0 ? 0.52 : -0.36) + i * 2.1;
      }
    }

    // Sparring dummy momentum + impact wobble!
    const drilling = data.guardsInside > 0;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      drilling ? 1.0 : 0.0,
      1 - Math.exp(-(drilling ? 4.2 : 2.5) * dt)
    );
    this.dummyImpact = Math.max(0, this.dummyImpact - dt * 2.4);
    this.dummySpinVel = THREE.MathUtils.lerp(this.dummySpinVel, 0, 1 - Math.exp(-3.2 * dt));
    if (this.sparringDummy) {
      this.sparringDummy.rotation.y += dt * (4.0 * this.workSpinFactor + this.dummySpinVel);
      this.sparringDummy.rotation.z =
        Math.sin(elapsed * 14.0) * (0.06 * this.workSpinFactor + 0.18 * this.dummyImpact);
    }

    // Subtle steaming tea kettle & flickering embers
    if (this.kettleSteam) {
      const st = (elapsed * 0.9) % 1;
      this.kettleSteam.position.y = 1.28 + st * 0.42;
      this.kettleSteam.scale.setScalar(0.6 + st * 0.9);
    }
    if (this.emberMesh) {
      this.emberMat.emissiveIntensity = 2.4 + Math.sin(elapsed * 9.5) * 0.35;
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

    const warmthGlow: Record<WarmthBand, number> = { warm: 2.15, chilly: 1.5, cold: 0.85, freezing: 0.4 };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}

interface PatrolLegRig {
  upper: THREE.Group;
  lower: THREE.Group;
  phaseOffset: number;
}

const PATROL_RADII = [19.2, 30.8, 42.0];

/**
 * Sculpted, Fully Articulated 3D Cavalry War-Horse & Armored Patrol Rider
 * tied directly to a real assigned Citizen (`citizenId`):
 * - Anatomical tapered equine head, muzzle, nostrils, alert pointed ears, glossy eyes,
 *   brass chanfron forehead armor, oiled-leather bridle & reins connected directly to
 *   the rider's LEFT gauntlet!
 * - Contoured draped crimson saddle-cloth with brass trim, sculpted leather saddle
 *   (pommel, cantle, girth & breastplate straps), stirrup straps & brass stirrup irons!
 * - Complete Armored Rider: BOTH straddling thighs/calves & riding boots tucked into
 *   stirrups, olive armored cuirass, brass gorget, steel shoulder pauldrons, BOTH
 *   articulated arms/gauntlets, sallet helmet with visor brim & waving crimson plume,
 *   2-layer rippling crimson cloak, bracket-mounted swaying brass pommel lantern, and
 *   ash-wood lance with vamplate handguard, steel spearhead & 3-segment waving pennant!
 * - Distance-synced diagonal 4-beat trot with rounded shoulder/knee joints & hooves at y=0!
 */
export class ArmyPatrolRiderActor {
  readonly group = new THREE.Group();
  readonly campId: string;
  readonly citizenId: number;
  readonly patrolIndex: number;
  readonly patrolRadius: number;
  private readonly direction: 1 | -1;
  private angle: number;
  private stridePhase = 0;

  private readonly barrel: THREE.Group;
  private readonly neck: THREE.Group;
  private readonly tail: THREE.Group;
  private readonly tailTip: THREE.Group;
  private readonly capeUpper: THREE.Group;
  private readonly capeLower: THREE.Group;
  private readonly flagSegs: THREE.Group[] = [];
  private readonly lanternPivot: THREE.Group;
  private readonly plume: THREE.Mesh;
  private readonly lanternGlowDisk: THREE.Mesh;
  private readonly lanternGlowMat: THREE.MeshBasicMaterial;
  private readonly legs: PatrolLegRig[] = [];

  constructor(data: ArmyCampData, citizenId: number, patrolIndex: number, mats: BuildingMaterials) {
    this.campId = data.id;
    this.citizenId = citizenId;
    this.patrolIndex = patrolIndex;
    this.patrolRadius = PATROL_RADII[patrolIndex % PATROL_RADII.length];
    this.direction = patrolIndex % 2 === 0 ? 1 : -1;
    this.angle = data.angle + patrolIndex * Math.PI * 0.68;

    const coatPalette = [0x4c3222, 0x7a7672, 0x62402b];
    const coatMat = new THREE.MeshStandardMaterial({
      color: coatPalette[patrolIndex % coatPalette.length],
      roughness: 0.72
    });
    const muzzleMat = new THREE.MeshStandardMaterial({ color: 0x261d18, roughness: 0.8 });
    const maneMat = new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.9 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.78 });
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x4b5642, roughness: 0.56, metalness: 0.3 });
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0xa62c2c,
      roughness: 0.82,
      side: THREE.DoubleSide
    });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a84c, roughness: 0.32, metalness: 0.84 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd4dc, roughness: 0.24, metalness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b79c, roughness: 0.78 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x191715, roughness: 0.55 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.12, metalness: 0.4 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xffebb8,
      emissive: 0xffa038,
      emissiveIntensity: 2.6
    });

    // Subtle ground lantern aura for night patrols (zero extra PointLight!)
    this.lanternGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.lanternGlowDisk = new THREE.Mesh(new THREE.CircleGeometry(1.25, 16), this.lanternGlowMat);
    this.lanternGlowDisk.rotation.x = -Math.PI / 2;
    this.lanternGlowDisk.position.y = 0.06;
    this.group.add(this.lanternGlowDisk);

    // --- 1. MUSCULAR WAR-HORSE BARREL, CHEST, RUMP & TACK ---
    this.barrel = new THREE.Group();
    this.barrel.position.set(0, 0.98, 0);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.235, 0.82, 12), coatMat);
    core.rotation.x = Math.PI / 2;
    core.castShadow = true;
    this.barrel.add(core);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.245, 12, 10), coatMat);
    chest.position.set(0, 0.03, 0.36);
    chest.scale.set(0.96, 1.04, 1.06);
    chest.castShadow = true;
    this.barrel.add(chest);
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), coatMat);
    rump.position.set(0, 0.04, -0.36);
    rump.scale.set(0.98, 1.02, 1.08);
    rump.castShadow = true;
    this.barrel.add(rump);

    // Contoured draped crimson saddle-cloth hugging the horse barrel + brass border trim!
    const blanket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.248, 0.252, 0.44, 14, 1, false, -Math.PI * 0.72, Math.PI * 1.44),
      crimsonMat
    );
    blanket.rotation.x = Math.PI / 2;
    blanket.rotation.z = Math.PI;
    blanket.position.set(0, 0.02, -0.02);
    this.barrel.add(blanket);
    const bTrimF = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.012, 6, 16, Math.PI * 1.25), goldMat);
    bTrimF.rotation.z = -Math.PI * 0.125;
    bTrimF.position.set(0, 0.02, 0.195);
    this.barrel.add(bTrimF);
    const bTrimB = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.012, 6, 16, Math.PI * 1.25), goldMat);
    bTrimB.rotation.z = -Math.PI * 0.125;
    bTrimB.position.set(0, 0.02, -0.235);
    this.barrel.add(bTrimB);

    // Leather girth strap around belly + chest breastplate strap with brass medallion!
    const girth = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.016, 6, 18), leatherMat);
    girth.position.set(0, 0.01, 0.08);
    this.barrel.add(girth);
    const breastStrap = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.014, 6, 16), leatherMat);
    breastStrap.rotation.x = Math.PI / 2 - 0.3;
    breastStrap.position.set(0, 0.06, 0.39);
    this.barrel.add(breastStrap);
    const medal = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 8), goldMat);
    medal.rotation.x = Math.PI / 2;
    medal.position.set(0, 0.05, 0.62);
    this.barrel.add(medal);

    // Sculpted Leather Cavalry Saddle (contoured seat, pommel & cantle!)
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.36), leatherMat);
    seat.position.set(0, 0.25, -0.02);
    this.barrel.add(seat);
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 0.11, 8), leatherMat);
    pommel.rotation.x = 0.22;
    pommel.position.set(0, 0.31, 0.14);
    this.barrel.add(pommel);
    const cantle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.065), leatherMat);
    cantle.rotation.x = -0.22;
    cantle.position.set(0, 0.32, -0.19);
    this.barrel.add(cantle);

    // Stirrup Leather Straps & Brass Stirrup Irons on BOTH sides!
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.38, 0.032), leatherMat);
      strap.position.set(side * 0.248, 0.04, 0.02);
      this.barrel.add(strap);
      const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 6, 8), goldMat);
      stirrup.rotation.y = Math.PI / 2;
      stirrup.position.set(side * 0.252, -0.15, 0.02);
      this.barrel.add(stirrup);
    }

    // Two-segment Flowing Horse Tail
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0.12, -0.58);
    const tUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 0.28, 8), maneMat);
    tUpper.position.set(0, -0.12, -0.07);
    tUpper.rotation.x = 0.42;
    this.tail.add(tUpper);
    this.tailTip = new THREE.Group();
    this.tailTip.position.set(0, -0.24, -0.13);
    const tLower = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.34, 8), maneMat);
    tLower.position.set(0, -0.16, -0.04);
    tLower.rotation.x = Math.PI - 0.18;
    this.tailTip.add(tLower);
    this.tail.add(this.tailTip);
    this.barrel.add(this.tail);

    // --- 2. SCULPTED ARCHED NECK, LAYERED MANE, TAPERED HEAD, EARS & BRIDLE ---
    this.neck = new THREE.Group();
    this.neck.position.set(0, 0.16, 0.42);
    const nMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.175, 0.56, 10), coatMat);
    nMesh.position.set(0, 0.23, 0.14);
    nMesh.rotation.x = 0.54;
    nMesh.castShadow = true;
    this.neck.add(nMesh);

    // Layered mane crest running cleanly down neck ridge
    for (let mi = 0; mi < 5; mi++) {
      const mLock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.095), maneMat);
      mLock.position.set(0, 0.11 + mi * 0.095, -0.02 + mi * 0.055);
      mLock.rotation.x = 0.58;
      this.neck.add(mLock);
    }

    // Tapered Equine Head (Cranium + Cheekbones + Narrow Rounded Snout + Nostrils!)
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 0.48, 0.27);
    headGrp.rotation.x = 0.52;

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.17, 0.2), coatMat);
    skull.position.set(0, 0.02, 0.06);
    headGrp.add(skull);
    const jawL = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 7), coatMat);
    jawL.position.set(-0.05, -0.03, 0.02);
    headGrp.add(jawL);
    const jawR = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 7), coatMat);
    jawR.position.set(0.05, -0.03, 0.02);
    headGrp.add(jawR);

    // Narrow tapered muzzle
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.078, 0.24, 9), coatMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.01, 0.23);
    headGrp.add(snout);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 7), muzzleMat);
    nose.position.set(0, -0.01, 0.34);
    headGrp.add(nose);

    // Pointed alert horse ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.125, 6), coatMat);
      ear.position.set(side * 0.065, 0.145, 0.01);
      ear.rotation.x = 0.22;
      ear.rotation.z = -side * 0.18;
      headGrp.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), eyeMat);
      eye.position.set(side * 0.084, 0.045, 0.1);
      headGrp.add(eye);
    }

    // Burnished Brass Cavalry Chanfron (forehead armor plate down nose bridge!)
    const chanfron = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.022, 0.26), goldMat);
    chanfron.position.set(0, 0.082, 0.17);
    chanfron.rotation.x = 0.16;
    headGrp.add(chanfron);

    // Leather Bridle Noseband & Browband + Brass Bit Rings!
    const noseBand = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.01, 5, 12), leatherMat);
    noseBand.position.set(0, -0.008, 0.28);
    headGrp.add(noseBand);
    const browBand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.022), leatherMat);
    browBand.position.set(0, 0.088, 0.08);
    headGrp.add(browBand);
    for (const side of [-1, 1]) {
      const bit = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 5, 8), goldMat);
      bit.rotation.y = Math.PI / 2;
      bit.position.set(side * 0.066, -0.025, 0.3);
      headGrp.add(bit);
    }
    this.neck.add(headGrp);
    this.barrel.add(this.neck);

    // --- 3. COMPLETE ARTICULATED ARMORED CAVALRY RIDER ---
    const rider = new THREE.Group();
    rider.position.set(0, 0.29, -0.02);

    // BOTH Straddling Thighs, Knees & Dark Leather Riding Boots tucked into stirrups!
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.056, 0.3, 8), armorMat);
      thigh.position.set(side * 0.17, 0.04, 0.05);
      thigh.rotation.z = side * 0.62;
      thigh.rotation.x = -0.35;
      rider.add(thigh);
      const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.34, 8), leatherMat);
      boot.position.set(side * 0.252, -0.18, 0.04);
      boot.rotation.x = 0.14;
      rider.add(boot);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.16), leatherMat);
      foot.position.set(side * 0.252, -0.35, 0.08);
      rider.add(foot);
    }

    // Armored Cuirass Torso, Leather Cross-Belt, Brass Gorget & Shoulder Pauldrons!
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.2), leatherMat);
    pelvis.position.set(0, 0.09, 0);
    rider.add(pelvis);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.135, 0.42, 9), armorMat);
    torso.position.set(0, 0.34, 0);
    torso.castShadow = true;
    rider.add(torso);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.055, 0.22), leatherMat);
    belt.position.set(0, 0.18, 0);
    rider.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.025), goldMat);
    buckle.position.set(0, 0.18, 0.115);
    rider.add(buckle);
    const gorget = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.155, 0.08, 8), goldMat);
    gorget.position.set(0, 0.56, 0.01);
    rider.add(gorget);
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), steelMat);
      pauldron.position.set(side * 0.185, 0.49, 0);
      pauldron.scale.set(1.0, 0.72, 0.95);
      rider.add(pauldron);
    }

    // Two-Layer Draped Flowing Crimson Cavalry Cloak (never a stiff board!)
    this.capeUpper = new THREE.Group();
    this.capeUpper.position.set(0, 0.52, -0.1);
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.032), crimsonMat);
    c1.position.set(0, -0.12, -0.05);
    c1.rotation.x = 0.28;
    this.capeUpper.add(c1);
    this.capeLower = new THREE.Group();
    this.capeLower.position.set(0, -0.25, -0.1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.028), crimsonMat);
    c2.position.set(0, -0.15, -0.06);
    c2.rotation.x = 0.36;
    this.capeLower.add(c2);
    this.capeUpper.add(this.capeLower);
    rider.add(this.capeUpper);

    // Rider Head + Sallet Steel Helmet + Angled Visor Brim + Brass Crest & Crimson Plume!
    const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.112, 10, 8), skinMat);
    rHead.position.set(0, 0.67, 0.02);
    rider.add(rHead);
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
      steelMat
    );
    helmDome.position.set(0, 0.69, 0.02);
    rider.add(helmDome);
    const helmBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.028, 10), steelMat);
    helmBrim.position.set(0, 0.71, 0.02);
    helmBrim.rotation.x = 0.14;
    rider.add(helmBrim);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.06, 0.2), goldMat);
    crest.position.set(0, 0.81, 0.01);
    rider.add(crest);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.24, 7), crimsonMat);
    plume.rotation.x = -Math.PI * 0.68;
    plume.position.set(0, 0.82, -0.12);
    rider.add(plume);
    this.plume = plume;

    // LEFT ARM + Gauntlet gripping real leather reins!
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.26, 7), armorMat);
    lUpper.position.set(-0.2, 0.39, 0.09);
    lUpper.rotation.x = -0.85;
    lUpper.rotation.z = -0.18;
    rider.add(lUpper);
    const lGauntlet = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), leatherMat);
    lGauntlet.position.set(-0.14, 0.3, 0.23);
    rider.add(lGauntlet);

    // Real Leather Reins connecting rider's LEFT gauntlet straight to horse's bridle bit!
    for (const side of [-1, 1]) {
      const rein = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 5), leatherMat);
      rein.position.set(side * 0.09 - 0.03, 0.35, 0.44);
      rein.rotation.x = Math.PI / 2 - 0.24;
      rein.rotation.z = side * 0.14;
      rider.add(rein);
    }

    // RIGHT ARM + Gauntlet firmly holding Cavalry Lance!
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.26, 7), armorMat);
    rUpper.position.set(0.21, 0.41, 0.09);
    rUpper.rotation.x = -0.78;
    rUpper.rotation.z = 0.12;
    rider.add(rUpper);
    const rGauntlet = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), leatherMat);
    rGauntlet.position.set(0.24, 0.35, 0.22);
    rider.add(rGauntlet);

    // Cavalry Lance with Brass Vamplate Handguard, Leaf Spearhead & 3-Segment Rippling Pennant!
    const lanceGrp = new THREE.Group();
    lanceGrp.position.set(0.24, 0.35, 0.22);
    lanceGrp.rotation.x = -0.18;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.025, 1.88, 6), mats.darkTimber);
    shaft.position.y = 0.56;
    lanceGrp.add(shaft);
    const vamplate = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.12, 8), goldMat);
    vamplate.position.y = 0.06;
    lanceGrp.add(vamplate);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 4), steelMat);
    tip.position.y = 1.56;
    lanceGrp.add(tip);

    // 3-segment waving crimson pennant attached cleanly below spearhead!
    let prevParent: THREE.Object3D = lanceGrp;
    for (let si = 0; si < 3; si++) {
      const segPivot = new THREE.Group();
      if (si === 0) segPivot.position.set(0, 1.28, -0.02);
      else segPivot.position.set(0, 0, -0.18);
      const segH = si === 2 ? 0.12 : si === 1 ? 0.19 : 0.24;
      const segMesh = new THREE.Mesh(new THREE.BoxGeometry(0.02, segH, 0.19), crimsonMat);
      segMesh.position.set(0, 0, -0.09);
      segPivot.add(segMesh);
      prevParent.add(segPivot);
      this.flagSegs.push(segPivot);
      prevParent = segPivot;
    }
    rider.add(lanceGrp);

    // Grounded Saddle Pommel Brass Lantern on Iron Bracket Hook (ZERO floating diamonds!)
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.16), mats.iron);
    hook.position.set(-0.22, 0.2, 0.2);
    this.barrel.add(hook);
    this.lanternPivot = new THREE.Group();
    this.lanternPivot.position.set(-0.22, 0.2, 0.27);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.055, 6), goldMat);
    lCap.position.y = -0.06;
    this.lanternPivot.add(lCap);
    const lGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.11, 6), glowMat);
    lGlass.position.y = -0.13;
    this.lanternPivot.add(lGlass);
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.03, 6), goldMat);
    lBase.position.y = -0.195;
    this.lanternPivot.add(lBase);
    this.barrel.add(this.lanternPivot);

    this.barrel.add(rider);
    this.group.add(this.barrel);

    // --- 4. ANATOMICAL 4-LEGGED WAR-HORSE RIG (Rounded Joints, Knee Spheres & Grounded Hooves!) ---
    const legSpecs: Array<[number, number, number]> = [
      [-0.145, 0.34, 0], // Front-left
      [0.145, 0.34, Math.PI], // Front-right
      [-0.148, -0.36, Math.PI], // Back-left
      [0.148, -0.36, 0] // Back-right
    ];
    for (let li = 0; li < legSpecs.length; li++) {
      const [lx, lz, phaseOffset] = legSpecs[li];
      const upper = new THREE.Group();
      upper.position.set(lx, 0.88, lz);
      const shoulder = new THREE.Mesh(
        new THREE.SphereGeometry(li >= 2 ? 0.105 : 0.092, 8, 7),
        coatMat
      );
      upper.add(shoulder);
      const thigh = new THREE.Mesh(
        new THREE.CylinderGeometry(li >= 2 ? 0.08 : 0.068, 0.05, 0.42, 8),
        coatMat
      );
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      upper.add(thigh);

      const lower = new THREE.Group();
      lower.position.y = -0.42;
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), coatMat);
      lower.add(knee);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.38, 7), coatMat);
      shin.position.y = -0.19;
      lower.add(shin);
      const fetlock = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), maneMat);
      fetlock.position.y = -0.38;
      lower.add(fetlock);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.058, 0.085, 8), hoofMat);
      hoof.position.set(0, -0.42, 0.015);
      lower.add(hoof);

      upper.add(lower);
      this.group.add(upper);
      this.legs.push({ upper, lower, phaseOffset });
    }

    // Clicking or hovering anywhere on the horse/rider selects that real citizen NPC!
    this.group.traverse((ch) => {
      ch.userData = { pickType: 'army_rider', citizenId: this.citizenId, armyCampId: this.campId };
    });
  }

  getWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(this.group.position);
  }

  update(dt: number, elapsed: number, visible: boolean, nightFactor = 0.2): void {
    this.group.visible = visible;
    if (!visible) return;

    const speed = this.patrolRadius > 35 ? 3.5 : 3.1;
    const step = speed * dt;
    this.angle += (step / this.patrolRadius) * this.direction;
    const x = Math.cos(this.angle) * this.patrolRadius;
    const z = Math.sin(this.angle) * this.patrolRadius;
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    const tangentX = -Math.sin(this.angle) * this.direction;
    const tangentZ = Math.cos(this.angle) * this.direction;
    this.group.rotation.y = Math.atan2(tangentX, tangentZ);

    // Distance-synced diagonal 4-beat trot + subtle barrel pitch & sway!
    this.stridePhase += step * 2.8;
    const bob = Math.abs(Math.sin(this.stridePhase));
    this.barrel.position.y = 0.98 + bob * 0.045;
    this.barrel.rotation.x = Math.sin(this.stridePhase * 2) * 0.025;
    this.neck.rotation.x = 0.04 + Math.sin(this.stridePhase * 2) * 0.055;
    this.tail.rotation.z = Math.sin(this.stridePhase * 0.5) * 0.14;
    this.tailTip.rotation.z = Math.sin(this.stridePhase * 0.5 - 0.6) * 0.18;

    // Flowing cloak, plume, pennant & pommel lantern sway!
    this.capeUpper.rotation.x = 0.12 + bob * 0.12;
    this.capeLower.rotation.x = 0.18 + Math.sin(elapsed * 6.5 + this.patrolIndex) * 0.14;
    this.plume.rotation.z = Math.sin(elapsed * 7.2 + this.patrolIndex) * 0.12;
    for (let si = 0; si < this.flagSegs.length; si++) {
      this.flagSegs[si].rotation.y = Math.sin(elapsed * 6.4 - si * 0.85 + this.patrolIndex) * (0.18 + si * 0.08);
    }
    this.lanternPivot.rotation.x = Math.sin(this.stridePhase) * 0.14;
    this.lanternPivot.rotation.z = Math.cos(this.stridePhase * 0.5) * 0.08;
    this.lanternGlowMat.opacity = Math.max(0.0, nightFactor * 0.28 - 0.02);

    for (let i = 0; i < this.legs.length; i++) {
      const l = this.legs[i];
      const lp = this.stridePhase + l.phaseOffset;
      l.upper.rotation.x = Math.sin(lp) * 0.42;
      const lift = Math.max(0, Math.cos(lp));
      l.lower.rotation.x = i >= 2 ? -lift * 0.34 : lift * 0.48;
    }
  }
}
