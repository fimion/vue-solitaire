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
}

export interface DeckResetCommand extends UndoCommand<"deck-reset"> {
  count: number;
  previousFlopCount: number;
}

export interface MoveCardsCommand extends UndoCommand<"move-cards"> {
  from: CardSource;
  to: CardTarget;
  count: number;
}

export type SolitaireUndoCommand =
  | DeckToFlopCommand
  | DeckResetCommand
  | MoveCardsCommand;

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
  "deck-to-flop": ({ count, previousFlopCount }) => {
    const deckStore = useDeckStore();
    const flopStore = useFlopStore();
    const restored = flopStore.undoFlop(count, previousFlopCount);
    deckStore.pushCardsFaceDown(restored);
  },

  "deck-reset": ({ count, previousFlopCount }) => {
    const deckStore = useDeckStore();
    const flopStore = useFlopStore();
    const restored = deckStore.spliceFromEnd(count);
    flopStore.restoreFromDeckReset(restored, previousFlopCount);
  },

  "move-cards": ({ from, to, count }) => {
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
  },
};

export const useHistoryStore = defineStore(
  "history",
  createHistoryStoreOptions<SolitaireUndoCommand>(undoHandlers),
);
