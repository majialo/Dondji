**Fusion Dev0.5.3** · [Firmware BIN](firmware/Fusion-Dev0.5.3.bin) · [Releases, checksums and compatibility](firmware/README.md)

<div align="center">

# 🚀 Dondji

> Open-source radio firmware project · UV-K1 / UV-K5·K6 V3 (PY32F071)

<p>
  <a href="./README.md">🏠 Home</a> |
  <a href="./README.zh.md">🇨🇳 中文</a>
</p>

</div>

---

## Maintainer

**BD1AHN**

## Official Website

https://ethanyan6.github.io/Dondji/

---

## Commercial Cooperation Statement

The source code of **Dondji** is released under the **Apache License 2.0**.

The source code is freely available for use, including use in commercial products, subject to the terms of the Apache License 2.0.

However, the following are considered brand and official identity assets of the Dondji project:

* The **Dondji** name;
* The Dondji logo;
* The official website;
* The official firmware flashing portal;
* Official project identity;
* Official certification;
* Official cooperation or partnership.

If a commercial entity wishes to obtain any of the following brand or official cooperation rights:

* Dondji brand authorization;
* Dondji co-branded products or partnerships;
* Official certification;
* Official cooperation or partnership;
* Official brand promotion or support;

please contact:

**BD1AHN**

> Commercial use of Dondji source code and authorization to use the Dondji brand or claim an official relationship are separate matters.

For more information:

* Commercial Use Policy: [COMMERCIAL_USE.md](https://github.com/EthanYan6/Dondji/blob/motorola_r7/COMMERCIAL_USE.md)
* Trademark & Brand Policy: [TRADEMARK.md](https://github.com/EthanYan6/Dondji/blob/motorola_r7/TRADEMARK.md)

---

## Fusion

Fusion is the fixed-Chinese edition for supported PY32F071 UV-K1 and UV-K5(8)/K6 V3 hardware. It includes single and dual VFO screens, six power selections, FM broadcast reception, spectrum and frequency scanning, receive-only satellite Doppler tracking, MDC1200 and live DTMF.

The user confirmed reception and parsing of an actual NOAA Required Weekly Test (RWT) broadcast on Dev0.4. See the release index for subsequent software tests. Forecast and warning information should come from official sources. [Acceptance and build results](firmware/README.md)

| Press F, then | Action | Hold | Action |
|---|---|---|---|
| 0 | FM broadcast | 0 | Doppler |
| 1 / 2 / 3 | Band / A–B / VFO–memory | 3 | Spectrum |
| 4 / 5 / 6 | Frequency detection / NOAA / power | 5 | NOAA SAME |
| 8 / 9 / * | Reverse / call memory / scan | 7 | Scan list or VFO range |

F+7 opens the [local CW trainer](docs/fusion/gallery/README.md#cw). Tap MENU to switch between keying and text playback. See the [updated Chinese instructions](docs/fusion/manual.md#本地-cw-练习器). For controls, installation and settings, see the [Dev0.4 Chinese user guide](docs/fusion/Fusion-Dev0.4.pdf). For upgrading a Dev0.4 unit or adapting the CPS, see [configuration compatibility](firmware/README.md). Historical binaries and reports are linked in the [changelog](CHANGELOG.md).

## LCD preview

| Single VFO | Dual VFO | NOAA SAME |
|---|---|---|
| ![Single VFO](docs/fusion/gallery/vfo/single.png) | ![Dual VFO](docs/fusion/gallery/vfo/dual.png) | ![NOAA monitoring](docs/fusion/gallery/same/noaa-listen.png) |
| **Doppler** | **FM** | **About** |
| ![Doppler tracking](docs/fusion/gallery/doppler/doppler-track.png) | ![FM broadcast](docs/fusion/gallery/radio/fm.png) | ![Fusion Dev0.5 About](docs/fusion/gallery/settings/about.png) |

These 128×64 frames come from the Dev0.5 ARM virtual CPU test with simulated inputs. The [full gallery](docs/fusion/gallery/README.md) labels the version and test environment of each image.

## Build

```bash
cmake --preset Fusion
cmake --build --preset Fusion
```

The binary is `build/Fusion/Dondji.fusion.bin`. The official upstream flasher is described below. For this build, download the BIN above and select it as a local file.

Upstream credits and distribution terms are in [NOTICE](NOTICE) and [LICENSE](LICENSE).

## 🌐 Web Flash Tool

Flash firmware and font data directly from your browser — no software installation needed.

👉 **https://ethanyan6.github.io/Dondji/**

| Feature | Description |
|---------|-------------|
| Flash Firmware | Pull latest from GitHub Releases, or select a local .bin file |
| Flash Font | Write 6766 Chinese characters (full GB2312) to SPI Flash for channel naming |
| Dump / Restore Calibration | Export or restore device calibration data |
| Backup / Restore Config | Export or restore menu and key settings |
| Freq Program | Channel / config programming (for this firmware) |
| Boot Logo | Upload a custom 128×64 boot image |

**Steps:**
1. Open [flash page](https://ethanyan6.github.io/Dondji/) in Chrome / Edge
2. **Flash firmware**: Hold PTT while powering on → USB connect → Click "Flash"
3. **Flash font**: After firmware boots (no PTT needed) → USB connect → Click "Flash Font"

> Font flashing requires this custom firmware to be installed first. Font data is written to SPI Flash via USB; the firmware auto-skips re-writing on subsequent boots.

**Font Technical Details:**

| Parameter | Value |
|-----------|-------|
| Font file | `docs/font/cn_font.bin` |
| SPI Flash start address | `0x024000` |
| Character count | 6766 (full GB2312) |
| Font size | 205,367 bytes (about 200 KB) |
| SPI Flash usage | ~9.8% (total capacity 2MB) |

---

## ⚠️ Disclaimer

* Flash at your own risk
* Not official firmware

---

## ❤️ Support

Give a ⭐ if you like this project!

---

## 🙏 Thanks

* BA4QHC
