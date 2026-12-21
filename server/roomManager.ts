import crypto from 'node:crypto';
import type {
  BotDifficulty,
  MatchReceipt,
  MatchReceiptPlayer,
  MatchWordEnemy,
  MultiplayerMode,
  PlayerIdentity,
  RoomPlayerState,
  RoomSnapshot,
  RoomStatus,
  RoomSummary,
  RoomVisibility,
  ServerLeaderboardRow,
  TeamId,
} from '../shared/multiplayerTypes.ts';
import {
  getDateKey,
  getWeekKey,
  MULTIPLAYER_MODE_META,
} from '../shared/multiplayerTypes.ts';

const ROOM_WORDS_SHORT = [
  'arc', 'bay', 'beam', 'bolt', 'cell', 'core', 'dart', 'dash', 'dawn', 'deck',
  'dock', 'drift', 'drone', 'dust', 'echo', 'edge', 'emit', 'flare', 'flux', 'forge',
  'frost', 'fuel', 'gate', 'glow', 'grid', 'gyro', 'halo', 'hawk', 'heat', 'helm',
  'hull', 'ion', 'iron', 'jet', 'keel', 'laser', 'lift', 'link', 'lock', 'loop',
  'lunar', 'mars', 'mass', 'mesh', 'mist', 'moon', 'node', 'nova', 'orbit', 'oxide',
  'pack', 'path', 'peak', 'phase', 'pilot', 'ping', 'plume', 'pod', 'port', 'pulse',
  'rail', 'ram', 'rank', 'ray', 'relay', 'rift', 'ring', 'rise', 'rock', 'rover',
  'scan', 'shard', 'shell', 'shift', 'ship', 'shot', 'sky', 'solar', 'spark', 'spin',
  'star', 'steam', 'steel', 'storm', 'surge', 'swift', 'sync', 'tank', 'tide', 'titan',
  'torch', 'track', 'trail', 'turn', 'unit', 'vault', 'vent', 'void', 'volt', 'warp',
  'wave', 'wind', 'wing', 'wire', 'zero', 'zone', 'apex', 'axis', 'base', 'blast',
  'blink', 'boost', 'brake', 'brave', 'cable', 'cargo', 'chart', 'clear', 'comet', 'delta',
];

const ROOM_WORDS_MED = [
  'aegis', 'anchor', 'apollo', 'armor', 'array', 'ascent', 'aurora', 'beacon', 'binary',
  'blaster', 'breach', 'bridge', 'bunker', 'canopy', 'canyon', 'carbon', 'carrier', 'chrono',
  'cipher', 'citadel', 'cluster', 'cobalt', 'colony', 'combat', 'compass', 'conduit', 'corona',
  'cosmos', 'crater', 'cruiser', 'crystal', 'dagger', 'defend', 'deflect', 'deploy', 'dynamo',
  'eclipse', 'emitter', 'empire', 'energy', 'engine', 'escort', 'fission', 'flight', 'frigate',
  'fusion', 'galaxy', 'gamma', 'glacier', 'gravity', 'gunner', 'hangar', 'harbor', 'hazard',
  'helios', 'helium', 'horizon', 'hunter', 'ignite', 'impact', 'impulse', 'indigo', 'kepler',
  'kinetic', 'lancer', 'launch', 'legacy', 'magnet', 'matrix', 'meteor', 'mirror', 'module',
  'motion', 'nebula', 'neutron', 'nexus', 'nomad', 'nozzle', 'nuclear', 'octane', 'omega',
  'orbital', 'origin', 'oxygen', 'parsec', 'patrol', 'payload', 'photon', 'planet', 'plasma',
  'portal', 'prism', 'probe', 'proton', 'pulsar', 'quasar', 'quartz', 'radial', 'radius',
  'ranger', 'reactor', 'recon', 'reflex', 'rocket', 'rotor', 'runway', 'saturn', 'scanner',
  'sector', 'seeker', 'sensor', 'sentry', 'shadow', 'shield', 'shuttle', 'signal', 'sniper',
  'solstice', 'sphere', 'spiral', 'sprint', 'static', 'stealth', 'striker', 'summit', 'system',
  'tactic', 'target', 'tempest', 'tether', 'torque', 'tracer', 'transit', 'trident', 'turbine',
  'turret', 'uplink', 'vacuum', 'vanguard', 'vector', 'vessel', 'vertex', 'vortex', 'voyage',
  'warden', 'zenith',
];

