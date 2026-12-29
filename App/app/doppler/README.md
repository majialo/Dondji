# 多普勒补偿

在 Fusion 主界面按 **F+0** 进入，默认采用当前接收 VFO 的频率和解调方式。在 VFO 频率模式下长按 **3** 仍可进入 FM 广播。多普勒页面中的 PTT 只唤醒背光，退出时须松开 PTT。

| 按键 | 操作 |
| --- | --- |
| 4 | 按顺序输入距升起时间（hhmmss）、过境时长（分钟）、最高仰角（度）、轨道高度（km）。数字从右对齐，MENU 确认，空白时沿用当前值。 |
| MENU | 手动编辑标称频率（ddd.ddddd MHz），再编辑相对速度。输入频率时数字从左对齐。 |
| ↑ / ↓ | 微调频率。过境期间调整模型上的频率修正量，长按加速。 |
| * | 切换 10 / 100 / 500 / 1000 Hz 步进。 |
| 5 | 切换 FM / AM / SSB 的跟踪容差（±500 / ±250 / ±30 Hz）。 |
| 1 / 3、2、0 | 加减 RIT、清除 RIT、清除微调和 RIT。 |
| 7、F、9 | 切换速度单位、手动切换接近或远离、手动零拍。 |
| 8 | 将当前时刻设为本次过境的最近点。 |
| EXIT | 输入时退格或取消。跟踪时停止过境，再按退出。 |

RX 行显示 BK4819 实际设定的频率，以 10 Hz 为单位。超出本机接收范围的计算结果显示“模拟”，停止调谐并静音。可在主界面预先调到任意受支持的接收频率，包括手动编辑框三位 MHz 组无法输入的 1 GHz 以上频率。

计算与输入逻辑来自 MarcBoettinger 的 Doppler 项目，移植基准为 5ba4125。原项目的 MIT 许可证随源码保留。[上游源码](https://github.com/MarcBoettinger/uv-k1-k5v3_Doppler/tree/5ba4125) · [MIT 许可证](LICENSE)

在仓库根目录可运行算法与适配测试。适配测试使用模拟寄存器和按键，验证整轮过境、纯接收控制及退出恢复。

```sh
cc -std=c11 -O2 -Wall -Wextra -Werror -fsanitize=address,undefined \
  App/app/doppler/test/test_core.c -o ./test-doppler-core -lm
./test-doppler-core
cc -std=c11 -O2 -Wall -Wextra -Werror -fsanitize=address,undefined \
  -DENABLE_FEAT_F4HWN -DENABLE_CHINESE -DENABLE_FMRADIO \
  -DENABLE_WIDE_RX -DENABLE_BK4829_RX_760 -IApp \
  App/app/doppler/test/test_adapter.c App/app/same/*.c App/frequencies.c -o ./test-doppler-adapter
./test-doppler-adapter
```
