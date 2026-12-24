import * as THREE from 'three';
import {
  CarpentryData,
  CarpentryUpgradeKey,
  CarpentryUpgradeState,
  SawmillData,
  SawmillUpgradeKey,
  SawmillUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';
import { getFactorySizeSpec } from './simulation';

// Dynamic indoor working slots scaled cleanly to the current Sawmill building size (4 machines!)
export function getSawmillWorkSlot(
  slotIdx: number,
  assignedWorkers: number,
  sawbenchLevel: number
): { x: number; z: number; rotY: number } {
  const spec = getFactorySizeSpec(assignedWorkers, sawbenchLevel);
  const hw = spec.width / 2;
  const hd = spec.depth / 2;
  const slots = [
    { x: -hw + 1.45, z: -hd + 1.55, rotY: Math.PI }, // Machine 1: circular rip-saw & log carriage
    { x: -0.05, z: -hd + 1.5, rotY: Math.PI }, // Machine 2: crosscut band-saw gantry
    { x: -hw + 1.4, z: hd - 1.05, rotY: -Math.PI / 2 }, // Machine 3: hydraulic firewood splitter
    { x: 0.15, z: hd - 1.05, rotY: Math.PI / 2 } // Machine 4: plank planer & roller stacker
  ];
  return slots[slotIdx % slots.length];
}

// Dynamic indoor working slots scaled cleanly to the current Carpentry Factory building size (4 machines!)
export function getCarpentryWorkSlot(
  slotIdx: number,
  assignedWorkers: number,
  benchLevel: number
): { x: number; z: number; rotY: number } {
  const spec = getFactorySizeSpec(assignedWorkers, benchLevel);
  const hw = spec.width / 2;
  const hd = spec.depth / 2;
  const slots = [
    { x: -hw + 1.45, z: -hd + 1.55, rotY: Math.PI }, // Machine 1: joiner's planer & table sawbench
    { x: -hw + 1.45, z: hd - 1.05, rotY: 0 }, // Machine 2: wood-turning lathe
    { x: -0.1, z: -hd + 1.5, rotY: Math.PI }, // Machine 3: mortise & tenon drill press
    { x: -0.1, z: hd - 1.05, rotY: 0 } // Machine 4: hydraulic frame clamp & assembly press
  ];
  return slots[slotIdx % slots.length];
}

function createWorkshopWindow(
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
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.08, 0.22), frameMat);
  sill.position.set(0, -height / 2 - 0.08, 0.05);
  g.add(sill);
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

function createYardLamp(
  lx: number,
  lz: number,
  mats: BuildingMaterials,
  _windowMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.45, 0.11), mats.iron);
  pole.position.y = 1.225;
  pole.castShadow = true;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.14), mats.iron);
  arm.position.set(0.16, 2.44, 0);
  g.add(arm);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.1), mats.ledWarm);
  led.position.set(0.18, 2.39, 0);
  g.add(led);
  g.position.set(lx, 0, lz);
  return g;
}

function buildMiniCraftedChair(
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
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.3), woodMat);
  seat.position.y = 0.26;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.045), darkMat);
  back.position.set(0, 0.45, -0.13);
  g.add(back);
  for (const lx of [-0.11, 0.11]) {
    for (const lz of [-0.11, 0.11]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.26, 0.042), darkMat);
      leg.position.set(lx, 0.13, lz);
      g.add(leg);
    }
  }
  return g;
}

function buildMiniCraftedTable(
  x: number,
  y: number,
  z: number,
  woodMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.055, 0.48), woodMat);
  top.position.y = 0.46;
  g.add(top);
  for (const lx of [-0.28, 0.28]) {
    for (const lz of [-0.17, 0.17]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 0.055), darkMat);
      leg.position.set(lx, 0.22, lz);
      g.add(leg);
    }
  }
  return g;
}

/**
 * Shared helper to build a dynamically sized workshop shell & removable roof
 * strictly bounded inside plot envelope (width <= 7.1, depth <= 5.0 -> never overlaps roads!).
 */
