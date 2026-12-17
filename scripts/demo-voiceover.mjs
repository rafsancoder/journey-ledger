/* global AudioContext, MediaRecorder */
// Adds the narration to the demo video (Day 22):  npm run demo:voiceover
//   node scripts/demo-voiceover.mjs [--dir public/media]
//
// Reads  <dir>/journeyledger-demo-silent.webm  and  <dir>/journeyledger-demo.json  (chapter times), speaks
// one line per chapter with the offline Windows speech engine (System.Speech, voice "Microsoft Zira
// Desktop"; nothing is sent anywhere), lays the lines on one timeline, encodes it to Opus with Chromium's
// MediaRecorder, and joins it to the untouched video with the ffmpeg that Playwright installed (stream
// copy, no re-encode of the picture). Writes <dir>/journeyledger-demo.webm and the narration text.
// Windows only (the speech engine). Needs: npm run browser:install.
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2);
const di = argv.indexOf('--dir');
const DIR = path.resolve(
  di >= 0 && argv[di + 1] ? argv[di + 1] : path.join(ROOT, 'public', 'media'),
);
const NAME = 'journeyledger-demo';
const vi = argv.indexOf('--voice');
const PIPER_DIR = path.join(ROOT, '.cache', 'piper');
// --voice ryan | lessac  uses Piper (free offline neural voices, see docs/DEMO_VIDEO.md); --voice windows uses the built-in engine.
const CHOICE =
  vi >= 0 && argv[vi + 1]
    ? argv[vi + 1]
    : existsSync(path.join(PIPER_DIR, 'piper', 'piper.exe'))
      ? 'ryan'
      : 'windows';
const PIPER_VOICES = { ryan: 'en_US-ryan-high', lessac: 'en_US-lessac-high' };
const VOICE =
  CHOICE === 'windows' ? 'Microsoft Zira Desktop' : `Piper ${PIPER_VOICES[CHOICE]}`;
const OFFSET = 0.35; // seconds after a chapter starts

/** What is spoken in each chapter. Keep each line shorter than its chapter (the script checks). */
export const NARRATION = {
  intro: 'JourneyLedger turns every user journey into evidence.',
  overview: 'Your workspace lists recent runs, and what needs attention.',
  define:
    'Define the steps. Open a page, click Start, and check for the text, Task complete.',
  run: 'Run the journey. Chromium executes every step for real.',
  evidence: 'Inspect the evidence. A screenshot is saved for every step.',
  compare:
    'Compare saved results. Here are Run A and Run B, recorded before and after the page’s look changed.',
  export: 'Export the report as an offline package, with HTML and images.',
  outro:
    'Open the app, or follow the setup guide, and turn your own journeys into evidence.',
};

if (process.platform !== 'win32') {
  console.error('The voice-over uses the Windows speech engine; run this on Windows.');
  process.exit(2);
}

function findFfmpeg() {
  const bases = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright'),
  ].filter(Boolean);
  for (const b of bases) {
    if (!existsSync(b)) continue;
    for (const d of readdirSync(b)) {
      if (!d.startsWith('ffmpeg-')) continue;
      for (const f of readdirSync(path.join(b, d)))
        if (/^ffmpeg(-[a-z0-9]+)?(\.exe)?$/.test(f)) return path.join(b, d, f);
    }
  }
  throw new Error('Playwright ffmpeg not found. Run: npm run browser:install');
}

function speak(text, file) {
  if (CHOICE !== 'windows') {
    const model = path.join(PIPER_DIR, `${PIPER_VOICES[CHOICE]}.onnx`);
    const r = spawnSync(
      path.join(PIPER_DIR, 'piper', 'piper.exe'),
      [
        '--model',
        model,
        '--output_file',
        file,
        '--length_scale',
        '1.0',
        '--sentence_silence',
        '0.25',
      ],
      { input: text, encoding: 'utf8' },
    );
    if (r.status !== 0) throw new Error(`piper failed: ${r.stderr}`);
    return;
  }
  const script =
    'Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ' +
    `$s.SelectVoice('${VOICE}'); $s.Rate = 1; $s.SetOutputToWaveFile($env:JL_OUT); $s.Speak($env:JL_TEXT); $s.Dispose()`;
  const r = spawnSync(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { env: { ...process.env, JL_OUT: file, JL_TEXT: text }, encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(`speech synthesis failed: ${r.stderr}`);
}

/** Minimal PCM WAV reader (16-bit mono or stereo). */
function readWav(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF') throw new Error('not a WAV file');
  let pos = 12;
  let fmt;
  let data;
  while (pos + 8 <= b.length) {
    const id = b.toString('ascii', pos, pos + 4);
    const size = b.readUInt32LE(pos + 4);
    if (id === 'fmt ')
      fmt = {
        format: b.readUInt16LE(pos + 8),
        channels: b.readUInt16LE(pos + 10),
        rate: b.readUInt32LE(pos + 12),
        bits: b.readUInt16LE(pos + 22),
      };
    if (id === 'data') data = b.subarray(pos + 8, pos + 8 + size);
    pos += 8 + size + (size % 2);
  }
  if (!fmt || !data || fmt.format !== 1 || fmt.bits !== 16)
    throw new Error('unsupported WAV format');
  const frames = data.length / 2 / fmt.channels;
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++)
      sum += data.readInt16LE((i * fmt.channels + c) * 2);
    mono[i] = sum / fmt.channels / 32768;
  }
  return { rate: fmt.rate, samples: mono };
}

