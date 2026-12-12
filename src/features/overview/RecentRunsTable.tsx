import { formatDateTime, formatDuration } from '../../data/format';
import type { DemoRun } from '../../data/types';
import { StatusBadge } from '../../components/StatusBadge';

/**
 * Table of runs. On narrow screens it scrolls horizontally inside its own region instead of
 * widening the page. The region is focusable and labelled so keyboard users can scroll it.
 */
export function RecentRunsTable({ runs }: { runs: readonly DemoRun[] }) {
  return (
    <div
      role="region"
      aria-label="Recent test runs table, scrolls horizontally on small screens"
      tabIndex={0}
      className="overflow-x-auto"
    >
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        <caption className="sr-only">
          Recent test runs. Static demonstration data, not real test results.
        </caption>
        <thead>
          <tr className="border-b border-border text-xs tracking-wide text-muted uppercase">
            <th scope="col" className="px-4 py-3 font-semibold sm:px-5">
              Test name
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Project
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Status
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Browser
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Executed
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold sm:px-5">
              Duration
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {runs.map((run) => (
            <tr key={run.id}>
              <th scope="row" className="px-4 py-3 font-medium sm:px-5">
                {run.testName}
              </th>
              <td className="px-3 py-3 text-muted">{run.project}</td>
              <td className="px-3 py-3">
                <StatusBadge status={run.status} />
              </td>
              <td className="px-3 py-3 text-muted">{run.browser}</td>
              <td className="px-3 py-3 whitespace-nowrap text-muted">
                <time dateTime={run.executedAt}>{formatDateTime(run.executedAt)}</time>
              </td>
              <td className="px-4 py-3 text-right whitespace-nowrap text-muted tabular-nums sm:px-5">
                {formatDuration(run.durationMs)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
