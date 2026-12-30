"""Exercise the linked channel save path, replacing only external flash I/O.
Run with the pre-change and current Fusion ELF as arguments.
"""
import sys
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_MCLASS, UC_MODE_THUMB, UC_HOOK_CODE
from unicorn.arm_const import (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2,
    UC_ARM_REG_R3, UC_ARM_REG_LR, UC_ARM_REG_SP, UC_ARM_REG_PC)


def run(path):
    cpu = Uc(UC_ARCH_ARM, UC_MODE_MCLASS | UC_MODE_THUMB)
    cpu.mem_map(0x08000000, 0x20000)
    top = 0x20004000
    cpu.mem_map(top-16384, 16384)
    with open(path, 'rb') as stream:
        elf = ELFFile(stream)
        symbols = {s.name.split('.')[0]: s.entry.st_value for s in elf.get_section_by_name('.symtab').iter_symbols()}
        for s in elf.iter_segments():
            if s['p_type'] == 'PT_LOAD' and s.data():
                cpu.mem_write(s['p_vaddr'], s.data())
    flash = bytearray(bytes(range(256))*256)
    sizes, depth, results = [], [], []
    regs = [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3]

    def transfer(cpu, pc, size, write):
        addr, buf, n = [cpu.reg_read(r) for r in regs[:3]]
        depth.append(top - cpu.reg_read(UC_ARM_REG_SP))
        assert addr+n <= len(flash)
        if write:
            sizes.append(n)
            flash[addr:addr+n] = cpu.mem_read(buf, n)
        else:
            cpu.mem_write(buf, bytes(flash[addr:addr+n]))
        cpu.reg_write(UC_ARM_REG_PC, cpu.reg_read(UC_ARM_REG_LR))

    for writing, name in enumerate(['ReadBuffer','WriteBuffer']):
        pc = symbols['PY25Q16_'+name] & ~1
        cpu.hook_add(UC_HOOK_CODE, transfer, writing, pc, pc)
    v = symbols['gEeprom'] + 128
    for ch in (0, 1, 511, 1023, 1024, 1030):
        for keep, check, group in ((1,0,1),(1,1,1),(1,1,25),(0,0,0),(1,0,0)):
            before = flash.copy()
            cpu.mem_write(v+46, bytes([group]))
            cpu.reg_write(UC_ARM_REG_SP, top)
            cpu.reg_write(UC_ARM_REG_LR, 0x801ff01)
            for reg, val in zip(regs, (ch, v if keep else 0, keep, check)):
                cpu.reg_write(reg, val)
            count = len(sizes)
            cpu.emu_start(symbols['SETTINGS_UpdateChannel'] | 1, 0x801ff00, count=100000)
            assert cpu.reg_read(UC_ARM_REG_PC) == 0x801ff00
            addr = 0x8000 + 2*ch
            before[addr:addr+2] = bytes([0 if keep else 7, group])
            if not keep and ch < 1024:
                before[0x4000+16*ch:0x4010+16*ch] = bytes(16)
            assert before == flash, (ch, keep, check, group)
            if check and group == 1:
                assert count == len(sizes)
            results.append(bytes(flash))
    print(path, len(results), 'cases, write lengths', set(sizes), 'deepest I/O call site', max(depth))
    return results, sizes


old, _ = run(sys.argv[1])
new, sizes = run(sys.argv[2])
assert old == new and set(sizes) == {2, 16}
