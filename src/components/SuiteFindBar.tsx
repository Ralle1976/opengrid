import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Globe, Replace, X } from 'lucide-react';
import type { SearchScope, WorkbookSearchMatch } from '../engine/workbookSearch';

export interface SuiteFindBarProps {
  query: string;
  replacement: string;
  matchCase: boolean;
  showReplace: boolean;
  matchCount: number;
  currentMatchIndex: number;
  onQueryChange: (q: string) => void;
  onReplacementChange: (r: string) => void;
  onToggleMatchCase: () => void;
  onToggleShowReplace: () => void;
  onPrev: () => void;
  onNext: () => void;
  onReplaceOne: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
  searchScope?: SearchScope;
  onToggleScope?: () => void;
  searchInFormulas?: boolean;
  onToggleSearchInFormulas?: () => void;
  activeMatch?: WorkbookSearchMatch | null;
  truncated?: boolean;
  ariaLabel?: string;
  findPlaceholder?: string;
  findAriaLabel?: string;
  replacePlaceholder?: string;
  replaceAriaLabel?: string;
  matchCaseLabel?: string;
  scopeSheetLabel?: string;
  scopeWorkbookLabel?: string;
  scopeToggleTitle?: string;
  formulasLabel?: string;
  formulasTitle?: string;
  matchKindFormulaLabel?: string;
  matchKindNameLabel?: string;
  matchKindValueLabel?: string;
  prevLabel?: string;
  prevTitle?: string;
  nextLabel?: string;
  nextTitle?: string;
  toggleReplaceLabel?: string;
  closeLabel?: string;
  closeTitle?: string;
  replaceLabel?: string;
  replaceAllLabel?: string;
  noMatchesText?: string;
  className?: string;
}

/**
 * Shared floating find-and-replace workbench bar with optional workbook scope and formula search toggles.
 */
