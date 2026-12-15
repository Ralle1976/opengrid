import React from 'react';
import type { SuiteCommand } from '../../core/commands';
import { GRID_KEYS } from '../../help/helpGridKeys';
import { commandLabel } from '../../i18n/commandLabels';
import { useI18n } from '../../i18n/I18nContext';

/** The keys of the grid on their own, and every command of the registry that has a chord. */
export const HelpShortcutsTab: React.FC<{ commands: readonly SuiteCommand[] }> = ({ commands }) => {
  const { t, locale } = useI18n();
  const withAKey = commands.filter((cmd) => Boolean(cmd.shortcut));

  return (
    <>
      <h3 className="og-popover-subhead og-help-first-head">{t('help.keys.gridTitle')}</h3>
      <ul className="og-popover-list">
        {GRID_KEYS.map((key) => (
          <li key={key.id}>
            <span>{key.label[locale]}</span>
            <span className="og-kbd">{key.keys[locale]}</span>
          </li>
        ))}
      </ul>

      <h3 className="og-popover-subhead">{t('help.keys.commandsTitle')}</h3>
      <ul className="og-popover-list">
        {withAKey.map((cmd) => (
          <li key={cmd.id}>
            <span>{commandLabel(cmd, t)}</span>
            <span className="og-kbd">{cmd.shortcut}</span>
          </li>
        ))}
      </ul>
    </>
  );
};
