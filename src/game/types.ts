export type GameScreen = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type GameMode =
  | 'easy'
  | 'normal'
  | 'hard'
  | 'endless'
  | 'timeAttack'
  | 'survival';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type LanguageCode = 'en' | 'es' | 'fr' | 'de';

export type EnemyArchetype = 'scout' | 'raider' | 'dreadnought' | 'flanker' | 'boss' | 'missile';

export interface ModeConfig {
  id: GameMode;
  label: string;
  shortLabel: string;
  description: string;
  startingLives: number;
  baseSpeed: number;
  speedScale: number;
  baseSpawnInterval: number;
  minSpawnInterval: number;
  maxConcurrentBase: number;
  scoreMultiplier: number;
  wordTierStart: number;
  targetWaves: number | null; // null for endless
  timeLimitSec: number | null; // only for timeAttack
  allowStartLetterCollisions: boolean;
}

export interface EnemyEntity {
  id: number;
  word: string;
  typedIndex: number;
  archetype: EnemyArchetype;
  x: number; // normalized 0..1 of playfield width
  y: number; // normalized 0..1 of playfield height (0 = top, 1 = defense line)
  baseX: number;
  vx: number;
  vy: number;
  radius: number; // CSS px visual scale
  hp: number;
  maxHp: number;
  wavePhase: number;
  waveAmp: number;
  waveFreq: number;
  hitFlash: number;
  errorFlash: number;
  rotation: number;
  dangerWarned: boolean;
  spawnTime: number;
  isBoss: boolean;
  missileTimer: number;
  dying: boolean;
  deathTimer: number;
  deathDuration: number;
}

export interface LaserShot {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  life: number;
  maxLife: number;
  isEmp: boolean;
}

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  vy: number;
  scale: number;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface GameSettings {
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  mode: GameMode;
  language: LanguageCode;
  graphicsQuality: GraphicsQuality;
  vibration: boolean;
}

export interface HudSnapshot {
  screen: GameScreen;
  mode: GameMode;
  score: number;
  highScore: number;
  level: number;
  targetWaves: number | null;
  waveProgress: number; // 0..1
  lives: number;
  maxLives: number;
  accuracy: number; // 0..100 integer
  wpm: number; // integer
  combo: number;
  bestCombo: number;
  enemiesDestroyed: number;
  remainingTime: number | null; // seconds
  elapsedSec: number;
  empCharge: number; // 0..1
  empReady: boolean;
  lockedWord: string | null;
  lockedTyped: number;
  lastKeyError: boolean;
  warningActive: boolean;
  levelBanner: string | null;
  isNewBest: boolean;
  unlockedAchievements: string[];
  correctChars: number;
  totalKeystrokes: number;
  damageTaken: number;
}

export interface LeaderboardEntry {
  id: string;
  mode: GameMode;
  score: number;
  level: number;
  wpm: number;
  accuracy: number;
  enemiesDestroyed: number;
  dateIso: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export interface LifetimeStats {
  gamesPlayed: number;
  victories: number;
  totalWordsDestroyed: number;
  totalKeystrokes: number;
  totalCorrectChars: number;
  bestWpm: number;
  bestCombo: number;
  totalPlaySeconds: number;
}

export interface PersistentData {
  settings: GameSettings;
  highScores: Record<GameMode, number>;
  unlockedLevels: Record<GameMode, number>;
  leaderboard: LeaderboardEntry[];
  achievements: string[];
  stats: LifetimeStats;
}
