/* Host test of the native mode. The GPIO and timer replace the device registers.
 * Storage and transmit functions are deliberately absent from the test link.
 */
#include <assert.h>
#include <stdbool.h>
#include <stdint.h>

#define DRIVER_GPIO_H
static bool GPIO_IsPttPressed(void);
static void GPIO_EnableAudioPath(void);
static void GPIO_DisableAudioPath(void);
#define _SCHEDULER_H
uint32_t SCHEDULER_GetTicks10ms(void);

#include "../doppler_app.c"

EEPROM_Config_t gEeprom;
VFO_Info_t *gRxVfo;
FUNCTION_Type_t gCurrentFunction;
KEY_Code_t gKeyReading0, gKeyReading1;
uint16_t gDebounceCounter, gBacklightCountdown_500ms, gBatteryCheckCounter;
uint16_t gBatteryVoltages[4], gBatteryCurrent, gBatteryUpdateDelayCountdown;
uint8_t gPttDebounceCounter, gReducedService, gUpdateStatus, gBatteryVoltageIndex;
uint8_t gSetting_F_LOCK;
uint8_t gDualPttTxVfo = UINT8_MAX;
int8_t gScanStateDir;
bool gCssBackgroundScan, gPttIsPressed, gKeyBeingHeld, gEnableSpeaker;
bool gUpdateDisplay, gMute, gBatteryUpdatePaused, gFmRadioMode;
bool gSetting_350EN, gLowBattery, gLowBatteryConfirmed;
volatile bool gNextTimeslice, gNextTimeslice_500ms;
volatile uint8_t gSerialConfigCountDown_500ms;
uint8_t gFrameBuffer[FRAME_LINES][LCD_WIDTH], gStatusLine[LCD_WIDTH];

static uint16_t regs[128];
static uint32_t fakeMs, hardwareFrequency, filterFrequency;
static unsigned int retunes, alerts, audioChanges, samples, demodApplications;
static bool scriptedKeys, heldPtt, speaker, batteryShutdown;
static int16_t rssi = -120;

static bool GPIO_IsPttPressed(void)
{
    return heldPtt || (scriptedKeys && ((fakeMs >= 80u && fakeMs < 230u) ||
                                       (fakeMs >= 495u && fakeMs < 680u)));
}
static void GPIO_EnableAudioPath(void) { speaker = true; ++audioChanges; }
static void GPIO_DisableAudioPath(void) { speaker = false; ++audioChanges; }
uint32_t SCHEDULER_GetTicks10ms(void) { return fakeMs / 10u; }

KEY_Code_t KEYBOARD_Poll(void)
{
    if (!scriptedKeys)
        return KEY_INVALID;
    if (fakeMs < 60u)
        return KEY_0;
    if (fakeMs >= 100u && fakeMs < 200u)
        return KEY_4; // PTT takes precedence and setup must stay closed.
    if (fakeMs >= 275u && fakeMs < 370u)
        return KEY_UP;
    if (fakeMs >= 470u && fakeMs < 540u)
        return KEY_EXIT;
    return KEY_INVALID;
}

