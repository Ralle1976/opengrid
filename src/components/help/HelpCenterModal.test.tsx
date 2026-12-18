import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createOpenGridCommands, type OpenGridCommandActions } from '../../core/commands';
import { I18nProvider } from '../../i18n/I18nContext';
import { featureById, MANUAL_PAGES, WIKI_BASE } from '../../help/helpContent';
import { HelpCenterModal } from './HelpCenterModal';

// The registry wants an action behind every command; none of them runs here.
const actions = new Proxy({}, { get: (_target, key) => (key === 'activeSheetIndex' ? 0 : () => false) }) as OpenGridCommandActions;
const commands = createOpenGridCommands(actions);

const HELP = 'OpenGrid Help Center';
const pageOf = (name: string) => within(screen.getByRole('dialog', { name: HELP })).getByRole('tabpanel', { name });
/** The buttons of the result list of a search. */
const results = () => screen.getAllByRole('button').filter((button) => button.classList.contains('og-help-result'));
const searchText = () => (screen.getByRole('searchbox') as HTMLInputElement).value;

function Harness({ initial = 'shortcuts' }: { initial?: 'shortcuts' | 'formulas' | 'videos' | 'glossary' }) {
  const [tab, setTab] = useState(initial);
  const [open, setOpen] = useState(true);
  return (
    <I18nProvider>
      {open && <HelpCenterModal commands={commands} tab={tab} onTabChange={setTab} onClose={() => setOpen(false)} />}
    </I18nProvider>
  );
}

