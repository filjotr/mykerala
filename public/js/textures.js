import * as THREE from 'three';

/**
 * Procedural PBR-style Canvas Textures (Color + Bump maps + Soft Glow Sprites)
 * Gives Kerala terrain, stone courtyards, Mangalore roof tiles, teak wood,
 * water ripples, and kasavu fabric realistic surface grain without external files.
 */
export function createKeralaTextures() {
  return {
    grass: makeGrassTexture(),
    stonePaving: makeStonePavingTexture(),
    terracottaTile: makeTerracottaTileTexture(),
    wood: makeWoodTexture(),
    waterBump: makeWaterRippleTexture(),
    road: makeRoadTexture(),
    kasavuFabric: makeKasavuTexture(),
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

function makeGrassTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#25441f';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shades = ['#1e3a18', '#2e5525', '#36612a', '#4a3d24'];
    ctx.fillStyle = shades[i % shades.length];
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 4);
  }
  return finalizeTexture(canvas, 28, 42, true);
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

  // Mineral grain speckles
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return finalizeTexture(canvas, 10, 12, true);
}

function makeTerracottaTileTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#8b2f13';
  ctx.fillRect(0, 0, 256, 256);

  // Overlapping curved clay Mangalore tiles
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
  ctx.fillStyle = '#333130';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return finalizeTexture(canvas, 1, 8, true);
}

function makeKasavuTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#fbf4e4';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle woven cotton lines
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = 'rgba(180, 155, 115, 0.12)';
    ctx.fillRect(0, y, 256, 1);
  }
  // Golden zari kasavu bands at bottom
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 206, 256, 28);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(0, 214, 256, 8);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 202, 256, 4);
  ctx.fillRect(0, 234, 256, 4);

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

  // Vertical rushing water streaks & frothy foam ribbons
  const streakCount = foamOnly ? 160 : 240;
  for (let i = 0; i < streakCount; i++) {
    const x = 16 + Math.random() * 224;
    const y = Math.random() * 512;
    const w = 1.5 + Math.random() * (foamOnly ? 5 : 4);
    const h = 28 + Math.random() * 95;
    const alpha = foamOnly ? 0.25 + Math.random() * 0.55 : 0.2 + Math.random() * 0.5;
    ctx.fillStyle = i % 3 === 0 ? `rgba(255, 255, 255, ${alpha})` : `rgba(186, 230, 253, ${alpha})`;
    ctx.fillRect(x, y, w, h);
    // Wrap seamlessly vertically
    if (y + h > 512) {
      ctx.fillRect(x, y - 512, w, h);
    }
  }

  return finalizeTexture(canvas, 1, 1.5, true);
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
