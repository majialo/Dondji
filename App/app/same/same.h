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
