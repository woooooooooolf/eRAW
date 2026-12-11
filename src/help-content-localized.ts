import {
  HELP_GROUPS,
  HELP_SECTIONS,
  equation,
  type HelpGroup,
  type HelpGroupId,
  type HelpSection,
} from "./help-content";
import type { ResolvedLocale } from "./i18n";
import { createCliHelpSection } from "./help-cli";

export interface HelpUiText {
  readonly manualTitle: string;
  readonly subtitle: string;
  readonly navigationLabel: string;
  readonly home: string;
  readonly previous: string;
  readonly next: string;
  readonly first: string;
  readonly last: string;
  readonly article: string;
}

export interface HelpCatalog {
  readonly groups: readonly HelpGroup[];
  readonly sections: readonly HelpSection[];
  readonly ui: HelpUiText;
}

type NonChineseLocale = Exclude<ResolvedLocale, "zh-CN">;
type AdmonitionKind = "tip" | "warning" | "danger" | "supplement";
type SectionId = typeof SECTION_IDS[number];

interface SectionCopy {
  readonly kicker: string;
  readonly title: string;
  readonly summary: string;
  readonly level: string;
  readonly readingTime: string;
  readonly blocks: readonly { readonly title: string; readonly text: string }[];
  readonly formulaHeading?: string;
  readonly formulaLabels?: readonly string[];
  readonly note: { readonly kind: AdmonitionKind; readonly title: string; readonly text: string };
}

interface LocaleCopy {
  readonly groupTitles: Readonly<Record<HelpGroupId, string>>;
  readonly ui: HelpUiText;
  readonly admonitionLabels: Readonly<Record<AdmonitionKind, string>>;
  readonly sections: Readonly<Record<SectionId, SectionCopy>>;
}

const SECTION_IDS = [
  "start", "workflow", "layout", "packing", "cfa", "remosaic", "demosaic",
  "rendering", "inspection", "statistics", "charts", "export", "boundaries", "glossary",
] as const;

const FORMULAS: Partial<Record<SectionId, readonly (readonly string[])[]>> = {
  layout: [
    [String.raw`\mathrm{rowBytes}=W`],
    [String.raw`\mathrm{rowBytes}=2W`],
    [String.raw`\mathrm{rowBytes}=5\left\lceil\frac{W}{4}\right\rceil`],
    [String.raw`\mathrm{rowBytes}=3\left\lceil\frac{W}{2}\right\rceil`],
    [String.raw`\mathrm{rowBytes}=7\left\lceil\frac{W}{4}\right\rceil`],
    [String.raw`\operatorname{alignUp}(v,a)=v+\left((a'-(v\bmod a'))\bmod a'\right),\qquad a'=\max(a,1)`],
    [String.raw`\begin{aligned}\mathrm{rowStride}&=\operatorname{alignUp}(\mathrm{rowBytes},\mathrm{rowAlignment})\\\mathrm{frameBytes}&=\mathrm{rowStride}\cdot H\\\mathrm{frameStride}&=\operatorname{alignUp}(\mathrm{frameBytes},\mathrm{frameAlignment})\end{aligned}`],
    [String.raw`\begin{aligned}\mathrm{available}&=\max(\mathrm{fileSize}-\mathrm{headerOffset},0)\\\mathrm{complete}&=\left\lfloor\frac{\mathrm{available}}{\mathrm{frameStride}}\right\rfloor\\\mathrm{trailing}&=\mathrm{available}\bmod\mathrm{frameStride}\\\mathrm{frameCount}&=\mathrm{complete}+\mathbf{1}_{\mathrm{trailing}>0}\end{aligned}`],
  ],
  packing: [
    [String.raw`\begin{aligned}d&=\operatorname{clamp}(\mathrm{bitDepth},1,\mathrm{containerBits})\\v'&=\begin{cases}v\gg(\mathrm{containerBits}-d),&\text{MSB aligned}\\v,&\text{otherwise}\end{cases}\\\mathrm{DN}&=v'\mathbin{\&}(2^d-1)\end{aligned}`],
    [String.raw`\mathrm{DN}_i=(B_i\ll2)\;\vert\;\left((B_4\gg2i)\mathbin{\&}\mathrm{0x03}\right)`],
    [String.raw`\begin{aligned}\mathrm{DN}_0&=(B_0\ll4)\;\vert\;(B_2\mathbin{\&}\mathrm{0x0F})\\\mathrm{DN}_1&=(B_1\ll4)\;\vert\;((B_2\gg4)\mathbin{\&}\mathrm{0x0F})\end{aligned}`],
    [String.raw`\begin{aligned}L_0&=B_4\mathbin{\&}\mathrm{0x3F}\\L_1&=((B_4\gg6)\mathbin{\&}\mathrm{0x03})\;\vert\;((B_5\mathbin{\&}\mathrm{0x0F})\ll2)\\L_2&=((B_5\gg4)\mathbin{\&}\mathrm{0x0F})\;\vert\;((B_6\mathbin{\&}\mathrm{0x03})\ll4)\\L_3&=(B_6\gg2)\mathbin{\&}\mathrm{0x3F}\\\mathrm{DN}_i&=(B_i\ll6)\;\vert\;L_i\end{aligned}`],
  ],
  cfa: [
    [String.raw`\begin{aligned}m_x&=\left\lfloor\frac{(x+p_x)\bmod4}{2}\right\rfloor\\m_y&=\left\lfloor\frac{(y+p_y)\bmod4}{2}\right\rfloor\\\operatorname{site}(x,y)&=\operatorname{BayerBase}(m_x,m_y)\end{aligned}`],
    [String.raw`\begin{aligned}a_x&=(x+p_x)\bmod P\\a_y&=(y+p_y)\bmod P\\P&=\begin{cases}1,&\mathrm{MONO}\\4,&\mathrm{Quad\ CFA}\\2,&\mathrm{Bayer}\end{cases}\end{aligned}`],
    [String.raw`p_x'=(p_x+\mathrm{cropX})\bmod4`, String.raw`p_y'=(p_y+\mathrm{cropY})\bmod4`],
  ],
  remosaic: [
    [String.raw`\begin{aligned}s&=v+p\\b&=4\left\lfloor\frac{s}{4}\right\rfloor\\\ell&=s\bmod4\\\pi(\ell)&=2(\ell\bmod2)+\left\lfloor\frac{\ell}{2}\right\rfloor\\v_{\mathrm{src}}&=b+\pi(\ell)-p\end{aligned}`],
    [String.raw`\begin{aligned}w_{ij}&=w_x(x_i)w_y(y_j)\\w_x(x_i)&=\begin{cases}1,&x_0=x_1,\ i=0\\x_1-x,&x_0<x_1,\ i=0\\x-x_0,&x_0<x_1,\ i=1\end{cases}\\w_y(y_j)&=\begin{cases}1,&y_0=y_1,\ j=0\\y_1-y,&y_0<y_1,\ j=0\\y-y_0,&y_0<y_1,\ j=1\end{cases}\\S&=\sum_{(i,j)\in V}w_{ij}\\\mathrm{DN}'&=\begin{cases}\operatorname{round}\!\left(\dfrac{\sum_{(i,j)\in V}\mathrm{DN}_{ij}w_{ij}}{S}\right),&S>0\\\varnothing,&S=0\end{cases}\end{aligned}`],
  ],
  demosaic: [
    [String.raw`N_c(x,y)=\left\{(u,v)\in\mathcal{N}_{3\times3}(x,y)\;\middle|\;(u,v)\ne(x,y),\ \operatorname{channel}(u,v)=c,\ \mathrm{DN}_p(u,v)\ \mathrm{valid}\right\}`],
    [String.raw`C_c(x,y)=\begin{cases}\mathrm{DN}_p(x,y),&\operatorname{channel}(x,y)=c,\ \mathrm{DN}_p(x,y)\ \mathrm{valid}\\\left\lfloor\dfrac{\sum_{(u,v)\in N_c(x,y)}\mathrm{DN}_p(u,v)}{|N_c(x,y)|}\right\rfloor,&\operatorname{channel}(x,y)\ne c,\ |N_c(x,y)|>0\\\varnothing,&\text{otherwise}\end{cases}`],
  ],
  rendering: [
    [String.raw`\mathrm{preview}=\left\lfloor\frac{(\operatorname{clamp}(\mathrm{DN},L,H)-L)\cdot255+\frac{H-L}{2}}{H-L}\right\rfloor`],
    [String.raw`\mathrm{preview}_{c}=\left\lfloor255\cdot\operatorname{clamp}\!\left(\frac{\max(\mathrm{DN}_c-L,0)\cdot k_c\cdot2^{EV}}{H-L},0,1\right)+\frac12\right\rfloor`],
    [String.raw`\begin{aligned}\ell_{\max}&=\min\!\left(30,\left\lceil\log_2(\max(W,H))\right\rceil\right)\\\ell_{\mathrm{ideal}}&=\operatorname{clamp}\!\left(\log_2\frac{1}{z},0,\ell_{\max}\right)\end{aligned}`],
    [String.raw`\widehat C_c(B)=\begin{cases}\operatorname{round}\!\left(\dfrac{\sum_{i\in V_c(B)}v_i}{n_c}\right),&n_c>0\\\operatorname{round}\!\left(\dfrac{\sum_{i\in V(B)}v_i}{n}\right),&n_c=0,\ n>0,\ \text{Demosaic}\\\varnothing,&\text{otherwise}\end{cases}`],
  ],
  inspection: [
    [String.raw`\begin{aligned}W_{\mathrm{ROI}}&=x_1-x_0+1,\quad 0\le x_0\le x_1<W\\H_{\mathrm{ROI}}&=y_1-y_0+1,\quad 0\le y_0\le y_1<H\end{aligned}`],
  ],
  statistics: [
    [String.raw`n_{\mathrm{missing}}=n_{\mathrm{expected}}-n_{\mathrm{valid}}`],
    [String.raw`\begin{aligned}\delta_n&=x_n-\mu_{n-1}\\\mu_n&=\mu_{n-1}+\frac{\delta_n}{n}\\M_{2,n}&=M_{2,n-1}+\delta_n(x_n-\mu_n)\\\sigma^2&=\frac{M_{2,n}}{n},&\sigma&=\sqrt{\sigma^2}\end{aligned}`],
    [String.raw`r_p=\left\lfloor\frac{(n-1)p}{100}\right\rfloor,\qquad n>0`, String.raw`Q_p=\min\left\{d\;\middle|\;\sum_{k=0}^{d}h_k>r_p\right\}`],
  ],
  charts: [
    [String.raw`\begin{aligned}s&=\max\!\left(1,\left\lceil\frac{N_{\mathrm{bin}}}{4096}\right\rceil\right)\\H_k&=\sum_{i=a_k}^{b_k}h_i\\X_k&=\frac{a_k+b_k}{2}\end{aligned}`],
    [String.raw`B=\left\lfloor\frac{L-2}{2}\right\rfloor,\qquad L=4096`, String.raw`\mathcal{R}=\{p_{\mathrm{first}}\}\cup\bigcup_{k=1}^{B}\{p_{\min,k},p_{\max,k}\}_{\mathrm{ordered}}\cup\{p_{\mathrm{last}}\}`],
  ],
  export: [
    [String.raw`S_{\max}=2^{d_s}-1,\qquad T_{\max}=2^{d_t}-1`],
    [String.raw`\mathrm{DN}_{\mathrm{preserve}}=\min(\mathrm{DN},T_{\max})`, String.raw`\mathrm{DN}_{\mathrm{scale}}=\left\lfloor\frac{\mathrm{DN}\cdot T_{\max}+S_{\max}/2}{\max(S_{\max},1)}\right\rfloor`],
    [String.raw`\begin{aligned}R_{\mathrm{stride}}&=\operatorname{alignUp}(R_{\mathrm{bytes}},A_r)\\F_{\mathrm{bytes}}&=R_{\mathrm{stride}}\cdot H_{\mathrm{crop}}\\B_{\mathrm{written}}&=\operatorname{alignUp}(F_{\mathrm{bytes}},A_f)\end{aligned}`],
  ],
};

function localizedBody(copy: SectionCopy, id: SectionId, labels: LocaleCopy["admonitionLabels"]): string {
  const prose = copy.blocks
    .map((block) => `<div class="help-prose"><h3>${block.title}</h3><p>${block.text}</p></div>`)
    .join("");
  const formulaGroups = FORMULAS[id] ?? [];
  const formulas = formulaGroups.length === 0 ? "" : `
    <div class="help-prose"><h3>${copy.formulaHeading ?? "Formulae"}</h3></div>
    ${formulaGroups.map((expressions, index) => equation(copy.formulaLabels?.[index] ?? `(${index + 1})`, ...expressions)).join("")}`;
  const note = `<aside class="help-admonition ${copy.note.kind}"><header><small>${labels[copy.note.kind]}</small><strong>${copy.note.title}</strong></header><p>${copy.note.text}</p></aside>`;
  return `${prose}${formulas}${note}`;
}

function buildCatalog(locale: NonChineseLocale, copy: LocaleCopy): HelpCatalog {
  const groups = HELP_GROUPS.map((group) => ({ id: group.id, title: copy.groupTitles[group.id] }));
  const sections = HELP_SECTIONS.map((section) => {
    const localized = copy.sections[section.id as SectionId];
    return {
      id: section.id,
      group: section.group,
      kicker: localized.kicker,
      title: localized.title,
      summary: localized.summary,
      level: localized.level,
      readingTime: localized.readingTime,
      body: localizedBody(localized, section.id as SectionId, copy.admonitionLabels),
    } satisfies HelpSection;
  });
  void locale;
  return { groups, sections, ui: copy.ui };
}

const EN_COPY: LocaleCopy = {
  groupTitles: { guide: "Using eRAW", data: "Interpreting data", processing: "Processing and display", analysis: "Analysis and output", reference: "Boundaries and reference" },
  ui: {
    manualTitle: "User Manual", subtitle: "Technical reference · English", navigationLabel: "User manual contents",
    home: "Manual home", previous: "Previous", next: "Next", first: "This is the first article", last: "This is the last article",
    article: "Article {current} / {total}",
  },
  admonitionLabels: { tip: "TIP", warning: "WARNING", danger: "ERROR AND RISK", supplement: "ADDITIONAL NOTE" },
  sections: {
    start: {
      kicker: "READING PATH", title: "How to use this technical manual", summary: "Start with a reproducible RAW inspection, then move to the data, algorithm, statistics, or export topic that matches your task.", level: "Getting started", readingTime: "About 4 min",
      blocks: [
        { title: "Describe the bytes", text: "eRAW does not guess an unknown file format. Open the file with <code>Ctrl+O</code>, then record width, height, Packing, bit depth, CFA, Phase, offsets, and strides. The descriptor is the contract that turns bytes into pixel coordinates and DN values." },
        { title: "Validate before interpreting", text: "Check RAW intensity first for continuous rows and frames. Then inspect CFA color sites and Phase. A recognizable picture is not proof that the descriptor is correct; periodic skew, duplicated rows, or repeating color errors are stronger diagnostic signals." },
        { title: "Measure and freeze", text: "Inspect L0 DN at high zoom or compute Histogram and Profiles over an inclusive ROI. Before export, freeze the file, frame, descriptor, processing mode, crop, and target bit depth so that the result remains reproducible." },
      ],
      note: { kind: "tip", title: "Keep a minimum experiment record", text: "Record a source checksum, dimensions, Packing, bit depth, CFA/Phase, frame, ROI, and export settings. Results are comparable only when their input conditions can be reproduced." },
    },
    workflow: {
      kicker: "OPERATING MODEL", title: "File sessions, canvas, and shortcuts", summary: "Understand the relationship between the current document, frame, and viewing state so stale results are not carried into a new file.", level: "Getting started", readingTime: "About 6 min",
      blocks: [
        { title: "Document lifetime", text: "Each instance keeps one active RAW document at a time. Opening another file or successfully applying a new descriptor invalidates old tiles and statistics. <code>Ctrl+W</code> closes the document and releases its read-only mapping while preserving saved application preferences." },
        { title: "View and ROI", text: "The wheel zooms around the image point under the pointer and left drag pans. <code>Ctrl+0</code> fits the image; <code>Ctrl+1</code> returns to 100%. In multi-frame files, <code>[</code> and <code>]</code> move to the previous and next frame without wrapping. Frame changes of the same dimensions retain the view, while a dimension change clears coordinate-dependent ROI state." },
        { title: "Task shortcuts", text: "Use <code>M</code> or <code>Shift+M</code> to cycle forward or backward through the primary display modes supported by the current CFA; R/G/B channel views are excluded. Use <code>R</code> or <code>Shift+R</code> for mouse or coordinate ROI, <code>P</code> to locate a pixel, <code>Ctrl+I</code> for statistics, <code>Ctrl+E</code> for deterministic export, <code>F11</code> for native fullscreen, and <code>F1</code> for this manual. Except for <code>F1</code> and <code>Esc</code>, main-window shortcuts pause while an input, pop-up menu, or modal dialog is active, and modifier combinations must match exactly." },
      ],
      note: { kind: "supplement", title: "Settings do not change sensor data", text: "Theme, language, font size, sidebar position, wheel speed, cache level, and reduced motion affect interaction or resource use only. They do not change source bytes, DN, CFA semantics, statistics, or deterministic export." },
    },
    layout: {
      kicker: "FROM FILE TO FRAME", title: "File layout, strides, and frame count", summary: "Use explicit byte equations to locate every frame, row, and packed pixel group.", level: "Advanced", readingTime: "About 9 min",
      blocks: [
        { title: "Minimum row size", text: "Packing defines the minimum bytes required for an active width <code>W</code>. Ceiling division means that an incomplete final MIPI pixel group still occupies a complete storage group." },
        { title: "Alignment and explicit strides", text: "An alignment below 1 is treated as 1. Automatic layout is used only when the explicit stride is zero. A non-zero user stride remains authoritative even when it is short enough to overlap rows or frames; the preview reports the risk and attempts a bounded read." },
        { title: "Partial final frame", text: "The header offset is removed before counting frames. Any trailing bytes after complete frames create one inspectable partial frame. Pixels whose required source bytes do not exist become missing samples rather than fabricated zeroes." },
      ],
      formulaHeading: "Byte layout equations", formulaLabels: ["Unpacked8", "Unpacked16", "MIPI RAW10", "MIPI RAW12", "MIPI RAW14", "Alignment", "Automatic layout", "Frame count"],
      note: { kind: "warning", title: "Recommended diagnostic order", text: "For diagonal tearing or periodic displacement, check width, Packing, rowStride, and headerOffset in that order. Check frameStride when frames interfere. A CFA error changes site colors but normally does not make byte positions drift across a row." },
    },
    packing: {
      kicker: "FROM BYTES TO DN", title: "Unpacked and MIPI RAW decoding", summary: "See how bit depth, endianness, valid-bit alignment, and MIPI groups produce an integer sensor DN.", level: "Reference", readingTime: "About 10 min",
      blocks: [
        { title: "Unpacked containers", text: "Unpacked8 reads one byte per pixel. Unpacked16 combines two bytes using the selected endian order. MSB alignment applies only to Unpacked data; the extracted value is then masked to the effective bit depth." },
        { title: "MIPI RAW10 and RAW12", text: "RAW10 stores four high-byte parts followed by four 2-bit tails in a fifth byte. RAW12 stores two high-byte parts and two 4-bit tails in a third byte. Byte order and valid-bit position controls do not apply to these fixed Packing formats." },
        { title: "MIPI RAW14", text: "RAW14 uses seven bytes for four pixels. <code>B0–B3</code> carry the upper eight bits and <code>B4–B6</code> carry four contiguous six-bit tails. The equations below show the exact low-bit reconstruction." },
      ],
      formulaHeading: "Decoding equations", formulaLabels: ["Effective-bit extraction", "RAW10 pixel i", "RAW12 pair", "RAW14 low-bit assembly"],
      note: { kind: "danger", title: "Truncated groups are missing data", text: "MIPI RAW10/12/14 use fixed bit depths. The last partial group still requires the full group byte count; if any required byte is absent, that pixel is missing. It must not be silently interpreted as DN 0." },
    },
    cfa: {
      kicker: "SPATIAL SAMPLING", title: "Bayer, Quad CFA, and Phase", summary: "A CFA describes the sensor sample represented by each coordinate, not a display tint.", level: "Advanced", readingTime: "About 9 min",
      blocks: [
        { title: "Bayer and Quad periods", text: "Standard Bayer uses a 2×2 coordinate-parity period. Quad CFA expands each same-color sample into a 2×2 block, producing a 4×4 base period. Gr and Gb remain distinct green sites for analysis." },
        { title: "Phase", text: "Phase is the file-coordinate offset into the Quad CFA period. Both axes are in the range 0–3. Statistics retain the sixteen atomic Quad planes and merge them into semantic R, Gr, Gb, and B groups only for presentation." },
        { title: "Cropping changes the origin", text: "A crop moves the output coordinate origin. Standard Bayer export folds an odd crop into a new RGGB/BGGR/GBRG/GRBG pattern. Original Quad export preserves the CFA type and updates Phase modulo four." },
      ],
      formulaHeading: "Site equations", formulaLabels: ["Quad macro-coordinate", "Atomic statistics plane", "Quad crop Phase"],
      note: { kind: "tip", title: "Distinguish CFA errors from layout errors", text: "CFA or Phase errors repeat on a 2×2 or 4×4 cycle while geometry stays continuous. Packing or rowStride errors make later bytes and rows drift from their intended coordinates." },
    },
    remosaic: {
      kicker: "QUAD CFA PROCESSING", title: "Remosaic: permutation and same-color reconstruction", summary: "Convert Quad CFA to standard Bayer semantics by reversible coordinate permutation or same-color bilinear reconstruction.", level: "Reference", readingTime: "About 11 min",
      blocks: [
        { title: "Coordinate permutation", text: "Each axis applies the local order <code>[0,1,2,3] → [0,2,1,3]</code>. Combining both axes rearranges a 4×4 Quad block into Bayer order without interpolating DN. It is deterministic and reversible at the site-order level." },
        { title: "Same-color reconstruction", text: "For each output Bayer site, the implementation finds valid Quad samples of the required color on both axes. Up to four corner combinations are weighted bilinearly; invalid or out-of-range samples are excluded and the remaining weights are renormalized." },
        { title: "Choosing a mode", text: "Permutation preserves measured samples and is useful for structural diagnosis. Same-color reconstruction produces smoother Bayer content but performs more reads and arithmetic and is not reversible." },
      ],
      formulaHeading: "Remosaic equations", formulaLabels: ["One-axis source coordinate", "Two-dimensional weights"],
      note: { kind: "warning", title: "Reconstruction costs more", text: "Permutation reads one source DN per output pixel. Same-color reconstruction searches valid coordinates and may read four corner samples, so large images and repeated zoom operations require more work." },
    },
    demosaic: {
      kicker: "FROM BAYER TO RGB", title: "The actual bilinear Demosaic contract", summary: "Keep the pixel's sampled channel and reconstruct the other two components from valid same-channel neighbors in a 3×3 neighborhood.", level: "Reference", readingTime: "About 10 min",
      blocks: [
        { title: "Processing order", text: "Standard Bayer enters Demosaic directly. Quad CFA first applies the selected Remosaic mode to form processed Bayer data. MONO cannot be Demosaiced to RGB because it has no color-site semantics." },
        { title: "Local reconstruction", text: "The channel sampled at the center keeps its DN. Each missing channel is the floored arithmetic mean of valid neighbors of that channel in the 3×3 neighborhood. Edges have fewer neighbors; missing samples never enter the denominator." },
        { title: "Interpretation", text: "This local, deterministic method is suitable for checking CFA selection, exposure, and channel continuity. It does not suppress false color or zipper artifacts and is not a model of a camera ISP's final image quality." },
      ],
      formulaHeading: "Neighborhood equations", formulaLabels: ["Target-channel set", "Channel reconstruction"],
      note: { kind: "tip", title: "Use it as a diagnostic rendering", text: "Bilinear Demosaic is intentionally explainable. Treat it as a way to inspect sensor organization and values, not as a production color pipeline." },
    },
    rendering: {
      kicker: "DN TO SCREEN", title: "Display normalization, tiles, and LOD", summary: "Separate raw numerical meaning from the 8-bit preview, tiled rendering, and level-of-detail selection.", level: "Advanced", readingTime: "About 10 min",
      blocks: [
        { title: "Display range and exposure", text: "Every display mode retains DN in 16-bit tiles and combines the shared black/white points <code>0≤B&lt;W≤2^bitDepth−1</code>, applicable white balance and <code>2^EV</code> before final clipping and 8-bit quantization. Neither adjustment changes inspected DN, statistics, processing, or export." },
        { title: "One-shot auto range", text: "P1–P99 scans every L0 All DN after the global preview offset in the current full frame, excludes missing samples, and sets the shared black and white points for every display mode. It falls back to Min/Max when P1 equals P99; a flat or fully missing frame keeps the current range. ROI, reconstructed RGB, and the full statistics result are not used." },
        { title: "Tiles and revisions", text: "The viewport requests bounded tiles. Every render belongs to a document generation and render revision; completed work from an older state is rejected as stale rather than overwriting a newer view." },
        { title: "LOD semantics", text: "The ideal level follows zoom and is clamped to the available pyramid. Structural RAW/CFA views preserve sample-site organization instead of averaging them as ordinary RGB pixels. A full preview selects the highest-resolution LOD whose long edge is at most 4096 px." },
      ],
      formulaHeading: "Display and LOD equations", formulaLabels: ["Valid range H > L", "Display exposure", "Ideal LOD", "L1+ channel aggregation"],
      note: { kind: "supplement", title: "A full preview is still a preview", text: "It preserves current display semantics and is useful for sharing, but it does not replace L0 DN export or exact L0 statistics." },
    },
    inspection: {
      kicker: "COORDINATES AND VALIDITY", title: "Pixel inspection, ROI, and missing data", summary: "Read absolute image coordinates, define an inclusive ROI, and keep unavailable samples distinct from numerical zero.", level: "Getting started", readingTime: "About 7 min",
      blocks: [
        { title: "Pixel inspection", text: "At high zoom, the overlay can show the pixel grid and DN. Turning off values keeps the positioning grid and performs no DN lookup. RAW/CFA modes report sampled DN; Demosaic channel views report reconstructed components." },
        { title: "Inclusive ROI", text: "Mouse and coordinate ROI use absolute full-image endpoints <code>(x0,y0)</code> and <code>(x1,y1)</code>, both included. Coordinates must be integers, ordered, and inside the image. A single pixel is therefore a valid 1×1 ROI." },
        { title: "Missing is not zero", text: "A valid coordinate may still lack required source bytes in a partial frame. Preview marks it with a dedicated appearance, statistics count it as missing and exclude it from numerical summaries, and export uses an explicit missing fill value." },
      ],
      formulaHeading: "Inclusive endpoints converted to dimensions", formulaLabels: ["Inclusive ROI rectangle"],
      note: { kind: "danger", title: "Do not substitute zero for absence", text: "DN 0 is a valid measured code. A missing sample has no DN; conflating the two biases histograms, means, variance, and exported sensor data." },
    },
    statistics: {
      kicker: "EXACT STATISTICAL CONTRACT", title: "Histogram, mean, variance, and percentiles", summary: "Scan current-frame L0 CFA DN once, preserve missing-sample traceability, and compute deterministic descriptive statistics.", level: "Reference", readingTime: "About 12 min",
      blocks: [
        { title: "Data range and grouping", text: "Without an ROI the whole frame is scanned; with an ROI only its inclusive rectangle is scanned. Statistics never read screen 8-bit values, LOD, or Demosaic RGB. MONO provides Y; CFA data provides All plus semantic color groups." },
        { title: "Online population variance", text: "Valid DN values update Welford state in scan order. The reported variance describes the current valid ROI population and therefore divides by <code>n</code>, not the unbiased sample denominator <code>n−1</code>. Missing samples do not enter the state." },
        { title: "Exact discrete percentiles", text: "A histogram over the integer DN domain is exact. The percentile rank is floored to <code>[0,n−1]</code>; the result is the first DN whose cumulative count exceeds that rank. Min and max are the first and last occupied bins." },
      ],
      formulaHeading: "Statistical equations", formulaLabels: ["Missing count", "Welford update and population variance", "Discrete percentile"],
      note: { kind: "warning", title: "Measurement boundary", text: "These are single-frame, single-ROI descriptive results. They do not provide temporal noise, exposure-linearity sequences, dark/flat-field conditions, or a complete EMVA 1288 measurement." },
    },
    charts: {
      kicker: "BOUNDED VISUALIZATION", title: "Aggregation and interpretation of statistics charts", summary: "Keep exact summaries while reducing only the number of points sent to the interactive chart renderer.", level: "Advanced", readingTime: "About 8 min",
      blocks: [
        { title: "Histogram aggregation", text: "When the exact histogram has more than 4096 bins, consecutive bins are summed into bounded display buckets and plotted at each bucket midpoint. The underlying counts, mean, variance, and percentiles remain exact." },
        { title: "Profile envelope", text: "Long Row and Column Profiles retain first and last samples and preserve ordered local minima and maxima from each bucket. This min–max envelope keeps narrow spikes visible while bounding the render set to 4096 points." },
        { title: "Interaction", text: "Ordinary wheel input scrolls the document. <code>Ctrl+wheel</code> scales X, <code>Shift+wheel</code> scales Y, and both modifiers scale both axes. Curve visibility, zoom ranges, and chart height are presentation state only." },
        { title: "Pixel/Profile linking", text: "At 12× or above, the canvas pointer or a coordinate entered with <code>P</code> softly highlights both source row and column and marks their exact points in both Profiles. A manual location remains until the next canvas or Profile pointer interaction takes over, and the old location is not restored on leave. Hovering a Row or Column Profile highlights that physical band in the canvas. Linking never pans or zooms either view, stays invisible when outside the current range or statistics ROI, is disabled below 12×, and does not apply to Histogram." },
      ],
      formulaHeading: "Display-reduction equations", formulaLabels: ["Histogram buckets", "Profile min–max envelope"],
      note: { kind: "supplement", title: "Display reduction does not alter summaries", text: "Only chart payload size is reduced. Exact statistics are computed before display aggregation and are never reconstructed from the rendered points." },
    },
    export: {
      kicker: "DETERMINISTIC OUTPUT", title: "Cropping, numerical mapping, and safe writes", summary: "Freeze the source state, validate the target contract, and write original CFA, Remosaic Bayer, or Demosaic RGB48 deterministically.", level: "Reference", readingTime: "About 11 min",
      blocks: [
        { title: "Frozen source contract", text: "Export snapshots the current file generation, frame, descriptor, processing options, crop, missing fill, target Packing, bit depth, endianness, and alignment. A later state change makes the old task stale instead of allowing it to overwrite current intent." },
        { title: "Preserve or scale", text: "Preserve clamps DN to the target maximum. Scale maps the source full scale to the target full scale with integer rounding. The operation is performed on numerical DN, not on the display's 8-bit preview." },
        { title: "Safe replacement", text: "Rows and frames are aligned using the target contract. Output is written through a temporary file and safely replaces the destination only after completion. Cancellation or failure leaves an existing destination intact." },
      ],
      formulaHeading: "Output equations", formulaLabels: ["Source and target full scale", "Preserve and scale", "Aligned output size"],
      note: { kind: "danger", title: "Export safety constraints", text: "The open source file cannot be overwritten. Crop bounds must be valid; fixed MIPI Packing must match its bit depth; target sizes must not overflow; and a stale generation or snapshot is rejected." },
    },
    boundaries: {
      kicker: "FAILURE MODES", title: "Boundary checks, performance, and troubleshooting", summary: "Use visible failure patterns to separate descriptor errors, data absence, algorithm limits, and stale asynchronous work.", level: "Advanced", readingTime: "About 9 min",
      blocks: [
        { title: "Input boundaries", text: "Dimensions are limited to 1–25000 by 1–20000; configurable bit depth is 8–16; Quad Phase is 0–3 on each axis; ROI endpoints are inclusive integers inside the image. Address arithmetic, products, and output sizes are overflow-checked." },
        { title: "Read the symptom", text: "Diagonal tearing suggests width, Packing, or rowStride. A stable 2×2 or 4×4 color cycle suggests CFA/Phase. Frame interference suggests frameStride. <code>valid &lt; expected</code> means some required source bytes were unavailable." },
        { title: "Performance and cancellation", text: "Same-color Remosaic costs more than permutation. Statistics scale roughly with valid L0 ROI pixels. Old rendering, analysis, and export tasks carry revision/generation identifiers and cannot commit after newer state exists." },
      ],
      note: { kind: "warning", title: "Preview tolerance is not export permission", text: "Preview may diagnose short strides and partial frames with bounded missing reads. Export uses stricter validation because its destination layout and source snapshot must be deterministic." },
    },
    glossary: {
      kicker: "TERMS AND CLAIMS", title: "Glossary and interpretation of results", summary: "Use consistent RAW terminology and understand which conclusions eRAW can and cannot support.", level: "Getting started", readingTime: "About 7 min",
      blocks: [
        { title: "Data terms", text: "<code>DN</code> is the integer Digital Number after unpacking and effective-bit extraction; it is not photon count, electron count, or display brightness. <code>Packing</code> describes how pixel bits occupy bytes. <code>Stride</code> is the byte distance between row or frame starts." },
        { title: "Spatial and processing terms", text: "<code>CFA</code> maps coordinates to color sample sites; <code>Phase</code> offsets Quad CFA coordinates. <code>Remosaic</code> converts Quad organization to Bayer semantics. <code>Demosaic</code> reconstructs RGB components. <code>LOD</code> is a multi-resolution preview, and <code>ROI</code> is an inclusive absolute-coordinate region." },
        { title: "What the result means", text: "eRAW can state how the current descriptor interprets bytes, describe current-frame L0 DN over a selected ROI, and produce deterministic output for the selected algorithm. It cannot discover an unknown format by itself, characterize complete sensor noise/linearity, or reproduce a camera ISP's final color." },
      ],
      note: { kind: "supplement", title: "Manual version", text: "This technical reference follows eRAW V1.1.1. Packing, processing, or statistical changes should update code, equations, tests, and all language catalogs as one versioned change." },
    },
  },
};

