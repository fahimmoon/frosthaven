import * as THREE from 'three';
import { InfoViewMode, WorldGrid } from './WorldGrid';

/**
 * Renders the Northern Pakistan Karakoram Valley 3D world from WorldGrid:
 * - Single high-res 3D Terrain Mesh with custom anti-aliased Topographic Contour Line shader
 * - Live Info-View Overlays (Normal, Contours & Slope, Water & Flow, Natural Resources, Wind, Land Value)
 * - Real-time Dynamic 3D Glacial River Water Mesh driven by 2D Shallow-Water Physics
 * - 1,100+ Instanced Himalayan Deodar Cedar & Pine Forest Trees (2 draw calls, 60 FPS)
 * - 5x5 Purchasable Map Tile Grid & Live Terrain-Hugging Terraforming Brush Ring
 */
export class TerrainRenderer {
  readonly group = new THREE.Group();
  readonly terrainMesh: THREE.Mesh;
  readonly waterMesh: THREE.Mesh;

  private readonly grid: WorldGrid;
  private readonly terrainGeom: THREE.PlaneGeometry;
  private readonly waterGeom: THREE.PlaneGeometry;
  private readonly tileOverlayGroup = new THREE.Group();
  private readonly brushRing: THREE.LineLoop;
  private readonly brushRingGeom: THREE.BufferGeometry;
  private readonly forestGroup = new THREE.Group();

  private contourUniform = { value: 0.0 };
  private currentView: InfoViewMode = 'normal';
  private showTileOverlay = false;

  // Pre-allocated colors (zero per-frame GC churn)
  private readonly cBedRock = new THREE.Color('#4a4e52');
  private readonly cGravelBank = new THREE.Color('#9c9586');
  private readonly cValleyGrass = new THREE.Color('#5a8f49');
  private readonly cTerraceLush = new THREE.Color('#74a654');
  private readonly cAlpineSlope = new THREE.Color('#7d7c58');
  private readonly cKarakoramRock = new THREE.Color('#525861');
  private readonly cHighCliff = new THREE.Color('#3c414a');
  private readonly cGlacialSnow = new THREE.Color('#eef5fc');
  private readonly cTmp = new THREE.Color();

  // Water palette (glacier-fed Hunza / Swat River turquoise -> deep gorge teal -> whitewater rapids)
  private readonly cShallowWater = new THREE.Color('#42b8c9');
  private readonly cDeepWater = new THREE.Color('#165a7a');
  private readonly cFoam = new THREE.Color('#e8f7fc');

