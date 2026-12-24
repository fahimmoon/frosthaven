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
  { x: -1.52, z: 0.32, rotY: 0, kind: 'spar', label: 'Training at tactical simulator' },
  { x: 0.25, z: -0.32, rotY: Math.PI, kind: 'map', label: 'Monitoring city dispatch radar' },
  { x: -1.58, z: -0.95, rotY: Math.PI, kind: 'armory', label: 'Checking tactical gear lockers' },
  { x: 1.18, z: 0.72, rotY: Math.PI / 2, kind: 'bunks', label: 'Filing precinct duty logs' },
  { x: 1.55, z: -0.82, rotY: Math.PI * 0.75, kind: 'hearth', label: 'Break room coffee & briefing' }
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

    this.oliveWallMat = new THREE.MeshStandardMaterial({ color: 0x1e2c40, roughness: 0.48, metalness: 0.35 });
    this.oliveTrimMat = new THREE.MeshStandardMaterial({ color: 0x152030, roughness: 0.5, metalness: 0.45 });
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.45, metalness: 0.48 });
    this.bannerMat = new THREE.MeshStandardMaterial({
      color: 0x2268d6,
      emissive: 0x1044a8,
      emissiveIntensity: 0.85,
      roughness: 0.4,
      side: THREE.DoubleSide
    });
    this.rugMat = new THREE.MeshStandardMaterial({ color: 0x1e3c68, roughness: 0.88 });
    this.steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd4dc, roughness: 0.24, metalness: 0.88 });
    this.copperMat = new THREE.MeshStandardMaterial({ color: 0x3888e8, roughness: 0.3, metalness: 0.65 });
    this.creamMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.72 });
    this.chalkMat = new THREE.MeshStandardMaterial({ color: 0x142030, roughness: 0.4 });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xd8ecff,
      emissive: 0x62a8f5,
      emissiveIntensity: 1.75
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa03b,
      emissive: 0xff5a12,
      emissiveIntensity: 2.5
    });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0x8cc8ff,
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

    // Architectural concrete foundation plinth + grand modern entry steps
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.34, floorY, bodyD + 0.34), m.concrete);
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.56), m.concrete);
    step1.position.set(doorX, 0.09, bodyD / 2 + 0.38);
    this.shellGroup.add(step1);

    const precinctFloorMat = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.45 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.3, 0.05, bodyD - 0.3), precinctFloorMat);
    floor.position.set(0, floorY + 0.025, 0);
    floor.receiveShadow = true;
    this.shellGroup.add(floor);

    // Modern Navy-Slate Precinct Walls + Crisp Architectural Concrete Lower Dado + Police Blue LED Fascia!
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

    const doorOpenW = 1.56;
    const fLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.oliveWallMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fLeft);
    const fRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.oliveWallMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fRight);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.14, 0.44, wallT + 0.04), m.iron);
    lintel.position.set(doorX, floorY + bodyH - 0.22, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    // Glowing Police Blue LED architectural fascia bar across the entire front facade + overhead interior LED bar!
    const policeBlueLed = new THREE.MeshStandardMaterial({
      color: 0x66b8ff,
      emissive: 0x1d72f2,
      emissiveIntensity: 2.3,
      roughness: 0.2
    });
    const frontBlueStrip = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.16, 0.08, 0.06), policeBlueLed);
    frontBlueStrip.position.set(0, floorY + bodyH - 0.12, bodyD / 2 + 0.04);
    this.shellGroup.add(frontBlueStrip);

    const interiorLed = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 1.2, 0.045, 0.06), m.ledCyan);
    interiorLed.position.set(0, floorY + bodyH - 0.16, -bodyD / 2 + wallT + 0.05);
    this.shellGroup.add(interiorLed);

    // Brushed-steel architectural corner pilasters & bright plaster interior walls
    for (const cx of [-bodyW / 2 + 0.08, bodyW / 2 - 0.08]) {
      for (const cz of [-bodyD / 2 + 0.08, bodyD / 2 - 0.08]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, bodyH + 0.06, 0.24), m.iron);
        post.position.set(cx, wallY, cz);
        this.shellGroup.add(post);
      }
    }
    const wainBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.44, 0.72, 0.06), m.concrete);
    wainBack.position.set(0, floorY + 0.38, -bodyD / 2 + wallT + 0.03);
    this.shellGroup.add(wainBack);
    const wainLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, bodyD - 0.44), m.concrete);
    wainLeft.position.set(-bodyW / 2 + wallT + 0.03, floorY + 0.38, 0);
    this.shellGroup.add(wainLeft);
    const wainRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, bodyD - 0.44), m.concrete);
    wainRight.position.set(bodyW / 2 - wallT - 0.03, floorY + 0.38, 0);
    this.shellGroup.add(wainRight);

    // Modern Cantilevered Police Precinct Entrance Canopy + Illuminated Police Blue Beacon Bar!
    for (const gx of [doorX - 0.96, doorX + 0.96]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.02, 0.16), m.iron);
      pillar.position.set(gx, floorY + 1.0, bodyD / 2 + 0.56);
      this.shellGroup.add(pillar);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.14, 0.92), m.darkCladding);
    canopy.position.set(doorX, floorY + 2.04, bodyD / 2 + 0.44);
    this.shellGroup.add(canopy);
    const policeSign = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.34, 0.1), policeBlueLed);
    policeSign.position.set(doorX, floorY + 2.26, bodyD / 2 + 0.88);
    this.shellGroup.add(policeSign);
    // Silver Police Shield emblem centered on the illuminated sign
    const shield = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.steelMat);
    shield.scale.set(0.9, 1.15, 0.35);
    shield.position.set(doorX, floorY + 2.26, bodyD / 2 + 0.96);
    this.shellGroup.add(shield);

    // Panoramic Precinct Windows
    const winL = createCampWindow(1.32, 1.12, m.iron, this.windowMat);
    winL.position.set(-1.85, 1.56, bodyD / 2 + 0.03);
    this.shellGroup.add(winL);
    const winR = createCampWindow(1.24, 1.12, m.iron, this.windowMat);
    winR.position.set(2.15, 1.56, bodyD / 2 + 0.03);
    this.shellGroup.add(winR);

    // Modern Security Steel Bollards with Blue LED Caps (replacing medieval wooden palisade stakes!)
    for (const bx of [-3.2, -2.55, 2.55, 3.2]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.85, 10), m.iron);
      bollard.position.set(bx, 0.425, bodyD / 2 + 0.68);
      bollard.castShadow = true;
      this.shellGroup.add(bollard);
      const ledCap = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.1, 10), policeBlueLed);
      ledCap.position.set(bx, 0.82, bodyD / 2 + 0.68);
      this.shellGroup.add(ledCap);
    }

    // Two Clean Concrete Patrol Duty Pads outside the Precinct entrance!
    for (const gp of [ARMY_CAMP_GUARD_POSTS[0], ARMY_CAMP_GUARD_POSTS[1]]) {
      const matSlab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.54), m.concrete);
      matSlab.position.set(gp.x, 0.03, gp.z);
      this.shellGroup.add(matSlab);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.06), policeBlueLed);
      trim.position.set(gp.x, 0.035, gp.z + 0.2);
      this.shellGroup.add(trim);
    }

    // Modern Electric Cruiser Charging Pedestal (replacing medieval horse hitching rail & trough!)
    const chargerGroup = new THREE.Group();
    chargerGroup.position.set(2.55, 0, bodyD / 2 + 0.42);
    const chargerBody = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.12, 0.26), m.darkCladding);
    chargerBody.position.y = 0.56;
    chargerBody.castShadow = true;
    chargerGroup.add(chargerBody);
    const chargerScreen = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.04), m.ledCyan);
    chargerScreen.position.set(0, 0.82, 0.14);
    chargerGroup.add(chargerScreen);
    this.shellGroup.add(chargerGroup);

    // Police Civic Flagpole(s) with fluttering Police Blue Flag!
    const flagCount = u.exterior === 3 ? 2 : 1;
    const flagXs = flagCount === 2 ? [-2.0, 2.05] : [-2.0];
    for (const fx of flagXs) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 3.85, 8), this.steelMat);
      pole.position.set(fx, 1.92, bodyD / 2 + 0.72);
      this.shellGroup.add(pole);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), this.steelMat);
      finial.position.set(fx, 3.88, bodyD / 2 + 0.72);
      this.shellGroup.add(finial);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.03), this.bannerMat);
      flag.position.set(fx + (fx < 0 ? 0.48 : -0.48), 3.45, bodyD / 2 + 0.72);
      this.shellGroup.add(flag);
      this.bannerFlags.push(flag);
    }

    // Removable Modern Flat Architectural Civic Roof + Rooftop Communications/Radar Tower!
    const roofW = bodyW + 0.68;
    const roofD = bodyD + 0.68;
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.26, roofD), rRoof);
    roofSlab.position.set(0, floorY + bodyH + 0.16, 0);
    roofSlab.castShadow = true;
    this.roofGroup.add(roofSlab);

    const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.18, 0.12, roofD - 0.18), rSnow);
    snowRoof.position.set(0, floorY + bodyH + 0.34, 0);
    this.roofGroup.add(snowRoof);

    // Parapet trim around modern flat precinct roof
    const parapetF = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.04, 0.34, 0.1), rIron);
    parapetF.position.set(0, floorY + bodyH + 0.28, roofD / 2);
    this.roofGroup.add(parapetF);
    void rOlive;

    // Rooftop Communications Control Pod + Sweeping Searchlight!
    const wt = new THREE.Group();
    wt.position.set(-1.75, 4.15, 0.45);
    const towerBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 1.35, 1.18),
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

