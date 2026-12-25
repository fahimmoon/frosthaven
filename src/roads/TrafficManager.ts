import * as THREE from 'three';
import {
  evalCubicBezier,
  evalCubicBezierTangent,
  ROAD_ASPHALT_Y_OFFSET,
  ROAD_SPECS,
  RoadNetwork,
  RoadSegment,
  sampleRoadSurfaceY
} from './RoadNetwork';
import { WorldGrid } from '../world/WorldGrid';
import { BusStop, ZoneBuildingManager } from '../city/ZoneBuildingManager';
import { CommuterCarRequest } from '../agents/CitizenSystem';

export type VehicleKind = 'commuter' | 'bus' | 'cargo' | 'police' | 'ambient';

interface RouteLeg {
  segmentId: number;
  fromNodeId: number;
  toNodeId: number;
}

interface TrafficVehicle {
  id: number;
  kind: VehicleKind;
  citizenId: number | null;
  onArrive?: () => void;
  busStopIdx: number;
  busDwellTimer: number;
  stuckTimer: number; // CS1 gridlock safety timeout -> despawn & teleport on > 12s!

  group: THREE.Group;
  wheels: THREE.Object3D[];
  route: RouteLeg[];
  legIdx: number;
  distAlong: number;
  laneChoice: number;
  speed: number;
  maxSpeedMult: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/**
 * Cities: Skylines / CS2 Kinematic Curve-Following Traffic Engine:
 * - Personal Commuter Cars (owned by real CitizenAgents, despawn into destination parking!)
 * - City Transit Buses (multimodal loops boarding/alighting waiting pedestrian queues at Bus Stops!)
 * - Service & Cargo Agents (Cargo Trucks between Industrial/Commercial + Police Cruisers!)
 * - Jaywalker braking, Red/Green Traffic Light compliance, Car-Following gaps, & Gridlock Despawn safety!
 */
export class TrafficManager {
  readonly group = new THREE.Group();
  private readonly vehicles: TrafficVehicle[] = [];
  private readonly network: RoadNetwork;
  private readonly world: WorldGrid;
  private readonly zones: ZoneBuildingManager;
  private nextId = 1;
  private lastNetVersion = -1;
  private serviceDispatchAccum = 0;

