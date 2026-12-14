import React from 'react';

export interface SuiteTopBarProps {
  brandName: string;
  brandIcon: React.ReactNode;
  quickAccess?: React.ReactNode;
  title: string;
  onTitleChange: (title: string) => void;
  titleAriaLabel?: string;
  titlePlaceholder?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Shared @open-suite/ui workbench top bar with brand mark,
 * optional quick-access toolbar, editable document title, and right-aligned action slot.
 */
export const SuiteTopBar: React.FC<SuiteTopBarProps> = ({
  brandName,
  brandIcon,
  quickAccess,
  title,
  onTitleChange,
  titleAriaLabel = 'Document title',
  titlePlaceholder,
  className,
  children,
}) => {
  const headerClasses = className ? `og-topbar ${className}` : 'og-topbar';

  return (
    <header className={headerClasses}>
      <div className="og-topbar-left">
        <div className="og-brand" aria-label={brandName}>
          <span className="og-brand-mark" aria-hidden="true">
            {brandIcon}
          </span>
          <span className="og-brand-name">{brandName}</span>
        </div>
        {quickAccess && (
          <>
            <span className="og-divider-v og-qat-divider" aria-hidden="true" />
            <div className="og-qat">{quickAccess}</div>
          </>
        )}
        <span className="og-divider-v" aria-hidden="true" />
        <input
          type="text"
          className="og-doc-title"
          aria-label={titleAriaLabel}
          placeholder={titlePlaceholder}
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
        />
      </div>

      {children != null && <div className="og-topbar-actions">{children}</div>}
    </header>
  );
};
