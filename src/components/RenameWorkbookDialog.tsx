import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { SuiteModal } from './SuiteModal';

interface RenameWorkbookDialogProps {
  title: string;
  onSave: (nextTitle: string) => void;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

export const RenameWorkbookDialog: React.FC<RenameWorkbookDialogProps> = ({
  title,
  onSave,
  onClose,
  returnFocusRef,
}) => {
  const { t } = useI18n();
  const [draft, setDraft] = useState(title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSave(trimmed);
    onClose();
  };

  return (
    <SuiteModal
      ariaLabel={t('rename.title')}
      onClose={onClose}
      initialFocusRef={inputRef}
      returnFocusRef={returnFocusRef}
      className="og-modal-shell"
    >
      <div className="og-modal-head">
        <h2>{t('rename.title')}</h2>
        <button
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('common.close')}
        >
          <X size={15} />
        </button>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="og-modal-body og-data-tools-content">
          <div className="og-data-tools-field">
            <label htmlFor="og-rename-workbook-input">{t('rename.label')}</label>
            <input
              ref={inputRef}
              id="og-rename-workbook-input"
              type="text"
              className="og-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </div>
        </div>
        <div className="og-modal-foot">
          <span />
          <div className="og-modal-foot-actions">
            <button type="button" className="og-btn" onClick={onClose}>
              {t('rename.cancel')}
            </button>
            <button type="submit" className="og-btn og-btn-primary" disabled={!draft.trim()}>
              {t('rename.save')}
            </button>
          </div>
        </div>
      </form>
    </SuiteModal>
  );
};
