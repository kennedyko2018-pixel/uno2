import * as THREE from 'three';
import { CardValue, WildColor } from '@/types/game';

const COLOR_HEX: Record<WildColor, { base: string; dark: string }> = {
  red: { base: '#E11D48', dark: '#881337' },
  blue: { base: '#2563EB', dark: '#1E3A8A' },
  green: { base: '#059669', dark: '#064E3B' },
  yellow: { base: '#F59E0B', dark: '#92400E' },
  wild: { base: '#141419', dark: '#09090B' },
};

const textureCache = new Map<string, THREE.CanvasTexture>();

function getCornerText(value: CardValue): string {
  switch (value) {
    case 'skip': return '⊘';
    case 'reverse': return '⇄';
    case 'draw2': return '+2';
    case 'wild': return '';
    case 'wild4': return '+4';
    case 'wild_sniper': return '⌖+4';
    case 'k_shield': return '⛨';
    case 'mass_discard': return '❖';
    default: return value;
  }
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

function drawWildQuadWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  borderWidth: number
) {
  const quadColors = ['#E11D48', '#2563EB', '#059669', '#F59E0B'];
  ctx.save();
  ctx.translate(cx, cy);

  quadColors.forEach((qc, idx) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.ellipse(0, 0, rx, ry, 0, (idx * Math.PI) / 2, ((idx + 1) * Math.PI) / 2);
    ctx.closePath();
    ctx.fillStyle = qc;
    ctx.fill();
  });

  ctx.strokeStyle = '#121216';
  ctx.lineWidth = Math.max(2, borderWidth * 0.55);
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.lineTo(rx, 0);
  ctx.moveTo(0, -ry);
  ctx.lineTo(0, ry);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = borderWidth;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.restore();
}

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
  ctx.lineWidth = 2;
  ctx.beginPath();

  if (color === 'red') {
    ctx.arc(x, y, size * 0.48, 0, Math.PI * 2);
  } else if (color === 'blue') {
    ctx.moveTo(x, y - size * 0.52);
    ctx.lineTo(x + size * 0.52, y + size * 0.44);
    ctx.lineTo(x - size * 0.52, y + size * 0.44);
    ctx.closePath();
  } else if (color === 'green') {
    ctx.rect(x - size * 0.44, y - size * 0.44, size * 0.88, size * 0.88);
  } else if (color === 'yellow') {
    for (let i = 0; i < 5; i++) {
      const outerAngle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const innerAngle = outerAngle + Math.PI / 5;
      const ox = x + Math.cos(outerAngle) * size * 0.56;
      const oy = y + Math.sin(outerAngle) * size * 0.56;
      const ix = x + Math.cos(innerAngle) * size * 0.24;
      const iy = y + Math.sin(innerAngle) * size * 0.24;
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

function drawMiniCard(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  fill: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, -w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 11);
  ctx.fill();
  ctx.fillStyle = fill;
  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.restore();
}

function drawCenterArt(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  color: WildColor,
  value: CardValue
) {
  const palette = COLOR_HEX[color];
  const cx = W / 2;
  const cy = H / 2;

  ctx.save();

  if (value === 'draw2') {
    drawMiniCard(ctx, cx - 28, cy + 12, 68, 100, -0.22, palette.base);
    drawMiniCard(ctx, cx + 28, cy - 12, 68, 100, 0.16, palette.base);
    ctx.font = '900 60px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText('+2', cx, cy + 60);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+2', cx, cy + 60);
  } else if (value === 'wild4') {
    drawMiniCard(ctx, cx - 40, cy + 18, 58, 85, -0.32, '#E11D48');
    drawMiniCard(ctx, cx - 12, cy - 12, 58, 85, -0.1, '#2563EB');
    drawMiniCard(ctx, cx + 15, cy + 15, 58, 85, 0.12, '#059669');
    drawMiniCard(ctx, cx + 40, cy - 10, 58, 85, 0.3, '#F59E0B');
    ctx.font = '900 64px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText('+4', cx, cy + 68);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+4', cx, cy + 68);
  } else if (value === 'wild_sniper') {
    ctx.strokeStyle = '#FF6B00';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(cx, cy - 10, 65, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 88, cy - 10);
    ctx.lineTo(cx + 88, cy - 10);
    ctx.moveTo(cx, cy - 98);
    ctx.lineTo(cx, cy + 78);
    ctx.stroke();
    ctx.font = '900 58px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText('+4', cx, cy + 80);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+4', cx, cy + 80);
  } else if (value === 'skip') {
    ctx.strokeStyle = palette.base;
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.arc(cx, cy, 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 48, cy - 48);
    ctx.lineTo(cx + 48, cy + 48);
    ctx.stroke();
  } else if (value === 'reverse') {
    ctx.fillStyle = palette.base;
    ctx.strokeStyle = palette.base;
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 55, cy - 22);
    ctx.lineTo(cx + 48, cy - 22);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 68, cy - 22);
    ctx.lineTo(cx + 32, cy - 48);
    ctx.lineTo(cx + 32, cy + 3);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + 55, cy + 22);
    ctx.lineTo(cx - 48, cy + 22);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 68, cy + 22);
    ctx.lineTo(cx - 32, cy - 3);
    ctx.lineTo(cx - 32, cy + 48);
    ctx.closePath();
    ctx.fill();
  } else if (value === 'k_shield') {
    ctx.fillStyle = palette.base;
    ctx.strokeStyle = '#0A0A0C';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 75);
    ctx.lineTo(cx + 65, cy - 48);
    ctx.lineTo(cx + 55, cy + 22);
    ctx.quadraticCurveTo(cx, cy + 78, cx, cy + 82);
    ctx.quadraticCurveTo(cx, cy + 78, cx - 55, cy + 22);
    ctx.lineTo(cx - 65, cy - 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (value === 'mass_discard') {
    drawMiniCard(ctx, cx - 30, cy + 8, 55, 80, -0.25, palette.base);
    drawMiniCard(ctx, cx, cy - 5, 55, 80, 0, palette.dark);
    drawMiniCard(ctx, cx + 30, cy + 8, 55, 80, 0.25, palette.base);
  } else if (value === 'wild') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.42);
    drawWildQuadWheel(ctx, 0, 0, 145, 228, 9);
    ctx.restore();
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 175px "Space Grotesk", sans-serif';
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText(value, cx, cy + 7);
    ctx.fillStyle = palette.base;
    ctx.fillText(value, cx, cy + 7);
  }

  ctx.restore();
}

