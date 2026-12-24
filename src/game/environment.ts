import * as THREE from 'three';
import {
  ArmyCampData,
  CarpentryData,
  PrisonData,
  CoalMineData,
  CoalRefineryData,
  CookhouseData,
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

  // Inner settlement bowl is flat with very subtle snow-drift waves outside furnace pad
  if (r < 7.2) {
    return 0;
  }

  let h = 0;
  if (r < 47.5) {
    const t = (r - 7.2) / 40.3;
    const drift =
      Math.sin(x * 0.16 + z * 0.11) * 0.09 +
      Math.cos(x * 0.09 - z * 0.18) * 0.07;
    h = drift * Math.sin(t * Math.PI);
    return h;
  }

  // Outer perimeter shelf & glacial crater cliffs (expanded basin for 32 buildable plots!)
  const shelfT = Math.min(1, (r - 47.5) / 11);
  h += shelfT * shelfT * 2.8;

  if (r > 55) {
    const wallT = Math.min(1, (r - 55) / 38);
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
  private readonly builtRingSegments = new Set<string>();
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
    const d = 56;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x6fa6d4, 0.55);
    this.rimLight.position.set(-36, 22, -30);
    scene.add(this.rimLight);

    // 2. Glacial Crater Terrain (expanded flat bowl for spacious Inner, Middle Road, and Outer Rings)
    const size = 180;
    const segs = 144;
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

      // Cleared dedicated circular roads:
      // 1. Inner Furnace Blvd (r=7.2), 2. Middle Circular Path (r=19.2), 3. Outer Blvd (r=30.8), 4. Rim Trail (r=42.0)
      if (r >= 5.8 && r <= 8.6) {
        const ringBand = 1 - Math.abs(r - 7.2) / 1.4;
        tmpColor.lerp(cPackedRoad, THREE.MathUtils.clamp(ringBand, 0, 1) * 0.58);
      } else if (r >= 17.7 && r <= 20.7) {
        const midBand = 1 - Math.abs(r - 19.2) / 1.5;
        tmpColor.lerp(cPackedRoad, THREE.MathUtils.clamp(midBand, 0, 1) * 0.54);
      } else if (r >= 29.5 && r <= 32.1) {
        const outerBand = 1 - Math.abs(r - 30.8) / 1.3;
        tmpColor.lerp(cPackedRoad, THREE.MathUtils.clamp(outerBand, 0, 1) * 0.5);
      } else if (r >= 40.9 && r <= 43.1) {
        const rimBand = 1 - Math.abs(r - 42.0) / 1.1;
        tmpColor.lerp(cPackedRoad, THREE.MathUtils.clamp(rimBand, 0, 1) * 0.42);
      }

      // 4 Clear Diagonal Main Avenues (45°, 135°, 225°, 315°) connecting all 4 circular roads cleanly
      if (r >= 7.2 && r <= 42.5) {
        const aNorm = ((Math.atan2(z, x) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
        const distFromDiag = Math.abs(aNorm - Math.PI / 4) * r;
        if (distFromDiag < 1.35) {
          const aveFactor = 1 - distFromDiag / 1.35;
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
    this.group.add(this.particleGroup);
    scene.add(this.group);
  }

  private buildCentralRingAccents(): void {
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.textures.stone,
      color: 0x778594,
      roughness: 0.88
    });

    // Ring curb stones framing Inner Furnace Boulevard (r = 8.4)
    const ringCount = 28;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      const r = 8.4;
      const curb = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 0.32), stoneMat);
      curb.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r);
      curb.rotation.y = -a + Math.PI / 2;
      curb.receiveShadow = true;
      curb.castShadow = true;
      this.group.add(curb);
    }

    // Crisp visible stone stepping pavers outlining the Middle Circular Path (r = 19.2),
    // Outer Expansion Boulevard (r = 30.8), AND Rim Work Trail (r = 42.0)!
    const midPaverCount = 64;
    for (let i = 0; i < midPaverCount; i++) {
      const a = (i / midPaverCount) * Math.PI * 2;
      const px = Math.cos(a) * 19.2;
      const pz = Math.sin(a) * 19.2;
      const py = getTerrainHeight(px, pz);
      const paver = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 1.3), stoneMat);
      paver.position.set(px, py + 0.025, pz);
      paver.rotation.y = -a + Math.PI / 2;
      paver.receiveShadow = true;
      this.group.add(paver);
    }

    const outerPaverCount = 96;
    for (let i = 0; i < outerPaverCount; i++) {
      const a = (i / outerPaverCount) * Math.PI * 2;
      const px = Math.cos(a) * 30.8;
      const pz = Math.sin(a) * 30.8;
      const py = getTerrainHeight(px, pz);
      const paver = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 1.35), stoneMat);
      paver.position.set(px, py + 0.025, pz);
      paver.rotation.y = -a + Math.PI / 2;
      paver.receiveShadow = true;
      this.group.add(paver);
    }

    const rimPaverCount = 112;
    for (let i = 0; i < rimPaverCount; i++) {
      const a = (i / rimPaverCount) * Math.PI * 2;
      const px = Math.cos(a) * 42.0;
      const pz = Math.sin(a) * 42.0;
      const py = getTerrainHeight(px, pz);
      const paver = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.06, 1.2), stoneMat);
      paver.position.set(px, py + 0.025, pz);
      paver.rotation.y = -a + Math.PI / 2;
      paver.receiveShadow = true;
      this.group.add(paver);
    }

    // 4 iron lantern posts around the inner boulevard
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x2c343d,
      roughness: 0.55,
      metalness: 0.75
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xffd28e,
      emissive: 0xf49432,
      emissiveIntensity: 2.0
    });

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const post = this.createLanternPost(ironMat, glowMat, true);
      post.position.set(Math.cos(a) * 8.6, 0, Math.sin(a) * 8.6);
      this.group.add(post);
    }

    // Industrial Arctic settlement props around the central ring (supply crates, barrels, signposts, warming braziers)
    const crateMat = new THREE.MeshStandardMaterial({
      map: this.textures.timber,
      color: 0x8b694a,
      roughness: 0.9
    });
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x4b392c,
      roughness: 0.88
    });
    const snowDustMat = new THREE.MeshStandardMaterial({
      color: 0xe6f1fa,
      roughness: 0.84
    });
    const brazierEmberMat = new THREE.MeshStandardMaterial({
      color: 0xffa642,
      emissive: 0xff6214,
      emissiveIntensity: 2.8
    });

    for (const depotAngle of [0.18, Math.PI + 0.18]) {
      const dx = Math.cos(depotAngle) * 8.85;
      const dz = Math.sin(depotAngle) * 8.85;
      const depot = new THREE.Group();
      depot.position.set(dx, 0, dz);
      depot.rotation.y = -depotAngle;

      const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.82), crateMat);
      crateA.position.set(0, 0.36, 0);
      crateA.castShadow = true;
      crateA.receiveShadow = true;
      depot.add(crateA);

      const crateTopSnow = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.8), snowDustMat);
      crateTopSnow.position.set(0, 0.75, 0);
      depot.add(crateTopSnow);

      const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.62), crateMat);
      crateB.position.set(0.18, 0.98, -0.05);
      crateB.rotation.y = 0.25;
      crateB.castShadow = true;
      depot.add(crateB);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.84, 9), barrelMat);
      barrel.position.set(-0.78, 0.42, 0.16);
      barrel.castShadow = true;
      depot.add(barrel);

      const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.0, 6), barrelMat);
      signPole.position.set(0.76, 1.0, -0.2);
      signPole.castShadow = true;
      depot.add(signPole);
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.06), crateMat);
      signBoard.position.set(0.92, 1.72, -0.2);
      signBoard.rotation.y = 0.22;
      depot.add(signBoard);

      this.group.add(depot);
    }

    // 4 Dedicated Diagonal Timber Boardwalk Avenues (45°, 135°, 225°, 315°)
    // With Inner Ring at r=13.8 and Outer Ring at r=25.6, these pass cleanly with 1.6m+ open snow gap on BOTH sides!
    const avenuePlankMat = new THREE.MeshStandardMaterial({
      map: this.textures.timber,
      color: 0x765a44,
      roughness: 0.92
    });
    const avenueAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const aveAngle of avenueAngles) {
      for (let r = 8.8; r <= 42.2; r += 0.96) {
        const px = Math.cos(aveAngle) * r;
        const pz = Math.sin(aveAngle) * r;
        const py = getTerrainHeight(px, pz);
        const plank = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.07, 0.44), avenuePlankMat);
        plank.position.set(px, py + 0.04, pz);
        plank.rotation.y = -aveAngle + Math.PI / 2;
        plank.receiveShadow = true;
        this.group.add(plank);
      }
    }

    // Lantern posts marking the 4 intersections along BOTH Middle (r = 19.2) & Outer (r = 30.8) Circular Paths
    for (const aveAngle of avenueAngles) {
      for (const rPost of [19.2, 30.8]) {
        const lx = Math.cos(aveAngle + 0.085) * rPost;
        const lz = Math.sin(aveAngle + 0.085) * rPost;
        const post = this.createLanternPost(ironMat, glowMat, false);
        post.position.set(lx, getTerrainHeight(lx, lz), lz);
        this.group.add(post);
      }
    }

    // 2 Iron Warming Braziers on opposite sides of the furnace road
    for (const bAngle of [Math.PI * 0.55, Math.PI * 1.55]) {
      const bx = Math.cos(bAngle) * 7.5;
      const bz = Math.sin(bAngle) * 7.5;
      const brazier = new THREE.Group();
      brazier.position.set(bx, 0, bz);

      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.82, 6), ironMat);
      stand.position.y = 0.41;
      stand.castShadow = true;
      brazier.add(stand);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.28, 8), ironMat);
      bowl.position.y = 0.88;
      brazier.add(bowl);

      const coals = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), brazierEmberMat);
      coals.position.y = 1.02;
      brazier.add(coals);

      this.group.add(brazier);
    }
  }

  private createLanternPost(
    ironMat: THREE.Material,
    glowMat: THREE.Material,
    withPointLight: boolean
  ): THREE.Group {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.35, 6), ironMat);
    pole.position.y = 1.18;
    pole.castShadow = true;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.06), ironMat);
    arm.position.set(0.2, 2.26, 0);
    g.add(arm);

    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat);
    lamp.position.set(0.38, 2.1, 0);
    g.add(lamp);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 5), ironMat);
    cap.position.set(0.38, 2.26, 0);
    g.add(cap);

    if (withPointLight) {
      // Soft zero-cost additive warm glow halo instead of expensive per-lamp PointLight!
      const halo = new THREE.Sprite(this.lanternHaloMat);
      halo.position.set(0.38, 2.08, 0);
      halo.scale.setScalar(2.4);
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

    // Snow-laden spruce trees along expanded outer perimeter (r = 48..66)
    for (let i = 0; i < 120; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = 48.2 + rand() * 18.0;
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
      const radius = 47.6 + rand() * 20;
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
      { kind: 'coal', angle: 0.45, radius: 44.8 },
      { kind: 'coal', angle: 2.55, radius: 45.2 },
      { kind: 'coal', angle: 4.55, radius: 44.8 },
      { kind: 'wood', angle: 1.5, radius: 45.0 },
      { kind: 'wood', angle: 3.55, radius: 44.8 },
      { kind: 'wood', angle: 5.6, radius: 45.0 }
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
   * Automatically creates connected timber boardwalk paths whenever ANY Dorm is built:
   * 1. Front porch walkway straight to its adjacent circular road (r = 7.2 Inner Blvd or r = 19.2 Middle Circular Path)
   * 2. Auto-lays circular timber boardwalk planks along that circular road connecting the house
   *    to the nearest Diagonal Avenue (deduplicated per segment so planks never overlap!).
   */
  ensureDormWalkway(building: {
    id: string;
    ring: 'inner' | 'outer';
    angle: number;
    radius: number;
  }): void {
    const dorm = building;
    if (this.builtWalkways.has(dorm.id)) return;
    this.builtWalkways.add(dorm.id);

    const plankMat = new THREE.MeshStandardMaterial({
      map: this.textures.timber,
      color: 0x7b5d44,
      roughness: 0.92
    });

    const ringR = dorm.ring === 'inner' ? 7.2 : dorm.radius > 31 ? 30.8 : 19.2;
    const endR = dorm.radius - 3.65;
    const steps = Math.max(3, Math.floor((endR - ringR) / 0.72));

    const pathGroup = new THREE.Group();
    // 1. Short front porch radial walkway straight into the circular road
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = THREE.MathUtils.lerp(ringR, endR, t);
      const px = Math.cos(dorm.angle) * r;
      const pz = Math.sin(dorm.angle) * r;
      const py = getTerrainHeight(px, pz);

      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.44), plankMat);
      plank.position.set(px, py + 0.045, pz);
      plank.rotation.y = -dorm.angle + Math.PI / 2;
      plank.receiveShadow = true;
      pathGroup.add(plank);
    }

    // 2. Automatically construct circular boardwalk arc along the ring road from this Dorm's
    //    junction to the nearest Diagonal Avenue (45°, 135°, 225°, 315°)!
    const avenues = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    let nearestAve = avenues[0];
    let bestDelta = Infinity;
    for (const ave of avenues) {
      let d = ave - dorm.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) < Math.abs(bestDelta)) {
        bestDelta = d;
        nearestAve = ave;
      }
    }
    void nearestAve;

    const arcLen = Math.abs(bestDelta) * ringR;
    const arcPlanks = Math.max(4, Math.ceil(arcLen / 0.78));
    for (let i = 0; i <= arcPlanks; i++) {
      const a = dorm.angle + (bestDelta * i) / arcPlanks;
      // Quantize segment key to avoid double-stacking planks when adjacent Dorms share the arc
      const normA = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const bucket = Math.round(normA * (ringR > 12 ? 28 : 14));
      const segKey = `${dorm.ring}-${bucket}`;
      if (this.builtRingSegments.has(segKey)) continue;
      this.builtRingSegments.add(segKey);

      const px = Math.cos(a) * ringR;
      const pz = Math.sin(a) * ringR;
      const py = getTerrainHeight(px, pz);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 1.42), plankMat);
      plank.position.set(px, py + 0.045, pz);
      plank.rotation.y = -a + Math.PI / 2;
      plank.receiveShadow = true;
      pathGroup.add(plank);
    }

    // 3. Add a warm junction lantern beside the new road intersection on the Middle Circular Path
    if (dorm.ring === 'outer') {
      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x2c343d,
        roughness: 0.55,
        metalness: 0.75
      });
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xffd28e,
        emissive: 0xf49432,
        emissiveIntensity: 2.0
      });
      const lx = Math.cos(dorm.angle + 0.06) * (ringR + 1.05);
      const lz = Math.sin(dorm.angle + 0.06) * (ringR + 1.05);
      const lamp = this.createLanternPost(ironMat, glowMat, false);
      lamp.position.set(lx, getTerrainHeight(lx, lz), lz);
      pathGroup.add(lamp);
    }

    this.walkwayGroup.add(pathGroup);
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
    const warmSoil = new THREE.Color('#6a635d');
    const frostSlate = new THREE.Color('#95a3b0');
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
