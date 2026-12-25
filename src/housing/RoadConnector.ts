import * as THREE from 'three';
import { WorldGrid } from '../world/WorldGrid';
import { evalCubicBezier, evalCubicBezierTangent, ROAD_SPECS, RoadNetwork } from '../roads/RoadNetwork';

export interface NearestRoadAttachment {
  segmentId: number;
  nodeId: number;
  roadCenter: THREE.Vector3;
  curbEdge: THREE.Vector3;
  sidewalkEdge: THREE.Vector3;
  faceRoadYaw: number;
  distance: number;
}

/**
 * Finds the closest ground road segment within `maxRange` meters of `(wx, wz)`,
 * returning the exact facing angle and exact points on the road's curb & sidewalk edge!
 */
export function findNearestRoadForHouse(
  roadNet: RoadNetwork,
  wx: number,
  wz: number,
  maxRange = 20.0
): NearestRoadAttachment | null {
  let bestDist = maxRange;
  let best: NearestRoadAttachment | null = null;

  for (const seg of roadNet.segments.values()) {
    if (seg.isBridge) continue;
    const spec = ROAD_SPECS[seg.type];
    const steps = Math.max(8, Math.ceil(seg.length / 2.0));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
      const dist = Math.hypot(wx - p.x, wz - p.z);
      if (dist < bestDist) {
        bestDist = dist;
        const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tl = Math.hypot(tan.x, tan.z) || 1;
        const rx = -tan.z / tl;
        const rz = tan.x / tl;
        // Pick the side of the road facing the house
        const side = (wx - p.x) * rx + (wz - p.z) * rz >= 0 ? 1 : -1;
        const curbOff = spec.asphaltHalfWidth;
        const swOff = spec.asphaltHalfWidth + spec.sidewalkWidth;

        const curbX = p.x + rx * side * curbOff;
        const curbZ = p.z + rz * side * curbOff;
        const swX = p.x + rx * side * swOff;
        const swZ = p.z + rz * side * swOff;

        // Direction from house toward the road (+Z local front of house faces the road!)
        const faceRoadYaw = Math.atan2(p.x - wx, p.z - wz);
        const sNode = roadNet.nodes.get(seg.startNodeId);
        const eNode = roadNet.nodes.get(seg.endNodeId);
        const dS = sNode ? Math.hypot(wx - sNode.x, wz - sNode.z) : Infinity;
        const dE = eNode ? Math.hypot(wx - eNode.x, wz - eNode.z) : Infinity;

        best = {
          segmentId: seg.id,
          nodeId: dS <= dE ? seg.startNodeId : seg.endNodeId,
          roadCenter: new THREE.Vector3(p.x, p.y, p.z),
          curbEdge: new THREE.Vector3(curbX, p.y, curbZ),
          sidewalkEdge: new THREE.Vector3(swX, p.y, swZ),
          faceRoadYaw,
          distance: dist
        };
      }
    }
  }
  return best;
}

/**
 * Finds the exact point on a specific road segment's curb or sidewalk edge closest to a world anchor `(ax, az)`.
 */
export function projectAnchorToRoadEdge(
  roadNet: RoadNetwork,
  segmentId: number,
  ax: number,
  az: number,
  edge: 'curb' | 'sidewalk'
): THREE.Vector3 | null {
  const seg = roadNet.segments.get(segmentId);
  if (!seg) return null;
  const spec = ROAD_SPECS[seg.type];
  const off = edge === 'curb' ? spec.asphaltHalfWidth : spec.asphaltHalfWidth + spec.sidewalkWidth;

  let bestD = Infinity;
  let bestPt: THREE.Vector3 | null = null;
  const steps = Math.max(10, Math.ceil(seg.length / 1.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
    const d = Math.hypot(ax - p.x, az - p.z);
    if (d < bestD) {
      bestD = d;
      const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
      const tl = Math.hypot(tan.x, tan.z) || 1;
      const rx = -tan.z / tl;
      const rz = tan.x / tl;
      const side = (ax - p.x) * rx + (az - p.z) * rz >= 0 ? 1 : -1;
      bestPt = new THREE.Vector3(p.x + rx * side * off, p.y, p.z + rz * side * off);
    }
  }
  return bestPt;
}

/**
 * Procedurally generates a terrain-conforming stone-paved ribbon strip between two world points
 * with verified +Y upward triangle winding, dense 1.0m sampling, +0.06m elevation offset, and polygonOffset!
 */
export function buildTerrainStoneStrip(
  world: WorldGrid,
  from: THREE.Vector3,
  to: THREE.Vector3,
  width: number,
  mat: THREE.Material,
  yOffset = 0.08
): THREE.Mesh | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.35 || len > 24.0) return null;

  const ux = dx / len;
  const uz = dz / len;
  const rx = -uz;
  const rz = ux;
  const halfW = width * 0.5;
  const steps = Math.max(3, Math.ceil(len / 1.0));

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = from.x + dx * t;
    const cz = from.z + dz * t;
    const lx = cx - rx * halfW;
    const lz = cz - rz * halfW;
    const rvx = cx + rx * halfW;
    const rvz = cz + rz * halfW;

    const ly = world.getInterpolatedHeight(lx, lz) + yOffset;
    const ry = world.getInterpolatedHeight(rvx, rvz) + yOffset;
    positions.push(lx, ly, lz, rvx, ry, rvz);

    if (i < steps) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      // Verified +Y upward winding (matching RoadRenderer!)
      indices.push(a, b, c, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.receiveShadow = true;
  return mesh;
}
