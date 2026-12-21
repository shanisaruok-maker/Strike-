import React, { useEffect, useState } from 'react';
import {
  Award,
  Download,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MODE_CONFIGS, MODE_ORDER } from '../game/engineLogic';
import { ACHIEVEMENTS } from '../game/storage';
import type {
  GameMode,
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  LanguageCode,
  PersistentData,
} from '../game/types';
import { LANGUAGE_LABELS } from '../game/words';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-lg',
  children,
}) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center bg-[#04070E]/82 p-4"
    role="dialog"
    aria-modal="true"
    aria-label={title}
  >
    <div
      className={`animate-modal-enter w-full ${maxWidth} max-h-[90dvh] flex flex-col rounded-xl bg-[#0D1526] border border-slate-600/35 shadow-[0_24px_64px_rgba(0,0,0,0.68)] overflow-hidden`}
    >
      <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 border-b border-slate-700/40 shrink-0">
        <div className="min-w-0">
          <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-wide text-slate-50 leading-none">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1.5 text-xs sm:text-sm text-slate-400">{subtitle}</p>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-md bg-slate-800/80 border border-slate-600/35 text-slate-300 hover:text-white hover:bg-slate-700 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <div className="p-5 overflow-y-auto ts-scroll">{children}</div>
    </div>
  </div>
);

export const PauseModal: React.FC<{
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onTitle: () => void;
}> = ({ hud, onResume, onRestart, onOpenSettings, onTitle }) => (
  <ModalShell title="Paused" subtitle={`${MODE_CONFIGS[hud.mode].label} · Wave ${hud.level}`} maxWidth="max-w-sm">
    <div className="grid grid-cols-3 gap-2 mb-5">
      <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3 text-center">
        <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
        <div className="hud-num text-xl font-bold text-slate-50 mt-0.5">{hud.score.toLocaleString()}</div>
      </div>
      <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3 text-center">
        <div className="text-[10px] uppercase tracking-wider text-slate-400">WPM</div>
        <div className="hud-num text-xl font-bold text-sky-300 mt-0.5">{hud.wpm}</div>
      </div>
      <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3 text-center">
        <div className="text-[10px] uppercase tracking-wider text-slate-400">Accuracy</div>
        <div className="hud-num text-xl font-bold text-emerald-300 mt-0.5">{hud.accuracy}%</div>
      </div>
    </div>
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        onClick={onResume}
        className="w-full h-11 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#070B14] font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
      >
        <Play className="w-4 h-4 fill-current" />
        Resume Game
      </button>
      <button
        type="button"
        onClick={onRestart}
        className="w-full h-10 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/40 text-slate-100 font-medium text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
      >
        <RotateCcw className="w-4 h-4" />
        Restart
      </button>
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onOpenSettings}
          className="h-10 rounded-lg bg-slate-900/75 hover:bg-slate-800 border border-slate-700/50 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap"
        >
          Settings
        </button>
        <button
          type="button"
          onClick={onTitle}
          className="h-10 rounded-lg bg-slate-900/75 hover:bg-slate-800 border border-slate-700/50 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap"
        >
          Main Menu
        </button>
      </div>
    </div>
  </ModalShell>
);

