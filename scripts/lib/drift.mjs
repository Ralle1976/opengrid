/**
 * scripts/lib/drift.mjs — what the drift gate checks: the walkthroughs and their manifest,
 * the features of the waves G2 to G4, the pages of the wiki, the manual beside the app, and
 * the place of the help in the workbench.
 *
 * Every check asks the same question twice: what the app says it has, and what is really
 * there. A check that finds a gap names it and says where.
 */

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bytesOf, probe, sha256Of, vttCues } from './videoEncode.mjs';

const WIKI_DIR = 'docs/wiki';
const PUBLIC_DIR = 'public';
/** How far the length of a walkthrough may differ from the one the manifest names. */
const LENGTH_TOLERANCE = 1.5;

const read = (file) => fs.readFileSync(file, 'utf8');
const exists = (file) => fs.existsSync(file);

/** The files of the repository under a directory, by their path from the root. */
function filesUnder(root, dir, filter = () => true) {
  const out = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (filter(full)) out.push(path.relative(root, full).replace(/\\/g, '/'));
    }
  };
  const start = path.join(root, dir);
  if (exists(start)) walk(start);
  return out.sort();
}

/** The seconds of a time of a caption: 0:00:03.120. */
function toSeconds(stamp) {
  const parts = stamp.split(':').map(Number);
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

/** The times of the cues of a caption file. */
function cueTimes(text) {
  return [...text.matchAll(/(\d+:\d+:\d+\.\d+) --> (\d+:\d+:\d+\.\d+)/g)].map((match) => [
    toSeconds(match[1]),
    toSeconds(match[2]),
  ]);
}

/**
 * The place of a name in the sources of the app: the file of that name, or the file that
 * exports a symbol of that name. The list of the parts of a feature names both.
 */
function makeResolver(root) {
  const sources = filesUnder(root, 'src', (file) => /\.(ts|tsx)$/.test(file));
  const contents = new Map(sources.map((file) => [file, read(path.join(root, file))]));
  return (name) => {
    const base = name.split('/').pop();
    const file = sources.find((entry) => entry.replace(/\.tsx?$/, '').split('/').pop() === base);
    if (file) return file;
    const pattern = new RegExp(`export (?:const|function|class|type|interface) ${base}\\b`);
    return sources.find((entry) => pattern.test(contents.get(entry))) ?? null;
  };
}

/** --- The walkthroughs and their manifest ------------------------------------ */

/** Whether ffprobe is there to read the length and the size of a picture. */
let probing = null;
async function ffprobeThere() {
  if (probing === null) {
    probing = new Promise((resolve) => {
      execFile('ffprobe', ['-version'], (error) => resolve(!error));
    });
  }
  return probing;
}

/**
 * Every track of the manifest against the files it names: the two formats, the poster, the
 * captions, their length and their sum, and the steps that carry the words.
 */
export async function videoDrift(root, help) {
  const problems = [];
  const tracks = help.content.VIDEO_MANIFEST.videos;
  const declared = help.content.HELP_VIDEOS;
  // ffprobe reads the length and the size of the picture. Without it the gate keeps the
  // sums and the sizes, which need nothing but the files.
  const canProbe = await ffprobeThere();

  for (const video of declared) {
    if (!tracks.some((track) => track.id === video.id)) {
      problems.push(`The walkthrough "${video.id}" is named by the help, but the manifest has no track of it`);
    }
  }

  for (const track of tracks) {
    const base = path.join(root, PUBLIC_DIR, track.file);
    const files = {
      webm: `${base}.webm`,
      mp4: `${base}.mp4`,
      poster: path.join(root, PUBLIC_DIR, track.poster),
      de: path.join(root, PUBLIC_DIR, track.captions.de),
      en: path.join(root, PUBLIC_DIR, track.captions.en),
    };
    const missing = Object.entries(files).filter(([, file]) => !exists(file));
    if (missing.length > 0) {
      for (const [kind, file] of missing) {
        problems.push(`${track.file}: the ${kind} file is missing (${path.relative(root, file)})`);
      }
      continue;
    }

    for (const format of ['mp4', 'webm']) {
      const file = files[format];
      const size = bytesOf(file);
      if (track.bytes[format] !== size) {
        problems.push(`${track.file}.${format}: the manifest says ${track.bytes[format]} bytes, the file has ${size}`);
      }
      if (track.sha256[format] !== sha256Of(file)) {
        problems.push(`${track.file}.${format}: the manifest carries another sum than the file`);
      }
      if (!canProbe) continue;
      const picture = await probe(file);
      if (picture.width !== 1280 || picture.height !== 720) {
        problems.push(`${track.file}.${format}: the picture is ${picture.width}x${picture.height}, not 1280x720`);
      }
      if (Math.abs(picture.duration - track.duration) > LENGTH_TOLERANCE) {
        problems.push(
          `${track.file}.${format}: the file runs ${picture.duration.toFixed(1)}s, the manifest says ${track.duration}s`
        );
      }
    }

    for (const lang of ['de', 'en']) {
      const text = read(files[lang]);
      const cues = vttCues(text);
      if (cues.length !== track.steps.length) {
        problems.push(`${track.file}.${lang}.vtt: ${cues.length} cues, the manifest has ${track.steps.length} steps`);
      }
      const times = cueTimes(text);
      const last = times[times.length - 1];
      if (last && Math.abs(last[1] - track.duration) > LENGTH_TOLERANCE) {
        problems.push(
          `${track.file}.${lang}.vtt: the last cue ends at ${last[1].toFixed(1)}s, the walkthrough runs ${track.duration}s`
        );
      }
    }

    const video = declared.find((entry) => entry.id === track.id);
    if (video && track.file !== `videos/${String(video.number).padStart(2, '0')}-${video.id}`) {
      problems.push(`The walkthrough "${video.id}" stands in ${track.file}, not in the file of its number`);
    }
  }
  return problems;
}

/** --- The features of the waves ---------------------------------------------- */

/** Every feature against the app: its commands, its parts, its page and its walkthrough. */
export function featureDrift(root, help) {
  const problems = [];
  const features = help.content.FEATURES;
  const commandIds = new Set(help.commands.map((command) => command.id));
  const wikiPages = new Set(help.content.WIKI_PAGES.map((page) => page.file));
  const videoIds = new Set(help.content.HELP_VIDEOS.map((video) => video.id));
  const resolves = makeResolver(root);
  const seen = new Set();

  for (const feature of features) {
    if (seen.has(feature.id)) problems.push(`The feature "${feature.id}" is named twice`);
    seen.add(feature.id);

    for (const id of feature.commandIds ?? []) {
      if (!commandIds.has(id)) {
        problems.push(`The feature "${feature.id}" names the command "${id}", which the app has not`);
      }
    }
    for (const part of feature.components ?? []) {
      if (!resolves(part)) problems.push(`The feature "${feature.id}" names the part "${part}", which is nowhere in the app`);
    }
    if (feature.doc && !wikiPages.has(feature.doc)) {
      problems.push(`The feature "${feature.id}" points to the wiki page "${feature.doc}", which there is not`);
    }
    if (feature.video && !videoIds.has(feature.video)) {
      problems.push(`The feature "${feature.id}" points to the walkthrough "${feature.video}", which there is not`);
    }
  }

  for (const video of help.content.HELP_VIDEOS) {
    for (const id of video.features ?? []) {
      if (!seen.has(id)) problems.push(`The walkthrough "${video.id}" shows the feature "${id}", which the help has not`);
    }
  }
  return problems;
}

/** --- The pages of the wiki --------------------------------------------------- */

/** The pages of the wiki against the files under docs/wiki, and their links. */
export function wikiDrift(root, help) {
  const problems = [];
  const pages = help.content.WIKI_PAGES;
  const dir = path.join(root, WIKI_DIR);
  const onDisk = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith('.md')) : [];

  for (const page of pages) {
    if (!onDisk.includes(`${page.file}.md`)) {
      problems.push(`The wiki page "${page.file}" is named by the help, but docs/wiki/${page.file}.md is not there`);
    }
  }
  for (const name of onDisk) {
    const file = name.replace(/\.md$/, '');
    if (!pages.some((page) => page.file === file)) {
      problems.push(`docs/wiki/${name} is a page the help does not name`);
    }
  }

  for (const name of onDisk) {
    const markdown = read(path.join(dir, name));
    for (const [, target] of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(target) || target.startsWith('#')) continue;
      const file = target.split('#')[0];
      if (file === '') continue;
      if (!exists(path.resolve(dir, file))) {
        problems.push(`docs/wiki/${name}: the link "${target}" points at nothing`);
      }
    }
  }

  const home = read(path.join(dir, 'Home.md'));
  for (const page of pages) {
    if (page.file === 'Home') continue;
    if (!home.includes(`(${page.file}.md)`)) {
      problems.push(`docs/wiki/Home.md does not link to "${page.file}.md"`);
    }
  }
  return problems;
}

