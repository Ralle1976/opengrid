// The first-visit tour: three steps in a small card, bottom right, that never
// blocks the grid. Done/Skip hands over to the app; nothing of the visit is written
// to the browser, for the tour is offered again any time from Help.

import React, { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

const STEP_KEYS = [
  { title: 'tour.s1Title', body: 'tour.s1Body' },
  { title: 'tour.s2Title', body: 'tour.s2Body' },
  { title: 'tour.s3Title', body: 'tour.s3Body' },
] as const;

export const OnboardingTour: React.FC<{ onDone: (step: number) => void }> = ({ onDone }) => {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const last = step === STEP_KEYS.length - 1;

  return (
    <aside
      className="og-tour"
      role="dialog"
      aria-label={t('tour.title')}
      data-test="onboarding-tour"
    >
      <div className="og-tour-head">
        <strong>{t('tour.title')}</strong>
        <span className="og-tour-count">{t('tour.stepCount', { current: step + 1, total: STEP_KEYS.length })}</span>
      </div>
      <p className="og-tour-title">{t(STEP_KEYS[step].title)}</p>
      <p className="og-tour-body">{t(STEP_KEYS[step].body)}</p>
      <div className="og-tour-actions">
        <button type="button" className="og-btn" onClick={() => onDone(step)}>
          {t('tour.skip')}
        </button>
        <div className="og-tour-nav">
          <button
            type="button"
            className="og-btn"
            onClick={() => setStep((prev) => Math.max(0, prev - 1))}
            disabled={step === 0}
          >
            {t('tour.back')}
          </button>
          <button
            type="button"
            className="og-btn og-btn-primary"
            onClick={() => (last ? onDone(step) : setStep(step + 1))}
          >
            {last ? t('tour.done') : t('tour.next')}
          </button>
        </div>
      </div>
    </aside>
  );
};
