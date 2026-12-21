import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { CornerDownLeft, Keyboard, Zap } from 'lucide-react';

export interface NativeTypingInputHandle {
  focus: () => void;
  blur: () => void;
  getInputElement: () => HTMLInputElement | null;
}

interface NativeTypingInputProps {
  lockedWord: string | null;
  lockedTyped: number;
  lastKeyError?: boolean;
  empReady?: boolean;
  disabled?: boolean;
  autoFocusOnMount?: boolean;
  placeholder?: string;
  onChar: (char: string) => void;
  onBackspace: () => void;
  onEnter: () => void;
  onEscape?: () => void;
}

/**
 * Real HTML <input> wired directly to the typing engine so Android (Gboard, Samsung Keyboard)
 * and iOS Safari open the device's actual native keyboard with zero custom virtual keys.
 *
 * Uses common-prefix diffing on onChange (deferring during IME composition) so characters
 * and backspaces fire exactly once across mobile keyboards and desktop physical keyboards.
 */
export const NativeTypingInput = forwardRef<NativeTypingInputHandle, NativeTypingInputProps>(
  (
    {
      lockedWord,
      lockedTyped,
      lastKeyError = false,
      empReady = false,
      disabled = false,
      autoFocusOnMount = false,
      placeholder = 'Tap here to type...',
      onChar,
      onBackspace,
      onEnter,
      onEscape,
    },
    ref
  ) => {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const composingRef = useRef(false);
    const [focused, setFocused] = useState(false);

    // Authoritative prefix coming from the game engine
    const enginePrefix = lockedWord ? lockedWord.slice(0, lockedTyped) : '';
    const [draftValue, setDraftValue] = useState(enginePrefix);
    const prevValueRef = useRef(enginePrefix);

    // Keep input synchronized with engine state (word complete, unlock, rejected key, or keyboard reopen)
    useEffect(() => {
      if (composingRef.current) return;
      if (prevValueRef.current !== enginePrefix) {
        if (lastKeyError) {
          prevValueRef.current = enginePrefix;
          setDraftValue(enginePrefix);
          return;
        }
        const timer = window.setTimeout(() => {
          if (composingRef.current) return;
          if (prevValueRef.current !== enginePrefix) {
            prevValueRef.current = enginePrefix;
            setDraftValue(enginePrefix);
          }
        }, 80);
        return () => window.clearTimeout(timer);
      }
    }, [enginePrefix, lastKeyError, draftValue]);

    useImperativeHandle(ref, () => ({
      focus: () => {
        const el = inputRef.current;
        if (!el || disabled) return;
        try {
          el.focus({ preventScroll: true });
        } catch {
          el.focus();
        }
      },
      blur: () => {
        inputRef.current?.blur();
      },
      getInputElement: () => inputRef.current,
    }));

    // Focus once when the match begins (never on a recurring timer so we don't steal focus)
    useEffect(() => {
      if (!autoFocusOnMount || disabled) return;
      const timer = window.setTimeout(() => {
        const el = inputRef.current;
        if (!el) return;
        try {
          el.focus({ preventScroll: true });
        } catch {
          el.focus();
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }, [autoFocusOnMount, disabled]);

    const applyDiff = (nextRaw: string) => {
      const prev = prevValueRef.current;
      // Ignore identical updates to prevent duplicate character processing
      if (nextRaw === prev) return;

      let common = 0;
      const minLen = Math.min(prev.length, nextRaw.length);
      while (common < minLen && prev[common] === nextRaw[common]) {
        common += 1;
      }

      const deletions = prev.length - common;
      const added = nextRaw.slice(common);

      for (let i = 0; i < deletions; i++) {
        onBackspace();
      }

      for (let i = 0; i < added.length; i++) {
        const ch = added[i];
        if (/^[a-zA-Z0-9]$/.test(ch)) {
          onChar(ch);
        }
      }

      // Sync buffer reference immediately so rapid successive bursts diff accurately
      prevValueRef.current = nextRaw;
      setDraftValue(nextRaw);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      if (composingRef.current) {
        setDraftValue(next);
        return;
      }
      applyDiff(next);
    };

    const handleCompositionStart = () => {
      composingRef.current = true;
    };

    const handleCompositionEnd = (e: React.CompositionEvent<HTMLInputElement>) => {
      composingRef.current = false;
      applyDiff(e.currentTarget.value);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      // Allow Ctrl/Cmd shortcuts (e.g. mute) to bubble up cleanly
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onEscape?.();
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onEnter();
        return;
      }

      // Only trigger backspace manually when input is empty (otherwise onChange handles deletion once)
      if (e.key === 'Backspace' && e.currentTarget.value.length === 0) {
        e.preventDefault();
        e.stopPropagation();
        onBackspace();
        return;
      }

      // Prevent global typing shortcuts from double-handling keys typed inside this real input
      if (e.key.length === 1 || e.key === 'Backspace' || e.key === ' ') {
        e.stopPropagation();
      }
    };

    return (
      <div
        className="w-full shrink-0 bg-[#070B14]/95 border-t border-slate-700/60 px-2.5 py-2 safe-pb"
        onClick={() => {
          if (!disabled && document.activeElement !== inputRef.current) {
            try {
              inputRef.current?.focus({ preventScroll: true });
            } catch {
              inputRef.current?.focus();
            }
          }
        }}
      >
        <div className="mx-auto max-w-2xl flex items-center gap-2">
          {/* Native Focusable Input Container */}
          <div
            className={`relative flex-1 min-w-0 flex items-center h-11 rounded-lg bg-[#0C1424] border px-3 transition-colors ${
              lastKeyError
                ? 'border-rose-500/80 ring-1 ring-rose-500/40'
                : focused
                ? 'border-amber-400/80'
                : 'border-slate-600/50'
            }`}
          >
            <Keyboard
              className={`w-4 h-4 shrink-0 mr-2 ${
                focused ? 'text-amber-300' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />

            {/* Visual highlighted target readout behind the real caret/input */}
            <div className="relative flex-1 min-w-0 h-full flex items-center">
              {lockedWord && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center font-mono text-[16px] tracking-wider whitespace-nowrap overflow-hidden"
                >
                  <span className="text-emerald-400 font-bold">
                    {lockedWord.slice(0, lockedTyped)}
                  </span>
                  <span className="text-amber-300 font-bold underline decoration-amber-400 underline-offset-4">
                    {lockedWord.slice(lockedTyped, lockedTyped + 1)}
                  </span>
                  <span className="text-slate-400 font-medium">
                    {lockedWord.slice(lockedTyped + 1)}
                  </span>
                </div>
              )}

              <input
                ref={inputRef}
                data-testid="native-typing-input"
                type="text"
                inputMode="text"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="go"
                disabled={disabled}
                value={draftValue}
                onChange={handleChange}
                onCompositionStart={handleCompositionStart}
                onCompositionEnd={handleCompositionEnd}
                onKeyDown={handleKeyDown}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder={lockedWord ? '' : placeholder}
                aria-label="Type enemy word"
                className={`relative w-full h-full bg-transparent border-0 outline-none font-mono text-[16px] tracking-wider ${
                  lockedWord ? 'text-transparent caret-amber-300' : 'text-slate-100 caret-amber-300'
                } placeholder:text-slate-500`}
              />
            </div>
          </div>

          {/* Action key: EMP when ready, Clear Lock when locked */}
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onEnter();
              if (!disabled) {
                try {
                  inputRef.current?.focus({ preventScroll: true });
                } catch {
                  inputRef.current?.focus();
                }
              }
            }}
            aria-label={empReady ? 'Fire EMP' : lockedWord ? 'Clear target' : 'Action'}
            className={`h-11 px-3.5 rounded-lg border font-display font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              empReady
                ? 'bg-sky-500/25 border-sky-400 text-sky-200 hover:bg-sky-500/35'
                : lockedWord
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-200 hover:bg-amber-500/25'
                : 'bg-slate-800/90 border-slate-600/45 text-slate-400'
            }`}
          >
            {empReady ? <Zap className="w-4 h-4" /> : <CornerDownLeft className="w-4 h-4" />}
            <span>{empReady ? 'EMP' : 'CLR'}</span>
          </button>
        </div>
      </div>
    );
  }
);

NativeTypingInput.displayName = 'NativeTypingInput';