export function getCardFrontTexture(
  color: WildColor,
  value: CardValue,
  colorblindMode: boolean
): THREE.CanvasTexture {
  const cacheKey = `front_opt_${color}_${value}_${colorblindMode ? 'cb' : 'std'}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const W = 512;
  const H = 768;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const palette = COLOR_HEX[color];

  ctx.fillStyle = color === 'wild' ? '#272732' : '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, palette.base);
  grad.addColorStop(1, palette.dark);
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, 24, 24, W - 48, H - 48, 34);
  ctx.fill();

  const sheen = ctx.createRadialGradient(W * 0.3, H * 0.2, 20, W * 0.5, H * 0.5, W * 0.9);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  drawRoundedRect(ctx, 24, 24, W - 48, H - 48, 34);
  ctx.fill();

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.beginPath();
  ctx.ellipse(0, 0, 155, 240, 0, 0, Math.PI * 2);
  ctx.fillStyle = color === 'wild' ? '#121216' : '#FFFFFF';
  ctx.fill();
  if (color === 'wild') {
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#FF6B00';
    ctx.stroke();
  }
  ctx.restore();

  drawCenterArt(ctx, W, H, color, value);

  const cornerText = getCornerText(value);
  const corners = [
    { x: 69, y: 81 },
    { x: W - 69, y: 81 },
    { x: 69, y: H - 81 },
    { x: W - 69, y: H - 81 },
  ];

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${cornerText.length > 2 ? 37 : 52}px "Space Grotesk", sans-serif`;
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#0A0A0C';
  ctx.fillStyle = '#FFFFFF';

  corners.forEach((pos, idx) => {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    if (idx >= 2) ctx.rotate(Math.PI);

    if (value === 'wild') {
      drawWildQuadWheel(ctx, 0, 0, 22, 22, 4);
    } else {
      ctx.strokeText(cornerText, 0, 0);
      ctx.fillText(cornerText, 0, 0);
    }

    if (colorblindMode) {
      drawColorblindIcon(ctx, color, 0, 41, 20);
    }
    ctx.restore();
  });
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textureCache.set(cacheKey, texture);
  return texture;
}

export function getCardBackTexture(): THREE.CanvasTexture {
  const cacheKey = 'kuno_back_opt';
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const W = 512;
  const H = 768;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0A0A0C';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#FF6B00';
  ctx.lineWidth = 11;
  drawRoundedRect(ctx, 26, 26, W - 52, H - 52, 31);
  ctx.stroke();

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.beginPath();
  ctx.ellipse(0, 0, 152, 235, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#18181D';
  ctx.fill();
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#FF6B00';
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.18);
  ctx.font = '900 90px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#FF6B00';
  ctx.fillText('K-UNO', 0, -6);

  ctx.font = '700 21px "Outfit", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('K-PIXEL LAB', 0, 54);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textureCache.set(cacheKey, texture);
  return texture;
}
