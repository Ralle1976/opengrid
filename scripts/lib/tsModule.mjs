// Loads a TypeScript module of this repository into a Node script. The content of the help
// is data with no browser code, and the manual and the wiki pages are built from it, so no
// page carries a copy of what the app says.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
// TypeScript 7 keeps the compiler behind `typescript/sync`; the root of the package names the version only.
import { API, ModuleKind, ScriptTarget } from 'typescript/sync';

const require = createRequire(import.meta.url);
const cache = new Map();
const api = new API();

const candidates = (base) => [base, `${base}.ts`, `${base}.tsx`, `${base}.json`, path.join(base, 'index.ts')];

/** The file a relative import names; null for a package and for a file that is not there. */
function resolveFile(from, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(from), spec);
  return candidates(base).find((file) => fs.existsSync(file) && fs.statSync(file).isFile()) ?? null;
}

function evaluate(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  if (file.endsWith('.json')) {
    module.exports = JSON.parse(fs.readFileSync(file, 'utf8'));
    return module.exports;
  }
  const { outputText } = api.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: {
      module: ModuleKind.CommonJS,
      target: ScriptTarget.ES2022,
      // A JSON file has no `default` in Node; the interop helper puts one around it.
      esModuleInterop: true,
      resolveJsonModule: true,
    },
  });
  const requireFrom = (spec) => {
    const target = resolveFile(file, spec);
    // A package is loaded as Node sees it. `import.meta.env` of Vite does not exist here, so
    // a module that reads it is no module for a script.
    return target ? evaluate(target) : require(spec);
  };
  new Function('exports', 'require', 'module', outputText)(module.exports, requireFrom, module);
  return module.exports;
}

/** The exports of a TypeScript or JSON file under `root`. */
export const loadModule = (root, file) => evaluate(path.resolve(root, file));
