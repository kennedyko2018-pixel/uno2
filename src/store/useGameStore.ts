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
  canPlayCardWithCombo,
  getCardLabel,
  getNextPlayerIndex,
  isCardPlayable,
  isNumberCard,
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

export interface TurnNotice {
  message: string;
  variant: 'auto_draw' | 'auto_pass' | 'playable_drawn';
}

interface GameStore extends GameStateSnapshot {
  localCardsPlayedCount: number;
  hasDrawnThisTurn: boolean;
  recentlyDrawnCardId: string | null;
  turnNotice: TurnNotice | null;
  startMatch: (config: StartMatchConfig) => void;
  returnToMenu: () => void;
  handleLocalCardClick: (cardId: string) => void;
  selectAllMatchingValue: () => void;
  clearSelection: () => void;
  playSelectedCards: () => void;
  playCard: (playerId: string, cardId: string, chosenColor?: CardColor, targetPlayerId?: string) => void;
  confirmWildColor: (color: CardColor) => void;
  confirmTargetPlayer: (targetPlayerId: string) => void;
  drawFromDeck: (playerId: string) => void;
  passTurn: (playerId: string) => void;
  pressNineButton: (playerId: string) => void;
  callKuno: (playerId: string) => void;
  catchUnprotectedKuno: (accuserId: string, targetId: string) => void;
  triggerJumpIn: (playerId: string, cardId: string) => void;
  syncExternalState: (snapshot: Partial<GameStateSnapshot>) => void;
}

let botTimeoutId: ReturnType<typeof setTimeout> | null = null;
let autoTurnTimeoutId: ReturnType<typeof setTimeout> | null = null;
let nineBotTimeouts: ReturnType<typeof setTimeout>[] = [];

function clearScheduledBot() {
  if (botTimeoutId) {
    clearTimeout(botTimeoutId);
    botTimeoutId = null;
  }
}

function clearAutoTurnTimer() {
  if (autoTurnTimeoutId) {
    clearTimeout(autoTurnTimeoutId);
    autoTurnTimeoutId = null;
  }
}

function clearNineTimers() {
  nineBotTimeouts.forEach((t) => clearTimeout(t));
  nineBotTimeouts = [];
}

function clearAllTimers() {
  clearScheduledBot();
  clearAutoTurnTimer();
  clearNineTimers();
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
  selectedCardIds: [],
  pendingWildCards: null,
  pendingTargetCards: null,
  pendingTargetAction: null,
  nineChallenge: null,
  lastActionBy: null,
  winnerId: null,
  rules: RULE_PRESETS.kuno,
  tableTheme: 'kpixel_studio',
  flyingCards: [],
  cameraShakeIntensity: 0,
  actionLog: [],
};

