import * as THREE from 'three';
import {
  CustomRoadSegment,
  ExportHouseData,
  ExportUpgradeKey,
  ExportUpgradeState,
  WarmthBand
} from './types';
import { BuildingMaterials } from './buildings';
import { getTerrainHeight } from './environment';

/**
 * 4 dedicated Logistics & Packing Crew stations inside the expanded 8.80 × 6.20 m Global Export Hub!
 */
export const EXPORT_WORK_SLOTS: Array<{ x: number; z: number; rotY: number }> = [
  { x: -2.45, z: -0.35, rotY: Math.PI }, // Automated Conveyor Line 1 & Barcode Scanner
  { x: -2.45, z: 0.95, rotY: 0 }, // Automated Box Strapping & Sealing Line 2
  { x: 0.45, z: 0.55, rotY: Math.PI / 2 }, // High-Bay Pallet Racking & Forklift Staging
  { x: 2.65, z: -1.35, rotY: Math.PI } // Glass-Walled Customs & Logistics Dispatch Office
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

function createExportSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#141a24';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f09d38';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  // Crisp amber shipping-container icon on left
  ctx.fillStyle = '#f09d38';
  ctx.fillRect(28, 36, 58, 56);
  ctx.fillStyle = '#141a24';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(36 + i * 16, 44, 8, 40);
  }
  ctx.fillStyle = '#f2f7fb';
  ctx.font = '800 44px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('GLOBAL EXPORT', 102, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDepotWindow(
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

/**
 * Latest-Generation Articulated Electric Freight Semi-Truck (`ExportWagonActor`):
 * - Futuristic sloped aerodynamic EV Semi-Tractor cab (metallic slate-navy & brushed alloy trim,
 *   panoramic wrap-around windshield, glowing white LED matrix headlights, cyan EV battery strip,
 *   amber roof clearance beacon, twin drive axles with spinning alloy-rimmed tires!)
 * - Full-size 40ft Articulated Freight Container Trailer (ribbed logistics white/navy container,
 *   amber side safety LEDs, bright red LED tail light bar, dynamic cargo pallet indicator!)
 * - Drives strictly in the Right-Hand Traffic Lane along ring roads & export highway!
 */
export class ExportWagonActor {
  readonly group = new THREE.Group();
  private readonly chassisGroup = new THREE.Group();
  private readonly cargoGroup = new THREE.Group();
  private readonly wheels: THREE.Object3D[] = [];
  private roofBeaconMat: THREE.MeshStandardMaterial | null = null;

  private readonly dockPos = new THREE.Vector3();
  private readonly dockYaw: number;
  private readonly pullOutPos = new THREE.Vector3();
  private readonly roadWaypoints: Array<{ x: number; z: number }> = [];
  private activePath: Array<{ x: number; z: number }> = [];
  private pathIdx = 0;
  private needsRoadRoute = false;

  private x = 0;
  private z = 0;
  private yaw = 0;
  private bouncePhase = 0;
  private loadedBoxes = 0;
  private lastDockedVisualBoxes = -1;
  private cityPauseTimer = 0;
  private readonly wheelRadius = 0.28;

