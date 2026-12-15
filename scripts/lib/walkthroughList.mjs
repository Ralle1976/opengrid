/**
 * scripts/lib/walkthroughList.mjs — the scenarios of scripts/walkthroughs, by their id. A
 * scenario is a file `NN-id.mjs` with the number of its walkthrough and the id the help knows.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCENARIOS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../walkthroughs');

export async function loadScenarios() {
  const out = {};
  for (const name of fs.readdirSync(SCENARIOS).filter((name) => /^\d\d-[a-z-]+\.mjs$/.test(name)).sort()) {
    const file = name.replace(/\.mjs$/, '');
    const number = Number(file.slice(0, 2));
    const id = file.slice(3);
    const module = await import(pathToFileURL(path.join(SCENARIOS, name)).href);
    const scenario = module.default;
    if (!scenario?.id || typeof scenario.run !== 'function') throw new Error(`${name} exports no scenario: { id, run }`);
    if (scenario.id !== id) throw new Error(`${name} names the walkthrough "${scenario.id}"`);
    out[scenario.id] = { number, ...scenario };
  }
  return out;
}
