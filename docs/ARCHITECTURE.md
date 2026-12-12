# 系统架构

## 总体分层

```mermaid
flowchart LR
    UI["应用编排与界面<br/>app.ts / export-dialog.ts / statistics-*.ts / i18n.ts"]
    VP["视口与叠加层<br/>viewport*.ts / pixel-overlay.ts"]
    API["类型化 IPC 适配<br/>api.ts / types.ts"]
    CMD["Tauri 命令与会话<br/>commands.rs"]
    RAW["RAW 领域引擎<br/>raw/mod.rs"]
    ANA["图像统计领域<br/>analysis/mod.rs"]
    FILE["只读内存映射 / 输出文件"]

    UI --> VP
    UI --> API
    VP --> API
    API --> CMD
    CMD --> RAW
    CMD --> ANA
    CMD --> FILE
    RAW --> FILE
```

前端负责交互、可见瓦片调度和 GPU 合成；Rust 负责文件会话、格式计算、像素读取、处理算法和确定性导出。IPC 只传递结构化请求、文档信息和二进制结果，不传递整幅 RAW 副本。

Tauri capability 采用最小授权：除 `core:default` 外，仅额外授予原生全屏、统计 WebviewWindow、文件对话框和写入图像剪贴板所需权限；F11 直接调用窗口 API，不通过 CSS 模拟或新增 Rust 命令。

关于页的仓库链接通过无参数命令 `open_project_repository` 交给 Tauri Opener 的 Rust API，地址固定取自 `CARGO_PKG_REPOSITORY`。关闭 Opener 的自动 JS 链接拦截，也不授予前端通用 URL/文件打开权限。三个关于入口共用 `about-entry` 紧凑行样式，许可证入口只展示 `GPL-3.0-or-later`，七语概览移入许可证阅读窗口；全文按需从仓库 `LICENSE?raw` 构建为内嵌资源，使用 `textContent` 放入可选择、可滚动的原文阅读器，不依赖网络或外置文件。

手动版本检查由独立 `update_check.rs` 提供，只有显式调用 `check_for_updates` 才创建 HTTP 客户端；启动不检查、不请求 GitHub API，也不解析发布 HTML。网络只读取固定仓库 Latest 与必要发布包请求的响应头，重定向及稳定标签经过校验。连接超时为 3 秒，一次完整检查截止为 8 秒；系统代理/证书客户端初始化放在阻塞工作线程，再由异步截止时间约束等待，HTTP 请求不持有文档会话锁。结果和服务端限流冷却只保存在当前进程；下载目标由 Rust 保存，`open_update_target` 仅接受目标种类，不接受前端 URL。关闭关于页不是取消检查的条件，状态随请求完成更新。

Windows x64 的更新下载目标为 EXE；Linux x64 默认为 DEB，AppImage 运行时根据 `APPIMAGE` 环境选择 AppImage；其他目标仅提供发布页回退。下载 URL 仍由后端构造、校验，前端统一展示“发布包”，不增加自动安装或自动下载。

前端 `ManualUpdateChecker` 由 `ErawApp` 持有，不由对话框创建/销毁；构造和渲染不发起请求，进行中点击复用同一 Promise，关闭对话框不取消定时器或 RPC。IPC 另有 10 秒兜底截止，避免异常通信令按钮永久停在检查中，兜底后到达的旧结果不能覆盖已完成的失败状态。语言变化只重新呈现当前状态，不重新检查；该状态不进入应用设置或 WebView 存储。

HTTP 客户端使用系统原生 TLS 校验证书，并启用系统手动代理、代理环境变量与 SOCKS 支持；浏览器插件、PAC 和企业认证代理不保证兼容，失败后给出关于页内反馈及官方发布页入口，不自动切换镜像或降低证书验证。Windows 使用 Schannel，无需额外 OpenSSL DLL；Linux 源码构建需安装 OpenSSL 开发依赖。更新检查只确认 GitHub 侧版本与发布包入口，浏览器后续的 CDN 访问及文件保存由浏览器负责，不将入口确认报告为下载完成。

