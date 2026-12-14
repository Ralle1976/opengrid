// The interface texts of OpenGrid, in English, in five catalogues by area of the app. The `de`
// dictionary carries the same keys — the compiler and the parity test hold them together.

import { shellEn } from './catalogues/en/shell';
import { workbenchEn } from './catalogues/en/workbench';
import { dataEn } from './catalogues/en/data';
import { sortingEn } from './catalogues/en/sorting';
import { printEn } from './catalogues/en/print';

export const en = {
  ...shellEn,
  ...workbenchEn,
  ...dataEn,
  ...sortingEn,
  ...printEn,
};
