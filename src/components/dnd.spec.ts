import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createVaporApp, nextTick, type VaporComponent } from "vue";
import { createPinia, setActivePinia } from "pinia";
import addGlobalComponents from "@global/index.js";
import FinalArea from "./FinalArea.vue";
import PlayArea from "./PlayArea.vue";
import { useFinalStore } from "@stores/final.js";
import { usePlayStore } from "@stores/play.js";
import { useGameStore } from "@stores/game.js";

function centerOf(el: Element) {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function firePointer(
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  target: EventTarget,
  x: number,
  y: number,
  pointerId = 1,
) {
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId,
      pointerType: "mouse",
      isPrimary: true,
      bubbles: true,
      composed: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
    }),
  );
}

describe("Pointer drag and drop (seed 999)", () => {
  let boardHost: HTMLElement;
  let finalHost: HTMLElement;
  let playHost: HTMLElement;
  let portalHost: HTMLElement;
  let spacer: HTMLElement;
  let finalApp: ReturnType<typeof createVaporApp> | null = null;
  let playApp: ReturnType<typeof createVaporApp> | null = null;

  beforeEach(() => {
    boardHost = document.createElement("div");
    boardHost.className = "board-harness";
    finalHost = document.createElement("div");
    finalHost.id = "final";
    // The real board grid gives the final row a definite height; without
    // it, CardStack's `height: 100%` collapses and the zone has no box.
    finalHost.style.height = "150px";
    playHost = document.createElement("div");
    playHost.id = "play";
    portalHost = document.createElement("div");
    portalHost.id = "portal";
    boardHost.append(finalHost, playHost);
    document.body.append(boardHost, portalHost);

    // Extra scroll room below the board so drop points stay outside the
    // controller's edge auto-scroll band.
    spacer = document.createElement("div");
    spacer.className = "test-scroll-spacer";
    spacer.style.height = "1200px";
    document.body.append(spacer);
    boardHost.scrollIntoView({ block: "center" });
  });

  afterEach(() => {
    // Safety net: cancel any drag leaked by a failed assertion mid-gesture.
    firePointer("pointercancel", document.body, 0, 0);
    finalApp?.unmount();
    playApp?.unmount();
    finalApp = null;
    playApp = null;
    boardHost.remove();
    portalHost.remove();
    spacer.remove();
    window.scrollTo(0, 0);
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
    expect(playAceBtn.classList.contains("draggable")).toBe(true);

    const aceRect = playAceBtn.getBoundingClientRect();
    firePointer("pointerdown", playAceBtn, aceRect.left + 10, aceRect.top + 10);
    firePointer(
      "pointermove",
      document.body,
      aceRect.left + 40,
      aceRect.top + 40,
    );

    expect(gameStore.selectedCard?.card).toBe("AS");

    const spadesIndex = finalStore.suits.indexOf("S");
    const spadesFinalStack = finalHost.querySelectorAll(".card-stack")[
      spadesIndex
    ]!;
    const spadesTarget = centerOf(spadesFinalStack);
    firePointer("pointermove", document.body, spadesTarget.x, spadesTarget.y);

    await vi.waitFor(() => {
      expect(spadesFinalStack.classList.contains("drop-target")).toBe(true);
    });

    firePointer("pointerup", document.body, spadesTarget.x, spadesTarget.y);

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
    expect(finalAceBtn.classList.contains("draggable")).toBe(true);

    const finalRect = finalAceBtn.getBoundingClientRect();
    firePointer(
      "pointerdown",
      finalAceBtn,
      finalRect.left + 10,
      finalRect.top + 10,
    );
    firePointer(
      "pointermove",
      document.body,
      finalRect.left + 40,
      finalRect.top + 40,
    );

    expect(gameStore.selectedCard?.card).toBe("AS");

    const playStack3 = playHost.children[3] as HTMLElement;
    const twoOfDiamonds = playStack3.querySelector(
      'button[aria-label="Two of Diamonds"]',
    ) as HTMLButtonElement;
    const stack3Target = centerOf(twoOfDiamonds);
    firePointer("pointermove", document.body, stack3Target.x, stack3Target.y);

    await vi.waitFor(() => {
      expect(playStack3.classList.contains("drop-target")).toBe(false);
      expect(twoOfDiamonds.classList.contains("drop-target")).toBe(true);
    });

    firePointer("pointerup", document.body, stack3Target.x, stack3Target.y);

    await vi.waitFor(() => {
      expect(finalStore.stacks.S).toHaveLength(0);
      expect(playStore.stacks[3].slice(-2).map((c) => c.card)).toEqual([
        "2D",
        "AS",
      ]);
      expect(gameStore.selectedCard).toBeNull();
    });
  });

  it("rejects invalid drops and clears selection when the drag ends", async () => {
    const { playStore, gameStore } = mountBoard();

    await gameStore.newGame(999n);

    const playAceBtn = await vi.waitFor(() => {
      const btn = playHost.querySelector(
        'button[aria-label="Ace of Spades"]',
      ) as HTMLButtonElement | null;
      expect(btn).not.toBeNull();
      return btn!;
    });

    const aceRect = playAceBtn.getBoundingClientRect();
    firePointer("pointerdown", playAceBtn, aceRect.left + 10, aceRect.top + 10);
    firePointer(
      "pointermove",
      document.body,
      aceRect.left + 40,
      aceRect.top + 40,
    );
    expect(gameStore.selectedCard?.card).toBe("AS");

    // Play stack 0 has 9♦ — invalid target for A♠
    const playStack0 = playHost.children[0] as HTMLElement;
    const stack0Target = centerOf(playStack0);
    firePointer("pointermove", document.body, stack0Target.x, stack0Target.y);
    await nextTick();
    expect(playStack0.querySelector(".drop-target")).toBeNull();

    firePointer("pointerup", document.body, stack0Target.x, stack0Target.y);

    await vi.waitFor(() => {
      expect(playStore.stacks[0].map((c) => c.card)).toEqual(["9D"]);
      expect(gameStore.selectedCard).toBeNull();
    });
  });
});
