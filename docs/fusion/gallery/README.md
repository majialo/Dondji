# Fusion LCD 截图库 / LCD gallery

原图为 128×64 单色帧。按功能保留可辨识的状态，逐像素去重。菜单收录普通与扩展入口，省略仅靠强制绘制到达的隐藏设置、重复编辑值和调试占位图。

The source PNGs are 128×64 monochrome frames. The gallery retains distinct views and reachable menu entries. Repeated samples and forced hidden-menu states were omitted.

**ARM** 为 Unicorn 执行标注版本的固件绘制代码，使用模拟输入和仓库中文字库。频谱用临时链接导出绘制入口。NOAA 帧采用示例数据，实播 RWT 记录见 [验收说明](../Dev0.5/README.md)。

**ARM** means the identified firmware ran its drawing code in Unicorn with simulated inputs and the repository font. Spectrum frames use an instrumented build. NOAA screens use sample data.

## CW

Dev0.5.2 · ARM · 3c2945bc · [操作说明](../manual.md#本地-cw-练习器)

| 界面 / View | LCD | 界面 / View | LCD |
|---|---|---|---|
| 手动练习 / Manual | ![Manual](cw/manual.png) | 已确认字符与新点 / Keying | ![Keying](cw/straight.png) |
| 字母候选 / Letters | ![Letters](cw/letters.png) | 数字与循环 / Digits and loop | ![Digits](cw/digits.png) |
| 播放 / Playing | ![Playing](cw/play.png) | 暂停 / Paused | ![Paused](cw/pause.png) |

## 主界面与状态 / VFO and status

| 界面 / View | LCD | 版本与环境 / Build and environment |
|---|---|---|
| 单守 VFO · Single VFO | <img src="vfo/single.png" alt="单守 VFO · Single VFO" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 双守 VFO · Dual VFO | <img src="vfo/dual.png" alt="双守 VFO · Dual VFO" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 单守接收 · Single RX | <img src="vfo/single-rx.png" alt="单守接收 · Single RX" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 副路接收 · Secondary RX | <img src="vfo/dual-rx.png" alt="副路接收 · Secondary RX" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 双守异频显示 · Split TX display | <img src="vfo/split-tx.png" alt="双守异频显示 · Split TX display" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 扫频范围预览 · Scan range | <img src="vfo/range.png" alt="扫频范围预览 · Scan range" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 离开保护提示后恢复范围 · Range restored | <img src="vfo/range-restored.png" alt="离开保护提示后恢复范围 · Range restored" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 副路保护原因 · Secondary protection | <img src="vfo/range-warning.png" alt="副路保护原因 · Secondary protection" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 单守保护原因 · Single VFO protection | <img src="vfo/single-warning.png" alt="单守保护原因 · Single VFO protection" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 低电量 · Low battery | <img src="vfo/battery-low.png" alt="低电量 · Low battery" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 接收中解锁提示 · Lock prompt during RX | <img src="vfo/lock-rx.png" alt="接收中解锁提示 · Lock prompt during RX" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 频率输入 · Frequency entry | <img src="vfo/frequency-entry.png" alt="频率输入 · Frequency entry" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 存储信道输入 · Memory entry | <img src="vfo/channel-entry.png" alt="存储信道输入 · Memory entry" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 长 ASCII 名称滚动 · Long ASCII name | <img src="vfo/wide-name.png" alt="长 ASCII 名称滚动 · Long ASCII name" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 中文信道名 · Chinese channel name | <img src="vfo/chinese-name.png" alt="中文信道名 · Chinese channel name" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 收发反转提示 · Reverse prompt | <img src="vfo/reverse.png" alt="收发反转提示 · Reverse prompt" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 无效呼叫信道提示 · Invalid call channel | <img src="vfo/no-call.png" alt="无效呼叫信道提示 · Invalid call channel" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 键盘锁定提示 · Keypad lock | <img src="vfo/lock.png" alt="键盘锁定提示 · Keypad lock" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 电压显示 · Battery voltage | <img src="vfo/battery-voltage.png" alt="电压显示 · Battery voltage" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |

## 信道及扫描 / Memory and scanning

| 界面 / View | LCD | 版本与环境 / Build and environment |
|---|---|---|
| 列表归属 · Scan-list membership | <img src="scan/scan-list.png" alt="列表归属 · Scan-list membership" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 取消排除 · Remove exclusion | <img src="scan/scan-include.png" alt="取消排除 · Remove exclusion" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 范围扫描的模式提示 · Range mode prompt | <img src="scan/scan-simple.png" alt="范围扫描的模式提示 · Range mode prompt" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 保存信道确认 · Save memory confirmation | <img src="scan/save-confirm.png" alt="保存信道确认 · Save memory confirmation" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 存储信道 · Memory channel | <img src="scan/memory.png" alt="存储信道 · Memory channel" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道扫描 · Channel scan | <img src="scan/scan-running.png" alt="信道扫描 · Channel scan" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 频率检测 · Frequency search | <img src="scan/search.png" alt="频率检测 · Frequency search" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 检测模拟亚音 · CTCSS detection | <img src="scan/ctcss.png" alt="检测模拟亚音 · CTCSS detection" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 检测数字亚音 · DCS detection | <img src="scan/dcs.png" alt="检测数字亚音 · DCS detection" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 频谱 · Spectrum 简单 / Simple | <img src="scan/spectrum-0.png" alt="频谱 · Spectrum 简单 / Simple" width="128" height="64"> | Dev0.4 · 7bc024e3 · 导出绘制符号 / Instrumented |
| 频谱 · Spectrum 专业 / Expert | <img src="scan/spectrum-1.png" alt="频谱 · Spectrum 专业 / Expert" width="128" height="64"> | Dev0.4 · 7bc024e3 · 导出绘制符号 / Instrumented |

## FM 广播与信令 / FM and signalling

| 界面 / View | LCD | 版本与环境 / Build and environment |
|---|---|---|
| FM 预置 · FM preset | <img src="radio/fm.png" alt="FM 预置 · FM preset" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| FM 搜台 · FM scan | <img src="radio/fm-scan.png" alt="FM 搜台 · FM scan" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| FM 频率输入 · FM tuning input | <img src="radio/fm-entry.png" alt="FM 频率输入 · FM tuning input" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| FM 保存提示 · FM save prompt | <img src="radio/fm-save.png" alt="FM 保存提示 · FM save prompt" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| FM 删除提示 · FM delete prompt | <img src="radio/fm-delete.png" alt="FM 删除提示 · FM delete prompt" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| MDC1200 台号 · MDC1200 station ID | <img src="radio/mdc.png" alt="MDC1200 台号 · MDC1200 station ID" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 副路接收实时号码 · Live DTMF on secondary RX | <img src="radio/dtmf.png" alt="副路接收实时号码 · Live DTMF on secondary RX" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 实时码及紧凑 MDC 提示 · Live DTMF with MDC ID | <img src="radio/dtmf-mdc.png" alt="实时码及紧凑 MDC 提示 · Live DTMF with MDC ID" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |

## NOAA SAME 气象 / Weather

| 界面 / View | LCD | 版本与环境 / Build and environment |
|---|---|---|
| 频道监听 · Channel monitor | <img src="same/noaa-listen.png" alt="频道监听 · Channel monitor" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 示例报头摘要 · Sample alert summary | <img src="same/noaa-alert.png" alt="示例报头摘要 · Sample alert summary" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 示例地区详情 · Sample area details | <img src="same/noaa-area.png" alt="示例地区详情 · Sample area details" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 未知事件代码 · Unknown event code | <img src="same/noaa-unknown.png" alt="未知事件代码 · Unknown event code" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |

## 卫星多普勒 / Doppler

| 界面 / View | LCD | 版本与环境 / Build and environment |
|---|---|---|
| 跟踪 · Tracking | <img src="doppler/doppler-track.png" alt="跟踪 · Tracking" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 过境参数 · Pass setup | <img src="doppler/doppler-setup.png" alt="过境参数 · Pass setup" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 过境倒计时 · Pass countdown | <img src="doppler/doppler-pass.png" alt="过境倒计时 · Pass countdown" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 追踪远离段 · Receding interval | <img src="doppler/doppler-recede.png" alt="追踪远离段 · Receding interval" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 越界模拟提示 · Out-of-range simulation | <img src="doppler/doppler-limit.png" alt="越界模拟提示 · Out-of-range simulation" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |

## 菜单与系统信息 / Menus and system

| 界面 / View | LCD | 版本与环境 / Build and environment |
|---|---|---|
| 一级菜单 · 信道 / Channel | <img src="settings/launcher-0.png" alt="一级菜单 · 信道 / Channel" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 一级菜单 · 设置 / Settings | <img src="settings/launcher-1.png" alt="一级菜单 · 设置 / Settings" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 一级菜单 · 显示 / Display | <img src="settings/launcher-2.png" alt="一级菜单 · 显示 / Display" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 一级菜单 · 其它 / Other | <img src="settings/launcher-3.png" alt="一级菜单 · 其它 / Other" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 一级菜单 · 关于 / About | <img src="settings/launcher-4.png" alt="一级菜单 · 关于 / About" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 关于与版权 · About and credits | <img src="settings/about.png" alt="关于与版权 · About and credits" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 系统信息 · System information | <img src="settings/system.png" alt="系统信息 · System information" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · STEP · 01 | <img src="settings/0-01-step.png" alt="信道 / Channel · STEP · 01" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · TXP · 02 | <img src="settings/0-02-txp.png" alt="信道 / Channel · TXP · 02" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · R_DCS · 03 | <img src="settings/0-03-r-dcs.png" alt="信道 / Channel · R_DCS · 03" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · R_CTCS · 04 | <img src="settings/0-04-r-ctcs.png" alt="信道 / Channel · R_CTCS · 04" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · T_DCS · 05 | <img src="settings/0-05-t-dcs.png" alt="信道 / Channel · T_DCS · 05" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · T_CTCS · 06 | <img src="settings/0-06-t-ctcs.png" alt="信道 / Channel · T_CTCS · 06" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · SFT_D · 07 | <img src="settings/0-07-sft-d.png" alt="信道 / Channel · SFT_D · 07" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · OFFSET · 08 | <img src="settings/0-08-offset.png" alt="信道 / Channel · OFFSET · 08" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · W_N · 09 | <img src="settings/0-09-w-n.png" alt="信道 / Channel · W_N · 09" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · BCL · 10 | <img src="settings/0-10-bcl.png" alt="信道 / Channel · BCL · 10" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · COMPAND · 11 | <img src="settings/0-11-compand.png" alt="信道 / Channel · COMPAND · 11" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · AM · 12 | <img src="settings/0-12-am.png" alt="信道 / Channel · AM · 12" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · LIST_CH · 13 | <img src="settings/0-13-list-ch.png" alt="信道 / Channel · LIST_CH · 13" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · MEM_CH · 14 | <img src="settings/0-14-mem-ch.png" alt="信道 / Channel · MEM_CH · 14" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · DEL_CH · 15 | <img src="settings/0-15-del-ch.png" alt="信道 / Channel · DEL_CH · 15" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 信道 / Channel · MEM_NAME · 16 | <img src="settings/0-16-mem-name.png" alt="信道 / Channel · MEM_NAME · 16" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · SQL · 01 | <img src="settings/1-01-sql.png" alt="设置 / Settings · SQL · 01" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · ROGER · 02 | <img src="settings/1-02-roger.png" alt="设置 / Settings · ROGER · 02" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · MDC_ID · 03 | <img src="settings/1-03-mdc-id.png" alt="设置 / Settings · MDC_ID · 03" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · MDC_ID_RX · 04 | <img src="settings/1-04-mdc-id-rx.png" alt="设置 / Settings · MDC_ID_RX · 04" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · STE · 05 | <img src="settings/1-05-ste.png" alt="设置 / Settings · STE · 05" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · RP_STE · 06 | <img src="settings/1-06-rp-ste.png" alt="设置 / Settings · RP_STE · 06" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · BEEP · 07 | <img src="settings/1-07-beep.png" alt="设置 / Settings · BEEP · 07" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · MIC · 08 | <img src="settings/1-08-mic.png" alt="设置 / Settings · MIC · 08" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · F1SHRT · 09 | <img src="settings/1-09-f1shrt.png" alt="设置 / Settings · F1SHRT · 09" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · F1LONG · 10 | <img src="settings/1-10-f1long.png" alt="设置 / Settings · F1LONG · 10" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · F2SHRT · 11 | <img src="settings/1-11-f2shrt.png" alt="设置 / Settings · F2SHRT · 11" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · F2LONG · 12 | <img src="settings/1-12-f2long.png" alt="设置 / Settings · F2LONG · 12" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · MLONG · 13 | <img src="settings/1-13-mlong.png" alt="设置 / Settings · MLONG · 13" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · BOOT_SOUND · 14 | <img src="settings/1-14-boot-sound.png" alt="设置 / Settings · BOOT_SOUND · 14" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 / Settings · D_LIVE_DEC · 15 | <img src="settings/1-15-d-live-dec.png" alt="设置 / Settings · D_LIVE_DEC · 15" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 显示 / Display · TDR · 01 | <img src="settings/2-01-tdr.png" alt="显示 / Display · TDR · 01" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 显示 / Display · ABR · 02 | <img src="settings/2-02-abr.png" alt="显示 / Display · ABR · 02" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 显示 / Display · ABR_MIN · 03 | <img src="settings/2-03-abr-min.png" alt="显示 / Display · ABR_MIN · 03" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 显示 / Display · ABR_MAX · 04 | <img src="settings/2-04-abr-max.png" alt="显示 / Display · ABR_MAX · 04" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 显示 / Display · ABR_ON_TX_RX · 05 | <img src="settings/2-05-abr-on-tx-rx.png" alt="显示 / Display · ABR_ON_TX_RX · 05" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 显示 / Display · SET_CTR · 06 | <img src="settings/2-06-set-ctr.png" alt="显示 / Display · SET_CTR · 06" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 显示 / Display · BAT_TXT · 07 | <img src="settings/2-07-bat-txt.png" alt="显示 / Display · BAT_TXT · 07" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 显示 / Display · MIC_BAR · 08 | <img src="settings/2-08-mic-bar.png" alt="显示 / Display · MIC_BAR · 08" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 显示 / Display · SPECTRUM_MODE · 09 | <img src="settings/2-09-spectrum-mode.png" alt="显示 / Display · SPECTRUM_MODE · 09" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · S_LIST · 01 | <img src="settings/3-01-s-list.png" alt="其它 / Other · S_LIST · 01" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · S_PRI · 02 | <img src="settings/3-02-s-pri.png" alt="其它 / Other · S_PRI · 02" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · S_PRI_CH_1 · 03 | <img src="settings/3-03-s-pri-ch-1.png" alt="其它 / Other · S_PRI_CH_1 · 03" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · S_PRI_CH_2 · 04 | <img src="settings/3-04-s-pri-ch-2.png" alt="其它 / Other · S_PRI_CH_2 · 04" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · SC_REV · 05 | <img src="settings/3-05-sc-rev.png" alt="其它 / Other · SC_REV · 05" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · AUTOLK · 06 | <img src="settings/3-06-autolk.png" alt="其它 / Other · AUTOLK · 06" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · SET_LCK · 07 | <img src="settings/3-07-set-lck.png" alt="其它 / Other · SET_LCK · 07" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · TOT · 08 | <img src="settings/3-08-tot.png" alt="其它 / Other · TOT · 08" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · SAVE · 09 | <img src="settings/3-09-save.png" alt="其它 / Other · SAVE · 09" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · 1_CALL · 10 | <img src="settings/3-10-1-call.png" alt="其它 / Other · 1_CALL · 10" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · SET_AUD · 11 | <img src="settings/3-11-set-aud.png" alt="其它 / Other · SET_AUD · 11" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · SET_OFF · 12 | <img src="settings/3-12-set-off.png" alt="其它 / Other · SET_OFF · 12" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · SET_NFM · 13 | <img src="settings/3-13-set-nfm.png" alt="其它 / Other · SET_NFM · 13" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · F_LOCK · 14 | <img src="settings/3-14-f-lock.png" alt="其它 / Other · F_LOCK · 14" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · BATCAL · 15 | <img src="settings/3-15-batcal.png" alt="其它 / Other · BATCAL · 15" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · BATTYP · 16 | <img src="settings/3-16-battyp.png" alt="其它 / Other · BATTYP · 16" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · SET_NAV · 17 | <img src="settings/3-17-set-nav.png" alt="其它 / Other · SET_NAV · 17" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 其它 / Other · RESET · 18 | <img src="settings/3-18-reset.png" alt="其它 / Other · RESET · 18" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置 DTMF 直解 · Edit live DTMF | <img src="settings/dtmf-edit.png" alt="设置 DTMF 直解 · Edit live DTMF" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |
| 设置功率档 · Edit power level | <img src="settings/power-edit.png" alt="设置功率档 · Edit power level" width="128" height="64"> | Dev0.5 · 4f8c22df · ARM |

## 历史布局 / Historical layouts

| 界面 / View | LCD | 版本与环境 / Build and environment |
|---|---|---|
| 旧双守实时号码 · Earlier dual VFO live digits | <img src="history/early-dual-live.png" alt="旧双守实时号码 · Earlier dual VFO live digits" width="128" height="64"> | Dev0.4 · 55be8aa9 · ARM |
| Dev0.4 关于页 · Dev0.4 About | <img src="history/early-about.png" alt="Dev0.4 关于页 · Dev0.4 About" width="128" height="64"> | Dev0.4 · 55be8aa9 · ARM |
| 精简阶段的范围页 · Range during UI consolidation | <img src="history/early-range.png" alt="精简阶段的范围页 · Range during UI consolidation" width="128" height="64"> | Dev0.4 · 2fa3a539 · ARM |
| 长名审计样例 · Long-name audit sample | <img src="history/early-wide.png" alt="长名审计样例 · Long-name audit sample" width="128" height="64"> | Dev0.4 · 2fa3a539 · ARM |

历史验收文件仍保留在 [Dev0.4 手册](../Fusion-Dev0.4.pdf)和[验收报告](../integrity.md)。
