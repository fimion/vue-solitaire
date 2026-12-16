/**
 * Pointer-event based drag & drop controller.
 *
 * Native HTML5 drag events (dragstart/dragover/drop) never fire on touch
 * devices, so all dragging runs on pointer events: press on a card, cross a
 * movement threshold, capture the pointer, follow it with a ghost stack,
 * hit-test drop zones with `document.elementFromPoint`, and drop.
 *
 * Components start drags from `pointerdown` handlers via `startPointerDrag`
 * and register drop zones through the `useDropTarget` composable. The
 * controller is a module singleton: only one drag is in flight at a time.
 */

/** Movement (px) required before a press becomes a drag; keeps taps taps. */
const DRAG_THRESHOLD = 8;

/** Distance (px) from a viewport edge at which dragging auto-scrolls. */
const EDGE_SCROLL_BAND = 72;

/** Auto-scroll speed (px/frame) at the very viewport edge. */
const EDGE_SCROLL_SPEED = 14;

export interface PointerDragConfig {
  /** Number of stacked elements to ghost: the source card plus following siblings. */
  stackSize: number;
  /** Called when the drag threshold is crossed — selects the dragged stack. */
  onStart: () => void;
  /** Called once when a real drag ends (dropped or cancelled) — clears selection. */
  onEnd: () => void;
}

export interface DropZoneRecord {
  /** True when the currently dragged selection may legally drop here. */
  canDrop: () => boolean;
  /** Executes the drop move. */
  onDrop: () => void | Promise<void>;
  /** Sets the zone highlight state (drives the `drop-target` class). */
  setHighlight: (active: boolean) => void;
}

interface ActiveDrag {
  pointerId: number;
  sourceEl: HTMLElement;
  config: PointerDragConfig;
  startClientX: number;
  startClientY: number;
  lastClientX: number;
  lastClientY: number;
  started: boolean;
  ghost: HTMLElement | null;
  ghostOffsetX: number;
  ghostOffsetY: number;
  activeZone: HTMLElement | null;
  scrollFrame: number | null;
}

let drag: ActiveDrag | null = null;
const zones = new Map<HTMLElement, DropZoneRecord>();

/**
 * Set after a real drag so the click the browser fires after a mouse pointerup
 * on the source card does not re-run card handlers. Any new pointerdown
 * disarms it, so a stale flag can never swallow a later tap.
 */
let suppressClick = false;

/** Registers a drop zone; returns the function that unregisters it. */
export function registerDropZone(
  el: HTMLElement,
  record: DropZoneRecord,
): () => void {
  zones.set(el, record);
  return () => {
    zones.delete(el);
  };
}

/** Finds the registered drop zone under the given viewport coordinates. */
function hitTestZone(x: number, y: number): HTMLElement | null {
  let el: Element | null = document.elementFromPoint(x, y);
  while (el) {
    if (zones.has(el as HTMLElement)) {
      return el as HTMLElement;
    }
    el = el.parentElement;
  }
  return null;
}

function clampGrabOffset(offset: number, size: number): number {
  return Math.max(0, Math.min(size, offset));
}

/**
 * Clones the dragged stack into a fixed-position wrapper that follows the
 * pointer while the drag is in flight.
 */
