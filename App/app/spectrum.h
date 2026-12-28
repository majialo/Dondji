/*
 * Dondji Firmware
 *
 * Copyright (c) 2026 BD1AHN
 *
 * Licensed under the Apache License, Version 2.0
 *
 * Project:
 *     叮咚鸡 (Dondji)
 *
 * Maintainer:
 *     BD1AHN
 *
 * Official Website:
 *     https://ethanyan6.github.io/Dondji/
 *
 * The Dondji name, logo, and official project identity
 * are protected separately from the source code license.
 */


/* Copyright 2023 fagci
 * https://github.com/fagci
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 *     Unless required by applicable law or agreed to in writing, software
 *     distributed under the License is distributed on an "AS IS" BASIS,
 *     WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *     See the License for the specific language governing permissions and
 *     limitations under the License.
 */

#ifndef SPECTRUM_H
#define SPECTRUM_H

#pragma once

#include "keyboard_state.h"

#include "../bitmaps.h"
#include "../board.h"
#include "py32f0xx.h"
#include "../driver/bk4819-regs.h"
#include "../driver/bk4819.h"
#include "../driver/gpio.h"
#include "../driver/keyboard.h"
#include "../driver/st7565.h"
#include "../driver/system.h"
#include "../driver/systick.h"
#include "../external/printf/printf.h"
#include "../font.h"
#include "../helper/battery.h"
#include "../misc.h"
#include "../radio.h"
#include "../settings.h"
#include "../ui/helper.h"
#include <stdbool.h>
#include <stdint.h>
#include <string.h>

static const uint8_t DrawingEndY = 27;
static const uint8_t DrawingTopY = 8;

static const uint8_t U8RssiMap[] = {
    121,
    115,
    109,
    103,
    97,
    91,
    85,
    79,
    73,
    63,
};

typedef enum ScanStep
{
    S_STEP_0_01kHz,
    S_STEP_0_1kHz,
    S_STEP_0_5kHz,
    S_STEP_1_0kHz,

    S_STEP_2_5kHz,
    S_STEP_5_0kHz,
    S_STEP_6_25kHz,
    S_STEP_8_33kHz,
    S_STEP_10_0kHz,
    S_STEP_12_5kHz,
    S_STEP_15_0kHz,
    S_STEP_20_0kHz,
    S_STEP_25_0kHz,
    S_STEP_50_0kHz,
    S_STEP_100_0kHz,
    S_STEP_COUNT,
} ScanStep;

static const uint16_t scanStepValues[] = {
    [S_STEP_0_01kHz]  = 1,
    [S_STEP_0_1kHz]   = 10,
    [S_STEP_0_5kHz]   = 50,
    [S_STEP_1_0kHz]   = 100,
    [S_STEP_2_5kHz]   = 250,
    [S_STEP_5_0kHz]   = 500,
    [S_STEP_6_25kHz]  = 625,
    [S_STEP_8_33kHz]  = 833,
    [S_STEP_10_0kHz]  = 1000,
    [S_STEP_12_5kHz]  = 1250,
    [S_STEP_15_0kHz]  = 1500,
    [S_STEP_20_0kHz]  = 2000,
    [S_STEP_25_0kHz]  = 2500,
    [S_STEP_50_0kHz]  = 5000,
    [S_STEP_100_0kHz] = 10000,
};

// BK4829 Registers Table DRT01-230606-C01 V1.0, REG_43, pp. 24-25.
// Use the same RF code for normal and weak signals. The 2-5.5 kHz values
// (0.5 kHz per code) double in mode 10. Preserve the reset LPF2 and bit 3.
enum {
    SCAN_BW_MODE_12_5_KHZ = 0,
    SCAN_BW_MODE_6_25_KHZ = 1,
    SCAN_BW_MODE_25_KHZ = 2,
};
#define SCAN_REG43(rf, mode) (((rf) << 12) | ((rf) << 9) | ((mode) << 4) | 0x0048u)

