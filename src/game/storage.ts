import type { AchievementDef, GameMode, HudSnapshot, PersistentData } from './types';

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_kill',
    title: 'First Contact',
    description: 'Destroy your first enemy vessel.',
  },
  {
    id: 'combo_10',
    title: 'Steady Trigger',
    description: 'Reach a 10-word streak without missing.',
  },
  {
    id: 'combo_25',
    title: 'Unbroken Lock',
    description: 'Reach a 25-word streak without missing.',
  },
  {
    id: 'wpm_50',
    title: 'Rapid Vector',
    description: 'Hit 50 WPM or faster in a mission.',
  },
  {
    id: 'wpm_80',
    title: 'Hypervelocity',
    description: 'Hit 80 WPM or faster in a mission.',
  },
  {
    id: 'sharpshooter',
    title: 'Zero Waste',
    description: 'Finish a run with 96%+ accuracy (10+ ships destroyed).',
  },
  {
    id: 'wave_5',
    title: 'Carrier Breaker',
    description: 'Reach Wave 5 and face a Boss Carrier.',
  },
  {
    id: 'score_5000',
    title: 'Orbital Ace',
    description: 'Score 5,000 points or more in a single run.',
  },
  {
    id: 'victory_any',
    title: 'Sector Cleared',
    description: 'Complete all waves in Easy, Normal, or Hard mode.',
  },
];

const STORAGE_KEY = 'type_strike_save_v1';

export function createDefaultData(): PersistentData {
  return {
    settings: {
      musicVolume: 0.45,
      sfxVolume: 0.72,
      muted: false,
      mode: 'normal',
      language: 'en',
      graphicsQuality: 'high',
      vibration: true,
    },
    highScores: {
      easy: 0,
      normal: 0,
      hard: 0,
      endless: 0,
      timeAttack: 0,
      survival: 0,
    },
    unlockedLevels: {
      easy: 1,
      normal: 1,
      hard: 1,
      endless: 1,
      timeAttack: 1,
      survival: 1,
    },
    leaderboard: [],
    achievements: [],
    stats: {
      gamesPlayed: 0,
      victories: 0,
      totalWordsDestroyed: 0,
      totalKeystrokes: 0,
      totalCorrectChars: 0,
      bestWpm: 0,
      bestCombo: 0,
      totalPlaySeconds: 0,
    },
  };
}

export function loadPersistentData(): PersistentData {
  if (typeof window === 'undefined') return createDefaultData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultData();
    const parsed = JSON.parse(raw) as Partial<PersistentData>;
    const base = createDefaultData();
    return {
      settings: { ...base.settings, ...(parsed.settings || {}) },
      highScores: { ...base.highScores, ...(parsed.highScores || {}) },
      unlockedLevels: { ...base.unlockedLevels, ...(parsed.unlockedLevels || {}) },
      leaderboard: Array.isArray(parsed.leaderboard) ? parsed.leaderboard.slice(0, 15) : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      stats: { ...base.stats, ...(parsed.stats || {}) },
    };
  } catch {
    return createDefaultData();
  }
}

export function savePersistentData(data: PersistentData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode failures cleanly.
  }
}

export function evaluateAchievements(
  snapshot: HudSnapshot,
  existing: Set<string>,
  isVictory: boolean
): string[] {
  const newlyUnlocked: string[] = [];
  const check = (id: string, condition: boolean) => {
    if (condition && !existing.has(id)) {
      existing.add(id);
      newlyUnlocked.push(id);
    }
  };
  check('first_kill', snapshot.enemiesDestroyed >= 1);
  check('combo_10', snapshot.bestCombo >= 10);
  check('combo_25', snapshot.bestCombo >= 25);
  check('wpm_50', snapshot.wpm >= 50 && snapshot.enemiesDestroyed >= 5);
  check('wpm_80', snapshot.wpm >= 80 && snapshot.enemiesDestroyed >= 8);
  check('sharpshooter', snapshot.accuracy >= 96 && snapshot.enemiesDestroyed >= 10);
  check('wave_5', snapshot.level >= 5);
  check('score_5000', snapshot.score >= 5000);
  check('victory_any', isVictory);
  return newlyUnlocked;
}

export function recordRunResult(
  current: PersistentData,
  snapshot: HudSnapshot,
  isVictory: boolean
): { next: PersistentData; isNewBest: boolean; newAchievements: string[] } {
  const mode: GameMode = snapshot.mode;
  const prevBest = current.highScores[mode] || 0;
  const isNewBest = snapshot.score > prevBest;
  const achievedSet = new Set(current.achievements);
  const newAchievements = evaluateAchievements(snapshot, achievedSet, isVictory);

  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    mode,
    score: snapshot.score,
    level: snapshot.level,
    wpm: snapshot.wpm,
    accuracy: snapshot.accuracy,
    enemiesDestroyed: snapshot.enemiesDestroyed,
    dateIso: new Date().toISOString(),
  };

  const leaderboard = [...current.leaderboard, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, 15);

  const next: PersistentData = {
    ...current,
    highScores: {
      ...current.highScores,
      [mode]: isNewBest ? snapshot.score : prevBest,
    },
    unlockedLevels: {
      ...current.unlockedLevels,
      [mode]: Math.max(current.unlockedLevels[mode] || 1, snapshot.level),
    },
    leaderboard,
    achievements: Array.from(achievedSet),
    stats: {
      gamesPlayed: current.stats.gamesPlayed + 1,
      victories: current.stats.victories + (isVictory ? 1 : 0),
      totalWordsDestroyed: current.stats.totalWordsDestroyed + snapshot.enemiesDestroyed,
      totalKeystrokes: current.stats.totalKeystrokes + snapshot.totalKeystrokes,
      totalCorrectChars: current.stats.totalCorrectChars + snapshot.correctChars,
      bestWpm: Math.max(current.stats.bestWpm, snapshot.wpm),
      bestCombo: Math.max(current.stats.bestCombo, snapshot.bestCombo),
      totalPlaySeconds: Math.round(current.stats.totalPlaySeconds + snapshot.elapsedSec),
    },
  };

  savePersistentData(next);
  return { next, isNewBest, newAchievements };
}
