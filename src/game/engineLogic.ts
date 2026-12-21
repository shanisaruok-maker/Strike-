import type { EnemyArchetype, EnemyEntity, GameMode, ModeConfig } from './types';

export const MODE_CONFIGS: Record<GameMode, ModeConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    shortLabel: 'Easy',
    description: 'Relaxed descent, short words, unique starting letters.',
    startingLives: 5,
    baseSpeed: 0.042,
    speedScale: 0.008,
    baseSpawnInterval: 2.3,
    minSpawnInterval: 1.05,
    maxConcurrentBase: 4,
    scoreMultiplier: 0.85,
    wordTierStart: 0,
    targetWaves: 10,
    timeLimitSec: null,
    allowStartLetterCollisions: false,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    shortLabel: 'Normal',
    description: 'Balanced arcade waves with boss carriers every 5 levels.',
    startingLives: 4,
    baseSpeed: 0.056,
    speedScale: 0.011,
    baseSpawnInterval: 1.9,
    minSpawnInterval: 0.82,
    maxConcurrentBase: 5,
    scoreMultiplier: 1.0,
    wordTierStart: 1,
    targetWaves: 15,
    timeLimitSec: null,
    allowStartLetterCollisions: true,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    shortLabel: 'Hard',
    description: 'Aggressive waves, faster raiders, longer tactical words.',
    startingLives: 3,
    baseSpeed: 0.072,
    speedScale: 0.014,
    baseSpawnInterval: 1.5,
    minSpawnInterval: 0.62,
    maxConcurrentBase: 6,
    scoreMultiplier: 1.4,
    wordTierStart: 2,
    targetWaves: 20,
    timeLimitSec: null,
    allowStartLetterCollisions: true,
  },
  endless: {
    id: 'endless',
    label: 'Endless',
    shortLabel: 'Endless',
    description: 'Infinite escalating sectors. Survive for the highest score.',
    startingLives: 4,
    baseSpeed: 0.055,
    speedScale: 0.012,
    baseSpawnInterval: 1.85,
    minSpawnInterval: 0.56,
    maxConcurrentBase: 5,
    scoreMultiplier: 1.15,
    wordTierStart: 1,
    targetWaves: null,
    timeLimitSec: null,
    allowStartLetterCollisions: true,
  },
  timeAttack: {
    id: 'timeAttack',
    label: 'Time Attack',
    shortLabel: 'Time Attack',
    description: '90 seconds on the clock. Destroy as many ships as possible.',
    startingLives: 5,
    baseSpeed: 0.07,
    speedScale: 0.009,
    baseSpawnInterval: 1.35,
    minSpawnInterval: 0.58,
    maxConcurrentBase: 7,
    scoreMultiplier: 1.25,
    wordTierStart: 1,
    targetWaves: null,
    timeLimitSec: 90,
    allowStartLetterCollisions: true,
  },
  survival: {
    id: 'survival',
    label: 'Survival',
    shortLabel: 'Survival',
    description: 'Single hull integrity. One breach ends the mission.',
    startingLives: 1,
    baseSpeed: 0.06,
    speedScale: 0.013,
    baseSpawnInterval: 1.75,
    minSpawnInterval: 0.62,
    maxConcurrentBase: 5,
    scoreMultiplier: 1.65,
    wordTierStart: 1,
    targetWaves: null,
    timeLimitSec: null,
    allowStartLetterCollisions: true,
  },
};

export const MODE_ORDER: GameMode[] = [
  'easy',
  'normal',
  'hard',
  'endless',
  'timeAttack',
  'survival',
];

export interface KeystrokeResult {
  matched: boolean;
  lockedEnemyId: number | null;
  completedEnemyId: number | null;
  unlockedTarget: boolean;
  isError: boolean;
  typedChar: string;
}

/**
 * Normalizes a keyboard input character into lowercase ASCII letter a-z if valid.
 */
export function normalizeTypingChar(key: string): string | null {
  if (key.length !== 1) return null;
  const lower = key.toLowerCase();
  if (/^[a-z0-9]$/.test(lower)) return lower;
  return null;
}

/**
 * Finds the best enemy to lock when no target is currently selected.
 * Always picks the active living enemy closest to the defense line (largest y),
 * guaranteeing only one enemy ever receives the typing input.
 */
export function selectTargetForChar(
  enemies: EnemyEntity[],
  char: string
): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.dying || e.hp <= 0 || e.word.length === 0) continue;
    if (e.word[0] !== char) continue;
    if (!best || e.y > best.y || (e.y === best.y && e.id < best.id)) {
      best = e;
    }
  }
  return best;
}

/**
 * Processes a single letter keystroke against the current enemy list and lock state.
 * Mutates nothing in place — returns the pure outcome so the engine can apply FX cleanly.
 */
