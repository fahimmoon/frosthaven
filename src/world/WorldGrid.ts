export type InfoViewMode =
  | 'normal'
  | 'contours'
  | 'water'
  | 'resources'
  | 'wind'
  | 'landValue';

export type TerraformTool = 'none' | 'raise' | 'lower' | 'level' | 'smooth' | 'water_source' | 'water_remove';

export interface WaterSpawner {
  gx: number;
  gz: number;
  targetSurfaceY: number;
  radius: number;
  rate: number;
}

export interface CellSample {
  gx: number;
  gz: number;
  wx: number;
  wz: number;
  height: number;
  slope: number; // gradient dh/dWorld
  waterDepth: number;
  flowSpeed: number;
  groundwater: number;
  windSpeed: number;
  fertile: number;
  forest: number;
  ore: number;
  oil: number;
  landValue: number;
  tileUnlocked: boolean;
}

// Deterministic smooth value noise + fBm for dramatic Northern Pakistan Karakoram mountains & valley
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

function ridgedFbm(x: number, z: number, octaves = 5): number {
  let val = 0;
  let amp = 0.55;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise(x * freq, z * freq);
    const ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    val += amp * ridge * ridge;
    freq *= 2.08;
    amp *= 0.48;
  }
  return val;
}

/**
 * Core Cities: Skylines-style 2D Data Grid Stack:
 *   1. MESH   : heightmap + live slope gradient + terraforming + soil reserve
 *   2. FLUIDS : real-time 2D shallow-water pipe solver + groundwater + wind vector field
 *   3. MASKS  : fertile land, forest, ore, oil, pollution layers, and land value
 *   4. GRID   : 5x5 purchasable map tiles (25 tiles)
 */
export class WorldGrid {
  readonly gridSize = 144; // 144 x 144 simulation cells
  readonly worldSize = 288; // 288m x 288m playable valley (2.0m per cell)
  readonly cellSize: number;
  readonly count: number;

  // --- 1. MESH LAYER ---
  readonly height: Float32Array;
  readonly slope: Float32Array;
  soilBalance = 5000;

  // --- 2. FLUIDS LAYER (2D Shallow-Water Physics + Groundwater + Wind) ---
  readonly waterDepth: Float32Array;
  readonly fluxL: Float32Array;
  readonly fluxR: Float32Array;
  readonly fluxT: Float32Array;
  readonly fluxB: Float32Array;
  readonly velX: Float32Array;
  readonly velZ: Float32Array;
  readonly groundwater: Float32Array;
  readonly windSpeed: Float32Array;
  readonly windDirX: Float32Array;
  readonly windDirZ: Float32Array;
  readonly waterSpawners: WaterSpawner[] = [];

  // --- 3. MASKS LAYER (Natural Resources, Pollution, Land Value) ---
  readonly fertile: Float32Array;
  readonly forest: Float32Array;
  readonly ore: Float32Array;
  readonly oil: Float32Array;
  readonly groundPollution: Float32Array;
  readonly waterPollution: Float32Array;
  readonly airPollution: Float32Array;
  readonly landValue: Float32Array;

  // --- 4. GRID LAYER (5x5 Purchasable Map Tiles) ---
  readonly tileCountPerSide = 5;
  readonly unlockedTiles: boolean[];

  terrainDirty = true;

