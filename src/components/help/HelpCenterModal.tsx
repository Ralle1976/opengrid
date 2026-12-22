import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ExternalLink, Search, X } from 'lucide-react';
import type { SuiteCommand } from '../../core/commands';
import type { ExampleWorkbookId } from '../../engine/exampleWorkbooks';
import { HELP_TABS, MANUAL_PAGES, WIKI_BASE, type HelpTabId } from '../../help/helpContent';
import { buildHelpHits, isHelpQuery, tabOfHit, type HelpHit } from '../../help/helpSearch';
import { publicUrl } from '../../help/publicAssets';
import { useI18n } from '../../i18n/I18nContext';
import { SuiteModal } from '../SuiteModal';
import { HelpFormulasTab } from './HelpFormulasTab';
import { HelpGlossaryTab } from './HelpGlossaryTab';
import { HelpSearchResults } from './HelpSearchResults';
import { HelpShortcutsTab } from './HelpShortcutsTab';
import { HelpVideosTab } from './HelpVideosTab';
import { neighbouringTab } from './helpTabKeys';

interface HelpCenterModalProps {
  commands: readonly SuiteCommand[];
  /** The page shown; the address follows it while the help came from a link. */
  tab: HelpTabId;
  onTabChange: (tab: HelpTabId) => void;
  onClose: () => void;
  onStartTour?: () => void;
  onInsertFormula?: (formula: string) => void;
  onLoadExample?: (id: ExampleWorkbookId) => void;
  onOpenFunctionCatalog?: () => void;
}

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({
  commands,
  tab,
  onTabChange,
  onClose,
  onStartTour,
  onInsertFormula,
  onLoadExample,
  onOpenFunctionCatalog,
}) => {
  const { t, locale } = useI18n();
  const closeTopRef = useRef<HTMLButtonElement>(null);
  const firstResultRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [chosen, setChosen] = useState<HelpHit | null>(null);
  // Set when a hit opens a page: that page starts where the hit lies, not at its top.
  const followHitRef = useRef(false);

  const searching = isHelpQuery(query);
  const hits = useMemo(
    () => (searching ? buildHelpHits(query, { locale, t, commands }) : []),
    [searching, query, locale, t, commands]
  );

  // A new page starts at its top, unless a hit opened it and brought its own place into view.
  useEffect(() => {
    if (followHitRef.current) {
      followHitRef.current = false;
      return;
    }
    bodyRef.current?.scrollTo(0, 0);
  }, [tab]);

  // The row a hit chose is gone with the results; the focus goes where the hit now lies.
  useEffect(() => {
    if (chosen) bodyRef.current?.focus({ preventScroll: true });
  }, [chosen]);

  const chooseTab = (next: HelpTabId) => {
    setQuery('');
    onTabChange(next);
  };

  const chooseHit = (hit: HelpHit) => {
    setQuery('');
    setChosen(hit);
    followHitRef.current = true;
    if (hit.kind === 'video') setPlayingId(hit.id);
    onTabChange(tabOfHit(hit.kind));
  };

  // The first Escape leaves the search; the next one closes the help.
  const takeEscape = (): boolean => {
    if (!query) return false;
    setQuery('');
    return true;
  };

  const onTabListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const next = neighbouringTab(event.key, tab);
    if (!next) return;
    event.preventDefault();
    chooseTab(next);
    document.getElementById(`og-help-tab-${next}`)?.focus();
  };

  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && hits[0]) {
      event.preventDefault();
      chooseHit(hits[0]);
    } else if (event.key === 'ArrowDown' && firstResultRef.current) {
      event.preventDefault();
      firstResultRef.current.focus();
    }
  };

  const watchVideo = (videoId: string) => {
    setPlayingId(videoId);
    onTabChange('videos');
  };

  const page = (() => {
    switch (tab) {
      case 'formulas':
        return (
          <HelpFormulasTab
            onInsertFormula={onInsertFormula}
            onLoadExample={onLoadExample}
            onOpenFunctionCatalog={onOpenFunctionCatalog}
            onClose={onClose}
          />
        );
      case 'videos':
        return <HelpVideosTab playingId={playingId} onPlay={setPlayingId} />;
      case 'glossary':
        return <HelpGlossaryTab commands={commands} hit={chosen} onWatchVideo={watchVideo} />;
      default:
        return <HelpShortcutsTab commands={commands} />;
    }
  })();

  return (
    <SuiteModal
      ariaLabel={t('help.aria')}
      onClose={onClose}
      className="og-modal-shell og-help-modal"
      initialFocusRef={closeTopRef}
      onEscape={takeEscape}
    >
      <div className="og-modal-head">
        <h2>{t('help.title')}</h2>
        <button
          ref={closeTopRef}
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('help.closeTop')}
          title={t('help.closeTop')}
        >
          <X size={15} />
        </button>
      </div>

      <div className="og-help-controls">
        <div className="og-help-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="text"
            role="searchbox"
            inputMode="search"
            enterKeyHint="search"
            aria-label={t('help.search.label')}
            placeholder={t('help.search.placeholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onSearchKeyDown}
          />
          {query && (
            <button
              type="button"
              className="og-help-search-clear"
              aria-label={t('help.search.clear')}
              onClick={() => setQuery('')}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="og-help-tabs" role="tablist" aria-label={t('help.tabList')} onKeyDown={onTabListKeyDown}>
          {HELP_TABS.map((entry) => {
            const active = entry.id === tab;
            return (
              <button
                key={entry.id}
                id={`og-help-tab-${entry.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="og-help-panel"
                tabIndex={active ? 0 : -1}
                className={active ? 'og-help-tab is-active' : 'og-help-tab'}
                onClick={() => chooseTab(entry.id)}
              >
                {t(entry.labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={bodyRef}
        className="og-modal-body"
        id="og-help-panel"
        role="tabpanel"
        aria-labelledby={`og-help-tab-${tab}`}
        tabIndex={0}
      >
        {searching ? (
          <HelpSearchResults hits={hits} query={query} onChoose={chooseHit} firstRef={firstResultRef} />
        ) : (
          page
        )}
      </div>

      <div className="og-modal-foot og-help-foot">
        <div className="og-help-links" data-testid="help-links">
          {/* In a new tab: leaving the page could lose a workbook the browser does not keep. */}
          <a
            className="og-help-link"
            href={publicUrl(MANUAL_PAGES[locale])}
            target="_blank"
            rel="noopener noreferrer"
          >
            <BookOpen size={13} aria-hidden="true" />
            <span>{t('help.manual')}</span>
          </a>
          <a className="og-help-link" href={WIKI_BASE} target="_blank" rel="noopener noreferrer">
            <span>{t('help.wiki')}</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
        <div className="og-help-foot-actions">
          {onStartTour && (
            <button
              type="button"
              className="og-btn"
              data-start-tour
              onClick={() => {
                onClose();
                onStartTour();
              }}
            >
              {t('help.startTour')}
            </button>
          )}
          <button type="button" className="og-btn og-btn-primary" onClick={onClose}>
            {t('help.close')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};
