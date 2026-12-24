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

  // 2. Dark weathered Arctic timber planks
  const [timberCanvas, tCtx] = makeCanvas(256);
  tCtx.fillStyle = '#5c4130';
  tCtx.fillRect(0, 0, 256, 256);
  const plankCount = 8;
  const plankH = 256 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y = p * plankH;
    const tone = 72 + Math.floor(Math.random() * 26);
    tCtx.fillStyle = `rgb(${tone + 18}, ${tone}, ${tone - 16})`;
    tCtx.fillRect(0, y + 1, 256, plankH - 2);
    for (let g = 0; g < 16; g++) {
      tCtx.fillStyle =
        g % 2 === 0 ? 'rgba(32, 20, 12, 0.18)' : 'rgba(180, 148, 118, 0.08)';
      tCtx.fillRect(0, y + Math.random() * plankH, 256, 1.5);
    }
    tCtx.fillStyle = 'rgba(18, 12, 8, 0.72)';
    tCtx.fillRect(0, y, 256, 2);
  }
  const timber = new THREE.CanvasTexture(timberCanvas);
  timber.wrapS = timber.wrapT = THREE.RepeatWrapping;
  timber.colorSpace = THREE.SRGBColorSpace;

  // 2b. Warm polished interior cabin floorboards
  const [floorCanvas, fCtx] = makeCanvas(256);
  fCtx.fillStyle = '#7e593d';
  fCtx.fillRect(0, 0, 256, 256);
  const fPlanks = 10;
  const fH = 256 / fPlanks;
  for (let p = 0; p < fPlanks; p++) {
    const y = p * fH;
    const tone = 112 + Math.floor(Math.random() * 24);
    fCtx.fillStyle = `rgb(${tone + 22}, ${tone - 6}, ${tone - 32})`;
    fCtx.fillRect(0, y + 1, 256, fH - 2);
    fCtx.fillStyle = 'rgba(42, 24, 12, 0.52)';
    fCtx.fillRect(0, y, 256, 1.6);
    // Vertical plank butt joint
    const jointX = ((p * 83 + 40) % 220) + 18;
    fCtx.fillRect(jointX, y, 1.5, fH);
  }
  const interiorFloor = new THREE.CanvasTexture(floorCanvas);
  interiorFloor.wrapS = interiorFloor.wrapT = THREE.RepeatWrapping;
  interiorFloor.repeat.set(2, 2);
  interiorFloor.colorSpace = THREE.SRGBColorSpace;

  // 2c. Stitched Wool Hearth Rug (Carpet Lv.2)
  const [r2Canvas, r2Ctx] = makeCanvas(256);
  r2Ctx.fillStyle = '#7c2f2a';
  r2Ctx.fillRect(0, 0, 256, 256);
  r2Ctx.strokeStyle = '#d49a52';
  r2Ctx.lineWidth = 14;
  r2Ctx.strokeRect(18, 18, 220, 220);
  r2Ctx.strokeStyle = '#e5cfab';
  r2Ctx.lineWidth = 4;
  r2Ctx.strokeRect(36, 36, 184, 184);
  // Center diamond motif
  r2Ctx.fillStyle = '#c88b43';
  r2Ctx.beginPath();
  r2Ctx.moveTo(128, 66);
  r2Ctx.lineTo(190, 128);
  r2Ctx.lineTo(128, 190);
  r2Ctx.lineTo(66, 128);
  r2Ctx.closePath();
  r2Ctx.fill();
  r2Ctx.fillStyle = '#334d63';
  r2Ctx.beginPath();
  r2Ctx.moveTo(128, 92);
  r2Ctx.lineTo(164, 128);
  r2Ctx.lineTo(128, 164);
  r2Ctx.lineTo(92, 128);
  r2Ctx.closePath();
  r2Ctx.fill();
  const rugTier2 = new THREE.CanvasTexture(r2Canvas);
  rugTier2.colorSpace = THREE.SRGBColorSpace;

  // 2d. Ornate Lodge Carpet (Carpet Lv.3)
  const [r3Canvas, r3Ctx] = makeCanvas(256);
  r3Ctx.fillStyle = '#5a1e24';
  r3Ctx.fillRect(0, 0, 256, 256);
  r3Ctx.strokeStyle = '#e6b15c';
  r3Ctx.lineWidth = 12;
  r3Ctx.strokeRect(14, 14, 228, 228);
  r3Ctx.strokeStyle = '#254257';
  r3Ctx.lineWidth = 10;
  r3Ctx.strokeRect(32, 32, 192, 192);
  r3Ctx.strokeStyle = '#f2d9a8';
  r3Ctx.lineWidth = 3;
  r3Ctx.strokeRect(48, 48, 160, 160);
  // Ornate medallion
  r3Ctx.fillStyle = '#d99a44';
  r3Ctx.beginPath();
  r3Ctx.arc(128, 128, 46, 0, Math.PI * 2);
  r3Ctx.fill();
  r3Ctx.fillStyle = '#75252b';
  r3Ctx.beginPath();
  r3Ctx.arc(128, 128, 30, 0, Math.PI * 2);
  r3Ctx.fill();
  r3Ctx.fillStyle = '#f3dcb0';
  r3Ctx.beginPath();
  r3Ctx.arc(128, 128, 12, 0, Math.PI * 2);
  r3Ctx.fill();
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
    softParticle
  };
}
