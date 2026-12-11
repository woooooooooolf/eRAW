<p align="center">
  <img src="src/assets/eraw-icon.svg" width="96" alt="eRAW 图标">
</p>

<h1 align="center">eRAW</h1>

<p align="center">面向 SoC 与图像传感器适配工作的 RAW 图像查看、诊断与格式转换工具。</p>

<p align="center">
  <a href="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml"><img src="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-2ea44f?style=flat-square" alt="许可证"></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-0078D4?style=flat-square&amp;logo=windows11&amp;logoColor=white" alt="Windows / Linux">
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&amp;logo=tauri&amp;logoColor=white" alt="Tauri 2"></a>
</p>

<p align="center">
  简体中文 · <a href="README.en.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

## 界面预览

![eRAW 简体中文主界面](docs/images/readme-main-zh-CN.png)


## 下载

请从 [GitHub Releases](https://github.com/woooooooooolf/eRAW/releases/latest) 下载 Windows x64 或 Ubuntu 24.04 x64 程序，并查看对应更新说明。

发布包提供独立 Windows EXE，以及 Linux DEB 和 AppImage，每个文件各自附带同名 `.sha256`，不再外套压缩包；历史发布资产保持不变。EXE 暂未使用 Authenticode 签名，Windows 可能显示 SmartScreen 提示。请仅从 Latest Release 下载，使用对应的 SHA-256 文件核验下载内容。

## 核心特性

- 文件列表支持多选打开、拖入追加、显式排序与 Ctrl/Shift 选择，双击按同一套参数切换查看。
- 列表独立停靠在参数栏同侧、对侧或图像区域底部，支持单列/多列和可调列宽；位置与显示方式保存，退出清空条目。
- 支持 RAW8、16-bit 容器 RAW9–RAW16，以及 MIPI RAW10/12/14。
- 支持 Mono、四种 Bayer 排列与四种 Quad CFA 排列。
- 可配置有效尺寸、文件头偏移、行/帧步长与对齐，并浏览多帧文件。
- 提供 RAW 强度、CFA、Remosaic、Demosaic 和 R/G/B 单通道显示。
- 显示白平衡支持 R/B 手动增益、中性区域点选和 ROI／整帧单次估计；增益跨文件、帧和格式变化保留，PNG 抓拍包含效果，DN、统计和数据导出保持原值（当前开发源码，尚未发布）。 显示保留 16 位 DN 至最终输出，并统一为白平衡增益留出亮度空间；画面可能变暗，可用 EV 调整。
- 整体偏置在预览重建前对 DN 做整数加法/限幅，可手动减黑；仅一个输入框，输入 0 清除，统计与 RAW/RGB48 数据导出始终使用原始数据（开发源码，尚未发布）。
- 参数按图像处理／画面呈现分组；数字输入框正式支持聚焦后在框内用普通竖向滚轮按步长增减并遵守边界（开发源码，尚未发布）。
- 使用分级分块、LOD 与 GPU 瓦片缓存流畅查看大尺寸图像。
- 支持缩放、平移、像素定位，以及原始 CFA 通道和 DN 值读取。
- 提供十二套界面主题和七种界面语言，可即时切换；开发源码新增 Windows Vista Aero 明亮／暗黑、Windows XP Luna（默认蓝色外观），尚未发布。
- 内置七语手册按处理顺序整理为 20 篇，新增 pipeline 总览、整体偏置、显示窗口与自动归一化、白平衡、曝光独立专题，并区分预览、原始统计和数据导出（开发源码，尚未发布）。

## 格式与显示能力

| 类别 | 当前支持 |
| --- | --- |
| 存储方式 | Unpacked 8、Unpacked 16、MIPI RAW10、MIPI RAW12、MIPI RAW14 |
| 位深 | RAW8–RAW16；MIPI 模式的位深由存储方式确定 |
| CFA | Mono、RGGB、BGGR、GBRG、GRBG 及对应的四种 Quad CFA |
| 字节布局 | Little/Big Endian、LSB/MSB 有效位、文件头偏移、行/帧步长与对齐 |
| 图像处理 | Quad CFA 重排、同色双线性重建、双线性 Demosaic |
| 检查工具 | 多帧导航、缩放与平移、像素网格、坐标、CFA 通道和 DN |

查看路径会尽量容忍截断或不完整数据，并明确显示诊断信息；导出路径则采用严格校验，避免生成语义不完整的结果。

## 导出与抓拍

- 转换并导出原始 CFA 数据，可处理裁剪、padding、packed/unpacked 与字节序；长时间写入显示进度并支持安全取消。
- 导出当前帧的 Remosaic Bayer 或 RGB48 Interleaved 数据。
- 将画布窗口或完整预览图保存为 PNG，或复制到剪贴板。

## 命令行与 AI 调用

可由终端、脚本或 AI 指定 RAW 文件、尺寸、存储方式、位深、CFA 和初始视图，每次调用打开独立窗口。以下示例中的 EXE 文件名和输入路径需要按实际分发文件替换。

命令行也可传入多个文件路径，共用一套参数，并按参数顺序自动打开第一个文件；`--check` 会逐个检查全部文件。

```powershell
& '.\eRAW.exe' '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB --mode demosaic
& '.\eRAW.exe' --check '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB
& '.\eRAW.exe' --skill
```

关于页提供手动检查更新，不自动联网检查；新版本由用户在浏览器中下载。

Remosaic 的可逆性仅限完整、对置换闭合且没有裁剪或有损位深映射的样本域，不代表逐字节还原源文件。处理边界与导出规则见内置手册和 [CLI 说明](docs/CLI.md)。

增加 `--check` 仅进行参数、文件访问和布局预检，不打开窗口。帮助与反馈统一使用英文，便于人类阅读和 AI 纠错；预检通过不代表画面已绘制。

`--skill` 打印随 EXE 编译嵌入的完整英文 SKILL.md 并退出，不安装 skill 或修改 AI 配置。初始 CLI 参数不自动保存，后续用户操作遵循正常 GUI 的保存规则。

完整参数与退出码见[CLI 说明](docs/CLI.md)，AI 调用流程见[skill 源文件](skill/eraw-viewer/SKILL.md)。

## 平台与技术栈

eRAW 当前以 Windows 为主要目标平台，基于 Tauri 2 构建：

- 前端：TypeScript、WebGL2、Canvas 2D、原生 HTML/CSS
- 后端：Rust、只读内存映射、二进制 Tauri IPC
- 运行依赖：Windows WebView2 Runtime

## 从源码运行

需要 Node.js、Rust stable（最低 1.94）、Windows WebView2 和 Tauri 2 的系统构建依赖。

```powershell
npm.cmd install
npm.cmd run tauri dev
```

## 检查、测试与构建

```powershell
npm.cmd run check
npm.cmd run test:frontend
npm.cmd run build
cargo test --manifest-path src-tauri/Cargo.toml
npm.cmd run release
```

`npm.cmd run release` 会通过 Tauri CLI 构建包含前端资源的 Windows Release EXE。请勿以裸 `cargo build --release` 代替发布命令，因为它不会执行前端构建与资源嵌入流程。

## 工程文档

设计决策、系统架构、RAW 语义、渲染、测试和迭代流程见 [工程文档索引](docs/README.md)。

## 当前边界

- eRAW 面向传感器原始数据诊断，不进行降噪、锐化、传感器色彩标定、坏点修复等照片质量优化。
- 当前 Demosaic 算法为双线性。
- 支持矩形 ROI 选择、坐标输入及基于 L0 原始 CFA DN 的区域统计。 选中 ROI 后，预览右上角显示主题适配的坐标与尺寸提示；无选区时隐藏（当前开发源码，尚未发布）。 鼠标 ROI 框选及边框在所有可用显示模式下均可用，包括 Demosaic、R/G/B 和 Remosaic；切换模式保留选区与框选状态。坐标始终属于原图，统计仍读取 L0 原始 CFA DN。
- 当前不提供通用批处理流程。

## 维护与贡献

项目当前以稳定性、缺陷修复和既有能力完善为主。欢迎提交可复现缺陷、兼容性问题、文档与测试改进，以及不改变既有语义的局部优化。会显著改变架构、处理流程或用户行为的新功能通常不作为优先方向；确有必要时请先说明问题边界和长期维护成本。

具体范围与提交流程见[贡献指南](CONTRIBUTING.md)；安全问题请遵循[安全策略](SECURITY.md)。

## 许可证

eRAW 采用 [GNU General Public License v3.0 or later](LICENSE) 发布。

## Linux 支持

Linux 首版面向 Ubuntu 24.04 LTS x64（GNOME），同时提供 DEB 和 AppImage，各自配套同名 `.sha256`。DEB 安装后命令为 `eraw`；AppImage 先设置执行权限。构建、安装、WSL/自动化验证及原生桌面验收边界见 [Linux 支持说明](docs/LINUX.md)。

Linux 界面和手册使用系统字体。精简系统或 AppImage 缺字时，请安装 `fonts-dejavu-core fonts-noto-cjk fonts-texgyre-math`；本地待发布 DEB 将声明这些依赖。
