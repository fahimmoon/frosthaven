import * as THREE from 'three';
import { evalCubicBezier, ROAD_SPECS, RoadNetwork, ZoneCell } from '../roads/RoadNetwork';
import { WorldGrid } from '../world/WorldGrid';

export type ZoneType = 'none' | 'residential' | 'commercial' | 'industrial';

export interface CityBuilding {
  id: number;
  cellId: string;
  zone: Exclude<ZoneType, 'none'>;
  level: 1 | 2 | 3;
  segmentId: number;
  nodeId: number; // nearest RoadNode for A* routing
  x: number;
  y: number;
  z: number;
  yaw: number;
  capacity: number; // residents (R) or jobs (C/I)
  mesh: THREE.Group;
}

export interface BusStop {
  id: number;
  nodeId: number;
  segmentId: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  waitingCitizenIds: number[];
  mesh: THREE.Group;
}

/**
 * Manages Road-Attached RCI Zoning (Residential, Commercial, Industrial),
 * procedural growing buildings (Levels 1-3 scaled by Land Value), and Bus Stop Shelters!
 */
export class ZoneBuildingManager {
  readonly group = new THREE.Group();
  readonly zonePaintGroup = new THREE.Group();
  readonly buildingsGroup = new THREE.Group();
  readonly stopsGroup = new THREE.Group();

  readonly cellZones = new Map<string, Exclude<ZoneType, 'none'>>();
  readonly buildings = new Map<number, CityBuilding>();
  readonly busStops: BusStop[] = [];

  private readonly roadNet: RoadNetwork;
  private readonly world: WorldGrid;
  private nextBuildingId = 1;
  private nextStopId = 1;
  private growthAccum = 0;

