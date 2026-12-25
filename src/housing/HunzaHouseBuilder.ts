import * as THREE from 'three';
import {
  FLOWER_COLORS,
  HOUSE_TIER_SPECS,
  HouseTier,
  HunzaMaterialPalette
} from './HunzaHouseSpecs';

export interface HouseLocalAnchors {
  frontDoorLocal: THREE.Vector3;
  frontGateLocal: THREE.Vector3;
  drivewayMouthLocal: THREE.Vector3;
  carSlotLocal: THREE.Vector3;
  bukhariLocal: THREE.Vector3;
  livingSlotLocal: THREE.Vector3;
  kitchenSlotLocal: THREE.Vector3;
  verandaSlotLocal: THREE.Vector3;
  bedSlotsLocal: THREE.Vector3[];
}

export interface BuiltHunzaHouse {
  root: THREE.Group;
  foundationGroup: THREE.Group;
  yardGroup: THREE.Group;
  connectorsGroup: THREE.Group;
  interiorGroup: THREE.Group;
  backWallsGroup: THREE.Group;
  frontWallsGroup: THREE.Group;
  roofGroup: THREE.Group;
  roofFadeMaterials: THREE.MeshStandardMaterial[];
  anchors: HouseLocalAnchors;
}

function addFramedWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  w: number,
  h: number,
  mats: HunzaMaterialPalette
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.14), mats.deodarTimber);
  g.add(frame);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.17), mats.windowGlass);
  g.add(glass);
  const mV = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.19), mats.deodarTimber);
  g.add(mV);
  const mH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.19), mats.deodarTimber);
  g.add(mH);
  parent.add(g);
}

function addPlatformBed(
  parent: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  mats: HunzaMaterialPalette
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 1.98), mats.deodarTimber);
  frame.position.y = 0.17;
  frame.castShadow = true;
  g.add(frame);

  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.78, 0.1), mats.carvedTimber);
  headboard.position.set(0, 0.56, -0.94);
  g.add(headboard);

  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.2, 1.84), mats.bedLinen);
  mattress.position.y = 0.42;
  g.add(mattress);

  const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 1.18), mats.bedBlanket);
  blanket.position.set(0, 0.43, 0.3);
  g.add(blanket);

  for (const px of [-0.34, 0.34]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.32), mats.bedLinen);
    pillow.position.set(px, 0.56, -0.66);
    g.add(pillow);
  }

  // Nightstand + warm glowing bedside lamp
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), mats.deodarTimber);
  stand.position.set(1.02, 0.22, -0.72);
  g.add(stand);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 8), mats.carvedTimber);
  lampBase.position.set(1.02, 0.51, -0.72);
  g.add(lampBase);
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.2, 10), mats.lampGlow);
  lampShade.position.set(1.02, 0.66, -0.72);
  g.add(lampShade);

  // Wooden foot storage chest
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.38, 0.4), mats.carvedTimber);
  chest.position.set(0, 0.19, 1.24);
  g.add(chest);

  parent.add(g);
}

function addApricotTree(parent: THREE.Group, x: number, z: number, mats: HunzaMaterialPalette): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 1.65, 7), mats.deodarTimber);
  trunk.position.y = 0.82;
  trunk.rotation.z = 0.06;
  trunk.castShadow = true;
  g.add(trunk);

  const blobs: Array<[number, number, number, number]> = [
    [0, 2.25, 0, 1.05],
    [-0.68, 1.98, 0.38, 0.72],
    [0.65, 2.08, -0.32, 0.78],
    [0.2, 2.65, 0.42, 0.68],
    [-0.4, 2.48, -0.45, 0.65]
  ];
  for (const [bx, by, bz, r] of blobs) {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mats.apricotBlossom);
    crown.position.set(bx, by, bz);
    crown.castShadow = true;
    g.add(crown);
  }
  parent.add(g);
}

