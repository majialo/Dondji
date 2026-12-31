# Fusion Dev0.5 交付说明

Dev0.5 基于已验收 Dev0.4 固件 `7bc024e3` 和交付提交 `ee9d65b5`。本版构建提交为 `4f8c22df`，在独立 `feature/fusion-dev0.5` 分支。版本由 Fusion 预设统一供给关于页、UART 启动文本和设备发现版本。

## NOAA SAME 验收

据用户真机验收反馈，Dev0.4 已成功接收并解析 NOAA 实际广播的 RWT（Required Weekly Test，每周例行测试）。本次成功记录覆盖该例测接收与解析。Dev0.5 沿用相同的软件 AFSK 解调和解析，软件回归单独记录。图库里 NOAA 内容来自模拟报头，设备型号、台站、接收日期和报头重复次数未随实播结果提供。实际气象预警仍应通过官方渠道获得。

## 构建及验证

| 项目 | Dev0.4 | Dev0.5 |
|---|---:|---:|
| Flash（上限 120,832 B） | 113,720 B | 113,720 B |
| 静态 RAM（上限 16,384 B） | 14,096 B | 14,096 B |
| BIN 长度 | 113,720 B | 113,720 B |
| Flash 余量 | 7,112 B | 7,112 B |
| 静态 RAM 分配后余量 | 2,288 B | 2,288 B |

构建使用 xPack Arm GNU Toolchain 13.3.1、Fusion Release 预设、Ninja。交付版 About 构建日期为 2026-12-31。用独立源码归档和相同构建日期重建，BIN 与交付文件逐字节相同。与 Dev0.4 基线比较，长度相同，仅有 4 个字节变化，对应 3 处版本字符与 1 处编译日期字符。

- 干净编译通过。固件摘要见 [SHA256SUMS](SHA256SUMS)，可在本目录执行 `sha256sum -c SHA256SUMS` 核对。
- ARM ELF 验证通过 11 个按键、86 个路由用例，382 帧 LCD 用例和 DTMF 开关双向切换。信道保存对优化前后 ELF 各执行 30 例。
- 多普勒核心 90 项、接收适配器、SAME 解析及 53 种事件、两套字库和离线音频含 ADC 间断用例通过。实播 RWT 为前述用户验收记录。
- CPS 布局核对、串口标识及版本更新行为见[网页交接](CPS-HANDOFF.md)。

```sh
export SOURCE_DATE_EPOCH=1798675200  # 重现交付版的 UTC 构建日期
cmake --preset Fusion
cmake --build --preset Fusion
bash App/app/same/test/run.sh
python App/app/same/test/keys.py
python App/app/same/test/controls.py
mkdir -p /tmp/fusion-dev05-lcd
FW=build/Fusion/Dondji.fusion.elf python tests/fusion/display.py /tmp/fusion-dev05-lcd
```

ELF 测试需 Unicorn、pyelftools、Pillow。历史 Dev0.4 文件仍可从[版本历史](../../../CHANGELOG.md)和[用户手册](../manual.md)访问。
