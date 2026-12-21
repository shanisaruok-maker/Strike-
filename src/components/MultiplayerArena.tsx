import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Heart,
  LogOut,
  RotateCcw,
  ShieldAlert,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  MatchReceipt,
  RoomPlayerState,
  RoomSnapshot,
} from '../../shared/multiplayerTypes';
import { MULTIPLAYER_MODE_META } from '../../shared/multiplayerTypes';
import { SoundEngine } from '../game/audio';
import { resolveBackspace, resolveKeystroke } from '../game/engineLogic';
import type { EnemyEntity, GameSettings } from '../game/types';
import type { ConnectionStatus } from '../hooks/useMultiplayer';
import { useVisualViewport } from '../hooks/useVisualViewport';
import { NativeTypingInput, type NativeTypingInputHandle } from './NativeTypingInput';

interface MultiplayerArenaProps {
  room: RoomSnapshot;
  myUid: string;
  connStatus: ConnectionStatus;
  latencyMs: number;
  settings: GameSettings;
  lastReceipt: MatchReceipt | null;
  onWordComplete: (enemyId: number, word: string) => void;
  onKeystrokeError: () => void;
  onBreach: (enemyId: number) => void;
  onToggleMute: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
}

interface ActiveLaser {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  speed: number;
  alpha: number;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const MultiplayerArena: React.FC<MultiplayerArenaProps> = ({
  room,
  myUid,
  connStatus,
  latencyMs,
  settings,
  lastReceipt,
  onWordComplete,
  onKeystrokeError,
  onBreach,
  onToggleMute,
  onReturnToLobby,
  onLeaveRoom,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const typingInputRef = useRef<NativeTypingInputHandle | null>(null);
  const vv = useVisualViewport();
  const [remainingSec, setRemainingSec] = useState<number>(room.durationSec);
  const [countdownNum, setCountdownNum] = useState<number | null>(null);
  const [lockedInfo, setLockedInfo] = useState<{ word: string | null; typed: number }>({
    word: null,
    typed: 0,
  });
  const [localErrorFlash, setLocalErrorFlash] = useState(false);

  // Sync mutable refs for smooth 60fps Canvas loop without re-binding React state every frame
  const roomRef = useRef<RoomSnapshot>(room);
  roomRef.current = room;

  const myUidRef = useRef(myUid);
  myUidRef.current = myUid;

  const serverOffsetRef = useRef<number>(room.serverTime - Date.now());
  useEffect(() => {
    serverOffsetRef.current = room.serverTime - Date.now();
  }, [room.serverTime]);

  const completedIdsRef = useRef<Set<number>>(new Set());
  const breachedIdsRef = useRef<Set<number>>(new Set());
  const typedProgressRef = useRef<Map<number, number>>(new Map());
  const lockedEnemyIdRef = useRef<number | null>(null);
  const prevMatchStartRef = useRef<number | null>(null);
  const lastSeenLaserRef = useRef<Map<string, number>>(new Map());
  const lastCountdownBeepRef = useRef<number | null>(null);
  const lastEndSoundRef = useRef<string | null>(null);

  const lasersRef = useRef<ActiveLaser[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const shakeRef = useRef<number>(0);
  const starsRef = useRef<Star[]>([]);

  const callbacksRef = useRef({ onWordComplete, onKeystrokeError, onBreach });
  callbacksRef.current = { onWordComplete, onKeystrokeError, onBreach };

  // Reset local match state whenever a new match starts
  useEffect(() => {
    if (room.status === 'countdown' || (room.matchStartedAt && room.matchStartedAt !== prevMatchStartRef.current)) {
      if (room.status === 'countdown') {
        completedIdsRef.current.clear();
        breachedIdsRef.current.clear();
        typedProgressRef.current.clear();
        lockedEnemyIdRef.current = null;
        lasersRef.current = [];
        particlesRef.current = [];
        lastSeenLaserRef.current.clear();
        setLockedInfo({ word: null, typed: 0 });
      }
      prevMatchStartRef.current = room.matchStartedAt;
    }
  }, [room.status, room.matchStartedAt]);

  // Initialize SoundEngine once
  useEffect(() => {
    const snd = new SoundEngine();
    snd.applySettings(settings);
    soundRef.current = snd;
    return () => {
      snd.dispose();
      soundRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    soundRef.current?.applySettings(settings);
  }, [settings]);

  // Play victory / defeat sound once when match finishes
  useEffect(() => {
    if (room.status !== 'finished') {
      lastEndSoundRef.current = null;
      return;
    }
    const key = lastReceipt?.matchId || `${room.code}_end`;
    if (lastEndSoundRef.current === key) return;
    lastEndSoundRef.current = key;
    const me = room.players.find((p) => p.uid === myUid);
    const won =
      room.mode === 'team_2v2'
        ? me?.team === room.winnerTeam
        : room.winnerUid === myUid;
    if (won) soundRef.current?.playVictory();
    else soundRef.current?.playGameOver();
  }, [room.status, room.mode, room.players, room.winnerTeam, room.winnerUid, room.code, myUid, lastReceipt]);

  // Watch opponent lasers so we draw live visual tracer flashes whenever opponents destroy enemies
  useEffect(() => {
    if (room.status !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 500;
    const ordered = room.players;
    ordered.forEach((p, idx) => {
      if (p.uid === myUid || !p.lastLaserAt) return;
      const prev = lastSeenLaserRef.current.get(p.uid) || 0;
      if (p.lastLaserAt > prev) {
        lastSeenLaserRef.current.set(p.uid, p.lastLaserAt);
        const shipX = w * ((idx + 1) / (ordered.length + 1));
        const shipY = h * 0.9;
        lasersRef.current.push({
          x1: shipX,
          y1: shipY - 12,
          x2: w * (0.2 + Math.random() * 0.6),
          y2: h * (0.18 + Math.random() * 0.35),
          color: p.avatarColor || '#38BDF8',
          life: 0.24,
          maxLife: 0.24,
        });
      }
    });
  }, [room.players, room.status, myUid]);

  // Build active EnemyEntity array for typing resolver from server-authoritative schedule
  const getActiveEnemies = useCallback((nowServer: number): EnemyEntity[] => {
    const r = roomRef.current;
    if (r.status !== 'playing' || !r.matchStartedAt) return [];
    const elapsed = nowServer - r.matchStartedAt;
    const list: EnemyEntity[] = [];
    for (let i = 0; i < r.waveEnemies.length; i++) {
      const we = r.waveEnemies[i];
      if (completedIdsRef.current.has(we.id) || breachedIdsRef.current.has(we.id)) continue;
      if (elapsed < we.spawnOffsetMs) continue;
      const progress = (elapsed - we.spawnOffsetMs) / we.descentMs;
      const y = 0.04 + progress * 0.85;
      if (y < 0.02) continue;
      list.push({
        id: we.id,
        word: we.word,
        typedIndex: typedProgressRef.current.get(we.id) || 0,
        archetype: we.archetype,
        x: we.x,
        y,
        baseX: we.x,
        vx: 0,
        vy: 1 / (we.descentMs / 1000),
        radius: we.archetype === 'dreadnought' ? 24 : we.archetype === 'raider' ? 19 : 16,
        hp: 1,
        maxHp: 1,
        wavePhase: we.id * 1.1,
        waveAmp: we.archetype === 'flanker' ? 0.022 : 0.006,
        waveFreq: 1.5,
        hitFlash: 0,
        errorFlash: 0,
        rotation: 0,
        dangerWarned: false,
        spawnTime: we.spawnOffsetMs,
        isBoss: false,
        missileTimer: 0,
        dying: false,
        deathTimer: 0,
        deathDuration: 0.35,
      });
    }
    return list;
  }, []);

  const spawnExplosion = useCallback((cx: number, cy: number, color: string, count = 16) => {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 65 + Math.random() * 190;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 1.8 + Math.random() * 2.8,
        color: i % 3 === 0 ? '#FEF3C7' : color,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }, []);

  const handleCharInput = useCallback(
    (rawChar: string) => {
      const r = roomRef.current;
      if (r.status !== 'playing') return;
      const me = r.players.find((p) => p.uid === myUidRef.current);
      if (!me || me.lives <= 0) return;

      soundRef.current?.unlock();
      const nowServer = Date.now() + serverOffsetRef.current;
      const enemies = getActiveEnemies(nowServer);
      const res = resolveKeystroke(enemies, lockedEnemyIdRef.current, rawChar);

      if (!res.matched) {
        if (res.isError) {
          soundRef.current?.playError();
          setLocalErrorFlash(true);
          window.setTimeout(() => setLocalErrorFlash(false), 160);
          callbacksRef.current.onKeystrokeError();
        }
        return;
      }

      if (res.completedEnemyId !== null) {
        const target = enemies.find((e) => e.id === res.completedEnemyId);
        lockedEnemyIdRef.current = null;
        typedProgressRef.current.delete(res.completedEnemyId);
        completedIdsRef.current.add(res.completedEnemyId);
        setLockedInfo({ word: null, typed: 0 });
        soundRef.current?.playLaser(target?.archetype === 'dreadnought');
        soundRef.current?.playExplosion(target?.archetype === 'dreadnought' ? 'heavy' : 'light');

        if (target && canvasRef.current) {
          const w = canvasRef.current.clientWidth || 800;
          const h = canvasRef.current.clientHeight || 500;
          const myIdx = Math.max(0, r.players.findIndex((p) => p.uid === myUidRef.current));
          const sx = w * ((myIdx + 1) / (r.players.length + 1));
          const sy = h * 0.9;
          const tx = target.x * w;
          const ty = target.y * h;
          lasersRef.current.push({
            x1: sx,
            y1: sy - 14,
            x2: tx,
            y2: ty,
            color: me.avatarColor || '#F59E0B',
            life: 0.22,
            maxLife: 0.22,
          });
          spawnExplosion(tx, ty, target.archetype === 'dreadnought' ? '#FB923C' : '#F59E0B', 18);
          shakeRef.current = Math.min(8, shakeRef.current + (target.archetype === 'dreadnought' ? 5 : 2.5));
        }
        if (target) {
          callbacksRef.current.onWordComplete(target.id, target.word);
        }
      } else if (res.lockedEnemyId !== null) {
        const target = enemies.find((e) => e.id === res.lockedEnemyId);
        if (target) {
          const nextIdx = (typedProgressRef.current.get(target.id) || 0) + 1;
          typedProgressRef.current.set(target.id, nextIdx);
          lockedEnemyIdRef.current = target.id;
          setLockedInfo({ word: target.word, typed: nextIdx });
          soundRef.current?.playKeyClick(me.combo);
        }
      }
    },
    [getActiveEnemies, spawnExplosion]
  );

  const handleBackspace = useCallback(() => {
    const r = roomRef.current;
    if (r.status !== 'playing') return;
    const nowServer = Date.now() + serverOffsetRef.current;
    const enemies = getActiveEnemies(nowServer);
    const res = resolveBackspace(enemies, lockedEnemyIdRef.current);
    if (!res.changed) return;
    const prevId = lockedEnemyIdRef.current;
    if (prevId !== null) {
      if (res.nextTypedIndex === 0) {
        typedProgressRef.current.delete(prevId);
      } else {
        typedProgressRef.current.set(prevId, res.nextTypedIndex);
      }
    }
    lockedEnemyIdRef.current = res.lockedEnemyId;
    if (res.lockedEnemyId !== null) {
      const target = enemies.find((e) => e.id === res.lockedEnemyId);
      setLockedInfo({ word: target?.word || null, typed: res.nextTypedIndex });
    } else {
      setLockedInfo({ word: null, typed: 0 });
    }
  }, [getActiveEnemies]);

  const handleClearLock = useCallback(() => {
    if (lockedEnemyIdRef.current !== null) {
      typedProgressRef.current.delete(lockedEnemyIdRef.current);
      lockedEnemyIdRef.current = null;
      setLockedInfo({ word: null, typed: 0 });
    }
  }, []);

  // Physical keyboard input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (roomRef.current.status !== 'playing') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        handleClearLock();
        return;
      }
      if (e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key)) {
        e.preventDefault();
        handleCharInput(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCharInput, handleBackspace, handleClearLock]);

  // Countdown + Match Clock ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      const r = roomRef.current;
      const nowServer = Date.now() + serverOffsetRef.current;
      if (r.status === 'countdown' && r.countdownEndsAt) {
        const rem = Math.max(0, Math.ceil((r.countdownEndsAt - nowServer) / 1000));
        setCountdownNum(rem);
        if (rem > 0 && rem !== lastCountdownBeepRef.current) {
          lastCountdownBeepRef.current = rem;
          soundRef.current?.playKeyClick(rem === 1 ? 15 : 5);
        }
      } else {
        setCountdownNum(null);
      }
      if (r.status === 'playing' && r.matchEndsAt) {
        setRemainingSec(Math.max(0, (r.matchEndsAt - nowServer) / 1000));
      } else if (r.status === 'finished') {
        setRemainingSec(0);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  // High-performance Canvas2D orbital renderer (zero per-frame shadowBlur / radial gradient)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const buildBg = (w: number, h: number) => {
      const bg = document.createElement('canvas');
      bg.width = Math.max(1, w);
      bg.height = Math.max(1, h);
      const bctx = bg.getContext('2d');
      if (!bctx) return;

      const grad = bctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#050811');
      grad.addColorStop(0.65, '#091020');
      grad.addColorStop(1, '#0E172B');
      bctx.fillStyle = grad;
      bctx.fillRect(0, 0, w, h);

      // Distant orbital planet cached into offscreen canvas
      const px = w * 0.82;
      const py = h * 0.24;
      const pr = Math.min(w, h) * 0.16;
      const pgrad = bctx.createRadialGradient(px - pr * 0.35, py - pr * 0.35, pr * 0.08, px, py, pr);
      pgrad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      pgrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.92)');
      pgrad.addColorStop(1, 'rgba(5, 8, 17, 0.98)');
      bctx.beginPath();
      bctx.arc(px, py, pr, 0, Math.PI * 2);
      bctx.fillStyle = pgrad;
      bctx.fill();

      // Subtle horizon tactical grid
      bctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
      bctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 64) {
        bctx.beginPath();
        bctx.moveTo(gx, h * 0.6);
        bctx.lineTo(gx, h);
        bctx.stroke();
      }

      // Static dashed defense line cached in background
      const defenseY = h * 0.86;
      bctx.strokeStyle = 'rgba(245, 158, 11, 0.38)';
      bctx.lineWidth = 1.5;
      bctx.setLineDash([8, 8]);
      bctx.beginPath();
      bctx.moveTo(0, defenseY);
      bctx.lineTo(w, defenseY);
      bctx.stroke();
      bctx.setLineDash([]);

      bgCanvasRef.current = bg;
    };

    const resize = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildBg(w, h);
      if (starsRef.current.length === 0) {
        starsRef.current = Array.from({ length: 65 }, () => ({
          x: Math.random(),
          y: Math.random(),
          r: 0.7 + Math.random() * 1.4,
          speed: 0.015 + Math.random() * 0.04,
          alpha: 0.25 + Math.random() * 0.55,
        }));
      }
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const r = roomRef.current;
      const nowServer = Date.now() + serverOffsetRef.current;

      ctx.save();
      if (shakeRef.current > 0.1) {
        ctx.translate((Math.random() - 0.5) * shakeRef.current * 2, (Math.random() - 0.5) * shakeRef.current * 2);
        shakeRef.current *= Math.pow(0.04, dt);
      } else {
        shakeRef.current = 0;
      }

      // Draw cached orbital background
      if (bgCanvasRef.current) {
        ctx.drawImage(bgCanvasRef.current, 0, 0, w, h);
      } else {
        ctx.fillStyle = '#070B14';
        ctx.fillRect(0, 0, w, h);
      }

      // Moving stars
      for (const s of starsRef.current) {
        s.y += s.speed * dt;
        if (s.y > 1.02) {
          s.y = -0.02;
          s.x = Math.random();
        }
        ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
        ctx.fillRect(s.x * w, s.y * h, s.r, s.r);
      }

      // Defense line coordinate (line itself is cached in bgCanvas)
      const defenseY = h * 0.86;

      // Draw enemy ships & word plates
      if (r.status === 'playing') {
        const enemies = getActiveEnemies(nowServer);
        const topSafeY = w < 640 ? 110 : 84;
        const me = r.players.find((p) => p.uid === myUidRef.current);
        const activeTarget =
          enemies.find((x) => x.id === lockedEnemyIdRef.current) ||
          [...enemies].sort((a, b) => b.y - a.y)[0];
        canvas.dataset.activeWord = activeTarget ? activeTarget.word : '';
        canvas.dataset.activeCount = String(enemies.length);

        for (const e of enemies) {
          if (e.y >= 0.88 && me && me.lives > 0 && !breachedIdsRef.current.has(e.id)) {
            breachedIdsRef.current.add(e.id);
            if (lockedEnemyIdRef.current === e.id) {
              lockedEnemyIdRef.current = null;
              typedProgressRef.current.delete(e.id);
              setLockedInfo({ word: null, typed: 0 });
            }
            spawnExplosion(e.x * w, defenseY, '#EF4444', 18);
            soundRef.current?.playBreach();
            shakeRef.current = 7;
            callbacksRef.current.onBreach(e.id);
            continue;
          }

          const ex = e.x * w;
          const ey = e.y * h;
          const isLocked = lockedEnemyIdRef.current === e.id;
          const alpha = ey < topSafeY ? Math.max(0, Math.min(1, (ey - (topSafeY - 34)) / 34)) : 1;
          if (alpha <= 0.02) continue;

          ctx.save();
          ctx.globalAlpha = alpha;

          // Hull color by archetype
          const hullColor =
            e.archetype === 'dreadnought'
              ? '#F97316'
              : e.archetype === 'flanker'
              ? '#38BDF8'
              : e.archetype === 'raider'
              ? '#FB7185'
              : '#94A3B8';

          // Ship silhouette
          ctx.translate(ex, ey);
          if (isLocked) {
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, e.radius + 9, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = '#0F172A';
          ctx.strokeStyle = isLocked ? '#F59E0B' : hullColor;
          ctx.lineWidth = isLocked ? 2.2 : 1.7;
          ctx.beginPath();
          if (e.archetype === 'dreadnought') {
            ctx.moveTo(0, 20);
            ctx.lineTo(-22, -6);
            ctx.lineTo(-14, -18);
            ctx.lineTo(14, -18);
            ctx.lineTo(22, -6);
          } else if (e.archetype === 'flanker') {
            ctx.moveTo(0, 17);
            ctx.lineTo(-16, -4);
            ctx.lineTo(-6, -12);
            ctx.lineTo(0, -6);
            ctx.lineTo(6, -12);
            ctx.lineTo(16, -4);
          } else {
            ctx.moveTo(0, 15);
            ctx.lineTo(-15, -10);
            ctx.lineTo(0, -5);
            ctx.lineTo(15, -10);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Thruster ember
          ctx.fillStyle = isLocked ? '#FBBF24' : '#38BDF8';
          ctx.beginPath();
          ctx.arc(0, -9, 3, 0, Math.PI * 2);
          ctx.fill();

          // Word plate below ship
          const fontSize = w < 640 ? 14 : 16;
          ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
          const fullW = ctx.measureText(e.word).width;
          const plateW = fullW + 16;
          const plateH = fontSize + 10;
          const py = e.radius + 8;

          ctx.fillStyle = isLocked ? 'rgba(15, 23, 42, 0.96)' : 'rgba(7, 11, 20, 0.88)';
          ctx.strokeStyle = isLocked ? '#F59E0B' : 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = isLocked ? 1.8 : 1;
          ctx.beginPath();
          ctx.roundRect(-plateW / 2, py, plateW, plateH, 5);
          ctx.fill();
          ctx.stroke();

          const typedPart = e.word.slice(0, e.typedIndex);
          const restPart = e.word.slice(e.typedIndex);
          const typedW = ctx.measureText(typedPart).width;
          const startX = -fullW / 2;
          const textY = py + plateH / 2 + fontSize * 0.34;

          ctx.textAlign = 'left';
          if (typedPart.length > 0) {
            ctx.fillStyle = '#FBBF24';
            ctx.fillText(typedPart, startX, textY);
          }
          ctx.fillStyle = isLocked ? '#F8FAFC' : '#E2E8F0';
          ctx.fillText(restPart, startX + typedW, textY);

          ctx.restore();
        }
      }

      // Draw all players' interceptor ships on the defense deck
      const players = r.players;
      players.forEach((p, idx) => {
        const sx = w * ((idx + 1) / (players.length + 1));
        const sy = h * 0.915;
        const isMe = p.uid === myUidRef.current;
        const shipColor = p.lives > 0 ? p.avatarColor || '#F59E0B' : '#475569';

        ctx.save();
        ctx.translate(sx, sy);
        if (isMe) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = shipColor;
        ctx.lineWidth = isMe ? 2.4 : 1.7;
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(-14, 10);
        ctx.lineTo(0, 5);
        ctx.lineTo(14, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Compact callsign below ship
        ctx.font = `600 10px "Outfit", sans-serif`;
        ctx.fillStyle = isMe ? '#FDE68A' : '#CBD5E1';
        ctx.textAlign = 'center';
        const label = p.username.length > 10 ? `${p.username.slice(0, 9)}…` : p.username;
        ctx.fillText(isMe ? `${label} (You)` : label, 0, 23);
        ctx.restore();
      });

      // Draw active laser tracers
      for (let i = lasersRef.current.length - 1; i >= 0; i--) {
        const l = lasersRef.current[i];
        l.life -= dt;
        if (l.life <= 0) {
          lasersRef.current.splice(i, 1);
          continue;
        }
        const a = l.life / l.maxLife;
        ctx.save();
        ctx.globalAlpha = a * 0.55;
        ctx.strokeStyle = l.color;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();

        ctx.globalAlpha = a;
        ctx.strokeStyle = '#FEF3C7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();
        ctx.restore();
      }

      // Explosion particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= Math.pow(0.18, dt);
        pt.vy *= Math.pow(0.18, dt);
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [getActiveEnemies, spawnExplosion]);

  const sortedPlayers = useMemo<RoomPlayerState[]>(() => {
    return [...room.players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.lives !== a.lives) return b.lives - a.lives;
      return b.accuracy - a.accuracy;
    });
  }, [room.players]);

  const me = room.players.find((p) => p.uid === myUid);
  const isHost = room.hostUid === myUid;

  const didWin =
    room.status === 'finished' &&
    (room.mode === 'team_2v2' ? me?.team === room.winnerTeam : room.winnerUid === myUid);

  const modeMeta = MULTIPLAYER_MODE_META[room.mode];

  const viewportStyle =
    room.status === 'playing' && vv.height
      ? {
          height: `${vv.height}px`,
          transform: vv.offsetTop ? `translateY(${vv.offsetTop}px)` : undefined,
        }
      : undefined;

  return (
    <div
      style={viewportStyle}
      className="relative w-full h-[100dvh] flex flex-col bg-[#070B14] overflow-hidden select-none"
    >
      {/* Arena Stage */}
      <div
        className="relative flex-1 min-h-0 w-full overflow-hidden"
        onClick={() => {
          if (room.status === 'playing' && me && me.lives > 0) {
            typingInputRef.current?.focus();
          }
        }}
      >
        <canvas
          ref={canvasRef}
          data-testid="multiplayer-canvas"
          className={`block w-full h-full touch-none transition-colors ${
            localErrorFlash ? 'ring-2 ring-inset ring-rose-500/70' : ''
          }`}
        />

        {/* Top Live Scoreboard HUD */}
        <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 p-2 sm:p-3 bg-gradient-to-b from-[#070B14]/95 via-[#070B14]/75 to-transparent">
          <div className="flex items-start justify-between gap-2 max-w-6xl mx-auto">
            {/* Left: Match Clock + Mode */}
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span
                  data-testid="mp-clock"
                  className="font-mono font-bold text-lg sm:text-2xl tabular-nums text-amber-300 leading-none"
                >
                  {formatClock(remainingSec)}
                </span>
                <span className="text-[10px] sm:text-xs font-mono uppercase tracking-wider text-slate-300">
                  {modeMeta.shortLabel} · {room.code}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1 text-[10px] sm:text-[11px] font-mono text-slate-400">
                <span className="flex items-center gap-1">
                  {connStatus === 'connected' ? (
                    <Wifi className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <WifiOff className="w-3 h-3 text-amber-400" />
                  )}
                  <span className={connStatus === 'connected' ? 'text-emerald-300' : 'text-amber-300'}>
                    {connStatus === 'connected' ? `${latencyMs} ms` : 'Reconnecting'}
                  </span>
                </span>
                {room.mode === 'team_2v2' && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="text-sky-300 font-semibold">
                      Alpha {room.teamScores.alpha.toLocaleString()}
                    </span>
                    <span className="text-slate-600">vs</span>
                    <span className="text-amber-300 font-semibold">
                      Bravo {room.teamScores.bravo.toLocaleString()}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Center: Live Player Scoreboard Strip (Desktop) */}
            <div
              data-testid="mp-scoreboard"
              className="hidden md:flex items-center gap-2 pointer-events-auto"
            >
              {sortedPlayers.map((p, idx) => (
                <div
                  key={p.uid}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border ${
                    p.uid === myUid
                      ? 'bg-amber-500/15 border-amber-400/50'
                      : 'bg-[#0C1424]/90 border-slate-700/60'
                  }`}
                >
                  <span className="text-[10px] font-mono font-bold text-slate-400">#{idx + 1}</span>
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-[#070B14] shrink-0"
                    style={{ backgroundColor: p.avatarColor }}
                  >
                    {p.avatarTag}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-100 leading-tight">
                      <span className="truncate max-w-[92px]">{p.username}</span>
                      {room.mode === 'team_2v2' && (
                        <span
                          className={`text-[9px] font-mono uppercase ${
                            p.team === 'alpha' ? 'text-sky-300' : 'text-amber-300'
                          }`}
                        >
                          {p.team === 'alpha' ? 'A' : 'B'}
                        </span>
                      )}
                      {!p.connected && !p.isBot && (
                        <span className="text-[9px] text-rose-300 font-mono">DC</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums text-slate-300">
                      <span className="text-amber-300 font-bold" data-testid={`mp-score-${p.uid}`}>
                        {p.score.toLocaleString()}
                      </span>
                      <span>{p.wpm}wpm</span>
                      <span className="flex items-center gap-0.5 text-rose-400">
                        <Heart className="w-2.5 h-2.5 fill-rose-400" />
                        {p.lives}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Right: Controls */}
            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#0C1424]/90 border border-slate-600/40 text-slate-200 hover:bg-slate-800 flex items-center justify-center"
              >
                {settings.muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                aria-label="Leave match"
                className="h-8 sm:h-9 px-2.5 rounded-md bg-[#0C1424]/90 border border-slate-600/40 text-slate-200 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200 text-xs font-medium flex items-center gap-1 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Leave</span>
              </button>
            </div>
          </div>

          {/* Mobile Compact Live Scoreboard Strip */}
          <div className="flex md:hidden items-center gap-1.5 mt-1.5 overflow-x-auto pb-0.5 max-w-full">
            {sortedPlayers.map((p, idx) => (
              <div
                key={p.uid}
                className={`shrink-0 flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-mono tabular-nums ${
                  p.uid === myUid
                    ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                    : 'bg-[#0C1424]/90 border-slate-700/60 text-slate-200'
                }`}
              >
                <span className="text-slate-400">#{idx + 1}</span>
                <span className="truncate max-w-[68px] font-sans font-semibold">{p.username}</span>
                <span className="text-amber-300 font-bold">{p.score}</span>
                <span className="text-rose-400 flex items-center gap-0.5">
                  <Heart className="w-2.5 h-2.5 fill-rose-400" />
                  {p.lives}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Eliminated Notice */}
        {room.status === 'playing' && me && me.lives <= 0 && (
          <div className="absolute inset-x-0 top-1/3 flex justify-center pointer-events-none z-20 px-4">
            <div className="rounded-lg bg-[#0C1424]/95 border border-rose-500/50 px-5 py-3 text-center">
              <div className="flex items-center justify-center gap-2 text-rose-300 font-display font-bold text-lg tracking-wider uppercase">
                <ShieldAlert className="w-5 h-5" />
                Hull Breached — Spectating
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Wait for the match clock to finish for final standings.
              </p>
            </div>
          </div>
        )}

        {/* Countdown Overlay */}
        {room.status === 'countdown' && (
          <div
            data-testid="mp-countdown"
            className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#070B14]/70"
          >
            <div className="text-xs font-mono uppercase tracking-[0.28em] text-amber-300/90 mb-2">
              {modeMeta.label}
            </div>
            <div className="font-display font-black text-7xl sm:text-8xl text-white tracking-wider">
              {countdownNum && countdownNum > 0 ? countdownNum : 'GO!'}
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-3">
              Type enemy words cleanly to destroy them and outscore your rivals.
            </p>
          </div>
        )}

        {/* Final Results Screen */}
        {room.status === 'finished' && (
          <div
            data-testid="mp-results"
            className="absolute inset-0 z-40 flex items-center justify-center bg-[#070B14]/88 p-4 overflow-y-auto"
          >
            <div className="w-full max-w-2xl rounded-xl bg-[#0C1424] border border-slate-600/45 p-5 sm:p-6 shadow-2xl my-auto">
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-500/15 border border-amber-400/50 mb-2">
                  <Trophy className={`w-6 h-6 ${didWin ? 'text-amber-300' : 'text-slate-300'}`} />
                </div>
                <div className="text-xs font-mono uppercase tracking-[0.2em] text-slate-400">
                  {modeMeta.label} · {room.code}
                </div>
                <h2 className="mt-1 font-display font-black text-3xl sm:text-4xl uppercase tracking-wide text-white">
                  {room.mode === 'team_2v2'
                    ? room.winnerTeam === 'alpha'
                      ? 'Team Alpha Wins'
                      : 'Team Bravo Wins'
                    : didWin
                    ? 'Victory'
                    : 'Match Complete'}
                </h2>
                {room.mode === 'team_2v2' && (
                  <p className="mt-1 text-sm font-mono text-slate-300">
                    Alpha <span className="text-sky-300 font-bold">{room.teamScores.alpha.toLocaleString()}</span>
                    <span className="mx-2 text-slate-600">·</span>
                    Bravo <span className="text-amber-300 font-bold">{room.teamScores.bravo.toLocaleString()}</span>
                  </p>
                )}
              </div>

              {/* Ranked Player Table */}
              <div className="mt-5 overflow-x-auto rounded-lg border border-slate-700/60">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-900/80 text-[11px] font-mono uppercase text-slate-400">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Pilot</th>
                      {room.mode === 'team_2v2' && <th className="px-3 py-2">Team</th>}
                      <th className="px-3 py-2 text-right">Score</th>
                      <th className="px-3 py-2 text-right">WPM</th>
                      <th className="px-3 py-2 text-right">Acc</th>
                      <th className="px-3 py-2 text-right">Kills</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {sortedPlayers.map((p, idx) => (
                      <tr
                        key={p.uid}
                        className={p.uid === myUid ? 'bg-amber-500/10' : 'bg-[#0C1424]'}
                      >
                        <td className="px-3 py-2.5 font-mono font-bold text-amber-300">#{idx + 1}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-[#070B14] shrink-0"
                              style={{ backgroundColor: p.avatarColor }}
                            >
                              {p.avatarTag}
                            </div>
                            <span className="font-semibold text-slate-100">
                              {p.username}
                              {p.uid === myUid ? ' (You)' : ''}
                            </span>
                          </div>
                        </td>
                        {room.mode === 'team_2v2' && (
                          <td className="px-3 py-2.5 font-mono uppercase text-xs">
                            <span className={p.team === 'alpha' ? 'text-sky-300' : 'text-amber-300'}>
                              {p.team}
                            </span>
                          </td>
                        )}
                        <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-white">
                          {p.score.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">{p.wpm}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                          {p.accuracy}%
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                          {p.enemiesDestroyed}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {lastReceipt && (
                <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-mono text-emerald-300/90">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Server-verified result</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">{lastReceipt.matchId}</span>
                </div>
              )}

              <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                {isHost ? (
                  <button
                    type="button"
                    onClick={onReturnToLobby}
                    className="w-full sm:w-auto h-11 px-6 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#070B14] font-display font-bold text-base uppercase tracking-wider flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Return to Lobby
                  </button>
                ) : (
                  <div className="h-11 px-5 rounded-lg bg-slate-800/80 border border-slate-700 text-xs text-slate-300 flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-300" />
                    Waiting for host to rematch...
                  </div>
                )}
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="w-full sm:w-auto h-11 px-6 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/50 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  Exit to Hub
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Real Native Keyboard Input Bar (opens device default keyboard on mobile) */}
      {room.status === 'playing' && (
        <NativeTypingInput
          ref={typingInputRef}
          lockedWord={lockedInfo.word}
          lockedTyped={lockedInfo.typed}
          lastKeyError={localErrorFlash}
          empReady={false}
          disabled={!me || me.lives <= 0}
          autoFocusOnMount={true}
          placeholder={me && me.lives <= 0 ? 'Spectating...' : 'Tap here to type...'}
          onChar={handleCharInput}
          onBackspace={handleBackspace}
          onEnter={handleClearLock}
          onEscape={() => typingInputRef.current?.blur()}
        />
      )}
    </div>
  );
};
