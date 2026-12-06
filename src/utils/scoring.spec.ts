import { describe, expect, it } from "vitest";
import { createScoreStoreOptions, formatCurrencyScore } from "./scoring.js";

describe("multi-mode scoring engine", () => {
  it("supports None, Classic, and Vegas modes with clamping, currency formatting, and per-mode bestScores", () => {
    const options = createScoreStoreOptions<"none" | "classic" | "vegas">({
      defaultMode: "classic",
      modes: {
        none: { initialScore: 0, minScore: 0, showScore: false },
        classic: { initialScore: 0, minScore: 0, showScore: true },
        vegas: {
          initialScore: -52,
          minScore: null,
          showScore: true,
          format: formatCurrencyScore,
        },
      },
    });
    const state = options.state();

    expect(options.persist).toBe(true);
    expect(state.mode).toBe("classic");
    expect(options.getters.showScore(state)).toBe(true);
    expect(options.getters.formattedScore(state)).toBe("0");
    expect(options.getters.bestScore(state)).toBeNull();

    const clampedDelta = options.actions.applyDelta.call(state, -20);
    expect(clampedDelta).toBe(0);
    expect(state.score).toBe(0);
    expect(state.moves).toBe(1);

    options.actions.revertDelta.call(state, clampedDelta);
    expect(state.score).toBe(0);
    expect(state.moves).toBe(0);

    options.actions.applyDelta.call(state, 10);
    expect(state.score).toBe(10);
    expect(options.getters.bestScore(state)).toBe(10);

    options.actions.setMode.call(state, "vegas");
    expect(state.score).toBe(-52);
    expect(state.moves).toBe(0);
    expect(options.getters.formattedScore(state)).toBe("-$52");
    expect(options.getters.bestScore(state)).toBeNull();

    const vegasGain = options.actions.applyDelta.call(state, 5);
    expect(vegasGain).toBe(5);
    expect(state.score).toBe(-47);
    expect(options.getters.formattedScore(state)).toBe("-$47");
    expect(options.getters.formattedBestScore(state)).toBe("-$47");

    options.actions.revertDelta.call(state, vegasGain);
    expect(state.score).toBe(-52);
    expect(state.moves).toBe(0);

    options.actions.setMode.call(state, "none");
    expect(options.getters.showScore(state)).toBe(false);
    expect(options.actions.applyDelta.call(state, 10)).toBe(0);
    expect(state.moves).toBe(1);
    expect(state.score).toBe(0);
    options.actions.revertDelta.call(state, 0);
    expect(state.moves).toBe(0);

    options.actions.setMode.call(state, "classic");
    expect(options.getters.bestScore(state)).toBe(10);
  });
});
