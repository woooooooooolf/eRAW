# Command-line interface

eRAW can open a RAW sensor image from a terminal, script, or AI tool. Each invocation
starts an independent viewer. No background service or single-instance routing is
required. Launch without arguments to use the normal graphical workflow.

All CLI help, parameter descriptions, errors, and preflight feedback are English,
regardless of the interface language. Paths retain their original Unicode text.
Output is plain text, intended for both people and tools; no ANSI formatting or
JSON parsing is required. Run the actual executable from the release package;
its filename may include the release version.

## Examples

The examples use `eRAW.exe` as a placeholder for the executable filename.

```powershell
# Display a 12-bit Bayer image stored in 16-bit little-endian containers.
& 'D:\Tools\eRAW.exe' 'D:\output\result.raw' `
  --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 `
  --cfa RGGB --endianness little --bit-alignment lsb --mode demosaic

# Check a packed MONO capture without opening a window.
& 'D:\Tools\eRAW.exe' --check 'D:\output\capture 01.bin' `
  --width 640 --height 480 --packing mipiRaw10 --cfa MONO

# Show the second frame of a Quad CFA file at actual pixel size.
& 'D:\Tools\eRAW.exe' 'D:\output\quad.raw' `
  --width 1920 --height 1080 --packing mipiRaw14 --cfa QRGGB `
  --cfa-phase-x 1 --cfa-phase-y 2 --frame 2 --mode demosaic `
  --same-color-reconstruction true --view actual
```

AI callers should pass an executable path and a list of arguments through their
process API (for example, Python `subprocess.Popen([...])`), rather than interpolate
an unescaped shell command. Finish writing and close the output file before launch;
keep its contents unchanged while eRAW holds a read-only mapping. Release the mapping
with **Close file / Ctrl+W**, or close the viewer, before replacing the source.

## Parameters

Pass one or more file paths. All use the same decoding and processing options.
The list preserves argument order and opens its first file automatically. File
extensions are not used to guess image formats. Relative paths are resolved against the caller's working directory, not the EXE directory.
Use `--name VALUE` or `--name=VALUE`; repeated options are errors. Values are
case-sensitive. Put `--` before a positional filename that starts with `-`.
Numbers must be unsigned decimal integers; byte counts must not exceed
`9007199254740991`, the exact integer limit shared by Rust and JavaScript.

| Option | Contract |
| --- | --- |
| `--width`, `--height` | Required active dimensions: width 1–25000, height 1–20000 |
| `--packing` | Required: `unpacked8`, `unpacked16`, `mipiRaw10`, `mipiRaw12`, `mipiRaw14` |
| `--bit-depth` | Required for `unpacked16`: 8–16. Other packings infer 8/10/12/14; an explicit value must match |
| `--cfa` | Required: `MONO`, `RGGB`, `BGGR`, `GBRG`, `GRBG`, `QRGGB`, `QBGGR`, `QGBRG`, `QGRBG` |
| `--endianness` | `little` (default), `big`; accepted for `unpacked16` only |
| `--bit-alignment` | `lsb` (default), `msb`; accepted for `unpacked16` only; equivalent at 16 bits |
| `--cfa-phase-x`, `--cfa-phase-y` | 0–3, default 0; nonzero offsets require Quad CFA |
| `--header-offset` | Byte offset to the first frame, default 0 |
| `--row-alignment`, `--frame-alignment` | Byte alignment, at least 1, default 1 |
| `--row-stride`, `--frame-stride` | Explicit byte strides, default 0; 0 derives the stride from alignment, nonzero overrides alignment |
| `--frame` | One-based initial frame of the first file, default 1; must be within the computed viewable frame count |
| `--mode` | `raw` (default), `cfa`, `remosaic`, `demosaic`, `red`, `green`, `blue`; MONO supports `raw` only; `remosaic` requires Quad CFA |
| `--view` | `fit` (default), `actual` |
| `--same-color-reconstruction` | `true` or `false` (default); accepted for Quad CFA only |
| `--check` | Check every input in order, print each result, continue after failures, and exit 3 if any fail; no window |
| `--skill` | Print the complete bundled English SKILL.md to stdout and exit; use alone |
| `-h`, `--help` | Print help and exit; use alone |
| `-V`, `--version` | Print the application version and exit; use alone |

