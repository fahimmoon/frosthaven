import * as THREE from 'three';
import {
  ExportHouseData,
  ExportUpgradeKey,
  ExportUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

// Clear walkway packing & desk slots inside the expanded 7.15 × 5.15 m Grand Export Exchange!
export const EXPORT_WORK_SLOTS: Array<{ x: number; z: number; rotY: number }> = [
  { x: -1.55, z: -0.05, rotY: Math.PI }, // packing bench 1 (clear of bench z <= -0.58)
  { x: -1.55, z: 0.12, rotY: 0 }, // packing bench 2 (clear of bench z >= +0.58)
  { x: 0.25, z: 0.52, rotY: Math.PI / 2 }, // staging crates in right freight rack
  { x: 1.85, z: -0.78, rotY: Math.PI } // clerk desk & gold manifest ledger
];

const RING_INNER = 8.4;
const RING_MID = 24.8;
const RING_OUTER = 40.4;
const AVENUE_ANGLES = [
  Math.PI * 0.25,
  Math.PI * 0.75,
  Math.PI * 1.25,
  Math.PI * 1.75
];

function wrapDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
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

function createDepotWindow(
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
  return g;
}

function buildExportCrate(
  w: number,
  h: number,
  d: number,
  woodMat: THREE.Material,
  strapMat: THREE.Material,
  labelMat?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
  box.position.y = h / 2;
  box.castShadow = true;
  g.add(box);
  // Horizontal iron/leather binding bands
  const strap1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.032, 0.048, d + 0.032), strapMat);
  strap1.position.y = h * 0.24;
  g.add(strap1);
  const strap2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.032, 0.048, d + 0.032), strapMat);
  strap2.position.y = h * 0.78;
  g.add(strap2);
  // Diagonal slat braces on front & back
  for (const sz of [-1, 1]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.052, 0.035), strapMat);
    cross.position.set(0, h / 2, sz * (d / 2 + 0.008));
    cross.rotation.z = sz * 0.62;
    g.add(cross);
  }
  // Vertical corner reinforcement rails
  for (const cx of [-w / 2, w / 2]) {
    for (const cz of [-d / 2, d / 2]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.05, h + 0.02, 0.05), strapMat);
      corner.position.set(cx, h / 2, cz);
      g.add(corner);
    }
  }
  // Crisp paper shipping manifest tag stamped on top/front
  if (labelMat) {
    const lblTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 0.015, d * 0.24), labelMat);
    lblTop.position.set(w * 0.16, h + 0.008, d * 0.12);
    g.add(lblTop);
    const lblFront = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, h * 0.22, 0.015), labelMat);
    lblFront.position.set(0, h * 0.52, d / 2 + 0.02);
    g.add(lblFront);
  }
  return g;
}

function buildMiniStagingChair(
  x: number,
  y: number,
  z: number,
  rotY: number,
  woodMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.28), woodMat);
  seat.position.y = 0.25;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.04), darkMat);
  back.position.set(0, 0.42, -0.12);
  g.add(back);
  for (const lx of [-0.1, 0.1]) {
    for (const lz of [-0.1, 0.1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.25, 0.038), darkMat);
      leg.position.set(lx, 0.125, lz);
      g.add(leg);
    }
  }
  return g;
}

function buildMiniStagingTable(
  x: number,
  y: number,
  z: number,
  woodMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.38), woodMat);
  top.position.y = 0.36;
  g.add(top);
  for (const lx of [-0.22, 0.22]) {
    for (const lz of [-0.13, 0.13]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.35, 0.042), darkMat);
      leg.position.set(lx, 0.175, lz);
      g.add(leg);
    }
  }
  return g;
}

interface HorseLegRig {
  upper: THREE.Group;
  lower: THREE.Group;
  phaseOffset: number;
}

interface HorseRig {
  root: THREE.Group;
  barrel: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  ears: THREE.Mesh[];
  legs: HorseLegRig[];
}

/**
 * High-precision 3D Horse-Drawn Export Vehicle!
 * - 2 anatomically sculpted draft horses (Bay Chestnut & Dapple Grey) with jointed 4-leg
 *   upper/lower diagonal trotting gait synced directly to ground travel distance (zero slide!)
 * - Full tack & harness: padded collars, bridles, brass bit, girth pads, draft tongue,
 *   neck yoke, whiffletree crossbar, side trace straps, and continuous reins to driver's hands!
 * - Steerable smaller front wheels + larger rear 8-spoke iron-rimmed wheels (zero slip!)
 * - Leaf springs, slatted sideboard cargo bed, retracted canvas hoops, carriage lanterns,
 *   suspension sway, and dynamic stenciled export crate cargo!
 */
export class ExportWagonActor {
  readonly group = new THREE.Group();
  private readonly chassisGroup = new THREE.Group();
  private readonly frontAxleGroup = new THREE.Group();
  private readonly cargoGroup = new THREE.Group();
  private readonly frontWheels: THREE.Object3D[] = [];
  private readonly rearWheels: THREE.Object3D[] = [];
  private readonly horses: HorseRig[] = [];

  private readonly dockPos = new THREE.Vector3();
  private readonly dockYaw: number;
  private readonly roadWaypoints: Array<{ x: number; z: number }> = [];
  private activePath: Array<{ x: number; z: number }> = [];
  private pathIdx = 0;

  private x = 0;
  private z = 0;
  private yaw = 0;
  private steerAngle = 0;
  private stridePhase = 0;
  private bouncePhase = 0;
  private loadedBoxes = 0;
  private lastDockedVisualBoxes = -1;
  private cityPauseTimer = 0;

  private readonly frontWheelRadius = 0.4;
  private readonly rearWheelRadius = 0.56;

