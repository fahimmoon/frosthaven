import * as THREE from 'three';
import {
  evalCubicBezier,
  evalCubicBezierTangent,
  ROAD_ASPHALT_Y_OFFSET,
  ROAD_MARKING_Y_OFFSET,
  ROAD_SIDEWALK_Y_OFFSET,
  ROAD_SPECS,
  RoadNetwork,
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
 * - Exact bilinear terrain height sampling every 1.25m + polygonOffset (zero z-fighting or grass clipping!)
 * - Complete solid 3D extruded Bridge Decks (asphalt, sidewalks, underside slab, fascia walls & parapets)
 *   supported by riverbed piers terminating strictly flush underneath the bridge deck slab!
 * - Seamless stitched junctions, crosswalks, markings, 3D traffic signals & terrain-hugging zoning grid!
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
   * Extrudes a solid curved ribbon along a cubic Bezier between lateral offsets [offsetL, offsetR]
   * (where offsetL < offsetR along right-normal r = (-uz, ux)).
   *
   * WINDING PROOF (Three.js Right-Handed Y-Up):
   *   a = (i, offsetL), b = (i, offsetR), c = (i+1, offsetL), d = (i+1, offsetR)
   *   (b - a) is along +r = (-uz, 0, ux)
   *   (c - a) is along +u = (ux, 0, uz)
   *   (b - a) × (c - a) = (0, ux^2 + uz^2, 0) = (0, +1, 0) -> GUARANTEED UPWARD +Y NORMAL!
   */
  private extrudeBezierRibbon(
    seg: RoadSegment,
    offsetL: number,
    offsetR: number,
    yOffset: number,
    tStart: number,
    tEnd: number,
    mat: THREE.Material,
    thickness = 0
  ): THREE.Mesh {
    const subLen = Math.max(0.5, seg.length * (tEnd - tStart));
    const steps = Math.max(4, Math.ceil(subLen / 1.25));
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= steps; i++) {
      const t = tStart + (tEnd - tStart) * (i / steps);
      const p = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
      const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
      const tl = Math.hypot(tan.x, tan.z) || 1;
      const rx = -tan.z / tl;
      const rz = tan.x / tl;

      const lx = p.x + rx * offsetL;
      const lz = p.z + rz * offsetL;
      const rvx = p.x + rx * offsetR;
      const rvz = p.z + rz * offsetR;

      const ly = seg.isBridge
        ? p.y + yOffset
        : this.world.getInterpolatedHeight(lx, lz) + yOffset;
      const ry = seg.isBridge
        ? p.y + yOffset
        : this.world.getInterpolatedHeight(rvx, rvz) + yOffset;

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

    // Solid 3D extruded underside + left/right fascia walls + end caps for bridges, parapets & medians!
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
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = seg.isBridge || thickness > 0.18;
    return mesh;
  }

  /**
   * Builds a terrain-conforming seamless junction hub disc using exact bilinear terrain height
   * so nodes blend smoothly into every connecting segment with zero grass poking through!
   */
  private buildJunctionDisc(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    yOffset: number,
    isBridge: boolean,
    mat: THREE.Material
  ): THREE.Mesh {
    const segs = 28;
    const baseY = isBridge ? cy + yOffset : this.world.getInterpolatedHeight(cx, cz) + yOffset;
    const positions: number[] = [cx, baseY, cz];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const vx = cx + Math.cos(a) * radius;
      const vz = cz + Math.sin(a) * radius;
      const vy = isBridge ? cy + yOffset : this.world.getInterpolatedHeight(vx, vz) + yOffset;
      positions.push(vx, vy, vz);
      if (i < segs) {
        // Verified +Y upward winding
        indices.push(0, i + 2, i + 1);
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
   * Rebuilds all procedural Bezier roads, stitched intersections, solid 3D bridges,
   * riverbed piers, traffic signals, and terrain-conforming zoning grid cells!
   */
  rebuildAll(): void {
    this.clearGroup(this.roadsGroup, false);
    this.clearGroup(this.zoneGridGroup, false);
    this.signalLamps.length = 0;

    // 1. LAYER 1: Sidewalks, Structural Bridge Deck Slabs & Outer Junction Concrete Aprons
    for (const seg of this.network.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      const totalHalf = spec.asphaltHalfWidth + spec.sidewalkWidth;
      if (seg.isBridge) {
        // Complete solid 3D concrete bridge deck slab (top at +0.10, bottom at -0.62)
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
        this.roadsGroup.add(
          this.extrudeBezierRibbon(
            seg,
            -totalHalf,
            totalHalf,
            ROAD_SIDEWALK_Y_OFFSET,
            0,
            1,
            this.sidewalkMat
          )
        );
      }
    }
    for (const node of this.network.nodes.values()) {
      if (node.connectedSegments.length === 0) continue;
      let maxTotal = 3.25;
      for (const sid of node.connectedSegments) {
        const s = this.network.segments.get(sid);
        if (!s) continue;
        const sp = ROAD_SPECS[s.type];
        maxTotal = Math.max(maxTotal, sp.asphaltHalfWidth + sp.sidewalkWidth);
      }
      this.roadsGroup.add(
        this.buildJunctionDisc(
          node.x,
          node.y,
          node.z,
          maxTotal,
          ROAD_SIDEWALK_Y_OFFSET + 0.004,
          node.isBridge,
          node.isBridge ? this.concreteBridgeMat : this.sidewalkMat
        )
      );
    }

    // 2. LAYER 2: Seamless Asphalt Carriageways & Stitched Intersection Hubs (+0.15)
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
        this.buildJunctionDisc(
          node.x,
          node.y,
          node.z,
          maxAsphalt + 0.03,
          ROAD_ASPHALT_Y_OFFSET + 0.004,
          node.isBridge,
          this.asphaltMat
        )
      );
    }

    // 3. LAYER 3: Markings, Medians, Bridge Parapets & Flush Riverbed Piers, Crosswalks & Signals
    for (const seg of this.network.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      const trimDist = Math.min(seg.length * 0.3, spec.asphaltHalfWidth + 1.3);
      const tA = trimDist / Math.max(1, seg.length);
      const tB = 1 - tA;

      if (tB > tA + 0.04) {
        // Solid crisp white outer lane shoulder lines
        const edgeX = spec.asphaltHalfWidth - 0.16;
        this.roadsGroup.add(
          this.extrudeBezierRibbon(seg, -edgeX - 0.06, -edgeX + 0.06, ROAD_MARKING_Y_OFFSET, tA, tB, this.whiteMarkMat)
        );
        this.roadsGroup.add(
          this.extrudeBezierRibbon(seg, edgeX - 0.06, edgeX + 0.06, ROAD_MARKING_Y_OFFSET, tA, tB, this.whiteMarkMat)
        );

        if (spec.hasMedian) {
          // Raised landscaped arterial median or concrete highway divider
          this.roadsGroup.add(
            this.extrudeBezierRibbon(
              seg,
              -0.36,
              0.36,
              ROAD_ASPHALT_Y_OFFSET + 0.14,
              tA,
              tB,
              seg.type === 'highway' ? this.concreteBridgeMat : this.medianMat,
              0.14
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
          // Dashed golden-amber center divider for 2-lane local streets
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

      // Highway steel guardrails or Bridge safety parapet walls
      if (seg.type === 'highway' || seg.isBridge) {
        const railPos = spec.asphaltHalfWidth + (seg.isBridge ? spec.sidewalkWidth - 0.12 : 0.22);
        const railMat = seg.isBridge ? this.concreteBridgeMat : this.guardrailMat;
        const railH = seg.isBridge ? 0.68 : 0.44;
        this.roadsGroup.add(
          this.extrudeBezierRibbon(
            seg,
            -railPos - 0.12,
            -railPos + 0.12,
            ROAD_SIDEWALK_Y_OFFSET + railH,
            0,
            1,
            railMat,
            railH
          )
        );
        this.roadsGroup.add(
          this.extrudeBezierRibbon(
            seg,
            railPos - 0.12,
            railPos + 0.12,
            ROAD_SIDEWALK_Y_OFFSET + railH,
            0,
            1,
            railMat,
            railH
          )
        );
      }

      // Bridge Piers: start deep in riverbed and terminate STRICTLY FLUSH under the deck slab (-0.62)!
      if (seg.isBridge) {
        const pierCount = Math.max(1, Math.floor(seg.length / 16));
        for (let p = 1; p <= pierCount; p++) {
          const t = p / (pierCount + 1);
          const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
          const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
          const tl = Math.hypot(tan.x, tan.z) || 1;
          const rx = -tan.z / tl;
          const rz = tan.x / tl;

          // Deck underside is at pt.y + ROAD_SIDEWALK_Y_OFFSET - 0.72 = pt.y - 0.62
          const deckBottomY = pt.y + ROAD_SIDEWALK_Y_OFFSET - 0.72;
          const lateralPairs = spec.asphaltHalfWidth > 2.5 ? [-spec.asphaltHalfWidth * 0.62, spec.asphaltHalfWidth * 0.62] : [0];
          for (const lat of lateralPairs) {
            const px = pt.x + rx * lat;
            const pz = pt.z + rz * lat;
            const riverbedY = this.world.getInterpolatedHeight(px, pz);
            const baseY = riverbedY - 1.8;
            const pierH = deckBottomY - baseY;
            if (pierH < 0.6) continue;

            const pier = new THREE.Mesh(
              new THREE.CylinderGeometry(0.54, 0.7, pierH, 10),
              this.concreteBridgeMat
            );
            // Exact center so top of cylinder = baseY + pierH = deckBottomY (ZERO poke-through!)
            pier.position.set(px, baseY + pierH * 0.5, pz);
            pier.castShadow = true;
            pier.receiveShadow = true;
            this.roadsGroup.add(pier);
          }
        }
      }

      // Crisp White Zebra Crosswalks at 3-way & 4-way intersections
      if (seg.type !== 'highway' && seg.length > 9.5) {
        const sNode = this.network.nodes.get(seg.startNodeId);
        const eNode = this.network.nodes.get(seg.endNodeId);
        const endpoints: Array<{ t: number }> = [];
        if (sNode && sNode.connectedSegments.length >= 3) endpoints.push({ t: tA * 0.92 });
        if (eNode && eNode.connectedSegments.length >= 3) endpoints.push({ t: 1 - tA * 0.92 });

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

    // 4. 3D WORKING TRAFFIC LIGHT POLES AT SIGNALIZED INTERSECTIONS
    for (const node of this.network.nodes.values()) {
      if (!node.hasTrafficLight) continue;
      for (const sid of node.connectedSegments) {
        const seg = this.network.segments.get(sid);
        if (!seg) continue;
        const spec = ROAD_SPECS[seg.type];
        const isStart = seg.startNodeId === node.id;
        const t = isStart
          ? Math.min(0.3, (spec.asphaltHalfWidth + 1.8) / seg.length)
          : Math.max(0.7, 1 - (spec.asphaltHalfWidth + 1.8) / seg.length);
        const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tl = Math.hypot(tan.x, tan.z) || 1;
        const sign = isStart ? -1 : 1;
        const rx = (-tan.z / tl) * sign;
        const rz = (tan.x / tl) * sign;
        const px = pt.x + rx * (spec.asphaltHalfWidth + 0.75);
        const pz = pt.z + rz * (spec.asphaltHalfWidth + 0.75);
        const py = seg.isBridge
          ? pt.y + ROAD_SIDEWALK_Y_OFFSET
          : this.world.getInterpolatedHeight(px, pz) + ROAD_SIDEWALK_Y_OFFSET;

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

    // 5. ROAD-ATTACHED 4m x 4m ZONING GRID CELLS (exact bilinear corner terrain height!)
    this.rebuildZoneGridMesh();
  }

  private rebuildZoneGridMesh(): void {
    const cells = this.network.zoneCells;
    if (cells.length === 0) return;

    const linePositions: number[] = [];
    for (const cell of cells) {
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
