import React, { useState } from 'react';
import { Lock, Plus, RefreshCw, X } from 'lucide-react';
import { isProtected } from '../engine/protection';
import { useI18n } from '../i18n/I18nContext';
import type { SelectionStats, SheetMeta } from '../types/grid';
import { BuildVersion } from './BuildVersion';
import { ContextMenu, type ContextMenuEntry } from './ContextMenu';
import { keepGridFocus } from './keepGridFocus';

interface SheetTabsBarProps {
  sheets: SheetMeta[];
  activeSheetIndex: number;
  stats: SelectionStats;
  /** How much of its table the auto-filter still shows; nothing when it hides no row. */
  filterNote?: string;
  onSelectSheet: (index: number) => void;
  onAddSheet: () => void;
  onRenameSheet: (index: number, name: string) => void;
  onDeleteSheet: (index: number) => void;
  /** Copies the sheet, with its content and its look. */
  onDuplicateSheet: (index: number) => void;
  /** Moves the sheet to another place among the tabs. */
  onMoveSheet: (index: number, direction: 'left' | 'right') => void;
  /** Whether the workbook contains at least one pivot sheet for 1-click refresh. */
  hasPivot?: boolean;
  /** Recalculates the active/matching pivot sheet(s) from their source range. */
  onRefreshPivot?: () => void;
}

