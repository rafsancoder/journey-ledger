/** The demo video and what it shows. Regenerate with `npm run demo:video` (docs/DEMO_VIDEO.md). */
export const DEMO = {
  src: '/media/journeyledger-demo.webm',
  poster: '/media/journeyledger-demo-poster.jpg',
  durationLabel: '0:43',
  detail: '1920×1080 · WebM (VP9) · 2.9 MB · with voice-over',
} as const;

/** The same story as the video, in words, for people who cannot or do not want to watch it. */
export const DEMO_TRANSCRIPT: readonly { time: string; text: string }[] = [
  {
    time: '0:00',
    text: 'JourneyLedger turns every user journey into evidence. It runs entirely on your own computer.',
  },
  {
    time: '0:06',
    text: 'Define the steps. Open a page, click Start, and check for the text, Task complete.',
  },
  { time: '0:14', text: 'Run the journey. Chromium executes every step for real.' },
  { time: '0:18', text: 'Inspect the evidence. A screenshot is saved for every step.' },
  {
    time: '0:24',
    text: 'Compare saved results. Here are Run A and Run B, recorded before and after the page’s look changed.',
  },
  {
    time: '0:31',
    text: 'Export the report as an offline package, with HTML and images.',
  },
  {
    time: '0:37',
    text: 'Open the app, or follow the setup guide, and turn your own journeys into evidence.',
  },
];

export const LINKS = {
  repository: 'https://github.com/rafsancoder/journey-ledger',
  docs: 'https://github.com/rafsancoder/journey-ledger#readme',
} as const;
