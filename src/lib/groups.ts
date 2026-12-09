import {
  ref,
  set,
  get,
  update,
  onValue,
  off,
  runTransaction,
  DataSnapshot,
} from 'firebase/database';
import { BotDifficulty, GameRules, TableTheme } from '@/types/game';
import { database, getLocalPlayerUid } from './firebase';

export interface GroupMember {
  uid: string;
  name: string;
  avatarId: string;
  photoUrl?: string | null;
  joinedAt: number;
  lastSeenAt: number;
  matches: number;
  wins: number;
  losses: number;
  ready: boolean;
  readyAt?: number | null;
}

export interface GroupActiveMatch {
  matchId: string;
  roomCode: string;
  coordinatorUid: string;
  status: 'countdown' | 'playing';
  countdownEndsAt: number;
  startedAt?: number | null;
  participantUids: string[];
}

export interface GroupMatchSummary {
  matchId: string;
  winnerUid: string;
  winnerName: string;
  finishedAt: number;
}

export interface PermanentGroupData {
  code: string;
  name: string;
  createdAt: number;
  createdByUid: string;
  rules: GameRules;
  tableTheme: TableTheme;
  fillWithBots: boolean;
  botDifficulty: BotDifficulty;
  members: Record<string, GroupMember>;
  activeMatch?: GroupActiveMatch | null;
  lastMatchSummary?: GroupMatchSummary | null;
  recordedMatches?: Record<string, boolean>;
}

export interface MemberProfileInput {
  name: string;
  avatarId: string;
  photoUrl?: string | null;
}

function requireDb() {
  if (!database) {
    throw new Error('Firebase Realtime Database não configurado.');
  }
  return database;
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function generateGroupCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function normalizeGroupData(raw: PermanentGroupData): PermanentGroupData {
  const rawMembers = raw.members ?? {};
  const members: Record<string, GroupMember> = {};

  Object.entries(rawMembers).forEach(([uid, m]) => {
    members[uid] = {
      uid: m.uid || uid,
      name: m.name || 'Jogador',
      avatarId: m.avatarId || 'cyber_orange',
      photoUrl: m.photoUrl ?? null,
      joinedAt: m.joinedAt ?? Date.now(),
      lastSeenAt: m.lastSeenAt ?? Date.now(),
      matches: m.matches ?? 0,
      wins: m.wins ?? 0,
      losses: m.losses ?? 0,
      ready: Boolean(m.ready),
      readyAt: m.readyAt ?? null,
    };
  });

  const activeMatch: GroupActiveMatch | null = raw.activeMatch
    ? {
        ...raw.activeMatch,
        participantUids: Array.isArray(raw.activeMatch.participantUids)
          ? raw.activeMatch.participantUids
          : raw.activeMatch.participantUids
          ? (Object.values(raw.activeMatch.participantUids) as string[])
          : [],
      }
    : null;

  return {
    ...raw,
    fillWithBots: Boolean(raw.fillWithBots),
    botDifficulty: raw.botDifficulty ?? 'strategic',
    members,
    activeMatch,
    lastMatchSummary: raw.lastMatchSummary ?? null,
    recordedMatches: raw.recordedMatches ?? {},
  };
}

export async function createPermanentGroup(
  groupName: string,
  member: MemberProfileInput,
  rules: GameRules,
  tableTheme: TableTheme,
  fillWithBots: boolean,
  botDifficulty: BotDifficulty
): Promise<{ code: string; group: PermanentGroupData }> {
  const db = requireDb();
  const uid = getLocalPlayerUid();
  const cleanName = groupName.trim() || 'Grupo K-UNO';

  let code = generateGroupCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await get(ref(db, `groups/${code}`));
    if (!existing.exists()) break;
    code = generateGroupCode();
  }

  const now = Date.now();
  const firstMember: GroupMember = {
    uid,
    name: member.name.trim() || 'Jogador',
    avatarId: member.avatarId,
    photoUrl: member.photoUrl ?? null,
    joinedAt: now,
    lastSeenAt: now,
    matches: 0,
    wins: 0,
    losses: 0,
    ready: false,
    readyAt: null,
  };

  const group: PermanentGroupData = {
    code,
    name: cleanName,
    createdAt: now,
    createdByUid: uid,
    rules,
    tableTheme,
    fillWithBots,
    botDifficulty,
    members: {
      [uid]: firstMember,
    },
    activeMatch: null,
    lastMatchSummary: null,
  };

  await set(ref(db, `groups/${code}`), stripUndefined(group));
  return { code, group };
}

