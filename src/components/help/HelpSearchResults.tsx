import React from 'react';
import type { HelpHit } from '../../help/helpSearch';
import { useI18n } from '../../i18n/I18nContext';

interface HelpSearchResultsProps {
  hits: readonly HelpHit[];
  query: string;
  onChoose: (hit: HelpHit) => void;
  /** The first result, which the search field hands the focus to. */
  firstRef: React.RefObject<HTMLButtonElement | null>;
}

export const HelpSearchResults: React.FC<HelpSearchResultsProps> = ({ hits, query, onChoose, firstRef }) => {
  const { t } = useI18n();

  return (
    <>
      <p className="og-help-result-count" role="status">
        {hits.length > 0
          ? t('help.search.results', { count: hits.length, query: query.trim() })
          : t('help.search.none', { query: query.trim() })}
      </p>
      {hits.length > 0 && (
        <ul className="og-help-results">
          {hits.map((hit, index) => (
            <li key={`${hit.kind}:${hit.id}`}>
              <button
                ref={index === 0 ? firstRef : undefined}
                type="button"
                className="og-help-result"
                onClick={() => onChoose(hit)}
              >
                <span className="og-help-result-kind">{t(`help.kind.${hit.kind}`)}</span>
                <span className="og-help-result-main">
                  <span className="og-help-result-title">{hit.title}</span>
                  {hit.detail && <span className="og-help-result-detail">{hit.detail}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};
