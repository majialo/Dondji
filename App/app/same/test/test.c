#include "../same.h"
#include "driver/bk4819.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

static unsigned irq, fifo;
static uint16_t regs[128];
uint16_t BK4819_ReadRegister(BK4819_REGISTER_t reg)
{
    if (reg == 12) return irq != 0;
    if (reg == 2) { unsigned v = irq; irq = 0; return v; }
    if (reg == 0x5f) return fifo;
    return regs[reg];
}
void BK4819_WriteRegister(BK4819_REGISTER_t reg, uint16_t value)
{
    assert(reg != 0x30 && reg != 0x33 && reg != 0x5f);
    if (reg == 0x59) assert(!(value & 0x800));
    regs[reg] = value;
}

static const char a[] = "ZCZC-WXR-RWT-006001+0015-1232359-KABC/FM -";
static const char b[] = "ZCZC-CIV-XYZ-012345-000000+0130-3660000-TEST1234-";
static Same s;
static enum Result feed(const char *p, unsigned t)
{
    s.used = 0;
    enum Result r = SYNC;
    while (*p && (r == SYNC || r == RECEIVE)) r = same_byte(&s, *p++, t);
    return r;
}

int main(void)
{
    const char codes[] = "BZW CFA CFW DSW EWW FFA FFW FFS FLA FLW FLS HWA HWW HUA HUW HLS SVA SVR SVS SQW SMW SPS SSA SSW TOA TOR TRA TRW TSA TSW WSA WSW AVA AVW BLU CAE CDW CEM EQW EVI FRW HMW LEW LAE TOE NUW RHW SPW VOW ADR DMO RMT RWT";
    for (unsigned i = 0; i < 53; i++) assert(*same_event(codes + 4*i));
    assert(!*same_event("XYZ"));
    assert(feed(a, 1) == ACCEPT && !s.confirmed);
    assert(feed(b, 2000) == ACCEPT && !s.confirmed && s.slot[s.last].areas == 2);
    assert(feed(a, 4000) == ACCEPT && s.confirmed);
    assert(feed("NNNN", 5000) == LISTEN && !strcmp(a, s.slot[s.last].text));
    assert(feed(b, 6000) == ACCEPT && !s.confirmed);
    assert(feed(b, 8000) == ACCEPT && s.confirmed);
    assert(feed(b, 10000) == ACCEPT && s.confirmed);
    assert(feed(b, 30000) == ACCEPT && !s.confirmed);
    char tmp[270];
    strcpy(tmp, a);
    for (unsigned i = 0; i < strlen(a); i++) tmp[i] |= 0x80;
    assert(feed(tmp, 46000) == ACCEPT);
    for (unsigned i = 0; i < strlen(a); i++) {
        strcpy(tmp,a);
        tmp[i] = 0;
        assert(feed(tmp, 0) != ACCEPT);
        tmp[i] = 1;
        assert(feed(tmp, 0) == ERROR_FRAME);
        tmp[i] = '!';
        assert(feed(tmp, 0) != ACCEPT);
    }
    const char *bad[] = {"0000", "0115", "0060", "0001", "9999"};
    for (unsigned i = 0; i < 5; i++) {
        strcpy(tmp,a);
        memcpy(tmp+20,bad[i],4);
        assert(feed(tmp, 0) == ERROR_FRAME);
    }
    strcpy(tmp,a);
    memcpy(tmp+25,"3672460",7);
    assert(feed(tmp,0) == ERROR_FRAME);
    strcpy(tmp,"ZCZC-WXR-TOR-");
    for (unsigned i = 1; i <= 32; i++) {
        strcpy(tmp+13+7*(i-1), "006001+0015-0010000-KABC/FM -");
        assert(feed(tmp, i*15000) == (i <= 31 ? ACCEPT : ERROR_FRAME));
        tmp[12+7*i] = '-';
    }
    assert(s.slot[s.last].areas == 31);
    same_start();
    assert(regs[0x59] == 0x1008 && regs[0x58] == 5 && regs[0x72] == 5377);
    irq = 2;
    assert(same_poll(10) && weather.state == SYNC);
    unsigned now = 10;
    for (unsigned i = 0; i < strlen(a); i += 2) {
        fifo = 0;
        for (int j = 0; j < 16; j++)
            fifo |= ((a[i+j/8] >> (j%8)) & 1) << (8*(j/8)+7-j%8);
        irq = 0x1000;
        same_poll(now += 31);
    }
    assert(weather.state == ACCEPT && !strcmp(weather.data.slot[weather.data.last].text, a));
    irq = 2;
    same_poll(++now);
    irq = 0x1000;
    same_poll(now += 250);
    assert(weather.state == ERROR_FRAME && regs[0x59] == 0x1008);
    irq = 2;
    same_poll(++now);
    for (int j = 0; j < 50; j++) same_poll(now += 100);
    assert(weather.state == ERROR_FRAME);
    irq = 2;
    same_poll(++now);
    irq = 0x2000;
    same_poll(++now);
    assert(weather.state == ERROR_FRAME && weather.data.used == 0);
    puts("SAME headers, 53 events, lengths, repeats, FIFO and recovery passed");
}
