import { useMemo, useState } from 'react';
import { normalizeRange } from '../engine/address';
import type { NameInput, NameKey } from '../engine/nameRules';
import type { NameReference } from '../engine/names';
import { toLocalizedFormula } from '../engine/formulaLocale';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { DefinedNameView } from '../engine/workbookNames';
import type { Locale, Messages } from '../i18n/messages';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import { nameRefusal, type NameRefused } from './nameMessages';
import { useNameBox, withinSheet } from './useNameBox';

/**
 * The dialog over the names: the list of them all, or the form of one that is new or being
 * changed. `focus` is the name whose row gets the focus once the list is back.
 */
export type NameDialog = { view: 'list'; focus?: NameKey } | { view: 'edit'; key?: NameKey; fromList: boolean };

interface UseDefinedNamesOptions {
  engine: WorkbookEngine;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  activeSheet?: SheetMeta;
  selection: CellRange;
  /** Read anew after every change: a name stands for other cells once rows were inserted. */
  version: number;
  setActiveSheetIndex: (index: number) => void;
  setActiveCell: (cell: CellAddress) => void;
  setSelection: (range: CellRange) => void;
  /** Shows the formula of a cell of a sheet in the formula bar. */
  syncFormulaBar: (sheetIndex: number, cell: CellAddress) => void;
  /** Writes an edit that is still open; it belongs to the cell it was made in. */
  commitOpenEdit: () => void;
  /** Notes that the workbook now differs from the saved copy. */
  changed: () => void;
  show: (text: string) => void;
  confirm: (text: string) => void;
  select: (active: CellAddress, range: CellRange) => void;
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
}

// The names of one sheet come before those of the workbook, and those before the names of other
// sheets; the letters decide among equals.
const orderFor =
  (sheetId: string | undefined) =>
  (a: DefinedNameView, b: DefinedNameView): number => {
    const rank = (name: DefinedNameView) => {
      if (name.sheetId === undefined) return 1;
      return name.sheetId === sheetId ? 0 : 2;
    };
    return rank(a) - rank(b) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  };

/** What a name stands for as the interface spells it, without the leading sign. */
export function shownExpression(expression: string, locale: Locale): string {
  return toLocalizedFormula(expression, locale).replace(/^=/, '');
}

/**
 * The defined names as the workbench uses them: which of them the active sheet reads, which
 * one names the selected cells, the dialog that lists and changes them, and the way to the
 * cells a name stands for.
 */
export function useDefinedNames(options: UseDefinedNamesOptions) {
  const { engine, sheets, activeSheetIndex, activeSheet, selection, version, changed, show, confirm, t } = options;
  const [nameDialog, setNameDialog] = useState<NameDialog | null>(null);

  const { jumpToAddress } = useNameBox({
    sheet: activeSheet,
    commitOpenEdit: options.commitOpenEdit,
    select: options.select,
    show,
    t,
  });

  const definedNames = useMemo(() => engine.names.list(), [engine, sheets, version]);

  // A formula of a sheet reads the names of the workbook and the sheet's own. Where the
  // sheet carries a name of the same letters as the workbook, its formulas read its own.
  const sheetNames = useMemo(() => {
    const sheetId = sheets[activeSheetIndex]?.id;
    const own = new Set(
      definedNames
        .filter((name) => name.sheetId !== undefined && name.sheetId === sheetId)
        .map((name) => name.name.toLowerCase())
    );
    return definedNames
      .filter((name) =>
        name.sheetId === undefined ? !own.has(name.name.toLowerCase()) : name.sheetId === sheetId
      )
      .sort(orderFor(sheetId));
  }, [definedNames, sheets, activeSheetIndex]);

  // The manager lists every name of the workbook, in the order of the list beside the Name Box;
  // the names of other sheets follow those of the workbook.
  const managerNames = useMemo(() => {
    const sheetId = sheets[activeSheetIndex]?.id;
    return [...definedNames].sort(orderFor(sheetId));
  }, [definedNames, sheets, activeSheetIndex]);

  // The name of the cells that are selected, which stands in for their address.
  const selectionName = useMemo(() => {
    const wanted = JSON.stringify(normalizeRange(selection));
    return (
      sheetNames.find(
        (name) =>
          name.refersTo?.sheetIndex === activeSheetIndex &&
          JSON.stringify(normalizeRange(name.refersTo.range)) === wanted
      )?.name ?? null
    );
  }, [sheetNames, selection, activeSheetIndex]);

  // An edit under way belongs to the cell it was made in, so it is written before the
  // cursor leaves it rather than thrown away.
  const commitOpenEdit = options.commitOpenEdit;

  // Puts the cursor and the selection on the cells a name stands for, on the sheet they are on.
  const goTo = (reference: NameReference) => {
    commitOpenEdit();
    options.setActiveSheetIndex(reference.sheetIndex);
    options.setActiveCell(reference.range.start);
    options.setSelection(reference.range);
    options.syncFormulaBar(reference.sheetIndex, reference.range.start);
  };

  const jumpToName = (name: DefinedNameView) => {
    if (!name.refersTo) {
      show(t('names.jumpFailed', { name: name.name }));
      return;
    }
    if (!withinSheet(name.refersTo.range, sheets[name.refersTo.sheetIndex])) {
      show(t('names.beyondSheet', { name: name.name }));
      return;
    }
    goTo(name.refersTo);
  };

  // The Name Box takes a name first: it goes to its cells. Anything else is an address.
  const jumpTo = (text: string) => {
    const folded = text.trim().toLowerCase();
    const name = sheetNames.find((entry) => entry.name.toLowerCase() === folded);
    if (name) jumpToName(name);
    else jumpToAddress(text);
  };

  // The form takes the keys, so an edit that is still open is written before it opens.
  const openEdit = (next: NameDialog) => {
    commitOpenEdit();
    setNameDialog(next);
  };

  const openDefineName = () => openEdit({ view: 'edit', fromList: false });
  const openNameManager = () => openEdit({ view: 'list' });
  const editName = (key?: NameKey) => openEdit({ view: 'edit', key, fromList: true });
  // Back from the form, the list puts the focus on the row of the name that was worked on.
  const backToList = (focus?: NameKey) => setNameDialog({ view: 'list', focus });
  const closeNameDialog = () => setNameDialog(null);

  /** Keeps the name, or says why it was refused; the refusal is shown where it was typed. */
  const saveName = (key: NameKey | undefined, input: NameInput): NameRefused | null => {
    const result = key ? engine.names.update(key, input) : engine.names.define(input);
    if (!result.ok) return nameRefusal(result.refused, t, input.name.trim());
    // The message outlives the redraw only when the change is noted first.
    changed();
    confirm(t(key ? 'names.changed' : 'names.defined', { name: result.name.name }));
    return null;
  };

  // The row that is gone from the list is the confirmation; nothing else is said.
  const removeName = (key: NameKey): NameRefused | null => {
    const result = engine.names.remove(key);
    if (!result.ok) return nameRefusal(result.refused, t, key.name);
    changed();
    return null;
  };

  return {
    definedNames,
    sheetNames,
    managerNames,
    selectionName,
    nameDialog,
    openDefineName,
    openNameManager,
    editName,
    backToList,
    closeNameDialog,
    saveName,
    removeName,
    readersOf: (key: NameKey) => engine.names.readers(key),
    jumpToName,
    jumpTo,
  };
}

/** What the dialog over the names may do: the hook decides, the dialog only asks. */
export type NameDialogActions = Pick<
  ReturnType<typeof useDefinedNames>,
  'readersOf' | 'saveName' | 'removeName' | 'editName' | 'backToList' | 'closeNameDialog'
>;
