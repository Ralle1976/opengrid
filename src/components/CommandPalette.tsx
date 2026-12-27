import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { filterSuiteCommands, type SuiteCommand } from '../core/commands';
import { commandCategoryLabel, commandLabel } from '../i18n/commandLabels';
import { useI18n } from '../i18n/I18nContext';
import { SuiteModal } from './SuiteModal';

interface CommandPaletteProps {
  commands: readonly SuiteCommand[];
  onClose: () => void;
  /** Where the keys go after a command ran; a palette that is only closed gives them back where they were. */
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  commands,
  onClose,
  returnFocusRef,
}) => {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // A new query takes the selection back to the top in the render itself: an effect would
  // run after the commit, and an Enter in between would read an index the shortened list
  // no longer holds, so the key would run nothing at all.
  const [prevQuery, setPrevQuery] = useState(query);
  if (prevQuery !== query) {
    setPrevQuery(query);
    setActiveIndex(0);
  }

  // The interface language decides the labels, and searching matches those
  // labels: a German "blatt" finds "Neues Blatt hinzufügen". A command without
  // a dictionary entry keeps its own label.
  const localizedCommands = useMemo(
    () => commands.map((cmd) => ({ ...cmd, label: commandLabel(cmd, t) })),
    [commands, t]
  );

  const visibleCommands = useMemo(
    () =>
      filterSuiteCommands(
        localizedCommands.filter((cmd) => cmd.id !== 'palette.toggle'),
        query
      ),
    [localizedCommands, query]
  );

  useEffect(() => {
    const activeEl = listRef.current?.children[activeIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex]);

  // Set when a command runs, so that the sheet has the keyboard afterwards, wherever the
  // palette was opened from; a command that opens a panel of its own takes the focus there.
  const afterCommandRef = useRef<HTMLElement | null>(null);
  const executeCommand = (cmd: SuiteCommand | undefined) => {
    if (!cmd) return;
    afterCommandRef.current = returnFocusRef?.current ?? null;
    onClose();
    void cmd.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (visibleCommands.length > 0) {
        setActiveIndex((prev) => (prev + 1) % visibleCommands.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (visibleCommands.length > 0) {
        setActiveIndex((prev) => (prev - 1 + visibleCommands.length) % visibleCommands.length);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      executeCommand(visibleCommands[activeIndex]);
    }
  };

  return (
    <SuiteModal
      ariaLabel={t('palette.aria')}
      className="og-command-palette"
      initialFocusRef={inputRef}
      returnFocusRef={afterCommandRef}
      onClose={onClose}
      onKeyDown={handleKeyDown}
    >
      <div className="og-command-input-wrap">
        <Search size={15} className="og-command-search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          className="og-command-input"
          aria-label={t('palette.searchAria')}
          placeholder={t('palette.placeholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span className="og-kbd">Esc</span>
        <button type="button" className="og-command-close" onClick={onClose} aria-label={t('palette.closeAria')}>
          ×
        </button>
      </div>

      <ul
        ref={listRef}
        className="og-command-list"
        role="listbox"
        aria-label={t('palette.listAria')}
      >
        {visibleCommands.length === 0 ? (
          <li className="og-command-empty">{t('palette.empty')}</li>
        ) : (
          visibleCommands.map((cmd, idx) => {
            const isActive = idx === activeIndex;
            return (
              <li
                key={cmd.id}
                role="option"
                aria-selected={isActive}
                className={`og-command-item${isActive ? ' is-active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => executeCommand(cmd)}
              >
                <div className="og-command-item-main">
                  <span className="og-command-category">{commandCategoryLabel(cmd.category, t)}</span>
                  <span className="og-command-label">{cmd.label}</span>
                </div>
                {cmd.shortcut && <span className="og-kbd">{cmd.shortcut}</span>}
              </li>
            );
          })
        )}
      </ul>
    </SuiteModal>
  );
};