  private readonly crateWoodMat = new THREE.MeshStandardMaterial({ color: 0xc99658, roughness: 0.75 });
  private readonly coalCrateMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.65, metalness: 0.35 });
  private readonly amberMat = new THREE.MeshStandardMaterial({
    color: 0xffb338,
    emissive: 0xe68414,
    emissiveIntensity: 1.6
  });

  readonly exportId: string;

  constructor(data: ExportHouseData, mats: BuildingMaterials) {
    this.exportId = data.id;

    // Park 100% accurately inside BAY 1 of the Export Hub's own Side Freight Yard (local x = +6.35, z = +0.55)!
    const hubRotY = data.customRotY ?? Math.atan2(-data.x, -data.z);
    const cosY = Math.cos(hubRotY);
    const sinY = Math.sin(hubRotY);
    const toWorld = (lx: number, lz: number) => ({
      x: data.x + lx * cosY + lz * sinY,
      z: data.z - lx * sinY + lz * cosY
    });

    const bayPos = toWorld(6.35, 0.55);
    this.dockPos.set(bayPos.x, 0, bayPos.z);
    this.dockYaw = hubRotY;
    this.x = this.dockPos.x;
    this.z = this.dockPos.z;
    this.yaw = this.dockYaw;

    // Smooth departure straight forward out of Bay 1 -> player's custom road network -> highway exit!
    const pullOut = toWorld(6.35, 6.2);
    this.pullOutPos.set(pullOut.x, 0, pullOut.z);
    const exitDirX = Math.cos(Math.atan2(pullOut.z, pullOut.x));
    const exitDirZ = Math.sin(Math.atan2(pullOut.z, pullOut.x));
    this.roadWaypoints.push(pullOut);
    this.roadWaypoints.push({ x: pullOut.x + exitDirX * 18, z: pullOut.z + exitDirZ * 18 });
    this.roadWaypoints.push({ x: pullOut.x + exitDirX * 42, z: pullOut.z + exitDirZ * 42 });
    this.roadWaypoints.push({ x: pullOut.x + exitDirX * 68, z: pullOut.z + exitDirZ * 68 });

    this.buildModernElectricSemiTruck(mats);
    const gy = getTerrainHeight(this.x, this.z);
    this.group.position.set(this.x, gy, this.z);
    this.group.rotation.y = this.yaw;

    this.group.traverse((ch) => {
      ch.userData = { pickType: 'export_house', exportId: this.exportId };
    });
  }

  private buildModernElectricSemiTruck(mats: BuildingMaterials): void {
    const cabMat = new THREE.MeshStandardMaterial({
      color: 0x1e2c3e,
      roughness: 0.24,
      metalness: 0.68
    });
    const trailerMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf4,
      roughness: 0.34,
      metalness: 0.25
    });
    const stripeNavyMat = new THREE.MeshStandardMaterial({
      color: 0x223854,
      roughness: 0.36,
      metalness: 0.45
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0e1d2e,
      roughness: 0.1,
      metalness: 0.78
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4dee8, roughness: 0.22, metalness: 0.9 });
    const headLed = new THREE.MeshStandardMaterial({
      color: 0xf4fbff,
      emissive: 0xcceeff,
      emissiveIntensity: 2.4
    });
    const tailLed = new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: 0xd91c1c,
      emissiveIntensity: 2.0
    });
    this.roofBeaconMat = this.amberMat.clone();

    // --- 1. FUTURISTIC AERODYNAMIC EV SEMI-TRACTOR CAB (+Z front) ---
    const cab = new THREE.Group();
    cab.position.set(0, 0, 1.55);

    // Lower bumper & aero nose fairing
    const lowerNose = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.46, 1.48), cabMat);
    lowerNose.position.set(0, 0.5, 0.1);
    lowerNose.castShadow = true;
    cab.add(lowerNose);

    // Sloped futuristic upper sleeper cab
    const upperCab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.64, 1.05), cabMat);
    upperCab.position.set(0, 1.0, -0.06);
    upperCab.castShadow = true;
    cab.add(upperCab);

    // Panoramic dark-tinted wrap-around windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.44, 0.24), glassMat);
    windshield.position.set(0, 1.02, 0.42);
    windshield.rotation.x = -0.32;
    cab.add(windshield);

    // Roof aero wind deflector fairing + flashing amber LED beacon bar!
    const aeroDeflector = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.62), cabMat);
    aeroDeflector.position.set(0, 1.38, -0.22);
    aeroDeflector.rotation.x = 0.22;
    cab.add(aeroDeflector);
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.14), this.roofBeaconMat);
    beacon.position.set(0, 1.36, 0.22);
    cab.add(beacon);

    // Glowing White LED Matrix Headlights & Cyan EV Battery Side Strips!
    for (const hx of [-0.42, 0.42]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.04), headLed);
      hl.position.set(hx, 0.44, 0.85);
      cab.add(hl);
    }
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.035, 0.04), mats.ledCyan);
    drl.position.set(0, 0.54, 0.85);
    cab.add(drl);
    for (const sx of [-0.59, 0.59]) {
      const evStrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.92), mats.ledCyan);
      evStrip.position.set(sx, 0.42, 0.05);
      cab.add(evStrip);
    }
    this.chassisGroup.add(cab);

    // --- 2. FULL-SIZE 40FT ARTICULATED INTERMODAL FREIGHT CONTAINER TRAILER (-Z rear) ---
    const trailerChassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 3.15), mats.iron);
    trailerChassis.position.set(0, 0.42, -0.78);
    this.chassisGroup.add(trailerChassis);

    const container = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.18, 2.98), trailerMat);
    container.position.set(0, 1.08, -0.82);
    container.castShadow = true;
    this.chassisGroup.add(container);

    // Logistics Navy & Amber Accent Stripes along container sides
    for (const sx of [-0.62, 0.62]) {
      const navyBand = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 2.86), stripeNavyMat);
      navyBand.position.set(sx, 1.06, -0.82);
      this.chassisGroup.add(navyBand);
      const amberBand = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 2.86), this.amberMat);
      amberBand.position.set(sx, 0.86, -0.82);
      this.chassisGroup.add(amberBand);
    }

    // Rear Roll-Up Cargo Door Frame & Bright Red LED Tail Light Bar!
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 0.04), tailLed);
    tailBar.position.set(0, 0.44, -2.35);
    this.chassisGroup.add(tailBar);

    // Top Cargo Status Pallets (visually shows loaded export crates on rear flatbed rack!)
    this.cargoGroup.position.set(0, 1.68, -0.82);
    this.chassisGroup.add(this.cargoGroup);

    // --- 3. 10 MODERN HEAVY-DUTY WHEELS WITH ALLOY RIMS (Steer + Twin Drive + Twin Trailer Axles!) ---
    const axleZs = [2.02, 0.96, 0.34, -1.42, -2.02];
    for (const az of axleZs) {
      for (const wx of [-0.6, 0.6]) {
        const wGroup = new THREE.Group();
        wGroup.position.set(wx, this.wheelRadius, az);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(this.wheelRadius, this.wheelRadius, 0.16, 14), tireMat);
        tire.rotation.z = Math.PI / 2;
        wGroup.add(tire);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.17, 10), rimMat);
        rim.rotation.z = Math.PI / 2;
        wGroup.add(rim);
        this.wheels.push(wGroup);
        this.chassisGroup.add(wGroup);
      }
    }

    this.group.add(this.chassisGroup);
  }

  private setCargoCount(boxes: number, coalBoxes = 0): void {
    disposeGroupGeometries(this.cargoGroup);
    const count = Math.min(6, Math.max(0, boxes));
    for (let i = 0; i < count; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const isCoal = i < coalBoxes;
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.24, 0.62),
        isCoal ? this.coalCrateMat : this.crateWoodMat
      );
      crate.position.set(-0.26 + row * 0.52, 0.12, -0.78 + col * 0.78);
      this.cargoGroup.add(crate);
    }
  }

  dispatch(boxes: number, coalBoxes = 0): void {
    this.loadedBoxes = boxes;
    this.lastDockedVisualBoxes = -1;
    this.setCargoCount(boxes, coalBoxes);
    this.activePath = [...this.roadWaypoints];
    this.needsRoadRoute = true;
    this.pathIdx = 0;
    this.cityPauseTimer = 0;
  }

  private buildCustomRoadDeparturePath(customRoads: CustomRoadSegment[]): Array<{ x: number; z: number }> {
    if (customRoads.length === 0) return [...this.roadWaypoints];
    const px = this.pullOutPos.x;
    const pz = this.pullOutPos.z;
    // Find nearest point on any custom road to Bay 1 pull-out
    let bestSegIdx = 0;
    let bestDist = Infinity;
    let bestCx = px;
    let bestCz = pz;
    for (let i = 0; i < customRoads.length; i++) {
      const r = customRoads[i];
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - r.x1) * dx + (pz - r.z1) * dz) / l2));
      const cx = r.x1 + t * dx;
      const cz = r.z1 + t * dz;
      const d = Math.hypot(px - cx, pz - cz);
      if (d < bestDist) {
        bestDist = d;
        bestSegIdx = i;
        bestCx = cx;
        bestCz = cz;
      }
    }
    if (bestDist > 20) return [...this.roadWaypoints];

    const seg = customRoads[bestSegIdx];
    const r1 = Math.hypot(seg.x1, seg.z1);
    const r2 = Math.hypot(seg.x2, seg.z2);
    // Drive in the Right-Hand Lane toward whichever endpoint of this road is further outward!
    const tx = r2 >= r1 ? seg.x2 : seg.x1;
    const tz = r2 >= r1 ? seg.z2 : seg.z1;
    const dx = tx - bestCx;
    const dz = tz - bestCz;
    const len = Math.hypot(dx, dz) || 1;
    const rx = (-dz / len) * 0.66;
    const rz = (dx / len) * 0.66;
    const outAng = Math.atan2(tz, tx);
    return [
      { x: px, z: pz },
      { x: bestCx + rx, z: bestCz + rz },
      { x: tx + rx, z: tz + rz },
      { x: tx + Math.cos(outAng) * 28, z: tz + Math.sin(outAng) * 28 },
      { x: tx + Math.cos(outAng) * 56, z: tz + Math.sin(outAng) * 56 }
    ];
  }

  update(
    dt: number,
    elapsed: number,
    data: ExportHouseData,
    wagonSpeed: number,
    onDelivered: (exportId: string, boxesSent: number) => void,
    onReturned: (exportId: string) => void,
    customRoads: CustomRoadSegment[] = []
  ): void {
    if (this.needsRoadRoute) {
      this.needsRoadRoute = false;
      this.activePath = this.buildCustomRoadDeparturePath(customRoads);
      this.roadWaypoints.length = 0;
      this.roadWaypoints.push(...this.activePath);
      this.pathIdx = 0;
    }
    if (this.roofBeaconMat) {
      const active = data.wagonState !== 'docked';
      this.roofBeaconMat.emissiveIntensity = active ? 1.4 + Math.sin(elapsed * 12) * 1.1 : 0.45;
    }

    if (data.wagonState === 'docked') {
      const showBoxes = Math.min(6, Math.max(0, data.packedBoxes));
      const sig = showBoxes * 100 + data.packedCoalBoxes;
      if (sig !== this.lastDockedVisualBoxes) {
        this.lastDockedVisualBoxes = sig;
        this.setCargoCount(showBoxes, data.packedCoalBoxes);
      }
      this.chassisGroup.position.y = 0;
      this.group.visible = true;
      return;
    }

    if (this.cityPauseTimer > 0) {
      this.cityPauseTimer -= dt;
      if (this.cityPauseTimer <= 0) {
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
        this.cityPauseTimer = 1.6;
        this.group.visible = false;
      } else if (data.wagonState === 'returning') {
        this.x = this.dockPos.x;
        this.z = this.dockPos.z;
        this.yaw = this.dockYaw;
        this.chassisGroup.position.y = 0;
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

    // Modern EV Semi-Truck cruises briskly and smoothly!
    const step = Math.min(dist, wagonSpeed * 1.25 * dt);
    this.x += (dx / dist) * step;
    this.z += (dz / dist) * step;

    const targetYaw = Math.atan2(dx, dz);
    const yawDiff = wrapDelta(this.yaw, targetYaw);
    this.yaw += yawDiff * (1 - Math.exp(-8.5 * Math.max(dt, 0.016)));

    this.group.position.set(this.x, getTerrainHeight(this.x, this.z), this.z);
    this.group.rotation.y = this.yaw;

    for (const w of this.wheels) {
      w.rotation.x += step / this.wheelRadius;
    }
    this.bouncePhase += step * 3.2;
    this.chassisGroup.position.y = Math.sin(this.bouncePhase) * 0.014;
  }
}

/**
 * Grand Large-Area Modern Global Export Logistics Terminal (8.80 × 6.20 m):
 * - Exterior: Matte-charcoal steel & concrete logistics hub, illuminated "GLOBAL EXPORT" signboard,
 *   dual roll-up freight loading bays, outdoor shipping container yard, and modern solar skylight roof!
 * - 4 Dedicated Partitioned Interior Zones:
 *   1. Automated Dual Conveyor & Pulsing Laser-Scanner Packing Lines (Left Wing)
 *   2. High-Bay 3-Tier Steel Pallet Racks displaying all 5 packed trade commodities (Back-Center)
 *   3. Glass-Walled Logistics Control & Customs Dispatch Office (Back-Right)
 *   4. Loading Bay Staging Deck, Sculpted Yellow Electric Forklift & Digital Weighbridge (Front-Center)
 */
export class ExportHouseActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly crateStackGroup = new THREE.Group();
  readonly exportReadyBeacon = new THREE.Group();
  readonly selectionRing: THREE.Object3D;
  readonly id: string;
  readonly worldCenter = new THREE.Vector3();

  private readonly mats: BuildingMaterials;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private readonly amberMat: THREE.MeshStandardMaterial;
  private readonly cyanMat: THREE.MeshStandardMaterial;
  private readonly forkliftYellowMat: THREE.MeshStandardMaterial;
  private readonly chromeMat: THREE.MeshStandardMaterial;
  private readonly crateWoodMat: THREE.MeshStandardMaterial;
  private readonly coalCrateMat: THREE.MeshStandardMaterial;
  private readonly cropCrateMat: THREE.MeshStandardMaterial;
  private readonly meatCrateMat: THREE.MeshStandardMaterial;
  private readonly lumberCrateMat: THREE.MeshStandardMaterial;
  private readonly readyMat: THREE.MeshStandardMaterial;
  private readonly readyRingMat: THREE.MeshBasicMaterial;
  private readonly pulseRing: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;

  private conveyorRollers: THREE.Object3D[] = [];
  private laserBeam: THREE.Mesh | null = null;
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private upgradeSnapshot: ExportUpgradeState;
  private lastCrateSig = '';
  private workSpinFactor = 0;
  private pulseTimer = 1;
  private outputPop = 1;
  private roofOpenFactor = 0;

  constructor(data: ExportHouseData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.upgradeSnapshot = { ...data.upgrades };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = data.customRotY ?? Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.7, data.z);

    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xdff4ff,
      emissive: 0x78c8f0,
      emissiveIntensity: 1.5,
      roughness: 0.2
    });
    this.amberMat = new THREE.MeshStandardMaterial({
      color: 0xf09d38,
      emissive: 0xc26e12,
      emissiveIntensity: 1.35,
      roughness: 0.32
    });
    this.cyanMat = new THREE.MeshStandardMaterial({
      color: 0x38d8ff,
      emissive: 0x1694c4,
      emissiveIntensity: 1.6,
      roughness: 0.22
    });
    this.forkliftYellowMat = new THREE.MeshStandardMaterial({ color: 0xf2b724, roughness: 0.38, metalness: 0.25 });
    this.chromeMat = new THREE.MeshStandardMaterial({ color: 0xd2dce6, roughness: 0.22, metalness: 0.88 });
    this.crateWoodMat = new THREE.MeshStandardMaterial({ color: 0xc99658, roughness: 0.78 });
    this.coalCrateMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.65, metalness: 0.35 });
    this.cropCrateMat = new THREE.MeshStandardMaterial({ color: 0x3b8c47, roughness: 0.72 });
    this.meatCrateMat = new THREE.MeshStandardMaterial({ color: 0xb83838, roughness: 0.72 });
    this.lumberCrateMat = new THREE.MeshStandardMaterial({ color: 0x9c6e3b, roughness: 0.8 });

    this.readyMat = new THREE.MeshStandardMaterial({
      color: 0xffd25a,
      emissive: 0xe6981c,
      emissiveIntensity: 1.9,
      roughness: 0.24
    });
    this.readyRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd25a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.crateStackGroup);
    this.contentGroup.add(this.roofGroup);
    this.contentGroup.add(this.exportReadyBeacon);
    this.group.add(this.contentGroup);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc64a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 24), this.pulseRingMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.position.set(0, 0.56, 0.1);
    this.pulseRing.visible = false;
    this.contentGroup.add(this.pulseRing);

    const selLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(9.05, 0.08, 6.8)),
      new THREE.LineBasicMaterial({ color: 0xf09d38, transparent: true, opacity: 0.92 })
    );
    selLines.position.set(0, 0.08, 0.2);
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
      data.packedLumberBoxes ?? 0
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
    const c = base.clone();
    this.roofMats.push(c);
    return c;
  }

  private buildReadyBeacon(): void {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), this.readyMat);
    this.exportReadyBeacon.add(gem);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.5, 18), this.readyRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.24;
    this.exportReadyBeacon.add(ring);
    this.exportReadyBeacon.position.set(0, 5.2, 0);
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
    // Large-Area Flagship Global Export Logistics Terminal (8.80 × 6.20 m!)
    const bodyW = 8.8;
    const bodyD = 6.2;
    const bodyH = 2.85;
    const floorY = 0.46;
    const wallT = 0.22;
    const wallY = floorY + bodyH / 2;
    const doorX = 0.2;

    const rDark = this.cloneRoofMat(m.darkCladding);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(m.iron);
    const rSolar = this.cloneRoofMat(m.solarPanel);
    const rWin = this.cloneRoofMat(this.windowMat);

    // 1. Heavy Industrial Concrete Foundation & Polished Epoxy Warehouse Floor
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.2, floorY, bodyD + 0.2), m.concrete);
    plinth.position.y = floorY / 2;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - 0.2, 0.08, bodyD - 0.2),
      new THREE.MeshStandardMaterial({ color: 0xc8d0d8, roughness: 0.48, metalness: 0.1 })
    );
    floorMesh.position.y = floorY + 0.04;
    floorMesh.receiveShadow = true;
    this.shellGroup.add(floorMesh);

    // 2. Matte-Charcoal Architectural Steel Warehouse Walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), m.darkCladding);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    this.shellGroup.add(backWall);

    for (const side of [-1, 1]) {
      const sWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), m.darkCladding);
      sWall.position.set(side * (bodyW / 2 - wallT / 2), wallY, 0);
      sWall.castShadow = true;
      this.shellGroup.add(sWall);
    }

    // Front wall split around wide Dual Freight Loading Bay Roll-Up Opening (2.2m wide!)
    const fLeftW = doorX - 1.1 + bodyW / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(fLeftW, bodyH, wallT), m.darkCladding);
    fLeft.position.set(-bodyW / 2 + fLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    fLeft.castShadow = true;
    this.shellGroup.add(fLeft);

    const fRightW = bodyW / 2 - (doorX + 1.1);
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(fRightW, bodyH, wallT), m.darkCladding);
    fRight.position.set(bodyW / 2 - fRightW / 2, wallY, bodyD / 2 - wallT / 2);
    fRight.castShadow = true;
    this.shellGroup.add(fRight);

    const fHeader = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.72, wallT), m.darkCladding);
    fHeader.position.set(doorX, floorY + bodyH - 0.36, bodyD / 2 - wallT / 2);
    this.shellGroup.add(fHeader);

    // 4 Thin Exterior Perimeter Logistics-Amber & Cyan Fascia Bars (100% open ceiling on zoom!)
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
    addTrim(floorY + bodyH - 0.14, 0.18, this.amberMat);
    addTrim(floorY + bodyH - 0.28, 0.06, this.cyanMat);

    // Illuminated "GLOBAL EXPORT" Signboard + Loading Dock Canopy + Yellow Safety Bumpers!
    const signTex = createExportSignTexture();
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.75,
      roughness: 0.28
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.62, 0.08), signMat);
    signBoard.position.set(doorX, floorY + bodyH + 0.14, bodyD / 2 + 0.12);
    this.shellGroup.add(signBoard);

    const dockCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 1.05), m.iron);
    dockCanopy.position.set(doorX, floorY + 2.24, bodyD / 2 + 0.52);
    this.shellGroup.add(dockCanopy);

    const dockRamp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.36, 0.95), m.concrete);
    dockRamp.position.set(doorX, 0.18, bodyD / 2 + 0.48);
    dockRamp.receiveShadow = true;
    this.shellGroup.add(dockRamp);

    for (const bx of [doorX - 1.28, doorX + 1.28]) {
      const bumper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.78, 8), this.forkliftYellowMat);
      bumper.position.set(bx, 0.39, bodyD / 2 + 0.84);
      this.shellGroup.add(bumper);
    }

    // Industrial Clerestory Windows on Front & Sides
    const winL = createDepotWindow(2.1, 1.25, m.iron, this.windowMat);
    winL.position.set(-2.55, floorY + 1.45, bodyD / 2 + 0.02);
    this.shellGroup.add(winL);
    const winR = createDepotWindow(2.1, 1.25, m.iron, this.windowMat);
    winR.position.set(2.85, floorY + 1.45, bodyD / 2 + 0.02);
    this.shellGroup.add(winR);
    for (const side of [-1, 1]) {
      const sWin = createDepotWindow(3.2, 1.15, m.iron, this.windowMat);
      sWin.rotation.y = Math.PI / 2;
      sWin.position.set(side * (bodyW / 2 + 0.03), floorY + 1.48, 0);
      this.shellGroup.add(sWin);
    }

    // =========================================================================
    // EXPANDED SIDE FREIGHT PARKING & LOGISTICS YARD (Right Flank: x = +4.45..+11.95)
    // =========================================================================
    const yardW = 7.6;
    const yardD = 7.4;
    const yardCX = bodyW / 2 + yardW / 2 + 0.1; // +8.3
    const yardCZ = 0.2;
    const yardAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x2c333d, roughness: 0.86, metalness: 0.06 });
    const yardCurbMat = new THREE.MeshStandardMaterial({ color: 0xaab4be, roughness: 0.78 });
    const lineWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe8f0f6, roughness: 0.55 });
    const containerBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e5686, roughness: 0.48, metalness: 0.35 });
    const containerOrangeMat = new THREE.MeshStandardMaterial({ color: 0xd46326, roughness: 0.48, metalness: 0.32 });
    const redStripeMat = new THREE.MeshStandardMaterial({ color: 0xd93838, roughness: 0.45 });
    const vanWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe6eef5, roughness: 0.3, metalness: 0.35 });
    const vanGlassMat = new THREE.MeshStandardMaterial({ color: 0x132234, roughness: 0.12, metalness: 0.75 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.85 });

    // Heavy-duty paved asphalt truck yard slab
    const yardPad = new THREE.Mesh(new THREE.BoxGeometry(yardW, 0.1, yardD), yardAsphaltMat);
    yardPad.position.set(yardCX, 0.05, yardCZ);
    yardPad.receiveShadow = true;
    this.shellGroup.add(yardPad);

    // Raised concrete perimeter curbs (Back, Right, and short Left lip)
    const backCurb = new THREE.Mesh(new THREE.BoxGeometry(yardW + 0.24, 0.18, 0.18), yardCurbMat);
    backCurb.position.set(yardCX, 0.09, yardCZ - yardD / 2 - 0.04);
    this.shellGroup.add(backCurb);
    const rightCurb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, yardD + 0.18), yardCurbMat);
    rightCurb.position.set(yardCX + yardW / 2 + 0.04, 0.09, yardCZ);
    this.shellGroup.add(rightCurb);

    // Painted Bay Divider Lines (BAY 1 Semi-Truck Dock at x=+6.35, BAY 2 Container Staging, BAY 3 Staff Vans)
    for (const bx of [5.15, 7.55, 9.75, 11.75]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.014, 5.4), bx <= 7.6 ? this.forkliftYellowMat : lineWhiteMat);
      line.position.set(bx, 0.106, yardCZ - 0.2);
      this.shellGroup.add(line);
    }
    // Front Stop Line & Yellow Safety Hatched Loading Zone
    const stopBar = new THREE.Mesh(new THREE.BoxGeometry(yardW - 0.6, 0.014, 0.14), this.forkliftYellowMat);
    stopBar.position.set(yardCX, 0.106, yardCZ + yardD / 2 - 0.35);
    this.shellGroup.add(stopBar);

    // Overhead Yellow Steel Loading Gantry Crane spanning over Semi-Truck BAY 1 (x = 6.35)!
    for (const gx of [5.12, 7.58]) {
      for (const gz of [-1.45, 2.25]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.15, 0.16), this.forkliftYellowMat);
        leg.position.set(gx, 1.62, gz);
        leg.castShadow = true;
        this.shellGroup.add(leg);
      }
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 3.88), this.forkliftYellowMat);
      sideRail.position.set(gx, 3.16, 0.4);
      this.shellGroup.add(sideRail);
    }
    const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.24, 0.36), this.forkliftYellowMat);
    bridgeBeam.position.set(6.35, 3.22, -0.35);
    bridgeBeam.castShadow = true;
    this.shellGroup.add(bridgeBeam);
    const hoistBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.26, 0.42), m.iron);
    hoistBox.position.set(6.35, 2.98, -0.35);
    this.shellGroup.add(hoistBox);

    // Twin EV Freight Supercharger Pedestals with glowing cyan charge indicators beside BAY 1!
    for (const cz of [-2.45, -1.65]) {
      const charger = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.15, 0.34), m.darkCladding);
      charger.position.set(4.82, 0.62, cz);
      this.shellGroup.add(charger);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.18), this.cyanMat);
      led.position.set(4.82, 0.96, cz);
      this.shellGroup.add(led);
    }

    // Stacked Intermodal 20ft Shipping Containers in BAY 2 (Back-Center of Yard)
    const cBlue = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.38, 3.1), containerBlueMat);
    cBlue.position.set(8.65, 0.78, -1.45);
    cBlue.castShadow = true;
    this.shellGroup.add(cBlue);
    const cOrange = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.38, 3.1), containerOrangeMat);
    cOrange.position.set(8.65, 2.18, -1.45);
    cOrange.castShadow = true;
    this.shellGroup.add(cOrange);

    // Outdoor Pallet Staging Deck & Safety Bollards in front of Containers
    for (let p = 0; p < 3; p++) {
      const pal = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.62), p === 1 ? this.coalCrateMat : this.crateWoodMat);
      pal.position.set(8.1 + (p % 2) * 0.78, 0.33, 1.15 + Math.floor(p / 2) * 0.78);
      pal.castShadow = true;
      this.shellGroup.add(pal);
    }
    for (const bx of [4.85, 7.65, 9.8, 11.75]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.68, 8), this.forkliftYellowMat);
      bollard.position.set(bx, 0.42, yardCZ + yardD / 2 - 0.15);
      this.shellGroup.add(bollard);
    }

    // Automated Red/White Striped Security Boom Gate at Yard Entrance
    const gateBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.88, 0.32), this.forkliftYellowMat);
    gateBox.position.set(4.85, 0.48, 3.35);
    this.shellGroup.add(gateBox);
    const gateArm = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.07, 0.07), lineWhiteMat);
    gateArm.position.set(6.05, 0.76, 3.35);
    gateArm.rotation.z = 0.22; // Slightly raised welcoming trucks!
    this.shellGroup.add(gateArm);
    const gateRed = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.078, 0.078), redStripeMat);
    gateRed.position.set(6.45, 0.85, 3.35);
    gateRed.rotation.z = 0.22;
    this.shellGroup.add(gateRed);

    // 2 Parked Modern Electric Logistics Service Vans in BAY 3 (x = 10.75)
    for (const vz of [-1.55, 1.25]) {
      const van = new THREE.Group();
      van.position.set(10.75, 0.1, vz);
      van.rotation.y = Math.PI; // Nose facing outward
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.82, 2.08), vanWhiteMat);
      body.position.set(0, 0.56, 0);
      body.castShadow = true;
      van.add(body);
      const ws = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 0.18), vanGlassMat);
      ws.position.set(0, 0.72, 0.98);
      ws.rotation.x = -0.2;
      van.add(ws);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.14, 1.92), this.amberMat);
      stripe.position.set(0, 0.44, 0);
      van.add(stripe);
      for (const wx of [-0.52, 0.52]) {
        for (const wz of [-0.62, 0.62]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 10), tireMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.19, wz);
          van.add(w);
        }
      }
      this.shellGroup.add(van);
    }

    // Tall Industrial LED Yard Floodlight Mast (Back-Right corner, emissive only — 0 extra PointLights!)
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 4.4, 8), m.iron);
    mastPole.position.set(11.75, 2.25, -3.15);
    this.shellGroup.add(mastPole);
    const floodHead = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.32), m.iron);
    floodHead.position.set(11.55, 4.4, -2.95);
    floodHead.rotation.y = -Math.PI * 0.25;
    this.shellGroup.add(floodHead);
    const floodLed = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.08), this.windowMat);
    floodLed.position.set(11.46, 4.34, -2.86);
    floodLed.rotation.y = -Math.PI * 0.25;
    this.shellGroup.add(floodLed);

    // 3. REMOVABLE MODERN INDUSTRIAL WAREHOUSE ROOF (Skylight Strips + Solar Array + HVAC)
    const roofW = bodyW + 0.52;
    const roofD = bodyD + 0.52;
    const roofY = floorY + bodyH + 0.14;

    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.26, roofD), rDark);
    roofSlab.position.set(0, roofY, 0);
    roofSlab.castShadow = true;
    this.roofGroup.add(roofSlab);

    const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.28, 0.1, roofD - 0.28), rSnow);
    snowRoof.position.set(0, roofY + 0.16, 0);
    this.roofGroup.add(snowRoof);

    // Twin Warehouse Skylight Monitors
    for (const sz of [-1.25, 1.25]) {
      const sky = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.26, 0.72), rWin);
      sky.position.set(-0.6, roofY + 0.3, sz);
      this.roofGroup.add(sky);
    }

    // Rooftop Solar Panels & Industrial HVAC Unit
    for (const sz of [-1.45, 0.95]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 1.65), rSolar);
      panel.position.set(2.95, roofY + 0.32, sz);
      panel.rotation.x = -0.14;
      this.roofGroup.add(panel);
    }
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.48, 1.05), rIron);
    hvac.position.set(-3.15, roofY + 0.42, -1.85);
    this.roofGroup.add(hvac);
    void u;

    const tagAll = (obj: THREE.Object3D) => {
      obj.traverse((ch) => {
        ch.userData = { pickType: 'export_house', exportId: this.id };
      });
    };
    tagAll(this.shellGroup);
    tagAll(this.roofGroup);
  }

  private rebuildInterior(_u: ExportUpgradeState): void {
    disposeGroupGeometries(this.interiorGroup);
    this.conveyorRollers = [];
    this.laserBeam = null;

    const floorY = 0.5;
    const partH = 2.02;
    const m = this.mats;
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x222a34, roughness: 0.48, metalness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbce8ff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.1
    });

    // Safety-Yellow Painted Floor Loading Lane Markings
    for (const lx of [-1.05, 1.45]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 2.85), this.forkliftYellowMat);
      stripe.position.set(lx, floorY + 0.01, 1.42);
      this.interiorGroup.add(stripe);
    }

    // =========================================================================
    // ZONE 1: AUTOMATED DUAL CONVEYOR & BARCODE LASER-SCANNER PACKING LINES (Left Wing)
    // =========================================================================
    for (const cz of [-1.15, 0.85]) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.68, 0.72), darkMat);
      bed.position.set(-2.45, floorY + 0.34, cz);
      bed.castShadow = true;
      this.interiorGroup.add(bed);

      // Animated stainless conveyor rollers
      for (let r = 0; r < 8; r++) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.64, 8), this.chromeMat);
        roller.rotation.x = Math.PI / 2;
        roller.position.set(-3.82 + r * 0.39, floorY + 0.7, cz);
        this.interiorGroup.add(roller);
        this.conveyorRollers.push(roller);
      }

      // Automated Strapping / Barcode Scanning Arch above Conveyor!
      const archL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.1), this.forkliftYellowMat);
      archL.position.set(-2.45, floorY + 1.1, cz - 0.38);
      this.interiorGroup.add(archL);
      const archR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.1), this.forkliftYellowMat);
      archR.position.set(-2.45, floorY + 1.1, cz + 0.38);
      this.interiorGroup.add(archR);
      const archTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.88), darkMat);
      archTop.position.set(-2.45, floorY + 1.54, cz);
      this.interiorGroup.add(archTop);
    }

    // Pulsing Cyan Laser Barcode Scan Plane under Conveyor 1 Arch!
    const laser = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.68, 0.68),
      new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.45, depthWrite: false })
    );
    laser.position.set(-2.45, floorY + 1.08, -1.15);
    this.interiorGroup.add(laser);
    this.laserBeam = laser;

    // =========================================================================
    // ZONE 2: HIGH-BAY 3-TIER STEEL PALLET RACKING (Back-Center)
    // =========================================================================
    const rackX = 0.25;
    for (const rx of [rackX - 1.15, rackX, rackX + 1.15]) {
      for (const rz of [-2.72, -1.78]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.08), darkMat);
        post.position.set(rx, floorY + 1.08, rz);
        this.interiorGroup.add(post);
      }
    }
    for (const ry of [0.16, 0.86, 1.56]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.07, 0.98), this.forkliftYellowMat);
      beam.position.set(rackX, floorY + ry, -2.25);
      this.interiorGroup.add(beam);
    }

    // =========================================================================
    // ZONE 3: GLASS-WALLED LOGISTICS CONTROL & CUSTOMS OFFICE (Back-Right)
    // =========================================================================
    const offL = new THREE.Mesh(new THREE.BoxGeometry(0.1, partH, 2.65), m.plasterWall);
    offL.position.set(1.78, floorY + partH / 2, -1.56);
    this.interiorGroup.add(offL);
    const offGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.96, 1.85), glassMat);
    offGlass.position.set(1.78, floorY + 1.32, -1.56);
    this.interiorGroup.add(offGlass);
    const offFront = new THREE.Mesh(new THREE.BoxGeometry(1.55, partH, 0.1), m.plasterWall);
    offFront.position.set(3.42, floorY + partH / 2, -0.24);
    this.interiorGroup.add(offFront);

    // Customs Dispatch Desk + 3 Glowing Freight Tracking Monitors + Swivel Chair
    const cDesk = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 0.66), m.timber);
    cDesk.position.set(2.98, floorY + 0.36, -1.78);
    this.interiorGroup.add(cDesk);
    for (const mx of [2.42, 2.98, 3.54]) {
      const mon = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.04), this.cyanMat);
      mon.position.set(mx, floorY + 0.88, -1.88);
      this.interiorGroup.add(mon);
    }
    // Illuminated Outbound Freight Manifest Wall Board
    const manBoard = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.56, 0.05), darkMat);
    manBoard.position.set(2.98, floorY + 1.65, -2.84);
    this.interiorGroup.add(manBoard);
    const manGlow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 0.06), this.amberMat);
    manGlow.position.set(2.98, floorY + 1.65, -2.83);
    this.interiorGroup.add(manGlow);

    // =========================================================================
    // ZONE 4: MODERN YELLOW ELECTRIC FORKLIFT & DIGITAL WEIGHBRIDGE (Front-Right)
    // =========================================================================
    const fl = new THREE.Group();
    fl.position.set(2.65, floorY, 1.48);
    fl.rotation.y = -Math.PI / 2;
    const flBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 1.12), this.forkliftYellowMat);
    flBody.position.set(0, 0.38, 0);
    flBody.castShadow = true;
    fl.add(flBody);
    const flCage = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.72), darkMat);
    flCage.position.set(0, 0.94, -0.05);
    fl.add(flCage);
    const flBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8), this.amberMat);
    flBeacon.position.set(0, 1.32, -0.05);
    fl.add(flBeacon);
    // Steel Forklift Mast & Twin Forks!
    for (const fx of [-0.22, 0.22]) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.06), darkMat);
      mast.position.set(fx, 0.72, 0.62);
      fl.add(mast);
      const fork = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.68), this.chromeMat);
      fork.position.set(fx, 0.12, 0.96);
      fl.add(fork);
    }
    this.interiorGroup.add(fl);

    // Digital Freight Weighbridge Floor Pad near Loading Bay
    const scalePad = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.05, 1.25), darkMat);
    scalePad.position.set(0.2, floorY + 0.025, 1.35);
    this.interiorGroup.add(scalePad);
    const scaleRim = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 1.3), this.cyanMat);
    scaleRim.position.set(0.2, floorY + 0.015, 1.35);
    this.interiorGroup.add(scaleRim);
  }

  private rebuildCrates(
    totalBoxes: number,
    coalBoxes: number,
    cropBoxes: number,
    meatBoxes: number,
    lumberBoxes: number
  ): void {
    const sig = `${totalBoxes}-${coalBoxes}-${cropBoxes}-${meatBoxes}-${lumberBoxes}`;
    if (sig === this.lastCrateSig) return;
    this.lastCrateSig = sig;

    disposeGroupGeometries(this.crateStackGroup);
    const floorY = 0.5;
    const count = Math.min(18, Math.max(0, totalBoxes));

    for (let i = 0; i < count; i++) {
      const col = i % 6;
      const tier = Math.floor(i / 6);
      let mat = this.crateWoodMat;
      if (i < coalBoxes) mat = this.coalCrateMat;
      else if (i < coalBoxes + cropBoxes) mat = this.cropCrateMat;
      else if (i < coalBoxes + cropBoxes + meatBoxes) mat = this.meatCrateMat;
      else if (i < coalBoxes + cropBoxes + meatBoxes + lumberBoxes) mat = this.lumberCrateMat;

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.62), mat);
      box.position.set(-0.75 + col * 0.4, floorY + 0.42 + tier * 0.7, -2.25);
      box.castShadow = true;
      this.crateStackGroup.add(box);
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
      data.packedLumberBoxes ?? 0
    );

    const packing = data.insideCount > 0 && data.packedBoxes < data.maxBoxes;
    this.workSpinFactor = THREE.MathUtils.lerp(
      this.workSpinFactor,
      packing ? 1.0 : 0.0,
      1 - Math.exp(-(packing ? 4.5 : 2.8) * dt)
    );
    for (const r of this.conveyorRollers) {
      r.rotation.z -= dt * 8.0 * this.workSpinFactor;
    }
    if (this.laserBeam) {
      const mat = this.laserBeam.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.2 + Math.abs(Math.sin(elapsed * 6.5)) * 0.45 * (0.35 + 0.65 * this.workSpinFactor);
    }

    if (this.pulseTimer < 1) {
      this.pulseTimer = Math.min(1, this.pulseTimer + dt * 1.65);
      this.pulseRing.visible = this.roofOpenFactor > 0.2;
      this.pulseRing.scale.setScalar(0.8 + this.pulseTimer * 4.2);
      this.pulseRingMat.opacity = (1 - this.pulseTimer) * 0.74;
    } else {
      this.pulseRing.visible = false;
    }
    if (this.outputPop < 1) {
      this.outputPop = Math.min(1, this.outputPop + dt * 3.2);
      const b = 1 + Math.sin(this.outputPop * Math.PI) * 0.14;
      this.crateStackGroup.scale.set(b, b, b);
    } else if (this.crateStackGroup.scale.x !== 1) {
      this.crateStackGroup.scale.set(1, 1, 1);
    }

    const s = THREE.MathUtils.clamp(data.buildProgress, 0.05, 1);
    this.contentGroup.scale.set(1, 1 - Math.pow(1 - s, 3), 1);

    const distToCam = cameraPos.distanceTo(this.worldCenter);
    const distToFocus = cameraTarget.distanceTo(this.worldCenter);
    const shouldReveal =
      forceRoofOpen || distToCam < 18.0 || (distToFocus < 6.0 && distToCam < 23.0);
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

    const readyToExport = data.packedBoxes >= data.maxBoxes && data.wagonState === 'docked';
    this.exportReadyBeacon.visible = readyToExport;
    if (readyToExport) {
      this.exportReadyBeacon.rotation.y = elapsed * 2.2;
      this.exportReadyBeacon.position.y = 5.3 + Math.sin(elapsed * 4.5) * 0.16;
      this.readyRingMat.opacity = 0.45 + Math.sin(elapsed * 5.0) * 0.25;
    }

    const warmthGlow: Record<WarmthBand, number> = {
      warm: 2.0,
      chilly: 1.45,
      cold: 0.85,
      freezing: 0.4
    };
    this.windowMat.emissiveIntensity = warmthGlow[data.warmthBand] * (0.85 + nightFactor * 0.55);
  }
}
