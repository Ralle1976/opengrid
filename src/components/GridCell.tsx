import React from 'react';
import { ChevronDown, ExternalLink, Filter } from 'lucide-react';
import { colIndexToLabel, formatEvaluatedValue } from '../engine/address';
import {
  conditionalStyleOf,
  effectiveStyle,
  type ConditionalRangeContext,
} from '../engine/conditionalFormat';
import { useI18n } from '../i18n/I18nContext';
import type { CutSides } from './mergeLayout';
import type { AuditOverlayRole } from '../types/formulaAudit';
import type { CellAddress, CellStyle, ConditionalFormatRule } from '../types/grid';

const AUDIT_BADGE_GLYPH: Record<AuditOverlayRole, string> = {
  origin: '◉',
  precedent: '↙',
  dependent: '↗',
  both: '⇄',
  error: '!',
};

interface GridCellProps {
  row: number;
  col: number;
  isActive: boolean;
  isEditing: boolean;
  inRange: boolean;
  isFindMatch?: boolean;
  isCurrentFindMatch?: boolean;
  /** Marks a cell the fill drag hovers over, before the fill is committed. */
  isFillPreview?: boolean;
  /**
   * The sides of the cut's source this cell lies on. One outline runs around the source, so a
   * cell of it carries only the sides that face out; a cell outside the source carries none.
   */
  cutSides?: CutSides;
  /** Shows the small square a drag starts from: the bottom-right of the selection. */
  showFillHandle?: boolean;
  /** The cell lies outside the sheet's print area; the paper leaves it out. */
  printOutside?: boolean;
  /** The rules of the sheet; the first one that holds paints the cell. */
  conditionalRules?: ConditionalFormatRule[];
  /** Range statistics and resolved cross-sheet thresholds for conditional rules. */
  conditionalContext?: ConditionalRangeContext;
  /** Shows the filter button in the head row of the filter range. */
  showFilterButton?: boolean;
  /** The column of this cell is narrowed by the filter. */
  filterActive?: boolean;
  onFilterToggle?: (col: number, anchor: DOMRect) => void;
  /** How many columns/rows the merged block's td spans; plain cells leave both out. */
  colSpan?: number;
  rowSpan?: number;
  onFillHandleMouseDown?: (e: React.MouseEvent) => void;
  onFillHandleDoubleClick?: () => void;
  style?: CellStyle;
  /** The cell's drawn edges with the neighbour collapse already applied. */
  borderStyle?: React.CSSProperties;
  evalVal: unknown;
  editBuffer: string;
  /** Pins the cell inside the frozen band; the grid works out the offsets. */
  stickyStyle?: React.CSSProperties;
  frozenClass?: string;
  editorRef: React.RefObject<HTMLInputElement | null>;
  onMouseDown: (e: React.MouseEvent, addr: CellAddress) => void;
  onMouseEnter: (addr: CellAddress) => void;
  /** A right click on the cell opens the menu of the cell. */
  onContextMenu?: (e: React.MouseEvent, addr: CellAddress) => void;
  onDoubleClick: (addr: CellAddress) => void;
  onChangeEditBuffer: (val: string) => void;
  onEditorKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onCommitEdit: () => void;
  hasComment?: boolean;
  hasLink?: boolean;
  hasValidationList?: boolean;
  isListOpen?: boolean;
  auditRole?: AuditOverlayRole;
  onOpenCommentPopover?: (addr: CellAddress, anchor: { left: number; top: number }) => void;
  onFollowLink?: (addr: CellAddress) => void;
  onToggleList?: (addr: CellAddress) => void;
}

