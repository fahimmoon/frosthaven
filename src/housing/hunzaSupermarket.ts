import * as THREE from 'three';
import { WorldGrid } from '../world/WorldGrid';
import { evalCubicBezier, evalCubicBezierTangent, ROAD_SPECS, RoadNetwork } from '../roads/RoadNetwork';
import { computeNightFactor } from './hunzaHousing';
import { buildNavGrid, HingedDoor, HouseNavGrid, SolidBox2D, updateHingedDoors } from './navAndDoors';

export interface SupermarketMetadata {
  entranceWorldPos: THREE.Vector3;
  doorOutsidePos: THREE.Vector3;
  doorInsidePos: THREE.Vector3;
  roadAttachPos: THREE.Vector3;
  cashierSlot: THREE.Vector3; // Primary cashier slot (backward compatible with hunzaNPC)
  cashierSlots: THREE.Vector3[];
  checkoutQueueSlots: THREE.Vector3[];
  aisleSlots: THREE.Vector3[];
  produceSlot: THREE.Vector3;
  bakerySlot: THREE.Vector3;
  fridgeSlot: THREE.Vector3;
  stockroomSlot: THREE.Vector3;
  parkingSlots: THREE.Vector3[];
  nearestRoadSegmentId: number | null;
}

export interface HunzaSupermarketInstance {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  workers: number[];
  activeShopperIds: Set<number>;
  solidBoxes: SolidBox2D[];
  navGrid: HouseNavGrid;
  doors: HingedDoor[];
  root: THREE.Group;
  foundationGroup: THREE.Group;
  yardGroup: THREE.Group;
  interiorGroup: THREE.Group;
  backWallsGroup: THREE.Group;
  frontWallsGroup: THREE.Group;
  roofGroup: THREE.Group;
  roofFadeMaterials: THREE.MeshStandardMaterial[];
  baseRoofY: number;
  cutawayFactor: number;
  cutawayOpen: boolean;
  meta: SupermarketMetadata;
}

export interface SupermarketPlacementCheck {
  valid: boolean;
  reason: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  segmentId: number | null;
}

const U_BOX = new THREE.BoxGeometry(1, 1, 1);
const U_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const U_CONE4 = new THREE.ConeGeometry(1, 1, 4);
const U_SPH = new THREE.SphereGeometry(0.5, 8, 6);
const U_PLANE = new THREE.PlaneGeometry(1, 1);

function makeTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, rx = 1, ry = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (rx > 1 || ry > 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  return t;
}

function bx(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = false): THREE.Mesh {
  const m = new THREE.Mesh(U_BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function cyl(parent: THREE.Object3D, r: number, h: number, x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(U_CYL, mat);
  m.scale.set(r * 2, h, r * 2);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Builds a solid 3D sloped apron/ramp from exact plot edge (from.y) flush to road edge (to.y)
 * with retaining side cheeks and raised curb lips so parking aprons & footpaths never float.
 */
function buildSlopedApron(
  world: WorldGrid,
  from: THREE.Vector3,
  to: THREE.Vector3,
  width: number,
  topMat: THREE.Material,
  sideMat: THREE.Material,
  curbMat: THREE.Material,
  addArrows = false,
  arrowMat?: THREE.Material
): THREE.Group | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.3 || len > 28.0) return null;
  const rx = -dz / len;
  const rz = dx / len;
  const hw = width * 0.5;
  const steps = Math.max(4, Math.ceil(len / 0.85));
  const topPos: number[] = [];
  const topUv: number[] = [];
  const topIdx: number[] = [];
  const sidePos: number[] = [];
  const sideIdx: number[] = [];
  const curbPos: number[] = [];
  const curbIdx: number[] = [];

  const stAt = (t: number) => t * t * (3 - 2 * t);
  const rampY = (t: number) => from.y * (1 - stAt(t)) + to.y * stAt(t) + (1 - stAt(t)) * 0.025;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = from.x + dx * t;
    const cz = from.z + dz * t;
    const lx = cx - rx * hw;
    const lz = cz - rz * hw;
    const rvx = cx + rx * hw;
    const rvz = cz + rz * hw;
    const y = rampY(t);
    const botL = Math.min(y - 0.3, world.getInterpolatedHeight(lx, lz) - 0.8);
    const botR = Math.min(y - 0.3, world.getInterpolatedHeight(rvx, rvz) - 0.8);

    topPos.push(lx, y, lz, rvx, y, rvz);
    topUv.push(0, (t * len) / 2.4, width / 2.4, (t * len) / 2.4);
    sidePos.push(lx, y, lz, lx, botL, lz, rvx, y, rvz, rvx, botR, rvz);
    const cy = y + 0.09;
    curbPos.push(lx - rx * 0.16, cy, lz - rz * 0.16, lx, cy, lz, rvx, cy, rvz, rvx + rx * 0.16, cy, rvz + rz * 0.16);

    if (i < steps) {
      const a = i * 2;
      topIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      const s = i * 4;
      sideIdx.push(s, s + 4, s + 1, s + 1, s + 4, s + 5, s + 2, s + 3, s + 6, s + 3, s + 7, s + 6);
      curbIdx.push(s, s + 1, s + 4, s + 1, s + 5, s + 4, s + 2, s + 3, s + 6, s + 3, s + 7, s + 6);
    }
  }

  const g = new THREE.Group();
  const addMesh = (pos: number[], idx: number[], mat: THREE.Material, uv?: number[], cast = false) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    g.add(m);
  };
  addMesh(topPos, topIdx, topMat, topUv);
  addMesh(sidePos, sideIdx, sideMat, undefined, true);
  addMesh(curbPos, curbIdx, curbMat, undefined, true);

  // Bake dashed center line & entry/exit arrows FLUSH directly onto the sloped ramp surface (+0.015m normal offset!)
  if (addArrows && arrowMat && len > 1.2) {
    const mPos: number[] = [];
    const mIdx: number[] = [];
    const pushQuad = (t0: number, t1: number, lat0: number, lat1: number) => {
      const base = mPos.length / 3;
      const sample = (t: number, lat: number): [number, number, number] => [
        from.x + dx * t + rx * lat,
        rampY(t) + 0.015,
        from.z + dz * t + rz * lat
      ];
      mPos.push(...sample(t0, lat0), ...sample(t0, lat1), ...sample(t1, lat0), ...sample(t1, lat1));
      mIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    };
    const pushTri = (tTip: number, latTip: number, tBase: number, latL: number, latR: number) => {
      const base = mPos.length / 3;
      const sample = (t: number, lat: number): [number, number, number] => [
        from.x + dx * t + rx * lat,
        rampY(t) + 0.015,
        from.z + dz * t + rz * lat
      ];
      mPos.push(...sample(tTip, latTip), ...sample(tBase, latL), ...sample(tBase, latR));
      mIdx.push(base, base + 1, base + 2);
    };
    // Dashed center stripe along slope
    for (let d = 0.14; d < 0.84; d += 0.22) pushQuad(d, Math.min(0.86, d + 0.12), -0.045, 0.045);
    // Entry (-X lane toward plot) & exit (+X lane toward road) arrows baked flush on slope
    const tA = 0.36;
    const tB = 0.62;
    const tH = 0.12;
    pushQuad(tA, tB, -width * 0.25 - 0.07, -width * 0.25 + 0.07);
    pushTri(tA - tH, -width * 0.25, tA, -width * 0.25 - 0.2, -width * 0.25 + 0.2);
    pushQuad(tA, tB, width * 0.25 - 0.07, width * 0.25 + 0.07);
    pushTri(tB + tH, width * 0.25, tB, width * 0.25 - 0.2, width * 0.25 + 0.2);
    const markGeo = new THREE.BufferGeometry();
    markGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
    markGeo.setIndex(mIdx);
    markGeo.computeVertexNormals();
    const markMesh = new THREE.Mesh(markGeo, arrowMat);
    markMesh.material = arrowMat;
    g.add(markMesh);
  }
  return g;
}

/**
 * Modern Ploppable Hunza Valley Supermarket ("HUNZA MART"):
 * - 22m x 15m plot (16m x 11m contemporary stone/timber building + 5.5m road-connected asphalt parking bay)
 * - Flat gravel parapet roof with 12 tilted photovoltaic solar panels, water tank, HVAC & ladder
 * - High-detail open-top stepped cutaway interior with InstancedMesh stocked aisles, end-caps,
 *   backlit dairy/drink coolers, L-shaped POS checkouts, produce island, left wall shelves, bakery & stockroom
 * - Precomputed strict solidBoxes[] + 0.35m navGrid + hinged doors + 3 pooled open-cutaway night PointLights
 */
export class HunzaSupermarketManager {
  readonly group = new THREE.Group();
  readonly marketsGroup = new THREE.Group();
  readonly previewGroup = new THREE.Group();
  readonly markets = new Map<number, HunzaSupermarketInstance>();

  private readonly world: WorldGrid;
  private readonly roadNet: RoadNetwork;
  private readonly nightGlowGroups: THREE.Group[] = [];
  private readonly lightCheckout: THREE.PointLight;
  private readonly lightAisles: THREE.PointLight;
  private readonly lightFridge: THREE.PointLight;
  private nextId = 1;
  private clickedMarketId: number | null = null;
  private clickedAtDist = 0;

