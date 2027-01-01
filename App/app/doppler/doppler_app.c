/* Copyright (c) 2026 MarcBoettinger. MIT license, see LICENSE.
 * Native Dondji adaptation of the Doppler overlay application.
 */
#include "doppler_app.h"
#include "app/same/same.h"
#include "ui/status.h"
#include "ui/dualvfo_u8g2_freq.h"

#include <inttypes.h>
#include <stdio.h>
#include "external/printf/printf.h"
#include <string.h>

#include "app/chFrScanner.h"
#ifdef ENABLE_FMRADIO
#include "app/fm.h"
#endif
#include "app/mdc1200_app.h"
#include "app/scanner.h"
#include "audio.h"
#include "board.h"
#include "driver/backlight.h"
#include "driver/bk4819.h"
#include "driver/gpio.h"
#include "driver/keyboard.h"
#include "driver/st7565.h"
#include "driver/system.h"
#include "frequencies.h"
#include "functions.h"
#include "helper/battery.h"
#include "misc.h"
#include "radio.h"
#include "scheduler.h"
#include "settings.h"
#include "ui/helper.h"
#include "ui/ui.h"

#include "doppler_core.h"

#define KEY_MS        40u
#define PASS_MS      200u
#define REFRESH_MS  1000u
#define SQL_DBM     (-115)
#define TX_BITS (BK4819_REG_30_ENABLE_PA_GAIN | BK4819_REG_30_ENABLE_MIC_ADC | BK4819_REG_30_ENABLE_TX_DSP)

#ifdef ENABLE_CHINESE
#define LABEL(cn, en) (cn)
#else
#define LABEL(cn, en) (en)
#endif

bool gDopplerRequested, gWeatherRequested;

static struct {
    dop_t s;
    uint32_t tuned, riseAt, passAt, drawnAt;
    int32_t age;
    uint16_t repeatMs;
    KEY_Code_t prevKey;
    BK4819_AF_Type_t af;
    uint8_t rep, beeps, hold;
    bool noaa, live, running, ready, dirty;
} g;

static uint32_t now_ms(void)
{
    return SCHEDULER_GetTicks10ms() * 10u;
}

static void tune(uint32_t frequency)
{
    const uint16_t ctrl = BK4819_ReadRegister(BK4819_REG_30) & ~TX_BITS;
    BK4819_PickRXFilterPathBasedOnFrequency(frequency);
    BK4819_SetFrequency(frequency);
    BK4819_WriteRegister(BK4819_REG_30, 0);
    BK4819_WriteRegister(BK4819_REG_30, ctrl);
}

static void draw(const char *, uint8_t, uint8_t, uint8_t);

static void weather_tune(void)
{
    same_stop();
    tune(16240000u + weather.channel * 2500u);
    BK4819_SetAF(BK4819_AF_FM);
    same_start();
    g.live = true;
    g.dirty = true;
}

static __attribute__((noinline)) void weather_draw(void)
{
    static const char *const states[] = {
        "正在监听", "检测到同步", "正在接收", "解析失败", "接收成功"
    };
    char b[28];
    Weather *w = &weather;
    Header *h = &w->data.slot[w->data.last];
    char *p = h->text;
    char *tail = p + 13 + 7 * h->areas;
    UI_DisplayClear();
    UI_DrawPanelTitle("NOAA SAME");
    snprintf(b, sizeof(b), "CH%u", w->channel + 1);
    draw(b, 3, 15, 9);
    DualVfoU8g2_DrawMainFreqStrip(16240000u + w->channel * 2500u, 30, 18, false, NULL);
    draw("MHz", 103, 15, 9);
    for (unsigned x = 3; x < 125; x++) gFrameBuffer[2][x] |= 0x40;
    if (!h->areas) {
        draw(states[w->state], 4, 35, 12);
        draw("< > CH      EXIT", 4, 54, 9);
        return;
    }
    draw(w->data.confirmed ? "OK" : "?", 110, 33, 9);
    if (w->page) {
        snprintf(b, sizeof(b), "%.3s %.8s", p+5, tail+13);
        draw(b, 4, 33, 8);
        snprintf(b, sizeof(b), "UTC %.3s %.2s:%.2s", tail+5, tail+8, tail+10);
        draw(b, 4, 44, 8);
        snprintf(b, sizeof(b), "%u/%u %.6s", w->page, h->areas, p+6+7*w->page);
    } else {
        draw(states[w->state], 4, 32, 12);
        draw(same_event(p+9), 4, 44, 12);
        snprintf(b, sizeof(b), "%.3s", p+9);
        draw(b, 103, 45, 9);
        snprintf(b, sizeof(b), "%.6s +%.2s:%.2s", p+13, tail, tail+2);
    }
    draw(b, 4, 56, 8);
    draw("MENU", 99, 56, 8);
}

