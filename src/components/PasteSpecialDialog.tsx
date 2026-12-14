import React, { useState } from 'react';
import type { ClipboardInfo } from '../engine/clipboard';
import type { PasteMode, PasteRequest } from '../engine/paste';
import { useI18n } from '../i18n/I18nContext';
import { SuiteModal } from './SuiteModal';

interface PasteSpecialDialogProps {
  /** What the grid holds; `null` when it holds no copy of its own. */
  clipboard: ClipboardInfo | null;
  onApply: (request: PasteRequest) => void;
  onClose: () => void;
  /** Where the focus goes when the dialog closes. */
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

const CHOICES = [
  { mode: 'all', label: 'paste.all' },
  { mode: 'values', label: 'paste.values' },
  { mode: 'formats', label: 'paste.formats' },
] as const satisfies readonly { mode: PasteMode; label: string }[];

/**
 * The paste special: what of the copy is written into the sheet - everything, its
 * values or its look - and whether the copy is mirrored, so that a row becomes a column.
 */
export const PasteSpecialDialog: React.FC<PasteSpecialDialogProps> = ({
  clipboard,
  onApply,
  onClose,
  returnFocusRef,
}) => {
  const { t } = useI18n();
  const [mode, setMode] = useState<PasteMode>('all');
  const [transpose, setTranspose] = useState(false);

  // A copy of one cell mirrored is the same cell; a copy without a look has no look to paste.
  const oneCell = clipboard !== null && clipboard.rows === 1 && clipboard.cols === 1;
  const noFormats = clipboard !== null && !clipboard.hasFormats;
  const nothingToPaste = clipboard === null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (nothingToPaste) return;
    onApply({ mode: mode === 'formats' && noFormats ? 'all' : mode, transpose: transpose && !oneCell });
  };

  return (
    <SuiteModal
      ariaLabel={t('paste.aria')}
      onClose={onClose}
      className="og-paste-panel"
      returnFocusRef={returnFocusRef}
    >
      <form className="og-paste-form" onSubmit={submit}>
        <h2>{t('paste.title')}</h2>

        <fieldset className="og-paste-choices">
          <legend className="og-paste-legend">{t('paste.group')}</legend>
          {CHOICES.map((choice) => {
            const locked = choice.mode === 'formats' && noFormats;
            return (
              <label className="og-paste-choice" key={choice.mode}>
                <input
                  type="radio"
                  name="og-paste-mode"
                  value={choice.mode}
                  checked={mode === choice.mode}
                  disabled={locked}
                  onChange={() => setMode(choice.mode)}
                />
                <span>{t(choice.label as Parameters<typeof t>[0])}</span>
              </label>
            );
          })}
        </fieldset>

        <label className="og-paste-choice">
          <input
            type="checkbox"
            checked={transpose && !oneCell}
            disabled={oneCell}
            onChange={(e) => setTranspose(e.target.checked)}
          />
          <span>{t('paste.transpose')}</span>
        </label>

        {nothingToPaste ? <p className="og-paste-note">{t('paste.noCopy')}</p> : null}
        {noFormats ? <p className="og-paste-note">{t('paste.noFormats')}</p> : null}

        <div className="og-paste-actions">
          <button type="submit" className="og-btn og-btn-primary" disabled={nothingToPaste}>
            {t('paste.apply')}
          </button>
          <button type="button" className="og-btn" onClick={onClose}>
            {t('paste.cancel')}
          </button>
        </div>
      </form>
    </SuiteModal>
  );
};
