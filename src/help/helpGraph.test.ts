import { describe, expect, it } from 'vitest';
import { collectReachable, resolveSource, runtimeImports } from './helpGraph';

describe('the import graph of the sources', () => {
  it('resolves a relative import to the file it names', () => {
    const files = new Set(['src/main.tsx', 'src/help/helpContent.ts', 'src/components/help/index.ts', 'src/components/help/HelpButton.tsx']);
    const exists = (file: string) => files.has(file);
    expect(resolveSource('src/main.tsx', './help/helpContent', exists)).toBe('src/help/helpContent.ts');
    expect(resolveSource('src/help/helpContent.ts', '../components/help', exists)).toBe('src/components/help/index.ts');
    expect(resolveSource('src/components/help/index.ts', './HelpButton', exists)).toBe('src/components/help/HelpButton.tsx');
    expect(resolveSource('src/components/help/HelpButton.tsx', '../../nothing/here', exists)).toBeNull();
    // A package is no file of this tree.
    expect(resolveSource('src/main.tsx', 'react', exists)).toBeNull();
    expect(resolveSource('src/main.tsx', 'react-dom/client', exists)).toBeNull();
  });

  it('names the imports a module loads at runtime, and leaves out those that only name types', () => {
    const source = [
      "import type { SuiteCommand } from '../core/commands';",
      "import { type HelpLocale, type Localized } from './helpTypes';",
      "import React, { useState } from 'react';",
      "import { GRID_KEYS } from './helpGridKeys';",
      "import rawManifest from './videoManifest.json';",
      "const lazy = () => import('../heavy/charts');",
      "import './side-effect.css';",
      "export { FAQ } from './helpFaq';",
      "export type { HelpFeature } from './helpTypes';",
    ].join('\n');
    expect(runtimeImports(source)).toEqual([
      'react',
      './helpGridKeys',
      './videoManifest.json',
      '../heavy/charts',
      './side-effect.css',
      './helpFaq',
    ]);
  });

  it('collects what an entry reaches over files it was handed, each once, cycles included', () => {
    const tree: Record<string, string[]> = {
      'a.ts': ['b.ts', 'c.ts'],
      'b.ts': ['a.ts', 'c.ts'],
      'c.ts': [],
    };
    const importsOf = (file: string) => tree[file] ?? [];
    expect([...collectReachable('a.ts', importsOf)].sort()).toEqual(['a.ts', 'b.ts', 'c.ts']);
    expect([...collectReachable('c.ts', importsOf)]).toEqual(['c.ts']);
  });
});