static void retune(void)
{
    const uint32_t desired = (uint32_t)((int32_t)g.s.f0 + g.s.dial + g.s.rit + 5) / 10u;
    g.live = RX_freq_check(desired) == 0;
    if (g.live && desired != g.tuned) {
        tune(desired);
        g.tuned = desired;
    }
}

static void audio(void)
{
    if (!g.live || gMute)
        g.hold = 0;
    else if (BK4819_GetRSSI_dBm() >= SQL_DBM)
        g.hold = 5u;
    else if (g.hold)
        g.hold--;

    const bool open = g.hold != 0;
    if (open != gEnableSpeaker) {
        gEnableSpeaker = open;
        if (!g.noaa) BK4819_SetAF(open ? g.af : BK4819_AF_MUTE);
        if (open)
            AUDIO_AudioPathOn();
        else
            AUDIO_AudioPathOff();
    }
}

static void pass_update(uint32_t now)
{
    dop_t *s = &g.s;
    g.age = (int32_t)(now - g.riseAt);
    BEEP_Type_t alert = BEEP_NONE;
    if (g.age >= (int32_t)((uint32_t)s->durS * 1000u)) {
        s->mode = DC_RUN;
        g.dirty = true;
        alert = BEEP_600HZ_30MS;
    } else {
        if (g.age >= 0 && !(g.beeps & 2u)) {
            g.beeps |= 2u;
            alert = BEEP_400HZ_30MS;
        } else if (g.age < 0 && g.age >= -60000 && !(g.beeps & 1u)) {
            g.beeps |= 1u;
            alert = BEEP_1KHZ_60MS_OPTIONAL;
        }
        s->vcms = dc_pass_vcms(s->emax, s->alt, s->durS, g.age < 0 ? 0u : (uint32_t)g.age, &s->recede);
        if (dc_follow(s, 0) & R_TUNE) {
            retune();
            g.dirty = true;
        }
    }
    // The local speaker tone leaves the RF PA disabled. Do not interrupt received audio for it.
    if (alert != BEEP_NONE && !gEnableSpeaker && !gMute && gEeprom.BEEP_CONTROL &&
        gCurrentFunction != FUNCTION_POWER_SAVE)
        AUDIO_PlayBeep(alert);
}

static void draw(const char *text, uint8_t x, uint8_t y, uint8_t height)
{
#ifdef ENABLE_CHINESE
    UI_PrintStringSmallAtPixel(text, x, 0, y, y + height - 1u, 0);
#else
    (void)height;
    UI_PrintStringSmallNormal(text, x, 0, (y - 8u) / 8u);
#endif
}

static void field(char *out, uint8_t slots, bool dot)
{
    for (uint8_t i = 0; i < slots; i++) {
        if (dot && i == 3u)
            *out++ = '.';
        *out++ = i < g.s.en ? (char)('0' + g.s.ed[i]) : '_';
    }
    *out = '\0';
}