/** --- The manual beside the app ------------------------------------------------ */

/** The manual pages against what they show: the walkthroughs, the wiki and their own files. */
export function manualDrift(root, help) {
  const problems = [];
  const files = { de: 'hilfe.html', en: 'help.html' };

  for (const [locale, name] of Object.entries(files)) {
    const file = path.join(root, PUBLIC_DIR, name);
    if (!exists(file)) {
      problems.push(`public/${name} is missing`);
      continue;
    }
    const html = read(file);

    for (const video of help.content.HELP_VIDEOS) {
      if (!html.includes(`id="video-${video.id}"`)) {
        problems.push(`public/${name} does not show the walkthrough "${video.id}"`);
      }
    }
    for (const page of help.content.WIKI_PAGES) {
      if (!html.includes(`${help.content.WIKI_BASE}/${page.file}`)) {
        problems.push(`public/${name} does not link to the wiki page "${page.file}"`);
      }
    }

    // What the page loads: every file it names must be there, and nothing comes from elsewhere.
    for (const [, target] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^[a-z]+:/i.test(target) || target.startsWith('#') || target.startsWith('//')) continue;
      const local = target.split('#')[0].split('?')[0];
      if (local === '') continue;
      if (!exists(path.join(root, PUBLIC_DIR, local))) {
        problems.push(`public/${name} loads "${target}", which is not in public/`);
      }
    }
    for (const [player] of html.matchAll(/<video[\s\S]*?<\/video>/g)) {
      for (const [, src] of player.matchAll(/(?:src|poster)="([^"]+)"/g)) {
        if (/^[a-z]+:/i.test(src)) problems.push(`public/${name} loads a video from "${src}"`);
      }
    }
    if (/<script/i.test(html)) problems.push(`public/${name} carries a script; the manual is static`);
    if (locale === 'de' && !html.includes('lang="de"')) problems.push('public/hilfe.html does not say it is German');
  }
  return problems;
}

