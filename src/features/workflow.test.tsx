import { readFile } from 'node:fs/promises';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { StoreData } from '../../shared/types.ts';
import { App } from '../App';
import { goTo, settle } from '../test/helpers';
import { startTestApi, type TestApi } from '../test/apiHarness';

let api: TestApi;
beforeEach(async () => {
  api = await startTestApi();
});
afterEach(async () => {
  await settle();
  await api.dispose();
});

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const onDisk = async () => JSON.parse(await readFile(api.filePath, 'utf8')) as StoreData;

/** Throw away the whole React tree and start again, like pressing refresh. */
function refresh(hash: string) {
  cleanup();
  goTo(hash);
  return render(<App />);
}

async function createProject() {
  goTo('#/projects/new');
  render(<App />);
  type('Project name', 'Demo Shop');
  type('Base URL', 'http://localhost:3000/');
  click('Create project');
  await screen.findByText('Project "Demo Shop" created');
}

describe('Projects workflow', () => {
  it('says at once when a saved address cannot be run, and stays quiet when it can (Day 11)', async () => {
    goTo('#/projects/new');
    render(<App />);
    type('Project name', 'Demo Shop');
    type('Base URL', 'http://localhost:3000/');
    click('Create project');
    await screen.findByText('Project "Demo Shop" created');
    expect(await screen.findByText('This project cannot be run yet')).toBeTruthy();
    expect(screen.getByText(/not an approved target/)).toBeTruthy();

    cleanup();
    await api.dispose();
    api = await startTestApi({ approvedOrigins: ['http://localhost:3000'] });
    goTo('#/projects/new');
    render(<App />);
    expect(await screen.findByText(/can currently be run only against/)).toBeTruthy();
    type('Project name', 'Demo Shop');
    type('Base URL', 'http://localhost:3000/');
    click('Create project');
    await screen.findByText('Project "Demo Shop" created');
    expect(screen.queryByText('This project cannot be run yet')).toBeNull();
  });

  it('starts empty, creates a project, and lists it after a refresh', async () => {
    goTo('#/projects');
    render(<App />);
    expect(await screen.findByText('No projects yet')).toBeTruthy();

    goTo('#/projects/new');
    type('Project name', '  Demo Shop  ');
    type('Base URL', 'http://localhost:3000/');
    fireEvent.change(screen.getByLabelText(/^Description/), {
      target: { value: 'Synthetic demo app' },
    });
    click('Create project');
    expect(await screen.findByText('Project "Demo Shop" created')).toBeTruthy();

    refresh('#/projects');
    expect(await screen.findByText('Demo Shop')).toBeTruthy();
    expect(screen.getByText('http://localhost:3000')).toBeTruthy(); // normalised, no trailing slash
    expect(screen.getByText('Synthetic demo app')).toBeTruthy();
    expect(screen.getByText(/0 journeys/)).toBeTruthy();
    expect((await onDisk()).projects).toHaveLength(1);
  });

  it('shows field errors beside the fields, keeps the input, and does not call the server', async () => {
    goTo('#/projects/new');
    render(<App />);
    type('Project name', '   ');
    type('Base URL', 'https://example.com');
    click('Create project');

    const name = screen.getByLabelText('Project name');
    const url = screen.getByLabelText('Base URL');
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Project name is required.')).toBeTruthy();
    expect(url.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(/Only local targets are allowed/)).toBeTruthy();
    expect(url.getAttribute('aria-describedby')).toContain('-error');
    expect((url as HTMLInputElement).value).toBe('https://example.com');
    expect(document.activeElement).toBe(name); // focus goes to the first problem
    await expect(readFile(api.filePath)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('keeps the typed input and explains the problem when saving fails', async () => {
    goTo('#/projects/new');
    render(<App />);
    type('Project name', 'Demo Shop');
    type('Base URL', 'http://localhost:3000');
    await api.stop();
    click('Create project');
    expect(await screen.findByText('The project could not be saved')).toBeTruthy();
    expect((screen.getByLabelText('Project name') as HTMLInputElement).value).toBe(
      'Demo Shop',
    );

    await api.restart();
    click('Create project');
    expect(await screen.findByText('Project "Demo Shop" created')).toBeTruthy();
  });

  it('edits a project, keeping its id and creation time', async () => {
    await createProject();
    const before = (await onDisk()).projects[0]!;

    refresh(`#/projects/${before.id}`);
    expect(await screen.findByDisplayValue('Demo Shop')).toBeTruthy();
    type('Project name', 'Demo Shop v2');
    type('Base URL', 'http://127.0.0.1:4000');
    click('Save changes');
    expect(await screen.findByText('Project saved')).toBeTruthy();

    const after = (await onDisk()).projects[0]!;
    expect(after).toMatchObject({
      id: before.id,
      createdAt: before.createdAt,
      name: 'Demo Shop v2',
    });
    expect(after.baseUrl).toBe('http://127.0.0.1:4000');
  });

  it('says so when a project id does not exist', async () => {
    goTo('#/projects/missing-id');
    render(<App />);
    expect(await screen.findByText('Project not found')).toBeTruthy();
  });
});

describe('Journeys workflow', () => {
  it('asks for a project first when none exist', async () => {
    goTo('#/journeys/new');
    render(<App />);
    expect(await screen.findByText('Create a project first')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Create a project' }).getAttribute('href'),
    ).toBe('#/projects/new');
  });

  it('runs the full flow: create, save, refresh, restart, edit and reorder, with persistence', async () => {
    // 1-2. Empty store, create a project.
    await createProject();

    // 3. Create a journey with all three step types.
    goTo('#/journeys/new');
    expect(await screen.findByLabelText('Journey name')).toBeTruthy();
    expect((screen.getByLabelText('Project') as HTMLSelectElement).value).not.toBe(''); // one project: preselected
    type('Journey name', 'Guest checkout');
    type('Viewport', 'mobile');
    type('Step 1 path', '/shop');

    type('New step type', 'click');
    click('Add step');
    type('Step 2 selector', '#buy');

    type('New step type', 'assert-text');
    click('Add step');
    type('Step 3 selector', 'h1');
    type('Step 3 expected text', 'Thanks for your order');

    // 4. Save.
    click('Create journey');
    expect(await screen.findByText('Journey "Guest checkout" created')).toBeTruthy();
    expect(screen.getByText(/Run it from the journey list/)).toBeTruthy();

    // 5. Refresh: still listed, in order, with no execution result.
    refresh('#/journeys');
    expect(await screen.findByText('Guest checkout')).toBeTruthy();
    expect(screen.getByText('Navigate → Click → Assert text')).toBeTruthy();
    expect(screen.getByText(/Mobile viewport/)).toBeTruthy();
    expect(screen.getByText('Not run')).toBeTruthy();
    expect(screen.queryByText('Passed')).toBeNull();

    // 6. Restart the service: records remain.
    await api.restart();
    refresh('#/journeys');
    expect(await screen.findByText('Guest checkout')).toBeTruthy();
    const saved = (await onDisk()).journeys[0]!;
    expect(saved.steps.map((s) => s.type)).toEqual(['navigate', 'click', 'assert-text']);

    // 7. Edit: rename, move the assert step above the click, save.
    fireEvent.click(screen.getByRole('link', { name: 'Edit journey Guest checkout' }));
    expect(await screen.findByDisplayValue('Guest checkout')).toBeTruthy();
    expect((screen.getByLabelText('Project') as HTMLSelectElement).disabled).toBe(true);
    type('Journey name', 'Guest checkout v2');
    click('Move up (step 3)');
    expect((screen.getByLabelText('Step 2 type') as HTMLSelectElement).value).toBe(
      'assert-text',
    );
    click('Save changes');
    expect(await screen.findByText('Journey saved')).toBeTruthy();

    const edited = (await onDisk()).journeys[0]!;
    expect(edited).toMatchObject({
      id: saved.id,
      createdAt: saved.createdAt,
      name: 'Guest checkout v2',
    });
    expect(edited.steps.map((s) => s.type)).toEqual(['navigate', 'assert-text', 'click']);
    expect(edited.steps.map((s) => s.id)).toEqual([
      saved.steps[0]!.id,
      saved.steps[2]!.id,
      saved.steps[1]!.id,
    ]);

    refresh('#/journeys');
    expect(await screen.findByText('Guest checkout v2')).toBeTruthy();
    expect(screen.getByText('Navigate → Assert text → Click')).toBeTruthy();
  });

  it('adds, removes and reorders steps, announces changes, and does not move past the ends', async () => {
    await createProject();
    goTo('#/journeys/new');
    await screen.findByLabelText('Journey name');

    type('New step type', 'click');
    click('Add step');
    type('New step type', 'click');
    click('Add step');
    expect(screen.getAllByText(/^Step \d of 3/)).toHaveLength(3);

    type('Step 2 selector', '#second');
    type('Step 3 selector', '#third');
    click('Move down (step 2)');
    expect((screen.getByLabelText('Step 3 selector') as HTMLInputElement).value).toBe(
      '#second',
    );
    expect(screen.getByRole('status', { hidden: true }).textContent).toMatch(
      /moved to position 3 of 3/,
    );

    // Moving the last step down is a no-op.
    click('Move down (step 3)');
    expect((screen.getByLabelText('Step 3 selector') as HTMLInputElement).value).toBe(
      '#second',
    );

    click('Remove (step 1)');
    expect(screen.getAllByText(/^Step \d of 2/)).toHaveLength(2);
    expect((screen.getByLabelText('Step 1 selector') as HTMLInputElement).value).toBe(
      '#third',
    );
  });

  it('shows the exact step field that is wrong and refuses to save', async () => {
    await createProject();
    goTo('#/journeys/new');
    await screen.findByLabelText('Journey name');
    type('Journey name', 'Bad journey');
    type('Step 1 path', 'https://evil.example/steal');

    type('New step type', 'click');
    click('Add step'); // step 2 left with an empty selector
    click('Create journey');

    expect(screen.getByLabelText('Step 1 path').getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(screen.getByLabelText('Step 2 selector').getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(screen.getByText(/must start with "\/"|Use a path only/)).toBeTruthy();
    expect(screen.getByText('Selector is required.')).toBeTruthy();
    expect((await onDisk().catch(() => ({ journeys: [] }))).journeys).toHaveLength(0);
  });

  it('"Create another" gives a blank form after a save', async () => {
    await createProject();
    goTo('#/journeys/new');
    await screen.findByLabelText('Journey name');
    type('Journey name', 'First');
    click('Create journey');
    await screen.findByText('Journey "First" created');
    click('Create another');
    expect((screen.getByLabelText('Journey name') as HTMLInputElement).value).toBe('');
    expect(screen.getAllByText(/^Step \d of 1/)).toHaveLength(1);
  });

  it('refuses a journey with no steps', async () => {
    await createProject();
    goTo('#/journeys/new');
    await screen.findByLabelText('Journey name');
    type('Journey name', 'Empty');
    click('Remove (step 1)');
    click('Create journey');
    expect(screen.getByText('Add at least one step before saving.')).toBeTruthy();
  });

  it('requires choosing a project when several exist', async () => {
    await createProject();
    goTo('#/projects'); // leave the "created" screen, then open a fresh form
    goTo('#/projects/new');
    type('Project name', 'Second');
    type('Base URL', 'http://localhost:4000');
    click('Create project');
    await screen.findByText('Project "Second" created');

    goTo('#/journeys/new');
    await screen.findByLabelText('Journey name');
    expect((screen.getByLabelText('Project') as HTMLSelectElement).value).toBe('');
    type('Journey name', 'No project chosen');
    click('Create journey');
    expect(screen.getByText('Choose a project.')).toBeTruthy();
  });
});

describe('Overview uses saved data only', () => {
  it('counts real records and shows empty states for runs, visual changes and scans', async () => {
    await createProject();
    goTo('#/journeys/new');
    await screen.findByLabelText('Journey name');
    type('Journey name', 'Counted');
    click('Create journey');
    await screen.findByText('Journey "Counted" created');

    refresh('#/');
    expect(await screen.findByText('Local workspace')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'New journey' }).getAttribute('href')).toBe(
      '#/journeys/new',
    );
    const main = within(screen.getByRole('main'));
    const card = (label: string) => main.getByText(label).parentElement!.parentElement!;
    expect(within(card('Projects')).getByText('1')).toBeTruthy();
    expect(within(card('Test journeys')).getByText('1')).toBeTruthy();
    expect(within(card('Journey runs')).getByText('No runs yet')).toBeTruthy();
    expect(
      within(card('Latest accessibility scan')).getByText('No scans run yet'),
    ).toBeTruthy();
    expect(screen.getByText('No approved baseline yet.')).toBeTruthy();
    // The action leads to review; it does not approve anything.
    expect(screen.getByRole('link', { name: 'Review screenshots' })).toBeTruthy();
    expect(
      screen.getByText('No runs yet. Open Test Journeys and press Run journey.'),
    ).toBeTruthy();
    // Nothing from the old demonstration data may appear.
    expect(
      screen.queryByText(/Demo data|Demonstration data|Checkout as guest/),
    ).toBeNull();
  });
});
