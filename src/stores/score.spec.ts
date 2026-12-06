import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import Card from "@class/Card.js";
import { FinalStackAction, PlayStackAction } from "@class/Actions.js";
import {
  FinalSelection,
  FlopSelection,
  PlaySelection,
} from "@class/Selections.js";
import { useFinalStore } from "./final.js";
import { useFlopStore } from "./flop.js";
import { useGameStore } from "./game.js";
import { usePlayStore } from "./play.js";
import { useScoreStore } from "./score.js";

function card(suit: "C" | "D" | "H" | "S", rank: Card["rank"], faceUp = true) {
  const c = new Card(rank, suit);
  c.faceUp = faceUp;
  return c;
}

describe("Solitaire scoring integration with undo", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("scores Classic moves accurately and reverses exact points on undo", async () => {
    const gameStore = useGameStore();
    const flopStore = useFlopStore();
    const finalStore = useFinalStore();
    const playStore = usePlayStore();
    const scoreStore = useScoreStore();

    const aceSpades = card("S", "A", true);
    const twoHearts = card("H", "2", true);
    const threeSpades = card("S", "3", true);
    const hiddenNine = card("C", "9", false);
    const redSeven = card("H", "7", true);
    const blackEight = card("S", "8", true);

    flopStore.cards = [twoHearts];
    flopStore.flop = [aceSpades];
    playStore.stacks[0] = [threeSpades];
    playStore.stacks[1] = [hiddenNine, redSeven];
    playStore.stacks[2] = [blackEight];

    gameStore.selectCards(new FlopSelection(aceSpades));
    await gameStore.moveCards(
      new FinalStackAction("S", finalStore.topCard("S") as Card),
    );
    expect(scoreStore.score).toBe(10);
    expect(scoreStore.moves).toBe(1);

    gameStore.selectCards(new FlopSelection(twoHearts));
    await gameStore.moveCards(new PlayStackAction(0, threeSpades));
    expect(scoreStore.score).toBe(15);
    expect(scoreStore.moves).toBe(2);

    gameStore.selectCards(new PlaySelection(1, [redSeven]));
    await gameStore.moveCards(new PlayStackAction(2, blackEight));
    expect(scoreStore.score).toBe(20);
    expect(scoreStore.moves).toBe(3);

    gameStore.selectCards(new FinalSelection("S", aceSpades));
    await gameStore.moveCards(new PlayStackAction(0, twoHearts));
    expect(scoreStore.score).toBe(5);
    expect(scoreStore.moves).toBe(4);
    expect(scoreStore.bestScore).toBe(20);

    await gameStore.undo();
    expect(scoreStore.score).toBe(20);
    expect(scoreStore.moves).toBe(3);

    await gameStore.undo();
    expect(scoreStore.score).toBe(15);
    expect(scoreStore.moves).toBe(2);

    await gameStore.undo();
    expect(scoreStore.score).toBe(10);
    expect(scoreStore.moves).toBe(1);

    await gameStore.undo();
    expect(scoreStore.score).toBe(0);
    expect(scoreStore.moves).toBe(0);

    await gameStore.newGame(42n);
    expect(scoreStore.score).toBe(0);
    expect(scoreStore.moves).toBe(0);
    expect(scoreStore.bestScore).toBe(20);
  });

  it("scores Vegas mode (-$52 buy-in, +$5 to foundation, -$5 off foundation) and None mode (moves only)", async () => {
    const gameStore = useGameStore();
    const flopStore = useFlopStore();
    const finalStore = useFinalStore();
    const playStore = usePlayStore();
    const scoreStore = useScoreStore();

    await gameStore.setScoringMode("vegas");
    expect(scoreStore.score).toBe(-52);
    expect(scoreStore.formattedScore).toBe("-$52");
    expect(scoreStore.showScore).toBe(true);

    const aceSpades = card("S", "A", true);
    const twoHearts = card("H", "2", true);
    const threeSpades = card("S", "3", true);
    flopStore.cards = [twoHearts];
    flopStore.flop = [aceSpades];
    playStore.stacks[0] = [threeSpades];

    gameStore.selectCards(new FlopSelection(aceSpades));
    await gameStore.moveCards(
      new FinalStackAction("S", finalStore.topCard("S") as Card),
    );
    expect(scoreStore.score).toBe(-47);
    expect(scoreStore.formattedScore).toBe("-$47");
    expect(scoreStore.moves).toBe(1);

    gameStore.selectCards(new FlopSelection(twoHearts));
    await gameStore.moveCards(new PlayStackAction(0, threeSpades));
    expect(scoreStore.score).toBe(-47);
    expect(scoreStore.moves).toBe(2);

    gameStore.selectCards(new FinalSelection("S", aceSpades));
    await gameStore.moveCards(new PlayStackAction(0, twoHearts));
    expect(scoreStore.score).toBe(-52);
    expect(scoreStore.moves).toBe(3);

    await gameStore.undo();
    expect(scoreStore.score).toBe(-47);
    expect(scoreStore.moves).toBe(2);

    await gameStore.setScoringMode("none");
    expect(scoreStore.showScore).toBe(false);
    expect(scoreStore.moves).toBe(0);
  });
});
