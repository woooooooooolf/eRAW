# 第三方依赖安全修复与补丁记录

## 当前状态（2026-12-05）

开发主线已升级为 Tauri 2.13、GTK Rust 绑定 0.19、官方 `glib 0.22.11` 和 `rfd 0.18.0`，当前不再使用本地 Cargo 源码补丁。

已核对注册表版 `glib 0.22.11` 的 `src/variant_iter.rs`：`VariantStrIter::impl_get` 使用可变输出指针 `let mut p`，并将 `&mut p` 传给 `g_variant_get_child`，包含旧补丁对应的修复。原有字符串迭代回归在 Linux Debug 和 Release 构建下各 3 项全部通过后，移除了旧 `vendor/glib`、完整性清单及 Cargo patch 配置。官方 crate 的来源与 SHA-256 继续由 `Cargo.lock` 和 Cargo 注册表校验维护。

`rfd 0.18.0` 已包含 [上游通配修复](https://github.com/PolyMeilex/rfd/commit/ae1d26b3dadbcb3af33c0ef53501d6c75e86f02f)，GTK/zenity 的匹配全部选项使用 `*`，覆盖有后缀和无后缀文件；无需新增 rfd 本地副本。

## 已退役的 glib 0.18.5 安全回移

- 对应缺陷：`RUSTSEC-2024-0429` / `GHSA-wrw7-89jp-8q8g`。
- 原始源码：crates.io 的 `glib 0.18.5`，压缩包 SHA-256 为 `233daaf6e83ae6a12a52055f568f9d7cf4671dabb78ff9560ab6da230ce00ee5`，原始 VCS 提交为 `42b9caf98e03ded086362d9653ca58fe94dc8658`。
- 修复来源：[gtk-rs-core PR #1343](https://github.com/gtk-rs/gtk-rs-core/pull/1343)，合并提交 `05dff0ee696f9bcd8617cd48c4b812d046d440cb`。
- 2026-11-05 的修复将输出指针改为可变引用，解决优化构建下 Rust 别名规则被违反后可能出现的空指针访问。原有 121 个分发文件仅两行代码发生变化，并保留原始许可证和逐文件完整性清单。
- 修复提交 [`178fc54`](https://github.com/woooooooooolf/eRAW/commit/178fc549ba345af8033019dc8fab84d0110cf16c) 推送后，GitHub 自动将[告警 #2](https://github.com/woooooooooolf/eRAW/security/dependabot/2) 标记为 `fixed`。
- 以上本地补丁及完整性规则属于历史版本；升级后的主线通过官方已修复版本和持续的原生回归验证维护。历史 Release 及其资产保持不变。

## 持续验证与维护

`src-tauri/tests/glib_variant_str_iter.rs` 保留对 `next`、`next_back`、`nth`、`nth_back`、`last`、双向交错、空数组及 UTF-8/空字符串的回归，CI 和 Release 工作流继续在 Linux Debug/Release 两种构建中执行。退役的仅是旧本地源码完整性检查。

```sh
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo test --locked --release --manifest-path src-tauri/Cargo.toml --test glib_variant_str_iter
```

后续升级继续核对实际依赖解析和安全公告；出现需要回移的新问题时，再记录来源、许可证、完整性和回归证据。不配置全局审计忽略规则，不关闭漏洞提醒。
