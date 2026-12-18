import { useState } from 'react';
import type { CellComment } from '../types/comments';
import type { CellAddress } from '../types/grid';

export interface CommentDrawerState {
  isOpen: boolean;
  comments: (CellComment & { row: number; col: number })[];
  editingCell: CellAddress | null;
  popover: { row: number; col: number; anchor: { left: number; top: number } } | null;
}

export interface CommentDrawerActions {
  openCommentDrawer: () => void;
  closeCommentDrawer: () => void;
  openCommentEditor: (addr: CellAddress) => void;
  closeCommentEditor: () => void;
  openCommentPopover: (addr: CellAddress, anchor: { left: number; top: number }) => void;
  closeCommentPopover: () => void;
  addComment: (row: number, col: number, text: string, author?: string) => void;
  updateComment: (row: number, col: number, text: string, author?: string) => void;
  deleteComment: (row: number, col: number) => void;
}

export function useCommentDrawer(
  getComments: () => (CellComment & { row: number; col: number })[],
  addComment: (row: number, col: number, text: string, author?: string) => void,
  updateComment: (row: number, col: number, text: string, author?: string) => void,
  deleteComment: (row: number, col: number) => void
): [CommentDrawerState, CommentDrawerActions] {
  const [isOpen, setIsOpen] = useState(false);
  const [editingCell, setEditingCell] = useState<CellAddress | null>(null);
  const [popover, setPopover] = useState<{
    row: number;
    col: number;
    anchor: { left: number; top: number };
  } | null>(null);

  const state: CommentDrawerState = {
    isOpen,
    comments: isOpen ? getComments() : [],
    editingCell,
    popover,
  };

  const actions: CommentDrawerActions = {
    openCommentDrawer: () => {
      setPopover(null);
      setIsOpen(true);
    },
    closeCommentDrawer: () => setIsOpen(false),
    openCommentEditor: (addr) => {
      setPopover(null);
      setEditingCell(addr);
    },
    closeCommentEditor: () => setEditingCell(null),
    openCommentPopover: (addr, anchor) => setPopover({ row: addr.row, col: addr.col, anchor }),
    closeCommentPopover: () => setPopover(null),
    addComment,
    updateComment,
    deleteComment: (row, col) => {
      setPopover((prev) => (prev && prev.row === row && prev.col === col ? null : prev));
      deleteComment(row, col);
    },
  };

  return [state, actions];
}