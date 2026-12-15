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

## Cycles 2–3 · first light and measurement

`5a768cd` deployed via [Actions](https://github.com/dmoliveira/CircuitBench/actions/runs/49510453946). `node tools/review.mjs https://dmoliveira.github.io/CircuitBench/` loaded the public URL in Chromium 160.0.8195.19 at 1440 × 900, exercised Run and Space, confirmed 2.899 mA, then paused, changed camera twice and resized. The rate read 1.00× during the capture (one desktop sample, no sustained frame-rate claim). [Live](../docs/images/bench.webp) · [oblique](../docs/images/oblique.webp) · [low](../docs/images/low.webp).

`999fc4d` added portable archives, offline assets and replay. `tests/project.test.ts` compares the full SHA-256 event export across archive reload with two noisy contacts; changing the return socket without updating the topology lock is rejected. Source and firmware are distinct revisions; an unassociated imported draft requires an explicit image choice. Replay covers input events from a fresh run, not topology edits or host UART traffic.

**Timing regression.** The original coupled RC sampler rearmed its deadline from the *next* instruction boundary. At cycle 16000 the last reading was from 15860 (3.135268 V), even though the standalone solver passed A03. The runtime now integrates on the absolute 160-cycle grid with additional shorter intervals at drive changes. The running `ReadA0` fixture measures 3.151444 V at cycle 16000, 4.965463 V at cycle 80000. Changes below 10⁻⁹ V/A between retained samples are coalesced for display; the full solver still advances. `tests/runtime.test.ts` guards the time and initial trace.

## Cycle 4 · direct manipulation

The [movement checks](../e2e/movement.pw.ts) drive real pointer events against a production build. [0227f39](https://github.com/dmoliveira/CircuitBench/actions/runs/49520680956) was checked on Pages: the LED dropped on d17/d19, and Undo restored 2.899 mA with the button held. [017a154](https://github.com/dmoliveira/CircuitBench/actions/runs/49522132415) adds a grouped move: moving SW1 six pitches left with Shift changes its four leads and the breadboard ends of W3/W4 together. Pressing the moved switch produced 0 V on D2, 4.93 V on D8 and 2.899 mA through LED1. The [animated recording](../docs/images/move.webp) comes from that interaction, with a ring marking the pointer.

The snap grid uses actual socket coordinates. It rejects occupied holes and incomplete footprints and warns about a shared conductor. It does not model insertion force, wire strain, full body collision or mechanical wear. Only jumper ends on the same physical strips can follow a part. An ordinary move leaves jumpers seated. The touch test uses Chromium's emulated touch events at 390 × 844.

## Native C3 investigation

The pinned upstream C3 model sets the strap but does not supply the generic GPIO block's offsets or map its IOMUX window. [The experimental patch](../packages/board-c3/qemu-7411393.patch) maps those registers and exposes an open-or-low input mask and read-only GPIO observations via private QMP stdio. See [native instructions](../apps/companion/README.md). No UART byte controls the GPIO result.

`PadC3.ino.merged.bin` SHA-256 `e5585ecde55e3d7abd06d90804318f7baf468b0e2ede2f378f05aaf392c1ef9c`. ROM SHA-256 `0de1e65020e803bea0d7443dca149d61895e01fca3bb9c82d073234eebd73f99`. Arduino-ESP32 3.3.7. [Pad samples](c3-pads.jsonl) show IO5 1→0→1→0→1 and enabled IO4 0→1→0→1→0, independently of the [console log](c3-pad-uart.log). The observed 840 ns from a changed input register read to the output update is a virtual `icount` difference only. It omits the wait to poll. The board, direct-register variants, interrupt paths and actual timing still need independent reference traces; E02 remains inconclusive for hardware compatibility.
