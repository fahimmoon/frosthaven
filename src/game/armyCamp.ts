import * as THREE from 'three';
import {
  ArmyCampData,
  ArmyCampUpgradeKey,
  ArmyCampUpgradeState,
  CustomRoadSegment,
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
 * 5 rich indoor work stations inside the Modern Police Precinct HQ!
 * Officers cycle between the Crime Investigation & Interrogation Room, 911 Radar Dispatch,
 * Biometric Tactical Armory, Detective Workstations, and the Forensics & Evidence Lab.
 */
export const ARMY_CAMP_WORK_SLOTS: ArmyCampWorkSlot[] = [
  { x: -2.05, z: 0.92, rotY: 0, kind: 'spar', label: 'Investigating crime & case evidence' },
  { x: 0.25, z: -0.25, rotY: Math.PI, kind: 'map', label: 'Monitoring 911 CCTV & radar' },
  { x: -1.88, z: -1.05, rotY: Math.PI, kind: 'armory', label: 'Inspecting tactical armory vault' },
  { x: 1.42, z: 0.48, rotY: Math.PI / 2, kind: 'bunks', label: 'Filing detective case reports' },
  { x: 1.85, z: -1.05, rotY: Math.PI * 0.75, kind: 'hearth', label: 'Analyzing forensics & evidence lab' }
];

function createEvidenceBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  // Dark cork/slate crime investigation board
  ctx.fillStyle = '#2a333f';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#6c7a89';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 154);
  // Red yarn clue connections
  ctx.strokeStyle = '#e63946';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(46, 52);
  ctx.lineTo(128, 84);
  ctx.lineTo(206, 46);
  ctx.moveTo(128, 84);
  ctx.lineTo(188, 118);
  ctx.moveTo(46, 52);
  ctx.lineTo(74, 118);
  ctx.stroke();
  // Pinned case photos, city map card & yellow evidence notes
  const cards: Array<[number, number, number, number, string]> = [
    [22, 26, 48, 52, '#dbe4ee'],
    [104, 58, 50, 52, '#9ec5e8'],
    [184, 22, 46, 48, '#dbe4ee'],
    [54, 98, 42, 38, '#f4d35e'],
    [164, 98, 48, 38, '#f4d35e']
  ];
  for (const [x, y, w, h, col] of cards) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 6, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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

    const bodyW = 7.2;
    const bodyD = 5.2;
    const bodyH = 2.45;
    const wallT = 0.22;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.25;

    const policeBlueLed = new THREE.MeshStandardMaterial({
      color: 0x66b8ff,
      emissive: 0x1d72f2,
      emissiveIntensity: 2.3,
      roughness: 0.2
    });
    const policeRedLed = new THREE.MeshStandardMaterial({
      color: 0xff4d4d,
      emissive: 0xff1f1f,
      emissiveIntensity: 2.4,
      roughness: 0.2
    });

    // Architectural concrete foundation plinth + wide stepped civic entrance
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.24, floorY, bodyD + 0.24), m.concrete);
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.16, 0.48), m.concrete);
    step1.position.set(doorX, 0.08, bodyD / 2 + 0.42);
    this.shellGroup.add(step1);

    const precinctFloorMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.42 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.3, 0.05, bodyD - 0.3), precinctFloorMat);
    floor.position.set(0, floorY + 0.025, 0);
    floor.receiveShadow = true;
    this.shellGroup.add(floor);

    // Modern Navy-Slate & White-Concrete Architectural Precinct Walls + Bright Plaster Interior Lining!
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

    const doorOpenW = 1.66;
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

    // Architectural White-Concrete Upper Facade Trim & Vertical Brushed-Steel Exterior Louvres!
    const concreteBandFront = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.06, 0.34, 0.08), m.concrete);
    concreteBandFront.position.set(0, floorY + bodyH - 0.16, bodyD / 2 + 0.03);
    this.shellGroup.add(concreteBandFront);

    for (const fx of [-3.15, -2.75, -0.95, 1.45, 2.75, 3.15]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, bodyH - 0.2, 0.14), m.iron);
      fin.position.set(fx, wallY, bodyD / 2 + 0.06);
      this.shellGroup.add(fin);
    }

    // Glowing Police Blue LED architectural fascia bar wrapping front & side facades + bright interior walls!
    const frontBlueStrip = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.12, 0.075, 0.06), policeBlueLed);
    frontBlueStrip.position.set(0, floorY + bodyH - 0.04, bodyD / 2 + 0.06);
    this.shellGroup.add(frontBlueStrip);
    for (const side of [-1, 1]) {
      const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, bodyD - 0.4), policeBlueLed);
      sideStrip.position.set(side * (bodyW / 2 + 0.03), floorY + bodyH - 0.04, 0);
      this.shellGroup.add(sideStrip);
    }

    // Bright clean light-plaster interior wall linings so the inside feels crisp and architectural!
    const innerBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.44, bodyH - 0.1, 0.03), m.plasterWall);
    innerBack.position.set(0, wallY, -bodyD / 2 + wallT + 0.016);
    this.shellGroup.add(innerBack);
    const innerLeft = new THREE.Mesh(new THREE.BoxGeometry(0.03, bodyH - 0.1, bodyD - 0.44), m.plasterWall);
    innerLeft.position.set(-bodyW / 2 + wallT + 0.016, wallY, 0);
    this.shellGroup.add(innerLeft);
    const innerRight = new THREE.Mesh(new THREE.BoxGeometry(0.03, bodyH - 0.1, bodyD - 0.44), m.plasterWall);
    innerRight.position.set(bodyW / 2 - wallT - 0.016, wallY, 0);
    this.shellGroup.add(innerRight);

    // Overhead cool-white/cyan LED interior light bars along back & side walls
    const interiorLed = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 1.2, 0.045, 0.06), m.ledCyan);
    interiorLed.position.set(0, floorY + bodyH - 0.14, -bodyD / 2 + wallT + 0.05);
    this.shellGroup.add(interiorLed);

    // Brushed-steel architectural corner pilasters
    for (const cx of [-bodyW / 2 + 0.08, bodyW / 2 - 0.08]) {
      for (const cz of [-bodyD / 2 + 0.08, bodyD / 2 - 0.08]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, bodyH + 0.08, 0.24), m.iron);
        post.position.set(cx, wallY, cz);
        this.shellGroup.add(post);
      }
    }

    // Sculpted Cantilevered Modern Police HQ Portico Canopy + Illuminated Sign + Red/Blue Corner Beacons!
    for (const gx of [doorX - 1.06, doorX + 1.06]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.15, 0.14), m.iron);
      pillar.position.set(gx, floorY + 1.07, bodyD / 2 + 0.56);
      this.shellGroup.add(pillar);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.16, 0.88), m.darkCladding);
    canopy.position.set(doorX, floorY + 2.18, bodyD / 2 + 0.44);
    this.shellGroup.add(canopy);
    const policeSign = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.36, 0.1), policeBlueLed);
    policeSign.position.set(doorX, floorY + 2.42, bodyD / 2 + 0.84);
    this.shellGroup.add(policeSign);
    // Sculpted metallic Police Star/Shield emblem + Red/Blue portico corner beacons!
    const shield = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), this.steelMat);
    shield.scale.set(0.95, 1.2, 0.35);
    shield.position.set(doorX, floorY + 2.42, bodyD / 2 + 0.92);
    this.shellGroup.add(shield);
    const beaconRed = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.1), policeRedLed);
    beaconRed.position.set(doorX - 1.24, floorY + 2.32, bodyD / 2 + 0.84);
    this.shellGroup.add(beaconRed);
    const beaconBlue = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.1), policeBlueLed);
    beaconBlue.position.set(doorX + 1.24, floorY + 2.32, bodyD / 2 + 0.84);
    this.shellGroup.add(beaconBlue);

    // Panoramic Floor-to-Ceiling Precinct Windows (Front & Sides!)
    const winL = createCampWindow(1.52, 1.28, m.iron, this.windowMat);
    winL.position.set(-1.86, 1.62, bodyD / 2 + 0.03);
    this.shellGroup.add(winL);
    const winR = createCampWindow(1.38, 1.28, m.iron, this.windowMat);
    winR.position.set(2.18, 1.62, bodyD / 2 + 0.03);
    this.shellGroup.add(winR);
    for (const side of [-1, 1]) {
      const sWin = createCampWindow(1.65, 1.18, m.iron, this.windowMat);
      sWin.rotation.y = Math.PI / 2;
      sWin.position.set(side * (bodyW / 2 + 0.03), 1.62, 0);
      this.shellGroup.add(sWin);
    }

    // Modern Security Steel Bollards with Blue LED Caps + Architectural Evergreen Planters (strictly inside z <= +3.65!)
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2c6449, roughness: 0.82 });
    for (const bx of [-3.35, -2.75, 2.75, 3.35]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.82, 10), m.iron);
      bollard.position.set(bx, 0.41, bodyD / 2 + 0.65);
      bollard.castShadow = true;
      this.shellGroup.add(bollard);
      const ledCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.1, 10), policeBlueLed);
      ledCap.position.set(bx, 0.78, bodyD / 2 + 0.65);
      this.shellGroup.add(ledCap);
    }
    for (const px of [-2.05, 2.05]) {
      const pBox = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.32, 0.42), m.concrete);
      pBox.position.set(px, 0.16, bodyD / 2 + 0.56);
      this.shellGroup.add(pBox);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), bushMat);
      bush.position.set(px, 0.44, bodyD / 2 + 0.56);
      this.shellGroup.add(bush);
    }

    // Two Clean Concrete Patrol Duty Pads outside the Precinct entrance!
    for (const gp of [ARMY_CAMP_GUARD_POSTS[0], ARMY_CAMP_GUARD_POSTS[1]]) {
      const matSlab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.52), m.concrete);
      matSlab.position.set(gp.x, 0.03, gp.z);
      this.shellGroup.add(matSlab);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.06), policeBlueLed);
      trim.position.set(gp.x, 0.035, gp.z + 0.2);
      this.shellGroup.add(trim);
    }

    // Modern Electric Patrol Cruiser Charging Pedestal
    const chargerGroup = new THREE.Group();
    chargerGroup.position.set(3.05, 0, bodyD / 2 + 0.32);
    const chargerBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.12, 0.26), m.darkCladding);
    chargerBody.position.y = 0.56;
    chargerBody.castShadow = true;
    chargerGroup.add(chargerBody);
    const chargerScreen = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.04), m.ledCyan);
    chargerScreen.position.set(0, 0.82, 0.14);
    chargerGroup.add(chargerScreen);
    this.shellGroup.add(chargerGroup);

    // Police Civic Flagpole(s) with fluttering Police Blue Flag!
    const flagCount = u.exterior === 3 ? 2 : 1;
    const flagXs = flagCount === 2 ? [-1.55, 2.05] : [-1.55];
    for (const fx of flagXs) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 3.95, 8), this.steelMat);
      pole.position.set(fx, 1.98, bodyD / 2 + 0.72);
      this.shellGroup.add(pole);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), this.steelMat);
      finial.position.set(fx, 3.98, bodyD / 2 + 0.72);
      this.shellGroup.add(finial);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.03), this.bannerMat);
      flag.position.set(fx + (fx < 0 ? 0.48 : -0.48), 3.55, bodyD / 2 + 0.72);
      this.shellGroup.add(flag);
      this.bannerFlags.push(flag);
    }

    // Removable Modern Flat Architectural Civic Roof + Helipad H-Pad + Radar Dome & Comms Array!
    const roofW = bodyW + 0.52;
    const roofD = bodyD + 0.52;
    const roofY = floorY + bodyH + 0.16;
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.26, roofD), rRoof);
    roofSlab.position.set(0, roofY, 0);
    roofSlab.castShadow = true;
    this.roofGroup.add(roofSlab);

    const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.18, 0.1, roofD - 0.18), rSnow);
    snowRoof.position.set(0, roofY + 0.16, 0);
    this.roofGroup.add(snowRoof);

    // Clean Modern Rooftop Solar Panel Array on Right Roof Deck (Helipad removed!)
    const rHeliRing = this.cloneRoofMat(policeBlueLed);
    const rWhite = this.cloneRoofMat(m.plasterWall);
    const rSolar = this.cloneRoofMat(m.solarPanel);
    for (const sx of [0.85, 2.05]) {
      for (const sz of [-1.05, 0.85]) {
        const sPanel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 1.48), rSolar);
        sPanel.position.set(sx, roofY + 0.28, sz);
        sPanel.rotation.x = -0.14;
        this.roofGroup.add(sPanel);
      }
    }

    // Illuminated Modern Police HQ Rooftop Parapet Lightbar (Red / Blue)
    const rPoliceRed = this.cloneRoofMat(policeRedLed);
    const parapetF = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.04, 0.34, 0.1), rIron);
    parapetF.position.set(0, roofY + 0.12, roofD / 2);
    this.roofGroup.add(parapetF);
    const topLightL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.12), rPoliceRed);
    topLightL.position.set(-1.05, roofY + 0.32, roofD / 2 + 0.02);
    this.roofGroup.add(topLightL);
    const topLightR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.12), rHeliRing);
    topLightR.position.set(1.05, roofY + 0.32, roofD / 2 + 0.02);
    this.roofGroup.add(topLightR);
    void rOlive;

    // Modern Glass-Walled Rooftop Air-Control & Radar Penthouse (flat modern roof — NO pointed cones!)
    const wt = new THREE.Group();
    wt.position.set(-1.95, roofY + 0.22, -0.35);
    const pentBase = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.96, 1.46), rRoof);
    pentBase.position.y = 0.48;
    pentBase.castShadow = true;
    wt.add(pentBase);
    // Wrap-around cyan-tinted observation glass band
    const pentGlass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 1.5), this.windowMat);
    pentGlass.position.y = 0.62;
    wt.add(pentGlass);
    // Sleek flat cantilevered modern penthouse roof slab
    const pentCap = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 1.72), rIron);
    pentCap.position.y = 1.03;
    pentCap.castShadow = true;
    wt.add(pentCap);
    // Clean white radome radar dome seated flush on the flat penthouse roof
    const radarDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      rWhite
    );
    radarDome.position.set(-0.22, 1.1, 0);
    wt.add(radarDome);
    // Twin stainless steel comms antenna masts + red aviation beacon
    for (const ax of [0.32, 0.62]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.35, 6), rIron);
      mast.position.set(ax, 1.76, -0.42);
      wt.add(mast);
    }
    const avBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), rPoliceRed);
    avBeacon.position.set(0.62, 2.46, -0.42);
    wt.add(avBeacon);

    const lightPivot = new THREE.Group();
    lightPivot.position.set(0.18, 1.24, 0.55);
    const lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.38), rIron);
    lightPivot.add(lampBox);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8), this.windowMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0, 0.21);
    lightPivot.add(lens);
    if (u.watchtower >= 2) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 6.2, 10, 1, true), this.beamMat);
      cone.rotation.x = -Math.PI / 2 - 0.36;
      cone.position.set(0, -1.05, 2.95);
      lightPivot.add(cone);
    }
    wt.add(lightPivot);
    this.searchlightHead = lightPivot;
    this.roofGroup.add(wt);

    // Flush-Mounted Modern Rooftop HVAC & Climate Control Unit (seated solidly on roof deck — ZERO floating smokestacks!)
    const hvacUnit = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.46, 0.92), u.hearth === 3 ? rIron : rRoof);
    hvacUnit.position.set(-1.95, roofY + 0.42, 1.55);
    hvacUnit.castShadow = true;
    this.roofGroup.add(hvacUnit);
    for (const fx of [-0.28, 0.28]) {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), rIron);
      fan.position.set(-1.95 + fx, roofY + 0.68, 1.55);
      this.roofGroup.add(fan);
    }
    // Keep chimneyLocalPos aligned with the modern HVAC vent
    this.chimneyLocalPos.set(-1.95, roofY + 0.78, 1.55);
    void rBrass;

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
    const gunMetalMat = new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.34, metalness: 0.78 });
    const kevlarMat = new THREE.MeshStandardMaterial({ color: 0x1c2838, roughness: 0.65 });
    const riotGlassMat = new THREE.MeshStandardMaterial({
      color: 0xaad8ff,
      transparent: true,
      opacity: 0.42,
      roughness: 0.12,
      metalness: 0.2
    });
    const policeBlueLed = new THREE.MeshStandardMaterial({
      color: 0x5cb3ff,
      emissive: 0x1d72f2,
      emissiveIntensity: 2.2
    });
    const redBlipMat = new THREE.MeshStandardMaterial({
      color: 0xff4d4d,
      emissive: 0xff1f1f,
      emissiveIntensity: 2.6
    });

    // --- 0. MODERN PRECINCT CORRIDOR STRIPE & MULTI-SCREEN CCTV SURVEILLANCE WALL ---
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.015, 2.75), this.rugMat);
    runner.position.set(0.25, floorY + 0.01, 0.72);
    this.interiorGroup.add(runner);
    const runnerTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 2.75), policeBlueLed);
    runnerTrimL.position.set(-0.31, floorY + 0.012, 0.72);
    this.interiorGroup.add(runnerTrimL);
    const runnerTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 2.75), policeBlueLed);
    runnerTrimR.position.set(0.81, floorY + 0.012, 0.72);
    this.interiorGroup.add(runnerTrimR);

    // Multi-Screen Digital CCTV & 911 Dispatch Wall Monitor flush on expanded Back Wall (z = -2.32)!
    const cctvFrame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.84, 0.06), m.darkCladding);
    cctvFrame.position.set(0.25, floorY + 1.62, -2.32);
    this.interiorGroup.add(cctvFrame);
    for (let sx = -1; sx <= 1; sx++) {
      for (let sy = 0; sy <= 1; sy++) {
        const mon = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 0.3, 0.04),
          (sx + sy) % 2 === 0 ? m.ledCyan : policeBlueLed
        );
        mon.position.set(0.25 + sx * 0.48, floorY + 1.46 + sy * 0.34, -2.28);
        this.interiorGroup.add(mon);
      }
    }

    // Modern Police Crest Plaque flush on expanded Right Wall (x = +3.32)
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.66, 0.56), this.bannerMat);
    plaque.position.set(3.32, floorY + 1.56, 0.55);
    this.interiorGroup.add(plaque);
    const shieldEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), this.steelMat);
    shieldEmblem.scale.set(0.3, 1.1, 0.9);
    shieldEmblem.position.set(3.28, floorY + 1.56, 0.55);
    this.interiorGroup.add(shieldEmblem);

    // --- 1. MODERN TACTICAL ARMORY VAULT (CARBINES, RIOT SHIELDS & KEVLAR VESTS!) ---
    const armory = new THREE.Group();
    armory.position.set(-2.05, floorY, -1.82);

    // Brushed-steel biometric gun locker cabinet
    const lockerBack = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.58, 0.24), m.darkCladding);
    lockerBack.position.set(0, 0.8, -0.2);
    lockerBack.castShadow = true;
    armory.add(lockerBack);
    const lockerLed = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.035, 0.04), m.ledCyan);
    lockerLed.position.set(0, 1.54, -0.07);
    armory.add(lockerLed);

    // Modern Matte-Black Tactical Carbines / Patrol Rifles racked cleanly!
    const rifleCount = u.armory === 1 ? 4 : u.armory === 2 ? 6 : 8;
    for (let i = 0; i < rifleCount; i++) {
      const rx = -0.82 + (i / Math.max(1, rifleCount - 1)) * 1.64;
      const rifle = new THREE.Group();
      rifle.position.set(rx, 0.82, -0.02);
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.07), gunMetalMat);
      rifle.add(receiver);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.44, 6), this.steelMat);
      barrel.position.y = 0.34;
      rifle.add(barrel);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.09), gunMetalMat);
      stock.position.set(0, -0.3, -0.02);
      rifle.add(stock);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.08), gunMetalMat);
      mag.position.set(0, 0.02, 0.06);
      rifle.add(mag);
      const optic = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.09, 0.05), policeBlueLed);
      optic.position.set(0, 0.06, -0.045);
      rifle.add(optic);
      armory.add(rifle);
    }

    // Modern Polycarbonate Police Riot Shields flanking the rifle rack!
    for (const sx of [-0.62, 0.62]) {
      const rShield = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.66, 0.04), riotGlassMat);
      rShield.position.set(sx, 0.72, 0.12);
      armory.add(rShield);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.045), policeBlueLed);
      stripe.position.set(sx, 0.78, 0.125);
      armory.add(stripe);
    }

    // Tactical Pelican Equipment Case + Kevlar Vest Display Stand
    const gearCase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.32, 0.42), gunMetalMat);
    gearCase.position.set(-0.44, 0.16, 0.42);
    armory.add(gearCase);
    const caseLatch = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.04, 0.44), policeBlueLed);
    caseLatch.position.set(-0.44, 0.24, 0.42);
    armory.add(caseLatch);
    if (u.armory >= 2) {
      const vestStand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.46, 6), this.steelMat);
      vestStand.position.set(0.46, 0.23, 0.4);
      armory.add(vestStand);
      const kevlar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), kevlarMat);
      kevlar.position.set(0.46, 0.56, 0.4);
      armory.add(kevlar);
      const vBadge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), this.steelMat);
      vBadge.position.set(0.52, 0.62, 0.48);
      armory.add(vBadge);
    }
    this.tagStation(armory, 'armory');
    this.interiorGroup.add(armory);
    this.stationGroups.armory = armory;

    // --- 2. DIGITAL 911 DISPATCH & HOLOGRAPHIC CITY RADAR TABLE (back-center) ---
    const cmd = new THREE.Group();
    cmd.position.set(0.25, floorY, -1.24);
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.74, 1.04), m.darkCladding);
    tBase.position.y = 0.37;
    cmd.add(tBase);

    const radarGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.46, 0.05, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0x0f2538,
        emissive: 0x104c75,
        emissiveIntensity: 0.95,
        roughness: 0.18
      })
    );
    radarGlass.position.y = 0.76;
    cmd.add(radarGlass);

    // Glowing cyan holographic city ring roads on radar display!
    for (const r of [0.18, 0.32]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.012, r + 0.012, 28), m.ledCyan);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.79, 0);
      cmd.add(ring);
    }
    // Miniature holographic City Center tower in center of radar
    const holoTower = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.18, 8), m.ledCyan);
    holoTower.position.set(0, 0.88, 0);
    cmd.add(holoTower);

    // Live orbiting Red/Blue cruiser radar blips!
    for (let i = 0; i < 3; i++) {
      const pinPivot = new THREE.Group();
      pinPivot.position.set(0, 0.81, 0);
      const blip = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.04, 0.09),
        i % 2 === 0 ? policeBlueLed : redBlipMat
      );
      blip.position.set(i % 2 === 0 ? 0.18 : 0.32, 0.02, 0);
      pinPivot.add(blip);
      cmd.add(pinPivot);
      this.mapPatrolPins.push(pinPivot);
    }

    // Twin Dispatch Computer Monitors mounted on edge of command console
    for (const mx of [-0.46, 0.46]) {
      const mon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.03), m.ledCyan);
      mon.position.set(mx, 0.96, -0.36);
      mon.rotation.x = -0.22;
      cmd.add(mon);
    }
    this.tagStation(cmd, 'armory');
    this.interiorGroup.add(cmd);

    // --- 3. ENCLOSED CRIME INVESTIGATION & INTERROGATION ROOM (front-left: x = -3.38 .. -0.92, z = +0.25 .. +2.38) ---
    const invRoom = new THREE.Group();
    const partH = 1.98;
    const invFloorMat = new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.72 });
    const invFloor = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.025, 2.12), invFloorMat);
    invFloor.position.set(-2.15, floorY + 0.012, 1.32);
    invRoom.add(invFloor);

    // Partition walls enclosing the Investigation Room with One-Way Observation Glass & Interior Door!
    const invBackWall = new THREE.Mesh(new THREE.BoxGeometry(2.48, partH, 0.1), m.plasterWall);
    invBackWall.position.set(-2.15, floorY + partH / 2, 0.26);
    invRoom.add(invBackWall);
    // Right partition facing central hall: lower wall + One-Way Observation Glass Window + open interior doorway!
    const invRightLow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, 1.24), m.plasterWall);
    invRightLow.position.set(-0.92, floorY + 0.46, 1.76);
    invRoom.add(invRightLow);
    const invObsGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 1.18), riotGlassMat);
    invObsGlass.position.set(-0.92, floorY + 1.36, 1.76);
    invRoom.add(invObsGlass);
    const invGlassFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 1.26), m.darkCladding);
    invGlassFrameTop.position.set(-0.92, floorY + 1.88, 1.76);
    invRoom.add(invGlassFrameTop);
    // Open interior wooden door swung inward into the Investigation Room (doorway gap z = +0.34 .. +1.14)
    const invDoor = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.74, 0.06), m.timber);
    invDoor.position.set(-1.26, floorY + 0.87, 0.42);
    invRoom.add(invDoor);
    // Glowing red "REC / INTERROGATION" indicator light outside the doorway!
    const recLight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.34), redBlipMat);
    recLight.position.set(-0.85, floorY + 1.78, 1.45);
    invRoom.add(recLight);

    // Brushed-Steel Interrogation Table + Case Dossier + Audio Recorder + Opposing Detective & Suspect Chairs!
    const intTable = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.68), this.steelMat);
    intTable.position.set(-2.12, floorY + 0.72, 1.44);
    intTable.castShadow = true;
    invRoom.add(intTable);
    const intPed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.7, 0.34), m.darkCladding);
    intPed.position.set(-2.12, floorY + 0.35, 1.44);
    invRoom.add(intPed);
    // Open crime dossier folder + silver voice recorder on table
    const dossier = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.025, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xe6c87a, roughness: 0.82 })
    );
    dossier.position.set(-2.26, floorY + 0.765, 1.42);
    dossier.rotation.y = 0.12;
    invRoom.add(dossier);
    const recorder = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.1), gunMetalMat);
    recorder.position.set(-1.92, floorY + 0.77, 1.46);
    invRoom.add(recorder);
    const recDot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.03), redBlipMat);
    recDot.position.set(-1.92, floorY + 0.795, 1.46);
    invRoom.add(recDot);

    // 2 Opposing Interrogation Chairs (Detective on -Z side, Suspect on +Z side)
    for (const side of [-1, 1]) {
      const ch = new THREE.Group();
      ch.position.set(-2.12, floorY, 1.44 + side * 0.56);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.34), kevlarMat);
      seat.position.y = 0.42;
      ch.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.06), kevlarMat);
      back.position.set(0, 0.64, side * 0.15);
      ch.add(back);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.14, 0.4, 8), m.iron);
      leg.position.y = 0.2;
      ch.add(leg);
      invRoom.add(ch);
    }

    // Wall-Mounted Crime Investigation Evidence & Clue Board (flush on left wall x = -3.34!)
    const boardTex = createEvidenceBoardTexture();
    const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.7 });
    const clueBoard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.86, 1.38), boardMat);
    clueBoard.position.set(-3.34, floorY + 1.34, 1.38);
    invRoom.add(clueBoard);

    // Corner Wall-Mounted CCTV Recording Camera + Overhead Focused Interrogation Lamp Ring
    const camBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.22), gunMetalMat);
    camBox.position.set(-3.24, floorY + 1.82, 0.44);
    camBox.rotation.y = 0.65;
    invRoom.add(camBox);
    const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 8), redBlipMat);
    camLens.rotation.x = Math.PI / 2;
    camLens.position.set(-3.16, floorY + 1.82, 0.52);
    invRoom.add(camLens);

    const lampRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.025, 6, 16),
      m.ledWarm
    );
    lampRing.rotation.x = Math.PI / 2;
    lampRing.position.set(-2.12, floorY + 1.84, 1.44);
    invRoom.add(lampRing);

    this.tagStation(invRoom, 'watchtower');
    this.interiorGroup.add(invRoom);
    this.stationGroups.watchtower = invRoom;

    // --- 4. SPACIOUSLY ARRANGED MODERN POLICE WORKSTATIONS & SWIVEL CHAIRS (right wing) ---
    const bunks = new THREE.Group();
    bunks.position.set(2.25, floorY, 0.62);
    const zoneRug = new THREE.Mesh(
      new THREE.BoxGeometry(1.88, 0.015, 2.38),
      new THREE.MeshStandardMaterial({ color: 0x243142, roughness: 0.85 })
    );
    zoneRug.position.set(-0.08, 0.01, 0);
    bunks.add(zoneRug);

    const deskTopMat = new THREE.MeshStandardMaterial({ color: 0xe2e7ed, roughness: 0.36, metalness: 0.1 });
    const deskPositions = u.barracks === 1 ? [-0.52, 0.58] : [-0.62, 0.58];
    deskPositions.forEach((bz) => {
      // Sleek matte-white & brushed-steel modern police workstation desk with generous aisle clearance!
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.62), deskTopMat);
      desk.position.set(0.08, 0.72, bz);
      desk.castShadow = true;
      bunks.add(desk);
      // Brushed-steel side frame legs + modesty panel
      for (const lx of [-0.52, 0.68]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.54), m.iron);
        leg.position.set(lx, 0.35, bz);
        bunks.add(leg);
      }
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.54, 0.46), m.darkCladding);
      ped.position.set(0.5, 0.28, bz);
      bunks.add(ped);

      // Dual glowing cyan CAD dispatch monitors + sleek keyboard on each desk!
      for (const mx of [-0.14, 0.22]) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), m.iron);
        stand.position.set(mx, 0.81, bz - 0.14);
        bunks.add(stand);
        const mon = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.03), m.ledCyan);
        mon.position.set(mx, 0.92, bz - 0.12);
        mon.rotation.x = -0.16;
        bunks.add(mon);
      }
      const kb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.12), m.darkCladding);
      kb.position.set(0.04, 0.76, bz + 0.1);
      bunks.add(kb);

      // Sculpted Ergonomic Police Swivel Chair neatly tucked on the aisle side!
      const chair = new THREE.Group();
      chair.position.set(-0.68, 0, bz + 0.05);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 8), m.iron);
      base.position.y = 0.04;
      chair.add(base);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), m.iron);
      stem.position.y = 0.22;
      chair.add(stem);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.34), kevlarMat);
      seat.position.y = 0.4;
      chair.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.32), kevlarMat);
      back.position.set(-0.15, 0.62, 0);
      chair.add(back);
      bunks.add(chair);
    });
    this.tagStation(bunks, 'barracks');
    this.interiorGroup.add(bunks);
    this.stationGroups.barracks = bunks;

    // --- 5. FORENSICS & EVIDENCE ANALYSIS LAB + BREAK BAR (back-right) ---
    const hearth = new THREE.Group();
    hearth.position.set(2.38, floorY, -1.78);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.82, 0.78), m.darkCladding);
    counter.position.set(0, 0.41, 0);
    hearth.add(counter);
    const cTop = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.06, 0.82), m.concrete);
    cTop.position.set(0, 0.85, 0);
    hearth.add(cTop);

    // Glowing UV Forensic Evidence Scanner + Optical Lab Microscope!
    const uvPad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.36), policeBlueLed);
    uvPad.position.set(-0.56, 0.9, 0.02);
    hearth.add(uvPad);
    const scopeBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.2), gunMetalMat);
    scopeBase.position.set(-0.08, 0.91, -0.02);
    hearth.add(scopeBase);
    const scopeArm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.32, 8), this.steelMat);
    scopeArm.position.set(-0.08, 1.08, -0.04);
    scopeArm.rotation.x = 0.28;
    hearth.add(scopeArm);

    // Stainless commercial coffee brewer + steaming carafe!
    const brewer = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), this.steelMat);
    brewer.position.set(0.34, 1.09, -0.08);
    hearth.add(brewer);
    const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.04), this.emberMat);
    statusLed.position.set(0.34, 1.18, 0.09);
    hearth.add(statusLed);
    this.emberMesh = statusLed;
    const steam = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xeaf4fa, transparent: true, opacity: 0.38 })
    );
    steam.position.set(0.34, 1.36, 0.05);
    hearth.add(steam);
    this.kettleSteam = steam;

    // Chilled Water Dispenser + Case Filing Cabinet beside lab counter
    const cooler = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.86, 0.32), m.plasterWall);
    cooler.position.set(0.72, 0.43, 0.02);
    hearth.add(cooler);
    const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 10), riotGlassMat);
    jug.position.set(0.72, 1.01, 0.02);
    hearth.add(jug);

    // Tall Steel Evidence & Case Filing Cabinet flush against back-right wall
    const fileCab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.48, 0.46), m.darkCladding);
    fileCab.position.set(-1.18, 0.74, -0.18);
    hearth.add(fileCab);
    for (const fy of [0.36, 0.74, 1.12]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.04), this.steelMat);
      handle.position.set(-1.18, fy, 0.06);
      hearth.add(handle);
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

