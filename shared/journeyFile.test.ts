import { describe, expect, it } from 'vitest';
import {
  buildJourneyFile,
  JOURNEY_FILE_FORMAT,
  JOURNEY_FILE_VERSION,
  validateJourneyFile,
} from './journeyFile.ts';
import type { JourneyStep } from './types.ts';

const good = () => ({
  format: JOURNEY_FILE_FORMAT,
  formatVersion: JOURNEY_FILE_VERSION,
  journey: {
    name: 'Start task',
    description: 'Clicks start and waits.',
    viewport: 'desktop',
    steps: [
      { type: 'navigate', path: '/' },
      { type: 'click', selector: '[data-testid="start-button"]' },
      {
        type: 'assert-text',
        selector: '[data-testid="status"]',
        expectedText: 'Task complete',
      },
    ],
  },
});

const errorsOf = (document: unknown) => {
  const result = validateJourneyFile(document);
  expect(result.ok).toBe(false);
  return result.ok ? {} : result.errors;
};

describe('portable journey file: accepted content', () => {
  it('reads a valid file into a definition with exactly the allowed fields, in step order', () => {
    const result = validateJourneyFile(good());
    expect(result).toEqual({
      ok: true,
      value: {
        name: 'Start task',
        description: 'Clicks start and waits.',
        viewport: 'desktop',
        steps: good().journey.steps,
      },
    });
  });

  it('keeps text exactly: case, inner spaces, quotes, newlines in the description and unicode', () => {
    const document = good();
    document.journey.steps[2] = {
      type: 'assert-text',
      selector: 'main  >  p.Note',
      expectedText: 'Task  COMPLETE – “done” ✓',
    } as never;
    document.journey.description = 'line one\nline two';
    const result = validateJourneyFile(document);
    expect(result.ok && result.value.steps[2]).toEqual(document.journey.steps[2]);
    expect(result.ok && result.value.description).toBe('line one\nline two');
  });

  it('accepts a path with a query string (it is part of the saved relative path)', () => {
    const document = good();
    document.journey.steps[0] = {
      type: 'navigate',
      path: '/search?q=a%20b#top',
    } as never;
    expect(validateJourneyFile(document).ok).toBe(true);
  });
});

