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
  private slicerCarriage: THREE.Object3D | null = null;
  private butcherCleaver: THREE.Object3D | null = null;
  private scaleBeam: THREE.Object3D | null = null;
  private rotisserieSpit: THREE.Object3D | null = null;
  private checkoutItems: Array<{ mesh: THREE.Mesh; offset: number }> = [];
  private scannerLedMat: THREE.MeshStandardMaterial | null = null;
  private sealerLedMat: THREE.MeshStandardMaterial | null = null;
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

    const bodyW = 7.1;
    const bodyH = 2.4;
    const bodyD = 5.1;
    const wallT = 0.2;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.25;

    // 1. Architectural concrete plinth, zoned terrazzo shop floor & warm oak shopper boulevard
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.26, floorY, bodyD + 0.26),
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

    // Warm oak recessed central shopper walkway & subtle charcoal service zone border
    const oakAisle = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.014, bodyD - 0.85),
      m.interiorFloor
    );
    oakAisle.position.set(0.25, floorY + 0.056, 0);
    oakAisle.receiveShadow = true;
    this.shellGroup.add(oakAisle);

    const prepZone = new THREE.Mesh(
      new THREE.BoxGeometry(2.25, 0.014, bodyD - 0.9),
      m.concrete
    );
    prepZone.position.set(-2.12, floorY + 0.056, 0);
    prepZone.receiveShadow = true;
    this.shellGroup.add(prepZone);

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

    // 3. Modern Cantilevered Market Canopy, Illuminated Shop Sign & Landscaped Plaza (strictly inside z <= +3.72!)
    const porchDeck = new THREE.Mesh(
      new THREE.BoxGeometry(u.exterior >= 2 ? 3.45 : 2.85, 0.34, 0.92),
      m.concrete
    );
    porchDeck.position.set(doorX, 0.2, bodyD / 2 + 0.46);
    porchDeck.castShadow = true;
    porchDeck.receiveShadow = true;
    this.shellGroup.add(porchDeck);

    const step = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.15, 0.34), m.concrete);
    step.position.set(doorX, 0.075, bodyD / 2 + 1.04);
    this.shellGroup.add(step);

    const postOffset = u.exterior >= 2 ? 1.54 : 1.24;
    for (const side of [-1, 1]) {
      const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.08, 0.11), m.iron);
      pPost.position.set(doorX + side * postOffset, 1.38, bodyD / 2 + 0.86);
      pPost.castShadow = true;
      this.shellGroup.add(pPost);
    }

    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.14, 1.12), m.darkCladding);
    awning.position.set(doorX, 2.52, bodyD / 2 + 0.56);
    awning.castShadow = true;
    this.shellGroup.add(awning);

    const awningLed = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.04, 0.06), m.ledWarm);
    awningLed.position.set(doorX, 2.44, bodyD / 2 + 1.08);
    this.shellGroup.add(awningLed);

    const awningSnow = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 1.04), m.snowRoof);
    awningSnow.position.set(doorX, 2.62, bodyD / 2 + 0.56);
    this.shellGroup.add(awningSnow);

    // Modern Illuminated Market Signboard with Warm & Cyan LED accent strips!
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.46, 0.14), m.darkCladding);
    signBox.position.set(doorX, 2.86, bodyD / 2 + 1.02);
    this.shellGroup.add(signBox);
    const signFace = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.32, 0.05), shopSignAccent);
    signFace.position.set(doorX, 2.86, bodyD / 2 + 1.09);
    this.shellGroup.add(signFace);
    const signBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.04), m.ledWarm);
    signBar.position.set(doorX, 2.9, bodyD / 2 + 1.12);
    this.shellGroup.add(signBar);
    const signSubBar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.035, 0.04), m.ledCyan);
    signSubBar.position.set(doorX, 2.78, bodyD / 2 + 1.12);
    this.shellGroup.add(signSubBar);

    // Modern Landscaped Cedar Planter Boxes with Ornamental Evergreens flanking the entrance!
    const shrubMat = new THREE.MeshStandardMaterial({ color: 0x2f6a4f, roughness: 0.82 });
    for (const px of [-2.45, 2.75]) {
      const pBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 0.48), m.timber);
      pBox.position.set(px, 0.2, bodyD / 2 + 0.62);
      pBox.castShadow = true;
      this.shellGroup.add(pBox);
      for (const ox of [-0.24, 0.24]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), shrubMat);
        bush.position.set(px + ox, 0.48, bodyD / 2 + 0.62);
        this.shellGroup.add(bush);
      }
    }

    // Fitted Modern Concrete Plaza & LED Yard Bollards (strictly inside |x|<=3.7, z in [-2.75, +3.75])
    if (u.exterior >= 2) {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.08, 6.25), m.concrete);
      apron.position.set(0, 0.03, 0.45);
      apron.receiveShadow = true;
      this.shellGroup.add(apron);
      this.addYardLamp(-3.28, bodyD / 2 + 0.78);
    }

    if (u.exterior >= 3) {
      const terrace = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.07, 6.45), m.concrete);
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
      this.addYardLamp(3.28, bodyD / 2 + 0.78);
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
    this.checkoutItems = [];
    this.slicerCarriage = null;
    this.rotisserieSpit = null;
    const floorY = 0.51;
    const m = this.mats;

    const meatMat = new THREE.MeshStandardMaterial({ color: 0xa83830, roughness: 0.65 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.45 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xc2ccd6,
      roughness: 0.24,
      metalness: 0.85
    });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.72 });
    const caseGlassMat = new THREE.MeshStandardMaterial({
      color: 0xc8ecff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.1,
      metalness: 0.15
    });
    this.scannerLedMat = new THREE.MeshStandardMaterial({
      color: 0xff4545,
      emissive: 0xff1e1e,
      emissiveIntensity: 2.6
    });
    this.sealerLedMat = new THREE.MeshStandardMaterial({
      color: 0x7be8ff,
      emissive: 0x22c8f0,
      emissiveIntensity: 2.2
    });
    const shelfGoodsColors = [0xc25438, 0x3b6e58, 0xd49e46, 0x385878, 0xe8dfd0];

    // --- AMBIENT MODERN SUPERMARKET CHECKOUT & SMART DEVICES ---
    const decor = new THREE.Group();
    const doormat = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.02, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x363e47, roughness: 0.95 })
    );
    doormat.position.set(0.25, floorY + 0.012, 1.98);
    decor.add(doormat);

    // Modern Smart Checkout Lane with Moving Conveyor Belt, Dual POS Screens & Red Laser Scanner!
    const posCounter = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.86, 0.72), m.darkCladding);
    posCounter.position.set(2.18, floorY + 0.43, 1.38);
    posCounter.castShadow = true;
    decor.add(posCounter);
    const posTop = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.06, 0.76), m.timber);
    posTop.position.set(2.18, floorY + 0.89, 1.38);
    decor.add(posTop);

    // Moving Black Checkout Conveyor Belt + 3 Sliding Grocery Items!
    const beltTrack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.025, 0.42), beltMat);
    beltTrack.position.set(2.44, floorY + 0.93, 1.38);
    decor.add(beltTrack);
    for (let ci = 0; ci < 3; ci++) {
      const itemMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.14, 0.16),
        new THREE.MeshStandardMaterial({ color: shelfGoodsColors[ci % shelfGoodsColors.length], roughness: 0.5 })
      );
      itemMesh.position.set(2.44, floorY + 1.02, 1.38);
      decor.add(itemMesh);
      this.checkoutItems.push({ mesh: itemMesh, offset: ci / 3 });
    }

    // Barcode Scanner Window with Pulsing Red Laser Beam + Dual Glowing Cyan POS Touchscreens!
    const scannerBed = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.22), this.scannerLedMat);
    scannerBed.position.set(1.88, floorY + 0.93, 1.38);
    decor.add(scannerBed);

    for (const sx of [1.56, 1.82]) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.1), m.iron);
      stand.position.set(sx, floorY + 1.0, 1.18);
      decor.add(stand);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.035), m.ledCyan);
      screen.position.set(sx, floorY + 1.14, 1.18);
      screen.rotation.x = -0.26;
      decor.add(screen);
    }

    // Stacked Metallic Shopping Baskets beside entrance
    for (let bi = 0; bi < 3; bi++) {
      const basket = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.14, 0.28),
        new THREE.MeshStandardMaterial({ color: 0xc25438, roughness: 0.55 })
      );
      basket.position.set(1.16, floorY + 0.08 + bi * 0.12, 1.92);
      decor.add(basket);
    }

    // Wall-mounted Illuminated Digital Market Specials & Live Pricing Screen on Right Wall
    const menuFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.84, 1.56), m.darkCladding);
    menuFrame.position.set(3.32, floorY + 1.56, 0.48);
    decor.add(menuFrame);
    for (let li = 0; li < 4; li++) {
      const mLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.065, 1.24),
        li === 0 ? m.ledCyan : li === 1 ? m.ledWarm : wrapMat
      );
      mLine.position.set(3.31, floorY + 1.8 - li * 0.16, 0.48);
      decor.add(mLine);
    }

    // Potted Indoor Plant beside entry door
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.3, 10), wrapMat);
    pot.position.set(-0.62, floorY + 0.15, 1.98);
    decor.add(pot);
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: 0x3b7a57, roughness: 0.82 })
    );
    foliage.position.set(-0.62, floorY + 0.44, 1.98);
    decor.add(foliage);

    decor.traverse((ch) => {
      ch.userData = { pickType: 'hunter_lodge', lodgeId: this.id };
    });
    this.interiorGroup.add(decor);

    // --- 1. REFRIGERATED GLASS BUTCHER & FRESH MEAT DISPLAY COUNTER (front-left shopper wing: x = -2.1, z = +1.18) ---
    const butcher = new THREE.Group();
    butcher.position.set(-2.1, floorY, 1.18);

    const caseW = u.butcher === 1 ? 1.56 : u.butcher === 2 ? 1.85 : 2.08;
    const caseBase = new THREE.Mesh(new THREE.BoxGeometry(caseW, 0.72, 0.86), m.darkCladding);
    caseBase.position.y = 0.36;
    caseBase.castShadow = true;
    butcher.add(caseBase);

    const trayTop = new THREE.Mesh(new THREE.BoxGeometry(caseW - 0.08, 0.06, 0.78), steelMat);
    trayTop.position.y = 0.75;
    butcher.add(trayTop);

    const cutCount = u.butcher === 1 ? 3 : 4;
    for (let i = 0; i < cutCount; i++) {
      const mx = -caseW * 0.35 + (i / Math.max(1, cutCount - 1)) * (caseW * 0.7);
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.42), wrapMat);
      tray.position.set(mx, 0.8, 0.04);
      butcher.add(tray);
      const cut = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.26), meatMat);
      cut.position.set(mx, 0.86, 0.04);
      butcher.add(cut);
    }

    // Transparent Glass Display Sneeze-Guard + Chilled Interior LED Bar!
    const glassFront = new THREE.Mesh(new THREE.BoxGeometry(caseW - 0.06, 0.46, 0.04), caseGlassMat);
    glassFront.position.set(0, 0.99, -0.4);
    butcher.add(glassFront);
    const glassTop = new THREE.Mesh(new THREE.BoxGeometry(caseW - 0.06, 0.04, 0.56), caseGlassMat);
    glassTop.position.set(0, 1.22, -0.14);
    butcher.add(glassTop);
    const caseLed = new THREE.Mesh(new THREE.BoxGeometry(caseW - 0.18, 0.03, 0.04), m.ledWarm);
    caseLed.position.set(0, 1.2, -0.36);
    butcher.add(caseLed);

    // Animated Butcher Cleaver on rear stainless prep shelf
    const cleaverPivot = new THREE.Group();
    cleaverPivot.position.set(-0.32, 0.88, 0.32);
    const cHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.2, 6), m.darkTimber);
    cHandle.rotation.z = Math.PI / 2;
    cHandle.position.set(-0.09, 0.08, 0);
    cleaverPivot.add(cHandle);
    const cBlade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.025), steelMat);
    cBlade.position.set(0.09, 0.1, 0);
    cleaverPivot.add(cBlade);
    butcher.add(cleaverPivot);
    this.butcherCleaver = cleaverPivot;

    // Precision Countertop Balance Scale
    const scaleGroup = new THREE.Group();
    scaleGroup.position.set(caseW * 0.36, 1.28, -0.06);
    const scaleBeam = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.028, 0.036), steelMat);
    scaleGroup.add(scaleBeam);
    this.scaleBeam = scaleBeam;
    for (const sx of [-0.17, 0.17]) {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.025, 8), m.brass);
      pan.position.set(sx, -0.14, 0);
      scaleBeam.add(pan);
    }
    butcher.add(scaleGroup);

    // Automated Stainless Deli Slicer (Spinning Circular Blade + Reciprocating Meat Carriage!)
    const slicerStand = new THREE.Group();
    slicerStand.position.set(caseW * 0.56, 0, 0.04);
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.72, 0.48), m.darkCladding);
    sBody.position.y = 0.36;
    slicerStand.add(sBody);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 16), steelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.86, 0);
    slicerStand.add(wheel);
    this.grindWheel = wheel;
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), meatMat);
    carriage.position.set(0.1, 0.82, 0);
    slicerStand.add(carriage);
    this.slicerCarriage = carriage;
    const sealerLed = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.04), this.sealerLedMat);
    sealerLed.position.set(0, 0.62, -0.25);
    slicerStand.add(sealerLed);
    butcher.add(slicerStand);

    this.tagStation(butcher, 'butcher');
    this.interiorGroup.add(butcher);
    this.stationGroups.butcher = butcher;

    // --- 2. DEDICATED ENCLOSED WALK-IN COLD-STORAGE MEAT ROOM (back-left: x in [-3.35, -1.25], z in [-2.35, -0.35]) ---
    const storage = new THREE.Group();
    storage.position.set(-2.3, floorY, -1.35);

    // Frosted stainless cold-room floor pad
    const coldFloorMat = new THREE.MeshStandardMaterial({ color: 0xb9d0e0, roughness: 0.38, metalness: 0.28 });
    const coldPad = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.06, 1.98), coldFloorMat);
    coldPad.position.y = 0.03;
    storage.add(coldPad);

    // Insulated White Partition Front Wall (z = +0.98) with Viewing Window + Glowing Cyan Header!
    const partFront = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.88, 0.1), m.plasterWall);
    partFront.position.set(0, 0.94, 0.98);
    partFront.castShadow = true;
    storage.add(partFront);
    const viewWin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.12), caseGlassMat);
    viewWin.position.set(0, 1.24, 0.98);
    storage.add(viewWin);
    const coldHeader = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.12), m.ledCyan);
    coldHeader.position.set(0, 1.76, 0.98);
    storage.add(coldHeader);

    // Insulated Right Partition Wall (x = +1.05) split around an OPEN Sliding Cold-Room Doorway for Staff!
    const partRightBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.88, 0.54), m.plasterWall);
    partRightBack.position.set(1.05, 0.94, -0.72);
    storage.add(partRightBack);
    const partRightFront = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.88, 0.62), m.plasterWall);
    partRightFront.position.set(1.05, 0.94, 0.68);
    storage.add(partRightFront);
    const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.92), steelMat);
    doorLintel.position.set(1.05, 1.69, 0.0);
    storage.add(doorLintel);
    // Sliding stainless door parked slightly open + digital `-2°C` cyan display!
    const slideDoor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.48, 0.64), steelMat);
    slideDoor.position.set(1.11, 0.75, 0.56);
    storage.add(slideDoor);
    const tempGauge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.28), m.ledCyan);
    tempGauge.position.set(1.12, 1.66, 0.0);
    storage.add(tempGauge);

    // Overhead Stainless Chilled Meat Hanging Rail INSIDE the Cold-Storage Room!
    const hangRail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.56, 8), steelMat);
    hangRail.rotation.z = Math.PI / 2;
    hangRail.position.set(-0.08, 1.66, -0.58);
    storage.add(hangRail);
    for (const hx of [-0.55, -0.1, 0.35]) {
      const cut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.42, 8), meatMat);
      cut.position.set(hx, 1.38, -0.58);
      storage.add(cut);
    }

    // Dual-Door Illuminated Glass Upright Beverage / Frozen Fridge mounted cleanly outside the Cold Room!
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.62, 0.58), m.darkCladding);
    fridge.position.set(-0.48, 0.84, 1.38);
    fridge.castShadow = true;
    storage.add(fridge);
    const fridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.32, 0.05), caseGlassMat);
    fridgeGlass.position.set(-0.48, 0.88, 1.68);
    storage.add(fridgeGlass);
    const fridgeLed = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.05), m.ledCyan);
    fridgeLed.position.set(-0.48, 1.54, 1.67);
    storage.add(fridgeLed);
    for (let fi = 0; fi < 3; fi++) {
      const fRow = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.14, 0.3),
        new THREE.MeshStandardMaterial({ color: shelfGoodsColors[(fi + 1) % shelfGoodsColors.length], roughness: 0.45 })
      );
      fRow.position.set(-0.48, 0.44 + fi * 0.36, 1.44);
      storage.add(fRow);
    }

    this.tagStation(storage, 'storage');
    this.interiorGroup.add(storage);
    this.stationGroups.storage = storage;

    // --- 3. MODERN STOCKED GROCERY SHELVING & CENTRAL PRODUCE ISLAND GONDOLA ---
    const gear = new THREE.Group();
    gear.position.set(0.45, floorY, -2.04);

    const unitW = 2.24;
    const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(unitW, 1.68, 0.12), m.darkCladding);
    shelfBack.position.set(0, 0.84, -0.14);
    gear.add(shelfBack);

    const tiers = u.gear === 1 ? [0.46, 0.98] : [0.42, 0.9, 1.38];
    tiers.forEach((ty, tIdx) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(unitW - 0.08, 0.05, 0.4), m.timber);
      board.position.set(0, ty, 0.02);
      gear.add(board);

      const eslRail = new THREE.Mesh(new THREE.BoxGeometry(unitW - 0.16, 0.025, 0.02), m.ledCyan);
      eslRail.position.set(0, ty, 0.225);
      gear.add(eslRail);

      const itemCount = u.gear === 1 ? 5 : 7;
      for (let i = 0; i < itemCount; i++) {
        const ix = -0.88 + (i / Math.max(1, itemCount - 1)) * 1.76;
        const cMat = new THREE.MeshStandardMaterial({
          color: shelfGoodsColors[(i + tIdx * 2) % shelfGoodsColors.length],
          roughness: 0.55
        });
        const item =
          i % 2 === 0
            ? new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), cMat)
            : new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.074, 0.22, 8), cMat);
        item.position.set(ix, ty + 0.13, 0.04);
        gear.add(item);
      }
    });

    const shelfLed = new THREE.Mesh(new THREE.BoxGeometry(unitW - 0.2, 0.035, 0.05), m.ledWarm);
    shelfLed.position.set(0, 1.66, 0.18);
    gear.add(shelfLed);

    // Central Modern Supermarket Island Gondola (with wide walk-around aisles on ALL 4 sides!)
    const island = new THREE.Group();
    island.position.set(-0.08, 0, 1.88);
    const islBase = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.54, 0.82), m.darkCladding);
    islBase.position.y = 0.27;
    islBase.castShadow = true;
    island.add(islBase);
    const islTop = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.86), m.timber);
    islTop.position.y = 0.56;
    island.add(islTop);
    const islLed = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.03, 0.03), m.ledWarm);
    islLed.position.set(0, 0.51, 0.43);
    island.add(islLed);
    for (let bi = 0; bi < 3; bi++) {
      const bin = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.14, 0.52),
        new THREE.MeshStandardMaterial({ color: shelfGoodsColors[bi], roughness: 0.65 })
      );
      bin.position.set(-0.42 + bi * 0.42, 0.66, 0);
      island.add(bin);
    }
    gear.add(island);

    this.tagStation(gear, 'gear');
    this.interiorGroup.add(gear);
    this.stationGroups.gear = gear;

    // --- 4. COMMERCIAL DELI ROTISSERIE OVEN & ESPRESSO BAR (back-right x = +2.48, z = -1.62) ---
    const hearth = new THREE.Group();
    hearth.position.set(2.48, floorY, -1.62);

    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa842,
      emissive: 0xff6214,
      emissiveIntensity: 2.3 + u.hearth * 0.6
    });

    const ovenBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.26, u.hearth >= 2 ? 1.24 : 0.94, 0.84),
      m.darkCladding
    );
    ovenBase.position.set(0, u.hearth >= 2 ? 0.62 : 0.47, -0.06);
    ovenBase.castShadow = true;
    hearth.add(ovenBase);

    const ovenBackGlow = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.42, 0.06), emberMat);
    ovenBackGlow.position.set(0, 0.72, 0.28);
    hearth.add(ovenBackGlow);

    // Animated Spinning Rotisserie Spit visible through the front glass!
    const spitGroup = new THREE.Group();
    spitGroup.position.set(0, 0.72, 0.34);
    const spitRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.82, 8), steelMat);
    spitRod.rotation.z = Math.PI / 2;
    spitGroup.add(spitRod);
    for (const rx of [-0.22, 0.22]) {
      const roast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.1, 0.26, 8),
        new THREE.MeshStandardMaterial({ color: 0xb86634, roughness: 0.48 })
      );
      roast.rotation.z = Math.PI / 2;
      roast.position.x = rx;
      spitGroup.add(roast);
    }
    hearth.add(spitGroup);
    this.rotisserieSpit = spitGroup;

    const ovenGlass = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.44, 0.04), caseGlassMat);
    ovenGlass.position.set(0, 0.72, 0.4);
    hearth.add(ovenGlass);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.24, 0.9), steelMat);
    hood.position.set(0, 1.62, -0.06);
    hearth.add(hood);

    // Commercial Stainless Espresso Machine on adjacent side counter
    const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.34), steelMat);
    espresso.position.set(-0.34, 1.38, 0.06);
    hearth.add(espresso);

    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.05 + s * 0.014, 6, 6),
        new THREE.MeshBasicMaterial({
          color: 0xf2f7fc,
          transparent: true,
          opacity: 0.38,
          depthWrite: false
        })
      );
      puff.position.set(0, 1.3 + s * 0.14, 0.12);
      hearth.add(puff);
      this.steamPuffs.push({ mesh: puff, baseY: 1.3, phase: s * 0.33 });
    }

    if (u.hearth === 3) {
      const flameGold = new THREE.MeshStandardMaterial({
        color: 0xffe28a,
        emissive: 0xff9426,
        emissiveIntensity: 3.2
      });
      for (const [fx, fh] of [
        [-0.18, 0.22],
        [0.0, 0.28],
        [0.18, 0.2]
      ] as const) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.065, fh, 5), flameGold);
        fl.position.set(fx, 0.62, 0.32);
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
      // Stacked neatly INSIDE the Dedicated Enclosed Cold-Storage Meat Room (back-left: x in [-2.95, -1.85], z = -1.65)!
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.36), crateMat);
      box.position.set(-2.82 + col * 0.46, 0.72 + row * 0.26, -1.55);
      box.castShadow = true;
      this.meatStackGroup.add(box);

      const meatTop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.28), meatMat);
      meatTop.position.set(-2.82 + col * 0.46, 0.86 + row * 0.26, -1.55);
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

    // Animated Modern Shop Equipment: Deli Slicer, Reciprocating Carriage, Rotisserie Spit, Checkout Belt & Scanner!
    const lodgeActive = data.insideCount > 0;
    const baseRun = lodgeActive ? 1.0 : 0.32;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      baseRun,
      1 - Math.exp(-(lodgeActive ? 4.5 : 2.8) * dt)
    );
    if (this.grindWheel) {
      this.grindWheel.rotation.x += dt * 7.5 * this.workSpinFactor;
    }
    if (this.slicerCarriage) {
      this.slicerCarriage.position.z = Math.sin(elapsed * 4.2) * 0.16 * this.workSpinFactor;
    }
    if (this.rotisserieSpit) {
      this.rotisserieSpit.rotation.x += dt * (1.6 + this.workSpinFactor * 1.4);
    }
    for (const ci of this.checkoutItems) {
      const prog = (elapsed * (0.22 + this.workSpinFactor * 0.24) + ci.offset) % 1;
      ci.mesh.position.x = 2.86 - prog * 0.84;
    }
    if (this.scannerLedMat) {
      this.scannerLedMat.emissiveIntensity = 1.6 + Math.abs(Math.sin(elapsed * 5.2)) * 2.0;
    }
    if (this.sealerLedMat) {
      this.sealerLedMat.emissiveIntensity = 1.4 + Math.sin(elapsed * 3.6) * 0.9;
    }
    if (this.butcherCleaver) {
      this.butcherCleaver.rotation.z =
        this.workSpinFactor > 0.4
          ? Math.max(0, Math.sin(elapsed * 8.4)) * 0.62 * this.workSpinFactor
          : 0.1;
    }
    if (this.scaleBeam) {
      this.scaleBeam.rotation.z =
        Math.sin(elapsed * (lodgeActive ? 2.4 : 0.9)) * (0.03 + this.workSpinFactor * 0.12);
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
