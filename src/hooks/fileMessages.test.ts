import { describe, expect, it } from 'vitest';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import type { Messages } from '../i18n/messages';
import { exportSaid, importSaid, restoreSaid } from './fileMessages';

/** The key of a sentence, and what was put into it. */
const t = (key: string, vars?: Record<string, string | number>): string =>
  vars ? `${key} ${JSON.stringify(vars)}` : key;

const BOOK = { sheets: [], title: 'Book' };

describe('what an opened file says of what it left out', () => {
  it('says nothing of a file that lost nothing', () => {
    expect(importSaid(BOOK, t)).toBe('');
  });

  it('speaks of one cell as one, and of many as many', () => {
    expect(importSaid({ ...BOOK, keptCells: 1 }, t)).toBe('import.keptOne');
    expect(importSaid({ ...BOOK, keptCells: 2 }, t)).toBe('import.kept {"n":2}');
  });

  it('gives a name left out for what it stands for its own reason, apart from a name that could not be read', () => {
    expect(importSaid({ ...BOOK, reachingNames: ['Call'] }, t)).toBe('import.reachingName {"names":"Call"}');
    expect(importSaid({ ...BOOK, reachingNames: ['Call', 'Feed'], unreadNames: ['Outside'] }, t)).toBe(
      'import.reachingNames {"n":2,"names":"Call, Feed"} names.unreadOne {"names":"Outside"}'
    );
  });

  it('names the first of many names, and leaves the rest behind a mark', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    expect(importSaid({ ...BOOK, reachingNames: names }, t)).toBe(
      'import.reachingNames {"n":7,"names":"A, B, C, D, E …"}'
    );
    expect(importSaid({ ...BOOK, unreadNames: names.slice(0, 5) }, t)).toBe(
      'names.unread {"n":5,"names":"A, B, C, D, E"}'
    );
  });

  it('speaks in the order the file was left out: the counted archive, the kept cells, the names', () => {
    expect(
      importSaid(
        {
          ...BOOK,
          reducedProtection: true,
          keptCells: 3,
          reachingNames: ['Call'],
          unreadNames: ['Outside'],
        },
        t
      )
    ).toBe('import.reduced import.kept {"n":3} import.reachingName {"names":"Call"} names.unreadOne {"names":"Outside"}');
  });

  it('has the words in both languages, with no slot left open', () => {
    const keys = Object.keys(en).filter((key) => /^(import|export|names\.unread)/.test(key));
    expect(keys.length).toBeGreaterThan(0);
    for (const words of [en, de] as Messages[]) {
      for (const key of keys) {
        let text = words[key];
        for (const [name, value] of Object.entries({ n: 2, names: 'Call' })) {
          text = text.replaceAll(`{${name}}`, String(value));
        }
        expect(text).not.toBe(key);
        expect(text).not.toContain('{');
      }
    }
    // A name that stands for one cell, and one name, do not read as many.
    expect(speak(de)('import.keptOne')).toBe(
      '1 Zelle wurde als Text gesichert, denn ihre Formel reicht aus der Mappe heraus.'
    );
    expect(speak(en)('import.reachingName', { names: 'Call' })).toBe(
      'The name "Call" of the file was not taken over, for what it stands for reaches out of the workbook. Formulas that use it show #NAME?.'
    );
  });
});

describe('what the start says of the saved copy it opened', () => {
  it('says nothing of a copy that kept every formula a formula', () => {
    expect(restoreSaid(undefined, t)).toBeNull();
    expect(restoreSaid(0, t)).toBeNull();
  });

  it('speaks of one cell as one, and of many as many, in both languages', () => {
    expect(restoreSaid(1, t)).toBe('restore.keptOne');
    expect(restoreSaid(3, t)).toBe('restore.kept {"n":3}');
    expect(speak(de)('restore.keptOne')).toBe(
      '1 Zelle der gesicherten Mappe hielt eine Formel, die aus der Mappe herausreicht; sie ist jetzt Text, und eine Formel, die sie liest, zeigt diesen Text.'
    );
    expect(speak(en)('restore.kept', { n: 3 })).not.toContain('{');
  });
});

describe('what an export says of what it kept out of the file', () => {
  it('says nothing of a file that kept nothing out', () => {
    expect(exportSaid({ keptCells: 0, keptNames: [] }, t)).toBe('');
  });

  it('speaks of one cell and one name as one', () => {
    expect(exportSaid({ keptCells: 1, keptNames: ['Call'] }, t)).toBe(
      'export.keptOne export.keptNamesOne {"names":"Call"}'
    );
  });

  it('speaks of many as many, naming them', () => {
    expect(exportSaid({ keptCells: 2, keptNames: ['Call', 'Feed'] }, t)).toBe(
      'export.kept {"n":2} export.keptNames {"names":"Call, Feed"}'
    );
  });

  it('caps the listed export names at five and marks the rest like import does (#61)', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    expect(exportSaid({ keptCells: 0, keptNames: names.slice(0, 5) }, t)).toBe(
      'export.keptNames {"names":"A, B, C, D, E"}'
    );
    expect(exportSaid({ keptCells: 0, keptNames: names }, t)).toBe(
      'export.keptNames {"names":"A, B, C, D, E …"}'
    );
  });

  it('bounds the listed names by their length as well, and stops before the name that crosses the line (#66)', () => {
    const long = (letter: string) => letter.repeat(60);
    // Three names of sixty letters pass; the fourth would cross the budget and waits behind the mark.
    const names = ['A', 'B', 'C', 'D'].map(long);
    expect(exportSaid({ keptCells: 0, keptNames: names }, t)).toBe(
      `export.keptNames {"names":"${long('A')}, ${long('B')}, ${long('C')} …"}`
    );
    expect(importSaid({ ...BOOK, unreadNames: names }, t)).toBe(
      `names.unread {"n":4,"names":"${long('A')}, ${long('B')}, ${long('C')} …"}`
    );
    // A first name longer than the budget is not cut away: it stands alone, and the sheet below keeps its room.
    const alone = 'Z'.repeat(250);
    expect(exportSaid({ keptCells: 0, keptNames: [alone, 'Short'] }, t)).toBe(
      `export.keptNames {"names":"${alone} …"}`
    );
  });

  it('names one of five names of two hundred and fifty letters, and leaves the rest behind the mark (#66)', () => {
    const long = 'L'.repeat(250);
    const names = [long, long, long, long, long];
    expect(exportSaid({ keptCells: 0, keptNames: names }, t)).toBe(`export.keptNames {"names":"${long} …"}`);
    expect(importSaid({ ...BOOK, reachingNames: names }, t)).toBe(
      `import.reachingNames {"n":5,"names":"${long} …"}`
    );
  });
});

/** The words of a catalogue, with what was put into them. */
function speak(words: Messages) {
  return (key: keyof Messages, vars?: Record<string, string | number>): string => {
    let text = words[key];
    for (const [name, value] of Object.entries(vars ?? {})) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  };
}
