import { create } from 'zustand';
import {
  BotDifficulty,
  Card,
  CardColor,
  GameRules,
  GameStateSnapshot,
  Player,
  TableTheme,
} from '@/types/game';
import {
  AVATAR_PRESETS,
  CARD_COLORS,
  createDeck,
  reshuffleDiscardIntoDraw,
  RULE_PRESETS,
} from '@/engine/deck';
import {
  canJumpIn,
  getCardLabel,
  getNextPlayerIndex,
  isCardPlayable,
  sortHand,
} from '@/engine/rules';
import {
  ANGRY_QUOTES,
  CELEBRATE_QUOTES,
  decideBotMove,
  pickRandomQuote,
} from '@/engine/botAI';
import { soundFX } from '@/lib/audio';
import { useSettingsStore } from './useSettingsStore';
import { useProfileStore } from './useProfileStore';

export interface StartMatchConfig {
  playerCount: 2 | 3 | 4;
  botDifficulty: BotDifficulty;
  rules: GameRules;
  tableTheme: TableTheme;
  customPlayers?: Player[];
}

interface GameStore extends GameStateSnapshot {
  localCardsPlayedCount: number;
  hasDrawnThisTurn: boolean;
  startMatch: (config: StartMatchConfig) => void;
  returnToMenu: () => void;
  playCard: (playerId: string, cardId: string, chosenColor?: CardColor, targetPlayerId?: string) => void;
  confirmWildColor: (color: CardColor) => void;
  confirmTargetPlayer: (targetPlayerId: string) => void;
  drawFromDeck: (playerId: string) => void;
  passTurn: (playerId: string) => void;
  callKuno: (playerId: string) => void;
  catchUnprotectedKuno: (accuserId: string, targetId: string) => void;
  triggerJumpIn: (playerId: string, cardId: string) => void;
  syncExternalState: (snapshot: Partial<GameStateSnapshot>) => void;
}

let botTimeoutId: ReturnType<typeof setTimeout> | null = null;

function clearScheduledBot() {
  if (botTimeoutId) {
    clearTimeout(botTimeoutId);
    botTimeoutId = null;
  }
}

function makeLog(message: string, highlightColor?: CardColor | 'orange') {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    message,
    timestamp: Date.now(),
    highlightColor,
  };
}

const NUMBER_VALUES = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

const INITIAL_STATE: GameStateSnapshot = {
  phase: 'menu',
  players: [],
  currentTurnIndex: 0,
  direction: 1,
  drawPile: [],
  discardPile: [],
  activeColor: 'red',
  pendingDrawCount: 0,
  pendingWildCard: null,
  pendingTargetAction: null,
  lastActionBy: null,
  winnerId: null,
  rules: RULE_PRESETS.kuno,
  tableTheme: 'kpixel_studio',
  flyingCards: [],
  cameraShakeIntensity: 0,
  actionLog: [],
};

