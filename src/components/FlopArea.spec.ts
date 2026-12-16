import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { createVaporApp, nextTick, type VaporComponent } from "vue";
import { createPinia, setActivePinia } from "pinia";
import addGlobalComponents from "@global/index.js";
import Card from "@class/Card.ts";
import DeckArea from "./DeckArea.vue";
import FlopArea from "./FlopArea.vue";
import { useDeckStore } from "@stores/deck.js";
import { useFlopStore } from "@stores/flop.js";

const BOARD_STYLES = `
  :root {
    --grid-gap: 2px;
    --card-width: calc(calc(100vw - calc(var(--grid-gap) * 8)) / 7);
    --card-height: calc(var(--card-width) * 1.5);
  }
  html, body {
    margin: 0;
    padding: 0;
  }
  body {
    display: flex;
    flex-flow: column nowrap;
    align-items: center;
  }
  #app {
    margin: 0;
    padding: var(--grid-gap);
    display: grid;
    grid-template-columns: repeat(7, minmax(20px, 100px));
    grid-template-rows: var(--card-height) 1fr;
    grid-gap: var(--grid-gap);
    width: 100%;
    box-sizing: border-box;
  }
  #flop {
    grid-column: 2 / span 2;
    grid-row-start: 1;
  }
`;

describe("FlopArea responsive card sizing", () => {
  let styleEl: HTMLStyleElement;
  let appHost: HTMLElement;
  let deckHost: HTMLElement;
  let flopHost: HTMLElement;
  let deckApp: ReturnType<typeof createVaporApp> | null = null;
  let flopApp: ReturnType<typeof createVaporApp> | null = null;

  beforeEach(() => {
    styleEl = document.createElement("style");
    styleEl.textContent = BOARD_STYLES;
    document.head.append(styleEl);

    appHost = document.createElement("div");
    appHost.id = "app";
    deckHost = document.createElement("div");
    deckHost.id = "deck";
    flopHost = document.createElement("div");
    flopHost.id = "flop";
    appHost.append(deckHost, flopHost);
    document.body.append(appHost);
  });

  afterEach(async () => {
    deckApp?.unmount();
    flopApp?.unmount();
    deckApp = null;
    flopApp = null;
    appHost.remove();
    styleEl.remove();
    await page.viewport(1024, 640);
  });

  it("keeps the revealed waste card the same width as a single card on mobile after pulling all 3 flop cards off", async () => {
    await page.viewport(375, 667);

    const pinia = createPinia();
    setActivePinia(pinia);

    const deckStore = useDeckStore(pinia);
    deckStore.cards = [new Card("A", "S")];
    const flopStore = useFlopStore(pinia);

    deckApp = createVaporApp(DeckArea as VaporComponent);
    addGlobalComponents(deckApp);
    deckApp.use(pinia);
    deckApp.mount(deckHost);

    flopApp = createVaporApp(FlopArea as VaporComponent);
    addGlobalComponents(flopApp);
    flopApp.use(pinia);
    flopApp.mount(flopHost);

    // Two 3-card flops so pulling off the top 3 cards reveals the card underneath.
    flopStore.flopCards([
      new Card("2", "C"),
      new Card("3", "D"),
      new Card("4", "H"),
    ]);
    flopStore.flopCards([
      new Card("5", "S"),
      new Card("6", "C"),
      new Card("7", "D"),
    ]);
    await nextTick();

    const deckCard = await vi.waitFor(() => {
      const el = deckHost.querySelector(".card");
      expect(el).not.toBeNull();
      return el!;
    });
    const deckRect = deckCard.getBoundingClientRect();
    expect(deckRect.width).toBeGreaterThan(20);
    expect(deckRect.width).toBeLessThan(65);

    const initialFlopCards = await vi.waitFor(() => {
      const cards = flopHost.querySelectorAll(".card");
      expect(cards).toHaveLength(3);
      return cards;
    });
    const firstFlopLeft = initialFlopCards[0]!.getBoundingClientRect().left;

    // While flop has 3, 2, and 1 cards, every visible card matches a single column width.
    for (const expectedCount of [3, 2, 1]) {
      const flopCards = flopHost.querySelectorAll(".card");
      expect(flopCards).toHaveLength(expectedCount);
      for (const card of flopCards) {
        const rect = card.getBoundingClientRect();
        expect(rect.width).toBeCloseTo(deckRect.width, 0);
        expect(rect.height).toBeCloseTo(deckRect.height, 0);
      }
      flopStore.popCard();
      await nextTick();
    }

    // Now flop.length === 0 and the top card of flopStore.cards (2♣) is revealed.
    expect(flopStore.flop).toHaveLength(0);
    const revealedCards = flopHost.querySelectorAll<HTMLButtonElement>(".card");
    expect(revealedCards).toHaveLength(1);
    const revealedBtn = revealedCards[0]!;
    const revealedRect = revealedBtn.getBoundingClientRect();

    expect(revealedRect.width).toBeCloseTo(deckRect.width, 0);
    expect(revealedRect.height).toBeCloseTo(deckRect.height, 0);
    expect(revealedRect.left).toBeCloseTo(firstFlopLeft, 0);
    expect(revealedBtn.classList.contains("draggable")).toBe(true);
    expect(revealedBtn.disabled).toBe(false);

    // Pulling off the remaining revealed cards leaves the flop area empty.
    flopStore.popCard();
    flopStore.popCard();
    flopStore.popCard();
    await nextTick();
    expect(flopHost.querySelectorAll(".card")).toHaveLength(0);
  });
});
