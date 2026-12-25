import * as THREE from 'three';
import { WorldGrid } from '../world/WorldGrid';
import { evalCubicBezier, ROAD_SPECS, RoadNetwork } from '../roads/RoadNetwork';
import {
  createHunzaMaterials,
  HOUSE_TIER_SPECS,
  HouseTier,
  HunzaMaterialPalette
} from './HunzaHouseSpecs';
import { buildHunzaHouse, BuiltHunzaHouse } from './HunzaHouseBuilder';
import {
  buildTerrainStoneStrip,
  findNearestRoadForHouse,
  NearestRoadAttachment,
  projectAnchorToRoadEdge
} from './RoadConnector';

export interface HunzaHouseMetadata {
  frontDoorWorldPos: THREE.Vector3;
  frontGateWorldPos: THREE.Vector3;
  drivewayEntryWorldPos: THREE.Vector3;
  carSlotWorldPos: THREE.Vector3;
  bukhariWorldPos: THREE.Vector3;
  livingSlot: THREE.Vector3;
  kitchenSlot: THREE.Vector3;
  verandaSlot: THREE.Vector3;
  bedSlots: THREE.Vector3[];
  nearestRoadSegmentId: number | null;
  nearestRoadNodeId: number | null;
}

export interface HunzaHouseInstance {
  id: number;
  tier: HouseTier;
  x: number;
  y: number;
  z: number;
  yaw: number;
  residents: number;
  capacity: number;
  built: BuiltHunzaHouse;
  baseRoofY: number;
  cutawayFactor: number; // 0 = closed exterior, 1 = open interior cutaway
  meta: HunzaHouseMetadata;
}

export interface HousePlacementCheck {
  valid: boolean;
  reason: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  roadAttachment: NearestRoadAttachment | null;
}

/**
 * Manages Ploppable Northern Pakistan (Hunza) Single-Family Houses:
 * - Translucent Green/Red Ghost Preview with live 3.0m driveway + 1.4m footpath attachment preview
 * - Automatic road-facing orientation (within 20m) + manual Q/E rotation
 * - Smooth 250ms zoom/inspect roof cutaway (<=35m: roof lifts +2m & fades, front walls drop to 1.1m, interior visible)
 * - Shared warm amber interior bukhari PointLight (zero GPU shader bloat!)
 */
export class HousingManager {
  readonly group = new THREE.Group();
  readonly housesGroup = new THREE.Group();
  readonly previewGroup = new THREE.Group();
  readonly houses = new Map<number, HunzaHouseInstance>();

  private readonly world: WorldGrid;
  private readonly roadNet: RoadNetwork;
  private readonly mats: HunzaMaterialPalette;
  private readonly bukhariLight: THREE.PointLight;
  private nextHouseId = 1;

