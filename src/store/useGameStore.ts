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
import {aimport { create } from 'zustand';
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
import { getLocalPlayerUid } from '@/lib/firebase';
import {
  clearRoomActions,
  MultiplayerAction,
  publishRoomGameState,
  RoomPlayer,
  sendPlayerAction,
  subscribeToRoomActions,
  subscribeToRoomGameState,
  SyncedGameState,
} from '@/lib/multiplayer';
import { useSettingsStore } from './useSettingsStore';
import { useProfileStore } from './useProfileStore';

export interface StartMatchConfig {
  playerCount: 2 | 3 | 4;
  botDifficulty: BotDifficulty;
  rules: GameRules;
  tableTheme: TableTheme;
  customPlayers?: Player[];
}

export interface StartOnlineHostConfig {
  roomCode: string;
  roomPlayers: RoomPlayer[];
  rules: GameRules;
  tableTheme: TableTheme;
  fillWithBots: boolean;
  botDifficulty: BotDifficulty;
}

export interface TurnNotice {
  message: string;
  variant: 'auto_draw' | 'auto_pass' | 'playable_drawn';
  targetPlayerId?: string | null;
}

interface GameStore extends GameStateSnapshot {
  localPlayerId: string;
  onlineRoomCode: string | null;
  isOnlineHost: boolean;
  syncVersion: number;
  localCardsPlayedCount: number;
  hasDrawnThisTurn: boolean;
  recentlyDrawnCardId: string | null;
  syncedRecentlyDrawnCardId: string | null;
  recentlyDrawnByPlayerId: string | null;
  turnNotice: TurnNotice | null;
  syncedTurnNotice: TurnNotice | null;
  lastSoloConfig: StartMatchConfig | null;
  lastOnlineHostConfig: StartOnlineHostConfig | null;
  startMatch: (config: StartMatchConfig) => void;
  startOnlineHostMatch: (config: StartOnlineHostConfig) => Promise<void>;
  joinOnlineGuestMatch: (roomCode: string, initialState?: SyncedGameState) => void;
  rematch: () => Promise<void>;
  returnToMenu: () => void;
  handleLocalCardClick: (cardId: string) => void;
  selectAllMatchingValue: () => void;
  clearSelection: () => void;
  playSelectedCards: () => void;
  playCard: (
    playerId: string,
    cardId: string,
    chosenColor?: CardColor,
    targetPlayerId?: string
  ) => void;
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
let unsubActions: (() => void) | null = null;
let unsubGameState: (() => void) | null = null;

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

function clearOnlineListeners() {
  if (unsubActions) {
    unsubActions();
    unsubActions = null;
  }
  if (unsubGameState) {
    unsubGameState();
    unsubGameState = null;
  }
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
  const isOnlineGuest = () => {
    const s = get();
    return Boolean(s.onlineRoomCode && !s.isOnlineHost);
  };

  /** Publica o estado oficial no Firebase quando somos o Host da sala online */
  const broadcastHostState = (roomStatus?: 'waiting' | 'playing' | 'finished') => {
    const s = get();
    if (!s.onlineRoomCode || !s.isOnlineHost) return;

    const nextVersion = s.syncVersion + 1;
    set({ syncVersion: nextVersion });

    // Nunca envia fases de modal local do Host ('choosing_color' / 'choosing_target') para os convidados
    const syncedPhase =
      s.phase === 'choosing_color' || s.phase === 'choosing_target' ? 'playing' : s.phase;

    const payload: SyncedGameState = {
      syncVersion: nextVersion,
      phase: syncedPhase,
      players: s.players,
      currentTurnIndex: s.currentTurnIndex,
      direction: s.direction,
      drawPile: s.drawPile,
      discardPile: s.discardPile,
      activeColor: s.activeColor,
      pendingDrawCount: s.pendingDrawCount,
      nineChallenge: s.nineChallenge,
      lastActionBy: s.lastActionBy,
      winnerId: s.winnerId,
      rules: s.rules,
      tableTheme: s.tableTheme,
      flyingCards: s.flyingCards,
      cameraShakeIntensity: s.cameraShakeIntensity,
      actionLog: s.actionLog,
      hasDrawnThisTurn: s.hasDrawnThisTurn,
      recentlyDrawnCardId: s.syncedRecentlyDrawnCardId,
      recentlyDrawnByPlayerId: s.recentlyDrawnByPlayerId,
      turnNoticePlayerId: s.syncedTurnNotice?.targetPlayerId ?? null,
      turnNoticeMessage: s.syncedTurnNotice?.message ?? null,
      turnNoticeVariant: s.syncedTurnNotice?.variant ?? null,
    };

    publishRoomGameState(s.onlineRoomCode, payload, roomStatus).catch(() => {});
  };

  const scheduleBotTurn = (currentPlayer: Player) => {
    const state = get();
    const topDiscard = state.discardPile[state.discardPile.length - 1];
    const botSpeed = useSettingsStore.getState().gameplay.botSpeed;

    set((s) => ({
      players: s.players.map((p) =>
        p.id === currentPlayer.id ? { ...p, animationState: 'thinking' } : p
      ),
    }));
    broadcastHostState();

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
   * Orquestra início do turno (executado no solo ou pelo Host no online):
   * - Se Bot: agenda jogada da IA.
   * - Se Humano (local ou convidado online): verifica se tem cartas jogáveis;
   *   se não tiver, exibe aviso estritamente direcionado ao jogador da vez e compra em ~900ms.
   */
  const scheduleTurnFlowIfNeeded = () => {
    clearScheduledBot();
    clearAutoTurnTimer();

    const state = get();
    if (state.phase !== 'playing') return;
    if (state.onlineRoomCode && !state.isOnlineHost) return;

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
      const notice: TurnNotice = {
        message:
          state.pendingDrawCount > 0
            ? `Você não tem cartas jogáveis contra +${state.pendingDrawCount} — comprando automaticamente...`
            : 'Você não tem cartas jogáveis — comprando automaticamente...',
        variant: 'auto_draw',
        targetPlayerId: currentPlayer.id,
      };

      set((s) => ({
        syncedTurnNotice: notice,
        turnNotice: currentPlayer.id === s.localPlayerId ? notice : null,
      }));
      broadcastHostState();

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
        executeAuthoritativeDraw(expectedPlayerId);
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
    broadcastHostState();

    setTimeout(() => {
      set((s) => ({
        cameraShakeIntensity: 0,
        players: s.players.map((p) =>
          p.id === targetId && p.animationState === 'angry'
            ? { ...p, animationState: 'idle', speechBubble: null }
            : p
        ),
      }));
      broadcastHostState();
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
      syncedTurnNotice: null,
      recentlyDrawnCardId: null,
      syncedRecentlyDrawnCardId: null,
      recentlyDrawnByPlayerId: null,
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
    broadcastHostState();

    state.players.forEach((p) => {
      if (!p.isBot) return;
      const diff = p.difficulty ?? 'strategic';
      const minMs = diff === 'master' ? 420 : diff === 'strategic' ? 620 : 880;
      const spreadMs = diff === 'master' ? 1050 : diff === 'strategic' ? 1350 : 1600;
      const reactionMs = Math.round(minMs + Math.random() * spreadMs);

      const timer = setTimeout(() => {
        const fresh = get();
        if (fresh.phase !== 'nine_challenge' || fresh.nineChallenge?.id !== challengeId) return;
        executeAuthoritativeNinePress(p.id);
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

    let nextDrawPile = [...state.drawPile];
    let baseDiscardPile = [...state.discardPile];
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
      const drawn: Card[] = [];
      const totalSniperDraw = 4 * count;

      for (let i = 0; i < totalSniperDraw; i++) {
        if (nextDrawPile.length === 0) {
          const reshuffled = reshuffleDiscardIntoDraw(baseDiscardPile);
          nextDrawPile = reshuffled.newDrawPile;
          baseDiscardPile = reshuffled.newDiscardPile;
        }
        const popped = nextDrawPile.pop();
        if (popped) drawn.push(popped);
      }

      updatedPlayers = updatedPlayers.map((p) =>
        p.id === targetPlayerId
          ? {
              ...p,
              hand:
                !p.isBot && autoSort ? sortHand([...p.hand, ...drawn]) : [...p.hand, ...drawn],
              hasCalledKuno: false,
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

    const nextTurnIdx = getNextPlayerIndex(
      playerIdx,
      nextDirection,
      updatedPlayers.length,
      stepCount
    );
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
      syncedRecentlyDrawnCardId: null,
      recentlyDrawnByPlayerId: null,
      turnNotice: null,
      syncedTurnNotice: null,
      drawPile: nextDrawPile,
      discardPile: [...baseDiscardPile, ...decoratedDiscards],
      lastActionBy: playerId,
      winnerId: hasWon ? playerId : null,
      flyingCards: [...s.flyingCards, ...flyingAnims],
      localCardsPlayedCount:
        playerId === s.localPlayerId
          ? s.localCardsPlayedCount + discardedCards.length
          : s.localCardsPlayedCount,
      actionLog: [makeLog(logMsg, nextActiveColor), ...s.actionLog].slice(0, 12),
    }));
    broadcastHostState(hasWon ? 'finished' : undefined);

    if (hasWon) {
      clearAllTimers();
      soundFX.play('win');
      const fresh = get();
      useProfileStore
        .getState()
        .recordGameResult(playerId === fresh.localPlayerId, fresh.localCardsPlayedCount);
      set((s) => ({
        players: s.players.map((p) =>
          p.id === playerId ? { ...p, animationState: 'celebrating', speechBubble: 'VITÓRIA!' } : p
        ),
      }));
      broadcastHostState('finished');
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
      broadcastHostState();
      scheduleTurnFlowIfNeeded();
    }, waitMs);
  };

  const executeAuthoritativeDraw = (playerId: string) => {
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
      syncedTurnNotice: null,
      recentlyDrawnCardId: null,
      syncedRecentlyDrawnCardId: null,
      recentlyDrawnByPlayerId: null,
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
    broadcastHostState();

    setTimeout(() => {
      if (playableDrawnCard) {
        const playableNotice: TurnNotice | null = !player.isBot
          ? {
              message: `Você comprou ${getCardLabel(playableDrawnCard.value)}! Jogue a carta destacada ou passe a vez.`,
              variant: 'playable_drawn',
              targetPlayerId: player.id,
            }
          : null;

        set((s) => {
          const isForMe = !player.isBot && player.id === s.localPlayerId;
          return {
            phase: 'playing',
            hasDrawnThisTurn: true,
            recentlyDrawnCardId: isForMe ? playableDrawnCard.id : null,
            syncedRecentlyDrawnCardId: !player.isBot ? playableDrawnCard.id : null,
            recentlyDrawnByPlayerId: !player.isBot ? player.id : null,
            turnNotice: isForMe ? playableNotice : null,
            syncedTurnNotice: playableNotice,
            flyingCards: flyingAnim
              ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
              : s.flyingCards,
            players: s.players.map((p) =>
              p.id === playerId ? { ...p, animationState: 'idle' } : p
            ),
            actionLog: !player.isBot
              ? [makeLog(`${player.name} comprou uma carta jogável!`, 'orange'), ...s.actionLog].slice(
                  0,
                  12
                )
              : s.actionLog,
          };
        });
        broadcastHostState();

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

      if (!player.isBot && !wasPenaltyDraw) {
        const passNotice: TurnNotice = {
          message: 'Carta não jogável — passando a vez...',
          variant: 'auto_pass',
          targetPlayerId: player.id,
        };

        set((s) => ({
          phase: 'animating',
          hasDrawnThisTurn: true,
          recentlyDrawnCardId: null,
          syncedRecentlyDrawnCardId: null,
          recentlyDrawnByPlayerId: null,
          turnNotice: player.id === s.localPlayerId ? passNotice : null,
          syncedTurnNotice: passNotice,
          flyingCards: flyingAnim
            ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
            : s.flyingCards,
          players: s.players.map((p) =>
            p.id === playerId ? { ...p, animationState: 'idle' } : p
          ),
        }));
        broadcastHostState();

        autoTurnTimeoutId = setTimeout(() => {
          set((s) => ({
            phase: s.phase === 'round_over' ? 'round_over' : 'playing',
            currentTurnIndex: nextTurnIdx,
            hasDrawnThisTurn: false,
            turnNotice: null,
            syncedTurnNotice: null,
          }));
          broadcastHostState();
          scheduleTurnFlowIfNeeded();
        }, 1000);
        return;
      }

      set((s) => ({
        phase: 'playing',
        currentTurnIndex: nextTurnIdx,
        hasDrawnThisTurn: false,
        recentlyDrawnCardId: null,
        syncedRecentlyDrawnCardId: null,
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
        syncedTurnNotice: null,
        flyingCards: flyingAnim
          ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
          : s.flyingCards,
        players: s.players.map((p) =>
          p.id === playerId ? { ...p, animationState: 'idle' } : p
        ),
      }));
      broadcastHostState();
      scheduleTurnFlowIfNeeded();
    }, 560);
  };

  const executeAuthoritativePass = (playerId: string) => {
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
      syncedRecentlyDrawnCardId: null,
      recentlyDrawnByPlayerId: null,
      turnNotice: null,
      syncedTurnNotice: null,
      selectedCardIds: [],
      actionLog: [makeLog(`${s.players[playerIdx].name} passou a vez.`), ...s.actionLog].slice(0, 12),
    }));
    broadcastHostState();
    scheduleTurnFlowIfNeeded();
  };

  const executeAuthoritativeNinePress = (playerId: string) => {
    const state = get();
    const challenge = state.nineChallenge;
    if (state.phase !== 'nine_challenge' || !challenge || challenge.loserId) return;
    if (challenge.pressedPlayerIds.includes(playerId)) return;

    if (playerId === state.localPlayerId) {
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
          makeLog(`${loser.name} foi o último no 9 e comeu +${challenge.nineCount}!`, 'red'),
          ...s.actionLog,
        ].slice(0, 12),
      }));
      broadcastHostState();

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
        broadcastHostState();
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
        p.id === playerId && p.id !== s.localPlayerId ? { ...p, speechBubble: 'Bati!' } : p
      ),
    }));
    broadcastHostState();
  };

  const executeAuthoritativeCallKuno = (playerId: string) => {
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
    broadcastHostState();

    setTimeout(() => {
      set((s) => ({
        players: s.players.map((p) =>
          p.id === playerId ? { ...p, speechBubble: null } : p
        ),
      }));
      broadcastHostState();
    }, 1800);
  };

  const executeAuthoritativeCatchKuno = (targetId: string) => {
    const state = get();
    const target = state.players.find((p) => p.id === targetId);
    if (!target || target.hand.length !== 1 || target.hasCalledKuno) return;

    let drawPile = [...state.drawPile];
    let discardPile = [...state.discardPile];
    const penaltyCards: Card[] = [];

    for (let i = 0; i < 2; i++) {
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
      players: s.players.map((p) =>
        p.id === targetId ? { ...p, hand: [...p.hand, ...penaltyCards] } : p
      ),
      actionLog: [
        makeLog(`${target.name} esqueceu o K-UNO e levou +2!`, 'orange'),
        ...s.actionLog,
      ].slice(0, 12),
    }));
    broadcastHostState();
    triggerAngryReaction(targetId, 0.3);
  };

  const executeAuthoritativeJumpIn = (playerId: string, cardId: string) => {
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
      syncedTurnNotice: null,
      recentlyDrawnCardId: null,
      syncedRecentlyDrawnCardId: null,
      recentlyDrawnByPlayerId: null,
    });
    resolvePlayedCards(playerId, [card]);
  };

  /** Processa ações enviadas pelos convidados na fila rooms/{code}/actions (apenas no Host) */
  const handleRemoteActionOnHost = (action: MultiplayerAction) => {
    const state = get();
    if (!state.isOnlineHost) return;

    if (action.type === 'play_cards') {
      if (state.phase !== 'playing') return;
      const currentPlayer = state.players[state.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== action.playerId) return;

      const topDiscard = state.discardPile[state.discardPile.length - 1];
      if (!topDiscard) return;

      const cards = (action.cardIds ?? [])
        .map((id) => currentPlayer.hand.find((c) => c.id === id))
        .filter((c): c is Card => Boolean(c));

      if (cards.length === 0) return;

      const hasValidBase = cards.some((c) =>
        isCardPlayable(c, topDiscard, state.activeColor, state.pendingDrawCount, state.rules)
      );
      if (!hasValidBase) return;

      resolvePlayedCards(action.playerId, cards, action.chosenColor, action.targetPlayerId);
    } else if (action.type === 'draw') {
      executeAuthoritativeDraw(action.playerId);
    } else if (action.type === 'pass') {
      executeAuthoritativePass(action.playerId);
    } else if (action.type === 'call_kuno') {
      executeAuthoritativeCallKuno(action.playerId);
    } else if (action.type === 'catch_kuno') {
      executeAuthoritativeCatchKuno(action.targetId);
    } else if (action.type === 'press_nine') {
      executeAuthoritativeNinePress(action.playerId);
    } else if (action.type === 'jump_in') {
      executeAuthoritativeJumpIn(action.playerId, action.cardId);
    }
  };

  /** Despacha cartas já validadas do jogador local (solo, Host ou convidado online) */
  const dispatchLocalCards = (
    player: Player,
    cards: Card[],
    chosenColor?: CardColor,
    targetPlayerId?: string
  ) => {
    clearAutoTurnTimer();
    const state = get();
    const topCard = cards[cards.length - 1];

    if (topCard.color === 'wild' && !chosenColor) {
      set({
        phase: 'choosing_color',
        pendingWildCards: cards,
        selectedCardIds: [],
        turnNotice: null,
        recentlyDrawnCardId: null,
      });
      return;
    }

    if (
      !targetPlayerId &&
      (topCard.value === 'wild_sniper' || (state.rules.sevenZero && topCard.value === '7'))
    ) {
      set({
        phase: 'choosing_target',
        pendingTargetCards: cards,
        pendingTargetAction: topCard.value === 'wild_sniper' ? 'sniper_draw4' : 'swap_hand',
        selectedCardIds: [],
        turnNotice: null,
        recentlyDrawnCardId: null,
      });
      return;
    }

    if (isOnlineGuest() && state.onlineRoomCode) {
      soundFX.play('card_play');
      set((s) => ({
        phase: 'playing',
        selectedCardIds: [],
        pendingWildCards: null,
        pendingTargetCards: null,
        pendingTargetAction: null,
        localCardsPlayedCount: s.localCardsPlayedCount + cards.length,
      }));
      sendPlayerAction(state.onlineRoomCode, {
        type: 'play_cards',
        playerId: player.id,
        cardIds: cards.map((c) => c.id),
        chosenColor,
        targetPlayerId,
        createdAt: Date.now(),
      }).catch(() => {});
      return;
    }

    resolvePlayedCards(player.id, cards, chosenColor, targetPlayerId);
  };

  /** Aplica o estado recebido do Host nos clientes convidados */
  const applyRemoteSyncedState = (remote: SyncedGameState) => {
    const prev = get();
    if (remote.syncVersion < prev.syncVersion) return;

    const myId = prev.localPlayerId;
    const isMyTurnRemote =
      remote.phase === 'playing' && remote.players[remote.currentTurnIndex]?.id === myId;

    // Preserva modal local de escolha de cor/alvo se o convidado ainda está escolhendo no próprio turno
    const keepLocalModal =
      isMyTurnRemote && (prev.phase === 'choosing_color' || prev.phase === 'choosing_target');

    // Estritamente filtrado: só exibe avisos direcionados ao jogador local
    const myNotice: TurnNotice | null =
      remote.turnNoticeMessage &&
      remote.turnNoticeVariant &&
      remote.turnNoticePlayerId === myId
        ? {
            message: remote.turnNoticeMessage,
            variant: remote.turnNoticeVariant,
            targetPlayerId: remote.turnNoticePlayerId,
          }
        : null;

    const isStartingRematch = prev.phase === 'round_over' && remote.phase === 'playing';
    if (isStartingRematch) {
      soundFX.play('special');
    }

    // Registra vitória/derrota local quando a partida online termina
    if (remote.phase === 'round_over' && prev.phase !== 'round_over' && remote.winnerId) {
      soundFX.play('win');
      useProfileStore
        .getState()
        .recordGameResult(remote.winnerId === myId, prev.localCardsPlayedCount);
    }

    set({
      syncVersion: remote.syncVersion,
      phase: keepLocalModal ? prev.phase : remote.phase,
      players: remote.players,
      currentTurnIndex: remote.currentTurnIndex,
      direction: remote.direction,
      drawPile: remote.drawPile,
      discardPile: remote.discardPile,
      activeColor: remote.activeColor,
      pendingDrawCount: remote.pendingDrawCount,
      nineChallenge: remote.nineChallenge,
      lastActionBy: remote.lastActionBy,
      winnerId: remote.winnerId,
      rules: remote.rules,
      tableTheme: remote.tableTheme,
      flyingCards: remote.flyingCards,
      cameraShakeIntensity: remote.cameraShakeIntensity,
      actionLog: remote.actionLog,
      hasDrawnThisTurn: remote.hasDrawnThisTurn,
      recentlyDrawnCardId:
        remote.recentlyDrawnByPlayerId === myId ? remote.recentlyDrawnCardId : null,
      syncedRecentlyDrawnCardId: remote.recentlyDrawnCardId,
      recentlyDrawnByPlayerId: remote.recentlyDrawnByPlayerId,
      turnNotice: myNotice,
      syncedTurnNotice: myNotice,
      localCardsPlayedCount: isStartingRematch ? 0 : prev.localCardsPlayedCount,
      selectedCardIds: isMyTurnRemote ? prev.selectedCardIds : [],
    });
  };

  return {
    ...INITIAL_STATE,
    localPlayerId: 'player_0',
    onlineRoomCode: null,
    isOnlineHost: false,
    syncVersion: 0,
    localCardsPlayedCount: 0,
    hasDrawnThisTurn: false,
    recentlyDrawnCardId: null,
    syncedRecentlyDrawnCardId: null,
    recentlyDrawnByPlayerId: null,
    turnNotice: null,
    syncedTurnNotice: null,
    lastSoloConfig: null,
    lastOnlineHostConfig: null,

    startMatch: (config) => {
      const { playerCount, botDifficulty, rules, tableTheme, customPlayers } = config;
      clearAllTimers();
      clearOnlineListeners();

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
            id: isBot ? `bot_${seatIndex}` : 'player_0',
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
        localPlayerId: 'player_0',
        onlineRoomCode: null,
        isOnlineHost: false,
        syncVersion: 0,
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
        syncedRecentlyDrawnCardId: null,
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
        syncedTurnNotice: null,
        lastSoloConfig: config,
        lastOnlineHostConfig: null,
        actionLog: [makeLog('Partida iniciada! Boa sorte.', 'orange')],
      });

      scheduleTurnFlowIfNeeded();
    },

    startOnlineHostMatch: async (config) => {
      const { roomCode, roomPlayers, rules, tableTheme, fillWithBots, botDifficulty } = config;
      clearAllTimers();
      clearOnlineListeners();
      await clearRoomActions(roomCode);

      const deck = createDeck(rules.enableKunoCards);
      const autoSort = useSettingsStore.getState().gameplay.autoSortHand;
      const myUid = getLocalPlayerUid();

      const sortedHumans = [...roomPlayers].sort((a, b) => a.seatIndex - b.seatIndex);
      const occupiedSeats = new Set<number>(sortedHumans.map((p) => p.seatIndex));

      const players: Player[] = sortedHumans.map((rp, idx) => {
        const hand = deck.splice(0, 7);
        const avatar =
          AVATAR_PRESETS.find((a) => a.id === rp.avatarId) ??
          AVATAR_PRESETS[idx % AVATAR_PRESETS.length];
        return {
          id: rp.uid,
          name: rp.name,
          seatIndex: rp.seatIndex,
          isBot: false,
          avatar,
          hand: autoSort ? sortHand(hand) : hand,
          hasCalledKuno: false,
          animationState: 'idle',
          knownMissingColors: [],
        };
      });

      // Preenche vagas livres com bots se solicitado (ou se houver só 1 humano)
      const shouldFill = fillWithBots || players.length < 2;
      const botNames = ['Vortex', 'Blaze', 'Jade'];
      let botCounter = 0;

      if (shouldFill) {
        const targetSeats: (0 | 1 | 2 | 3)[] =
          !fillWithBots && players.length === 1 ? [0, 2] : [0, 1, 2, 3];

        for (const seat of targetSeats) {
          if (occupiedSeats.has(seat)) continue;
          const hand = deck.splice(0, 7);
          players.push({
            id: `bot_${seat}`,
            name: botNames[botCounter % botNames.length],
            seatIndex: seat,
            isBot: true,
            difficulty: botDifficulty,
            avatar: AVATAR_PRESETS[players.length % AVATAR_PRESETS.length],
            hand,
            hasCalledKuno: false,
            animationState: 'idle',
            knownMissingColors: [],
          });
          occupiedSeats.add(seat);
          botCounter++;
        }
      }

      // Garante ordem horária consistente dos turnos pelos assentos
      players.sort((a, b) => a.seatIndex - b.seatIndex);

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
        localPlayerId: myUid,
        onlineRoomCode: roomCode,
        isOnlineHost: true,
        syncVersion: 0,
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
        syncedRecentlyDrawnCardId: null,
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
        syncedTurnNotice: null,
        lastSoloConfig: null,
        lastOnlineHostConfig: config,
        actionLog: [makeLog(`Sala ${roomCode} iniciada! Boa sorte.`, 'orange')],
      });

      // Ouve ações enviadas pelos convidados
      unsubActions = subscribeToRoomActions(roomCode, handleRemoteActionOnHost);

      // Publica o baralho oficial e estado inicial no Firebase
      broadcastHostState('playing');
      scheduleTurnFlowIfNeeded();
    },

    joinOnlineGuestMatch: (roomCode, initialState) => {
      clearAllTimers();
      clearOnlineListeners();

      const myUid = getLocalPlayerUid();
      set({
        ...INITIAL_STATE,
        phase: 'playing',
        localPlayerId: myUid,
        onlineRoomCode: roomCode,
        isOnlineHost: false,
        syncVersion: 0,
        localCardsPlayedCount: 0,
        hasDrawnThisTurn: false,
        recentlyDrawnCardId: null,
        syncedRecentlyDrawnCardId: null,
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
        syncedTurnNotice: null,
        lastSoloConfig: null,
        lastOnlineHostConfig: null,
      });

      if (initialState) {
        applyRemoteSyncedState(initialState);
      }

      unsubGameState = subscribeToRoomGameState(roomCode, applyRemoteSyncedState);
    },

    rematch: async () => {
      const state = get();
      soundFX.play('special');

      // Modo Solo / Bots
      if (!state.onlineRoomCode) {
        if (state.lastSoloConfig) {
          get().startMatch(state.lastSoloConfig);
          return;
        }
        const playerCount = Math.max(2, Math.min(4, state.players.length)) as 2 | 3 | 4;
        const botDiff =
          state.players.find((p) => p.isBot)?.difficulty ?? ('strategic' as BotDifficulty);
        get().startMatch({
          playerCount,
          botDifficulty: botDiff,
          rules: state.rules,
          tableTheme: state.tableTheme,
        });
        return;
      }

      // Modo Online: apenas o Host dispara a revanche sincronizada na mesma sala
      if (!state.isOnlineHost) return;

      clearAllTimers();
      await clearRoomActions(state.onlineRoomCode);

      const deck = createDeck(state.rules.enableKunoCards);
      const autoSort = useSettingsStore.getState().gameplay.autoSortHand;

      const freshPlayers: Player[] = state.players.map((p) => {
        const hand = deck.splice(0, 7);
        return {
          ...p,
          hand: !p.isBot && autoSort ? sortHand(hand) : hand,
          hasCalledKuno: false,
          animationState: 'idle',
          speechBubble: null,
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

      // Mantém syncVersion atual para que broadcastHostState incremente e os convidados aceitem a nova rodada
      set((s) => ({
        ...INITIAL_STATE,
        phase: 'playing',
        localPlayerId: s.localPlayerId,
        onlineRoomCode: s.onlineRoomCode,
        isOnlineHost: true,
        syncVersion: s.syncVersion,
        players: freshPlayers,
        currentTurnIndex: 0,
        drawPile: deck,
        discardPile: [firstCard],
        activeColor: startColor,
        rules: s.rules,
        tableTheme: s.tableTheme,
        localCardsPlayedCount: 0,
        hasDrawnThisTurn: false,
        recentlyDrawnCardId: null,
        syncedRecentlyDrawnCardId: null,
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
        syncedTurnNotice: null,
        lastSoloConfig: null,
        lastOnlineHostConfig: s.lastOnlineHostConfig,
        actionLog: [makeLog('Revanche iniciada! Boa sorte.', 'orange')],
      }));

      broadcastHostState('playing');
      scheduleTurnFlowIfNeeded();
    },

    returnToMenu: () => {
      clearAllTimers();
      clearOnlineListeners();
      set({
        ...INITIAL_STATE,
        phase: 'menu',
        localPlayerId: 'player_0',
        onlineRoomCode: null,
        isOnlineHost: false,
        syncVersion: 0,
        hasDrawnThisTurn: false,
        recentlyDrawnCardId: null,
        syncedRecentlyDrawnCardId: null,
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
        syncedTurnNotice: null,
      });
    },

    handleLocalCardClick: (cardId) => {
      const state = get();
      if (state.phase !== 'playing') return;

      const currentPlayer = state.players[state.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== state.localPlayerId) return;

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
      if (!player || player.id !== state.localPlayerId || state.selectedCardIds.length === 0) {
        return;
      }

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
      if (!player || player.id !== state.localPlayerId || !topDiscard) return;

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
          const ordered = [baseCard, ...sameValueCards.filter((c) => c.id !== baseCard.id)];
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

      dispatchLocalCards(player, cards, color);
    },

    confirmTargetPlayer: (targetPlayerId) => {
      const state = get();
      const cards = state.pendingTargetCards;
      const player = state.players[state.currentTurnIndex];
      if (!cards || cards.length === 0 || !player) return;

      dispatchLocalCards(player, cards, state.activeColor, targetPlayerId);
    },

    drawFromDeck: (playerId) => {
      const state = get();
      if (state.phase !== 'playing' || state.hasDrawnThisTurn) return;

      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        soundFX.play('card_draw');
        sendPlayerAction(state.onlineRoomCode, {
          type: 'draw',
          playerId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeDraw(playerId);
    },

    passTurn: (playerId) => {
      const state = get();
      if (state.phase !== 'playing' || !state.hasDrawnThisTurn) return;

      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        sendPlayerAction(state.onlineRoomCode, {
          type: 'pass',
          playerId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativePass(playerId);
    },

    pressNineButton: (playerId) => {
      const state = get();
      if (state.phase !== 'nine_challenge' || !state.nineChallenge || state.nineChallenge.loserId) {
        return;
      }

      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        soundFX.play('click');
        sendPlayerAction(state.onlineRoomCode, {
          type: 'press_nine',
          playerId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeNinePress(playerId);
    },

    callKuno: (playerId) => {
      const state = get();
      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        soundFX.play('kuno');
        sendPlayerAction(state.onlineRoomCode, {
          type: 'call_kuno',
          playerId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeCallKuno(playerId);
    },

    catchUnprotectedKuno: (accuserId, targetId) => {
      const state = get();
      if (isOnlineGuest() && state.onlineRoomCode) {
        sendPlayerAction(state.onlineRoomCode, {
          type: 'catch_kuno',
          playerId: accuserId,
          targetId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeCatchKuno(targetId);
    },

    triggerJumpIn: (playerId, cardId) => {
      const state = get();
      if (state.phase !== 'playing' || !state.rules.jumpIn) return;

      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        sendPlayerAction(state.onlineRoomCode, {
          type: 'jump_in',
          playerId,
          cardId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeJumpIn(playerId, cardId);
    },

    syncExternalState: (snapshot) => set((s) => ({ ...s, ...snapshot })),
  };
});
  ANGRY_QUOTES,
  CELEBRATE_QUOTES,
  decideBotMove,
  pickRandomQuote,
} from '@/engine/botAI';
import { soundFX } from '@/lib/audio';
import { getLocalPlayerUid } from '@/lib/firebase';
import {
  clearRoomActions,
  MultiplayerAction,
  publishRoomGameState,
  RoomPlayer,
  sendPlayerAction,
  subscribeToRoomActions,
  subscribeToRoomGameState,
  SyncedGameState,
} from '@/lib/multiplayer';
import { useSettingsStore } from './useSettingsStore';
import { useProfileStore } from './useProfileStore';

export interface StartMatchConfig {
  playerCount: 2 | 3 | 4;
  botDifficulty: BotDifficulty;
  rules: GameRules;
  tableTheme: TableTheme;
  customPlayers?: Player[];
}

export interface StartOnlineHostConfig {
  roomCode: string;
  roomPlayers: RoomPlayer[];
  rules: GameRules;
  tableTheme: TableTheme;
  fillWithBots: boolean;
  botDifficulty: BotDifficulty;
}

export interface TurnNotice {
  message: string;
  variant: 'auto_draw' | 'auto_pass' | 'playable_drawn';
  targetPlayerId?: string | null;
}

interface GameStore extends GameStateSnapshot {
  localPlayerId: string;
  onlineRoomCode: string | null;
  isOnlineHost: boolean;
  syncVersion: number;
  localCardsPlayedCount: number;
  hasDrawnThisTurn: boolean;
  recentlyDrawnCardId: string | null;
  recentlyDrawnByPlayerId: string | null;
  turnNotice: TurnNotice | null;
  startMatch: (config: StartMatchConfig) => void;
  startOnlineHostMatch: (config: StartOnlineHostConfig) => Promise<void>;
  joinOnlineGuestMatch: (roomCode: string, initialState?: SyncedGameState) => void;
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
let unsubActions: (() => void) | null = null;
let unsubGameState: (() => void) | null = null;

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

function clearOnlineListeners() {
  if (unsubActions) {
    unsubActions();
    unsubActions = null;
  }
  if (unsubGameState) {
    unsubGameState();
    unsubGameState = null;
  }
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
  const isOnlineGuest = () => {
    const s = get();
    return Boolean(s.onlineRoomCode && !s.isOnlineHost);
  };

  /** Publica o estado oficial no Firebase quando somos o Host da sala online */
  const broadcastHostState = (roomStatus?: 'waiting' | 'playing' | 'finished') => {
    const s = get();
    if (!s.onlineRoomCode || !s.isOnlineHost) return;

    const nextVersion = s.syncVersion + 1;
    set({ syncVersion: nextVersion });

    // Nunca envia fases de modal local do Host ('choosing_color' / 'choosing_target') para os convidados
    const syncedPhase =
      s.phase === 'choosing_color' || s.phase === 'choosing_target' ? 'playing' : s.phase;

    const payload: SyncedGameState = {
      syncVersion: nextVersion,
      phase: syncedPhase,
      players: s.players,
      currentTurnIndex: s.currentTurnIndex,
      direction: s.direction,
      drawPile: s.drawPile,
      discardPile: s.discardPile,
      activeColor: s.activeColor,
      pendingDrawCount: s.pendingDrawCount,
      nineChallenge: s.nineChallenge,
      lastActionBy: s.lastActionBy,
      winnerId: s.winnerId,
      rules: s.rules,
      tableTheme: s.tableTheme,
      flyingCards: s.flyingCards,
      cameraShakeIntensity: s.cameraShakeIntensity,
      actionLog: s.actionLog,
      hasDrawnThisTurn: s.hasDrawnThisTurn,
      recentlyDrawnCardId: s.recentlyDrawnCardId,
      recentlyDrawnByPlayerId: s.recentlyDrawnByPlayerId,
      turnNoticePlayerId: s.turnNotice?.targetPlayerId ?? null,
      turnNoticeMessage: s.turnNotice?.message ?? null,
      turnNoticeVariant: s.turnNotice?.variant ?? null,
    };

    publishRoomGameState(s.onlineRoomCode, payload, roomStatus).catch(() => {});
  };

  const scheduleBotTurn = (currentPlayer: Player) => {
    const state = get();
    const topDiscard = state.discardPile[state.discardPile.length - 1];
    const botSpeed = useSettingsStore.getState().gameplay.botSpeed;

    set((s) => ({
      players: s.players.map((p) =>
        p.id === currentPlayer.id ? { ...p, animationState: 'thinking' } : p
      ),
    }));
    broadcastHostState();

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
   * Orquestra início do turno (executado no solo ou pelo Host no online):
   * - Se Bot: agenda jogada da IA.
   * - Se Humano (local ou convidado online): verifica se tem cartas jogáveis;
   *   se não tiver, exibe aviso direcionado e dispara compra automática em ~900ms.
   */
  const scheduleTurnFlowIfNeeded = () => {
    clearScheduledBot();
    clearAutoTurnTimer();

    const state = get();
    if (state.phase !== 'playing') return;
    if (state.onlineRoomCode && !state.isOnlineHost) return;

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
          targetPlayerId: currentPlayer.id,
        },
      });
      broadcastHostState();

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
        executeAuthoritativeDraw(expectedPlayerId);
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
    broadcastHostState();

    setTimeout(() => {
      set((s) => ({
        cameraShakeIntensity: 0,
        players: s.players.map((p) =>
          p.id === targetId && p.animationState === 'angry'
            ? { ...p, animationState: 'idle', speechBubble: null }
            : p
        ),
      }));
      broadcastHostState();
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
      recentlyDrawnByPlayerId: null,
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
    broadcastHostState();

    state.players.forEach((p) => {
      if (!p.isBot) return;
      const diff = p.difficulty ?? 'strategic';
      const minMs = diff === 'master' ? 420 : diff === 'strategic' ? 620 : 880;
      const spreadMs = diff === 'master' ? 1050 : diff === 'strategic' ? 1350 : 1600;
      const reactionMs = Math.round(minMs + Math.random() * spreadMs);

      const timer = setTimeout(() => {
        const fresh = get();
        if (fresh.phase !== 'nine_challenge' || fresh.nineChallenge?.id !== challengeId) return;
        executeAuthoritativeNinePress(p.id);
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
      recentlyDrawnByPlayerId: null,
      turnNotice: null,
      discardPile: [...s.discardPile, ...decoratedDiscards],
      lastActionBy: playerId,
      winnerId: hasWon ? playerId : null,
      flyingCards: [...s.flyingCards, ...flyingAnims],
      localCardsPlayedCount:
        playerId === s.localPlayerId
          ? s.localCardsPlayedCount + discardedCards.length
          : s.localCardsPlayedCount,
      actionLog: [makeLog(logMsg, nextActiveColor), ...s.actionLog].slice(0, 12),
    }));
    broadcastHostState(hasWon ? 'finished' : undefined);

    if (hasWon) {
      clearAllTimers();
      soundFX.play('win');
      const fresh = get();
      useProfileStore
        .getState()
        .recordGameResult(playerId === fresh.localPlayerId, fresh.localCardsPlayedCount);
      set((s) => ({
        players: s.players.map((p) =>
          p.id === playerId ? { ...p, animationState: 'celebrating', speechBubble: 'VITÓRIA!' } : p
        ),
      }));
      broadcastHostState('finished');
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
      broadcastHostState();
      scheduleTurnFlowIfNeeded();
    }, waitMs);
  };

  const executeAuthoritativeDraw = (playerId: string) => {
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
      recentlyDrawnByPlayerId: null,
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
    broadcastHostState();

    setTimeout(() => {
      if (playableDrawnCard) {
        set((s) => ({
          phase: 'playing',
          hasDrawnThisTurn: true,
          recentlyDrawnCardId: !player.isBot ? playableDrawnCard.id : null,
          recentlyDrawnByPlayerId: !player.isBot ? player.id : null,
          turnNotice: !player.isBot
            ? {
                message: `Você comprou ${getCardLabel(playableDrawnCard.value)}! Jogue a carta destacada ou passe a vez.`,
                variant: 'playable_drawn',
                targetPlayerId: player.id,
              }
            : null,
          flyingCards: flyingAnim
            ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
            : s.flyingCards,
          players: s.players.map((p) =>
            p.id === playerId ? { ...p, animationState: 'idle' } : p
          ),
          actionLog: !player.isBot
            ? [makeLog(`${player.name} comprou uma carta jogável!`, 'orange'), ...s.actionLog].slice(0, 12)
            : s.actionLog,
        }));
        broadcastHostState();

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

      if (!player.isBot && !wasPenaltyDraw) {
        set((s) => ({
          phase: 'animating',
          hasDrawnThisTurn: true,
          recentlyDrawnCardId: null,
          recentlyDrawnByPlayerId: null,
          turnNotice: {
            message: 'Carta não jogável — passando a vez...',
            variant: 'auto_pass',
            targetPlayerId: player.id,
          },
          flyingCards: flyingAnim
            ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
            : s.flyingCards,
          players: s.players.map((p) =>
            p.id === playerId ? { ...p, animationState: 'idle' } : p
          ),
        }));
        broadcastHostState();

        autoTurnTimeoutId = setTimeout(() => {
          set((s) => ({
            phase: s.phase === 'round_over' ? 'round_over' : 'playing',
            currentTurnIndex: nextTurnIdx,
            hasDrawnThisTurn: false,
            turnNotice: null,
          }));
          broadcastHostState();
          scheduleTurnFlowIfNeeded();
        }, 1000);
        return;
      }

      set((s) => ({
        phase: 'playing',
        currentTurnIndex: nextTurnIdx,
        hasDrawnThisTurn: false,
        recentlyDrawnCardId: null,
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
        flyingCards: flyingAnim
          ? s.flyingCards.filter((f) => f.id !== flyingAnim.id)
          : s.flyingCards,
        players: s.players.map((p) =>
          p.id === playerId ? { ...p, animationState: 'idle' } : p
        ),
      }));
      broadcastHostState();
      scheduleTurnFlowIfNeeded();
    }, 560);
  };

  const executeAuthoritativePass = (playerId: string) => {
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
      recentlyDrawnByPlayerId: null,
      turnNotice: null,
      selectedCardIds: [],
      actionLog: [makeLog(`${s.players[playerIdx].name} passou a vez.`), ...s.actionLog].slice(0, 12),
    }));
    broadcastHostState();
    scheduleTurnFlowIfNeeded();
  };

  const executeAuthoritativeNinePress = (playerId: string) => {
    const state = get();
    const challenge = state.nineChallenge;
    if (state.phase !== 'nine_challenge' || !challenge || challenge.loserId) return;
    if (challenge.pressedPlayerIds.includes(playerId)) return;

    if (playerId === state.localPlayerId) {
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
      broadcastHostState();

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
        broadcastHostState();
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
        p.id === playerId && p.id !== s.localPlayerId ? { ...p, speechBubble: 'Bati!' } : p
      ),
    }));
    broadcastHostState();
  };

  const executeAuthoritativeCallKuno = (playerId: string) => {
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
    broadcastHostState();

    setTimeout(() => {
      set((s) => ({
        players: s.players.map((p) =>
          p.id === playerId ? { ...p, speechBubble: null } : p
        ),
      }));
      broadcastHostState();
    }, 1800);
  };

  const executeAuthoritativeCatchKuno = (targetId: string) => {
    const state = get();
    const target = state.players.find((p) => p.id === targetId);
    if (!target || target.hand.length !== 1 || target.hasCalledKuno) return;

    let drawPile = [...state.drawPile];
    let discardPile = [...state.discardPile];
    const penaltyCards: Card[] = [];

    for (let i = 0; i < 2; i++) {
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
      players: s.players.map((p) =>
        p.id === targetId ? { ...p, hand: [...p.hand, ...penaltyCards] } : p
      ),
      actionLog: [
        makeLog(`${target.name} esqueceu o K-UNO e levou +2!`, 'orange'),
        ...s.actionLog,
      ].slice(0, 12),
    }));
    broadcastHostState();
    triggerAngryReaction(targetId, 0.3);
  };

  const executeAuthoritativeJumpIn = (playerId: string, cardId: string) => {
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
      recentlyDrawnByPlayerId: null,
    });
    resolvePlayedCards(playerId, [card]);
  };

  /** Processa ações enviadas pelos convidados na fila rooms/{code}/actions (apenas no Host) */
  const handleRemoteActionOnHost = (action: MultiplayerAction) => {
    const state = get();
    if (!state.isOnlineHost) return;

    if (action.type === 'play_cards') {
      if (state.phase !== 'playing') return;
      const currentPlayer = state.players[state.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== action.playerId) return;

      const topDiscard = state.discardPile[state.discardPile.length - 1];
      if (!topDiscard) return;

      const cards = (action.cardIds ?? [])
        .map((id) => currentPlayer.hand.find((c) => c.id === id))
        .filter((c): c is Card => Boolean(c));

      if (cards.length === 0) return;

      const hasValidBase = cards.some((c) =>
        isCardPlayable(c, topDiscard, state.activeColor, state.pendingDrawCount, state.rules)
      );
      if (!hasValidBase) return;

      resolvePlayedCards(action.playerId, cards, action.chosenColor, action.targetPlayerId);
    } else if (action.type === 'draw') {
      executeAuthoritativeDraw(action.playerId);
    } else if (action.type === 'pass') {
      executeAuthoritativePass(action.playerId);
    } else if (action.type === 'call_kuno') {
      executeAuthoritativeCallKuno(action.playerId);
    } else if (action.type === 'catch_kuno') {
      executeAuthoritativeCatchKuno(action.targetId);
    } else if (action.type === 'press_nine') {
      executeAuthoritativeNinePress(action.playerId);
    } else if (action.type === 'jump_in') {
      executeAuthoritativeJumpIn(action.playerId, action.cardId);
    }
  };

  /** Despacha cartas já validadas do jogador local (solo, Host ou convidado online) */
  const dispatchLocalCards = (
    player: Player,
    cards: Card[],
    chosenColor?: CardColor,
    targetPlayerId?: string
  ) => {
    clearAutoTurnTimer();
    const state = get();
    const topCard = cards[cards.length - 1];

    if (topCard.color === 'wild' && !chosenColor) {
      set({
        phase: 'choosing_color',
        pendingWildCards: cards,
        selectedCardIds: [],
        turnNotice: null,
        recentlyDrawnCardId: null,
      });
      return;
    }

    if (
      !targetPlayerId &&
      (topCard.value === 'wild_sniper' || (state.rules.sevenZero && topCard.value === '7'))
    ) {
      set({
        phase: 'choosing_target',
        pendingTargetCards: cards,
        pendingTargetAction: topCard.value === 'wild_sniper' ? 'sniper_draw4' : 'swap_hand',
        selectedCardIds: [],
        turnNotice: null,
        recentlyDrawnCardId: null,
      });
      return;
    }

    if (isOnlineGuest() && state.onlineRoomCode) {
      soundFX.play('card_play');
      set((s) => ({
        phase: 'playing',
        selectedCardIds: [],
        pendingWildCards: null,
        pendingTargetCards: null,
        pendingTargetAction: null,
        localCardsPlayedCount: s.localCardsPlayedCount + cards.length,
      }));
      sendPlayerAction(state.onlineRoomCode, {
        type: 'play_cards',
        playerId: player.id,
        cardIds: cards.map((c) => c.id),
        chosenColor,
        targetPlayerId,
        createdAt: Date.now(),
      }).catch(() => {});
      return;
    }

    resolvePlayedCards(player.id, cards, chosenColor, targetPlayerId);
  };

  /** Aplica o estado recebido do Host nos clientes convidados */
  const applyRemoteSyncedState = (remote: SyncedGameState) => {
    const prev = get();
    if (remote.syncVersion < prev.syncVersion) return;

    const myId = prev.localPlayerId;
    const isMyTurnRemote =
      remote.phase === 'playing' && remote.players[remote.currentTurnIndex]?.id === myId;

    // Preserva modal local de escolha de cor/alvo se o convidado ainda está escolhendo no próprio turno
    const keepLocalModal =
      isMyTurnRemote && (prev.phase === 'choosing_color' || prev.phase === 'choosing_target');

    const myNotice: TurnNotice | null =
      remote.turnNoticeMessage &&
      remote.turnNoticeVariant &&
      (!remote.turnNoticePlayerId || remote.turnNoticePlayerId === myId)
        ? {
            message: remote.turnNoticeMessage,
            variant: remote.turnNoticeVariant,
            targetPlayerId: remote.turnNoticePlayerId,
          }
        : null;

    // Registra vitória/derrota local quando a partida online termina
    if (remote.phase === 'round_over' && prev.phase !== 'round_over' && remote.winnerId) {
      soundFX.play('win');
      useProfileStore
        .getState()
        .recordGameResult(remote.winnerId === myId, prev.localCardsPlayedCount);
    }

    set({
      syncVersion: remote.syncVersion,
      phase: keepLocalModal ? prev.phase : remote.phase,
      players: remote.players,
      currentTurnIndex: remote.currentTurnIndex,
      direction: remote.direction,
      drawPile: remote.drawPile,
      discardPile: remote.discardPile,
      activeColor: remote.activeColor,
      pendingDrawCount: remote.pendingDrawCount,
      nineChallenge: remote.nineChallenge,
      lastActionBy: remote.lastActionBy,
      winnerId: remote.winnerId,
      rules: remote.rules,
      tableTheme: remote.tableTheme,
      flyingCards: remote.flyingCards,
      cameraShakeIntensity: remote.cameraShakeIntensity,
      actionLog: remote.actionLog,
      hasDrawnThisTurn: remote.hasDrawnThisTurn,
      recentlyDrawnCardId:
        remote.recentlyDrawnByPlayerId === myId ? remote.recentlyDrawnCardId : null,
      recentlyDrawnByPlayerId: remote.recentlyDrawnByPlayerId,
      turnNotice: myNotice,
      selectedCardIds: isMyTurnRemote ? prev.selectedCardIds : [],
    });
  };

  return {
    ...INITIAL_STATE,
    localPlayerId: 'player_0',
    onlineRoomCode: null,
    isOnlineHost: false,
    syncVersion: 0,
    localCardsPlayedCount: 0,
    hasDrawnThisTurn: false,
    recentlyDrawnCardId: null,
    recentlyDrawnByPlayerId: null,
    turnNotice: null,

    startMatch: ({ playerCount, botDifficulty, rules, tableTheme, customPlayers }) => {
      clearAllTimers();
      clearOnlineListeners();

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
            id: isBot ? `bot_${seatIndex}` : 'player_0',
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
        localPlayerId: 'player_0',
        onlineRoomCode: null,
        isOnlineHost: false,
        syncVersion: 0,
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
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
        actionLog: [makeLog('Partida iniciada! Boa sorte.', 'orange')],
      });

      scheduleTurnFlowIfNeeded();
    },

    startOnlineHostMatch: async ({
      roomCode,
      roomPlayers,
      rules,
      tableTheme,
      fillWithBots,
      botDifficulty,
    }) => {
      clearAllTimers();
      clearOnlineListeners();
      await clearRoomActions(roomCode);

      const deck = createDeck(rules.enableKunoCards);
      const autoSort = useSettingsStore.getState().gameplay.autoSortHand;
      const myUid = getLocalPlayerUid();

      const sortedHumans = [...roomPlayers].sort((a, b) => a.seatIndex - b.seatIndex);
      const occupiedSeats = new Set<number>(sortedHumans.map((p) => p.seatIndex));

      const players: Player[] = sortedHumans.map((rp, idx) => {
        const hand = deck.splice(0, 7);
        const avatar =
          AVATAR_PRESETS.find((a) => a.id === rp.avatarId) ??
          AVATAR_PRESETS[idx % AVATAR_PRESETS.length];
        return {
          id: rp.uid,
          name: rp.name,
          seatIndex: rp.seatIndex,
          isBot: false,
          avatar,
          hand: autoSort ? sortHand(hand) : hand,
          hasCalledKuno: false,
          animationState: 'idle',
          knownMissingColors: [],
        };
      });

      // Preenche vagas livres com bots se solicitado (ou se houver só 1 humano)
      const shouldFill = fillWithBots || players.length < 2;
      const botNames = ['Vortex', 'Blaze', 'Jade'];
      let botCounter = 0;

      if (shouldFill) {
        const targetSeats: (0 | 1 | 2 | 3)[] =
          !fillWithBots && players.length === 1 ? [0, 2] : [0, 1, 2, 3];

        for (const seat of targetSeats) {
          if (occupiedSeats.has(seat)) continue;
          const hand = deck.splice(0, 7);
          players.push({
            id: `bot_${seat}`,
            name: botNames[botCounter % botNames.length],
            seatIndex: seat,
            isBot: true,
            difficulty: botDifficulty,
            avatar: AVATAR_PRESETS[(players.length) % AVATAR_PRESETS.length],
            hand,
            hasCalledKuno: false,
            animationState: 'idle',
            knownMissingColors: [],
          });
          occupiedSeats.add(seat);
          botCounter++;
        }
      }

      // Garante ordem horária consistente dos turnos pelos assentos
      players.sort((a, b) => a.seatIndex - b.seatIndex);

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
        localPlayerId: myUid,
        onlineRoomCode: roomCode,
        isOnlineHost: true,
        syncVersion: 0,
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
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
        actionLog: [makeLog(`Sala ${roomCode} iniciada! Boa sorte.`, 'orange')],
      });

      // Ouve ações enviadas pelos convidados
      unsubActions = subscribeToRoomActions(roomCode, handleRemoteActionOnHost);

      // Publica o baralho oficial e estado inicial no Firebase
      broadcastHostState('playing');
      scheduleTurnFlowIfNeeded();
    },

    joinOnlineGuestMatch: (roomCode, initialState) => {
      clearAllTimers();
      clearOnlineListeners();

      const myUid = getLocalPlayerUid();
      set({
        ...INITIAL_STATE,
        phase: 'playing',
        localPlayerId: myUid,
        onlineRoomCode: roomCode,
        isOnlineHost: false,
        syncVersion: 0,
        localCardsPlayedCount: 0,
        hasDrawnThisTurn: false,
        recentlyDrawnCardId: null,
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
      });

      if (initialState) {
        applyRemoteSyncedState(initialState);
      }

      unsubGameState = subscribeToRoomGameState(roomCode, applyRemoteSyncedState);
    },

    returnToMenu: () => {
      clearAllTimers();
      clearOnlineListeners();
      set({
        ...INITIAL_STATE,
        phase: 'menu',
        localPlayerId: 'player_0',
        onlineRoomCode: null,
        isOnlineHost: false,
        syncVersion: 0,
        hasDrawnThisTurn: false,
        recentlyDrawnCardId: null,
        recentlyDrawnByPlayerId: null,
        turnNotice: null,
      });
    },

    handleLocalCardClick: (cardId) => {
      const state = get();
      if (state.phase !== 'playing') return;

      const currentPlayer = state.players[state.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== state.localPlayerId) return;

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
      if (!player || player.id !== state.localPlayerId || state.selectedCardIds.length === 0) {
        return;
      }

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
      if (!player || player.id !== state.localPlayerId || !topDiscard) return;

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

      dispatchLocalCards(player, cards, color);
    },

    confirmTargetPlayer: (targetPlayerId) => {
      const state = get();
      const cards = state.pendingTargetCards;
      const player = state.players[state.currentTurnIndex];
      if (!cards || cards.length === 0 || !player) return;

      dispatchLocalCards(player, cards, state.activeColor, targetPlayerId);
    },

    drawFromDeck: (playerId) => {
      const state = get();
      if (state.phase !== 'playing' || state.hasDrawnThisTurn) return;

      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        soundFX.play('card_draw');
        sendPlayerAction(state.onlineRoomCode, {
          type: 'draw',
          playerId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeDraw(playerId);
    },

    passTurn: (playerId) => {
      const state = get();
      if (state.phase !== 'playing' || !state.hasDrawnThisTurn) return;

      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        sendPlayerAction(state.onlineRoomCode, {
          type: 'pass',
          playerId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativePass(playerId);
    },

    pressNineButton: (playerId) => {
      const state = get();
      if (state.phase !== 'nine_challenge' || !state.nineChallenge || state.nineChallenge.loserId) {
        return;
      }

      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        soundFX.play('click');
        sendPlayerAction(state.onlineRoomCode, {
          type: 'press_nine',
          playerId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeNinePress(playerId);
    },

    callKuno: (playerId) => {
      const state = get();
      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        soundFX.play('kuno');
        sendPlayerAction(state.onlineRoomCode, {
          type: 'call_kuno',
          playerId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeCallKuno(playerId);
    },

    catchUnprotectedKuno: (accuserId, targetId) => {
      const state = get();
      if (isOnlineGuest() && state.onlineRoomCode) {
        sendPlayerAction(state.onlineRoomCode, {
          type: 'catch_kuno',
          playerId: accuserId,
          targetId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeCatchKuno(targetId);
    },

    triggerJumpIn: (playerId, cardId) => {
      const state = get();
      if (state.phase !== 'playing' || !state.rules.jumpIn) return;

      if (isOnlineGuest() && state.onlineRoomCode) {
        if (playerId !== state.localPlayerId) return;
        sendPlayerAction(state.onlineRoomCode, {
          type: 'jump_in',
          playerId,
          cardId,
          createdAt: Date.now(),
        }).catch(() => {});
        return;
      }

      executeAuthoritativeJumpIn(playerId, cardId);
    },

    syncExternalState: (snapshot) => set((s) => ({ ...s, ...snapshot })),
  };
});
