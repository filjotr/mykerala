import * as THREE from 'three';

/**
 * Procedural PBR Textures (Color, Normal, Roughness, Alpha & Liveries)
 * Zero external image dependencies — works offline & on Render reliably.
 */
export function createKeralaTextures() {
  return {
    grass: makeGrassTexture(),
    terrainNormal: makeNoiseNormalMap(256, 28, 42, 2.2),
    lateriteSoil: makeLateriteTexture(),
    stonePaving: makeStonePavingTexture(),
    stoneNormal: makeStoneNormalMap(),
    terracottaTile: makeTerracottaTileTexture(),
    wood: makeWoodTexture(),
    waterBump: makeWaterRippleTexture(),
    road: makeRoadTexture(),
    concrete: makeConcreteTexture(),
    concreteNormal: makeNoiseNormalMap(256, 6, 6, 3.0),
    kochiMetroLivery: makeKochiMetroLiveryTexture(),
    kasavuFabric: makeKasavuTexture(),
    kasavuZariAlpha: makeZariPatternTexture(),
    skinNormal: makeNoiseNormalMap(128, 4, 4, 0.9),
    hairAlpha: makeHairAlphaTexture(),
    glowSprite: makeGlowSpriteTexture(),
    waterfall: makeWaterfallTexture(false),
    waterfallFoam: makeWaterfallTexture(true)
  };
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeNoiseNormalMap(size = 256, repX = 4, repY = 4, strength = 2.0) {
  const { canvas, ctx } = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const heights = new Float32Array(size * size);
  for (let i = 0; i < heights.length; i++) {
    heights[i] = Math.random();
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.floor(((nx / len) * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.floor(((ny / len) * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.floor(((nz / len) * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, repX, repY, false);
}

function makeGrassTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#25441f';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle laterite soil patches mixed with tropical Kerala grass
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 8 + Math.random() * 20;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(110, 58, 32, 0.35)');
    grad.addColorStop(1, 'rgba(110, 58, 32, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shades = ['#1e3a18', '#2e5525', '#36612a', '#4a3d24', '#3f6212'];
    ctx.fillStyle = shades[i % shades.length];
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 4);
  }
  return finalizeTexture(canvas, 28, 42, true);
}

function makeLateriteTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#7c3621';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(180, 90, 50, 0.25)' : 'rgba(55, 22, 12, 0.28)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  return finalizeTexture(canvas, 8, 8, true);
}

function makeStonePavingTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#6f5542';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const cellW = 256 / cols;
  const cellH = 256 / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offset;
      const y = r * cellH;
      const tone = 92 + Math.floor(Math.random() * 32);
      ctx.fillStyle = `rgb(${tone + 18}, ${tone}, ${tone - 16})`;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
    }
  }

  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return finalizeTexture(canvas, 10, 12, true);
}

function makeStoneNormalMap() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 4;
  const cellW = 256 / cols;
  const cellH = 256 / rows;
  ctx.strokeStyle = 'rgb(80, 80, 220)';
  ctx.lineWidth = 3;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.strokeRect(c * cellW + offset + 1, r * cellH + 1, cellW - 2, cellH - 2);
    }
  }
  return finalizeTexture(canvas, 10, 12, false);
}

function makeTerracottaTileTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#8b2f13';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 10;
  const cols = 8;
  const w = 256 / cols;
  const h = 256 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * w;
      const y = r * h;
      const grad = ctx.createLinearGradient(x, y, x + w, y);
      grad.addColorStop(0, '#6e210b');
      grad.addColorStop(0.5, '#b8421b');
      grad.addColorStop(1, '#5a1a08');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
    }
  }
  return finalizeTexture(canvas, 4, 3, true);
}

function makeWoodTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#4e2914';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(28, 12, 5, 0.28)' : 'rgba(130, 74, 38, 0.16)';
    ctx.fillRect(0, Math.random() * 256, 256, 1 + Math.random() * 3);
  }
  return finalizeTexture(canvas, 2, 2, true);
}

function makeWaterRippleTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rx = 8 + Math.random() * 22;
    const ry = 2 + Math.random() * 5;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, rx);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)');
    grad.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return finalizeTexture(canvas, 18, 24, false);
}

function makeRoadTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#302f2e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return finalizeTexture(canvas, 1, 8, true);
}

function makeConcreteTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#cbd5e1');
  grad.addColorStop(0.7, '#94a3b8');
  grad.addColorStop(1, '#57534e'); // Subtle base weathering/moisture stain
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(30,41,59,0.09)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Vertical rain streak weathering
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = 'rgba(30, 41, 59, 0.08)';
    ctx.fillRect(Math.random() * 256, Math.random() * 140, 2, 40 + Math.random() * 90);
  }
  return finalizeTexture(canvas, 1, 1, true);
}

function makeKochiMetroLiveryTexture() {
  const { canvas, ctx } = makeCanvas(512, 256);
  // Crisp white upper train body
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  // Kochi Metro aqua-teal lower skirt
  ctx.fillStyle = '#0d9488';
  ctx.fillRect(0, 182, 512, 74);

  // Signature Kochi Metro blue-green wave stripe
  ctx.beginPath();
  ctx.moveTo(0, 178);
  for (let x = 0; x <= 512; x += 16) {
    const y = 172 + Math.sin((x / 512) * Math.PI * 4) * 9;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(512, 194);
  ctx.lineTo(0, 194);
  ctx.closePath();
  const waveGrad = ctx.createLinearGradient(0, 0, 512, 0);
  waveGrad.addColorStop(0, '#0284c7');
  waveGrad.addColorStop(0.5, '#14b8a6');
  waveGrad.addColorStop(1, '#22c55e');
  ctx.fillStyle = waveGrad;
  ctx.fill();

  // Thin silver accent stripe
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 56, 512, 4);

  // Vertical recessed door seam lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 3;
  [128, 256, 384].forEach((dx) => {
    ctx.beginPath();
    ctx.moveTo(dx, 52);
    ctx.lineTo(dx, 240);
    ctx.stroke();
  });

  return finalizeTexture(canvas, 1, 1, true);
}

function makeKasavuTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#fbf4e4';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = 'rgba(180, 155, 115, 0.14)';
    ctx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 4) {
    ctx.fillStyle = 'rgba(180, 155, 115, 0.08)';
    ctx.fillRect(x, 0, 1, 256);
  }
  // Gold zari kasavu bands
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 206, 256, 28);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(0, 214, 256, 8);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 202, 256, 4);
  ctx.fillRect(0, 234, 256, 4);

  return finalizeTexture(canvas, 1, 1, true);
}

function makeZariPatternTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#fef08a';
  for (let x = 0; x < 128; x += 16) {
    ctx.fillRect(x, 12, 8, 104);
  }
  return finalizeTexture(canvas, 3, 1, true);
}

function makeHairAlphaTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 2; x < 126; x += 3) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 2, 128);
  }
  return finalizeTexture(canvas, 1, 1, false);
}

function makeGlowSpriteTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 240, 190, 1)');
  grad.addColorStop(0.28, 'rgba(255, 175, 65, 0.65)');
  grad.addColorStop(0.65, 'rgba(255, 120, 20, 0.18)');
  grad.addColorStop(1, 'rgba(255, 100, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTexture(canvas, 1, 1, true);
}

function makeWaterfallTexture(foamOnly = false) {
  const { canvas, ctx } = makeCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  if (!foamOnly) {
    const baseGrad = ctx.createLinearGradient(0, 0, 256, 0);
    baseGrad.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
    baseGrad.addColorStop(0.2, 'rgba(125, 211, 252, 0.85)');
    baseGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.95)');
    baseGrad.addColorStop(0.8, 'rgba(125, 211, 252, 0.85)');
    baseGrad.addColorStop(1, 'rgba(56, 189, 248, 0.25)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 256, 512);
  }

  const streakCount = foamOnly ? 160 : 240;
  for (let i = 0; i < streakCount; i++) {
    const x = 16 + Math.random() * 224;
    const y = Math.random() * 512;
    const w = 1.5 + Math.random() * (foamOnly ? 5 : 4);
    const h = 28 + Math.random() * 95;
    const alpha = foamOnly ? 0.25 + Math.random() * 0.55 : 0.2 + Math.random() * 0.5;
    ctx.fillStyle = i % 3 === 0 ? `rgba(255, 255, 255, ${alpha})` : `rgba(186, 230, 253, ${alpha})`;
    ctx.fillRect(x, y, w, h);
    if (y + h > 512) {
      ctx.fillRect(x, y - 512, w, h);
    }
  }

  return finalizeTexture(canvas, 1, 1.5, true);
}
