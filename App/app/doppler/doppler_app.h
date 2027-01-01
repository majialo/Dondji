#ifndef APP_DOPPLER_H
#define APP_DOPPLER_H

#include <stdbool.h>

extern bool gDopplerRequested;
extern bool gWeatherRequested;
void APP_ModalBatteryTick(bool local);
void APP_RunReceiver(bool noaa);

#endif
