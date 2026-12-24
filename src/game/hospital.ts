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
 * 6 neatly aligned modern General Ward beds in the Right Wing (x ∈ [1.35, 3.36], z ∈ [-2.28, +2.18])
 * plus 2 overflow recovery beds so up to 8 patients rest cleanly with zero overlap!
 */
export const HOSPITAL_WARD_BEDS: Array<{ x: number; z: number; rotY: number }> = [
  { x: 2.74, z: -1.72, rotY: -Math.PI / 2 }, // 0: Ward Bed 1 (NE)
  { x: 2.74, z: -0.78, rotY: -Math.PI / 2 }, // 1: Ward Bed 2
  { x: 2.74, z: 0.16, rotY: -Math.PI / 2 }, // 2: Ward Bed 3
  { x: 2.74, z: 1.1, rotY: -Math.PI / 2 }, // 3: Ward Bed 4 (SE)
  { x: 2.74, z: 1.92, rotY: -Math.PI / 2 }, // 4: Ward Bed 5
  { x: 1.62, z: -1.72, rotY: Math.PI / 2 }, // 5: Ward Bed 6 (Inner N)
  { x: 1.62, z: -0.78, rotY: Math.PI / 2 }, // 6: Ward Bed 7 (Inner Mid)
  { x: 1.62, z: 0.16, rotY: Math.PI / 2 } // 7: Ward Bed 8 (Inner S)
];

/**
 * 5 dedicated modern Hospital Doctor Stations across ALL 5 Rooms:
 * 0: Operation Theater (OT), 1: OPD Consultation, 2: Doctor's Office & Lab,
 * 3: Front Reception & Triage Desk, 4: General Ward Rounds!
 */
export const HOSPITAL_DOCTOR_SLOTS: Array<{ x: number; z: number; rotY: number; label: string }> = [
  { x: -1.52, z: -1.24, rotY: -Math.PI / 2, label: 'Performing procedure in Operation Theater' },
  { x: -2.06, z: 1.02, rotY: -Math.PI / 2, label: 'Consulting patient in OPD room' },
  { x: 0.18, z: -1.22, rotY: Math.PI, label: 'Reviewing charts in Doctor Office & Lab' },
  { x: -0.22, z: 0.56, rotY: 0, label: 'Managing Front Desk & ER triage' },
  { x: 2.18, z: -0.28, rotY: Math.PI / 2, label: 'Checking vitals in General Ward' }
];

function createHospitalSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f2234';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#38d8ff';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  // Crisp Red Cross icon on left
  ctx.fillStyle = '#e63946';
  ctx.fillRect(42, 46, 56, 20);
  ctx.fillRect(60, 28, 20, 56);
  // Crisp "CITY HOSPITAL" typography
  ctx.fillStyle = '#f2f7fb';
  ctx.font = '800 50px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CITY HOSPITAL', 118, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createXrayLightboxTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#143047';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#62d2f0';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 120);
  // Two stylized glowing X-ray scan panels
  for (const sx of [64, 192]) {
    ctx.fillStyle = '#0b1824';
    ctx.fillRect(sx - 44, 18, 88, 92);
    ctx.strokeStyle = '#8ee6ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(sx, 62, 22, 32, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let r = -16; r <= 16; r += 8) {
      ctx.beginPath();
      ctx.moveTo(sx - 18, 62 + r);
      ctx.lineTo(sx + 18, 62 + r);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHospitalWindow(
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

function createRedCross(size: number, depth: number, mat: THREE.Material): THREE.Group {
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
 * Next-Level Modern 24/7 Grand City Hospital (7.30 × 5.30 m):
 * - Modern crisp-white & medical-cyan architectural exterior with illuminated "CITY HOSPITAL" sign,
 *   3D Red Cross emergency portico, glass sliding doors, and rooftop Medical Helipad (`H`) + skylight!
 * - 5 Dedicated, Partitioned, Perfectly Aligned Interior Rooms:
 *   1. Operation Theater (OT) — sterile surgical suite, hydraulic OT table, overhead shadowless lamp rig, ECG cart
 *   2. OPD (Outpatient Consultation Room) — consultation desk, exam couch, illuminated X-ray lightbox
 *   3. Doctor's Office & Pharmacy Lab — executive chart desk, spinning centrifuge, medicine vial cabinet
 *   4. Front Reception & Triage Desk — modern L-shaped desk, dual triage screens, red cross emblem, waiting bench
 *   5. General Ward — 4 → 6 → 8 modern electric hospital beds with bedside vital monitors & IV poles!
 * - Zero extra PointLights -> locked 60 FPS!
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
  private readonly medicalCyanMat: THREE.MeshStandardMaterial;
  private readonly redCrossMat: THREE.MeshStandardMaterial;
  private readonly linenMat: THREE.MeshStandardMaterial;
  private readonly blanketTealMat: THREE.MeshStandardMaterial;
  private readonly tealFlaskMat: THREE.MeshStandardMaterial;
  private readonly amberFlaskMat: THREE.MeshStandardMaterial;
  private readonly chromeMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly ecgGreenMat: THREE.MeshStandardMaterial;
  private readonly alertCrossMat: THREE.MeshStandardMaterial;
  private readonly alertRingMat: THREE.MeshBasicMaterial;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private centrifugeRotor: THREE.Object3D | null = null;
  private surgicalLampArm: THREE.Object3D | null = null;
  private monitorNeedle: THREE.Object3D | null = null;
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
    this.worldCenter.set(data.x, y + 1.65, data.z);

    this.ivoryWallMat = new THREE.MeshStandardMaterial({
      color: 0xeef3f7,
      roughness: 0.52,
      metalness: 0.08
    });
    this.medicalCyanMat = new THREE.MeshStandardMaterial({
      color: 0x38c8e8,
      emissive: 0x168db5,
      emissiveIntensity: 1.4,
      roughness: 0.25
    });
    this.redCrossMat = new THREE.MeshStandardMaterial({
      color: 0xe63946,
      emissive: 0xb81d28,
      emissiveIntensity: 1.35,
      roughness: 0.32
    });
    this.linenMat = new THREE.MeshStandardMaterial({ color: 0xf7fafc, roughness: 0.82 });
    this.blanketTealMat = new THREE.MeshStandardMaterial({ color: 0x2c8c99, roughness: 0.78 });
    this.tealFlaskMat = new THREE.MeshStandardMaterial({
      color: 0x52e0c4,
      emissive: 0x1c9984,
      emissiveIntensity: 1.15,
      roughness: 0.2
    });
    this.amberFlaskMat = new THREE.MeshStandardMaterial({
      color: 0xf7b955,
      emissive: 0xb86f1c,
      emissiveIntensity: 0.95,
      roughness: 0.22
    });
    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd8e2ec,
      roughness: 0.2,
      metalness: 0.88
    });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xdff4ff,
      emissive: 0x7ac8e8,
      emissiveIntensity: 1.45,
      roughness: 0.18
    });
    this.ecgGreenMat = new THREE.MeshStandardMaterial({
      color: 0x4ef09a,
      emissive: 0x1db868,
      emissiveIntensity: 2.0
    });
    this.alertCrossMat = new THREE.MeshStandardMaterial({
      color: 0xff5a5a,
      emissive: 0xe02828,
      emissiveIntensity: 1.9,
      roughness: 0.25
    });
    this.alertRingMat = new THREE.MeshBasicMaterial({
      color: 0xff6b6b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.contentGroup.add(this.sickAlertBeacon);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0x5ee6b8,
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
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.55, 0.08, 6.25)),
      new THREE.LineBasicMaterial({ color: 0x38c8e8, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.28);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildSickAlertBeacon();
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

  triggerHealingPulse(): void {
    this.pulseTimer = 0;
  }

  getChimneyWorldPosition(): THREE.Vector3 {
    return new THREE.Vector3(-2.1, 4.15, -1.65).applyMatrix4(this.group.matrixWorld);
  }

  private cloneRoofMat(base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const c = base.clone();
    this.roofMats.push(c);
    return c;
  }

  private buildSickAlertBeacon(): void {
    const g = this.sickAlertBeacon;
    const cross = createRedCross(0.76, 0.14, this.alertCrossMat);
    g.add(cross);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.58, 22), this.alertRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.32;
    g.add(ring);
    g.position.set(0, 5.4, 0);
    g.visible = false;
  }

  private buildUpgradeBeacons(): void {
    const spots: Array<{ key: HospitalUpgradeKey; x: number; y: number; z: number }> = [
      { key: 'surgery', x: -2.1, y: 2.35, z: -1.25 },
      { key: 'apothecary', x: 0.18, y: 2.3, z: -1.52 },
      { key: 'beds', x: 2.28, y: 2.3, z: -0.25 },
      { key: 'hearth', x: -2.25, y: 2.3, z: 1.25 }
    ];
    for (const s of spots) {
      const grp = new THREE.Group();
      grp.position.set(s.x, s.y, s.z);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x7ef0c4,
        emissive: 0x26b084,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.9
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), mat);
      grp.add(gem);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x7ef0c4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.56
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 14), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.12;
      grp.add(ring);
      grp.traverse((ch) => {
        ch.userData = { pickType: 'hospital_beacon', hospitalId: this.id, upgradeKey: s.key };
      });
      this.beaconsGroup.add(grp);
      this.beaconMeshes[s.key] = { group: grp, mat, ringMat, baseY: s.y };
    }
    this.beaconsGroup.visible = false;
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
    const bodyW = 7.3;
    const bodyD = 5.3;
    const bodyH = 2.72;
    const floorY = 0.44;
    const wallT = 0.2;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.18;

    const rDark = this.cloneRoofMat(m.darkCladding);
    const rWhite = this.cloneRoofMat(this.ivoryWallMat);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(m.iron);
    const rSolar = this.cloneRoofMat(m.solarPanel);
    const rRed = this.cloneRoofMat(this.redCrossMat);
    const rCyan = this.cloneRoofMat(this.medicalCyanMat);
    const rWin = this.cloneRoofMat(this.windowMat);

    // 1. Raised Architectural Plinth + Sterile Light Clinical Flooring
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.16, floorY, bodyD + 0.16), m.concrete);
    plinth.position.y = floorY / 2;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - 0.18, 0.08, bodyD - 0.18),
      new THREE.MeshStandardMaterial({ color: 0xe6edf2, roughness: 0.45 })
    );
    floorMesh.position.y = floorY + 0.04;
    floorMesh.receiveShadow = true;
    this.shellGroup.add(floorMesh);

    // 2. Crisp-White Modern Architectural Hospital Walls + Dark Steel Corner Pilasters
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.ivoryWallMat);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);

    for (const side of [-1, 1]) {
      const sWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.ivoryWallMat);
      sWall.position.set(side * (bodyW / 2 - wallT / 2), wallY, 0);
      sWall.castShadow = true;
      this.shellGroup.add(sWall);
    }

    // Front wall split around wide Glass Automatic Sliding Emergency Doors (doorX = +0.18, gap = 1.44 m)
    const fLeftW = doorX - 0.72 + bodyW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.ivoryWallMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    fLeft.castShadow = true;
    this.shellGroup.add(fLeft);

    const fRightW = bodyW / 2 - (doorX + 0.72);
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.ivoryWallMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    fRight.castShadow = true;
    this.shellGroup.add(fRight);

    const fHeader = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.72, wallT), this.ivoryWallMat);
    fHeader.position.set(doorX, floorY + bodyH - 0.36, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fHeader);

    // 4 Thin Exterior Perimeter Medical-Cyan Accent Bars (NEVER blocks open ceiling!)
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
    addTrim(floorY + bodyH - 0.12, 0.16, this.medicalCyanMat);
    addTrim(floorY + bodyH - 0.26, 0.06, this.redCrossMat);

    // Panoramic Hospital Glass Windows
    const winFL = createHospitalWindow(1.95, 1.48, m.iron, this.windowMat);
    winFL.position.set(-2.05, floorY + 1.32, bodyD / 2 + 0.02);
    this.shellGroup.add(winFL);
    const winFR = createHospitalWindow(1.95, 1.48, m.iron, this.windowMat);
    winFR.position.set(2.25, floorY + 1.32, bodyD / 2 + 0.02);
    this.shellGroup.add(winFR);
    for (const side of [-1, 1]) {
      const sWin = createHospitalWindow(2.65, 1.38, m.iron, this.windowMat);
      sWin.rotation.y = Math.PI / 2;
      sWin.position.set(side * (bodyW / 2 + 0.03), floorY + 1.32, 0);
      this.shellGroup.add(sWin);
    }

    // Modern Automatic Glass Sliding Entrance + Emergency Canopy + Illuminated "CITY HOSPITAL" Sign!
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.44, 1.98, 0.22), m.iron);
    doorFrame.position.set(doorX, floorY + 0.99, bodyD / 2 - 0.08);
    this.shellGroup.add(doorFrame);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.84, 0.1), this.windowMat);
    doorGlass.position.set(doorX, floorY + 0.96, bodyD / 2 - 0.08);
    this.shellGroup.add(doorGlass);
    const doorSplit = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.84, 0.14), m.iron);
    doorSplit.position.set(doorX, floorY + 0.96, bodyD / 2 - 0.06);
    this.shellGroup.add(doorSplit);

    const porch = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.36, 1.05), m.concrete);
    porch.position.set(doorX, 0.18, bodyD / 2 + 0.52);
    porch.receiveShadow = true;
    this.shellGroup.add(porch);

    for (const px of [doorX - 1.25, doorX + 1.25]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), m.iron);
      post.position.set(px, floorY + 1.1, bodyD / 2 + 0.96);
      this.shellGroup.add(post);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.18, 1.16), m.darkCladding);
    canopy.position.set(doorX, floorY + 2.22, bodyD / 2 + 0.58);
    canopy.castShadow = true;
    this.shellGroup.add(canopy);

    const signTex = createHospitalSignTexture();
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.28
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.52, 0.08), signMat);
    signBoard.position.set(doorX, floorY + 2.58, bodyD / 2 + 1.12);
    this.shellGroup.add(signBoard);

    // Outdoor Planters & Cyan Medical Bollards
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2c6449, roughness: 0.82 });
    for (const px of [-3.05, -1.65, 2.05, 3.15]) {
      const pBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.42), m.concrete);
      pBox.position.set(px, 0.17, bodyD / 2 + 0.38);
      this.shellGroup.add(pBox);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), bushMat);
      bush.position.set(px, 0.44, bodyD / 2 + 0.38);
      this.shellGroup.add(bush);
    }

    // 3. REMOVABLE MODERN HOSPITAL ROOF + MEDICAL HELIPAD (`H` + RED CROSS) + GLASS SKYLIGHT!
    const roofW = bodyW + 0.52;
    const roofD = bodyD + 0.52;
    const roofY = floorY + bodyH + 0.14;

    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.26, roofD), rWhite);
    roofSlab.position.set(0, roofY, 0);
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    this.roofGroup.add(roofSlab);

    const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.24, 0.1, roofD - 0.24), rSnow);
    snowRoof.position.set(0, roofY + 0.16, 0);
    this.roofGroup.add(snowRoof);

    // Modern Rooftop Medical Helipad (Right Deck: glowing Red/White circle + crisp "H" + 4 corner strobes!)
    const heliRing = new THREE.Mesh(new THREE.RingGeometry(1.14, 1.32, 28), rRed);
    heliRing.rotation.x = -Math.PI / 2;
    heliRing.position.set(1.65, roofY + 0.23, 0.05);
    this.roofGroup.add(heliRing);
    for (const hx of [-0.36, 0.36]) {
      const hLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 1.02), rWhite);
      hLeg.position.set(1.65 + hx, roofY + 0.23, 0.05);
      this.roofGroup.add(hLeg);
    }
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.16), rWhite);
    hBar.position.set(1.65, roofY + 0.23, 0.05);
    this.roofGroup.add(hBar);
    for (const sx of [-1.25, 1.25]) {
      for (const sz of [-1.25, 1.25]) {
        const strobe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.08, 8), rCyan);
        strobe.position.set(1.65 + sx, roofY + 0.25, 0.05 + sz);
        this.roofGroup.add(strobe);
      }
    }

    // Modern Glass Skylight Atrium Monitor over Center Lobby & Doctor's Wing!
    const skyFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.44, 1.55), rDark);
    skyFrame.position.set(-1.45, roofY + 0.42, 0.45);
    skyFrame.castShadow = true;
    this.roofGroup.add(skyFrame);
    const skyGlass = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.32, 1.6), rWin);
    skyGlass.position.set(-1.45, roofY + 0.44, 0.45);
    this.roofGroup.add(skyGlass);
    const roofCross = createRedCross(0.78, 0.1, rRed);
    roofCross.rotation.x = -Math.PI / 2;
    roofCross.position.set(-1.45, roofY + 0.68, 0.45);
    this.roofGroup.add(roofCross);

    // Flush Commercial HVAC & Medical Oxygen Chiller Unit (Back-Left Roof, zero floating pipes!)
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.46, 0.96), rIron);
    hvac.position.set(-2.1, roofY + 0.42, -1.65);
    hvac.castShadow = true;
    this.roofGroup.add(hvac);
    for (const fx of [-0.34, 0.34]) {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), rDark);
      fan.position.set(-2.1 + fx, roofY + 0.68, -1.65);
      this.roofGroup.add(fan);
    }

    if (u.exterior >= 2) {
      for (const sx of [-0.65, 0.25]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.07, 1.32), rSolar);
        panel.position.set(sx, roofY + 0.34, -1.68);
        panel.rotation.x = -0.15;
        this.roofGroup.add(panel);
      }
    }

    const tagObj = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'hospital', hospitalId: this.id };
      });
    };
    tagObj(this.shellGroup);
    tagObj(this.roofGroup);
  }

  /**
   * Builds all 5 Dedicated, Partitioned, Perfectly Aligned Hospital Rooms:
   * 1. Operation Theater (OT / Surgical Suite) — Back-Left
   * 2. OPD (Outpatient Consultation Room) — Front-Left
   * 3. Doctor's Office & Pharmacy / Lab — Back-Center
   * 4. Front Reception & Triage Desk — Front-Center
   * 5. General Ward (4 -> 6 -> 8 electric beds + vital monitors + IV poles) — Right Wing
   */
  private rebuildInterior(u: HospitalUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.centrifugeRotor = null;
    this.surgicalLampArm = null;
    this.monitorNeedle = null;

    const floorY = 0.48;
    const partH = 1.98;
    const m = this.mats;
    const otFloorMat = new THREE.MeshStandardMaterial({ color: 0xc2e4ee, roughness: 0.38 });
    const opdFloorMat = new THREE.MeshStandardMaterial({ color: 0xdbe6ee, roughness: 0.46 });
    const deskWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.32 });
    const glassPartMat = new THREE.MeshStandardMaterial({
      color: 0xbce8ff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.1
    });

    // =========================================================================
    // ROOM 1: OPERATION THEATER / SURGICAL SUITE (Back-Left: x: -3.44..-0.78, z: -2.44..-0.05)
    // =========================================================================
    const otG = new THREE.Group();
    const otFloor = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.025, 2.38), otFloorMat);
    otFloor.position.set(-2.11, floorY + 0.012, -1.24);
    otG.add(otFloor);

    // Partition walls enclosing OT with viewing glass & sliding stainless door + glowing red "IN SURGERY" sign!
    const otWallR = new THREE.Mesh(new THREE.BoxGeometry(0.1, partH, 2.38), this.ivoryWallMat);
    otWallR.position.set(-0.78, floorY + partH / 2, -1.24);
    otG.add(otWallR);
    const otWallFrontL = new THREE.Mesh(new THREE.BoxGeometry(1.52, partH, 0.1), this.ivoryWallMat);
    otWallFrontL.position.set(-2.68, floorY + partH / 2, -0.05);
    otG.add(otWallFrontL);
    const otGlass = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.92, 0.12), glassPartMat);
    otGlass.position.set(-2.68, floorY + 1.32, -0.05);
    otG.add(otGlass);
    // Sliding stainless OT doorway opening at x ∈ [-1.90, -0.84], red "IN SURGERY" indicator above!
    const otSign = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.05), this.redCrossMat);
    otSign.position.set(-1.36, floorY + 1.88, 0.02);
    otG.add(otSign);

    // Hydraulic Modern Operating Table centered in OT
    const otBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.62, 12), this.chromeMat);
    otBase.position.set(-2.18, floorY + 0.31, -1.26);
    otG.add(otBase);
    const otBed = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 1.48), this.blanketTealMat);
    otBed.position.set(-2.18, floorY + 0.68, -1.26);
    otBed.castShadow = true;
    otG.add(otBed);
    const otSheet = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 1.34), this.linenMat);
    otSheet.position.set(-2.18, floorY + 0.76, -1.26);
    otG.add(otSheet);

    // Articulated Overhead Shadowless Surgical Lamp Rig (smoothly animates!)
    const lampPivot = new THREE.Group();
    lampPivot.position.set(-2.18, floorY + 1.86, -1.26);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.35, 8), this.chromeMat);
    lampStem.position.y = 0.16;
    lampPivot.add(lampStem);
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.06), this.chromeMat);
    lampArm.position.set(0.24, 0.02, 0);
    lampPivot.add(lampArm);
    const lampHead = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.1, 14), deskWhiteMat);
    lampHead.position.set(0.0, -0.06, 0);
    lampPivot.add(lampHead);
    const lampGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 14), m.ledWarm);
    lampGlow.position.set(0.0, -0.12, 0);
    lampPivot.add(lampGlow);
    otG.add(lampPivot);
    this.surgicalLampArm = lampPivot;

    // Anesthesia & Vital-Signs ECG Monitor Cart + Stainless Instrument Trolley
    const ecgCart = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 0.44), deskWhiteMat);
    ecgCart.position.set(-2.98, floorY + 0.44, -1.84);
    otG.add(ecgCart);
    const ecgScreen = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.04), m.darkCladding);
    ecgScreen.position.set(-2.98, floorY + 1.04, -1.78);
    ecgScreen.rotation.y = 0.45;
    otG.add(ecgScreen);
    const ecgLine = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.05), this.ecgGreenMat);
    ecgLine.position.set(-2.98, floorY + 1.04, -1.76);
    ecgLine.rotation.y = 0.45;
    otG.add(ecgLine);
    this.monitorNeedle = ecgLine;

    const instTray = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.36), this.chromeMat);
    instTray.position.set(-2.98, floorY + 0.36, -0.82);
    otG.add(instTray);

    this.tagStation(otG, 'surgery');
    this.interiorGroup.add(otG);
    this.stationGroups.surgery = otG;

    // =========================================================================
    // ROOM 2: OPD / OUTPATIENT CONSULTATION ROOM (Front-Left: x: -3.44..-1.18, z: +0.12..+2.44)
    // =========================================================================
    const opdG = new THREE.Group();
    const opdFloor = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.025, 2.32), opdFloorMat);
    opdFloor.position.set(-2.31, floorY + 0.012, 1.28);
    opdG.add(opdFloor);

    // Partition walls enclosing OPD with interior doorway opening into Lobby (x = -1.18, z = +0.58)
    const opdWallR = new THREE.Mesh(new THREE.BoxGeometry(0.1, partH, 1.38), this.ivoryWallMat);
    opdWallR.position.set(-1.18, floorY + partH / 2, 1.72);
    opdG.add(opdWallR);
    const opdGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.86, 1.05), glassPartMat);
    opdGlass.position.set(-1.18, floorY + 1.32, 1.72);
    opdG.add(opdGlass);
    const opdDoor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.72, 0.06), m.timber);
    opdDoor.position.set(-1.48, floorY + 0.86, 0.26);
    opdG.add(opdDoor);
    // Glowing cyan OPD room badge
    const opdBadge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.38), this.medicalCyanMat);
    opdBadge.position.set(-1.12, floorY + 1.72, 1.48);
    opdG.add(opdBadge);

    // OPD Doctor Consultation Desk + Monitor + Swivel Chair + Patient Stool
    const opdDesk = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 1.12), deskWhiteMat);
    opdDesk.position.set(-2.78, floorY + 0.36, 0.92);
    opdDesk.castShadow = true;
    opdG.add(opdDesk);
    const opdMon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.34), this.medicalCyanMat);
    opdMon.position.set(-2.82, floorY + 0.88, 0.86);
    opdG.add(opdMon);
    const opdStool = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.42, 10), this.blanketTealMat);
    opdStool.position.set(-2.12, floorY + 0.21, 0.96);
    opdG.add(opdStool);

    // OPD Patient Examination Couch along front-left wall
    const examBed = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.54, 0.62), this.blanketTealMat);
    examBed.position.set(-2.26, floorY + 0.27, 1.98);
    opdG.add(examBed);
    const examSheet = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.06, 0.56), this.linenMat);
    examSheet.position.set(-2.26, floorY + 0.56, 1.98);
    opdG.add(examSheet);
    const examPillow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.42), this.linenMat);
    examPillow.position.set(-2.78, floorY + 0.62, 1.98);
    opdG.add(examPillow);

    // Illuminated Wall-Mounted X-Ray Lightbox Viewer flush on Left Wall (x = -3.38)!
    const xrayTex = createXrayLightboxTexture();
    const xrayMat = new THREE.MeshStandardMaterial({
      map: xrayTex,
      emissiveMap: xrayTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.2
    });
    const xrayBox = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 1.08), xrayMat);
    xrayBox.position.set(-3.38, floorY + 1.44, 1.02);
    opdG.add(xrayBox);

    this.tagStation(opdG, 'hearth');
    this.interiorGroup.add(opdG);
    this.stationGroups.hearth = opdG;

    // =========================================================================
    // ROOM 3: DOCTOR'S OFFICE & PHARMACY / LAB (Back-Center: x: -0.68..+1.06, z: -2.44..-0.58)
    // =========================================================================
    const docG = new THREE.Group();
    const docWallR = new THREE.Mesh(new THREE.BoxGeometry(0.1, partH, 1.86), this.ivoryWallMat);
    docWallR.position.set(1.06, floorY + partH / 2, -1.51);
    docG.add(docWallR);
    const docWallF = new THREE.Mesh(new THREE.BoxGeometry(0.88, partH, 0.1), this.ivoryWallMat);
    docWallF.position.set(-0.24, floorY + partH / 2, -0.58);
    docG.add(docWallF);

    // Illuminated Pharmacy & Medicine Cabinet along Back Wall stocked with medicine vials!
    const pharmCab = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.48, 0.36), deskWhiteMat);
    pharmCab.position.set(0.18, floorY + 0.74, -2.22);
    docG.add(pharmCab);
    for (let v = 0; v < 6; v++) {
      const vial = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8),
        v % 2 === 0 ? this.tealFlaskMat : this.amberFlaskMat
      );
      vial.position.set(-0.36 + v * 0.21, floorY + 1.18, -2.02);
      docG.add(vial);
    }

    // Executive Doctor's Desk + Dual Medical Chart Monitors + Spinning Lab Centrifuge!
    const docDesk = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.72, 0.56), m.timber);
    docDesk.position.set(0.18, floorY + 0.36, -1.52);
    docDesk.castShadow = true;
    docG.add(docDesk);
    const docMon = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.04), this.medicalCyanMat);
    docMon.position.set(-0.12, floorY + 0.88, -1.62);
    docG.add(docMon);
    // Spinning Lab Centrifuge Rotor on right side of Doctor's Lab Desk!
    const centBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 12), this.chromeMat);
    centBase.position.set(0.46, floorY + 0.79, -1.52);
    docG.add(centBase);
    const rotor = new THREE.Group();
    rotor.position.set(0.46, floorY + 0.88, -1.52);
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.05), this.medicalCyanMat);
    rotor.add(rBar);
    const rBar2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.24), this.tealFlaskMat);
    rotor.add(rBar2);
    docG.add(rotor);
    this.centrifugeRotor = rotor;

    this.tagStation(docG, 'apothecary');
    this.interiorGroup.add(docG);
    this.stationGroups.apothecary = docG;

    // =========================================================================
    // ROOM 4: FRONT RECEPTION & TRIAGE DESK (Front-Center: x: -0.95..+1.05, z: +0.55..+2.35)
    // =========================================================================
    const recG = new THREE.Group();
    const recDesk = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.92, 0.52), deskWhiteMat);
    recDesk.position.set(-0.22, floorY + 0.46, 0.96);
    recDesk.castShadow = true;
    recG.add(recDesk);
    const recTrim = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 0.05), this.medicalCyanMat);
    recTrim.position.set(-0.22, floorY + 0.78, 1.24);
    recG.add(recTrim);
    const recCross = createRedCross(0.32, 0.05, this.redCrossMat);
    recCross.position.set(-0.22, floorY + 0.48, 1.24);
    recG.add(recCross);
    // Dual Triage Computers on Reception Desk
    for (const rx of [-0.54, 0.12]) {
      const mon = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.04), this.medicalCyanMat);
      mon.position.set(rx, floorY + 1.06, 0.96);
      recG.add(mon);
    }
    // Patient Waiting Chairs neatly aligned on the front-right side of the lobby
    for (const wz of [1.45, 1.98]) {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.36), this.blanketTealMat);
      chair.position.set(1.12, floorY + 0.21, wz);
      recG.add(chair);
    }
    this.interiorGroup.add(recG);

    // =========================================================================
    // ROOM 5: GENERAL WARD (Right Wing: 4 -> 6 -> 8 Electric Hospital Beds + Monitors + IV Poles!)
    // =========================================================================
    const wardG = new THREE.Group();
    const bedCount = u.beds === 1 ? 4 : u.beds === 2 ? 6 : 8;
    for (let i = 0; i < bedCount; i++) {
      const b = HOSPITAL_WARD_BEDS[i];
      const bg = new THREE.Group();
      bg.position.set(b.x, floorY, b.z);
      bg.rotation.y = b.rotY;

      // Modern electric hospital bed frame + crisp white mattress + teal blanket + pillow
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 1.06), this.chromeMat);
      frame.position.y = 0.2;
      bg.add(frame);
      const matt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 1.0), this.linenMat);
      matt.position.y = 0.42;
      bg.add(matt);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.62), this.blanketTealMat);
      blanket.position.set(0, 0.46, 0.16);
      bg.add(blanket);
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.22), this.linenMat);
      pillow.position.set(0, 0.5, -0.34);
      bg.add(pillow);
      const headBoard = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.58, 0.06), deskWhiteMat);
      headBoard.position.set(0, 0.48, -0.52);
      bg.add(headBoard);

      // Bedside Vital-Signs Monitor + IV Drip Pole (Lv.2+)
      if (u.beds >= 2) {
        const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.32, 6), this.chromeMat);
        ivPole.position.set(0.36, 0.66, -0.36);
        bg.add(ivPole);
        const ivBag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.04), this.tealFlaskMat);
        ivBag.position.set(0.36, 1.24, -0.36);
        bg.add(ivBag);
      }
      if (u.beds >= 3) {
        const monBox = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.06), m.darkCladding);
        monBox.position.set(-0.36, 0.96, -0.44);
        bg.add(monBox);
        const monScreen = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.07), this.ecgGreenMat);
        monScreen.position.set(-0.36, 0.96, -0.44);
        bg.add(monScreen);
      }

      wardG.add(bg);
    }

    this.tagStation(wardG, 'beds');
    this.interiorGroup.add(wardG);
    this.stationGroups.beds = wardG;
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

    // Smooth doctor-driven surgical lamp, lab centrifuge & ECG heartbeat pulse!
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
      this.surgicalLampArm.rotation.y = Math.sin(elapsed * 1.4) * 0.28 * this.workSpinFactor;
    }
    if (this.monitorNeedle) {
      const pulse = data.patientsInside > 0 ? 1 + Math.abs(Math.sin(elapsed * 5.8)) * 0.75 : 1;
      this.monitorNeedle.scale.set(1, pulse, 1);
    }

    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.55);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 4.2);
      this.pulseRingMat.opacity = (1 - this.pulseTimer) * 0.78;
    } else {
      this.pulseRing.visible = false;
    }

    this.sickAlertBeacon.visible = anySickWaiting && this.roofOpenFactor < 0.45;
    if (this.sickAlertBeacon.visible) {
      this.sickAlertBeacon.rotation.y = elapsed * 1.9;
      this.sickAlertBeacon.position.y = 5.5 + Math.sin(elapsed * 4.0) * 0.16;
      this.alertRingMat.opacity = 0.45 + Math.sin(elapsed * 4.8) * 0.28;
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
        b.mat.color.setHex(isAff ? 0x7ef0c4 : 0x88adc7);
        b.mat.emissive.setHex(isAff ? 0x26b084 : 0x3f6582);
        b.mat.opacity = isAff ? 0.92 : 0.46;
        b.ringMat.opacity = isAff ? 0.56 : 0.22;
      }
    }

    const warmthGlow: Record<WarmthBand, number> = {
      warm: 2.0,
      chilly: 1.45,
      cold: 0.9,
      freezing: 0.45
    };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