/** --- The help in the workbench ------------------------------------------------ */

/** The page of the help and the part that serves it. */
const TAB_PARTS = {
  shortcuts: 'HelpShortcutsTab',
  formulas: 'HelpFormulasTab',
  videos: 'HelpVideosTab',
  glossary: 'HelpGlossaryTab',
};

/** The help center, its pages, the door that opens it and the catalogue it speaks with. */
export function appDrift(root, help) {
  const problems = [];
  const modal = path.join(root, 'src/components/help/HelpCenterModal.tsx');
  const dialogs = path.join(root, 'src/components/WorkbenchDialogs.tsx');
  const app = path.join(root, 'src/App.tsx');
  const deepLink = path.join(root, 'src/hooks/useHelpDeepLink.ts');
  const topBar = path.join(root, 'src/components/TopBar.tsx');

  for (const file of [modal, dialogs, app, deepLink, topBar]) {
    if (!exists(file)) {
      problems.push(`${path.relative(root, file)} is missing`);
    }
  }
  if (problems.length > 0) return problems;

  const modalSource = read(modal);
  for (const tab of help.content.HELP_TABS) {
    // The first page stands in the branch that catches the rest; every other has its own.
    const named = modalSource.includes(`case '${tab.id}'`);
    const isDefault = tab.id === help.content.DEFAULT_HELP_TAB && modalSource.includes('default:');
    if (!named && !isDefault) problems.push(`The help center does not know the page "${tab.id}"`);
    const part = TAB_PARTS[tab.id];
    if (!part || !modalSource.includes(part)) {
      problems.push(`The help center does not serve the page "${tab.id}" with its own part`);
    }
    if (part && !exists(path.join(root, 'src/components/help', `${part}.tsx`))) {
      problems.push(`src/components/help/${part}.tsx is missing`);
    }
  }
  if (!read(dialogs).includes('HelpCenterModal')) problems.push('The workbench does not open the help center');
  if (!read(app).includes('useHelpDeepLink')) problems.push('The workbench does not read the help from the address');
  if (!read(deepLink).includes('isHelpTab')) problems.push('The deep link does not know the pages of the help');
  if (!read(topBar).includes('onToggleHelp')) problems.push('The top bar has no door to the help');

  // The catalogue of the help speaks in both languages.
  const german = Object.keys(help.catalogues.de).filter((key) => key.startsWith('help.'));
  const english = new Set(Object.keys(help.catalogues.en));
  for (const key of german) {
    if (!english.has(key)) problems.push(`The catalogue of the help has "${key}" in German, but not in English`);
  }
  for (const key of Object.keys(help.catalogues.en).filter((entry) => entry.startsWith('help.'))) {
    if (!german.includes(key)) problems.push(`The catalogue of the help has "${key}" in English, but not in German`);
  }
  return problems;
}

/** --- The paths and the secrets ------------------------------------------------ */

/** The shapes a secret takes, and the way home of a machine. */
const SECRETS = [
  /-----BEGIN (?:RSA |OPENSSH |EC |PGP )?PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bghp_[A-Za-z0-9]{36}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{22,}\b/,
  /\bsk-[A-Za-z0-9]{20,}\b/,
  /\bAIza[0-9A-Za-z\-_]{35}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
];
const MACHINE_PATH = /(^|[\s"'(=`])\/(?:home|Users|root|mnt|media|opt\/[\w-]+)\//;

/**
 * What must not be written down: the way home of a machine and anything that unlocks a
 * door. Only what ships to a user is read — the tools of the repository may name a path.
 */
export function hygieneDrift(root) {
  const problems = [];
  for (const area of ['src', PUBLIC_DIR, WIKI_DIR]) {
    for (const file of filesUnder(root, area, (name) => /\.(ts|tsx|css|md|html|json)$/.test(name))) {
      read(path.join(root, file))
        .split('\n')
        .forEach((line, index) => {
          if (MACHINE_PATH.test(line)) problems.push(`${file}:${index + 1}: names a path of a machine`);
          for (const shape of SECRETS) {
            if (shape.test(line)) problems.push(`${file}:${index + 1}: carries something that looks like a secret`);
          }
        });
    }
  }
  return problems;
}
