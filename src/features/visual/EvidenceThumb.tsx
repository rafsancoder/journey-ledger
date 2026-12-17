import { useState } from 'react';
import { artifactUrl } from '../../api/client';

/**
 * A small preview of one saved screenshot. It shows the exact artifact it is given, at its own
 * proportions, loads lazily, and says so when the file is gone instead of showing an empty box.
 * The whole thumbnail is a link to the page where the evidence is reviewed.
 */
export function EvidenceThumb({
  artifactId,
  href,
  caption,
  label,
}: {
  artifactId: string;
  href: string;
  caption: string;
  /** Accessible description, e.g. "Step 2 screenshot of Start task". */
  label: string;
}) {
  const [missing, setMissing] = useState(false);
  return (
    <a
      href={href}
      aria-label={`Open ${label}`}
      className="group block w-32 shrink-0 text-xs text-muted"
    >
      <span className="flex h-24 items-center justify-center overflow-hidden rounded-control border border-border bg-canvas group-hover:border-border-strong">
        {missing ? (
          <span className="px-2 text-center">Image file not available</span>
        ) : (
          <img
            src={artifactUrl(artifactId)}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setMissing(true)}
            className="max-h-full max-w-full object-contain"
          />
        )}
      </span>
      <span className="mt-1 block truncate" title={caption}>
        {caption}
      </span>
    </a>
  );
}
