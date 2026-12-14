/**
 * Where the merged-block cut criteria of docs/ACCEPTANCE_TESTS.md (AT-73) are proven.
 */
export const WAVE20_EVIDENCE: Record<string, { evidence: string[]; description: string }> = {
  'AT-73': {
    evidence: [
      '/src/engine/mergeCarry.ts',
      '/src/engine/clipboard.ts',
      '/src/engine/move.ts',
      '/src/engine/engineMoves.ts',
      '/src/engine/engineWrites.ts',
      '/src/engine/workbookEngine.ts',
      '/src/hooks/useCellClipboard.ts',
      '/src/engine/moveMerges.test.ts',
      '/src/engine/cutSource.test.ts',
      '/src/App.cutMerge.test.tsx',
      '/src/App.cutMove.test.tsx',
      '/src/engine/io/export.test.ts',
    ],
    description:
      'A cut of a merged block carries the merge along: the copy holds whole blocks in its own coordinates, a tearing cut (partial selection or hidden row) is refused before anything is copied, transpose and frozen-band landings refuse, the move takes the blocks off the source and lands them whole with empty covered cells in one undoable history step (also across sheets), a bystander formula follows the anchor, the standing cut breaks when the source block is unmerged, and the merge travels into .xlsx and .ods where it landed.',
  },
};