界面样式不打包或下载字体文件；常规正文、手册正文和等宽内容分别使用 `system-ui`、`ui-serif` 与 `ui-monospace` 通用系统字体族，具体字形由用户系统与 WebView2 回退机制提供。技术手册通过 MIT 许可的 KaTeX 将 LaTeX 源直接转换为原生 MathML，不加载 KaTeX CSS 或字体资源。

## 模块职责

`skill/eraw-viewer/SKILL.md` 是 AI 调用说明的唯一源文件，`cli.rs` 使用 `include_str!` 编译嵌入；`--skill` 直接输出其 UTF-8 Markdown 后返回，不初始化窗口、不读取图像或安装 AI 配置。无外部资源路径、额外运行依赖或持久化状态。内置手册的 CLI 专页由 `help-cli.ts` 提供七语正文，通过 `getHelpCatalog` 插入“使用基础”组，共享的阅读顺序由 `help-processing.ts` 的 `HELP_READING_ORDER` 定义；现有文章 id 保留，目录顺序与公式的归属按专题维护。

桌面启动先由 `cli.rs` 解析参数并执行英文预检；`commands.rs` 的共用准备函数打开文件并建立映射。预检成功的映射直接安装进 `AppState`，主窗口通过一次性的 `take_startup_document` 拉取初始文档和视图，再复用 `applyOpenedDocument` 更新前端状态；不通过易丢失的启动事件或 URL 传文件参数。`console.rs` 仅在 CLI 调用时尝试连接父终端并保留重定向流。无参数启动继续使用普通文件对话框流程。详细契约见 [CLI.md](CLI.md)。

