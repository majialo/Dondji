"""Fusion Dev0.4 UI dispatch regression on linked Thumb code (no peripherals).
Run from repository root with pyelftools and unicorn installed. Offsets are
specific to the Fusion Dev0.4 EEPROM/VFO structures, not the flash file format.
"""
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_MCLASS, UC_MODE_THUMB, UC_HOOK_CODE
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_LR, UC_ARM_REG_SP, UC_ARM_REG_PC

with open("build/Fusion/Dondji.fusion.elf", "rb") as f:
    elf = ELFFile(f)
    sym = {s.name: s.entry.st_value for s in elf.get_section_by_name(".symtab").iter_symbols()}
    cpu = Uc(UC_ARCH_ARM, UC_MODE_THUMB | UC_MODE_MCLASS)
    cpu.mem_map(0x08000000, 0x20000)
    cpu.mem_map(0x20000000, 0x4000)
    for seg in elf.iter_segments():
        if seg["p_type"] == "PT_LOAD" and seg.data():
            cpu.mem_write(seg["p_vaddr"], seg.data())
ram = bytes(cpu.mem_read(0x20000000, 0x4000))
e = sym["gEeprom"]
v = e + 128
calls = []
tests = 0

def put(name, value, size=1):
    cpu.mem_write(sym.get(name, name), value.to_bytes(size, "little"))

def get(name, size=1):
    return int.from_bytes(cpu.mem_read(sym.get(name, name), size), "little")

def stub(cpu, pc, size, name):
    if name not in ("RADIO_ConfigureChannel", "AUDIO_PlayBeep", "BACKLIGHT_TurnOn", "RADIO_SelectVfos"):
        calls.append(name)
    if name == "RADIO_CheckValidChannel":
        cpu.reg_write(UC_ARM_REG_R0, 1)
    if name == "MR_GetChannelAttributes":
        cpu.reg_write(UC_ARM_REG_R0, 0x20003900)
    cpu.reg_write(UC_ARM_REG_PC, cpu.reg_read(UC_ARM_REG_LR))

for name in ("ACTION_FM COMMON_SwitchVFOs COMMON_SwitchVFOMode SCANNER_Start "
             "APP_RunSpectrum ACTION_Power ACTION_BackLight ACTION_BackLightOnDemand "
             "RADIO_CheckValidChannel ACTION_Scan ACTION_Handle COMMON_KeypadLockToggle "
             "RADIO_ConfigureChannel BACKLIGHT_TurnOn AUDIO_PlayBeep RADIO_SelectVfos MR_GetChannelAttributes "
             "SETTINGS_UpdateChannel").split():
    pc = next(val for k, val in sym.items() if k.split('.')[0] == name) & ~1
    cpu.hook_add(UC_HOOK_CODE, stub, name, pc, pc)

def reset(mr=False):
    calls.clear()
    cpu.mem_write(0x20000000, ram)
    for ptr in ("gTxVfo", "gRxVfo", "gCurrentVfo"):
        put(ptr, v, 4)
    put(v+16, v, 4)
    put(v+20, v+8, 4)
    put(v, 14552500, 4)
    put(v+72, 43850000, 4)
    put(v+28, 1250, 2)
    put(v+30, 4 if mr else 1026, 2)
    put(e, 4 if mr else 1026, 2)
    put(v+39, 4)
    put(e+22, 5)
    put(e+32, 1)
    put(e+33, 1)
    put("gSetting_SpectrumDisplayMode", 0)
    put("gScreenToDisplay", 0)

def edge(key, pressed, held, handler="MAIN_ProcessKeys"):
    for reg, val in [(UC_ARM_REG_SP,0x20004000), (UC_ARM_REG_LR,0x801ff01),
                     (UC_ARM_REG_R0,key), (UC_ARM_REG_R1,pressed), (UC_ARM_REG_R2,held)]:
        cpu.reg_write(reg, val)
    cpu.emu_start(sym[handler] | 1, 0x801ff00, count=30000)
    assert cpu.reg_read(UC_ARM_REG_PC) == 0x801ff00, (handler,key,calls)