const ZH_TW_COPY: LocaleCopy = {
  groupTitles: { guide: "使用基礎", data: "資料解讀", processing: "處理與呈現", analysis: "分析與輸出", reference: "邊界與速查" },
  ui: { manualTitle: "使用手冊", subtitle: "技術參考 · 繁體中文", navigationLabel: "使用手冊目錄", home: "手冊首頁", previous: "上一篇", next: "下一篇", first: "已經是第一篇", last: "已經是最後一篇", article: "第 {current} / {total} 篇" },
  admonitionLabels: { tip: "提示", warning: "警告", danger: "錯誤與風險", supplement: "補充說明" },
  sections: {
    start: {
      kicker: "閱讀入口", title: "如何使用這本技術手冊", summary: "從一次可重現的 RAW 檢查開始，再依任務進入資料、演算法、統計或匯出專題。", level: "入門", readingTime: "約 4 分鐘",
      blocks: [
        { title: "描述來源位元組", text: "eRAW 不會猜測未知格式。以 <code>Ctrl+O</code> 開啟檔案後，記錄寬高、Packing、位元深度、CFA、Phase、偏移與步長；描述符就是把位元組轉成座標與 DN 的契約。" },
        { title: "先驗證再解讀", text: "先用 RAW 強度確認行與影格連續，再檢查 CFA 站點與 Phase。畫面可辨識不代表參數正確；規律性的斜切、重複行或週期性色偏更具診斷價值。" },
        { title: "量測並凍結條件", text: "在高倍率檢查 L0 DN，或對包含式 ROI 計算 Histogram 與 Profile。匯出前凍結檔案、影格、描述符、處理模式、裁剪與目標位元深度。" },
      ], note: { kind: "tip", title: "保留最小實驗紀錄", text: "至少記錄來源校驗值、尺寸、Packing、位元深度、CFA/Phase、影格、ROI 與匯出參數。只有輸入條件可重現，結果才可比較。" },
    },
    workflow: {
      kicker: "操作模型", title: "檔案工作階段、畫布與快捷操作", summary: "理解目前文件、影格與觀察狀態的關係，避免把舊結果帶入新檔案。", level: "入門", readingTime: "約 6 分鐘",
      blocks: [
        { title: "文件生命週期", text: "每個實例同一時間只有一個 RAW 文件有效。重新開啟檔案或成功套用新描述符會使舊圖塊與統計失效；<code>Ctrl+W</code> 關閉文件並釋放唯讀映射，但保留已儲存的偏好。" },
        { title: "視圖與 ROI", text: "滾輪以指標下的影像點為錨縮放，左鍵拖曳平移；<code>Ctrl+0</code> 適合視窗，<code>Ctrl+1</code> 回到 100%。多影格檔案以 <code>[</code>/<code>]</code> 切換上一或下一影格且不循環；同尺寸換幀保留視圖，尺寸改變會清除依賴座標的 ROI。" },
        { title: "常用快捷鍵", text: "<code>M</code>/<code>Shift+M</code> 向前或向後循環目前 CFA 支援的主要顯示模式，不包含 R/G/B 通道；<code>R</code>/<code>Shift+R</code> 選取 ROI，<code>P</code> 定位像素，<code>Ctrl+I</code> 統計，<code>Ctrl+E</code> 匯出，<code>F11</code> 原生全螢幕，<code>F1</code> 開啟本手冊。除 <code>F1</code> 和 <code>Esc</code> 外，主視窗快捷鍵在輸入控件、彈出選單或模態對話框啟用時暫停，組合鍵的修飾鍵必須完全相符。" },
      ], note: { kind: "supplement", title: "設定不改變感測器資料", text: "主題、語言、字級、側欄、滾輪速度、快取與減少動態效果只改變互動或資源使用，不改變來源位元組、DN、CFA、統計或確定性匯出。" },
    },
    layout: {
      kicker: "從檔案到影格", title: "檔案配置、步長與影格計數", summary: "用明確的位元組公式定位每個影格、每一行與每個像素群組。", level: "進階", readingTime: "約 9 分鐘",
      blocks: [
        { title: "最小有效行大小", text: "Packing 決定有效寬度 <code>W</code> 至少需要多少位元組。向上取整表示最後一個不完整 MIPI 像素群組仍占用完整儲存群組。" },
        { title: "對齊與顯式步長", text: "小於 1 的對齊值視為 1；只有顯式步長為 0 才自動計算。非零步長以使用者值為準，即使過短而造成重疊，預覽也只會提出風險並執行有界讀取。" },
        { title: "部分尾幀", text: "先從檔案大小扣除檔頭偏移。完整影格後只要仍有位元組，就形成一個可檢查的部分尾幀；缺少來源位元組的像素是缺失樣本，不會補成零。" },
      ], formulaHeading: "位元組配置公式", formulaLabels: ["Unpacked8", "Unpacked16", "MIPI RAW10", "MIPI RAW12", "MIPI RAW14", "向上對齊", "自動配置", "影格計數"], note: { kind: "warning", title: "建議排查順序", text: "整幅斜切或週期錯位時，依序檢查寬度、Packing、rowStride、headerOffset；影格互相干擾時再查 frameStride。CFA 錯誤通常不會讓每行位元組持續漂移。" },
    },
    packing: {
      kicker: "從位元組到 DN", title: "Unpacked 與 MIPI RAW 解碼", summary: "理解位元深度、位元組序、有效位對齊與 MIPI 群組如何形成感測器 DN。", level: "參考", readingTime: "約 10 分鐘",
      blocks: [
        { title: "Unpacked 容器", text: "Unpacked8 每像素讀一個位元組；Unpacked16 依指定端序組成 16-bit 容器。MSB 對齊只套用於 Unpacked，之後再依有效位元深度遮罩。" },
        { title: "MIPI RAW10 與 RAW12", text: "RAW10 以前四個位元組保存高 8 bit，第五個位元組保存四組低 2 bit。RAW12 以前兩個位元組保存高位，第三個位元組保存兩組低 4 bit。" },
        { title: "MIPI RAW14", text: "RAW14 以七個位元組保存四個像素；<code>B0–B3</code> 是高 8 bit，<code>B4–B6</code> 連續承載四組低 6 bit。" },
      ], formulaHeading: "解碼公式", formulaLabels: ["有效位元擷取", "RAW10 第 i 個像素", "RAW12 兩像素群組", "RAW14 低位拼接"], note: { kind: "danger", title: "截斷群組屬於缺失資料", text: "MIPI RAW10/12/14 位元深度固定；最後一組仍需要完整群組位元組。缺少任何必要位元組時，像素即為缺失，不能靜默解釋為 DN 0。" },
    },
    cfa: {
      kicker: "空間取樣語義", title: "Bayer、Quad CFA 與 Phase", summary: "CFA 描述每個座標代表的感測器取樣站點，不是顯示色調。", level: "進階", readingTime: "約 9 分鐘",
      blocks: [
        { title: "Bayer 與 Quad 週期", text: "標準 Bayer 以座標奇偶形成 2×2 週期。Quad CFA 把同色樣本擴成 2×2 區塊，因此基本週期為 4×4；統計仍區分 Gr 與 Gb。" },
        { title: "Phase", text: "Phase 是檔案座標相對 Quad CFA 週期的偏移，兩軸範圍均為 0–3。統計保留十六個原子平面，再於顯示層合併為語義色彩群組。" },
        { title: "裁剪改變原點", text: "標準 Bayer 匯出會把奇數裁剪折算成新的 RGGB/BGGR/GBRG/GRBG；原始 Quad 匯出保留 CFA 類型，並以模四方式更新 Phase。" },
      ], formulaHeading: "站點公式", formulaLabels: ["Quad 宏座標", "統計原子平面", "Quad 裁剪 Phase"], note: { kind: "tip", title: "區分 CFA 與配置錯誤", text: "CFA 或 Phase 錯誤通常以 2×2 或 4×4 週期重複，但幾何仍連續；Packing 或 rowStride 錯誤會讓後續位元組與行持續偏移。" },
    },
    remosaic: {
      kicker: "QUAD CFA 處理", title: "Remosaic：重排與同色重建", summary: "以可逆座標置換或同色雙線性重建，把 Quad CFA 轉成標準 Bayer 語義。", level: "參考", readingTime: "約 11 分鐘",
      blocks: [
        { title: "座標重排", text: "每個軸將局部順序 <code>[0,1,2,3]</code> 轉為 <code>[0,2,1,3]</code>；X/Y 組合後把 4×4 Quad 區塊排成 Bayer，過程不插值 DN，且站點次序可逆。" },
        { title: "同色重建", text: "先確定目標 Bayer 站點，再於兩軸尋找有效同色 Quad 樣本。最多四個角點以雙線性權重合成；無效或越界樣本被排除，剩餘權重重新正規化。" },
        { title: "模式選擇", text: "重排保留實測樣本，適合結構診斷；同色重建較平滑，但讀取與計算更多，也不可逆。" },
      ], formulaHeading: "Remosaic 公式", formulaLabels: ["單軸來源座標", "二維權重"], note: { kind: "warning", title: "重建成本較高", text: "重排每個輸出像素只讀一個來源 DN；同色重建需要搜尋座標並可能讀取四個角點，大圖與頻繁縮放會更耗時。" },
    },
    demosaic: {
      kicker: "從 BAYER 到 RGB", title: "雙線性 Demosaic 的實際口徑", summary: "保留像素自身取樣通道，並從 3×3 鄰域的有效同通道樣本重建其餘兩個分量。", level: "參考", readingTime: "約 10 分鐘",
      blocks: [
        { title: "處理順序", text: "標準 Bayer 直接進入 Demosaic；Quad CFA 先執行所選 Remosaic 形成處理後 Bayer。MONO 沒有色彩站點語義，不能 Demosaic 成 RGB。" },
        { title: "局部重建", text: "中心像素已取樣的通道保留原 DN；缺失通道取 3×3 鄰域內有效同通道樣本的向下取整算術平均。邊緣可用鄰居較少，缺失樣本不進分母。" },
        { title: "結果解讀", text: "此方法局部、確定且易於解釋，適合檢查 CFA、曝光與通道連續性；它不抑制偽色或拉鍊，也不代表相機 ISP 的最終畫質。" },
      ], formulaHeading: "鄰域公式", formulaLabels: ["目標通道集合", "通道重建"], note: { kind: "tip", title: "把它當成診斷渲染", text: "雙線性 Demosaic 的目的在於可解釋地觀察感測器組織與數值，而不是提供成片色彩管線。" },
    },
    rendering: {
      kicker: "從 DN 到螢幕", title: "顯示正規化、圖塊與 LOD", summary: "區分原始數值語義、8-bit 預覽、圖塊渲染與細節層級選擇。", level: "進階", readingTime: "約 10 分鐘",
      blocks: [
        { title: "顯示範圍與曝光", text: "所有顯示模式以 16 位瓦片保留 DN；共用黑白點 <code>0≤B&lt;W≤2^bitDepth−1</code>、適用的白平衡與 <code>2^EV</code> 共同計算，最後才裁切及量化至 8-bit。這不改變 DN、統計、處理或匯出。" },
        { title: "一次性自動範圍", text: "P1–P99 精確掃描目前整幀經整體偏置後的 L0 All DN、排除缺失樣本並設定所有顯示模式共用的黑白點。P1 等於 P99 時回退 Min/Max；平坦或全缺失影格保留目前範圍。它不使用 ROI、重建 RGB 或完整統計結果。" },
        { title: "圖塊與版本", text: "視口請求有界圖塊。每次渲染帶有文件 generation 與 render revision；舊狀態完成的工作會被拒絕為 stale，不得覆蓋新畫面。" },
        { title: "LOD 語義", text: "理想層級依縮放計算並限制於可用金字塔。RAW/CFA 結構視圖保留站點，不把它們當一般 RGB 平均；完整預覽選擇長邊不超過 4096 px 的最高解析度 LOD。" },
      ], formulaHeading: "顯示與 LOD 公式", formulaLabels: ["有效範圍 H > L", "顯示曝光", "理想 LOD", "L1+ 通道聚合"], note: { kind: "supplement", title: "完整預覽仍是預覽", text: "它保留目前顯示語義，適合分享，但不能取代 L0 DN 匯出或精確 L0 統計。" },
    },
    inspection: {
      kicker: "座標與有效性", title: "像素檢查、ROI 與缺失資料", summary: "讀取絕對影像座標、定義包含式 ROI，並讓不可用樣本與數值零保持區別。", level: "入門", readingTime: "約 7 分鐘",
      blocks: [
        { title: "像素檢查", text: "高倍率疊加層可顯示網格與 DN。關閉數值仍保留定位網格且不查詢 DN。RAW/CFA 顯示取樣 DN；Demosaic 通道視圖顯示重建分量。" },
        { title: "包含式 ROI", text: "滑鼠與座標 ROI 使用整幅影像的絕對端點 <code>(x0,y0)</code> 與 <code>(x1,y1)</code>，兩端都包含。座標必須是有序整數且位於影像內，因此單一像素是有效的 1×1 ROI。" },
        { title: "缺失不是零", text: "部分尾幀中的有效座標仍可能缺少來源位元組。預覽用專用外觀標記，統計計入 missing 並排除數值摘要，匯出則使用明確的缺失填充值。" },
      ], formulaHeading: "包含式端點轉換為尺寸", formulaLabels: ["包含式 ROI 矩形"], note: { kind: "danger", title: "不要用零代替缺失", text: "DN 0 是有效碼值；缺失樣本沒有 DN。混淆兩者會扭曲 Histogram、均值、方差與匯出資料。" },
    },
    statistics: {
      kicker: "精確統計口徑", title: "Histogram、均值、方差與百分位", summary: "一次掃描目前影格的 L0 CFA DN，保留缺失可追溯性並計算確定性的描述統計。", level: "參考", readingTime: "約 12 分鐘",
      blocks: [
        { title: "資料範圍與分組", text: "沒有 ROI 時掃描整幀，有 ROI 時只掃描其包含式矩形。統計不讀螢幕 8-bit、LOD 或 Demosaic RGB；MONO 提供 Y，CFA 提供 All 與語義色彩群組。" },
        { title: "線上總體方差", text: "有效 DN 依掃描順序更新 Welford 狀態。結果描述目前有效 ROI 樣本總體，因此分母是 <code>n</code>，不是無偏樣本方差的 <code>n−1</code>；缺失樣本不進狀態。" },
        { title: "精確離散百分位", text: "整數 DN 域的 Histogram 是精確的。百分位秩向下取整至 <code>[0,n−1]</code>，結果為累積計數首次超過該秩的 DN。" },
      ], formulaHeading: "統計公式", formulaLabels: ["缺失計數", "Welford 更新與總體方差", "離散百分位"], note: { kind: "warning", title: "量測邊界", text: "這些是單幀、單 ROI 的描述統計，不包含多幀 temporal noise、曝光線性序列、暗場/平場條件或完整 EMVA 1288 量測。" },
    },
    charts: {
      kicker: "有界視覺化", title: "統計圖表的聚合與閱讀", summary: "保留精確摘要，只降低送入互動圖表渲染器的點數。", level: "進階", readingTime: "約 8 分鐘",
      blocks: [
        { title: "Histogram 聚合", text: "精確 Histogram 超過 4096 bins 時，連續 bins 合併成有界顯示桶並以桶中點繪製；原始計數、均值、方差與百分位保持精確。" },
        { title: "Profile 包絡", text: "長 Row/Column Profile 保留首尾樣本，並保留每桶依原順序排列的局部最小與最大值，使窄尖峰仍可見且渲染點不超過 4096。" },
        { title: "互動", text: "一般滾輪捲動文件；<code>Ctrl+滾輪</code> 縮放 X，<code>Shift+滾輪</code> 縮放 Y，兩者同按縮放雙軸。曲線、範圍與圖高只屬於呈現狀態。" },
        { title: "像素與 Profile 聯動", text: "畫布達到 12× 後，滑鼠像素或按 <code>P</code> 輸入的座標會柔光標示來源行列，並在兩個 Profile 標出精確點。手動定位保留到下一次畫布或 Profile 滑鼠互動，隨後由滑鼠接管，離開後不會恢復舊定位點；懸停 Row/Column Profile 則反向標示實體行或列。聯動不平移或縮放，超出目前範圍或統計 ROI 時保持不可見，低於 12× 關閉，Histogram 不參與。" },
      ], formulaHeading: "顯示降採樣公式", formulaLabels: ["Histogram 顯示桶", "Profile min–max 包絡"], note: { kind: "supplement", title: "顯示降採樣不改變摘要", text: "只限制圖表負載；精確統計在聚合前完成，絕不從畫面點反推。" },
    },
    export: {
      kicker: "確定性輸出", title: "裁剪、數值映射與安全寫入", summary: "凍結來源狀態、驗證目標契約，再確定性寫出原始 CFA、Remosaic Bayer 或 Demosaic RGB48。", level: "參考", readingTime: "約 11 分鐘",
      blocks: [
        { title: "凍結來源契約", text: "匯出快照包含 generation、影格、描述符、處理選項、裁剪、缺失填值、目標 Packing、位元深度、端序與對齊。後續狀態改變會讓舊任務 stale。" },
        { title: "Preserve 或 Scale", text: "Preserve 把 DN 夾至目標最大值；Scale 以整數捨入把來源滿量程映射至目標滿量程。操作對象是 DN，不是 8-bit 顯示預覽。" },
        { title: "安全取代", text: "依目標契約對齊行與影格。先寫暫存檔，完成後才安全取代目的地；取消或失敗不破壞既有檔案。" },
      ], formulaHeading: "輸出公式", formulaLabels: ["來源與目標滿量程", "Preserve 與 Scale", "對齊後輸出大小"], note: { kind: "danger", title: "匯出安全限制", text: "不能覆寫目前開啟的來源檔；裁剪必須有效；固定 MIPI Packing 必須匹配位元深度；大小不得溢位；stale generation 或快照會被拒絕。" },
    },
    boundaries: {
      kicker: "失敗模式", title: "邊界檢查、效能與排錯", summary: "依可見症狀區分描述符錯誤、資料缺失、演算法限制與過期非同步工作。", level: "進階", readingTime: "約 9 分鐘",
      blocks: [
        { title: "輸入邊界", text: "尺寸限制為 1–25000 × 1–20000；可設定位元深度為 8–16；Quad Phase 每軸 0–3；ROI 端點為影像內的包含式整數。位址、乘法與輸出大小均檢查溢位。" },
        { title: "從症狀定位", text: "斜切通常指向寬度、Packing 或 rowStride；穩定的 2×2/4×4 色彩週期指向 CFA/Phase；影格互擾指向 frameStride；<code>valid &lt; expected</code> 表示來源位元組不足。" },
        { title: "效能與取消", text: "同色 Remosaic 比重排昂貴；統計成本約隨有效 L0 ROI 像素數成長；舊渲染、統計與匯出任務攜帶 revision/generation，不得提交到新狀態。" },
      ], note: { kind: "warning", title: "預覽容錯不等於允許匯出", text: "預覽可以有界方式診斷短步長與部分影格；匯出必須確保來源快照與目標配置確定，因此驗證更嚴格。" },
    },
    glossary: {
      kicker: "術語與結論", title: "術語表與結果解讀", summary: "統一 RAW 工作流程中的關鍵術語，並理解 eRAW 能與不能支持哪些結論。", level: "入門", readingTime: "約 7 分鐘",
      blocks: [
        { title: "資料術語", text: "<code>DN</code> 是解包與有效位擷取後的整數 Digital Number，不等於光子、電子或顯示亮度。<code>Packing</code> 描述像素位元如何進入位元組；<code>Stride</code> 是相鄰行或影格起點的位元組距離。" },
        { title: "空間與處理術語", text: "<code>CFA</code> 把座標映射到色彩站點；<code>Phase</code> 偏移 Quad CFA。<code>Remosaic</code> 轉成 Bayer 語義，<code>Demosaic</code> 重建 RGB，<code>LOD</code> 是多解析度預覽，<code>ROI</code> 是包含式絕對座標區域。" },
        { title: "結果能說明什麼", text: "eRAW 能說明目前描述符如何解讀位元組、目前影格 ROI 的 L0 DN 分布，以及所選演算法的確定性輸出；不能自行辨識未知格式、完整量測感測器噪聲/線性或重現相機 ISP 最終色彩。" },
      ], note: { kind: "supplement", title: "手冊版本", text: "本技術參考與 eRAW V1.1.1 同步。Packing、處理或統計變更應把程式、公式、測試與所有語言目錄作為同一版本變更維護。" },
    },
  },
};

