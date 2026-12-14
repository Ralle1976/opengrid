// The formula bar: shows the active cell's formula in the interface language,
// completes function names while typing, names the argument the caret writes,
// and opens the function guide behind fx. The Name Box before it is its own component.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FunctionSquare, X } from 'lucide-react';
import type { DefinedNameView } from '../engine/workbookNames';
import { parameterHint, suggestFunctions, wordAtCaret, type Suggestion } from '../engine/formulaSuggest';
import { NameBoxField } from './NameBoxField';
import { FunctionCatalog } from './FunctionCatalog';
import { useI18n } from '../i18n/I18nContext';
import type { Locale } from '../i18n/messages';

interface FormulaBarProps {
  rangeLabel: string;
  /** The name of the selected cells, which the Name Box shows in place of their address. */
  selectionName: string | null;
  /** The names the active sheet reads, which the list beside the Name Box goes by. */
  names: DefinedNameView[];
  value: string;
  locale: Locale;
  onChange: (val: string) => void;
  onCommit: () => void;
  onCancel: () => void;
  /** Puts a formula into the active cell right away; the guide's examples use it. */
  onInsert?: (formula: string) => void;
  /** The Name Box: a name, an address or a range the user typed and confirmed with Enter. */
  onJump: (text: string) => void;
  onJumpName: (name: DefinedNameView) => void;
  onDefineName: () => void;
  onOpenNameManager: () => void;
  /** The viewport of the grid, which gets the focus back when the list of the names closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
  /** The Name Box was left without going anywhere. */
  onJumpCancel?: () => void;
  /** Optional external catalog open control (e.g. from the Formulas ribbon tab). */
  showCatalog?: boolean;
  onToggleCatalog?: (open: boolean) => void;
  /** Optional ref to focus the formula input from outside (e.g. quick formula insert). */
  formulaInputRef?: React.RefObject<HTMLInputElement | null>;
}

interface SuggestState {
  /** The word being completed; the list itself follows the language. */
  prefix: string;
  start: number;
}