function buildGhost(
  sourceEl: HTMLElement,
  stackSize: number,
  clientX: number,
  clientY: number,
): { ghost: HTMLElement; offsetX: number; offsetY: number } | null {
  const stackEls: HTMLElement[] = [];
  let cursor: Element | null = sourceEl;
  while (cursor && stackEls.length < stackSize) {
    if (cursor instanceof HTMLElement) {
      stackEls.push(cursor);
    }
    cursor = cursor.nextElementSibling;
  }
  if (stackEls.length === 0) {
    return null;
  }

  const firstRect = stackEls[0]!.getBoundingClientRect();
  const lastRect = stackEls[stackEls.length - 1]!.getBoundingClientRect();
  const offsetX = clampGrabOffset(clientX - firstRect.left, firstRect.width);
  const offsetY = clampGrabOffset(clientY - firstRect.top, firstRect.height);

  const wrapper = document.createElement("div");
  wrapper.className = "pointer-drag-ghost";
  wrapper.setAttribute("aria-hidden", "true");
  wrapper.style.position = "fixed";
  wrapper.style.left = "0";
  wrapper.style.top = "0";
  wrapper.style.transform = `translate(${clientX - offsetX}px, ${clientY - offsetY}px)`;
  wrapper.style.pointerEvents = "none";
  wrapper.style.zIndex = "9999";
  wrapper.style.width = `${firstRect.width}px`;
  wrapper.style.height = `${Math.max(firstRect.height, lastRect.bottom - firstRect.top)}px`;

  stackEls.forEach((el, index) => {
    const rect = el.getBoundingClientRect();
    const clone = el.cloneNode(true) as HTMLElement;
    // Clones are decorative: duplicate ids would collide with the originals.
    clone.removeAttribute("id");
    clone.classList.remove("selected");
    clone.style.position = "absolute";
    clone.style.top = `${rect.top - firstRect.top}px`;
    clone.style.left = `${rect.left - firstRect.left}px`;
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    clone.style.maxWidth = "none";
    clone.style.maxHeight = "none";
    clone.style.margin = "0";
    clone.style.gridRow = "";
    clone.style.zIndex = String(index + 1);
    clone.style.animation = "none";
    clone.style.transition = "none";
    wrapper.appendChild(clone);
  });

  document.body.appendChild(wrapper);

  return { ghost: wrapper, offsetX, offsetY };
}

function moveGhost(x: number, y: number) {
  if (!drag?.ghost) {
    return;
  }
  drag.ghost.style.transform = `translate(${x - drag.ghostOffsetX}px, ${y - drag.ghostOffsetY}px)`;
}

/** Highlights the zone under the pointer, but only when `canDrop` allows. */
function updateHighlight(x: number, y: number) {
  if (!drag) {
    return;
  }
  const zoneEl = hitTestZone(x, y);
  if (zoneEl === drag.activeZone) {
    return;
  }
  if (drag.activeZone) {
    zones.get(drag.activeZone)?.setHighlight(false);
    drag.activeZone = null;
  }
  const record = zoneEl ? zones.get(zoneEl) : null;
  if (zoneEl && record?.canDrop()) {
    record.setHighlight(true);
    drag.activeZone = zoneEl;
  }
}

function scrollStep() {
  if (!drag || drag.scrollFrame === null) {
    return;
  }
  const viewportHeight = window.innerHeight;
  let speed = 0;
  if (drag.lastClientY < EDGE_SCROLL_BAND) {
    speed =
      -EDGE_SCROLL_SPEED *
      ((EDGE_SCROLL_BAND - drag.lastClientY) / EDGE_SCROLL_BAND);
  } else if (drag.lastClientY > viewportHeight - EDGE_SCROLL_BAND) {
    speed =
      EDGE_SCROLL_SPEED *
      ((drag.lastClientY - (viewportHeight - EDGE_SCROLL_BAND)) /
        EDGE_SCROLL_BAND);
  }
  if (speed !== 0) {
    window.scrollBy(
      0,
      Math.sign(speed) * Math.max(1, Math.round(Math.abs(speed))),
    );
    // The page moved under a stationary pointer: re-test the zone underneath.
    updateHighlight(drag.lastClientX, drag.lastClientY);
  }
  drag.scrollFrame = requestAnimationFrame(scrollStep);
}

function updateAutoScroll() {
  if (!drag) {
    return;
  }
  const inBand =
    drag.lastClientY < EDGE_SCROLL_BAND ||
    drag.lastClientY > window.innerHeight - EDGE_SCROLL_BAND;
  if (inBand && drag.scrollFrame === null) {
    drag.scrollFrame = requestAnimationFrame(scrollStep);
  } else if (!inBand && drag.scrollFrame !== null) {
    cancelAnimationFrame(drag.scrollFrame);
    drag.scrollFrame = null;
  }
}

function removeDragListeners() {
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  window.removeEventListener("pointercancel", onPointerCancel);
}

