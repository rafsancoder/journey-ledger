# JourneyLedger 0.3.0 (third release candidate)

A local-first tool that runs short browser journeys against a local website and keeps the
**functional result**, **screenshots**, **visual comparison against baselines you approved** and
**an automated accessibility scan** as separate outcomes, then exports an offline evidence report.
Single user, one computer, loopback only. **Prerelease: not a hosted service, no external user has tried it.**

The commit and CI run this release was verified at are in the GitHub release body (a tracked file
cannot contain its own commit id).

## What is new since 0.2.0

| Day | Change                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 21  | Light redesign, a welcome page at `#/welcome` with a CSS 3D scene, and a real demo video.                                                                                               |
| 22  | Dashboard refinement: aligned Overview, separate journey-result and scan columns, "Needs attention", a neural-voice demo video with captions.                                           |
| 23  | One interface across every page: shared components, project and journey search and filters, real screenshot thumbnails, neutral scan completion with labelled findings, report records. |

Data formats are unchanged (data schema 3, journey file 1, CLI envelope 1, report schema 1, backup 1).
`/api/visual` runs gained an additive `shots` array. Settings is not in the sidebar because nothing is configurable yet.

Details: [CHANGELOG.md](../CHANGELOG.md). Set-up and the demo: [README.md](../README.md).

## Limits

No external user has tried it. Not tested in Firefox or Safari, on real devices or with screen readers.
Contrast of the Day 23 components was not re-measured. The demo video is WebM (no MP4 encoder is available here).
