import { AvatarConfig, GameRules, TableTheme } from './game';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface OnlineSeat {
  seatIndex: 0 | 1 | 2 | 3;
  uid: string | null;
  name: string;
  avatar: AvatarConfig;
  isHost: boolean;
  isBot: boolean;
  isReady: boolean;
  connected: boolean;
  lastPing: number;
}

export interface OnlineRoom {
  code: string; // Ex: "KPX92"
  hostUid: string;
  status: RoomStatus;
  createdAt: number;
  rules: GameRules;
  tableTheme: TableTheme;
  seats: Record<string, OnlineSeat>;
}
