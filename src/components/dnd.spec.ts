import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createVaporApp, type VaporComponent } from "vue";
import { createPinia, setActivePinia } from "pinia";
import addGlobalComponents from "@global/index.js";
import FinalArea from "./FinalArea.vue";
import PlayArea from "./PlayArea.vue";
import { useFinalStore } from "@stores/final.js";
import { usePlayStore } from "@stores/play.js";
import { useGameStore } from "@stores/game.js";

function dispatchDrag(
  target: Element,
  type: "dragstart" | "dragover" | "dragleave" | "drop" | "dragend",
  dataTransfer: DataTransfer,
) {
  const event = new DragEvent(type, {
    bubbles: true,
    cancelable: true,
    dataTransfer,
  });
  target.dispatchEvent(event);
  return event;
}

describe("Native drag and drop (seed 999)", () => {
  let finalHost: HTMLElement;
  let playHost: HTMLElement;
  let portalHost: HTMLElement;
  let finalApp: ReturnType<typeof createVaporApp> | null = null;
  let playApp: ReturnType<typeof createVaporApp> | null = null;

  beforeEach(() => {
    finalHost = document.createElement("div");
    finalHost.id = "final";
    playHost = document.createElement("div");
    playHost.id = "play";
    portalHost = document.createElement("div");
    portalHost.id = "portal";
    document.body.append(finalHost, playHost, portalHost);
  });

  afterEach(() => {
    finalApp?.unmount();
    playApp?.unmount();
    finalApp = null;
    playApp = null;
    finalHost.remove();
    playHost.remove();
    portalHost.remove();
  });

  function mountBoard() {
    const pinia = createPinia();
    setActivePinia(pinia);

    finalApp = createVaporApp(FinalArea as VaporComponent);
    addGlobalComponents(finalApp);
    finalApp.use(pinia);
    finalApp.mount(finalHost);

    playApp = createVaporApp(PlayArea as VaporComponent);
    addGlobalComponents(playApp);
    playApp.use(pinia);
    playApp.mount(playHost);

    return {
      finalStore: useFinalStore(pinia),
      playStore: usePlayStore(pinia),
      gameStore: useGameStore(pinia),
    };
  }

  it("drags A♠ from play stack 6 to Spades final stack and back onto 2♦ in play stack 3", async () => {
    const { finalStore, playStore, gameStore } = mountBoard();

    await gameStore.newGame(999n);

    // 1. Drag A♠ from play stack 6 onto the Spades final stack
    const playAceBtn = await vi.waitFor(() => {
      const btn = playHost.querySelector(
        'button[aria-label="Ace of Spades"]',
      ) as HTMLButtonElement | null;
      expect(btn).not.toBeNull();
      return btn!;
    });
    expect(playAceBtn.getAttribute("draggable")).toBe("true");

    const dt1 = new DataTransfer();
    dispatchDrag(playAceBtn, "dragstart", dt1);
    expect(gameStore.selectedCard?.card).toBe("AS");
    expect(dt1.getData("text/plain")).toBe("AS");

    const spadesIndex = finalStore.suits.indexOf("S");
    const spadesFinalStack = finalHost.querySelectorAll(".card-stack")[
      spadesIndex
    ]!;
    dispatchDrag(spadesFinalStack, "dragover", dt1);
    await vi.waitFor(() => {
      expect(spadesFinalStack.classList.contains("drop-target")).toBe(true);
    });

    dispatchDrag(spadesFinalStack, "drop", dt1);
    dispatchDrag(playAceBtn, "dragend", dt1);

    await vi.waitFor(() => {
      expect(finalStore.stacks.S.map((c) => c.card)).toEqual(["AS"]);
      expect(gameStore.selectedCard).toBeNull();
    });

    // 2. Drag A♠ from the Spades final stack onto 2♦ in play stack 3
    const finalAceBtn = await vi.waitFor(() => {
      const btn = finalHost.querySelector(
        'button[aria-label="Ace of Spades"]',
      ) as HTMLButtonElement | null;
      expect(btn).not.toBeNull();
      return btn!;
    });
    expect(finalAceBtn.getAttribute("draggable")).toBe("true");

    const dt2 = new DataTransfer();
    dispatchDrag(finalAceBtn, "dragstart", dt2);
    expect(gameStore.selectedCard?.card).toBe("AS");

    const playStack3 = playHost.children[3] as HTMLElement;
    const twoOfDiamonds = playStack3.querySelector(
      'button[aria-label="Two of Diamonds"]',
    ) as HTMLButtonElement;
    dispatchDrag(playStack3, "dragover", dt2);
    await vi.waitFor(() => {
      expect(playStack3.classList.contains("drop-target")).toBe(false);
      expect(twoOfDiamonds.classList.contains("drop-target")).toBe(true);
    });

    dispatchDrag(playStack3, "drop", dt2);
    dispatchDrag(finalAceBtn, "dragend", dt2);

    await vi.waitFor(() => {
      expect(finalStore.stacks.S).toHaveLength(0);
      expect(playStore.stacks[3].slice(-2).map((c) => c.card)).toEqual([
        "2D",
        "AS",
      ]);
      expect(gameStore.selectedCard).toBeNull();
    });
  });

  it("rejects invalid drops and clears selection on dragend", async () => {
    const { playStore, gameStore } = mountBoard();

    await gameStore.newGame(999n);

    const playAceBtn = await vi.waitFor(() => {
      const btn = playHost.querySelector(
        'button[aria-label="Ace of Spades"]',
      ) as HTMLButtonElement | null;
      expect(btn).not.toBeNull();
      return btn!;
    });

    const dt = new DataTransfer();
    dispatchDrag(playAceBtn, "dragstart", dt);
    expect(gameStore.selectedCard?.card).toBe("AS");

    // Play stack 0 has 9♦ — invalid target for A♠
    const playStack0 = playHost.children[0] as HTMLElement;
    dispatchDrag(playStack0, "dragover", dt);
    expect(playStack0.classList.contains("drop-target")).toBe(false);

    dispatchDrag(playStack0, "drop", dt);
    expect(playStore.stacks[0].map((c) => c.card)).toEqual(["9D"]);

    dispatchDrag(playAceBtn, "dragend", dt);
    expect(gameStore.selectedCard).toBeNull();
  });
});
