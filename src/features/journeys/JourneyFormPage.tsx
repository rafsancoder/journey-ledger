import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { Project, TestJourney, Viewport } from '../../../shared/types.ts';
import { validateJourneyInput, type FieldErrors } from '../../../shared/validation.ts';
import {
  ApiError,
  createJourney,
  getJourney,
  getRunnerInfo,
  listProjects,
  updateJourney,
} from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { EmptyState } from '../../components/EmptyState';
import { Field } from '../../components/Field';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { buttonPrimary, buttonSecondary, controlClass } from '../../components/styles';
import { RunJourneyButton } from '../runs/RunJourneyButton';
import { runDisabledReason } from '../runs/runTarget';
import { StepEditor } from './StepEditor';
import { draftFromStep, draftToInput, newStepDraft, type StepDraft } from './stepDraft';

interface Draft {
  projectId: string;
  name: string;
  description: string;
  viewport: Viewport;
  steps: StepDraft[];
}

const toDraft = (journey: TestJourney): Draft => ({
  projectId: journey.projectId,
  name: journey.name,
  description: journey.description ?? '',
  viewport: journey.viewport,
  steps: journey.steps.map(draftFromStep),
});

/** Create page: needs the project list so a project can be chosen. */
export function JourneyCreatePage() {
  const state = useLoad(listProjects);
  if (state.status === 'loading') return <Loading what="projects" />;
  if (state.status === 'error') {
    return <LoadFailure what="projects" error={state.error} onRetry={state.retry} />;
  }
  if (state.data.length === 0) {
    return (
      <EmptyState
        title="Create a project first"
        icon="journeys"
        action={{ label: 'Create a project', href: '#/projects/new' }}
      >
        <p>
          Every journey belongs to a project, so you need at least one before adding
          journeys.
        </p>
      </EmptyState>
    );
  }
  return <JourneyForm projects={state.data} />;
}

/** Edit page: load the projects and the journey, then show the form filled in. */
export function JourneyEditPage({ id }: { id: string }) {
  const load = useCallback(async () => {
    const [projects, journey, runner] = await Promise.all([
      listProjects(),
      getJourney(id),
      getRunnerInfo(),
    ]);
    return { projects, journey, runner };
  }, [id]);
  const state = useLoad(load);

  if (state.status === 'loading') return <Loading what="journey" />;
  if (state.status === 'error') {
    if (state.error instanceof ApiError && state.error.code === 'not_found') {
      return (
        <div className="space-y-4">
          <Notice tone="error" title="Journey not found">
            <p>It may have been removed from the data file.</p>
          </Notice>
          <a href="#/journeys" className={buttonSecondary}>
            Back to journeys
          </a>
        </div>
      );
    }
    return <LoadFailure what="journey" error={state.error} onRetry={state.retry} />;
  }
  const { projects, journey, runner } = state.data;
  const project = projects.find((p) => p.id === journey.projectId);
  return (
    <div className="space-y-6">
      <section
        aria-label="Run this journey"
        className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-border bg-surface p-4 sm:p-5"
      >
        <p className="max-w-prose text-sm text-muted">
          Runs the last <strong className="text-ink">saved</strong> version of this
          journey in Chromium and opens the result. Unsaved changes in the form below are
          not included.
        </p>
        <RunJourneyButton
          journeyId={journey.id}
          journeyName={journey.name}
          disabledReason={runDisabledReason(project, runner)}
        />
      </section>
      <JourneyForm projects={projects} journey={journey} />
    </div>
  );
}