export const EndRunModal: React.FC<{
  hud: HudSnapshot;
  isVictory: boolean;
  isNewBest: boolean;
  newAchievements: string[];
  onPlayAgain: () => void;
  onScoreboard: () => void;
  onTitle: () => void;
}> = ({ hud, isVictory, isNewBest, newAchievements, onPlayAgain, onScoreboard, onTitle }) => {
  const cfg = MODE_CONFIGS[hud.mode];
  const unlockedDefs = ACHIEVEMENTS.filter((a) => newAchievements.includes(a.id));

  return (
    <ModalShell
      title={isVictory ? 'Sector Cleared' : 'Hull Breached'}
      subtitle={`${cfg.label} · ${isNewBest ? 'New Personal Best' : `Best ${hud.highScore.toLocaleString()}`}`}
      maxWidth="max-w-md"
    >
      <div className="text-center mb-4">
        <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Final Score</div>
        <div className={`hud-num text-5xl font-bold mt-1 ${isVictory ? 'text-amber-300' : 'text-slate-50'}`}>
          {hud.score.toLocaleString()}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3 text-center">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Wave</div>
          <div className="hud-num text-xl font-bold text-slate-100 mt-0.5">
            {hud.level}{hud.targetWaves ? `/${hud.targetWaves}` : ''}
          </div>
        </div>
        <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3 text-center">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">WPM</div>
          <div className="hud-num text-xl font-bold text-sky-300 mt-0.5">{hud.wpm}</div>
        </div>
        <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3 text-center">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Accuracy</div>
          <div className="hud-num text-xl font-bold text-emerald-300 mt-0.5">{hud.accuracy}%</div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-3 text-xs text-slate-300 font-mono tabular-nums mb-5">
        <span>{hud.enemiesDestroyed} destroyed</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>{hud.bestCombo}× best streak</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>{Math.round(hud.elapsedSec)}s</span>
      </div>

      {unlockedDefs.length > 0 && (
        <div className="mb-5 rounded-lg bg-amber-500/10 border border-amber-500/30 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300 mb-1.5">
            <Award className="w-4 h-4" />
            Achievements Unlocked
          </div>
          <div className="flex flex-col gap-1">
            {unlockedDefs.map((a) => (
              <div key={a.id} className="text-xs text-slate-200">
                <span className="font-semibold">{a.title}</span>
                <span className="text-slate-400"> — {a.description}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          data-start="true"
          onClick={onPlayAgain}
          className="w-full h-11 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#070B14] font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" />
          {isVictory ? 'Play Again' : 'Try Again'}
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onScoreboard}
            className="h-10 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/40 text-slate-100 font-medium text-sm transition-colors whitespace-nowrap"
          >
            Scoreboard
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="h-10 rounded-lg bg-slate-900/75 hover:bg-slate-800 border border-slate-700/50 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap"
          >
            Main Menu
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

export const SettingsModal: React.FC<{
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
}> = ({ settings, onChange, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(
    typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial on restricted browsers (e.g., iOS Safari / iframe)
    }
  };

  return (
    <ModalShell title="Settings" subtitle="Audio, controls, display, and offline preferences" onClose={onClose} maxWidth="max-w-lg">
      <div className="flex flex-col gap-5">
        {/* Audio Section */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Audio</h3>
            <button
              type="button"
              onClick={() => onChange({ muted: !settings.muted })}
              className={`px-3 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                settings.muted
                  ? 'bg-red-500/15 border-red-400/40 text-red-200'
                  : 'bg-slate-800 border-slate-600/40 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {settings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {settings.muted ? 'Muted' : 'Sound On'}
            </button>
          </div>
          <div className="grid gap-3">
            <label className="flex flex-col gap-1.5 text-sm">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Music Volume</span>
                <span className="font-mono tabular-nums">{Math.round(settings.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) => onChange({ musicVolume: parseFloat(e.target.value) })}
                className="ts-slider w-full"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Sound Effects Volume</span>
                <span className="font-mono tabular-nums">{Math.round(settings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onChange({ sfxVolume: parseFloat(e.target.value) })}
                className="ts-slider w-full"
              />
            </label>
          </div>
        </section>

        <hr className="border-slate-700/40" />

        {/* Mode & Language */}
        <section className="grid sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
              Game Mode
            </span>
            <select
              value={settings.mode}
              onChange={(e) => onChange({ mode: e.target.value as GameMode })}
              className="h-10 rounded-md bg-slate-900 border border-slate-600/45 px-3 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
            >
              {MODE_ORDER.map((m) => (
                <option key={m} value={m}>
                  {MODE_CONFIGS[m].label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
              Word Language
            </span>
            <select
              value={settings.language}
              onChange={(e) => onChange({ language: e.target.value as LanguageCode })}
              className="h-10 rounded-md bg-slate-900 border border-slate-600/45 px-3 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
            >
              {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>
          </label>
        </section>

        {/* Native Keyboard Notice */}
        <section className="rounded-lg bg-slate-900/70 border border-slate-700/40 px-3.5 py-2.5 text-xs text-slate-300 leading-relaxed">
          <span className="font-semibold text-slate-100">Keyboard Input:</span> Uses your physical keyboard on desktop and your device&apos;s default native keyboard (Gboard, Samsung Keyboard, or iOS Keyboard) on mobile.
        </section>

        {/* Graphics & Display */}
        <section className="grid sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
              Graphics Quality
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-slate-900 border border-slate-700/40">
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onChange({ graphicsQuality: q })}
                  className={`h-8 rounded text-xs font-medium capitalize transition-colors ${
                    settings.graphicsQuality === q
                      ? 'bg-sky-500 text-[#070B14] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
              Device Options
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChange({ vibration: !settings.vibration })}
                className={`flex-1 h-10 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                  settings.vibration
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-slate-900 border-slate-700/50 text-slate-400'
                }`}
              >
                Vibration: {settings.vibration ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen"
                className="h-10 px-3 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-600/45 text-slate-200 flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* PWA Install */}
        {!isInstalled && (isInstallable || isIOS) && (
          <section className="pt-3 border-t border-slate-700/40">
            {isInstallable ? (
              <button
                type="button"
                onClick={install}
                className="w-full h-10 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                Install App for Offline Play
              </button>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide((v) => !v)}
                  className="w-full h-10 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 font-medium text-sm transition-colors"
                >
                  Install on iPhone or iPad
                </button>
                {showIOSGuide && (
                  <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                    Tap the Share button in Safari, then choose Add to Home Screen to launch TYPE STRIKE fullscreen and play offline.
                  </p>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </ModalShell>
  );
};

export const ScoreboardModal: React.FC<{
  data: PersistentData;
  onClose: () => void;
}> = ({ data, onClose }) => {
  const [tab, setTab] = useState<'scores' | 'stats' | 'achievements'>('scores');
  const lifetimeAcc =
    data.stats.totalKeystrokes > 0
      ? Math.round((data.stats.totalCorrectChars / data.stats.totalKeystrokes) * 100)
      : 100;

  return (
    <ModalShell title="Scoreboard" subtitle="Local rankings, career stats, and achievements" onClose={onClose} maxWidth="max-w-xl">
      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-700/40 mb-4">
        <button
          type="button"
          onClick={() => setTab('scores')}
          className={`h-9 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'scores' ? 'bg-amber-500 text-[#070B14]' : 'text-slate-300 hover:text-white'
          }`}
        >
          Leaderboard
        </button>
        <button
          type="button"
          onClick={() => setTab('stats')}
          className={`h-9 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'stats' ? 'bg-amber-500 text-[#070B14]' : 'text-slate-300 hover:text-white'
          }`}
        >
          Career Stats
        </button>
        <button
          type="button"
          onClick={() => setTab('achievements')}
          className={`h-9 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'achievements' ? 'bg-amber-500 text-[#070B14]' : 'text-slate-300 hover:text-white'
          }`}
        >
          Badges ({data.achievements.length}/{ACHIEVEMENTS.length})
        </button>
      </div>

      {tab === 'scores' && (
        <div>
          {data.leaderboard.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No completed runs yet. Play a mission to record your first score.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-700/50 uppercase tracking-wider text-[10px]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-2">Mode</th>
                    <th className="py-2 pr-2 text-right">Score</th>
                    <th className="py-2 pr-2 text-right">Wave</th>
                    <th className="py-2 pr-2 text-right">WPM</th>
                    <th className="py-2 text-right">Acc</th>
                  </tr>
                </thead>
                <tbody>
                  {data.leaderboard.map((entry, idx) => (
                    <tr key={entry.id} className="border-b border-slate-800/70 text-slate-200">
                      <td className="py-2.5 pr-2 text-slate-400">{idx + 1}</td>
                      <td className="py-2.5 pr-2 font-sans">{MODE_CONFIGS[entry.mode].shortLabel}</td>
                      <td className="py-2.5 pr-2 text-right font-bold text-amber-300">
                        {entry.score.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-2 text-right">{entry.level}</td>
                      <td className="py-2.5 pr-2 text-right text-sky-300">{entry.wpm}</td>
                      <td className="py-2.5 text-right text-emerald-300">{entry.accuracy}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'stats' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Runs</div>
              <div className="hud-num text-2xl font-bold text-slate-100 mt-0.5">{data.stats.gamesPlayed}</div>
            </div>
            <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Destroyed</div>
              <div className="hud-num text-2xl font-bold text-amber-300 mt-0.5">
                {data.stats.totalWordsDestroyed.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Best WPM</div>
              <div className="hud-num text-2xl font-bold text-sky-300 mt-0.5">{data.stats.bestWpm}</div>
            </div>
            <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Accuracy</div>
              <div className="hud-num text-2xl font-bold text-emerald-300 mt-0.5">{lifetimeAcc}%</div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400 mb-2">
              Mode High Scores & Highest Wave
            </h3>
            <div className="divide-y divide-slate-800/80">
              {MODE_ORDER.map((m) => (
                <div key={m} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-slate-200">{MODE_CONFIGS[m].label}</span>
                  <span className="font-mono text-xs tabular-nums text-slate-300">
                    <span className="text-amber-300 font-bold">
                      {(data.highScores[m] || 0).toLocaleString()}
                    </span>
                    <span className="mx-2 text-slate-600">·</span>
                    <span>Wave {data.unlockedLevels[m] || 1}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'achievements' && (
        <div className="grid sm:grid-cols-2 gap-2.5">
          {ACHIEVEMENTS.map((a) => {
            const unlocked = data.achievements.includes(a.id);
            return (
              <div
                key={a.id}
                className={`rounded-lg border p-3 ${
                  unlocked
                    ? 'bg-amber-500/10 border-amber-500/35'
                    : 'bg-slate-900/55 border-slate-800 opacity-65'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <Trophy className={`w-3.5 h-3.5 ${unlocked ? 'text-amber-300' : 'text-slate-500'}`} />
                  <span>{a.title}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">{a.description}</p>
              </div>
            );
          })}
        </div>
      )}
    </ModalShell>
  );
};

export const HowToPlayModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <ModalShell title="How to Play" subtitle="Controls, targeting rules, and enemy types" onClose={onClose} maxWidth="max-w-lg">
    <div className="flex flex-col gap-4 text-sm text-slate-300 leading-relaxed">
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3">
          <div className="font-semibold text-slate-100 mb-1">1. Target & Fire</div>
          <p className="text-xs text-slate-400">
            Type the first letter of any incoming word to lock onto the closest matching ship. Finish the word to fire a full laser blast.
          </p>
        </div>
        <div className="rounded-lg bg-slate-900/75 border border-slate-700/35 p-3">
          <div className="font-semibold text-slate-100 mb-1">2. Accuracy & Streak</div>
          <p className="text-xs text-slate-400">
            Every clean word boosts your multiplier. Reach 10 consecutive hits to charge an EMP shockwave that strikes the 3 closest threats.
          </p>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400 mb-2">
          Controls
        </h3>
        <div className="divide-y divide-slate-800/80 text-xs">
          <div className="flex justify-between py-1.5">
            <span className="text-slate-400">Type letters & numbers</span>
            <span className="font-mono text-slate-100">Physical or device native keyboard</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span className="text-slate-400">Undo / unlock target</span>
            <span className="font-mono text-slate-100">Backspace</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span className="text-slate-400">Fire EMP or clear lock</span>
            <span className="font-mono text-slate-100">Enter</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span className="text-slate-400">Pause / Resume</span>
            <span className="font-mono text-slate-100">Esc or Pause button</span>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400 mb-2">
          Enemy Vessels
        </h3>
        <div className="flex flex-col gap-1.5 text-xs text-slate-300">
          <div><span className="font-semibold text-amber-300">Scout:</span> Fast interceptors with short words.</div>
          <div><span className="font-semibold text-sky-300">Raider:</span> Weaving corvettes that drift laterally as they descend.</div>
          <div><span className="font-semibold text-emerald-300">Flanker:</span> Stealth delta wings angling across the playfield.</div>
          <div><span className="font-semibold text-red-300">Dreadnought:</span> Armored heavy hulls carrying longer high-value words.</div>
          <div><span className="font-semibold text-amber-200">Carrier Boss:</span> Arrives every 5 waves with 3 shield phases and interceptable missiles.</div>
        </div>
      </div>
    </div>
  </ModalShell>
);
