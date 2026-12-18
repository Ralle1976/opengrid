import React, { useState } from 'react';
import { X } from 'lucide-react';
import { SuiteModal } from './SuiteModal';
import type { CellComment } from '../types/comments';
import type { CellAddress } from '../types/grid';
import { colIndexToLabel } from '../engine/address';

interface CommentsDrawerProps {
  /** All comments on the current sheet. */
  comments: (CellComment & { row: number; col: number })[];
  /** The name of the active sheet. */
  sheetName: string;
  /** Currently selected cell for adding a new comment when empty. */
  activeCell?: CellAddress;
  /** Called to jump to a commented cell. */
  onJumpToCell?: (row: number, col: number) => void;
  /** Called to open the comment editor on a cell. */
  onAddNew?: (cell: CellAddress) => void;
  /** Called when a comment is updated. */
  onUpdate: (row: number, col: number, text: string, author?: string) => void;
  /** Called when a comment is deleted. */
  onDelete: (row: number, col: number) => void;
  /** Called when the drawer is closed. */
  onClose: () => void;
  /** A ref to the element that should receive focus when the drawer closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const CommentsDrawer: React.FC<CommentsDrawerProps> = ({
  comments,
  sheetName,
  activeCell = { row: 0, col: 0 },
  onJumpToCell,
  onAddNew,
  onUpdate,
  onDelete,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [editingComment, setEditingComment] = useState<{ row: number; col: number } | null>(null);
  const [newCommentText, setNewCommentText] = useState('');
  const [newCommentAuthor, setNewCommentAuthor] = useState('');

  const handleSaveComment = (row: number, col: number, text: string, author: string | undefined) => {
    if (!text.trim()) {
      onDelete(row, col);
    } else {
      onUpdate(row, col, text.trim(), author);
    }
    setEditingComment(null);
  };

  const handleCancelEdit = () => {
    setEditingComment(null);
  };

  const handleDeleteComment = (row: number, col: number) => {
    onDelete(row, col);
    if (editingComment?.row === row && editingComment?.col === col) {
      setEditingComment(null);
    }
  };

  const formatRef = (row: number, col: number) => `${colIndexToLabel(col)}${row + 1}`;
  const title = `${t('comment.drawer.title')} — ${sheetName}`;

  return (
    <SuiteModal
      ariaLabel={title}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-modal-shell og-comments-drawer"
    >
      <div className="og-modal-head">
        <h2>{title}</h2>
        <button
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('common.close')}
        >
          <X size={15} />
        </button>
      </div>
      <div className="og-modal-body og-comments-drawer-content">
        {comments.length === 0 ? (
          <div className="og-comments-empty">
            <p>{t('comment.drawer.empty')}</p>
            <button
              type="button"
              className="og-btn og-btn-primary"
              onClick={() => {
                onClose();
                onAddNew?.(activeCell);
              }}
            >
              {t('comment.drawer.addNew')}
            </button>
          </div>
        ) : (
          <ul className="og-comments-list">
            {comments.map((comment) => (
              <li key={`${comment.row}:${comment.col}`} className="og-comment-item">
                {editingComment?.row === comment.row && editingComment?.col === comment.col ? (
                  <div className="og-comment-edit">
                    <textarea
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      className="og-comment-edit-textarea"
                      autoFocus
                      rows={3}
                    />
                    <input
                      type="text"
                      value={newCommentAuthor}
                      onChange={(e) => setNewCommentAuthor(e.target.value)}
                      placeholder={t('comment.author')}
                      className="og-comment-edit-author"
                    />
                    <div className="og-comment-edit-actions">
                      <button
                        type="button"
                        className="og-btn og-btn-primary"
                        onClick={() => handleSaveComment(comment.row, comment.col, newCommentText, newCommentAuthor || undefined)}
                      >
                        {t('validation.save')}
                      </button>
                      <button type="button" className="og-btn" onClick={handleCancelEdit}>
                        {t('validation.cancel')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="og-comment-header">
                      <span className="og-comment-ref">{formatRef(comment.row, comment.col)}</span>
                      <span className="og-comment-author">{comment.author ?? t('comment.author')}</span>
                    </div>
                    <div className="og-comment-text">{comment.text}</div>
                    <div className="og-comment-actions">
                      {onJumpToCell && (
                        <button
                          type="button"
                          className="og-btn"
                          onClick={() => {
                            onJumpToCell(comment.row, comment.col);
                            onClose();
                          }}
                        >
                          {t('comment.drawer.jump')}
                        </button>
                      )}
                      <button
                        type="button"
                        className="og-btn"
                        onClick={() => {
                          setEditingComment({ row: comment.row, col: comment.col });
                          setNewCommentText(comment.text);
                          setNewCommentAuthor(comment.author ?? '');
                        }}
                      >
                        {t('cmd.data.comment.edit')}
                      </button>
                      <button
                        type="button"
                        className="og-btn og-btn-danger"
                        onClick={() => handleDeleteComment(comment.row, comment.col)}
                      >
                        {t('cmd.data.comment.delete')}
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="og-modal-foot">
        <button
          type="button"
          className="og-btn"
          onClick={() => {
            onClose();
            onAddNew?.(activeCell);
          }}
        >
          {t('comment.drawer.addNew')}
        </button>
        <button type="button" className="og-btn" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
    </SuiteModal>
  );
};