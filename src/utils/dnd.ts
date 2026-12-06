export const CARD_DRAG_MIME = "text/plain";

/**
 * Builds an off-screen composite element containing clones of all cards in a
 * dragged stack so browsers render the entire stack as the drag ghost image.
 */
function setStackDragImage(
  event: DragEvent,
  sourceEl: HTMLElement,
  stackSize: number,
): void {
  const dataTransfer = event.dataTransfer;
  if (!dataTransfer?.setDragImage || typeof document === "undefined") {
    return;
  }

  const stackElements: HTMLElement[] = [];
  let cursor: Element | null = sourceEl;
  while (cursor && stackElements.length < stackSize) {
    if (cursor instanceof HTMLElement) {
      stackElements.push(cursor);
    }
    cursor = cursor.nextElementSibling;
  }

  if (stackElements.length <= 1) {
    return;
  }

  const firstRect = stackElements[0].getBoundingClientRect();
  const lastRect =
    stackElements[stackElements.length - 1].getBoundingClientRect();

  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.top = "-9999px";
  wrapper.style.left = "-9999px";
  wrapper.style.pointerEvents = "none";
  wrapper.style.width = `${firstRect.width}px`;
  wrapper.style.height = `${Math.max(firstRect.height, lastRect.bottom - firstRect.top)}px`;

  stackElements.forEach((el, index) => {
    const rect = el.getBoundingClientRect();
    const clone = el.cloneNode(true) as HTMLElement;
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

  const offsetX = Math.max(
    0,
    Math.min(firstRect.width, event.clientX - firstRect.left),
  );
  const offsetY = Math.max(
    0,
    Math.min(firstRect.height, event.clientY - firstRect.top),
  );

  dataTransfer.setDragImage(wrapper, offsetX, offsetY);

  const cleanup = () => wrapper.remove();
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(cleanup);
  } else {
    setTimeout(cleanup, 0);
  }
}

/**
 * Initializes a native HTML5 drag operation for a card or card stack.
 * Setting `text/plain` data is required for Firefox to start dragging.
 */
export function startCardDrag(
  event: DragEvent,
  cardId: string,
  stackSize = 1,
): void {
  if (!event.dataTransfer) {
    return;
  }
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData(CARD_DRAG_MIME, cardId);

  if (stackSize > 1 && event.currentTarget instanceof HTMLElement) {
    setStackDragImage(event, event.currentTarget, stackSize);
  }
}
