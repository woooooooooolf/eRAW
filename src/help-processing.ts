import { equation, type HelpSection } from "./help-content";
import type { ResolvedLocale } from "./i18n";

export const PROCESSING_SECTION_IDS = ["pipeline", "preview-offset", "display-range", "white-balance", "display-exposure"] as const;
type ProcessingSectionId = typeof PROCESSING_SECTION_IDS[number];
type Block = readonly [title: string, text: string];
interface ProcessingCopy {
  readonly level: readonly [string, string];
  readonly minutes: string;
  readonly related: string;
  readonly lod: string;
  readonly intro: string;
  readonly introText: string;
  readonly headers: readonly string[];
  readonly branches: readonly (readonly string[])[];
  readonly pages: Readonly<Record<ProcessingSectionId, readonly [title: string, summary: string, blocks: readonly Block[]]>>;
  readonly formulaLabels: Readonly<Record<ProcessingSectionId, readonly string[]>>;
}

// Reading order follows the data path. Retain existing ids for saved manual URLs.
export const HELP_READING_ORDER = [
  "start", "workflow", "cli", "layout", "packing", "cfa", "pipeline", "preview-offset",
  "remosaic", "demosaic", "display-range", "white-balance", "display-exposure", "rendering",
  "inspection", "statistics", "charts", "export", "boundaries", "glossary",
] as const;