static void render_setup(void)
{
    static const char *const labels[] = {
        LABEL("距升起", "RISE IN"), LABEL("时长", "DUR"), LABEL("最高仰角", "ELEV"), LABEL("高度", "ALT")
    };
    const uint32_t typed = dc_typed(&g.s);
    char b[20];

    UI_DrawPanelTitle("PASS SETUP");
    draw("MENU          EXIT", 1, 56, 8);
    for (uint8_t n = 0; n < 4u; n++) {
        const bool editing = n == g.s.pf;
        const uint8_t y = 8u + n * 12u;
        draw(labels[n], 7, y, 12);
        if (editing)
            draw(">", 0, y, 10);
        if (n == 0) {
            const uint32_t sec = editing && g.s.en ? dc_hms(typed) : g.s.riseS;
            snprintf(b, sizeof(b), "%" PRIu32 ":%02" PRIu32 ":%02" PRIu32,
                     sec / 3600u, sec / 60u % 60u, sec % 60u);
        } else {
            const uint32_t value = n == 1 ? g.s.durS / 60u : n == 2 ? g.s.emax : g.s.alt;
            const char *suffix = n == 1 ? " min" : n == 2 ? " deg" : " km";
            snprintf(b, sizeof(b), "%" PRIu32 "%s", editing && g.s.en ? typed : value, suffix);
        }
        draw(b, 64, y, 11);
    }
}

static __attribute__((noinline)) void render(void)
{
    const dop_t *s = &g.s;
    char b[26], typed[10];
    UI_DisplayClear();
    if (s->mode == DC_PSET) {
        render_setup();
        return;
    }

    const char *direction = s->recede ? LABEL("远离", "RECD") : LABEL("接近", "APPR");
    if (s->mode == DC_PASS) {
        const uint32_t sec = g.age < 0 ? (uint32_t)(999 - g.age) / 1000u : (uint32_t)g.age / 1000u;
        snprintf(b, sizeof(b), "%s%" PRIu32 ":%02" PRIu32 ":%02" PRIu32,
                 g.age < 0 ? "T-" : "P ", sec / 3600u,
                 sec / 60u % 60u, sec % 60u);
        UI_DrawPanelTitle(b);
        if (g.age < 0)
            direction = LABEL("等待", "WAIT");
    } else {
        UI_DrawPanelTitle("DOPPLER");
    }
    // u8g2 uses body-relative baselines. draw() uses absolute LCD pixels.
    draw("RX", 2, 15, 9);
    DualVfoU8g2_DrawMainFreqStrip(g.tuned, 19, 18, false, NULL);
    draw(g.live ? direction : LABEL("模拟", "SIM"), 100, 17, 12);

    const int32_t delta = dc_delta(s->f0, s->vcms, s->recede);
    const int32_t err = g.live ? (int32_t)(g.tuned * 10u) - (int32_t)s->f0 - delta : dc_err(s);
    const uint8_t quality = dc_quality(err);
    for (uint8_t i = 0; i < 4u; i++)
        memset(&gFrameBuffer[0][100u + i * 7u], i < quality ? 0xFFu << (6u - 2u * i) : 0x80u, 5);

    if (s->mode == DC_EDF) {
        field(typed, 8, true);
        snprintf(b, sizeof(b), "F0 %s MHz", typed);
    } else {
        snprintf(b, sizeof(b), "F0 %" PRIu32 ".%06" PRIu32 " MHz", s->f0 / 1000000u, s->f0 % 1000000u);
    }
    draw(b, 2, 32, 7);

    const char *unit = s->unit_ms ? "m/s" : "km/h";
    if (s->mode == DC_EDV) {
        field(typed, 5, false);
        snprintf(b, sizeof(b), "V %s %s", typed, unit);
    } else {
        snprintf(b, sizeof(b), "V %c%" PRIu32 " %s", s->recede ? '-' : '+', dc_vshow(s), unit);
    }
    draw(b, 2, 40, 7);

    snprintf(b, sizeof(b), "%+" PRId32 "Hz E%+" PRId32, delta, err);
    draw(b, 2, 48, 7);

    const int32_t marker = dc_clamp(-err / 50, 58);
    for (uint8_t i = 4; i < 124; i++)
        gFrameBuffer[2][i] |= 0x40u;
    gFrameBuffer[2][64] |= 0xE0u;
    for (int32_t i = 62 + marker; i <= 66 + marker; i++)
        gFrameBuffer[2][i] |= 0xE0u;

    snprintf(b, sizeof(b), "S%u T%u R%+d", dc_step[s->step], dc_half[s->tol], s->rit);
    draw(b, 2, 56, 7);
}

