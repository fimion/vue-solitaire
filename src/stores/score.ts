import { defineStore } from "pinia";
import {
  createScoreStoreOptions,
  formatCurrencyScore,
  type ScoreRuleTable,
} from "@src/utils/scoring.js";

export type ScoringMode = "none" | "classic" | "vegas";

export const CLASSIC_SCORE_RULES = {
  flopToPlay: 5,
  flopToFinal: 10,
  playToFinal: 10,
  turnOverPlayCard: 5,
  finalToPlay: -15,
  deckReset: -20,
} as const satisfies ScoreRuleTable;

export const VEGAS_SCORE_RULES = {
  flopToFinal: 5,
  playToFinal: 5,
  finalToPlay: -5,
} as const satisfies ScoreRuleTable;

export const useScoreStore = defineStore(
  "score",
  createScoreStoreOptions<ScoringMode>({
    defaultMode: "classic",
    modes: {
      none: {
        initialScore: 0,
        minScore: 0,
        showScore: false,
      },
      classic: {
        initialScore: 0,
        minScore: 0,
        showScore: true,
      },
      vegas: {
        initialScore: -52,
        minScore: null,
        showScore: true,
        format: formatCurrencyScore,
      },
    },
  }),
);