export const useGameStore = create<GameStore>((set, get) => {
  const scheduleBotTurn = (currentPlayer: Player) => {
    const state = get();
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
        if (currentPlayer.hand.length <= 2 && Math.random() < 0.9) {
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

  /**
   * Orquestra o início de cada turno:
   * - Se for Bot: agenda jogada da IA.
   * - Se for Humano: verifica se há cartas jogáveis. Caso não haja nenhuma
   *   (sem defesa contra +2/+4 ou sem carta normal), exibe aviso e compra em ~900ms.
   */
  const scheduleTurnFlowIfNeeded = () => {
    clearScheduledBot();
    clearAutoTurnTimer();

    const state = get();
    if (state.phase !== 'playing') return;

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer) return;

    if (currentPlayer.isBot) {
      scheduleBotTurn(currentPlayer);
      return;
    }

    if (state.hasDrawnThisTurn) return;

    const topDiscard = state.discardPile[state.discardPile.length - 1];
    if (!topDiscard) return;

    const playableCards = currentPlayer.hand.filter((c) =>
      canPlayCardWithCombo(
        c,
        currentPlayer.hand,
        topDiscard,
        state.activeColor,
        state.pendingDrawCount,
        state.rules
      )
    );

    if (playableCards.length === 0) {
      const noticeMessage =
        state.pendingDrawCount > 0
          ? `Você não tem cartas jogáveis contra +${state.pendingDrawCount} — comprando automaticamente...`
          : 'Você não tem cartas jogáveis — comprando automaticamente...';

      set({
        turnNotice: {
          message: noticeMessage,
          variant: 'auto_draw',
        },
      });

      const expectedPlayerId = currentPlayer.id;
      autoTurnTimeoutId = setTimeout(() => {
        const fresh = get();
        if (
          fresh.phase !== 'playing' ||
          fresh.hasDrawnThisTurn ||
          fresh.players[fresh.currentTurnIndex]?.id !== expectedPlayerId
        ) {
          return;
        }
        get().drawFromDeck(expectedPlayerId);
      }, 900);
    }
  };

  const triggerAngryReaction = (targetId: string, shakeIntensity = 0.25, customQuote?: string) => {
    soundFX.play('angry');
    set((s) => ({
      cameraShakeIntensity: shakeIntensity,
      players: s.players.map((p) =>
        p.id === targetId
          ? {
              ...p,
              animationState: 'angry',
              speechBubble: customQuote ?? pickRandomQuote(ANGRY_QUOTES),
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

  const startNineChallenge = (nineCount: number, nextTurnIdx: number) => {
    clearNineTimers();
    const state = get();
    soundFX.play('special');

    const posX = 16 + Math.random() * 68;
    const posY = 22 + Math.random() * 52;
    const challengeId = `nine_${Date.now()}`;

    set((s) => ({
      phase: 'nine_challenge',
      turnNotice: null,
      recentlyDrawnCardId: null,
      nineChallenge: {
        id: challengeId,
        nineCount,
        posX,
        posY,
        pressedPlayerIds: [],
        loserId: null,
        nextTurnIndexAfter: nextTurnIdx,
      },
      actionLog: [
        makeLog(`DESAFIO DO 9 (${nineCount}x)! Último a apertar come +${nineCount}!`, 'orange'),
        ...s.actionLog,
      ].slice(0, 12),
    }));

    state.players.forEach((p) => {
      if (!p.isBot) return;
      const diff = p.difficulty ?? 'strategic';
      const minMs = diff === 'master' ? 420 : diff === 'strategic' ? 620 : 880;
      const spreadMs = diff === 'master' ? 1050 : diff === 'strategic' ? 1350 : 1600;
      const reactionMs = Math.round(minMs + Math.random() * spreadMs);

      const timer = setTimeout(() => {
        const fresh = get();
        if (fresh.phase !== 'nine_challenge' || fresh.nineChallenge?.id !== challengeId) return;
        get().pressNineButton(p.id);
      }, reactionMs);

      nineBotTimeouts.push(timer);
    });
  };

  const resolvePlayedCards = (
    playerId: string,
    cardsToPlay: Card[],
    chosenColor?: CardColor,
    targetPlayerId?: string
  ) => {
    if (cardsToPlay.length === 0) return;
    clearAutoTurnTimer();

    const state = get();
    const playerIdx = state.players.findIndex((p) => p.id === playerId);
    if (playerIdx === -1) return;

    const player = state.players[playerIdx];
    const autoSort = useSettingsStore.getState().gameplay.autoSortHand;
    const topCard = cardsToPlay[cardsToPlay.length - 1];
    const count = cardsToPlay.length;

    const isSpecialSound =
      count > 1 ||
      topCard.color === 'wild' ||
      ['draw2', 'skip', 'reverse', 'k_shield', 'mass_discard'].includes(topCard.value);
    soundFX.play(isSpecialSound ? 'special' : 'card_play');

    const playedIds = new Set(cardsToPlay.map((c) => c.id));
    let discardedCards: Card[] = [...cardsToPlay];
    let remainingHand = player.hand.filter((c) => !playedIds.has(c.id));

    if (topCard.value === 'mass_discard') {
      const massColors = new Set(
        cardsToPlay.map((c) => c.color).filter((c): c is CardColor => c !== 'wild')
      );
      const extras = remainingHand.filter(
        (c) => c.color !== 'wild' && massColors.has(c.color)
      );
      discardedCards = [...extras, ...cardsToPlay];
      remainingHand = remainingHand.filter(
        (c) => c.color === 'wild' || !massColors.has(c.color)
      );
    }

    if (!player.isBot && autoSort) {
      remainingHand = sortHand(remainingHand);
    }

    const nextActiveColor: CardColor =
      topCard.color === 'wild' ? (chosenColor ?? 'red') : topCard.color;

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

    let logMsg =
      count > 1
        ? `${player.name} jogou ${count}x ${getCardLabel(topCard.value)}!`
        : `${player.name} jogou ${getCardLabel(topCard.value)}`;
    let angryTargetId: string | null = null;
    let shake = count > 1 ? 0.16 : 0;

    if (topCard.value === 'reverse') {
      if (updatedPlayers.length === 2) {
        stepCount = 2;
      } else if (count % 2 === 1) {
        nextDirection = (state.direction * -1) as 1 | -1;
      }
      logMsg =
        count > 1
          ? `${player.name} jogou ${count}x Inverter!`
          : `${player.name} inverteu o sentido!`;
    } else if (topCard.value === 'skip') {
      const skippedIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, 1);
      angryTargetId = updatedPlayers[skippedIdx].id;
      stepCount = updatedPlayers.length === 2 ? 2 : 1 + count;
      logMsg =
        count > 1
          ? `${player.name} mandou ${count}x Bloquear!`
          : `${player.name} bloqueou ${updatedPlayers[skippedIdx].name}!`;
    } else if (topCard.value === 'draw2') {
      nextPendingDraw += 2 * count;
      const victimIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, 1);
      angryTargetId = updatedPlayers[victimIdx].id;
      shake = 0.2 + (count - 1) * 0.12;
      logMsg = `${player.name} mandou +${2 * count} (Total: +${nextPendingDraw})!`;
    } else if (topCard.value === 'wild4') {
      nextPendingDraw += 4 * count;
      const victimIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, 1);
      angryTargetId = updatedPlayers[victimIdx].id;
      shake = 0.45;
      logMsg = `${player.name} lançou ${count > 1 ? `${count}x ` : ''}Coringa +4 (Total: +${nextPendingDraw})!`;
    } else if (topCard.value === 'wild_sniper' && targetPlayerId) {
      let drawPile = [...state.drawPile];
      let discardPile = [...state.discardPile];
      const drawn: Card[] = [];
      const totalSniperDraw = 4 * count;

      for (let i = 0; i < totalSniperDraw; i++) {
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
          ? {
              ...p,
              hand:
                !p.isBot && autoSort ? sortHand([...p.hand, ...drawn]) : [...p.hand, ...drawn],
            }
          : p
      );
      angryTargetId = targetPlayerId;
      shake = 0.5;
      const targetName = updatedPlayers.find((p) => p.id === targetPlayerId)?.name ?? 'Alvo';
      logMsg = `${player.name} acertou +${totalSniperDraw} Sniper em ${targetName}!`;
    } else if (topCard.value === 'k_shield' && state.pendingDrawCount > 0) {
      nextDirection = (state.direction * -1) as 1 | -1;
      const victimIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, 1);
      angryTargetId = updatedPlayers[victimIdx].id;
      shake = 0.35;
      logMsg = `${player.name} ativou K-SHIELD e refletiu +${nextPendingDraw}!`;
    } else if (state.rules.sevenZero && topCard.value === '7' && targetPlayerId) {
      const target = updatedPlayers.find((p) => p.id === targetPlayerId);
      if (target) {
        const myHand = remainingHand;
        const theirHand = target.hand;
        updatedPlayers = updatedPlayers.map((p) => {
          if (p.id === playerId)
            return { ...p, hand: !p.isBot && autoSort ? sortHand(theirHand) : theirHand };
          if (p.id === targetPlayerId)
            return { ...p, hand: !p.isBot && autoSort ? sortHand(myHand) : myHand };
          return p;
        });
        logMsg = `${player.name} trocou de mão com ${target.name} (Regra do 7)!`;
      }
    } else if (state.rules.sevenZero && topCard.value === '0') {
      const hands = updatedPlayers.map((p) => p.hand);
      updatedPlayers = updatedPlayers.map((p, idx) => {
        const donorIdx = getNextPlayerIndex(
          idx,
          (nextDirection * -1) as 1 | -1,
          updatedPlayers.length,
          1
        );
        const newHand = hands[donorIdx];
        return { ...p, hand: !p.isBot && autoSort ? sortHand(newHand) : newHand };
      });
      logMsg = `${player.name} jogou 0 — todas as mãos rotacionaram!`;
    }

    const decoratedDiscards = discardedCards.map((c) => ({
      ...c,
      discardRotation: (Math.random() - 0.5) * 0.36,
    }));

    const now = Date.now();
    const flyingAnims = cardsToPlay.slice(0, 4).map((c, idx) => ({
      id: `fly_${now}_${idx}`,
      card: c,
      fromSeat: player.seatIndex,
      toSeat: 'discard' as const,
      startedAt: now,
      durationMs: 380 + idx * 90,
    }));
    const animIds = new Set(flyingAnims.map((f) => f.id));

    const nextTurnIdx = getNextPlayerIndex(playerIdx, nextDirection, updatedPlayers.length, stepCount);
    const hasWon = remainingHand.length === 0;
    const nineCount = state.rules.enableNineRule
      ? cardsToPlay.filter((c) => c.value === '9').length
      : 0;

    set((s) => ({
      phase: hasWon ? 'round_over' : 'animating',
      players: updatedPlayers,
      direction: nextDirection,
      activeColor: nextActiveColor,
      pendingDrawCount: nextPendingDraw,
      selectedCardIds: [],
      pendingWildCards: null,
      pendingTargetCards: null,
      pendingTargetAction: null,
      hasDrawnThisTurn: false,
      recentlyDrawnCardId: null,
      turnNotice: null,
      discardPile: [...s.discardPile, ...decoratedDiscards],
      lastActionBy: playerId,
      winnerId: hasWon ? playerId : null,
      flyingCards: [...s.flyingCards, ...flyingAnims],
      localCardsPlayedCount: !player.isBot
        ? s.localCardsPlayedCount + discardedCards.length
        : s.localCardsPlayedCount,
      actionLog: [makeLog(logMsg, nextActiveColor), ...s.actionLog].slice(0, 12),
    }));

    if (hasWon) {
      clearAllTimers();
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

    const waitMs = 520 + (flyingAnims.length - 1) * 90;
    setTimeout(() => {
      set((s) => ({
        flyingCards: s.flyingCards.filter((f) => !animIds.has(f.id)),
        players: s.players.map((p) =>
          p.id === playerId && p.animationState === 'playing'
            ? { ...p, animationState: 'idle' }
            : p
        ),
      }));

      if (nineCount > 0) {
        startNineChallenge(nineCount, nextTurnIdx);
        return;
      }

      set((s) => ({
        phase: s.phase === 'round_over' ? 'round_over' : 'playing',
        currentTurnIndex: nextTurnIdx,
      }));
      scheduleTurnFlowIfNeeded();
    }, waitMs);
  };

  const dispatchLocalCards = (player: Player, cards: Card[]) => {
    clearAutoTurnTimer();
    const state = get();
    const topCard = cards[cards.length - 1];

    if (topCard.color === 'wild') {
      set({
        phase: 'choosing_color',
        pendingWildCards: cards,
        selectedCardIds: [],
        turnNotice: null,
        recentlyDrawnCardId: null,
      });
      return;
    }

    if (state.rules.sevenZero && topCard.value === '7') {
      set({
        phase: 'choosing_target',
        pendingTargetCards: cards,
        pendingTargetAction: 'swap_hand',
        selectedCardIds: [],
        turnNotice: null,
        recentlyDrawnCardId: null,
      });
      return;
    }

    resolvePlayedCards(player.id, cards);
  };

  return {
    ...INITIAL_STATE,
    localCardsPlayedCount: 0,
    hasDrawnThisTurn: false,
    recentlyDrawnCardId: null,
    turnNotice: null,

    startMatch: ({ playerCount, botDifficulty, rules, tableTheme, customPlayers }) => {
      clearAllTimers();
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

      let firstCardIndex = deck.findIndex(
        (c) => c.color !== 'wild' && isNumberCard(c.value) && c.value !== '9'
      );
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
        recentlyDrawnCardId: null,
        turnNotice: null,
        actionLog: [makeLog('Partida iniciada! Boa sorte.', 'orange')],
      });

      // Se a mão inicial já vier sem cartas jogáveis, aciona o aviso + compra automática
      scheduleTurnFlowIfNeeded();
    },

    returnToMenu: () => {
      clearAllTimers();
      set({
        ...INITIAL_STATE,
        phase: 'menu',
        hasDrawnThisTurn: false,
        recentlyDrawnCardId: null,
        turnNotice: null,
      });
    },

    handleLocalCardClick: (cardId) => {
      const state = get();
      if (state.phase !== 'playing') return;

      const currentPlayer = state.players[state.currentTurnIndex];
      if (!currentPlayer || currentPlayer.isBot) return;

      const card = currentPlayer.hand.find((c) => c.id === cardId);
      const topDiscard = state.discardPile[state.discardPile.length - 1];
      if (!card || !topDiscard) return;

      if (state.selectedCardIds.includes(cardId)) {
        soundFX.play('click');
        set({ selectedCardIds: state.selectedCardIds.filter((id) => id !== cardId) });
        return;
      }

      if (state.selectedCardIds.length > 0) {
        const firstSelected = currentPlayer.hand.find((c) => c.id === state.selectedCardIds[0]);
        if (firstSelected && firstSelected.value === card.value) {
          soundFX.play('click');
          set({ selectedCardIds: [...state.selectedCardIds, cardId] });
          return;
        }
      }

      if (
        !canPlayCardWithCombo(
          card,
          currentPlayer.hand,
          topDiscard,
          state.activeColor,
          state.pendingDrawCount,
          state.rules
        )
      ) {
        return;
      }

      const sameValueCards = currentPlayer.hand.filter((c) => c.value === card.value);

      if (state.rules.enableSameNumberCombo !== false && sameValueCards.length > 1) {
        soundFX.play('click');
        set({ selectedCardIds: [cardId] });
        return;
      }

      dispatchLocalCards(currentPlayer, [card]);
    },

    selectAllMatchingValue: () => {
      const state = get();
      const player = state.players[state.currentTurnIndex];
      if (!player || player.isBot || state.selectedCardIds.length === 0) return;

      const firstSelected = player.hand.find((c) => c.id === state.selectedCardIds[0]);
      if (!firstSelected) return;

      const allSame = player.hand.filter((c) => c.value === firstSelected.value);
      const rest = allSame.filter((c) => !state.selectedCardIds.includes(c.id)).map((c) => c.id);
      soundFX.play('click');
      set({ selectedCardIds: [...state.selectedCardIds, ...rest] });
    },

    clearSelection: () => {
      soundFX.play('click');
      set({ selectedCardIds: [] });
    },

    playSelectedCards: () => {
      const state = get();
      if (state.phase !== 'playing' || state.selectedCardIds.length === 0) return;

      const player = state.players[state.currentTurnIndex];
      const topDiscard = state.discardPile[state.discardPile.length - 1];
      if (!player || player.isBot || !topDiscard) return;

      const selectedCards = state.selectedCardIds
        .map((id) => player.hand.find((c) => c.id === id))
        .filter((c): c is Card => Boolean(c));

      if (selectedCards.length === 0) return;

      const hasValidBase = selectedCards.some((c) =>
        isCardPlayable(c, topDiscard, state.activeColor, state.pendingDrawCount, state.rules)
      );
      if (!hasValidBase) return;

      dispatchLocalCards(player, selectedCards);
    },

    playCard: (playerId, cardId, chosenColor, targetPlayerId) => {
      const state = get();
      if (state.phase !== 'playing') return;

      const currentPlayer = state.players[state.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== playerId) return;

      const card = currentPlayer.hand.find((c) => c.id === cardId);
      const topDiscard = state.discardPile[state.discardPile.length - 1];
      if (!card || !topDiscard) return;

      if (
        !canPlayCardWithCombo(
          card,
          currentPlayer.hand,
          topDiscard,
          state.activeColor,
          state.pendingDrawCount,
          state.rules
        )
      ) {
        return;
      }

      if (
        currentPlayer.isBot &&
        state.rules.enableSameNumberCombo !== false &&
        card.color !== 'wild'
      ) {
        const sameValueCards = currentPlayer.hand.filter((c) => c.value === card.value);
        if (sameValueCards.length > 1) {
          const baseCard =
            sameValueCards.find((c) =>
              isCardPlayable(c, topDiscard, state.activeColor, state.pendingDrawCount, state.rules)
            ) ?? card;
          const ordered = [
            baseCard,
            ...sameValueCards.filter((c) => c.id !== baseCard.id),
          ];
          resolvePlayedCards(playerId, ordered, chosenColor, targetPlayerId);
          return;
        }
      }

      resolvePlayedCards(playerId, [card], chosenColor, targetPlayerId);
    },

    confirmWildColor: (color) => {
      const state = get();
      const cards = state.pendingWildCards;
      const player = state.players[state.currentTurnIndex];
      if (!cards || cards.length === 0 || !player) return;

      const topCard = cards[cards.length - 1];
      if (topCard.value === 'wild_sniper') {
        set({
          activeColor: color,
          phase: 'choosing_target',
          pendingTargetCards: cards,
          pendingTargetAction: 'sniper_draw4',
        });
        return;
      }

      resolvePlayedCards(player.id, cards, color);
    },

    confirmTargetPlayer: (targetPlayerId) => {
      const state = get();
      const cards = state.pendingTargetCards;
      const player = state.players[state.currentTurnIndex];
      if (!cards || cards.length === 0 || !player) return;

      resolvePlayedCards(player.id, cards, state.activeColor, targetPlayerId);
    },

    drawFromDeck: (playerId) => {
      clearAutoTurnTimer();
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

      // Verifica se a carta comprada (em compra normal ou estratégica) serve na mesa atual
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
        selectedCardIds: [],
        turnNotice: null,
        recentlyDrawnCardId: null,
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
        // Caso 1: Carta comprada SERVE -> mantém o turno com destaque na carta e opção de passar a vez
        if (playableDrawnCard) {
          set((s) => ({
            phase: 'playing',
            hasDrawnThisTurn: true,
            recentlyDrawnCardId: !player.isBot ? playableDrawnCard.id : null,
            turnNotice: !player.isBot
              ? {
                  message: `Você comprou ${getCardLabel(playableDrawnCard.value)}! Jogue a carta destacada ou passe a vez.`,
                  variant: 'playable_drawn',
                }
              : null,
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

        // Caso 2: Jogador humano comprou carta que NÃO serve (compra normal/estratégica) -> avisa e passa em ~1000ms
        if (!player.isBot && !wasPenaltyDraw) {
          set((s) => ({
            phase: 'animating',
            hasDrawnThisTurn: true,
            recentlyDrawnCardId: null,
            turnNotice: {
              message: 'Carta não jogável — passando a vez...',
              variant: 'auto_pass',
            },
            flyingCards: flyingAnim
              ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
              : s.flyingCards,
            players: s.players.map((p) =>
              p.id === playerId ? { ...p, animationState: 'idle' } : p
            ),
          }));

          autoTurnTimeoutId = setTimeout(() => {
            set((s) => ({
              phase: s.phase === 'round_over' ? 'round_over' : 'playing',
              currentTurnIndex: nextTurnIdx,
              hasDrawnThisTurn: false,
              turnNotice: null,
            }));
            scheduleTurnFlowIfNeeded();
          }, 1000);
          return;
        }

        // Caso 3: Bot ou punição (+2/+4) -> passa o turno imediatamente após a animação
        set((s) => ({
          phase: 'playing',
          currentTurnIndex: nextTurnIdx,
          hasDrawnThisTurn: false,
          recentlyDrawnCardId: null,
          turnNotice: null,
          flyingCards: flyingAnim
            ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
            : s.flyingCards,
          players: s.players.map((p) =>
            p.id === playerId ? { ...p, animationState: 'idle' } : p
          ),
        }));
        scheduleTurnFlowIfNeeded();
      }, 560);
    },

    passTurn: (playerId) => {
      clearAutoTurnTimer();
      const state = get();
      if (state.phase !== 'playing' || !state.hasDrawnThisTurn) return;
      const playerIdx = state.players.findIndex((p) => p.id === playerId);
      if (playerIdx !== state.currentTurnIndex) return;

      const nextTurnIdx = getNextPlayerIndex(playerIdx, state.direction, state.players.length, 1);
      set((s) => ({
        currentTurnIndex: nextTurnIdx,
        hasDrawnThisTurn: false,
        recentlyDrawnCardId: null,
        turnNotice: null,
        selectedCardIds: [],
        actionLog: [makeLog(`${s.players[playerIdx].name} passou a vez.`), ...s.actionLog].slice(0, 12),
      }));
      scheduleTurnFlowIfNeeded();
    },

    pressNineButton: (playerId) => {
      const state = get();
      const challenge = state.nineChallenge;
      if (state.phase !== 'nine_challenge' || !challenge || challenge.loserId) return;
      if (challenge.pressedPlayerIds.includes(playerId)) return;

      const pressedPlayer = state.players.find((p) => p.id === playerId);
      if (pressedPlayer && !pressedPlayer.isBot) {
        soundFX.play('click');
      }

      const newPressed = [...challenge.pressedPlayerIds, playerId];
      const remaining = state.players.filter((p) => !newPressed.includes(p.id));

      if (remaining.length <= 1) {
        clearNineTimers();
        const loser = remaining[0];
        if (!loser) return;

        const autoSort = useSettingsStore.getState().gameplay.autoSortHand;
        let drawPile = [...state.drawPile];
        let discardPile = [...state.discardPile];
        const penaltyCards: Card[] = [];

        for (let i = 0; i < challenge.nineCount; i++) {
          if (drawPile.length === 0) {
            const reshuffled = reshuffleDiscardIntoDraw(discardPile);
            drawPile = reshuffled.newDrawPile;
            discardPile = reshuffled.newDiscardPile;
          }
          const popped = drawPile.pop();
          if (popped) penaltyCards.push(popped);
        }

        set((s) => ({
          drawPile,
          discardPile,
          nineChallenge: {
            ...challenge,
            pressedPlayerIds: newPressed,
            loserId: loser.id,
          },
          players: s.players.map((p) =>
            p.id === loser.id
              ? {
                  ...p,
                  hand:
                    !p.isBot && autoSort
                      ? sortHand([...p.hand, ...penaltyCards])
                      : [...p.hand, ...penaltyCards],
                  hasCalledKuno: false,
                }
              : p
          ),
          actionLog: [
            makeLog(
              `${loser.name} foi o último no 9 e comeu +${challenge.nineCount}!`,
              'red'
            ),
            ...s.actionLog,
          ].slice(0, 12),
        }));

        triggerAngryReaction(loser.id, 0.35, `Demorei! +${challenge.nineCount}`);

        setTimeout(() => {
          set((s) => ({
            phase: s.phase === 'round_over' ? 'round_over' : 'playing',
            nineChallenge: null,
            currentTurnIndex: challenge.nextTurnIndexAfter,
            players: s.players.map((p) =>
              p.speechBubble === 'Bati!' ? { ...p, speechBubble: null } : p
            ),
          }));
          scheduleTurnFlowIfNeeded();
        }, 1350);
        return;
      }

      set((s) => ({
        nineChallenge: {
          ...challenge,
          pressedPlayerIds: newPressed,
        },
        players: s.players.map((p) =>
          p.id === playerId && p.isBot ? { ...p, speechBubble: 'Bati!' } : p
        ),
      }));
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

      clearAllTimers();
      set({
        currentTurnIndex: playerIdx,
        selectedCardIds: [],
        turnNotice: null,
        recentlyDrawnCardId: null,
      });
      resolvePlayedCards(playerId, [card]);
    },

    syncExternalState: (snapshot) => set((s) => ({ ...s, ...snapshot })),
  };
});
