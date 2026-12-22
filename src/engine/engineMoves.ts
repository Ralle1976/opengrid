import type { HyperFormula } from 'hyperformula';
import { normalizeRange } from './address';
import type { ClipboardPayload } from './clipboard';
import {
  applyBystanderRewrites,
  bystanderRewrites,
  landingMapOf,
  spanOfRewrites,
  type BystanderRewrite,
} from './bystanders';
import { cutFits, emptyMovedSource, landsOnItsSource, mergesAtLanding, mergesOnSourceSheet, rowsNotMoved, spanOf } from './move';
import { pasteInto, moveTargetBounds, type PasteRequest } from './paste';
import { assertOpen } from './protection';
import { assertNoBandCrossing, coveredCells } from './merges';
import { sameRect } from './mergeCarry';
import type { SheetBook } from './sheetBook';
import type { ValidationGate } from './validationRead';
import type { CellBounds, CellRange, SheetMeta } from '../types/grid';

/**
 * The writes of a move: what a cut that waited for its paste does when it lands.
 *
 * The landing is written once, however wide the selection was; the source is emptied
 * around the landing; and the formulas around the move that read a moved cell follow
 * it. All of it is one step of the undo history — or, when a bystander on another
 * sheet reads the move, one step that holds every sheet, so one undo takes the whole
 * move back, bystanders and all.
 */

/** What a move needs from the engine that hosts it. */
export interface MoveHost {
  book: SheetBook;
  hf: () => HyperFormula;
  sheetId: (sheetIndex: number) => number;
  /** Lets the sheet grow past the edge a write reaches to, or refuses the write. */
  fitSheet: (sheetIndex: number, sheetId: number, rows: number, cols: number) => void;
  /** The validation gate for cell writes. */
  gate: ValidationGate;
  /** Records a write of one sheet as one step of the undo history. */
  recordCells: (sheetIndex: number, range: CellRange, mutate: () => void) => SheetMeta[];
  /** Records a write that reaches beyond one sheet as one step of the history. */
  recordWorkbook: (mutate: () => void) => SheetMeta[];
}

export class EngineMoves {
  constructor(private host: MoveHost) {}

  private get hf(): HyperFormula {
    return this.host.hf();
  }

  /**
   * The formulas around the move that read a moved cell, read from the state before
   * the move, so the step of the history can hold them before anything is written.
   */
  private bystandersOf(
    payload: ClipboardPayload,
    once: CellBounds,
    sheetIndex: number,
    cutSheetIndex: number,
    transpose: boolean
  ): BystanderRewrite[] {
    return bystanderRewrites(
      this.hf,
      this.host.book.live(),
      (index) => this.host.sheetId(index),
      cutSheetIndex,
      sheetIndex,
      once,
      landingMapOf(payload, once, transpose)
    );
  }