bool SCANNER_IsScanning(void) { return false; }
static unsigned stops;
void MDC1200_AppDisableRx(void) { stops++; }
void UI_DrawPanelTitle(const char *s) { assert(strlen(s) <= 11); }
void DualVfoU8g2_DrawMainFreqStrip(uint32_t f, uint8_t x, uint8_t y, bool broadcast, const char *input)
{
    assert(f && x < LCD_WIDTH && y < LCD_HEIGHT && !broadcast && !input);
}
void BK4819_SetFilterBandwidth(BK4819_FilterBandwidth_t bw, bool weak)
{
    assert(bw == BK4819_FILTER_BW_WIDE && !weak);
    regs[0x43] = 0x3028;
}
void BACKLIGHT_TurnOn(void) {}
void BACKLIGHT_TurnOff(void) {}
void BACKLIGHT_Update(void) {}
void BATTERY_GetReadings(bool show) { (void)show; }
void BATTERY_Service500ms(bool audible)
{
    assert(audible == !g.noaa);
    if (audible && gLowBattery && !gLowBatteryConfirmed)
        BK4819_SetAF(BK4819_AF_MUTE);
    if (batteryShutdown)
        gReducedService = true;
}
void ST7565_BlitStatusLine(void) {}
void ST7565_BlitFullScreen(void)
{
    assert(demodApplications == 1);
    assert((regs[BK4819_REG_31] & 1u) == (!g.noaa && gRxVfo->Modulation == MODULATION_AM));
}
void UI_DisplayClear(void) { memset(gFrameBuffer, 0, sizeof(gFrameBuffer)); }
void UI_PrintStringSmallAtPixel(const char *text, uint8_t x, uint8_t end,
                               uint8_t y, uint8_t bottom, uint8_t latin)
{
    (void)text;
    (void)end;
    (void)latin;
    assert(x < LCD_WIDTH && y >= 8u && bottom < LCD_HEIGHT);
}
void BOARD_ADC_GetBatteryInfo(uint16_t *voltage, uint16_t *current)
{
    *voltage = *current = 0;
    ++samples;
}
void SYSTEM_DelayMs(uint32_t ms)
{
    const uint32_t previous = fakeMs;
    fakeMs += ms;
    gNextTimeslice |= fakeMs / 10u != previous / 10u;
    gNextTimeslice_500ms |= fakeMs / 500u != previous / 500u;
    assert(fakeMs < 1000u); // Modal keyboard script must return.
}
void AUDIO_PlayBeep(BEEP_Type_t beep)
{
    assert(beep != BEEP_NONE && !speaker && !(regs[BK4819_REG_33] & 0x20u));
    ++alerts;
}
uint16_t BK4819_ReadRegister(BK4819_REGISTER_t reg) { return regs[reg]; }
void BK4819_WriteRegister(BK4819_REGISTER_t reg, uint16_t value)
{
    if (reg == BK4819_REG_30)
        assert((value & TX_BITS) == 0);
    if (reg == 0x59) assert(!(value & 0x800));
    regs[reg] = value;
}
void BK4819_ToggleGpioOut(BK4819_GPIO_PIN_t pin, bool on)
{
    const uint16_t mask = 0x40u >> pin;
    assert(pin != BK4819_GPIO1_PIN29_PA_ENABLE || !on);
    regs[BK4819_REG_33] = (regs[BK4819_REG_33] & ~mask) | (on ? mask : 0u);
}
void BK4819_RX_TurnOn(void)
{
    BK4819_WriteRegister(BK4819_REG_37, 0x9F1F);
    BK4819_WriteRegister(BK4819_REG_30, 0xBFF1);
}
void BK4819_SetAF(BK4819_AF_Type_t af) { regs[BK4819_REG_47] = (6u << 12) | (af << 8) | (1u << 6); }
void RADIO_ApplyDemodulator(ModulationMode_t modulation, const VFO_Info_t *vfo)
{
    assert(vfo == gRxVfo && modulation == (g.noaa ? MODULATION_FM : vfo->Modulation) && !speaker);
    ++demodApplications;
    const uint8_t affected[] = {0x2A, 0x2B, 0x2F, 0x31, 0x3D, 0x42, 0x43, 0x48, 0x54, 0x55, 0x73, 0x47};
    for (unsigned int i = 0; i < ARRAY_SIZE(affected); i++)
        regs[affected[i]] ^= 0x0F0Fu;
    regs[BK4819_REG_31] = (regs[BK4819_REG_31] & ~1u) | (modulation == MODULATION_AM);
}
int16_t BK4819_GetRSSI_dBm(void) { return rssi; }
void BK4819_PickRXFilterPathBasedOnFrequency(uint32_t frequency)
{
    filterFrequency = frequency;
    BK4819_ToggleGpioOut(BK4819_GPIO4_PIN32_VHF_LNA, frequency < 28000000u);
    BK4819_ToggleGpioOut(BK4819_GPIO3_PIN31_UHF_LNA, frequency >= 28000000u);
}
void BK4819_SetFrequency(uint32_t frequency)
{
    hardwareFrequency = frequency;
    regs[BK4819_REG_38] = (uint16_t)frequency;
    regs[BK4819_REG_39] = (uint16_t)(frequency >> 16);
    ++retunes;
}
static void test_modal(ModulationMode_t modulation, bool noaa)
{
    gRxVfo = &gEeprom.VfoInfo[0];
    gRxVfo->pRX = &gRxVfo->freq_config_RX;
    gRxVfo->pRX->Frequency = 14580000u;
    gRxVfo->Modulation = modulation;
    fakeMs = samples = demodApplications = 0;
    // Start with the opposite demodulator state to model entry before squelch opens.
    regs[BK4819_REG_31] = modulation != MODULATION_AM;
    gEeprom.FreqChannel[0] = 201;
    gEeprom.mdc_id_rx = noaa;
    gCurrentFunction = FUNCTION_FOREGROUND;
    gScanStateDir = SCAN_OFF;
    BK4819_SetFrequency(14580000u);
    regs[BK4819_REG_30] = 0xBFF1;
    regs[BK4819_REG_33] = 0x9044;
    regs[BK4819_REG_37] = 0x9F1F;
    regs[BK4819_REG_47] = 0x6140;
    regs[BK4819_REG_50] = 0x3B18;
    regs[BK4819_REG_70] = 0x00A0;
    stops = 0;
    regs[0x3f] = 0x902;
    for (unsigned i = 0x58; i <= 0x5e; i++) regs[i] = i;
    regs[0x72] = 12388;
    uint16_t original[128];
    memcpy(original, regs, sizeof(original));
    const EEPROM_Config_t eeprom = gEeprom;

    retunes = 0;
    heldPtt = true;
    APP_RunReceiver(noaa);
    heldPtt = false;
    gCurrentFunction = FUNCTION_TRANSMIT;
    APP_RunReceiver(noaa);
    gCurrentFunction = FUNCTION_FOREGROUND;
    gFmRadioMode = true;
    APP_RunReceiver(noaa);
    gFmRadioMode = false;
    assert(retunes == 0 && demodApplications == 0);

    gBatteryCheckCounter = 1;
    scriptedKeys = true;
    APP_RunReceiver(noaa);
    scriptedKeys = false;
    assert(stops == 1);
    assert(gEeprom.mdc_id_rx == noaa);
    assert(fakeMs >= 700u && samples == (noaa ? 2u : 1u)); // A held PTT stays isolated while battery service runs.
    if (!noaa) assert(g.s.mode == DC_RUN && g.s.dial == 100);
    else assert(filterFrequency == 16242500u);
    assert(retunes == (noaa ? 3u : 2u) && hardwareFrequency == 14580000u && demodApplications == 1);
    assert(memcmp(original, regs, sizeof(original)) == 0);
    assert(memcmp(&eeprom, &gEeprom, sizeof(gEeprom)) == 0);
    assert(!speaker && !gEnableSpeaker && gUpdateStatus && gUpdateDisplay);
    assert(gPttDebounceCounter == 0 && gKeyReading0 == KEY_INVALID && gKeyReading1 == KEY_INVALID);
}