  private readonly ghostValidMat = new THREE.MeshBasicMaterial({
    color: 0x3ee2b4,
    transparent: true,
    opacity: 0.36,
    depthWrite: false
  });
  private readonly ghostInvalidMat = new THREE.MeshBasicMaterial({
    color: 0xff5757,
    transparent: true,
    opacity: 0.38,
    depthWrite: false
  });
  private readonly ghostPathMat = new THREE.MeshBasicMaterial({
    color: 0x62f2d2,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  constructor(world: WorldGrid, roadNet: RoadNetwork) {
    this.world = world;
    this.roadNet = roadNet;
    this.mats = createHunzaMaterials();

    // Single shared warm interior bukhari wood-stove PointLight gliding into the closest open house!
    this.bukhariLight = new THREE.PointLight(0xff8c24, 0, 14, 1.5);
    this.bukhariLight.position.set(0, 5, 0);

    this.group.add(this.housesGroup, this.previewGroup, this.bukhariLight);
  }

  getTotalHouseCount(): number {
    return this.houses.size;
  }

  getTotalResidentCapacity(): number {
    let sum = 0;
    for (const h of this.houses.values()) sum += h.capacity;
    return sum;
  }

  private localToWorld(x: number, y: number, z: number, yaw: number, local: THREE.Vector3): THREE.Vector3 {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    return new THREE.Vector3(
      x + local.x * cos + local.z * sin,
      y + local.y,
      z - local.x * sin + local.z * cos
    );
  }

  /**
   * Read-only placement validation against WorldGrid (water, slope, bounds),
   * RoadNetwork (road overlap + nearest road within 20m), and existing houses!
   */
  validatePlacement(
    tier: HouseTier,
    wx: number,
    wz: number,
    manualYawOffset: number,
    autoFaceRoad: boolean
  ): HousePlacementCheck {
    const spec = HOUSE_TIER_SPECS[tier];
    const roadAttachment = findNearestRoadForHouse(this.roadNet, wx, wz, 20.0);
    const baseYaw = autoFaceRoad && roadAttachment ? roadAttachment.faceRoadYaw : 0;
    const yaw = baseYaw + manualYawOffset;

    const halfW = spec.plotW * 0.5;
    const halfD = spec.plotD * 0.5;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const worldBound = this.world.worldSize * 0.47;

    // Sample center + all 4 rotated corners
    const testPts: Array<[number, number]> = [
      [wx, wz],
      [wx - halfW * cos - halfD * sin, wz + halfW * sin - halfD * cos],
      [wx + halfW * cos - halfD * sin, wz - halfW * sin - halfD * cos],
      [wx - halfW * cos + halfD * sin, wz + halfW * sin + halfD * cos],
      [wx + halfW * cos + halfD * sin, wz - halfW * sin + halfD * cos]
    ];

    let maxGroundY = -Infinity;
    let minGroundY = Infinity;
    for (const [px, pz] of testPts) {
      if (Math.abs(px) > worldBound || Math.abs(pz) > worldBound) {
        return { valid: false, reason: 'Outside valley bounds', x: wx, y: 5, z: wz, yaw, roadAttachment };
      }
      const smp = this.world.sampleAtWorld(px, pz);
      const h = this.world.getInterpolatedHeight(px, pz);
      if (h > maxGroundY) maxGroundY = h;
      if (h < minGroundY) minGroundY = h;
      if (smp.waterDepth > 0.12) {
        return { valid: false, reason: 'Blocked by river water', x: wx, y: maxGroundY, z: wz, yaw, roadAttachment };
      }
      if (smp.slope > 0.5) {
        return { valid: false, reason: 'Slope too steep', x: wx, y: maxGroundY, z: wz, yaw, roadAttachment };
      }
    }

    // Anchor floor cleanly at highest ground corner + 0.16m so the 3.6m stone plinth buries solidly with zero floating!
    const y = maxGroundY + 0.16;
    if (maxGroundY - minGroundY > 3.2) {
      return { valid: false, reason: 'Terrain too uneven', x: wx, y, z: wz, yaw, roadAttachment };
    }

    // Check clearance against ALL road segments (cannot overlap carriageway or sidewalk!)
    const plotClearR = Math.max(halfW, halfD) * 0.88;
    for (const seg of this.roadNet.segments.values()) {
      const rSpec = ROAD_SPECS[seg.type];
      const minClear = rSpec.asphaltHalfWidth + rSpec.sidewalkWidth + plotClearR * 0.72;
      const steps = Math.max(6, Math.ceil(seg.length / 2.5));
      for (let i = 0; i <= steps; i++) {
        const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / steps);
        if (Math.hypot(wx - p.x, wz - p.z) < minClear) {
          return { valid: false, reason: 'Overlaps road or sidewalk', x: wx, y, z: wz, yaw, roadAttachment };
        }
      }
    }

    // Check clearance against existing placed houses
    for (const existing of this.houses.values()) {
      const eSpec = HOUSE_TIER_SPECS[existing.tier];
      const minDist = (Math.max(spec.plotW, spec.plotD) + Math.max(eSpec.plotW, eSpec.plotD)) * 0.48;
      if (Math.hypot(wx - existing.x, wz - existing.z) < minDist) {
        return { valid: false, reason: 'Overlaps existing house', x: wx, y, z: wz, yaw, roadAttachment };
      }
    }

    return {
      valid: true,
      reason: roadAttachment
        ? `${spec.label} · Auto-attaches driveway & footpath`
        : `${spec.label} · Click to place (Q/E to rotate)`,
      x: wx,
      y,
      z: wz,
      yaw,
      roadAttachment
    };
  }

  private clearPreview(): void {
    this.previewGroup.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
        o.geometry?.dispose();
      }
    });
    while (this.previewGroup.children.length > 0) {
      this.previewGroup.remove(this.previewGroup.children[0]);
    }
  }

  hidePreview(): void {
    this.clearPreview();
  }

  /**
   * Renders the live translucent Green/Red placement Ghost Preview + live 3.0m driveway & 1.4m footpath preview!
   */
  updatePreview(tier: HouseTier, check: HousePlacementCheck): void {
    this.clearPreview();
    const spec = HOUSE_TIER_SPECS[tier];
    const mat = check.valid ? this.ghostValidMat : this.ghostInvalidMat;
    const lineColor = check.valid ? 0x3ee2b4 : 0xff5757;

    const g = new THREE.Group();
    g.position.set(check.x, check.y, check.z);
    g.rotation.y = check.yaw;

    // Plot footprint outline + translucent massing shell
    const plotBox = new THREE.BoxGeometry(spec.plotW, 0.35, spec.plotD);
    const plotMesh = new THREE.Mesh(plotBox, mat);
    plotMesh.position.y = 0.175;
    g.add(plotMesh);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(plotBox),
      new THREE.LineBasicMaterial({ color: lineColor })
    );
    edges.position.y = 0.175;
    g.add(edges);

    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyW, 3.0, spec.bodyD), mat);
    bodyMesh.position.set(spec.bodyOffsetX, 1.9, spec.bodyOffsetZ);
    g.add(bodyMesh);

    // Front veranda facing arrow (+Z)
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.35, 3), mat);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 0.45, spec.plotD * 0.5 + 0.9);
    g.add(arrow);

    this.previewGroup.add(g);

    // Live preview of automatic 3.0m stone driveway & 1.4m footpath attaching to the nearest road!
    if (check.valid && check.roadAttachment) {
      const carportW = spec.carSlots === 2 ? 5.2 : 3.2;
      const carportX = spec.plotW * 0.5 - carportW * 0.5 - 0.35;
      const driveMouth = this.localToWorld(
        check.x,
        check.y,
        check.z,
        check.yaw,
        new THREE.Vector3(carportX, 0, spec.plotD * 0.5)
      );
      const gateMouth = this.localToWorld(
        check.x,
        check.y,
        check.z,
        check.yaw,
        new THREE.Vector3(spec.bodyOffsetX, 0, spec.plotD * 0.5)
      );

      const curbTarget = projectAnchorToRoadEdge(
        this.roadNet,
        check.roadAttachment.segmentId,
        driveMouth.x,
        driveMouth.z,
        'curb'
      );
      const swTarget = projectAnchorToRoadEdge(
        this.roadNet,
        check.roadAttachment.segmentId,
        gateMouth.x,
        gateMouth.z,
        'sidewalk'
      );

      if (curbTarget) {
        const dStrip = buildTerrainStoneStrip(this.world, driveMouth, curbTarget, 3.0, this.ghostPathMat, 0.12);
        if (dStrip) this.previewGroup.add(dStrip);
      }
      if (swTarget) {
        const fStrip = buildTerrainStoneStrip(this.world, gateMouth, swTarget, 1.4, this.ghostPathMat, 0.12);
        if (fStrip) this.previewGroup.add(fStrip);
      }
    }
  }

  /**
   * Places a permanent Hunza House, attaches its 3.0m stone driveway + 1.4m stone footpath,
   * and populates all world-space Citizen & Vehicle waypoint hooks!
   */
  placeHouse(tier: HouseTier, check: HousePlacementCheck): HunzaHouseInstance | null {
    if (!check.valid) return null;
    const spec = HOUSE_TIER_SPECS[tier];
    const id = this.nextHouseId++;
    const built = buildHunzaHouse(tier, this.mats, id);

    built.root.position.set(check.x, check.y, check.z);
    built.root.rotation.y = check.yaw;
    this.housesGroup.add(built.root);

    const toW = (v: THREE.Vector3) => this.localToWorld(check.x, check.y, check.z, check.yaw, v);
    const frontDoorWorldPos = toW(built.anchors.frontDoorLocal);
    const frontGateWorldPos = toW(built.anchors.frontGateLocal);
    const driveMouthWorld = toW(built.anchors.drivewayMouthLocal);
    const carSlotWorldPos = toW(built.anchors.carSlotLocal);
    const bukhariWorldPos = toW(built.anchors.bukhariLocal);

    let drivewayEntryWorldPos = driveMouthWorld.clone();

    // Procedurally generate terrain-conforming 3.0m driveway & 1.4m footpath attaching to nearest road!
    if (check.roadAttachment) {
      const curbTarget = projectAnchorToRoadEdge(
        this.roadNet,
        check.roadAttachment.segmentId,
        driveMouthWorld.x,
        driveMouthWorld.z,
        'curb'
      );
      const swTarget = projectAnchorToRoadEdge(
        this.roadNet,
        check.roadAttachment.segmentId,
        frontGateWorldPos.x,
        frontGateWorldPos.z,
        'sidewalk'
      );

      // Attach connector meshes in world space inside housesGroup (tagged with houseId)
      const invMat = new THREE.Matrix4().compose(
        built.root.position,
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), check.yaw),
        new THREE.Vector3(1, 1, 1)
      ).invert();

      if (curbTarget) {
        drivewayEntryWorldPos = curbTarget.clone();
        const driveMesh = buildTerrainStoneStrip(this.world, driveMouthWorld, curbTarget, 3.0, this.mats.stonePaver, 0.08);
        if (driveMesh) {
          driveMesh.applyMatrix4(invMat);
          driveMesh.userData = { houseId: id, houseTier: tier };
          built.connectorsGroup.add(driveMesh);
        }
      }
      if (swTarget) {
        const footMesh = buildTerrainStoneStrip(this.world, frontGateWorldPos, swTarget, 1.4, this.mats.stonePaver, 0.08);
        if (footMesh) {
          footMesh.applyMatrix4(invMat);
          footMesh.userData = { houseId: id, houseTier: tier };
          built.connectorsGroup.add(footMesh);
        }
      }
    }

    const inst: HunzaHouseInstance = {
      id,
      tier,
      x: check.x,
      y: check.y,
      z: check.z,
      yaw: check.yaw,
      residents: spec.minResidents,
      capacity: spec.maxResidents,
      built,
      baseRoofY: built.roofGroup.position.y,
      cutawayFactor: 0,
      meta: {
        frontDoorWorldPos,
        frontGateWorldPos,
        drivewayEntryWorldPos,
        carSlotWorldPos,
        bukhariWorldPos,
        livingSlot: toW(built.anchors.livingSlotLocal),
        kitchenSlot: toW(built.anchors.kitchenSlotLocal),
        verandaSlot: toW(built.anchors.verandaSlotLocal),
        bedSlots: built.anchors.bedSlotsLocal.map((b) => toW(b)),
        nearestRoadSegmentId: check.roadAttachment?.segmentId ?? null,
        nearestRoadNodeId: check.roadAttachment?.nodeId ?? null
      }
    };
    this.houses.set(id, inst);
    return inst;
  }

  bulldozeAt(wx: number, wz: number): boolean {
    for (const [id, h] of this.houses) {
      const spec = HOUSE_TIER_SPECS[h.tier];
      if (Math.hypot(wx - h.x, wz - h.z) < Math.max(spec.plotW, spec.plotD) * 0.52) {
        this.removeHouse(id);
        return true;
      }
    }
    return false;
  }

  removeLastHouse(): boolean {
    if (this.houses.size === 0) return false;
    const ids = [...this.houses.keys()];
    this.removeHouse(ids[ids.length - 1]);
    return true;
  }

  private removeHouse(id: number): void {
    const h = this.houses.get(id);
    if (!h) return;
    for (const rm of h.built.roofFadeMaterials) rm.dispose();
    this.housesGroup.remove(h.built.root);
    this.houses.delete(id);
  }

  isPointInsideAnyHouse(wx: number, wz: number, extraPad = 1.2): boolean {
    for (const h of this.houses.values()) {
      const spec = HOUSE_TIER_SPECS[h.tier];
      const r = Math.hypot(spec.plotW * 0.5, spec.plotD * 0.5) + extraPad;
      if (Math.hypot(wx - h.x, wz - h.z) < r) return true;
    }
    return false;
  }

  /**
   * Zoom-Triggered Roof Cutaway & LOD Performance Controller (250ms smooth transition!):
   * - Camera distance > 35m (and not inspected): Closed Exterior Mode (interiorGroup.visible = false!)
   * - Camera distance <= 35m (or inspected): Open Cutaway Mode (roof lifts +2m & fades out,
   *   frontWallsGroup lowers to 1.1m half-height, interiorGroup.visible = true!)
   */
  update(dt: number, cameraPos: THREE.Vector3, inspectedHouseId: number | null): void {
    const animSpeed = 1 / 0.25; // Exact 250ms smooth transition!
    let closestOpenDist = Infinity;
    let closestBukhariPos: THREE.Vector3 | null = null;

    for (const h of this.houses.values()) {
      const dist = Math.hypot(cameraPos.x - h.x, cameraPos.y - h.y, cameraPos.z - h.z);
      const shouldOpen = dist <= 35.0 || inspectedHouseId === h.id;
      const target = shouldOpen ? 1.0 : 0.0;

      if (h.cutawayFactor !== target) {
        if (target > h.cutawayFactor) {
          h.cutawayFactor = Math.min(1, h.cutawayFactor + dt * animSpeed);
        } else {
          h.cutawayFactor = Math.max(0, h.cutawayFactor - dt * animSpeed);
        }

        const f = h.cutawayFactor;
        const smoothF = f * f * (3 - 2 * f);

        // 1. Toggle interior visibility cleanly for distant LOD performance
        h.built.interiorGroup.visible = f > 0.02;

        // 2. Smoothly lower frontWallsGroup from 2.8m (scale 1.0) to 1.1m half-height (scale 0.393)!
        h.built.frontWallsGroup.scale.y = 1.0 - smoothF * (1.0 - 1.1 / 2.8);

        // 3. Smoothly lift roofGroup upward by +2.0m while fading opacity 1 -> 0!
        h.built.roofGroup.position.y = h.baseRoofY + smoothF * 2.0;
        if (f <= 0.01) {
          h.built.roofGroup.visible = true;
          for (const rm of h.built.roofFadeMaterials) {
            if (rm.transparent) {
              rm.transparent = false;
              rm.opacity = 1;
              rm.depthWrite = true;
              rm.needsUpdate = true;
            }
          }
        } else if (f >= 0.99) {
          h.built.roofGroup.visible = false;
        } else {
          h.built.roofGroup.visible = true;
          const op = 1 - smoothF;
          for (const rm of h.built.roofFadeMaterials) {
            if (!rm.transparent) {
              rm.transparent = true;
              rm.depthWrite = false;
              rm.needsUpdate = true;
            }
            rm.opacity = op;
          }
        }
      }

      if (h.cutawayFactor > 0.2 && dist < closestOpenDist) {
        closestOpenDist = dist;
        closestBukhariPos = h.meta.bukhariWorldPos;
      }
    }

    // Glide the single shared warm interior bukhari PointLight into the closest open house!
    if (closestBukhariPos) {
      this.bukhariLight.position.lerp(closestBukhariPos, Math.min(1, dt * 10));
      this.bukhariLight.intensity = THREE.MathUtils.lerp(this.bukhariLight.intensity, 12.5, Math.min(1, dt * 8));
    } else {
      this.bukhariLight.intensity = THREE.MathUtils.lerp(this.bukhariLight.intensity, 0, Math.min(1, dt * 8));
    }
  }
}
