import React from 'react';
import { Grid2x2, Square, SquareDashed } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { BorderMode } from '../engine/borders';

interface BorderButtonsProps {
  onSetBorders: (mode: BorderMode) => void;
}

/** The toolbar's border trio: every cell, the box around the selection, or none. */
export const BorderButtons: React.FC<BorderButtonsProps> = ({ onSetBorders }) => {
  const { t } = useI18n();
  const buttons: Array<{ mode: BorderMode; label: string; title: string; Icon: typeof Grid2x2 }> = [
    { mode: 'all', label: t('toolbar.bordersAll'), title: t('toolbar.bordersAllTitle'), Icon: Grid2x2 },
    { mode: 'outer', label: t('toolbar.bordersOuter'), title: t('toolbar.bordersOuterTitle'), Icon: Square },
    { mode: 'none', label: t('toolbar.bordersNone'), title: t('toolbar.bordersNoneTitle'), Icon: SquareDashed },
  ];
  return (
    <div className="og-toolbar-group">
      {buttons.map(({ mode, label, title, Icon }) => (
        <button
          key={mode}
          type="button"
          className="og-btn og-btn-icon"
          onClick={() => onSetBorders(mode)}
          title={title}
          aria-label={label}
        >
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
};
