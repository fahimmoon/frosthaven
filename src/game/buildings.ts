import * as THREE from 'three';
import {
  DormData,
  DormExteriorState,
  DormInteriorState,
  ExteriorItemKey,
  FURNACE_LEVELS,
  FurnaceLevel,
  InteriorItemKey,
  InteriorLevel,
  RadialPlot,
  WarmthBand
} from './types';
import { ProceduralTextures } from './textures';
import { getTerrainHeight } from './environment';

export interface BuildingMaterials {
  timber: THREE.MeshStandardMaterial;
  darkTimber: THREE.MeshStandardMaterial;
  interiorFloor: THREE.MeshStandardMaterial;
  interiorWall: THREE.MeshStandardMaterial;
  rugTier2: THREE.MeshStandardMaterial;
  rugTier3: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  snowRoof: THREE.MeshStandardMaterial;
  doorWood: THREE.MeshStandardMaterial;
}

export function createBuildingMaterials(textures: ProceduralTextures): BuildingMaterials {
  return {
    timber: new THREE.MeshStandardMaterial({
      map: textures.timber,
      color: 0xb98d68,
      roughness: 0.88
    }),
    darkTimber: new THREE.MeshStandardMaterial({
      color: 0x3a291e,
      roughness: 0.92
    }),
    interiorFloor: new THREE.MeshStandardMaterial({
      map: textures.interiorFloor,
      color: 0xd4aa82,
      roughness: 0.78
    }),
    interiorWall: new THREE.MeshStandardMaterial({
      map: textures.timber,
      color: 0xc99f78,
      roughness: 0.85
    }),
    rugTier2: new THREE.MeshStandardMaterial({
      map: textures.rugTier2,
      roughness: 0.95
    }),
    rugTier3: new THREE.MeshStandardMaterial({
      map: textures.rugTier3,
      roughness: 0.92
    }),
    stone: new THREE.MeshStandardMaterial({
      map: textures.stone,
      color: 0x8f9aa6,
      roughness: 0.9
    }),
    iron: new THREE.MeshStandardMaterial({
      map: textures.metal,
      color: 0x48525e,
      roughness: 0.52,
      metalness: 0.72
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xc98b44,
      roughness: 0.36,
      metalness: 0.82
    }),
    roofSlate: new THREE.MeshStandardMaterial({
      color: 0x2c3947,
      roughness: 0.84,
      metalness: 0.12
    }),
    snowRoof: new THREE.MeshStandardMaterial({
      color: 0xedf6fc,
      roughness: 0.82
    }),
    doorWood: new THREE.MeshStandardMaterial({
      color: 0x5c3923,
      roughness: 0.88
    })
  };
}

/**
 * Central Frostpunk-inspired Steampunk Heat Furnace at (0, 0, 0)
 */
export class FurnaceActor {
  readonly group = new THREE.Group();
  readonly fireLight: THREE.PointLight;
  readonly coreMat: THREE.MeshStandardMaterial;
  readonly heatOverlayGroup = new THREE.Group();
  readonly warmRingMesh: THREE.Mesh;
  readonly warmDiscMesh: THREE.Mesh;
  readonly selectionRing: THREE.Mesh;

  private currentRadius = FURNACE_LEVELS[1].warmRadius;

  constructor(mats: BuildingMaterials) {
    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.7, 0.45, 8), mats.stone);
    base1.position.y = 0.22;
    base1.receiveShadow = true;
    base1.castShadow = true;
    this.group.add(base1);

    const base2 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.45, 8), mats.iron);
    base2.position.y = 0.65;
    base2.receiveShadow = true;
    base2.castShadow = true;
    this.group.add(base2);

    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0xffa642,
      emissive: 0xff6b14,
      emissiveIntensity: 2.8,
      roughness: 0.35
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 2.2, 12), this.coreMat);
    core.position.y = 1.95;
    this.group.add(core);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.35, 0.45), mats.iron);
      rib.position.set(Math.cos(a) * 1.95, 1.98, Math.sin(a) * 1.95);
      rib.rotation.y = -a;
      rib.castShadow = true;
      this.group.add(rib);
    }

    for (const by of [1.1, 2.0, 2.95]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.14, 8, 20), mats.iron);
      band.rotation.x = Math.PI / 2;
      band.position.y = by;
      band.castShadow = true;
      this.group.add(band);
    }

    const dome = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.05, 1.55, 10), mats.iron);
    dome.position.y = 3.82;
    dome.castShadow = true;
    this.group.add(dome);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.8, 8), mats.brass);
      pipe.position.set(Math.cos(a) * 2.28, 2.65, Math.sin(a) * 2.28);
      pipe.castShadow = true;
      this.group.add(pipe);

      const elbow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 0.24), mats.brass);
      elbow.position.set(Math.cos(a) * 1.85, 4.42, Math.sin(a) * 1.85);
      elbow.rotation.y = -a;
      this.group.add(elbow);
    }

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.0, 3.0, 10), mats.iron);
    stack.position.y = 5.95;
    stack.castShadow = true;
    this.group.add(stack);

    const flange = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.22, 10), mats.brass);
    flange.position.y = 5.2;
    this.group.add(flange);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.72, 0.35, 10), mats.iron);
    crown.position.y = 7.45;
    this.group.add(crown);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.55, 8), mats.iron);
    cap.position.y = 8.15;
    cap.castShadow = true;
    this.group.add(cap);

    const chute = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, 1.5), mats.iron);
    chute.position.set(2.45, 1.05, 0);
    chute.castShadow = true;
    this.group.add(chute);

    const coalMat = new THREE.MeshStandardMaterial({
      color: 0x1a1f24,
      roughness: 0.6,
      flatShading: true
    });
    const coalHeap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), coalMat);
    coalHeap.scale.set(1.2, 0.65, 1.2);
    coalHeap.position.set(3.25, 0.65, 0.4);
    this.group.add(coalHeap);

    this.fireLight = new THREE.PointLight(0xff8e36, 48, 38, 1.55);
    this.fireLight.position.set(0, 3.2, 0);
    this.group.add(this.fireLight);

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(4.85, 5.2, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf09d42,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      })
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.08;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.warmDiscMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1, 64),
      new THREE.MeshBasicMaterial({
        color: 0xf2993d,
        transparent: true,
        opacity: 0.11,
        depthWrite: false
      })
    );
    this.warmDiscMesh.rotation.x = -Math.PI / 2;
    this.warmDiscMesh.position.y = 0.12;
    this.heatOverlayGroup.add(this.warmDiscMesh);

    this.warmRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.975, 1.0, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffa64d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.68,
        depthWrite: false
      })
    );
    this.warmRingMesh.rotation.x = -Math.PI / 2;
    this.warmRingMesh.position.y = 0.14;
    this.heatOverlayGroup.add(this.warmRingMesh);
    this.heatOverlayGroup.visible = false;
    this.group.add(this.heatOverlayGroup);

    this.group.traverse((child) => {
      if (child !== this.warmDiscMesh && child !== this.warmRingMesh && child !== this.selectionRing) {
        child.userData = { pickType: 'furnace' };
      }
    });
  }

  setSelected(selected: boolean): void {
    this.selectionRing.visible = selected;
  }

  setHeatOverlayVisible(visible: boolean): void {
    this.heatOverlayGroup.visible = visible;
  }

  update(dt: number, elapsed: number, level: FurnaceLevel): void {
    const cfg = FURNACE_LEVELS[level];
    this.currentRadius = THREE.MathUtils.lerp(
      this.currentRadius,
      cfg.warmRadius,
      1 - Math.exp(-5.5 * dt)
    );
    this.warmDiscMesh.scale.setScalar(this.currentRadius);
    this.warmRingMesh.scale.setScalar(this.currentRadius);

    const flicker =
      level === 0
        ? 0
        : Math.sin(elapsed * 9.3) * 0.1 + Math.cos(elapsed * 15.7) * 0.06;

    this.fireLight.intensity = Math.max(0.2, cfg.lightIntensity * (1 + flicker));
    this.fireLight.distance = 14 + this.currentRadius * 1.35;

    const targetEmissive = level === 0 ? 0.08 : 1.5 + level * 1.15;
    this.coreMat.emissiveIntensity = targetEmissive * (1 + flicker * 0.6);
    this.coreMat.emissive.setHex(level === 3 ? 0xff8c2b : level === 0 ? 0x3b1b0a : 0xff6512);
  }
}

/**
 * Helper to create a warm mullioned cabin window
 */
function createWindowUnit(
  width: number,
  height: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, height + 0.18, 0.12), frameMat);
  g.add(frame);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.15), glassMat);
  g.add(glass);

  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, 0.18), frameMat);
  g.add(vBar);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.18), frameMat);
  g.add(hBar);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.28, 0.09, 0.24), frameMat);
  sill.position.set(0, -height / 2 - 0.09, 0.06);
  g.add(sill);

  return g;
}

/**
 * Detailed 3-Tier Hollow Arctic Dorm / House Actor with:
 * - Real hollow interior room (wooden floorboards, interior walls)
 * - 5 individually upgradeable 3D furniture pieces (Bed, Table, Lamp, Carpet, Stove)
 * - Automatic smooth roof cutaway when zoomed close!
 */
export class DormActor {
  readonly group = new THREE.Group();
  readonly contentGroup = new THREE.Group();
  readonly shellGroup = new THREE.Group();
  readonly roofGroup = new THREE.Group();
  readonly interiorGroup = new THREE.Group();
  readonly frostGroup = new THREE.Group();
  readonly beaconsGroup = new THREE.Group();
  readonly selectionRing: THREE.Mesh;
  readonly id: string;

