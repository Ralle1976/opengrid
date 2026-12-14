export type RibbonTabId = 'home' | 'insert' | 'formulas' | 'data' | 'view';

export const RIBBON_TABS: Array<{
  id: RibbonTabId;
  labelKey:
    | 'ribbon.tabHome'
    | 'ribbon.tabInsert'
    | 'ribbon.tabFormulas'
    | 'ribbon.tabData'
    | 'ribbon.tabView';
}> = [
  { id: 'home', labelKey: 'ribbon.tabHome' },
  { id: 'insert', labelKey: 'ribbon.tabInsert' },
  { id: 'formulas', labelKey: 'ribbon.tabFormulas' },
  { id: 'data', labelKey: 'ribbon.tabData' },
  { id: 'view', labelKey: 'ribbon.tabView' },
];
