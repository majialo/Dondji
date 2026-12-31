"""Fusion ARM ELF / synthetic RAM states. FW=...elf python tests/fusion/display.py OUT.
Hardware reads, physical LCD and persistence are stubbed. Offsets match Dev0.4.
"""

from unicorn import *
from unicorn.arm_const import *
from elftools.elf.elffile import ELFFile
from PIL import Image
import re, sys

out = sys.argv[1]
import struct, os

f = open(os.environ["FW"], "rb")
elf = ELFFile(f)
a = {
    x.name: x.entry.st_value for x in elf.get_section_by_name(".symtab").iter_symbols()
}
font = open("docs/font/cn_font.bin", "rb").read()
u = Uc(UC_ARCH_ARM, UC_MODE_THUMB | UC_MODE_MCLASS)
u.mem_map(0x8000000, 0x20000)
u.mem_map(0x20000000, 0x4000)
for seg in elf.iter_segments():
    if seg.data():
        u.mem_write(seg["p_vaddr"], seg.data())


def hook(u, pc, size, d):
    if pc == a["PY25Q16_ReadBuffer"] & ~1:
        pos, dst, n = [
            u.reg_read(i) for i in [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2]
        ]
        if 0x1FF000 <= pos < 0x1FF408:
            logo = b"DOND" + bytes(4) + bytes(1 << (x % 8) for x in range(1024))
            u.mem_write(dst, logo[pos - 0x1FF000 : pos - 0x1FF000 + n])
            u.reg_write(UC_ARM_REG_PC, u.reg_read(UC_ARM_REG_LR))
            return
        pos -= 0x24000
        u.mem_write(dst, font[pos : pos + n] if 0 <= pos <= len(font) - n else bytes(n))
    if pc == a.get("SETTINGS_FetchChannelName", 1) - 1:
        u.mem_write(u.reg_read(UC_ARM_REG_R0), channel + b"\0")
    if pc in radio:
        u.reg_write(UC_ARM_REG_R0, 180)
    u.reg_write(UC_ARM_REG_PC, u.reg_read(UC_ARM_REG_LR))


radio = [a[n] & ~1 for n in ["BK4819_ReadRegister", "BK1080_ReadRegister"] if n in a]
for name in [
    k
    for k in a
    if k.startswith(
        (
            "ST7565_Blit",
            "DrawLine.lto_priv",
            "ST7565_WriteByte",
            "ST7565_ContrastAndInv",
            "BK4819_ReadRegister",
            "BK1080_ReadRegister",
        )
    )
] + [
    "SETTINGS_FetchChannelName",
    "PY25Q16_ReadBuffer",
    "ST7565_BlitStatusLine",
    "ST7565_BlitFullScreen",
    "BACKLIGHT_TurnOn",
]:
    pc = a[name] & ~1
    u.hook_add(UC_HOOK_CODE, hook, begin=pc, end=pc)


def call(n, *args):
    for r, val in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2), args):
        u.reg_write(r, val)
    u.reg_write(UC_ARM_REG_SP, 0x20004000)
    u.reg_write(UC_ARM_REG_LR, 0x801FF01)
    try:
        u.emu_start(a[n] | 1, 0x801FF00, count=2000000)
    except Exception:
        print(n, hex(u.reg_read(UC_ARM_REG_PC)), hex(u.reg_read(UC_ARM_REG_LR)))
        raise
    assert u.reg_read(UC_ARM_REG_PC) == 0x801FF00


def setv(n, v, size=1):
    u.mem_write(a[n], int(v).to_bytes(size, "little"))


for k, v in dict(
    gBatteryDisplayLevel=5, gBatteryIconFillPercent=66, gSetting_battery_text=2
).items():
    setv(k, v)
setv("gBatteryVoltageAverage", 791, 2)
imgs = {}


