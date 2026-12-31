#include <assert.h>
#include "fusion_version.h"

int main(void)
{
    const char legacy[16] = "Dev0.5", patch[16] = "Dev0.5.1";
    const char other[16] = "Dev0.4.9", longer[16] = "Dev0.50.1";
    const char malformed[16] = "Dev0.5.x", blank[16] = {0};
    const char full[16] = "Dev0.5.123456789";
    assert(FusionSameSeries(legacy, "Dev0.5.1"));
    assert(FusionSameSeries(patch, "Dev0.5.99"));
    assert(!FusionSameSeries(other, "Dev0.5.1"));
    assert(!FusionSameSeries(longer, "Dev0.5.1"));
    assert(!FusionSameSeries(malformed, "Dev0.5.1"));
    assert(!FusionSameSeries(blank, "Dev0.5.1"));
    assert(!FusionSameSeries(full, "Dev0.5.1"));
}
