import React, { useEffect, useRef } from 'react';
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