  private readonly palette = [0xd64545, 0x2d6cb5, 0xf2be38, 0xe8eef5, 0x3b8a64, 0x6b7685, 0xd97d32, 0x5c4b8a];
  private readonly glassMat = new THREE.MeshStandardMaterial({ color: 0x162436, roughness: 0.14, metalness: 0.72 });
  private readonly tireMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.85 });
  private readonly headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c8, emissiveIntensity: 2.0 });
  private readonly tailMat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xd91c1c, emissiveIntensity: 1.8 });
  private readonly busTealMat = new THREE.MeshStandardMaterial({ color: 0x1eb8a6, roughness: 0.32, metalness: 0.35 });
  private readonly cargoAmberMat = new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.45, metalness: 0.25 });
  private readonly policeNavyMat = new THREE.MeshStandardMaterial({ color: 0x182a44, roughness: 0.3, metalness: 0.5 });
  private readonly redLedMat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff1e1e, emissiveIntensity: 2.6 });
  private readonly blueLedMat = new THREE.MeshStandardMaterial({ color: 0x3b9eff, emissive: 0x1e78ff, emissiveIntensity: 2.6 });

  constructor(network: RoadNetwork, world: WorldGrid, zones: ZoneBuildingManager) {
    this.network = network;
    this.world = world;
    this.zones = zones;
  }

  getActiveVehicleCount(): number {
    return this.vehicles.length;
  }

  getBusCount(): number {
    return this.vehicles.filter((v) => v.kind === 'bus').length;
  }

  private buildVehicleMesh(idx: number, kind: VehicleKind): { group: THREE.Group; wheels: THREE.Object3D[] } {
    const g = new THREE.Group();
    const isBus = kind === 'bus';
    const isCargo = kind === 'cargo';
    const isPolice = kind === 'police';
    const len = isBus ? 3.85 : isCargo ? 3.1 : 1.9;
    const width = isBus ? 1.05 : isCargo ? 1.02 : 0.92;

    const bodyMat = isBus
      ? this.busTealMat
      : isCargo
      ? this.cargoAmberMat
      : isPolice
      ? this.policeNavyMat
      : new THREE.MeshStandardMaterial({
          color: this.palette[idx % this.palette.length],
          roughness: 0.28,
          metalness: 0.45
        });

    if (isBus) {
      const busBody = new THREE.Mesh(new THREE.BoxGeometry(width, 0.95, len), bodyMat);
      busBody.position.y = 0.68;
      busBody.castShadow = true;
      g.add(busBody);
      const busWin = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.36, len * 0.88), this.glassMat);
      busWin.position.y = 0.86;
      g.add(busWin);
    } else if (isCargo) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.72, 0.95), bodyMat);
      cab.position.set(0, 0.56, len * 0.5 - 0.5);
      cab.castShadow = true;
      g.add(cab);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(width, 0.96, len - 1.05),
        new THREE.MeshStandardMaterial({ color: 0xe6edf4, roughness: 0.5 })
      );
      box.position.set(0, 0.7, -0.5);
      box.castShadow = true;
      g.add(box);
    } else {
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, 0.38, len), bodyMat);
      chassis.position.y = 0.34;
      chassis.castShadow = true;
      g.add(chassis);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.32, 0.96), this.glassMat);
      cabin.position.set(0, 0.64, -0.06);
      g.add(cabin);
      if (isPolice) {
        const barR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.14), this.redLedMat);
        barR.position.set(-0.14, 0.85, 0);
        g.add(barR);
        const barB = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.14), this.blueLedMat);
        barB.position.set(0.14, 0.85, 0);
        g.add(barB);
      }
    }

    for (const hx of [-width * 0.34, width * 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.04), this.headMat);
      hl.position.set(hx, 0.38, len * 0.5 + 0.01);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.04), this.tailMat);
      tl.position.set(hx, 0.38, -len * 0.5 - 0.01);
      g.add(tl);
    }

    const wheels: THREE.Object3D[] = [];
    const wzOff = len * 0.32;
    for (const wx of [-width * 0.5, width * 0.5]) {
      for (const wz of [-wzOff, wzOff]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.13, 10), this.tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.18, wz);
        g.add(w);
        wheels.push(w);
      }
    }
    return { group: g, wheels };
  }

  private removeVehicleAt(index: number): void {
    const v = this.vehicles[index];
    this.group.remove(v.group);
    this.vehicles.splice(index, 1);
  }

  /**
   * Spawns a Personal Commuter Car for a real CitizenAgent (Despawns on arrival!).
   */
  spawnCommuterCar(req: CommuterCarRequest): boolean {
    if (this.vehicles.length >= 42) return false;
    const route = this.network.findRoute(req.fromNodeId, req.toNodeId);
    if (!route || route.length === 0) return false;
    const id = this.nextId++;
    const { group, wheels } = this.buildVehicleMesh(id, 'commuter');
    this.group.add(group);
    this.vehicles.push({
      id,
      kind: 'commuter',
      citizenId: req.citizenId,
      onArrive: req.onArrive,
      busStopIdx: 0,
      busDwellTimer: 0,
      stuckTimer: 0,
      group,
      wheels,
      route,
      legIdx: 0,
      distAlong: 0.4,
      laneChoice: id % 2,
      speed: 2.2,
      maxSpeedMult: 0.92 + (id % 4) * 0.05,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0
    });
    return true;
  }

  private spawnBusForLine(): void {
    const stops = this.zones.busStops;
    if (stops.length < 2) return;
    const route = this.network.findRoute(stops[0].nodeId, stops[1].nodeId);
    if (!route || route.length === 0) return;
    const id = this.nextId++;
    const { group, wheels } = this.buildVehicleMesh(id, 'bus');
    this.group.add(group);
    this.vehicles.push({
      id,
      kind: 'bus',
      citizenId: null,
      busStopIdx: 1,
      busDwellTimer: 0,
      stuckTimer: 0,
      group,
      wheels,
      route,
      legIdx: 0,
      distAlong: 0.4,
      laneChoice: 1, // Buses prefer outer curb lane!
      speed: 2.0,
      maxSpeedMult: 0.78,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0
    });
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

  private spawnAmbientOrService(kind: 'ambient' | 'cargo' | 'police', route?: RouteLeg[] | null): void {
    const r = route ?? this.pickRandomRoute();
    if (!r || r.length === 0) return;
    const id = this.nextId++;
    const { group, wheels } = this.buildVehicleMesh(id, kind);
    this.group.add(group);
    this.vehicles.push({
      id,
      kind,
      citizenId: null,
      busStopIdx: 0,
      busDwellTimer: 0,
      stuckTimer: 0,
      group,
      wheels,
      route: r,
      legIdx: 0,
      distAlong: 0.4,
      laneChoice: id % 2,
      speed: 2.0,
      maxSpeedMult: kind === 'police' ? 1.15 : kind === 'cargo' ? 0.76 : 0.9,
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
    return matching[laneChoice % matching.length].offset;
  }

  update(
    dt: number,
    jaywalkers: Array<{ x: number; z: number; segmentId: number }>,
    onBusAtStop: (busId: number, stopId: number) => void
  ): void {
    // 1. Ensure City Transit Buses exist whenever >= 2 Bus Stops are placed!
    const desiredBuses = this.zones.busStops.length >= 2 ? Math.min(3, Math.ceil(this.zones.busStops.length / 2)) : 0;
    if (this.getBusCount() < desiredBuses) {
      this.spawnBusForLine();
    }

    // 2. Dispatch Service & Cargo Agents (Cargo trucks Industrial->Commercial + Police Patrol)
    this.serviceDispatchAccum += dt;
    if (this.serviceDispatchAccum > 5.5 && this.vehicles.length < 36) {
      this.serviceDispatchAccum = 0;
      const inds = this.zones.getBuildingsByZone('industrial');
      const coms = this.zones.getBuildingsByZone('commercial');
      if (inds.length > 0 && coms.length > 0) {
        const from = inds[Math.floor(Math.random() * inds.length)];
        const to = coms[Math.floor(Math.random() * coms.length)];
        const r = this.network.findRoute(from.nodeId, to.nodeId);
        if (r && r.length > 0) this.spawnAmbientOrService('cargo', r);
      }
      if (this.network.segments.size >= 3 && this.vehicles.filter((v) => v.kind === 'police').length < 2) {
        this.spawnAmbientOrService('police');
      }
    }

    // 3. Keep light ambient highway/valley traffic flowing on newly built roads
    if (this.network.version !== this.lastNetVersion) {
      this.lastNetVersion = this.network.version;
      const ambientCount = this.vehicles.filter((v) => v.kind === 'ambient').length;
      const targetAmbient = Math.min(8, this.network.segments.size);
      for (let k = ambientCount; k < targetAmbient; k++) {
        this.spawnAmbientOrService('ambient');
      }
    }

    // 4. Advance all kinematic curve-following vehicles!
    for (let vi = this.vehicles.length - 1; vi >= 0; vi--) {
      const v = this.vehicles[vi];

      // Bus dwelling at Bus Stop to board/alight passengers!
      if (v.busDwellTimer > 0) {
        v.busDwellTimer -= dt;
        continue;
      }

      const leg = v.route[v.legIdx];
      const seg = leg ? this.network.segments.get(leg.segmentId) : undefined;
      if (!leg || !seg) {
        if (v.kind === 'commuter' || v.kind === 'cargo') {
          v.onArrive?.();
          this.removeVehicleAt(vi);
        } else {
          const nextRoute = this.pickRandomRoute();
          if (nextRoute) {
            v.route = nextRoute;
            v.legIdx = 0;
            v.distAlong = 0;
          }
        }
        continue;
      }

      const spec = ROAD_SPECS[seg.type];
      const laneSpeed = spec.speedKmh * 0.14 * v.maxSpeedMult;
      const stopLineDist = Math.max(1.0, seg.length - (spec.asphaltHalfWidth + 2.5));

      let targetSpeed = laneSpeed;

      // A. Red/Green Traffic Light check
      const distToStop = stopLineDist - v.distAlong;
      if (distToStop > 0 && distToStop < 6.5) {
        if (!this.network.isApproachGreen(leg.toNodeId, seg.id)) {
          targetSpeed = distToStop < 1.2 ? 0 : laneSpeed * (distToStop / 6.5) * 0.45;
        }
      }

      // B. Car-Following gap check (same segment & lane ahead — strict non-overlapping bumper safety!)
      for (const other of this.vehicles) {
        if (other.id === v.id) continue;
        const oLeg = other.route[other.legIdx];
        if (!oLeg || oLeg.segmentId !== leg.segmentId || oLeg.fromNodeId !== leg.fromNodeId) continue;
        if (other.laneChoice % spec.laneCountPerSide !== v.laneChoice % spec.laneCountPerSide) continue;
        const gap = other.distAlong - v.distAlong;
        const safeGap = v.kind === 'bus' ? 7.2 : 5.8;
        if (gap > 0 && gap < safeGap) {
          if (gap < 3.4) {
            targetSpeed = 0;
            v.speed = 0;
          } else {
            targetSpeed = Math.min(targetSpeed, other.speed * 0.75);
          }
        }
      }

      // C. CS2 Jaywalker braking check!
      for (const jw of jaywalkers) {
        if (jw.segmentId === seg.id && Math.hypot(jw.x - v.x, jw.z - v.z) < 4.5) {
          targetSpeed = 0;
        }
      }

      const accel = targetSpeed < v.speed ? 13.0 : 5.5;
      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * accel);
      if (v.speed < 0.05 && targetSpeed === 0) v.speed = 0;

      // D. CS1 Gridlock Despawn Safety Timeout (never freeze the city!)
      if (v.speed < 0.12) {
        v.stuckTimer += dt;
        if (v.stuckTimer > 12.0 && v.kind !== 'bus') {
          v.onArrive?.();
          this.removeVehicleAt(vi);
          continue;
        }
      } else {
        v.stuckTimer = 0;
      }

      const step = v.speed * dt;
      v.distAlong += step;

      // E. Node Transition & Arrival / Despawn!
      if (v.distAlong >= seg.length) {
        v.distAlong -= seg.length;
        v.legIdx += 1;
        v.laneChoice = v.kind === 'bus' ? 1 : Math.floor(Math.random() * 2);

        if (v.legIdx >= v.route.length) {
          if (v.kind === 'commuter' || v.kind === 'cargo') {
            v.onArrive?.();
            this.removeVehicleAt(vi);
            continue;
          }
          if (v.kind === 'bus' && this.zones.busStops.length >= 2) {
            const stops: BusStop[] = this.zones.busStops;
            const arrivedStop = stops[v.busStopIdx % stops.length];
            if (arrivedStop) {
              onBusAtStop(v.id, arrivedStop.id);
              v.busDwellTimer = 1.6;
            }
            const nextStopIdx = (v.busStopIdx + 1) % stops.length;
            const nextStop = stops[nextStopIdx];
            const nextRoute = this.network.findRoute(leg.toNodeId, nextStop.nodeId);
            if (nextRoute && nextRoute.length > 0) {
              v.busStopIdx = nextStopIdx;
              v.route = nextRoute;
              v.legIdx = 0;
              v.distAlong = 0;
            } else {
              v.legIdx = 0;
              v.distAlong = 0;
            }
            continue;
          }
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

      // F. Evaluate exact 3D pose along cubic Bezier parallel lane curve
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
      v.y = sampleRoadSurfaceY(this.world, activeSeg, t, v.x, v.z, ROAD_ASPHALT_Y_OFFSET);

      const desiredYaw = Math.atan2(actFwd ? ux : -ux, actFwd ? uz : -uz);
      let diff = desiredYaw - v.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      v.yaw += diff * Math.min(1, dt * 11.0);

      v.group.position.set(v.x, v.y, v.z);
      v.group.rotation.y = v.yaw;
      for (const w of v.wheels) w.rotation.x += step / 0.18;
    }
  }
}
