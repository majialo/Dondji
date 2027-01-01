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


#include <string.h>
#include "app/letters.h"

// Compact morse encoding: 3 bits length (1-5 -> 0-4) + 5 bits pattern (0=dot, 1=dash)
// Formula: encoded = ((len-1) << 5) | pattern
// Pattern: read morse from left to right, . = 0, - = 1
static const uint8_t morseEncode[36] = {
    // Letters A-Z (index 0-25)
    0x21, // A: .-       (len=2, 01=1)
    0x68, // B: -...     (len=4, 1000=8)
    0x6A, // C: -.-.     (len=4, 1010=10)
    0x44, // D: -..      (len=3, 100=4)
    0x00, // E: .        (len=1, 0)
    0x62, // F: ..-.     (len=4, 0010=2)
    0x46, // G: --.      (len=3, 110=6)
    0x60, // H: ....     (len=4, 0000=0)
    0x20, // I: ..       (len=2, 00=0)
    0x67, // J: .---     (len=4, 0111=7)
    0x45, // K: -.-      (len=3, 101=5)
    0x64, // L: .-..     (len=4, 0100=4)
    0x23, // M: --       (len=2, 11=3)
    0x22, // N: -.       (len=2, 10=2)
    0x47, // O: ---      (len=3, 111=7)
    0x66, // P: .--.     (len=4, 0110=6)
    0x6D, // Q: --.-     (len=4, 1101=13)
    0x42, // R: .-.      (len=3, 010=2)
    0x40, // S: ...      (len=3, 000=0)
    0x01, // T: -        (len=1, 1)
    0x41, // U: ..-      (len=3, 001=1)
    0x61, // V: ...-     (len=4, 0001=1)
    0x43, // W: .--      (len=3, 011=3)
    0x69, // X: -..-     (len=4, 1001=9)
    0x6B, // Y: -.--     (len=4, 1011=11)
    0x6C, // Z: --..     (len=4, 1100=12)
    // Numbers 0-9 (index 26-35)
    0x9F, // 0: -----    (len=5, 11111=31)
    0x8F, // 1: .----    (len=5, 01111=15)
    0x87, // 2: ..---    (len=5, 00111=7)
    0x83, // 3: ...--    (len=5, 00011=3)
    0x81, // 4: ....-    (len=5, 00001=1)
    0x80, // 5: .....    (len=5, 00000=0)
    0x90, // 6: -....    (len=5, 10000=16)
    0x98, // 7: --...    (len=5, 11000=24)
    0x9C, // 8: ---..    (len=5, 11100=28)
    0x9E  // 9: ----.    (len=5, 11110=30)
};

static char DecodeMorse(const char *code)
{
    uint8_t len = strlen(code);
    if (len < 1 || len > 5) return '?';

    uint8_t pattern = 0;
    for (uint8_t i = 0; i < len; i++) {
        pattern <<= 1;
        if (code[i] == '-') pattern |= 1;
    }

    uint8_t encoded = ((len - 1) << 5) | pattern;

    for (uint8_t i = 0; i < 36; i++) {
        if (morseEncode[i] == encoded) {
            if (i < 26) return 'A' + i;
            else return '0' + (i - 26);
        }
    }
    return '?';
}

#ifndef ENABLE_DOPPLER
#include "app/cw.h"
#include "app/mdc1200_app.h"
#include "keyboard_state.h"
#include "../driver/bk4819.h"
#include "../driver/gpio.h"
#include "../driver/backlight.h"
#include "../driver/system.h"
#include "../audio.h"
#include "../font.h"
#include "../ui/helper.h"
#include <string.h>

#ifdef ENABLE_FEAT_F4HWN_SCREENSHOT
#include "screenshot.h"
#endif

static bool isInitialized;
static KeyboardState kbd;

#define CW_CHAR_BUFFER_SIZE 8
static char cwCharBuffer[CW_CHAR_BUFFER_SIZE];
static uint8_t cwCharIndex;

#define CW_TEXT_BUFFER_SIZE 48
static char cwTextBuffer[CW_TEXT_BUFFER_SIZE];
static uint8_t cwTextIndex;

// Auto-confirm timeout (15 loops * 40ms = 600ms)
#define AUTO_CONFIRM_TIMEOUT 15
static uint8_t idleCounter;

