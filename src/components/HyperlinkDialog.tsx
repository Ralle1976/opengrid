import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { SuiteModal } from './SuiteModal';
import type { CellHyperlink } from '../types/grid';
import { parseHyperlink } from '../engine/hyperlinks';
import { FORBIDDEN_SHEET_CHARACTERS } from '../engine/sheetNames';

interface HyperlinkDialogProps {
  /** The current hyperlink on the cell, if any. */
  currentLink: CellHyperlink | undefined;
  /** Available sheet names for internal workbook jumps. */
  sheetNames?: string[];
  /** Called when a hyperlink is added or updated. */
  onSave: (link: CellHyperlink) => void;
  /** Called when a hyperlink is removed. */
  onRemove: () => void;
  /** Called when the dialog is closed. */
  onClose: () => void;
  /** A ref to the element that should receive focus when the dialog closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const LINK_TYPES = [
  { value: 'url', label: 'hyperlink.type.url' },
  { value: 'mailto', label: 'hyperlink.type.mailto' },
  { value: 'cell', label: 'hyperlink.type.cell' },
] as const;

export const HyperlinkDialog: React.FC<HyperlinkDialogProps> = ({
  currentLink,
  sheetNames = [],
  onSave,
  onRemove,
  onClose,
  returnFocusRef,
  t,
}) => {
  // The kind of the link is read before the first frame, so the field of that kind is the one
  // that mounts and takes the focus; focusing a field that unmounts in the same frame dropped the focus.
  const [linkType, setLinkType] = useState<'url' | 'mailto' | 'cell'>(() =>
    currentLink ? parseLink(currentLink.target).type : 'url'
  );
  const [url, setUrl] = useState(() => (currentLink && linkType === 'url' ? parseLink(currentLink.target).value : ''));
  const [mailto, setMailto] = useState(() => (currentLink && linkType === 'mailto' ? parseLink(currentLink.target).value : ''));
  const [cellRef, setCellRef] = useState(() => (currentLink && linkType === 'cell' ? parseLink(currentLink.target).value : ''));
  const [tooltip, setTooltip] = useState(currentLink?.tooltip ?? '');
  const [error, setError] = useState<string | null>(null);
  // The field of the kind that is shown; only one of the three is mounted at a time.
  const activeFieldRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    activeFieldRef.current?.focus();
  }, [linkType]);

  function parseLink(target: string): { type: 'url' | 'mailto' | 'cell'; value: string } {
    if (target.startsWith('mailto:')) {
      return { type: 'mailto', value: target.slice(7) };
    }
    if (target.startsWith('#')) {
      return { type: 'cell', value: target.slice(1) };
    }
    return { type: 'url', value: target };
  }

  function buildLink(): string | null {
    switch (linkType) {
      case 'url': {
        const v = url.trim();
        const parsed = parseHyperlink(v);
        if (!v || !parsed.ok || parsed.target.kind !== 'url' || !/^https?:\/\//i.test(v)) {
          setError(t('hyperlink.error.invalidUrl'));
          return null;
        }
        return parsed.stored;
      }
      case 'mailto': {
        const v = mailto.trim();
        const raw = v.startsWith('mailto:') ? v : `mailto:${v}`;
        const parsed = parseHyperlink(raw);
        if (!v || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.replace(/^mailto:/i, '')) || !parsed.ok) {
          setError(t('hyperlink.error.invalidEmail'));
          return null;
        }
        return parsed.stored;
      }
      case 'cell': {
        const v = cellRef.trim().replace(/^#/, '');
        const parsed = parseHyperlink(`#${v}`);
        // A jump names a sheet: text that holds a character no sheet name holds is no jump, whatever
        // the user chose, so `javascript:alert(1)!A1` is refused here as it is everywhere else.
        if (!v || !parsed.ok || parsed.target.kind !== 'cell' || FORBIDDEN_SHEET_CHARACTERS.test(parsed.target.sheet)) {
          setError(t('hyperlink.error.invalidCell'));
          return null;
        }
        return parsed.stored;
      }
    }
  }

  const handleSave = () => {
    setError(null);
    const target = buildLink();
    if (!target) return;
    onSave({ target, tooltip: tooltip.trim() || undefined });
    onClose();
  };

  const handleRemove = () => {
    onRemove();
    onClose();
  };

  const isEditing = !!currentLink;
  const title = isEditing ? t('hyperlink.editTitle') : t('hyperlink.insertTitle');

  return (
    <SuiteModal
      ariaLabel={title}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-modal-shell og-hyperlink-dialog"
    >
      <div className="og-modal-head">
        <h2>{title}</h2>
        <button
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('common.close')}
        >
          <X size={15} />
        </button>
      </div>
      <div className="og-modal-body og-hyperlink-dialog-content">
        <div className="og-hyperlink-type-selector">
          {LINK_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              className={`og-btn og-hyperlink-type-btn ${linkType === type.value ? 'og-btn-active' : ''}`}
              onClick={() => { setLinkType(type.value as 'url' | 'mailto' | 'cell'); setError(null); }}
            >
              {t(type.label)}
            </button>
          ))}
        </div>

        {error && <div className="og-hyperlink-error" role="alert">{error}</div>}

        {linkType === 'url' && (
          <div className="og-hyperlink-field">
            <label htmlFor="hyperlink-url">{t('hyperlink.url')}</label>
            <input
              ref={activeFieldRef}
              id="hyperlink-url"
              type="url"
              value={url}
              onChange={(e) => { setUrl(e.target.value); setError(null); }}
              placeholder="https://example.com"
              className="og-hyperlink-input"
              autoComplete="url"
            />
          </div>
        )}

        {linkType === 'mailto' && (
          <div className="og-hyperlink-field">
            <label htmlFor="hyperlink-mailto">{t('hyperlink.email')}</label>
            <input
              ref={activeFieldRef}
              id="hyperlink-mailto"
              type="email"
              value={mailto}
              onChange={(e) => { setMailto(e.target.value); setError(null); }}
              placeholder="user@example.com"
              className="og-hyperlink-input"
              autoComplete="email"
            />
          </div>
        )}

        {linkType === 'cell' && (
          <div className="og-hyperlink-field">
            <label htmlFor="hyperlink-cell">{t('hyperlink.cellRef')}</label>
            <input
              ref={activeFieldRef}
              id="hyperlink-cell"
              type="text"
              value={cellRef}
              list="og-hyperlink-sheets"
              onChange={(e) => { setCellRef(e.target.value); setError(null); }}
              placeholder={sheetNames[0] ? `${sheetNames[0]}!A1` : 'Sheet1!A1'}
              className="og-hyperlink-input"
            />
            {sheetNames.length > 0 && (
              <datalist id="og-hyperlink-sheets">
                {sheetNames.map((name) => {
                  const quoted = /^[A-Za-z0-9_]+$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
                  return <option key={name} value={`${quoted}!A1`} />;
                })}
              </datalist>
            )}
            <p className="og-hyperlink-hint">{t('hyperlink.cellHint')}</p>
          </div>
        )}

        <div className="og-hyperlink-field">
          <label htmlFor="hyperlink-tooltip">{t('hyperlink.tooltip')}</label>
          <input
            id="hyperlink-tooltip"
            type="text"
            value={tooltip}
            onChange={(e) => setTooltip(e.target.value)}
            placeholder={t('hyperlink.tooltipPlaceholder')}
            className="og-hyperlink-input"
          />
        </div>
      </div>
      <div className="og-modal-foot">
        <div>
          {isEditing && (
            <button type="button" className="og-btn og-btn-danger" onClick={handleRemove}>
              {t('hyperlink.remove')}
            </button>
          )}
        </div>
        <div className="og-modal-foot-actions">
          <button type="button" className="og-btn" onClick={onClose}>
            {t('validation.cancel')}
          </button>
          <button type="button" className="og-btn og-btn-primary" onClick={handleSave}>
            {isEditing ? t('validation.save') : t('hyperlink.insert')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};