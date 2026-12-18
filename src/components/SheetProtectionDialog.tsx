import React from 'react';
import { X } from 'lucide-react';
import { SuiteModal } from './SuiteModal';

interface SheetProtectionDialogProps {
  isProtected: boolean;
  onToggle: (protect: boolean) => void;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const SheetProtectionDialog: React.FC<SheetProtectionDialogProps> = ({
  isProtected,
  onToggle,
  onClose,
  returnFocusRef,
  t,
}) => {
  const handleSubmit = () => {
    onToggle(!isProtected);
    onClose();
  };

  return (
    <SuiteModal
      ariaLabel={t('protection.dialog.title')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-modal-shell og-sheet-protection-dialog"
    >
      <div className="og-modal-head">
        <h2>{t('protection.dialog.title')}</h2>
        <button
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('common.close')}
        >
          <X size={15} />
        </button>
      </div>
      <div className="og-modal-body og-sheet-protection-content">
        <p>
          {isProtected
            ? t('protection.dialog.currentlyProtected')
            : t('protection.dialog.currentlyUnprotected')}
        </p>
        <p className="og-sheet-protection-hint">{t('protection.blocked')}</p>
      </div>
      <div className="og-modal-foot">
        <span />
        <div className="og-modal-foot-actions">
          <button type="button" className="og-btn" onClick={onClose}>
            {t('dataTools.cancel')}
          </button>
          <button type="button" className="og-btn og-btn-primary" onClick={handleSubmit}>
            {isProtected ? t('protection.dialog.unprotect') : t('protection.dialog.protect')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};