| 模块 | 主要职责 |
| --- | --- |
| `src/app.ts` | 应用状态、参数提交、菜单、状态栏、诊断、设置与对话框编排 |
| `src/update-check.ts` | 进程内手动检查状态、进行中去重、IPC 截止与七语状态映射，不以关于页可见性控制请求 |
| `src/app-settings.ts` | 应用设置类型、默认值、旧设置迁移、非法持久值回退和侧栏宽度约束 |
| `src/theme-catalog.ts` | 十二套主题的稳定标识、菜单预览元数据、合法性判断和本地化键映射 |
| `src/number-input-wheel.ts` | 主窗口/对话框及独立统计窗口的聚焦数字滚轮步进、边界与既有提交事件 |
| `src/descriptor-input.ts` | 数值参数的整数化、边界限制和空值默认规则 |
| `src/about-dialog.ts` / `src/settings-dialog.ts` | 关于、许可证、组件和设置对话框模板，以及无状态的更新结果呈现；更新任务状态与设置提交仍由主应用持有 |
| `src/export-dialog.ts` | 冻结导出快照、范围联动、字段校验和导出反馈 |
| `src/image-capture.ts` / `src/image-output.ts` | 当前画面合成、完整预览瓦片拼接，以及共用的 PNG/剪贴板输出 |
| `src/roi-selection.ts` | 主窗口 ROI 包含式坐标输入校验、右键拖动阈值，以及坐标到矩形的唯一转换规则 |
| `src/statistics-session.ts` | 按文档版本、帧和 ROI 复用进行中的请求或已有结果，隔离取消、迟到错误和迟到结果 |
| `src/statistics-panel.ts` / `src/statistics-window.ts` | 统计纵向总览，以及底部、侧方和独立窗口承载 |
| `src/statistics-view-state.ts` | 各图表曲线、横纵范围和分布局高度的持久状态、钳制与重置规则 |
| `src/statistics-chart*.ts` / `src/statistics-report.ts` | 按需加载的主题自适应 ECharts 交互图表、独立的大数据图表变换，以及暂未接入入口的中性 PNG 报告绘制能力 |
| `src/help-content.ts` / `src/help-content-localized.ts` / `src/help-processing.ts` / `src/help-math.ts` / `src/help-window.ts` | 按帮助路由惰性加载的分组、分篇七语技术参考内容，共享 LaTeX 公式源到原生 MathML 的渲染、20 篇目录、五个独立处理专题、篇内关联跳转、单篇路由、前后篇导航，以及与主窗口语言、主题即时同步并原位重建内容的独立帮助窗口 |
| `src/help-cli.ts` | CLI、预检、AI skill、异步调用与多实例保存规则的七语手册专页 |
| `src/i18n.ts` | 语言偏好、系统语言解析、七语文案目录、日期时间格式化和静态 DOM 翻译 |
| `src/backend-error.ts` | 解析后端结构化错误码，并在当前语言下生成用户消息 |
| `src/channel-rendering.ts` | 将显示模式与通道渲染偏好映射为纯 GPU 着色参数 |
| `src/preview-offset.ts` | 预览偏置输入归一化；独立于源统计和数据导出配置 |
| `src/display-pipeline.ts` / `src/display-white-balance.ts` | DN 瓦片布局校验、显示映射、白平衡比例与共同亮度补偿；不处理文件 DN |
| `src/display-adjustment.ts` | 全显示链路共用的黑白点、曝光输入归一化与自动范围结果选择 |
| `src/keyboard-shortcuts.ts` | 快捷键精确修饰键匹配，以及按 CFA 能力生成和循环主要显示模式的纯逻辑 |
| `src/missing-pixel-rendering.ts` | 缺失数据外观类型、持久值校验和 GPU 参数转换 |
| `src/viewport.ts` | WebGL2、LOD、瓦片队列、纹理缓存、缩放和平移 |
| `src/viewport-transform.ts` | 屏幕、图像和像素坐标的唯一变换来源；画布尺寸变化时的中心锚定；选区模型 |
| `src/viewport-overlay.ts` | 图像边界 SVG 与独立高对比矩形选区叠加 |
| `src/pixel-overlay.ts` / `src/pixel-value-display.ts` / `src/pixel-grid-rendering.ts` | 高倍率像素网格、颜色校验，以及与当前显示模式一致的原始、单通道或 RGB 数值叠加 |
| `src/api.ts` / `src/types.ts` | Tauri 调用封装及前后端共享数据契约 |
| `src-tauri/src/commands.rs` | 当前文档会话、内存映射、缓存、任务快照和命令边界 |
| `src-tauri/src/update_check.rs` | 固定仓库的 Latest 重定向与稳定版本校验、有界异步请求、发布包确认、进程内限流冷却和受控链接目标 |
| `src-tauri/src/raw/mod.rs` / `src-tauri/src/raw/tests.rs` | 布局、packing、CFA、预览、Remosaic、Demosaic、检查与 RAW 导出 |
| `src-tauri/src/raw/output.rs` | RAW 与 PNG 共用同目录临时写入、刷新、目标替换、恢复和分阶段错误报告 |
| `src-tauri/src/analysis/mod.rs` | L0 CFA DN 摘要、精确 Histogram、Row/Column Profile 和 QCFA 原子平面 |

`raw/mod.rs` 是无 UI 的领域核心。新格式和算法应优先在这里形成可测试的纯逻辑；`app.ts` 不应承担像素语义。

## 独立文件列表

`file-list-columns.ts` 根据可用高度按列填充并测量最长文件名，管理独立列宽、横向滚动和列边界调整；`file-list-state.ts` 管理路径、稳定条目标识、多选锚点和显式排序；`file-list-panel.ts` 提供条目、排序/显示方式控件及菜单，只有双击/Enter 才向应用发出打开请求。`file-list-dock.ts` 将同一个组件放在参数栏同侧、对侧或主窗口底部的独立容器中，使用 Pointer Events 处理三处固定落点。底部容器放在 `.image-workspace` 内，与 `.canvas-stage` 纵向排列；统计是该图像列的兄弟容器，参数栏位于外层工作区，布局自然为两侧边栏保留完整高度。

