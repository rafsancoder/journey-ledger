import type { DemoFinding, DemoJourney, DemoRun, DemoVisualChange } from './types';

/**
 * STATIC DEMONSTRATION DATA.
 *
 * Invented for Day 2 so the interface has something to render. No browser, screenshot
 * comparison or accessibility scan produced any of it. The "Demo Shop" project is a
 * fictional, synthetic application; there is no personal or sensitive data here.
 */

export const DEMO_PROJECT = 'Demo Shop';

export const demoJourneys: readonly DemoJourney[] = [
  { id: 'j1', name: 'Browse catalogue', project: DEMO_PROJECT, latestStatus: 'passed' },
  { id: 'j2', name: 'Add item to cart', project: DEMO_PROJECT, latestStatus: 'passed' },
  { id: 'j3', name: 'Checkout as guest', project: DEMO_PROJECT, latestStatus: 'failed' },
  {
    id: 'j4',
    name: 'Search for a product',
    project: DEMO_PROJECT,
    latestStatus: 'passed',
  },
  { id: 'j5', name: 'Contact form', project: DEMO_PROJECT, latestStatus: 'passed' },
  { id: 'j6', name: 'View order history', project: 'Demo Admin', latestStatus: 'failed' },
  {
    id: 'j7',
    name: 'Update delivery address',
    project: 'Demo Admin',
    latestStatus: 'passed',
  },
  {
    id: 'j8',
    name: 'Newsletter sign-up',
    project: DEMO_PROJECT,
    latestStatus: 'not-run',
  },
];

export const demoRuns: readonly DemoRun[] = [
  {
    id: 'r1',
    testName: 'Checkout as guest',
    project: DEMO_PROJECT,
    status: 'failed',
    browser: 'Chromium',
    executedAt: '2026-12-10T14:32:00Z',
    durationMs: 48_200,
  },
  {
    id: 'r2',
    testName: 'Browse catalogue',
    project: DEMO_PROJECT,
    status: 'passed',
    browser: 'Chromium',
    executedAt: '2026-12-10T14:30:00Z',
    durationMs: 12_400,
  },
  {
    id: 'r3',
    testName: 'Add item to cart',
    project: DEMO_PROJECT,
    status: 'passed',
    browser: 'Chromium',
    executedAt: '2026-12-10T14:29:00Z',
    durationMs: 19_850,
  },
  {
    id: 'r4',
    testName: 'View order history',
    project: 'Demo Admin',
    status: 'failed',
    browser: 'Chromium',
    executedAt: '2026-12-09T09:15:00Z',
    durationMs: 31_070,
  },
  {
    id: 'r5',
    testName: 'Search for a product',
    project: DEMO_PROJECT,
    status: 'passed',
    browser: 'Chromium',
    executedAt: '2026-12-09T09:12:00Z',
    durationMs: 8_900,
  },
  {
    id: 'r6',
    testName: 'Newsletter sign-up',
    project: DEMO_PROJECT,
    status: 'not-run',
    browser: 'Chromium',
    executedAt: '2026-12-08T16:40:00Z',
    durationMs: 0,
  },
];

export const demoFindings: readonly DemoFinding[] = [
  {
    id: 'f1',
    title: 'Form input is missing a visible label',
    severity: 'critical',
    page: '/checkout',
    status: 'open',
  },
  {
    id: 'f2',
    title: 'Text contrast is below the recommended ratio',
    severity: 'serious',
    page: '/catalogue',
    status: 'in-review',
  },
  {
    id: 'f3',
    title: 'Image has no alternative text',
    severity: 'serious',
    page: '/',
    status: 'open',
  },
  {
    id: 'f4',
    title: 'Page has two main landmarks',
    severity: 'moderate',
    page: '/orders',
    status: 'resolved',
  },
  {
    id: 'f5',
    title: 'Link text is not descriptive',
    severity: 'minor',
    page: '/contact',
    status: 'open',
  },
];

export const demoVisualChanges: readonly DemoVisualChange[] = [
  {
    id: 'v1',
    journey: 'Browse catalogue',
    viewport: 'Desktop',
    description: 'Promotional banner moved above the product grid.',
  },
  {
    id: 'v2',
    journey: 'Checkout as guest',
    viewport: 'Mobile',
    description: 'Order summary now collapses under the payment form.',
  },
  {
    id: 'v3',
    journey: 'Contact form',
    viewport: 'Desktop',
    description: 'Submit button changed from outlined to filled.',
  },
];
