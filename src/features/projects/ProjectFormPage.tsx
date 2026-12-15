import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { Project } from '../../../shared/types.ts';
import { validateProjectInput, type FieldErrors } from '../../../shared/validation.ts';
import {
  ApiError,
  createProject,
  getProject,
  getRunnerInfo,
  updateProject,
} from '../../api/client';
import { useLoad } from '../../api/useLoad';
import { Field } from '../../components/Field';
import { LoadFailure, Loading } from '../../components/LoadStates';
import { Notice } from '../../components/Notice';
import { buttonPrimary, buttonSecondary, controlClass } from '../../components/styles';
import { runDisabledReason } from '../runs/runTarget';

interface Draft {
  name: string;
  description: string;
  baseUrl: string;
}

const DEMO_ORIGIN = 'http://127.0.0.1:4180';

const emptyDraft: Draft = { name: '', description: '', baseUrl: '' };

const toDraft = (project: Project): Draft => ({
  name: project.name,
  description: project.description ?? '',
  baseUrl: project.baseUrl,
});

/** Create page: an empty form. */
export function ProjectCreatePage() {
  return <ProjectForm />;
}

/** Edit page: load the project first, then show the form filled in. */
export function ProjectEditPage({ id }: { id: string }) {
  const load = useCallback(() => getProject(id), [id]);
  const state = useLoad(load);

  if (state.status === 'loading') return <Loading what="project" />;
  if (state.status === 'error') {
    if (state.error instanceof ApiError && state.error.code === 'not_found') {
      return (
        <div className="space-y-4">
          <Notice tone="error" title="Project not found">
            <p>It may have been removed from the data file.</p>
          </Notice>
          <a href="#/projects" className={buttonSecondary}>
            Back to projects
          </a>
        </div>
      );
    }
    return <LoadFailure what="project" error={state.error} onRetry={state.retry} />;
  }
  return <ProjectForm project={state.data} />;
}

/** Saving an address the runner will refuse is allowed, so say so before the person finds out later. */
function CannotRunNotice({ reason }: { reason: string | undefined }) {
  if (!reason) return null;
  return (
    <Notice tone="info" title="This project cannot be run yet">
      <p>{reason}</p>
      <p className="mt-1">
        You can still create journeys for it. To run them, restart the service with that
        address approved (README, “Approved targets and limits”), or use the demo site.
      </p>
    </Notice>
  );
}

function ProjectForm({ project }: { project?: Project }) {
  const editing = project !== undefined;
  const [draft, setDraft] = useState<Draft>(() =>
    project ? toDraft(project) : emptyDraft,
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Project | null>(null);
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  // Which addresses the service will run against. Optional: the form works without it.
  const runnerState = useLoad(getRunnerInfo);
  const runner = runnerState.status === 'ready' ? runnerState.data : undefined;
  const cannotRun = saved && runner ? runDisabledReason(saved, runner) : undefined;

  // After a failed submit, move focus to the first field that has a problem.
  useEffect(() => {
    if (attempt > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [attempt]);

  const change = (field: keyof Draft) => (value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setSaved(null);
  };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setFailure(null);

    const checked = validateProjectInput(draft);
    if (!checked.ok) {
      setErrors(checked.errors);
      setAttempt((n) => n + 1);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const result = project
        ? await updateProject(project.id, checked.value)
        : await createProject(checked.value);
      setSaved(result);
      if (editing) setDraft(toDraft(result)); // show the normalised values that were stored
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

  // After creating, replace the form with clear next steps (the input is already saved).
  if (!editing && saved) {
    return (
      <div className="space-y-4">
        <Notice tone="success" title={`Project "${saved.name}" created`}>
          <p>
            It is saved on this computer and will still be here after a refresh or
            restart.
          </p>
        </Notice>
        <CannotRunNotice reason={cannotRun} />
        <div className="flex flex-wrap gap-3">
          <a href="#/journeys/new" className={buttonPrimary}>
            Create a journey
          </a>
          <a href="#/projects" className={buttonSecondary}>
            Back to projects
          </a>
          <a href={`#/projects/${saved.id}`} className={buttonSecondary}>
            Edit this project
          </a>
        </div>
      </div>
    );
  }

  const problemCount = Object.keys(errors).length;

  return (
    <form
      ref={formRef}
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
      className="max-w-2xl space-y-5 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      {problemCount > 0 ? (
        <Notice tone="error" title="Please fix the highlighted fields">
          <p>
            {problemCount} {problemCount === 1 ? 'field needs' : 'fields need'} attention.
            Your input has been kept.
          </p>
        </Notice>
      ) : null}
      {failure ? (
        <Notice tone="error" title="The project could not be saved">
          <p>{failure} Your input has been kept; you can try again.</p>
        </Notice>
      ) : null}
      {saved && editing ? <Notice tone="success" title="Project saved" /> : null}
      {saved && editing ? <CannotRunNotice reason={cannotRun} /> : null}

      <Field label="Project name" error={errors.name} hint="For example: Demo Shop">
        {(control) => (
          <input
            {...control}
            type="text"
            value={draft.name}
            onChange={(e) => change('name')(e.target.value)}
            maxLength={200}
            autoComplete="off"
            className={controlClass}
          />
        )}
      </Field>

      <Field
        label="Base URL"
        error={errors.baseUrl}
        hint={`Where your app runs locally. Only localhost, 127.0.0.1 or [::1] are allowed. Example: http://localhost:3000.${
          runner
            ? ` Journeys can currently be run only against: ${runner.approvedOrigins.join(', ') || 'no address'}.${
                runner.approvedOrigins.includes(DEMO_ORIGIN)
                  ? ''
                  : ' The bundled demo site is ' + DEMO_ORIGIN + '.'
              }`
            : ''
        }`}
      >
        {(control) => (
          <input
            {...control}
            type="url"
            inputMode="url"
            value={draft.baseUrl}
            onChange={(e) => change('baseUrl')(e.target.value)}
            maxLength={400}
            autoComplete="off"
            spellCheck={false}
            className={controlClass}
          />
        )}
      </Field>

      <Field
        label="Description"
        optional
        error={errors.description}
        hint="A note for yourself or your team."
      >
        {(control) => (
          <textarea
            {...control}
            rows={3}
            value={draft.description}
            onChange={(e) => change('description')(e.target.value)}
            className={controlClass}
          />
        )}
      </Field>

      <p className="text-xs text-muted">
        JourneyLedger does not contact this address when you save. Nothing is tested yet.
      </p>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={saving} className={buttonPrimary}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Create project'}
        </button>
        <a href="#/projects" className={buttonSecondary}>
          {editing ? 'Back to projects' : 'Cancel'}
        </a>
      </div>
    </form>
  );
}