describe('the help center', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('has four pages and opens on the shortcuts', () => {
    render(<Harness />);
    const dialog = screen.getByRole('dialog', { name: HELP });
    const tabs = within(dialog).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Shortcuts', 'Formulas & functions', 'Videos', 'Glossary & FAQ']);
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false']);
    // The first focus is the close button of the header, as in every dialog of the workbench.
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close guide');

    const page = within(dialog).getByRole('tabpanel', { name: 'Shortcuts' });
    expect(page.textContent).toContain('Ctrl+Alt+S');
    expect(page.textContent).toContain('Ctrl + Arrow');
    // Every command that has a chord stands in the list, once.
    const chords = [...page.querySelectorAll('.og-kbd')].map((kbd) => kbd.textContent);
    for (const command of commands.filter((entry) => entry.shortcut)) {
      expect(chords.filter((chord) => chord === command.shortcut).length, command.id).toBe(1);
    }
  });

  it('changes the page with the arrows, with Home and with End, and the focus follows', () => {
    render(<Harness />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Shortcuts' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Formulas & functions' }).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Formulas & functions' }));

    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Glossary & FAQ' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Videos' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(screen.getByRole('tab', { name: 'Shortcuts' }).getAttribute('aria-selected')).toBe('true');
  });

  it('finds things across the pages, and a result opens its page on the thing', () => {
    render(<Harness initial="formulas" />);
    const search = screen.getByRole('searchbox', { name: 'Search the help' });
    // One letter is no query yet.
    fireEvent.change(search, { target: { value: 'p' } });
    expect(screen.queryByRole('status')).toBeNull();
    expect(pageOf('Formulas & functions').textContent).toContain('Formulas to try');

    fireEvent.change(search, { target: { value: 'pivot' } });
    const kinds = results().map((button) => button.querySelector('.og-help-result-kind')?.textContent);
    expect(screen.getByRole('status').textContent).toBe(`${kinds.length} results for "pivot"`);
    expect(kinds).toContain('Video');
    expect(kinds).toContain('Function');
    expect(kinds).toContain('Term');

    fireEvent.click(results()[0]);
    expect(searchText()).toBe('');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Videos' }).getAttribute('aria-selected')).toBe('true');
  });

  it('says when a search finds nothing', () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'quokka' } });
    expect(screen.getByRole('status').textContent).toBe('Nothing found for "quokka". Another word may help.');
  });

  it('lets the first Escape leave the search and the next one close the help', () => {
    const onClose = vi.fn();
    render(
      <I18nProvider>
        <HelpCenterModal commands={commands} tab="shortcuts" onTabChange={() => undefined} onClose={onClose} />
      </I18nProvider>
    );
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sort' } });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(searchText()).toBe('');
    expect(pageOf('Shortcuts').textContent).toContain('Ctrl+Alt+S');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('opens the entry a search named on its page: a term among the terms, a function among the functions', () => {
    render(<Harness />);
    // What a search names stands before what it only describes.
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'data bar' } });
    const [first, ...rest] = results().map((button) => button.querySelector('.og-help-result-title')?.textContent);
    expect(first).toBe('Data bar');
    expect(rest).toContain('Conditional formatting: scales, bars and cross-sheet rules');

    fireEvent.click(results()[0]);
    expect(screen.getByRole('tab', { name: 'Glossary & FAQ' }).getAttribute('aria-selected')).toBe('true');
    const named = document.querySelector('.og-help-term.is-hit') as HTMLElement;
    expect(named.querySelector('dt')?.textContent).toBe('Data bar');

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'data bar' } });
    const hit = results().find((button) => button.textContent?.includes('scales, bars'));
    fireEvent.click(hit!);

    const entry = document.getElementById('og-help-feature-cf-parity') as HTMLElement;
    expect(entry.querySelector('details')?.open).toBe(true);
    expect(entry.querySelector('a')?.getAttribute('href')).toBe(`/${MANUAL_PAGES.en}#cf-parity`);
    expect(entry.textContent).toContain('Watch the video');
  });

  it('finds Wave G4 Excel Pro functions as live entries with their summary and manual link', () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'goal seek' } });
    const result = results().find((button) => button.textContent?.includes('Goal seek'));
    expect(result?.querySelector('.og-help-result-detail')?.textContent).toBe(featureById('goal-seek')?.summary.en);

    fireEvent.click(result!);
    const entry = document.getElementById('og-help-feature-goal-seek') as HTMLElement;
    expect(entry.querySelector('a')?.getAttribute('href')).toBe(`/${MANUAL_PAGES.en}#goal-seek`);
  });

  it('lists the six walkthroughs and says which of them this installation has', () => {
    render(<Harness initial="videos" />);
    const page = pageOf('Videos');
    expect(page.querySelectorAll('.og-help-video')).toHaveLength(6);
    // Without a recorded track a walkthrough is named, and cannot be played.
    for (const row of page.querySelectorAll<HTMLButtonElement>('.og-help-video-row')) {
      if (row.disabled) expect(row.textContent).toContain('This video is not part of this installation.');
      else expect(row.getAttribute('aria-controls')).toBeTruthy();
    }
    expect(page.textContent).toContain('1. First steps: the sheet');
  });

  it('plays a walkthrough with its captions, and closes the player again', () => {
    render(<Harness initial="videos" />);
    const rows = [...pageOf('Videos').querySelectorAll<HTMLButtonElement>('.og-help-video-row')];
    const playable = rows.find((row) => !row.disabled);
    expect(playable).toBeTruthy();

    fireEvent.click(playable!);
    const player = document.querySelector('video.og-help-player');
    expect(player).toBeTruthy();
    // The walkthroughs are silent; the captions carry what they say.
    const track = player!.querySelector('track');
    expect(track?.getAttribute('kind')).toBe('captions');
    expect(track?.getAttribute('src')).toMatch(/\.vtt$/);
    expect(player!.querySelectorAll('source').length).toBe(2);

    fireEvent.click(playable!);
    expect(document.querySelector('video.og-help-player')).toBeNull();
  });

  it('has the glossary, the questions and the functions from A to Z on one page', () => {
    render(<Harness initial="glossary" />);
    const page = pageOf('Glossary & FAQ');
    expect(page.querySelectorAll('.og-help-feature').length).toBeGreaterThan(30);
    expect(page.textContent).toContain('Fill handle');
    expect(page.textContent).toContain('Where is my workbook stored?');
    expect(page.textContent).toContain('Goal seek');
    expect(page.textContent).not.toContain('Built, not openable yet');
  });

  it('links the manual of its language and the wiki, both in a new tab', () => {
    render(<Harness />);
    const links = [...screen.getByTestId('help-links').querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([`/${MANUAL_PAGES.en}`, WIKI_BASE]);
    expect(links.every((link) => link.target === '_blank' && link.rel.includes('noopener'))).toBe(true);
  });

  it('speaks German, with the German manual', () => {
    window.localStorage.setItem('opengrid:locale', 'de');
    render(<Harness initial="formulas" />);
    const dialog = screen.getByRole('dialog', { name: 'OpenGrid Hilfe-Center' });
    expect(within(dialog).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Tastenkürzel',
      'Formeln & Funktionen',
      'Videos',
      'Glossar & FAQ',
    ]);
    expect(within(dialog).getByRole('searchbox', { name: 'Die Hilfe durchsuchen' })).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: 'Formeln zum Ausprobieren' })).toBeTruthy();
    expect(within(dialog).getByTestId('help-links').querySelector('a')?.getAttribute('href')).toBe(`/${MANUAL_PAGES.de}`);
  });
});
