import type { DemoFinding, FindingStatus } from '../../data/types';
import { SeverityBadge } from '../../components/SeverityBadge';

const FINDING_STATUS_LABEL: Record<FindingStatus, string> = {
  open: 'Open',
  'in-review': 'In review',
  resolved: 'Resolved',
};

export function AccessibilityPanel({ findings }: { findings: readonly DemoFinding[] }) {
  return (
    <>
      <p className="border-b border-border bg-idle-soft px-4 py-2 text-sm text-muted sm:px-5">
        Example findings. No accessibility scan has been run.
      </p>
      <ul className="divide-y divide-border">
        {findings.map((finding) => (
          <li key={finding.id} className="px-4 py-3 sm:px-5">
            <p className="text-sm font-medium">{finding.title}</p>
            <dl className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
              <div className="flex items-center gap-1.5">
                <dt className="text-muted">Severity</dt>
                <dd>
                  <SeverityBadge severity={finding.severity} />
                </dd>
              </div>
              <div className="flex items-center gap-1.5">
                <dt className="text-muted">Page</dt>
                <dd>
                  <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs">
                    {finding.page}
                  </code>
                </dd>
              </div>
              <div className="flex items-center gap-1.5">
                <dt className="text-muted">Status</dt>
                <dd className="font-medium">{FINDING_STATUS_LABEL[finding.status]}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <p className="px-4 py-3 text-xs text-muted sm:px-5">
        Real scanning with axe-core is planned for Day 7.
      </p>
    </>
  );
}
