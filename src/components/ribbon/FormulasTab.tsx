import React from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpLeft,
  BookmarkPlus,
  Eraser,
  FunctionSquare,
  GitBranch,
  ListChecks,
  Sigma,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { FormatToolbarProps } from './ribbonProps';

/** The `formulas` tab of the ribbon: the groups it shows and what they do. */
export const FormulasTab: React.FC<FormatToolbarProps> = ({
  onOpenFunctionCatalog,
  onQuickFormula,
  onOpenNameManager,
  onDefineName,
  auditOpen = false,
  auditErrorCount = 0,
  onToggleAuditPanel,
  onTracePrecedents,
  onTraceDependents,
  onClearTrace,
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

      <span className="og-divider-v" aria-hidden="true" />

      <div className="og-ribbon-group">
        <div className="og-ribbon-controls">
          <button
            type="button"
            className={`og-btn ${auditOpen ? 'og-btn-active' : ''}`}
            aria-pressed={auditOpen}
            onClick={onToggleAuditPanel}
            title={t('toolbar.formulaAuditTitle')}
            data-ribbon-formula-audit
          >
            <GitBranch size={14} />
            <span>{t('toolbar.formulaAudit')}</span>
            {auditErrorCount > 0 && (
              <span className="og-ribbon-error-pill" aria-label={t('formulaAudit.errorSummaryBadge', { count: auditErrorCount })}>
                <AlertTriangle size={11} aria-hidden="true" />
                <span>{auditErrorCount}</span>
              </span>
            )}
          </button>
          <button
            type="button"
            className="og-btn"
            onClick={onTracePrecedents}
            title={t('toolbar.tracePrecedentsTitle')}
            data-ribbon-trace-precedents
          >
            <ArrowUpLeft size={14} />
            <span>{t('toolbar.tracePrecedents')}</span>
          </button>
          <button
            type="button"
            className="og-btn"
            onClick={onTraceDependents}
            title={t('toolbar.traceDependentsTitle')}
            data-ribbon-trace-dependents
          >
            <ArrowDownRight size={14} />
            <span>{t('toolbar.traceDependents')}</span>
          </button>
          <button
            type="button"
            className="og-btn"
            onClick={onClearTrace}
            title={t('toolbar.clearTraceTitle')}
            data-ribbon-clear-trace
          >
            <Eraser size={14} />
            <span>{t('toolbar.clearTrace')}</span>
          </button>
        </div>
        <span className="og-ribbon-group-label">{t('ribbon.group.formulaAudit')}</span>
      </div>
    </>
  );
};
