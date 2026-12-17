# Demo video

`public/media/journeyledger-demo.webm` is the video behind the **Watch demo** button on the welcome page (`#/welcome`).

|                           |                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------ |
| Duration                  | 43.5 s                                                                               |
| Resolution                | 1920×1080, VP9 in WebM, Opus voice-over                                              |
| Size                      | 2.87 MB (2,866,551 bytes)                                                            |
| Poster                    | `public/media/journeyledger-demo-poster.jpg` (frame at 28.5 s, the comparison view)  |
| Chapters and measurements | `public/media/journeyledger-demo.json`                                               |
| Made                      | 2026-12-17 with `npm run demo:video`; Chromium 160 via Playwright 1.66 on Windows 11 |

## What it shows (all real)

A synthetic project and a saved journey ("Start task": Navigate `/`, Click the Start button, Assert text "Task complete") on the controlled demo site, in an isolated temporary data folder.

| Time | Chapter               | What happens on screen                                                                |
| ---- | --------------------- | ------------------------------------------------------------------------------------- |
| 0:00 | Introduce             | The welcome page and its 3D scene.                                                    |
| 0:06 | Define the steps      | The journey's edit page; the Steps list is highlighted.                               |
| 0:14 | Run the journey       | **Run journey** is pressed; Chromium executes it; the run page shows "Passed".        |
| 0:18 | Inspect the evidence  | The step's saved screenshot, enlarged and highlighted.                                |
| 0:24 | Compare saved results | Run A (made before the demo page's look changed) and the run just made, side by side. |
| 0:31 | Export the report     | **Export comparison**, then the report page with its preview and download button.     |
| 0:37 | Finish                | The welcome page again with the call to open the app.                                 |

Nothing is cut or sped up: waiting in the video is the waiting that happened (the live run finished in a few seconds). Captions and highlights are drawn on top of the page by the script. The narration is spoken by Piper, a free neural text-to-speech program that runs on this computer (voice "ryan", English US, high quality; synthetic, nothing is uploaded); its exact text is in the table below, in `journeyledger-demo.json` and in the "Read the walkthrough" box on the page. The sound is off until the viewer presses play and is under the viewer's volume control.

## Narration

| Starts | Line                                                                                                |
| ------ | --------------------------------------------------------------------------------------------------- |
| 0:00   | JourneyLedger turns every user journey into evidence. It runs entirely on your own computer.        |
| 0:07   | Define the steps. Open a page, click Start, and check for the text, Task complete.                  |
| 0:14   | Run the journey. Chromium executes every step for real.                                             |
| 0:19   | Inspect the evidence. A screenshot is saved for every step.                                         |
| 0:24   | Compare saved results. Here are Run A and Run B, recorded before and after the page’s look changed. |
| 0:32   | Export the report as an offline package, with HTML and images.                                      |
| 0:37   | Open the app, or follow the setup guide, and turn your own journeys into evidence.                  |

## Regenerate

```powershell
npm ci
npm run browser:install
npm run demo:video
```

This records the silent picture (`journeyledger-demo-silent.webm`, git-ignored), then `scripts/demo-voiceover.mjs` speaks one line per chapter, encodes it to Opus in Chromium and joins it to the unchanged picture. It fails if a line is longer than its chapter. Voices: Piper (`.cache/piper`, git-ignored; download `piper_windows_amd64.zip` from github.com/rhasspy/piper release 2023.11.14-2 and a voice such as `en_US-ryan-high.onnx` plus its `.json` from huggingface.co/rhasspy/piper-voices into it). Without Piper the script falls back to the Windows built-in voice (`--voice windows`), which sounds more robotic. The voice step needs Windows; elsewhere the silent video is produced. The track is levelled to a peak of 0.8. Edit the lines in `NARRATION` in that script.

`npm run demo:video -- --out <folder>` writes somewhere else. It starts its own demo site, service and dashboard on free loopback ports with a temporary data folder (your `data/` is never read or changed), records with Playwright at 1920×1080, encodes with the ffmpeg that Playwright installs, cuts the poster from the finished file, and stops what it started. The result is not byte-identical from run to run (ids and timings differ). The script is `scripts/demo-video.mjs`; the captions and timing are plain code you can edit.

The raw capture is a temporary file and is deleted. Only the encoded video, poster and a small JSON file are kept in the repository (about 2.6 MB in total).
