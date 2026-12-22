import { useRef, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SuiteModal } from './SuiteModal';

function ModalHarness({ useInitialRef = false }: { useInitialRef?: boolean }) {
  const [open, setOpen] = useState(false);
  const secondBtnRef = useRef<HTMLButtonElement>(null);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open Modal
      </button>
      {open && (
        <SuiteModal
          ariaLabel="Test modal"
          onClose={() => setOpen(false)}
          initialFocusRef={useInitialRef ? secondBtnRef : undefined}
        >
          <button type="button">First</button>
          <button type="button" ref={secondBtnRef}>
            Second
          </button>
          <button type="button" onClick={() => setOpen(false)}>
            Done
          </button>
        </SuiteModal>
      )}
    </div>
  );
}

describe('SuiteModal', () => {
  it('sets dialog ARIA attributes, traps Tab/Shift+Tab focus, and restores focus on Escape', () => {
    render(<ModalHarness />);

    const trigger = screen.getByRole('button', { name: 'Open Modal' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Test modal' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');

    const first = screen.getByRole('button', { name: 'First' });
    const done = screen.getByRole('button', { name: 'Done' });
    expect(document.activeElement).toBe(first);

    // Shift+Tab on first element wraps to last
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(done);

    // Tab on last element wraps to first
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    // Escape closes modal and restores focus to trigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Test modal' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('respects initialFocusRef and closes on backdrop click only', () => {
    render(<ModalHarness useInitialRef />);

    fireEvent.click(screen.getByRole('button', { name: 'Open Modal' }));
    const second = screen.getByRole('button', { name: 'Second' });
    expect(document.activeElement).toBe(second);

    const dialog = screen.getByRole('dialog', { name: 'Test modal' });
    fireEvent.click(dialog);
    expect(screen.getByRole('dialog', { name: 'Test modal' })).toBeTruthy();

    // Clicking backdrop closes modal
    fireEvent.click(dialog.parentElement!);
    expect(screen.queryByRole('dialog', { name: 'Test modal' })).toBeNull();
  });

  it('does not close when a press starts inside the dialog and releases on the backdrop', () => {
    render(<ModalHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Open Modal' }));
    const dialog = screen.getByRole('dialog', { name: 'Test modal' });
    const backdrop = dialog.parentElement!;
    const first = screen.getByRole('button', { name: 'First' });

    fireEvent.mouseDown(first);
    fireEvent.click(backdrop);
    expect(screen.getByRole('dialog', { name: 'Test modal' })).toBeTruthy();

    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(screen.queryByRole('dialog', { name: 'Test modal' })).toBeNull();
  });

  it('lets the content take an Escape first, and closes on the next one', () => {
    render(<EditorHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Open Modal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('textbox', { name: 'Editor' })).toBeTruthy();

    // The first Escape closes the editor; the dialog stays.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'Editor' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Test modal' })).toBeTruthy();

    // The editor gone, the next Escape closes the dialog.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Test modal' })).toBeNull();
  });

  it('closes only the topmost modal on Escape when modals are nested (#8)', () => {
    render(<NestedModalHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Open Outer' }));
    expect(screen.getByRole('dialog', { name: 'Outer modal' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open Inner' }));
    expect(screen.getByRole('dialog', { name: 'Outer modal' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Inner modal' })).toBeTruthy();

    // First Escape closes only the inner modal; outer stays open.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Inner modal' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Outer modal' })).toBeTruthy();

    // Second Escape closes the outer modal.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Outer modal' })).toBeNull();
  });
});

function NestedModalHarness() {
  const [outerOpen, setOuterOpen] = useState(false);
  const [innerOpen, setInnerOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOuterOpen(true)}>
        Open Outer
      </button>
      {outerOpen && (
        <SuiteModal ariaLabel="Outer modal" onClose={() => setOuterOpen(false)}>
          <button type="button" onClick={() => setInnerOpen(true)}>
            Open Inner
          </button>
          {innerOpen && (
            <SuiteModal
              ariaLabel="Inner modal"
              onClose={() => setInnerOpen(false)}
              returnFocusRef={{ current: null }}
            >
              <button type="button" onClick={() => setInnerOpen(false)}>
                Close Inner
              </button>
            </SuiteModal>
          )}
        </SuiteModal>
      )}
    </div>
  );
}

/** A modal with an editor inside that takes the Escape while it is open. */
function EditorHarness() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open Modal
      </button>
      {open && (
        <SuiteModal
          ariaLabel="Test modal"
          onClose={() => setOpen(false)}
          onEscape={() => {
            if (!editing) return false;
            setEditing(false);
            return true;
          }}
        >
          <button type="button" onClick={() => setEditing(true)}>
            Edit
          </button>
          {editing ? <textarea aria-label="Editor" /> : null}
        </SuiteModal>
      )}
    </div>
  );
}