const PATROL_LANE_OFFSET = 0.66; // Strict Right-Hand Traffic Lane offset from center dashed line!

interface RoadGraphNode {
  x: number;
  z: number;
  neighbors: number[];
}

/**
 * Builds a connected road graph from the player's actual drawn customRoads
 * (merging endpoints within 1.1m and splitting at T-junctions & 4-way X-crossings).
 */
function buildPatrolRoadGraph(roads: CustomRoadSegment[]): RoadGraphNode[] {
  const nodes: RoadGraphNode[] = [];
  const getOrAdd = (x: number, z: number): number => {
    for (let i = 0; i < nodes.length; i++) {
      if (Math.hypot(nodes[i].x - x, nodes[i].z - z) < 1.1) return i;
    }
    const id = nodes.length;
    nodes.push({ x, z, neighbors: [] });
    return id;
  };
  const link = (a: number, b: number) => {
    if (a === b) return;
    if (!nodes[a].neighbors.includes(b)) nodes[a].neighbors.push(b);
    if (!nodes[b].neighbors.includes(a)) nodes[b].neighbors.push(a);
  };

  // Collect split parameters t in [0, 1] along each road segment (endpoints + X-crossings + T-junctions)
  const splits: number[][] = roads.map(() => [0, 1]);
  for (let i = 0; i < roads.length; i++) {
    const a = roads[i];
    const d1x = a.x2 - a.x1;
    const d1z = a.z2 - a.z1;
    const l1Sq = d1x * d1x + d1z * d1z || 1;
    for (let j = i + 1; j < roads.length; j++) {
      const b = roads[j];
      const d2x = b.x2 - b.x1;
      const d2z = b.z2 - b.z1;
      const denom = d1x * d2z - d1z * d2x;
      if (Math.abs(denom) > 0.001) {
        const t = ((b.x1 - a.x1) * d2z - (b.z1 - a.z1) * d2x) / denom;
        const u = ((b.x1 - a.x1) * d1z - (b.z1 - a.z1) * d1x) / denom;
        if (t > 0.03 && t < 0.97 && u > 0.03 && u < 0.97) {
          splits[i].push(t);
          splits[j].push(u);
        }
      }
      // Check T-junctions where an endpoint of road j touches the middle of road i
      for (const [px, pz] of [[b.x1, b.z1], [b.x2, b.z2]]) {
        const t = ((px - a.x1) * d1x + (pz - a.z1) * d1z) / l1Sq;
        if (t > 0.04 && t < 0.96) {
          const cx = a.x1 + t * d1x;
          const cz = a.z1 + t * d1z;
          if (Math.hypot(px - cx, pz - cz) < 1.6) {
            splits[i].push(t);
          }
        }
      }
    }
  }

  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    const ts = splits[i].sort((x, y) => x - y);
    let prevId = -1;
    for (const t of ts) {
      const id = getOrAdd(r.x1 + (r.x2 - r.x1) * t, r.z1 + (r.z2 - r.z1) * t);
      if (prevId !== -1 && prevId !== id) {
        link(prevId, id);
      }
      prevId = id;
    }
  }
  return nodes;
}