const COPY = {
  "zh-CN": {
    "level": [
      "入门",
      "进阶"
    ],
    "minutes": "约 {n} 分钟",
    "related": "继续阅读",
    "lod": "瓦片、LOD 与预览抓拍",
    "intro": "按处理顺序阅读",
    "introText": "从“图像处理流程总览”开始，随后依次了解整体偏置、重建、显示范围、白平衡和曝光；瓦片与 LOD 单独讲解。预览、源统计和数据导出具有不同的数据口径。",
    "headers": [
      "路径",
      "输入与处理",
      "结果口径"
    ],
    "branches": [
      [
        "屏幕 / PNG / 图像剪贴板",
        "源 DN → 整体偏置 → 按模式重建或聚合 → 显示窗口、适用的白平衡与 EV → 8-bit。",
        "用于观察和分享当前显示效果；当前画面含叠加层，完整预览选择长边不超过 4096 px 的 LOD。"
      ],
      [
        "原始像素 / 图像统计",
        "直接读取当前帧的 L0 源 CFA DN；统计采用 ROI 或整帧。",
        "不叠加偏置、黑白点、白平衡、EV，也不从预览或 LOD 反推。"
      ],
      [
        "RAW / Remosaic Bayer / RGB48 数据导出",
        "从源数据出发执行所选裁剪、重排或重建、位深及 Packing 转换。",
        "不应用四项预览调整；保留既有导出与缺失填充规则。RGB48 仍为未做显示调色的 DN 数据。"
      ]
    ],
    "pages": {
      "pipeline": [
        "图像处理流程总览",
        "从文件字节到屏幕，并明确原始统计与数据导出的独立路径。",
        [
          [
            "解码：建立源 DN 与有效性",
            "先按尺寸、文件头偏移、行/帧步长定位当前帧，再按 Packing、端序、位深和有效位位置解码。CFA/Phase 解释颜色站点。缺少源字节的样本是“缺失”，有效的 DN 0 与 65535 都不是缺失标记。"
          ],
          [
            "预览偏置：在重建前处理",
            "仅预览分支对每个有效源样本加上整体偏置，并限制到当前位深满量程内。此步骤先于 Remosaic、Demosaic 和所有 LOD 聚合；它不是直接在最终 RGB 图片上统一加亮。"
          ],
          [
            "按模式重建或聚合",
            "Bayer 彩色重建使用双线性 Demosaic；Quad CFA 先按配置 Remosaic，再进入对应显示模式。RAW/CFA 保留站点语义，MONO 不执行彩色重建。L0 重建逐像素 RGB；缩小的 RGB 预览按覆盖区域直接求通道均值，并非先生成完整 L0 RGB 再缩小。"
          ],
          [
            "显示映射：合并计算后才裁切",
            "16 位 DN 瓦片进入最终呈现时，先扣显示黑点，再合并窗口跨度、适用的白平衡有效增益与 2^EV，最后一次裁切到 0～1 并量化为 8-bit。不能把它理解为连续执行三次 8-bit 滤镜。白平衡仅作用于彩色 Demosaic/R/G/B。"
          ],
          [
            "输出：保持预览与数据语义",
            "屏幕、当前画面 PNG、完整预览 PNG 和图像剪贴板体现当前显示参数。画布背景、缺失外观、ROI/网格及文字按各自叠加规则绘制，不作为传感器信号参与白平衡或 EV。下表列出另外两条独立数据路径。"
          ],
          [
            "建议的调整顺序",
            "先确认布局和 CFA；需要时输入整体偏置扣除统一黑电平，再设置显示黑白点或运行 P1–P99。随后选择中性区域估计或手动调整白平衡，最后用 EV 调整亮度。改变偏置或黑点会改变下一次白平衡估计的输入，但不会自动清除已应用增益；需要时重新估计。"
          ],
          [
            "如何理解像素值和工具定位",
            "原始 DN 与统计始终表示源样本；Remosaic/重建 RGB 数值反映偏置后的处理结果，但不乘显示白平衡或 EV。LOD 是预览近似，不能代替精确 L0 测量。eRAW 以可解释地展示 RAW 为目标，不提供完整 ISP 的颜色标定、Gamma、降噪、锐化或高光重建。"
          ]
        ]
      ],
      "preview-offset": [
        "整体偏置与手动黑电平",
        "对有效源 DN 做最简单的线性加法，理解限幅与显示黑点的区别。",
        [
          [
            "控件与单位",
            "图像处理组只有一个整体偏置输入框，无独立重置按钮。整数范围 -65535～65535，默认 0；输入 0 解除。回车或失焦提交，聚焦后可用普通竖向滚轮按 1 DN 增减。空值或无效输入恢复最后有效值。适用于 MONO、Bayer 和 Quad CFA。"
          ],
          [
            "先加偏置，再进行预览重建",
            "设源样本为 x、偏置为 o、位深为 d，满量程 F=2^d−1。仅对有效样本执行下式，之后才重排、插值或聚合。缺失仍为缺失，不先补成 0，也不写回源文件。"
          ],
          [
            "数值示例与不可逆限幅",
            "12-bit 时 F=4095：100 加 -64 得 36，20 加 -64 则限幅为 0；4000 加 200 限幅为 4095。触底或封顶后丢失的信息无法恢复。负偏置也不能把原本饱和的源样本恢复为真实高光。"
          ],
          [
            "与显示黑点的关系",
            "整体偏置在重建前作用于源样本；显示黑点在重建/聚合后的最终呈现时扣除。二者并非同一个参数。若偏置已扣黑而显示黑点仍非零，会再次扣除；重建前的限幅也使二者不能一般地互相替代。修改偏置不改写黑白点、EV 或 R/B。"
          ],
          [
            "对自动估计的影响",
            "P1–P99 扫描偏置后的整帧 L0 CFA；白平衡估计也读取偏置后的 CFA，并扣当前显示黑点。白平衡仍检查偏置前的源饱和，还会排除偏置新增的过暗/封顶样本。图像统计则继续使用原始 DN，两者结果不同属于不同用途。"
          ],
          [
            "会话、数据边界与重算成本",
            "偏置在当前会话中跨文件、关闭/打开、帧、模式和格式保持，重启恢复 0；位深改变不自动换算其 DN 单位。它需要重建可见预览瓦片，并使旧取样、估计、像素响应和抓拍失效。ROI、视角和已应用白平衡保留；源统计及 RAW/Remosaic/RGB48 数据导出不受影响。"
          ]
        ]
      ],
      "display-range": [
        "显示窗口与自动归一化",
        "手动设置黑白点，或用整帧 P1–P99 一次性选择显示范围。",
        [
          [
            "黑点、白点与跨度",
            "设显示黑点为 L、白点为 U，满足 0≤L<U≤F。默认 L=0、U=F。黑点以下信号在最终映射中归零，U−L 决定亮度缩放跨度；白点并非源数据已经饱和的标志。所有显示模式共用一组窗口。"
          ],
          [
            "P1–P99 实际读取什么",
            "点击后精确扫描当前整帧、经整体偏置后的每个有效 L0 CFA DN，建立 All 直方图；缺失只计数，不进入百分位。不使用 ROI、Demosaic RGB、白平衡、EV 或缩小后的瓦片。彩色 CFA 的 All 按真实站点计数，不先把 R/G/B 调为中性。"
          ],
          [
            "离散百分位规则",
            "对 n 个有效样本，0 基排名 r_q=floor((n−1)q/100)，Q_q 取累计计数首次超过该排名的 DN。它不是相邻值插值，也不是先取图表显示桶。将 P1/P99 作为新的 L/U；完整统计与图表仍各有独立任务。"
          ],
          [
            "回退与保持",
            "若 P1=P99，尝试 Min/Max；仍没有有效跨度，或整帧全缺失时，保持当前窗口并提示无法估计。P1–P99 是一次性设置，不持续追踪后续帧。旧文件、帧、偏置或手动范围变化后的迟到结果不会覆盖新状态。"
          ],
          [
            "与偏置、白平衡和曝光配合",
            "先确定偏置再估计显示范围。改变显示黑点会改变下一次白平衡估计所扣除的零点；改变白点只影响显示跨度。已有 R/B 和 EV 不会被归一化重写。窗口、白平衡与 EV 合并后才裁切，白点外未在源 RAW 中饱和的信号可用负 EV 显示。"
          ],
          [
            "示例与重置边界",
            "若有效样本恰为整数 0～100，则 n=101，P1=1、P99=99，窗口为 [1,99]。这会压缩两端显示，而不删除源样本。“显示自动归一化”旁的重置恢复默认黑白点和 0 EV，不清除整体偏置或白平衡。调整窗口只重绘，不重新解码，也不改变统计和数据导出。"
          ]
        ]
      ],
      "white-balance": [
        "显示白平衡与单次估计",
        "从未做显示调色的 CFA 样本估计通道比例，并理解共同亮度补偿。",
        [
          [
            "手动增益与可用模式",
            "R/B 范围 0.01～16，步进 0.001，显示三位小数；G=1 是比例参考。回车或失焦提交，聚焦滚轮调节；空值或无效值恢复最后有效值。增益只用于彩色 Demosaic 和 R/G/B 重建视图；RAW、CFA、Remosaic 与 MONO 不应用，也不把禁用控件内的值清除。"
          ],
          [
            "会话保持与独立重置",
            "换文件、关闭/打开、换帧、模式、位深或 CFA/Phase 均保留已应用 R/B。只有白平衡自身重置或重启恢复 1。文件、帧、偏置、ROI、黑点、格式变化或手动输入会废弃旧取样/估计任务，但不会清除已应用的结果。"
          ],
          [
            "点选取样与自动区域",
            "点选后在中性灰/白区域左键单击，使用附近约 32×32 个源像素，边缘约束在图像内；拖动不提交，Esc、右键或再次点击取样按钮取消，不改 ROI。单次自动估计优先当前 ROI，否则整帧；它不是持续自动白平衡。"
          ],
          [
            "灰世界估计与空间匹配",
            "读取经过整体偏置、未加白平衡或 EV 的 L0 CFA，并扣显示黑点。按 CFA/Phase 区分通道；Gr/Gb 按有效样本数合并为 G。以完整 Bayer 2×2 或 Quad 4×4 周期小块为单位均匀抽样，最多 1,048,576 个源像素；区域边缘不足一个完整周期的部分不使用。按下式计算均值比，结果取三位小数。"
          ],
          [
            "排除不可靠样本",
            "整块内只要有缺失、原始近黑/近饱和，或偏置后接近显示黑点/满量程的样本，就剔除整块，保持各通道的空间范围一致。阈值见下式：x 是源 DN，p 是偏置后 DN；每个样本都必须通过。至少需要 4 个有效块、各通道均值为正，增益也须在允许范围内；失败保留原增益。"
          ],
          [
            "为什么白平衡后可能变暗",
            "输入比例 g=(R,1,B) 统一乘 h=1/max(R,1,B)，得到有效增益 k。R/G/B 单通道也使用对应 k，彩色/灰度呈现一致。例如均值 (100,200,50) 得 R=2、B=4，h=0.25，有效增益 (0.5,0.25,1)，三个均值都成为 50。补偿只依赖增益，不分析具体画面；需要时再用 EV 调整亮度。"
          ],
          [
            "饱和、色偏与数据边界",
            "灰世界假设要求区域有合适的中性分布；单色场景、带色光源或不均匀黑电平可能使估计偏色。源通道已经饱和时，白平衡不能重建真实比例；偏粉等现象不能仅凭外观判断原因。它不包含颜色矩阵、Gamma 或高光恢复。屏幕/PNG 包含效果，DN 数值、原始统计与 RAW/Remosaic/RGB48 数据导出不乘增益。"
          ]
        ]
      ],
      "display-exposure": [
        "显示曝光与最终映射",
        "把 EV、窗口和白平衡放进同一条公式，区分显示裁切与源饱和。",
        [
          [
            "EV 的含义与范围",
            "显示曝光是全局乘数 E=2^EV：+1 EV 使信号乘 2，−1 EV 乘 0.5。范围 -8.0～+8.0，步进 0.1。它适用于所有显示模式，不改变拍摄曝光、传感器电荷或源文件，也不执行 Gamma、局部色调映射或自适应对比度。"
          ],
          [
            "最终映射与符号",
            "D_c 是偏置及所选重建/聚合后的 16 位通道 DN；L/U 是显示黑白点；k_c 是适用的白平衡有效增益，不适用时为 1。先扣 L，再合并 k_c、2^EV 与跨度 U−L，最后裁切和四舍五入为屏幕/PNG 字节。缺失状态不代入此公式。"
          ],
          [
            "显示白点外的信号与真实饱和",
            "不会先把 D_c 裁成 U，也不会先生成 8-bit 图再增亮。因此负 EV 可以重新呈现超出显示白点、但仍保留在 DN 瓦片中的信号。源 RAW 已饱和，或偏置阶段已经触底/封顶的信息无法恢复；这些与最终显示裁切是不同的损失。"
          ],
          [
            "12-bit 示例",
            "默认窗口 [0,4095]、中性白平衡时，D=1024 在 0、+1、−1 EV 下约显示为 64、128、32。若白点改为 1000，D=2000 在 0 EV 下显示 255，−2 EV 下约为 128；这不意味着源 12-bit 数据已饱和。"
          ],
          [
            "精度、成本与重置",
            "合成有效增益都为 1 时，沿用下面的整数舍入式，以保持中性显示逐字节兼容；其它情况走合并增益的最终量化。修改 EV、黑白点或 R/B 只更新呈现并重绘，不重新上传 DN 瓦片。显示重置恢复 0 EV 与默认窗口，不清除偏置或白平衡；PNG/图像剪贴板包含 EV，DN 读数、原始统计及数据导出不包含。"
          ]
        ]
      ]
    },
    "formulaLabels": {
      "pipeline": [],
      "preview-offset": [
        "有效样本的预览偏置"
      ],
      "display-range": [
        "有效显示窗口",
        "离散百分位"
      ],
      "white-balance": [
        "通道均值与估计增益",
        "完整块的样本通过条件",
        "共同亮度补偿"
      ],
      "display-exposure": [
        "合并增益后的最终输出",
        "单位有效增益的整数兼容路径"
      ]
    }
  },
  "en": {
    "level": [
      "Getting started",
      "Advanced"
    ],
    "minutes": "About {n} min",
    "related": "Continue reading",
    "lod": "Tiles, LOD, and preview capture",
    "intro": "Read in processing order",
    "introText": "Start with the processing pipeline, then read global offset, reconstruction, display range, white balance, and exposure. Tiles and LOD have their own article. Preview, source statistics, and data exports use distinct data paths.",
    "headers": [
      "Path",
      "Input and processing",
      "Meaning of the result"
    ],
    "branches": [
      [
        "Screen / PNG / image clipboard",
        "Source DN → global offset → mode-specific reconstruction or aggregation → display window, applicable white balance, and EV → 8-bit.",
        "Shows the current preview. The viewport capture includes overlays; a full preview uses a LOD with a long edge no greater than 4096 px."
      ],
      [
        "Original pixels / image statistics",
        "Reads current-frame L0 source CFA DN directly; statistics use the ROI or full frame.",
        "No offset, black/white points, white balance, EV, or inference from preview/LOD."
      ],
      [
        "RAW / Remosaic Bayer / RGB48 export",
        "Starts from source data and applies the chosen crop, reorder/reconstruction, bit-depth, and Packing conversion.",
        "None of the four preview adjustments applies. Existing export and missing-fill rules remain; RGB48 contains DN without display color adjustments."
      ]
    ],
    "pages": {
      "pipeline": [
        "Image processing pipeline",
        "Follow bytes to screen while keeping source statistics and data export on separate paths.",
        [
          [
            "Decode source DN and validity",
            "Locate the current frame using dimensions, header offset, and row/frame strides; decode Packing, endianness, bit depth, and effective-bit alignment. CFA/Phase identifies color sites. Unavailable source bytes mean a missing sample: valid DN 0 and 65535 are not missing markers."
          ],
          [
            "Apply the preview offset before reconstruction",
            "Only the preview path adds the global offset to each valid source sample and clamps it to the current bit-depth range. This precedes Remosaic, Demosaic, and every LOD aggregation; it is not an additive operation on the final RGB picture."
          ],
          [
            "Reconstruct or aggregate for the selected mode",
            "Bayer color reconstruction uses bilinear Demosaic; Quad CFA first uses the configured Remosaic. RAW/CFA retain site semantics; MONO has no color reconstruction. L0 reconstructs per-pixel RGB. Reduced RGB previews directly average color samples over their footprint instead of constructing full L0 RGB and then shrinking it."
          ],
          [
            "Combine display mapping before clipping",
            "16-bit DN tiles enter the final renderer. Subtract the display black point, combine window span, applicable effective white balance, and 2^EV, then clip to 0–1 and quantize once to 8-bit. These are not three successive 8-bit filters. White balance applies only to color Demosaic/R/G/B views."
          ],
          [
            "Output the preview with its defined overlays",
            "Screen, viewport PNG, full-preview PNG, and image clipboard reflect the display parameters. Canvas background, missing-data appearance, ROI/grid, and text follow their own overlay rules rather than becoming sensor signals multiplied by white balance or EV. The table separates the other data paths."
          ],
          [
            "Recommended adjustment order",
            "Verify layout and CFA first. If needed, subtract a common black level with the global offset, then choose display black/white points or run P1–P99. Estimate from a neutral region or set white balance manually; use EV for final brightness. Changing offset or black point changes the next estimate’s input, but retains applied gains; estimate again when needed."
          ],
          [
            "Pixel values and the viewer’s scope",
            "Original DN and statistics always refer to source samples. Remosaic/reconstructed RGB values reflect the preview offset but not display white balance or EV. LOD is a preview approximation, not exact L0 measurement. eRAW aims to explainably display RAW, without full-ISP color calibration, Gamma, denoising, sharpening, or highlight reconstruction."
          ]
        ]
      ],
      "preview-offset": [
        "Global offset and manual black level",
        "Add a signed constant to valid source DN and understand clipping versus display black point.",
        [
          [
            "Control and units",
            "Image processing provides one global-offset input with no separate reset button. Integer range -65535–65535, default 0; enter 0 to clear. Commit with Enter or focus loss; a focused input supports ordinary vertical wheel steps of 1 DN. Empty or invalid input restores the last valid value. MONO, Bayer, and Quad CFA are supported."
          ],
          [
            "Offset before preview reconstruction",
            "Let x be source DN, o the offset, d the bit depth, and F=2^d−1 the full scale. Apply the following only to valid samples, before reordering, interpolation, or aggregation. Missing remains missing; it is not filled with zero and the source file is not rewritten."
          ],
          [
            "Example and irreversible clipping",
            "For 12-bit F=4095: 100 plus -64 becomes 36; 20 plus -64 clamps to 0; 4000 plus 200 clamps to 4095. Information lost at either limit cannot be recovered. A negative offset cannot restore real highlights from source samples that were already saturated."
          ],
          [
            "Relationship to display black point",
            "Offset acts on source samples before reconstruction; display black point is subtracted after reconstruction/aggregation during final display. Using both subtracts twice. Pre-reconstruction clipping also prevents general interchangeability. Changing offset does not rewrite black/white points, EV, or R/B."
          ],
          [
            "Effect on automatic estimates",
            "P1–P99 scans the offset-adjusted full-frame L0 CFA; white balance also reads adjusted CFA and subtracts the current display black point. White balance still rejects original source saturation and new dark/clipped samples caused by offset. Image statistics continue to use original DN: their different values serve a different purpose."
          ],
          [
            "Session, data boundary, and recomputation",
            "Offset persists within the session across files, close/open, frames, modes, and formats; restart restores 0. Bit-depth changes do not rescale its DN units. It rebuilds visible preview tiles and invalidates old sampling, estimates, pixel responses, and captures. ROI, view, and applied white balance persist; source statistics and RAW/Remosaic/RGB48 exports are unaffected."
          ]
        ]
      ],
      "display-range": [
        "Display window and automatic normalization",
        "Set black/white points manually or choose a display range once from full-frame P1–P99.",
        [
          [
            "Black point, white point, and span",
            "Write display black and white points as L/U, with 0≤L<U≤F. Defaults are L=0 and U=F. Signals below L become zero in final mapping; U−L sets the brightness scale. A display white point does not identify source saturation. Every display mode shares the same window."
          ],
          [
            "What P1–P99 actually reads",
            "The action scans every valid L0 CFA DN after global offset in the current full frame and builds an All histogram. Missing samples are counted but excluded. ROI, Demosaic RGB, white balance, EV, and reduced tiles are not inputs. All counts actual CFA sites rather than balancing R/G/B to neutral."
          ],
          [
            "Discrete percentiles",
            "For n valid samples, use zero-based rank r_q=floor((n−1)q/100). Q_q is the first DN whose cumulative count exceeds the rank. There is no interpolation or use of displayed histogram buckets. P1/P99 become L/U; full statistics and charts remain separate tasks."
          ],
          [
            "Fallback and retention",
            "If P1=P99, try Min/Max. With no remaining span or a fully missing frame, keep the current window and report that estimation is unavailable. This is a one-shot action, not continuous tracking of later frames. Late results from an old file, frame, offset, or manual-range state cannot overwrite the new state."
          ],
          [
            "Working with offset, white balance, and EV",
            "Choose offset before estimating the range. Display black point changes the zero subtracted by the next white-balance estimate; white point changes only display span. Normalization does not rewrite applied R/B or EV. Window, white balance, and EV combine before clipping, so negative EV can show signals above the display white point if source DN remains unsaturated."
          ],
          [
            "Example and reset",
            "With valid integer samples 0–100, n=101, P1=1, P99=99, and the window is [1,99]. Display tails are compressed without deleting source samples. Reset beside automatic normalization restores default black/white points and 0 EV, retaining offset and white balance. A window change redraws without decoding, and does not change statistics or data exports."
          ]
        ]
      ],
      "white-balance": [
        "Display white balance and one-shot estimation",
        "Estimate channel ratios from unbalanced CFA samples and understand common brightness compensation.",
        [
          [
            "Manual gains and supported modes",
            "R/B range 0.01–16, step 0.001, three decimals; G=1 is the ratio reference. Enter, focus loss, or the focused wheel commits changes; empty/invalid input restores the last valid value. Only color Demosaic and reconstructed R/G/B apply gains. RAW, CFA, Remosaic, and MONO do not apply them or clear their retained values."
          ],
          [
            "Session retention and independent reset",
            "Files, close/open, frames, modes, bit depth, and CFA/Phase changes retain applied R/B. Only white-balance reset or restart restores 1. File, frame, offset, ROI, black point, format, or manual edits invalidate pending sampling/estimation without clearing applied results."
          ],
          [
            "Point sampling and automatic region",
            "Point sampling uses a left click on neutral gray/white and a nearby roughly 32×32 source-pixel patch, clamped inside the image. Dragging does not submit; Esc, right click, or pressing the picker again cancels without changing ROI. One-shot estimation uses the current ROI, otherwise the full frame; it is not continuous auto white balance."
          ],
          [
            "Gray-world estimate and spatial matching",
            "Read offset-adjusted L0 CFA before white balance/EV and subtract display black point. Identify channels with CFA/Phase and combine Gr/Gb by valid sample counts. Uniformly sample complete Bayer 2×2 or Quad 4×4 periods, up to 1,048,576 source pixels; incomplete periods at the region edge are unused. Compute mean ratios below and round gains to three decimals."
          ],
          [
            "Reject unreliable blocks",
            "Reject the entire block when any sample is missing, originally near black/saturation, or near the display black/full-scale limits after offset. This keeps channel footprints matched. In the thresholds below, x is original DN and p is adjusted DN; every sample must pass. Require at least 4 valid blocks, positive channel means, and gains inside the allowed range; failure retains previous gains."
          ],
          [
            "Why white balance can darken the preview",
            "Multiply input ratios g=(R,1,B) by h=1/max(R,1,B) to obtain effective gains k. Individual R/G/B views use the corresponding k in both color and grayscale. Means (100,200,50) produce R=2, B=4, h=0.25, and effective gains (0.5,0.25,1): all means become 50. Compensation depends only on gains, not scene analysis; adjust EV afterward if needed."
          ],
          [
            "Saturation, casts, and data boundary",
            "Gray-world estimation needs an appropriate neutral distribution. A single-color scene, colored illumination, or uneven black levels can bias it. Saturated source channels cannot recover their real ratios; a pink cast alone does not diagnose its cause. No color matrix, Gamma, or highlight recovery is included. Screen/PNG reflect gains; DN values, original statistics, and RAW/Remosaic/RGB48 exports do not multiply them."
          ]
        ]
      ],
      "display-exposure": [
        "Display exposure and final mapping",
        "Combine EV, window, and white balance in one formula; distinguish display clipping from source saturation.",
        [
          [
            "EV and its range",
            "Exposure is a global multiplier E=2^EV: +1 EV doubles signal, −1 EV halves it. Range -8.0–+8.0, step 0.1. It applies to all display modes without changing capture exposure, sensor charge, or source data. It adds no Gamma, local tone mapping, or adaptive contrast."
          ],
          [
            "Final mapping and symbols",
            "D_c is 16-bit channel DN after offset and the selected reconstruction/aggregation; L/U are display black/white points; k_c is the applicable effective white-balance gain, or 1 where unavailable. Subtract L, combine k_c, 2^EV, and U−L, then clip and round once to a screen/PNG byte. Missing states are not numeric inputs to the formula."
          ],
          [
            "Above display white versus real saturation",
            "D_c is not first clipped to U, and an 8-bit picture is not created before brightening. Negative EV can reveal signals above display white that remain in DN tiles. Source saturation and clipping already caused by offset are irreversible; they differ from clipping at final display."
          ],
          [
            "12-bit example",
            "With default [0,4095] and neutral white balance, D=1024 maps to about 64, 128, and 32 at 0, +1, and −1 EV. With white point 1000, D=2000 displays 255 at 0 EV and about 128 at −2 EV; that does not mean the 12-bit source was saturated."
          ],
          [
            "Precision, cost, and reset",
            "When all combined effective gains equal 1, the integer-rounding path below preserves neutral byte compatibility; other cases use final quantization of combined gains. EV, window, and R/B changes redraw without decoding or re-uploading DN tiles. Display reset restores 0 EV and the default window, retaining offset/white balance. PNG/clipboard includes EV; DN readout, source statistics, and data exports do not."
          ]
        ]
      ]
    },
    "formulaLabels": {
      "pipeline": [],
      "preview-offset": [
        "Preview offset for valid samples"
      ],
      "display-range": [
        "Valid display window",
        "Discrete percentiles"
      ],
      "white-balance": [
        "Channel means and estimated gains",
        "Per-sample acceptance in complete blocks",
        "Common brightness compensation"
      ],
      "display-exposure": [
        "Final output with combined gains",
        "Integer compatibility at unit effective gain"
      ]
    }
  },
  "zh-TW": {
    "level": [
      "入門",
      "進階"
    ],
    "minutes": "約 {n} 分鐘",
    "related": "繼續閱讀",
    "lod": "瓦片、LOD 與預覽擷取",
    "intro": "依處理順序閱讀",
    "introText": "先讀影像處理流程總覽，再依序了解整體偏置、重建、顯示範圍、白平衡及曝光；瓦片與 LOD 另有專篇。預覽、原始統計和資料匯出具有不同的資料口徑。",
    "headers": [
      "路徑",
      "輸入與處理",
      "結果含義"
    ],
    "branches": [
      [
        "螢幕 / PNG / 影像剪貼簿",
        "原始 DN → 整體偏置 → 依模式重建或聚合 → 顯示視窗、適用白平衡與 EV → 8-bit。",
        "用於觀察及分享目前效果；目前畫面包含疊加層，完整預覽選擇長邊不超過 4096 px 的 LOD。"
      ],
      [
        "原始像素 / 影像統計",
        "直接讀取目前影格的 L0 原始 CFA DN；統計使用 ROI 或整幀。",
        "不加入偏置、黑白點、白平衡、EV，也不從預覽或 LOD 反推。"
      ],
      [
        "RAW / Remosaic Bayer / RGB48 匯出",
        "從原始資料進行選定裁剪、重排或重建、位元深度與 Packing 轉換。",
        "不套用四項預覽調整；沿用匯出及缺失填值規則。RGB48 仍是未做顯示調色的 DN。"
      ]
    ],
    "pages": {
      "pipeline": [
        "影像處理流程總覽",
        "從檔案位元組到螢幕，區分原始統計與資料匯出的獨立路徑。",
        [
          [
            "解碼原始 DN 與有效性",
            "依尺寸、檔頭偏移及行/影格步長定位目前影格，再按 Packing、端序、位元深度與有效位元位置解碼。CFA/Phase 決定顏色站點。來源位元組不足是缺失；有效 DN 0 和 65535 都不是缺失標記。"
          ],
          [
            "重建前套用預覽偏置",
            "只有預覽路徑先對有效原始樣本加整體偏置，並限制於目前位元深度滿量程。此步驟先於 Remosaic、Demosaic 與所有 LOD 聚合，不是在最後 RGB 圖片上統一加亮。"
          ],
          [
            "依模式重建或聚合",
            "Bayer 彩色重建採雙線性 Demosaic；Quad CFA 先依設定 Remosaic。RAW/CFA 保留站點語意，MONO 不做彩色重建。L0 逐像素重建 RGB；縮小 RGB 預覽直接依覆蓋區域平均通道樣本，不是先生成完整 L0 RGB 再縮小。"
          ],
          [
            "合併顯示映射，最後才裁切",
            "16 位 DN 瓦片在最終呈現時扣顯示黑點，合併視窗跨度、適用的白平衡有效增益及 2^EV，最後一次裁切至 0～1 並量化為 8-bit。這不是連續三次 8-bit 濾鏡；白平衡只適用彩色 Demosaic/R/G/B。"
          ],
          [
            "輸出預覽及疊加資訊",
            "螢幕、目前畫面 PNG、完整預覽 PNG 和影像剪貼簿反映顯示參數。背景、缺失外觀、ROI/網格與文字依各自規則疊加，不當作感測器訊號乘白平衡或 EV。其他資料路徑見下表。"
          ],
          [
            "建議調整順序",
            "先確認配置及 CFA；必要時以偏置扣除共同黑位準，再設黑白點或執行 P1–P99。接著以中性區域估計或手動設定白平衡，最後用 EV 調亮度。改偏置或黑點會影響下一次估計，但保留已套用增益；需要時重新估計。"
          ],
          [
            "像素值與工具定位",
            "原始 DN 及統計始終代表來源；Remosaic/重建 RGB 值包含偏置後的處理，不乘顯示白平衡或 EV。LOD 是預覽近似，不能取代精確 L0 量測。eRAW 旨在可解釋地展示 RAW，不提供完整 ISP 的顏色校正、Gamma、降噪、銳化或高光重建。"
          ]
        ]
      ],
      "preview-offset": [
        "整體偏置與手動黑位準",
        "對有效原始 DN 加有號常數，理解限幅及其與顯示黑點的差異。",
        [
          [
            "控制項與單位",
            "圖像處理組只有一個偏置輸入框，沒有獨立重設鈕。整數 -65535～65535，預設 0，輸入 0 解除。Enter 或失焦提交；聚焦時普通垂直滾輪按 1 DN 調整。空白或無效輸入回復最後有效值，支援 MONO、Bayer、Quad CFA。"
          ],
          [
            "先加偏置，再重建預覽",
            "設原始樣本 x、偏置 o、位元深度 d、滿量程 F=2^d−1。只對有效樣本執行下式，再進行重排、插值或聚合。缺失仍是缺失，不先補零，也不改寫原檔。"
          ],
          [
            "數值範例與不可逆限幅",
            "12-bit F=4095 時，100 加 -64 為 36，20 加 -64 限為 0，4000 加 200 限為 4095。觸底或封頂後無法恢復資訊；負偏置也不能還原來源已飽和的真實高光。"
          ],
          [
            "與顯示黑點的關係",
            "偏置在重建前處理來源，顯示黑點則在重建/聚合後的呈現階段扣除；同時使用會扣兩次。重建前限幅也使兩者不能一般地互換。改偏置不改寫黑白點、EV 或 R/B。"
          ],
          [
            "對自動估計的影響",
            "P1–P99 掃描偏置後的整幀 L0 CFA；白平衡亦讀偏置後 CFA 並扣目前顯示黑點，仍排除原始飽和及偏置新增的過暗/封頂樣本。影像統計繼續用原始 DN，不同結果代表不同用途。"
          ],
          [
            "工作階段、資料與重算",
            "偏置跨檔案、關閉/開啟、影格、模式及格式保持，重啟歸 0；位元深度變更不換算 DN 單位。它重建可見預覽瓦片，廢棄舊取樣、估計、像素回應及擷取；ROI、視角與白平衡保留。原始統計及 RAW/Remosaic/RGB48 匯出不受影響。"
          ]
        ]
      ],
      "display-range": [
        "顯示視窗與自動歸一化",
        "手動黑白點，或用整幀 P1–P99 一次選定顯示範圍。",
        [
          [
            "黑點、白點與跨度",
            "顯示黑白點記作 L/U，滿足 0≤L<U≤F，預設 L=0、U=F。低於 L 的訊號在最後映射歸零，U−L 決定亮度比例；顯示白點不代表來源飽和。各顯示模式共用此視窗。"
          ],
          [
            "P1–P99 讀取的資料",
            "精確掃描目前整幀偏置後的有效 L0 CFA DN，建立 All 直方圖；缺失僅計數、不進百分位。不讀 ROI、Demosaic RGB、白平衡、EV 或縮小瓦片。All 依實際 CFA 站點計數，不先平衡 R/G/B。"
          ],
          [
            "離散百分位",
            "n 個有效樣本的 0 基排名 r_q=floor((n−1)q/100)，Q_q 是累積數首次超過排名的 DN，不插值、不使用圖表顯示桶。P1/P99 作為 L/U；完整統計與圖表仍為獨立任務。"
          ],
          [
            "回退與保持",
            "P1=P99 時試 Min/Max；仍無跨度或全缺失時保留視窗並提示無法估計。這是單次設定，不持續追蹤後續影格。舊檔案、影格、偏置或手動範圍狀態的遲到結果不覆蓋新狀態。"
          ],
          [
            "與其他調整配合",
            "先定偏置再估計範圍。改顯示黑點會改變下次白平衡估計的零點，白點只改顯示跨度；歸一化不改寫已有 R/B 或 EV。三者合併後才裁切，因此負 EV 可呈現顯示白點外仍未在來源飽和的訊號。"
          ],
          [
            "範例與重設",
            "樣本正好為整數 0～100 時，n=101、P1=1、P99=99，視窗 [1,99] 壓縮兩端顯示但不刪除資料。自動歸一化旁重設鈕回復預設黑白點及 0 EV，保留偏置與白平衡。修改視窗只重繪、不解碼，也不改統計與資料匯出。"
          ]
        ]
      ],
      "white-balance": [
        "顯示白平衡與單次估計",
        "從未調色的 CFA 估計通道比例，理解共同亮度補償。",
        [
          [
            "手動增益與模式",
            "R/B 為 0.01～16、步進 0.001、三位小數；G=1 是比例參考。Enter、失焦或聚焦滾輪提交，空白/無效值回復前值。僅彩色 Demosaic 及 R/G/B 重建視圖套用；RAW、CFA、Remosaic、MONO 不套用，也不清除保留值。"
          ],
          [
            "保持與獨立重設",
            "檔案、關閉/開啟、影格、模式、位元深度和 CFA/Phase 變更均保留 R/B。僅白平衡自身重設或重啟回復 1。檔案、影格、偏置、ROI、黑點、格式或手動輸入廢棄舊取樣/估計，卻不清除已套用結果。"
          ],
          [
            "點選及自動區域",
            "點選中性灰/白處取附近約 32×32 原始像素，邊緣限制於影像內；拖動不提交，Esc、右鍵或再按取樣鈕取消，不改 ROI。單次自動估計優先 ROI，否則整幀；不是持續自動白平衡。"
          ],
          [
            "灰世界與空間匹配",
            "讀偏置後、未加白平衡/EV 的 L0 CFA，扣顯示黑點；依 CFA/Phase 辨通道，Gr/Gb 按有效數合併 G。均勻抽取完整 Bayer 2×2 或 Quad 4×4 週期塊，最多 1,048,576 像素，不使用區域邊緣不完整週期。下式求均值比，增益取三位小數。"
          ],
          [
            "排除不可靠塊",
            "塊內任一樣本缺失、原始近黑/近飽和，或偏置後接近顯示黑點/滿量程，整塊剔除以維持通道空間匹配。下式 x 為原始 DN、p 為偏置後 DN，每個樣本皆須通過；至少 4 個有效塊、通道均值為正且增益合法，失敗保留舊增益。"
          ],
          [
            "為何可能變暗",
            "輸入 g=(R,1,B) 統一乘 h=1/max(R,1,B) 得有效 k，R/G/B 彩色及灰階使用對應 k。均值 (100,200,50) 估得 R=2、B=4，h=0.25，有效增益 (0.5,0.25,1)，三均值皆為 50。補償僅依增益、不分析場景，需要時再調 EV。"
          ],
          [
            "飽和、偏色與資料邊界",
            "灰世界需要適當中性分布；單色場景、帶色光源及不均黑位準都會偏估。來源通道飽和不能恢復真實比例，僅見偏粉不能判定原因。沒有顏色矩陣、Gamma 或高光恢復。螢幕/PNG 含效果，DN、原始統計及 RAW/Remosaic/RGB48 匯出不乘增益。"
          ]
        ]
      ],
      "display-exposure": [
        "顯示曝光與最終映射",
        "把 EV、視窗及白平衡放入同一公式，區分顯示裁切與來源飽和。",
        [
          [
            "EV 含義及範圍",
            "全域倍數 E=2^EV，+1 EV 乘 2、−1 EV 乘 0.5；範圍 -8.0～+8.0、步進 0.1，所有顯示模式皆適用。不改拍攝曝光、感測器電荷或來源，也不做 Gamma、局部色調映射或自適應對比。"
          ],
          [
            "最終映射符號",
            "D_c 是偏置及所選重建/聚合後的 16 位通道 DN，L/U 為顯示黑白點，k_c 是適用白平衡有效增益，不適用為 1。先扣 L，再合併 k_c、2^EV 與 U−L，最後裁切並四捨五入為螢幕/PNG 位元組；缺失不代入數值公式。"
          ],
          [
            "顯示白點外與真實飽和",
            "不先把 D_c 裁至 U，也不先轉 8-bit 再增亮。負 EV 可呈現 DN 瓦片保留的白點外訊號。來源已飽和或偏置已觸底/封頂的資訊無法恢復，與最後顯示裁切不同。"
          ],
          [
            "12-bit 範例",
            "預設 [0,4095]、中性白平衡時，D=1024 在 0、+1、−1 EV 約為 64、128、32。白點 1000、D=2000 在 0 EV 為 255，−2 EV 約 128；不代表 12-bit 來源已飽和。"
          ],
          [
            "精度、成本與重設",
            "合成有效增益全為 1 時沿用下方整數舍入式，維持中性逐位元組相容；其他情況最後量化合併增益。EV、視窗和 R/B 只重繪，不重解碼或重傳 DN 瓦片。顯示重設回復 0 EV 及預設視窗，保留偏置/白平衡。PNG/剪貼簿含 EV，DN、原始統計及資料匯出不含。"
          ]
        ]
      ]
    },
    "formulaLabels": {
      "pipeline": [],
      "preview-offset": [
        "有效樣本的預覽偏置"
      ],
      "display-range": [
        "有效顯示視窗",
        "離散百分位"
      ],
      "white-balance": [
        "通道均值及估計增益",
        "完整塊的樣本通過條件",
        "共同亮度補償"
      ],
      "display-exposure": [
        "合併增益後輸出",
        "單位有效增益的整數相容路徑"
      ]
    }
  },
  "ja": {
    "level": [
      "入門",
      "詳細"
    ],
    "minutes": "約 {n} 分",
    "related": "関連する記事",
    "lod": "タイル、LOD とプレビュー保存",
    "intro": "処理順に読む",
    "introText": "処理パイプラインの概要から、全体オフセット、再構成、表示範囲、ホワイトバランス、露出へ進みます。タイルと LOD は別記事です。プレビュー、元の統計、データ出力は異なる経路を使います。",
    "headers": [
      "経路",
      "入力と処理",
      "結果の意味"
    ],
    "branches": [
      [
        "画面 / PNG / 画像クリップボード",
        "元 DN → 全体オフセット → モード別の再構成・集約 → 表示範囲、対応する WB と EV → 8-bit。",
        "現在の表示を共有します。画面保存は重ね描画を含み、全体プレビューは長辺 4096 px 以下の LOD を使います。"
      ],
      [
        "元の画素 / 画像統計",
        "現在フレームの L0 元 CFA DN を直接読み、統計は ROI または全体を対象にします。",
        "オフセット、黒点/白点、WB、EV を加えず、プレビューや LOD から逆算しません。"
      ],
      [
        "RAW / Remosaic Bayer / RGB48 出力",
        "元データから指定した切り抜き、並べ替え・再構成、bit depth、Packing 変換を行います。",
        "4 つのプレビュー調整は適用しません。既存の欠損埋めと出力規則に従い、RGB48 も表示色補正前の DN です。"
      ]
    ],
    "pages": {
      "pipeline": [
        "画像処理パイプラインの概要",
        "バイトから画面までを追い、元の統計とデータ出力を別経路として理解します。",
        [
          [
            "元 DN と有効性のデコード",
            "寸法、ヘッダー offset、行・フレーム stride で位置を決め、Packing、エンディアン、bit depth、有効 bit の配置を解釈します。CFA/Phase が色サイトを決めます。元バイト不足は欠損であり、有効な DN 0 と 65535 は欠損マーカーではありません。"
          ],
          [
            "再構成前のプレビューオフセット",
            "プレビュー経路だけが各有効元サンプルに全体オフセットを加え、現在 bit depth の範囲へ制限します。Remosaic、Demosaic、全 LOD 集約より前です。最終 RGB 画像への単純な加算ではありません。"
          ],
          [
            "モードに応じた再構成と集約",
            "Bayer は双線形 Demosaic、Quad CFA は設定した Remosaic を先に使います。RAW/CFA はサイト構造を保ち、MONO に色再構成はありません。L0 は画素ごとに RGB を再構成します。縮小 RGB は対象範囲の色別平均を直接使い、完全な L0 RGB を生成してから縮小する方法とは異なります。"
          ],
          [
            "表示計算を統合してからクリップ",
            "16-bit DN タイルから表示黒点を引き、範囲の幅、対応する WB 有効ゲイン、2^EV をまとめて計算し、最後に 0～1 へクリップして一度だけ 8-bit 化します。3 回の 8-bit フィルターではありません。WB はカラー Demosaic/R/G/B にのみ適用します。"
          ],
          [
            "プレビューと重ね描画の出力",
            "画面、現在画面 PNG、全体 PNG、画像クリップボードは表示設定を反映します。背景、欠損表示、ROI・グリッド、文字は個別の重ね描画で、センサー信号として WB や EV を掛けません。別経路は下表を参照してください。"
          ],
          [
            "調整の推奨順序",
            "最初に配置と CFA を確認します。必要ならオフセットで共通黒レベルを引き、黒点/白点または P1–P99 を設定します。中性領域から WB を推定するか手動設定し、最後に EV で明るさを調整します。オフセットや黒点を変えると次の推定入力が変わりますが、適用済みゲインは残るので必要時に再推定します。"
          ],
          [
            "画素値とツールの範囲",
            "元 DN と統計は元サンプルです。Remosaic/再構成 RGB 値はオフセットを反映しますが表示 WB/EV は含みません。LOD はプレビュー近似で、正確な L0 測定の代わりではありません。eRAW は RAW の説明可能な表示を目的とし、完全 ISP の色校正、Gamma、ノイズ除去、シャープ化、高輝度再構成は行いません。"
          ]
        ]
      ],
      "preview-offset": [
        "全体オフセットと手動黒レベル",
        "有効元 DN へ符号付き定数を加え、クリップと表示黒点の違いを理解します。",
        [
          [
            "操作と単位",
            "画像処理の入力欄一つで設定し、専用リセットボタンはありません。整数 -65535～65535、初期値 0、0 入力で解除します。Enter またはフォーカス移動で確定し、フォーカス中の通常縦ホイールは 1 DN 刻みです。空欄・無効値は前の有効値に戻ります。MONO、Bayer、Quad CFA に対応します。"
          ],
          [
            "プレビュー再構成より前に加算",
            "元値を x、offset を o、bit depth を d、フルスケールを F=2^d−1 とします。有効値だけに下式を適用してから並べ替え、補間、集約を行います。欠損をゼロで埋めず、元ファイルも書き換えません。"
          ],
          [
            "例と不可逆な制限",
            "12-bit F=4095 なら 100 加算 -64 は 36、20 加算 -64 は 0、4000 加算 200 は 4095 に制限します。上下端で失った情報は復元できません。負 offset でも既に飽和した元ハイライトは戻りません。"
          ],
          [
            "表示黒点との関係",
            "offset は再構成前の元サンプル、表示黒点は再構成・集約後の最終表示で差し引きます。両方設定すると二度引きます。再構成前の制限もあるため一般に置き換えられません。offset 変更は黒点/白点、EV、R/B を書き換えません。"
          ],
          [
            "自動推定への影響",
            "P1–P99 は補正後の全フレーム L0 CFA、WB は補正後 CFA から表示黒点を引いて使います。WB は元の飽和と補正で生じた暗部・上限付近を除外します。画像統計は元 DN のままで、値の差は用途の差です。"
          ],
          [
            "保持、出力、再計算",
            "ファイル、閉じる/開く、フレーム、モード、形式変更でも保持し、再起動で 0 になります。bit depth 変更で DN 単位を換算しません。可視タイルを再生成し、古い採取・推定・画素応答・保存を無効にします。ROI、視点、WB は保持し、元統計と RAW/Remosaic/RGB48 出力は不変です。"
          ]
        ]
      ],
      "display-range": [
        "表示範囲と自動正規化",
        "黒点/白点を手動指定するか、全体の P1–P99 から一度だけ選びます。",
        [
          [
            "黒点、白点、幅",
            "黒点 L、白点 U は 0≤L<U≤F、初期値 L=0、U=F です。L 以下の信号は最終表示でゼロとなり、U−L が明るさの倍率を決めます。表示白点は元データの飽和を意味しません。全モードで同じ範囲を共有します。"
          ],
          [
            "P1–P99 が読むもの",
            "現在フレーム全体の offset 後の有効 L0 CFA DN を正確に走査し、All ヒストグラムを作ります。欠損は数えるだけで百分位に入れません。ROI、Demosaic RGB、WB、EV、縮小タイルは使いません。All は実際の CFA サイトを数え、中性化した RGB ではありません。"
          ],
          [
            "離散百分位",
            "有効数 n に対して 0 基準順位 r_q=floor((n−1)q/100)、累積数が順位を初めて超える DN を Q_q とします。値の補間や表示用ビンは使いません。P1/P99 が L/U となり、完全統計とグラフは別タスクです。"
          ],
          [
            "フォールバックと保持",
            "P1=P99 なら Min/Max を試し、それでも幅がないか全欠損なら現在範囲を保持して推定不可を知らせます。これは単発設定で、次フレームを追従しません。古いファイル・フレーム・offset・手動範囲の遅い結果は新状態を上書きしません。"
          ],
          [
            "他の調整との組み合わせ",
            "offset を決めてから範囲を推定します。黒点は次の WB 推定のゼロ点を変え、白点は表示幅だけを変えます。正規化は適用済み R/B や EV を書き換えません。全設定をまとめてからクリップするため、元が未飽和なら負 EV で表示白点より上の信号を表示できます。"
          ],
          [
            "例とリセット",
            "有効整数 0～100 なら n=101、P1=1、P99=99、範囲 [1,99] です。表示の両端は圧縮されても元値は削除しません。正規化横のリセットは初期黒点/白点と 0 EV に戻し、offset/WB は保ちます。変更は再描画のみで、デコード、統計、データ出力を変更しません。"
          ]
        ]
      ],
      "white-balance": [
        "表示ホワイトバランスと単発推定",
        "表示補正前の CFA から色比率を推定し、共通輝度補償を理解します。",
        [
          [
            "手動ゲインと対象モード",
            "R/B は 0.01～16、刻み 0.001、小数 3 桁で、G=1 は比率の基準です。Enter、フォーカス移動、フォーカス中ホイールで確定し、空欄/無効値は前値に戻します。カラー Demosaic と再構成 R/G/B のみ適用し、RAW/CFA/Remosaic/MONO では適用せず保持値も消しません。"
          ],
          [
            "保持と独立リセット",
            "ファイル、閉じる/開く、フレーム、モード、bit depth、CFA/Phase 変更で R/B を保ち、WB 自身のリセットか再起動だけが 1 に戻します。ファイル、フレーム、offset、ROI、黒点、形式、手動入力は古い採取/推定を無効化しますが適用値を消しません。"
          ],
          [
            "点採取と自動領域",
            "中性灰色/白色を左クリックし、周辺約 32×32 元画素を画像内に制限して使います。ドラッグは確定せず、Esc、右クリック、採取ボタン再押下で取消し、ROI は変えません。単発推定は現在 ROI を優先し、なければ全体を使います。連続自動 WB ではありません。"
          ],
          [
            "灰色世界と空間対応",
            "offset 後、WB/EV 前の L0 CFA から表示黒点を引きます。CFA/Phase で分類し、Gr/Gb は有効数で G に統合します。完全な Bayer 2×2 または Quad 4×4 周期ブロックを均等採取し、上限 1,048,576 元画素です。端の不完全周期は使いません。平均比を下式で計算し、小数 3 桁に丸めます。"
          ],
          [
            "不確かなブロックを除外",
            "一つでも欠損、元の黒/飽和付近、offset 後の表示黒点/上限付近ならブロック全体を除外し、色の空間範囲を揃えます。下式の x は元 DN、p は補正後 DN で、全サンプルが条件を満たす必要があります。有効ブロックは最低 4、各平均は正、ゲインは許容範囲内が必要で、失敗は旧値を保ちます。"
          ],
          [
            "暗くなる理由",
            "入力 g=(R,1,B) に h=1/max(R,1,B) を掛けて有効 k とします。R/G/B 単色・灰色表示も対応 k を使います。平均 (100,200,50) は R=2、B=4、h=0.25、有効ゲイン (0.5,0.25,1) となり、全平均は 50 です。画像内容でなくゲインだけで補償し、必要なら EV を追加調整します。"
          ],
          [
            "飽和、色かぶり、出力",
            "灰色世界は適切な中性分布を仮定します。単色画像、有色照明、不均一な黒レベルは推定を偏らせます。元の飽和から本来の比率は復元できず、ピンク色だけで原因を断定できません。色行列、Gamma、高輝度復元はありません。画面/PNG は効果を含み、DN、元統計、RAW/Remosaic/RGB48 はゲインを含みません。"
          ]
        ]
      ],
      "display-exposure": [
        "表示露出と最終マッピング",
        "EV、表示範囲、WB を同一式で扱い、表示クリップと元の飽和を区別します。",
        [
          [
            "EV の意味と範囲",
            "全体倍率 E=2^EV で、+1 EV は 2 倍、−1 EV は 0.5 倍です。-8.0～+8.0、刻み 0.1、全モードに適用します。撮影露出、センサー電荷、元データは変えず、Gamma、局所トーンマッピング、自動コントラストも行いません。"
          ],
          [
            "最終式の記号",
            "D_c は offset と選択した再構成/集約後の 16-bit DN、L/U は表示黒点/白点、k_c は適用 WB 有効ゲインで、非対応時は 1 です。L を引き、k_c、2^EV、U−L を統合してからクリップし、最後に画面/PNG バイトへ丸めます。欠損は式に数値として入れません。"
          ],
          [
            "白点より上の信号と飽和",
            "最初に D_c を U へ切らず、8-bit 化後に明るくしません。負 EV は DN タイルに残る白点以上の信号を表示できます。元の飽和や offset 時の上下限で失った情報は戻らず、最終表示クリップとは別です。"
          ],
          [
            "12-bit の例",
            "初期範囲 [0,4095]、中性 WB で D=1024 は 0、+1、−1 EV で約 64、128、32 です。白点 1000、D=2000 は 0 EV で 255、−2 EV で約 128 となり、元の 12-bit 飽和を意味しません。"
          ],
          [
            "精度、負荷、リセット",
            "統合有効ゲインが全て 1 なら下の整数丸めで中性表示のバイト互換性を保ち、他は統合後に量子化します。EV、範囲、R/B は再描画だけで、DN の再デコード/再転送はしません。表示リセットは 0 EV と初期範囲に戻し、offset/WB は保ちます。PNG/クリップボードは EV を含み、DN、元統計、データ出力は含みません。"
          ]
        ]
      ]
    },
    "formulaLabels": {
      "pipeline": [],
      "preview-offset": [
        "有効サンプルのプレビューオフセット"
      ],
      "display-range": [
        "有効表示範囲",
        "離散百分位"
      ],
      "white-balance": [
        "色平均と推定ゲイン",
        "完全ブロックのサンプル受入条件",
        "共通輝度補償"
      ],
      "display-exposure": [
        "統合ゲインによる最終出力",
        "有効ゲイン 1 の整数互換経路"
      ]
    }
  },
  "es": {
    "level": [
      "Introducción",
      "Avanzado"
    ],
    "minutes": "Unos {n} min",
    "related": "Lecturas relacionadas",
    "lod": "Teselas, LOD y captura de vista previa",
    "intro": "Leer en orden de procesamiento",
    "introText": "Empiece por el flujo general y continúe con desplazamiento, reconstrucción, rango, balance de blancos y exposición. Teselas y LOD tienen su propio artículo. Vista previa, estadísticas originales y exportación siguen rutas distintas.",
    "headers": [
      "Ruta",
      "Entrada y procesamiento",
      "Significado del resultado"
    ],
    "branches": [
      [
        "Pantalla / PNG / portapapeles",
        "DN original → desplazamiento global → reconstrucción o agregación por modo → rango, balance aplicable y EV → 8-bit.",
        "Refleja la vista actual. La captura de pantalla incluye superposiciones; la vista completa usa un LOD de lado mayor no superior a 4096 px."
      ],
      [
        "Píxeles originales / estadísticas",
        "Lee directamente DN CFA originales L0 del fotograma; las estadísticas usan ROI o fotograma completo.",
        "Sin desplazamiento, puntos negro/blanco, balance ni EV; no se deducen valores de la vista previa o LOD."
      ],
      [
        "Exportación RAW / Remosaic Bayer / RGB48",
        "Parte del original y aplica recorte, reorganización/reconstrucción, profundidad y Packing seleccionados.",
        "No aplica los cuatro ajustes de vista previa. Conserva reglas de exportación y relleno; RGB48 contiene DN sin ajuste de color de visualización."
      ]
    ],
    "pages": {
      "pipeline": [
        "Flujo de procesamiento de imagen",
        "Siga los bytes hasta la pantalla y separe estadísticas originales y exportación.",
        [
          [
            "Decodificar DN y validez",
            "Localice el fotograma con dimensiones, desplazamiento de cabecera y pasos de fila/fotograma. Decodifique Packing, orden de bytes, profundidad y alineación de bits; CFA/Phase identifica colores. La falta de bytes crea una muestra ausente: DN válidos 0 y 65535 no son marcadores de ausencia."
          ],
          [
            "Desplazamiento previo a la reconstrucción",
            "Solo la vista previa suma el desplazamiento global a cada muestra válida y limita al rango de la profundidad actual. Se realiza antes de Remosaic, Demosaic y toda agregación LOD; no es una suma a la imagen RGB final."
          ],
          [
            "Reconstruir o agregar según el modo",
            "Bayer usa Demosaic bilineal; Quad CFA aplica primero Remosaic configurado. RAW/CFA conserva sitios y MONO no reconstruye color. L0 reconstruye RGB por píxel; la vista RGB reducida promedia muestras de color de su área directamente, sin crear todo el RGB L0 antes de reducirlo."
          ],
          [
            "Combinar el mapeo antes de recortar",
            "Desde teselas DN de 16 bits se resta el punto negro y se combinan amplitud, ganancia efectiva de balance y 2^EV. Solo al final se limita a 0–1 y cuantiza una vez a 8-bit; no son tres filtros de 8-bit sucesivos. El balance solo afecta a Demosaic/R/G/B de color."
          ],
          [
            "Mostrar y capturar la vista previa",
            "Pantalla, PNG visible/completo y portapapeles reflejan ajustes de visualización. Fondo, datos ausentes, ROI/rejilla y texto se superponen con sus propias reglas y no se multiplican como señal del sensor. Otras rutas se detallan abajo."
          ],
          [
            "Orden de ajuste recomendado",
            "Compruebe disposición y CFA. Si procede, reste negro común con el desplazamiento y elija puntos negro/blanco o P1–P99. Estime el balance en una región neutra o ajústelo manualmente; termine con EV. Cambiar desplazamiento o negro altera la siguiente estimación, pero conserva ganancias aplicadas: vuelva a estimar si hace falta."
          ],
          [
            "Valores de píxel y alcance",
            "DN originales y estadísticas describen la fuente. Valores Remosaic/RGB reconstruido incluyen desplazamiento, pero no balance/EV de pantalla. LOD es una aproximación visual, no una medida L0 exacta. eRAW muestra RAW de forma explicable; no añade un ISP completo con calibración de color, Gamma, reducción de ruido, enfoque o reconstrucción de altas luces."
          ]
        ]
      ],
      "preview-offset": [
        "Desplazamiento global y nivel negro manual",
        "Sume una constante con signo a DN válidos y distinga el límite del punto negro de pantalla.",
        [
          [
            "Control y unidad",
            "Un único campo, sin botón de reinicio separado. Enteros -65535–65535, inicial 0; introduzca 0 para quitarlo. Enter o pérdida de foco confirma; la rueda vertical normal con foco avanza 1 DN. Vacío/inválido restaura el último valor válido. Admite MONO, Bayer y Quad CFA."
          ],
          [
            "Suma antes de reconstruir",
            "Sea x el DN original, o el desplazamiento, d la profundidad y F=2^d−1 el máximo. Aplique la fórmula solo a muestras válidas antes de reorganizar, interpolar o agregar. Lo ausente sigue ausente, sin rellenarlo con cero ni reescribir el archivo."
          ],
          [
            "Ejemplo y límites irreversibles",
            "Con 12-bit F=4095: 100 más -64 da 36; 20 más -64 se limita a 0; 4000 más 200 a 4095. La información perdida al limitar no se recupera. Un desplazamiento negativo tampoco recupera altas luces ya saturadas en la fuente."
          ],
          [
            "Relación con el punto negro",
            "El desplazamiento precede a la reconstrucción; el negro de pantalla se resta después de reconstruir/agregar. Usar ambos resta dos veces. El límite anterior a la reconstrucción impide sustituirlos en general. Cambiar desplazamiento no reescribe negro/blanco, EV o R/B."
          ],
          [
            "Efecto en estimaciones",
            "P1–P99 examina CFA L0 desplazado de todo el fotograma. El balance usa CFA desplazado y resta el negro de pantalla; excluye tanto saturación original como nuevas muestras oscuras/recortadas. Las estadísticas siguen usando DN original: la diferencia corresponde a su finalidad."
          ],
          [
            "Sesión, datos y coste",
            "Persiste al cambiar archivo, cerrar/abrir, fotograma, modo o formato; reiniciar devuelve 0. La profundidad no convierte sus unidades DN. Reconstruye teselas visibles e invalida muestreo, estimaciones, respuestas de píxel y capturas antiguas. Conserva ROI, vista y balance aplicado; no cambia estadísticas originales ni exportación RAW/Remosaic/RGB48."
          ]
        ]
      ],
      "display-range": [
        "Ventana de visualización y normalización",
        "Elija negro/blanco manualmente o una vez mediante P1–P99 del fotograma completo.",
        [
          [
            "Negro, blanco y amplitud",
            "Puntos L/U con 0≤L<U≤F, iniciales L=0 y U=F. Señales bajo L se anulan al mostrar; U−L fija la escala. El blanco de pantalla no identifica saturación original. Todos los modos comparten ventana."
          ],
          [
            "Qué lee P1–P99",
            "Examina exactamente cada DN CFA L0 válido tras desplazamiento en el fotograma completo y crea un histograma All. Lo ausente se cuenta pero no entra en percentiles. No usa ROI, Demosaic RGB, balance, EV o teselas reducidas. All cuenta sitios CFA reales, sin neutralizar R/G/B."
          ],
          [
            "Percentiles discretos",
            "Para n muestras, rango de base cero r_q=floor((n−1)q/100); Q_q es el primer DN cuya cuenta acumulada supera ese rango. Sin interpolación ni cubetas gráficas. P1/P99 pasan a L/U; estadísticas completas y gráficos son tareas independientes."
          ],
          [
            "Alternativa y conservación",
            "Si P1=P99, pruebe Min/Max. Sin amplitud o con fotograma totalmente ausente, conserva ventana e informa del fallo. Es una acción única, sin seguir fotogramas posteriores. Resultados tardíos de archivo, fotograma, desplazamiento o rango manual antiguos no sobrescriben el nuevo estado."
          ],
          [
            "Relación con otros ajustes",
            "Fije desplazamiento antes del rango. El negro cambia el cero de la siguiente estimación de balance; el blanco solo la amplitud visual. Normalizar no reescribe R/B ni EV aplicados. Se combinan antes de recortar, por lo que EV negativo permite ver señal sobre el blanco si la fuente no está saturada."
          ],
          [
            "Ejemplo y reinicio",
            "Con enteros 0–100, n=101, P1=1, P99=99: ventana [1,99]. Comprime extremos visibles sin borrar muestras. Reinicio junto a normalización restaura ventana inicial y 0 EV, conservando desplazamiento y balance. Cambiar ventana solo redibuja, sin decodificar ni cambiar estadísticas/exportación."
          ]
        ]
      ],
      "white-balance": [
        "Balance de blancos y estimación única",
        "Estime relaciones desde CFA sin ajustes de pantalla y comprenda la compensación común.",
        [
          [
            "Ganancias y modos",
            "R/B 0.01–16, paso 0.001 y tres decimales; G=1 es referencia de proporción. Confirme con Enter, pérdida de foco o rueda enfocada; vacío/inválido conserva valor previo. Solo Demosaic y R/G/B reconstruidos de color aplican ganancias. RAW/CFA/Remosaic/MONO no las aplican ni borran los valores guardados."
          ],
          [
            "Conservación y reinicio independiente",
            "Archivo, cerrar/abrir, fotograma, modo, profundidad y CFA/Phase conservan R/B. Solo reinicio del balance o aplicación devuelve 1. Cambios de archivo, fotograma, desplazamiento, ROI, negro, formato o edición manual invalidan tareas pendientes sin borrar resultados aplicados."
          ],
          [
            "Muestreo puntual y región",
            "Pulse sobre gris/blanco neutro para tomar unos 32×32 píxeles originales cercanos dentro de la imagen. Arrastrar no confirma; Esc, clic derecho o pulsar el selector de nuevo cancela sin cambiar ROI. La estimación única usa ROI si existe; de lo contrario, todo el fotograma. No es balance automático continuo."
          ],
          [
            "Mundo gris y correspondencia espacial",
            "Lee CFA L0 desplazado antes de balance/EV y resta negro de pantalla. CFA/Phase identifica canales; Gr/Gb se combinan por cuentas válidas. Muestrea uniformemente periodos completos Bayer 2×2 o Quad 4×4, máximo 1,048,576 píxeles; omite periodos incompletos de los bordes. Calcula relaciones de medias y redondea a tres decimales."
          ],
          [
            "Excluir bloques poco fiables",
            "Un solo valor ausente, original próximo a negro/saturación o desplazado próximo al negro/máximo descarta todo el bloque y mantiene regiones de canal iguales. En la fórmula, x es original y p ajustado; todas las muestras deben pasar. Exige 4 bloques válidos como mínimo, medias positivas y ganancias permitidas; el fallo conserva las anteriores."
          ],
          [
            "Por qué puede oscurecer",
            "Multiplica g=(R,1,B) por h=1/max(R,1,B) para obtener k. R/G/B individuales usan k correspondiente tanto en color como gris. Medias (100,200,50) dan R=2, B=4, h=0.25 y ganancias (0.5,0.25,1): todas quedan en 50. Depende solo de ganancias, no del contenido; ajuste EV después si lo necesita."
          ],
          [
            "Saturación, dominantes y datos",
            "Mundo gris necesita distribución neutra adecuada. Escenas monocolor, luz coloreada o negros no uniformes sesgan la estimación. Canales saturados no recuperan proporciones verdaderas; un tono rosa no basta para diagnosticar la causa. No hay matriz de color, Gamma ni recuperación de luces. Pantalla/PNG incluyen efecto; DN, estadísticas originales y RAW/Remosaic/RGB48 no multiplican ganancias."
          ]
        ]
      ],
      "display-exposure": [
        "Exposición de pantalla y mapeo final",
        "Combine EV, rango y balance en una fórmula, separando recorte visible y saturación original.",
        [
          [
            "EV y rango",
            "Multiplicador global E=2^EV: +1 EV duplica señal y −1 EV la divide por dos. Rango -8.0–+8.0, paso 0.1, en todos los modos. No cambia exposición de captura, carga del sensor o fuente, ni añade Gamma, mapeo local de tonos o contraste adaptativo."
          ],
          [
            "Símbolos del mapeo final",
            "D_c es DN de 16 bits tras desplazamiento y reconstrucción/agregación elegida; L/U son negro/blanco; k_c la ganancia efectiva aplicable, o 1. Resta L, combina k_c, 2^EV y U−L, y solo al final recorta y redondea a byte de pantalla/PNG. Los estados ausentes no entran como números."
          ],
          [
            "Sobre el blanco y saturación real",
            "D_c no se limita primero a U ni se convierte a 8-bit antes de aclararlo. EV negativo revela señales conservadas en teselas por encima del blanco. Saturación original y recorte por desplazamiento son irreversibles y distintos del recorte final visible."
          ],
          [
            "Ejemplo de 12-bit",
            "En [0,4095] y balance neutro, D=1024 produce aproximadamente 64, 128 y 32 con 0, +1 y −1 EV. Con blanco 1000, D=2000 muestra 255 a 0 EV y unos 128 a −2 EV, sin implicar saturación de la fuente de 12 bits."
          ],
          [
            "Precisión, coste y reinicio",
            "Si todas las ganancias combinadas son 1, usa el redondeo entero inferior para preservar compatibilidad byte a byte; en otros casos cuantiza al final. EV, ventana y R/B solo redibujan, sin decodificar ni volver a cargar teselas DN. Reinicio visual restaura 0 EV y ventana inicial, conservando desplazamiento/balance. PNG/portapapeles incluye EV; DN, estadísticas y exportaciones no."
          ]
        ]
      ]
    },
    "formulaLabels": {
      "pipeline": [],
      "preview-offset": [
        "Desplazamiento de muestras válidas"
      ],
      "display-range": [
        "Ventana válida",
        "Percentiles discretos"
      ],
      "white-balance": [
        "Medias y ganancias estimadas",
        "Aceptación por muestra en bloques completos",
        "Compensación común de brillo"
      ],
      "display-exposure": [
        "Salida con ganancias combinadas",
        "Compatibilidad entera con ganancia unitaria"
      ]
    }
  },
  "fr": {
    "level": [
      "Initiation",
      "Avancé"
    ],
    "minutes": "Environ {n} min",
    "related": "Poursuivre la lecture",
    "lod": "Tuiles, LOD et capture de l’aperçu",
    "intro": "Lire dans l’ordre du traitement",
    "introText": "Commencez par le pipeline, puis le décalage global, la reconstruction, la plage, la balance des blancs et l’exposition. Tuiles et LOD ont leur propre article. Aperçu, statistiques originales et exports suivent des voies distinctes.",
    "headers": [
      "Voie",
      "Entrée et traitement",
      "Sens du résultat"
    ],
    "branches": [
      [
        "Écran / PNG / presse-papiers",
        "DN source → décalage global → reconstruction ou agrégation par mode → plage, balance applicable et EV → 8-bit.",
        "Reflète l’affichage actuel. La capture visible inclut les superpositions ; l’aperçu complet utilise un LOD dont le grand côté ne dépasse pas 4096 px."
      ],
      [
        "Pixels originaux / statistiques",
        "Lit directement les DN CFA L0 de l’image courante ; les statistiques utilisent le ROI ou l’image entière.",
        "Sans décalage, points noir/blanc, balance ou EV, et sans déduire les valeurs de l’aperçu/LOD."
      ],
      [
        "Export RAW / Remosaic Bayer / RGB48",
        "Part de la source et applique recadrage, réorganisation/reconstruction, profondeur et Packing choisis.",
        "Aucun des quatre réglages d’aperçu. Les règles d’export/remplissage restent valables ; RGB48 contient des DN sans réglage de couleur d’affichage."
      ]
    ],
    "pages": {
      "pipeline": [
        "Vue d’ensemble du pipeline d’image",
        "Suivez les octets jusqu’à l’écran et distinguez statistiques originales et export de données.",
        [
          [
            "Décoder les DN et leur validité",
            "Localisez l’image avec dimensions, décalage d’en-tête et pas de ligne/image. Décodez Packing, ordre des octets, profondeur et alignement des bits ; CFA/Phase identifie les sites colorés. Des octets absents donnent un échantillon manquant : les DN valides 0 et 65535 ne sont pas des marqueurs."
          ],
          [
            "Décalage avant reconstruction",
            "Seule la voie d’aperçu ajoute le décalage à chaque échantillon valide et limite à la pleine échelle courante. Cela précède Remosaic, Demosaic et toute agrégation LOD ; ce n’est pas une addition à l’image RGB finale."
          ],
          [
            "Reconstruire ou agréger selon le mode",
            "Bayer utilise Demosaic bilinéaire ; Quad CFA applique d’abord Remosaic configuré. RAW/CFA préserve les sites, MONO ne reconstruit pas la couleur. L0 reconstruit RGB par pixel ; l’aperçu RGB réduit moyenne directement les échantillons par couleur, sans construire tout le RGB L0 avant réduction."
          ],
          [
            "Combiner l’affichage avant écrêtage",
            "Les tuiles DN 16 bits passent au rendu : soustraire le noir, combiner étendue, gain effectif de balance et 2^EV, puis écrêter à 0–1 et quantifier une seule fois en 8-bit. Il ne s’agit pas de trois filtres 8-bit successifs. La balance ne concerne que Demosaic/R/G/B couleur."
          ],
          [
            "Afficher et capturer l’aperçu",
            "Écran, PNG visible/complet et presse-papiers reflètent les réglages. Fond, données manquantes, ROI/grille et texte suivent leurs propres superpositions sans être multipliés comme signal du capteur. Les autres voies figurent dans le tableau."
          ],
          [
            "Ordre de réglage conseillé",
            "Vérifiez disposition et CFA. Si nécessaire, soustrayez le noir commun par décalage, puis réglez noir/blanc ou P1–P99. Estimez la balance sur une région neutre ou réglez-la manuellement ; terminez par EV. Changer décalage/noir modifie l’entrée de la prochaine estimation mais conserve les gains appliqués : réestimez au besoin."
          ],
          [
            "Valeurs et portée de l’outil",
            "DN originaux et statistiques décrivent la source. Les valeurs Remosaic/RGB reconstruites incluent le décalage, sans balance/EV d’affichage. LOD est une approximation visuelle, pas une mesure L0 exacte. eRAW vise une lecture explicable du RAW, sans ISP complet : étalonnage couleur, Gamma, débruitage, accentuation ou reconstruction des hautes lumières."
          ]
        ]
      ],
      "preview-offset": [
        "Décalage global et niveau noir manuel",
        "Ajoutez une constante signée aux DN valides et distinguez écrêtage et point noir d’affichage.",
        [
          [
            "Commande et unité",
            "Un seul champ, sans bouton de réinitialisation distinct. Entiers -65535–65535, valeur initiale 0 ; entrez 0 pour annuler. Entrée ou perte du focus valide, molette verticale ordinaire avec focus par pas de 1 DN. Vide/invalide restaure la dernière valeur valide. MONO, Bayer et Quad CFA sont pris en charge."
          ],
          [
            "Addition avant reconstruction",
            "Soient x le DN source, o le décalage, d la profondeur et F=2^d−1 la pleine échelle. La formule ne s’applique qu’aux échantillons valides, avant réorganisation, interpolation ou agrégation. Les manquants ne deviennent pas zéro et le fichier source n’est pas réécrit."
          ],
          [
            "Exemple et écrêtage irréversible",
            "En 12-bit, F=4095 : 100 plus -64 donne 36 ; 20 plus -64 est limité à 0 ; 4000 plus 200 à 4095. L’information perdue aux limites ne revient pas. Un décalage négatif ne restaure pas les lumières déjà saturées dans la source."
          ],
          [
            "Rapport au point noir",
            "Le décalage précède la reconstruction ; le noir d’affichage est soustrait après reconstruction/agrégation. Les deux soustractions se cumulent. L’écrêtage préalable empêche leur interchangeabilité générale. Changer le décalage ne réécrit ni noir/blanc, ni EV, ni R/B."
          ],
          [
            "Effet sur les estimations",
            "P1–P99 lit le CFA L0 décalé de l’image entière. La balance lit aussi le CFA décalé et soustrait le noir d’affichage ; elle rejette saturation originale et nouveaux échantillons sombres/écrêtés. Les statistiques utilisent toujours les DN originaux : leur différence correspond à des usages différents."
          ],
          [
            "Session, données et coût",
            "Conservé entre fichiers, fermeture/ouverture, images, modes et formats ; redémarrer restaure 0. La profondeur ne convertit pas ses unités DN. Il reconstruit les tuiles visibles et invalide prélèvements, estimations, réponses de pixel et captures obsolètes. ROI, vue et balance appliquée persistent ; statistiques et exports RAW/Remosaic/RGB48 restent inchangés."
          ]
        ]
      ],
      "display-range": [
        "Fenêtre d’affichage et normalisation",
        "Choisissez noir/blanc manuellement ou une fois par P1–P99 sur l’image entière.",
        [
          [
            "Noir, blanc et étendue",
            "Les points L/U vérifient 0≤L<U≤F, initialement L=0 et U=F. Le signal sous L devient nul au rendu ; U−L fixe l’échelle de luminosité. Le blanc d’affichage ne signifie pas saturation source. Tous les modes partagent cette fenêtre."
          ],
          [
            "Ce que lit P1–P99",
            "Parcourt exactement chaque DN CFA L0 valide après décalage dans l’image entière et construit l’histogramme All. Les manquants sont comptés, pas inclus aux percentiles. Ni ROI, RGB Demosaic, balance, EV, ni tuiles réduites. All compte les sites CFA réels sans neutraliser R/G/B."
          ],
          [
            "Percentiles discrets",
            "Pour n échantillons, rang commençant à zéro r_q=floor((n−1)q/100) ; Q_q est le premier DN dont l’effectif cumulé dépasse ce rang. Sans interpolation ni classes graphiques. P1/P99 deviennent L/U ; statistiques complètes et graphiques gardent des tâches distinctes."
          ],
          [
            "Repli et conservation",
            "Si P1=P99, essayer Min/Max. Sans étendue ou si tout manque, conserver la fenêtre et signaler l’impossibilité. C’est une action ponctuelle, sans suivi des images suivantes. Les résultats tardifs d’un ancien fichier, image, décalage ou réglage manuel ne remplacent pas l’état récent."
          ],
          [
            "Avec les autres réglages",
            "Fixez le décalage avant la plage. Le noir change le zéro de la prochaine estimation de balance ; le blanc seulement l’étendue d’affichage. La normalisation ne réécrit pas R/B ou EV appliqués. Les réglages sont combinés avant écrêtage : EV négatif révèle les signaux au-delà du blanc si la source reste non saturée."
          ],
          [
            "Exemple et réinitialisation",
            "Avec les entiers 0–100 : n=101, P1=1, P99=99, fenêtre [1,99]. Les extrêmes visibles sont comprimés sans supprimer les données. Réinitialiser près de la normalisation restaure la fenêtre initiale et 0 EV, conservant décalage et balance. Le changement redessine sans décoder et sans modifier statistiques/exports."
          ]
        ]
      ],
      "white-balance": [
        "Balance des blancs et estimation ponctuelle",
        "Estimez les rapports depuis le CFA non ajusté pour l’écran et comprenez la compensation commune.",
        [
          [
            "Gains manuels et modes",
            "R/B 0.01–16, pas 0.001, trois décimales ; G=1 est la référence de rapport. Entrée, perte du focus ou molette avec focus valide ; vide/invalide revient à la valeur précédente. Seuls Demosaic couleur et R/G/B reconstruits appliquent les gains. RAW/CFA/Remosaic/MONO ne les appliquent ni ne les effacent."
          ],
          [
            "Conservation et remise à zéro indépendante",
            "Fichier, fermeture/ouverture, image, mode, profondeur et CFA/Phase conservent R/B. Seule la remise à zéro propre à la balance ou le redémarrage rétablit 1. Fichier, image, décalage, ROI, noir, format ou édition manuelle invalident les tâches en attente sans effacer les résultats appliqués."
          ],
          [
            "Prélèvement et région automatique",
            "Un clic gauche sur gris/blanc neutre utilise environ 32×32 pixels source voisins, dans les limites de l’image. Glisser ne valide pas ; Échap, clic droit ou nouveau clic sur l’outil annule sans changer ROI. L’estimation ponctuelle utilise le ROI, sinon l’image entière ; ce n’est pas une balance automatique continue."
          ],
          [
            "Monde gris et correspondance spatiale",
            "Lit CFA L0 décalé avant balance/EV, puis soustrait le noir. CFA/Phase classe les canaux ; Gr/Gb sont réunis selon leurs effectifs valides. Échantillonne uniformément des périodes Bayer 2×2 ou Quad 4×4 complètes, au plus 1,048,576 pixels ; les périodes de bord incomplètes sont ignorées. Les rapports de moyennes sont arrondis à trois décimales."
          ],
          [
            "Rejet des blocs peu fiables",
            "Un seul échantillon manquant, source proche du noir/saturé ou valeur décalée proche du noir/plafond rejette tout le bloc et préserve la correspondance spatiale. Dans la formule, x est original et p ajusté ; chaque échantillon doit passer. Au moins 4 blocs valides, des moyennes positives et des gains autorisés sont requis ; sinon les anciens gains restent."
          ],
          [
            "Pourquoi l’aperçu peut s’assombrir",
            "Multipliez g=(R,1,B) par h=1/max(R,1,B) pour obtenir k. Les vues R/G/B couleur ou gris utilisent leur k. Des moyennes (100,200,50) donnent R=2, B=4, h=0.25, gains (0.5,0.25,1) : toutes deviennent 50. La compensation dépend des gains seuls ; ajustez EV ensuite au besoin."
          ],
          [
            "Saturation, dominante et données",
            "Le monde gris suppose une distribution neutre adaptée. Scène monochrome, lumière colorée ou noir non uniforme biaisent l’estimation. Les canaux saturés ne retrouvent pas leurs rapports réels ; une dominante rose seule ne diagnostique pas la cause. Pas de matrice couleur, Gamma ni récupération des lumières. Écran/PNG reflètent les gains ; DN, statistiques originales et RAW/Remosaic/RGB48 ne les multiplient pas."
          ]
        ]
      ],
      "display-exposure": [
        "Exposition d’affichage et mappage final",
        "Combinez EV, plage et balance dans une formule et distinguez écrêtage visible et saturation source.",
        [
          [
            "EV et sa plage",
            "Multiplicateur global E=2^EV : +1 EV double le signal, −1 EV le divise par deux. Plage -8.0–+8.0, pas 0.1, tous modes. Ne change ni exposition de prise de vue, ni charge du capteur, ni source, et n’ajoute pas Gamma, mappage local ou contraste adaptatif."
          ],
          [
            "Symboles du mappage final",
            "D_c est le DN 16 bits après décalage et reconstruction/agrégation choisie ; L/U sont noir/blanc ; k_c est le gain effectif de balance applicable, sinon 1. Soustraire L, combiner k_c, 2^EV et U−L, puis écrêter et arrondir une fois en octet écran/PNG. Les états manquants ne sont pas des nombres de la formule."
          ],
          [
            "Au-delà du blanc et saturation réelle",
            "D_c n’est pas préalablement limité à U ni converti en 8-bit avant éclaircissement. EV négatif révèle les signaux conservés au-delà du blanc dans les tuiles. La saturation source et l’écrêtage par décalage sont irréversibles et distincts du dernier écrêtage d’affichage."
          ],
          [
            "Exemple 12-bit",
            "Avec [0,4095] et balance neutre, D=1024 donne environ 64, 128, 32 à 0, +1, −1 EV. Avec blanc 1000, D=2000 donne 255 à 0 EV et environ 128 à −2 EV, sans impliquer une saturation de la source 12 bits."
          ],
          [
            "Précision, coût et remise à zéro",
            "Si tous les gains combinés valent 1, le chemin entier ci-dessous conserve la compatibilité octet par octet ; sinon la quantification suit leur combinaison. EV, plage et R/B redessinent sans redécodage ni rechargement des tuiles DN. La remise à zéro d’affichage rétablit 0 EV et la plage initiale en gardant décalage/balance. PNG/presse-papiers contient EV, pas DN, statistiques ou exports."
          ]
        ]
      ]
    },
    "formulaLabels": {
      "pipeline": [],
      "preview-offset": [
        "Décalage des échantillons valides"
      ],
      "display-range": [
        "Fenêtre valide",
        "Percentiles discrets"
      ],
      "white-balance": [
        "Moyennes et gains estimés",
        "Acceptation dans les blocs complets",
        "Compensation commune de luminosité"
      ],
      "display-exposure": [
        "Sortie avec gains combinés",
        "Compatibilité entière au gain unitaire"
      ]
    }
  },
  "de": {
    "level": [
      "Einstieg",
      "Fortgeschritten"
    ],
    "minutes": "Etwa {n} Min.",
    "related": "Weiterlesen",
    "lod": "Kacheln, LOD und Vorschauaufnahmen",
    "intro": "In Verarbeitungsreihenfolge lesen",
    "introText": "Beginnen Sie mit der Pipeline, dann folgen Gesamtversatz, Rekonstruktion, Anzeigebereich, Weißabgleich und Belichtung. Kacheln und LOD stehen in einem eigenen Artikel. Vorschau, Originalstatistik und Datenexport haben getrennte Datenwege.",
    "headers": [
      "Datenweg",
      "Eingabe und Verarbeitung",
      "Bedeutung des Ergebnisses"
    ],
    "branches": [
      [
        "Bildschirm / PNG / Bildzwischenablage",
        "Quell-DN → Gesamtversatz → Rekonstruktion/Aggregation je Modus → Anzeigefenster, anwendbarer Weißabgleich und EV → 8-bit.",
        "Zeigt aktuelle Einstellungen. Bildschirmaufnahme enthält Einblendungen; vollständige Vorschau nutzt einen LOD mit längster Kante bis 4096 px."
      ],
      [
        "Originalpixel / Bildstatistik",
        "Liest aktuelle L0-Quell-CFA-DN direkt; Statistik verwendet ROI oder Vollbild.",
        "Ohne Versatz, Schwarz-/Weißpunkt, Weißabgleich oder EV; keine Rückrechnung aus Vorschau/LOD."
      ],
      [
        "RAW / Remosaic Bayer / RGB48-Export",
        "Verwendet Quelldaten mit gewähltem Zuschnitt, Umordnung/Rekonstruktion, Bittiefen- und Packing-Konvertierung.",
        "Keiner der vier Vorschauregler wird angewandt. Bestehende Export-/Fehlwertregeln bleiben; RGB48 enthält DN ohne Anzeigefarbkorrektur."
      ]
    ],
    "pages": {
      "pipeline": [
        "Überblick über die Bildpipeline",
        "Verfolgen Sie Bytes bis zur Anzeige und trennen Sie Originalstatistik und Datenexport.",
        [
          [
            "Quell-DN und Gültigkeit dekodieren",
            "Abmessungen, Header-Versatz sowie Zeilen-/Frame-Schritte bestimmen die Position. Packing, Bytefolge, Bittiefe und effektive Bitlage dekodieren die Werte; CFA/Phase ordnet Farbstellen zu. Fehlende Quellbytes ergeben fehlende Samples: gültige DN 0 und 65535 sind keine Fehlwertmarker."
          ],
          [
            "Vorschauversatz vor der Rekonstruktion",
            "Nur der Vorschauweg addiert den Gesamtversatz zu gültigen Quellsamples und begrenzt auf die aktuelle Bittiefe. Dies geschieht vor Remosaic, Demosaic und jeder LOD-Aggregation, nicht als Addition auf das fertige RGB-Bild."
          ],
          [
            "Je Modus rekonstruieren oder aggregieren",
            "Bayer nutzt bilineares Demosaic, Quad CFA zunächst das gewählte Remosaic. RAW/CFA behält Farbpositionen; MONO rekonstruiert keine Farbe. L0 rekonstruiert RGB pro Pixel. Verkleinerte RGB-Vorschauen mitteln Farbwerte direkt im Quellbereich, statt zuerst volles L0-RGB zu erzeugen und zu verkleinern."
          ],
          [
            "Anzeigerechnung vor dem Begrenzen kombinieren",
            "Von 16-Bit-DN-Kacheln wird der Anzeigeschwarzpunkt abgezogen; Spanne, effektiver Weißabgleich und 2^EV werden gemeinsam berechnet. Erst danach folgen Begrenzung auf 0–1 und einmalige 8-bit-Quantisierung. Es sind keine drei aufeinanderfolgenden 8-bit-Filter. Weißabgleich gilt nur für farbiges Demosaic/R/G/B."
          ],
          [
            "Vorschau und Einblendungen ausgeben",
            "Bildschirm, sichtbares/vollständiges PNG und Bildzwischenablage spiegeln Anzeigeregler wider. Hintergrund, Fehlwertdarstellung, ROI/Raster und Text haben eigene Zeichenregeln und werden nicht als Sensorsignal mit Weißabgleich oder EV multipliziert. Weitere Wege stehen in der Tabelle."
          ],
          [
            "Empfohlene Einstellreihenfolge",
            "Zuerst Layout und CFA prüfen. Bei Bedarf gemeinsamen Schwarzwert durch Versatz abziehen, dann Schwarz-/Weißpunkt oder P1–P99 wählen. Weißabgleich an neutraler Region schätzen oder manuell setzen, zuletzt Helligkeit mit EV einstellen. Versatz-/Schwarzpunktänderungen ändern die nächste Schätzeingabe, lassen angewandte Verstärkungen aber bestehen; bei Bedarf neu schätzen."
          ],
          [
            "Pixelwerte und Aufgabenbereich",
            "Original-DN und Statistik beschreiben die Quelle. Remosaic/rekonstruierte RGB-Werte enthalten den Vorschauversatz, jedoch keinen Anzeigeweißabgleich oder EV. LOD ist eine Vorschauannäherung, keine exakte L0-Messung. eRAW stellt RAW nachvollziehbar dar und ergänzt keinen vollständigen ISP mit Farbkalibrierung, Gamma, Entrauschung, Schärfung oder Lichterrekonstruktion."
          ]
        ]
      ],
      "preview-offset": [
        "Gesamtversatz und manueller Schwarzwert",
        "Addieren Sie einen vorzeichenbehafteten Wert zu gültigen DN und unterscheiden Sie ihn vom Anzeigeschwarzpunkt.",
        [
          [
            "Eingabe und Einheit",
            "Ein Eingabefeld ohne eigene Rücksetztaste. Ganzzahl -65535–65535, Standard 0; 0 hebt den Effekt auf. Enter oder Fokusverlust übernimmt, normales vertikales Rad mit Fokus ändert um 1 DN. Leer/ungültig stellt den letzten gültigen Wert her. MONO, Bayer und Quad CFA werden unterstützt."
          ],
          [
            "Addition vor Vorschaurekonstruktion",
            "x sei Quell-DN, o der Versatz, d die Bittiefe und F=2^d−1 der Vollbereich. Die Formel gilt nur für gültige Samples vor Umordnung, Interpolation oder Aggregation. Fehlendes wird nicht zu Null und die Quelldatei wird nicht geändert."
          ],
          [
            "Beispiel und unwiderrufliche Begrenzung",
            "Bei 12-bit F=4095 wird 100 plus -64 zu 36, 20 plus -64 zu 0 und 4000 plus 200 zu 4095 begrenzt. An Grenzwerten verlorene Information kehrt nicht zurück. Negativer Versatz stellt ursprünglich gesättigte Lichter nicht wieder her."
          ],
          [
            "Bezug zum Anzeigeschwarzpunkt",
            "Versatz wirkt auf Quellsamples vor Rekonstruktion, der Anzeigeschwarzpunkt danach bei der Anzeige. Beide zusammen ziehen zweimal ab. Die frühere Begrenzung verhindert allgemeine Austauschbarkeit. Versatzänderung schreibt Schwarz-/Weißpunkt, EV oder R/B nicht um."
          ],
          [
            "Wirkung auf automatische Schätzung",
            "P1–P99 liest versetztes Vollbild-L0-CFA. Weißabgleich liest ebenfalls versetztes CFA und zieht den Anzeigeschwarzpunkt ab; ursprüngliche Sättigung und neu dunkle/begrenzte Werte werden ausgeschlossen. Bildstatistik verwendet weiterhin Original-DN; unterschiedliche Zahlen dienen unterschiedlichen Zwecken."
          ],
          [
            "Sitzung, Daten und Rechenaufwand",
            "Bleibt über Dateien, Schließen/Öffnen, Frames, Modi und Formate erhalten; Neustart setzt 0. Bittiefenänderung skaliert DN-Einheiten nicht um. Sichtbare Kacheln werden neu aufgebaut, alte Proben, Schätzungen, Pixelantworten und Aufnahmen ungültig. ROI, Ansicht und Weißabgleich bleiben; Originalstatistik und RAW/Remosaic/RGB48-Export bleiben unverändert."
          ]
        ]
      ],
      "display-range": [
        "Anzeigefenster und automatische Normierung",
        "Schwarz-/Weißpunkt manuell oder einmalig über Vollbild-P1–P99 wählen.",
        [
          [
            "Schwarz, Weiß und Spanne",
            "L/U erfüllen 0≤L<U≤F, standardmäßig L=0 und U=F. Unter L wird das Signal bei der finalen Anzeige Null; U−L bestimmt die Helligkeitsskala. Anzeigeweiß bedeutet keine Quellsättigung. Alle Modi teilen das Fenster."
          ],
          [
            "Was P1–P99 liest",
            "Scannt jeden gültigen versetzten L0-CFA-DN des aktuellen Vollbilds exakt und bildet ein All-Histogramm. Fehlwerte werden gezählt, nicht für Perzentile genutzt. ROI, Demosaic-RGB, Weißabgleich, EV und verkleinerte Kacheln sind keine Eingaben. All zählt reale CFA-Stellen ohne R/G/B-Neutralisierung."
          ],
          [
            "Diskrete Perzentile",
            "Für n gültige Werte ist der nullbasierte Rang r_q=floor((n−1)q/100); Q_q ist der erste DN mit kumulierter Anzahl über diesem Rang. Keine Interpolation oder Diagrammbuckets. P1/P99 werden zu L/U; vollständige Statistik und Diagramme sind getrennte Aufgaben."
          ],
          [
            "Rückfall und Beibehalten",
            "Falls P1=P99, Min/Max versuchen. Ohne Spanne oder bei vollständig fehlendem Frame bleiben Werte erhalten und eine Meldung erscheint. Einmalige Einstellung, keine laufende Folgebildanpassung. Verspätete Ergebnisse alter Datei-, Frame-, Versatz- oder manueller Bereichszustände überschreiben keinen neuen Zustand."
          ],
          [
            "Zusammenspiel der Regler",
            "Versatz vor Bereichsschätzung festlegen. Schwarzpunkt ändert den Nullpunkt der nächsten Weißabgleichsschätzung, Weißpunkt nur die Anzeigespanne. Normierung überschreibt weder R/B noch EV. Gemeinsam vor dem Begrenzen berechnet kann negatives EV Signale über Anzeigeweiß zeigen, solange die Quelle ungesättigt ist."
          ],
          [
            "Beispiel und Rücksetzen",
            "Für Ganzzahlen 0–100 gilt n=101, P1=1, P99=99, Fenster [1,99]. Sichtbare Enden werden komprimiert, Quelldaten nicht entfernt. Rücksetzen neben der Normierung stellt Standardfenster und 0 EV her und behält Versatz/Weißabgleich. Bereichsänderung zeichnet nur neu, ohne Dekodierung oder Änderung von Statistik/Export."
          ]
        ]
      ],
      "white-balance": [
        "Anzeigeweißabgleich und Einzelschätzung",
        "Kanalverhältnisse aus unverfärbtem CFA schätzen und gemeinsame Helligkeitskompensation verstehen.",
        [
          [
            "Manuelle Faktoren und Modi",
            "R/B 0.01–16, Schritt 0.001, drei Nachkommastellen; G=1 ist Verhältnisreferenz. Enter, Fokusverlust oder fokussiertes Rad übernimmt, leer/ungültig erhält Vorwert. Nur Farbdemosaic und rekonstruierte R/G/B wenden Faktoren an; RAW/CFA/Remosaic/MONO wenden sie nicht an und löschen sie nicht."
          ],
          [
            "Beibehalten und getrenntes Rücksetzen",
            "Datei, Schließen/Öffnen, Frame, Modus, Bittiefe und CFA/Phase erhalten R/B. Nur eigener Weißabgleichsreset oder Neustart stellt 1 her. Datei, Frame, Versatz, ROI, Schwarzpunkt, Format oder Handänderung verwirft ausstehende Aufgaben, nicht angewandte Werte."
          ],
          [
            "Punktprobe und automatische Region",
            "Linksklick auf neutrales Grau/Weiß verwendet etwa 32×32 benachbarte Quellpixel innerhalb des Bildes. Ziehen übernimmt nicht; Esc, Rechtsklick oder erneutes Betätigen bricht ohne ROI-Änderung ab. Einzelschätzung nutzt ROI, sonst Vollbild; kein kontinuierlicher automatischer Weißabgleich."
          ],
          [
            "Grauwelt und räumliche Zuordnung",
            "Liest versetztes L0-CFA vor Weißabgleich/EV und zieht Anzeige-Schwarz ab. CFA/Phase bestimmt Kanäle; Gr/Gb werden nach gültigen Anzahlen zu G vereinigt. Vollständige Bayer-2×2- oder Quad-4×4-Perioden werden gleichmäßig gewählt, höchstens 1,048,576 Quellpixel; unvollständige Randperioden entfallen. Mittelwertverhältnisse werden auf drei Stellen gerundet."
          ],
          [
            "Unzuverlässige Blöcke verwerfen",
            "Ein fehlendes, ursprünglich fast schwarzes/gesättigtes oder nach Versatz nahe Schwarz/Vollbereich liegendes Sample verwirft den ganzen Block und hält Kanalregionen gleich. x ist Quell-DN, p versetzter DN; jedes Sample muss die Formelbedingungen erfüllen. Mindestens 4 gültige Blöcke, positive Mittel und erlaubte Faktoren sind nötig, sonst bleiben Vorwerte."
          ],
          [
            "Warum das Bild dunkler werden kann",
            "g=(R,1,B) wird mit h=1/max(R,1,B) zu effektivem k multipliziert. Einzelne R/G/B-Farb-/Grausichten nutzen ihr k. Mittel (100,200,50) ergeben R=2, B=4, h=0.25 und (0.5,0.25,1): alle Mittel werden 50. Die Kompensation hängt nur von Faktoren ab, nicht vom Bildinhalt; bei Bedarf anschließend EV ändern."
          ],
          [
            "Sättigung, Farbstich und Daten",
            "Grauwelt benötigt geeignete Neutralverteilung. Einfarbige Szenen, farbiges Licht und ungleiche Schwarzwerte verzerren die Schätzung. Gesättigte Kanäle stellen echte Verhältnisse nicht wieder her; ein Rosastich allein erklärt die Ursache nicht. Keine Farbmatrix, Gamma oder Lichterrettung. Bildschirm/PNG zeigen Faktoren, DN, Originalstatistik und RAW/Remosaic/RGB48 multiplizieren sie nicht."
          ]
        ]
      ],
      "display-exposure": [
        "Anzeigebelichtung und finale Abbildung",
        "EV, Fenster und Weißabgleich gemeinsam berechnen; Anzeigegrenze von Quellsättigung unterscheiden.",
        [
          [
            "EV und Wertebereich",
            "Globaler Faktor E=2^EV: +1 EV verdoppelt, −1 EV halbiert. Bereich -8.0–+8.0, Schritt 0.1, alle Modi. Keine Änderung von Aufnahmebelichtung, Sensorladung oder Quelle; kein Gamma, lokales Tonemapping oder adaptiver Kontrast."
          ],
          [
            "Symbole der finalen Abbildung",
            "D_c ist 16-Bit-Kanal-DN nach Versatz und gewählter Rekonstruktion/Aggregation; L/U sind Schwarz/Weiß, k_c der passende effektive Weißabgleich oder 1. L abziehen, k_c, 2^EV und U−L kombinieren, erst dann auf Bildschirm-/PNG-Byte begrenzen und runden. Fehlende Zustände sind keine Formeleingaben."
          ],
          [
            "Über Anzeigeweiß und echte Sättigung",
            "D_c wird nicht zuerst auf U begrenzt und nicht vor Aufhellung zu 8-bit. Negatives EV kann über Weiß liegende Signale aus DN-Kacheln zeigen. Quellsättigung und bereits durch Versatz begrenzte Informationen sind unwiederbringlich; das ist eine andere Grenze als die finale Anzeige."
          ],
          [
            "12-bit-Beispiel",
            "Bei [0,4095] und neutralem Weißabgleich wird D=1024 bei 0, +1, −1 EV etwa zu 64, 128, 32. Mit Weißpunkt 1000 wird D=2000 bei 0 EV zu 255 und bei −2 EV etwa zu 128; dies bedeutet keine Sättigung der 12-Bit-Quelle."
          ],
          [
            "Präzision, Aufwand und Reset",
            "Sind alle kombinierten Faktoren 1, erhält die folgende Ganzzahlrundung neutrale Bytekompatibilität; sonst wird nach der Kombination quantisiert. EV, Fenster und R/B zeichnen ohne erneutes Dekodieren oder Hochladen von DN-Kacheln neu. Anzeigereset stellt 0 EV und Standardfenster her und behält Versatz/Weißabgleich. PNG/Zwischenablage enthält EV, DN, Originalstatistik und Datenexport nicht."
          ]
        ]
      ]
    },
    "formulaLabels": {
      "pipeline": [],
      "preview-offset": [
        "Vorschauversatz für gültige Samples"
      ],
      "display-range": [
        "Gültiges Anzeigefenster",
        "Diskrete Perzentile"
      ],
      "white-balance": [
        "Kanalmittel und geschätzte Faktoren",
        "Annahmebedingung vollständiger Blöcke",
        "Gemeinsame Helligkeitskompensation"
      ],
      "display-exposure": [
        "Finale Ausgabe kombinierter Faktoren",
        "Ganzzahlkompatibilität bei Faktor eins"
      ]
    }
  }
} as const satisfies Readonly<Record<ResolvedLocale, ProcessingCopy>>;

