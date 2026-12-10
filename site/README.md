# eRAW 项目站点

站点与七语 README 使用当前程序实际截图，展示彩色样片与参数、统计、文件列表等模块。界面变更时按项目 WORKFLOW 在提交前核对并合理更新图片及说明。

该目录是与 Tauri 应用分离的中英文静态展示站点。站点不显示或读取 eRAW 软件版本；下载入口在浏览器中优先解析 GitHub 最新 Release 的 Windows x64 EXE，并兼容仅提供 ZIP 的历史版本，另提供 Ubuntu 24.04 x64 的 DEB/AppImage 独立入口；缺失资产或网络失败时回退至 Release 页面，因此站点迭代与软件版本更新彼此独立。

```powershell
npm.cmd run dev:site
npm.cmd run check:site
npm.cmd run test:site
npm.cmd run build:site
```

开发服务器默认使用 `http://127.0.0.1:44174/eRAW/`。如果该端口在本机被占用或保留，可以通过 `npm.cmd run dev:site -- --port <端口>` 临时覆盖。

- 本地开发入口由 `vite.pages.config.ts` 管理。
- 生产构建输出到被 Git 忽略的 `dist-site/`。
- GitHub Pages 由 `.github/workflows/pages.yml` 构建并部署；对站点相关文件的 `master` 推送会自动发布，也可以手动触发。

文案和截图按当前程序界面维护；下载解析只指向 GitHub Latest Release。发布时同步核对中英文说明、截图和三种分发文件。