static void act(KEY_Code_t key, uint32_t now)
{
    const int8_t dir = key == KEY_UP ? 1 : key == KEY_DOWN ? -1 : 0;
    if (g.noaa) {
        if (key == KEY_EXIT) g.running = false;
        if (dir) {
            weather.channel = (weather.channel + 7 + dir) % 7;
            weather_tune();
        }
        if (key == KEY_MENU) {
            if (++weather.page > weather.data.slot[weather.data.last].areas) weather.page = 0;
            g.dirty = true;
        }
        return;
    }
    const uint8_t r = dc_key(&g.s, key, dir, g.rep);
    if (r & R_EXIT)
        g.running = false;
    if (r & R_TUNE)
        retune();
    if (r & R_START) {
        g.riseAt = now + g.s.riseS * 1000u;
        g.beeps = 0;
    }
    if (r & R_PEAK)
        g.riseAt = now - (uint32_t)g.s.durS * 500u;
    if (r & (R_START | R_PEAK)) {
        g.passAt = now;
        pass_update(now);
    }
    g.dirty |= r != 0;
}

static void poll_key(uint32_t now)
{
    // PTT takes precedence over the keypad, even for two keys held together.
    const KEY_Code_t key = GPIO_IsPttPressed() ? KEY_PTT : KEYBOARD_Poll();
    if (key == KEY_INVALID) {
        g.ready = true;
    } else if (g.ready && key != g.prevKey) {
        BACKLIGHT_TurnOn();
        g.rep = 0;
        g.repeatMs = 260u;
        if (key != KEY_PTT)
            act(key, now);
    } else if (g.ready && (key == KEY_UP || key == KEY_DOWN ||
               ((g.s.mode == DC_RUN || g.s.mode == DC_PASS) && (key == KEY_1 || key == KEY_3)))) {
        if (g.repeatMs > KEY_MS) {
            g.repeatMs -= KEY_MS;
        } else {
            if (g.rep < 255u)
                g.rep++;
            act(key, now);
            g.repeatMs = 80u;
        }
    }
    g.prevKey = key;
}

/* Run in foreground. Four seconds covers even a maximum-length header.
 * A low battery warning bypasses deferral. Keep the 500 ms service independent. */
static void weather_battery(uint32_t now)
{
    if (!weather.af.pending) return;
    if (!gLowBattery && now - weather.batteryDue < 4000u &&
        (weather.state == SYNC || weather.state == RECEIVE ||
         weather.af.head != weather.af.tail)) return;
    weather.af.pending = false;
    uint32_t start = same_us();
    same_adc(false);
    same_gap();
    weather.af.measuring = weather.af.lastSampleUs != 0;
    uint16_t dummy;
    BOARD_ADC_GetBatteryInfo(&dummy, &gBatteryCurrent);
    BOARD_ADC_GetBatteryInfo(&gBatteryVoltages[gBatteryVoltageIndex], &gBatteryCurrent);
    gBatteryVoltageIndex = (gBatteryVoltageIndex + 1u) & 3u;
    same_adc(true);
    weather.af.pauseUs = same_us() - start;
    weather.af.pauses++;
    g.dirty = true;
}

void APP_ModalBatteryTick(bool local)
{
    if ((++gBatteryCheckCounter & 1u) == 0) {
        if (!gBatteryUpdatePaused && gBatteryUpdateDelayCountdown == 0) {
            if (!local && g.noaa) {
                if (!weather.af.pending) {
                    weather.batteryDue = now_ms();
                    weather.af.pending = true;
                }
                weather_battery(now_ms());
            } else {
                BOARD_ADC_GetBatteryInfo(&gBatteryVoltages[gBatteryVoltageIndex], &gBatteryCurrent);
                gBatteryVoltageIndex = (gBatteryVoltageIndex + 1u) & 3u;
            }
        }
        if (gBatteryUpdateDelayCountdown)
            gBatteryUpdateDelayCountdown--;
        BATTERY_GetReadings(true);
    }
    // Beeps use TX DSP even with PA off. Keep blink/shutdown but leave SAME running.
    BATTERY_Service500ms(!local && !g.noaa);
    // The warning beep leaves the AF muted even when the modal squelch is still open.
    if (!local && !g.noaa && gLowBattery && !gLowBatteryConfirmed && gEnableSpeaker && !gReducedService)
        BK4819_SetAF(g.af);
    if (gBacklightCountdown_500ms && --gBacklightCountdown_500ms == 0)
        BACKLIGHT_TurnOff();
}

