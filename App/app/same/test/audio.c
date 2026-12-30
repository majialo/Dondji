#include "../same.h"
#include <stdio.h>
int main(void)
{
    same_start();
    int16_t x;
    unsigned i = 0;
    while (fread(&x, sizeof x, 1, stdin)) {
        same_sample(2048 + (x >> 4));
        if (++i % 25 == 0) same_poll(i*2/25);
    }
    same_poll(i*2/25+6000);
    printf("%u %u %u %u %u %s\n",weather.af.samples,weather.af.preambles,
        weather.af.valid,weather.af.errors,weather.data.confirmed,
        weather.data.slot[weather.data.last].text);
}
