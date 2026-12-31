**Fusion Dev0.5** · [固件 BIN](docs/fusion/Dev0.5/Dondji-Fusion-Dev0.5.bin) · [SHA-256](docs/fusion/Dev0.5/SHA256SUMS) · [验收与构建记录](docs/fusion/Dev0.5/README.md) · [版本历史](CHANGELOG.md)

<div align="center">

# 🚀 Dondji（叮咚鸡）

> Firmware for UV-K1 / UV-K5·K6 V3 (PY32F071 MCU)  
> 开源对讲机固件项目

<p>
  <a href="./README.zh.md">🇨🇳 中文文档</a> |
  <a href="./README.en.md">🇺🇸 English Docs</a>
</p>

<p>
  <a href="https://github.com/EthanYan6/Dondji/stargazers">
    <img src="https://img.shields.io/github/stars/EthanYan6/Dondji?style=flat-square" />
  </a>
  <a href="https://github.com/EthanYan6/Dondji/network">
    <img src="https://img.shields.io/github/forks/EthanYan6/Dondji?style=flat-square" />
  </a>
  <a href="https://img.shields.io/github/downloads/EthanYan6/Dondji/total">
    <img src="https://img.shields.io/github/downloads/EthanYan6/Dondji/total?style=flat-square" />
  </a>
  <a href="https://github.com/EthanYan6/Dondji/releases">
    <img src="https://img.shields.io/github/v/release/EthanYan6/Dondji?style=flat-square" />
  </a>
  <a href="https://github.com/EthanYan6/Dondji/issues">
    <img src="https://img.shields.io/github/issues/EthanYan6/Dondji?style=flat-square" />
  </a>
  <img src="https://komarev.com/ghpvc/?username=EthanYan6&repo=Dondji&style=flat-square" />
</p>

</div>

---

## Maintainer

**BD1AHN**

## Official Website

https://ethanyan6.github.io/Dondji/

---

## 商业合作声明

叮咚鸡（Dondji）源码采用 **Apache License 2.0** 开源协议。

源码开放使用，包括在遵守 Apache License 2.0 条款的前提下用于商业产品。

但是，以下内容属于 Dondji 项目的品牌及官方身份资产：

* 叮咚鸡（Dondji）名称；
* Dondji Logo；
* 官方网站；
* 官方刷机入口；
* 官方身份；
* 官方认证；
* 官方合作关系。

如商业主体希望获得以下品牌或官方合作权益：

* Dondji 品牌授权；
* Dondji 联名合作；
* 官方认证；
* 官方合作关系；
* 官方品牌宣传或支持；

请联系：

**BD1AHN**

> 商业使用 Dondji 源代码与获得 Dondji 品牌或官方合作授权属于不同事项。

详细说明：