列表不保存像素或 RAW 配置，也不持久化条目。列表容器不改变参数栏与统计的显隐，不共享统计开关或宽度；统计仅在自身显式打开时计算。列表显示方式可为单列或响应式多列，实际移动到底部/侧边时选择相应默认，重启则恢复保存的明确选择。后端 `file_list.rs` 仅异步查询文件大小/修改时间/文件类型，既不打开 RAW 文档，也不展开目录。原生文件拖入只在列表可见区域命中时追加。

应用的按路径打开入口串行执行“提交参数、关闭当前文件、打开目标文件”，关闭失败时停止。关闭后目标打开失败则保持无文档状态。查看器在关闭文档时保存一份共享视图。下次打开的位深相同时恢复 EV 与黑白点，尺寸也相同时再恢复 ROI 与视角。帧位置只在当前进程按文件记忆。文档 generation 和既有任务取消机制继续负责旧响应隔离。

CLI 可传多个有序路径；启动交接包含完整路径列表及已准备的首文件，不同时保留其他文件映射。详细交互见 [FILE_LIST.md](FILE_LIST.md)。

## RAW 显示调整边界

RAW 强度、CFA 点阵、Remosaic、Demosaic 和 R/G/B 通道共享当前文件的黑点、白点与 EV。Rust 瓦片只传 u16 DN 与独立状态；黑白点、显示白平衡和 EV 由 `display-pipeline.ts` 定义共同呈现规则，WebGL 与 PNG 在最终 8-bit 输出前合并计算，调整均只重绘，不进入内容缓存键。此显示调整不参与 Remosaic/Demosaic 算法，也不改变检查 DN、统计或数据导出。

自动归一化不复用完整图像统计任务。`analysis/mod.rs` 使用独立 `displayRangeRevision` 顺序扫描当前整帧经预览偏置后的 L0 All DN，只累积一个精确 Histogram 和有效/缺失计数，返回 Min/Max/P1/P99；前端优先采用 `P1 < P99`，否则回退到 `Min < Max`，平坦或全缺失帧不修改现有窗口。结果作为所有显示模式共用的窗口；切换模式不会取消任务，换帧、修改描述符或关闭文件会协作取消旧任务，完成结果还必须匹配 generation、revision 与 frame。该扫描不读取 ROI、处理后 DN，也不生成语义通道、Profile 或原子平面。

## 显示白平衡

白平衡独立于 ProcessingSettings，R/B 由主应用保存为会话状态，G 固定为 1；文件、帧、位深和 CFA 等变化不恢复默认。它只在 Demosaic/RGB 通道的最终呈现中应用，输入通道比例统一除以 max(R,1,B) 留出亮度空间，保留在抓拍快照而不进入 TileRequest 或 DN 缓存键；像素检查、统计、Remosaic/Demosaic 算法和数据导出不接收显示增益。抓拍复用同一 DN 瓦片结果，在前端执行与屏幕一致的最终映射；高倍率 DN 原值保留，只联动文字对比度。

独立 white_balance.rs 从原始 CFA 小块计算有界灰世界估计，复用 CFA/Phase 识别和 ROI 校验。commands.rs 为其维护 white_balance_revision，任务复制快照后释放会话锁，再到后台运行；前后端同时复核 generation/revision/frame，前端另校验黑点。取消只废弃旧任务，不清空已应用增益。完整约束见[显示白平衡](DISPLAY_WHITE_BALANCE.md)。

## 图像统计边界