function buildExpandableFactoryShell(opts: {
  shellGroup: THREE.Group;
  roofGroup: THREE.Group;
  width: number;
  depth: number;
  stage: number;
  exteriorLevel: number;
  chimneyLevel: number;
  timberMat: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  mats: BuildingMaterials;
  windowMat: THREE.MeshStandardMaterial;
  emberMat: THREE.MeshStandardMaterial;
  cloneRoofMat: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial;
  addSignIcon: (shell: THREE.Group, doorX: number, signZ: number) => void;
  pickType: string;
  idKey: string;
  idVal: string;
}): THREE.Vector3 {
  const {
    shellGroup,
    roofGroup,
    width: bodyW,
    depth: bodyD,
    stage,
    exteriorLevel,
    chimneyLevel,
    timberMat,
    roofMat,
    mats: m,
    windowMat,
    emberMat,
    cloneRoofMat,
    addSignIcon,
    pickType,
    idKey,
    idVal
  } = opts;

  const bodyH = 2.2 + (stage - 1) * 0.1;
  const wallT = 0.2;
  const floorY = 0.46;
  const wallY = floorY + bodyH / 2;
  const halfW = bodyW / 2;
  const halfD = bodyD / 2;
  const doorX = 0.25;

  const rRoof = cloneRoofMat(m.roofSlate);
  const rDarkClad = cloneRoofMat(m.darkCladding);
  const rSnow = cloneRoofMat(m.snowRoof);
  const rIron = cloneRoofMat(m.iron);
  const rBrass = cloneRoofMat(m.brass);
  const rSolar = cloneRoofMat(m.solarPanel);
  const rWindow = cloneRoofMat(windowMat);
  const rLedWarm = cloneRoofMat(m.ledWarm);
  void roofMat;

  const safetyYellowMat = new THREE.MeshStandardMaterial({ color: 0xe5ad32, roughness: 0.55 });
  const epoxyFloorMat = new THREE.MeshStandardMaterial({ color: 0x3b444e, roughness: 0.42, metalness: 0.18 });

  // Architectural concrete foundation slab
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW + 0.3, floorY, bodyD + 0.3),
    m.concrete
  );
  plinth.position.set(0, floorY / 2, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  shellGroup.add(plinth);

  // Clean polished industrial epoxy floor
  const floorBoard = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW - wallT * 1.4, 0.05, bodyD - wallT * 1.4),
    epoxyFloorMat
  );
  floorBoard.position.set(0, floorY + 0.025, 0);
  floorBoard.receiveShadow = true;
  shellGroup.add(floorBoard);

  // Machine bay work pad with crisp safety-yellow perimeter border!
  const padW = bodyW * 0.64;
  const padD = bodyD - 0.56;
  const padX = -bodyW * 0.14;
  const machinePad = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.018, padD), m.concrete);
  machinePad.position.set(padX, floorY + 0.055, 0);
  machinePad.receiveShadow = true;
  shellGroup.add(machinePad);

  for (const sz of [-padD / 2, padD / 2]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.022, 0.055), safetyYellowMat);
    strip.position.set(padX, floorY + 0.058, sz);
    shellGroup.add(strip);
  }
  const rightStripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, padD), safetyYellowMat);
  rightStripe.position.set(padX + padW / 2, floorY + 0.058, 0);
  shellGroup.add(rightStripe);

  // Modern CNC / Automation Control Pedestal with glowing cyan SCADA display inside factory!
  const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.88, 0.42), m.darkCladding);
  consoleBase.position.set(halfW - 0.56, floorY + 0.48, -halfD + 0.52);
  consoleBase.castShadow = true;
  shellGroup.add(consoleBase);
  const consoleScreen = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.04), m.ledCyan);
  consoleScreen.position.set(halfW - 0.56, floorY + 0.96, -halfD + 0.72);
  consoleScreen.rotation.x = -0.35;
  shellGroup.add(consoleScreen);

  // Modern architectural composite dark-steel exterior walls + bright interior light-concrete liner
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), m.darkCladding);
  backWall.position.set(0, wallY, -halfD + wallT / 2);
  backWall.castShadow = true;
  shellGroup.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), m.darkCladding);
  leftWall.position.set(-halfW + wallT / 2, wallY, 0);
  leftWall.castShadow = true;
  shellGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), m.darkCladding);
  rightWall.position.set(halfW - wallT / 2, wallY, 0);
  rightWall.castShadow = true;
  shellGroup.add(rightWall);

  const doorOpenW = stage >= 3 ? 1.42 : 1.24;
  const frontLeftW = Math.max(0.4, halfW + doorX - doorOpenW / 2);
  const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(frontLeftW, bodyH, wallT), m.darkCladding);
  frontLeft.position.set(-halfW + frontLeftW / 2, wallY, halfD - wallT / 2);
  frontLeft.castShadow = true;
  shellGroup.add(frontLeft);

  const frontRightW = Math.max(0.4, halfW - doorX - doorOpenW / 2);
  const frontRight = new THREE.Mesh(new THREE.BoxGeometry(frontRightW, bodyH, wallT), m.darkCladding);
  frontRight.position.set(halfW - frontRightW / 2, wallY, halfD - wallT / 2);
  frontRight.castShadow = true;
  shellGroup.add(frontRight);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.08, 0.44, wallT), m.darkCladding);
  lintel.position.set(doorX, floorY + bodyH - 0.22, halfD - wallT / 2);
  shellGroup.add(lintel);

  // Warm Nordic architectural timber accent band + concrete lower dado across front facade
  const frontDadoL = new THREE.Mesh(new THREE.BoxGeometry(frontLeftW - 0.1, 0.62, 0.05), m.concrete);
  frontDadoL.position.set(-halfW + frontLeftW / 2, floorY + 0.34, halfD + 0.025);
  shellGroup.add(frontDadoL);
  const frontDadoR = new THREE.Mesh(new THREE.BoxGeometry(frontRightW - 0.1, 0.62, 0.05), m.concrete);
  frontDadoR.position.set(halfW - frontRightW / 2, floorY + 0.34, halfD + 0.025);
  shellGroup.add(frontDadoR);

  // Warm wood accent strip differentiating wood-working factories cleanly
  const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.2, 0.24, 0.06), timberMat);
  accentStrip.position.set(0, floorY + bodyH - 0.2, halfD + 0.03);
  shellGroup.add(accentStrip);

  // Interior overhead LED task light bars along back & side walls
  const ledBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.65, 0.045, 0.06), m.ledWarm);
  ledBack.position.set(0, floorY + bodyH - 0.18, -halfD + wallT + 0.05);
  shellGroup.add(ledBack);

  // Brushed steel structural corner I-columns
  for (const cx of [-halfW, halfW]) {
    for (const cz of [-halfD, halfD]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, bodyH + 0.06, 0.24), m.iron);
      post.position.set(cx, wallY, cz);
      shellGroup.add(post);
    }
  }

  // Modern industrial roll-up glass-paneled bay door
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.08, 1.78, 0.24), m.iron);
  doorFrame.position.set(doorX, floorY + 0.89, halfD - wallT / 2);
  shellGroup.add(doorFrame);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW - 0.12, 1.66, 0.12), m.doorWood);
  doorPanel.position.set(doorX, floorY + 0.86, halfD - wallT / 2 + 0.03);
  shellGroup.add(doorPanel);
  const doorStrip = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW - 0.28, 0.32, 0.14), windowMat);
  doorStrip.position.set(doorX, floorY + 1.38, halfD - wallT / 2 + 0.03);
  shellGroup.add(doorStrip);

  // Wide modern panoramic factory windows
  const fWinL = createWorkshopWindow(Math.min(1.25, frontLeftW - 0.36), 0.96, m.iron, windowMat);
  fWinL.position.set(-halfW + frontLeftW * 0.5, 1.56, halfD + 0.03);
  shellGroup.add(fWinL);
  const fWinR = createWorkshopWindow(Math.min(1.25, frontRightW - 0.36), 0.96, m.iron, windowMat);
  fWinR.position.set(halfW - frontRightW * 0.5, 1.56, halfD + 0.03);
  shellGroup.add(fWinR);
  const rWin = createWorkshopWindow(Math.min(2.1, bodyD * 0.44), 0.96, m.iron, windowMat);
  rWin.rotation.y = Math.PI / 2;
  rWin.position.set(halfW + 0.03, 1.58, 0);
  shellGroup.add(rWin);

  // Strict-bounded Modern Concrete Loading Dock & Cantilevered Steel Canopy (always <= z +3.65!)
  const porchDepth = Math.min(1.04, 3.55 - halfD);
  const porchW = Math.min(bodyW - 0.8, exteriorLevel >= 2 ? 3.0 : 2.55);
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(porchW, 0.32, porchDepth), m.concrete);
  porchDeck.position.set(doorX, 0.19, halfD + porchDepth * 0.5);
  shellGroup.add(porchDeck);
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.15, 0.34), m.concrete);
  step.position.set(doorX, 0.075, Math.min(3.54, halfD + porchDepth + 0.12));
  shellGroup.add(step);

  const postOffset = porchW * 0.44;
  for (const side of [-1, 1]) {
    const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.98, 0.12), m.iron);
    pPost.position.set(doorX + side * postOffset, 1.32, halfD + porchDepth - 0.1);
    shellGroup.add(pPost);
  }
  const awning = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.18, 0.14, porchDepth + 0.2), m.darkCladding);
  awning.position.set(doorX, 2.38, halfD + porchDepth * 0.52);
  shellGroup.add(awning);
  const awningLed = new THREE.Mesh(new THREE.BoxGeometry(porchW - 0.3, 0.04, 0.06), m.ledWarm);
  awningLed.position.set(doorX, 2.3, halfD + porchDepth + 0.02);
  shellGroup.add(awningLed);
  const awningSnow = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.14, 0.1, porchDepth + 0.14), m.snowRoof);
  awningSnow.position.set(doorX, 2.48, halfD + porchDepth * 0.52);
  shellGroup.add(awningSnow);

  const signZ = Math.min(3.64, halfD + porchDepth + 0.12);
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.42, 0.09), m.darkCladding);
  signBoard.position.set(doorX, 2.42, signZ);
  shellGroup.add(signBoard);
  addSignIcon(shellGroup, doorX, signZ + 0.065);

  if (exteriorLevel >= 2 || stage >= 3) {
    const apronW = Math.min(7.35, bodyW + 0.4);
    const apronD = Math.min(6.3, bodyD + 1.32);
    const apronZ = Math.min(0.45, 3.65 - apronD / 2);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(apronW, 0.08, apronD), m.concrete);
    apron.position.set(0, 0.03, apronZ);
    apron.receiveShadow = true;
    shellGroup.add(apron);
    shellGroup.add(createYardLamp(-Math.min(3.15, halfW - 0.2), Math.min(3.36, halfD + 0.7), m, windowMat));
  }
  if (exteriorLevel >= 3) {
    shellGroup.add(createYardLamp(Math.min(3.15, halfW - 0.2), Math.min(3.36, halfD + 0.7), m, windowMat));
    const bx = Math.min(2.6, halfW - 0.7);
    const bz = Math.min(3.32, halfD + 0.68);
    const bStand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.68, 10), m.darkCladding);
    bStand.position.set(bx, 0.34, bz);
    shellGroup.add(bStand);
    const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.42, 10), emberMat);
    embers.position.set(bx, 0.88, bz);
    shellGroup.add(embers);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.2, 0.1, 10), m.iron);
    cap.position.set(bx, 1.12, bz);
    shellGroup.add(cap);
  }

  // Removable Modern Low-Pitch Industrial Roof + Glass Skylight Monitor + Solar Panels!
  const roofOverhangX = Math.min(0.4, 3.68 - halfW);
  const roofW = bodyW + roofOverhangX * 2;
  const roofD = bodyD + 0.72;
  const monoSlope = -0.14;

  const wedgeH = 0.76;
  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(-halfD, 0);
  wedgeShape.lineTo(halfD, 0);
  wedgeShape.lineTo(halfD, wedgeH);
  wedgeShape.closePath();
  const wedgeGeom = new THREE.ExtrudeGeometry(wedgeShape, { depth: bodyW - 0.06, bevelEnabled: false });
  wedgeGeom.rotateY(Math.PI / 2);
  wedgeGeom.translate(-(bodyW - 0.06) / 2, floorY + bodyH, 0);
  const wedgeMesh = new THREE.Mesh(wedgeGeom, rDarkClad);
  wedgeMesh.castShadow = true;
  roofGroup.add(wedgeMesh);

  // High industrial clerestory glass strip
  const clereStrip = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 1.0, 0.3, 0.08), rWindow);
  clereStrip.position.set(0, floorY + bodyH + 0.38, halfD - 0.04);
  roofGroup.add(clereStrip);

  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.2, roofD), rRoof);
  roofSlab.position.set(0, floorY + bodyH + 0.48, 0.04);
  roofSlab.rotation.x = monoSlope;
  roofSlab.castShadow = true;
  roofGroup.add(roofSlab);

  const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.14, 0.14, roofD - 0.14), rSnow);
  snowSlab.position.set(0, floorY + bodyH + 0.62, 0.04);
  snowSlab.rotation.x = monoSlope;
  roofGroup.add(snowSlab);

  const frontFascia = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.06, 0.22, 0.08), rIron);
  frontFascia.position.set(0, floorY + bodyH + 0.84, roofD / 2 + 0.02);
  roofGroup.add(frontFascia);

  if (exteriorLevel >= 2 || stage >= 3) {
    // Rooftop Solar Panels & warm edge accent bar
    const panelCount = stage >= 3 ? 3 : 2;
    for (let i = 0; i < panelCount; i++) {
      const sx = -halfW * 0.58 + (i / Math.max(1, panelCount - 1)) * (halfW * 1.16);
      const sFrame = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 1.52), rIron);
      sFrame.position.set(sx, floorY + bodyH + 0.74, 0.1);
      sFrame.rotation.x = monoSlope;
      roofGroup.add(sFrame);
      const sCell = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.09, 1.42), rSolar);
      sCell.position.set(sx, floorY + bodyH + 0.75, 0.1);
      sCell.rotation.x = monoSlope;
      roofGroup.add(sCell);
    }
    const roofLed = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.3, 0.04, 0.05), rLedWarm);
    roofLed.position.set(0, floorY + bodyH + 0.75, roofD / 2 + 0.06);
    roofGroup.add(roofLed);
  }

  if (exteriorLevel >= 3 || stage >= 4) {
    // Modern Industrial Dust-Extraction & HVAC Turbine Pod on roof
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.92), rIron);
    hvac.position.set(-halfW * 0.42, floorY + bodyH + 0.96, -0.55);
    roofGroup.add(hvac);
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.28, 10), rBrass);
    vent.position.set(-halfW * 0.42, floorY + bodyH + 1.32, -0.55);
    roofGroup.add(vent);
  }

  // Modern Insulated Stainless Industrial Exhaust Stack
  const chimX = halfW - 0.92;
  const chimZ = -halfD + 0.85;
  const chimH = chimneyLevel >= 2 ? 2.45 : 1.95;
  const chimStack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, chimH, 12), rIron);
  chimStack.position.set(chimX, floorY + bodyH + chimH * 0.48, chimZ);
  roofGroup.add(chimStack);
  const chimTopY = floorY + bodyH + chimH * 0.98;
  const chimCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.34, 0.18, 12),
    chimneyLevel === 3 ? rBrass : rIron
  );
  chimCrown.position.set(chimX, chimTopY, chimZ);
  roofGroup.add(chimCrown);

  const tagObj = (obj: THREE.Object3D) => {
    obj.traverse((ch) => {
      ch.userData = { pickType, [idKey]: idVal };
    });
  };
  tagObj(shellGroup);
  tagObj(roofGroup);

  return new THREE.Vector3(chimX, chimTopY + 0.2, chimZ);
}

