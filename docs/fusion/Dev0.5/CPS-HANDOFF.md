# Fusion Dev0.5 · CPS 网页交接

| 字段 | 交付值 |
|---|---|
| 固件 | [Dondji-Fusion-Dev0.5.bin](Dondji-Fusion-Dev0.5.bin) |
| BIN 长度 | 113,720 B |
| SHA-256 | `da516622c0a1f34f4cf2b6304aa94463c5ca03927ea8efc88b09dc9cedc52aca` |
| 源码构建 | `4f8c22df`，分支 `feature/fusion-dev0.5` |
| 已验收配置基线 | Fusion Dev0.4，构建 `7bc024e3`，交付 `ee9d65b5` |
| About / 版本名 | `Dev0.5` |
| 串口启动文本 | `UV-K5 Firmware, EGZUMER+F4HWN Dev0.5\r\n` |
| CPS 设备发现版本 | `F4HWN Dev0.5`，对应 `0x0514` 请求、`0x0515` 回复 |

启动文本末尾为字节 `0D 0A`，UART 发送范围以 `strlen` 为准。设备发现回复的 `Version[16]` 字段包含 C 字符串及 NUL。解析版本以首个 NUL 为界。两种标识均已从交付 BIN 核对，对应 [版本定义](../../../App/version.c)、[启动发送](../../../App/main.c)与 [CPS 回复](../../../App/app/uart.c)。

## 配置兼容性

Dev0.5 直接沿用最终验收版 Dev0.4 的 CPS 配置布局。信道、属性、名称、普通参数、SPI Flash 地址与长度、校准布局和命令处理源码一致。构建差异为 Fusion 版本值，其他预设选项相同。网页的 Fusion 版本匹配若按字符串精确判断，可识别 `F4HWN Dev0.5` 后沿用 Dev0.4 的布局和读取方式。该结论来自构建和源码比对，实际网页连接及跨版写频尚待网页侧验证。适用范围为上述两个 Fusion 构建。

升级后的首次启动运行既有 [SETTINGS_InitEEPROM](../../../App/settings.c) 版本更新流程。它更新 `0x00A160` 的 16 B 版本槽，清除 `0x00A000` 配置块的锁键、菜单锁和 SET_KEY 位，并清除 `0x00A158` 中的反色位。该流程还会校验旧 Logo 文本，并在 dBm 修正区全为空白时写入默认值。正常非空校准参数沿用原值。CPS 的版本显示或备份比较可能看到这些预期差异。

## 推荐用于网页的版本说明

Fusion Dev0.5 为版本及文档更新，继承 Dev0.4 的配置布局及固件功能。已验收的 Dev0.4 成功接收并解析 NOAA 实际广播中的每周例测 RWT。Dev0.5 沿用相同接收和解析代码，现有软件回归通过。详见[版本说明](README.md)与[更新日志](../../../CHANGELOG.md)。
