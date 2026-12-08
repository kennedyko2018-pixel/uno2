'use client';

import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Card } from '@/types/game';
import { useSettingsStore } from '@/store/useSettingsStore';
import { getCardBackTexture, getCardFrontTexture } from './textures/cardTextureGen';

interface Card3DProps {
  card?: Card;
  faceDown?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  highlighted?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onPointerOver?: () => void;
  onPointerOut?: () => void;
}

export const CARD_WIDTH = 0.68;
export const CARD_HEIGHT = 1.02;
export const CARD_THICKNESS = 0.012;
export const CARD_CORNER_RADIUS = 0.072;

let sharedCardGeometry: THREE.BufferGeometry | null = null;
const materialSetCache = new Map<string, THREE.Material[]>();

function getRoundedCardGeometry(): THREE.BufferGeometry {
  if (sharedCardGeometry) return sharedCardGeometry;

  const w = CARD_WIDTH;
  const h = CARD_HEIGHT;
  const r = CARD_CORNER_RADIUS;
  const x = -w / 2;
  const y = -h / 2;

  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);

  const rawGeom = new THREE.ExtrudeGeometry(shape, {
    depth: CARD_THICKNESS,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.004,
    bevelThickness: 0.003,
    curveSegments: 8,
  });

  rawGeom.translate(0, 0, -CARD_THICKNESS / 2);
  rawGeom.computeVertexNormals();
  rawGeom.computeBoundingBox();

  const bbox = rawGeom.boundingBox!;
  const sizeX = bbox.max.x - bbox.min.x;
  const sizeY = bbox.max.y - bbox.min.y;

  const posAttr = rawGeom.attributes.position;
  const normAttr = rawGeom.attributes.normal;
  const triCount = posAttr.count / 3;

  // Separa os triângulos em 3 blocos contíguos (0: Frente, 1: Verso, 2: Borda) = apenas 3 draw calls!
  const buckets: number[][] = [[], [], []];
  for (let t = 0; t < triCount; t++) {
    const nz = normAttr.getZ(t * 3);
    const matIdx = nz > 0.95 ? 0 : nz < -0.95 ? 1 : 2;
    buckets[matIdx].push(t);
  }

  const sortedPositions = new Float32Array(posAttr.count * 3);
  const sortedNormals = new Float32Array(posAttr.count * 3);
  const sortedUvs = new Float32Array(posAttr.count * 2);

  const geom = new THREE.BufferGeometry();
  let writeVertex = 0;

  buckets.forEach((triList, matIdx) => {
    const groupStart = writeVertex;
    for (const t of triList) {
      for (let v = 0; v < 3; v++) {
        const srcIdx = t * 3 + v;
        const px = posAttr.getX(srcIdx);
        const py = posAttr.getY(srcIdx);
        const pz = posAttr.getZ(srcIdx);
        const nx = normAttr.getX(srcIdx);
        const ny = normAttr.getY(srcIdx);
        const nz = normAttr.getZ(srcIdx);

        sortedPositions[writeVertex * 3] = px;
        sortedPositions[writeVertex * 3 + 1] = py;
        sortedPositions[writeVertex * 3 + 2] = pz;

        sortedNormals[writeVertex * 3] = nx;
        sortedNormals[writeVertex * 3 + 1] = ny;
        sortedNormals[writeVertex * 3 + 2] = nz;

        let u = (px - bbox.min.x) / sizeX;
        const uvY = (py - bbox.min.y) / sizeY;
        if (nz < -0.5) u = 1 - u;

        sortedUvs[writeVertex * 2] = u;
        sortedUvs[writeVertex * 2 + 1] = uvY;

        writeVertex++;
      }
    }
    if (triList.length > 0) {
      geom.addGroup(groupStart, triList.length * 3, matIdx);
    }
  });

  geom.setAttribute('position', new THREE.BufferAttribute(sortedPositions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(sortedNormals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(sortedUvs, 2));

  rawGeom.dispose();
  sharedCardGeometry = geom;
  return geom;
}

function getCachedCardMaterials(
  card: Card | undefined,
  faceDown: boolean,
  highlighted: boolean,
  colorblindMode: boolean
): THREE.Material[] {
  const key = faceDown
    ? `back_${highlighted ? 'hl' : 'std'}`
    : `${card?.color ?? 'wild'}_${card?.value ?? '0'}_${highlighted ? 'hl' : 'std'}_${colorblindMode ? 'cb' : 'std'}`;

  const cached = materialSetCache.get(key);
  if (cached) return cached;

  const backTexture = getCardBackTexture();
  const frontTexture =
    !card || faceDown ? backTexture : getCardFrontTexture(card.color, card.value, colorblindMode);

  const isWildOrBack = faceDown || card?.color === 'wild';

  const edgeMat = new THREE.MeshStandardMaterial({
    color: highlighted ? '#FF6B00' : isWildOrBack ? '#2E2E3A' : '#F8FAFC',
    emissive: highlighted ? new THREE.Color('#FF6B00') : new THREE.Color('#000000'),
    emissiveIntensity: highlighted ? 0.55 : 0,
    roughness: 0.4,
    metalness: 0.08,
  });

  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTexture,
    roughness: 0.28,
    metalness: 0.06,
  });

  const backMat = new THREE.MeshStandardMaterial({
    map: backTexture,
    roughness: 0.34,
    metalness: 0.08,
  });

  const set = [faceDown ? backMat : frontMat, backMat, edgeMat];
  materialSetCache.set(key, set);
  return set;
}

export function Card3D({
  card,
  faceDown = false,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  highlighted = false,
  onClick,
  onDoubleClick,
  onPointerOver,
  onPointerOut,
}: Card3DProps) {
  const colorblindMode = useSettingsStore((s) => s.accessibility.colorblindMode);
  const geometry = useMemo(() => getRoundedCardGeometry(), []);

  const materials = useMemo(
    () => getCachedCardMaterials(card, faceDown, highlighted, colorblindMode),
    [card, faceDown, highlighted, colorblindMode]
  );

  return (
    <mesh
      geometry={geometry}
      position={position}
      rotation={rotation}
      scale={scale}
      material={materials}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
      onDoubleClick={
        onDoubleClick
          ? (e) => {
              e.stopPropagation();
              onDoubleClick();
            }
          : undefined
      }
      onPointerOver={
        onPointerOver
          ? (e) => {
              e.stopPropagation();
              onPointerOver();
            }
          : undefined
      }
      onPointerOut={
        onPointerOut
          ? (e) => {
              e.stopPropagation();
              onPointerOut();
            }
          : undefined
      }
    />
  );
}