/**
 * Sleek Modern 3D Arctic Police Patrol SUV Cruiser tied directly to a real assigned
 * Police Officer (`citizenId`):
 * - Navigates strictly along the player's actual drawn `customRoads` network,
 *   dynamically turning at T-junctions & 4-way intersections and smoothly looping at dead ends!
 * - Always drives strictly in the Right-Hand Traffic Lane (+0.66m right of center dashed line)!
 * - Two-tone Midnight Navy & Crisp White Police SUV with spinning alloy wheels, glowing LED
 *   headlights/taillights, and alternating flashing Red & Blue rooftop emergency lightbar!
 */
export class ArmyPatrolRiderActor {
  readonly group = new THREE.Group();
  readonly campId: string;
  readonly citizenId: number;
  readonly patrolIndex: number;
  readonly patrolRadius: number;

  private readonly campX: number;
  private readonly campZ: number;
  private curNodeIdx = -1;
  private prevNodeIdx = -1;
  private lastRoadSig = '';
  private roadGraph: RoadGraphNode[] = [];
  private waypoints: Array<{ x: number; z: number }> = [];
  private posX = 0;
  private posZ = 0;
  private heading = 0;

  private readonly bodyGroup: THREE.Group;
  private readonly wheels: THREE.Object3D[] = [];
  private readonly redBarMat: THREE.MeshStandardMaterial;
  private readonly blueBarMat: THREE.MeshStandardMaterial;
  private readonly roadGlowMat: THREE.MeshBasicMaterial;