  private readonly crateWoodMat = new THREE.MeshStandardMaterial({ color: 0xc99658, roughness: 0.8 });
  private readonly coalCrateMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.72, metalness: 0.3 });
  private readonly copperStrapMat = new THREE.MeshStandardMaterial({ color: 0xc27746, roughness: 0.4, metalness: 0.65 });
  private readonly coalLabelMat = new THREE.MeshStandardMaterial({ color: 0xf29a38, emissive: 0x994a0c, emissiveIntensity: 0.45 });
  private readonly strapMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c20,
    roughness: 0.55,
    metalness: 0.32
  });
  private readonly leatherMat = new THREE.MeshStandardMaterial({ color: 0x2b1e15, roughness: 0.7 });
  private readonly labelMat = new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.92 });
  private readonly hoofMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.65 });

  readonly exportId: string;

  constructor(data: ExportHouseData, mats: BuildingMaterials) {
    this.exportId = data.id;

    // Park cleanly along the road edge outside the Export House front loading dock
    const ringR = data.ring === 'inner' ? RING_INNER : data.radius > 40 ? RING_OUTER : RING_MID;
    const laneOffset = 0.56; // Right-hand driving lane offset!
    this.dockPos.set(Math.cos(data.angle) * (ringR + laneOffset), 0, Math.sin(data.angle) * (ringR + laneOffset));
    this.dockYaw = -data.angle;
    this.x = this.dockPos.x;
    this.z = this.dockPos.z;
    this.yaw = this.dockYaw;

    // Smooth dedicated road route strictly in Right-Hand Traffic Lane -> diagonal avenue -> past crater rim
    let bestAve = AVENUE_ANGLES[0];
    let bestDiff = Infinity;
    for (const ave of AVENUE_ANGLES) {
      const diff = Math.abs(wrapDelta(data.angle, ave));
      if (diff < bestDiff) {
        bestDiff = diff;
        bestAve = ave;
      }
    }
    const delta = wrapDelta(data.angle, bestAve);
    const ringLaneR = ringR + (delta >= 0 ? -laneOffset : laneOffset);
    const arcSteps = Math.max(2, Math.ceil(Math.abs(delta) / 0.16));
    for (let i = 1; i <= arcSteps; i++) {
      const a = data.angle + (delta * i) / arcSteps;
      this.roadWaypoints.push({ x: Math.cos(a) * ringLaneR, z: Math.sin(a) * ringLaneR });
    }
    // Right-hand lane offset heading outward along diagonal avenue
    const aveCos = Math.cos(bestAve);
    const aveSin = Math.sin(bestAve);
    const rLaneX = -aveSin * laneOffset;
    const rLaneZ = aveCos * laneOffset;
    if (ringR < RING_MID - 1) {
      this.roadWaypoints.push({ x: aveCos * RING_MID + rLaneX, z: aveSin * RING_MID + rLaneZ });
    }
    if (ringR < RING_OUTER - 1) {
      this.roadWaypoints.push({ x: aveCos * RING_OUTER + rLaneX, z: aveSin * RING_OUTER + rLaneZ });
    }
    this.roadWaypoints.push({ x: aveCos * 55.2 + rLaneX, z: aveSin * 55.2 + rLaneZ });
    this.roadWaypoints.push({ x: aveCos * 68 + rLaneX, z: aveSin * 68 + rLaneZ });
    this.roadWaypoints.push({ x: aveCos * 82 + rLaneX, z: aveSin * 82 + rLaneZ });

    this.buildWagonAndHorses(mats);
    const gy = getTerrainHeight(this.x, this.z);
    this.group.position.set(this.x, gy, this.z);
    this.group.rotation.y = this.yaw;

    this.group.traverse((ch) => {
      ch.userData = { pickType: 'export_house', exportId: this.exportId };
    });
  }

  private buildSpokedWheel(
    radius: number,
    rimMat: THREE.Material,
    woodMat: THREE.Material,
    hubMat: THREE.Material
  ): THREE.Group {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.045, 0.045, 8, 18), rimMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);
    const felloe = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.075, 0.036, 6, 18), woodMat);
    felloe.rotation.y = Math.PI / 2;
    wg.add(felloe);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.102, 0.18, 10), woodMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.21, 8), hubMat);
    cap.rotation.z = Math.PI / 2;
    wg.add(cap);
    // 8 tapered wooden spokes!
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.042, (radius - 0.09) * 2, 0.044), woodMat);
      spoke.rotation.x = (s * Math.PI) / 4;
      wg.add(spoke);
    }
    return wg;
  }

  private buildArticulatedHorse(
    hx: number,
    hz: number,
    coatHex: number,
    maneHex: number,
    blazeHex: number,
    brassMat: THREE.Material
  ): HorseRig {
    const root = new THREE.Group();
    root.position.set(hx, 0, hz);

    const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.86 });
    const maneMat = new THREE.MeshStandardMaterial({ color: maneHex, roughness: 0.94 });
    const blazeMat = new THREE.MeshStandardMaterial({ color: blazeHex, roughness: 0.88 });
    const featherMat = new THREE.MeshStandardMaterial({ color: blazeHex, roughness: 0.92 });

    // Rounded barrel torso + chest + muscular hindquarters
    const barrel = new THREE.Group();
    barrel.position.set(0, 0.94, 0);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.23, 0.78, 12), coatMat);
    core.rotation.x = Math.PI / 2;
    core.scale.set(0.95, 1.0, 1.05);
    core.castShadow = true;
    barrel.add(core);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.255, 12, 10), coatMat);
    chest.position.set(0, 0.02, 0.36);
    chest.scale.set(0.95, 1.04, 1.08);
    chest.castShadow = true;
    barrel.add(chest);
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), coatMat);
    rump.position.set(0, 0.03, -0.36);
    rump.scale.set(0.98, 1.02, 1.12);
    rump.castShadow = true;
    barrel.add(rump);

    // Padded Leather Horse Collar + Brass Hames
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.052, 8, 14), this.leatherMat);
    collar.position.set(0, 0.07, 0.44);
    collar.rotation.x = -0.34;
    barrel.add(collar);
    for (const side of [-0.18, 0.18]) {
      const hame = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 6), brassMat);
      hame.position.set(side, 0.18, 0.42);
      hame.rotation.x = -0.34;
      barrel.add(hame);
    }

    // Back Harness Pad & Belly Girth Strap
    const girth = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.252, 0.12, 12), this.leatherMat);
    girth.rotation.x = Math.PI / 2;
    girth.position.set(0, 0.01, 0.06);
    barrel.add(girth);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.24), this.strapMat);
    pad.position.set(0, 0.25, 0.06);
    barrel.add(pad);
    const turret = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 5, 8), brassMat);
    turret.position.set(0, 0.3, 0.06);
    barrel.add(turret);

    // Breeching strap around hindquarters
    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.055, 0.06), this.leatherMat);
    breech.position.set(0, 0.0, -0.58);
    barrel.add(breech);

    // Swishing Tail mounted to rump
    const tail = new THREE.Group();
    tail.position.set(0, 0.12, -0.58);
    const tailUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.065, 0.34, 7), maneMat);
    tailUpper.position.set(0, -0.14, -0.09);
    tailUpper.rotation.x = 0.45;
    tail.add(tailUpper);
    const tailLower = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.32, 7), maneMat);
    tailLower.position.set(0, -0.38, -0.14);
    tailLower.rotation.x = Math.PI - 0.16;
    tail.add(tailLower);
    barrel.add(tail);

    // Tapered Arched Neck + Flowing Mane + Sculpted Head & Ears
    const neck = new THREE.Group();
    neck.position.set(0, 0.14, 0.46);
    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.185, 0.56, 10), coatMat);
    neckMesh.position.set(0, 0.22, 0.14);
    neckMesh.rotation.x = 0.56;
    neckMesh.castShadow = true;
    neck.add(neckMesh);

    const maneStrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.5, 0.09), maneMat);
    maneStrip.position.set(0, 0.26, 0.02);
    maneStrip.rotation.x = 0.56;
    neck.add(maneStrip);

    const head = new THREE.Group();
    head.position.set(0, 0.44, 0.3);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.19, 0.25), coatMat);
    skull.position.set(0, 0.02, 0.06);
    skull.rotation.x = 0.28;
    head.add(skull);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.25, 8), coatMat);
    muzzle.rotation.x = Math.PI / 2 + 0.32;
    muzzle.position.set(0, -0.05, 0.24);
    head.add(muzzle);
    const blaze = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.28), blazeMat);
    blaze.position.set(0, 0.055, 0.17);
    blaze.rotation.x = 0.34;
    head.add(blaze);
    // Leather bridle + brass bit rings
    const noseband = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.04, 0.04), this.leatherMat);
    noseband.position.set(0, -0.05, 0.26);
    head.add(noseband);
    for (const bx of [-0.085, 0.085]) {
      const bit = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 5, 8), brassMat);
      bit.rotation.y = Math.PI / 2;
      bit.position.set(bx, -0.075, 0.25);
      head.add(bit);
    }
    // Forelock tuft
    const forelock = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), maneMat);
    forelock.position.set(0, 0.12, 0.1);
    forelock.rotation.x = Math.PI - 0.5;
    head.add(forelock);
    // Two pointed ears
    const ears: THREE.Mesh[] = [];
    for (const ex of [-0.062, 0.062]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.11, 5), coatMat);
      ear.position.set(ex, 0.145, 0.02);
      ear.rotation.z = ex < 0 ? 0.16 : -0.16;
      ear.rotation.x = 0.18;
      head.add(ear);
      ears.push(ear);
    }
    neck.add(head);
    barrel.add(neck);
    root.add(barrel);

    // 4 Jointed Upper/Lower Legs with Feathered Fetlocks & Dark Hooves
    // Diagonal gait pairs: FL(0) + BR(3) move together; FR(1) + BL(2) move opposite!
    const legConfigs: Array<{ x: number; z: number; phaseOffset: number; isHind: boolean }> = [
      { x: -0.145, z: 0.34, phaseOffset: 0, isHind: false },
      { x: 0.145, z: 0.34, phaseOffset: Math.PI, isHind: false },
      { x: -0.145, z: -0.36, phaseOffset: Math.PI, isHind: true },
      { x: 0.145, z: -0.36, phaseOffset: 0, isHind: true }
    ];

    const legs: HorseLegRig[] = [];
    for (const cfg of legConfigs) {
      const upper = new THREE.Group();
      upper.position.set(cfg.x, 0.86, cfg.z);

      const thighR = cfg.isHind ? 0.088 : 0.072;
      const thighMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(thighR, 0.056, 0.42, 8),
        coatMat
      );
      thighMesh.position.set(0, -0.2, 0);
      thighMesh.castShadow = true;
      upper.add(thighMesh);

      const lower = new THREE.Group();
      lower.position.set(0, -0.4, 0);
      const shinMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.044, 0.38, 7),
        coatMat
      );
      shinMesh.position.set(0, -0.19, 0);
      shinMesh.castShadow = true;
      lower.add(shinMesh);

      // Feathered draft-horse fetlock tuft above hoof!
      const fetlock = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 0.1, 7), featherMat);
      fetlock.position.set(0, -0.36, -0.01);
      lower.add(fetlock);

      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.08, 8), this.hoofMat);
      hoof.position.set(0, -0.42, 0.01);
      lower.add(hoof);

      upper.add(lower);
      root.add(upper);
      legs.push({ upper, lower, phaseOffset: cfg.phaseOffset });
    }

    return { root, barrel, neck, head, tail, ears, legs };
  }

  private buildWagonAndHorses(mats: BuildingMaterials): void {
    const bodyWood = mats.darkTimber;
    const trimBrass = mats.brass;
    const ironMat = mats.iron;

    // 1. Rear Fixed Axle & Larger 8-Spoke Wheels (z = -1.48)
    const rearAxle = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.09, 0.09), ironMat);
    rearAxle.position.set(0, this.rearWheelRadius, -1.48);
    this.group.add(rearAxle);

    for (const side of [-0.92, 0.92]) {
      const rw = this.buildSpokedWheel(this.rearWheelRadius, ironMat, bodyWood, trimBrass);
      rw.position.set(side, this.rearWheelRadius, -1.48);
      this.group.add(rw);
      this.rearWheels.push(rw);
    }

    // 2. Steerable Front Axle Turntable & Smaller Spoked Wheels (z = +0.18)
    this.frontAxleGroup.position.set(0, this.frontWheelRadius, 0.18);
    const frontAxleBeam = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.085, 0.085), ironMat);
    this.frontAxleGroup.add(frontAxleBeam);
    const fifthWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 12), ironMat);
    fifthWheel.position.y = 0.08;
    this.frontAxleGroup.add(fifthWheel);
    for (const side of [-0.88, 0.88]) {
      const fw = this.buildSpokedWheel(this.frontWheelRadius, ironMat, bodyWood, trimBrass);
      fw.position.set(side, 0, 0);
      this.frontAxleGroup.add(fw);
      this.frontWheels.push(fw);
    }
    // Crossbar swingletree / whiffletree mounted ahead of front axle
    const whiffletree = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.055, 0.06), bodyWood);
    whiffletree.position.set(0, 0.24, 0.56);
    this.frontAxleGroup.add(whiffletree);
    // Central Draft Tongue / Pole extending cleanly between both horses!
    const draftPole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 2.38, 7), bodyWood);
    draftPole.rotation.x = Math.PI / 2 - 0.12;
    draftPole.position.set(0, 0.44, 1.32);
    this.frontAxleGroup.add(draftPole);
    const neckYoke = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.055, 0.055), trimBrass);
    neckYoke.position.set(0, 0.62, 2.42);
    this.frontAxleGroup.add(neckYoke);
    this.group.add(this.frontAxleGroup);

    // 3. Spring-Mounted Wooden Cargo Chassis
    this.chassisGroup.position.set(0, 0, 0);

    // Arched metal leaf springs between axles and bed
    for (const sx of [-0.62, 0.62]) {
      for (const sz of [0.18, -1.48]) {
        const spring = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.66), ironMat);
        spring.position.set(sx, 0.62, sz);
        this.chassisGroup.add(spring);
      }
    }

    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.2, 2.55), bodyWood);
    bed.position.set(0, 0.78, -0.78);
    bed.castShadow = true;
    this.chassisGroup.add(bed);

    // Slatted Sideboards & Stake Posts
    for (const side of [-0.76, 0.76]) {
      const lowRail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.16, 2.46), this.crateWoodMat);
      lowRail.position.set(side, 0.98, -0.78);
      this.chassisGroup.add(lowRail);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 2.46), this.crateWoodMat);
      topRail.position.set(side, 1.24, -0.78);
      this.chassisGroup.add(topRail);
      for (const pz of [-1.92, -1.35, -0.78, -0.21, 0.36]) {
        const stake = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.56, 0.075), bodyWood);
        stake.position.set(side, 1.08, pz);
        this.chassisGroup.add(stake);
      }
    }
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 0.08), this.crateWoodMat);
    tailgate.position.set(0, 1.06, -2.02);
    this.chassisGroup.add(tailgate);

    // Retracted rear canvas hoops (keeps crates clearly visible while giving authentic caravan silhouette!)
    for (const hz of [-1.96, -1.78]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.025, 6, 16, Math.PI), ironMat);
      hoop.position.set(0, 1.3, hz);
      this.chassisGroup.add(hoop);
    }

    // Front Coachman Box Bench, Footboard & Seated Merchant Driver
    const footboard = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.36), bodyWood);
    footboard.position.set(0, 0.92, 0.62);
    footboard.rotation.x = 0.25;
    this.chassisGroup.add(footboard);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 0.44), bodyWood);
    seat.position.set(0, 1.18, 0.36);
    this.chassisGroup.add(seat);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.28, 0.07), bodyWood);
    backrest.position.set(0, 1.34, 0.16);
    this.chassisGroup.add(backrest);

    const coatMat = new THREE.MeshStandardMaterial({ color: 0x26485e, roughness: 0.86 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xb45c38, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3baa0, roughness: 0.8 });
    const driverCoat = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.64, 8), coatMat);
    driverCoat.position.set(0, 1.54, 0.34);
    this.chassisGroup.add(driverCoat);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.036, 6, 10), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 1.82, 0.35);
    this.chassisGroup.add(scarf);
    for (const ax of [-0.18, 0.18]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.34, 6), coatMat);
      arm.position.set(ax, 1.54, 0.54);
      arm.rotation.x = Math.PI / 2.2;
      this.chassisGroup.add(arm);
    }
    const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.145, 9, 8), skinMat);
    driverHead.position.set(0, 1.94, 0.36);
    this.chassisGroup.add(driverHead);
    const driverHat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.195, 0.14, 9),
      new THREE.MeshStandardMaterial({ color: 0x231e1a, roughness: 0.92 })
    );
    driverHat.position.set(0, 2.05, 0.36);
    this.chassisGroup.add(driverHat);

    // Warm Brass Carriage Lanterns on front bench brackets
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a8,
      emissive: 0xffa038,
      emissiveIntensity: 2.3
    });
    for (const side of [-0.82, 0.82]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.12), ironMat);
      bracket.position.set(side * 0.96, 1.32, 0.52);
      this.chassisGroup.add(bracket);
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), glowMat);
      lamp.position.set(side, 1.38, 0.54);
      this.chassisGroup.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.08, 6), trimBrass);
      cap.position.set(side, 1.48, 0.54);
      this.chassisGroup.add(cap);
    }

    // Dynamic Cargo Group holding packed stenciled export crates!
    this.cargoGroup.position.set(0, 0.89, -0.84);
    this.chassisGroup.add(this.cargoGroup);

    this.group.add(this.chassisGroup);

    // 4. Two Articulated Arctic Draft Horses (Warm Bay Chestnut & Dapple Grey!)
    const leftHorse = this.buildArticulatedHorse(-0.52, 2.08, 0x6f3f24, 0x261a12, 0xd8cdb8, trimBrass);
    const rightHorse = this.buildArticulatedHorse(0.52, 2.08, 0x908b85, 0x3b3531, 0xe8e2d8, trimBrass);
    this.horses.push(leftHorse, rightHorse);
    this.group.add(leftHorse.root);
    this.group.add(rightHorse.root);

    // 5. Continuous Side Trace Straps (Collars -> Whiffletree) & Reins (Bridles -> Driver Hands)
    for (const hx of [-0.52, 0.52]) {
      for (const offset of [-0.21, 0.21]) {
        const trace = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.032, 1.8), this.leatherMat);
        trace.position.set(hx + offset, 0.84, 1.62);
        trace.rotation.x = 0.19;
        this.group.add(trace);
      }
      // Rein line running smoothly from horse bridle back to coachman's hands!
      const rein = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 2.38), this.leatherMat);
      rein.position.set(hx * 0.65, 1.5, 1.72);
      rein.rotation.x = -0.02;
      rein.rotation.y = hx < 0 ? -0.13 : 0.13;
      this.group.add(rein);
    }
  }

  private setCargoCount(boxes: number, coalBoxes = 0): void {
    disposeGroupGeometries(this.cargoGroup);
    const count = Math.min(8, boxes);
    const coalCount = Math.min(count, coalBoxes);
    for (let i = 0; i < count; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2) % 2;
      const layer = Math.floor(i / 4);
      const isCoal = i >= count - coalCount;
      const crate = buildExportCrate(
        0.6,
        0.48,
        0.64,
        isCoal ? this.coalCrateMat : this.crateWoodMat,
        isCoal ? this.copperStrapMat : this.strapMat,
        isCoal ? this.coalLabelMat : this.labelMat
      );
      crate.position.set(col === 0 ? -0.34 : 0.34, layer * 0.5, row === 0 ? -0.4 : 0.36);
      this.cargoGroup.add(crate);
    }
  }

  private applyHorsePose(
    horse: HorseRig,
    gaitActive: boolean,
    phase: number,
    elapsed: number,
    idx: number
  ): void {
    if (!gaitActive) {
      // Natural idle stance: planted hooves, gentle barrel breathing, head bob & tail swish!
      const breath = 1 + Math.sin(elapsed * 1.9 + idx * 1.4) * 0.018;
      horse.barrel.scale.set(breath, 1 + Math.sin(elapsed * 1.9 + idx * 1.4) * 0.012, 1);
      horse.barrel.position.y = 0.94;
      horse.neck.rotation.x = Math.sin(elapsed * 1.1 + idx * 2.1) * 0.055;
      horse.head.rotation.x = Math.sin(elapsed * 1.45 + idx * 1.7) * 0.05;
      horse.tail.rotation.z = Math.sin(elapsed * 1.6 + idx * 2.5) * 0.16;
      horse.tail.rotation.x = 0;
      for (let e = 0; e < horse.ears.length; e++) {
        horse.ears[e].rotation.x = 0.18 + Math.sin(elapsed * 2.4 + idx + e * 3.1) * 0.06;
      }
      for (const leg of horse.legs) {
        leg.upper.rotation.x = 0;
        leg.lower.rotation.x = 0;
      }
      return;
    }

    // Precision 4-beat diagonal trotting gait synced directly to ground travel!
    const hp = phase + idx * 0.55;
    horse.barrel.scale.set(1, 1, 1);
    horse.barrel.position.y = 0.94 + Math.abs(Math.sin(hp)) * 0.052;
    horse.neck.rotation.x = 0.04 + Math.sin(hp * 2) * 0.07;
    horse.head.rotation.x = -0.04 + Math.sin(hp * 2 - 0.5) * 0.06;
    horse.tail.rotation.x = 0.22 + Math.sin(hp) * 0.08;
    horse.tail.rotation.z = Math.sin(hp * 0.5 + idx) * 0.12;

    for (let li = 0; li < horse.legs.length; li++) {
      const leg = horse.legs[li];
      const lp = hp + leg.phaseOffset;
      const swing = Math.sin(lp);
      // Forward/back hip/shoulder rotation
      leg.upper.rotation.x = swing * 0.42;
      // Knee bends cleanly ONLY during the lifted swing phase (never bends backward during stance!)
      const isHind = li >= 2;
      const lift = Math.max(0, Math.cos(lp));
      leg.lower.rotation.x = isHind ? -lift * 0.36 : lift * 0.52;
    }
  }

  dispatch(boxes: number, coalBoxes = 0): void {
    this.loadedBoxes = boxes;
    this.lastDockedVisualBoxes = -1;
    this.setCargoCount(boxes, coalBoxes);
    this.activePath = [...this.roadWaypoints];
    this.pathIdx = 0;
    this.cityPauseTimer = 0;
  }

  update(
    dt: number,
    elapsed: number,
    data: ExportHouseData,
    wagonSpeed: number,
    onDelivered: (exportId: string, boxesSent: number) => void,
    onReturned: (exportId: string) => void
  ): void {
    if (data.wagonState === 'docked') {
      // Visually reflect packed boxes loading right onto the waiting wagon!
      const showBoxes = Math.min(8, Math.max(0, data.packedBoxes));
      const sig = showBoxes * 100 + data.packedCoalBoxes;
      if (sig !== this.lastDockedVisualBoxes) {
        this.lastDockedVisualBoxes = sig;
        this.setCargoCount(showBoxes, data.packedCoalBoxes);
      }
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, 0, 1 - Math.exp(-5 * dt));
      this.frontAxleGroup.rotation.y = this.steerAngle;
      this.chassisGroup.position.y = 0;
      this.chassisGroup.rotation.z = 0;
      for (let h = 0; h < this.horses.length; h++) {
        this.applyHorsePose(this.horses[h], false, 0, elapsed, h);
      }
      this.group.visible = true;
      return;
    }

    if (this.cityPauseTimer > 0) {
      this.cityPauseTimer -= dt;
      if (this.cityPauseTimer <= 0) {
        // Turn around empty and return to the Export House!
        this.setCargoCount(0);
        this.activePath = [...this.roadWaypoints].reverse();
        this.activePath.push({ x: this.dockPos.x, z: this.dockPos.z });
        this.pathIdx = 0;
      }
      return;
    }

    const wp = this.activePath[this.pathIdx];
    if (!wp) {
      if (data.wagonState === 'departing') {
        onDelivered(this.exportId, this.loadedBoxes);
        this.loadedBoxes = 0;
        this.cityPauseTimer = 1.8;
        this.group.visible = false;
      } else if (data.wagonState === 'returning') {
        this.x = this.dockPos.x;
        this.z = this.dockPos.z;
        this.yaw = this.dockYaw;
        this.steerAngle = 0;
        this.frontAxleGroup.rotation.y = 0;
        this.chassisGroup.position.y = 0;
        this.chassisGroup.rotation.z = 0;
        this.group.position.set(this.x, getTerrainHeight(this.x, this.z), this.z);
        this.group.rotation.y = this.yaw;
        this.group.visible = true;
        onReturned(this.exportId);
      }
      return;
    }

    this.group.visible = true;
    const dx = wp.x - this.x;
    const dz = wp.z - this.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.72) {
      this.pathIdx += 1;
      return;
    }

    const step = Math.min(dist, wagonSpeed * dt);
    this.x += (dx / dist) * step;
    this.z += (dz / dist) * step;

    const targetYaw = Math.atan2(dx, dz);
    const yawDiff = wrapDelta(this.yaw, targetYaw);
    this.yaw += yawDiff * (1 - Math.exp(-7.5 * Math.max(dt, 0.016)));

    // Steer front axle turntable naturally into the turn!
    const desiredSteer = THREE.MathUtils.clamp(yawDiff * 0.9, -0.42, 0.42);
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, desiredSteer, 1 - Math.exp(-9 * Math.max(dt, 0.016)));
    this.frontAxleGroup.rotation.y = this.steerAngle;

    this.group.position.set(this.x, getTerrainHeight(this.x, this.z), this.z);
    this.group.rotation.y = this.yaw;

    // Zero-slip wheel rotation strictly proportional to ground arc distance traveled!
    for (const fw of this.frontWheels) {
      fw.rotation.x += step / this.frontWheelRadius;
    }
    for (const rw of this.rearWheels) {
      rw.rotation.x += step / this.rearWheelRadius;
    }

    // Subtle cobblestone suspension bounce & body roll
    this.bouncePhase += step * 3.8;
    this.chassisGroup.position.y = Math.sin(this.bouncePhase) * 0.024;
    this.chassisGroup.rotation.z = Math.sin(this.bouncePhase * 0.5) * 0.014;

    // Distance-synced diagonal trot (zero sliding hooves!)
    this.stridePhase += step * 2.6;
    for (let h = 0; h < this.horses.length; h++) {
      this.applyHorsePose(this.horses[h], true, this.stridePhase, elapsed, h);
    }
  }
}

