import React, { useEffect, useRef, useState } from 'react';
import { colIndexToLabel, formatRangeRef, isCellInRange, normalizeRange, parseRangeText } from '../engine/address';
import type { SortOrientation, SortRequest } from '../engine/sort';
import { builtInLists, listLabel, readOwnLists, storeOwnLists } from '../core/sortLists';
import type { TakeListFromCells } from '../core/listFromCells';
import type { CellAddress, CellRange } from '../types/grid';
import { useI18n } from '../i18n/I18nContext';
import type { RangeCheck } from '../hooks/useSortDialog';
import { SuiteModal } from './SuiteModal';
import { SortLevelFields, type SortListChoice, type SortPlace } from './SortLevelFields';
import { SortListEditor } from './SortListEditor';
import { SortWays } from './SortWays';
import {
  ASCENDING, NEW_LIST, NO_PLACE, builtInKey, keysOf, ownListKey, patchLevel, placesOf, withoutOwnList,
  type SortLevel,
} from './sortLevels';

const LINE_NAMES = ['sort.by', 'sort.thenBy', 'sort.thenBy'] as const;

interface SortDialogProps {
  /** The range the dialog starts on. */
  range: CellRange;
  /** The cell the user stood on; the first level starts with its column, or its row, when it lies in the range. */
  keyCell: CellAddress;
  /** The text a cell shows; the line of headers lends the places their names. */
  cellText: (row: number, col: number) => string;
  /** What a list takes from the cells of a range: its entries, or what kept it from taking. */
  takeListFromCells: (range: CellRange) => TakeListFromCells;
  /** The line of headers of a range as the grid reads it, or `null` when it has none. */
  headerLineOf: (range: CellRange, orientation: SortOrientation) => number | null;
  inspectRange: (range: CellRange, orientation: SortOrientation) => RangeCheck;
  /** Runs the sort; the sentence that kept it from running, or `null` when it ran. */
  onApply: (request: SortRequest) => string | null;
  onClose: () => void;
  /** Where the focus goes when the dialog closes. */
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

/**
 * The sort dialog: the range to sort, which way its lines run, whether its first lines are
 * headers, and up to three levels of a place and an order. What keeps the sort from running
 * is said before it runs.
 */
export const SortDialog: React.FC<SortDialogProps> = ({
  range,
  keyCell,
  cellText,
  takeListFromCells,
  headerLineOf,
  inspectRange,
  onApply,
  onClose,
  returnFocusRef,
}) => {
  const { locale, t } = useI18n();
  const [rangeText, setRangeText] = useState(() => formatRangeRef(range));
  const [orientation, setOrientation] = useState<SortOrientation>('topToBottom');
  const [hasHeaders, setHasHeaders] = useState(() => headerLineOf(range, 'topToBottom') !== null);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [levels, setLevels] = useState<SortLevel[]>(() => [
    { by: isCellInRange(keyCell, range) ? keyCell.col : NO_PLACE, order: ASCENDING },
    { by: NO_PLACE, order: ASCENDING },
    { by: NO_PLACE, order: ASCENDING },
  ]);
  // The lists the user made belong to the browser, so they are read as the dialog opens.
  const [ownLists, setOwnLists] = useState<string[][]>(readOwnLists);
  const [editing, setEditing] = useState<number | null>(null);
  const closedEditor = useRef<number | null>(null);
  const [notKept, setNotKept] = useState(false);
  // The sentence the engine refused a sort with; an edit clears it.
  const [refused, setRefused] = useState<string | null>(null);
  // A sort without a place to sort by is only a problem once Sort was pressed.
  const [attempted, setAttempted] = useState(false);
  const orderRefs = useRef<(HTMLSelectElement | null)[]>([]);

  useEffect(() => {
    // The list is chosen: the focus goes back to the order that asked for it.
    if (editing === null && closedEditor.current !== null) {
      orderRefs.current[closedEditor.current]?.focus();
      closedEditor.current = null;
    }
  }, [editing]);

  const across = orientation === 'leftToRight';
  const parsed = parseRangeText(rangeText);
  const badRange = parsed === null;
  const check = parsed ? inspectRange(parsed, orientation) : null;
  const builtIn = builtInLists(locale);
  const keys = keysOf(levels, builtIn, ownLists);
  // With the switch on, the first line is the line of headers where the grid reads no other.
  const top = parsed ? Math.min(parsed.start.row, parsed.end.row) : 0;
  const left = parsed ? Math.min(parsed.start.col, parsed.end.col) : 0;
  const headerLine = parsed && hasHeaders ? (headerLineOf(parsed, orientation) ?? (across ? left : top)) : null;
  // The cells a list is taken from: the range the dialog is on, when it is one row or one column.
  const listPrefill =
    parsed && (parsed.start.row === parsed.end.row || parsed.start.col === parsed.end.col)
      ? formatRangeRef(parsed)
      : '';

  const nameOf = (place: number): string => (across ? String(place + 1) : colIndexToLabel(place));
  const placeLabel = (place: number): string => {
    const heading =
      headerLine === null ? '' : cellText(across ? place : headerLine, across ? headerLine : place).trim();
    // The name comes first: on a narrow screen a long heading is cut, and the name still says which line it is.
    return heading ? `${nameOf(place)} – ${heading}` : t(across ? 'sort.row' : 'sort.column', { name: nameOf(place) });
  };

  const lists: SortListChoice[] = [
    ...builtIn.map((list, at) => ({ key: builtInKey(at), label: listLabel(list) })),
    ...ownLists.map((list, at) => ({ key: ownListKey(at), label: listLabel(list) })),
  ];
  const places: SortPlace[] = parsed
    ? placesOf(parsed, across).map((place) => ({ place, label: placeLabel(place), taken: false }))
    : [];

  const problem = badRange
    ? t('sort.badRange')
    : (check?.kind === 'need-range'
        ? t('sort.needRangeDialog', { lines: t(across ? 'sort.word.columns' : 'sort.word.rows') })
        : (check?.problem ??
          (attempted && keys.length === 0
            ? t('sort.noKey', { key: t(across ? 'sort.word.row' : 'sort.word.column') })
            : refused)));

  const changeRange = (text: string) => {
    setRangeText(text);
    setRefused(null);
    const next = parseRangeText(text);
    // "A2" on its way to "A2:F8" is no range to sort either way: the levels stay until there is one.
    if (!next || (next.start.row === next.end.row && next.start.col === next.end.col)) return;
    const bounds = normalizeRange(next);
    const low = across ? bounds.minRow : bounds.minCol;
    const high = across ? bounds.maxRow : bounds.maxCol;
    // A place that lies outside the new range takes its level with it.
    setLevels((current) =>
      current.map((level) => (level.by >= 0 && (level.by < low || level.by > high) ? { ...level, by: NO_PLACE } : level))
    );
  };

  const changeLevel = (index: number, patch: Partial<SortLevel>) => {
    setRefused(null);
    setLevels((current) => patchLevel(current, index, patch));
  };

  const turn = (way: SortOrientation) => {
    setOrientation(way);
    setRefused(null);
    // The other way round has other places to sort by: the first level goes to the cell the user stood on, the rest are empty.
    const anchor =
      parsed && isCellInRange(keyCell, parsed) ? (way === 'leftToRight' ? keyCell.row : keyCell.col) : NO_PLACE;
    setLevels((current) => current.map((level, index) => ({ order: level.order, by: index === 0 ? anchor : NO_PLACE })));
    if (parsed) setHasHeaders(headerLineOf(parsed, way) !== null);
  };

  const changeOrder = (index: number, order: string) => {
    // The choice of a new list opens the editor; the order of the level is what it was until a list is used.
    if (order === NEW_LIST) setEditing(index);
    else changeLevel(index, { order });
  };

  const closeEditor = () => {
    closedEditor.current = editing;
    setEditing(null);
  };

  const keepList = (next: string[][]) => {
    setOwnLists(next);
    setNotKept(!storeOwnLists(next));
  };

  const useList = (entries: string[], replaces: number | null) => {
    const key = ownListKey(replaces === null ? ownLists.length : replaces);
    keepList(replaces === null ? [...ownLists, entries] : ownLists.map((list, at) => (at === replaces ? entries : list)));
    const level = editing ?? 0;
    setLevels((current) => patchLevel(current, level, { order: key }));
    closeEditor();
  };

  const forgetList = (index: number) => {
    keepList(ownLists.filter((_, at) => at !== index));
    setLevels((current) => withoutOwnList(current, index));
    closeEditor();
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAttempted(true);
    if (!parsed || problem) return;
    const failure = onApply({ range: parsed, keys, hasHeader: hasHeaders, orientation, caseSensitive });
    if (failure) setRefused(failure);
    else onClose();
  };

  return (
    <SuiteModal
      ariaLabel={t('sort.aria')}
      onClose={onClose}
      className="og-sort-panel"
      returnFocusRef={returnFocusRef}
      // An open editor goes first: the levels of the sort stay as they are.
      onEscape={() => {
        if (editing === null) return false;
        closeEditor();
        return true;
      }}
    >
      <form className="og-sort-form" onSubmit={submit}>
        <h2>{t('sort.title')}</h2>

        <label className="og-sort-field">
          <span>{t('sort.range')}</span>
          <input
            type="text"
            className="og-input og-sort-range"
            value={rangeText}
            placeholder={t('sort.rangePlaceholder')}
            aria-invalid={badRange}
            onChange={(e) => changeRange(e.target.value)}
          />
        </label>

        <SortWays
          orientation={orientation}
          onTurn={(way) => {
            setRefused(null);
            turn(way);
          }}
          hasHeaders={hasHeaders}
          onHeaders={(has) => {
            setHasHeaders(has);
            setRefused(null);
          }}
          caseSensitive={caseSensitive}
          onCase={(sensitive) => {
            setCaseSensitive(sensitive);
            setRefused(null);
          }}
        />

        {editing === null ? (
          <div className="og-sort-levels">
            {levels.map((level, index) => (
              <SortLevelFields
                key={index}
                level={level}
                n={index + 1}
                name={t(LINE_NAMES[index])}
                placeName={across ? 'sort.levelRow' : 'sort.levelColumn'}
                // A level without a place before it has nothing to add to the sort.
                locked={parsed === null || (index > 0 && levels[index - 1].by < 0)}
                places={places.map((spot) => ({
                  ...spot,
                  taken: levels.some((other, at) => at !== index && other.by === spot.place),
                }))}
                lists={lists}
                orderRef={(element) => {
                  orderRefs.current[index] = element;
                }}
                onPlace={(place) => changeLevel(index, { by: place })}
                onOrder={(order) => changeOrder(index, order)}
              />
            ))}
          </div>
        ) : (
          <SortListEditor
            lists={ownLists}
            onUse={useList}
            onDelete={forgetList}
            onCancel={closeEditor}
            takeList={takeListFromCells}
            prefill={listPrefill}
          />
        )}

        {keys.some((key) => key.list) ? <p className="og-sort-note">{t('sort.listNote')}</p> : null}
        {notKept ? <p className="og-sort-note">{t('sort.listNotKept')}</p> : null}
        {check?.note ? <p className="og-sort-note">{check.note}</p> : null}
        {problem ? (
          <p className="og-cond-problem" role="alert">
            {problem}
          </p>
        ) : null}

        <div className="og-sort-actions">
          <button type="submit" className="og-btn og-btn-primary">
            {t('sort.apply')}
          </button>
          <button type="button" className="og-btn" onClick={onClose}>
            {t('sort.cancel')}
          </button>
        </div>
      </form>
    </SuiteModal>
  );
};
