import * as THREE from 'three';

export type HouseTier = 'small' | 'medium' | 'large';

export interface HouseTierSpec {
  tier: HouseTier;
  label: string;
  shortLabel: string;
  rooms: number;
  plotW: number;
  plotD: number;
  bodyW: number;
  bodyD: number;
  bodyOffsetX: number; // body center offset inside plot so yard/carport fit cleanly
  bodyOffsetZ: number;
  minResidents: number;
  maxResidents: number;
  carSlots: number;
  bedCount: number;
  hasCourtyard: boolean;
  hasHujra: boolean;
}

export const HOUSE_TIER_SPECS: Record<HouseTier, HouseTierSpec> = {
  small: {
    tier: 'small',
    label: 'Small Hunza Cottage',
    shortLabel: 'Small (10×10m)',
    rooms: 2,
    plotW: 10,
    plotD: 10,
    bodyW: 5.8,
    bodyD: 5.4,
    bodyOffsetX: -1.4,
    bodyOffsetZ: -1.3,
    minResidents: 2,
    maxResidents: 3,
    carSlots: 1,
    bedCount: 1,
    hasCourtyard: false,
    hasHujra: false
  },
  medium: {
    tier: 'medium',
    label: 'Medium Hunza Family Home',
    shortLabel: 'Medium (14×14m)',
    rooms: 4,
    plotW: 14,
    plotD: 14,
    bodyW: 8.0,
    bodyD: 7.4,
    bodyOffsetX: -0.2,
    bodyOffsetZ: -1.4,
    minResidents: 4,
    maxResidents: 6,
    carSlots: 1,
    bedCount: 2,
    hasCourtyard: true,
    hasHujra: false
  },
  large: {
    tier: 'large',
    label: 'Large Hunza Courtyard Compound',
    shortLabel: 'Large (18×16m)',
    rooms: 6,
    plotW: 18,
    plotD: 16,
    bodyW: 10.6,
    bodyD: 8.6,
    bodyOffsetX: -0.6,
    bodyOffsetZ: -2.0,
    minResidents: 7,
    maxResidents: 10,
    carSlots: 2,
    bedCount: 3,
    hasCourtyard: true,
    hasHujra: true
  }
};

export interface HunzaMaterialPalette {
  stonePlinth: THREE.MeshStandardMaterial;
  mudPlaster: THREE.MeshStandardMaterial;
  deodarTimber: THREE.MeshStandardMaterial;
  carvedTimber: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  plankFloor: THREE.MeshStandardMaterial;
  stonePaver: THREE.MeshStandardMaterial;
  bukhariIron: THREE.MeshStandardMaterial;
  fireboxGlow: THREE.MeshStandardMaterial;
  crimsonRug: THREE.MeshStandardMaterial;
  counterStone: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  skylightGlass: THREE.MeshStandardMaterial;
  lawnGrass: THREE.MeshStandardMaterial;
  apricotBlossom: THREE.MeshStandardMaterial;
  shrubGreen: THREE.MeshStandardMaterial;
  bedLinen: THREE.MeshStandardMaterial;
  bedBlanket: THREE.MeshStandardMaterial;
  sofaFabric: THREE.MeshStandardMaterial;
  cushionAccent: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  ceramicMat: THREE.MeshStandardMaterial;
}

function makeRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8F2D2D';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#E6C79C';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.strokeStyle = '#2B2320';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 92, 92);
  // Traditional geometric Hunza diamond medallion
  ctx.fillStyle = '#D99A4E';
  ctx.beginPath();
  ctx.moveTo(64, 30);
  ctx.lineTo(96, 64);
  ctx.lineTo(64, 98);
  ctx.lineTo(32, 64);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6E1E1E';
  ctx.beginPath();
  ctx.moveTo(64, 44);
  ctx.lineTo(82, 64);
  ctx.lineTo(64, 84);
  ctx.lineTo(46, 64);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#A8794C';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(65,38,18,0.12)' : 'rgba(255,230,195,0.06)';
    ctx.fillRect(0, y, 128, 15);
    ctx.fillStyle = 'rgba(55,32,14,0.32)';
    ctx.fillRect(0, y + 15, 128, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSlateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4A525A';
  ctx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 16;
    for (let col = -1; col < 5; col++) {
      const shade = 68 + ((row * 17 + col * 31) & 15);
      ctx.fillStyle = `rgb(${shade}, ${shade + 7}, ${shade + 14})`;
      ctx.fillRect(col * 32 + off + 1, row * 16 + 1, 30, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHunzaMaterials(): HunzaMaterialPalette {
  const rugTex = makeRugTexture();
  const plankTex = makePlankTexture();
  const slateTex = makeSlateTexture();

  return {
    stonePlinth: new THREE.MeshStandardMaterial({ color: 0x8e8b82, roughness: 0.92, metalness: 0.04 }),
    mudPlaster: new THREE.MeshStandardMaterial({ color: 0xeae3d5, roughness: 0.88 }),
    deodarTimber: new THREE.MeshStandardMaterial({ color: 0x7a5033, roughness: 0.82 }),
    carvedTimber: new THREE.MeshStandardMaterial({ color: 0x8f5e3a, roughness: 0.78 }),
    slateRoof: new THREE.MeshStandardMaterial({ map: slateTex, color: 0x5c6670, roughness: 0.78, metalness: 0.08 }),
    plankFloor: new THREE.MeshStandardMaterial({ map: plankTex, color: 0xb8895a, roughness: 0.76 }),
    stonePaver: new THREE.MeshStandardMaterial({
      color: 0xa8a296,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    }),
    bukhariIron: new THREE.MeshStandardMaterial({ color: 0x232629, roughness: 0.48, metalness: 0.65 }),
    fireboxGlow: new THREE.MeshStandardMaterial({
      color: 0xffa64d,
      emissive: 0xff8c24,
      emissiveIntensity: 2.8,
      roughness: 0.25
    }),
    crimsonRug: new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.92 }),
    counterStone: new THREE.MeshStandardMaterial({ color: 0xd6d1c7, roughness: 0.52 }),
    windowGlass: new THREE.MeshStandardMaterial({
      color: 0xcbe4f5,
      emissive: 0xffd28a,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.35
    }),
    skylightGlass: new THREE.MeshStandardMaterial({
      color: 0xdaf0ff,
      emissive: 0xffe4b0,
      emissiveIntensity: 0.28,
      roughness: 0.15,
      transparent: true,
      opacity: 0.82
    }),
    lawnGrass: new THREE.MeshStandardMaterial({ color: 0x5d8f46, roughness: 0.92 }),
    apricotBlossom: new THREE.MeshStandardMaterial({ color: 0xf0bcc8, roughness: 0.82 }),
    shrubGreen: new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.88 }),
    bedLinen: new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.88 }),
    bedBlanket: new THREE.MeshStandardMaterial({ color: 0xa63c34, roughness: 0.9 }),
    sofaFabric: new THREE.MeshStandardMaterial({ color: 0xd8cbb8, roughness: 0.86 }),
    cushionAccent: new THREE.MeshStandardMaterial({ color: 0xb54438, roughness: 0.85 }),
    lampGlow: new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: 0xffbe5c,
      emissiveIntensity: 2.2,
      roughness: 0.3
    }),
    ceramicMat: new THREE.MeshStandardMaterial({ color: 0xc87a52, roughness: 0.6 })
  };
}

export const FLOWER_COLORS = [0xe8922d, 0xc93b4b, 0xe8a6b8, 0xf4f1ea];