  // Shared cached materials & textures (60 FPS!)
  private readonly matStone: THREE.MeshStandardMaterial;
  private readonly matPlaster: THREE.MeshStandardMaterial;
  private readonly matSlatTimber: THREE.MeshStandardMaterial;
  private readonly matOak: THREE.MeshStandardMaterial;
  private readonly matBrushedGrey: THREE.MeshStandardMaterial;
  private readonly matSilver: THREE.MeshStandardMaterial;
  private readonly matDarkSteel: THREE.MeshStandardMaterial;
  private readonly matBelt: THREE.MeshStandardMaterial;
  private readonly matGravel: THREE.MeshStandardMaterial;
  private readonly matSolar: THREE.MeshStandardMaterial;
  private readonly matTile: THREE.MeshStandardMaterial;
  private readonly matFlagstone: THREE.MeshStandardMaterial;
  private readonly matAsphalt: THREE.MeshStandardMaterial;
  private readonly matSign: THREE.MeshStandardMaterial;
  private readonly matCoolerSign: THREE.MeshStandardMaterial;
  private readonly matPriceCard: THREE.MeshStandardMaterial;
  private readonly matPosScreen: THREE.MeshStandardMaterial;
  private readonly matGlass: THREE.MeshStandardMaterial;
  private readonly matBakeryGlass: THREE.MeshStandardMaterial;
  private readonly matCounter: THREE.MeshStandardMaterial;
  private readonly matFridgeBack: THREE.MeshStandardMaterial;
  private readonly matWhiteTank: THREE.MeshStandardMaterial;
  private readonly matLantern: THREE.MeshStandardMaterial;
  private readonly matShrub: THREE.MeshStandardMaterial;
  private readonly matCardboard: THREE.MeshStandardMaterial;
  private readonly matPallet: THREE.MeshStandardMaterial;
  private readonly matRedMetal: THREE.MeshStandardMaterial;
  private readonly matGreenBasket: THREE.MeshStandardMaterial;
  private readonly matBread: THREE.MeshStandardMaterial;
  private readonly matBreadDark: THREE.MeshStandardMaterial;
  private readonly matWelcomeMat: THREE.MeshStandardMaterial;
  private readonly matAntiFatigue: THREE.MeshStandardMaterial;
  private readonly matInstBase: THREE.MeshStandardMaterial;
  private readonly matGlowPool: THREE.MeshBasicMaterial;
  private readonly matGhostOk = new THREE.MeshBasicMaterial({ color: 0x3ee2b4, transparent: true, opacity: 0.36, depthWrite: false });
  private readonly matGhostBad = new THREE.MeshBasicMaterial({ color: 0xff5757, transparent: true, opacity: 0.38, depthWrite: false });
  private readonly matWhiteLine = new THREE.MeshBasicMaterial({ color: 0xeef2f5 });

  constructor(world: WorldGrid, roadNet: RoadNetwork) {
    this.world = world;
    this.roadNet = roadNet;

    const stoneTex = makeTex(128, 128, (ctx) => {
      ctx.fillStyle = '#4A4742';
      ctx.fillRect(0, 0, 128, 128);
      const cols = ['#8A867D', '#747169', '#9B958A'];
      for (let r = 0; r < 8; r++) {
        for (let c = -1; c < 5; c++) {
          ctx.fillStyle = cols[(r * 3 + c + 6) % 3];
          ctx.fillRect(c * 32 + (r % 2) * 16 + 1.5, r * 16 + 1.5, 29, 13);
        }
      }
    }, 4, 2);

    const solarTex = makeTex(128, 128, (ctx) => {
      ctx.fillStyle = '#152B4D';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = '#9FB3CC';
      ctx.lineWidth = 2;
      for (let x = 0; x <= 128; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
      }
      for (let y = 0; y <= 128; y += 21.33) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
      }
    });

