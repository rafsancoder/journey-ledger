# Portable journey file (format version 1)

One journey definition per file, as plain JSON, so a journey can be copied to another project or shared
for review. A synthetic example that was exported by the CLI is in
[examples/start-task.journey.json](examples/start-task.journey.json).

```json
{
  "format": "journeyledger.journey",
  "formatVersion": 1,
  "journey": {
    "name": "Start task and see the result",
    "description": "Synthetic example for the portable journey file.",
    "viewport": "desktop",
    "steps": [
      { "type": "navigate", "path": "/" },
      { "type": "click", "selector": "[data-testid=\"start-button\"]" },
      {
        "type": "assert-text",
        "selector": "[data-testid=\"status\"]",
        "expectedText": "Task complete"
      }
    ]
  }
}
```

## Fields

| Field                      | Required | Rules                                                                                                |
| -------------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| `format`                   | yes      | Exactly `journeyledger.journey`                                                                      |
| `formatVersion`            | yes      | Whole number. This program reads `1`. A newer number is refused with a message                       |
| `journey.name`             | yes      | Text, at most 100 characters, no control characters                                                  |
| `journey.description`      | no       | Text, at most 500 characters, line breaks allowed. Leave the field out rather than empty             |
| `journey.viewport`         | yes      | `desktop` or `mobile`                                                                                |
| `journey.steps`            | yes      | 1 to 50 steps, in the order they run                                                                 |
| step `type: "navigate"`    |          | `path`: relative path starting with one `/` (at most 500 characters). May include `?query`           |
| step `type: "click"`       |          | `selector`: one CSS selector (at most 300 characters)                                                |
| step `type: "assert-text"` |          | `selector`, and `expectedText` (at most 500): the element's text must **contain** it, case-sensitive |

Every object accepts **only** the fields above. An unknown field, an unknown step `type`, a wrong type, an
empty string, or text with leading or trailing spaces or line breaks is **rejected, never ignored or
tidied**: selectors, paths and expected text are kept character for character. Paths must not contain
`://`, start with `//`, contain a backslash, spaces, or `.`/`..` segments. Selectors must be plain CSS (no `xpath=`,
`text=` or `>>`). The file size limit is **192 KiB** (196,608 bytes), and a journey has at most 50 steps. The
runner may accept fewer (20 by default): a longer journey can be saved but not run.

## What is not in the file

Journey id, step ids, creation and update times, the project id, the project's address, runs and their
results, screenshots, baselines and approvals, scan results, reports, and credentials. The **destination
project** supplies the address: each `navigate` path is resolved against that project's base URL when the file
is previewed and again when it is applied, and must stay on the project's own origin.

## What is in the file, so you can review it before sharing

Everything a person typed into the journey: its name, its description, and each step's path, selector and
expected text. Those can contain internal page names, product wording, or even values you pasted into an
expected text. JourneyLedger does not scan them for sensitive content, so **read the file before you share
it**.

## Versions

`formatVersion` is this file's own number. It is separate from the data file's schema version, the CLI's JSON
`schemaVersion` and the package version. Version 1 is the only version so far.

## Commands

See "Command-line interface" in the [README](../README.md): `journeys export`, `journeys import` (preview) and
`journeys import --apply`. Importing never runs a journey and never changes an existing one.
