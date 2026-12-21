export type MultiplayerMode = 'duel_1v1' | 'team_2v2' | 'ffa_4' | 'practice_ai';

export type RoomVisibility = 'public' | 'private';

export type RoomStatus = 'waiting' | 'countdown' | 'playing' | 'finished';

export type TeamId = 'alpha' | 'bravo' | 'solo';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export interface PlayerIdentity {
  uid: string;
  username: string;
  avatarColor: string;
  avatarTag: string;
  isGuest: boolean;
}

export interface RoomPlayerState {
  uid: string;
  username: string;
  avatarColor: string;
  avatarTag: string;
  isGuest: boolean;
  isBot: boolean;
  isHost: boolean;
  ready: boolean;
  team: TeamId;
  connected: boolean;
  leftMatch: boolean;
  latencyMs: number;
  score: number;
  wpm: number;
  accuracy: number;
  combo: number;
  bestCombo: number;
  enemiesDestroyed: number;
  correctChars: number;
  totalKeystrokes: number;
  lives: number;
  maxLives: number;
  lastWord: string;
  lastLaserAt: number;
  eliminatedAt: number | null;
}

export interface RoomSummary {
  code: string;
  name: string;
  mode: MultiplayerMode;
  visibility: RoomVisibility;
  hasPassword: boolean;
  status: RoomStatus;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface MatchWordEnemy {
  id: number;
  word: string;
  archetype: 'scout' | 'raider' | 'flanker' | 'dreadnought';
  x: number; // 0.12..0.88 normalized
  spawnOffsetMs: number; // ms since matchStartAt
  descentMs: number; // how long to reach defense line
  basePoints: number;
}

export interface RoomSnapshot {
  code: string;
  name: string;
  mode: MultiplayerMode;
  visibility: RoomVisibility;
  hasPassword: boolean;
  status: RoomStatus;
  hostUid: string;
  maxPlayers: number;
  durationSec: number;
  countdownEndsAt: number | null;
  matchStartedAt: number | null;
  matchEndsAt: number | null;
  serverTime: number;
  botDifficulty: BotDifficulty;
  players: RoomPlayerState[];
  teamScores: { alpha: number; bravo: number };
  waveEnemies: MatchWordEnemy[];
  winnerUid: string | null;
  winnerTeam: TeamId | null;
  lastReceipt: MatchReceipt | null;
}

export interface MatchReceiptPlayer {
  uid: string;
  username: string;
  avatarColor: string;
  avatarTag: string;
  isGuest: boolean;
  isBot: boolean;
  team: TeamId;
  score: number;
  rank: number;
  wpm: number;
  accuracy: number;
  enemiesDestroyed: number;
  won: boolean;
}

export interface MatchReceipt {
  matchId: string;
  roomCode: string;
  mode: MultiplayerMode;
  durationSec: number;
  completedAt: string;
  winnerUid: string | null;
  winnerTeam: TeamId | null;
  players: MatchReceiptPlayer[];
  signature: string;
}

export interface FriendInvite {
  inviteId: string;
  fromUid: string;
  fromName: string;
  fromColor: string;
  roomCode: string;
  roomName: string;
  mode: MultiplayerMode;
  hasPassword: boolean;
  sentAt: number;
}

export interface OnlinePlayerInfo {
  uid: string;
  username: string;
  avatarColor: string;
  avatarTag: string;
  isGuest: boolean;
  status: 'online' | 'in_lobby' | 'in_match';
  roomCode: string | null;
}

export interface ServerLeaderboardRow {
  id: string;
  uid: string;
  username: string;
  avatarColor: string;
  mode: MultiplayerMode;
  score: number;
  wpm: number;
  accuracy: number;
  enemiesDestroyed: number;
  won: boolean;
  dateKey: string;
  weekKey: string;
  completedAt: string;
}

export const MULTIPLAYER_MODE_META: Record<
  MultiplayerMode,
  { label: string; shortLabel: string; maxPlayers: number; durationSec: number; description: string }
> = {
  duel_1v1: {
    label: '1 vs 1 Online Battle',
    shortLabel: '1v1 Battle',
    maxPlayers: 2,
    durationSec: 90,
    description: 'Head-to-head orbital duel. Highest score or last ship standing wins.',
  },
  team_2v2: {
    label: '2 vs 2 Team Battle',
    shortLabel: '2v2 Teams',
    maxPlayers: 4,
    durationSec: 110,
    description: 'Alpha vs Bravo squadron battle. Combined team score claims victory.',
  },
  ffa_4: {
    label: '4 Player Free-for-All',
    shortLabel: '4P FFA',
    maxPlayers: 4,
    durationSec: 90,
    description: 'Up to 4 pilots face identical waves. Top rank takes the sector.',
  },
  practice_ai: {
    label: 'Practice With AI',
    shortLabel: 'Practice AI',
    maxPlayers: 1,
    durationSec: 75,
    description: 'Solo warm-up against a server-controlled rival interceptor.',
  },
};

export function getDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getWeekKey(date = new Date()): string {
  const temp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}