The internal display-mode name `bayer` is exposed as `cfa` in the CLI, including
Quad CFA. Supported input data is single-channel MONO/Bayer/Quad CFA sensor RAW.
RGB48 export support does not imply RGB-interleaved input support. See
[RAW_FORMAT.md](RAW_FORMAT.md) for decoding and layout semantics.

## Preflight and feedback

Both a normal CLI launch and `--check` validate arguments, open the input, read file
metadata, establish a read-only mapping, and calculate the layout before creating
a window. They do not scan image pixels. A normal launch transfers the prepared
mapping to the existing document session and sends its descriptor, initial frame,
mode, processing configuration, and view to the main frontend once it is ready.
The file is not reopened for that transfer.

Explicit invalid parameters are rejected, rather than silently truncated, clamped,
or recovered from previously saved settings. Empty files, header offsets with no
remaining data, unsafe computed byte counts, and out-of-range initial frames fail
preflight. This is a CLI launch policy; the existing GUI retains its exploratory
viewing behavior.

Short data, an incomplete last frame, and overlapping row/frame strides remain
viewable, with English diagnostics in the preflight report and normal localized
diagnostics in the viewer. Frame count includes a partial last frame.

```text
eRAW: Preflight passed

  File:             D:\output\capture.bin
  File size:        7 bytes
  Image:            4 x 2 pixels
  Packing:          unpacked8
  Bit depth:        8
  CFA:              MONO
  Header offset:    0 bytes
  Row stride:       4 bytes
  Frame stride:     8 bytes
  Complete frames:  0
  Viewable frames:  1
  Initial frame:    1
  Initial mode:     raw
  Initial view:     fit

  Warning [partial_first_frame]: The first frame is incomplete; missing pixels remain marked.

Preflight does not validate pixel content or confirm completed rendering.
```

Argument errors name the problematic option and describe the accepted range or a
correction. Each file or layout preflight failure names the affected input on
stderr, including invalid offsets, frame numbers and computed layouts. File I/O
errors also include a stable error code and, when available, an English I/O kind
and numeric OS error code. Localized OS error prose is not printed.

| Exit status | Meaning |
| --- | --- |
| 0 | `--check` passed, help/skill/version printed, or the viewer closed normally |
| 1 | Viewer startup or document-session initialization failed |
| 2 | Invalid arguments |
| 3 | File or layout preflight failed |

Help and successful reports go to stdout; errors go to stderr. On Windows, the
Release EXE preserves inherited redirected streams and attempts to attach to the
calling console. It does not create an extra console window when launched normally.
Callers that need reliable output capture and exit status should use a process API
with redirected streams. A shell may return immediately for a GUI executable.

Preflight success does not prove WebView/WebGL availability, image correctness,
completed rendering, or user acceptance. A successful normal launch stays running
until the user closes it; its process exit is not a readiness signal. `--check`
does not initialize a WebView. If a caller runs `--check` and then starts the viewer,
the viewer checks the file again, since it may have changed between invocations.

## Bundled AI skill

Run the actual distributed executable with `--skill` to print a self-contained
English skill in Markdown with YAML frontmatter. It covers the input contract,
preflight/correction workflow, asynchronous invocation, source-file lifetime,
and readiness evidence. This standalone query takes no image parameters, opens
no window, does not initialize a WebView, and changes no preferences or AI
configuration. Do not combine it with `--check` or other options.

```powershell
& 'D:\Tools\eRAW.exe' --skill
```

