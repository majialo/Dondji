# Fusion Dev0.4 集中验收记录

远端 dev 54ece14f 未含上轮 55be8aa9，已在 feature/fusion-controls 以 897eb6c3 重放。构建为 2fa3a539，后续只加测试与文档。无真机、无无线发射。未改稳定分支。

| 阶段 | Flash B | 差值 B |
|---|---:|---:|
| dev 干净构建 |118404| — |
| 上轮 UI 重放 |118564|+160|
| 52cf32d7 双守迁移并排除旧绘制路径 |114596|−3968|
| e511d51a 合并多行渲染 |114348|−248|
| b68df47a 固定中文启动菜单 |114252|−96|
| 42fee27f 入口 |114244|−8|
| 移除硬件 FSK，保留解析器的测量链接 |113596|−648|
| e44c79f4 软件接收 |114524|+928|
| c630ca56 电池调度及中断统计 |115036|+512|
| 520bb9f3 按键重复抑制 |115092|+56|
| 2fa3a539 DTMF 清除表尺残影 |115164|+72|

所有阶段 RAM 14552 / 16384 B，余 1832 B。Flash 上限 120832，余 5668 B。对 dev 减少 3240 B，对审查版减少 3400 B。键位合计 +48 B。GCC 13.3.1、Fusion preset、LTO，按相邻链接差计算。中间测量用单字节输入占位保留 same_byte，纯空实现为 112660 B，会把解析器优化掉。拆分值包含链接优化影响。手册不入固件。

## 入口清单

- GUI 分派到 UI_DisplayMain、UI_DisplayStatus、UI_DisplayMenu、UI_DisplayScanner。单守、双守、MR、数字输入、五图标、菜单浏览与编辑、确认、两页 About、扫描及 FM 保留。普通 53 项，扩展 58 项。按键另见下节。
- 旧双守依赖范围扫描或 DTMF 输入。联系人赋值入口依赖未启用的 ENABLE_DTMF_CALLING。图册 dual-dtmf 是注入标志，未作为正常入口。Fusion 不再编译旧面板循环，非 Fusion 条件编译源码保留。双端点显示迁到下窗，实时 DTMF 有数据时借用底栏。仅主模式维持原样。
- 保留事件绘制，包括锁键、低电、MDC 来显、话筒、忙碌及保护、开机松键和错误提示、外部开机图。频谱单独循环，NOAA 和多普勒共享 APP_RunReceiver。未启用的 VOX、游戏、空中复制和联系人呼叫未引入。旧英文启动菜单在固定中文构建排除，未全库删除其它预设或 ASCII 共用资源。
- 最终 250 帧，249 个共用场景逐像素对比，245 个完全一致。差异为 dual-dtmf、dual-live-input、dual-live 及 About 资源数字，新增 dual-range。频谱、开机、话筒共 11 帧为同源保留绘制符号的辅助链接。测试强制菜单及模拟状态不等于真实入口。未穷举所有跨模式组合。

## ADC 与软件回归

PA4 / ADC4，TIM3 12500 Hz，24 点滑动正交相关，空间与标记音每窗 3、4 周期。边沿逐样本校时，连续四字节 AB 后低位优先，64 字节环，前台调用不变的解析器。MDC 仍用 14400 Hz。接收器与频谱互斥共用 1024 B。无新增串口命令。

电池请求优先等空闲，活动帧最多延后 4 秒，低电不等。500 ms 保护服务保留。电池首次转换丢弃，恢复音频舍弃两点，清空半帧并重新捕获。运行中调试器查看 receiverScratch.wx.af 的 active、samples、raw、head、preambles、valid、errors、pauses、pauseUs、gapUs、missed、totalMissed 及 data.confirmed。pauseUs 是切换过程计时，gapUs 是相邻可用采样时间差，丢点按 80 µs 时隙折算。切台或退出会清除。没有真机时长或丢点实测值。

软件执行 sh App/app/same/test/run.sh、keys.py、controls.py，见 regression.txt。90 项多普勒、53 事件和解析边界通过。噪声、振幅、截断、丢样、±55 Hz 与 ±1.2% 联合偏差均确认，偏差场景各只成功两份。前导、报头、NNNN 分别强制断开 6 点再弃 2 点，三组有效报头数 3、2、2，无新增错报。主机替身验证等待上限与关机路径。

[dsame RWT 样本](https://github.com/cuppa-joe/dsame/tree/master/sample%20alert) 以 FFmpeg 转 12500 Hz 单声道 s16le 后输入 test/audio.c，三份均匹配 KEAX/NWS。未独立核实原始录音采集环境。[sameold 样本](https://github.com/cbs228/sameold/tree/develop/sample) NPT 三份、SVR 两份通过，long_message 的 +0000 和第 000 日被原校验规则拒绝。未分发音频。

真机只复核新键位、范围与实时条、两机例行广播接收及电池切换计时、退出后 MDC 恢复。核实静噪关闭时 PA4 电平、时钟、ISR 负载、栈余量及低电保护。硬件 FSK 两机失败，新解调未经射频验收，不作唯一安全预警。
## 按键路由回归

Fusion Dev0.4 的 ARM ELF 在 Unicorn 中运行，使用 pyelftools 解析符号。执行 `python App/app/same/test/controls.py` 通过 86 个场景，原独立脚本 `python App/app/same/test/keys.py` 另通过 11 个边沿及接收模式请求场景。两组覆盖部分交叉。

- 主屏 0–9 短按、F 组合短按、F 后长按及无 F 长按。检查 5 和 0 的接收请求、3 的频谱入口、7 的双 VFO 范围及 MR 扫描列表、8 的反转、9 的有效呼叫信道选择。
- F 与两侧键调步进、F 与方向键调静噪、F 与星号按 VFO 或 MR 分流、长按星号、MENU 和 F。F 与方向键或星号的同次按键额外输入四次长按重复事件，核对 EEPROM 内存镜像与分派记录均无额外动作。
- 在输入及扫描状态下，长按 0、3、5、7 不得启动新模式。FM 中 F+0 仅调用 FM 动作，F+5 不进入 NOAA。全局 ProcessKey 分派覆盖键锁、低电量弹窗下的各数字键及两侧键默认分派、长按 F 解锁入口。

结论限于按键分派、请求标志和 RAM 变化。多数用例从 MAIN_ProcessKeys 进入，部分经 ProcessKey。动作、射频配置、信道有效性、写入及外设调用由测试替身截获，未验证其实际执行效果。未连接电台，未测试机械抖动、侧键配置的每种动作、全部模式交叉组合或 PTT 发射。
