# eRAW 工程文档

本文档集记录当前源码的共识与实现边界，发布版能力以对应发布说明为准。源码是最终事实来源；设计发生变化时，应在同一迭代中更新相关文档。

| 文档 | 内容 |
| --- | --- |
| [PRODUCT.md](PRODUCT.md) | 产品定位、交互原则、能力边界与阶段规划 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 系统分层、模块职责、状态与并发模型 |
| [RAW_FORMAT.md](RAW_FORMAT.md) | RAW 描述符、存储、CFA、容错与导出语义 |
| [IMAGE_PROCESSING.md](IMAGE_PROCESSING.md) | 图像处理 pipeline、预览/原始统计/数据导出分支及手册章节顺序 |
| [INPUT_CONTROLS.md](INPUT_CONTROLS.md) | 参数分组、数字滚轮交互与七语文档同步核对 |
| [PREVIEW_OFFSET.md](PREVIEW_OFFSET.md) | 整体偏置、手动减黑、预览估计与源数据边界 |
| [DISPLAY_WHITE_BALANCE.md](DISPLAY_WHITE_BALANCE.md) | 显示白平衡、取样/估计、会话保持与数据边界 |
| [FILE_LIST.md](FILE_LIST.md) | 文件列表、选择/排序、拖入、停靠和共享查看状态 |
| [FILE_LIST_MERGE_REVIEW.md](FILE_LIST_MERGE_REVIEW.md) | 文件列表合入前的帮助、关于、README 与主页一致性核对 |
| [CLI.md](CLI.md) | 命令行参数、英文预检反馈、退出码和多实例保存契约 |
| [SKILL.md](../skill/eraw-viewer/SKILL.md) | 随 EXE 内嵌、可用 `--skill` 打印的英文 AI 调用说明 |
| [RENDERING.md](RENDERING.md) | 瓦片、LOD、WebGL、像素检查与区域选择 |
| [IMAGE_STATISTICS.md](IMAGE_STATISTICS.md) | 单帧原始 DN 统计、CFA/QCFA 分组、图表与报告设计 |
| [TESTING.md](TESTING.md) | 自动化覆盖、人工验证范围与已知空白 |
| [WORKFLOW.md](WORKFLOW.md) | 需求评审、分支、提交、版本、构建与发布流程 |
| [THEMES.md](THEMES.md) | 十二套主题、组件语义色、原生窗口同步与验证边界 |
| [FONT_POLICY.md](FONT_POLICY.md) | 系统字体、Linux 字形覆盖与不分发字体文件的许可策略 |
| [PUBLICATION.md](PUBLICATION.md) | 仓库公开前检查与公开后 GitHub 安全配置 |
| [LINUX.md](LINUX.md) | Linux 支持范围、构建、安装、验证和已知边界 |
| [DEPENDENCY_PATCHES.md](DEPENDENCY_PATCHES.md) | 第三方依赖安全修复与历史补丁的来源、验证及维护规则 |

## 当前工程快照

- 当前版本：`V1.2.0`
- 目标平台：Windows x64、Ubuntu 24.04 LTS x64（GNOME；Linux 首版提供 DEB/AppImage）
- 桌面框架：Tauri 2.13
- Rust 最低构建版本：1.94
- 前端：TypeScript、WebGL2、Canvas 2D、Apache ECharts、原生 HTML/CSS
- 后端：Rust、只读内存映射、二进制 Tauri IPC
- 许可证：GPL-3.0-or-later

## 文档维护原则

1. 记录已达成共识和已实现行为，不把设想写成现有能力。
2. 关键约束只在一份文档中完整定义，其他文档通过链接引用。
3. 算法或交互语义变化时，优先更新对应专题，而不是堆叠版本日志。
4. 测试数量只是快照；测试分类和验证责任比数字更重要。
5. 日常迭代按功能粒度验证和提交，不逐轮升版；准备发布时按累计变更统一决定版本号。完整规则以 [WORKFLOW.md 的版本策略](WORKFLOW.md#版本策略) 为准。