static void ConfirmChar(void)
{
    if (cwCharIndex > 0) {
        char decoded = DecodeMorse(cwCharBuffer);
        if (cwTextIndex < CW_TEXT_BUFFER_SIZE - 1) {
            cwTextBuffer[cwTextIndex++] = decoded;
            cwTextBuffer[cwTextIndex] = '\0';
        }
        cwCharIndex = 0;
        cwCharBuffer[0] = '\0';
    }
    idleCounter = 0;
}

#define MAX_DISPLAY_CHARS 18

static void DrawCW(void)
{
    for (int row = 0; row < FRAME_LINES; row++) {
        memset(gFrameBuffer[row], 0, LCD_WIDTH);
    }
    memset(gStatusLine, 0, sizeof(gStatusLine));

    // Title "CW" bold display at row 0
    UI_PrintStringSmallBold("CW", 0, 127, 0);

    // Separator line at y=8
    for (int x = 0; x < LCD_WIDTH; x++) {
        UI_DrawPixelBuffer(gFrameBuffer, (uint8_t)x, 8, true);
    }

    // Prompt line with small font
    GUI_DisplaySmallest("menu:. exit:-", 0, 12, false, true);

    // Current morse code (row 4) with normal font
    if (cwCharIndex > 0) {
        const char *s = cwCharBuffer;
        if (cwCharIndex > MAX_DISPLAY_CHARS)
            s += cwCharIndex - MAX_DISPLAY_CHARS;
        UI_PrintStringSmallNormalAt(s, 0, 26);
    }

    // Decoded text (row 5) with normal font
    if (cwTextIndex > 0) {
        const char *s = cwTextBuffer;
        if (cwTextIndex > MAX_DISPLAY_CHARS)
            s += cwTextIndex - MAX_DISPLAY_CHARS;
        UI_PrintStringSmallNormalAt(s, 0, 40);
    }
}

static void AppendCW(char c)
{
    if (cwCharIndex < CW_CHAR_BUFFER_SIZE - 1) {
        cwCharBuffer[cwCharIndex++] = c;
        cwCharBuffer[cwCharIndex] = '\0';
    }
    idleCounter = 0;  // Reset idle counter on input
}

static bool HandleInput(void)
{
    kbd.prev = kbd.current;
    kbd.current = KEYBOARD_GetKey();

    if (kbd.current == KEY_EXIT) {
        kbd.counter++;
        if (kbd.counter > 20) {
            isInitialized = false;
            return false;
        }
    } else if (kbd.prev == KEY_EXIT && kbd.counter > 0 && kbd.counter <= 20) {
        AppendCW('-');
        BK4819_PlayTone(800, true);
        AUDIO_AudioPathOn();
        BK4819_ExitTxMute();
        SYSTEM_DelayMs(150);
        BK4819_EnterTxMute();
        AUDIO_AudioPathOff();
        kbd.counter = 0;
    } else {
        kbd.counter = 0;
    }

    if (kbd.current == KEY_INVALID)
        return true;

    if (kbd.current != kbd.prev) {
        switch (kbd.current) {
        case KEY_MENU:
            AppendCW('.');
            BK4819_PlayTone(800, true);
            AUDIO_AudioPathOn();
            BK4819_ExitTxMute();
            SYSTEM_DelayMs(60);
            BK4819_EnterTxMute();
            AUDIO_AudioPathOff();
            break;
        default:
            break;
        }
    }
    return true;
}

