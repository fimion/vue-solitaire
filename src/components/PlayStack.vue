<script setup vapor lang="ts">
import { computed } from "vue";
import { usePlayStore } from "@stores/play.js";
import { useFinalStore } from "@stores/final.js";
import { useGameStore } from "@stores/game.js";
import {
  PlayStackAction,
  FinalStackAction,
  ClearSelectionAction, BaseAction,
} from "@class/Actions.js";
import {BaseSelection, PlaySelection} from "@class/Selections.js";
import EmptyCard from "@class/EmptyCard.js";
import { useSelection } from "./_common.js";
import Card from "@class/Card.ts";
import { startCardDrag } from "@src/utils/dnd.js";
import { useDropTarget } from "@src/utils/useDropTarget.js";

const props = defineProps({
  stack: {
    type: Number,
    required: true,
  },
});

const playStore = usePlayStore();
const finalStore = useFinalStore();
const gameStore = useGameStore();
const { isSelected: checkIsSelected, currentSelection } = useSelection();

const cards = computed(() => playStore.stacks[props.stack]);
const bottomCard = computed(() => {
  if (cards.value.length) {
    return cards.value[cards.value.length - 1];
  }
  return null;
});

const selectedCard = computed(() => gameStore.selectedCard);

function moveCards(action: BaseAction) {
  gameStore.moveCards(action);
}

function selectCards(selection: BaseSelection) {
  gameStore.selectCards(selection);
}

function cardDisabled(card: Card) {
  return !card.faceUp;
}

function getFinalStackTopCard(suit: string) {
  return finalStore.topCard(suit) as import("@class/Card.ts").default;
}

function emptyClickHandler() {
  if (selectedCard.value) {
    moveCards(new PlayStackAction(props.stack, new EmptyCard()));
  }
}

function clickHandler(card) {
  if (selectedCard.value) {
    if (card.card === bottomCard.value.card) {
      moveCards(new PlayStackAction(props.stack, card));
    } else {
      moveCards(new ClearSelectionAction());
    }
  } else {
    if (card.faceUp) {
      const index = cards.value.indexOf(card),
        selection = cards.value.slice(index);
      selectCards(new PlaySelection(props.stack, selection));
    }
  }
}

function dblClickHandler(card) {
  if (bottomCard.value.card === card.card) {
    selectCards(new PlaySelection(props.stack, [card]));
    moveCards(new FinalStackAction(card.suit, getFinalStackTopCard(card.suit)));
  }
}

function isSelected(card: Card) {
  return checkIsSelected(card);
}

function getDropAction() {
  return new PlayStackAction(props.stack, bottomCard.value ?? new EmptyCard());
}

const { isDropTarget, onDragOver, onDragLeave, onDrop } = useDropTarget({
  canDrop: () =>
    Boolean(
      currentSelection.value && getDropAction().validate(currentSelection.value),
    ),
  onDrop: () => gameStore.moveCards(getDropAction()),
});

function dragStartHandler(event: DragEvent, card: Card) {
  if (!card.faceUp) {
    event.preventDefault();
    return;
  }
  const index = cards.value.findIndex((c) => c.card === card.card);
  if (index === -1) {
    event.preventDefault();
    return;
  }
  const draggedCards = cards.value.slice(index);
  selectCards(new PlaySelection(props.stack, draggedCards));
  startCardDrag(event, card.card, draggedCards.length);
}

function dragEndHandler() {
  gameStore.selectCards(null);
}
</script>

<template>
  <div @dragover="onDragOver" @dragleave="onDragLeave" @drop="onDrop">
    <card-holder
      v-if="cards.length === 0"
      :class="{ 'drop-target': isDropTarget }"
      @click="emptyClickHandler"
    >
      <base-svg />
    </card-holder>
    <vertical-spread v-else>
      <playing-card
        v-for="card in cards"
        :key="card.card"
        :class="{ 'drop-target': isDropTarget && bottomCard?.card === card.card }"
        :card="card"
        :is-selected="isSelected(card)"
        :disabled="cardDisabled(card)"
        :draggable="card.faceUp"
        @click="clickHandler(card)"
        @dblclick="dblClickHandler(card)"
        @dragstart="dragStartHandler($event, card)"
        @dragend="dragEndHandler"
      />
    </vertical-spread>
  </div>
</template>

<style scoped></style>