export async function joinPermanentGroup(
  rawCode: string,
  member: MemberProfileInput
): Promise<{ code: string; group: PermanentGroupData }> {
  const db = requireDb();
  const code = rawCode.trim().toUpperCase();
  const uid = getLocalPlayerUid();

  const groupRef = ref(db, `groups/${code}`);
  const snap = await get(groupRef);

  if (!snap.exists()) {
    throw new Error('Grupo não encontrado. Confira o código permanente.');
  }

  const group = normalizeGroupData(snap.val() as PermanentGroupData);
  const existing = group.members[uid];
  const now = Date.now();

  if (existing) {
    // Atualiza nome/avatar/foto mantendo intacto o histórico de partidas, vitórias e derrotas
    const updates = {
      name: member.name.trim() || existing.name,
      avatarId: member.avatarId,
      photoUrl: member.photoUrl !== undefined ? member.photoUrl : existing.photoUrl ?? null,
      lastSeenAt: now,
    };
    await update(ref(db, `groups/${code}/members/${uid}`), stripUndefined(updates));
    group.members[uid] = { ...existing, ...updates };
  } else {
    const newMember: GroupMember = {
      uid,
      name: member.name.trim() || 'Jogador',
      avatarId: member.avatarId,
      photoUrl: member.photoUrl ?? null,
      joinedAt: now,
      lastSeenAt: now,
      matches: 0,
      wins: 0,
      losses: 0,
      ready: false,
      readyAt: null,
    };
    await set(ref(db, `groups/${code}/members/${uid}`), stripUndefined(newMember));
    group.members[uid] = newMember;
  }

  return { code, group };
}

export async function fetchGroupSummary(
  rawCode: string
): Promise<Pick<PermanentGroupData, 'code' | 'name' | 'members' | 'activeMatch'> | null> {
  if (!database) return null;
  const code = rawCode.trim().toUpperCase();
  try {
    const snap = await get(ref(database, `groups/${code}`));
    if (!snap.exists()) return null;
    const g = normalizeGroupData(snap.val() as PermanentGroupData);
    return {
      code: g.code,
      name: g.name,
      members: g.members,
      activeMatch: g.activeMatch,
    };
  } catch {
    return null;
  }
}

export function subscribeToGroup(
  code: string,
  onChange: (group: PermanentGroupData | null) => void
): () => void {
  if (!database || !code) return () => {};
  const db = database;
  const groupRef = ref(db, `groups/${code}`);
  const handler = (snap: DataSnapshot) => {
    if (!snap.exists()) {
      onChange(null);
      return;
    }
    onChange(normalizeGroupData(snap.val() as PermanentGroupData));
  };
  onValue(groupRef, handler);
  return () => off(groupRef, 'value', handler);
}

export async function setGroupMemberReady(
  code: string,
  uid: string,
  ready: boolean
): Promise<void> {
  if (!database || !code || !uid) return;
  const db = database;
  await update(ref(db, `groups/${code}/members/${uid}`), {
    ready,
    readyAt: ready ? Date.now() : null,
    lastSeenAt: Date.now(),
  });
}

export async function updateGroupSettings(
  code: string,
  settings: Partial<
    Pick<PermanentGroupData, 'rules' | 'tableTheme' | 'fillWithBots' | 'botDifficulty'>
  >
): Promise<void> {
  if (!database || !code) return;
  const db = database;
  await update(ref(db, `groups/${code}`), stripUndefined(settings));
}

