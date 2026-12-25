import { WorldGrid } from '../world/WorldGrid';

export type RoadType = 'local' | 'arterial' | 'highway';
export type RoadDrawMode = 'straight' | 'curve' | 'freeform';
export type RoadElevationMode = 'auto' | 'ground' | 'bridge';

export interface RoadSnapOptions {
  angleSnap: boolean;
  nodeSnap: boolean;
  gridSnap: boolean;
}

export interface RoadSpec {
  type: RoadType;
  label: string;
  speedKmh: number;
  asphaltHalfWidth: number;
  sidewalkWidth: number;
  laneCountPerSide: number;
  hasMedian: boolean;
  hasZoning: boolean;
  costPerMeter: number;
}

export const ROAD_SPECS: Record<RoadType, RoadSpec> = {
  local: {
    type: 'local',
    label: '2-Lane Street',
    speedKmh: 40,
    asphaltHalfWidth: 2.1,
    sidewalkWidth: 1.15,
    laneCountPerSide: 1,
    hasMedian: false,
    hasZoning: true,
    costPerMeter: 40
  },
  arterial: {
    type: 'arterial',
    label: '4-Lane Avenue',
    speedKmh: 60,
    asphaltHalfWidth: 3.85,
    sidewalkWidth: 1.35,
    laneCountPerSide: 2,
    hasMedian: true,
    hasZoning: true,
    costPerMeter: 85
  },
  highway: {
    type: 'highway',
    label: 'Regional Highway',
    speedKmh: 100,
    asphaltHalfWidth: 3.1,
    sidewalkWidth: 0.45,
    laneCountPerSide: 2,
    hasMedian: true,
    hasZoning: false,
    costPerMeter: 110
  }
};

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RoadNode {
  id: number;
  x: number;
  y: number;
  z: number;
  isBridge: boolean;
  connectedSegments: number[];
  hasTrafficLight: boolean;
  signalPhase: number; // active green index among sorted connected approaches
  signalTimer: number;
}

export interface RoadLane {
  index: number;
  offset: number; // horizontal offset along right-normal from centerline
  width: number;
  direction: 1 | -1; // +1 = start -> end, -1 = end -> start
  kind: 'car' | 'sidewalk';
  speedLimit: number; // world units / sec
}

export interface RoadSegment {
  id: number;
  type: RoadType;
  startNodeId: number;
  endNodeId: number;
  p0: Vec3;
  p1: Vec3;
  p2: Vec3;
  p3: Vec3;
  length: number;
  isBridge: boolean;
  lanes: RoadLane[];
  hasUtilities: boolean; // Embedded CS2 water, sewage & low-voltage power
}

export interface ZoneCell {
  id: string;
  segmentId: number;
  side: -1 | 1;
  depthIdx: number;
  cx: number;
  cy: number;
  cz: number;
  yaw: number;
  size: number;
}

export interface RoadPreviewResult {
  valid: boolean;
  reason: string;
  isBridge: boolean;
  p0: Vec3;
  p1: Vec3;
  p2: Vec3;
  p3: Vec3;
  length: number;
  maxSlope: number;
  snapped: boolean;
  guideFrom?: Vec3;
}

export function evalCubicBezier(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    z: uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z
  };
}

export function evalCubicBezierTangent(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
    z: 3 * u * u * (p1.z - p0.z) + 6 * u * t * (p2.z - p1.z) + 3 * t * t * (p3.z - p2.z)
  };
}

/**
 * Shared exact asphalt surface Y used identically by RoadRenderer, TrafficManager, and CitizenSystem!
 * Elevated cleanly above 2m terrain triangle diagonals (+0.24 sidewalk / +0.29 asphalt / +0.32 markings)
 * with solid 0.75m downward retaining skirts so steep diagonal riverbanks NEVER poke through!
 */
export const ROAD_SIDEWALK_Y_OFFSET = 0.24;
export const ROAD_ASPHALT_Y_OFFSET = 0.29;
export const ROAD_MARKING_Y_OFFSET = 0.32;

export function sampleRoadSurfaceY(
  world: WorldGrid,
  seg: RoadSegment,
  t: number,
  wx: number,
  wz: number,
  layerOffset = ROAD_ASPHALT_Y_OFFSET
): number {
  const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
  if (seg.isBridge) {
    return p.y + layerOffset;
  }
  return Math.max(p.y, world.getInterpolatedHeight(wx, wz)) + layerOffset;
}

export function splitCubicBezier(
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  t: number
): { left: [Vec3, Vec3, Vec3, Vec3]; right: [Vec3, Vec3, Vec3, Vec3] } {
  const lerp = (a: Vec3, b: Vec3): Vec3 => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t
  });
  const q0 = lerp(p0, p1);
  const q1 = lerp(p1, p2);
  const q2 = lerp(p2, p3);
  const r0 = lerp(q0, q1);
  const r1 = lerp(q1, q2);
  const mid = lerp(r0, r1);
  return {
    left: [p0, q0, r0, mid],
    right: [mid, r1, q2, p3]
  };
}

function approxBezierLength(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, steps = 16): number {
  let len = 0;
  let prev = p0;
  for (let i = 1; i <= steps; i++) {
    const cur = evalCubicBezier(p0, p1, p2, p3, i / steps);
    len += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    prev = cur;
  }
  return len;
}

