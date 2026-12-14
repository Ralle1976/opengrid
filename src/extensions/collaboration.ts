// The seam of the collaboration: what a second user would have to hear of. The
// grid works alone - an edit stays in this browser and nothing of it leaves it -
// so its hooks start as a bus without a listener and without a sender, and the
// grid itself sends nothing on it. A later wave that connects the two decides
// about the transport; the grid makes no network call.

import type { CellBounds, RawCellValue } from '../types/grid';

/** A change to a block of cells: what was written and where. */
export interface EditEvent {
  /** The name of the sheet the block lies in. */
  sheet: string;
  bounds: CellBounds;
  cells: RawCellValue[][];
}

/** Ends what it was returned by. */
export type Unsubscribe = () => void;

/** Carries the edits of this grid to whoever listens, and brings the edits of others back. */
export interface CollaborationHooks {
  /** Listens to the edits; what it returns ends the listening. */
  onEdit(listener: (edit: EditEvent) => void): Unsubscribe;
  /** Hands an edit to the listeners. */
  broadcast(edit: EditEvent): void;
}

/** The hooks the grid starts with: a listener hears what this grid broadcasts, and nobody else does. */
export function createLocalOnlyHooks(): CollaborationHooks {
  const listeners: ((edit: EditEvent) => void)[] = [];
  return {
    onEdit(listener) {
      listeners.push(listener);
      return () => {
        const at = listeners.indexOf(listener);
        if (at >= 0) listeners.splice(at, 1);
      };
    },
    broadcast(edit) {
      for (const listener of [...listeners]) listener(edit);
    },
  };
}