function JourneyForm({
  projects,
  journey,
}: {
  projects: Project[];
  journey?: TestJourney;
}) {
  const editing = journey !== undefined;
  const blankDraft = (): Draft => ({
    projectId: projects.length === 1 ? (projects[0]?.id ?? '') : '',
    name: '',
    description: '',
    viewport: 'desktop',
    steps: [newStepDraft('navigate')],
  });
  const [draft, setDraft] = useState<Draft>(() =>
    journey ? toDraft(journey) : blankDraft(),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<TestJourney | null>(null);
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (attempt > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [attempt]);

  const patch = (changes: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setSaved(null);
  };

  const selectedProject = projects.find((project) => project.id === draft.projectId);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setFailure(null);

    const checked = validateJourneyInput({
      projectId: draft.projectId,
      name: draft.name,
      description: draft.description,
      viewport: draft.viewport,
      steps: draft.steps.map(draftToInput),
    });
    if (!checked.ok) {
      setErrors(checked.errors);
      setAttempt((n) => n + 1);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const result = journey
        ? await updateJourney(journey.id, checked.value)
        : await createJourney(checked.value);
      setSaved(result);
      if (editing) setDraft(toDraft(result));
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
        setErrors(error.fields);
        setAttempt((n) => n + 1);
      } else {
        setFailure(
          error instanceof ApiError ? error.message : 'Something unexpected went wrong.',
        );
      }
    } finally {
      setSaving(false);
    }
  }

  if (!editing && saved) {
    return (
      <div className="space-y-4">
        <Notice tone="success" title={`Journey "${saved.name}" created`}>
          <p>
            It has {saved.steps.length} {saved.steps.length === 1 ? 'step' : 'steps'} and
            is saved on this computer. It has not been run: running journeys is planned
            for Day 4.
          </p>
        </Notice>
        <div className="flex flex-wrap gap-3">
          <a href="#/journeys" className={buttonPrimary}>
            Back to journeys
          </a>
          <a href={`#/journeys/${saved.id}`} className={buttonSecondary}>
            Edit this journey
          </a>
          {/* The address is already #/journeys/new, so a link would do nothing: reset instead. */}
          <button
            type="button"
            className={buttonSecondary}
            onClick={() => {
              setDraft(blankDraft());
              setSaved(null);
              setErrors({});
            }}
          >
            Create another
          </button>
        </div>
      </div>
    );
  }

  const stepErrorCount = Object.keys(errors).filter((key) =>
    key.startsWith('steps'),
  ).length;
  const problemCount = Object.keys(errors).length;

  return (
    <form
      ref={formRef}
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
      className="max-w-3xl space-y-6 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      {problemCount > 0 ? (
        <Notice tone="error" title="Please fix the highlighted fields">
          <p>
            {problemCount} {problemCount === 1 ? 'field needs' : 'fields need'} attention
            {stepErrorCount > 0 ? ` (${stepErrorCount} in the steps)` : ''}. Your input
            has been kept.
          </p>
        </Notice>
      ) : null}
      {failure ? (
        <Notice tone="error" title="The journey could not be saved">
          <p>{failure} Your input has been kept; you can try again.</p>
        </Notice>
      ) : null}
      {saved && editing ? <Notice tone="success" title="Journey saved" /> : null}

      <Field
        label="Project"
        error={errors.projectId}
        hint={
          editing
            ? 'A journey stays with the project it was created in.'
            : selectedProject
              ? `Paths in Navigate steps are added to ${selectedProject.baseUrl}`
              : 'The local app this journey tests.'
        }
      >
        {(control) => (
          <select
            {...control}
            value={draft.projectId}
            disabled={editing}
            onChange={(e) => patch({ projectId: e.target.value })}
            className={controlClass}
          >
            <option value="">Choose a project…</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        )}
      </Field>

      <Field label="Journey name" error={errors.name} hint="For example: Guest checkout">
        {(control) => (
          <input
            {...control}
            type="text"
            value={draft.name}
            onChange={(e) => patch({ name: e.target.value })}
            maxLength={200}
            autoComplete="off"
            className={controlClass}
          />
        )}
      </Field>

      <Field
        label="Description"
        optional
        error={errors.description}
        hint="What this journey checks, in a sentence."
      >
        {(control) => (
          <textarea
            {...control}
            rows={2}
            value={draft.description}
            onChange={(e) => patch({ description: e.target.value })}
            className={controlClass}
          />
        )}
      </Field>

      <Field
        label="Viewport"
        error={errors.viewport}
        hint="The screen size this journey is meant for. It is only saved for now."
      >
        {(control) => (
          <select
            {...control}
            value={draft.viewport}
            onChange={(e) => patch({ viewport: e.target.value as Viewport })}
            className={controlClass}
          >
            <option value="desktop">Desktop</option>
            <option value="mobile">Mobile</option>
          </select>
        )}
      </Field>

      <StepEditor
        steps={draft.steps}
        onChange={(steps) => patch({ steps })}
        errors={errors}
      />

      <div className="flex flex-wrap gap-3 border-t border-border pt-5">
        <button type="submit" disabled={saving} className={buttonPrimary}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Create journey'}
        </button>
        <a href="#/journeys" className={buttonSecondary}>
          {editing ? 'Back to journeys' : 'Cancel'}
        </a>
      </div>
    </form>
  );
}
