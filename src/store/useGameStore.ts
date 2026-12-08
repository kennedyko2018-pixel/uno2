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
import { useSettingsStore } from './useSettingsStore';
import { useProfileStore } from './useProfileStore';

export interface StartMatchConfig {
  playerCount: 2 | 3 | 4;
  botDifficulty: BotDifficulty;
  rules: GameRules;
  tableTheme: TableTheme;
  customPlayers?: Player[]; // Usado no modo Multiplayer Online
}

interface GameStore extends GameStateSnapshot {
  localCardsPlayedCount: number;
  startMatch: (config: StartMatchConfig) => void;
  returnToMenu: () => void;
  playCard: (playerId: string, cardId: string, chosenColor?: CardColor, targetPlayerId?: string) => void;
  confirmWildColor: (color: CardColor) => void;
  confirmTargetPlayer: (targetPlayerId: string) => void;
  drawFromDeck: (playerId: string) => void;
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
  /** Agenda o turno do Bot com tempos humanos e animação de 'thinking' */
  const scheduleBotTurnIfNeeded = () => {
    clearScheduledBot();
    const state = get();
    if (state.phase !== 'playing') return;

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer || !currentPlayer.isBot) return;

    const topDiscard = state.discardPile[state.discardPile.length - 1];
    const botSpeed = useSettingsStore.getState().gameplay.botSpeed;

    // Coloca o bot no estado visual de "pensando"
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
        // Bot grita K-UNO automaticamente ao baixar para 1 carta (90% de precisão)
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

