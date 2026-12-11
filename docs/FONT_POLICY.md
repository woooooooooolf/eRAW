# 字体与许可策略

eRAW 不在仓库、安装包或前端构建产物中包含、下载或嵌入字体文件。

- 既有九套主题的常规界面正文使用 CSS 通用系统字体族 `system-ui, sans-serif`；技术手册正文使用通用衬线字体族 `ui-serif, serif`，以获得更接近论文的阅读节奏。
- Vista Aero 主题可优先使用系统已安装的 `Segoe UI`，XP Luna 可优先使用已安装的 `Tahoma`；均回退到 `system-ui, sans-serif`，中日韩字形仍由系统回退。只引用字体名称，不携带或下载字体文件，不要求 Linux 安装微软字体；Linux 字体回退后的字宽通过原生 WebView 排版验证。
- 等宽内容只使用 CSS 通用系统字体族 `ui-monospace, monospace`。
- 手册中的 LaTeX 源由 MIT 许可的 KaTeX 解析，但只输出浏览器原生 MathML；项目不导入 KaTeX 的 CSS 或 Webfont，数学字形仍由 Windows WebView2 / Linux WebKitGTK 与系统字体回退机制提供。
- 实际字形由用户操作系统和 WebView 的字体回退机制提供；eRAW 不重新分发字体文件，也不依赖商业字体。Ubuntu 的构建/测试脚本和 DEB 依赖声明 `fonts-dejavu-core`、`fonts-noto-cjk`、`fonts-texgyre-math` 系统包，分别保证常规/等宽、中日韩和 MathML 数学字形；它们由系统包管理器安装，不进入 eRAW 仓库或安装包。AppImage 使用宿主字体，安装方法见 [LINUX.md](LINUX.md)。
- 字体资源审计应确认源码与构建产物均不存在 `@font-face` 以及 `.woff`、`.woff2`、`.ttf`、`.ttc`、`.otf` 文件。
- 后续如需加入自带 Webfont，必须先确认其许可证允许桌面应用再分发、保留要求的版权与许可证文本，并在本文件和发行说明中记录来源与版本。

Linux 原生回归使用系统 Fontconfig，不引用 Windows 字体目录。除 DOM 和几何检查外，检查实际七语界面/手册字符的系统字形覆盖，并保存可见正文截图；缺少字体应令回归失败，不能把缺字窗口计为视觉验收通过。