/**
 * Enhanced 3D Sawmill / Wood-Cutting House Actor:
 * - Dynamically expands across 4 stages (5.4x3.9 -> 7.1x5.0) as more workers are assigned!
 * - PERFECTED 4-MACHINE WOOD-CUTTING PIPELINE:
 *   1. Sliding Log Feed Carriage + Spinning Circular Rip-Saw (with sawdust bursts!)
 *   2. Vertical Crosscut Band-Saw Gantry (reciprocating blade!)
 *   3. Hydraulic Wedge Firewood Splitter (reciprocating piston ram!)
 *   4. Spinning Plank Planer & Roller Conveyor feeding the dynamic Lumber Rack!
 */
export class SawmillActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly rawLogsGroup = new THREE.Group();
  readonly woodStackGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly millTimberMat: THREE.MeshStandardMaterial;
  private readonly millRoofMat: THREE.MeshStandardMaterial;
  private readonly bladeMat: THREE.MeshStandardMaterial;
  private readonly freshCutMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly flameGoldMat: THREE.MeshStandardMaterial;
  private readonly sawdustMat: THREE.MeshBasicMaterial;

  private sawBlades: THREE.Object3D[] = [];
  private feedCarriage: THREE.Object3D | null = null;
  private feedPlank: THREE.Object3D | null = null;
  private feedPlank2: THREE.Object3D | null = null;
  private overheadPulleys: THREE.Object3D[] = [];
  private bandSawHead: THREE.Object3D | null = null;
  private bandWheels: THREE.Object3D[] = [];
  private splitterRam: THREE.Object3D | null = null;
  private splitterPiston: THREE.Object3D | null = null;
  private splitHalfL: THREE.Object3D | null = null;
  private splitHalfR: THREE.Object3D | null = null;
  private planerDrum: THREE.Object3D | null = null;
  private planerRollers: THREE.Object3D[] = [];
  private planerPlank: THREE.Object3D | null = null;
  private sawdustPuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];
  private bandChipPuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];
  private flames: THREE.Mesh[] = [];
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: SawmillUpgradeState;
  private lastHallStage = -1;
  private lastRawLogVisual = -1;
  private lastWoodVisualTier = -1;
  private expansionPop = 1;
  private chimneyLocalPos = new THREE.Vector3(2.1, 5.4, -1.35);
  private roofOpenFactor = 0;
  private cutCycle = 0;
  private splitCycle = 0;
  private workSpinFactor = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private popTimers: Record<SawmillUpgradeKey, number> = {
    sawbench: 1,
    splitter: 1,
    storage: 1,
    hearth: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<SawmillUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      SawmillUpgradeKey,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        ringMat: THREE.MeshBasicMaterial;
        baseY: number;
      }
    >
  > = {};

  constructor(data: SawmillData, mats: BuildingMaterials, assignedWorkers = 0) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.6, data.z);

    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe2a8,
      emissive: 0xf09b3a,
      emissiveIntensity: 1.9,
      roughness: 0.25
    });
    this.millTimberMat = mats.timber.clone();
    this.millTimberMat.color.setHex(0x9c724d);
    this.millRoofMat = new THREE.MeshStandardMaterial({
      color: 0x2c473b,
      roughness: 0.85,
      metalness: 0.14
    });
    this.bladeMat = new THREE.MeshStandardMaterial({
      color: 0xd0dae2,
      roughness: 0.22,
      metalness: 0.9
    });
    this.freshCutMat = new THREE.MeshStandardMaterial({ color: 0xdab27c, roughness: 0.84 });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa03b,
      emissive: 0xff5a12,
      emissiveIntensity: 2.8
    });
    this.flameGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffe28a,
      emissive: 0xff9426,
      emissiveIntensity: 3.4
    });
    this.sawdustMat = new THREE.MeshBasicMaterial({
      color: 0xe8cc98,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.rawLogsGroup);
    this.contentGroup.add(this.woodStackGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd268,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0.1, 0.56, 0.1);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.35, 0.08, 6.4)),
      new THREE.LineBasicMaterial({ color: 0xd99848, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.4);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    const spec = getFactorySizeSpec(assignedWorkers, data.upgrades.sawbench);
    this.lastHallStage = spec.stage;
    this.rebuildShellAndRoof(data.upgrades, assignedWorkers);
    this.rebuildInterior(data.upgrades, assignedWorkers);
    this.rebuildWoodStacks(data.storedWood, assignedWorkers, data.upgrades.sawbench);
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

  private buildUpgradeBeacons(): void {
    const anchors: Record<SawmillUpgradeKey, [number, number, number]> = {
      sawbench: [-1.55, 2.35, -0.95],
      splitter: [-1.62, 2.15, 1.05],
      storage: [1.75, 2.25, 0.65],
      hearth: [2.05, 2.3, -1.3],
      exterior: [0.25, 2.55, 2.5]
    };
    const keys: SawmillUpgradeKey[] = ['sawbench', 'splitter', 'storage', 'hearth', 'exterior'];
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
        ch.userData = { pickType: 'sawmill_beacon', sawmillId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private tagStation(group: THREE.Group, key: SawmillUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'sawmill_item', sawmillId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: SawmillUpgradeState, assignedWorkers: number): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const spec = getFactorySizeSpec(assignedWorkers, u.sawbench);
    const hw = spec.width / 2;
    const hd = spec.depth / 2;

    if (this.beaconMeshes.sawbench) this.beaconMeshes.sawbench.group.position.set(-hw + 1.3, 2.35, -hd + 0.95);
    if (this.beaconMeshes.splitter) this.beaconMeshes.splitter.group.position.set(-hw + 1.3, 2.15, hd - 1.0);
    if (this.beaconMeshes.storage) this.beaconMeshes.storage.group.position.set(hw - 1.15, 2.25, 0.55);
    if (this.beaconMeshes.hearth) this.beaconMeshes.hearth.group.position.set(hw - 0.9, 2.3, -hd + 0.85);

    this.chimneyLocalPos = buildExpandableFactoryShell({
      shellGroup: this.shellGroup,
      roofGroup: this.roofGroup,
      width: spec.width,
      depth: spec.depth,
      stage: spec.stage,
      exteriorLevel: u.exterior,
      chimneyLevel: u.hearth,
      timberMat: this.millTimberMat,
      roofMat: this.millRoofMat,
      mats: this.mats,
      windowMat: this.windowMat,
      emberMat: this.emberMat,
      cloneRoofMat: (b) => this.cloneRoofMat(b),
      addSignIcon: (shell, dx, sz) => {
        const signBlade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 10), this.bladeMat);
        signBlade.rotation.x = Math.PI / 2;
        signBlade.position.set(dx, 2.34, sz);
        shell.add(signBlade);
      },
      pickType: 'sawmill',
      idKey: 'sawmillId',
      idVal: this.id
    });
  }

  private rebuildInterior(u: SawmillUpgradeState, assignedWorkers: number): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.sawBlades = [];
    this.overheadPulleys = [];
    this.bandWheels = [];
    this.planerRollers = [];
    this.sawdustPuffs = [];
    this.bandChipPuffs = [];
    this.flames = [];
    this.feedCarriage = null;
    this.feedPlank = null;
    this.feedPlank2 = null;
    this.bandSawHead = null;
    this.splitterRam = null;
    this.splitterPiston = null;
    this.splitHalfL = null;
    this.splitHalfR = null;
    this.planerDrum = null;
    this.planerPlank = null;

    const spec = getFactorySizeSpec(assignedWorkers, u.sawbench);
    const hw = spec.width / 2;
    const hd = spec.depth / 2;
    const floorY = 0.51;
    const m = this.mats;

    // --- OVERHEAD DRIVE LINE SHAFT & PULLEYS (links mill machines like a true timber factory!) ---
    const lineShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, spec.width * 0.58, 8),
      m.iron
    );
    lineShaft.rotation.z = Math.PI / 2;
    lineShaft.position.set(-hw * 0.25, floorY + 2.02, -hd + 0.88);
    this.interiorGroup.add(lineShaft);
    for (const px of [-hw + 1.34, -0.08]) {
      const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10), m.brass);
      pulley.rotation.z = Math.PI / 2;
      pulley.position.set(px, floorY + 2.02, -hd + 0.88);
      this.interiorGroup.add(pulley);
      this.overheadPulleys.push(pulley);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.15, 0.02), m.darkTimber);
      belt.position.set(px, floorY + 1.44, -hd + 0.96);
      this.interiorGroup.add(belt);
    }

    // --- MACHINE 1: LOG FEED CARRIAGE & CIRCULAR RIP-SAW (back-left) ---
    const sawbench = new THREE.Group();
    sawbench.position.set(-hw + 1.32, floorY, -hd + 0.92);

    const benchLen = Math.min(2.1, spec.width * 0.35);
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(benchLen, 0.1, 0.96),
      u.sawbench >= 2 ? m.iron : m.darkTimber
    );
    tableTop.position.y = 0.76;
    sawbench.add(tableTop);
    for (const lx of [-benchLen * 0.42, benchLen * 0.42]) {
      for (const lz of [-0.38, 0.38]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.74, 0.1), m.darkTimber);
        leg.position.set(lx, 0.37, lz);
        sawbench.add(leg);
      }
    }
    for (const rz of [-0.24, 0.24]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(benchLen - 0.08, 0.04, 0.05), m.iron);
      rail.position.set(0, 0.83, rz);
      sawbench.add(rail);
    }

    // Wheeled steel log carriage clamping & sliding the raw log straight into the blade!
    const carriage = new THREE.Group();
    carriage.position.set(-0.46, 0.87, 0.06);
    const carPlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.48), m.iron);
    carriage.add(carPlate);
    for (const cx of [-0.24, 0.24]) {
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.08), m.brass);
      jaw.position.set(cx, 0.08, 0.18);
      carriage.add(jaw);
    }
    const feedLog = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.96, 8), m.timber);
    feedLog.rotation.z = Math.PI / 2;
    feedLog.position.set(0, 0.12, -0.02);
    carriage.add(feedLog);
    sawbench.add(carriage);
    this.feedCarriage = carriage;

    // Two freshly cut planks emerging side-by-side off the outfeed side!
    const feedPlank = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.055, 0.17), this.freshCutMat);
    feedPlank.position.set(0.42, 0.86, -0.13);
    sawbench.add(feedPlank);
    this.feedPlank = feedPlank;

    const feedPlank2 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.055, 0.14), this.freshCutMat);
    feedPlank2.position.set(0.38, 0.86, 0.08);
    sawbench.add(feedPlank2);
    this.feedPlank2 = feedPlank2;

    // Overhead steel blade guard hood & sawdust chute
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.14), u.sawbench >= 2 ? m.brass : m.iron);
    guard.position.set(0.02, 1.24, 0);
    sawbench.add(guard);
    if (u.sawbench >= 2) {
      const crank = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 10), m.brass);
      crank.position.set(-0.55, 0.62, 0.5);
      sawbench.add(crank);
    }
    if (u.sawbench === 3) {
      const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.95, 8), m.iron);
      duct.position.set(0.02, 1.72, -0.05);
      sawbench.add(duct);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 10), m.brass);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0.55, 1.26, 0.36);
      sawbench.add(dial);
    }

    // Spinning Circular Rip-Saw Blades (1 or twin at Lv.3)
    const bladeXs = u.sawbench === 3 ? [-0.12, 0.18] : [0.02];
    for (const bx of bladeXs) {
      const bladeHub = new THREE.Group();
      bladeHub.position.set(bx, 0.92, 0);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.032, 14), this.bladeMat);
      disc.rotation.x = Math.PI / 2;
      bladeHub.add(disc);
      for (let t = 0; t < 6; t++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.036), this.bladeMat);
        bar.rotation.z = (t * Math.PI) / 6;
        bladeHub.add(bar);
      }
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.055, 8), m.brass);
      nut.rotation.x = Math.PI / 2;
      bladeHub.add(nut);
      sawbench.add(bladeHub);
      this.sawBlades.push(bladeHub);
    }

    for (let s = 0; s < 8; s++) {
      const puff = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), this.sawdustMat);
      puff.position.set(0.02, 1.06, 0);
      sawbench.add(puff);
      this.sawdustPuffs.push({ mesh: puff, baseX: 0.02, baseY: 1.02, baseZ: 0, phase: s * 0.125 });
    }
    this.tagStation(sawbench, 'sawbench');
    this.interiorGroup.add(sawbench);
    this.stationGroups.sawbench = sawbench;

    // --- MACHINE 2: CROSSCUT BAND-SAW GANTRY (back-center) ---
    const bandsaw = new THREE.Group();
    bandsaw.position.set(-0.08, floorY, -hd + 0.88);
    const bBase = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.68, 0.74), m.iron);
    bBase.position.y = 0.34;
    bandsaw.add(bBase);
    for (const px of [-0.38, 0.38]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.18, 0.085), u.sawbench >= 2 ? m.brass : m.iron);
      col.position.set(px, 1.08, -0.2);
      bandsaw.add(col);
    }
    const bandSawHead = new THREE.Group();
    bandSawHead.position.set(0, 1.24, -0.02);
    const headBar = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.24, 0.24), m.darkTimber);
    bandSawHead.add(headBar);
    // Two spinning brass band-saw wheels inside gantry head!
    for (const wx of [-0.31, 0.31]) {
      const bw = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), m.brass);
      bw.rotation.x = Math.PI / 2;
      bw.position.set(wx, 0, 0.11);
      bandSawHead.add(bw);
      this.bandWheels.push(bw);
    }
    const bandBlade = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.075, 0.02), this.bladeMat);
    bandBlade.position.set(0, -0.15, 0.08);
    bandSawHead.add(bandBlade);
    bandsaw.add(bandSawHead);
    this.bandSawHead = bandSawHead;
    const billet = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.68, 8), m.timber);
    billet.rotation.z = Math.PI / 2;
    billet.position.set(0, 0.78, 0.06);
    bandsaw.add(billet);
    for (let s = 0; s < 4; s++) {
      const chip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), this.sawdustMat);
      chip.position.set(0, 0.85, 0.06);
      bandsaw.add(chip);
      this.bandChipPuffs.push({ mesh: chip, baseX: 0, baseY: 0.82, baseZ: 0.08, phase: s * 0.25 });
    }
    this.tagStation(bandsaw, 'sawbench');
    this.interiorGroup.add(bandsaw);

    // --- MACHINE 3: HYDRAULIC WEDGE FIREWOOD SPLITTER (front-left) ---
    const splitter = new THREE.Group();
    splitter.position.set(-hw + 1.25, floorY, hd - 0.96);

    const sBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 0.64), m.iron);
    sBase.position.y = 0.28;
    splitter.add(sBase);
    // Hydraulic cylinder housing on left side
    const cylHouse = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 8), m.brass);
    cylHouse.rotation.z = Math.PI / 2;
    cylHouse.position.set(-0.56, 0.69, 0);
    splitter.add(cylHouse);
    if (u.splitter >= 2) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.72), m.iron);
      brace.position.set(0, 0.54, 0);
      splitter.add(brace);
    }
    if (u.splitter === 3) {
      const accum = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.52, 9), m.brass);
      accum.position.set(-0.58, 1.02, -0.14);
      splitter.add(accum);
    }

    // Extending steel piston rod
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.58, 8), this.bladeMat);
    piston.rotation.z = Math.PI / 2;
    piston.position.set(-0.28, 0.69, 0);
    splitter.add(piston);
    this.splitterPiston = piston;

    // Two animated log halves that pop cleanly apart when the wedge strikes!
    const halfL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.12), this.freshCutMat);
    halfL.position.set(0.32, 0.68, -0.06);
    splitter.add(halfL);
    this.splitHalfL = halfL;

    const halfR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.12), this.freshCutMat);
    halfR.position.set(0.32, 0.68, 0.06);
    splitter.add(halfR);
    this.splitHalfR = halfR;

    const wedge = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 4), this.bladeMat);
    wedge.rotation.z = Math.PI / 2;
    wedge.position.set(0.58, 0.69, 0);
    splitter.add(wedge);

    const splitterRam = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.24, 0.32),
      u.splitter === 3 ? m.brass : m.iron
    );
    splitterRam.position.set(-0.28, 0.69, 0);
    splitter.add(splitterRam);
    this.splitterRam = splitterRam;

    // Split firewood bin stacked beside machine
    const binBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.44), m.darkTimber);
    binBox.position.set(0.84, 0.11, 0.16);
    splitter.add(binBox);
    for (let fw = 0; fw < 6; fw++) {
      const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.3, 5), this.freshCutMat);
      piece.rotation.x = Math.PI / 2;
      piece.position.set(0.75 + (fw % 3) * 0.09, 0.24 + Math.floor(fw / 3) * 0.085, 0.16);
      splitter.add(piece);
    }
    this.tagStation(splitter, 'splitter');
    this.interiorGroup.add(splitter);
    this.stationGroups.splitter = splitter;

    // --- MACHINE 4: PLANK PLANER & ROLLER CONVEYOR (front-center) ---
    const planer = new THREE.Group();
    planer.position.set(0.12, floorY, hd - 0.96);
    const pFrame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.58, 0.68), m.darkTimber);
    pFrame.position.y = 0.29;
    planer.add(pFrame);
    // 4 spinning iron outfeed conveyor rollers
    for (let r = 0; r < 4; r++) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.58, 8), m.iron);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(-0.42 + r * 0.28, 0.62, 0);
      planer.add(roller);
      this.planerRollers.push(roller);
    }
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.66), u.sawbench >= 2 ? m.brass : m.iron);
    hood.position.set(0, 0.88, 0);
    planer.add(hood);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.58, 8), this.bladeMat);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, 0.77, 0);
    planer.add(drum);
    this.planerDrum = drum;
    const surfacedPlank = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.3), this.freshCutMat);
    surfacedPlank.position.set(0, 0.69, 0);
    planer.add(surfacedPlank);
    this.planerPlank = surfacedPlank;
    this.tagStation(planer, 'storage');
    this.interiorGroup.add(planer);

    // --- UNLIMITED LUMBER STORAGE RACK (right wing) + RAW LOG CRADLE ---
    const storage = new THREE.Group();
    storage.position.set(hw - 1.1, floorY, 0.58);
    const rackW = Math.min(1.9, spec.width * 0.3);
    const rackBase = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.12, 1.62), m.darkTimber);
    rackBase.position.y = 0.06;
    storage.add(rackBase);
    for (const rx of [-rackW * 0.44, rackW * 0.44]) {
      for (const rz of [-0.68, 0.68]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.095, u.storage === 3 ? 1.82 : 1.32, 0.095),
          u.storage === 3 ? m.brass : u.storage === 2 ? m.iron : m.darkTimber
        );
        post.position.set(rx, u.storage === 3 ? 0.91 : 0.66, rz);
        storage.add(post);
      }
    }
    // Cross-shelf beam at mid-height
    const midShelf = new THREE.Mesh(new THREE.BoxGeometry(rackW - 0.06, 0.06, 1.48), m.iron);
    midShelf.position.set(0, 0.74, 0);
    storage.add(midShelf);
    if (u.storage === 3) {
      const hoistRail = new THREE.Mesh(new THREE.BoxGeometry(rackW + 0.14, 0.08, 0.09), m.brass);
      hoistRail.position.set(0, 1.88, 0);
      storage.add(hoistRail);
      const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 5), m.iron);
      hook.position.set(0, 1.66, 0);
      storage.add(hook);
    }
    this.tagStation(storage, 'storage');
    this.interiorGroup.add(storage);
    this.stationGroups.storage = storage;

    // --- SAWDUST STOVE HEARTH (back-right) ---
    const hearth = new THREE.Group();
    hearth.position.set(hw - 0.9, floorY, -hd + 0.85);
    const stoveBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.44, 0.9, 8),
      u.hearth === 3 ? m.brass : u.hearth === 2 ? m.stone : m.iron
    );
    stoveBody.position.y = 0.45;
    hearth.add(stoveBody);
    const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.09), this.emberMat);
    doorGlow.position.set(0, 0.36, 0.38);
    hearth.add(doorGlow);
    if (u.hearth >= 3) {
      for (const fx of [-0.09, 0.09]) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.26, 5), this.flameGoldMat);
        fl.position.set(fx, 0.46, 0.4);
        hearth.add(fl);
        this.flames.push(fl);
      }
    }
    this.tagStation(hearth, 'hearth');
    this.interiorGroup.add(hearth);
    this.stationGroups.hearth = hearth;
  }

  private rebuildRawLogs(rawLogStock: number, assignedWorkers: number, sawbenchLevel: number): void {
    const spec = getFactorySizeSpec(assignedWorkers, sawbenchLevel);
    const visCount = Math.min(6, Math.max(0, rawLogStock));
    const key = visCount * 10 + spec.stage;
    if (key === this.lastRawLogVisual) return;
    this.lastRawLogVisual = key;
    disposeGroupGeometries(this.rawLogsGroup);
    if (visCount <= 0) return;

    const hw = spec.width / 2;
    const hd = spec.depth / 2;
    // Pine log cradle tucked right beside the front-left entrance & feed carriage!
    const cradleX = -hw + 0.56;
    const cradleZ = hd + 0.52;
    for (const rx of [-0.28, 0.28]) {
      const sk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.86), this.mats.darkTimber);
      sk.position.set(cradleX + rx, 0.07, cradleZ);
      this.rawLogsGroup.add(sk);
    }
    for (let i = 0; i < visCount; i++) {
      const row = Math.floor(i / 3);
      const col = i % 3;
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.105, 0.92, 8),
        this.mats.timber
      );
      log.rotation.z = Math.PI / 2;
      log.position.set(cradleX, 0.22 + row * 0.18, cradleZ - 0.24 + col * 0.24);
      log.castShadow = true;
      this.rawLogsGroup.add(log);
      // Fresh pale cut heartwood end ring on each felled tree log
      const end = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.935, 8),
        this.freshCutMat
      );
      end.rotation.z = Math.PI / 2;
      end.position.copy(log.position);
      this.rawLogsGroup.add(end);
    }
    this.tagStation(this.rawLogsGroup, 'sawbench');
  }

  private rebuildWoodStacks(storedWood: number, assignedWorkers: number, sawbenchLevel: number): void {
    const spec = getFactorySizeSpec(assignedWorkers, sawbenchLevel);
    const tier = Math.min(12, Math.ceil(storedWood / 6));
    const key = tier * 10 + spec.stage;
    if (key === this.lastWoodVisualTier) return;
    this.lastWoodVisualTier = key;
    disposeGroupGeometries(this.woodStackGroup);

    if (storedWood <= 0) return;
    const hw = spec.width / 2;
    const floorY = 0.51;
    const plankLen = Math.min(1.58, spec.width * 0.25);
    for (let i = 0; i < tier; i++) {
      const shelf = i >= 6 ? 1 : 0;
      const idx = i % 6;
      const layer = Math.floor(idx / 2);
      const side = idx % 2 === 0 ? -0.34 : 0.34;
      const yPos = floorY + (shelf === 0 ? 0.22 : 0.86) + layer * 0.16;
      const plankStack = new THREE.Mesh(
        new THREE.BoxGeometry(plankLen, 0.13, 0.52),
        layer % 2 === 0 ? this.freshCutMat : this.mats.timber
      );
      plankStack.position.set(hw - 1.1, yPos, 0.58 + side);
      this.woodStackGroup.add(plankStack);
      // Dark strapping tie band around each lumber bundle
      const tie = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.145, 0.54),
        this.mats.iron
      );
      tie.position.set(hw - 1.1, yPos, 0.58 + side);
      this.woodStackGroup.add(tie);
    }
    this.tagStation(this.woodStackGroup, 'storage');
  }

  update(
    dt: number,
    elapsed: number,
    data: SawmillData,
    assignedWorkers: number,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<SawmillUpgradeKey, boolean>
  ): void {
    const keys: SawmillUpgradeKey[] = ['sawbench', 'splitter', 'storage', 'hearth', 'exterior'];
    const spec = getFactorySizeSpec(assignedWorkers, data.upgrades.sawbench);
    let changed = false;
    for (const k of keys) {
      if (data.upgrades[k] !== this.upgradeSnapshot[k]) {
        changed = true;
        this.upgradeSnapshot[k] = data.upgrades[k];
        this.popTimers[k] = 0.05;
      }
    }
    const stageChanged = spec.stage !== this.lastHallStage;
    if (stageChanged) {
      this.lastHallStage = spec.stage;
      this.expansionPop = 0.05;
    }
    if (changed || stageChanged) {
      this.rebuildShellAndRoof(data.upgrades, assignedWorkers);
      this.rebuildInterior(data.upgrades, assignedWorkers);
    }
    this.rebuildRawLogs(data.rawLogStock, assignedWorkers, data.upgrades.sawbench);
    this.rebuildWoodStacks(data.storedWood, assignedWorkers, data.upgrades.sawbench);

    if (this.expansionPop < 1) {
      this.expansionPop = Math.min(1, this.expansionPop + dt * 2.8);
    }
    const popScale = this.expansionPop < 1 ? 1 + Math.sin(this.expansionPop * Math.PI) * 0.07 : 1;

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
    const eased = 1 - Math.pow(1 - s, 3);
    this.contentGroup.scale.set(popScale, eased * popScale, popScale);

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

    // PERFECTED 4-MACHINE WOOD-CUTTING ANIMATION!
    const working = data.insideCount > 0;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      working ? 1.0 : 0.0,
      1 - Math.exp(-(working ? 4.2 : 2.6) * dt)
    );
    const speedFactor = this.workSpinFactor;
    this.cutCycle = (this.cutCycle + dt * 0.72 * speedFactor) % 1;
    this.splitCycle = (this.splitCycle + dt * 0.9 * speedFactor) % 1;
    const bladeActive = speedFactor > 0.25 && this.cutCycle > 0.2 && this.cutCycle < 0.82;

    for (const pulley of this.overheadPulleys) {
      pulley.rotation.x += dt * 9.5 * speedFactor;
    }
    for (const blade of this.sawBlades) {
      blade.rotation.z -= dt * 16.0 * speedFactor;
    }
    if (this.feedCarriage) {
      const feedPos = this.cutCycle < 0.82 ? this.cutCycle / 0.82 : 1 - (this.cutCycle - 0.82) / 0.18;
      this.feedCarriage.position.x = -0.62 + feedPos * 0.64;
    }
    if (this.feedPlank) {
      this.feedPlank.position.x = 0.08 + this.cutCycle * 0.62;
    }
    if (this.feedPlank2) {
      this.feedPlank2.position.x = 0.02 + this.cutCycle * 0.6;
    }
    if (this.bandSawHead) {
      const bandWave = Math.sin(elapsed * 4.6) * speedFactor;
      this.bandSawHead.position.y = 1.14 + bandWave * 0.2;
    }
    for (const bw of this.bandWheels) {
      bw.rotation.z -= dt * 12.0 * speedFactor;
    }
    // Hydraulic wedge splitter ram extends & physically splits two log halves left/right on impact!
    const ramStroke =
      this.splitCycle < 0.55
        ? Math.sin((this.splitCycle / 0.55) * Math.PI * 0.5)
        : Math.max(0, 1 - (this.splitCycle - 0.55) / 0.45);
    if (this.splitterRam) {
      this.splitterRam.position.x = -0.34 + ramStroke * 0.42;
    }
    if (this.splitterPiston) {
      this.splitterPiston.position.x = -0.42 + ramStroke * 0.24;
    }
    const splitPop = this.splitCycle > 0.46 && this.splitCycle < 0.86 ? (this.splitCycle - 0.46) / 0.4 : 0;
    if (this.splitHalfL && this.splitHalfR) {
      this.splitHalfL.position.z = -0.06 - splitPop * 0.13;
      this.splitHalfL.rotation.y = splitPop * 0.35;
      this.splitHalfR.position.z = 0.06 + splitPop * 0.13;
      this.splitHalfR.rotation.y = -splitPop * 0.35;
    }
    if (this.planerDrum) {
      this.planerDrum.rotation.y += dt * 16 * speedFactor;
    }
    for (const roller of this.planerRollers) {
      roller.rotation.y -= dt * 9 * speedFactor;
    }
    if (this.planerPlank) {
      this.planerPlank.position.x = -0.42 + ((this.cutCycle * 1.15) % 1) * 0.84;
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
      this.woodStackGroup.scale.set(b, b, b);
    } else if (this.woodStackGroup.scale.x !== 1) {
      this.woodStackGroup.scale.set(1, 1, 1);
    }

    const showSawdust = speedFactor > 0.25 && this.roofOpenFactor > 0.25 && bladeActive;
    for (const sp of this.sawdustPuffs) {
      sp.mesh.visible = showSawdust;
      if (!showSawdust) continue;
      const cyc = (elapsed * 3.6 + sp.phase) % 1;
      sp.mesh.position.set(
        sp.baseX + (cyc - 0.2) * 0.56,
        sp.baseY + Math.sin(cyc * Math.PI) * 0.44,
        sp.baseZ + Math.sin(cyc * 11 + sp.phase * 8) * 0.18
      );
      sp.mesh.scale.setScalar(0.65 + (1 - cyc) * 0.75);
    }
    const showBandChips = speedFactor > 0.25 && this.roofOpenFactor > 0.25;
    for (const cp of this.bandChipPuffs) {
      cp.mesh.visible = showBandChips;
      if (!showBandChips) continue;
      const cyc = (elapsed * 2.9 + cp.phase) % 1;
      cp.mesh.position.set(
        cp.baseX + Math.sin(cyc * 8 + cp.phase * 6) * 0.26,
        cp.baseY + Math.sin(cyc * Math.PI) * 0.26,
        cp.baseZ + cyc * 0.22
      );
    }

    for (let i = 0; i < this.flames.length; i++) {
      this.flames[i].scale.set(1, 0.8 + Math.sin(elapsed * 13 + i * 2) * 0.28, 1);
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
        b.group.position.y = b.baseY + Math.sin(elapsed * 3.8 + b.baseY * 2.5) * 0.08;
        b.group.rotation.y = elapsed * 1.6;
        b.group.scale.setScalar(isAff ? 1.0 : 0.72);
        b.mat.color.setHex(isAff ? 0xffd278 : 0x88adc7);
        b.mat.emissive.setHex(isAff ? 0xf09d42 : 0x3f6582);
        b.mat.opacity = isAff ? 0.92 : 0.46;
        b.ringMat.opacity = isAff ? 0.56 : 0.22;
      }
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

