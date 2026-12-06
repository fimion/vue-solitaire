import { describe, expect, it, vi } from "vitest";
import { CARD_DRAG_MIME, startCardDrag } from "./dnd.js";
import { useDropTarget } from "./useDropTarget.js";

function createMockDragEvent(overrides: {
  currentTarget?: EventTarget | null;
  relatedTarget?: EventTarget | null;
  dataTransfer?: Partial<DataTransfer> | null;
} = {}): DragEvent {
  const preventDefault = vi.fn();
  const dataTransfer =
    overrides.dataTransfer === null
      ? null
      : {
          effectAllowed: "none",
          dropEffect: "none",
          setData: vi.fn(),
          ...overrides.dataTransfer,
        };

  return {
    preventDefault,
    currentTarget: overrides.currentTarget ?? null,
    relatedTarget: overrides.relatedTarget ?? null,
    dataTransfer,
  } as unknown as DragEvent;
}

describe("startCardDrag", () => {
  it("sets effectAllowed to move and writes text/plain data for Firefox compatibility", () => {
    const setData = vi.fn();
    const event = createMockDragEvent({ dataTransfer: { setData } });

    startCardDrag(event, "AS");

    expect(event.dataTransfer?.effectAllowed).toBe("move");
    expect(setData).toHaveBeenCalledWith(CARD_DRAG_MIME, "AS");
  });

  it("does not throw when dataTransfer is null", () => {
    const event = createMockDragEvent({ dataTransfer: null });
    expect(() => startCardDrag(event, "AS")).not.toThrow();
  });

  it("sets a composite stack drag image via setDragImage when dragging multiple cards", () => {
    const spread = document.createElement("div");
    const card1 = document.createElement("button");
    const card2 = document.createElement("button");
    card1.textContent = "7S";
    card2.textContent = "6H";
    spread.append(card1, card2);
    document.body.append(spread);

    vi.spyOn(card1, "getBoundingClientRect").mockReturnValue({
      top: 100,
      left: 50,
      width: 80,
      height: 120,
      bottom: 220,
      right: 130,
      x: 50,
      y: 100,
      toJSON: () => ({}),
    });
    vi.spyOn(card2, "getBoundingClientRect").mockReturnValue({
      top: 130,
      left: 50,
      width: 80,
      height: 120,
      bottom: 250,
      right: 130,
      x: 50,
      y: 130,
      toJSON: () => ({}),
    });

    const setDragImage = vi.fn();
    const event = {
      ...createMockDragEvent({
        currentTarget: card1,
        dataTransfer: { setDragImage },
      }),
      clientX: 70,
      clientY: 120,
    } as unknown as DragEvent;

    startCardDrag(event, "7S", 2);

    expect(setDragImage).toHaveBeenCalledTimes(1);
    const [dragEl, offsetX, offsetY] = setDragImage.mock.calls[0] as [
      HTMLElement,
      number,
      number,
    ];
    expect(dragEl.children).toHaveLength(2);
    expect(dragEl.style.width).toBe("80px");
    expect(dragEl.style.height).toBe("150px");
    expect(offsetX).toBe(20);
    expect(offsetY).toBe(20);

    spread.remove();
  });
});

describe("useDropTarget", () => {
  it("highlights and prevents default on dragover only when canDrop is true", () => {
    let allowed = false;
    const onDropHandler = vi.fn();
    const { isDropTarget, onDragOver } = useDropTarget({
      canDrop: () => allowed,
      onDrop: onDropHandler,
    });

    const invalidEvent = createMockDragEvent();
    onDragOver(invalidEvent);
    expect(invalidEvent.preventDefault).not.toHaveBeenCalled();
    expect(isDropTarget.value).toBe(false);

    allowed = true;
    const validEvent = createMockDragEvent();
    onDragOver(validEvent);
    expect(validEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(validEvent.dataTransfer?.dropEffect).toBe("move");
    expect(isDropTarget.value).toBe(true);
  });

  it("ignores dragleave when moving onto a descendant element", () => {
    const parent = document.createElement("div");
    const child = document.createElement("button");
    const outside = document.createElement("div");
    parent.append(child);

    const { isDropTarget, onDragOver, onDragLeave } = useDropTarget({
      canDrop: () => true,
      onDrop: vi.fn(),
    });

    onDragOver(createMockDragEvent());
    expect(isDropTarget.value).toBe(true);

    onDragLeave(
      createMockDragEvent({ currentTarget: parent, relatedTarget: child }),
    );
    expect(isDropTarget.value).toBe(true);

    onDragLeave(
      createMockDragEvent({ currentTarget: parent, relatedTarget: outside }),
    );
    expect(isDropTarget.value).toBe(false);
  });

  it("executes onDrop and clears highlight when dropping a valid selection", async () => {
    let allowed = true;
    const onDropHandler = vi.fn();
    const { isDropTarget, onDragOver, onDrop } = useDropTarget({
      canDrop: () => allowed,
      onDrop: onDropHandler,
    });

    onDragOver(createMockDragEvent());
    expect(isDropTarget.value).toBe(true);

    const validDrop = createMockDragEvent();
    await onDrop(validDrop);
    expect(validDrop.preventDefault).toHaveBeenCalledTimes(1);
    expect(onDropHandler).toHaveBeenCalledTimes(1);
    expect(isDropTarget.value).toBe(false);

    allowed = false;
    const invalidDrop = createMockDragEvent();
    await onDrop(invalidDrop);
    expect(invalidDrop.preventDefault).not.toHaveBeenCalled();
    expect(onDropHandler).toHaveBeenCalledTimes(1);
  });
});
