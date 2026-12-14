import React from 'react';
import { BookOpen, FileSpreadsheet, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { useWorkbookController } from '../hooks/useWorkbookController';

type Ctrl = ReturnType<typeof useWorkbookController>;

/**
 * The hint a fresh, still empty sheet shows: the two doors into the workbench - the
 * example workbooks and the help - and a way to send the hint away for the session.
 */
export const EmptyStarterHint: React.FC<{ ctrl: Ctrl; onDismiss: () => void }> = ({
  ctrl,
  onDismiss,
}) => {
  const { t } = useI18n();
  return (
    <div className="og-empty-hint" data-testid="empty-starter-hint">
      <span className="og-empty-hint-text">{t('emptyHint.text')}</span>
      <div className="og-empty-hint-actions">
        <button
          type="button"
          className="og-btn og-btn-xs og-btn-primary"
          data-open-examples-hint
          onClick={() => {
            ctrl.setShowHelp(false);
            ctrl.setShowCommandPalette(false);
            ctrl.setShowExamples(true);
          }}
        >
          <FileSpreadsheet size={12} aria-hidden="true" />
          <span>{t('emptyHint.examplesBtn')}</span>
        </button>
        <button
          type="button"
          className="og-btn og-btn-xs"
          onClick={() => {
            ctrl.setShowCommandPalette(false);
            ctrl.setShowExamples(false);
            ctrl.setShowHelp(true);
          }}
        >
          <BookOpen size={12} aria-hidden="true" />
          <span>{t('emptyHint.helpBtn')}</span>
        </button>
        <button
          type="button"
          className="og-btn og-btn-icon og-empty-hint-close"
          onClick={onDismiss}
          aria-label={t('emptyHint.dismiss')}
          title={t('emptyHint.dismiss')}
        >
          <X size={12} />
        </button>
      </div>
    </div>
  );
};