function buildLanesForType(type: RoadType): RoadLane[] {
  const spec = ROAD_SPECS[type];
  const speedUnits = spec.speedKmh * 0.14; // 40km/h -> 5.6 u/s, 60 -> 8.4 u/s, 100 -> 14 u/s
  const lanes: RoadLane[] = [];
  let idx = 0;

  if (spec.laneCountPerSide === 1) {
    // 2-Lane Street: Right-hand lane (+1.05) for start->end, Left-hand (-1.05) for end->start
    lanes.push({ index: idx++, offset: 1.05, width: 2.0, direction: 1, kind: 'car', speedLimit: speedUnits });
    lanes.push({ index: idx++, offset: -1.05, width: 2.0, direction: -1, kind: 'car', speedLimit: speedUnits });
  } else {
    // 4-Lane Avenue / Highway: 2 parallel car lanes per direction outside median
    const inner = spec.hasMedian ? 1.15 : 0.95;
    const outer = inner + 1.65;
    lanes.push({ index: idx++, offset: inner, width: 1.65, direction: 1, kind: 'car', speedLimit: speedUnits });
    lanes.push({ index: idx++, offset: outer, width: 1.65, direction: 1, kind: 'car', speedLimit: speedUnits });
    lanes.push({ index: idx++, offset: -inner, width: 1.65, direction: -1, kind: 'car', speedLimit: speedUnits });
    lanes.push({ index: idx++, offset: -outer, width: 1.65, direction: -1, kind: 'car', speedLimit: speedUnits });
  }

  if (spec.sidewalkWidth >= 1.0) {
    const swOff = spec.asphaltHalfWidth + spec.sidewalkWidth * 0.5;
    lanes.push({ index: idx++, offset: swOff, width: spec.sidewalkWidth, direction: 1, kind: 'sidewalk', speedLimit: 1.8 });
    lanes.push({ index: idx++, offset: -swOff, width: spec.sidewalkWidth, direction: -1, kind: 'sidewalk', speedLimit: 1.8 });
  }
  return lanes;
}

/**
 * Core Cities: Skylines Road Graph Engine:
 * - Nodes connect, Segments curve (cubic Bezier), Lanes route, Grids snap!
 * - Automatic segment splitting on T-junctions & 2D crossings
 * - Automatic Bridge detection over Karakoram rivers & deep ravines
 * - Automatic Terrain Flattening & 4m x 4m Road-Attached Zoning Grid projection
 * - A* Travel-Time Pathfinder favoring higher-speed Highways & Arterials
 */
export class RoadNetwork {
  readonly nodes = new Map<number, RoadNode>();
  readonly segments = new Map<number, RoadSegment>();
  readonly zoneCells: ZoneCell[] = [];

  private nextNodeId = 1;
  private nextSegmentId = 1;
  dirty = false;
  version = 0;

  private readonly world: WorldGrid;

  constructor(world: WorldGrid) {
    this.world = world;
  }

  /**
   * Step 1 of Placement Pipeline: Snapping & Guidelines (Nodes, Mid-Segment T-Junctions, 45°/90° Angles)
   */
  snapPoint(
    wx: number,
    wz: number,
    fromPt: Vec3 | null = null,
    opts: RoadSnapOptions = { angleSnap: true, nodeSnap: true, gridSnap: false }
  ): { x: number; y: number; z: number; snapped: boolean; snapNodeId: number | null; snapSegId: number | null; snapSegT: number } {
    if (opts.nodeSnap) {
      // 1. Snap to existing RoadNode within 4.0m
      let bestNode: RoadNode | null = null;
      let bestNodeDist = 4.0;
      for (const node of this.nodes.values()) {
        const d = Math.hypot(wx - node.x, wz - node.z);
        if (d < bestNodeDist) {
          bestNodeDist = d;
          bestNode = node;
        }
      }
      if (bestNode) {
        return {
          x: bestNode.x,
          y: bestNode.y,
          z: bestNode.z,
          snapped: true,
          snapNodeId: bestNode.id,
          snapSegId: null,
          snapSegT: 0
        };
      }

      // 2. Snap to existing Segment body (T-junction) within 3.2m
      let bestSeg: RoadSegment | null = null;
      let bestSegT = 0.5;
      let bestSegPt: Vec3 | null = null;
      let bestSegDist = 3.2;
      for (const seg of this.segments.values()) {
        const steps = Math.max(8, Math.ceil(seg.length / 2.5));
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
          const d = Math.hypot(wx - p.x, wz - p.z);
          if (d < bestSegDist) {
            bestSegDist = d;
            bestSeg = seg;
            bestSegT = t;
            bestSegPt = p;
          }
        }
      }
      if (bestSeg && bestSegPt) {
        return {
          x: bestSegPt.x,
          y: bestSegPt.y,
          z: bestSegPt.z,
          snapped: true,
          snapNodeId: null,
          snapSegId: bestSeg.id,
          snapSegT: bestSegT
        };
      }
    }

