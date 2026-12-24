import * as THREE from 'three';
import {
  CoalMineData,
  CoalMineUpgradeKey,
  CoalMineUpgradeState,
  CoalRefineryData,
  CoalRefineryUpgradeKey,
  CoalRefineryUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

// Exact zero-overlap operator spots on the clear steel walkway facing each machine!
export const COAL_MINE_WORK_SLOTS: Array<{ x: number; z: number; rotY: number }> = [
  { x: -1.75, z: -0.02, rotY: Math.PI }, // Machine 1: Facing auger drill controls
  { x: 0.62, z: -0.75, rotY: -Math.PI / 2 }, // Machine 2: Beside inclined ore conveyor
  { x: -1.68, z: 0.25, rotY: 0 }, // Machine 3: Facing jaw crusher hopper
  { x: 0.35, z: 0.32, rotY: 0 } // Machine 4: Beside narrow-gauge rail cart & bunker
];

export const COAL_REFINERY_WORK_SLOTS: Array<{ x: number; z: number; rotY: number }> = [
  { x: -1.78, z: -0.14, rotY: Math.PI }, // Machine 1: Facing rotary coking kiln
  { x: -1.68, z: 0.22, rotY: 0 }, // Machine 2: Facing hydraulic briquette press
  { x: 1.48, z: -0.88, rotY: Math.PI }, // Machine 3: Facing SCADA control console
  { x: 0.56, z: 0.22, rotY: 0 } // Machine 4: Beside quench basin & briquette rack
];

function createIndWindow(
  w: number,
  h: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.12), frameMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.15), glassMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.18), frameMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.18), frameMat));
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
 * Modern 3D Coal Extraction Mine / Colliery Actor (Diorama-grade):
 * - Timber/iron headframe tower rising above the roof with a spinning cable winding wheel!
 * - Steel wainscoting kickplates, hazard floor zones, recessed floor grating & shift board!
 * - 4 precision-grounded animated mining machines indoors:
 *   1. Timber-Arched Mine Adit Portal & Twin-Rail Helical Auger Core Drill (+ rock/dust spray!)
 *   2. Steel-Trussed Inclined Ore Belt Conveyor (head/tail drums, A-frame legs, safety skirts!)
 *   3. Heavy Jaw Crusher (hopper, reciprocating ribbed jaw, spinning flywheel, motor & shaker!)
 *   4. Wooden-Sleeper Narrow-Gauge Mine Railway & 4-Wheeled V-Dump Steel Ore Cart!
 * - Steel-braced hazard-trimmed Raw Coal Bunker with heaping anthracite mounds, real hard-hat
 *   locker bench, sculpted pickaxe/shovel rack, and brick-apron miner stove aligned to stack!
 * - Zero extra PointLights!
 */
