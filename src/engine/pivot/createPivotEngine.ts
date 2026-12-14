import type { PivotEngine } from '../../extensions/pivot';
import { extensionRegistry } from '../../extensions/registry';
import type { CellBounds, RawCellValue } from '../../types/grid';
import { buildPivot } from './buildPivot';
import { PivotRefusalError, sourceMissing } from './pivotRules';

/**
 * Reads the cells inside the bounds of a sheet the workbook knows by its name, or null
 * when the workbook has no sheet of that name.
 */
export type PivotReader = (sheetName: string, bounds: CellBounds) => RawCellValue[][] | null;

/** A pivot engine that reads its source through the reader a workbook hands over. */
export interface BoundPivotEngine extends PivotEngine {
  bind(reader: PivotReader): void;
}

/**
 * The pivot engine. It is built without a workbook and so cannot read a sheet on its
 * own: the workbook that uses it hands over its reader before it builds, and an engine
 * that was handed none refuses every source as missing.
 */
export function createPivotEngine(): BoundPivotEngine {
  let read: PivotReader = () => null;
  return {
    build(sheet, source, config) {
      const matrix = read(sheet, source);
      if (!matrix) throw new PivotRefusalError(sourceMissing(sheet));
      return buildPivot(
        matrix,
        {
          version: 1,
          source: { sheetName: sheet, bounds: source, hasHeader: config.hasHeader ?? false },
          rows: config.rows,
          columns: config.columns,
          values: config.values,
          totals: config.totals ?? { rows: false, columns: false },
        },
        config.texts
      );
    },
    bind(reader) {
      read = reader;
    },
  };
}

/**
 * The pivot engine of the registry, reading the workbook that asks for it. The registry
 * holds no engine until the first workbook asks for one, so the registry itself stays
 * free of the engine, and a caller that finds null knows that no pivot was ever built.
 */
export function pivotEngineOf(read: PivotReader): PivotEngine {
  const engine = (extensionRegistry.pivotEngine ??= createPivotEngine());
  // An engine an extension put here reads the source its own way; ours reads through the workbook.
  if ('bind' in engine) (engine as BoundPivotEngine).bind(read);
  return engine;
}