  constructor(grid: WorldGrid) {
    this.grid = grid;
    const N = grid.gridSize;

    // 1. 3D TERRAIN MESH WITH ANTI-ALIASED TOPOGRAPHIC CONTOUR LINES SHADER
    this.terrainGeom = new THREE.PlaneGeometry(grid.worldSize, grid.worldSize, N - 1, N - 1);
    this.terrainGeom.rotateX(-Math.PI / 2);
    this.terrainGeom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(grid.count * 3), 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.03
    });

    // Inject Cities: Skylines-style crisp topographic contour lines directly in the fragment shader!
    terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uContourOpacity = this.contourUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying float vWorldElev;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvWorldElev = position.y;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uContourOpacity;\nvarying float vWorldElev;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          if (uContourOpacity > 0.01) {
            float minorStep = 1.5;
            float majorStep = 7.5;
            float fMinor = abs(fract(vWorldElev / minorStep - 0.5) - 0.5) / max(0.0001, fwidth(vWorldElev / minorStep));
            float fMajor = abs(fract(vWorldElev / majorStep - 0.5) - 0.5) / max(0.0001, fwidth(vWorldElev / majorStep));
            float minorLine = 1.0 - smoothstep(0.65, 1.45, fMinor);
            float majorLine = 1.0 - smoothstep(0.9, 1.95, fMajor);
            float cStrength = max(minorLine * 0.38, majorLine * 0.78) * uContourOpacity;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.14, 0.12), cStrength);
          }`
        );
    };

    this.terrainMesh = new THREE.Mesh(this.terrainGeom, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.castShadow = true;
    this.group.add(this.terrainMesh);

    // 2. REAL-TIME DYNAMIC 3D GLACIAL WATER MESH (with smooth feathered shoreline alpha fade!)
    this.waterGeom = new THREE.PlaneGeometry(grid.worldSize, grid.worldSize, N - 1, N - 1);
    this.waterGeom.rotateX(-Math.PI / 2);
    this.waterGeom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(grid.count * 3), 3));
    this.waterGeom.setAttribute('aWaterDepth', new THREE.BufferAttribute(new Float32Array(grid.count), 1));

    const waterMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.14,
      metalness: 0.28,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    });
    waterMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float aWaterDepth;\nvarying float vWDepth;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWDepth = aWaterDepth;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vWDepth;`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Smooth depth-based shoreline feathering over pebbled riverbed (#7E786C) to eliminate sawtooth edges
          float shoreBlend = smoothstep(0.05, 0.55, vWDepth);
          diffuseColor.rgb = mix(vec3(0.494, 0.471, 0.424), diffuseColor.rgb, shoreBlend);
          diffuseColor.a = smoothstep(0.05, 0.85, vWDepth) * 0.92;`
        );
    };
    this.waterMesh = new THREE.Mesh(this.waterGeom, waterMat);
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);

    // 3. HIMALAYAN DEODAR CEDAR & PINE FORESTS (InstancedMesh)
    this.group.add(this.forestGroup);

    // 4. 5x5 PURCHASABLE MAP TILES OVERLAY
    this.group.add(this.tileOverlayGroup);
    this.rebuildTileOverlay();
    this.tileOverlayGroup.visible = false;

    // 5. LIVE 3D TERRAIN-HUGGING TERRAFORMING BRUSH RING
    const ringPts = new Float32Array(48 * 3);
    this.brushRingGeom = new THREE.BufferGeometry();
    this.brushRingGeom.setAttribute('position', new THREE.BufferAttribute(ringPts, 3));
    this.brushRing = new THREE.LineLoop(
      this.brushRingGeom,
      new THREE.LineBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.92 })
    );
    this.brushRing.visible = false;
    this.group.add(this.brushRing);

    this.syncTerrainGeometry();
    this.syncWaterGeometry(0);
    this.rebuildForests();
  }

  setInfoView(mode: InfoViewMode): void {
    this.currentView = mode;
    this.recolorTerrain();
  }

  setContourOpacity(opacity: number): void {
    this.contourUniform.value = opacity;
  }

  setTileOverlayVisible(visible: boolean): void {
    this.showTileOverlay = visible;
    this.tileOverlayGroup.visible = visible;
    if (visible) this.rebuildTileOverlay();
  }

  isTileOverlayVisible(): boolean {
    return this.showTileOverlay;
  }

  /**
   * Synchronizes the 3D terrain mesh vertices & normals from WorldGrid.height,
   * and repaints vertex colors for the active Info View!
   */
  syncTerrainGeometry(): void {
    const pos = this.terrainGeom.attributes.position as THREE.BufferAttribute;
    const h = this.grid.height;
    for (let i = 0; i < this.grid.count; i++) {
      pos.setY(i, h[i]);
    }
    pos.needsUpdate = true;
    this.terrainGeom.computeVertexNormals();
    this.recolorTerrain();
    if (this.showTileOverlay) this.rebuildTileOverlay();
  }

  /**
   * Paints either the natural Northern Pakistan Karakoram Valley biome or any live
   * Cities: Skylines Data Grid overlay directly onto the 3D terrain mesh!
   */
  recolorTerrain(): void {
    const col = this.terrainGeom.attributes.color as THREE.BufferAttribute;
    const g = this.grid;
    const view = this.currentView;

    for (let i = 0; i < g.count; i++) {
      const h = g.height[i];
      const s = g.slope[i];
      const wd = g.waterDepth[i];
      const c = this.cTmp;

      if (view === 'normal') {
        // Authentic Northern Pakistan (Hunza / Swat / Karakoram) elevation + slope biome palette!
        if (wd > 0.08) {
          c.copy(this.cBedRock).lerp(this.cGravelBank, 0.25);
        } else if (h < 5.6 && s < 0.35) {
          c.copy(this.cGravelBank).lerp(this.cValleyGrass, THREE.MathUtils.clamp((h - 3.6) / 2.0, 0, 1));
        } else {
          // Fertile emerald valley floor -> lush terraces -> golden alpine foothills
          const fertT = g.fertile[i];
          c.copy(this.cValleyGrass).lerp(this.cTerraceLush, fertT * 0.85);
          if (h > 11.0) {
            c.lerp(this.cAlpineSlope, THREE.MathUtils.clamp((h - 11.0) / 8.0, 0, 1) * 0.72);
          }
        }
        // Steep rocky Karakoram cliffs
        if (s > 0.36) {
          const cliffT = THREE.MathUtils.clamp((s - 0.36) / 0.55, 0, 1);
          c.lerp(h > 16 ? this.cHighCliff : this.cKarakoramRock, cliffT * 0.92);
        }
        // Crisp sunlit Karakoram glacial snowcaps on high peaks (y > 21m, softer on sheer cliffs)
        if (h > 20.5) {
          const snowT = THREE.MathUtils.clamp((h - 20.5) / 7.5, 0, 1) * THREE.MathUtils.clamp(1.25 - s * 0.65, 0.25, 1);
          c.lerp(this.cGlacialSnow, snowT);
        }
      } else if (view === 'contours') {
        // Cities: Skylines Slope & Contour Analysis (green = buildable, amber = moderate, red = steep cliff)
        if (wd > 0.08) {
          c.set('#385a73');
        } else if (s < 0.16) {
          c.set('#469e52').lerp(new THREE.Color('#6ec468'), 1 - s / 0.16);
        } else if (s < 0.42) {
          c.set('#d9b44a').lerp(new THREE.Color('#d97836'), (s - 0.16) / 0.26);
        } else {
          c.set('#c44536').lerp(new THREE.Color('#6e2320'), Math.min(1, (s - 0.42) / 0.6));
        }
      } else if (view === 'water') {
        // Groundwater table + River current speed overlay
        const gw = g.groundwater[i];
        c.set('#d2d8de').lerp(new THREE.Color('#2874b8'), gw * 0.85);
        if (wd > 0.05) {
          const spd = Math.min(1, Math.hypot(g.velX[i], g.velZ[i]) * 1.4);
          c.set('#1c88b8').lerp(new THREE.Color('#6cf0ff'), spd);
        }
      } else if (view === 'resources') {
        // Cities: Skylines Natural Resource Masks (Fertile = Yellow-Green, Forest = Deep Emerald, Ore = Blue, Oil = Charcoal)
        c.set('#c8ced4');
        if (g.fertile[i] > 0.25) c.lerp(new THREE.Color('#b8d638'), g.fertile[i] * 0.9);
        if (g.forest[i] > 0.28) c.lerp(new THREE.Color('#1f6e3a'), g.forest[i] * 0.9);
        if (g.ore[i] > 0.12) c.lerp(new THREE.Color('#3b73c9'), Math.min(1, g.ore[i] * 1.2));
        if (g.oil[i] > 0.12) c.lerp(new THREE.Color('#212429'), Math.min(1, g.oil[i] * 1.25));
      } else if (view === 'wind') {
        // Wind Speed Heat Map (calm pale gray -> strong mountain ridge cobalt blue!)
        const wt = THREE.MathUtils.clamp((g.windSpeed[i] - 3.0) / 11.5, 0, 1);
        c.set('#dce4ec').lerp(new THREE.Color('#1a66c4'), wt);
      } else if (view === 'landValue') {
        // Cities: Skylines Land Value Heat Map (low slate -> mid green -> high golden-teal waterfront!)
        const lv = g.landValue[i] / 100;
        if (wd > 0.1) {
          c.set('#2c445c');
        } else if (lv < 0.5) {
          c.set('#8f99a3').lerp(new THREE.Color('#4db36b'), lv * 2);
        } else {
          c.set('#4db36b').lerp(new THREE.Color('#22d6b8'), (lv - 0.5) * 2);
        }
      }

      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  /**
   * Updates the dynamic 3D water surface mesh every frame from the live 2D shallow-water physics grid!
   */
  syncWaterGeometry(elapsed: number): void {
    const pos = this.waterGeom.attributes.position as THREE.BufferAttribute;
    const col = this.waterGeom.attributes.color as THREE.BufferAttribute;
    const dAttr = this.waterGeom.attributes.aWaterDepth as THREE.BufferAttribute;
    const g = this.grid;

    for (let i = 0; i < g.count; i++) {
      const d = g.waterDepth[i];
      dAttr.setX(i, d);
      if (d < 0.025) {
        // Keep dry shoreline neighbors just below terrain so feathered triangles blend cleanly without sawtooth spikes
        pos.setY(i, g.height[i] - 0.12);
        col.setXYZ(i, this.cShallowWater.r, this.cShallowWater.g, this.cShallowWater.b);
      } else {
        const spd = Math.hypot(g.velX[i], g.velZ[i]);
        const ripple = Math.sin(elapsed * 3.4 + (i % g.gridSize) * 0.55 + Math.floor(i / g.gridSize) * 0.42) * 0.045;
        pos.setY(i, g.height[i] + d + ripple);

        const depthT = Math.min(1, d / 3.2);
        this.cTmp.copy(this.cShallowWater).lerp(this.cDeepWater, depthT);
        // Whitewater glacial rapids foam where current speed is high or water is shallow along banks!
        const foam = Math.min(0.75, Math.max(0, (spd - 0.35) * 0.85) + (d < 0.24 ? 0.28 : 0));
        if (foam > 0.01) {
          this.cTmp.lerp(this.cFoam, foam);
        }
        col.setXYZ(i, this.cTmp.r, this.cTmp.g, this.cTmp.b);
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    dAttr.needsUpdate = true;
    this.waterGeom.computeVertexNormals();
  }

  private forestBlockFn: ((wx: number, wz: number) => boolean) | null = null;

  setForestClearanceCheck(fn: (wx: number, wz: number) => boolean): void {
    this.forestBlockFn = fn;
  }

  /**
   * Builds 1,100+ Instanced Himalayan Deodar Cedar & Pine trees strictly on dry forested slopes
   * and strictly clear of all roads & bridges!
   */
  rebuildForests(): void {
    this.forestGroup.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) {
        o.geometry?.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material?.dispose();
      }
    });
    while (this.forestGroup.children.length > 0) {
      this.forestGroup.remove(this.forestGroup.children[0]);
    }

    const spots: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];
    const g = this.grid;
    let seed = 8821;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let gz = 2; gz < g.gridSize - 2; gz += 2) {
      for (let gx = 2; gx < g.gridSize - 2; gx += 2) {
        const i = g.idx(gx, gz);
        if (g.forest[i] < 0.42 || g.waterDepth[i] > 0.08 || g.slope[i] > 0.72 || g.height[i] > 23.5) {
          continue;
        }
        if (rand() > g.forest[i] * 0.78) continue;
        const { wx, wz } = g.gridToWorld(gx, gz);
        const jx = wx + (rand() - 0.5) * 1.8;
        const jz = wz + (rand() - 0.5) * 1.8;
        if (this.forestBlockFn && this.forestBlockFn(jx, jz)) continue;
        const sc = 0.72 + rand() * 0.78;
        spots.push({ x: jx, y: g.height[i] - 0.1, z: jz, scale: sc, rotY: rand() * Math.PI * 2 });
        if (spots.length >= 1200) break;
      }
      if (spots.length >= 1200) break;
    }

    if (spots.length === 0) return;

    const trunkGeom = new THREE.CylinderGeometry(0.14, 0.24, 1.35, 5);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x523925, roughness: 0.94 });
    const crownGeom = new THREE.ConeGeometry(1.18, 3.6, 6);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x245732, roughness: 0.86 });

    const trunks = new THREE.InstancedMesh(trunkGeom, trunkMat, spots.length);
    const crowns = new THREE.InstancedMesh(crownGeom, crownMat, spots.length);
    trunks.castShadow = true;
    crowns.castShadow = true;
    crowns.receiveShadow = true;

    const mat4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    for (let idx = 0; idx < spots.length; idx++) {
      const sp = spots[idx];
      quat.setFromAxisAngle(up, sp.rotY);
      scl.setScalar(sp.scale);

      pos.set(sp.x, sp.y + 0.65 * sp.scale, sp.z);
      mat4.compose(pos, quat, scl);
      trunks.setMatrixAt(idx, mat4);

      pos.set(sp.x, sp.y + 2.55 * sp.scale, sp.z);
      mat4.compose(pos, quat, scl);
      crowns.setMatrixAt(idx, mat4);
    }

    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    this.forestGroup.add(trunks);
    this.forestGroup.add(crowns);
  }

  /**
   * Draws the 5x5 purchasable Cities: Skylines Map Tile borders hugging the terrain elevation!
   */
  rebuildTileOverlay(): void {
    this.tileOverlayGroup.traverse((o) => {
      if (o instanceof THREE.Line) {
        o.geometry?.dispose();
        (o.material as THREE.Material)?.dispose();
      }
    });
    while (this.tileOverlayGroup.children.length > 0) {
      this.tileOverlayGroup.remove(this.tileOverlayGroup.children[0]);
    }

    const g = this.grid;
    const count = g.tileCountPerSide;
    const tileW = g.worldSize / count;
    const half = g.worldSize * 0.5;

    for (let tz = 0; tz < count; tz++) {
      for (let tx = 0; tx < count; tx++) {
        const unlocked = g.unlockedTiles[tz * count + tx];
        const x0 = tx * tileW - half + 0.4;
        const x1 = (tx + 1) * tileW - half - 0.4;
        const z0 = tz * tileW - half + 0.4;
        const z1 = (tz + 1) * tileW - half - 0.4;

        const pts: THREE.Vector3[] = [];
        const segs = 12;
        const pushEdge = (ax: number, az: number, bx: number, bz: number) => {
          for (let s = 0; s < segs; s++) {
            const t = s / segs;
            const wx = ax + (bx - ax) * t;
            const wz = az + (bz - az) * t;
            const smp = g.sampleAtWorld(wx, wz);
            pts.push(new THREE.Vector3(wx, Math.max(smp.height, smp.height + smp.waterDepth) + 0.35, wz));
          }
        };
        pushEdge(x0, z0, x1, z0);
        pushEdge(x1, z0, x1, z1);
        pushEdge(x1, z1, x0, z1);
        pushEdge(x0, z1, x0, z0);

        const geom = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: unlocked ? 0x4df0b0 : 0xffffff,
          transparent: true,
          opacity: unlocked ? 0.92 : 0.28
        });
        this.tileOverlayGroup.add(new THREE.LineLoop(geom, mat));
      }
    }
  }

  /**
   * Updates the 3D terrain-hugging circular brush indicator ring under the cursor!
   */
  updateBrushRing(wx: number, wz: number, radius: number, visible: boolean, colorHex = 0x38e8ff): void {
    this.brushRing.visible = visible;
    if (!visible) return;
    (this.brushRing.material as THREE.LineBasicMaterial).color.setHex(colorHex);
    const pos = this.brushRingGeom.attributes.position as THREE.BufferAttribute;
    const n = pos.count;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = wx + Math.cos(a) * radius;
      const pz = wz + Math.sin(a) * radius;
      const smp = this.grid.sampleAtWorld(px, pz);
      pos.setXYZ(i, px, Math.max(smp.height, smp.height + smp.waterDepth) + 0.32, pz);
    }
    pos.needsUpdate = true;
  }
}
