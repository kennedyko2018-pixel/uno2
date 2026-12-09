'use client';

import React, { useMemo, useRef, useState } from 'react';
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
  indexInRow: number;
  cardsInRow: number;
  rowIndex: number;
  rowCount: number;
  maxCardsInAnyRow: number;
  hovered: boolean;
  hoveredIndexInSameRow: number | null;
  playable: boolean;
  selected: boolean;
  isRecentlyDrawn: boolean;
  isJumpInCandidate: boolean;
  onHoverChange: (cardId: string | null) => void;
  onSelectOrPlay: (cardId: string) => void;
}

const CARD_Z_STEP = 0.032;

function HandCardItem({
  card,
  indexInRow,
  cardsInRow,
  rowIndex,
  rowCount,
  maxCardsInAnyRow,
  hovered,
  hoveredIndexInSameRow,
  playable,
  selected,
  isRecentlyDrawn,
  isJumpInCandidate,
  onHoverChange,
  onSelectOrPlay,
}: HandCardItemProps) {
  const groupRef = useRef<THREE.Group>(null);
  const highlightPlayable = useSettingsStore((s) => s.gameplay.highlightPlayableCards);
  const playConfirmation = useSettingsStore((s) => s.gameplay.playConfirmation);

  const mid = (cardsInRow - 1) / 2;
  const offset = indexInRow - mid;
  const rowFromFront = rowCount - 1 - rowIndex;

  // Espaçamento generoso que não esmaga as cartas quando a mão enche
  const maxSpan = rowCount === 1 ? 4.65 : 4.85;
  const maxSpread = rowCount === 1 ? 0.56 : 0.5;
  const spread = Math.min(maxSpread, maxSpan / Math.max(cardsInRow, 5));

  // Afastamento lateral suave das cartas vizinhas quando alguma carta da fileira está em hover
  let neighborPushX = 0;
  if (hoveredIndexInSameRow !== null && hoveredIndexInSameRow !== indexInRow) {
    const dist = indexInRow - hoveredIndexInSameRow;
    const dir = dist > 0 ? 1 : -1;
    neighborPushX = dir * 0.17 * Math.exp(-Math.abs(dist) * 0.55);
  }

  const rowBaseY = rowFromFront * 0.64 - (rowCount - 1) * 0.16;
  const rowBaseZ = -rowFromFront * 0.36;

  const baseX = offset * spread + neighborPushX;
  const archDrop = Math.abs(offset) * (rowCount === 1 ? 0.022 : 0.015);
  const playableLift = playable && highlightPlayable ? 0.08 : 0;
  const baseY = rowBaseY - archDrop + playableLift;
  const baseZ = rowBaseZ + indexInRow * CARD_Z_STEP;

  const angleStep = rowCount === 1 ? 0.042 : 0.028;
  const maxAngle = rowCount === 1 ? 0.2 : 0.14;
  const baseRotZ = THREE.MathUtils.clamp(-offset * angleStep, -maxAngle, maxAngle);

  // Camada frontal garantida na frente de TODAS as cartas de TODAS as fileiras
  const frontLayerZ = maxCardsInAnyRow * CARD_Z_STEP + 0.24;

  useFrame(({ clock }, delta) => {
    const g = groupRef.current;
    if (!g) return;

    const step = Math.min(1, delta * 16);
    const lifted = selected || hovered || isRecentlyDrawn;
    const recentBob =
      isRecentlyDrawn && !selected && !hovered
        ? Math.sin(clock.getElapsedTime() * 5.2) * 0.025
        : 0;

    const targetX = baseX;
    const targetY = hovered
      ? baseY + (rowFromFront > 0 ? 0.22 : 0.34)
      : selected
      ? baseY + 0.3
      : isRecentlyDrawn
      ? baseY + 0.26 + recentBob
      : baseY;

    const targetZ = hovered
      ? frontLayerZ + 0.12
      : selected
      ? frontLayerZ + 0.04 + indexInRow * 0.004
      : isRecentlyDrawn
      ? frontLayerZ
      : baseZ;

    const targetRotX = lifted ? -0.1 : -0.24;
    const targetRotZ = hovered
      ? 0
      : selected || isRecentlyDrawn
      ? baseRotZ * 0.15
      : baseRotZ;
    const targetScale = hovered ? 1.17 : selected ? 1.13 : isRecentlyDrawn ? 1.12 : 1;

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
    <group ref={groupRef} position={[baseX, baseY, baseZ]} rotation={[-0.24, 0, baseRotZ]}>
      <Card3D
        card={card}
        highlighted={
          selected || isRecentlyDrawn || (highlightPlayable && (playable || isJumpInCandidate))
        }
        onPointerOver={() => {
          onHoverChange(card.id);
          document.body.style.cursor = canInteract ? 'pointer' : 'default';
        }}
        onPointerOut={() => {
          onHoverChange(null);
          document.body.style.cursor = 'default';
        }}
        onClick={playConfirmation === 'single_click' ? handleTrigger : undefined}
        onDoubleClick={playConfirmation === 'double_click' ? handleTrigger : undefined}
      />

      {isRecentlyDrawn && !selected && (
        <Html position={[0, 0.64, 0.05]} center>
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

  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);

  const localPlayer = players.find((p) => p.id === localPlayerId);
  const hand = localPlayer?.hand ?? [];

  // Divide em 1, 2 ou 3 fileiras conforme o tamanho da mão
  const rows = useMemo(() => {
    const total = hand.length;
    if (total === 0) return [] as Card[][];
    const rowCount = total > 20 ? 3 : total > 10 ? 2 : 1;
    if (rowCount === 1) return [hand];

    const result: Card[][] = [];
    let cursor = 0;
    for (let r = 0; r < rowCount; r++) {
      const remainingCards = total - cursor;
      const remainingRows = rowCount - r;
      // Fileira da frente (última) recebe o resto maior para estabilidade visual
      const count =
        r === rowCount - 1 ? remainingCards : Math.floor(remainingCards / remainingRows);
      result.push(hand.slice(cursor, cursor + count));
      cursor += count;
    }
    return result;
  }, [hand]);

  if (!localPlayer || phase === 'menu') return null;

  const isMyTurn = phase === 'playing' && players[currentTurnIndex]?.id === localPlayer.id;
  const topDiscard = discardPile[discardPile.length - 1];
  const firstSelected =
    selectedCardIds.length > 0
      ? localPlayer.hand.find((c) => c.id === selectedCardIds[0])
      : undefined;

  const maxCardsInAnyRow = rows.reduce((max, row) => Math.max(max, row.length), 1);

  const handleCardAction = (cardId: string) => {
    if (isMyTurn) {
      handleLocalCardClick(cardId);
    } else if (phase === 'playing') {
      triggerJumpIn(localPlayer.id, cardId);
    }
  };

  const handleHoverChange = (cardId: string | null) => {
    setHoveredCardId((prev) => {
      if (cardId !== null) return cardId;
      return prev;
    });
    if (cardId === null) {
      setHoveredCardId(null);
    }
  };

  const handScale = rows.length >= 3 ? 0.54 : rows.length === 2 ? 0.58 : 0.62;

  return (
    <group position={[0, 1.44, 2.86]} scale={handScale}>
      {rows.map((rowCards, rowIndex) => {
        const hoveredIdxInThisRow = hoveredCardId
          ? rowCards.findIndex((c) => c.id === hoveredCardId)
          : -1;

        return rowCards.map((card, indexInRow) => {
          const isSelected = selectedCardIds.includes(card.id);
          const isRecentlyDrawn = isMyTurn && card.id === recentlyDrawnCardId;
          const matchesSelectionValue = Boolean(
            firstSelected && firstSelected.value === card.value
          );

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
              indexInRow={indexInRow}
              cardsInRow={rowCards.length}
              rowIndex={rowIndex}
              rowCount={rows.length}
              maxCardsInAnyRow={maxCardsInAnyRow}
              hovered={hoveredCardId === card.id}
              hoveredIndexInSameRow={hoveredIdxInThisRow >= 0 ? hoveredIdxInThisRow : null}
              playable={playable}
              selected={isSelected}
              isRecentlyDrawn={isRecentlyDrawn}
              isJumpInCandidate={jumpInOk}
              onHoverChange={handleHoverChange}
              onSelectOrPlay={handleCardAction}
            />
          );
        });
      })}
    </group>
  );
}
