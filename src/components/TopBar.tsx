import React, { useRef } from 'react';
import {
  Command,
  Download,
  Ellipsis,
  FileSpreadsheet,
  HelpCircle,
  Languages,
  Printer,
  Redo2,
  ShieldCheck,
  ShieldOff,
  Table2,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { SuiteTopBar } from './SuiteTopBar';
import { TopBarMenu, TopBarMenuItem } from './TopBarMenu';
import { useMediaQuery } from './useMediaQuery';
import { useI18n } from '../i18n/I18nContext';
import type { Locale } from '../i18n/messages';

interface TopBarProps {
  title: string;
  fileInputRef?: React.RefObject<HTMLInputElement | null>;
  onTitleChange: (title: string) => void;
  onRenameWorkbook?: () => void;
  onImportFile: (file: File) => void;
  onExportXlsx: () => void;
  onExportOds: () => void;
  onExportCsv: () => void;
  onOpenExamples: () => void;
  /** The sheet goes to the printer or to a PDF. */
  onPrint: () => void;
  /** Whether the workbook is kept in this browser; off until the user turns it on. */
  keepLocalCopy: boolean;
  onToggleKeepLocal: () => void;
  /** Throws away the open workbook and everything kept in the browser, in one click. */
  onDeleteAllLocal: () => void;
  locale: Locale;
  onSetLocale: (locale: Locale) => void;
  onOpenCommandPalette: () => void;
  onToggleHelp: () => void;
  /** Opens the form that builds a pivot table from the block around the active cell. */
  onInsertPivot: () => void;
  /** Builds the pivot table of the sheet the user stands on again from its source. */
  onRefreshPivot: () => void;
  /** Whether a pivot cannot be opened from what is marked now. */
  pivotDisabled: boolean;
  /** Whether the sheet the user stands on holds no pivot to build again. */
  pivotRefreshDisabled: boolean;
  /** The viewport of the grid, which gets the focus back after a choice made in a list. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

/**
 * The bar above the workbench. It is one row at every width: from 768px every export has a
 * button of its own, below that the three exports share a list and the sample ledger and the
 * printer move into a second list, where the tools of the data menu stand beside them — the
 * menu of its own would not leave the room of a 320px phone. The two privacy controls are
 * never folded away — they stay buttons of their own on every screen.
 */
export const TopBar: React.FC<TopBarProps> = ({
  title,
  fileInputRef: externalFileInputRef,
  onTitleChange,
  onRenameWorkbook,
  onImportFile,
  onExportXlsx,
  onExportOds,
  onExportCsv,
  onOpenExamples,
  onPrint,
  keepLocalCopy,
  onToggleKeepLocal,
  onDeleteAllLocal,
  locale,
  onSetLocale,
  onOpenCommandPalette,
  onToggleHelp,
  onInsertPivot,
  onRefreshPivot,
  pivotDisabled,
  pivotRefreshDisabled,
  returnFocusRef,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}) => {
  const { t } = useI18n();
  const narrow = useMediaQuery('(max-width: 767px)');
  const internalFileInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = externalFileInputRef ?? internalFileInputRef;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
      e.target.value = '';
    }
  };

  const exportList = (
    <>
      <TopBarMenuItem data-export="xlsx" title={t('topbar.exportXlsxTitle')} onSelect={onExportXlsx}>
        {t('topbar.exportMenuXlsx')}
      </TopBarMenuItem>
      <TopBarMenuItem data-export="ods" title={t('topbar.exportOdsTitle')} onSelect={onExportOds}>
        {t('topbar.exportMenuOds')}
      </TopBarMenuItem>
      <TopBarMenuItem data-export="csv" title={t('topbar.exportCsvTitle')} onSelect={onExportCsv}>
        {t('topbar.exportMenuCsv')}
      </TopBarMenuItem>
    </>
  );

  const printCommand = (
    <TopBarMenuItem onSelect={onPrint} title={t('topbar.printTitle')}>
      {t('topbar.printOpen')}
    </TopBarMenuItem>
  );

  const quickAccess =
    onUndo && onRedo ? (
      <>
        <button
          type="button"
          className="og-btn og-btn-icon og-qat-btn"
          data-qat="undo"
          onClick={onUndo}
          disabled={!canUndo}
          title={t('toolbar.undoTitle')}
          aria-label={t('toolbar.quickUndo')}
        >
          <Undo2 size={13} />
        </button>
        <button
          type="button"
          className="og-btn og-btn-icon og-qat-btn"
          data-qat="redo"
          onClick={onRedo}
          disabled={!canRedo}
          title={t('toolbar.redoTitle')}
          aria-label={t('toolbar.quickRedo')}
        >
          <Redo2 size={13} />
        </button>
      </>
    ) : undefined;

  return (
    <SuiteTopBar
      brandName="OpenGrid"
      brandIcon={<Table2 size={15} strokeWidth={2.2} />}
      quickAccess={quickAccess}
      title={title}
      titleAriaLabel={t('topbar.docTitleAria')}
      onTitleChange={onTitleChange}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".ods,.xlsx,.xls,.csv,.tsv,.txt"
        onChange={handleFileChange}
        style={{ display: 'none' }}
        aria-hidden="true"
      />
      {!narrow && (
        <button
          type="button"
          className="og-btn"
          data-examples
          onClick={onOpenExamples}
          title={t('topbar.examplesTitle')}
        >
          <FileSpreadsheet size={14} />
          <span className="og-btn-label-hide-sm">{t('topbar.examples')}</span>
        </button>
      )}
      <button
        type="button"
        className="og-btn"
        onClick={() => fileInputRef.current?.click()}
        title={t('topbar.importTitle')}
      >
        <Upload size={14} />
        <span className="og-btn-label-hide-sm">{t('topbar.import')}</span>
      </button>
      {narrow ? (
        <TopBarMenu
          name={t('topbar.export')}
          title={t('topbar.exportTitle')}
          icon={<Download size={14} />}
          menu="export"
          align="center"
          returnFocusRef={returnFocusRef}
        >
          {exportList}
        </TopBarMenu>
      ) : (
        <>
          <button
            type="button"
            className="og-btn"
            data-export="csv"
            onClick={onExportCsv}
            title={t('topbar.exportCsvTitle')}
          >
            <Download size={14} />
            <span className="og-btn-label-hide-sm">{t('topbar.exportCsv')}</span>
          </button>
          <button
            type="button"
            className="og-btn"
            data-export="ods"
            onClick={onExportOds}
            title={t('topbar.exportOdsTitle')}
          >
            <Download size={14} />
            <span>{t('topbar.exportOds')}</span>
          </button>
          <button
            type="button"
            className="og-btn og-btn-primary"
            data-export="xlsx" aria-label={`${t('topbar.exportXlsx')}.xlsx`}
            onClick={onExportXlsx}
            title={t('topbar.exportXlsxTitle')}
          >
            <Download size={14} />
            <span><span className="og-btn-label-hide-sm">{t('topbar.exportXlsx')}</span>.xlsx</span>
          </button>
        </>
      )}
      {narrow ? (
        <TopBarMenu
          name={t('topbar.more')}
          title={t('topbar.moreTitle')}
          icon={<Ellipsis size={14} />}
          menu="more"
          align="center"
          returnFocusRef={returnFocusRef}
        >
          <TopBarMenuItem data-examples keepsFocus onSelect={onOpenExamples} title={t('topbar.examplesTitle')}>
            {t('topbar.examples')}
          </TopBarMenuItem>
          {onRenameWorkbook && (
            <TopBarMenuItem data-rename-workbook keepsFocus onSelect={onRenameWorkbook}>
              {t('topbar.renameWorkbook')}
            </TopBarMenuItem>
          )}
          {printCommand}
          <TopBarMenuItem
            data-pivot="insert"
            keepsFocus
            disabled={pivotDisabled}
            title={t('topbar.pivotInsertTitle')}
            onSelect={onInsertPivot}
          >
            {t('topbar.pivotInsert')}
          </TopBarMenuItem>
          <TopBarMenuItem
            data-pivot="refresh"
            keepsFocus
            disabled={pivotRefreshDisabled}
            title={t('topbar.pivotRefreshTitle')}
            onSelect={onRefreshPivot}
          >
            {t('topbar.pivotRefresh')}
          </TopBarMenuItem>
        </TopBarMenu>
      ) : (
        <TopBarMenu
          name={t('topbar.print')}
          label={t('topbar.print')}
          title={t('topbar.printTitle')}
          icon={<Printer size={14} />}
          menu="print"
          align="center"
          labelClassName="og-btn-label-hide-sm"
          returnFocusRef={returnFocusRef}
        >
          {printCommand}
        </TopBarMenu>
      )}
      <button
        type="button"
        className="og-btn"
        data-privacy-keep
        aria-pressed={keepLocalCopy}
        onClick={onToggleKeepLocal}
        title={keepLocalCopy ? t('privacy.keepOnTitle') : t('privacy.keepOffTitle')}
      >
        {keepLocalCopy ? <ShieldCheck size={14} /> : <ShieldOff size={14} />}
        <span className="og-btn-label-hide-sm">{t('privacy.keep')}</span>
      </button>
      <button
        type="button"
        className="og-btn og-btn-danger"
        data-privacy-delete-all
        onClick={onDeleteAllLocal}
        title={t('privacy.deleteAllTitle')}
      >
        <Trash2 size={14} />
        <span className="og-btn-label-hide-sm">{t('privacy.deleteAll')}</span>
      </button>
      <TopBarMenu
        name={`${t('locale.open')}: ${t(`locale.${locale}`)}`}
        label={t(`locale.${locale}`)}
        title={t('locale.menuTitle')}
        icon={<Languages size={14} />}
        menu="language"
        align="right"
        labelClassName="og-btn-label-hide-sm"
        returnFocusRef={returnFocusRef}
      >
        <TopBarMenuItem data-locale="de" checked={locale === 'de'} onSelect={() => onSetLocale('de')}>
          {t('locale.de')}
        </TopBarMenuItem>
        <TopBarMenuItem data-locale="en" checked={locale === 'en'} onSelect={() => onSetLocale('en')}>
          {t('locale.en')}
        </TopBarMenuItem>
      </TopBarMenu>
      <button
        type="button"
        className="og-btn"
        onClick={onOpenCommandPalette}
        title={t('topbar.paletteTitle')}
        aria-label={t('topbar.paletteAria')}
      >
        <Command size={14} />
        <span className="og-btn-label-hide-sm">{t('topbar.palette')}</span>
      </button>
      <button
        type="button"
        className="og-btn og-btn-icon"
        onClick={onToggleHelp}
        title={t('topbar.helpTitle')}
        aria-label={t('topbar.helpAria')}
      >
        <HelpCircle size={15} />
      </button>
    </SuiteTopBar>
  );
};