  constructor() {
    this.cellSize = this.worldSize / (this.gridSize - 1);
    this.count = this.gridSize * this.gridSize;

    this.height = new Float32Array(this.count);
    this.slope = new Float32Array(this.count);

    this.waterDepth = new Float32Array(this.count);
    this.fluxL = new Float32Array(this.count);
    this.fluxR = new Float32Array(this.count);
    this.fluxT = new Float32Array(this.count);
    this.fluxB = new Float32Array(this.count);
    this.velX = new Float32Array(this.count);
    this.velZ = new Float32Array(this.count);
    this.groundwater = new Float32Array(this.count);
    this.windSpeed = new Float32Array(this.count);
    this.windDirX = new Float32Array(this.count);
    this.windDirZ = new Float32Array(this.count);

    this.fertile = new Float32Array(this.count);
    this.forest = new Float32Array(this.count);
    this.ore = new Float32Array(this.count);
    this.oil = new Float32Array(this.count);
    this.groundPollution = new Float32Array(this.count);
    this.waterPollution = new Float32Array(this.count);
    this.airPollution = new Float32Array(this.count);
    this.landValue = new Float32Array(this.count);

    // 5x5 map tiles: center 3x3 unlocked? Start with center tile + riverfront neighbor unlocked (or center 3 tiles)
    this.unlockedTiles = new Array(this.tileCountPerSide * this.tileCountPerSide).fill(false);
    this.unlockedTiles[2 * 5 + 2] = true; // Center valley tile
    this.unlockedTiles[2 * 5 + 1] = true; // West bank
    this.unlockedTiles[1 * 5 + 2] = true; // North terrace

    this.generateNorthernPakistanValley();
    this.recomputeSlopes();
    this.recomputeEnvironmentMasks();

    // Warm-start the shallow-water river so the Karakoram river is already flowing beautifully on frame 1!
    this.seedInitialRiverWater();
    for (let i = 0; i < 45; i++) {
      this.stepWaterPhysics(0.08);
    }
    this.recomputeLandValue();
  }

  idx(gx: number, gz: number): number {
    return gz * this.gridSize + gx;
  }

  gridToWorld(gx: number, gz: number): { wx: number; wz: number } {
    const half = this.worldSize * 0.5;
    return {
      wx: gx * this.cellSize - half,
      wz: gz * this.cellSize - half
    };
  }

  worldToGrid(wx: number, wz: number): { gx: number; gz: number } {
    const half = this.worldSize * 0.5;
    const gx = Math.max(0, Math.min(this.gridSize - 1, Math.round((wx + half) / this.cellSize)));
    const gz = Math.max(0, Math.min(this.gridSize - 1, Math.round((wz + half) / this.cellSize)));
    return { gx, gz };
  }

  /**
   * Exact bilinear interpolation of the 3D terrain mesh height at any world (wx, wz),
   * matching the rendered PlaneGeometry triangles to millimeter precision!
   */
  getInterpolatedHeight(wx: number, wz: number): number {
    const half = this.worldSize * 0.5;
    const fx = Math.max(0, Math.min(this.gridSize - 1.001, (wx + half) / this.cellSize));
    const fz = Math.max(0, Math.min(this.gridSize - 1.001, (wz + half) / this.cellSize));
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const x1 = Math.min(this.gridSize - 1, x0 + 1);
    const z1 = Math.min(this.gridSize - 1, z0 + 1);
    const tx = fx - x0;
    const tz = fz - z0;

    const h00 = this.height[this.idx(x0, z0)];
    const h10 = this.height[this.idx(x1, z0)];
    const h01 = this.height[this.idx(x0, z1)];
    const h11 = this.height[this.idx(x1, z1)];
    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return h0 + (h1 - h0) * tz;
  }

  getTileIndexAtWorld(wx: number, wz: number): number {
    const half = this.worldSize * 0.5;
    const tileW = this.worldSize / this.tileCountPerSide;
    const tx = Math.max(0, Math.min(this.tileCountPerSide - 1, Math.floor((wx + half) / tileW)));
    const tz = Math.max(0, Math.min(this.tileCountPerSide - 1, Math.floor((wz + half) / tileW)));
    return tz * this.tileCountPerSide + tx;
  }

  toggleTileUnlock(tileIdx: number): boolean {
    if (tileIdx < 0 || tileIdx >= this.unlockedTiles.length) return false;
    this.unlockedTiles[tileIdx] = !this.unlockedTiles[tileIdx];
    return this.unlockedTiles[tileIdx];
  }

  /**
   * Computes the winding centerline X of the main Hunza/Swat Karakoram River for a given world Z,
   * plus a glacial tributary feeding in from the Northwest gorge!
   */
  private getMainRiverCenterX(wz: number): number {
    return (
      Math.sin(wz * 0.022 + 0.35) * 34.0 +
      Math.cos(wz * 0.048 - 0.5) * 11.0 -
      wz * 0.14
    );
  }

