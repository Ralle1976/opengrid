// The interface texts of OpenGrid, in German, in eleven catalogues by area of the app. Same keys
// as `en` — the compiler and the parity test hold them together.

import type { Messages } from './messages';
import { shellDe } from './catalogues/de/shell';
import { workbenchDe } from './catalogues/de/workbench';
import { dataDe } from './catalogues/de/data';
import { sortingDe } from './catalogues/de/sorting';
import { printDe } from './catalogues/de/print';
import { validationDe } from './catalogues/de/validation';
import { commentsDe } from './catalogues/de/comments';
import { hyperlinksDe } from './catalogues/de/hyperlinks';
import { dataToolsDe } from './catalogues/de/dataTools';
import { protectionDe } from './catalogues/de/protection';
import { helpDe } from './catalogues/de/help';
import { formulaAuditDe } from './catalogues/de/formulaAudit';

export const de: Messages = {
  ...shellDe,
  ...workbenchDe,
  ...dataDe,
  ...sortingDe,
  ...printDe,
  ...validationDe,
  ...commentsDe,
  ...hyperlinksDe,
  ...dataToolsDe,
  ...protectionDe,
  ...helpDe,
  ...formulaAuditDe,
};