const JA_COPY: LocaleCopy = {
  groupTitles: { guide: "基本操作", data: "データの解釈", processing: "処理と表示", analysis: "解析と出力", reference: "境界条件とリファレンス" },
  ui: { manualTitle: "ユーザーマニュアル", subtitle: "技術リファレンス · 日本語", navigationLabel: "ユーザーマニュアル目次", home: "マニュアル先頭", previous: "前の記事", next: "次の記事", first: "最初の記事です", last: "最後の記事です", article: "第 {current} / {total} 記事" },
  admonitionLabels: { tip: "ヒント", warning: "警告", danger: "エラーと危険", supplement: "補足" },
  sections: {
    start: { kicker: "読み方", title: "この技術マニュアルの使い方", summary: "再現可能な RAW 検査から始め、目的に応じてデータ、アルゴリズム、統計、出力の章へ進みます。", level: "入門", readingTime: "約 4 分",
      blocks: [
        { title: "バイト列を記述する", text: "eRAW は未知形式を推測しません。<code>Ctrl+O</code> で開き、幅、高さ、Packing、bit depth、CFA、Phase、offset、stride を記録します。この descriptor がバイトを座標と DN に変換する契約です。" },
        { title: "解釈前に検証する", text: "まず RAW 強度で行と frame の連続性を確認し、次に CFA site と Phase を調べます。高倍率 DN または包含 ROI の Histogram/Profile を記録し、export 前にすべての条件を固定します。" },
      ], note: { kind: "tip", title: "最小限の実験記録を残す", text: "source checksum、寸法、Packing、bit depth、CFA/Phase、frame、ROI、export 設定を保存してください。入力条件を再現できて初めて結果を比較できます。" } },
    workflow: { kicker: "操作モデル", title: "ファイルセッション、キャンバス、ショートカット", summary: "現在の document、frame、表示状態の関係を理解し、古い結果を新しいファイルへ持ち込まないようにします。", level: "入門", readingTime: "約 6 分",
      blocks: [
        { title: "document の寿命", text: "各インスタンスで有効な RAW document は常に一つです。別ファイルを開くか descriptor を適用すると旧 tile と統計は無効になります。<code>Ctrl+W</code> は read-only mapping を解放しますが、保存済み設定は残します。" },
        { title: "表示と操作", text: "wheel は pointer 下を基準に zoom、左 drag は pan です。<code>Ctrl+0</code> は fit、<code>Ctrl+1</code> は 100%。複数フレームでは <code>[</code>/<code>]</code> で前後へ移動し、端では循環しません。<code>M</code>/<code>Shift+M</code> は現在の CFA が対応する主要表示モードだけを順方向/逆方向に切り替え、R/G/B 表示は対象外です。<code>R</code> は ROI、<code>P</code> は pixel、<code>Ctrl+I</code> は統計、<code>Ctrl+E</code> は export、<code>F1</code> は本マニュアルです。<code>F1</code> と <code>Esc</code> を除くメインウィンドウのショートカットは、入力欄、ポップアップメニュー、モーダルダイアログの操作中は停止し、修飾キーも完全一致で判定されます。" },
      ], note: { kind: "supplement", title: "表示設定は sensor data を変更しない", text: "theme、language、font size、sidebar、wheel speed、cache は source bytes、DN、CFA、統計、確定的 export を変更しません。" } },
    layout: { kicker: "ファイルから FRAME へ", title: "ファイル配置、stride、frame 数", summary: "明示的なバイト式で各 frame、row、packed pixel group を特定します。", level: "上級", readingTime: "約 9 分",
      blocks: [
        { title: "最小 row size", text: "Packing が有効幅 <code>W</code> の最小 byte 数を決めます。切り上げにより、最後の不完全な MIPI group も完全な storage group を占有します。" },
        { title: "stride と partial frame", text: "明示 stride が 0 のときだけ自動計算します。headerOffset を除いた後、完全 frame の後に byte が残れば一つの partial frame とします。読めない pixel は missing であり、0 ではありません。" },
      ], formulaHeading: "バイト配置式", formulaLabels: ["Unpacked8", "Unpacked16", "MIPI RAW10", "MIPI RAW12", "MIPI RAW14", "切り上げ alignment", "自動配置", "frame 数"], note: { kind: "warning", title: "推奨確認順序", text: "斜めのずれは width、Packing、rowStride、headerOffset の順に確認し、frame 間干渉では frameStride を確認します。" } },
    packing: { kicker: "BYTE から DN へ", title: "Unpacked と MIPI RAW の decode", summary: "bit depth、endianness、有効 bit alignment、MIPI group から sensor DN が得られる過程を示します。", level: "リファレンス", readingTime: "約 10 分",
      blocks: [
        { title: "Unpacked container", text: "Unpacked8 は 1 byte、Unpacked16 は選択 endianness で 2 byte を結合します。MSB alignment は Unpacked のみで、その後に有効 bit depth の mask を適用します。" },
        { title: "固定 MIPI group", text: "RAW10 は 5 byte/4 pixel、RAW12 は 3 byte/2 pixel、RAW14 は 7 byte/4 pixel です。endianness と有効 bit 位置はこれらの固定 Packing には作用しません。" },
      ], formulaHeading: "decode 式", formulaLabels: ["有効 bit 抽出", "RAW10 pixel i", "RAW12 pair", "RAW14 low-bit 結合"], note: { kind: "danger", title: "切れた group は missing", text: "必要 byte が一つでも無い pixel は missing です。DN 0 として扱ってはいけません。" } },
    cfa: { kicker: "空間サンプリング", title: "Bayer、Quad CFA、Phase", summary: "CFA は表示色ではなく、各座標が表す sensor sample site を定義します。", level: "上級", readingTime: "約 9 分",
      blocks: [
        { title: "周期と Phase", text: "標準 Bayer は 2×2、Quad CFA は同色 2×2 block による 4×4 周期です。Phase は Quad 周期に対する file coordinate offset で、各軸 0–3 です。" },
        { title: "crop", text: "crop は出力原点を移動します。標準 Bayer は RGGB/BGGR/GBRG/GRBG を更新し、元 Quad CFA の export は型を保って Phase を mod 4 で更新します。" },
      ], formulaHeading: "site 式", formulaLabels: ["Quad macro coordinate", "統計 atomic plane", "Quad crop Phase"], note: { kind: "tip", title: "CFA と layout error の区別", text: "CFA/Phase error は 2×2 または 4×4 周期で繰り返します。Packing/rowStride error は後続 byte の座標を連続してずらします。" } },
    remosaic: { kicker: "QUAD CFA 処理", title: "Remosaic：並べ替えと同色再構成", summary: "可逆な座標 permutation または同色 bilinear reconstruction で Quad CFA を Bayer semantics に変換します。", level: "リファレンス", readingTime: "約 11 分",
      blocks: [
        { title: "座標 permutation", text: "各軸で <code>[0,1,2,3] → [0,2,1,3]</code> を適用し、DN を補間せず 4×4 Quad block を Bayer 順へ並べ替えます。site order は可逆です。" },
        { title: "同色再構成", text: "目的 Bayer site と同色の有効 Quad sample を両軸で探し、最大四つの corner を bilinear weight で合成します。無効 sample は除外し weight を再正規化します。" },
      ], formulaHeading: "Remosaic 式", formulaLabels: ["1 軸 source coordinate", "2 次元 weight"], note: { kind: "warning", title: "再構成は高コスト", text: "permutation は output pixel ごとに 1 DN、同色再構成は最大 4 corner を読むため大画像では遅くなります。" } },
    demosaic: { kicker: "BAYER から RGB へ", title: "bilinear Demosaic の実際の仕様", summary: "自身の sampled channel を保持し、3×3 近傍の有効な同 channel sample から残りを再構成します。", level: "リファレンス", readingTime: "約 10 分",
      blocks: [
        { title: "処理順序", text: "Bayer は直接、Quad CFA は選択した Remosaic 後に Demosaic します。MONO には color-site semantics がないため RGB 化できません。" },
        { title: "局所平均", text: "center の sampled channel は元 DN を保持します。欠けた channel は 3×3 内の有効な同 channel sample の算術平均を floor します。edge は sample が少なく、missing は分母に入りません。" },
      ], formulaHeading: "近傍式", formulaLabels: ["対象 channel 集合", "channel 再構成"], note: { kind: "tip", title: "診断 rendering として使う", text: "局所的で説明可能な方法であり、CFA と連続性の確認向けです。camera ISP の最終画質を表しません。" } },
    rendering: { kicker: "DN から画面へ", title: "表示正規化、tile、LOD", summary: "raw 数値、8-bit preview、tile rendering、detail level を分離して理解します。", level: "上級", readingTime: "約 10 分",
      blocks: [
        { title: "表示範囲と露出", text: "全モードで DN を 16-bit タイルに保持し、共通の黒点・白点 <code>0≤B&lt;W≤2^bitDepth−1</code>、適用するホワイトバランス、<code>2^EV</code> をまとめて計算してから最後にクリップと 8-bit 量子化を行います。DN、統計、処理、export は変更しません。" },
        { title: "一回限りの自動範囲", text: "P1–P99 は現在のフレーム全体の全体オフセット適用後 L0 All DN を正確に走査し、missing を除外して全表示モード共通の黒点と白点を設定します。P1=P99 なら Min/Max にフォールバックし、平坦または全欠損なら現在範囲を維持します。ROI、再構成 RGB、完全な統計結果は使いません。" },
        { title: "tile と LOD", text: "render は generation/revision を持ち、古い完了結果は stale として拒否されます。RAW/CFA LOD は site 構造を保持し、full preview は長辺 4096 px 以下の最高解像度を選びます。" },
      ], formulaHeading: "表示と LOD の式", formulaLabels: ["有効範囲 H > L", "表示露出", "理想 LOD", "L1+ チャンネル集約"], note: { kind: "supplement", title: "full preview も preview", text: "現在の表示 semantics を共有する画像であり、L0 DN export や正確な L0 統計の代替ではありません。" } },
    inspection: { kicker: "座標と有効性", title: "ピクセル検査、ROI、欠損データ", summary: "絶対座標と包含 ROI を使い、欠損 sample と数値 0 を区別します。", level: "入門", readingTime: "約 7 分",
      blocks: [
        { title: "pixel と ROI", text: "高 zoom では grid と DN を表示できます。値を無効にしても grid は残り DN lookup は行いません。ROI の両 endpoint は full-image 絶対座標として含まれ、1×1 ROI も有効です。" },
        { title: "missing は 0 ではない", text: "partial frame では座標が有効でも source byte が無い場合があります。preview は専用表示、統計は missing count、export は明示 fill value を使います。" },
      ], formulaHeading: "包含 endpoint から寸法へ", formulaLabels: ["包含 ROI rectangle"], note: { kind: "danger", title: "欠損を 0 に置換しない", text: "DN 0 は有効な測定 code です。missing sample には DN がなく、混同すると統計と出力を歪めます。" } },
    statistics: { kicker: "正確な統計仕様", title: "Histogram、平均、分散、percentile", summary: "現在 frame の L0 CFA DN を一回走査し、missing を追跡しながら確定的な記述統計を計算します。", level: "リファレンス", readingTime: "約 12 分",
      blocks: [
        { title: "範囲と grouping", text: "ROI 無しは全 frame、有りは包含 rectangle のみです。画面 8-bit、LOD、Demosaic RGB は読みません。MONO は Y、CFA は All と色 group を提供します。" },
        { title: "母分散と percentile", text: "有効 DN を Welford 法で更新し、現在 ROI を母集団として <code>n</code> で割ります。percentile は exact integer Histogram の累積 count が rank を初めて超える DN です。" },
      ], formulaHeading: "統計式", formulaLabels: ["missing count", "Welford 更新と母分散", "離散 percentile"], note: { kind: "warning", title: "測定範囲", text: "単一 frame/ROI の記述統計です。temporal noise、露光 linearity、dark/flat 条件、完全な EMVA 1288 測定ではありません。" } },
    charts: { kicker: "有界な可視化", title: "統計 chart の集約と読み方", summary: "正確な summary を保ち、interactive renderer に渡す点数だけを削減します。", level: "上級", readingTime: "約 8 分",
      blocks: [
        { title: "Histogram", text: "4096 bins を超える exact Histogram は連続 bin を合計して midpoint に描画します。count、平均、分散、percentile は exact のままです。" },
        { title: "Profile envelope", text: "長い Profile は first/last と各 bucket の ordered min/max を保持し、細い spike を残しながら 4096 points に制限します。" },
        { title: "Pixel/Profile 連動", text: "Canvas が 12× 以上では、pointer または <code>P</code> で入力した座標の source row/column を soft glow で示し、両 Profile の exact point を表示します。手動位置は次の Canvas または Profile pointer 操作まで保持され、その後は pointer が引き継ぎ、leave 後に古い位置を復元しません。Row/Column Profile hover は対応する物理行/列を逆方向に強調します。どの view も pan/zoom せず、現在範囲または統計 ROI 外では見えず、12× 未満と Histogram では無効です。" },
      ], formulaHeading: "表示削減式", formulaLabels: ["Histogram bucket", "Profile min–max envelope"], note: { kind: "supplement", title: "表示削減は summary を変えない", text: "chart payload だけを減らします。exact statistics は集約前に計算されます。" } },
    export: { kicker: "確定的出力", title: "crop、数値 mapping、安全な書き込み", summary: "source state と target contract を固定し、CFA、Remosaic Bayer、Demosaic RGB48 を確定的に出力します。", level: "リファレンス", readingTime: "約 11 分",
      blocks: [
        { title: "snapshot と mapping", text: "export は generation、frame、descriptor、処理、crop、missing fill、target Packing、bit depth、endianness、alignment を snapshot 化します。Preserve は clamp、Scale は source full scale を target へ整数 mapping します。" },
        { title: "安全な置換", text: "target contract で row/frame を align し temporary file へ書き、完了後のみ置換します。cancel/error は既存 destination を保持します。" },
      ], formulaHeading: "出力式", formulaLabels: ["source/target full scale", "Preserve と Scale", "aligned output size"], note: { kind: "danger", title: "export 安全条件", text: "open source の上書き、無効 crop、bit depth 不一致、size overflow、stale generation は拒否されます。" } },
    boundaries: { kicker: "失敗モード", title: "境界検査、性能、トラブルシュート", summary: "descriptor error、missing data、algorithm limit、stale async work を症状から区別します。", level: "上級", readingTime: "約 9 分",
      blocks: [
        { title: "主な境界", text: "寸法は 1–25000 × 1–20000、bit depth は 8–16、Quad Phase は各軸 0–3、ROI は画像内の包含整数 endpoint です。address、積、output size は overflow check されます。" },
        { title: "症状", text: "斜めずれは width/Packing/rowStride、2×2/4×4 色周期は CFA/Phase、frame 干渉は frameStride、<code>valid &lt; expected</code> は不足 source byte を示します。" },
      ], note: { kind: "warning", title: "preview の許容と export は別", text: "preview は短い stride や partial frame を診断できますが、export は確定的 layout と snapshot のためより厳格です。" } },
    glossary: { kicker: "用語と主張", title: "用語集と結果の解釈", summary: "RAW workflow の用語を統一し、eRAW の結果が何を意味するかを明確にします。", level: "入門", readingTime: "約 7 分",
      blocks: [
        { title: "データ用語", text: "<code>DN</code> は unpack 後の Digital Number で、光子、電子、表示輝度ではありません。<code>Packing</code> は bit の byte 配置、<code>Stride</code> は row/frame start 間の byte 距離です。" },
        { title: "空間と結論", text: "<code>CFA</code>、<code>Phase</code>、<code>Remosaic</code>、<code>Demosaic</code>、<code>LOD</code>、<code>ROI</code> は別の責務です。eRAW は現在 descriptor と ROI の L0 DN、選択 algorithm の出力を説明できますが、未知形式や sensor 全特性、camera ISP 色は推定しません。" },
      ], note: { kind: "supplement", title: "マニュアル版", text: "本リファレンスは eRAW V1.1.1 に対応します。Packing、処理、統計の変更時は code、式、test、全言語 catalog を同時更新します。" } },
  },
};

const ES_COPY: LocaleCopy = {
  groupTitles: { guide: "Uso básico", data: "Interpretación de datos", processing: "Procesamiento y visualización", analysis: "Análisis y salida", reference: "Límites y referencia" },
  ui: { manualTitle: "Manual de usuario", subtitle: "Referencia técnica · Español", navigationLabel: "Índice del manual", home: "Inicio del manual", previous: "Anterior", next: "Siguiente", first: "Este es el primer artículo", last: "Este es el último artículo", article: "Artículo {current} / {total}" },
  admonitionLabels: { tip: "CONSEJO", warning: "ADVERTENCIA", danger: "ERROR Y RIESGO", supplement: "NOTA ADICIONAL" },
  sections: {
    start: { kicker: "RUTA DE LECTURA", title: "Cómo usar este manual técnico", summary: "Empiece con una inspección RAW reproducible y continúe con datos, algoritmos, estadísticas o exportación según la tarea.", level: "Introducción", readingTime: "Unos 4 min",
      blocks: [{ title: "Describir los bytes", text: "eRAW no adivina formatos desconocidos. Abra con <code>Ctrl+O</code> y registre dimensiones, Packing, profundidad de bits, CFA, Phase, offsets y strides: el descriptor es el contrato que convierte bytes en coordenadas y DN." }, { title: "Validar antes de interpretar", text: "Compruebe primero la continuidad RAW y después los sitios CFA y Phase. Inspeccione DN L0 o Histogram/Profile de un ROI inclusivo y congele todas las condiciones antes de exportar." }],
      note: { kind: "tip", title: "Conserve un registro mínimo", text: "Guarde checksum, dimensiones, Packing, profundidad, CFA/Phase, frame, ROI y parámetros de exportación. Solo se pueden comparar resultados con entradas reproducibles." } },
    workflow: { kicker: "MODELO OPERATIVO", title: "Sesiones de archivo, lienzo y atajos", summary: "Relacione documento, frame y estado de vista para no reutilizar resultados obsoletos.", level: "Introducción", readingTime: "Unos 6 min",
      blocks: [{ title: "Ciclo del documento", text: "Cada instancia mantiene un documento RAW activo. Abrir otro archivo o aplicar un descriptor invalida tiles y estadísticas anteriores. <code>Ctrl+W</code> libera el mapeo de solo lectura sin borrar preferencias guardadas." }, { title: "Vista y tareas", text: "La rueda amplía bajo el puntero y el arrastre izquierdo desplaza. <code>Ctrl+0</code> ajusta y <code>Ctrl+1</code> vuelve al 100%. En archivos con varios fotogramas, <code>[</code>/<code>]</code> retrocede o avanza sin volver al otro extremo. <code>M</code>/<code>Shift+M</code> recorre hacia delante o atrás solo los modos de visualización principales compatibles con el CFA actual; R/G/B quedan fuera. <code>R</code> crea ROI, <code>Ctrl+I</code> abre estadísticas, <code>Ctrl+E</code> exporta y <code>F1</code> abre este manual. Salvo <code>F1</code> y <code>Esc</code>, los atajos de la ventana principal se suspenden mientras haya un campo, menú emergente o diálogo modal activo, y los modificadores deben coincidir exactamente." }],
      note: { kind: "supplement", title: "La presentación no modifica los datos", text: "Tema, idioma, tamaño de fuente, panel, velocidad, caché y movimiento reducido no cambian bytes, DN, CFA, estadísticas ni exportación determinista." } },
    layout: { kicker: "DEL ARCHIVO AL FRAME", title: "Diseño de archivo, strides y recuento de frames", summary: "Localice cada frame, fila y grupo de píxeles con ecuaciones explícitas de bytes.", level: "Avanzado", readingTime: "Unos 9 min",
      blocks: [{ title: "Tamaño mínimo de fila", text: "Packing determina los bytes mínimos para el ancho activo <code>W</code>. El redondeo superior hace que un último grupo MIPI incompleto ocupe un grupo de almacenamiento completo." }, { title: "Strides y frame parcial", text: "Solo un stride explícito igual a cero activa el cálculo automático. Tras retirar headerOffset, cualquier byte restante crea un frame parcial inspeccionable; los píxeles sin bytes suficientes son missing, no cero." }],
      formulaHeading: "Ecuaciones de disposición", formulaLabels: ["Unpacked8", "Unpacked16", "MIPI RAW10", "MIPI RAW12", "MIPI RAW14", "Alineación superior", "Diseño automático", "Recuento de frames"], note: { kind: "warning", title: "Orden de diagnóstico", text: "Para cortes diagonales revise ancho, Packing, rowStride y headerOffset; para interferencia entre frames revise frameStride." } },
    packing: { kicker: "DE BYTES A DN", title: "Decodificación Unpacked y MIPI RAW", summary: "Entienda cómo profundidad, endianness, alineación de bits y grupos MIPI forman el DN del sensor.", level: "Referencia", readingTime: "Unos 10 min",
      blocks: [{ title: "Contenedores Unpacked", text: "Unpacked8 lee un byte; Unpacked16 combina dos según el endianness. La alineación MSB solo se aplica a Unpacked y después se enmascara la profundidad efectiva." }, { title: "Grupos MIPI fijos", text: "RAW10 usa 5 bytes/4 píxeles, RAW12 3 bytes/2 píxeles y RAW14 7 bytes/4 píxeles. Endianness y posición de bits válidos no se aplican a estos Packing fijos." }],
      formulaHeading: "Ecuaciones de decodificación", formulaLabels: ["Extracción de bits válidos", "Píxel i de RAW10", "Par RAW12", "Ensamblado RAW14"], note: { kind: "danger", title: "Un grupo truncado es dato ausente", text: "Si falta cualquier byte requerido, el píxel es missing y nunca debe interpretarse silenciosamente como DN 0." } },
    cfa: { kicker: "MUESTREO ESPACIAL", title: "Bayer, Quad CFA y Phase", summary: "CFA define el sitio de muestreo del sensor en cada coordenada, no un tinte de pantalla.", level: "Avanzado", readingTime: "Unos 9 min",
      blocks: [{ title: "Período y Phase", text: "Bayer estándar tiene período 2×2; Quad CFA crea bloques 2×2 del mismo color y período 4×4. Phase es el offset de coordenadas dentro de ese período, de 0 a 3 por eje." }, { title: "Recorte", text: "El recorte mueve el origen. Bayer actualiza RGGB/BGGR/GBRG/GRBG; la exportación Quad original conserva el tipo y actualiza Phase módulo cuatro." }],
      formulaHeading: "Ecuaciones de sitios", formulaLabels: ["Coordenada macro Quad", "Plano atómico estadístico", "Phase tras recorte Quad"], note: { kind: "tip", title: "Distinguir CFA de layout", text: "Un error CFA/Phase se repite en 2×2 o 4×4 sin romper la geometría; Packing/rowStride desplaza continuamente bytes posteriores." } },
    remosaic: { kicker: "PROCESAMIENTO QUAD CFA", title: "Remosaic: permutación y reconstrucción del mismo color", summary: "Convierta Quad CFA en Bayer mediante permutación reversible o reconstrucción bilineal del mismo color.", level: "Referencia", readingTime: "Unos 11 min",
      blocks: [{ title: "Permutación", text: "Cada eje aplica <code>[0,1,2,3] → [0,2,1,3]</code>. La combinación reordena el bloque Quad 4×4 sin interpolar DN y es reversible en el orden de sitios." }, { title: "Reconstrucción", text: "Para cada sitio Bayer se buscan muestras Quad válidas del mismo color. Hasta cuatro esquinas se combinan con pesos bilineales; las inválidas se excluyen y los pesos restantes se normalizan." }],
      formulaHeading: "Ecuaciones de Remosaic", formulaLabels: ["Coordenada fuente en un eje", "Pesos bidimensionales"], note: { kind: "warning", title: "Mayor coste", text: "La permutación lee un DN por salida; la reconstrucción puede buscar y leer cuatro esquinas, por lo que cuesta más en imágenes grandes." } },
    demosaic: { kicker: "DE BAYER A RGB", title: "Contrato real del Demosaic bilineal", summary: "Conserve el canal muestreado y reconstruya los otros con vecinos válidos del mismo canal en 3×3.", level: "Referencia", readingTime: "Unos 10 min",
      blocks: [{ title: "Orden", text: "Bayer entra directamente; Quad CFA aplica antes el Remosaic elegido. MONO no puede producir RGB porque carece de semántica de sitios de color." }, { title: "Media local", text: "El canal central conserva su DN. Cada canal ausente usa la media aritmética truncada de vecinos válidos del mismo canal; los missing no entran en el denominador." }],
      formulaHeading: "Ecuaciones de vecindad", formulaLabels: ["Conjunto del canal objetivo", "Reconstrucción de canal"], note: { kind: "tip", title: "Render diagnóstico", text: "Es local, determinista y explicable; sirve para revisar CFA y continuidad, no representa la calidad final de un ISP de cámara." } },
    rendering: { kicker: "DE DN A PANTALLA", title: "Normalización, tiles y LOD", summary: "Separe el valor RAW de la vista previa de 8 bits, el render por tiles y la selección LOD.", level: "Avanzado", readingTime: "Unos 10 min",
      blocks: [{ title: "Rango y exposición", text: "Todos los modos conservan DN en tiles de 16 bits y combinan los puntos negro/blanco compartidos <code>0≤B&lt;W≤2^bitDepth−1</code>, el balance aplicable y <code>2^EV</code> antes del recorte y la cuantificación final a 8 bits. No cambia DN, estadísticas, procesamiento ni exportación." }, { title: "Rango automático puntual", text: "P1–P99 escanea exactamente los DN L0 All tras el desplazamiento global del fotograma completo, excluye missing y fija los puntos compartidos por todos los modos. Si P1=P99 usa Min/Max; un fotograma plano o totalmente ausente conserva el rango. No usa ROI, RGB reconstruido ni el resultado estadístico completo." }, { title: "Tiles y LOD", text: "Cada render lleva generation/revision y un resultado antiguo se rechaza como stale. Los LOD RAW/CFA conservan sitios; la vista completa elige el LOD de mayor resolución con lado largo ≤4096 px." }],
      formulaHeading: "Ecuaciones de pantalla y LOD", formulaLabels: ["Rango válido H > L", "Exposición de pantalla", "LOD ideal", "Agregación de canales L1+"], note: { kind: "supplement", title: "La vista completa sigue siendo preview", text: "Sirve para compartir la presentación, pero no sustituye DN L0 ni estadísticas exactas L0." } },
    inspection: { kicker: "COORDENADAS Y VALIDEZ", title: "Inspección de píxeles, ROI y datos ausentes", summary: "Use coordenadas absolutas y ROI inclusivo manteniendo separados los datos ausentes y el cero.", level: "Introducción", readingTime: "Unos 7 min",
      blocks: [{ title: "Píxel y ROI", text: "A gran zoom se muestran rejilla y DN. Desactivar valores conserva la rejilla sin consultar DN. Ambos extremos del ROI son coordenadas absolutas incluidas; un único píxel forma un ROI 1×1 válido." }, { title: "Missing no es cero", text: "En un frame parcial puede faltar el byte de una coordenada válida. Preview lo marca, estadísticas lo cuentan y excluyen, y exportación usa un fill explícito." }],
      formulaHeading: "Extremos inclusivos a dimensiones", formulaLabels: ["Rectángulo ROI inclusivo"], note: { kind: "danger", title: "No sustituya ausencia por cero", text: "DN 0 es un código medido válido. Confundirlo con missing sesga Histogram, media, varianza y salida." } },
    statistics: { kicker: "CONTRATO ESTADÍSTICO EXACTO", title: "Histogram, media, varianza y percentiles", summary: "Escanee una vez DN CFA L0 del frame actual y calcule estadísticas deterministas conservando missing.", level: "Referencia", readingTime: "Unos 12 min",
      blocks: [{ title: "Rango y grupos", text: "Sin ROI se escanea el frame; con ROI, su rectángulo inclusivo. Nunca se leen 8-bit de pantalla, LOD ni RGB Demosaic. MONO ofrece Y y CFA ofrece All y grupos de color." }, { title: "Varianza de población", text: "Welford actualiza solo DN válidos y divide por <code>n</code>, porque el ROI actual es la población. Los percentiles proceden del Histogram entero exacto y su acumulado." }],
      formulaHeading: "Ecuaciones estadísticas", formulaLabels: ["Recuento missing", "Welford y varianza de población", "Percentil discreto"], note: { kind: "warning", title: "Límite de medición", text: "Son estadísticas descriptivas de un frame y ROI; no son ruido temporal, linealidad de exposición ni una medición EMVA 1288 completa." } },
    charts: { kicker: "VISUALIZACIÓN ACOTADA", title: "Agregación y lectura de gráficos", summary: "Conserve resúmenes exactos reduciendo solo los puntos enviados al render interactivo.", level: "Avanzado", readingTime: "Unos 8 min",
      blocks: [{ title: "Histogram", text: "Si hay más de 4096 bins, se suman bins consecutivos y se dibuja su punto medio. Recuentos, media, varianza y percentiles siguen exactos." }, { title: "Profile", text: "Los Profiles largos conservan primero, último y mínimos/máximos ordenados por bucket para mantener picos con un máximo de 4096 puntos." }, { title: "Enlace píxel/Profile", text: "A 12× o más, el puntero del lienzo o una coordenada introducida con <code>P</code> resalta suavemente fila y columna y marca puntos exactos en ambos Profiles. La ubicación manual se mantiene hasta la siguiente interacción del puntero en el lienzo o un Profile; después el puntero toma el control y la ubicación anterior no se restaura al salir. Al pasar por Row/Column Profile se resalta la banda física correspondiente. El enlace no desplaza ni amplía ninguna vista, queda invisible fuera del rango o ROI estadístico, se desactiva por debajo de 12× y no se aplica a Histogram." }],
      formulaHeading: "Ecuaciones de reducción", formulaLabels: ["Buckets de Histogram", "Envolvente min–max de Profile"], note: { kind: "supplement", title: "La reducción no cambia los resúmenes", text: "Solo se reduce el payload gráfico; las estadísticas exactas se calculan antes." } },
    export: { kicker: "SALIDA DETERMINISTA", title: "Recorte, mapeo numérico y escritura segura", summary: "Congele fuente y destino para escribir CFA, Remosaic Bayer o Demosaic RGB48.", level: "Referencia", readingTime: "Unos 11 min",
      blocks: [{ title: "Snapshot y mapeo", text: "Se fijan generation, frame, descriptor, procesamiento, crop, fill, Packing, bit depth, endianness y alignment. Preserve limita al máximo destino; Scale mapea full scale con redondeo entero." }, { title: "Sustitución segura", text: "Se escribe primero un archivo temporal y solo se sustituye al terminar; cancelar o fallar conserva el destino existente." }],
      formulaHeading: "Ecuaciones de salida", formulaLabels: ["Full scale fuente y destino", "Preserve y Scale", "Tamaño alineado"], note: { kind: "danger", title: "Restricciones de seguridad", text: "Se rechazan sobrescribir la fuente abierta, crop inválido, MIPI con profundidad incompatible, overflow y generation stale." } },
    boundaries: { kicker: "MODOS DE FALLO", title: "Límites, rendimiento y diagnóstico", summary: "Separe errores de descriptor, ausencia de datos, límites algorítmicos y trabajo asíncrono stale.", level: "Avanzado", readingTime: "Unos 9 min",
      blocks: [{ title: "Límites", text: "Dimensiones: 1–25000 × 1–20000; bit depth: 8–16; Quad Phase: 0–3; ROI: enteros inclusivos dentro de imagen. Direcciones, productos y tamaños comprueban overflow." }, { title: "Síntomas", text: "Corte diagonal: width/Packing/rowStride; ciclo 2×2/4×4: CFA/Phase; frames mezclados: frameStride; <code>valid &lt; expected</code>: faltan bytes." }],
      note: { kind: "warning", title: "La tolerancia de preview no autoriza exportar", text: "Preview puede diagnosticar strides cortos y frames parciales; exportación exige snapshot y layout deterministas." } },
    glossary: { kicker: "TÉRMINOS Y CONCLUSIONES", title: "Glosario e interpretación", summary: "Unifique términos RAW y determine qué conclusiones admite eRAW.", level: "Introducción", readingTime: "Unos 7 min",
      blocks: [{ title: "Datos", text: "<code>DN</code> es Digital Number tras desempaquetar, no fotones ni brillo. <code>Packing</code> organiza bits en bytes; <code>Stride</code> separa inicios de fila/frame." }, { title: "Espacio y alcance", text: "CFA, Phase, Remosaic, Demosaic, LOD y ROI tienen responsabilidades distintas. eRAW explica el descriptor actual, DN L0 y salida elegida; no descubre formatos desconocidos ni caracteriza todo el sensor o ISP." }],
      note: { kind: "supplement", title: "Versión del manual", text: "Esta referencia corresponde a eRAW V1.1.1. Cambios de Packing, procesamiento o estadísticas deben actualizar código, fórmulas, tests y todos los idiomas juntos." } },
  },
};

