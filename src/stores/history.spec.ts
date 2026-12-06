import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import Card from "@class/Card.js";
import {
  CardFlopAction,
  DeckResetAction,
  FinalStackAction,
  PlayStackAction,
} from "@class/Actions.js";
import {
  DeckResetSelection,
  DeckSelection,
  FinalSelection,
  FlopSelection,
  PlaySelection,
} from "@class/Selections.js";
import { useDeckStore } from "./deck.js";
import { useFinalStore } from "./final.js";
import { useFlopStore } from "./flop.js";
import { useGameStore } from "./game.js";
import { useHistoryStore } from "./history.js";
import { usePlayStore } from "./play.js";

function card(suit: "C" | "D" | "H" | "S", rank: Card["rank"], faceUp = true) {
  const c = new Card(rank, suit);
  c.faceUp = faceUp;
  return c;
}

describe("Solitaire piece-by-piece undo history", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("undoes deck-to-flop draws and restores previous flop windows and face-down deck order", async () => {
    const gameStore = useGameStore();
    const deckStore = useDeckStore();
    const flopStore = useFlopStore();
    const historyStore = useHistoryStore();

    deckStore.cardsDrawn = 3;
    deckStore.cards = [
      card("C", "A", false),
      card("C", "2", false),
      card("C", "3", false),
      card("C", "4", false),
      card("C", "5", false),
      card("C", "6", false),
    ];

    gameStore.selectCards(new DeckSelection(deckStore.nextFlop));
    await gameStore.moveCards(new CardFlopAction());

    gameStore.selectCards(new DeckSelection(deckStore.nextFlop));
    await gameStore.moveCards(new CardFlopAction());

    expect(deckStore.cards).toHaveLength(0);
    expect(flopStore.cards.map((c) => c.card)).toEqual(["6C", "5C", "4C"]);
    expect(flopStore.flop.map((c) => c.card)).toEqual(["3C", "2C", "AC"]);
    expect(historyStore.undoCount).toBe(2);

    await gameStore.undo();
    expect(deckStore.cards.map((c) => ({ card: c.card, faceUp: c.faceUp }))).toEqual([
      { card: "AC", faceUp: false },
      { card: "2C", faceUp: false },
      { card: "3C", faceUp: false },
    ]);
    expect(flopStore.cards).toHaveLength(0);
    expect(flopStore.flop.map((c) => c.card)).toEqual(["6C", "5C", "4C"]);

    await gameStore.undo();
    expect(deckStore.cards.map((c) => ({ card: c.card, faceUp: c.faceUp }))).toEqual([
      { card: "AC", faceUp: false },
      { card: "2C", faceUp: false },
      { card: "3C", faceUp: false },
      { card: "4C", faceUp: false },
      { card: "5C", faceUp: false },
      { card: "6C", faceUp: false },
    ]);
    expect(flopStore.cards).toHaveLength(0);
    expect(flopStore.flop).toHaveLength(0);
    expect(historyStore.canUndo).toBe(false);
  });

  it("undoes deck reset cleanly and ignores empty deck resets", async () => {
    const gameStore = useGameStore();
    const deckStore = useDeckStore();
    const flopStore = useFlopStore();
    const historyStore = useHistoryStore();

    gameStore.selectCards(new DeckResetSelection(flopStore.getDeck));
    await gameStore.moveCards(new DeckResetAction());
    expect(historyStore.canUndo).toBe(false);

    flopStore.cards = [card("H", "2", true)];
    flopStore.flop = [card("H", "3", true), card("H", "4", true)];

    gameStore.selectCards(new DeckResetSelection(flopStore.getDeck));
    await gameStore.moveCards(new DeckResetAction());

    expect(deckStore.cards.map((c) => c.card)).toEqual(["4H", "3H", "2H"]);
    expect(flopStore.cards).toHaveLength(0);
    expect(flopStore.flop).toHaveLength(0);

    historyStore.entries = JSON.parse(JSON.stringify(historyStore.entries));

    await gameStore.undo();
    expect(deckStore.cards).toHaveLength(0);
    expect(flopStore.cards.map((c) => ({ card: c.card, faceUp: c.faceUp }))).toEqual([
      { card: "2H", faceUp: true },
    ]);
    expect(flopStore.flop.map((c) => ({ card: c.card, faceUp: c.faceUp }))).toEqual([
      { card: "3H", faceUp: true },
      { card: "4H", faceUp: true },
    ]);
  });

  it("undoes tableau moves and restores auto-flipped face-down cards accurately", async () => {
    const gameStore = useGameStore();
    const playStore = usePlayStore();

    const hidden = card("C", "9", false);
    const redSeven = card("H", "7", true);
    const blackSix = card("S", "6", true);
    const blackEight = card("S", "8", true);

    playStore.stacks[0] = [hidden, redSeven, blackSix];
    playStore.stacks[1] = [blackEight];

    gameStore.selectCards(new PlaySelection(0, [redSeven, blackSix]));
    await gameStore.moveCards(new PlayStackAction(1, blackEight));

    expect(playStore.stacks[0]?.map((c) => ({ card: c.card, faceUp: c.faceUp }))).toEqual([
      { card: "9C", faceUp: true },
    ]);
    expect(playStore.stacks[1]?.map((c) => c.card)).toEqual(["8S", "7H", "6S"]);

    await gameStore.undo();
    expect(playStore.stacks[0]?.map((c) => ({ card: c.card, faceUp: c.faceUp }))).toEqual([
      { card: "9C", faceUp: false },
      { card: "7H", faceUp: true },
      { card: "6S", faceUp: true },
    ]);
    expect(playStore.stacks[1]?.map((c) => c.card)).toEqual(["8S"]);
  });

  it("does not unflip a tableau card that was already face-up before the move", async () => {
    const gameStore = useGameStore();
    const playStore = usePlayStore();

    const visibleNine = card("C", "9", true);
    const redSeven = card("H", "7", true);
    const blackEight = card("S", "8", true);

    playStore.stacks[0] = [visibleNine, redSeven];
    playStore.stacks[1] = [blackEight];

    gameStore.selectCards(new PlaySelection(0, [redSeven]));
    await gameStore.moveCards(new PlayStackAction(1, blackEight));

    await gameStore.undo();
    expect(playStore.stacks[0]?.map((c) => ({ card: c.card, faceUp: c.faceUp }))).toEqual([
      { card: "9C", faceUp: true },
      { card: "7H", faceUp: true },
    ]);
  });

  it("undoes moves involving flop and final foundation stacks and clears history on newGame", async () => {
    const gameStore = useGameStore();
    const flopStore = useFlopStore();
    const finalStore = useFinalStore();
    const playStore = usePlayStore();
    const historyStore = useHistoryStore();

    const aceSpades = card("S", "A", true);
    const twoHearts = card("H", "2", true);
    flopStore.cards = [twoHearts];
    flopStore.flop = [aceSpades];

    gameStore.selectCards(new FlopSelection(aceSpades));
    await gameStore.moveCards(
      new FinalStackAction("S", finalStore.topCard("S") as Card),
    );
    expect(finalStore.stacks.S.map((c) => c.card)).toEqual(["AS"]);
    expect(flopStore.flop).toHaveLength(0);

    const threeSpades = card("S", "3", true);
    playStore.stacks[0] = [threeSpades];
    gameStore.selectCards(new FlopSelection(twoHearts));
    await gameStore.moveCards(new PlayStackAction(0, threeSpades));
    expect(flopStore.cards).toHaveLength(0);
    expect(playStore.stacks[0]?.map((c) => c.card)).toEqual(["3S", "2H"]);

    gameStore.selectCards(new FinalSelection("S", aceSpades));
    await gameStore.moveCards(new PlayStackAction(0, twoHearts));
    expect(finalStore.stacks.S).toHaveLength(0);
    expect(playStore.stacks[0]?.map((c) => c.card)).toEqual(["3S", "2H", "AS"]);

    await gameStore.undo();
    expect(finalStore.stacks.S.map((c) => c.card)).toEqual(["AS"]);
    expect(playStore.stacks[0]?.map((c) => c.card)).toEqual(["3S", "2H"]);

    await gameStore.undo();
    expect(flopStore.cards.map((c) => c.card)).toEqual(["2H"]);
    expect(flopStore.flop).toHaveLength(0);
    expect(playStore.stacks[0]?.map((c) => c.card)).toEqual(["3S"]);

    await gameStore.undo();
    expect(finalStore.stacks.S).toHaveLength(0);
    expect(flopStore.flop.map((c) => c.card)).toEqual(["AS"]);
    expect(flopStore.cards.map((c) => c.card)).toEqual(["2H"]);

    historyStore.push({ type: "deck-to-flop", count: 1, previousFlopCount: 0 });
    expect(historyStore.canUndo).toBe(true);
    await gameStore.newGame(12345n);
    expect(historyStore.canUndo).toBe(false);
  });
});
