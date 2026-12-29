import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nContext';
import { HyperlinkDialog } from './HyperlinkDialog';

const renderDialog = (currentLink?: { target: string; tooltip?: string }) => {
  render(
    <I18nProvider>
      <HyperlinkDialog
        currentLink={currentLink}
        sheetNames={['Sheet1']}
        onSave={vi.fn()}
        onRemove={vi.fn()}
        onClose={vi.fn()}
        returnFocusRef={{ current: null }}
        t={(key, vars) =>
          ({
            'hyperlink.editTitle': 'Edit Hyperlink',
            'hyperlink.insertTitle': 'Insert Hyperlink',
            'hyperlink.email': 'Email Address',
            'common.close': 'Close',
          })[key] ?? (key + (vars ? ` ${vars.ref ?? ''}` : ''))
        }
      />
    </I18nProvider>
  );
};

describe('the hyperlink dialog', () => {
  it('puts the focus on the field of the kind the link has, also when that is not the address', () => {
    renderDialog({ target: 'mailto:user@example.com' });
    expect(screen.getByRole('textbox', { name: 'Email Address' })).toBe(document.activeElement);
  });

  it('starts on the address field for a link that is none yet', () => {
    renderDialog();
    expect(document.getElementById('hyperlink-url')).toBe(document.activeElement);
  });
});