const FR_COPY: LocaleCopy = {
  groupTitles: { guide: "Prise en main", data: "Interprétation des données", processing: "Traitement et affichage", analysis: "Analyse et sortie", reference: "Limites et référence" },
  ui: { manualTitle: "Manuel utilisateur", subtitle: "Référence technique · Français", navigationLabel: "Sommaire du manuel", home: "Accueil du manuel", previous: "Précédent", next: "Suivant", first: "Premier article", last: "Dernier article", article: "Article {current} / {total}" },
  admonitionLabels: { tip: "CONSEIL", warning: "AVERTISSEMENT", danger: "ERREUR ET RISQUE", supplement: "COMPLÉMENT" },
  sections: {
    start: { kicker: "PARCOURS DE LECTURE", title: "Utiliser ce manuel technique", summary: "Commencez par une inspection RAW reproductible, puis consultez les données, algorithmes, statistiques ou exports utiles.", level: "Débutant", readingTime: "Environ 4 min", blocks: [{ title: "Décrire les octets", text: "eRAW ne devine pas un format inconnu. Ouvrez avec <code>Ctrl+O</code> et consignez dimensions, Packing, bit depth, CFA, Phase, offsets et strides : le descripteur transforme les octets en coordonnées et DN." }, { title: "Valider avant d'interpréter", text: "Contrôlez la continuité RAW, puis les sites CFA et la Phase. Inspectez les DN L0 ou Histogram/Profile d'un ROI inclusif et figez toutes les conditions avant export." }], note: { kind: "tip", title: "Conserver une trace minimale", text: "Notez checksum, dimensions, Packing, profondeur, CFA/Phase, frame, ROI et paramètres d'export. Les résultats ne sont comparables qu'avec des entrées reproductibles." } },
    workflow: { kicker: "MODÈLE D'UTILISATION", title: "Sessions de fichier, canevas et raccourcis", summary: "Reliez document, frame et vue pour éviter de réutiliser des résultats périmés.", level: "Débutant", readingTime: "Environ 6 min", blocks: [{ title: "Durée de vie", text: "Chaque instance conserve un seul document RAW actif. Ouvrir un autre fichier ou appliquer un descripteur invalide les anciens tiles et statistiques. <code>Ctrl+W</code> libère le mapping en lecture seule sans effacer les préférences." }, { title: "Vue et tâches", text: "La molette zoome sous le pointeur et le glisser gauche déplace. <code>Ctrl+0</code> ajuste et <code>Ctrl+1</code> affiche 100 %. Dans un fichier multiframe, <code>[</code>/<code>]</code> passe à l’image précédente ou suivante sans boucler. <code>M</code>/<code>Shift+M</code> parcourt dans les deux sens les seuls modes d’affichage principaux acceptés par le CFA actuel ; R/G/B sont exclus. <code>R</code> crée un ROI, <code>Ctrl+I</code> ouvre les statistiques, <code>Ctrl+E</code> exporte et <code>F1</code> ouvre ce manuel. Sauf <code>F1</code> et <code>Esc</code>, les raccourcis de la fenêtre principale sont suspendus pendant la saisie, l’ouverture d’un menu contextuel ou d’une boîte de dialogue modale, et les modificateurs doivent correspondre exactement." }], note: { kind: "supplement", title: "La présentation ne modifie pas les données", text: "Thème, langue, police, panneau, vitesse, cache et animations n'altèrent ni octets, DN, CFA, statistiques, ni export déterministe." } },
    layout: { kicker: "DU FICHIER AU FRAME", title: "Disposition, strides et nombre de frames", summary: "Localisez chaque frame, ligne et groupe de pixels avec des équations d'octets explicites.", level: "Avancé", readingTime: "Environ 9 min", blocks: [{ title: "Taille minimale d'une ligne", text: "Packing fixe les octets minimaux pour la largeur active <code>W</code>. L'arrondi supérieur réserve un groupe MIPI complet même si le dernier est incomplet." }, { title: "Strides et frame partiel", text: "Le calcul automatique n'est utilisé que si le stride explicite vaut zéro. Après headerOffset, tout reste crée un frame partiel inspectable ; un pixel sans octets suffisants est missing, pas zéro." }], formulaHeading: "Équations de disposition", formulaLabels: ["Unpacked8", "Unpacked16", "MIPI RAW10", "MIPI RAW12", "MIPI RAW14", "Alignement supérieur", "Disposition automatique", "Nombre de frames"], note: { kind: "warning", title: "Ordre de diagnostic", text: "Pour un cisaillement, vérifiez largeur, Packing, rowStride, headerOffset ; pour des frames mélangés, vérifiez frameStride." } },
    packing: { kicker: "DES OCTETS AU DN", title: "Décodage Unpacked et MIPI RAW", summary: "Comprenez comment profondeur, endianness, alignement des bits et groupes MIPI produisent le DN.", level: "Référence", readingTime: "Environ 10 min", blocks: [{ title: "Conteneurs Unpacked", text: "Unpacked8 lit un octet ; Unpacked16 en combine deux selon l'endianness. L'alignement MSB ne vaut que pour Unpacked, puis la profondeur effective est masquée." }, { title: "Groupes MIPI fixes", text: "RAW10 emploie 5 octets/4 pixels, RAW12 3/2 et RAW14 7/4. Endianness et position des bits valides ne s'appliquent pas à ces Packing fixes." }], formulaHeading: "Équations de décodage", formulaLabels: ["Extraction des bits valides", "Pixel i RAW10", "Paire RAW12", "Assemblage RAW14"], note: { kind: "danger", title: "Un groupe tronqué est absent", text: "S'il manque un octet requis, le pixel est missing et ne doit jamais devenir silencieusement DN 0." } },
    cfa: { kicker: "ÉCHANTILLONNAGE SPATIAL", title: "Bayer, Quad CFA et Phase", summary: "Le CFA définit le site capteur associé à chaque coordonnée, pas une teinte d'affichage.", level: "Avancé", readingTime: "Environ 9 min", blocks: [{ title: "Période et Phase", text: "Bayer standard a une période 2×2 ; Quad CFA forme des blocs 2×2 de même couleur et une période 4×4. Phase est l'offset dans cette période, de 0 à 3 par axe." }, { title: "Recadrage", text: "Le crop déplace l'origine. Bayer met à jour RGGB/BGGR/GBRG/GRBG ; l'export Quad original conserve le type et met Phase à jour modulo quatre." }], formulaHeading: "Équations de sites", formulaLabels: ["Macro-coordonnée Quad", "Plan atomique statistique", "Phase après crop Quad"], note: { kind: "tip", title: "Distinguer CFA et disposition", text: "Une erreur CFA/Phase se répète en 2×2 ou 4×4 sans casser la géométrie ; Packing/rowStride décale progressivement les octets." } },
    remosaic: { kicker: "TRAITEMENT QUAD CFA", title: "Remosaic : permutation et reconstruction même couleur", summary: "Convertissez Quad CFA en Bayer par permutation réversible ou reconstruction bilinéaire même couleur.", level: "Référence", readingTime: "Environ 11 min", blocks: [{ title: "Permutation", text: "Chaque axe applique <code>[0,1,2,3] → [0,2,1,3]</code>. Le bloc Quad 4×4 passe en ordre Bayer sans interpoler DN ; l'ordre des sites est réversible." }, { title: "Reconstruction", text: "Pour chaque site Bayer, les échantillons Quad valides de même couleur sont recherchés. Jusqu'à quatre coins sont pondérés ; les invalides sont exclus et les poids restants renormalisés." }], formulaHeading: "Équations Remosaic", formulaLabels: ["Coordonnée source sur un axe", "Poids bidimensionnels"], note: { kind: "warning", title: "Coût supérieur", text: "La permutation lit un DN par sortie ; la reconstruction peut rechercher et lire quatre coins, donc coûte plus sur une grande image." } },
    demosaic: { kicker: "DE BAYER À RGB", title: "Contrat réel du Demosaic bilinéaire", summary: "Conservez le canal échantillonné et reconstruisez les autres depuis les voisins valides du même canal en 3×3.", level: "Référence", readingTime: "Environ 10 min", blocks: [{ title: "Ordre", text: "Bayer entre directement ; Quad CFA applique d'abord le Remosaic choisi. MONO ne produit pas de RGB faute de sites couleur." }, { title: "Moyenne locale", text: "Le canal central conserve son DN. Chaque canal absent utilise la moyenne entière des voisins valides du même canal ; les missing sont exclus du dénominateur." }], formulaHeading: "Équations de voisinage", formulaLabels: ["Ensemble du canal cible", "Reconstruction du canal"], note: { kind: "tip", title: "Rendu de diagnostic", text: "La méthode est locale et explicable : utile pour CFA et continuité, elle ne représente pas la qualité finale d'un ISP." } },
    rendering: { kicker: "DU DN À L'ÉCRAN", title: "Normalisation, tiles et LOD", summary: "Séparez la valeur RAW de la preview 8-bit, du rendu par tiles et du choix LOD.", level: "Avancé", readingTime: "Environ 10 min", blocks: [{ title: "Plage et exposition", text: "Tous les modes gardent les DN dans des tuiles de 16 bits et combinent les points noir/blanc partagés <code>0≤B&lt;W≤2^bitDepth−1</code>, la balance applicable et <code>2^EV</code> avant l’écrêtage et la quantification finale sur 8 bits. Ni DN, statistiques, traitement, ni export ne changent." }, { title: "Plage automatique ponctuelle", text: "P1–P99 analyse exactement les DN L0 All après décalage global du frame entier, exclut les missing et règle les points communs à tous les modes. Si P1=P99, Min/Max sert de repli ; un frame plat ou entièrement manquant conserve la plage. Ni ROI, RGB reconstruit, ni résultat statistique complet ne sont utilisés." }, { title: "Tiles et LOD", text: "Chaque rendu porte generation/revision ; un résultat ancien est rejeté comme stale. Les LOD RAW/CFA gardent les sites et la preview complète choisit le meilleur niveau dont le grand côté ≤4096 px." }], formulaHeading: "Équations d'affichage et LOD", formulaLabels: ["Plage valide H > L", "Exposition d’affichage", "LOD idéal", "Agrégation des canaux L1+"], note: { kind: "supplement", title: "La preview complète reste une preview", text: "Elle partage la présentation, mais ne remplace pas l'export DN L0 ni les statistiques L0 exactes." } },
    inspection: { kicker: "COORDONNÉES ET VALIDITÉ", title: "Inspection des pixels, ROI et données manquantes", summary: "Employez des coordonnées absolues et un ROI inclusif en distinguant données manquantes et zéro.", level: "Débutant", readingTime: "Environ 7 min", blocks: [{ title: "Pixel et ROI", text: "À fort zoom, grille et DN peuvent être affichés. Désactiver les valeurs garde la grille sans lire DN. Les deux extrémités du ROI sont incluses ; un pixel forme un ROI 1×1 valide." }, { title: "Une donnée manquante n'est pas zéro", text: "Dans un frame partiel, une coordonnée valide peut manquer d'octets. Preview la marque, les statistiques la comptent et l'excluent, l'export emploie un fill explicite." }], formulaHeading: "Extrémités inclusives vers dimensions", formulaLabels: ["Rectangle ROI inclusif"], note: { kind: "danger", title: "Ne pas remplacer l'absence par zéro", text: "DN 0 est un code valide. Le confondre avec une donnée manquante biaise Histogram, moyenne, variance et sortie." } },
    statistics: { kicker: "CONTRAT STATISTIQUE EXACT", title: "Histogram, moyenne, variance et percentiles", summary: "Parcourez une fois les DN CFA L0 du frame et calculez des statistiques déterministes avec traçabilité missing.", level: "Référence", readingTime: "Environ 12 min", blocks: [{ title: "Plage et groupes", text: "Sans ROI, tout le frame est lu ; avec ROI, son rectangle inclusif. Jamais les 8-bit écran, LOD ou RGB Demosaic. MONO fournit Y ; CFA fournit All et groupes couleur." }, { title: "Variance de population", text: "Welford met à jour les DN valides et divise par <code>n</code>, le ROI étant la population. Les percentiles viennent du Histogram entier exact et de son cumul." }], formulaHeading: "Équations statistiques", formulaLabels: ["Compte missing", "Welford et variance de population", "Percentile discret"], note: { kind: "warning", title: "Limite de mesure", text: "Ce sont des statistiques descriptives d'un frame/ROI, pas le bruit temporel, la linéarité d'exposition ni une mesure EMVA 1288 complète." } },
    charts: { kicker: "VISUALISATION BORNÉE", title: "Agrégation et lecture des graphiques", summary: "Gardez les résumés exacts en réduisant seulement les points envoyés au rendu interactif.", level: "Avancé", readingTime: "Environ 8 min", blocks: [{ title: "Histogram", text: "Au-delà de 4096 bins, des bins consécutifs sont sommés et tracés à leur milieu. Comptes, moyenne, variance et percentiles restent exacts." }, { title: "Profile", text: "Les Profiles longs gardent premier, dernier et min/max ordonnés par bucket, préservant les pics avec au plus 4096 points." }, { title: "Lien pixel/Profile", text: "À partir de 12×, le pointeur du canvas ou une coordonnée saisie avec <code>P</code> met doucement en évidence ligne et colonne et marque les points exacts des deux Profiles. La position manuelle reste active jusqu'à la prochaine interaction du pointeur dans le canvas ou un Profile ; le pointeur prend alors le relais et l'ancienne position n'est pas restaurée en sortant. Survoler Row/Column Profile souligne la bande physique correspondante. Le lien ne déplace ni ne zoome aucune vue, reste invisible hors plage ou ROI statistique, est désactivé sous 12× et ne concerne pas Histogram." }], formulaHeading: "Équations de réduction", formulaLabels: ["Buckets Histogram", "Enveloppe min–max Profile"], note: { kind: "supplement", title: "La réduction ne change pas les résumés", text: "Seul le payload graphique diminue ; les statistiques exactes sont calculées avant." } },
    export: { kicker: "SORTIE DÉTERMINISTE", title: "Crop, mapping numérique et écriture sûre", summary: "Figez source et cible pour écrire CFA, Remosaic Bayer ou Demosaic RGB48.", level: "Référence", readingTime: "Environ 11 min", blocks: [{ title: "Snapshot et mapping", text: "Generation, frame, descripteur, traitement, crop, fill, Packing, bit depth, endianness et alignment sont figés. Preserve limite au maximum cible ; Scale mappe les pleines échelles avec arrondi entier." }, { title: "Remplacement sûr", text: "Un fichier temporaire est écrit puis remplace la cible uniquement après succès ; annulation ou erreur conserve la cible existante." }], formulaHeading: "Équations de sortie", formulaLabels: ["Pleines échelles source/cible", "Preserve et Scale", "Taille alignée"], note: { kind: "danger", title: "Contraintes de sécurité", text: "Sont refusés : écraser la source ouverte, crop invalide, MIPI incompatible, overflow et generation stale." } },
    boundaries: { kicker: "MODES D'ÉCHEC", title: "Limites, performances et diagnostic", summary: "Séparez erreurs de descripteur, données absentes, limites algorithmiques et tâches stale.", level: "Avancé", readingTime: "Environ 9 min", blocks: [{ title: "Limites", text: "Dimensions 1–25000 × 1–20000 ; bit depth 8–16 ; Quad Phase 0–3 ; ROI entier inclusif dans l'image. Adresses, produits et tailles sont protégés contre overflow." }, { title: "Symptômes", text: "Cisaillement : width/Packing/rowStride ; cycle 2×2/4×4 : CFA/Phase ; frames mêlés : frameStride ; <code>valid &lt; expected</code> : octets absents." }], note: { kind: "warning", title: "La tolérance preview n'autorise pas l'export", text: "Preview peut diagnostiquer strides courts et frames partiels ; l'export exige snapshot et disposition déterministes." } },
    glossary: { kicker: "TERMES ET CONCLUSIONS", title: "Glossaire et interprétation", summary: "Uniformisez le vocabulaire RAW et les conclusions permises par eRAW.", level: "Débutant", readingTime: "Environ 7 min", blocks: [{ title: "Données", text: "<code>DN</code> est le Digital Number après unpack, pas des photons ni la luminosité. <code>Packing</code> place les bits dans les octets ; <code>Stride</code> sépare les débuts de lignes/frames." }, { title: "Espace et portée", text: "CFA, Phase, Remosaic, Demosaic, LOD et ROI ont des rôles distincts. eRAW explique le descripteur, les DN L0 et la sortie choisie ; il ne découvre pas un format inconnu et ne caractérise pas tout le capteur ou l'ISP." }], note: { kind: "supplement", title: "Version du manuel", text: "Cette référence suit eRAW V1.1.1. Toute modification Packing, traitement ou statistiques doit mettre à jour code, formules, tests et toutes les langues ensemble." } },
  },
};

