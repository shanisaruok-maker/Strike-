import { useCallback, useEffect, useRef, useState } from 'react';
import { HelpCircle, Settings, Trophy, Users, Volume2, VolumeX, WifiOff } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { MultiplayerHub } from './components/MultiplayerHub';
import {
  EndRunModal,
  HowToPlayModal,
  PauseModal,
  ScoreboardModal,
  SettingsModal,
} from './components/Modals';
import { TitleEmblem } from './components/TitleEmblem';
import { NativeTypingInput, type NativeTypingInputHandle } from './components/NativeTypingInput';
import { MODE_CONFIGS, MODE_ORDER } from './game/engineLogic';
import { TypeStrikeEngine } from './game/gameEngine';
import {
  loadPersistentData,
  recordRunResult,
  savePersistentData,
} from './game/storage';
import type {
  GameMode,
  GameSettings,
  HudSnapshot,
  PersistentData,
} from './game/types';
import { useMultiplayer } from './hooks/useMultiplayer';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useVisualViewport } from './hooks/useVisualViewport';

type OverlayPanel = 'none' | 'settings' | 'scoreboard' | 'howto';

function createInitialHud(mode: GameMode, highScore: number): HudSnapshot {
  const cfg = MODE_CONFIGS[mode];
  return {
    screen: 'title',
    mode,
    score: 0,
    highScore,
    level: 1,
    targetWaves: cfg.targetWaves,
    waveProgress: 0,
    lives: cfg.startingLives,
    maxLives: cfg.startingLives,
    accuracy: 100,
    wpm: 0,
    combo: 0,
    bestCombo: 0,
    enemiesDestroyed: 0,
    remainingTime: cfg.timeLimitSec,
    elapsedSec: 0,
    empCharge: 0,
    empReady: false,
    lockedWord: null,
    lockedTyped: 0,
    lastKeyError: false,
    warningActive: false,
    levelBanner: null,
    isNewBest: false,
    unlockedAchievements: [],
    correctChars: 0,
    totalKeystrokes: 0,
    damageTaken: 0,
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TypeStrikeEngine | null>(null);

  const [saveData, setSaveData] = useState<PersistentData>(() => loadPersistentData());
  const saveDataRef = useRef<PersistentData>(saveData);
  saveDataRef.current = saveData;

  const [hud, setHud] = useState<HudSnapshot>(() =>
    createInitialHud(saveData.settings.mode, saveData.highScores[saveData.settings.mode] || 0)
  );
  const typingInputRef = useRef<NativeTypingInputHandle | null>(null);
  const vv = useVisualViewport();
  const [overlay, setOverlay] = useState<OverlayPanel>('none');
  const [runOutcome, setRunOutcome] = useState<{
    isVictory: boolean;
    isNewBest: boolean;
    newAchievements: string[];
  }>({ isVictory: false, isNewBest: false, newAchievements: [] });

  const [inMultiplayer, setInMultiplayer] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get('room') || params.get('multiplayer') === '1');
  });
  const [initialRoomCode, setInitialRoomCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const code = new URLSearchParams(window.location.search).get('room');
    return code ? code.trim().toUpperCase().slice(0, 8) : null;
  });

  const isOnline = useOnlineStatus();
  const mp = useMultiplayer(inMultiplayer);

  const overlayRef = useRef<OverlayPanel>(overlay);
  overlayRef.current = overlay;

  const screenRef = useRef(hud.screen);
  screenRef.current = hud.screen;

  const inMultiplayerRef = useRef(inMultiplayer);
  inMultiplayerRef.current = inMultiplayer;

  useEffect(() => {
    engineRef.current?.setSuspended(inMultiplayer);
  }, [inMultiplayer]);

  // Mount Canvas engine once; React UI updates never reset the canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const initial = saveDataRef.current;
    const engine = new TypeStrikeEngine(
      canvas,
      initial.settings,
      initial.highScores,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onRunComplete: (snapshot, isVictory) => {
          const { next, isNewBest, newAchievements } = recordRunResult(
            saveDataRef.current,
            snapshot,
            isVictory
          );
          setSaveData(next);
          engine.updateSettings(next.settings, next.highScores);
          setRunOutcome({ isVictory, isNewBest, newAchievements });
        },
      }
    );
    engineRef.current = engine;
    if (inMultiplayerRef.current) {
      engine.setSuspended(true);
    }

    // Support ?autostart=1 for instant gameplay launch
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame(initial.settings.mode);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSaveData((prev) => {
      const next: PersistentData = {
        ...prev,
        settings: { ...prev.settings, ...patch },
      };
      savePersistentData(next);
      engineRef.current?.updateSettings(next.settings, next.highScores);
      return next;
    });
  }, []);

  const startGame = useCallback((modeOverride?: GameMode) => {
    setOverlay('none');
    setRunOutcome({ isVictory: false, isNewBest: false, newAchievements: [] });
    if (document.activeElement instanceof HTMLElement && document.activeElement.tagName !== 'INPUT') {
      document.activeElement.blur();
    }
    engineRef.current?.startGame(modeOverride ?? saveDataRef.current.settings.mode);
    // Focus real typing input once when restarting directly from an active session
    window.setTimeout(() => {
      typingInputRef.current?.focus();
    }, 30);
  }, []);

  const handleToggleMute = useCallback(() => {
    updateSettings({ muted: !saveDataRef.current.settings.muted });
  }, [updateSettings]);

  // Unified global keyboard listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (inMultiplayerRef.current) return;
      const engine = engineRef.current;
      if (!engine) return;

      // Do not steal typing inside native form elements (e.g. settings select/range)
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') {
          setOverlay('none');
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (overlayRef.current !== 'none') {
          setOverlay('none');
        } else if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          engine.togglePause();
        }
        return;
      }

      if (overlayRef.current !== 'none') return;

      const screen = screenRef.current;

      if (screen === 'title' || screen === 'gameover' || screen === 'victory') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startGame();
        }
        return;
      }

      if (screen === 'paused') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          engine.resumeGame();
        }
        return;
      }

      if (screen !== 'playing') return;

      // Ctrl/Cmd shortcuts while playing
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        engine.handleBackspace();
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        engine.handleEnter();
        return;
      }

      if (e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key)) {
        e.preventDefault();
        engine.handleCharInput(e.key);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      engineRef.current?.setPointerPosition(e.clientX, e.clientY);
    };

    const onVisibility = () => {
      // Do NOT auto-pause on blur (keeps background screenshots clean),
      // just silence any stray audio glitches safely.
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointermove', onPointerMove);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handleToggleMute, startGame]);

  const currentMode = saveData.settings.mode;
  const currentModeCfg = MODE_CONFIGS[currentMode];
  const currentBest = saveData.highScores[currentMode] || 0;

  const viewportStyle =
    !inMultiplayer && hud.screen === 'playing' && vv.height
      ? {
          height: `${vv.height}px`,
          transform: vv.offsetTop ? `translateY(${vv.offsetTop}px)` : undefined,
        }
      : undefined;

  return (
    <div
      style={viewportStyle}
      className="relative w-full h-[100dvh] flex flex-col bg-[#070B14] overflow-hidden"
    >
      {/* Main Canvas Stage (hidden while Multiplayer Hub/Arena is mounted) */}
      <div
        className={`relative flex-1 min-h-0 w-full overflow-hidden ${inMultiplayer ? 'hidden' : ''}`}
        onClick={() => {
          if (hud.screen === 'playing' && overlay === 'none') {
            typingInputRef.current?.focus();
          }
        }}
      >
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className="block w-full h-full touch-none"
        />

        {/* Active Gameplay Perimeter HUD */}
        {hud.screen === 'playing' && (
          <GameHud
            hud={hud}
            muted={saveData.settings.muted}
            onToggleMute={handleToggleMute}
            onPause={() => engineRef.current?.pauseGame()}
            onRestart={() => startGame()}
            onTriggerEmp={() => engineRef.current?.triggerEmp()}
          />
        )}

        {/* Title Screen Shell (live parallax space backdrop visible behind negative space) */}
        {hud.screen === 'title' && (
          <div className="absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 md:p-8 safe-pt safe-pb">
            {/* Subtle top utility row: High score text + Mute icon */}
            <div className="flex items-center justify-between">
              <div className="text-xs font-mono tabular-nums text-slate-300/90">
                <span>Best</span>
                <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
                <span className="text-amber-300 font-bold">{currentBest.toLocaleString()}</span>
                <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
                <span className="text-slate-400">{currentModeCfg.label}</span>
              </div>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={saveData.settings.muted ? 'Unmute audio' : 'Mute audio'}
                className="w-10 h-10 rounded-md bg-[#0C1424]/85 border border-slate-600/35 text-slate-200 hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                {saveData.settings.muted ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Focal Title Centerpiece */}
            <div className="flex flex-col items-center text-center my-auto max-w-2xl mx-auto w-full px-2">
              <TitleEmblem />
              <p className="mt-2 text-sm sm:text-base text-slate-300/90 max-w-md text-balance">
                Defend orbital space by typing fast and accurately.
              </p>

              {/* Mode Selector (interactive segmented buttons) */}
              <div
                className="mt-6 w-full max-w-xl grid grid-cols-3 sm:grid-cols-6 gap-1.5 p-1.5 rounded-lg bg-[#0B1220]/88 border border-slate-600/30"
                role="radiogroup"
                aria-label="Select game mode"
              >
                {MODE_ORDER.map((modeId) => {
                  const active = modeId === currentMode;
                  return (
                    <button
                      key={modeId}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => updateSettings({ mode: modeId })}
                      className={`h-9 rounded-md text-xs font-semibold transition-colors whitespace-nowrap px-1.5 ${
                        active
                          ? 'bg-amber-500 text-[#070B14]'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      {MODE_CONFIGS[modeId].shortLabel}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-400 min-h-[18px]">
                {currentModeCfg.description}
              </p>

              {/* Primary CTAs */}
              <div className="mt-5 flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  data-start="true"
                  onClick={() => startGame()}
                  className="w-full sm:w-auto h-12 px-10 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-[#070B14] font-display font-bold text-xl tracking-[0.08em] uppercase shadow-[0_8px_32px_rgba(245,158,11,0.32)] transition-all whitespace-nowrap"
                >
                  Start Game
                </button>
                <button
                  type="button"
                  data-multiplayer="true"
                  onClick={() => {
                    engineRef.current?.returnToTitle();
                    setOverlay('none');
                    setInMultiplayer(true);
                  }}
                  className="w-full sm:w-auto h-12 px-7 rounded-lg bg-[#0C182D]/95 hover:bg-sky-500/20 border border-sky-400/50 active:scale-[0.98] text-sky-200 font-display font-bold text-xl tracking-[0.08em] uppercase flex items-center justify-center gap-2 transition-all whitespace-nowrap"
                >
                  <Users className="w-5 h-5 text-sky-300" />
                  Multiplayer
                </button>
              </div>

              {/* Clean Secondary Navigation Buttons */}
              <div className="mt-5 flex items-center justify-center gap-5 sm:gap-7 text-xs sm:text-sm font-medium text-slate-300">
                <button
                  type="button"
                  onClick={() => setOverlay('howto')}
                  className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap py-1.5"
                >
                  <HelpCircle className="w-4 h-4 text-slate-400" />
                  How to Play
                </button>
                <button
                  type="button"
                  onClick={() => setOverlay('scoreboard')}
                  className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap py-1.5"
                >
                  <Trophy className="w-4 h-4 text-slate-400" />
                  Scoreboard
                </button>
                <button
                  type="button"
                  onClick={() => setOverlay('settings')}
                  className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap py-1.5"
                >
                  <Settings className="w-4 h-4 text-slate-400" />
                  Settings
                </button>
              </div>
            </div>

            {/* Quiet borderless control hint in bottom safe margin */}
            <div className="flex items-center justify-center text-[11px] sm:text-xs text-slate-400/90 font-mono text-center">
              <span>Type to lock & fire</span>
              <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
              <span>Backspace undo</span>
              <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
              <span>Enter EMP</span>
              <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
              <span>Esc pause</span>
            </div>
          </div>
        )}
      </div>

      {/* Real Native Keyboard Input Bar (opens device default keyboard on mobile) */}
      {hud.screen === 'playing' && !inMultiplayer && (
        <NativeTypingInput
          ref={typingInputRef}
          lockedWord={hud.lockedWord}
          lockedTyped={hud.lockedTyped}
          lastKeyError={hud.lastKeyError}
          empReady={hud.empReady}
          autoFocusOnMount={true}
          placeholder="Tap here to type..."
          onChar={(ch) => engineRef.current?.handleCharInput(ch)}
          onBackspace={() => engineRef.current?.handleBackspace()}
          onEnter={() => engineRef.current?.handleEnter()}
          onEscape={() => engineRef.current?.togglePause()}
        />
      )}

      {/* Pause Modal */}
      {hud.screen === 'paused' && overlay === 'none' && (
        <PauseModal
          hud={hud}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => startGame()}
          onOpenSettings={() => setOverlay('settings')}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Victory / Game Over Modal */}
      {(hud.screen === 'victory' || hud.screen === 'gameover') && overlay === 'none' && (
        <EndRunModal
          hud={hud}
          isVictory={runOutcome.isVictory}
          isNewBest={runOutcome.isNewBest}
          newAchievements={runOutcome.newAchievements}
          onPlayAgain={() => startGame()}
          onScoreboard={() => setOverlay('scoreboard')}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Secondary Overlays */}
      {overlay === 'settings' && (
        <SettingsModal
          settings={saveData.settings}
          onChange={updateSettings}
          onClose={() => setOverlay('none')}
        />
      )}
      {overlay === 'scoreboard' && (
        <ScoreboardModal data={saveData} onClose={() => setOverlay('none')} />
      )}
      {overlay === 'howto' && (
        <HowToPlayModal onClose={() => setOverlay('none')} />
      )}

      {/* Multiplayer Hub & Arena Shell */}
      {inMultiplayer && (
        <div className="absolute inset-0 z-40">
          <MultiplayerHub
            mp={mp}
            settings={saveData.settings}
            initialRoomCode={initialRoomCode}
            onToggleMute={handleToggleMute}
            onBackToSolo={() => {
              setInitialRoomCode(null);
              setInMultiplayer(false);
              if (window.location.search.includes('room=')) {
                window.history.replaceState({}, '', window.location.pathname);
              }
            }}
          />
        </div>
      )}

      {/* Subtle Offline Notice */}
      {!isOnline && (
        <div className="fixed bottom-3 left-3 z-50 flex items-center gap-1.5 rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-medium text-[#070B14] shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline mode active</span>
        </div>
      )}
    </div>
  );
}
