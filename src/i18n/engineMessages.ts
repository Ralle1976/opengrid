// The engine speaks in codes, the interface in sentences: a refusal that
// reaches the user is translated here.

import type { SheetNameIssue } from '../engine/sheetNames';
import type { Messages } from './messages';

type Translate = (key: keyof Messages, vars?: Record<string, string | number>) => string;

/** The sentence that says why a sheet name was refused. */
export function sheetNameMessage(issue: SheetNameIssue, t: Translate): string {
  const key = `sheetName.${issue.code}` as keyof Messages;
  return t(key, issue.max === undefined ? undefined : { max: issue.max });
}
