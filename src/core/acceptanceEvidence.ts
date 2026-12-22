/**
 * Where each acceptance criterion of docs/ACCEPTANCE_TESTS.md is proven. The table is kept
 * apart from the test that reads it, so that the test stays small while the list grows, and
 * in parts by the sections of the document, so that none of them outgrows a file.
 */
import { BASE_EVIDENCE } from './acceptanceEvidence.base';
import { FEATURE_EVIDENCE } from './acceptanceEvidence.features';
import { SHEET_EVIDENCE } from './acceptanceEvidence.sheet';
import { GATE_EVIDENCE } from './acceptanceEvidence.gates';
import { WAVE18_EVIDENCE } from './acceptanceEvidence.wave18';
import { G2_EVIDENCE } from './acceptanceEvidence.g2';
import { G3_EVIDENCE } from './acceptanceEvidence.g3';
import { WAVE20_EVIDENCE } from './acceptanceEvidence.wave20';
import { G4_EVIDENCE } from './acceptanceEvidence.g4';
import { G5_EVIDENCE } from './acceptanceEvidence.g5';

export interface AcceptanceEntry {
  evidence: string[];
  description: string;
  /** Markers each cited file must contain to prove the claimed behaviour, not just exist. */
  markers?: Record<string, readonly (string | RegExp)[]>;
}

export const AT_TRACEABILITY: Record<string, AcceptanceEntry> = {
  ...BASE_EVIDENCE,
  ...GATE_EVIDENCE,
  ...FEATURE_EVIDENCE,
  ...SHEET_EVIDENCE,
  ...WAVE18_EVIDENCE,
  ...G2_EVIDENCE,
  ...G3_EVIDENCE,
  ...WAVE20_EVIDENCE,
  ...G4_EVIDENCE,
  ...G5_EVIDENCE,
};