  // Shared materials
  private readonly matResZone = new THREE.MeshBasicMaterial({ color: 0x3ad678, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
  private readonly matComZone = new THREE.MeshBasicMaterial({ color: 0x3b9eff, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
  private readonly matIndZone = new THREE.MeshBasicMaterial({ color: 0xf2b738, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
  private readonly glassMat = new THREE.MeshStandardMaterial({ color: 0x9ad4f5, emissive: 0x4b8bbd, emissiveIntensity: 0.45, roughness: 0.18, metalness: 0.5 });
  private readonly darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x26303c, roughness: 0.42, metalness: 0.65 });
  private readonly roofMat = new THREE.MeshStandardMaterial({ color: 0x394554, roughness: 0.68 });
  private readonly busTealMat = new THREE.MeshStandardMaterial({ color: 0x1eb8a6, emissive: 0x0e786c, emissiveIntensity: 0.55, roughness: 0.35 });

  private readonly resWalls = [0xe8e0d2, 0xd9cbb8, 0xe2d5c4, 0xd4dde6].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 })
  );
  private readonly comWalls = [0x3b6fa3, 0x2c567d, 0x4c7c9e, 0xd8e4ef].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.2 })
  );
  private readonly indWalls = [0x787e85, 0x8f7458, 0x626b73].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })
  );

  constructor(roadNet: RoadNetwork, world: WorldGrid) {
    this.roadNet = roadNet;
    this.world = world;
    this.group.add(this.zonePaintGroup);
    this.group.add(this.buildingsGroup);
    this.group.add(this.stopsGroup);
  }

  /**
   * Paints all projected road-attached ZoneCells within `brushRadius` of `(wx, wz)`!
   */
  paintZoneAt(wx: number, wz: number, zone: ZoneType, brushRadius = 6.5): number {
    let changed = 0;
    for (const cell of this.roadNet.zoneCells) {
      if (Math.hypot(cell.cx - wx, cell.cz - wz) <= brushRadius) {
        if (zone === 'none') {
          if (this.cellZones.delete(cell.id)) changed++;
        } else if (this.cellZones.get(cell.id) !== zone) {
          this.cellZones.set(cell.id, zone);
          changed++;
        }
      }
    }
    if (changed > 0) {
      this.rebuildZonePaintMeshes();
    }
    return changed;
  }

  /**
   * Places a 3D Bus Stop Shelter right on the sidewalk of the nearest RoadNode!
   */
  placeBusStopAt(wx: number, wz: number): BusStop | null {
    let bestNodeId = -1;
    let bestDist = 12.0;
    for (const node of this.roadNet.nodes.values()) {
      if (node.connectedSegments.length === 0 || node.isBridge) continue;
      const d = Math.hypot(node.x - wx, node.z - wz);
      if (d < bestDist) {
        bestDist = d;
        bestNodeId = node.id;
      }
    }
    if (bestNodeId === -1) return null;
    if (this.busStops.some((s) => s.nodeId === bestNodeId)) return null;

    const node = this.roadNet.nodes.get(bestNodeId)!;
    const segId = node.connectedSegments[0];
    const seg = this.roadNet.segments.get(segId)!;
    const spec = ROAD_SPECS[seg.type];
    const t = seg.startNodeId === node.id ? 0.18 : 0.82;
    const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
    const dx = seg.p3.x - seg.p0.x;
    const dz = seg.p3.z - seg.p0.z;
    const len = Math.hypot(dx, dz) || 1;
    const rx = -dz / len;
    const rz = dx / len;
    const sx = pt.x + rx * (spec.asphaltHalfWidth + spec.sidewalkWidth * 0.65);
    const sz = pt.z + rz * (spec.asphaltHalfWidth + spec.sidewalkWidth * 0.65);
    const sy = this.world.sampleAtWorld(sx, sz).height;
    const yaw = Math.atan2(dx, dz);

    // Build sleek 3D Bus Stop Shelter + glowing turquoise Transit Sign!
    const g = new THREE.Group();
    g.position.set(sx, sy, sz);
    g.rotation.y = yaw;

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 2.2), this.darkMetalMat);
    base.position.y = 0.07;
    g.add(base);
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.55, 2.0), this.glassMat);
    backGlass.position.set(0.36, 0.9, 0);
    g.add(backGlass);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 2.3), this.busTealMat);
    canopy.position.set(0, 1.72, 0);
    canopy.castShadow = true;
    g.add(canopy);
    const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), this.darkMetalMat);
    signPole.position.set(-0.32, 1.1, 1.15);
    g.add(signPole);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.08), this.busTealMat);
    signBoard.position.set(-0.32, 2.05, 1.15);
    g.add(signBoard);

    this.stopsGroup.add(g);
    const stop: BusStop = {
      id: this.nextStopId++,
      nodeId: bestNodeId,
      segmentId: segId,
      x: sx,
      y: sy,
      z: sz,
      yaw,
      waitingCitizenIds: [],
      mesh: g
    };
    this.busStops.push(stop);
    return stop;
  }

  private rebuildZonePaintMeshes(): void {
    this.zonePaintGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry?.dispose();
    });
    while (this.zonePaintGroup.children.length > 0) {
      this.zonePaintGroup.remove(this.zonePaintGroup.children[0]);
    }

    for (const cell of this.roadNet.zoneCells) {
      const zt = this.cellZones.get(cell.id);
      if (!zt) continue;
      const mat = zt === 'residential' ? this.matResZone : zt === 'commercial' ? this.matComZone : this.matIndZone;
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(cell.size * 0.9, cell.size * 0.9), mat);
      quad.rotation.x = -Math.PI / 2;
      quad.rotation.z = -cell.yaw;
      quad.position.set(cell.cx, this.world.getInterpolatedHeight(cell.cx, cell.cz) + 0.14, cell.cz);
      this.zonePaintGroup.add(quad);
    }
  }

  private buildProceduralBuildingMesh(
    zone: Exclude<ZoneType, 'none'>,
    level: 1 | 2 | 3,
    seed: number
  ): THREE.Group {
    const g = new THREE.Group();
    const w = 2.6 + (seed % 3) * 0.25;
    const d = 2.6 + ((seed >> 2) % 3) * 0.25;

    if (zone === 'residential') {
      const h = level === 1 ? 2.4 : level === 2 ? 4.4 : 7.2;
      const wallMat = this.resWalls[seed % this.resWalls.length];
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      body.position.y = h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      if (level === 1) {
        // Pitched Northern Pakistan timber-accent roof
        const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, 1.35, 4), this.roofMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = h + 0.65;
        roof.castShadow = true;
        g.add(roof);
      } else {
        // Modern apartment terrace parapet
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.22, d + 0.16), this.roofMat);
        cap.position.y = h + 0.11;
        g.add(cap);
      }
      // Illuminated window bands
      const floors = level === 1 ? 1 : level === 2 ? 2 : 4;
      for (let f = 0; f < floors; f++) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.55, d * 0.65), this.glassMat);
        win.position.y = 1.05 + f * 1.55;
        g.add(win);
      }
    } else if (zone === 'commercial') {
      const h = level === 1 ? 3.2 : level === 2 ? 5.6 : 9.4;
      const wallMat = this.comWalls[seed % this.comWalls.length];
      const body = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, h, d + 0.2), wallMat);
      body.position.y = h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // Ground-floor glass storefront + glowing awning
      const storeFront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 1.15, d + 0.26), this.glassMat);
      storeFront.position.y = 0.72;
      g.add(storeFront);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.26, d + 0.34), this.busTealMat);
      sign.position.y = 1.55;
      g.add(sign);
    } else {
      // Industrial workshop / warehouse with sawtooth roof & exhaust stack
      const h = level === 1 ? 2.8 : level === 2 ? 4.2 : 5.6;
      const wallMat = this.indWalls[seed % this.indWalls.length];
      const body = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h, d + 0.3), wallMat);
      body.position.y = h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.2, 8), this.darkMetalMat);
      stack.position.set(w * 0.28, h + 1.0, -d * 0.25);
      stack.castShadow = true;
      g.add(stack);
    }
    return g;
  }

  /**
   * Automatically grows buildings onto zoned road-attached cells (respecting Land Value for Levels 1-3)!
   * Returns newly spawned CityBuildings so CitizenSystem can immediately move households in!
   */
  update(dt: number): CityBuilding[] {
    const newlyBuilt: CityBuilding[] = [];
    this.growthAccum += dt;
    if (this.growthAccum < 0.75) return newlyBuilt;
    this.growthAccum = 0;

    // Find up to 2 empty zoned cells to grow per tick
    const occupiedCells = new Set([...this.buildings.values()].map((b) => b.cellId));
    for (const cell of this.roadNet.zoneCells) {
      if (newlyBuilt.length >= 2) break;
      const zt = this.cellZones.get(cell.id);
      if (!zt || occupiedCells.has(cell.id)) continue;
      // Only grow on front 2 rows first for realistic streetscapes
      if (cell.depthIdx > 1) continue;

      const seg = this.roadNet.segments.get(cell.segmentId);
      if (!seg) continue;
      const smp = this.world.sampleAtWorld(cell.cx, cell.cz);
      const level: 1 | 2 | 3 = smp.landValue >= 64 ? 3 : smp.landValue >= 44 ? 2 : 1;

      const id = this.nextBuildingId++;
      const mesh = this.buildProceduralBuildingMesh(zt, level, id * 17);
      const bldgY = this.world.getInterpolatedHeight(cell.cx, cell.cz);
      mesh.position.set(cell.cx, bldgY, cell.cz);
      mesh.rotation.y = cell.yaw + (cell.side > 0 ? -Math.PI / 2 : Math.PI / 2);
      mesh.userData = { buildingId: id };
      mesh.traverse((ch) => {
        ch.userData = { buildingId: id };
      });
      this.buildingsGroup.add(mesh);

      const sNode = this.roadNet.nodes.get(seg.startNodeId);
      const eNode = this.roadNet.nodes.get(seg.endNodeId);
      const dStart = sNode ? Math.hypot(cell.cx - sNode.x, cell.cz - sNode.z) : Infinity;
      const dEnd = eNode ? Math.hypot(cell.cx - eNode.x, cell.cz - eNode.z) : Infinity;
      const nearestNodeId = dStart <= dEnd ? seg.startNodeId : seg.endNodeId;

      const bldg: CityBuilding = {
        id,
        cellId: cell.id,
        zone: zt,
        level,
        segmentId: cell.segmentId,
        nodeId: nearestNodeId,
        x: cell.cx,
        y: smp.height,
        z: cell.cz,
        yaw: mesh.rotation.y,
        capacity: level * (zt === 'residential' ? 4 : 6),
        mesh
      };
      this.buildings.set(id, bldg);
      newlyBuilt.push(bldg);
    }
    return newlyBuilt;
  }

  bulldozeAt(wx: number, wz: number): boolean {
    for (const [id, b] of this.buildings) {
      if (Math.hypot(b.x - wx, b.z - wz) < 3.4) {
        this.buildingsGroup.remove(b.mesh);
        this.buildings.delete(id);
        this.cellZones.delete(b.cellId);
        this.rebuildZonePaintMeshes();
        return true;
      }
    }
    for (let i = 0; i < this.busStops.length; i++) {
      const st = this.busStops[i];
      if (Math.hypot(st.x - wx, st.z - wz) < 3.5) {
        this.stopsGroup.remove(st.mesh);
        this.busStops.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  getBuildingsByZone(zone: Exclude<ZoneType, 'none'>): CityBuilding[] {
    return [...this.buildings.values()].filter((b) => b.zone === zone);
  }
}