export class CoalMineActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly coalStackGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly wallSlateMat: THREE.MeshStandardMaterial;
  private readonly darkSteelMat: THREE.MeshStandardMaterial;
  private readonly steelMat: THREE.MeshStandardMaterial;
  private readonly hazardMat: THREE.MeshStandardMaterial;
  private readonly roofIronMat: THREE.MeshStandardMaterial;
  private readonly coalMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly dustMat: THREE.MeshBasicMaterial;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private pulleyWheel: THREE.Object3D | null = null;
  private augerBit: THREE.Object3D | null = null;
  private augerHead: THREE.Object3D | null = null;
  private beltChunks: THREE.Mesh[] = [];
  private beltDrums: THREE.Object3D[] = [];
  private crusherJaw: THREE.Object3D | null = null;
  private crusherFlywheel: THREE.Object3D | null = null;
  private shakerScreen: THREE.Object3D | null = null;
  private oreCart: THREE.Group | null = null;
  private cartWheels: THREE.Object3D[] = [];
  private warningBeaconMat: THREE.MeshStandardMaterial | null = null;
  private emberMesh: THREE.Mesh | null = null;
  private dustPuffs: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: CoalMineUpgradeState;
  private lastCoalTier = -1;
  private workSpinFactor = 0;
  private drillPhase = 0;
  private machinePhase = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private roofOpenFactor = 0;
  private chimneyLocalPos = new THREE.Vector3(2.2, 5.85, -1.2);

  private popTimers: Record<CoalMineUpgradeKey, number> = {
    drill: 1,
    conveyor: 1,
    crusher: 1,
    hearth: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<CoalMineUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      CoalMineUpgradeKey,
      { group: THREE.Group; mat: THREE.MeshStandardMaterial; ringMat: THREE.MeshBasicMaterial; baseY: number }
    >
  > = {};

  constructor(data: CoalMineData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.65, data.z);

    this.wallSlateMat = new THREE.MeshStandardMaterial({ color: 0x3b4249, roughness: 0.88 });
    this.darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x242930, roughness: 0.48, metalness: 0.65 });
    this.steelMat = new THREE.MeshStandardMaterial({ color: 0x626c78, roughness: 0.36, metalness: 0.72 });
    this.hazardMat = new THREE.MeshStandardMaterial({ color: 0xd9a12b, roughness: 0.62 });
    this.roofIronMat = new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.72, metalness: 0.35 });
    this.coalMat = new THREE.MeshStandardMaterial({ color: 0x191b1f, roughness: 0.68, metalness: 0.28 });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe09c,
      emissive: 0xf29a2e,
      emissiveIntensity: 2.0
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xff9a38,
      emissive: 0xff5a12,
      emissiveIntensity: 2.6
    });
    this.dustMat = new THREE.MeshBasicMaterial({
      color: 0x3d434d,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.coalStackGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xffb85c,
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

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.32, 0.08, 6.28)),
      new THREE.LineBasicMaterial({ color: 0xe09a4e, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.35);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
    this.rebuildCoalStacks(data.rawCoalStock);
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
    const c = base.clone();
    this.roofMats.push(c);
    return c;
  }

  private buildUpgradeBeacons(): void {
    const anchors: Record<CoalMineUpgradeKey, [number, number, number]> = {
      drill: [-1.75, 2.38, -1.08],
      conveyor: [-0.1, 2.35, -1.05],
      crusher: [-1.68, 2.32, 1.05],
      hearth: [2.2, 2.38, -1.2],
      exterior: [0.25, 2.75, 2.52]
    };
    for (const k of ['drill', 'conveyor', 'crusher', 'hearth', 'exterior'] as CoalMineUpgradeKey[]) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffc66b,
        emissive: 0xe68d38,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.92
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 4), mat);
      cone.position.y = 0.08;
      g.add(cone);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffbe63,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.18;
      g.add(ring);
      g.traverse((ch) => {
        ch.userData = { pickType: 'coalmine_beacon', coalMineId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private tagStation(group: THREE.Group, key: CoalMineUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'coalmine_item', coalMineId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: CoalMineUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];
    this.pulleyWheel = null;
    this.warningBeaconMat = null;

    const m = this.mats;
    const rWall = this.cloneRoofMat(this.wallSlateMat);
    const rRoof = this.cloneRoofMat(this.roofIronMat);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(m.iron);
    const rBrass = this.cloneRoofMat(m.brass);

    const bodyW = 6.65;
    const bodyD = 4.8;
    const bodyH = 2.3;
    const wallT = 0.22;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.25;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.26, floorY, bodyD + 0.26), m.stone);
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.3, 0.05, bodyD - 0.3), m.stone);
    floor.position.set(0, floorY + 0.025, 0);
    floor.receiveShadow = true;
    this.shellGroup.add(floor);

    // Lower steel wainscoting kickplates + amber floor hazard zones + walkway grate!
    const wainH = 0.64;
    const wainBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.44, wainH, 0.06), this.darkSteelMat);
    wainBack.position.set(0, floorY + wainH / 2, -bodyD / 2 + wallT + 0.03);
    this.shellGroup.add(wainBack);
    const wainL = new THREE.Mesh(new THREE.BoxGeometry(0.06, wainH, bodyD - 0.44), this.darkSteelMat);
    wainL.position.set(-bodyW / 2 + wallT + 0.03, floorY + wainH / 2, 0);
    this.shellGroup.add(wainL);
    const wainR = new THREE.Mesh(new THREE.BoxGeometry(0.06, wainH, bodyD - 0.44), this.darkSteelMat);
    wainR.position.set(bodyW / 2 - wallT - 0.03, floorY + wainH / 2, 0);
    this.shellGroup.add(wainR);

    for (const hz of [[-1.75, -0.92, 1.88, 1.72], [-1.68, 1.05, 1.62, 1.24]] as Array<[number, number, number, number]>) {
      const [hx, hzPos, hw, hd] = hz;
      const border = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.014, hd), this.hazardMat);
      border.position.set(hx, floorY + 0.055, hzPos);
      this.shellGroup.add(border);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(hw - 0.14, 0.016, hd - 0.14), m.stone);
      inner.position.set(hx, floorY + 0.056, hzPos);
      this.shellGroup.add(inner);
    }
    const grateWalk = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.015, 0.56), this.darkSteelMat);
    grateWalk.position.set(0, floorY + 0.058, 0.04);
    this.shellGroup.add(grateWalk);

    // Overhead modern industrial LED task light bar + architectural fascia accent strip
    const mineLed = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 1.4, 0.045, 0.06), m.ledWarm);
    mineLed.position.set(0, floorY + bodyH - 0.16, -bodyD / 2 + wallT + 0.05);
    this.shellGroup.add(mineLed);
    const mineFrontLed = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.5, 0.045, 0.05), m.ledCyan);
    mineFrontLed.position.set(0, floorY + bodyH - 0.14, bodyD / 2 + 0.04);
    this.shellGroup.add(mineFrontLed);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.wallSlateMat);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.wallSlateMat);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, 0);
    leftWall.castShadow = true;
    this.shellGroup.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.wallSlateMat);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, 0);
    rightWall.castShadow = true;
    this.shellGroup.add(rightWall);

    const doorOpenW = 1.5;
    const fLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.wallSlateMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fLeft);
    const fRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.wallSlateMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fRight);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.14, 0.42, wallT + 0.04), this.darkSteelMat);
    lintel.position.set(doorX, floorY + bodyH - 0.21, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    for (const cx of [-bodyW / 2, bodyW / 2]) {
      for (const cz of [-bodyD / 2, bodyD / 2]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, bodyH + 0.08, 0.26),
          u.exterior >= 2 ? m.brass : this.darkSteelMat
        );
        post.position.set(cx, wallY, cz);
        this.shellGroup.add(post);
      }
    }
    const winL = createIndWindow(0.84, 0.74, m.iron, this.windowMat);
    winL.position.set(-1.9, 1.6, bodyD / 2 + 0.02);
    this.shellGroup.add(winL);
    const winR = createIndWindow(0.84, 0.74, m.iron, this.windowMat);
    winR.position.set(2.2, 1.6, bodyD / 2 + 0.02);
    this.shellGroup.add(winR);

    // Pulsing amber mining warning beacon on back-left pilaster!
    this.warningBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xff8814,
      emissiveIntensity: 1.8
    });
    const bMount = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), this.darkSteelMat);
    bMount.position.set(-3.04, floorY + 1.98, -2.06);
    this.shellGroup.add(bMount);
    const bBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 8), this.warningBeaconMat);
    bBulb.position.set(-3.04, floorY + 2.08, -2.06);
    this.shellGroup.add(bBulb);

    const dock = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.24, 1.05), m.stone);
    dock.position.set(doorX, 0.12, bodyD / 2 + 0.52);
    this.shellGroup.add(dock);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 1.15), this.roofIronMat);
    awning.position.set(doorX, 2.38, bodyD / 2 + 0.58);
    awning.rotation.x = 0.2;
    this.shellGroup.add(awning);
    for (const gx of [doorX - 0.9, doorX + 0.9]) {
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), this.windowMat);
      lamp.position.set(gx, floorY + 1.84, bodyD / 2 + 0.14);
      this.shellGroup.add(lamp);
    }

    const gableH = 1.68;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-bodyD / 2, 0);
    gableShape.lineTo(bodyD / 2, 0);
    gableShape.lineTo(0, gableH);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, { depth: bodyW - 0.08, bevelEnabled: false });
    gableGeom.rotateY(Math.PI / 2);
    gableGeom.translate(-(bodyW - 0.08) / 2, floorY + bodyH, 0);
    this.roofGroup.add(new THREE.Mesh(gableGeom, rWall));

    const slopeLen = 3.35;
    const roofW = bodyW + 0.72;
    const pitch = Math.atan2(gableH, bodyD / 2);
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.14, slopeLen), rRoof);
      slope.position.set(0, 3.62, side * 1.3);
      slope.rotation.x = side * pitch;
      slope.castShadow = true;
      this.roofGroup.add(slope);
      const snow = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.06, 0.18, slopeLen - 0.12), rSnow);
      snow.position.set(0, 3.76, side * 1.34);
      snow.rotation.x = side * pitch;
      this.roofGroup.add(snow);
    }

    const towerX = -1.65;
    for (const lx of [-0.42, 0.42]) {
      for (const lz of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 2.25, 0.11),
          u.exterior === 3 ? rBrass : rIron
        );
        leg.position.set(towerX + lx, 4.82, lz);
        this.roofGroup.add(leg);
      }
    }
    const wheel = new THREE.Group();
    wheel.position.set(towerX, 5.82, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.055, 6, 16), u.exterior >= 2 ? rBrass : rIron);
    rim.rotation.y = Math.PI / 2;
    wheel.add(rim);
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.06, 0.05), rIron);
      spoke.rotation.x = (s * Math.PI) / 4;
      wheel.add(spoke);
    }
    this.roofGroup.add(wheel);
    this.pulleyWheel = wheel;

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.95, 8), u.hearth === 3 ? rBrass : rIron);
    stack.position.set(2.2, 4.85, -1.2);
    this.roofGroup.add(stack);
    this.chimneyLocalPos.set(2.2, 5.9, -1.2);

    const tagObj = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'coalmine', coalMineId: this.id };
      });
    };
    tagObj(this.shellGroup);
    tagObj(this.roofGroup);
  }

  private rebuildInterior(u: CoalMineUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.beltChunks = [];
    this.beltDrums = [];
    this.dustPuffs = [];
    this.augerBit = null;
    this.augerHead = null;
    this.crusherJaw = null;
    this.crusherFlywheel = null;
    this.shakerScreen = null;
    this.oreCart = null;
    this.cartWheels = [];
    this.emberMesh = null;

    const floorY = 0.53;
    const m = this.mats;

    // Structural timber pilasters & overhead compressed-air pipe
    for (const wx of [-3.05, -0.75, 0.72, 3.05]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.24, 0.14), m.darkTimber);
      p.position.set(wx, floorY + 1.12, -2.14);
      this.interiorGroup.add(p);
    }
    const wallPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 6.0, 7), this.steelMat);
    wallPipe.rotation.z = Math.PI / 2;
    wallPipe.position.set(0, floorY + 1.88, -2.08);
    this.interiorGroup.add(wallPipe);

    // Back-right shift chalkboard & miner hard-hat locker bench!
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.68, 0.05), m.darkTimber);
    board.position.set(1.28, floorY + 1.42, -2.14);
    this.interiorGroup.add(board);
    const boardFace = new THREE.Mesh(
      new THREE.BoxGeometry(1.04, 0.56, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x222d33, roughness: 0.9 })
    );
    boardFace.position.set(1.28, floorY + 1.42, -2.13);
    this.interiorGroup.add(boardFace);
    const lockerBench = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.36, 0.42), m.darkTimber);
    lockerBench.position.set(1.28, floorY + 0.18, -1.78);
    this.interiorGroup.add(lockerBench);
    for (const hx of [0.88, 1.28, 1.68]) {
      const hat = new THREE.Mesh(
        new THREE.SphereGeometry(0.115, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        this.hazardMat
      );
      hat.position.set(hx, floorY + 0.37, -1.78);
      this.interiorGroup.add(hat);
      const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 6), this.windowMat);
      headlamp.rotation.x = Math.PI / 2;
      headlamp.position.set(hx, floorY + 0.44, -1.68);
      this.interiorGroup.add(headlamp);
    }

    // --- MACHINE 1: TIMBER-ARCHED MINE ADIT PORTAL & HELICAL AUGER DRILL (back-left) ---
    const drillGrp = new THREE.Group();
    drillGrp.position.set(-1.75, floorY, -1.16);

    // Jagged dark anthracite seam face
    const seamRock = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.44, 0.68), this.coalMat);
    seamRock.position.set(0, 0.72, -0.52);
    drillGrp.add(seamRock);
    for (const [rx, ry, rz] of [[-0.36, 0.45, -0.22], [0.32, 0.96, -0.2], [0.0, 1.18, -0.22]]) {
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), this.coalMat);
      boulder.position.set(rx, ry, rz);
      drillGrp.add(boulder);
    }

    // Heavy cross-braced timber mine-portal frame & hanging brass lantern!
    for (const ax of [-0.68, 0.68]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.66, 0.16), m.darkTimber);
      post.position.set(ax, 0.83, -0.18);
      drillGrp.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.16, 0.18), m.darkTimber);
    beam.position.set(0, 1.64, -0.18);
    drillGrp.add(beam);
    const mineLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), this.windowMat);
    mineLamp.position.set(0.45, 1.42, -0.1);
    drillGrp.add(mineLamp);

    // Grounded stepped steel guide rails anchoring the hydraulic drill carriage!
    for (const rx of [-0.28, 0.28]) {
      const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.46, 1.02), this.darkSteelMat);
      sRail.position.set(rx, 0.23, 0.18);
      drillGrp.add(sRail);
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 1.04), this.steelMat);
      railTop.position.set(rx, 0.47, 0.18);
      drillGrp.add(railTop);
    }
    const rigHead = new THREE.Group();
    rigHead.position.set(0, 0.72, 0.28);
    const motor = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.42, 0.58),
      u.drill === 3 ? m.brass : this.steelMat
    );
    rigHead.add(motor);
    for (const cx of [-0.18, 0.18]) {
      const hyd = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.46, 7), this.hazardMat);
      hyd.rotation.x = Math.PI / 2;
      hyd.position.set(cx, 0.24, -0.02);
      rigHead.add(hyd);
    }
    const auger = new THREE.Group();
    auger.position.set(0, 0, -0.46);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.72, 8), m.brass);
    shaft.rotation.x = Math.PI / 2;
    auger.add(shaft);
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.032, 0.09), this.steelMat);
      fin.position.set(0, 0, -0.22 + f * 0.14);
      fin.rotation.z = f * 0.85;
      auger.add(fin);
    }
    rigHead.add(auger);
    drillGrp.add(rigHead);
    this.augerHead = rigHead;
    this.augerBit = auger;

    for (let d = 0; d < 6; d++) {
      const puff = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), this.dustMat);
      puff.position.set(0, 0.72, -0.1);
      drillGrp.add(puff);
      this.dustPuffs.push({ mesh: puff, phase: d * 0.16 });
    }
    this.tagStation(drillGrp, 'drill');
    this.interiorGroup.add(drillGrp);
    this.stationGroups.drill = drillGrp;

    // --- MACHINE 2: STEEL-TRUSSED INCLINED ORE BELT CONVEYOR (back-center) ---
    const conv = new THREE.Group();
    conv.position.set(-0.1, floorY, -1.05);
    const beltFrame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 1.72), this.darkSteelMat);
    beltFrame.position.set(0, 0.56, 0);
    beltFrame.rotation.x = -0.32;
    conv.add(beltFrame);
    for (const sx of [-0.37, 0.37]) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 1.74), this.hazardMat);
      guard.position.set(sx, 0.64, 0);
      guard.rotation.x = -0.32;
      conv.add(guard);
      const legFront = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.36, 0.065), this.steelMat);
      legFront.position.set(sx * 0.85, 0.18, 0.58);
      conv.add(legFront);
      const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.8, 0.065), this.steelMat);
      legBack.position.set(sx * 0.85, 0.4, -0.58);
      conv.add(legBack);
    }
    // Rotating head & tail conveyor drive drums!
    for (const [dy, dz] of [[0.3, 0.76], [0.82, -0.76]]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.7, 9), this.steelMat);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(0, dy, dz);
      conv.add(drum);
      this.beltDrums.push(drum);
    }
    for (let c = 0; c < 4; c++) {
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), this.coalMat);
      conv.add(chunk);
      this.beltChunks.push(chunk);
    }
    this.tagStation(conv, 'conveyor');
    this.interiorGroup.add(conv);
    this.stationGroups.conveyor = conv;

    // --- MACHINE 3: HEAVY ROCK-JAW CRUSHER & VIBRATING SHAKER SCREEN (front-left) ---
    const crusher = new THREE.Group();
    crusher.position.set(-1.68, floorY, 1.05);
    const cBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.82, 0.86),
      u.crusher >= 2 ? this.darkSteelMat : m.stone
    );
    cBody.position.y = 0.41;
    crusher.add(cBody);
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.28, 0.26, 4), this.steelMat);
    hopper.rotation.y = Math.PI / 4;
    hopper.position.set(0, 0.96, 0);
    crusher.add(hopper);
    const jaw = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.22, 0.46),
      u.crusher === 3 ? m.brass : this.hazardMat
    );
    jaw.position.set(0, 1.04, 0);
    crusher.add(jaw);
    this.crusherJaw = jaw;

    // Spinning spoked flywheel driving the heavy jaw breaker!
    const fw = new THREE.Group();
    fw.position.set(0.65, 0.56, 0);
    const fwRim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 12), u.crusher === 3 ? m.brass : this.steelMat);
    fwRim.rotation.y = Math.PI / 2;
    fw.add(fwRim);
    for (let si = 0; si < 3; si++) {
      const fwBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 0.04), this.darkSteelMat);
      fwBar.rotation.x = (si * Math.PI) / 3;
      fw.add(fwBar);
    }
    crusher.add(fw);
    this.crusherFlywheel = fw;

    const shaker = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.56), m.brass);
    shaker.position.set(0, 0.2, 0.54);
    shaker.rotation.x = 0.16;
    crusher.add(shaker);
    this.shakerScreen = shaker;
    this.tagStation(crusher, 'crusher');
    this.interiorGroup.add(crusher);
    this.stationGroups.crusher = crusher;

    // --- MACHINE 4: WOODEN-SLEEPER NARROW-GAUGE RAILWAY & V-DUMP ORE CART ---
    const trackGrp = new THREE.Group();
    trackGrp.position.set(0.35, floorY, 1.08);
    // Timber cross-ties every 0.28 m!
    for (let tx = -1.0; tx <= 1.0; tx += 0.28) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.62), m.darkTimber);
      tie.position.set(tx, 0.018, 0);
      trackGrp.add(tie);
    }
    for (const rz of [-0.22, 0.22]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.05, 0.045), this.steelMat);
      rail.position.set(0, 0.055, rz);
      trackGrp.add(rail);
    }
    // Steel track end-buffer stops!
    for (const bx of [-1.06, 1.06]) {
      const buf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.52), this.hazardMat);
      buf.position.set(bx, 0.1, 0);
      trackGrp.add(buf);
    }

    // Riveted 4-wheeled V-dump steel mine cart with heaping coal load!
    const cart = new THREE.Group();
    cart.position.set(0, 0.09, 0);
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.46), this.darkSteelMat);
    chassis.position.y = 0.09;
    cart.add(chassis);
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.24, 0.36, 4), this.steelMat);
    bin.rotation.y = Math.PI / 4;
    bin.scale.set(1.22, 1, 0.96);
    bin.position.y = 0.3;
    cart.add(bin);
    const orePile = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), this.coalMat);
    orePile.scale.set(1.2, 0.65, 0.95);
    orePile.position.y = 0.49;
    cart.add(orePile);
    for (const wx of [-0.22, 0.22]) {
      for (const wz of [-0.22, 0.22]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 9), this.darkSteelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.06, wz);
        cart.add(w);
        this.cartWheels.push(w);
      }
    }
    trackGrp.add(cart);
    this.oreCart = cart;
    this.tagStation(trackGrp, 'conveyor');
    this.interiorGroup.add(trackGrp);

    // --- BRICK-APRON CAST-IRON MINER STOVE (back-right x = 2.2, z = -1.2) ---
    const hearth = new THREE.Group();
    hearth.position.set(2.2, floorY, -1.2);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.96), m.stone);
    apron.position.y = 0.04;
    hearth.add(apron);
    const stove = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.42, 0.98, 10),
      u.hearth === 3 ? m.brass : this.darkSteelMat
    );
    stove.position.y = 0.54;
    hearth.add(stove);
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.1), this.emberMat);
    grate.position.set(0, 0.38, 0.37);
    hearth.add(grate);
    this.emberMesh = grate;
    // Vertical stovepipe aligned straight into roof stack at (2.2, -1.2)!
    const sPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.48, 8), this.steelMat);
    sPipe.position.set(0, 1.72, 0);
    hearth.add(sPipe);
    this.tagStation(hearth, 'hearth');
    this.interiorGroup.add(hearth);
    this.stationGroups.hearth = hearth;

    // --- STEEL-BRACED HAZARD-TRIMMED RAW COAL HOPPER BUNKER (right wing) ---
    const hopperBin = new THREE.Group();
    hopperBin.position.set(2.12, floorY, 0.58);
    const hFloor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 1.54), m.darkTimber);
    hFloor.position.y = 0.09;
    hopperBin.add(hFloor);
    for (const sz of [-0.74, 0.74]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.44, 0.08), this.darkSteelMat);
      side.position.set(0, 0.3, sz);
      hopperBin.add(side);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 0.09), this.hazardMat);
      stripe.position.set(0, 0.52, sz);
      hopperBin.add(stripe);
    }
    const hBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 1.54), this.darkSteelMat);
    hBack.position.set(0.86, 0.3, 0);
    hopperBin.add(hBack);
    this.interiorGroup.add(hopperBin);

    // Sculpted Pickaxe & Coal Shovel Wall Tool Rack (west wall)
    const toolRack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.96), m.darkTimber);
    toolRack.position.set(-3.12, floorY + 1.15, 0.05);
    this.interiorGroup.add(toolRack);
    for (const tz of [-0.26, 0.24]) {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.86, 5), m.timber);
      handle.position.set(-3.04, floorY + 1.12, tz);
      this.interiorGroup.add(handle);
      const head = new THREE.Mesh(
        tz < 0 ? new THREE.BoxGeometry(0.04, 0.08, 0.32) : new THREE.BoxGeometry(0.04, 0.22, 0.16),
        this.steelMat
      );
      head.position.set(-3.02, floorY + 1.5, tz);
      this.interiorGroup.add(head);
    }
  }

  private rebuildCoalStacks(rawCoalStock: number): void {
    const tier = Math.min(12, Math.max(3, Math.ceil(rawCoalStock / 4)));
    if (tier === this.lastCoalTier) return;
    this.lastCoalTier = tier;
    disposeGroupGeometries(this.coalStackGroup);

    const floorY = 0.72;
    for (let i = 0; i < tier; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3) % 2;
      const layer = Math.floor(i / 6);
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), this.coalMat);
      chunk.scale.set(1.15, 0.82, 1.0);
      chunk.position.set(1.58 + col * 0.48, floorY + layer * 0.28, 0.28 + row * 0.56);
      this.coalStackGroup.add(chunk);
    }
  }

  update(
    dt: number,
    elapsed: number,
    data: CoalMineData,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<CoalMineUpgradeKey, boolean>
  ): void {
    const keys: CoalMineUpgradeKey[] = ['drill', 'conveyor', 'crusher', 'hearth', 'exterior'];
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
    this.rebuildCoalStacks(data.rawCoalStock);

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

    // Smooth phase-locked continuous mining simulation (full turbo when manned, steady pilot hum when idle!)
    const targetSpeed = data.insideCount > 0 ? 1.0 : 0.22;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      targetSpeed,
      1 - Math.exp(-3.6 * dt)
    );
    const sp = this.workSpinFactor;
    const active = sp > 0.45;
    this.machinePhase += dt * sp;
    this.drillPhase = (this.drillPhase + dt * 0.72 * sp) % 1;

    if (this.pulleyWheel) this.pulleyWheel.rotation.x += dt * 4.8 * sp;
    if (this.augerBit) this.augerBit.rotation.z += dt * 17.5 * sp;
    if (this.augerHead) {
      // Aggressive plunge into coal seam followed by quick clean retraction!
      const plunge = Math.pow(Math.sin(this.drillPhase * Math.PI), 0.7);
      this.augerHead.position.z = 0.28 - plunge * 0.3;
    }
    if (this.crusherJaw) {
      this.crusherJaw.position.y = 1.04 - Math.abs(Math.sin(this.machinePhase * 7.6)) * 0.16;
    }
    if (this.crusherFlywheel) {
      this.crusherFlywheel.rotation.x += dt * 8.2 * sp;
    }
    if (this.shakerScreen) {
      this.shakerScreen.position.x = Math.sin(this.machinePhase * 26) * 0.036;
      this.shakerScreen.position.y = 0.2 + Math.abs(Math.cos(this.machinePhase * 26)) * 0.015;
    }
    if (this.oreCart) {
      const nextX = Math.sin(this.machinePhase * 1.48) * 0.65;
      const dx = nextX - this.oreCart.position.x;
      this.oreCart.position.x = nextX;
      // Realistic V-dump tip tilt right as the loaded cart reaches the coal bunker!
      this.oreCart.rotation.z = nextX > 0.46 ? -((nextX - 0.46) / 0.19) * 0.18 : 0;
      for (const w of this.cartWheels) w.rotation.y -= dx * 10;
    }
    for (const d of this.beltDrums) d.rotation.x += dt * 5.6 * sp;
    if (this.warningBeaconMat) {
      this.warningBeaconMat.emissiveIntensity = active
        ? 1.0 + Math.abs(Math.sin(elapsed * 5.4)) * 1.9
        : 0.42 + Math.abs(Math.sin(elapsed * 2.2)) * 0.45;
    }
    if (this.emberMesh) {
      this.emberMat.emissiveIntensity = 2.2 + Math.sin(elapsed * 9.0) * 0.55;
    }
    for (let i = 0; i < this.beltChunks.length; i++) {
      const cyc = (this.drillPhase + i / this.beltChunks.length) % 1;
      this.beltChunks[i].position.set(0, 0.34 + cyc * 0.54, 0.72 - cyc * 1.44);
      this.beltChunks[i].rotation.x += dt * 2.2 * sp;
    }
    const showDust = sp > 0.18 && this.roofOpenFactor > 0.2;
    for (const dp of this.dustPuffs) {
      dp.mesh.visible = showDust;
      if (!showDust) continue;
      const cyc = (this.machinePhase * 3.6 + dp.phase) % 1;
      dp.mesh.position.set(
        Math.sin(cyc * 9 + dp.phase * 10) * 0.4,
        0.65 + Math.sin(cyc * Math.PI) * 0.46,
        -0.12 + cyc * 0.42
      );
      dp.mesh.scale.setScalar(0.65 + Math.sin(cyc * Math.PI) * 0.75);
    }

    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.65);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 3.6);
      this.pulseRingMat.opacity = (1 - this.pulseTimer) * 0.72;
    } else {
      this.pulseRing.visible = false;
    }
    if (this.outputPop < 1) {
      this.outputPop = Math.min(1, this.outputPop + dt * 3.2);
      const b = 1 + Math.sin(this.outputPop * Math.PI) * 0.14;
      this.coalStackGroup.scale.set(b, b, b);
    } else if (this.coalStackGroup.scale.x !== 1) {
      this.coalStackGroup.scale.set(1, 1, 1);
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

    const warmthGlow: Record<WarmthBand, number> = { warm: 2.1, chilly: 1.5, cold: 0.8, freezing: 0.35 };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}

