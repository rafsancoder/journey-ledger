import { describe, expect, it } from 'vitest';
import type { JourneyStep } from '../../../shared/types.ts';
import { validateJourneyInput } from '../../../shared/validation.ts';
import { draftFromStep, draftToInput, moveItem, newStepDraft } from './stepDraft';

describe('moveItem', () => {
  it('moves an item up and down', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
  });

  it('leaves the order unchanged at the ends or out of range, without mutating the input', () => {
    const original = ['a', 'b', 'c'] as const;
    expect(moveItem(original, 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(original, 2, 1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(original, 9, -1)).toEqual(['a', 'b', 'c']);
    expect(original).toEqual(['a', 'b', 'c']);
  });
});

describe('step drafts', () => {
  it('new drafts have unique stable keys and sensible defaults', () => {
    const a = newStepDraft('navigate');
    const b = newStepDraft('click');
    expect(a.key).not.toBe(b.key);
    expect(a.path).toBe('/');
    expect(b.path).toBe('');
  });

  it('round-trips every step type without changing it', () => {
    const steps: JourneyStep[] = [
      { id: 's1', type: 'navigate', path: '/shop' },
      { id: 's2', type: 'click', selector: '#buy' },
      { id: 's3', type: 'assert-text', selector: 'h1', expectedText: 'Thanks' },
    ];
    expect(steps.map((s) => draftToInput(draftFromStep(s)))).toEqual(steps);
  });

  it('sends only the fields of the current type, even if other fields hold leftovers', () => {
    const draft = {
      ...newStepDraft('click'),
      selector: '#go',
      path: '/leftover',
      expectedText: 'old',
    };
    expect(draftToInput(draft)).toEqual({
      id: draft.key,
      type: 'click',
      selector: '#go',
    });
  });

  it('produces input the shared validator accepts', () => {
    const nav = { ...newStepDraft('navigate'), path: '/checkout' };
    const result = validateJourneyInput({
      projectId: 'p1',
      name: 'J',
      viewport: 'desktop',
      steps: [draftToInput(nav)],
    });
    expect(result.ok).toBe(true);
  });
});
