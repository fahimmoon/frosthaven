import * as THREE from 'three';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export interface ProceduralTextures {
  snow: THREE.CanvasTexture;
  timber: THREE.CanvasTexture;
  interiorFloor: THREE.CanvasTexture;
  rugTier2: THREE.CanvasTexture;
  rugTier3: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  metal: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
}

export function createProceduralTextures(): ProceduralTextures {
  // 1. Wind-scoured snow grain texture
  const [snowCanvas, sCtx] = makeCanvas(256);
  sCtx.fillStyle = '#e8f1f8';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 14 + Math.random() * 44;
    const h = 2 + Math.random() * 4;
    const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(170,196,218,0.16)';
    sCtx.fillStyle = shade;
    sCtx.fillRect(x, y, w, h);
  }
  const snow = new THREE.CanvasTexture(snowCanvas);
  snow.wrapS = snow.wrapT = THREE.RepeatWrapping;
  snow.repeat.set(16, 16);
  snow.colorSpace = THREE.SRGBColorSpace;

  // 2. Modern Nordic vertical cedar & architectural timber slats
  const [timberCanvas, tCtx] = makeCanvas(256);
  tCtx.fillStyle = '#8b6548';
  tCtx.fillRect(0, 0, 256, 256);
  const plankCount = 12;
  const plankW = 256 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const x = p * plankW;
    const tone = 118 + Math.floor(Math.random() * 22);
    tCtx.fillStyle = `rgb(${tone + 26}, ${tone - 4}, ${tone - 34})`;
    tCtx.fillRect(x + 1.5, 0, plankW - 3, 256);
    for (let g = 0; g < 10; g++) {
      tCtx.fillStyle =
        g % 2 === 0 ? 'rgba(42, 26, 14, 0.12)' : 'rgba(225, 195, 160, 0.08)';
      tCtx.fillRect(x + 2 + Math.random() * (plankW - 4), 0, 1.4, 256);
    }
    // Crisp dark architectural shadow gap between vertical cedar battens
    tCtx.fillStyle = 'rgba(20, 16, 14, 0.65)';
    tCtx.fillRect(x, 0, 2, 256);
  }
  const timber = new THREE.CanvasTexture(timberCanvas);
  timber.wrapS = timber.wrapT = THREE.RepeatWrapping;
  timber.colorSpace = THREE.SRGBColorSpace;

  // 2b. Light Scandinavian White-Oak Wide Plank Interior Floor
  const [floorCanvas, fCtx] = makeCanvas(256);
  fCtx.fillStyle = '#c8aa86';
  fCtx.fillRect(0, 0, 256, 256);
  const fPlanks = 8;
  const fH = 256 / fPlanks;
  for (let p = 0; p < fPlanks; p++) {
    const y = p * fH;
    const tone = 186 + Math.floor(Math.random() * 18);
    fCtx.fillStyle = `rgb(${tone + 14}, ${tone - 10}, ${tone - 36})`;
    fCtx.fillRect(0, y + 1, 256, fH - 1.5);
    // Subtle light oak grain streaks
    for (let g = 0; g < 8; g++) {
      fCtx.fillStyle = g % 2 === 0 ? 'rgba(130, 98, 66, 0.08)' : 'rgba(255, 245, 232, 0.09)';
      fCtx.fillRect(0, y + 3 + Math.random() * (fH - 6), 256, 1.4);
    }
    fCtx.fillStyle = 'rgba(92, 68, 46, 0.28)';
    fCtx.fillRect(0, y, 256, 1.2);
    const jointX = ((p * 89 + 44) % 210) + 22;
    fCtx.fillRect(jointX, y, 1.2, fH);
  }
  const interiorFloor = new THREE.CanvasTexture(floorCanvas);
  interiorFloor.wrapS = interiorFloor.wrapT = THREE.RepeatWrapping;
  interiorFloor.repeat.set(2, 2);
  interiorFloor.colorSpace = THREE.SRGBColorSpace;

  // 2c. Modern Nordic Geometric Woven Area Rug (Carpet Lv.2)
  const [r2Canvas, r2Ctx] = makeCanvas(256);
  r2Ctx.fillStyle = '#d9d3c7';
  r2Ctx.fillRect(0, 0, 256, 256);
  // Subtle woven linen texture
  for (let y = 0; y < 256; y += 4) {
    r2Ctx.fillStyle = y % 8 === 0 ? 'rgba(60, 68, 76, 0.06)' : 'rgba(255, 255, 255, 0.08)';
    r2Ctx.fillRect(0, y, 256, 2);
  }
  r2Ctx.strokeStyle = '#3c4a57';
  r2Ctx.lineWidth = 10;
  r2Ctx.strokeRect(18, 18, 220, 220);
  // Minimalist Scandinavian chevron/diamond lines
  r2Ctx.strokeStyle = '#c47a44';
  r2Ctx.lineWidth = 6;
  for (const cy of [76, 128, 180]) {
    r2Ctx.beginPath();
    r2Ctx.moveTo(40, cy);
    r2Ctx.lineTo(84, cy - 18);
    r2Ctx.lineTo(128, cy);
    r2Ctx.lineTo(172, cy - 18);
    r2Ctx.lineTo(216, cy);
    r2Ctx.stroke();
  }
  const rugTier2 = new THREE.CanvasTexture(r2Canvas);
  rugTier2.colorSpace = THREE.SRGBColorSpace;

  // 2d. Luxury Designer Abstract Loft Rug (Carpet Lv.3)
  const [r3Canvas, r3Ctx] = makeCanvas(256);
  r3Ctx.fillStyle = '#283644';
  r3Ctx.fillRect(0, 0, 256, 256);
  r3Ctx.fillStyle = '#374c5e';
  r3Ctx.fillRect(22, 22, 212, 212);
  // Warm terracotta & cream Bauhaus / Nordic color blocks
  r3Ctx.fillStyle = '#d8cfc0';
  r3Ctx.fillRect(36, 36, 118, 114);
  r3Ctx.fillStyle = '#b96942';
  r3Ctx.fillRect(142, 114, 78, 106);
  r3Ctx.strokeStyle = '#e5b869';
  r3Ctx.lineWidth = 5;
  r3Ctx.strokeRect(14, 14, 228, 228);
  r3Ctx.strokeStyle = '#f2ede4';
  r3Ctx.lineWidth = 4;
  r3Ctx.beginPath();
  r3Ctx.arc(128, 128, 42, 0, Math.PI * 2);
  r3Ctx.stroke();
  const rugTier3 = new THREE.CanvasTexture(r3Canvas);
  rugTier3.colorSpace = THREE.SRGBColorSpace;

  // 3. Rough-hewn slate stonework
  const [stoneCanvas, stCtx] = makeCanvas(256);
  stCtx.fillStyle = '#3c4854';
  stCtx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 28;
    let x = -offset;
    while (x < 256) {
      const w = 36 + Math.floor(Math.random() * 28);
      const v = 74 + Math.floor(Math.random() * 34);
      stCtx.fillStyle = `rgb(${v - 6}, ${v + 2}, ${v + 12})`;
      stCtx.fillRect(x + 2, r * rowH + 2, w - 4, rowH - 4);
      x += w;
    }
  }
  const stone = new THREE.CanvasTexture(stoneCanvas);
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  stone.colorSpace = THREE.SRGBColorSpace;

  // 4. Riveted cast-iron plate
  const [metalCanvas, mCtx] = makeCanvas(256);
  mCtx.fillStyle = '#313842';
  mCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    mCtx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    mCtx.fillRect(Math.random() * 256, Math.random() * 256, 18, 3);
  }
  mCtx.strokeStyle = 'rgba(12, 16, 22, 0.7)';
  mCtx.lineWidth = 3;
  mCtx.strokeRect(4, 4, 120, 120);
  mCtx.strokeRect(132, 4, 120, 120);
  mCtx.strokeRect(4, 132, 120, 120);
  mCtx.strokeRect(132, 132, 120, 120);
  mCtx.fillStyle = '#556170';
  for (const bx of [14, 114, 142, 242]) {
    for (const by of [14, 114, 142, 242]) {
      mCtx.beginPath();
      mCtx.arc(bx, by, 3.2, 0, Math.PI * 2);
      mCtx.fill();
    }
  }
  const metal = new THREE.CanvasTexture(metalCanvas);
  metal.wrapS = metal.wrapT = THREE.RepeatWrapping;
  metal.colorSpace = THREE.SRGBColorSpace;

  // 4b. Modern Arctic Asphalt Tarmac texture
  const [asphaltCanvas, aCtx] = makeCanvas(256);
  aCtx.fillStyle = '#252b33';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 26 + Math.floor(Math.random() * 32);
    aCtx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 9}, 0.55)`;
    aCtx.fillRect(x, y, 2.2, 2.2);
  }
  const asphalt = new THREE.CanvasTexture(asphaltCanvas);
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(6, 6);
  asphalt.colorSpace = THREE.SRGBColorSpace;

  // 4c. Architectural Cast Concrete Panel texture
  const [concCanvas, cCtx] = makeCanvas(256);
  cCtx.fillStyle = '#8e98a3';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) {
    cCtx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(30,40,52,0.05)';
    cCtx.fillRect(Math.random() * 256, Math.random() * 256, 16, 4);
  }
  cCtx.strokeStyle = 'rgba(42, 52, 64, 0.35)';
  cCtx.lineWidth = 2;
  cCtx.strokeRect(2, 2, 124, 124);
  cCtx.strokeRect(130, 2, 124, 124);
  cCtx.strokeRect(2, 130, 124, 124);
  cCtx.strokeRect(130, 130, 124, 124);
  // Subtle concrete formwork tie-holes
  cCtx.fillStyle = 'rgba(46, 56, 68, 0.42)';
  for (const tx of [22, 106, 150, 234]) {
    for (const ty of [22, 106, 150, 234]) {
      cCtx.beginPath();
      cCtx.arc(tx, ty, 2.2, 0, Math.PI * 2);
      cCtx.fill();
    }
  }
  const concrete = new THREE.CanvasTexture(concCanvas);
  concrete.wrapS = concrete.wrapT = THREE.RepeatWrapping;
  concrete.colorSpace = THREE.SRGBColorSpace;

  // 5. Soft radial particle sprite
  const [partCanvas, pCtx] = makeCanvas(64);
  const grad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, 64, 64);
  const softParticle = new THREE.CanvasTexture(partCanvas);

  return {
    snow,
    timber,
    interiorFloor,
    rugTier2,
    rugTier3,
    stone,
    metal,
    asphalt,
    concrete,
    softParticle
  };
}