  /** Dispara reação de raiva em um jogador atingido por +2, +4 ou Bloqueio */
  const triggerAngryReaction = (targetId: string, shakeIntensity = 0.25) => {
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

  /** Finaliza a jogada aplicando efeitos especiais, animações e passando o turno */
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

    // Remove carta(s) da mão (Mass Discard remove todas da mesma cor)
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

    // Efeitos especiais
    if (card.value === 'reverse') {
      if (updatedPlayers.length === 2) {
        stepCount = 2; // Em 2 jogadores, Inverter funciona como Bloqueio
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
      // +4 Direcionado: aplica compra imediata ao alvo escolhido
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
      // Reflete a compra acumulada invertendo o sentido
      nextDirection = (state.direction * -1) as 1 | -1;
      const victimIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, 1);
      angryTargetId = updatedPlayers[victimIdx].id;
      shake = 0.35;
      logMsg = `${player.name} ativou K-SHIELD e refletiu +${nextPendingDraw}!`;
    } else if (state.rules.sevenZero && card.value === '7' && targetPlayerId) {
      // Regra do 7: Troca de mãos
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
      // Regra do 0: Rotaciona todas as mãos no sentido do jogo
      const hands = updatedPlayers.map((p) => p.hand);
      updatedPlayers = updatedPlayers.map((p, idx) => {
        const donorIdx = getNextPlayerIndex(idx, (nextDirection * -1) as 1 | -1, updatedPlayers.length, 1);
        const newHand = hands[donorIdx];
        return { ...p, hand: !p.isBot && autoSort ? sortHand(newHand) : newHand };
      });
      logMsg = `${player.name} jogou 0 — todas as mãos rotacionaram!`;
    }

    // Adiciona cartas à pilha de descarte com rotação aleatória realista
    const decoratedDiscards = discardedCards.map((c) => ({
      ...c,
      discardRotation: (Math.random() - 0.5) * 0.42,
    }));

    const flyingAnim = {
      id: `fly_${Date.now()}`,
      card,
      fromSeat: player.seatIndex,
      toSeat: 'discard' as const,
      startedAt: Date.now(),
      durationMs: 480,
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
      discardPile: [...s.discardPile, ...decoratedDiscards],
      lastActionBy: playerId,
      winnerId: hasWon ? playerId : null,
      flyingCards: [...s.flyingCards, flyingAnim],
      localCardsPlayedCount: !player.isBot ? s.localCardsPlayedCount + discardedCards.length : s.localCardsPlayedCount,
      actionLog: [makeLog(logMsg, nextActiveColor), ...s.actionLog].slice(0, 12),
    }));

    if (hasWon) {
      clearScheduledBot();
      useProfileStore.getState().recordGameResult(!player.isBot, get().localCardsPlayedCount);
      set((s) => ({
        players: s.players.map((p) =>
          p.id === playerId ? { ...p, animationState: 'celebrating', speechBubble: 'VITÓRIA!' } : p
        ),
      }));
      return;
    }

    if (angryTargetId) {
      setTimeout(() => triggerAngryReaction(angryTargetId!, shake), 350);
    }

    // Aguarda animação de voo da carta concluir antes de liberar próximo turno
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
    }, 620);
  };

  return {
    ...INITIAL_STATE,
    localCardsPlayedCount: 0,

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

      // Primeira carta da pilha de descarte não pode ser Coringa
      let firstCardIndex = deck.findIndex((c) => c.color !== 'wild');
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
        actionLog: [makeLog('Partida iniciada! Boa sorte.', 'orange')],
      });
    },

    returnToMenu: () => {
      clearScheduledBot();
      set({ ...INITIAL_STATE, phase: 'menu' });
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

      // Se jogador local jogou Coringa sem escolher cor ainda, abre seletor
      if (!currentPlayer.isBot && card.color === 'wild' && !chosenColor) {
        set({ phase: 'choosing_color', pendingWildCard: card });
        return;
      }

      // Se jogador local jogou 7 (com regra 7-0) ou Sniper +4 sem alvo, abre seletor de alvo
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
      if (state.phase !== 'playing') return;

      const playerIdx = state.players.findIndex((p) => p.id === playerId);
      if (playerIdx !== state.currentTurnIndex) return;

      const player = state.players[playerIdx];
      const autoSort = useSettingsStore.getState().gameplay.autoSortHand;

      let drawPile = [...state.drawPile];
      let discardPile = [...state.discardPile];
      const cardsToDraw = state.pendingDrawCount > 0 ? state.pendingDrawCount : 1;
      const drawn: Card[] = [];

      const topDiscard = discardPile[discardPile.length - 1];
      const maxDraws =
        state.pendingDrawCount > 0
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

        // Para de comprar assim que achar carta jogável (quando Draw Until Playable ativo)
        if (
          state.pendingDrawCount === 0 &&
          state.rules.drawUntilPlayable &&
          isCardPlayable(popped, topDiscard, state.activeColor, 0, state.rules)
        ) {
          break;
        }
      }

      const newHand = !player.isBot && autoSort
        ? sortHand([...player.hand, ...drawn])
        : [...player.hand, ...drawn];

      const missingColors = Array.from(
        new Set([...(player.knownMissingColors ?? []), state.activeColor])
      ).slice(-2);

      const nextTurnIdx = getNextPlayerIndex(playerIdx, state.direction, state.players.length, 1);

      const flyingAnim = drawn[0]
        ? {
            id: `draw_${Date.now()}`,
            card: drawn[0],
            fromSeat: 'deck' as const,
            toSeat: player.seatIndex,
            startedAt: Date.now(),
            durationMs: 420,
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
          makeLog(`${player.name} comprou ${drawn.length} carta${drawn.length > 1 ? 's' : ''}.`),
          ...s.actionLog,
        ].slice(0, 12),
      }));

      setTimeout(() => {
        set((s) => ({
          phase: 'playing',
          currentTurnIndex: nextTurnIdx,
          flyingCards: flyingAnim
            ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
            : s.flyingCards,
          players: s.players.map((p) =>
            p.id === playerId ? { ...p, animationState: 'idle' } : p
          ),
        }));
        scheduleBotTurnIfNeeded();
      }, 650);
    },

    callKuno: (playerId) => {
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
