#include "same.h"
#include "driver/bk4819.h"
#include <string.h>
#ifndef ENABLE_SPECTRUM
ReceiverScratch receiverScratch;
#endif

#define write_reg BK4819_WriteRegister
#define read_reg BK4819_ReadRegister

static void arm(void)
{
    write_reg(0x59, 0x4008); // clear RX only, four-byte sync
    write_reg(0x02, 0);
    write_reg(0x59, 0x1008);
    weather.data.used = 0;
}

void same_stop(void)
{
    write_reg(0x3f, 0);
    write_reg(0x59, 0x4008);
    write_reg(0x58, 0);
    write_reg(0x02, 0);
}

void same_start(void)
{
    same_stop();
    memset(&weather.data, 0, sizeof(weather.data));
    weather.page = weather.state = 0;
    // Candidate BK4819 v3 profile. BK4829 timing and serialization need RF validation.
    write_reg(0x70, 0x80);
    write_reg(0x72, 5377); // 520.83 * 10.32444
    write_reg(0x58, 5);    // RX mode 000, SAME bandwidth 010
    write_reg(0x5a, 0xd5d5); // AB, least significant bit first
    write_reg(0x5b, 0xd5d5);
    write_reg(0x5c, read_reg(0x5c) & ~0x40);
    write_reg(0x5d, 0xff20); // 512 byte ceiling, terminate in software
    write_reg(0x5e, 1);
    write_reg(0x3f, 0x3002);
    arm();
}

static unsigned reverse(unsigned c)
{
    unsigned out = 0;
    for (unsigned i = 0; i < 8; i++, c >>= 1)
        out = out * 2 + (c & 1);
    return out;
}

bool same_poll(uint32_t now)
{
    Weather *w = &weather;
    unsigned previous = w->state;
    uint32_t gap = now - w->polled;
    w->polled = now;
    unsigned irq = 0;
    if (read_reg(0x0c) & 1) {
        write_reg(2, 0);
        irq = read_reg(2);
    }
    if ((w->state == SYNC || w->state == RECEIVE) && gap >= 210) {
        arm();
        w->state = ERROR_FRAME;
        w->since = now;
        return true;
    }
    if (irq & BK4819_REG_02_FSK_RX_SYNC) {
        w->state = SYNC;
        w->since = now;
        w->data.used = 0;
    }
    if (w->state == SYNC || w->state == RECEIVE) {
        // Eight words at 520.83 baud take 246 ms. No documented overrun bit.
        if (now - w->since >= 5000 || (irq & BK4819_REG_02_FSK_RX_FINISHED)) {
            w->state = ERROR_FRAME;
        } else if (irq & BK4819_REG_02_FSK_FIFO_ALMOST_FULL) {
            unsigned word = read_reg(0x5f);
            for (unsigned i = 0; i < 2; i++, word >>= 8) {
                w->state = same_byte(&w->data, reverse(word), now);
                if (w->state != RECEIVE && w->state != SYNC) break;
            }
        }
        if (w->state != RECEIVE && w->state != SYNC) {
            arm();
            w->since = now;
            if (w->state == ACCEPT) w->page = 0;
        }
    } else if (irq & 0x3000) {
        arm();
    } else if (now - w->since >= 2000) {
        w->state = LISTEN;
    }
    return previous != w->state;
}