  constructor(data: ArmyCampData, citizenId: number, patrolIndex: number, mats: BuildingMaterials) {
    this.campId = data.id;
    this.citizenId = citizenId;
    this.patrolIndex = patrolIndex;
    this.campX = data.x;
    this.campZ = data.z;
    this.patrolRadius = data.radius;

    // Default standby position right outside Police Station until placed onto player roads
    this.posX = data.x;
    this.posZ = data.z;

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

  private enqueueNextRoadSegment(): void {
    if (this.roadGraph.length < 2 || this.curNodeIdx < 0 || this.curNodeIdx >= this.roadGraph.length) {
      return;
    }
    const cur = this.roadGraph[this.curNodeIdx];
    if (cur.neighbors.length === 0) return;

    // Prefer continuing forward or turning onto an intersecting road; only U-turn at dead-end cul-de-sacs!
    const forwardOptions = cur.neighbors.filter((n) => n !== this.prevNodeIdx);
    const pool = forwardOptions.length > 0 ? forwardOptions : cur.neighbors;
    const nextIdx = pool[Math.floor(Math.random() * pool.length)];
    const next = this.roadGraph[nextIdx];

    const dx = next.x - cur.x;
    const dz = next.z - cur.z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    // Right-Hand Traffic Lane in XZ (Y-up): right perpendicular of (ux, uz) is (-uz, +ux)!
    const rx = -uz * PATROL_LANE_OFFSET;
    const rz = ux * PATROL_LANE_OFFSET;

    // If U-turning at a cul-de-sac, add a smooth rounded hub turn point!
    if (nextIdx === this.prevNodeIdx) {
      this.waypoints.push({ x: cur.x - ux * 0.45 + rx * 0.45, z: cur.z - uz * 0.45 + rz * 0.45 });
    }

    const steps = Math.max(2, Math.ceil(len / 3.0));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      this.waypoints.push({
        x: cur.x + dx * t + rx,
        z: cur.z + dz * t + rz
      });
    }

    this.prevNodeIdx = this.curNodeIdx;
    this.curNodeIdx = nextIdx;
  }

  getWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(this.group.position);
  }

  update(
    dt: number,
    elapsed: number,
    visible: boolean,
    nightFactor = 0.2,
    customRoads: CustomRoadSegment[] = []
  ): void {
    this.group.visible = visible && customRoads.length > 0;
    if (!this.group.visible) return;

    const sig = customRoads.map((r) => r.id).join('|');
    if (sig !== this.lastRoadSig) {
      this.lastRoadSig = sig;
      this.roadGraph = buildPatrolRoadGraph(customRoads);
      if (this.roadGraph.length >= 2) {
        // Snap onto the nearest road node to our current position (or Police HQ on initial spawn)
        const refX = this.curNodeIdx === -1 ? this.campX : this.posX;
        const refZ = this.curNodeIdx === -1 ? this.campZ : this.posZ;
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < this.roadGraph.length; i++) {
          if (this.roadGraph[i].neighbors.length === 0) continue;
          const d = Math.hypot(this.roadGraph[i].x - refX, this.roadGraph[i].z - refZ);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        // Offset multiple patrol cruisers onto different road nodes if available
        const startIdx = (bestIdx + this.patrolIndex) % this.roadGraph.length;
        this.curNodeIdx = this.roadGraph[startIdx].neighbors.length > 0 ? startIdx : bestIdx;
        this.prevNodeIdx = -1;
        this.waypoints = [];
        const startNode = this.roadGraph[this.curNodeIdx];
        const firstNb = this.roadGraph[startNode.neighbors[0]];
        if (firstNb) {
          const dx = firstNb.x - startNode.x;
          const dz = firstNb.z - startNode.z;
          const len = Math.hypot(dx, dz) || 1;
          this.posX = startNode.x + (-dz / len) * PATROL_LANE_OFFSET;
          this.posZ = startNode.z + (dx / len) * PATROL_LANE_OFFSET;
          this.heading = Math.atan2(dx, dz);
        }
        this.enqueueNextRoadSegment();
      }
    }

    if (this.waypoints.length < 2) {
      this.enqueueNextRoadSegment();
    }

    const speed = 4.6;
    const step = speed * dt;
    const target = this.waypoints[0];
    if (target) {
      const dx = target.x - this.posX;
      const dz = target.z - this.posZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= Math.max(0.28, step)) {
        this.posX = target.x;
        this.posZ = target.z;
        this.waypoints.shift();
      } else {
        this.posX += (dx / dist) * step;
        this.posZ += (dz / dist) * step;
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - this.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.heading += diff * Math.min(1, dt * 8.5);
      }
    }

    const y = getTerrainHeight(this.posX, this.posZ) + 0.085;
    this.group.position.set(this.posX, y, this.posZ);
    this.group.rotation.y = this.heading;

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
