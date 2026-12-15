import React, { useState } from 'react';
import { SuiteModal } from './SuiteModal';

interface SheetProtectionDialogProps {
  isProtected: boolean;
  onToggle: (protect: boolean, password?: string) => void;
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
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    if (isProtected) {
      // Unprotect - no password needed in this simple version
      onToggle(false);
      onClose();
    } else {
      // Protect
      if (password !== confirmPassword) {
        setError(t('protection.passwordMismatch'));
        return;
      }
      onToggle(true, password || undefined);
      onClose();
    }
  };

  return (
    <SuiteModal
      ariaLabel={t('protection.dialog.title')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-sheet-protection-dialog"
    >
      <div className="og-sheet-protection-content">
        {isProtected ? (
          <p>{t('protection.dialog.currentlyProtected')}</p>
        ) : (
          <p>{t('protection.dialog.currentlyUnprotected')}</p>
        )}

        {!isProtected && (
          <div className="og-sheet-protection-fields">
            <div className="og-sheet-protection-field">
              <label htmlFor="protection-password">{t('protection.dialog.password')}</label>
              <input
                id="protection-password"
                type="password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(null); }}
                placeholder={t('protection.dialog.passwordPlaceholder')}
                className="og-sheet-protection-input"
              />
            </div>
            <div className="og-sheet-protection-field">
              <label htmlFor="protection-confirm">{t('protection.dialog.confirmPassword')}</label>
              <input
                id="protection-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => { setConfirmPassword(e.target.value); setError(null); }}
                placeholder={t('protection.dialog.confirmPlaceholder')}
                className="og-sheet-protection-input"
              />
            </div>
            <p className="og-sheet-protection-hint">{t('protection.dialog.passwordHint')}</p>
          </div>
        )}

        {error && <div className="og-sheet-protection-error" role="alert">{error}</div>}

        <div className="og-sheet-protection-actions">
          <button type="button" className="og-btn og-btn-secondary" onClick={onClose}>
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