export const SuiteFindBar: React.FC<SuiteFindBarProps> = ({
  query,
  replacement,
  matchCase,
  showReplace,
  matchCount,
  currentMatchIndex,
  onQueryChange,
  onReplacementChange,
  onToggleMatchCase,
  onToggleShowReplace,
  onPrev,
  onNext,
  onReplaceOne,
  onReplaceAll,
  onClose,
  searchScope = 'sheet',
  onToggleScope,
  searchInFormulas = true,
  onToggleSearchInFormulas,
  activeMatch = null,
  truncated = false,
  ariaLabel = 'Find and Replace',
  findPlaceholder = 'Find...',
  findAriaLabel = 'Find',
  replacePlaceholder = 'Replace with...',
  replaceAriaLabel = 'Replace with',
  matchCaseLabel = 'Match case',
  scopeSheetLabel = 'Sheet',
  scopeWorkbookLabel = 'Workbook',
  scopeToggleTitle = 'Toggle search scope (Sheet / Workbook)',
  formulasLabel = 'fx',
  formulasTitle = 'Include formulas and defined names',
  matchKindFormulaLabel = 'Formula',
  matchKindNameLabel = 'Name',
  matchKindValueLabel = 'Value',
  prevLabel = 'Previous match',
  prevTitle = 'Previous match (Shift+Enter)',
  nextLabel = 'Next match',
  nextTitle = 'Next match (Enter)',
  toggleReplaceLabel = 'Toggle replace',
  closeLabel = 'Close Find',
  closeTitle = 'Close Find (Escape)',
  replaceLabel = 'Replace',
  replaceAllLabel = 'All',
  noMatchesText = '0 matches',
  className,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const totalText = truncated ? `${matchCount}+` : String(matchCount);
  const badgeText =
    query === ''
      ? '0 / 0'
      : matchCount === 0
        ? noMatchesText
        : `${currentMatchIndex + 1} / ${totalText}`;

  const kindLabel =
    activeMatch?.kind === 'formula'
      ? matchKindFormulaLabel
      : activeMatch?.kind === 'name'
        ? matchKindNameLabel
        : activeMatch?.kind === 'value'
          ? matchKindValueLabel
          : null;

  const containerClasses = className ? `og-findbar ${className}` : 'og-findbar';

  return (
    <div
      className={containerClasses}
      role="region"
      aria-label={ariaLabel}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          // The bar owns this key: a standing refusal does not go away with it.
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="og-findbar-row">
        <input
          ref={inputRef}
          type="text"
          className="og-find-input"
          placeholder={findPlaceholder}
          aria-label={findAriaLabel}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) onPrev();
              else onNext();
            }
          }}
        />
        <span className="og-find-count" aria-live="polite">
          {badgeText}
        </span>
        {onToggleScope && (
          <button
            type="button"
            className={`og-btn og-find-scope-btn ${searchScope === 'workbook' ? 'og-btn-active' : ''}`}
            onClick={onToggleScope}
            title={scopeToggleTitle}
            aria-label={scopeToggleTitle}
            aria-pressed={searchScope === 'workbook'}
            data-find-scope={searchScope}
          >
            <Globe size={12} aria-hidden="true" />
            <span>{searchScope === 'workbook' ? scopeWorkbookLabel : scopeSheetLabel}</span>
          </button>
        )}
        {onToggleSearchInFormulas && (
          <button
            type="button"
            className={`og-btn og-btn-icon og-find-formula-btn ${searchInFormulas ? 'og-btn-active' : ''}`}
            onClick={onToggleSearchInFormulas}
            title={formulasTitle}
            aria-label={formulasTitle}
            aria-pressed={searchInFormulas}
            data-find-formulas={searchInFormulas ? 'on' : 'off'}
          >
            <span style={{ fontSize: 11, fontWeight: 600 }}>{formulasLabel}</span>
          </button>
        )}
        <button
          type="button"
          className={`og-btn og-btn-icon ${matchCase ? 'og-btn-active' : ''}`}
          onClick={onToggleMatchCase}
          title={matchCaseLabel}
          aria-label={matchCaseLabel}
          aria-pressed={matchCase}
        >
          <span style={{ fontSize: 11, fontWeight: 600 }}>Aa</span>
        </button>
        <button
          type="button"
          className="og-btn og-btn-icon"
          onClick={onPrev}
          disabled={matchCount === 0}
          title={prevTitle}
          aria-label={prevLabel}
        >
          <ChevronUp size={14} />
        </button>
        <button
          type="button"
          className="og-btn og-btn-icon"
          onClick={onNext}
          disabled={matchCount === 0}
          title={nextTitle}
          aria-label={nextLabel}
        >
          <ChevronDown size={14} />
        </button>
        <button
          type="button"
          className={`og-btn og-btn-icon ${showReplace ? 'og-btn-active' : ''}`}
          onClick={onToggleShowReplace}
          title={toggleReplaceLabel}
          aria-label={toggleReplaceLabel}
          aria-pressed={showReplace}
        >
          <Replace size={13} />
        </button>
        <button
          type="button"
          className="og-btn og-btn-icon"
          onClick={onClose}
          title={closeTitle}
          aria-label={closeLabel}
        >
          <X size={14} />
        </button>
      </div>

      {activeMatch && (searchScope === 'workbook' || activeMatch.kind !== 'value') && (
        <div className="og-findbar-meta" data-find-match-meta>
          {kindLabel && (
            <span className="og-find-match-badge" data-match-kind={activeMatch.kind}>
              {kindLabel}
            </span>
          )}
          <span className="og-find-match-loc">{activeMatch.locationLabel}</span>
          <span className="og-find-match-preview" title={activeMatch.preview}>
            {activeMatch.preview}
          </span>
        </div>
      )}

      {showReplace && (
        <div className="og-findbar-row">
          <input
            type="text"
            className="og-find-input"
            placeholder={replacePlaceholder}
            aria-label={replaceAriaLabel}
            value={replacement}
            onChange={(e) => onReplacementChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onReplaceOne();
              }
            }}
          />
          <button
            type="button"
            className="og-btn"
            onClick={onReplaceOne}
            disabled={matchCount === 0 || activeMatch?.kind === 'name'}
          >
            {replaceLabel}
          </button>
          <button
            type="button"
            className="og-btn"
            onClick={onReplaceAll}
            disabled={matchCount === 0}
          >
            {replaceAllLabel}
          </button>
        </div>
      )}
    </div>
  );
};
