import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { CellAddress } from '../types/grid';

interface ValidationDropdownListProps {
  cell: CellAddress;
  items: string[];
  anchor: { left: number; top: number; minWidth: number; above?: number };
  onPick: (value: string) => void;
  onClose: () => void;
}

/** In-cell validation list dropdown rendered over the active cell (Alt+Down or cell button). */
export const ValidationDropdownList: React.FC<ValidationDropdownListProps> = ({
  cell,
  items,
  anchor,
  onPick,
  onClose,
}) => {
  const { t } = useI18n();
  const listRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  // A list that would reach past the bottom of the window opens above its cell (`above` is the
  // cell's top edge), and whatever its size it stays inside the window and scrolls.
  useLayoutEffect(() => {
    const node = listRef.current;
    if (!node) return;
    node.style.maxHeight = `${Math.max(48, window.innerHeight - 16)}px`;
    const { offsetWidth: width, offsetHeight: height } = node;
    node.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8))}px`;
    const wanted = anchor.top + height > window.innerHeight - 8 && anchor.above !== undefined
      ? anchor.above - height - 2
      : anchor.top;
    node.style.top = `${Math.max(8, Math.min(wanted, window.innerHeight - height - 8))}px`;
  }, [anchor]);

  useEffect(() => {
    setActiveIndex(0);
    listRef.current?.focus({ preventScroll: true });
  }, [cell.row, cell.col, items.length]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (!listRef.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPick(items[activeIndex] ?? items[0]);
    }
  };

  return (
    <div
      ref={listRef}
      role="listbox"
      tabIndex={-1}
      aria-label={t('validation.dropdownAria')}
      className="og-validation-dropdown"
      style={{ left: anchor.left, top: anchor.top, minWidth: Math.max(120, anchor.minWidth) }}
      onKeyDown={handleKeyDown}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {items.length === 0 ? (
        <div className="og-validation-dropdown-empty">{t('validation.list.empty')}</div>
      ) : (
        items.map((item, idx) => (
          <button
            key={`${idx}:${item}`}
            type="button"
            role="option"
            aria-selected={idx === activeIndex}
            className={`og-validation-dropdown-item ${idx === activeIndex ? 'is-active' : ''}`}
            onMouseEnter={() => setActiveIndex(idx)}
            onClick={() => onPick(item)}
          >
            {item}
          </button>
        ))
      )}
    </div>
  );
};
