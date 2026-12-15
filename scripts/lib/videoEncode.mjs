/**
 * scripts/lib/videoEncode.mjs — turns the frames of a recording into the two files of a
 * walkthrough, with ffmpeg, and writes what belongs beside them.
 *
 * Both files carry the same pictures and a silent track, so every player shows the same
 * controls whether it opens the WebM or the MP4. The captions are part of the pixels (German,
 * from the recording) and lie beside the files as WebVTT in German and English.
 */

import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const FPS = 25;
const SILENCE = ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'];

const stamp = (seconds) => {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const pad = (value, size = 2) => String(value).padStart(size, '0');
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
};

/** The list ffmpeg reads: every frame and how long it stays, up to the end of the recording. */
export function frameList(frames, duration) {
  const lines = ['ffconcat version 1.0'];
  // The last file has to be named twice for the demultiplexer to give it its duration.
  const shown = [...frames, frames[frames.length - 1]];
  for (const [index, frame] of shown.entries()) {
    const next = frames[index + 1];
    const until = next ? Math.min(next.at, duration) : duration;
    lines.push(`file '${path.resolve(frame.file)}'`, `duration ${Math.max(1 / 120, until - frame.at).toFixed(5)}`);
  }
  return lines.join('\n') + '\n';
}

async function ffmpeg(args) {
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 16 * 1024 * 1024 });
}

/** Encodes the frames as one file; `video` names the codec pair of the container. */
async function encode(listFile, duration, out, video) {
  const common = ['-f', 'concat', '-safe', '0', '-i', listFile, ...SILENCE, '-t', duration.toFixed(3), '-vf', `fps=${FPS},format=yuv420p`];
  const codecs =
    video === 'mp4'
      ? ['-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-profile:v', 'high', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '48k']
      : ['-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-row-mt', '1', '-cpu-used', '2', '-c:a', 'libopus', '-b:a', '48k'];
  await ffmpeg([...common, ...codecs, out]);
}

/** What ffprobe says of a file: its length and the size of its picture. */
export async function probe(file) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height', '-of', 'json', file,
  ]);
  const found = JSON.parse(stdout);
  const picture = found.streams.find((stream) => stream.codec_type === 'video');
  return {
    duration: Number(found.format.duration),
    width: picture.width,
    height: picture.height,
    codecs: found.streams.map((stream) => stream.codec_name).sort().join(','),
  };
}

/** A still of the recording as a JPEG, for the card of the walkthrough; `at` picks the frame. */
export async function writePoster(frame, out) {
  await ffmpeg(['-i', frame, '-vf', 'scale=960:-2', '-q:v', '4', '-frames:v', '1', out]);
}

/** The captions of a walkthrough as a WebVTT file: one cue per step, each until the next. */
export function webvtt(steps, duration, lang) {
  const cues = steps.map((step, index) => {
    const until = steps[index + 1] ? steps[index + 1].at : duration;
    return `${stamp(step.at)} --> ${stamp(until)}\n${step[lang]}`;
  });
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/** The text of the cues of a WebVTT file, without their times. */
export function vttCues(text) {
  return text
    .split(/\r?\n\r?\n/)
    .slice(1)
    .map((block) => block.split(/\r?\n/).slice(1).join('\n').trim())
    .filter(Boolean);
}

export const bytesOf = (file) => fs.statSync(file).size;
export const sha256Of = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/**
 * Writes the two files of a walkthrough from the frames of its recording. Returns what the
 * manifest holds for it.
 */
export async function encodeWalkthrough(recording, target) {
  const listFile = path.join(recording.dir, 'frames.txt');
  fs.writeFileSync(listFile, frameList(recording.frames, recording.duration));
  const files = { mp4: `${target}.mp4`, webm: `${target}.webm` };
  for (const format of Object.keys(files)) await encode(listFile, recording.duration, files[format], format);
  const probed = await probe(files.mp4);
  return {
    duration: Math.round(probed.duration * 10) / 10,
    width: probed.width,
    height: probed.height,
    bytes: { mp4: bytesOf(files.mp4), webm: bytesOf(files.webm) },
    sha256: { mp4: sha256Of(files.mp4), webm: sha256Of(files.webm) },
  };
}