describe('portable journey file: rejected content', () => {
  it('rejects things that are not a journey file', () => {
    for (const bad of [null, [], 'text', 7]) {
      expect(errorsOf(bad)._form).toMatch(/JSON object/);
    }
    expect(errorsOf({ ...good(), format: 'something.else' }).format).toMatch(
      /not a JourneyLedger/,
    );
    expect(errorsOf({ ...good(), format: undefined }).format).toMatch(/missing/);
  });

  it('rejects missing, newer, older, fractional and non-numeric format versions', () => {
    expect(errorsOf({ ...good(), formatVersion: undefined }).formatVersion).toMatch(
      /missing/,
    );
    expect(errorsOf({ ...good(), formatVersion: 2 }).formatVersion).toMatch(/newer/);
    expect(errorsOf({ ...good(), formatVersion: 0 }).formatVersion).toMatch(
      /whole number/,
    );
    expect(errorsOf({ ...good(), formatVersion: 1.5 }).formatVersion).toMatch(
      /whole number/,
    );
    expect(errorsOf({ ...good(), formatVersion: '1' }).formatVersion).toMatch(
      /whole number/,
    );
  });

  it('rejects unexpected fields at every level instead of ignoring them', () => {
    expect(errorsOf({ ...good(), extra: 1 }).extra).toMatch(/not a field/);
    const journey = { ...good().journey, projectId: 'abc' };
    expect(errorsOf({ ...good(), journey })['journey.projectId']).toMatch(/not a field/);
    const withId = good();
    (withId.journey.steps[1] as Record<string, unknown>).id = 'step-1';
    expect(errorsOf(withId)['journey.steps.1.id']).toMatch(/not a field/);
    const withTime = good();
    (withTime.journey as Record<string, unknown>).createdAt = '2026-01-01T00:00:00Z';
    expect(errorsOf(withTime)['journey.createdAt']).toBeDefined();
    const wrongField = good();
    (wrongField.journey.steps[0] as Record<string, unknown>).selector = '#x';
    expect(errorsOf(wrongField)['journey.steps.0.selector']).toMatch(/not a field/);
  });

  it('rejects unsupported actions and wrong types', () => {
    const unknownAction = good();
    unknownAction.journey.steps[1] = {
      type: 'type-text',
      selector: '#a',
      value: 'x',
    } as never;
    expect(errorsOf(unknownAction)['journey.steps.1.type']).toMatch(
      /Unsupported step action/,
    );
    const wrongType = good();
    (wrongType.journey.steps[0] as Record<string, unknown>).path = 5;
    expect(errorsOf(wrongType)['journey.steps.0.path']).toMatch(/must be text/);
    expect(errorsOf({ ...good(), journey: 'x' }).journey).toMatch(/object/);
    const badViewport = good();
    badViewport.journey.viewport = 'tablet';
    expect(errorsOf(badViewport)['journey.viewport']).toMatch(/desktop/);
    const notList = good();
    (notList.journey as Record<string, unknown>).steps = 'none';
    expect(errorsOf(notList)['journey.steps']).toMatch(/list/);
  });

  it('applies the existing limits: lengths, step count, at least one step, control characters', () => {
    const longName = good();
    longName.journey.name = 'x'.repeat(101);
    expect(errorsOf(longName)['journey.name']).toMatch(/100 characters/);
    const manySteps = good();
    manySteps.journey.steps = Array.from({ length: 51 }, () => ({
      type: 'navigate',
      path: '/',
    })) as never;
    expect(errorsOf(manySteps)['journey.steps']).toMatch(/at most 50/);
    const exactly50 = good();
    exactly50.journey.steps = Array.from({ length: 50 }, () => ({
      type: 'navigate',
      path: '/',
    })) as never;
    expect(validateJourneyFile(exactly50).ok).toBe(true);
    const noSteps = good();
    noSteps.journey.steps = [];
    expect(errorsOf(noSteps)['journey.steps']).toMatch(/at least one/);
    const control = good();
    (control.journey.steps[2] as { expectedText: string }).expectedText = 'a\u0007b';
    expect(errorsOf(control)['journey.steps.2.expectedText']).toMatch(/not allowed/);
    const longText = good();
    (longText.journey.steps[2] as { expectedText: string }).expectedText = 'x'.repeat(
      501,
    );
    expect(errorsOf(longText)['journey.steps.2.expectedText']).toMatch(/500/);
  });

  it('refuses text that would have to be trimmed or is empty, rather than changing it', () => {
    const padded = good();
    (padded.journey.steps[2] as { expectedText: string }).expectedText = ' Task complete';
    expect(errorsOf(padded)['journey.steps.2.expectedText']).toMatch(
      /exactly as written/,
    );
    const trailing = good();
    trailing.journey.name = 'Start task\n';
    expect(errorsOf(trailing)['journey.name']).toMatch(/exactly as written/);
    const empty = good();
    empty.journey.description = '';
    expect(errorsOf(empty)['journey.description']).toMatch(/must not be empty/);
  });

  it('rejects navigation that is not a path inside the destination', () => {
    for (const path of [
      'https://elsewhere.example/',
      '//elsewhere.example/',
      '/\\elsewhere.example',
      '\\\\server\\share',
      'relative/path',
      '/../etc/passwd',
      '/a/%2e%2e/b',
      '/a b',
      '/x://y',
    ]) {
      const document = good();
      document.journey.steps[0] = { type: 'navigate', path } as never;
      expect(errorsOf(document)['journey.steps.0.path'], path).toBeDefined();
    }
  });

  it('refuses selectors with engine prefixes or chains', () => {
    for (const selector of ['xpath=//a', 'text=Go', '//a', '#a >> #b']) {
      const document = good();
      document.journey.steps[1] = { type: 'click', selector } as never;
      expect(errorsOf(document)['journey.steps.1.selector'], selector).toBeDefined();
    }
  });
});

describe('building a file from a saved journey', () => {
  const saved = {
    name: 'Start task',
    description: undefined,
    viewport: 'mobile',
    steps: [
      { id: 'abc', type: 'navigate', path: '/' },
      { id: 'def', type: 'click', selector: '#go' },
    ] as JourneyStep[],
  };

  it('copies only the definition: no ids, and a description only when there is one', () => {
    const built = buildJourneyFile(saved);
    expect(built).toEqual({
      ok: true,
      value: {
        format: JOURNEY_FILE_FORMAT,
        formatVersion: JOURNEY_FILE_VERSION,
        journey: {
          name: 'Start task',
          viewport: 'mobile',
          steps: [
            { type: 'navigate', path: '/' },
            { type: 'click', selector: '#go' },
          ],
        },
      },
    });
    expect(JSON.stringify(built)).not.toContain('abc');
    expect(JSON.stringify(built)).not.toMatch(/projectId|createdAt/);
  });

  it('what it builds is accepted by the reader (round trip)', () => {
    const built = buildJourneyFile(saved);
    expect(built.ok && validateJourneyFile(built.value).ok).toBe(true);
  });

  it('refuses to export a journey it cannot represent faithfully, saying why', () => {
    const odd = {
      ...saved,
      steps: [{ id: 'x', type: 'hover', selector: '#a' } as never],
    };
    const built = buildJourneyFile(odd);
    expect(built.ok).toBe(false);
    expect(!built.ok && built.errors['journey.steps.0.type']).toMatch(
      /Unsupported step action/,
    );
    const padded = buildJourneyFile({ ...saved, name: ' padded ' });
    expect(padded.ok).toBe(false);
  });
});