def press(key, held=False, handler="MAIN_ProcessKeys"):
    edge(key,1,0,handler)
    if held:
        edge(key,1,1,handler)
    edge(key,0,int(held),handler)

def check(ok):
    global tests
    assert ok, (tests+1, key, calls)
    tests += 1

for key in range(10):
    reset()
    press(key)
    check(get("gInputBoxIndex") == 1 and not calls and not get("gWeatherRequested") and not get("gDopplerRequested"))

for key, name in enumerate(("ACTION_FM", None, "COMMON_SwitchVFOs", "COMMON_SwitchVFOMode",
                            "SCANNER_Start", None, "ACTION_Power", None, None, "RADIO_CheckValidChannel")):
    reset()
    press(15)
    assert get("gWasFKeyPressed")
    press(key)
    check(calls == ([name] if name else []) and not get("gWasFKeyPressed")
          and get("gCWRequested") == (key == 7)
          and get("gWeatherRequested") == (key == 5) and not get("gDopplerRequested")
          and get("gRequestSaveVFO") == (key in (1,9)) and get(v+43) == (key == 8))
for key in range(10):
    reset()
    press(15)
    press(key,True)
    expected = {8:["ACTION_BackLightOnDemand"],9:["ACTION_BackLight"]}.get(key,[])
    check(calls == expected and not get("gCWRequested") and not get("gDopplerRequested") and not get("gWeatherRequested"))
for key, name in [(0,None),(1,None),(2,"COMMON_SwitchVFOs"),(3,"APP_RunSpectrum"),
                  (4,"SCANNER_Start"),(5,None),(6,"ACTION_Power"),(7,None),(8,None),
                  (9,"RADIO_CheckValidChannel"),(10,"ACTION_Handle"),(14,"ACTION_Scan"),
                  (15,"COMMON_KeypadLockToggle")]:
    reset()
    press(key,True)
    check(not get("gCWRequested") and calls == ([name] if name else []) and get("gDopplerRequested") == (key == 0)
          and get("gWeatherRequested") == (key == 5) and get(v+43) == (key == 8)
          and get("gScanRangeStart",4) == (14552500 if key == 7 else 0))
reset(True)
press(7,True)
check(calls == ["MR_GetChannelAttributes","SETTINGS_UpdateChannel"] and get(v+46) == 1)
for mr in [False,True]:
    reset(mr)
    press(15)
    press(14)
    check(calls == ["ACTION_Scan" if mr else "SCANNER_Start"])
for key in (17,18):
    reset()
    press(15)
    press(key)
    check(get(v+39) != 4 and not get("gWasFKeyPressed") and not calls)
for key in (11,12):
    reset()
    press(15)
    press(key)
    check(get(e+22) in (4,6) and not calls)
for key in (0,3,5,7):
    for block in ("gInputBoxIndex","gScanStateDir"):
        reset()
        put(block,1)
        press(key,True)
        check(not calls and not get("gDopplerRequested") and not get("gWeatherRequested") and get(block)==1)
for key in range(10):
    for block in (e+24,"gLowBattery"):
        reset()
        put(block,1)
        press(key, True, "ProcessKey")
        check(get("gKeypadLocked")==4 and not calls and not get("gDopplerRequested") and not get("gWeatherRequested"))
for key in (11,12,14):
    reset()
    press(15)
    edge(key,1,0)
    snapshot = (list(calls),bytes(cpu.mem_read(e,272)))
    for _ in range(4):
        edge(key,1,1)
    edge(key,0,1)
    check(snapshot == (calls,bytes(cpu.mem_read(e,272))))
for key in (0,5):
    reset()
    put("gFmRadioMode",1)
    press(15)
    press(key)
    check(not get("gDopplerRequested") and not get("gWeatherRequested")
          and calls == (["ACTION_FM"] if key == 0 else []))
for key in (17,18):
    reset()
    press(key,False,"ProcessKey")
    check(calls == ["ACTION_Handle","ACTION_Handle"])
key=15
reset()
put(e+24,1)
press(key,True,"ProcessKey")
check(calls == ["COMMON_KeypadLockToggle"])
print(tests, "Fusion ELF routing scenarios passed")
