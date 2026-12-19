// The interface texts of OpenGrid, in English, in eleven catalogues by area of the app. The `de`
// dictionary carries the same keys — the compiler and the parity test hold them together.

import { shellEn } from './catalogues/en/shell';
import { workbenchEn } from './catalogues/en/workbench';
import { dataEn } from './catalogues/en/data';
import { sortingEn } from './catalogues/en/sorting';
import { printEn } from './catalogues/en/print';
import { validationEn } from './catalogues/en/validation';
import { commentsEn } from './catalogues/en/comments';
import { hyperlinksEn } from './catalogues/en/hyperlinks';
import { dataToolsEn } from './catalogues/en/dataTools';
import { protectionEn } from './catalogues/en/protection';
import { helpEn } from './catalogues/en/help';
import { formulaAuditEn } from './catalogues/en/formulaAudit';

export const en = {
  ...shellEn,
  ...workbenchEn,
  ...dataEn,
  ...sortingEn,
  ...printEn,
  ...validationEn,
  ...commentsEn,
  ...hyperlinksEn,
  ...dataToolsEn,
  ...protectionEn,
  ...helpEn,
  ...formulaAuditEn,
};