static void test_weather_pages(void)
{
    g.noaa = true;
    weather_tune();
    for (unsigned i = 0; i < 7; i++) {
        assert(hardwareFrequency == 16240000u + i * 2500u);
        act(KEY_UP, 0);
    }
    assert(weather.channel == 0);
    act(KEY_DOWN, 0);
    assert(weather.channel == 6);
    const char *msg = "ZCZC-WXR-TOR-006001-006002+0030-1232323-KABC/FM -";
    while (*msg) weather.state = same_byte(&weather.data, *msg++, 1);
    assert(weather.state == ACCEPT);
    for (unsigned i = 0; i < 3; i++) {
        assert(weather.page == i);
        weather_draw();
        act(KEY_MENU, 2);
    }
    assert(weather.page == 0);
    act(KEY_SIDE1, 3);
    act(KEY_SIDE2, 4);
    assert(weather.channel == 6 && weather.af.active);
    for (int state = SYNC; state <= RECEIVE; state++) {
        weather.state = state;
        weather.af.pending = true;
        weather.batteryDue = 100;
        weather_battery(4099);
        assert(weather.af.pending);
        weather_battery(4100);
        assert(!weather.af.pending && weather.af.active && weather.state == ERROR_FRAME);
        assert(weather.af.settle == 2 && weather.data.slot[weather.data.last].areas == 2);
    }
    g.noaa = false;
}

static void test_pass(uint32_t carrier, uint8_t mode)
{
    memset(&g, 0, sizeof(g));
    g.s.f0 = carrier;
    g.s.durS = 660;
    g.s.emax = 35;
    g.s.alt = 420;
    g.s.tol = mode;
    g.s.mode = DC_PASS;
    g.tuned = carrier / 10u;
    g.riseAt = UINT32_MAX - 299u;
    gEeprom.BEEP_CONTROL = true;
    retunes = alerts = 0;
    pass_update(g.riseAt - 61000u);
    assert(g.age == -61000 && !g.s.recede && alerts == 0);
    pass_update(g.riseAt - 60000u);
    pass_update(g.riseAt - 200u);
    assert(alerts == 1 && retunes == 1);
    int32_t lastHz = INT32_MAX;
    uint32_t lastTuneAt = 0;
    uint32_t shortest = UINT32_MAX;
    int32_t maxError = 0;
    for (uint32_t age = 0; age < 660000u; age += PASS_MS) {
        const unsigned int before = retunes;
        const uint32_t lastFreq = g.tuned;
        pass_update(g.riseAt + age);
        const int32_t shift = dc_delta(carrier, g.s.vcms, g.s.recede);
        assert(shift <= lastHz);
        assert(g.tuned <= lastFreq);
        assert(g.s.recede == (age > 330000u));
        assert(shift == 0 || (shift > 0) == (age < 330000u));
        if (retunes != before) {
            const int32_t oldError = shift - ((int32_t)lastFreq * 10 - (int32_t)carrier);
            assert(retunes - before == 1 && oldError <= -(int32_t)dc_half[mode] + 5);
            if (lastTuneAt && age - lastTuneAt < shortest)
                shortest = age - lastTuneAt;
            lastTuneAt = age;
        }
        lastHz = shift;
        const int32_t error = (int32_t)dc_abs((int32_t)g.tuned * 10 - (int32_t)carrier - shift);
        if (error > maxError)
            maxError = error;
        assert(error <= (int32_t)dc_half[mode] + 5);
    }
    pass_update(g.riseAt + 660000u);
    assert(g.s.mode == DC_RUN && g.s.recede && alerts == 3 && shortest >= PASS_MS);
    static const unsigned int expected[2][3] = {{7, 14, 107}, {21, 41, 297}};
    assert(retunes == expected[carrier == 437800000u][mode]);
    printf("%" PRIu32 " Hz, tolerance %u Hz: %u PLL retunes, worst %" PRId32
           " Hz, min interval %" PRIu32 " ms\n", carrier, dc_half[mode], retunes, maxError, shortest);
}

