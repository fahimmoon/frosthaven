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
    const lodgeTimber = m.timber.clone();
    lodgeTimber.color.setHex(0x8e6b4e);
    const lodgeSlate = new THREE.MeshStandardMaterial({
      color: 0x20322e,
      roughness: 0.84,
      metalness: 0.14
    });

    const rTimber = this.cloneRoofMat(lodgeTimber);
    const rSlate = this.cloneRoofMat(lodgeSlate);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(m.iron);
    const rBrass = this.cloneRoofMat(m.brass);
    const rStone = this.cloneRoofMat(m.stone);

    const bodyW = 6.2;
    const bodyH = 2.15;
    const bodyD = 4.6;
    const wallT = 0.2;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.25;

    // 1. Stone foundation & workshop floorboards
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.34, floorY, bodyD + 0.34),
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

    // 2. Four hollow perimeter timber walls + interior wainscoting baseboard
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), lodgeTimber);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    this.shellGroup.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), lodgeTimber);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    this.shellGroup.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), lodgeTimber);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    this.shellGroup.add(rightWall);

    const doorOpenW = 1.12;
    const frontLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(frontLeftW, bodyH, wallT), lodgeTimber);
    frontLeft.position.set(-bodyW / 2 + frontLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    frontLeft.castShadow = true;
    frontLeft.receiveShadow = true;
    this.shellGroup.add(frontLeft);

    const frontRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const frontRight = new THREE.Mesh(new THREE.BoxGeometry(frontRightW, bodyH, wallT), lodgeTimber);
    frontRight.position.set(bodyW / 2 - frontRightW / 2, wallY, bodyD / 2 - wallT / 2);
    frontRight.castShadow = true;
    frontRight.receiveShadow = true;
    this.shellGroup.add(frontRight);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.08, 0.42, wallT), lodgeTimber);
    lintel.position.set(doorX, floorY + bodyH - 0.21, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    // Interior dark-timber baseboard & wall dado
    const trimBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - wallT * 2, 0.2, 0.05), m.darkTimber);
    trimBack.position.set(0, floorY + 0.12, -bodyD / 2 + wallT + 0.02);
    this.shellGroup.add(trimBack);
    const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, bodyD - wallT * 2), m.darkTimber);
    trimLeft.position.set(-bodyW / 2 + wallT + 0.02, floorY + 0.12, 0);
    this.shellGroup.add(trimLeft);
    const trimRight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, bodyD - wallT * 2), m.darkTimber);
    trimRight.position.set(bodyW / 2 - wallT - 0.02, floorY + 0.12, 0);
    this.shellGroup.add(trimRight);

    // Corner posts + Lv.2 Iron Straps + Lv.3 Stone Buttresses
    for (const cx of [-bodyW / 2, bodyW / 2]) {
      for (const cz of [-bodyD / 2, bodyD / 2]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, bodyH + 0.08, 0.26),
          u.exterior >= 2 ? m.iron : m.darkTimber
        );
        post.position.set(cx, wallY, cz);
        post.castShadow = true;
        this.shellGroup.add(post);

        if (u.exterior >= 3) {
          const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.4, 0.46), m.stone);
          buttress.position.set(cx * 1.015, 0.7, cz * 1.015);
          buttress.castShadow = true;
          this.shellGroup.add(buttress);
        }
      }
    }

    if (u.exterior >= 2) {
      const strapBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.12, 0.12, 0.08), m.iron);
      strapBack.position.set(0, floorY + bodyH - 0.14, -bodyD / 2 - 0.02);
      this.shellGroup.add(strapBack);
    }

    // Workshop Door & Proper Mullioned Windows (matching Dorm craft quality!)
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.72, 0.24), m.darkTimber);
    doorFrame.position.set(doorX, floorY + 0.86, bodyD / 2 - wallT / 2);
    this.shellGroup.add(doorFrame);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.6, 0.12), m.doorWood);
    doorPanel.position.set(doorX, floorY + 0.84, bodyD / 2 - wallT / 2 + 0.03);
    this.shellGroup.add(doorPanel);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.08), m.brass);
    handle.position.set(doorX + 0.34, floorY + 0.8, bodyD / 2 + 0.04);
    this.shellGroup.add(handle);

    const frontWinL = createWorkshopWindow(0.84, 0.76, m.darkTimber, this.windowMat);
    frontWinL.position.set(-1.72, 1.56, bodyD / 2 + 0.02);
    this.shellGroup.add(frontWinL);

    const frontWinR = createWorkshopWindow(0.84, 0.76, m.darkTimber, this.windowMat);
    frontWinR.position.set(2.04, 1.56, bodyD / 2 + 0.02);
    this.shellGroup.add(frontWinR);

    const leftWin = createWorkshopWindow(0.95, 0.76, m.darkTimber, this.windowMat);
    leftWin.rotation.y = -Math.PI / 2;
    leftWin.position.set(-bodyW / 2 - 0.02, 1.58, 0);
    this.shellGroup.add(leftWin);

    // 3. Porch, Signature Mounted Caribou Antler Crest & Strict-Bounded Courtyard
    const porchDeck = new THREE.Mesh(
      new THREE.BoxGeometry(u.exterior >= 2 ? 2.85 : 2.45, 0.34, 1.18),
      u.exterior >= 3 ? m.stone : m.darkTimber
    );
    porchDeck.position.set(doorX, 0.2, bodyD / 2 + 0.58);
    porchDeck.castShadow = true;
    porchDeck.receiveShadow = true;
    this.shellGroup.add(porchDeck);

    const step = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.44), m.stone);
    step.position.set(doorX, 0.08, bodyD / 2 + 1.28);
    this.shellGroup.add(step);

    const postOffset = u.exterior >= 2 ? 1.26 : 1.08;
    for (const side of [-1, 1]) {
      const pPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 1.92, 0.16),
        u.exterior >= 3 ? m.iron : m.darkTimber
      );
      pPost.position.set(doorX + side * postOffset, 1.3, bodyD / 2 + 1.04);
      pPost.castShadow = true;
      this.shellGroup.add(pPost);
    }

    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.12, 1.36), lodgeSlate);
    awning.position.set(doorX, 2.3, bodyD / 2 + 0.65);
    awning.rotation.x = 0.24;
    awning.castShadow = true;
    this.shellGroup.add(awning);

    const awningSnow = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.14, 1.26), m.snowRoof);
    awningSnow.position.set(doorX, 2.41, bodyD / 2 + 0.66);
    awningSnow.rotation.x = 0.24;
    this.shellGroup.add(awningSnow);

    // Signature Mounted Caribou Antler Crest over the porch awning!
    const crestPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.12), m.darkTimber);
    crestPlaque.position.set(doorX, 2.34, bodyD / 2 + 1.28);
    this.shellGroup.add(crestPlaque);
    const skullMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.75 });
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skullMat);
    skull.position.set(doorX, 2.32, bodyD / 2 + 1.38);
    this.shellGroup.add(skull);
    for (const side of [-1, 1]) {
      const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.036, 0.66, 5), m.brass);
      antler.position.set(doorX + side * 0.28, 2.6, bodyD / 2 + 1.36);
      antler.rotation.z = -side * 0.58;
      this.shellGroup.add(antler);
    }

    // Hanging porch lantern
    const lanternGlobe = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), this.windowMat);
    lanternGlobe.position.set(doorX + 0.85, 2.02, bodyD / 2 + 0.86);
    this.shellGroup.add(lanternGlobe);

    // Outdoor Chopping Stump & Embedded Axe beside porch steps (strictly inside plot!)
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.44, 7), m.timber);
    stump.position.set(-1.55, 0.22, bodyD / 2 + 0.92);
    stump.castShadow = true;
    this.shellGroup.add(stump);
    const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 5), m.darkTimber);
    axeHandle.position.set(-1.5, 0.62, bodyD / 2 + 0.92);
    axeHandle.rotation.z = -0.35;
    this.shellGroup.add(axeHandle);
    const axeBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.14, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xadb7c2, metalness: 0.85, roughness: 0.3 })
    );
    axeBlade.position.set(-1.58, 0.48, bodyD / 2 + 0.92);
    this.shellGroup.add(axeBlade);

    // Outdoor Game Hanging Frame on the right side (|x| <= 3.65!)
    const rackX = bodyW / 2 + 0.34;
    for (const rz of [-0.45, 0.85]) {
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.85, 6), m.darkTimber);
      rp.position.set(rackX, 0.92, rz);
      rp.castShadow = true;
      this.shellGroup.add(rp);
    }
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.48, 6), m.darkTimber);
    crossBar.rotation.x = Math.PI / 2;
    crossBar.position.set(rackX, 1.78, 0.2);
    this.shellGroup.add(crossBar);

    const meatHangMat = new THREE.MeshStandardMaterial({ color: 0x8a342c, roughness: 0.72 });
    for (const hz of [-0.1, 0.45]) {
      const cut = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.52, 7), meatHangMat);
      cut.position.set(rackX, 1.36, hz);
      this.shellGroup.add(cut);
    }

    // Outdoor Stretched Caribou Hide Drying Frame on left side (|x| <= 3.65!)
    const hideX = -bodyW / 2 - 0.32;
    for (const hz of [-0.95, 0.15]) {
      const hp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 1.55, 6), m.darkTimber);
      hp.position.set(hideX, 0.78, hz);
      this.shellGroup.add(hp);
    }
    const hideBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6), m.darkTimber);
    hideBar.rotation.x = Math.PI / 2;
    hideBar.position.set(hideX, 1.48, -0.4);
    this.shellGroup.add(hideBar);
    const hidePelt = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.92, 0.84),
      new THREE.MeshStandardMaterial({ color: 0xa4896c, roughness: 0.94 })
    );
    hidePelt.position.set(hideX, 0.94, -0.4);
    this.shellGroup.add(hidePelt);

    // Fitted Courtyard & Yard Lighting (strictly bounded inside |x|<=3.7, z in [-2.75, +3.75]!)
    if (u.exterior >= 2) {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.1, 5.9), m.stone);
      apron.position.set(0, 0.03, 0.4);
      apron.receiveShadow = true;
      this.shellGroup.add(apron);

      this.addYardLamp(-2.75, bodyD / 2 + 0.92);
    }

    if (u.exterior >= 3) {
      const terrace = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.09, 6.5), m.stone);
      terrace.position.set(0, 0.02, 0.5);
      terrace.receiveShadow = true;
      this.shellGroup.add(terrace);

      for (const bx of [-3.55, 3.55]) {
        const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), m.stone);
        bollard.position.set(bx, 0.18, 3.6);
        bollard.castShadow = true;
        this.shellGroup.add(bollard);
      }

      this.addYardLamp(2.85, bodyD / 2 + 0.92);

      const brazierStand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.82, 6), m.iron);
      brazierStand.position.set(2.2, 0.41, bodyD / 2 + 0.92);
      brazierStand.castShadow = true;
      this.shellGroup.add(brazierStand);

      const embers = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffa03b,
          emissive: 0xff5a12,
          emissiveIntensity: 3.0
        })
      );
      embers.position.set(2.2, 0.9, bodyD / 2 + 0.92);
      this.shellGroup.add(embers);
    }

    // 4. REMOVABLE ROOF GROUP (auto-cutaway on zoom!)
    const gableH = 1.72;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-bodyD / 2, 0);
    gableShape.lineTo(bodyD / 2, 0);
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

    const slopeLen = 3.25;
    const roofW = bodyW + 0.82;
    const pitch = Math.atan2(gableH, bodyD / 2);
    for (const side of [-1, 1]) {
      const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.15, slopeLen), rSlate);
      roofSlope.position.set(0, 3.48, side * 1.28);
      roofSlope.rotation.x = side * pitch;
      roofSlope.castShadow = true;
      this.roofGroup.add(roofSlope);

      const snowSlab = new THREE.Mesh(
        new THREE.BoxGeometry(roofW + 0.08, 0.22, slopeLen - 0.1),
        rSnow
      );
      snowSlab.position.set(0, 3.64, side * 1.32);
      snowSlab.rotation.x = side * pitch;
      this.roofGroup.add(snowSlab);
    }
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.14, 0.24, 0.38), rSnow);
    ridge.position.set(0, 4.44, 0);
    this.roofGroup.add(ridge);

    // Hanging roof icicles along front & back eaves
    const icicleMat = this.cloneRoofMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbe8fa,
        emissive: 0x3b6e8f,
        emissiveIntensity: 0.18,
        roughness: 0.22
      })
    );
    for (const side of [-1, 1]) {
      for (let ic = -2.9; ic <= 2.9; ic += 0.65) {
        const len = 0.22 + Math.abs(Math.sin(ic * 3.7)) * 0.18;
        const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.04, len, 4), icicleMat);
        icicle.rotation.x = Math.PI;
        icicle.position.set(ic, 2.48 - len / 2, side * 2.58);
        this.roofGroup.add(icicle);
      }
    }

    if (u.exterior >= 2) {
      for (const rx of [-2.4, -0.8, 0.8, 2.4]) {
        for (const side of [-1, 1]) {
          const brace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, slopeLen + 0.08), rIron);
          brace.position.set(rx, 3.7, side * 1.32);
          brace.rotation.x = side * pitch;
          this.roofGroup.add(brace);
        }
      }
    }

    if (u.exterior >= 3) {
      const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 0.85, 8), rBrass);
      cupola.position.set(-1.3, 4.74, 0);
      cupola.castShadow = true;
      this.roofGroup.add(cupola);
      const cupCap = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.48, 8), rIron);
      cupCap.position.set(-1.3, 5.36, 0);
      this.roofGroup.add(cupCap);
    }

    // Smokehouse Chimney Stack
    if (u.hearth === 1) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.35, 8), rIron);
      pipe.position.set(2.15, 4.2, -1.35);
      this.roofGroup.add(pipe);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 6), rIron);
      cap.position.set(2.15, 5.45, -1.35);
      this.roofGroup.add(cap);
      this.chimneyLocalPos.set(2.15, 5.5, -1.35);
    } else {
      const stoneChim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.75, 0.95), rStone);
      stoneChim.position.set(2.2, 4.0, -1.45);
      this.roofGroup.add(stoneChim);
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(1.14, 0.24, 1.14),
        u.hearth === 3 ? rBrass : rIron
      );
      crown.position.set(2.2, 5.46, -1.45);
      this.roofGroup.add(crown);
      this.chimneyLocalPos.set(2.2, 5.65, -1.45);
    }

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
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.6, 6), this.mats.iron);
    pole.position.y = 1.3;
    pole.castShadow = true;
    g.add(pole);
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), this.windowMat);
    bulb.position.y = 2.68;
    g.add(bulb);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 6), this.mats.brass);
    cap.position.y = 2.86;
    g.add(cap);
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

    const meatMat = new THREE.MeshStandardMaterial({ color: 0x99352e, roughness: 0.72 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xaab5c0,
      roughness: 0.3,
      metalness: 0.85
    });

    // --- AMBIENT WORKSHOP DECOR (Doormat, Boots, Fur Pelt Rug, Spice Shelf, Wall Trophy) ---
    const decor = new THREE.Group();
    const doormat = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.025, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x6f553b, roughness: 0.96 })
    );
    doormat.position.set(0.25, floorY + 0.014, 1.76);
    decor.add(doormat);

    // Warm fur pelt rug in center-right floor in front of the curing hearth
    const peltRug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.74, 0.032, 10),
      new THREE.MeshStandardMaterial({ color: 0xcab99f, roughness: 0.96 })
    );
    peltRug.scale.set(1.25, 1, 0.85);
    peltRug.position.set(1.25, floorY + 0.018, 0.35);
    peltRug.rotation.y = 0.35;
    decor.add(peltRug);

    // Wooden Salt & Spice Jar Shelf on the Left Wall behind the butcher counter
    const spiceShelf = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 1.35), m.darkTimber);
    spiceShelf.position.set(-2.72, floorY + 1.48, -0.45);
    decor.add(spiceShelf);
    const jarColors = [0xd9ccb2, 0x8d3a2c, 0xc99642, 0x456b5a];
    for (let j = 0; j < 4; j++) {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.075, 0.2, 7),
        new THREE.MeshStandardMaterial({ color: jarColors[j], roughness: 0.5 })
      );
      jar.position.set(-2.72, floorY + 1.62, -0.92 + j * 0.3);
      decor.add(jar);
    }

    // Interior Coat & Cloak Pegs by the front door
    const cloakRack = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.06), m.darkTimber);
    cloakRack.position.set(1.55, floorY + 1.44, 2.04);
    decor.add(cloakRack);
    const furCloak = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.72, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x6b5642, roughness: 0.94 })
    );
    furCloak.position.set(1.38, floorY + 1.04, 1.98);
    decor.add(furCloak);

    // Interior Mounted Antler Trophy on Right Wall
    const trophyPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.52), m.darkTimber);
    trophyPlaque.position.set(2.84, floorY + 1.48, 0.52);
    decor.add(trophyPlaque);
    for (const side of [-1, 1]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.45, 5), m.brass);
      ant.position.set(2.74, floorY + 1.68, 0.52 + side * 0.22);
      ant.rotation.x = side * 0.55;
      decor.add(ant);
    }

    decor.traverse((ch) => {
      ch.userData = { pickType: 'hunter_lodge', lodgeId: this.id };
    });
    this.interiorGroup.add(decor);

    // --- 1. BUTCHER TABLE & EXTRACTION STATION (x = -1.55, z = -0.45) ---
    const butcher = new THREE.Group();
    butcher.position.set(-1.55, floorY, -0.45);

    if (u.butcher === 1) {
      const block = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.76, 10), m.timber);
      block.position.y = 0.38;
      block.castShadow = true;
      butcher.add(block);

      const cleaver = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.14), steelMat);
      cleaver.position.set(0.12, 0.78, 0.08);
      cleaver.rotation.y = 0.4;
      butcher.add(cleaver);

      const cut = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.24), meatMat);
      cut.position.set(-0.14, 0.82, -0.05);
      butcher.add(cut);
    } else {
      const counterW = u.butcher === 3 ? 2.15 : 1.78;
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(counterW, 0.1, 0.92),
        u.butcher === 3 ? steelMat : m.timber
      );
      top.position.y = 0.76;
      top.castShadow = true;
      butcher.add(top);

      for (const lx of [-counterW / 2 + 0.14, counterW / 2 - 0.14]) {
        for (const lz of [-0.36, 0.36]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.74, 0.1), m.darkTimber);
          leg.position.set(lx, 0.37, lz);
          butcher.add(leg);
        }
      }

      for (const mx of [-0.45, 0.28]) {
        const cut = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.3), meatMat);
        cut.position.set(mx, 0.88, 0);
        butcher.add(cut);
      }

      for (const px of [-counterW / 2 + 0.12, counterW / 2 - 0.12]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 1.18, 6),
          u.butcher === 3 ? m.brass : m.iron
        );
        post.position.set(px, 1.34, -0.32);
        butcher.add(post);
      }
      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, counterW, 6),
        u.butcher === 3 ? m.brass : m.iron
      );
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 1.9, -0.32);
      butcher.add(rail);

      for (const hx of [-0.52, 0, 0.52]) {
        const hangMeat = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.44, 7), meatMat);
        hangMeat.position.set(hx, 1.56, -0.32);
        butcher.add(hangMeat);
      }
    }
    // Animated Butcher Cleaver resting over cutting block
    const cleaverPivot = new THREE.Group();
    cleaverPivot.position.set(-0.18, 0.88, 0.12);
    const cHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.22, 6), m.darkTimber);
    cHandle.rotation.z = Math.PI / 2;
    cHandle.position.set(-0.1, 0.08, 0);
    cleaverPivot.add(cHandle);
    const cBlade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.025), steelMat);
    cBlade.position.set(0.1, 0.1, 0);
    cleaverPivot.add(cBlade);
    butcher.add(cleaverPivot);
    this.butcherCleaver = cleaverPivot;

    // Brass Balance Meat Scale hanging beside counter
    const scaleGroup = new THREE.Group();
    scaleGroup.position.set(0.68, 1.18, 0.12);
    const scaleBeam = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.04), m.brass);
    scaleGroup.add(scaleBeam);
    this.scaleBeam = scaleBeam;
    for (const sx of [-0.21, 0.21]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 5), m.iron);
      chain.position.set(sx, -0.11, 0);
      scaleBeam.add(chain);
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.025, 7), m.brass);
      pan.position.set(sx, -0.22, 0);
      scaleBeam.add(pan);
    }
    butcher.add(scaleGroup);

    // Spinning Stone Grindstone / Knife-Sharpening Wheel beside butcher block!
    const grindStand = new THREE.Group();
    grindStand.position.set(1.18, 0, -0.1);
    const gFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.56), m.darkTimber);
    gFrame.position.y = 0.31;
    grindStand.add(gFrame);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 12), m.stone);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.68, 0);
    grindStand.add(wheel);
    this.grindWheel = wheel;
    butcher.add(grindStand);

    this.tagStation(butcher, 'butcher');
    this.interiorGroup.add(butcher);
    this.stationGroups.butcher = butcher;

    // --- 2. SMOKEHOUSE & UNLIMITED MEAT STORAGE (front-left x = -1.75, z = +1.18) ---
    const storage = new THREE.Group();
    storage.position.set(-1.75, floorY, 1.18);

    const coldPad = new THREE.Mesh(
      new THREE.BoxGeometry(1.98, 0.1, 1.18),
      u.storage >= 3 ? m.stone : m.darkTimber
    );
    coldPad.position.y = 0.05;
    storage.add(coldPad);

    if (u.storage >= 2) {
      for (const bx of [-0.62, -0.15]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.68, 9), m.darkTimber);
        barrel.position.set(bx, 0.42, -0.25);
        barrel.castShadow = true;
        storage.add(barrel);
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 5, 10), m.iron);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.set(bx, 0.56, -0.25);
        storage.add(hoop);
      }
    }

    if (u.storage >= 3) {
      const smoker = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.52, 0.92), m.stone);
      smoker.position.set(-0.48, 0.82, 0.05);
      smoker.castShadow = true;
      storage.add(smoker);
      const smokerDoor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.85, 0.08), m.iron);
      smokerDoor.position.set(-0.48, 0.72, 0.5);
      storage.add(smokerDoor);
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.45, 8), m.brass);
      vent.position.set(-0.48, 1.75, 0.05);
      storage.add(vent);

      // Gentle curing smoke wisps rising from the stone smokehouse vent
      for (let s = 0; s < 3; s++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.07 + s * 0.02, 6, 6),
          new THREE.MeshBasicMaterial({
            color: 0xe2e8ee,
            transparent: true,
            opacity: 0.4,
            depthWrite: false
          })
        );
        puff.position.set(-0.48, 2.0 + s * 0.18, 0.05);
        storage.add(puff);
        this.steamPuffs.push({ mesh: puff, baseY: 1.98, phase: s * 0.33 });
      }
    }
    this.tagStation(storage, 'storage');
    this.interiorGroup.add(storage);
    this.stationGroups.storage = storage;

    // --- 3. HUNTING GEAR & TRAPS RACK (back wall x = +0.25, z = -1.76) ---
    const gear = new THREE.Group();
    gear.position.set(0.25, floorY, -1.76);

    const rackBack = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.32, 0.14), m.darkTimber);
    rackBack.position.set(0, 0.74, -0.1);
    gear.add(rackBack);

    const weaponCount = u.gear === 1 ? 3 : u.gear === 2 ? 5 : 6;
    for (let i = 0; i < weaponCount; i++) {
      const wx = -0.7 + (i / Math.max(1, weaponCount - 1)) * 1.4;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.032, 1.34, 6),
        u.gear === 3 ? m.iron : m.timber
      );
      shaft.position.set(wx, 0.76, 0.04);
      gear.add(shaft);

      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, 0.18, 4),
        u.gear === 3 ? m.brass : steelMat
      );
      tip.position.set(wx, 1.46, 0.04);
      gear.add(tip);
    }

    if (u.gear >= 3) {
      const sledDeck = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 0.58), m.timber);
      sledDeck.position.set(0, 0.18, 0.56);
      gear.add(sledDeck);
      for (const sz of [0.34, 0.78]) {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.1, 0.06), m.brass);
        runner.position.set(0, 0.07, sz);
        gear.add(runner);
      }
    }
    this.tagStation(gear, 'gear');
    this.interiorGroup.add(gear);
    this.stationGroups.gear = gear;

    // --- 4. WORKSHOP HEARTH & CAULDRON (back-right x = +2.15, z = -1.38) ---
    const hearth = new THREE.Group();
    hearth.position.set(2.15, floorY, -1.38);

    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa43d,
      emissive: 0xff5a12,
      emissiveIntensity: 2.3 + u.hearth * 0.6
    });

    if (u.hearth === 1) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.96), m.stone);
      pad.position.y = 0.04;
      hearth.add(pad);
      const firebox = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.74, 10), m.iron);
      firebox.position.y = 0.48;
      hearth.add(firebox);
      const grate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.12), emberMat);
      grate.position.set(0, 0.46, 0.29);
      hearth.add(grate);
    } else {
      const hBase = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.12, 1.12), m.stone);
      hBase.position.y = 0.06;
      hearth.add(hBase);

      const surround = new THREE.Mesh(
        new THREE.BoxGeometry(1.16, u.hearth === 3 ? 1.55 : 0.92, 0.76),
        m.stone
      );
      surround.position.set(0, u.hearth === 3 ? 0.85 : 0.54, -0.14);
      surround.castShadow = true;
      hearth.add(surround);

      const fireCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), emberMat);
      fireCore.scale.set(1.3, 0.85, 0.9);
      fireCore.position.set(0, 0.36, 0.18);
      hearth.add(fireCore);

      const pot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), m.brass);
      pot.scale.set(1, 0.82, 1);
      const potY = u.hearth === 3 ? 0.62 : 1.12;
      pot.position.set(-0.22, potY, 0.14);
      hearth.add(pot);

      // Rising cauldron steam wisps
      for (let s = 0; s < 3; s++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.055 + s * 0.016, 6, 6),
          new THREE.MeshBasicMaterial({
            color: 0xf2f7fc,
            transparent: true,
            opacity: 0.45,
            depthWrite: false
          })
        );
        puff.position.set(-0.22, potY + 0.18 + s * 0.16, 0.14);
        hearth.add(puff);
        this.steamPuffs.push({ mesh: puff, baseY: potY + 0.18, phase: s * 0.33 + 0.15 });
      }

      if (u.hearth === 3) {
        const flameGold = new THREE.MeshStandardMaterial({
          color: 0xffe28a,
          emissive: 0xff9426,
          emissiveIntensity: 3.4
        });
        for (const [fx, fh] of [
          [-0.12, 0.34],
          [0.04, 0.44],
          [0.16, 0.28]
        ] as const) {
          const fl = new THREE.Mesh(new THREE.ConeGeometry(0.09, fh, 5), flameGold);
          fl.position.set(fx, 0.48 + fh * 0.35, 0.22);
          hearth.add(fl);
          this.flames.push(fl);
        }

        // Tall Brass Standing Lamp beside the workshop entrance
        const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.08, 8), m.brass);
        lampBase.position.set(-0.92, 0.04, 2.55);
        hearth.add(lampBase);
        const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.48, 7), m.brass);
        lampPole.position.set(-0.92, 0.78, 2.55);
        hearth.add(lampPole);
        const lampGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), this.windowMat);
        lampGlobe.position.set(-0.92, 1.54, 2.55);
        hearth.add(lampGlobe);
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
