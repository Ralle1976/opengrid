import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const STYLES_DIR = path.resolve(process.cwd(), 'src/styles');

describe('CSS custom properties', () => {
  it('resolves every --og-* and --os-* variable reference in src/styles', () => {
    const cssFiles = fs
      .readdirSync(STYLES_DIR)
      .filter((name) => name.endsWith('.css'))
      .sort();

    const defined = new Set<string>();
    const usages: { file: string; name: string }[] = [];

    for (const file of cssFiles) {
      const text = fs.readFileSync(path.join(STYLES_DIR, file), 'utf8');
      for (const match of text.matchAll(/(?:^|[;\s{])(--(?:og|os)-[a-z0-9-]+)\s*:/gm)) {
        defined.add(match[1]);
      }
      for (const match of text.matchAll(/var\(\s*(--(?:og|os)-[a-z0-9-]+)/g)) {
        usages.push({ file, name: match[1] });
      }
    }

    const undefinedUsages = usages.filter((usage) => !defined.has(usage.name));
    expect(undefinedUsages).toEqual([]);
  });
});