[图像统计设计](IMAGE_STATISTICS.md)以当前文档、当前帧和 L0 原始 CFA DN 为唯一数据源。独立 Rust `analysis` 领域模块通过内存映射扫描整帧或矩形 ROI；`app.ts` 在文档、帧或选区提交后调用 `StatisticsSession` 调度分析。`viewport.ts` 维护主窗口 ROI。尺寸改变触发的选区清理属于同一次文档提交，只按最终有效范围调度一次。

统计任务使用独立 revision，不复用预览 `renderRevision`；IPC 只传递摘要、精确 Histogram、Profile 和溯源元数据，不传递整幅 DN。QCFA 以 4×4 周期内的 16 个原子平面为最小累加单元，R/Gr/Gb/B 是结果层的可验证合并。每次统计先根据当前 CFA 和横纵相位预计算 4×4 的通道组与原子平面索引。4 是 MONO、Bayer、Quad 三种周期的公倍数。扫描时按原图绝对坐标查表，继续按行、列和通道的原顺序累加，保持精确直方图、浮点计算次序和缺失计数。

前端保留 IPC 返回的精确 Histogram 与 Profile，但不会把超大数组直接全部交给 ECharts。Histogram 绘制聚合为有明确 DN 范围的有限显示桶；Row/Column Profile 在全范围使用最多 4096 点的 min/max envelope 保留局部尖峰，缩放到较小范围后从精确结果恢复范围内全部原始点。Profile 保留连续趋势线，并仅在局部真实点具备足够屏幕间距时显示采样标记；标记判定属于显示层，不插值、不改变 Tooltip 数据，也不触发尺寸变化时的曲线数据更新。数据域扫描使用迭代算法，不以数组展开作为函数参数；三个图表分帧初始化并独立捕获错误，因此单张图异常不会留下无说明的空白面板，也不会阻断其他图表。

底部停靠、参数栏对侧的侧方停靠和独立统计窗口共享唯一 Analysis State 与结构化结果，同一时间只有一个统计视图；切换载体不复制任务或重新扫描 RAW。统计视图默认隐藏，通过已打开图像的画布右键菜单进入，首次以侧方停靠形式打开；侧方最大宽度按参数栏之外工作区的三分之二动态计算，并保留最小画布空间。独立窗口使用系统原生标题栏，内部不重复绘制标题和关闭按钮。曲线显隐、横纵轴范围及三种布局各自的图表高度由 `statistics-view-state.ts` 独立维护并持久化，不改变主窗口预览或 ROI。曲线开关通过 ECharts action 局部更新目标图表；结果更新时面板保留自身滚动位置，短暂的无结果加载态不能覆盖已保存位置。

ROI 是主窗口级查看状态，不依赖统计视图是否打开。工具栏以两个互斥一级按钮提供持续右键拖动和包含式起止坐标两种选择方法；再次点击当前按钮清除 ROI。短距离右键单击仍由画布菜单处理，拖动可从图像外的画布背景开始并把端点钳制到图像边缘。新 ROI 替换旧 ROI，清除后恢复整帧。所有可用显示模式均支持鼠标框选，切换模式时保留选区和框选状态。选框通过独立 HTML 叠加层和同一图像坐标变换随缩放、平移更新。统计始终读取源图坐标对应的 L0 原始 CFA DN。统计视图打开时，ROI 变化才触发新的 analysis revision。

## 国际化与错误契约

应用外观与交互偏好按字段存入 `eraw.appSettings.v1.<field>`；旧的整对象仅作读取回退。实例只保存相对自身已保存快照发生变化的字段，初始化不写回，因此旧窗口调整侧栏不会覆盖其他窗口保存的新主题。相同字段最后一次保存生效，其他已打开实例不自动应用外部修改。RAW 描述符和处理配置仍分别作为完整关联组保存；多个实例对同组的用户修改以最后一次保存为准。

