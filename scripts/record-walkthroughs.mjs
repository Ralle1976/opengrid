#!/usr/bin/env node
/**
 * scripts/record-walkthroughs.mjs — records the walkthroughs of the help.
 *
 * Serves the built app (dist/) and drives it through the scenarios in scripts/walkthroughs, in
 * a browser of its own for each: the interface in German, nothing kept from the run before. A
 * scenario becomes public/videos/<number>-<id>.webm and .mp4, with a poster and its captions as
 * WebVTT in German and English. What was written goes into src/help/videoManifest.json, which
 * the help of the app and the drift gate read.
 *
 *   --only=1,3    record these walkthroughs alone and leave the others as they are
 *   --stills      write a picture of every step into artifacts/walkthrough-stills
 *
 * Run `npm run build` first: the recording shows the bundle, not the development server.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARTIFACTS_DIR, check, collectPageErrors, launchChromium, openApp, startServer } from './lib/harness.mjs';
import { startRecording } from './lib/recorder.mjs';
import { encodeWalkthrough, probe, vttCues, webvtt, writePoster } from './lib/videoEncode.mjs';
import { loadScenarios } from './lib/walkthroughList.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4187;
// What the site serves: the path in the manifest has no "public/" in it.
const VIDEOS = 'videos';
const MANIFEST = 'src/help/videoManifest.json';

/** The frame that stands at a moment of the recording. */
const frameAt = (frames, at) => frames.reduce((best, frame) => (frame.at <= at && frame.at > best.at ? frame : best), frames[0]);

async function recordOne(browser, baseUrl, scenario, stills) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'de-DE', acceptDownloads: true });
  await context.addInitScript(() => {
    window.localStorage.setItem('opengrid:locale', 'de');
  });
  const page = await context.newPage();
  const errors = collectPageErrors(page);
  await openApp(page, baseUrl);

  const rec = await startRecording(page);
  await rec.wait(500);
  let posterAt = null;
  try {
    await scenario.run(page, rec, { namePoster: () => (posterAt = rec.clock()) });
  } catch (error) {
    // What the sheet showed when a step went wrong, for the one who wrote the scenario.
    const file = path.join(ARTIFACTS_DIR, 'walkthrough-stills', `${scenario.id}-failure.png`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file });
    await context.close();
    throw new Error(`${scenario.id}: ${error.message} (see ${path.relative(root, file)})`);
  }
  const recording = await rec.stop();
  check(errors.length === 0, `${scenario.id}: the page reported ${errors.join(' | ')}`);
  await context.close();

  if (stills) {
    const dir = path.join(ARTIFACTS_DIR, 'walkthrough-stills', scenario.id);
    fs.mkdirSync(dir, { recursive: true });
    recording.steps.forEach((step, index) => {
      const until = recording.steps[index + 1]?.at ?? recording.duration;
      const shown = frameAt(recording.frames, step.at + 0.75 * (until - step.at));
      fs.copyFileSync(shown.file, path.join(dir, `${String(index + 1).padStart(2, '0')}.jpg`));
    });
    fs.writeFileSync(path.join(dir, 'steps.json'), JSON.stringify(recording.steps, null, 2));
  }
  return { recording, posterAt };
}

async function main() {
  const only = (process.argv.find((arg) => arg.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
  const stills = process.argv.includes('--stills');
  check(fs.existsSync(path.join(root, 'dist/index.html')), 'dist/ is missing: run `npm run build` before recording');
  const scenarios = await loadScenarios();

  const server = await startServer('preview', PORT);
  const browser = await launchChromium();
  const tracks = [];
  try {
    for (const scenario of Object.values(scenarios)) {
      if (only.length > 0 && !only.includes(String(scenario.number))) continue;
      process.stdout.write(`[walkthroughs] ${scenario.number}. ${scenario.id} … `);
      const started = Date.now();
      const { recording, posterAt } = await recordOne(browser, server.baseUrl, scenario, stills);
      const base = `${String(scenario.number).padStart(2, '0')}-${scenario.id}`;
      const target = path.join(root, 'public', VIDEOS, base);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const encoded = await encodeWalkthrough(recording, target);
      await writePoster(frameAt(recording.frames, posterAt ?? recording.duration * 0.4).file, `${target}.jpg`);
      for (const lang of ['de', 'en']) {
        const text = webvtt(recording.steps, encoded.duration, lang);
        fs.writeFileSync(`${target}.${lang}.vtt`, text);
        check(vttCues(text).length === recording.steps.length, `${base}: the ${lang} captions lost a step`);
      }
      const webm = await probe(`${target}.webm`);
      const mp4 = await probe(`${target}.mp4`);
      check(webm.width === 1280 && webm.height === 720 && mp4.width === 1280, `${base}: the picture is ${mp4.width}x${mp4.height}`);
      tracks.push({
        id: scenario.id,
        file: `${VIDEOS}/${base}`,
        poster: `${VIDEOS}/${base}.jpg`,
        ...encoded,
        captions: { de: `${VIDEOS}/${base}.de.vtt`, en: `${VIDEOS}/${base}.en.vtt` },
        steps: recording.steps.map((step) => ({ at: Math.round(step.at * 10) / 10, en: step.en, de: step.de })),
      });
      console.log(
        `${encoded.duration}s, ${recording.frames.length} frames, ${recording.steps.length} steps, ` +
          `${Math.round(encoded.bytes.mp4 / 1024)} + ${Math.round(encoded.bytes.webm / 1024)} KiB, ${Math.round((Date.now() - started) / 1000)}s`
      );
      fs.rmSync(recording.dir, { recursive: true, force: true });
      // The manifest is written after every walkthrough, not at the end: a recording that takes
      // two minutes must not be lost because the one after it went wrong.
      writeManifest(root, tracks);
    }
  } finally {
    await browser.close();
    server.stop();
  }
  check(tracks.length > 0, `No walkthrough has the number ${only.join(', ')}`);
  writeManifest(root, tracks);
}

/**
 * Writes what was recorded into the manifest, beside the tracks that were there before.
 * A walkthrough that is recorded again takes the place of the one it replaces.
 */
export function writeManifest(root, tracks) {
  const manifestFile = path.join(root, MANIFEST);
  const before = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const kept = before.videos.filter((track) => !tracks.some((newOne) => newOne.id === track.id));
  const videos = [...kept, ...tracks].sort((a, b) => a.file.localeCompare(b.file));
  fs.writeFileSync(manifestFile, `${JSON.stringify({ ...before, videos }, null, 2)}\n`);
  console.log(`[walkthroughs] wrote ${MANIFEST} (${videos.length} tracks)`);
  return videos;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
