# Fusion CPS 软件测试与真机验收

刷机修复基线 `7ddf5379`。桌面端使用 Node.js 24、Chromium 和 Playwright Core。所有设备操作均在模拟串口及模拟 Bootloader 上运行。没有操作真机。

| 版本 | 固件构建 | SHA-256 |
| --- | --- | --- |
| Dev0.4 | `7bc024e3` | `5b2abcf21d3993c741534e80d1745d5b2b0c1232480ca78762a4e24376426eb6` |
| Dev0.5 | `4f8c22df` | `da516622c0a1f34f4cf2b6304aa94463c5ca03927ea8efc88b09dc9cedc52aca` |
| Dev0.5.1 | `ae3b0344` | `3db8dd786f13afaf462c96b5c0b8c9dbc2d5d2b80a38a814e3e0a4a00f41dbce` |

上一轮发布清单快照取自 dev 分支 `ad0b7fa3`。从本机提供的正式网页根入口进入，Chromium 通过实际 GitHub 请求读取清单并下载三个 BIN，摘要与仓库文件一致。测试环境中的代理证书未被 Chromium 默认信任，在线冒烟测试单独指定了代理公钥指纹。应用不覆盖浏览器证书策略。

## Bootloader 专项回归

[差异和适配说明](MAPPING.md#bootloader-专用路径)。13 项新增协议测试含原版编码器产生的固定样本、正常 CRC、FFFF、0000、1234、55AA、逐字节切分点、粘包、噪声、帧尾错误、截断、错页、错误状态、超时、重发、断开和容量限制。非标准值是合成样本，不是 UV-K6 V3 的抓包。原版的接收规则和旧 CPS 的误拒路径均可复现。

| 路径 | 测试输入 | SHA-256 |
| --- | --- | --- |
| 发布列表 | dev 30393dec，Dev0.5.2，117600 B | `764fac1d4a8da6a8ddfe76d8122975c0c5d739f5a662b95b97182eaf717a39e8` |
| 本地选择 UV-K6 V3 | feature/fusion-cw-sidetone 77b9645b，Dev0.5.3，117556 B | `3c3a8b6c0919497e32d8f33cdd219fd06324f102563ace972118267f1ca91e21` |

两份文件均分为 460 页。浏览器从站点根入口运行，检查模拟接收端拼接的有效数据摘要及日志复制。文件取自仓库，没有读取用户电脑上的文件。硬件验收仍待完成。

## 软件回归

| 入口 | 范围 |
| --- | --- |
| tests/*.test.mjs | 49 项，覆盖帧及断开、跨版本恢复、离线备份直写、目标专属数据、读回、写入中断与重试、固件结构、清单异常、网络和摘要失败 |
| [tests/navigation.mjs](tests/navigation.mjs) | [工作区独立验证](NAVIGATION.md)，1366×800 与 1920×1080 各七组。检查状态保留、成员管理、设置跳转、入口唯一性、满表排序及冻结区域 |
| tests/browser.mjs | Dev0.4、Dev0.5、Dev0.5.1 各自运行。连接、读配置、详情校验、取消预览后写入、XLSX、扫描、联系人、画面、设置、深浅色与布局 |
| tests/workflows.mjs | 1600×900 站点入口，行内键盘移动、空槽、下拉和勾选、频差、Excel 矩形粘贴与失败回滚。两次直接写入后跨两个模拟目标克隆并检查保护数据 |
| 同一脚本的固件流程 | 使用模拟清单从 Dev0.9、Dev0.10 刷新到 Dev1.0，每次一次 Markdown 请求。另用真实发布目录快照。比对下载摘要、所选版本和本地文件经模拟引导程序接收的有效载荷摘要 |

第三方网络、硬件时序和设备重启持久性不会由离线用例覆盖。协议对常规回复仅提供固定结束字。程序检查回复结构、地址、状态及修改块读回，未改动的区域不会整份复读。

### 复现

```sh
node --test docs/cps/tests/*.test.mjs
```

浏览器测试需要已有的 Chromium 和 Playwright Core。安装测试依赖可放到仓库外，在运行本地服务器后执行：

```sh
npm install --prefix /tmp/fusion-cps-browser --ignore-scripts --no-audit --no-fund playwright-core@1.62.1
export FUSION_PLAYWRIGHT_PATH=/tmp/fusion-cps-browser/node_modules/playwright-core/index.mjs
node --test docs/cps/tests/navigation.mjs
node docs/cps/tests/browser.mjs
FUSION_MARKER=Dev0.5 node docs/cps/tests/browser.mjs
FUSION_MARKER=Dev0.5.1 node docs/cps/tests/browser.mjs
node --test docs/cps/tests/workflows.mjs
# 可选，使用包含 README.md 和原始 BIN 的发布目录
FUSION_LOCAL_BIN=/path/to/Fusion-Dev0.5.3.bin FUSION_RELEASE_DIR=/path/to/firmware node --test docs/cps/tests/workflows.mjs
# 可选，直接联网请求 dev 发布清单和最新 BIN，设备仍为模拟串口
FUSION_LIVE=1 node --test docs/cps/tests/workflows.mjs
```

默认 Chromium 路径为 `/usr/bin/chromium`，可通过 `FUSION_CHROMIUM` 指定。测试通过浏览器拦截注入模拟串口，不要求登录、物理设备或公开站点。普通模拟回复使用 `FFFF`，模拟引导程序使用 `1234` 且不回显时间戳。此测试无法保证在固件实际回传损坏数据且恰好通过字段、地址和改动块读回检查时识别出所有传输错误。

## 待真机验收

在外接设备的电脑上执行。记录机型标签、串口适配器、Chrome/Edge 版本、固件版本、每项日志及备份 SHA-256。每个机型使用本机备份进行验证。

| 操作 | 通过条件 | UV-K1 | UV-K6 V3 |
| --- | --- | --- | --- |
| USB 串口识别、连接、断开和重连 | 设备进入正常模式后显示实际版本，识别布局并且端口可释放。另测布局异常时拒绝读写。 | 待验收 | 待验收 |
| 读取配置、独立校准备份 | 读出 1,024 个槽位与 512 B 本机校准，核对实际信道、频率、名称和全局选项。 | 待验收 | 待验收 |
| 精确写频、功率及扫描 | 选测试槽验证偏离步进的 10 Hz 频点、UTF-8 名称、两种亚音。核对六档功率、列表 1/24/全部及繁忙锁，重启后读回。核对会话排除位在重启后复位。 | 待验收 | 待验收 |
| 写入前备份与保护 | 完整读取前后配置和独立校准。校准、全局发射保护、目标槽 TX 锁及相邻记录保持一致。核对差异预览和备份导出。 | 待验收 | 待验收 |
| 串口中断与恢复 | 在测试设备和空闲信道记录上检查拔线告警、重新读取、显示部分结果并有可用的写前备份。确认同机配置恢复。 | 待验收 | 待验收 |
| MDC 与全局设置 | 确认设置重启持久化；MDC 来显匹配通讯录；DTMF 直解开关状态正确。 | 待验收 | 待验收 |
| 字库和开机图 | 设备 About 显示字库 OK，中文信道显示正确。128×64 图像方向、比例和黑白极性与预览一致。 | 待验收 | 待验收 |
| Fusion 固件刷写 | 核对标签，进入 Bootloader，已知 BIN 第 1 至末页得到确认。断开并正常重启后核对版本，再验证读取。 | 待验收 | 待验收 |

UV-K5(8) V3 使用同一流程另测，记录机型标签和引导版本。软件模拟通过不能代替真实 UART、写频线、Bootloader 或掉电持久性验证。
