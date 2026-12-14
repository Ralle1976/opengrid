import React, { useRef } from 'react';

interface ToolbarSelectProps {
  ariaLabel: string;
  title?: string;
  value: string;
  onChange: (value: string) => void;
  /** The viewport of the grid, which gets the focus back after a choice made with the mouse. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

/**
 * A list of the toolbar. It needs the focus to open and takes it for a moment; after a choice
 * made with the mouse it hands the focus back to the grid, whose keys hang on it. A choice made
 * with the keys leaves the focus where the keyboard is working.
 */
export const ToolbarSelect: React.FC<ToolbarSelectProps> = ({
  ariaLabel,
  title,
  value,
  onChange,
  returnFocusRef,
  children,
}) => {
  const openedByPointer = useRef(false);

  return (
    <select
      className="og-select"
      aria-label={ariaLabel}
      title={title}
      value={value}
      onPointerDown={() => {
        openedByPointer.current = true;
      }}
      onChange={(e) => {
        onChange(e.target.value);
        if (!openedByPointer.current) return;
        openedByPointer.current = false;
        returnFocusRef.current?.focus();
      }}
    >
      {children}
    </select>
  );
};
