import * as THREE from 'three';
import {
  evalCubicBezier,
  evalCubicBezierTangent,
  ROAD_SIDEWALK_Y_OFFSET,
  ROAD_SPECS,
  RoadNetwork,
  sampleRoadSurfaceY
} from '../roads/RoadNetwork';
import { WorldGrid } from '../world/WorldGrid';
import { BusStop, CityBuilding, ZoneBuildingManager } from '../city/ZoneBuildingManager';

export type CitizenEducation = 'Uneducated' | 'High School' | 'University';
export type TransportMode = 'walk' | 'bus' | 'car';
export type CitizenActivityState =
  | 'at_home'
  | 'walking_to_dest'
  | 'walking_to_bus'
  | 'waiting_bus'
  | 'riding_bus'
  | 'driving_car'
  | 'at_work'
  | 'shopping';

export interface WalkLeg {
  segmentId: number;
  fromNodeId: number;
  toNodeId: number;
}

export interface CitizenAgent {
  id: number;
  name: string;
  age: number;
  education: CitizenEducation;
  wealth: number;
  impatience: number; // >0.78 occasionally jaywalks at red lights (CS2 behavior!)
  health: number;
  happiness: number;

  homeBuildingId: number;
  workBuildingId: number | null;
  targetBuildingId: number | null;
  tripPurpose: 'work' | 'shop' | 'home';
  mode: TransportMode;
  state: CitizenActivityState;

  // Multimodal bus chaining targets
  boardStopId: number | null;
  alightStopId: number | null;
  ridingBusId: number | null;

  // Sidewalk Bezier curve follower state
  walkRoute: WalkLeg[];
  legIdx: number;
  distAlong: number;
  lateralSpread: number; // random pavement spread so crowds don't march in 1 line
  sideSign: -1 | 1;
  walkSpeed: number;
  walkPhase: number;
  isJaywalking: boolean;
  waitTimer: number;

  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
}

const FIRST_NAMES = [
  'Amina', 'Bilal', 'Sana', 'Tariq', 'Zara', 'Hamza', 'Hina', 'Usman',
  'Nadia', 'Faisal', 'Maryam', 'Kamran', 'Ayesha', 'Salman', 'Farah', 'Danish'
];
const LAST_NAMES = [
  'Khan', 'Gilani', 'Shah', 'Baig', 'Abbasi', 'Qureshi', 'Malik', 'Mirza',
  'Raza', 'Siddiqui', 'Javed', 'Afridi', 'Yousafzai', 'Hussain'
];

export interface CommuterCarRequest {
  citizenId: number;
  fromNodeId: number;
  toNodeId: number;
  onArrive: () => void;
}

/**
 * Cities: Skylines / CS2 Citizen Agent Engine:
 *   Decide -> Pick Mode (4-cost: Time, Comfort, Money, Behavior) -> Pathfind -> Follow Curve -> Despawn!
 * - Pedestrians walk strictly along sidewalk cubic Bezier lanes with lateral crowd spread
 * - Obeys crosswalk signals (with CS2 impatient jaywalking that makes cars brake!)
 * - Supports full Multimodal Bus Chaining (Walk -> Wait at Stop -> Board Bus -> Alight -> Walk!)
 */
export class CitizenSystem {
  readonly group = new THREE.Group();
  readonly citizens = new Map<number, CitizenAgent>();

  private readonly roadNet: RoadNetwork;
  private readonly world: WorldGrid;
  private readonly zones: ZoneBuildingManager;
  private nextCitizenId = 1;

