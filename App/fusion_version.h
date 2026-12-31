#pragma once

#include <stdbool.h>
#include <string.h>

// Both markers use the DevX.Y series. Older builds omitted the patch.
static inline bool FusionSameSeries(const char stored[16], const char *current)
{
    const char *minor = strchr(current, '.');
    if (!minor)
        return false;
    const char *patch = strchr(minor + 1, '.');
    size_t n = patch ? (size_t)(patch - current) : strlen(current);
    if (n >= 16 || memcmp(stored, current, n))
        return false;
    if (!stored[n])
        return true;
    if (stored[n++] != '.' || n >= 15 || !stored[n])
        return false;
    while (n < 16 && stored[n] >= '0' && stored[n] <= '9')
        ++n;
    return n < 16 && !stored[n];
}
