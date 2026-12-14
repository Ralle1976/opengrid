// The list of the defined names: where each one is read, what it stands for and what it is
// worth. From here a name is changed, and one is deleted after a question that says how
// many formulas break from then on.

import React, { useEffect, useRef, useState } from 'react';
import { keyOf, type NameKey } from '../engine/nameRules';
import type { DefinedNameView } from '../engine/workbookNames';
import { shownExpression, type NameDialogActions } from '../hooks/useDefinedNames';
import { deleteQuestion, type NameRefused } from '../hooks/nameMessages';
import { useI18n } from '../i18n/I18nContext';
import type { SheetMeta } from '../types/grid';
import { SuiteModal } from './SuiteModal';

interface NameListDialogProps {
  names: DefinedNameView[];
  sheets: SheetMeta[];
  /** The name whose row gets the focus: the one the form gave back. */
  focus?: NameKey;
  actions: Pick<NameDialogActions, 'readersOf' | 'removeName' | 'editName' | 'closeNameDialog'>;
  /** The viewport of the grid, which gets the focus back when the list closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

export const NameListDialog: React.FC<NameListDialogProps> = ({
  names,
  sheets,
  focus,
  actions,
  returnFocusRef,
}) => {
  const { t, locale } = useI18n();
  // The name whose deletion is being asked about; its question stands under its row.
  const [asking, setAsking] = useState<DefinedNameView | null>(null);
  const [refused, setRefused] = useState<NameRefused | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  // The button that asked about a name; it gets the focus back when the name is kept.
  const askedFrom = useRef<HTMLButtonElement | null>(null);

  // The question comes with its "Keep" under the keys, whatever had the focus before.
  useEffect(() => {
    if (asking) keepRef.current?.focus();
  }, [asking]);

  // Back from the form, the keys are on the name that was worked on.
  useEffect(() => {
    if (!focus) return;
    const row = [...(tableRef.current?.rows ?? [])].find(
      (line) =>
        line.dataset.name?.toLowerCase() === focus.name.toLowerCase() &&
        line.dataset.sheet === (focus.sheetId ?? '')
    );
    (row?.querySelector('button') ?? newRef.current)?.focus();
  }, [focus]);

  const scopeOf = (name: DefinedNameView) =>
    name.sheetId === undefined
      ? t('names.scope.workbook')
      : t('names.scope.sheet', { name: sheets.find((sheet) => sheet.id === name.sheetId)?.name ?? '' });

  const ask = (name: DefinedNameView, button: HTMLButtonElement) => {
    askedFrom.current = button;
    setRefused(null);
    setAsking(name);
  };

  const keep = () => {
    setAsking(null);
    askedFrom.current?.focus();
  };

  const takeAway = () => {
    const failure = asking ? actions.removeName(asking) : null;
    setAsking(null);
    // The row that is gone says that it worked; a sentence says why it did not.
    if (failure) setRefused(failure);
    else newRef.current?.focus();
  };

  return (
    <SuiteModal
      ariaLabel={t('names.aria')}
      className="og-names-panel"
      onClose={actions.closeNameDialog}
      onEscape={() => {
        // A name asked about is kept first; the list itself closes by the next Escape.
        if (!asking) return false;
        keep();
        return true;
      }}
      returnFocusRef={returnFocusRef}
    >
      <h2>{t('names.aria')}</h2>
      <p className="og-names-intro">{t('names.intro')}</p>
      {refused && (
        <p className="og-names-problem" role="alert">
          {refused.text}
        </p>
      )}
      <div className="og-names-toolbar">
        <button type="button" className="og-btn" ref={newRef} onClick={() => actions.editName()}>
          {t('names.new')}
        </button>
      </div>
      {names.length === 0 ? (
        <p className="og-names-empty">{t('names.empty')}</p>
      ) : (
        // The roles are written out: on a narrow screen the rows stack, and a table that is
        // laid out as blocks keeps its meaning only through them.
        <table className="og-names-table" role="table" ref={tableRef}>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">{t('names.col.name')}</th>
              <th scope="col" role="columnheader">{t('names.col.refersTo')}</th>
              <th scope="col" role="columnheader">{t('names.col.value')}</th>
              <th scope="col" role="columnheader">{t('names.col.comment')}</th>
              <th scope="col" role="columnheader">{t('names.col.actions')}</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {names.map((name) => {
              const asked = asking !== null && keyOf(asking) === keyOf(name);
              return (
                <React.Fragment key={keyOf(name)}>
                  <tr role="row" data-name={name.name} data-sheet={name.sheetId ?? ''}>
                    <th scope="row" role="rowheader">
                      <span className="og-names-name">{name.name}</span>
                      <span className="og-names-scope">{scopeOf(name)}</span>
                    </th>
                    <td role="cell" className="og-names-refers" data-label={t('names.col.refersTo')}>
                      {shownExpression(name.expression, locale)}
                    </td>
                    <td role="cell" data-label={t('names.col.value')}>
                      {name.value || '—'}
                    </td>
                    <td role="cell" className="og-names-comment" data-label={t('names.col.comment')}>
                      {name.comment ?? ''}
                    </td>
                    <td role="cell">
                      <div className="og-names-actions">
                        <button
                          type="button"
                          className="og-btn"
                          aria-label={t('names.edit', { name: name.name })}
                          onClick={() => actions.editName({ name: name.name, sheetId: name.sheetId })}
                        >
                          {t('names.change')}
                        </button>
                        <button
                          type="button"
                          className="og-btn og-btn-danger"
                          aria-label={t('names.delete', { name: name.name })}
                          aria-expanded={asked}
                          onClick={(event) => ask(name, event.currentTarget)}
                        >
                          {t('names.remove')}
                        </button>
                      </div>
                    </td>
                  </tr>
                  {asked && (
                    <tr className="og-names-ask" role="row">
                      <td role="cell" colSpan={5}>
                        <p role="alert">{deleteQuestion(actions.readersOf(name), t, name.name)}</p>
                        <div className="og-names-actions">
                          <button type="button" className="og-btn" ref={keepRef} onClick={keep}>
                            {t('names.keep')}
                          </button>
                          <button type="button" className="og-btn og-btn-danger" onClick={takeAway}>
                            {t('names.remove')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="og-names-actions og-names-footer">
        <button type="button" className="og-btn" onClick={actions.closeNameDialog}>
          {t('names.close')}
        </button>
      </div>
    </SuiteModal>
  );
};
