// The form of one defined name: what it is called, where it is read, what it stands for and
// a comment. What a formula could not read is refused in a sentence, at the field it was typed in.

import React, { useEffect, useId, useRef, useState } from 'react';
import type { DefinedNameView } from '../engine/workbookNames';
import { shownExpression, type NameDialogActions } from '../hooks/useDefinedNames';
import type { NameField, NameRefused } from '../hooks/nameMessages';
import { useI18n } from '../i18n/I18nContext';
import type { SheetMeta } from '../types/grid';
import { SuiteModal } from './SuiteModal';

interface NameFieldsDialogProps {
  /** The name being changed; without it the form makes a new one. */
  current?: DefinedNameView;
  /** True when the list of the names is what the form goes back to. */
  fromList: boolean;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  /** What the Name Box shows for the selected cells: what a new name stands for. */
  selectionRef: string;
  actions: Pick<NameDialogActions, 'saveName' | 'backToList' | 'closeNameDialog'>;
  /** The viewport of the grid, which gets the focus back when the form closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

export const NameFieldsDialog: React.FC<NameFieldsDialogProps> = ({
  current,
  fromList,
  sheets,
  activeSheetIndex,
  selectionRef,
  actions,
  returnFocusRef,
}) => {
  const { t, locale } = useI18n();
  const [name, setName] = useState(current?.name ?? '');
  const [scope, setScope] = useState(current?.sheetId ?? '');
  const [expression, setExpression] = useState(
    current ? shownExpression(current.expression, locale) : selectionRef
  );
  const [comment, setComment] = useState(current?.comment ?? '');
  const [problem, setProblem] = useState<NameRefused | null>(null);
  const problemId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const scopeRef = useRef<HTMLSelectElement>(null);
  const refersRef = useRef<HTMLInputElement>(null);

  const scoped = sheets.find((sheet) => sheet.id === scope);
  // The sheet a reference without a sheet of its own is read on.
  const contextSheet = scoped ?? sheets[activeSheetIndex];

  // A name that is changed is selected whole, as a file is when its name is changed.
  useEffect(() => {
    nameRef.current?.focus();
    nameRef.current?.select();
  }, []);

  const leave = () => (fromList ? actions.backToList(current) : actions.closeNameDialog());

  // A sentence belongs to what was typed; the next keystroke answers it.
  const edit = (set: (text: string) => void) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    set(event.target.value);
    setProblem(null);
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const failure = actions.saveName(current, {
      name,
      expression,
      sheetId: scoped?.id,
      comment: comment.trim() || undefined,
      contextSheetId: contextSheet?.id,
    });
    if (failure) {
      // The keys go to the field that was refused, where the sentence is read with it.
      (failure.field === 'name' ? nameRef : failure.field === 'scope' ? scopeRef : refersRef).current?.focus();
      setProblem(failure);
      return;
    }
    // Back in the list, the keys are on the name as it is called now.
    if (fromList) actions.backToList({ name: name.trim(), sheetId: scoped?.id });
    else actions.closeNameDialog();
  };

  const marked = (field: NameField) => ({
    'aria-invalid': problem?.field === field,
    'aria-describedby': problem?.field === field ? problemId : undefined,
  });

  const title = current ? t('names.edit', { name: current.name }) : t('names.new');

  return (
    <SuiteModal ariaLabel={title} className="og-names-panel" onClose={leave} returnFocusRef={returnFocusRef}>
      <h2>{title}</h2>
      <form className="og-names-form" onSubmit={submit} noValidate>
        <label className="og-names-field">
          <span>{t('names.col.name')}</span>
          <input
            ref={nameRef}
            className="og-input"
            type="text"
            value={name}
            spellCheck={false}
            {...marked('name')}
            onChange={edit(setName)}
          />
        </label>
        <label className="og-names-field">
          <span>{t('names.field.scope')}</span>
          <select
            ref={scopeRef}
            className="og-select"
            value={scope}
            {...marked('scope')}
            onChange={edit(setScope)}
          >
            <option value="">{t('names.scope.workbook')}</option>
            {sheets.map((sheet) => (
              <option key={sheet.id} value={sheet.id}>
                {t('names.scope.sheet', { name: sheet.name })}
              </option>
            ))}
          </select>
        </label>
        <p className="og-names-note">{t('names.scopeNote', { sheet: contextSheet?.name ?? '' })}</p>
        <label className="og-names-field">
          <span>{t('names.col.refersTo')}</span>
          <input
            ref={refersRef}
            className="og-input"
            type="text"
            value={expression}
            spellCheck={false}
            {...marked('refersTo')}
            onChange={edit(setExpression)}
          />
        </label>
        <label className="og-names-field">
          <span>{t('names.col.comment')}</span>
          <input className="og-input" type="text" value={comment} onChange={edit(setComment)} />
        </label>
        {problem && (
          <p className="og-names-problem" role="alert" id={problemId}>
            {problem.text}
          </p>
        )}
        <div className="og-names-actions">
          <button type="submit" className="og-btn og-btn-primary">
            {t('names.save')}
          </button>
          {fromList ? (
            <button type="button" className="og-btn" onClick={() => actions.backToList(current)}>
              {t('names.back')}
            </button>
          ) : (
            <button type="button" className="og-btn" onClick={leave}>
              {t('names.cancel')}
            </button>
          )}
        </div>
      </form>
    </SuiteModal>
  );
};
