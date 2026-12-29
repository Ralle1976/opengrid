// The function guide behind the fx button: search across all 400+ HyperFormula
// functions, filter by category (including Finance), and insert a one-click example
// in the language of the interface.

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  ENGINE_FUNCTION_COUNT,
  allEngineCatalogEntries,
  signatureText,
  type FunctionCategory,
} from '../engine/formulaDocs';
import { toLocalizedFormula } from '../engine/formulaLocale';
import { useI18n } from '../i18n/I18nContext';

interface FunctionCatalogProps {
  onClose: () => void;
  /** Receives the complete example formula, localized, with the leading "=". */
  onInsert: (formula: string) => void;
}

const CATEGORIES: FunctionCategory[] = [
  'finance',
  'math',
  'stats',
  'logic',
  'text',
  'date',
  'lookup',
  'info',
  'engineering',
  'database',
];

const CATEGORY_LABEL: Record<FunctionCategory, Parameters<ReturnType<typeof useI18n>['t']>[0]> = {
  finance: 'formula.cat.finance',
  math: 'formula.cat.math',
  stats: 'formula.cat.stats',
  logic: 'formula.cat.logic',
  text: 'formula.cat.text',
  date: 'formula.cat.date',
  lookup: 'formula.cat.lookup',
  info: 'formula.cat.info',
  engineering: 'formula.cat.engineering',
  database: 'formula.cat.database',
};

export const FunctionCatalog: React.FC<FunctionCatalogProps> = ({ onClose, onInsert }) => {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FunctionCategory | 'all'>('all');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const fit = () => {
      el.style.maxHeight = '';
      const room = Math.floor(window.innerHeight - el.getBoundingClientRect().top - 8);
      if (room > 0) {
        el.style.maxHeight = `${Math.min(460, room)}px`;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const entries = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    return allEngineCatalogEntries(locale).filter((entry) => {
      if (category !== 'all' && entry.doc.category !== category) return false;
      if (!wanted) return true;
      return (
        entry.displayName.toLowerCase().includes(wanted) ||
        entry.canonical.toLowerCase().includes(wanted) ||
        entry.doc.description[locale].toLowerCase().includes(wanted)
      );
    });
  }, [locale, query, category]);

  // The guide reads by category: each group keeps the category order above.
  const groups = useMemo(() => {
    const byCategory = new Map<FunctionCategory, typeof entries>();
    for (const cat of CATEGORIES) byCategory.set(cat, []);
    for (const entry of entries) {
      byCategory.get(entry.doc.category)?.push(entry);
    }
    return [...byCategory.entries()].filter(([, list]) => list.length > 0);
  }, [entries]);

  const exampleOf = (example: string) => toLocalizedFormula(`=${example}`, locale);

  return (
    <div
      ref={rootRef}
      className="og-fx-catalog"
      role="dialog"
      aria-label={t('formula.catalogAria')}
      // A press on the guide keeps the focus where it is, so the grid or the formula bar loses
      // none of it; the search field is a field of its own and takes the pointer like any other.
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest('.og-fx-catalog-search')) e.preventDefault();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="og-fx-catalog-head">
        <div className="og-fx-catalog-title-wrap">
          <strong>{t('formula.catalogTitle')}</strong>
          <span className="og-fx-catalog-count" data-testid="fx-engine-count">
            {t('formula.engineCount', { total: ENGINE_FUNCTION_COUNT, shown: entries.length })}
          </span>
        </div>
        <button
          type="button"
          className="og-btn og-btn-icon"
          onClick={onClose}
          aria-label={t('formula.catalogClose')}
          title={t('formula.catalogCloseTitle')}
        >
          <X size={13} />
        </button>
      </div>
      <input
        ref={searchRef}
        type="text"
        className="og-fx-catalog-search"
        placeholder={t('formula.catalogSearch')}
        aria-label={t('formula.catalogSearch')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="og-fx-catalog-cats">
        <button
          type="button"
          className={`og-fx-cat-chip ${category === 'all' ? 'is-active' : ''}`}
          onClick={() => setCategory('all')}
          aria-pressed={category === 'all'}
        >
          {t('formula.cat.all')}
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`og-fx-cat-chip ${category === cat ? 'is-active' : ''}`}
            onClick={() => setCategory(cat)}
            aria-pressed={category === cat}
          >
            {t(CATEGORY_LABEL[cat])}
          </button>
        ))}
      </div>
      <ul className="og-fx-catalog-list">
        {entries.length === 0 ? (
          <li className="og-fx-catalog-empty">{t('formula.catalogEmpty')}</li>
        ) : (
          groups.map(([cat, groupEntries]) => (
            <React.Fragment key={cat}>
              <li className="og-fx-catalog-group">{t(CATEGORY_LABEL[cat])}</li>
              {groupEntries.map((entry) => (
                <li key={entry.canonical} className="og-fx-catalog-row">
                  <div className="og-fx-catalog-main">
                    <span className="og-fx-catalog-name">
                      {entry.displayName}
                      {entry.displayName !== entry.canonical && (
                        <span className="og-fx-catalog-canonical"> = {entry.canonical}</span>
                      )}
                    </span>
                    <span className="og-fx-catalog-sig">{signatureText(entry.doc, locale)}</span>
                    <span className="og-fx-catalog-desc">{entry.doc.description[locale]}</span>
                  </div>
                  <button
                    type="button"
                    className="og-btn og-btn-xs"
                    onClick={() => {
                      onInsert(exampleOf(entry.doc.example));
                      onClose();
                    }}
                  >
                    {t('formula.insertExample')}
                  </button>
                </li>
              ))}
            </React.Fragment>
          ))
        )}
      </ul>
    </div>
  );
};