static void test_frequency_and_audio(void)
{
    g.s.f0 = 437800000u;
    g.s.dial = 0;
    g.s.rit = 0;
    g.tuned = 14580000u;
    retunes = 0;
    retune();
    assert(g.live && g.tuned == 43780000u && filterFrequency == 43780000u && retunes == 1);
    g.s.dial = 4;
    retune();
    assert(retunes == 1); // Same 10 Hz synthesizer step.
    g.s.f0 = 630000000u;
    retune();
    assert(!g.live && g.tuned == 43780000u && retunes == 1);
    g.s.f0 = 760000000u;
    g.s.dial = -6;
    retune();
    assert(!g.live && retunes == 1);
    g.s.dial = 0;
    retune();
    assert(g.live && g.tuned == 76000000u && retunes == 2);

    rssi = -100;
    audioChanges = 0;
    audio();
    assert(audioChanges == 1 && speaker);
    g.af = BK4819_AF_BASEBAND2;
    gLowBattery = true;
    APP_ModalBatteryTick(false);
    assert(speaker && audioChanges == 1);
    assert(((regs[BK4819_REG_47] >> 8) & 0xFu) == g.af);
    batteryShutdown = true;
    APP_ModalBatteryTick(false);
    assert(gReducedService && ((regs[BK4819_REG_47] >> 8) & 0xFu) == BK4819_AF_MUTE);
    batteryShutdown = gLowBattery = false;
    gReducedService = 0;
    rssi = -120;
    for (unsigned int i = 0; i < 4; i++)
        audio();
    assert(speaker && audioChanges == 1); // RSSI dip does not cycle the speaker.
    audio();
    assert(!speaker && audioChanges == 2);

    g.s.mode = DC_PASS;
    g.s.durS = 5940;
    g.riseAt = (UINT32_MAX - 5u) + 359999000u;
    pass_update(UINT32_MAX - 5u);
    assert(g.age == -359999000 && !g.s.recede);
    act(KEY_8, 123u);
    assert(g.age == 2970000 && g.s.vcms == 0);
}

static void test_rx_limits(void)
{
    assert(RX_freq_check(1799999u) != 0 && RX_freq_check(1800000u) == 0);
    assert(RX_freq_check(62999999u) == 0 && RX_freq_check(63000000u) != 0);
    assert(RX_freq_check(75999999u) != 0 && RX_freq_check(76000000u) == 0);
    assert(RX_freq_check(83999999u) == 0 && RX_freq_check(84000000u) == 0);
    assert(RX_freq_check(130000000u) == 0 && RX_freq_check(130000001u) != 0);
    assert(FREQUENCY_GetBand(76000000u) == BAND7_470MHz);
    // The 15 kHz step can otherwise round down into the gap on a VFO reload.
    assert(FREQUENCY_RoundToStep(76000000u, 1500u) < 76000000u);
    assert(FREQUENCY_RoundRxToStep(76000000u, 1500u) == 76000000u);
    assert(FREQUENCY_RoundRxToStep(130000000u, 3000u) == 130000000u);
    gSetting_F_LOCK = F_LOCK_NONE;
    assert(TX_freq_check(76000000u) != 0 && TX_freq_check(83999999u) != 0);
    assert(TX_freq_check(84000000u) == 0 && TX_freq_check(130000000u) != 0);
}

int main(void)
{
    test_rx_limits();
    test_modal(MODULATION_AM, true);
    test_modal(MODULATION_AM, false);
    test_modal(MODULATION_FM, false);
    test_modal(MODULATION_USB, false);
    test_weather_pages();
    for (uint8_t mode = 0; mode < 3; mode++) {
        test_pass(145800000u, mode);
        test_pass(437800000u, mode);
    }
    test_frequency_and_audio();
    puts("Native RX, PTT isolation, register restore, countdown wrap and audio hold checks passed.");
    return 0;
}

// Console sink for the same formatter used by the firmware.
void _putchar(char c) { putchar(c); }