const ROOM_WORDS_LONG = [
  'accelerator', 'afterburner', 'alignment', 'altitude', 'amplifier', 'anomaly', 'asteroid',
  'atmosphere', 'autopilot', 'barricade', 'battalion', 'broadside', 'capacitor', 'catapult',
  'centurion', 'collision', 'commander', 'composite', 'condenser', 'conquest', 'corridor',
  'countdown', 'crosshair', 'cryogenic', 'defender', 'deflector', 'destroyer', 'detection',
  'dimension', 'discharge', 'dominion', 'downlink', 'endurance', 'envelope', 'explosion',
  'firewall', 'frequency', 'frontier', 'generator', 'gyroscope', 'hardpoint', 'hyperdrive',
  'ignition', 'infinity', 'interceptor', 'interface', 'lightspeed', 'longitude', 'magnetic',
  'magnitude', 'mainframe', 'maneuver', 'meridian', 'meteorite', 'momentum', 'navigation',
  'observatory', 'obsidian', 'odyssey', 'outpost', 'overcharge', 'overdrive', 'parallax',
  'perimeter', 'planetary', 'polarity', 'precision', 'processor', 'projectile', 'propellant',
  'propulsion', 'protocol', 'quadrant', 'radiator', 'resonance', 'satellite', 'schematic',
  'sentinel', 'shockwave', 'simulator', 'starlight', 'starship', 'supernova', 'telemetry',
  'telescope', 'terminal', 'titanium', 'torpedo', 'trajectory', 'transmit', 'vanguard',
  'velocity', 'vigilant', 'warhead', 'waveform',
];

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const RECEIPT_SECRET = process.env.MATCH_RECEIPT_SECRET || crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const parts = stored.split(':');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    if (!salt || !expectedHex || !/^[0-9a-fA-F]+$/.test(expectedHex)) return false;
    const derived = crypto.scryptSync(password, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signMatchReceiptPayload(receipt: Omit<MatchReceipt, 'signature'>): string {
  const canonical = JSON.stringify({
    matchId: receipt.matchId,
    roomCode: receipt.roomCode,
    mode: receipt.mode,
    durationSec: receipt.durationSec,
    completedAt: receipt.completedAt,
    winnerUid: receipt.winnerUid,
    winnerTeam: receipt.winnerTeam,
    players: receipt.players.map((p) => ({
      uid: p.uid,
      team: p.team,
      score: p.score,
      rank: p.rank,
      wpm: p.wpm,
      accuracy: p.accuracy,
      enemiesDestroyed: p.enemiesDestroyed,
      won: p.won,
    })),
  });
  return crypto.createHmac('sha256', RECEIPT_SECRET).update(canonical).digest('hex');
}

export function verifyMatchReceipt(receipt: MatchReceipt): boolean {
  if (!receipt || typeof receipt.signature !== 'string') return false;
  const { signature, ...rest } = receipt;
  const expected = signMatchReceiptPayload(rest);
  const a = Buffer.from(signature, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface InternalRoom {
  code: string;
  name: string;
  mode: MultiplayerMode;
  visibility: RoomVisibility;
  passwordHash: string | null;
  status: RoomStatus;
  hostUid: string;
  maxPlayers: number;
  durationSec: number;
  createdAt: number;
  countdownEndsAt: number | null;
  matchStartedAt: number | null;
  matchEndsAt: number | null;
  botDifficulty: BotDifficulty;
  players: Map<string, RoomPlayerState>;
  completedWordIds: Map<string, Set<number>>; // per-player destroyed word IDs
  breachedWordIds: Map<string, Set<number>>;
  lastWordTime: Map<string, number>;
  waveEnemies: MatchWordEnemy[];
  winnerUid: string | null;
  winnerTeam: TeamId | null;
  lastReceipt: MatchReceipt | null;
  disconnectTimers: Map<string, number>;
  botNextActionAt: number;
  botWordCursor: number;
}

export function sanitizeUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 _\-]/g, '').trim().slice(0, 20);
  if (cleaned.length >= 2) return cleaned;
  return `Pilot-${Math.floor(100 + Math.random() * 899)}`;
}

