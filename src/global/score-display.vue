<script setup vapor lang="ts">
import { computed } from "vue";

interface Props {
  score: number;
  formattedScore?: string;
  showScore?: boolean;
  moves?: number;
  bestScore?: number | null;
  formattedBestScore?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  formattedScore: undefined,
  showScore: true,
  moves: undefined,
  bestScore: undefined,
  formattedBestScore: undefined,
});

const displayScore = computed(() => props.formattedScore ?? String(props.score));
const displayBest = computed(() => {
  if (props.formattedBestScore !== undefined) {
    return props.formattedBestScore;
  }
  if (props.bestScore !== undefined && props.bestScore !== null) {
    return String(props.bestScore);
  }
  return null;
});
</script>

<template>
  <div class="score-display" aria-live="polite">
    <span v-if="props.showScore" class="score-item">
      <span class="score-label">Score:</span>
      <strong class="score-value">{{ displayScore }}</strong>
    </span>
    <span v-if="props.moves !== undefined" class="score-item">
      <span class="score-label">Moves:</span>
      <strong class="score-value">{{ props.moves }}</strong>
    </span>
    <span v-if="props.showScore && displayBest !== null" class="score-item">
      <span class="score-label">Best:</span>
      <strong class="score-value">{{ displayBest }}</strong>
    </span>
  </div>
</template>

<style scoped>
.score-display {
  position: fixed;
  bottom: max(0.75rem, env(safe-area-inset-bottom));
  left: max(0.75rem, env(safe-area-inset-left));
  z-index: 10;
  display: flex;
  flex-flow: row wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.35rem 0.65rem;
  border-radius: 6px;
  background-color: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(4px);
  font-size: 0.9rem;
  color: var(--color-white);
  pointer-events: none;
}

.score-item {
  display: inline-flex;
  align-items: baseline;
  gap: 0.25rem;
}

.score-label {
  opacity: 0.85;
}
</style>
