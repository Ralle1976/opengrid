import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { colIndexToLabel } from '../engine/address';
import type { CellAddress } from '../types/grid';
import type { CellComment } from '../types/comments';
import { SuiteModal } from './SuiteModal';

interface CommentEditDialogProps {
  cell: CellAddress;
  current?: CellComment;
  onSave: (text: string, author?: string) => void;
  onDelete: () => void;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const CommentEditDialog: React.FC<CommentEditDialogProps> = ({
  cell,
  current,
  onSave,
  onDelete,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [text, setText] = useState(current?.text ?? '');
  const [author, setAuthor] = useState(current?.author ?? '');
  const textRef = useRef<HTMLTextAreaElement>(null);
  const refLabel = `${colIndexToLabel(cell.col)}${cell.row + 1}`;
  const title = t(current ? 'comment.editor.titleEdit' : 'comment.editor.titleAdd', { ref: refLabel });

  useEffect(() => {
    textRef.current?.focus();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(text, author || undefined);
    onClose();
  };

  return (
    <SuiteModal
      ariaLabel={title}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      initialFocusRef={textRef}
      className="og-modal-shell og-comment-dialog"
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
      <form onSubmit={handleSubmit}>
        <div className="og-modal-body og-data-tools-content">
          <div className="og-data-tools-field">
            <label htmlFor="og-comment-text">{t('comment.editor.label')}</label>
            <textarea
              ref={textRef}
              id="og-comment-text"
              className="og-comment-edit-textarea"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('comment.editor.placeholder')}
              rows={4}
            />
          </div>
          <div className="og-data-tools-field">
            <label htmlFor="og-comment-author">{t('comment.author')}</label>
            <input
              id="og-comment-author"
              type="text"
              className="og-data-tools-input"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder={t('comment.author')}
            />
          </div>
        </div>
        <div className="og-modal-foot">
          <div>
            {current && (
              <button
                type="button"
                className="og-btn og-btn-danger"
                onClick={() => {
                  onDelete();
                  onClose();
                }}
              >
                {t('cmd.data.comment.delete')}
              </button>
            )}
          </div>
          <div className="og-modal-foot-actions">
            <button type="button" className="og-btn" onClick={onClose}>
              {t('validation.cancel')}
            </button>
            <button type="submit" className="og-btn og-btn-primary">
              {t('validation.save')}
            </button>
          </div>
        </div>
      </form>
    </SuiteModal>
  );
};