export function resolveKeystroke(
  enemies: EnemyEntity[],
  lockedEnemyId: number | null,
  rawChar: string
): KeystrokeResult {
  const char = normalizeTypingChar(rawChar);
  if (!char) {
    return {
      matched: false,
      lockedEnemyId,
      completedEnemyId: null,
      unlockedTarget: false,
      isError: false,
      typedChar: rawChar,
    };
  }

  // If currently locked to an enemy, validate it still exists and is alive.
  let locked: EnemyEntity | null = null;
  if (lockedEnemyId !== null) {
    const found = enemies.find((e) => e.id === lockedEnemyId && !e.dying && e.hp > 0);
    if (found) {
      locked = found;
    }
  }

  if (locked) {
    const expected = locked.word[locked.typedIndex];
    if (expected === char) {
      const nextIndex = locked.typedIndex + 1;
      const completed = nextIndex >= locked.word.length;
      return {
        matched: true,
        lockedEnemyId: completed ? null : locked.id,
        completedEnemyId: completed ? locked.id : null,
        unlockedTarget: completed,
        isError: false,
        typedChar: char,
      };
    }
    return {
      matched: false,
      lockedEnemyId: locked.id,
      completedEnemyId: null,
      unlockedTarget: false,
      isError: true,
      typedChar: char,
    };
  }

  // No active lock: acquire closest matching enemy.
  const target = selectTargetForChar(enemies, char);
  if (!target) {
    return {
      matched: false,
      lockedEnemyId: null,
      completedEnemyId: null,
      unlockedTarget: false,
      isError: true,
      typedChar: char,
    };
  }

  const completed = target.word.length === 1;
  return {
    matched: true,
    lockedEnemyId: completed ? null : target.id,
    completedEnemyId: completed ? target.id : null,
    unlockedTarget: completed,
    isError: false,
    typedChar: char,
  };
}

/**
 * Pure backspace handler returning new typed index and lock state.
 */
export function resolveBackspace(
  enemies: EnemyEntity[],
  lockedEnemyId: number | null
): { lockedEnemyId: number | null; nextTypedIndex: number; changed: boolean } {
  if (lockedEnemyId === null) {
    return { lockedEnemyId: null, nextTypedIndex: 0, changed: false };
  }
  const locked = enemies.find((e) => e.id === lockedEnemyId && !e.dying && e.hp > 0);
  if (!locked || locked.typedIndex <= 0) {
    return { lockedEnemyId: null, nextTypedIndex: 0, changed: false };
  }
  const nextTypedIndex = locked.typedIndex - 1;
  return {
    lockedEnemyId: nextTypedIndex === 0 ? null : locked.id,
    nextTypedIndex,
    changed: true,
  };
}

export function calculateAccuracy(correctChars: number, totalKeystrokes: number): number {
  if (totalKeystrokes <= 0) return 100;
  const pct = (correctChars / totalKeystrokes) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

export function calculateWpm(correctChars: number, elapsedSeconds: number): number {
  if (elapsedSeconds < 0.8 || correctChars <= 0) return 0;
  const minutes = elapsedSeconds / 60;
  const words = correctChars / 5;
  return Math.max(0, Math.round(words / minutes));
}

export function calculateWordScore(
  wordLength: number,
  combo: number,
  accuracy: number,
  archetype: EnemyArchetype,
  modeMultiplier: number
): number {
  const archetypeBonus =
    archetype === 'boss'
      ? 450
      : archetype === 'dreadnought'
      ? 120
      : archetype === 'flanker'
      ? 60
      : archetype === 'raider'
      ? 35
      : archetype === 'missile'
      ? 25
      : 15;
  const base = wordLength * 25 + archetypeBonus;
  const comboFactor = 1 + Math.min(combo, 30) * 0.06;
  const accuracyBonus = accuracy >= 98 ? 1.25 : accuracy >= 92 ? 1.12 : accuracy >= 85 ? 1.0 : 0.9;
  return Math.round(base * comboFactor * accuracyBonus * modeMultiplier);
}

export function computeSpawnInterval(config: ModeConfig, level: number): number {
  const decay = Math.pow(0.91, Math.max(0, level - 1));
  return Math.max(config.minSpawnInterval, config.baseSpawnInterval * decay);
}

export function computeMaxConcurrent(config: ModeConfig, level: number): number {
  return Math.min(11, config.maxConcurrentBase + Math.floor((level - 1) / 2));
}

export function chooseWordTier(
  config: ModeConfig,
  level: number,
  archetype: EnemyArchetype
): 'short' | 'medium' | 'long' | 'elite' {
  if (archetype === 'missile') return 'short';
  if (archetype === 'boss') return level >= 10 ? 'elite' : 'long';
  if (archetype === 'dreadnought') return level >= 4 ? 'long' : 'medium';
  if (archetype === 'scout') {
    if (level >= 8 && config.wordTierStart >= 2) return 'medium';
    return 'short';
  }
  const intensity = config.wordTierStart + Math.floor((level - 1) / 3);
  if (intensity >= 5) return 'elite';
  if (intensity >= 3) return 'long';
  if (intensity >= 1) return 'medium';
  return 'short';
}

export function chooseArchetype(
  level: number,
  mode: GameMode,
  rng: () => number = Math.random
): EnemyArchetype {
  const r = rng();
  if (level <= 1) {
    return r < 0.8 ? 'scout' : 'raider';
  }
  if (level <= 3) {
    if (r < 0.55) return 'scout';
    if (r < 0.88) return 'raider';
    return mode === 'easy' ? 'raider' : 'flanker';
  }
  if (r < 0.36) return 'scout';
  if (r < 0.64) return 'raider';
  if (r < 0.83) return 'flanker';
  return 'dreadnought';
}

export function enemiesRequiredForWave(level: number, mode: GameMode): number {
  if (mode === 'timeAttack') return 9999;
  const base = mode === 'easy' ? 7 : mode === 'hard' ? 10 : 8;
  return base + Math.floor((level - 1) * 1.8);
}

export function shouldSpawnBossOnWave(level: number, mode: GameMode): boolean {
  if (mode === 'timeAttack') return false;
  return level > 0 && level % 5 === 0;
}

export function checkEnemyBreach(enemy: EnemyEntity, defenseLineY = 0.88): boolean {
  return !enemy.dying && enemy.hp > 0 && enemy.y >= defenseLineY;
}
