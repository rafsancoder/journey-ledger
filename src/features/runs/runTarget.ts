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
