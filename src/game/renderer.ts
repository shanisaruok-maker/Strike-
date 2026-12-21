import type {
  EnemyEntity,
  FloatingCallout,
  GameScreen,
  GraphicsQuality,
  LaserShot,
  ShockwaveRing,
} from './types';

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  drag: number;
  kind: 'spark' | 'shard' | 'smoke' | 'ring';
}

interface Star {
  x: number; // 0..1
  y: number; // 0..1
  layer: number; // 0, 1, 2
  size: number;
  alpha: number;
  twinklePhase: number;
  hue: string;
}

export interface RenderFrameState {
  width: number;
  height: number;
  time: number;
  screen: GameScreen;
  quality: GraphicsQuality;
  shakeX: number;
  shakeY: number;
  screenFlash: number;
  screenFlashColor: string;
  warningPulse: number;
  defenseLineY: number;
  playerX: number; // CSS px
  playerY: number; // CSS px
  turretAngle: number; // radians, -PI/2 is straight up
  turretRecoil: number;
  muzzleFlash: number;
  enemies: EnemyEntity[];
  lockedEnemyId: number | null;
  lasers: LaserShot[];
  callouts: FloatingCallout[];
  shockwaves: ShockwaveRing[];
  particles: ParticleSlot[];
  empReady: boolean;
  empCharge: number;
  lives: number;
  maxLives: number;
}

const STAR_PALETTE = ['#F8FAFC', '#E2E8F0', '#BAE6FD', '#FDE68A', '#CBD5E1'];

export class GameRenderer {
  private stars: Star[] = [];
  private bgCanvas: HTMLCanvasElement | null = null;
  private bgWidth = 0;
  private bgHeight = 0;
  private bgQuality: GraphicsQuality = 'high';

  constructor() {
    this.initStars(180);
  }