// Keep the modal receiver's stack frame out of the main loop under LTO.
__attribute__((noinline)) void APP_RunReceiver(bool noaa)
{
#ifdef ENABLE_FMRADIO
    if (gFmRadioMode)
        return;
#endif
    if (gCurrentFunction == FUNCTION_TRANSMIT || gPttIsPressed || GPIO_IsPttPressed() ||
        gDualPttTxVfo != UINT8_MAX || SerialConfigInProgress() ||
        gScanStateDir != SCAN_OFF || gCssBackgroundScan || SCANNER_IsScanning() || gReducedService)
        return;

    const uint16_t savedCtrl = BK4819_ReadRegister(BK4819_REG_30);
    if ((savedCtrl & TX_BITS) || (noaa && (BK4819_ReadRegister(0x59) & 0x800)))
        return;

    const uint16_t savedPower = BK4819_ReadRegister(BK4819_REG_37);
    const uint16_t savedAF = BK4819_ReadRegister(BK4819_REG_47);
    const uint16_t savedGpio = BK4819_ReadRegister(BK4819_REG_33);
    const uint16_t savedMute = BK4819_ReadRegister(BK4819_REG_50);
    const uint16_t savedTone = BK4819_ReadRegister(BK4819_REG_70);
    const uint32_t savedFreq = (uint32_t)BK4819_ReadRegister(BK4819_REG_38) |
                               (uint32_t)BK4819_ReadRegister(BK4819_REG_39) << 16;
    const bool savedSpeaker = gEnableSpeaker;
    const ModulationMode_t modulation = noaa ? MODULATION_FM : gRxVfo->Modulation;

    // Preserve the demodulator registers touched by RADIO_ApplyDemodulator.
    // REG_47 (AF output) is saved separately with the receiver state.
    static const uint8_t demodRegisters[] = {
        0x2A, 0x2B, 0x2F, 0x31, 0x3D, 0x42, 0x43, 0x48, 0x54, 0x55, 0x73,
#ifdef ENABLE_BYP_RAW_DEMODULATORS
        0x7E,
#endif
    };
    uint16_t savedDemod[ARRAY_SIZE(demodRegisters)];
    for (unsigned i = 0; i < ARRAY_SIZE(demodRegisters); i++)
        savedDemod[i] = BK4819_ReadRegister(demodRegisters[i]);

    memset(&g, 0, sizeof(g));
    g.noaa = noaa;
    g.tuned = savedFreq;
    g.s.f0 = gRxVfo->pRX->Frequency * 10u;
    g.s.vcms = 700000u;
    g.s.unit_ms = 1;
    g.s.step = 1;
    g.s.durS = 600u;
    g.s.emax = 40;
    g.s.alt = 420;
    g.s.tol = modulation == MODULATION_FM ? 0 : modulation == MODULATION_AM ? 1 : 2;
    g.af = modulation == MODULATION_USB ? BK4819_AF_BASEBAND2 : BK4819_AF_FM;
    g.running = true;
    g.dirty = true;

    // The regular main loop (PTT, side-key PTT, VOX, UART writes and VFO saves) stays
    // suspended while this mode owns the receiver. Only the PA-off state is written.
    MDC1200_AppDisableRx();
    AUDIO_AudioPathOff();
    gEnableSpeaker = false;
    BK4819_ToggleGpioOut(BK4819_GPIO1_PIN29_PA_ENABLE, false);
    BK4819_ToggleGpioOut(BK4819_GPIO0_PIN28_RX_ENABLE, true);
    BK4819_RX_TurnOn();
    RADIO_ApplyDemodulator(modulation, gRxVfo);
    BK4819_SetAF(BK4819_AF_MUTE);
    if (noaa) {
        weather.channel = 0;
        BK4819_SetFilterBandwidth(BK4819_FILTER_BW_WIDE, false);
        weather_tune();
    } else retune();

    BACKLIGHT_TurnOn();
    memset(gStatusLine, 0, sizeof(gStatusLine));
    ST7565_BlitStatusLine();
    uint32_t keyAt = now_ms() - KEY_MS;
    while (g.running && !gReducedService) {
        uint32_t now = now_ms();
        if (noaa) {
            if (same_poll(now)) g.dirty = true;
            weather_battery(now);
        }
        if (now - keyAt >= KEY_MS) {
            keyAt = now;
            poll_key(now);
            if (!g.running)
                break;
            audio();
        }
        if (g.s.mode == DC_PASS && now - g.passAt >= PASS_MS) {
            g.passAt = now;
            pass_update(now);
        }
        if (g.dirty || now - g.drawnAt >= REFRESH_MS) {
            if (noaa) weather_draw(); else render();
            ST7565_BlitFullScreen();
            g.dirty = false;
            g.drawnAt = now;
        }
        if (gNextTimeslice) {
            gNextTimeslice = false;
            BACKLIGHT_Update();
        }
        if (gNextTimeslice_500ms) {
            gNextTimeslice_500ms = false;
            APP_ModalBatteryTick(false);
        }
        SYSTEM_DelayMs(2);
    }

    AUDIO_AudioPathOff();
    gEnableSpeaker = false;
    // Match the normal PTT debounce window before releasing the modal input lock.
    for (uint8_t released = 0; released < 3u && !gReducedService;) {
        SYSTEM_DelayMs(10);
        if (GPIO_IsPttPressed() || KEYBOARD_Poll() != KEY_INVALID)
            released = 0;
        else
            released++;
        if (gNextTimeslice_500ms) {
            gNextTimeslice_500ms = false;
            APP_ModalBatteryTick(false);
        }
    }
    gPttDebounceCounter = 0;
    gKeyReading0 = gKeyReading1 = KEY_INVALID;
    gDebounceCounter = 0;
    gKeyBeingHeld = false;

    AUDIO_AudioPathOff();
    BK4819_WriteRegister(BK4819_REG_30, 0);
    if (noaa) {
        same_stop();
        memset(&receiverScratch, 0, sizeof(receiverScratch));

    }
    BK4819_SetFrequency(savedFreq);
    BK4819_ToggleGpioOut(BK4819_GPIO4_PIN32_VHF_LNA, (savedGpio & (0x40u >> BK4819_GPIO4_PIN32_VHF_LNA)) != 0);
    BK4819_ToggleGpioOut(BK4819_GPIO3_PIN31_UHF_LNA, (savedGpio & (0x40u >> BK4819_GPIO3_PIN31_UHF_LNA)) != 0);
    for (unsigned i = 0; i < ARRAY_SIZE(demodRegisters); i++)
        BK4819_WriteRegister(demodRegisters[i], savedDemod[i]);
    BK4819_WriteRegister(BK4819_REG_47, savedAF);
    BK4819_WriteRegister(BK4819_REG_50, savedMute);
    BK4819_WriteRegister(BK4819_REG_70, savedTone);
    gEnableSpeaker = savedSpeaker && !gReducedService;
    if (!gReducedService) {
        BK4819_ToggleGpioOut(BK4819_GPIO0_PIN28_RX_ENABLE, (savedGpio & 0x40u) != 0);
        BK4819_WriteRegister(BK4819_REG_37, savedPower);
        BK4819_WriteRegister(BK4819_REG_30, savedCtrl);
    }
    if (gEnableSpeaker)
        AUDIO_AudioPathOn();
    gUpdateStatus = gUpdateDisplay = true;
}
