import React, { useRef } from 'react';
import { FilePlus2, FileSpreadsheet, X } from 'lucide-react';
import { EXAMPLE_WORKBOOKS, type ExampleWorkbookId } from '../engine/exampleWorkbooks';
import { localizedFunctionName } from '../engine/formulaLocale';
import { useI18n } from '../i18n/I18nContext';
import { SuiteModal } from './SuiteModal';

interface ExamplesModalProps {
  onSelectExample: (id: ExampleWorkbookId) => void;
  onNewBlank: () => void;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

export const ExamplesModal: React.FC<ExamplesModalProps> = ({
  onSelectExample,
  onNewBlank,
  onClose,
  returnFocusRef,
}) => {
  const { t, locale } = useI18n();
  const closeTopRef = useRef<HTMLButtonElement>(null);

  return (
    <SuiteModal
      ariaLabel={t('examples.aria')}
      onClose={onClose}
      className="og-modal-shell og-examples-modal"
      initialFocusRef={closeTopRef}
      returnFocusRef={returnFocusRef}
    >
      <div className="og-modal-head">
        <h2>{t('examples.title')}</h2>
        <button
          ref={closeTopRef}
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('examples.close')}
          title={t('examples.close')}
        >
          <X size={15} />
        </button>
      </div>

      <div className="og-modal-body">
        <p className="og-popover-intro">{t('examples.intro')}</p>
        <ul className="og-examples-list" data-testid="examples-list">
          {EXAMPLE_WORKBOOKS.map((spec) => (
            <li key={spec.id} className="og-example-card">
              <div className="og-example-main">
                <div className="og-example-title-row">
                  <FileSpreadsheet size={15} className="og-example-icon" aria-hidden="true" />
                  <strong className="og-example-title">{spec.title[locale]}</strong>
                </div>
                <p className="og-example-subtitle">{spec.subtitle[locale]}</p>
                <div className="og-example-chips">
                  {spec.formulas.map((fn) => (
                    <span key={fn} className="og-formula-chip">
                      {localizedFunctionName(fn, locale)}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="og-btn og-btn-primary og-example-load-btn"
                data-example-id={spec.id}
                onClick={() => {
                  onSelectExample(spec.id);
                  onClose();
                }}
              >
                {t('examples.loadBtn')}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="og-modal-foot">
        <button
          type="button"
          className="og-btn"
          data-new-blank
          onClick={() => {
            onNewBlank();
            onClose();
          }}
        >
          <FilePlus2 size={14} />
          <span>{t('examples.newBlankBtn')}</span>
        </button>
        <button type="button" className="og-btn" onClick={onClose}>
          {t('examples.close')}
        </button>
      </div>
    </SuiteModal>
  );
};
