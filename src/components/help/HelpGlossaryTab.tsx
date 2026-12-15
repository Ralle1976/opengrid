import React, { useEffect } from 'react';
import type { SuiteCommand } from '../../core/commands';
import { FAQ } from '../../help/helpFaq';
import { GLOSSARY } from '../../help/helpGlossary';
import type { HelpHit } from '../../help/helpSearch';
import { useI18n } from '../../i18n/I18nContext';
import { HelpFeatureList } from './HelpFeatureList';

interface HelpGlossaryTabProps {
  commands: readonly SuiteCommand[];
  /** The hit a search chose, when it lies on this page; it stands open and in view. */
  hit: HelpHit | null;
  onWatchVideo: (videoId: string) => void;
}

export const HelpGlossaryTab: React.FC<HelpGlossaryTabProps> = ({ commands, hit, onWatchVideo }) => {
  const { t, locale } = useI18n();
  const termHit = hit?.kind === 'glossary' ? hit.id : null;
  const faqHit = hit?.kind === 'faq' ? hit.id : null;

  useEffect(() => {
    const id = termHit ? `og-help-glossary-${termHit}` : faqHit ? `og-help-faq-${faqHit}` : null;
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
  }, [termHit, faqHit]);

  return (
    <>
      <HelpFeatureList
        commands={commands}
        focusId={hit?.kind === 'feature' ? hit.id : null}
        onWatchVideo={onWatchVideo}
      />

      <h3 className="og-popover-subhead">{t('help.glossary.title')}</h3>
      <dl className="og-help-glossary">
        {GLOSSARY.map((term) => (
          <div
            key={term.id}
            id={`og-help-glossary-${term.id}`}
            className={term.id === termHit ? 'og-help-term is-hit' : 'og-help-term'}
          >
            <dt>{term.term[locale]}</dt>
            <dd>{term.text[locale]}</dd>
          </div>
        ))}
      </dl>

      <h3 className="og-popover-subhead">{t('help.faq.title')}</h3>
      <div className="og-help-faq-list">
        {FAQ.map((item) => (
          <details
            key={item.id}
            id={`og-help-faq-${item.id}`}
            className={item.id === faqHit ? 'og-help-faq is-hit' : 'og-help-faq'}
            open={item.id === faqHit || undefined}
          >
            <summary>{item.question[locale]}</summary>
            <p>{item.answer[locale]}</p>
          </details>
        ))}
      </div>
    </>
  );
};