const info = JSON.parse(readFileSync(path.join(DIR, `${NAME}.json`), 'utf8'));
const silent = path.join(DIR, `${NAME}-silent.webm`);
if (!existsSync(silent))
  throw new Error(`Missing ${silent}. Run npm run demo:video first.`);
const work = mkdtempSync(path.join(os.tmpdir(), 'jl-voice-'));
let browser;
try {
  const chapters = info.chapters;
  const ends = chapters.map((c, i) => chapters[i + 1]?.at ?? info.durationSeconds);
  const clips = [];
  const problems = [];
  chapters.forEach((c, i) => {
    const text = NARRATION[c.name];
    if (!text) throw new Error(`No narration for chapter "${c.name}"`);
    const file = path.join(work, `${c.name}.wav`);
    speak(text, file);
    const wav = readWav(file);
    const start = c.at + OFFSET;
    const length = wav.samples.length / wav.rate;
    if (start + length > ends[i] - 0.1)
      problems.push(
        `Narration for "${c.name}" is ${length.toFixed(1)} s but the chapter has ${(ends[i] - start).toFixed(1)} s. Shorten the line or lengthen the chapter.`,
      );
    clips.push({ name: c.name, text, start, length, wav });
  });
  for (const c of clips)
    console.log(
      `${c.name}: ${c.length.toFixed(1)} s of ${(ends[chapters.findIndex((x) => x.name === c.name)] - c.start).toFixed(1)} s`,
    );
  if (problems.length) throw new Error(problems.join('\n'));
  const rate = clips[0].wav.rate;
  if (clips.some((c) => c.wav.rate !== rate))
    throw new Error('voice clips have different sample rates');
  const track = new Float32Array(Math.ceil((info.durationSeconds + 0.2) * rate));
  for (const c of clips) track.set(c.wav.samples, Math.round(c.start * rate));
  // Level the whole track to a peak of 0.8 so no voice clips and quiet voices are not too quiet.
  let peak = 0;
  for (const v of track) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < track.length; i++) track[i] *= 0.8 / peak;

  // Encode to Opus in Chromium (real time: the track plays once into a MediaRecorder).
  browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage();
  await page.goto('about:blank');
  const base64 = await page.evaluate(
    async ({ samples, rate: sr }) => {
      const ctx = new AudioContext({ sampleRate: sr });
      await ctx.resume();
      const buffer = ctx.createBuffer(1, samples.length, sr);
      buffer.copyToChannel(Float32Array.from(samples), 0);
      const dest = ctx.createMediaStreamDestination();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(dest);
      const recorder = new MediaRecorder(dest.stream, {
        mimeType: 'audio/webm;codecs=opus',
        audioBitsPerSecond: 56000,
      });
      const chunks = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const stopped = new Promise((r) => (recorder.onstop = r));
      recorder.start(250);
      source.start();
      await new Promise((r) => (source.onended = r));
      await new Promise((r) => setTimeout(r, 300));
      recorder.stop();
      await stopped;
      const blob = new Blob(chunks, { type: 'audio/webm' });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000)
        s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    },
    { samples: Array.from(track), rate },
  );
  await browser.close();
  browser = undefined;
  const audioFile = path.join(work, 'narration.webm');
  writeFileSync(audioFile, Buffer.from(base64, 'base64'));

  const out = path.join(DIR, `${NAME}.webm`);
  const mux = spawnSync(
    findFfmpeg(),
    [
      '-y',
      '-loglevel',
      'error',
      '-i',
      silent,
      '-i',
      audioFile,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c',
      'copy',
      out,
    ],
    { encoding: 'utf8' },
  );
  if (mux.status !== 0) throw new Error(`joining audio and video failed: ${mux.stderr}`);

  const stamp = (s) => {
    const ms = Math.round(s * 1000);
    const p = (n, w = 2) => String(n).padStart(w, '0');
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`;
  };
  const vtt = `WEBVTT\n\n${clips.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.start + c.length)}\n${c.text}\n`).join('\n')}`;
  writeFileSync(path.join(DIR, `${NAME}.vtt`), vtt);

  const next = {
    ...info,
    bytes: statSync(out).size,
    narration: {
      voice: `${VOICE} (offline, runs on this computer)`,
      codec: 'Opus',
      lines: clips.map((c) => ({
        chapter: c.name,
        start: +c.start.toFixed(1),
        seconds: +c.length.toFixed(1),
        text: c.text,
      })),
    },
  };
  writeFileSync(path.join(DIR, `${NAME}.json`), `${JSON.stringify(next, null, 2)}\n`);
  console.log(JSON.stringify(next.narration, null, 2));
  console.log(`Wrote ${out} (${next.bytes} bytes)`);
} finally {
  if (browser) await browser.close().catch(() => undefined);
  rmSync(work, { recursive: true, force: true });
}
