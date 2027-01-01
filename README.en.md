**Fusion Dev0.5.2** · [Firmware BIN](firmware/Fusion-Dev0.5.2.bin) · [Releases, checksums and compatibility](firmware/README.md)

<div align="center">

# Dondji Fusion · Peter Edition

[**Fusion CPS**](https://majialo.github.io/Dondji/)　·　[中文](README.zh.md)　·　[English](README.en.md)　·　[GitHub](https://github.com/majialo/Dondji/tree/dev)

`PY32F071`　`UV-K1 / UV-K5(8) / K6 V3`　`Apache-2.0`

</div>

Fusion is a Chinese-language handheld radio firmware based on BD1AHN’s Dondji. Its 128×64 display supports satellite pass tracking, North American weather alerts and local Morse practice.

**Install**　Download the BIN above and open [Fusion CPS](https://majialo.github.io/Dondji/) in desktop Chrome or Edge. Back up this radio’s calibration, settings and channels before following the [installation guide in Chinese](docs/fusion/manual.md#硬件与安装). Fusion lives on `dev`. The repository defaults to `motorola_r7`.

## Features

- **Everyday listening**　Single and dual VFO views, Chinese channel names, list and range scans, spectrum display, frequency detection, FM broadcast, live DTMF and MDC1200 caller ID.
- **Weather radio**　Seven NOAA channels, software SAME demodulation, Chinese event names, area codes, issue time and validity period.
- **Local CW**　Straight-key practice and keypad text conversion at 5–40 WPM. On Dev0.5.2, users reported working recognition and playback progress but idle noise and no sidetone. [PR #8](https://github.com/majialo/Dondji/pull/8) contains a candidate fix.

### 🛰️ Automatic Doppler compensation

As a satellite approaches and recedes, its downlink shifts in frequency. Tune the nominal downlink, hold **0**, then press **4** to enter time to rise, pass duration, maximum elevation and orbital altitude. After the countdown, the radio models the shift and retunes the receiver throughout the pass. Use **↑ / ↓** for fine tuning and **✱** to change the step.

The radio calculates corrections onboard without a connected computer. **Tracking is receive-only. Transmission is disabled.** Fusion ports [MarcBoettinger’s MIT-licensed calculations and input logic](https://github.com/MarcBoettinger/uv-k1-k5v3_Doppler/tree/5ba41259fe4868784fe08783a2392929d825e402) to Dondji’s tuning, display and receiver restoration paths. [Controls and model](App/app/doppler/README.md)

#### A New Year greeting from about 400 km above Earth

On December 31, 2026, an operator in Norman, Oklahoma tracked the International Space Station downlink on a Quansheng handheld running the Fusion Dev0.5.3 candidate. Fusion handled Doppler compensation. **External SSTV software** decoded the received audio into the holiday greeting.

<p align="center"><img src="docs/fusion/reception/iss-sstv/20261231_232410.png" alt="ISS SSTV · 2/12 · NA1SS / RS0ISS"></p>

| Field | Reception conditions |
|---|---|
| Local date | 2026-12-31 CST |
| Location | Norman, Oklahoma, USA |
| Receiver | Quansheng handheld |
| Firmware | Fusion Dev0.5.3 (unmerged candidate) |
| Build | [c7e8d5e6](https://github.com/majialo/Dondji/commit/c7e8d5e6221531200ae693e07de1f45918712eeb) |
| Antenna | Standard flexible whip, about 40 cm |
| Doppler correction | Automatic, onboard Fusion |
| Image decoding | External SSTV software |
| Image | 2/12 |
| ISS call signs | NA1SS / RS0ISS |

The [reception log](docs/fusion/reception/README.md) documents one pass. No tracking accuracy or performance gain was measured.

## NOAA SAME field result

On Dev0.4, a user received and parsed a real NOAA **Required Weekly Test (RWT)** broadcast. The [acceptance record](docs/fusion/Dev0.5/README.md) documents that report. The LCD images below are simulations. A single test cannot guarantee future alerts. Follow official warning channels as well.

## LCD gallery

| Single VFO | Dual VFO | Simulated SAME |
|---|---|---|
| ![VFO](docs/fusion/gallery/vfo/single.png) | ![Dual VFO](docs/fusion/gallery/vfo/dual.png) | ![SAME](docs/fusion/gallery/same/noaa-alert.png) |
| **Doppler** | **FM** | **CW** |
| ![Doppler](docs/fusion/gallery/doppler/doppler-track.png) | ![FM](docs/fusion/gallery/radio/fm.png) | ![CW](docs/fusion/gallery/cw/play.png) |

The [gallery](docs/fusion/gallery/README.md) identifies the build and simulation environment for each 128×64 frame.

## Hardware and quick start

Use only supported **PY32F071** boards in the UV-K1 or UV-K5(8) / K6 V3. Check the board and processor before flashing. The display uses an [external Chinese font](docs/font/cn_font.bin). Skip the font write if About shows CN Font OK.

From the main screen, tap and release F before the second key. For a long press, hold the key directly.

| Shortcut | Action | Hold | Action |
|---|---|---|---|
| F+0 | FM broadcast | 0 | Doppler tracking |
| F+1 / 2 / 3 | VFO band / active VFO in dual mode / VFO or memory | 3 | Spectrum |
| F+4 / 5 / 6 | Frequency detection / NOAA / six power levels | 5 | NOAA SAME |
| F+7 | CW practice | 7 | Memory scan list or dual VFO range |
| F+8 / 9 / ✱ | Reverse / call channel / scan | F | Lock or unlock |

## Guides and changes

[Chinese manual](docs/fusion/manual.md) · [Releases and checksums](firmware/README.md) · [History](CHANGELOG.md) · [Documentation](docs/fusion/README.md)

## Build and development

Run from the repository root with xPack Arm GNU 13.3.1-1.1, CMake, Ninja and Python 3. The last command verifies the release index.

```sh
cmake --preset Fusion
cmake --build --preset Fusion
python3 tools/fusion_release.py check
```

The output is `build/Fusion/Dondji.fusion.bin`. Local builds carry the current commit ID. Use the release index for archived binaries.

## Branches and versions

Firmware PRs target `dev`. The stable branch is `motorola_r7`. CPS is served from `/docs` on `feature/fusion-integrity`. Reserve a firmware version with `python3 tools/fusion_release.py branch <slug>`. Commits on that branch share a version and carry different Git SHAs. Documentation changes need no reservation. [Branch inventory](docs/fusion/branches.md)

## Acknowledgments

| Project | Contribution | License |
|---|---|---|
| [DualTachyon/uv-k5-firmware](https://github.com/DualTachyon/uv-k5-firmware) | Original open UV-K5 firmware reimplementation | Apache-2.0 |
| [OneOfEleven/uv-k5-firmware-custom](https://github.com/OneOfEleven/uv-k5-firmware-custom) | Custom firmware lineage via egzumer | Apache-2.0 |
| [fagci/uv-k5-firmware-fagci-mod](https://github.com/fagci/uv-k5-firmware-fagci-mod) | Parallel firmware modifications via egzumer | Apache-2.0 |
| [egzumer/uv-k5-firmware-custom](https://github.com/egzumer/uv-k5-firmware-custom) | Combined the two custom branches | Apache-2.0 |
| [armel/uv-k5-firmware-custom](https://github.com/armel/uv-k5-firmware-custom) | F4HWN firmware lineage | Apache-2.0 |
| [EthanYan6/Dondji](https://github.com/EthanYan6/Dondji) | Direct upstream by BD1AHN, including Chinese UI, keypad input, CW trainer and web tools | Apache-2.0 |
| [MarcBoettinger/uv-k1-k5v3_Doppler](https://github.com/MarcBoettinger/uv-k1-k5v3_Doppler) | Ported Doppler calculations and input code | [MIT](App/app/doppler/LICENSE) |
| [cuppa-joe/dsame](https://github.com/cuppa-joe/dsame) | SAME field parsing adapted to C | [ISC](App/app/same/LICENSE-dsame) |
| [cbs228/sameold](https://github.com/cbs228/sameold) | Reference for repetition and errors, no Rust demodulator port | [MIT](App/app/same/LICENSE-sameold) / Apache-2.0 |

The [upstream Dondji site](https://ethanyan6.github.io/Dondji/) is maintained by the original project. Field reports came from the user. [Offline tests](docs/fusion/history/audit.md) used [dsame recordings](https://github.com/cuppa-joe/dsame/tree/master/sample%20alert) and [sameold samples](https://github.com/cbs228/sameold/tree/develop/sample). See the [source and license notes](App/app/same/README.md).

## License and disclaimer

Source code is licensed under [Apache-2.0](LICENSE). Third-party components retain their own terms. BD1AHN manages the Dondji name, logo and official identity. Fusion is an independent derivative. Contact BD1AHN for brand authorization or official partnerships. See [NOTICE](NOTICE), [trademark policy](TRADEMARK.md) and [commercial use](COMMERCIAL_USE.md). Back up before flashing, follow local radio regulations and use at your own risk.