function fmtStat(val: number): string {
  return Number.isInteger(val) ? val.toLocaleString('en-US') : val.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export const SheetTabsBar: React.FC<SheetTabsBarProps> = ({
  sheets,
  activeSheetIndex,
  stats,
  filterNote,
  onSelectSheet,
  onAddSheet,
  onRenameSheet,
  onDeleteSheet,
  onDuplicateSheet,
  onMoveSheet,
  hasPivot = false,
  onRefreshPivot,
}) => {
  const { t } = useI18n();
  const [renamingIndex, setRenamingIndex] = useState<number | null>(null);
  const [renameText, setRenameText] = useState('');
  // The menu of a right click on a tab.
  const [tabMenu, setTabMenu] = useState<{ index: number; anchor: { left: number; top: number } } | null>(null);
  const visibleIndices = sheets.reduce<number[]>((acc, sheet, idx) => {
    if (!sheet.hidden) acc.push(idx);
    return acc;
  }, []);
  if (visibleIndices.length === 0 && sheets.length > 0) visibleIndices.push(0);
  const visibleSet = new Set(visibleIndices);
  const canDelete = visibleIndices.length > 1;

  const tabEntries = (index: number): ContextMenuEntry[] => [
    {
      id: 'rename',
      label: t('menu.renameSheet'),
      onSelect: () => {
        setRenamingIndex(index);
        setRenameText(sheets[index].name);
      },
    },
    { id: 'duplicate', label: t('menu.duplicateSheet'), onSelect: () => onDuplicateSheet(index) },
    { id: 'sep-1', label: '', separator: true },
    {
      id: 'move-left',
      label: t('menu.moveSheetLeft'),
      disabled: index === visibleIndices[0],
      onSelect: () => onMoveSheet(index, 'left'),
    },
    {
      id: 'move-right',
      label: t('menu.moveSheetRight'),
      disabled: index === visibleIndices[visibleIndices.length - 1],
      onSelect: () => onMoveSheet(index, 'right'),
    },
    { id: 'sep-2', label: '', separator: true },
    {
      id: 'delete',
      label: t('menu.deleteSheet'),
      disabled: !canDelete,
      onSelect: () => onDeleteSheet(index),
    },
  ];

  const commitRename = () => {
    if (renamingIndex !== null) {
      onRenameSheet(renamingIndex, renameText);
      setRenamingIndex(null);
    }
  };

  return (
    <footer className="og-statusbar">
      <div
        className="og-sheet-tabs"
        role="tablist"
        aria-label={t('tabs.aria')}
        onMouseDown={(e) => {
          // A name being typed is committed by the blur of its field, which a click elsewhere causes.
          if (renamingIndex === null) keepGridFocus(e);
        }}
      >
        {sheets.map((sheet, idx) => {
          if (!visibleSet.has(idx)) return null;
          const isActive = idx === activeSheetIndex;
          // The tab and the way to take the sheet away are two controls side by side, not one inside
          // the other: a tab holds a name and nothing that can be pressed on its own.
          return (
            <div key={sheet.id} className={`og-sheet-tab ${isActive ? 'is-active' : ''}`}>
              <div
                role="tab"
                aria-selected={isActive}
                tabIndex={0}
                className="og-sheet-tab-btn"
                onClick={() => onSelectSheet(idx)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setTabMenu({ index: idx, anchor: { left: e.clientX, top: e.clientY } });
                }}
                onDoubleClick={() => {
                  setRenamingIndex(idx);
                  setRenameText(sheet.name);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSheet(idx);
                  }
                }}
              >
                {renamingIndex === idx ? (
                  <input
                    type="text"
                    autoFocus
                    value={renameText}
                    aria-label={t('tabs.renameAria', { name: sheet.name })}
                    onChange={(e) => setRenameText(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      // The keys belong to the name being typed: the tab under the field reads Space as its own.
                      e.stopPropagation();
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setRenamingIndex(null);
                    }}
                    style={{ width: 90, fontSize: 12, padding: '0 4px' }}
                  />
                ) : (
                  <span className="og-sheet-name-wrap">
                    {isProtected(sheet) && (
                      <Lock size={11} className="og-sheet-lock" aria-hidden="true" />
                    )}
                    <span>{sheet.name}</span>
                  </span>
                )}
              </div>
              {canDelete && (
                <button
                  type="button"
                  className="og-sheet-close"
                  aria-label={t('tabs.deleteAria', { name: sheet.name })}
                  title={t('tabs.deleteAria', { name: sheet.name })}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSheet(idx);
                  }}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          className="og-btn og-btn-icon og-sheet-add"
          onClick={onAddSheet}
          title={t('tabs.add')}
          aria-label={t('tabs.add')}
        >
          <Plus size={13} />
        </button>
        {hasPivot && onRefreshPivot && (
          <button
            type="button"
            className="og-btn og-btn-xs og-sheet-pivot-refresh"
            data-sheet-pivot-refresh
            onClick={onRefreshPivot}
            title={t('topbar.pivotRefreshTitle')}
            aria-label={t('topbar.pivotRefresh')}
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>{t('topbar.pivotRefresh')}</span>
          </button>
        )}
      </div>

      {tabMenu ? (
        <ContextMenu
          anchor={tabMenu.anchor}
          entries={tabEntries(tabMenu.index)}
          ariaLabel={t('tabs.aria')}
          onClose={() => setTabMenu(null)}
        />
      ) : null}

      <div className="og-telemetry" aria-label={t('telemetry.aria')}>
        <span className="og-status-ready og-telemetry-hide-sm">
          <span className="og-status-dot" aria-hidden="true" />
          {t('status.ready')}
        </span>
        <span>
          {t('telemetry.count')} <strong>{stats.count}</strong>
        </span>
        {stats.numericCount > 0 && (
          <>
            <span>
              {t('telemetry.sum')} <strong>{fmtStat(stats.sum)}</strong>
            </span>
            <span className="og-telemetry-hide-sm">
              {t('telemetry.avg')} <strong>{fmtStat(stats.avg)}</strong>
            </span>
            <span className="og-telemetry-hide-sm">
              {t('telemetry.min')} <strong>{fmtStat(stats.min)}</strong>
            </span>
            <span className="og-telemetry-hide-sm">
              {t('telemetry.max')} <strong>{fmtStat(stats.max)}</strong>
            </span>
          </>
        )}
        {filterNote ? (
          <span className="og-filter-note" role="status">
            {filterNote}
          </span>
        ) : null}
        {isProtected(sheets[activeSheetIndex]) ? (
          <span
            className="og-protected-badge"
            role="status"
            title={t('protection.badgeTitle')}
          >
            <Lock size={11} aria-hidden="true" />
            <span>{t('protection.badge')}</span>
          </span>
        ) : null}
        <BuildVersion />
      </div>
    </footer>
  );
};
