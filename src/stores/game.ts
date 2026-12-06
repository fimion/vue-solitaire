import { defineStore } from "pinia";
import { useDeckStore } from "./deck.js";
import { useFlopStore } from "./flop.js";
import { useFinalStore } from "./final.js";
import {
  calculateMovePoints,
  captureUndoCommand,
  useHistoryStore,
} from "./history.js";
import { usePlayStore } from "./play.js";
import { useScoreStore, type ScoringMode } from "./score.js";
import type { BaseAction } from "@class/Actions.ts";
import type { BaseSelection } from "@class/Selections.ts";
import type { Seed } from "@src/utils/shuffle.js";

export const useGameStore = defineStore("game", {
  state: () => ({
    currentSelection: null as BaseSelection | null,
    appUpdated: false,
  }),
  getters: {
    selectedCard(state): import("@class/Card.ts").default | null {
      if (state.currentSelection && state.currentSelection.cards.length) {
        return state.currentSelection.cards[0];
      }
      return null;
    },
  },
  actions: {
    preInit() {
      this.appUpdated = false;
    },
    postInit() {},
    selectCards(selection: BaseSelection | null) {
      this.currentSelection = selection;
    },
    async moveCards(Action: BaseAction) {
      if (this.currentSelection) {
        if (Action.validate(this.currentSelection)) {
          const undoCommand = captureUndoCommand(this.currentSelection, Action);
          if (Action.action) {
            await Action.action(this.currentSelection.cards);
          }
          if (this.currentSelection?.cleanUp) {
            await this.currentSelection.cleanUp(this.currentSelection.cards);
          }
          if (undoCommand) {
            const scoreStore = useScoreStore();
            const points = calculateMovePoints(undoCommand, scoreStore.mode);
            undoCommand.scoreDelta = scoreStore.applyDelta(points, {
              countMove: true,
            });
            useHistoryStore().push(undoCommand);
          }
        }
        this.currentSelection = null;
      }
    },
    async undo(): Promise<boolean> {
      this.currentSelection = null;
      return useHistoryStore().undo();
    },
    markAppUpdated() {
      this.appUpdated = true;
    },
    async newGame(seed?: Seed) {
      this.currentSelection = null;
      const deckStore = useDeckStore();
      const flopStore = useFlopStore();
      const finalStore = useFinalStore();
      const playStore = usePlayStore();
      const historyStore = useHistoryStore();
      const scoreStore = useScoreStore();

      historyStore.clear();
      scoreStore.reset();
      finalStore.newGame();
      playStore.newGame();
      flopStore.newGame();
      deckStore.newGame(seed);
      await playStore.initPlayArea();
    },
    async replayGame() {
      const deckStore = useDeckStore();
      return this.newGame(deckStore.seed ?? undefined);
    },
    setCardsDrawn(value: number) {
      const deckStore = useDeckStore();
      deckStore.cardsDrawn = value;
      return this.newGame();
    },
    setScoringMode(mode: ScoringMode) {
      const scoreStore = useScoreStore();
      scoreStore.setMode(mode);
      return this.newGame();
    },
  },
  persist: {
    pick: ["appUpdated"],
  },
});
