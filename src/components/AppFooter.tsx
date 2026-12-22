// The one quiet line under the sheet tabs: what runs where, plus the legal
// links a deployment opts into through its build environment.

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

export const AppFooter: React.FC = () => {
  const { t } = useI18n();
  const links = [
    { href: 'https://github.com/Ralle1976/opengrid', label: t('footer.github') },
    { href: import.meta.env.VITE_LEGAL_IMPRINT_URL, label: t('footer.imprint') },
    { href: import.meta.env.VITE_LEGAL_PRIVACY_URL, label: t('footer.privacy') },
    { href: import.meta.env.VITE_HUB_URL, label: t('footer.hub') },
  ].filter((link): link is { href: string; label: string } => Boolean(link.href));

  return (
    <footer className="og-app-footer" data-test="app-footer">
      <span className="og-app-footer-privacy">
        <ShieldCheck size={12} aria-hidden="true" />
        <span>{t('footer.offline')}</span>
      </span>
      {links.length > 0 && (
        <span className="og-app-footer-links">
          {links.map((link) => (
            <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
              {link.label}
            </a>
          ))}
        </span>
      )}
    </footer>
  );
};
