import React from 'react';
import {
  FunctionSquare,
  Sigma,
  ListChecks,
  BookmarkPlus,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { FormatToolbarProps } from './ribbonProps';

/** The `formulas` tab of the ribbon: the groups it shows and what they do. */
export const FormulasTab: React.FC<FormatToolbarProps> = ({
  onOpenFunctionCatalog,
  onQuickFormula,
  onOpenNameManager,
  onDefineName,
}) => {
  const { t } = useI18n();

  return (

          <>
            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn og-btn-primary"
                  onClick={onOpenFunctionCatalog}
                  title={t('formula.fxTitle')}
                >
                  <FunctionSquare size={14} />
                  <span>{t('formula.fxLabel')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={() => onQuickFormula('SUM')}
                  title={t('toolbar.quickSumTitle')}
                >
                  <Sigma size={14} />
                  <span>{t('toolbar.quickSum')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={() => onQuickFormula('AVERAGE')}
                  title={t('toolbar.quickAvgTitle')}
                >
                  <span>{t('toolbar.quickAvg')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={() => onQuickFormula('COUNT')}
                  title={t('toolbar.quickCountTitle')}
                >
                  <span>{t('toolbar.quickCount')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={() => onQuickFormula('MIN')}
                  title={t('toolbar.quickMinTitle')}
                >
                  <span>{t('toolbar.quickMin')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={() => onQuickFormula('MAX')}
                  title={t('toolbar.quickMaxTitle')}
                >
                  <span>{t('toolbar.quickMax')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.functionLibrary')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn"
                  onClick={onOpenNameManager}
                  title={`${t('names.manage')} (Ctrl+F3)`}
                >
                  <ListChecks size={14} />
                  <span>{t('names.manage')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onDefineName}
                  title={t('names.listTitle')}
                >
                  <BookmarkPlus size={14} />
                  <span>{t('names.define')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.definedNames')}</span>
            </div>
          </>
  );
};
