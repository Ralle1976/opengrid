import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_HELP_TAB, isHelpTab, type HelpTabId } from '../help/helpContent';

const HELP_PARAM = 'help';

/** The address of this page with the help and its page in it: ?help=1#videos. */
function addressWithHelp(tab: HelpTabId): string {
  const params = new URLSearchParams(window.location.search);
  params.set(HELP_PARAM, '1');
  return `${window.location.pathname}?${params.toString()}#${tab}`;
}

/** The address of this page without the help; whatever else it names stays. */
function addressWithoutHelp(): string {
  const params = new URLSearchParams(window.location.search);
  params.delete(HELP_PARAM);
  const rest = params.toString();
  return `${window.location.pathname}${rest ? `?${rest}` : ''}`;
}

export interface HelpDeepLink {
  /** The page the help shows. */
  tab: HelpTabId;
  setTab: (tab: HelpTabId) => void;
}

/**
 * The help in the address: ?help=1 opens it, and #shortcuts, #formulas, #videos or #glossary
 * names its page. While the help that came from the address is open, the address follows the
 * page shown; when it closes, the address leads back to the app alone.
 */
export function useHelpDeepLink(open: boolean, openHelp: () => void): HelpDeepLink {
  const [tab, setTab] = useState<HelpTabId>(DEFAULT_HELP_TAB);
  const fromAddress = useRef(false);
  const hasBeenOpen = useRef(false);

  useEffect(() => {
    // The address is read once, when the workbench starts.
    if (new URLSearchParams(window.location.search).get(HELP_PARAM) !== '1') return;
    const page = window.location.hash.slice(1);
    fromAddress.current = true;
    if (isHelpTab(page)) setTab(page);
    openHelp();
  }, []);

  // The address may change while the app runs: a link with ?help=1#formulas opens that page.
  useEffect(() => {
    const onAddressChange = () => {
      if (new URLSearchParams(window.location.search).get(HELP_PARAM) !== '1') return;
      const page = window.location.hash.slice(1);
      if (isHelpTab(page)) setTab(page);
      openHelp();
    };
    window.addEventListener('hashchange', onAddressChange);
    window.addEventListener('popstate', onAddressChange);
    return () => {
      window.removeEventListener('hashchange', onAddressChange);
      window.removeEventListener('popstate', onAddressChange);
    };
  }, [openHelp]);

  useEffect(() => {
    if (open) {
      hasBeenOpen.current = true;
      if (fromAddress.current) {
        window.history.replaceState(window.history.state, '', addressWithHelp(tab));
      }
      return;
    }
    if (hasBeenOpen.current && fromAddress.current) {
      fromAddress.current = false;
      window.history.replaceState(window.history.state, '', addressWithoutHelp());
    }
    hasBeenOpen.current = false;
  }, [open, tab]);

  return useMemo(() => ({ tab, setTab }), [tab]);
}
