'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '@/store/useGameStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { CardColor, TableTheme } from '@/types/game';
import { Card3D, CARD_HEIGHT, CARD_THICKNESS, CARD_WIDTH } from './Card3D';

const LED_COLORS: Record<CardColor, string> = {
  red: '#FF2A55',
  blue: '#2E7BFF',
  green: '#10D98B',
  yellow: '#FFB800',
};

const RIM_TINT_COLORS: Record<CardColor, string> = {
  red: '#4A1220',
  blue: '#112954',
  green: '#0B3D2C',
  yellow: '#4F3609',
};

const THEME_MATERIALS: Record<TableTheme, { top: string; roughness: number }> = {
  kpixel_studio: { top: '#13131A', roughness: 0.72 },
  classic_pub: { top: '#183329', roughness: 0.84 },
  neon_arena: { top: '#0A0A14', roughness: 0.36 },
};

const PILE_SCALE = 1.12;
const DECK_X = -0.68;
const DISCARD_X = 0.68;

const SEAT_COORDS: Record<number, [number, number, number]> = {
  0: [0, 1.2, 2.7],
  1: [-2.8, 1.35, 0],
  2: [0, 1.35, -2.8],
  3: [2.8, 1.35, 0],
};

function FlyingCardsLayer() {
  const flyingCards = useGameStore((s) => s.flyingCards);
  const groupRefs = useRef<Record<string, THREE.Group | null>>({});

  useFrame(() => {
    const now = Date.now();
    flyingCards.forEach((fc) => {
      const mesh = groupRefs.current[fc.id];
      if (!mesh) return;

      const t = Math.min(1, (now - fc.startedAt) / fc.durationMs);
      const ease = 1 - Math.pow(1 - t, 3);

      const start =
        fc.fromSeat === 'deck' ? [DECK_X, 0.98, 0] : SEAT_COORDS[fc.fromSeat] ?? [0, 1.2, 0];
      const end =
        fc.toSeat === 'discard' ? [DISCARD_X, 1.04, 0] : SEAT_COORDS[fc.toSeat] ?? [0, 1.2, 0];

      const arcHeight = Math.sin(t * Math.PI) * 0.85;
      mesh.position.set(
        THREE.MathUtils.lerp(start[0], end[0], ease),
        THREE.MathUtils.lerp(start[1], end[1], ease) + arcHeight,
        THREE.MathUtils.lerp(start[2], end[2], ease)
      );
      mesh.rotation.set(-Math.PI / 2, 0, ease * Math.PI * 2);
    });
  });

  return (
    <group>
      {flyingCards.map((fc) => (
        <group
          key={fc.id}
          ref={(el) => {
            groupRefs.current[fc.id] = el;
          }}
        >
          <Card3D card={fc.card} faceDown={fc.fromSeat === 'deck'} scale={PILE_SCALE} />
        </group>
      ))}
    </group>
  );
}