void APP_RunCW(void)
{
    /* CW为独立循环(冻结主tick): 入口先停 MDC1200 软接收采样 */
    MDC1200_AppDisableRx();

    BACKLIGHT_UpdateTickless();

    // Fully initialize buffers
    memset(cwCharBuffer, 0, CW_CHAR_BUFFER_SIZE);
    memset(cwTextBuffer, 0, CW_TEXT_BUFFER_SIZE);
    cwCharIndex = 0;
    cwTextIndex = 0;
    idleCounter = 0;
    isInitialized = true;
    kbd.current = KEY_INVALID;
    kbd.prev = KEY_INVALID;
    kbd.counter = 0;

    DrawCW();
    ST7565_BlitStatusLine();
    ST7565_BlitFullScreen();

    // Wait for key release before starting main loop
    // This prevents the MENU key that entered this page from being processed
    while (KEYBOARD_GetKey() != KEY_INVALID) {
        SYSTEM_DelayMs(10);
    }
    // Additional delay to ensure key is fully released
    SYSTEM_DelayMs(100);

    while (isInitialized) {
        #ifdef ENABLE_FEAT_F4HWN_SCREENSHOT
            SCREENSHOT_ParseInput();
        #endif
        HandleInput();

        // Auto-confirm after timeout
        if (cwCharIndex > 0) {
            idleCounter++;
            if (idleCounter >= AUTO_CONFIRM_TIMEOUT) {
                ConfirmChar();
            }
        }

        DrawCW();
        ST7565_BlitStatusLine();
        ST7565_BlitFullScreen();
        #ifdef ENABLE_FEAT_F4HWN_SCREENSHOT
            SCREENSHOT_Update(false);
        #endif
        SYSTEM_DelayMs(40);
    }
}
#else
// Fusion local trainer. One unit is 120 / WPM scheduler ticks.
// Keep fractional ticks across edges, including the inter-character gap.
enum { T = 120, CAP = 64 };
enum { STOP, PLAY, PAUSE };
static struct {
    char manual[CAP], text[CAP], pending[9], code[6];
    uint16_t age;
    int16_t left, automatic;
    uint8_t speed, state, pos, part, candidate, pitch;
    bool editor, digits, loop, mark, word, straight, dirty, quit;
    KEY_Code_t queued, raw, key;
    uint8_t hold;
    bool ptt, pulse, switchPending;
} cw;

static void encode(char ch)
{
    unsigned n = morseEncode[ch >= 'A' ? ch - 'A' : ch - '0' + 26];
    unsigned len = 1 + (n >> 5);
    cw.code[len] = 0;
    while (len) {
        cw.code[--len] = n & 1 ? '-' : '.';
        n >>= 1;
    }
}

static void append(char *buf, char ch)
{
    unsigned n = strlen(buf);
    if (ch == ' ' && (!n || buf[n-1] == ' ')) return;
    if (n == CAP - 1) {
        memmove(buf, buf + 1, --n);
    }
    buf[n] = ch;
    buf[n+1] = 0;
}

static void erase(char *buf)
{
    unsigned n = strlen(buf);
    if (n) buf[n-1] = 0;
}

static void confirm(void)
{
    if (*cw.pending) {
        append(cw.manual, DecodeMorse(cw.pending));
        *cw.pending = 0;
        cw.dirty = cw.word = true;
    }
}

static void element(bool dash)
{
    unsigned n = strlen(cw.pending);
    if (n < sizeof(cw.pending)-1) {
        cw.pending[n] = dash ? '-' : '.';
        cw.pending[n+1] = 0;
    }
    cw.age = 0;
    cw.word = false;
    cw.dirty = true;
}

static void start(void)
{
    cw.part = cw.pos = cw.left = 0;
    cw.mark = false;
    while (cw.text[cw.pos] == ' ') cw.pos++;
    cw.state = cw.text[cw.pos] ? PLAY : STOP;
}

static void playback(void)
{
    if (cw.left > 0) return;
    cw.dirty = true;
    if (!cw.mark) {
        if (!cw.text[cw.pos]) {
            if (!cw.loop) { cw.state = STOP; return; }
            cw.pos = 0;
            while (cw.text[cw.pos] == ' ') cw.pos++;
        }
        encode(cw.text[cw.pos]);
        cw.left += cw.code[cw.part] == '-' ? 3*T : T;
    } else if (cw.code[++cw.part]) {
        cw.left += T;
    } else {
        cw.part = 0;
        cw.pos++;
        bool space = cw.text[cw.pos] == ' ';
        while (cw.text[cw.pos] == ' ') cw.pos++;
        if (!cw.text[cw.pos] && !cw.loop) cw.state = STOP;
        cw.left += space || !cw.text[cw.pos] ? 7*T : 3*T;
    }
    cw.mark = !cw.mark;
}

static void edit(KEY_Code_t key)
{
    char ch;
    if (key == KEY_PTT) {
        if (cw.state == STOP) start();
        else cw.state = cw.state == PLAY ? PAUSE : PLAY;
        return;
    }
    if (key == KEY_SIDE1) { start(); return; }
    if (key == KEY_SIDE2) { cw.loop = !cw.loop; return; }
    if (key == KEY_F) { cw.digits = !cw.digits; cw.candidate = 0; return; }
    if (key == KEY_EXIT) {
        if (cw.candidate) { cw.candidate = 0; return; }
        erase(cw.text);
    } else {
        if (key > KEY_9) return;
        if (cw.digits) ch = '0' + key;
        else if (cw.candidate) {
            const char *letters = MENU_GetMemNameLettersByKey(cw.candidate);
            if (!key || key > strlen(letters)) return;
            ch = letters[key-1] - 'a' + 'A';
            cw.candidate = 0;
        } else if (key == KEY_1) ch = ' ';
        else { if (key) cw.candidate = key; return; }
        append(cw.text, ch);
    }
    cw.state = STOP;
    cw.mark = false;
}

