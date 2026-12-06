import { describe, expect, it } from "vitest";
import {
  createCompoundCommand,
  createHistoryStoreOptions,
  type HistoryStoreState,
  type UndoCommand,
  type UndoHandlers,
} from "./history.js";

type DemoCommand =
  | (UndoCommand<"add"> & { value: number })
  | (UndoCommand<"label"> & { text: string });

describe("undo history engine", () => {
  it("reverses single and compound commands in LIFO order and survives JSON serialization", async () => {
    const log: string[] = [];

    const handlers: UndoHandlers<DemoCommand> = {
      add: ({ value }) => {
        log.push(`undo-add:${value}`);
      },
      label: ({ text }) => {
        log.push(`undo-label:${text}`);
      },
    };

    const options = createHistoryStoreOptions<DemoCommand>(handlers);
    const state: HistoryStoreState<DemoCommand> = options.state();

    expect(options.persist).toBe(true);
    expect(options.getters.canUndo(state)).toBe(false);
    expect(options.getters.undoCount(state)).toBe(0);

    options.actions.push.call(state, { type: "add", value: 1 });
    options.actions.push.call(
      state,
      createCompoundCommand<DemoCommand>([
        { type: "add", value: 2 },
        { type: "label", text: "flipped" },
      ]),
    );

    // Simulate localStorage persistence round-trip
    state.entries = JSON.parse(JSON.stringify(state.entries));

    expect(options.getters.canUndo(state)).toBe(true);
    expect(options.getters.undoCount(state)).toBe(2);

    expect(await options.actions.undo.call(state)).toBe(true);
    expect(log).toEqual(["undo-label:flipped", "undo-add:2"]);

    expect(await options.actions.undo.call(state)).toBe(true);
    expect(log).toEqual(["undo-label:flipped", "undo-add:2", "undo-add:1"]);

    expect(options.getters.canUndo(state)).toBe(false);
    expect(await options.actions.undo.call(state)).toBe(false);
  });

  it("isolates history state per store instance", async () => {
    const gameALog: number[] = [];
    const gameBLog: number[] = [];

    type StepCmd = UndoCommand<"step"> & { id: number };

    const gameAOptions = createHistoryStoreOptions<StepCmd>({
      step: ({ id }) => {
        gameALog.push(id);
      },
    });
    const gameBOptions = createHistoryStoreOptions<StepCmd>({
      step: ({ id }) => {
        gameBLog.push(id);
      },
    });

    const stateA = gameAOptions.state();
    const stateB = gameBOptions.state();

    gameAOptions.actions.push.call(stateA, { type: "step", id: 10 });
    gameBOptions.actions.push.call(stateB, { type: "step", id: 20 });

    expect(gameAOptions.getters.undoCount(stateA)).toBe(1);
    expect(gameBOptions.getters.undoCount(stateB)).toBe(1);

    await gameAOptions.actions.undo.call(stateA);

    expect(gameALog).toEqual([10]);
    expect(gameBLog).toEqual([]);
    expect(gameAOptions.getters.canUndo(stateA)).toBe(false);
    expect(gameBOptions.getters.canUndo(stateB)).toBe(true);
  });
});