// Use the smallest documented RF width that reaches half the step, capped
// at 11 kHz per side. Steps over 22 kHz can leave gaps between samples.
static const uint16_t scanStepBWRegValues[] = {
    [S_STEP_0_01kHz]  = SCAN_REG43(0u, SCAN_BW_MODE_6_25_KHZ), // 2.0 kHz
    [S_STEP_0_1kHz]   = SCAN_REG43(0u, SCAN_BW_MODE_6_25_KHZ), // 2.0 kHz
    [S_STEP_0_5kHz]   = SCAN_REG43(0u, SCAN_BW_MODE_6_25_KHZ), // 2.0 kHz
    [S_STEP_1_0kHz]   = SCAN_REG43(0u, SCAN_BW_MODE_6_25_KHZ), // 2.0 kHz
    [S_STEP_2_5kHz]   = SCAN_REG43(0u, SCAN_BW_MODE_6_25_KHZ), // 2.0 kHz
    [S_STEP_5_0kHz]   = SCAN_REG43(1u, SCAN_BW_MODE_6_25_KHZ), // 2.5 kHz
    [S_STEP_6_25kHz]  = SCAN_REG43(3u, SCAN_BW_MODE_6_25_KHZ), // 3.5 kHz
    [S_STEP_8_33kHz]  = SCAN_REG43(5u, SCAN_BW_MODE_12_5_KHZ), // 4.5 kHz
    [S_STEP_10_0kHz]  = SCAN_REG43(6u, SCAN_BW_MODE_12_5_KHZ), // 5.0 kHz
    [S_STEP_12_5kHz]  = SCAN_REG43(3u, SCAN_BW_MODE_25_KHZ),   // 7.0 kHz
    [S_STEP_15_0kHz]  = SCAN_REG43(4u, SCAN_BW_MODE_25_KHZ),   // 8.0 kHz
    [S_STEP_20_0kHz]  = SCAN_REG43(6u, SCAN_BW_MODE_25_KHZ),   // 10.0 kHz
    [S_STEP_25_0kHz]  = SCAN_REG43(7u, SCAN_BW_MODE_25_KHZ),   // 11.0 kHz
    [S_STEP_50_0kHz]  = SCAN_REG43(7u, SCAN_BW_MODE_25_KHZ),   // 11.0 kHz
    [S_STEP_100_0kHz] = SCAN_REG43(7u, SCAN_BW_MODE_25_KHZ),   // 11.0 kHz
};
#undef SCAN_REG43

_Static_assert(ARRAY_SIZE(scanStepValues) == ARRAY_SIZE(scanStepBWRegValues),
               "Every spectrum step needs a REG_43 value");
_Static_assert(ARRAY_SIZE(scanStepValues) == S_STEP_COUNT,
               "Spectrum step table must match ScanStep");

static const uint16_t listenBWRegValues[] = {
    0b0011011000101000, // 25
    0b0111111100001000, // 12.5
    0b0100100001011000, // 6.25
};

typedef enum State
{
    SPECTRUM,
    FREQ_INPUT,
    STILL,
} State;

typedef enum StepsCount
{
    STEPS_128,
    STEPS_64,
    STEPS_32,
    STEPS_16,
} StepsCount;

typedef struct SpectrumSettings
{
    uint32_t frequencyChangeStep;
    StepsCount stepsCount;
    ScanStep scanStepIndex;
    uint16_t scanDelay;
    uint16_t rssiTriggerLevel;
    BK4819_FilterBandwidth_t bw;
    BK4819_FilterBandwidth_t listenBw;
    int dbMin;
    int dbMax;
    ModulationMode_t modulationType;
    bool backlightState;
    uint8_t displayMode;  // 0 = Simple, 1 = Expert
} SpectrumSettings;

typedef struct ScanInfo
{
    uint16_t rssi, rssiMin, rssiMax;
    uint16_t i, iPeak;
    uint32_t f, fPeak;
    uint16_t scanStep;
    uint16_t measurementsCount;
} ScanInfo;

typedef struct PeakInfo
{
    uint16_t t;
    uint16_t rssi;
    uint32_t f;
    uint16_t i;
} PeakInfo;

void APP_RunSpectrum(void);
bool APP_IsSpectrumActive(void);

#endif /* ifndef SPECTRUM_H */

// vim: ft=c
