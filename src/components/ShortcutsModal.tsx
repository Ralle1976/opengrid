import React, { useRef, useState } from 'react';
import { BookOpen, ExternalLink, FunctionSquare, Play, X } from 'lucide-react';
import type { SuiteCommand } from '../core/commands';
import type { ExampleWorkbookId } from '../engine/exampleWorkbooks';
import { ENGINE_FUNCTION_COUNT } from '../engine/formulaDocs';
import { toLocalizedFormula } from '../engine/formulaLocale';
import { commandLabel } from '../i18n/commandLabels';
import { useI18n } from '../i18n/I18nContext';
import { SuiteModal } from './SuiteModal';

interface ShortcutsModalProps {
  commands: readonly SuiteCommand[];
  onClose: () => void;
  onStartTour?: () => void;
  onInsertFormula?: (formula: string) => void;
  onLoadExample?: (id: ExampleWorkbookId) => void;
  onOpenFunctionCatalog?: () => void;
}

type HelpSectionFilter = 'all' | 'formulas' | 'import' | 'keys';

const WIKI_HOME_URL = 'https://github.com/Ralle1976/opengrid/wiki';
const WIKI_FORMULAS_URL = 'https://github.com/Ralle1976/opengrid/wiki/Formel-Referenz-und-Beispiele';

// The key names stay English: they name keys on the keyboard, not words in the interface.
const GRID_ROW_KEYS = [
  'shortcuts.navigate',
  'shortcuts.jump',
  'shortcuts.extend',
  'shortcuts.selectAll',
  'shortcuts.nameBox',
  'shortcuts.edit',
  'shortcuts.cancel',
  'shortcuts.copy',
  'shortcuts.undoRedo',
  'shortcuts.clear',
] as const;

const GRID_ROW_KBD: Record<(typeof GRID_ROW_KEYS)[number], string> = {
  'shortcuts.navigate': 'Arrow keys / Tab / Enter',
  'shortcuts.jump': 'Ctrl + Arrow',
  'shortcuts.extend': 'Shift + Arrow / Drag',
  'shortcuts.selectAll': 'Ctrl + A',
  'shortcuts.nameBox': 'Name box + Enter',
  'shortcuts.edit': 'F2 / Double-click / Type',
  'shortcuts.cancel': 'Escape',
  'shortcuts.copy': 'Ctrl+C / X / V',
  'shortcuts.undoRedo': 'Ctrl+Z / Ctrl+Y',
  'shortcuts.clear': 'Delete / Backspace',
};