const PATROL_RADII = [24.8, 40.4, 55.2];

/**
 * Sleek Modern 3D Arctic Police Patrol SUV Cruiser tied directly to a real assigned
 * Police Officer (`citizenId`):
 * - Two-tone Midnight Navy & Crisp White Police SUV chassis with tapered hood,
 *   tinted panoramic cabin windows, brushed-steel front push-bumper & roof rails!
 * - 4 sculpted tires with brushed-alloy rims that spin smoothly synced to road speed!
 * - Glowing white LED headlights, red tail lights, and an animated alternating
 *   flashing Red & Blue LED rooftop emergency lightbar!
 * - Subtle headlight/beacon road-glow pool at night (strictly zero extra PointLights!).
 */
export class ArmyPatrolRiderActor {
  readonly group = new THREE.Group();
  readonly campId: string;
  readonly citizenId: number;
  readonly patrolIndex: number;
  readonly patrolRadius: number;
  private readonly direction: 1 | -1;
  private angle: number;

  private readonly bodyGroup: THREE.Group;
  private readonly wheels: THREE.Object3D[] = [];
  private readonly redBarMat: THREE.MeshStandardMaterial;
  private readonly blueBarMat: THREE.MeshStandardMaterial;
  private readonly roadGlowMat: THREE.MeshBasicMaterial;