const DE_COPY: LocaleCopy = {
  groupTitles: { guide: "Grundlagen", data: "Dateninterpretation", processing: "Verarbeitung und Anzeige", analysis: "Analyse und Ausgabe", reference: "Grenzen und Referenz" },
  ui: { manualTitle: "Benutzerhandbuch", subtitle: "Technische Referenz · Deutsch", navigationLabel: "Inhalt des Benutzerhandbuchs", home: "Handbuch-Startseite", previous: "Zurück", next: "Weiter", first: "Dies ist der erste Artikel", last: "Dies ist der letzte Artikel", article: "Artikel {current} / {total}" },
  admonitionLabels: { tip: "HINWEIS", warning: "WARNUNG", danger: "FEHLER UND RISIKO", supplement: "ERGÄNZUNG" },
  sections: {
    start: { kicker: "LESEPFAD", title: "Dieses technische Handbuch verwenden", summary: "Beginnen Sie mit einer reproduzierbaren RAW-Prüfung und wechseln Sie dann zu Daten, Algorithmen, Statistik oder Export.", level: "Einstieg", readingTime: "Ca. 4 Min.", blocks: [{ title: "Bytes beschreiben", text: "eRAW errät kein unbekanntes Format. Öffnen Sie mit <code>Ctrl+O</code> und notieren Sie Maße, Packing, bit depth, CFA, Phase, Offsets und Strides. Der Descriptor ist der Vertrag von Bytes zu Koordinaten und DN." }, { title: "Vor der Interpretation prüfen", text: "Prüfen Sie zuerst RAW-Kontinuität, dann CFA-Sites und Phase. Untersuchen Sie L0-DN oder Histogram/Profile einer inklusiven ROI und fixieren Sie alle Bedingungen vor dem Export." }], note: { kind: "tip", title: "Minimales Versuchsprotokoll führen", text: "Speichern Sie Checksumme, Maße, Packing, Bittiefe, CFA/Phase, Frame, ROI und Exportparameter. Nur reproduzierbare Eingaben erlauben Vergleiche." } },
    workflow: { kicker: "BEDIENMODELL", title: "Dateisitzung, Canvas und Kurzbefehle", summary: "Verstehen Sie Dokument, Frame und Ansicht, damit veraltete Ergebnisse nicht in eine neue Datei gelangen.", level: "Einstieg", readingTime: "Ca. 6 Min.", blocks: [{ title: "Dokumentlebensdauer", text: "Pro Instanz ist genau ein RAW-Dokument aktiv. Eine neue Datei oder ein neuer Descriptor verwirft alte Tiles und Statistik. <code>Ctrl+W</code> gibt das read-only Mapping frei, behält aber gespeicherte Einstellungen." }, { title: "Ansicht und Aufgaben", text: "Das Rad zoomt unter dem Zeiger, linkes Ziehen verschiebt. <code>Ctrl+0</code> passt ein und <code>Ctrl+1</code> zeigt 100 %. Bei Dateien mit mehreren Frames wechseln <code>[</code>/<code>]</code> ohne Umlauf zum vorherigen oder nächsten Frame. <code>M</code>/<code>Shift+M</code> durchläuft vorwärts oder rückwärts nur die vom aktuellen CFA unterstützten Hauptanzeigemodi; R/G/B sind ausgenommen. <code>R</code> wählt ROI, <code>Ctrl+I</code> öffnet Statistik, <code>Ctrl+E</code> exportiert und <code>F1</code> öffnet dieses Handbuch. Außer <code>F1</code> und <code>Esc</code> pausieren die Kurzbefehle des Hauptfensters bei aktiver Eingabe, geöffnetem Popup-Menü oder modalem Dialog; Zusatztasten müssen exakt übereinstimmen." }], note: { kind: "supplement", title: "Darstellung ändert keine Sensordaten", text: "Theme, Sprache, Schrift, Sidebar, Geschwindigkeit, Cache und reduzierte Bewegung ändern weder Bytes, DN, CFA, Statistik noch deterministischen Export." } },
    layout: { kicker: "VON DATEI ZU FRAME", title: "Dateilayout, Strides und Frame-Anzahl", summary: "Lokalisieren Sie Frames, Zeilen und Pixelgruppen mit expliziten Byte-Gleichungen.", level: "Fortgeschritten", readingTime: "Ca. 9 Min.", blocks: [{ title: "Minimale Zeilengröße", text: "Packing bestimmt die Mindestbytes für die aktive Breite <code>W</code>. Aufrunden reserviert auch für eine unvollständige letzte MIPI-Gruppe eine vollständige Speichergruppe." }, { title: "Strides und Teilframe", text: "Nur ein expliziter Stride von null wird automatisch berechnet. Nach headerOffset erzeugen übrige Bytes einen prüfbaren Teilframe; Pixel ohne benötigte Bytes sind missing, nicht null." }], formulaHeading: "Byte-Layout-Gleichungen", formulaLabels: ["Unpacked8", "Unpacked16", "MIPI RAW10", "MIPI RAW12", "MIPI RAW14", "Aufrundung", "Automatisches Layout", "Frame-Anzahl"], note: { kind: "warning", title: "Prüfreihenfolge", text: "Bei Schrägversatz prüfen Sie Breite, Packing, rowStride, headerOffset; bei vermischten Frames frameStride." } },
    packing: { kicker: "VON BYTES ZU DN", title: "Unpacked- und MIPI-RAW-Decodierung", summary: "So bilden Bittiefe, Endianness, Bit-Ausrichtung und MIPI-Gruppen einen Sensor-DN.", level: "Referenz", readingTime: "Ca. 10 Min.", blocks: [{ title: "Unpacked-Container", text: "Unpacked8 liest ein Byte; Unpacked16 kombiniert zwei gemäß Endianness. MSB-Ausrichtung gilt nur für Unpacked, danach wird auf die effektive Bittiefe maskiert." }, { title: "Feste MIPI-Gruppen", text: "RAW10 nutzt 5 Bytes/4 Pixel, RAW12 3/2 und RAW14 7/4. Endianness und Position gültiger Bits gelten nicht für diese festen Packing-Formate." }], formulaHeading: "Decodiergleichungen", formulaLabels: ["Extraktion gültiger Bits", "RAW10-Pixel i", "RAW12-Paar", "RAW14-Zusammensetzung"], note: { kind: "danger", title: "Abgeschnittene Gruppe ist fehlend", text: "Fehlt ein benötigtes Byte, ist das Pixel missing und darf nicht still als DN 0 interpretiert werden." } },
    cfa: { kicker: "RÄUMLICHE ABTASTUNG", title: "Bayer, Quad CFA und Phase", summary: "CFA definiert den Sensor-Sample-Site jeder Koordinate, nicht eine Anzeigefarbe.", level: "Fortgeschritten", readingTime: "Ca. 9 Min.", blocks: [{ title: "Periode und Phase", text: "Standard-Bayer hat 2×2; Quad CFA erzeugt gleichfarbige 2×2-Blöcke und eine 4×4-Periode. Phase ist der Koordinatenoffset in dieser Periode, 0–3 je Achse." }, { title: "Crop", text: "Crop verschiebt den Ursprung. Bayer aktualisiert RGGB/BGGR/GBRG/GRBG; originaler Quad-Export behält den Typ und aktualisiert Phase modulo vier." }], formulaHeading: "Site-Gleichungen", formulaLabels: ["Quad-Makrokoordinate", "Atomare Statistikebene", "Quad-Crop-Phase"], note: { kind: "tip", title: "CFA- und Layoutfehler unterscheiden", text: "CFA/Phase-Fehler wiederholen sich 2×2 oder 4×4 bei intakter Geometrie; Packing/rowStride verschiebt fortlaufend spätere Bytes." } },
    remosaic: { kicker: "QUAD-CFA-VERARBEITUNG", title: "Remosaic: Permutation und gleichfarbige Rekonstruktion", summary: "Wandeln Sie Quad CFA durch reversible Permutation oder bilineare gleichfarbige Rekonstruktion in Bayer um.", level: "Referenz", readingTime: "Ca. 11 Min.", blocks: [{ title: "Permutation", text: "Jede Achse nutzt <code>[0,1,2,3] → [0,2,1,3]</code>. Der 4×4-Quad-Block wird ohne DN-Interpolation in Bayer-Reihenfolge gebracht; die Site-Reihenfolge ist reversibel." }, { title: "Rekonstruktion", text: "Für jeden Bayer-Site werden gültige gleichfarbige Quad-Samples gesucht. Bis zu vier Ecken werden bilinear gewichtet; ungültige Samples werden entfernt und Restgewichte normalisiert." }], formulaHeading: "Remosaic-Gleichungen", formulaLabels: ["Quellkoordinate einer Achse", "Zweidimensionale Gewichte"], note: { kind: "warning", title: "Höherer Aufwand", text: "Permutation liest einen DN je Ausgabe; Rekonstruktion kann vier Ecken suchen und lesen und ist bei großen Bildern teurer." } },
    demosaic: { kicker: "VON BAYER ZU RGB", title: "Der tatsächliche bilineare Demosaic-Vertrag", summary: "Behalten Sie den gemessenen Kanal und rekonstruieren Sie andere aus gültigen Nachbarn desselben Kanals in 3×3.", level: "Referenz", readingTime: "Ca. 10 Min.", blocks: [{ title: "Reihenfolge", text: "Bayer geht direkt ein; Quad CFA nutzt zuerst den gewählten Remosaic. MONO kann ohne Farb-Site-Semantik kein RGB liefern." }, { title: "Lokaler Mittelwert", text: "Der gemessene Center-Kanal behält DN. Fehlende Kanäle nutzen den abgerundeten Mittelwert gültiger gleichkanaliger Nachbarn; missing Samples zählen nicht im Nenner." }], formulaHeading: "Nachbarschaftsgleichungen", formulaLabels: ["Zielkanalmenge", "Kanalrekonstruktion"], note: { kind: "tip", title: "Als Diagnose-Rendering verwenden", text: "Die Methode ist lokal und erklärbar, gut für CFA und Kontinuität, aber kein Modell der finalen Kamera-ISP-Qualität." } },
    rendering: { kicker: "VON DN ZUM BILDSCHIRM", title: "Anzeigenormalisierung, Tiles und LOD", summary: "Trennen Sie RAW-Wert, 8-bit Preview, Tile-Rendering und LOD-Auswahl.", level: "Fortgeschritten", readingTime: "Ca. 10 Min.", blocks: [{ title: "Bereich und Belichtung", text: "Alle Anzeigemodi behalten DN in 16-Bit-Kacheln und berechnen gemeinsame Schwarz-/Weißpunkte <code>0≤B&lt;W≤2^bitDepth−1</code>, den anwendbaren Weißabgleich und <code>2^EV</code> zusammen vor dem abschließenden Begrenzen und der 8-Bit-Quantisierung. DN, Statistik, Verarbeitung und Export bleiben unverändert." }, { title: "Einmaliger Auto-Bereich", text: "P1–P99 scannt exakt alle L0-All-DN nach dem Gesamtversatz des aktuellen Vollframes, schließt missing aus und setzt die gemeinsamen Punkte aller Modi. Bei P1=P99 wird Min/Max genutzt; ein flacher oder völlig fehlender Frame behält den Bereich. ROI, rekonstruierte RGB und vollständiges Statistikergebnis werden nicht verwendet." }, { title: "Tiles und LOD", text: "Jedes Rendering trägt generation/revision; alte Resultate werden als stale verworfen. RAW/CFA-LOD bewahren Sites; Full Preview wählt die höchste Auflösung mit langer Kante ≤4096 px." }], formulaHeading: "Anzeige- und LOD-Gleichungen", formulaLabels: ["Gültiger Bereich H > L", "Anzeigebelichtung", "Idealer LOD", "L1+-Kanalaggregation"], note: { kind: "supplement", title: "Full Preview bleibt Preview", text: "Sie teilt die aktuelle Darstellung, ersetzt aber weder L0-DN-Export noch exakte L0-Statistik." } },
    inspection: { kicker: "KOORDINATEN UND GÜLTIGKEIT", title: "Pixelprüfung, ROI und fehlende Daten", summary: "Nutzen Sie absolute Koordinaten und inklusive ROI und trennen Sie fehlende Daten von null.", level: "Einstieg", readingTime: "Ca. 7 Min.", blocks: [{ title: "Pixel und ROI", text: "Bei starkem Zoom sind Grid und DN sichtbar. Ohne Werte bleibt das Grid, ohne DN-Abfrage. Beide ROI-Endpunkte sind inklusive absolute Bildkoordinaten; ein Pixel ist eine gültige 1×1-ROI." }, { title: "Fehlend ist nicht null", text: "In einem Teilframe können gültige Koordinaten Quellbytes fehlen. Preview markiert sie, Statistik zählt und schließt sie aus, Export nutzt einen expliziten Fill-Wert." }], formulaHeading: "Inklusive Endpunkte zu Abmessungen", formulaLabels: ["Inklusives ROI-Rechteck"], note: { kind: "danger", title: "Fehlen nicht durch null ersetzen", text: "DN 0 ist ein gültiger Messcode. Verwechslung mit fehlenden Daten verzerrt Histogram, Mittelwert, Varianz und Ausgabe." } },
    statistics: { kicker: "EXAKTER STATISTIKVERTRAG", title: "Histogram, Mittelwert, Varianz und Perzentile", summary: "Scannen Sie L0-CFA-DN des Frames einmal und berechnen Sie deterministische Statistik mit missing-Nachweis.", level: "Referenz", readingTime: "Ca. 12 Min.", blocks: [{ title: "Bereich und Gruppen", text: "Ohne ROI wird der Frame, mit ROI das inklusive Rechteck gelesen. Nie Bildschirm-8-bit, LOD oder Demosaic-RGB. MONO liefert Y, CFA liefert All und Farbgruppen." }, { title: "Populationsvarianz", text: "Welford aktualisiert nur gültige DN und teilt durch <code>n</code>, weil die ROI die Population ist. Perzentile stammen aus dem exakten Integer-Histogram und seiner kumulierten Zählung." }], formulaHeading: "Statistikgleichungen", formulaLabels: ["Missing-Anzahl", "Welford und Populationsvarianz", "Diskretes Perzentil"], note: { kind: "warning", title: "Messgrenze", text: "Dies sind deskriptive Werte eines Frames/ROI, keine zeitliche Noise-, Exposure-Linearity- oder vollständige EMVA-1288-Messung." } },
    charts: { kicker: "BEGRENZTE VISUALISIERUNG", title: "Aggregation und Lesen der Statistikdiagramme", summary: "Bewahren Sie exakte Kennwerte und reduzieren Sie nur Punkte für den interaktiven Renderer.", level: "Fortgeschritten", readingTime: "Ca. 8 Min.", blocks: [{ title: "Histogram", text: "Über 4096 Bins werden aufeinanderfolgende Bins summiert und am Mittelpunkt gezeichnet. Counts, Mittelwert, Varianz und Perzentile bleiben exakt." }, { title: "Profile", text: "Lange Profiles behalten First/Last und geordnete Min/Max je Bucket, sodass Peaks mit höchstens 4096 Punkten sichtbar bleiben." }, { title: "Pixel/Profile-Kopplung", text: "Ab 12× markiert der Canvas-Zeiger oder eine mit <code>P</code> eingegebene Koordinate Zeile und Spalte mit sanftem Leuchten und zeigt exakte Punkte in beiden Profiles. Die manuelle Position bleibt bis zur nächsten Zeigerinteraktion im Canvas oder einem Profile bestehen; danach übernimmt der Zeiger, und die alte Position wird beim Verlassen nicht wiederhergestellt. Hover über Row/Column Profile hebt das passende physische Band hervor. Die Kopplung verschiebt oder zoomt keine Ansicht, bleibt außerhalb von Bereich oder Statistik-ROI unsichtbar, ist unter 12× deaktiviert und gilt nicht für Histogram." }], formulaHeading: "Reduktionsgleichungen", formulaLabels: ["Histogram-Buckets", "Profile-Min–Max-Hülle"], note: { kind: "supplement", title: "Reduktion ändert keine Kennwerte", text: "Nur die Diagrammlast sinkt; exakte Statistik wird vorher berechnet." } },
    export: { kicker: "DETERMINISTISCHE AUSGABE", title: "Crop, Zahlenabbildung und sicheres Schreiben", summary: "Fixieren Sie Quelle und Ziel für CFA, Remosaic Bayer oder Demosaic RGB48.", level: "Referenz", readingTime: "Ca. 11 Min.", blocks: [{ title: "Snapshot und Mapping", text: "Generation, Frame, Descriptor, Verarbeitung, Crop, Fill, Packing, bit depth, Endianness und Alignment werden fixiert. Preserve begrenzt auf Zielmaximum; Scale bildet Full Scales ganzzahlig ab." }, { title: "Sicheres Ersetzen", text: "Zuerst wird eine temporäre Datei geschrieben und nur nach Erfolg ersetzt; Abbruch oder Fehler bewahrt das bestehende Ziel." }], formulaHeading: "Ausgabegleichungen", formulaLabels: ["Quell-/Ziel-Full-Scale", "Preserve und Scale", "Ausgerichtete Größe"], note: { kind: "danger", title: "Sicherheitsgrenzen", text: "Überschreiben der offenen Quelle, ungültiger Crop, inkompatibles MIPI, Overflow und stale generation werden abgelehnt." } },
    boundaries: { kicker: "FEHLERMODI", title: "Grenzprüfungen, Leistung und Fehlersuche", summary: "Trennen Sie Descriptorfehler, fehlende Daten, Algorithmusgrenzen und stale Tasks.", level: "Fortgeschritten", readingTime: "Ca. 9 Min.", blocks: [{ title: "Grenzen", text: "Maße 1–25000 × 1–20000; bit depth 8–16; Quad Phase 0–3; ROI inklusive Ganzzahlen im Bild. Adressen, Produkte und Größen sind overflow-geprüft." }, { title: "Symptome", text: "Schrägversatz: width/Packing/rowStride; 2×2/4×4-Farbzyklus: CFA/Phase; vermischte Frames: frameStride; <code>valid &lt; expected</code>: fehlende Bytes." }], note: { kind: "warning", title: "Preview-Toleranz erlaubt keinen Export", text: "Preview darf kurze Strides und Teilframes diagnostizieren; Export verlangt deterministischen Snapshot und Layout." } },
    glossary: { kicker: "BEGRIFFE UND AUSSAGEN", title: "Glossar und Ergebnisinterpretation", summary: "Vereinheitlichen Sie RAW-Begriffe und die Aussagen, die eRAW stützt.", level: "Einstieg", readingTime: "Ca. 7 Min.", blocks: [{ title: "Daten", text: "<code>DN</code> ist Digital Number nach Unpacking, nicht Photonenzahl oder Helligkeit. <code>Packing</code> ordnet Bits in Bytes; <code>Stride</code> trennt Row-/Frame-Anfänge." }, { title: "Raum und Reichweite", text: "CFA, Phase, Remosaic, Demosaic, LOD und ROI haben getrennte Aufgaben. eRAW erklärt aktuellen Descriptor, L0-DN und gewählte Ausgabe; unbekannte Formate, vollständige Sensoreigenschaften oder ISP-Farbe werden nicht ermittelt." }], note: { kind: "supplement", title: "Handbuchversion", text: "Diese Referenz entspricht eRAW V1.1.1. Packing-, Verarbeitungs- oder Statistikänderungen müssen Code, Formeln, Tests und alle Sprachen gemeinsam aktualisieren." } },
  },
};

const LOCALIZED_COPY: Readonly<Record<NonChineseLocale, LocaleCopy>> = {
  en: EN_COPY,
  "zh-TW": ZH_TW_COPY,
  ja: JA_COPY,
  es: ES_COPY,
  fr: FR_COPY,
  de: DE_COPY,
};

const REORDER_BOUNDARY_NOTES: Readonly<Record<ResolvedLocale, string>> = {
  "zh-CN": "仅重排的可逆性要求完整坐标域对置换闭合、样本全部可读且没有裁剪或有损位深映射；它不保证恢复原文件字节。部分尺寸和 Phase 会在边缘请求图像外像素。预览和 CLI 预检保留查看并给出处理边界警告，预检退出码仍为 0；相关 Remosaic/RGB48 导出会拒绝不支持的范围。请显式选择内部裁剪或同色重建，程序不会自动改参数。同色重建是插值，也需要所需颜色站点存在。",
  "en": "Only-reorder is reversible only on a closed full-image coordinate domain with readable samples and no crop or lossy depth mapping; it does not restore the original file bytes. Some dimensions and phases require pixels outside the image. Preview and CLI preflight remain available with a processing-boundary warning and preflight status 0; related Remosaic/RGB48 exports reject unsupported ranges. Explicitly choose an interior crop or same-color reconstruction; parameters are never changed automatically. Reconstruction is interpolation and still requires the necessary color sites.",
  "zh-TW": "僅重排的可逆性要求完整座標域對置換封閉、樣本全部可讀且沒有裁剪或有損位深映射；不保證還原原始檔案位元組。部分尺寸和 Phase 會在邊緣請求影像外像素。預覽及 CLI 預檢仍可使用並顯示處理邊界警告，預檢退出碼仍為 0；相關 Remosaic/RGB48 匯出拒絕不支援的範圍。請明確選擇內部裁剪或同色重建，程式不會自動改參數。同色重建屬於插值，仍需要所需顏色站點存在。",
  "ja": "並べ替えの可逆性には、置換で閉じた画像全体の座標領域、読み取り可能な全サンプル、切り抜きや非可逆なビット深度変換がないことが必要です。元のファイルの全バイトは復元しません。サイズと Phase により画像外の画素が必要になります。プレビューと CLI 事前確認は処理境界の警告付きで利用でき、事前確認の終了コードは 0 のままです。該当する Remosaic/RGB48 出力は非対応範囲を拒否します。内側の切り抜きか同色再構成を明示的に選んでください。自動変更はしません。再構成は補間であり、必要な色のサンプルを要します。",
  "es": "La reordenación solo es reversible en un dominio completo cerrado bajo la permutación, con muestras legibles, sin recorte ni conversión con pérdida de profundidad; no restaura todos los bytes originales. Algunas dimensiones y fases requieren píxeles externos. La vista y la comprobación CLI siguen disponibles con un aviso del límite de procesamiento y código 0; las exportaciones Remosaic/RGB48 rechazan rangos no admitidos. Elija expresamente un recorte interior o reconstrucción del mismo color; los parámetros no cambian automáticamente. La reconstrucción interpola y requiere muestras de los colores necesarios.",
  "fr": "La permutation est réversible uniquement sur un domaine complet fermé par cette permutation, avec des échantillons lisibles, sans recadrage ni conversion de profondeur avec perte ; elle ne restaure pas tous les octets initiaux. Certaines dimensions et phases exigent des pixels hors image. La prévisualisation et la vérification CLI restent disponibles avec un avertissement de limite du traitement et le code 0 ; les exports Remosaic/RGB48 refusent les plages non prises en charge. Choisissez explicitement un recadrage intérieur ou la reconstruction de même couleur, sans changement automatique. Cette reconstruction interpole et exige les échantillons de couleur nécessaires.",
  "de": "Reines Umordnen ist nur auf einem vollständigen, unter der Permutation abgeschlossenen Koordinatenbereich mit lesbaren Samples ohne Zuschnitt oder verlustbehaftete Bittiefenabbildung umkehrbar; es stellt nicht alle ursprünglichen Dateibytes wieder her. Manche Größen und Phasen benötigen Pixel außerhalb des Bildes. Vorschau und CLI-Vorprüfung bleiben mit einer Verarbeitungswarnung und Rückgabecode 0 nutzbar; Remosaic/RGB48-Exporte lehnen nicht unterstützte Bereiche ab. Wählen Sie ausdrücklich einen inneren Zuschnitt oder die Rekonstruktion gleicher Farbe. Parameter werden nicht automatisch geändert. Die Rekonstruktion interpoliert und benötigt die erforderlichen Farbsamples."
};

const ORIGINAL_DN_NOTES: Readonly<Record<ResolvedLocale, string>> = {
  "zh-CN": "Demosaic 选择原始 DN 时，始终读取同一源坐标的测量值，包括 Quad CFA；它不显示重排或重建后的 Bayer DN。Remosaic 模式仍显示处理后的 Bayer DN，RGB 选项仍显示重建分量。 鼠标 ROI 框选及边框在所有可用显示模式下均可用，包括 Demosaic、R/G/B 和 Remosaic；切换模式保留选区与框选状态。坐标始终属于原图，统计仍读取 L0 原始 CFA DN。",
  en: "Original DN in Demosaic always reads the measured value at the same source coordinate, including Quad CFA. It is not the reordered or reconstructed Bayer DN. Remosaic still shows processed Bayer DN, and the RGB option still shows reconstructed components. Mouse ROI selection and its boundary work in every available display mode, including Demosaic, R/G/B and Remosaic. Mode changes preserve the selection and mouse-selection state. Coordinates always refer to the source image, and statistics still read L0 raw CFA DN.",
  "zh-TW": "Demosaic 的原始 DN 始終讀取同一來源座標的測量值，包含 Quad CFA，不是重排或重建後的 Bayer DN。Remosaic 仍顯示處理後的 Bayer DN，RGB 選項仍顯示重建分量。 滑鼠 ROI 框選與邊框適用於所有可用顯示模式，包括 Demosaic、R/G/B 與 Remosaic；切換模式保留選區與框選狀態。座標始終屬於原圖，統計仍讀取 L0 原始 CFA DN。",
  ja: "Demosaic の元 DN は Quad CFA でも同じ元座標の測定値を読みます。並べ替え・再構成後の Bayer DN ではありません。Remosaic は処理後の Bayer DN、RGB オプションは再構成した成分を表示します。 マウス ROI と選択枠は Demosaic、R/G/B、Remosaic を含む全ての利用可能な表示モードで使用できます。モード変更後も選択範囲と選択状態を保持します。座標は元画像を基準とし、統計は L0 の元 CFA DN を読みます。",
  es: "DN original en Demosaic lee el valor medido en la misma coordenada de origen, también con Quad CFA, no el Bayer reordenado o reconstruido. Remosaic conserva el DN Bayer procesado; RGB muestra los componentes reconstruidos. La selección de ROI con el ratón y su borde funcionan en todos los modos disponibles, incluidos Demosaic, R/G/B y Remosaic. Cambiar de modo conserva el ROI y el estado de selección. Las coordenadas pertenecen a la imagen de origen y las estadísticas leen DN CFA originales de L0.",
  fr: "Le DN original en Demosaic lit la mesure à la même coordonnée source, y compris en Quad CFA, sans utiliser le Bayer permuté ou reconstruit. Remosaic affiche le DN Bayer traité ; RGB affiche les composantes reconstruites. La sélection du ROI à la souris et sa bordure fonctionnent dans tous les modes disponibles, dont Demosaic, R/G/B et Remosaic. Changer de mode conserve le ROI et l’état de sélection. Les coordonnées restent celles de l’image source et les statistiques lisent les DN CFA bruts L0.",
  de: "Original DN in Demosaic liest auch bei Quad CFA den Messwert derselben Quellkoordinate statt des umgeordneten oder rekonstruierten Bayer-DN. Remosaic zeigt weiterhin verarbeitete Bayer-DN; RGB zeigt rekonstruierte Komponenten. Maus-ROI und Auswahlrahmen funktionieren in allen verfügbaren Anzeigemodi, einschließlich Demosaic, R/G/B und Remosaic. Ein Moduswechsel behält ROI und Auswahlzustand bei. Die Koordinaten beziehen sich auf das Quellbild; die Statistik liest weiterhin rohe L0-CFA-DN.",
};

const CHART_SAMPLING_NOTES: Readonly<Record<ResolvedLocale, string>> = {
  "zh-CN": "Histogram 和 Profile 的有界数据不再由 ECharts 二次抽样。包络保留每桶的局部极值，但有限屏幕分辨率不保证区分全部原始局部峰；精确摘要保持不变。 选中 ROI 后，预览区域右上角显示包含端点的坐标范围与宽×高，无选区时隐藏；信息条随主题变化，不拦截画布操作，也不写入抓拍或数据导出。停靠统计顶部仅显示右对齐按钮，独立统计窗口仍显示完整测量范围。",
  en: "ECharts does not resample the bounded Histogram or Profile data. The envelope retains each bucket's extrema, but finite screen resolution cannot distinguish every original local peak. Exact summaries remain unchanged. A selected ROI shows inclusive coordinates and width × height at the top-right of the preview; no selection hides it. The readout follows the theme, lets canvas input pass through, and is excluded from captures and data exports. Docked statistics show only right-aligned actions; the separate statistics window retains its measurement range.",
  "zh-TW": "Histogram 和 Profile 的有界資料不再由 ECharts 二次抽樣。包絡保留每桶局部極值，但有限螢幕解析度不保證區分全部原始局部峰；精確摘要不變。 選取 ROI 後，預覽右上角顯示包含端點的座標範圍與寬×高，沒有選區時隱藏。資訊條配合主題，不攔截畫布操作，也不寫入擷取或資料匯出。停靠統計頂部只顯示靠右按鈕，獨立統計視窗仍顯示完整測量範圍。",
  ja: "有界の Histogram と Profile データを ECharts で再サンプリングしません。各バケットの極値は保持しますが、有限の画面解像度で全ての元の局所ピークを区別できるとは限りません。正確な統計値は変わりません。 ROI 選択時はプレビュー右上に端点を含む座標範囲と幅×高さを表示し、未選択時は非表示にします。テーマに追従し、キャンバス操作を妨げず、キャプチャーやデータ出力には含めません。ドック統計の上部は右寄せの操作ボタンのみとし、独立統計ウィンドウには測定範囲を残します。",
  es: "ECharts no remuestrea los datos acotados de Histogram ni Profile. La envolvente conserva extremos por bucket, pero la resolución de pantalla no permite distinguir todos los picos originales. Los resúmenes exactos no cambian. Al seleccionar un ROI, sus coordenadas inclusivas y ancho × alto aparecen arriba a la derecha de la vista previa; sin selección se ocultan. El indicador sigue el tema, deja pasar las acciones del lienzo y no se incluye en capturas ni exportaciones de datos. Las estadísticas acopladas solo muestran acciones alineadas a la derecha; la ventana separada conserva el rango medido.",
  fr: "ECharts ne rééchantillonne pas les données bornées Histogram et Profile. L’enveloppe garde les extrema de chaque bucket, mais la résolution finie ne permet pas de distinguer tous les pics initiaux. Les résumés exacts restent inchangés. Le ROI sélectionné affiche ses coordonnées inclusives et sa largeur × hauteur en haut à droite de l’aperçu ; sans sélection, l’indication est masquée. Elle suit le thème, laisse passer les actions du canevas et est exclue des captures et exports de données. Les statistiques ancrées ne gardent que les actions alignées à droite ; la fenêtre séparée conserve la plage mesurée.",
  de: "ECharts tastet die begrenzten Histogramm- und Profildaten nicht erneut ab. Die Hüllkurve erhält die Extrema jedes Buckets; die begrenzte Bildschirmauflösung trennt jedoch nicht jeden ursprünglichen lokalen Peak. Exakte Kennwerte bleiben unverändert. Bei ausgewähltem ROI stehen inklusive Koordinaten und Breite × Höhe rechts oben in der Vorschau; ohne Auswahl ist die Anzeige verborgen. Sie folgt dem Thema, lässt Canvas-Eingaben durch und erscheint nicht in Aufnahmen oder Datenexporten. Angedockte Statistiken zeigen oben nur rechtsbündige Aktionen; das separate Statistikfenster behält den Messbereich.",
};

const CAPTURE_LIFECYCLE_NOTES: Readonly<Record<ResolvedLocale, string>> = {
  "zh-CN": "抓拍在参数提交与路径确认后冻结图像状态。提交输出前改变文件、帧、显示模式、处理选项、黑白点、EV、通道着色或缺失外观，会取消任务；仅缩放、平移或改变 ROI 不打断完整预览。写文件或剪贴板前作最后校验，已开始提交的输出不再撤回。",
  en: "Capture freezes image state after parameter submission and path confirmation. Before output commit, changes to the document, frame, mode, processing, black/white points, EV, channel tint, or missing appearance cancel it. Zoom, pan, and ROI changes do not interrupt full preview. The final check precedes native file/clipboard output; committed output is not rolled back.",
  "zh-TW": "抓拍在參數提交及路徑確認後凍結影像狀態。提交輸出前改變檔案、影格、顯示模式、處理選項、黑白點、EV、通道著色或缺失外觀，會取消任務；僅縮放、平移或改變 ROI 不打斷完整預覽。原生檔案或剪貼簿輸出前進行最後校驗，已提交的輸出不撤回。",
  ja: "パラメーター送信とパス確認後に画像状態を固定します。出力確定前に文書、フレーム、表示、処理、黒白点、EV、チャンネル色、欠損表示が変わると取り消します。全体プレビューはズーム、移動、ROI 変更で中断しません。ファイル・クリップボード出力直前に再確認し、確定済み出力は巻き戻しません。",
  es: "La captura fija el estado tras confirmar parámetros y ruta. Antes de confirmar la salida, cambiar documento, frame, modo, procesamiento, puntos negro/blanco, EV, color de canal o apariencia ausente cancela la tarea. Zoom, desplazamiento y ROI no interrumpen la vista completa. La última comprobación precede a la escritura nativa; una salida confirmada no se revierte.",
  fr: "La capture fige l’image après validation des paramètres et du chemin. Avant l’envoi de la sortie, un changement de document, frame, mode, traitement, points noir/blanc, EV, teinte ou apparence des données absentes l’annule. Zoom, déplacement et ROI n’interrompent pas l’aperçu complet. Le dernier contrôle précède l’écriture native ; une sortie engagée n’est pas annulée rétroactivement.",
  de: "Die Aufnahme fixiert den Bildzustand nach Parameter- und Pfadbestätigung. Vor der Ausgabe brechen Änderungen an Dokument, Frame, Modus, Verarbeitung, Schwarz-/Weißpunkten, EV, Kanalfarbe oder Fehlstellenanzeige sie ab. Zoom, Verschieben und ROI ändern die Vollvorschau nicht. Die letzte Prüfung erfolgt vor der nativen Datei-/Zwischenablageausgabe; bestätigte Ausgaben werden nicht zurückgerollt.",
};

