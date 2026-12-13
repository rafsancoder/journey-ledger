import { useEffect, useRef, useState } from 'react';
import { STEP_TYPES, type StepType } from '../../../shared/types.ts';
import type { FieldErrors } from '../../../shared/validation.ts';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import {
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  controlClass,
} from '../../components/styles';
import { STEP_TYPE_LABELS, moveItem, newStepDraft, type StepDraft } from './stepDraft';

interface StepEditorProps {
  steps: StepDraft[];
  onChange: (steps: StepDraft[]) => void;
  /** Field errors keyed like `steps.2.selector`, plus `steps` for list-level problems. */
  errors: FieldErrors;
}

const STEP_HELP: Record<StepType, string> = {
  navigate: 'Open a page of your app.',
  click: 'Click one element.',
  'assert-text': 'Check that an element contains some text.',
};

/**
 * Ordered list of steps, edited with ordinary form controls and move up / move down buttons.
 * Order on screen is the order the steps will run in (Day 4).
 */
export function StepEditor({ steps, onChange, errors }: StepEditorProps) {
  const [newType, setNewType] = useState<StepType>('navigate');
  const [announcement, setAnnouncement] = useState('');
  const listRef = useRef<HTMLOListElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const focusStepKey = useRef<string | null>(null);

  // After adding a step, put the cursor in its first field.
  useEffect(() => {
    const key = focusStepKey.current;
    if (key === null) return;
    focusStepKey.current = null;
    listRef.current
      ?.querySelector<HTMLElement>(
        `[data-step-key="${key}"] select, [data-step-key="${key}"] input`,
      )
      ?.focus();
  }, [steps]);

  const update = (index: number, patch: Partial<StepDraft>) =>
    onChange(steps.map((step, i) => (i === index ? { ...step, ...patch } : step)));

  const add = () => {
    const step = newStepDraft(newType);
    focusStepKey.current = step.key;
    onChange([...steps, step]);
    setAnnouncement(`Step ${steps.length + 1} added: ${STEP_TYPE_LABELS[newType]}.`);
  };

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    onChange(moveItem(steps, index, delta));
    setAnnouncement(`Step moved to position ${target + 1} of ${steps.length}.`);
  };

  const remove = (index: number) => {
    onChange(steps.filter((_, i) => i !== index));
    setAnnouncement(`Step ${index + 1} removed. ${steps.length - 1} steps remain.`);
    addButtonRef.current?.focus();
  };

  return (
    <fieldset className="space-y-4">
      <legend className="text-base font-semibold">Steps</legend>
      <p className="text-sm text-muted">
        Steps run from top to bottom. Use Move up and Move down to change the order.
        Nothing runs yet: running journeys is planned for Day 4.
      </p>

      {errors.steps ? (
        <p className="text-sm font-medium text-fail">{errors.steps}</p>
      ) : null}

      {steps.length === 0 ? (
        <p className="rounded-card border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">
          No steps yet. Choose a step type below and select Add step.
        </p>
      ) : (
        <ol ref={listRef} className="space-y-3">
          {steps.map((step, index) => {
            const at = (field: string) => errors[`steps.${index}.${field}`];
            const number = index + 1;
            return (
              <li
                key={step.key}
                data-step-key={step.key}
                className="rounded-card border border-border bg-canvas p-3 sm:p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Step {number} of {steps.length}
                    <span className="font-normal text-muted">
                      {' '}
                      · {STEP_TYPE_LABELS[step.type]}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      aria-disabled={index === 0 || undefined}
                      aria-label={`Move up (step ${number})`}
                      className={buttonSecondary}
                    >
                      <Icon name="arrow-up" className="size-4" />
                      Move up
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      aria-disabled={index === steps.length - 1 || undefined}
                      aria-label={`Move down (step ${number})`}
                      className={buttonSecondary}
                    >
                      <Icon name="arrow-down" className="size-4" />
                      Move down
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(index)}
                      aria-label={`Remove (step ${number})`}
                      className={buttonDanger}
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  <Field label={`Step ${number} type`} error={at('type')}>
                    {(control) => (
                      <select
                        {...control}
                        value={step.type}
                        onChange={(e) =>
                          update(index, { type: e.target.value as StepType })
                        }
                        className={controlClass}
                      >
                        {STEP_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {STEP_TYPE_LABELS[type]}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>

                  {step.type === 'navigate' ? (
                    <Field
                      label={`Step ${number} path`}
                      error={at('path')}
                      hint="A path on your app, starting with /. It is added to the project's base URL. Example: /checkout"
                    >
                      {(control) => (
                        <input
                          {...control}
                          type="text"
                          value={step.path}
                          onChange={(e) => update(index, { path: e.target.value })}
                          autoComplete="off"
                          spellCheck={false}
                          className={`${controlClass} font-mono`}
                        />
                      )}
                    </Field>
                  ) : (
                    <Field
                      label={`Step ${number} selector`}
                      error={at('selector')}
                      hint={`A CSS selector for the element. Examples: #submit, [data-test="save"], button.primary`}
                    >
                      {(control) => (
                        <input
                          {...control}
                          type="text"
                          value={step.selector}
                          onChange={(e) => update(index, { selector: e.target.value })}
                          autoComplete="off"
                          spellCheck={false}
                          className={`${controlClass} font-mono`}
                        />
                      )}
                    </Field>
                  )}

                  {step.type === 'assert-text' ? (
                    <Field
                      label={`Step ${number} expected text`}
                      error={at('expectedText')}
                      hint="The element's text must contain this exact text (case-sensitive, not a pattern). Example: Order confirmed"
                    >
                      {(control) => (
                        <input
                          {...control}
                          type="text"
                          value={step.expectedText}
                          onChange={(e) =>
                            update(index, { expectedText: e.target.value })
                          }
                          autoComplete="off"
                          className={controlClass}
                        />
                      )}
                    </Field>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-card border border-border p-3 sm:p-4">
        <div className="min-w-48 flex-1">
          <Field label="New step type" hint={STEP_HELP[newType]}>
            {(control) => (
              <select
                {...control}
                value={newType}
                onChange={(e) => setNewType(e.target.value as StepType)}
                className={controlClass}
              >
                {STEP_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {STEP_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <button ref={addButtonRef} type="button" onClick={add} className={buttonPrimary}>
          Add step
        </button>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </fieldset>
  );
}