export const FormulaBar: React.FC<FormulaBarProps> = ({
  rangeLabel,
  selectionName,
  names,
  value,
  locale,
  onChange,
  onCommit,
  onCancel,
  onInsert,
  onJump,
  onJumpName,
  onDefineName,
  onOpenNameManager,
  returnFocusRef,
  onJumpCancel,
  showCatalog: externalShowCatalog,
  onToggleCatalog,
  formulaInputRef,
}) => {
  const { t } = useI18n();
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = formulaInputRef ?? internalInputRef;
  const [caret, setCaret] = useState(value.length);
  const [suggest, setSuggest] = useState<SuggestState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [internalShowCatalog, setInternalShowCatalog] = useState(false);
  const showCatalog = externalShowCatalog ?? internalShowCatalog;
  const setShowCatalog = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(showCatalog) : next;
    if (onToggleCatalog) onToggleCatalog(resolved);
    else setInternalShowCatalog(resolved);
  };
  const [focused, setFocused] = useState(false);
  // The text the bar last handled itself; a change from outside invalidates the list.
  const handledText = useRef(value);

  // The list follows the language: a switch renames the suggestions in place.
  const items = useMemo(
    () => (suggest ? suggestFunctions(suggest.prefix, locale) : []),
    [suggest, locale]
  );

  useEffect(() => {
    if (handledText.current === value) return;
    // Another cell, another language: the suggestions belong to the old text.
    handledText.current = value;
    setSuggest(null);
    setActiveIndex(0);
  }, [value]);

  const refreshSuggest = (text: string, at: number) => {
    const word = wordAtCaret(text, at);
    if (!word) {
      setSuggest(null);
      return;
    }
    setSuggest({ prefix: word.prefix, start: word.start });
    setActiveIndex(0);
  };

  const acceptSuggestion = (item: Suggestion | undefined) => {
    if (!item || !suggest) return;
    // The "(" opens the argument list, so the parameter hint picks up at once.
    const next = `${value.slice(0, suggest.start)}${item.displayName}(${value.slice(caret)}`;
    const at = suggest.start + item.displayName.length + 1;
    handledText.current = next;
    onChange(next);
    setSuggest(null);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(at, at);
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    const at = e.target.selectionStart ?? text.length;
    handledText.current = text;
    onChange(text);
    setCaret(at);
    refreshSuggest(text, at);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (suggest && items.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % items.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        acceptSuggestion(items[activeIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        // The bar owns this key: a standing refusal does not go away with it.
        e.stopPropagation();
        setSuggest(null);
        return;
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      onCommit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    }
  };

  const hint = useMemo(
    () => (focused && !showCatalog ? parameterHint(value, caret, locale) : null),
    [focused, showCatalog, value, caret, locale]
  );

  return (
    <div className="og-formula-bar">
      <NameBoxField
        shown={selectionName ?? rangeLabel}
        names={names}
        onJump={onJump}
        onJumpName={onJumpName}
        onDefineName={onDefineName}
        onOpenNameManager={onOpenNameManager}
        onCancel={onJumpCancel}
        returnFocusRef={returnFocusRef}
      />
      <div className="og-formula-actions">
        <button
          type="button"
          className="og-formula-action-btn is-cancel"
          aria-label={t('formula.cancelBtn')}
          title={t('formula.cancelBtn')}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setSuggest(null);
            onCancel();
            returnFocusRef.current?.focus();
          }}
        >
          <X size={13} />
        </button>
        <button
          type="button"
          className="og-formula-action-btn is-commit"
          aria-label={t('formula.commitBtn')}
          title={t('formula.commitBtn')}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setSuggest(null);
            onCommit();
            returnFocusRef.current?.focus();
          }}
        >
          <Check size={13} />
        </button>
        <button
          type="button"
          className="og-fx-button"
          aria-label={t('formula.fxLabel')}
          title={t('formula.fxTitle')}
          aria-pressed={showCatalog}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setShowCatalog((prev) => !prev);
            setSuggest(null);
          }}
        >
          <FunctionSquare size={14} />
        </button>
      </div>
      <input
        ref={inputRef}
        type="text"
        className="og-formula-input"
        aria-label={t('formula.aria')}
        placeholder={t('formula.placeholder')}
        value={value}
        onChange={handleChange}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
        onKeyDown={handleKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setSuggest(null);
          onCommit();
        }}
      />
      {hint && (
        <div className="og-formula-hint" aria-label={t('formula.hintAria')} aria-live="polite">
          <ParameterHintSignature signature={hint.signature} active={hint.index} locale={locale} />
          <span className="og-hint-desc">{hint.description}</span>
        </div>
      )}
      {suggest && focused && items.length > 0 && (
        <ul className="og-formula-suggest" role="listbox" aria-label={t('formula.suggestAria')}>
          {items.map((item, idx) => (
            <li
              key={item.canonical}
              role="option"
              aria-selected={idx === activeIndex}
              className={`og-suggest-item ${idx === activeIndex ? 'is-active' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => acceptSuggestion(item)}
              onMouseEnter={() => setActiveIndex(idx)}
            >
              <span className="og-suggest-name">{item.displayName}</span>
              {item.displayName !== item.canonical && (
                <span className="og-suggest-canonical"> = {item.canonical}</span>
              )}
              <span className="og-suggest-desc">{item.doc.description[locale]}</span>
            </li>
          ))}
          <li className="og-suggest-foot">{t('formula.fxTitle')}</li>
        </ul>
      )}
      {showCatalog && (
        <FunctionCatalog
          onClose={() => {
            setShowCatalog(false);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
          onInsert={(formula) => {
            handledText.current = formula;
            onChange(formula);
            setCaret(formula.length);
            setSuggest(null);
            // The example goes into the cell right away: that is what "try it" means.
            onInsert?.(formula);
            requestAnimationFrame(() => {
              inputRef.current?.focus();
              inputRef.current?.setSelectionRange(formula.length, formula.length);
            });
          }}
        />
      )}
    </div>
  );
};

/** "SUMME(Zahl1; Zahl2)" as head, the arguments, and the separator of the locale. */
const ParameterHintSignature: React.FC<{
  signature: string;
  active: number;
  locale: Locale;
}> = ({ signature, active, locale }) => {
  const match = signature.match(/^([^(]*\()(.*)\)$/);
  if (!match) return <span>{signature}</span>;
  const separator = locale === 'de' ? '; ' : ', ';
  return (
    <span>
      {match[1]}
      {match[2].split(/[,;]\s*/).map((arg, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 && separator}
          <span className={idx === active ? 'og-hint-active' : ''}>{arg}</span>
        </React.Fragment>
      ))}
      {')'}
    </span>
  );
};