/**
 * Enhanced 3D Carpentry / Chair & Table Making Factory Actor:
 * - Dynamically expands across 4 stages (5.4x3.9 -> 7.1x5.0) as more workers are assigned!
 * - FOUR (4) DISTINCT ANIMATED WORKING MACHINES:
 *   1. Joiner's Planer & Table Sawbench (spinning planer blade + sliding oak plank + WIP chair!)
 *   2. Wood-Turning Lathe (spinning chair/table leg spindle + flywheel!)
 *   3. Mortise & Tenon Drill Press (reciprocating vertical drill head & spinning bit!)
 *   4. Hydraulic Furniture Clamp & Assembly Press (lowering beam assembling table/chair frame!)
 * - Dynamic showroom displaying finished miniature Tables & Chairs ready for Export!
 */
export class CarpentryActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly furnitureGroup = new THREE.Group();
  readonly inputWoodGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly shopTimberMat: THREE.MeshStandardMaterial;
  private readonly shopRoofMat: THREE.MeshStandardMaterial;
  private readonly oakMat: THREE.MeshStandardMaterial;
  private readonly steelMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly flameGoldMat: THREE.MeshStandardMaterial;
  private readonly shavingMat: THREE.MeshBasicMaterial;

  private latheSpindles: THREE.Object3D[] = [];
  private latheCarriage: THREE.Object3D | null = null;
  private latheShavings: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];
  private benchSawBlade: THREE.Object3D | null = null;
  private benchPlank: THREE.Object3D | null = null;
  private benchShavings: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];
  private drillHead: THREE.Object3D | null = null;
  private drillBit: THREE.Object3D | null = null;
  private drillWheel: THREE.Object3D | null = null;
  private clampBeam: THREE.Object3D | null = null;
  private clampJawL: THREE.Object3D | null = null;
  private clampJawR: THREE.Object3D | null = null;
  private clampScrews: THREE.Object3D[] = [];
  private cpPulleys: THREE.Object3D[] = [];
  private flames: THREE.Mesh[] = [];
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: CarpentryUpgradeState;
  private lastHallStage = -1;
  private lastFurnitureTier = -1;
  private lastInputWoodTier = -1;
  private expansionPop = 1;
  private chimneyLocalPos = new THREE.Vector3(2.05, 5.45, -1.3);
  private roofOpenFactor = 0;
  private workSpinFactor = 0;
  private benchPhase = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private popTimers: Record<CarpentryUpgradeKey, number> = {
    bench: 1,
    lathe: 1,
    kiln: 1,
    showroom: 1,
    exterior: 1
  };
  private stationGroups: Partial<Record<CarpentryUpgradeKey, THREE.Group>> = {};
  private beaconMeshes: Partial<
    Record<
      CarpentryUpgradeKey,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        ringMat: THREE.MeshBasicMaterial;
        baseY: number;
      }
    >
  > = {};

  constructor(data: CarpentryData, mats: BuildingMaterials, assignedWorkers = 0) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.6, data.z);

    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe6b0,
      emissive: 0xf7a23b,
      emissiveIntensity: 2.0,
      roughness: 0.25
    });
    this.shopTimberMat = mats.timber.clone();
    this.shopTimberMat.color.setHex(0xa87e58);
    this.shopRoofMat = new THREE.MeshStandardMaterial({
      color: 0x324259,
      roughness: 0.82,
      metalness: 0.18
    });
    this.oakMat = new THREE.MeshStandardMaterial({ color: 0xc9965d, roughness: 0.72 });
    this.steelMat = new THREE.MeshStandardMaterial({
      color: 0xc6d0da,
      roughness: 0.25,
      metalness: 0.88
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa63d,
      emissive: 0xff5a12,
      emissiveIntensity: 2.8
    });
    this.flameGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffe28a,
      emissive: 0xff9426,
      emissiveIntensity: 3.4
    });
    this.shavingMat = new THREE.MeshBasicMaterial({
      color: 0xeed09a,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.inputWoodGroup);
    this.contentGroup.add(this.furnitureGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd268,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0.1, 0.56, 0.1);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.35, 0.08, 6.4)),
      new THREE.LineBasicMaterial({ color: 0xd99848, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.4);
    this.selectionRing = selLines;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildUpgradeBeacons();
    const spec = getFactorySizeSpec(assignedWorkers, data.upgrades.bench);
    this.lastHallStage = spec.stage;
    this.rebuildShellAndRoof(data.upgrades, assignedWorkers);
    this.rebuildInterior(data.upgrades, assignedWorkers);
    this.rebuildShowroom(data.craftedGoods, assignedWorkers, data.upgrades.bench);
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

  private buildUpgradeBeacons(): void {
    const anchors: Record<CarpentryUpgradeKey, [number, number, number]> = {
      bench: [-1.55, 2.35, -0.95],
      lathe: [-1.6, 2.15, 1.0],
      kiln: [2.05, 2.32, -1.3],
      showroom: [1.65, 2.25, 0.65],
      exterior: [0.25, 2.55, 2.5]
    };
    const keys: CarpentryUpgradeKey[] = ['bench', 'lathe', 'kiln', 'showroom', 'exterior'];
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
        ch.userData = { pickType: 'carpentry_beacon', carpentryId: this.id, upgradeKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  private tagStation(group: THREE.Group, key: CarpentryUpgradeKey): void {
    group.traverse((ch) => {
      ch.userData = { pickType: 'carpentry_item', carpentryId: this.id, upgradeKey: key };
    });
  }

  private rebuildShellAndRoof(u: CarpentryUpgradeState, assignedWorkers: number): void {
    disposeGroupGeometries(this.shellGroup);
    disposeGroupGeometries(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const spec = getFactorySizeSpec(assignedWorkers, u.bench);
    const hw = spec.width / 2;
    const hd = spec.depth / 2;

    if (this.beaconMeshes.bench) this.beaconMeshes.bench.group.position.set(-hw + 1.3, 2.35, -hd + 0.95);
    if (this.beaconMeshes.lathe) this.beaconMeshes.lathe.group.position.set(-hw + 1.3, 2.15, hd - 1.0);
    if (this.beaconMeshes.kiln) this.beaconMeshes.kiln.group.position.set(hw - 0.9, 2.32, -hd + 0.85);
    if (this.beaconMeshes.showroom) this.beaconMeshes.showroom.group.position.set(hw - 1.15, 2.25, 0.58);

    this.chimneyLocalPos = buildExpandableFactoryShell({
      shellGroup: this.shellGroup,
      roofGroup: this.roofGroup,
      width: spec.width,
      depth: spec.depth,
      stage: spec.stage,
      exteriorLevel: u.exterior,
      chimneyLevel: u.kiln,
      timberMat: this.shopTimberMat,
      roofMat: this.shopRoofMat,
      mats: this.mats,
      windowMat: this.windowMat,
      emberMat: this.emberMat,
      cloneRoofMat: (b) => this.cloneRoofMat(b),
      addSignIcon: (shell, dx, sz) => {
        const malletHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.1), this.mats.brass);
        malletHead.position.set(dx, 2.4, sz);
        shell.add(malletHead);
        const malletHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.08), this.oakMat);
        malletHandle.position.set(dx, 2.26, sz);
        shell.add(malletHandle);
      },
      pickType: 'carpentry',
      idKey: 'carpentryId',
      idVal: this.id
    });
  }

  private rebuildInterior(u: CarpentryUpgradeState, assignedWorkers: number): void {
    disposeGroupGeometries(this.interiorGroup);
    this.stationGroups = {};
    this.latheSpindles = [];
    this.latheCarriage = null;
    this.latheShavings = [];
    this.benchSawBlade = null;
    this.benchPlank = null;
    this.benchShavings = [];
    this.drillHead = null;
    this.drillBit = null;
    this.drillWheel = null;
    this.clampBeam = null;
    this.clampJawL = null;
    this.clampJawR = null;
    this.clampScrews = [];
    this.cpPulleys = [];
    this.flames = [];

    const spec = getFactorySizeSpec(assignedWorkers, u.bench);
    const hw = spec.width / 2;
    const hd = spec.depth / 2;
    const floorY = 0.51;
    const m = this.mats;

    // Overhead Carpentry Power Shaft & Pulleys linking Table Saw & Lathe
    const cpShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, spec.depth * 0.56, 8),
      m.iron
    );
    cpShaft.rotation.x = Math.PI / 2;
    cpShaft.position.set(-hw + 1.32, floorY + 2.0, 0);
    this.interiorGroup.add(cpShaft);
    for (const pz of [-hd + 0.9, hd - 0.96]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 10), m.brass);
      p.rotation.x = Math.PI / 2;
      p.position.set(-hw + 1.32, floorY + 2.0, pz);
      this.interiorGroup.add(p);
      this.cpPulleys.push(p);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.15, 0.02), m.darkTimber);
      belt.position.set(-hw + 1.32, floorY + 1.42, pz);
      this.interiorGroup.add(belt);
    }

    // --- MACHINE 1: JOINER'S PLANER & TABLE SAWBENCH (back-left) ---
    const bench = new THREE.Group();
    bench.position.set(-hw + 1.32, floorY, -hd + 0.9);
    const bTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.1, 0.88),
      u.bench === 3 ? this.oakMat : m.timber
    );
    bTop.position.y = 0.76;
    bench.add(bTop);
    for (const lx of [-0.74, 0.74]) {
      for (const lz of [-0.34, 0.34]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.74, 0.1), m.darkTimber);
        leg.position.set(lx, 0.37, lz);
        bench.add(leg);
      }
    }
    const benchSaw = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 10), this.steelMat);
    benchSaw.rotation.x = Math.PI / 2;
    benchSaw.position.set(-0.22, 0.86, 0.04);
    bench.add(benchSaw);
    this.benchSawBlade = benchSaw;

    const benchPlank = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.22), this.oakMat);
    benchPlank.position.set(-0.22, 0.84, 0.18);
    bench.add(benchPlank);
    this.benchPlank = benchPlank;
    for (let s = 0; s < 5; s++) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), this.shavingMat);
      sh.position.set(-0.22, 0.94, 0.06);
      bench.add(sh);
      this.benchShavings.push({ mesh: sh, baseX: -0.22, baseY: 0.92, baseZ: 0.06, phase: s * 0.2 });
    }

    const wipChair = buildMiniCraftedChair(0.42, 0.81, -0.05, 0.35, this.oakMat, m.darkTimber);
    wipChair.scale.setScalar(0.8);
    bench.add(wipChair);

    // Wall tool pegboard
    const peg = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.62, 0.05), m.darkTimber);
    peg.position.set(0, 1.48, -0.82);
    bench.add(peg);
    const tBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.04), m.brass);
    tBar.position.set(0.26, 1.62, -0.78);
    bench.add(tBar);
    if (u.bench >= 2) {
      const fence = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.05), m.iron);
      fence.position.set(-0.22, 0.88, -0.14);
      bench.add(fence);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 5, 10), m.brass);
      wheel.position.set(-0.22, 0.62, 0.45);
      bench.add(wheel);
    }
    if (u.bench === 3) {
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.14, 0.58, 7), m.iron);
      hood.position.set(-0.22, 1.44, 0.04);
      bench.add(hood);
    }
    this.tagStation(bench, 'bench');
    this.interiorGroup.add(bench);
    this.stationGroups.bench = bench;

    // --- MACHINE 2: WOOD-TURNING LATHE (front-left) ---
    const lathe = new THREE.Group();
    lathe.position.set(-hw + 1.32, floorY, hd - 0.96);
    const latheBed = new THREE.Mesh(
      new THREE.BoxGeometry(1.58, 0.11, 0.52),
      u.lathe >= 2 ? m.iron : m.darkTimber
    );
    latheBed.position.y = 0.72;
    lathe.add(latheBed);
    for (const lx of [-0.64, 0.64]) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.44), m.iron);
      stand.position.set(lx, 0.35, 0);
      lathe.add(stand);
    }
    const headstock = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.32, 0.32),
      u.lathe === 3 ? m.brass : m.iron
    );
    headstock.position.set(-0.6, 0.94, 0);
    lathe.add(headstock);
    const tailstock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.26), m.iron);
    tailstock.position.set(0.6, 0.92, 0);
    lathe.add(tailstock);

    const spindleGroup = new THREE.Group();
    spindleGroup.position.set(0, 0.96, 0);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.98, 7), this.oakMat);
    spindle.rotation.z = Math.PI / 2;
    spindleGroup.add(spindle);
    spindleGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.18), this.oakMat));
    lathe.add(spindleGroup);
    this.latheSpindles.push(spindleGroup);

    const wheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.04, 6, 10),
      u.lathe === 3 ? m.brass : m.iron
    );
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(-0.78, 0.6, 0);
    lathe.add(wheel);
    this.latheSpindles.push(wheel);
    // Sliding chisel tool carriage traversing along the spinning leg spindle
    const carriage = new THREE.Group();
    carriage.position.set(0, 0.84, 0.19);
    const carBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.14), m.brass);
    carriage.add(carBase);
    const chisel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.22), this.steelMat);
    chisel.position.set(0, 0.08, -0.09);
    carriage.add(chisel);
    lathe.add(carriage);
    this.latheCarriage = carriage;
    for (let s = 0; s < 5; s++) {
      const curl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.04), this.shavingMat);
      curl.position.set(0, 0.96, 0.1);
      lathe.add(curl);
      this.latheShavings.push({ mesh: curl, baseX: 0, baseY: 0.95, baseZ: 0.09, phase: s * 0.2 });
    }
    this.tagStation(lathe, 'lathe');
    this.interiorGroup.add(lathe);
    this.stationGroups.lathe = lathe;

    // --- MACHINE 3: MORTISE & TENON DRILL PRESS (back-center) ---
    const drill = new THREE.Group();
    drill.position.set(-0.1, floorY, -hd + 0.88);
    const dBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.66, 0.72), m.iron);
    dBase.position.y = 0.33;
    drill.add(dBase);
    const dColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.18, 8), m.iron);
    dColumn.position.set(0, 1.18, -0.22);
    drill.add(dColumn);
    // Chair rail clamped on drill table
    const dWork = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.22), this.oakMat);
    dWork.position.set(0, 0.71, 0.08);
    drill.add(dWork);
    const dHead = new THREE.Group();
    dHead.position.set(0, 1.4, -0.02);
    const dMotor = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.28, 0.56),
      u.bench >= 2 ? m.brass : m.darkTimber
    );
    dHead.add(dMotor);
    const dBit = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.015, 0.38, 6), this.steelMat);
    dBit.position.set(0, -0.28, 0.1);
    dHead.add(dBit);
    const dWheel = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 5, 10), m.brass);
    dWheel.rotation.y = Math.PI / 2;
    dWheel.position.set(0.21, -0.02, 0.05);
    dHead.add(dWheel);
    drill.add(dHead);
    this.drillHead = dHead;
    this.drillBit = dBit;
    this.drillWheel = dWheel;
    this.tagStation(drill, 'bench');
    this.interiorGroup.add(drill);

    // --- MACHINE 4: HYDRAULIC FRAME CLAMP & ASSEMBLY PRESS (front-center) ---
    const clamp = new THREE.Group();
    clamp.position.set(-0.1, floorY, hd - 0.96);
    const cBed = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 0.72), m.iron);
    cBed.position.y = 0.26;
    clamp.add(cBed);
    for (const px of [-0.42, 0.42]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.15, 0.09), m.iron);
      col.position.set(px, 1.0, 0);
      clamp.add(col);
      // Threaded brass lead screw alongside each column
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.05, 6), m.brass);
      screw.position.set(px * 0.72, 1.02, 0);
      clamp.add(screw);
      this.clampScrews.push(screw);
    }
    // Horizontal side clamp jaws squeezing the assembled chair frame!
    const jawL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.26), m.brass);
    jawL.position.set(-0.28, 0.76, 0);
    clamp.add(jawL);
    this.clampJawL = jawL;
    const jawR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.26), m.brass);
    jawR.position.set(0.28, 0.76, 0);
    clamp.add(jawR);
    this.clampJawR = jawR;
    // Assembled wooden chair/frame under the press beam
    const pressChair = buildMiniCraftedChair(0, 0.52, 0, 0, this.oakMat, m.darkTimber);
    clamp.add(pressChair);
    const cBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.14, 0.34),
      u.lathe >= 2 ? m.brass : m.iron
    );
    cBeam.position.set(0, 1.24, 0);
    clamp.add(cBeam);
    this.clampBeam = cBeam;
    this.tagStation(clamp, 'lathe');
    this.interiorGroup.add(clamp);

    // --- FIREWOOD KILN & FUEL PRESS (back-right) ---
    const kiln = new THREE.Group();
    kiln.position.set(hw - 0.9, floorY, -hd + 0.85);
    const kilnBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, u.kiln >= 2 ? 1.1 : 0.82, 0.88),
      u.kiln === 3 ? m.brass : u.kiln === 2 ? m.iron : m.stone
    );
    kilnBase.position.y = u.kiln >= 2 ? 0.55 : 0.41;
    kiln.add(kilnBase);
    const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.09), this.emberMat);
    firebox.position.set(0, 0.34, 0.44);
    kiln.add(firebox);
    if (u.kiln >= 3) {
      for (const fx of [-0.12, 0.12]) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 5), this.flameGoldMat);
        fl.position.set(fx, 0.46, 0.46);
        kiln.add(fl);
        this.flames.push(fl);
      }
    }
    this.tagStation(kiln, 'kiln');
    this.interiorGroup.add(kiln);
    this.stationGroups.kiln = kiln;

    // --- FURNITURE DISPLAY SHOWROOM (right wing, staged for Export House pickup!) ---
    const showroom = new THREE.Group();
    showroom.position.set(hw - 1.1, floorY, 0.6);
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(1.9, spec.width * 0.29), 0.03, 1.75),
      u.showroom === 3 ? m.rugTier3 : u.showroom === 2 ? m.rugTier2 : m.darkTimber
    );
    rug.position.y = 0.015;
    showroom.add(rug);
    if (u.showroom === 3) {
      for (const sx of [-0.88, 0.88]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.62, 7), m.brass);
        post.position.set(sx, 0.31, -0.82);
        showroom.add(post);
      }
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.76, 6), m.brass);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 0.54, -0.82);
      showroom.add(rail);
    }
    this.tagStation(showroom, 'showroom');
    this.interiorGroup.add(showroom);
    this.stationGroups.showroom = showroom;

    // Finishing Varnish Barrel & Dipping Brush tucked beside showroom
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.44, 9), m.darkTimber);
    barrel.position.set(hw - 0.46, floorY + 0.22, -0.32);
    this.interiorGroup.add(barrel);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.018, 5, 10), m.brass);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(hw - 0.46, floorY + 0.34, -0.32);
    this.interiorGroup.add(hoop);
    const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 5), this.oakMat);
    brush.position.set(hw - 0.46, floorY + 0.48, -0.3);
    brush.rotation.z = 0.28;
    this.interiorGroup.add(brush);
  }

  private rebuildInputWood(
    rawWoodStock: number,
    assignedWorkers: number,
    benchLevel: number
  ): void {
    const spec = getFactorySizeSpec(assignedWorkers, benchLevel);
    const tier = Math.min(6, Math.ceil(rawWoodStock / 4));
    const key = tier * 10 + spec.stage;
    if (key === this.lastInputWoodTier) return;
    this.lastInputWoodTier = key;
    disposeGroupGeometries(this.inputWoodGroup);
    if (tier <= 0) return;

    const hw = spec.width / 2;
    const floorY = 0.51;
    // Incoming raw lumber rack tucked cleanly beside the table sawbench & back-left wall
    for (let i = 0; i < tier; i++) {
      const col = i % 2;
      const layer = Math.floor(i / 2);
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.11, 0.68),
        layer % 2 === 0 ? this.oakMat : this.mats.timber
      );
      stack.position.set(-hw + 0.52 + col * 0.46, floorY + 0.08 + layer * 0.125, -0.02);
      this.inputWoodGroup.add(stack);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.125, 0.06), this.mats.iron);
      tie.position.set(-hw + 0.52 + col * 0.46, floorY + 0.08 + layer * 0.125, -0.02);
      this.inputWoodGroup.add(tie);
    }
    this.tagStation(this.inputWoodGroup, 'bench');
  }

  private rebuildShowroom(
    craftedGoods: number,
    assignedWorkers: number,
    benchLevel: number
  ): void {
    const spec = getFactorySizeSpec(assignedWorkers, benchLevel);
    const tier = Math.min(6, Math.max(1, Math.ceil(craftedGoods / 2)));
    const key = tier * 10 + spec.stage;
    if (key === this.lastFurnitureTier) return;
    this.lastFurnitureTier = key;
    disposeGroupGeometries(this.furnitureGroup);

    const floorY = 0.54;
    const hw = spec.width / 2;
    const cx = hw - 1.1;
    const m = this.mats;

    this.furnitureGroup.add(buildMiniCraftedTable(cx, floorY, 0.58, this.oakMat, m.darkTimber));
    if (tier >= 2) this.furnitureGroup.add(buildMiniCraftedChair(cx, floorY, 0.14, 0, this.oakMat, m.darkTimber));
    if (tier >= 3) this.furnitureGroup.add(buildMiniCraftedChair(cx, floorY, 1.04, Math.PI, this.oakMat, m.darkTimber));
    if (tier >= 4) this.furnitureGroup.add(buildMiniCraftedChair(cx - 0.52, floorY, 0.58, Math.PI / 2, this.oakMat, m.darkTimber));
    if (tier >= 5) this.furnitureGroup.add(buildMiniCraftedChair(cx + 0.52, floorY, 0.58, -Math.PI / 2, this.oakMat, m.darkTimber));
    if (tier >= 6) this.furnitureGroup.add(buildMiniCraftedTable(cx, floorY, 1.38, this.oakMat, m.darkTimber));
    this.tagStation(this.furnitureGroup, 'showroom');
  }

  update(
    dt: number,
    elapsed: number,
    data: CarpentryData,
    assignedWorkers: number,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableMap: Record<CarpentryUpgradeKey, boolean>
  ): void {
    const keys: CarpentryUpgradeKey[] = ['bench', 'lathe', 'kiln', 'showroom', 'exterior'];
    const spec = getFactorySizeSpec(assignedWorkers, data.upgrades.bench);
    let changed = false;
    for (const k of keys) {
      if (data.upgrades[k] !== this.upgradeSnapshot[k]) {
        changed = true;
        this.upgradeSnapshot[k] = data.upgrades[k];
        this.popTimers[k] = 0.05;
      }
    }
    const stageChanged = spec.stage !== this.lastHallStage;
    if (stageChanged) {
      this.lastHallStage = spec.stage;
      this.expansionPop = 0.05;
    }
    if (changed || stageChanged) {
      this.rebuildShellAndRoof(data.upgrades, assignedWorkers);
      this.rebuildInterior(data.upgrades, assignedWorkers);
    }
    this.rebuildInputWood(data.rawWoodStock, assignedWorkers, data.upgrades.bench);
    this.rebuildShowroom(data.craftedGoods, assignedWorkers, data.upgrades.bench);

    if (this.expansionPop < 1) {
      this.expansionPop = Math.min(1, this.expansionPop + dt * 2.8);
    }
    const popScale = this.expansionPop < 1 ? 1 + Math.sin(this.expansionPop * Math.PI) * 0.07 : 1;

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
    const eased = 1 - Math.pow(1 - s, 3);
    this.contentGroup.scale.set(popScale, eased * popScale, popScale);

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

    // ANIMATE ALL 4 WORKING MACHINES INSIDE THE CHAIR & TABLE FACTORY!
    const working = data.insideCount > 0 && data.rawWoodStock > 0;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      working ? 1.0 : 0.0,
      1 - Math.exp(-(working ? 4.2 : 2.5) * dt)
    );
    const speed = this.workSpinFactor;
    this.benchPhase = (this.benchPhase + dt * 0.58 * speed) % 1;
    for (const p of this.cpPulleys) {
      p.rotation.z -= dt * 10.5 * speed;
    }

    if (this.benchSawBlade) this.benchSawBlade.rotation.z -= dt * 15.0 * speed;
    const benchCut = this.benchPhase;
    if (this.benchPlank) {
      this.benchPlank.position.x = -0.56 + benchCut * 0.68;
    }
    const showBenchShav = speed > 0.25 && this.roofOpenFactor > 0.25 && benchCut > 0.25 && benchCut < 0.78;
    for (const sh of this.benchShavings) {
      sh.mesh.visible = showBenchShav;
      if (!showBenchShav) continue;
      const cyc = (elapsed * 3.5 + sh.phase) % 1;
      sh.mesh.position.set(
        sh.baseX + (cyc - 0.3) * 0.36,
        sh.baseY + Math.sin(cyc * Math.PI) * 0.26,
        sh.baseZ + Math.sin(cyc * 9 + sh.phase * 7) * 0.12
      );
    }

    // 2. Wood-Turning Lathe + sliding chisel carriage + shaving curls
    for (const sp of this.latheSpindles) {
      sp.rotation.x += dt * 14.5 * speed;
    }
    const latheSweep = Math.sin(elapsed * 2.1 * speed) * 0.38;
    if (this.latheCarriage) {
      this.latheCarriage.position.x = latheSweep;
    }
    const showLatheShav = speed > 0.25 && this.roofOpenFactor > 0.25;
    for (const sh of this.latheShavings) {
      sh.mesh.visible = showLatheShav;
      if (!showLatheShav) continue;
      const cyc = (elapsed * 3.2 + sh.phase) % 1;
      sh.mesh.position.set(
        latheSweep + Math.sin(cyc * 10 + sh.phase * 5) * 0.12,
        sh.baseY + Math.sin(cyc * Math.PI) * 0.24,
        sh.baseZ + cyc * 0.26
      );
    }

    // 3. Mortise & Tenon Drill Press + hand-wheel crank
    const drillWave = Math.sin(elapsed * 5.0 * speed);
    if (this.drillHead) {
      this.drillHead.position.y = 1.2 + drillWave * 0.2;
    }
    if (this.drillBit) {
      this.drillBit.rotation.y += dt * 20 * speed;
    }
    if (this.drillWheel) {
      this.drillWheel.rotation.x = drillWave * 1.4;
    }

    // 4. Hydraulic Frame Clamp & Assembly Press + squeezing side jaws + turning brass screws
    const clampWave = 0.5 + 0.5 * Math.sin(elapsed * 3.0 * speed);
    if (this.clampBeam) {
      this.clampBeam.position.y = 1.26 - clampWave * 0.24;
    }
    if (this.clampJawL && this.clampJawR) {
      this.clampJawL.position.x = -0.3 + clampWave * 0.1;
      this.clampJawR.position.x = 0.3 - clampWave * 0.1;
    }
    for (const sc of this.clampScrews) {
      sc.rotation.y += dt * 8.5 * speed;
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
      this.furnitureGroup.scale.set(b, b, b);
    } else if (this.furnitureGroup.scale.x !== 1) {
      this.furnitureGroup.scale.set(1, 1, 1);
    }

    for (let i = 0; i < this.flames.length; i++) {
      this.flames[i].scale.set(1, 0.8 + Math.sin(elapsed * 13 + i * 2) * 0.28, 1);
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
        b.group.position.y = b.baseY + Math.sin(elapsed * 3.8 + b.baseY * 2.5) * 0.08;
        b.group.rotation.y = elapsed * 1.6;
        b.group.scale.setScalar(isAff ? 1.0 : 0.72);
        b.mat.color.setHex(isAff ? 0xffd278 : 0x88adc7);
        b.mat.emissive.setHex(isAff ? 0xf09d42 : 0x3f6582);
        b.mat.opacity = isAff ? 0.92 : 0.46;
        b.ringMat.opacity = isAff ? 0.56 : 0.22;
      }
    }

    const warmthGlow: Record<WarmthBand, number> = {
      warm: 2.15,
      chilly: 1.5,
      cold: 0.8,
      freezing: 0.35
    };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