The sole source is [skill/eraw-viewer/SKILL.md](../skill/eraw-viewer/SKILL.md), embedded
by Rust [`include_str!`](https://doc.rust-lang.org/std/macro.include_str.html) during compilation. No adjacent skill file or repository is
required. Output contains only that document, without a wrapper or status banner.
Rebuild after editing it. Release tests compare a detached EXE's output against
the source and run the skill's command examples through real preflight.

Printing does not install the skill or ensure automatic discovery by an AI client.
Supply the text as context, or save it in the location chosen for a client that
supports SKILL.md. Avoid redirection that silently changes encoding, such as the
default UTF-16 output of [Windows PowerShell 5.1](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_character_encoding?view=powershell-5.1). A process API can export UTF-8 bytes:

```python
from pathlib import Path
import subprocess

text = subprocess.check_output([r"D:\Tools\eRAW.exe", "--skill"], timeout=10)
destination = Path("SKILL.md")  # Use the chosen skill folder.
with destination.open("xb") as output:  # Do not overwrite an existing skill.
    output.write(text)
```

The GUI manual includes a localized **Command line, preflight, and AI workflows**
article in all seven interface languages. The skill and CLI output remain English.

## File lists

Multiple positional paths initialize one in-memory list in one viewer. Only the
first file is opened and mapped at startup. A first-file failure follows the normal
startup error policy; a later file is checked when explicitly opened. For `--check`,
every file is checked sequentially and its prepared mapping is released before the
next check. `--frame` and `--view` describe the first file's initial view; later files
start at frame 1 and the viewer remembers visited frame positions during the process.

```powershell
& '.\eRAW.exe' '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB
```

The file-list button is available even without an image. Click selects a row,
double-click opens it, Ctrl/Shift extend selection, and the context menu removes
selected references. Clearing/removing entries does not delete files or close the
active image. Explorer drops append at the end and do not auto-sort. The list docks independently on either side of the parameters or at the bottom
using Settings or its title. It never opens statistics. The view dropdown selects
single or multiple columns; moving to the bottom defaults to multiple columns,
and moving to a side defaults to a single column. The saved explicit view survives
restart. Entries, selection and ordering are not persisted; dock location, view
mode and dimensions are UI preferences.
See [file-list design and interaction](FILE_LIST.md).

## Settings and multiple instances

CLI decoding and processing defaults are fixed and independent of saved GUI
preferences. Initial CLI values apply to that window only and are not automatically
saved. Black/white points and exposure start at the normal full range and 0 EV.
Interface preferences such as language and theme still use the user's saved values.

After opening, user operations follow the normal GUI workflow. User edits to RAW
parameters save the complete descriptor when **Remember RAW parameters** is enabled;
changing an unrelated setting does not save the injected initial descriptor.
Explicitly enabling that switch saves the current descriptor, and disabling it
removes the remembered descriptor. User changes to processing options save normally.

Instances share defaults, but keep independent files, descriptors, frames and
viewports. The last user save of a complete RAW descriptor or processing group wins
for future launches; it never reconfigures another instance's open document.
Application preferences are saved per changed field, so a stale window changing
sidebar width does not overwrite another window's theme. The last save of the same
field wins. Statistics view state remains a related presentation group and uses the
last save of that group. Existing windows do not automatically adopt external saves.
Legacy whole-object preferences remain a read fallback without a destructive
migration. Older application versions do not read the new per-field preference keys.

## Validation

CLI parsing, semantic conflicts, preflight boundaries, partial frames and prepared
document installation are covered by Rust tests. `npm.cmd run test:cli` runs bounded
process tests against the already-built Release executable, including inherited
stdout/stderr, Unicode/space paths, relative paths and exit statuses. It does not
start a development server or open a GUI. Build the executable first:

```powershell
npm.cmd run release
npm.cmd run test:cli
```

Windows x64 and Ubuntu 24.04 x64 use the same arguments and exit codes. On Linux,
run `eraw` after DEB installation, or `./eRAW-Vx.y.z-linux-x64.AppImage` after
`chmod +x`. See [Linux support](LINUX.md) for installation and validation boundaries.

## Processing-boundary warnings

Only-reorder Quad processing may request samples beyond the finite image edges.
`[remosaic_boundary]` reports this geometric limit without scanning pixels.
Preflight still exits 0 for an otherwise valid file/layout, and viewing remains
available. Remosaic and RGB48 export reject unsupported crops (including the RGB
interpolation halo); choose an interior crop or explicitly select reconstruction.
This warning does not mean source bytes are missing.


## Display white balance in the GUI

Display white balance is a GUI-only preview control; there are no white-balance CLI flags. A new process starts with R/B = 1 and G is fixed at 1. Manual gains, neutral-patch picking and one-shot ROI/full-frame estimation are available in Demosaic and reconstructed R/G/B views. Applied gains persist across file, frame, mode and format changes in that process; only the dedicated white-balance reset or restarting restores them to 1. Cancelling an unfinished estimate preserves the already applied gains.

Display tiles retain 16-bit DN until the final screen/PNG mapping combines the display window, white balance and EV. G=1 is the relative reference; a common division by max(R,1,B) leaves gain headroom and may darken the image without rewriting R/B or EV. This factor depends only on gains, not the scene. Adjust brightness with EV if needed. PNG captures include the display effect. Pixel DN, statistics, RAW/Remosaic/RGB48 data export and CLI preflight remain unchanged. Opening files, showing help or running --check never starts white-balance estimation.

## Global preview offset in the GUI

The first Image processing row has one integer DN input (-65535 to 65535, default 0), without a separate reset button. Enter 0 to clear it. The offset is applied to valid decoded samples and clamped to the current bit depth before preview reconstruction and LOD. Negative values can subtract a common black level. It works for MONO, Bayer and Quad CFA, survives file/frame/format changes in this session, and resets to 0 on restart. It is not a CLI option and never changes the source file.

Auto display range (P1–P99) includes every valid shifted CFA sample in the full frame, including values that were saturated in the source. Only missing samples are excluded. White-balance estimation also checks the original samples and rejects blocks near black or saturation before or after the shift. Existing EV, display black/white points and applied R/B are retained. A nonzero display black point still subtracts on top of the offset. Source statistics and all RAW/Remosaic/RGB48 data exports always ignore the offset, just as they ignore display EV and white balance. PNG captures and image clipboard output include it. Original DN remains source data; Remosaic and reconstructed RGB inspection follows the preview offset.

## Parameter groups and numeric wheel input

Image processing groups global offset, Quad CFA same-color reconstruction, Demosaic algorithm, display exposure, display black/white points, auto normalization and white balance. Image presentation retains channel tint, pixel values, grid color, Demosaic value content and missing-data appearance. This placement does not change the preview/data-export boundaries.

Numeric fields explicitly support plain vertical wheel stepping while focused and with the pointer inside: up increases and down decreases using the field step (default 1), within its min/max. Offset uses 1 DN, exposure 0.1 EV and white balance 0.001. Changes follow the existing input/change validation; Apply/OK dialogs still need confirmation. Boundaries do not cause duplicate commits, and empty/non-numeric or step=any fields do not perform fixed steps. The main window, its dialogs and detached statistics share this behavior. Unfocused fields retain normal scrolling; canvas zoom, chart modifier-wheel actions and canvas wheel-speed settings remain separate.

Mouse ROI selection is available in every supported preview mode, including Demosaic, reconstructed R/G/B and Remosaic. R enables persistent right-drag selection; switching views preserves its state and visible boundary. Coordinates remain in the source image and statistics always use L0 raw CFA DN. A short right-click still opens the canvas menu, left-drag pans, and Esc cancels an unfinished drag without deleting the previous ROI. This introduces no CLI flags.
