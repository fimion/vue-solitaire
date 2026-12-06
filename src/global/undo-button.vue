<script setup vapor lang="ts">
import { computed } from "vue";
import { useUndoShortcut } from "@src/utils/useUndoShortcut.js";

interface Props {
  disabled?: boolean;
  shortcut?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  shortcut: true,
});

const emit = defineEmits<{
  undo: [];
}>();

function triggerUndo() {
  if (!props.disabled) {
    emit("undo");
  }
}

const shortcutEnabled = computed(() => props.shortcut && !props.disabled);
useUndoShortcut(triggerUndo, shortcutEnabled);
</script>

<template>
  <button
    type="button"
    class="undo-button"
    :disabled="props.disabled"
    aria-label="Undo last move"
    @click="triggerUndo"
  >
    <slot>Undo</slot>
  </button>
</template>

<style scoped>
.undo-button {
  padding: 5px;
  margin-right: 5px;
  background-color: var(--color-btn);
  border-color: var(--color-btn-border);
}

.undo-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