const QUICK_FORMULAS: ReadonlyArray<{
  canonical: string;
  label: { en: string; de: string };
  exampleId: ExampleWorkbookId;
}> = [
  {
    canonical: '=PMT(0.05/12,60,-20000)',
    label: { en: 'Monthly loan payment (PMT)', de: 'Monatliche Kreditrate (RMZ / PMT)' },
    exampleId: 'loan-amortization',
  },
  {
    canonical: '=SUMIFS(E3:E14,A3:A14,"IT & Cloud",B3:B14,"Q1")',
    label: { en: 'Multi-criteria sum (SUMIFS)', de: 'Summe mit mehreren Kriterien (SUMMEWENNS)' },
    exampleId: 'quarterly-budget',
  },
  {
    canonical: '=XLOOKUP("SKU-104",A3:A10,E3:E10,0)',
    label: { en: 'Modern bidirectional lookup (XLOOKUP)', de: 'Moderner Verweis (XVERWEIS / XLOOKUP)' },
    exampleId: 'product-catalog',
  },
  {
    canonical: '=STDEV(B3:B14)',
    label: { en: 'Sample standard deviation (STDEV)', de: 'Stichproben-Standardabweichung (STABW)' },
    exampleId: 'revenue-kpis',
  },
  {
    canonical: '=DAYS(DATE(2026,12,31),TODAY())',
    label: { en: 'Calendar days between dates (DAYS)', de: 'Kalendertage zwischen Daten (TAGE)' },
    exampleId: 'project-schedule',
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  commands,
  onClose,
  onStartTour,
  onInsertFormula,
  onLoadExample,
  onOpenFunctionCatalog,
}) => {
  const { t, locale } = useI18n();
  const closeTopRef = useRef<HTMLButtonElement>(null);
  const [section, setSection] = useState<HelpSectionFilter>('all');

  // The copy, the cut and the paste stand in the list above on the line that names their chords.
  const chordsOfTheGrid = ['edit.copy', 'edit.cut', 'edit.paste'];
  const globalShortcutCommands = commands.filter(
    (cmd) => Boolean(cmd.shortcut) && !chordsOfTheGrid.includes(cmd.id)
  );

  const showFormulas = section === 'all' || section === 'formulas';
  const showImport = section === 'all' || section === 'import';
  const showKeys = section === 'all' || section === 'keys';

  return (
    <SuiteModal
      ariaLabel={t('shortcuts.aria')}
      onClose={onClose}
      className="og-modal-shell og-help-modal"
      initialFocusRef={closeTopRef}
    >
      <div className="og-modal-head">
        <h2>{t('shortcuts.title')}</h2>
        <button
          ref={closeTopRef}
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('shortcuts.closeTop')}
          title={t('shortcuts.closeTop')}
        >
          <X size={15} />
        </button>
      </div>

      <div className="og-help-filter-bar" role="tablist" aria-label={t('shortcuts.title')}>
        {(
          [
            ['all', 'shortcuts.filterAll'],
            ['formulas', 'shortcuts.filterQuick'],
            ['import', 'shortcuts.filterImport'],
            ['keys', 'shortcuts.filterKeys'],
          ] as const
        ).map(([id, key]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={section === id}
            className={`og-fx-cat-chip ${section === id ? 'is-active' : ''}`}
            onClick={() => setSection(id)}
          >
            {t(key)}
          </button>
        ))}
      </div>

      <div className="og-modal-body">
        {showFormulas && (
          <>
            <div className="og-help-wiki-box" data-testid="help-wiki-box">
              <div className="og-help-wiki-head">
                <BookOpen size={15} aria-hidden="true" />
                <strong>{t('shortcuts.wikiTitle')}</strong>
              </div>
              <p className="og-popover-intro">{t('shortcuts.wikiIntro')}</p>
              <div className="og-help-wiki-links">
                <a
                  href={WIKI_HOME_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="og-btn"
                >
                  <span>{t('shortcuts.wikiHomeLink')}</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
                <a
                  href={WIKI_FORMULAS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="og-btn og-btn-primary"
                >
                  <span>{t('shortcuts.wikiFormulasLink')}</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="og-help-section-head">
              <h3 className="og-popover-subhead">{t('shortcuts.quickTryTitle')}</h3>
              {onOpenFunctionCatalog && (
                <button
                  type="button"
                  className="og-btn og-btn-xs"
                  onClick={() => {
                    onClose();
                    onOpenFunctionCatalog();
                  }}
                >
                  <FunctionSquare size={12} />
                  <span>{t('shortcuts.openCatalog', { count: ENGINE_FUNCTION_COUNT })}</span>
                </button>
              )}
            </div>
            <p className="og-popover-intro">
              {t('shortcuts.formulasIntro', { count: ENGINE_FUNCTION_COUNT })}
            </p>
            <p className="og-popover-intro">{t('shortcuts.quickTryIntro')}</p>
            <ul className="og-help-quick-list">
              {QUICK_FORMULAS.map((item) => {
                const localized = toLocalizedFormula(item.canonical, locale);
                return (
                  <li key={item.canonical} className="og-help-quick-row">
                    <div className="og-help-quick-main">
                      <code className="og-help-formula-code">{localized}</code>
                      <span className="og-help-formula-label">{item.label[locale]}</span>
                    </div>
                    <div className="og-help-quick-actions">
                      {onInsertFormula && (
                        <button
                          type="button"
                          className="og-btn og-btn-xs"
                          onClick={() => {
                            onInsertFormula(localized);
                            onClose();
                          }}
                        >
                          {t('shortcuts.insertInCell')}
                        </button>
                      )}
                      {onLoadExample && (
                        <button
                          type="button"
                          className="og-btn og-btn-xs"
                          onClick={() => {
                            onLoadExample(item.exampleId);
                            onClose();
                          }}
                        >
                          <Play size={11} aria-hidden="true" />
                          <span>{t('shortcuts.testInDemo')}</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {showImport && (
          <>
            <h3 className="og-popover-subhead">{t('shortcuts.importTitle')}</h3>
            <ul className="og-help-import-list">
              <li>{t('shortcuts.importStep1')}</li>
              <li>{t('shortcuts.importStep2')}</li>
              <li>{t('shortcuts.importStep3')}</li>
              <li>{t('shortcuts.importStep4')}</li>
            </ul>
          </>
        )}

        {showKeys && (
          <>
            <h3 className="og-popover-subhead">{t('shortcuts.navTitle')}</h3>
            <ul className="og-popover-list">
              {GRID_ROW_KEYS.map((key) => (
                <li key={key}>
                  <span>{t(key)}</span>
                  <span className="og-kbd">{GRID_ROW_KBD[key]}</span>
                </li>
              ))}
              {globalShortcutCommands.map((cmd) => (
                <li key={cmd.id}>
                  <span>{commandLabel(cmd, t)}</span>
                  <span className="og-kbd">{cmd.shortcut}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="og-modal-foot">
        {onStartTour ? (
          <button
            type="button"
            className="og-btn"
            data-start-tour
            onClick={() => {
              onClose();
              onStartTour();
            }}
          >
            {t('shortcuts.startTour')}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="og-btn og-btn-primary" onClick={onClose}>
          {t('shortcuts.close')}
        </button>
      </div>
    </SuiteModal>
  );
};
