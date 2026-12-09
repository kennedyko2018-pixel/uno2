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
const DECK_X = -0.74;
const DISCARD_X = 0.74;
const DISCARD_BASE_Y = 0.906;
const DISCARD_STEP_Y = CARD_THICKNESS * PILE_SCALE + 0.009;
const TOP_CARD_TILT = 0.085;
const TOP_CARD_CLEARANCE =
  (CARD_HEIGHT * PILE_SCALE * 0.5) * Math.sin(TOP_CARD_TILT) +
  CARD_THICKNESS * PILE_SCALE +
  0.022;

const SEAT_COORDS: Record<number, [number, number, number]> = {
  0: [0, 1.24, 2.7],
  1: [-2.8, 1.38, 0],
  2: [0, 1.38, -2.8],
  3: [2.8, 1.38, 0],
};

function FlyingCardsLayer({
  mySeatIndex,
  landingY,
}: {
  mySeatIndex: number;
  landingY: number;
}) {
  const flyingCards = useGameStore((s) => s.flyingCards);
  const groupRefs = useRef<Record<string, THREE.Group | null>>({});
  const localStartRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const activeIds = new Set(flyingCards.map((fc) => fc.id));
    Object.keys(localStartRef.current).forEach((id) => {
      if (!activeIds.has(id)) {
        delete localStartRef.current[id];
      }
    });
  }, [flyingCards]);

  useFrame(() => {
    const now = performance.now();

    flyingCards.forEach((fc) => {
      const mesh = groupRefs.current[fc.id];
      if (!mesh) return;

      if (localStartRef.current[fc.id] === undefined) {
        localStartRef.current[fc.id] = now;
      }

      const duration = Math.max(180, fc.durationMs || 380);
      const rawT = (now - localStartRef.current[fc.id]) / duration;

      // Oculta imediatamente ao concluir para nunca ficar congelada dentro da pilha
      if (rawT >= 0.98) {
        mesh.visible = false;
        return;
      }

      mesh.visible = true;
      const t = Math.max(0, Math.min(1, rawT));
      const ease = 1 - Math.pow(1 - t, 3);

      const start =
        fc.fromSeat === 'deck'
          ? [DECK_X, 1.08, 0]
          : SEAT_COORDS[(fc.fromSeat - mySeatIndex + 4) % 4] ?? [0, 1.24, 0];
      const end =
        fc.toSeat === 'discard'
          ? [DISCARD_X, landingY + 0.06, 0]
          : SEAT_COORDS[(fc.toSeat - mySeatIndex + 4) % 4] ?? [0, 1.24, 0];

      const arcHeight = Math.sin(t * Math.PI) * 0.92;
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
  const localPlayerId = useGameStore((s) => s.localPlayerId);
  const currentTurnIndex = useGameStore((s) => s.currentTurnIndex);
  const hasDrawnThisTurn = useGameStore((s) => s.hasDrawnThisTurn);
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

    if (discardPulseMeshRef.current && discardPulseMatRef.current) {
      const pulse = 1 + Math.sin(t * 3.8) * 0.055;
      discardPulseMeshRef.current.scale.set(pulse, pulse, 1);
      discardPulseMatRef.current.color.copy(currentLedColor);
      discardPulseMatRef.current.opacity = 0.55 + Math.sin(t * 3.8) * 0.22;
    }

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

  const localPlayer = players.find((p) => p.id === localPlayerId);
  const mySeatIndex = localPlayer?.seatIndex ?? 0;
  const canDrawNow =
    phase === 'playing' &&
    !hasDrawnThisTurn &&
    Boolean(localPlayer) &&
    players[currentTurnIndex]?.id === localPlayer?.id;

  const visibleDiscards = discardPile.slice(-8);
  const deckHeight = Math.max(0.035, Math.min(0.18, drawPile.length * 0.0022));
  const topDiscardWorldY =
    DISCARD_BASE_Y +
    Math.max(0, visibleDiscards.length - 1) * DISCARD_STEP_Y +
    TOP_CARD_CLEARANCE;

  return (
    <group position={[0, 0, 0]}>
      <pointLight position={[0, 2.55, 0.55]} intensity={1.85} distance={6.5} color="#FFF9F2" />
      <pointLight
        ref={centerAccentLightRef}
        position={[DISCARD_X, 1.55, 0]}
        intensity={0.95}
        distance={3.6}
      />

      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.9, 1.35, 0.8, 28]} />
        <meshStandardMaterial color="#0F0F14" roughness={0.6} metalness={0.3} />
      </mesh>

      <mesh position={[0, 0.82, 0]}>
        <cylinderGeometry args={[2.56, 2.6, 0.14, 56]} />
        <meshStandardMaterial
          color={themeMat.top}
          roughness={tableReflections ? 0.36 : themeMat.roughness}
          metalness={tableReflections ? 0.22 : 0.06}
        />
      </mesh>

      <mesh position={[0, 0.87, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.6, 0.125, 18, 56]} />
        <meshStandardMaterial
          ref={rimMatRef}
          color={RIM_TINT_COLORS.red}
          roughness={0.42}
          metalness={0.22}
        />
      </mesh>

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

      {/* Monte de Compras */}
      <group
        position={[DECK_X, 0.892 + deckHeight / 2, 0]}
        onClick={(e) => {
          if (canDrawNow && localPlayer) {
            e.stopPropagation();
            drawFromDeck(localPlayer.id);
          }
        }}
        onPointerOver={() => {
          if (canDrawNow) document.body.style.cursor = 'pointer';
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
          position={[0, deckHeight / 2 + (CARD_THICKNESS * PILE_SCALE) / 2 + 0.006, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          highlighted={canDrawNow}
        />
      </group>

      {/* Pilha de Descarte com espaçamento físico real e topo sem invasão */}
      <group position={[DISCARD_X, DISCARD_BASE_Y, 0]}>
        {visibleDiscards.map((card, idx) => {
          const isTop = idx === visibleDiscards.length - 1;
          const rotSeed = card.discardRotation ?? 0;
          const baseY = idx * DISCARD_STEP_Y;
          const jitterX = isTop ? 0 : Math.sin(rotSeed * 5.3) * 0.025;
          const jitterZ = isTop ? 0 : Math.cos(rotSeed * 4.1) * 0.025;

          return (
            <Card3D
              key={card.id}
              card={card}
              scale={PILE_SCALE}
              position={[jitterX, isTop ? baseY + TOP_CARD_CLEARANCE : baseY, jitterZ]}
              rotation={
                isTop
                  ? [-Math.PI / 2 + TOP_CARD_TILT, 0, rotSeed * 0.25]
                  : [-Math.PI / 2, 0, rotSeed * 0.85]
              }
            />
          );
        })}
      </group>

      <FlyingCardsLayer mySeatIndex={mySeatIndex} landingY={topDiscardWorldY} />
    </group>
  );
}
