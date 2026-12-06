import { defineStore } from "pinia";
import EmptyCard from "@class/EmptyCard.js";
import type Card from "@class/Card.ts";

export const useFlopStore = defineStore("flop", {
  state: () => ({
    cards: [] as Card[],
    flop: [] as Card[],
  }),
  getters: {
    topCard(state): Card | EmptyCard {
      const flopLen = state.flop.length;
      const cardsLen = state.cards.length;
      if (flopLen) return state.flop[flopLen - 1];
      if (cardsLen) return state.cards[cardsLen - 1];
      return new EmptyCard();
    },
    getDeck(state): Card[] {
      return [...state.cards, ...state.flop];
    },
  },
  actions: {
    flopCards(newCards: Card[]) {
      const newFlop = [...newCards].reverse().map((e) => {
        e.faceUp = true;
        return e;
      });
      this.cards = this.cards.concat(this.flop);
      this.flop = newFlop;
    },
    returnDeckPromise(): Promise<Card[]> {
      this.cards = this.cards.concat(this.flop);
      this.flop = [];
      this.cards.forEach((e) => { e.faceUp = false; });
      this.cards.reverse();
      const deck = [...this.cards];
      this.cards = [];
      return Promise.resolve(deck);
    },
    resetDeck() {
      this.cards = [];
      this.flop = [];
    },
    popCard() {
      if (this.flop.length) {
        this.flop.pop();
      } else {
        this.cards.pop();
      }
    },
    pushCard(card: Card, toFlopArray: boolean) {
      card.faceUp = true;
      if (toFlopArray) {
        this.flop.push(card);
      } else {
        this.cards.push(card);
      }
    },
    undoFlop(count: number, previousFlopCount: number): Card[] {
      const restoredToDeck = this.flop.splice(
        Math.max(0, this.flop.length - count),
        count,
      );
      restoredToDeck.reverse();
      if (previousFlopCount > 0) {
        const splitIndex = Math.max(0, this.cards.length - previousFlopCount);
        this.flop = this.cards.slice(splitIndex);
        this.cards = this.cards.slice(0, splitIndex);
      } else {
        this.flop = [];
      }
      return restoredToDeck;
    },
    restoreFromDeckReset(cards: Card[], previousFlopCount: number) {
      const restored = [...cards].reverse().map((card) => {
        card.faceUp = true;
        return card;
      });
      const splitIndex = Math.max(0, restored.length - previousFlopCount);
      this.cards = restored.slice(0, splitIndex);
      this.flop = restored.slice(splitIndex);
    },
    newGame() {
      this.resetDeck();
    },
  },
  persist: true,
});
