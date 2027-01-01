"""FW=build/Fusion/Dondji.fusion.elf python tests/fusion/cw.py OUT
Run the actual trainer, mocking external hardware and advancing SysTick on read.
"""
import os, sys
from pathlib import Path
from elftools.elf.elffile import ELFFile
from PIL import Image
from unicorn import *
from unicorn.arm_const import *

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
font = Path("docs/font/cn_font.bin").read_bytes()
u = Uc(UC_ARCH_ARM, UC_MODE_THUMB | UC_MODE_MCLASS)
u.mem_map(0x8000000, 0x20000)
u.mem_map(0x20000000, 0x4000)
u.mem_map(0x50000000, 0x10000)
with open(os.environ["FW"], "rb") as f:
    elf = ELFFile(f)
    a = {s.name.split('.')[0]: s.entry.st_value for s in elf.get_section_by_name(".symtab").iter_symbols()}
    for seg in elf.iter_segments():
        if seg["p_type"] == "PT_LOAD" and seg.data():
            u.mem_write(seg["p_vaddr"], seg.data())

idle = 19
events = []
frames = {}
def key(k=idle, ticks=3, ptt=False, name=None):
    events.extend([(k, ptt)] * ticks)
    if name:
        frames[len(events)] = name
def tap(k):
    key(k)
    key()

key(7, 3, True)
key(ticks=5, name="manual")
key(ticks=7, ptt=True)
key(ticks=8)
key(ticks=20, ptt=True)
key(ticks=27)
key(18)
key(ticks=10, name="straight")
key(ticks=48)
tap(10)
tap(7)
key(name="letters")
for k in [4, 6, 3, 7, 4, 1, 15, 7, 3, 17]:
    tap(k)
key(name="digits")
play_start = len(events)
key(ptt=True)
key(ticks=34, name="play")
pause = len(events)
key(ptt=True, name="pause")
key()
tap(10)
for _ in range(2):
    tap(14)
    key(ticks=4, ptt=True)
    key()
key(ticks=5, ptt=True)
key(13, 5, True)
key(ticks=12, ptt=True)
key()