  constructor(data: ArmyCampData, citizenId: number, patrolIndex: number, mats: BuildingMaterials) {
    this.campId = data.id;
    this.citizenId = citizenId;
    this.patrolIndex = patrolIndex;
    this.patrolRadius = PATROL_RADII[patrolIndex % PATROL_RADII.length];
    this.direction = patrolIndex % 2 === 0 ? 1 : -1;
    this.angle = data.angle + patrolIndex * Math.PI * 0.68;

    const navyMat = new THREE.MeshStandardMaterial({ color: 0x162438, roughness: 0.34, metalness: 0.52 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.3, metalness: 0.2 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e354d, roughness: 0.14, metalness: 0.65 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd4dc, roughness: 0.25, metalness: 0.88 });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdff2ff,
      emissiveIntensity: 2.8
    });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: 0xd91c1c,
      emissiveIntensity: 2.2
    });
    this.redBarMat = new THREE.MeshStandardMaterial({
      color: 0xff3838,
      emissive: 0xff1e1e,
      emissiveIntensity: 3.2
    });
    this.blueBarMat = new THREE.MeshStandardMaterial({
      color: 0x3b9eff,
      emissive: 0x1c78ff,
      emissiveIntensity: 3.2
    });

    // Subtle ground headlight beam pool for night patrols (zero extra PointLights!)
    this.roadGlowMat = new THREE.MeshBasicMaterial({
      color: 0xc8e4ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const roadGlow = new THREE.Mesh(new THREE.CircleGeometry(1.15, 16), this.roadGlowMat);
    roadGlow.rotation.x = -Math.PI / 2;
    roadGlow.position.set(0, 0.075, 1.35);
    roadGlow.scale.set(0.85, 1.45, 1);
    this.group.add(roadGlow);

    // 1. SUV CHASSIS & TWO-TONE POLICE LIVERY
    this.bodyGroup = new THREE.Group();
    this.bodyGroup.position.y = 0.22;
    this.group.add(this.bodyGroup);

    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 1.98), navyMat);
    lowerBody.position.set(0, 0.26, 0);
    lowerBody.castShadow = true;
    this.bodyGroup.add(lowerBody);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.26, 0.96), whiteMat);
    doorPanel.position.set(0, 0.28, -0.02);
    this.bodyGroup.add(doorPanel);

    const badgeStripe = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.84), this.blueBarMat);
    badgeStripe.position.set(0, 0.26, -0.02);
    this.bodyGroup.add(badgeStripe);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 1.16), glassMat);
    cabin.position.set(0, 0.62, -0.14);
    cabin.castShadow = true;
    this.bodyGroup.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 1.18), whiteMat);
    roof.position.set(0, 0.82, -0.14);
    roof.castShadow = true;
    this.bodyGroup.add(roof);

    // Front brushed-steel push-bumper
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.12), mats.iron);
    bumper.position.set(0, 0.16, 1.02);
    this.bodyGroup.add(bumper);
    for (const px of [-0.26, 0.26]) {
      const pushBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.08), mats.iron);
      pushBar.position.set(px, 0.28, 1.04);
      this.bodyGroup.add(pushBar);
    }

    // Glowing White LED Headlights & Red LED Tail Lights
    for (const hx of [-0.34, 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.05), headlightMat);
      hl.position.set(hx, 0.34, 0.99);
      this.bodyGroup.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.05), taillightMat);
      tl.position.set(hx, 0.34, -0.99);
      this.bodyGroup.add(tl);
    }

    // 2. ROOFTOP EMERGENCY RED/BLUE LED LIGHTBAR
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.16), mats.iron);
    barBase.position.set(0, 0.88, 0.02);
    this.bodyGroup.add(barBase);
    const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.14), this.redBarMat);
    redPod.position.set(-0.18, 0.94, 0.02);
    this.bodyGroup.add(redPod);
    const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.14), this.blueBarMat);
    bluePod.position.set(0.18, 0.94, 0.02);
    this.bodyGroup.add(bluePod);

    // 3. FOUR SPINNING ALL-TERRAIN ARCTIC TIRES WITH ALLOY RIMS
    const wheelCoords: Array<[number, number]> = [
      [-0.49, 0.62],
      [0.49, 0.62],
      [-0.49, -0.62],
      [0.49, -0.62]
    ];
    for (const [wx, wz] of wheelCoords) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.22, wz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 14), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wGroup.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.17, 8), rimMat);
      rim.rotation.z = Math.PI / 2;
      wGroup.add(rim);
      this.group.add(wGroup);
      this.wheels.push(wGroup);
    }

    // Clicking or hovering anywhere on the cruiser selects that real Police Officer NPC!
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

    const speed = this.patrolRadius > 45 ? 4.8 : 4.1;
    const step = speed * dt;
    // Right-Hand Traffic Lane: offset ±0.58m from center dashed line so cruisers NEVER straddle the center!
    // Clockwise (+1) right side is inward (-0.58m); counter-clockwise (-1) right side is outward (+0.58m).
    const laneRadius = this.patrolRadius + (this.direction > 0 ? -0.58 : 0.58);
    this.angle += (step / laneRadius) * this.direction;
    const x = Math.cos(this.angle) * laneRadius;
    const z = Math.sin(this.angle) * laneRadius;
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    const tangentX = -Math.sin(this.angle) * this.direction;
    const tangentZ = Math.cos(this.angle) * this.direction;
    this.group.rotation.y = Math.atan2(tangentX, tangentZ);

    // Subtle suspension hum & road-synced wheel rotation
    this.bodyGroup.position.y = 0.22 + Math.sin(elapsed * 18 + this.patrolIndex) * 0.008;
    for (const w of this.wheels) {
      w.rotation.x += step / 0.22;
    }

    // Alternating Red/Blue emergency LED lightbar flash!
    const flash = Math.sin(elapsed * 11.5 + this.patrolIndex * 1.7) > 0;
    this.redBarMat.emissiveIntensity = flash ? 4.0 : 0.45;
    this.blueBarMat.emissiveIntensity = flash ? 0.45 : 4.0;
    this.roadGlowMat.opacity = Math.max(0.0, nightFactor * 0.34 - 0.02);
  }
}
