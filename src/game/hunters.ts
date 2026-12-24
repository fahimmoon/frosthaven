import * as THREE from 'three';
import {
  HunterLodgeData,
  HunterUpgradeKey,
  HunterUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

function createWorkshopWindow(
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
 * Richly Crafted 3D Hunter's Lodge & Meat Extraction Workshop with:
 * - Distinct pine-slate lodge exterior (caribou antler crest, outdoor game rack, stretched hide frame, chopping stump)
 * - Automatic zoom-triggered roof cutaway revealing the full hollow workshop interior
 * - 5 individually upgradeable systems (Gear, Butcher Table, Smokehouse Storage, Hearth, Exterior) with upgrade pop animations
 * - Floating clickable 3D brass upgrade chevrons inside the open room
 * - Boiling cauldron steam, smokehouse wisps, dancing fireplace flames & dynamic unlimited meat crate stacks
 * - Strict plot envelope (|x| <= 3.70, z in [-2.75, +3.75]) — zero overlap with roads or houses!
 */
export class HunterLodgeActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly meatStackGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private flames: THREE.Mesh[] = [];
  private steamPuffs: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  private grindWheel: THREE.Object3D | null = null;
  private butcherCleaver: THREE.Object3D | null = null;
  private scaleBeam: THREE.Object3D | null = null;
  private workSpinFactor = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: HunterUpgradeState;
  private popTimers: Record<HunterUpgradeKey, number> = {
    butcher: 1,
    storage: 1,
    gear: 1,
    hearth: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<HunterUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      HunterUpgradeKey,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        ringMat: THREE.MeshBasicMaterial;
        baseY: number;
      }
    >
  > = {};

  private lastVisualMeatTier = -1;
  private chimneyLocalPos = new THREE.Vector3(2.15, 5.45, -1.35);
  private roofOpenFactor = 0;

  constructor(data: HunterLodgeData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.6, data.z);

    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe0a3,
      emissive: 0xf29a38,
      emissiveIntensity: 1.9,
      roughness: 0.25
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.meatStackGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xffb268,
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

    // Fitted rectangular selection outline strictly hugging plot bounds
    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.2, 0.08, 6.2)),
      new THREE.LineBasicMaterial({
        color: 0xd99848,
        transparent: true,
        opacity: 0.92
      })
    );
    selLines.position.set(0, 0.08, 0.35);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
    this.rebuildMeatVisuals(data.storedMeat);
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

  private clearGroup(g: THREE.Group): void {
    g.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
      }
    });
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private buildUpgradeBeacons(): void {
    const anchors: Record<HunterUpgradeKey, [number, number, number]> = {
      butcher: [-1.55, 2.25, -0.45],
      storage: [-1.75, 2.08, 1.18],
      gear: [0.25, 2.35, -1.72],
      hearth: [2.15, 2.32, -1.35],
      exterior: [0.25, 2.55, 2.65]
    };

    const keys: HunterUpgradeKey[] = ['butcher', 'storage', 'gear', 'hearth', 'exterior'];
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
        ch.userData = { pickType: 'hunter_beacon', lodgeId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private rebuildShellAndRoof(u: HunterUpgradeState): void {
    this.clearGroup(this.shellGroup);
    this.clearGroup(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const m = this.mats;
    const shopSignAccent = new THREE.MeshStandardMaterial({
      color: 0xc25438,
      emissive: 0x6e2412,
      emissiveIntensity: 0.45,
      roughness: 0.42
    });
    const shopTileFloor = new THREE.MeshStandardMaterial({
      color: 0xdce2e8,
      roughness: 0.46,
      metalness: 0.08
    });

    const rDarkClad = this.cloneRoofMat(m.darkCladding);
    const rSlate = this.cloneRoofMat(m.roofSlate);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(m.iron);
    const rBrass = this.cloneRoofMat(m.brass);
    const rSolar = this.cloneRoofMat(m.solarPanel);
    const rWindow = this.cloneRoofMat(this.windowMat);
    const rLedWarm = this.cloneRoofMat(m.ledWarm);

    const bodyW = 6.2;
    const bodyH = 2.25;
    const bodyD = 4.6;
    const wallT = 0.2;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.25;

    // 1. Architectural concrete plinth & clean terrazzo shop floor
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.34, floorY, bodyD + 0.34),
      m.concrete
    );
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floorBoard = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - wallT * 1.4, 0.05, bodyD - wallT * 1.4),
      shopTileFloor
    );
    floorBoard.position.set(0, floorY + 0.025, 0);
    floorBoard.receiveShadow = true;
    this.shellGroup.add(floorBoard);

    // 2. Modern Dark-Slate Composite Storefront Walls + Warm Cedar Accent Siding + White Plaster Interior
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), m.darkCladding);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), m.darkCladding);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, 0);
    leftWall.castShadow = true;
    this.shellGroup.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), m.darkCladding);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, 0);
    rightWall.castShadow = true;
    this.shellGroup.add(rightWall);

    const doorOpenW = 1.24;
    const frontLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(frontLeftW, bodyH, wallT), m.darkCladding);
    frontLeft.position.set(-bodyW / 2 + frontLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    frontLeft.castShadow = true;
    this.shellGroup.add(frontLeft);

    const frontRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const frontRight = new THREE.Mesh(new THREE.BoxGeometry(frontRightW, bodyH, wallT), m.darkCladding);
    frontRight.position.set(bodyW / 2 - frontRightW / 2, wallY, bodyD / 2 - wallT / 2);
    frontRight.castShadow = true;
    this.shellGroup.add(frontRight);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.08, 0.44, wallT), m.darkCladding);
    lintel.position.set(doorX, floorY + bodyH - 0.22, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    // Warm Nordic vertical cedar fascia band & bright white plaster interior wall linings
    const frontCedarBand = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.16, 0.42, 0.06), m.timber);
    frontCedarBand.position.set(0, floorY + bodyH - 0.24, bodyD / 2 + 0.03);
    this.shellGroup.add(frontCedarBand);

    const innerBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - wallT * 2, bodyH - 0.08, 0.03), m.plasterWall);
    innerBack.position.set(0, wallY, -bodyD / 2 + wallT + 0.016);
    this.shellGroup.add(innerBack);
    const innerLeft = new THREE.Mesh(new THREE.BoxGeometry(0.03, bodyH - 0.08, bodyD - wallT * 2), m.plasterWall);
    innerLeft.position.set(-bodyW / 2 + wallT + 0.016, wallY, 0);
    this.shellGroup.add(innerLeft);
    const innerRight = new THREE.Mesh(new THREE.BoxGeometry(0.03, bodyH - 0.08, bodyD - wallT * 2), m.plasterWall);
    innerRight.position.set(bodyW / 2 - wallT - 0.016, wallY, 0);
    this.shellGroup.add(innerRight);

    // Overhead interior warm LED track light bar
    const shopLed = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 1.2, 0.045, 0.06), m.ledWarm);
    shopLed.position.set(0, floorY + bodyH - 0.16, -bodyD / 2 + wallT + 0.05);
    this.shellGroup.add(shopLed);

    // Brushed steel corner pilasters
    for (const cx of [-bodyW / 2, bodyW / 2]) {
      for (const cz of [-bodyD / 2, bodyD / 2]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, bodyH + 0.06, 0.22), m.iron);
        post.position.set(cx, wallY, cz);
        post.castShadow = true;
        this.shellGroup.add(post);
      }
    }

    // Modern Glass-Paneled Shop Entry Door & Wide Panoramic Storefront Display Windows!
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.06, 1.82, 0.24), m.iron);
    doorFrame.position.set(doorX, floorY + 0.91, bodyD / 2 - wallT / 2);
    this.shellGroup.add(doorFrame);

    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW - 0.22, 1.56, 0.14), this.windowMat);
    doorGlass.position.set(doorX, floorY + 0.92, bodyD / 2 - wallT / 2 + 0.03);
    this.shellGroup.add(doorGlass);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.08), m.brass);
    handle.position.set(doorX + 0.36, floorY + 0.9, bodyD / 2 + 0.06);
    this.shellGroup.add(handle);

    const frontWinL = createWorkshopWindow(1.56, 1.28, m.iron, this.windowMat);
    frontWinL.position.set(-1.72, 1.54, bodyD / 2 + 0.03);
    this.shellGroup.add(frontWinL);

    const frontWinR = createWorkshopWindow(1.42, 1.28, m.iron, this.windowMat);
    frontWinR.position.set(2.04, 1.54, bodyD / 2 + 0.03);
    this.shellGroup.add(frontWinR);

    const leftWin = createWorkshopWindow(1.45, 1.12, m.iron, this.windowMat);
    leftWin.rotation.y = -Math.PI / 2;
    leftWin.position.set(-bodyW / 2 - 0.03, 1.58, 0);
    this.shellGroup.add(leftWin);

    // 3. Modern Cantilevered Market Canopy, Illuminated Shop Sign & Concrete Forecourt
    const porchDeck = new THREE.Mesh(
      new THREE.BoxGeometry(u.exterior >= 2 ? 3.2 : 2.65, 0.34, 1.18),
      m.concrete
    );
    porchDeck.position.set(doorX, 0.2, bodyD / 2 + 0.58);
    porchDeck.castShadow = true;
    porchDeck.receiveShadow = true;
    this.shellGroup.add(porchDeck);

    const step = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.15, 0.44), m.concrete);
    step.position.set(doorX, 0.075, bodyD / 2 + 1.28);
    this.shellGroup.add(step);

    const postOffset = u.exterior >= 2 ? 1.42 : 1.18;
    for (const side of [-1, 1]) {
      const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.0, 0.11), m.iron);
      pPost.position.set(doorX + side * postOffset, 1.35, bodyD / 2 + 1.04);
      pPost.castShadow = true;
      this.shellGroup.add(pPost);
    }

    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.14, 1.34), m.darkCladding);
    awning.position.set(doorX, 2.42, bodyD / 2 + 0.66);
    awning.castShadow = true;
    this.shellGroup.add(awning);

    const awningLed = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.04, 0.06), m.ledWarm);
    awningLed.position.set(doorX, 2.34, bodyD / 2 + 1.26);
    this.shellGroup.add(awningLed);

    const awningSnow = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.1, 1.24), m.snowRoof);
    awningSnow.position.set(doorX, 2.52, bodyD / 2 + 0.66);
    this.shellGroup.add(awningSnow);

    // Modern Illuminated Market Signboard mounted cleanly above the awning!
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.44, 0.14), m.darkCladding);
    signBox.position.set(doorX, 2.74, bodyD / 2 + 1.22);
    this.shellGroup.add(signBox);
    const signFace = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.3, 0.05), shopSignAccent);
    signFace.position.set(doorX, 2.74, bodyD / 2 + 1.29);
    this.shellGroup.add(signFace);
    const signBar = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.04), m.ledWarm);
    signBar.position.set(doorX, 2.74, bodyD / 2 + 1.32);
    this.shellGroup.add(signBar);

    // Modern Sidewalk Produce Display Bench & Insulated Cold-Delivery Pod (strictly inside plot!)
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.42), m.timber);
    benchSeat.position.set(-1.95, 0.42, bodyD / 2 + 0.88);
    this.shellGroup.add(benchSeat);
    for (const bx of [-2.4, -1.5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 0.36), m.iron);
      leg.position.set(bx, 0.2, bodyD / 2 + 0.88);
      this.shellGroup.add(leg);
    }

    // Commercial Outdoor Condenser & Cold-Delivery Locker on right wall (|x| <= 3.65)
    const chillerUnit = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.92, 1.24), m.concrete);
    chillerUnit.position.set(bodyW / 2 + 0.26, 0.5, 0.15);
    chillerUnit.castShadow = true;
    this.shellGroup.add(chillerUnit);
    for (const fz of [-0.18, 0.48]) {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), m.darkCladding);
      fan.rotation.z = Math.PI / 2;
      fan.position.set(bodyW / 2 + 0.5, 0.56, fz);
      this.shellGroup.add(fan);
    }

    // Fitted Modern Concrete Courtyard & LED Yard Bollards (strictly inside |x|<=3.7, z in [-2.75, +3.75])
    if (u.exterior >= 2) {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.09, 5.9), m.concrete);
      apron.position.set(0, 0.03, 0.4);
      apron.receiveShadow = true;
      this.shellGroup.add(apron);
      this.addYardLamp(-2.75, bodyD / 2 + 0.92);
    }

    if (u.exterior >= 3) {
      const terrace = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.08, 6.5), m.concrete);
      terrace.position.set(0, 0.02, 0.5);
      terrace.receiveShadow = true;
      this.shellGroup.add(terrace);
      for (const bx of [-3.52, 3.52]) {
        const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.18), m.iron);
        bollard.position.set(bx, 0.26, 3.55);
        this.shellGroup.add(bollard);
        const bLed = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.19), m.ledWarm);
        bLed.position.set(bx, 0.44, 3.55);
        this.shellGroup.add(bLed);
      }
      this.addYardLamp(2.85, bodyD / 2 + 0.92);
    }

    // 4. REMOVABLE MODERN ARCHITECTURAL MONOPITCH SHOP ROOF
    const roofW = bodyW + 0.82;
    const roofD = bodyD + 0.88;
    const monoSlope = -0.15;

    const wedgeH = 0.82;
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-bodyD / 2, 0);
    wedgeShape.lineTo(bodyD / 2, 0);
    wedgeShape.lineTo(bodyD / 2, wedgeH);
    wedgeShape.closePath();
    const wedgeGeom = new THREE.ExtrudeGeometry(wedgeShape, { depth: bodyW - 0.06, bevelEnabled: false });
    wedgeGeom.rotateY(Math.PI / 2);
    wedgeGeom.translate(-(bodyW - 0.06) / 2, floorY + bodyH, 0);
    const wedgeMesh = new THREE.Mesh(wedgeGeom, rDarkClad);
    wedgeMesh.castShadow = true;
    this.roofGroup.add(wedgeMesh);

    const clereWin = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 1.1, 0.34, 0.08), rWindow);
    clereWin.position.set(0, floorY + bodyH + 0.42, bodyD / 2 - 0.04);
    this.roofGroup.add(clereWin);

    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.2, roofD), rSlate);
    roofSlab.position.set(0, floorY + bodyH + 0.5, 0.04);
    roofSlab.rotation.x = monoSlope;
    roofSlab.castShadow = true;
    this.roofGroup.add(roofSlab);

    const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.14, 0.14, roofD - 0.14), rSnow);
    snowSlab.position.set(0, floorY + bodyH + 0.64, 0.04);
    snowSlab.rotation.x = monoSlope;
    this.roofGroup.add(snowSlab);

    const frontFascia = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.06, 0.22, 0.08), rIron);
    frontFascia.position.set(0, floorY + bodyH + 0.9, roofD / 2 + 0.02);
    this.roofGroup.add(frontFascia);

    if (u.exterior >= 2) {
      for (const sx of [-1.5, 0.4]) {
        const sFrame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 1.68), rIron);
        sFrame.position.set(sx, floorY + bodyH + 0.78, 0.08);
        sFrame.rotation.x = monoSlope;
        this.roofGroup.add(sFrame);
        const sCell = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.09, 1.58), rSolar);
        sCell.position.set(sx, floorY + bodyH + 0.79, 0.08);
        sCell.rotation.x = monoSlope;
        this.roofGroup.add(sCell);
      }
      const roofLed = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.3, 0.04, 0.05), rLedWarm);
      roofLed.position.set(0, floorY + bodyH + 0.8, roofD / 2 + 0.06);
      this.roofGroup.add(roofLed);
    }

    if (u.exterior >= 3) {
      // Rooftop Commercial Refrigeration Unit
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.52, 0.92), rIron);
      hvac.position.set(-1.6, floorY + bodyH + 0.98, -0.7);
      this.roofGroup.add(hvac);
      const fanRing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.14, 10), rBrass);
      fanRing.position.set(-1.6, floorY + bodyH + 1.28, -0.7);
      this.roofGroup.add(fanRing);
    }

    // Modern Stainless Kitchen/Shop Exhaust Flue
    const flueH = u.hearth >= 2 ? 2.15 : 1.75;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, flueH, 10), rIron);
    pipe.position.set(2.15, floorY + bodyH + flueH * 0.55, -1.35);
    this.roofGroup.add(pipe);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 10), u.hearth === 3 ? rBrass : rIron);
    cap.position.set(2.15, floorY + bodyH + flueH + 0.12, -1.35);
    this.roofGroup.add(cap);
    this.chimneyLocalPos.set(2.15, floorY + bodyH + flueH + 0.25, -1.35);

    const tagLodge = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'hunter_lodge', lodgeId: this.id };
      });
    };
    tagLodge(this.shellGroup);
    tagLodge(this.roofGroup);
  }

  private addYardLamp(lx: number, lz: number): void {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.4, 0.11), this.mats.iron);
    pole.position.y = 1.2;
    pole.castShadow = true;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.14), this.mats.iron);
    arm.position.set(0.16, 2.38, 0);
    g.add(arm);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.1), this.mats.ledWarm);
    led.position.set(0.18, 2.33, 0);
    g.add(led);
    g.position.set(lx, 0, lz);
    this.shellGroup.add(g);
  }

  private tagStation(group: THREE.Group, key: HunterUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'hunter_item', lodgeId: this.id, upgradeKey: key };
    });
  }

  private rebuildInterior(u: HunterUpgradeState): void {
    this.clearGroup(this.interiorGroup);
    this.stationGroups = {};
    this.flames = [];
    this.steamPuffs = [];
    const floorY = 0.51;
    const m = this.mats;

    const meatMat = new THREE.MeshStandardMaterial({ color: 0xa83830, roughness: 0.65 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.45 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xc2ccd6,
      roughness: 0.24,
      metalness: 0.85
    });
    const caseGlassMat = new THREE.MeshStandardMaterial({
      color: 0xc8ecff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.1,
      metalness: 0.15
    });
    const shelfGoodsColors = [0xc25438, 0x3b6e58, 0xd49e46, 0x385878, 0xe8dfd0];

    // --- AMBIENT MODERN SHOP DECOR (Entry Mat, Potted Plant, Illuminated Price Board, POS Checkout!) ---
    const decor = new THREE.Group();
    const doormat = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.02, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x363e47, roughness: 0.95 })
    );
    doormat.position.set(0.25, floorY + 0.012, 1.76);
    decor.add(doormat);

    // Modern POS Checkout Counter (front-right near entrance: x = +1.95, z = +1.15)
    const posCounter = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.86, 0.62), m.darkCladding);
    posCounter.position.set(1.95, floorY + 0.43, 1.15);
    posCounter.castShadow = true;
    decor.add(posCounter);
    const posTop = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 0.66), m.timber);
    posTop.position.set(1.95, floorY + 0.89, 1.15);
    decor.add(posTop);
    const posStand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), m.iron);
    posStand.position.set(1.85, floorY + 1.0, 1.12);
    decor.add(posStand);
    const posScreen = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.04), m.ledCyan);
    posScreen.position.set(1.85, floorY + 1.14, 1.12);
    posScreen.rotation.x = -0.25;
    decor.add(posScreen);

    // Wall-mounted Illuminated Market Menu & Fresh Prices Board on Right Wall
    const menuFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 1.28), m.darkCladding);
    menuFrame.position.set(2.85, floorY + 1.52, 0.62);
    decor.add(menuFrame);
    for (let li = 0; li < 3; li++) {
      const mLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.06, 0.96),
        li === 0 ? m.ledWarm : wrapMat
      );
      mLine.position.set(2.84, floorY + 1.72 - li * 0.18, 0.62);
      decor.add(mLine);
    }

    // Potted Indoor Plant beside entry door
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.28, 10), wrapMat);
    pot.position.set(1.12, floorY + 0.14, 1.78);
    decor.add(pot);
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({ color: 0x3b7a57, roughness: 0.82 })
    );
    foliage.position.set(1.12, floorY + 0.42, 1.78);
    decor.add(foliage);

    decor.traverse((ch) => {
      ch.userData = { pickType: 'hunter_lodge', lodgeId: this.id };
    });
    this.interiorGroup.add(decor);

    // --- 1. REFRIGERATED GLASS BUTCHER & FRESH DISPLAY COUNTER (x = -1.55, z = -0.45) ---
    const butcher = new THREE.Group();
    butcher.position.set(-1.55, floorY, -0.45);

    const caseW = u.butcher === 1 ? 1.48 : u.butcher === 2 ? 1.85 : 2.15;
    const caseBase = new THREE.Mesh(new THREE.BoxGeometry(caseW, 0.72, 0.92), m.darkCladding);
    caseBase.position.y = 0.36;
    caseBase.castShadow = true;
    butcher.add(caseBase);

    const trayTop = new THREE.Mesh(new THREE.BoxGeometry(caseW - 0.08, 0.06, 0.84), steelMat);
    trayTop.position.y = 0.75;
    butcher.add(trayTop);

    // Display cuts & wrapped gourmet packages on stainless chilled tray
    const cutCount = u.butcher === 1 ? 2 : u.butcher === 2 ? 3 : 4;
    for (let i = 0; i < cutCount; i++) {
      const mx = -caseW * 0.34 + (i / Math.max(1, cutCount - 1)) * (caseW * 0.68);
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.44), wrapMat);
      tray.position.set(mx, 0.8, 0);
      butcher.add(tray);
      const cut = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.28), meatMat);
      cut.position.set(mx, 0.86, 0);
      butcher.add(cut);
    }

    // Transparent Glass Display Sneeze-Guard + Chilled Interior LED Bar!
    const glassFront = new THREE.Mesh(new THREE.BoxGeometry(caseW - 0.06, 0.44, 0.04), caseGlassMat);
    glassFront.position.set(0, 0.98, 0.42);
    butcher.add(glassFront);
    const glassTop = new THREE.Mesh(new THREE.BoxGeometry(caseW - 0.06, 0.04, 0.62), caseGlassMat);
    glassTop.position.set(0, 1.2, 0.14);
    butcher.add(glassTop);
    const caseLed = new THREE.Mesh(new THREE.BoxGeometry(caseW - 0.18, 0.03, 0.04), m.ledWarm);
    caseLed.position.set(0, 1.18, 0.38);
    butcher.add(caseLed);

    // Animated Butcher Cleaver on back stainless prep shelf
    const cleaverPivot = new THREE.Group();
    cleaverPivot.position.set(-0.22, 0.88, -0.34);
    const cHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.2, 6), m.darkTimber);
    cHandle.rotation.z = Math.PI / 2;
    cHandle.position.set(-0.09, 0.08, 0);
    cleaverPivot.add(cHandle);
    const cBlade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.025), steelMat);
    cBlade.position.set(0.09, 0.1, 0);
    cleaverPivot.add(cBlade);
    butcher.add(cleaverPivot);
    this.butcherCleaver = cleaverPivot;

    // Digital / Precision Balance Scale on counter edge
    const scaleGroup = new THREE.Group();
    scaleGroup.position.set(caseW * 0.42, 1.24, 0.12);
    const scaleBeam = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.028, 0.036), steelMat);
    scaleGroup.add(scaleBeam);
    this.scaleBeam = scaleBeam;
    for (const sx of [-0.17, 0.17]) {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.025, 8), m.brass);
      pan.position.set(sx, -0.14, 0);
      scaleBeam.add(pan);
    }
    butcher.add(scaleGroup);

    // Compact Electric Knife Sharpener / Slicer Wheel beside prep counter
    const grindStand = new THREE.Group();
    grindStand.position.set(caseW * 0.56, 0, -0.16);
    const gFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.44), m.darkCladding);
    gFrame.position.y = 0.34;
    grindStand.add(gFrame);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14), steelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.72, 0);
    grindStand.add(wheel);
    this.grindWheel = wheel;
    butcher.add(grindStand);

    this.tagStation(butcher, 'butcher');
    this.interiorGroup.add(butcher);
    this.stationGroups.butcher = butcher;

    // --- 2. COMMERCIAL WALK-IN COLD STORAGE COOLER (front-left x = -1.75, z = +1.18) ---
    const storage = new THREE.Group();
    storage.position.set(-1.75, floorY, 1.18);

    const coldPad = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.08, 1.18), m.concrete);
    coldPad.position.y = 0.04;
    storage.add(coldPad);

    if (u.storage >= 2) {
      // Insulated commercial chiller chests
      for (const bx of [-0.62, -0.08]) {
        const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.56), wrapMat);
        chest.position.set(bx, 0.4, -0.22);
        chest.castShadow = true;
        storage.add(chest);
        const lid = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.58), steelMat);
        lid.position.set(bx, 0.76, -0.22);
        storage.add(lid);
      }
    }

    if (u.storage >= 3) {
      // Brushed-Stainless Commercial Walk-In Cold-Room with Glowing Cyan Temp Readout!
      const cooler = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.62, 0.94), steelMat);
      cooler.position.set(-0.46, 0.85, 0.04);
      cooler.castShadow = true;
      storage.add(cooler);
      const coolerDoor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.38, 0.06), m.concrete);
      coolerDoor.position.set(-0.46, 0.78, 0.51);
      storage.add(coolerDoor);
      const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.06), m.darkCladding);
      handleBar.position.set(-0.22, 0.84, 0.55);
      storage.add(handleBar);
      const tempGauge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.04), m.ledCyan);
      tempGauge.position.set(-0.46, 1.54, 0.52);
      storage.add(tempGauge);
    }
    this.tagStation(storage, 'storage');
    this.interiorGroup.add(storage);
    this.stationGroups.storage = storage;

    // --- 3. MODERN STOCKED GROCERY & PROVISION SHELVING (back wall x = +0.25, z = -1.76) ---
    const gear = new THREE.Group();
    gear.position.set(0.25, floorY, -1.76);

    const unitW = 1.92;
    const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(unitW, 1.62, 0.12), m.darkCladding);
    shelfBack.position.set(0, 0.82, -0.14);
    gear.add(shelfBack);

    const tiers = u.gear === 1 ? [0.46, 0.96] : [0.42, 0.88, 1.34];
    tiers.forEach((ty, tIdx) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(unitW - 0.08, 0.05, 0.38), m.timber);
      board.position.set(0, ty, 0.02);
      gear.add(board);

      const itemCount = u.gear === 1 ? 4 : u.gear === 2 ? 6 : 7;
      for (let i = 0; i < itemCount; i++) {
        const ix = -0.76 + (i / Math.max(1, itemCount - 1)) * 1.52;
        const cMat = new THREE.MeshStandardMaterial({
          color: shelfGoodsColors[(i + tIdx * 2) % shelfGoodsColors.length],
          roughness: 0.55
        });
        const item =
          i % 2 === 0
            ? new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), cMat)
            : new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.2, 8), cMat);
        item.position.set(ix, ty + 0.13, 0.04);
        gear.add(item);
      }
    });

    // Warm LED shelf header strip on top of grocery display
    const shelfLed = new THREE.Mesh(new THREE.BoxGeometry(unitW - 0.2, 0.035, 0.05), m.ledWarm);
    shelfLed.position.set(0, 1.6, 0.18);
    gear.add(shelfLed);

    this.tagStation(gear, 'gear');
    this.interiorGroup.add(gear);
    this.stationGroups.gear = gear;

    // --- 4. MODERN DELI HOT-BAR & ROTISSERIE OVEN (back-right x = +2.15, z = -1.38) ---
    const hearth = new THREE.Group();
    hearth.position.set(2.15, floorY, -1.38);

    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa842,
      emissive: 0xff6214,
      emissiveIntensity: 2.3 + u.hearth * 0.6
    });

    const ovenBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, u.hearth >= 2 ? 1.18 : 0.88, 0.82),
      m.darkCladding
    );
    ovenBase.position.set(0, u.hearth >= 2 ? 0.59 : 0.44, -0.06);
    ovenBase.castShadow = true;
    hearth.add(ovenBase);

    const ovenGlass = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.06), emberMat);
    ovenGlass.position.set(0, 0.66, 0.35);
    hearth.add(ovenGlass);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.88), steelMat);
    hood.position.set(0, 1.56, -0.06);
    hearth.add(hood);

    if (u.hearth >= 2) {
      for (let s = 0; s < 3; s++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.05 + s * 0.014, 6, 6),
          new THREE.MeshBasicMaterial({
            color: 0xf2f7fc,
            transparent: true,
            opacity: 0.4,
            depthWrite: false
          })
        );
        puff.position.set(0, 1.24 + s * 0.14, 0.1);
        hearth.add(puff);
        this.steamPuffs.push({ mesh: puff, baseY: 1.24, phase: s * 0.33 });
      }
    }

    if (u.hearth === 3) {
      const flameGold = new THREE.MeshStandardMaterial({
        color: 0xffe28a,
        emissive: 0xff9426,
        emissiveIntensity: 3.2
      });
      for (const [fx, fh] of [
        [-0.16, 0.22],
        [0.0, 0.28],
        [0.16, 0.2]
      ] as const) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.065, fh, 5), flameGold);
        fl.position.set(fx, 0.62, 0.36);
        hearth.add(fl);
        this.flames.push(fl);
      }
    }

    this.tagStation(hearth, 'hearth');
    this.interiorGroup.add(hearth);
    this.stationGroups.hearth = hearth;
  }

  private rebuildMeatVisuals(storedMeat: number): void {
    const tier = Math.min(9, Math.floor(storedMeat / 5));
    if (tier === this.lastVisualMeatTier) return;
    this.lastVisualMeatTier = tier;
    this.clearGroup(this.meatStackGroup);

    if (storedMeat <= 0) return;
    const crateMat = this.mats.timber;
    const meatMat = new THREE.MeshStandardMaterial({ color: 0xa1342c, roughness: 0.7 });

    const count = Math.max(1, tier);
    for (let i = 0; i < count; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.38), crateMat);
      box.position.set(-1.32 + col * 0.46, 0.74 + row * 0.28, 1.38);
      box.castShadow = true;
      this.meatStackGroup.add(box);

      const meatTop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.3), meatMat);
      meatTop.position.set(-1.32 + col * 0.46, 0.89 + row * 0.28, 1.38);
      this.meatStackGroup.add(meatTop);
    }

    this.meatStackGroup.traverse((ch) => {
      ch.userData = { pickType: 'hunter_item', lodgeId: this.id, upgradeKey: 'storage' };
    });
  }

  update(
    dt: number,
    elapsed: number,
    data: HunterLodgeData,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<HunterUpgradeKey, boolean>
  ): void {
    const keys: HunterUpgradeKey[] = ['butcher', 'storage', 'gear', 'hearth', 'exterior'];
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

    // Upgrade bounce pop animation on newly upgraded workshop stations
    for (const k of keys) {
      if (this.popTimers[k] < 1) {
        this.popTimers[k] = Math.min(1, this.popTimers[k] + dt * 3.4);
        const grp = this.stationGroups[k];
        if (grp) {
          const t = this.popTimers[k];
          grp.scale.setScalar(t < 1 ? 1 + Math.sin(t * Math.PI) * 0.16 : 1);
        }
      }
    }

    this.rebuildMeatVisuals(data.storedMeat);

    const s = THREE.MathUtils.clamp(data.buildProgress, 0.05, 1);
    const eased = 1 - Math.pow(1 - s, 3);
    this.contentGroup.scale.set(1, eased, 1);

    // Automatic Roof Removal on Camera Zoom!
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

    // Floating 3D Upgrade Beacons inside the open workshop!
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
        b.group.scale.setScalar(isAff ? 1.02 : 0.72);
        b.mat.color.setHex(isAff ? 0xffd278 : 0x88adc7);
        b.mat.emissive.setHex(isAff ? 0xf09d42 : 0x3f6582);
        b.mat.opacity = isAff ? 0.92 : 0.46;
        b.ringMat.opacity = isAff ? 0.56 : 0.22;
      }
    }

    // Flames, Cauldron Steam, Smokehouse Wisps & Animated Workshop Equipment (worker-driven inertia!)
    const lodgeActive = data.insideCount > 0;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      lodgeActive ? 1.0 : 0.0,
      1 - Math.exp(-(lodgeActive ? 4.5 : 2.8) * dt)
    );
    if (this.grindWheel) {
      this.grindWheel.rotation.x += dt * 6.8 * this.workSpinFactor;
    }
    if (this.butcherCleaver) {
      this.butcherCleaver.rotation.z =
        this.workSpinFactor > 0.15
          ? Math.max(0, Math.sin(elapsed * 8.4)) * 0.62 * this.workSpinFactor
          : 0.1;
    }
    if (this.scaleBeam) {
      this.scaleBeam.rotation.z =
        Math.sin(elapsed * (lodgeActive ? 2.4 : 0.6)) * (0.025 + this.workSpinFactor * 0.12);
    }
    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.65);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 3.5);
      this.pulseRingMat.opacity = (1 - this.pulseTimer) * 0.7;
    } else {
      this.pulseRing.visible = false;
    }
    if (this.outputPop < 1) {
      this.outputPop = Math.min(1, this.outputPop + dt * 3.2);
      const b = 1 + Math.sin(this.outputPop * Math.PI) * 0.14;
      this.meatStackGroup.scale.set(b, b, b);
    } else if (this.meatStackGroup.scale.x !== 1) {
      this.meatStackGroup.scale.set(1, 1, 1);
    }
    for (let i = 0; i < this.flames.length; i++) {
      const fl = this.flames[i];
      fl.scale.set(1, 0.8 + Math.sin(elapsed * 13 + i * 2) * 0.28, 1);
      fl.rotation.y = elapsed * 2 + i;
    }
    for (const sp of this.steamPuffs) {
      const cyc = (elapsed * 0.6 + sp.phase) % 1;
      sp.mesh.position.y = sp.baseY + cyc * 0.52;
      sp.mesh.scale.setScalar(0.75 + cyc * 0.95);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(cyc * Math.PI) * 0.45;
    }

    const warmthGlow: Record<WarmthBand, number> = {
      warm: 2.1,
      chilly: 1.5,
      cold: 0.8,
      freezing: 0.35
    };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
