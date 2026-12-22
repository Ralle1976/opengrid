import React, { useEffect, useRef } from 'react';

const modalStack: symbol[] = [];

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
  );
}

export interface SuiteModalProps {
  ariaLabel: string;
  onClose: () => void;
  className?: string;
  backdropClassName?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  /** Where the focus goes when the modal closes; without it, back to the element that had it. */
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  /**
   * Lets the content answer an Escape itself, such as an editor inside the dialog that
   * closes first. Returns whether it took the key; otherwise the Escape closes the dialog.
   */
  onEscape?: () => boolean;
  children: React.ReactNode;
}

/**
 * Shared @open-suite/ui modal primitive with Escape-to-close,
 * Tab/Shift+Tab focus trapping, and focus restoration on unmount.
 */
export const SuiteModal: React.FC<SuiteModalProps> = ({
  ariaLabel,
  onClose,
  className,
  backdropClassName,
  initialFocusRef,
  returnFocusRef,
  onKeyDown,
  onEscape,
  children,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const startedInsideRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const takeEscapeRef = useRef(onEscape);
  takeEscapeRef.current = onEscape;
  const returnFocusLatestRef = useRef(returnFocusRef);
  returnFocusLatestRef.current = returnFocusRef;

  // Capture previously focused element, set initial focus, and restore on unmount
  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialogEl = dialogRef.current;
    if (initialFocusRef?.current) {
      initialFocusRef.current.focus();
    } else if (dialogEl) {
      const focusables = getFocusableElements(dialogEl);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        dialogEl.focus();
      }
    }

    return () => {
      const target = returnFocusLatestRef.current?.current ?? previousFocusRef.current;
      if (target && target.isConnected && typeof target.focus === 'function') {
        target.focus();
      }
    };
  }, [initialFocusRef]);

  // Escape-to-close & Tab/Shift+Tab focus trap
  useEffect(() => {
    const modalId = Symbol('SuiteModal');
    modalStack.push(modalId);

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== modalId) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        // The content that takes an Escape, such as an editor inside the dialog, closes first.
        if (takeEscapeRef.current?.()) return;
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const dialogEl = dialogRef.current;
        if (!dialogEl) return;

        const focusables = getFocusableElements(dialogEl);
        if (focusables.length === 0) {
          e.preventDefault();
          dialogEl.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !dialogEl.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialogEl.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown, true);
    return () => {
      const idx = modalStack.lastIndexOf(modalId);
      if (idx >= 0) modalStack.splice(idx, 1);
      window.removeEventListener('keydown', handleWindowKeyDown, true);
    };
  }, []);

  const backdropClasses = backdropClassName
    ? `og-popover-backdrop ${backdropClassName}`
    : 'og-popover-backdrop';
  const dialogClasses = className ? `og-popover ${className}` : 'og-popover';
  const markPressOrigin = (e: React.SyntheticEvent<HTMLDivElement>) => {
    startedInsideRef.current = e.target !== e.currentTarget;
  };

  return (
    <div
      className={backdropClasses}
      onPointerDown={markPressOrigin}
      onMouseDown={markPressOrigin}
      onClick={(e) => {
        const fromInside = startedInsideRef.current;
        startedInsideRef.current = false;
        if (!fromInside && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={dialogClasses}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        {children}
      </div>
    </div>
  );
};