static void action(KEY_Code_t key, bool held)
{
    cw.dirty = true;
    if (key == KEY_EXIT && (!cw.editor || held)) cw.quit = true;
    else if (key == KEY_UP && cw.speed < 40) cw.speed++;
    else if (key == KEY_DOWN && cw.speed > 5) cw.speed--;
    else if (key == KEY_STAR) cw.pitch = (cw.pitch + 1) % 3;
    else if (key == KEY_MENU) {
        if (cw.straight || cw.pulse) {
            cw.switchPending = true;
            return;
        }
        cw.switchPending = false;
        cw.automatic = 0;
        if (cw.state == PLAY) cw.state = PAUSE;
        cw.editor = !cw.editor;
        cw.queued = KEY_INVALID;
    } else if (cw.editor) edit(key);
    else if (key == KEY_0) {
        if (held) *cw.manual = *cw.pending = 0;
        else erase(*cw.pending ? cw.pending : cw.manual);
        cw.word = false;
    } else if (key == KEY_1) {
        confirm();
        append(cw.manual, ' ');
        cw.word = false;
    } else if (key == KEY_SIDE1 || key == KEY_SIDE2) cw.queued = key;
}

static void initCW(void)
{
    memset(&cw, 0, sizeof(cw));
    cw.speed = 15;
    cw.state = STOP;
    cw.queued = cw.raw = cw.key = KEY_INVALID;
    cw.dirty = true;
}

// Separate PTT line keeps EXIT usable while holding the straight key.
static __attribute__((noinline)) void updateCW(KEY_Code_t raw, bool ptt, unsigned ticks)
{
    unsigned dt = ticks * cw.speed;
    if (cw.editor && cw.state == PLAY) cw.left -= (int)dt;
    if (!cw.editor) {
        if (cw.age < 7*T) cw.age += dt;
        if (cw.automatic > 0) {
            cw.automatic -= (int)dt;
            if (cw.pulse && cw.automatic <= 0) {
                cw.pulse = false;
                cw.age = -cw.automatic;
                cw.automatic += T;
            }
        }
        if (!cw.straight && !cw.pulse) {
            if (cw.age >= 3*T) confirm();
            if (cw.age >= 7*T && cw.word) {
                append(cw.manual, ' ');
                cw.word = false;
                cw.dirty = true;
            }
        }
    }
    if (raw == cw.raw && raw != cw.key) {
        if (cw.hold < 50 && ((cw.key == KEY_EXIT && cw.editor) ||
                             (cw.key == KEY_0 && !cw.editor) || cw.key == KEY_MENU))
            action(cw.key, false);
        cw.key = raw;
        cw.hold = 0;
        if (raw != KEY_INVALID && raw != KEY_MENU && !(raw == KEY_EXIT && cw.editor)
            && !(raw == KEY_0 && !cw.editor)) action(raw, false);
    } else if (cw.key != KEY_INVALID && cw.hold < 50 && ++cw.hold == 50) {
        if ((cw.key == KEY_EXIT && cw.editor) || (cw.key == KEY_0 && !cw.editor))
            action(cw.key, true);
    }
    cw.raw = raw;
    if (cw.editor) {
        if (ptt && !cw.ptt) action(KEY_PTT, false);
        if (cw.state == PLAY) playback();
    } else if (!cw.pulse) {
        if (cw.straight && !ptt) {
            element(cw.age >= 2*T);
            cw.straight = false;
        } else if (ptt && !cw.straight) {
            cw.straight = true;
            cw.age = 0;
            cw.automatic = 0;
        } else if (!ptt && cw.automatic <= 0) {
            KEY_Code_t side = cw.queued != KEY_INVALID ? cw.queued : cw.key;
            cw.queued = KEY_INVALID;
            if (side == KEY_SIDE1 || side == KEY_SIDE2) {
                element(side == KEY_SIDE2);
                cw.pulse = true;
                cw.automatic += side == KEY_SIDE2 ? 3*T : T;
            } else cw.automatic = 0;
        }
    }
    if (cw.switchPending && !cw.straight && !cw.pulse) action(KEY_MENU, false);
    cw.ptt = ptt;
}

