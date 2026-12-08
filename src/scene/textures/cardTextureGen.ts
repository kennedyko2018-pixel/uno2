import * as THREE from 'three';
import { CardValue, WildColor } from '@/types/game';

const COLOR_HEX: Record<WildColor, { base: string; dark: string; light: string }> = {
  red: { base: '#E11D48', dark: '#881337', light: '#FDA4AF' },
  blue: { base: '#2563EB', dark: '#1E3A8A', light: '#93C5FD' },
  green: { base: '#059669', dark: '#064E3B', light: '#6EE7B7' },
  yellow: { base: '#F59E0B', dark: '#92400E', light: '#FDE68A' },
  wild: { base: '#141419', dark: '#09090B', light: '#FF6B00' },
};

const textureCache = new Map<string, THREE.CanvasTexture>();

function getCornerText(value: CardValue): string {
  switch (value) {
    case 'skip': return '⊘';
    case 'reverse': return '⇄';
    case 'draw2': return '+2';
    case 'wild': return ''; // Usa emblema colorido 4 cores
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

/** Emblema de 4 cores (Vermelho, Azul, Verde, Amarelo) para Coringas */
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

  // Cruz divisória escura e borda branca limpa
  ctx.strokeStyle = '#121216';
  ctx.lineWidth = Math.max(4, borderWidth * 0.55);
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
  ctx.lineWidth = 4;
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
  ctx.shadowColor = 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, -w / 2 - 8, -h / 2 - 8, w + 16, h + 16, 22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = fill;
  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 16);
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
    drawMiniCard(ctx, cx - 55, cy + 25, 135, 200, -0.22, palette.base);
    drawMiniCard(ctx, cx + 55, cy - 25, 135, 200, 0.16, palette.base);
    ctx.font = '900 120px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText('+2', cx, cy + 120);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+2', cx, cy + 120);
  } else if (value === 'wild4') {
    drawMiniCard(ctx, cx - 80, cy + 35, 115, 170, -0.32, '#E11D48');
    drawMiniCard(ctx, cx - 25, cy - 25, 115, 170, -0.1, '#2563EB');
    drawMiniCard(ctx, cx + 30, cy + 30, 115, 170, 0.12, '#059669');
    drawMiniCard(ctx, cx + 80, cy - 20, 115, 170, 0.3, '#F59E0B');
    ctx.font = '900 125px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText('+4', cx, cy + 135);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+4', cx, cy + 135);
  } else if (value === 'wild_sniper') {
    ctx.strokeStyle = '#FF6B00';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(cx, cy - 20, 130, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 175, cy - 20);
    ctx.lineTo(cx + 175, cy - 20);
    ctx.moveTo(cx, cy - 195);
    ctx.lineTo(cx, cy + 155);
    ctx.stroke();
    ctx.font = '900 115px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText('+4', cx, cy + 160);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+4', cx, cy + 160);
  } else if (value === 'skip') {
    ctx.strokeStyle = palette.base;
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.arc(cx, cy, 135, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 95, cy - 95);
    ctx.lineTo(cx + 95, cy + 95);
    ctx.stroke();
  } else if (value === 'reverse') {
    ctx.fillStyle = palette.base;
    ctx.strokeStyle = palette.base;
    ctx.lineWidth = 30;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 110, cy - 45);
    ctx.lineTo(cx + 95, cy - 45);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 135, cy - 45);
    ctx.lineTo(cx + 65, cy - 95);
    ctx.lineTo(cx + 65, cy + 5);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + 110, cy + 45);
    ctx.lineTo(cx - 95, cy + 45);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 135, cy + 45);
    ctx.lineTo(cx - 65, cy - 5);
    ctx.lineTo(cx - 65, cy + 95);
    ctx.closePath();
    ctx.fill();
  } else if (value === 'k_shield') {
    ctx.fillStyle = palette.base;
    ctx.strokeStyle = '#0A0A0C';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 150);
    ctx.lineTo(cx + 130, cy - 95);
    ctx.lineTo(cx + 110, cy + 45);
    ctx.quadraticCurveTo(cx, cy + 155, cx, cy + 165);
    ctx.quadraticCurveTo(cx, cy + 155, cx - 110, cy + 45);
    ctx.lineTo(cx - 130, cy - 95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (value === 'mass_discard') {
    drawMiniCard(ctx, cx - 60, cy + 15, 110, 160, -0.25, palette.base);
    drawMiniCard(ctx, cx, cy - 10, 110, 160, 0, palette.dark);
    drawMiniCard(ctx, cx + 60, cy + 15, 110, 160, 0.25, palette.base);
  } else if (value === 'wild') {
    // Oval central vibrante dividido nas 4 cores (sem texto W)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.42);
    drawWildQuadWheel(ctx, 0, 0, 290, 455, 18);
    ctx.restore();
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 350px "Space Grotesk", sans-serif';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 10;
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText(value, cx, cy + 14);
    ctx.fillStyle = palette.base;
    ctx.fillText(value, cx, cy + 14);
  }

  ctx.restore();
}