    const gravelTex = makeTex(128, 128, (ctx) => {
      ctx.fillStyle = '#7E8287';
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(60,64,68,0.22)' : 'rgba(205,210,214,0.18)';
        ctx.fillRect((i * 53) % 128, (i * 97) % 128, 2, 2);
      }
    }, 4, 3);

    const tileTex = makeTex(128, 128, (ctx) => {
      ctx.fillStyle = '#D4D9DD';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = '#AEB5BC';
      ctx.lineWidth = 2;
      for (let y = 0; y < 128; y += 32) {
        for (let x = 0; x < 128; x += 32) {
          ctx.fillStyle = (x + y) % 64 === 0 ? '#E3E7EA' : '#D5DBE0';
          ctx.fillRect(x + 1, y + 1, 30, 30);
          ctx.strokeRect(x, y, 32, 32);
        }
      }
    }, 6, 4);

    const flagTex = makeTex(128, 128, (ctx) => {
      ctx.fillStyle = '#6B665D';
      ctx.fillRect(0, 0, 128, 128);
      const cols = ['#ACA69A', '#A09A8E', '#B5AFA2'];
      for (let r = 0; r < 4; r++) {
        for (let c = -1; c < 5; c++) {
          ctx.fillStyle = cols[(r * 5 + c + 8) % 3];
          ctx.fillRect(c * 32 + (r % 2) * 16 + 2, r * 32 + 2, 28, 28);
        }
      }
    }, 5, 2);

    const signTex = makeTex(320, 72, (ctx) => {
      ctx.fillStyle = '#23282E';
      ctx.fillRect(0, 0, 320, 72);
      ctx.strokeStyle = '#D9A84E';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, 312, 64);
      ctx.fillStyle = '#E5B24C';
      ctx.beginPath();
      ctx.moveTo(22, 52); ctx.lineTo(42, 20); ctx.lineTo(54, 38); ctx.lineTo(64, 24); ctx.lineTo(80, 52);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFF5DE';
      ctx.font = 'bold 31px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('HUNZA MART', 94, 38);
    });

    const coolerSignTex = makeTex(512, 48, (ctx) => {
      ctx.fillStyle = '#1E4366';
      ctx.fillRect(0, 0, 512, 48);
      ctx.fillStyle = '#E6F5FF';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DAIRY & COLD DRINKS', 256, 25);
    });

    const priceCardTex = makeTex(128, 48, (ctx) => {
      ctx.fillStyle = '#C93B4B';
      ctx.fillRect(0, 0, 128, 48);
      ctx.fillStyle = '#FFF8E6';
      ctx.fillRect(6, 20, 116, 22);
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPECIAL OFFER', 64, 15);
      ctx.fillStyle = '#1F2429';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('HUNZA PICK', 64, 36);
    });

    const posTex = makeTex(64, 48, (ctx) => {
      ctx.fillStyle = '#162836';
      ctx.fillRect(0, 0, 64, 48);
      ctx.fillStyle = '#3EE2B4';
      ctx.fillRect(5, 6, 32, 8);
      ctx.fillStyle = '#E8EEF2';
      for (let y = 18; y <= 34; y += 8) ctx.fillRect(5, y, 28, 4);
      ctx.fillStyle = '#E89B32';
      ctx.fillRect(41, 6, 18, 36);
    });

    const glowTex = makeTex(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,217,155,1)');
      g.addColorStop(0.5, 'rgba(255,190,95,0.42)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });

    this.matStone = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9 });
    this.matPlaster = new THREE.MeshStandardMaterial({ color: 0xe8e2d5, roughness: 0.9 });
    this.matSlatTimber = new THREE.MeshStandardMaterial({ color: 0x4e311e, roughness: 0.8 });
    this.matOak = new THREE.MeshStandardMaterial({ color: 0xc29362, roughness: 0.72 });
    this.matBrushedGrey = new THREE.MeshStandardMaterial({ color: 0x5c636b, roughness: 0.42, metalness: 0.55 });
    this.matSilver = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.3, metalness: 0.7 });
    this.matDarkSteel = new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.45, metalness: 0.6 });
    this.matBelt = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.92 });
    this.matGravel = new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 0.94 });
    this.matSolar = new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.25, metalness: 0.68 });
    this.matTile = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.48 });
    this.matFlagstone = new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -1 });
    this.matAsphalt = new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1 });
    this.matSign = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffd99b, emissiveIntensity: 0.25, roughness: 0.4 });
    this.matCoolerSign = new THREE.MeshStandardMaterial({ map: coolerSignTex, emissiveMap: coolerSignTex, emissive: 0xcceeff, emissiveIntensity: 0.45, roughness: 0.35 });
    this.matPriceCard = new THREE.MeshStandardMaterial({ map: priceCardTex, roughness: 0.55 });
    this.matPosScreen = new THREE.MeshStandardMaterial({ map: posTex, emissiveMap: posTex, emissive: 0x99ffe0, emissiveIntensity: 0.75, roughness: 0.2 });
    this.matGlass = new THREE.MeshStandardMaterial({ color: 0x628096, emissive: 0xffc670, emissiveIntensity: 0.12, roughness: 0.14, metalness: 0.3, transparent: true, opacity: 0.52 });
    this.matBakeryGlass = new THREE.MeshStandardMaterial({ color: 0xfff0d4, emissive: 0xffd27a, emissiveIntensity: 0.28, roughness: 0.15, metalness: 0.15, transparent: true, opacity: 0.38, depthWrite: false });
    this.matCounter = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.5 });
    this.matFridgeBack = new THREE.MeshStandardMaterial({ color: 0xe6f5ff, emissive: 0xcceaff, emissiveIntensity: 0.95, roughness: 0.2 });
    this.matWhiteTank = new THREE.MeshStandardMaterial({ color: 0xeaeef2, roughness: 0.45 });
    this.matLantern = new THREE.MeshStandardMaterial({ color: 0xffe8b0, emissive: 0xffb347, emissiveIntensity: 1.4, roughness: 0.25 });
    this.matShrub = new THREE.MeshStandardMaterial({ color: 0x3f703a, roughness: 0.88 });
    this.matCardboard = new THREE.MeshStandardMaterial({ color: 0xb68d5e, roughness: 0.88 });
    this.matPallet = new THREE.MeshStandardMaterial({ color: 0x9c7648, roughness: 0.9 });
    this.matRedMetal = new THREE.MeshStandardMaterial({ color: 0xc93b4b, roughness: 0.45, metalness: 0.3 });
    this.matGreenBasket = new THREE.MeshStandardMaterial({ color: 0x2f8552, roughness: 0.55 });
    this.matBread = new THREE.MeshStandardMaterial({ color: 0xdba052, roughness: 0.82 });
    this.matBreadDark = new THREE.MeshStandardMaterial({ color: 0xa86b2c, roughness: 0.85 });
    this.matWelcomeMat = new THREE.MeshStandardMaterial({ color: 0x363b40, roughness: 0.96 });
    this.matAntiFatigue = new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.95 });
    this.matInstBase = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 });
    this.matGlowPool = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });

    // 3 pooled interior lights active STRICTLY when supermarket roof is open at night!
    this.lightCheckout = new THREE.PointLight(0xffd699, 0, 10, 1.6);
    this.lightAisles = new THREE.PointLight(0xf6f8ff, 0, 13, 1.5);
    this.lightFridge = new THREE.PointLight(0xcbeeff, 0, 10, 1.6);
    for (const l of [this.lightCheckout, this.lightAisles, this.lightFridge]) l.visible = false;
    this.group.add(this.marketsGroup, this.previewGroup, this.lightCheckout, this.lightAisles, this.lightFridge);
  }

  private toWorld(x: number, y: number, z: number, yaw: number, lx: number, ly: number, lz: number): THREE.Vector3 {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return new THREE.Vector3(x + lx * c + lz * s, y + ly, z - lx * s + lz * c);
  }

  private findNearestRoad(wx: number, wz: number): { segmentId: number; faceYaw: number; curbY: number } | null {
    let bestD = 24.0;
    let best: { segmentId: number; faceYaw: number; curbY: number } | null = null;
    for (const seg of this.roadNet.segments.values()) {
      if (seg.isBridge) continue;
      const steps = Math.max(8, Math.ceil(seg.length / 2.2));
      for (let i = 0; i <= steps; i++) {
        const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / steps);
        const d = Math.hypot(wx - pt.x, wz - pt.z);
        if (d < bestD) {
          bestD = d;
          best = {
            segmentId: seg.id,
            faceYaw: Math.atan2(pt.x - wx, pt.z - wz),
            curbY: Math.max(pt.y, this.world.getInterpolatedHeight(pt.x, pt.z))
          };
        }
      }
    }
    return best;
  }

  private projectToRoadEdge(segId: number, ax: number, az: number, edge: 'curb' | 'sidewalk'): THREE.Vector3 | null {
    const seg = this.roadNet.segments.get(segId);
    if (!seg) return null;
    const spec = ROAD_SPECS[seg.type];
    const off = edge === 'curb' ? spec.asphaltHalfWidth : spec.asphaltHalfWidth + spec.sidewalkWidth;
    let bestD = Infinity;
    let bestPt: THREE.Vector3 | null = null;
    const steps = Math.max(10, Math.ceil(seg.length / 1.5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, t);
      const d = Math.hypot(ax - pt.x, az - pt.z);
      if (d < bestD) {
        bestD = d;
        const tan = evalCubicBezierTangent(seg.p0, seg.p1, seg.p2, seg.p3, t);
        const tl = Math.hypot(tan.x, tan.z) || 1;
        const rx = -tan.z / tl;
        const rz = tan.x / tl;
        const side = (ax - pt.x) * rx + (az - pt.z) * rz >= 0 ? 1 : -1;
        // Overlap +0.45m flush INTO the road curb/asphalt edge so zero green grass gap appears!
        const reachOff = off - 0.45;
        const tx = pt.x + rx * side * reachOff;
        const tz = pt.z + rz * side * reachOff;
        const baseY = Math.max(pt.y, this.world.getInterpolatedHeight(tx, tz));
        bestPt = new THREE.Vector3(tx, baseY + (edge === 'curb' ? 0.08 : 0.14), tz);
      }
    }
    return bestPt;
  }

  validatePlacement(
    wx: number,
    wz: number,
    manualYaw: number,
    autoFaceRoad: boolean,
    isBlockedByHouse: (x: number, z: number, pad: number) => boolean
  ): SupermarketPlacementCheck {
    const road = this.findNearestRoad(wx, wz);
    const yaw = (autoFaceRoad && road ? road.faceYaw : 0) + manualYaw;
    const hw = 11.0;
    const hd = 7.5;
    const bound = this.world.worldSize * 0.47;

    let minY = Infinity;
    let maxY = -Infinity;
    for (const [ox, oz] of [[0, 0], [-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]]) {
      const px = wx + ox;
      const pz = wz + oz;
      if (Math.abs(px) > bound || Math.abs(pz) > bound) {
        return { valid: false, reason: 'Outside valley bounds', x: wx, y: 10, z: wz, yaw, segmentId: null };
      }
      const smp = this.world.sampleAtWorld(px, pz);
      if (smp.waterDepth > 0.12) return { valid: false, reason: 'Blocked by river water', x: wx, y: smp.height, z: wz, yaw, segmentId: null };
      if (smp.slope > 0.48) return { valid: false, reason: 'Slope too steep', x: wx, y: smp.height, z: wz, yaw, segmentId: null };
      minY = Math.min(minY, smp.height);
      maxY = Math.max(maxY, smp.height);
    }

    let y = (minY + maxY) * 0.5 + 0.2;
    if (road) y = THREE.MathUtils.clamp(y, road.curbY - 1.0, road.curbY + 1.4);
    if (maxY - minY > 3.6) return { valid: false, reason: 'Terrain too uneven', x: wx, y, z: wz, yaw, segmentId: road?.segmentId ?? null };

    for (const seg of this.roadNet.segments.values()) {
      const rSpec = ROAD_SPECS[seg.type];
      const minC = rSpec.asphaltHalfWidth + rSpec.sidewalkWidth + 8.0;
      const steps = Math.max(6, Math.ceil(seg.length / 2.5));
      for (let i = 0; i <= steps; i++) {
        const pt = evalCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / steps);
        if (Math.hypot(wx - pt.x, wz - pt.z) < minC) {
          return { valid: false, reason: 'Overlaps road or sidewalk', x: wx, y, z: wz, yaw, segmentId: road?.segmentId ?? null };
        }
      }
    }

    if (isBlockedByHouse(wx, wz, 9.5)) {
      return { valid: false, reason: 'Overlaps existing house', x: wx, y, z: wz, yaw, segmentId: road?.segmentId ?? null };
    }
    for (const m of this.markets.values()) {
      if (Math.hypot(wx - m.x, wz - m.z) < 20) {
        return { valid: false, reason: 'Overlaps existing supermarket', x: wx, y, z: wz, yaw, segmentId: road?.segmentId ?? null };
      }
    }

    return {
      valid: true,
      reason: road ? 'Modern Hunza Mart (22×15m) · Auto-connects parking & plaza' : 'Modern Hunza Mart (22×15m) · Click to place',
      x: wx,
      y,
      z: wz,
      yaw,
      segmentId: road?.segmentId ?? null
    };
  }

  hidePreview(): void {
    while (this.previewGroup.children.length > 0) this.previewGroup.remove(this.previewGroup.children[0]);
  }

  updatePreview(check: SupermarketPlacementCheck): void {
    this.hidePreview();
    const mat = check.valid ? this.matGhostOk : this.matGhostBad;
    const g = new THREE.Group();
    g.position.set(check.x, check.y, check.z);
    g.rotation.y = check.yaw;
    bx(g, 22, 0.35, 15, 0, 0.175, 0, mat);
    bx(g, 16, 3.4, 11, 2.8, 2.0, -1.4, mat);
    const arrow = new THREE.Mesh(U_CONE4, mat);
    arrow.scale.set(0.75, 1.4, 0.75);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(2.8, 0.45, 8.6);
    g.add(arrow);
    this.previewGroup.add(g);
  }

  placeSupermarket(check: SupermarketPlacementCheck): HunzaSupermarketInstance | null {
    if (!check.valid) return null;
    const id = this.nextId++;
    const bodyW = 16.0;
    const bodyD = 11.0;
    const bodyX = 2.8; // Main building right/center; 5.5m asphalt parking bay on left!
    const bodyZ = -1.4;
    const wallH = 3.3;
    const wallT = 0.24;
    const floorY = 0.55;

    const root = new THREE.Group();
    const foundationGroup = new THREE.Group();
    const yardGroup = new THREE.Group();
    const interiorGroup = new THREE.Group();
    const backWallsGroup = new THREE.Group();
    const frontWallsGroup = new THREE.Group();
    const roofGroup = new THREE.Group();
    root.add(foundationGroup, yardGroup, interiorGroup, backWallsGroup, frontWallsGroup, roofGroup);

    const solidBoxes: SolidBox2D[] = [];
    const addBox = (cx: number, cz: number, w: number, d: number, label?: string) => {
      solidBoxes.push({ minX: cx - w * 0.5, maxX: cx + w * 0.5, minZ: cz - d * 0.5, maxZ: cz + d * 0.5, label });
    };

    // 1. FOUNDATION GROUP (3.5m deep dressed stone plinth skirt)
    bx(foundationGroup, 22.0, 3.5, 15.0, 0, -1.75, 0, this.matStone, true);
    bx(foundationGroup, bodyW + 0.36, floorY + 0.45, bodyD + 0.36, bodyX, floorY * 0.5 - 0.2, bodyZ, this.matStone, true);

    // 2. YARD GROUP (Flagstone plaza, produce stands, lantern piers, bollards, crosswalk & 5.5m asphalt parking bay!)
    bx(yardGroup, 16.2, 0.14, 3.6, bodyX, 0.08, 5.65, this.matFlagstone);
    bx(yardGroup, 5.2, 0.55, 0.32, bodyX - 5.1, 0.35, 7.25, this.matStone, true);
    bx(yardGroup, 5.2, 0.55, 0.32, bodyX + 5.1, 0.35, 7.25, this.matStone, true);
    for (const px of [bodyX - 2.35, bodyX + 2.35]) {
      bx(yardGroup, 0.56, 1.15, 0.56, px, 0.62, 7.25, this.matStone, true);
      bx(yardGroup, 0.24, 0.28, 0.24, px, 1.32, 7.25, this.matLantern);
    }
    for (const sx of [bodyX - 2.2, bodyX + 2.2]) {
      cyl(yardGroup, 0.28, 0.38, sx, 0.32, 4.7, this.matStone);
      const lf = new THREE.Mesh(U_SPH, this.matShrub);
      lf.scale.set(0.68, 0.72, 0.68);
      lf.position.set(sx, 0.78, 4.7);
      yardGroup.add(lf);
    }
    bx(yardGroup, 1.65, 0.68, 0.75, bodyX + 6.4, 0.48, 5.4, this.matDarkSteel);

    // Outdoor Produce Stands + strict solid colliders
    const prodColors = [0xc93b4b, 0xe8922d, 0x4b8a42];
    for (const [cx, idx] of [[bodyX - 4.4, 0], [bodyX + 4.4, 1]] as const) {
      const sg = new THREE.Group();
      sg.position.set(cx, 0.14, 4.85);
      bx(sg, 1.9, 0.56, 0.9, 0, 0.28, 0, this.matSlatTimber, true);
      for (let k = 0; k < 3; k++) {
        const cr = bx(sg, 0.56, 0.24, 0.72, -0.58 + k * 0.58, 0.64, 0, new THREE.MeshStandardMaterial({ color: prodColors[(idx + k) % 3], roughness: 0.72 }));
        cr.rotation.x = 0.22;
      }
      yardGroup.add(sg);
      addBox(cx - bodyX, 4.85 - bodyZ, 1.95, 0.95, 'outdoorProduce');
    }

    // Modern dark timber & glass slat entrance canopy
    const canZ = 4.95;
    bx(yardGroup, 6.2, 0.12, 2.2, bodyX, 3.05, canZ, this.matDarkSteel, true);
    bx(yardGroup, 5.9, 0.08, 1.9, bodyX, 3.06, canZ, this.matGlass);
    for (let sl = -2; sl <= 2; sl++) bx(yardGroup, 0.12, 0.14, 2.15, bodyX + sl * 1.15, 3.02, canZ, this.matSlatTimber);
    for (const px of [bodyX - 2.9, bodyX + 2.9]) {
      bx(yardGroup, 0.14, 2.9, 0.14, px, 1.58, canZ + 0.9, this.matDarkSteel, true);
    }

    // Prominent illuminated "HUNZA MART" signboard
    bx(yardGroup, 6.2, 1.24, 0.22, bodyX, 3.85, bodyZ + bodyD * 0.5 + 0.16, this.matDarkSteel, true);
    bx(yardGroup, 5.9, 1.08, 0.26, bodyX, 3.85, bodyZ + bodyD * 0.5 + 0.19, this.matSign);

    // Side Asphalt Parking Bay (5.5m wide, 3 painted white stalls, wheel stops, steel safety bollards & pedestrian crosswalk!)
    const parkX = -8.05;
    bx(yardGroup, 5.5, 0.14, 14.4, parkX, 0.08, 0.2, this.matAsphalt);
    for (let s = 0; s < 4; s++) {
      bx(yardGroup, 4.4, 0.03, 0.1, parkX, 0.16, -4.8 + s * 3.1, this.matWhiteLine);
    }
    const parkingSlots: THREE.Vector3[] = [];
    for (let s = 0; s < 3; s++) {
      const sz = -3.25 + s * 3.1;
      bx(yardGroup, 0.18, 0.14, 1.8, parkX - 1.8, 0.22, sz, this.matCounter); // Concrete wheel stop
      parkingSlots.push(this.toWorld(check.x, check.y, check.z, check.yaw, parkX + 0.2, 0.16, sz));
    }
    // Short dark steel safety bollards separating parked cars from the store's left stone wall
    for (let bz = -5.6; bz <= 3.6; bz += 1.84) {
      cyl(yardGroup, 0.075, 0.72, -5.45, 0.44, bz, this.matDarkSteel);
      cyl(yardGroup, 0.082, 0.08, -5.45, 0.72, bz, this.matRedMetal);
    }
    // Painted striped pedestrian crosswalk linking parking lot directly to the front flagstone plaza
    for (let ci = 0; ci < 5; ci++) {
      bx(yardGroup, 1.05, 0.025, 0.24, -5.1, 0.165, 4.65 + ci * 0.52, this.matWhiteLine);
    }

    // Nighttime zero-cost additive glow pools
    const ng = new THREE.Group();
    ng.visible = false;
    for (const [gx, gz, sc] of [[bodyX, 5.2, 5.8], [bodyX - 2.35, 7.25, 3.2], [bodyX + 2.35, 7.25, 3.2]] as const) {
      const gp = new THREE.Mesh(U_PLANE, this.matGlowPool);
      gp.rotation.x = -Math.PI / 2;
      gp.scale.set(sc, sc, 1);
      gp.position.set(gx, 0.2, gz);
      ng.add(gp);
    }
    yardGroup.add(ng);
    this.nightGlowGroups.push(ng);

    // 3. EXTREME TOP-DOWN CUTAWAY INTERIOR (interiorGroup)
    interiorGroup.position.set(bodyX, floorY, bodyZ);
    const flY = 0.08;
    bx(interiorGroup, bodyW - wallT * 1.5, flY, bodyD - wallT * 1.5, 0, flY * 0.5, 0, this.matTile);

    // Batched InstancedMesh collectors for locked 60 FPS!
    const boxItems: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; hex: number }> = [];
    const cylItems: Array<{ x: number; y: number; z: number; r: number; h: number; hex: number }> = [];
    const sphItems: Array<{ x: number; y: number; z: number; r: number; hex: number }> = [];
    const retailColors = [0xd94848, 0xe89b32, 0x3b8c52, 0x3669a8, 0xe0c050, 0x9c5cb8, 0xf2ede4, 0xd46b3c];
    const dairyColors = [0xe8f4ff, 0x4ca3e0, 0xe89b32, 0xc93b4b, 0x45a05a, 0xf5d76e];

    // Welcome mat right inside hinged double glass entrance doors + red/green shopping basket stand
    bx(interiorGroup, 2.8, 0.02, 1.05, 0, flY + 0.01, 4.6, this.matWelcomeMat);
    bx(interiorGroup, 0.85, 0.08, 0.48, 2.15, flY + 0.04, 4.55, this.matDarkSteel);
    for (let bi = 0; bi < 4; bi++) {
      bx(interiorGroup, 0.3, 0.14, 0.36, 1.96, flY + 0.16 + bi * 0.11, 4.55, this.matRedMetal);
      bx(interiorGroup, 0.3, 0.14, 0.36, 2.34, flY + 0.16 + bi * 0.11, 4.55, this.matGreenBasket);
    }
    addBox(2.15, 4.55, 0.9, 0.54, 'basketStand');

    // a. Three Stepped Double-Sided Grocery Aisles + Promotional End-Caps (1.55m wide walkways!)
    const aisleXs = [-2.6, -0.11, 2.38];
    const shelfLevels: Array<[number, number]> = [[0.94, 0.22], [0.82, 0.66], [0.68, 1.1], [0.58, 1.52]]; // Stepped open-top profile!
    for (let ai = 0; ai < aisleXs.length; ai++) {
      const ax = aisleXs[ai];
      const az = -1.1;
      const len = 3.2;
      // Warm light oak base plinth + brushed dark grey steel central spine & uprights (NOT black box!)
      bx(interiorGroup, 0.96, 0.16, len, ax, flY + 0.08, az, this.matOak, true);
      bx(interiorGroup, 0.08, 1.56, len - 0.12, ax, flY + 0.84, az, this.matBrushedGrey);
      for (const pz of [-1.45, 0, 1.45]) bx(interiorGroup, 0.14, 1.58, 0.08, ax, flY + 0.84, az + pz, this.matDarkSteel);
      for (let li = 0; li < shelfLevels.length; li++) {
        const [sw, sy] = shelfLevels[li];
        bx(interiorGroup, sw, 0.045, len, ax, flY + sy, az, this.matOak);
        // Stock every tier densely INCLUDING top display shelf visible from above!
        const rowCount = li === 3 ? 9 : 8;
        for (let b = 0; b < rowCount; b++) {
          const bz = az - len * 0.44 + (len * 0.88 * b) / (rowCount - 1);
          const hexA = retailColors[(b * 3 + li + ai * 2) % retailColors.length];
          const hexB = retailColors[(b * 2 + li + ai + 3) % retailColors.length];
          if (li === 1 && b % 2 === 0) {
            // Cooking oil / beverage bottles
            cylItems.push({ x: ax - sw * 0.27, y: flY + sy + 0.14, z: bz, r: 0.065, h: 0.24, hex: hexA });
            cylItems.push({ x: ax + sw * 0.27, y: flY + sy + 0.14, z: bz, r: 0.065, h: 0.24, hex: hexB });
          } else if (li === 3) {
            // Bright top-shelf cereal boxes, tea packets, flour sacks & golden apricot jars!
            if (b % 3 === 0) cylItems.push({ x: ax - 0.13, y: flY + sy + 0.13, z: bz, r: 0.085, h: 0.2, hex: 0xe89b32 });
            else boxItems.push({ x: ax - 0.14, y: flY + sy + 0.14, z: bz, sx: 0.22, sy: 0.24, sz: 0.24, hex: hexA });
            boxItems.push({ x: ax + 0.14, y: flY + sy + 0.13, z: bz, sx: 0.22, sy: 0.22, sz: 0.26, hex: hexB });
          } else {
            boxItems.push({ x: ax - sw * 0.28, y: flY + sy + 0.14, z: bz, sx: 0.24, sy: 0.23, sz: 0.28, hex: hexA });
            boxItems.push({ x: ax + sw * 0.28, y: flY + sy + 0.14, z: bz, sx: 0.24, sy: 0.23, sz: 0.28, hex: hexB });
          }
        }
      }
      // Promotional wooden end-caps at front & back ends + price header cards
      for (const ez of [az - len * 0.5 - 0.21, az + len * 0.5 + 0.21]) {
        bx(interiorGroup, 0.88, 0.14, 0.4, ax, flY + 0.07, ez, this.matOak, true);
        bx(interiorGroup, 0.86, 0.04, 0.36, ax, flY + 0.58, ez, this.matOak);
        bx(interiorGroup, 0.82, 0.04, 0.34, ax, flY + 1.06, ez, this.matOak);
        bx(interiorGroup, 0.64, 0.22, 0.04, ax, flY + 1.48, ez, this.matPriceCard);
        for (const eox of [-0.24, 0, 0.24]) {
          boxItems.push({ x: ax + eox, y: flY + 0.72, z: ez, sx: 0.18, sy: 0.24, sz: 0.22, hex: retailColors[(ai + Math.round((eox + 1) * 5)) % retailColors.length] });
          cylItems.push({ x: ax + eox, y: flY + 1.2, z: ez, r: 0.075, h: 0.22, hex: retailColors[(ai + 2 + Math.round((eox + 1) * 3)) % retailColors.length] });
        }
      }
      addBox(ax, az, 0.98, len + 0.86, `aisle_${ai}`);
    }

    // b. Back Wall 6 Illuminated Open-Front Chilled Refrigerators ("DAIRY & COLD DRINKS")
    for (let f = 0; f < 6; f++) {
      const fx = -5.05 + f * 1.48;
      const fz = -bodyD * 0.5 + 0.54;
      bx(interiorGroup, 1.4, 2.08, 0.1, fx, flY + 1.04, fz - 0.36, this.matSilver, true); // Rear casing
      bx(interiorGroup, 0.08, 2.08, 0.82, fx - 0.66, flY + 1.04, fz, this.matBrushedGrey); // Side divider
      bx(interiorGroup, 0.08, 2.08, 0.82, fx + 0.66, flY + 1.04, fz, this.matBrushedGrey);
      bx(interiorGroup, 1.4, 0.2, 0.82, fx, flY + 0.1, fz, this.matBrushedGrey); // Base vent
      bx(interiorGroup, 1.24, 1.82, 0.04, fx, flY + 1.12, fz - 0.28, this.matFridgeBack); // Glowing LED backplate
      bx(interiorGroup, 1.38, 1.84, 0.03, fx, flY + 1.12, fz + 0.38, this.matGlass); // Translucent glass door
      for (let s = 0; s < 4; s++) {
        const sy = flY + 0.36 + s * 0.42;
        bx(interiorGroup, 1.24, 0.03, 0.58, fx, sy, fz + 0.04, this.matSilver);
        for (let di = 0; di < 5; di++) {
          const dx = fx - 0.46 + di * 0.23;
          const dh = dairyColors[(f + s + di) % dairyColors.length];
          if (s % 2 === 0) boxItems.push({ x: dx, y: sy + 0.13, z: fz + 0.06, sx: 0.12, sy: 0.22, sz: 0.14, hex: dh });
          else cylItems.push({ x: dx, y: sy + 0.12, z: fz + 0.06, r: 0.055, h: 0.22, hex: dh });
        }
      }
    }
    bx(interiorGroup, 8.92, 0.28, 0.12, -1.35, flY + 2.22, -bodyD * 0.5 + 0.9, this.matCoolerSign);
    addBox(-1.35, -bodyD * 0.5 + 0.56, 8.95, 0.88, 'refrigerators');

    // c. Front-Left Detailed Dual L-Shaped Checkout Counters (shifted right -> >=1.29m clear lane behind Lane 1!)
    for (const cx of [-5.73, -3.48]) {
      const cz = 3.1;
      bx(interiorGroup, 0.72, 0.86, 2.0, cx, flY + 0.43, cz, this.matSlatTimber, true);
      bx(interiorGroup, 0.78, 0.06, 2.06, cx, flY + 0.89, cz, this.matCounter);
      // L-return wing for bagging / register
      bx(interiorGroup, 0.4, 0.86, 0.52, cx - 0.54, flY + 0.43, cz + 0.72, this.matSlatTimber, true);
      bx(interiorGroup, 0.46, 0.06, 0.58, cx - 0.54, flY + 0.89, cz + 0.72, this.matCounter);
      // Conveyor belt, scanner glass, card terminal, tilted POS monitor
      bx(interiorGroup, 0.42, 0.025, 1.15, cx + 0.05, flY + 0.93, cz - 0.35, this.matBelt);
      bx(interiorGroup, 0.28, 0.03, 0.26, cx, flY + 0.93, cz + 0.42, this.matSilver);
      bx(interiorGroup, 0.12, 0.08, 0.16, cx + 0.26, flY + 0.96, cz + 0.48, this.matDarkSteel);
      const pos = bx(interiorGroup, 0.38, 0.26, 0.04, cx - 0.2, flY + 1.16, cz + 0.52, this.matPosScreen);
      pos.rotation.set(-0.2, 0.25, 0);
      // Metal bagging rack + kraft paper bags
      bx(interiorGroup, 0.34, 0.03, 0.34, cx + 0.02, flY + 0.95, cz + 0.82, this.matSilver);
      bx(interiorGroup, 0.2, 0.26, 0.14, cx + 0.02, flY + 1.07, cz + 0.82, this.matCardboard);
      // Impulse candy shelf on customer (+X) side
      bx(interiorGroup, 0.12, 0.62, 0.85, cx + 0.41, flY + 0.46, cz - 0.2, this.matOak);
      for (let ki = 0; ki < 4; ki++) {
        boxItems.push({ x: cx + 0.43, y: flY + 0.58 + (ki % 2) * 0.16, z: cz - 0.48 + ki * 0.2, sx: 0.08, sy: 0.11, sz: 0.14, hex: retailColors[ki] });
      }
      // Anti-fatigue floor mat & cashier stool behind counter
      bx(interiorGroup, 0.62, 0.02, 1.3, cx - 0.9, flY + 0.01, cz - 0.15, this.matAntiFatigue);
      cyl(interiorGroup, 0.16, 0.05, cx - 0.92, flY + 0.6, cz + 0.08, this.matDarkSteel);
      cyl(interiorGroup, 0.035, 0.56, cx - 0.92, flY + 0.3, cz + 0.08, this.matSilver);
      addBox(cx, cz, 0.8, 2.08, 'checkout');
      addBox(cx - 0.54, cz + 0.72, 0.48, 0.6, 'checkoutWing');
    }

    // d. Front-Center Tiered Fresh Produce Island + Hanging Scale (clear of main door swing!)
    const piX = 0.15;
    const piZ = 2.65;
    bx(interiorGroup, 2.6, 0.72, 1.18, piX, flY + 0.36, piZ, this.matOak, true);
    bx(interiorGroup, 2.48, 0.24, 0.76, piX, flY + 0.82, piZ, this.matSlatTimber);
    const produceHex = [0xc93b4b, 0xe89b32, 0x4b8a42, 0xb89668, 0x7d3c68];
    for (let ci = 0; ci < 5; ci++) {
      const crX = piX - 0.96 + ci * 0.48;
      bx(interiorGroup, 0.42, 0.12, 0.98, crX, flY + 0.84, piZ, this.matPallet);
      for (let fi = 0; fi < 12; fi++) {
        sphItems.push({
          x: crX - 0.13 + (fi % 3) * 0.13,
          y: flY + 0.95 + (fi % 2) * 0.04,
          z: piZ - 0.34 + Math.floor(fi / 3) * 0.22,
          r: 0.068,
          hex: produceHex[ci]
        });
      }
    }
    // Arch & hanging silver produce scale
    bx(interiorGroup, 0.06, 1.35, 0.06, piX, flY + 1.35, piZ, this.matDarkSteel);
    cyl(interiorGroup, 0.16, 0.08, piX, flY + 1.98, piZ, this.matSilver);
    addBox(piX, piZ, 2.66, 1.24, 'produceIsland');

    // Left Interior Wall Dry Goods Shelving (spices, honey jars, dry fruits, household supplies)
    bx(interiorGroup, 0.56, 1.95, 4.75, -7.48, flY + 0.975, -1.42, this.matOak, true);
    for (let lv = 0; lv < 4; lv++) {
      const sy = flY + 0.32 + lv * 0.45;
      bx(interiorGroup, 0.54, 0.04, 4.65, -7.42, sy, -1.42, this.matOak);
      for (let bi = 0; bi < 10; bi++) {
        const bz = -3.55 + bi * 0.46;
        if (lv % 2 === 0) cylItems.push({ x: -7.36, y: sy + 0.12, z: bz, r: 0.075, h: 0.22, hex: dairyColors[(bi + lv) % dairyColors.length] });
        else boxItems.push({ x: -7.36, y: sy + 0.13, z: bz, sx: 0.22, sy: 0.22, sz: 0.3, hex: retailColors[(bi + lv) % retailColors.length] });
      }
    }
    addBox(-7.48, -1.42, 0.62, 4.82, 'leftWallShelf');

    // e. Front-Right Sloped Glass Bakery Display Case + Tall Wall Bakery Rack
    const bkX = 5.15;
    const bkZ = 3.25;
    bx(interiorGroup, 2.5, 0.78, 0.86, bkX, flY + 0.39, bkZ, this.matSlatTimber, true);
    bx(interiorGroup, 2.4, 0.06, 0.76, bkX, flY + 0.81, bkZ, this.matCounter);
    const bkCase = bx(interiorGroup, 2.42, 0.48, 0.74, bkX, flY + 1.07, bkZ, this.matBakeryGlass);
    bkCase.rotation.x = 0.08;
    for (let lo = -2; lo <= 2; lo++) {
      cyl(interiorGroup, 0.13, 0.06, bkX + lo * 0.44, flY + 0.88, bkZ - 0.14, this.matBread); // Chapshuro/naan
      bx(interiorGroup, 0.26, 0.12, 0.16, bkX + lo * 0.44, flY + 0.9, bkZ + 0.18, this.matBreadDark); // Loaf
    }
    addBox(bkX, bkZ, 2.56, 0.92, 'bakeryCounter');

    // Tall wooden bakery rack against right wall
    bx(interiorGroup, 0.52, 2.0, 2.9, 7.42, flY + 1.0, 2.15, this.matOak, true);
    for (let lv = 0; lv < 4; lv++) {
      const sy = flY + 0.36 + lv * 0.46;
      for (let bi = 0; bi < 5; bi++) {
        const bz = 0.95 + bi * 0.6;
        boxItems.push({ x: 7.36, y: sy + 0.12, z: bz, sx: 0.34, sy: 0.2, sz: 0.42, hex: bi % 2 === 0 ? 0xdba052 : 0xb68d5e });
      }
    }
    addBox(7.42, 2.15, 0.58, 2.96, 'bakeryRack');

    // f. Back-Right Stockroom Alcove (real 3-piece doorway + hinged staff door + 2 open racks + pallets + red hand truck)
    const srX = 4.4;
    const srZ = -1.5;
    bx(interiorGroup, 0.14, wallH - 0.1, 3.76, srX, flY + (wallH - 0.1) * 0.5, -3.38, this.matPlaster);
    addBox(srX, -3.38, 0.18, 3.78, 'stockWallL');
    bx(interiorGroup, 0.9, wallH - 0.1, 0.14, 4.85, flY + (wallH - 0.1) * 0.5, srZ, this.matPlaster);
    addBox(4.85, srZ, 0.92, 0.18, 'stockWallF1');
    bx(interiorGroup, 1.46, wallH - 0.1, 0.14, 7.03, flY + (wallH - 0.1) * 0.5, srZ, this.matPlaster);
    addBox(7.03, srZ, 1.48, 0.18, 'stockWallF2');
    bx(interiorGroup, 1.0, 0.95, 0.14, 5.8, flY + wallH - 0.55, srZ, this.matPlaster);
    const staffPivot = new THREE.Group();
    staffPivot.position.set(5.3, flY, srZ);
    bx(staffPivot, 0.96, 2.08, 0.06, 0.48, 1.04, 0, this.matSlatTimber);
    interiorGroup.add(staffPivot);

    // 2 open metal warehouse racks filled with cardboard shipping cartons
    for (const [rx, rz, rw, rd] of [[6.0, -4.8, 2.6, 0.68], [7.36, -3.15, 0.62, 1.95]] as const) {
      bx(interiorGroup, rw, 0.08, rd, rx, flY + 0.08, rz, this.matBrushedGrey);
      for (const lv of [0.65, 1.25, 1.85]) bx(interiorGroup, rw, 0.04, rd, rx, flY + lv, rz, this.matBrushedGrey);
      for (const cxp of [-rw * 0.46, rw * 0.46]) {
        for (const czp of [-rd * 0.44, rd * 0.44]) bx(interiorGroup, 0.06, 1.95, 0.06, rx + cxp, flY + 0.975, rz + czp, this.matDarkSteel);
      }
      const nBox = rw > rd ? 3 : 2;
      for (let bi = 0; bi < nBox; bi++) {
        const bxP = rw > rd ? rx - 0.78 + bi * 0.78 : rx;
        const bzP = rw > rd ? rz : rz - 0.45 + bi * 0.9;
        bx(interiorGroup, 0.56, 0.44, 0.48, bxP, flY + 0.34, bzP, this.matCardboard);
        bx(interiorGroup, 0.52, 0.4, 0.46, bxP, flY + 0.9, bzP, this.matCardboard);
        if (bi !== 1) bx(interiorGroup, 0.5, 0.38, 0.44, bxP, flY + 1.48, bzP, this.matCardboard);
      }
      addBox(rx, rz, rw + 0.06, rd + 0.06, 'stockRack');
    }
    // Stacked wooden pallets + red metal hand truck/trolley
    bx(interiorGroup, 0.92, 0.14, 0.82, 5.05, flY + 0.07, -4.1, this.matPallet);
    bx(interiorGroup, 0.92, 0.14, 0.82, 5.05, flY + 0.22, -4.1, this.matPallet);
    bx(interiorGroup, 0.62, 0.48, 0.56, 5.05, flY + 0.52, -4.1, this.matCardboard);
    addBox(5.05, -4.1, 0.96, 0.86, 'pallets');
    bx(interiorGroup, 0.42, 0.04, 0.36, 4.92, flY + 0.12, -2.18, this.matRedMetal);
    bx(interiorGroup, 0.06, 1.05, 0.06, 4.92, flY + 0.64, -2.32, this.matRedMetal);
    addBox(4.92, -2.22, 0.46, 0.42, 'handTruck');

    // Flush our 3 batched InstancedMeshes (all boxes, bottles/jars & produce spheres in just 3 draw calls!)
    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();
    if (boxItems.length > 0) {
      const im = new THREE.InstancedMesh(U_BOX, this.matInstBase, boxItems.length);
      for (let i = 0; i < boxItems.length; i++) {
        const it = boxItems[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, cTmp.setHex(it.hex));
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      interiorGroup.add(im);
    }
    if (cylItems.length > 0) {
      const im = new THREE.InstancedMesh(U_CYL, this.matInstBase, cylItems.length);
      for (let i = 0; i < cylItems.length; i++) {
        const it = cylItems[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.scale.set(it.r * 2, it.h, it.r * 2);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, cTmp.setHex(it.hex));
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      interiorGroup.add(im);
    }
    if (sphItems.length > 0) {
      const im = new THREE.InstancedMesh(U_SPH, this.matInstBase, sphItems.length);
      for (let i = 0; i < sphItems.length; i++) {
        const it = sphItems[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.scale.setScalar(it.r * 2);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, cTmp.setHex(it.hex));
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      interiorGroup.add(im);
    }

    bx(interiorGroup, bodyW - 1.2, 0.08, 0.1, 0, flY + wallH - 0.35, -bodyD * 0.5 + 0.32, this.matDarkSteel);
    interiorGroup.visible = false;

    // 4. BACK & SIDE WALLS
    backWallsGroup.position.set(bodyX, floorY, bodyZ);
    bx(backWallsGroup, bodyW, wallH, wallT, 0, wallH * 0.5, -bodyD * 0.5 + wallT * 0.5, this.matPlaster, true);
    for (const side of [-1, 1]) {
      bx(backWallsGroup, wallT, wallH, bodyD, side * (bodyW * 0.5 - wallT * 0.5), wallH * 0.5, 0, this.matPlaster, true);
      for (const cz of [-bodyD * 0.5 + 0.3, bodyD * 0.5 - 0.3]) {
        bx(backWallsGroup, 0.36, wallH + 0.04, 0.65, side * (bodyW * 0.5), wallH * 0.5, cz, this.matSlatTimber, true);
      }
    }
    addBox(0, -bodyD * 0.5 + 0.12, bodyW, 0.24, 'extBack');
    addBox(-bodyW * 0.5 + 0.12, 0, 0.24, bodyD, 'extLeft');
    addBox(bodyW * 0.5 - 0.12, 0, 0.24, bodyD, 'extRight');
    addBox(-4.75, bodyD * 0.5 - 0.12, 6.5, 0.24, 'extFrontL');
    addBox(4.75, bodyD * 0.5 - 0.12, 6.5, 0.24, 'extFrontR');

    // 5. FRONT WALLS (Storefront windows + hinged double glass entrance doors!)
    frontWallsGroup.position.set(bodyX, floorY, bodyZ);
    const fZ = bodyD * 0.5 - wallT * 0.5;
    for (const side of [-1, 1]) {
      const fx = side * 4.75;
      bx(frontWallsGroup, 6.5, 0.65, wallT, fx, 0.325, fZ, this.matPlaster, true);
      bx(frontWallsGroup, 6.5, 0.6, wallT, fx, wallH - 0.3, fZ, this.matPlaster, true);
      bx(frontWallsGroup, 5.7, 2.05, 0.06, fx, 1.675, fZ, this.matGlass);
      bx(frontWallsGroup, 5.8, 0.08, 0.14, fx, 0.68, fZ, this.matDarkSteel);
      bx(frontWallsGroup, 5.8, 0.08, 0.14, fx, 2.7, fZ, this.matDarkSteel);
    }
    bx(frontWallsGroup, 3.0, 0.72, wallT, 0, wallH - 0.36, fZ, this.matPlaster);
    const mDoorLeaves: HingedDoor['leaves'] = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.46, 0, fZ);
      bx(pivot, 1.42, 2.48, 0.06, -side * 0.71, 1.24, 0, this.matGlass);
      bx(pivot, 0.07, 2.52, 0.1, -side * 1.38, 1.26, 0, this.matDarkSteel);
      bx(pivot, 0.07, 2.52, 0.1, -side * 0.05, 1.26, 0, this.matDarkSteel);
      frontWallsGroup.add(pivot);
      mDoorLeaves.push({ pivot, closedAngle: 0, openAngle: side < 0 ? 1.48 : -1.48 });
    }
    const marketDoors: HingedDoor[] = [
      {
        localX: 0,
        localZ: fZ,
        worldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bodyX, floorY, bodyZ + fZ),
        leaves: mDoorLeaves,
        openProgress: 0
      },
      {
        localX: 5.8,
        localZ: srZ,
        worldPos: this.toWorld(check.x, check.y, check.z, check.yaw, bodyX + 5.8, floorY, bodyZ + srZ),
        leaves: [{ pivot: staffPivot, closedAngle: 0, openAngle: 1.48 }],
        openProgress: 0
      }
    ];

    // 6. FLAT MODERN PARAPET ROOF + 12 TILTED SOLAR PANELS + WATER TANK + HVAC + LADDER
    roofGroup.position.set(bodyX, floorY + wallH, bodyZ);
    const rGravel = this.matGravel.clone();
    const rStone = this.matStone.clone();
    const rSolar = this.matSolar.clone();
    const rSteel = this.matDarkSteel.clone();
    const rTank = this.matWhiteTank.clone();
    const roofFadeMaterials = [rGravel, rStone, rSolar, rSteel, rTank];

    bx(roofGroup, bodyW + 0.3, 0.28, bodyD + 0.3, 0, 0.14, 0, rGravel, true);
    bx(roofGroup, bodyW + 0.45, 0.45, 0.32, 0, 0.5, -bodyD * 0.5, rStone, true);
    bx(roofGroup, bodyW + 0.45, 0.45, 0.32, 0, 0.5, bodyD * 0.5, rStone, true);
    bx(roofGroup, 0.32, 0.45, bodyD + 0.45, -bodyW * 0.5, 0.5, 0, rStone, true);
    bx(roofGroup, 0.32, 0.45, bodyD + 0.45, bodyW * 0.5, 0.5, 0, rStone, true);

    for (const rz of [-1.8, 1.8]) {
      for (let pi = 0; pi < 6; pi++) {
        const px = -5.4 + pi * 1.9;
        bx(roofGroup, 0.08, 0.52, 0.08, px, 0.5, rz - 0.55, rSteel);
        const panel = bx(roofGroup, 1.55, 0.06, 2.25, px, 0.85, rz, rSolar, true);
        panel.rotation.x = 0.42;
      }
    }
    cyl(roofGroup, 0.72, 1.45, 5.9, 1.0, -3.5, rTank);
    bx(roofGroup, 1.45, 0.9, 1.1, 6.0, 0.72, 1.8, rSteel, true);
    bx(roofGroup, 0.08, 2.4, 0.48, bodyW * 0.5 + 0.25, -0.8, -3.2, rSteel);

    root.position.set(check.x, check.y, check.z);
    root.rotation.y = check.yaw;
    root.traverse((ch) => {
      ch.userData = { marketId: id };
    });
    this.marketsGroup.add(root);

    // 7. Automatic Road-Connected Sloped Asphalt Driveway Apron (4.8m wide) & Flagstone Footpath Ramp!
    const parkMouthW = this.toWorld(check.x, check.y, check.z, check.yaw, parkX, 0.14, 7.4);
    const plazaMouthW = this.toWorld(check.x, check.y, check.z, check.yaw, bodyX, 0.14, 7.45);
    let roadAttachPos = plazaMouthW.clone();
    if (check.segmentId !== null) {
      const inv = new THREE.Matrix4()
        .compose(root.position, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), check.yaw), new THREE.Vector3(1, 1, 1))
        .invert();

      const curbPt = this.projectToRoadEdge(check.segmentId, parkMouthW.x, parkMouthW.z, 'curb');
      if (curbPt) {
        const apron = buildSlopedApron(this.world, parkMouthW, curbPt, 4.8, this.matAsphalt, this.matStone, this.matCounter, true, this.matWhiteLine);
        if (apron) {
          apron.applyMatrix4(inv);
          apron.traverse((ch) => { ch.userData = { marketId: id }; });
          yardGroup.add(apron);
        }
      }
      const swPt = this.projectToRoadEdge(check.segmentId, plazaMouthW.x, plazaMouthW.z, 'sidewalk');
      if (swPt) {
        roadAttachPos = swPt.clone();
        const ramp = buildSlopedApron(this.world, plazaMouthW, swPt, 3.2, this.matFlagstone, this.matStone, this.matCounter, false);
        if (ramp) {
          ramp.applyMatrix4(inv);
          ramp.traverse((ch) => { ch.userData = { marketId: id }; });
          yardGroup.add(ramp);
        }
      }
    }

    // Re-rasterize strict 0.35m navGrid (0.22m NPC body radius) AFTER every fixture is registered!
    const navGrid = buildNavGrid(-bodyW * 0.5 - 0.5, bodyW * 0.5 + 0.5, -bodyD * 0.5 - 0.4, bodyD * 0.5 + 1.8, solidBoxes, 0.35, 0.22);

    const toWalkSlot = (lx: number, lz: number): THREE.Vector3 => {
      const c0 = Math.max(0, Math.min(navGrid.cols - 1, Math.floor((lx - navGrid.minX) / navGrid.cellSize)));
      const r0 = Math.max(0, Math.min(navGrid.rows - 1, Math.floor((lz - navGrid.minZ) / navGrid.cellSize)));
      if (navGrid.walkable[r0 * navGrid.cols + c0]) {
        return this.toWorld(check.x, check.y, check.z, check.yaw, bodyX + lx, floorY + 0.08, bodyZ + lz);
      }
      for (let rad = 1; rad <= 6; rad++) {
        for (let dr = -rad; dr <= rad; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            const c = c0 + dc;
            const r = r0 + dr;
            if (c < 0 || c >= navGrid.cols || r < 0 || r >= navGrid.rows) continue;
            if (navGrid.walkable[r * navGrid.cols + c]) {
              const wx = navGrid.minX + (c + 0.5) * navGrid.cellSize;
              const wz = navGrid.minZ + (r + 0.5) * navGrid.cellSize;
              return this.toWorld(check.x, check.y, check.z, check.yaw, bodyX + wx, floorY + 0.08, bodyZ + wz);
            }
          }
        }
      }
      return this.toWorld(check.x, check.y, check.z, check.yaw, bodyX + lx, floorY + 0.08, bodyZ + lz);
    };

    const cashierSlots = [toWalkSlot(-6.9, 2.85), toWalkSlot(-4.62, 2.85)];

    // Ensure queued shopper slots wait 0.9m apart facing the counter cleanly
    const q0 = toWalkSlot(-4.85, 3.05);
    const q1 = toWalkSlot(-4.85, 3.95);
    const doorOutsidePos = this.toWorld(check.x, check.y, check.z, check.yaw, bodyX, 0.14, bodyZ + bodyD * 0.5 + 1.1);
    const doorInsidePos = toWalkSlot(0, bodyD * 0.5 - 1.0);
    const instMarket: HunzaSupermarketInstance = {
      id,
      x: check.x,
      y: check.y,
      z: check.z,
      yaw: check.yaw,
      workers: [],
      activeShopperIds: new Set<number>(),
      solidBoxes,
      navGrid,
      doors: marketDoors,
      root,
      foundationGroup,
      yardGroup,
      interiorGroup,
      backWallsGroup,
      frontWallsGroup,
      roofGroup,
      roofFadeMaterials,
      baseRoofY: roofGroup.position.y,
      cutawayFactor: 0,
      cutawayOpen: false,
      meta: {
        entranceWorldPos: doorOutsidePos,
        doorOutsidePos,
        doorInsidePos,
        roadAttachPos,
        cashierSlot: cashierSlots[0],
        cashierSlots,
        checkoutQueueSlots: [q0, q1],
        aisleSlots: [
          toWalkSlot(-1.35, -2.1),
          toWalkSlot(-1.35, -0.2),
          toWalkSlot(1.13, -2.1),
          toWalkSlot(1.13, -0.2),
          toWalkSlot(3.62, -1.1),
          toWalkSlot(3.62, 0.7)
        ],
        produceSlot: toWalkSlot(0.15, 1.55),
        bakerySlot: toWalkSlot(5.15, 2.05),
        fridgeSlot: toWalkSlot(-1.35, -3.65),
        stockroomSlot: toWalkSlot(6.15, -3.15),
        parkingSlots,
        nearestRoadSegmentId: check.segmentId
      }
    };
    this.markets.set(id, instMarket);
    return instMarket;
  }

  bulldozeAt(wx: number, wz: number): number | null {
    for (const [id, m] of this.markets) {
      if (Math.hypot(wx - m.x, wz - m.z) < 11.0) {
        this.removeMarket(id);
        return id;
      }
    }
    return null;
  }

  private removeMarket(id: number): void {
    const m = this.markets.get(id);
    if (!m) return;
    for (const rm of m.roofFadeMaterials) rm.dispose();
    this.marketsGroup.remove(m.root);
    this.markets.delete(id);
  }

  toggleClickedMarket(id: number | null, cameraPos?: THREE.Vector3): number | null {
    if (id === null || id === this.clickedMarketId) {
      this.clickedMarketId = null;
      return null;
    }
    const m = this.markets.get(id);
    if (!m) return null;
    this.clickedMarketId = id;
    this.clickedAtDist = cameraPos ? Math.hypot(cameraPos.x - m.x, cameraPos.y - m.y, cameraPos.z - m.z) : 0;
    return id;
  }

  isPointInsideAnyMarket(wx: number, wz: number, pad = 1.5): boolean {
    for (const m of this.markets.values()) {
      if (Math.hypot(wx - m.x, wz - m.z) < 12.2 + pad) return true;
    }
    return false;
  }

  findNearestMarket(wx: number, wz: number): HunzaSupermarketInstance | null {
    let best: HunzaSupermarketInstance | null = null;
    let bestD = Infinity;
    for (const m of this.markets.values()) {
      const d = Math.hypot(wx - m.x, wz - m.z);
      if (d < bestD) { bestD = d; best = m; }
    }
    return best;
  }

  /** Hysteresis cutaway + signboard/storefront night glow + hinged doors + 3 pooled open-cutaway lights */
  update(
    dt: number,
    cameraPos: THREE.Vector3,
    timeOfDay = 12,
    npcPositions?: ReadonlyArray<{ x: number; z: number }>
  ): boolean {
    const nightF = computeNightFactor(timeOfDay);
    this.matGlass.emissiveIntensity = 0.12 + nightF * 1.35;
    this.matSign.emissiveIntensity = 0.25 + nightF * 1.85;
    this.matLantern.emissiveIntensity = 0.45 + nightF * 2.2;
    this.matGlowPool.opacity = nightF * 0.46;
    const showGlow = nightF > 0.02;
    for (const ng of this.nightGlowGroups) if (ng.visible !== showGlow) ng.visible = showGlow;

    const OPEN_DIST = 36.0;
    const CLOSE_DIST = 40.0;
    const rate = 1 / 0.25;
    let autoCleared = false;

    if (this.clickedMarketId !== null) {
      const cm = this.markets.get(this.clickedMarketId);
      if (!cm || Math.hypot(cameraPos.x - cm.x, cameraPos.y - cm.y, cameraPos.z - cm.z) > Math.min(CLOSE_DIST, this.clickedAtDist + 14)) {
        this.clickedMarketId = null;
        autoCleared = true;
      }
    }

    let openMarket: HunzaSupermarketInstance | null = null;
    let bestD = Infinity;

    for (const m of this.markets.values()) {
      const dist = Math.hypot(cameraPos.x - m.x, cameraPos.y - m.y, cameraPos.z - m.z);
      if (m.id === this.clickedMarketId) m.cutawayOpen = true;
      else if (dist < OPEN_DIST) m.cutawayOpen = true;
      else if (dist > CLOSE_DIST) m.cutawayOpen = false;

      const target = m.cutawayOpen ? 1 : 0;
      if (m.cutawayFactor !== target) {
        m.cutawayFactor = target > m.cutawayFactor ? Math.min(1, m.cutawayFactor + dt * rate) : Math.max(0, m.cutawayFactor - dt * rate);
        const f = m.cutawayFactor;
        const sf = f * f * (3 - 2 * f);
        if (f <= 0.001) {
          m.cutawayFactor = 0;
          m.roofGroup.position.y = m.baseRoofY;
          m.roofGroup.visible = true;
          for (const rm of m.roofFadeMaterials) {
            rm.transparent = false;
            rm.opacity = 1;
            rm.depthWrite = true;
            rm.needsUpdate = true;
          }
          m.frontWallsGroup.scale.y = 1;
          m.interiorGroup.visible = false;
        } else {
          m.interiorGroup.visible = f > 0.01;
          m.frontWallsGroup.scale.y = 1.0 - sf * (1.0 - 1.1 / 3.3);
          m.roofGroup.position.y = m.baseRoofY + sf * 2.0;
          const op = 1 - sf;
          m.roofGroup.visible = op >= 0.02;
          for (const rm of m.roofFadeMaterials) {
            if (!rm.transparent) {
              rm.transparent = true;
              rm.depthWrite = false;
              rm.needsUpdate = true;
            }
            rm.opacity = op;
          }
        }
      }
      if (m.cutawayFactor > 0.05 && dist < bestD) { bestD = dist; openMarket = m; }
      if (npcPositions) updateHingedDoors(m.doors, npcPositions, dt);
    }

    if (openMarket && nightF > 0.05) {
      const s = openMarket.cutawayFactor * nightF;
      this.lightCheckout.visible = this.lightAisles.visible = this.lightFridge.visible = true;
      this.lightCheckout.position.copy(openMarket.meta.checkoutQueueSlots[0]).setY(openMarket.y + 2.8);
      this.lightCheckout.intensity = 2.2 * s;
      this.lightAisles.position.copy(openMarket.meta.aisleSlots[1]).setY(openMarket.y + 2.9);
      this.lightAisles.intensity = 2.6 * s;
      this.lightFridge.position.copy(openMarket.meta.fridgeSlot).setY(openMarket.y + 2.6);
      this.lightFridge.intensity = 2.1 * s;
    } else {
      for (const l of [this.lightCheckout, this.lightAisles, this.lightFridge]) {
        l.intensity = 0;
        l.visible = false;
      }
    }
    return autoCleared;
  }
}
