<script setup vapor lang="ts">
import { computed, ref, watch } from "vue";
import { useDeckStore } from "@stores/deck.js";
import { useGameStore } from "@stores/game.js";
import { useHistoryStore } from "@stores/history.js";
import { useScoreStore, type ScoringMode } from "@stores/score.js";
import { buildShareUrl, parseSeedFromSearch } from "@src/utils/shuffle.js";
import DefaultCardFaces from "@template/card-faces/default-card-faces.vue";
import NewGameButton from "@global/new-game-button.vue";
import BaseModal from "@global/base-modal.vue";
import ScoreDisplay from "@global/score-display.vue";
import UndoButton from "@global/undo-button.vue";

const deckStore = useDeckStore();
const gameStore = useGameStore();
const historyStore = useHistoryStore();
const scoreStore = useScoreStore();

const appUpdated = computed(() => gameStore.appUpdated);
const currentSeed = computed(() => deckStore.seed ?? undefined);
const shareUrl = computed(() =>
  buildShareUrl(globalThis.location?.href ?? "http://localhost/", deckStore.seed),
);
const copied = ref(false);

async function copyShareLink() {
  await globalThis.navigator?.clipboard?.writeText(shareUrl.value);
  copied.value = true;
}

function resetCopied() {
  copied.value = false;
}

function undoLastMove() {
  gameStore.undo();
}

const invitedSeed = ref<bigint | null>(parseSeedFromSearch(globalThis.location?.search ?? ""));

function clearSeedFromUrl() {
  if (!globalThis.location || !globalThis.history?.replaceState) return;
  const url = new URL(globalThis.location.href);
  if (url.searchParams.has("seed")) {
    url.searchParams.delete("seed");
    globalThis.history.replaceState({}, "", url);
  }
}

const cardsDrawn = ref(deckStore.cardsDrawn);
const scoringMode = ref<ScoringMode>(scoreStore.mode);

watch(
  () => deckStore.cardsDrawn,
  (value) => {
    cardsDrawn.value = value;
  },
);

watch(
  () => scoreStore.mode,
  (value) => {
    scoringMode.value = value;
  },
);

watch(cardsDrawn, (value, oldValue) => {
  if (value !== deckStore.cardsDrawn) {
    const newName = value === 1 ? "one card" : "three cards";
    const oldName = oldValue === 1 ? "one card" : "three cards";
    const confirm = globalThis.confirm(
      `Changing from dealing ${oldName} to ${newName} will deal a new game. Are you sure?`,
    );
    if (confirm) {
      gameStore.setCardsDrawn(value);
    } else {
      cardsDrawn.value = deckStore.cardsDrawn;
    }
  }
});

const SCORING_MODE_LABELS: Record<ScoringMode, string> = {
  none: "None",
  classic: "Classic",
  vegas: "Vegas",
};

watch(scoringMode, (value, oldValue) => {
  if (value !== scoreStore.mode) {
    const confirmed = globalThis.confirm(
      `Changing scoring from ${SCORING_MODE_LABELS[oldValue]} to ${SCORING_MODE_LABELS[value]} will deal a new game. Are you sure?`,
    );
    if (confirmed) {
      gameStore.setScoringMode(value);
    } else {
      scoringMode.value = scoreStore.mode;
    }
  }
});
</script>
<template>
  <div class="github">
    <a href="https://github.com/fimion/vue-solitaire/">View this on Github</a>
  </div>
  <default-card-faces />
  <div v-if="appUpdated" class="app-updated">
    There is an update! Refresh to load the new version.
  </div>
  <div class="buttons">
    <base-modal>
      <template #activator-text>New</template>
      <form method="dialog">
        <h1>Start A New Game</h1>
        <p>Are you sure you want to start a new game?</p>
        <new-game-button />
        <button>Do Not Start a New Game</button>
      </form>
    </base-modal>
    <base-modal>
      <template #activator-text>Replay</template>
      <form method="dialog">
        <h1>Replay Current Game</h1>
        <p>Are you sure you want to restart the current game?</p>
        <new-game-button :seed="currentSeed"> Replay Game </new-game-button>
        <button>Do Not Replay Game</button>
      </form>
    </base-modal>
    <base-modal @close="resetCopied">
      <template #activator-text>Share</template>
      <form method="dialog">
        <h1>Share Current Game</h1>
        <p>Share this link to play game {{ currentSeed }}:</p>
        <p>
          <input
            type="text"
            readonly
            :value="shareUrl"
            aria-label="Shareable game link"
            class="share-url-input"
          />
        </p>
        <button type="button" @click="copyShareLink">
          {{ copied ? "Copied!" : "Copy Link" }}
        </button>
        <button>Close</button>
      </form>
    </base-modal>
    <base-modal>
      <template #activator-text>Options</template>
      <form method="dialog">
        <h1>Options</h1>
        <p>Options save automatically</p>
        <div class="option-row">
          <label for="cardsDrawn">Number of cards drawn at a time: </label>
          <select id="cardsDrawn" v-model="cardsDrawn" name="cardsDrawn">
            <option :value="1">One</option>
            <option :value="3">Three</option>
          </select>
        </div>
        <div class="option-row">
          <label for="scoringMode">Scoring mode: </label>
          <select id="scoringMode" v-model="scoringMode" name="scoringMode">
            <option value="none">None</option>
            <option value="classic">Classic</option>
            <option value="vegas">Vegas</option>
          </select>
        </div>
        <div>
          <button>Close Options</button>
        </div>
      </form>
    </base-modal>
    <undo-button :disabled="!historyStore.canUndo" @undo="undoLastMove" />
    <score-display
      :show-score="scoreStore.showScore"
      :score="scoreStore.score"
      :formatted-score="scoreStore.formattedScore"
      :moves="scoreStore.moves"
      :best-score="scoreStore.bestScore"
      :formatted-best-score="scoreStore.formattedBestScore"
    />
    <base-modal v-if="invitedSeed !== null" default-open @close="clearSeedFromUrl">
      <template #activator>
        <span><!-- Intentionally left blank --></span>
      </template>
      <form method="dialog">
        <h1>Start Seeded Game</h1>
        <p>
          You've been invited to play game {{ invitedSeed }}. Would you like to start a new game
          with that seed?
        </p>
        <new-game-button :seed="invitedSeed" @confirm="clearSeedFromUrl">
          Start New Game
        </new-game-button>
        <button @click="clearSeedFromUrl">Do Not Start a New Game</button>
      </form>
    </base-modal>
  </div>
</template>
<style scoped>
a,
a:hover,
a:visited,
a:focus,
a:active {
  color: var(--color-white);
  text-decoration: none;
}

.github {
}

.share-url-input {
  width: 100%;
  box-sizing: border-box;
  padding: 5px;
}

.option-row {
  margin-bottom: 0.75rem;
}
</style>
<style>
#header {
  display: flex;
  flex-flow: row-reverse nowrap;
  color: var(--color-white);
  justify-content: space-between;
  align-items: center;
  padding: 5px 10px;
  max-width: 780px;
  width: 100%;
  box-sizing: border-box;
}
</style>
