import React, { useState } from 'react';
import { MAX_ENTRY_LENGTH, listLabel, parseList } from '../core/sortLists';
import type { TakeListFromCells } from '../core/listFromCells';
import { formatRangeRef, parseRangeText } from '../engine/address';
import type { CellRange } from '../types/grid';
import { useI18n } from '../i18n/I18nContext';

interface SortListEditorProps {
  /** The lists the user made before. */
  lists: readonly (readonly string[])[];
  /**
   * Hands over the entries the list keeps, and the list they take the place of: its number,
   * or `null` for a list that is new.
   */
  onUse: (entries: string[], replaces: number | null) => void;
  onDelete: (index: number) => void;
  onCancel: () => void;
  /** What a list takes from the cells of a range, or what kept it from taking. */
  takeList: (range: CellRange) => TakeListFromCells;
  /** The range the dialog is on, when it is one row or one column, as the field starts with. */
  prefill: string;
}

/** The choice of the lists that is none: what is typed belongs to a new list. */
const NEW = -1;

/**
 * Where a custom list is made: the lists the user made - one of them to change it - and
 * the entries, one per line. A list is kept when it is used, not when the sort runs.
 */
export const SortListEditor: React.FC<SortListEditorProps> = ({
  lists,
  onUse,
  onDelete,
  onCancel,
  takeList,
  prefill,
}) => {
  const { t } = useI18n();
  const [chosen, setChosen] = useState(NEW);
  const [text, setText] = useState('');
  const [rangeText, setRangeText] = useState(prefill);
  const [problem, setProblem] = useState<string | null>(null);
  // The words about the cells left out: they speak of the last import.
  const [note, setNote] = useState<string | null>(null);

  const choose = (index: number) => {
    setChosen(index);
    setText(index === NEW ? '' : lists[index].join('\n'));
    setProblem(null);
    setNote(null);
  };

  const use = () => {
    const tooLong = text.split('\n').some((line) => line.trim().length > MAX_ENTRY_LENGTH);
    const entries = parseList(text);
    if (tooLong) setProblem(t('sort.listTooLong', { max: MAX_ENTRY_LENGTH }));
    else if (entries.length < 2) setProblem(t('sort.listTooShort'));
    else onUse(entries, chosen === NEW ? null : chosen);
  };

  /**
   * The entries the cells of a range give: the words for what went wrong are the words
   * of the interface, and the entries land in the field, where the user can change them
   * before the list is used.
   */
  const take = () => {
    // A take that took nothing is not the last import: its note has to go, so an old
    // word about cells left out does not stand beside a refusal it does not belong to.
    const parsed = parseRangeText(rangeText);
    if (!parsed) {
      setProblem(t('sort.badRange'));
      setNote(null);
      return;
    }
    const result = takeList(parsed);
    if (!result.ok) {
      setProblem(
        result.why === 'outside'
          ? t('sort.outside', { range: formatRangeRef(parsed) })
          : t('sort.listFromCellsLine')
      );
      setNote(null);
      return;
    }
    setText(result.entries.join('\n'));
    setProblem(result.entries.length < 2 ? t('sort.listTooShort') : null);
    setNote(result.leftOut > 0 ? t('sort.listFromCellsLeftOut', { n: result.leftOut }) : null);
  };

  return (
    <div className="og-sort-editor" role="group" aria-label={t('sort.customListTitle')}>
      <h3 className="og-sort-editor-title">{t('sort.customListTitle')}</h3>

      <label className="og-sort-field">
        <span>{t('sort.listStored')}</span>
        <select
          className="og-select"
          value={chosen}
          onChange={(e) => choose(Number(e.target.value))}
        >
          <option value={NEW}>{t('sort.newListChoice')}</option>
          {lists.map((list, index) => (
            <option key={index} value={index}>
              {listLabel(list)}
            </option>
          ))}
        </select>
      </label>

      <label className="og-sort-field">
        <span>{t('sort.listEntries')}</span>
        <textarea
          className="og-input og-sort-list-text"
          rows={5}
          autoFocus
          value={text}
          placeholder={t('sort.listPlaceholder')}
          aria-invalid={problem !== null}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
        />
      </label>

      <div className="og-sort-field">
        <label className="og-sort-fromcells">
          <span>{t('sort.listFromCells')}</span>
          <input
            type="text"
            className="og-input og-sort-list-range"
            value={rangeText}
            placeholder={t('sort.listFromCellsPlaceholder')}
            onChange={(e) => {
              setRangeText(e.target.value);
              setProblem(null);
              setNote(null);
            }}
          />
        </label>
        <button type="button" className="og-btn" onClick={take}>
          {t('sort.listFromCellsImport')}
        </button>
      </div>

      {note ? <p className="og-sort-note">{note}</p> : null}
      {problem ? (
        <p className="og-cond-problem" role="alert">
          {problem}
        </p>
      ) : null}

      <div className="og-sort-actions">
        <button type="button" className="og-btn og-btn-primary" onClick={use}>
          {t('sort.listUse')}
        </button>
        {chosen !== NEW ? (
          <button type="button" className="og-btn" onClick={() => onDelete(chosen)}>
            {t('sort.listForget')}
          </button>
        ) : null}
        <button type="button" className="og-btn" onClick={onCancel}>
          {t('sort.cancel')}
        </button>
      </div>
    </div>
  );
};
