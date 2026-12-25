import * as THREE from 'three';
import {
  ArmyCampData,
  CarpentryData,
  PrisonData,
  CoalMineData,
  CoalRefineryData,
  CookhouseData,
  CustomRoadSegment,
  DormData,
  ExportHouseData,
  GreenhouseData,
  HospitalData,
  HunterLodgeData,
  SawmillData,
  WeatherType
} from './types';
import { ProceduralTextures } from './textures';

/**
 * Deterministic crater terrain height function shared by terrain, buildings,
 * trees, walkways, and citizens so every object rests flush on snow.
 */
export function getTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);

  // Inner settlement bowl is flat with very subtle snow-drift waves outside City Center pad
  if (r < 8.4) {
    return 0;
  }

  let h = 0;
  if (r < 61.5) {
    const t = (r - 8.4) / 53.1;
    const drift =
      Math.sin(x * 0.14 + z * 0.1) * 0.08 +
      Math.cos(x * 0.09 - z * 0.16) * 0.06;
    h = drift * Math.sin(t * Math.PI);
    return h;
  }

  // Outer perimeter shelf & glacial crater cliffs (expanded basin for 32 spacious plots + sidewalks!)
  const shelfT = Math.min(1, (r - 61.5) / 11);
  h += shelfT * shelfT * 2.8;

  if (r > 69) {
    const wallT = Math.min(1, (r - 69) / 40);
    const ridgeNoise =
      Math.sin(angle * 7 + 0.5) * 2.8 +
      Math.cos(angle * 13 - 1.2) * 1.6 +
      Math.sin(x * 0.11) * Math.cos(z * 0.11) * 2.2;
    h += Math.pow(wallT, 1.55) * (26 + ridgeNoise);
  }

  return h;
}

export interface ResourceNode {
  id: string;
  kind: 'coal' | 'wood';
  x: number;
  z: number;
  mesh: THREE.Group;
  cooldown: number;
  chopShake: number;
  harvestTrees: THREE.Group[];
}

interface SmokeParticle {
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  isEmber: boolean;
}

interface SwayTree {
  group: THREE.Group;
  phase: number;
  baseRotZ: number;
  baseRotX: number;
}

export class ArcticEnvironment {
  readonly group = new THREE.Group();
  readonly terrainMesh: THREE.Mesh;
  readonly sunLight: THREE.DirectionalLight;
  readonly rimLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly resourceNodes: ResourceNode[] = [];
  readonly walkwayGroup = new THREE.Group();

  private readonly terrainGeom: THREE.PlaneGeometry;
  private readonly baseVertexColors: Float32Array;
  private readonly snowPoints: THREE.Points;
  private readonly snowPositions: Float32Array;
  private readonly snowVelocities: Float32Array;
  private readonly snowMaterial: THREE.PointsMaterial;
  private readonly trees: SwayTree[] = [];
  private readonly smokeParticles: SmokeParticle[] = [];
  private readonly particleGroup = new THREE.Group();
  private readonly smokeSpriteMat: THREE.SpriteMaterial;
  private readonly emberSpriteMat: THREE.SpriteMaterial;
  private readonly builtWalkways = new Set<string>();
  private readonly builtCustomRoads = new Set<string>();
  private readonly sideAmenitySpots: Array<{ x: number; z: number; r: number }> = [];
  private readonly customRoadsGroup = new THREE.Group();
  private readonly previewGroup = new THREE.Group();
  private readonly lanternHaloMat: THREE.SpriteMaterial;

  // Celestial Day/Night Sky Elements
  private readonly sunMesh: THREE.Mesh;
  private readonly sunHalo: THREE.Sprite;
  private readonly moonMesh: THREE.Mesh;
  private readonly starPoints: THREE.Points;
  private readonly starMat: THREE.PointsMaterial;
  private readonly auroraMesh: THREE.Mesh;
  private readonly auroraMat: THREE.MeshBasicMaterial;
  private readonly auroraBaseY: Float32Array;

  private readonly skyColor = new THREE.Color('#8db1cf');
  private readonly fogColor = new THREE.Color('#9dbbd4');
  private readonly fog: THREE.FogExp2;
  private readonly textures: ProceduralTextures;

  // Pre-allocated colors to guarantee ZERO per-frame GC allocations in update()
  private readonly cNightSky = new THREE.Color('#091322');
  private readonly cDawnSky = new THREE.Color('#7f89b0');
  private readonly cDuskSky = new THREE.Color('#7b5b6b');
  private readonly cDaySky = new THREE.Color('#a4c9e4');
  private readonly cBlizzardSky = new THREE.Color('#6f879c');
  private readonly cSunBase = new THREE.Color('#fff4d6');
  private readonly cSunWarm = new THREE.Color('#ff9b54');
  private readonly cSunTint = new THREE.Color();
  private readonly cSunDay = new THREE.Color('#fff6e8');
  private readonly cSunDawn = new THREE.Color('#f8b27d');
  private readonly cSunDusk = new THREE.Color('#f28f5c');
  private readonly cMoon = new THREE.Color('#6f9ed4');

  private readonly smokePool: THREE.Sprite[] = [];
  private readonly emberPool: THREE.Sprite[] = [];

  private smokeEmitAccum = 0;
  private emberEmitAccum = 0;

  constructor(scene: THREE.Scene, textures: ProceduralTextures) {
    this.textures = textures;
    this.lanternHaloMat = new THREE.SpriteMaterial({
      map: textures.softParticle,
      color: 0xffb35c,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.fog = new THREE.FogExp2(this.fogColor.getHex(), 0.0115);
    scene.fog = this.fog;
    scene.background = this.skyColor;

    // 1. Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xbcd8f0, 0x2c3f52, 0.85);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xeef6ff, 1.55);
    this.sunLight.position.set(34, 42, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 165;
    const d = 72;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x6fa6d4, 0.55);
    this.rimLight.position.set(-36, 22, -30);
    scene.add(this.rimLight);

    // 2. Glacial Crater Terrain (expanded flat bowl for spacious Inner, Middle, Outer, & Rim Roads + Sidewalks!)
    const size = 224;
    const segs = 160;
    this.terrainGeom = new THREE.PlaneGeometry(size, size, segs, segs);
    this.terrainGeom.rotateX(-Math.PI / 2);

    const pos = this.terrainGeom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cSnowBright = new THREE.Color('#eaf3fa');
    const cSnowCool = new THREE.Color('#c7daea');
    const cIceRock = new THREE.Color('#425569');
    const cDarkCliff = new THREE.Color('#273545');
    const cPackedRoad = new THREE.Color('#8e9aa6');
    const tmpColor = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);
    }
    this.terrainGeom.computeVertexNormals();
    const normals = this.terrainGeom.attributes.normal;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = normals.getY(i);
      const r = Math.hypot(x, z);

      const snowVar = 0.5 + 0.5 * Math.sin(x * 0.18 + z * 0.23);
      tmpColor.copy(cSnowCool).lerp(cSnowBright, snowVar);

      // Steep crater canyon walls reveal slate-blue glacial rock
      if (ny < 0.88) {
        const slopeFactor = THREE.MathUtils.clamp((0.88 - ny) / 0.34, 0, 1);
        const rockCol = y > 12 ? cIceRock : cDarkCliff;
        tmpColor.lerp(rockCol, slopeFactor * 0.92);
      }

      // Cleared dedicated circular roads + sidewalks:
      // 1. Inner Blvd (r=8.4), 2. Middle Ring Road (r=24.8), 3. Outer Blvd (r=40.4), 4. Rim Road (r=55.2)
      if (r >= 6.4 && r <= 10.4) {
        const ringBand = 1 - Math.abs(r - 8.4) / 2.0;
        tmpColor.lerp(cPackedRoad, THREE.MathUtils.clamp(ringBand, 0, 1) * 0.58);
      } else if (r >= 22.8 && r <= 26.8) {
        const midBand = 1 - Math.abs(r - 24.8) / 2.0;
        tmpColor.lerp(cPackedRoad, THREE.MathUtils.clamp(midBand, 0, 1) * 0.54);
      } else if (r >= 38.4 && r <= 42.4) {
        const outerBand = 1 - Math.abs(r - 40.4) / 2.0;
        tmpColor.lerp(cPackedRoad, THREE.MathUtils.clamp(outerBand, 0, 1) * 0.5);
      } else if (r >= 53.3 && r <= 57.1) {
        const rimBand = 1 - Math.abs(r - 55.2) / 1.9;
        tmpColor.lerp(cPackedRoad, THREE.MathUtils.clamp(rimBand, 0, 1) * 0.42);
      }

      // 4 Clear Diagonal Main Avenues (45°, 135°, 225°, 315°) connecting all 4 circular roads cleanly
      if (r >= 8.4 && r <= 55.8) {
        const aNorm = ((Math.atan2(z, x) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
        const distFromDiag = Math.abs(aNorm - Math.PI / 4) * r;
        if (distFromDiag < 2.1) {
          const aveFactor = 1 - distFromDiag / 2.1;
          tmpColor.lerp(cPackedRoad, aveFactor * 0.48);
        }
      }

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    this.baseVertexColors = new Float32Array(colors);
    this.terrainGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.snow,
      roughness: 0.92,
      metalness: 0.04
    });
    this.terrainMesh = new THREE.Mesh(this.terrainGeom, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);

    // 3. Central Ring Road Curbs & Snow Banks
    this.buildCentralRingAccents();

    // 4. Outer Pine Forests, Glacial Ice Spires, & Boulders
    this.populatePerimeterNature();

    // 5. Clickable Perimeter Coal & Timber Nodes
    this.populateResourceNodes();

    // 6. Dynamic Snowfall / Blizzard Particle Field (optimized count for locked 60 FPS)
    const snowCount = 1600;
    this.snowPositions = new Float32Array(snowCount * 3);
    this.snowVelocities = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 95;
      this.snowPositions[i * 3 + 1] = Math.random() * 34;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 95;
      this.snowVelocities[i * 3] = 0.5 + Math.random() * 0.7; // wind responsiveness
      this.snowVelocities[i * 3 + 1] = 1.6 + Math.random() * 2.2; // fall speed
      this.snowVelocities[i * 3 + 2] = Math.random() * Math.PI * 2; // swirl phase
    }
    const snowGeom = new THREE.BufferGeometry();
    snowGeom.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowMaterial = new THREE.PointsMaterial({
      map: textures.softParticle,
      color: 0xf0f8ff,
      size: 0.42,
      transparent: true,
      opacity: 0.8,
      depthWrite: false
    });
    this.snowPoints = new THREE.Points(snowGeom, this.snowMaterial);
    this.group.add(this.snowPoints);

