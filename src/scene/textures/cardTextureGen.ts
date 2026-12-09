import * as THREE from 'three';
import { CardValue, WildColor } from '@/types/game';

const COLOR_HEX: Record<WildColor, { base: string; dark: string; accent: string }> = {
  red: { base: '#E11D48', dark: '#881337', accent: '#FDA4AF' },
  blue: { base: '#2563EB', dark: '#1E3A8A', accent: '#93C5FD' },
  green: { base: '#059669', dark: '#064E3B', accent: '#6EE7B7' },
  yellow: { base: '#F59E0B', dark: '#92400E', accent: '#FDE68A' },
  wild: { base: '#141419', dark: '#09090B', accent: '#FF6B00' },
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

  ctx.strokeStyle = '#0A0A0C';
  ctx.lineWidth = Math.max(3, borderWidth * 0.6);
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
  ctx.lineWidth = 3;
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
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, -w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 16);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = fill;
  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 12);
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
    drawMiniCard(ctx, cx - 44, cy + 16, 98, 146, -0.22, palette.base);
    drawMiniCard(ctx, cx + 44, cy - 18, 98, 146, 0.16, palette.base);
    ctx.font = '900 104px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 22;
    ctx.strokeStyle = '#FFFFFF';
    ctx.strokeText('+2', cx, cy + 92);
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText('+2', cx, cy + 92);
    ctx.fillStyle = palette.base;
    ctx.fillText('+2', cx, cy + 92);
  } else if (value === 'wild4') {
    drawMiniCard(ctx, cx - 64, cy + 26, 84, 126, -0.32, '#E11D48');
    drawMiniCard(ctx, cx - 20, cy - 22, 84, 126, -0.1, '#2563EB');
    drawMiniCard(ctx, cx + 24, cy + 22, 84, 126, 0.12, '#059669');
    drawMiniCard(ctx, cx + 64, cy - 16, 84, 126, 0.3, '#F59E0B');
    ctx.font = '900 112px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText('+4', cx, cy + 104);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+4', cx, cy + 104);
  } else if (value === 'wild_sniper') {
    ctx.strokeStyle = '#FF6B00';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(cx, cy - 16, 98, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 134, cy - 16);
    ctx.lineTo(cx + 134, cy - 16);
    ctx.moveTo(cx, cy - 150);
    ctx.lineTo(cx, cy + 118);
    ctx.stroke();
    ctx.font = '900 96px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText('+4', cx, cy + 118);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+4', cx, cy + 118);
  } else if (value === 'skip') {
    ctx.strokeStyle = '#0A0A0C';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 72, cy - 72);
    ctx.lineTo(cx + 72, cy + 72);
    ctx.stroke();

    ctx.strokeStyle = palette.base;
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 72, cy - 72);
    ctx.lineTo(cx + 72, cy + 72);
    ctx.stroke();
  } else if (value === 'reverse') {
    const drawArrows = (strokeW: number, fillCol: string, pad: number) => {
      ctx.fillStyle = fillCol;
      ctx.strokeStyle = fillCol;
      ctx.lineWidth = strokeW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 84, cy - 36);
      ctx.lineTo(cx + 70, cy - 36);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 106 + pad, cy - 36);
      ctx.lineTo(cx + 46 - pad, cy - 78 - pad);
      ctx.lineTo(cx + 46 - pad, cy + 6 + pad);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(cx + 84, cy + 36);
      ctx.lineTo(cx - 70, cy + 36);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 106 - pad, cy + 36);
      ctx.lineTo(cx - 46 + pad, cy - 6 - pad);
      ctx.lineTo(cx - 46 + pad, cy + 78 + pad);
      ctx.closePath();
      ctx.fill();
    };
    drawArrows(32, '#0A0A0C', 5);
    drawArrows(22, palette.base, 0);
  } else if (value === 'k_shield') {
    ctx.fillStyle = palette.base;
    ctx.strokeStyle = '#0A0A0C';
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 115);
    ctx.lineTo(cx + 100, cy - 72);
    ctx.lineTo(cx + 84, cy + 34);
    ctx.quadraticCurveTo(cx, cy + 120, cx, cy + 126);
    ctx.quadraticCurveTo(cx, cy + 120, cx - 84, cy + 34);
    ctx.lineTo(cx - 100, cy - 72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 82);
    ctx.lineTo(cx, cy + 88);
    ctx.stroke();
  } else if (value === 'mass_discard') {
    drawMiniCard(ctx, cx - 48, cy + 12, 84, 122, -0.26, palette.base);
    drawMiniCard(ctx, cx, cy - 10, 84, 122, 0, palette.dark);
    drawMiniCard(ctx, cx + 48, cy + 12, 84, 122, 0.26, palette.base);
  } else if (value === 'wild') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.42);
    drawWildQuadWheel(ctx, 0, 0, 204, 320, 14);
    ctx.restore();
  } else {
    // Números 0–9 ~20% maiores, com contorno duplo de alto contraste e sublinhado no 6/9
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.font = '900 280px "Space Grotesk", sans-serif';

    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 8;
    ctx.lineWidth = 22;
    ctx.strokeStyle = '#0A0A0C';
    ctx.strokeText(value, cx, cy + 8);

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = palette.base;
    ctx.fillText(value, cx, cy + 8);

    if (value === '6' || value === '9') {
      ctx.fillStyle = '#0A0A0C';
      drawRoundedRect(ctx, cx - 72, cy + 128, 144, 24, 12);
      ctx.fill();
      ctx.fillStyle = palette.base;
      drawRoundedRect(ctx, cx - 66, cy + 132, 132, 16, 8);
      ctx.fill();
    }
  }

  ctx.restore();
}

function finalizeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function getCardFrontTexture(
  color: WildColor,
  value: CardValue,
  colorblindMode: boolean
): THREE.CanvasTexture {
  const cacheKey = `front_crisp_v4_${color}_${value}_${colorblindMode ? 'cb' : 'std'}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const W = 640;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const palette = COLOR_HEX[color];

  // Borda laminada externa
  ctx.fillStyle = color === 'wild' ? '#272732' : '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Corpo colorido interno
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, palette.base);
  grad.addColorStop(1, palette.dark);
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 44);
  ctx.fill();

  // Contorno interno sutil para definição extra em ângulo
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 42);
  ctx.stroke();

  // Brilho suave superior
  const sheen = ctx.createRadialGradient(W * 0.3, H * 0.2, 24, W * 0.5, H * 0.5, W * 0.9);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 44);
  ctx.fill();

  // Oval central de alto contraste
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 212, 330, 0, 0, Math.PI * 2);
  ctx.fillStyle = color === 'wild' ? '#121216' : '#FFFFFF';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = color === 'wild' ? 12 : 8;
  ctx.strokeStyle = color === 'wild' ? '#FF6B00' : 'rgba(10, 10, 12, 0.22)';
  ctx.stroke();
  ctx.restore();

  // Arte / Número central
  drawCenterArt(ctx, W, H, color, value);

  // Cantos (~20% maiores e com contorno preto espesso)
  const cornerText = getCornerText(value);
  const corners = [
    { x: 92, y: 106 },
    { x: W - 92, y: 106 },
    { x: 92, y: H - 106 },
    { x: W - 92, y: H - 106 },
  ];

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = `900 ${cornerText.length > 2 ? 52 : 78}px "Space Grotesk", sans-serif`;
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#0A0A0C';
  ctx.fillStyle = '#FFFFFF';

  corners.forEach((pos, idx) => {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    if (idx >= 2) ctx.rotate(Math.PI);

    if (value === 'wild') {
      drawWildQuadWheel(ctx, 0, 0, 32, 32, 5);
    } else {
      ctx.strokeText(cornerText, 0, 0);
      ctx.fillText(cornerText, 0, 0);
      if (value === '6' || value === '9') {
        ctx.fillStyle = '#0A0A0C';
        ctx.fillRect(-20, 32, 40, 8);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-18, 34, 36, 4);
      }
    }

    if (colorblindMode) {
      drawColorblindIcon(ctx, color, 0, 56, 26);
    }
    ctx.restore();
  });
  ctx.restore();

  const texture = finalizeTexture(canvas);
  textureCache.set(cacheKey, texture);
  return texture;
}

export function getCardBackTexture(): THREE.CanvasTexture {
  const cacheKey = 'kuno_back_crisp_v4';
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const W = 640;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0A0A0C';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#FF6B00';
  ctx.lineWidth = 14;
  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 40);
  ctx.stroke();

  // Micro-textura halftone K-Pixel Lab
  ctx.fillStyle = 'rgba(255, 107, 0, 0.14)';
  for (let gx = 54; gx < W - 54; gx += 22) {
    for (let gy = 54; gy < H - 54; gy += 22) {
      ctx.beginPath();
      ctx.arc(gx, gy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.beginPath();
  ctx.ellipse(0, 0, 198, 305, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#18181D';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#FF6B00';
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.18);
  ctx.font = '900 116px "Space Grotesk", sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#0A0A0C';
  ctx.strokeText('K-UNO', 0, -8);
  ctx.fillStyle = '#FF6B00';
  ctx.fillText('K-UNO', 0, -8);

  ctx.font = '700 28px "Outfit", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('K-PIXEL LAB', 0, 68);
  ctx.restore();

  const texture = finalizeTexture(canvas);
  textureCache.set(cacheKey, texture);
  return texture;
}