const IMPLEMENTATION_DETAILS: Readonly<Record<ResolvedLocale, Readonly<Record<string, string>>>> = {
  "zh-CN": {
    "rendering": "L0 与 RGB48 导出执行双线性 Demosaic。L1+ 的 Demosaic/RGB 通道预览按原始或 Remosaic CFA 的颜色站点分组，取有效 DN 均值并四舍五入；它不等于先重建逐像素 RGB 再缩小。若某通道无样本，Demosaic 用区域 All 均值回退，单独 R/G/B 则缺失。完整预览 PNG 使用所选 LOD。公式中 B 是覆盖区域，V_c(B) 是有效同色站点集合，n_c 为其数量，V(B) 与 n 表示全部有效样本。",
    "statistics": "P50 使用本文离散百分位规则，偶数样本取较低中央值；例如 [0,100] 的均值为 50，P50 为 0。内部 median 字段保留此含义，不是两中央值的平均。众数并列取较小 DN，不等于多峰检测。均值、方差与百分位公式要求 n>0；没有有效样本时返回空值。",
    "remosaic": "双线性候选先按 CFA 几何位置确定，再排除不可读 DN；单轴端点重合时只使用一个权重 1 的点，不重复计算。有效权重总和为 0 时输出缺失。",
    "demosaic": "公式中的 DN_p 表示当前处理后的 Bayer DN；任一通道无法重建时，整个 RGB 像素保持缺失，导出使用指定的 RGB 填充值。此局部公式适用于 L0 和 RGB48；L1+ 口径见显示章节。",
    "layout": "帧计数的除法公式要求有效且非零的 frameStride；无法定位帧的异常布局走诊断路径，不能代入零分母。"
  },
  "en": {
    "rendering": "L0 and RGB48 export use bilinear Demosaic. L1+ Demosaic/RGB previews average valid original or Remosaic CFA samples by color and round to integer DN; they are not reduced per-pixel L0 RGB. Demosaic falls back to the region All mean for an absent channel; individual R/G/B views mark it missing. Full PNG preview follows its selected LOD. In the formula, B is the source footprint, V_c(B) and n_c are valid same-color samples and their count; V(B) and n include all valid samples.",
    "statistics": "P50 uses the stated discrete percentile rule: for an even count it selects the lower central value. For [0,100], mean is 50 and P50 is 0. The legacy median field keeps this meaning, not the average of two central values. Tied modes select the smaller DN; this is not peak detection. Mean, variance and percentile equations require n>0; no valid samples produce empty results.",
    "remosaic": "Candidate coordinates are chosen by CFA geometry before unreadable DN are excluded. A degenerate axis uses one point of weight 1 without duplicates. Zero total valid weight produces a missing sample.",
    "demosaic": "DN_p denotes processed Bayer DN. If any channel cannot be reconstructed, the entire RGB pixel is missing and export uses the chosen RGB fill. The local formula applies to L0 and RGB48; see display for L1+.",
    "layout": "The frame-count division requires a valid nonzero frameStride. Invalid layouts that cannot locate a frame follow the diagnostic path; do not substitute a zero denominator."
  },
  "zh-TW": {
    "rendering": "L0 和 RGB48 匯出採用雙線性 Demosaic；L1+ 依原始或 Remosaic CFA 顏色站點平均有效 DN 並四捨五入，不是先重建逐像素 RGB 再縮小。缺少通道時 Demosaic 回退區域 All 平均，獨立 R/G/B 則缺失。完整 PNG 預覽採所選 LOD。B 為覆蓋區，V_c(B)、n_c 為有效同色樣本及數量，V(B)、n 為全部有效樣本。",
    "statistics": "P50 採本文離散百分位規則，偶數樣本取較低中央值；[0,100] 平均為 50、P50 為 0。內部 median 欄位保留此含義，不是兩中央值平均。眾數並列取較小 DN，不是多峰偵測。均值、變異數及百分位公式要求 n>0；無有效樣本時回傳空值。",
    "remosaic": "候選座標先依 CFA 幾何位置確定，再排除不可讀 DN。單軸端點重合時只用一個權重 1 的點；有效權重總和為 0 時輸出缺失。",
    "demosaic": "DN_p 表示處理後的 Bayer DN；任一通道無法重建時整個 RGB 像素缺失，匯出採指定 RGB 填充值。局部公式適用 L0 與 RGB48；L1+ 見顯示章節。",
    "layout": "影格計數除法要求有效且非零的 frameStride；無法定位影格的異常配置進入診斷流程，不可代入零分母。"
  },
  "ja": {
    "rendering": "L0 と RGB48 はバイリニア Demosaic を使います。L1+ は元または Remosaic CFA の有効 DN を色別に平均し整数丸めします。L0 RGB の縮小ではありません。色がないと Demosaic は領域 All 平均に戻り、単独 R/G/B は欠損になります。全体 PNG は選択した LOD に従います。B は対象領域、V_c(B) と n_c は同色の有効標本と個数、V(B) と n は全有効標本です。",
    "statistics": "P50 は指定の離散百分位で、偶数個なら中央の低い値です。[0,100] の平均は 50、P50 は 0。内部 median はこの意味で、中央二値の平均ではありません。最頻値が同率なら小さい DN を採用し、ピーク検出ではありません。平均・分散・百分位の式は n>0 が必要で、有効値ゼロなら空値です。",
    "remosaic": "CFA 幾何で候補座標を定めてから読めない DN を除外します。軸の両端が同じなら重み 1 の一点だけを使い、有効重みの合計ゼロは欠損です。",
    "demosaic": "DN_p は処理後 Bayer DN です。一成分でも再構成不能なら RGB 画素全体を欠損とし、出力は指定 RGB 値で埋めます。局所式は L0 と RGB48 に適用し、L1+ は表示の章を参照してください。",
    "layout": "フレーム数の除算は有効かつ非ゼロの frameStride が条件です。フレームを特定できない配置は診断扱いで、ゼロ分母を代入しません。"
  },
  "es": {
    "rendering": "L0 y RGB48 usan Demosaic bilineal. L1+ promedia y redondea los DN CFA válidos por color, originales o Remosaic; no reduce RGB L0. Sin muestras de un canal, Demosaic usa la media All de la región; R/G/B individuales quedan ausentes. El PNG completo sigue su LOD. B es la región, V_c(B) y n_c las muestras válidas del color y su número; V(B) y n abarcan todas.",
    "statistics": "P50 usa el percentil discreto indicado y el valor central inferior con cantidad par. [0,100] da media 50 y P50 0. El campo median conserva este significado, no la media de dos centrales. Empates de moda eligen el DN menor; no es detección de picos. Las fórmulas de media, varianza y percentiles requieren n>0; sin muestras válidas se devuelven valores vacíos.",
    "remosaic": "La geometría CFA fija los candidatos antes de excluir DN ilegibles. Un eje degenerado usa un único punto de peso 1; peso válido total cero produce ausencia.",
    "demosaic": "DN_p es el DN Bayer procesado. Si falla un componente, todo el píxel RGB queda ausente y la exportación usa el relleno RGB elegido. La fórmula local se aplica a L0 y RGB48; L1+ se explica en visualización.",
    "layout": "El recuento de frames requiere frameStride válido y no nulo. Disposiciones que no localizan frames se diagnostican; no se usa denominador cero."
  },
  "fr": {
    "rendering": "L0 et RGB48 utilisent Demosaic bilinéaire. L1+ moyenne et arrondit les DN CFA valides par couleur, originaux ou Remosaic ; ce n’est pas une réduction du RGB L0. Sans échantillon d’une couleur, Demosaic utilise la moyenne All de la région ; R/G/B séparés restent absents. Le PNG complet suit son LOD. B est la région, V_c(B) et n_c les échantillons valides de cette couleur et leur nombre ; V(B) et n couvrent tous les valides.",
    "statistics": "P50 suit le percentile discret indiqué et choisit la valeur centrale inférieure pour un effectif pair. [0,100] donne moyenne 50 et P50 0. Le champ median conserve ce sens, sans moyenner les deux valeurs centrales. Une égalité de mode choisit le plus petit DN ; ce n’est pas une détection de pics. Moyenne, variance et percentiles exigent n>0 ; aucun valide donne des valeurs vides.",
    "remosaic": "La géométrie CFA fixe les candidats avant d’exclure les DN illisibles. Un axe dégénéré utilise un seul point de poids 1 ; un poids valide total nul donne une absence.",
    "demosaic": "DN_p désigne le DN Bayer traité. Si une composante manque, tout le pixel RGB est absent et l’export utilise le remplissage RGB choisi. La formule locale vise L0 et RGB48 ; L1+ est décrit dans l’affichage.",
    "layout": "Le calcul des frames exige un frameStride valide non nul. Une disposition incapable de localiser un frame est diagnostiquée, sans division par zéro."
  },
  "de": {
    "rendering": "L0 und RGB48 verwenden bilineares Demosaic. L1+ mittelt gültige ursprüngliche oder Remosaic-CFA-DN pro Farbe und rundet ganzzahlig; es verkleinert kein L0-RGB. Fehlt eine Farbe, nimmt Demosaic das All-Mittel der Region; einzelne R/G/B-Ansichten markieren fehlend. Vollständige PNG-Vorschauen folgen ihrem LOD. B ist der Bereich, V_c(B) und n_c sind gültige farbgleiche Samples und ihre Anzahl; V(B) und n enthalten alle gültigen Samples.",
    "statistics": "P50 folgt der angegebenen diskreten Perzentilregel und nimmt bei gerader Anzahl den unteren Zentralwert. [0,100] ergibt Mittelwert 50 und P50 0. Das Feld median behält diese Bedeutung statt zweier gemittelter Zentralwerte. Bei gleichem Modus wird der kleinere DN gewählt; dies ist keine Peak-Erkennung. Mittelwert-, Varianz- und Perzentilformeln verlangen n>0; ohne gültige Samples sind die Werte leer.",
    "remosaic": "Die CFA-Geometrie bestimmt Kandidaten vor dem Ausschluss unlesbarer DN. Eine entartete Achse verwendet einen einzigen Punkt mit Gewicht 1; gültige Gesamtgewichtung null bedeutet fehlend.",
    "demosaic": "DN_p bezeichnet verarbeitete Bayer-DN. Fehlt eine Komponente, fehlt das gesamte RGB-Pixel und der Export nutzt die gewählte RGB-Füllung. Die lokale Formel gilt für L0 und RGB48; L1+ wird unter Anzeige erklärt.",
    "layout": "Die Frameberechnung verlangt einen gültigen frameStride ungleich null. Unbrauchbare Layouts werden diagnostiziert; der Nenner darf nicht null sein."
  }
};

const FILE_LIST_GUIDE: Readonly<Record<ResolvedLocale, { title: string; summary: string; readingTime: string; blocks: readonly { id: string; title: string; text: string }[] }>> = {
  "zh-CN": {
    "title": "文件列表、会话与画布操作",
    "summary": "建立文件范围，使用同一套参数切换查看，并区分列表选择、当前文档与已保存布局。",
    "readingTime": "约 8 分钟",
    "blocks": [
      {
        "id": "entry",
        "title": "文件列表：建立查看范围",
        "text": "打开对话框可多选文件，并自动显示列表、打开首项。参数栏开关旁的文件列表按钮可在单文件或空窗口中展开列表。对话框的“所有文件”也接受其它后缀和无后缀文件；格式仍由 RAW 参数解释。拖入列表只追加到末尾，不自动打开或排序，目录会被忽略，不递归展开。"
      },
      {
        "id": "selection",
        "title": "选择、打开与清理",
        "text": "每项显示文件名，悬停查看完整路径。单击选择，双击或 Enter 打开；Ctrl 多选，Shift 选择连续范围，Ctrl+Shift 追加范围。排序菜单用升序/降序文字说明方向；排序只在主动选择时执行。右键移除或清空只删除列表引用，不删除磁盘文件，也不关闭当前图像；关闭图像也不会清空列表。 列表获得焦点时，方向键和 Home/End 导航，Ctrl+A 全选，Delete 从列表移除。"
      },
      {
        "id": "layout",
        "title": "停靠、分栏与布局保存",
        "text": "通过设置或拖动标题，独立停靠在参数栏同侧、对侧或图像区域底部，参数、列表、统计分别开关。显示方式提供单列和多列；移到底部默认多列，移到侧边默认单列。多列先向下填满再向右续列，按本列最长文件名定宽，可拖动列边界，双击恢复自动宽度。位置、显示方式和面板尺寸保存；文件条目、选择、排序结果及手动列宽不跨进程保存。"
      },
      {
        "id": "parameters",
        "title": "共享参数、切换失败与恢复默认",
        "text": "切换使用当前 RAW 描述符、处理配置和可用显示模式。位深相同时保留 EV 与黑白点；尺寸也相同时保留 ROI、缩放和观察中心，其它情况按正常初始化规则处理。每个已查看文件在进程内记住帧号。打开选中项前先关闭当前文件，关闭被阻止则停止；目标打开失败时保留列表并显示错误，不自动跳过。恢复默认设置立即应用并关闭弹窗，重置各模块面板尺寸，保留图像、列表与模块显隐。 白平衡 R/B 独立于这些兼容条件，跨文件、帧和格式变化保留，只有白平衡自身重置或重启才恢复为 1。"
      }
    ]
  },
  "en": {
    "title": "File lists, sessions, and canvas controls",
    "summary": "Build a file list, switch with shared parameters, and distinguish selection, the active document, and saved layout.",
    "readingTime": "About 8 min",
    "blocks": [
      {
        "id": "entry",
        "title": "File list: choose a viewing range",
        "text": "Select multiple files in Open to show the list and open its first entry. The file-list button beside the parameter-panel toggle also works with one file or an empty window. All files accepts arbitrary suffixes and suffixless files; RAW parameters still define the format. Dropping onto the list only appends, without opening or sorting. Directories are ignored, not expanded recursively."
      },
      {
        "id": "selection",
        "title": "Select, open, and remove",
        "text": "Each row shows a filename; hover for its full path. Click selects and double-click or Enter opens. Ctrl toggles selection, Shift selects a range, and Ctrl+Shift adds a range. Sort directions use ascending/descending text and sorting runs only when requested. Remove and Clear delete list references, not disk files, and leave the active image open. Closing an image does not clear the list. With list focus, use arrows and Home/End to navigate, Ctrl+A to select all, and Delete to remove references."
      },
      {
        "id": "layout",
        "title": "Docking, columns, and saved layout",
        "text": "Use Settings or drag the title to dock beside parameters, opposite them, or below the image area. Parameters, files, and statistics have independent visibility. Choose single or multiple columns; moving to the bottom defaults to columns and moving to a side defaults to single. Columns fill vertically before continuing right, initially fitting their longest filename. Drag boundaries to resize; double-click to fit again. Dock, view mode, and panel dimensions are saved. Entries, selection, ordering, and manual column widths are not saved across processes."
      },
      {
        "id": "parameters",
        "title": "Shared parameters, failures, and defaults",
        "text": "Switching uses the current RAW descriptor, processing, and available display mode. Matching bit depth retains EV and black/white points; matching dimensions as well retains ROI, zoom, and viewing center. Other cases use normal initialization. Visited files remember their frame during this process. The current file closes before the selected one opens; a blocked close stops the switch. An open failure keeps the list and reports the error without skipping ahead. Restore defaults applies immediately and closes Settings, resetting panel dimensions while retaining the image, list, and module visibility. White-balance R/B is independent of those compatibility rules and persists across files, frames and formats; only its own reset or restarting restores 1."
      }
    ]
  },
  "zh-TW": {
    "title": "檔案清單、工作階段與畫布操作",
    "summary": "建立檔案範圍，以同一組參數切換檢視，並區分清單選取、目前文件與已儲存的配置。",
    "readingTime": "約 8 分鐘",
    "blocks": [
      {
        "id": "entry",
        "title": "檔案清單：建立檢視範圍",
        "text": "開啟對話框可多選檔案，自動顯示清單並開啟首項。參數欄開關旁的清單按鈕也可在單檔或空視窗中展開清單。“所有檔案”接受其它副檔名及無副檔名檔案，格式仍由 RAW 參數解釋。拖入清單只附加於末尾，不自動開啟或排序；資料夾會被忽略，不遞迴展開。"
      },
      {
        "id": "selection",
        "title": "選取、開啟與清理",
        "text": "每列顯示檔名，停留可看完整路徑。按一下選取、按兩下或 Enter 開啟；Ctrl 多選、Shift 選取範圍、Ctrl+Shift 附加範圍。排序以升冪/降冪文字表示方向，只在主動選擇時執行。右鍵移除或清空只移除清單引用，不刪除磁碟檔案，也不關閉目前影像；關閉影像也不清空清單。 清單獲得焦點時，方向鍵與 Home/End 導覽，Ctrl+A 全選，Delete 從清單移除。"
      },
      {
        "id": "layout",
        "title": "停靠、分欄與配置保存",
        "text": "透過設定或拖曳標題，獨立停靠於參數欄同側、對側或影像區域下方；參數、清單、統計分別開關。顯示方式提供單欄/多欄，移到底部預設多欄、側邊預設單欄。多欄先向下填滿再向右延續，依各欄最長檔名定寬，可拖動邊界，按兩下還原自動寬度。位置、方式、面板尺寸會保存；項目、選取、排序結果與手動欄寬不跨程序保存。"
      },
      {
        "id": "parameters",
        "title": "共用參數、切換失敗與預設值",
        "text": "切換使用目前 RAW 描述符、處理設定與可用顯示模式。位深相同時保留 EV 與黑白點；尺寸也相同時保留 ROI、縮放與觀察中心，其它情況依正常規則初始化。已查看檔案在程序內記住影格。先關閉目前檔案再開啟選定項目；關閉受阻即停止，開啟失敗則保留清單並報錯，不自動跳項。還原預設設定立即生效並關閉彈窗，重設面板尺寸，保留影像、清單和模組顯隱。 白平衡 R/B 獨立於這些相容條件，跨檔案、幀與格式變更保留，只有白平衡自身重設或重新啟動才恢復為 1。"
      }
    ]
  },
  "ja": {
    "title": "ファイル一覧、セッションとキャンバス操作",
    "summary": "一覧の範囲を作り、共通パラメーターで切り替え、選択・現在の document・保存される配置を区別します。",
    "readingTime": "約 8 分",
    "blocks": [
      {
        "id": "entry",
        "title": "ファイル一覧と表示範囲",
        "text": "開くダイアログで複数選択すると一覧を表示し先頭を開きます。パラメーターパネル切替の隣の一覧ボタンは単一ファイルや空のウィンドウでも使えます。「すべてのファイル」は任意の拡張子や拡張子なしを扱い、形式は RAW パラメーターで決まります。一覧へのドロップは末尾追加のみで自動表示・並べ替えはせず、ディレクトリは無視し、再帰展開しません。"
      },
      {
        "id": "selection",
        "title": "選択・表示・除去",
        "text": "各行はファイル名、ホバーは完全パスを表示します。クリックで選択し、ダブルクリックまたは Enter で開きます。Ctrl で複数選択、Shift で範囲、Ctrl+Shift で範囲追加です。昇順/降順の並べ替えは明示操作時だけ実行します。除去や全消去は一覧の参照だけを消し、ディスク上のファイルや現在の画像は保持します。画像を閉じても一覧は残ります。 一覧にフォーカスがある場合、矢印キーと Home/End で移動、Ctrl+A で全選択、Delete で一覧から除去します。"
      },
      {
        "id": "layout",
        "title": "配置・列・保存",
        "text": "設定またはタイトルのドラッグでパラメーターと同じ側、反対側、画像領域の下に配置し、各パネルは独立して開閉します。単一列/複数列を選べ、下へ移すと複数列、側へ移すと単一列になります。列は上から下へ埋めて右に続き、各列の最長名に幅を合わせます。境界をドラッグで変更、ダブルクリックで再適合します。位置・表示形式・パネル寸法は保存し、項目・選択・順序・手動列幅は終了時に破棄します。"
      },
      {
        "id": "parameters",
        "title": "共通設定・失敗・既定値",
        "text": "切替では現在の RAW descriptor、処理、対応する表示モードを使います。同じビット深度なら EV と黒白点を保ち、寸法も同じなら ROI・倍率・表示中心を保ちます。それ以外は通常の初期化に従います。表示済みファイルの frame はプロセス内で記憶します。現在のファイルを閉じてから対象を開き、閉じられなければ停止します。開けない場合は一覧を残してエラーを示し、自動で次へ進みません。既定値の復元は即時適用して設定を閉じ、画像・一覧・各表示状態を残したままパネル寸法を戻します。 ホワイトバランス R/B はこれらの互換条件と独立し、ファイル・フレーム・形式変更後も保持され、専用リセットまたは再起動でのみ 1 に戻ります。"
      }
    ]
  },
  "es": {
    "title": "Lista, sesiones y controles del lienzo",
    "summary": "Cree una lista, cambie con parámetros compartidos y distinga selección, documento activo y disposición guardada.",
    "readingTime": "Unos 8 min",
    "blocks": [
      {
        "id": "entry",
        "title": "Lista y alcance de visualización",
        "text": "Seleccione varios archivos en Abrir para mostrar la lista y abrir el primero. El botón junto al conmutador del panel de parámetros también sirve con un archivo o una ventana vacía. Todos los archivos admite otras extensiones y archivos sin extensión; el formato lo definen los parámetros RAW. Soltar en la lista solo añade al final, sin abrir ni ordenar; se ignoran los directorios, sin expansión recursiva."
      },
      {
        "id": "selection",
        "title": "Seleccionar, abrir y quitar",
        "text": "Cada fila muestra el nombre y al pasar el puntero la ruta completa. Un clic selecciona; doble clic o Enter abre. Ctrl alterna selección, Shift selecciona un rango y Ctrl+Shift añade un rango. La dirección de orden se indica con texto ascendente/descendente y solo se ordena al solicitarlo. Quitar y Vaciar eliminan referencias, sin borrar archivos ni cerrar la imagen. Cerrar la imagen tampoco vacía la lista. Con el foco en la lista, las flechas y Home/End navegan, Ctrl+A selecciona todo y Delete quita referencias."
      },
      {
        "id": "layout",
        "title": "Acoplamiento, columnas y preferencias",
        "text": "Use Ajustes o arrastre el título para colocar la lista al lado de parámetros, en el lado opuesto o debajo de la imagen. Parámetros, lista y estadísticas se muestran por separado. Elija una o varias columnas; al mover abajo se usan varias y al mover a un lado una. Cada columna se llena de arriba abajo y continúa a la derecha, con ancho inicial para su nombre más largo. Arrastre el borde o haga doble clic para reajustar. Se guardan ubicación, modo y dimensiones; no se guardan entradas, selección, orden ni anchos manuales al salir."
      },
      {
        "id": "parameters",
        "title": "Parámetros, fallos y valores iniciales",
        "text": "El cambio usa el descriptor RAW actual, el procesamiento y un modo compatible. Con igual profundidad conserva EV y puntos negro/blanco; si también coinciden las dimensiones, conserva ROI, zoom y centro. Otros casos siguen la inicialización normal. Los archivos visitados recuerdan su frame en este proceso. Se cierra el actual antes de abrir el seleccionado; si el cierre está bloqueado se detiene. Un fallo conserva la lista y muestra el error sin saltar al siguiente. Restaurar aplica de inmediato, cierra Ajustes y restablece tamaños sin vaciar imagen/lista ni cambiar la visibilidad de módulos. R/B de balance es independiente de esas reglas y persiste entre archivos, fotogramas y formatos; solo su propio reinicio o reiniciar el programa restaura 1."
      }
    ]
  },
  "fr": {
    "title": "Liste, sessions et commandes du canevas",
    "summary": "Définissez une liste, parcourez-la avec les mêmes paramètres et distinguez sélection, document actif et disposition mémorisée.",
    "readingTime": "Environ 8 min",
    "blocks": [
      {
        "id": "entry",
        "title": "Liste et périmètre de consultation",
        "text": "Sélectionnez plusieurs fichiers dans Ouvrir pour afficher la liste et ouvrir le premier. Le bouton voisin du panneau de paramètres fonctionne aussi avec un seul fichier ou une fenêtre vide. Tous les fichiers accepte les autres extensions et les fichiers sans extension ; les paramètres RAW définissent le format. Un dépôt dans la liste ajoute à la fin sans ouvrir ni trier. Les dossiers sont ignorés, sans parcours récursif."
      },
      {
        "id": "selection",
        "title": "Sélection, ouverture et retrait",
        "text": "Chaque ligne affiche le nom ; le survol montre le chemin complet. Un clic sélectionne, un double clic ou Entrée ouvre. Ctrl alterne la sélection, Maj choisit une plage et Ctrl+Maj ajoute une plage. Le sens du tri est écrit en toutes lettres et le tri est une action explicite. Retirer ou Vider supprime les références, sans effacer les fichiers ni fermer l’image ; fermer l’image ne vide pas la liste. Lorsque la liste a le focus, les flèches et Home/End naviguent, Ctrl+A sélectionne tout et Suppr retire les références."
      },
      {
        "id": "layout",
        "title": "Ancrage, colonnes et préférences",
        "text": "Utilisez les paramètres ou faites glisser le titre pour placer la liste du côté des paramètres, en face ou sous l’image. Paramètres, liste et statistiques ont une visibilité indépendante. Choisissez une ou plusieurs colonnes ; déplacer en bas choisit plusieurs colonnes, sur un côté une seule. Une colonne se remplit verticalement puis continue à droite et s’ajuste initialement à son nom le plus long. Faites glisser la limite ou double-cliquez pour réajuster. Position, mode et dimensions sont mémorisés ; entrées, sélection, ordre et largeurs manuelles ne survivent pas à la fermeture."
      },
      {
        "id": "parameters",
        "title": "Paramètres partagés, erreurs et valeurs par défaut",
        "text": "Le changement utilise le descripteur RAW actuel, le traitement et un mode compatible. Une profondeur identique conserve EV et niveaux noir/blanc ; si les dimensions correspondent aussi, ROI, zoom et centre sont conservés. Sinon, les règles normales d’initialisation s’appliquent. Les fichiers visités mémorisent leur frame dans le processus. Le fichier actif est fermé avant l’ouverture ; un blocage arrête le changement. Un échec conserve la liste et affiche une erreur sans passer au suivant. Rétablir applique immédiatement et ferme les paramètres, remet les dimensions par défaut et conserve image, liste et visibilité des modules. R/B de balance est indépendant de ces règles et persiste entre fichiers, images et formats ; seule sa réinitialisation dédiée ou un redémarrage rétablit 1."
      }
    ]
  },
  "de": {
    "title": "Dateiliste, Sitzungen und Canvas",
    "summary": "Dateibereich festlegen, mit gemeinsamen Parametern wechseln und Auswahl, aktives Dokument und gespeichertes Layout unterscheiden.",
    "readingTime": "Ca. 8 Min.",
    "blocks": [
      {
        "id": "entry",
        "title": "Dateiliste und Anzeigebereich",
        "text": "Mehrere Dateien im Öffnen-Dialog zeigen die Liste und öffnen den ersten Eintrag. Die Schaltfläche neben dem Parameterpanel-Schalter funktioniert auch bei einer Datei oder einem leeren Fenster. Alle Dateien erlaubt beliebige oder fehlende Erweiterungen; das Format bestimmen weiterhin RAW-Parameter. Ablegen in der Liste hängt nur an, ohne zu öffnen oder zu sortieren. Verzeichnisse werden ignoriert und nicht rekursiv aufgelöst."
      },
      {
        "id": "selection",
        "title": "Auswählen, öffnen und entfernen",
        "text": "Jede Zeile zeigt den Namen, beim Überfahren den vollständigen Pfad. Klick wählt, Doppelklick oder Enter öffnet. Strg schaltet Auswahl um, Umschalt wählt einen Bereich und Strg+Umschalt ergänzt ihn. Sortierrichtungen werden ausgeschrieben und nur ausdrücklich angewendet. Entfernen und Leeren löschen nur Verweise, keine Dateien, und lassen das Bild offen. Auch Schließen des Bildes leert die Liste nicht. Bei Listenfokus navigieren Pfeile und Home/End; Strg+A wählt alle, Entf entfernt Verweise."
      },
      {
        "id": "layout",
        "title": "Andocken, Spalten und Speicherung",
        "text": "Einstellungen oder Ziehen des Titels platziert die Liste auf der Parameterseite, gegenüber oder unter dem Bild. Parameter, Liste und Statistik sind unabhängig sichtbar. Eine oder mehrere Spalten sind wählbar; nach unten verschieben wählt mehrere, zur Seite eine. Spalten werden von oben nach unten gefüllt und rechts fortgesetzt, zunächst passend zum jeweils längsten Namen. Grenzen ziehen oder zum Anpassen doppelklicken. Position, Modus und Bereichsgrößen werden gespeichert; Einträge, Auswahl, Reihenfolge und manuelle Spaltenbreiten nicht über das Prozessende hinaus."
      },
      {
        "id": "parameters",
        "title": "Gemeinsame Parameter, Fehler und Standards",
        "text": "Wechsel verwenden den aktuellen RAW-Descriptor, die Verarbeitung und einen unterstützten Modus. Gleiche Bittiefe behält EV und Schwarz-/Weißpunkte; passen auch die Abmessungen, bleiben ROI, Zoom und Bildmitte erhalten. Sonst gelten die normalen Initialisierungsregeln. Besuchte Dateien merken sich ihren Frame im Prozess. Zuerst wird die aktuelle Datei geschlossen; ein blockiertes Schließen stoppt den Wechsel. Fehler behalten die Liste und melden sich ohne automatisches Überspringen. Zurücksetzen gilt sofort und schließt die Einstellungen, setzt Bereichsgrößen zurück und behält Bild, Liste und Modulsichtbarkeit. Weißabgleich R/B ist von diesen Regeln unabhängig und bleibt über Dateien, Frames und Formate erhalten; nur sein eigener Reset oder Neustart setzt auf 1."
      }
    ]
  }
};

