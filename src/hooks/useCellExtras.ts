import { useEffect, useState } from 'react';
import { formatCellRef, formatRangeRef } from '../engine/address';
import { commentAt, listComments } from '../engine/comments';
import { hyperlinkAt, parseHyperlink } from '../engine/hyperlinks';
import type { GridCellExtras } from '../components/gridExtras';
import type { CellAddress } from '../types/grid';
import type { ValidationRule } from '../types/validation';
import { useCommentDrawer, type CommentDrawerActions, type CommentDrawerState } from './useCommentDrawer';
import { useHyperlinkDialog, type HyperlinkDialogActions, type HyperlinkDialogState } from './useHyperlinkDialog';
import {
  useValidationDialog,
  type ValidationDialogActions,
  type ValidationDialogState,
} from './useValidationDialog';
import type { ExtrasContext } from './useWorkbookExtras';

/** The notes, links, lists and validation dialogs of the cells. */
export interface CellExtrasApi {
  /** A dialog of the cells stands open and has the keyboard. */
  dialogOpen: boolean;
  /** What the grid reads from the cells and what it does about them. */
  cellExtras: GridCellExtras;
  validationState: ValidationDialogState;
  validationActions: ValidationDialogActions;
  commentState: CommentDrawerState;
  commentActions: CommentDrawerActions;
  hyperlinkState: HyperlinkDialogState;
  hyperlinkActions: HyperlinkDialogActions;
  openValidation: () => void;
  openCommentEditor: (addr?: CellAddress) => void;
  openCommentsDrawer: () => void;
  openHyperlinkDialog: (addr?: CellAddress) => void;
  followHyperlinkAt: (addr?: CellAddress) => void;
  validateCellInput: (row: number, col: number, raw: string) => ReturnType<ExtrasContext['engine']['gate']['checkInput']>;
}

