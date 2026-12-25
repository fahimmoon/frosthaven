import * as THREE from 'three';
import {
  evalCubicBezier,
  evalCubicBezierTangent,
  ROAD_SPECS,
  RoadNetwork,
  RoadSegment
} from './RoadNetwork';
import { WorldGrid } from '../world/WorldGrid';

interface RouteLeg {
  segmentId: number;
  fromNodeId: number;
  toNodeId: number;
}

interface TrafficVehicle {
  id: number;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  route: RouteLeg[];
  legIdx: number;
  distAlong: number; // meters along current segment (0 .. seg.length)
  laneChoice: number; // 0 = inner lane, 1 = outer lane (switched only at nodes!)
  speed: number;
  maxSpeedMult: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/**
 * Cities: Skylines Lane-Graph A* Traffic Engine:
 * - Computes shortest travel-time routes via A* (Highways 100 km/h > Arterials 60 > Local 40)
 * - Drives strictly along parallel cubic Bezier Right-Hand Lane tracks (ground & bridges!)
 * - Switches lanes only at RoadNodes, obeys Red/Green Traffic Lights, and maintains safe following distance!
 */
export class TrafficManager {
  readonly group = new THREE.Group();
  private readonly vehicles: TrafficVehicle[] = [];
  private readonly network: RoadNetwork;
  private readonly world: WorldGrid;
  private nextId = 1;
  private lastNetVersion = -1;