def snap(name):
    b = u.mem_read(a["gFrameBuffer"], 1024)
    im = Image.new("1", (128, 64))
    im.putdata([0 if b[x+128*(y//8)] & (1 << (y%8)) else 255
                for y in range(64) for x in range(128)])
    im.save(out / (name + ".png"))
    return b

t = -2
images = []
initial = {0x30: 0xBFF1, 0x37: 0x9F1F, 0x47: 0x6040, 0x50: 0xBB18, 0x70: 42, 0x71: 123}
regs = initial.copy()
writes, mdc, speaker = [], [], []
sound = {}
def gpio(cpu, access, addr, size, value, data):
    assert addr in (0x50000018,0x50000028) and value == 256
    speaker.append(addr == 0x50000018)
    if t < len(events)-1:
        assert regs[0x50] == 0xBB18
        if speaker[-1]:
            assert (regs[0x30], regs[0x47], regs[0x70]) == (0x302, 0x6340, 0x9C00)
u.hook_add(UC_HOOK_MEM_WRITE, gpio, begin=0x50000000, end=0x5000ffff)

def clock(cpu, access, addr, size, value, data):
    global t
    if t >= 0:
        if speaker[-1]:
            assert regs[0x50] == 0x3B18
            sound[t] = regs[0x71]
        else:
            assert regs[0x30] == regs[0x70] == 0 and regs[0x50] == 0xBB18
    t += 1
    if t in frames:
        images.append(snap(frames[t]))
    assert t < len(events), t
    u.mem_write(addr, (t+2).to_bytes(4, 'little'))

def stub(cpu, pc, size, name):
    r, v, n = [u.reg_read(i) for i in (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2)]
    res = 0
    if name == "BK4819_ReadRegister":
        res = regs.get(r, 0)
    elif name == "BK4819_WriteRegister":
        assert r in initial, (t,r,v)
        if r == 0x30:
            # Only the final restore may re-enable the receiver PLL.
            assert v in (0, 0x302) or (t == len(events)-1 and v == initial[r])
            assert not v & 0x0C  # No PA gain or microphone ADC.
        if r == 0x50 and v == 0x3B18 and t != len(events)-1:
            assert speaker[-1] and regs[0x30] == 0x302
        writes.append((t,r,v))
        regs[r] = v
    elif name == "KEYBOARD_Poll":
        res = events[t][0]
    elif name == "GPIO_IsPttPressed":
        res = events[t][1]
    elif name == "PY25Q16_ReadBuffer":
        pos = r - 0x24000
        assert 0 <= pos <= len(font)-n
        u.mem_write(v, font[pos:pos+n])
    elif name.startswith("BACKLIGHT_Turn"):
        u.mem_write(a["backlightOn"], bytes([name.endswith("On")]))
        u.mem_write(a["gBacklightCountdown_500ms"], bytes(2))
    elif name.startswith("MDC1200"):
        mdc.append((name,t))
    u.reg_write(UC_ARM_REG_R0,res)
    u.reg_write(UC_ARM_REG_PC,u.reg_read(UC_ARM_REG_LR))

tick = a["gGlobalSysTickCounter"]
u.hook_add(UC_HOOK_MEM_READ, clock, begin=tick, end=tick)
for name in ("BK4819_ReadRegister BK4819_WriteRegister KEYBOARD_Poll GPIO_IsPttPressed "
             "PY25Q16_ReadBuffer BACKLIGHT_TurnOn BACKLIGHT_TurnOff BACKLIGHT_Update "
             "MDC1200_AppDisableRx MDC1200_AppTick10ms ST7565_BlitFullScreenDualVfoTightTop").split():
    pc = a[name] & ~1
    u.hook_add(UC_HOOK_CODE, stub, name, pc, pc)
for name, val in dict(gK5startup=0, gEnableSpeaker=1, gDualPttTxVfo=255, gBacklightCountdown_500ms=17, gPttDebounceCounter=2, gKeyReading0=7, gKeyReading1=7).items():
    u.mem_write(a[name], bytes([val]))
u.reg_write(UC_ARM_REG_SP, 0x20004000)
u.reg_write(UC_ARM_REG_LR, 0x801FF01)
u.emu_start(a["APP_RunCW"] | 1, 0x801FF00, count=8000000)
assert u.reg_read(UC_ARM_REG_PC) == 0x801FF00
assert t == len(events)-1 and regs == initial, (t,len(events),regs)
assert mdc == [("MDC1200_AppDisableRx",-2),("MDC1200_AppTick10ms",t)]
assert u.mem_read(a["gEnableSpeaker"],1)[0] == 1
assert not speaker[0] and speaker[-2:] == [False, True]
def tune(hz):
    return (hz * 1353245 + 65536) >> 17
assert set(sound.values()) == {tune(hz) for hz in (800, 900, 1000)}
assert {i for i in sound if i < 60} == set(range(8,15)) | set(range(23,43))
assert all(sound[i] == tune(800) for i in range(8,15))
# SOS starts with three dots at 15 WPM. No tone in the gaps or pause.
assert [i-play_start for i in sound if play_start <= i < pause] == [
    i for i in range(pause-play_start) if i % 16 < 8]
assert not any(i in sound for i in range(pause, pause+10))
assert not any(i in sound for i in range(t-16,t))
for name, val in dict(backlightOn=0,gBacklightCountdown_500ms=17,gPttDebounceCounter=0,
                      gKeyReading0=idle,gKeyReading1=idle).items():
    assert u.mem_read(a[name],1)[0] == val, name
assert any(r == 0x70 and v & 0x8000 for _,r,v in writes)
assert all(not v for i,r,v in writes if t-16 <= i < t and r == 0x70)
assert len(set(map(bytes,images))) == len(frames)
# Repeat from power save with the speaker off and opposite AF mute state.
initial.update({0x30: 0, 0x37: 0x1D00, 0x50: 0x3B18})
regs = initial.copy()
u.mem_write(a["gEnableSpeaker"], bytes(1))
speaker.clear()
t = -2
u.reg_write(UC_ARM_REG_LR, 0x801FF01)
u.emu_start(a["APP_RunCW"] | 1, 0x801FF00, count=8000000)
assert u.reg_read(UC_ARM_REG_PC) == 0x801FF00
assert t == len(events)-1 and regs == initial and not speaker[-1]
assert not u.mem_read(a["gEnableSpeaker"],1)[0]
assert images[:len(frames)] == images[len(frames):]
# Refuse entry if PA, modem TX or any TX path bit was already set.
for reg, bit in [(0x30,2),(0x30,4),(0x30,8),(0x33,32),(0x59,0x800)]:
    regs = initial.copy()
    regs[reg] = regs.get(reg,0) | bit
    writes.clear()
    u.reg_write(UC_ARM_REG_LR, 0x801FF01)
    u.emu_start(a["APP_RunCW"] | 1, 0x801FF00, count=10000)
    assert not writes and u.reg_read(UC_ARM_REG_PC) == 0x801FF00
print("ARM CW modal, held PTT exit, register isolation, restoration and",len(frames),"frames passed from RX and sleep")