export function useCellExtras(context: ExtrasContext): CellExtrasApi {
  const {
    engine,
    sheets,
    activeSheet,
    activeSheetIndex,
    activeCell,
    selection,
    commit,
    commitOpenEdit,
    confirm,
    show,
    report,
    select,
    setActiveSheetIndex,
    syncFormulaBar,
    t,
  } = context;

  const [openListAt, setOpenListAt] = useState<CellAddress | null>(null);

  useEffect(() => {
    setOpenListAt(null);
  }, [activeSheetIndex]);

  const [validationState, validationActions] = useValidationDialog(
    () => activeSheet?.validations ?? [],
    (rules: ValidationRule[]) => engine.setValidations(activeSheetIndex, rules),
    (next) => {
      const res = commit(next);
      confirm(t('validation.saved'));
      return res;
    }
  );

  const saveComment = (row: number, col: number, text: string, author?: string) => {
    const clean = text.trim();
    const ref = formatCellRef(row, col);
    if (!clean) {
      commit(engine.setCellComment(activeSheetIndex, row, col, undefined));
      confirm(t('comment.deleted', { ref }));
      return;
    }
    commit(engine.setCellComment(activeSheetIndex, row, col, { text: clean, ...(author?.trim() ? { author: author.trim() } : {}) }));
    confirm(t('comment.saved', { ref }));
  };

  const [commentState, commentActions] = useCommentDrawer(
    () => listComments(activeSheet),
    saveComment,
    saveComment,
    (row, col) => {
      const ref = formatCellRef(row, col);
      commit(engine.setCellComment(activeSheetIndex, row, col, undefined));
      confirm(t('comment.deleted', { ref }));
    }
  );

  const [hyperlinkState, hyperlinkActions] = useHyperlinkDialog(
    (cell) => hyperlinkAt(activeSheet, cell.row, cell.col),
    (cell, link) => {
      const ref = formatCellRef(cell.row, cell.col);
      commit(engine.setCellHyperlink(activeSheetIndex, cell.row, cell.col, link));
      confirm(link ? t('hyperlink.saved', { ref }) : t('hyperlink.removed', { ref }));
    }
  );

  const followHyperlinkAt = (addr: CellAddress = activeCell) => {
    const link = hyperlinkAt(activeSheet, addr.row, addr.col);
    if (!link) return;
    const parsed = parseHyperlink(link.target);
    if (!parsed.ok) return;
    if (parsed.target.kind === 'url') {
      window.open(parsed.target.href, '_blank', 'noopener,noreferrer');
      return;
    }
    const targetSheet = parsed.target.sheet;
    const exactIndex = sheets.findIndex((s) => s.name === targetSheet);
    const resolvedIndex =
      exactIndex >= 0
        ? exactIndex
        : sheets.findIndex((s) => s.name.toLowerCase() === targetSheet.toLowerCase());
    if (resolvedIndex < 0) {
      show(t('hyperlink.missingSheet', { name: targetSheet }));
      return;
    }
    const dest: CellAddress = { row: parsed.target.row, col: parsed.target.col };
    setActiveSheetIndex(resolvedIndex);
    select(dest);
    syncFormulaBar(resolvedIndex, dest);
    confirm(t('hyperlink.jumped', { target: link.target.replace(/^#/, '') }));
  };

  const openValidation = () => {
    commitOpenEdit();
    setOpenListAt(null);
    validationActions.openValidationDialog(selection, formatRangeRef(selection));
  };

  const openCommentEditor = (addr: CellAddress = activeCell) => {
    commitOpenEdit();
    setOpenListAt(null);
    commentActions.openCommentEditor(addr);
  };

  const openCommentsDrawer = () => {
    commitOpenEdit();
    setOpenListAt(null);
    commentActions.openCommentDrawer();
  };

  const openHyperlinkDialog = (addr: CellAddress = activeCell) => {
    commitOpenEdit();
    setOpenListAt(null);
    hyperlinkActions.openHyperlinkDialog(addr, hyperlinkAt(activeSheet, addr.row, addr.col));
  };

  const pickListValue = (addr: CellAddress, value: string) => {
    setOpenListAt(null);
    try {
      commit(engine.setCellInput(activeSheetIndex, addr.row, addr.col, value));
      select(addr);
      syncFormulaBar(activeSheetIndex, addr);
    } catch (error) {
      report(error);
    }
  };

  const cellExtras: GridCellExtras = {
    listRuleAt: (row, col) => {
      const rule = engine.gate.ruleAt(activeSheetIndex, row, col);
      return rule?.type === 'list' && !rule.hideDropdown ? rule : undefined;
    },
    listValuesAt: (row, col) => {
      const rule = engine.gate.ruleAt(activeSheetIndex, row, col);
      return rule?.type === 'list' ? engine.gate.listFor(activeSheetIndex, rule) : [];
    },
    inputPromptAt: (row, col) => {
      const rule = engine.gate.ruleAt(activeSheetIndex, row, col);
      if (!rule || (!rule.promptTitle && !rule.prompt)) return undefined;
      return { title: rule.promptTitle, prompt: rule.prompt };
    },
    hasComment: (row, col) => Boolean(commentAt(activeSheet, row, col)),
    commentAt: (row, col) => commentAt(activeSheet, row, col),
    hasLink: (row, col) => Boolean(hyperlinkAt(activeSheet, row, col)),
    openListAt,
    pickListValue,
    toggleList: (addr) => {
      setOpenListAt((prev) =>
        prev && prev.row === addr.row && prev.col === addr.col ? null : addr
      );
    },
    closeList: () => setOpenListAt(null),
    openCommentPopover: (addr, anchor) => commentActions.openCommentPopover(addr, anchor),
    editComment: (addr) => openCommentEditor(addr),
    editHyperlink: (addr) => openHyperlinkDialog(addr),
    followLink: (addr) => followHyperlinkAt(addr),
    openValidation,
  };

  return {
    dialogOpen:
      validationState.isOpen ||
      commentState.isOpen ||
      commentState.editingCell !== null ||
      hyperlinkState.isOpen,
    cellExtras,
    validationState,
    validationActions,
    commentState,
    commentActions,
    hyperlinkState,
    hyperlinkActions,
    openValidation,
    openCommentEditor,
    openCommentsDrawer,
    openHyperlinkDialog,
    followHyperlinkAt,
    validateCellInput: (row, col, raw) => engine.gate.checkInput(activeSheetIndex, row, col, raw),
  };
}
