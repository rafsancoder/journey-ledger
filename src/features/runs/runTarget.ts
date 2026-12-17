import type { Project, RunnerInfo } from '../../../shared/types.ts';

/**
 * Why a journey cannot be run, or `undefined` if it can. This only explains things up front;
 * the service makes the real decision and re-checks everything when a run is started.
 */
export function runDisabledReason(
  project: Project | undefined,
  runner: RunnerInfo,
): string | undefined {
  if (!project) return 'This journey’s project could not be found.';
  let origin: string;
  try {
    origin = new URL(project.baseUrl).origin;
  } catch {
    return 'The project’s base URL is not valid.';
  }
  if (!runner.approvedOrigins.includes(origin)) {
    return `Cannot run: ${origin} is not an approved target. Approved: ${runner.approvedOrigins.join(', ') || 'none'}. Whoever starts the service sets this (JOURNEYLEDGER_APPROVED_ORIGINS).`;
  }
  return undefined;
}

export interface BlockedTarget {
  origin: string;
  approved: string[];
  projectId: string;
}

/**
 * The "target not approved" case on its own, so the page can explain it kindly. Other reasons (a
 * missing project, an invalid address) stay as plain text from `runDisabledReason`.
 */
export function blockedTarget(
  project: Project | undefined,
  runner: RunnerInfo,
): BlockedTarget | undefined {
  if (!project) return undefined;
  try {
    const origin = new URL(project.baseUrl).origin;
    return runner.approvedOrigins.includes(origin)
      ? undefined
      : { origin, approved: runner.approvedOrigins, projectId: project.id };
  } catch {
    return undefined;
  }
}