/**
 * Modern 3D Coal Refinery / Coking & Briquette Works Actor:
 * - Brick-red & soot-slate industrial hall with twin copper-rimmed smokestacks,
 *   copper condenser dome (Lv.3), steel interior pilasters, safety hazard stripes,
 *   floor grating walkways & pulsing amber beacon!
 * - 4 precision-grounded animated refining machines + SCADA control console:
 *   1. Rotary Coking Kiln Drum (trunnion rollers, ribbed fins, drive gear + motor, feed hopper!)
 *   2. Copper Steam Scrubber Tower (sight-glass tube, ladder, bolted hatch, gauge, relief valve!)
 *   3. Hydraulic Briquette Molding Press (4-column frame, piston ram, flywheel, slatted roller conveyor!)
 *   4. Steel-Rimmed Quench Basin (shimmering coolant, basket, drain valve!) -> Tiered Braced Storage Rack!
 *   5. Angled Industrial SCADA Console (sweeping gauge needles, live LED status bar, throttles, conduits!)
 * - Zero extra PointLights!
 */
export class CoalRefineryActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly refinedStackGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly brickMat: THREE.MeshStandardMaterial;
  private readonly steelMat: THREE.MeshStandardMaterial;
  private readonly darkSteelMat: THREE.MeshStandardMaterial;
  private readonly roofMat: THREE.MeshStandardMaterial;
  private readonly copperMat: THREE.MeshStandardMaterial;
  private readonly hazardMat: THREE.MeshStandardMaterial;
  private readonly coolantMat: THREE.MeshStandardMaterial;
  private readonly briquetteMat: THREE.MeshStandardMaterial;
  private readonly ledGreenMat: THREE.MeshStandardMaterial;
  private readonly ledAmberMat: THREE.MeshStandardMaterial;
  private readonly valveRedMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly steamMat: THREE.MeshBasicMaterial;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private kilnDrum: THREE.Object3D | null = null;
  private kilnGear: THREE.Object3D | null = null;
  private pressRam: THREE.Object3D | null = null;
  private pressFlywheel: THREE.Object3D | null = null;
  private hotCenterBriqMat: THREE.MeshStandardMaterial | null = null;
  private conveyorRollers: THREE.Mesh[] = [];
  private movingBriquettes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];
  private gaugeNeedle: THREE.Object3D | null = null;
  private consoleNeedles: THREE.Object3D[] = [];
  private reliefValve: THREE.Object3D | null = null;
  private warningBeaconMat: THREE.MeshStandardMaterial | null = null;
  private sightGlassMesh: THREE.Mesh | null = null;
  private quenchWaterMesh: THREE.Mesh | null = null;
  private emberMesh: THREE.Mesh | null = null;
  private steamPuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];
  private quenchSteamPuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];
  private machinePhase = 0;
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: CoalRefineryUpgradeState;
  private lastRefinedTier = -1;
  private workSpinFactor = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private roofOpenFactor = 0;
  private chimneyLocalPos = new THREE.Vector3(2.25, 6.38, -1.2);

  private popTimers: Record<CoalRefineryUpgradeKey, number> = {
    kiln: 1,
    press: 1,
    scrubber: 1,
    hearth: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<CoalRefineryUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      CoalRefineryUpgradeKey,
      { group: THREE.Group; mat: THREE.MeshStandardMaterial; ringMat: THREE.MeshBasicMaterial; baseY: number }
    >
  > = {};

  constructor(data: CoalRefineryData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.7, data.z);

    this.brickMat = new THREE.MeshStandardMaterial({ color: 0x7c3c2e, roughness: 0.88 });
    this.steelMat = new THREE.MeshStandardMaterial({ color: 0x5c6673, roughness: 0.36, metalness: 0.72 });
    this.darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.45, metalness: 0.65 });
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.72, metalness: 0.35 });
    this.copperMat = new THREE.MeshStandardMaterial({ color: 0xc27746, roughness: 0.34, metalness: 0.78 });
    this.hazardMat = new THREE.MeshStandardMaterial({ color: 0xd9a12b, roughness: 0.62 });
    this.coolantMat = new THREE.MeshStandardMaterial({
      color: 0x3ec6cf,
      emissive: 0x167885,
      emissiveIntensity: 0.55,
      roughness: 0.16,
      metalness: 0.25
    });
    this.briquetteMat = new THREE.MeshStandardMaterial({
      color: 0x25272d,
      emissive: 0x6b2c0a,
      emissiveIntensity: 0.38,
      roughness: 0.55,
      metalness: 0.38
    });
    this.ledGreenMat = new THREE.MeshStandardMaterial({
      color: 0x52e695,
      emissive: 0x20b563,
      emissiveIntensity: 1.8
    });
    this.ledAmberMat = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xe67e1e,
      emissiveIntensity: 1.8
    });
    this.valveRedMat = new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.5 });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffdea0,
      emissive: 0xff8a24,
      emissiveIntensity: 2.1
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa03b,
      emissive: 0xff5a12,
      emissiveIntensity: 3.0
    });
    this.steamMat = new THREE.MeshBasicMaterial({
      color: 0xe6edf4,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.refinedStackGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xff9b4a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.66, 24), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0, 0.56, 0.1);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.35, 0.08, 6.35)),
      new THREE.LineBasicMaterial({ color: 0xe68448, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.35);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
    this.rebuildRefinedStacks(data.refinedCoalStock);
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
    const c = base.clone();
    this.roofMats.push(c);
    return c;
  }

  private buildUpgradeBeacons(): void {
    const anchors: Record<CoalRefineryUpgradeKey, [number, number, number]> = {
      kiln: [-1.75, 2.42, -1.04],
      press: [-1.68, 2.38, 1.04],
      scrubber: [-0.02, 2.52, -1.04],
      hearth: [2.1, 2.35, 0.56],
      exterior: [0.25, 2.8, 2.55]
    };
    for (const k of ['kiln', 'press', 'scrubber', 'hearth', 'exterior'] as CoalRefineryUpgradeKey[]) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffb36b,
        emissive: 0xe66a2e,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.92
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 4), mat);
      cone.position.y = 0.08;
      g.add(cone);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffaa5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.18;
      g.add(ring);
      g.traverse((ch) => {
        ch.userData = { pickType: 'refinery_beacon', refineryId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private tagStation(group: THREE.Group, key: CoalRefineryUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'refinery_item', refineryId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: CoalRefineryUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];
    this.warningBeaconMat = null;

    const m = this.mats;
    const rBrick = this.cloneRoofMat(this.brickMat);
    const rRoof = this.cloneRoofMat(this.roofMat);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rCopper = this.cloneRoofMat(this.copperMat);
    const rIron = this.cloneRoofMat(m.iron);

    const bodyW = 6.75;
    const bodyD = 4.9;
    const bodyH = 2.4;
    const wallT = 0.22;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.25;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.26, floorY, bodyD + 0.26), m.stone);
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.3, 0.05, bodyD - 0.3), m.stone);
    floor.position.set(0, floorY + 0.025, 0);
    floor.receiveShadow = true;
    this.shellGroup.add(floor);

    // Interior lower steel wainscoting kickplates wrapping all 3 walls!
    const wainH = 0.68;
    const wainBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.44, wainH, 0.06), this.darkSteelMat);
    wainBack.position.set(0, floorY + wainH / 2, -bodyD / 2 + wallT + 0.03);
    this.shellGroup.add(wainBack);
    const wainL = new THREE.Mesh(new THREE.BoxGeometry(0.06, wainH, bodyD - 0.44), this.darkSteelMat);
    wainL.position.set(-bodyW / 2 + wallT + 0.03, floorY + wainH / 2, 0);
    this.shellGroup.add(wainL);
    const wainR = new THREE.Mesh(new THREE.BoxGeometry(0.06, wainH, bodyD - 0.44), this.darkSteelMat);
    wainR.position.set(bodyW / 2 - wallT - 0.03, floorY + wainH / 2, 0);
    this.shellGroup.add(wainR);

    // Recessed steel floor grating walkway + industrial amber hazard borders + overhead LED bar!
    const grateWalk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.015, 0.62), this.darkSteelMat);
    grateWalk.position.set(0, floorY + 0.058, 0.04);
    this.shellGroup.add(grateWalk);
    const refLed = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 1.4, 0.045, 0.06), m.ledWarm);
    refLed.position.set(0, floorY + bodyH - 0.16, -bodyD / 2 + wallT + 0.05);
    this.shellGroup.add(refLed);
    const refFrontLed = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.5, 0.045, 0.05), m.ledWarm);
    refFrontLed.position.set(0, floorY + bodyH - 0.14, bodyD / 2 + 0.04);
    this.shellGroup.add(refFrontLed);
    for (const hz of [[-1.78, -1.04, 2.02, 1.24], [-1.68, 1.04, 1.56, 1.08]] as Array<[number, number, number, number]>) {
      const [hx, hzPos, hw, hd] = hz;
      const border = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.014, hd), this.hazardMat);
      border.position.set(hx, floorY + 0.055, hzPos);
      this.shellGroup.add(border);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(hw - 0.14, 0.016, hd - 0.14), m.stone);
      inner.position.set(hx, floorY + 0.056, hzPos);
      this.shellGroup.add(inner);
    }

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.brickMat);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.brickMat);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, 0);
    this.shellGroup.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.brickMat);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, 0);
    this.shellGroup.add(rightWall);

    const doorOpenW = 1.52;
    const fLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.brickMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fLeft);
    const fRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.brickMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fRight);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.14, 0.44, wallT + 0.04), this.darkSteelMat);
    lintel.position.set(doorX, floorY + bodyH - 0.22, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    // Steel structural corner & mid-wall pilasters!
    for (const cx of [-bodyW / 2, bodyW / 2]) {
      for (const cz of [-bodyD / 2, bodyD / 2]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, bodyH + 0.08, 0.28),
          u.exterior >= 2 ? this.copperMat : this.darkSteelMat
        );
        post.position.set(cx, wallY, cz);
        this.shellGroup.add(post);
      }
    }
    for (const px of [-1.25, 1.05]) {
      const midP = new THREE.Mesh(new THREE.BoxGeometry(0.14, bodyH, 0.12), this.darkSteelMat);
      midP.position.set(px, wallY, -bodyD / 2 + wallT + 0.06);
      this.shellGroup.add(midP);
    }

    // Pulsing amber industrial safety beacon mounted cleanly on back-left pilaster!
    this.warningBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xff8814,
      emissiveIntensity: 1.8
    });
    const beaconMount = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), this.darkSteelMat);
    beaconMount.position.set(-3.08, floorY + 2.02, -2.08);
    this.shellGroup.add(beaconMount);
    const beaconBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 8), this.warningBeaconMat);
    beaconBulb.position.set(-3.08, floorY + 2.12, -2.08);
    this.shellGroup.add(beaconBulb);

    const winL = createIndWindow(0.84, 0.78, m.iron, this.windowMat);
    winL.position.set(-1.95, 1.62, bodyD / 2 + 0.02);
    this.shellGroup.add(winL);
    const winR = createIndWindow(0.84, 0.78, m.iron, this.windowMat);
    winR.position.set(2.25, 1.62, bodyD / 2 + 0.02);
    this.shellGroup.add(winR);

    // Loading Dock & twin front door amber sconces!
    const dock = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.24, 1.05), m.stone);
    dock.position.set(doorX, 0.12, bodyD / 2 + 0.52);
    this.shellGroup.add(dock);
    for (const gx of [doorX - 0.9, doorX + 0.9]) {
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), this.windowMat);
      lamp.position.set(gx, floorY + 1.86, bodyD / 2 + 0.14);
      this.shellGroup.add(lamp);
    }

    const gableH = 1.75;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-bodyD / 2, 0);
    gableShape.lineTo(bodyD / 2, 0);
    gableShape.lineTo(0, gableH);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, { depth: bodyW - 0.08, bevelEnabled: false });
    gableGeom.rotateY(Math.PI / 2);
    gableGeom.translate(-(bodyW - 0.08) / 2, floorY + bodyH, 0);
    this.roofGroup.add(new THREE.Mesh(gableGeom, rBrick));

    const slopeLen = 3.45;
    const roofW = bodyW + 0.68;
    const pitch = Math.atan2(gableH, bodyD / 2);
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.14, slopeLen), rRoof);
      slope.position.set(0, 3.68, side * 1.34);
      slope.rotation.x = side * pitch;
      slope.castShadow = true;
      this.roofGroup.add(slope);
      const snow = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.06, 0.18, slopeLen - 0.12), rSnow);
      snow.position.set(0, 3.82, side * 1.38);
      snow.rotation.x = side * pitch;
      this.roofGroup.add(snow);
    }

    for (const sx of [1.45, 2.25]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.35, 8), rIron);
      stack.position.set(sx, 5.15, -1.2);
      this.roofGroup.add(stack);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 5, 10), rCopper);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(sx, 6.28, -1.2);
      this.roofGroup.add(rim);
    }
    this.chimneyLocalPos.set(2.25, 6.38, -1.2);

    if (u.exterior >= 3) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), rCopper);
      dome.position.set(-0.4, 4.72, 0);
      this.roofGroup.add(dome);
    }

    const tagObj = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'refinery', refineryId: this.id };
      });
    };
    tagObj(this.shellGroup);
    tagObj(this.roofGroup);
  }

  private rebuildInterior(u: CoalRefineryUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.steamPuffs = [];
    this.kilnDrum = null;
    this.kilnGear = null;
    this.pressRam = null;
    this.pressFlywheel = null;
    this.hotCenterBriqMat = null;
    this.conveyorRollers = [];
    this.movingBriquettes = [];
    this.gaugeNeedle = null;
    this.consoleNeedles = [];
    this.reliefValve = null;
    this.sightGlassMesh = null;
    this.quenchWaterMesh = null;
    this.emberMesh = null;
    this.quenchSteamPuffs = [];

    const floorY = 0.53;
    const m = this.mats;

    // --- MACHINE 1: ROTARY COKING KILN DRUM, TRUNNION ROLLERS, MOTOR & FEED HOPPER ---
    const kiln = new THREE.Group();
    kiln.position.set(-1.78, floorY, -1.04);

    // Chamfered stone cradle & steel trunnion roller bearings
    const kBase = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.28, 0.96), m.stone);
    kBase.position.y = 0.14;
    kiln.add(kBase);
    for (const tx of [-0.48, 0.48]) {
      for (const tz of [-0.32, 0.32]) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 8), this.steelMat);
        roller.rotation.x = Math.PI / 2;
        roller.position.set(tx, 0.34, tz);
        kiln.add(roller);
      }
    }

    // Rotating drum with copper hoop bands & 6 longitudinal steel lifter fins!
    const drumGrp = new THREE.Group();
    drumGrp.position.set(0, 0.76, 0);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.48, 14), this.darkSteelMat);
    drum.rotation.z = Math.PI / 2;
    drumGrp.add(drum);
    for (const rx of [-0.48, 0, 0.48]) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.435, 0.04, 6, 14),
        u.kiln >= 2 ? this.copperMat : m.brass
      );
      band.rotation.y = Math.PI / 2;
      band.position.x = rx;
      drumGrp.add(band);
    }
    for (let fi = 0; fi < 6; fi++) {
      const ang = (fi / 6) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.05, 0.06), this.steelMat);
      fin.position.set(0, Math.sin(ang) * 0.42, Math.cos(ang) * 0.42);
      fin.rotation.x = ang;
      drumGrp.add(fin);
    }
    kiln.add(drumGrp);
    this.kilnDrum = drumGrp;

    // Toothed brass drive gear + side electric/steam pinion motor housing!
    const kGear = new THREE.Group();
    kGear.position.set(-0.78, 0.76, 0);
    const gRim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 6, 14), this.copperMat);
    gRim.rotation.y = Math.PI / 2;
    kGear.add(gRim);
    for (let si = 0; si < 3; si++) {
      const spk = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.88, 0.045), this.steelMat);
      spk.rotation.x = (si * Math.PI) / 3;
      kGear.add(spk);
    }
    kiln.add(kGear);
    this.kilnGear = kGear;

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 10), this.steelMat);
    motor.rotation.x = Math.PI / 2;
    motor.position.set(-0.82, 0.36, 0.44);
    kiln.add(motor);

    // Raw coal intake hopper funnel mounted cleanly above kiln left shoulder
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.1, 0.34, 4), this.steelMat);
    feed.rotation.y = Math.PI / 4;
    feed.position.set(-0.62, 1.32, 0);
    kiln.add(feed);

    // Glowing furnace ember end viewport!
    const glowEnd = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 12), this.emberMat);
    glowEnd.rotation.z = Math.PI / 2;
    glowEnd.position.set(0.75, 0.76, 0);
    kiln.add(glowEnd);
    this.emberMesh = glowEnd;

    // Grounded vertical exhaust riser -> overhead copper manifold -> bolted flange on scrubber!
    const exhaustRiser = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.56, 8), this.copperMat);
    exhaustRiser.position.set(0.08, 1.18, 0);
    kiln.add(exhaustRiser);
    const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 1.56, 8), this.copperMat);
    manifold.rotation.z = Math.PI / 2;
    manifold.position.set(0.84, 1.44, 0);
    kiln.add(manifold);
    const flange = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.024, 6, 10), m.brass);
    flange.rotation.y = Math.PI / 2;
    flange.position.set(1.42, 1.44, 0);
    kiln.add(flange);

    this.tagStation(kiln, 'kiln');
    this.interiorGroup.add(kiln);
    this.stationGroups.kiln = kiln;

    // --- MACHINE 2: MODERN COPPER STEAM SCRUBBER TOWER (back-center x = -0.02, z = -1.04) ---
    const scrub = new THREE.Group();
    scrub.position.set(-0.02, floorY, -1.04);
    const tankH = u.scrubber >= 2 ? 1.88 : 1.56;
    const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.1, 14), this.darkSteelMat);
    baseFlange.position.y = 0.05;
    scrub.add(baseFlange);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.46, tankH, 14), this.copperMat);
    tank.position.y = tankH / 2 + 0.08;
    scrub.add(tank);
    for (const ry of [0.36, 0.96, tankH - 0.12]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.026, 6, 14), m.brass);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = ry;
      scrub.add(hoop);
    }
    // Vertical glowing cyan sight-glass liquid level tube on front-right!
    const sgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 7), this.coolantMat);
    sgTube.position.set(0.32, 0.78, 0.34);
    scrub.add(sgTube);
    this.sightGlassMesh = sgTube;
    // Side vertical steel maintenance ladder!
    for (const lz of [-0.08, 0.08]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, tankH, 5), this.steelMat);
      rail.position.set(0.5, tankH / 2 + 0.08, lz);
      scrub.add(rail);
    }
    for (let ri = 0; ri < 5; ri++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.18), this.steelMat);
      rung.position.set(0.5, 0.3 + ri * 0.32, 0);
      scrub.add(rung);
    }
    // Recessed brass pressure gauge + animated needle!
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 10), m.snowRoof);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(-0.08, 1.18, 0.45);
    scrub.add(dial);
    const needle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.095, 0.02), this.valveRedMat);
    needle.position.set(-0.08, 1.18, 0.48);
    scrub.add(needle);
    this.gaugeNeedle = needle;
    // Bobbing brass safety pressure relief valve!
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.18, 8), m.brass);
    valve.position.set(0, tankH + 0.16, 0);
    scrub.add(valve);
    this.reliefValve = valve;
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 5), this.steamMat);
      puff.position.set(0, tankH + 0.28 + s * 0.2, 0);
      scrub.add(puff);
      this.steamPuffs.push({ mesh: puff, baseX: 0, baseY: tankH + 0.24, baseZ: 0, phase: s * 0.33 });
    }
    this.tagStation(scrub, 'scrubber');
    this.interiorGroup.add(scrub);
    this.stationGroups.scrubber = scrub;

    // --- MODERN ANGLED SCADA / BOILER CONTROL CONSOLE (back-right x = +1.85, z = -1.78) ---
    const ctrl = new THREE.Group();
    ctrl.position.set(1.85, floorY, -1.78);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.24, 0.46), this.darkSteelMat);
    cab.position.y = 0.62;
    ctrl.add(cab);
    const deskFace = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.42), this.steelMat);
    deskFace.position.set(0, 0.86, 0.24);
    deskFace.rotation.x = 0.38;
    ctrl.add(deskFace);
    // 3 White circular pressure dials with live sweeping crimson needles!
    for (let g = 0; g < 3; g++) {
      const gx = -0.46 + g * 0.46;
      const gDial = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 12), m.snowRoof);
      gDial.rotation.x = Math.PI / 2;
      gDial.position.set(gx, 1.06, 0.24);
      ctrl.add(gDial);
      const gNdl = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.085, 0.02), this.valveRedMat);
      gNdl.position.set(gx, 1.06, 0.265);
      ctrl.add(gNdl);
      this.consoleNeedles.push(gNdl);
      // Brass throttle lever on angled console desk
      const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 6), m.brass);
      lever.position.set(gx, 0.96, 0.29);
      lever.rotation.x = 0.35;
      ctrl.add(lever);
      // Glowing live LED status pill!
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 6, 5),
        g === 1 ? this.ledAmberMat : this.ledGreenMat
      );
      led.position.set(gx, 0.72, 0.245);
      ctrl.add(led);
    }
    // Red emergency shutoff wheel on right side of console
    const eWheel = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 10), this.valveRedMat);
    eWheel.position.set(0.56, 0.56, 0.25);
    ctrl.add(eWheel);
    // Grounded copper conduit pipe running straight along back wall to scrubber!
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.38, 7), this.copperMat);
    conduit.rotation.z = Math.PI / 2;
    conduit.position.set(-1.38, 0.28, -0.05);
    ctrl.add(conduit);
    // Industrial oil/lubricant barrel neatly beside console
    const oilBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.62, 10), this.steelMat);
    oilBarrel.position.set(1.06, 0.31, 0.05);
    ctrl.add(oilBarrel);
    const oBand = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.015, 5, 10), this.hazardMat);
    oBand.rotation.x = Math.PI / 2;
    oBand.position.set(1.06, 0.42, 0.05);
    ctrl.add(oBand);
    this.interiorGroup.add(ctrl);

    // --- MACHINE 3: MODERN HYDRAULIC BRIQUETTE PRESS & SLATTED ROLLER CONVEYOR ---
    const press = new THREE.Group();
    press.position.set(-1.68, floorY, 1.04);

    const pBed = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.52, 0.84), this.darkSteelMat);
    pBed.position.y = 0.26;
    press.add(pBed);
    // 4 steel/copper hydraulic guide columns + crown crossbeam!
    for (const px of [-0.46, 0.46]) {
      for (const pz of [-0.32, 0.32]) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 1.08, 8),
          u.press >= 2 ? this.copperMat : this.steelMat
        );
        col.position.set(px, 1.04, pz);
        press.add(col);
      }
    }
    // Open twin-rail steel arch crown so the plunging brass ram & hot briquette stay 100% VISIBLE!
    for (const pz of [-0.32, 0.32]) {
      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.11, 0.1), this.steelMat);
      archBeam.position.set(0, 1.56, pz);
      press.add(archBeam);
    }
    const centerBridge = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.72), this.steelMat);
    centerBridge.position.set(0, 1.56, 0);
    press.add(centerBridge);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.34, 10), m.brass);
    piston.position.y = 1.38;
    press.add(piston);
    const ram = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.2, 0.44),
      u.press === 3 ? m.brass : this.copperMat
    );
    ram.position.set(0, 1.18, 0);
    press.add(ram);
    this.pressRam = ram;

    // Spinning side flywheel!
    const fw = new THREE.Group();
    fw.position.set(-0.66, 0.66, 0);
    const fwRim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.036, 6, 12), this.copperMat);
    fwRim.rotation.y = Math.PI / 2;
    fw.add(fwRim);
    const fwBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.04), this.steelMat);
    fw.add(fwBar);
    press.add(fw);
    this.pressFlywheel = fw;

    // Glowing molten center briquette under the hydraulic stamp!
    const hotMat = this.briquetteMat.clone();
    hotMat.emissive.setHex(0xff5e14);
    hotMat.emissiveIntensity = 1.65;
    this.hotCenterBriqMat = hotMat;
    const hotBriq = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.085, 6), hotMat);
    hotBriq.position.set(0, 0.56, 0);
    press.add(hotBriq);

    // Framed Slatted Roller Conveyor with SPINNING steel guide rollers -> Quench Basin!
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 0.38), this.darkSteelMat);
    tray.position.set(1.06, 0.48, 0);
    press.add(tray);
    for (const rz of [-0.21, 0.21]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.11, 0.04), this.hazardMat);
      rail.position.set(1.06, 0.53, rz);
      press.add(rail);
    }
    for (let li = 0; li < 2; li++) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.34), this.steelMat);
      leg.position.set(0.75 + li * 0.64, 0.23, 0);
      press.add(leg);
    }
    for (let ri = 0; ri < 5; ri++) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 7), this.steelMat);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(0.5 + ri * 0.26, 0.52, 0);
      press.add(roller);
      this.conveyorRollers.push(roller);
    }
    for (let b = 0; b < 3; b++) {
      const bMat = this.briquetteMat.clone();
      const mb = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.075, 6), bMat);
      mb.position.set(0.45 + b * 0.36, 0.58, 0);
      press.add(mb);
      this.movingBriquettes.push({ mesh: mb, mat: bMat });
    }
    this.tagStation(press, 'press');
    this.interiorGroup.add(press);
    this.stationGroups.press = press;

    // --- MACHINE 4: STEEL-RIMMED QUENCH COOLANT BASIN (x = +0.18, z = +1.04) ---
    const quench = new THREE.Group();
    quench.position.set(0.18, floorY, 1.04);
    const trough = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.48, 0.66), m.stone);
    trough.position.y = 0.24;
    quench.add(trough);
    const rimBar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.7), this.steelMat);
    rimBar.position.y = 0.48;
    quench.add(rimBar);
    const water = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.5), this.coolantMat);
    water.position.y = 0.5;
    quench.add(water);
    this.quenchWaterMesh = water;
    // Synchronized cooling steam burst puffs right where hot briquettes plunge in!
    for (let qs = 0; qs < 3; qs++) {
      const qp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 5, 5), this.steamMat);
      qp.position.set(-0.26 + qs * 0.08, 0.62, 0);
      quench.add(qp);
      this.quenchSteamPuffs.push({
        mesh: qp,
        baseX: -0.28 + (qs % 2) * 0.14,
        baseY: 0.54,
        baseZ: (qs - 1) * 0.08,
        phase: qs * 0.33
      });
    }
    // Brass drain valve on front face
    const dValve = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 5, 8), this.valveRedMat);
    dValve.position.set(0.32, 0.22, 0.35);
    quench.add(dValve);
    this.tagStation(quench, 'hearth');
    this.interiorGroup.add(quench);

    // --- TIERED STEEL-BRACED BRIQUETTE STORAGE RACK (right wing x = +2.10, z = +0.56) ---
    const rackGrp = new THREE.Group();
    rackGrp.position.set(2.1, floorY, 0.56);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 1.54), m.darkTimber);
    deck.position.y = 0.08;
    rackGrp.add(deck);
    // Steel edge trim framing the pallet platform
    for (const sz of [-0.76, 0.76]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.08, 0.06), this.hazardMat);
      trim.position.set(0, 0.12, sz);
      rackGrp.add(trim);
    }
    // 4 heavy copper-clad corner rack posts + upper beam frame!
    for (const rx of [-0.84, 0.84]) {
      for (const rz of [-0.72, 0.72]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.18, 0.085), this.copperMat);
        post.position.set(rx, 0.59, rz);
        rackGrp.add(post);
      }
    }
    for (const rz of [-0.72, 0.72]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.06, 0.07), this.steelMat);
      beam.position.set(0, 1.16, rz);
      rackGrp.add(beam);
    }
    // Staged steel-banded starter freight crate so rack never looks bare!
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.46), this.darkSteelMat);
    crate.position.set(0.52, 0.33, -0.38);
    rackGrp.add(crate);
    const cBand = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.05, 0.48), this.copperMat);
    cBand.position.set(0.52, 0.33, -0.38);
    rackGrp.add(cBand);
    this.interiorGroup.add(rackGrp);
  }

  private rebuildRefinedStacks(refinedCoalStock: number): void {
    const tier = Math.min(12, Math.max(2, Math.ceil(refinedCoalStock / 3)));
    if (tier === this.lastRefinedTier) return;
    this.lastRefinedTier = tier;
    disposeGroupGeometries(this.refinedStackGroup);

    const floorY = 0.72;
    for (let i = 0; i < tier; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3) % 2;
      const layer = Math.floor(i / 6);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 6), this.briquetteMat);
      stack.position.set(1.56 + col * 0.48, floorY + layer * 0.26, 0.22 + row * 0.54);
      this.refinedStackGroup.add(stack);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.015, 5, 6), this.copperMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(1.56 + col * 0.48, floorY + layer * 0.26, 0.22 + row * 0.54);
      this.refinedStackGroup.add(strap);
    }
  }

  update(
    dt: number,
    elapsed: number,
    data: CoalRefineryData,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<CoalRefineryUpgradeKey, boolean>
  ): void {
    const keys: CoalRefineryUpgradeKey[] = ['kiln', 'press', 'scrubber', 'hearth', 'exterior'];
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
    this.rebuildRefinedStacks(data.refinedCoalStock);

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

    // Smooth continuous motion: full turbo when manned+fed, steady cycle when manned, warm pilot hum when idle!
    const targetSpeed =
      data.insideCount > 0
        ? data.rawCoalInput >= 3
          ? 1.0
          : 0.68
        : data.rawCoalInput > 0
        ? 0.28
        : 0.18;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      targetSpeed,
      1 - Math.exp(-3.6 * dt)
    );
    const sp = this.workSpinFactor;
    const active = sp > 0.45;
    this.machinePhase += dt * sp;

    if (this.kilnDrum) this.kilnDrum.rotation.x += dt * 4.4 * sp;
    if (this.kilnGear) this.kilnGear.rotation.x -= dt * 4.4 * sp;
    if (this.pressFlywheel) this.pressFlywheel.rotation.x += dt * 8.2 * sp;
    for (const r of this.conveyorRollers) r.rotation.y -= dt * 6.5 * sp;

    if (this.reliefValve) {
      this.reliefValve.position.y =
        (data.upgrades.scrubber >= 2 ? 2.04 : 1.72) + Math.abs(Math.sin(this.machinePhase * 8.5)) * 0.065 * sp;
    }

    // Phase-locked hydraulic press stroke & glowing hot briquette compression!
    const stroke = 0.5 + 0.5 * Math.sin(this.machinePhase * 4.2);
    if (this.pressRam) {
      this.pressRam.position.y = 1.2 - stroke * 0.44;
    }
    if (this.hotCenterBriqMat) {
      this.hotCenterBriqMat.emissiveIntensity = 0.65 + stroke * 2.1 * sp;
    }

    // Moving briquettes COOL from bright molten orange-amber -> dark glossy anthracite into quench tank!
    for (let i = 0; i < this.movingBriquettes.length; i++) {
      const b = this.movingBriquettes[i];
      const cyc = (this.machinePhase * 0.52 + i / this.movingBriquettes.length) % 1;
      b.mesh.position.x = 0.36 + cyc * 1.26;
      b.mesh.position.y = cyc > 0.88 ? 0.58 - (cyc - 0.88) * 1.4 : 0.585;
      const heat = Math.max(0, 1 - cyc * 1.25);
      b.mat.emissive.setHex(heat > 0.2 ? 0xff5a12 : 0x5c260a);
      b.mat.emissiveIntensity = 0.22 + heat * 1.9 * sp;
    }

    // Rippling cyan coolant bath + synchronized quench steam bursts!
    if (this.quenchWaterMesh) {
      this.quenchWaterMesh.position.y = 0.5 + Math.sin(elapsed * 4.2) * 0.012;
      this.coolantMat.emissiveIntensity = 0.42 + Math.sin(elapsed * 5.4) * 0.16 + sp * 0.22;
    }
    if (this.sightGlassMesh) {
      this.sightGlassMesh.scale.y = 0.78 + Math.sin(elapsed * 2.6) * 0.18;
    }
    for (const qp of this.quenchSteamPuffs) {
      const cyc = (this.machinePhase * 0.85 + qp.phase) % 1;
      qp.mesh.position.set(qp.baseX, qp.baseY + cyc * 0.44, qp.baseZ);
      qp.mesh.scale.setScalar(0.55 + Math.sin(cyc * Math.PI) * 0.9);
      qp.mesh.visible = sp > 0.22 && this.roofOpenFactor > 0.2;
    }

    if (this.gaugeNeedle) {
      this.gaugeNeedle.rotation.z = Math.sin(this.machinePhase * 5.8) * (0.18 + sp * 0.78);
    }
    for (let i = 0; i < this.consoleNeedles.length; i++) {
      this.consoleNeedles[i].rotation.z =
        Math.sin(this.machinePhase * (3.8 + i * 1.1) + i) * (0.2 + sp * 0.68);
    }
    if (this.warningBeaconMat) {
      this.warningBeaconMat.emissiveIntensity = active
        ? 1.0 + Math.abs(Math.sin(elapsed * 5.4)) * 1.9
        : 0.45 + Math.abs(Math.sin(elapsed * 2.2)) * 0.5;
    }
    if (this.emberMesh) {
      this.emberMat.emissiveIntensity = 2.1 + Math.sin(elapsed * 9.0) * 0.55 + sp * 0.6;
    }
    for (const st of this.steamPuffs) {
      const cyc = (elapsed * (0.42 + sp * 0.55) + st.phase) % 1;
      st.mesh.position.set(st.baseX, st.baseY + cyc * 0.62, st.baseZ);
      st.mesh.scale.setScalar(0.75 + cyc * 0.95);
    }

    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.65);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 3.6);
      this.pulseRingMat.opacity = (1 - this.pulseTimer) * 0.72;
    } else {
      this.pulseRing.visible = false;
    }
    if (this.outputPop < 1) {
      this.outputPop = Math.min(1, this.outputPop + dt * 3.2);
      const b = 1 + Math.sin(this.outputPop * Math.PI) * 0.14;
      this.refinedStackGroup.scale.set(b, b, b);
    } else if (this.refinedStackGroup.scale.x !== 1) {
      this.refinedStackGroup.scale.set(1, 1, 1);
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

    const warmthGlow: Record<WarmthBand, number> = { warm: 2.2, chilly: 1.55, cold: 0.85, freezing: 0.4 };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
