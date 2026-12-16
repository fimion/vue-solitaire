import { onBeforeUnmount, ref } from "vue";
import { registerDropZone } from "./dnd.js";

export interface UseDropTargetConfig {
  /** Returns true when the currently dragged selection can legally drop here. */
  canDrop: () => boolean;
  /** Executes the drop move when a valid selection is dropped here. */
  onDrop: () => void | Promise<void>;
}

/**
 * Manages pointer drag-and-drop state for a solitaire drop zone.
 *
 * Native HTML5 DnD delivered dragover/dragleave/drop events to the zone
 * itself; a pointer drag instead hit-tests `document.elementFromPoint`
 * against registered zones (the captured pointer never hovers the zone).
 * Bind the returned `dropZoneRef` as the template ref of the zone's root
 * element — the drag controller then drives `isDropTarget` highlighting.
 */
export function useDropTarget(config: UseDropTargetConfig) {
  const isDropTarget = ref(false);
  let unregister: (() => void) | null = null;
  let currentEl: HTMLElement | null = null;

  function dropZoneRef(value: unknown) {
    const el = resolveZoneElement(value);
    // Vue re-invokes function refs on every patch, so only react to actual
    // element changes: resetting on repeats would unregister the zone and
    // clear the highlight mid-drag.
    if (el === currentEl) {
      return;
    }
    unregister?.();
    unregister = null;
    isDropTarget.value = false;
    currentEl = el;
    if (el) {
      unregister = registerDropZone(el, {
        canDrop: config.canDrop,
        onDrop: config.onDrop,
        setHighlight: (active) => {
          isDropTarget.value = active;
        },
      });
    }
  }

  onBeforeUnmount(() => {
    unregister?.();
    unregister = null;
    currentEl = null;
  });

  return { isDropTarget, dropZoneRef };
}

/**
 * Template refs receive the element directly, or — when bound to a component
 * like `CardStack` — its public instance whose root element is the zone.
 */
function resolveZoneElement(value: unknown): HTMLElement | null {
  if (value instanceof HTMLElement) {
    return value;
  }
  const rootEl = (value as { $el?: unknown } | null)?.$el;
  return rootEl instanceof HTMLElement ? rootEl : null;
}
