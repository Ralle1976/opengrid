import React from 'react';
import { SuiteFindBar } from './SuiteFindBar';
import { useI18n } from '../i18n/I18nContext';
import type { SearchScope, WorkbookSearchMatch } from '../engine/workbookSearch';

interface FindReplaceBarProps {
  query: string;
  replacement: string;
  matchCase: boolean;
  showReplace: boolean;
  matchCount: number;
  currentMatchIndex: number;
  searchScope?: SearchScope;
  searchInFormulas?: boolean;
  activeMatch?: WorkbookSearchMatch | null;
  truncated?: boolean;
  onQueryChange: (q: string) => void;
  onReplacementChange: (r: string) => void;
  onToggleMatchCase: () => void;
  onToggleShowReplace: () => void;
  onToggleScope?: () => void;
  onToggleSearchInFormulas?: () => void;
  onPrev: () => void;
  onNext: () => void;
  onReplaceOne: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  searchScope = 'sheet',
  ...props
}) => {
  const { t } = useI18n();
  const inWorkbook = searchScope === 'workbook';
  return (
    <SuiteFindBar
      {...props}
      searchScope={searchScope}
      ariaLabel={t('find.aria')}
      findPlaceholder={t(inWorkbook ? 'find.placeholderWorkbook' : 'find.placeholder')}
      findAriaLabel={t(inWorkbook ? 'find.inputAriaWorkbook' : 'find.inputAria')}
      replacePlaceholder={t('find.replacePlaceholder')}
      replaceAriaLabel={t('find.replaceAria')}
      matchCaseLabel={t('find.matchCase')}
      scopeSheetLabel={t('find.scopeSheet')}
      scopeWorkbookLabel={t('find.scopeWorkbook')}
      scopeToggleTitle={t('find.scopeToggleLabel')}
      formulasLabel={t('find.searchFormulas')}
      formulasTitle={t('find.searchFormulasLabel')}
      matchKindFormulaLabel={t('find.matchKind.formula')}
      matchKindNameLabel={t('find.matchKind.name')}
      matchKindValueLabel={t('find.matchKind.value')}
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
