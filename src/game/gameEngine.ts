import { SoundEngine } from './audio';
import {
  calculateAccuracy,
  calculateWordScore,
  calculateWpm,
  checkEnemyBreach,
  chooseArchetype,
  chooseWordTier,
  computeMaxConcurrent,
  computeSpawnInterval,
  enemiesRequiredForWave,
  MODE_CONFIGS,
  resolveBackspace,
  resolveKeystroke,
  shouldSpawnBossOnWave,
} from './engineLogic';
import { GameRenderer, type ParticleSlot } from './renderer';
import type {
  EnemyArchetype,
  EnemyEntity,
  FloatingCallout,
  GameMode,
  GameScreen,
  GameSettings,
  HudSnapshot,
  LaserShot,
  ShockwaveRing,
} from './types';
import { pickUniqueWord } from './words';

const PARTICLE_POOL_SIZE = 260;
const EMP_COMBO_THRESHOLD = 10;

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunComplete: (snapshot: HudSnapshot, isVictory: boolean) => void;
}

export class TypeStrikeEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new GameRenderer();
  public sound = new SoundEngine();
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private lastTimestamp = 0;
  private simTime = 0;
  private hudEmitAccum = 0;

  private settings: GameSettings;
  private highScores: Record<GameMode, number>;

  private screen: GameScreen = 'title';
  private enemies: EnemyEntity[] = [];
  private lasers: LaserShot[] = [];
  private callouts: FloatingCallout[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  private nextId = 1;
  private lockedEnemyId: number | null = null;
  private score = 0;
  private level = 1;
  private waveDestroyed = 0;
  private waveGoal = 8;
  private bossSpawnedThisWave = false;
  private lives = 4;
  private maxLives = 4;
  private damageTaken = 0;
  private combo = 0;
  private bestCombo = 0;
  private empChargeCount = 0;
  private empReady = false;
  private enemiesDestroyed = 0;
  private correctChars = 0;
  private totalKeystrokes = 0;
  private elapsedSec = 0;
  private remainingTime: number | null = null;
  private spawnTimer = 0.6;
  private lastKeyError = false;
  private lastKeyErrorTimer = 0;
  private levelBanner: string | null = null;
  private levelBannerTimer = 0;

  // Feel & Juice
  private trauma = 0;
  private hitstop = 0;
  private screenFlash = 0;
  private screenFlashColor = '#FFFFFF';
  private warningPulse = 0;
  private turretAngle = -Math.PI / 2;
  private targetTurretAngle = -Math.PI / 2;
  private turretRecoil = 0;
  private muzzleFlash = 0;
  private pointerX = 0.5;
  private pointerY = 0.35;
  private endDelayTimer = 0;
  private pendingEndState: 'victory' | 'gameover' | null = null;
  private suspended = false;

  constructor(
    canvas: HTMLCanvasElement,
    settings: GameSettings,
    highScores: Record<GameMode, number>,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable.');
    this.ctx = context;
    this.settings = { ...settings };
    this.highScores = { ...highScores };
    this.callbacks = callbacks;

    this.sound.applySettings(settings);
    this.initParticlePool();
    this.setupResize();
    this.syncBodyState();
    this.emitHud(true);
    this.startLoop();
  }

  private initParticlePool(): void {
    this.particles = [];
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 1,
        color: '#F59E0B',
        drag: 0.96,
        kind: 'spark',
      });
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    kind: ParticleSlot['kind'] = 'spark',
    drag = 0.95
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    p.kind = kind;
    p.drag = drag;
  }

  private burstExplosion(x: number, y: number, color: string, weight: 'light' | 'heavy' | 'boss'): void {
    const qFactor = this.settings.graphicsQuality === 'low' ? 0.45 : this.settings.graphicsQuality === 'medium' ? 0.72 : 1;
    const count = Math.round((weight === 'boss' ? 48 : weight === 'heavy' ? 28 : 16) * qFactor);
    const maxSpeed = weight === 'boss' ? 380 : weight === 'heavy' ? 280 : 210;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * maxSpeed;
      const kind: ParticleSlot['kind'] = i % 5 === 0 ? 'smoke' : i % 3 === 0 ? 'shard' : 'spark';
      const pColor =
        i % 4 === 0 ? '#FFFFFF' : i % 3 === 0 ? '#FDE68A' : i % 2 === 0 ? color : '#F97316';
      this.spawnParticle(
        x,
        y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        kind === 'smoke' ? 8 + Math.random() * 8 : 2.5 + Math.random() * 3.8,
        kind === 'smoke' ? 0.55 + Math.random() * 0.35 : 0.28 + Math.random() * 0.35,
        pColor,
        kind,
        kind === 'smoke' ? 0.91 : 0.94
      );
    }

    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: weight === 'boss' ? 175 : weight === 'heavy' ? 95 : 52,
      color: weight === 'boss' ? '#FCD34D' : color,
      life: weight === 'boss' ? 0.52 : 0.32,
      maxLife: weight === 'boss' ? 0.52 : 0.32,
    });
  }

  private setupResize(): void {
    const updateSize = () => {
      const rect = this.canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect?.width || window.innerWidth));
      const h = Math.max(240, Math.floor(rect?.height || window.innerHeight));
      const maxDpr = this.settings.graphicsQuality === 'low' ? 1 : this.settings.graphicsQuality === 'medium' ? 1.5 : 2;
      const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(updateSize);
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', updateSize);
    this.cleanupResize = () => {
      window.removeEventListener('resize', updateSize);
      this.resizeObserver?.disconnect();
    };
  }

  private cleanupResize: () => void = () => {};

  public updateSettings(settings: GameSettings, highScores?: Record<GameMode, number>): void {
    const qualityChanged = settings.graphicsQuality !== this.settings.graphicsQuality;
    this.settings = { ...settings };
    if (highScores) {
      this.highScores = { ...highScores };
    }
    this.sound.applySettings(settings);
    if (qualityChanged) {
      const maxDpr = settings.graphicsQuality === 'low' ? 1 : settings.graphicsQuality === 'medium' ? 1.5 : 2;
      this.dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    this.emitHud(true);
  }

  public setPointerPosition(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    this.pointerY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
  }

  private syncBodyState(): void {
    if (typeof document === 'undefined') return;
    const mapped =
      this.screen === 'victory' || this.screen === 'gameover'
        ? 'gameover'
        : this.screen;
    document.body.dataset.state = mapped;
    document.body.dataset.screen = this.screen;
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.settings.vibration) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported vibration
      }
    }
  }

  public startGame(modeOverride?: GameMode): void {
    if (modeOverride) {
      this.settings.mode = modeOverride;
    }
    const cfg = MODE_CONFIGS[this.settings.mode];
    this.sound.unlock();
    this.sound.startMusic();
    this.sound.setIntensity(1);

    this.enemies = [];
    this.lasers = [];
    this.callouts = [];
    this.shockwaves = [];
    for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;

    this.lockedEnemyId = null;
    this.score = 0;
    this.level = 1;
    this.waveDestroyed = 0;
    this.waveGoal = enemiesRequiredForWave(1, cfg.id);
    this.bossSpawnedThisWave = false;
    this.lives = cfg.startingLives;
    this.maxLives = cfg.startingLives;
    this.damageTaken = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.empChargeCount = 0;
    this.empReady = false;
    this.enemiesDestroyed = 0;
    this.correctChars = 0;
    this.totalKeystrokes = 0;
    this.elapsedSec = 0;
    this.remainingTime = cfg.timeLimitSec;
    this.spawnTimer = 0.25;
    this.lastKeyError = false;
    this.lastKeyErrorTimer = 0;
    this.trauma = 0;
    this.hitstop = 0;
    this.screenFlash = 0;
    this.warningPulse = 0;
    this.endDelayTimer = 0;
    this.pendingEndState = null;
    this.turretAngle = -Math.PI / 2;
    this.targetTurretAngle = -Math.PI / 2;

    this.screen = 'playing';
    this.levelBanner = cfg.timeLimitSec ? '90-Second Blitz' : 'Wave 1';
    this.levelBannerTimer = 1.6;
    this.syncBodyState();

    // Immediately spawn 2 approachable opening ships so action starts at t=0.
    this.spawnEnemy('scout', 0.34, 0.06);
    this.spawnEnemy('scout', 0.66, -0.02);
    this.emitHud(true);
  }

  public pauseGame(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.sound.stopMusic();
    this.syncBodyState();
    this.emitHud(true);
  }

  public resumeGame(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.lastTimestamp = performance.now();
    this.sound.unlock();
    this.sound.startMusic();
    this.syncBodyState();
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.screen === 'playing') this.pauseGame();
    else if (this.screen === 'paused') this.resumeGame();
  }

  public returnToTitle(): void {
    this.screen = 'title';
    this.enemies = [];
    this.lasers = [];
    this.callouts = [];
    this.shockwaves = [];
    this.lockedEnemyId = null;
    this.pendingEndState = null;
    this.sound.stopMusic();
    this.syncBodyState();
    this.emitHud(true);
  }

  public getPlayerPosition(): { x: number; y: number } {
    return {
      x: this.width * 0.5,
      y: this.height * 0.915,
    };
  }

  private getDefenseLineY(): number {
    return 0.855;
  }

  private getActiveWordSet(): Set<string> {
    const set = new Set<string>();
    for (let i = 0; i < this.enemies.length; i++) {
      if (!this.enemies[i].dying) {
        set.add(this.enemies[i].word);
      }
    }
    return set;
  }

  private spawnEnemy(
    archetypeOverride?: EnemyArchetype,
    xOverride?: number,
    yOverride?: number
  ): EnemyEntity {
    const cfg = MODE_CONFIGS[this.settings.mode];
    const archetype = archetypeOverride || chooseArchetype(this.level, cfg.id);
    const tier = chooseWordTier(cfg, this.level, archetype);
    const word = pickUniqueWord(
      this.settings.language,
      tier,
      this.getActiveWordSet(),
      !cfg.allowStartLetterCollisions
    );

    const isBoss = archetype === 'boss';
    const margin = isBoss ? 0.25 : 0.12;
    let baseX = xOverride ?? margin + Math.random() * (1 - margin * 2);

    // Avoid spawning directly on top of another high enemy horizontally
    if (xOverride === undefined) {
      for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = margin + Math.random() * (1 - margin * 2);
        const crowded = this.enemies.some(
          (e) => !e.dying && e.y < 0.36 && Math.abs(e.x - candidate) < 0.19
        );
        if (!crowded) {
          baseX = candidate;
          break;
        }
      }
    }

    const levelSpeed = cfg.baseSpeed + (this.level - 1) * cfg.speedScale;
    const speedFactor =
      archetype === 'missile'
        ? 1.38
        : archetype === 'scout'
        ? 1.05
        : archetype === 'raider'
        ? 0.9
        : archetype === 'flanker'
        ? 0.96
        : archetype === 'dreadnought'
        ? 0.62
        : 0.3;

    const compact = this.width < 520;
    const radius =
      archetype === 'boss'
        ? compact
          ? 38
          : 48
        : archetype === 'dreadnought'
        ? compact
          ? 24
          : 29
        : archetype === 'flanker'
        ? compact
          ? 19
          : 22
        : archetype === 'raider'
        ? compact
          ? 19
          : 23
        : archetype === 'missile'
        ? 13
        : compact
        ? 17
        : 20;

    const maxHp = isBoss ? 3 : 1;

    const enemy: EnemyEntity = {
      id: this.nextId++,
      word,
      typedIndex: 0,
      archetype,
      x: baseX,
      y: yOverride ?? (isBoss ? -0.06 : -0.04),
      baseX,
      vx: archetype === 'flanker' ? (baseX < 0.5 ? 0.045 : -0.045) : 0,
      vy: levelSpeed * speedFactor,
      radius,
      hp: maxHp,
      maxHp,
      wavePhase: Math.random() * Math.PI * 2,
      waveAmp: archetype === 'raider' ? 0.045 : archetype === 'flanker' ? 0.025 : 0,
      waveFreq: archetype === 'raider' ? 1.55 : 1.05,
      hitFlash: 0,
      errorFlash: 0,
      rotation: 0,
      dangerWarned: false,
      spawnTime: this.simTime,
      isBoss,
      missileTimer: isBoss ? 3.8 : 0,
      dying: false,
      deathTimer: 0,
      deathDuration: isBoss ? 0.68 : archetype === 'dreadnought' ? 0.44 : 0.3,
    };

    this.enemies.push(enemy);
    return enemy;
  }

  public handleCharInput(rawChar: string): void {
    if (this.screen !== 'playing' || this.pendingEndState) return;
    this.sound.unlock();

    const result = resolveKeystroke(this.enemies, this.lockedEnemyId, rawChar);
    if (!result.matched && !result.isError) return;

    this.totalKeystrokes += 1;

    if (result.isError) {
      this.combo = 0;
      this.lastKeyError = true;
      this.lastKeyErrorTimer = 0.24;
      this.sound.playError();
      this.vibrate(20);
      if (this.lockedEnemyId !== null) {
        const locked = this.enemies.find((e) => e.id === this.lockedEnemyId);
        if (locked) locked.errorFlash = 1;
      }
      this.emitHud(true);
      return;
    }

    this.correctChars += 1;
    this.lastKeyError = false;
    this.sound.playKeyClick(this.combo);

    const targetId = result.completedEnemyId ?? result.lockedEnemyId;
    const target = targetId !== null ? this.enemies.find((e) => e.id === targetId) : undefined;
    if (!target) {
      this.lockedEnemyId = null;
      this.emitHud(true);
      return;
    }

    // Aim turret directly at target
    const player = this.getPlayerPosition();
    const tx = target.x * this.width;
    const ty = target.y * this.height;
    this.targetTurretAngle = Math.atan2(ty - player.y, tx - player.x);

    if (!result.completedEnemyId) {
      target.typedIndex += 1;
      this.lockedEnemyId = target.id;
      // Quick micro-tracer spark on each hit letter
      this.lasers.push({
        id: this.nextId++,
        fromX: player.x,
        fromY: player.y - 12,
        toX: tx,
        toY: ty,
        color: '#38BDF8',
        life: 0.08,
        maxLife: 0.08,
        isEmp: false,
      });
      this.turretRecoil = 0.45;
      this.muzzleFlash = 0.65;
      target.hitFlash = 0.05;
      this.spawnParticle(
        tx,
        ty + target.radius * 0.4,
        (Math.random() - 0.5) * 140,
        (Math.random() - 0.2) * 120,
        2.5,
        0.2,
        '#38BDF8',
        'spark'
      );
      this.emitHud(true);
      return;
    }

    // Word completed! Fire full strike laser.
    target.typedIndex = target.word.length;
    this.fireStrikeAtEnemy(target);
    this.emitHud(true);
  }

  private fireStrikeAtEnemy(target: EnemyEntity, fromEmp = false): void {
    const player = this.getPlayerPosition();
    const tx = target.x * this.width;
    const ty = target.y * this.height;
    this.targetTurretAngle = Math.atan2(ty - player.y, tx - player.x);
    this.turretAngle = this.targetTurretAngle;
    this.turretRecoil = 1.0;
    this.muzzleFlash = 1.0;

    const isHeavy = target.archetype === 'dreadnought' || target.isBoss;
    this.lasers.push({
      id: this.nextId++,
      fromX: player.x,
      fromY: player.y - 14,
      toX: tx,
      toY: ty,
      color: target.isBoss ? '#FCD34D' : isHeavy ? '#F97316' : '#F59E0B',
      life: isHeavy ? 0.22 : 0.16,
      maxLife: isHeavy ? 0.22 : 0.16,
      isEmp: false,
    });
    this.sound.playLaser(isHeavy);

    this.combo += 1;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;

    if (!this.empReady && !fromEmp) {
      this.empChargeCount = Math.min(EMP_COMBO_THRESHOLD, this.empChargeCount + 1);
      if (this.empChargeCount >= EMP_COMBO_THRESHOLD) {
        this.empReady = true;
        this.callouts.push({
          id: this.nextId++,
          x: player.x,
          y: player.y - 46,
          text: 'EMP READY [ENTER]',
          color: '#38BDF8',
          life: 1.5,
          maxLife: 1.5,
          vy: -26,
          scale: 1.15,
        });
      }
    }

    target.hp -= 1;
    target.hitFlash = 0.1;

    // Multi-HP Boss Carrier takes damage & gets a new word!
    if (target.hp > 0) {
      const cfg = MODE_CONFIGS[this.settings.mode];
      const nextWord = pickUniqueWord(
        this.settings.language,
        chooseWordTier(cfg, this.level, 'boss'),
        this.getActiveWordSet(),
        false
      );
      target.word = nextWord;
      target.typedIndex = 0;
      this.lockedEnemyId = null;
      this.trauma = Math.min(1, this.trauma + 0.38);
      this.hitstop = 0.04;
      this.burstExplosion(tx, ty, '#F59E0B', 'heavy');
      this.sound.playExplosion('heavy');
      this.vibrate([25, 25, 40]);

      const bonusPts = Math.round(200 * cfg.scoreMultiplier);
      this.score += bonusPts;
      this.callouts.push({
        id: this.nextId++,
        x: tx,
        y: ty - 28,
        text: `SHIELD HIT +${bonusPts}`,
        color: '#FCD34D',
        life: 0.95,
        maxLife: 0.95,
        vy: -38,
        scale: 1.25,
      });
      return;
    }

    // Destroyed!
    target.dying = true;
    target.deathTimer = 0;
    this.lockedEnemyId = null;

    const cfg = MODE_CONFIGS[this.settings.mode];
    const accuracy = calculateAccuracy(this.correctChars, this.totalKeystrokes);
    const pts = calculateWordScore(
      target.word.length,
      this.combo,
      accuracy,
      target.archetype,
      cfg.scoreMultiplier
    );
    this.score += pts;
    this.enemiesDestroyed += 1;
    if (target.archetype !== 'missile') {
      this.waveDestroyed += 1;
    }

    const weight = target.isBoss ? 'boss' : target.archetype === 'dreadnought' ? 'heavy' : 'light';
    const boomColor =
      target.archetype === 'flanker'
        ? '#10B981'
        : target.archetype === 'raider'
        ? '#38BDF8'
        : target.archetype === 'dreadnought' || target.archetype === 'missile'
        ? '#EF4444'
        : '#F59E0B';

    this.burstExplosion(tx, ty, boomColor, weight);
    this.sound.playExplosion(weight);
    this.trauma = Math.min(1, this.trauma + (weight === 'boss' ? 0.85 : weight === 'heavy' ? 0.5 : 0.24));
    if (weight !== 'light') {
      this.hitstop = weight === 'boss' ? 0.075 : 0.038;
      this.screenFlash = weight === 'boss' ? 0.35 : 0.14;
      this.screenFlashColor = weight === 'boss' ? '#FDE68A' : '#FFFFFF';
      this.vibrate(weight === 'boss' ? [50, 30, 70] : 30);
    } else {
      this.vibrate(12);
    }

    this.callouts.push({
      id: this.nextId++,
      x: tx,
      y: ty - 14,
      text: this.combo >= 5 ? `+${pts}  ${this.combo}×` : `+${pts}`,
      color: this.combo >= 10 ? '#FCD34D' : '#F8FAFC',
      life: 0.88,
      maxLife: 0.88,
      vy: -42,
      scale: weight === 'boss' ? 1.55 : weight === 'heavy' ? 1.25 : 1.0,
    });

    this.checkWaveAdvance();
  }

  public triggerEmp(): void {
    if (this.screen !== 'playing' || !this.empReady || this.pendingEndState) return;
    const living = this.enemies.filter((e) => !e.dying && e.hp > 0);
    if (living.length === 0) return;

    this.empReady = false;
    this.empChargeCount = 0;
    this.lockedEnemyId = null;

    const player = this.getPlayerPosition();
    this.sound.playEmp();
    this.trauma = Math.min(1, this.trauma + 0.72);
    this.screenFlash = 0.32;
    this.screenFlashColor = '#38BDF8';
    this.hitstop = 0.055;
    this.vibrate([40, 20, 60]);

    this.shockwaves.push({
      x: player.x,
      y: player.y,
      radius: 20,
      maxRadius: Math.max(this.width, this.height) * 0.95,
      color: '#38BDF8',
      life: 0.58,
      maxLife: 0.58,
    });

    // Clear up to 3 lowest enemies (or damage boss)
    const targets = [...living].sort((a, b) => b.y - a.y).slice(0, 3);
    for (const t of targets) {
      if (this.pendingEndState) break;
      this.lasers.push({
        id: this.nextId++,
        fromX: player.x,
        fromY: player.y - 12,
        toX: t.x * this.width,
        toY: t.y * this.height,
        color: '#38BDF8',
        life: 0.28,
        maxLife: 0.28,
        isEmp: true,
      });
      this.fireStrikeAtEnemy(t, true);
    }
    this.emitHud(true);
  }

  public handleBackspace(): void {
    if (this.screen !== 'playing' || this.pendingEndState) return;
    const res = resolveBackspace(this.enemies, this.lockedEnemyId);
    if (!res.changed) return;
    const target = this.enemies.find((e) => e.id === this.lockedEnemyId);
    if (target) {
      target.typedIndex = res.nextTypedIndex;
    }
    this.lockedEnemyId = res.lockedEnemyId;
    this.sound.playKeyClick(0);
    this.emitHud(true);
  }

  public handleEnter(): void {
    if (this.screen === 'playing') {
      if (this.empReady) {
        this.triggerEmp();
      } else if (this.lockedEnemyId !== null) {
        // Quick deselect if player wants to switch target
        const target = this.enemies.find((e) => e.id === this.lockedEnemyId);
        if (target) target.typedIndex = 0;
        this.lockedEnemyId = null;
        this.emitHud(true);
      }
    }
  }

  private checkWaveAdvance(): void {
    const cfg = MODE_CONFIGS[this.settings.mode];
    if (cfg.id === 'timeAttack') return;

    if (this.waveDestroyed < this.waveGoal) return;

    // Wait for boss to be destroyed before clearing a boss wave
    if (this.bossSpawnedThisWave && this.enemies.some((e) => e.isBoss && !e.dying)) {
      return;
    }

    if (cfg.targetWaves !== null && this.level >= cfg.targetWaves) {
      this.beginEndSequence('victory');
      return;
    }

    this.level += 1;
    this.waveDestroyed = 0;
    this.waveGoal = enemiesRequiredForWave(this.level, cfg.id);
    this.bossSpawnedThisWave = false;
    this.sound.playLevelUp();
    this.sound.setIntensity(Math.min(4, 1 + Math.floor(this.level / 3)));

    this.levelBanner = shouldSpawnBossOnWave(this.level, cfg.id)
      ? `Wave ${this.level} — Carrier Inbound`
      : `Wave ${this.level}`;
    this.levelBannerTimer = 2.1;

    // Restore 1 bonus shield point on boss clear if damaged
    if (this.level > 1 && (this.level - 1) % 5 === 0 && this.lives < this.maxLives) {
      this.lives += 1;
      const p = this.getPlayerPosition();
      this.callouts.push({
        id: this.nextId++,
        x: p.x,
        y: p.y - 54,
        text: 'HULL +1',
        color: '#34D399',
        life: 1.4,
        maxLife: 1.4,
        vy: -28,
        scale: 1.25,
      });
    }
  }

  private beginEndSequence(outcome: 'victory' | 'gameover'): void {
    if (this.pendingEndState) return;
    this.pendingEndState = outcome;
    this.endDelayTimer = outcome === 'victory' ? 0.45 : 0.62;
    this.lockedEnemyId = null;
    this.sound.stopMusic();
    if (outcome === 'victory') {
      this.sound.playVictory();
    } else {
      this.sound.playGameOver();
    }
  }

  private finalizeEndSequence(): void {
    const outcome = this.pendingEndState;
    if (!outcome) return;
    this.pendingEndState = null;
    this.screen = outcome;
    this.syncBodyState();
    const snap = this.buildHudSnapshot();
    this.callbacks.onRunComplete(snap, outcome === 'victory');
    this.emitHud(true);
  }

  public setSuspended(suspended: boolean): void {
    if (this.suspended === suspended) return;
    this.suspended = suspended;
    if (suspended) {
      if (this.rafId !== null) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else {
      this.startLoop();
    }
  }

  private startLoop(): void {
    if (this.rafId !== null || this.suspended) return;
    this.lastTimestamp = performance.now();
    const loop = (now: number) => {
      if (this.suspended) {
        this.rafId = null;
        return;
      }
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt);
      this.draw();
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  private update(dt: number): void {
    this.simTime += dt;

    // Decay visual feedback in real dt even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 2.1);
    this.screenFlash = Math.max(0, this.screenFlash - dt * 1.9);
    this.turretRecoil = Math.max(0, this.turretRecoil - dt * 5.2);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 8.5);
    if (this.lastKeyErrorTimer > 0) {
      this.lastKeyErrorTimer -= dt;
      if (this.lastKeyErrorTimer <= 0) this.lastKeyError = false;
    }
    if (this.levelBannerTimer > 0) {
      this.levelBannerTimer -= dt;
      if (this.levelBannerTimer <= 0) this.levelBanner = null;
    }

    // Smooth turret rotation
    let diff = this.targetTurretAngle - this.turretAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.turretAngle += diff * Math.min(1, dt * 16);

    if (this.screen === 'title') {
      const p = this.getPlayerPosition();
      const tx = this.pointerX * this.width;
      const ty = Math.min(this.height * 0.72, this.pointerY * this.height);
      this.targetTurretAngle = Math.atan2(ty - p.y, tx - p.x);
      return;
    }

    if (this.screen !== 'playing') {
      return;
    }

    // Particles and lasers continue animating during hitstop
    this.updateVisualEffects(dt);

    if (this.pendingEndState) {
      this.endDelayTimer -= dt;
      if (this.endDelayTimer <= 0) {
        this.finalizeEndSequence();
      }
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    this.elapsedSec += dt;

    const cfg = MODE_CONFIGS[this.settings.mode];
    if (this.remainingTime !== null) {
      this.remainingTime = Math.max(0, this.remainingTime - dt);
      if (this.remainingTime <= 0) {
        this.beginEndSequence('victory');
        return;
      }
    }

    // Spawner
    const maxConcurrent = computeMaxConcurrent(cfg, this.level);
    const livingCount = this.enemies.filter((e) => !e.dying).length;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && livingCount < maxConcurrent) {
      if (shouldSpawnBossOnWave(this.level, cfg.id) && !this.bossSpawnedThisWave) {
        this.spawnEnemy('boss', 0.5, -0.07);
        this.bossSpawnedThisWave = true;
        this.spawnTimer = 2.6;
      } else {
        this.spawnEnemy();
        this.spawnTimer = computeSpawnInterval(cfg, this.level) * (0.82 + Math.random() * 0.36);
      }
    }

    const defenseY = this.getDefenseLineY();
    let maxEnemyDanger = 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.errorFlash > 0) e.errorFlash = Math.max(0, e.errorFlash - dt * 4);

      if (e.dying) {
        e.deathTimer += dt;
        if (e.deathTimer >= e.deathDuration) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      e.y += e.vy * dt;

      if (e.archetype === 'raider') {
        e.x = Math.max(
          0.08,
          Math.min(0.92, e.baseX + Math.sin(this.simTime * e.waveFreq + e.wavePhase) * e.waveAmp)
        );
        e.rotation = Math.cos(this.simTime * e.waveFreq + e.wavePhase) * -0.18;
      } else if (e.archetype === 'flanker') {
        e.x += e.vx * dt;
        if (e.x < 0.1 || e.x > 0.9) e.vx *= -1;
        e.rotation = Math.max(-0.32, Math.min(0.32, -e.vx * 3.5));
      } else if (e.archetype === 'boss') {
        e.x = 0.5 + Math.sin(this.simTime * 0.65) * 0.22;
        e.rotation = Math.cos(this.simTime * 0.65) * -0.06;
        // Stop boss cruising midway and launch telegraphed missile words!
        if (e.y > 0.24) {
          e.y = 0.24;
          e.missileTimer -= dt;
          if (e.missileTimer <= 0 && this.enemies.filter((x) => !x.dying).length < maxConcurrent + 2) {
            e.missileTimer = 4.2;
            const offset = Math.random() < 0.5 ? -0.09 : 0.09;
            this.spawnEnemy('missile', Math.max(0.12, Math.min(0.88, e.x + offset)), e.y + 0.06);
            this.sound.playWarning();
          }
        }
      }

      const dangerRatio = (e.y - 0.58) / (defenseY - 0.58);
      if (dangerRatio > maxEnemyDanger) maxEnemyDanger = dangerRatio;

      if (e.y >= defenseY - 0.18 && !e.dangerWarned) {
        e.dangerWarned = true;
        this.sound.playWarning();
      }

      if (checkEnemyBreach(e, defenseY)) {
        this.handleBreach(e, i);
      }
    }

    const targetWarn = Math.max(0, Math.min(1, maxEnemyDanger));
    this.warningPulse =
      targetWarn > 0 ? targetWarn * (0.65 + 0.35 * Math.sin(this.simTime * 11)) : 0;

    // Gentle throttled HUD updates (~12Hz) so React never fights the 60Hz loop
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.085) {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }
  }

  private handleBreach(enemy: EnemyEntity, index: number): void {
    const bx = enemy.x * this.width;
    const by = this.getDefenseLineY() * this.height;
    this.burstExplosion(bx, by, '#EF4444', 'heavy');
    this.sound.playBreach();
    this.vibrate([80, 40, 80]);
    this.trauma = Math.min(1, this.trauma + 0.72);
    this.screenFlash = 0.36;
    this.screenFlashColor = '#EF4444';

    if (this.lockedEnemyId === enemy.id) {
      this.lockedEnemyId = null;
    }
    this.enemies.splice(index, 1);

    this.lives = Math.max(0, this.lives - 1);
    this.damageTaken += 1;
    this.combo = 0;
    this.empChargeCount = 0;
    this.empReady = false;

    this.callouts.push({
      id: this.nextId++,
      x: Math.max(60, Math.min(this.width - 60, bx)),
      y: by - 26,
      text: 'BREACH  -1 HULL',
      color: '#FCA5A5',
      life: 1.15,
      maxLife: 1.15,
      vy: -30,
      scale: 1.25,
    });

    if (this.lives <= 0) {
      this.beginEndSequence('gameover');
    }
    this.emitHud(true);
  }

  private updateVisualEffects(dt: number): void {
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      this.lasers[i].life -= dt;
      if (this.lasers[i].life <= 0) this.lasers.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.y += c.vy * dt;
      c.life -= dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const r = this.shockwaves[i];
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 8 + (r.maxRadius - 8) * (1 - Math.pow(1 - t, 3));
      if (r.life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }
  }

  private draw(): void {
    const shakeMag = this.trauma * this.trauma * 15;
    const shakeX = shakeMag * (Math.random() * 2 - 1);
    const shakeY = shakeMag * (Math.random() * 2 - 1);
    const player = this.getPlayerPosition();

    this.renderer.render(this.ctx, {
      width: this.width,
      height: this.height,
      time: this.simTime,
      screen: this.screen,
      quality: this.settings.graphicsQuality,
      shakeX,
      shakeY,
      screenFlash: this.screenFlash,
      screenFlashColor: this.screenFlashColor,
      warningPulse: this.warningPulse,
      defenseLineY: this.getDefenseLineY(),
      playerX: player.x,
      playerY: player.y,
      turretAngle: this.turretAngle,
      turretRecoil: this.turretRecoil,
      muzzleFlash: this.muzzleFlash,
      enemies: this.enemies,
      lockedEnemyId: this.lockedEnemyId,
      lasers: this.lasers,
      callouts: this.callouts,
      shockwaves: this.shockwaves,
      particles: this.particles,
      empReady: this.empReady,
      empCharge: this.empChargeCount / EMP_COMBO_THRESHOLD,
      lives: this.lives,
      maxLives: this.maxLives,
    });
  }

  private buildHudSnapshot(): HudSnapshot {
    const cfg = MODE_CONFIGS[this.settings.mode];
    const locked =
      this.lockedEnemyId !== null
        ? this.enemies.find((e) => e.id === this.lockedEnemyId && !e.dying)
        : undefined;
    const highScore = Math.max(this.highScores[this.settings.mode] || 0, this.score);

    return {
      screen: this.screen,
      mode: this.settings.mode,
      score: this.score,
      highScore,
      level: this.level,
      targetWaves: cfg.targetWaves,
      waveProgress:
        cfg.id === 'timeAttack'
          ? 1 - (this.remainingTime ?? 0) / (cfg.timeLimitSec || 90)
          : Math.min(1, this.waveDestroyed / Math.max(1, this.waveGoal)),
      lives: this.lives,
      maxLives: this.maxLives,
      accuracy: calculateAccuracy(this.correctChars, this.totalKeystrokes),
      wpm: calculateWpm(this.correctChars, this.elapsedSec),
      combo: this.combo,
      bestCombo: this.bestCombo,
      enemiesDestroyed: this.enemiesDestroyed,
      remainingTime: this.remainingTime,
      elapsedSec: this.elapsedSec,
      empCharge: this.empChargeCount / EMP_COMBO_THRESHOLD,
      empReady: this.empReady,
      lockedWord: locked ? locked.word : null,
      lockedTyped: locked ? locked.typedIndex : 0,
      lastKeyError: this.lastKeyError,
      warningActive: this.warningPulse > 0.15,
      levelBanner: this.levelBanner,
      isNewBest: false,
      unlockedAchievements: [],
      correctChars: this.correctChars,
      totalKeystrokes: this.totalKeystrokes,
      damageTaken: this.damageTaken,
    };
  }

  private emitHud(force: boolean): void {
    if (force) this.hudEmitAccum = 0;
    const snap = this.buildHudSnapshot();
    // Expose lightweight read-only state attributes for automated verification without debug UI
    this.canvas.dataset.enemies = String(this.enemies.filter((e) => !e.dying).length);
    this.canvas.dataset.score = String(snap.score);
    this.canvas.dataset.lives = String(snap.lives);
    this.canvas.dataset.level = String(snap.level);
    const activeTarget = this.enemies.find((e) => !e.dying && e.id === this.lockedEnemyId)
      ?? [...this.enemies].filter((e) => !e.dying).sort((a, b) => b.y - a.y)[0];
    this.canvas.dataset.activeWord = activeTarget ? activeTarget.word : '';
    this.callbacks.onHudUpdate(snap);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.cleanupResize();
    this.sound.dispose();
  }
}