const FORMULAS: Readonly<Record<ProcessingSectionId, readonly string[]>> = {
  pipeline: [],
  "preview-offset": [String.raw`F=2^d-1,\qquad p=\operatorname{clamp}(x+o,0,F)`],
  "display-range": [
    String.raw`0\le L<U\le F,\qquad S=U-L,\qquad t_c=\frac{\max(D_c-L,0)}{S}`,
    String.raw`r_q=\left\lfloor\frac{(n-1)q}{100}\right\rfloor,\quad Q_q=\min\left\{v:\sum_{j=0}^{v}H_j>r_q\right\},\quad n>0`,
  ],
  "white-balance": [
    String.raw`\mu_c=\frac{\sum_{i\in V_c}(p_i-L)}{|V_c|},\qquad g_R=\frac{\mu_G}{\mu_R},\quad g_G=1,\quad g_B=\frac{\mu_G}{\mu_B}`,
    String.raw`\begin{aligned}m&=\max(1,\lfloor F/1024\rfloor),&T&=F-m\\A&=L+\max(1,\lfloor(F-L)/1024\rfloor)\\m&<x<T,&A&<p<T\end{aligned}`,
    String.raw`h=\frac{1}{\max(g_R,1,g_B)},\qquad k_c=h\,g_c`,
  ],
  "display-exposure": [
    String.raw`P_c=\operatorname{round}\!\left[255\,\operatorname{clamp}\!\left(\frac{\max(D_c-L,0)\,k_c\,2^{EV}}{U-L},0,1\right)\right]`,
    String.raw`k_c\,2^{EV}=1:\quad P_c=\left\lfloor\frac{\min(\max(D_c-L,0),S)\,255+\lfloor S/2\rfloor}{S}\right\rfloor,\quad S=U-L`,
  ],
};