function cleanupDrag(current: ActiveDrag) {
  current.ghost?.remove();
  if (current.scrollFrame !== null) {
    cancelAnimationFrame(current.scrollFrame);
  }
  if (current.activeZone) {
    zones.get(current.activeZone)?.setHighlight(false);
  }
  document.documentElement.classList.remove("dnd-dragging");
  drag = null;
}

function onPointerMove(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) {
    return;
  }
  drag.lastClientX = event.clientX;
  drag.lastClientY = event.clientY;

  if (!drag.started) {
    const moved = Math.hypot(
      event.clientX - drag.startClientX,
      event.clientY - drag.startClientY,
    );
    if (moved < DRAG_THRESHOLD) {
      return;
    }
    drag.started = true;
    drag.config.onStart();
    const built = buildGhost(
      drag.sourceEl,
      drag.config.stackSize,
      event.clientX,
      event.clientY,
    );
    if (built) {
      drag.ghost = built.ghost;
      drag.ghostOffsetX = built.offsetX;
      drag.ghostOffsetY = built.offsetY;
    }
    try {
      // Synthetic pointers (tests) and already-released pointers have no
      // active pointer to capture; window listeners still deliver the drag.
      drag.sourceEl.setPointerCapture(drag.pointerId);
    } catch {
      // Pointer capture is best-effort: window-level listeners carry the
      // rest of the gesture regardless.
    }
    document.documentElement.classList.add("dnd-dragging");
  }

  moveGhost(event.clientX, event.clientY);
  updateHighlight(event.clientX, event.clientY);
  updateAutoScroll();
}

async function onPointerUp(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) {
    return;
  }
  const current = drag;
  removeDragListeners();

  if (!current.started) {
    // Released below the threshold: this was a tap, let click handlers run.
    drag = null;
    return;
  }

  suppressClick = true;
  const zoneEl = hitTestZone(event.clientX, event.clientY);
  const record = zoneEl ? zones.get(zoneEl) : null;
  const canDrop = record?.canDrop() ?? false;
  cleanupDrag(current);

  try {
    if (canDrop && record) {
      await record.onDrop();
    }
  } finally {
    current.config.onEnd();
  }
}

function onPointerCancel(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) {
    return;
  }
  const current = drag;
  removeDragListeners();
  if (current.started) {
    cleanupDrag(current);
    current.config.onEnd();
  }
  drag = null;
}

/**
 * Starts a potential drag from a `pointerdown` event. The drag only becomes
 * real once the pointer crosses the movement threshold; below that it stays a
 * tap and the browser's click events pass through untouched.
 */
export function startPointerDrag(
  event: PointerEvent,
  config: PointerDragConfig,
): void {
  // One drag at a time: extra presses (second finger, stray mouse button)
  // are ignored while a drag or pending tap is in flight.
  if (drag) {
    return;
  }
  // Mouse drags are left-button only; touch and pen always report button 0.
  if (event.pointerType === "mouse" && event.button !== 0) {
    return;
  }
  const sourceEl = event.currentTarget;
  if (!(sourceEl instanceof HTMLElement)) {
    return;
  }

  drag = {
    pointerId: event.pointerId,
    sourceEl,
    config,
    startClientX: event.clientX,
    startClientY: event.clientY,
    lastClientX: event.clientX,
    lastClientY: event.clientY,
    started: false,
    ghost: null,
    ghostOffsetX: 0,
    ghostOffsetY: 0,
    activeZone: null,
    scrollFrame: null,
  };
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
}

if (typeof window !== "undefined") {
  // A real drag is often followed by a synthetic click (mouse pointerup over
  // the source card). Swallow that one click so card handlers do not re-run;
  // the pointerdown listener below disarms the flag before any new gesture.
  window.addEventListener(
    "pointerdown",
    () => {
      suppressClick = false;
    },
    true,
  );
  window.addEventListener(
    "click",
    (event) => {
      if (suppressClick) {
        suppressClick = false;
        event.stopPropagation();
      }
    },
    true,
  );
}
