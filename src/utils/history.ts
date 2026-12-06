/**
 * Serializable undo command engine for piece-by-piece move reversal.
 *
 * Each game defines its own discriminated union of plain JSON-serializable
 * command records (extending `UndoCommand`) and a handler map that reverses
 * each command type. Combined with `createHistoryStoreOptions`, history is
 * isolated per store ID and persisted across page refreshes.
 */

export interface UndoCommand<TType extends string = string> {
  type: TType;
}

export interface CompoundUndoCommand<
  TCommand extends UndoCommand = UndoCommand,
> extends UndoCommand<"compound"> {
  commands: TCommand[];
}

export type HistoryEntry<TCommand extends UndoCommand> =
  | TCommand
  | CompoundUndoCommand<TCommand>;

export type UndoHandlers<TCommand extends UndoCommand> = {
  [K in TCommand["type"]]: (
    command: Extract<TCommand, { type: K }>,
  ) => void | Promise<void>;
};

export function isCompoundUndoCommand<TCommand extends UndoCommand>(
  entry: HistoryEntry<TCommand>,
): entry is CompoundUndoCommand<TCommand> {
  return entry.type === "compound";
}

export function createCompoundCommand<TCommand extends UndoCommand>(
  commands: TCommand[],
): CompoundUndoCommand<TCommand> {
  return {
    type: "compound",
    commands,
  };
}

/**
 * Reverses a single command or a compound command (in reverse/LIFO order).
 */
export async function undoHistoryEntry<TCommand extends UndoCommand>(
  entry: HistoryEntry<TCommand>,
  handlers: UndoHandlers<TCommand>,
): Promise<void> {
  if (isCompoundUndoCommand(entry)) {
    for (const subCommand of entry.commands.toReversed()) {
      await undoHistoryEntry(subCommand, handlers);
    }
    return;
  }

  const handler = handlers[entry.type as TCommand["type"]] as
    | ((command: TCommand) => void | Promise<void>)
    | undefined;
  if (handler) {
    await handler(entry);
  }
}

export interface HistoryStoreState<TCommand extends UndoCommand> {
  entries: HistoryEntry<TCommand>[];
}

/**
 * Builds Pinia store options for an isolated, persisted undo stack.
 */
export function createHistoryStoreOptions<TCommand extends UndoCommand>(
  handlers: UndoHandlers<TCommand>,
) {
  return {
    state: (): HistoryStoreState<TCommand> => ({
      entries: [],
    }),
    getters: {
      canUndo(state: HistoryStoreState<TCommand>): boolean {
        return state.entries.length > 0;
      },
      undoCount(state: HistoryStoreState<TCommand>): number {
        return state.entries.length;
      },
    },
    actions: {
      push(
        this: HistoryStoreState<TCommand>,
        entry: HistoryEntry<TCommand>,
      ): void {
        this.entries.push(entry);
      },
      async undo(this: HistoryStoreState<TCommand>): Promise<boolean> {
        const entry = this.entries.pop();
        if (!entry) {
          return false;
        }
        await undoHistoryEntry(entry, handlers);
        return true;
      },
      clear(this: HistoryStoreState<TCommand>): void {
        this.entries = [];
      },
    },
    persist: true as const,
  };
}
