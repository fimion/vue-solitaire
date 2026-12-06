import { defineStore } from "pinia";
import type Card from "@class/Card.ts";
import {
  CardFlopAction,
  DeckResetAction,
  FinalStackAction,
  PlayStackAction,
  type BaseAction,
} from "@class/Actions.ts";
import {
  DeckResetSelection,
  DeckSelection,
  FinalSelection,
  FlopSelection,
  PlaySelection,
  type BaseSelection,
} from "@class/Selections.ts";
import {
  createHistoryStoreOptions,
  type UndoCommand,
  type UndoHandlers,
} from "@src/utils/history.js";
import { useDeckStore } from "./deck.js";
import { useFinalStore } from "./final.js";
import { useFlopStore } from "./flop.js";
import { usePlayStore } from "./play.js";
import {
  CLASSIC_SCORE_RULES,
  VEGAS_SCORE_RULES,
  useScoreStore,
  type ScoringMode,
} from "./score.js";

export type CardSource =
  | { zone: "flop"; fromFlopArray: boolean }
  | { zone: "play"; stack: number; flippedCard: boolean }
  | { zone: "final"; suit: string };

export type CardTarget =
  | { zone: "play"; stack: number }
  | { zone: "final"; suit: string };

export interface DeckToFlopCommand extends UndoCommand<"deck-to-flop"> {
  count: number;
  previousFlopCount: number;
  scoreDelta?: number;
}

export interface DeckResetCommand extends UndoCommand<"deck-reset"> {
  count: number;
  previousFlopCount: number;
  scoreDelta?: number;
}

export interface MoveCardsCommand extends UndoCommand<"move-cards"> {
  from: CardSource;
  to: CardTarget;
  count: number;
  scoreDelta?: number;
}

export type SolitaireUndoCommand =
  | DeckToFlopCommand
  | DeckResetCommand
  | MoveCardsCommand;

/**
 * Calculates the raw point delta for a move command under the active scoring mode.
 */
export function calculateMovePoints(
  command: SolitaireUndoCommand,
  mode: ScoringMode = "classic",
): number {
  if (mode === "none") {
    return 0;
  }

  if (mode === "vegas") {
    if (command.type !== "move-cards") {
      return 0;
    }
    if (command.from.zone === "flop" && command.to.zone === "final") {
      return VEGAS_SCORE_RULES.flopToFinal;
    }
    if (command.from.zone === "play" && command.to.zone === "final") {
      return VEGAS_SCORE_RULES.playToFinal;
    }
    if (command.from.zone === "final" && command.to.zone === "play") {
      return VEGAS_SCORE_RULES.finalToPlay;
    }
    return 0;
  }

  if (command.type === "deck-to-flop") {
    return 0;
  }
  if (command.type === "deck-reset") {
    return CLASSIC_SCORE_RULES.deckReset;
  }

  let points = 0;
  if (command.from.zone === "flop" && command.to.zone === "play") {
    points += CLASSIC_SCORE_RULES.flopToPlay;
  } else if (command.from.zone === "flop" && command.to.zone === "final") {
    points += CLASSIC_SCORE_RULES.flopToFinal;
  } else if (command.from.zone === "play" && command.to.zone === "final") {
    points += CLASSIC_SCORE_RULES.playToFinal;
  } else if (command.from.zone === "final" && command.to.zone === "play") {
    points += CLASSIC_SCORE_RULES.finalToPlay;
  }

  if (command.from.zone === "play" && command.from.flippedCard) {
    points += CLASSIC_SCORE_RULES.turnOverPlayCard;
  }

  return points;
}

/**
 * Captures the minimal serializable delta for a validated move
 * BEFORE the move mutates the stores.
 */
export function captureUndoCommand(
  selection: BaseSelection,
  action: BaseAction,
): SolitaireUndoCommand | null {
  if (selection.cards.length === 0) {
    return null;
  }

  const flopStore = useFlopStore();

  if (
    selection instanceof DeckSelection &&
    action instanceof CardFlopAction
  ) {
    return {
      type: "deck-to-flop",
      count: selection.cards.length,
      previousFlopCount: flopStore.flop.length,
    };
  }

  if (
    selection instanceof DeckResetSelection &&
    action instanceof DeckResetAction
  ) {
    return {
      type: "deck-reset",
      count: selection.cards.length,
      previousFlopCount: flopStore.flop.length,
    };
  }

  let from: CardSource | null = null;
  if (selection instanceof FlopSelection) {
    from = {
      zone: "flop",
      fromFlopArray: flopStore.flop.length > 0,
    };
  } else if (selection instanceof PlaySelection) {
    const playStore = usePlayStore();
    from = {
      zone: "play",
      stack: selection.stack,
      flippedCard: playStore.willFlipOnSplice(selection.stack, selection.cards),
    };
  } else if (selection instanceof FinalSelection) {
    from = {
      zone: "final",
      suit: selection.suit,
    };
  }

  let to: CardTarget | null = null;
  if (action instanceof PlayStackAction) {
    to = {
      zone: "play",
      stack: action.stack,
    };
  } else if (action instanceof FinalStackAction) {
    to = {
      zone: "final",
      suit: action.stack,
    };
  }

  if (!from || !to) {
    return null;
  }

  return {
    type: "move-cards",
    from,
    to,
    count: selection.cards.length,
  };
}

const undoHandlers: UndoHandlers<SolitaireUndoCommand> = {
  "deck-to-flop": ({ count, previousFlopCount, scoreDelta }) => {
    const deckStore = useDeckStore();
    const flopStore = useFlopStore();
    const restored = flopStore.undoFlop(count, previousFlopCount);
    deckStore.pushCardsFaceDown(restored);
    useScoreStore().revertDelta(scoreDelta ?? 0, { countMove: true });
  },

  "deck-reset": ({ count, previousFlopCount, scoreDelta }) => {
    const deckStore = useDeckStore();
    const flopStore = useFlopStore();
    const restored = deckStore.spliceFromEnd(count);
    flopStore.restoreFromDeckReset(restored, previousFlopCount);
    useScoreStore().revertDelta(scoreDelta ?? 0, { countMove: true });
  },

  "move-cards": ({ from, to, count, scoreDelta }) => {
    const playStore = usePlayStore();
    const finalStore = useFinalStore();
    const flopStore = useFlopStore();

    let movedCards: Card[] = [];
    if (to.zone === "play") {
      movedCards = playStore.popCards(to.stack, count);
    } else if (to.zone === "final") {
      const card = finalStore.takeTopCard(to.suit);
      if (card) {
        movedCards = [card];
      }
    }

    if (movedCards.length === 0) {
      return;
    }

    if (from.zone === "play") {
      playStore.restoreCards(from.stack, movedCards, from.flippedCard);
    } else if (from.zone === "flop") {
      const card = movedCards[0];
      if (card) {
        flopStore.pushCard(card, from.fromFlopArray);
      }
    } else if (from.zone === "final") {
      const card = movedCards[0];
      if (card) {
        finalStore.pushCard(from.suit, card);
      }
    }

    useScoreStore().revertDelta(scoreDelta ?? 0, { countMove: true });
  },
};

export const useHistoryStore = defineStore(
  "history",
  createHistoryStoreOptions<SolitaireUndoCommand>(undoHandlers),
);
