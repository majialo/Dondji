**Fusion Dev0.5.2** · [固件 BIN](firmware/Fusion-Dev0.5.2.bin) · [发布清单、校验值与兼容性](firmware/README.md)

<div align="center">

# Dondji Fusion · Peter Edition

[**Fusion CPS**](https://majialo.github.io/Dondji/)　·　[中文](README.zh.md)　·　[English](README.en.md)　·　[GitHub](https://github.com/majialo/Dondji/tree/dev)

`PY32F071`　`UV-K1 / UV-K5(8) / K6 V3`　`Apache-2.0`

</div>

Fusion 是基于 BD1AHN 的 Dondji（叮咚鸡）开发的中文手持电台固件。它把卫星过境跟踪、北美气象警报解析和本地摩尔斯练习放进一块 128×64 的屏幕。

**安装**　下载页首 BIN，用桌面版 Chrome 或 Edge 打开 [Fusion CPS](https://majialo.github.io/Dondji/)。先备份本机校准、配置和信道，再按[安装指南](docs/fusion/manual.md#硬件与安装)操作。请从 `dev` 获取 Fusion，仓库默认分支为 `motorola_r7`。

## 核心功能

- **日常收听**　单守与双 VFO、中文信道名、扫描列表与范围、频谱观察、频率检测、FM 广播、实时 DTMF 和 MDC1200 来显。
- **气象接收**　七个 NOAA 频道，软件解调 SAME 报头，显示中文事件、地区码、发布时间及有效时长。
- **本地 CW**　直键练习、九键文字转码、5–40 WPM。Dev0.5.2 真机反馈显示识别与进度正常，但有底噪且无侧音。修复候选见 [PR #8](https://github.com/majialo/Dondji/pull/8)。

### 🛰️ 自动多普勒频移补偿

卫星接近和远离时，地面接收到的频率会变化。先调好下行频率，长按 **0** 进入跟踪页，按 **4** 依次输入距升起时间、过境时长、最高仰角和轨道高度。倒计时结束后，电台按过境模型计算频移并动态调整接收频率。用 **↑ / ↓** 手动微调，按 **✱** 切换步进。

计算在机内完成，跟踪过程中无需连接电脑。**补偿期间只接收，禁止发射。** Fusion 将 [MarcBoettinger 的 MIT 算法与输入逻辑](https://github.com/MarcBoettinger/uv-k1-k5v3_Doppler/tree/5ba41259fe4868784fe08783a2392929d825e402) 移植到 Dondji，接入本机调谐、显示和退出恢复。[操作与模型说明](App/app/doppler/README.md)

#### 一份来自约 400 公里高空的新年祝福

2026 年 12 月 31 日，在美国俄克拉荷马州 Norman，操作者使用搭载 Fusion Dev0.5.3 候选固件的全胜手持对讲机，通过 Fusion 内置的自动多普勒补偿跟踪国际空间站下行信号。**外部 SSTV 软件**将收到的音频解码为这张新年贺图。

<p align="center"><img src="docs/fusion/reception/iss-sstv/20261231_232410.png" alt="ISS SSTV · 2/12 · NA1SS / RS0ISS"></p>

| 测试项目 | 实际接收条件 |
|---|---|
| 接收日期 | 2026-12-31 CST |
| 接收地点 | Norman, Oklahoma, USA |
| 接收设备 | 全胜手持对讲机 |
| 固件版本 | Fusion Dev0.5.3（实测候选版，未合并） |
| 构建提交 | [c7e8d5e6](https://github.com/majialo/Dondji/commit/c7e8d5e6221531200ae693e07de1f45918712eeb) |
| 接收天线 | 约 40 cm 普通柔性鞭状天线 |
| 多普勒补偿 | Fusion 内置自动频移补偿 |
| 图像解码 | 外部 SSTV 解码软件 |
| 图像编号 | 2/12 |
| 空间站呼号 | NA1SS / RS0ISS |

[接收记录](docs/fusion/reception/README.md)仅说明这次接收条件，未测量补偿精度或性能增益。

## NOAA SAME 实播验收

Dev0.4 已在真机接收并解析 NOAA 广播的 **RWT（每周例行测试）**。[验收记录](docs/fusion/Dev0.5/README.md)来自用户实测反馈。下方为软件模拟画面。一次例测不能保证收到每条警报，请同时关注官方预警渠道。

## LCD 界面图库

| 单守 | 双守 | SAME 模拟警报 |
|---|---|---|
| ![VFO](docs/fusion/gallery/vfo/single.png) | ![Dual VFO](docs/fusion/gallery/vfo/dual.png) | ![SAME](docs/fusion/gallery/same/noaa-alert.png) |
| **Doppler** | **FM** | **CW** |
| ![Doppler](docs/fusion/gallery/doppler/doppler-track.png) | ![FM](docs/fusion/gallery/radio/fm.png) | ![CW](docs/fusion/gallery/cw/play.png) |

[分类图库](docs/fusion/gallery/README.md)标注了每幅 128×64 画面的版本和模拟环境。

## 支持机型与快速上手

仅适用于项目支持的 **PY32F071** 版 UV-K1 和 UV-K5(8) / K6 V3。请核实主板及处理器，勿凭外壳选固件。中文显示需要[外部字库](docs/font/cn_font.bin)，关于页显示 CN Font OK 时无需重写。

主界面先短按并松开 F，再按数字。直接长按无需先按 F。

| 组合键 | 功能 | 直接长按 | 功能 |
|---|---|---|---|
| F+0 | FM 广播 | 0 | 多普勒补偿 |
| F+1 / 2 / 3 | VFO 换频段 / 双守切换主路 / 频率与信道切换 | 3 | 频谱 |
| F+4 / 5 / 6 | 频率检测 / NOAA / 六档功率 | 5 | NOAA SAME |
| F+7 | CW 练习 | 7 | 信道扫描列表或双 VFO 范围 |
| F+8 / 9 / ✱ | 收发反转 / 呼叫信道 / 扫描 | F | 锁定或解锁 |

## 手册与更新日志

[操作手册](docs/fusion/manual.md) · [版本与校验](firmware/README.md) · [历史更新](CHANGELOG.md) · [文档索引](docs/fusion/README.md)

## 编译与开发

在仓库根目录使用 xPack Arm GNU 13.3.1-1.1、CMake、Ninja 和 Python 3。最后一条命令校验发布清单。

```sh
cmake --preset Fusion
cmake --build --preset Fusion
python3 tools/fusion_release.py check
```

产物为 `build/Fusion/Dondji.fusion.bin`。本地构建带当前提交标识。下载已验收的历史文件请使用发布清单。

## 分支与版本管理

固件 PR 指向 `dev`。`motorola_r7` 为稳定分支，`feature/fusion-integrity` 的 `/docs` 托管 CPS。新固件功能用 `python3 tools/fusion_release.py branch <slug>` 取号，同一分支由 Git SHA 区分构建。文档维护不取号。[分支清单](docs/fusion/branches.md)

## 开源致谢

| 项目 | 贡献与关系 | 许可证 |
|---|---|---|
| [DualTachyon/uv-k5-firmware](https://github.com/DualTachyon/uv-k5-firmware) | 早期 UV-K5 开源固件重实现 | Apache-2.0 |
| [OneOfEleven/uv-k5-firmware-custom](https://github.com/OneOfEleven/uv-k5-firmware-custom) | 衍生定制固件，经 egzumer 继承 | Apache-2.0 |
| [fagci/uv-k5-firmware-fagci-mod](https://github.com/fagci/uv-k5-firmware-fagci-mod) | 另一条修改分支，经 egzumer 继承 | Apache-2.0 |
| [egzumer/uv-k5-firmware-custom](https://github.com/egzumer/uv-k5-firmware-custom) | 合流上述两个定制分支 | Apache-2.0 |
| [armel/uv-k5-firmware-custom](https://github.com/armel/uv-k5-firmware-custom) | F4HWN 固件技术沿革 | Apache-2.0 |
| [EthanYan6/Dondji](https://github.com/EthanYan6/Dondji) | BD1AHN 直接上游，继承中文 UI、输入法、CW 练习器与网页工具基础 | Apache-2.0 |
| [MarcBoettinger/uv-k1-k5v3_Doppler](https://github.com/MarcBoettinger/uv-k1-k5v3_Doppler) | 移植频移算法及输入代码 | [MIT](App/app/doppler/LICENSE) |
| [cuppa-joe/dsame](https://github.com/cuppa-joe/dsame) | SAME 字段拆分逻辑移植为 C | [ISC](App/app/same/LICENSE-dsame) |
| [cbs228/sameold](https://github.com/cbs228/sameold) | 重复报头与错误处理参考，未移植 Rust 解调器 | [MIT](App/app/same/LICENSE-sameold) / Apache-2.0 |

[上游 Dondji 网站](https://ethanyan6.github.io/Dondji/)由原项目维护。实播记录由用户提供。[dsame 录音](https://github.com/cuppa-joe/dsame/tree/master/sample%20alert)与 [sameold 样本](https://github.com/cbs228/sameold/tree/develop/sample)用于[离线测试](docs/fusion/history/audit.md)，[来源及许可](App/app/same/README.md)随项目保留。

## 许可证与免责声明

源代码采用 [Apache-2.0](LICENSE)，第三方组件保留各自许可。Dondji（叮咚鸡）名称、标识和官方身份由 BD1AHN 管理。Fusion 是独立衍生项目。品牌授权与官方合作请联系 BD1AHN。请阅读 [NOTICE](NOTICE)、[商标政策](TRADEMARK.md)及[商业使用说明](COMMERCIAL_USE.md)。刷机前备份，遵守所在地无线电法规，自行承担使用风险。
