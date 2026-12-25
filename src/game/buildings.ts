import * as THREE from 'three';
import {
  DormData,
  DormExteriorState,
  DormInteriorState,
  ExteriorItemKey,
  FURNACE_LEVELS,
  FurnaceLevel,
  HOUSE_STYLES,
  HouseStyle,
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
  concrete: THREE.MeshStandardMaterial;
  darkCladding: THREE.MeshStandardMaterial;
  plasterWall: THREE.MeshStandardMaterial;
  solarPanel: THREE.MeshStandardMaterial;
  ledWarm: THREE.MeshStandardMaterial;
  ledCyan: THREE.MeshStandardMaterial;
}

export function createBuildingMaterials(textures: ProceduralTextures): BuildingMaterials {
  return {
    timber: new THREE.MeshStandardMaterial({
      map: textures.timber,
      color: 0xd0a278,
      roughness: 0.72
    }),
    darkTimber: new THREE.MeshStandardMaterial({
      color: 0x262d36,
      roughness: 0.56,
      metalness: 0.25
    }),
    interiorFloor: new THREE.MeshStandardMaterial({
      map: textures.interiorFloor,
      color: 0xead4b6,
      roughness: 0.58
    }),
    interiorWall: new THREE.MeshStandardMaterial({
      color: 0xe9e6df,
      roughness: 0.82
    }),
    rugTier2: new THREE.MeshStandardMaterial({
      map: textures.rugTier2,
      roughness: 0.94
    }),
    rugTier3: new THREE.MeshStandardMaterial({
      map: textures.rugTier3,
      roughness: 0.9
    }),
    stone: new THREE.MeshStandardMaterial({
      map: textures.concrete,
      color: 0xa4aeb8,
      roughness: 0.78,
      metalness: 0.08
    }),
    iron: new THREE.MeshStandardMaterial({
      map: textures.metal,
      color: 0x3b4450,
      roughness: 0.38,
      metalness: 0.76
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xd19c56,
      roughness: 0.3,
      metalness: 0.84
    }),
    roofSlate: new THREE.MeshStandardMaterial({
      color: 0x222933,
      roughness: 0.52,
      metalness: 0.42
    }),
    snowRoof: new THREE.MeshStandardMaterial({
      color: 0xedf6fc,
      roughness: 0.82
    }),
    doorWood: new THREE.MeshStandardMaterial({
      color: 0x3c4754,
      roughness: 0.45,
      metalness: 0.32
    }),
    concrete: new THREE.MeshStandardMaterial({
      map: textures.concrete,
      color: 0xb5bec8,
      roughness: 0.76,
      metalness: 0.06
    }),
    darkCladding: new THREE.MeshStandardMaterial({
      color: 0x2a323d,
      roughness: 0.5,
      metalness: 0.45
    }),
    plasterWall: new THREE.MeshStandardMaterial({
      color: 0xf0ede6,
      roughness: 0.86
    }),
    solarPanel: new THREE.MeshStandardMaterial({
      color: 0x162b46,
      emissive: 0x0c1e36,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.72
    }),
    ledWarm: new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffb347,
      emissiveIntensity: 2.2,
      roughness: 0.2
    }),
    ledCyan: new THREE.MeshStandardMaterial({
      color: 0xb8f3ff,
      emissive: 0x38c9e8,
      emissiveIntensity: 1.8,
      roughness: 0.2
    })
  };
}