export function sanitizeAvatarColor(raw?: string): string {
  if (raw && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  return '#F59E0B';
}

export function generateWaveEnemies(durationSec: number): MatchWordEnemy[] {
  const enemies: MatchWordEnemy[] = [];
  const totalMs = (durationSec + 8) * 1000;
  let offset = 400;
  let id = 1;
  let lastX = 0.5;
  const recentWords = new Set<string>();

  while (offset < totalMs) {
    const progress = offset / totalMs;
    const r = Math.random();
    const archetype: MatchWordEnemy['archetype'] =
      progress < 0.25
        ? r < 0.78 ? 'scout' : 'raider'
        : progress < 0.65
        ? r < 0.45 ? 'scout' : r < 0.78 ? 'raider' : r < 0.92 ? 'flanker' : 'dreadnought'
        : r < 0.28 ? 'scout' : r < 0.58 ? 'raider' : r < 0.8 ? 'flanker' : 'dreadnought';

    const pool =
      archetype === 'dreadnought'
        ? ROOM_WORDS_LONG
        : archetype === 'raider' || archetype === 'flanker'
        ? ROOM_WORDS_MED
        : ROOM_WORDS_SHORT;

    let word = pool[Math.floor(Math.random() * pool.length)];
    for (let tries = 0; tries < 8 && recentWords.has(word); tries++) {
      word = pool[Math.floor(Math.random() * pool.length)];
    }
    recentWords.add(word);
    if (recentWords.size > 24) {
      const first = recentWords.values().next().value;
      if (first) recentWords.delete(first);
    }

    let x = 0.14 + Math.random() * 0.72;
    for (let tries = 0; tries < 6 && Math.abs(x - lastX) < 0.18; tries++) {
      x = 0.14 + Math.random() * 0.72;
    }
    lastX = x;

    const baseDescent =
      archetype === 'dreadnought' ? 17500 : archetype === 'raider' ? 13200 : archetype === 'flanker' ? 12400 : 11200;
    const speedUp = 1 - progress * 0.28;
    const descentMs = Math.round(baseDescent * speedUp);

    const basePoints =
      word.length * 25 +
      (archetype === 'dreadnought' ? 120 : archetype === 'flanker' ? 60 : archetype === 'raider' ? 35 : 15);

    enemies.push({
      id: id++,
      word,
      archetype,
      x: Math.round(x * 1000) / 1000,
      spawnOffsetMs: Math.round(offset),
      descentMs,
      basePoints,
    });

    const interval = Math.max(780, Math.round((1950 - progress * 920) * (0.85 + Math.random() * 0.3)));
    offset += interval;
  }

  return enemies;
}

export class RoomManager {
  public rooms = new Map<string, InternalRoom>();
  public playerRoomMap = new Map<string, string>(); // uid -> roomCode
  public matchmakingQueues = new Map<'duel_1v1' | 'team_2v2' | 'ffa_4', PlayerIdentity[]>();
  public matchHistory: ServerLeaderboardRow[] = [];

  constructor() {
    this.matchmakingQueues.set('duel_1v1', []);
    this.matchmakingQueues.set('team_2v2', []);
    this.matchmakingQueues.set('ffa_4', []);
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 25; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private makePlayerState(
    identity: PlayerIdentity,
    isHost: boolean,
    team: TeamId,
    isBot = false
  ): RoomPlayerState {
    return {
      uid: identity.uid,
      username: identity.username,
      avatarColor: identity.avatarColor,
      avatarTag: identity.avatarTag,
      isGuest: identity.isGuest,
      isBot,
      isHost,
      ready: isHost || isBot,
      team,
      connected: true,
      leftMatch: false,
      latencyMs: isBot ? 0 : 25,
      score: 0,
      wpm: 0,
      accuracy: 100,
      combo: 0,
      bestCombo: 0,
      enemiesDestroyed: 0,
      correctChars: 0,
      totalKeystrokes: 0,
      lives: 4,
      maxLives: 4,
      lastWord: '',
      lastLaserAt: 0,
      eliminatedAt: null,
    };
  }

  private assignTeamForJoin(room: InternalRoom): TeamId {
    if (room.mode !== 'team_2v2') return 'solo';
    let alpha = 0;
    let bravo = 0;
    for (const p of room.players.values()) {
      if (p.team === 'alpha') alpha += 1;
      else if (p.team === 'bravo') bravo += 1;
    }
    return alpha <= bravo ? 'alpha' : 'bravo';
  }

  public createRoom(
    host: PlayerIdentity,
    options: {
      name?: string;
      mode: MultiplayerMode;
      visibility?: RoomVisibility;
      password?: string;
      botDifficulty?: BotDifficulty;
    }
  ): InternalRoom {
    // Leave any previous room cleanly
    this.leaveRoom(host.uid);

    const meta = MULTIPLAYER_MODE_META[options.mode];
    const code = this.generateUniqueCode();
    const trimmedName = (options.name || `${host.username}'s Sector`).trim().slice(0, 32);
    const visibility: RoomVisibility = options.mode === 'practice_ai' ? 'private' : options.visibility || 'public';
    const cleanPass = options.password && options.password.trim().length > 0 ? options.password.trim().slice(0, 32) : null;
    const botDifficulty: BotDifficulty = options.botDifficulty || 'normal';

    const room: InternalRoom = {
      code,
      name: trimmedName || `${meta.shortLabel} Room`,
      mode: options.mode,
      visibility,
      passwordHash: cleanPass ? hashPassword(cleanPass) : null,
      status: 'waiting',
      hostUid: host.uid,
      maxPlayers: meta.maxPlayers,
      durationSec: meta.durationSec,
      createdAt: Date.now(),
      countdownEndsAt: null,
      matchStartedAt: null,
      matchEndsAt: null,
      botDifficulty,
      players: new Map(),
      completedWordIds: new Map(),
      breachedWordIds: new Map(),
      lastWordTime: new Map(),
      waveEnemies: [],
      winnerUid: null,
      winnerTeam: null,
      lastReceipt: null,
      disconnectTimers: new Map(),
      botNextActionAt: 0,
      botWordCursor: 0,
    };

    const hostTeam: TeamId = options.mode === 'team_2v2' ? 'alpha' : 'solo';
    room.players.set(host.uid, this.makePlayerState(host, true, hostTeam, false));
    this.playerRoomMap.set(host.uid, code);

    // Practice With AI adds one real server-controlled AI rival interceptor
    if (options.mode === 'practice_ai') {
      const label = botDifficulty === 'hard' ? 'Valkyrie AI' : botDifficulty === 'easy' ? 'Scout AI' : 'Vanguard AI';
      const botIdentity: PlayerIdentity = {
        uid: `ai_rival_${code}`,
        username: label,
        avatarColor: '#38BDF8',
        avatarTag: 'AI',
        isGuest: true,
      };
      room.players.set(botIdentity.uid, this.makePlayerState(botIdentity, false, 'solo', true));
    }

    this.rooms.set(code, room);
    return room;
  }

  public joinRoom(
    player: PlayerIdentity,
    rawCode: string,
    password?: string
  ): { ok: true; room: InternalRoom } | { ok: false; error: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room code not found.' };

    // Already inside room (e.g. reconnect)
    const existing = room.players.get(player.uid);
    if (existing) {
      existing.connected = true;
      existing.leftMatch = false;
      existing.username = player.username;
      existing.avatarColor = player.avatarColor;
      existing.avatarTag = player.avatarTag;
      this.playerRoomMap.set(player.uid, code);
      return { ok: true, room };
    }

    if (room.status === 'playing' || room.status === 'countdown') {
      return { ok: false, error: 'Match has already started.' };
    }
    if (room.mode === 'practice_ai') {
      return { ok: false, error: 'Cannot join a solo Practice AI room.' };
    }
    if (room.passwordHash) {
      if (!password || !verifyPassword(password.trim(), room.passwordHash)) {
        return { ok: false, error: 'Incorrect room password.' };
      }
    }
    const humanCount = Array.from(room.players.values()).filter((p) => !p.isBot && !p.leftMatch).length;
    if (humanCount >= room.maxPlayers) {
      return { ok: false, error: 'Room is full.' };
    }

    this.leaveRoom(player.uid);
    const team = this.assignTeamForJoin(room);
    room.players.set(player.uid, this.makePlayerState(player, false, team, false));
    this.playerRoomMap.set(player.uid, code);
    return { ok: true, room };
  }

  public leaveRoom(uid: string): InternalRoom | null {
    this.cancelMatchmaking(uid);
    const code = this.playerRoomMap.get(uid);
    if (!code) return null;
    this.playerRoomMap.delete(uid);

    const room = this.rooms.get(code);
    if (!room) return null;
    const p = room.players.get(uid);
    if (!p) return null;

    const pendingTimer = room.disconnectTimers.get(uid);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      room.disconnectTimers.delete(uid);
    }

    if (room.status === 'waiting' || room.status === 'finished') {
      room.players.delete(uid);
    } else {
      p.connected = false;
      p.leftMatch = true;
    }

    const activeHumans = Array.from(room.players.values()).filter((x) => !x.isBot && !x.leftMatch);
    if (activeHumans.length === 0) {
      for (const t of room.disconnectTimers.values()) clearTimeout(t);
      room.disconnectTimers.clear();
      this.rooms.delete(code);
      return null;
    }

    // Host migration when host leaves
    if (room.hostUid === uid) {
      const nextHost = activeHumans.find((x) => x.connected) || activeHumans[0];
      room.hostUid = nextHost.uid;
      for (const pl of room.players.values()) {
        pl.isHost = pl.uid === nextHost.uid;
      }
      if (room.status === 'waiting') nextHost.ready = true;
    }

    // If match is active and only 1 living non-bot side remains (in PvP), conclude cleanly
    if (room.status === 'playing' && room.mode !== 'practice_ai') {
      const remaining = activeHumans.filter((x) => x.connected);
      if (remaining.length <= 1 && activeHumans.length <= 1) {
        this.finalizeMatch(room);
      }
    }

    return room;
  }

  public setPlayerReady(uid: string, ready: boolean): InternalRoom | null {
    const room = this.getRoomForPlayer(uid);
    if (!room || room.status !== 'waiting') return null;
    const p = room.players.get(uid);
    if (!p) return null;
    p.ready = ready;
    return room;
  }

  public setPlayerTeam(uid: string, team: TeamId): InternalRoom | null {
    const room = this.getRoomForPlayer(uid);
    if (!room || room.status !== 'waiting' || room.mode !== 'team_2v2') return null;
    const p = room.players.get(uid);
    if (!p || (team !== 'alpha' && team !== 'bravo')) return null;
    const countOnTarget = Array.from(room.players.values()).filter((x) => x.team === team && x.uid !== uid).length;
    if (countOnTarget >= 2) return room;
    p.team = team;
    return room;
  }

  public kickPlayer(hostUid: string, targetUid: string): InternalRoom | null {
    const room = this.getRoomForPlayer(hostUid);
    if (!room || room.hostUid !== hostUid || targetUid === hostUid) return null;
    if (room.status !== 'waiting') return null;
    this.leaveRoom(targetUid);
    return room;
  }

  public canStartMatch(room: InternalRoom): { ok: true } | { ok: false; reason: string } {
    if (room.status !== 'waiting' && room.status !== 'finished') {
      return { ok: false, reason: 'Match is already active.' };
    }
    const players = Array.from(room.players.values()).filter((p) => !p.leftMatch);
    if (room.mode !== 'practice_ai' && players.filter((p) => !p.isBot).length < 2) {
      return { ok: false, reason: 'Wait for at least 2 players to join.' };
    }
    const notReady = players.filter((p) => !p.isHost && !p.isBot && !p.ready);
    if (notReady.length > 0) {
      return { ok: false, reason: 'All players must be Ready.' };
    }
    return { ok: true };
  }

  public returnToLobby(room: InternalRoom): void {
    room.status = 'waiting';
    room.countdownEndsAt = null;
    room.matchStartedAt = null;
    room.matchEndsAt = null;
    room.winnerUid = null;
    room.winnerTeam = null;
    room.lastReceipt = null;
    room.waveEnemies = [];
    room.completedWordIds.clear();
    room.breachedWordIds.clear();
    room.lastWordTime.clear();
    room.botWordCursor = 0;

    for (const [uid, p] of room.players.entries()) {
      if (p.leftMatch && !p.isBot) {
        room.players.delete(uid);
        continue;
      }
      p.ready = p.isHost || p.isBot;
      p.score = 0;
      p.wpm = 0;
      p.accuracy = 100;
      p.combo = 0;
      p.bestCombo = 0;
      p.enemiesDestroyed = 0;
      p.correctChars = 0;
      p.totalKeystrokes = 0;
      p.lives = p.maxLives;
      p.lastWord = '';
      p.lastLaserAt = 0;
      p.eliminatedAt = null;
    }
  }

  public startCountdown(room: InternalRoom, now = Date.now()): void {
    room.status = 'countdown';
    room.countdownEndsAt = now + 3000;
    room.matchStartedAt = null;
    room.matchEndsAt = null;
    room.winnerUid = null;
    room.winnerTeam = null;
    room.lastReceipt = null;
    room.waveEnemies = generateWaveEnemies(room.durationSec);
    room.completedWordIds.clear();
    room.breachedWordIds.clear();
    room.lastWordTime.clear();
    room.botWordCursor = 0;

    for (const p of room.players.values()) {
      p.score = 0;
      p.wpm = 0;
      p.accuracy = 100;
      p.combo = 0;
      p.bestCombo = 0;
      p.enemiesDestroyed = 0;
      p.correctChars = 0;
      p.totalKeystrokes = 0;
      p.lives = p.maxLives;
      p.lastWord = '';
      p.lastLaserAt = 0;
      p.eliminatedAt = null;
      room.completedWordIds.set(p.uid, new Set());
      room.breachedWordIds.set(p.uid, new Set());
    }
  }

  public beginPlaying(room: InternalRoom, now = Date.now()): void {
    room.status = 'playing';
    room.matchStartedAt = now;
    room.matchEndsAt = now + room.durationSec * 1000;
    room.countdownEndsAt = null;
    if (room.mode === 'practice_ai') {
      const baseDelay = room.botDifficulty === 'hard' ? 1600 : room.botDifficulty === 'easy' ? 3200 : 2300;
      room.botNextActionAt = now + baseDelay;
    }
  }

  public recordKeystrokeError(uid: string): InternalRoom | null {
    const room = this.getRoomForPlayer(uid);
    if (!room || room.status !== 'playing') return null;
    const p = room.players.get(uid);
    if (!p || p.lives <= 0) return null;
    p.totalKeystrokes += 1;
    p.combo = 0;
    p.accuracy = p.totalKeystrokes > 0 ? Math.min(100, Math.round((p.correctChars / p.totalKeystrokes) * 100)) : 100;
    return room;
  }

  /**
   * Server-authoritative word completion validator.
   * Rejects duplicate word IDs, nonexistent words, dead players, and impossible typing speeds.
   */
  public submitWordCompletion(
    uid: string,
    enemyId: number,
    typedWord: string,
    now = Date.now()
  ): { ok: true; room: InternalRoom; pointsAwarded: number } | { ok: false; reason: string } {
    const room = this.getRoomForPlayer(uid);
    if (!room || room.status !== 'playing' || !room.matchStartedAt) {
      return { ok: false, reason: 'Match not active.' };
    }
    const p = room.players.get(uid);
    if (!p || p.lives <= 0 || p.leftMatch) {
      return { ok: false, reason: 'Player eliminated.' };
    }

    const enemy = room.waveEnemies.find((e) => e.id === enemyId);
    if (!enemy) {
      return { ok: false, reason: 'Unknown target.' };
    }
    if (enemy.word !== typedWord.trim().toLowerCase()) {
      return { ok: false, reason: 'Word mismatch.' };
    }

    const doneSet = room.completedWordIds.get(uid) || new Set<number>();
    if (doneSet.has(enemyId)) {
      return { ok: false, reason: 'Word already destroyed.' };
    }

    // Anti-cheat: verify enemy has already spawned and player didn't submit faster than humanly plausible
    const elapsedSinceSpawn = now - (room.matchStartedAt + enemy.spawnOffsetMs);
    if (elapsedSinceSpawn < -600) {
      return { ok: false, reason: 'Target not spawned yet.' };
    }

    const prevCompletion = room.lastWordTime.get(uid) || room.matchStartedAt;
    const deltaMs = now - prevCompletion;
    // Allow generous minimum ~42ms/char (~285 WPM absolute ceiling) to avoid blocking fast legit typists while stopping bots
    const minHumanMs = Math.max(120, enemy.word.length * 42);
    if (deltaMs < minHumanMs) {
      return { ok: false, reason: 'Submission rejected by rate check.' };
    }

    doneSet.add(enemyId);
    room.completedWordIds.set(uid, doneSet);
    room.lastWordTime.set(uid, now);

    p.combo += 1;
    if (p.combo > p.bestCombo) p.bestCombo = p.combo;
    p.enemiesDestroyed += 1;
    p.correctChars += enemy.word.length;
    p.totalKeystrokes += enemy.word.length;
    p.accuracy = p.totalKeystrokes > 0 ? Math.min(100, Math.round((p.correctChars / p.totalKeystrokes) * 100)) : 100;

    const elapsedSec = Math.max(1, (now - room.matchStartedAt) / 1000);
    p.wpm = Math.min(260, Math.round((p.correctChars / 5) / (elapsedSec / 60)));

    const comboMult = 1 + Math.min(p.combo, 30) * 0.06;
    const accMult = p.accuracy >= 98 ? 1.25 : p.accuracy >= 92 ? 1.12 : 1.0;
    const pointsAwarded = Math.round(enemy.basePoints * comboMult * accMult);
    p.score += pointsAwarded;
    p.lastWord = enemy.word;
    p.lastLaserAt = now;

    return { ok: true, room, pointsAwarded };
  }

  public recordBreach(uid: string, enemyId: number, now = Date.now()): InternalRoom | null {
    const room = this.getRoomForPlayer(uid);
    if (!room || room.status !== 'playing') return null;
    const p = room.players.get(uid);
    if (!p || p.lives <= 0) return null;

    const breached = room.breachedWordIds.get(uid) || new Set<number>();
    const done = room.completedWordIds.get(uid) || new Set<number>();
    if (breached.has(enemyId) || done.has(enemyId)) return null;
    breached.add(enemyId);
    room.breachedWordIds.set(uid, breached);

    p.lives = Math.max(0, p.lives - 1);
    p.combo = 0;
    if (p.lives === 0) {
      p.eliminatedAt = now;
    }

    // Check if match should end early (all players eliminated, all humans eliminated in Practice AI, or 1 survivor left in 1v1)
    const alive = Array.from(room.players.values()).filter((x) => !x.leftMatch && x.lives > 0);
    const aliveHumans = alive.filter((x) => !x.isBot);
    if (alive.length === 0 || (room.mode === 'practice_ai' && aliveHumans.length === 0)) {
      this.finalizeMatch(room, now);
    } else if (room.mode === 'duel_1v1' && alive.length === 1) {
      this.finalizeMatch(room, now);
    }

    return room;
  }

  public tickBotIfNeeded(room: InternalRoom, now = Date.now()): boolean {
    if (room.mode !== 'practice_ai' || room.status !== 'playing' || !room.matchStartedAt) return false;
    if (now < room.botNextActionAt) return false;

    const bot = Array.from(room.players.values()).find((p) => p.isBot && p.lives > 0);
    if (!bot) return false;

    const done = room.completedWordIds.get(bot.uid) || new Set<number>();
    const elapsed = now - room.matchStartedAt;
    const target = room.waveEnemies.find(
      (e) => !done.has(e.id) && e.spawnOffsetMs <= elapsed
    );

    if (!target) {
      room.botNextActionAt = now + 450;
      return false;
    }

    done.add(target.id);
    room.completedWordIds.set(bot.uid, done);

    const accRoll = Math.random();
    const missChance = room.botDifficulty === 'hard' ? 0.03 : room.botDifficulty === 'easy' ? 0.14 : 0.07;
    if (accRoll < missChance) {
      bot.totalKeystrokes += 1;
      bot.combo = 0;
    }
    bot.combo += 1;
    bot.bestCombo = Math.max(bot.bestCombo, bot.combo);
    bot.enemiesDestroyed += 1;
    bot.correctChars += target.word.length;
    bot.totalKeystrokes += target.word.length;
    bot.accuracy = Math.min(100, Math.round((bot.correctChars / bot.totalKeystrokes) * 100));
    const sec = Math.max(1, elapsed / 1000);
    bot.wpm = Math.min(200, Math.round((bot.correctChars / 5) / (sec / 60)));
    const pts = Math.round(target.basePoints * (1 + Math.min(bot.combo, 20) * 0.05));
    bot.score += pts;
    bot.lastWord = target.word;
    bot.lastLaserAt = now;

    // Realistic human-paced delay tuned to difficulty
    const targetCpm = room.botDifficulty === 'hard' ? 370 : room.botDifficulty === 'easy' ? 165 : 255;
    const wordMs = (target.word.length / (targetCpm / 60000)) * (0.88 + Math.random() * 0.28);
    room.botNextActionAt = now + Math.max(950, wordMs);
    return true;
  }

  public finalizeMatch(room: InternalRoom, now = Date.now()): MatchReceipt {
    room.status = 'finished';
    const list = Array.from(room.players.values());

    // Compute team scores for 2v2
    const teamScores = { alpha: 0, bravo: 0 };
    for (const p of list) {
      if (p.team === 'alpha') teamScores.alpha += p.score;
      if (p.team === 'bravo') teamScores.bravo += p.score;
    }

    const sorted = [...list].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.lives !== a.lives) return b.lives - a.lives;
      return b.accuracy - a.accuracy;
    });

    let winnerUid: string | null = sorted[0]?.uid || null;
    let winnerTeam: TeamId | null = null;
    if (room.mode === 'team_2v2') {
      winnerTeam = teamScores.alpha >= teamScores.bravo ? 'alpha' : 'bravo';
      winnerUid = sorted.find((p) => p.team === winnerTeam)?.uid || winnerUid;
    }

    room.winnerUid = winnerUid;
    room.winnerTeam = winnerTeam;

    const elapsedSec = room.matchStartedAt
      ? Math.max(1, Math.round((now - room.matchStartedAt) / 1000))
      : room.durationSec;

    const receiptPlayers: MatchReceiptPlayer[] = sorted.map((p, idx) => ({
      uid: p.uid,
      username: p.username,
      avatarColor: p.avatarColor,
      avatarTag: p.avatarTag,
      isGuest: p.isGuest,
      isBot: p.isBot,
      team: p.team,
      score: p.score,
      rank: idx + 1,
      wpm: p.wpm,
      accuracy: p.accuracy,
      enemiesDestroyed: p.enemiesDestroyed,
      won: room.mode === 'team_2v2' ? p.team === winnerTeam : idx === 0,
    }));

    const baseReceipt: Omit<MatchReceipt, 'signature'> = {
      matchId: `m_${crypto.randomBytes(6).toString('hex')}`,
      roomCode: room.code,
      mode: room.mode,
      durationSec: elapsedSec,
      completedAt: new Date(now).toISOString(),
      winnerUid,
      winnerTeam,
      players: receiptPlayers,
    };

    const receipt: MatchReceipt = {
      ...baseReceipt,
      signature: signMatchReceiptPayload(baseReceipt),
    };
    room.lastReceipt = receipt;

    // Record into server-side live leaderboard cache (non-bot scores > 0)
    const dateKey = getDateKey(new Date(now));
    const weekKey = getWeekKey(new Date(now));
    for (const rp of receiptPlayers) {
      if (rp.isBot || rp.score <= 0) continue;
      this.matchHistory.push({
        id: `${receipt.matchId}_${rp.uid}`,
        uid: rp.uid,
        username: rp.username,
        avatarColor: rp.avatarColor,
        mode: room.mode,
        score: rp.score,
        wpm: rp.wpm,
        accuracy: rp.accuracy,
        enemiesDestroyed: rp.enemiesDestroyed,
        won: rp.won,
        dateKey,
        weekKey,
        completedAt: receipt.completedAt,
      });
    }
    if (this.matchHistory.length > 250) {
      this.matchHistory.sort((a, b) => b.score - a.score);
      this.matchHistory.length = 250;
    }

    return receipt;
  }

  public enqueueMatchmaking(
    player: PlayerIdentity,
    mode: 'duel_1v1' | 'team_2v2' | 'ffa_4'
  ): InternalRoom | null {
    this.cancelMatchmaking(player.uid);
    const queue = this.matchmakingQueues.get(mode);
    if (!queue) return null;
    queue.push(player);

    const needed = mode === 'duel_1v1' ? 2 : mode === 'ffa_4' ? 2 : 4;
    if (queue.length >= needed) {
      const batch = queue.splice(0, mode === 'duel_1v1' ? 2 : Math.min(4, queue.length));
      const host = batch[0];
      const room = this.createRoom(host, {
        name: `${MULTIPLAYER_MODE_META[mode].shortLabel} Match`,
        mode,
        visibility: 'public',
      });
      for (let i = 1; i < batch.length; i++) {
        this.joinRoom(batch[i], room.code);
      }
      for (const p of room.players.values()) p.ready = true;
      this.startCountdown(room);
      return room;
    }
    return null;
  }

  public cancelMatchmaking(uid: string): void {
    for (const q of this.matchmakingQueues.values()) {
      const idx = q.findIndex((p) => p.uid === uid);
      if (idx !== -1) q.splice(idx, 1);
    }
  }

  public getRoomForPlayer(uid: string): InternalRoom | null {
    const code = this.playerRoomMap.get(uid);
    if (!code) return null;
    return this.rooms.get(code) || null;
  }

  public getPublicRoomSummaries(): RoomSummary[] {
    const out: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.visibility !== 'public') continue;
      if (room.status === 'finished') continue;
      const humans = Array.from(room.players.values()).filter((p) => !p.isBot && !p.leftMatch);
      if (humans.length === 0) continue;
      const host = room.players.get(room.hostUid);
      out.push({
        code: room.code,
        name: room.name,
        mode: room.mode,
        visibility: room.visibility,
        hasPassword: Boolean(room.passwordHash),
        status: room.status,
        hostName: host?.username || 'Pilot',
        playerCount: humans.length,
        maxPlayers: room.maxPlayers,
        createdAt: room.createdAt,
      });
    }
    return out.sort((a, b) => b.createdAt - a.createdAt);
  }

  public serializeRoom(room: InternalRoom, now = Date.now()): RoomSnapshot {
    const players = Array.from(room.players.values());
    const teamScores = { alpha: 0, bravo: 0 };
    for (const p of players) {
      if (p.team === 'alpha') teamScores.alpha += p.score;
      if (p.team === 'bravo') teamScores.bravo += p.score;
    }
    return {
      code: room.code,
      name: room.name,
      mode: room.mode,
      visibility: room.visibility,
      hasPassword: Boolean(room.passwordHash),
      status: room.status,
      hostUid: room.hostUid,
      maxPlayers: room.maxPlayers,
      durationSec: room.durationSec,
      countdownEndsAt: room.countdownEndsAt,
      matchStartedAt: room.matchStartedAt,
      matchEndsAt: room.matchEndsAt,
      serverTime: now,
      botDifficulty: room.botDifficulty,
      players,
      teamScores,
      waveEnemies: room.status === 'playing' || room.status === 'countdown' || room.status === 'finished' ? room.waveEnemies : [],
      winnerUid: room.winnerUid,
      winnerTeam: room.winnerTeam,
      lastReceipt: room.lastReceipt,
    };
  }
}
