import React from 'react';
import type { ExampleWorkbookId } from '../../engine/exampleWorkbooks';
import { ENGINE_FUNCTION_COUNT } from '../../engine/formulaDocs';
import { toLocalizedFormula } from '../../engine/formulaLocale';
import { FORMULA_RECIPES } from '../../help/helpFormulas';
import { useI18n } from '../../i18n/I18nContext';

interface HelpFormulasTabProps {
  onInsertFormula?: (formula: string) => void;
  onLoadExample?: (id: ExampleWorkbookId) => void;
  onOpenFunctionCatalog?: () => void;
  /** Closes the help, before another dialog of the workbench opens. */
  onClose: () => void;
}

export const HelpFormulasTab: React.FC<HelpFormulasTabProps> = ({
  onInsertFormula,
  onLoadExample,
  onOpenFunctionCatalog,
  onClose,
}) => {
  const { t, locale } = useI18n();

  return (
    <>
      <h3 className="og-popover-subhead og-help-first-head">{t('help.formulas.title')}</h3>
      <p className="og-popover-intro">{t('help.formulas.intro', { count: ENGINE_FUNCTION_COUNT })}</p>
      {onOpenFunctionCatalog && (
        <p className="og-popover-intro">
          <button
            type="button"
            className="og-btn og-btn-xs"
            onClick={() => {
              onClose();
              onOpenFunctionCatalog();
            }}
          >
            {t('help.formulas.openCatalog', { count: ENGINE_FUNCTION_COUNT })}
          </button>
        </p>
      )}

      <h3 className="og-popover-subhead">{t('help.formulas.quickTitle')}</h3>
      <p className="og-popover-intro">{t('help.formulas.quickIntro')}</p>
      <ul className="og-help-recipe-list">
        {FORMULA_RECIPES.map((recipe) => {
          const formula = toLocalizedFormula(recipe.canonical, locale);
          return (
            <li key={recipe.canonical} className="og-help-recipe">
              <div className="og-help-recipe-main">
                <code className="og-help-formula-code">{formula}</code>
                <span className="og-help-formula-label">{recipe.label[locale]}</span>
              </div>
              <div className="og-help-recipe-actions">
                {onInsertFormula && (
                  <button
                    type="button"
                    className="og-btn og-btn-xs"
                    onClick={() => {
                      onInsertFormula(formula);
                      onClose();
                    }}
                  >
                    {t('help.formulas.insert')}
                  </button>
                )}
                {onLoadExample && (
                  <button
                    type="button"
                    className="og-btn og-btn-xs"
                    onClick={() => {
                      onLoadExample(recipe.exampleId);
                      onClose();
                    }}
                  >
                    {t('help.formulas.openDemo')}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
};
