# Bench records

Record fixture, version, reference implementation, clock, sampling boundary and limitations with each comparison. Raw evidence belongs here. An untested or blocked item is not a pass.

## Cycle 1 · 15 December 2026

**Uno.** Arduino CLI 1.6.0, arduino:avr 1.8.7, avr-gcc 7.3.0-atmel3.6.1-arduino7, `arduino:avr:uno`, stock flags, no bootloader. `python3 tools/firmware.py` rebuilds application HEX and stripped ELF with symbols; `AVR_BIN` overrides the tool directory. SHA-256 of source, ELF and HEX in `fixtures/firmware/manifest.json`. Application reset at 0, 16 MHz, no fuse/boot timing. Compare [simavr v1.7](https://github.com/buserror/simavr/tree/1d227277b3d0039f9faef9ea62880ca3051b14f8) with AVR8js 0.21.1:

```sh
mkdir -p build
cc -O2 fixtures/references/uno.c -I"$SIMAVR/sim" "$SIMAVR"/obj-*/libsimavr.a -lelf -o build/ref
build/ref fixtures/firmware/ButtonLamp.elf > evidence/simavr.log
cp build/native.flash build/ButtonLamp.flash
build/ref fixtures/firmware/toggle.elf > evidence/toggle.log
cp build/native.flash build/toggle.flash
node_modules/.bin/tsx tools/compare.ts
```

`SIMAVR` is the built `simavr` subdirectory. For toggle use `avr-gcc -mmcu=atmega328p -nostdlib -o fixtures/firmware/toggle.elf fixtures/firmware/toggle.S` and `avr-objcopy -O ihex`. Flash bytes matched in both cases. F02: 17 observations including initial low, identical cycles after the single-cycle OUT boundary conversion. F01: byte stream and ordered levels matched. Stimuli at +100 and +300 ms from the **second LF byte callback**, not the end of a physical frame. D2→D8 delays were 99/86 cycles in simavr and 105/134 in AVR8js. The second LF arrived at 184969 vs 168921 cycles; UART callback spacing and resulting loop phase differ. No claim of identical sketch latency or baud waveform. See `ButtonLamp.json`, `toggle.json`, `simavr.log` and `toggle.log`.

**Electrical.** `ngspice -b -o evidence/rc.log fixtures/references/rc.cir` (repeat for divider), ngspice 47. Equal 10 kΩ pair: 2.500000 V; third 10 kΩ to ground: 1.666667 V. RC reference 3.16060 and 4.96631 V at 1 and 5 ms. `uv run --no-project --python 3.13 --with scipy==1.17.0 python tools/rc.py` feeds the product netlist solver to an independent adaptive comparison. Maximum error at 10 µs: 9.159 mV over 5 ms. This is an integration result, not a tolerance estimate for a physical part.

**C3 console.** `arduino-cli compile --fqbn esp32:esp32:esp32c3 --output-dir build/c3 fixtures/firmware/ConsoleC3` with Arduino-ESP32 3.3.7. Standard 4 MiB layout: bootloader 0x0, partitions 0x8000, boot_app0 0xe000, app 0x10000. Merged image SHA-256 `10b644115f0957ef91312e71e921dc75c43ec4ec35f9cc76509e61199007d261`. `QEMU_C3=/path/to/qemu-system-riscv32 python3 tools/console_c3.py` under Espressif `esp-develop-9.2.2-20261109` arm64 macOS (archive SHA-256 `18b6b9dc75463abce3a2f4c41feb93cc3c400938ced7d60e2cd7634622e250d7`). Correct marker and `?` reply, isolated snapshot, no network. No pad observation: see [decision 001](../decisions/001-boundaries.md).