  private readonly palette = [0xd64545, 0x2d6cb5, 0xf2be38, 0xe8eef5, 0x3b8a64, 0x6b7685, 0xd97d32, 0x5c4b8a];
  private readonly glassMat = new THREE.MeshStandardMaterial({ color: 0x162436, roughness: 0.14, metalness: 0.72 });
  private readonly tireMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.85 });
  private readonly headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c8, emissiveIntensity: 2.0 });
  private readonly tailMat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xd91c1c, emissiveIntensity: 1.8 });

  constructor(network: RoadNetwork, world: WorldGrid) {
    this.network = network;
    this.world = world;
  }

  getActiveVehicleCount(): number {
    return this.vehicles.length;
  }

  private buildCarMesh(idx: number): { group: THREE.Group; wheels: THREE.Object3D[] } {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: this.palette[idx % this.palette.length],
      roughness: 0.28,
      metalness: 0.45
    });
    const isVan = idx % 4 === 3;
    const len = isVan ? 2.15 : 1.85;
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, isVan ? 0.62 : 0.38, len),
      bodyMat
    );
    chassis.position.y = isVan ? 0.48 : 0.34;
    chassis.castShadow = true;
    g.add(chassis);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.32, isVan ? 0.75 : 0.96),
      this.glassMat
    );
    cabin.position.set(0, isVan ? 0.82 : 0.64, isVan ? 0.48 : -0.06);
    g.add(cabin);

    for (const hx of [-0.3, 0.3]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.04), this.headMat);
      hl.position.set(hx, 0.38, len * 0.5 + 0.01);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.04), this.tailMat);
      tl.position.set(hx, 0.38, -len * 0.5 - 0.01);
      g.add(tl);
    }

    const wheels: THREE.Object3D[] = [];
    for (const wx of [-0.46, 0.46]) {
      for (const wz of [-0.56, 0.56]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.13, 10), this.tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.18, wz);
        g.add(w);
        wheels.push(w);
      }
    }
    return { group: g, wheels };
  }

  private pickRandomRoute(fromNodeId?: number): RouteLeg[] | null {
    const nodeIds = [...this.network.nodes.keys()].filter(
      (id) => (this.network.nodes.get(id)?.connectedSegments.length ?? 0) > 0
    );
    if (nodeIds.length < 2) return null;

    const startId =
      fromNodeId !== undefined && this.network.nodes.has(fromNodeId)
        ? fromNodeId
        : nodeIds[Math.floor(Math.random() * nodeIds.length)];

    for (let attempt = 0; attempt < 8; attempt++) {
      const endId = nodeIds[Math.floor(Math.random() * nodeIds.length)];
      if (endId === startId) continue;
      const route = this.network.findRoute(startId, endId);
      if (route && route.length > 0) return route;
    }
    return null;
  }

  private spawnVehicle(): void {
    const route = this.pickRandomRoute();
    if (!route) return;
    const id = this.nextId++;
    const { group, wheels } = this.buildCarMesh(id);
    this.group.add(group);
    this.vehicles.push({
      id,
      group,
      wheels,
      route,
      legIdx: 0,
      distAlong: Math.random() * 2.0,
      laneChoice: id % 2,
      speed: 2.0,
      maxSpeedMult: 0.88 + (id % 5) * 0.06,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0
    });
  }

  private getLaneOffset(seg: RoadSegment, forward: boolean, laneChoice: number): number {
    const dir = forward ? 1 : -1;
    const matching = seg.lanes.filter((l) => l.kind === 'car' && l.direction === dir);
    if (matching.length === 0) return forward ? 1.0 : -1.0;
    const picked = matching[laneChoice % matching.length];
    return picked.offset;
  }

  update(dt: number): void {
    if (this.network.version !== this.lastNetVersion) {
      this.lastNetVersion = this.network.version;
      // Target traffic volume scales cleanly with the road network (up to 24 vehicles!)
      const segCount = this.network.segments.size;
      const targetCount = segCount === 0 ? 0 : Math.min(24, Math.max(3, segCount * 2));
      while (this.vehicles.length < targetCount) {
        this.spawnVehicle();
        if (this.vehicles.length === 0) break;
      }
    }

    for (const v of this.vehicles) {
      const leg = v.route[v.legIdx];
      const seg = leg ? this.network.segments.get(leg.segmentId) : undefined;
      if (!leg || !seg) {
        const nextRoute = this.pickRandomRoute();
        if (nextRoute) {
          v.route = nextRoute;
          v.legIdx = 0;
          v.distAlong = 0;
          v.laneChoice = Math.floor(Math.random() * 2);
        }
        continue;
      }

      const forward = seg.startNodeId === leg.fromNodeId;
      const spec = ROAD_SPECS[seg.type];
      const laneSpeed = spec.speedKmh * 0.14 * v.maxSpeedMult;
      const stopLineDist = Math.max(1.0, seg.length - (spec.asphaltHalfWidth + 2.4));

      // 1. Check Red/Green Traffic Light at upcoming junction node!
      let targetSpeed = laneSpeed;
      const distToStop = stopLineDist - v.distAlong;
      if (distToStop > 0 && distToStop < 6.5) {
        if (!this.network.isApproachGreen(leg.toNodeId, seg.id)) {
          targetSpeed = distToStop < 1.2 ? 0 : laneSpeed * (distToStop / 6.5) * 0.45;
        }
      }

      // 2. Check safe following distance behind any vehicle ahead in the same segment & lane!
      for (const other of this.vehicles) {
        if (other.id === v.id) continue;
        const oLeg = other.route[other.legIdx];
        if (!oLeg || oLeg.segmentId !== leg.segmentId || oLeg.fromNodeId !== leg.fromNodeId) continue;
        if (other.laneChoice % spec.laneCountPerSide !== v.laneChoice % spec.laneCountPerSide) continue;
        const gap = other.distAlong - v.distAlong;
        if (gap > 0 && gap < 4.8) {
          targetSpeed = Math.min(targetSpeed, gap < 2.6 ? 0 : other.speed * 0.8);
        }
      }

      // Smooth acceleration / braking
      const accel = targetSpeed < v.speed ? 12.0 : 5.5;
      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * accel);
      if (v.speed < 0.05 && targetSpeed === 0) v.speed = 0;

      const step = v.speed * dt;
      v.distAlong += step;

      // 3. Transition smoothly at RoadNode (Node-based lane switching!)
      if (v.distAlong >= seg.length) {
        v.distAlong -= seg.length;
        v.legIdx += 1;
        v.laneChoice = Math.floor(Math.random() * 2); // Node-based lane switch!
        if (v.legIdx >= v.route.length) {
          const nextRoute = this.pickRandomRoute(leg.toNodeId);
          if (nextRoute) {
            v.route = nextRoute;
            v.legIdx = 0;
            v.distAlong = 0;
          } else {
            v.legIdx = 0;
            v.distAlong = 0;
          }
        }
      }

      // 4. Evaluate exact 3D world pose along the cubic Bezier parallel lane track!
      const activeLeg = v.route[v.legIdx];
      const activeSeg = activeLeg ? this.network.segments.get(activeLeg.segmentId) : null;
      if (!activeSeg) continue;
      const actFwd = activeSeg.startNodeId === activeLeg.fromNodeId;
      const tRaw = Math.max(0, Math.min(1, v.distAlong / Math.max(0.5, activeSeg.length)));
      const t = actFwd ? tRaw : 1 - tRaw;

      const p = evalCubicBezier(activeSeg.p0, activeSeg.p1, activeSeg.p2, activeSeg.p3, t);
      const tan = evalCubicBezierTangent(activeSeg.p0, activeSeg.p1, activeSeg.p2, activeSeg.p3, t);
      const tl = Math.hypot(tan.x, tan.z) || 1;
      const ux = tan.x / tl;
      const uz = tan.z / tl;
      const rx = -uz;
      const rz = ux;

      const latOffset = this.getLaneOffset(activeSeg, actFwd, v.laneChoice);
      v.x = p.x + rx * latOffset;
      v.z = p.z + rz * latOffset;
      v.y = activeSeg.isBridge
        ? p.y + 0.14
        : this.world.sampleAtWorld(v.x, v.z).height + 0.14;

      const travelX = actFwd ? ux : -ux;
      const travelZ = actFwd ? uz : -uz;
      const desiredYaw = Math.atan2(travelX, travelZ);
      let diff = desiredYaw - v.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      v.yaw += diff * Math.min(1, dt * 11.0);

      v.group.position.set(v.x, v.y, v.z);
      v.group.rotation.y = v.yaw;
      for (const w of v.wheels) {
        w.rotation.x += step / 0.18;
      }
    }
  }
}
