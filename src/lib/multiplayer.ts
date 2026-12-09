import {
  ref,
  set,
  get,
  update,
  push,
  remove,
  onValue,
  onChildAdded,
  off,
  DataSnapshot,
} from 'firebase/database';
import {
  ActionLogEntry,
  Card,
  CardColor,
  FlyingCardAnimation,
  GamePhase,
  GameRules,
  NineChallengeState,
  PlayDirection,
  Player,
  TableTheme,
} from '@/types/game';
import { database, getLocalPlayerUid } from './firebase';

export interface RoomPlayer {
  uid: string;
  name: string;
  avatarId: string;
  photoUrl?: string | null;
  seatIndex: 0 | 1 | 2 | 3;
  isHost: boolean;
  joinedAt: number;
}

export interface SyncedGameState {
  syncVersion: number;
  phase: GamePhase;
  players: Player[];
  currentTurnIndex: number;
  direction: PlayDirection;
  drawPile: Card[];
  discardPile: Card[];
  activeColor: CardColor;
  pendingDrawCount: number;
  nineChallenge: NineChallengeState | null;
  lastActionBy: string | null;
  winnerId: string | null;
  rules: GameRules;
  tableTheme: TableTheme;
  flyingCards: FlyingCardAnimation[];
  cameraShakeIntensity: number;
  actionLog: ActionLogEntry[];
  hasDrawnThisTurn: boolean;
  recentlyDrawnCardId: string | null;
  recentlyDrawnByPlayerId: string | null;
  turnNoticePlayerId: string | null;
  turnNoticeMessage: string | null;
  turnNoticeVariant: 'auto_draw' | 'auto_pass' | 'playable_drawn' | null;
}

export interface OnlineRoomData {
  code: string;
  hostUid: string;
  status: 'waiting' | 'playing' | 'finished';
  createdAt: number;
  rules: GameRules;
  tableTheme: TableTheme;
  players: Record<string, RoomPlayer>;
  gameState?: SyncedGameState;
}

export type MultiplayerAction =
  | {
      type: 'play_cards';
      playerId: string;
      cardIds: string[];
      chosenColor?: CardColor;
      targetPlayerId?: string;
      createdAt: number;
    }
  | {
      type: 'draw';
      playerId: string;
      createdAt: number;
    }
  | {
      type: 'pass';
      playerId: string;
      createdAt: number;
    }
  | {
      type: 'call_kuno';
      playerId: string;
      createdAt: number;
    }
  | {
      type: 'catch_kuno';
      playerId: string;
      targetId: string;
      createdAt: number;
    }
  | {
      type: 'press_nine';
      playerId: string;
      createdAt: number;
    }
  | {
      type: 'jump_in';
      playerId: string;
      cardId: string;
      createdAt: number;
    };