/**
 * Builds a complete procedural Hunza / Gilgit-Baltistan Single-Family House
 * strictly organized into the 6 mandatory child groups:
 *   1. foundationGroup  (3.6m deep stone plinth, plot base, stone steps)
 *   2. yardGroup        (stone garden wall, lawn, InstancedMesh flowers, apricot tree, timber car porch, connectors)
 *   3. interiorGroup    (timber floor, partitions, bukhari stove, sofa, crimson rug, U-kitchen, bedrooms)
 *   4. backWallsGroup   (full-height 2.8m rear & side mud-plaster walls with deodar beams & windows)
 *   5. frontWallsGroup  (front-facing walls that lower smoothly to 1.1m half-height on cutaway)
 *   6. roofGroup        (hipped charcoal slate roof, rafters, central shingri skylight lantern & stone chimney)
 */
export function buildHunzaHouse(
  tier: HouseTier,
  mats: HunzaMaterialPalette,
  houseId: number
): BuiltHunzaHouse {
  const spec = HOUSE_TIER_SPECS[tier];
  const root = new THREE.Group();
  root.userData = { houseId, houseTier: tier };

  const foundationGroup = new THREE.Group();
  const yardGroup = new THREE.Group();
  const connectorsGroup = new THREE.Group();
  const interiorGroup = new THREE.Group();
  const backWallsGroup = new THREE.Group();
  const frontWallsGroup = new THREE.Group();
  const roofGroup = new THREE.Group();

  yardGroup.add(connectorsGroup);
  root.add(foundationGroup, yardGroup, interiorGroup, backWallsGroup, frontWallsGroup, roofGroup);

  const { plotW, plotD, bodyW, bodyD, bodyOffsetX: bx, bodyOffsetZ: bz } = spec;
  const wallH = 2.8;
  const wallT = 0.24;
  const plinthDepth = 3.6;

  // ===========================================================================
  // 1. FOUNDATION GROUP (Deep Dressed Mountain-Stone Plinth & Plot Base)
  // ===========================================================================
  // Full plot stone retaining skirt extending 3.6m below y=0 -> ZERO floating corners on steep valley slopes!
  const plotBase = new THREE.Mesh(new THREE.BoxGeometry(plotW, plinthDepth, plotD), mats.stonePlinth);
  plotBase.position.set(0, -plinthDepth * 0.5, 0);
  plotBase.receiveShadow = true;
  plotBase.castShadow = true;
  foundationGroup.add(plotBase);

  // Raised house stone plinth band (+0.42m above yard level)
  const housePlinthH = 0.42;
  const housePlinth = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW + 0.28, housePlinthH + 0.4, bodyD + 0.28),
    mats.stonePlinth
  );
  housePlinth.position.set(bx, housePlinthH * 0.5 - 0.2, bz);
  housePlinth.receiveShadow = true;
  housePlinth.castShadow = true;
  foundationGroup.add(housePlinth);

  const floorY = housePlinthH;

  // Front Veranda stone deck + 3 wide dressed-stone entry steps (+Z front)
  const verandaD = 1.65;
  const verandaW = Math.min(bodyW * 0.72, 5.2);
  const verandaZ = bz + bodyD * 0.5 + verandaD * 0.5;
  const verandaSlab = new THREE.Mesh(
    new THREE.BoxGeometry(verandaW, housePlinthH, verandaD),
    mats.stonePlinth
  );
  verandaSlab.position.set(bx, housePlinthH * 0.5, verandaZ);
  verandaSlab.receiveShadow = true;
  foundationGroup.add(verandaSlab);

  for (let s = 0; s < 3; s++) {
    const stepH = housePlinthH * ((3 - s) / 3);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.0, stepH, 0.36), mats.stonePaver);
    step.position.set(bx, stepH * 0.5, bz + bodyD * 0.5 + verandaD + 0.18 + s * 0.34);
    step.receiveShadow = true;
    foundationGroup.add(step);
  }

  // ===========================================================================
  // 2. YARD GROUP (Carved Veranda, Timber Car Porch, Stone Wall, Garden, Flowers & Apricot Tree)
  // ===========================================================================
  // Stone paved courtyard apron across the front of the plot
  const frontPaver = new THREE.Mesh(new THREE.BoxGeometry(plotW - 0.3, 0.08, plotD - 0.3), mats.stonePaver);
  frontPaver.position.set(0, 0.04, 0);
  frontPaver.receiveShadow = true;
  yardGroup.add(frontPaver);

  // Carved Wooden Front Veranda Posts, Top Beam & Bench Seating
  const postCount = tier === 'large' ? 4 : 3;
  const postZ = bz + bodyD * 0.5 + verandaD - 0.18;
  for (let i = 0; i < postCount; i++) {
    const px = bx - verandaW * 0.46 + (verandaW * 0.92 * i) / (postCount - 1);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.18), mats.carvedTimber);
    post.position.set(px, floorY + 1.18, postZ);
    post.castShadow = true;
    yardGroup.add(post);
  }
  const verandaBeam = new THREE.Mesh(new THREE.BoxGeometry(verandaW + 0.2, 0.22, 0.24), mats.carvedTimber);
  verandaBeam.position.set(bx, floorY + 2.38, postZ);
  verandaBeam.castShadow = true;
  yardGroup.add(verandaBeam);

  // Wooden veranda bench + neatly stacked deodar firewood
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.38, 0.44), mats.deodarTimber);
  bench.position.set(bx - verandaW * 0.3, floorY + 0.19, verandaZ + 0.1);
  yardGroup.add(bench);
  for (let log = 0; log < 4; log++) {
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 6), mats.deodarTimber);
    fw.rotation.z = Math.PI / 2;
    fw.position.set(bx + verandaW * 0.34, floorY + 0.1 + (log % 2) * 0.13, verandaZ - 0.3 + Math.floor(log / 2) * 0.14);
    yardGroup.add(fw);
  }

  // Open Timber-Frame Car Porch on Right Flank (+X side!)
  const carportW = spec.carSlots === 2 ? 5.2 : 3.2;
  const carportD = 4.6;
  const carportX = plotW * 0.5 - carportW * 0.5 - 0.35;
  const carportZ = plotD * 0.5 - carportD * 0.5 - 0.35;

  const carportPad = new THREE.Mesh(new THREE.BoxGeometry(carportW, 0.1, carportD), mats.stonePaver);
  carportPad.position.set(carportX, 0.06, carportZ);
  carportPad.receiveShadow = true;
  yardGroup.add(carportPad);

  // Low stone curb framing outer side of car porch
  const cpCurb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.58, carportD), mats.stonePlinth);
  cpCurb.position.set(carportX + carportW * 0.5 - 0.14, 0.29, carportZ);
  yardGroup.add(cpCurb);

  if (tier !== 'small') {
    // Open Timber Posts & Pitched Overhead Rafters (matching the reference render!)
    const cpH = 2.45;
    for (const sx of [-carportW * 0.46, carportW * 0.46]) {
      for (const sz of [-carportD * 0.44, 0, carportD * 0.44]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, cpH, 0.16), mats.carvedTimber);
        p.position.set(carportX + sx, cpH * 0.5, carportZ + sz);
        p.castShadow = true;
        yardGroup.add(p);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, carportD + 0.2), mats.carvedTimber);
      rail.position.set(carportX + sx, cpH + 0.06, carportZ);
      yardGroup.add(rail);
    }
    const rafterCount = 6;
    for (let r = 0; r < rafterCount; r++) {
      const rz = carportZ - carportD * 0.45 + (carportD * 0.9 * r) / (rafterCount - 1);
      const rafterL = new THREE.Mesh(new THREE.BoxGeometry(carportW * 0.58, 0.12, 0.12), mats.deodarTimber);
      rafterL.position.set(carportX - carportW * 0.24, cpH + 0.42, rz);
      rafterL.rotation.z = 0.28;
      rafterL.castShadow = true;
      yardGroup.add(rafterL);

      const rafterR = new THREE.Mesh(new THREE.BoxGeometry(carportW * 0.58, 0.12, 0.12), mats.deodarTimber);
      rafterR.position.set(carportX + carportW * 0.24, cpH + 0.42, rz);
      rafterR.rotation.z = -0.28;
      rafterR.castShadow = true;
      yardGroup.add(rafterR);
    }
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, carportD + 0.24), mats.carvedTimber);
    ridge.position.set(carportX, cpH + 0.72, carportZ);
    yardGroup.add(ridge);
  }

  // Front/Left Lush Grass Garden, Low Mountain Stone Boundary Wall, Apricot Tree & InstancedMesh Flowers!
  const gardenW = Math.max(2.6, plotW * 0.5 + bx - bodyW * 0.5 - 0.4);
  const lawnX = -plotW * 0.5 + gardenW * 0.5 + 0.35;
  const lawnZ = 0.4;
  const lawnD = plotD - 1.4;
  if (gardenW > 1.8) {
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(gardenW, 0.1, lawnD), mats.lawnGrass);
    lawn.position.set(lawnX, 0.08, lawnZ);
    lawn.receiveShadow = true;
    yardGroup.add(lawn);
  }

  // Front lawn strip beside front gate
  const frontLawn = new THREE.Mesh(new THREE.BoxGeometry(plotW * 0.34, 0.1, 1.8), mats.lawnGrass);
  frontLawn.position.set(bx - 1.6, 0.08, plotD * 0.5 - 1.25);
  yardGroup.add(frontLawn);

  // Low Mountain-Stone Boundary Wall around garden (with open gate + driveway mouth!)
  const wallLowH = 0.62;
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, wallLowH, plotD - 0.2), mats.stonePlinth);
  leftWall.position.set(-plotW * 0.5 + 0.18, wallLowH * 0.5, 0);
  leftWall.castShadow = true;
  yardGroup.add(leftWall);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(plotW - 0.2, wallLowH, 0.32), mats.stonePlinth);
  backWall.position.set(0, wallLowH * 0.5, -plotD * 0.5 + 0.18);
  yardGroup.add(backWall);

  // Front stone wall left of gate
  const frontWallL = new THREE.Mesh(new THREE.BoxGeometry(plotW * 0.36, wallLowH, 0.32), mats.stonePlinth);
  frontWallL.position.set(-plotW * 0.31, wallLowH * 0.5, plotD * 0.5 - 0.18);
  yardGroup.add(frontWallL);

  // Blooming Pink Apricot Tree (Medium & Large tiers!)
  if (spec.hasCourtyard) {
    addApricotTree(yardGroup, -plotW * 0.5 + 1.65, -plotD * 0.22, mats);
  }

  // InstancedMesh Colorful Low-Poly Flower Clusters (#E8922D, #C93B4B, #E8A6B8, #F4F1EA) — 1 draw call!
  const flowerPts: Array<[number, number]> = [];
  for (let f = 0; f < (tier === 'small' ? 14 : 34); f++) {
    const row = f % 2;
    const fx =
      row === 0
        ? -plotW * 0.5 + 0.72 + ((f * 17) % 100) * 0.015
        : -plotW * 0.44 + ((f * 23) % 100) * (plotW * 0.0036);
    const fz =
      row === 0
        ? -plotD * 0.35 + (f / 34) * (plotD * 0.72)
        : plotD * 0.5 - 0.72 - ((f * 13) % 100) * 0.008;
    flowerPts.push([fx, fz]);
  }
  const flowerGeom = new THREE.DodecahedronGeometry(0.14, 0);
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const flowersInst = new THREE.InstancedMesh(flowerGeom, flowerMat, flowerPts.length);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  for (let i = 0; i < flowerPts.length; i++) {
    dummy.position.set(flowerPts[i][0], 0.22, flowerPts[i][1]);
    dummy.scale.setScalar(0.85 + (i % 3) * 0.22);
    dummy.updateMatrix();
    flowersInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(FLOWER_COLORS[i % FLOWER_COLORS.length]);
    flowersInst.setColorAt(i, cTmp);
  }
  flowersInst.instanceMatrix.needsUpdate = true;
  if (flowersInst.instanceColor) flowersInst.instanceColor.needsUpdate = true;
  yardGroup.add(flowersInst);

  // Small dark-green garden shrubs
  for (let s = 0; s < 5; s++) {
    const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), mats.shrubGreen);
    shrub.position.set(-plotW * 0.5 + 0.85, 0.28, -plotD * 0.34 + s * (plotD * 0.17));
    yardGroup.add(shrub);
  }

  // ===========================================================================
  // 3. INTERIOR GROUP (Timber Floor, Partitions, Bukhari Stove, Sofa, U-Kitchen, Bedrooms)
  // ===========================================================================
  interiorGroup.position.set(bx, floorY, bz);

  // Warm Timber Plank Floor (#A8794C)
  const floorSlab = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW - wallT * 1.4, 0.08, bodyD - wallT * 1.4),
    mats.plankFloor
  );
  floorSlab.position.y = 0.04;
  floorSlab.receiveShadow = true;
  interiorGroup.add(floorSlab);

  // Central Living Hall: Crimson Woven Rug (#8F2D2D), Sofa + Cushions, Low Tea Table & Iron Bukhari Stove!
  const rug = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.025, 2.0), mats.crimsonRug);
  rug.position.set(0, 0.095, bodyD * 0.16);
  rug.receiveShadow = true;
  interiorGroup.add(rug);

  // Black Iron Bukhari Wood Stove (#232629) + Emissive Amber Firebox (#FF8C24) + Stovepipe!
  const bukhariX = -0.82;
  const bukhariZ = bodyD * 0.05;
  const stoveBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.58), mats.bukhariIron);
  stoveBody.position.set(bukhariX, 0.47, bukhariZ);
  stoveBody.castShadow = true;
  interiorGroup.add(stoveBody);

  const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.06), mats.fireboxGlow);
  firebox.position.set(bukhariX, 0.44, bukhariZ + 0.28);
  interiorGroup.add(firebox);

  const stovePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 2.2, 8), mats.bukhariIron);
  stovePipe.position.set(bukhariX, 1.92, bukhariZ);
  interiorGroup.add(stovePipe);

  // Modern Wooden Sofa + Embroidered Cushions + Low Tea Table
  const sofa = new THREE.Group();
  sofa.position.set(0.95, 0.08, bodyD * 0.18);
  sofa.rotation.y = -Math.PI / 2;
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.34, 0.74), mats.deodarTimber);
  sofaBase.position.y = 0.17;
  sofa.add(sofaBase);
  const sofaSeat = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.18, 0.64), mats.sofaFabric);
  sofaSeat.position.y = 0.39;
  sofa.add(sofaSeat);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.5, 0.16), mats.sofaFabric);
  sofaBack.position.set(0, 0.64, -0.26);
  sofa.add(sofaBack);
  for (const cx of [-0.52, 0.52]) {
    const cush = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.14), mats.cushionAccent);
    cush.position.set(cx, 0.6, -0.12);
    sofa.add(cush);
  }
  interiorGroup.add(sofa);

  const teaTable = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.56), mats.carvedTimber);
  teaTable.position.set(0.1, 0.25, bodyD * 0.18);
  interiorGroup.add(teaTable);
  const teapot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.14, 8), mats.ceramicMat);
  teapot.position.set(0.1, 0.49, bodyD * 0.18);
  interiorGroup.add(teapot);

  // Modern Compact U-Shaped Kitchen (Back-Center!) with Light Stone Countertop (#D6D1C7), Sink & Shelves
  const kZ = -bodyD * 0.5 + 0.62;
  const kW = tier === 'small' ? 2.2 : 2.6;
  const kBack = new THREE.Mesh(new THREE.BoxGeometry(kW, 0.84, 0.62), mats.deodarTimber);
  kBack.position.set(0, 0.48, kZ);
  interiorGroup.add(kBack);
  const kTop = new THREE.Mesh(new THREE.BoxGeometry(kW + 0.04, 0.08, 0.66), mats.counterStone);
  kTop.position.set(0, 0.92, kZ);
  interiorGroup.add(kTop);
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.4), mats.bukhariIron);
  sink.position.set(-0.45, 0.96, kZ);
  interiorGroup.add(sink);

  // Open Kitchen Wall Shelves + Ceramic Jars
  for (const sy of [1.52, 1.92]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.24), mats.carvedTimber);
    shelf.position.set(0.35, sy, -bodyD * 0.5 + 0.26);
    interiorGroup.add(shelf);
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.2, 8), mats.ceramicMat);
    jar.position.set(0.1 + sy * 0.2, sy + 0.13, -bodyD * 0.5 + 0.26);
    interiorGroup.add(jar);
  }

  if (tier !== 'small') {
    // U-Shaped Kitchen side return counters + low interior partition walls
    for (const side of [-1, 1]) {
      const kSide = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.84, 1.35), mats.deodarTimber);
      kSide.position.set(side * (kW * 0.5 - 0.27), 0.48, kZ + 0.92);
      interiorGroup.add(kSide);
      const kSideTop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 1.38), mats.counterStone);
      kSideTop.position.set(side * (kW * 0.5 - 0.27), 0.92, kZ + 0.92);
      interiorGroup.add(kSideTop);

      // Low interior room partition walls framing left & right bedrooms
      const partW = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, bodyD * 0.56), mats.mudPlaster);
      partW.position.set(side * (kW * 0.5 + 0.28), 0.84, -bodyD * 0.12);
      interiorGroup.add(partW);
    }
  }

  // Cozy Bedrooms (1 for Small, 2 for Medium, 3 + Hujra for Large!)
  const bedSlotsLocal: THREE.Vector3[] = [];
  if (tier === 'small') {
    addPlatformBed(interiorGroup, -bodyW * 0.26, -bodyD * 0.16, Math.PI / 2, mats);
    bedSlotsLocal.push(new THREE.Vector3(bx - bodyW * 0.26, floorY, bz - bodyD * 0.16));
  } else {
    const bedX = bodyW * 0.34;
    addPlatformBed(interiorGroup, -bedX, -bodyD * 0.1, Math.PI / 2, mats);
    addPlatformBed(interiorGroup, bedX, -bodyD * 0.1, -Math.PI / 2, mats);
    bedSlotsLocal.push(
      new THREE.Vector3(bx - bedX, floorY, bz - bodyD * 0.1),
      new THREE.Vector3(bx + bedX, floorY, bz - bodyD * 0.1)
    );
    // Wooden Wardrobe in left bedroom
    const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.75, 1.15), mats.carvedTimber);
    wardrobe.position.set(-bodyW * 0.42, 0.94, bodyD * 0.22);
    interiorGroup.add(wardrobe);

    if (tier === 'large') {
      // 3rd Bedroom + Guest Hujra seating area!
      addPlatformBed(interiorGroup, -bedX, bodyD * 0.24, Math.PI / 2, mats);
      bedSlotsLocal.push(new THREE.Vector3(bx - bedX, floorY, bz + bodyD * 0.24));
      const hujraRug = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.025, 1.6), mats.crimsonRug);
      hujraRug.position.set(bedX, 0.095, bodyD * 0.24);
      interiorGroup.add(hujraRug);
    }
  }

  // ===========================================================================
  // 4. BACK WALLS GROUP (Full-Height 2.8m Rear & Side Walls + Deodar Beams)
  // ===========================================================================
  backWallsGroup.position.set(bx, floorY, bz);

  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, wallH, wallT), mats.mudPlaster);
  rearWall.position.set(0, wallH * 0.5, -bodyD * 0.5 + wallT * 0.5);
  rearWall.castShadow = true;
  rearWall.receiveShadow = true;
  backWallsGroup.add(rearWall);

  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, bodyD), mats.mudPlaster);
    sideWall.position.set(side * (bodyW * 0.5 - wallT * 0.5), wallH * 0.5, 0);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    backWallsGroup.add(sideWall);

    // Horizontal Deodar Timber Reinforcing Beams along exterior sides
    for (const by of [0.85, 1.85, wallH - 0.1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, bodyD + 0.08), mats.deodarTimber);
      beam.position.set(side * (bodyW * 0.5 + 0.02), by, 0);
      backWallsGroup.add(beam);
    }
    // Framed Wooden Side Windows
    addFramedWindow(backWallsGroup, side * (bodyW * 0.5 + 0.02), 1.48, -bodyD * 0.12, Math.PI / 2, 1.2, 0.95, mats);
  }
  for (const by of [0.85, 1.85, wallH - 0.1]) {
    const rBeam = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.08, 0.14, 0.08), mats.deodarTimber);
    rBeam.position.set(0, by, -bodyD * 0.5 - 0.02);
    backWallsGroup.add(rBeam);
  }
  addFramedWindow(backWallsGroup, 0, 1.52, -bodyD * 0.5 - 0.02, 0, 1.35, 0.95, mats);

  // ===========================================================================
  // 5. FRONT WALLS GROUP (Drops smoothly from 2.8m -> 1.1m half-height on cutaway!)
  // ===========================================================================
  frontWallsGroup.position.set(bx, floorY, bz);

  const doorW = 1.15;
  const fSideW = (bodyW - doorW) * 0.5;
  for (const side of [-1, 1]) {
    const fw = new THREE.Mesh(new THREE.BoxGeometry(fSideW, wallH, wallT), mats.mudPlaster);
    fw.position.set(side * (doorW * 0.5 + fSideW * 0.5), wallH * 0.5, bodyD * 0.5 - wallT * 0.5);
    fw.castShadow = true;
    frontWallsGroup.add(fw);

    for (const by of [0.85, 1.85, wallH - 0.1]) {
      const fb = new THREE.Mesh(new THREE.BoxGeometry(fSideW + 0.04, 0.14, 0.08), mats.deodarTimber);
      fb.position.set(side * (doorW * 0.5 + fSideW * 0.5), by, bodyD * 0.5 + 0.02);
      frontWallsGroup.add(fb);
    }
    addFramedWindow(
      frontWallsGroup,
      side * (doorW * 0.5 + fSideW * 0.52),
      1.48,
      bodyD * 0.5 + 0.02,
      0,
      Math.min(1.15, fSideW * 0.62),
      0.95,
      mats
    );
  }
  // Timber Door Header & Carved Wooden Front Door
  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.16, 0.65, wallT), mats.mudPlaster);
  doorHeader.position.set(0, wallH - 0.325, bodyD * 0.5 - wallT * 0.5);
  frontWallsGroup.add(doorHeader);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.1, 2.1, 0.12), mats.carvedTimber);
  doorPanel.position.set(0, 1.05, bodyD * 0.5 - wallT * 0.5);
  frontWallsGroup.add(doorPanel);

  // ===========================================================================
  // 6. ROOF GROUP (Hipped Charcoal Slate Roof, Rafters, Shingri Skylight & Chimney)
  // ===========================================================================
  roofGroup.position.set(bx, floorY + wallH, bz);

  // Clone roof materials per house so opacity fades cleanly during 250ms cutaway animation!
  const rSlate = mats.slateRoof.clone();
  const rTimber = mats.carvedTimber.clone();
  const rStone = mats.stonePlinth.clone();
  const rGlass = mats.skylightGlass.clone();
  const roofFadeMaterials = [rSlate, rTimber, rStone, rGlass];

  const roofRadius = Math.hypot(bodyW + 1.15, bodyD + 1.15) * 0.5;
  const roofH = 1.95;
  const hippedRoof = new THREE.Mesh(new THREE.ConeGeometry(roofRadius, roofH, 4), rSlate);
  hippedRoof.rotation.y = Math.PI / 4;
  hippedRoof.scale.set((bodyW + 1.15) / (roofRadius * Math.SQRT2), 1, (bodyD + 1.15) / (roofRadius * Math.SQRT2));
  hippedRoof.position.y = roofH * 0.5 - 0.06;
  hippedRoof.castShadow = true;
  roofGroup.add(hippedRoof);

  // Timber eaves fascia trim
  const eaves = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.95, 0.16, bodyD + 0.95), rTimber);
  eaves.position.y = -0.02;
  roofGroup.add(eaves);

  // Traditional Hunza Wooden Central Skylight Lantern (Shingri) + Pyramid Glass Dome!
  const shingriBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.55, 1.75), rTimber);
  shingriBase.position.y = roofH - 0.22;
  shingriBase.castShadow = true;
  roofGroup.add(shingriBase);

  const shingriWin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 1.8), rGlass);
  shingriWin.position.y = roofH - 0.18;
  roofGroup.add(shingriWin);

  const shingriCap = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.62, 4), rSlate);
  shingriCap.rotation.y = Math.PI / 4;
  shingriCap.position.y = roofH + 0.32;
  roofGroup.add(shingriCap);

  const shingriGlassTop = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.44, 4), rGlass);
  shingriGlassTop.rotation.y = Math.PI / 4;
  shingriGlassTop.position.y = roofH + 0.48;
  roofGroup.add(shingriGlassTop);

  // Dressed-Stone Chimney aligned directly above the interior bukhari wood stove!
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.85, 0.68), rStone);
  chimney.position.set(bukhariX, 1.15, bukhariZ);
  chimney.castShadow = true;
  roofGroup.add(chimney);
  const chimneyCap = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.3, 4), rStone);
  chimneyCap.rotation.y = Math.PI / 4;
  chimneyCap.position.set(bukhariX, 2.22, bukhariZ);
  roofGroup.add(chimneyCap);

  // Tag all meshes with houseId for raycast clicking in Inspect & Bulldoze modes!
  root.traverse((ch) => {
    ch.userData = { houseId, houseTier: tier };
  });

  // Start in Closed Exterior Mode (interiorGroup hidden for distant LOD performance!)
  interiorGroup.visible = false;

  const anchors: HouseLocalAnchors = {
    frontDoorLocal: new THREE.Vector3(bx, floorY, bz + bodyD * 0.5 + 0.2),
    frontGateLocal: new THREE.Vector3(bx, 0, plotD * 0.5),
    drivewayMouthLocal: new THREE.Vector3(carportX, 0, plotD * 0.5),
    carSlotLocal: new THREE.Vector3(carportX, 0.12, carportZ),
    bukhariLocal: new THREE.Vector3(bx + bukhariX, floorY + 0.75, bz + bukhariZ),
    livingSlotLocal: new THREE.Vector3(bx + 0.2, floorY, bz + bodyD * 0.18),
    kitchenSlotLocal: new THREE.Vector3(bx, floorY, bz + kZ + 0.6),
    verandaSlotLocal: new THREE.Vector3(bx, floorY, verandaZ),
    bedSlotsLocal
  };

  return {
    root,
    foundationGroup,
    yardGroup,
    connectorsGroup,
    interiorGroup,
    backWallsGroup,
    frontWallsGroup,
    roofGroup,
    roofFadeMaterials,
    anchors
  };
}
