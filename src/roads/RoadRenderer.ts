import * as THREE from 'three';
import {
  evalCubicBezier,
  evalCubicBezierTangent,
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
 * - Extrudes curved 2D cross-section profiles smoothly along cubic Bezier segments
 * - Automatically stitches 3-way/4-way junctions, zebra crosswalks, and working 3D traffic signals
 * - Builds concrete & steel bridges with deep riverbed piers when crossing Karakoram rivers
 * - Renders road-attached 4m x 4m zoning grid cells & live curved ghost preview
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

  // Shared PBR Materials
  private readonly asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x2b313a,
    roughness: 0.86,
    metalness: 0.06
  });
  private readonly sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xbac3cc,
    roughness: 0.8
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
    roughness: 0.45
  });
  private readonly whiteMarkMat = new THREE.MeshStandardMaterial({
    color: 0xf0f5fa,
    roughness: 0.48
  });
  private readonly poleMat = new THREE.MeshStandardMaterial({
    color: 0x222933,
    roughness: 0.4,
    metalness: 0.75
  });
  private readonly zoneLineMat = new THREE.LineBasicMaterial({
    color: 0x62f2d2,
    transparent: true,
    opacity: 0.58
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
   * Extrudes a smooth curved ribbon strip along a cubic Bezier between lateral offsets [offsetL, offsetR]
   * and parameter range [tStart, tEnd], hugging terrain for ground segments or following Bezier Y for bridges!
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
    const subLen = seg.length * (tEnd - tStart);
    const steps = Math.max(4, Math.ceil(subLen / 1.8));
    const positions: number[] = [];
    const normals: number[] = [];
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

      const ly = seg.isBridge ? p.y + yOffset : this.world.sampleAtWorld(lx, lz).height + yOffset;
      const ry = seg.isBridge ? p.y + yOffset : this.world.sampleAtWorld(rvx, rvz).height + yOffset;

      positions.push(lx, ly, lz, rvx, ry, rvz);
      normals.push(0, 1, 0, 0, 1, 0);

      if (i < steps) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    // Optional solid extruded underside box skirt for elevated bridges & raised medians!
    if (thickness > 0) {
      const baseCount = (steps + 1) * 2;
      for (let i = 0; i <= steps; i++) {
        const lx = positions[i * 6];
        const ly = positions[i * 6 + 1] - thickness;
        const lz = positions[i * 6 + 2];
        const rvx = positions[i * 6 + 3];
        const ry = positions[i * 6 + 4] - thickness;
        const rvz = positions[i * 6 + 5];
        positions.push(lx, ly, lz, rvx, ry, rvz);
        normals.push(0, -1, 0, 0, -1, 0);
      }
      for (let i = 0; i < steps; i++) {
        const tl = i * 2;
        const tr = tl + 1;
        const ntl = tl + 2;
        const ntr = tl + 3;
        const bl = baseCount + tl;
        const br = baseCount + tr;
        const nbl = baseCount + ntl;
        const nbr = baseCount + ntr;
        // Left wall
        indices.push(tl, bl, ntl, bl, nbl, ntl);
        // Right wall
        indices.push(tr, ntr, br, br, ntr, nbr);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = seg.isBridge || thickness > 0.2;
    return mesh;
  }

  private buildJunctionDisc(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    yOffset: number,
    isBridge: boolean,
    mat: THREE.Material
  ): THREE.Mesh {
    const segs = 22;
    const baseY = isBridge ? cy + yOffset : this.world.sampleAtWorld(cx, cz).height + yOffset;
    const positions: number[] = [cx, baseY, cz];
    const normals: number[] = [0, 1, 0];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const vx = cx + Math.cos(a) * radius;
      const vz = cz + Math.sin(a) * radius;
      const vy = isBridge ? cy + yOffset : this.world.sampleAtWorld(vx, vz).height + yOffset;
      positions.push(vx, vy, vz);
      normals.push(0, 1, 0);
      if (i < segs) indices.push(0, i + 2, i + 1);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setIndex(indices);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Rebuilds all procedural Bezier roads, stitched intersections, bridges, traffic signals & zoning cells!
   */
  rebuildAll(): void {
    this.clearGroup(this.roadsGroup, false);
    this.clearGroup(this.zoneGridGroup, false);
    this.signalLamps.length = 0;

    // 1. LAYER 1: Sidewalks & Outer Junction Concrete Aprons (y + 0.08)
    for (const seg of this.network.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      const totalHalf = spec.asphaltHalfWidth + spec.sidewalkWidth;
      if (seg.isBridge) {
        this.roadsGroup.add(
          this.extrudeBezierRibbon(seg, -totalHalf, totalHalf, 0.06, 0, 1, this.concreteBridgeMat, 0.7)
        );
      } else {
        this.roadsGroup.add(
          this.extrudeBezierRibbon(seg, -totalHalf, totalHalf, 0.08, 0, 1, this.sidewalkMat)
        );
      }
    }
    for (const node of this.network.nodes.values()) {
      if (node.connectedSegments.length === 0) continue;
      let maxTotal = 3.2;
      for (const sid of node.connectedSegments) {
        const s = this.network.segments.get(sid);
        if (!s) continue;
        const sp = ROAD_SPECS[s.type];
        maxTotal = Math.max(maxTotal, sp.asphaltHalfWidth + sp.sidewalkWidth);
      }
      this.roadsGroup.add(
        this.buildJunctionDisc(node.x, node.y, node.z, maxTotal, 0.085, node.isBridge, this.sidewalkMat)
      );
    }

    // 2. LAYER 2: Seamless Asphalt Carriageways & Stitched Intersection Hubs (y + 0.13)
    for (const seg of this.network.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      this.roadsGroup.add(
        this.extrudeBezierRibbon(seg, -spec.asphaltHalfWidth, spec.asphaltHalfWidth, 0.13, 0, 1, this.asphaltMat)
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
        this.buildJunctionDisc(node.x, node.y, node.z, maxAsphalt + 0.04, 0.135, node.isBridge, this.asphaltMat)
      );
    }

    // 3. LAYER 3: Lane Markings, Medians, Bridge Parapets & Piers, Crosswalks & 3D Traffic Lights!
    for (const seg of this.network.segments.values()) {
      const spec = ROAD_SPECS[seg.type];
      const trimDist = Math.min(seg.length * 0.32, spec.asphaltHalfWidth + 1.4);
      const tA = trimDist / Math.max(1, seg.length);
      const tB = 1 - tA;

      if (tB > tA + 0.04) {
        // Solid outer white lane shoulder lines
        const edgeX = spec.asphaltHalfWidth - 0.16;
        this.roadsGroup.add(this.extrudeBezierRibbon(seg, -edgeX - 0.06, -edgeX + 0.06, 0.155, tA, tB, this.whiteMarkMat));
        this.roadsGroup.add(this.extrudeBezierRibbon(seg, edgeX - 0.06, edgeX + 0.06, 0.155, tA, tB, this.whiteMarkMat));

        if (spec.hasMedian) {
          // Raised landscaped arterial median or highway barrier!
          this.roadsGroup.add(
            this.extrudeBezierRibbon(
              seg,
              -0.36,
              0.36,
              0.24,
              tA,
              tB,
              seg.type === 'highway' ? this.concreteBridgeMat : this.medianMat,
              0.12
            )
          );
          // Dashed white lane divider between inner & outer lane on each side
          const laneDiv = 2.0;
          const dashCount = Math.max(1, Math.floor((seg.length * (tB - tA)) / 3.0));
          for (let i = 0; i < dashCount; i++) {
            const d0 = tA + ((i + 0.2) / dashCount) * (tB - tA);
            const d1 = tA + ((i + 0.72) / dashCount) * (tB - tA);
            this.roadsGroup.add(this.extrudeBezierRibbon(seg, laneDiv - 0.05, laneDiv + 0.05, 0.155, d0, d1, this.whiteMarkMat));
            this.roadsGroup.add(this.extrudeBezierRibbon(seg, -laneDiv - 0.05, -laneDiv + 0.05, 0.155, d0, d1, this.whiteMarkMat));
          }
        } else {
          // Dashed golden-amber center divider for 2-lane local streets
          const dashCount = Math.max(1, Math.floor((seg.length * (tB - tA)) / 2.8));
          for (let i = 0; i < dashCount; i++) {
            const d0 = tA + ((i + 0.18) / dashCount) * (tB - tA);
            const d1 = tA + ((i + 0.72) / dashCount) * (tB - tA);
            this.roadsGroup.add(this.extrudeBezierRibbon(seg, -0.065, 0.065, 0.155, d0, d1, this.yellowMarkMat));
          }
        }
      }

      // Highway steel guardrails or Bridge safety parapet walls + concrete piers!
      if (seg.type === 'highway' || seg.isBridge) {
        const railPos = spec.asphaltHalfWidth + (seg.isBridge ? spec.sidewalkWidth - 0.12 : 0.22);
        const railMat = seg.isBridge ? this.concreteBridgeMat : this.guardrailMat;
        const railH = seg.isBridge ? 0.65 : 0.42;
        this.roadsGroup.add(this.extrudeBezierRibbon(seg, -railPos - 0.12, -railPos + 0.12, 0.12 + railH, 0, 1, railMat, railH));
        this.roadsGroup.add(this.extrudeBezierRibbon(seg, railPos - 0.12, railPos + 0.12, 0.12 + railH, 0, 1, railMat, railH));
      }

      if (seg.isBridge) {
        // Place sturdy concrete bridge piers anchored down into the Karakoram riverbed every ~16m!
        const pierCount = Math.max(1, Math.floor(seg.length / 16));
        for (let p = 1; p <= pierCount; p++) {
          const t = p / (pierCount + 1);
          const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
          const groundY = this.world.sampleAtWorld(pt.x, pt.z).height;
          const pierH = Math.max(1.5, pt.y - groundY + 1.0);
          const pier = new THREE.Mesh(
            new THREE.CylinderGeometry(0.62, 0.78, pierH, 10),
            this.concreteBridgeMat
          );
          pier.position.set(pt.x, groundY + pierH * 0.5 - 0.6, pt.z);
          pier.castShadow = true;
          pier.receiveShadow = true;
          this.roadsGroup.add(pier);
        }
      }

      // Zebra Crosswalks at intersections (for non-highway streets!)
      if (seg.type !== 'highway' && seg.length > 9.5) {
        const sNode = this.network.nodes.get(seg.startNodeId);
        const eNode = this.network.nodes.get(seg.endNodeId);
        const endpoints: Array<{ isStart: boolean; t: number }> = [];
        if (sNode && sNode.connectedSegments.length >= 3) endpoints.push({ isStart: true, t: tA * 0.92 });
        if (eNode && eNode.connectedSegments.length >= 3) endpoints.push({ isStart: false, t: 1 - tA * 0.92 });

        for (const ep of endpoints) {
          const dtBar = 0.45 / Math.max(1, seg.length);
          const bars = spec.laneCountPerSide === 2 ? [-2.7, -1.7, -0.7, 0.7, 1.7, 2.7] : [-1.45, -0.5, 0.5, 1.45];
          for (const bx of bars) {
            this.roadsGroup.add(
              this.extrudeBezierRibbon(
                seg,
                bx - 0.16,
                bx + 0.16,
                0.158,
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
        const t = isStart ? Math.min(0.3, (spec.asphaltHalfWidth + 1.8) / seg.length) : Math.max(0.7, 1 - (spec.asphaltHalfWidth + 1.8) / seg.length);
        const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tl = Math.hypot(tan.x, tan.z) || 1;
        const sign = isStart ? -1 : 1; // Right-hand curb for traffic approaching the node!
        const rx = (-tan.z / tl) * sign;
        const rz = (tan.x / tl) * sign;
        const px = pt.x + rx * (spec.asphaltHalfWidth + 0.75);
        const pz = pt.z + rz * (spec.asphaltHalfWidth + 0.75);
        const py = seg.isBridge ? pt.y : this.world.sampleAtWorld(px, pz).height;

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

    // 5. ROAD-ATTACHED 4m x 4m ZONING GRID CELLS OVERLAY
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
        const wy = this.world.sampleAtWorld(wx, wz).height + 0.16;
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

  /**
   * Syncs live red/green emissive glow on all 3D traffic light poles every frame!
   */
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

  /**
   * Live 3D Curved Ghost Road Preview (Green = ground road, Cyan = auto-bridge over river, Red = invalid!)
   */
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

    if (startPt) {
      drawRing(startPt, 0x3ee2b4);
    }
    if (controlPt) {
      drawRing(controlPt, 0xf5d451, halfW * 0.6);
    }

    if (preview) {
      const color = !preview.valid ? 0xff4d4d : preview.isBridge ? 0x38d9ff : 0x3ee2b4;
      const ghostMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.42,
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
