import React from 'react';
import { colIndexToLabel } from '../engine/address';
import { commentAt } from '../engine/comments';
import type { useWorkbookController } from '../hooks/useWorkbookController';
import { CommentEditDialog } from './CommentEditDialog';
import { CommentPopover } from './CommentPopover';
import { CommentsDrawer } from './CommentsDrawer';
import { HyperlinkDialog } from './HyperlinkDialog';
import { ValidationDialog } from './ValidationDialog';

interface CellExtrasDialogsProps {
  ctrl: ReturnType<typeof useWorkbookController>;
  /** The viewport of the grid, which gets the focus back when a dialog closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

/** The dialogs of the cells: validation rules, comments, popover preview and hyperlinks. */
export const CellExtrasDialogs: React.FC<CellExtrasDialogsProps> = ({ ctrl, returnFocusRef }) => {
  const {
    sheets,
    activeSheet,
    activeCell,
    validationState,
    validationActions,
    commentState,
    commentActions,
    hyperlinkState,
    hyperlinkActions,
    t,
  } = ctrl;

  const translate = (key: string, vars?: Record<string, string | number>) =>
    t(key as never, vars);
  const sheetNames = sheets.map((s) => s.name);

  const popoverComment =
    commentState.popover && activeSheet
      ? commentAt(activeSheet, commentState.popover.row, commentState.popover.col)
      : undefined;

  const editingComment =
    commentState.editingCell && activeSheet
      ? commentAt(activeSheet, commentState.editingCell.row, commentState.editingCell.col)
      : undefined;

  return (
    <>
      {validationState.isOpen && validationState.range && (
        <ValidationDialog
          range={{
            minRow: Math.min(validationState.range.start.row, validationState.range.end.row),
            maxRow: Math.max(validationState.range.start.row, validationState.range.end.row),
            minCol: Math.min(validationState.range.start.col, validationState.range.end.col),
            maxCol: Math.max(validationState.range.start.col, validationState.range.end.col),
          }}
          rangeLabel={validationState.rangeLabel}
          rules={validationState.rules}
          sheetNames={sheetNames}
          onAdd={validationActions.addValidationRule}
          onUpdate={validationActions.updateValidationRule}
          onRemove={validationActions.removeValidationRule}
          onClose={validationActions.closeValidationDialog}
          returnFocusRef={returnFocusRef}
          t={translate}
        />
      )}

      {commentState.popover && popoverComment && (
        <CommentPopover
          comment={popoverComment}
          cellRef={`${colIndexToLabel(commentState.popover.col)}${commentState.popover.row + 1}`}
          anchor={commentState.popover.anchor}
          onClose={commentActions.closeCommentPopover}
          onEdit={() => commentActions.openCommentEditor({
            row: commentState.popover!.row,
            col: commentState.popover!.col,
          })}
          onDelete={() =>
            commentActions.deleteComment(commentState.popover!.row, commentState.popover!.col)
          }
          t={translate}
        />
      )}

      {commentState.editingCell && (
        <CommentEditDialog
          cell={commentState.editingCell}
          current={editingComment}
          onSave={(text, author) =>
            commentActions.updateComment(
              commentState.editingCell!.row,
              commentState.editingCell!.col,
              text,
              author
            )
          }
          onDelete={() =>
            commentActions.deleteComment(
              commentState.editingCell!.row,
              commentState.editingCell!.col
            )
          }
          onClose={commentActions.closeCommentEditor}
          returnFocusRef={returnFocusRef}
          t={translate}
        />
      )}

      {commentState.isOpen && activeSheet && (
        <CommentsDrawer
          comments={commentState.comments}
          sheetName={activeSheet.name}
          activeCell={activeCell}
          onJumpToCell={(row, col) => ctrl.selectCell({ row, col })}
          onAddNew={(cell) => commentActions.openCommentEditor(cell)}
          onUpdate={commentActions.updateComment}
          onDelete={commentActions.deleteComment}
          onClose={commentActions.closeCommentDrawer}
          returnFocusRef={returnFocusRef}
          t={translate}
        />
      )}

      {hyperlinkState.isOpen && (
        <HyperlinkDialog
          currentLink={hyperlinkState.currentLink}
          sheetNames={sheetNames}
          onSave={hyperlinkActions.saveHyperlink}
          onRemove={hyperlinkActions.removeHyperlink}
          onClose={hyperlinkActions.closeHyperlinkDialog}
          returnFocusRef={returnFocusRef}
          t={translate}
        />
      )}
    </>
  );
};