export function getCardFrontTexture(
  color: WildColor,
  value: CardValue,
  colorblindMode: boolean
): THREE.CanvasTexture {
  const cacheKey = `front_v3_${color}_${value}_${colorblindMode ? 'cb' : 'std'}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const W = 1024;
  const H = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const palette = COLOR_HEX[color];

  // Borda externa
  ctx.fillStyle = color === 'wild' ? '#272732' : '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  // Corpo da carta
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, palette.base);
  grad.addColorStop(1, palette.dark);
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 68);
  ctx.fill();

  // Brilho suave superior
  const sheen = ctx.createRadialGradient(W * 0.3, H * 0.2, 40, W * 0.5, H * 0.5, W * 0.9);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 68);
  ctx.fill();

  // Oval central
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;

  ctx.beginPath();
  ctx.ellipse(0, 0, 310, 480, 0, 0, Math.PI * 2);
  ctx.fillStyle = color === 'wild' ? '#121216' : '#FFFFFF';
  ctx.fill();
  if (color === 'wild') {
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#FF6B00';
    ctx.stroke();
  }
  ctx.restore();

  // Arte / Símbolo central
  drawCenterArt(ctx, W, H, color, value);

  // Cantos (4 posições)
  const cornerText = getCornerText(value);
  const corners = [
    { x: 138, y: 162 },
    { x: W - 138, y: 162 },
    { x: 138, y: H - 162 },
    { x: W - 138, y: H - 162 },
  ];

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${cornerText.length > 2 ? 74 : 104}px "Space Grotesk", sans-serif`;
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#0A0A0C';
  ctx.fillStyle = '#FFFFFF';

  corners.forEach((pos, idx) => {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    if (idx >= 2) ctx.rotate(Math.PI);

    if (value === 'wild') {
      // Mini emblema colorido 4 cores nos cantos em vez de "W"
      drawWildQuadWheel(ctx, 0, 0, 44, 44, 7);
    } else {
      ctx.strokeText(cornerText, 0, 0);
      ctx.fillText(cornerText, 0, 0);
    }

    if (colorblindMode) {
      drawColorblindIcon(ctx, color, 0, 82, 40);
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
  const cacheKey = 'kuno_back_v3';
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const W = 1024;
  const H = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0A0A0C';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#FF6B00';
  ctx.lineWidth = 22;
  drawRoundedRect(ctx, 52, 52, W - 104, H - 104, 62);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 107, 0, 0.13)';
  for (let gx = 84; gx < W - 84; gx += 26) {
    for (let gy = 84; gy < H - 84; gy += 26) {
      ctx.beginPath();
      ctx.arc(gx, gy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.shadowColor = '#FF6B00';
  ctx.shadowBlur = 45;
  ctx.beginPath();
  ctx.ellipse(0, 0, 305, 470, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#18181D';
  ctx.fill();
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#FF6B00';
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.18);
  ctx.font = '900 180px "Space Grotesk", sans-serif';
  ctx.shadowColor = 'rgba(255, 107, 0, 0.75)';
  ctx.shadowBlur = 32;
  ctx.fillStyle = '#FF6B00';
  ctx.fillText('K-UNO', 0, -12);

  ctx.font = '700 42px "Outfit", sans-serif';
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('K-PIXEL LAB', 0, 108);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  textureCache.set(cacheKey, texture);
  return texture;
}
