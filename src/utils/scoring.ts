/**
 * Multi-mode, per-game isolated scoring system for solitaire.
 *
 * Each game creates its own persisted Pinia score store via
 * `createScoreStoreOptions` with a unique store ID and one or more named
 * scoring modes (e.g. `none`, `classic`, `vegas`).
 *
 * `applyDelta` returns the exact clamped delta applied so undo history entries
 * can record it and pass it to `revertDelta` without free-point exploits.
 */

export interface ScoreModeConfig {
  /** Starting score on a new game (e.g. 0 for Classic, -52 for Vegas). */
  initialScore?: number;
  /** Optional minimum score floor (e.g. 0). Pass `null` for unbounded scores. */
  minScore?: number | null;
  /** Whether this mode tracks and displays a score (set `false` for "none" mode). */
  showScore?: boolean;
  /** Optional formatter for displaying score values (e.g. currency for Vegas). */
  format?: (value: number) => string;
}

export interface MultiModeScoreStoreConfig<TMode extends string = string> {
  defaultMode: TMode;
  modes: Record<TMode, ScoreModeConfig>;
}

export interface ScoreDeltaOptions {
  /** Whether this scoring event counts as a player move (default: true). */
  countMove?: boolean;
}

export interface ScoreStoreState<TMode extends string = string> {
  mode: TMode;
  score: number;
  moves: number;
  bestScores: Partial<Record<TMode, number>>;
}

export type ScoreRuleTable<TEvent extends string = string> = Record<
  TEvent,
  number
>;

/**
 * Formats an integer currency score (e.g. -52 -> "-$52", 15 -> "$15").
 */
export function formatCurrencyScore(value: number): string {
  return value < 0 ? `-$${Math.abs(value)}` : `$${value}`;
}

/**
 * Builds Pinia store options for an isolated, persisted, multi-mode score store.
 */
export function createScoreStoreOptions<TMode extends string>(
  config: MultiModeScoreStoreConfig<TMode>,
) {
  function getModeConfig(
    mode: TMode,
  ): Required<Omit<ScoreModeConfig, "format">> & {
    format?: (value: number) => string;
  } {
    const modeConfig = config.modes[mode] ?? config.modes[config.defaultMode];
    return {
      initialScore: modeConfig.initialScore ?? 0,
      minScore: modeConfig.minScore === undefined ? 0 : modeConfig.minScore,
      showScore: modeConfig.showScore ?? true,
      format: modeConfig.format,
    };
  }

  const defaultConfig = getModeConfig(config.defaultMode);

  return {
    state: (): ScoreStoreState<TMode> => ({
      mode: config.defaultMode,
      score: defaultConfig.initialScore,
      moves: 0,
      bestScores: {},
    }),
    getters: {
      showScore(state: ScoreStoreState<TMode>): boolean {
        return getModeConfig(state.mode).showScore;
      },
      bestScore(state: ScoreStoreState<TMode>): number | null {
        const best = state.bestScores[state.mode];
        return best === undefined ? null : best;
      },
      formattedScore(state: ScoreStoreState<TMode>): string {
        const modeConfig = getModeConfig(state.mode);
        return modeConfig.format
          ? modeConfig.format(state.score)
          : String(state.score);
      },
      formattedBestScore(state: ScoreStoreState<TMode>): string | null {
        const best = state.bestScores[state.mode];
        if (best === undefined) {
          return null;
        }
        const modeConfig = getModeConfig(state.mode);
        return modeConfig.format ? modeConfig.format(best) : String(best);
      },
    },
    actions: {
      applyDelta(
        this: ScoreStoreState<TMode>,
        delta: number,
        options: ScoreDeltaOptions = {},
      ): number {
        const countMove = options.countMove ?? true;
        const modeConfig = getModeConfig(this.mode);

        if (countMove) {
          this.moves += 1;
        }

        if (!modeConfig.showScore) {
          return 0;
        }

        const rawNext = this.score + delta;
        const nextScore =
          modeConfig.minScore !== null
            ? Math.max(modeConfig.minScore, rawNext)
            : rawNext;
        const appliedDelta = nextScore - this.score;

        this.score = nextScore;

        const currentBest = this.bestScores[this.mode];
        if (
          this.score > modeConfig.initialScore &&
          (currentBest === undefined || this.score > currentBest)
        ) {
          this.bestScores[this.mode] = this.score;
        }

        return appliedDelta;
      },

      revertDelta(
        this: ScoreStoreState<TMode>,
        appliedDelta: number,
        options: ScoreDeltaOptions = {},
      ): void {
        const countMove = options.countMove ?? true;
        const modeConfig = getModeConfig(this.mode);

        if (modeConfig.showScore) {
          const rawPrev = this.score - appliedDelta;
          this.score =
            modeConfig.minScore !== null
              ? Math.max(modeConfig.minScore, rawPrev)
              : rawPrev;
        }

        if (countMove) {
          this.moves = Math.max(0, this.moves - 1);
        }
      },

      setMode(this: ScoreStoreState<TMode>, mode: TMode): void {
        this.mode = mode;
        const modeConfig = getModeConfig(mode);
        this.score = modeConfig.initialScore;
        this.moves = 0;
      },

      reset(this: ScoreStoreState<TMode>): void {
        const modeConfig = getModeConfig(this.mode);
        this.score = modeConfig.initialScore;
        this.moves = 0;
      },
    },
    persist: true as const,
  };
}