/**
 * 3D Export House / Trade Depot Actor:
 * - Packs crafted Chairs & Tables from Carpentry into sealed stenciled export crates!
 * - Animated packing bench lid lowers/seals smoothly while workers are actively packing!
 * - Staging bay displays detailed miniature 4-legged tables & chairs awaiting crating!
 * - Shows a glowing golden roof chevron when max boxes are ready to dispatch!
 */
export class ExportHouseActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly crateStackGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly exportReadyBeacon = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly depotTimberMat: THREE.MeshStandardMaterial;
  private readonly depotRoofMat: THREE.MeshStandardMaterial;
  private readonly crateWoodMat: THREE.MeshStandardMaterial;
  private readonly coalCrateMat: THREE.MeshStandardMaterial;
  private readonly copperStrapMat: THREE.MeshStandardMaterial;
  private readonly coalLabelMat: THREE.MeshStandardMaterial;
  private readonly strapMat: THREE.MeshStandardMaterial;
  private readonly labelMat: THREE.MeshStandardMaterial;
  private readonly readyMat: THREE.MeshStandardMaterial;
  private readonly readyRingMat: THREE.MeshBasicMaterial;

  private activePackingLid: THREE.Object3D | null = null;
  private freightScaleBeam: THREE.Object3D | null = null;
  private workSpinFactor = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;
  private roofMats: THREE.MeshStandardMaterial[] = [];
  private upgradeSnapshot: ExportUpgradeState;
  private lastCrateCount = -1;
  private lastUnpackedVisual = -1;
  private unpackedGroup = new THREE.Group();
  private roofOpenFactor = 0;

  constructor(data: ExportHouseData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.6, data.z);

    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe6b0,
      emissive: 0xf7b23b,
      emissiveIntensity: 2.0,
      roughness: 0.25
    });
    this.depotTimberMat = mats.darkCladding.clone();
    this.depotRoofMat = new THREE.MeshStandardMaterial({
      color: 0x222933,
      roughness: 0.48,
      metalness: 0.46
    });
    this.crateWoodMat = new THREE.MeshStandardMaterial({ color: 0xc99a5d, roughness: 0.8 });
    this.coalCrateMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.72, metalness: 0.3 });
    this.copperStrapMat = new THREE.MeshStandardMaterial({ color: 0xc27746, roughness: 0.4, metalness: 0.65 });
    this.coalLabelMat = new THREE.MeshStandardMaterial({ color: 0xf29a38, emissive: 0x994a0c, emissiveIntensity: 0.45 });
    this.strapMat = new THREE.MeshStandardMaterial({
      color: 0x4b3b2a,
      roughness: 0.55,
      metalness: 0.35
    });
    this.labelMat = new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.92 });
    this.readyMat = new THREE.MeshStandardMaterial({
      color: 0xffd75e,
      emissive: 0xf0a629,
      emissiveIntensity: 2.1,
      roughness: 0.22,
      metalness: 0.45,
      transparent: true,
      opacity: 0.96
    });
    this.readyRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd75e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.unpackedGroup);
    this.contentGroup.add(this.crateStackGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.contentGroup.add(this.exportReadyBeacon);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd75e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0.1, 0.56, 0.15);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.25, 0.08, 6.25)),
      new THREE.LineBasicMaterial({ color: 0xf0b848, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.35);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildReadyBeacon();
    this.rebuildShellAndRoof(data.upgrades);
    this.rebuildInterior(data.upgrades);
    this.rebuildCrates(
      data.packedBoxes,
      data.packedCoalBoxes,
      data.packedCropBoxes ?? 0,
      data.packedMeatBoxes ?? 0,
      data.packedLumberBoxes ?? 0,
      data.unpackedFurniture,
      data.unpackedCoal,
      data.unpackedCrops ?? 0
    );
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

  private cloneRoofMat(base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const cloned = base.clone();
    this.roofMats.push(cloned);
    return cloned;
  }

  private buildReadyBeacon(): void {
    const upper = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.44, 4), this.readyMat);
    upper.position.y = 0.28;
    this.exportReadyBeacon.add(upper);
    const lower = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 4), this.readyMat);
    lower.rotation.x = Math.PI;
    lower.position.y = -0.14;
    this.exportReadyBeacon.add(lower);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 18), this.readyRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.34;
    this.exportReadyBeacon.add(ring);
    this.exportReadyBeacon.position.set(0, 5.25, 0);
    this.exportReadyBeacon.visible = false;
    this.exportReadyBeacon.traverse((ch) => {
      ch.userData = { pickType: 'export_ready', exportId: this.id };
    });
  }

  private rebuildShellAndRoof(u: ExportUpgradeState): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const m = this.mats;
    const rTimber = this.cloneRoofMat(this.depotTimberMat);
    const rRoof = this.cloneRoofMat(this.depotRoofMat);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rBrass = this.cloneRoofMat(m.brass);
    const rIron = this.cloneRoofMat(m.iron);

    // Expanded Grand Freight Exchange footprint (7.15 × 5.15 m, strictly inside plot envelope!)
    const bodyW = 7.15;
    const bodyH = 2.4;
    const bodyD = 5.15;
    const wallT = 0.22;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.25;

    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xd9a12b, roughness: 0.62 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.48, metalness: 0.68 });
    const chalkMat = new THREE.MeshStandardMaterial({ color: 0x202b28, roughness: 0.92 });
    const bannerMat = new THREE.MeshStandardMaterial({ color: 0x8a2e2e, roughness: 0.85, side: THREE.DoubleSide });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.24, floorY, bodyD + 0.24), m.stone);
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

    // Lower stone wainscoting kickplate wrapping all 3 walls!
    const wainH = 0.62;
    const wBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.44, wainH, 0.06), darkSteelMat);
    wBack.position.set(0, floorY + wainH / 2, -bodyD / 2 + wallT + 0.03);
    this.shellGroup.add(wBack);
    for (const wx of [-bodyW / 2 + wallT + 0.03, bodyW / 2 - wallT - 0.03]) {
      const wSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, wainH, bodyD - 0.44), darkSteelMat);
      wSide.position.set(wx, floorY + wainH / 2, 0);
      this.shellGroup.add(wSide);
    }

    // Amber safety loading border framing the Grand Freight Rack (right wing)!
    const hazBorder = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.014, 2.28), hazardMat);
    hazBorder.position.set(1.88, floorY + 0.054, 0.88);
    this.shellGroup.add(hazBorder);
    const hazInner = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.016, 2.12), m.interiorFloor);
    hazInner.position.set(1.88, floorY + 0.056, 0.88);
    this.shellGroup.add(hazInner);

    // Digital Illuminated Freight Dispatch Board + Modern Wall Clock + Warm Overhead LED Light Bar (back wall!)
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.82, 0.06), m.iron);
    boardFrame.position.set(0.0, floorY + 1.56, -bodyD / 2 + wallT + 0.04);
    this.shellGroup.add(boardFrame);
    const boardFace = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.68, 0.07), chalkMat);
    boardFace.position.set(0.0, floorY + 1.56, -bodyD / 2 + wallT + 0.045);
    this.shellGroup.add(boardFace);
    for (let li = 0; li < 4; li++) {
      const statusLine = new THREE.Mesh(
        new THREE.BoxGeometry(1.06, 0.036, 0.08),
        li === 0 ? m.ledCyan : li === 1 ? m.ledWarm : this.labelMat
      );
      statusLine.position.set(0.0, floorY + 1.75 - li * 0.13, -bodyD / 2 + wallT + 0.05);
      this.shellGroup.add(statusLine);
    }
    // Overhead interior warm LED light strip + exterior architectural cedar fascia band
    const ledInterior = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 1.2, 0.045, 0.06), m.ledWarm);
    ledInterior.position.set(0, floorY + bodyH - 0.18, -bodyD / 2 + wallT + 0.05);
    this.shellGroup.add(ledInterior);
    const frontAccent = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.2, 0.26, 0.06), m.timber);
    frontAccent.position.set(0, floorY + bodyH - 0.22, bodyD / 2 + 0.03);
    this.shellGroup.add(frontAccent);
    const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 14), m.brass);
    clockRim.rotation.x = Math.PI / 2;
    clockRim.position.set(-1.35, floorY + 1.65, -bodyD / 2 + wallT + 0.04);
    this.shellGroup.add(clockRim);
    const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 14), this.labelMat);
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(-1.35, floorY + 1.65, -bodyD / 2 + wallT + 0.045);
    this.shellGroup.add(clockFace);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.96, 0.04), bannerMat);
    banner.position.set(1.9, floorY + 1.54, -bodyD / 2 + wallT + 0.04);
    this.shellGroup.add(banner);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), this.depotTimberMat);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.depotTimberMat);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, 0);
    leftWall.castShadow = true;
    this.shellGroup.add(leftWall);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), this.depotTimberMat);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, 0);
    rightWall.castShadow = true;
    this.shellGroup.add(rightWall);

    const doorOpenW = 1.56;
    const fLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), this.depotTimberMat);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fLeft);
    const fRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), this.depotTimberMat);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fRight);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.1, 0.38, wallT), this.depotTimberMat);
    lintel.position.set(doorX, floorY + bodyH - 0.19, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    for (const cx of [-bodyW / 2, bodyW / 2]) {
      for (const cz of [-bodyD / 2, bodyD / 2]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.25, bodyH + 0.08, 0.25),
          u.exterior >= 2 ? m.brass : m.darkTimber
        );
        post.position.set(cx, wallY, cz);
        this.shellGroup.add(post);
      }
    }

    const fWinL = createDepotWindow(0.84, 0.74, m.darkTimber, this.windowMat);
    fWinL.position.set(-1.82, 1.56, bodyD / 2 + 0.02);
    this.shellGroup.add(fWinL);
    const fWinR = createDepotWindow(0.84, 0.74, m.darkTimber, this.windowMat);
    fWinR.position.set(2.12, 1.56, bodyD / 2 + 0.02);
    this.shellGroup.add(fWinR);

    // Timber Loading Dock & Golden Crate Signboard (strictly <= z +3.65!)
    const dock = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.38, 1.15), u.exterior >= 2 ? m.stone : m.darkTimber);
    dock.position.set(doorX, 0.2, bodyD / 2 + 0.56);
    this.shellGroup.add(dock);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 0.44), m.darkTimber);
    ramp.position.set(doorX, 0.08, bodyD / 2 + 1.24);
    ramp.rotation.x = 0.2;
    this.shellGroup.add(ramp);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 0.16), u.exterior >= 2 ? m.brass : m.darkTimber);
      post.position.set(doorX + side * 1.42, 1.28, bodyD / 2 + 1.0);
      this.shellGroup.add(post);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.12, 1.32), this.depotRoofMat);
    awning.position.set(doorX, 2.28, bodyD / 2 + 0.64);
    awning.rotation.x = 0.22;
    this.shellGroup.add(awning);

    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 0.1), m.darkTimber);
    signBoard.position.set(doorX, 2.36, bodyD / 2 + 1.28);
    this.shellGroup.add(signBoard);
    const signCrate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.12), m.brass);
    signCrate.position.set(doorX, 2.36, bodyD / 2 + 1.35);
    this.shellGroup.add(signCrate);

    // Overhead Cargo Hoist Pulley Beam mounted under loading dock awning!
    const hoistBeam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.85), m.iron);
    hoistBeam.position.set(doorX + 0.65, 2.15, bodyD / 2 + 0.92);
    this.shellGroup.add(hoistBeam);
    const hoistWheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 6, 12), m.brass);
    hoistWheel.rotation.y = Math.PI / 2;
    hoistWheel.position.set(doorX + 0.65, 1.98, bodyD / 2 + 1.24);
    this.shellGroup.add(hoistWheel);
    const hoistRope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.68, 5), m.timber);
    hoistRope.position.set(doorX + 0.65, 1.62, bodyD / 2 + 1.24);
    this.shellGroup.add(hoistRope);

    if (u.exterior >= 2) {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.09, 5.9), m.stone);
      apron.position.set(0, 0.03, 0.4);
      apron.receiveShadow = true;
      this.shellGroup.add(apron);
    }

    // Removable Roof
    const gableH = 1.72;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-bodyD / 2, 0);
    gableShape.lineTo(bodyD / 2, 0);
    gableShape.lineTo(0, gableH);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, { depth: bodyW - 0.06, bevelEnabled: false });
    gableGeom.rotateY(Math.PI / 2);
    gableGeom.translate(-(bodyW - 0.06) / 2, floorY + bodyH, 0);
    const gableMesh = new THREE.Mesh(gableGeom, rTimber);
    gableMesh.castShadow = true;
    this.roofGroup.add(gableMesh);

    const slopeLen = 3.25;
    const roofW = bodyW + 0.8;
    const pitch = Math.atan2(gableH, bodyD / 2);
    for (const side of [-1, 1]) {
      const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.14, slopeLen), rRoof);
      roofSlope.position.set(0, 3.48, side * 1.28);
      roofSlope.rotation.x = side * pitch;
      roofSlope.castShadow = true;
      this.roofGroup.add(roofSlope);

      const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.06, 0.2, slopeLen - 0.1), rSnow);
      snowSlab.position.set(0, 3.64, side * 1.32);
      snowSlab.rotation.x = side * pitch;
      this.roofGroup.add(snowSlab);
    }
    const ridgeSnow = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.12, 0.22, 0.36), rSnow);
    ridgeSnow.position.set(0, 4.44, 0);
    this.roofGroup.add(ridgeSnow);
    if (u.exterior >= 3) {
      const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 0.8, 8), rBrass);
      cupola.position.set(0, 4.72, 0);
      this.roofGroup.add(cupola);
      const cupCap = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.44, 8), rIron);
      cupCap.position.set(0, 5.3, 0);
      this.roofGroup.add(cupCap);
    }

    const tagObj = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'export_house', exportId: this.id };
      });
    };
    tagObj(this.shellGroup);
    tagObj(this.roofGroup);
  }

  private rebuildInterior(u: ExportUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.activePackingLid = null;
    const floorY = 0.51;
    const m = this.mats;

    // Grand Steel-Framed Roller Packing & Crating Benches on left wing!
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x56606c, roughness: 0.38, metalness: 0.72 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xd9a12b, roughness: 0.62 });
    for (let bi = 0; bi < 2; bi++) {
      const bz = bi === 0 ? -1.04 : 1.04;
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(1.96, 0.68, 0.88),
        u.packing >= 2 ? m.darkTimber : m.timber
      );
      bench.position.set(-1.82, floorY + 0.34, bz);
      this.interiorGroup.add(bench);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.92), steelMat);
      rail.position.set(-1.82, floorY + 0.69, bz);
      this.interiorGroup.add(rail);
      const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 9), m.brass);
      spool.rotation.x = Math.PI / 2;
      spool.position.set(-2.55, floorY + 0.88, bz - 0.16);
      this.interiorGroup.add(spool);
      const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.56, 6), m.brass);
      lampPost.position.set(-2.58, floorY + 0.98, bz + 0.28);
      this.interiorGroup.add(lampPost);
      const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 6), this.windowMat);
      lampBulb.position.set(-2.52, floorY + 1.24, bz + 0.28);
      this.interiorGroup.add(lampBulb);

      const openBox = buildExportCrate(0.58, 0.4, 0.52, this.crateWoodMat, this.strapMat, this.labelMat);
      openBox.position.set(-1.62, floorY + 0.72, bz);
      this.interiorGroup.add(openBox);

      if (bi === 0) {
        const lidPivot = new THREE.Group();
        lidPivot.position.set(-1.62, floorY + 1.12, bz - 0.26);
        const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.045, 0.54), this.crateWoodMat);
        lidMesh.position.set(0, 0.02, 0.27);
        lidPivot.add(lidMesh);
        this.interiorGroup.add(lidPivot);
        this.activePackingLid = lidPivot;
      }
    }

    // Grand Copper-Braced Multi-Commodity Freight Pallet (right wing, holds up to 12 distinct crates/barrels!)
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.14, 2.1), m.darkTimber);
    pallet.position.set(1.88, floorY + 0.07, 0.88);
    this.interiorGroup.add(pallet);
    for (const px of [0.64, 3.12]) {
      for (const pz of [-0.14, 1.9]) {
        const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.22, 0.085), this.copperStrapMat);
        rPost.position.set(px, floorY + 0.61, pz);
        this.interiorGroup.add(rPost);
      }
    }
    for (const pz of [-0.14, 1.9]) {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.06, 0.06), hazardMat);
      bumper.position.set(1.88, floorY + 0.14, pz);
      this.interiorGroup.add(bumper);
    }

    // Shipping Clerk's Dispatch Desk, Swivel Chair, Gold Bullion & Iron Safe (back-right)
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.74, 0.76), m.darkTimber);
    desk.position.set(1.9, floorY + 0.37, -1.42);
    this.interiorGroup.add(desk);
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.82), m.timber);
    deskTop.position.set(1.9, floorY + 0.76, -1.42);
    this.interiorGroup.add(deskTop);
    const scroll = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.32), this.labelMat);
    scroll.position.set(1.62, floorY + 0.8, -1.42);
    this.interiorGroup.add(scroll);
    const dLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), this.windowMat);
    dLamp.position.set(2.38, floorY + 0.92, -1.42);
    this.interiorGroup.add(dLamp);
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.38, 0.4), m.darkTimber);
    chair.position.set(1.75, floorY + 0.19, -2.02);
    this.interiorGroup.add(chair);
    if (u.trade >= 3) {
      for (let g = 0; g < 3; g++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.09), m.brass);
        bar.position.set(1.68 + (g % 2) * 0.2, floorY + 0.82 + Math.floor(g / 2) * 0.06, -1.2);
        this.interiorGroup.add(bar);
      }
    }
    const strongbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.36, 0.36),
      u.trade >= 2 ? m.brass : m.iron
    );
    strongbox.position.set(2.86, floorY + 0.18, -1.42);
    this.interiorGroup.add(strongbox);

    // Freight Beam Weighing Scale beside packing benches
    const scaleStand = new THREE.Group();
    scaleStand.position.set(-0.62, floorY, -1.52);
    const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 1.08, 7), m.iron);
    sPost.position.y = 0.54;
    scaleStand.add(sPost);
    const sBase = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.38), m.darkTimber);
    sBase.position.y = 0.04;
    scaleStand.add(sBase);
    const sBeam = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.045), m.brass);
    sBeam.position.set(0, 1.08, 0);
    scaleStand.add(sBeam);
    for (const px of [-0.3, 0.3]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.32, 5), m.iron);
      chain.position.set(px, -0.16, 0);
      sBeam.add(chain);
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.03, 8), m.brass);
      pan.position.set(px, -0.32, 0);
      sBeam.add(pan);
    }
    this.freightScaleBeam = sBeam;
    this.interiorGroup.add(scaleStand);

    // Wooden Cargo Hand-Truck / Sack Dolly parked beside freight double doors
    const dolly = new THREE.Group();
    dolly.position.set(0.92, floorY, 1.62);
    dolly.rotation.y = -0.35;
    for (const dx of [-0.14, 0.14]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.92, 0.04), m.darkTimber);
      rail.position.set(dx, 0.44, 0);
      rail.rotation.x = -0.22;
      dolly.add(rail);
      const dw = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 8), m.iron);
      dw.rotation.z = Math.PI / 2;
      dw.position.set(dx * 1.35, 0.09, -0.06);
      dolly.add(dw);
    }
    const toe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 0.24), m.iron);
    toe.position.set(0, 0.06, 0.16);
    dolly.add(toe);
    this.interiorGroup.add(dolly);

    this.interiorGroup.traverse((ch) => {
      ch.userData = { pickType: 'export_house', exportId: this.id };
    });
  }

  private rebuildCrates(
    packedBoxes: number,
    packedCoalBoxes: number,
    packedCropBoxes: number,
    packedMeatBoxes: number,
    packedLumberBoxes: number,
    unpackedFurniture: number,
    unpackedCoal: number,
    unpackedCrops: number
  ): void {
    const crateSig =
      packedBoxes * 1000000 +
      packedCoalBoxes * 10000 +
      packedCropBoxes * 100 +
      packedMeatBoxes * 10 +
      packedLumberBoxes;
    if (crateSig !== this.lastCrateCount) {
      this.lastCrateCount = crateSig;
      disposeGroupGeometries(this.crateStackGroup);
      const floorY = 0.65;
      const total = Math.min(12, Math.max(0, packedBoxes));
      const coalMat = this.coalCrateMat;
      const cropMat = new THREE.MeshStandardMaterial({ color: 0x3b6e44, roughness: 0.8 });
      const cropLbl = new THREE.MeshStandardMaterial({ color: 0x9ce37d, roughness: 0.6 });
      const meatMat = new THREE.MeshStandardMaterial({ color: 0x8f2e2e, roughness: 0.82 });
      const lumberMat = new THREE.MeshStandardMaterial({ color: 0x9e713f, roughness: 0.86 });

      const types: Array<'furn' | 'coal' | 'crop' | 'meat' | 'lumber'> = [];
      for (let i = 0; i < packedCoalBoxes; i++) types.push('coal');
      for (let i = 0; i < packedCropBoxes; i++) types.push('crop');
      for (let i = 0; i < packedMeatBoxes; i++) types.push('meat');
      for (let i = 0; i < packedLumberBoxes; i++) types.push('lumber');
      while (types.length < total) types.push('furn');

      for (let i = 0; i < total; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3) % 2;
        const layer = Math.floor(i / 6);
        const kind = types[i];
        let obj: THREE.Object3D;
        if (kind === 'meat') {
          const bGrp = new THREE.Group();
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.44, 10), meatMat);
          barrel.position.y = 0.22;
          bGrp.add(barrel);
          for (const hy of [0.12, 0.34]) {
            const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.018, 5, 10), this.copperStrapMat);
            hoop.rotation.x = Math.PI / 2;
            hoop.position.y = hy;
            bGrp.add(hoop);
          }
          obj = bGrp;
        } else {
          const wMat = kind === 'coal' ? coalMat : kind === 'crop' ? cropMat : kind === 'lumber' ? lumberMat : this.crateWoodMat;
          const sMat = kind === 'coal' || kind === 'lumber' ? this.copperStrapMat : this.strapMat;
          const lMat = kind === 'coal' ? this.coalLabelMat : kind === 'crop' ? cropLbl : this.labelMat;
          obj = buildExportCrate(0.58, 0.46, 0.58, wMat, sMat, lMat);
        }
        obj.position.set(1.18 + col * 0.72, floorY + layer * 0.48, 0.42 + row * 0.82);
        this.crateStackGroup.add(obj);
      }
      this.crateStackGroup.traverse((ch) => {
        ch.userData = { pickType: 'export_house', exportId: this.id };
      });
    }

    const uVis = Math.min(5, Math.ceil(unpackedFurniture / 2));
    const cVis = Math.min(4, Math.ceil(unpackedCoal / 3));
    const pVis = Math.min(3, Math.ceil(unpackedCrops / 2));
    const uSig = uVis * 100 + cVis * 10 + pVis;
    if (uSig !== this.lastUnpackedVisual) {
      this.lastUnpackedVisual = uSig;
      disposeGroupGeometries(this.unpackedGroup);
      const floorY = 0.51;
      if (uVis >= 1) this.unpackedGroup.add(buildMiniStagingTable(-0.32, floorY, -0.82, this.crateWoodMat, this.mats.darkTimber));
      if (uVis >= 2) this.unpackedGroup.add(buildMiniStagingChair(-0.32, floorY, -0.35, Math.PI, this.crateWoodMat, this.mats.darkTimber));
      if (uVis >= 3) this.unpackedGroup.add(buildMiniStagingChair(-0.32, floorY, 0.12, 0.2, this.crateWoodMat, this.mats.darkTimber));
      if (uVis >= 4) this.unpackedGroup.add(buildMiniStagingTable(-0.32, floorY, 0.66, this.crateWoodMat, this.mats.darkTimber));
      if (uVis >= 5) this.unpackedGroup.add(buildMiniStagingChair(-0.32, floorY, 1.15, Math.PI, this.crateWoodMat, this.mats.darkTimber));
      for (let cs = 0; cs < cVis; cs++) {
        const sack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.15, 0.34, 7),
          this.coalCrateMat
        );
        sack.position.set(-0.92, floorY + 0.17, 0.62 + cs * 0.3);
        this.unpackedGroup.add(sack);
        const tie = new THREE.Mesh(
          new THREE.TorusGeometry(0.11, 0.018, 5, 8),
          this.copperStrapMat
        );
        tie.rotation.x = Math.PI / 2;
        tie.position.set(-0.92, floorY + 0.28, 0.62 + cs * 0.3);
        this.unpackedGroup.add(tie);
      }
      if (pVis > 0) {
        const basketMat = new THREE.MeshStandardMaterial({ color: 0x8f6b3e, roughness: 0.9 });
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x5cb85c, roughness: 0.78 });
        for (let ps = 0; ps < pVis; ps++) {
          const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.22, 8), basketMat);
          basket.position.set(-0.92, floorY + 0.11, -0.78 + ps * 0.34);
          this.unpackedGroup.add(basket);
          const produce = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 5), leafMat);
          produce.scale.set(1.0, 0.65, 1.0);
          produce.position.set(-0.92, floorY + 0.22, -0.78 + ps * 0.34);
          this.unpackedGroup.add(produce);
        }
      }
      this.unpackedGroup.traverse((ch) => {
        ch.userData = { pickType: 'export_house', exportId: this.id };
      });
    }
  }

  update(
    dt: number,
    elapsed: number,
    data: ExportHouseData,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean
  ): void {
    const keys: ExportUpgradeKey[] = ['packing', 'storage', 'wagon', 'trade', 'exterior'];
    let changed = false;
    for (const k of keys) {
      if (data.upgrades[k] !== this.upgradeSnapshot[k]) {
        changed = true;
        this.upgradeSnapshot[k] = data.upgrades[k];
      }
    }
    if (changed) {
      this.rebuildShellAndRoof(data.upgrades);
      this.rebuildInterior(data.upgrades);
    }
    this.rebuildCrates(
      data.packedBoxes,
      data.packedCoalBoxes,
      data.packedCropBoxes ?? 0,
      data.packedMeatBoxes ?? 0,
      data.packedLumberBoxes ?? 0,
      data.unpackedFurniture,
      data.unpackedCoal,
      data.unpackedCrops ?? 0
    );

    // Animate hinged crate lid & weighing scale beam while packers box ANY of the 5 trade commodities!
    const packing =
      data.insideCount > 0 &&
      (data.unpackedFurniture >= 2 ||
        data.unpackedCoal >= 3 ||
        (data.unpackedCrops ?? 0) >= 2 ||
        (data.unpackedMeat ?? 0) >= 2 ||
        (data.unpackedLumber ?? 0) >= 2) &&
      data.packedBoxes < data.maxBoxes;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      packing ? 1.0 : 0.0,
      1 - Math.exp(-(packing ? 4.5 : 2.8) * dt)
    );
    if (this.activePackingLid) {
      this.activePackingLid.rotation.x =
        -0.86 + (0.5 + 0.5 * Math.sin(elapsed * 2.8)) * 0.85 * this.workSpinFactor;
    }
    if (this.freightScaleBeam) {
      this.freightScaleBeam.rotation.z =
        Math.sin(elapsed * (packing ? 2.4 : 0.6)) * (0.02 + this.workSpinFactor * 0.14);
    }
    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.65);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 3.6);
      this.pulseRingMat.opacity = (1 - this.pulseTimer) * 0.74;
    } else {
      this.pulseRing.visible = false;
    }
    if (this.outputPop < 1) {
      this.outputPop = Math.min(1, this.outputPop + dt * 3.2);
      const b = 1 + Math.sin(this.outputPop * Math.PI) * 0.15;
      this.crateStackGroup.scale.set(b, b, b);
    } else if (this.crateStackGroup.scale.x !== 1) {
      this.crateStackGroup.scale.set(1, 1, 1);
    }

    const s = THREE.MathUtils.clamp(data.buildProgress, 0.05, 1);
    this.contentGroup.scale.set(1, 1 - Math.pow(1 - s, 3), 1);

    const distToCam = cameraPos.distanceTo(this.worldCenter);
    const distToFocus = cameraTarget.distanceTo(this.worldCenter);
    const shouldReveal =
      forceRoofOpen || distToCam < 16.5 || (distToFocus < 5.5 && distToCam < 21.5);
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
      this.roofGroup.position.y = this.roofOpenFactor * 2.2;
      const op = 1 - this.roofOpenFactor;
      for (const rm of this.roofMats) {
        rm.transparent = true;
        rm.opacity = op;
        rm.depthWrite = false;
      }
    }

    const readyToExport = data.packedBoxes >= data.maxBoxes && data.wagonState === 'docked';
    this.exportReadyBeacon.visible = readyToExport;
    if (readyToExport) {
      this.exportReadyBeacon.rotation.y = elapsed * 2.2;
      this.exportReadyBeacon.position.y = 5.15 + Math.sin(elapsed * 4.5) * 0.16;
      this.readyRingMat.opacity = 0.45 + Math.sin(elapsed * 5.0) * 0.25;
    }

    const warmthGlow: Record<WarmthBand, number> = {
      warm: 2.2,
      chilly: 1.55,
      cold: 0.85,
      freezing: 0.4
    };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
