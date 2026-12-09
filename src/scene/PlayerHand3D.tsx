'use client';

import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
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
  selected: boolean;
  isRecentlyDrawn: boolean;
  isJumpInCandidate: boolean;
  onSelectOrPlay: (cardId: string) => void;
}

function HandCardItem({
  card,
  index,
  total,
  playable,
  selected,
  isRecentlyDrawn,
  isJumpInCandidate,
  onSelectOrPlay,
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

  useFrame(({ clock }, delta) => {
    const g = groupRef.current;
    if (!g) return;

    const step = Math.min(1, delta * 16);
    const lifted = selected || hovered || isRecentlyDrawn;
    const recentBob =
      isRecentlyDrawn && !selected ? Math.sin(clock.getElapsedTime() * 5.2) * 0.025 : 0;

    const targetX = baseX;
    const targetY = selected
      ? baseY + 0.34
      : isRecentlyDrawn
      ? baseY + 0.28 + recentBob
      : hovered
      ? baseY + 0.26
      : baseY;
    const targetZ = selected
      ? baseZ + 0.26
      : isRecentlyDrawn
      ? baseZ + 0.22
      : hovered
      ? baseZ + 0.18
      : baseZ;
    const targetRotX = lifted ? -0.13 : -0.28;
    const targetRotZ =
      selected || isRecentlyDrawn ? baseRotZ * 0.15 : hovered ? baseRotZ * 0.3 : baseRotZ;
    const targetScale = selected ? 1.14 : isRecentlyDrawn ? 1.12 : hovered ? 1.1 : 1;

    g.position.x = THREE.MathUtils.lerp(g.position.x, targetX, step);
    g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, step);
    g.position.z = THREE.MathUtils.lerp(g.position.z, targetZ, step);

    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, targetRotX, step);
    g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, targetRotZ, step);

    const nextS = THREE.MathUtils.lerp(g.scale.x, targetScale, step);
    g.scale.setScalar(nextS);
  });

  const canInteract = selected || playable || isJumpInCandidate;

  const handleTrigger = () => {
    if (canInteract) {
      onSelectOrPlay(card.id);
    }
  };

  return (
    <group ref={groupRef} position={[baseX, baseY, baseZ]} rotation={[-0.28, 0, baseRotZ]}>
      <Card3D
        card={card}
        highlighted={
          selected || isRecentlyDrawn || (highlightPlayable && (playable || isJumpInCandidate))
        }
        onPointerOver={() => {
          setHovered(true);
          document.body.style.cursor = canInteract ? 'pointer' : 'default';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'default';
        }}
        onClick={playConfirmation === 'single_click' ? handleTrigger : undefined}
        onDoubleClick={playConfirmation === 'double_click' ? handleTrigger : undefined}
      />

      {isRecentlyDrawn && !selected && (
        <Html position={[0, 0.62, 0.04]} center>
          <div className="px-2.5 py-0.5 rounded-full bg-kpixel-orange text-black font-display font-black text-[10px] tracking-wide shadow-kpixel-glow whitespace-nowrap pointer-events-none select-none animate-bounce">
            NOVA • JOGAR
          </div>
        </Html>
      )}
    </group>
  );
}

export function PlayerHand3D() {
  const players = useGameStore((s) => s.players);
  const localPlayerId = useGameStore((s) => s.localPlayerId);
  const currentTurnIndex = useGameStore((s) => s.currentTurnIndex);
  const phase = useGameStore((s) => s.phase);
  const discardPile = useGameStore((s) => s.discardPile);
  const activeColor = useGameStore((s) => s.activeColor);
  const pendingDrawCount = useGameStore((s) => s.pendingDrawCount);
  const selectedCardIds = useGameStore((s) => s.selectedCardIds);
  const recentlyDrawnCardId = useGameStore((s) => s.recentlyDrawnCardId);
  const rules = useGameStore((s) => s.rules);
  const handleLocalCardClick = useGameStore((s) => s.handleLocalCardClick);
  const triggerJumpIn = useGameStore((s) => s.triggerJumpIn);

  const localPlayer = players.find((p) => p.id === localPlayerId);
  if (!localPlayer || phase === 'menu') return null;

  const isMyTurn = phase === 'playing' && players[currentTurnIndex]?.id === localPlayer.id;
  const topDiscard = discardPile[discardPile.length - 1];
  const firstSelected =
    selectedCardIds.length > 0
      ? localPlayer.hand.find((c) => c.id === selectedCardIds[0])
      : undefined;

  const handleCardAction = (cardId: string) => {
    if (isMyTurn) {
      handleLocalCardClick(cardId);
    } else if (phase === 'playing') {
      triggerJumpIn(localPlayer.id, cardId);
    }
  };

  return (
    <group position={[0, 1.44, 2.86]} scale={0.62}>
      {localPlayer.hand.map((card, index) => {
        const isSelected = selectedCardIds.includes(card.id);
        const isRecentlyDrawn = isMyTurn && card.id === recentlyDrawnCardId;
        const matchesSelectionValue = Boolean(firstSelected && firstSelected.value === card.value);

        const playable =
          isMyTurn &&
          !!topDiscard &&
          (matchesSelectionValue ||
            canPlayCardWithCombo(
              card,
              localPlayer.hand,
              topDiscard,
              activeColor,
              pendingDrawCount,
              rules
            ));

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
            selected={isSelected}
            isRecentlyDrawn={isRecentlyDrawn}
            isJumpInCandidate={jumpInOk}
            onSelectOrPlay={handleCardAction}
          />
        );
      })}
    </group>
  );
}
