import React from 'react';
import { Pause, RotateCcw, Volume2, VolumeX, Zap } from 'lucide-react';
import { MODE_CONFIGS } from '../game/engineLogic';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTriggerEmp: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onTriggerEmp,
}) => {
  const cfg = MODE_CONFIGS[hud.mode];

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 sm:p-4 safe-pt">
      {/* Subtle top scrim so incoming ships emerge gracefully beneath HUD numerals */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#04070E]/88 via-[#04070E]/42 to-transparent -z-10"
      />
      {/* Top perimeter cluster */}
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-3">
          {/* Left: Score + Hull Integrity + Combo */}
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex items-baseline gap-3">
              <div>
                <div className="text-[10px] tracking-[0.18em] uppercase text-slate-400 font-medium">
                  Score
                </div>
                <div className="hud-num text-[28px] sm:text-[36px] leading-none font-bold text-slate-50">
                  {Math.round(hud.score).toLocaleString()}
                </div>
              </div>

              {hud.combo >= 3 && (
                <div className="text-amber-300 font-display font-bold text-xl sm:text-2xl leading-none tabular-nums">
                  {hud.combo}×
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              {/* Inline SVG Vitality Hull Sockets */}
              <div className="flex items-center gap-1" aria-label={`Lives: ${hud.lives} of ${hud.maxLives}`}>
                {Array.from({ length: hud.maxLives }).map((_, idx) => {
                  const full = idx < hud.lives;
                  return (
                    <svg key={idx} viewBox="0 0 20 20" className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true">
                      <path
                        d="M10 2 L17 7 L14.5 16.5 L10 18.5 L5.5 16.5 L3 7 Z"
                        fill={full ? '#F59E0B' : 'rgba(15, 23, 42, 0.7)'}
                        stroke={full ? '#FDE68A' : 'rgba(148, 163, 184, 0.35)'}
                        strokeWidth="1.6"
                      />
                      {full && (
                        <path d="M10 4.8 L13.2 7.5 L10 10.2 L6.8 7.5 Z" fill="#FEF3C7" opacity="0.7" />
                      )}
                    </svg>
                  );
                })}
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-300">
                {hud.lives}/{hud.maxLives}
              </span>
            </div>
          </div>

          {/* Center: Wave / Timer */}
          <div className="hidden sm:flex flex-col items-center">
            <div className="flex items-center gap-2 text-[11px] text-slate-300 tracking-[0.14em] uppercase font-medium">
              <span>{cfg.shortLabel}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>
                {hud.remainingTime !== null
                  ? 'Time Left'
                  : hud.targetWaves
                  ? `Wave ${hud.level}/${hud.targetWaves}`
                  : `Wave ${hud.level}`}
              </span>
            </div>
            {hud.remainingTime !== null ? (
              <div
                className={`hud-num text-[30px] leading-tight font-bold ${
                  hud.remainingTime <= 15 ? 'text-red-400' : 'text-sky-300'
                }`}
              >
                {formatClock(hud.remainingTime)}
              </div>
            ) : (
              <div className="mt-1.5 w-32 h-1.5 rounded-full bg-slate-800/90 overflow-hidden border border-slate-600/30">
                <div
                  className="h-full bg-sky-400 transition-transform duration-150 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.02, hud.waveProgress)})` }}
                />
              </div>
            )}
          </div>

          {/* Right: Metrics + Compact Utility Icons */}
          <div className="flex items-start gap-3">
            <div className="hidden md:flex items-center gap-4 text-right mr-1">
              <div>
                <div className="text-[10px] tracking-[0.16em] uppercase text-slate-400 font-medium">WPM</div>
                <div className="hud-num text-[24px] leading-none font-bold text-slate-100">{hud.wpm}</div>
              </div>
              <div>
                <div className="text-[10px] tracking-[0.16em] uppercase text-slate-400 font-medium">Acc</div>
                <div className="hud-num text-[24px] leading-none font-bold text-emerald-300">
                  {hud.accuracy}%
                </div>
              </div>
              <div>
                <div className="text-[10px] tracking-[0.16em] uppercase text-slate-400 font-medium">Kills</div>
                <div className="hud-num text-[24px] leading-none font-bold text-slate-100">
                  {hud.enemiesDestroyed}
                </div>
              </div>
              <div>
                <div className="text-[10px] tracking-[0.16em] uppercase text-slate-400 font-medium">Best</div>
                <div className="hud-num text-[24px] leading-none font-bold text-amber-300">
                  {Math.round(hud.highScore).toLocaleString()}
                </div>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="w-9 h-9 rounded-md bg-[#0C1424]/90 border border-slate-600/40 text-slate-200 hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                aria-label="Restart game"
                className="w-9 h-9 rounded-md bg-[#0C1424]/90 border border-slate-600/40 text-slate-200 hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                aria-label="Pause game"
                className="w-9 h-9 rounded-md bg-[#0C1424]/90 border border-slate-600/40 text-slate-200 hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Compact mobile secondary stats strip */}
        <div className="sm:hidden flex items-center justify-start gap-2 text-[11px] font-mono tabular-nums text-slate-300">
          <span>
            {hud.remainingTime !== null
              ? formatClock(hud.remainingTime)
              : `W${hud.level}`}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>{hud.wpm} WPM</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>{hud.accuracy}%</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>{hud.enemiesDestroyed === 1 ? '1 kill' : `${hud.enemiesDestroyed} kills`}</span>
        </div>
      </div>

      {/* Center wave banner (fades away automatically) */}
      {hud.levelBanner && (
        <div className="self-center my-auto pointer-events-none">
          <div className="font-display font-bold text-3xl sm:text-5xl tracking-[0.14em] uppercase text-amber-300 drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] animate-modal-enter text-center">
            {hud.levelBanner}
          </div>
        </div>
      )}

      {/* Bottom corner readouts: EMP charge + Active Lock preview */}
      <div className="mt-auto flex items-end justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            disabled={!hud.empReady}
            onClick={(e) => {
              e.currentTarget.blur();
              onTriggerEmp();
            }}
            className={`pointer-events-auto flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 ${
              hud.empReady
                ? 'bg-sky-500/20 border-sky-400 text-sky-200 cursor-pointer hover:bg-sky-500/30'
                : 'bg-[#0C1424]/85 border-slate-700/50 text-slate-400 cursor-default'
            }`}
          >
            <Zap className={`w-3.5 h-3.5 ${hud.empReady ? 'text-sky-300' : 'text-slate-500'}`} />
            <span>{hud.empReady ? 'EMP Ready · Enter' : `EMP ${Math.round(hud.empCharge * 100)}%`}</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono text-slate-300 bg-[#0C1424]/80 border border-slate-700/40 rounded-md px-3 py-1.5">
          {hud.lockedWord ? (
            <>
              <span className="text-slate-400">Target</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <span className="text-emerald-400 font-bold">
                  {hud.lockedWord.slice(0, hud.lockedTyped)}
                </span>
                <span className="text-amber-300 font-bold underline">
                  {hud.lockedWord.slice(hud.lockedTyped, hud.lockedTyped + 1)}
                </span>
                <span className="text-slate-200 font-bold">
                  {hud.lockedWord.slice(hud.lockedTyped + 1)}
                </span>
              </span>
            </>
          ) : (
            <span className="text-slate-400">Type any word to lock target · Esc pause</span>
          )}
        </div>
      </div>
    </div>
  );
};
