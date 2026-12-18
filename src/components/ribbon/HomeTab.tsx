import React from 'react';
import {
  Undo2,
  Redo2,
  Scissors,
  Copy,
  ClipboardPaste,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  SlidersHorizontal,
  Type,
  PaintBucket,
  AlignLeft,
  AlignCenter,
  AlignRight,
  WrapText,
  TableCellsMerge,
  Paintbrush,
  Eraser,
  Search,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { FILL_COLORS, FONT_COLORS } from '../ConditionalFormatFields';
import { ColorPickerButton } from '../ColorPickerButton';
import { BorderButtons } from '../BorderButtons';
import { ToolbarSelect } from '../ToolbarSelect';
import type { NumberFormat } from '../../types/grid';
import type { FormatToolbarProps } from './ribbonProps';

/** The `home` tab of the ribbon: the groups it shows and what they do. */
export const HomeTab: React.FC<FormatToolbarProps> = ({
  activeStyle,
  returnFocusRef,
  canUndo,
  canRedo,
  showFind,
  onUndo,
  onRedo,
  onCopy,
  onCut,
  onPaste,
  onToggleBold,
  onToggleItalic,
  onToggleUnderline,
  onToggleStrikethrough,
  onOpenFormatDepth,
  onSetAlign,
  onSetNumFmt,
  onSetFontColor,
  onSetFillColor,
  onToggleWrap,
  mergeActive,
  onToggleMerge,
  onSetBorders,
  onClearSelection,
  onOpenConditionalFormatting,
  onToggleFind,
}) => {
  const { t } = useI18n();

  return (

          <>
            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn og-btn-icon"
                  onClick={onUndo}
                  disabled={!canUndo}
                  title={t('toolbar.undoTitle')}
                  aria-label={t('toolbar.undo')}
                >
                  <Undo2 size={14} />
                </button>
                <button
                  type="button"
                  className="og-btn og-btn-icon"
                  onClick={onRedo}
                  disabled={!canRedo}
                  title={t('toolbar.redoTitle')}
                  aria-label={t('toolbar.redo')}
                >
                  <Redo2 size={14} />
                </button>
                <button
                  type="button"
                  className="og-btn og-btn-icon"
                  onClick={onCut}
                  title={`${t('menu.cut')} (Ctrl+X)`}
                  aria-label={t('menu.cut')}
                >
                  <Scissors size={14} />
                </button>
                <button
                  type="button"
                  className="og-btn og-btn-icon"
                  onClick={onCopy}
                  title={`${t('menu.copy')} (Ctrl+C)`}
                  aria-label={t('menu.copy')}
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  className="og-btn og-btn-icon"
                  onClick={onPaste}
                  title={`${t('menu.paste')} (Ctrl+V)`}
                  aria-label={t('menu.paste')}
                >
                  <ClipboardPaste size={14} />
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.clipboard')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className={`og-btn og-btn-icon ${activeStyle.bold ? 'og-btn-active' : ''}`}
                  onClick={onToggleBold}
                  title={t('toolbar.boldTitle')}
                  aria-label={t('toolbar.bold')}
                  aria-pressed={Boolean(activeStyle.bold)}
                >
                  <Bold size={14} />
                </button>
                <button
                  type="button"
                  className={`og-btn og-btn-icon ${activeStyle.italic ? 'og-btn-active' : ''}`}
                  onClick={onToggleItalic}
                  title={t('toolbar.italicTitle')}
                  aria-label={t('toolbar.italic')}
                  aria-pressed={Boolean(activeStyle.italic)}
                >
                  <Italic size={14} />
                </button>
                <button
                  type="button"
                  className={`og-btn og-btn-icon ${activeStyle.underline ? 'og-btn-active' : ''}`}
                  onClick={onToggleUnderline}
                  title={t('toolbar.underlineTitle')}
                  aria-label={t('toolbar.underline')}
                  aria-pressed={Boolean(activeStyle.underline)}
                >
                  <Underline size={14} />
                </button>
                <button
                  type="button"
                  className={`og-btn og-btn-icon ${activeStyle.strike ? 'og-btn-active' : ''}`}
                  onClick={onToggleStrikethrough}
                  title={t('toolbar.strikethroughTitle')}
                  aria-label={t('toolbar.strikethrough')}
                  aria-pressed={Boolean(activeStyle.strike)}
                >
                  <Strikethrough size={14} />
                </button>
                <ColorPickerButton
                  icon={<Type size={14} />}
                  labelKey="toolbar.fontColor"
                  resetLabelKey="toolbar.fontColorReset"
                  current={activeStyle.fontColor}
                  colors={FONT_COLORS}
                  onPick={onSetFontColor}
                />
                <ColorPickerButton
                  icon={<PaintBucket size={14} />}
                  labelKey="toolbar.fillColor"
                  resetLabelKey="toolbar.fillColorReset"
                  current={activeStyle.fillColor}
                  colors={FILL_COLORS}
                  onPick={onSetFillColor}
                />
                <BorderButtons onSetBorders={onSetBorders} />
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.font')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className={`og-btn og-btn-icon ${activeStyle.align === 'left' ? 'og-btn-active' : ''}`}
                  onClick={() => onSetAlign('left')}
                  title={t('toolbar.alignLeftTitle')}
                  aria-label={t('toolbar.alignLeft')}
                >
                  <AlignLeft size={14} />
                </button>
                <button
                  type="button"
                  className={`og-btn og-btn-icon ${activeStyle.align === 'center' ? 'og-btn-active' : ''}`}
                  onClick={() => onSetAlign('center')}
                  title={t('toolbar.alignCenterTitle')}
                  aria-label={t('toolbar.alignCenter')}
                >
                  <AlignCenter size={14} />
                </button>
                <button
                  type="button"
                  className={`og-btn og-btn-icon ${activeStyle.align === 'right' ? 'og-btn-active' : ''}`}
                  onClick={() => onSetAlign('right')}
                  title={t('toolbar.alignRightTitle')}
                  aria-label={t('toolbar.alignRight')}
                >
                  <AlignRight size={14} />
                </button>
                <button
                  type="button"
                  className={`og-btn og-btn-icon ${activeStyle.wrap ? 'og-btn-active' : ''}`}
                  onClick={onToggleWrap}
                  title={t('toolbar.wrapTitle')}
                  aria-label={t('toolbar.wrap')}
                  aria-pressed={Boolean(activeStyle.wrap)}
                >
                  <WrapText size={14} />
                </button>
                <button
                  type="button"
                  className={`og-btn og-btn-icon ${mergeActive ? 'og-btn-active' : ''}`}
                  onClick={onToggleMerge}
                  title={t('toolbar.mergeTitle')}
                  aria-label={t('toolbar.merge')}
                  aria-pressed={mergeActive}
                >
                  <TableCellsMerge size={14} />
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.alignment')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <ToolbarSelect
                  ariaLabel={t('toolbar.numFmtAria')}
                  value={activeStyle.numFmt ?? 'general'}
                  onChange={(value) => onSetNumFmt(value as NumberFormat)}
                  returnFocusRef={returnFocusRef}
                >
                  <option value="general">{t('toolbar.fmtGeneral')}</option>
                  <option value="number">{t('toolbar.fmtNumber')}</option>
                  <option value="currency">{t('toolbar.fmtCurrency')}</option>
                  <option value="percent">{t('toolbar.fmtPercent')}</option>
                  <option value="date">{t('toolbar.fmtDate')}</option>
                  <option value="datetime">{t('toolbar.fmtDateTime')}</option>
                  <option value="time">{t('toolbar.fmtTime')}</option>
                  <option value="scientific">{t('toolbar.fmtScientific')}</option>
                  <option value="accounting">{t('toolbar.fmtAccounting')}</option>
                </ToolbarSelect>
                <button
                  type="button"
                  className="og-btn og-btn-icon"
                  onClick={onOpenFormatDepth}
                  title={t('toolbar.formatDepthTitle')}
                  aria-label={t('toolbar.formatDepth')}
                >
                  <SlidersHorizontal size={14} />
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.number')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn"
                  onClick={onOpenConditionalFormatting}
                  title={t('toolbar.conditionalTitle')}
                  aria-label={t('toolbar.conditional')}
                >
                  <Paintbrush size={14} />
                  <span>{t('toolbar.conditional')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onClearSelection}
                  title={t('toolbar.clearTitle')}
                  aria-label={t('toolbar.clear')}
                >
                  <Eraser size={14} />
                  <span>{t('toolbar.clear')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.styles')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className={`og-btn ${showFind ? 'og-btn-active' : ''}`}
                  onClick={onToggleFind}
                  title={t('toolbar.findTitle')}
                  aria-pressed={showFind}
                >
                  <Search size={14} />
                  <span>{t('toolbar.find')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.editing')}</span>
            </div>
          </>
  );
};
