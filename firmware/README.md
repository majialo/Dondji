# Fusion 固件发布

按版本从新到旧排列。File 是本目录内的原始 BIN 文件名，Commit 是构建源码的完整 Git SHA，Date 为 UTC 构建日期。适用机型均为项目支持的 PY32F071 硬件。下载后请核对 SHA-256。

| Version | File | SHA-256 | Commit | Date | Models |
|---|---|---|---|---|---|
| Dev0.5.3 | Fusion-Dev0.5.3.bin | 3c3a8b6c0919497e32d8f33cdd219fd06324f102563ace972118267f1ca91e21 | c7e8d5e6221531200ae693e07de1f45918712eeb | 2027-01-01 | UV-K1, UV-K5(8)/K6 V3 |
| Dev0.5.2 | Fusion-Dev0.5.2.bin | 764fac1d4a8da6a8ddfe76d8122975c0c5d739f5a662b95b97182eaf717a39e8 | 3c2945bc91f814eb8ad0e2b0d9b0f69304934aaf | 2027-01-01 | UV-K1, UV-K5(8)/K6 V3 |
| Dev0.5.1 | Fusion-Dev0.5.1.bin | 3db8dd786f13afaf462c96b5c0b8c9dbc2d5d2b80a38a814e3e0a4a00f41dbce | ae3b0344d3a4ad21af21adb3d9cd112395caf8f8 | 2026-12-31 | UV-K1, UV-K5(8)/K6 V3 |
| Dev0.5 | Fusion-Dev0.5.bin | da516622c0a1f34f4cf2b6304aa94463c5ca03927ea8efc88b09dc9cedc52aca | 4f8c22dfb0e47acd4c4e7a3e35f97395b325e716 | 2026-12-31 | UV-K1, UV-K5(8)/K6 V3 |
| Dev0.4 | Fusion-Dev0.4.bin | 5b2abcf21d3993c741534e80d1745d5b2b0c1232480ca78762a4e24376426eb6 | 7bc024e311a836f5f419678ddc02e8db8e4c6665 | 2026-12-30 | UV-K1, UV-K5(8)/K6 V3 |

## Dev0.5.3

[下载 Fusion-Dev0.5.3.bin](Fusion-Dev0.5.3.bin)

- CW 侧音修复候选，复用原版 PlayTone 提示音路径，点划结束时静音并断开扬声器。退出恢复 REG_50 及原接收状态。
- Flash 117,556 B，静态 RAM 14,272 B，BIN 117,556 B。
- **测试**　ARM ELF 模拟检查三档侧音配置、点划间静音、暂停、持键退出和接收及省电状态恢复。真实声音、底噪和物理射频隔离待验收。
- **兼容性**　沿用 Dev0.5 系列配置布局和 Dev0.5.2 键位、编解码、速率及界面。仅本地音频，未加入无线电 CW 收发。

## Dev0.5.2

[下载 Fusion-Dev0.5.2.bin](Fusion-Dev0.5.2.bin)

- F+7 打开本地 CW 手动练习与文字转码，支持九键输入、5–40 WPM、侧音选择及循环播放。长按 7 保留原功能。
- Flash 117,600 B，静态 RAM 14,272 B，BIN 117,600 B。
- **测试**　主机转码和时序、ARM ELF 按键及寄存器模拟、382 帧界面、信道保存、多普勒与 SAME 软件回归通过。扬声器、按键手感和物理射频隔离待真机验收。
- **兼容性**　沿用 Dev0.5 系列配置布局。练习内容仅在当前会话保留，无无线电 CW 收发功能。

## Dev0.5.1

[下载 Fusion-Dev0.5.1.bin](Fusion-Dev0.5.1.bin)