  /**
   * Moves a copy to the target in one step of the history: the landing is written
   * once, however wide the selection was, the source of the cut is emptied around it,
   * and the formulas around the move follow the cells they read. A move of the look
   * alone moves no readable cell, so no bystander follows it. The landing is written
   * first, so a refused move leaves the source standing; it may reach into the
   * source, and only what it left is emptied. A move inside one sheet whose bystanders
   * stand beside it on the same sheet is held by the cells of that sheet; a move with
   * a bystander on another sheet, or across the sheets, takes the whole workbook with
   * it, so one undo takes the move back whole.
   */
  public movePayload(
    sheetIndex: number,
    target: CellBounds,
    payload: ClipboardPayload,
    cutSheetIndex: number,
    cutRange: CellRange,
    request: PasteRequest = { mode: 'all', transpose: false }
  ): SheetMeta[] {
    // A move onto the place it was cut from changes nothing: no step of the history opens.
    if (!request.transpose && landsOnItsSource(sheetIndex, cutSheetIndex, target, cutRange)) {
      return this.host.book.live();
    }
    // A cut lays its block down once: on a single cell, or on a block of its own size.
    cutFits(target, payload, request.transpose);
    // A merge cannot travel mirrored: a block that is not square would land as a
    // rectangle the copy never held. The refused move leaves everything standing.
    if (request.transpose && (payload.merges?.length ?? 0) > 0) {
      throw new Error('A cut that carries a merged block cannot be transposed. Paste it without mirroring.');
    }
    const once = moveTargetBounds(payload, target, request.transpose);
    // A locked sheet refuses the landing, and the source of the cut too, for the move
    // empties it. A move of the look alone writes no cell into the landing.
    if (once && request.mode !== 'formats') assertOpen(this.host.book.at(sheetIndex), once);
    assertOpen(this.host.book.at(cutSheetIndex), normalizeRange(cutRange));
    if (once && request.mode !== 'formats') {
      this.host.gate.assertAllowedPayload(sheetIndex, once, payload, request);
    }
    // A block that would land across the frozen band's edge is refused where it
    // stands, the way a fresh merge over that edge is refused.
    const targetSheet = this.host.book.at(sheetIndex);
    if (targetSheet) {
      for (const rect of mergesAtLanding(payload, once ?? target)) {
        assertNoBandCrossing(targetSheet, rect);
      }
    }
    const rewrites =
      once && request.mode !== 'formats'
        ? this.bystandersOf(payload, once, sheetIndex, cutSheetIndex, request.transpose)
        : [];
    const ontoSource = sheetIndex === cutSheetIndex;
    const foreign = rewrites.some((rewrite) => rewrite.sheetIndex !== cutSheetIndex);
    // The formulas the move carries keep the reads they had: they follow the map of
    // the landing instead of shifting like a copy. A move of values alone carries
    // no formulas; a transposed move carries its formulas mirrored, and their reads
    // follow the mirrored map.
    const follow =
      once && request.mode === 'all'
        ? {
            map: landingMapOf(payload, once, request.transpose),
            cutSheetName: this.host.book.at(cutSheetIndex)?.name ?? '',
            sameSheet: ontoSource,
          }
        : undefined;

    const land = () => {
      const hf = this.hf;
      pasteInto(
        hf,
        this.host.sheetId(sheetIndex),
        this.host.book.at(sheetIndex),
        once ?? target,
        payload,
        (rows, cols) => this.host.fitSheet(sheetIndex, this.host.sheetId(sheetIndex), rows, cols),
        request,
        follow
      );
      emptyMovedSource(
        hf,
        this.host.book.at(cutSheetIndex),
        this.host.sheetId(cutSheetIndex),
        cutRange,
        once && ontoSource ? once : null,
        rowsNotMoved(cutRange, payload),
        request
      );
      // The merge travels with the cells: the blocks the cut held whole leave the
      // source and land at the target in the same step, so one undo takes both back.
      const gone = mergesOnSourceSheet(payload);
      const landed = mergesAtLanding(payload, once ?? target);
      const cutSheet = this.host.book.at(cutSheetIndex);
      if (cutSheet && gone.length > 0) {
        cutSheet.merges = cutSheet.merges.filter((rect) => !gone.some((other) => sameRect(rect, other)));
      }
      const landingSheet = this.host.book.at(sheetIndex);
      if (landingSheet && landed.length > 0) {
        landingSheet.merges.push(...landed);
        // A landed block holds nothing under it, the way a fresh merge does: the
        // anchor keeps what it brought, the covered cells stand empty, so no hidden
        // value travels in copies or exports.
        for (const rect of landed) {
          const sheetId = this.host.sheetId(sheetIndex);
          for (const cell of coveredCells(rect)) {
            hf.setCellContents({ sheet: sheetId, row: cell.row, col: cell.col }, [[null]]);
          }
        }
      }
      applyBystanderRewrites(hf, rewrites, (index) => this.host.sheetId(index));
    };

    if (!ontoSource || foreign) {
      return this.host.recordWorkbook(land);
    }
    const moveSpan = spanOf(once ?? normalizeRange(cutRange), normalizeRange(cutRange));
    const bystanderBox = spanOfRewrites(rewrites);
    const box = bystanderBox
      ? spanOf(normalizeRange(moveSpan), bystanderBox)
      : moveSpan;
    return this.host.recordCells(sheetIndex, box, land);
  }
}
