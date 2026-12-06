import { ref } from "vue";

export interface UseDropTargetConfig {
  /** Returns true when the currently dragged selection can legally drop here. */
  canDrop: () => boolean;
  /** Executes the drop move when a valid selection is dropped here. */
  onDrop: () => void | Promise<void>;
}

/**
 * Manages native HTML5 dragover/dragleave/drop state for a solitaire drop zone
 * with flicker-free child containment checks and native move cursor feedback.
 */
export function useDropTarget(config: UseDropTargetConfig) {
  const isDropTarget = ref(false);

  function onDragOver(event: DragEvent) {
    if (config.canDrop()) {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }
      isDropTarget.value = true;
    } else {
      isDropTarget.value = false;
    }
  }

  function onDragLeave(event: DragEvent) {
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    isDropTarget.value = false;
  }

  async function onDrop(event: DragEvent) {
    isDropTarget.value = false;
    if (config.canDrop()) {
      event.preventDefault();
      await config.onDrop();
    }
  }

  return {
    isDropTarget,
    onDragOver,
    onDragLeave,
    onDrop,
  };
}
