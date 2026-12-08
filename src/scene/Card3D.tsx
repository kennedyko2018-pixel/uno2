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
export const CARD_THICKNESS = 0.014;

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

  const frontTexture = useMemo(() => {
    if (!card || faceDown) return null;
    return getCardFrontTexture(card.color, card.value, colorblindMode);
  }, [card, faceDown, colorblindMode]);

  const backTexture = useMemo(() => getCardBackTexture(), []);

  // Materiais PBR laminados (clearcoat para reflexo realista da luz da mesa)
  const materials = useMemo(() => {
    const edgeMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      roughness: 0.4,
      metalness: 0.05,
    });

    const frontMat = new THREE.MeshPhysicalMaterial({
      map: frontTexture ?? backTexture,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.75,
      clearcoatRoughness: 0.15,
      emissive: highlighted ? new THREE.Color('#FF6B00') : new THREE.Color('#000000'),
      emissiveIntensity: highlighted ? 0.18 : 0,
    });

    const backMat = new THREE.MeshPhysicalMaterial({
      map: backTexture,
      roughness: 0.3,
      metalness: 0.1,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    });

    // Ordem das faces do BoxGeometry: [+x, -x, +y, -y, +z (frente), -z (verso)]
    return [edgeMat, edgeMat, edgeMat, edgeMat, faceDown ? backMat : frontMat, backMat];
  }, [frontTexture, backTexture, faceDown, highlighted]);

  return (
    <mesh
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
    >
      <boxGeometry args={[CARD_WIDTH, CARD_HEIGHT, CARD_THICKNESS]} />
    </mesh>
  );
}
