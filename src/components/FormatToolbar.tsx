import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { keepGridFocus } from './keepGridFocus';
import { HomeTab } from './ribbon/HomeTab';
import { InsertTab } from './ribbon/InsertTab';
import { FormulasTab } from './ribbon/FormulasTab';
import { DataTab } from './ribbon/DataTab';
import { ViewTab } from './ribbon/ViewTab';
import { RIBBON_TABS, type RibbonTabId } from './ribbon/ribbonTabs';
import type { FormatToolbarProps } from './ribbon/ribbonProps';

export type { RibbonTabId } from './ribbon/ribbonTabs';

/**
 * The ribbon of the workbench: its tabs and their collapse live here, and every tab
 * hands the whole set of props to the component of the tab, which reads its own part.
 */
export const FormatToolbar: React.FC<FormatToolbarProps> = (props) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<RibbonTabId>('home');
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className={`og-toolbar ${collapsed ? 'is-collapsed' : ''}`} onMouseDown={keepGridFocus}>
      <nav className="og-ribbon-tabs" aria-label={t('ribbon.tabsAria')}>
        {RIBBON_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isActive}
              data-ribbon-tab={tab.id}
              className={`og-ribbon-tab ${isActive ? 'is-active' : ''}`}
              onClick={() => {
                setActiveTab(tab.id);
                setCollapsed(false);
              }}
            >
              {t(tab.labelKey)}
            </button>
          );
        })}
        <button
          type="button"
          className="og-btn og-btn-icon og-ribbon-collapse-btn"
          data-ribbon-collapse
          aria-expanded={!collapsed}
          aria-label={t(collapsed ? 'ribbon.expand' : 'ribbon.collapse')}
          title={t(collapsed ? 'ribbon.expand' : 'ribbon.collapse')}
          onClick={() => setCollapsed((was) => !was)}
        >
          {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </nav>

      {!collapsed && (
        <div className="og-ribbon-strip" role="toolbar" aria-label={t('toolbar.aria')}>
          {activeTab === 'home' && <HomeTab {...props} />}
          {activeTab === 'insert' && <InsertTab {...props} />}
          {activeTab === 'formulas' && <FormulasTab {...props} />}
          {activeTab === 'data' && <DataTab {...props} />}
          {activeTab === 'view' && <ViewTab {...props} />}
        </div>
      )}
    </div>
  );
};
