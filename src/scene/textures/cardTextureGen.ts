import * as THREE from 'three';
import { CardColor, CardValue, WildColor } from '@/types/game';

const COLOR_HEX: Record<WildColor, { base: string; dark: string; light: string }> = {
  red: { base: '#DC2626', dark: '#7F1D1D', light: '#FCA5A5' },
  blue: { base: '#2563EB', dark: '#1E3A8A', light: '#93C5FD' },
  green: { base: '#059669', dark: '#064E3B', light: '#6EE7B7' },
  yellow: { base: '#D97706', dark: '#78350F', light: '#FDE68A' },
  wild: { base: '#18181B', dark: '#09090B', light: '#FF6B00' },
};

const textureCache = new Map<string, THREE.CanvasTexture>();

function getSymbolText(value: CardValue): string {
  switch (value) {
    case 'skip': return '⊘';
    case 'reverse': return '⇄';
    case 'draw2': return '+2';
    case 'wild': return 'W';
    case 'wild4': return '+4';
    case 'wild_sniper': return '⌖+4';
    case 'k_shield': return '⛨';
    case 'mass_discard': return '❖';
    default: return value;
  }
}

/** Ícones de acessibilidade para Modo Daltônico nos cantos */
function drawColorblindIcon(
  ctx: CanvasRenderingContext2D,
  color: WildColor,
  x: number,
  y: number,
  size: number
) {
  if (color === 'wild') return;
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0A0A0C';
  ctx.lineWidth = 4;
  ctx.beginPath();

  if (color === 'red') {
    // Círculo
    ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
  } else if (color === 'blue') {
    // Triângulo
    ctx.moveTo(x, y - size * 0.55);
    ctx.lineTo(x + size * 0.55, y + size * 0.45);
    ctx.lineTo(x - size * 0.55, y + size * 0.45);
    ctx.closePath();
  } else if (color === 'green') {
    // Quadrado
    ctx.rect(x - size * 0.45, y - size * 0.45, size * 0.9, size * 0.9);
  } else if (color === 'yellow') {
    // Estrela 5 pontas
    for (let i = 0; i < 5; i++) {
      const outerAngle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const innerAngle = outerAngle + Math.PI / 5;
      const ox = x + Math.cos(outerAngle) * size * 0.58;
      const oy = y + Math.sin(outerAngle) * size * 0.58;
      const ix = x + Math.cos(innerAngle) * size * 0.25;
      const iy = y + Math.sin(innerAngle) * size * 0.25;
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
      ctx.lineTo(ix, iy);
    }
    ctx.closePath();
  }

  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function getCardFrontTexture(
  color: WildColor,
  value: CardValue,
  colorblindMode: boolean
): THREE.CanvasTexture {
  const cacheKey = `front_${color}_${value}_${colorblindMode ? 'cb' : 'std'}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const W = 1024;
  const H = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const palette = COLOR_HEX[color];

  // Borda branca laminada externa
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, 0, 0, W, H, 76);
  ctx.fill();

  // Corpo colorido com gradiente sofisticado
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, palette.base);
  grad.addColorStop(1, palette.dark);
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 52);
  ctx.fill();

  // Micro-textura halftone sutil K-Pixel Lab no fundo da carta
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  for (let gx = 64; gx < W - 64; gx += 28) {
    for (let gy = 64; gy < H - 64; gy += 28) {
      ctx.beginPath();
      ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Oval central clássico inclinado com sombra interna e relevo
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;

  ctx.beginPath();
  ctx.ellipse(0, 0, 340, 520, 0, 0, Math.PI * 2);
  ctx.fillStyle = color === 'wild' ? '#121216' : 'rgba(255, 255, 255, 0.14)';
  ctx.fill();
  ctx.lineWidth = 22;
  ctx.strokeStyle = color === 'wild' ? '#FF6B00' : '#FFFFFF';
  ctx.stroke();

  // Quadrantes coloridos no centro para Coringas
  if (color === 'wild') {
    const quadColors = ['#DC2626', '#2563EB', '#059669', '#D97706'];
    quadColors.forEach((qc, idx) => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 220, (idx * Math.PI) / 2, ((idx + 1) * Math.PI) / 2);
      ctx.closePath();
      ctx.fillStyle = qc;
      ctx.globalAlpha = 0.28;
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Símbolo central em destaque com contorno escuro
  const symbol = getSymbolText(value);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${symbol.length > 2 ? 230 : 340}px "Space Grotesk", sans-serif`;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 12;
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#0A0A0C';
  ctx.strokeText(symbol, W / 2, H / 2 + 12);
  ctx.fillStyle = color === 'wild' ? '#FF6B00' : '#FFFFFF';
  ctx.fillText(symbol, W / 2, H / 2 + 12);
  ctx.restore();

  // Números/símbolos nos 4 cantos (leitura perfeita no leque)
  const cornerPositions = [
    { x: 130, y: 155 },
    { x: W - 130, y: 155 },
    { x: 130, y: H - 155 },
    { x: W - 130, y: H - 155 },
  ];

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${symbol.length > 2 ? 78 : 108}px "Space Grotesk", sans-serif`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#0A0A0C';
  ctx.fillStyle = '#FFFFFF';

  cornerPositions.forEach((pos, idx) => {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    if (idx >= 2) ctx.rotate(Math.PI);
    ctx.strokeText(symbol, 0, 0);
    ctx.fillText(symbol, 0, 0);
    if (colorblindMode) {
      drawColorblindIcon(ctx, color, 0, 82, 42);
    }
    ctx.restore();
  });
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  textureCache.set(cacheKey, texture);
  return texture;
}

export function getCardBackTexture(): THREE.CanvasTexture {
  const cacheKey = 'kuno_back_v1';
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const W = 1024;
  const H = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Fundo preto fosco K-Pixel Lab
  ctx.fillStyle = '#0A0A0C';
  drawRoundedRect(ctx, 0, 0, W, H, 76);
  ctx.fill();

  // Moldura interna laranja vibrante
  ctx.strokeStyle = '#FF6B00';
  ctx.lineWidth = 22;
  drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 48);
  ctx.stroke();

  // Padrão de micro-bolinhas (halftone)
  ctx.fillStyle = 'rgba(255, 107, 0, 0.12)';
  for (let gx = 80; gx < W - 80; gx += 26) {
    for (let gy = 80; gy < H - 80; gy += 26) {
      ctx.beginPath();
      ctx.arc(gx, gy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Oval central brilhante
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.shadowColor = '#FF6B00';
  ctx.shadowBlur = 48;
  ctx.beginPath();
  ctx.ellipse(0, 0, 320, 490, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#18181D';
  ctx.fill();
  ctx.lineWidth = 24;
  ctx.strokeStyle = '#FF6B00';
  ctx.stroke();
  ctx.restore();

  // Logo K-UNO central
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.18);
  ctx.font = '900 185px "Space Grotesk", sans-serif';
  ctx.shadowColor = 'rgba(255, 107, 0, 0.7)';
  ctx.shadowBlur = 35;
  ctx.fillStyle = '#FF6B00';
  ctx.fillText('K-UNO', 0, -10);

  ctx.font = '700 44px "Outfit", sans-serif';
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('K-PIXEL LAB', 0, 110);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  textureCache.set(cacheKey, texture);
  return texture;
}
