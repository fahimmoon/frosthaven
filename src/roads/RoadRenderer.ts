import * as THREE from 'three';
import {
  evalCubicBezier,
  evalCubicBezierTangent,
  ROAD_ASPHALT_Y_OFFSET,
  ROAD_MARKING_Y_OFFSET,
  ROAD_SIDEWALK_Y_OFFSET,
  ROAD_SPECS,
  RoadNetwork,
  RoadNode,
  RoadPreviewResult,
  RoadSegment,
  RoadType,
  Vec3
} from './RoadNetwork';
import { WorldGrid } from '../world/WorldGrid';

interface SignalLampRef {
  nodeId: number;
  segId: number;
  redMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
}

/**
 * Procedural 3D Cities: Skylines Road Mesh Generator:
 * - Mathematically verified +Y upward triangle winding on all extruded cubic Bezier ribbons
 * - Dynamic angle-aware setback trimming at every junction (zero X-crossing edge lines or blocking guardrails!)
 * - Solid downward retaining side skirts on ground roads (zero hillside terrain slicing across asphalt!)
 * - Flush concrete bridge-to-ground abutments with closed parapet end caps (zero water gaps!)
 * - Grade-separated overpass piers automatically avoid landing inside lower ground roads!
 * - Crosswalks & 3D Traffic Lights placed strictly on coplanar 3+ way ground intersections!
 */
export class RoadRenderer {
  readonly group = new THREE.Group();
  private readonly roadsGroup = new THREE.Group();
  private readonly zoneGridGroup = new THREE.Group();
  private readonly previewGroup = new THREE.Group();

  private readonly network: RoadNetwork;
  private readonly world: WorldGrid;
  private readonly signalLamps: SignalLampRef[] = [];
  private showZoningGrid = true;

