#include <string.h>

// NWS eventcodes. Each packed record starts with its three-letter key.
static const char events[] =
    "BZW暴风雪警报\0"
    "CFA沿海洪水预警\0"
    "CFW沿海洪水警报\0"
    "DSW沙尘暴警报\0"
    "EWW极端大风警报\0"
    "FFA山洪预警\0"
    "FFW山洪警报\0"
    "FFS山洪通报\0"
    "FLA洪水预警\0"
    "FLW洪水警报\0"
    "FLS洪水通报\0"
    "HWA大风预警\0"
    "HWW大风警报\0"
    "HUA飓风预警\0"
    "HUW飓风警报\0"
    "HLS飓风通报\0"
    "SVA强雷暴预警\0"
    "SVR强雷暴警报\0"
    "SVS强天气通报\0"
    "SQW暴雪阵风警报\0"
    "SMW海上特别警报\0"
    "SPS特别天气通报\0"
    "SSA风暴潮预警\0"
    "SSW风暴潮警报\0"
    "TOA龙卷风预警\0"
    "TOR龙卷风警报\0"
    "TRA热带风暴预警\0"
    "TRW热带风暴警报\0"
    "TSA海啸预警\0"
    "TSW海啸警报\0"
    "WSA冬季风暴预警\0"
    "WSW冬季风暴警报\0"
    "AVA雪崩预警\0"
    "AVW雪崩警报\0"
    "BLU警员遇险警报\0"
    "CAE儿童拐骗警报\0"
    "CDW公共危险警报\0"
    "CEM民事紧急通报\0"
    "EQW地震警报\0"
    "EVI立即撤离\0"
    "FRW火灾警报\0"
    "HMW危险品警报\0"
    "LEW执法警报\0"
    "LAE当地紧急事件\0"
    "TOE911电话中断\0"
    "NUW核电站警报\0"
    "RHW辐射危险警报\0"
    "SPW就地避险警报\0"
    "VOW火山警报\0"
    "ADR行政消息\0"
    "DMO演习警报\0"
    "RMT每月例测\0"
    "RWT每周例测\0";

const char *same_event(const char *code)
{
    for (const char *p = events; *p; p += strlen(p) + 1)
        if (!memcmp(p, code, 3)) return p + 3;
    return "";
}
