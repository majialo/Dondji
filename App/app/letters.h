/*
 * Dondji Firmware
 *
 * Copyright (c) 2026 BD1AHN
 *
 * Licensed under the Apache License, Version 2.0
 *
 * Project:
 *     叮咚鸡 (Dondji)
 *
 * Maintainer:
 *     BD1AHN
 *
 * Official Website:
 *     https://ethanyan6.github.io/Dondji/
 *
 * The Dondji name, logo, and official project identity
 * are protected separately from the source code license.
 */
#pragma once
#include <stddef.h>
#include "driver/keyboard.h"

static inline const char *MENU_GetMemNameLettersByKey(const KEY_Code_t key)
{
    static const char *const map[] = {
        "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"
    };
    if (key < KEY_2 || key > KEY_9)
        return NULL;
    return map[key - KEY_2];
}
