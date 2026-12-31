
#ifdef VERSION_STRING
    #define VER     " "VERSION_STRING
#else
    #define VER     ""
#endif

#ifdef ENABLE_FEAT_F4HWN
    const char Version[]      = AUTHOR_STRING_2 " " VERSION_STRING_2;
#ifdef ENABLE_DOPPLER
    _Static_assert(sizeof(Version) <= 16, "CPS Version[16] needs a terminating NUL");
    _Static_assert(sizeof(VERSION_STRING_2) <= 16, "Flash version marker too long");
#endif
    const char Edition[]      = EDITION_STRING;
    const char BuildDate[]    = __DATE__;
    const char BuildTime[]    = __TIME__;
    const char BuildCommit[]  = BUILD_COMMIT;
#else
    const char Version[]      = AUTHOR_STRING VER;
#endif

const char UART_Version[] = "UV-K5 Firmware, " AUTHOR_STRING VER "\r\n";