// Copy is plain text; in particular L<U must not be parsed as an HTML tag.
function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function prose(blocks: readonly Block[]): string {
  return blocks.map(([title, text]) => `<div class="help-prose"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p></div>`).join("");
}
function related(copy: ProcessingCopy, current?: ProcessingSectionId): string {
  const links = PROCESSING_SECTION_IDS.filter(id => id !== current)
    .map(id => `<a href="#${id}" data-help-target="${id}">${escapeHtml(copy.pages[id][0])}</a>`);
  links.push(`<a href="#rendering" data-help-target="rendering">${escapeHtml(copy.lod)}</a>`);
  return `<nav class="help-related" aria-label="${escapeHtml(copy.related)}"><strong>${escapeHtml(copy.related)}</strong>${links.join("")}</nav>`;
}
export function processingReadingGuide(locale: ResolvedLocale): string {
  const copy = COPY[locale];
  return `<div class="help-prose" data-help-reading-guide><h3>${escapeHtml(copy.intro)}</h3><p>${escapeHtml(copy.introText)}</p></div>${related(copy)}`;
}

export function createProcessingHelpSections(locale: ResolvedLocale): readonly HelpSection[] {
  const copy: ProcessingCopy = COPY[locale];
  const minutes = [7, 6, 8, 10, 6];
  return PROCESSING_SECTION_IDS.map((id, index) => {
    const [title, summary, blocks] = copy.pages[id];
    const formula = (n: number) => equation(copy.formulaLabels[id][n], FORMULAS[id][n]);
    let body: string;
    if (id === "pipeline") {
      const flow = blocks.slice(0, 5).map(([heading, text], i) => `<article><b>${i + 1}</b><div><h3>${escapeHtml(heading)}</h3><p>${escapeHtml(text)}</p></div></article>`).join("");
      const table = `<div class="help-table-wrap"><table><thead><tr>${copy.headers.map(text => `<th scope="col">${escapeHtml(text)}</th>`).join("")}</tr></thead><tbody>${copy.branches.map(row => `<tr>${row.map(text => `<td>${escapeHtml(text)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      body = `<div class="help-steps help-pipeline-flow" data-help-pipeline>${flow}</div>${table}${prose(blocks.slice(5))}`;
    } else if (id === "preview-offset") {
      body = `<div data-help-preview-offset>${prose(blocks.slice(0, 2))}${formula(0)}${prose(blocks.slice(2))}</div>`;
    } else if (id === "white-balance") {
      body = `<div data-help-white-balance><div data-white-balance-topic="controls">${prose(blocks.slice(0, 2))}</div><div data-white-balance-topic="sampling">${prose(blocks.slice(2, 4))}${formula(0)}${prose(blocks.slice(4, 5))}${formula(1)}</div><div data-white-balance-topic="boundaries">${prose(blocks.slice(5, 6))}${formula(2)}${prose(blocks.slice(6))}</div></div>`;
    } else if (id === "display-range") {
      body = `${prose(blocks.slice(0, 1))}${formula(0)}${prose(blocks.slice(1, 3))}${formula(1)}${prose(blocks.slice(3))}`;
    } else {
      body = `${prose(blocks.slice(0, 2))}${formula(0)}${prose(blocks.slice(2))}${formula(1)}`;
    }
    return { id, group: "processing", kicker: "eRAW · DN", title, summary,
      level: copy.level[index === 0 ? 0 : 1], readingTime: copy.minutes.replace("{n}", String(minutes[index])),
      body: `${body}${related(copy, id)}` };
  });
}
