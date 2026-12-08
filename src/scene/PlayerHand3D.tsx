'use client';

import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '@/store/useGameStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { canJumpIn, canPlayCardWithCombo } from '@/engine/rules';
import { Card } from '@/types/game';
import { Card3D } from './Card3D';

interface HandCardItemProps {
  card: Card;
  index: number;
  total: number;
  playable: boolean;
  isJumpInCandidate: boolean;
  onPlay: (cardId: string) => void;
}

function HandCardItem({
  card,
  index,
  total,
  playable,
  isJumpInCandidate,
  onPlay,
}: HandCardItemProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const highlightPlayable = useSettingsStore((s) => s.gameplay.highlightPlayableCards);
  const playConfirmation = useSettingsStore((s) => s.gameplay.playConfirmation);

  const mid = (total - 1) / 2;
  const offset = index - mid;
  const spread = Math.min(0.44, 3.3 / Math.max(total, 5));

  const baseX = offset * spread;
  const baseY = -Math.abs(offset) * 0.03 + (playable && highlightPlayable ? 0.08 : 0);
  const baseZ = index * 0.016;
  const baseRotZ = -offset * 0.06;

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;

    const step = Math.min(1, delta * 16);
    const targetX = baseX;
    const targetY = hovered ? baseY + 0.3 : baseY;
    const targetZ = hovered ? baseZ + 0.22 : baseZ;
    const targetRotX = hovered ? -0.14 : -0.28;
    const targetRotZ = hovered ? baseRotZ * 0.25 : baseRotZ;
    const targetScale = hovered ? 1.15 : 1;

    g.position.x = THREE.MathUtils.lerp(g.position.x, targetX, step);
    g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, step);
    g.position.z = THREE.MathUtils.lerp(g.position.z, targetZ, step);

    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, targetRotX, step);
    g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, targetRotZ, step);

    const nextS = THREE.MathUtils.lerp(g.scale.x, targetScale, step);
    g.scale.setScalar(nextS);
  });

  const handleTrigger = () => {
    if (playable || isJumpInCandidate) {
      onPlay(card.id);
    }
  };

  return (
    <group ref={groupRef} position={[baseX, baseY, baseZ]} rotation={[-0.28, 0, baseRotZ]}>
      <Card3D
        card={card}
        highlighted={highlightPlayable && (playable || isJumpInCandidate)}
        onPointerOver={() => {
          setHovered(true);
          document.body.style.cursor = playable || isJumpInCandidate ? 'pointer' : 'default';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'default';
        }}
        onClick={playConfirmation === 'single_click' ? handleTrigger : undefined}
        onDoubleClick={playConfirmation === 'double_click' ? handleTrigger : undefined}
      />
    </group>
  );
}

export function PlayerHand3D() {
  const players = useGameStore((s) => s.players);
  const currentTurnIndex = useGameStore((s) => s.currentTurnIndex);
  const phase = useGameStore((s) => s.phase);
  const discardPile = useGameStore((s) => s.discardPile);
  const activeColor = useGameStore((s) => s.activeColor);
  const pendingDrawCount = useGameStore((s) => s.pendingDrawCount);
  const rules = useGameStore((s) => s.rules);
  const playCard = useGameStore((s) => s.playCard);
  const triggerJumpIn = useGameStore((s) => s.triggerJumpIn);

  const localPlayer = players.find((p) => !p.isBot);
  if (!localPlayer || phase === 'menu') return null;

  const isMyTurn = phase === 'playing' && players[currentTurnIndex]?.id === localPlayer.id;
  const topDiscard = discardPile[discardPile.length - 1];

  const handleCardAction = (cardId: string) => {
    if (isMyTurn) {
      playCard(localPlayer.id, cardId);
    } else if (phase === 'playing') {
      triggerJumpIn(localPlayer.id, cardId);
    }
  };

  return (
    <group position={[0, 1.44, 2.86]} scale={0.62}>
      {localPlayer.hand.map((card, index) => {
        const playable =
          isMyTurn &&
          !!topDiscard &&
          canPlayCardWithCombo(
            card,
            localPlayer.hand,
            topDiscard,
            activeColor,
            pendingDrawCount,
            rules
          );
        const jumpInOk =
          !isMyTurn &&
          phase === 'playing' &&
          !!topDiscard &&
          canJumpIn(card, topDiscard, rules);

        return (
          <HandCardItem
            key={card.id}
            card={card}
            index={index}
            total={localPlayer.hand.length}
            playable={playable}
            isJumpInCandidate={jumpInOk}
            onPlay={handleCardAction}
          />
        );
      })}
    </group>
  );
}'use client';

