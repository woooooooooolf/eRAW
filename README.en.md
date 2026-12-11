<p align="center">
  <img src="src/assets/eraw-icon.svg" width="96" alt="eRAW icon">
</p>

<h1 align="center">eRAW</h1>

<p align="center">A RAW image viewer, diagnostic tool, and format converter for SoC and image-sensor bring-up.</p>

<p align="center">
  <a href="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml"><img src="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-2ea44f?style=flat-square" alt="License"></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-0078D4?style=flat-square&amp;logo=windows11&amp;logoColor=white" alt="Windows / Linux">
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&amp;logo=tauri&amp;logoColor=white" alt="Tauri 2"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · English · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

## Screenshots

![eRAW main window in English](docs/images/readme-main-en.png)


## Download

Download the Windows x64 or Ubuntu 24.04 x64 application and read its release notes from [GitHub Releases](https://github.com/woooooooooolf/eRAW/releases/latest).

Releases provide a standalone Windows EXE and Linux DEB/AppImage files, each with a matching `.sha256`, without an outer archive. Historical assets remain unchanged. EXEs are not Authenticode-signed, so Windows may show a SmartScreen warning. Download from the Latest Release and verify each file with its matching SHA-256 file.

## Highlights

- A file list supports multi-file Open, append by dropping, explicit sorting and Ctrl/Shift selection; double-click switches with shared parameters.
- Dock independently beside parameters, opposite them or below the image. Single/multiple columns and adjustable column widths are available; dock and view mode are saved, entries are cleared on exit.
- Reads RAW8, RAW9–RAW16 in 16-bit containers, and MIPI RAW10/12/14.
- Supports Mono, four Bayer patterns, and four Quad CFA patterns.
- Configurable active size, file-header offset, row/frame stride and alignment, with multi-frame navigation.
- RAW intensity, CFA, Remosaic, Demosaic, and individual R/G/B channel views.
- Display white balance offers manual R/B gains, neutral-patch picking and one-shot ROI/full-frame estimation. Gains persist across files, frames and format changes; PNG captures include the effect while DN, statistics and data exports stay unchanged (development source; not released yet). Display keeps 16-bit DN until final output and reserves common brightness headroom for white-balance gains; the image may darken and EV adjusts brightness.
- Global offset adds/clamps integer DN before preview reconstruction for simple manual black subtraction. One input; enter 0 to clear. Statistics and RAW/RGB48 data exports always use source data (development source; not released yet).
- Parameters are grouped into Image processing and Image presentation. Focused numeric inputs support plain vertical wheel stepping within their bounds (development source; not released yet).
- Hierarchical tiled rendering, LOD, and a GPU tile cache for large images.
- Zooming, panning, pixel inspection, raw CFA channel identification, and DN readout.
- Twelve UI themes and seven interface languages, switchable at runtime. Development source adds Windows Vista Aero Light/Dark and Windows XP Luna (default blue appearance); not released yet.
- The development manual has 20 articles in seven languages, with a pipeline overview and separate global-offset, display-window/normalization, white-balance and exposure chapters. It distinguishes preview, source statistics and data exports (not released yet).

## Formats and display

| Category | Current support |
| --- | --- |
| Storage | Unpacked 8, Unpacked 16, MIPI RAW10, MIPI RAW12, MIPI RAW14 |
| Bit depth | RAW8–RAW16; MIPI bit depth is determined by the storage mode |
| CFA | Mono, RGGB, BGGR, GBRG, GRBG, and the four matching Quad CFA patterns |
| Byte layout | Little/Big Endian, LSB/MSB valid bits, header offset, row/frame stride and alignment |
| Processing | Quad CFA rearrangement, same-color bilinear reconstruction, bilinear Demosaic |
| Inspection | Multi-frame navigation, zoom/pan, pixel grid, coordinates, CFA channel, and DN |

The viewer path tolerates truncated or incomplete input where possible and reports diagnostics explicitly. Export uses strict validation to prevent incomplete or ambiguous output.

## Export and capture

- Convert and export original CFA data, including cropping, padding removal, packed/unpacked conversion, and byte-order conversion.
- Export the current frame as Remosaic Bayer or RGB48 Interleaved data.
- Save the canvas window or the complete preview as PNG, or copy either to the clipboard.

## Command line and AI callers

A terminal, script, or AI tool can supply the RAW file, dimensions, storage format, bit depth, CFA, and initial view. Each invocation opens an independent viewer. Replace the EXE filename and input path below with the actual distributed files.

Pass multiple file paths with one shared option set to initialize a list and open its first file. `--check` checks every input in order.

```powershell
& '.\eRAW.exe' '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB --mode demosaic
& '.\eRAW.exe' --check '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB
& '.\eRAW.exe' --skill
```

About offers a manual update check; it never checks automatically. Confirmed updates are downloaded through the browser by the user.

Remosaic is reversible only on a complete domain closed under the permutation, without cropping or lossy depth mapping; it does not restore every source byte. See the built-in manual and [CLI reference](docs/CLI.md) for boundary and export rules.

Add `--check` to validate parameters, file access, and layout without a window. Help and feedback are always readable English for people and AI correction; preflight success does not confirm completed rendering.

`--skill` prints the complete English SKILL.md embedded in the EXE and exits. It installs no skill and changes no AI configuration. Initial CLI values are not saved automatically; later user actions follow the normal GUI save settings.

See the [CLI guide](docs/CLI.md) for parameters and exit statuses, and the [skill source](skill/eraw-viewer/SKILL.md) for AI invocation guidance.

## Platform and stack

eRAW currently targets Windows first and is built with Tauri 2:

- Frontend: TypeScript, WebGL2, Canvas 2D, native HTML/CSS
- Backend: Rust, read-only memory mapping, binary Tauri IPC
- Runtime dependency: Windows WebView2 Runtime

## Run from source

Install Node.js, stable Rust (minimum 1.94), Windows WebView2, and the system dependencies required by Tauri 2.

```powershell
npm.cmd install
npm.cmd run tauri dev
```

## Check, test, and build

```powershell
npm.cmd run check
npm.cmd run test:frontend
npm.cmd run build
cargo test --manifest-path src-tauri/Cargo.toml
npm.cmd run release
```

`npm.cmd run release` uses the Tauri CLI to produce a Windows Release EXE with the frontend assets embedded. Do not replace it with a bare `cargo build --release`, which skips the frontend build and resource-embedding pipeline.

## Engineering documentation

See the [engineering documentation index](docs/README.md) for product decisions, architecture, RAW semantics, rendering, testing, and the development workflow.

## Current scope

- eRAW diagnoses raw sensor data; it does not perform photo enhancement such as denoising, sharpening, sensor color calibration, or bad-pixel repair.
- Demosaic currently uses a bilinear algorithm.
- Rectangular ROI selection, coordinate entry, and region statistics over L0 raw CFA DN are supported. A selected ROI shows theme-aware coordinates and dimensions at the preview’s top-right; the hint is hidden without a selection (development source; not released yet). Mouse ROI selection and its boundary work in every available display mode, including Demosaic, R/G/B and Remosaic. Mode changes preserve the selection and mouse-selection state. Coordinates always refer to the source image, and statistics still read L0 raw CFA DN.
- There is no general-purpose batch-processing workflow.

## Maintenance and contributions

The project currently prioritizes stability, defect fixes, and completeness of existing workflows. Reproducible defects, compatibility work, documentation and test improvements, and narrowly scoped optimizations that preserve existing semantics are welcome. Features that materially change the architecture, processing flow, or user behavior are generally not prioritized; proposals should explain the problem boundary and long-term maintenance cost first.

See [CONTRIBUTING.md](CONTRIBUTING.md) for scope and workflow. Follow [SECURITY.md](SECURITY.md) for vulnerability reports.

## License

eRAW is released under the [GNU General Public License v3.0 or later](LICENSE).

## Linux support

The first Linux target is Ubuntu 24.04 LTS x64 (GNOME), with both DEB and AppImage plus a separate `.sha256` for each. After DEB installation use `eraw`; give the AppImage execute permission before running it. See [Linux support](docs/LINUX.md) for builds, installation, WSL/automated verification and native desktop validation limits.

Linux uses system fonts for the UI and manual. On minimal systems or with AppImage, install `fonts-dejavu-core fonts-noto-cjk fonts-texgyre-math` if glyphs are missing; the local unreleased DEB declares these dependencies.
