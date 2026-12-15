import React, { useState, useEffect } from 'react';
import { SuiteModal } from './SuiteModal';
import type { CellHyperlink } from '../types/grid';

interface HyperlinkDialogProps {
  /** The current hyperlink on the cell, if any. */
  currentLink: CellHyperlink | undefined;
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
  onSave,
  onRemove,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [linkType, setLinkType] = useState<'url' | 'mailto' | 'cell'>('url');
  const [url, setUrl] = useState('');
  const [mailto, setMailto] = useState('');
  const [cellRef, setCellRef] = useState('');
  const [tooltip, setTooltip] = useState('');
  const [error, setError] = useState<string | null>(null);
  const urlInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (currentLink) {
      const parsed = parseLink(currentLink.target);
      setLinkType(parsed.type);
      if (parsed.type === 'url') setUrl(parsed.value);
      else if (parsed.type === 'mailto') setMailto(parsed.value);
      else if (parsed.type === 'cell') setCellRef(parsed.value);
      setTooltip(currentLink.tooltip ?? '');
    }
    if (urlInputRef.current) {
      urlInputRef.current.focus();
    }
  }, [currentLink]);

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
        if (!v) return null;
        if (!/^https?:\/\//i.test(v)) {
          setError(t('hyperlink.error.invalidUrl'));
          return null;
        }
        return v;
      }
      case 'mailto': {
        const v = mailto.trim();
        if (!v) return null;
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) {
          setError(t('hyperlink.error.invalidEmail'));
          return null;
        }
        return `mailto:${v}`;
      }
      case 'cell': {
        const v = cellRef.trim();
        if (!v) return null;
        // Validate cell reference format
        if (!/^['\w\s]+!\$?[A-Z]+\$?\d+$/i.test(v.replace(/''/g, "'"))) {
          setError(t('hyperlink.error.invalidCell'));
          return null;
        }
        return `#${v}`;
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

  return (
    <SuiteModal
      ariaLabel={isEditing ? t('hyperlink.editTitle') : t('hyperlink.insertTitle')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-hyperlink-dialog"
    >
      <div className="og-hyperlink-dialog-content">
        <div className="og-hyperlink-type-selector">
          {LINK_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              className={`og-hyperlink-type-btn ${linkType === type.value ? 'is-active' : ''}`}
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
              ref={urlInputRef}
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
              id="hyperlink-cell"
              type="text"
              value={cellRef}
              onChange={(e) => { setCellRef(e.target.value); setError(null); }}
              placeholder="Sheet1!A1"
              className="og-hyperlink-input"
            />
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

        <div className="og-hyperlink-actions">
          {isEditing && (
            <button type="button" className="og-btn og-btn-ghost og-btn-danger" onClick={handleRemove}>
              {t('hyperlink.remove')}
            </button>
          )}
          <button type="button" className="og-btn og-btn-secondary" onClick={onClose}>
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