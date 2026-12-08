'use client';

import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '@/store/useGameStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { CardColor, TableTheme } from '@/types/game';
import { Card3D, CARD_THICKNESS } from './Card3D';

const LED_COLORS: Record<CardColor, string> = {
  red: '#EF4444',
  blue: '#3B82F6',
  green: '#10B981',
  yellow: '#F59E0B',
};

const THEME_MATERIALS: Record<TableTheme, { top: string; rim: string; roughness: number }> = {
  kpixel_studio: { top: '#141419', rim: '#1F1F27', roughness: 0.75 },
  classic_pub: { top: '#1E3A2F', rim: '#4A2E1B', roughness: 0.85 },
  neon_arena: { top: '#0B0B14', rim: '#1B1B30', roughness: 0.35 },
};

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

      const start = fc.fromSeat === 'deck' ? [-0.62, 0.96, 0] : SEAT_COORDS[fc.fromSeat] ?? [0, 1.2, 0];
      const end = fc.toSeat === 'discard' ? [0.62, 0.98, 0] : SEAT_COORDS[fc.toSeat] ?? [0, 1.2, 0];

      // Trajetória parabólica em arco realista
      const arcHeight = Math.sin(t * Math.PI) * 0.95;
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
          <Card3D card={fc.card} faceDown={fc.fromSeat === 'deck'} />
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
  const ledColor = LED_COLORS[activeColor] ?? '#FF6B00';
  const themeMat = THEME_MATERIALS[tableTheme];

  useFrame((_, delta) => {
    if (arrowRingRef.current) {
      // Gira a seta luminosa no sentido do turno
      arrowRingRef.current.rotation.y -= direction * delta * 0.65;
    }
  });

  const localPlayer = players.find((p) => !p.isBot);
  const isMyTurn = phase === 'playing' && localPlayer && players[currentTurnIndex]?.id === localPlayer.id;

  // Renderiza apenas as últimas 12 cartas da pilha de descarte para otimização de GPU
  const visibleDiscards = discardPile.slice(-12);
  const deckHeight = Math.max(0.05, Math.min(0.45, drawPile.length * 0.0055));

  return (
    <group position={[0, 0, 0]}>
      {/* Base/Pedestal da Mesa */}
      <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.9, 1.35, 0.8, 32]} />
        <meshStandardMaterial color="#101014" roughness={0.6} metalness={0.3} />
      </mesh>

      {/* Tampo Principal */}
      <mesh position={[0, 0.82, 0]} receiveShadow>
        <cylinderGeometry args={[2.55, 2.6, 0.14, 64]} />
        <meshStandardMaterial
          color={themeMat.top}
          roughness={tableReflections ? 0.38 : themeMat.roughness}
          metalness={tableReflections ? 0.25 : 0.05}
        />
      </mesh>

      {/* Borda Estofada/Madeira Externa */}
      <mesh position={[0, 0.87, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <torusGeometry args={[2.58, 0.11, 20, 64]} />
        <meshStandardMaterial color={themeMat.rim} roughness={0.45} metalness={0.2} />
      </mesh>

      {/* Anel LED Reativo à Cor Ativa */}
      <mesh position={[0, 0.9, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.46, 0.024, 16, 64]} />
        <meshStandardMaterial
          color={ledColor}
          emissive={ledColor}
          emissiveIntensity={2.2}
          toneMapped={false}
        />
      </mesh>

      {/* Seta Luminosa Direcional sobre a mesa */}
      <group ref={arrowRingRef} position={[0, 0.905, 0]}>
        {[0, Math.PI].map((angle, idx) => (
          <group key={idx} rotation={[0, angle, 0]}>
            <mesh position={[0, 0, 1.48]} rotation={[-Math.PI / 2, 0, direction === 1 ? -Math.PI / 2 : Math.PI / 2]}>
              <coneGeometry args={[0.11, 0.26, 3]} />
              <meshStandardMaterial
                color={ledColor}
                emissive={ledColor}
                emissiveIntensity={1.6}
                transparent
                opacity={0.85}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Monte de Compras 3D (Clicável no turno do jogador) */}
      <group
        position={[-0.62, 0.89 + deckHeight / 2, 0]}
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
        {/* Corpo da pilha */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.68, deckHeight, 1.02]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.5} />
        </mesh>
        {/* Carta do topo (verso K-UNO) */}
        <Card3D
          faceDown
          position={[0, deckHeight / 2 + 0.004, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          highlighted={Boolean(isMyTurn)}
        />
      </group>

      {/* Pilha de Descarte 3D */}
      <group position={[0.62, 0.9, 0]}>
        {visibleDiscards.map((card, idx) => (
          <Card3D
            key={card.id}
            card={card}
            position={[0, idx * (CARD_THICKNESS + 0.002), 0]}
            rotation={[-Math.PI / 2, 0, card.discardRotation ?? 0]}
          />
        ))}
      </group>

      {/* Camada de Cartas Voando */}
      <FlyingCardsLayer />
    </group>
  );
}
