<script setup vapor lang="ts">
import { computed } from "vue";
import { useFinalStore } from "@stores/final.js";
import { useGameStore } from "@stores/game.js";
import { FinalStackAction } from "@class/Actions.js";
import { FinalSelection } from "@class/Selections.js";
import { useSelection } from "@components/_common.js";
import type Card from "@class/Card.ts";
import { startCardDrag } from "@src/utils/dnd.js";
import { useDropTarget } from "@src/utils/useDropTarget.js";

const props = defineProps({
  suit: {
    type: String,
    required: true,
  },
});

const finalStore = useFinalStore();
const gameStore = useGameStore();
const { isSelected: checkIsSelected, currentSelection } = useSelection();

const topCard = computed(() => finalStore.topCard(props.suit) as Card);
const deckEmpty = computed(() => finalStore.deckEmpty(props.suit));

function handleClick() {
  if (gameStore.selectedCard) {
    gameStore.moveCards(
      new FinalStackAction(props.suit, topCard.value),
    );
  } else if (!deckEmpty.value) {
    gameStore.selectCards(new FinalSelection(props.suit, topCard.value));
  }
}

function isSelected(card) {
  return checkIsSelected(card);
}

function getDropAction() {
  return new FinalStackAction(props.suit, topCard.value);
}

const { isDropTarget, onDragOver, onDragLeave, onDrop } = useDropTarget({
  canDrop: () =>
    Boolean(
      currentSelection.value && getDropAction().validate(currentSelection.value),
    ),
  onDrop: () => gameStore.moveCards(getDropAction()),
});

function dragStartHandler(event: DragEvent) {
  if (deckEmpty.value) {
    event.preventDefault();
    return;
  }
  gameStore.selectCards(new FinalSelection(props.suit, topCard.value));
  startCardDrag(event, topCard.value.card);
}

function dragEndHandler() {
  gameStore.selectCards(null);
}
</script>

<template>
  <card-stack
    :class="{ 'drop-target': isDropTarget }"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <card-holder v-if="deckEmpty" @click="handleClick">
      <base-svg>
        <use
          :xlink:href="'#' + suit + 'W'"
          class="placeholder"
          x="0"
          y="25"
          height="100"
          width="100"
        />
      </base-svg>
    </card-holder>
    <playing-card
      v-else
      :card="topCard"
      :is-selected="isSelected(topCard)"
      :draggable="true"
      @click="handleClick"
      @dragstart="dragStartHandler"
      @dragend="dragEndHandler"
    />
  </card-stack>
</template>

<style scoped></style>