  private readonly mats: BuildingMaterials;
  private readonly windowMat: THREE.MeshStandardMaterial;
  private fireplaceFlames: THREE.Mesh[] = [];
  private kettleSteamSprites: THREE.Mesh[] = [];
  private frostMat: THREE.MeshStandardMaterial;
  private beaconMeshes: Partial<Record<InteriorItemKey, { group: THREE.Group; mat: THREE.MeshStandardMaterial; ringMat: THREE.MeshBasicMaterial; baseY: number }>> = {};

  // Per-Dorm cloned roof materials so cutaway fades ONLY this house's roof
  private roofMats: THREE.MeshStandardMaterial[] = [];

  private exteriorSnapshot: DormExteriorState;
  private interiorSnapshot: DormInteriorState;
  private chimneyLocalPos = new THREE.Vector3(1.42, 4.95, -0.88);
  private roofOpenFactor = 0; // 0 = closed solid roof, 1 = removed cutaway
  private interiorPopTimers: Record<InteriorItemKey, number> = {
    bed: 1,
    stove: 1,
    insulation: 1,
    carpet: 1,
    table: 1,
    lamp: 1
  };
  private itemGroups: Partial<Record<InteriorItemKey, THREE.Group>> = {};

  readonly worldCenter = new THREE.Vector3();