export const GridCell: React.FC<GridCellProps> = ({
  row,
  col,
  isActive,
  isEditing,
  inRange,
  isFindMatch,
  isCurrentFindMatch,
  isFillPreview,
  cutSides,
  showFillHandle,
  printOutside,
  conditionalRules,
  conditionalContext,
  showFilterButton,
  filterActive,
  onFilterToggle,
  colSpan,
  rowSpan,
  onFillHandleMouseDown,
  onFillHandleDoubleClick,
  style,
  borderStyle,
  evalVal,
  editBuffer,
  stickyStyle,
  frozenClass,
  editorRef,
  onMouseDown,
  onMouseEnter,
  onContextMenu,
  onDoubleClick,
  onChangeEditBuffer,
  onEditorKeyDown,
  onCommitEdit,
  hasComment,
  hasLink,
  hasValidationList,
  isListOpen,
  auditRole,
  onOpenCommentPopover,
  onFollowLink,
  onToggleList,
}) => {
  const { t, locale } = useI18n();
  const { display, isError, isNumeric } = formatEvaluatedValue(
    evalVal,
    style?.numFmt,
    locale,
    style?.currencyCode,
    style?.decimals,
    style?.formatCode
  );
  // A rule that holds paints over the cell's own colours, the way a conditional format
  // wins over a direct format.
  const condStyle = conditionalStyleOf(conditionalRules, row, col, evalVal, display, conditionalContext);
  const look = effectiveStyle(style ?? {}, condStyle);
  const dataBar = condStyle?.dataBar;

  // A wrapped cell grows its row; inside the frozen rows the line stays at the band's fixed
  // height, whose sticky offsets cannot follow a grown row.
  const wrapsVisible = Boolean(style?.wrap) && !frozenClass?.includes('is-frozen-row');

  const decoration = [
    look.underline ? 'underline' : '',
    look.strike ? 'line-through' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const inlineStyle: React.CSSProperties = {
    fontWeight: look.bold ? 600 : undefined,
    fontStyle: look.italic ? 'italic' : undefined,
    textDecoration: decoration || undefined,
    verticalAlign: look.valign ?? undefined,
    textAlign: look.align && look.align !== 'auto' ? look.align : undefined,
    color: look.fontColor ? `#${look.fontColor}` : undefined,
    backgroundColor: look.fillColor ? `#${look.fillColor}` : undefined,
    // The fill colour paints over the selection tint, so the tint goes on top of it.
    backgroundImage:
      inRange && look.fillColor
        ? 'linear-gradient(var(--og-accent-soft), var(--og-accent-soft))'
        : undefined,
    ...stickyStyle,
    ...borderStyle,
  };
  const className = [
    'og-cell',
    isNumeric ? 'is-numeric' : '',
    isError ? 'is-error' : '',
    hasLink ? 'og-cell-link' : '',
    hasComment ? 'og-has-comment' : '',
    hasValidationList && isActive ? 'og-has-dropdown' : '',
    inRange && !isActive ? 'is-in-range' : '',
    isFindMatch ? 'is-find-match' : '',
    isCurrentFindMatch ? 'is-find-current' : '',
    isFillPreview ? 'is-fill-preview' : '',
    cutSides ? 'is-cut-source' : '',
    cutSides?.top ? 'is-cut-top' : '',
    cutSides?.left ? 'is-cut-left' : '',
    cutSides?.bottom ? 'is-cut-bottom' : '',
    cutSides?.right ? 'is-cut-right' : '',
    showFillHandle ? 'og-has-fill-handle' : '',
    printOutside ? 'og-print-outside' : '',
    showFilterButton ? 'og-has-filter-button' : '',
    isActive ? 'is-active' : '',
    auditRole ? `is-audit-${auditRole}` : '',
    wrapsVisible ? 'og-cell-wrap' : '',
    frozenClass ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <td
      role="gridcell"
      data-row={row}
      data-col={col}
      aria-selected={inRange}
      colSpan={colSpan}
      rowSpan={rowSpan}
      title={isError ? t('grid.errorTitle', { value: display }) : display}
      className={className}
      style={inlineStyle}
      onMouseDown={(e) => {
        if (hasLink && !isEditing && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          onFollowLink?.({ row, col });
          return;
        }
        onMouseDown(e, { row, col });
      }}
      onMouseEnter={() => onMouseEnter({ row, col })}
      onContextMenu={(e) => onContextMenu?.(e, { row, col })}
      onDoubleClick={() => onDoubleClick({ row, col })}
    >
      {dataBar && !isEditing ? (
        <span
          className="og-cell-databar"
          data-negative={dataBar.negative ? 'true' : undefined}
          aria-hidden="true"
          style={{
            left: `${dataBar.startPercent}%`,
            width: `${dataBar.percent}%`,
            backgroundColor: `#${dataBar.color}`,
          }}
        />
      ) : null}
      {isEditing ? (
        <input
          ref={editorRef}
          type="text"
          className="og-cell-editor"
          aria-label={t('grid.editCell', { cell: `${colIndexToLabel(col)}${row + 1}` })}
          value={editBuffer}
          onChange={(e) => onChangeEditBuffer(e.target.value)}
          onKeyDown={onEditorKeyDown}
          onBlur={() => onCommitEdit()}
        />
      ) : dataBar ? (
        <span className="og-cell-databar-text">{display}</span>
      ) : (
        display
      )}
      {auditRole && !isEditing ? (
        <span className={`og-audit-badge is-${auditRole}`} data-audit-role={auditRole} aria-hidden="true">
          {AUDIT_BADGE_GLYPH[auditRole]}
        </span>
      ) : null}
      {hasComment && !isEditing ? (
        <button
          type="button"
          className="og-cell-comment-mark"
          aria-label={t('comment.popover.label', { ref: `${colIndexToLabel(col)}${row + 1}` })}
          title={t('comment.popover.label', { ref: `${colIndexToLabel(col)}${row + 1}` })}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenCommentPopover?.({ row, col }, { left: rect.right + 6, top: rect.top });
          }}
        />
      ) : null}
      {hasLink && isActive && !isEditing ? (
        <button
          type="button"
          className="og-cell-link-btn"
          aria-label={t('hyperlink.follow')}
          title={t('hyperlink.follow')}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onFollowLink?.({ row, col });
          }}
        >
          <ExternalLink size={10} />
        </button>
      ) : null}
      {hasValidationList && isActive && !isEditing ? (
        <button
          type="button"
          className="og-validation-btn"
          aria-haspopup="listbox"
          aria-expanded={Boolean(isListOpen)}
          aria-label={t('validation.dropdownAria')}
          title={t('validation.dropdownAria')}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleList?.({ row, col });
          }}
        >
          <ChevronDown size={11} />
        </button>
      ) : null}
      {showFilterButton && !isEditing ? (
        <button
          type="button"
          className={`og-filter-button ${filterActive ? 'is-active' : ''}`}
          title={t('toolbar.filter')}
          aria-label={t('filter.aria', { column: colIndexToLabel(col) })}
          aria-pressed={Boolean(filterActive)}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onFilterToggle?.(col, e.currentTarget.getBoundingClientRect());
          }}
        >
          <Filter size={10} />
        </button>
      ) : null}
      {showFillHandle && !isEditing ? (
        <div
          className="og-fill-handle"
          aria-hidden="true"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onFillHandleMouseDown?.(e);
          }}
          onDoubleClick={() => onFillHandleDoubleClick?.()}
        />
      ) : null}
    </td>
  );
};