- 引入分支补丁号、关于页八位构建 SHA 和统一发布流程。设备发现版本为 F4HWN Dev0.5.1，启动文本为 `UV-K5 Firmware, EGZUMER+F4HWN Dev0.5.1\r\n`。
- Flash 113,856 B，静态 RAM 14,096 B，BIN 113,856 B。
- **测试**　97 个按键与路由用例、382 帧 LCD、信道保存、标记边界、多普勒与 SAME 软件回归通过。真机升级及 CPS 连机待验。
- **兼容性**　沿用 Dev0.5 配置布局。Dev0.5 或同系列补丁升级仅更新 0x00A160 的 16 B 版本槽，保留锁键与反色等设置。跨系列沿用原初始化。

## Dev0.5

[下载 Fusion-Dev0.5.bin](Fusion-Dev0.5.bin) · 交付提交 7a56c00b，原件位于 docs/fusion/Dev0.5/Dondji-Fusion-Dev0.5.bin。

- 更新版本标识、README、变更历史与分类图库。配置布局沿用 Dev0.4，版本切换时原初始化流程会清除锁键等设置。
- Flash 113,720 B，静态 RAM 14,096 B，BIN 113,720 B。
- 382 帧、97 个按键与路由用例、信道保存、多普勒和 SAME 软件回归通过，独立构建与原件一致。

## Dev0.4

[下载 Fusion-Dev0.4.bin](Fusion-Dev0.4.bin) · 最终验收交付 ee9d65b5，原件位于 docs/firmware/Dondji.fusion.bin。此前同名阶段构建保留在原 Git 历史中。

- 统一双守界面、快捷键和保护提示，加入 SAME 软件解调，降低信道保存栈占用。
- Flash 113,720 B，静态 RAM 14,096 B，BIN 113,720 B。
- 382 帧、97 个按键与路由用例、信道保存、多普勒和 SAME 软件回归通过。用户已成功接收并解析实播 RWT。气象安全预警请同时参考官方渠道。
- 本版是后续配置兼容性基线。[操作手册](../docs/fusion/Fusion-Dev0.4.pdf) · [历史报告](../docs/fusion/integrity.md)

### 维护与 CPS 解析

表头与分隔行固定。每条记录为单行六列纯文本，文件名相对本目录，摘要为 64 位小写十六进制，版本按数字比较。旧版 Dev0.4、Dev0.5 的补丁号按 0 解析。表后每版一个同名二级标题，记录顺序与表一致。

开发者从仓库根目录执行以下命令。创建分支前须有 origin 写权限和干净工作区。

1. 用 `python tools/fusion_release.py branch 功能名` 创建并切换开发分支。使用英文小写、数字及连字符。脚本以远端 dev 为起点，原子推送新分支和永久占号标签 fusion-reserved/DevX.Y.Z。并发冲突重新取号。普通 git switch 和网页建分支不运行此命令。分支内提交沿用同一版本。
2. 开发并提交，执行 `python tools/fusion_release.py build`。安装 Arm GNU 13.3.1、CMake 和 Ninja。关于页显示版本与构建提交前八位。使用提交 UTC 日期作为构建日期。
3. 完成验收后，在干净工作区执行 `python tools/fusion_release.py publish --notes "改动说明" --tests "实际测试结果" --compat "兼容性说明"`。脚本重建已验收的 HEAD，写入 BIN、清单和项目入口。检查变更后提交并推送，PR 指向 dev。
4. 合并前执行 `git fetch origin dev` 和 `python tools/fusion_release.py check --base FETCH_HEAD`。优先合并低版本。若高版本先合并，落后分支应在最新 dev 上重新开分支取号、迁入功能提交并重新验收。文档或发布提交的 SHA 与构建 SHA 分开记录。合并请保留原提交。
5. 设备发现字段为 16 B，含 F4HWN 前缀和 NUL，版本最多 9 个 ASCII 字符。达到容量上限会停止分配，需明确规划下个系列。当前版本取首行，下载路径为 firmware/ 加 File。

[早期项目沿革](../CHANGELOG.md)