/**
 * Modern Architectural City Center & Geothermal Civic Plaza Tower at (0, 0, 0)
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
    const glassAtriumMat = new THREE.MeshStandardMaterial({
      color: 0xffd28a,
      emissive: 0xff8c2b,
      emissiveIntensity: 2.2,
      roughness: 0.22,
      metalness: 0.15
    });
    this.coreMat = glassAtriumMat;

    const glassRailMat = new THREE.MeshStandardMaterial({
      color: 0xaad6ee,
      transparent: true,
      opacity: 0.34,
      roughness: 0.12,
      metalness: 0.2
    });
    const planterGreenMat = new THREE.MeshStandardMaterial({
      color: 0x2e644b,
      roughness: 0.85
    });
    const clockFaceMat = new THREE.MeshStandardMaterial({
      color: 0xf7f5f0,
      emissive: 0xffe8ba,
      emissiveIntensity: 0.85,
      roughness: 0.3
    });

    // 1. TIERED ARCHITECTURAL CIVIC PLAZA PODIUM (fits cleanly inside inner ring road r=7.2)
    const plazaBase = new THREE.Mesh(new THREE.CylinderGeometry(4.85, 5.05, 0.28, 32), mats.concrete);
    plazaBase.position.y = 0.14;
    plazaBase.receiveShadow = true;
    plazaBase.castShadow = true;
    this.group.add(plazaBase);

    const plazaDeck = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.35, 0.32, 32), mats.darkCladding);
    plazaDeck.position.y = 0.42;
    plazaDeck.receiveShadow = true;
    plazaDeck.castShadow = true;
    this.group.add(plazaDeck);

    // Warm recessed LED perimeter ring outlining the civic plaza steps
    const baseLed = new THREE.Mesh(new THREE.TorusGeometry(4.84, 0.045, 6, 48), mats.ledWarm);
    baseLed.rotation.x = Math.PI / 2;
    baseLed.position.y = 0.29;
    this.group.add(baseLed);

    // 4 Grand Entry Staircases aligned with the 4 Diagonal Avenues (45°, 135°, 225°, 315°)
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      const stair = new THREE.Group();
      stair.rotation.y = -a;
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.2, 1.55), mats.concrete);
      s1.position.set(4.65, 0.12, 0);
      stair.add(s1);
      const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 1.35), mats.concrete);
      s2.position.set(4.2, 0.22, 0);
      stair.add(s2);
      this.group.add(stair);
    }

    // 4 Manicured Evergreen Civic Planter Beds + Glowing Bollards between the stairs
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2);
      const px = Math.cos(a) * 4.28;
      const pz = Math.sin(a) * 4.28;
      const planter = new THREE.Group();
      planter.position.set(px, 0.28, pz);
      planter.rotation.y = -a;

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 1.52), mats.concrete);
      box.position.y = 0.17;
      box.castShadow = true;
      planter.add(box);

      for (const bz of [-0.46, 0, 0.46]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), planterGreenMat);
        bush.scale.set(1.0, 0.85, 1.0);
        bush.position.set(0, 0.44, bz);
        planter.add(bush);
      }
      this.group.add(planter);
    }

    // 2. PANORAMIC GLASS-CURTAIN-WALL CIVIC ATRIUM (Ground Floor)
    const atriumGlass = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 2.95, 2.4, 24), this.coreMat);
    atriumGlass.position.y = 1.78;
    this.group.add(atriumGlass);

    // 12 Brushed-Steel Architectural Curtain-Wall Mullion Fins
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.52, 0.34), mats.iron);
      fin.position.set(Math.cos(a) * 2.96, 1.8, Math.sin(a) * 2.96);
      fin.rotation.y = -a;
      fin.castShadow = true;
      this.group.add(fin);
    }

    // Warm Cedar Architectural Soffit & Cantilevered Observation Mezzanine Deck
    const canopyRing = new THREE.Mesh(new THREE.CylinderGeometry(3.62, 3.52, 0.26, 28), mats.darkCladding);
    canopyRing.position.y = 3.1;
    canopyRing.castShadow = true;
    canopyRing.receiveShadow = true;
    this.group.add(canopyRing);

    const canopyLed = new THREE.Mesh(new THREE.TorusGeometry(3.54, 0.04, 6, 36), mats.ledWarm);
    canopyLed.rotation.x = Math.PI / 2;
    canopyLed.position.y = 2.96;
    this.group.add(canopyLed);

    // Tempered Glass Observation Balustrade around the Mezzanine Deck
    const glassBalustrade = new THREE.Mesh(
      new THREE.CylinderGeometry(3.52, 3.52, 0.56, 28, 1, true),
      glassRailMat
    );
    glassBalustrade.position.y = 3.52;
    this.group.add(glassBalustrade);

    const handrail = new THREE.Mesh(new THREE.TorusGeometry(3.52, 0.035, 6, 36), mats.iron);
    handrail.rotation.x = Math.PI / 2;
    handrail.position.y = 3.8;
    this.group.add(handrail);

    // 3. UPPER MODERN CITY HALL TOWER & THERMAL CORE SPIRE
    const upperTower = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 3.6, 8), mats.darkCladding);
    upperTower.position.y = 5.0;
    upperTower.castShadow = true;
    this.group.add(upperTower);

    // 4 Tall Vertical Architectural Glass Slots & Warm Cedar Pilasters on the Tower
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.1, 0.16), this.coreMat);
      slot.position.set(Math.cos(a) * 1.84, 5.0, Math.sin(a) * 1.84);
      slot.rotation.y = -a + Math.PI / 2;
      this.group.add(slot);

      const cedarRib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.45, 0.22), mats.timber);
      const ca = i * (Math.PI / 2);
      cedarRib.position.set(Math.cos(ca) * 1.92, 4.95, Math.sin(ca) * 1.92);
      cedarRib.rotation.y = -ca;
      this.group.add(cedarRib);
    }

    // 4 Illuminated Modern Civic Clock Faces facing all 4 cardinal directions!
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2);
      const clock = new THREE.Group();
      clock.position.set(Math.cos(a) * 1.86, 6.18, Math.sin(a) * 1.86);
      clock.rotation.y = -a + Math.PI / 2;

      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 16), mats.brass);
      bezel.rotation.x = Math.PI / 2;
      clock.add(bezel);

      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.12, 16), clockFaceMat);
      face.rotation.x = Math.PI / 2;
      clock.add(face);

      // Clock hands
      const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), mats.darkCladding);
      hHand.position.set(0, 0.08, 0.07);
      clock.add(hHand);
      const mHand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.04), mats.darkCladding);
      mHand.position.set(0.09, 0, 0.07);
      clock.add(mHand);

      this.group.add(clock);
    }

    // 4. ARCHITECTURAL SKY-CROWN, CYAN TELEMETRY RING & SUMMIT BEACON SPIRE
    const crownDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 1.85, 0.28, 16), mats.concrete);
    crownDeck.position.y = 6.94;
    crownDeck.castShadow = true;
    this.group.add(crownDeck);

    const diagRing = new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.055, 6, 32), mats.ledCyan);
    diagRing.rotation.x = Math.PI / 2;
    diagRing.position.y = 6.94;
    this.group.add(diagRing);

    const lanternDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.9, 12), this.coreMat);
    lanternDrum.position.y = 7.52;
    this.group.add(lanternDrum);

    const lanternCap = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.38, 0.48, 12), mats.iron);
    lanternCap.position.y = 8.2;
    lanternCap.castShadow = true;
    this.group.add(lanternCap);

    // Sleek Architectural Spire & Warm Summit Beacon
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 1.55, 8), mats.iron);
    spire.position.y = 9.15;
    spire.castShadow = true;
    this.group.add(spire);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), mats.ledWarm);
    beacon.position.y = 9.96;
    this.group.add(beacon);

    this.fireLight = new THREE.PointLight(0xff9b44, 48, 38, 1.55);
    this.fireLight.position.set(0, 3.6, 0);
    this.group.add(this.fireLight);

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(5.1, 5.45, 40),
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
  private readonly houseStyle: HouseStyle;
  private lastOccupants = 4;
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
    this.houseStyle = data.houseStyle ?? 'villa';
    this.exteriorSnapshot = { ...data.exterior };
    this.interiorSnapshot = { ...data.interior };
    this.lastOccupants = Math.max(4, data.occupants);

    const spec = HOUSE_STYLES[this.houseStyle];
    const y = getTerrainHeight(data.x, data.z);
    this.group.position.set(data.x, y, data.z);
    this.group.rotation.y = data.customRotY !== undefined ? data.customRotY : Math.atan2(-data.x, -data.z);
    this.group.scale.set(spec.scaleX, this.houseStyle === 'mansion' ? 1.08 : 1.0, spec.scaleZ);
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
    const rDarkClad = this.cloneRoofMat(m.darkCladding);
    const rSolar = this.cloneRoofMat(m.solarPanel);
    const rLedWarm = this.cloneRoofMat(m.ledWarm);
    const rWindow = this.cloneRoofMat(this.windowMat);

    const bodyW = 7.2;
    const bodyH = 2.4;
    const bodyD = 5.2;
    const wallT = 0.2;
    const floorY = 0.46;
    const wallY = floorY + bodyH / 2;

    // --- 1. ARCHITECTURAL CONCRETE PLINTH & LIGHT OAK INTERIOR FLOOR ---
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.36, floorY, bodyD + 0.36),
      m.concrete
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

    // --- 2. MODERN COMPOSITE & VERTICAL CEDAR EXTERIOR WALLS (styled uniquely per Cottage / Villa / Mansion!) ---
    const isCottage = this.houseStyle === 'cottage';
    const isMansion = this.houseStyle === 'mansion';
    const outerWallMat = isCottage
      ? m.timber
      : isMansion
        ? m.plasterWall
        : ext.walls >= 2
          ? m.darkCladding
          : m.concrete;
    if (isMansion) {
      // Luxury Mansion gleaming brass entrance columns & front roof trim!
      for (const mx of [-3.45, 3.45]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, bodyH + 0.22, 0.16), m.brass);
        col.position.set(mx, wallY + 0.04, bodyD / 2 + 0.14);
        this.shellGroup.add(col);
      }
      const mansionTrim = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.2, 0.1, 0.08), m.brass);
      mansionTrim.position.set(0, floorY + bodyH - 0.08, bodyD / 2 + 0.08);
      this.shellGroup.add(mansionTrim);
    } else if (isCottage) {
      // Studio Cottage cozy terracotta architectural fascia stripe!
      const cotTrim = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW + 0.16, 0.09, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xc26e46, roughness: 0.72 })
      );
      cotTrim.position.set(0, floorY + bodyH - 0.1, bodyD / 2 + 0.06);
      this.shellGroup.add(cotTrim);
    }
    const bathDoorX = 0.05;
    const bathDoorW = 0.88;
    const backLeftW = bodyW / 2 + bathDoorX - bathDoorW / 2;
    const backWallL = new THREE.Mesh(new THREE.BoxGeometry(backLeftW, bodyH, wallT), outerWallMat);
    backWallL.position.set(-bodyW / 2 + backLeftW / 2, wallY, -bodyD / 2 + wallT / 2);
    backWallL.castShadow = true;
    this.shellGroup.add(backWallL);

    const backRightW = bodyW / 2 - bathDoorX - bathDoorW / 2;
    const backWallR = new THREE.Mesh(new THREE.BoxGeometry(backRightW, bodyH, wallT), outerWallMat);
    backWallR.position.set(bodyW / 2 - backRightW / 2, wallY, -bodyD / 2 + wallT / 2);
    backWallR.castShadow = true;
    this.shellGroup.add(backWallR);

    const backLintel = new THREE.Mesh(new THREE.BoxGeometry(bathDoorW + 0.08, 0.56, wallT), outerWallMat);
    backLintel.position.set(bathDoorX, floorY + bodyH - 0.28, -bodyD / 2 + wallT / 2);
    this.shellGroup.add(backLintel);

    // --- 2b. ATTACHED EXTERIOR MODERN BATHROOM ANNEX (protruding cleanly from Back Wall: z = -2.60 .. -3.96!) ---
    const annexW = 1.92;
    const annexD = 1.24;
    const annexH = 2.18;
    const annexZ = -bodyD / 2 - annexD / 2;
    const annexPlinth = new THREE.Mesh(new THREE.BoxGeometry(annexW + 0.16, floorY, annexD + 0.16), m.concrete);
    annexPlinth.position.set(bathDoorX, floorY / 2, annexZ);
    annexPlinth.castShadow = true;
    this.shellGroup.add(annexPlinth);

    const tileMat = new THREE.MeshStandardMaterial({ color: 0xdce6ee, roughness: 0.32, metalness: 0.08 });
    const annexFloor = new THREE.Mesh(new THREE.BoxGeometry(annexW - 0.24, 0.05, annexD - 0.12), tileMat);
    annexFloor.position.set(bathDoorX, floorY + 0.025, annexZ + 0.04);
    this.shellGroup.add(annexFloor);

    const annexBack = new THREE.Mesh(new THREE.BoxGeometry(annexW, annexH, 0.16), outerWallMat);
    annexBack.position.set(bathDoorX, floorY + annexH / 2, -bodyD / 2 - annexD + 0.08);
    annexBack.castShadow = true;
    this.shellGroup.add(annexBack);
    for (const side of [-1, 1]) {
      const aSide = new THREE.Mesh(new THREE.BoxGeometry(0.16, annexH, annexD), outerWallMat);
      aSide.position.set(bathDoorX + side * (annexW / 2 - 0.08), floorY + annexH / 2, annexZ);
      aSide.castShadow = true;
      this.shellGroup.add(aSide);
      const aInner = new THREE.Mesh(new THREE.BoxGeometry(0.03, annexH - 0.1, annexD - 0.2), m.plasterWall);
      aInner.position.set(bathDoorX + side * (annexW / 2 - 0.175), floorY + annexH / 2, annexZ);
      this.shellGroup.add(aInner);
    }
    const aInnerBack = new THREE.Mesh(new THREE.BoxGeometry(annexW - 0.32, annexH - 0.1, 0.03), m.plasterWall);
    aInnerBack.position.set(bathDoorX, floorY + annexH / 2, -bodyD / 2 - annexD + 0.175);
    this.shellGroup.add(aInnerBack);

    // Small frosted exterior privacy window on rear bathroom annex wall
    const bathExtWin = createWindowUnit(0.68, 0.42, m.iron, this.windowMat);
    bathExtWin.position.set(bathDoorX, floorY + 1.56, -bodyD / 2 - annexD - 0.02);
    this.shellGroup.add(bathExtWin);

    // Removable Flat Roof Slab on Exterior Bathroom Annex (opens automatically when zoomed in!)
    const annexRoofSlab = new THREE.Mesh(new THREE.BoxGeometry(annexW + 0.26, 0.18, annexD + 0.26), rSlate);
    annexRoofSlab.position.set(bathDoorX, floorY + annexH + 0.09, annexZ);
    annexRoofSlab.castShadow = true;
    this.roofGroup.add(annexRoofSlab);
    const annexRoofSnow = new THREE.Mesh(new THREE.BoxGeometry(annexW + 0.14, 0.1, annexD + 0.14), rSnow);
    annexRoofSnow.position.set(bathDoorX, floorY + annexH + 0.21, annexZ);
    this.roofGroup.add(annexRoofSnow);

    // Interior Bathroom Door opening cleanly FROM INSIDE the house into the Exterior Bathroom Annex!
    const bathDoorMat = new THREE.MeshStandardMaterial({ color: 0xeaf2f8, roughness: 0.35 });
    const bathDoor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.78, 0.05), bathDoorMat);
    bathDoor.position.set(bathDoorX - 0.28, floorY + 0.9, -bodyD / 2 - 0.18);
    bathDoor.rotation.y = 0.65;
    this.shellGroup.add(bathDoor);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), outerWallMat);
    leftWall.position.set(-bodyW / 2 + wallT / 2, wallY, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    this.shellGroup.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, bodyD), outerWallMat);
    rightWall.position.set(bodyW / 2 - wallT / 2, wallY, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    this.shellGroup.add(rightWall);

    // Front wall split cleanly around doorway at x = +1.05 (leaving front-left spacious for the Carport!)
    const doorX = 1.05;
    const doorOpenW = 1.08;
    const frontLeftW = bodyW / 2 + doorX - doorOpenW / 2;
    const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(frontLeftW, bodyH, wallT), outerWallMat);
    frontLeft.position.set(-bodyW / 2 + frontLeftW / 2, wallY, bodyD / 2 - wallT / 2);
    frontLeft.castShadow = true;
    frontLeft.receiveShadow = true;
    this.shellGroup.add(frontLeft);

    const frontRightW = bodyW / 2 - doorX - doorOpenW / 2;
    const frontRight = new THREE.Mesh(new THREE.BoxGeometry(frontRightW, bodyH, wallT), outerWallMat);
    frontRight.position.set(bodyW / 2 - frontRightW / 2, wallY, bodyD / 2 - wallT / 2);
    frontRight.castShadow = true;
    frontRight.receiveShadow = true;
    this.shellGroup.add(frontRight);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorOpenW + 0.08, 0.46, wallT), outerWallMat);
    lintel.position.set(doorX, floorY + bodyH - 0.23, bodyD / 2 - wallT / 2);
    this.shellGroup.add(lintel);

    // Warm Nordic vertical cedar accent cladding on front & side architectural bays
    const cedarFrontLeft = new THREE.Mesh(new THREE.BoxGeometry(2.45, bodyH - 0.12, 0.05), m.timber);
    cedarFrontLeft.position.set(-1.68, wallY, bodyD / 2 + 0.025);
    this.shellGroup.add(cedarFrontLeft);

    const cedarFrontRight = new THREE.Mesh(new THREE.BoxGeometry(1.98, bodyH - 0.12, 0.05), m.timber);
    cedarFrontRight.position.set(2.02, wallY, bodyD / 2 + 0.025);
    this.shellGroup.add(cedarFrontRight);

    // Crisp bright architectural white plaster interior wall linings (back wall split around bathroom doorway!)
    const innerBackL = new THREE.Mesh(new THREE.BoxGeometry(backLeftW - wallT, bodyH - 0.08, 0.03), m.plasterWall);
    innerBackL.position.set(-bodyW / 2 + wallT + (backLeftW - wallT) / 2, wallY, -bodyD / 2 + wallT + 0.016);
    this.shellGroup.add(innerBackL);
    const innerBackR = new THREE.Mesh(new THREE.BoxGeometry(backRightW - wallT, bodyH - 0.08, 0.03), m.plasterWall);
    innerBackR.position.set(bodyW / 2 - wallT - (backRightW - wallT) / 2, wallY, -bodyD / 2 + wallT + 0.016);
    this.shellGroup.add(innerBackR);

    const innerLeft = new THREE.Mesh(new THREE.BoxGeometry(0.03, bodyH - 0.08, bodyD - wallT * 2), m.plasterWall);
    innerLeft.position.set(-bodyW / 2 + wallT + 0.016, wallY, 0);
    this.shellGroup.add(innerLeft);

    const innerRight = new THREE.Mesh(new THREE.BoxGeometry(0.03, bodyH - 0.08, bodyD - wallT * 2), m.plasterWall);
    innerRight.position.set(bodyW / 2 - wallT - 0.016, wallY, 0);
    this.shellGroup.add(innerRight);

    // Clean matte-charcoal architectural skirting / baseboard trim
    const trimBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - wallT * 2, 0.12, 0.045), m.darkTimber);
    trimBack.position.set(0, floorY + 0.08, -bodyD / 2 + wallT + 0.025);
    this.shellGroup.add(trimBack);

    const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, bodyD - wallT * 2), m.darkTimber);
    trimLeft.position.set(-bodyW / 2 + wallT + 0.025, floorY + 0.08, 0);
    this.shellGroup.add(trimLeft);

    const trimRight = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, bodyD - wallT * 2), m.darkTimber);
    trimRight.position.set(bodyW / 2 - wallT - 0.025, floorY + 0.08, 0);
    this.shellGroup.add(trimRight);

    // Sleek brushed-steel architectural corner columns + Lv.2/3 accents
    for (const cx of [-bodyW / 2, bodyW / 2]) {
      for (const cz of [-bodyD / 2, bodyD / 2]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, bodyH + 0.06, 0.22),
          m.iron
        );
        post.position.set(cx, wallY, cz);
        post.castShadow = true;
        this.shellGroup.add(post);

        if (ext.walls >= 3) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, bodyH + 0.04, 0.32), m.concrete);
          fin.position.set(cx * 1.01, wallY, cz * 1.01);
          fin.castShadow = true;
          this.shellGroup.add(fin);
        }
      }
    }

    if (ext.walls >= 2) {
      // Modern horizontal brushed-steel fascia band & warm exterior architectural LED wash strip
      const bandFront = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.12, 0.1, 0.08), m.iron);
      bandFront.position.set(0, floorY + bodyH - 0.08, bodyD / 2 + 0.04);
      this.shellGroup.add(bandFront);

      const ledFront = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.4, 0.045, 0.05), m.ledWarm);
      ledFront.position.set(0, floorY + bodyH - 0.16, bodyD / 2 + 0.06);
      this.shellGroup.add(ledFront);

      // Sleek vertical cedar rainscreen on side walls
      for (const side of [-1, 1]) {
        const sideClad = new THREE.Mesh(new THREE.BoxGeometry(0.06, bodyH - 0.25, bodyD - 0.7), m.timber);
        sideClad.position.set(side * (bodyW / 2 + 0.025), wallY, 0);
        this.shellGroup.add(sideClad);
      }
    }

    if (ext.walls >= 3) {
      // Architectural cantilevered concrete base plinth & brass vertical facade fins
      const dadoBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.16, 0.52, 0.12), m.concrete);
      dadoBack.position.set(0, floorY + 0.26, -bodyD / 2 - 0.04);
      this.shellGroup.add(dadoBack);

      for (const sx of [1.14, 2.92, -0.78, -2.68]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, bodyH - 0.22, 0.16), m.brass);
        fin.position.set(sx, wallY, bodyD / 2 + 0.08);
        this.shellGroup.add(fin);
      }
    }

    // Modern Architectural Entry Door (matte slate steel with vertical glass sidelight & brushed steel pull)
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.8, 0.24), m.iron);
    doorFrame.position.set(doorX, floorY + 0.9, bodyD / 2 - wallT / 2);
    this.shellGroup.add(doorFrame);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.68, 0.12), m.doorWood);
    doorPanel.position.set(doorX, floorY + 0.88, bodyD / 2 - wallT / 2 + 0.03);
    this.shellGroup.add(doorPanel);

    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.24, 0.14), this.windowMat);
    doorGlass.position.set(doorX - 0.2, floorY + 0.94, bodyD / 2 - wallT / 2 + 0.03);
    this.shellGroup.add(doorGlass);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.07), m.brass);
    handle.position.set(doorX + 0.28, floorY + 0.92, bodyD / 2 + 0.05);
    this.shellGroup.add(handle);

    // Panoramic Modern Thermal Windows (positioned clear of carport & rear bathroom annex!)
    const frontWin = createWindowUnit(1.22, 1.24, m.iron, this.windowMat);
    frontWin.position.set(2.58, 1.56, bodyD / 2 + 0.04);
    this.shellGroup.add(frontWin);

    const backWinL = createWindowUnit(1.28, 1.08, m.iron, this.windowMat);
    backWinL.position.set(-2.05, 1.58, -bodyD / 2 - 0.02);
    this.shellGroup.add(backWinL);

    const leftWin = createWindowUnit(1.45, 1.12, m.iron, this.windowMat);
    leftWin.rotation.y = -Math.PI / 2;
    leftWin.position.set(-bodyW / 2 - 0.03, 1.58, 0);
    this.shellGroup.add(leftWin);

    // --- 3. REALISTIC ARCHITECTURAL DRIVE-IN CARPORT (NOSE-OUT EV SUV) + CLEAN ENTRY PORCH ---
    const porchCenterX = doorX;
    const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.34, 0.96), m.concrete);
    porchDeck.position.set(porchCenterX, 0.2, bodyD / 2 + 0.48);
    porchDeck.castShadow = true;
    porchDeck.receiveShadow = true;
    this.shellGroup.add(porchDeck);

    const stepLed = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.04, 0.06), m.ledWarm);
    stepLed.position.set(porchCenterX, 0.16, bodyD / 2 + 0.97);
    this.shellGroup.add(stepLed);

    const step = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.15, 0.38), m.concrete);
    step.position.set(porchCenterX, 0.075, bodyD / 2 + 1.08);
    step.receiveShadow = true;
    this.shellGroup.add(step);

    for (const side of [-1, 1]) {
      const px = porchCenterX + side * 0.94;
      const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.15, 0.1), m.iron);
      pPost.position.set(px, 1.4, bodyD / 2 + 0.9);
      pPost.castShadow = true;
      this.shellGroup.add(pPost);
    }

    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.14, 1.1), m.darkCladding);
    awning.position.set(porchCenterX, 2.52, bodyD / 2 + 0.56);
    awning.castShadow = true;
    this.shellGroup.add(awning);

    const awningLed = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.035, 0.06), m.ledWarm);
    awningLed.position.set(porchCenterX, 2.44, bodyD / 2 + 1.04);
    this.shellGroup.add(awningLed);

    const awningSnow = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.08, 1.02), m.snowRoof);
    awningSnow.position.set(porchCenterX, 2.61, bodyD / 2 + 0.56);
    this.shellGroup.add(awningSnow);

    // REALISTIC ARCHITECTURAL DRIVE-IN CARPORT (x = -1.68, z = +2.60 .. +4.35, facing straight toward the road!)
    const cpX = -1.68;
    const cpLen = 1.92;
    const cpW = 2.02;
    const cpZ = bodyD / 2 + cpLen / 2;

    // Paved architectural concrete carport pad + seamless dark asphalt driveway connector joining the house road!
    const cpPad = new THREE.Mesh(new THREE.BoxGeometry(cpW + 0.18, 0.08, cpLen + 0.16), m.concrete);
    cpPad.position.set(cpX, 0.04, cpZ);
    cpPad.receiveShadow = true;
    this.shellGroup.add(cpPad);

    const driveAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.84, metalness: 0.08 });
    // Continuous asphalt apron sweeping directly from the carport mouth (x = -1.68) into the house road (x = 0)!
    const cpDriveApron = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.055, 1.36), driveAsphaltMat);
    cpDriveApron.position.set(-0.92, 0.032, bodyD / 2 + cpLen + 0.68);
    cpDriveApron.receiveShadow = true;
    this.shellGroup.add(cpDriveApron);
    // Clean concrete curbs edging the carport-to-road connector apron
    const cpCurbL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 1.4), m.concrete);
    cpCurbL.position.set(-2.72, 0.045, bodyD / 2 + cpLen + 0.68);
    this.shellGroup.add(cpCurbL);
    const cpCurbFront = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.075, 0.14), m.concrete);
    cpCurbFront.position.set(-1.74, 0.045, bodyD / 2 + cpLen + 1.38);
    this.shellGroup.add(cpCurbFront);

    // 4 Slim Architectural Steel Carport Columns + Side Frosted-Glass Windscreen
    for (const cpx of [-cpW / 2 + 0.08, cpW / 2 - 0.08]) {
      for (const cpz of [bodyD / 2 + 0.16, bodyD / 2 + cpLen - 0.1]) {
        const cpPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.16, 0.11), m.iron);
        cpPost.position.set(cpX + cpx, 1.12, cpz);
        cpPost.castShadow = true;
        this.shellGroup.add(cpPost);
      }
    }
    const windGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 1.75, cpLen - 0.34),
      new THREE.MeshStandardMaterial({ color: 0xbce6ff, transparent: true, opacity: 0.3, roughness: 0.12 })
    );
    windGlass.position.set(cpX - cpW / 2 + 0.08, 1.04, cpZ);
    this.shellGroup.add(windGlass);

    // Sculpted Steel-Framed Pergola Carport Roof with Warm Slatted Cedar Ceiling & Recessed LED Strips!
    const cpFrame = new THREE.Mesh(new THREE.BoxGeometry(cpW + 0.22, 0.14, cpLen + 0.18), m.darkCladding);
    cpFrame.position.set(cpX, 2.24, cpZ);
    cpFrame.castShadow = true;
    this.shellGroup.add(cpFrame);
    for (let si = 0; si < 6; si++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(cpW - 0.04, 0.05, 0.12), m.timber);
      slat.position.set(cpX, 2.15, bodyD / 2 + 0.22 + si * 0.29);
      this.shellGroup.add(slat);
    }
    const cpFrontLed = new THREE.Mesh(new THREE.BoxGeometry(cpW - 0.12, 0.04, 0.05), m.ledWarm);
    cpFrontLed.position.set(cpX, 2.18, bodyD / 2 + cpLen + 0.08);
    this.shellGroup.add(cpFrontLed);
    const cpSnow = new THREE.Mesh(new THREE.BoxGeometry(cpW + 0.12, 0.08, cpLen + 0.08), m.snowRoof);
    cpSnow.position.set(cpX, 2.34, cpZ);
    this.shellGroup.add(cpSnow);

    // Wall-mounted Home EV Charger with glowing cyan indicator on rear carport wall
    const evBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 0.12), m.darkCladding);
    evBox.position.set(cpX + 0.62, 1.18, bodyD / 2 + 0.06);
    this.shellGroup.add(evBox);
    const evLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.04), m.ledCyan);
    evLed.position.set(cpX + 0.62, 1.24, bodyD / 2 + 0.12);
    this.shellGroup.add(evLed);

    // SCULPTED MODERN FAMILY EV SUV PARKED NOSE-OUT FACING THE ROAD (+Z)!
    const carPalette = [0x2c4b6e, 0xd4dde6, 0x264a42, 0x7a2e2e, 0x353c48];
    const hashNum = this.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const carBodyMat = new THREE.MeshStandardMaterial({
      color: carPalette[hashNum % carPalette.length],
      roughness: 0.24,
      metalness: 0.62
    });
    const carGlassMat = new THREE.MeshStandardMaterial({ color: 0x162638, roughness: 0.12, metalness: 0.68 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0dae4, roughness: 0.22, metalness: 0.88 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xcc1a1a, emissiveIntensity: 1.4 });

    const car = new THREE.Group();
    car.position.set(cpX, 0.08, cpZ + 0.06);
    // Lower SUV body (length 1.66 along Z, width 0.92 along X)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 1.66), carBodyMat);
    chassis.position.y = 0.32;
    chassis.castShadow = true;
    car.add(chassis);
    // Tinted panoramic cabin greenhouse + roof
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.32, 0.96), carGlassMat);
    cabin.position.set(0, 0.63, -0.14);
    cabin.castShadow = true;
    car.add(cabin);
    const carRoof = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.055, 0.94), carBodyMat);
    carRoof.position.set(0, 0.8, -0.14);
    car.add(carRoof);
    // 4 sculpted tires with brushed-alloy rims
    for (const wx of [-0.46, 0.46]) {
      for (const wz of [-0.5, 0.5]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.2, wz);
        car.add(wheel);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.15, 8), rimMat);
        rim.rotation.z = Math.PI / 2;
        rim.position.set(wx, 0.2, wz);
        car.add(rim);
      }
    }
    // Glowing white LED headlights facing the street (+Z) & red tail light bar (-Z)!
    for (const hx of [-0.32, 0.32]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.04), m.ledWarm);
      hl.position.set(hx, 0.38, 0.835);
      car.add(hl);
    }
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.04), tailMat);
    tailBar.position.set(0, 0.4, -0.835);
    car.add(tailBar);
    this.shellGroup.add(car);

    if (ext.porch >= 2) {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.08, 6.2), m.concrete);
      apron.position.set(0, 0.03, 0.42);
      apron.receiveShadow = true;
      this.shellGroup.add(apron);
    }

    if (ext.porch >= 3) {
      for (const bx of [-3.42, 3.42]) {
        const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.16), m.iron);
        bollard.position.set(bx, 0.24, 3.42);
        bollard.castShadow = true;
        this.shellGroup.add(bollard);

        const bGlow = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, 0.17), m.ledWarm);
        bGlow.position.set(bx, 0.4, 3.42);
        this.shellGroup.add(bGlow);
      }
    }

    // --- 4. MODERN YARD, HEAT PUMP & ARCHITECTURAL LED BOLLARDS (ext.yard Lv.1 -> Lv.3) ---
    // Compact modern outdoor air-source heat pump unit neatly tucked on right side wall
    const hpUnit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.96), m.concrete);
    hpUnit.position.set(bodyW / 2 + 0.24, 0.46, 0.35);
    hpUnit.castShadow = true;
    this.shellGroup.add(hpUnit);

    const hpFan = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 12), m.darkCladding);
    hpFan.rotation.z = Math.PI / 2;
    hpFan.position.set(bodyW / 2 + 0.45, 0.48, 0.35);
    this.shellGroup.add(hpFan);

    const addModernBollardLamp = (lx: number, lz: number) => {
      const lampPost = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.35, 0.12), m.iron);
      pole.position.y = 1.18;
      pole.castShadow = true;
      lampPost.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.14), m.iron);
      arm.position.set(0.16, 2.34, 0);
      lampPost.add(arm);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.1), m.ledWarm);
      led.position.set(0.18, 2.29, 0);
      lampPost.add(led);
      lampPost.position.set(lx, 0, lz);
      this.shellGroup.add(lampPost);
    };

    if (ext.yard >= 2) {
      addModernBollardLamp(-3.32, bodyD / 2 + 0.65);

      const locker = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.88, 1.05), m.darkCladding);
      locker.position.set(-bodyW / 2 - 0.22, 0.46, 0.65);
      locker.castShadow = true;
      this.shellGroup.add(locker);
    }

    if (ext.yard >= 3) {
      addModernBollardLamp(3.32, bodyD / 2 + 0.65);
    }

    // --- 5. REMOVABLE MODERN ARCHITECTURAL MONOPITCH ROOF (ext.roof Lv.1 -> Lv.3) ---
    const roofW = bodyW + 0.86;
    const roofD = bodyD + 0.92;
    const monoSlope = -0.18; // High dramatic facade in front (+Z), sloping cleanly to back (-Z)

    // Clerestory triangular wedge walls filling the modern monopitch rise
    const wedgeH = 0.96;
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-bodyD / 2, 0);
    wedgeShape.lineTo(bodyD / 2, 0);
    wedgeShape.lineTo(bodyD / 2, wedgeH);
    wedgeShape.closePath();
    const wedgeGeom = new THREE.ExtrudeGeometry(wedgeShape, {
      depth: bodyW - 0.06,
      bevelEnabled: false
    });
    wedgeGeom.rotateY(Math.PI / 2);
    wedgeGeom.translate(-(bodyW - 0.06) / 2, floorY + bodyH, 0);
    const wedgeMesh = new THREE.Mesh(wedgeGeom, rDarkClad);
    wedgeMesh.castShadow = true;
    this.roofGroup.add(wedgeMesh);

    // High front architectural clerestory strip window!
    const clereWin = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 1.2, 0.36, 0.08), rWindow);
    clereWin.position.set(0, floorY + bodyH + 0.48, bodyD / 2 - 0.04);
    this.roofGroup.add(clereWin);

    // Sleek cantilevered standing-seam monopitch roof slab + snow layer
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.22, roofD), rSlate);
    roofSlab.position.set(0, floorY + bodyH + 0.56, 0.04);
    roofSlab.rotation.x = monoSlope;
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    this.roofGroup.add(roofSlab);

    // Warm cedar soffit panel underneath front overhang
    const frontSoffit = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.12, 0.04, 0.65), rTimber);
    frontSoffit.position.set(0, floorY + bodyH + 0.88, bodyD / 2 + 0.14);
    frontSoffit.rotation.x = monoSlope;
    this.roofGroup.add(frontSoffit);

    const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.14, 0.16, roofD - 0.14), rSnow);
    snowSlab.position.set(0, floorY + bodyH + 0.72, 0.04);
    snowSlab.rotation.x = monoSlope;
    snowSlab.receiveShadow = true;
    this.roofGroup.add(snowSlab);

    // Brushed steel fascia edge trim
    const frontFascia = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.06, 0.24, 0.08), rIron);
    frontFascia.position.set(0, floorY + bodyH + 1.04, roofD / 2 + 0.02);
    this.roofGroup.add(frontFascia);

    if (ext.roof >= 2) {
      // Rooftop Photovoltaic Solar Panel Array tilted cleanly with the monopitch roof!
      for (const sx of [-1.85, -0.25, 1.35]) {
        const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 1.85), rIron);
        panelFrame.position.set(sx, floorY + bodyH + 0.88, 0.12);
        panelFrame.rotation.x = monoSlope;
        panelFrame.castShadow = true;
        this.roofGroup.add(panelFrame);

        const solarCell = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.09, 1.75), rSolar);
        solarCell.position.set(sx, floorY + bodyH + 0.89, 0.12);
        solarCell.rotation.x = monoSlope;
        this.roofGroup.add(solarCell);
      }

      // Subtle architectural roof-edge warm LED accent line
      const roofLed = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.3, 0.045, 0.05), rLedWarm);
      roofLed.position.set(0, floorY + bodyH + 0.94, roofD / 2 + 0.05);
      this.roofGroup.add(roofLed);
    }

    if (ext.roof >= 3) {
      // Modern Glass Penthouse Skylight Monitor + Brushed Brass HRV Heat-Recovery Unit
      const skylightFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.54, 1.5), rDarkClad);
      skylightFrame.position.set(-0.35, floorY + bodyH + 1.18, 0.25);
      skylightFrame.castShadow = true;
      this.roofGroup.add(skylightFrame);

      const skylightGlass = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.36, 1.54), rWindow);
      skylightGlass.position.set(-0.35, floorY + bodyH + 1.2, 0.25);
      this.roofGroup.add(skylightGlass);

      const skylightCap = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.12, 1.66), rSnow);
      skylightCap.position.set(-0.35, floorY + bodyH + 1.48, 0.25);
      this.roofGroup.add(skylightCap);

      // Sleek stainless & brass HRV heat-recovery unit
      const hrv = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.52, 0.86), rIron);
      hrv.position.set(-2.15, floorY + bodyH + 1.05, -0.75);
      hrv.castShadow = true;
      this.roofGroup.add(hrv);

      const hrvRing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.16, 10), rBrass);
      hrvRing.position.set(-2.15, floorY + bodyH + 1.36, -0.75);
      this.roofGroup.add(hrvRing);
    }

    // --- 6. MODERN INSULATED STAINLESS FLUE CHIMNEY (ext.chimney Lv.1 -> Lv.3 — flush on exterior back wall, zero interior intrusion!) ---
    const chimX = 2.48;
    const chimZ = -bodyD / 2 - 0.28; // -2.88: cleanly mounted on the exterior back wall behind the fireplace
    if (ext.chimney === 1) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 2.25, 10), rIron);
      pipe.position.set(chimX, 4.1, -2.18);
      pipe.castShadow = true;
      this.roofGroup.add(pipe);

      const pipeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 10), rIron);
      pipeCap.position.set(chimX, 5.26, -2.18);
      this.roofGroup.add(pipeCap);
      this.chimneyLocalPos.set(chimX, 5.34, -2.18);
    } else if (ext.chimney === 2) {
      const lowerChase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.52, 0.52), m.concrete);
      lowerChase.position.set(chimX, 1.48, chimZ);
      lowerChase.castShadow = true;
      this.shellGroup.add(lowerChase);

      const upperChase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.25, 0.54), rDarkClad);
      upperChase.position.set(chimX, 3.82, chimZ);
      upperChase.castShadow = true;
      this.roofGroup.add(upperChase);

      const chimCrown = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.66), rIron);
      chimCrown.position.set(chimX, 5.0, chimZ);
      this.roofGroup.add(chimCrown);
      this.chimneyLocalPos.set(chimX, 5.14, chimZ);
    } else {
      const lowerChase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.55, 0.56), m.concrete);
      lowerChase.position.set(chimX, 1.5, chimZ);
      lowerChase.castShadow = true;
      this.shellGroup.add(lowerChase);

      const upperChase = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.15, 0.56), rDarkClad);
      upperChase.position.set(chimX, 3.76, chimZ);
      upperChase.castShadow = true;
      this.roofGroup.add(upperChase);

      const brassFlue = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.25, 12), rBrass);
      brassFlue.position.set(chimX, 5.38, chimZ);
      brassFlue.castShadow = true;
      this.roofGroup.add(brassFlue);

      const stackHood = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 12), rIron);
      stackHood.position.set(chimX, 6.08, chimZ);
      this.roofGroup.add(stackHood);
      this.chimneyLocalPos.set(chimX, 6.16, chimZ);
    }

    const tagDorm = (obj: THREE.Object3D) => {
      obj.traverse((child) => {
        child.userData = { pickType: 'dorm', dormId: this.id };
      });
    };
    tagDorm(this.shellGroup);
    tagDorm(this.roofGroup);
    void rDarkTimber;
    void rStone;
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
    const darkMetal = this.mats.darkTimber;
    const oakWood = this.mats.timber;
    const counterMat = new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.35 });
    const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x2e3742, roughness: 0.48 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7a57, roughness: 0.8 });
    const potMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.6 });

    // Helper: sleek potted indoor Nordic plant
    const addPlant = (px: number, pz: number, sc = 1) => {
      const p = new THREE.Group();
      p.position.set(px, floorY, pz);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * sc, 0.11 * sc, 0.24 * sc, 10), potMat);
      pot.position.y = 0.12 * sc;
      p.add(pot);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12 * sc, 7, 6), leafMat);
        leaf.scale.set(0.75, 1.35, 0.75);
        leaf.position.set(Math.cos(a) * 0.08 * sc, (0.34 + (i % 2) * 0.07) * sc, Math.sin(a) * 0.08 * sc);
        p.add(leaf);
      }
      g.add(p);
    };

    // Modern Entryway: sleek coat rack, woven entry mat, minimalist bench, & wall-mounted Smart Thermostat!
    const pegRail = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.05), oakWood);
    pegRail.position.set(1.18, floorY + 1.44, 2.05);
    g.add(pegRail);
    const coat = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.64, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x334e68, roughness: 0.82 })
    );
    coat.position.set(1.06, floorY + 1.08, 2.01);
    g.add(coat);

    // Wall-mounted Smart Home Climate & Energy Control Tablet beside doorway
    const thermoFrame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.03), darkMetal);
    thermoFrame.position.set(-0.46, floorY + 1.38, 2.06);
    g.add(thermoFrame);
    const thermoScreen = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.13, 0.035), this.mats.ledCyan);
    thermoScreen.position.set(-0.46, floorY + 1.38, 2.055);
    g.add(thermoScreen);

    // Flush-mounted Gallery-Grade Nordic Landscape Painting on expanded Back Wall (z = -2.38, right of bathroom door!)
    const artGroup = new THREE.Group();
    artGroup.position.set(1.52, floorY + 1.56, -2.38);
    const artFrame = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.68, 0.045), darkMetal);
    artGroup.add(artFrame);
    const artMatte = new THREE.Mesh(
      new THREE.BoxGeometry(0.94, 0.58, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.85 })
    );
    artGroup.add(artMatte);
    // Layered Nordic sunset & mountain art composition
    const skyArt = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.48, 0.054),
      new THREE.MeshStandardMaterial({ color: 0x2c4863, roughness: 0.78 })
    );
    artGroup.add(skyArt);
    const sunArt = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 16),
      new THREE.MeshStandardMaterial({ color: 0xe8a052, emissive: 0x8a4c14, emissiveIntensity: 0.25, roughness: 0.6 })
    );
    sunArt.position.set(-0.18, 0.08, 0.03);
    artGroup.add(sunArt);
    const mtn1Shape = new THREE.Shape();
    mtn1Shape.moveTo(-0.24, -0.22);
    mtn1Shape.lineTo(0.08, 0.08);
    mtn1Shape.lineTo(0.36, -0.22);
    mtn1Shape.closePath();
    const mtn1 = new THREE.Mesh(
      new THREE.ShapeGeometry(mtn1Shape),
      new THREE.MeshStandardMaterial({ color: 0x45657d, roughness: 0.85 })
    );
    mtn1.position.set(0.06, 0, 0.029);
    artGroup.add(mtn1);
    const mtn2Shape = new THREE.Shape();
    mtn2Shape.moveTo(-0.34, -0.22);
    mtn2Shape.lineTo(-0.1, 0.01);
    mtn2Shape.lineTo(0.14, -0.22);
    mtn2Shape.closePath();
    const mtn2 = new THREE.Mesh(
      new THREE.ShapeGeometry(mtn2Shape),
      new THREE.MeshStandardMaterial({ color: 0xc26e46, roughness: 0.82 })
    );
    mtn2.position.set(0, 0, 0.031);
    artGroup.add(mtn2);
    // Warm subtle gallery picture light bar above painting
    const picLight = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.08), this.mats.brass);
    picLight.position.set(0, 0.38, 0.04);
    artGroup.add(picLight);
    g.add(artGroup);

    // Subtle Designer Sage-Slate Accent Wall Panel behind the Fireplace/Dining Back-Right Wall!
    const accentWall = new THREE.Mesh(
      new THREE.BoxGeometry(2.38, 2.26, 0.025),
      new THREE.MeshStandardMaterial({ color: 0xd6dfe4, roughness: 0.82 })
    );
    accentWall.position.set(2.18, floorY + 1.15, -2.385);
    g.add(accentWall);

    // Entry mat & sleek indoor potted plant beside shifted doorway (doorX = +1.05, z = +2.35)
    const doormat = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.02, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x454e59, roughness: 0.96 })
    );
    doormat.position.set(1.05, floorY + 0.012, 2.08);
    g.add(doormat);
    addPlant(0.18, 2.08, 0.95);

    // --- ATTACHED EXTERIOR MODERN BATHROOM FIXTURES (inside rear annex: x = 0.05, z = -3.28, door opens from inside!) ---
    const bathGroup = new THREE.Group();
    bathGroup.position.set(0.05, floorY, -3.28);
    const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fb, roughness: 0.22 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd0dae4, roughness: 0.2, metalness: 0.9 });
    const showerGlassMat = new THREE.MeshStandardMaterial({
      color: 0xbce6ff,
      transparent: true,
      opacity: 0.38,
      roughness: 0.1
    });

    // Glass Walk-In Rain Shower (left side of exterior bathroom annex)
    const showerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.65, 0.72), showerGlassMat);
    showerGlass.position.set(-0.2, 0.84, -0.18);
    bathGroup.add(showerGlass);
    const showerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), chromeMat);
    showerPipe.position.set(-0.76, 0.95, -0.26);
    bathGroup.add(showerPipe);
    const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10), chromeMat);
    showerHead.position.set(-0.56, 1.68, -0.26);
    bathGroup.add(showerHead);

    // Modern Porcelain Toilet (center-back)
    const toiletTank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.56, 0.18), porcelainMat);
    toiletTank.position.set(0.12, 0.42, -0.44);
    bathGroup.add(toiletTank);
    const toiletBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.34, 10), porcelainMat);
    toiletBowl.position.set(0.12, 0.18, -0.22);
    bathGroup.add(toiletBowl);

    // Floating Oak Bathroom Vanity + Ceramic Basin + Illuminated Backlit Mirror + Chrome Towel Rack (right wall)
    const vanity = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.68), oakWood);
    vanity.position.set(0.58, 0.52, -0.06);
    bathGroup.add(vanity);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.09, 10), porcelainMat);
    basin.position.set(0.58, 0.76, -0.06);
    bathGroup.add(basin);
    const mirrorLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.54, 0.52), this.mats.ledWarm);
    mirrorLed.position.set(0.76, 1.24, -0.06);
    bathGroup.add(mirrorLed);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 0.44), chromeMat);
    mirror.position.set(0.75, 1.24, -0.06);
    bathGroup.add(mirror);
    g.add(bathGroup);

    // --- L-SHAPED DESIGNER MODERN HOME KITCHEN (Front-Right corner: x = 1.9 .. 3.36, z = 0.75 .. 2.36) ---
    const kitchenBase = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.8, 0.62), cabinetMat);
    kitchenBase.position.set(2.54, floorY + 0.4, 2.08);
    kitchenBase.castShadow = true;
    g.add(kitchenBase);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.66), counterMat);
    counterTop.position.set(2.54, floorY + 0.83, 2.08);
    g.add(counterTop);

    // L-Return Counter along the Right Wall (z = 1.15 .. 1.85)
    const kReturnBase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.8, 0.92), cabinetMat);
    kReturnBase.position.set(3.08, floorY + 0.4, 1.38);
    g.add(kReturnBase);
    const kReturnTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.96), counterMat);
    kReturnTop.position.set(3.08, floorY + 0.83, 1.38);
    g.add(kReturnTop);

    // 4-Burner Glass Induction Cooktop + Glowing Burners + Simmering Pot + Frying Pan + Stainless Range Hood!
    const cooktop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.02, 0.44), darkMetal);
    cooktop.position.set(2.14, floorY + 0.87, 2.08);
    g.add(cooktop);
    const burnerGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 10), this.mats.ledWarm);
    burnerGlow.position.set(2.02, floorY + 0.875, 2.04);
    g.add(burnerGlow);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.14, 10), chromeMat);
    pot.position.set(2.02, floorY + 0.95, 2.04);
    g.add(pot);
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.04, 10), darkMetal);
    pan.position.set(2.26, floorY + 0.9, 2.12);
    g.add(pan);
    const rangeHood = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.22, 0.46), chromeMat);
    rangeHood.position.set(2.14, floorY + 1.66, 2.12);
    g.add(rangeHood);

    // Undermount Brushed-Steel Sink & Gooseneck Chrome Faucet on L-Return Counter
    const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.44), this.mats.iron);
    sinkBasin.position.set(3.06, floorY + 0.87, 1.42);
    g.add(sinkBasin);
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 6), chromeMat);
    faucet.position.set(3.26, floorY + 0.98, 1.42);
    g.add(faucet);

    // Tall French-Door Stainless Refrigerator tucked cleanly beside the L-Return Counter (z = 0.62)
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.72, 0.66), chromeMat);
    fridge.position.set(3.08, floorY + 0.86, 0.56);
    fridge.castShadow = true;
    g.add(fridge);
    const fridgeScreen = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.16), this.mats.ledCyan);
    fridgeScreen.position.set(2.77, floorY + 1.2, 0.56);
    g.add(fridgeScreen);

    // Floating Upper Oak Cabinets + Warm Under-Cabinet LED Strip!
    const upperCab = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.34), oakWood);
    upperCab.position.set(2.94, floorY + 1.68, 2.22);
    g.add(upperCab);
    const underLed = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.025, 0.04), this.mats.ledWarm);
    underLed.position.set(2.94, floorY + 1.45, 2.14);
    g.add(underLed);

    if (level >= 2) {
      // Compact espresso machine on kitchen counter
      const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.24), darkMetal);
      espresso.position.set(2.94, floorY + 1.0, 2.1);
      g.add(espresso);
      const espressoLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.02), this.mats.ledCyan);
      espressoLed.position.set(2.94, floorY + 1.08, 1.97);
      g.add(espressoLed);

      // Floating oak display shelf with books flush on expanded Back Wall (z = -2.35)
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.055, 0.26), oakWood);
      shelf.position.set(-2.2, floorY + 1.68, -2.34);
      g.add(shelf);
      const bookColors = [0x3b5b70, 0xc27a48, 0x416b56, 0xd4c6b0];
      for (let b = 0; b < 4; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.22, 0.18),
          new THREE.MeshStandardMaterial({ color: bookColors[b], roughness: 0.82 })
        );
        book.position.set(-2.62 + b * 0.14, floorY + 1.82, -2.34);
        g.add(book);
      }
      addPlant(3.12, -0.25, 1.05);
    }

    if (level >= 3) {
      // Wall-mounted Ultra-Slim Smart Display flush on expanded Right Wall (x = 3.36, clear of Fridge!)
      const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 1.18), darkMetal);
      tvFrame.position.set(3.36, floorY + 1.44, -0.42);
      g.add(tvFrame);
      const tvScreen = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.64, 1.08),
        new THREE.MeshStandardMaterial({
          color: 0x162433,
          emissive: 0x224c6b,
          emissiveIntensity: 0.75,
          roughness: 0.18
        })
      );
      tvScreen.position.set(3.35, floorY + 1.44, -0.42);
      g.add(tvScreen);

      // Vertical Nordic Cedar Acoustic Slat Accent Wall flush on expanded Left Wall (x = -3.36)
      const slatBack = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.88, 4.4), oakWood);
      slatBack.position.set(-3.36, floorY + 0.96, 0);
      g.add(slatBack);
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
   * Builds TWO Modern Scandinavian Platform Double-Bed Bays along the Left Sleeping Wing!
   * - Lv.1: 2 Modern Oak Platform Double Beds with upholstered headboards & LED reading strips (4 bed spots)
   * - Lv.2: Designer Upholstered Double Beds + Sleek Steel Loft Bunk on Bay A + Floating Nightstand (6 bed spots)
   * - Lv.3: Dual Architectural Steel-and-Oak Loft Suites with brass trim & plush designer throws (8+ bed spots)
   */
  private buildBeds(level: InteriorLevel, floorY: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(0, floorY, 0);

    const matteSteel = this.mats.darkTimber;
    const oakWood = this.mats.timber;
    const crispLinen = new THREE.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.88 });
    const upholsteredMat = new THREE.MeshStandardMaterial({ color: 0x3b4552, roughness: 0.9 });
    const sageThrow = new THREE.MeshStandardMaterial({ color: 0x4b7466, roughness: 0.9 });
    const terracottaThrow = new THREE.MeshStandardMaterial({ color: 0xb86443, roughness: 0.88 });
    const slateBlueThrow = new THREE.MeshStandardMaterial({ color: 0x385873, roughness: 0.88 });
    const camelThrow = new THREE.MeshStandardMaterial({ color: 0xc99c68, roughness: 0.9 });

    const addDoubleBedBay = (
      centerZ: number,
      hasUpperBunk: boolean,
      lowerThrow: THREE.Material,
      upperThrow: THREE.Material
    ) => {
      const bay = new THREE.Group();
      bay.position.set(-2.46, 0, centerZ);
      const bedLenX = 1.66;
      const bedWidZ = 1.62;

      if (level === 1) {
        // Lv.1 — Sleek Low-Profile Nordic Oak Platform Double Bed
        const platform = new THREE.Mesh(new THREE.BoxGeometry(bedLenX, 0.2, bedWidZ), oakWood);
        platform.position.y = 0.16;
        platform.castShadow = true;
        bay.add(platform);

        // Upholstered matte-slate headboard + subtle warm LED cove strip
        const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, bedWidZ + 0.06), upholsteredMat);
        headboard.position.set(-bedLenX / 2 + 0.04, 0.42, 0);
        bay.add(headboard);

        const hbLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, bedWidZ - 0.18), this.mats.ledWarm);
        hbLed.position.set(-bedLenX / 2 + 0.1, 0.72, 0);
        bay.add(hbLed);

        const mattress = new THREE.Mesh(
          new THREE.BoxGeometry(bedLenX - 0.14, 0.18, bedWidZ - 0.12),
          crispLinen
        );
        mattress.position.y = 0.34;
        bay.add(mattress);

        const throwBlanket = new THREE.Mesh(
          new THREE.BoxGeometry(bedLenX * 0.52, 0.07, bedWidZ - 0.06),
          lowerThrow
        );
        throwBlanket.position.set(0.32, 0.44, 0);
        bay.add(throwBlanket);

        for (const pz of [-0.36, 0.36]) {
          const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.56), crispLinen);
          pil.position.set(-0.54, 0.46, pz);
          bay.add(pil);
        }
      } else {
        // Lv.2 / Lv.3 — Architectural Steel-and-Oak Loft Suite
        const postHeight = hasUpperBunk ? 1.68 : 0.82;
        for (const bx of [-bedLenX / 2, bedLenX / 2]) {
          for (const bz of [-bedWidZ / 2, bedWidZ / 2]) {
            const h = hasUpperBunk ? postHeight : bx < 0 ? 0.84 : 0.42;
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, h, 0.065), matteSteel);
            post.position.set(bx, h / 2, bz);
            post.castShadow = true;
            bay.add(post);
          }
        }

        const tiers = hasUpperBunk ? [0.24, 1.08] : [0.24];
        tiers.forEach((by, tIdx) => {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(bedLenX, 0.13, bedWidZ), oakWood);
          frame.position.y = by;
          frame.castShadow = true;
          bay.add(frame);

          const mat = new THREE.Mesh(
            new THREE.BoxGeometry(bedLenX - 0.12, 0.18, bedWidZ - 0.1),
            crispLinen
          );
          mat.position.y = by + 0.14;
          bay.add(mat);

          const duvet = new THREE.Mesh(
            new THREE.BoxGeometry(bedLenX * 0.62, 0.12, bedWidZ - 0.06),
            tIdx === 0 ? lowerThrow : upperThrow
          );
          duvet.position.set(0.24, by + 0.22, 0);
          bay.add(duvet);

          const accentRunner = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.06, bedWidZ - 0.04),
            camelThrow
          );
          accentRunner.position.set(0.56, by + 0.29, 0);
          bay.add(accentRunner);

          for (const pz of [-0.36, 0.36]) {
            const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.56), crispLinen);
            pil.position.set(-0.54, by + 0.26, pz);
            bay.add(pil);
          }

          // Subtle recessed reading light bar on headboard
          const readLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, bedWidZ - 0.26), this.mats.ledWarm);
          readLed.position.set(-bedLenX / 2 + 0.1, by + 0.52, 0);
          bay.add(readLed);
        });

        // Tufted upholstered headboard panel
        const hb = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, hasUpperBunk ? 1.54 : 0.74, bedWidZ),
          upholsteredMat
        );
        hb.position.set(-bedLenX / 2 + 0.03, hasUpperBunk ? 0.84 : 0.46, 0);
        bay.add(hb);

        // Sleek brushed-brass & matte-black minimalist loft ladder
        if (hasUpperBunk) {
          for (const lz of [-0.22, 0.22]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.32, 0.04), matteSteel);
            rail.position.set(bedLenX / 2 + 0.05, 0.68, lz);
            bay.add(rail);
          }
          for (const ly of [0.3, 0.58, 0.86, 1.12]) {
            const rung = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.46), this.mats.brass);
            rung.position.set(bedLenX / 2 + 0.05, ly, 0);
            bay.add(rung);
          }
        }
      }

      g.add(bay);
    };

    // Double Bed Bay A (Back-Left, z = -1.12) & Double Bed Bay B (Front-Left, z = +1.08)
    addDoubleBedBay(-1.12, level >= 2, terracottaThrow, slateBlueThrow);
    addDoubleBedBay(1.08, level >= 3, sageThrow, terracottaThrow);

    // Floating Oak Bedside Nightstand + Glowing Minimalist Sconce between the two double beds!
    if (level >= 2) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.44), oakWood);
      stand.position.set(-3.02, 0.34, -0.02);
      stand.castShadow = true;
      g.add(stand);

      const miniLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.18, 10), this.mats.ledWarm);
      miniLamp.position.set(-3.02, 0.6, -0.02);
      g.add(miniLamp);
    }

    return g;
  }

  private buildStove(level: InteriorLevel, floorY: number): THREE.Group {
    const g = new THREE.Group();
    // Flush against the expanded back wall (z = -2.40), facing straight +Z toward the dining room!
    g.position.set(2.48, floorY, -2.02);

    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xffa842,
      emissive: 0xff5a12,
      emissiveIntensity: 2.3 + level * 0.7
    });

    if (level === 1) {
      // Lv.1 — Sleek Matte-Black Scandinavian Cylindrical Wood Stove
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.05, 16), this.mats.concrete);
      pad.position.y = 0.025;
      g.add(pad);

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.92, 16), this.mats.darkCladding);
      drum.position.y = 0.51;
      drum.castShadow = true;
      g.add(drum);

      const glassFire = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.1), emberMat);
      glassFire.position.set(0, 0.56, 0.24);
      g.add(glassFire);

      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.25, 10), this.mats.iron);
      pipe.position.y = 1.56;
      g.add(pipe);
    } else if (level === 2) {
      // Lv.2 — Built-in Architectural Concrete Fireplace Tower + Kettle Niche + Birch Log Alcove
      const hearthPad = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 1.06), this.mats.concrete);
      hearthPad.position.y = 0.04;
      g.add(hearthPad);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.08, 0.68), this.mats.darkCladding);
      body.position.y = 0.6;
      body.castShadow = true;
      g.add(body);

      const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.08), emberMat);
      firebox.position.set(0, 0.54, 0.33);
      g.add(firebox);

      // Stainless-steel kettle simmering on warming shelf
      const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), this.mats.brass);
      kettle.scale.set(1, 0.8, 1);
      kettle.position.set(-0.22, 1.24, 0.06);
      g.add(kettle);

      const steamMat = new THREE.MeshBasicMaterial({
        color: 0xf4f8fc,
        transparent: true,
        opacity: 0.45,
        depthWrite: false
      });
      for (let s = 0; s < 3; s++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.05 + s * 0.014, 6, 6), steamMat.clone());
        puff.position.set(-0.22, 1.4 + s * 0.15, 0.06);
        g.add(puff);
        this.kettleSteamSprites.push(puff);
      }

      const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 10), this.mats.iron);
      flue.position.set(0.18, 1.62, -0.08);
      g.add(flue);

      // Vertical stacked white-birch log niche beside fireplace
      const niche = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.42), this.mats.concrete);
      niche.position.set(-0.66, 0.42, -0.02);
      g.add(niche);
    } else {
      // Lv.3 — Designer Panoramic Glass-Front Hearth + Floating Concrete Mantel + Dancing Flames
      const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.12, 1.08), this.mats.concrete);
      hearth.position.y = 0.06;
      g.add(hearth);

      const surroundL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.96, 0.66), this.mats.darkCladding);
      surroundL.position.set(-0.5, 0.58, -0.06);
      g.add(surroundL);

      const surroundR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.96, 0.66), this.mats.darkCladding);
      surroundR.position.set(0.5, 0.58, -0.06);
      g.add(surroundR);

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.96, 0.2), this.mats.darkCladding);
      backWall.position.set(0, 0.58, -0.3);
      g.add(backWall);

      // Floating Architectural Oak Mantel Shelf
      const mantel = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 0.78), this.mats.timber);
      mantel.position.set(0, 1.12, -0.04);
      g.add(mantel);

      // Sleek recessed matte-concrete upper chimney breast (kept slim so the glowing hearth stays 100% visible!)
      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.82, 0.42), this.mats.concrete);
      hood.position.set(0, 1.56, -0.18);
      g.add(hood);

      const fireBed = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.36), emberMat);
      fireBed.position.set(0, 0.24, 0.06);
      g.add(fireBed);

      const flameGold = new THREE.MeshStandardMaterial({
        color: 0xffe28a,
        emissive: 0xff9426,
        emissiveIntensity: 3.4
      });
      for (const [fx, fz, fh] of [
        [-0.2, 0.08, 0.34],
        [0.0, 0.06, 0.46],
        [0.2, 0.08, 0.32]
      ] as const) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.085, fh, 6), flameGold);
        fl.position.set(fx, 0.36 + fh * 0.35, fz);
        g.add(fl);
        this.fireplaceFlames.push(fl);
      }

      // Minimalist brass sculpture & digital clock on mantel
      const clock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), this.mats.brass);
      clock.position.set(0, 1.25, 0.16);
      g.add(clock);

      // Sleek white designer vertical hydronic fin radiator flush along back wall
      for (let r = 0; r < 5; r++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.07), this.mats.plasterWall);
        fin.position.set(-1.18 + r * 0.12, 0.42, -0.34);
        g.add(fin);
      }
    }

    return g;
  }

  /**
   * Builds a Modern Family Dining Table dynamically sized to the number of residents in this home (4 -> 6 -> 8 chairs!)
   */
  private buildTable(level: InteriorLevel, floorY: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(0.92, floorY, 0.42);

    const oak = this.mats.timber;
    const blackSteel = this.mats.darkTimber;
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf0ece4, roughness: 0.32 });
    const stewMat = new THREE.MeshStandardMaterial({ color: 0xc26434, roughness: 0.5 });
    const chairMat = new THREE.MeshStandardMaterial({
      color: level === 3 ? 0xb86443 : 0x3b4958,
      roughness: 0.8
    });

    const seatTarget = Math.max(4, Math.min(8, this.lastOccupants));
    const tableW = seatTarget <= 4 ? 1.32 : seatTarget <= 6 ? 1.68 : 2.02;
    const tableD = 0.84;

    // Sleek Scandinavian Oak Family Dining Table
    const top = new THREE.Mesh(new THREE.BoxGeometry(tableW, 0.08, tableD), oak);
    top.position.y = 0.64;
    top.castShadow = true;
    g.add(top);

    if (level >= 2) {
      const runner = new THREE.Mesh(
        new THREE.BoxGeometry(tableW + 0.02, 0.014, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x3a4856, roughness: 0.9 })
      );
      runner.position.y = 0.69;
      g.add(runner);
    }

    // Architectural steel trestle legs
    for (const lx of [-tableW / 2 + 0.18, tableW / 2 - 0.18]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, tableD - 0.2), blackSteel);
      leg.position.set(lx, 0.31, 0);
      g.add(leg);
    }

    // Arrange chairs dynamically around the table (4, 6, or 8 seats!) + individual plates & bowls!
    const perSide = Math.ceil(seatTarget / 2);
    const addChairAndPlace = (cx: number, cz: number, ry: number, plateZ: number) => {
      const ch = new THREE.Group();
      ch.position.set(cx, 0, cz);
      ch.rotation.y = ry;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.13, 0.36, 8), blackSteel);
      base.position.y = 0.18;
      ch.add(base);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.32), chairMat);
      seat.position.y = 0.38;
      ch.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.05), chairMat);
      back.position.set(0, 0.56, -0.14);
      ch.add(back);
      g.add(ch);

      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.024, 10), ceramicMat);
      plate.position.set(cx, 0.7, plateZ);
      g.add(plate);
      if (level >= 2) {
        const meal = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 8), stewMat);
        meal.position.set(cx, 0.72, plateZ);
        g.add(meal);
      }
    };

    for (let i = 0; i < perSide; i++) {
      const x = perSide === 1 ? 0 : -tableW * 0.36 + (i / (perSide - 1)) * (tableW * 0.72);
      addChairAndPlace(x, -tableD / 2 - 0.26, 0, -tableD * 0.28);
      if (i * 2 + 1 < seatTarget) {
        addChairAndPlace(x, tableD / 2 + 0.26, Math.PI, tableD * 0.28);
      }
    }

    // Centerpiece serving carafe
    const carafe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.2, 10), this.mats.brass);
    carafe.position.set(0, 0.78, 0);
    g.add(carafe);

    return g;
  }

  private buildLamp(
    level: InteriorLevel,
    tableLevel: InteriorLevel,
    floorY: number
  ): THREE.Group {
    const g = new THREE.Group();
    const tableTopY = floorY + (tableLevel === 1 ? 0.59 : tableLevel === 2 ? 0.66 : 0.71);

    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xfff3cc,
      emissive: 0xffb347,
      emissiveIntensity: 2.3 + level * 0.85
    });

    if (level === 1) {
      // Lv.1 — Minimalist Cordless Matte-Black LED Lantern
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12), this.mats.darkTimber);
      base.position.set(1.26, tableTopY + 0.02, 0.4);
      g.add(base);

      const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 12), flameMat);
      diffuser.position.set(1.26, tableTopY + 0.12, 0.4);
      g.add(diffuser);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), this.mats.darkTimber);
      cap.position.set(1.26, tableTopY + 0.21, 0.4);
      g.add(cap);
    } else if (level === 2) {
      // Lv.2 — Designer Nordic Brass Mushroom Dome Lamp
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.09, 0.24, 12), this.mats.brass);
      stem.position.set(1.22, tableTopY + 0.12, 0.38);
      g.add(stem);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), flameMat);
      bulb.position.set(1.22, tableTopY + 0.24, 0.38);
      g.add(bulb);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        this.mats.brass
      );
      dome.position.set(1.22, tableTopY + 0.26, 0.38);
      g.add(dome);
    } else {
      // Lv.3 — Designer Dome Table Lamp + Modern Matte-Black Arched Floor Lamp
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.09, 0.24, 12), this.mats.brass);
      stem.position.set(1.16, tableTopY + 0.12, 0.38);
      g.add(stem);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), flameMat);
      bulb.position.set(1.16, tableTopY + 0.24, 0.38);
      g.add(bulb);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        this.mats.brass
      );
      dome.position.set(1.16, tableTopY + 0.26, 0.38);
      g.add(dome);

      // Sleek Modern Matte-Black Arched Floor Lamp between the Sleeping Wing & Hearth
      const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 14), this.mats.darkTimber);
      fBase.position.set(-0.78, floorY + 0.02, -1.72);
      g.add(fBase);

      const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.66, 10), this.mats.darkTimber);
      fPole.position.set(-0.78, floorY + 0.85, -1.72);
      g.add(fPole);

      const fArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.03), this.mats.darkTimber);
      fArm.position.set(-0.58, floorY + 1.66, -1.72);
      g.add(fArm);

      const fShade = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), flameMat);
      fShade.position.set(-0.4, floorY + 1.56, -1.72);
      g.add(fShade);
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

    // 2. Rebuild interior if any furniture level OR occupant count changed (scales home dining table to resident size!)
    let interiorChanged = false;
    const targetOcc = Math.max(4, data.occupants);
    if (targetOcc !== this.lastOccupants) {
      this.lastOccupants = targetOcc;
      interiorChanged = true;
    }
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
