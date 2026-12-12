import type { DemoVisualChange } from '../../data/types';

/**
 * Wireframe thumbnail. These are drawn illustrations, NOT screenshots: no browser captured
 * them and nothing was compared. The `changed` variant moves one block and outlines it.
 */
function Wireframe({
  viewport,
  changed,
  label,
}: {
  viewport: DemoVisualChange['viewport'];
  changed: boolean;
  label: string;
}) {
  const mobile = viewport === 'Mobile';
  const width = mobile ? 70 : 160;
  const height = 100;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className={`h-24 rounded-control border border-border bg-canvas ${mobile ? 'w-14' : 'w-40'}`}
    >
      <rect x="4" y="4" width={width - 8} height="10" rx="2" fill="#c3cad6" />
      <rect
        x="4"
        y={changed ? 56 : 18}
        width={width - 8}
        height="22"
        rx="2"
        fill="#dfe3ea"
      />
      <rect
        x="4"
        y={changed ? 18 : 44}
        width={width - 8}
        height={changed ? 34 : 22}
        rx="2"
        fill="#c3cad6"
      />
      <rect x="4" y="72" width={(width - 12) / 2} height="22" rx="2" fill="#dfe3ea" />
      <rect
        x={4 + (width - 12) / 2 + 4}
        y="72"
        width={(width - 12) / 2}
        height="22"
        rx="2"
        fill="#dfe3ea"
      />
      {changed ? (
        <rect
          x="2"
          y="16"
          width={width - 4}
          height="38"
          rx="3"
          fill="none"
          stroke="#1d4ed8"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
      ) : null}
    </svg>
  );
}

export function VisualChangesPanel({
  changes,
}: {
  changes: readonly DemoVisualChange[];
}) {
  return (
    <>
      <p className="border-b border-border bg-idle-soft px-4 py-2 text-sm text-muted sm:px-5">
        Illustrations only. No screenshots were captured and no comparison was run.
      </p>
      <ul className="divide-y divide-border">
        {changes.map((change) => (
          <li key={change.id} className="px-4 py-4 sm:px-5">
            <p className="text-sm font-medium">
              {change.journey}
              <span className="font-normal text-muted"> · {change.viewport}</span>
            </p>
            <p className="mt-0.5 text-sm text-muted">{change.description}</p>
            <div className="mt-3 flex flex-wrap gap-4">
              <figure className="m-0">
                <Wireframe
                  viewport={change.viewport}
                  changed={false}
                  label={`Example baseline wireframe for ${change.journey}`}
                />
                <figcaption className="mt-1 text-xs text-muted">
                  Baseline (example)
                </figcaption>
              </figure>
              <figure className="m-0">
                <Wireframe
                  viewport={change.viewport}
                  changed
                  label={`Example changed wireframe for ${change.journey}, changed area outlined`}
                />
                <figcaption className="mt-1 text-xs text-muted">
                  Current (example)
                </figcaption>
              </figure>
            </div>
          </li>
        ))}
      </ul>
      <p className="px-4 py-3 text-xs text-muted sm:px-5">
        Real capture, comparison and baseline approval are planned for Days 5 and 6.
      </p>
    </>
  );
}
