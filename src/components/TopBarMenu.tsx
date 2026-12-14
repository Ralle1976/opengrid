import React, { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

type FocusAfter = 'grid' | 'button' | 'none';
type Hang = 'left' | 'center' | 'right';

interface MenuContextValue {
  /** Runs a command of an item and closes the list; where the focus goes depends on how it was chosen. */
  choose: (run: () => void, keepsFocus: boolean) => void;
  /** Notes that the pointer, and not the keys, went down on an item of the list. */
  notePointer: () => void;
}

const MenuContext = createContext<MenuContextValue | null>(null);

interface TopBarMenuProps {
  /** The accessible name of the button, which also names its list. */
  name: string;
  /** What the bar writes beside the icon where it has room for labels; a list without it shows the icon only. */
  label?: string;
  /** Names the button to a pointer resting on it. */
  title: string;
  icon: React.ReactNode;
  /** The value of `data-menu` on the button, so that a browser gate finds the list. */
  menu: string;
  /** The edge of the button the list hangs from; a list that would leave the window takes the other one. */
  align: Hang;
  /** A class of the label; the bar hides labels where it has no room for them. */
  labelClassName?: string;
  /** The viewport of the grid, which gets the focus back after a choice made with the mouse. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

interface TopBarMenuItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  onSelect: () => void;
  /** True when the command takes the focus somewhere itself, as a dialog does. */
  keepsFocus?: boolean;
  /** Given for an item of a group where one of them holds: a radio item. */
  checked?: boolean;
  children: React.ReactNode;
}

/**
 * A list that hangs off a button, as the top bar has them and the head of the charts rail.
 * It opens as one overlay, closes on Escape and on a click anywhere else, and takes up no
 * room while it is closed, so the bar stays one row at every width. A list that would
 * leave the window at its lower edge hangs upward from its button where there is more room;
 * where neither side holds it whole, it takes the room of the taller one and scrolls in it.
 */
export const TopBarMenu: React.FC<TopBarMenuProps> = ({
  name,
  label,
  title,
  icon,
  menu,
  align,
  labelClassName,
  returnFocusRef,
  children,
}) => {
  const [open, setOpen] = useState(false);
  // True while the list hangs from the upper edge of its button instead of the lower one.
  const [upward, setUpward] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // True while the pointer, and not the keys, went down on an item of the open list.
  const pointerOnItem = useRef(false);
  const listId = useId();

  const close = (focus: FocusAfter) => {
    setOpen(false);
    setUpward(false);
    pointerOnItem.current = false;
    if (focus === 'grid') returnFocusRef.current?.focus();
    else if (focus === 'button') buttonRef.current?.focus();
  };

  const choose = (run: () => void, keepsFocus: boolean) => {
    run();
    // The list is gone by the time a dialog of the command looks for its focus, and nothing
    // is given to the sheet that the command keeps for itself.
    close(keepsFocus ? 'none' : pointerOnItem.current ? 'grid' : 'button');
  };

  useLayoutEffect(() => {
    if (!open) return;
    // The list is placed before anything is painted, shifted cleanly within the viewport bounds without state loops.
    const list = listRef.current;
    const button = buttonRef.current?.getBoundingClientRect();
    if (!list || !button) return;
    list.style.maxHeight = '';
    list.style.left = '';
    list.style.right = '';
    list.style.transform = '';
    const box = list.getBoundingClientRect();
    const vw = window.innerWidth;
    const margin = 8;
    if (vw > 0 && box.width > 0) {
      let targetLeft = box.left;
      if (box.right > vw - margin) targetLeft -= box.right - (vw - margin);
      if (targetLeft < margin) targetLeft = margin;
      if (Math.abs(targetLeft - box.left) > 0.5) {
        list.style.left = `${(targetLeft - button.left).toFixed(2)}px`;
        list.style.right = 'auto';
        list.style.transform = 'none';
      }
    }
    // The room on either side of the button, clear of the gap of the list and of the rim of the window.
    const under = window.innerHeight - button.bottom - 12;
    const over = button.top - 12;
    const up = upward || (box.height > under && (box.height <= over || over > under));
    if (up !== upward) setUpward(up);
    // Where neither side holds the list whole, it takes the room of the taller one and scrolls in it.
    const room = up ? over : under;
    if (box.height > room) list.style.maxHeight = `${Math.floor(room)}px`;
  }, [open, align, upward]);

  useEffect(() => {
    if (!open) return;
    // Opening the list puts the keys on its first item, however the list was opened.
    rootRef.current?.querySelector<HTMLButtonElement>('.og-menu-item')?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) close('none');
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, align]);

  const move = (event: React.KeyboardEvent, step: number) => {
    const items = [...(rootRef.current?.querySelectorAll<HTMLButtonElement>('.og-menu-item') ?? [])];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    items[(index + step + items.length) % items.length]?.focus();
  };

  return (
    <div className="og-topbar-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="og-btn og-menu-btn"
        data-menu={menu}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={name}
        title={title}
        onClick={() => {
          if (!open) setOpen(true);
          else close('grid');
        }}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {icon}
        {label && <span className={labelClassName}>{label}</span>}
        <ChevronDown size={12} className="og-menu-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={listRef}
          className={`og-menu og-menu--${align}${upward ? ' og-menu--up' : ''}`}
          id={listId}
          role="menu"
          aria-label={name}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              close('button');
            } else if (event.key === 'ArrowDown') {
              move(event, 1);
            } else if (event.key === 'ArrowUp') {
              move(event, -1);
            } else if (event.key === 'Tab') {
              close('none');
            }
          }}
        >
          <MenuContext.Provider value={{ choose, notePointer: () => (pointerOnItem.current = true) }}>
            {children}
          </MenuContext.Provider>
        </div>
      )}
    </div>
  );
};

/**
 * One command of the list. Chosen with the mouse it hands the focus to the grid, whose keys
 * hang on it; chosen with the keys the focus returns to the button of the list.
 */
export const TopBarMenuItem: React.FC<TopBarMenuItemProps> = ({
  onSelect,
  keepsFocus = false,
  checked,
  className,
  children,
  ...rest
}) => {
  const menu = useContext(MenuContext);
  const isRadio = checked !== undefined;

  return (
    <button
      {...rest}
      type="button"
      role={isRadio ? 'menuitemradio' : 'menuitem'}
      aria-checked={checked}
      className={className ? `og-menu-item ${className}` : 'og-menu-item'}
      onPointerDown={menu?.notePointer}
      onClick={() => menu?.choose(onSelect, keepsFocus)}
    >
      {isRadio && (
        <span className="og-menu-check" aria-hidden="true">
          {checked ? <Check size={13} strokeWidth={2.4} /> : null}
        </span>
      )}
      {children}
    </button>
  );
};