  private initStars(count: number): void {
    this.stars = [];
    for (let i = 0; i < count; i++) {
      const layer = i % 10 < 5 ? 0 : i % 10 < 8 ? 1 : 2;
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        layer,
        size: layer === 0 ? 1.0 : layer === 1 ? 1.55 : 2.3,
        alpha: layer === 0 ? 0.35 + Math.random() * 0.3 : layer === 1 ? 0.5 + Math.random() * 0.35 : 0.7 + Math.random() * 0.3,
        twinklePhase: Math.random() * Math.PI * 2,
        hue: STAR_PALETTE[Math.floor(Math.random() * STAR_PALETTE.length)],
      });
    }
  }

  private ensureBackgroundCache(width: number, height: number, quality: GraphicsQuality): void {
    if (
      this.bgCanvas &&
      this.bgWidth === width &&
      this.bgHeight === height &&
      this.bgQuality === quality
    ) {
      return;
    }
    this.bgWidth = width;
    this.bgHeight = height;
    this.bgQuality = quality;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.floor(width));
    c.height = Math.max(1, Math.floor(height));
    const ctx = c.getContext('2d');
    if (!ctx) return;

    // Deep obsidian orbital gradient
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#04070E');
    sky.addColorStop(0.55, '#09101E');
    sky.addColorStop(1, '#101B30');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Subtle atmospheric nebula washes (restrained 60-30-10 palette)
    const neb1 = ctx.createRadialGradient(
      width * 0.2,
      height * 0.25,
      10,
      width * 0.2,
      height * 0.25,
      Math.max(width, height) * 0.52
    );
    neb1.addColorStop(0, 'rgba(30, 64, 110, 0.24)');
    neb1.addColorStop(0.5, 'rgba(15, 34, 64, 0.12)');
    neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, width, height);

    const neb2 = ctx.createRadialGradient(
      width * 0.82,
      height * 0.68,
      10,
      width * 0.82,
      height * 0.68,
      Math.max(width, height) * 0.45
    );
    neb2.addColorStop(0, 'rgba(180, 95, 25, 0.12)');
    neb2.addColorStop(0.55, 'rgba(120, 50, 18, 0.05)');
    neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, width, height);

    if (quality !== 'low') {
      // Subtle horizon tactical grid lines (very faint for spatial depth)
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.04)';
      ctx.lineWidth = 1;
      const step = Math.max(70, Math.round(width / 14));
      for (let x = step; x < width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = step; y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Render planets into cached background for zero per-frame gradient cost
    this.drawPlanets(ctx, width, height, 0, quality);

    this.bgCanvas = c;
  }

  public render(ctx: CanvasRenderingContext2D, s: RenderFrameState): void {
    const { width, height, quality } = s;
    this.ensureBackgroundCache(width, height, quality);

    ctx.save();
    ctx.translate(s.shakeX, s.shakeY);

    // 1. Cached sky + nebula + planets backdrop
    if (this.bgCanvas) {
      ctx.drawImage(this.bgCanvas, 0, 0, width, height);
    } else {
      ctx.fillStyle = '#070B14';
      ctx.fillRect(-20, -20, width + 40, height + 40);
    }

    // 2. Animated multi-layer stars
    this.drawStars(ctx, width, height, s.time, quality, s.screen === 'playing' ? 1 : 0.45);

    // 3. Orbital defense perimeter arc
    this.drawDefenseLine(ctx, width, height, s.defenseLineY, s.warningPulse, s.lives, s.maxLives, s.time);

    // 5. Shockwave rings (under ships/lasers)
    for (let i = 0; i < s.shockwaves.length; i++) {
      const r = s.shockwaves[i];
      const t = 1 - r.life / r.maxLife;
      const alpha = Math.max(0, 1 - t) * 0.75;
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(1.5, (1 - t) * 7);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Locked target sight-line (subtle beam connecting player turret to active target)
    if (s.lockedEnemyId !== null && s.screen === 'playing') {
      const locked = s.enemies.find((e) => e.id === s.lockedEnemyId && !e.dying);
      if (locked) {
        const lx = locked.x * width;
        const ly = locked.y * height;
        ctx.save();
        ctx.setLineDash([7, 9]);
        ctx.lineDashOffset = -s.time * 65;
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.34)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s.playerX, s.playerY - 12);
        ctx.lineTo(lx, ly);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. Laser beams
    this.drawLasers(ctx, s.lasers, quality);

    // 8. Enemy ships (draw non-locked first, locked on top for guaranteed word clarity)
    const sorted = s.enemies;
    let lockedEnemy: EnemyEntity | null = null;
    for (let i = 0; i < sorted.length; i++) {
      const e = sorted[i];
      if (e.id === s.lockedEnemyId) {
        lockedEnemy = e;
        continue;
      }
      this.drawEnemyShip(ctx, e, width, height, false, s.time, quality);
    }
    if (lockedEnemy) {
      this.drawEnemyShip(ctx, lockedEnemy, width, height, true, s.time, quality);
    }

    // 9. Explosion particles (pooled ring buffer)
    this.drawParticles(ctx, s.particles, quality);

    // 10. Player orbital defense ship
    this.drawPlayerShip(ctx, s);

    // 11. Word plates drawn ABOVE ships and particles for unbeatable legibility
    for (let i = 0; i < sorted.length; i++) {
      const e = sorted[i];
      if (e.dying || e.id === s.lockedEnemyId) continue;
      this.drawWordPlate(ctx, e, width, height, false, s.time, quality);
    }
    if (lockedEnemy && !lockedEnemy.dying) {
      this.drawWordPlate(ctx, lockedEnemy, width, height, true, s.time, quality);
    }

    // 12. Floating score / wave callouts
    this.drawCallouts(ctx, s.callouts);

    // 13. Brief impact flash / danger vignette
    if (s.screenFlash > 0.01) {
      ctx.save();
      ctx.fillStyle = s.screenFlashColor;
      ctx.globalAlpha = Math.min(0.45, s.screenFlash);
      ctx.fillRect(-30, -30, width + 60, height + 60);
      ctx.restore();
    }

    if (s.warningPulse > 0.02) {
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${s.warningPulse * 0.45})`;
      ctx.lineWidth = 18;
      ctx.strokeRect(0, 0, width, height);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPlanets(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
    quality: GraphicsQuality
  ): void {
    const minDim = Math.min(width, height);
    // Distant terracotta ringed gas giant (upper right)
    const p1x = width * 0.84 + Math.sin(time * 0.06) * 14;
    const p1y = height * 0.22 + Math.cos(time * 0.05) * 8;
    const p1r = Math.max(44, minDim * 0.105);

    ctx.save();
    // Back ring half
    ctx.translate(p1x, p1y);
    ctx.rotate(-0.28);
    ctx.beginPath();
    ctx.ellipse(0, 0, p1r * 1.9, p1r * 0.42, 0, Math.PI, Math.PI * 2);
    ctx.strokeStyle = 'rgba(217, 169, 118, 0.28)';
    ctx.lineWidth = Math.max(5, p1r * 0.16);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, p1r * 1.55, p1r * 0.33, 0, Math.PI, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = Math.max(2, p1r * 0.06);
    ctx.stroke();
    ctx.restore();

    // Planet sphere
    ctx.save();
    const pGrad = ctx.createRadialGradient(
      p1x - p1r * 0.38,
      p1y - p1r * 0.32,
      p1r * 0.08,
      p1x,
      p1y,
      p1r
    );
    pGrad.addColorStop(0, '#D49A6A');
    pGrad.addColorStop(0.45, '#7C4D34');
    pGrad.addColorStop(0.85, '#1B2233');
    pGrad.addColorStop(1, '#090D16');
    ctx.beginPath();
    ctx.arc(p1x, p1y, p1r, 0, Math.PI * 2);
    ctx.fillStyle = pGrad;
    ctx.fill();

    // Atmospheric bands clipped inside sphere
    if (quality !== 'low') {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(245, 200, 150, 0.08)';
      ctx.fillRect(p1x - p1r, p1y - p1r * 0.28, p1r * 2, p1r * 0.14);
      ctx.fillStyle = 'rgba(10, 14, 24, 0.18)';
      ctx.fillRect(p1x - p1r, p1y + p1r * 0.08, p1r * 2, p1r * 0.18);
      ctx.restore();
    }

    // Subtle rim glow
    ctx.beginPath();
    ctx.arc(p1x, p1y, p1r + 1.5, Math.PI * 0.9, Math.PI * 1.78);
    ctx.strokeStyle = 'rgba(253, 214, 160, 0.26)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Front ring half
    ctx.save();
    ctx.translate(p1x, p1y);
    ctx.rotate(-0.28);
    ctx.beginPath();
    ctx.ellipse(0, 0, p1r * 1.9, p1r * 0.42, 0, 0, Math.PI);
    ctx.strokeStyle = 'rgba(217, 169, 118, 0.34)';
    ctx.lineWidth = Math.max(5, p1r * 0.16);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, p1r * 1.55, p1r * 0.33, 0, 0, Math.PI);
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.16)';
    ctx.lineWidth = Math.max(2, p1r * 0.06);
    ctx.stroke();
    ctx.restore();

    // Smaller icy slate moon (lower left)
    const p2x = width * 0.13 + Math.cos(time * 0.08) * 10;
    const p2y = height * 0.56 + Math.sin(time * 0.07) * 12;
    const p2r = Math.max(24, minDim * 0.052);
    const mGrad = ctx.createRadialGradient(
      p2x - p2r * 0.32,
      p2y - p2r * 0.32,
      p2r * 0.08,
      p2x,
      p2y,
      p2r
    );
    mGrad.addColorStop(0, '#94A3B8');
    mGrad.addColorStop(0.5, '#334155');
    mGrad.addColorStop(1, '#0A101D');
    ctx.beginPath();
    ctx.arc(p2x, p2y, p2r, 0, Math.PI * 2);
    ctx.fillStyle = mGrad;
    ctx.fill();
  }

  private drawStars(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
    quality: GraphicsQuality,
    speedFactor: number
  ): void {
    const stride = quality === 'low' ? 2 : quality === 'medium' ? 1 : 1;
    const maxCount = quality === 'medium' ? 120 : this.stars.length;
    for (let i = 0; i < maxCount; i += stride) {
      const st = this.stars[i];
      const layerSpeed = st.layer === 0 ? 0.012 : st.layer === 1 ? 0.028 : 0.055;
      const yNorm = (st.y + time * layerSpeed * speedFactor) % 1;
      const sx = st.x * width;
      const sy = yNorm * height;
      const twinkle = 0.72 + 0.28 * Math.sin(time * 2.1 + st.twinklePhase);
      ctx.globalAlpha = st.alpha * twinkle;
      ctx.fillStyle = st.hue;
      if (st.size <= 1.2) {
        ctx.fillRect(sx, sy, st.size, st.size);
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, st.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawDefenseLine(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    defenseLineY: number,
    warningPulse: number,
    lives: number,
    maxLives: number,
    time: number
  ): void {
    const y = defenseLineY * height;
    const ratio = maxLives > 0 ? lives / maxLives : 1;
    const lineColor =
      warningPulse > 0.1
        ? `rgba(239, 68, 68, ${0.42 + warningPulse * 0.45})`
        : ratio <= 0.34
        ? 'rgba(239, 68, 68, 0.32)'
        : 'rgba(56, 189, 248, 0.22)';

    ctx.save();
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 12]);
    ctx.lineDashOffset = time * 18;
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(width - 16, y);
    ctx.stroke();

    // Subtle shield arc fading out beneath defense line
    const grad = ctx.createLinearGradient(0, y, 0, y + 36);
    grad.addColorStop(0, warningPulse > 0.1 ? 'rgba(239, 68, 68, 0.14)' : 'rgba(56, 189, 248, 0.08)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, width, 36);
    ctx.restore();
  }

  private drawLasers(ctx: CanvasRenderingContext2D, lasers: LaserShot[], quality: GraphicsQuality): void {
    for (let i = 0; i < lasers.length; i++) {
      const l = lasers[i];
      const t = l.life / l.maxLife;
      ctx.save();
      ctx.lineCap = 'round';
      // Outer bloom pass
      if (quality !== 'low') {
        ctx.strokeStyle = l.color;
        ctx.globalAlpha = t * 0.4;
        ctx.lineWidth = (l.isEmp ? 24 : 12) * t + 2;
        ctx.beginPath();
        ctx.moveTo(l.fromX, l.fromY);
        ctx.lineTo(l.toX, l.toY);
        ctx.stroke();
      }
      // Mid beam
      ctx.strokeStyle = l.color;
      ctx.globalAlpha = t * 0.92;
      ctx.lineWidth = (l.isEmp ? 9 : 4.5) * t + 1;
      ctx.beginPath();
      ctx.moveTo(l.fromX, l.fromY);
      ctx.lineTo(l.toX, l.toY);
      ctx.stroke();

      // White hot core
      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = t;
      ctx.lineWidth = Math.max(1.2, (l.isEmp ? 3.5 : 1.8) * t);
      ctx.beginPath();
      ctx.moveTo(l.fromX, l.fromY);
      ctx.lineTo(l.toX, l.toY);
      ctx.stroke();

      // Impact flare
      const flareR = (l.isEmp ? 28 : 14) * t;
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = t * 0.85;
      ctx.beginPath();
      ctx.arc(l.toX, l.toY, flareR * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawEnemyShip(
    ctx: CanvasRenderingContext2D,
    e: EnemyEntity,
    width: number,
    height: number,
    isLocked: boolean,
    time: number,
    quality: GraphicsQuality
  ): void {
    const x = e.x * width;
    const y = e.y * height;
    const compact = width < 520;
    const topSafeY = compact ? 76 : 58;
    const entryFade = e.dying ? 1 : Math.max(0.15, Math.min(1, (y + e.radius - (topSafeY - 26)) / 42));
    const scale = e.dying ? Math.max(0.01, 1 - (e.deathTimer / e.deathDuration) * 0.35) : 1;
    const alpha = (e.dying ? Math.max(0, 1 - e.deathTimer / e.deathDuration) : 1) * entryFade;
    const r = e.radius;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.scale(scale, scale);

    // Locked reticle brackets
    if (isLocked && !e.dying) {
      const pulse = 1 + Math.sin(time * 9) * 0.06;
      const br = r * 1.48 * pulse;
      const corner = Math.max(7, br * 0.3);
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(-br, -br + corner); ctx.lineTo(-br, -br); ctx.lineTo(-br + corner, -br);
      // Top-right
      ctx.moveTo(br - corner, -br); ctx.lineTo(br, -br); ctx.lineTo(br, -br + corner);
      // Bottom-left
      ctx.moveTo(-br, br - corner); ctx.lineTo(-br, br); ctx.lineTo(-br + corner, br);
      // Bottom-right
      ctx.moveTo(br - corner, br); ctx.lineTo(br, br); ctx.lineTo(br, br - corner);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(e.rotation);

    const flash = e.hitFlash > 0;
    const thrusterFlicker = 0.78 + Math.sin(time * 42 + e.id * 3) * 0.22;

    if (e.archetype === 'missile') {
      // Warhead pod descending from boss
      ctx.fillStyle = '#EF4444';
      ctx.globalAlpha = alpha * 0.75;
      ctx.beginPath();
      ctx.moveTo(-4, -r * 0.7);
      ctx.lineTo(0, -r * 1.45 * thrusterFlicker);
      ctx.lineTo(4, -r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = alpha;

      ctx.fillStyle = flash ? '#FFFFFF' : '#CBD5E1';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.9);
      ctx.lineTo(r * 0.48, -r * 0.2);
      ctx.lineTo(r * 0.32, -r * 0.75);
      ctx.lineTo(-r * 0.32, -r * 0.75);
      ctx.lineTo(-r * 0.48, -r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(0, r * 0.15, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.archetype === 'scout') {
      // Swept dart interceptor with amber trim
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(-r * 0.26, -r * 0.6);
      ctx.lineTo(0, -r * 1.25 * thrusterFlicker);
      ctx.lineTo(r * 0.26, -r * 0.6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = flash ? '#FFFFFF' : '#CBD5E1';
      ctx.strokeStyle = '#0B1120';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.95);
      ctx.lineTo(r * 0.95, -r * 0.35);
      ctx.lineTo(r * 0.48, -r * 0.72);
      ctx.lineTo(0, -r * 0.42);
      ctx.lineTo(-r * 0.48, -r * 0.72);
      ctx.lineTo(-r * 0.95, -r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash ? '#FFFFFF' : '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.45);
      ctx.lineTo(r * 0.25, -r * 0.18);
      ctx.lineTo(0, -r * 0.36);
      ctx.lineTo(-r * 0.25, -r * 0.18);
      ctx.closePath();
      ctx.fill();
    } else if (e.archetype === 'raider') {
      // Wide chevron corvette with sky-blue nacelles
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(side * r * 0.56, -r * 0.45);
        ctx.lineTo(side * r * 0.72, -r * 1.1 * thrusterFlicker);
        ctx.lineTo(side * r * 0.88, -r * 0.45);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = flash ? '#FFFFFF' : '#94A3B8';
      ctx.strokeStyle = '#0B1120';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.85);
      ctx.lineTo(r * 0.42, r * 0.18);
      ctx.lineTo(r * 1.15, -r * 0.12);
      ctx.lineTo(r * 0.96, -r * 0.62);
      ctx.lineTo(r * 0.36, -r * 0.45);
      ctx.lineTo(0, -r * 0.72);
      ctx.lineTo(-r * 0.36, -r * 0.45);
      ctx.lineTo(-r * 0.96, -r * 0.62);
      ctx.lineTo(-r * 1.15, -r * 0.12);
      ctx.lineTo(-r * 0.42, r * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash ? '#FFFFFF' : '#38BDF8';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.22, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.archetype === 'flanker') {
      // Emerald stealth delta wing
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, -r * 0.62);
      ctx.lineTo(0, -r * 1.2 * thrusterFlicker);
      ctx.lineTo(r * 0.22, -r * 0.62);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = flash ? '#FFFFFF' : '#1E293B';
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.98);
      ctx.lineTo(r * 0.88, -r * 0.12);
      ctx.lineTo(r * 1.05, -r * 0.75);
      ctx.lineTo(r * 0.34, -r * 0.48);
      ctx.lineTo(0, -r * 0.8);
      ctx.lineTo(-r * 0.34, -r * 0.48);
      ctx.lineTo(-r * 1.05, -r * 0.75);
      ctx.lineTo(-r * 0.88, -r * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash ? '#FFFFFF' : '#34D399';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.56);
      ctx.lineTo(r * 0.18, 0);
      ctx.lineTo(0, -r * 0.28);
      ctx.lineTo(-r * 0.18, 0);
      ctx.closePath();
      ctx.fill();
    } else if (e.archetype === 'dreadnought') {
      // Heavy armored gunship with crimson engines
      for (const side of [-0.55, 0, 0.55]) {
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.moveTo(side * r - r * 0.14, -r * 0.65);
        ctx.lineTo(side * r, -r * 1.28 * thrusterFlicker);
        ctx.lineTo(side * r + r * 0.14, -r * 0.65);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = flash ? '#FFFFFF' : '#475569';
      ctx.strokeStyle = '#0B1120';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, r * 0.82);
      ctx.lineTo(r * 0.45, r * 0.82);
      ctx.lineTo(r * 1.12, r * 0.2);
      ctx.lineTo(r * 1.05, -r * 0.55);
      ctx.lineTo(r * 0.62, -r * 0.8);
      ctx.lineTo(-r * 0.62, -r * 0.8);
      ctx.lineTo(-r * 1.05, -r * 0.55);
      ctx.lineTo(-r * 1.12, r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Armor deck plates
      ctx.fillStyle = flash ? '#FFFFFF' : '#94A3B8';
      ctx.fillRect(-r * 0.56, -r * 0.35, r * 1.12, r * 0.68);
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-r * 0.56, -r * 0.35, r * 1.12, r * 0.68);
    } else if (e.archetype === 'boss') {
      // Massive orbital Carrier Boss
      for (const side of [-0.72, -0.32, 0.32, 0.72]) {
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.moveTo(side * r - r * 0.14, -r * 0.62);
        ctx.lineTo(side * r, -r * 1.32 * thrusterFlicker);
        ctx.lineTo(side * r + r * 0.14, -r * 0.62);
        ctx.closePath();
        ctx.fill();
      }

      if (quality !== 'low') {
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([14, 10]);
        ctx.lineDashOffset = time * 35;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = flash ? '#FFFFFF' : '#334155';
      ctx.strokeStyle = '#0B1120';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.92);
      ctx.lineTo(r * 0.58, r * 0.65);
      ctx.lineTo(r * 1.26, r * 0.15);
      ctx.lineTo(r * 1.18, -r * 0.52);
      ctx.lineTo(r * 0.75, -r * 0.78);
      ctx.lineTo(-r * 0.75, -r * 0.78);
      ctx.lineTo(-r * 1.18, -r * 0.52);
      ctx.lineTo(-r * 1.26, r * 0.15);
      ctx.lineTo(-r * 0.58, r * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Hull ridge detail
      ctx.fillStyle = flash ? '#FFFFFF' : '#64748B';
      ctx.fillRect(-r * 0.85, -r * 0.25, r * 1.7, r * 0.45);
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Boss HP bar above ship
    if (e.isBoss && !e.dying && e.maxHp > 1) {
      const bw = r * 2.2;
      const bh = 6;
      const bx = x - bw / 2;
      const by = y - r - 18;
      ctx.save();
      ctx.fillStyle = 'rgba(7, 11, 20, 0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
      ctx.restore();
    }
  }

  private drawWordPlate(
    ctx: CanvasRenderingContext2D,
    e: EnemyEntity,
    width: number,
    height: number,
    isLocked: boolean,
    time: number,
    quality: GraphicsQuality
  ): void {
    const xRaw = e.x * width;
    const errorShake = e.errorFlash > 0 ? Math.sin(time * 75) * 6 * e.errorFlash : 0;
    const shipY = e.y * height;
    const y = shipY + e.radius + 17;
    const compact = width < 520;
    const topSafeY = compact ? 74 : 68;
    // Fade in word plate once it clears the top HUD bar so text never overlaps Wave/Score labels
    if (y < topSafeY - 12 && !isLocked) return;
    const entryAlpha = isLocked ? 1 : Math.max(0, Math.min(1, (y - (topSafeY - 12)) / 24));
    const fontSize = e.isBoss ? (compact ? 16 : 19) : compact ? 13.5 : 15.5;
    const fontStr = `700 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;

    ctx.save();
    ctx.globalAlpha = entryAlpha;
    ctx.font = fontStr;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const wordText = e.word;
    const metrics = ctx.measureText(wordText);
    const padX = isLocked ? 11 : 9;
    const plateH = fontSize + 10;
    const plateW = metrics.width + padX * 2;
    // Clamp horizontally inside viewport so words never clip off screen edges
    const clampedX = Math.max(plateW / 2 + 8, Math.min(width - plateW / 2 - 8, xRaw)) + errorShake;
    const px = clampedX - plateW / 2;
    const py = y - plateH / 2;

    // Rounded plate background
    ctx.beginPath();
    ctx.roundRect(px, py, plateW, plateH, 6);
    if (e.errorFlash > 0.1) {
      ctx.fillStyle = 'rgba(127, 29, 29, 0.94)';
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2;
    } else if (isLocked) {
      if (quality !== 'low') {
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
    } else {
      ctx.fillStyle = 'rgba(9, 14, 26, 0.9)';
      ctx.strokeStyle = e.isBoss
        ? 'rgba(245, 158, 11, 0.55)'
        : e.archetype === 'missile'
        ? 'rgba(239, 68, 68, 0.6)'
        : 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1.25;
    }
    ctx.fill();
    ctx.stroke();

    // Render letter segments
    let cursorX = px + padX;
    const typedPart = wordText.slice(0, e.typedIndex);
    const nextChar = wordText.slice(e.typedIndex, e.typedIndex + 1);
    const restPart = wordText.slice(e.typedIndex + 1);

    if (typedPart.length > 0) {
      ctx.fillStyle = '#34D399';
      ctx.fillText(typedPart, cursorX, y + 0.5);
      cursorX += ctx.measureText(typedPart).width;
    }

    if (nextChar.length > 0) {
      ctx.fillStyle = isLocked ? '#FCD34D' : '#F8FAFC';
      ctx.fillText(nextChar, cursorX, y + 0.5);
      const nw = ctx.measureText(nextChar).width;
      if (isLocked) {
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(cursorX, y + fontSize * 0.46, nw, 2);
      }
      cursorX += nw;
    }

    if (restPart.length > 0) {
      ctx.fillStyle = isLocked ? '#E2E8F0' : '#CBD5E1';
      ctx.fillText(restPart, cursorX, y + 0.5);
    }

    ctx.restore();
  }

  private drawPlayerShip(ctx: CanvasRenderingContext2D, s: RenderFrameState): void {
    const { playerX, playerY, turretAngle, turretRecoil, muzzleFlash, time, empReady } = s;
    const compact = s.width < 520;
    const r = compact ? 22 : 27;

    ctx.save();
    ctx.translate(playerX, playerY);

    // Subtle EMP-ready aura ring
    if (empReady && s.screen === 'playing') {
      const pulse = 1 + Math.sin(time * 7) * 0.08;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotate interceptor toward target angle (+PI/2 because ship nose points up at -PI/2)
    ctx.rotate(turretAngle + Math.PI / 2);

    // Twin engine plasma plumes
    const flicker = 0.8 + Math.sin(time * 48) * 0.2;
    for (const side of [-0.36, 0.36]) {
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(side * r - 4, r * 0.58);
      ctx.lineTo(side * r, r * 1.25 * flicker);
      ctx.lineTo(side * r + 4, r * 0.58);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.moveTo(side * r - 2, r * 0.58);
      ctx.lineTo(side * r, r * 0.92 * flicker);
      ctx.lineTo(side * r + 2, r * 0.58);
      ctx.closePath();
      ctx.fill();
    }

    // Recoil offset along ship's facing axis
    ctx.translate(0, turretRecoil * 7);

    // Ship silhouette
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.lineTo(r * 0.34, -r * 0.16);
    ctx.lineTo(r * 1.06, r * 0.52);
    ctx.lineTo(r * 0.86, r * 0.78);
    ctx.lineTo(r * 0.34, r * 0.5);
    ctx.lineTo(r * 0.22, r * 0.76);
    ctx.lineTo(-r * 0.22, r * 0.76);
    ctx.lineTo(-r * 0.34, r * 0.5);
    ctx.lineTo(-r * 0.86, r * 0.78);
    ctx.lineTo(-r * 1.06, r * 0.52);
    ctx.lineTo(-r * 0.34, -r * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Amber cockpit canopy
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(r * 0.2, r * 0.08);
    ctx.lineTo(0, r * 0.36);
    ctx.lineTo(-r * 0.2, r * 0.08);
    ctx.closePath();
    ctx.fill();

    // Muzzle flash
    if (muzzleFlash > 0.05) {
      ctx.fillStyle = '#FEF08A';
      ctx.globalAlpha = muzzleFlash;
      ctx.beginPath();
      ctx.arc(0, -r * 1.18, r * 0.45 * muzzleFlash, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -r * 1.18, r * 0.22 * muzzleFlash, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    particles: ParticleSlot[],
    quality: GraphicsQuality
  ): void {
    const stride = quality === 'low' ? 2 : 1;
    for (let i = 0; i < particles.length; i += stride) {
      const p = particles[i];
      if (!p.active) continue;
      const t = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = t;
      if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.size * t);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
        ctx.stroke();
      } else if (p.kind === 'shard') {
        ctx.fillStyle = p.color;
        const s = p.size * (0.4 + 0.6 * t);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      } else {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = t * 0.45;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.8 - t * 0.8), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, callouts: FloatingCallout[]): void {
    for (let i = 0; i < callouts.length; i++) {
      const c = callouts[i];
      const t = Math.max(0, c.life / c.maxLife);
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.font = `700 ${Math.round(16 * c.scale)}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#070B14';
      ctx.fillText(c.text, c.x + 1, c.y + 1);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }
  }
}