    // 3. Optional 4m Grid Snap + 45°/90° Angle Guidelines
    let rx = opts.gridSnap ? Math.round(wx / 4) * 4 : wx;
    let rz = opts.gridSnap ? Math.round(wz / 4) * 4 : wz;
    let snapped = opts.gridSnap;
    if (opts.angleSnap && fromPt) {
      const dx = rx - fromPt.x;
      const dz = rz - fromPt.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 4.0) {
        const ang = Math.atan2(dz, dx);
        const step = Math.PI / 4;
        const nearest = Math.round(ang / step) * step;
        if (Math.abs(ang - nearest) < 0.13) {
          rx = fromPt.x + Math.cos(nearest) * dist;
          rz = fromPt.z + Math.sin(nearest) * dist;
          snapped = true;
        }
      }
    }

    const hInterp = this.world.getInterpolatedHeight(rx, rz);
    const smp = this.world.sampleAtWorld(rx, rz);
    // If placing a node directly over river water, elevate it cleanly above the water surface as a bridge deck!
    const safeY = smp.waterDepth > 0.2 ? smp.height + smp.waterDepth + 2.8 : hInterp;
    return {
      x: rx,
      y: safeY,
      z: rz,
      snapped,
      snapNodeId: null,
      snapSegId: null,
      snapSegT: 0
    };
  }

  /**
   * Steps 2 & 3 of Placement Pipeline: Bezier Curve Generation + Terrain/Water/Slope Validation!
   */
  previewRoad(
    type: RoadType,
    start: Vec3,
    end: Vec3,
    controlPt: Vec3 | null,
    elevationMode: RoadElevationMode = 'auto'
  ): RoadPreviewResult {
    // Convert quadratic control point (if Curve mode) into exact cubic Bezier (p0, p1, p2, p3)
    const p0: Vec3 = { ...start };
    const p3: Vec3 = { ...end };
    let p1: Vec3;
    let p2: Vec3;

    if (controlPt) {
      p1 = {
        x: p0.x + (2 / 3) * (controlPt.x - p0.x),
        y: p0.y + (2 / 3) * (controlPt.y - p0.y),
        z: p0.z + (2 / 3) * (controlPt.z - p0.z)
      };
      p2 = {
        x: p3.x + (2 / 3) * (controlPt.x - p3.x),
        y: p3.y + (2 / 3) * (controlPt.y - p3.y),
        z: p3.z + (2 / 3) * (controlPt.z - p3.z)
      };
    } else {
      p1 = {
        x: p0.x + (p3.x - p0.x) / 3,
        y: p0.y + (p3.y - p0.y) / 3,
        z: p0.z + (p3.z - p0.z) / 3
      };
      p2 = {
        x: p0.x + ((p3.x - p0.x) * 2) / 3,
        y: p0.y + ((p3.y - p0.y) * 2) / 3,
        z: p0.z + ((p3.z - p0.z) * 2) / 3
      };
    }

    const length = approxBezierLength(p0, p1, p2, p3, 18);
    if (length < 5.0) {
      return { valid: false, reason: 'Too short (min 5m)', isBridge: false, p0, p1, p2, p3, length, maxSlope: 0, snapped: false };
    }
    if (length > 125.0) {
      return { valid: false, reason: 'Too long (max 125m)', isBridge: false, p0, p1, p2, p3, length, maxSlope: 0, snapped: false };
    }

    // Sample heightmap, shallow water, AND existing roads along the spline to detect Bridges, Overpasses & Slopes!
    const samples = Math.max(12, Math.ceil(length / 2.0));
    let crossesWater = false;
    let maxWaterSurfaceY = 0;
    let maxCrossedRoadY = -Infinity;
    let maxSlope = 0;
    let prevY = this.world.getInterpolatedHeight(p0.x, p0.z);
    let outOfBounds = false;
    const halfBound = this.world.worldSize * 0.485;

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const pt = evalCubicBezier(p0, p1, p2, p3, t);
      if (Math.abs(pt.x) > halfBound || Math.abs(pt.z) > halfBound) {
        outOfBounds = true;
      }
      const s = this.world.sampleAtWorld(pt.x, pt.z);
      const hInterp = this.world.getInterpolatedHeight(pt.x, pt.z);
      if (s.waterDepth > 0.22) {
        crossesWater = true;
        maxWaterSurfaceY = Math.max(maxWaterSurfaceY, s.height + s.waterDepth);
      }
      // If forced Bridge mode crosses over an existing ground road, lift overpass deck cleanly >= 4.8m above it!
      if (elevationMode === 'bridge' && i > 1 && i < samples - 1) {
        for (const existing of this.segments.values()) {
          if (existing.isBridge) continue;
          const eSteps = Math.max(5, Math.ceil(existing.length / 4.5));
          for (let j = 0; j <= eSteps; j++) {
            const ep = evalCubicBezier(existing.p0, existing.p1, existing.p2, existing.p3, j / eSteps);
            if (Math.hypot(pt.x - ep.x, pt.z - ep.z) < 4.2) {
              const ey = this.world.getInterpolatedHeight(ep.x, ep.z);
              if (ey > maxCrossedRoadY) maxCrossedRoadY = ey;
            }
          }
        }
      }
      if (i > 0) {
        const segStep = length / samples;
        const grade = Math.abs(hInterp - prevY) / Math.max(0.5, segStep);
        if (grade > maxSlope) maxSlope = grade;
      }
      prevY = hInterp;
    }

    if (outOfBounds) {
      return { valid: false, reason: 'Outside valley bounds', isBridge: false, p0, p1, p2, p3, length, maxSlope, snapped: false };
    }

    // Automatic or forced Bridge / Overpass elevation!
    const isBridge =
      elevationMode === 'bridge'
        ? true
        : elevationMode === 'ground'
        ? false
        : crossesWater || maxSlope > 0.34;
    if (isBridge) {
      const overpassMinY = maxCrossedRoadY > -100 ? maxCrossedRoadY + 5.2 : 0;
      const deckY = Math.max(
        p0.y,
        p3.y,
        maxWaterSurfaceY + 2.8,
        overpassMinY,
        (p0.y + p3.y) * 0.5 + 2.2
      );
      p1.y = deckY;
      p2.y = deckY;
    } else if (maxSlope > 0.48) {
      return { valid: false, reason: 'Slope too steep!', isBridge: false, p0, p1, p2, p3, length, maxSlope, snapped: false };
    }

    const spec = ROAD_SPECS[type];
    const cost = Math.round(length * spec.costPerMeter * (isBridge ? 1.8 : 1));
    return {
      valid: true,
      reason: isBridge
        ? `Bridge (${Math.round(length)}m · $${cost})`
        : `${spec.label} (${Math.round(length)}m · $${cost})`,
      isBridge,
      p0,
      p1,
      p2,
      p3,
      length,
      maxSlope,
      snapped: false
    };
  }

  private createNode(x: number, y: number, z: number, isBridge: boolean): RoadNode {
    const node: RoadNode = {
      id: this.nextNodeId++,
      x,
      y,
      z,
      isBridge,
      connectedSegments: [],
      hasTrafficLight: false,
      signalPhase: 0,
      signalTimer: 0
    };
    this.nodes.set(node.id, node);
    return node;
  }

  private getOrCreateNodeAt(pt: Vec3, isBridge: boolean): RoadNode {
    // 1. Reuse existing node within 2.5m
    for (const node of this.nodes.values()) {
      if (Math.hypot(node.x - pt.x, node.z - pt.z) < 2.5) {
        return node;
      }
    }
    // 2. If landing on the middle of an existing segment, split that segment cleanly!
    for (const seg of [...this.segments.values()]) {
      const steps = Math.max(10, Math.ceil(seg.length / 2.2));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const sp = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
        if (Math.hypot(sp.x - pt.x, sp.z - pt.z) < 2.4) {
          return this.splitSegmentAt(seg.id, t);
        }
      }
    }
    return this.createNode(pt.x, pt.y, pt.z, isBridge);
  }

  /**
   * Splits an existing cubic Bezier segment at parameter t in (0, 1) and inserts a shared junction RoadNode!
   */
  splitSegmentAt(segId: number, t: number): RoadNode {
    const seg = this.segments.get(segId)!;
    const { left, right } = splitCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
    const mid = left[3];
    const midNode = this.createNode(mid.x, mid.y, mid.z, seg.isBridge);

    // Detach old segment from endpoints
    const sNode = this.nodes.get(seg.startNodeId);
    const eNode = this.nodes.get(seg.endNodeId);
    if (sNode) sNode.connectedSegments = sNode.connectedSegments.filter((id) => id !== segId);
    if (eNode) eNode.connectedSegments = eNode.connectedSegments.filter((id) => id !== segId);
    this.segments.delete(segId);

    // Insert the two new subdivided cubic Bezier segments
    this.insertRawSegment(seg.type, seg.startNodeId, midNode.id, left[0], left[1], left[2], left[3], seg.isBridge);
    this.insertRawSegment(seg.type, midNode.id, seg.endNodeId, right[0], right[1], right[2], right[3], seg.isBridge);
    return midNode;
  }

  private insertRawSegment(
    type: RoadType,
    startNodeId: number,
    endNodeId: number,
    p0: Vec3,
    p1: Vec3,
    p2: Vec3,
    p3: Vec3,
    isBridge: boolean
  ): RoadSegment {
    const seg: RoadSegment = {
      id: this.nextSegmentId++,
      type,
      startNodeId,
      endNodeId,
      p0: { ...p0 },
      p1: { ...p1 },
      p2: { ...p2 },
      p3: { ...p3 },
      length: approxBezierLength(p0, p1, p2, p3, 14),
      isBridge,
      lanes: buildLanesForType(type),
      hasUtilities: true
    };
    this.segments.set(seg.id, seg);
    this.nodes.get(startNodeId)?.connectedSegments.push(seg.id);
    this.nodes.get(endNodeId)?.connectedSegments.push(seg.id);
    return seg;
  }

  /**
   * 3D Elevation-Aware Crossing Detection:
   * Compares vertical height difference |yNew - yOld| at every 2D crossing point!
   * - If |yNew - yOld| >= 3.8m -> Grade-separated OVERPASS (DO NOT split either segment or spawn a junction!)
   * - If |yNew - yOld| <  3.8m -> True coplanar intersection (splits segment & inserts shared junction node!)
   */
  private findAndSplitCrossings(
    p0: Vec3,
    p1: Vec3,
    p2: Vec3,
    p3: Vec3,
    newIsBridge: boolean
  ): Array<{ t: number; node: RoadNode }> {
    const hits: Array<{ t: number; node: RoadNode }> = [];
    const newSteps = 16;
    const newPts: Vec3[] = [];
    for (let i = 0; i <= newSteps; i++) {
      newPts.push(evalCubicBezier(p0, p1, p2, p3, i / newSteps));
    }

    const existingList = [...this.segments.values()];
    for (const seg of existingList) {
      if (!this.segments.has(seg.id)) continue;
      const oldSteps = Math.max(6, Math.ceil(seg.length / 4.0));
      let foundCrossing = false;
      for (let i = 0; i < newSteps && !foundCrossing; i++) {
        const a1 = newPts[i];
        const a2 = newPts[i + 1];
        for (let j = 0; j < oldSteps && !foundCrossing; j++) {
          const tOld1 = j / oldSteps;
          const tOld2 = (j + 1) / oldSteps;
          const b1 = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, tOld1);
          const b2 = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, tOld2);

          const d1x = a2.x - a1.x;
          const d1z = a2.z - a1.z;
          const d2x = b2.x - b1.x;
          const d2z = b2.z - b1.z;
          const denom = d1x * d2z - d1z * d2x;
          if (Math.abs(denom) < 0.0005) continue;
          const u = ((b1.x - a1.x) * d2z - (b1.z - a1.z) * d2x) / denom;
          const v = ((b1.x - a1.x) * d1z - (b1.z - a1.z) * d1x) / denom;
          if (u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98) {
            const tNew = (i + u) / newSteps;
            const tOld = tOld1 + v * (tOld2 - tOld1);
            if (tNew > 0.05 && tNew < 0.95 && tOld > 0.06 && tOld < 0.94) {
              const ptNew = evalCubicBezier(p0, p1, p2, p3, tNew);
              const ptOld = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, tOld);
              const yNew = newIsBridge
                ? ptNew.y
                : this.world.getInterpolatedHeight(ptNew.x, ptNew.z);
              const yOld = seg.isBridge
                ? ptOld.y
                : this.world.getInterpolatedHeight(ptOld.x, ptOld.z);

              // Strict 3D overpass check: >= 3.8m vertical separation OR bridge crossing ground road!
              if (Math.abs(yNew - yOld) >= 3.8 || newIsBridge !== seg.isBridge) {
                foundCrossing = true; // Grade-separated overpass: do NOT split!
                continue;
              }

              const crossNode = this.splitSegmentAt(seg.id, tOld);
              hits.push({ t: tNew, node: crossNode });
              foundCrossing = true;
            }
          }
        }
      }
    }

    hits.sort((a, b) => a.t - b.t);
    return hits;
  }

  /**
   * Steps 4 & 5 of Placement Pipeline:
   * - Commits the Bezier road into the graph (auto-subdividing long curves & splitting crossings)
   * - Updates 3-way / 4-way Traffic Lights
   * - Smoothly flattens/grades the underlying terrain mesh for ground segments
   * - Projects road-attached 4m x 4m zoning grids along both sides!
   */
  commitRoad(type: RoadType, preview: RoadPreviewResult): boolean {
    if (!preview.valid) return false;

    const startNode = this.getOrCreateNodeAt(preview.p0, preview.isBridge);
    const endNode = this.getOrCreateNodeAt(preview.p3, preview.isBridge);
    if (startNode.id === endNode.id) return false;

    const p0 = { x: startNode.x, y: startNode.y, z: startNode.z };
    const p3 = { x: endNode.x, y: endNode.y, z: endNode.z };
    const p1 = { ...preview.p1 };
    const p2 = { ...preview.p2 };

    // Auto-split ONLY same-level coplanar crossings (grade-separated overpasses stay unbroken!)
    const crossings = this.findAndSplitCrossings(p0, p1, p2, p3, preview.isBridge);

    // Build chained segments through any crossing nodes (and subdivide segments > 56m!)
    const addSubdividedChain = (
      sNode: RoadNode,
      eNode: RoadNode,
      c0: Vec3,
      c1: Vec3,
      c2: Vec3,
      c3: Vec3
    ) => {
      const len = approxBezierLength(c0, c1, c2, c3, 12);
      if (len > 58.0) {
        const { left, right } = splitCubicBezier(c0, c1, c2, c3, 0.5);
        const midPt = left[3];
        if (!preview.isBridge) {
          midPt.y = this.world.sampleAtWorld(midPt.x, midPt.z).height;
        }
        const midNode = this.createNode(midPt.x, midPt.y, midPt.z, preview.isBridge);
        addSubdividedChain(sNode, midNode, left[0], left[1], left[2], midPt);
        addSubdividedChain(midNode, eNode, midPt, right[1], right[2], right[3]);
      } else {
        const seg = this.insertRawSegment(type, sNode.id, eNode.id, c0, c1, c2, c3, preview.isBridge);
        if (!seg.isBridge) {
          this.deformTerrainUnderSegment(seg);
        }
      }
    };

    if (crossings.length === 0) {
      addSubdividedChain(startNode, endNode, p0, p1, p2, p3);
    } else {
      let curStart = startNode;
      let curCurve: [Vec3, Vec3, Vec3, Vec3] = [p0, p1, p2, p3];
      let prevT = 0;
      for (const hit of crossings) {
        const localT = Math.max(0.05, Math.min(0.95, (hit.t - prevT) / Math.max(0.01, 1 - prevT)));
        const { left, right } = splitCubicBezier(curCurve[0], curCurve[1], curCurve[2], curCurve[3], localT);
        addSubdividedChain(curStart, hit.node, left[0], left[1], left[2], {
          x: hit.node.x,
          y: hit.node.y,
          z: hit.node.z
        });
        curStart = hit.node;
        curCurve = [{ x: hit.node.x, y: hit.node.y, z: hit.node.z }, right[1], right[2], right[3]];
        prevT = hit.t;
      }
      addSubdividedChain(curStart, endNode, curCurve[0], curCurve[1], curCurve[2], curCurve[3]);
    }

    // Update Traffic Light flags (STRICTLY on coplanar ground intersections with >= 3 segments, NEVER on bridges!)
    // & flatten terrain cleanly under every ground RoadNode!
    for (const node of this.nodes.values()) {
      const deg = node.connectedSegments.length;
      const anyBridge = node.connectedSegments.some((sid) => this.segments.get(sid)?.isBridge);
      const hasArterial = node.connectedSegments.some((sid) => this.segments.get(sid)?.type === 'arterial');
      // If a ground road connects to a bridge abutment, lock node to ground elevation for flush abutment!
      // If the node itself sits over river water, ALWAYS keep it elevated as a bridge node!
      const nodeWater = this.world.sampleAtWorld(node.x, node.z);
      const overWater = nodeWater.waterDepth > 0.2;
      const allBridge = deg > 0 && node.connectedSegments.every((sid) => this.segments.get(sid)?.isBridge);
      node.isBridge = overWater || allBridge;
      if (overWater) {
        node.y = Math.max(node.y, nodeWater.height + nodeWater.waterDepth + 2.8);
      }
      node.hasTrafficLight = !anyBridge && !overWater && (deg >= 4 || (deg >= 3 && hasArterial));

      if (!node.isBridge && deg > 0) {
        let maxR = 4.5;
        for (const sid of node.connectedSegments) {
          const s = this.segments.get(sid);
          if (!s) continue;
          const sp = ROAD_SPECS[s.type];
          maxR = Math.max(maxR, sp.asphaltHalfWidth + sp.sidewalkWidth + 1.6);
          if (s.startNodeId === node.id) s.p0.y = node.y;
          if (s.endNodeId === node.id) s.p3.y = node.y;
        }
        this.deformTerrainUnderNode(node, maxR);
      } else if (overWater) {
        for (const sid of node.connectedSegments) {
          const s = this.segments.get(sid);
          if (!s) continue;
          if (s.startNodeId === node.id) s.p0.y = node.y;
          if (s.endNodeId === node.id) s.p3.y = node.y;
        }
      }
    }

    this.world.recomputeSlopes();
    this.world.recomputeLandValue();
    this.world.terrainDirty = true;
    this.rebuildZoneGrid();
    this.dirty = true;
    this.version += 1;
    return true;
  }

  /**
   * Flattens terrain smoothly underneath a junction/endpoint RoadNode so grass NEVER pokes through!
   */
  private deformTerrainUnderNode(node: RoadNode, flatRadius: number): void {
    const blendOuter = flatRadius + 3.4;
    const center = this.world.worldToGrid(node.x, node.z);
    const N = this.world.gridSize;
    const rCells = Math.ceil(blendOuter / this.world.cellSize) + 1;
    for (let dz = -rCells; dz <= rCells; dz++) {
      const gz = center.gz + dz;
      if (gz < 1 || gz >= N - 1) continue;
      for (let dx = -rCells; dx <= rCells; dx++) {
        const gx = center.gx + dx;
        if (gx < 1 || gx >= N - 1) continue;
        const { wx, wz } = this.world.gridToWorld(gx, gz);
        const d = Math.hypot(wx - node.x, wz - node.z);
        if (d > blendOuter) continue;
        const idx = this.world.idx(gx, gz);
        if (this.world.waterDepth[idx] > 0.22) continue;
        const blend = d <= flatRadius ? 1.0 : 1.0 - (d - flatRadius) / (blendOuter - flatRadius);
        const smoothB = blend * blend * (3 - 2 * blend);
        this.world.height[idx] = this.world.height[idx] * (1 - smoothB) + node.y * smoothB;
      }
    }
  }

  /**
   * Flattens and grades the terrain heightmap across the FULL road width (outer left sidewalk
   * to outer right sidewalk + 1.4m margin) with a smooth 2.4m sloped shoulder blend so uphill
   * riverbanks NEVER slice diagonally across sidewalks or asphalt!
   */
  private deformTerrainUnderSegment(seg: RoadSegment): void {
    const spec = ROAD_SPECS[seg.type];
    const flatHalf = spec.asphaltHalfWidth + spec.sidewalkWidth + 1.4;
    const blendOuter = flatHalf + 2.4;
    const steps = Math.max(14, Math.ceil(seg.length / 1.1));
    const N = this.world.gridSize;
    const rCells = Math.ceil(blendOuter / this.world.cellSize) + 1;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
      const center = this.world.worldToGrid(pt.x, pt.z);
      for (let dz = -rCells; dz <= rCells; dz++) {
        const gz = center.gz + dz;
        if (gz < 1 || gz >= N - 1) continue;
        for (let dx = -rCells; dx <= rCells; dx++) {
          const gx = center.gx + dx;
          if (gx < 1 || gx >= N - 1) continue;
          const { wx, wz } = this.world.gridToWorld(gx, gz);
          const d = Math.hypot(wx - pt.x, wz - pt.z);
          if (d > blendOuter) continue;
          const idx = this.world.idx(gx, gz);
          if (this.world.waterDepth[idx] > 0.22) continue;
          const blend = d <= flatHalf ? 1.0 : 1.0 - (d - flatHalf) / (blendOuter - flatHalf);
          const smoothB = blend * blend * (3 - 2 * blend);
          this.world.height[idx] = this.world.height[idx] * (1 - smoothB) + pt.y * smoothB;
        }
      }
    }
  }

  /**
   * Projects Cities: Skylines road-attached 4m x 4m Zoning Cells (4 cells deep)
   * along both sides of valid ground segments (automatically skipping bridges, water, and steep slopes!).
   */
  rebuildZoneGrid(): void {
    this.zoneCells.length = 0;
    const cellSize = 4.0;
    const maxDepth = 4;

    for (const seg of this.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      if (!spec.hasZoning || seg.isBridge) continue;

      const edgeOffset = spec.asphaltHalfWidth + spec.sidewalkWidth + cellSize * 0.5 + 0.25;
      const trim = spec.asphaltHalfWidth + 2.8;
      const usableLen = seg.length - trim * 2;
      if (usableLen < cellSize) continue;

      const colCount = Math.floor(usableLen / cellSize);
      const startDist = (seg.length - colCount * cellSize) * 0.5;

      for (let col = 0; col < colCount; col++) {
        const dAlong = startDist + (col + 0.5) * cellSize;
        const t = Math.max(0.05, Math.min(0.95, dAlong / seg.length));
        const center = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tLen = Math.hypot(tan.x, tan.z) || 1;
        const ux = tan.x / tLen;
        const uz = tan.z / tLen;
        const rx = -uz;
        const rz = ux;
        const yaw = Math.atan2(ux, uz);

        for (const side of [-1, 1] as const) {
          for (let depthIdx = 0; depthIdx < maxDepth; depthIdx++) {
            const lat = edgeOffset + depthIdx * cellSize;
            const cx = center.x + rx * side * lat;
            const cz = center.z + rz * side * lat;
            const smp = this.world.sampleAtWorld(cx, cz);

            // Block zoning on water, steep cliffs (>26% slope), or locked map boundaries
            if (smp.waterDepth > 0.12 || smp.slope > 0.26) break;

            // Ensure cell doesn't overlap another road segment!
            let blockedByRoad = false;
            for (const other of this.segments.values()) {
              if (other.id === seg.id) continue;
              const oSpec = ROAD_SPECS[other.type];
              const minClear = oSpec.asphaltHalfWidth + oSpec.sidewalkWidth + cellSize * 0.48;
              const checkSteps = Math.max(4, Math.ceil(other.length / 4.5));
              for (let k = 0; k <= checkSteps; k++) {
                const op = evalCubicBezier(other.p0, other.p1, other.p2, other.p3, k / checkSteps);
                if (Math.hypot(cx - op.x, cz - op.z) < minClear) {
                  blockedByRoad = true;
                  break;
                }
              }
              if (blockedByRoad) break;
            }
            if (blockedByRoad) break;

            this.zoneCells.push({
              id: `z-${seg.id}-${side}-${col}-${depthIdx}`,
              segmentId: seg.id,
              side,
              depthIdx,
              cx,
              cy: smp.height + 0.08,
              cz,
              yaw,
              size: cellSize
            });
          }
        }
      }
    }
  }

  /**
   * Bulldoze tool: removes the road segment nearest to (wx, wz) within 4.5m and cleans up orphan nodes!
   */
  bulldozeSegmentAt(wx: number, wz: number): boolean {
    let bestId = -1;
    let bestDist = 4.5;
    for (const seg of this.segments.values()) {
      const steps = Math.max(6, Math.ceil(seg.length / 2.2));
      for (let i = 0; i <= steps; i++) {
        const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / steps);
        const d = Math.hypot(wx - p.x, wz - p.z);
        if (d < bestDist) {
          bestDist = d;
          bestId = seg.id;
        }
      }
    }
    if (bestId === -1) return false;
    const seg = this.segments.get(bestId)!;
    this.segments.delete(bestId);
    for (const nid of [seg.startNodeId, seg.endNodeId]) {
      const n = this.nodes.get(nid);
      if (n) {
        n.connectedSegments = n.connectedSegments.filter((id) => id !== bestId);
        if (n.connectedSegments.length === 0) {
          this.nodes.delete(nid);
        } else {
          const hasArt = n.connectedSegments.some((sid) => this.segments.get(sid)?.type === 'arterial');
          n.hasTrafficLight = n.connectedSegments.length >= 4 || (n.connectedSegments.length >= 3 && hasArt);
        }
      }
    }
    this.rebuildZoneGrid();
    this.dirty = true;
    this.version += 1;
    return true;
  }

  /**
   * Removes the most recently added segment (used for quick Undo!).
   */
  removeLastSegment(): boolean {
    if (this.segments.size === 0) return false;
    const ids = [...this.segments.keys()];
    const lastId = ids[ids.length - 1];
    const seg = this.segments.get(lastId)!;
    this.segments.delete(lastId);
    for (const nid of [seg.startNodeId, seg.endNodeId]) {
      const n = this.nodes.get(nid);
      if (n) {
        n.connectedSegments = n.connectedSegments.filter((id) => id !== lastId);
        if (n.connectedSegments.length === 0) this.nodes.delete(nid);
      }
    }
    this.rebuildZoneGrid();
    this.dirty = true;
    this.version += 1;
    return true;
  }

  /**
   * Returns true if (wx, wz) is within `extraPad` meters of any road segment's outer sidewalk edge
   * (used by TerrainRenderer.rebuildForests so trees NEVER stand on top of roads or sidewalks!).
   */
  isPointNearAnyRoad(wx: number, wz: number, extraPad = 1.6): boolean {
    for (const seg of this.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      const clear = spec.asphaltHalfWidth + spec.sidewalkWidth + extraPad;
      const steps = Math.max(6, Math.ceil(seg.length / 2.8));
      for (let i = 0; i <= steps; i++) {
        const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / steps);
        if (Math.hypot(wx - p.x, wz - p.z) < clear) return true;
      }
    }
    return false;
  }

  /**
   * Cycles non-conflicting Traffic Light signal phases at all signalized intersections!
   */
  updateSignals(dt: number): void {
    const phaseDuration = 6.5;
    for (const node of this.nodes.values()) {
      if (!node.hasTrafficLight || node.connectedSegments.length < 3) continue;
      node.signalTimer += dt;
      if (node.signalTimer >= phaseDuration) {
        node.signalTimer = 0;
        node.signalPhase = (node.signalPhase + 1) % node.connectedSegments.length;
      }
    }
  }

  /**
   * Returns whether a vehicle arriving at `nodeId` from `fromSegId` currently has a GREEN light!
   */
  isApproachGreen(nodeId: number, fromSegId: number): boolean {
    const node = this.nodes.get(nodeId);
    if (!node || !node.hasTrafficLight) return true;
    const idx = node.connectedSegments.indexOf(fromSegId);
    if (idx < 0) return true;
    // Allow opposite pair (idx === signalPhase or opposite in 4-way) to move together!
    const deg = node.connectedSegments.length;
    if (deg === 4) {
      return idx % 2 === node.signalPhase % 2;
    }
    return idx === node.signalPhase;
  }

  /**
   * A* Travel-Time Pathfinder over the Road Graph (minimizes segment.length / speedLimit):
   * Naturally pulls long-distance traffic onto 100 km/h Highways & 60 km/h Arterials!
   */
  findRoute(
    startNodeId: number,
    endNodeId: number
  ): Array<{ segmentId: number; fromNodeId: number; toNodeId: number }> | null {
    if (startNodeId === endNodeId) return [];
    const goal = this.nodes.get(endNodeId);
    if (!goal || !this.nodes.has(startNodeId)) return null;

    const gScore = new Map<number, number>();
    const fScore = new Map<number, number>();
    const cameFrom = new Map<number, { prevNode: number; segId: number }>();
    const open = new Set<number>([startNodeId]);

    const hEst = (nid: number) => {
      const n = this.nodes.get(nid)!;
      return Math.hypot(n.x - goal.x, n.z - goal.z) / 14.0;
    };

    gScore.set(startNodeId, 0);
    fScore.set(startNodeId, hEst(startNodeId));

    while (open.size > 0) {
      let cur = -1;
      let bestF = Infinity;
      for (const nid of open) {
        const f = fScore.get(nid) ?? Infinity;
        if (f < bestF) {
          bestF = f;
          cur = nid;
        }
      }
      if (cur === -1) break;
      if (cur === endNodeId) {
        const route: Array<{ segmentId: number; fromNodeId: number; toNodeId: number }> = [];
        let trace = cur;
        while (cameFrom.has(trace)) {
          const step = cameFrom.get(trace)!;
          route.push({ segmentId: step.segId, fromNodeId: step.prevNode, toNodeId: trace });
          trace = step.prevNode;
        }
        route.reverse();
        return route;
      }

      open.delete(cur);
      const curNode = this.nodes.get(cur)!;
      const curG = gScore.get(cur) ?? Infinity;

      for (const segId of curNode.connectedSegments) {
        const seg = this.segments.get(segId);
        if (!seg) continue;
        const nb = seg.startNodeId === cur ? seg.endNodeId : seg.startNodeId;
        const speed = ROAD_SPECS[seg.type].speedKmh * 0.14;
        const tentativeG = curG + seg.length / speed;
        if (tentativeG < (gScore.get(nb) ?? Infinity)) {
          cameFrom.set(nb, { prevNode: cur, segId });
          gScore.set(nb, tentativeG);
          fScore.set(nb, tentativeG + hEst(nb));
          open.add(nb);
        }
      }
    }
    return null;
  }
}
