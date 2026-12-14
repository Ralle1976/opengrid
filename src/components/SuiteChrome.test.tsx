import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SuiteTopBar } from './SuiteTopBar';
import { SuiteFindBar } from './SuiteFindBar';

describe('SuiteTopBar', () => {
  it('renders brand, editable document title, and right-aligned action slot', () => {
    const onTitleChange = vi.fn();

    render(
      <SuiteTopBar
        brandName="OpenGrid"
        brandIcon={<span data-testid="brand-icon">G</span>}
        title="Q4 Operating Ledger"
        titleAriaLabel="Workbook title"
        onTitleChange={onTitleChange}
      >
        <button type="button">Export .xlsx</button>
      </SuiteTopBar>
    );

    expect(screen.getByText('OpenGrid')).toBeTruthy();
    expect(screen.getByTestId('brand-icon')).toBeTruthy();

    const titleInput = screen.getByLabelText('Workbook title') as HTMLInputElement;
    expect(titleInput.value).toBe('Q4 Operating Ledger');
    fireEvent.change(titleInput, { target: { value: 'Budget 2027' } });
    expect(onTitleChange).toHaveBeenCalledWith('Budget 2027');

    expect(screen.getByRole('button', { name: 'Export .xlsx' })).toBeTruthy();
  });
});

describe('SuiteFindBar', () => {
  it('handles query changes, keyboard navigation, match badge states, and close on Escape', () => {
    const onQueryChange = vi.fn();
    const onNext = vi.fn();
    const onPrev = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <SuiteFindBar
        query=""
        replacement=""
        matchCase={false}
        showReplace={false}
        matchCount={0}
        currentMatchIndex={0}
        onQueryChange={onQueryChange}
        onReplacementChange={vi.fn()}
        onToggleMatchCase={vi.fn()}
        onToggleShowReplace={vi.fn()}
        onPrev={onPrev}
        onNext={onNext}
        onReplaceOne={vi.fn()}
        onReplaceAll={vi.fn()}
        onClose={onClose}
      />
    );

    const findInput = screen.getByLabelText('Find') as HTMLInputElement;
    expect(document.activeElement).toBe(findInput);
    expect(screen.getByText('0 / 0')).toBeTruthy();

    fireEvent.change(findInput, { target: { value: 'missing' } });
    expect(onQueryChange).toHaveBeenCalledWith('missing');

    rerender(
      <SuiteFindBar
        query="missing"
        replacement=""
        matchCase={false}
        showReplace={false}
        matchCount={0}
        currentMatchIndex={0}
        onQueryChange={onQueryChange}
        onReplacementChange={vi.fn()}
        onToggleMatchCase={vi.fn()}
        onToggleShowReplace={vi.fn()}
        onPrev={onPrev}
        onNext={onNext}
        onReplaceOne={vi.fn()}
        onReplaceAll={vi.fn()}
        onClose={onClose}
      />
    );
    expect(screen.getByText('0 matches')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Next match' }) as HTMLButtonElement).disabled).toBe(
      true
    );

    rerender(
      <SuiteFindBar
        query="Cloud"
        replacement=""
        matchCase={true}
        showReplace={false}
        matchCount={3}
        currentMatchIndex={1}
        onQueryChange={onQueryChange}
        onReplacementChange={vi.fn()}
        onToggleMatchCase={vi.fn()}
        onToggleShowReplace={vi.fn()}
        onPrev={onPrev}
        onNext={onNext}
        onReplaceOne={vi.fn()}
        onReplaceAll={vi.fn()}
        onClose={onClose}
      />
    );
    expect(screen.getByText('2 / 3')).toBeTruthy();

    fireEvent.keyDown(findInput, { key: 'Enter' });
    expect(onNext).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(findInput, { key: 'Enter', shiftKey: true });
    expect(onPrev).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(screen.getByRole('region', { name: 'Find and Replace' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('triggers replace actions and toggles match case / replace row', () => {
    const onReplacementChange = vi.fn();
    const onToggleMatchCase = vi.fn();
    const onToggleShowReplace = vi.fn();
    const onReplaceOne = vi.fn();
    const onReplaceAll = vi.fn();

    render(
      <SuiteFindBar
        query="Alpha"
        replacement="Beta"
        matchCase={true}
        showReplace={true}
        matchCount={2}
        currentMatchIndex={0}
        onQueryChange={vi.fn()}
        onReplacementChange={onReplacementChange}
        onToggleMatchCase={onToggleMatchCase}
        onToggleShowReplace={onToggleShowReplace}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onReplaceOne={onReplaceOne}
        onReplaceAll={onReplaceAll}
        onClose={vi.fn()}
      />
    );

    const matchCaseBtn = screen.getByRole('button', { name: 'Match case' });
    expect(matchCaseBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(matchCaseBtn);
    expect(onToggleMatchCase).toHaveBeenCalledTimes(1);

    const toggleReplaceBtn = screen.getByRole('button', { name: 'Toggle replace' });
    expect(toggleReplaceBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(toggleReplaceBtn);
    expect(onToggleShowReplace).toHaveBeenCalledTimes(1);

    const replaceInput = screen.getByLabelText('Replace with');
    fireEvent.change(replaceInput, { target: { value: 'Gamma' } });
    expect(onReplacementChange).toHaveBeenCalledWith('Gamma');

    fireEvent.keyDown(replaceInput, { key: 'Enter' });
    expect(onReplaceOne).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    expect(onReplaceOne).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(onReplaceAll).toHaveBeenCalledTimes(1);
  });
});
