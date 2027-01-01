# 分支管理与清理建议

快照基准为 [dev 47667706](https://github.com/majialo/Dondji/commit/47667706e5408185198c7850d6dbe393a0091e91)，维护分支创建前共 12 个远端分支和 10 个本地分支。时间为最后提交的 UTC 时间。独有数为 `git rev-list --count 47667706..分支`，只表示未包含在当时 dev 的提交数。相同补丁重放不等同于祖先关系。

| 位置 | 分支 | 末次提交 UTC | 提交 | 用途与版本 | 已入 dev | 独有数 | 建议 |
|---|---|---|---|---|---|---:|---|
| 远端 | `dev` | 2027-01-01 00:04:06 | [47667706](https://github.com/majialo/Dondji/commit/47667706e5408185198c7850d6dbe393a0091e91) | Fusion 主线，Dev0.5.2，PR #7 | 是 | 0 | 保护，固件 PR 目标 |
| 远端 | `feature/doppler` | 2026-12-28 03:02:22 | [7c976ac7](https://github.com/majialo/Dondji/commit/7c976ac7be7110b2cf85ef7f6ad35926779b24dd) | 早期接收专用多普勒移植，Dev0.4 前 | 是 | 0 | 可清理 |
| 远端 | `feature/fusion-about` | 2026-12-29 07:20:21 | [ab5b2feb](https://github.com/majialo/Dondji/commit/ab5b2feb3938ee31d4db5e03cf4062c914b3301d) | 早期两页 About，Dev0.4 前身 | 否 | 1 | 保留，有独立改动，后续 UI 仅参考其布局 |
| 远端 | `feature/fusion-cw-local` | 2027-01-01 00:03:23 | [78e29a25](https://github.com/majialo/Dondji/commit/78e29a256157d41083063e918dda1db574106b92) | Dev0.5.2 本地 CW，PR #7 | 是 | 0 | 可清理，候选另有独立分支 |
| 远端 | `feature/fusion-cw-sidetone` | 2027-01-01 02:28:51 | [77b9645b](https://github.com/majialo/Dondji/commit/77b9645b769af538230f0524d7f5175520f933eb) | Dev0.5.3 侧音修复候选，PR #8 | 否 | 4 | 保护，待真机验收 |
| 远端 | `feature/fusion-dev0.5` | 2026-12-31 07:02:58 | [7a56c00b](https://github.com/majialo/Dondji/commit/7a56c00b7a5bca1f4db94337877a6264ed440da7) | Dev0.5 交付与图库，PR #5 | 是 | 0 | 可清理 |
| 远端 | `feature/fusion-integrity` | 2026-12-31 21:00:03 | [7ddf5379](https://github.com/majialo/Dondji/commit/7ddf53798e2132023894e43fba90bec711191dac) | 由 Dev0.4 完整性分支续作 Fusion CPS | 否 | 5 | 保护，Pages 使用 /docs |
| 远端 | `feature/fusion-release-automation` | 2026-12-31 17:03:50 | [142a1107](https://github.com/majialo/Dondji/commit/142a11073eab7b4b09dc08188db21f7612e1af67) | Dev0.5.1 发布工具，PR #6 | 是 | 0 | 可清理，保留所有取号标签 |
| 远端 | `feature/fusion-ui` | 2026-12-29 21:31:48 | [54ece14f](https://github.com/majialo/Dondji/commit/54ece14f8acac1df8a2c40d476280039b2ace910) | Dev0.4 UI 统一、关于图标修复 | 是 | 0 | 可清理 |
| 远端 | `feature/fusion-uvk1-feedback` | 2026-12-29 05:36:39 | [c7bcf648](https://github.com/majialo/Dondji/commit/c7bcf6489b4a6fc4ce432ff72e592c5bd4396fb8) | PR #3 K1 反馈及移除 Yan ID，Dev0.4 前 | 是 | 0 | 可清理 |
| 远端 | `feature/noaa-same` | 2026-12-29 10:09:11 | [b198ecc0](https://github.com/majialo/Dondji/commit/b198ecc010929d947adec7a131a1b2cb3e93d840) | PR #4 早期硬件 FSK 实验，Dev0.4 前 | 是 | 0 | 可清理，保留许可与失败记录 |
| 远端 | `motorola_r7` | 2026-12-31 00:28:58 | [0683c777](https://github.com/majialo/Dondji/commit/0683c77797e5579a64df11b196f3189e102e04e7) | 默认及稳定线，PR #1 的独立合并点 | 否 | 1 | 保护，不同步改写 |
| 本地 | `feature/fusion-controls` | 2026-12-30 18:17:31 | [5dffb78c](https://github.com/majialo/Dondji/commit/5dffb78c0f3792ad6e3f7d1f96bd0a55c7da2647) | Dev0.4 键位及手册 | 是 | 0 | 本地可清理 |
| 本地 | `feature/fusion-cw-local` | 2027-01-01 00:03:23 | [78e29a25](https://github.com/majialo/Dondji/commit/78e29a256157d41083063e918dda1db574106b92) | Dev0.5.2 本地 CW，PR #7 | 是 | 0 | 可清理，候选另有独立分支 |
| 本地 | `feature/fusion-cw-sidetone` | 2027-01-01 02:28:51 | [77b9645b](https://github.com/majialo/Dondji/commit/77b9645b769af538230f0524d7f5175520f933eb) | Dev0.5.3 侧音修复候选，PR #8 | 否 | 4 | 保护，待真机验收 |
| 本地 | `feature/fusion-dev0.5` | 2026-12-31 07:02:58 | [7a56c00b](https://github.com/majialo/Dondji/commit/7a56c00b7a5bca1f4db94337877a6264ed440da7) | Dev0.5 交付与图库，PR #5 | 是 | 0 | 可清理 |
| 本地 | `feature/fusion-integrity` | 2026-12-30 23:20:21 | [ee9d65b5](https://github.com/majialo/Dondji/commit/ee9d65b539cc408ee03a44ee7b42fa42ae833f68) | Dev0.4 完整性固件交付，早于远端 CPS | 是 | 0 | 保护，不能用此本地头覆盖远端 |
| 本地 | `feature/fusion-release-automation` | 2026-12-31 17:03:50 | [142a1107](https://github.com/majialo/Dondji/commit/142a11073eab7b4b09dc08188db21f7612e1af67) | Dev0.5.1 发布工具，PR #6 | 是 | 0 | 可清理，保留所有取号标签 |
| 本地 | `feature/fusion-ui` | 2026-12-29 21:31:48 | [54ece14f](https://github.com/majialo/Dondji/commit/54ece14f8acac1df8a2c40d476280039b2ace910) | Dev0.4 UI 统一、关于图标修复 | 是 | 0 | 可清理 |
| 本地 | `feature/fusion-ui-audit` | 2026-12-29 21:45:50 | `55be8aa9` | Dev0.4 UI 审查 | 否 | 1 | 保留，git cherry 显示等价补丁已在 897eb6c3 重放 |
| 本地 | `feature/noaa-same` | 2026-12-29 10:09:11 | [b198ecc0](https://github.com/majialo/Dondji/commit/b198ecc010929d947adec7a131a1b2cb3e93d840) | PR #4 早期硬件 FSK 实验，Dev0.4 前 | 是 | 0 | 可清理，保留许可与失败记录 |
| 本地 | `work` | 2026-12-29 06:46:18 | [9b768fdc](https://github.com/majialo/Dondji/commit/9b768fdc5680439b9c21e792f9abbb279b254623) | PR #3 后的旧工作基线 | 是 | 0 | 本地按需保留 |

本轮新增 `chore/fusion-repository-cleanup`，从 47667706 分出，仅维护文档和清理文件，不分配固件版本。其最新提交和合并状态见 [GitHub 历史](https://github.com/majialo/Dondji/commits/chore/fusion-repository-cleanup)。本地跟踪引用 origin/about 和 origin/pr4 分别指向 ab5b2feb 与 b198ecc0，未出现在远端 heads。origin/HEAD 是默认分支的符号引用。

## 远端可清理候选

仅建议，未删除。清理前重新获取远端头，检查开放 PR、下载链接与下游依赖，确认仍为 dev 祖先。保留发布标签、固件和验收证据。

- `feature/doppler` · 早期接收专用多普勒移植，Dev0.4 前
- `feature/fusion-cw-local` · Dev0.5.2 本地 CW，PR #7
- `feature/fusion-dev0.5` · Dev0.5 交付与图库，PR #5
- `feature/fusion-release-automation` · Dev0.5.1 发布工具，PR #6
- `feature/fusion-ui` · Dev0.4 UI 统一、关于图标修复
- `feature/fusion-uvk1-feedback` · PR #3 K1 反馈及移除 Yan ID，Dev0.4 前
- `feature/noaa-same` · PR #4 早期硬件 FSK 实验，Dev0.4 前
