import type {
  JourneyInput,
  Project,
  ProjectInput,
  TestJourney,
} from '../../shared/types.ts';

/**
 * Example project and journeys for the bundled demo site. This is an explicit, opt-in command
 * (`npm run demo:seed`), never run automatically, and it talks to the running service through
 * its API so it cannot race the service's own file writes.
 *
 * It only ADDS what is missing: a project with the same name and base URL, and journeys with
 * the same names, are left exactly as they are. Nothing is ever overwritten or duplicated.
 */

export const DEMO_PROJECT_NAME = 'JourneyLedger demo site';
export const DEMO_PASSING_NAME = 'Demo: start task (should pass)';
export const DEMO_MOBILE_PASSING_NAME = 'Demo: start task on mobile (should pass)';
export const DEMO_FAILING_NAME = 'Demo: wrong expected text (should fail)';
export const DEMO_A11Y_NAME =
  'Demo: accessibility page (steps pass, scan finds problems)';

const STATUS = '[data-testid="status"]';
const BUTTON = '[data-testid="start-button"]';

export function demoJourneys(projectId: string): JourneyInput[] {
  return [
    {
      projectId,
      name: DEMO_PASSING_NAME,
      description:
        'Opens the demo page, clicks the button, and waits for the delayed status message.',
      viewport: 'desktop',
      steps: [
        { type: 'navigate', path: '/' },
        { type: 'click', selector: BUTTON },
        { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
      ],
    },
    {
      projectId,
      name: DEMO_MOBILE_PASSING_NAME,
      description:
        'The same passing steps at the mobile viewport, so desktop and mobile screenshots can be compared by eye.',
      viewport: 'mobile',
      steps: [
        { type: 'navigate', path: '/' },
        { type: 'click', selector: BUTTON },
        { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
      ],
    },
    {
      projectId,
      name: DEMO_FAILING_NAME,
      description:
        'The expected text is deliberately wrong, so step 3 fails and step 4 is skipped.',
      viewport: 'mobile',
      steps: [
        { type: 'navigate', path: '/' },
        { type: 'click', selector: BUTTON },
        {
          type: 'assert-text',
          selector: STATUS,
          expectedText: 'Task finished successfully',
        },
        { type: 'click', selector: BUTTON },
      ],
    },
    {
      projectId,
      name: DEMO_A11Y_NAME,
      description:
        'Opens /a11y, which has deliberate accessibility problems. The steps pass; start a run with "Include accessibility scan" to see the findings. `npm run demo:a11y -- fixed` corrects the page.',
      viewport: 'desktop',
      steps: [
        { type: 'navigate', path: '/a11y' },
        { type: 'click', selector: BUTTON },
        { type: 'assert-text', selector: STATUS, expectedText: 'Task complete' },
      ],
    },
  ];
}

export interface SeedResult {
  projectCreated: boolean;
  journeysCreated: string[];
  journeysSkipped: string[];
}

async function call<T>(apiBase: string, method: string, path: string, body?: unknown) {
  const response = await fetch(`${apiBase}/api${path}`, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const payload = (await response.json()) as T & { error?: { message: string } };
  if (!response.ok) throw new Error(payload.error?.message ?? `HTTP ${response.status}`);
  return payload;
}

export async function seedDemo(apiBase: string, demoOrigin: string): Promise<SeedResult> {
  const projects = await call<Project[]>(apiBase, 'GET', '/projects');
  let project = projects.find(
    (p) => p.name === DEMO_PROJECT_NAME && p.baseUrl === demoOrigin,
  );
  const projectCreated = project === undefined;
  if (!project) {
    const input: ProjectInput = {
      name: DEMO_PROJECT_NAME,
      description: 'Example target bundled with JourneyLedger (npm run demo).',
      baseUrl: demoOrigin,
    };
    project = await call<Project>(apiBase, 'POST', '/projects', input);
  }

  const existing = await call<TestJourney[]>(apiBase, 'GET', '/journeys');
  const have = new Set(
    existing.filter((j) => j.projectId === project.id).map((j) => j.name),
  );
  const result: SeedResult = { projectCreated, journeysCreated: [], journeysSkipped: [] };
  for (const journey of demoJourneys(project.id)) {
    if (have.has(journey.name)) {
      result.journeysSkipped.push(journey.name);
      continue;
    }
    await call<TestJourney>(apiBase, 'POST', '/journeys', journey);
    result.journeysCreated.push(journey.name);
  }
  return result;
}
