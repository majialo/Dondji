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


/* Copyright 2023 Dual Tachyon
 * https://github.com/DualTachyon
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

#include <string.h>

#include "driver/py25q16.h"
#include "driver/st7565.h"
#include "misc.h"
#include "settings.h"
#include "ui/helper.h"
#include "ui/welcome.h"

#ifdef ENABLE_FEAT_F4HWN_SCREENSHOT
#include "screenshot.h"
#endif

void UI_DisplayReleaseKeys(void)
{
    const char *line_one_text = "RELEASE";
    const char *line_two_text = "ALL KEYS";

    memset(gStatusLine,  0, sizeof(gStatusLine));
#if defined(ENABLE_FEAT_F4HWN_CTR) || defined(ENABLE_FEAT_F4HWN_INV)
        ST7565_ContrastAndInv();
#endif
    UI_DisplayClear();

#ifdef ENABLE_CHINESE
    if (gUiLanguage == UI_LANGUAGE_CN) {
        line_one_text = "松开按键";
        line_two_text = "解锁全部菜单";
    }
#endif

#ifdef ENABLE_CHINESE
    if (gUiLanguage == UI_LANGUAGE_CN) {
        UI_PrintStringSmallAtPixel(line_one_text, 0, 127, 10u, 24u, 3u);
        UI_PrintStringSmallAtPixel(line_two_text, 0, 127, 34u, 48u, 3u);
    } else
#endif
    {
        UI_PrintString(line_one_text, 0, 127, 1, 10);
        UI_PrintString(line_two_text, 0, 127, 3, 10);
    }

    ST7565_BlitStatusLine();  // blank status line
    ST7565_BlitFullScreen();
}

void UI_DisplaySideKeyError(void)
{
    const char *line_one_text = "Wrong key!";
    const char *line_two_text = "Use the top one.";

    memset(gStatusLine,  0, sizeof(gStatusLine));
#if defined(ENABLE_FEAT_F4HWN_CTR) || defined(ENABLE_FEAT_F4HWN_INV)
        ST7565_ContrastAndInv();
#endif
    UI_DisplayClear();

#ifdef ENABLE_CHINESE
    if (gUiLanguage == UI_LANGUAGE_CN) {
        line_one_text = "按错了吧";
        line_two_text = "是上面那个键";
    }
#endif

#ifdef ENABLE_CHINESE
    if (gUiLanguage == UI_LANGUAGE_CN) {
        UI_PrintStringSmallAtPixel(line_one_text, 0, 127, 10u, 24u, 3u);
        UI_PrintStringSmallAtPixel(line_two_text, 0, 127, 34u, 48u, 3u);
    } else
#endif
    {
        UI_PrintString(line_one_text, 0, 127, 1, 10);
        UI_PrintString(line_two_text, 0, 127, 3, 10);
    }

    ST7565_BlitStatusLine();
    ST7565_BlitFullScreen();
}

bool UI_DisplayWelcome(void)
{
    const uint32_t logo_address = 0x1FF000;
    uint8_t header[8];

#if defined(ENABLE_FEAT_F4HWN_CTR) || defined(ENABLE_FEAT_F4HWN_INV)
    ST7565_ContrastAndInv();
#endif
    PY25Q16_ReadBuffer(logo_address, header, sizeof(header));
    if (memcmp(header, "DOND", 4) != 0)
        return false;

    // The upload format stores the LCD status page followed by the seven body pages.
    PY25Q16_ReadBuffer(logo_address + sizeof(header), gStatusLine, sizeof(gStatusLine));
    PY25Q16_ReadBuffer(logo_address + sizeof(header) + sizeof(gStatusLine),
                        gFrameBuffer, sizeof(gFrameBuffer) - sizeof(gStatusLine));
    ST7565_BlitStatusLine();
    ST7565_BlitFullScreen();
#ifdef ENABLE_FEAT_F4HWN_SCREENSHOT
    SCREENSHOT_Update(true);
#endif
    return true;
}
