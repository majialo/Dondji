# Fusion 文档导航

| 需要做什么 | 从这里开始 |
|---|---|
| 下载、查构建身份或校验文件 | [统一发布清单](../../firmware/README.md) · [早期更新记录](../../CHANGELOG.md) |
| 安装、备份、查按键和设置 | [中文操作手册](manual.md) · [历史 PDF（Dev0.4）](Fusion-Dev0.4.pdf) |
| 查屏幕含义 | [分类图库](gallery/README.md) · 手册独有的八张图保留在 [lcd](lcd/) |
| 查实战结果 | [ISS 与 NOAA 实播记录](reception/README.md) |
| 调整过境模型或了解接收器 | [多普勒操作](../../App/app/doppler/README.md) · [SAME 来源与历史硬件方案](../../App/app/same/README.md) |
| 查开发分支及清理记录 | [分支盘点](branches.md) · [文件变更清单](history/cleanup.md) |

## 历史材料

按阶段保留原始判断。早期记录里写的“待验收”只适用于当时的构建。

- Dev0.4 精简构建 2fa3a539 的 [UI 审查与软件测试](history/audit.md)及[原始回归输出](history/regression.txt)。
- Dev0.4 构建 7bc024e3 的[功能完整性报告](integrity.md)，记录回归修复、历史缺陷与资源占用。
- Dev0.5 的[实播验收和构建记录](Dev0.5/README.md)及[当时的 CPS 交接说明](Dev0.5/CPS-HANDOFF.md)。后续版本兼容性以统一发布清单为准。
- 上游 F4HWN 的 [5.5.0 对比](history/upstream/analysis_v5.5.0_comparison.md)与 [5.6.0 对比](history/upstream/analysis_v5.6.0_comparison.md)是开发参考，不代表 Fusion 已实现全部上游功能。

## 在仓库根目录验证

使用 Fusion 预设及 Arm 工具链。主机回归需要 GCC、ASan 和 UBSan，ELF 检查另需 Python 的 unicorn、pyelftools 和 Pillow。

```sh
cmake --preset Fusion
cmake --build --preset Fusion --clean-first
python3 -B tools/fusion_release.py check
python3 -B -m unittest discover -s tests/fusion -p release.py
sh App/app/same/test/run.sh
python3 App/app/same/test/keys.py
python3 App/app/same/test/controls.py
```

[字库检查脚本](../../tools/font-checks/)仍从仓库根目录运行，例如 `python3 tools/font-checks/check_duplicates.py`。依赖脚本所在路径的生成器、CSV 和构建入口保持原位。
