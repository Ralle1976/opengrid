import React from 'react';

interface SwatchPickerProps {
  /** The name of the group, which the screen reader announces with every swatch. */
  label: string;
  colors: string[];
  /** The chosen colour as hex without '#', or '' for none. */
  value: string;
  noneLabel: string;
  onChange: (color: string) => void;
}

/**
 * One row of colour swatches with a "none" swatch in front, for choosing exactly one
 * colour. The arrow keys walk through the swatches the way a group of radio buttons does.
 */
export const SwatchPicker: React.FC<SwatchPickerProps> = ({
  label,
  colors,
  value,
  noneLabel,
  onChange,
}) => {
  const rowRef = React.useRef<HTMLDivElement>(null);
  const options = ['', ...colors];
  const chosen = options.includes(value) ? value : '';

  // After a step the chosen swatch is the one that holds the focus.
  React.useEffect(() => {
    const row = rowRef.current;
    if (row?.contains(document.activeElement)) {
      row.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    }
  }, [value]);

  const onStep = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (step === 0) return;
    e.preventDefault();
    onChange(options[(options.indexOf(chosen) + step + options.length) % options.length]);
  };

  return (
    <div className="og-cond-field og-cond-swatches">
      <span>{label}</span>
      <div
        ref={rowRef}
        className="og-swatch-row"
        role="radiogroup"
        aria-label={label}
        onKeyDown={onStep}
      >
        {options.map((color) => (
          <button
            key={color || 'none'}
            type="button"
            role="radio"
            aria-checked={chosen === color}
            aria-label={color ? `#${color}` : noneLabel}
            title={color ? `#${color}` : noneLabel}
            tabIndex={chosen === color ? 0 : -1}
            className={`og-swatch${color ? '' : ' is-empty'}${chosen === color ? ' is-on' : ''}`}
            style={color ? { background: `#${color}` } : undefined}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
    </div>
  );
};
