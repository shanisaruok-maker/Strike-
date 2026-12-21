import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAccuracy,
  calculateWordScore,
  calculateWpm,
  checkEnemyBreach,
  computeSpawnInterval,
  MODE_CONFIGS,
  resolveBackspace,
  resolveKeystroke,
  selectTargetForChar,
  shouldSpawnBossOnWave,
} from './engineLogic';
import type { EnemyEntity } from './types';

function makeEnemy(partial: Partial<EnemyEntity> & { id: number; word: string }): EnemyEntity {
  return {
    typedIndex: 0,
    archetype: 'scout',
    x: 0.5,
    y: 0.3,
    baseX: 0.5,
    vx: 0,
    vy: 0.05,
    radius: 22,
    hp: 1,
    maxHp: 1,
    wavePhase: 0,
    waveAmp: 0,
    waveFreq: 1,
    hitFlash: 0,
    errorFlash: 0,
    rotation: 0,
    dangerWarned: false,
    spawnTime: 0,
    isBoss: false,
    missileTimer: 0,
    dying: false,
    deathTimer: 0,
    deathDuration: 0.4,
    ...partial,
  };
}

test('selectTargetForChar chooses closest living enemy starting with char', () => {
  const enemies = [
    makeEnemy({ id: 1, word: 'orbit', y: 0.2 }),
    makeEnemy({ id: 2, word: 'oxide', y: 0.65 }),
    makeEnemy({ id: 3, word: 'omega', y: 0.8, dying: true }),
  ];
  const picked = selectTargetForChar(enemies, 'o');
  assert.equal(picked?.id, 2);
});

test('resolveKeystroke locks single target and prevents cross-target bleed', () => {
  const enemies = [
    makeEnemy({ id: 1, word: 'star', y: 0.3 }),
    makeEnemy({ id: 2, word: 'solar', y: 0.6 }),
  ];
  const first = resolveKeystroke(enemies, null, 's');
  assert.equal(first.matched, true);
  assert.equal(first.lockedEnemyId, 2);

  // Advance typedIndex on locked enemy only
  enemies[1].typedIndex = 1;
  // Typing 't' (matching enemy 1) should be an ERROR because enemy 2 ('solar') is locked!
  const second = resolveKeystroke(enemies, 2, 't');
  assert.equal(second.matched, false);
  assert.equal(second.isError, true);
  assert.equal(second.lockedEnemyId, 2);
});

test('resolveKeystroke completes word and clears lock', () => {
  const enemies = [makeEnemy({ id: 7, word: 'ion', typedIndex: 2, y: 0.5 })];
  const res = resolveKeystroke(enemies, 7, 'n');
  assert.equal(res.matched, true);
  assert.equal(res.completedEnemyId, 7);
  assert.equal(res.lockedEnemyId, null);
  assert.equal(res.unlockedTarget, true);
});

test('resolveBackspace decrements index and unlocks when reaching zero', () => {
  const enemies = [makeEnemy({ id: 3, word: 'bolt', typedIndex: 2 })];
  const step1 = resolveBackspace(enemies, 3);
  assert.equal(step1.changed, true);
  assert.equal(step1.nextTypedIndex, 1);
  assert.equal(step1.lockedEnemyId, 3);

  enemies[0].typedIndex = 1;
  const step2 = resolveBackspace(enemies, 3);
  assert.equal(step2.changed, true);
  assert.equal(step2.nextTypedIndex, 0);
  assert.equal(step2.lockedEnemyId, null);
});

test('accuracy and WPM calculations stay bounded and accurate', () => {
  assert.equal(calculateAccuracy(0, 0), 100);
  assert.equal(calculateAccuracy(9, 10), 90);
  assert.equal(calculateAccuracy(12, 10), 100);
  assert.equal(calculateWpm(0, 10), 0);
  // 50 chars = 10 words; in 15 sec (0.25 min) = 40 WPM
  assert.equal(calculateWpm(50, 15), 40);
});

test('word score rewards length, combo, archetype, and accuracy', () => {
  const base = calculateWordScore(4, 1, 88, 'scout', 1);
  const combo = calculateWordScore(4, 15, 99, 'scout', 1);
  const dread = calculateWordScore(8, 10, 95, 'dreadnought', 1.4);
  assert.ok(combo > base);
  assert.ok(dread > combo);
});

test('difficulty spawn interval monotonically decreases to floor', () => {
  const cfg = MODE_CONFIGS.normal;
  const s1 = computeSpawnInterval(cfg, 1);
  const s5 = computeSpawnInterval(cfg, 5);
  const s40 = computeSpawnInterval(cfg, 40);
  assert.ok(s5 < s1);
  assert.equal(s40, cfg.minSpawnInterval);
});

test('boss waves trigger every 5 levels except timeAttack', () => {
  assert.equal(shouldSpawnBossOnWave(5, 'normal'), true);
  assert.equal(shouldSpawnBossOnWave(10, 'endless'), true);
  assert.equal(shouldSpawnBossOnWave(4, 'normal'), false);
  assert.equal(shouldSpawnBossOnWave(5, 'timeAttack'), false);
});

test('checkEnemyBreach ignores dying enemies and detects defense line crossing', () => {
  assert.equal(checkEnemyBreach(makeEnemy({ id: 1, word: 'arc', y: 0.9, dying: true }), 0.88), false);
  assert.equal(checkEnemyBreach(makeEnemy({ id: 2, word: 'arc', y: 0.87 }), 0.88), false);
  assert.equal(checkEnemyBreach(makeEnemy({ id: 3, word: 'arc', y: 0.88 }), 0.88), true);
});
