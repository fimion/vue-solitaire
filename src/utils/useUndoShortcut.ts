import { useEventListener } from "@vueuse/core";
import { toValue, type MaybeRefOrGetter } from "vue";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  return (
    tagName === "INPUT" ||
    tagName === "TEXTAREA" ||
    tagName === "SELECT" ||
    target.isContentEditable
  );
}

/**
 * Registers a Ctrl+Z / Cmd+Z keyboard shortcut for undo while the component is mounted.
 * Returns a stop function to manually deregister the listener if needed.
 */
export function useUndoShortcut(
  onUndo: () => void,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useEventListener(
    globalThis.window,
    "keydown",
    (event: KeyboardEvent) => {
      if (!toValue(enabled)) {
        return;
      }
      if (event.defaultPrevented || event.shiftKey || event.altKey) {
        return;
      }
      if (!(event.metaKey || event.ctrlKey)) {
        return;
      }
      if (event.key.toLowerCase() !== "z") {
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }
      event.preventDefault();
      onUndo();
    },
  );
}