import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '@/store/useGameStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { canJumpIn, isCardPlayable } from '@/engine/rules';
import { Card } from '@/types/game';
import { Card3D } from './Card3D';

interface HandCardItemProps {
  card: Card;
  index: number;
  total: number;
  playable: boolean;
  isJumpInCandidate: boolean;
  onPlay: (cardId: string) => void;
}

function HandCardItem({
  card,
  index,
  total,
  playable,
  isJumpInCandidate,
  onPlay,
}: HandCardItemProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const highlightPlayable = useSettingsStore((s) => s.gameplay.highlightPlayableCards);
  const playConfirmation = useSettingsStore((s) => s.gameplay.playConfirmation);

  const mid = (total - 1) / 2;
  const offset = index - mid;
  const spread = Math.min(0.44, 3.3 / Math.max(total, 5));

  const baseX = offset * spread;
  const baseY = -Math.abs(offset) * 0.03 + (playable && highlightPlayable ? 0.08 : 0);
  const baseZ = index * 0.016;
  const baseRotZ = -offset * 0.06;

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;

    const step = Math.min(1, delta * 16);
    const targetX = baseX;
    const targetY = hovered ? baseY + 0.3 : baseY;
    const targetZ = hovered ? baseZ + 0.22 : baseZ;
    const targetRotX = hovered ? -0.14 : -0.28;
    const targetRotZ = hovered ? baseRotZ * 0.25 : baseRotZ;
    const targetScale = hovered ? 1.15 : 1;

    g.position.x = THREE.MathUtils.lerp(g.position.x, targetX, step);
    g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, step);
    g.position.z = THREE.MathUtils.lerp(g.position.z, targetZ, step);

    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, targetRotX, step);
    g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, targetRotZ, step);

    const nextS = THREE.MathUtils.lerp(g.scale.x, targetScale, step);
    g.scale.setScalar(nextS);
  });

  const handleTrigger = () => {
    if (playable || isJumpInCandidate) {
      onPlay(card.id);
    }
  };

  return (
    <group ref={groupRef} position={[baseX, baseY, baseZ]} rotation={[-0.28, 0, baseRotZ]}>
      <Card3D
        card={card}
        highlighted={highlightPlayable && (playable || isJumpInCandidate)}
        onPointerOver={() => {
          setHovered(true);
          document.body.style.cursor = playable || isJumpInCandidate ? 'pointer' : 'default';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'default';
        }}
        onClick={playConfirmation === 'single_click' ? handleTrigger : undefined}
        onDoubleClick={playConfirmation === 'double_click' ? handleTrigger : undefined}
      />
    </group>
  );
}

export function PlayerHand3D() {
  const players = useGameStore((s) => s.players);
  const currentTurnIndex = useGameStore((s) => s.currentTurnIndex);
  const phase = useGameStore((s) => s.phase);
  const discardPile = useGameStore((s) => s.discardPile);
  const activeColor = useGameStore((s) => s.activeColor);
  const pendingDrawCount = useGameStore((s) => s.pendingDrawCount);
  const rules = useGameStore((s) => s.rules);
  const playCard = useGameStore((s) => s.playCard);
  const triggerJumpIn = useGameStore((s) => s.triggerJumpIn);

  const localPlayer = players.find((p) => !p.isBot);
  if (!localPlayer || phase === 'menu') return null;

  const isMyTurn = phase === 'playing' && players[currentTurnIndex]?.id === localPlayer.id;
  const topDiscard = discardPile[discardPile.length - 1];

  const handleCardAction = (cardId: string) => {
    if (isMyTurn) {
      playCard(localPlayer.id, cardId);
    } else if (phase === 'playing') {
      triggerJumpIn(localPlayer.id, cardId);
    }
  };

  return (
    <group position={[0, 1.44, 2.86]} scale={0.62}>
      {localPlayer.hand.map((card, index) => {
        const playable =
          isMyTurn &&
          !!topDiscard &&
          isCardPlayable(card, topDiscard, activeColor, pendingDrawCount, rules);
        const jumpInOk =
          !isMyTurn &&
          phase === 'playing' &&
          !!topDiscard &&
          canJumpIn(card, topDiscard, rules);

        return (
          <HandCardItem
            key={card.id}
            card={card}
            index={index}
            total={localPlayer.hand.length}
            playable={playable}
            isJumpInCandidate={jumpInOk}
            onPlay={handleCardAction}
          />
        );
      })}
    </group>
  );
}