def snap(n, fn, dual=False):
    call(fn)
    b = (
        u.mem_read(a["gFrameBuffer"], 1024)
        if dual
        else u.mem_read(a["gStatusLine"], 128) + u.mem_read(a["gFrameBuffer"], 896)
    )
    im = Image.new("1", (128, 64))
    im.putdata(
        [
            0 if b[x + 128 * (y // 8)] & (1 << (y % 8)) else 255
            for y in range(64)
            for x in range(128)
        ]
    )
    imgs[n] = im
    im.save(out + "/" + n + ".png")


def put(addr, v, size=1):
    u.mem_write(addr, v if isinstance(v, bytes) else int(v).to_bytes(size, "little"))


e = a["gEeprom"]
v = e + 128
for k in ["gTxVfo", "gRxVfo", "gCurrentVfo"]:
    setv(k, v, 4)
for i, freq in enumerate([14552500, 43850000]):
    q = v + 72 * i
    for offset, val, size in [
        (0, freq, 4),
        (8, freq, 4),
        (16, q, 4),
        (20, q + 8, 4),
        (28, 1250, 2),
        (30, 1026 + 3 * i, 2),
        (41, 2, 1),
        (50, 2 + i, 2),
    ]:
        put(q + offset, val, size)
    put(e + i * 2, 1026 + 3 * i, 2)
    put(e + 4 + i * 2, 1026 + 3 * i, 2)
put(e + 22, 5)
put(e + 32, 1)
put(e + 61, 1)
put(e + 20, 987, 2)
setv("gMenuListCount", 69)
setv("gVFO_RSSI_bar_level", 4)
setv("gShowChPrefix", 1)
channel = "北京ABC123".encode()
base = bytes(u.mem_read(0x20000000, 16384))


def reset():
    u.mem_write(0x20000000, base)
    u.reg_write(UC_ARM_REG_SP, 0x20004000)


import hashlib


def render(
    name,
    dual=True,
    rx=0,
    active=0,
    fn=0,
    rng=0,
    live=False,
    lock=0,
    msg=0,
    mdc=False,
    state=0,
    mr=False,
    inp=False,
    keep=False,
    low=False,
    rev=0,
    sl=0,
    power=2,
):
    global channel
    if not keep:
        reset()
    put(e + 33, int(dual))
    put(e + 12, rx)
    setv("gRxVfo", v + rx * 72, 4)
    setv("gRxVfoIsActive", active)
    call("FUNCTION_Select", fn) if fn == 4 else setv("gCurrentFunction", fn)
    if rng:
        setv("gScanRangeStart", rng, 4)
        setv("gScanRangeStop", 130000000 if rng >= 100000000 else 43850000, 4)
    if mr:
        channel = b"ABCDEFGHIJKLMNO"
        put(e, 3, 2)
        put(v + 30, 3, 2)
        put(e + 30, 2)
        put(v + 55, channel)
    put(e + 24, lock)
    setv("gKeypadLocked", msg)
    setv("gLowBattery", int(low))
    if mdc:
        setv("gMdcId_RX_timeout", 5)
        setv("gMdcId_RX", 0x1234, 2)
    if inp:
        setv("gInputBoxIndex", 4)
        setv("gInputBox", 0x5050401, 4)
    put(a["VfoState"] + rx, state)
    put(v + 41, power)
    put(v + 43, rev)
    put(v + 46, sl)
    setv("gSetting_live_DTMF_decoder", 1)
    put(a["gDTMF_RX_live"], b"1234567890ABCD\0" if live else b"\0")
    setv("gDTMF_RX_live_timeout", 8 if live else 0)
    call("UI_DisplayStatus")
    snap(name, "UI_DisplayMain", dual and not low)
    print(
        name,
        hashlib.sha256(imgs[name].tobytes()).hexdigest()[:12],
        int.from_bytes(u.mem_read(a["gScanRangeStart"], 4), "little"),
    )


R = 14552500
for dual in [False, True]:
    for fn in [0, 1, 4]:
        for live in [False, True]:
            render(f"d{int(dual)}f{fn}l{int(live)}", dual, fn=fn, live=live)
for i in range(1, 7):
    render("protect" + str(i), state=i)
    render("subprotect" + str(i), rx=1, active=1, state=i, rng=R)
for n, k in dict(
    rangeA=dict(rng=R),
    rangeB=dict(rng=R, rx=1, active=1, fn=4),
    rangeHigh=dict(rng=110000000),
    rangeLive=dict(rng=R, live=True),
    rangeLock=dict(rng=R, lock=1, msg=3),
    liveLock=dict(lock=1, live=True),
    lock=dict(lock=1),
    mdc=dict(mdc=True),
    entry=dict(inp=True),
    entryMdc=dict(inp=True, mdc=True),
    liveMdc=dict(live=True, mdc=True),
    lockMdc=dict(lock=1, msg=3, mdc=True),
    low=dict(low=True),
    mr=dict(mr=True),
    list=dict(mr=True, sl=2),
    reverse=dict(rev=1),
    mrRange=dict(mr=True, rng=R, rx=1, active=1, fn=4),
    subRx=dict(rx=1, fn=4, active=1),
    afterRx=dict(keep=True),
    subRxLive=dict(rx=1, fn=4, active=1, live=True),
    afterRxLive=dict(keep=True),
).items():
    render(n, **k)
for i in (1, 2, 4, 5, 6, 7):
    render("power" + str(i), power=i)


def val(n, size=1):
    return int.from_bytes(u.mem_read(a[n], size), "little")


def event(n, kind):
    reset()
    put(e + 33, 1)
    put(e + 34, 0)
    setv("gSetting_SpectrumDisplayMode", 0)
    key = 7
    for p, h in [(1, 0), (1, 1), (0, 1)]:
        call("MAIN_ProcessKeys", key, p, h)
    assert val("gScanRangeStart", 4) == R and val("gScanRangeStop", 4) == 43850000
    put(e + 12, 1)
    setv("gRxVfo", v + 72, 4)
    setv("gCurrentVfo", v + 72, 4)
    setv("gRxVfoIsActive", 1)
    if kind == "side":
        setv("gDualPttTxVfo", 1)
        put(e + 13, 1)
        setv("gTxVfo", v + 72, 4)
        setv("gRxVfoIsActive", 0)
    if kind == "rx":
        call("FUNCTION_Select", 4)
    else:
        call("RADIO_SetVfoState", 3)
    snap(n, "UI_DisplayMain", True)
    print(
        n,
        hashlib.sha256(imgs[n].tobytes()).hexdigest()[:12],
        val("gScanRangeStart", 4),
        list(u.mem_read(a["VfoState"], 2)),
    )


for k in ["rx", "blocked", "side"]:
    event("event-" + k, k)
channel = "北京ABC123".encode()


def menu():
    reset()
    setv("gScreenToDisplay", 1)
    setv("gMenuUseMainOnlyStatus", 1)


names = [
    "STEP",
    "TXP",
    "R_DCS",
    "R_CTCS",
    "T_DCS",
    "T_CTCS",
    "SFT_D",
    "OFFSET",
    "W_N",
    "BCL",
    "COMPAND",
    "AM",
    "TX_LOCK",
    "LIST_CH",
    "MEM_CH",
    "DEL_CH",
    "MEM_NAME",
    "MDF",
    "S_LIST",
    "S_PRI",
    "S_PRI_CH_1",
    "S_PRI_CH_2",
    "SC_REV",
    "SQL",
    "F1SHRT",
    "F1LONG",
    "F2SHRT",
    "F2LONG",
    "MLONG",
    "AUTOLK",
    "SET_LCK",
    "TDR",
    "TOT",
    "SAVE",
    "BAT_TXT",
    "MIC",
    "BOOT_SOUND",
    "ABR",
    "ABR_MIN",
    "ABR_MAX",
    "ABR_ON_TX_RX",
    "BEEP",
    "ROGER",
    "MDC_ID",
    "MDC_ID_RX",
    "STE",
    "RP_STE",
    "1_CALL",
    "UPCODE",
    "DWCODE",
    "PTT_ID",
    "D_ST",
    "D_PRE",
    "D_LIVE_DEC",
    "VOX",
    "VOL",
    "SET_CTR",
    "SET_AUD",
    "SET_TMR",
    "SET_OFF",
    "SET_NFM",
    "MIC_BAR",
    "SPECTRUM_MODE",
    "F_LOCK",
    "350EN",
    "BATCAL",
    "BATTYP",
    "SET_NAV",
    "RESET",
]
ids = u.mem_read(a["MenuList"], len(names))
order = {}
for j in range(5):
    menu()
    setv("gMenuMainPageActive", 1)
    setv("gSubMenuSelection", j)
    snap("icon" + str(j), "UI_DisplayMenu")
    setv("gMenuMainPageActive", 0)
    call("MENU_UpdateMenuFilterForIcon", j)
    nn = u.mem_read(a["gMenuFilteredCount"], 1)[0]
    group = u.mem_read(a["gMenuFilteredMap"], nn)
    for k, i in enumerate(group):
        order[i] = (j, k)
print("MENU", len(names), len(order), flush=True)
for i, n in enumerate(names):
    menu()
    tmp = 0x20003A00
    call("MENU_GetLimits", ids[i], tmp, tmp + 4)
    low, high = (
        struct.unpack("<ii", u.mem_read(tmp, 8))
        if u.reg_read(UC_ARM_REG_R0) == 0
        else (0, 0)
    )
    print("ITEM", i, n, low, high, order.get(i), flush=True)
    cases = [("browse", low), ("edit", high)]
    if n in "TXP F1SHRT F1LONG F2SHRT F2LONG MLONG TX_LOCK SET_NAV F_LOCK".split():
        cases += [("check" + str(l), l) for l in range(low, high + 1)]
    if n == "TXP":
        cases += [("level" + str(l), l) for l in range(6)]
    if n in ["MEM_CH", "DEL_CH", "RESET", "MEM_NAME"]:
        cases += [("confirm", low), ("wait", low)]
    for mode, sel in cases:
        menu()
        setv("gIsInSubMenu", int(mode != "browse"))
        if i in order:
            j, k = order[i]
            setv("gMenuMainPageIconIndex", j)
            call("MENU_UpdateMenuFilterForIcon", j)
            setv("gMenuCursor", k)
        else:
            setv("gMenuFilteredMap", i)
            setv("gMenuFilteredCount", 1)
        setv("gSubMenuSelection", sel & 0xFFFFFFFF, 4)
        if mode in ["confirm", "wait"]:
            setv("gAskForConfirmation", 1 if mode == "confirm" else 2)
        try:
            snap(f"{mode}-{i:02d}-{n}", "UI_DisplayMenu")
        except Exception as err:
            raise AssertionError((n, mode)) from err
for name, label in [
    ("cn", "北京上海站"),
    ("mixed", "中ABCDEFGHIJKL"),
    ("wide", "WWWWWWWWWWWWWWW"),
]:
    for rx in [0, 4]:
        reset()
        put(e + 33, 1)
        put(e, 3, 2)
        put(v + 30, 3, 2)
        channel = label.encode()
        put(v + 55, channel)
        setv("gCurrentFunction", rx)
        for t in [0, 320, 640]:
            setv("gFlashLightBlinkCounter", t, 2)
            snap(name + str(rx) + "-" + str(t), "UI_DisplayMain", True)
for i in range(1, 7):
    render("singleprotect" + str(i), False, state=i)
for i in range(1, 5):
    render("mrInput" + str(i), mr=True)
    put(a["gInputBox"], bytes([1, 2, 3, 4][:i] + [10] * (8 - i)))
    setv("gInputBoxIndex", i)
    snap("mrInput" + str(i), "UI_DisplayMain", True)


def pixels(n, box=(0, 0, 128, 64)):
    return imgs[n].crop(box).tobytes()


assert len(order) == 59 and order[53] == (1, 14)
assert set(range(69)) - order.keys() == {12, 17, 48, 49, 50, 51, 52, 54, 58, 64}
for j in range(5):
    menu()
    setv("gMenuListCount", 63)
    call("MENU_UpdateMenuFilterForIcon", j)
    group = list(u.mem_read(a["gMenuFilteredMap"], val("gMenuFilteredCount")))
    assert group == [
        i for i in sorted(order, key=order.get) if order[i][0] == j and i < 63
    ]
    print("group", j, len(group), sum(t[0] == j for t in order.values()))
assert pixels("afterRxLive") == pixels("afterRx") != pixels("d1f0l0")
assert pixels("entryMdc") == pixels("entry")
assert pixels("liveLock", (101, 48, 128, 64)) == pixels("lock", (101, 48, 128, 64))
assert pixels("d0f4l0") != pixels("d0f4l1")
assert len({pixels("power" + str(i)) for i in (1, 2, 4, 5, 6, 7)}) == 6
for prefix in ["protect", "subprotect", "singleprotect"]:
    assert len({pixels(prefix + str(i)) for i in range(1, 7)}) == 6
for t in (0, 320, 640):
    assert pixels("wide0-" + str(t), (82, 0, 128, 7)) == pixels(
        "d1f0l0", (82, 0, 128, 7)
    )
assert len({pixels("mrInput" + str(i)) for i in range(1, 5)}) == 4
for k in ["blocked", "side", "rx"]:
    assert pixels("event-" + k, (0, 29, 128, 48)) != pixels("rangeA", (0, 29, 128, 48))
render("singleLiveMdc", False, fn=4, live=True, mdc=True)
render("busyLock", rx=1, rng=R, state=3, lock=1, msg=3, mdc=True)
assert pixels("busyLock", (0, 29, 128, 48)) == pixels("event-blocked", (0, 29, 128, 48))
call("RADIO_SetVfoState", 0)
setv("gKeypadLocked", 0)
setv("gMdcId_RX_timeout", 0)
snap("range-restored", "UI_DisplayMain", True)
assert pixels("range-restored", (0, 29, 128, 48)) == pixels("rangeA", (0, 29, 128, 48))
assert val("gScanRangeStart", 4) == R
render("noPaint", rx=1, fn=4, live=True)
reset()
put(e + 33, 1)
put(e + 12, 1)
setv("gRxVfo", v + 72, 4)
call("FUNCTION_Select", 4)
assert val("gLastRxVfo") == 2
put(e + 12, 0)
setv("gCurrentFunction", 0)
setv("gRxVfo", v, 4)
snap("noPaintAfter", "UI_DisplayMain", True)
assert pixels("noPaintAfter") == pixels("afterRx")


def number(n, size=1):
    return int.from_bytes(u.mem_read(a[n], size), "little")


def fake(u, pc, size, label):
    if label == "MR_GetChannelAttributes":
        u.reg_write(UC_ARM_REG_R0, 0x20003900)
    if label == "RADIO_CheckValidChannel":
        u.reg_write(UC_ARM_REG_R0, 0)
    if label == "RADIO_FindNextChannel":
        u.reg_write(UC_ARM_REG_R0, 3)
    u.reg_write(UC_ARM_REG_PC, u.reg_read(UC_ARM_REG_LR))


for label in (
    "RADIO_FindNextChannel",
    "RADIO_SetupRegisters",
    "RADIO_ConfigureChannel",
    "SETTINGS_SaveVfoIndices",
    "AUDIO_PlayBeep",
    "SETTINGS_UpdateChannel",
    "MR_GetChannelAttributes",
    "MR_SaveChannelAttributesToFlash",
    "RADIO_CheckValidChannel",
):
    pc = next(addr for key, addr in a.items() if key.split(".")[0] == label) & ~1
    u.hook_add(UC_HOOK_CODE, fake, label, pc, pc)


def press(k, long=False):
    for p, h in ([(1, 0), (1, 1), (0, 1)] if long else [(1, 0), (0, 0)]):
        call("ProcessKey", k, p, h)


reset()
put(e + 33, 1)
setv("gSetting_SpectrumDisplayMode", 0)
press(7, True)
print("range before", number("gScanRangeStart", 4))
assert number("gScanRangeStart", 4) == R
press(15)
press(3)
print(
    "screen channel",
    list(u.mem_read(e, 2)),
    "before redraw",
    number("gScanRangeStart", 4),
)
assert (
    number("gScanRangeStart", 4) == 0
    and int.from_bytes(u.mem_read(e, 2), "little") == 3
)
call("UI_DisplayMain")
print("after redraw", number("gScanRangeStart", 4))
for label, mr, dual, expert, sl, ex, target in [
    ("list02", 1, 1, 0, 1, 0, 2),
    ("listAll", 1, 1, 0, 24, 0, 25),
    ("listOff", 1, 1, 0, 25, 0, 0),
    ("include", 1, 1, 0, 3, 128, 26),
    ("expert", 0, 1, 1, 0, 0, 27),
    ("needDual", 0, 0, 0, 0, 0, 28),
]:
    reset()
    put(e + 33, dual)
    setv("gSetting_SpectrumDisplayMode", expert)
    if mr:
        put(e, 3, 2)
        put(v + 30, 3, 2)
        put(v + 46, sl)
        put(0x20003900, ex)
    press(7, True)
    assert val("gMainHintTicks") == 4 and val("gMainHint") == target, label
    assert val("gScanRangeStart", 4) == 0
    snap(label, "UI_DisplayMain", dual)
    setv("gMainHintTicks", 0)
    snap(label + "-end", "UI_DisplayMain", dual)
    assert pixels(label) != pixels(label + "-end")
for key, expected in [(8, 30), (9, 31)]:
    reset()
    put(e + 33, 1)
    for k in [15, key]:
        for p in [1, 0]:
            call("MAIN_ProcessKeys", k, p, 0)
    print("hint", key, val("gMainHint"))
    assert val("gMainHint") == expected
    snap("f" + str(key), "UI_DisplayMain", True)
for dual in (0, 1):
    render("txBase" + str(dual), dual, fn=1)
    put(v + 8, 14492500, 4)
    snap("txSplit" + str(dual), "UI_DisplayMain", dual)
    assert pixels("txBase" + str(dual)) != pixels("txSplit" + str(dual))
render("rxLock", rx=1, fn=4, active=1, lock=1, msg=2)
render("rxMdc", rx=1, fn=4, active=1, mdc=True)
render("rxLiveMdc", rx=1, fn=4, active=1, mdc=True, live=True)
render("sideTX", rx=1, fn=1, active=1, rng=R)
render("mrPrefix", mr=True)
press(1)
print("index", val("gInputBoxIndex"))
snap("mrTyped", "UI_DisplayMain", True)
assert val("gInputBoxIndex") == 1 and pixels("mrTyped") == pixels("mrInput1")
for n in ("rxLock", "rxMdc", "rxLiveMdc"):
    assert pixels(n, (0, 29, 128, 48)) == pixels("event-rx", (0, 29, 128, 48))
for prefix, label in [("short", b"A"), ("wideSymbols", b"#%&*/@#%&*/@#%&")]:
    reset()
    put(e + 33, 1)
    put(e, 3, 2)
    put(v + 30, 3, 2)
    channel = label
    put(v + 55, label)
    put(v + 54, 1)
    put(v + 41, 1)
    for t in (0, 320, 480, 640):
        setv("gFlashLightBlinkCounter", t, 2)
        snap(prefix + str(t), "UI_DisplayMain", True)
for t in (0, 320, 480, 640):
    assert pixels("wideSymbols" + str(t), (76, 0, 128, 7)) == pixels(
        "short0", (76, 0, 128, 7)
    )
assert pixels("wideSymbols0") != pixels("wideSymbols320")
# Navigate the actual filtered Settings group. Stub register writes on disable.
pc = a["BK4819_WriteRegister"] & ~1
u.hook_add(UC_HOOK_CODE, fake, "BK4819_WriteRegister", pc, pc)
for target in [1, 0]:
    menu()
    setv("gMenuListCount", 63)
    setv("gMenuMainPageActive", 0)
    setv("gMenuMainPageIconIndex", 1)
    call("MENU_UpdateMenuFilterForIcon", 1)
    setv("gMenuCursor", 14)
    setv("gSetting_live_DTMF_decoder", 1 - target)
    call(next(k for k in a if k.split(".")[0] == "MENU_ShowCurrentSetting"))
    put(a["gDTMF_RX_live"], b"12\0")
    for key in [10, 11, 10]:
        for down in (1, 0):
            call("MENU_ProcessKeys", key, down, 0)
    assert val("gFlagAcceptSetting")
    call("MENU_AcceptSetting")
    assert val("gSetting_live_DTMF_decoder") == target and not val("gDTMF_RX_live")
    assert val("gRequestSaveSettings")
    print("DTMF menu toggle", target, "OK")
print("PASS", len(imgs), "frames")
