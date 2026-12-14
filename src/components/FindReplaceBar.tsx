import React from 'react';
import { SuiteFindBar } from './SuiteFindBar';
import { useI18n } from '../i18n/I18nContext';

interface FindReplaceBarProps {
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
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = (props) => {
  const { t } = useI18n();
  return (
    <SuiteFindBar
      {...props}
      ariaLabel={t('find.aria')}
      findPlaceholder={t('find.placeholder')}
      findAriaLabel={t('find.inputAria')}
      replacePlaceholder={t('find.replacePlaceholder')}
      replaceAriaLabel={t('find.replaceAria')}
      matchCaseLabel={t('find.matchCase')}
      prevLabel={t('find.prev')}
      prevTitle={t('find.prevTitle')}
      nextLabel={t('find.next')}
      nextTitle={t('find.nextTitle')}
      toggleReplaceLabel={t('find.toggleReplace')}
      closeLabel={t('find.close')}
      closeTitle={t('find.closeTitle')}
      replaceLabel={t('find.replace')}
      replaceAllLabel={t('find.all')}
      noMatchesText={t('find.noMatches')}
    />
  );
};
