import React, { useEffect } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { Notice } from '../hooks/useNotice';

interface NoticeBannerProps {
  notice: Notice;
  onDismiss: () => void;
}

// How long a message about work done stays; a refusal stays until the user dismisses it.
const DONE_SECONDS = 8;

/** Says what was done or why something was refused. */
export const NoticeBanner: React.FC<NoticeBannerProps> = ({ notice, onDismiss }) => {
  const { t } = useI18n();
  const done = notice.kind === 'done';
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(onDismiss, DONE_SECONDS * 1000);
    return () => window.clearTimeout(timer);
    // The serial and not the sentence: the same words a second time are a second message.
  }, [done, notice.serial, onDismiss]);
  // A refusal waits for an answer, so `Escape` ends it. A message about work that went
  // through floats and goes away on its own.
  useEffect(() => {
    if (done) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [done, notice.serial, onDismiss]);
  return (
    <div className={done ? 'og-notice og-notice-done' : 'og-notice'} role={done ? 'status' : 'alert'}>
      {done ? (
        <Check size={15} aria-hidden="true" />
      ) : (
        <AlertTriangle size={15} aria-hidden="true" />
      )}
      <span className="og-notice-text">{notice.text}</span>
      <button
        type="button"
        className="og-btn og-btn-icon og-notice-dismiss"
        onClick={onDismiss}
        aria-label={t('notice.dismiss')}
        title={t('notice.dismissTitle')}
      >
        <X size={14} />
      </button>
    </div>
  );
};
