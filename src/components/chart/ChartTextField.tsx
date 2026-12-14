// A text field of a chart that hands on what was typed once the field is left, so that the
// undo history holds one step per change and not one per letter.

import React, { useState } from 'react';

interface ChartTextFieldProps {
  label: string;
  value: string;
  /** The longest text the chart keeps of this kind. */
  maxLength: number;
  /** Whether the field may end up empty; one that may not shows its old text again where it would. */
  clearable: boolean;
  onCommit: (text: string) => void;
}

export const ChartTextField: React.FC<ChartTextFieldProps> = ({ label, value, maxLength, clearable, onCommit }) => {
  const [draft, setDraft] = useState(value);
  // What the draft was written from: a text that changed from elsewhere, by an undo, is what the field shows.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setDraft(value);
  }

  /** Takes the text of the field as the chart's where it differs from it. */
  const settle = (field: HTMLInputElement) => {
    const text = field.value.trim() || (clearable ? '' : value);
    setDraft(text);
    if (text !== value) onCommit(text);
  };

  return (
    <label className="og-cond-field">
      <span>{label}</span>
      <input
        type="text"
        className="og-input"
        value={draft}
        maxLength={maxLength}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => settle(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            // The field is left the way a tab leaves it, which is what hands the text on.
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            // The field is put back before it is left, so that leaving it hands nothing on.
            event.currentTarget.value = value;
            setDraft(value);
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
};