  private getTributaryDist(wx: number, wz: number): { dist: number; alongT: number } {
    // Glacial tributary flowing from (-125, -110) down into the main river around (-12, -25)
    const x1 = -125;
    const z1 = -110;
    const x2 = this.getMainRiverCenterX(-26);
    const z2 = -26;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((wx - x1) * dx + (wz - z1) * dz) / l2));
    const curveOffset = Math.sin(t * Math.PI * 2.2) * 8.5;
    const px = x1 + t * dx - (dz / Math.sqrt(l2)) * curveOffset;
    const pz = z1 + t * dz + (dx / Math.sqrt(l2)) * curveOffset;
    return { dist: Math.hypot(wx - px, wz - pz), alongT: t };
  }

  /**
   * Generates a dramatic Northern Pakistan (Hunza / Swat / Gilgit-Baltistan) terrain heightmap:
   * - Towering jagged Karakoram peaks on the North, West, and East borders (+28m to +52m)
   * - Sweeping fertile terraced alluvial valley floor (+4.5m to +8.5m) with gentle buildable plains
   * - Deep carved glacier-fed river gorge flowing gently downhill from North (-Z) to South (+Z)
   * - Tributary glacial stream joining from the Northwest pass!
   */
  private generateNorthernPakistanValley(): void {
    const N = this.gridSize;
    const half = this.worldSize * 0.5;

    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const { wx, wz } = this.gridToWorld(gx, gz);
        const nx = (wx + half) / this.worldSize; // 0..1
        const nz = (wz + half) / this.worldSize; // 0..1

        // 1. Subtle downhill valley slope from North (-Z = high glacier headwaters) to South (+Z = valley exit)
        const valleySlopeY = (1.0 - nz) * 4.4;

        // 2. Distance from the winding main river & NW glacial tributary
        const riverX = this.getMainRiverCenterX(wz);
        const distMain = Math.abs(wx - riverX);
        const trib = this.getTributaryDist(wx, wz);

        // 3. Broad buildable river valley floor & natural alluvial terraces (like Hunza/Swat!)
        const valleyWidth = 54.0 + Math.sin(wz * 0.025) * 14.0;
        const valleyNorm = Math.min(1.0, distMain / valleyWidth);

        // Smooth terraced rise away from the riverbanks
        const basePlain = 4.8 + valleySlopeY;
        const terraceStep = Math.pow(valleyNorm, 1.85) * 7.5;
        const gentleRoll = (fbm(nx * 5.2 + 3.1, nz * 5.2 + 1.7, 4) - 0.5) * 2.6 * Math.min(1, distMain / 24);

        // 4. Dramatic Northern Pakistan Karakoram / Himalayan Mountain Ranges!
        // Mountains rise dramatically along North, West, and East borders while leaving South river exit open
        const edgeX = Math.max(0, (Math.abs(wx) - 62.0) / 82.0);
        const northMask = Math.max(0, (-wz - 52.0) / 92.0);
        const southCornerMask = Math.max(0, (wz - 82.0) / 62.0) * Math.min(1, Math.max(0, (distMain - 34) / 48));
        const mountainMask = Math.min(1.0, Math.pow(Math.max(edgeX, northMask * 1.12, southCornerMask), 1.45));

        const ridges = ridgedFbm(nx * 6.8 + 11.4, nz * 6.8 + 7.2, 5);
        const fineCrags = ridgedFbm(nx * 16.5 + 2.3, nz * 16.5 + 5.9, 3) * 4.5;
        // Keep the main river gorge carved cleanly through the northern mountains!
        const gorgeClear = Math.min(1.0, Math.max(0, (distMain - 13.5) / 24.0));
        const tribClear = Math.min(1.0, Math.max(0, (trib.dist - 6.5) / 14.0));
        const mountainHeight = mountainMask * (14.0 + ridges * 46.0 + fineCrags) * gorgeClear * (0.35 + 0.65 * tribClear);

        let h = basePlain + terraceStep + gentleRoll + mountainHeight;

        // 5. Carve the physical main river channel bed (deep smooth U-shaped gorge)
        const riverHalfW = 11.5 + Math.sin(wz * 0.035) * 2.2;
        if (distMain < riverHalfW + 8.0) {
          const t = Math.max(0, 1.0 - distMain / (riverHalfW + 8.0));
          const carve = t * t * (3 - 2 * t) * 5.6;
          h -= carve;
        }

        // 6. Carve the Northwest glacial tributary stream bed
        const tribHalfW = 5.2;
        if (trib.dist < tribHalfW + 5.5) {
          const t = Math.max(0, 1.0 - trib.dist / (tribHalfW + 5.5));
          const carve = t * t * (3 - 2 * t) * 3.2;
          h -= carve;
        }

        this.height[this.idx(gx, gz)] = Math.max(0.2, h);
      }
    }

    // Place invisible Glacial Water Spawner Nodes at the Northern Headwaters & NW Tributary!
    const headX = this.getMainRiverCenterX(-half + 8);
    const headGrid = this.worldToGrid(headX, -half + 8);
    this.waterSpawners.push({
      gx: headGrid.gx,
      gz: headGrid.gz,
      targetSurfaceY: this.height[this.idx(headGrid.gx, headGrid.gz)] + 2.85,
      radius: 6,
      rate: 1.65
    });

    const tribGrid = this.worldToGrid(-120, -106);
    this.waterSpawners.push({
      gx: tribGrid.gx,
      gz: tribGrid.gz,
      targetSurfaceY: this.height[this.idx(tribGrid.gx, tribGrid.gz)] + 1.85,
      radius: 4,
      rate: 1.15
    });
  }

  private seedInitialRiverWater(): void {
    const N = this.gridSize;
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const { wx, wz } = this.gridToWorld(gx, gz);
        const nz = (wz + this.worldSize * 0.5) / this.worldSize;
        const targetRiverY = 3.15 + (1.0 - nz) * 4.4;
        const riverX = this.getMainRiverCenterX(wz);
        const distMain = Math.abs(wx - riverX);
        const i = this.idx(gx, gz);
        if (distMain < 20.0 && this.height[i] < targetRiverY) {
          this.waterDepth[i] = Math.max(0, targetRiverY - this.height[i]);
        }
        const trib = this.getTributaryDist(wx, wz);
        const tribSurfaceY = targetRiverY + (1.0 - trib.alongT) * 4.5;
        if (trib.dist < 10.0 && this.height[i] < tribSurfaceY) {
          this.waterDepth[i] = Math.max(this.waterDepth[i], tribSurfaceY - this.height[i]);
        }
      }
    }
  }

  /**
   * Computes exact terrain slope gradient (dh / dWorld) across the whole mesh.
   */
  recomputeSlopes(): void {
    const N = this.gridSize;
    const inv2d = 1.0 / (2.0 * this.cellSize);
    for (let gz = 0; gz < N; gz++) {
      const z0 = Math.max(0, gz - 1);
      const z1 = Math.min(N - 1, gz + 1);
      for (let gx = 0; gx < N; gx++) {
        const x0 = Math.max(0, gx - 1);
        const x1 = Math.min(N - 1, gx + 1);
        const dhdx = (this.height[this.idx(x1, gz)] - this.height[this.idx(x0, gz)]) * inv2d;
        const dhdz = (this.height[this.idx(gx, z1)] - this.height[this.idx(gx, z0)]) * inv2d;
        this.slope[this.idx(gx, gz)] = Math.hypot(dhdx, dhdz);
      }
    }
  }

  /**
   * Paints the 4 Natural Resource Masks (Fertile, Forest, Ore, Oil), Groundwater Table,
   * and Mountain/Valley Wind Vector Field onto the grid!
   */
  recomputeEnvironmentMasks(): void {
    const N = this.gridSize;
    const half = this.worldSize * 0.5;
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const i = this.idx(gx, gz);
        const { wx, wz } = this.gridToWorld(gx, gz);
        const nx = (wx + half) / this.worldSize;
        const nz = (wz + half) / this.worldSize;
        const h = this.height[i];
        const s = this.slope[i];
        const riverX = this.getMainRiverCenterX(wz);
        const distRiver = Math.abs(wx - riverX);

        // 1. Fertile Land: lush alluvial terraces near the riverbanks with gentle slope
        const riverProx = Math.exp(-Math.pow((distRiver - 20.0) / 24.0, 2));
        const fertNoise = fbm(nx * 6.5 + 4.2, nz * 6.5 + 9.1, 3);
        this.fertile[i] = Math.max(0, Math.min(1, riverProx * 1.15 * fertNoise * (s < 0.35 ? 1 : 0.15)));

        // 2. Forest: Himalayan cedar & pine belts on foothills & valley flanks
        const elevBand = h > 6.5 && h < 23.5 ? 1.0 : 0.2;
        const forestNoise = fbm(nx * 9.0 + 17.5, nz * 9.0 + 3.4, 4);
        this.forest[i] = Math.max(
          0,
          Math.min(1, elevBand * Math.max(0, (forestNoise - 0.36) * 2.1) * (s < 0.8 ? 1 : 0.1))
        );

        // 3. Ore: Karakoram iron/copper/gemstone veins in rocky mountain slopes
        const oreNoise = fbm(nx * 8.2 + 31.1, nz * 8.2 + 22.8, 3);
        this.ore[i] =
          h > 11.5 && oreNoise > 0.56 ? Math.min(1, (oreNoise - 0.56) * 3.2) : 0;

        // 4. Oil: Deep basin pockets in the broader southeast/southwest flatlands
        const oilNoise = fbm(nx * 5.8 + 52.4, nz * 5.8 + 14.6, 3);
        this.oil[i] =
          h < 12.5 && distRiver > 28 && oilNoise > 0.62 ? Math.min(1, (oilNoise - 0.62) * 3.6) : 0;

        // 5. Groundwater Table (CS2): richest along the river floodplain
        this.groundwater[i] = Math.max(0.08, Math.min(1, Math.exp(-distRiver / 38.0) * 0.95));

        // 6. Wind Vector Field: accelerates dramatically over high mountain ridges & open valley passes
        const ridgeBoost = Math.min(1.0, Math.max(0, (h - 7.0) / 24.0));
        const windGust = fbm(nx * 4.5 + 8.8, nz * 4.5 + 1.2, 3);
        this.windSpeed[i] = Math.min(16.0, 3.2 + ridgeBoost * 9.8 + windGust * 3.0);
        // Prevailing valley breeze blowing North-to-South along the gorge
        this.windDirX[i] = 0.25 + (windGust - 0.5) * 0.4;
        this.windDirZ[i] = 0.94;
      }
    }
  }

  recomputeLandValue(): void {
    const N = this.gridSize;
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const i = this.idx(gx, gz);
        const h = this.height[i];
        const s = this.slope[i];
        const d = this.waterDepth[i];
        if (d > 0.15) {
          this.landValue[i] = 0;
          continue;
        }
        const { wx, wz } = this.gridToWorld(gx, gz);
        const distRiver = Math.abs(wx - this.getMainRiverCenterX(wz));
        // Waterfront premium + gentle terrace view + forest appeal - steep slope & pollution penalties
        const waterfront = Math.exp(-Math.pow((distRiver - 16) / 22, 2)) * 46;
        const scenicView = Math.min(24, Math.max(0, (h - 5.0) * 1.4));
        const greenery = (this.fertile[i] * 14 + this.forest[i] * 18);
        const slopePenalty = Math.min(60, s * 58);
        const pollPenalty = (this.groundPollution[i] + this.airPollution[i]) * 45;
        this.landValue[i] = Math.max(8, Math.min(100, 22 + waterfront + scenicView + greenery - slopePenalty - pollPenalty));
      }
    }
  }

  /**
   * Real-time 2D Shallow-Water Pipe-Model Physics Step:
   * - Water spawner nodes emit glacial water up to their target surface height
   * - Water flows downhill across the heightmap via hydrostatic pressure gradients
   * - Physically floods lowered riverbanks or newly dug terraformed channels!
   * - Drains cleanly at the southern valley exit edge
   */
  stepWaterPhysics(dt: number): void {
    const N = this.gridSize;
    const clampedDt = Math.min(0.08, dt);
    const pipeFactor = 2.65 * clampedDt;
    const damping = 0.965;

    // 1. Spawner nodes emit glacial water up to targetSurfaceY
    for (const sp of this.waterSpawners) {
      const r2 = sp.radius * sp.radius;
      for (let dz = -sp.radius; dz <= sp.radius; dz++) {
        const gz = sp.gz + dz;
        if (gz < 1 || gz >= N - 1) continue;
        for (let dx = -sp.radius; dx <= sp.radius; dx++) {
          const gx = sp.gx + dx;
          if (gx < 1 || gx >= N - 1) continue;
          if (dx * dx + dz * dz > r2) continue;
          const i = this.idx(gx, gz);
          const surface = this.height[i] + this.waterDepth[i];
          if (surface < sp.targetSurfaceY) {
            const add = Math.min(sp.targetSurfaceY - surface, sp.rate * clampedDt);
            this.waterDepth[i] += add;
          }
        }
      }
    }

    // 2. Compute outgoing hydrostatic pipe fluxes (Left, Right, Top, Bottom)
    for (let gz = 1; gz < N - 1; gz++) {
      for (let gx = 1; gx < N - 1; gx++) {
        const i = this.idx(gx, gz);
        const d = this.waterDepth[i];
        if (d < 0.0005) {
          this.fluxL[i] = 0;
          this.fluxR[i] = 0;
          this.fluxT[i] = 0;
          this.fluxB[i] = 0;
          continue;
        }
        const hSurf = this.height[i] + d;

        let fL = Math.max(0, this.fluxL[i] * damping + pipeFactor * (hSurf - (this.height[i - 1] + this.waterDepth[i - 1])));
        let fR = Math.max(0, this.fluxR[i] * damping + pipeFactor * (hSurf - (this.height[i + 1] + this.waterDepth[i + 1])));
        let fT = Math.max(0, this.fluxT[i] * damping + pipeFactor * (hSurf - (this.height[i - N] + this.waterDepth[i - N])));
        let fB = Math.max(0, this.fluxB[i] * damping + pipeFactor * (hSurf - (this.height[i + N] + this.waterDepth[i + N])));

        const sumOut = (fL + fR + fT + fB) * clampedDt;
        if (sumOut > d) {
          const scale = d / (sumOut + 1e-6);
          fL *= scale;
          fR *= scale;
          fT *= scale;
          fB *= scale;
        }

        this.fluxL[i] = fL;
        this.fluxR[i] = fR;
        this.fluxT[i] = fT;
        this.fluxB[i] = fB;
      }
    }

    // 3. Apply net flux change to waterDepth & compute physical current velocity (velX, velZ)
    for (let gz = 1; gz < N - 1; gz++) {
      for (let gx = 1; gx < N - 1; gx++) {
        const i = this.idx(gx, gz);
        const inL = this.fluxR[i - 1];
        const inR = this.fluxL[i + 1];
        const inT = this.fluxB[i - N];
        const inB = this.fluxT[i + N];
        const out = this.fluxL[i] + this.fluxR[i] + this.fluxT[i] + this.fluxB[i];
        const nextD = Math.max(0, this.waterDepth[i] + (inL + inR + inT + inB - out) * clampedDt);
        this.waterDepth[i] = nextD < 0.002 ? 0 : nextD;

        const vx = (inL - this.fluxL[i] + this.fluxR[i] - inR) * 0.5;
        const vz = (inT - this.fluxT[i] + this.fluxB[i] - inB) * 0.5;
        this.velX[i] = vx;
        this.velZ[i] = vz;
      }
    }

    // 4. Open outflow drain along the southern map exit border so river flows continuously!
    for (let gx = 0; gx < N; gx++) {
      this.waterDepth[this.idx(gx, N - 1)] *= 0.25;
      this.waterDepth[this.idx(gx, N - 2)] *= 0.88;
      this.waterDepth[this.idx(gx, 0)] *= 0.65;
    }
    for (let gz = 0; gz < N; gz++) {
      this.waterDepth[this.idx(0, gz)] *= 0.5;
      this.waterDepth[this.idx(N - 1, gz)] *= 0.5;
    }
  }

  /**
   * Live Cities: Skylines Terraforming Brush (Raise / Lower / Level / Smooth):
   * Directly edits heightmap vertices, updates soil balance, recalculates slopes & land value,
   * and triggers real-time water physics re-routing!
   */
  applyTerraform(
    tool: TerraformTool,
    wx: number,
    wz: number,
    brushRadiusWorld: number,
    strength: number,
    dt: number,
    levelTargetY?: number
  ): void {
    if (tool === 'none') return;
    const center = this.worldToGrid(wx, wz);

    if (tool === 'water_source') {
      const i = this.idx(center.gx, center.gz);
      this.waterSpawners.push({
        gx: center.gx,
        gz: center.gz,
        targetSurfaceY: this.height[i] + 2.4,
        radius: 4,
        rate: Math.max(0.4, strength * 1.5)
      });
      return;
    }

    if (tool === 'water_remove') {
      // Remove nearest user-placed water spawner (keeps the 2 natural Karakoram glacial headwaters!)
      let bestIdx = -1;
      let bestDist = 18.0;
      for (let si = 2; si < this.waterSpawners.length; si++) {
        const sp = this.waterSpawners[si];
        const w = this.gridToWorld(sp.gx, sp.gz);
        const d = Math.hypot(w.wx - wx, w.wz - wz);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = si;
        }
      }
      if (bestIdx !== -1) {
        this.waterSpawners.splice(bestIdx, 1);
      }
      return;
    }

    const rCells = Math.max(2, Math.ceil(brushRadiusWorld / this.cellSize));
    const N = this.gridSize;
    const targetY = levelTargetY ?? this.height[this.idx(center.gx, center.gz)];

    // Snapshot for smooth brush
    let snapshot: Float32Array | null = null;
    if (tool === 'smooth') {
      snapshot = new Float32Array(this.height);
    }

    let deltaSoil = 0;
    for (let dz = -rCells; dz <= rCells; dz++) {
      const gz = center.gz + dz;
      if (gz < 1 || gz >= N - 1) continue;
      for (let dx = -rCells; dx <= rCells; dx++) {
        const gx = center.gx + dx;
        if (gx < 1 || gx >= N - 1) continue;
        const distW = Math.hypot(dx * this.cellSize, dz * this.cellSize);
        if (distW > brushRadiusWorld) continue;
        const falloff = 0.5 * (1 + Math.cos((distW / brushRadiusWorld) * Math.PI));
        const i = this.idx(gx, gz);
        const prev = this.height[i];
        let next = prev;

        if (tool === 'raise') {
          next = Math.min(62, prev + strength * 7.5 * falloff * dt);
        } else if (tool === 'lower') {
          next = Math.max(0.15, prev - strength * 7.5 * falloff * dt);
        } else if (tool === 'level') {
          next = prev + (targetY - prev) * Math.min(1, strength * 5.0 * falloff * dt);
        } else if (tool === 'smooth' && snapshot) {
          const avg =
            (snapshot[i - 1] +
              snapshot[i + 1] +
              snapshot[i - N] +
              snapshot[i + N] +
              snapshot[i] * 2) /
            6;
          next = prev + (avg - prev) * Math.min(1, strength * 4.5 * falloff * dt);
        }

        deltaSoil += prev - next; // Digging adds soil (+), raising spends soil (-)
        this.height[i] = next;
      }
    }

    this.soilBalance = Math.max(0, Math.round(this.soilBalance + deltaSoil * 12));
    this.recomputeSlopes();
    this.recomputeLandValue();
    this.terrainDirty = true;
  }

  sampleAtWorld(wx: number, wz: number): CellSample {
    const { gx, gz } = this.worldToGrid(wx, wz);
    const i = this.idx(gx, gz);
    const tileIdx = this.getTileIndexAtWorld(wx, wz);
    return {
      gx,
      gz,
      wx,
      wz,
      height: this.height[i],
      slope: this.slope[i],
      waterDepth: this.waterDepth[i],
      flowSpeed: Math.hypot(this.velX[i], this.velZ[i]),
      groundwater: this.groundwater[i],
      windSpeed: this.windSpeed[i],
      fertile: this.fertile[i],
      forest: this.forest[i],
      ore: this.ore[i],
      oil: this.oil[i],
      landValue: this.landValue[i],
      tileUnlocked: this.unlockedTiles[tileIdx] ?? false
    };
  }
}
