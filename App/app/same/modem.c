#include "same.h"
#include <string.h>
#include <stddef.h>
#ifndef ENABLE_SPECTRUM
ReceiverScratch receiverScratch;
#endif
#ifndef __arm__
uint32_t same_us(void) { return 0; }
void same_adc(bool enable) { weather.af.active = enable; }
#endif
_Static_assert(sizeof(Weather) <= 1024, "shared waterfall buffer");
#define A weather.af

/* Sliding one-symbol DFT. Bins 4 and 3 have zero DC response.
 * 24 * 4095 * 32 >> 8 fits 14 bits, including the initial transient. */
static int32_t energy(int32_t *q)
{
    int32_t i = q[0] >> 8, j = q[1] >> 8;
    return i*i + j*j;
}

void same_sample(int32_t adc)
{
    static const int8_t cos6[] = {32,16,-16,-32,-16,16};
    static const int8_t sin6[] = {0,28,28,0,-28,-28};
    static const int8_t cos8[] = {32,23,0,-23,-32,-23,0,23};
    unsigned p = A.pos;
    A.samples++;
    if (A.settle) {
        A.settle--;
        return;
    }
    if (A.measuring) {
        A.gapUs = same_us() - A.lastSampleUs;
        /* Elapsed EOC-to-EOC slots minus the returning sample. */
        unsigned slots = (A.gapUs + 40u) / 80u;
        A.missed = slots > 3 ? slots - 1 : 2;
        A.totalMissed += A.missed;
        A.measuring = false;
    }
    A.lastSampleUs = same_us();
    int32_t delta = adc - A.window[p];
    A.window[p] = adc;
    A.pos = p == 23 ? 0 : p+1;
    unsigned m = p % 6;
    A.iq[0] += delta * cos6[m];
    A.iq[1] += delta * sin6[m];
    A.iq[2] += delta * cos8[p & 7];
    A.iq[3] += delta * cos8[(p+2) & 7];
    unsigned bit = energy(A.iq) > energy(A.iq+2);
    /* Slowly pull transitions to phase zero, decide half a bit later. */
    if (bit != A.prev) {
        A.prev = bit;
        if (A.phase > 12) A.phase++;
        else if (A.phase) A.phase--;
    }
    if (++A.phase >= 24) A.phase = 0;
    if (A.phase != 12) return;
    A.bits = (A.bits >> 1) | (bit << 31);
    if (A.bits == 0xababababu) A.count = 8;
    else if (!A.count || --A.count) return;
    A.count = 8;
    unsigned next = (A.head + 1) & 63;
    if (next == A.tail) {
        A.overflow = true;
        A.count = 0;
        return;
    }
    A.raw[A.head] = A.bits >> 24;
    A.head = next;
}

void same_stop(void) { same_adc(false); }

void same_start(void)
{
    uint8_t ch = weather.channel;
    memset(&weather, 0, sizeof(weather));
    weather.channel = ch;
    A.settle = 2;
    same_adc(true);
}

/* Called only with sampling stopped. Never join fragments across a gap. */
void same_gap(void)
{
    memset(&A, 0, offsetof(__typeof__(A), head));
    A.tail = A.head;
    A.settle = 2;
    weather.data.used = 0;
    if (weather.state == SYNC || weather.state == RECEIVE) {
        A.errors++;
        weather.state = ERROR_FRAME;
    }
}

bool same_poll(uint32_t now)
{
    Weather *w = &weather;
    unsigned old = w->state;
    if (A.overflow) {
        A.tail = A.head;
        A.overflow = false;
        w->state = ERROR_FRAME;
        A.errors++;
        w->since = now;
    }
    while (A.tail != A.head) {
        uint8_t c = A.raw[A.tail];
        A.tail = (A.tail + 1) & 63;
        if (c == 0xab && w->state != SYNC) {
            if (w->state == RECEIVE) A.errors++;
            A.preambles++;
            w->data.used = 0;
            w->state = SYNC;
        }
        if (w->state != SYNC && w->state != RECEIVE) continue;
        w->state = same_byte(&w->data, c, now);
        w->since = now;
        if (w->state != SYNC && w->state != RECEIVE) A.count = 0;
        if (w->state == ACCEPT) {
            w->page = 0;
            A.valid++;
        } else if (w->state == ERROR_FRAME) A.errors++;
    }
    if ((w->state == SYNC || w->state == RECEIVE) && now-w->since > 5000) {
        A.errors++;
        w->state = ERROR_FRAME;
        w->since = now;
    } else if ((w->state == ACCEPT || w->state == ERROR_FRAME) && now-w->since >= 2000)
        w->state = LISTEN;
    return old != w->state;
}
