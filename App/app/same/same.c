// Field decomposition adapted from dsame.py (Joseph W. Metcalf).
// Repeat window inspired by sameold assembler (Colin S.). See sibling LICENSE files.
#include "same.h"
#include <string.h>

static int number(const char *p, unsigned n)
{
    int v = 0;
    do {
        unsigned d = *p++ - '0';
        if (d > 9) return 9999;
        v = v * 10 + d;
    } while (--n);
    return v;
}

static bool valid(Header *h, unsigned n)
{
    char *p = h->text;
    if (n < 42 || memcmp(p, "ZCZC-", 5) || p[8] != '-' || p[12] != '-') return false;
    if (memcmp(p+5, "WXR", 3) && memcmp(p+5, "EAS", 3) &&
        memcmp(p+5, "CIV", 3) && memcmp(p+5, "PEP", 3)) return false;
    for (unsigned i = 5; i < 12; i++)
        if (i != 8 && (p[i] < 'A' || p[i] > 'Z')) return false;
    p += 13;
    h->areas = 0;
    while (p + 7 <= h->text + n - 22) {
        if (number(p, 3) > 999 || number(p+3, 3) > 999) return false;
        h->areas++;
        p += 7;
        if (p[-1] == '+') break;
        if (p[-1] != '-') return false;
    }
    if (p != h->text + n - 22 || p[-1] != '+' || p[4] != '-' || p[12] != '-' || p[21] != '-') return false;
    int hour = number(p, 2), min = number(p+2, 2), day = number(p+5, 3);
    if (hour > 99 || min >= 60 || !(hour | min) || min % (hour ? 30 : 15) ||
        !day || day > 366 || number(p+8, 2) > 23 || number(p+10, 2) > 59) return false;
    bool id = false;
    for (unsigned i = 13; i < 21; i++) {
        char c = p[i];
        if (c == ' ') continue;
        if (!(c >= 'A' && c <= 'Z') && !(c >= '0' && c <= '9') && c != '/' && c != '-') return false;
        id = true;
    }
    return id;
}

// Caller resets used on sync loss. Never publish a partial burst.
enum Result same_byte(Same *s, uint8_t c, uint32_t now)
{
    if (!s->used) {
        if (s->last == s->next) s->next = 1;  // zero-initialized receiver
        s->slot[s->next].areas = 0;
    }
    Header *h = &s->slot[s->next];
    if (!s->used && c == 0xab) return SYNC;
    c &= 0x7f;  // 47 CFR 11.31 permits either value for the eighth bit.
    if (s->used >= 252 || c < 32 || c > 126) return ERROR_FRAME;
    h->text[s->used++] = c;
    unsigned n = s->used;
    h->text[n] = 0;
    if (n == 4 && !memcmp(h->text, "NNNN", 4)) {
        s->pair = false;
        return LISTEN;
    }
    if (n < 42 || h->text[n-23] != '+') return RECEIVE;
    if (!valid(h, n)) { h->areas = 0; return ERROR_FRAME; }

    // Keep both candidates for A/B/A. A confirmed pair beats a conflicting third.
    if (!s->slot[s->last].areas || now - s->first > 12000 || !s->pair) {
        s->first = now;
        s->confirmed = false;
        s->pair = true;
        s->last = s->next;
        s->next = (s->next + 1) % 3;
        s->slot[s->next].areas = 0;
        s->slot[3-s->last-s->next].areas = 0;
    } else {
        for (unsigned i = 0; i < 3; i++)
            if (i != s->next && s->slot[i].areas && !strcmp(s->slot[i].text, h->text)) {
                s->confirmed = true;
                s->last = i;
                return ACCEPT;
            }
        if (!s->confirmed) {
            unsigned old = s->last;
            s->last = s->next;
            s->next = 3 - old - s->last;
        }
    }
    return ACCEPT;
}
