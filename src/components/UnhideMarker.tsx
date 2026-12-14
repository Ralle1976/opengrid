import React from 'react';

interface UnhideMarkerProps {
  /** What the marker brings back, in the language of the interface. */
  label: string;
  /** Whether the hidden run lies in front of the head instead of behind it. */
  leading?: boolean;
  onClick: () => void;
}

/**
 * The marker on a row or column head that shows a run of hidden rows or columns again.
 * It sits on the edge the run begins behind, so it names the run it brings back; a run
 * that starts at the first row or column has no head in front of it and hangs its
 * marker on the head behind it instead.
 */
export const UnhideMarker: React.FC<UnhideMarkerProps> = ({ label, leading, onClick }) => (
  <button
    type="button"
    className={`og-unhide-marker${leading ? ' is-leading' : ''}`}
    title={label}
    aria-label={label}
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
  />
);