  constructor(data: DormData, mats: BuildingMaterials) {
    this.id = data.id;
    this.mats = mats;
    this.exteriorSnapshot = { ...data.exterior };
    this.interiorSnapshot = { ...data.interior };

    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = Math.atan2(-data.x, -data.z);
    this.worldCenter.set(data.x, y + 1.5, data.z);

    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe2a8,
      emissive: 0xf7a23b,
      emissiveIntensity: 1.95,
      roughness: 0.25
    });

    this.frostMat = new THREE.MeshStandardMaterial({
      color: 0xd9eefc,
      emissive: 0x7ab8e0,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.6,
      roughness: 0.45,
      depthWrite: false
    });

    this.contentGroup.add(this.shellGroup);
    this.contentGroup.add(this.interiorGroup);
    this.contentGroup.add(this.frostGroup);
    this.contentGroup.add(this.beaconsGroup);
    this.contentGroup.add(this.roofGroup);
    this.group.add(this.contentGroup);

    // Fitted rectangular selection outline strictly hugging the plot footprint (never overlaps paths!)
    const selBorder = new THREE.EdgesGeometry(new THREE.BoxGeometry(7.2, 0.08, 6.2));
    const selRingFallback = new THREE.Mesh(
      new THREE.RingGeometry(3.3, 3.52, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf09d42,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0
      })
    );
    const selLines = new THREE.LineSegments(
      selBorder,
      new THREE.LineBasicMaterial({
        color: 0xf09d42,
        transparent: true,
        opacity: 0.92
      })
    );
    selLines.position.set(0, 0.08, 0.35);
    selRingFallback.add(selLines);
    this.selectionRing = selRingFallback;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.buildFrostPatches();
    this.buildUpgradeBeacons();
    this.rebuildShellAndRoof(data.exterior);
    this.rebuildInterior(data.interior);
  }

  isRoofOpen(): boolean {
    return this.roofOpenFactor > 0.35;
  }

  getRoofOpenFactor(): number {
    return this.roofOpenFactor;
  }

  private cloneRoofMat(base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const cloned = base.clone();
    this.roofMats.push(cloned);
    return cloned;
  }

  private clearGroup(g: THREE.Group): void {
    g.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
      }
    });
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  rebuildShellAndRoof(ext: DormExteriorState): void {
    this.exteriorSnapshot = { ...ext };
    this.clearGroup(this.shellGroup);
    this.clearGroup(this.roofGroup);
    for (const rm of this.roofMats) rm.dispose();
    this.roofMats = [];

    const m = this.mats;

    // Cloned per-Dorm roof materials for smooth cutaway transparency
    const rTimber = this.cloneRoofMat(m.timber);
    const rDarkTimber = this.cloneRoofMat(m.darkTimber);
    const rSlate = this.cloneRoofMat(m.roofSlate);
    const rSnow = this.cloneRoofMat(m.snowRoof);
    const rIron = this.cloneRoofMat(m.iron);
    const rBrass = this.cloneRoofMat(m.brass);
    const rStone = this.cloneRoofMat(m.stone);
    const rWindow = this.cloneRoofMat(this.windowMat);

    const bodyW = 6.2;
    const bodyH = 2.15;
    const bodyD = 4.6;
    const wallT = 0.2;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;

    // --- 1. FOUNDATION PLINTH & INTERIOR FLOORBOARDS ---
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.34, floorY, bodyD + 0.34),
      m.stone
    );
    plinth.position.set(0, floorY / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    const floorBoard = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - wallT * 1.4, 0.05, bodyD - wallT * 1.4),
      m.interiorFloor
    );
    floorBoard.position.set(0, floorY + 0.025, 0);
    floorBoard.receiveShadow = true;
    this.shellGroup.add(floorBoard);

    // --- 2. EXTERIOR WALLS (ext.walls Lv.1 -> Lv.3) ---
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, wallT), m.timber);
    backWall.position.set(0, wallY, -bodyD / 2 + wallT / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    this.shellGroup.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), m.timber);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    this.shellGroup.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), m.timber);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    this.shellGroup.add(rightWall);

    // Front wall split cleanly around doorway at x = +0.25 (width = 1.04)
    const doorX = 0.25;
    const doorOpenW = 1.04;
    const frontLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(frontLeftW, bodyH, wallT), m.timber);
    frontLeft.position.set(-bodyW / 2 + frontLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    frontLeft.castShadow = true;
    frontLeft.receiveShadow = true;
    this.shellGroup.add(frontLeft);

    const frontRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const frontRight = new THREE.Mesh(new THREE.BoxGeometry(frontRightW, bodyH, wallT), m.timber);
    frontRight.position.set(bodyW / 2 - frontRightW / 2, wallY, bodyD / 2 - wallT / 2);
    frontRight.castShadow = true;
    frontRight.receiveShadow = true;
    this.shellGroup.add(frontRight);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.08, 0.42, wallT), m.timber);
    lintel.position.set(doorX, floorY + bodyH - 0.21, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    // Interior baseboard trim
    const trimBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - wallT * 2, 0.16, 0.05), m.darkTimber);
    trimBack.position.set(0, floorY + 0.1, -bodyD / 2 + wallT + 0.02);
    this.shellGroup.add(trimBack);

    const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, bodyD - wallT * 2), m.darkTimber);
    trimLeft.position.set(-bodyW / 2 + wallT + 0.02, floorY + 0.1, 0);
    this.shellGroup.add(trimLeft);

    const trimRight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, bodyD - wallT * 2), m.darkTimber);
    trimRight.position.set(bodyW / 2 - wallT - 0.02, floorY + 0.1, 0);
    this.shellGroup.add(trimRight);

    // Corner posts + Lv.3 Stone Buttresses
    for (const cx of [-bodyW / 2, bodyW / 2]) {
      for (const cz of [-bodyD / 2, bodyD / 2]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, bodyH + 0.08, 0.26),
          ext.walls >= 2 ? m.iron : m.darkTimber
        );
        post.position.set(cx, wallY, cz);
        post.castShadow = true;
        this.shellGroup.add(post);

        if (ext.walls >= 3) {
          const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.42, 0.48), m.stone);
          buttress.position.set(cx * 1.015, 0.71, cz * 1.015);
          buttress.castShadow = true;
          buttress.receiveShadow = true;
          this.shellGroup.add(buttress);
        }
      }
    }

    if (ext.walls >= 2) {
      const strapBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.12, 0.12, 0.08), m.iron);
      strapBack.position.set(0, floorY + bodyH - 0.14, -bodyD / 2 - 0.02);
      this.shellGroup.add(strapBack);

      for (const side of [-1, 1]) {
        const strapSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, bodyD + 0.12), m.iron);
        strapSide.position.set(side * (bodyW / 2 + 0.02), floorY + bodyH - 0.14, 0);
        this.shellGroup.add(strapSide);
      }

      const radPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 2.5, 8), m.brass);
      radPipe.rotation.z = Math.PI / 2;
      radPipe.position.set(-1.55, 0.72, bodyD / 2 + 0.12);
      this.shellGroup.add(radPipe);

      const sidePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 3.6, 8), m.brass);
      sidePipe.rotation.x = Math.PI / 2;
      sidePipe.position.set(-bodyW / 2 - 0.09, 0.76, 0);
      this.shellGroup.add(sidePipe);
    }

    if (ext.walls >= 3) {
      const dadoBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.16, 0.64, 0.14), m.stone);
      dadoBack.position.set(0, floorY + 0.32, -bodyD / 2 - 0.04);
      this.shellGroup.add(dadoBack);

      for (const side of [-1, 1]) {
        const dadoSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.64, bodyD + 0.16), m.stone);
        dadoSide.position.set(side * (bodyW / 2 + 0.04), floorY + 0.32, 0);
        this.shellGroup.add(dadoSide);
      }

      for (const sx of [1.56, 2.52, -1.24, -2.2]) {
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.84, 0.08), m.brass);
        shutter.position.set(sx, 1.56, bodyD / 2 + 0.06);
        this.shellGroup.add(shutter);
      }
    }

    // Storm Door & Mullioned Windows
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.72, 0.24), m.darkTimber);
    doorFrame.position.set(doorX, floorY + 0.86, bodyD / 2 - wallT / 2);
    this.shellGroup.add(doorFrame);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.6, 0.12), m.doorWood);
    doorPanel.position.set(doorX, floorY + 0.84, bodyD / 2 - wallT / 2 + 0.03);
    this.shellGroup.add(doorPanel);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.08), m.brass);
    handle.position.set(doorX + 0.3, floorY + 0.8, bodyD / 2 + 0.04);
    this.shellGroup.add(handle);

    const frontWin = createWindowUnit(0.82, 0.76, m.darkTimber, this.windowMat);
    frontWin.position.set(2.04, 1.56, bodyD / 2 + 0.02);
    this.shellGroup.add(frontWin);

    const frontWinLeft = createWindowUnit(0.82, 0.76, m.darkTimber, this.windowMat);
    frontWinLeft.position.set(-1.72, 1.56, bodyD / 2 + 0.02);
    this.shellGroup.add(frontWinLeft);

    const backWin = createWindowUnit(1.1, 0.76, m.darkTimber, this.windowMat);
    backWin.position.set(0.1, 1.6, -bodyD / 2 - 0.02);
    this.shellGroup.add(backWin);

    const leftWin = createWindowUnit(0.95, 0.76, m.darkTimber, this.windowMat);
    leftWin.rotation.y = -Math.PI / 2;
    leftWin.position.set(-bodyW / 2 - 0.02, 1.6, 0);
    this.shellGroup.add(leftWin);

    // --- 3. PORCH & COURTYARD (ext.porch Lv.1 -> Lv.3) ---
    const porchCenterX = doorX;
    const porchDeck = new THREE.Mesh(
      new THREE.BoxGeometry(ext.porch >= 2 ? 2.85 : 2.4, 0.34, 1.2),
      ext.porch >= 3 ? m.stone : m.darkTimber
    );
    porchDeck.position.set(porchCenterX, 0.2, bodyD / 2 + 0.58);
    porchDeck.castShadow = true;
    porchDeck.receiveShadow = true;
    this.shellGroup.add(porchDeck);

    const step = new THREE.Mesh(
      new THREE.BoxGeometry(ext.porch >= 2 ? 2.1 : 1.65, 0.16, 0.46),
      m.stone
    );
    step.position.set(porchCenterX, 0.08, bodyD / 2 + 1.3);
    step.receiveShadow = true;
    this.shellGroup.add(step);

    const postOffset = ext.porch >= 2 ? 1.26 : 1.05;
    for (const side of [-1, 1]) {
      const px = porchCenterX + side * postOffset;
      const pPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 1.92, 0.16),
        ext.porch >= 3 ? m.iron : m.darkTimber
      );
      pPost.position.set(px, 1.3, bodyD / 2 + 1.06);
      pPost.castShadow = true;
      this.shellGroup.add(pPost);

      if (ext.porch >= 3) {
        const capBrass = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), m.brass);
        capBrass.position.set(px, 2.26, bodyD / 2 + 1.06);
        this.shellGroup.add(capBrass);
      }
    }

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(ext.porch >= 2 ? 3.05 : 2.6, 0.12, 1.38),
      m.roofSlate
    );
    awning.position.set(porchCenterX, 2.3, bodyD / 2 + 0.65);
    awning.rotation.x = 0.24;
    awning.castShadow = true;
    this.shellGroup.add(awning);

    const awningSnow = new THREE.Mesh(
      new THREE.BoxGeometry(ext.porch >= 2 ? 3.08 : 2.64, 0.16, 1.3),
      m.snowRoof
    );
    awningSnow.position.set(porchCenterX, 2.42, bodyD / 2 + 0.66);
    awningSnow.rotation.x = 0.24;
    this.shellGroup.add(awningSnow);

    if (ext.porch >= 2) {
      // Fitted rectangular cobblestone forecourt (strictly inside plot bounds: |x|<=3.5, z in [-2.55, +3.35])
      const apron = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.1, 5.9), m.stone);
      apron.position.set(0, 0.03, 0.4);
      apron.receiveShadow = true;
      this.shellGroup.add(apron);

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.1), m.darkTimber);
        rail.position.set(porchCenterX + side * postOffset, 0.94, bodyD / 2 + 0.56);
        this.shellGroup.add(rail);
      }
    }

    if (ext.porch >= 3) {
      // Fitted Grand Stepped Stone Terrace with border curbs (strictly inside |x|<=3.7, z in [-2.75, +3.75] — NEVER touches roads!)
      const wideTerrace = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.09, 6.5), m.stone);
      wideTerrace.position.set(0, 0.02, 0.5);
      wideTerrace.receiveShadow = true;
      this.shellGroup.add(wideTerrace);

      // Subtle dark-iron & stone terrace corner bollards framing the front edge cleanly
      for (const bx of [-3.55, 3.55]) {
        const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), m.stone);
        bollard.position.set(bx, 0.18, 3.6);
        bollard.castShadow = true;
        this.shellGroup.add(bollard);
      }

      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(postOffset * 2 + 0.32, 0.18, 0.18), m.brass);
      archBeam.position.set(porchCenterX, 2.2, bodyD / 2 + 1.06);
      this.shellGroup.add(archBeam);
    }

    // --- 4. YARD & LIGHTING (ext.yard Lv.1 -> Lv.3) ---
    const lanternGlobe = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), this.windowMat);
    lanternGlobe.position.set(porchCenterX + 0.82, 2.04, bodyD / 2 + 0.88);
    this.shellGroup.add(lanternGlobe);

    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 5), m.iron);
    lanternCap.position.set(porchCenterX + 0.82, 2.19, bodyD / 2 + 0.88);
    this.shellGroup.add(lanternCap);

    // Side Stacked Firewood Rack (right wall)
    const rackFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 1.7), m.darkTimber);
    rackFrame.position.set(bodyW / 2 + 0.35, 1.24, 0.35);
    rackFrame.rotation.z = -0.22;
    this.shellGroup.add(rackFrame);

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.58, 6), m.timber);
        log.rotation.z = Math.PI / 2;
        log.position.set(bodyW / 2 + 0.34, 0.35 + row * 0.21, -0.15 + col * 0.48);
        this.shellGroup.add(log);
      }
    }

    const addStandingLamp = (lx: number, lz: number) => {
      const lampPost = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.65, 6), m.iron);
      pole.position.y = 1.32;
      pole.castShadow = true;
      lampPost.add(pole);
      const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), this.windowMat);
      bulb.position.y = 2.72;
      lampPost.add(bulb);
      const topCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 6), m.brass);
      topCap.position.y = 2.9;
      lampPost.add(topCap);
      lampPost.position.set(lx, 0, lz);
      this.shellGroup.add(lampPost);
    };

    if (ext.yard >= 2) {
      // Positioned cleanly on the fitted terrace corner (|x| <= 3.0, z <= 3.35)
      addStandingLamp(-2.75, bodyD / 2 + 0.92);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.64, 8), m.darkTimber);
      barrel.position.set(-bodyW / 2 - 0.32, 0.32, 0.98);
      barrel.castShadow = true;
      this.shellGroup.add(barrel);

      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.52), m.timber);
      crate.position.set(-bodyW / 2 - 0.34, 0.23, 0.3);
      crate.castShadow = true;
      this.shellGroup.add(crate);
    }

    if (ext.yard >= 3) {
      addStandingLamp(2.85, bodyD / 2 + 0.92);

      const brazierStand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.82, 6), m.iron);
      brazierStand.position.set(2.2, 0.41, bodyD / 2 + 0.92);
      brazierStand.castShadow = true;
      this.shellGroup.add(brazierStand);

      const embers = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffa03b,
          emissive: 0xff5a12,
          emissiveIntensity: 3.0
        })
      );
      embers.position.set(2.2, 0.9, bodyD / 2 + 0.92);
      this.shellGroup.add(embers);
    }

    // --- 5. REMOVABLE ROOF GROUP (ext.roof Lv.1 -> Lv.3) ---
    const gableH = 1.72;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-bodyD / 2, 0);
    gableShape.lineTo(bodyD / 2, 0);
    gableShape.lineTo(0, gableH);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, {
      depth: bodyW - 0.06,
      bevelEnabled: false
    });
    gableGeom.rotateY(Math.PI / 2);
    gableGeom.translate(-(bodyW - 0.06) / 2, floorY + bodyH, 0);
    const gableMesh = new THREE.Mesh(gableGeom, rTimber);
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    this.roofGroup.add(gableMesh);

    const slopeLen = 3.25;
    const roofW = bodyW + 0.82;
    const pitch = Math.atan2(gableH, bodyD / 2);

    for (const side of [-1, 1]) {
      const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.15, slopeLen), rSlate);
      roofSlope.position.set(0, 3.48, side * 1.28);
      roofSlope.rotation.x = side * pitch;
      roofSlope.castShadow = true;
      roofSlope.receiveShadow = true;
      this.roofGroup.add(roofSlope);

      const snowSlab = new THREE.Mesh(
        new THREE.BoxGeometry(roofW + 0.08, 0.25, slopeLen - 0.08),
        rSnow
      );
      snowSlab.position.set(0, 3.65, side * 1.32);
      snowSlab.rotation.x = side * pitch;
      snowSlab.receiveShadow = true;
      this.roofGroup.add(snowSlab);
    }

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.14, 0.24, 0.38), rSnow);
    ridge.position.set(0, 4.44, 0);
    this.roofGroup.add(ridge);

    const icicleMat = this.cloneRoofMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbe8fa,
        emissive: 0x3b6e8f,
        emissiveIntensity: 0.18,
        roughness: 0.22,
        metalness: 0.1
      })
    );
    for (const side of [-1, 1]) {
      for (let ic = -2.95; ic <= 2.95; ic += 0.65) {
        const len = 0.22 + Math.abs(Math.sin(ic * 3.7)) * 0.2;
        const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.042, len, 4), icicleMat);
        icicle.rotation.x = Math.PI;
        icicle.position.set(ic, 2.48 - len / 2, side * 2.58);
        this.roofGroup.add(icicle);
      }
    }

    if (ext.roof >= 2) {
      for (const rx of [-2.4, -0.8, 0.8, 2.4]) {
        for (const side of [-1, 1]) {
          const brace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, slopeLen + 0.08), rIron);
          brace.position.set(rx, 3.7, side * 1.32);
          brace.rotation.x = side * pitch;
          brace.castShadow = true;
          this.roofGroup.add(brace);
        }
      }
      for (const side of [-1, 1]) {
        const guard = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.08, 0.1, 0.1), rIron);
        guard.position.set(0, 2.8, side * 2.44);
        this.roofGroup.add(guard);
      }
    }

    if (ext.roof >= 3) {
      const dormerBody = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.12, 1.48), rTimber);
      dormerBody.position.set(0.1, 3.65, 1.08);
      dormerBody.castShadow = true;
      this.roofGroup.add(dormerBody);

      const dormerRoof = new THREE.Mesh(new THREE.ConeGeometry(1.36, 0.84, 4), rSnow);
      dormerRoof.rotation.y = Math.PI / 4;
      dormerRoof.position.set(0.1, 4.52, 1.12);
      dormerRoof.castShadow = true;
      this.roofGroup.add(dormerRoof);

      const dormerWin = createWindowUnit(0.82, 0.64, rDarkTimber, rWindow);
      dormerWin.position.set(0.1, 3.65, 1.84);
      this.roofGroup.add(dormerWin);

      const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 0.82, 8), rBrass);
      cupola.position.set(-1.65, 4.74, 0);
      cupola.castShadow = true;
      this.roofGroup.add(cupola);

      const cupolaCap = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.48, 8), rIron);
      cupolaCap.position.set(-1.65, 5.34, 0);
      this.roofGroup.add(cupolaCap);
    }

    // --- 6. CHIMNEY & HEATING STACK (ext.chimney Lv.1 -> Lv.3) ---
    if (ext.chimney === 1) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 2.35, 8), rIron);
      pipe.position.set(2.15, 4.2, -1.38);
      pipe.castShadow = true;
      this.roofGroup.add(pipe);

      const pipeCap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.24, 6), rIron);
      pipeCap.position.set(2.15, 5.45, -1.38);
      this.roofGroup.add(pipeCap);
      this.chimneyLocalPos.set(2.15, 5.5, -1.38);
    } else if (ext.chimney === 2) {
      const lowerChase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.25, 0.92), m.stone);
      lowerChase.position.set(2.24, 1.54, -1.52);
      lowerChase.castShadow = true;
      this.shellGroup.add(lowerChase);

      const stoneChimney = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.7, 0.92), rStone);
      stoneChimney.position.set(2.24, 3.98, -1.52);
      stoneChimney.castShadow = true;
      this.roofGroup.add(stoneChimney);

      const chimCrown = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 1.12), rIron);
      chimCrown.position.set(2.24, 5.42, -1.52);
      this.roofGroup.add(chimCrown);
      this.chimneyLocalPos.set(2.24, 5.58, -1.52);
    } else {
      const lowerChase = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.28, 0.98), m.stone);
      lowerChase.position.set(2.26, 1.56, -1.52);
      lowerChase.castShadow = true;
      this.shellGroup.add(lowerChase);

      const stoneChimney = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.55, 0.96), rStone);
      stoneChimney.position.set(2.26, 3.9, -1.52);
      stoneChimney.castShadow = true;
      this.roofGroup.add(stoneChimney);

      const brassFlue = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 1.55, 10), rBrass);
      brassFlue.position.set(2.26, 5.82, -1.52);
      brassFlue.castShadow = true;
      this.roofGroup.add(brassFlue);

      for (const ry of [5.4, 5.82, 6.22]) {
        const fin = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.06, 6, 12), rIron);
        fin.rotation.x = Math.PI / 2;
        fin.position.set(2.26, ry, -1.52);
        this.roofGroup.add(fin);
      }

      const stackHood = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.36, 8), rIron);
      stackHood.position.set(2.26, 6.76, -1.52);
      this.roofGroup.add(stackHood);
      this.chimneyLocalPos.set(2.26, 6.62, -1.52);

      const bunker = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.76, 1.02), m.iron);
      bunker.position.set(bodyW / 2 + 0.28, 0.42, -1.32);
      bunker.castShadow = true;
      this.shellGroup.add(bunker);

      const coalTop = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.55, flatShading: true })
      );
      coalTop.scale.set(0.85, 0.55, 1.35);
      coalTop.position.set(bodyW / 2 + 0.28, 0.82, -1.32);
      this.shellGroup.add(coalTop);
    }

    const tagDorm = (obj: THREE.Object3D) => {
      obj.traverse((child) => {
        child.userData = { pickType: 'dorm', dormId: this.id };
      });
    };
    tagDorm(this.shellGroup);
    tagDorm(this.roofGroup);
  }

  private buildFrostPatches(): void {
    const spots: Array<[number, number, number, number]> = [
      [-2.5, -1.78, 0.8, 0.6],
      [2.48, 1.75, 0.85, 0.62],
      [-2.48, 1.72, 0.72, 0.56],
      [0.2, -1.92, 0.95, 0.38],
      [2.56, -0.1, 0.46, 0.85]
    ];
    for (const [fx, fz, sx, sz] of spots) {
      const patch = new THREE.Mesh(new THREE.CircleGeometry(0.58, 8), this.frostMat);
      patch.rotation.x = -Math.PI / 2;
      patch.scale.set(sx, sz, 1);
      patch.position.set(fx, 0.525, fz);
      this.frostGroup.add(patch);
    }
  }

  private buildUpgradeBeacons(): void {
    const anchors: Record<InteriorItemKey, [number, number, number]> = {
      bed: [-1.95, 2.25, 0],
      stove: [2.15, 2.25, -1.38],
      insulation: [0.1, 2.42, -1.9],
      carpet: [0.55, 1.28, 1.12],
      table: [1.18, 1.9, 0.5],
      lamp: [1.18, 1.72, -0.05]
    };

    const keys: InteriorItemKey[] = ['bed', 'stove', 'insulation', 'carpet', 'table', 'lamp'];
    for (const k of keys) {
      const [bx, by, bz] = anchors[k];
      const g = new THREE.Group();
      g.position.set(bx, by, bz);

      const mat = new THREE.MeshStandardMaterial({
        color: 0xffc66b,
        emissive: 0xf09d42,
        emissiveIntensity: 1.5,
        roughness: 0.25,
        metalness: 0.4,
        transparent: true,
        opacity: 0.92
      });

      // Crisp upward chevron / diamond beacon
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 4), mat);
      cone.position.y = 0.08;
      g.add(cone);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 4), mat);
      tail.rotation.x = Math.PI;
      tail.position.y = -0.1;
      g.add(tail);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffbe63,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.22;
      g.add(ring);

      g.traverse((child) => {
        child.userData = { pickType: 'beacon', dormId: this.id, itemKey: k };
      });
      g.visible = false;
      this.beaconsGroup.add(g);
      this.beaconMeshes[k] = { group: g, mat, ringMat, baseY: by };
    }
  }

  /**
   * Builds all 6 upgradeable 3D Interior Furnishings inside the hollow cabin!
   */
  rebuildInterior(interior: DormInteriorState): void {
    this.clearGroup(this.interiorGroup);
    this.itemGroups = {};
    this.fireplaceFlames = [];
    this.kettleSteamSprites = [];

    const floorTop = 0.51;

    // 1. CARPET / RUG (center floor)
    const carpetGroup = this.buildCarpet(interior.carpet, floorTop);
    this.tagInteriorItem(carpetGroup, 'carpet');
    this.interiorGroup.add(carpetGroup);
    this.itemGroups.carpet = carpetGroup;

    // 2. SLEEPING BEDS (left side of room)
    const bedGroup = this.buildBeds(interior.bed, floorTop);
    this.tagInteriorItem(bedGroup, 'bed');
    this.interiorGroup.add(bedGroup);
    this.itemGroups.bed = bedGroup;

    // 3. INDOOR STOVE / FIREPLACE (back-right corner)
    const stoveGroup = this.buildStove(interior.stove, floorTop);
    this.tagInteriorItem(stoveGroup, 'stove');
    this.interiorGroup.add(stoveGroup);
    this.itemGroups.stove = stoveGroup;

    // 4. WALL INSULATION, CURTAINS & SHELVES (interior perimeter walls)
    const insulGroup = this.buildWallInsulation(interior.insulation, floorTop);
    this.tagInteriorItem(insulGroup, 'insulation');
    this.interiorGroup.add(insulGroup);
    this.itemGroups.insulation = insulGroup;

    // 5. TABLE & SEATING (center-right area)
    const tableGroup = this.buildTable(interior.table, floorTop);
    this.tagInteriorItem(tableGroup, 'table');
    this.interiorGroup.add(tableGroup);
    this.itemGroups.table = tableGroup;

    // 6. INTERIOR LAMP / LIGHTING (on table + standing floor lamp at Lv.3)
    const lampGroup = this.buildLamp(interior.lamp, interior.table, floorTop);
    this.tagInteriorItem(lampGroup, 'lamp');
    this.interiorGroup.add(lampGroup);
    this.itemGroups.lamp = lampGroup;
  }

  private buildWallInsulation(level: InteriorLevel, floorY: number): THREE.Group {
    const g = new THREE.Group();
    const wood = this.mats.darkTimber;
    const warmPanel = this.mats.interiorWall;
    const curtainMat = new THREE.MeshStandardMaterial({
      color: level === 3 ? 0x7b2228 : 0x8f3a32,
      roughness: 0.92
    });

    // Entry coat peg rack, woven doormat & snow boots beside front door (x = +0.25, z = +2.0)
    const pegRail = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.06), wood);
    pegRail.position.set(1.18, floorY + 1.42, 2.05);
    g.add(pegRail);
    const coat = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.64, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x3b5870, roughness: 0.92 })
    );
    coat.position.set(1.06, floorY + 1.06, 2.01);
    g.add(coat);
    // Warm crimson wool scarf draped beside coat!
    const scarf = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.42, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x9c3532, roughness: 0.94 })
    );
    scarf.position.set(1.32, floorY + 1.15, 2.01);
    g.add(scarf);
    // Framed Arctic Crater Map & brass wall clock hanging inside dorm!
    const mapFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.04), wood);
    mapFrame.position.set(1.45, floorY + 1.56, -2.06);
    g.add(mapFrame);
    const mapCanvas = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.36, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.92 })
    );
    mapCanvas.position.set(1.45, floorY + 1.56, -2.05);
    g.add(mapCanvas);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 10), this.mats.brass);
    clock.rotation.x = Math.PI / 2;
    clock.position.set(2.15, floorY + 1.62, -2.05);
    g.add(clock);
    // Footlocker storage trunk near beds
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.28, 0.32), wood);
    trunk.position.set(-2.3, floorY + 0.14, 1.72);
    g.add(trunk);

    const doormat = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.025, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x6f553b, roughness: 0.96 })
    );
    doormat.position.set(0.25, floorY + 0.014, 1.76);
    g.add(doormat);

    const bootMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.9 });
    for (const bx of [0.92, 1.08]) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.2), bootMat);
      boot.position.set(bx, floorY + 0.09, 1.88);
      g.add(boot);
    }

    if (level >= 2) {
      const panelBack = new THREE.Mesh(new THREE.BoxGeometry(5.65, 0.92, 0.05), warmPanel);
      panelBack.position.set(0, floorY + 0.46, -2.06);
      g.add(panelBack);

      const panelLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 4.1), warmPanel);
      panelLeft.position.set(-2.86, floorY + 0.46, 0);
      g.add(panelLeft);

      // Wooden Supply Cupboard & Bookshelf in the front-right interior corner
      const shelfBody = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.32, 0.4), wood);
      shelfBody.position.set(2.38, floorY + 0.66, 1.78);
      shelfBody.castShadow = true;
      g.add(shelfBody);

      const bookColors = [0x8c352d, 0x345973, 0x3d634d, 0xb88946];
      for (let b = 0; b < 4; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.13, 0.24, 0.24),
          new THREE.MeshStandardMaterial({ color: bookColors[b], roughness: 0.88 })
        );
        book.position.set(2.12 + b * 0.16, floorY + 1.44, 1.78);
        g.add(book);
      }

      // Stitched Wool Curtains framing Back & Left windows
      const rodBack = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.56, 6), this.mats.brass);
      rodBack.rotation.z = Math.PI / 2;
      rodBack.position.set(0.1, floorY + 1.62, -2.01);
      g.add(rodBack);
      for (const cx of [-0.52, 0.72]) {
        const drape = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.04, 0.08), curtainMat);
        drape.position.set(cx, floorY + 1.1, -2.01);
        g.add(drape);
      }

      const rodLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.42, 6), this.mats.brass);
      rodLeft.rotation.x = Math.PI / 2;
      rodLeft.position.set(-2.82, floorY + 1.62, 0);
      g.add(rodLeft);
      for (const cz of [-0.56, 0.56]) {
        const drape = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.04, 0.26), curtainMat);
        drape.position.set(-2.82, floorY + 1.1, cz);
        g.add(drape);
      }

      // Cozy Wall Shelf with folded wool blankets
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.28), wood);
      shelf.position.set(-1.6, floorY + 1.58, -1.94);
      g.add(shelf);

      const folded1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.14, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xc29863, roughness: 0.92 })
      );
      folded1.position.set(-1.86, floorY + 1.68, -1.94);
      g.add(folded1);

      const folded2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.12, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x3b6352, roughness: 0.92 })
      );
      folded2.position.set(-1.34, floorY + 1.67, -1.94);
      g.add(folded2);
    }

    if (level >= 3) {
      const tapFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.12, 1.48), this.mats.brass);
      tapFrame.position.set(2.86, floorY + 1.3, 0.45);
      g.add(tapFrame);

      const tapCloth = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.98, 1.32), this.mats.rugTier3);
      tapCloth.position.set(2.84, floorY + 1.3, 0.45);
      g.add(tapCloth);

      const mapFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 0.94), this.mats.brass);
      mapFrame.position.set(-2.84, floorY + 1.54, 0);
      g.add(mapFrame);
      const mapParchment = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.56, 0.82),
        new THREE.MeshStandardMaterial({ color: 0xd9c6a0, roughness: 0.9 })
      );
      mapParchment.position.set(-2.82, floorY + 1.54, 0);
      g.add(mapParchment);

      const pipeBack = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 5.5, 8), this.mats.brass);
      pipeBack.rotation.z = Math.PI / 2;
      pipeBack.position.set(0, floorY + 0.22, -2.01);
      g.add(pipeBack);

      const pipeLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.9, 8), this.mats.brass);
      pipeLeft.rotation.x = Math.PI / 2;
      pipeLeft.position.set(-2.82, floorY + 0.22, 0);
      g.add(pipeLeft);

      const pipeRight = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.9, 8), this.mats.brass);
      pipeRight.rotation.x = Math.PI / 2;
      pipeRight.position.set(2.82, floorY + 0.22, 0);
      g.add(pipeRight);
    }

    return g;
  }

  private tagInteriorItem(group: THREE.Group, itemKey: InteriorItemKey): void {
    group.traverse((child) => {
      child.userData = { pickType: 'interior', dormId: this.id, itemKey };
    });
  }

  private buildCarpet(level: InteriorLevel, floorY: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(0.78, floorY, 0.16);

    if (level === 1) {
      const burlapMat = new THREE.MeshStandardMaterial({
        color: 0x9c825f,
        roughness: 0.98
      });
      const mat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.025, 1.5), burlapMat);
      mat.position.y = 0.012;
      mat.receiveShadow = true;
      g.add(mat);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(1.74, 0.028, 1.34),
        new THREE.MeshStandardMaterial({ color: 0x7c6548, roughness: 0.98 })
      );
      trim.position.y = 0.013;
      g.add(trim);
    } else if (level === 2) {
      const rug = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.032, 2.2), this.mats.rugTier2);
      rug.position.y = 0.016;
      rug.receiveShadow = true;
      g.add(rug);
    } else {
      const carpet = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.036, 2.8), this.mats.rugTier3);
      carpet.position.y = 0.018;
      carpet.receiveShadow = true;
      g.add(carpet);

      const peltMat = new THREE.MeshStandardMaterial({ color: 0xebe5d8, roughness: 0.96 });
      const peltMain = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.04, 10), peltMat);
      peltMain.scale.set(1.25, 1, 0.88);
      peltMain.position.set(0.95, 0.038, -0.78);
      peltMain.rotation.y = 0.55;
      g.add(peltMain);
    }

    return g;
  }

  /**
   * Builds TWO dedicated Double-Bed Bays along the Left Sleeping Wing!
   * - Lv.1: 2 Timber Double Beds (4 real bed spots — everyone sleeps on beds!)
   * - Lv.2: Fur-Lined Double Beds + Upper Loft Bunk on Bay A (6 real bed spots!)
   * - Lv.3: Dual Double-Deck Brass Bunk Suites + Back Daybed Bench (10 real bed spots!)
   */
  private buildBeds(level: InteriorLevel, floorY: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(0, floorY, 0);

    const wood = this.mats.darkTimber;
    const warmWood = this.mats.timber;
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xeae4d7, roughness: 0.92 });
    const furMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.95 });
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xc2b28f, roughness: 0.96 });
    const slateBlanket = new THREE.MeshStandardMaterial({ color: 0x4b6478, roughness: 0.92 });
    const crimsonQuilt = new THREE.MeshStandardMaterial({ color: 0x8a2b2a, roughness: 0.88 });
    const pineQuilt = new THREE.MeshStandardMaterial({ color: 0x32574c, roughness: 0.88 });
    const navyQuilt = new THREE.MeshStandardMaterial({ color: 0x2c4d66, roughness: 0.88 });

    // Helper: constructs one Double Bed (or Double-Deck Bunk!) centered at x = -1.96, z = centerZ
    // Headboard sits against the Left Wall (x = -2.76), feet extend toward x = -1.16!
    const addDoubleBedBay = (
      centerZ: number,
      hasUpperBunk: boolean,
      lowerBlanket: THREE.Material,
      upperBlanket: THREE.Material
    ) => {
      const bay = new THREE.Group();
      bay.position.set(-1.96, 0, centerZ);
      const bedLenX = 1.66;
      const bedWidZ = 1.62;

      if (level === 1) {
        // Lv.1 — Sturdy Timber Double Bed (sleeps 2 side-by-side!)
        const frame = new THREE.Mesh(new THREE.BoxGeometry(bedLenX, 0.24, bedWidZ), wood);
        frame.position.y = 0.18;
        frame.castShadow = true;
        bay.add(frame);

        const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, bedWidZ + 0.04), wood);
        headboard.position.set(-bedLenX / 2 + 0.04, 0.38, 0);
        bay.add(headboard);

        const mattress = new THREE.Mesh(
          new THREE.BoxGeometry(bedLenX - 0.14, 0.16, bedWidZ - 0.12),
          strawMat
        );
        mattress.position.y = 0.34;
        bay.add(mattress);

        const blanket = new THREE.Mesh(
          new THREE.BoxGeometry(bedLenX * 0.64, 0.1, bedWidZ - 0.08),
          lowerBlanket
        );
        blanket.position.set(0.22, 0.42, 0);
        bay.add(blanket);

        // Two side-by-side pillows against the headboard!
        for (const pz of [-0.36, 0.36]) {
          const pil = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.56), pillowMat);
          pil.position.set(-0.56, 0.46, pz);
          bay.add(pil);
        }
      } else {
        // Lv.2 / Lv.3 — Carved Fur-Lined Double Bed (and optional Upper Bunk!)
        const postHeight = hasUpperBunk ? 1.66 : 0.78;
        for (const bx of [-bedLenX / 2, bedLenX / 2]) {
          for (const bz of [-bedWidZ / 2, bedWidZ / 2]) {
            const h = hasUpperBunk ? postHeight : bx < 0 ? 0.84 : 0.54;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, h, 7), wood);
            post.position.set(bx, h / 2, bz);
            post.castShadow = true;
            bay.add(post);

            if (level === 3 || hasUpperBunk) {
              const finial = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), this.mats.brass);
              finial.position.set(bx, h + 0.04, bz);
              bay.add(finial);
            }
          }
        }

        const tiers = hasUpperBunk ? [0.26, 1.08] : [0.26];
        tiers.forEach((by, tIdx) => {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(bedLenX, 0.14, bedWidZ), warmWood);
          frame.position.y = by;
          frame.castShadow = true;
          bay.add(frame);

          const mat = new THREE.Mesh(
            new THREE.BoxGeometry(bedLenX - 0.14, 0.16, bedWidZ - 0.12),
            pillowMat
          );
          mat.position.y = by + 0.13;
          bay.add(mat);

          const duvet = new THREE.Mesh(
            new THREE.BoxGeometry(bedLenX * 0.65, 0.14, bedWidZ - 0.06),
            tIdx === 0 ? lowerBlanket : upperBlanket
          );
          duvet.position.set(0.22, by + 0.21, 0);
          bay.add(duvet);

          const furThrow = new THREE.Mesh(
            new THREE.BoxGeometry(0.38, 0.08, bedWidZ - 0.04),
            furMat
          );
          furThrow.position.set(0.54, by + 0.28, 0);
          bay.add(furThrow);

          for (const pz of [-0.36, 0.36]) {
            const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.56), pillowMat);
            pil.position.set(-0.56, by + 0.25, pz);
            bay.add(pil);
          }
        });

        // Solid headboard panel
        const hb = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, hasUpperBunk ? 1.5 : 0.72, bedWidZ),
          wood
        );
        hb.position.set(-bedLenX / 2 + 0.03, hasUpperBunk ? 0.82 : 0.44, 0);
        bay.add(hb);

        // Brass bunk ladder on the foot edge facing the center aisle
        if (hasUpperBunk) {
          for (const lz of [-0.22, 0.22]) {
            const rail = new THREE.Mesh(
              new THREE.CylinderGeometry(0.024, 0.024, 1.28, 6),
              this.mats.brass
            );
            rail.position.set(bedLenX / 2 + 0.06, 0.66, lz);
            bay.add(rail);
          }
          for (const ly of [0.3, 0.58, 0.86, 1.12]) {
            const rung = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.46), this.mats.brass);
            rung.position.set(bedLenX / 2 + 0.06, ly, 0);
            bay.add(rung);
          }
        }
      }

      g.add(bay);
    };

    // Double Bed Bay A (Back-Left, z = -1.12) & Double Bed Bay B (Front-Left, z = +1.08)
    addDoubleBedBay(
      -1.12,
      level >= 2,
      level === 1 ? slateBlanket : crimsonQuilt,
      navyQuilt
    );
    addDoubleBedBay(
      1.08,
      level >= 3,
      level === 1 ? pineQuilt : pineQuilt,
      crimsonQuilt
    );

    // Nightstand / Footlocker Chest neatly tucked between the two double beds!
    if (level >= 2) {
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.46), wood);
      trunk.position.set(-2.46, 0.22, -0.02);
      trunk.castShadow = true;
      g.add(trunk);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.16), this.mats.brass);
      clasp.position.set(-2.16, 0.3, -0.02);
      g.add(clasp);
    }

    return g;
  }

  private buildStove(level: InteriorLevel, floorY: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(2.15, floorY, -1.42);

    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa43d,
      emissive: 0xff5a12,
      emissiveIntensity: 2.2 + level * 0.7
    });

    if (level === 1) {
      // Lv.1 — Compact Cast-Iron Potbelly Stove
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.95), this.mats.stone);
      pad.position.y = 0.04;
      g.add(pad);

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.72, 10), this.mats.iron);
      drum.position.y = 0.48;
      drum.castShadow = true;
      g.add(drum);

      const grate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.12), emberMat);
      grate.position.set(0, 0.46, 0.27);
      g.add(grate);

      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.35, 8), this.mats.iron);
      pipe.position.y = 1.48;
      g.add(pipe);
    } else if (level === 2) {
      // Lv.2 — Brick Hearth Stove with Boiling Copper Kettle & Log Basket
      const brickMat = new THREE.MeshStandardMaterial({ color: 0x7b4234, roughness: 0.92 });
      const hearthPad = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 1.12), this.mats.stone);
      hearthPad.position.y = 0.05;
      g.add(hearthPad);

      const stoveBase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.72), brickMat);
      stoveBase.position.y = 0.49;
      stoveBase.castShadow = true;
      g.add(stoveBase);

      const ironTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.78), this.mats.iron);
      ironTop.position.y = 0.9;
      g.add(ironTop);

      const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.08), emberMat);
      firebox.position.set(0, 0.48, 0.36);
      g.add(firebox);

      // Gleaming Copper Kettle boiling on top + rising steam wisps
      const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), this.mats.brass);
      kettle.scale.set(1, 0.82, 1);
      kettle.position.set(-0.18, 1.06, 0.08);
      g.add(kettle);

      const steamMat = new THREE.MeshBasicMaterial({
        color: 0xf4f8fc,
        transparent: true,
        opacity: 0.45,
        depthWrite: false
      });
      for (let s = 0; s < 3; s++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055 + s * 0.015, 6, 6), steamMat.clone());
        puff.position.set(-0.18, 1.24 + s * 0.16, 0.08);
        g.add(puff);
        this.kettleSteamSprites.push(puff);
      }

      const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.25, 8), this.mats.iron);
      flue.position.set(0.18, 1.54, -0.1);
      g.add(flue);

      // Mini firewood basket beside stove
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.34), this.mats.darkTimber);
      basket.position.set(-0.68, 0.18, 0.08);
      g.add(basket);
    } else {
      // Lv.3 — Grand Stone Fireplace, Mantel, Blazing Logs & Copper Radiator
      const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 1.15), this.mats.stone);
      hearth.position.y = 0.07;
      g.add(hearth);

      // Stone fireplace surround pillars & chimney breast
      const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.02, 0.72), this.mats.stone);
      leftPillar.position.set(-0.46, 0.62, -0.06);
      g.add(leftPillar);

      const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.02, 0.72), this.mats.stone);
      rightPillar.position.set(0.46, 0.62, -0.06);
      g.add(rightPillar);

      const backHearth = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.02, 0.24), this.mats.stone);
      backHearth.position.set(0, 0.62, -0.32);
      g.add(backHearth);

      // Thick Timber Mantel Shelf
      const mantel = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.84), this.mats.darkTimber);
      mantel.position.set(0, 1.18, -0.04);
      g.add(mantel);

      // Upper tapered stone chimney breast
      const breast = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.85, 0.62), this.mats.stone);
      breast.position.set(0, 1.66, -0.12);
      g.add(breast);

      // Blazing Firebox Coals & Animated Dancing Flames
      const fireCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), emberMat);
      fireCore.scale.set(1.35, 0.85, 0.9);
      fireCore.position.set(0, 0.34, 0.04);
      g.add(fireCore);

      const flameGold = new THREE.MeshStandardMaterial({
        color: 0xffe28a,
        emissive: 0xff9426,
        emissiveIntensity: 3.4
      });
      for (const [fx, fz, fh] of [
        [-0.12, 0.08, 0.32],
        [0.02, 0.04, 0.44],
        [0.14, 0.08, 0.28]
      ] as const) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.09, fh, 5), flameGold);
        fl.position.set(fx, 0.46 + fh * 0.35, fz);
        g.add(fl);
        this.fireplaceFlames.push(fl);
      }

      // Tiny Brass Mantel Clock & Candle decor
      const clock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.12), this.mats.brass);
      clock.position.set(0, 1.37, 0.18);
      g.add(clock);

      // Copper steam-heat radiator coil along wall
      for (let r = 0; r < 3; r++) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6), this.mats.brass);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(-1.12, 0.28 + r * 0.14, -0.36);
        g.add(pipe);
      }
    }

    return g;
  }

  private buildTable(level: InteriorLevel, floorY: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(1.22, floorY, 0.48);

    const wood = this.mats.timber;
    const darkWood = this.mats.darkTimber;
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.4 });
    const stewMat = new THREE.MeshStandardMaterial({ color: 0xb85e2b, roughness: 0.5 });

    if (level === 1) {
      // Lv.1 — Rough Supply Crate Table & Wooden Stool
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.64), wood);
      crate.position.y = 0.27;
      crate.castShadow = true;
      g.add(crate);

      const crateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.68), darkWood);
      crateTrim.position.y = 0.53;
      g.add(crateTrim);

      // Tin mug on crate
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 8), this.mats.iron);
      mug.position.set(-0.18, 0.6, 0.12);
      g.add(mug);

      // Wooden Stool
      const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 8), darkWood);
      stoolTop.position.set(-0.62, 0.34, 0.04);
      g.add(stoolTop);
      const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.32, 6), wood);
      stoolLeg.position.set(-0.62, 0.16, 0.04);
      g.add(stoolLeg);
    } else if (level === 2) {
      // Lv.2 — Sturdy Plank Dining Table + 2 Chairs + Hot Stew Bowls
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.09, 0.8), wood);
      top.position.y = 0.6;
      top.castShadow = true;
      g.add(top);

      for (const lx of [-0.48, 0.48]) {
        for (const lz of [-0.3, 0.3]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.08), darkWood);
          leg.position.set(lx, 0.29, lz);
          g.add(leg);
        }
      }

      // 2 Backed Chairs (left & right of table)
      for (const side of [-1, 1]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.34), darkWood);
        seat.position.set(side * 0.72, 0.36, 0);
        g.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.34), darkWood);
        back.position.set(side * 0.85, 0.56, 0);
        g.add(back);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), wood);
        leg.position.set(side * 0.72, 0.17, 0);
        g.add(leg);
      }

      // Hot Stew Bowls & Bread Loaf
      for (const bx of [-0.28, 0.28]) {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.07, 8), ceramicMat);
        bowl.position.set(bx, 0.67, 0.16);
        g.add(bowl);
        const stew = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 8), stewMat);
        stew.position.set(bx, 0.7, 0.16);
        g.add(stew);
      }
    } else {
      // Lv.3 — Hearth Banquet Table with Runner, Teapot, Dishes & Cushioned Chairs
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.92), darkWood);
      top.position.y = 0.64;
      top.castShadow = true;
      g.add(top);

      // Crimson woven table runner
      const runner = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.02, 0.34),
        new THREE.MeshStandardMaterial({ color: 0x8d2b2b, roughness: 0.88 })
      );
      runner.position.y = 0.7;
      g.add(runner);

      for (const lx of [-0.56, 0.56]) {
        for (const lz of [-0.36, 0.36]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.62, 7), darkWood);
          leg.position.set(lx, 0.31, lz);
          g.add(leg);
        }
      }

      // 3 Cushioned Chairs
      const cushionMat = new THREE.MeshStandardMaterial({ color: 0x8d2b2b, roughness: 0.9 });
      const chairPos: Array<[number, number, number]> = [
        [-0.8, 0, Math.PI / 2],
        [0.8, 0, -Math.PI / 2],
        [0, 0.64, Math.PI]
      ];
      for (const [cx, cz, ry] of chairPos) {
        const ch = new THREE.Group();
        ch.position.set(cx, 0, cz);
        ch.rotation.y = ry;
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), darkWood);
        base.position.y = 0.17;
        ch.add(base);
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.34), cushionMat);
        cushion.position.y = 0.37;
        ch.add(cushion);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.06), darkWood);
        back.position.set(0, 0.58, -0.15);
        ch.add(back);
        g.add(ch);
      }

      // Brass Teapot & Ceramic Plates
      const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), this.mats.brass);
      teapot.position.set(0.32, 0.78, -0.05);
      g.add(teapot);

      for (const px of [-0.38, 0.04]) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.03, 10), ceramicMat);
        plate.position.set(px, 0.72, 0.24);
        g.add(plate);
      }
    }

    return g;
  }

  private buildLamp(
    level: InteriorLevel,
    tableLevel: InteriorLevel,
    floorY: number
  ): THREE.Group {
    const g = new THREE.Group();
    const tableTopY = floorY + (tableLevel === 1 ? 0.56 : tableLevel === 2 ? 0.65 : 0.71);

    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xfff0b8,
      emissive: 0xffa838,
      emissiveIntensity: 2.2 + level * 0.9
    });

    if (level === 1) {
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.03, 8), this.mats.iron);
      saucer.position.set(1.3, tableTopY + 0.015, 0.4);
      g.add(saucer);

      const wax = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.045, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: 0xeee4ca, roughness: 0.7 })
      );
      wax.position.set(1.3, tableTopY + 0.11, 0.4);
      g.add(wax);

      const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), flameMat);
      flame.scale.set(0.7, 1.4, 0.7);
      flame.position.set(1.3, tableTopY + 0.24, 0.4);
      g.add(flame);
    } else if (level === 2) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.12, 10), this.mats.brass);
      base.position.set(1.22, tableTopY + 0.06, 0.38);
      g.add(base);

      const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.24, 10), flameMat);
      globe.position.set(1.22, tableTopY + 0.23, 0.38);
      g.add(globe);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.09, 10), this.mats.brass);
      cap.position.set(1.22, tableTopY + 0.38, 0.38);
      g.add(cap);
    } else {
      const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.1, 8), this.mats.brass);
      tBase.position.set(1.16, tableTopY + 0.05, 0.38);
      g.add(tBase);

      const tGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.22, 8), flameMat);
      tGlass.position.set(1.16, tableTopY + 0.2, 0.38);
      g.add(tGlass);

      const tTop = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.1, 8), this.mats.brass);
      tTop.position.set(1.16, tableTopY + 0.35, 0.38);
      g.add(tTop);

      // Tall Standing Brass Floor Lamp positioned between the Double-Bed wing and Hearth
      const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.08, 10), this.mats.brass);
      fBase.position.set(-0.78, floorY + 0.04, -1.72);
      g.add(fBase);

      const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.54, 8), this.mats.brass);
      fPole.position.set(-0.78, floorY + 0.81, -1.72);
      g.add(fPole);

      const fShade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.28, 12, 1, true), flameMat);
      fShade.material = flameMat.clone();
      fShade.material.side = THREE.DoubleSide;
      fShade.position.set(-0.78, floorY + 1.6, -1.72);
      g.add(fShade);

      const fBulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), flameMat);
      fBulb.position.set(-0.78, floorY + 1.52, -1.72);
      g.add(fBulb);
    }

    return g;
  }

  getChimneyWorldPosition(): THREE.Vector3 {
    return this.chimneyLocalPos.clone().applyMatrix4(this.group.matrixWorld);
  }

  setSelected(selected: boolean): void {
    this.selectionRing.visible = selected;
  }

  update(
    dt: number,
    elapsed: number,
    data: DormData,
    nightFactor: number,
    cameraPos: THREE.Vector3,
    cameraTarget: THREE.Vector3,
    forceRoofOpen: boolean,
    affordableItems: Record<InteriorItemKey, boolean>,
    recommendedItem: InteriorItemKey | null,
    isBlizzard: boolean
  ): void {
    // 1. Rebuild exterior shell/roof if ANY of the 5 exterior upgrades changed
    const extKeys: ExteriorItemKey[] = ['roof', 'walls', 'porch', 'chimney', 'yard'];
    let exteriorChanged = false;
    for (const ek of extKeys) {
      if (data.exterior[ek] !== this.exteriorSnapshot[ek]) {
        exteriorChanged = true;
        break;
      }
    }
    if (exteriorChanged) {
      this.rebuildShellAndRoof(data.exterior);
    }

    // 2. Rebuild interior if any furniture level changed & trigger pop animation
    let interiorChanged = false;
    const keys: InteriorItemKey[] = ['bed', 'stove', 'insulation', 'carpet', 'table', 'lamp'];
    for (const k of keys) {
      if (data.interior[k] !== this.interiorSnapshot[k]) {
        interiorChanged = true;
        this.interiorSnapshot[k] = data.interior[k];
        this.interiorPopTimers[k] = 0.05;
      }
    }
    if (interiorChanged) {
      this.rebuildInterior(data.interior);
    }

    // Animate upgraded furniture pop-in
    for (const k of keys) {
      if (this.interiorPopTimers[k] < 1) {
        this.interiorPopTimers[k] = Math.min(1, this.interiorPopTimers[k] + dt * 3.4);
        const grp = this.itemGroups[k];
        if (grp) {
          const t = this.interiorPopTimers[k];
          const overshoot = 1 + Math.sin(t * Math.PI) * 0.16;
          grp.scale.setScalar(t < 1 ? overshoot : 1);
        }
      }
    }

    // 3. Smooth Construction Rise
    const s = THREE.MathUtils.clamp(data.buildProgress, 0.05, 1);
    const eased = 1 - Math.pow(1 - s, 3);
    this.contentGroup.scale.set(1, eased, 1);

    // 4. AUTOMATIC ROOF REMOVAL WHEN CAMERA ZOOMS CLOSE TO THIS HOUSE!
    const distToCam = cameraPos.distanceTo(this.worldCenter);
    const distToFocus = cameraTarget.distanceTo(this.worldCenter);
    const shouldReveal =
      forceRoofOpen || distToCam < 16.5 || (distToFocus < 5.5 && distToCam < 21.5);

    const targetOpen = shouldReveal ? 1 : 0;
    this.roofOpenFactor = THREE.MathUtils.lerp(
      this.roofOpenFactor,
      targetOpen,
      1 - Math.exp(-7.5 * dt)
    );

    if (this.roofOpenFactor < 0.015) {
      this.roofOpenFactor = 0;
      this.roofGroup.visible = true;
      this.roofGroup.position.y = 0;
      for (const rm of this.roofMats) {
        if (rm.transparent) {
          rm.transparent = false;
          rm.opacity = 1;
          rm.depthWrite = true;
          rm.needsUpdate = true;
        }
      }
    } else if (this.roofOpenFactor > 0.96) {
      this.roofOpenFactor = 1;
      this.roofGroup.visible = false;
    } else {
      this.roofGroup.visible = true;
      this.roofGroup.position.y = this.roofOpenFactor * 2.2;
      const op = 1 - this.roofOpenFactor;
      for (const rm of this.roofMats) {
        rm.transparent = true;
        rm.opacity = op;
        rm.depthWrite = false;
      }
    }

    // 4b. Interior Frost Rime Visual Cue (visible when room is cold or walls/carpet are unimproved!)
    const coldIntensity =
      (data.interior.insulation === 1 ? 0.34 : 0) +
      (data.interior.carpet === 1 ? 0.22 : 0) +
      (data.interiorTemp < 10 ? THREE.MathUtils.clamp((10 - data.interiorTemp) / 22, 0, 0.55) : 0);
    const showFrost = coldIntensity > 0.05 && this.roofOpenFactor > 0.1;
    this.frostGroup.visible = showFrost;
    if (showFrost) {
      this.frostMat.opacity = Math.min(0.72, coldIntensity) * this.roofOpenFactor;
    }

    // 4c. Animated Fireplace Flames & Kettle Steam
    for (let i = 0; i < this.fireplaceFlames.length; i++) {
      const fl = this.fireplaceFlames[i];
      const pulse = 0.8 + Math.sin(elapsed * 13 + i * 2.1) * 0.28;
      fl.scale.set(1, pulse, 1);
      fl.rotation.y = elapsed * 2 + i;
    }
    for (let i = 0; i < this.kettleSteamSprites.length; i++) {
      const puff = this.kettleSteamSprites[i];
      const cycle = (elapsed * 0.65 + i * 0.33) % 1;
      puff.position.y = 1.22 + cycle * 0.52;
      puff.scale.setScalar(0.75 + cycle * 0.9);
      (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(cycle * Math.PI) * 0.45;
    }

    // 4e. Floating 3D Upgrade Beacons ("Needs Improvement" cues inside open room!)
    const showBeacons = this.roofOpenFactor > 0.45;
    this.beaconsGroup.visible = showBeacons;
    if (showBeacons) {
      for (const k of keys) {
        const b = this.beaconMeshes[k];
        if (!b) continue;
        const canUpgrade = data.interior[k] < 3;
        b.group.visible = canUpgrade;
        if (!canUpgrade) continue;

        const isRec = recommendedItem === k;
        const isAff = affordableItems[k];
        const bob = Math.sin(elapsed * (isRec ? 5.2 : 3.2) + b.baseY * 3) * 0.09;
        b.group.position.y = b.baseY + bob;
        b.group.rotation.y = elapsed * (isRec ? 2.4 : 1.3);

        const scale = isRec ? 1.22 : isAff ? 0.96 : 0.72;
        b.group.scale.setScalar(scale);

        if (isRec && (data.warmthBand === 'cold' || data.warmthBand === 'freezing')) {
          b.mat.color.setHex(0xff8c6b);
          b.mat.emissive.setHex(0xf0543a);
          b.mat.opacity = 0.98;
          b.ringMat.color.setHex(0xff785a);
          b.ringMat.opacity = 0.85;
        } else if (isRec || isAff) {
          b.mat.color.setHex(0xffd278);
          b.mat.emissive.setHex(0xf09d42);
          b.mat.opacity = isRec ? 0.98 : 0.84;
          b.ringMat.color.setHex(0xffc063);
          b.ringMat.opacity = isRec ? 0.82 : 0.42;
        } else {
          b.mat.color.setHex(0x88adc7);
          b.mat.emissive.setHex(0x3f6582);
          b.mat.opacity = 0.48;
          b.ringMat.color.setHex(0x7ba5c4);
          b.ringMat.opacity = 0.22;
        }
      }
    }

    // 5. Dynamic Window, Lantern, Interior Lamp & Indoor Stove Lighting
    const warmthIntensity: Record<WarmthBand, number> = {
      warm: 2.15,
      chilly: 1.45,
      cold: 0.72,
      freezing: 0.32
    };
    const warmthHue: Record<WarmthBand, number> = {
      warm: 0xf7a23b,
      chilly: 0xe3ae64,
      cold: 0x8dbce0,
      freezing: 0x5c8ab5
    };

    const targetGlow = warmthIntensity[data.warmthBand] * (0.85 + nightFactor * 0.55);
    this.windowMat.emissive.setHex(warmthHue[data.warmthBand]);
    this.windowMat.emissiveIntensity = targetGlow;
  }
}