export async function tryStartGroupCountdown(
  code: string,
  coordinatorUid: string,
  participantUids: string[]
): Promise<void> {
  if (!database || !code) return;
  const db = database;
  const matchRef = ref(db, `groups/${code}/activeMatch`);

  await runTransaction(matchRef, (current: GroupActiveMatch | null) => {
    const now = Date.now();
    // Se já há uma partida ativa recente, não sobrescreve
    if (current) {
      const isStaleCountdown =
        current.status === 'countdown' && now - current.countdownEndsAt > 15000;
      if (!isStaleCountdown) {
        return; // aborta transação
      }
    }

    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    return {
      matchId: `gm_${now}_${suffix}`,
      roomCode: `G_${code}_${suffix}`,
      coordinatorUid,
      status: 'countdown',
      countdownEndsAt: now + 3300,
      startedAt: null,
      participantUids,
    };
  });
}

export async function cancelGroupCountdown(code: string, matchId: string): Promise<void> {
  if (!database || !code) return;
  const db = database;
  const matchRef = ref(db, `groups/${code}/activeMatch`);

  await runTransaction(matchRef, (current: GroupActiveMatch | null) => {
    if (!current || current.matchId !== matchId || current.status !== 'countdown') {
      return;
    }
    return null;
  });
}

export async function markGroupMatchPlaying(
  code: string,
  matchId: string,
  participantUids: string[]
): Promise<void> {
  if (!database || !code) return;
  const db = database;
  const updates: Record<string, unknown> = {
    'activeMatch/status': 'playing',
    'activeMatch/startedAt': Date.now(),
    'activeMatch/participantUids': participantUids,
  };

  // Reseta o status "Pronto" de quem acabou de entrar na mesa
  participantUids.forEach((uid) => {
    updates[`members/${uid}/ready`] = false;
    updates[`members/${uid}/readyAt`] = null;
  });

  await update(ref(db, `groups/${code}`), updates);
}

export async function resetStaleGroupMatch(code: string): Promise<void> {
  if (!database || !code) return;
  const db = database;
  const snap = await get(ref(db, `groups/${code}`));
  if (!snap.exists()) return;
  const group = normalizeGroupData(snap.val() as PermanentGroupData);

  const updates: Record<string, unknown> = {
    activeMatch: null,
  };
  Object.keys(group.members).forEach((uid) => {
    updates[`members/${uid}/ready`] = false;
    updates[`members/${uid}/readyAt`] = null;
  });

  await update(ref(db, `groups/${code}`), updates);
}

/**
 * Registra o resultado de uma partida no ranking permanente do grupo (com proteção anti-duplicidade).
 */
export async function recordGroupMatchResult(
  code: string,
  matchId: string,
  humanParticipantUids: string[],
  winnerUid: string,
  winnerName: string
): Promise<void> {
  if (!database || !code || !matchId) return;
  const db = database;
  const groupRef = ref(db, `groups/${code}`);

  await runTransaction(groupRef, (current: PermanentGroupData | null) => {
    if (!current) return current;

    const recorded = current.recordedMatches ?? {};
    if (recorded[matchId]) {
      return; // já contabilizado
    }

    const members = current.members ?? {};
    humanParticipantUids.forEach((uid) => {
      const m = members[uid];
      if (!m) return;
      const won = uid === winnerUid;
      members[uid] = {
        ...m,
        matches: (m.matches ?? 0) + 1,
        wins: (m.wins ?? 0) + (won ? 1 : 0),
        losses: (m.losses ?? 0) + (won ? 0 : 1),
        ready: false,
        readyAt: null,
        lastSeenAt: Date.now(),
      };
    });

    return {
      ...current,
      members,
      activeMatch: null,
      recordedMatches: {
        ...recorded,
        [matchId]: true,
      },
      lastMatchSummary: {
        matchId,
        winnerUid,
        winnerName,
        finishedAt: Date.now(),
      },
    };
  });
}
