# 主题与组件配色维护

既有九套主题沿用各自主色、布局和控件尺寸：深海蓝、曜石紫、琥珀黑、极昼蓝、薄荷白、暖砂白、高对比黑、石墨扁平、雾白扁平。新增 Windows Vista Aero 明亮、Windows Vista Aero 暗黑和 Windows XP Luna，共十二套。主窗口、独立统计和独立帮助共用样式规则。

## Windows 风格主题与官方参考

| 主题标识 | 外观与适配 |
| --- | --- |
| [`light-vista-aero`](images/theme-light-vista-aero.png) | Vista Aero 明亮：蓝灰玻璃高光工具栏、细边框、浅色面板、分段渐变按钮及清晰输入框。 |
| [`dark-vista-aero`](images/theme-dark-vista-aero.png) | Vista Aero 暗黑：保留玻璃高光和控件轮廓，将面板、输入框、浮层、帮助与图表适配为石墨深色。它是 eRAW 的深色适配，不声称是微软发布过的全局暗色 Vista 主题。 |
| [`light-xp-luna`](images/theme-light-xp-luna.png) | XP 默认蓝色 Luna：蓝色渐变工具栏、米灰面板、浅蓝分组、立体按钮、暖橙悬停边与绿色复选标记。 |

官方参考（2026-12-11 查阅）：

- 微软 [MSDN 2007 年 4 月 Aero Glass 示例](https://learn.microsoft.com/en-us/archive/msdn-magazine/2007/april/aero-glass-create-special-effects-with-the-desktop-window-manager)，尤其图 3、4、7 的 Aero 客户区/边框效果，以及 DWM 合成的说明。
- 微软 [Windows Vista 设置指南，第 8 页](https://download.microsoft.com/download/C/7/A/C7A22018-BB70-49D5-BD64-AF3749E82281/WindowsGuideUpgrade.pdf#page=8)，窗口颜色样例包含 Default、Graphite 等配色。该官方 PDF 的索引内容可查，当前阅读工具未能直接打开全文；不将其作为像素级复刻依据。
- 微软 [MSDN 2001 年 11 月 XP Shell 示例](https://learn.microsoft.com/en-us/archive/msdn-magazine/2001/november/new-graphical-interface-enhance-your-programs-with-new-windows-xp-shell-features)，图 1、2、4、16 展示 Luna 对话框和新旧控件区别，文章明确该外观原称 Luna；样例基于当时的 XP Release Candidate。
- 微软 [Graphic Elements](https://learn.microsoft.com/en-us/windows/win32/uxguide/vis-graphic) 中的玻璃使用建议，作为沿用 Aero 设计的补充；该指南面向 Windows 7，不能当作 Vista 原版的独立证据。

这些主题以 CSS 绘制应用内部风格；保留当前平台原生标题栏、拖动、最大化、系统菜单、窗口边缘缩放及系统对话框。不会修改操作系统主题，也不在 Windows 11 或 Linux 中模拟历史 DWM 桌面合成、透明窗口背后的真实桌面或原系统动画。高光只用于工具栏等小面积 chrome，正文、输入、图表和图像画布保持清晰，避免大面积模糊/额外渲染层。

三套主题的主工具栏/状态栏分别为 54/30 px，分组标题为 34 px。Vista 输入框至少 27 px，Luna 至少 25 px，并随字号增长；保留原有最小宽度和三档字号。在不宽于 1120 px 的窗口中，这三套主题将打开/关闭文件与导出切换为带原有提示的图标按钮，防止长语言和特大字号挤出右侧工具。新增主题的长名称自动换行，保留明亮／暗黑后缀。Luna 标准档正文为 12 px，较大/特大继续使用统一字号设置。只在这三套主题调整控件圆角、边框、复选框和渐变；既有九套主题的默认尺寸/字体规则不变。默认字体、可选已安装 Segoe UI/Tahoma 及 Linux 回退遵循 [FONT_POLICY.md](FONT_POLICY.md)，不分发原系统主题、字体、位图或壁纸。

## 配色规则

- 普通正文、辅助文字和底色使用 `--text`、`--muted`、`--dim`、`--surface-*`、`--control-surface` 等现有主题变量。不能在组件中重写为固定深色底或浅色文字。
- 画布多帧栏使用主题浮层底色、边框与阴影；普通、悬停、聚焦及禁用状态保持同一主题。画布滚动滑块沿用主题文字/强调色，拖动结束或取消时清除拖动态。
- 导出错误、警告、非法字段、Phase 提示及诊断状态采用语义前景/底色变量。语义前景兼顾小字号的可读性；原有红、橙黄、紫、绿含义保留。
- 进度条轨道与填充必须有明确的主题值，不能引用未定义变量。扁平主题的选中态和进度填充使用实色，并减弱浮层阴影；高对比主题沿用清晰边界。
- 图表 Tooltip、十字指示标签、范围滑块、数据缩略线、选区、拖柄、刷选及强调状态均显式指定主题色，避免回落到 ECharts 默认配色。图表数值、范围及曲线开关规则不变。
- 帮助语义框、启动错误页和浮层同步采用主题配色。品牌彩虹与空图装饰、ROI 明暗双描边、按图像明度选择的像素文字、R/G/B 通道语义色、用户自选网格/缺失色及报告打印配色保留原规则。

## 原生窗口

`window-theme.ts` 立即更新 CSS 主题，并将十二套主题映射为原生 light/dark 提示。调用按顺序处理，快速切换合并为最新目标，同一明暗下的主题变化或重复统计消息不重复调用原生接口。平台忽略或不支持提示时，CSS 界面继续可用，不反复重试或中断图像查看。

主窗口在创建视口前应用已保存主题，使启动失败页可沿用已解析主题；统计/帮助窗口在创建时传入明暗，并在收到状态时同步。系统托管的文件/颜色对话框仍受操作系统、桌面环境和门户实现约束，不替换为自绘窗口。

## 验证与边界

- 十二主题分别核对多帧、横纵滚动条、普通/悬停/聚焦/禁用状态、导出错误/警告/非法字段/Phase、进度条、诊断、浮层、帮助与独立统计。普通文字目标至少保持项目既有 4.5:1 对比基线；禁用状态另行辨识。
- 检查三个窗口的 CSS 与原生明暗同步、快速切换和重复消息去重，保留帧号、ROI、曝光、白平衡、图表范围及用户颜色。
- 主题只改变界面及既有画布背景/叠加显示，不改变 RAW 解码、重建、DN、统计或数据导出；完整预览 PNG 保持同一显示参数下的图像结果。
- UI 可见变化按 [WORKFLOW.md](WORKFLOW.md) 核对并更新七语 README 与中英文主页截图，继续使用可公开彩图，展示主要边栏，不标注截图版本。

实际记录见 [TESTING.md](TESTING.md)。原生 GNOME Wayland、多 GPU 和系统对话框的外观仍需目标桌面验收，自动化结果不替代这些检查。
