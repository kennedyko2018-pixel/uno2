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

let sharedCardGeometry: THREE.ExtrudeGeometry | null = null;

function getRoundedCardGeometry(): THREE.ExtrudeGeometry {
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

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: CARD_THICKNESS,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.004,
    bevelThickness: 0.003,
    curveSegments: 16,
  });

  geom.translate(0, 0, -CARD_THICKNESS / 2);
  geom.computeVertexNormals();
  geom.computeBoundingBox();

  const bbox = geom.boundingBox!;
  const sizeX = bbox.max.x - bbox.min.x;
  const sizeY = bbox.max.y - bbox.min.y;

  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const uv = geom.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const nz = norm.getZ(i);

    let u = (px - bbox.min.x) / sizeX;
    const v = (py - bbox.min.y) / sizeY;

    if (nz < -0.5) {
      u = 1 - u;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;

  geom.clearGroups();
  const triCount = pos.count / 3;
  for (let t = 0; t < triCount; t++) {
    const nz = norm.getZ(t * 3);
    const matIndex = nz > 0.95 ? 0 : nz < -0.95 ? 1 : 2;
    geom.addGroup(t * 3, 3, matIndex);
  }

  sharedCardGeometry = geom;
  return geom;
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

  const frontTexture = useMemo(() => {
    if (!card || faceDown) return null;
    return getCardFrontTexture(card.color, card.value, colorblindMode);
  }, [card, faceDown, colorblindMode]);

  const backTexture = useMemo(() => getCardBackTexture(), []);

  const materials = useMemo(() => {
    const isWildOrBack = faceDown || card?.color === 'wild';

    // Destaque apenas na borda chanfrada para não alterar a cor real da carta
    const edgeMat = new THREE.MeshStandardMaterial({
      color: highlighted ? '#FF6B00' : isWildOrBack ? '#2E2E3A' : '#F8FAFC',
      emissive: highlighted ? new THREE.Color('#FF6B00') : new THREE.Color('#000000'),
      emissiveIntensity: highlighted ? 0.55 : 0,
      roughness: 0.35,
      metalness: 0.08,
    });

    const frontMat = new THREE.MeshPhysicalMaterial({
      map: frontTexture ?? backTexture,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.8,
      clearcoatRoughness: 0.14,
    });

    const backMat = new THREE.MeshPhysicalMaterial({
      map: backTexture,
      roughness: 0.28,
      metalness: 0.1,
      clearcoat: 0.7,
      clearcoatRoughness: 0.18,
    });

    return [faceDown ? backMat : frontMat, backMat, edgeMat];
  }, [frontTexture, backTexture, faceDown, highlighted, card?.color]);

  return (
    <mesh
      geometry={geometry}
      position={position}
      rotation={rotation}
      scale={scale}
      material={materials}
      castShadow
      receiveShadow
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
      onDoubleClick={(e) => {
        if (onDoubleClick) {
          e.stopPropagation();
          onDoubleClick();
        }
      }}
      onPointerOver={(e) => {
        if (onPointerOver) {
          e.stopPropagation();
          onPointerOver();
        }
      }}
      onPointerOut={(e) => {
        if (onPointerOut) {
          e.stopPropagation();
          onPointerOut();
        }
      }}
    />
  );
}