static bool audible(void)
{
    return !cw.quit && (cw.editor ? cw.state == PLAY && cw.mark : cw.straight || cw.pulse);
}

#ifndef CW_HOST_TEST
#include "app/cw.h"
#include "app/chFrScanner.h"
#include "app/doppler/doppler_app.h"
#include "app/fm.h"
#include "app/mdc1200_app.h"
#include "app/scanner.h"
#include "audio.h"
#include "driver/backlight.h"
#include "driver/bk4819.h"
#include "driver/gpio.h"
#include "functions.h"
#include "helper/battery.h"
#include "misc.h"
#include "radio.h"
#include "scheduler.h"
#include "settings.h"
#include "ui/helper.h"
#include "ui/ui.h"
#include "external/printf/printf.h"

bool gCWRequested;
static unsigned pitch(void) { return 800 + cw.pitch * 100; }

static void highlight(unsigned row, unsigned col)
{
    for (unsigned i=0; i<7; i++) gFrameBuffer[row][1+col*7+i] ^= 255;
}

static __attribute__((noinline)) void DrawCW(void)
{
    char line[22];
    UI_DisplayClear();
    UI_PrintStringSmallAtPixel("CW", 2, 17, 8, 23, 0);
    UI_PrintStringSmallAtPixel(cw.editor ? "文字转码" : "手动练习", 20, 75, 8, 23, 0);
    snprintf(line, sizeof line, "%2u WPM", cw.speed);
    UI_PrintStringSmallAtPixel(line, 82, 127, 8, 23, 0);
    for (unsigned i=0; i<256; i++) ((uint8_t *)gFrameBuffer)[i] ^= 255;

    const char *text = cw.editor ? cw.text : cw.manual;
    bool active = cw.editor && cw.state != STOP && cw.text[cw.pos];
    unsigned pos = active ? cw.pos : strlen(text);
    unsigned first = pos >= 54 ? 18 : 0;
    for (unsigned row=2; row<=4 && first < strlen(text); row++, first+=18) {
        strncpy(line, text+first, 18);
        line[18] = 0;
        UI_PrintStringSmallNormal(line, 1, 0, row);
        if (active && pos-first < 18) highlight(row, pos-first);
    }
    if (active || !cw.editor) {
        if (active) encode(cw.text[cw.pos]);
        const char *symbols = active ? cw.code : cw.pending;
        for (unsigned i=0; symbols[i]; i++) {
            bool dash = symbols[i] == '-';
            memset(&gFrameBuffer[5][i*9 + (dash ? 1 : 3)], 0x38, dash ? 7 : 3);
            if (active && cw.mark && i == cw.part)
                for (unsigned j=0; j<9; j++) gFrameBuffer[5][i*9+j] ^= 0x7f;
        }
    }
    if (gLowBattery) strcpy(line, "LOW BAT");
    else snprintf(line, sizeof line, "%u Hz", pitch());
    UI_PrintStringSmallNormal(line, 77, 0, 5);
    if (cw.editor) {
        UI_PrintStringSmallNormal(cw.digits ? "123" : "ABC", 1, 0, 6);
        if (cw.candidate) {
            const char *s = MENU_GetMemNameLettersByKey(cw.candidate);
            for (int i=0; s[i]; i++) {
                line[0] = '1'+i;
                line[1] = s[i]-32;
                line[2] = 0;
                UI_PrintStringSmallNormal(line, 32+i*23, 0, 6);
            }
        }
        UI_PrintStringSmallNormal(cw.state == PLAY ? "PLAY" : cw.state == PAUSE ? "PAUSE" : "PTT >", 1, 0, 7);
        if (cw.loop) UI_PrintStringSmallNormal("LOOP", 42, 0, 7);
    } else {
        UI_PrintStringSmallNormal("PTT   S1 .   S2 -", 1, 0, 6);
        UI_PrintStringSmallNormal("0 DEL", 1, 0, 7);
    }
    UI_PrintStringSmallNormal("MENU <>", 78, 0, 7);
    ST7565_BlitFullScreenDualVfoTightTop();
}

