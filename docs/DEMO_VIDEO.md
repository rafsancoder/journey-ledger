# Demo video

`public/media/journeyledger-demo.webm` is the video behind the **Watch demo** button on the welcome page (`#/welcome`).

|                           |                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------ |
| Duration                  | 42.2 s                                                                               |
| Resolution                | 1920×1080, VP9 in WebM, no audio track                                               |
| Size                      | 2.54 MB (2,538,779 bytes)                                                            |
| Poster                    | `public/media/journeyledger-demo-poster.jpg` (frame at 26.5 s, the comparison view)  |
| Chapters and measurements | `public/media/journeyledger-demo.json`                                               |
| Made                      | 2026-12-17 with `npm run demo:video`; Chromium 160 via Playwright 1.66 on Windows 11 |

## What it shows (all real)

A synthetic project and a saved journey ("Start task": Navigate `/`, Click the Start button, Assert text "Task complete") on the controlled demo site, in an isolated temporary data folder.

| Time | Chapter               | What happens on screen                                                                |
| ---- | --------------------- | ------------------------------------------------------------------------------------- |
| 0:00 | Introduce             | The welcome page and its 3D scene.                                                    |
| 0:07 | Define the steps      | The journey's edit page; the Steps list is highlighted.                               |
| 0:13 | Run the journey       | **Run journey** is pressed; Chromium executes it; the run page shows "Passed".        |
| 0:17 | Inspect the evidence  | The step's saved screenshot, enlarged and highlighted.                                |
| 0:23 | Compare saved results | Run A (made before the demo page's look changed) and the run just made, side by side. |
| 0:31 | Export the report     | **Export comparison**, then the report page with its preview and download button.     |
| 0:37 | Finish                | The welcome page again with the call to open the app.                                 |

Nothing is cut or sped up: waiting in the video is the waiting that happened (the live run finished in a few seconds). Captions and highlights are drawn on top of the page by the script; there is no narration.

## Regenerate

```powershell
npm ci
npm run browser:install
npm run demo:video
```

`npm run demo:video -- --out <folder>` writes somewhere else. It starts its own demo site, service and dashboard on free loopback ports with a temporary data folder (your `data/` is never read or changed), records with Playwright at 1920×1080, encodes with the ffmpeg that Playwright installs, cuts the poster from the finished file, and stops what it started. The result is not byte-identical from run to run (ids and timings differ). The script is `scripts/demo-video.mjs`; the captions and timing are plain code you can edit.

The raw capture is a temporary file and is deleted. Only the encoded video, poster and a small JSON file are kept in the repository (about 2.6 MB in total).
