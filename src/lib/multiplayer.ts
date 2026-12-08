import {
  ref,
  set,
  get,
  update,
  remove,
  onValue,
  onDisconnect,
  Unsubscribe,
} from 'firebase/database';
import { getRealtimeDB, getLocalPlayerUid } from './firebase';
import { OnlineRoom, OnlineSeat } from '@/types/multiplayer';
import { AvatarConfig, GameRules, GameStateSnapshot, TableTheme } from '@/types/game';
import { AVATAR_PRESETS, RULE_PRESETS } from '@/engine/deck';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export async function createOnlineRoom(
  playerName: string,
  avatar: AvatarConfig,
  rules: GameRules = RULE_PRESETS.kuno,
  tableTheme: TableTheme = 'kpixel_studio'
): Promise<string> {
  const db = getRealtimeDB();
  if (!db) throw new Error('Firebase não configurado. Verifique o arquivo .env.local.');

  const uid = getLocalPlayerUid();
  const code = generateRoomCode();

  const hostSeat: OnlineSeat = {
    seatIndex: 0,
    uid,
    name: playerName,
    avatar,
    isHost: true,
    isBot: false,
    isReady: true,
    connected: true,
    lastPing: Date.now(),
  };

  const room: OnlineRoom = {
    code,
    hostUid: uid,
    status: 'lobby',
    createdAt: Date.now(),
    rules,
    tableTheme,
    seats: { '0': hostSeat },
  };

  await set(ref(db, `rooms/${code}`), room);

  // Marca desconexão automática caso feche a aba
  const connRef = ref(db, `rooms/${code}/seats/0/connected`);
  onDisconnect(connRef).set(false);

  return code;
}

export async function joinOnlineRoom(
  rawCode: string,
  playerName: string,
  avatar: AvatarConfig
): Promise<{ code: string; seatIndex: 0 | 1 | 2 | 3 }> {
  const db = getRealtimeDB();
  if (!db) throw new Error('Firebase não configurado.');

  const code = rawCode.trim().toUpperCase();
  const roomRef = ref(db, `rooms/${code}`);
  const snap = await get(roomRef);

  if (!snap.exists()) {
    throw new Error('Sala não encontrada. Verifique o código digitado.');
  }

  const room = snap.val() as OnlineRoom;
  if (room.status !== 'lobby') {
    throw new Error('Esta partida já está em andamento.');
  }

  const uid = getLocalPlayerUid();
  const seats = room.seats ?? {};

  // Reconexão: se o jogador já estava na sala, reativa a cadeira
  const existingEntry = Object.entries(seats).find(([, s]) => s.uid === uid);
  if (existingEntry) {
    const [key, seat] = existingEntry;
    await update(ref(db, `rooms/${code}/seats/${key}`), {
      connected: true,
      lastPing: Date.now(),
    });
    onDisconnect(ref(db, `rooms/${code}/seats/${key}/connected`)).set(false);
    return { code, seatIndex: seat.seatIndex };
  }

  // Encontra primeira cadeira livre (0 a 3)
  const freeIndex = ([0, 1, 2, 3] as const).find((idx) => !seats[String(idx)]);
  if (freeIndex === undefined) {
    throw new Error('A sala está lotada (4/4 jogadores).');
  }

  const newSeat: OnlineSeat = {
    seatIndex: freeIndex,
    uid,
    name: playerName,
    avatar,
    isHost: false,
    isBot: false,
    isReady: false,
    connected: true,
    lastPing: Date.now(),
  };

  await set(ref(db, `rooms/${code}/seats/${freeIndex}`), newSeat);
  onDisconnect(ref(db, `rooms/${code}/seats/${freeIndex}/connected`)).set(false);

  return { code, seatIndex: freeIndex };
}

export function subscribeToRoom(
  code: string,
  callback: (room: OnlineRoom | null) => void
): Unsubscribe {
  const db = getRealtimeDB();
  if (!db) return () => {};
  const roomRef = ref(db, `rooms/${code}`);
  return onValue(roomRef, (snap) => {
    callback(snap.exists() ? (snap.val() as OnlineRoom) : null);
  });
}

export async function toggleSeatReady(code: string, seatIndex: number, isReady: boolean) {
  const db = getRealtimeDB();
  if (!db) return;
  await update(ref(db, `rooms/${code}/seats/${seatIndex}`), {
    isReady,
    lastPing: Date.now(),
  });
}

export async function fillEmptySeatsWithBots(code: string, currentSeats: Record<string, OnlineSeat>) {
  const db = getRealtimeDB();
  if (!db) return;

  const botNames = ['Bot Vortex', 'Bot Blaze', 'Bot Jade'];
  const updates: Record<string, OnlineSeat> = {};

  ([0, 1, 2, 3] as const).forEach((idx) => {
    if (!currentSeats[String(idx)]) {
      updates[`rooms/${code}/seats/${idx}`] = {
        seatIndex: idx,
        uid: `bot_${idx}`,
        name: botNames[idx % botNames.length],
        avatar: AVATAR_PRESETS[idx % AVATAR_PRESETS.length],
        isHost: false,
        isBot: true,
        isReady: true,
        connected: true,
        lastPing: Date.now(),
      };
    }
  });

  if (Object.keys(updates).length > 0) {
    await update(ref(db), updates);
  }
}

export async function kickSeat(code: string, seatIndex: number) {
  const db = getRealtimeDB();
  if (!db) return;
  await remove(ref(db, `rooms/${code}/seats/${seatIndex}`));
}

export async function leaveOnlineRoom(code: string, seatIndex: number, isHost: boolean) {
  const db = getRealtimeDB();
  if (!db) return;
  if (isHost) {
    await remove(ref(db, `rooms/${code}`));
  } else {
    await remove(ref(db, `rooms/${code}/seats/${seatIndex}`));
  }
}

export async function pushGameStateToRoom(code: string, snapshot: Partial<GameStateSnapshot>) {
  const db = getRealtimeDB();
  if (!db) return;
  await update(ref(db, `rooms/${code}`), {
    status: 'playing',
    gameState: snapshot,
  });
}