// Never call PlayTone/PlaySingleTone here: both enable transmit circuitry.
// REG_30 stays audio-only until all physical inputs are stably released.
__attribute__((noinline)) void APP_RunCW(void)
{
    if (gK5startup || gFmRadioMode || gCurrentFunction == FUNCTION_TRANSMIT || gPttIsPressed ||
        gDualPttTxVfo != UINT8_MAX || SerialConfigInProgress() || gScanStateDir != SCAN_OFF ||
        gCssBackgroundScan || SCANNER_IsScanning() || gReducedService) return;

    static const uint8_t regs[] = {0x30,0x37,0x47,0x70,0x71};
    uint16_t saved[sizeof regs];
    for (unsigned i=0; i<sizeof regs; i++) saved[i] = BK4819_ReadRegister(regs[i]);
    if ((saved[0] & (BK4819_REG_30_ENABLE_PA_GAIN | BK4819_REG_30_ENABLE_MIC_ADC |
                     BK4819_REG_30_ENABLE_TX_DSP)) ||
        (BK4819_ReadRegister(0x59) & 0x800) || (BK4819_ReadRegister(0x33) & 0x20)) return;

    bool speaker = gEnableSpeaker, light = BACKLIGHT_IsOn();
    uint16_t countdown = gBacklightCountdown_500ms;
    MDC1200_AppDisableRx();
    AUDIO_AudioPathOff();
    gEnableSpeaker = false;
    BK4819_WriteRegister(0x30, 0);
    BK4819_WriteRegister(0x37, 0x9D1F);
    BK4819_WriteRegister(0x70, 0);
    BK4819_SetAF(BK4819_AF_BEEP);
    BK4819_WriteRegister(0x30, BK4819_REG_30_ENABLE_AF_DAC | BK4819_REG_30_ENABLE_DISC_MODE);
    AUDIO_AudioPathOn();
    BACKLIGHT_TurnOn();
    initCW();
    bool ready = false, tone = false;
    uint8_t released = 0, lastPitch = 255;
    uint32_t last = SCHEDULER_GetTicks10ms();
    while (!gReducedService) {
        uint32_t now = SCHEDULER_GetTicks10ms();
        if (now == last) continue;
        KEY_Code_t key = KEYBOARD_Poll();
        bool ptt = GPIO_IsPttPressed();
        if (!ready || cw.quit) {
            released = ptt || key != KEY_INVALID ? 0 : released + 1;
            if (released >= 3) {
                if (cw.quit) break;
                ready = true;
                released = 0;
            }
        } else {
            updateCW(key, ptt, now - last);
        }
        last = now;
        if (lastPitch != cw.pitch) {
            lastPitch = cw.pitch;
            BK4819_WriteRegister(0x71, (pitch()*1353245u + 65536u) >> 17);
        }
        if (tone != audible()) {
            tone = audible();
            BK4819_WriteRegister(0x70, tone ? BK4819_REG_70_ENABLE_TONE1 |
                                 (28u << BK4819_REG_70_SHIFT_TONE1_TUNING_GAIN) : 0);
        }
        if (cw.dirty) {
            cw.dirty = false;
            BACKLIGHT_TurnOn();
            DrawCW();
        }
        BACKLIGHT_Update();
        if (gNextTimeslice_500ms) {
            gNextTimeslice_500ms = false;
            bool low = gLowBattery;
            APP_ModalBatteryTick(true);
            if (low != gLowBattery) cw.dirty = true;
        }
    }
    AUDIO_AudioPathOff();
    BK4819_WriteRegister(0x70, 0);
    BK4819_WriteRegister(0x30, 0);
    if (gReducedService) {
        // Shutdown already disabled the receiver. Keep inputs captured.
        released = 0;
        while (released < 3) {
            uint32_t now = SCHEDULER_GetTicks10ms();
            if (now == last) continue;
            last = now;
            released = GPIO_IsPttPressed() || KEYBOARD_Poll() != KEY_INVALID ? 0 : released + 1;
        }
    } else {
        for (unsigned i=sizeof regs; i; i--) BK4819_WriteRegister(regs[i-1], saved[i-1]);
        gEnableSpeaker = speaker;
        if (speaker) AUDIO_AudioPathOn();
        if (light) BACKLIGHT_TurnOn(); else BACKLIGHT_TurnOff();
        gBacklightCountdown_500ms = countdown;
        MDC1200_AppTick10ms();
    }
    gPttDebounceCounter = gDebounceCounter = 0;
    gKeyReading0 = gKeyReading1 = KEY_INVALID;
    gKeyBeingHeld = false;
    gUpdateStatus = gUpdateDisplay = true;
}
#endif
#endif
