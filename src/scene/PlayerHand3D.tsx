'use client';

import React, { useState } from 'react';
import { useSpring, animated } from '@react-spring/three';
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
  const [hovered, setHovered] = useState(false);
  const highlightPlayable = useSettingsStore((s) => s.gameplay.highlightPlayableCards);
  const playConfirmation = useSettingsStore((s) => s.gameplay.playConfirmation);

  const mid = (total - 1) / 2;
  const offset = index - mid;
  const spread = Math.min(0.42, 3.2 / Math.max(total, 5));

  const baseX = offset * spread;
  const baseY = -Math.abs(offset) * 0.028 + (playable && highlightPlayable ? 0.08 : 0);
  const baseZ = index * 0.015;
  const baseRotZ = -offset * 0.055;

  const { pos, rot, sc } = useSpring({
    pos: hovered
      ? [baseX, baseY + 0.28, baseZ + 0.2]
      : [baseX, baseY, baseZ],
    rot: hovered
      ? [-0.14, 0, baseRotZ * 0.25]
      : [-0.28, 0, baseRotZ],
    sc: hovered ? 1.15 : 1,
    config: { tension: 280, friction: 24 },
  });

  const handleTrigger = () => {
    if (playable || isJumpInCandidate) {
      onPlay(card.id);
    }
  };

  return (
    <animated.group
      position={pos as unknown as [number, number, number]}
      rotation={rot as unknown as [number, number, number]}
      scale={sc}
    >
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
    </animated.group>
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
    <group position={[0, 1.32, 2.95]} scale={0.64}>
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