    // 7. Chimney Smoke & Furnace Embers
    this.smokeSpriteMat = new THREE.SpriteMaterial({
      map: textures.softParticle,
      color: 0xd9e3ec,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    this.emberSpriteMat = new THREE.SpriteMaterial({
      map: textures.softParticle,
      color: 0xff9a3c,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    // 7b. Celestial Sun, Moon, Polar Starfield & Aurora Borealis
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff0c4, fog: false })
    );
    scene.add(this.sunMesh);

    this.sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.softParticle,
        color: 0xffc675,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      })
    );
    this.sunHalo.scale.setScalar(18);
    scene.add(this.sunHalo);

    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.3, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xdceeff, fog: false })
    );
    scene.add(this.moonMesh);

    // Polar Starfield Dome
    const starCount = 520;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42; // upper sky hemisphere
      const r = 138;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 8;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      map: textures.softParticle,
      color: 0xe6f3ff,
      size: 1.5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false
    });
    this.starPoints = new THREE.Points(starGeom, this.starMat);
    scene.add(this.starPoints);

    // Shimmering Arctic Aurora Borealis Curtain
    const auroraGeom = new THREE.PlaneGeometry(115, 22, 36, 4);
    const aPos = auroraGeom.attributes.position;
    this.auroraBaseY = new Float32Array(aPos.count);
    for (let i = 0; i < aPos.count; i++) {
      const ax = aPos.getX(i);
      const ay = aPos.getY(i);
      // Curve gently across the northern horizon
      const curveZ = -72 + Math.pow(ax / 55, 2) * 26 + Math.sin(ax * 0.08) * 8;
      const liftY = 44 + ay + Math.cos(ax * 0.06) * 4;
      aPos.setXYZ(i, ax, liftY, curveZ);
      this.auroraBaseY[i] = liftY;
    }
    this.auroraMat = new THREE.MeshBasicMaterial({
      color: 0x4ae6b0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    });
    this.auroraMesh = new THREE.Mesh(auroraGeom, this.auroraMat);
    scene.add(this.auroraMesh);

    this.group.add(this.walkwayGroup);
    this.group.add(this.customRoadsGroup);
    this.group.add(this.previewGroup);
    this.group.add(this.particleGroup);
    scene.add(this.group);
  }

  /**
   * Helper: builds a smooth terrain-conforming paved ring ribbon (asphalt road or concrete curb)
   */
  private createTerrainRingRibbon(
    innerR: number,
    outerR: number,
    segments: number,
    yOffset: number,
    material: THREE.Material,
    uvScale = 0.25
  ): THREE.Mesh {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);

      const ix = cos * innerR;
      const iz = sin * innerR;
      const iy = getTerrainHeight(ix, iz) + yOffset;

      const ox = cos * outerR;
      const oz = sin * outerR;
      const oy = getTerrainHeight(ox, oz) + yOffset;

      positions.push(ix, iy, iz, ox, oy, oz);
      const u = (a * ((innerR + outerR) * 0.5)) * uvScale;
      uvs.push(u, 0, u, (outerR - innerR) * uvScale);

      if (i < segments) {
        const b = i * 2;
        // Counter-clockwise winding in XZ so face normals point UP (+Y) for lighting & shadows!
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mesh = new THREE.Mesh(geom, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Helper: builds a smooth terrain-conforming straight paved avenue strip along radial angle
   */
  private createTerrainRadialRoad(
    angle: number,
    startR: number,
    endR: number,
    halfWidth: number,
    steps: number,
    yOffset: number,
    material: THREE.Material,
    uvScale = 0.25
  ): THREE.Mesh {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const px = -sin;
    const pz = cos;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = THREE.MathUtils.lerp(startR, endR, t);
      const cx = cos * r;
      const cz = sin * r;

      const lx = cx - px * halfWidth;
      const lz = cz - pz * halfWidth;
      const ly = getTerrainHeight(lx, lz) + yOffset;

      const rx = cx + px * halfWidth;
      const rz = cz + pz * halfWidth;
      const ry = getTerrainHeight(rx, rz) + yOffset;

      positions.push(lx, ly, lz, rx, ry, rz);
      const v = (r - startR) * uvScale;
      uvs.push(0, v, halfWidth * 2 * uvScale, v);

      if (i < steps) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mesh = new THREE.Mesh(geom, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildCentralRingAccents(): void {
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt,
      color: 0x303741,
      roughness: 0.84,
      metalness: 0.08
    });
    const curbMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0xaab4be,
      roughness: 0.78
    });
    const laneAmberMat = new THREE.MeshStandardMaterial({
      color: 0xe6a83c,
      emissive: 0x6b450c,
      emissiveIntensity: 0.35,
      roughness: 0.6
    });
    const laneWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xe2eaf2,
      emissive: 0x3b4d5e,
      emissiveIntensity: 0.2,
      roughness: 0.62
    });

    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0xc2ccd6,
      roughness: 0.72
    });

    // 1. CONTINUOUS 2-LANE PAVED ASPHALT RING ROADS + DEDICATED PEDESTRIAN SIDEWALKS ON BOTH SIDES!
    // Inner Plaza Blvd (r=8.4), Middle Ring Road (r=24.8), Outer Ring Road (r=40.4), Rim Road (r=55.2)
    const ringSpecs = [
      { r: 8.4, halfW: 1.15, swW: 0.82, segs: 80, dashCount: 32, dashMat: laneAmberMat },
      { r: 24.8, halfW: 1.15, swW: 0.85, segs: 112, dashCount: 72, dashMat: laneAmberMat },
      { r: 40.4, halfW: 1.15, swW: 0.85, segs: 136, dashCount: 104, dashMat: laneWhiteMat },
      { r: 55.2, halfW: 1.05, swW: 0.78, segs: 160, dashCount: 128, dashMat: laneWhiteMat }
    ];

    for (const spec of ringSpecs) {
      // Smooth continuous 2-lane asphalt carriageway (Left Lane & Right Lane!)
      this.group.add(
        this.createTerrainRingRibbon(
          spec.r - spec.halfW,
          spec.r + spec.halfW,
          spec.segs,
          0.048,
          asphaltMat,
          0.22
        )
      );
      // Dedicated raised concrete pedestrian SIDEWALKS along BOTH inner & outer edges of every ring road!
      this.group.add(
        this.createTerrainRingRibbon(
          spec.r - spec.halfW - spec.swW,
          spec.r - spec.halfW,
          spec.segs,
          0.055,
          sidewalkMat,
          0.42
        )
      );
      this.group.add(
        this.createTerrainRingRibbon(
          spec.r + spec.halfW,
          spec.r + spec.halfW + spec.swW,
          spec.segs,
          0.055,
          sidewalkMat,
          0.42
        )
      );

      // Crisp dashed center lane markings dividing Left & Right driving lanes
      for (let i = 0; i < spec.dashCount; i++) {
        const a = (i / spec.dashCount) * Math.PI * 2;
        const dx = Math.cos(a) * spec.r;
        const dz = Math.sin(a) * spec.r;
        const dy = getTerrainHeight(dx, dz);
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.015, 0.92), spec.dashMat);
        dash.position.set(dx, dy + 0.062, dz);
        dash.rotation.y = -a;
        this.group.add(dash);
      }
    }

    // 2. FOUR CONTINUOUS 2-LANE PAVED DIAGONAL AVENUES + DEDICATED SIDEWALKS ON BOTH SIDES + CROSSWALKS
    const avenueAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const aveAngle of avenueAngles) {
      this.group.add(
        this.createTerrainRadialRoad(aveAngle, 8.4, 55.4, 1.12, 64, 0.058, asphaltMat, 0.22)
      );

      // Dedicated pedestrian concrete sidewalks running along BOTH sides of every diagonal avenue segment!
      const segRanges: Array<[number, number]> = [
        [10.4, 22.8],
        [26.8, 38.4],
        [42.4, 53.3]
      ];
      for (const [rStart, rEnd] of segRanges) {
        const cos = Math.cos(aveAngle);
        const sin = Math.sin(aveAngle);
        const px = -sin;
        const pz = cos;
        const midR = (rStart + rEnd) * 0.5;
        const segLen = rEnd - rStart;
        for (const side of [-1, 1]) {
          // Raised 0.82m wide concrete sidewalk slab for NPCs!
          const sx = cos * midR + px * side * 1.54;
          const sz = sin * midR + pz * side * 1.54;
          const sy = getTerrainHeight(sx, sz);
          const sw = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, segLen), sidewalkMat);
          sw.position.set(sx, sy + 0.052, sz);
          sw.rotation.y = -aveAngle + Math.PI / 2;
          sw.receiveShadow = true;
          this.group.add(sw);
        }

        // Dashed white center lane line down center of avenue segment
        for (let r = rStart + 0.9; r <= rEnd - 0.8; r += 2.25) {
          const mx = cos * r;
          const mz = sin * r;
          const my = getTerrainHeight(mx, mz);
          const dash = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.015, 0.96), laneWhiteMat);
          dash.position.set(mx, my + 0.068, mz);
          dash.rotation.y = -aveAngle + Math.PI / 2;
          this.group.add(dash);
        }
      }

      // Crisp zebra pedestrian crosswalk stripes connecting sidewalks across the 4-way intersections!
      for (const rCross of [10.1, 23.1, 26.5, 38.7, 42.1, 53.6]) {
        const cos = Math.cos(aveAngle);
        const sin = Math.sin(aveAngle);
        const px = -sin;
        const pz = cos;
        for (const offset of [-0.72, -0.24, 0.24, 0.72]) {
          const cx = cos * rCross + px * offset;
          const cz = sin * rCross + pz * offset;
          const cy = getTerrainHeight(cx, cz);
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.014, 0.56), laneWhiteMat);
          stripe.position.set(cx, cy + 0.072, cz);
          stripe.rotation.y = -aveAngle + Math.PI / 2;
          this.group.add(stripe);
        }
      }
    }

    // 3. MODERN CANTILEVERED LED STREETLAMPS around central boulevard & intersections
    const steelPoleMat = new THREE.MeshStandardMaterial({
      color: 0x262e38,
      roughness: 0.36,
      metalness: 0.78
    });
    const ledWarmMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffb347,
      emissiveIntensity: 2.3
    });

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const post = this.createLanternPost(steelPoleMat, ledWarmMat, true);
      post.position.set(Math.cos(a) * 10.6, 0, Math.sin(a) * 10.6);
      post.rotation.y = -a + Math.PI;
      this.group.add(post);
    }

    for (const aveAngle of avenueAngles) {
      for (const rPost of [24.8, 40.4]) {
        const lx = Math.cos(aveAngle + 0.085) * (rPost + 2.1);
        const lz = Math.sin(aveAngle + 0.085) * (rPost + 2.1);
        const post = this.createLanternPost(steelPoleMat, ledWarmMat, false);
        post.position.set(lx, getTerrainHeight(lx, lz), lz);
        post.rotation.y = -aveAngle;
        this.group.add(post);
      }
    }

    // 4. MODERN CENTRAL PLAZA CARGO PODS & ARCHITECTURAL THERMAL BOLLARDS
    const podBodyMat = new THREE.MeshStandardMaterial({
      color: 0x34404e,
      roughness: 0.42,
      metalness: 0.55
    });
    const podAccentMat = new THREE.MeshStandardMaterial({
      color: 0xd19c56,
      roughness: 0.34,
      metalness: 0.75
    });
    const ledCyanMat = new THREE.MeshStandardMaterial({
      color: 0xb8f3ff,
      emissive: 0x38c9e8,
      emissiveIntensity: 1.9
    });
    const snowDustMat = new THREE.MeshStandardMaterial({
      color: 0xe8f2fa,
      roughness: 0.84
    });

    for (const depotAngle of [0.18, Math.PI + 0.18]) {
      const dx = Math.cos(depotAngle) * 11.1;
      const dz = Math.sin(depotAngle) * 11.1;
      const depot = new THREE.Group();
      depot.position.set(dx, 0, dz);
      depot.rotation.y = -depotAngle;

      // Sleek insulated modular cargo container pod
      const pod = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.82, 0.88), podBodyMat);
      pod.position.set(0, 0.41, 0);
      pod.castShadow = true;
      pod.receiveShadow = true;
      depot.add(pod);

      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 0.92), podAccentMat);
      lid.position.set(0, 0.84, 0);
      depot.add(lid);

      const topSnow = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.06, 0.84), snowDustMat);
      topSnow.position.set(0, 0.91, 0);
      depot.add(topSnow);

      // Illuminated digital city wayfinding kiosk beside pod
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.75, 0.52), steelPoleMat);
      kiosk.position.set(0.82, 0.88, -0.1);
      kiosk.castShadow = true;
      depot.add(kiosk);

      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.38), ledCyanMat);
      screen.position.set(0.82, 1.24, -0.1);
      depot.add(screen);

      this.group.add(depot);
    }

    // 2 Modern Architectural Heated Plaza Towers (glass-enclosed glowing thermal pillars)
    const thermalGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffb357,
      emissive: 0xff731c,
      emissiveIntensity: 2.6
    });
    for (const bAngle of [Math.PI * 0.55, Math.PI * 1.55]) {
      const bx = Math.cos(bAngle) * 5.85;
      const bz = Math.sin(bAngle) * 5.85;
      const heater = new THREE.Group();
      heater.position.set(bx, 0, bz);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.45, 10), steelPoleMat);
      base.position.y = 0.225;
      base.castShadow = true;
      heater.add(base);

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.15, 10), thermalGlowMat);
      core.position.y = 1.02;
      heater.add(core);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.18, 10), steelPoleMat);
      cap.position.y = 1.66;
      cap.castShadow = true;
      heater.add(cap);

      this.group.add(heater);
    }

    // 5. MODERN LANDSCAPED INTERSECTION POCKET PLAZAS & WAYFINDING TOTEMS (zero plot/road overlap!)
    const benchWoodMat = new THREE.MeshStandardMaterial({
      map: this.textures.timber,
      color: 0xc8996e,
      roughness: 0.7
    });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2c6449, roughness: 0.82 });

    for (const aveAngle of avenueAngles) {
      // Pocket plaza tucked cleanly on the outer-left corner of each Middle Ring intersection (r=27.2)
      const pAngle = aveAngle - 0.115;
      const px = Math.cos(pAngle) * 27.4;
      const pz = Math.sin(pAngle) * 27.4;
      const py = getTerrainHeight(px, pz);
      const plaza = new THREE.Group();
      plaza.position.set(px, py, pz);
      plaza.rotation.y = -aveAngle;

      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 1.35), curbMat);
      pad.position.y = 0.04;
      pad.receiveShadow = true;
      plaza.add(pad);

      // Modern cedar & concrete planter with ornamental evergreens
      const planter = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.44), curbMat);
      planter.position.set(0, 0.22, -0.35);
      planter.castShadow = true;
      plaza.add(planter);
      for (const ox of [-0.24, 0.24]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), bushMat);
        bush.position.set(ox, 0.52, -0.35);
        plaza.add(bush);
      }

      // Sleek heated cedar park bench
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.34), benchWoodMat);
      bench.position.set(0, 0.38, 0.32);
      plaza.add(bench);
      for (const lx of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.3), steelPoleMat);
        leg.position.set(lx, 0.2, 0.32);
        plaza.add(leg);
      }

      // Glowing modern architectural bollard
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.58, 8), steelPoleMat);
      bol.position.set(0.72, 0.32, 0.42);
      plaza.add(bol);
      const bolGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 8), ledWarmMat);
      bolGlow.position.set(0.72, 0.54, 0.42);
      plaza.add(bolGlow);

      this.group.add(plaza);

      // Sleek Digital Urban Wayfinding Totem at each Outer Ring intersection (r = 42.9)
      const tAngle = aveAngle - 0.07;
      const tx = Math.cos(tAngle) * 42.9;
      const tz = Math.sin(tAngle) * 42.9;
      const ty = getTerrainHeight(tx, tz);
      const totem = new THREE.Group();
      totem.position.set(tx, ty, tz);
      totem.rotation.y = -aveAngle;
      const tBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.85, 0.54), steelPoleMat);
      tBody.position.y = 0.925;
      tBody.castShadow = true;
      totem.add(tBody);
      const tScreen = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.38), ledCyanMat);
      tScreen.position.y = 1.24;
      totem.add(tScreen);
      this.group.add(totem);
    }
  }

  private createLanternPost(
    steelMat: THREE.Material,
    glowMat: THREE.Material,
    withHalo: boolean
  ): THREE.Group {
    const g = new THREE.Group();
    // Tapered modern brushed-steel streetlamp mast
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.28, 8), steelMat);
    base.position.y = 0.14;
    g.add(base);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 2.75, 8), steelMat);
    pole.position.y = 1.52;
    pole.castShadow = true;
    g.add(pole);

    // Sleek cantilevered modern luminaire head
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.16), steelMat);
    arm.position.set(0.3, 2.86, 0);
    arm.castShadow = true;
    g.add(arm);

    // Slim recessed LED light bar underneath luminaire
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.12), glowMat);
    ledBar.position.set(0.36, 2.81, 0);
    g.add(ledBar);

    if (withHalo) {
      const halo = new THREE.Sprite(this.lanternHaloMat);
      halo.position.set(0.36, 2.68, 0);
      halo.scale.setScalar(2.6);
      g.add(halo);
    }

    return g;
  }

  private populatePerimeterNature(): void {
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4b3629,
      roughness: 0.95
    });
    const pineMat = new THREE.MeshStandardMaterial({
      color: 0x26443d,
      roughness: 0.88
    });
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: 0xeaf4fc,
      roughness: 0.82
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x455669,
      roughness: 0.9,
      flatShading: true
    });
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x8ad0f0,
      emissive: 0x1a3e59,
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.15,
      flatShading: true
    });

    // Seeded pseudo-random helper for repeatable pleasing layout
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Snow-laden spruce trees along expanded outer perimeter (r = 62..82)
    for (let i = 0; i < 120; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = 62.2 + rand() * 20.0;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = getTerrainHeight(x, z);

      const scale = 0.75 + rand() * 0.95;
      const tree = new THREE.Group();
      tree.position.set(x, y - 0.12, z);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 1.3 * scale, 6),
        trunkMat
      );
      trunk.position.y = 0.65 * scale;
      trunk.castShadow = true;
      tree.add(trunk);

      // 3 tiered snowy boughs
      const tiers = [
        { y: 1.75, r: 1.45, h: 2.0 },
        { y: 2.95, r: 1.12, h: 1.75 },
        { y: 4.0, r: 0.72, h: 1.45 }
      ];
      for (const tier of tiers) {
        const foliage = new THREE.Mesh(
          new THREE.ConeGeometry(tier.r * scale, tier.h * scale, 7),
          pineMat
        );
        foliage.position.y = tier.y * scale;
        foliage.castShadow = true;
        foliage.receiveShadow = true;
        tree.add(foliage);

        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(tier.r * 0.92 * scale, tier.h * 0.44 * scale, 7),
          snowCapMat
        );
        cap.position.y = (tier.y + tier.h * 0.31) * scale;
        cap.receiveShadow = true;
        tree.add(cap);
      }

      const tiltX = (rand() - 0.5) * 0.08;
      const tiltZ = (rand() - 0.5) * 0.08;
      tree.rotation.set(tiltX, rand() * Math.PI * 2, tiltZ);
      this.group.add(tree);
      this.trees.push({
        group: tree,
        phase: rand() * Math.PI * 2,
        baseRotX: tiltX,
        baseRotZ: tiltZ
      });
    }

    // Frozen boulders & jagged glacial ice spires along expanded rim
    for (let i = 0; i < 46; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = 61.6 + rand() * 20;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = getTerrainHeight(x, z);

      const isIce = i % 3 === 0;
      if (isIce) {
        const spire = new THREE.Mesh(
          new THREE.ConeGeometry(0.65 + rand() * 0.9, 2.6 + rand() * 3.2, 5),
          iceMat
        );
        spire.position.set(x, y + 1.0, z);
        spire.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI, (rand() - 0.5) * 0.35);
        spire.castShadow = true;
        this.group.add(spire);
      } else {
        const s = 0.7 + rand() * 1.4;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
        rock.scale.set(1.2, 0.65, 0.95);
        rock.position.set(x, y + s * 0.25, z);
        rock.rotation.set(rand(), rand(), rand());
        rock.castShadow = true;
        rock.receiveShadow = true;
        this.group.add(rock);
      }
    }
  }

  private populateResourceNodes(): void {
    const coalMat = new THREE.MeshStandardMaterial({
      color: 0x1b2026,
      roughness: 0.45,
      metalness: 0.42,
      flatShading: true
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.textures.timber,
      color: 0x8e6748,
      roughness: 0.9
    });
    const stakeMat = new THREE.MeshStandardMaterial({
      color: 0xc28a4b,
      roughness: 0.8
    });

    const nodeSpecs: Array<{ kind: 'coal' | 'wood'; angle: number; radius: number }> = [
      { kind: 'coal', angle: 0.45, radius: 59.2 },
      { kind: 'coal', angle: 2.55, radius: 59.6 },
      { kind: 'coal', angle: 4.55, radius: 59.2 },
      { kind: 'wood', angle: 1.5, radius: 59.4 },
      { kind: 'wood', angle: 3.55, radius: 59.2 },
      { kind: 'wood', angle: 5.6, radius: 59.4 }
    ];

    nodeSpecs.forEach((spec, idx) => {
      const x = Math.cos(spec.angle) * spec.radius;
      const z = Math.sin(spec.angle) * spec.radius;
      const y = getTerrainHeight(x, z);
      const group = new THREE.Group();
      group.position.set(x, y, z);

      const harvestTrees: THREE.Group[] = [];
      if (spec.kind === 'coal') {
        for (let c = 0; c < 5; c++) {
          const chunk = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.7 + (c === 0 ? 0.55 : 0.25), 0),
            coalMat
          );
          const ca = (c / 5) * Math.PI * 2;
          chunk.position.set(
            c === 0 ? 0 : Math.cos(ca) * 0.95,
            c === 0 ? 0.55 : 0.35,
            c === 0 ? 0 : Math.sin(ca) * 0.95
          );
          chunk.scale.set(1.15, 0.78, 1.0);
          chunk.castShadow = true;
          chunk.receiveShadow = true;
          group.add(chunk);
        }
        // Marker beacon post
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.8, 5), stakeMat);
        beacon.position.set(1.4, 0.9, 0.3);
        group.add(beacon);
        const flag = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.28, 0.04),
          new THREE.MeshStandardMaterial({
            color: 0xe68d38,
            emissive: 0xb85a12,
            emissiveIntensity: 0.4
          })
        );
        flag.position.set(1.62, 1.62, 0.3);
        group.add(flag);
      } else {
        // Felled timber stack
        for (let row = 0; row < 3; row++) {
          const count = 3 - row;
          for (let j = 0; j < count; j++) {
            const log = new THREE.Mesh(
              new THREE.CylinderGeometry(0.24, 0.25, 2.4, 7),
              woodMat
            );
            log.rotation.z = Math.PI / 2;
            log.position.set(0, 0.25 + row * 0.4, (j - (count - 1) / 2) * 0.52);
            log.castShadow = true;
            log.receiveShadow = true;
            group.add(log);
          }
        }
        // Timber stump
        const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.55, 7), woodMat);
        stump.position.set(1.5, 0.25, 0.65);
        stump.castShadow = true;
        group.add(stump);

        // Fresh bark-free sawn heartwood ring on top of stump
        const stumpTop = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.04, 7),
          new THREE.MeshStandardMaterial({ color: 0xdcb47e, roughness: 0.85 })
        );
        stumpTop.position.set(1.5, 0.53, 0.65);
        group.add(stumpTop);

        // 3 Standing Harvestable Snow-Dusted Pine Trees that shake & tilt when sawyers chop them!
        const pineLeafMat = new THREE.MeshStandardMaterial({ color: 0x1e4035, roughness: 0.92 });
        const treeSnowMat = new THREE.MeshStandardMaterial({ color: 0xe7eff6, roughness: 0.86 });
        const treeOffsets: Array<[number, number, number]> = [
          [-1.55, -0.95, 1.05],
          [0.35, -1.65, 1.22],
          [2.05, -0.8, 0.92]
        ];
        for (const [tx, tz, sc] of treeOffsets) {
          const tree = new THREE.Group();
          tree.position.set(tx, 0, tz);
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.28 * sc, 1.8 * sc, 7), woodMat);
          trunk.position.y = 0.9 * sc;
          trunk.castShadow = true;
          tree.add(trunk);
          for (let tier = 0; tier < 3; tier++) {
            const cone = new THREE.Mesh(
              new THREE.ConeGeometry((1.28 - tier * 0.28) * sc, (1.65 - tier * 0.2) * sc, 7),
              pineLeafMat
            );
            cone.position.y = (1.95 + tier * 1.05) * sc;
            cone.castShadow = true;
            tree.add(cone);
            const snowCap = new THREE.Mesh(
              new THREE.ConeGeometry((1.1 - tier * 0.26) * sc, 0.55 * sc, 7),
              treeSnowMat
            );
            snowCap.position.y = (2.42 + tier * 1.02) * sc;
            tree.add(snowCap);
          }
          group.add(tree);
          harvestTrees.push(tree);
        }
      }

      const id = `${spec.kind}-${idx}`;
      group.userData = { pickType: 'resource', resourceId: id, resourceKind: spec.kind };
      group.traverse((child) => {
        child.userData = { pickType: 'resource', resourceId: id, resourceKind: spec.kind };
      });
      this.group.add(group);
      this.resourceNodes.push({
        id,
        kind: spec.kind,
        x,
        z,
        mesh: group,
        cooldown: 0,
        chopShake: 0,
        harvestTrees
      });
    });
  }

  /**
   * Automatically constructs a paved modern asphalt driveway apron & concrete curbs
   * connecting any newly built residence or factory cleanly to its adjacent ring road,
   * PLUS an automatic free-space Side Garden (for dorms) or Road-Connected Side Parking Lot
   * (for shops, police, civic & factories) strictly clear of all roads, sidewalks, and buildings!
   */
  ensureDormWalkway(
    building: {
      id: string;
      ring: 'inner' | 'outer';
      angle: number;
      radius: number;
    },
    kind: 'dorm' | 'shop' | 'police' | 'civic' | 'industrial' = 'dorm'
  ): void {
    const dorm = building;
    if (this.builtWalkways.has(dorm.id)) return;
    this.builtWalkways.add(dorm.id);

    const asphaltMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt,
      color: 0x303741,
      roughness: 0.84,
      metalness: 0.08
    });
    const curbMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0xaab4be,
      roughness: 0.78
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xe2eaf2,
      roughness: 0.62
    });

    const ringR = dorm.ring === 'inner' ? 8.4 : dorm.radius > 40 ? 40.4 : 24.8;
    const startR = ringR + 1.9;
    const endR = dorm.radius - 3.3;

    const pathGroup = new THREE.Group();

    // 1. Continuous paved asphalt driveway spur straight from the ring road to the building apron
    if (endR > startR + 0.2) {
      pathGroup.add(
        this.createTerrainRadialRoad(dorm.angle, ringR + 0.4, endR, 0.78, 8, 0.056, asphaltMat, 0.25)
      );

      // Raised concrete curbs framing both sides of the driveway
      const cos = Math.cos(dorm.angle);
      const sin = Math.sin(dorm.angle);
      const px = -sin;
      const pz = cos;
      const midR = (startR + endR) * 0.5;
      const len = Math.max(0.5, endR - startR);
      for (const side of [-1, 1]) {
        const cx = cos * midR + px * side * 0.84;
        const cz = sin * midR + pz * side * 0.84;
        const cy = getTerrainHeight(cx, cz);
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, len), curbMat);
        curb.position.set(cx, cy + 0.052, cz);
        curb.rotation.y = -dorm.angle + Math.PI / 2;
        curb.receiveShadow = true;
        pathGroup.add(curb);
      }

      // Crisp white pedestrian entry bar at the driveway mouth
      for (const off of [-0.42, 0, 0.42]) {
        const sx = cos * (ringR + 1.25) + px * off;
        const sz = sin * (ringR + 1.25) + pz * off;
        const sy = getTerrainHeight(sx, sz);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.4), stripeMat);
        bar.position.set(sx, sy + 0.068, sz);
        bar.rotation.y = -dorm.angle + Math.PI / 2;
        pathGroup.add(bar);
      }
    }

    // 2. Modern LED streetlamp beside the new driveway junction on outer/mid rings
    if (dorm.ring === 'outer') {
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0x262e38,
        roughness: 0.36,
        metalness: 0.78
      });
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xfff0cc,
        emissive: 0xffb347,
        emissiveIntensity: 2.3
      });
      const lx = Math.cos(dorm.angle + 0.065) * (ringR + 1.25);
      const lz = Math.sin(dorm.angle + 0.065) * (ringR + 1.25);
      const lamp = this.createLanternPost(steelMat, glowMat, false);
      lamp.position.set(lx, getTerrainHeight(lx, lz), lz);
      lamp.rotation.y = -dorm.angle;
      pathGroup.add(lamp);
    }

    // 3. AUTOMATIC FREE-SPACE SIDE AMENITY:
    //    - Dorms get a lush Modern Side Garden in the clearest adjacent open space
    //    - Shops / Police / Civic / Factories get a compact Road-Connected Side Parking Lot!
    this.buildAutomaticSideAmenity(pathGroup, dorm, kind, ringR, asphaltMat, curbMat, stripeMat);

    this.walkwayGroup.add(pathGroup);
  }

  /**
   * Detects the clearest free side beside a newly constructed building (strictly avoiding
   * diagonal avenues, ring roads, sidewalks, neighboring buildings, and existing amenities)
   * and automatically places either a Side Garden (dorms) or a Road-Connected Side Parking Lot!
   */
  private buildAutomaticSideAmenity(
    parent: THREE.Group,
    building: { id: string; ring: 'inner' | 'outer'; angle: number; radius: number },
    kind: 'dorm' | 'shop' | 'police' | 'civic' | 'industrial',
    ringR: number,
    asphaltMat: THREE.Material,
    curbMat: THREE.Material,
    stripeMat: THREE.Material
  ): void {
    const lotR = building.radius - 0.85;
    const lotW = 2.26;
    const lotD = building.ring === 'inner' ? 3.35 : 3.55;
    const tangentOffset = 5.02; // 3.60m building half-width + 0.29m clear gap + 1.13m amenity half-width
    const dAngle = tangentOffset / lotR;
    const avenueAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];

    let best: { angle: number; x: number; z: number; clearance: number } | null = null;
    for (const side of [-1, 1]) {
      const candAngle = building.angle + side * dAngle;
      const cx = Math.cos(candAngle) * lotR;
      const cz = Math.sin(candAngle) * lotR;

      // 1. Verify strict clearance from all 4 diagonal avenues (road + both raised sidewalks = 2.0m half-width)
      let minAveDist = Infinity;
      for (const a of avenueAngles) {
        const along = Math.cos(a) * cx + Math.sin(a) * cz;
        if (along > 0) {
          const perp = Math.abs(-Math.sin(a) * cx + Math.cos(a) * cz);
          if (perp < minAveDist) minAveDist = perp;
        }
      }
      if (minAveDist < 3.45) continue;

      // 2. Verify zero overlap with any already-built side garden or parking lot
      let overlaps = false;
      for (const s of this.sideAmenitySpots) {
        if (Math.hypot(cx - s.x, cz - s.z) < s.r + 1.35) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      if (!best || minAveDist > best.clearance) {
        best = { angle: candAngle, x: cx, z: cz, clearance: minAveDist };
      }
    }

    if (!best) return;
    this.sideAmenitySpots.push({ x: best.x, z: best.z, r: 1.35 });

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.38, metalness: 0.74 });
    const ledWarmMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffb347,
      emissiveIntensity: 2.0
    });
    const y = getTerrainHeight(best.x, best.z);

    const amenity = new THREE.Group();
    amenity.position.set(best.x, y, best.z);
    // Local +Z faces inward straight toward the adjacent ring road & City Center
    amenity.rotation.y = Math.atan2(-best.x, -best.z);

    if (kind === 'dorm') {
      // --- AUTOMATIC MODERN SIDE GARDEN FOR RESIDENTIAL DORMS ---
      const lawnMat = new THREE.MeshStandardMaterial({ color: 0x356b4b, roughness: 0.88 });
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x23523d, roughness: 0.86 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x543c2c, roughness: 0.92 });
      const bushMat = new THREE.MeshStandardMaterial({ color: 0x2c6449, roughness: 0.82 });
      const flowerMat = new THREE.MeshStandardMaterial({ color: 0xe8a84a, roughness: 0.74 });
      const benchWoodMat = new THREE.MeshStandardMaterial({
        map: this.textures.timber,
        color: 0xc8996e,
        roughness: 0.7
      });
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xeaf4fc, roughness: 0.82 });

      // Dark-slate border curb + concrete terrace + lush winter-hardy turf
      const border = new THREE.Mesh(new THREE.BoxGeometry(lotW + 0.16, 0.08, lotD + 0.16), steelMat);
      border.position.y = 0.04;
      border.receiveShadow = true;
      amenity.add(border);

      const terrace = new THREE.Mesh(new THREE.BoxGeometry(lotW, 0.1, lotD), curbMat);
      terrace.position.y = 0.05;
      terrace.receiveShadow = true;
      amenity.add(terrace);

      const turf = new THREE.Mesh(new THREE.BoxGeometry(lotW - 0.34, 0.115, lotD - 0.42), lawnMat);
      turf.position.y = 0.058;
      turf.receiveShadow = true;
      amenity.add(turf);

      // Stepping-stone garden path leading straight from the garden to the inner ring sidewalk
      const toSidewalk = lotR - lotD * 0.5 - (ringR + 2.0);
      const steps = Math.max(2, Math.min(4, Math.floor(toSidewalk / 0.85)));
      for (let i = 0; i < steps; i++) {
        const paver = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 0.5), curbMat);
        paver.position.set(0, 0.035, lotD * 0.5 + 0.42 + i * 0.82);
        paver.receiveShadow = true;
        amenity.add(paver);
      }

      // Ornamental frosted Nordic pine at the rear corner
      const tree = new THREE.Group();
      tree.position.set(-0.46, 0.1, -0.88);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.48, 6), trunkMat);
      trunk.position.y = 0.24;
      trunk.castShadow = true;
      tree.add(trunk);
      const t1 = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.78, 7), pineMat);
      t1.position.y = 0.72;
      t1.castShadow = true;
      tree.add(t1);
      const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.64, 7), pineMat);
      t2.position.y = 1.14;
      t2.castShadow = true;
      tree.add(t2);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.28, 7), snowMat);
      cap.position.y = 1.42;
      tree.add(cap);
      amenity.add(tree);

      // 3 Sculpted evergreen shrubs with warm golden blooms
      for (const [bx, bz] of [
        [0.52, -1.05],
        [0.58, -0.35],
        [-0.58, 0.18]
      ]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), bushMat);
        bush.position.set(bx, 0.26, bz);
        bush.castShadow = true;
        amenity.add(bush);
        const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), flowerMat);
        bloom.position.set(bx, 0.47, bz);
        amenity.add(bloom);
      }

      // Sleek modern cedar garden bench facing the path
      const bench = new THREE.Group();
      bench.position.set(0.12, 0.1, 0.78);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.065, 0.34), benchWoodMat);
      seat.position.y = 0.3;
      seat.castShadow = true;
      bench.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.055), benchWoodMat);
      back.position.set(0, 0.45, -0.14);
      bench.add(back);
      for (const lx of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.3, 0.28), steelMat);
        leg.position.set(lx, 0.15, 0);
        bench.add(leg);
      }
      amenity.add(bench);

      // 2 Warm architectural garden bollard lights framing the front entry
      for (const lx of [-0.72, 0.72]) {
        const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.54, 8), steelMat);
        bol.position.set(lx, 0.27, lotD * 0.5 - 0.16);
        amenity.add(bol);
        const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.09, 8), ledWarmMat);
        glow.position.set(lx, 0.48, lotD * 0.5 - 0.16);
        amenity.add(glow);
      }
    } else {
      // --- AUTOMATIC ROAD-CONNECTED MODERN SIDE PARKING LOT FOR SHOPS / POLICE / CIVIC / FACTORIES ---
      // 1. Paved dark-asphalt parking apron + raised perimeter concrete curbs (open on +Z road side!)
      const pad = new THREE.Mesh(new THREE.BoxGeometry(lotW, 0.07, lotD), asphaltMat);
      pad.position.y = 0.035;
      pad.receiveShadow = true;
      amenity.add(pad);

      const curbBack = new THREE.Mesh(new THREE.BoxGeometry(lotW + 0.22, 0.1, 0.14), curbMat);
      curbBack.position.set(0, 0.05, -lotD * 0.5 - 0.05);
      amenity.add(curbBack);
      for (const sx of [-1, 1]) {
        const curbSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, lotD + 0.1), curbMat);
        curbSide.position.set(sx * (lotW * 0.5 + 0.05), 0.05, 0);
        amenity.add(curbSide);
      }

      // 2. Crisp white painted parking bay lines (2 spacious bays side-by-side) + rubber wheel stops
      for (const lx of [-0.98, 0, 0.98]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 1.95), stripeMat);
        line.position.set(lx, 0.076, -0.45);
        amenity.add(line);
      }
      for (const wx of [-0.5, 0.5]) {
        const stop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.12), curbMat);
        stop.position.set(wx, 0.08, -1.28);
        amenity.add(stop);
      }

      // 3. Illuminated Blue "P" Parking Sign Post + Warm LED Parking Bollard
      const pSignPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.55, 8), steelMat);
      pSignPost.position.set(lotW * 0.5 - 0.12, 0.78, lotD * 0.5 - 0.24);
      amenity.add(pSignPost);
      const pSignBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.38, 0.06),
        new THREE.MeshStandardMaterial({
          color: 0x2272c8,
          emissive: 0x164c8f,
          emissiveIntensity: 0.7,
          roughness: 0.3
        })
      );
      pSignBoard.position.set(lotW * 0.5 - 0.12, 1.48, lotD * 0.5 - 0.24);
      amenity.add(pSignBoard);
      const pMark = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.075), stripeMat);
      pMark.position.set(lotW * 0.5 - 0.12, 1.48, lotD * 0.5 - 0.24);
      amenity.add(pMark);

      const pBol = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.62, 8), steelMat);
      pBol.position.set(-lotW * 0.5 + 0.12, 0.31, lotD * 0.5 - 0.24);
      amenity.add(pBol);
      const pBolGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 8), ledWarmMat);
      pBolGlow.position.set(-lotW * 0.5 + 0.12, 0.56, lotD * 0.5 - 0.24);
      amenity.add(pBolGlow);

      // 4. Direct Paved Asphalt Access Road connecting straight from the Parking Lot into the Ring Road!
      const roadEndR = lotR - lotD * 0.5 + 0.15;
      const roadStartR = ringR + 0.4;
      if (roadEndR > roadStartR + 0.4) {
        parent.add(
          this.createTerrainRadialRoad(
            best.angle,
            roadStartR,
            roadEndR,
            0.72,
            8,
            0.056,
            asphaltMat,
            0.25
          )
        );
        const cos = Math.cos(best.angle);
        const sin = Math.sin(best.angle);
        const px = -sin;
        const pz = cos;
        const curbStart = ringR + 1.9;
        const curbLen = Math.max(0.4, roadEndR - curbStart);
        const midR = (curbStart + roadEndR) * 0.5;
        for (const side of [-1, 1]) {
          const cx = cos * midR + px * side * 0.78;
          const cz = sin * midR + pz * side * 0.78;
          const curb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, curbLen), curbMat);
          curb.position.set(cx, getTerrainHeight(cx, cz) + 0.052, cz);
          curb.rotation.y = -best.angle + Math.PI / 2;
          curb.receiveShadow = true;
          parent.add(curb);
        }
        // Crisp white entry bar at the parking driveway mouth
        for (const off of [-0.36, 0, 0.36]) {
          const sx = cos * (ringR + 1.25) + px * off;
          const sz = sin * (ringR + 1.25) + pz * off;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.36), stripeMat);
          bar.position.set(sx, getTerrainHeight(sx, sz) + 0.068, sz);
          bar.rotation.y = -best.angle + Math.PI / 2;
          parent.add(bar);
        }
      }

      // 5. Parked Modern City Vehicles matched to building type (customer EV sedan / police cruiser / utility van!)
      const hash = building.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const carColors =
        kind === 'police'
          ? [0x1c2c44, 0xe8eef5]
          : kind === 'industrial'
            ? [0xd98a2b, 0x4b5c6e]
            : [0x2f5a82, 0x9e3c3c, 0x346b59, 0xd8dfe8];
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x162638, roughness: 0.14, metalness: 0.65 });
      const tireMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.85 });

      const addParkedCar = (bx: number, colorHex: number, isPolice: boolean) => {
        const car = new THREE.Group();
        car.position.set(bx, 0.07, -0.36);
        const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.58 });
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.3, 1.48), bodyMat);
        chassis.position.y = 0.26;
        chassis.castShadow = true;
        car.add(chassis);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.26, 0.82), glassMat);
        cabin.position.set(0, 0.52, -0.08);
        car.add(cabin);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.8), bodyMat);
        roof.position.set(0, 0.66, -0.08);
        car.add(roof);
        for (const wx of [-0.38, 0.38]) {
          for (const wz of [-0.46, 0.46]) {
            const w = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.11, 10), tireMat);
            w.rotation.z = Math.PI / 2;
            w.position.set(wx, 0.16, wz);
            car.add(w);
          }
        }
        // Headlights facing out (+Z toward the road)
        for (const hx of [-0.24, 0.24]) {
          const hl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.04), ledWarmMat);
          hl.position.set(hx, 0.3, 0.745);
          car.add(hl);
        }
        if (isPolice) {
          const barR = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.07, 0.12),
            new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff2222, emissiveIntensity: 2.0 })
          );
          barR.position.set(-0.13, 0.72, -0.06);
          car.add(barR);
          const barB = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.07, 0.12),
            new THREE.MeshStandardMaterial({ color: 0x3b9eff, emissive: 0x1a7eff, emissiveIntensity: 2.0 })
          );
          barB.position.set(0.13, 0.72, -0.06);
          car.add(barB);
        }
        amenity.add(car);
      };

      addParkedCar(-0.48, carColors[hash % carColors.length], kind === 'police');
      if (kind === 'shop' || kind === 'police' || kind === 'civic' || hash % 2 === 0) {
        addParkedCar(0.48, carColors[(hash + 1) % carColors.length], kind === 'police');
      }
    }

    parent.add(amenity);
  }

  /**
   * Renders a Cities: Skylines-style user-drawn 2-lane modern asphalt road segment
   * with raised concrete sidewalks on BOTH sides, yellow center dashes, crosswalk bars, and LED streetlamps!
   */
  addCustomRoadMesh(seg: CustomRoadSegment): void {
    if (this.builtCustomRoads.has(seg.id)) return;
    this.builtCustomRoads.add(seg.id);

    const g = new THREE.Group();
    const mx = (seg.x1 + seg.x2) * 0.5;
    const mz = (seg.z1 + seg.z2) * 0.5;
    const my = getTerrainHeight(mx, mz);
    const len = seg.length;
    const yaw = Math.atan2(seg.x2 - seg.x1, seg.z2 - seg.z1);

    const asphaltMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt,
      color: 0x262c34,
      roughness: 0.84,
      metalness: 0.08
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0xaab4be,
      roughness: 0.78
    });
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0xe8b648,
      roughness: 0.55
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xe6eef6,
      roughness: 0.58
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.36, metalness: 0.78 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffb347,
      emissiveIntensity: 2.2
    });

    g.position.set(mx, my, mz);
    g.rotation.y = yaw;

    // 2-lane asphalt carriageway (2.30 m wide) + rounded intersection end caps
    const roadMesh = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.055, len + 0.6), asphaltMat);
    roadMesh.position.y = 0.04;
    roadMesh.receiveShadow = true;
    g.add(roadMesh);

    for (const ez of [-len * 0.5, len * 0.5]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.056, 14), asphaltMat);
      cap.position.set(0, 0.04, ez);
      cap.receiveShadow = true;
      g.add(cap);
    }

    // Raised concrete sidewalks on BOTH sides (0.85 m wide each)
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.085, len), sidewalkMat);
      sw.position.set(side * 1.575, 0.055, 0);
      sw.receiveShadow = true;
      g.add(sw);
    }

    // Dashed yellow center lane markings
    const dashCount = Math.max(1, Math.floor(len / 2.4));
    for (let i = 0; i < dashCount; i++) {
      const dz = -len * 0.5 + (i + 0.5) * (len / dashCount);
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.015, 1.1), dashMat);
      dash.position.set(0, 0.072, dz);
      g.add(dash);
    }

    // Crisp white crosswalk bars at both ends
    for (const ez of [-len * 0.5 + 0.7, len * 0.5 - 0.7]) {
      for (const ox of [-0.72, -0.24, 0.24, 0.72]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.015, 0.55), stripeMat);
        bar.position.set(ox, 0.073, ez);
        g.add(bar);
      }
    }

    // Modern LED streetlamps every ~10m along the sidewalk
    const lampCount = Math.max(1, Math.floor(len / 10));
    for (let i = 0; i < lampCount; i++) {
      const lz = -len * 0.5 + (i + 0.5) * (len / lampCount);
      const side = i % 2 === 0 ? 1 : -1;
      const lamp = this.createLanternPost(steelMat, glowMat, false);
      lamp.position.set(side * 1.85, 0.08, lz);
      lamp.rotation.y = side > 0 ? Math.PI : 0;
      g.add(lamp);
    }

    this.customRoadsGroup.add(g);
  }

  /**
   * Connects a freely placed house cleanly to its nearest custom road or ring road with a paved driveway!
   */
  addFreeHouseDriveway(hx: number, hz: number, roadPt: { x: number; z: number }): void {
    const dx = roadPt.x - hx;
    const dz = roadPt.z - hz;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.2) return;
    const ux = dx / dist;
    const uz = dz / dist;
    const startX = hx + ux * 2.5;
    const startZ = hz + uz * 2.5;
    const len = Math.max(0.8, dist - 2.6);
    const mx = (startX + roadPt.x) * 0.5;
    const mz = (startZ + roadPt.z) * 0.5;
    const yaw = Math.atan2(dx, dz);

    const asphaltMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt,
      color: 0x303741,
      roughness: 0.84
    });
    const curbMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: 0xaab4be,
      roughness: 0.78
    });
    const dg = new THREE.Group();
    dg.position.set(mx, getTerrainHeight(mx, mz), mz);
    dg.rotation.y = yaw;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.055, len), asphaltMat);
    pad.position.y = 0.038;
    pad.receiveShadow = true;
    dg.add(pad);
    for (const s of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, len), curbMat);
      curb.position.set(s * 0.84, 0.048, 0);
      dg.add(curb);
    }
    this.walkwayGroup.add(dg);
  }

  private clearPreviewGroup(): void {
    this.previewGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });
    while (this.previewGroup.children.length > 0) {
      this.previewGroup.remove(this.previewGroup.children[0]);
    }
  }

  hideBuildPreview(): void {
    if (this.previewGroup.children.length > 0) {
      this.clearPreviewGroup();
    }
  }

  /**
   * Live Cities: Skylines 3D Ghost Road Pre-Detection Preview (Green = Valid, Red = Blocked!)
   */
  updateRoadPreview(
    x1: number,
    z1: number,
    x2: number | null,
    z2: number | null,
    valid: boolean
  ): void {
    this.clearPreviewGroup();
    const color = valid ? 0x2de08e : 0xff4d4d;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });

    // Start snap node ring
    const r1 = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.55, 22), ringMat);
    r1.rotation.x = -Math.PI / 2;
    r1.position.set(x1, getTerrainHeight(x1, z1) + 0.12, z1);
    this.previewGroup.add(r1);

    if (x2 !== null && z2 !== null) {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len > 0.3) {
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const yaw = Math.atan2(x2 - x1, z2 - z1);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.08, len), mat);
        strip.position.set(mx, getTerrainHeight(mx, mz) + 0.1, mz);
        strip.rotation.y = yaw;
        this.previewGroup.add(strip);

        const r2 = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.55, 22), ringMat);
        r2.rotation.x = -Math.PI / 2;
        r2.position.set(x2, getTerrainHeight(x2, z2) + 0.12, z2);
        this.previewGroup.add(r2);
      }
    }
  }

  /**
   * Live 3D Pre-Detection Ghost House Preview (Green = Valid, Red = Blocked!)
   */
  updateHousePreview(
    x: number,
    z: number,
    rotY: number,
    width: number,
    depth: number,
    valid: boolean,
    roadPt: { x: number; z: number } | null
  ): void {
    this.clearPreviewGroup();
    const color = valid ? 0x2de08e : 0xff4d4d;
    const fillMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const lineMat = new THREE.LineBasicMaterial({ color });

    const g = new THREE.Group();
    g.position.set(x, getTerrainHeight(x, z), z);
    g.rotation.y = rotY;

    const boxGeom = new THREE.BoxGeometry(width, 2.6, depth);
    const ghost = new THREE.Mesh(boxGeom, fillMat);
    ghost.position.y = 1.3;
    g.add(ghost);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeom), lineMat);
    edges.position.y = 1.3;
    g.add(edges);

    // Front-door facing chevron indicator (+Z)
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 3), fillMat);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 0.25, depth * 0.5 + 0.65);
    g.add(arrow);

    this.previewGroup.add(g);

    // Subtle snapped driveway preview line to nearest road
    if (valid && roadPt) {
      const dx = roadPt.x - x;
      const dz = roadPt.z - z;
      const len = Math.hypot(dx, dz);
      if (len > 2.4) {
        const mx = (x + roadPt.x) * 0.5;
        const mz = (z + roadPt.z) * 0.5;
        const conn = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, Math.max(0.5, len - depth * 0.5)), fillMat);
        conn.position.set(mx, getTerrainHeight(mx, mz) + 0.09, mz);
        conn.rotation.y = Math.atan2(dx, dz);
        this.previewGroup.add(conn);
      }
    }
  }

  /**
   * Dynamically melts snow and warms the ground vertices around the Central
   * Furnace and around every established/upgraded Dorm.
   */
  updateTerrainWarmth(
    furnaceMeltRadius: number,
    dorms: DormData[],
    hunterLodges: HunterLodgeData[] = [],
    cookhouses: CookhouseData[] = [],
    sawmills: SawmillData[] = [],
    carpentries: CarpentryData[] = [],
    exportHouses: ExportHouseData[] = [],
    hospitals: HospitalData[] = [],
    coalMines: CoalMineData[] = [],
    coalRefineries: CoalRefineryData[] = [],
    armyCamps: ArmyCampData[] = [],
    prisons: PrisonData[] = [],
    greenhouses: GreenhouseData[] = []
  ): void {
    const pos = this.terrainGeom.attributes.position;
    const col = this.terrainGeom.attributes.color;
    const warmSoil = new THREE.Color('#788492');
    const frostSlate = new THREE.Color('#9eaab8');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);

      tmp.setRGB(
        this.baseVertexColors[i * 3],
        this.baseVertexColors[i * 3 + 1],
        this.baseVertexColors[i * 3 + 2]
      );

      let melt = 0;
      if (r < furnaceMeltRadius) {
        const f = 1 - r / furnaceMeltRadius;
        melt = Math.max(melt, Math.pow(f, 1.35) * 0.85);
      }

      for (const dorm of dorms) {
        const meltRadius =
          4.4 +
          (dorm.exterior.porch - 1) * 1.2 +
          (dorm.exterior.yard - 1) * 0.75 +
          (dorm.exterior.chimney - 1) * 0.45 +
          (dorm.exterior.roof - 1) * 0.35 +
          (dorm.exterior.walls - 1) * 0.3;
        const dist = Math.hypot(x - dorm.x, z - dorm.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.2) * (0.58 + dorm.tier * 0.12));
        }
      }

      for (const lodge of hunterLodges) {
        const meltRadius = 4.6 + (lodge.upgrades.exterior - 1) * 1.1 + (lodge.upgrades.hearth - 1) * 0.5;
        const dist = Math.hypot(x - lodge.x, z - lodge.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.2) * (0.55 + lodge.tier * 0.12));
        }
      }

      for (const ch of cookhouses) {
        const meltRadius = 4.8 + (ch.upgrades.exterior - 1) * 1.1 + (ch.upgrades.kitchen - 1) * 0.55;
        const dist = Math.hypot(x - ch.x, z - ch.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.2) * (0.58 + ch.tier * 0.12));
        }
      }

      for (const sm of sawmills) {
        const meltRadius = 4.6 + (sm.upgrades.exterior - 1) * 1.0 + (sm.upgrades.hearth - 1) * 0.45;
        const dist = Math.hypot(x - sm.x, z - sm.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.2) * (0.52 + sm.tier * 0.11));
        }
      }

      for (const cp of carpentries) {
        const meltRadius = 4.6 + (cp.upgrades.exterior - 1) * 1.0 + (cp.upgrades.kiln - 1) * 0.5;
        const dist = Math.hypot(x - cp.x, z - cp.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.2) * (0.55 + cp.tier * 0.12));
        }
      }

      for (const eh of exportHouses) {
        const meltRadius = 4.8 + (eh.upgrades.exterior - 1) * 1.1;
        const dist = Math.hypot(x - eh.x, z - eh.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.2) * (0.56 + eh.tier * 0.12));
        }
      }

      for (const h of hospitals) {
        const meltRadius = 5.8 + (h.upgrades.exterior - 1) * 1.25;
        const dist = Math.hypot(x - h.x, z - h.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.18) * (0.64 + h.tier * 0.12));
        }
      }

      for (const cm of coalMines) {
        const meltRadius = 4.6 + (cm.upgrades.exterior - 1) * 1.05;
        const dist = Math.hypot(x - cm.x, z - cm.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.2) * (0.55 + cm.tier * 0.12));
        }
      }

      for (const cr of coalRefineries) {
        const meltRadius = 5.3 + (cr.upgrades.exterior - 1) * 1.2;
        const dist = Math.hypot(x - cr.x, z - cr.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.18) * (0.62 + cr.tier * 0.12));
        }
      }

      for (const ac of armyCamps) {
        const meltRadius = 5.2 + (ac.upgrades.exterior - 1) * 1.15;
        const dist = Math.hypot(x - ac.x, z - ac.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.2) * (0.58 + ac.tier * 0.12));
        }
      }

      for (const pr of prisons) {
        const meltRadius = 4.9 + (pr.upgrades.exterior - 1) * 1.1;
        const dist = Math.hypot(x - pr.x, z - pr.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.2) * (0.54 + pr.tier * 0.12));
        }
      }

      for (const gh of greenhouses) {
        const meltRadius = 5.6 + (gh.upgrades.exterior - 1) * 1.25;
        const dist = Math.hypot(x - gh.x, z - gh.z);
        if (dist < meltRadius) {
          const f = 1 - dist / meltRadius;
          melt = Math.max(melt, Math.pow(f, 1.15) * (0.64 + gh.tier * 0.12));
        }
      }

      if (melt > 0.01) {
        const target = melt > 0.45 ? warmSoil : frostSlate;
        tmp.lerp(target, Math.min(0.88, melt));
      }

      col.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }

    col.needsUpdate = true;
  }

  spawnSmoke(x: number, y: number, z: number, scale = 0.65): void {
    if (this.smokeParticles.length > 130) return;
    let sprite = this.smokePool.pop();
    if (!sprite) {
      sprite = new THREE.Sprite(this.smokeSpriteMat.clone());
      this.particleGroup.add(sprite);
    }
    sprite.visible = true;
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    (sprite.material as THREE.SpriteMaterial).opacity = 0;
    this.smokeParticles.push({
      mesh: sprite,
      vx: 0.4 + Math.random() * 0.5,
      vy: 1.05 + Math.random() * 0.65,
      vz: 0.15 + (Math.random() - 0.5) * 0.4,
      life: 0,
      maxLife: 2.8 + Math.random() * 1.4,
      startScale: scale,
      endScale: scale * 3.1,
      isEmber: false
    });
  }

  spawnEmber(x: number, y: number, z: number): void {
    if (this.smokeParticles.length > 150) return;
    let sprite = this.emberPool.pop();
    if (!sprite) {
      sprite = new THREE.Sprite(this.emberSpriteMat.clone());
      this.particleGroup.add(sprite);
    }
    sprite.visible = true;
    sprite.position.set(
      x + (Math.random() - 0.5) * 0.7,
      y,
      z + (Math.random() - 0.5) * 0.7
    );
    sprite.scale.setScalar(0.24);
    (sprite.material as THREE.SpriteMaterial).opacity = 0.95;
    this.smokeParticles.push({
      mesh: sprite,
      vx: (Math.random() - 0.5) * 1.3,
      vy: 2.4 + Math.random() * 1.8,
      vz: (Math.random() - 0.5) * 1.3,
      life: 0,
      maxLife: 1.1 + Math.random() * 0.8,
      startScale: 0.24,
      endScale: 0.04,
      isEmber: true
    });
  }

  update(
    dt: number,
    elapsed: number,
    timeOfDay: number, // 0..24
    weather: WeatherType,
    furnaceActive: boolean,
    furnaceEmberRate: number,
    chimneyPoints: Array<{ x: number; y: number; z: number; scale: number }>
  ): void {
    // 1. Enhanced 5-Phase Day/Night & Weather Sky/Lighting Atmosphere
    const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle); // -1 midnight .. +1 noon
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.16) / 0.72, 0, 1);
    const nightFactor = THREE.MathUtils.clamp((-sunElev + 0.05) / 0.55, 0, 1);
    const twilightFactor = Math.exp(-Math.pow((sunElev - 0.02) / 0.2, 2));
    const isDawn = timeOfDay < 12;

    const stormFactor = weather === 'blizzard' ? 1 : weather === 'snowfall' ? 0.42 : 0;

    // Sky & fog palette (zero allocations per frame!)
    this.skyColor.copy(this.cNightSky).lerp(this.cDaySky, dayFactor);
    this.skyColor.lerp(isDawn ? this.cDawnSky : this.cDuskSky, twilightFactor * 0.62);
    this.skyColor.lerp(this.cBlizzardSky, stormFactor * 0.65);

    this.fogColor.copy(this.skyColor);
    this.fog.color.copy(this.fogColor);
    const baseFog = THREE.MathUtils.lerp(0.0076, 0.0112, nightFactor);
    this.fog.density =
      baseFog + (weather === 'blizzard' ? 0.015 : weather === 'snowfall' ? 0.0036 : 0);

    // Orbiting Sun & Moon Celestial Bodies
    const skyOrbitR = 112;
    const sunX = Math.cos(sunAngle) * skyOrbitR;
    const sunY = sunElev * 76;
    const sunZ = -48;
    this.sunMesh.position.set(sunX, sunY, sunZ);
    this.sunHalo.position.set(sunX, sunY, sunZ);
    const sunVisible = sunY > -6 && weather !== 'blizzard';
    this.sunMesh.visible = sunVisible;
    this.sunHalo.visible = sunVisible;
    if (sunVisible) {
      this.cSunTint.copy(this.cSunBase).lerp(this.cSunWarm, twilightFactor * 0.85);
      (this.sunMesh.material as THREE.MeshBasicMaterial).color.copy(this.cSunTint);
      (this.sunHalo.material as THREE.SpriteMaterial).color.copy(this.cSunTint);
      (this.sunHalo.material as THREE.SpriteMaterial).opacity =
        THREE.MathUtils.clamp((sunY + 6) / 26, 0, 1) * (1 - stormFactor * 0.6) * 0.58;
    }

    const moonX = -sunX;
    const moonY = -sunY;
    const moonZ = -42;
    this.moonMesh.position.set(moonX, moonY, moonZ);
    this.moonMesh.visible = moonY > -4 && weather !== 'blizzard';

    // Polar Starfield & Shimmering Aurora Borealis at Night
    const clearNight = nightFactor * (1 - stormFactor * 0.85);
    this.starMat.opacity = clearNight * (0.78 + Math.sin(elapsed * 2.2) * 0.12);
    this.starPoints.visible = this.starMat.opacity > 0.02;

    this.auroraMat.opacity = clearNight * (0.19 + Math.sin(elapsed * 0.9) * 0.05);
    this.auroraMesh.visible = this.auroraMat.opacity > 0.015;
    if (this.auroraMesh.visible) {
      const aPos = this.auroraMesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < aPos.count; i++) {
        const ax = aPos.getX(i);
        aPos.setY(i, this.auroraBaseY[i] + Math.sin(elapsed * 0.8 + ax * 0.09) * 2.2);
      }
      aPos.needsUpdate = true;
    }

    // Directional Sun / Moon Shadow Light
    const activeLightX = dayFactor > 0.15 ? Math.cos(sunAngle) * 52 : -Math.cos(sunAngle) * 44;
    const activeLightY = Math.max(14, Math.abs(sunElev) * 46 + 12);
    this.sunLight.position.set(activeLightX, activeLightY, 24);

    this.sunLight.color
      .copy(this.cMoon)
      .lerp(this.cSunDay, dayFactor)
      .lerp(isDawn ? this.cSunDawn : this.cSunDusk, twilightFactor * 0.72);

    this.sunLight.intensity =
      THREE.MathUtils.lerp(0.42, 1.72, dayFactor) * (1 - stormFactor * 0.48);
    this.hemiLight.intensity =
      THREE.MathUtils.lerp(0.3, 0.96, dayFactor) * (1 - stormFactor * 0.25);

    // Path lantern halos glow warmly from Dusk through Polar Night (zero GPU light loops!)
    this.lanternHaloMat.opacity =
      THREE.MathUtils.lerp(0.14, 0.56, nightFactor) + stormFactor * 0.16;

    // 2. Wind-driven Snow Particles
    const windX = weather === 'blizzard' ? 14.5 : weather === 'snowfall' ? 4.2 : 1.1;
    const windZ = weather === 'blizzard' ? 6.2 : weather === 'snowfall' ? 1.8 : 0.4;
    const fallMult = weather === 'blizzard' ? 2.1 : weather === 'snowfall' ? 1.15 : 0.55;
    this.snowMaterial.opacity =
      weather === 'blizzard' ? 0.92 : weather === 'snowfall' ? 0.72 : 0.28;
    this.snowMaterial.size = weather === 'blizzard' ? 0.54 : 0.38;

    const snowAttr = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
    const count = snowAttr.count;
    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      const windFactor = this.snowVelocities[ix];
      const fallSpeed = this.snowVelocities[ix + 1] * fallMult;
      const phase = this.snowVelocities[ix + 2];

      let px = this.snowPositions[ix] + (windX * windFactor + Math.sin(elapsed * 2 + phase) * 0.8) * dt;
      let py = this.snowPositions[ix + 1] - fallSpeed * dt;
      let pz = this.snowPositions[ix + 2] + (windZ * windFactor + Math.cos(elapsed * 1.7 + phase) * 0.6) * dt;

      if (py < 0) {
        py = 33 + Math.random() * 4;
        px = (Math.random() - 0.5) * 95;
        pz = (Math.random() - 0.5) * 95;
      }
      if (px > 48) px -= 96;
      if (px < -48) px += 96;
      if (pz > 48) pz -= 96;
      if (pz < -48) pz += 96;

      this.snowPositions[ix] = px;
      this.snowPositions[ix + 1] = py;
      this.snowPositions[ix + 2] = pz;
    }
    snowAttr.needsUpdate = true;

    // 3. Subtle Pine Tree Wind Sway
    const swayAmp = weather === 'blizzard' ? 0.065 : weather === 'snowfall' ? 0.025 : 0.01;
    const swayFreq = weather === 'blizzard' ? 4.2 : 1.7;
    for (const tree of this.trees) {
      tree.group.rotation.z =
        tree.baseRotZ + Math.sin(elapsed * swayFreq + tree.phase) * swayAmp;
      tree.group.rotation.x =
        tree.baseRotX + Math.cos(elapsed * swayFreq * 0.8 + tree.phase) * swayAmp * 0.6;
    }

    // 3b. Animate Harvestable Pine Tree Axe-Strike Shake!
    for (const rn of this.resourceNodes) {
      if (rn.chopShake > 0) {
        rn.chopShake = Math.max(0, rn.chopShake - dt * 1.6);
        const amp = rn.chopShake * 0.14;
        for (let i = 0; i < rn.harvestTrees.length; i++) {
          const t = rn.harvestTrees[i];
          t.rotation.z = Math.sin(elapsed * 26 + i * 2.1) * amp;
          t.rotation.x = Math.cos(elapsed * 22 + i * 1.7) * amp * 0.7;
        }
      } else if (rn.harvestTrees.length > 0 && rn.harvestTrees[0].rotation.z !== 0) {
        for (const t of rn.harvestTrees) {
          t.rotation.z *= 0.85;
          t.rotation.x *= 0.85;
        }
      }
    }

    // 4. Emit Chimney Smoke & Furnace Embers
    this.smokeEmitAccum += dt;
    if (this.smokeEmitAccum >= 0.24) {
      this.smokeEmitAccum = 0;
      if (furnaceActive) {
        this.spawnSmoke(0, 7.6, 0, 0.95);
      }
      for (const ch of chimneyPoints) {
        if (Math.random() < 0.65) {
          this.spawnSmoke(ch.x, ch.y, ch.z, ch.scale);
        }
      }
    }

    if (furnaceActive && furnaceEmberRate > 0) {
      this.emberEmitAccum += dt * furnaceEmberRate;
      if (this.emberEmitAccum >= 0.14) {
        this.emberEmitAccum = 0;
        this.spawnEmber(0, 7.4, 0);
      }
    }

    // 5. Update Pooled Smoke & Ember Particles (zero dispose/GC churn!)
    for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
      const p = this.smokeParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        if (p.isEmber) this.emberPool.push(p.mesh);
        else this.smokePool.push(p.mesh);
        this.smokeParticles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      const windPush = weather === 'blizzard' ? 2.6 : weather === 'snowfall' ? 1.1 : 0.35;
      p.mesh.position.x += (p.vx + windPush) * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += (p.vz + windPush * 0.4) * dt;

      const scale = THREE.MathUtils.lerp(p.startScale, p.endScale, t);
      p.mesh.scale.setScalar(scale);

      const mat = p.mesh.material as THREE.SpriteMaterial;
      mat.opacity = p.isEmber
        ? (1 - t) * 0.95
        : Math.sin(t * Math.PI) * 0.42;
    }
  }
}
