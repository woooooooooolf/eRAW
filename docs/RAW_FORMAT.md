# RAW 格式与导出语义

整体偏置、显示黑白点、EV 和白平衡均不进入源数据统计或 RAW/Remosaic/RGB48 数据导出。统计始终使用解码后的原始 CFA DN；数据导出仍从原始数据执行既有裁剪、重建及格式转换，详见[预览整体偏置](PREVIEW_OFFSET.md)。

## 描述符

| 字段 | 语义 |
| --- | --- |
| `width` / `height` | 每帧有效像素尺寸；宽度限制为 `1–25000`，高度限制为 `1–20000` |
| `bitDepth` | 有效 DN 位深；Unpacked16 支持 8–16 bit，其余 packing 使用固定位深 |
| `packing` | 像素在文件中的存储方式 |
| `endianness` | Unpacked16 容器的大小端 |
| `bitAlignment` | Unpacked16 容器中的有效位位于 LSB 或 MSB；16 bit 时两者等价 |
| `cfa` | MONO、四种标准 Bayer 或四种 Quad CFA |
| `cfaPhaseX/Y` | Quad CFA 相位偏移，范围 0–3 |
| `rowAlignment` / `rowStride` | 行对齐或显式行字节步长 |
| `frameAlignment` / `frameStride` | 帧对齐或显式帧字节步长 |
| `headerOffset` | 第一帧相对文件起点的字节偏移 |

从本地存储恢复描述符时，所有枚举、整数范围和安全整数约束都会重新校验；非法或旧版本不兼容的字段回退到安全默认值，而不是直接进入后端布局计算。

对齐值、步长和文件头偏移以字节为单位。主窗口提交时将超过 JavaScript 安全整数范围的字节数限制为 9007199254740991，并将实际使用的数值写回输入框。显式步长为 0 时：

```text
rowBytes   = packing 所需的最小有效行字节数
rowStride  = align_up(rowBytes, rowAlignment)
frameBytes = rowStride × height
frameStride = align_up(frameBytes, frameAlignment)
```

空文件或文件头偏移恰好等于文件大小时，GUI 保留文档供调整参数，报告没有可解码帧并禁用导出和自动归一化。偏移超过文件大小时只报告越界。尚有数据但不足整帧时仍可查看部分帧。CLI 预检继续拒绝没有有效帧的输入。

## 存储方式

| Packing | 位深约束 | 组织方式 |
| --- | --- | --- |
| Unpacked8 | 8 bit | 每像素 1 字节 |
| Unpacked16 | 8–16 bit | 每像素 2 字节；支持奇数位深、大小端和 LSB/MSB |
| MIPI RAW10 | 10 bit | 4 像素 / 5 字节 |
| MIPI RAW12 | 12 bit | 2 像素 / 3 字节 |
| MIPI RAW14 | 14 bit | 4 像素 / 7 字节 |

MIPI packing 不是任意连续位流 packing，不能用单一 `packed` 布尔值替代具体格式。

主界面先选择 packing：Unpacked8 与 MIPI RAW10/12/14 会锁定对应位深，并隐藏不参与解码的字节序和有效位位置；Unpacked16 允许选择 8–16 bit，16 bit 时隐藏无实际作用的有效位位置。

## CFA 与处理链

标准 Bayer 为 `RGGB/BGGR/GBRG/GRBG`；Quad CFA 为对应的 `QRGGB/QBGGR/QGBRG/QGRBG`，原始周期为 4×4、每种颜色形成 2×2 同色块。

```mermaid
flowchart LR
    RAW["原始 DN"]
    CFA["原始 CFA 点阵"]
    REM["Remosaic Bayer"]
    DEM["Demosaic RGB"]

    RAW --> CFA
    CFA -->|仅 Quad CFA| REM
    REM --> DEM
    CFA -->|标准 Bayer| DEM
```

Remosaic 只负责重排或同色站点重建，不包含颜色校正。RAW 强度、CFA 点阵、Remosaic、Demosaic 与 R/G/B 通道共用黑点/白点，在各模式生成 DN 后、8-bit 预览量化前执行同一映射，并在最终呈现时应用同一 EV。显示窗口与 EV 不改变源 DN、处理 DN、统计或数据导出。

自动 P1–P99 范围扫描当前整帧经[整体偏置](PREVIEW_OFFSET.md)和限幅后的 L0 All DN，只排除缺失样本。例如 8 bit 的源 DN 255 加上 −64 后以 191 参与范围计算。白平衡估计会另外检查源样本和偏置后的样本，排除接近黑点或饱和的整块。图像统计始终读取源 DN。详见[图像处理流程](IMAGE_PROCESSING.md)。

## 多帧与不完整数据

帧数由文件有效字节数和 `frameStride` 推导，没有独立的固定帧数上限。最后一段不足完整帧时仍作为可尝试的部分帧显示，并产生诊断警告。

读取失败的像素在预览中使用缺失数据纹理表达；查看不会因为单个异常参数立即拒绝整个文档。

## 导出

导出只处理当前帧和所选矩形。选择保存路径时锁定输出参数，取消选择可返回编辑。写入期间按 Esc 或点击“取消导出”会请求停止，并等待实际写入结果。最后一行结束后可能还有帧填充，进度达到 100% 表示文件已提交。

程序先写入同目录临时文件，替换前的取消不会改动现有目标。若已有文件暂存后替换失败，程序会尝试还原原文件。恢复也失败时，错误提示给出保留的备份路径。

| 目标 | 输出语义 |
| --- | --- |
| 原始 CFA | 单通道 RAW；支持裁剪、padding 移除、packing、位深、端序和对齐转换 |
| Remosaic | 单通道标准 Bayer；仅 Quad CFA；使用当前 Remosaic 选项 |
| Demosaic | RGB48 Interleaved；每通道 16-bit，端序可选 |

数值映射支持：

- `Preserve`：保持 DN，超过目标位深时裁剪并统计数量。
- `ScaleFullRange`：从源满量程线性映射到目标满量程。

缺失像素填充值属于最终输出 DN，不再经过上述映射。MONO 使用一个值；彩色 CFA 使用独立的 R、Gb、Gr、B 值。Demosaic 缺失像素使用 R、B 和两个绿色填充值的平均。

裁剪会更新输出 CFA 语义：

- 标准 Bayer 根据裁剪起点切换排列。
- Quad CFA 保持阵列类型并更新 0–3 相位。
- Remosaic 输出报告裁剪后的标准 Bayer。
- Demosaic 输出不再具有 CFA。

## 仅重排的有限区域边界

仅重排的完整单轴域 `[0,N)` 在 `p != 2 && (N+p) mod 4 != 2` 时对置换闭合，二维要求两个轴均满足。可逆性还要求样本可读、无裁剪及有损 DN 映射，不等于原文件字节可逆。

预览保持容错，并区分处理边界和真实源字节缺失；处理导出在创建临时文件前拒绝图像外的重排读取。Remosaic 检查选定输出范围，Demosaic 还检查图像内的 1 像素插值邻域。裁剪按整帧处理后截取，支持范围以整幅源图为准。可显式选择安全内部范围或同色重建，不自动改尺寸或算法；原始 CFA 导出和真实缺失样本填充继续按原契约执行。

## 插值公式的边界

同色双线性先按 CFA 几何选择候选，再排除不可读 DN。退化轴只保留一个权重 1 的点，有效总权重为 0 时缺失。Demosaic 中心通道不可读或目标通道没有有效邻居时返回缺失；任一分量无法重建，整个 RGB 像素按缺失处理。内置七语公式显式记录这些分支。
