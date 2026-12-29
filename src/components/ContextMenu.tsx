import React, { useEffect, useLayoutEffect, useRef } from 'react';

export interface ContextMenuEntry {
  id: string;
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
  /** A line between two entries. */
  separator?: boolean;
}

interface ContextMenuProps {
  /** Where the menu opens, in the window. */
  anchor: { left: number; top: number };
  entries: ContextMenuEntry[];
  ariaLabel: string;
  onClose: () => void;
}

/**
 * The menu that opens on a right click. It hangs at the place the click happened,
 * stays inside the window and closes on a click outside, on `Escape` and when the
 * window changes its size. The keyboard walks the entries with the arrows and the home
 * and end keys. A command of the menu hands the focus back to the element that had it
 * when the menu opened.
 */
export const ContextMenu: React.FC<ContextMenuProps> = ({
  anchor,
  entries,
  ariaLabel,
  onClose,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  // The element that held the focus when the menu opened. A command of the menu takes
  // the focus onto a button that leaves the document with the menu, and the keyboard
  // would fall to the body — every shortcut of the grid dead until the next click.
  // Read while the menu renders, before the layout below moves the focus onto the menu.
  const focusBefore = useRef<HTMLElement | null>(
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null
  );

  /** Closes the menu and hands the focus back, unless the command took it somewhere itself. */
  const close = () => {
    onClose();
    const active = document.activeElement;
    const lost = !active || active === document.body || rootRef.current?.contains(active);
    const before = focusBefore.current;
    if (lost && before && document.contains(before)) before.focus();
  };

  useEffect(() => {
    const onOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onClose();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onResize = () => onClose();
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEscape);
      window.removeEventListener('resize', onResize);
    };
  }, [onClose]);

  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const { offsetWidth: width, offsetHeight: height } = node;
    node.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8))}px`;
    // A menu that would reach past the bottom of the window opens above the click.
    const over = anchor.top + height > window.innerHeight;
    node.style.top = `${over ? Math.max(8, anchor.top - height) : anchor.top}px`;
    // The menu takes the focus when it opens, so the keys reach it and not the grid under it.
    node.querySelector<HTMLButtonElement>('.og-context-item:not(:disabled)')?.focus({ preventScroll: true });
  }, [anchor]);

  const walk = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = [...(rootRef.current?.querySelectorAll<HTMLButtonElement>('.og-context-item:not(:disabled)') ?? [])];
    if (items.length === 0) return;
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === 'ArrowDown' ? (at + 1) % items.length
      : event.key === 'ArrowUp' ? (at - 1 + items.length) % items.length
      : event.key === 'Home' ? 0
      : event.key === 'End' ? items.length - 1
      : -1;
    if (next === -1) return;
    event.preventDefault();
    items[next].focus();
  };

  return (
    <div
      ref={rootRef}
      className="og-context-menu"
      role="menu"
      aria-label={ariaLabel}
      style={{ left: anchor.left, top: anchor.top }}
      onKeyDown={walk}
    >
      {entries.map((entry) =>
        entry.separator ? (
          <div key={entry.id} className="og-context-separator" role="separator" />
        ) : (
          <button
            key={entry.id}
            type="button"
            role="menuitem"
            className="og-context-item"
            disabled={entry.disabled}
            onClick={() => {
              entry.onSelect?.();
              close();
            }}
          >
            {entry.label}
          </button>
        )
      )}
    </div>
  );
};
