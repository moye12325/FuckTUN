# v0.1.0 验证记录 · 2026-12-26

## 离线与桌面

- Windows x64 本地构建：`npm run build`（含 `tsc --noEmit`）、`cargo test --locked`（12 通过，3 项需显式启用）、`cargo build --locked --release`。CI 另用 Windows runner，不自动访问测速目标。
- `pwsh -NoProfile -File scripts/smoke.ps1`：隔离 HOME、AppData、XDG 和 WebView2 用户目录，用 UI Automation 操作真实桌面程序。修改已有 Git 代理 → 联动模拟的当前订阅 → 撤销两次并比对 Git 原文件 → 新建 npm 配置 → 开始、停止测速。发布 ZIP 解压到独立目录后通过 `-Executable` 指定解压后的程序复测通过。
- 真实用户配置只做读取；检测到本机的 Git、npm 用户文件状态与 Clash 混合端口、策略组、规则。**没有把测试规则写入真实订阅，没有验证真实客户端重载和最终节点。**

## 联网对照

同一台机器，同一公开仓库同一提交。单位为秒。各轮依次执行 GitHub 直连、经 Clash、GitLab 直连、经 Clash。第一次为初版测速引擎，第二、三次在最终构建，期间未更改测速引擎。失败不按零秒或零速处理。

| 公开仓库 | 提交 | pack 字节 | 路径 | 1 | 2 | 3 |
|---|---|---:|---|---:|---:|---:|
| GitHub cli/cli | `0c8853fe` | 16,366,186 | 直连 | 46.037 | 连接失败 | 63.553 |
| GitHub cli/cli | `0c8853fe` | 16,366,186 | 本地代理 | 3.797 | 3.980 | 3.665 |
| GitLab gitlab-org/gitlab-runner | `27dbb258` | 4,556,060 | 直连 | 3.469 | 3.289 | 3.184 |
| GitLab gitlab-org/gitlab-runner | `27dbb258` | 4,556,060 | 本地代理 | 5.652 | 3.435 | 3.110 |

11 个成功样本的 Git 连接日志中首次尝试地址符合预期。GitLab 的中位耗时是直连 3.289 s、经代理 3.435 s，差距很小且有反转。不能从这个结果推断其他网络、节点或仓库的表现。测速不会自动写规则。

### 复现

```powershell
# 在 src-tauri 目录执行。前端需已构建。会发起网络请求。
cargo test --locked -- --ignored --test-threads=1 --nocapture
```

`bench::network` 固定测试端口 7897，按样本输出 `Ok` 或 `Err`；测试进程成功不代表每次网络请求成功。端口不同请在桌面版指定。`bench::timeout` 验证超时退出，`local_scan` 仅做本机只读探测，要求已存在可读的 Clash Verge Rev 运行配置。