  private readonly shirtPalette = [0x3b82f6, 0xe11d48, 0x10b981, 0xf59e0b, 0x8b5cf6, 0x06b6d4, 0xec4899];
  private readonly skinMat = new THREE.MeshStandardMaterial({ color: 0xdfb294, roughness: 0.78 });
  private readonly pantsMat = new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.88 });

  constructor(roadNet: RoadNetwork, world: WorldGrid, zones: ZoneBuildingManager) {
    this.roadNet = roadNet;
    this.world = world;
    this.zones = zones;
  }

  getTotalPopulation(): number {
    return this.citizens.size;
  }

  getActivePedestrianCount(): number {
    let n = 0;
    for (const c of this.citizens.values()) {
      if (c.mesh.visible) n++;
    }
    return n;
  }

  getJaywalkers(): Array<{ x: number; z: number; segmentId: number }> {
    const out: Array<{ x: number; z: number; segmentId: number }> = [];
    for (const c of this.citizens.values()) {
      if (c.isJaywalking && c.mesh.visible) {
        const leg = c.walkRoute[c.legIdx];
        if (leg) out.push({ x: c.x, z: c.z, segmentId: leg.segmentId });
      }
    }
    return out;
  }

  /**
   * Moves new citizen households into newly grown Residential buildings!
   */
  onNewBuildings(buildings: CityBuilding[]): void {
    const workplaces = [
      ...this.zones.getBuildingsByZone('commercial'),
      ...this.zones.getBuildingsByZone('industrial')
    ];

    for (const b of buildings) {
      if (b.zone === 'residential') {
        const count = Math.min(3, b.capacity);
        for (let k = 0; k < count; k++) {
          this.spawnCitizenForHome(b, workplaces);
        }
      } else {
        // Assign unemployed citizens to newly opened shops/factories!
        for (const c of this.citizens.values()) {
          if (c.workBuildingId === null) {
            c.workBuildingId = b.id;
          }
        }
      }
    }
  }

  private spawnCitizenForHome(home: CityBuilding, workplaces: CityBuilding[]): void {
    const id = this.nextCitizenId++;
    const name = `${FIRST_NAMES[id % FIRST_NAMES.length]} ${LAST_NAMES[(id * 3) % LAST_NAMES.length]}`;
    const eduPool: CitizenEducation[] = ['Uneducated', 'High School', 'University'];
    const education = eduPool[id % 3];
    const work = workplaces.length > 0 ? workplaces[id % workplaces.length] : null;

    const g = new THREE.Group();
    const shirtMat = new THREE.MeshStandardMaterial({
      color: this.shirtPalette[id % this.shirtPalette.length],
      roughness: 0.8
    });
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.42, 6), this.pantsMat);
    legs.position.y = 0.21;
    g.add(legs);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.46, 7), shirtMat);
    torso.position.y = 0.64;
    torso.castShadow = true;
    g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), this.skinMat);
    head.position.y = 1.02;
    head.castShadow = true;
    g.add(head);

    g.visible = false;
    g.userData = { citizenId: id };
    g.traverse((ch) => {
      ch.userData = { citizenId: id };
    });
    this.group.add(g);

    const agent: CitizenAgent = {
      id,
      name,
      age: 19 + ((id * 7) % 44),
      education,
      wealth: 180 + ((id * 53) % 850),
      impatience: ((id * 37) % 100) / 100,
      health: 86 + (id % 14),
      happiness: 78 + (id % 20),
      homeBuildingId: home.id,
      workBuildingId: work ? work.id : null,
      targetBuildingId: null,
      tripPurpose: 'work',
      mode: 'walk',
      state: 'at_home',
      boardStopId: null,
      alightStopId: null,
      ridingBusId: null,
      walkRoute: [],
      legIdx: 0,
      distAlong: 0,
      lateralSpread: (((id * 19) % 100) / 100 - 0.5) * 0.72,
      sideSign: id % 2 === 0 ? 1 : -1,
      walkSpeed: 1.85 + (id % 4) * 0.18,
      walkPhase: id * 1.3,
      isJaywalking: false,
      waitTimer: 1.5 + (id % 7) * 1.1,
      x: home.x,
      y: home.y,
      z: home.z,
      mesh: g
    };
    this.citizens.set(id, agent);
  }

  /**
   * CS2 4-Cost Transport Mode Choice (Time, Comfort, Money, Behavior):
   * Chooses between Walking, Multimodal Bus Transit, or Personal Car!
   */
  private pickTransportMode(
    c: CitizenAgent,
    fromBldg: CityBuilding,
    toBldg: CityBuilding
  ): { mode: TransportMode; boardStop: BusStop | null; alightStop: BusStop | null } {
    const dist = Math.hypot(toBldg.x - fromBldg.x, toBldg.z - fromBldg.z);

    // Check if Multimodal Bus Transit is available near both origin and destination!
    let boardStop: BusStop | null = null;
    let alightStop: BusStop | null = null;
    if (this.zones.busStops.length >= 2) {
      let bestStartD = 32.0;
      let bestEndD = 32.0;
      for (const st of this.zones.busStops) {
        const ds = Math.hypot(st.x - fromBldg.x, st.z - fromBldg.z);
        if (ds < bestStartD) {
          bestStartD = ds;
          boardStop = st;
        }
        const de = Math.hypot(st.x - toBldg.x, st.z - toBldg.z);
        if (de < bestEndD) {
          bestEndD = de;
          alightStop = st;
        }
      }
      if (boardStop && alightStop && boardStop.id === alightStop.id) {
        boardStop = null;
        alightStop = null;
      }
    }

    // Evaluate CS2 4-cost utility (lower score wins!)
    const walkCost = dist / 1.9 + (dist > 45 ? 35 : 0); // Free ($0), low comfort on long distances
    const carCost = dist / 7.5 + (c.wealth < 320 ? 28 : 8) + 6; // Fast, costs fuel + parking
    const busCost =
      boardStop && alightStop
        ? dist / 5.2 + 8 // Cheap ticket, good comfort, small wait time
        : Infinity;

    if (busCost <= carCost && busCost <= walkCost) {
      return { mode: 'bus', boardStop, alightStop };
    }
    if (carCost < walkCost && dist > 26) {
      return { mode: 'car', boardStop: null, alightStop: null };
    }
    return { mode: 'walk', boardStop: null, alightStop: null };
  }

  /**
   * Called by TrafficManager when a City Bus arrives at `stopId`:
   * - Alights passengers whose `alightStopId === stopId` (respawning their 3D mesh on the sidewalk!)
   * - Boards waiting passengers in `stop.waitingCitizenIds` (hiding their 3D mesh while riding!)
   */
  handleBusAtStop(busId: number, stopId: number): void {
    const stop = this.zones.busStops.find((s) => s.id === stopId);
    if (!stop) return;

    // 1. Alight riding passengers arriving at this stop
    for (const c of this.citizens.values()) {
      if (c.state === 'riding_bus' && c.ridingBusId === busId && c.alightStopId === stopId) {
        c.ridingBusId = null;
        const dest = c.targetBuildingId ? this.zones.buildings.get(c.targetBuildingId) : null;
        const route = dest ? this.roadNet.findRoute(stop.nodeId, dest.nodeId) : null;
        c.x = stop.x;
        c.y = stop.y;
        c.z = stop.z;
        if (route && route.length > 0) {
          c.walkRoute = route;
          c.legIdx = 0;
          c.distAlong = 0;
          c.state = 'walking_to_dest';
          c.mesh.visible = true;
        } else {
          this.completeTripArrival(c);
        }
      }
    }

    // 2. Board waiting queue at this bus stop
    const remaining: number[] = [];
    for (const cid of stop.waitingCitizenIds) {
      const c = this.citizens.get(cid);
      if (c && c.state === 'waiting_bus') {
        c.state = 'riding_bus';
        c.ridingBusId = busId;
        c.mesh.visible = false; // Hide pedestrian mesh while riding bus (CS1/CS2 optimization!)
        c.wealth = Math.max(0, c.wealth - 3); // Bus fare!
      } else if (c && c.state === 'waiting_bus') {
        remaining.push(cid);
      }
    }
    stop.waitingCitizenIds = remaining;
  }

  private completeTripArrival(c: CitizenAgent): void {
    c.mesh.visible = false;
    c.isJaywalking = false;
    c.walkRoute = [];
    c.boardStopId = null;
    c.alightStopId = null;
    c.ridingBusId = null;

    if (c.tripPurpose === 'work') {
      c.state = 'at_work';
      c.wealth += 45;
      c.waitTimer = 10 + Math.random() * 6;
    } else if (c.tripPurpose === 'shop') {
      c.state = 'shopping';
      c.wealth = Math.max(0, c.wealth - 18);
      c.happiness = Math.min(100, c.happiness + 6);
      c.waitTimer = 6 + Math.random() * 4;
    } else {
      c.state = 'at_home';
      c.health = Math.min(100, c.health + 4);
      c.waitTimer = 8 + Math.random() * 5;
    }
  }

  /**
   * Runs the Decide -> Pick Mode -> Pathfind -> Follow Curve -> Despawn loop for all citizens!
   */
  update(
    dt: number,
    elapsed: number,
    timeOfDay: number,
    requestCommuterCar: (req: CommuterCarRequest) => boolean
  ): void {
    const shops = this.zones.getBuildingsByZone('commercial');

    for (const c of this.citizens.values()) {
      // --- 1. DECIDE: Stationary inside Home / Workplace / Shop ---
      if (c.state === 'at_home' || c.state === 'at_work' || c.state === 'shopping') {
        c.mesh.visible = false;
        c.waitTimer -= dt;
        if (c.waitTimer > 0) continue;

        const home = this.zones.buildings.get(c.homeBuildingId);
        if (!home) continue;

        let origin: CityBuilding = home;
        let dest: CityBuilding | null = null;
        let purpose: 'work' | 'shop' | 'home' = 'home';

        if (c.state === 'at_home') {
          const isDay = timeOfDay >= 6.5 && timeOfDay < 18.5;
          const work = c.workBuildingId ? this.zones.buildings.get(c.workBuildingId) : null;
          if (isDay && work) {
            dest = work;
            purpose = 'work';
          } else if (shops.length > 0) {
            dest = shops[Math.floor(Math.random() * shops.length)];
            purpose = 'shop';
          }
        } else if (c.state === 'at_work') {
          origin = (c.workBuildingId ? this.zones.buildings.get(c.workBuildingId) : null) ?? home;
          if (shops.length > 0 && Math.random() < 0.45) {
            dest = shops[Math.floor(Math.random() * shops.length)];
            purpose = 'shop';
          } else {
            dest = home;
            purpose = 'home';
          }
        } else {
          // Finished shopping -> return home
          origin = (c.targetBuildingId ? this.zones.buildings.get(c.targetBuildingId) : null) ?? home;
          dest = home;
          purpose = 'home';
        }

        if (!dest || dest.id === origin.id) {
          c.waitTimer = 5.0;
          continue;
        }

        // --- 2. PICK MODE & 3. PATHFIND ---
        c.targetBuildingId = dest.id;
        c.tripPurpose = purpose;
        const choice = this.pickTransportMode(c, origin, dest);
        c.mode = choice.mode;

        if (choice.mode === 'car') {
          const spawned = requestCommuterCar({
            citizenId: c.id,
            fromNodeId: origin.nodeId,
            toNodeId: dest.nodeId,
            onArrive: () => this.completeTripArrival(c)
          });
          if (spawned) {
            c.state = 'driving_car';
            c.wealth = Math.max(0, c.wealth - 6); // Fuel + parking fee!
            c.mesh.visible = false;
            continue;
          }
          // Fall back to walking if road route isn't connected
          c.mode = 'walk';
        }

        if (choice.mode === 'bus' && choice.boardStop && choice.alightStop) {
          c.boardStopId = choice.boardStop.id;
          c.alightStopId = choice.alightStop.id;
          const toStopRoute = this.roadNet.findRoute(origin.nodeId, choice.boardStop.nodeId);
          if (toStopRoute && toStopRoute.length > 0) {
            c.walkRoute = toStopRoute;
            c.legIdx = 0;
            c.distAlong = 0;
            c.state = 'walking_to_bus';
            c.mesh.visible = true;
            continue;
          } else {
            // Already at the bus stop node!
            c.x = choice.boardStop.x;
            c.y = choice.boardStop.y;
            c.z = choice.boardStop.z;
            c.mesh.position.set(c.x, c.y, c.z);
            c.mesh.visible = true;
            c.state = 'waiting_bus';
            if (!choice.boardStop.waitingCitizenIds.includes(c.id)) {
              choice.boardStop.waitingCitizenIds.push(c.id);
            }
            continue;
          }
        }

        // Walking along sidewalk cubic Bezier lanes!
        const walkRoute = this.roadNet.findRoute(origin.nodeId, dest.nodeId);
        if (walkRoute && walkRoute.length > 0) {
          c.walkRoute = walkRoute;
          c.legIdx = 0;
          c.distAlong = 0;
          c.state = 'walking_to_dest';
          c.mesh.visible = true;
        } else {
          // Same node: quick arrival
          this.completeTripArrival(c);
        }
        continue;
      }

      // --- WAITING AT BUS STOP ---
      if (c.state === 'waiting_bus') {
        c.mesh.visible = true;
        c.mesh.position.set(c.x, c.y + Math.abs(Math.sin(elapsed * 2 + c.id)) * 0.03, c.z);
        continue;
      }

      // --- RIDING BUS OR DRIVING CAR (3D pedestrian mesh hidden while inside vehicle!) ---
      if (c.state === 'riding_bus' || c.state === 'driving_car') {
        c.mesh.visible = false;
        continue;
      }

      // --- 4. FOLLOW CURVE: Walking along Sidewalk Cubic Bezier Lanes ---
      if (c.state === 'walking_to_dest' || c.state === 'walking_to_bus') {
        const leg = c.walkRoute[c.legIdx];
        const seg = leg ? this.roadNet.segments.get(leg.segmentId) : null;
        if (!leg || !seg) {
          this.completeTripArrival(c);
          continue;
        }

        const spec = ROAD_SPECS[seg.type];
        const crosswalkDist = Math.max(1.0, seg.length - (spec.asphaltHalfWidth + 1.8));
        const distToCross = crosswalkDist - c.distAlong;
        let canAdvance = true;
        c.isJaywalking = false;

        // Crosswalk signal check & CS2 impatient jaywalking!
        if (distToCross > 0 && distToCross < 1.2) {
          const green = this.roadNet.isApproachGreen(leg.toNodeId, seg.id);
          if (!green) {
            if (c.impatience > 0.78) {
              c.isJaywalking = true; // Risky citizen jaywalks across open lane!
            } else {
              canAdvance = false;
            }
          }
        }

        if (canAdvance) {
          c.distAlong += c.walkSpeed * dt;
          c.walkPhase += dt * 10.5;
        }

        if (c.distAlong >= seg.length) {
          c.distAlong -= seg.length;
          c.legIdx += 1;
          if (c.legIdx >= c.walkRoute.length) {
            if (c.state === 'walking_to_bus' && c.boardStopId !== null) {
              const stop = this.zones.busStops.find((s) => s.id === c.boardStopId);
              if (stop) {
                c.x = stop.x + c.lateralSpread * 0.6;
                c.y = stop.y;
                c.z = stop.z + c.lateralSpread * 0.6;
                c.mesh.position.set(c.x, c.y, c.z);
                c.state = 'waiting_bus';
                if (!stop.waitingCitizenIds.includes(c.id)) {
                  stop.waitingCitizenIds.push(c.id);
                }
                continue;
              }
            }
            // --- 5. DESPAWN into destination building ---
            this.completeTripArrival(c);
            continue;
          }
        }

        const activeLeg = c.walkRoute[c.legIdx];
        const activeSeg = activeLeg ? this.roadNet.segments.get(activeLeg.segmentId) : null;
        if (!activeSeg) continue;
        const fwd = activeSeg.startNodeId === activeLeg.fromNodeId;
        const tRaw = Math.max(0, Math.min(1, c.distAlong / Math.max(0.5, activeSeg.length)));
        const t = fwd ? tRaw : 1 - tRaw;

        const p = evalCubicBezier(activeSeg.p0, activeSeg.p1, activeSeg.p2, activeSeg.p3, t);
        const tan = evalCubicBezierTangent(activeSeg.p0, activeSeg.p1, activeSeg.p2, activeSeg.p3, t);
        const tl = Math.hypot(tan.x, tan.z) || 1;
        const rx = -tan.z / tl;
        const rz = tan.x / tl;

        const aSpec = ROAD_SPECS[activeSeg.type];
        const swCenter = aSpec.asphaltHalfWidth + aSpec.sidewalkWidth * 0.5;
        const lat = (c.isJaywalking ? 0.45 : swCenter) * c.sideSign + c.lateralSpread;
        c.x = p.x + rx * lat;
        c.z = p.z + rz * lat;
        c.y = sampleRoadSurfaceY(this.world, activeSeg, t, c.x, c.z, ROAD_SIDEWALK_Y_OFFSET);

        c.mesh.position.set(c.x, c.y + Math.abs(Math.sin(c.walkPhase)) * 0.05, c.z);
        c.mesh.rotation.y = Math.atan2(fwd ? tan.x : -tan.x, fwd ? tan.z : -tan.z);
        c.mesh.visible = true;
      }
    }
  }
}