const INPUT_CONTROLS_GUIDE: Readonly<Record<ResolvedLocale, { wheelTitle: string; wheel: string; groupTitle: string; group: string }>> = {
  "zh-CN": {
    "wheelTitle": "数字输入框的滚轮步进",
    "wheel": "先点击或用 Tab 聚焦数字输入框，将指针留在框内，普通竖向滚轮向上增加、向下减少，按字段自身步长增减并遵守上下界。例如整体偏置为 1 DN、显示曝光为 0.1 EV、白平衡为 0.001。数值变化沿用既有校验和提交；有“确定/应用”的对话框仍需确认。到达边界不额外提交；空值、无有效数字或无固定步长时不执行固定步进。未聚焦的框不执行此应用层修改，侧栏滚动、画布缩放及统计图 Ctrl/Shift 滚轮规则分别保留。画布滚轮速度设置不改变数字步长。",
    "groupTitle": "参数分组与顺序",
    "group": "图像处理依次放置整体偏置、Quad CFA 同色重建、Demosaic 算法、显示曝光、显示黑白点、显示自动归一化及白平衡；重建项按 CFA 显示。画面呈现保留通道着色、像素数值、网格颜色、Demosaic 数值内容及缺失数据外观。折叠分组保留数值；归组不改变数据边界，偏置、曝光、黑白点和白平衡仍不进入原始统计或 RAW/Remosaic/RGB48 数据导出。"
  },
  "en": {
    "wheelTitle": "Mouse-wheel stepping in numeric fields",
    "wheel": "Click or Tab to focus a numeric input and keep the pointer inside it. Plain vertical wheel up increases and down decreases by the field’s own step, within its bounds: for example 1 DN for global offset, 0.1 EV for exposure and 0.001 for white balance. Changes use the existing validation and commit path; dialogs with Apply/OK still require confirmation. A boundary does not cause another commit; empty, invalid or fields without a fixed increment do not perform fixed stepping. Unfocused fields do not receive this application-level change. Sidebar scrolling, canvas zoom and chart Ctrl/Shift wheel actions remain separate. Canvas wheel-speed settings do not change numeric steps.",
    "groupTitle": "Parameter groups and ordering",
    "group": "Image processing contains global offset, Quad CFA same-color reconstruction, Demosaic algorithm, display exposure, black/white points, auto normalization and white balance, in that order; reconstruction rows follow CFA availability. Image presentation keeps channel tint, pixel values, grid color, Demosaic value content and missing-data appearance. Collapsing a group retains values. Grouping does not change data boundaries: offset, exposure, display points and white balance stay out of source statistics and RAW/Remosaic/RGB48 data exports."
  },
  "zh-TW": {
    "wheelTitle": "數字輸入框的滾輪步進",
    "wheel": "先點擊或用 Tab 聚焦數字輸入框，指標留在框內，一般垂直滾輪向上增加、向下減少，依欄位自身步長並遵守上下限。例如整體偏置為 1 DN、顯示曝光為 0.1 EV、白平衡為 0.001。數值變更沿用既有驗證及提交；有「確定/套用」的對話框仍須確認。到達邊界不額外提交；空白、無有效數字或無固定步長時不執行固定步進。未聚焦欄位不套用此應用層修改；側欄捲動、畫布縮放及統計圖 Ctrl/Shift 滾輪各自保留。畫布滾輪速度不改變數字步長。",
    "groupTitle": "參數分組與順序",
    "group": "影像處理依序放置整體偏置、Quad CFA 同色重建、Demosaic 演算法、顯示曝光、黑白點、自動正規化及白平衡；重建項依 CFA 顯示。畫面呈現保留通道著色、像素數值、網格顏色、Demosaic 數值內容及缺失資料外觀。摺疊保留數值；分組不改變資料邊界，偏置、曝光、顯示黑白點與白平衡仍不進入原始統計或 RAW/Remosaic/RGB48 資料匯出。"
  },
  "ja": {
    "wheelTitle": "数値入力欄のホイール操作",
    "wheel": "クリックまたは Tab で数値欄にフォーカスし、ポインターを欄内に置きます。修飾キーなしの縦ホイールは上で増加、下で減少し、欄ごとの刻み幅と上下限に従います。例：全体オフセット 1 DN、表示露出 0.1 EV、ホワイトバランス 0.001。既存の検証・確定処理を使い、適用/OK があるダイアログは確認が必要です。上限・下限では再確定せず、空欄・無効値・固定の刻み幅がない欄は固定刻みで変更しません。非フォーカス欄はこの処理の対象外です。サイドバーのスクロール、画面ズーム、統計の Ctrl/Shift ホイール操作は独立します。画面用ホイール速度は数値の刻みを変えません。",
    "groupTitle": "パラメーターのグループと順序",
    "group": "画像処理は全体オフセット、Quad CFA 同色再構成、Demosaic アルゴリズム、表示露出、黒点/白点、自動正規化、ホワイトバランスの順です。再構成項目は CFA に応じて表示します。画面表示にはチャンネル着色、画素値、グリッド色、Demosaic 値、欠損表示を残します。折り畳んでも値を保持します。分類してもデータ境界は変わらず、オフセット・表示露出・黒点/白点・ホワイトバランスは元統計や RAW/Remosaic/RGB48 データ出力に入りません。"
  },
  "es": {
    "wheelTitle": "Rueda en campos numéricos",
    "wheel": "Enfoque el campo numérico con un clic o Tab y mantenga el puntero dentro. La rueda vertical sin modificadores aumenta hacia arriba y disminuye hacia abajo según el incremento y los límites del campo: 1 DN de desplazamiento, 0.1 EV de exposición o 0.001 de balance. Se aplican la validación y confirmación existentes; los diálogos con Aplicar/Aceptar aún requieren confirmación. En un límite no se vuelve a confirmar; los campos vacíos, inválidos o sin paso fijo no realizan pasos fijos. Los campos sin foco no reciben este cambio de la aplicación. Desplazamiento del panel, zoom del lienzo y Ctrl/Shift en gráficos son independientes. La velocidad de rueda del lienzo no cambia el paso numérico.",
    "groupTitle": "Grupos y orden de parámetros",
    "group": "Procesamiento de imagen contiene desplazamiento global, reconstrucción del mismo color Quad CFA, algoritmo Demosaic, exposición, puntos negro/blanco, normalización automática y balance, en ese orden; la reconstrucción depende del CFA. Presentación de imagen conserva color de canal, valores de píxel, color de cuadrícula, contenido Demosaic y apariencia de datos ausentes. Contraer conserva los valores. Agrupar no altera los límites: desplazamiento, exposición, puntos y balance no se aplican a estadísticas originales ni a exportación RAW/Remosaic/RGB48."
  },
  "fr": {
    "wheelTitle": "Molette dans les champs numériques",
    "wheel": "Cliquez ou utilisez Tab pour donner le focus au champ et gardez le pointeur dedans. La molette verticale sans modificateur augmente vers le haut et diminue vers le bas selon le pas et les limites du champ : 1 DN de décalage, 0.1 EV d’exposition, 0.001 de balance. La validation et la confirmation existantes sont conservées ; les dialogues Appliquer/OK doivent encore être confirmés. Une limite ne déclenche pas de nouvelle validation ; un champ vide, invalide ou sans pas fixe ne réalise pas de pas fixe. Un champ sans focus ne reçoit pas cette modification applicative. Défilement du panneau, zoom du canevas et Ctrl/Maj dans les graphiques restent distincts. La vitesse de molette du canevas ne change pas le pas numérique.",
    "groupTitle": "Groupes et ordre des paramètres",
    "group": "Traitement d’image contient décalage global, reconstruction Quad CFA de même couleur, algorithme Demosaic, exposition, points noir/blanc, normalisation automatique et balance, dans cet ordre ; les lignes de reconstruction dépendent du CFA. Présentation de l’image conserve couleur des canaux, valeurs de pixel, grille, contenu Demosaic et aspect des données manquantes. Replier conserve les valeurs. Le regroupement ne change pas les frontières : décalage, exposition, points et balance restent exclus des statistiques source et des exports RAW/Remosaic/RGB48."
  },
  "de": {
    "wheelTitle": "Mausrad in Zahlenfeldern",
    "wheel": "Fokussieren Sie das Zahlenfeld per Klick oder Tab und lassen Sie den Zeiger darin. Das vertikale Mausrad ohne Zusatztaste erhöht nach oben und verringert nach unten gemäß Schrittweite und Feldgrenzen: etwa 1 DN Versatz, 0.1 EV Belichtung oder 0.001 Weißabgleich. Bestehende Prüfung und Übernahme gelten weiter; Dialoge mit Anwenden/OK müssen weiterhin bestätigt werden. An Grenzen erfolgt keine erneute Übernahme; leere, ungültige Felder oder Felder ohne festen Schritt führen keine festen Schritte aus. Nicht fokussierte Felder erhalten diese Anwendungsänderung nicht. Seitenleisten-Scrollen, Bildzoom und Strg/Umschalt im Diagramm bleiben getrennt. Die Mausradgeschwindigkeit des Bildes verändert keine Zahlenschritte.",
    "groupTitle": "Parametergruppen und Reihenfolge",
    "group": "Bildverarbeitung enthält Gesamtversatz, Quad-CFA-Rekonstruktion gleicher Farbe, Demosaic-Algorithmus, Anzeigebelichtung, Schwarz-/Weißpunkte, automatische Normalisierung und Weißabgleich in dieser Reihenfolge; Rekonstruktionszeilen folgen dem CFA. Bilddarstellung behält Kanalfarbe, Pixelwerte, Rasterfarbe, Demosaic-Werte und Darstellung fehlender Daten. Einklappen behält Werte. Die Gruppierung ändert keine Datengrenzen: Versatz, Belichtung, Anzeigepunkte und Weißabgleich bleiben aus Quellstatistik und RAW/Remosaic/RGB48-Export ausgeschlossen."
  }
};

const PREVIEW_OFFSET_GUIDE: Readonly<Record<ResolvedLocale, { title: string; text: string }>> = {
  "zh-CN": {
    "title": "整体偏置与手动减黑",
    "text": "图像处理首项提供一个整体偏置 DN 输入框，无独立重置按钮。整数范围 -65535～65535，默认 0，回车或失焦提交；空值或无效输入恢复最后有效值，输入 0 清除。MONO、Bayer、Quad CFA 均可用。对解码后的每个有效源像素先计算 clamp(DN+offset,0,满量程)，再执行重建和 LOD；缺失不变。负值可扣除统一黑电平；显示黑点非零时仍会叠加扣除，EV、黑白点与已有 R/B 不自动改写。自动范围及新的白平衡估计使用偏置后的 CFA，但源饱和和偏置新增的触底/封顶样本不参与白平衡。原始 DN 检查、图像统计和 RAW/Remosaic/RGB48 数据导出始终不加偏置；Remosaic/重建 RGB 数值和当前画面、完整预览 PNG、图像剪贴板反映效果。会话内跨文件、关闭/打开、帧、模式和格式变化保留，重启归 0；位深变化不自动缩放偏置。"
  },
  "en": {
    "title": "Global offset and manual black subtraction",
    "text": "The first Image processing row contains one DN offset input, without a separate reset button. Integer range -65535 to 65535, default 0; Enter or leaving the field commits. Empty or invalid input restores the last valid value; enter 0 to clear. Available for MONO, Bayer and Quad CFA. Each valid decoded sample is clamped after adding the offset, before reconstruction and LOD; missing samples stay missing. Negative values subtract a common black level. A nonzero display black point subtracts again; EV, black/white points and applied R/B are not rewritten. Auto range and new white-balance estimates use shifted CFA, while source-clipped and newly clipped/dark samples are rejected for white balance. Original DN inspection, statistics and RAW/Remosaic/RGB48 data exports never include the offset. Remosaic/reconstructed RGB values and current/full PNG and image clipboard output include it. The value survives files, close/open, frames, modes and format changes for this session; restarting restores 0. Bit-depth changes do not rescale its DN units."
  },
  "zh-TW": {
    "title": "整體偏置與手動減黑",
    "text": "圖像處理首項提供單一整體偏置 DN 輸入框，沒有獨立重設按鈕。整數範圍 -65535～65535，預設 0，Enter 或離開欄位提交；空白或無效輸入恢復最後有效值，輸入 0 清除。適用 MONO、Bayer、Quad CFA。每個有效樣本解碼後先加偏置並限制於 0～滿量程，再進行重建及 LOD；缺失保持缺失。負值可扣除統一黑位準；顯示黑點非零仍會再次扣除，不自動改寫 EV、黑白點或已套用 R/B。自動範圍及新的白平衡估計使用偏置後 CFA，但原始飽和與偏置新增的過暗/封頂樣本不參與白平衡。原始 DN 檢查、統計及 RAW/Remosaic/RGB48 資料匯出均不加偏置；Remosaic/重建 RGB 數值、目前畫面/完整預覽 PNG 與影像剪貼簿包含效果。同一工作階段跨檔案、關閉/開啟、幀、模式與格式保留，重新啟動恢復 0；位元深度改變不自動縮放 DN 偏置。"
  },
  "ja": {
    "title": "全体オフセットと手動黒レベル減算",
    "text": "画像処理の先頭に DN 入力欄を一つ追加します。専用リセットボタンはありません。整数 -65535～65535、初期値 0。Enter またはフォーカス移動で確定し、空欄・無効入力は直前の有効値に戻します。0 入力で解除します。MONO、Bayer、Quad CFA に対応します。有効な元サンプルのデコード後、再構成と LOD の前に加算して 0～フルスケールに制限し、欠損は維持します。負値で共通黒レベルを減算します。表示黒点が非ゼロならさらに減算されますが、EV・黒点/白点・適用済み R/B は書き換えません。自動範囲と新たなホワイトバランス推定は補正後 CFA を使い、元の飽和と補正による暗部/上限クリップは推定から除外します。元 DN の確認、統計、RAW/Remosaic/RGB48 データ出力は不変です。Remosaic/再構成 RGB 値、現在画面/全体 PNG、画像クリップボードには反映します。ファイル、開閉、フレーム、モード、形式を変えてもセッション中は保持し、再起動で 0 に戻ります。ビット深度変更時も DN 単位を自動換算しません。"
  },
  "es": {
    "title": "Desplazamiento global y resta manual del nivel negro",
    "text": "La primera fila de Procesamiento contiene un único campo DN, sin botón de reinicio. Enteros de -65535 a 65535, por defecto 0; Intro o salir del campo confirma. Una entrada vacía o inválida recupera el último valor válido; 0 lo anula. Disponible para MONO, Bayer y Quad CFA. Suma a cada muestra válida después de decodificar, limita entre 0 y el máximo y después reconstruye y calcula LOD; los datos ausentes siguen ausentes. Un valor negativo resta un nivel negro común; un punto negro de visualización no nulo vuelve a restar. No cambia EV, puntos negro/blanco ni R/B aplicados. Rango automático y nuevas estimaciones de balance usan CFA desplazado; las muestras saturadas de origen o recortadas/oscuras por el desplazamiento quedan fuera del balance. DN original, estadísticas y exportación RAW/Remosaic/RGB48 no incluyen el efecto; valores Remosaic/RGB reconstruidos, PNG y portapapeles de imagen sí. Persiste entre archivos, aperturas/cierres, fotogramas, modos y formatos durante esta sesión; reiniciar restaura 0. Cambiar la profundidad no reescala las unidades DN."
  },
  "fr": {
    "title": "Décalage global et soustraction manuelle du niveau noir",
    "text": "La première ligne du traitement contient un seul champ DN, sans bouton de remise à zéro. Entiers de -65535 à 65535, valeur initiale 0 ; Entrée ou quitter le champ valide. Une saisie vide ou invalide rétablit la dernière valeur valide ; saisir 0 annule. Disponible pour MONO, Bayer et Quad CFA. Chaque échantillon valide décodé reçoit le décalage, est limité entre 0 et le maximum, puis participe à la reconstruction et au LOD ; les données manquantes le restent. Une valeur négative soustrait un niveau noir commun ; un point noir d’affichage non nul soustrait encore. EV, points noir/blanc et R/B appliqués restent inchangés. La plage automatique et les nouvelles estimations de balance utilisent le CFA décalé, en excluant de la balance la saturation source et les échantillons devenus trop sombres ou écrêtés. DN d’origine, statistiques et exports RAW/Remosaic/RGB48 n’incluent jamais l’effet ; valeurs Remosaic/RGB reconstruites, PNG et presse-papiers d’image l’incluent. La valeur persiste entre fichiers, ouvertures/fermetures, images, modes et formats de cette session ; un redémarrage rétablit 0. Changer la profondeur ne convertit pas automatiquement les unités DN."
  },
  "de": {
    "title": "Gesamtversatz und manuelle Schwarzpegelsubtraktion",
    "text": "Die erste Zeile der Bildverarbeitung enthält genau ein DN-Feld ohne eigene Reset-Schaltfläche. Ganzzahlen von -65535 bis 65535, Startwert 0; Enter oder Verlassen übernimmt. Leere oder ungültige Eingaben stellen den letzten gültigen Wert wieder her; Eingabe 0 hebt den Versatz auf. Für MONO, Bayer und Quad CFA verfügbar. Gültige dekodierte Samples werden vor Rekonstruktion und LOD versetzt und auf 0 bis Vollbereich begrenzt; fehlende Samples bleiben fehlend. Negative Werte ziehen einen gemeinsamen Schwarzpegel ab; ein von null verschiedener Anzeigeschwarzpunkt zieht erneut ab. EV, Schwarz-/Weißpunkte und angewendete R/B werden nicht umgeschrieben. Automatischer Bereich und neue Weißabgleichschätzungen verwenden versetzte CFA-Werte; ursprüngliche Sättigung sowie neu zu dunkle oder abgeschnittene Samples werden vom Weißabgleich ausgeschlossen. Original-DN, Statistik und RAW/Remosaic/RGB48-Datenexport bleiben unverändert; Remosaic/rekonstruierte RGB-Werte, PNG und Bildzwischenablage enthalten den Effekt. Der Wert bleibt bei Datei-, Öffnen/Schließen-, Frame-, Modus- und Formatwechsel in dieser Sitzung erhalten; Neustart setzt 0. Bittiefenwechsel skalieren die DN-Einheit nicht automatisch."
  }
};

