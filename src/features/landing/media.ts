/** The demo video and what it shows. Regenerate with `npm run demo:video` (docs/DEMO_VIDEO.md). */
export const DEMO = {
  src: '/media/journeyledger-demo.webm',
  poster: '/media/journeyledger-demo-poster.jpg',
  durationLabel: '0:42',
  detail: '1920×1080 · WebM (VP9) · 2.4 MB · no sound',
} as const;

/** The same story as the video, in words, for people who cannot or do not want to watch it. */
export const DEMO_TRANSCRIPT: readonly { time: string; text: string }[] = [
  {
    time: '0:00',
    text: 'JourneyLedger turns every user journey into evidence. This is its welcome page.',
  },
  {
    time: '0:07',
    text: 'Define the steps: a saved journey opens a page, clicks the Start button and checks the text “Task complete”.',
  },
  {
    time: '0:13',
    text: 'Run the journey: pressing Run journey executes the steps in Chromium and the run page shows the recorded result.',
  },
  { time: '0:17', text: 'Inspect the evidence: a screenshot is saved for every step.' },
  {
    time: '0:23',
    text: 'Compare saved results: Run A and Run B of the same journey side by side, recorded before and after the demo page’s look changed.',
  },
  {
    time: '0:31',
    text: 'Export the report: the pair becomes an offline report with HTML, Markdown and images, which can be previewed or downloaded.',
  },
  {
    time: '0:37',
    text: 'Back on the welcome page: open the app, or follow the setup guide.',
  },
];

export const LINKS = {
  repository: 'https://github.com/rafsancoder/journey-ledger',
  docs: 'https://github.com/rafsancoder/journey-ledger#readme',
} as const;
