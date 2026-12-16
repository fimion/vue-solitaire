<script setup vapor lang="ts">
import { computed } from "vue";
import { useFinalStore } from "@stores/final.js";
import { useGameStore } from "@stores/game.js";
import { FinalStackAction } from "@class/Actions.js";
import { FinalSelection } from "@class/Selections.js";
import { useSelection } from "@components/_common.js";
import type Card from "@class/Card.ts";
import { startPointerDrag } from "@src/utils/dnd.js";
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

const { isDropTarget, dropZoneRef } = useDropTarget({
  canDrop: () =>
    Boolean(
      currentSelection.value && getDropAction().validate(currentSelection.value),
    ),
  onDrop: () => gameStore.moveCards(getDropAction()),
});

function pointerDownHandler(event: PointerEvent) {
  if (deckEmpty.value) {
    return;
  }
  const card = topCard.value;
  startPointerDrag(event, {
    stackSize: 1,
    onStart: () => gameStore.selectCards(new FinalSelection(props.suit, card)),
    onEnd: () => gameStore.selectCards(null),
  });
}
</script>

<template>
  <div :ref="dropZoneRef" class="final-stack">
    <card-stack :class="{ 'drop-target': isDropTarget }">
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
        @pointerdown="pointerDownHandler"
      />
    </card-stack>
  </div>
</template>

<style scoped>
.final-stack {
  height: 100%;
}
</style>
