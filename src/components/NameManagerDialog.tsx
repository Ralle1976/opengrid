// The dialogue over the defined names: the list of them all, or the form of one that is new
// or being changed. Each face is a dialogue of its own, so that going from one to the other
// is told as such, and the keys land where the face was left.

import React from 'react';
import { keyOf } from '../engine/nameRules';
import type { DefinedNameView } from '../engine/workbookNames';
import type { NameDialog, NameDialogActions } from '../hooks/useDefinedNames';
import type { SheetMeta } from '../types/grid';
import { NameFieldsDialog } from './NameFieldsDialog';
import { NameListDialog } from './NameListDialog';

interface NameManagerDialogProps {
  view: NameDialog;
  names: DefinedNameView[];
  sheets: SheetMeta[];
  activeSheetIndex: number;
  /** What the Name Box shows for the selected cells: the address a new name stands for. */
  selectionRef: string;
  actions: NameDialogActions;
  /** The viewport of the grid, which gets the focus back when the dialogue closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

export const NameManagerDialog: React.FC<NameManagerDialogProps> = (props) => {
  const { view, names } = props;

  if (view.view === 'edit') {
    const { key, fromList } = view;
    const current = key ? names.find((name) => keyOf(name) === keyOf(key)) : undefined;
    return (
      <NameFieldsDialog
        current={current}
        fromList={fromList}
        sheets={props.sheets}
        activeSheetIndex={props.activeSheetIndex}
        selectionRef={props.selectionRef}
        actions={props.actions}
        returnFocusRef={props.returnFocusRef}
      />
    );
  }

  return (
    <NameListDialog
      names={names}
      sheets={props.sheets}
      focus={view.focus}
      actions={props.actions}
      returnFocusRef={props.returnFocusRef}
    />
  );
};
