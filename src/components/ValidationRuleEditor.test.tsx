import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nContext';
import { useI18n } from '../i18n/I18nContext';
import { ValidationRuleEditor } from './ValidationRuleEditor';

const Editor: React.FC<{ type: 'list' | 'whole' }> = ({ type }) => {
  const { t } = useI18n();
  return (
    <ValidationRuleEditor
      rule={{ type, formula1: type === 'list' ? 'Red,Green' : '1', operator: 'between', formula2: '10', minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 }}
      isEditing
      onEdit={vi.fn()}
      onSave={vi.fn()}
      onCancel={vi.fn()}
      onRemove={vi.fn()}
      t={t}
    />
  );
};

describe('the editor of a validation rule', () => {
  it('names every one of its controls once: a label for the first of a subject, a name for the rest', () => {
    render(
      <I18nProvider>
        <Editor type="whole" />
      </I18nProvider>
    );
    expect(screen.getByLabelText('Input Message').id).toBe('og-validation-prompt-title');
    expect(screen.getByLabelText('Shown when cell is selected').getAttribute('aria-label')).not.toBeNull();
    expect(screen.getByLabelText('Error Alert').tagName).toBe('SELECT');
    expect(screen.getByLabelText('Shown when value is rejected').id).not.toBe('og-validation-error-style');
  });

  it('keeps the picker button out of the label of the source field', () => {
    render(
      <I18nProvider>
        <Editor type="list" />
      </I18nProvider>
    );
    const source = screen.getByLabelText('Source');
    expect(source.tagName).toBe('INPUT');
    expect(source.closest('label')).toBeNull();
    expect(screen.getByRole('button', { name: 'Pick Range' }).closest('label')).toBeNull();
  });
});
