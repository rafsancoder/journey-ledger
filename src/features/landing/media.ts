/** The demo video and what it shows. Regenerate with `npm run demo:video` (docs/DEMO_VIDEO.md). */
export const DEMO = {
  src: '/media/journeyledger-demo.webm',
  poster: '/media/journeyledger-demo-poster.jpg',
  captions: '/media/journeyledger-demo.vtt',
  durationLabel: '0:43',
  detail: '1920×1080 · WebM (VP9) · 3.0 MB · with voice-over',
} as const;

/** The same story as the video, in words, for people who cannot or do not want to watch it. */
export const DEMO_TRANSCRIPT: readonly { time: string; text: string }[] = [
  { time: '0:00', text: 'JourneyLedger turns every user journey into evidence.' },
  { time: '0:05', text: 'Your workspace lists recent runs, and what needs attention.' },
  {
    time: '0:09',
    text: 'Define the steps. Open a page, click Start, and check for the text, Task complete.',
  },
  { time: '0:15', text: 'Run the journey. Chromium executes every step for real.' },
  { time: '0:20', text: 'Inspect the evidence. A screenshot is saved for every step.' },
  {
    time: '0:25',
    text: 'Compare saved results. Here are Run A and Run B, recorded before and after the page’s look changed.',
  },
  {
    time: '0:32',
    text: 'Export the report as an offline package, with HTML and images.',
  },
  {
    time: '0:38',
    text: 'Open the app, or follow the setup guide, and turn your own journeys into evidence.',
  },
];

/** The repository is public (MIT). The public site build allows exactly this address in its files. */
export const REPO_URL = 'https://github.com/rafsancoder/journey-ledger';
export const LINKS = {
  repository: REPO_URL,
  docs: `${REPO_URL}#readme`,
  /** GitHub builds this archive of the current code; no sign-in is needed to download it. */
  zip: `${REPO_URL}/archive/refs/heads/main.zip`,
} as const;

/**
 * True in the build made by `npm run build:site`: a public copy of the welcome page only. It has no
 * app behind it and no link to the (private) repository.
 */
export const isPublicSite = (): boolean => import.meta.env.VITE_PUBLIC_SITE === 'true';

/** Real captures of the app on the synthetic demo site (provenance: docs/images/day25/README.md). */
export const GALLERY: readonly {
  id: string;
  src: string;
  title: string;
  caption: string;
  alt: string;
}[] = [
  {
    id: 'overview',
    src: '/media/gallery/overview.jpg',
    title: 'Overview',
    caption:
      'Recent runs show each journey’s result and its accessibility scan in separate columns, and “Needs attention” lists what to open next.',
    alt: 'The JourneyLedger Overview page: four summary cards, a table of recent runs and a Needs attention panel.',
  },
  {
    id: 'visual-changes',
    src: '/media/gallery/visual-changes.jpg',
    title: 'Visual Changes',
    caption:
      'The saved screenshot of every step with its own review state. One step is marked changed. Nothing is approved automatically.',
    alt: 'The Visual Changes page: tabs for screenshots to review, saved comparisons and approved baselines, with thumbnails of each step.',
  },
  {
    id: 'accessibility',
    src: '/media/gallery/accessibility.jpg',
    title: 'Accessibility',
    caption:
      '“Scan completed” only says the scan ran. The findings sit beside it, counted in rules and node entries, and a passed journey can still have findings.',
    alt: 'The Accessibility page: two scanned runs, each with the journey result, rules with violations and rules to review manually.',
  },
  {
    id: 'reports',
    src: '/media/gallery/reports.jpg',
    title: 'Reports',
    caption:
      'A frozen copy of one run’s evidence, to preview or download. Opening a report never runs a journey again.',
    alt: 'The Reports page: one ready report with Preview, Download and Open the run buttons.',
  },
];

/** The separate results JourneyLedger reports, with what each one does not prove. */
export const CHECKS: readonly {
  title: string;
  question: string;
  text: string;
  limit: string;
}[] = [
  {
    title: 'Journey result',
    question: 'Did every step of the journey run and pass?',
    text: 'The steps you wrote (open a page, click, fill, expect some text) are run in a real browser, and each one is recorded as passed or failed with its own message.',
    limit: 'that the page looks right or is accessible.',
  },
  {
    title: 'Visual change',
    question: 'Does a saved screenshot differ from the approved one?',
    text: 'Each step’s screenshot is compared with a baseline you approved. Changed, unchanged and not yet reviewed are kept apart, and nothing is approved for you.',
    limit: 'that a change is a bug. A person decides.',
  },
  {
    title: 'Accessibility scan',
    question: 'Did an automated scan find problems on the page?',
    text: 'A scan reports rules with violations and the page elements involved, as separate counts. A scan that did not run is shown as not run, never as zero findings.',
    limit: 'that the page is fully accessible. Automated scans cover only part of it.',
  },
  {
    title: 'Evidence',
    question: 'Is the proof saved and complete?',
    text: 'Screenshots and results are stored on your computer and can be frozen into a report to preview or download. A missing screenshot is shown as missing.',
    limit: 'anything about the product itself. It only shows what was recorded.',
  },
];