- 应用设置保存语言、主题、交互、性能和画面呈现偏好；`system` 表示跟随当前桌面用户的界面语言，而非区域格式或 WebView 语言。Rust 在 GUI 启动前用 `sys-locale` 获取首选 UI 语言列表并保存为进程快照，`get_system_ui_languages` 通过 Tauri IPC 供主窗口、统计窗口和手册窗口初始化使用；CLI 纯查询不读取该快照。
- Windows 来源为 `GetUserPreferredUILanguages(MUI_LANGUAGE_NAME)`，macOS 为 `CFLocaleCopyPreferredLanguages`；Linux 沿用登录会话的 `LANGUAGE`、`LC_ALL`、`LC_MESSAGES`、`LANG` 环境变量（按库定义的顺序），不保证绕过启动器覆盖后的环境来查询桌面设置。按 BCP 47 语言族选取列表中首个受支持语言，全部不支持或读取失败时回退英文。桌面端不以浏览器语言替代系统结果；只有浏览器预览使用 `navigator.languages`。
- 所有窗口在构建 UI 前等待原生语言初始化，IPC 最多等待 2 秒，超时后回退英文且忽略迟到结果；显式选择语言始终优先。系统语言快照不写入用户偏好，偏好仍保存 `system`；更改桌面系统语言后，完成系统要求的重新登录并重新启动应用后生效，不依赖 WebView 的 `languagechange` 事件实时刷新。
- `i18n.ts` 的目录以英文、简体中文、繁体中文、日语、西班牙语、法语和德语形成完整类型约束。静态 DOM 通过显式 `data-i18n*` 语义键绑定，不再从任一语言的可见文字反向猜测键；动态状态直接通过 `t()` 生成。
- 专业格式名、算法名、按键和单位（如 RAW、CFA、Packing、Demosaic、DN、MiB）保持行业惯用写法。
- Rust 命令返回稳定 `code`、插值参数、可选原因和字段名；RAW 布局警告也携带结构化参数。前端不依赖中文后端字符串判断错误类型。
- 运行时诊断按 `render`、`pixel`、`webgl`、文件操作等作用域只保留当前错误，同作用域新状态覆盖旧状态；成功恢复、描述符提交、关闭或重新打开文档时自动清理已经失效的错误。诊断保留原始结构化错误，绘制时再按当前语言翻译。

## 文档会话与一致性

每个进程的 Rust 端只维护一个当前文档：

```text
RawDocument
├─ path / name / file_size
├─ Arc<Mmap>                 只读文件映射
├─ RawDescriptor / RawLayout
├─ warnings
└─ generation               文档世代号
```

- 打开文件、关闭文件或提交新描述符会增加 `generation`，并清空预览缓存；关闭文件同时释放只读内存映射。
- 描述符提交串行处理。连续编辑、换图和导出等待同一个 Promise，直到最新编辑处理完成。后端拒绝最新参数时回填上次有效值。成功后先同步文档、画布、帧和统计，再单独保存偏好。偏好写入失败时提示用户，后续提交可以重试保存。
- 图像格式成功变化时保留统计载体，尺寸改变时清除 ROI。主窗口统一执行一次统计视图重置，即使独立统计窗已经关闭。重新打开的独立窗口采用最新持久化值，不重复执行历史重置。
- 耗时任务先复制不可变快照，再释放文档互斥锁。
- 前端请求携带 `generation`；旧文档结果返回 `stale_generation`。
- 预览另有 `renderRevision`；帧、模式、参数或 LOD 计划变化时，旧任务协作取消并返回 `stale_render`。
- 前端 `inFlight` 记录 revision，旧任务结束时不会误删同键的新任务。
- 导出同时校验来源路径和 `sourceGeneration`，防止对过期配置写文件。
- RAW 导出使用独立的 `exportRevision`。选择目标路径前冻结输出参数，选择、写入和取消阶段都阻止重入与切换文档。写入期间的 Esc 和取消按钮使用同一取消流程，直到写入任务返回才解锁。进度、结果、错误和清理只作用于所属任务。
- 后台在写入每行、每块对齐填充、刷新和替换前检查取消。通过 Tauri `Channel` 回传已完成行数，替换完成后才报告 100%。替换开始后按真实结果反馈，恢复过程不中断。
- 抓拍使用独立 `ImageCaptureSession` 和后端 `capture_revision`，与视口 `preview_revision` 分离；同一渲染核心按内容复用缓存，缓存命中也检查任务有效性。文档、帧、处理及呈现语义变化使未提交抓拍失效，纯视口 LOD 切换不取消完整预览。前端在异步返回及输出准备后复核；开始原生文件/剪贴板输出后不承诺回滚。
- 图像统计另有 `analysisRevision`；文件、描述符、frame、ROI 或显式取消发生变化后，旧扫描协作退出并返回 `stale_analysis`。