const WHITE_BALANCE_GUIDE: Readonly<Record<ResolvedLocale, readonly { id: string; title: string; text: string }[]>> = {
  "zh-CN": [
    {
      "id": "controls",
      "title": "显示增益与会话保持",
      "text": "图像处理组在显示自动归一化下方提供白平衡 R/B，G 固定为 1。范围 0.01～16，显示三位小数，回车或失焦提交；空值或无效输入恢复最后有效值。仅 Demosaic 和 R/G/B 重建视图应用，RAW 强度、CFA 点阵、Remosaic 和 MONO 不应用。已应用增益跨文件、关闭/打开图像、帧、模式、位深和其他格式变化持续保留；只有白平衡自身重置或重启恢复为 1。曝光与黑白点重置不清除白平衡。"
    },
    {
      "id": "sampling",
      "title": "中性取样与单次估计",
      "text": "点选取样后左键单击中性灰或白色区域，读取附近 32×32 个 L0 源像素，边缘约束在图像内；拖动不提交，Esc、右键或再次点击取样按钮取消，不改变 ROI。单次自动估计优先使用当前 ROI，否则使用当前整帧。估计按 CFA/Phase 识别通道，以当前显示黑点为零点，按有效样本数合并 Gr/Gb，并用 G 均值与 R、B 均值之比求增益。完整 CFA 小块均匀抽样，最多 1,048,576 个源像素，剔除缺失、近黑和近满量程块。灰世界假设在明显单色场景可能偏差；样本不足或增益越界时保留原增益。"
    },
    {
      "id": "boundaries",
      "title": "显示、数据与任务边界",
      "text": "增益在预览转为 8-bit 之前应用，当前画面、完整预览 PNG 和图像剪贴板包含效果；不改变高倍率 DN、图像统计、RAW/Remosaic/RGB48 数据导出或重建算法。取样读取经过整体偏置、未叠加白平衡和曝光的 CFA 数据。整体偏置、文件、帧、ROI、显示黑点或格式变化以及手动输入会废弃尚未完成的旧估计，防止覆盖新状态；取消任务不会清除已应用增益。 显示瓦片保留 16 位 DN，黑白点、白平衡与 EV 在最后一次 8-bit 输出前共同计算。G=1 是通道比例参考；所有彩色重建视图统一除以 max(R,1,B)，为增益留出亮度空间，画面可能变暗，但不会改写 R/B 或 EV。此比例只由增益决定，不分析画面内容；需要时用 EV 调整亮度。已在源 RAW 中饱和的数据无法恢复。"
    }
  ],
  "en": [
    {
      "id": "controls",
      "title": "Display gains and session lifetime",
      "text": "Image processing provides R/B white balance below display auto normalization; G is fixed at 1. The range is 0.01–16 with three decimal places; Enter or leaving the field commits, while empty or invalid input restores the last valid gain. Applies only to Demosaic and reconstructed R/G/B views, not RAW intensity, CFA, Remosaic or MONO. Applied gains survive files, image close/open, frames, modes, bit depth and other format changes. Only the dedicated white-balance reset or restarting restores 1; exposure and black/white-point reset preserves white balance."
    },
    {
      "id": "sampling",
      "title": "Neutral picking and one-shot estimation",
      "text": "Pick neutral reads a 32×32 L0 source-pixel patch around a left-clicked neutral gray/white area, kept inside image boundaries. Dragging does not submit; Esc, right-click or the picker button cancels without changing the ROI. Estimate once uses the current ROI, otherwise the current whole frame. It recognizes CFA/Phase channels, subtracts the display black point, merges Gr/Gb by valid sample counts and derives R/B gains from G-to-channel mean ratios. Complete CFA blocks are sampled evenly, up to 1,048,576 source pixels; missing, near-black and near-full-scale blocks are rejected. The gray-world assumption can be biased by dominant colors. Insufficient samples or out-of-range gains preserve existing values."
    },
    {
      "id": "boundaries",
      "title": "Display, data and pending operations",
      "text": "Gains apply before preview 8-bit quantization and appear in current-view/full-preview PNG and image clipboard output. High-zoom DN, statistics, RAW/Remosaic/RGB48 data export and reconstruction algorithms stay unchanged. Sampling reads CFA data after the global offset, without display white balance or exposure. Global offset, file, frame, ROI, display black point or format changes and manual edits invalidate unfinished estimates so late results cannot overwrite newer state; cancelling does not clear applied gains. Display tiles retain 16-bit DN; black/white points, white balance and EV are combined before the final 8-bit output. G=1 is the channel-ratio reference. All reconstructed color views divide by max(R,1,B) for common gain headroom, so the image may darken without changing stored R/B or EV. This scale depends only on gains, not scene content; use EV to adjust brightness. Saturation already present in the source RAW cannot be recovered."
    }
  ],
  "zh-TW": [
    {
      "id": "controls",
      "title": "顯示增益與工作階段保持",
      "text": "影像處理組在顯示自動正規化下方提供白平衡 R/B，G 固定為 1。範圍 0.01～16，顯示三位小數，Enter 或失去焦點後提交；空值或無效輸入恢復最後有效值。僅 Demosaic 與 R/G/B 重建檢視套用，RAW 強度、CFA 點陣、Remosaic 與 MONO 不套用。已套用增益跨檔案、關閉/開啟影像、幀、模式、位深與其他格式變更持續保留；只有白平衡自身重設或重新啟動才恢復為 1。曝光與黑白點重設不清除白平衡。"
    },
    {
      "id": "sampling",
      "title": "中性取樣與單次估計",
      "text": "點選取樣後以左鍵點選中性灰或白色區域，讀取附近 32×32 個 L0 來源像素，邊緣限制於影像內；拖曳不提交，Esc、右鍵或再次點選取樣按鈕可取消，不改變 ROI。單次自動估計優先使用目前 ROI，否則使用目前整幀。依 CFA/Phase 辨識通道，以顯示黑點為零點，按有效樣本數合併 Gr/Gb，再以 G 均值與 R、B 均值之比求增益。完整 CFA 區塊均勻取樣，最多 1,048,576 個來源像素，剔除缺失、近黑與接近滿量程區塊。灰世界假設在明顯單色場景可能偏差；樣本不足或增益越界時保留原增益。"
    },
    {
      "id": "boundaries",
      "title": "顯示、資料與待完成工作",
      "text": "增益在預覽轉為 8-bit 之前套用，目前畫面、完整預覽 PNG 與影像剪貼簿包含效果；不改變高倍率 DN、影像統計、RAW/Remosaic/RGB48 資料匯出或重建演算法。取樣讀取經整體偏置、未疊加白平衡及曝光的 CFA 資料。整體偏置、檔案、幀、ROI、顯示黑點或格式變更以及手動輸入會捨棄未完成的舊估計，避免覆蓋新狀態；取消工作不會清除已套用增益。 顯示瓦片保留 16 位 DN，黑白點、白平衡與 EV 於最後一次 8-bit 輸出前共同計算。G=1 是通道比例參考；所有彩色重建檢視統一除以 max(R,1,B)，為增益保留亮度空間，畫面可能變暗，但不改寫 R/B 或 EV。比例僅由增益決定，不分析畫面內容；需要時用 EV 調整亮度。來源 RAW 已飽和的資料無法恢復。"
    }
  ],
  "ja": [
    {
      "id": "controls",
      "title": "表示ゲインとセッション保持",
      "text": "画像処理の自動正規化の下に R/B ホワイトバランスがあり、G は 1 固定です。範囲 0.01～16、表示は小数点以下三桁。Enter またはフォーカス移動で確定し、空欄や無効値は直前の有効値に戻ります。Demosaic と再構成 R/G/B 表示だけに適用し、RAW 強度・CFA・Remosaic・MONO は対象外です。ゲインはファイル、画像の開閉、フレーム、モード、ビット深度などの形式変更後も保持します。専用リセットまたは再起動だけが 1 に戻し、露出・黒点/白点リセットでは消えません。"
    },
    {
      "id": "sampling",
      "title": "中性領域の指定と単発推定",
      "text": "中性色指定後に灰色・白色の中性領域を左クリックすると周囲 32×32 の L0 元画素を読み、端では画像内に収めます。ドラッグでは確定せず、Esc・右クリック・指定ボタンの再クリックで ROI を変えずに取消できます。単発推定は現在の ROI、なければ全フレームを使用します。CFA/Phase から色を識別し、表示黒点を差し引き、Gr/Gb を有効画素数で重み付けして統合し、G と各 R/B の平均比から求めます。完全な CFA ブロックを均等に最大 1,048,576 元画素まで抽出し、欠損・黒付近・フルスケール付近を除外します。単色が支配的な場面では灰色世界仮説が偏る場合があり、サンプル不足や範囲外の推定は既存ゲインを保ちます。"
    },
    {
      "id": "boundaries",
      "title": "表示・データ・未完了処理",
      "text": "ゲインはプレビューの 8-bit 量子化前に適用され、現在画面・全体プレビュー PNG と画像クリップボードに反映します。高倍率 DN、統計、RAW/Remosaic/RGB48 出力、再構成処理は変更しません。サンプリングは全体オフセット適用後、表示ホワイトバランスや露出を加える前の CFA データを読みます。全体オフセット、ファイル、フレーム、ROI、表示黒点、形式変更や手入力は未完了の推定を無効化し、遅延結果による上書きを防ぎます。取消しても適用済みゲインは消えません。 表示タイルは 16-bit DN を保持し、黒点・白点、ホワイトバランス、EV を最後の 8-bit 出力前にまとめて計算します。G=1 はチャンネル比の基準です。再構成したカラー表示では共通に max(R,1,B) で割り、ゲイン分の明るさの余裕を確保します。暗くなる場合がありますが R/B と EV は書き換えません。この倍率はゲインだけで決まり、画像内容を解析しません。明るさは EV で調整できます。元 RAW で飽和した信号は復元できません。"
    }
  ],
  "es": [
    {
      "id": "controls",
      "title": "Ganancias y duración de la sesión",
      "text": "Procesamiento de imagen ofrece R/B bajo la normalización automática, con G fijo en 1. Rango 0.01–16 y tres decimales; Enter o salir del campo confirma, y una entrada vacía o inválida restaura el último valor válido. Solo se aplica en Demosaic y R/G/B reconstruidos, no en intensidad RAW, CFA, Remosaic ni MONO. Persiste entre archivos, cierre/apertura de imágenes, fotogramas, modos, profundidad y otros formatos. Solo su propio reinicio o reiniciar el programa devuelve 1; restablecer exposición y puntos negro/blanco conserva el balance."
    },
    {
      "id": "sampling",
      "title": "Muestra neutra y estimación única",
      "text": "Tras Tomar muestra, un clic izquierdo en una zona gris/blanca neutra lee 32×32 píxeles fuente L0 dentro de la imagen. Arrastrar no confirma; Esc, clic derecho o el mismo botón cancela sin cambiar el ROI. Estimar una vez usa el ROI actual o todo el fotograma. Identifica canales CFA/Phase, resta el punto negro, combina Gr/Gb según muestras válidas y calcula R/B con la razón de medias de G y cada canal. Muestrea uniformemente bloques CFA completos hasta 1,048,576 píxeles; excluye bloques incompletos, muy oscuros o próximos al máximo. Un color dominante puede sesgar la hipótesis del mundo gris; si faltan muestras o la ganancia sale del rango, conserva los valores anteriores."
    },
    {
      "id": "boundaries",
      "title": "Visualización, datos y operaciones pendientes",
      "text": "Las ganancias se aplican antes de cuantizar la vista a 8 bits e intervienen en PNG de vista actual/completa y portapapeles de imagen. DN ampliado, estadísticas, exportación RAW/Remosaic/RGB48 y algoritmos no cambian. Lee CFA tras el desplazamiento global, sin balance ni exposición de visualización. Cambiar el desplazamiento global, archivo, fotograma, ROI, punto negro o formato, o editar manualmente, invalida estimaciones pendientes para evitar sobrescrituras tardías; cancelar no borra ganancias aplicadas. Los tiles conservan DN de 16 bits; puntos negro/blanco, balance y EV se combinan antes de la salida final de 8 bits. G=1 es la referencia de proporción. Todas las vistas de color reconstruido dividen por max(R,1,B) para dejar margen común a las ganancias; la imagen puede oscurecerse sin cambiar R/B ni EV guardados. La escala depende solo de las ganancias, no de la escena; ajuste el brillo con EV. No se recupera la saturación ya presente en el RAW."
    }
  ],
  "fr": [
    {
      "id": "controls",
      "title": "Gains et durée de la session",
      "text": "Traitement d’image propose R/B sous la normalisation automatique, avec G fixé à 1. Plage 0.01–16, trois décimales ; Entrée ou quitter le champ valide, une entrée vide ou invalide rétablit la dernière valeur valide. S’applique seulement à Demosaic et R/G/B reconstruits, pas à l’intensité RAW, CFA, Remosaic ou MONO. Les gains persistent entre fichiers, fermeture/ouverture d’images, images, modes, profondeur et formats. Seule la réinitialisation dédiée ou un redémarrage rétablit 1 ; réinitialiser l’exposition et les points noir/blanc conserve la balance."
    },
    {
      "id": "sampling",
      "title": "Échantillon neutre et estimation ponctuelle",
      "text": "Après Échantillonner, cliquez à gauche sur une zone grise/blanche neutre : 32×32 pixels source L0 sont lus à l’intérieur de l’image. Glisser ne valide pas ; Échap, clic droit ou le même bouton annule sans changer le ROI. Estimer une fois utilise le ROI courant, sinon l’image entière. Identifie les canaux CFA/Phase, soustrait le point noir, combine Gr/Gb selon leurs effectifs valides et calcule R/B par les rapports des moyennes de G et de chaque canal. Échantillonne uniformément des blocs CFA complets, jusqu’à 1,048,576 pixels ; rejette les blocs manquants, trop sombres ou proches du maximum. Une couleur dominante peut biaiser l’hypothèse du monde gris ; un échantillon insuffisant ou un gain hors plage conserve les valeurs antérieures."
    },
    {
      "id": "boundaries",
      "title": "Affichage, données et opérations en cours",
      "text": "Les gains précèdent la quantification 8 bits de l’aperçu et apparaissent dans les PNG de la vue actuelle/complète et le presse-papiers d’image. DN à fort zoom, statistiques, export RAW/Remosaic/RGB48 et algorithmes restent inchangés. Lit le CFA après décalage global, sans balance ni exposition d’affichage. Changer le décalage global, le fichier, l’image, le ROI, le point noir ou le format, ou saisir manuellement, invalide les estimations en cours pour empêcher un résultat tardif de remplacer l’état récent ; annuler n’efface pas les gains appliqués. Les tuiles conservent les DN sur 16 bits ; points noir/blanc, balance et EV sont combinés avant la sortie finale sur 8 bits. G=1 est la référence des rapports entre canaux. Toutes les vues couleur reconstruites divisent par max(R,1,B) pour ménager une marge commune aux gains ; l’image peut s’assombrir sans modifier R/B ni EV mémorisés. Le facteur dépend seulement des gains, pas du contenu ; EV ajuste la luminosité. La saturation déjà présente dans le RAW ne peut être récupérée."
    }
  ],
  "de": [
    {
      "id": "controls",
      "title": "Anzeigeverstärkung und Sitzung",
      "text": "Bildverarbeitung bietet R/B unter der automatischen Normalisierung; G bleibt 1. Bereich 0.01–16 mit drei Nachkommastellen. Enter oder Verlassen des Felds übernimmt, leere oder ungültige Eingaben stellen den letzten gültigen Wert wieder her. Wirkt nur in Demosaic und rekonstruierten R/G/B-Ansichten, nicht in RAW-Intensität, CFA, Remosaic oder MONO. Die Werte bleiben über Dateien, Bildschließen/-öffnen, Frames, Modi, Bittiefe und Formatwechsel erhalten. Nur der eigene Reset oder Neustart setzt auf 1; Belichtungs- und Schwarz-/Weißpunkt-Reset behält den Weißabgleich."
    },
    {
      "id": "sampling",
      "title": "Neutrale Messfläche und einmalige Schätzung",
      "text": "Nach Graupunkt liest ein Linksklick auf eine neutrale graue/weiße Fläche 32×32 L0-Quellpixel innerhalb des Bildes. Ziehen übernimmt nicht; Esc, Rechtsklick oder dieselbe Schaltfläche bricht ohne ROI-Änderung ab. Einmal schätzen verwendet den aktuellen ROI, sonst das ganze Bild. CFA/Phase bestimmt die Kanäle; der Schwarzpunkt wird abgezogen, Gr/Gb werden nach gültigen Anzahlen zusammengeführt und R/B aus den Mittelwertverhältnissen zu G berechnet. Vollständige CFA-Blöcke werden gleichmäßig bis zu 1,048,576 Quellpixeln ausgewählt; fehlende, sehr dunkle oder nahezu übersteuerte Blöcke entfallen. Dominante Farben können die Grauweltannahme verfälschen; zu wenige Werte oder Verstärkung außerhalb des Bereichs behalten alte Werte."
    },
    {
      "id": "boundaries",
      "title": "Anzeige, Daten und ausstehende Vorgänge",
      "text": "Die Verstärkung wirkt vor der 8-Bit-Vorschauquantisierung und erscheint in PNG der aktuellen/gesamten Vorschau sowie der Bildzwischenablage. DN bei hohem Zoom, Statistik, RAW/Remosaic/RGB48-Export und Rekonstruktion bleiben unverändert. Gemessen werden CFA-Werte nach dem Gesamtversatz, ohne Anzeige-Weißabgleich oder Belichtung. Versatz-, Datei-, Frame-, ROI-, Schwarzpunkt- oder Formatwechsel sowie manuelle Eingaben verwerfen ausstehende Schätzungen, damit späte Antworten keinen neueren Zustand überschreiben; Abbruch löscht keine angewendeten Werte. Anzeigekacheln behalten 16-Bit-DN; Schwarz-/Weißpunkte, Weißabgleich und EV werden vor der abschließenden 8-Bit-Ausgabe gemeinsam berechnet. G=1 ist die Referenz für die Kanalverhältnisse. Alle rekonstruierten Farbansichten teilen durch max(R,1,B), um gemeinsame Helligkeitsreserve für die Verstärkung zu schaffen. Das Bild kann dunkler werden, gespeicherte R/B und EV bleiben gleich. Der Faktor hängt nur von den Verstärkungen ab, nicht vom Bildinhalt; EV regelt die Helligkeit. Bereits im RAW gesättigte Daten lassen sich nicht wiederherstellen."
    }
  ]
};

const MANUAL_UPDATE_NOTES: Readonly<Record<ResolvedLocale, string>> = {
  "zh-CN": "当前版本在关于页左下提供“检查更新”。只有点击才后台读取 GitHub Latest 的重定向响应头，不使用 GitHub API 或解析发布 HTML；启动、打开 RAW 和打开关于都不自动检查。关闭关于后检查继续，重新打开保留检查中或最终结果，仅在当前进程有效。网络超时会结束检查，不阻塞图像操作；发现适配发布包后由用户点击、交给默认浏览器下载。",
  "en": "eRAW provides Check for updates at the bottom left of About. Only a click starts a background check of GitHub Latest redirect headers; it uses neither the GitHub API nor release HTML parsing. Startup, RAW opening and About opening do not check automatically. Closing About leaves the request running, and reopening retains its pending or completed state for this process only. Network deadlines end stalled checks without blocking image work. A confirmed compatible package opens in the default browser only when clicked.",
  "zh-TW": "目前版本在關於頁左下提供「檢查更新」。只有點擊才於背景讀取 GitHub Latest 的重新導向標頭，不使用 GitHub API 或解析發佈 HTML；啟動、開啟 RAW 及關於頁均不自動檢查。關閉關於後檢查繼續，重新開啟保留進行中或最終結果，僅在目前行程有效。網路逾時會結束檢查，不阻塞影像操作；確認相容發佈套件後由使用者點擊，交給預設瀏覽器下載。",
  "ja": "eRAW は「バージョン情報」の左下に更新確認ボタンを備えます。クリック時だけ GitHub Latest のリダイレクトヘッダーをバックグラウンドで確認し、GitHub API やリリース HTML 解析は使いません。起動、RAW や画面を開く操作では自動確認しません。画面を閉じても確認は続き、開き直すと実行中または完了した状態を保持します。状態は現在のプロセスだけに保存します。ネットワークのタイムアウトでも画像操作を妨げません。対応パッケージはユーザーがクリックしたときに既定ブラウザーでダウンロードします。",
  "es": "eRAW ofrece Buscar actualizaciones en la esquina inferior izquierda de Acerca de. Solo al pulsar consulta en segundo plano las cabeceras de redirección de GitHub Latest, sin API de GitHub ni análisis de HTML. No consulta al iniciar, abrir RAW o abrir Acerca de. Cerrar el cuadro no detiene la consulta; al reabrir conserva el estado pendiente o final solo durante este proceso. Los tiempos límite evitan bloquear el trabajo con imágenes. El paquete compatible confirmado se abre en el navegador predeterminado cuando el usuario pulsa su enlace.",
  "fr": "eRAW propose la recherche de mise à jour en bas à gauche de la fenêtre À propos. Seul un clic interroge en arrière-plan les en-têtes de redirection GitHub Latest, sans API GitHub ni analyse HTML. Aucun contrôle automatique au démarrage, à l’ouverture d’un RAW ou d’À propos. Fermer la fenêtre laisse la requête continuer ; sa réouverture conserve l’état en cours ou terminé uniquement pour ce processus. Les délais réseau évitent de bloquer le travail sur les images. Le paquet compatible confirmé est ouvert dans le navigateur par défaut après un clic de l’utilisateur.",
  "de": "eRAW bietet unten links im Infofenster eine Updateprüfung. Nur ein Klick prüft im Hintergrund die Weiterleitungsheader von GitHub Latest, ohne GitHub-API oder HTML-Auswertung. Start, RAW-Öffnen und Öffnen des Infofensters prüfen nicht automatisch. Das Schließen unterbricht die Anfrage nicht; beim erneuten Öffnen bleibt ihr laufender oder abgeschlossener Zustand nur für diesen Prozess erhalten. Netzwerkzeitlimits verhindern eine Blockierung der Bildarbeit. Ein bestätigtes passendes Paket öffnet sich erst nach einem Klick im Standardbrowser."
};

const ZH_CN_UI: HelpUiText = {
  manualTitle: "使用手册",
  subtitle: "技术参考 · 简体中文",
  navigationLabel: "使用手册目录",
  home: "手册首页",
  previous: "上一篇",
  next: "下一篇",
  first: "已经是第一篇",
  last: "已经是最后一篇",
  article: "第 {current} / {total} 篇",
};

const LINUX_FONT_NOTES: Readonly<Record<ResolvedLocale, string>> = {
  "zh-CN": "Linux 的界面、文件名与帮助公式使用系统字体。精简系统或 AppImage 缺字时，安装 fonts-dejavu-core、fonts-noto-cjk、fonts-texgyre-math；eRAW 不附带字体文件。帮助首次打开显示加载提示，启动错误显示错误信息；应等目录和当前正文可见后再操作。",
  en: "Linux uses system fonts for the UI, filenames and manual formulae. If glyphs are missing on a minimal system or with AppImage, install fonts-dejavu-core, fonts-noto-cjk and fonts-texgyre-math; eRAW bundles no fonts. Help shows a loading message during startup and reports startup errors. Wait for the navigation and current article to appear.",
  "zh-TW": "Linux 的介面、檔名與說明公式使用系統字型。精簡系統或 AppImage 缺字時，安裝 fonts-dejavu-core、fonts-noto-cjk、fonts-texgyre-math；eRAW 不附帶字型檔案。說明首次開啟顯示載入提示，啟動錯誤顯示錯誤訊息；請等目錄與目前正文可見後再操作。",
  ja: "Linux の UI、ファイル名、マニュアルの数式にはシステムフォントを使用します。最小構成の環境や AppImage で文字が欠ける場合は fonts-dejavu-core、fonts-noto-cjk、fonts-texgyre-math をインストールしてください。eRAW はフォントを同梱しません。ヘルプは起動中の読み込み状況と起動エラーを表示します。目次と本文が表示されるまでお待ちください。",
  es: "Linux usa fuentes del sistema para la interfaz, los nombres de archivo y las fórmulas del manual. Si faltan caracteres en un sistema mínimo o con AppImage, instale fonts-dejavu-core, fonts-noto-cjk y fonts-texgyre-math; eRAW no incluye fuentes. La ayuda muestra un aviso de carga y los errores de inicio. Espere a que aparezcan el índice y el artículo actual.",
  fr: "Linux utilise les polices système pour l’interface, les noms de fichiers et les formules du manuel. Si des caractères manquent sur un système minimal ou avec AppImage, installez fonts-dejavu-core, fonts-noto-cjk et fonts-texgyre-math ; eRAW n’intègre aucune police. L’aide affiche un message de chargement et les erreurs de démarrage. Attendez l’affichage du sommaire et de l’article.",
  de: "Linux verwendet Systemschriften für Oberfläche, Dateinamen und Handbuchformeln. Bei fehlenden Zeichen auf Minimalsystemen oder mit AppImage installieren Sie fonts-dejavu-core, fonts-noto-cjk und fonts-texgyre-math; eRAW liefert keine Schriftdateien mit. Die Hilfe zeigt eine Lademeldung und Startfehler an. Warten Sie, bis Inhaltsverzeichnis und aktueller Artikel sichtbar sind.",
};

const THEME_UI_NOTES: Readonly<Record<ResolvedLocale, string>> = {
  "zh-CN": "十二套主题统一控制画布工具、帧选择、滚动条、导出提示和图表辅助控件的底色、文字、边框及交互状态；扁平主题使用平整的选中态，高对比主题强调边界。主窗口、独立统计和帮助手册同步主题；平台支持时也同步原生窗口明暗，系统托管的对话框保留平台外观。主题不改变 DN、统计、图像内容、R/G/B 通道语义色或用户自选网格与缺失颜色。",
  en: "The twelve themes cover canvas controls, frame selection, scrollbars, export messages and chart controls, including surfaces, text, borders and interaction states. Flat themes use flat selection fills; high contrast emphasizes boundaries. The main, statistics and manual windows stay synchronized, with native light/dark hints where supported; system dialogs retain platform styling. Themes do not alter DN, statistics, image content, R/G/B meanings or custom grid/missing-data colors.",
  "zh-TW": "十二套主題統一控制畫布工具、影格選擇、捲動條、匯出提示與圖表輔助控制項的底色、文字、邊框和互動狀態；扁平主題使用平整選取色，高對比主題強調邊界。主視窗、獨立統計與說明手冊同步主題；平台支援時也同步原生視窗明暗，系統對話框保留平台外觀。主題不改變 DN、統計、影像內容、R/G/B 語意或自訂網格與缺失顏色。",
  ja: "12 種類のテーマはキャンバス操作、フレーム選択、スクロールバー、出力メッセージ、グラフ操作部の背景・文字・枠・状態を統一します。フラットでは選択色を平坦にし、高コントラストでは境界を強調します。メイン・独立統計・マニュアルは同期し、対応環境ではネイティブウィンドウの明暗も同期します。システムダイアログは OS の外観に従います。DN、統計、画像内容、R/G/B の意味、指定したグリッドや欠損色は変えません。",
  es: "Los doce temas incluyen controles del lienzo, fotogramas, barras de desplazamiento, mensajes de exportación y controles de gráficos, con superficies, texto, bordes y estados coherentes. Los temas planos usan rellenos planos; el alto contraste destaca los bordes. Las ventanas principal, estadística y del manual se sincronizan, con indicaciones nativas claras/oscuras cuando se admiten; los diálogos del sistema conservan su estilo. No se alteran DN, estadísticas, imagen, significado R/G/B ni colores personalizados de cuadrícula o datos faltantes.",
  fr: "Les douze thèmes harmonisent les commandes du canevas, les images, les barres de défilement, les messages d’export et les commandes des graphiques : fond, texte, bordures et états. Les thèmes plats emploient des aplats ; le contraste élevé renforce les limites. Les fenêtres principale, statistiques et manuel restent synchronisées, avec une indication native claire/sombre si disponible ; les dialogues système gardent leur apparence. DN, statistiques, contenu de l’image, sens R/G/B et couleurs personnalisées de grille ou de données manquantes restent inchangés.",
  de: "Die zwölf Themen umfassen Canvas-Steuerung, Frame-Auswahl, Bildlaufleisten, Exportmeldungen und Diagrammsteuerung mit einheitlichen Flächen, Texten, Rändern und Zuständen. Flache Themen nutzen flache Auswahlflächen, hoher Kontrast betont Grenzen. Haupt-, Statistik- und Handbuchfenster bleiben synchron; native Hell-/Dunkelhinweise werden unterstützt, soweit die Plattform dies erlaubt. Systemdialoge behalten ihren Plattformstil. DN, Statistik, Bildinhalt, R/G/B-Bedeutung und eigene Raster-/Fehlfarben bleiben unverändert.",
};

const RETRO_THEME_NOTES: Readonly<Record<ResolvedLocale, string>> = {
  "zh-CN": "新增 Windows Vista Aero 明亮、暗黑与 Windows XP Luna。Aero 使用玻璃高光和渐变控件，Luna 使用蓝色工具栏、米灰面板和立体按钮；XP 指默认蓝色 Luna。Vista 暗黑是 eRAW 对 Aero 的深色适配。三套主题保留三档字号，可引用已安装的系统字体；原生标题栏与系统对话框仍遵循当前平台，不改变系统主题。",
  "en": "Windows Vista Aero Light/Dark and Windows XP Luna add glass highlights, gradient controls and the default blue Luna toolbar with warm gray panels and raised buttons. Aero Dark is eRAW’s dark adaptation. All three retain the three text sizes and may use installed system fonts. Native captions and system dialogs follow the current platform; the system theme is unchanged.",
  "zh-TW": "新增 Windows Vista Aero 明亮、暗黑與 Windows XP Luna。Aero 採用玻璃高光和漸層控制項，Luna 採用藍色工具列、米灰面板與立體按鈕；XP 指預設藍色 Luna。Vista 暗黑是 eRAW 對 Aero 的深色適配。三套主題保留三檔字級，可引用已安裝的系統字型；原生標題列與系統對話框仍依目前平台呈現，不改變系統主題。",
  "ja": "Windows Vista Aero ライト／ダークと Windows XP Luna を追加しました。Aero はガラスの光沢とグラデーション、Luna は既定の青いツールバー、暖かい灰色のパネル、立体的なボタンを使います。Aero ダークは eRAW 独自の暗色対応です。3 段階の文字サイズとインストール済みシステムフォントに対応します。ネイティブのタイトルバーとシステムダイアログは現在の OS に従い、システムテーマは変更しません。",
  "es": "Windows Vista Aero claro/oscuro y Windows XP Luna añaden reflejos de cristal y degradados, o la barra azul predeterminada de Luna con paneles gris cálido y botones en relieve. Aero oscuro es una adaptación de eRAW. Conservan los tres tamaños de texto y pueden usar fuentes del sistema instaladas. Los títulos nativos y diálogos siguen la plataforma actual; el tema del sistema no cambia.",
  "fr": "Windows Vista Aero clair/sombre et Windows XP Luna ajoutent des reflets de verre et des dégradés, ou la barre bleue Luna par défaut avec des panneaux gris chaud et des boutons en relief. Aero sombre est une adaptation eRAW. Les trois tailles de texte et les polices système installées restent disponibles. Les titres natifs et dialogues suivent la plateforme actuelle ; le thème système reste inchangé.",
  "de": "Windows Vista Aero Hell/Dunkel und Windows XP Luna ergänzen Glasreflexe und Verläufe beziehungsweise die blaue Luna-Werkzeugleiste mit warmgrauen Flächen und plastischen Tasten. Aero Dunkel ist eine eRAW-Anpassung. Alle drei Schriftgrößen und installierte Systemschriften bleiben nutzbar. Native Titelleisten und Systemdialoge folgen der aktuellen Plattform; das Systemdesign bleibt unverändert."
};

export function getHelpCatalog(locale: ResolvedLocale): HelpCatalog {
  const withCli = (catalog: HelpCatalog): HelpCatalog => {
    const sections = [...catalog.sections];
    const index = sections.findIndex((section) => section.id === "workflow") + 1;
    sections.splice(index, 0, createCliHelpSection(locale));
    return { ...catalog, sections: sections.map((section) => {
      const note = ["remosaic", "export", "cli"].includes(section.id) ? REORDER_BOUNDARY_NOTES[locale]
        : section.id === "inspection" ? ORIGINAL_DN_NOTES[locale]
        : section.id === "charts" ? CHART_SAMPLING_NOTES[locale]
        : section.id === "rendering" ? CAPTURE_LIFECYCLE_NOTES[locale] : "";
      const paragraphs = [note, IMPLEMENTATION_DETAILS[locale][section.id],
        section.id === "workflow" ? MANUAL_UPDATE_NOTES[locale] : "",
        section.id === "workflow" ? THEME_UI_NOTES[locale] : "",
        section.id === "workflow" ? RETRO_THEME_NOTES[locale] : "",
        section.id === "boundaries" ? LINUX_FONT_NOTES[locale] : ""].filter(Boolean);
      const guide = section.id === "workflow" ? FILE_LIST_GUIDE[locale] : null;
      const fileList = guide ? `<div data-help-file-list>${guide.blocks.map((block) => `<div class="help-prose" data-file-list-topic="${block.id}"><h3>${block.title}</h3><p>${block.text}</p></div>`).join("")}</div>` : "";
      const inputGuide = INPUT_CONTROLS_GUIDE[locale];
      const inputBody = section.id === "workflow" ? `<div class="help-prose" data-help-number-wheel><h3>${inputGuide.wheelTitle}</h3><p>${inputGuide.wheel}</p></div>`
        : section.id === "rendering" ? `<div class="help-prose" data-help-parameter-groups><h3>${inputGuide.groupTitle}</h3><p>${inputGuide.group}</p></div>` : "";
      const offsetGuide = section.id === "rendering" ? PREVIEW_OFFSET_GUIDE[locale] : null;
      const offsetBody = offsetGuide ? `<div class="help-prose" data-help-preview-offset><h3>${offsetGuide.title}</h3><p>${offsetGuide.text}</p></div>` : "";
      const whiteBalanceGuide = section.id === "rendering" ? WHITE_BALANCE_GUIDE[locale] : null;
      const whiteBalanceBody = whiteBalanceGuide ? '<div data-help-white-balance>' + whiteBalanceGuide.map((block) =>
        '<div class="help-prose" data-white-balance-topic="' + block.id + '"><h3>' + block.title + '</h3><p>' + block.text + '</p></div>',
      ).join("") + '</div>' : "";
      return paragraphs.length || guide || offsetGuide || whiteBalanceGuide ? { ...section, ...(guide ? { title: guide.title, summary: guide.summary, readingTime: guide.readingTime } : {}), body: `<div class="help-prose">${paragraphs.map((text) => `<p>${text}</p>`).join("")}</div>${section.body}${fileList}${inputBody}${offsetBody}${whiteBalanceBody}` } : section;
    }) };
  };
  if (locale === "zh-CN") return withCli({ groups: HELP_GROUPS, sections: HELP_SECTIONS, ui: ZH_CN_UI });
  return withCli(buildCatalog(locale, LOCALIZED_COPY[locale]));
}