* 商业使用说明：[COMMERCIAL_USE.md](https://github.com/EthanYan6/Dondji/blob/motorola_r7/COMMERCIAL_USE.md)
* 品牌政策：[TRADEMARK.md](https://github.com/EthanYan6/Dondji/blob/motorola_r7/TRADEMARK.md)


---
## Fusion Dev0.5

Fusion 是面向受支持的 PY32F071 版 UV-K1、UV-K5(8) 和 K6 V3 的固定中文固件。提供单守与双守、六档功率、FM 广播、频谱与测频扫描、仅接收的卫星多普勒补偿，以及 MDC1200 和实时 DTMF。

用户已在 Dev0.4 真机上成功接收并解析 NOAA 实际广播的每周例测 RWT。Dev0.5 沿用相同接收实现，现有软件回归通过。实际气象预警仍应通过官方渠道获得。[验收与构建记录](docs/fusion/Dev0.5/README.md)

| F 后按键 | 功能 | 长按 | 功能 |
|---|---|---|---|
| 0 | FM 广播 | 0 | 多普勒 |
| 1 / 2 / 3 | 频段 / 主副路 / 频率与信道 | 3 | 频谱 |
| 4 / 5 / 6 | 频率检测 / NOAA / 功率 | 5 | NOAA SAME |
| 8 / 9 / * | 反转 / 呼叫信道 / 扫描 | 7 | 扫描列表或 VFO 范围 |

F+7 空闲。安装、设置及完整键位见 [Dev0.4 中文操作手册](docs/fusion/Fusion-Dev0.4.pdf)。从 Dev0.4 升级或适配 CPS 前，可阅读[配置兼容性说明](docs/fusion/Dev0.5/CPS-HANDOFF.md)。历史固件及验收记录见 [CHANGELOG.md](CHANGELOG.md)。

## LCD 界面

| 单守 | 双守 | NOAA SAME |
|---|---|---|
| ![单守 VFO](docs/fusion/gallery/vfo/single.png) | ![双守 VFO](docs/fusion/gallery/vfo/dual.png) | ![NOAA 监听](docs/fusion/gallery/same/noaa-listen.png) |
| **多普勒** | **FM 广播** | **关于** |
| ![多普勒跟踪](docs/fusion/gallery/doppler/doppler-track.png) | ![FM 广播](docs/fusion/gallery/radio/fm.png) | ![Dev0.5 关于页](docs/fusion/gallery/settings/about.png) |

以上 128×64 帧由 Dev0.5 ARM 虚拟 CPU 在模拟输入下生成。每张图的固件版本和测试环境见[完整分类图库](docs/fusion/gallery/README.md)。

## 编译

```bash
cmake --preset Fusion
cmake --build --preset Fusion
```

产物位于 `build/Fusion/Dondji.fusion.bin`。以下为上游在线工具说明。安装本版请下载页首 BIN，并选取本地文件。

上游与项目署名见 [NOTICE](NOTICE)，分发条款见 [LICENSE](LICENSE)。

## 🌐 Web Flash Tool

在线刷机工具，无需安装任何软件，浏览器直接刷入固件和字库。

👉 **https://ethanyan6.github.io/Dondji/**

### 功能

| 功能 | 说明 |
|------|------|
| 刷固件 | 从 GitHub Releases 拉取最新固件，或选择本地 .bin 文件刷入 |
| 刷字库 | 将 6766 个中文字符字库（GB2312 全部汉字）写入 SPI Flash，支持信道中文命名 |
| 备份 / 恢复校准 | 导出或恢复设备校准数据 |
| 备份 / 恢复配置 | 导出或恢复菜单与按键等配置 |
| 写频 | 信道与相关配置编程（配合本固件） |
| 开机画面 | 上传自定义 128×64 开机图片 |

### 使用步骤

1. 用 Chrome / Edge / Opera 打开 [刷机页面](https://ethanyan6.github.io/Dondji/)
2. **刷固件**：按住 PTT 键开机进入 BOOT 模式 → USB 连接电脑 → 点击「刷固件」
3. **刷字库**：固件启动后（无需按 PTT）→ USB 连接电脑 → 点击「刷字库」

> ⚠️ 刷字库需要先刷入本固件，字库通过 USB 写入 SPI Flash，首次写入后固件启动时自动跳过重复写入。

### 字库技术参数

| 参数 | 值 |
|------|------|
| 字库文件 | `docs/font/cn_font.bin` |
| SPI Flash 起始地址 | `0x024000` |
| 字符数量 | 6766 个（GB2312 全部汉字） |
| 字库大小 | 205,367 字节 (约 200 KB) |
| SPI Flash 占用 | 约 9.8% (总容量 2MB) |

### 技术说明

- 基于 Web Serial API，通过 USB 串口与设备通信
- 固件刷入使用 PY32 bootloader 协议（256 字节分页）
- 字库刷入使用自定义 SPI Flash 写入命令（0x0521），120 字节分块
- 字库格式：12×12 点阵位图 + Unicode 索引表（字符位置映射） + 拼音查找表

---