/**
 * Radial Build Plot Markers & Holographic Ghost Preview
 */
export class PlacementVisualizer {
  readonly group = new THREE.Group();
  readonly plotMeshes = new Map<string, THREE.Mesh>();
  private readonly ghostGroup = new THREE.Group();

  constructor(plots: RadialPlot[]) {
    const padGeom = new THREE.PlaneGeometry(6.4, 4.9);
    padGeom.rotateX(-Math.PI / 2);

    for (const plot of plots) {
      const mat = new THREE.MeshBasicMaterial({
        color: plot.ring === 'inner' ? 0xf09d42 : 0x7ec8e8,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(padGeom, mat);
      const y = getTerrainHeight(plot.x, plot.z);
      mesh.position.set(plot.x, y + 0.14, plot.z);
      mesh.rotation.y = Math.atan2(-plot.x, -plot.z);
      mesh.userData = { pickType: 'plot', plotId: plot.id };

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(6.4, 0.1, 4.9)),
        new THREE.LineBasicMaterial({
          color: plot.ring === 'inner' ? 0xffbf6b : 0xa6def7,
          transparent: true,
          opacity: 0.9
        })
      );
      mesh.add(edges);

      this.group.add(mesh);
      this.plotMeshes.set(plot.id, mesh);
    }

    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0xffc06e,
      emissive: 0xf09d42,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });
    const ghostBody = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.15, 4.6), ghostMat);
    ghostBody.position.y = 1.48;
    this.ghostGroup.add(ghostBody);

    const ghostRoof = new THREE.Mesh(new THREE.ConeGeometry(3.85, 1.75, 4), ghostMat);
    ghostRoof.rotation.y = Math.PI / 4;
    ghostRoof.scale.set(1.26, 1, 0.95);
    ghostRoof.position.y = 3.45;
    this.ghostGroup.add(ghostRoof);

    const ghostPorch = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.7, 1.2), ghostMat);
    ghostPorch.position.set(0.25, 1.05, 2.8);
    this.ghostGroup.add(ghostPorch);

    this.ghostGroup.visible = false;
    this.group.add(this.ghostGroup);
    this.group.visible = false;
  }

  update(
    active: boolean,
    plots: RadialPlot[],
    hoveredPlotId: string | null,
    elapsed: number
  ): void {
    this.group.visible = active;
    if (!active) {
      this.ghostGroup.visible = false;
      return;
    }

    const pulse = 0.28 + Math.sin(elapsed * 4.5) * 0.08;
    let hoveredPlot: RadialPlot | null = null;

    for (const plot of plots) {
      const mesh = this.plotMeshes.get(plot.id);
      if (!mesh) continue;
      const available =
        plot.dormId === null &&
        plot.hunterLodgeId === null &&
        plot.cookhouseId === null &&
        plot.sawmillId === null &&
        plot.carpentryId === null &&
        plot.exportHouseId === null &&
        plot.hospitalId === null &&
        plot.coalMineId === null &&
        plot.coalRefineryId === null &&
        plot.armyCampId === null &&
        plot.prisonId === null &&
        plot.greenhouseId === null;
      mesh.visible = available;
      if (!available) continue;

      const isHover = plot.id === hoveredPlotId;
      if (isHover) hoveredPlot = plot;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = isHover ? 0.65 : pulse;
    }

    if (hoveredPlot) {
      this.ghostGroup.visible = true;
      const y = getTerrainHeight(hoveredPlot.x, hoveredPlot.z);
      this.ghostGroup.position.set(hoveredPlot.x, y, hoveredPlot.z);
      this.ghostGroup.rotation.y = Math.atan2(-hoveredPlot.x, -hoveredPlot.z);
    } else {
      this.ghostGroup.visible = false;
    }
  }
}
