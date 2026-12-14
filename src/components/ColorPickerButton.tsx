import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface ColorPickerButtonProps {
  /** The toolbar icon the button carries beside its colour dot. */
  icon: React.ReactNode;
  /** The translation key naming the control, for the title and the accessible label. */
  labelKey: Parameters<ReturnType<typeof useI18n>['t']>[0];
  resetLabelKey: Parameters<ReturnType<typeof useI18n>['t']>[0];
  /** The colour the active cell carries, shown in the dot; nothing means no colour is set. */
  current: string | undefined;
  colors: string[];
  onPick: (color: string | null) => void;
}

/**
 * A toolbar colour picker: the button holds the current colour, the palette under it picks a
 * swatch or clears the colour back to the sheet's default.
 */
export const ColorPickerButton: React.FC<ColorPickerButtonProps> = ({
  icon,
  labelKey,
  resetLabelKey,
  current,
  colors,
  onPick,
}) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [fixedPos, setFixedPos] = useState<{ top: number; left: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      setFixedPos(null);
      return;
    }
    const update = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        setFixedPos(null);
        return;
      }
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
      const popWidth = vw <= 640 ? 180 : 152;
      setFixedPos({
        top: rect.bottom + 6,
        left: Math.max(8, Math.min(rect.left, vw - popWidth - 8)),
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  const pick = (color: string | null) => {
    onPick(color);
    setOpen(false);
  };

  return (
    <div className="og-color-btn" ref={rootRef}>
      <button
        type="button"
        className={`og-btn og-btn-icon ${current ? 'og-btn-active' : ''}`}
        onClick={() => setOpen((was) => !was)}
        title={t(labelKey)}
        aria-label={t(labelKey)}
        aria-haspopup="true"
        aria-expanded={open}
      >
        {icon}
        <span className={`og-color-dot ${current ? '' : 'is-empty'}`} style={current ? { background: `#${current}` } : undefined} />
      </button>
      {open ? (
        <div
          className="og-color-pop"
          role="menu"
          aria-label={t(labelKey)}
          style={fixedPos ? { position: 'fixed', top: fixedPos.top, left: fixedPos.left, zIndex: 90 } : undefined}
        >
          {colors.map((color) => (
            <button
              key={color}
              type="button"
              role="menuitemradio"
              aria-checked={current === color}
              className="og-swatch"
              style={{ background: `#${color}` }}
              title={`#${color}`}
              onClick={() => pick(color)}
            />
          ))}
          <button
            type="button"
            role="menuitemradio"
            aria-checked={!current}
            className="og-swatch is-empty"
            title={t(resetLabelKey)}
            aria-label={t(resetLabelKey)}
            onClick={() => pick(null)}
          />
        </div>
      ) : null}
    </div>
  );
};
