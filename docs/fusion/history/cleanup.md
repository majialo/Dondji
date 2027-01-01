# 仓库整理记录

基准为 dev 47667706。维护范围为项目入口、历史文档、检查脚本位置和生成物。没有变更 MCU 代码、构建参数、固件、CPS 或 Pages 来源。

| 整理前 | 整理后 |
|---|---|
| 根目录 29 个文件，含 7 个独立检查脚本 | 22 个文件，检查脚本移到 tools/font-checks |
| analysis_file/ 两份上游对比 | docs/fusion/history/upstream/ |
| docs/fusion/ 中的 audit.md 和 regression.txt | docs/fusion/history/，通过[文档索引](../README.md)访问 |
| docs/fusion/lcd/ 37 张手册图 | 8 张独有图，另 29 张复用 gallery/ 中的同一内容 |
| docs/fusion/gallery/ 124 张图 | 全部保持原位 |
| 缺少实战记录入口与分支清单 | docs/fusion/reception/ 与 docs/fusion/branches.md |
| App/tools 下跟踪了 Python 缓存 | 删除三份缓存并增加忽略规则 |

## 原样移动

- `docs/fusion/audit.md` → `docs/fusion/history/audit.md`
- `docs/fusion/regression.txt` → `docs/fusion/history/regression.txt`
- `analysis_file/analysis_v5.5.0_comparison.md` → `docs/fusion/history/upstream/analysis_v5.5.0_comparison.md`
- `analysis_file/analysis_v5.6.0_comparison.md` → `docs/fusion/history/upstream/analysis_v5.6.0_comparison.md`
- `check_duplicates.py` → `tools/font-checks/check_duplicates.py`
- `check_font_data.py` → `tools/font-checks/check_font_data.py`
- `check_indices.py` → `tools/font-checks/check_indices.py`
- `check_missing.py` → `tools/font-checks/check_missing.py`
- `check_peng.py` → `tools/font-checks/check_peng.py`
- `verify_peng_bin.py` → `tools/font-checks/verify_peng_bin.py`
- `verify_yu_bin.py` → `tools/font-checks/verify_yu_bin.py`

## 删除与替代

截图按 Git 原始字节比对。箭头右边为保留的文件，手册使用新的相对路径。缓存无交付用途。

- `App/tools/__pycache__/extract_chinese_font.cpython-313.pyc`
- `App/tools/__pycache__/extract_chinese_font.cpython-314.pyc`
- `App/tools/__pycache__/gen_cn_font.cpython-313.pyc`
- `docs/fusion/lcd/alert.png` → `docs/fusion/gallery/same/noaa-alert.png`
- `docs/fusion/lcd/browse-53-D_LIVE_DEC.png` → `docs/fusion/gallery/settings/1-15-d-live-dec.png`
- `docs/fusion/lcd/browse-55-VOL.png` → `docs/fusion/gallery/history/early-about.png`
- `docs/fusion/lcd/confirm-14-MEM_CH.png` → `docs/fusion/gallery/scan/save-confirm.png`
- `docs/fusion/lcd/details.png` → `docs/fusion/gallery/same/noaa-area.png`
- `docs/fusion/lcd/dual-power2.png` → `docs/fusion/gallery/vfo/dual.png`
- `docs/fusion/lcd/event-blocked.png` → `docs/fusion/gallery/vfo/range-warning.png`
- `docs/fusion/lcd/fm-save.png` → `docs/fusion/gallery/radio/fm-save.png`
- `docs/fusion/lcd/icon0.png` → `docs/fusion/gallery/settings/launcher-0.png`
- `docs/fusion/lcd/icon1.png` → `docs/fusion/gallery/settings/launcher-1.png`
- `docs/fusion/lcd/icon2.png` → `docs/fusion/gallery/settings/launcher-2.png`
- `docs/fusion/lcd/icon3.png` → `docs/fusion/gallery/settings/launcher-3.png`
- `docs/fusion/lcd/icon4.png` → `docs/fusion/gallery/settings/launcher-4.png`
- `docs/fusion/lcd/level5-01-TXP.png` → `docs/fusion/gallery/settings/power-edit.png`
- `docs/fusion/lcd/list02.png` → `docs/fusion/gallery/scan/scan-list.png`
- `docs/fusion/lcd/listen.png` → `docs/fusion/gallery/same/noaa-listen.png`
- `docs/fusion/lcd/main-mdc.png` → `docs/fusion/gallery/radio/mdc.png`
- `docs/fusion/lcd/main-named.png` → `docs/fusion/gallery/scan/memory.png`
- `docs/fusion/lcd/main-power2.png` → `docs/fusion/gallery/vfo/single.png`
- `docs/fusion/lcd/pass.png` → `docs/fusion/gallery/doppler/doppler-pass.png`
- `docs/fusion/lcd/rxLock.png` → `docs/fusion/gallery/vfo/lock-rx.png`
- `docs/fusion/lcd/scanner-2-0.png` → `docs/fusion/gallery/scan/ctcss.png`
- `docs/fusion/lcd/scanner-dcs.png` → `docs/fusion/gallery/scan/dcs.png`
- `docs/fusion/lcd/setup.png` → `docs/fusion/gallery/doppler/doppler-setup.png`
- `docs/fusion/lcd/singleprotect3.png` → `docs/fusion/gallery/vfo/single-warning.png`
- `docs/fusion/lcd/spectrum-0-0.png` → `docs/fusion/gallery/scan/spectrum-0.png`
- `docs/fusion/lcd/spectrum-1-0.png` → `docs/fusion/gallery/scan/spectrum-1.png`
- `docs/fusion/lcd/subRxLive.png` → `docs/fusion/gallery/radio/dtmf.png`
- `docs/fusion/lcd/track.png` → `docs/fusion/gallery/doppler/doppler-track.png`

## 保持原位

- firmware/ 为发布清单与四个已入主线的版本。docs/firmware 和 Dev0.5 的历史 BIN 保留，以免破坏旧下载链接和校验记录。
- 两份外部字库仍供不同路径使用。原始厂商包、工具、字库生成脚本及 CSV、第三方目录和版权文件保留。
- docs 下网页资产、帮助文件和历史网页设计记录不迁移。Pages 实际使用 feature/fusion-integrity 的 /docs。
- 早期审查结论按原日期保留，当前说明见[操作手册](../manual.md)。Dev0.4 历史 PDF 不覆盖。
