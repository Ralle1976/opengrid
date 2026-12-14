import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Replace, X } from 'lucide-react';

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
  ariaLabel?: string;
  findPlaceholder?: string;
  findAriaLabel?: string;
  replacePlaceholder?: string;
  replaceAriaLabel?: string;
  matchCaseLabel?: string;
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
 * Shared @open-suite/ui floating find-and-replace workbench bar.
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
  ariaLabel = 'Find and Replace',
  findPlaceholder = 'Find...',
  findAriaLabel = 'Find',
  replacePlaceholder = 'Replace with...',
  replaceAriaLabel = 'Replace with',
  matchCaseLabel = 'Match case',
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

  const badgeText =
    query === ''
      ? '0 / 0'
      : matchCount === 0
        ? noMatchesText
        : `${currentMatchIndex + 1} / ${matchCount}`;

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
            disabled={matchCount === 0}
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
