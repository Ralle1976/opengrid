// The Name Box at the head of the formula bar. It takes a name, an address or a range and goes
// there on Enter; it shows the name of the selected cells where they have one, and the chevron
// beside it lists the names the active sheet reads.

import React, { useState } from 'react';
import { keyOf } from '../engine/nameRules';
import type { DefinedNameView } from '../engine/workbookNames';
import { shownExpression } from '../hooks/useDefinedNames';
import { useI18n } from '../i18n/I18nContext';
import { TopBarMenu, TopBarMenuItem } from './TopBarMenu';

interface NameBoxFieldProps {
  /** What the box shows while nothing is typed in it: the name of the cells, or their address. */
  shown: string;
  names: DefinedNameView[];
  /** A name, an address or a range the user typed and confirmed with Enter. */
  onJump: (text: string) => void;
  onJumpName: (name: DefinedNameView) => void;
  onDefineName: () => void;
  onOpenNameManager: () => void;
  /** The box was left without going anywhere. */
  onCancel?: () => void;
  /** The viewport of the grid, which gets the focus back when the list of the names closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

export const NameBoxField: React.FC<NameBoxFieldProps> = ({
  shown,
  names,
  onJump,
  onJumpName,
  onDefineName,
  onOpenNameManager,
  onCancel,
  returnFocusRef,
}) => {
  const { t, locale } = useI18n();
  // What the box holds while it is being typed in; null shows where the cursor is.
  const [nameDraft, setNameDraft] = useState<string | null>(null);

  return (
    <>
      <input
        className="og-cell-badge og-name-box"
        aria-label={t('formula.nameBoxAria')}
        title={t('formula.nameBoxTitle')}
        value={nameDraft ?? shown}
        onChange={(e) => setNameDraft(e.target.value)}
        onFocus={(e) => {
          setNameDraft(shown);
          e.currentTarget.select();
        }}
        onBlur={() => setNameDraft(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const text = nameDraft ?? shown;
            setNameDraft(null);
            e.currentTarget.blur();
            onJump(text);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setNameDraft(null);
            e.currentTarget.blur();
            onCancel?.();
          }
        }}
      />
      {/* Every item takes the focus somewhere itself: to the cells, or into a dialog. */}
      <div className="og-name-list">
        <TopBarMenu
          name={t('names.listAria')}
          title={t('names.listTitle')}
          icon={null}
          menu="names"
          align="left"
          returnFocusRef={returnFocusRef}
        >
          {names.map((name) => (
            <TopBarMenuItem
              key={keyOf(name)}
              className="og-names-entry"
              data-name-item={name.name}
              title={`${name.name}: ${shownExpression(name.expression, locale)}`}
              keepsFocus
              onSelect={() => onJumpName(name)}
            >
              {name.name}
            </TopBarMenuItem>
          ))}
          <TopBarMenuItem data-name-define keepsFocus onSelect={onDefineName}>
            {t('names.define')}
          </TopBarMenuItem>
          <TopBarMenuItem data-name-manage keepsFocus onSelect={onOpenNameManager}>
            {t('names.manage')}
          </TopBarMenuItem>
        </TopBarMenu>
      </div>
    </>
  );
};
