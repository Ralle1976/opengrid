import React, { useEffect, useLayoutEffect, useRef } from 'react';
import type { CellComment } from '../types/comments';

interface CommentPopoverProps {
  /** The comment to display. */
  comment: CellComment;
  /** The cell address this comment belongs to. */
  cellRef: string;
  /** The anchor position for the popover. */
  anchor: { left: number; top: number };
  /** Called when the popover should close. */
  onClose: () => void;
  /** Called when the user wants to edit the comment. */
  onEdit: () => void;
  /** Called when the user wants to delete the comment. */
  onDelete: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const CommentPopover: React.FC<CommentPopoverProps> = ({
  comment,
  cellRef,
  anchor,
  onClose,
  onEdit,
  onDelete,
  t,
}) => {
  const author = comment.author ?? t('comment.author');
  const rootRef = useRef<HTMLDivElement>(null);

  // The note opens beside its cell, and a cell at the edge of the window would push it out of
  // sight: the note is held inside the window instead, the way the menu of a right click is.
  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const { offsetWidth: width, offsetHeight: height } = node;
    node.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8))}px`;
    node.style.top = `${Math.max(8, Math.min(anchor.top, window.innerHeight - height - 8))}px`;
  }, [anchor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [onClose]);

  return (
    <div
      ref={rootRef}
      className="og-comment-popover"
      style={{ left: anchor.left, top: anchor.top }}
      role="dialog"
      aria-label={t('comment.popover.label', { ref: cellRef })}
    >
      <div className="og-comment-popover-header">
        <span className="og-comment-popover-author">{author}</span>
        <span className="og-comment-popover-ref">{cellRef}</span>
      </div>
      <div className="og-comment-popover-text">
        {comment.text}
      </div>
      <div className="og-comment-popover-actions">
        <button type="button" className="og-btn og-btn-ghost og-btn-sm" onClick={onEdit}>
          {t('cmd.data.comment.edit')}
        </button>
        <button type="button" className="og-btn og-btn-ghost og-btn-sm og-btn-danger" onClick={onDelete}>
          {t('cmd.data.comment.delete')}
        </button>
        <button type="button" className="og-btn og-btn-ghost og-btn-sm" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
    </div>
  );
};