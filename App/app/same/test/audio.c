#include "../same.h"
#include <stdio.h>
#include <stdlib.h>
int main(int argc, char **argv)
{
    unsigned gap = argc > 1 ? atoi(argv[1]) : 0;
    same_start();
    int16_t x;
    unsigned i = 0;
    while (fread(&x, sizeof x, 1, stdin)) {
        if (gap && i == gap) {
            same_adc(false);
            same_gap();
            same_adc(true);
        }
        if (!gap || i < gap || i >= gap+6) same_sample(2048 + (x >> 4));
        if (++i % 25 == 0) same_poll(i*2/25);
    }
    same_poll(i*2/25+6000);
    printf("%u %u %u %u %u %s\n",weather.af.samples,weather.af.preambles,
        weather.af.valid,weather.af.errors,weather.data.confirmed,
        weather.data.slot[weather.data.last].text);
}
