#pragma once
#include <stdint.h>
#include <stdbool.h>

// 13 prefix + 31 * 7 locations including delimiter + 22 suffix.
typedef struct {
    char text[253];
    uint8_t areas;
} Header;

typedef struct {
    Header slot[3];
    uint32_t first;
    uint8_t last, next, used;
    bool confirmed, pair;
} Same;

enum Result { LISTEN, SYNC, RECEIVE, ERROR_FRAME, ACCEPT };
enum Result same_byte(Same *s, uint8_t c, uint32_t now);
const char *same_event(const char *code);

typedef struct {
    Same data;
    uint32_t since, batteryDue;
    uint8_t state, channel, page;
    struct {
        int16_t window[24];
        int32_t iq[4];
        uint32_t bits;
        uint8_t pos, phase, prev;
        volatile uint8_t count;
        volatile uint8_t head, tail;
        uint8_t settle;
        volatile uint32_t pauseUs, missed, totalMissed, pauses;
        volatile uint32_t lastSampleUs, gapUs;
        volatile bool measuring;
        bool pending;
        volatile uint8_t raw[64];
        volatile uint32_t samples, preambles, valid, errors;
        volatile bool overflow, active;
    } af;
} Weather;

// The two modal receivers never execute concurrently. Both initialize on entry.
typedef union {
    Weather wx;
    uint8_t waterfall[128][8];
} ReceiverScratch;
extern ReceiverScratch receiverScratch;
#define weather (receiverScratch.wx)
void same_start(void);
bool same_poll(uint32_t now);
void same_stop(void);
void same_sample(int32_t adc);
void same_adc(bool enable);
void same_gap(void);
uint32_t same_us(void);