## 缓存与数据传递

- Rust 使用只读内存映射按需访问 RAW，不复制完整文件。
- Rust 预览内容缓存按字节维护最近使用顺序，总载荷上限为 32 MiB；可容纳最多 64 个彩色 Demosaic 瓦片或 128 个其余模式瓦片。
- 前端纹理缓存按设置提供 32/64/128 MiB 基础总字节预算，彩色 Demosaic 按实际可见集高水位自适应保留、上限为基础预算两倍；优先淘汰最近最少使用的非可见瓦片；当前可见集超额时受到保护，离开视口后回收，具体边界见 [RENDERING.md](RENDERING.md)。
- 每次最多并发 8 个前端瓦片请求。
- DN16 瓦片和像素检查结果通过二进制 IPC 返回，避免大型 JSON 数组开销。
- R/G/B 通道瓦片保持后端生成的灰度重建强度；通道颜色由 WebGL 最终合成阶段施加，因此切换偏好不使后端缓存或前端纹理失效。
- 文件内缺失的预览像素以独立 u16 status 254 标记，图像边界外使用 status 0；WebGL 将标记替换为深色棋盘、浅色棋盘或自定义纯色。外观切换只重绘现有纹理，不重新解码瓦片。
- WebGL 上下文丢失时前端阻止默认终止行为，废弃失效纹理和待处理请求；上下文恢复后重新编译 shader、链接 program、建立顶点缓冲与 uniform，并按当前文档状态重新请求可见瓦片。

## 故障边界

查看路径允许部分帧、短数据和不合理布局继续尝试；警告进入诊断模型。相同失败瓦片不会无限自动重试，修改参数、帧或模式后才重新尝试。

导出路径采用更严格的边界：

- 前后端都验证范围、位深、packing、对齐和目标兼容性。
- 不允许覆盖当前打开的源文件。
- 先写同目录临时文件，再以可恢复方式替换目标，避免失败时留下半成品。
- 取消在替换前生效时删除临时输出，已有目标保持原样。RAW 和 PNG 用 `output_io_failed` 区分创建、写入、刷新、备份、提交和恢复阶段。替换失败时明确原文件是否恢复，恢复失败时保留并展示备份路径及两次 I/O 错误。

## 预览整体偏置隔离

`previewOffset` 是独立的会话参数，不进入 `RawDescriptor`、数据导出的 `ProcessingSettings` 或永久偏好。源 `read_pixel` 和统计请求保持原契约；预览读取经 `PreviewOffset` 执行有符号加法/限幅，先于 Remosaic、Demosaic 和 LOD。数据导出重建显式使用零偏置，三类导出均不引入 EV/WB/偏置，填充值也不受影响。

瓦片和像素检查的处理 RGB 携带偏置快照；原始 DN 字段保留源值，Remosaic DN 反映当前预览处理。白平衡和预览范围请求/结果回传偏置，并与独立 revision 共同隔离旧任务。修改偏置清理 GPU/检查缓存并取消旧估计和抓拍，不使源统计、ROI、帧或文件列表失效。详细规则见 [PREVIEW_OFFSET.md](PREVIEW_OFFSET.md)。