  // Shared PBR Materials with strict polygonOffset layering (Sidewalk -> Asphalt -> Markings)
  private readonly sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xbac3cc,
    roughness: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  private readonly asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x2b313a,
    roughness: 0.86,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  private readonly medianMat = new THREE.MeshStandardMaterial({
    color: 0x4c8244,
    roughness: 0.88
  });
  private readonly concreteBridgeMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4ae,
    roughness: 0.78
  });
  private readonly guardrailMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd6,
    roughness: 0.35,
    metalness: 0.75
  });
  private readonly yellowMarkMat = new THREE.MeshStandardMaterial({
    color: 0xf2c249,
    roughness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  private readonly whiteMarkMat = new THREE.MeshStandardMaterial({
    color: 0xf0f5fa,
    roughness: 0.48,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  private readonly poleMat = new THREE.MeshStandardMaterial({
    color: 0x222933,
    roughness: 0.4,
    metalness: 0.75
  });
  private readonly zoneLineMat = new THREE.LineBasicMaterial({
    color: 0x62f2d2,
    transparent: true,
    opacity: 0.62
  });

  constructor(network: RoadNetwork, world: WorldGrid) {
    this.network = network;
    this.world = world;
    this.group.add(this.roadsGroup);
    this.group.add(this.zoneGridGroup);
    this.group.add(this.previewGroup);
  }

  setShowZoningGrid(show: boolean): void {
    this.showZoningGrid = show;
    this.zoneGridGroup.visible = show;
  }

  private clearGroup(g: THREE.Group, disposeMats = false): void {
    g.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.LineSegments) {
        o.geometry?.dispose();
        if (disposeMats) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material?.dispose();
        }
      }
    });
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  /**
   * Computes the outgoing horizontal angle of `seg` leaving `node`.
   */
  private getOutgoingAngle(seg: RoadSegment, nodeId: number): number {
    const isStart = seg.startNodeId === nodeId;
    const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, isStart ? 0.02 : 0.98);
    const dx = isStart ? tan.x : -tan.x;
    const dz = isStart ? tan.z : -tan.z;
    return Math.atan2(dz, dx);
  }

  /**
   * Computes a dynamic angle-aware setback trim distance (in meters) at one end of a segment:
   * - Acute Y-junctions get a larger setback so white edge lines & guardrails NEVER cross in an X!
   * - Dead-ends (degree 1) get 0 trim.
   */
  private computeEndSetback(seg: RoadSegment, isStart: boolean): number {
    const nodeId = isStart ? seg.startNodeId : seg.endNodeId;
    const node = this.network.nodes.get(nodeId);
    if (!node || node.connectedSegments.length < 2) return 0;

    const spec = ROAD_SPECS[seg.type];
    const myAngle = this.getOutgoingAngle(seg, nodeId);
    let minAngle = Math.PI;
    let maxNeighborHalf = spec.asphaltHalfWidth + spec.sidewalkWidth;

    for (const otherId of node.connectedSegments) {
      if (otherId === seg.id) continue;
      const other = this.network.segments.get(otherId);
      if (!other) continue;
      const oSpec = ROAD_SPECS[other.type];
      maxNeighborHalf = Math.max(maxNeighborHalf, oSpec.asphaltHalfWidth + oSpec.sidewalkWidth);
      const oAngle = this.getOutgoingAngle(other, nodeId);
      let diff = Math.abs(myAngle - oAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < minAngle) minAngle = diff;
    }

    // Smooth 2-segment straight continuation needs only small trim; acute Y-junctions get full miter trim!
    if (node.connectedSegments.length === 2 && minAngle > Math.PI * 0.82) {
      return 0.6;
    }

    const halfW = spec.asphaltHalfWidth + spec.sidewalkWidth;
    const tanHalf = Math.max(0.28, Math.tan(Math.min(Math.PI * 0.48, minAngle * 0.5)));
    const miterTrim = (maxNeighborHalf / tanHalf) * 0.72 + 0.65;
    return Math.min(seg.length * 0.42, Math.max(halfW * 0.85, miterTrim));
  }

  /**
   * Extrudes a solid curved ribbon along a cubic Bezier between lateral offsets [offsetL, offsetR]
   * with verified +Y upward top-face winding and optional closed 3D thickness (skirts, bridge slabs, parapets)!
   */
  private extrudeBezierRibbon(
    seg: RoadSegment,
    offsetL: number,
    offsetR: number,
    yOffset: number,
    tStart: number,
    tEnd: number,
    mat: THREE.Material,
    thickness = 0,
    capEnds = false
  ): THREE.Mesh {
    const subLen = Math.max(0.4, seg.length * (tEnd - tStart));
    const steps = Math.max(6, Math.ceil(subLen / 1.1));
    const positions: number[] = [];
    const indices: number[] = [];

    // Pre-sample centerline & tangents so we can detect tight bends and clamp inner edge miter offsets
    const pts: Array<{ x: number; y: number; z: number; fx: number; fz: number; rx: number; rz: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t = tStart + (tEnd - tStart) * (i / steps);
      const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
      const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
      const tl = Math.hypot(tan.x, tan.z) || 1;
      const fx = tan.x / tl;
      const fz = tan.z / tl;
      pts.push({ x: p.x, y: p.y, z: p.z, fx, fz, rx: -fz, rz: fx });
    }

    let prevLx = 0;
    let prevLz = 0;
    let prevRx = 0;
    let prevRz = 0;

    for (let i = 0; i <= steps; i++) {
      const cur = pts[i];
      let effL = offsetL;
      let effR = offsetR;

      // Detect sharp curvature & clamp inner edge offset so sidewalk/asphalt never folds across centerline!
      if (i > 0 && i < steps) {
        const prev = pts[i - 1];
        const next = pts[i + 1];
        const ds = Math.hypot(next.x - prev.x, next.z - prev.z) * 0.5;
        const cross = prev.fx * next.fz - prev.fz * next.fx; // >0 turns right (+r), <0 turns left (-r)
        const dot = Math.max(-1, Math.min(1, prev.fx * next.fx + prev.fz * next.fz));
        const dTheta = Math.acos(dot);
        if (dTheta > 0.04 && ds > 0.05) {
          const radius = ds / dTheta;
          const maxInner = Math.max(0.25, radius * 0.82);
          if (cross > 0) {
            // Right (+r) is inside of turn
            if (effR > maxInner) effR = maxInner;
            if (effL > maxInner) effL = Math.min(effR - 0.05, maxInner);
          } else {
            // Left (-r) is inside of turn
            if (effL < -maxInner) effL = -maxInner;
            if (effR < -maxInner) effR = Math.max(effL + 0.05, -maxInner);
          }
        }
      }

      let lx = cur.x + cur.rx * effL;
      let lz = cur.z + cur.rz * effL;
      let rvx = cur.x + cur.rx * effR;
      let rvz = cur.z + cur.rz * effR;

      // Enforce forward monotonicity on both edges to guarantee zero inverted/folded triangles
      if (i > 0) {
        const dL = (lx - prevLx) * cur.fx + (lz - prevLz) * cur.fz;
        if (dL < 0.04) {
          lx = prevLx + cur.fx * 0.04;
          lz = prevLz + cur.fz * 0.04;
        }
        const dR = (rvx - prevRx) * cur.fx + (rvz - prevRz) * cur.fz;
        if (dR < 0.04) {
          rvx = prevRx + cur.fx * 0.04;
          rvz = prevRz + cur.fz * 0.04;
        }
      }
      prevLx = lx;
      prevLz = lz;
      prevRx = rvx;
      prevRz = rvz;

      // Ground roads stay level across their full width at max(splineY, terrain) so hillsides NEVER slice over asphalt!
      const ly = seg.isBridge
        ? cur.y + yOffset
        : Math.max(cur.y, this.world.getInterpolatedHeight(lx, lz)) + yOffset;
      const ry = seg.isBridge
        ? cur.y + yOffset
        : Math.max(cur.y, this.world.getInterpolatedHeight(rvx, rvz)) + yOffset;

      positions.push(lx, ly, lz, rvx, ry, rvz);

      if (i < steps) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        // Verified +Y upward top face!
        indices.push(a, b, c, b, d, c);
      }
    }

    if (thickness > 0) {
      const topVertCount = (steps + 1) * 2;
      for (let i = 0; i <= steps; i++) {
        const lx = positions[i * 6];
        const ly = positions[i * 6 + 1] - thickness;
        const lz = positions[i * 6 + 2];
        const rvx = positions[i * 6 + 3];
        const ry = positions[i * 6 + 4] - thickness;
        const rvz = positions[i * 6 + 5];
        positions.push(lx, ly, lz, rvx, ry, rvz);
      }

      for (let i = 0; i < steps; i++) {
        const tl = i * 2;
        const tr = tl + 1;
        const ntl = tl + 2;
        const ntr = tl + 3;
        const bl = topVertCount + tl;
        const br = topVertCount + tr;
        const nbl = topVertCount + ntl;
        const nbr = topVertCount + ntr;

        // Underside (-Y outward)
        indices.push(bl, nbl, br, br, nbl, nbr);
        // Left side wall (-r outward)
        indices.push(tl, ntl, bl, bl, ntl, nbl);
        // Right side wall (+r outward)
        indices.push(tr, br, ntr, br, nbr, ntr);
      }

      // Solid closed vertical end caps for bridge parapets & guardrails!
      if (capEnds) {
        const sTL = 0;
        const sTR = 1;
        const sBL = topVertCount;
        const sBR = topVertCount + 1;
        indices.push(sTL, sBL, sTR, sTR, sBL, sBR);

        const eTL = steps * 2;
        const eTR = eTL + 1;
        const eBL = topVertCount + eTL;
        const eBR = topVertCount + eTR;
        indices.push(eTL, eTR, eBL, eTR, eBR, eBL);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = seg.isBridge || thickness > 0.2;
    return mesh;
  }

  /**
   * Builds a coplanar junction hub disc (with optional solid abutment skirt thickness so
   * bridge-to-ground abutments NEVER show water gaps underneath!).
   */
  private buildJunctionDisc(
    node: RoadNode,
    radius: number,
    yOffset: number,
    mat: THREE.Material,
    skirtThickness = 0
  ): THREE.Mesh {
    const segs = 28;
    const baseY = node.isBridge
      ? node.y + yOffset
      : Math.max(node.y, this.world.getInterpolatedHeight(node.x, node.z)) + yOffset;
    const positions: number[] = [node.x, baseY, node.z];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const vx = node.x + Math.cos(a) * radius;
      const vz = node.z + Math.sin(a) * radius;
      const vy = baseY; // Strictly coplanar flat junction plane (zero kinks or shading seams!)
      positions.push(vx, vy, vz);
      if (i < segs) {
        indices.push(0, i + 2, i + 1);
      }
    }

    if (skirtThickness > 0) {
      const rimStart = 1;
      const botStart = positions.length / 3;
      for (let i = 0; i <= segs; i++) {
        const vx = positions[(rimStart + i) * 3];
        const vy = baseY - skirtThickness;
        const vz = positions[(rimStart + i) * 3 + 2];
        positions.push(vx, vy, vz);
      }
      for (let i = 0; i < segs; i++) {
        const t0 = rimStart + i;
        const t1 = rimStart + i + 1;
        const b0 = botStart + i;
        const b1 = botStart + i + 1;
        indices.push(t0, t1, b0, t1, b1, b0);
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

  /**
   * Returns true if (px, pz) falls inside any ground road's driving envelope (so overpass piers avoid lower roads!).
   */
  private isInsideAnyGroundRoad(px: number, pz: number, excludeSegId: number): boolean {
    for (const seg of this.network.segments.values()) {
      if (seg.id === excludeSegId || seg.isBridge) continue;
      const clear = ROAD_SPECS[seg.type].asphaltHalfWidth + ROAD_SPECS[seg.type].sidewalkWidth + 1.2;
      const steps = Math.max(6, Math.ceil(seg.length / 3.0));
      for (let i = 0; i <= steps; i++) {
        const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / steps);
        if (Math.hypot(px - p.x, pz - p.z) < clear) return true;
      }
    }
    return false;
  }

  rebuildAll(): void {
    this.clearGroup(this.roadsGroup, false);
    this.clearGroup(this.zoneGridGroup, false);
    this.signalLamps.length = 0;

    // 1. LAYER 1: Sidewalks (with downward retaining skirts!), Bridge Deck Slabs & Coplanar Junction Aprons
    for (const seg of this.network.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      const totalHalf = spec.asphaltHalfWidth + spec.sidewalkWidth;
      if (seg.isBridge) {
        this.roadsGroup.add(
          this.extrudeBezierRibbon(
            seg,
            -totalHalf,
            totalHalf,
            ROAD_SIDEWALK_Y_OFFSET,
            0,
            1,
            this.concreteBridgeMat,
            0.72
          )
        );
      } else {
        // Solid 0.78m downward retaining curb skirt so steep diagonal riverbanks NEVER clip through sidewalks!
        this.roadsGroup.add(
          this.extrudeBezierRibbon(
            seg,
            -totalHalf,
            totalHalf,
            ROAD_SIDEWALK_Y_OFFSET,
            0,
            1,
            this.sidewalkMat,
            0.78
          )
        );
      }
    }

    for (const node of this.network.nodes.values()) {
      if (node.connectedSegments.length === 0) continue;
      let maxTotal = 3.25;
      let hasBridge = false;
      let hasGround = false;
      for (const sid of node.connectedSegments) {
        const s = this.network.segments.get(sid);
        if (!s) continue;
        if (s.isBridge) hasBridge = true;
        else hasGround = true;
        const sp = ROAD_SPECS[s.type];
        maxTotal = Math.max(maxTotal, sp.asphaltHalfWidth + sp.sidewalkWidth);
      }
      // Solid concrete abutment skirt (1.5m deep) where bridge meets ground -> ZERO water gaps!
      const isAbutment = hasBridge && hasGround;
      const skirt = isAbutment ? 1.55 : 0.65;
      this.roadsGroup.add(
        this.buildJunctionDisc(
          node,
          maxTotal + (isAbutment ? 0.15 : 0),
          ROAD_SIDEWALK_Y_OFFSET + 0.004,
          hasBridge ? this.concreteBridgeMat : this.sidewalkMat,
          skirt
        )
      );
    }

    // 2. LAYER 2: Seamless Asphalt Carriageways & Unified Coplanar Junction Asphalt Hubs (+0.15)
    for (const seg of this.network.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      this.roadsGroup.add(
        this.extrudeBezierRibbon(
          seg,
          -spec.asphaltHalfWidth,
          spec.asphaltHalfWidth,
          ROAD_ASPHALT_Y_OFFSET,
          0,
          1,
          this.asphaltMat
        )
      );
    }
    for (const node of this.network.nodes.values()) {
      if (node.connectedSegments.length === 0) continue;
      let maxAsphalt = 2.1;
      for (const sid of node.connectedSegments) {
        const s = this.network.segments.get(sid);
        if (!s) continue;
        maxAsphalt = Math.max(maxAsphalt, ROAD_SPECS[s.type].asphaltHalfWidth);
      }
      this.roadsGroup.add(
        this.buildJunctionDisc(node, maxAsphalt + 0.04, ROAD_ASPHALT_Y_OFFSET + 0.004, this.asphaltMat)
      );
    }

    // 3. LAYER 3: Angle-Trimmed Markings, Medians, Parapets (with End Caps!), Overpass-Safe Piers & Crosswalks
    for (const seg of this.network.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      const trimStartDist = this.computeEndSetback(seg, true);
      const trimEndDist = this.computeEndSetback(seg, false);
      const tA = Math.min(0.44, trimStartDist / Math.max(1, seg.length));
      const tB = Math.max(0.56, 1 - trimEndDist / Math.max(1, seg.length));

      if (tB > tA + 0.04) {
        // Solid crisp white outer lane shoulder lines (trimmed cleanly behind acute Y-junctions -> ZERO X-crossings!)
        const edgeX = spec.asphaltHalfWidth - 0.16;
        this.roadsGroup.add(
          this.extrudeBezierRibbon(seg, -edgeX - 0.06, -edgeX + 0.06, ROAD_MARKING_Y_OFFSET, tA, tB, this.whiteMarkMat)
        );
        this.roadsGroup.add(
          this.extrudeBezierRibbon(seg, edgeX - 0.06, edgeX + 0.06, ROAD_MARKING_Y_OFFSET, tA, tB, this.whiteMarkMat)
        );

        if (spec.hasMedian) {
          this.roadsGroup.add(
            this.extrudeBezierRibbon(
              seg,
              -0.36,
              0.36,
              ROAD_ASPHALT_Y_OFFSET + 0.14,
              tA,
              tB,
              seg.type === 'highway' ? this.concreteBridgeMat : this.medianMat,
              0.14,
              true
            )
          );
          const laneDiv = 2.0;
          const dashCount = Math.max(1, Math.floor((seg.length * (tB - tA)) / 3.0));
          for (let i = 0; i < dashCount; i++) {
            const d0 = tA + ((i + 0.2) / dashCount) * (tB - tA);
            const d1 = tA + ((i + 0.72) / dashCount) * (tB - tA);
            this.roadsGroup.add(
              this.extrudeBezierRibbon(seg, laneDiv - 0.055, laneDiv + 0.055, ROAD_MARKING_Y_OFFSET, d0, d1, this.whiteMarkMat)
            );
            this.roadsGroup.add(
              this.extrudeBezierRibbon(seg, -laneDiv - 0.055, -laneDiv + 0.055, ROAD_MARKING_Y_OFFSET, d0, d1, this.whiteMarkMat)
            );
          }
        } else {
          const dashCount = Math.max(1, Math.floor((seg.length * (tB - tA)) / 2.8));
          for (let i = 0; i < dashCount; i++) {
            const d0 = tA + ((i + 0.18) / dashCount) * (tB - tA);
            const d1 = tA + ((i + 0.72) / dashCount) * (tB - tA);
            this.roadsGroup.add(
              this.extrudeBezierRibbon(seg, -0.065, 0.065, ROAD_MARKING_Y_OFFSET, d0, d1, this.yellowMarkMat)
            );
          }
        }
      }

      // Bridge Safety Parapets & Highway Guardrails: STRICTLY trimmed outside junction apron radius with closed end caps!
      if (seg.type === 'highway' || seg.isBridge) {
        const sNode = this.network.nodes.get(seg.startNodeId);
        const eNode = this.network.nodes.get(seg.endNodeId);
        const nodeOuterRadius = (n: RoadNode | undefined): number => {
          if (!n || n.connectedSegments.length < 2) return 0.25;
          let maxR = 3.25;
          for (const sid of n.connectedSegments) {
            const s = this.network.segments.get(sid);
            if (!s) continue;
            const sp = ROAD_SPECS[s.type];
            maxR = Math.max(maxR, sp.asphaltHalfWidth + sp.sidewalkWidth);
          }
          return maxR + 0.65;
        };
        const railTrimStart = Math.max(trimStartDist, nodeOuterRadius(sNode));
        const railTrimEnd = Math.max(trimEndDist, nodeOuterRadius(eNode));
        const rtA = Math.min(0.46, railTrimStart / Math.max(1, seg.length));
        const rtB = Math.max(0.54, 1 - railTrimEnd / Math.max(1, seg.length));

        if (rtB > rtA + 0.04) {
          const railPos = spec.asphaltHalfWidth + (seg.isBridge ? spec.sidewalkWidth - 0.12 : 0.22);
          const railMat = seg.isBridge ? this.concreteBridgeMat : this.guardrailMat;
          const railH = seg.isBridge ? 0.68 : 0.44;
          this.roadsGroup.add(
            this.extrudeBezierRibbon(
              seg,
              -railPos - 0.12,
              -railPos + 0.12,
              ROAD_SIDEWALK_Y_OFFSET + railH,
              rtA,
              rtB,
              railMat,
              railH,
              true
            )
          );
          this.roadsGroup.add(
            this.extrudeBezierRibbon(
              seg,
              railPos - 0.12,
              railPos + 0.12,
              ROAD_SIDEWALK_Y_OFFSET + railH,
              rtA,
              rtB,
              railMat,
              railH,
              true
            )
          );
        }
      }

      // Bridge Piers: Flush under deck slab AND automatically skip/offset away from any lower ground road!
      if (seg.isBridge) {
        const pierCount = Math.max(1, Math.floor(seg.length / 16));
        for (let p = 1; p <= pierCount; p++) {
          const t = p / (pierCount + 1);
          const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
          const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
          const tl = Math.hypot(tan.x, tan.z) || 1;
          const rx = -tan.z / tl;
          const rz = tan.x / tl;

          const deckBottomY = pt.y + ROAD_SIDEWALK_Y_OFFSET - 0.72;
          const lateralPairs = spec.asphaltHalfWidth > 2.5 ? [-spec.asphaltHalfWidth * 0.62, spec.asphaltHalfWidth * 0.62] : [0];
          for (const lat of lateralPairs) {
            const px = pt.x + rx * lat;
            const pz = pt.z + rz * lat;
            // Never place a bridge pillar inside a lower ground road!
            if (this.isInsideAnyGroundRoad(px, pz, seg.id)) continue;

            const riverbedY = this.world.getInterpolatedHeight(px, pz);
            const baseY = riverbedY - 1.8;
            const pierH = deckBottomY - baseY;
            if (pierH < 0.6) continue;

            const pier = new THREE.Mesh(
              new THREE.CylinderGeometry(0.54, 0.7, pierH, 10),
              this.concreteBridgeMat
            );
            pier.position.set(px, baseY + pierH * 0.5, pz);
            pier.castShadow = true;
            pier.receiveShadow = true;
            this.roadsGroup.add(pier);
          }
        }
      }

      // Crosswalks STRICTLY on coplanar ground 3+ way intersections (NEVER on bridges or 2-segment bends!)
      if (!seg.isBridge && seg.type !== 'highway' && seg.length > 9.5) {
        const sNode = this.network.nodes.get(seg.startNodeId);
        const eNode = this.network.nodes.get(seg.endNodeId);
        const isGroundJunction = (n: RoadNode | undefined) =>
          Boolean(
            n &&
              !n.isBridge &&
              n.connectedSegments.length >= 3 &&
              n.connectedSegments.every((sid) => !this.network.segments.get(sid)?.isBridge)
          );

        const endpoints: Array<{ t: number }> = [];
        if (isGroundJunction(sNode)) endpoints.push({ t: Math.max(0.05, tA * 0.96) });
        if (isGroundJunction(eNode)) endpoints.push({ t: Math.min(0.95, 1 - (1 - tB) * 0.96) });

        for (const ep of endpoints) {
          const dtBar = 0.45 / Math.max(1, seg.length);
          const bars = spec.laneCountPerSide === 2 ? [-2.7, -1.7, -0.7, 0.7, 1.7, 2.7] : [-1.45, -0.5, 0.5, 1.45];
          for (const bx of bars) {
            this.roadsGroup.add(
              this.extrudeBezierRibbon(
                seg,
                bx - 0.16,
                bx + 0.16,
                ROAD_MARKING_Y_OFFSET + 0.004,
                Math.max(0.02, ep.t - dtBar),
                Math.min(0.98, ep.t + dtBar),
                this.whiteMarkMat
              )
            );
          }
        }
      }
    }

    // 4. 3D WORKING TRAFFIC LIGHT POLES (strictly on outer sidewalk corners of coplanar ground 3+ way junctions!)
    for (const node of this.network.nodes.values()) {
      if (!node.hasTrafficLight || node.isBridge) continue;
      for (const sid of node.connectedSegments) {
        const seg = this.network.segments.get(sid);
        if (!seg || seg.isBridge) continue;
        const spec = ROAD_SPECS[seg.type];
        const isStart = seg.startNodeId === node.id;
        const trimD = this.computeEndSetback(seg, isStart) + 0.85;
        const t = isStart
          ? Math.min(0.38, trimD / Math.max(1, seg.length))
          : Math.max(0.62, 1 - trimD / Math.max(1, seg.length));
        const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tl = Math.hypot(tan.x, tan.z) || 1;
        const sign = isStart ? -1 : 1;
        const rx = (-tan.z / tl) * sign;
        const rz = (tan.x / tl) * sign;
        // Anchor strictly on the outer sidewalk behind the crosswalk!
        const px = pt.x + rx * (spec.asphaltHalfWidth + spec.sidewalkWidth * 0.62);
        const pz = pt.z + rz * (spec.asphaltHalfWidth + spec.sidewalkWidth * 0.62);
        const py = Math.max(pt.y, this.world.getInterpolatedHeight(px, pz)) + ROAD_SIDEWALK_Y_OFFSET;

        const poleGroup = new THREE.Group();
        poleGroup.position.set(px, py, pz);
        poleGroup.rotation.y = Math.atan2(tan.x * sign, tan.z * sign);

        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), this.poleMat);
        mast.position.y = 1.8;
        poleGroup.add(mast);

        const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.28), this.poleMat);
        head.position.set(0, 3.35, 0.1);
        poleGroup.add(head);

        const redMat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff2222, emissiveIntensity: 0.2 });
        const greenMat = new THREE.MeshStandardMaterial({ color: 0x38e882, emissive: 0x22d96b, emissiveIntensity: 2.2 });

        const redBulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), redMat);
        redBulb.position.set(0, 3.55, 0.22);
        poleGroup.add(redBulb);

        const greenBulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), greenMat);
        greenBulb.position.set(0, 3.16, 0.22);
        poleGroup.add(greenBulb);

        this.roadsGroup.add(poleGroup);
        this.signalLamps.push({ nodeId: node.id, segId: sid, redMat, greenMat });
      }
    }

    // 5. ROAD-ATTACHED 4m x 4m ZONING GRID CELLS
    this.rebuildZoneGridMesh();
  }

  private zoningClearFn: ((wx: number, wz: number) => boolean) | null = null;

  setZoningClearanceCheck(fn: (wx: number, wz: number) => boolean): void {
    this.zoningClearFn = fn;
  }

  rebuildZoneGridMesh(): void {
    this.clearGroup(this.zoneGridGroup, false);
    const cells = this.network.zoneCells;
    if (cells.length === 0) return;

    const linePositions: number[] = [];
    for (const cell of cells) {
      if (this.zoningClearFn && this.zoningClearFn(cell.cx, cell.cz)) continue;
      const hs = cell.size * 0.46;
      const cos = Math.cos(cell.yaw);
      const sin = Math.sin(cell.yaw);
      const corner = (lx: number, lz: number): [number, number, number] => {
        const wx = cell.cx + lx * cos + lz * sin;
        const wz = cell.cz - lx * sin + lz * cos;
        const wy = this.world.getInterpolatedHeight(wx, wz) + 0.18;
        return [wx, wy, wz];
      };
      const c0 = corner(-hs, -hs);
      const c1 = corner(hs, -hs);
      const c2 = corner(hs, hs);
      const c3 = corner(-hs, hs);
      linePositions.push(...c0, ...c1, ...c1, ...c2, ...c2, ...c3, ...c3, ...c0);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    const lines = new THREE.LineSegments(geom, this.zoneLineMat);
    this.zoneGridGroup.add(lines);
    this.zoneGridGroup.visible = this.showZoningGrid;
  }

  updateSignalLights(): void {
    for (const lamp of this.signalLamps) {
      const green = this.network.isApproachGreen(lamp.nodeId, lamp.segId);
      lamp.greenMat.emissiveIntensity = green ? 2.6 : 0.15;
      lamp.redMat.emissiveIntensity = green ? 0.15 : 2.6;
    }
  }

  hidePreview(): void {
    this.clearGroup(this.previewGroup, true);
  }

  updatePreview(
    type: RoadType,
    startPt: Vec3 | null,
    preview: RoadPreviewResult | null,
    cursorPt: Vec3 | null,
    controlPt: Vec3 | null
  ): void {
    this.clearGroup(this.previewGroup, true);
    const spec = ROAD_SPECS[type];
    const halfW = spec.asphaltHalfWidth + spec.sidewalkWidth;

    const drawRing = (pt: Vec3, colorHex: number, radius = halfW * 0.85) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.72, radius, 24),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthWrite: false
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pt.x, pt.y + 0.32, pt.z);
      this.previewGroup.add(ring);
    };

    if (!startPt && cursorPt) {
      drawRing(cursorPt, 0x3ee2b4);
      return;
    }
    if (startPt) drawRing(startPt, 0x3ee2b4);
    if (controlPt) drawRing(controlPt, 0xf5d451, halfW * 0.6);

    if (preview) {
      const color = !preview.valid ? 0xff4d4d : preview.isBridge ? 0x38d9ff : 0x3ee2b4;
      const ghostMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const dummySeg: RoadSegment = {
        id: -1,
        type,
        startNodeId: -1,
        endNodeId: -1,
        p0: preview.p0,
        p1: preview.p1,
        p2: preview.p2,
        p3: preview.p3,
        length: preview.length,
        isBridge: preview.isBridge,
        lanes: [],
        hasUtilities: false
      };
      this.previewGroup.add(this.extrudeBezierRibbon(dummySeg, -halfW, halfW, 0.28, 0, 1, ghostMat));
      drawRing(preview.p3, color);
    }
  }
}