function requireDb() {
  if (!database) {
    throw new Error('Firebase Realtime Database não configurado (.env.local).');
  }
  return database;
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function normalizeSyncedGameState(raw: Partial<SyncedGameState>): SyncedGameState {
  const rawPlayers = Array.isArray(raw.players)
    ? raw.players
    : raw.players
    ? (Object.values(raw.players) as Player[])
    : [];

  const players: Player[] = rawPlayers.map((p) => ({
    ...p,
    photoUrl: p.photoUrl ?? null,
    hand: Array.isArray(p.hand) ? p.hand : [],
    knownMissingColors: Array.isArray(p.knownMissingColors) ? p.knownMissingColors : [],
    speechBubble: p.speechBubble ?? null,
  }));

  const nineChallenge: NineChallengeState | null = raw.nineChallenge
    ? {
        ...raw.nineChallenge,
        pressedPlayerIds: Array.isArray(raw.nineChallenge.pressedPlayerIds)
          ? raw.nineChallenge.pressedPlayerIds
          : [],
        loserId: raw.nineChallenge.loserId ?? null,
      }
    : null;

  return {
    syncVersion: raw.syncVersion ?? 0,
    phase: raw.phase ?? 'playing',
    players,
    currentTurnIndex: raw.currentTurnIndex ?? 0,
    direction: raw.direction ?? 1,
    drawPile: Array.isArray(raw.drawPile) ? raw.drawPile : [],
    discardPile: Array.isArray(raw.discardPile) ? raw.discardPile : [],
    activeColor: raw.activeColor ?? 'red',
    pendingDrawCount: raw.pendingDrawCount ?? 0,
    nineChallenge,
    lastActionBy: raw.lastActionBy ?? null,
    winnerId: raw.winnerId ?? null,
    rules: raw.rules!,
    tableTheme: raw.tableTheme ?? 'kpixel_studio',
    flyingCards: Array.isArray(raw.flyingCards) ? raw.flyingCards : [],
    cameraShakeIntensity: raw.cameraShakeIntensity ?? 0,
    actionLog: Array.isArray(raw.actionLog) ? raw.actionLog : [],
    hasDrawnThisTurn: Boolean(raw.hasDrawnThisTurn),
    recentlyDrawnCardId: raw.recentlyDrawnCardId ?? null,
    recentlyDrawnByPlayerId: raw.recentlyDrawnByPlayerId ?? null,
    turnNoticePlayerId: raw.turnNoticePlayerId ?? null,
    turnNoticeMessage: raw.turnNoticeMessage ?? null,
    turnNoticeVariant: raw.turnNoticeVariant ?? null,
  };
}

export async function createOnlineRoom(
  hostName: string,
  avatarId: string,
  rules: GameRules,
  tableTheme: TableTheme,
  photoUrl?: string | null
): Promise<{ code: string; uid: string }> {
  const db = requireDb();
  const uid = getLocalPlayerUid();
  const code = generateRoomCode();

  const hostPlayer: RoomPlayer = {
    uid,
    name: hostName.trim() || 'Host',
    avatarId,
    photoUrl: photoUrl ?? null,
    seatIndex: 0,
    isHost: true,
    joinedAt: Date.now(),
  };

  const roomData: OnlineRoomData = {
    code,
    hostUid: uid,
    status: 'waiting',
    createdAt: Date.now(),
    rules,
    tableTheme,
    players: {
      [uid]: hostPlayer,
    },
  };

  await set(ref(db, `rooms/${code}`), stripUndefined(roomData));
  return { code, uid };
}

export async function joinOnlineRoom(
  rawCode: string,
  playerName: string,
  avatarId: string,
  photoUrl?: string | null
): Promise<{ code: string; uid: string; room: OnlineRoomData }> {
  const db = requireDb();
  const code = rawCode.trim().toUpperCase();
  const uid = getLocalPlayerUid();

  const roomRef = ref(db, `rooms/${code}`);
  const snap = await get(roomRef);

  if (!snap.exists()) {
    throw new Error('Sala não encontrada. Verifique o código digitado.');
  }

  const room = snap.val() as OnlineRoomData;
  const playersMap = room.players ?? {};

  // Reconexão se o jogador já estiver na sala (atualizando nome/avatar/foto recentes)
  if (playersMap[uid]) {
    const updatedMe: RoomPlayer = {
      ...playersMap[uid],
      name: playerName.trim() || playersMap[uid].name,
      avatarId,
      photoUrl: photoUrl !== undefined ? photoUrl : playersMap[uid].photoUrl ?? null,
    };
    await set(ref(db, `rooms/${code}/players/${uid}`), stripUndefined(updatedMe));
    return {
      code,
      uid,
      room: {
        ...room,
        players: { ...playersMap, [uid]: updatedMe },
      },
    };
  }

  if (room.status !== 'waiting') {
    throw new Error('Esta partida já foi iniciada.');
  }

  const occupiedSeats = new Set(Object.values(playersMap).map((p) => p.seatIndex));
  const availableSeat = ([0, 1, 2, 3] as const).find((s) => !occupiedSeats.has(s));

  if (availableSeat === undefined) {
    throw new Error('A sala já está lotada (4/4 jogadores).');
  }

  const guestPlayer: RoomPlayer = {
    uid,
    name: playerName.trim() || `Jogador ${availableSeat + 1}`,
    avatarId,
    photoUrl: photoUrl ?? null,
    seatIndex: availableSeat,
    isHost: false,
    joinedAt: Date.now(),
  };

  await set(ref(db, `rooms/${code}/players/${uid}`), stripUndefined(guestPlayer));
  return {
    code,
    uid,
    room: {
      ...room,
      players: { ...playersMap, [uid]: guestPlayer },
    },
  };
}

export async function leaveOnlineRoom(code: string, uid: string, isHost: boolean): Promise<void> {
  if (!database || !code) return;
  const db = database;
  try {
    if (isHost) {
      await remove(ref(db, `rooms/${code}`));
    } else {
      await remove(ref(db, `rooms/${code}/players/${uid}`));
    }
  } catch {
    // Ignora falhas de rede ao sair
  }
}

export function subscribeToRoom(
  code: string,
  onRoomChange: (room: OnlineRoomData | null) => void
): () => void {
  if (!database) return () => {};
  const db = database;
  const roomRef = ref(db, `rooms/${code}`);
  const handler = (snap: DataSnapshot) => {
    if (!snap.exists()) {
      onRoomChange(null);
      return;
    }
    const val = snap.val() as OnlineRoomData;
    onRoomChange({
      ...val,
      players: val.players ?? {},
    });
  };
  onValue(roomRef, handler);
  return () => off(roomRef, 'value', handler);
}

export async function publishRoomGameState(
  code: string,
  state: SyncedGameState,
  roomStatus?: 'waiting' | 'playing' | 'finished'
): Promise<void> {
  if (!database || !code) return;
  const db = database;
  const payload: Record<string, unknown> = {
    gameState: stripUndefined(state),
  };
  if (roomStatus) {
    payload.status = roomStatus;
  }
  await update(ref(db, `rooms/${code}`), payload);
}

export async function clearRoomActions(code: string): Promise<void> {
  if (!database || !code) return;
  const db = database;
  await remove(ref(db, `rooms/${code}/actions`));
}

export async function sendPlayerAction(
  code: string,
  action: MultiplayerAction
): Promise<void> {
  if (!database || !code) return;
  const db = database;
  const actionsRef = ref(db, `rooms/${code}/actions`);
  await push(actionsRef, stripUndefined(action));
}

export function subscribeToRoomGameState(
  code: string,
  onState: (state: SyncedGameState) => void
): () => void {
  if (!database) return () => {};
  const db = database;
  const gsRef = ref(db, `rooms/${code}/gameState`);
  const handler = (snap: DataSnapshot) => {
    if (!snap.exists()) return;
    const raw = snap.val() as Partial<SyncedGameState>;
    if (!raw || !raw.rules) return;
    onState(normalizeSyncedGameState(raw));
  };
  onValue(gsRef, handler);
  return () => off(gsRef, 'value', handler);
}

export function subscribeToRoomActions(
  code: string,
  onAction: (action: MultiplayerAction) => void
): () => void {
  if (!database) return () => {};
  const db = database;
  const actionsRef = ref(db, `rooms/${code}/actions`);
  const handler = (snap: DataSnapshot) => {
    const key = snap.key;
    const action = snap.val() as MultiplayerAction | null;
    if (!key || !action) return;
    // Remove da fila imediatamente para evitar reprocessamento
    remove(ref(db, `rooms/${code}/actions/${key}`)).catch(() => {});
    onAction(action);
  };
  onChildAdded(actionsRef, handler);
  return () => off(actionsRef, 'child_added', handler);
}
