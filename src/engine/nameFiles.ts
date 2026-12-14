import type { ForeignDefinedName, ParsedDefinedName, ParsedWorkbook } from '../types/grid';
import { extensionRegistry } from '../extensions/registry';

/** What the names of a file come to on their way into the workbook. */
export interface TakenNames {
  definedNames: ParsedDefinedName[];
  /** The names nobody could take over because the reading has no spelling for them, by the name the file gave them. */
  dropped: string[];
  /** The names left out because what they stand for would make another program act. */
  reaching: string[];
}

/**
 * The names of a file on their way to the engine. What the reader could take over goes
 * through as it is. For a name it could not — a reference into another workbook, a column
 * of a table — the extensions are asked in their order, and the first that knows it spells
 * it the way the workbook reads it. A name whose expression would make another program act
 * is answered for by nobody: it is left out and named apart from the others, so that the
 * user hears why the formulas that read it will show `#NAME?`.
 */
export function takeOverNames(parsed: ParsedWorkbook): TakenNames {
  const definedNames: ParsedDefinedName[] = [...(parsed.definedNames ?? [])];
  const dropped: string[] = [];
  for (const foreign of parsed.foreignNames ?? []) {
    const expression = expressionKnownFor(foreign);
    if (expression === null) {
      dropped.push(foreign.name);
      continue;
    }
    definedNames.push({
      name: foreign.name,
      expression,
      ...(foreign.sheetIndex === undefined ? {} : { sheetIndex: foreign.sheetIndex }),
      ...(foreign.comment ? { comment: foreign.comment } : {}),
    });
  }
  // The reader read these names well and left them out on purpose: the notice says so,
  // where it says of a dropped name that it could not be read.
  const reaching = (parsed.unsafeNames ?? []).map((refused) => refused.name);
  return { definedNames, dropped, reaching };
}

// What the extensions know in the place of a name the reader could not take; null when none does.
function expressionKnownFor(foreign: ForeignDefinedName): string | null {
  for (const provider of extensionRegistry.namedRangeProviders) {
    try {
      const expression = provider.provide(foreign);
      if (expression) return expression;
    } catch {
      // An extension that fails over a name is not asked what it meant: the file still opens.
    }
  }
  return null;
}
