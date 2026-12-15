const directoryOf = (file: string): string => file.slice(0, file.lastIndexOf('/'));

/**
 * Where a relative import of `source` points, among the files `exists` knows. A package name is
 * no file of this tree, so it answers null.
 */
export function resolveSource(
  from: string,
  spec: string,
  exists: (file: string) => boolean
): string | null {
  if (!spec.startsWith('.')) return null;
  const parts = `${directoryOf(from)}/${spec}`.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '.' || part === '') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  const base = out.join('/');
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
  return candidates.find(exists) ?? null;
}

const TYPE_IMPORT = /^\s*(?:import|export)\s+type\s+[^;]*?from\s*["'][^"']+["'];?/gm;
const BRACED_IMPORT = /import\s*(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g;
const ANY_IMPORT =
  /\bfrom\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)|^\s*import\s*["']([^"']+)["']/gm;

/**
 * The imports a module loads at runtime. A line that only names types loads nothing, so the file
 * it names is not a part of the app because of it.
 */
export function runtimeImports(source: string): string[] {
  const code = source.replace(TYPE_IMPORT, '');
  const typeOnly = new Set<string>();
  for (const match of code.matchAll(BRACED_IMPORT)) {
    const names = match[1].split(',').map((name) => name.trim()).filter(Boolean);
    if (names.length > 0 && names.every((name) => name.startsWith('type '))) {
      typeOnly.add(match[2]);
    }
  }
  const specs: string[] = [];
  for (const match of code.matchAll(ANY_IMPORT)) {
    const spec = match[1] ?? match[2] ?? match[3];
    if (spec && !typeOnly.has(spec)) specs.push(spec);
  }
  return specs;
}

/** The files a module reaches over its runtime imports, itself included. */
export function collectReachable(entry: string, importsOf: (file: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const visit = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const next of importsOf(file)) visit(next);
  };
  visit(entry);
  return seen;
}