export function Table3D() {
  const activeColor = useGameStore((s) => s.activeColor);
  const direction = useGameStore((s) => s.direction);
  const drawPile = useGameStore((s) => s.drawPile);
  const discardPile = useGameStore((s) => s.discardPile);
  const tableTheme = useGameStore((s) => s.tableTheme);
  const phase = useGameStore((s) => s.phase);
  const players = useGameStore((s) => s.players);
  const currentTurnIndex = useGameStore((s) => s.currentTurnIndex);
  const drawFromDeck = useGameStore((s) => s.drawFromDeck);
  const tableReflections = useSettingsStore((s) => s.graphics.tableReflections);

  const arrowRingRef = useRef<THREE.Group>(null);
  const rimMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const ledMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const innerBandMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const discardPulseMeshRef = useRef<THREE.Mesh>(null);
  const discardPulseMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const arrowMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const shockwaveMeshRef = useRef<THREE.Mesh>(null);
  const shockwaveMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const centerAccentLightRef = useRef<THREE.PointLight>(null);

  // Refs mutáveis para interpolação contínua sem alocações por frame
  const targetLedColor = useMemo(() => new THREE.Color(LED_COLORS.red), []);
  const targetRimColor = useMemo(() => new THREE.Color(RIM_TINT_COLORS.red), []);
  const currentLedColor = useMemo(() => new THREE.Color(LED_COLORS.red), []);
  const currentRimColor = useMemo(() => new THREE.Color(RIM_TINT_COLORS.red), []);
  const shockwaveProgressRef = useRef<number>(1);
  const prevColorRef = useRef<CardColor>(activeColor);

  const themeMat = THEME_MATERIALS[tableTheme];

  useEffect(() => {
    const ledHex = LED_COLORS[activeColor] ?? '#FF6B00';
    const rimHex = RIM_TINT_COLORS[activeColor] ?? '#2A1810';
    targetLedColor.set(ledHex);
    targetRimColor.set(rimHex);

    if (prevColorRef.current !== activeColor) {
      shockwaveProgressRef.current = 0;
      prevColorRef.current = activeColor;
    }
  }, [activeColor, targetLedColor, targetRimColor]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const lerpSpeed = Math.min(1, dt * 7);
    const t = clock.getElapsedTime();

    currentLedColor.lerp(targetLedColor, lerpSpeed);
    currentRimColor.lerp(targetRimColor, lerpSpeed);

    if (ledMatRef.current) {
      ledMatRef.current.color.copy(currentLedColor);
      ledMatRef.current.emissive.copy(currentLedColor);
      ledMatRef.current.emissiveIntensity = 2.6 + Math.sin(t * 2.5) * 0.25;
    }

    if (rimMatRef.current) {
      rimMatRef.current.color.copy(currentRimColor);
      rimMatRef.current.emissive.copy(currentLedColor);
      rimMatRef.current.emissiveIntensity = 0.22;
    }

    if (innerBandMatRef.current) {
      innerBandMatRef.current.color.copy(currentLedColor);
      innerBandMatRef.current.emissive.copy(currentLedColor);
    }

    if (arrowMatRef.current) {
      arrowMatRef.current.color.copy(currentLedColor);
      arrowMatRef.current.emissive.copy(currentLedColor);
    }

    if (centerAccentLightRef.current) {
      centerAccentLightRef.current.color.copy(currentLedColor);
    }

    if (arrowRingRef.current) {
      arrowRingRef.current.rotation.y -= direction * dt * 0.72;
    }

    // Pulso constante ao redor da pilha de descarte
    if (discardPulseMeshRef.current && discardPulseMatRef.current) {
      const pulse = 1 + Math.sin(t * 3.8) * 0.055;
      discardPulseMeshRef.current.scale.set(pulse, pulse, 1);
      discardPulseMatRef.current.color.copy(currentLedColor);
      discardPulseMatRef.current.opacity = 0.55 + Math.sin(t * 3.8) * 0.22;
    }

    // Onda expansiva luminosa ao trocar de cor (Coringa/+4 ou troca de cor)
    if (shockwaveMeshRef.current && shockwaveMatRef.current) {
      if (shockwaveProgressRef.current < 1) {
        shockwaveProgressRef.current = Math.min(1, shockwaveProgressRef.current + dt * 1.6);
        const p = shockwaveProgressRef.current;
        const easeOut = 1 - Math.pow(1 - p, 3);
        const scale = 0.35 + easeOut * 2.55;
        shockwaveMeshRef.current.visible = true;
        shockwaveMeshRef.current.scale.set(scale, scale, 1);
        shockwaveMatRef.current.color.copy(currentLedColor);
        shockwaveMatRef.current.opacity = (1 - p) * 0.9;
      } else {
        shockwaveMeshRef.current.visible = false;
      }
    }
  });

  const localPlayer = players.find((p) => !p.isBot);
  const isMyTurn =
    phase === 'playing' && localPlayer && players[currentTurnIndex]?.id === localPlayer.id;

  const visibleDiscards = discardPile.slice(-10);
  const deckHeight = Math.max(0.035, Math.min(0.18, drawPile.length * 0.0022));

  return (
    <group position={[0, 0, 0]}>
      {/* Iluminação dedicada ao centro da mesa para nitidez máxima da carta */}
      <pointLight
        position={[0, 2.55, 0.55]}
        intensity={1.85}
        distance={6.5}
        color="#FFF9F2"
      />
      <pointLight
        ref={centerAccentLightRef}
        position={[DISCARD_X, 1.55, 0]}
        intensity={0.95}
        distance={3.6}
      />

      {/* Pedestal da Mesa */}
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.9, 1.35, 0.8, 28]} />
        <meshStandardMaterial color="#0F0F14" roughness={0.6} metalness={0.3} />
      </mesh>

      {/* Tampo Principal */}
      <mesh position={[0, 0.82, 0]}>
        <cylinderGeometry args={[2.56, 2.6, 0.14, 56]} />
        <meshStandardMaterial
          color={themeMat.top}
          roughness={tableReflections ? 0.36 : themeMat.roughness}
          metalness={tableReflections ? 0.22 : 0.06}
        />
      </mesh>

      {/* Borda Estofada Externa tingida dinamicamente pela Cor Ativa */}
      <mesh position={[0, 0.87, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.6, 0.125, 18, 56]} />
        <meshStandardMaterial
          ref={rimMatRef}
          color={RIM_TINT_COLORS.red}
          roughness={0.42}
          metalness={0.22}
        />
      </mesh>

      {/* Anel LED Principal Robusto (Cor Ativa) */}
      <mesh position={[0, 0.905, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.45, 0.046, 14, 64]} />
        <meshStandardMaterial
          ref={ledMatRef}
          color={LED_COLORS.red}
          emissive={LED_COLORS.red}
          emissiveIntensity={2.6}
          toneMapped={false}
        />
      </mesh>

      {/* Faixa Luminosa Interna no Tampo */}
      <mesh position={[0, 0.894, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.86, 1.93, 64]} />
        <meshStandardMaterial
          ref={innerBandMatRef}
          color={LED_COLORS.red}
          emissive={LED_COLORS.red}
          emissiveIntensity={1.55}
          transparent
          opacity={0.78}
          toneMapped={false}
        />
      </mesh>

      {/* Onda Expansiva Luminosa na Troca de Cor */}
      <mesh
        ref={shockwaveMeshRef}
        position={[0, 0.912, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.88, 1.0, 56]} />
        <meshBasicMaterial
          ref={shockwaveMatRef}
          color={LED_COLORS.red}
          transparent
          opacity={0}
          toneMapped={false}
        />
      </mesh>

      {/* Anel Luminoso Pulsante ao Redor da Pilha de Descarte */}
      <mesh
        ref={discardPulseMeshRef}
        position={[DISCARD_X, 0.896, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.64, 0.74, 48]} />
        <meshBasicMaterial
          ref={discardPulseMatRef}
          color={LED_COLORS.red}
          transparent
          opacity={0.65}
          toneMapped={false}
        />
      </mesh>

      {/* Setas Direcionais Giratórias em Alto Contraste */}
      <group ref={arrowRingRef} position={[0, 0.906, 0]}>
        {[0, Math.PI].map((angle, idx) => (
          <group key={idx} rotation={[0, angle, 0]}>
            <mesh
              position={[0, 0, 1.62]}
              rotation={[-Math.PI / 2, 0, direction === 1 ? -Math.PI / 2 : Math.PI / 2]}
            >
              <coneGeometry args={[0.125, 0.29, 3]} />
              <meshStandardMaterial
                ref={idx === 0 ? arrowMatRef : undefined}
                color={LED_COLORS[activeColor]}
                emissive={LED_COLORS[activeColor]}
                emissiveIntensity={2.1}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Monte de Compras 3D (escala 1.12) */}
      <group
        position={[DECK_X, 0.89 + deckHeight / 2, 0]}
        onClick={(e) => {
          if (isMyTurn && localPlayer) {
            e.stopPropagation();
            drawFromDeck(localPlayer.id);
          }
        }}
        onPointerOver={() => {
          if (isMyTurn) document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'default';
        }}
      >
        <mesh>
          <boxGeometry args={[CARD_WIDTH * PILE_SCALE, deckHeight, CARD_HEIGHT * PILE_SCALE]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.5} />
        </mesh>
        <Card3D
          faceDown
          scale={PILE_SCALE}
          position={[0, deckHeight / 2 + 0.005, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          highlighted={Boolean(isMyTurn)}
        />
      </group>

      {/* Pilha de Descarte 3D (escala 1.12 + carta do topo inclinada para a câmera) */}
      <group position={[DISCARD_X, 0.902, 0]}>
        {visibleDiscards.map((card, idx) => {
          const isTop = idx === visibleDiscards.length - 1;
          const baseY = idx * (CARD_THICKNESS + 0.002);

          return (
            <Card3D
              key={card.id}
              card={card}
              scale={PILE_SCALE}
              position={[0, isTop ? baseY + 0.095 : baseY, 0]}
              rotation={
                isTop
                  ? [-Math.PI / 2 + 0.16, 0, (card.discardRotation ?? 0) * 0.45]
                  : [-Math.PI / 2, 0, card.discardRotation ?? 0]
              }
            />
          );
        })}
      </group>

      <FlyingCardsLayer />
    </group>
  );
}