export const useGameStore = create<GameStore>((set, get) => {
  const scheduleBotTurnIfNeeded = () => {
    clearScheduledBot();
    const state = get();
    if (state.phase !== 'playing') return;

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer || !currentPlayer.isBot) return;

    const topDiscard = state.discardPile[state.discardPile.length - 1];
    const botSpeed = useSettingsStore.getState().gameplay.botSpeed;

    set((s) => ({
      players: s.players.map((p) =>
        p.id === currentPlayer.id ? { ...p, animationState: 'thinking' } : p
      ),
    }));

    const decision = decideBotMove(
      currentPlayer,
      state.players,
      topDiscard,
      state.activeColor,
      state.pendingDrawCount,
      state.rules,
      botSpeed
    );

    botTimeoutId = setTimeout(() => {
      const freshState = get();
      if (freshState.phase !== 'playing') return;
      if (freshState.players[freshState.currentTurnIndex]?.id !== currentPlayer.id) return;

      if (decision.action === 'play' && decision.card) {
        if (currentPlayer.hand.length === 2 && Math.random() < 0.9) {
          get().callKuno(currentPlayer.id);
        }
        get().playCard(
          currentPlayer.id,
          decision.card.id,
          decision.chosenColor,
          decision.targetPlayerId
        );
      } else {
        get().drawFromDeck(currentPlayer.id);
      }
    }, decision.thinkingMs);
  };

  const triggerAngryReaction = (targetId: string, shakeIntensity = 0.25) => {
    soundFX.play('angry');
    set((s) => ({
      cameraShakeIntensity: shakeIntensity,
      players: s.players.map((p) =>
        p.id === targetId
          ? {
              ...p,
              animationState: 'angry',
              speechBubble: pickRandomQuote(ANGRY_QUOTES),
            }
          : p
      ),
    }));

    setTimeout(() => {
      set((s) => ({
        cameraShakeIntensity: 0,
        players: s.players.map((p) =>
          p.id === targetId && p.animationState === 'angry'
            ? { ...p, animationState: 'idle', speechBubble: null }
            : p
        ),
      }));
    }, 1800);
  };

  const resolvePlayedCard = (
    playerId: string,
    card: Card,
    chosenColor?: CardColor,
    targetPlayerId?: string
  ) => {
    const state = get();
    const playerIdx = state.players.findIndex((p) => p.id === playerId);
    if (playerIdx === -1) return;

    const player = state.players[playerIdx];
    const autoSort = useSettingsStore.getState().gameplay.autoSortHand;

    const isSpecialSound =
      card.color === 'wild' ||
      ['draw2', 'skip', 'reverse', 'k_shield', 'mass_discard'].includes(card.value);
    soundFX.play(isSpecialSound ? 'special' : 'card_play');

    let discardedCards: Card[] = [card];
    let remainingHand = player.hand.filter((c) => c.id !== card.id);

    if (card.value === 'mass_discard' && card.color !== 'wild') {
      const extras = remainingHand.filter((c) => c.color === card.color);
      discardedCards = [...extras, card];
      remainingHand = remainingHand.filter((c) => c.color !== card.color);
    }

    if (!player.isBot && autoSort) {
      remainingHand = sortHand(remainingHand);
    }

    const nextActiveColor: CardColor =
      card.color === 'wild' ? (chosenColor ?? 'red') : card.color;

    let nextDirection = state.direction;
    let nextPendingDraw = state.pendingDrawCount;
    let stepCount = 1;
    let updatedPlayers = state.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            hand: remainingHand,
            animationState: 'playing' as const,
            hasCalledKuno: remainingHand.length === 1 ? p.hasCalledKuno : false,
          }
        : p
    );

    let logMsg = `${player.name} jogou ${getCardLabel(card.value)}`;
    let angryTargetId: string | null = null;
    let shake = 0;

    if (card.value === 'reverse') {
      if (updatedPlayers.length === 2) {
        stepCount = 2;
      } else {
        nextDirection = (state.direction * -1) as 1 | -1;
      }
      logMsg = `${player.name} inverteu o sentido!`;
    } else if (card.value === 'skip') {
      const skippedIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, 1);
      angryTargetId = updatedPlayers[skippedIdx].id;
      stepCount = 2;
      logMsg = `${player.name} bloqueou ${updatedPlayers[skippedIdx].name}!`;
    } else if (card.value === 'draw2') {
      nextPendingDraw += 2;
      const victimIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, 1);
      angryTargetId = updatedPlayers[victimIdx].id;
      shake = 0.2;
      logMsg = `${player.name} mandou +2 (Total: +${nextPendingDraw})!`;
    } else if (card.value === 'wild4') {
      nextPendingDraw += 4;
      const victimIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, 1);
      angryTargetId = updatedPlayers[victimIdx].id;
      shake = 0.45;
      logMsg = `${player.name} lançou Coringa +4!`;
    } else if (card.value === 'wild_sniper' && targetPlayerId) {
      let drawPile = [...state.drawPile];
      let discardPile = [...state.discardPile];
      const drawn: Card[] = [];

      for (let i = 0; i < 4; i++) {
        if (drawPile.length === 0) {
          const reshuffled = reshuffleDiscardIntoDraw(discardPile);
          drawPile = reshuffled.newDrawPile;
          discardPile = reshuffled.newDiscardPile;
        }
        const popped = drawPile.pop();
        if (popped) drawn.push(popped);
      }

      updatedPlayers = updatedPlayers.map((p) =>
        p.id === targetPlayerId
          ? { ...p, hand: !p.isBot && autoSort ? sortHand([...p.hand, ...drawn]) : [...p.hand, ...drawn] }
          : p
      );
      angryTargetId = targetPlayerId;
      shake = 0.5;
      const targetName = updatedPlayers.find((p) => p.id === targetPlayerId)?.name ?? 'Alvo';
      logMsg = `${player.name} acertou +4 Sniper em ${targetName}!`;
    } else if (card.value === 'k_shield' && state.pendingDrawCount > 0) {
      nextDirection = (state.direction * -1) as 1 | -1;
      const victimIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, 1);
      angryTargetId = updatedPlayers[victimIdx].id;
      shake = 0.35;
      logMsg = `${player.name} ativou K-SHIELD e refletiu +${nextPendingDraw}!`;
    } else if (state.rules.sevenZero && card.value === '7' && targetPlayerId) {
      const target = updatedPlayers.find((p) => p.id === targetPlayerId);
      if (target) {
        const myHand = remainingHand;
        const theirHand = target.hand;
        updatedPlayers = updatedPlayers.map((p) => {
          if (p.id === playerId) return { ...p, hand: !p.isBot && autoSort ? sortHand(theirHand) : theirHand };
          if (p.id === targetPlayerId) return { ...p, hand: !p.isBot && autoSort ? sortHand(myHand) : myHand };
          return p;
        });
        logMsg = `${player.name} trocou de mão com ${target.name} (Regra do 7)!`;
      }
    } else if (state.rules.sevenZero && card.value === '0') {
      const hands = updatedPlayers.map((p) => p.hand);
      updatedPlayers = updatedPlayers.map((p, idx) => {
        const donorIdx = getNextPlayerIndex(idx, (nextDirection * -1) as 1 | -1, updatedPlayers.length, 1);
        const newHand = hands[donorIdx];
        return { ...p, hand: !p.isBot && autoSort ? sortHand(newHand) : newHand };
      });
      logMsg = `${player.name} jogou 0 — todas as mãos rotacionaram!`;
    }

    const decoratedDiscards = discardedCards.map((c) => ({
      ...c,
      discardRotation: (Math.random() - 0.5) * 0.36,
    }));

    const flyingAnim = {
      id: `fly_${Date.now()}`,
      card,
      fromSeat: player.seatIndex,
      toSeat: 'discard' as const,
      startedAt: Date.now(),
      durationMs: 460,
    };

    const nextTurnIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, stepCount);
    const hasWon = remainingHand.length === 0;

    set((s) => ({
      phase: hasWon ? 'round_over' : 'animating',
      players: updatedPlayers,
      direction: nextDirection,
      activeColor: nextActiveColor,
      pendingDrawCount: nextPendingDraw,
      pendingWildCard: null,
      pendingTargetAction: null,
      hasDrawnThisTurn: false,
      discardPile: [...s.discardPile, ...decoratedDiscards],
      lastActionBy: playerId,
      winnerId: hasWon ? playerId : null,
      flyingCards: [...s.flyingCards, flyingAnim],
      localCardsPlayedCount: !player.isBot ? s.localCardsPlayedCount + discardedCards.length : s.localCardsPlayedCount,
      actionLog: [makeLog(logMsg, nextActiveColor), ...s.actionLog].slice(0, 12),
    }));

    if (hasWon) {
      clearScheduledBot();
      soundFX.play('win');
      useProfileStore.getState().recordGameResult(!player.isBot, get().localCardsPlayedCount);
      set((s) => ({
        players: s.players.map((p) =>
          p.id === playerId ? { ...p, animationState: 'celebrating', speechBubble: 'VITÓRIA!' } : p
        ),
      }));
      return;
    }

    if (angryTargetId) {
      setTimeout(() => triggerAngryReaction(angryTargetId!, shake), 320);
    }

    setTimeout(() => {
      set((s) => ({
        phase: s.phase === 'round_over' ? 'round_over' : 'playing',
        currentTurnIndex: nextTurnIdx,
        flyingCards: s.flyingCards.filter((f) => f.id !== flyingAnim.id),
        players: s.players.map((p) =>
          p.id === playerId && p.animationState === 'playing'
            ? { ...p, animationState: 'idle' }
            : p
        ),
      }));
      scheduleBotTurnIfNeeded();
    }, 600);
  };

  return {
    ...INITIAL_STATE,
    localCardsPlayedCount: 0,
    hasDrawnThisTurn: false,

    startMatch: ({ playerCount, botDifficulty, rules, tableTheme, customPlayers }) => {
      clearScheduledBot();
      const deck = createDeck(rules.enableKunoCards);
      const profile = useProfileStore.getState();
      const autoSort = useSettingsStore.getState().gameplay.autoSortHand;

      const localAvatar =
        AVATAR_PRESETS.find((a) => a.id === profile.avatarId) ?? AVATAR_PRESETS[0];

      const botNames = ['Vortex', 'Blaze', 'Jade'];
      const seatLayout: Record<2 | 3 | 4, (0 | 1 | 2 | 3)[]> = {
        2: [0, 2],
        3: [0, 1, 3],
        4: [0, 1, 2, 3],
      };

      const players: Player[] =
        customPlayers ??
        seatLayout[playerCount].map((seatIndex, idx) => {
          const isBot = idx !== 0;
          const hand = deck.splice(0, 7);
          return {
            id: isBot ? `bot_${seatIndex}` : 'local_player',
            name: isBot ? botNames[idx - 1] : profile.name,
            seatIndex,
            isBot,
            difficulty: isBot ? botDifficulty : undefined,
            avatar: isBot ? AVATAR_PRESETS[idx % AVATAR_PRESETS.length] : localAvatar,
            hand: !isBot && autoSort ? sortHand(hand) : hand,
            hasCalledKuno: false,
            animationState: 'idle',
            knownMissingColors: [],
          };
        });

      // Carta inicial sempre numérica (0–9) para abertura limpa da rodada
      let firstCardIndex = deck.findIndex((c) => c.color !== 'wild' && NUMBER_VALUES.has(c.value));
      if (firstCardIndex === -1) firstCardIndex = 0;
      const [firstCard] = deck.splice(firstCardIndex, 1);
      firstCard.discardRotation = 0;

      const startColor: CardColor =
        firstCard.color === 'wild' ? CARD_COLORS[0] : firstCard.color;

      set({
        ...INITIAL_STATE,
        phase: 'playing',
        players,
        currentTurnIndex: 0,
        drawPile: deck,
        discardPile: [firstCard],
        activeColor: startColor,
        rules,
        tableTheme,
        localCardsPlayedCount: 0,
        hasDrawnThisTurn: false,
        actionLog: [makeLog('Partida iniciada! Boa sorte.', 'orange')],
      });
    },

    returnToMenu: () => {
      clearScheduledBot();
      set({ ...INITIAL_STATE, phase: 'menu', hasDrawnThisTurn: false });
    },

    playCard: (playerId, cardId, chosenColor, targetPlayerId) => {
      const state = get();
      if (state.phase !== 'playing') return;

      const currentPlayer = state.players[state.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== playerId) return;

      const card = currentPlayer.hand.find((c) => c.id === cardId);
      const topDiscard = state.discardPile[state.discardPile.length - 1];
      if (!card || !topDiscard) return;

      if (!isCardPlayable(card, topDiscard, state.activeColor, state.pendingDrawCount, state.rules)) {
        return;
      }

      if (!currentPlayer.isBot && card.color === 'wild' && !chosenColor) {
        set({ phase: 'choosing_color', pendingWildCard: card });
        return;
      }

      if (
        !currentPlayer.isBot &&
        !targetPlayerId &&
        (card.value === 'wild_sniper' || (state.rules.sevenZero && card.value === '7'))
      ) {
        set({
          phase: 'choosing_target',
          pendingWildCard: card,
          pendingTargetAction: card.value === 'wild_sniper' ? 'sniper_draw4' : 'swap_hand',
        });
        return;
      }

      resolvePlayedCard(playerId, card, chosenColor, targetPlayerId);
    },

    confirmWildColor: (color) => {
      const state = get();
      const card = state.pendingWildCard;
      const player = state.players[state.currentTurnIndex];
      if (!card || !player) return;

      if (card.value === 'wild_sniper') {
        set({
          activeColor: color,
          phase: 'choosing_target',
          pendingTargetAction: 'sniper_draw4',
        });
        return;
      }

      resolvePlayedCard(player.id, card, color);
    },

    confirmTargetPlayer: (targetPlayerId) => {
      const state = get();
      const card = state.pendingWildCard;
      const player = state.players[state.currentTurnIndex];
      if (!card || !player) return;

      resolvePlayedCard(player.id, card, state.activeColor, targetPlayerId);
    },

    drawFromDeck: (playerId) => {
      const state = get();
      if (state.phase !== 'playing' || state.hasDrawnThisTurn) return;

      const playerIdx = state.players.findIndex((p) => p.id === playerId);
      if (playerIdx !== state.currentTurnIndex) return;

      const player = state.players[playerIdx];
      const autoSort = useSettingsStore.getState().gameplay.autoSortHand;

      soundFX.play('card_draw');

      let drawPile = [...state.drawPile];
      let discardPile = [...state.discardPile];
      const wasPenaltyDraw = state.pendingDrawCount > 0;
      const cardsToDraw = wasPenaltyDraw ? state.pendingDrawCount : 1;
      const drawn: Card[] = [];

      const topDiscard = discardPile[discardPile.length - 1];
      const maxDraws = wasPenaltyDraw
        ? cardsToDraw
        : state.rules.drawUntilPlayable
        ? state.rules.maxDrawLimit
        : 1;

      for (let i = 0; i < maxDraws; i++) {
        if (drawPile.length === 0) {
          const reshuffled = reshuffleDiscardIntoDraw(discardPile);
          drawPile = reshuffled.newDrawPile;
          discardPile = reshuffled.newDiscardPile;
        }
        const popped = drawPile.pop();
        if (!popped) break;
        drawn.push(popped);

        if (
          !wasPenaltyDraw &&
          state.rules.drawUntilPlayable &&
          isCardPlayable(popped, topDiscard, state.activeColor, 0, state.rules)
        ) {
          break;
        }
      }

      const newHand =
        !player.isBot && autoSort ? sortHand([...player.hand, ...drawn]) : [...player.hand, ...drawn];

      const missingColors = Array.from(
        new Set([...(player.knownMissingColors ?? []), state.activeColor])
      ).slice(-2);

      // Verifica se comprou alguma carta jogável (quando não foi punição de +2/+4)
      const playableDrawnCard = !wasPenaltyDraw
        ? drawn.find((c) => isCardPlayable(c, topDiscard, state.activeColor, 0, state.rules))
        : undefined;

      const nextTurnIdx = getNextPlayerIndex(playerIdx, state.direction, state.players.length, 1);

      const flyingAnim = drawn[0]
        ? {
            id: `draw_${Date.now()}`,
            card: drawn[0],
            fromSeat: 'deck' as const,
            toSeat: player.seatIndex,
            startedAt: Date.now(),
            durationMs: 400,
          }
        : null;

      set((s) => ({
        phase: 'animating',
        drawPile,
        discardPile,
        pendingDrawCount: 0,
        flyingCards: flyingAnim ? [...s.flyingCards, flyingAnim] : s.flyingCards,
        players: s.players.map((p) =>
          p.id === playerId
            ? {
                ...p,
                hand: newHand,
                hasCalledKuno: false,
                animationState: 'drawing',
                knownMissingColors: missingColors,
              }
            : p
        ),
        actionLog: [
          makeLog(
            `${player.name} comprou ${drawn.length} carta${drawn.length > 1 ? 's' : ''}.`,
            wasPenaltyDraw ? 'red' : undefined
          ),
          ...s.actionLog,
        ].slice(0, 12),
      }));

      setTimeout(() => {
        // Se comprou carta jogável, permite jogar na hora!
        if (playableDrawnCard) {
          set((s) => ({
            phase: 'playing',
            hasDrawnThisTurn: true,
            flyingCards: flyingAnim
              ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
              : s.flyingCards,
            players: s.players.map((p) =>
              p.id === playerId ? { ...p, animationState: 'idle' } : p
            ),
            actionLog: !player.isBot
              ? [makeLog('Carta jogável comprada! Jogue ou passe a vez.', 'orange'), ...s.actionLog].slice(0, 12)
              : s.actionLog,
          }));

          if (player.isBot) {
            botTimeoutId = setTimeout(() => {
              const bestColor =
                playableDrawnCard.color === 'wild'
                  ? CARD_COLORS[Math.floor(Math.random() * CARD_COLORS.length)]
                  : undefined;
              const opponents = get().players.filter((p) => p.id !== player.id);
              const targetId =
                playableDrawnCard.value === 'wild_sniper' ||
                (get().rules.sevenZero && playableDrawnCard.value === '7')
                  ? opponents[0]?.id
                  : undefined;
              get().playCard(player.id, playableDrawnCard.id, bestColor, targetId);
            }, 650);
          }
          return;
        }

        // Caso contrário, passa o turno normalmente
        set((s) => ({
          phase: 'playing',
          currentTurnIndex: nextTurnIdx,
          hasDrawnThisTurn: false,
          flyingCards: flyingAnim
            ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
            : s.flyingCards,
          players: s.players.map((p) =>
            p.id === playerId ? { ...p, animationState: 'idle' } : p
          ),
        }));
        scheduleBotTurnIfNeeded();
      }, 580);
    },

    passTurn: (playerId) => {
      const state = get();
      if (state.phase !== 'playing' || !state.hasDrawnThisTurn) return;
      const playerIdx = state.players.findIndex((p) => p.id === playerId);
      if (playerIdx !== state.currentTurnIndex) return;

      const nextTurnIdx = getNextPlayerIndex(playerIdx, state.direction, state.players.length, 1);
      set((s) => ({
        currentTurnIndex: nextTurnIdx,
        hasDrawnThisTurn: false,
        actionLog: [makeLog(`${s.players[playerIdx].name} passou a vez.`), ...s.actionLog].slice(0, 12),
      }));
      scheduleBotTurnIfNeeded();
    },

    callKuno: (playerId) => {
      soundFX.play('kuno');
      set((s) => ({
        players: s.players.map((p) =>
          p.id === playerId
            ? {
                ...p,
                hasCalledKuno: true,
                speechBubble: pickRandomQuote(CELEBRATE_QUOTES),
              }
            : p
        ),
        actionLog: [
          makeLog(
            `${s.players.find((p) => p.id === playerId)?.name ?? 'Jogador'} gritou K-UNO!`,
            'orange'
          ),
          ...s.actionLog,
        ].slice(0, 12),
      }));

      setTimeout(() => {
        set((s) => ({
          players: s.players.map((p) =>
            p.id === playerId ? { ...p, speechBubble: null } : p
          ),
        }));
      }, 1800);
    },

    catchUnprotectedKuno: (accuserId, targetId) => {
      const state = get();
      const target = state.players.find((p) => p.id === targetId);
      if (!target || target.hand.length !== 1 || target.hasCalledKuno) return;

      const drawPile = [...state.drawPile];
      const penaltyCards = drawPile.splice(-2, 2);

      set((s) => ({
        drawPile,
        players: s.players.map((p) =>
          p.id === targetId ? { ...p, hand: [...p.hand, ...penaltyCards] } : p
        ),
        actionLog: [
          makeLog(`${target.name} esqueceu o K-UNO e levou +2!`, 'orange'),
          ...s.actionLog,
        ].slice(0, 12),
      }));
      triggerAngryReaction(targetId, 0.3);
    },

    triggerJumpIn: (playerId, cardId) => {
      const state = get();
      if (state.phase !== 'playing' || !state.rules.jumpIn) return;
      const playerIdx = state.players.findIndex((p) => p.id === playerId);
      if (playerIdx === -1 || playerIdx === state.currentTurnIndex) return;

      const card = state.players[playerIdx].hand.find((c) => c.id === cardId);
      const topDiscard = state.discardPile[state.discardPile.length - 1];
      if (!card || !topDiscard || !canJumpIn(card, topDiscard, state.rules)) return;

      clearScheduledBot();
      set({ currentTurnIndex: playerIdx });
      resolvePlayedCard(playerId, card);
    },

    syncExternalState: (snapshot) => set((s) => ({ ...s, ...snapshot })),
  };
});
