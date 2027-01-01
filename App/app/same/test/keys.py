"""Run the Fusion ELF main-screen handler on a virtual Thumb CPU, no device I/O."""
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_THUMB, UC_MODE_MCLASS
from unicorn.arm_const import UC_ARM_REG_PC, UC_ARM_REG_LR, UC_ARM_REG_SP, UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2

with open("build/Fusion/Dondji.fusion.elf", "rb") as source:
    elf = ELFFile(source)
    addr = {sym.name: sym.entry.st_value for sym in elf.get_section_by_name(".symtab").iter_symbols()}
    rom = [(seg["p_paddr"],seg.data()) for seg in elf.iter_segments() if seg["p_type"] == "PT_LOAD"]

for key, fn, pressed, held, screen, digits, expected in [
    (5,0,1,1,0,0,1), (5,1,0,0,0,0,1), (5,1,1,1,0,0,0),
    (5,0,1,0,0,0,0), (5,0,1,1,1,0,0), (5,0,1,1,0,1,0),
    (5,0,0,1,0,0,0), (7,1,0,0,0,0,3), (0,0,1,1,0,0,2),
    (0,0,0,1,0,0,0), (0,0,1,1,0,1,0)
]:
    cpu = Uc(UC_ARCH_ARM, UC_MODE_THUMB | UC_MODE_MCLASS)
    cpu.mem_map(0x08000000, 0x20000)
    cpu.mem_map(0x20000000, 0x4000)
    for base,data in rom:
        if data: cpu.mem_write(base,data)
    cpu.mem_write(addr["gWasFKeyPressed"], bytes([fn]))
    cpu.mem_write(addr["gScreenToDisplay"], bytes([screen]))
    cpu.mem_write(addr["gInputBoxIndex"], bytes([digits]))
    before = cpu.mem_read(addr["gEeprom"], 292)
    for reg,val in [(UC_ARM_REG_SP,0x20004000),(UC_ARM_REG_LR,0x801ff01),
                    (UC_ARM_REG_R0,key),(UC_ARM_REG_R1,pressed),(UC_ARM_REG_R2,held)]:
        cpu.reg_write(reg,val)
    cpu.emu_start(addr["MAIN_ProcessKeys"] | 1, 0x801ff00, count=5000)
    assert cpu.reg_read(UC_ARM_REG_PC) == 0x801ff00
    assert cpu.mem_read(addr["gWeatherRequested"],1)[0] == (expected == 1)
    assert cpu.mem_read(addr["gCWRequested"],1)[0] == (expected == 3)
    assert cpu.mem_read(addr["gDopplerRequested"],1)[0] == (expected == 2)
    assert cpu.mem_read(addr["gEeprom"],292) == before
print("11 Fusion ELF key cases passed")
