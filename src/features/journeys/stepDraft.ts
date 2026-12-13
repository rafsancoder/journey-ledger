import type { JourneyStep, StepInput, StepType } from '../../../shared/types.ts';

/**
 * A step as it exists while being edited. Every field is a plain string so switching a step's
 * type does not throw away what was typed; only the fields relevant to `type` are saved.
 * `key` is the step's stable id: it is used as the React key and is sent to the server.
 */
export interface StepDraft {
  key: string;
  type: StepType;
  path: string;
  selector: string;
  expectedText: string;
}

export const STEP_TYPE_LABELS: Record<StepType, string> = {
  navigate: 'Navigate',
  click: 'Click',
  'assert-text': 'Assert text',
};

export function newStepDraft(type: StepType): StepDraft {
  return {
    key: crypto.randomUUID(),
    type,
    path: type === 'navigate' ? '/' : '',
    selector: '',
    expectedText: '',
  };
}

export function draftFromStep(step: JourneyStep): StepDraft {
  const base: StepDraft = {
    key: step.id,
    type: step.type,
    path: '',
    selector: '',
    expectedText: '',
  };
  switch (step.type) {
    case 'navigate':
      return { ...base, path: step.path };
    case 'click':
      return { ...base, selector: step.selector };
    case 'assert-text':
      return { ...base, selector: step.selector, expectedText: step.expectedText };
  }
}

/** Keep only the fields that belong to the step's type. The server validates the result. */
export function draftToInput(draft: StepDraft): StepInput {
  switch (draft.type) {
    case 'navigate':
      return { id: draft.key, type: 'navigate', path: draft.path };
    case 'click':
      return { id: draft.key, type: 'click', selector: draft.selector };
    case 'assert-text':
      return {
        id: draft.key,
        type: 'assert-text',
        selector: draft.selector,
        expectedText: draft.expectedText,
      };
  }
}

/** Return a copy with the item at `index` moved by `delta`; out-of-range moves change nothing. */
export function moveItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return [...items];
  }
  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved as T);
  return copy;
}
