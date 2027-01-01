# Fusion 软件 AFSK 接收

主界面 F+5 或长按 5。参阅[操作手册](../../../docs/fusion/manual.md)及[开发报告](../../../docs/fusion/history/audit.md)。旧硬件方案在 K1、K6 V3 未通过，以下只作历史记录。不得作为唯一安全预警来源。

用户已在 Dev0.4 真机上成功接收并解析 NOAA 实际广播的 RWT（每周例行测试）。Dev0.5 继承此接收实现并通过现有软件回归，见[验收记录](../../../docs/fusion/Dev0.5/README.md)。

## 来源

- [dsame.py](https://github.com/cuppa-joe/dsame/blob/23cdd5d03419c3ed316673c81a6cad436e429fbb/dsame.py) 的前后段和地区字段拆分改写为定长 C，见 [ISC 声明](LICENSE-dsame)。
- [sameold](https://github.com/cbs228/sameold/tree/dd5d7c917364294448460666f5a94fc9e1fd6f70/crates/sameold/src/receiver) 的重复判定和错误处理思路，采用完整报头比较，未移植 Rust 解调或逐位多数纠错。MIT / Apache-2.0 双许可，随附 [MIT 声明](LICENSE-sameold)。分发时连同以上声明和原项目许可一并保留。

## 当前实现与测试

软件 AFSK 解调见 [modem.c](modem.c)，字段解析、重复确认及事件映射见 [same.c](same.c) 与 [events.c](events.c)。在仓库根目录执行 `sh App/app/same/test/run.sh` 运行离线回归。实播与模拟结果见[接收记录](../../../docs/fusion/reception/README.md)。

<details>
<summary>历史 FSK 实验版，已停用。以下按键、资源数字及验收步骤仅适用于旧构建。</summary>

### Fusion NOAA SAME 接收实验版

**只能用于接收验收。尚无 BK4829 真机解调结果，不能作为可靠的气象安全预警设备。** 本次没有刷机或发射任何信号。以 dev 合并 PR #3 后的 9b768fdc 为基准，包含 c7bcf648。本分支固件来自 fd70ef32。

## 操作与验收

- [ ] 在普通主界面退出扫描、FM 广播和数字输入，松开 PTT，长按 7。F+7 空闲。检查频道、频率和电池，左右方向键（键盘标识 UP/DOWN）循环切换 162.400、162.425、162.450、162.475、162.500、162.525、162.550 MHz。切台和退出会清空本次记录。
- [ ] 选择当地能清楚听见天气语音的频道。静噪只门控扬声器。等待背光熄灭，确认仍能接收。此页面独占接收机，常规按键、VOX、双守、省电及串口命令处理暂停。低电量保留闪烁和保护关机，跳过会使用 TX DSP 的提示音。
- [ ] 仅被动等待当地 NOAA 例行广播，使用另一台已验证接收机对照。严禁发射模拟警报。观察正在监听、检测到同步、正在接收、解析失败或接收成功。检查语音和数据能否共存。若只有语音，记录频道、日期时间、对照机的事件和本机到达的状态。
- [ ] 核对 RWT 等事件的中文、原码、首个地区及 +时:分。? 表示单份，OK 表示 12 秒窗口内至少两份完整报头一致，无纠错或真实性保证。MENU 逐个查看地区，末页再按回摘要。详情含来源、台标、UTC 年内日序和时分。无 RTC 倒计时。NNNN 后保留记录，不能据此判断仍在生效。
- [ ] EXIT 后松开按键，核对原 VFO、模式、静噪、语音、频谱仪、F+0、多普勒、MDC1200 正常来波接收和写频连接。不要通过按 PTT 发射来验证隔离。功放状态、耗电及栈水位应在具备无发射保护的台架上复核。

## 依据与限制

[47 CFR §11.31](https://www.law.cornell.edu/cfr/text/47/11.31) 规定 520.83 bit/s，Mark 2083.3 Hz、Space 1562.5 Hz、16 个 AB 前导和重复结构。[NWS 事件表](https://www.weather.gov/dsb/eventcodes) 的 32 个天气、17 个非天气、4 个管理事件采用自译中文，Watch 用预警，Warning 用警报。未知码保留三个字母。地区只检验位数和数字，未核实地理分配。

[BK4829 数据手册](https://manuals.plus/m/b03fb6dba016158ab9f4b5b3d1aeb1d9ea178efc44cc11c2c08398621553cdc9.pdf) 支持片上 FSK，未找到证明以下配置兼容的依据。候选值独立取自 [BK4819 v3 寄存器表](https://alfaexploit.com/files/BK4819V3Registers_List_20201218.pdf) 和本项目接收驱动。以下均待实测。

| 寄存器 | 假设 |
|---|---|
| 58、59 | RX 模式 000、带宽 010、使能。只清 RX FIFO、四字节同步、无扰码、RX 使能 |
| 5A、5B | AB 低位先到，按 D5 重复四次同步。芯片能否在非 AA/55 前导上锁定未知 |
| 5C、5D | 清 CRC 使能位，512 字节上限，完整报头或结束码提前重装 |
| 5E、5F | 单字阈值、低字节先读、逐字节反位序。按八字 FIFO 估计约 246 ms，接收期间轮询间隔达 210 ms 视作可能溢出并丢弃。没有可证实的硬件溢出标志，不能保证识别所有丢字 |
| 70、72 | Tone2 零增益使能，假定 26 MHz 公式和波特率控制字 5377，音调由 SAME 模式决定 |
| 3F、0C、02 | 轮询同步、FIFO 和结束中断。同步后最长 5 秒，异常重装，未同步时保持等待 |

MDC1200 当前用 ADC 软件接收。复用原独占模式入口停采样，保留设置，退出由正常 10 ms 任务按门控重新采样。中途的 MDC 帧不续接。恢复配置不回放挂起中断或 FIFO 内容。未使用 Ferrite、multimon-ng、软件音频解调或调试串口。

## 软件复核

仓库根目录使用 xPack Arm GNU 13.3.1-1.1、CMake、Ninja 和 Fusion Release LTO。主机测试用 GCC、ASan 和 UBSan。ELF 测试需 Python unicorn 和 pyelftools。

```sh
cmake --preset Fusion
cmake --build build/Fusion
sh App/app/same/test/run.sh
python3 App/app/same/test/keys.py
```

主机断言通过，覆盖 53 码、1–31 地区和越界、截断、非法字段、重复与冲突、NNNN、模拟 FIFO 字序、超时、疑似溢出、重新接收、菜单和频道、PTT 与侧键、寄存器和开启 MDC 的 EEPROM 恢复。多普勒核心 90 项零失败。两份 cn_font.bin 索引均覆盖检查的 122 个汉字。虚拟 Thumb CPU 直接执行 MAIN_ProcessKeys 的 7 个场景通过。按键扫描电路、屏幕实际像素、ADC 重启、射频、UART/USB 真机交互未测。

| 阶段 | Flash B | 较上步 B | RAM B |
|---|---:|---:|---:|
| dev | 115372 | — | 14552 |
| 解析器 | 116188 | 816 | 14552 |
| 中文表 | 117232 | 1044 | 14552 |
| 接收驱动 | 117784 | 552 | 14552 |
| 界面、按键、恢复和字段校验 | 118868 | 1084 | 14552 |
| 低电量隔离 | 118900 | 32 | 14552 |
| 第八位兼容及最终构建 | 118908 | 8 | 14552 |

前三个模块尚无调用入口，按阶段用链接器 -u 保留 same_byte、再加 same_event、最后 same_poll/same_start/same_event。表中为实测阶段差值，跨模块 LTO 会改变分摊。最终普通链接新增 3536 B，Flash 余 1924 B，RAM 余 1832 B。ELF/MAP 中事件表 987 B，1024 B 频谱瀑布缓冲与接收状态互斥共用。基线已有 newlib nano 的 snprintf 和 _malloc_r，新模块没有分配调用、浮点或新增运行库。

-fstack-usage 和 -fcallgraph-info=su 链接所得二进制哈希相同。main 112 B，APP_RunReceiver 216 B，含低电量关机、状态栏和字库显示路径的可见最长直接调用链合计约 776 B。链接脚本已预留 1024 B 栈。间接调用、库内部和中断叠加未计入，不能作为最坏栈上界。

[历史 FSK 构建的固件（b198ecc0 归档）](https://github.com/majialo/Dondji/blob/b198ecc0/docs/firmware/Dondji.fusion.bin) SHA-256 为 `d58df9cb5252dfa5299602a7cd17239074ed116899020c9c5e681318ad6fc156`。

</details>
