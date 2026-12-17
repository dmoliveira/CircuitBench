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

## Cycle 5 · live inputs and project history

In lab 07, a 50 CSS pixel horizontal drag from the centre of RV1 at 1440 × 900 used to move its pins to h12/h18/h24, pause the CPU and leave A0 floating. [fc2d6b5](https://github.com/dmoliveira/CircuitBench/actions/runs/49530731112) keeps the pins seated. The same motion took the wiper from 50% to 75%, A0 from 2.500 V to 3.750 V and `ReadA0` printed 768. The [desktop and touch checks](../e2e/controls.pw.ts) passed on Pages.

The [history check](../tests/history.test.ts) commits 520 distinct board translations and compares each restored position, including after a structured clone. A manual Chromium SVG run made 507 alternating keyboard moves, reloaded at 500 undo / 0 redo, undid all 500, reloaded at 0 / 500 and redid all 500. The library contained one draft. The earlier build lost the entire stack after reloading 84 moves.

**Offline recovery.** In a fresh Chromium profile against the production build, 503 keyboard moves, 12 undos and a sketch edit produced a 488 / 12 history split. After closing the browser process and reopening the same profile offline, the root URL restored both counts and the edited sketch in a single draft, powered off. The [browser tests](../e2e/projects.pw.ts) also cover concurrent tabs, explicit snapshots and a rejected modified file while the original simulation remains responsive.

The [archive checks](../tests/project.test.ts) include independent changes to the placement, source and replay. A v1 archive exported from Pages at 75% reopened and re-exported with a v2 lock, identical circuit and identical source. See [project format and limits](../docs/projects.md).

## Cycle 6 · switch contacts, RGB and ADC

The [recovery deployment](https://github.com/dmoliveira/CircuitBench/actions/runs/49532873826) passed all three project checks on public Pages. A 12-step pointer sweep from 50% to 91% previously needed 12 undos, with the first returning to 88%. The same sweep now needs one undo to return to 50%. [That check passed on Pages](https://github.com/dmoliveira/CircuitBench/actions/runs/49533482652).

The [new sketch](../fixtures/firmware/ColourMixer/ColourMixer.ino) was built by `python3 tools/firmware.py` with the pinned Uno toolchain. Application size 2,530 bytes; [hashes](../fixtures/firmware/manifest.json). The [runtime checks](../tests/runtime.test.ts) compare all eight active-low input patterns with the three output bits, serial text and branch currents. Disconnecting W10 removes the return: all three currents fall to zero. The [recording](../docs/images/mixer.webp) uses actual readings from the production site build. Recreate it with `node tools/mixer.mjs` against port 4197 with `img2webp` installed.

At 1440 × 900, clicking 30% across the DIP housing on the first mixer build opened the inspector with both contacts still open. At the same point the new control closes only pole 1: D2 = 0.00 V, D8 = 4.93 V, red = 2.899 mA. [Browser checks](../e2e/switches.pw.ts) cover oblique targeting, cancelling a slide, keyboard switching and touch replay. An early mobile check reproduced a missing final `511` after immediate reload: the UI had indicated Paused before the worker confirmed its final time. With the confirmed final frame the reloaded divider replay matches the original serial text.

The downloadable notebook has 57 schema-validated cells. All 19 Python cells executed, predicting codes 0, 341, 511 and 614 for the four switch positions. The [independent equations](../docs/teaching.md#two-switch-experiments) include closed-contact resistance. This comparison checks one simulated circuit and AVR8js, not the accuracy of a physical ADC.

**Independent DC reference.** Run `node_modules/.bin/tsx tools/switch-divider.ts` with ngspice installed. [Each reference circuit](../tools/switch-divider.ts) uses a separate 0.1 Ω resistor per closed switch and omits open branches. The four node voltages matched to within 1 nV; the largest observed absolute difference at the printed SPICE precision was 2.22 × 10⁻¹⁶ V. The test also compares the last serial code against the unrounded reference voltage.

The [switch deployment](https://github.com/dmoliveira/CircuitBench/actions/runs/49536369514) passed both switch browser checks on Pages. The hosted workbook matched the committed notebook byte for byte.

## Cycle 7 · differential probes and pulse measurements

* **Same step, different display.** With lab 12 at 500 µs/div and one 1 ms step, the former plot drew A0 to 5 ms. The click near 1 ms showed only `0.9944 ms`. The [new measurement check](../tests/measurement.test.ts) verifies the trace stops at 20% of the viewport; a cursor at 1 ms sees 3.151444 V, and at 2 ms there is no sample.
* **Timer1.** At RV1 = 50%, the former two-click reading was `2.0418902401127017 ms`. The [scope capture](../docs/images/pwm.webp) marks actual edges. Across 160 successive 10 ms windows, the latest complete period spanned 32,637–32,643 CPU ticks, with 16,381–16,387 ticks high. Each rounded to 50.2% duty. The analytic targets are 32,640 and 16,384 ticks. One noisy button press instead yields seven D2 edges in 6.36 ms; a 346 Hz estimate from the last pair of rises would be misleading.
* **Real export.** The [browser checks](../e2e/instruments.pw.ts) match marked PWM times to exported GPIO edges, stop on D2 falling before D8 rises, check eight VCD channels and exercise touch and keyboard cursors. In lab 19 the two drops were 2.898550725 V and 0.072463768 V with a 1 kΩ resistor, yielding 25 Ω. All 60 notebook cells validated with `nbformat`; each of the 20 Python cells executed with and without that exported file.

* **Public build.** All four instrument tests passed against [the deployed scope](https://github.com/dmoliveira/CircuitBench/actions/runs/49539994894); all 19 lesson links were present. The hosted `.ipynb` matched the committed file (SHA-256 `37f82199192058a86cc726dacd82b8a8c19ba2b2180fe17676bd83fcea916375`).
* **Current identity.** Imported the same `.cbench` with a diode named D8 downstream of pin D8 and stepped 1 ms on Pages. Previously `I:D8` was +4.186952 mA with no separate diode current. [The fix](https://github.com/dmoliveira/CircuitBench/actions/runs/49540491332) yields −4.186952 mA into the driver, +4.186952 mA into the diode and the same 4.895326 V pad voltage.

## Cycle 8 · notebook recovery

In Chromium with `localStorage` blocked, opening lab 19's notebook previously removed the entire application after a `SecurityError`. The [browser checks](../e2e/projects.pw.ts) exercise temporary notes in two lessons, a download and a subsequent step on a 390 px screen. With normal storage, returning from the notebook preserves a paused 3.151 V cursor reading, and reloading recovers the note and review mark. In separate production checks, Chromium printed all 78 numbered observations to A4 PDF at 1440 px and 390 px, including after a simulated quota error. `pdftotext` recovered every numbered line.

## Cycle 9 · resistance, current and the Wheatstone bridge

At the same e9/f9 sockets on the lab 18 divider, the original unpowered meter reported `Open` even with DS1.1 closed. It now reads 0.100 Ω. With power on, the contact drop is +16.667 µV and changes sign when the probes are swapped. The [meter checks](../e2e/meter.pw.ts) exercise physical and named probe placement, the split rail, loaded divider currents, GPIO polarity, removal, undo and worksheet logging.

In lab 20 an interrupted replay used to close S1 on power-off even when stopped before the first closure. The unpowered resistance changed to 461.54 Ω, then reverted to 500.00 Ω on reload. It now stays at 500.00 Ω through both operations. Completing the replay instead gives the closed contact. The [history checks](../tests/history.test.ts) also verify that undoing a board translation after a local save keeps shared parts.

**Independent bridge reference.** Run `node_modules/.bin/tsx tools/bridge.ts` with ngspice 47. The [script](../tools/bridge.ts) checks S1 open/closed with R5 at 1 kΩ, 2 kΩ and absent. For each of the six circuits, a separate SPICE operating point supplies 5 V, and a second netlist removes the supply and injects 1 A between the probes. The product instead applies a normalised 1 V for resistance. The observed maximum absolute differences were 1.581 × 10⁻¹² V, 9.192 × 10⁻¹⁶ A and 3.411 × 10⁻¹³ Ω. The last complete `ReadA0` line after 1,600,000 CPU cycles matched the quantised reference for all six cases. These are numerical comparisons at nominal values.

[Handout and answer key](../docs/teaching.md#bridge-practical) · recreate the image with `node tools/meter.mjs` against the production preview on port 4197. All 63 workbook cells validated with `nbformat`; the 21 Python cells ran with and without a real lab 19 trace.

**Pages.** [8ca90da](https://github.com/dmoliveira/CircuitBench/actions/runs/49546067105) passed seven meter tests, touch RC cursor logging, blocked worksheet storage and an offline RC step on the public URL. All 20 index links were present and the workbook matched the repository (SHA-256 `272ac1f93659a48481b5c84dbef141873c61183dbbb5eaa41193a5e51d2dbf6a`).

## Cycle 10 · serial byte integrity

**Regression.** Queue the first 4,000 characters of a repeating lower-case alphabet at 1 ms in [Echo](../fixtures/firmware/Echo/Echo.ino). Previously 3,985 came back. At tick 4,209,503 byte 252 completed during the transmit ISR. Writing `UCSR0A` to clear TXC, then `UCSR0B` to mask the empty-buffer interrupt, cleared RXC and its pending interrupt in AVR8js 0.21.1. The [board adapter](../packages/board-uno/index.ts) preserves unread data across both writes and flushes it on receiver disable, following [DS40002061B](https://ww1.microchip.com/downloads/aemDocuments/documents/MCU08/ProductDocuments/DataSheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf) §§20.7.6, 20.11.2–3. The same input now returns all 4,000 in order. The seven `hello` + CRLF callback ticks stayed at 32837, 49564, 66270, 82977, 99770, 116476 and 133182. The ButtonLamp and toggle records match the original files byte for byte.

**Independent comparison.** Build `build/ref` as in cycle 1, then run `node_modules/.bin/tsx tools/echo.ts`. Both engines load identical 1,468-byte flash (`4061931698aecc1331b0541a64e4a4d3e0d8cf777fcac58b048ab508c4896591`). Each row is a fresh reset. The first input is offered at the first instruction boundary at or after 16,000 ticks. simavr v1.7 receives one byte per empty-FIFO notification; the browser model queues the next at RX completion. Each engine clocks its own receiver. Both match the UTF-8 input byte for byte.

| Packet | Bytes | simavr first → last TX tick | CircuitBench first → last TX tick |
| --- | ---: | ---: | ---: |
| `hello` + CRLF | 7 | 34487 → 144515 | 32837 → 133182 |
| `héllo` + CRLF | 8 | 34487 → 162848 | 32837 → 149888 |
| Repeating `a`–`z` | 4,000 | 34487 → 73377247 | 32837 → 66844596 |

This comparison checks data and order. The [simavr baud calculation](https://github.com/buserror/simavr/blob/1d227277b3d0039f9faef9ea62880ca3051b14f8/simavr/sim/avr_uart.c#L234-L242) includes an extra parity slot even for 8N1. The engines also differ in buffering and input pacing. These callback intervals do not establish physical UART timing.

## Cycle 11 · serial timing and scope alignment

**Framing and retention.** The [measurement checks](../tests/measurement.test.ts) change framing during one capture, verifying 8N1 at 104 µs/bit, 7E2 at 52 µs/bit, odd parity and suppression in synchronous mode. In a 4,600-byte UTF-8 run at phone width, the retained suffix matched all 3,576 expected bytes, the evicted selection expired and electrical history remained complete. A separate 8,400-write check varied the registers and compared each of 3,280 retained bytes against its original format after 5,120 evictions.

**Same input duration, different backlog.** The [touch check](../e2e/instruments.pw.ts) closes S1 for one 1 ms step, after either 1 or 12 initial steps. The serial text `READY\r\nUP\r\nDOWN\r\nUP\r\n` was identical. In the first trial D8 rose at 16,169 ticks and the first `D` was written at 185,636. In the second the corresponding ticks were 192,095 and 192,239. The latter pair spans just 0.045% of the original 20 ms scope width. Zooming to 1 µs/div separates the cursors by 90% of the plot without changing `cursorPs` in JSON. Recreate the [comparison](../docs/images/latency.webp) with `node tools/latency.mjs` against the production preview on port 4197.

All 66 notebook cells validated with `nbformat`. All 22 Python cells executed with no files, then with the eight-byte [Echo](../fixtures/firmware/Echo/Echo.ino) CSV and each lab 21 JSON export. The raw-event analysis independently recovered 10,591.6875 µs and 9.0000 µs. These are firmware-to-peripheral observations in the browser simulation; see [the teaching notes](../docs/teaching.md#serial-practical).

**Pages.** [7150458](https://github.com/dmoliveira/CircuitBench/actions/runs/49553018748) passed six public Chromium checks: UTF-8 Echo, both latency trials, byte-to-scope correlation, PWM, a 1 ms RC cursor and offline recovery of the RC lesson. All 21 lesson links were present. The published notebook SHA-256 matched the repository (`55ad5d3345756c418c6c2992720c9cd4544543a3256e083c82360973dd6d6d84`).

## Cycle 12 · Uno ADC transfer curve

**F04 · static A0 sweep.** Load the same [ReadA0 sketch](../fixtures/firmware/ReadA0/ReadA0.ino) as ELF and HEX, at 16 MHz, application reset at zero, 5 V AVCC, no bootloader. The loaded 1,890-byte flash SHA-256 is `f8c297976ea47fe8363eb3ebf212a16d22c6096de073fe1c684a4d38fce24e0d`. For every integer millivolt from 0 to 5,000, reset the MCU and observe ADCL and ADCH after the sketch starts printing its first result. [simavr v1.7](../fixtures/references/adc.c) receives millivolts on its ADC0 IRQ. [CircuitBench](../tools/adc.ts) solves an unloaded 5 kΩ divider with one ohm of lower leg per millivolt; the endpoints are direct rail connections. The largest difference from the specified input was 8.882 × 10⁻¹⁶ V.

```sh
cc -O2 fixtures/references/adc.c -I"$SIMAVR/sim" "$SIMAVR"/obj-*/libsimavr.a $(pkg-config --cflags --libs libelf) -o build/adc-ref
node_modules/.bin/tsx tools/adc.ts
```

Both engines visited all 1,024 codes monotonically. **2,498 agreed; 2,503 differed by one count.** [First millivolt in each bin](adc-thresholds.csv) encodes both complete step functions; the script also writes all 5,001 rows to `build/adc-ramp.csv`. Code 512 starts at 2,500 mV in CircuitBench and 2,503 mV in simavr; 1023 starts at 4,996 mV and 5,000 mV respectively.

The [simavr source](https://github.com/buserror/simavr/blob/1d227277b3d0039f9faef9ea62880ca3051b14f8/simavr/sim/avr_adc.c#L137-L140) multiplies by 1,023 before integer division. CircuitBench uses AVR8js's `floor(1024 × Vin / Vref)` clipped to 0…1023. [DS40002061B](https://ww1.microchip.com/downloads/aemDocuments/documents/MCU08/ProductDocuments/DataSheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf) §24.7 gives the 1,024 scale; §24.6.3 describes ideal transitions at half-LSB offsets. The floor convention is explicit, not a claim of ideal or physical accuracy. F04 covers monotonicity and documented boundaries for this Uno configuration only.

### Sample timing

The original callback captured the last available grid voltage (0.428301 V at tick 1,440) when ReadA0 requested a conversion at tick 1,486. On the charging 1 kΩ / 1 µF example the sketch therefore printed **87**. The [Uno adapter](../packages/board-uno/adc.ts) now uses the acquisition and completion deadlines in DS40002061B Table 24-1. ADEN at tick 1,403, prescaler 128, first ADC edge after the request at 1,531. Hold due at 3,259, observed at 3,260 (203.75 µs), result ready at 4,731. The 0.917587 V sample gives **187**; the analytic value at that tick is 0.921669 V. The first serial callback is later still, at tick 6,648. The original 1 ms reading stays at 3.151443938 V.

The same flash in simavr requested ADC0 at tick 3,278 on all 5,001 static trials. [Its scheduler](https://github.com/buserror/simavr/blob/1d227277b3d0039f9faef9ea62880ca3051b14f8/simavr/sim/avr_adc.c#L301-L313) waits 14 full divider periods from the register write, instead of waiting for the next prescaler edge then 13.5 periods. This explains the 18-tick difference. F04 covers the static transfer function, not identical acquisition timing.

[Regressions](../tests/runtime.test.ts) move the dial between request and hold, change it again at the paused hold boundary, replay those inputs, disable a pending conversion, exercise the internal reference and check floating inputs before and after a known sample. The static sweep retained the same thresholds. All six [bridge cases](../tools/bridge.ts) still agreed with ngspice to 1.581 × 10⁻¹² V and gave the expected UART codes.

## Cycle 13 · ADC instrument and lab 22

**Production build, 14ab8a8.** 39 unit tests, 36 browser checks and the separate compiler/QEMU companion check passed. [Browser tests](../e2e/instruments.pw.ts) cover a floating pin after unplugging W3, the fallback code in Serial, CSV and JSON, reconnecting via Schematic Undo, touch selection of a bit, worksheet logging and both exact cursor ticks. In a separate 513-conversion test, 128 conversions expired without clipping the electrical trace. Checked compact and expanded layouts at widths 320–1440 px and expanded landscape at 568 × 320.

[Two runs](../tools/acquisition.mjs) of the same ReadA0 image with C1 = 1 and 2 µF gave codes **187** and **98**. Scope readings rose 0.356891 V and 0.202440 V in the same 91.9375 µs interval. Both complete lines matched after five 1 ms steps. The [answer key](../docs/teaching.md#adc-practical) uses the recorded scope states at hold and result delivery. `nbformat` validated 69 cells. All 23 Python cells ran with no input files and with each browser export, independently recovering both codes from the integration grid and the hold tick.

**Pages.** [1422bfb](https://github.com/dmoliveira/CircuitBench/actions/runs/49558235913) passed nine public Chromium instrument checks, including both ADC exercises. The published index linked all 22 labs. The hosted workbook matched the tested file, SHA-256 `a36c57ef87864ebf4ac2592b09d9b76ae41013379b70097498eddb57098761ec`.

## Cycle 14 · Timer1 PWM

**F03 · pass for the [Dial sketch](../fixtures/firmware/Dial/Dial.ino) on Uno D9.** Three independent executions of each of nine initial inputs. [Raw observations](pwm.jsonl) · [comparison](../tools/pwm.ts) · [simavr harness](../fixtures/references/pwm.c) · [SimulAVR harness](../fixtures/references/pwm.cpp). All loaded the same 2,358-byte application from ELF or HEX, SHA-256 `8b9b715dd3da40af396f2113b9cb4749fe85fcf9b19e3a9383fc545eb4024e0a`. The loader check includes initialised data. Each process starts at application reset without a bootloader. Time is in **CPU ticks at 16 MHz**, with D9 initially undriven. No prescaler synchronisation or per-edge realignment.

The first column sets A0 in millivolts, AVCC = 5 V. CircuitBench solves the lab 11 potentiometer and LED load, substituting direct wires at the two exact rails. The native engines receive constant voltages and observe the PB1 output stage, without an analogue load. All three run through 400,000 ticks (25 ms), before the second call to `analogWrite`. Each JSON line includes final ADC and timer registers and `[tick, level]` pairs for D9, starting with its first drive. `uart` pairs are `[write tick, byte]` where available.

| A0 (mV) | CircuitBench ADC | `sample / 4` | Expected D9 | High ticks per period |
| ---: | ---: | ---: | --- | ---: |
| 0 | 0 | 0 | Low | — |
| 30 | 6 | 1 | PWM | 128 |
| 1,262 | 258 | 64 | PWM | 8,192 |
| 2,500 | 512 | 128 | PWM | 16,384 |
| 2,513 | 514 | 128 | PWM | 16,384 |
| 3,764 | 770 | 192 | PWM | 24,576 |
| 4,970 | 1,017 | 254 | PWM | 32,512 |
| 4,999 | 1,023 | 255 | Low then high | — |
| 5,000 | 1,023 | 255 | Low then high | — |

**Timing.** [DS40002061B](https://ww1.microchip.com/downloads/aemDocuments/documents/MCU08/ProductDocuments/DataSheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf) §16.9.4 and Tables 16-3/4 specify non-inverting, phase-correct 8-bit PWM: `TCCR1A = 0x81`, `TCCR1B = 3`. The counter goes up to 255 and down. A period takes `2 × 255 × 64 = 32,640` ticks; high time takes `2 × OCR1A × 64`. The [Arduino core](https://github.com/arduino/ArduinoCore-avr/blob/1.8.7/cores/arduino/wiring_analog.c#L96-L146) instead uses ordinary digital outputs at 0 and 255, leaving the compare unit disconnected.

* **SimulAVR** `32985f745c237bf8dcd2718235d01c8b1fb0491d` uses the ATmega328 model with the same Timer1 mode and pin. Each `Step` clocks the hardware once; the harness avoids rounding 62.5 ns to an integer nanosecond. All 66 periods and 68 high intervals were exact. CircuitBench gave the same ordered levels and counts with interval errors of **−3 to +3 ticks** (limit ±4 ticks for instruction-boundary observation). The LED current was positive exactly when D9 was high.
* **Phase is different.** At 2,500 mV the first rising edges were at ticks 25,792 and 25,818. Across all 140 PWM edges CircuitBench was 26–29 ticks later. SimulAVR shares a free-running divider, as described in §17.2. AVR8js 0.21.1 starts a new divider at the update callback (`TCCR1B = 3` written at 1,368, applied at 1,370). The difference is less than a prescaler interval. F03 covers period, duty and endpoint levels, not absolute phase, dynamic compare changes or other timer modes.
* **simavr v1.7** drives both endpoint levels correctly, but has [no Timer1 mode 1 entry](https://github.com/buserror/simavr/blob/1d227277b3d0039f9faef9ea62880ca3051b14f8/simavr/cores/sim_megax8.h#L237-L253). It produces no PWM transitions. At 2,513 mV all three agree on ADC 514, compare 128 and both control registers, excluding ADC quantisation as the cause. At 2,500 mV simavr prints 511, consistent with [F04](#cycle-12--uno-adc-transfer-curve).
* **Exact rail.** At 5,000 mV SimulAVR's `libsim/hwad.cpp` `ConversionUnipolar` returns 1,024 without saturation. Dial therefore requests 256 instead of taking the full-on branch. At 4,999 mV both SimulAVR and CircuitBench read 1,023 and hold D9 high after setup. At 5,000 mV the independent full-on check is simavr, which also reads 1,023. The out-of-range result is retained in the record.

Reproduce with `SIMAVR` as in cycle 1, and a separate full checkout of [SimulAVR](https://git.savannah.nongnu.org/git/simulavr.git) at the revision above in `SIMULAVR`. On Apple Clang 21, rename the plain text file `include/elfio/version` to `version.txt` in that checkout to avoid shadowing the C++ `<version>` header. No changes to emulator logic.

```sh
mkdir -p build
cmake -S "$SIMULAVR" -B "$SIMULAVR/build" -DCMAKE_POLICY_VERSION_MINIMUM=3.5 -DCMAKE_BUILD_TYPE=Release
cmake --build "$SIMULAVR/build" --target sim_static
c++ -std=c++11 -O2 fixtures/references/pwm.cpp -isystem "$SIMULAVR/include" "$SIMULAVR/build/libsim/libsim_static.a" -o build/pwm-simulavr
cc -O2 fixtures/references/pwm.c -I"$SIMAVR/sim" "$SIMAVR"/obj-*/libsimavr.a $(pkg-config --cflags --libs libelf) -o build/pwm-simavr
node_modules/.bin/tsx tools/pwm.ts
```

## Cycle 15 · PWM filter

**[Lab 23](https://dmoliveira.github.io/CircuitBench/?lab=23) · [results in volts](filter.csv) · [comparison script](../tools/filter.ts).** Run `node_modules/.bin/tsx tools/filter.ts` with ngspice 47 on the path. The Uno executes the same Dial image as cycle 14. Set RV1 to 25%, 50% or 75%, and start each switch position from reset with C1 discharged. Use the last complete D9 period in the final 10 ms of a 150 ms run. Each pair of measurements in the CSV uses the same rising-edge ticks. Each engine solves its own loaded output voltage.

The SPICE deck uses every observed D9 transition from startup, with a 1 ns ramp centred on the instruction tick. A source initially at 0 V drives 25 Ω, R1 = 1 kΩ and R2 = 9 kΩ in series into C1 = 1 µF to ground. When closed, S1 places 0.1 Ω across R2 only. SPICE uses `uic`, 1 µs maximum step and `reltol=1e-9`. CircuitBench uses the usual 10 µs backward-Euler grid with extra steps at driver edges; its scope holds each recorded voltage until the next event. This tests the electrical response to a matched stimulus; independent **timer** evidence is in cycle 14.

| RV1 | S1 closed · Vpp, bench / SPICE | S1 open · Vpp, bench / SPICE |
| ---: | ---: | ---: |
| 25% | 1.75635 / 1.76395 | 0.19103 / 0.19114 |
| 50% | 2.29133 / 2.30080 | 0.25401 / 0.25414 |
| 75% | 1.73933 / 1.74682 | 0.18906 / 0.18915 |

Maximum absolute differences across six cases: **0.050 mV mean**, **0.841 mV RMS**, **4.952 mV minimum**, **5.009 mV maximum** and **9.474 mV peak to peak**, rounded up. The larger ripple discrepancy is for the faster filter at 50%. The [worksheet](../docs/teaching.md#filter-practical) derives the continuous-time prediction separately.

**Production checks.** 40 unit tests, 37 browser checks and the separate native companion test passed. The [touch test](../e2e/instruments.pw.ts) measures both switch positions, logs both readings and compares exported ticks and statistics before and after fitting and zooming. Checked layouts from 320 to 1440 px, including expanded 568 × 320. `nbformat` validated all 72 cells; all 24 Python cells ran without captures and with each switch export. Recomputing mean, Vpp and RMS from the raw events differed from the JSON summary by at most 1.34 × 10⁻¹⁵ V.

## Cycle 16 · Wire-level SPI

**B01 passes for [ShiftLab](../fixtures/firmware/ShiftLab/ShiftLab.ino) and the [CB8](../docs/models.md#cb8-shift-register) in [lab 24](https://dmoliveira.github.io/CircuitBench/?lab=24).** The 2,820 loaded bytes have SHA-256 `64f628a7d20ccaf985476728cad951cba44a1b278ed8f5c4c0d1a6081929925a`. Uno, AVR8js 0.21.1, 16 MHz, cycle zero at reset, instruction-boundary GPIO, CS active low, three 8-bit words under one selection. Excludes hardware SPI timing, other word widths and commercial devices.

[Wire captures and both decodes](spi.jsonl) · [Fixture](../tools/spi.ts) · [Python API v3 runner](../tools/sigrok-spi.py). Reproduce from the repository after `npm ci` with Python 3 and this external checkout:

```sh
git clone --branch libsigrokdecode-0.5.3 --depth 1 https://github.com/sigrokproject/libsigrokdecode.git build/libsigrokdecode
SIGROKDECODE=build/libsigrokdecode node_modules/.bin/tsx tools/spi.ts
```

The runner checks the SHA-256 of [upstream `pd.py`](https://github.com/sigrokproject/libsigrokdecode/blob/97991a3919da6a07c4c87308ae66fb441bd512e3/decoders/spi/pd.py) before executing it unchanged. Each `levels` array contains `[tick, D13 clock, D12 MISO, D11 MOSI, D10 select]`, starting when all four lines have definite levels. The host supplies channel changes and decoder settings. Sigrok independently identifies select edges, samples and bytes from the same wires. This comparison tests decoding; it does not independently measure the Uno's clock speed.

| Mode | Edge | First → last sample, MSB first | First → last sample, LSB first |
| ---: | --- | ---: | ---: |
| 0 | Rising | 2949 → 12983 | 2914 → 12863 |
| 1 | Falling | 3019 → 13053 | 2984 → 12933 |
| 2 | Falling | 2949 → 12983 | 2914 → 12863 |
| 3 | Rising | 3021 → 13055 | 2986 → 12935 |

All 384 selected clock transitions followed the expected polarity and phase. Both decoders agreed on **16 select transitions, 192 sample ticks and 24 MOSI/MISO pairs**. The known pattern `A6 3D 00` produced `96 A6 3D` (MSB first) or `69 A6 3D` (LSB first). All eight firmware reports agreed. The [negative tests](../tests/shift.test.ts) check a wrong sample edge, broken clock, floating data, missing wires and simultaneous opposing drivers. Two CB8 outputs with opposite preloads give approximately 2.5 V and `X`; both release after deselection.

**Replay regression.** Three switch changes while paused at tick 4201 originally produced 130 electrical states live but just 128 after replay. The worker now solves each change in order. After a schema 2 round trip all 130 states and 48 UART callbacks match, including the transition from mode 0 MSB to mode 3 LSB.

**Production checks.** 46 unit tests, 39 browser checks and the separate native companion test passed. The [touch exercise](../e2e/instruments.pw.ts) matches sample 7347 in SPI, VCD and worksheet notes. A selected transfer expired after clipping, disabled logging and recovered via Latest. Layouts checked at 320–1440 px and expanded 568 × 320. `nbformat` validated 75 cells; all 25 code cells ran without data and with the normal, reversed, wrong-phase and unplugged browser exports.

## Cycle 17 · Wire-level I2C

**B02 passes for the absent CB-T in [lab 25](https://dmoliveira.github.io/CircuitBench/?lab=25).** [ThermoBus](../fixtures/firmware/ThermoBus/ThermoBus.ino), 2,904 loaded flash bytes, SHA-256 `84e0e9e82e8028d42bf2bc3bc04521bdde731fe3c2ad01248c4d8eea752e833c`. Uno 16 MHz, AVR8js 0.21.1, reset tick zero, software I²C at GPIO instruction boundaries. [CB-T and wiring](../docs/models.md#cb-t-thermometer) · [raw captures and both decodes](i2c.jsonl) · [Arduino and electrical checks](../tests/thermometer.test.ts).

To reproduce, use `npm ci`, Python 3 and the libsigrokdecode 0.5.3 checkout from cycle 16:

```sh
SIGROKDECODE=build/libsigrokdecode node_modules/.bin/tsx tools/i2c.ts
```

The [runner](../tools/sigrok-i2c.py) verifies [upstream `pd.py`](https://github.com/sigrokproject/libsigrokdecode/blob/97991a3919da6a07c4c87308ae66fb441bd512e3/decoders/i2c/pd.py) against SHA-256 `bd28a545d42d61b2c82688d8a3c056d09af3c968890312159fbc01dc807ea6ba`. It passes only unmodified `[tick, SCL, SDA]` levels and the sample rate to this external decoder. The [comparison](../tools/i2c.ts) requires exact agreement on START, repeated START, STOP, addresses, direction, bytes, each ACK/NACK and its tick, and every data sample tick. The captures end after two exchanges per cold boot.

| Setup | Address | First → second reply (hex) | Firmware report after second exchange |
| --- | --- | --- | --- |
| 25 °C | `48` | `80` → `19` | `0x48 TEMP 25 C` |
| −30 °C | `48` | `80` → `E2` | `0x48 TEMP -30 C` |
| 110 °C | `48` | `80` → `6E` | `0x48 TEMP 110 C` |
| −20 °C, S1 and DS1.1 closed | `49` | `80` → `EC` | `0x49 TEMP -20 C` |
| DS1.2 closed | `48` | `CB` → `CB` | `0x48 ID CB` |
| S1 only, U1 absent, or W7 absent (three runs) | `48` | No reply on either attempt | `0x48 NACK` |

Both decoders matched **16 STARTs, 10 repeated STARTs, 16 STOPs, 46 bytes, 30 ACKs, 16 NACKs and 414 rising samples**. Ten NACKs are normal end-of-read responses and six are missing address acknowledgements. At tick **7428** the Uno sinks zero current in both cases. With U1, SDA measures 26.455 mV and the target sinks 1.0582 mA; without it SDA reads 5 V. Missing pull-ups yield `Z` and are checked separately because sigrok takes two-state inputs. Independent agreement covers decoding of the same events, not hardware clock fidelity, TWI, clock stretching or arbitration.

**Release checks.** 52 unit tests, 41 production browser checks, one companion check. The [browser exercises](../e2e/instruments.pw.ts) cover removal and Undo, alternate probes, `WAIT`, an address change, ID read, VCD, worksheet and CSV. Archived stimuli replay the signed temperature, address mismatch, recovery and ID with identical trace, serial and register state. Verified expired selections disable logging and recover via Latest. Checked 23 layouts from 320 to 1440 px including expanded 568 × 320. `nbformat` validated 78 cells; all 26 Python cells ran with no captures and with cold boot, room, −20 °C, missing reply and ID exports.

## Cycle 18 · Seven-segment display

**[Lab 26](https://dmoliveira.github.io/CircuitBench/?lab=26) · [CB-7](../docs/models.md#cb-7-display) · [HexDial](../fixtures/firmware/HexDial/HexDial.ino).** AVR8js 0.21.1, Uno at 16 MHz. Loaded flash 2,664 bytes, SHA-256 `81591f10f822733b61ce1e12e6216c3102d5c4d8241d2944f8d174da04bc932a`. [Source, HEX and ELF hashes](../fixtures/firmware/manifest.json).

The [independent DC deck](../tools/display.ts) uses 0 or 5 V sources with 25 Ω output resistance, one limiter per segment, and ngspice behavioural current sources `max(0, (Va − Vk − 2)/10)`. It derives source levels from the expected glyph and sense voltage independently of the simulator’s driver state. The simulation starts with the same dial and switch settings, runs the compiled image to the 64,000 tick boundary and checks the serial command. The comparison tests the declared static model, not real LED tolerances, transitions or optical brightness.

```sh
npm ci
mkdir -p build
node_modules/.bin/tsx tools/display.ts > build/display.jsonl
```

[70 records](display.jsonl), ngspice 47. For each common polarity: all 16 digits × both decimal-point states, then an 8 with W7 absent, R7 at 2.2 kΩ, or the opposite display fitted. Arrays are in a, b, c, d, e, f, g, dp order. `volts` and `spiceV` measure the eight GPIO nodes, `amps` and `spiceI` are positive from anode to cathode. All 560 voltage pairs agreed within 1 nV and 560 current pairs within 1 pA. Maximum absolute differences were 4.45 × 10⁻¹⁵ V and 4.99 × 10⁻¹⁷ A or less.

| Command | Change | Measured | D5 | g current | Sum |
| --- | --- | --- | ---: | ---: | ---: |
| `CC 8 mask 7F` | None | 8 | 4.928 V | 2.899 mA | 20.290 mA |
| `CC 8 mask 7F` | Remove W7 | 0 | 5.000 V | 0 mA | 17.391 mA |
| `CC 8 mask 7F` | R7 = 2.2 kΩ | 8 | 4.966 V | 1.342 mA | 18.734 mA |
| `CC 8 mask 7F` | Anode part on ground | Dark | 5.000 V | 0 mA | 0 mA |
| `CA 8 mask 7F` | Anode part on 5 V | 8 | 0.072 V | 2.899 mA | 20.290 mA |

[Model tests](../tests/display.test.ts) also check open common, 100 Ω overload, signed driver current, separate packages, rotation, deletion, undo and archive replay. [Browser exercises](../e2e/display.pw.ts) cover the physical and schematic views, touch, SVG, wiring changes, multimeter and JSON export. `nbformat` validated 81 cells. All 27 Python cells ran with no captures and with five browser exports (8, open g, reversed, corrected anode and B with point).

## Cycle 19 · Classroom replays

[Classroom release](https://github.com/dmoliveira/CircuitBench/releases/tag/lab-26) · [Interactive notebook](https://dmoliveira.github.io/CircuitBench/?lab=26#notebook) · [Teaching guide](../docs/teaching.md#pair-challenge)

The downloaded ZIP has SHA-256 `a818a016e8308e05fa607b358d5286812941029ebc550829f5b7acc8ecb27489`. All 15 entries listed in `SHA256SUMS` verified, including the two-page PDF. The standalone PDF matched that entry (`6d8b7b1ccbb9a2e078f36bf816fda0bba59c193b99a93f67801e157c250f8c96`).

The [four cases](../packages/lessons/classroom.ts) request the same inputs: RV1 at 9%, 97% and 53% at ticks 1,297,605, 2,553,607 and 3,606,408, then S1 closed and open at 4,736,009 and 6,024,012. Stop at **7,060,814** (441.300875 ms). The worker applies each change at the first available AVR instruction boundary. In the common-anode runs the first change is applied at **1,297,606**, one tick (62.5 ns) after the requested time. All other deadlines are exact. Replaying the applied ticks reproduced the same electrical and serial records.

Each capture has **38 electrical states, 85 UART bytes and 22 ADC results**. Compare 01 against 02 and 03 against 04: timestamps, serial and ADC agree within each pair. Both faults show 0 instead of 8, with 17.391 instead of 20.290 mA. A single D5 → a8 repair and Undo reverse the effect. All four JSON exports on a 390 px offline touch bench matched the public files byte for byte; 04 also matched after reloading the autosave offline.

Rebuild a pack with the **current** notebook, instructions and [editable print layout](../docs/classroom/display/worksheet.html). The [builder](../tools/classroom.ts) locks and reopens each project, runs the Uno image and generates the traces, PDF and checksums in `build/classroom-26/`.

```sh
npm ci
npx playwright install chromium --only-shell
node_modules/.bin/tsx tools/classroom.ts
```

Two builds on the same machine with Playwright 1.66.0 produced identical ZIPs. PDF rendering depends on the Chromium version and system fonts. All 16 inner project entries and four traces matched the original release, independently of archive timestamps and updated teaching materials. The current notebook passed `nbformat` validation and all 27 Python cells ran with no data files, a single faulty capture, and both classroom pairs.

## Cycle 20 · Rotary encoder

[Lab 27](https://dmoliveira.github.io/CircuitBench/?lab=27) · [Raw records](encoder.jsonl) · [Fixture](../tools/encoder.ts) · [Model](../docs/models.md#cb-q24-rotary-encoder) · [Uno sketch](../fixtures/firmware/CountTurns/CountTurns.ino)

Each run starts with a fresh Uno, 16 MHz, no bootloader, A on D2, B on D3 and both pull-ups enabled by the sketch. At tick 16,000 the wires read `11`. `motion` is a queue of signed quarter-steps requested at that instant, with one step due every 64,000 ticks. Capture ends one step interval after the last nominal change. Both engines load the same 2,564 flash bytes, SHA-256 `93e939d37a3b3c182d3bc153dcb394335c30720bd7b697c8e5f96683bb401e3f`.

| Cold boots | Raw changes per run | Held ≥1 ms | Net steps | Serial after `READY 0` |
| --- | ---: | ---: | ---: | --- |
| CW / CCW | 4 | 4 | +4 / −4 | `CW 1` / `CCW -1` |
| Same directions, bounce | 20 | 4 | +4 / −4 | Same |
| Backtrack `+2 −1 −5 +8 −2`, bounce | 90 | 18 | +2 | `CCW -1`, `CW 0`, `CW 1` |
| Full turn | 96 | 96 | +96 | `CW 1` through `CW 24` |
| CW with W1/W2 swapped, clean / bounce | 4 / 20 | 4 | −4 | `CCW -1` |
| Open A / open B | 2 | 2 | 0 | None |
| Open COM | 0 | 0 | 0 | None |
| A and B shorted, clean / bounce | 2 / 10 | 2 | 0 | `SKIP` twice |

**Wire observation.** `levels` contains `[tick, D2, D3]`, including the initial reading. The [API v3 runner](../tools/sigrok-encoder.py) passes D2 as bit 0, D3 as bit 1 to the [upstream Gray code decoder](https://github.com/sigrokproject/libsigrokdecode/blob/97991a3919da6a07c4c87308ae66fb441bd512e3/decoders/graycode/pd.py). It verifies the decoder and `srdhelper` hashes, and reads the decoder's increment and count before each subsequent wait, including the last. For the second pass Python independently selects complete intervals lasting at least 16,000 ticks and merges equal levels. `observed` and `sigrok` each contain `[tick, increment, running count]`. Here `2` encodes an ambiguous half-cycle (±π), counted as zero. The UI and CSV show `SKIP`.

**All 274 raw and 146 filtered records matched exactly**, including 12 and 4 ambiguous transitions respectively. This tests decoding of known two-state signals. The [model tests](../tests/encoder.test.ts) cover floating gaps, same-tick changes and the hold boundary separately. Stable values are stamped at the start of the qualifying interval, not the time a decoder can first confirm them.

**Firmware observation.** The [simavr harness](../fixtures/references/encoder.c) receives just the end tick and the measured input levels. It verifies both pull-ups, applies each pair before executing another instruction and reads back PIND. `simavr.levels` stores actual ticks. All **287 input pairs** matched, applied 0–3 ticks after the requested times. Both engines produced identical sequences of **364 UART bytes and 46 D8 levels**, including D8's initial low at each reset. Each `uart` or `d8` entry keeps `[tick, value]`. Maximum absolute differences were **704 ticks** for a transmit callback and **191 ticks** for D8. For the bouncing CW click the final B rise is at 281,600; D8 rises at 297,784 in CircuitBench and 297,956 in simavr. Polling phase and UART scheduling differ. This comparison does not calibrate real contact bounce, interrupt latency or UART bit timing.

Use the built simavr v1.7 `simavr/` directory from cycle 1 and the libsigrokdecode 0.5.3 checkout from cycle 16:

```sh
mkdir -p build
cc -O2 fixtures/references/encoder.c -I"$SIMAVR/sim" "$SIMAVR"/obj-*/libsimavr.a $(pkg-config --cflags --libs libelf) -o build/encoder-ref
SIGROKDECODE=build/libsigrokdecode node_modules/.bin/tsx tools/encoder.ts
```

**Bench and workbook.** With the production preview at port 4197, `node tools/encoder-chart.mjs` captures the [handout](../docs/images/encoder.webp) and writes both `build/encoder-{raw,stable}/encoder.csv` files. It checks measured levels, LED current, UART callbacks and both CSV decodes against the bouncing CW reference. All 84 notebook cells passed `nbformat` validation; all 28 Python cells ran without data and with each CSV. A falling-edge counter saw five A falls raw and one after filtering. Both signed sums were +4. An offline 390 px touch run retained 25 electrical states and 15 UART bytes. After reload the 20-event replay reproduced the 31,823-character JSON export exactly.

## Cycle 21 · Polling vs interrupts

[Run the six cases](https://dmoliveira.github.io/CircuitBench/?lab=28#notebook) · [Raw records](interrupts.jsonl) · [Comparison](../tools/interrupts.ts) · [Native harness](../fixtures/references/encoder.c) · [Pin map](../docs/models.md#busyturns)

The [BusyTurns sketch](../fixtures/firmware/BusyTurns/BusyTurns.ino) runs both methods **on the same MCU**. No second oscillator, code switch or duplicated encoder. Each reset uses the same application in AVR8js and simavr v1.7: **3,076 bytes**, SHA-256 `a4c4e473dda624f8264afae4c02b4273e9ee28cc858ff37ade14d7b9b3ce1937`. The runner compares the actual flash bytes loaded from the HEX and ELF. The six inputs are the [notebook experiments](../packages/lessons/classroom.ts).

`requested` contains the brush deadlines. CircuitBench applies them 0–3 ticks later. `levels` records `[tick, D2, D3]` starting with a baseline at 1 ms. The native harness grounds the selected DIP inputs at boot, validates the D2–D5 pull-ups and reads back every applied pair. All 54 pairs matched, with simavr applying them 0–2 ticks after the measured CircuitBench tick. A second CircuitBench run stops at each deadline for `state` = `[applied tick, byte PC, SREG, next interrupt word address]`. Its electrical and serial histories match the uninterrupted run exactly.

| Replay | Input changes | D12 polls | D10 markers | D11 markers | Final serial line |
| --- | ---: | ---: | ---: | ---: | --- |
| 01 · 18 ms | 4 | 2 | 0 | 4 | `P 0 I 4` |
| 02 · 1 ms | 4 | 31 | 4 | 4 | `P 4 I 4` |
| 03 · 8 ms | 4 | 4 | 3 | 4 | `P 2 I 4 X 1/0` |
| 04 · 12 ms | 12 | 5 | 4 | 12 | `P -4 I 12` |
| 05 · 1 ms, bounce | 20 | 31 | 4 | 20 | `P 4 I 4` |
| 06 · 1 ms, W8 out | 4 | 31 | 4 | 4 | `P 4 I 4` |

**Output agreement.** Each `signals` and `uart` record is `[tick, value]` in the engine's own clock. All **251 UART bytes** and **217 D8–D12 values** agreed in order, including one initial low per pin per boot. Maximum absolute timestamp differences: UART 779, D8 348, D9 11, D10 348, D11 77, D12 580 ticks. `simavr.vectors` records `[tick, running vector]`, with zero on return. All 24 INT0 and 24 INT1 entries corresponded to the correct changing pin and preceded its D11 marker. These comparisons cover the supplied sketches and input schedules, not arbitrary interrupt masks or silicon timing.

**Why one interrupt took longer.** `latency` is D11's toggle time minus the actual input tick in **that engine**. All 48 intervals had a marker. Observed ranges were **82–94 ticks** in CircuitBench and **79–158** in simavr. In 05, on change 5, simavr took 158 ticks: the input arrived at 89,601 during vector 19 (UART data register empty, 89,557–89,675). INT0 ran at 89,681 and D11 toggled at 89,759. In CircuitBench the UART callback was earlier, at 89,328 rather than 89,621. At 89,600 the global interrupt bit was set (`SREG=130`), INT0 pending, and D11 toggled at 89,682. The 76-tick difference is visible in the raw records. A GPIO marker includes handler instructions and any wait for another routine.

**Browser comparison.** Six offline 390 px touch replays produced the same D8–D12 histories, UART bytes and ticks, end times and lamp currents as these fixtures. All six schema 2 archives re-imported and replayed with byte-identical JSON and CSV. The [browser checks](../e2e/interrupts.pw.ts) include input-to-marker logic cursors, VCD, notes, a physical repair and Undo. `nbformat` validated 87 cells; all 29 Python cells ran without data and with each pair of exports. The quick run's four poll delays ranged from 51.5625 to 811.375 µs (median 430.46875 µs).

Build the shared encoder harness as in [cycle 20](#cycle-20--rotary-encoder), then run `node_modules/.bin/tsx tools/interrupts.ts`. The earlier CountTurns invocation still reproduces the original 13 records. `node tools/interrupts-chart.mjs` replays all six cases against the production preview on port 4197. Pass the Pages URL as the first argument to use the hosted app. The [illustration](../docs/images/interrupts.webp) uses the scene in 01, marker positions from the first 21 ms of 01 and 02, and one column per input state from 04.

## Cycle 22 · LED mysteries

The [four Lab 04 runs](lamp.json) use one clean switch closure **100 ms from application reset**, independent of the USART. This differs from the original F01 line-relative stimulus. Each setup executes the same `ButtonLamp.hex` and pauses with SW1 held at tick 1,920,001. The [comparison script](../tools/lamp.ts) checks flash identity against the ELF and uses one digital simavr reference for all four electrical loads.

| 16 MHz engine | D2 falls | D8 rises | Difference | First `D` callback |
| --- | ---: | ---: | ---: | ---: |
| AVR8js 0.21.1 | 1,600,000 | 1,600,158 | 158 ticks · 9.875 µs | 1,600,302 |
| simavr v1.7 | 1,600,001 | 1,600,180 | 179 ticks · 11.1875 µs | 1,600,326 |

All 17 transmitted bytes (`READY`, `UP`, `DOWN` with CRLF) and the ordered digital levels agreed. The observed delay differed by **21 ticks**. The requested input was the same; the engines reached it at different instruction boundaries. UART callbacks are write observations. A high on D8 is an electrical observation, not a measurement of LED current. In the bypass case D8 already reads low at tick zero through R1 to ground. In the other cases it first reads low at 1,578. The two emulators' output hooks and the pad's first definite voltage need not coincide.

**ngspice 47.** Hand-written networks check the settled initial levels, contact closed before D8 rises, and contact closed with D8 high. Across 12 DC operating points, 45 voltage pairs and 33 current pairs agreed within **1 nV and 1 pA** (maximum absolute differences 5.33×10⁻¹⁵ V and 5.21×10⁻¹⁸ A). These use the same nominal component laws. The open-return reference omits the dangling LED branch. No fictitious leakage path was added. `null` in that reference means no comparison for the cathode voltage or LED current; the bench separately checks floating and zero current.

**Browser.** The [interaction tests](../e2e/diagnostics.pw.ts) exercise hidden warnings, signed probe and current readings, continuity, notebook logging, Logic cursors, a touch repair and Undo. In a 390 px offline browser, each exported schema 2 archive re-imported and replayed with byte-identical trace JSON (7,799 / 7,709 / 7,644 / 6,644 bytes). [The illustration](../docs/images/lamp.webp) is generated from the four simulated close-ups after verifying their JSON and meter readings.

```sh
# Use the pinned SIMAVR directory from cycle 1. Run from the repository root.
mkdir -p build
cc -O2 fixtures/references/uno.c -I"$SIMAVR/sim" "$SIMAVR"/obj-*/libsimavr.a -lelf -o build/lamp-ref
node_modules/.bin/tsx tools/lamp.ts
# With a production preview on port 4197, or pass a hosted URL:
node tools/lamp-chart.mjs
```

## Cycle 23 · Contact timing

[Ten cold boots](contacts.json) compare the same [five switch schedules](../packages/lessons/classroom.ts) under `ButtonLamp` and `Debounce`. The [comparison](../tools/contacts.ts) verifies the HEX and ELF hashes, compares the loaded flash byte for byte, and gives [simavr v1.7](../fixtures/references/uno.c) only the end tick and each requested D2 level and tick. Both engines independently apply the deadlines. Signal lists include initial levels; change counts exclude them.

* The 124 D2 changes were applied 0–4 ticks after their deadlines. **All 72 D8 changes** agreed in direction and preceding D2 edge number. The 450 UART bytes agreed in order. Timestamps are retained separately. The largest delay difference was **130 ticks (8.125 µs)**: edge 4 of raw 03 and 04 took 78 ticks in AVR8js and 208 in simavr. For `Debounce` the largest difference was 69 ticks.
* **05 Phase test:** both 19.5 ms requests last exactly 312,000 ticks in AVR8js. They last 312,001 and 311,999 ticks in simavr. Both engines accept only the first. Its D8 rise is at 771,792 vs 771,744. Neither engine establishes physical switch timing.
* **Where the counts come from.** An additional AVR8js run locates `loop::changed`, `loop::stable` and `timer0_millis` from the matching ELF and reads SRAM at instruction boundaries. The saved clock values are **28 → 48** and **89 → 108**. The first `stable` change occurs at tick 771,751, 41 ticks before D8 rises. This stepped observation reproduces the original electrical, input and UART logs exactly. The browser instrument does not read SRAM.
* **Browser.** [Interaction checks](../e2e/debounce.pw.ts) cover Logic cursors, hold sweeps, offline touch controls, notes, an imported application, an open return and Undo. In a 390 px offline browser, exporting, importing and replaying all ten `.cbench` projects reproduced **302,506 bytes** of trace JSON and interval CSV without a difference.

```sh
# Use the pinned SIMAVR checkout from cycle 1, with avr-nm on PATH
# or AVR_BIN set to its containing directory. Run from the repository root.
mkdir -p build
cc -O2 fixtures/references/uno.c -I"$SIMAVR/sim" "$SIMAVR"/obj-*/libsimavr.a $(pkg-config --cflags --libs libelf) -o build/contact-ref
node_modules/.bin/tsx tools/contacts.ts
# Check the ten production captures and regenerate both teaching figures.
# Default: local preview port 4197. Optionally pass the deployed base URL.
node tools/contacts-chart.mjs
```

### Testing other debounce algorithms

The [four-pattern worker](../packages/lessons/checkLamp.ts) shares deadlines with 01–04. Its [tests](../tests/checkLamp.test.ts) compare every applied input, measured D8 change, LED current at that edge and end tick against the independent classroom replay path. The original fast-response check returned byte-identical reports over 18 matched cold boots: `button`, `open` and `reverse` with `ButtonLamp`, `Debounce` and the timer-only control.

For a sensitivity check, copy [Debounce.ino](../fixtures/firmware/Debounce/Debounce.ino) into a matching sketch folder for each threshold. Change only `>= 20`. Build for `arduino:avr:uno` with the [pinned toolchain](../tools/firmware.py), then import the application HEX into [lab 09](https://dmoliveira.github.io/CircuitBench/?lab=9) and tap **Check**. The 20-count rebuild was byte-identical to the shipped image. Passes for thresholds **5, 17, 19, 20, 21, 23 and 40** were respectively **0, 1, 3, 4, 3, 1 and 1** out of four patterns. Case 04 caught the 19-count build at 18.02125 ms; the 21-count build missed the 21 ms deadline in case 02.

Changing both calls to `micros()` and the threshold to `20000UL` passed 4/4, with eight delays spanning 20.00925–20.014125 ms. In a separate negative control, inserting `if (millis() == 148) {digitalWrite(8, HIGH); digitalWrite(8, LOW);}` after the input read introduced extra edges. Cases 01, 02 and 04 failed at ticks 2,377,424, 2,377,394 and 2,377,445. Case 03 ended before the injected disturbance. These finite observations do not guarantee behaviour outside the tested windows.

### Rebuild the switch classroom pack

Run `node_modules/.bin/tsx tools/contacts-pack.ts` from the repository root after installing dependencies and Playwright Chromium. The [builder](../tools/contacts-pack.ts) runs each schedule, saves the applied ticks, reopens the schema 2 project and reruns its recording. It checks every input, output and UART event against the AVR8js reference before writing `build/classroom-switches/CircuitBench-Switches-Classroom.zip` and the three-page PDF. PDF rendering depends on local fonts and Chromium. The ZIP contains `SHA256SUMS` and a [six-cell workbook](../docs/classroom/contacts/Compare.ipynb) for the ten pairs of trace JSON and interval CSV files. [Release](https://github.com/dmoliveira/CircuitBench/releases/tag/switches-08-09).

## Cycle 24 · Greenhouse dashboard

[Seven classroom runs](../packages/lessons/classroom.ts) plus one timing control, each from reset at 16 MHz. [Results with raw ticks](greenhouse.json) · [Comparator](../tools/greenhouse.ts) · [simavr fixture](../fixtures/references/greenhouse.c) · [Teaching notes](../docs/teaching.md#greenhouse-practical). AVR8js 0.21.1 ran the application HEX. Stock simavr v1.7 loaded the ELF. All 2,694 flash bytes matched, SHA-256 `b825a164c6cfa373deebace371b9640739e1dcde86db38c3e3500f95960c3d75`.

**DC measurements.** Separate ngspice 47 operating points solve the high-side photoresistor and thermistor laws, each 10 kΩ lower arm and 0.1 Ω contact. Open contacts are omitted. At each retained input tick the comparison uses the last applied change, including the case of two settings at one tick. The first switch current has the opposite lead order from the light sensor. A separate display deck drives each measured high/low pattern through 25 Ω outputs, 1 kΩ resistors and piecewise LED junctions, omitting the g connection in replay 07. Across **90 divider readings and 448 segment paths** including the control, the largest absolute differences were below 1 nV and 1 pA. This checks agreement for the same component equations.

**Same deadlines, different converters.** `raw` supplies the nearest integer millivolt from the independent divider solutions. In the seven published runs, **17 of 100 conversions agreed**, 82 were one code lower in simavr, and one was 512 codes lower. **24 of 50** GPIO masks differed. For example, at 10 lx the bench sees 2.5000125 V and code 512. simavr gets 2500 mV and returns 511, changing the light band. At 35 °C the heat code is 620 versus 619. See the [static transfer sweeps](#cycle-12--uno-adc-transfer-curve).

**Separate firmware control.** `matched` changes the voltages given to simavr. For each divider state choose `k = min(1023, floor(1024 × V / 5))` from ngspice, then supply `ceil(5000 × k / 1023)` mV. This aligns code bins without using observed browser samples. In cases 01–05 and 07 all **797 UART bytes** and all 44 output masks now agree. In 06 only the eighth conversion differs, changing masks 4 and 5. The fixture observes the mux trigger, the ADCL/H data array when ADSC clears and the D8 pin edge with the eight output latches, independently of the UART report.

| Replay 06 · scan 4 | A4 tick → code | A5 tick → code | Gap | D8 tick · GPIO |
| --- | ---: | ---: | ---: | ---: |
| CircuitBench | 1,282,227 → 512 | 1,284,019 → 1023 | 112 µs | 1,286,214 · `E` |
| simavr raw | 1,282,239 → 511 | 1,282,521 → 511 | 17.625 µs | 1,282,978 · `2` |
| simavr matched bins | 1,282,218 → 512 | 1,282,500 → 512 | 17.625 µs | 1,282,968 · `3` |

The opening at tick **1,283,040** is between the two CircuitBench holds but after both simavr triggers. Moving only this opening 640 ticks earlier to **1,282,400** (80.150 ms) puts it between acquisitions in both engines. In this separate control all six masks and 106 UART bytes agree with matched bins. The original discrepancy is preserved above.

**Why such a short interval?** In this simavr revision [`div` is multiplied by 14 or 2 before assignment](https://github.com/buserror/simavr/blob/1d227277b3d0039f9faef9ea62880ca3051b14f8/simavr/sim/avr_adc.c#L301-L313) to an [8-bit `current_prescale`](https://github.com/buserror/simavr/blob/1d227277b3d0039f9faef9ea62880ca3051b14f8/simavr/sim/avr_adc.h#L149). With prescaler 128, both 1792 and 256 truncate to zero. The [remaining delay](https://github.com/buserror/simavr/blob/1d227277b3d0039f9faef9ea62880ca3051b14f8/simavr/sim/avr_adc.c#L154-L157) uses that field. Every observed ADSC clear shared its trigger tick. CircuitBench uses separate [acquisition and completion times](../packages/board-uno/adc.ts). These are emulator observations, not a hardware timing measurement.

**Browser.** [Tests](../e2e/greenhouse.pw.ts) cover live settings, offline phone rotation, scope and ADC links, historical notes, repair and Undo. Previously a 20 ms final exposure on 06 left e and f at 0.708 brightness despite zero current. Pausing the CB-7 now shows `3` at 20, 50 and 130 ms frame spacings. On a 390 px offline browser, importing and replaying the seven exported `.cbench` files reproduced **871,327 bytes** of trace JSON and scan CSV exactly. The [illustration](../docs/images/greenhouse.webp) plots those downloads. The 90-cell workbook validated and all 30 Python cells ran with each export pair and without input files.

```sh
# Build with the pinned SIMAVR from cycle 1, ngspice on PATH.
mkdir -p build
cc -O2 fixtures/references/greenhouse.c -I"$SIMAVR/sim" "$SIMAVR"/obj-*/libsimavr.a $(pkg-config --cflags --libs libelf) -o build/greenhouse-ref
node_modules/.bin/tsx tools/greenhouse.ts
# With a production preview on port 4197, or pass the site URL:
node --import tsx tools/greenhouse-chart.mjs
```

## Cycle 25 · Sensor timing

[Try the experiment](https://dmoliveira.github.io/CircuitBench/?lab=29) · [Five pulses and answer key](../docs/teaching.md#can-a-longer-delay-catch-a-shorter-outage) · [Ten records](sampling.jsonl) · [Comparison](../tools/sampling.ts)

The two builds differ by [one line in the source](../fixtures/firmware/GreenhouseGap/GreenhouseGap.ino#L31). The 2,740 application bytes loaded from the delayed ELF matched the HEX, SHA-256 `479f6e8264187cae71f4c3b17e265ebf8fc99fe65c3b754868ebeaa2c40daf24`. Each trial starts at reset, 10 lx, 25 °C, with both switches closed. Both contacts open and close together at the requested deadlines, applied independently on each CPU's instruction boundaries. Stop at the first boundary at or after 130 ms.

**Browser.** [An offline touch run](../tools/sampling-replays.mjs) at 390 × 844 exported all five reports and ten editable projects. Importing the projects and replaying the applied ticks reproduced **1,063,882 bytes** of trace JSON and scan CSV from fresh runs at the requested deadlines. All 120 ADC readings matched the expected divider voltage within 1 nV. All 480 segment currents at the 60 D8 scan edges matched the GPIO prediction within 1 pA. The workbook's 30 Python cells ran successfully with each set of exports.

**Timing.** At 16 MHz the fourth pair has the following offsets in ticks from 80 ms. The first hold moves too: the extra wait was already executed on scans 1–3. A CircuitBench hold sees the open contacts when `appliedOpen < hold ≤ appliedClose`. The native columns use simavr mux triggers, which coincide with ADSC clearing in this revision (see cycle 24).

| Firmware | Browser A4 → A5 | simavr, 2500 mV | simavr, 2503 mV | Browser gap | simavr gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Greenhouse | 2227 → 4019 | 2239 → 2521 | 2218 → 2500 | 112 µs | 17.625 µs |
| GreenhouseGap | 2365 → 6717 | 2219 → 5041 | 2200 → 5022 | 272 µs | 176.375 µs |

**Stock comparison.** The nearest millivolt to the closed-divider voltage, 2500 mV (`raw`), gives code 511 in simavr rather than 512. Across the ten runs **112/120 codes and 38/60 masks differ**. The separate 2503 mV control (`matched`) aligns the closed code and keeps all requested times and the 5000 mV open level. Only three conversions now differ:

| Pulse and build | Channel | Browser → simavr | Consequence |
| --- | --- | --- | --- |
| Early, original | A5 | 512 → 1023 | Both already report an A4 error. Same display, different UART text. |
| Middle, original | A5 | 1023 → 512 | simavr acquired A5 before the opening. Masks 4 and 5 differ. |
| Edge, delayed | A4 | 1023 → 512 | simavr acquired A4 before the opening. Masks 4 and 5 differ. |

In the other seven matched-bin runs all 42 masks and 742 UART bytes agree. These comparisons keep the disagreement in acquisition time visible; neither engine is a physical timing reference.

**A separate UART control.** In three delayed, 2500 mV runs (Early, Late and Wide), stock simavr stopped reporting writes after byte 58. D8 and the ADC continued. The [fixture](../fixtures/references/greenhouse.c) read the `Serial` ring directly from SRAM at the stop tick: **48, 48 and 52 unsent bytes**. In all three, `UCSR0A/B = 0x62/0xb8` and the empty-buffer vector 19 was marked pending, yet the interrupt FIFO was empty. In Early, vector 19 became pending at tick 1,296,199. Timer0 (vector 16) ran from 1,296,204 to 1,296,294. No further vector 19 handler ran before the stop.

In v1.7 the [assignment selecting a FIFO slot](https://github.com/buserror/simavr/blob/1d227277b3d0039f9faef9ea62880ca3051b14f8/simavr/sim/sim_interrupts.c#L263-L268) uses a read index that the [right-hand call advances](https://github.com/buserror/simavr/blob/1d227277b3d0039f9faef9ea62880ca3051b14f8/simavr/sim/fifo_declare.h#L141-L150). With Apple clang 21.0.0, arm64, `-O2`, rebuilding the unmodified object reproduced the stock observations. [Capturing the slot before the call](../tools/simavr-order.py) in a separate `ordered` build allowed vector 19 to run at 1,296,300 in Early. The control emitted all 912 original callback bytes plus exactly the 148 queued bytes in order, preserving the codes and masks. The other seven runs were unchanged. The ordering effect can depend on the compiler. Queued bytes are excluded from stock callback counts.

**Reproduce.** Use the pinned v1.7 checkout and static library from cycle 1, `pkg-config` with libelf and a production preview on port 4197. `SIMAVR` points to the built `simavr` subdirectory. The control compiles from memory without editing the checkout.

```sh
node --import tsx tools/sampling-replays.mjs
SIMAVR="$SIMAVR" python3 tools/simavr-order.py
node_modules/.bin/tsx tools/sampling.ts
```

Each line of `sampling.jsonl` retains both requested ticks, browser and native applied times, `[acquisition, ready, code]` samples, `[tick, level, mask]` D8 markers including the initial low, and `[tick, byte]` UART callbacks. The native records also include the interrupt window, end registers, ring indices, queued bytes and pending flags. `codeDiff` and `maskDiff` are one-based indices for the matched-bin comparison.

## Cycle 26 · Startup and offline recovery

[Benchmark](../tools/startup.mjs) · [Interrupted update fixture](../e2e/offline.pw.ts) · [Lesson and archive recovery](../e2e/projects.pw.ts) · [Before class](../docs/projects.md#prepare-for-an-offline-session)

On a fresh 390 × 844 touch page, step the same circuit by 1 ms and export its trace. Count the application JavaScript, worker, source and HEX responses with service workers blocked. Gzip is the sum of `gzipSync` lengths of the decoded responses, not a network timing estimate. HTML, styles, fonts, images and background offline installation are separate.

| Build | Lab | Requests | Raw bytes | Gzip bytes |
| --- | --- | ---: | ---: | ---: |
| `23ad74e` on Pages | 01 or 29 | 4 | 1,319,278 | 389,870 |
| `811bd14` | 01 | 9 | 1,200,601 | 353,756 |
| `811bd14` | 29 | 11 | 1,210,440 | 357,999 |

Splitting out optional tools and sketches reduced these totals by 9.26% and 8.17% compressed, at the cost of more requests. A full offline installation still includes **all** lessons. It grew from 43 to 78 files, 3,078,458 to 3,094,659 gzip bytes excluding `sw.js`. In a new context, visit only the lesson index online. Disconnect and open all 29 labs, step each, export its trace and unpack its `.cbench`. All 29 source and HEX pairs passed the manifest checks and all **614,470 trace bytes** matched the previous build by SHA-256. The ten longer timing replays also reproduced the 25 saved reports, traces and CSV files.

The upgrade fixture serves two editions at the same subpath. Replace the cached workbook with an incomplete copy, change one icon at a stable URL and serve a stale HTTP 200 during installation. The old lab still runs offline. The successful retry fetched **44/78 files** (483,757 of 3,094,672 gzip bytes, including the fixture icon). The prior tab opened its editor offline. A second update fetched only the icon. A separate local integrity check found two damaged or missing files, restored just those two online and passed again offline. A wrong but valid HEX and a cancelled fetch both left the running experiment's paused trace intact.

To repeat, preserve a previous production `dist` before rebuilding. Start `npm run preview -- --port 4197` and run:

```sh
node --import tsx tools/startup.mjs > build/startup.json
CB_PREVIOUS=build/previous-dist npm run e2e -- offline.pw.ts --reporter=line
```

## Cycle 27 · Graphics and instruments

[Reproduce startup](../tools/startup.mjs) · [Renderer checks](../e2e/graphics.pw.ts) · [Instrument checks](../e2e/instruments.pw.ts) · [Switch views](../docs/projects.md#choose-the-graphics-and-check-the-installed-build)

Use the Cycle 26 procedure, once normally and once with `node --import tsx tools/startup.mjs --2d`. Each new 390 × 844 touch profile loads either Lab 01 or Lab 29, steps 1 ms, opens the initial instrument and saves a trace. The two 2D profiles inherit only the graphics preference. The figures count gzip bytes for scripts, workers and sketch files. They exclude background offline installation.

| Build | View | Lab 01 requests | Lab 01 bytes | Lab 29 requests | Lab 29 bytes |
| --- | --- | ---: | ---: | ---: | ---: |
| `811bd14` | 3D | 9 | 353,756 | 11 | 357,999 |
| `6478d9a` | 3D | 10 | 340,788 | 16 | 350,405 |
| `6478d9a` | 2D | 8 | 200,728 | 14 | 210,345 |

Compared with the previous 3D build, the new 2D view used **43.26%** fewer gzip bytes in Lab 01 and **41.24%** fewer in Lab 29. The new 3D view saved **3.67%** and **2.12%** with more requests. All 29 offline trace digests matched in both views (614,470 bytes). The renderer checks switch views during a delayed download, compare paused trace bytes and projected targets, and sample both board surfaces after restoring a lost WebGL context.

## Cycle 28 · Guided first build

[Try the walkthrough](https://dmoliveira.github.io/CircuitBench/?lab=1&build=1) · [Touch and offline checks](../e2e/firstBuild.pw.ts) · [Circuit checks](../tests/button.test.ts) · [Teaching notes](../docs/teaching.md#build-the-button-lamp)

At 1440 × 900 with power off, Guided Lab 01 went from 12 visible component buttons to four and from nine instrument tabs to four plus **More**. Counting visible buttons, inputs and selects with their centres reachable gives 65 before and 55 after. The extra parts and instruments remain accessible through **All components**, search and **More**.

In a local Chromium layout sweep, the Hold control was fully on screen and reachable at its centre in **10/36** cases on `0a4096f` and **36/36** on the guided layout. The same 18 lightweight viewports, from 320 × 568 to 1587 × 1126, were checked with power off and with the lamp lit. Both width overflows at 320 × 568 were resolved. A separate 92-observation sweep across the build found no hidden next-step buttons or markers overlapping the toolbars. These are geometry checks, not a student study.

The offline test loads the prewired Uno, disconnects the network and opens the blank board. After placing three parts it reloads the tab and finishes all four wires. Both the loaded HEX fingerprint and the single- and double-press observations match the prewired circuit. On a touch page, a different first socket (`d6`) moves the suggested LED to `a12` → `a14` and the ground return to `b14`. Reopening a named snapshot after four edits resumes the correct step. The finished alternative draws **2.899 mA** at 1 kΩ and **1.474 mA** at 2 kΩ.

Running the same startup benchmark on `7eae6e1` gave **210,143 / 219,763 gzip bytes** in 2D and **350,591 / 360,211** in 3D for Labs 01 / 29. The 2D transfers grew 2.00% / 1.90% since `219bc7d`, and were 40.06% / 38.99% smaller than the matching 3D transfers. All 29 offline trace hashes still matched `219bc7d` in both views (614,474 bytes).

The [desktop](../docs/images/button-lab.webp) and [phone](../docs/images/button-build.webp) images are lossless screenshots of `7eae6e1`. Run `node tools/review.mjs` against the production preview on port 4197. It operates the switch using Space, then enters lightweight mode and places the first two parts. The exact timestamps vary with browser scheduling.

## Cycle 29 · Reading evidence and lab discovery

[ADC and history](../e2e/instruments.pw.ts) · [Project recovery](../e2e/projects.pw.ts) · [Lesson navigation](../e2e/starters.pw.ts) · [Teaching circuit](../tests/runtime.test.ts)

On `654a4b8` the 29 lightweight offline exports matched `7eae6e1` byte for byte (614,474 bytes). A run with an existing **Read by me** mark went from 0 to 3 steps observed, then back to 1 when the lamp return was removed. The independent functional checks passed 2 → 0 → 2 patterns after disconnect and Undo. The reading mark persisted throughout.

The Lab 07 dial at 0, 25, 50, 75 and 100% gave **0.000500, 1.250000, 2.500000, 3.750000 and 4.999500 V**, codes **0, 256, 512, 768 and 1023**. The instrument and trace agreed at each point. The endpoints include the model's minimum segment resistance. With the full ten-bit sum at 1023, the first layout cut off content in 6 of 28 matched viewports and instrument sizes; all 28 fit after adjusting the spacing. In a separate Lab 29 run, 128 ADC results and 1,024 serial bytes had left their histories while the electrical trace still had no gap.

Three identically named **Button & LED** copies from `654a4b8` shared the same displayed date and time. The updated picker identified the C3 snapshot, C3 autosave and three-wire Uno autosave across 14 sizes (320–1440 px). Browsing left the IndexedDB index unchanged. Reopening the Uno and undoing a disconnected return updated just its own draft. The two C3 index entries were byte-for-byte unchanged.

Previously only the board selector opened the C3 circuit. The Lab 16 link, notebook and Next control opened the Uno with D2/D8, and the project list omitted 16. All five routes now give the same IO5/IO4 readings in the teaching model: **3.30 / 0.00 V** released, **0.00 / 3.27 V** pressed, **1.256 mA** through LED1 during the press and **0.000 mA** after release. This is a teaching-model check, independent of native compatibility below.

## Cycle 30 · Compare boards

[Comparison and recovery](../e2e/compare.pw.ts) · [Contact evidence](../tests/button.test.ts) · [Illustration generator](../tools/boards-chart.mjs) · [Exercise](../docs/teaching.md#compare-uno-and-esp32-c3)

Build and serve the production site, then run `node tools/boards-chart.mjs http://127.0.0.1:4197/`. After the offline installer takes control, Chromium disconnects, runs Lab 01 and carries the Uno reading to Lab 16. It captures all three held lamps in WebGL, releases each switch, pauses and exports the scope trace. The script checks a retained low input and high output, agreement between R1 and LED1 currents within 1 pA, voltage balance within 1 nV, the guide's displayed values and zero current after release. It writes the [measurement plate](../docs/images/boards.webp) and the three JSON inputs for the Lab 16 Python cell in `build/boards/`.

| Trace | Pin under load | LED1 | R1 inferred from the trace |
|---|---:|---:|---:|
| `uno-lamp.json` | D8 4.927536 V | 2.898551 mA | 1000.000 Ω |
| `c3-lamp.json` | IO4 3.268599 V | 1.256039 mA | 1000.000 Ω |
| `c3-470.json` | IO4 3.235644 V | 2.574257 mA | 470.000 Ω |

The workbook recovered a 2.000000 V knee in all three traces. Subtracting unrounded readings gave **−1.643 mA** and **−0.324 mA** relative to the Uno. A separate 2 kΩ comparison with IndexedDB unavailable measured 1.474 and 0.639 mA. Returning to Uno and replaying the original two events recovered the same tick and current. A C3 LED knee of 3.5 V yielded **0.000 mA** with IO4 at **3.300 V**. A sketch that never raised IO4 had no qualifying measurement. Neither the series equation nor these teaching runs validate native C3 timing.

Across 18 matched screens from 320 × 568 to 1587 × 1126, the C3 Hold control was immediately reachable at 1 size before the change and all 18 afterwards. Opening the guide showed both columns at all 18 sizes, including 568 × 320 landscape. All five Guided Lab 01 instrument buttons were reachable in 36/36 powered and unpowered views, up from 34/36. The [delayed project-list test](../e2e/startup.pw.ts) also verifies that a learner can type `C3` before either project panel downloads.

## Cycle 31 · ESP32-C3 teaching sketches

In an offline 1366 × 768 browser, export the trace after one 1 ms step, then **Check my circuit → Check JSON** on each starter. The check and trace agreed on the executable SHA-256 for Uno and on the applied-source SHA-256 for C3. The 1 ms C3 trace from `6c2162b` was 4,269 bytes. Removing just `target`, `engineVersion`, `timeBase` and `sourceSha256` from the updated trace reproduced all 4,269 bytes. The schema 1 `clockHz` field converts ticks to simulated time, not native C3 instructions.

| Applied contact → response | Single press, release | Double press, release, press, release |
|---|---|---|
| Uno · AVR8js ticks | 158, 92 | 93, 170, 141, 84 |
| C3 · teaching ticks | 11360, 3200 | 0, 2240, 7520, 12800 |

With the stock C3 sketch, the contact at tick 1,600,000 led to IO4 high at 1,611,360 on **both** copies. The loaded copy measured 3.268599 V, 1.256039 mA. The copy without W2 measured 3.300000 V, 0 mA. The [Lab 16 cell](../docs/CircuitBench.ipynb) recovered **25.000 Ω** from the unrounded pair. Removing W2 on the bench gave 0/2 and the same first response, while Undo and recheck gave 2/2. The [checker tests](../tests/checkLamp.test.ts) repeat this with a 470 Ω load and a renamed, relocated jumper.

**Ordering.** On the double press the first contact coincided with a poll at tick 464,000. The trace contained IO5/IO4 = 0/0, then 0/1 on that tick. The [edge tests](../tests/button.test.ts) distinguish that response from a zero-duration tap, a release before the next poll, and IO6 toggling while IO4 was already high. The latter previously credited an unrelated change as a press. Splitting a capture across frames or reading it all at once now selects the same first light.

**Sketches.** The [teaching tests](../tests/teaching.test.ts) replay all three [gallery programs](../packages/board-c3/examples.ts) from reset. A 10–172 ms press sampled at 4, 115 and 220 ms gave IO4 = **1/1/1** (constant), **1/0/1** (inverted) and **0/1/0** (serial). UTF-8, CRLF and print ticks survived repeat runs including a truncated history. Each print shares one timestamp; there are no reconstructed UART frames. In 42 previews across 14 matched sizes, **Apply example** was in view without scrolling 42 times, up from 31 in the first layout. Escape, Close and Apply returned focus to Examples, instead of the page body. [Offline editor and recovery checks](../e2e/code.pw.ts).

## Cycle 32 · Recover a measurement

**Matched reloads.** In a fresh browser profile open Lab 02, add one 2 kΩ resistor from b6 to b12 and one jumper from GND to a14. With the power off choose b6 / b12, wait for **Saved locally** and reload. Repeat at 320 × 568, 390 × 844, 568 × 320, 667 × 375, 768 × 1024, 999 × 768, 1024 × 720 and 1440 × 900.

| Browser build | Before reload | After reload | Same probes and reading |
|---|---|---|---:|
| `a021435` | b6 / b12 · 2.000 kΩ | a10 / e10 · 0.000 Ω | 0/8 |
| With local probe recovery | b6 / b12 · 2.000 kΩ | b6 / b12 · 2.000 kΩ | 8/8 |

Reselecting the resistor on the older build gave 2.000 kΩ again. Both builds showed three Undo steps. On each, all four uncompressed `.cbench` entries were byte-identical before and after selecting b6 / b12. The [offline snapshot test](../e2e/projects.pw.ts) moves the black tip to e6 in the draft and returns to the saved 2 kΩ reading twice. Tests also cover a manual negative reference while the meter follows a reversed LED, [a reversed driver current](../e2e/meter.pw.ts) and [different Uno and C3 probes without IndexedDB](../e2e/compare.pw.ts).

**Storage denied.** With IndexedDB disabled, changing Lab 03 R1 to 2 kΩ and opening Lab 02 previously dropped the edit. On a 320 × 568 offline bench, cancelling the new warning kept the paused frame and one edit. Exporting from the warning, switching and reimporting restored 2000 Ω and replayed **1.493 mA**. A second test exported an unfinished Uno sketch and a removed W2 from the board return slot while the active bench was a C3. [Circuit rescue](../e2e/projects.pw.ts) · [Board return slot](../e2e/code.pw.ts).

**Two tabs.** Confirming removal of “Earlier circuit” after another tab renamed it “New measurement” previously left zero copies. The new transaction checks the revision that was shown at confirmation. The later copy survived a reload. On two Lab 02 worksheets the second edit previously overwrote the first. The [shared-browser tests](../e2e/projects.pw.ts) now check the temporary download, a logged 0.000 Ω reading, a third edit while reviewing the conflict, saving both versions and reloading the combined text.

## Cycle 33 · One-page results

**Selected evidence.** The [offline browser check](../e2e/result.pw.ts) starts Lab 02 at 320 × 568 with IndexedDB, local storage and session storage denied. A reads **0.000 Ω** from a10 to e10, B reads **Open** from a10 to f10. The exported page reopened without network requests, with the same readings, two thumbnails and the learner's text. A script tag typed into the prediction remained text. Personal notes and reading marks were absent.

**Revision boundaries.** For Lab 01, capture the last press, release the switch, disconnect W2, press again and capture B. The frozen cards showed **2.899 mA / 4.928 V** and **0.000 mA / 5.000 V** respectively. Both hashes matched the same `ButtonLamp.hex`; the circuit IDs differed. After Undo and reload, only B was flagged as a different revision. Lab 16 used the SHA-256 of its applied teaching sketch and blocked new readings with a pending edit.

**ADC freshness.** After a 1 ms step in Lab 07, moving RV1 from 50% to 75% while paused changed the live voltage but left code 512 in the history. The result required a new sample: **2.500000 V → 512** and **3.750000 V → 768** shared a circuit ID. A separate [hold-tick check](../tests/runtime.test.ts) applied 75% exactly when the ADC held 25%. Code 256 remained valid history but was ineligible for the new setting.

**Paired boards.** On an offline WebGL bench we exported the trace and `.cbench` at each press. The 1 kΩ Uno and C3 cards matched both electrical traces, including the separate tick domains, the two firmware digests and the circuit IDs recomputed from `project.json`. The pair survived a reload with the simulator off. **Capture both presses** was visible at 10/10 tested sizes. The [board comparison checks](../e2e/compare.pw.ts) repeat the comparison at 2 kΩ (**1.474 / 0.639 mA**) and confirm the example reference cannot enter a paired result.

**Print and reach.** With the browser offline, capture twice in each of 29 starters (unpowered continuity in Lab 02, one 1 ms step elsewhere). Fill the 180- and 360-character fields to their limits with wide text. Chromium printed 29 Letter previews and 29 A4 downloads; `pdfinfo` reported one page for **58/58**, and `pdftotext` recovered the end of the explanation and revision key in each. At 18 matched sizes from 320 × 568 to 1440 × 900, Lab 07's capture A/B actions were fully visible **18/18** each, up from **13/18** and **8/18**. No horizontal overflow in the 72 link, capture and preview layouts. The [offline startup check](../tools/startup.mjs) matched all 29 previous one-step trace digests (614,071 bytes).

## Cycle 34 · Read A0 after a change

**Matched sweep.** Start each of the four `ReadA0` lessons offline. Step 1 ms, choose a setting while paused, then run until a new hold appears. Pause and download the ADC CSV and trace JSON. In `03cba1b` use the inspector for the first three lessons; in the new build stay in **Lab guide**. Across both renderers, all 18 full-precision voltages and codes matched the baseline. The signal voltages and held samples also agreed with an independent divider calculation to within 10⁻¹² V. [Inputs, voltages and codes](../docs/teaching.md#from-a-gesture-to-an-adc-code).

| Input | Sequence | Measured codes |
| --- | --- | --- |
| 07 · RV1 (%) | 0, 25, 50, 75, 100 | 0, 256, 512, 768, 1023 |
| 14 · LDR1 (lx) | 1, 10, 100, 1000 | 170, 512, 853, 984 |
| 15 · NTC1 (°C) | −20, 0, 25, 50, 100 | 88, 234, 512, 753, 957 |
| 18 · DS1 | open, first only, second only, both | 0, 341, 511, 614 |

**Freshness.** In the [delayed-input check](../e2e/controls.pw.ts), the worker kept publishing 25% while a request for 75% was in transit. The guide and result blocked capture. After the worker applied 75% and a new conversion completed, **Log sample** recorded 768 while the ADC history cursor still showed 512. **See bits** returned to 768. [Removing W3](../e2e/instruments.pw.ts) left fallback 512 available for diagnosis but disabled logging in the guide. [Two-switch replay](../e2e/switches.pw.ts) retained the exact serial stream after logging and capturing the 511 result.

**Reach.** At 18 matched sizes from 320 × 568 to 1440 × 900, all presets or switches were fully visible on opening the guide in **72/72** layouts, up from **17/72**. The live and held values and both actions fit in **72/72** with no horizontal overflow. All 29 one-step offline trace hashes matched `03cba1b` (614,071 bytes).

**Reproduce the charts.** With the production preview on port 4197, run `node tools/sweeps.mjs`. This disconnects Chromium after caching, operates all four guides, matches notes to the exported hold ticks and writes the [four SVGs](../docs/teaching.md#from-a-gesture-to-an-adc-code) and `build/sweeps/labNN.csv`. The number of repeated samples varies with scheduling. On this run the [workbook](../docs/CircuitBench.ipynb) reproduced all 40 exported codes (13, 8, 11, 8 holds) from full-precision inputs and recovered −20, 0, 25, 50 and 100 °C within 0.001 °C. All 30 Python cells ran with and without those files. All 19 lesson illustrations decoded offline; the four new downloads matched their source files byte for byte (3,267 bytes total when gzipped).

**Release.** [Guide deployment](https://github.com/dmoliveira/CircuitBench/actions/runs/49742786729) · Initial lightweight JS and firmware changed by +463 / +465 gzip bytes in Labs 01 / 29 against `03cba1b`. The new sampling panel was absent from both initial request lists. The interrupted-upgrade and repair exercise fetched 41 of 116 files on retry (249,154 of 3,420,408 gzip bytes, including the intentionally changed icon and damaged notebook).

The [first workbook deployment](https://github.com/dmoliveira/CircuitBench/actions/runs/49744074213) hit the eight-minute browser limit after starting check 125 of 126. [The next run](https://github.com/dmoliveira/CircuitBench/actions/runs/49745812695) finished the browser suite in 8 min 23 s and published. The hosted 86,084-byte workbook and all four SVGs matched the files in `aa30c4e` byte for byte.

## Cycle 35 · What lights an RGB LED?

**One stop tick, four frame rates.** Start `ColourMixer.hex` with contacts open. Close DS1.1 at 20 ms and S1 at 30 ms, open DS1.1 at 40 ms, then pause at 50 ms. At 1, 10, 25 and 50 ms frame intervals the earlier display left red at 0, 0.0442, 0.7619 and 0.6217 of full scale even though the final red current was always zero. With [the pause fix](../tests/runtime.test.ts), all four stops show red and green at zero and blue at 0.782251 (1.835749 mA). The SHA-256 of `JSON.stringify([f.trace,f.serial])` was identical before and after at all four intervals: `bdc0c41df75022e3f526a814d69a05307a653b23b165cae86d04af13a29fd373`. Running frames still integrate current over the exposure.

**Guide and meter.** Offline in Lab 17, operate DS1.1, DS1.2 and S1 in the order `000 → 100 → 101 → 111 → 110 → 010 → 011 → 001`. The raw die currents, totals and final Serial lines matched the old guide for all eight settings and the `111` open-return fault. Paused JSON was byte-identical before and after **Log currents**. In normal and classroom contrast across 18 sizes from 320 × 568 to 1440 × 900, the three switches fit without scrolling in **36/36** cases (previously 34/36). The three currents, shares, sum and logging action were immediately visible in **36/36**, up from 0/36, without horizontal overflow. [Touch and keyboard checks](../e2e/switches.pw.ts) include a paused contact change, a 2 kΩ R1, direct branch measurement, removing RGB1, Undo and an edited sketch.

**A/B comparison.** At tick 2,044,816 in one paused run, removing W10 changed the circuit ID `24905d01a995` → `55e4b6f740d5`. All three output bits stayed high, the serial bytes stayed identical, and e22 changed from 0 V to floating. The LED current went from **6.763 mA** to **0.000 mA**. Both captured values and ticks matched trace JSON, and both wiring and firmware digests matched the respective `.cbench` exports. Reopening offline retained both readings. A and B were each fully reachable at 18/18 sizes. With maximum-length responses the preview and standalone HTML printed on one Letter and one A4 page respectively, including the revision keys and explanation ending.

**Reproduce the data.** With the production preview on port 4197, run `node tools/mixer.mjs` (Playwright Chromium and `img2webp`), then `node tools/mixer-reference.mjs` (ngspice). The first command operates the cached WebGL bench offline. It writes [eight frames](../docs/images/mixer.webp), a [nine-state chart](../docs/images/mixer.svg) and `build/mixer/rgb-*.json`. The last pair is exported at one paused tick before and after removing W10. The [separate ngspice 47 circuit](../tools/mixer-reference.mjs) uses three 30 kΩ pull-ups, 0.1 Ω closed contacts, 25 Ω drivers, 1 kΩ resistors and three piecewise LED laws. With W10 absent it omits the open loads; no voltage is inferred for the floating cathode. Maximum absolute difference across **81 voltages** and **135 currents**: 4.00 × 10⁻¹⁵ V and 8.53 × 10⁻¹⁷ A. This checks the nominal DC equations, not optical output or physical LEDs.

**Workbook.** Run the [Lab 17 cell](../docs/CircuitBench.ipynb) beside the nine JSON files. On one capture, both `111` rows ended at tick 32,209,707. The 12 conducting branches gave 1,000.000 Ω loads and 25.000 Ω drivers. The maximum absolute difference from the eight intact analytical predictions was 4.39 × 10⁻¹⁷ A. `nbformat` validated 90 cells; all 30 Python cells ran both with and without RGB data.

**Release.** [Build and publish](https://github.com/dmoliveira/CircuitBench/actions/runs/49748206632) passed; the browser step took 8 min 32 s. On Pages, after disconnecting the browser, all eight settings and the open-return fault matched the reference currents, all 20 lesson images decoded, and all five chart downloads matched their source files. The result at tick 6,251,229 retained both measurements after reload: 6.763 and 0.000 mA. The standalone document made no network requests. The 29 offline one-step traces retained all 614,071 bytes and hashes. Lightweight startup changed by +245 / +243 gzip bytes in Labs 01 / 29. The interrupted upgrade from `d0f3d1b` fetched 53 of 126 files on retry (290,341 of 3,431,521 gzip bytes).

## Cycle 36 · Voltage divider loading

**Reproduce the comparison.** From [Lab 05 or Lab 06](../docs/teaching.md#does-a-meter-change-the-voltage), choose a prediction in Guided mode. Add or remove R3, log both values and try Undo and Redo. The initial 1 ms trace SHA-256s matched `6f93eb6`: `9a1ce5f53465c851137eb288deec9dc93f0634ea413f4e38ab0b183869c5dad2` and `0702deaedf50b117b0683c44b6f3e729de557a8838a6f20f5fd5ab82a7e473f5`. The edit changed the DC solution at tick 16,000 without changing the ADC or serial history. Logging the pair left the edited JSON byte-identical.

| R3 | A0 (V) | R1 (µA) | R2 (µA) | R3 (µA) | Fresh ADC |
| --- | ---: | ---: | ---: | ---: | ---: |
| Absent | 2.500000 | 250.00 | 250.00 | — | 512 |
| 10 MΩ | 2.498751 | 250.12 | 249.88 | 0.25 | 511 |
| 47 kΩ | 2.259615 | 274.04 | 225.96 | 48.08 | 462 |
| 10 kΩ | 1.666667 | 333.33 | 166.67 | 166.67 | 341 |
| 1 kΩ | 0.416667 | 458.33 | 41.67 | 416.67 | 85 |

**Independent check.** Run `node tools/divider.mjs` against the production preview on port 4197 with Chromium and ngspice installed. The [script](../tools/divider.mjs) takes the cached bench offline, exports the five steady loads and a paused edit, and generates the [circuit pair](../docs/images/divider.svg) and [load chart](../docs/images/divider-loads.svg) from actual readings. Maximum absolute differences against the separate ngspice 47 decks: 4.45 × 10⁻¹⁶ V and 5.43 × 10⁻²⁰ A (upper bounds across five voltages and fourteen currents). Maximum `|I1 − I2 − I3|` before display rounding was 5.43 × 10⁻²⁰ A or less.

**Workbook.** Place the [notebook](../docs/CircuitBench.ipynb) beside `build/divider/divider-edited.json` and `divider-sweep.json`. In one run the edited export retained the old 512 hold, and 12/12 holds in the sweep matched the recorded A0 voltage and predicted code for the corresponding circuit. `nbformat` validated all 90 cells and all 30 Python cells ran with and without these traces. All 22 lesson images decoded offline. All seven SVG downloads matched the source bytes and had no overlapping labels.

**Evidence in both directions.** [Browser checks](../e2e/dividers.pw.ts) cover the real worker with a delayed edit, reversing R1, retaining a 10 MΩ load, changing the base circuit, disconnecting A0 and starting loaded offline. The [topology checks](../tests/divider.test.ts) include occupied clips and a driven midpoint. In both orders the A/B wiring IDs `d31f660c6736` and `0fa1916c1e40` and the `ReadA0.hex` digest matched the exported projects. The WebGL and lightweight results survived offline reload. **Capture both loads** fit at 18/18 sizes in each lesson. With maximum-length responses, the preview and standalone HTML printed on one Letter and one A4 page respectively, including both wiring IDs and the end of the explanation.

**Reach and cost.** Across 18 sizes, two contrast settings and both lessons, the prediction buttons were fully visible in **72/72** layouts and the measured comparison, diagram, load toggle and log action in **72/72**, previously unavailable. All four presets fit in **36/36** loaded layouts, including 568 × 320. No horizontal overflow. Keyboard focus stayed on the selected load after the worker acknowledged the edit. Against `6f93eb6` the 29 one-step offline traces matched byte for byte by SHA-256 (614,071 bytes). Initial lightweight JS and firmware increased by 416 / 418 gzip bytes in Labs 01 / 29. Neither requested the divider panel.

**Release `a23d357`.** All 131 non-native browser checks passed locally. Recovery from an interrupted upgrade from `6f93eb6` requested 47/131 files and 240,158/3,441,000 gzip bytes. [Pages build and publication](https://github.com/dmoliveira/CircuitBench/actions/runs/49908858991) succeeded. A fresh hosted WebGL cache reproduced both trace digests, A/B circuit IDs, 72/72 visible controls per lesson state and both one-page prints offline. The hosted workbook and both SVGs matched their source bytes.

## Cycle 37 · RC charging

**[Lab 12](https://dmoliveira.github.io/CircuitBench/?lab=12) · [practical](../docs/teaching.md#rc-charging-practical) · [measured curves](../docs/images/charging.svg).** Run `node tools/charge.mjs` with the production preview on port 4197. The [capture script](../tools/charge.mjs) uses Chromium offline, operates the guide and exports `build/charge/rc-charge.json`. Discharges at ticks **0, 40,001, 120,001** start three experiments without restarting `ReadA0.hex`. The final two experiments share a tick at their boundary. In the JSON, the new state has `rewired: true`.

| C1 (µF) | τ (ms) | Tick at τ | A0 (V) | R1 (mA) | Measured − continuous (mV) | First ≥ 5(1 − e⁻¹) (ms) | A0 at 5τ (V) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.5 | 0.500 | 8,000 | 3.142361 | 1.857639 | −18.242 | 0.510 | 4.964606 |
| 1 | 1.000 | 56,001 | 3.151444 | 1.848556 | −9.159 | 1.010 | 4.965463 |
| 2 | 2.000 | 152,001 | 3.156014 | 1.843986 | −4.589 | 2.010 | 4.965888 |

**Numerical convergence.** For a separate, fixed 1 kΩ / 1 µF circuit run `uv run --no-project --python 3.13 --with scipy==1.17.0 python tools/rc.py`. With 20 / 10 / 5 / 2.5 µs steps the [actual network solver](../tools/rc.ts) gave maximum absolute errors of **18.242 / 9.159 / 4.589 / 2.297 mV** against adaptive SciPy integration over 5 ms. The reference differed from the exponential by less than 0.01 nV. `ngspice -b -n fixtures/references/rc.cir` reported 3.16060 and 4.96631 V at 1 and 5 ms. The bench keeps its 10 µs step; the guide labels the other step sizes as predictions. This comparison isolates integration error from component tolerances.

**Observation times.** The [runtime checks](../tests/charging.test.ts) include reversed leads, shorter final steps, deleted samples and an ADC hold between grid points. With 0.198 µF, the hold at 203.75 µs was itself the first observed crossing. With 2 µF from power-on the CPU stopped at 32,001, but the guide, cursor and result used the actual solution at 32,000. With 4.7 µF at 5τ the published trace clipped to 2,048 entries and still contained the point at tick 75,200. With 3,333 Ω and 1 µF the measured **3.161706 V** at 3.340 ms is **2.756 mV below** the continuous solution at that time.

**Workbook and UI.** Place [the workbook](../docs/CircuitBench.ipynb) beside the exported JSON. It recovered the three C1 values from measured current and voltage changes. Across 1,752 observations after discharge, the maximum difference from its 10 µs model was below 5 × 10⁻¹⁴ V. The browser capture also checks current balance and a separate recursive prediction. All 90 notebook cells validated, and all 30 Python cells ran with and without the trace. All 23 figures decoded offline; eight SVG downloads matched their sources and their labels fit. Search for [convergence](https://dmoliveira.github.io/CircuitBench/notebook/?q=convergence) to find the worksheet.

**Regressions.** [Browser checks](../e2e/charging.pw.ts) exercised a delayed edit, Undo/Redo, stale code, missing wiring and history, keyboard operation, touch and offline recovery. Five matched pre-change JSON exports retained their SHA-256 digests in both renderers, including `4b7c5ead02a6ee9953671d5678eae17f72d8ad2849d3be546979155fcf1bdd4b` at 1 ms. Logging left the traces byte-identical. At 18 viewport sizes and two contrast settings the presets, readout and actions fit **108/108** layouts per renderer (off, at τ and after crossing). The A/B result at ticks 16,000 and 112,000 retained circuit IDs `f83d8b22da6a` and `7f83211eb5d3` across offline reload, with the same sketch digest. Both capture actions fit at 18/18 sizes. Maximum-length responses printed on one Letter and one A4 page; the standalone HTML made zero requests.

**Release `bc7ea63`.** Compared with the divider release, `node --import tsx tools/startup.mjs --2d` retained all 29 one-step trace digests and 614,071 bytes. Cold JS and sketch cost increased by 426 / 427 gzip bytes in Labs 01 / 29. Neither fetched the RC guide. Recovery from an interrupted upgrade used 50/136 requests and 272,990/3,453,504 gzip bytes.

All 140 unit tests passed. The local browser suite passed 131/134 on the first run; three five-second assertions (catalogue, charging, debounce) timed out and passed on a single-worker retry. The full [Pages build and publication](https://github.com/dmoliveira/CircuitBench/actions/runs/49913743366) passed. The hosted bench, catalogue, workbook and charging SVG matched the release bytes. Hosted WebGL reproduced all five matched traces, 108/108 visible guide layouts, both result IDs and both single-page prints offline.

## Cycle 38 · GPIO output resistance

**[Lab 19](https://dmoliveira.github.io/CircuitBench/?lab=19) · [practical](../docs/teaching.md#gpio-driver-practical) · [marked leads](../docs/images/driver.webp).** With a production preview on port 4197, Chromium and ngspice installed, run `node tools/driver.mjs`. The [script](../tools/driver.mjs) disconnects the cached bench from the network, takes one step with DS1.1 open, closes it and takes one more step. At tick **32,001** it exports all four lead orientations and then varies R1. Switching leads preserved every signal sample. The last signal change with the original load was at tick **16,332**. Both load edits produced new states at tick **32,001**.

| R1 | CH1 (V) | CH2 (V) | Supplied (mA) | From scope digits (Ω) | Before rounding (Ω) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 470 Ω | 2.792079 | 0.148515 | 5.940594 | 25.08 | 25.00 |
| 1 kΩ | 2.898551 | 0.072464 | 2.898551 | 24.84 | 25.00 |
| 2 kΩ | 2.948403 | 0.036855 | 1.474201 | 25.10 | 25.00 |

**Reference check.** A separate ngspice 47 deck models the high-side driver and conducting red die. Maximum absolute differences were below **1.78 × 10⁻¹⁵ V** across nine voltages and **3.60 × 10⁻¹⁷ A** across nine currents. `I:D8` has the opposite sign to the supplied current. The [unit checks](../tests/driver.test.ts) also recover a synthetic 50 Ω case and reject a second load on D8. A 1 MΩ load gives an unresolved three-decimal estimate. At low D8 and with W10 removed, the guide withholds the ratio.

**Workbook.** Run the [notebook](../docs/CircuitBench.ipynb) beside the eight `build/driver/driver-*.json` files. Six conducting cases recovered 25.000000 Ω; reversing exactly one pair gave a raw ratio of −25 Ω in two cases. All three rounding intervals contained 25 Ω. The two dark cases and six variants (other board, empty capture, wrong probe, floating socket, extra load and missing branch) produced no estimate. All 90 cells validated. All 30 Python cells executed with and without the exports. All 24 lesson images decoded offline. The [polarity search](https://dmoliveira.github.io/CircuitBench/notebook/?q=polarity) returned only Lab 19 at 320 px. The WebP download matched its 124,710 source bytes.

**Browser checks.** In WebGL and lightweight graphics, nine exports matched `bc7ea63` by SHA-256, including `26685de204f97be073da1ab31d4414ee69c7fa53651aeadbb363a49d3e0193e6` at 1 kΩ. Logging preserved the trace. Across 18 sizes the controls fit **72/72** layouts (off and both leads reversed, two contrast settings); marked pairs cleared the toolbars in **36/36**, up from 68/72 and 35/36 in the first prototype. The [regression suite](../e2e/driver.pw.ts) covers keyboard and touch, manual probe changes, delayed edits, stale code, Undo/Redo, an open return and offline recovery.

**One-page results.** Starting with DS1.1 closed, both captures used tick **16,001**. A measured +2.899 V across 1 kΩ; B measured −2.792 V with 470 Ω and CH1 reversed. The results matched the exported `.cbench` circuit IDs `24905d01a995` / `3865f7af5562` and the trace's `ColourMixer.hex` digest across an offline reload. Both capture buttons fit 18/18 sizes in each renderer. With maximum-length responses the preview and downloaded HTML printed on one Letter and one A4 page respectively. The HTML made no network requests.

**Release `4174489`.** All 143 unit and 136 non-native browser tests passed locally. The [Pages build and publication](https://github.com/dmoliveira/CircuitBench/actions/runs/49918320878) succeeded. Against `bc7ea63`, all 29 one-step traces matched (614,071 bytes); cold JS and firmware grew by 559 / 558 gzip bytes in Labs 01 / 29. Neither fetched the driver guide. An interrupted upgrade recovered using 50/140 requests and 371,735/3,582,710 gzip bytes.

The hosted bench, catalogue, workbook and WebP matched the release bytes. Initial parallel browser checks timed out waiting for offline installation. One fresh install took 12.4 s including navigation and cached 140 files. With a longer installation allowance the hosted WebGL checks passed offline: all nine trace matches, 72/72 layouts, 36/36 marked pairs, both circuit IDs, both one-page prints and all 24 images.

## Cycle 39 · Bridge balance

**[Lab 20](https://dmoliveira.github.io/CircuitBench/?lab=20) · [practical](../docs/teaching.md#bridge-practical) · [seven-state trace](bridge-balance.json).** In Guided mode choose a prediction with S1 open, then close S1, select **2 kΩ**, open S1, **Lift R5**, close S1 and **Undo**. Export trace JSON. The first row is the powered state at tick 0, held through the first step. The next six changes all occurred at tick **16,000**. The two final rows show an open load and its restoration. The only A0 sample was **2.500 V → 512** at tick 3,260.

| S1 | R5 | Measured A0 (V) | Measured A1 (V) | A0 − A1 (V) | A0 → A1 (µA) | Power off (Ω) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Open | 1 kΩ | 2.500000 | 2.500000 | 0 | 0 | 500.000000 |
| Open | 2 kΩ | 2.500000 | 2.500000 | 0 | 0 | 666.666667 |
| Open | Lifted | 2.500000 | 2.500000 | 0 | No branch | 1000.000000 |
| Closed | 1 kΩ | 2.272744 | 1.818231 | 0.454512 | 454.512399 | 461.540828 |
| Closed | 2 kΩ | 2.352952 | 1.764758 | 0.588194 | 294.096887 | 600.004000 |
| Closed | Lifted | 2.500000 | 1.666722 | 0.833278 | No branch | 857.151020 |

**Independent check.** Run `node --import tsx tools/bridge.ts` with ngspice 47. The [script](../tools/bridge.ts) compares the guide's electrical observations with six powered operating points and the resistance column with six separate source-disconnected decks. Maximum absolute differences: **1.581 × 10⁻¹² V**, **9.192 × 10⁻¹⁶ A** and **3.411 × 10⁻¹³ Ω** or less. Against the same reference, the [guide's Thévenin calculation](../packages/lessons/bridge.ts) differed by less than **1.145 × 10⁻¹² V** and **9.964 × 10⁻¹⁶ A**. With R1 changed to 3 kΩ and R5 reversed, the browser measured **−0.556 V** and **−555.56 µA** in the A0 → A1 direction.

**Workbook.** Place `bridge-balance.json` beside the [notebook](../docs/CircuitBench.ipynb). The two nonzero load currents recovered **1,000 / 2,000 Ω**, **833.344444 Ω** for the series resistance and **0.833277781 V** for the open-circuit difference. The measured lifted voltage differed from the intercept by **2.6 × 10⁻¹² V**. Neither balanced reading produced a resistance estimate. Eight invalid variants were skipped, and reversing the recorded R5 direction preserved the oriented measurement. All 90 cells validated; all 30 Python cells ran with and without the export.

**Browser checks.** Seven exports in both renderers retained their `4174489` SHA-256 hashes before and after logging. The final export is 12,484 bytes, SHA-256 `a49908e94425fb13503ad2a898842a3ad2b5a55e2363aed0617a4ee8f901377a`. Guide controls fit **144/144** layouts per renderer, up from 138/144 (four states, two contrast settings and 18 sizes). All **72/72** probe pairs cleared the toolbars, up from 70/72. [Browser regressions](../e2e/bridge.pw.ts) cover a delayed edit, keyboard and touch, lost wiring, stale code, Undo/Redo and offline reload. The [unit checks](../tests/bridge.test.ts) also include occupied sockets, extra loads and a pull-up on A1.

**A/B results.** The S1-open and S1-closed measurements shared tick 16,000 and circuit ID `00fd9d7327e3`. The `.cbench` kept S1 initially open and the second export added the closing event at tick 16,000. Both cards matched the firmware and circuit digests after offline reload. Both capture actions fit at 18/18 sizes in each renderer. Maximum-length answers printed on one Letter and one A4 page; the standalone HTML made zero requests. Offline at 320 px, [differential balance](https://dmoliveira.github.io/CircuitBench/notebook/?q=differential+balance) and four other searches isolated Lab 20; the image and workbook matched their source bytes.

**Release `0618e01`.** All 146 unit and 139 non-native browser tests passed locally. [Pages built and published the release](https://github.com/dmoliveira/CircuitBench/actions/runs/49922215891). Compared with `4174489`, all 29 one-step offline traces matched (614,071 bytes). Cold lightweight JS and firmware in Labs 01 / 29 used 216,692 / 226,344 gzip bytes, up 94 / 91 bytes; neither downloaded the bridge guide. The interrupted upgrade recovered using 52/143 requests and 253,935/3,589,061 gzip bytes.

The hosted bench, catalogue, service worker, workbook and `meter.webp` matched the retained build byte for byte. With the network then disabled, the hosted WebGL check reproduced all seven trace hashes, **144/144** guide layouts and **72/72** visible meter pairs. Both capture actions fit at all 18 sizes, the two cards survived reload and both paper sizes printed on one page. The hosted offline catalogue decoded all 24 images and all nine tested image downloads matched their sources.

## Cycle 40 · Settled PWM ripple

**[Lab 23](https://dmoliveira.github.io/CircuitBench/?lab=23) · [practical](../docs/teaching.md#filter-practical) · [measurement rule](../docs/models.md#settled-pwm-ripple).** The first 1 ms step contains no complete D9 cycle. After that step, use the guide to advance 25 ms, open S1 and advance 115 ms. Set RV1 to 75%, advance 170 ms, close S1 and advance 25 ms. Set 25%, advance 80 ms, open S1 and advance 115 ms. The guide uses the last complete cycle only after 10τ and two matching periods. Each of these six readings was logged and marked in a separate scope export. The table is in run order. Tick bounds describe the **measured period**, not the end of the run.

| RV1 | S1 | D9 ticks [start, end) | A1 mean (V) | Vpp (V) | RMS (V) | AC-only RMS (V) |
| ---: | --- | --- | ---: | ---: | ---: | ---: |
| 50% | Closed | 352218–384859 | 2.509821 | 2.291218 | 2.600842 | 0.682038 |
| 50% | Open | 2212698–2245339 | 2.509825 | 0.254012 | 2.510897 | 0.073362 |
| 75% | Open | 4917722–4950362 | 3.764722 | 0.189050 | 3.765117 | 0.054590 |
| 75% | Closed | 5342042–5374682 | 3.764716 | 1.739236 | 3.799044 | 0.509561 |
| 25% | Closed | 6623195–6655834 | 1.254803 | 1.756349 | 1.356331 | 0.514881 |
| 25% | Open | 8451034–8483677 | 1.254882 | 0.191053 | 1.256094 | 0.055174 |

At 50%, opening the bypass reduced the ripple by **88.91%** while changing the mean by **+3.978 µV**. The guide labelled the earlier switch position, rejected unchanged traces just after a control moved, waited for the new A0 code and withheld the period at 100%. Across both offline renderers the ten unmarked exports matched all prior hashes (29,389,414 bytes per run), including after logging. All six marked exports also matched. The guide controls fit **144/144** layouts per renderer after correcting clipping on short screens. The expanded time-constant explanation fit at six sizes including 320 × 568 and 568 × 320.

**Independent reference.** `node --import tsx tools/filter.ts` repeats the [six 150 ms ngspice 47 comparisons](#cycle-15--pwm-filter) with the guide and the worker's 2,048-row limit. It recovered exactly the same interval statistics as the full trace. The [original CSV](filter.csv) was unchanged. Largest absolute differences from SPICE: **49.68 µV** mean, **0.841 mV** RMS and **9.474 mV** Vpp or less. The continuous predictions were within **109 µV** mean and **145 µV** Vpp. Fitting both halves of each measured period gave 12 estimates **4.935–5.000 µs** longer than SPICE, consistent with the 10 µs integration grid. The SPICE fits were within 0.1 µs of the component values. The stimulus uses observed transition times; this comparison does not validate the Uno timer phase.

**Workbook and print.** All 90 cells validated and all 30 Python cells ran both empty and with six arbitrarily named exports. With the scope summaries removed, the raw-event means, Vpp and RMS agreed to within **4.45 × 10⁻¹⁶ V**. Reversing the cursors and passive currents preserved all six results. Thirteen incomplete, changed or inconsistent intervals produced no fit. For the separate fresh-start 25/115 ms comparison, the paired results carried ticks **384859 / 2212698**, the 12-digit circuit ID `1b92400f44f9` and the `Dial.hex` digest. Offline reload, single-page Letter/A4, zero network requests from the HTML and **18/18** visible paired capture actions passed in both renderers.

**Regressions.** [Browser checks](../e2e/filter.pw.ts) include the rising D9 trigger at tick 25,818, manual probe replacement, a delayed edit, stale source, keyboard, touch and reversed capture order. Making advances await worker acknowledgement initially lost keyboard focus in the RC lesson. Keeping the checkpoint mounted restored focus; all six RC and filter browser checks passed together. At 320 px offline, `low pass`, `PWM ripple`, `settling time`, `AC RMS` and `Lab 23` each isolated the worksheet. The 119,452-byte image and 112,823-byte workbook matched their sources.

**Release `03e648a`.** [Pages build and publication](https://github.com/dmoliveira/CircuitBench/actions/runs/49926499798) succeeded; the browser step took 7 min 48 s. Locally, 149 unit checks passed. Of 142 non-native browser checks, 139 passed together and the three timeouts passed on isolated reruns (concurrent notes, mobile starter loading and switch replay). Against `0618e01`, the 29 offline one-step traces matched by SHA-256 (614,071 bytes). Initial lightweight JS and firmware used 217,078 / 226,735 gzip bytes in Labs 01 / 29, up 386 / 391 bytes. Neither requested the filter guide. Interrupted upgrade recovery fetched 55/147 files and 283,840/3,596,960 gzip bytes.

**Published files.** The bench, catalogue, service worker, workbook and `ripple.webp` matched the retained release byte for byte. After disconnecting from Pages, WebGL reproduced all ten unmarked and six marked hashes and **144/144** layouts. Lightweight mode reproduced the two result cards, **18/18** visible capture actions and both one-page prints after reload. All 24 illustrations decoded offline.

## Cycle 41 · Serial delay

**[Lab 21](https://dmoliveira.github.io/CircuitBench/?lab=21) · [worksheet](../docs/teaching.md#serial-practical) · [measurement rule](../docs/models.md#serial-latency-trials) · [raw timings](latency.csv).** Start each trial with S1 open, step the indicated number of times, close for one 1 ms step and reopen. The guide repeats these deadlines from reset, stopping at tick 400,000. Compare the D8 rising edge with the write of byte 12, `D` in `DOWN`. Byte 4 is the `D` in `READY`. This is a register-write delay, not a receiver timestamp.

| Initial steps | S1 closes (tick) | D8 ↑ → D, AVR8js | LED at D, AVR8js | D8 ↑ → D, simavr | D8 at D, simavr |
| ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 16000 | 10591.6875 µs | 0.000 mA | 11693.5000 µs | Low |
| 11 | 176007 | 590.9375 µs | 2.899 mA | 1696.6250 µs | Low |
| 12 | 192007 | 9.0000 µs | 2.899 mA | 693.3125 µs | High |
| 14 (control) | 224010 | 9.0000 µs | 2.899 mA | 9.1250 µs | High |

**Why the two middle rows differ.** In AVR8js, both the 11 and 12 step runs finished *writing* startup at tick 168,921. Adding one configured 8N1 frame (16,640 clocks) gives an estimated end of 185,561. D8 rose 586.8125 µs **before** this estimate in one run and 408.375 µs **after** it in the other. Stock simavr v1.7 [includes an extra parity slot even in 8N1](#cycle-10--serial-byte-integrity). At 11 steps its last startup byte was still unwritten at the rise, and the `D` write came after D8 fell. Even at 12 steps the write had to wait. The 14-step control allows time for both transmitters to drain; the delays then differed by two ticks. Neither timing model establishes hardware latency.

**Reproduce.** Build `build/contact-ref` as in [Cycle 23](#cycle-23--contact-timing), then run `node --import tsx tools/latency-reference.ts`. The [comparison](../tools/latency-reference.ts) checks the manifest, all 2,034 loaded flash bytes, and the manual versus scheduled input, signal and serial histories. Only the D2 deadlines, levels and stop tick go to the second emulator. The largest input slip was two clocks. **84/84 bytes** matched in order; the CSV preserves each engine's own edge and write ticks.

**Offline bench.** In each renderer the three unmarked traces (29,534 bytes together) and three marked traces matched all six pre-change SHA-256 digests. Logging preserved the traces. Each `.cbench` retained an initially open S1, the two precise deadlines, firmware and stop tick. The notes matched both cursors, voltage and current. A project download confirmation initially covered controls in 30 layouts; moving the short confirmation below the mobile drawer restored **144/144** guide layouts per renderer. The [browser checks](../e2e/latency.pw.ts) also cover a delayed 2 kΩ edit, Undo, stale code, keyboard focus, touch rotation, zoom and offline reload.

**Worksheet and results.** All 90 notebook cells validated. All 30 Python cells ran both empty and with three out-of-order exports. Removing the cursors preserved all edge and write ticks, voltages and currents. The reader skipped 21 incomplete or ambiguous trials and three malformed files. Both offline renderers showed the paired capture action at **18/18** sizes. Even when the trials ran in reverse order, the printed result used ticks 185636 / 192239, S1 open / closed and circuit `6b65fd2f337e`. Letter and A4 each printed on one page; the standalone HTML made no network requests.

**Release `2009502`.** [Pages build and publication](https://github.com/dmoliveira/CircuitBench/actions/runs/49931631987) succeeded; the browser step took 7 min 22 s. Locally, all 152 unit and 145 non-native browser checks passed. Compared with `03e648a`, all 29 offline one-step trace hashes matched (614,071 bytes). Initial lightweight JS and firmware used 217,477 / 227,141 gzip bytes in Labs 01 / 29, up 399 / 406 bytes. Neither requested the new timing panel. The interrupted upgrade fetched 59 of 150 files and 320,676 of 3,603,067 gzip bytes.

**Published files.** The bench, catalogue, service worker, 116,472-byte workbook and `latency.webp` matched the retained build byte for byte. With the network then disabled, WebGL reproduced all six trace hashes, all three project schedules and **144/144** guide layouts. Lightweight mode restored both result cards after reload, the paired action fit **18/18** sizes, and both paper formats printed on one page. All 24 illustrations decoded offline. At 320 px the offline catalogue search for `UART backlog` opened the 11 ms challenge; the guide and marked interval both read **590.94 µs**.

## Cycle 42 · Two sketches, one switch schedule

**[Lab 08](https://dmoliveira.github.io/CircuitBench/?lab=8) · [Lab 09](https://dmoliveira.github.io/CircuitBench/?lab=9) · [classroom practical](../docs/teaching.md#switch-timing-practical) · [measurement rule](../docs/models.md#comparing-the-two-sketches).** Choose **Compare** in Debounce. The [worker](../packages/lessons/compareContacts.ts) resets each supplied application with the button released on the same wiring. Pair by requested edge number, then time D8 relative to **each CPU's measured D2**. The two D2 ticks differed on **35/62** requests, by up to four clocks. The first D2 fall in 02 was requested at tick 720,000 and occurred at 720,002 / 720,000.

| Request pattern | D2 changes per run | Different D2 ticks | D8 · ButtonLamp | D8 · Debounce | Ideal at 20 ms, each |
| --- | ---: | ---: | ---: | ---: | ---: |
| 01 Clean | 2 | 1 | 2 | 2 | 2 |
| 02 Bounce | 14 | 7 | 14 | 2 | 2 |
| 03 Short tap | 14 | 8 | 14 | 0 | 0 |
| 04 Double | 28 | 16 | 28 | 4 | 4 |
| 05 Phase test | 4 | 3 | 4 | 2 | 0 |

**Observed versus predicted.** In 02 both circuits saw #7 at 821,761. D8 rose at 821,894 / 1,148,576; the ideal transition at 1,141,761 was neither measurement. Filtering added **326,682 ticks = 20.417625 ms**. Both LED currents were 2.899 mA at the rising edge. In 05 the two lows each lasted 312,001 ticks on ButtonLamp and 312,000 on Debounce. Only the first Debounce press lit the LED. Changing the ideal hold from 20 to 19.5 ms changed both predictions from zero to four edges while the measurements stayed fixed.

**Reproduction.** Rerunning [Cycle 23](#cycle-23--contact-timing) with `node --import tsx tools/contacts.ts` reproduced [contacts.json](contacts.json) byte for byte. Across ten boots simavr and AVR8js agreed on all 124 input changes, 72 output associations and 450 serial bytes. Response delays differed by at most 130 ticks. The phase case remains an observation, excluded from the four graded patterns.

**Offline comparison.** For both graphics modes, the ten original replay JSON/CSV pairs matched their 20 prior SHA-256 digests (302,506 bytes). The loaded HEX and Compare action were visible in **72/72** instrument layouts per mode. Both plots initially fit 138 of 180 dialog layouts; moving the question below the traces on short screens raised that to **180/180** for each renderer. The two modes produced identical CSV bytes across five patterns × eleven hold settings (55 exports, 200,034 bytes). All 1,364 input and 792 output observations matched the reference runs. Recomputing the ideal lane from the actual durations matched all 444 predictions. The measured SVG paths stayed fixed during each sweep.

**Bench and workbook.** Cancelling a delayed firmware fetch, retrying and closing preserved the one-step trace. A renamed Debounce image still showed `Debounce.hex`; a Blink image named `Debounce.hex` showed `HEX 42595f02`. [Browser tests](../e2e/debounce.pw.ts) cover stale source, Redo, broken return, a rapid pattern change and opening the chosen replay offline. The [workbook](../docs/CircuitBench.ipynb) validated 90 cells and ran all 30 Python cells with and without data. It matched seven paired downloads, including five with reversed rows and unrelated filenames, and rejected 30 inconsistent pairs and four malformed files. The original single-run CSV and four-pattern check JSON still worked.

**Release `dfb544c`.** [Pages built and published](https://github.com/dmoliveira/CircuitBench/actions/runs/49935920161) the switch comparison. Its browser step took 9 min 59 s. Locally, 153 unit checks and 145 of 147 non-native browser checks passed on the first run. The five-second waits for the offline Timing button and a switch replay to pause expired; both tests passed individually (11.3 and 13.0 s). All 29 offline one-step trace hashes matched `2009502` (614,071 bytes). Lightweight startup used 217,831 / 227,480 gzip bytes for Labs 01 / 29, up 354 / 339 bytes. Neither requested the comparison panel or its worker. The interrupted upgrade fetched 61 of 153 files and 327,782 of 3,611,239 gzip bytes.

**Published files.** The bench, catalogue, worker, 121,994-byte workbook and both switch illustrations matched the retained `dfb544c` files byte for byte. With the network disabled after installation, WebGL reproduced the 20 previous JSON/CSV digests and showed the firmware label and Compare action in all 72 layouts. Lightweight mode matched the local 55 paired CSV digests and event counts. Both plots fit all 180 comparison layouts. All 24 catalogue images decoded offline.

## Cycle 43 · ESP32-C3 teaching ADC

**[Lab 30](https://dmoliveira.github.io/CircuitBench/?lab=30) · [dial practical](../docs/teaching.md#esp32-c3-dial-practical) · [model and sources](../docs/models.md#esp32-c3-teaching-adc) · [measured curves](../docs/images/c3-adc.svg).** Version 2 of the bounded C3 interpreter samples **GPIO0 / IO0** on `analogRead(0)`. A 10 kΩ RV1 runs from 3.3 V to ground, with each end segment at least 1 Ω. The fixed 11 dB teaching transfer divides 0–2.5 V into 4096 bins. The raw code cannot distinguish a voltage in the last bin from an input above range.

| Circuit | IO0 at 50% | Raw at 50% | Last whole % below top code | First whole % at 4095 |
|---|---:|---:|---|---|
| RV1 | 1.650 V | 2703 | 75% · 2.475000 V → 4055 | 76% · 2.508000 V |
| RV1 + 10 kΩ from g14 to g20 | 1.320 V | 2162 | 85% · 2.487805 V → 4076 | 86% · 2.533024 V |

**Voltage and code.** Run `node --import tsx tools/c3-adc.ts` with ngspice 47 to regenerate the [202 readings](c3-adc.csv) and chart. The [independent netlists](../tools/c3-adc.ts) wire a separate DC divider at each whole percent, with and without the extra resistor. Maximum absolute voltage differences were 8.89 × 10⁻¹⁶ and 1.34 × 10⁻¹⁵ V or less respectively. All 202 last samples and their serial lines matched the ideal transfer applied to the reference voltages. Both sweeps were monotonic. ngspice checks the **divider**; this comparison does not validate a physical ADC or conversion time. E02 remains inconclusive.

**Ordering and missing data.** [Boundary checks](../tests/c3Adc.test.ts) covered both sides of 4095 transitions, clipping, a change one tick before sampling, two changes on the sample tick and replay with different time slices. With the starter, the first sample and print occur at teaching tick 320. The next follows at 170080 after a four-digit line. In **Raw and bit**, 0% → 50% and 100% → 50% both gave 2703, with digital readings 0 and 1 respectively. Removing W3 after 100% left a fallback 4095 with blank voltage and saturation flag. Reconnecting and stepping supplied a valid reading again.

**Worksheet.** All 93 cells validated. All 31 Python cells executed without data and with a real ADC download. The Lab 30 cell reproduced both reference sweeps, restored three browser exports of 7, 8 and 16 rows with rows and columns reversed and skipped 23 inconsistent records and six malformed files. The first in-range 4095 and a fallback with its prior conversion outside the retained window were both accepted.

**Release `11ed078`.** 163 unit tests and all 150 non-native browser tests passed. The [offline dial test](../e2e/c3-adc.pw.ts) exports a C3 project on a 320 px phone, switches to the Uno, imports and replays the C3 with identical ADC CSV. A longer offline sweep gave matching values and teaching ticks for 13 settings in WebGL and lightweight mode. Eight downloads matched across renderers (46,007 bytes), including replay, the floating input, the user-placed 10 kΩ load and the one-page HTML. That HTML made no network requests and printed on one page in both A4 and Letter. Guide and expanded ADC controls fit **72/72** layouts across 18 viewport sizes, both contrast settings and both renderers.

**Upgrade from `dfb544c`.** All 30 starters opened offline. The one-step trace matched all 28 Uno digests (609,633 bytes). Replacing just `"engineVersion":"2"` with version 1 in the 4,438-byte C3 lamp trace recovered its earlier digest. The new IO0 trace was 2,627 bytes. Lab 01 / 29 lightweight starts used 219,948 / 229,615 gzip bytes, up 2,117 / 2,135 with the same requested module groups. After interruption the successful upgrade fetched 64 of 155 assets (336,444 of 3,621,634 gzip bytes).

**Published.** [Pages run 49941005054](https://github.com/dmoliveira/CircuitBench/actions/runs/49941005054) published `11ed078` at 00:32 UTC on 17 December. Eight hosted files matched the retained build byte for byte, including the worker with all 155 asset digests. After disconnecting from the network, the hosted lightweight bench reproduced all 13 settings and teaching ticks, eight downloads, 36 layouts and both one-page prints. All 25 illustrations decoded offline.

## Cycle 44 · Inspect a saved replay

**[Replay details](../docs/projects.md#history-and-replay) · [version checks](../tests/project.test.ts) · [browser recovery](../e2e/projects.pw.ts).** The replay requirement in `part-lock.json` identifies the target, engine, version, time base and ticks per second. The existing image and source hashes still identify the executable and editor draft separately. The [reader](../packages/schema/project.ts) accepts a legacy lock without an execution requirement and checks all five fields when present. The same check applies to local recordings. The wiring fingerprint shown beside the program uses the [one-page result definition](../apps/web/inventory.ts); the lock’s topology digest also covers starting part settings.

**Matched projects.** 62 previously written archives opened, exported and reopened: one schema 1 Uno, 59 schema 2 Uno and two schema 2 C3. The 47 distinct simulations matched the previous input log and trace hashes (272 applied inputs, 3,315,100 trace bytes). Runs without a recording used a 1 ms step. The added lock data took 150–155 uncompressed bytes for each of 60 recordings. A different engine, version, board, clock unit or tick rate failed validation. A snapshot with a mismatched C3 version left the open Uno’s 1 ms trace byte-identical.

**Paused serial recovery.** On `11ed078`, stepping Lab 13 for 1 ms, sending `abc` while paused and reloading changed the number of replay actions from 1 → 0 → 1. The accepted send changed neither the pause tick nor a physical setting, so the browser still had the earlier recording. Including replay eligibility and event count in the recovery trigger produced 1 → 0 → 0. The separate snapshot taken before sending still replayed, with zero pending or transmitted bytes.

**Input order and limits.** In [Lab 30](../e2e/c3-adc.pw.ts) nine paused changes at tick 16000 survived reloading. The last position was 100%, the start was 50%, and replay reproduced the ADC CSV. The [runtime checks](../tests/runtime.test.ts) accepted exactly 4,096 changes and exactly 30 simulated minutes. One extra event or tick disabled replay, while the last applied setting remained available.

**Release `2f7fa37`.** 165 unit tests and 152 non-native browser tests passed. Six offline re-exports and 68 displayed input rows matched between WebGL and lightweight mode. For the longest recording the first and last pages were checked, through input 4096 at tick 28800000000. All **216/216** layouts kept table cells and controls accessible across 18 screen sizes, both contrast settings and three projects per renderer. The [cold-start check](../tools/startup.mjs) verified all 30 execution locks and reproduced the previous 616,698 trace bytes. With unchanged request groups, Lab 01 / 29 lightweight startup grew by 683 / 674 gzip bytes. The details panel loaded only when expanded. An interrupted offline upgrade fetched 63 of 157 assets (334,999 of 3,624,105 gzip bytes).

**Published.** [Pages run 49943407405](https://github.com/dmoliveira/CircuitBench/actions/runs/49943407405) published `2f7fa37` at 00:51 UTC on 17 December. Ten hosted files matched the retained release byte for byte, including the service worker with 157 verified digests covering 5,444,431 bytes. One stylesheet request returned HTTP 503; the direct asset URL then returned the matching 1,249 bytes. With the network disabled after installation, the hosted lightweight bench matched the six local re-exports, 68 input rows and 108 layout checks. Loading an incompatible C3 snapshot preserved the Uno trace (`19a708e158d42f22e3c9c515abded7f77f46b210810b7321c99eeff76a0b4586`).

## Cycle 45 · ESP32-C3 teaching PWM

**[Lab 31](https://dmoliveira.github.io/CircuitBench/?lab=31) · [practical](../docs/teaching.md#esp32-c3-pwm-practical) · [timer definitions](../docs/models.md#esp32-c3-teaching-pwm) · [pulse chart](../docs/images/c3-ledc.svg).** The IO4 timer (`LEDC-1`) drives the electrical solver on each edge, including while a sketch waits. The [timer tests](../tests/c3Ledc.test.ts) cover every code at 4–10 bits and 500, 1000 and 2000 Hz: **6,096 combinations**. Pulse widths differed from the ideal count ratios by at most half a teaching tick. The two extreme codes produced constant levels. The maximum-code rule follows [Arduino-ESP32 3.3.7](https://github.com/espressif/arduino-esp32/blob/3.3.7/cores/esp32/esp32-hal-ledc.c#L329-L345). These checks concern the teaching timer, not a native C3 or chip timing.

| 50% duty | Period | High time | Peak IO4 | Mean IO4 | Mean LED1 |
|---|---:|---:|---:|---:|---:|
| 8-bit code 128, 1 kΩ | 1 ms | 500 µs | 3.268599 V | 1.634300 V | 0.628019 mA |
| 4-bit code 8, 1 kΩ | 0.5 ms | 250 µs | 3.268599 V | 1.634300 V | 0.628019 mA |
| 8-bit code 128, 470 Ω | 1 ms | 500 µs | 3.235644 V | 1.617822 V | 1.287129 mA |
| 8-bit code 128, W2 open | 1 ms | 500 µs | 3.300000 V | 1.650000 V | 0.000000 mA |

**External calculation.** Run `node --import tsx tools/c3-ledc.ts` with ngspice 47 to regenerate the [26 comparisons](c3-ledc.csv) and SVG. The [reference](../tools/c3-ledc.ts) builds a separate pulse or DC source, 25 Ω pad, resistor and 2 V / 10 Ω LED model. The ideal count ratios set the pulse widths independently of the bench. The ramps take 100 ps each. Counting the third rise and fall from the initial low avoids mispairing the first falling edge of a clipped pulse. The 20 measured periods matched. Six steady cases have blank timing fields.

**Quantisation.** At 2000 Hz, 8-bit code 254 calls for 7937.5 of 8000 ticks high; the bench uses 7938. The largest difference from the reported ngspice widths was 0.5008 tick including decimal output rounding. Maximum absolute mean differences were 204.4 µV and 78.4 nA. Subtracting the independently predicted effect of the duty rounding left at most **0.492 µV and 0.353 nA**. Peak differences stayed below 0.436 µV. The [guide](../packages/lessons/ledc.ts) requires observed rises bracketing a fall after the latest wiring or duty change. At a steady level it checks one window without reporting a measured frequency.

**Workbook and replay.** All 96 [workbook](../docs/CircuitBench.ipynb) cells validated. The 32 Python cells ran both without files and with 31 traces in reversed event order: all 26 reference cases, three stops of **Two levels**, a changed return and a delayed attachment. The Python interval bounds, high ticks, means and frequencies matched the guide. It rejected 35 inconsistent traces and five malformed or wrong-format files. Reopening 62 earlier `.cbench` projects still reproduced the 47 distinct baseline traces (3,315,100 bytes, 272 inputs).

**Small screens.** With the expanded scope and duty 254, the first guide put **Mark cycle** and **Log PWM** below the visible panel in 7 of 36 lightweight layouts. [Fitting the controls to the panel](../apps/web/ledcGuide.css) brought this to 0 of 36. At 1024 × 720 the guide now shows **992.1875 µs high · 7.8125 µs low**, the tick ratio, the peak and all three readings together. [Keyboard and touch tests](../e2e/c3-ledc.pw.ts) also check that the steady levels have no measured period.

**Reproducible downloads.** On `f3d4e4f`, the two renderers produced 18 identical downloads (462,634 bytes). The nineteenth, `fast.cbench`, had four identical entries but two different file hashes. The ZIP times differed by 12 seconds. With a clock set to 1970 or 2101 the writer instead rejected the date. The [shared ZIP writer](../packages/schema/zip.ts) now uses the fixed local calendar fields of the classroom packs. Browser save times remain separate.

**Matched clock test.** Re-exporting the 62 earlier projects and the new Lab 31 project produced **298,575 bytes**. Unpacking and resaving all 63 at UTC/1970, Sydney/2036, New York/2101, Kathmandu/2070, Kiritimati/2000 and Pago Pago/2026 gave 378 byte-for-byte matches. The [clock regression](../tests/project.test.ts) exercises the invalid years. Building the display and switch packs before and after removing their extra unzip/compress pass reproduced both complete ZIP files (1,533,704 and 1,175,847 bytes respectively), including their 14 editable projects.

**Release `a17fd2a`.** [Pages run 49949850638](https://github.com/dmoliveira/CircuitBench/actions/runs/49949850638) passed the unit and non-native browser suites and published at 01:29 UTC on 17 December. The browser step took 6 min 58 s. All 30 earlier offline starter traces matched `2f7fa37` (616,698 bytes). Lab 31 added a 4,149-byte trace. Lightweight startup used 223,226 / 232,886 gzip bytes in Labs 01 / 29, up 2,595 / 2,597 with the same 8 / 14 request groups. Retrying an interrupted upgrade requested 68 of 161 files (377,989 of 3,635,885 gzip bytes).

**Hosted comparison.** Fourteen hosted files matched the retained release, including all 161 digests in the service worker (5,478,456 raw bytes). With the browser disconnected after installation, the hosted lightweight bench reproduced the local WebGL and lightweight results: 26 illustrations, 16 logged intervals, 36 guide layouts per run, two one-page print formats and identical replay. All **19 downloads** matched byte for byte (463,831 bytes) with the clocks set to 1970 in Pago Pago, 2101 in Kiritimati and 2036 in UTC. The 1,197-byte **Fast pulses** project had SHA-256 `f57543a251f1763a6b306a89f79bfdd73443247b23ee13fb6a468bdbc31e22c2` in each case.

## Cycle 46 · Simulation history and playback

**Reproduce.** Run `node --import tsx tools/frames.mjs path/to/previous/dist dist > build/frames.json` after building both versions. With only `dist`, the [benchmark](../tools/frames.mjs) checks repeatability. Each case runs a fresh production worker in Chromium. After an initial run and eight warm-up requests, time each command through reconstruction of the complete frame on the main thread. Count rows across the scope, ADC, serial bytes, serial formats and recorded controls. After timing, hash the UTF-8 JSON for every reconstructed frame. The script checks those hashes across builds and three repetitions in alternating order.

**Results.** `a17fd2a` → `ffbec7e`, Chromium 160.0.8195.19, Apple M5 Pro. All **988 frames** per repetition matched (1,404,144,379 bytes of reconstructed JSON). Worker traffic went from **2,454,975 to 111,112 history rows**, 95.47% fewer. This counts rows, not network or memory bytes. Times below are the median of the three run medians in milliseconds, excluding React, painting and hashing.

| Workload | Requests | Rows before → after | Median ms before → after |
|---|---:|---:|---:|
| Uno button · 1 ms | 96 | 1,437 → 3 | 0.300 → 0.315 |
| Uno PWM · 1 ms | 96 | 143,673 → 104 | 10.565 → 0.510 |
| Uno SPI · 1 ms | 96 | 288,772 → 336 | 21.905 → 0.450 |
| Uno filter · 1 ms | 96 | 197,988 → 9,804 | 20.555 → 3.217 |
| Uno filter · 32 ms | 12 | 25,332 → 24,624 | 77.902 → 71.588 |
| C3 dial · 32 ms | 96 | 386,260 → 2,023 | 0.880 → 0.065 |
| C3 UTF-8 and ADC · 32 ms | 96 | 386,969 → 42,221 | 0.967 → 0.215 |
| C3 1 kHz · 32 ms | 112 | 229,376 → 7,168 | 12.882 → 1.207 |
| C3 2 kHz · 64 ms | 96 | 196,608 → 24,576 | 14.922 → 3.990 |
| C3 1 kHz · 0.32 ms | 96 | 196,608 → 61 | 12.217 → 0.190 |
| C3 paused dial changes | 96 | 401,952 → 192 | 1.312 → 0.105 |

**Limits.** The small button trace added 0.015 ms in this run. A 32 ms filter step replaces the entire electrical window, so the [sender](../packages/runtime/transport.ts) must still provide 2,048 states. The [transport tests](../tests/transport.test.ts) cover complete and partial eviction, paused inputs at the same tick, frozen readings and discarded packets during wiring edits. The [filter test](../e2e/filter.pw.ts) checks that two non-overlapping scope windows still have a common ADC and serial prefix.

**Browser checks.** `ffbec7e` passed 197 unit and all 155 non-native browser checks. The 31 offline one-step traces matched `a17fd2a` (620,847 bytes). Lightweight startup increased by 327 / 328 gzip bytes in Labs 01 / 29 with the same requested module groups. The interrupted upgrade fetched 55 of 161 files (251,669 of 3,636,253 gzip bytes).

**Playback clock.** The 15 ms cap per 8 ms callback in `ffbec7e` limited 2× to **1.875×** even with a perfect timer. The [controlled-clock test](../tests/playback.test.ts) advanced 30,000,000 ticks in one second instead of 32,000,000. A 20 ms cap fixed that but raised p95 control response for the dense filter above 54 ms. The new clock uses a 5 ms interval at 2×, a 12 ms live cap and no polling interval while idle. The same test now gives the requested ticks at 2×, 0.01× and 1×. It also checks a one-minute interruption, a trigger, a guided stop and a same-tick replay.

**Real timers.** Run each pair of built workers side by side in Chromium at 0.01×, 1× and 2×. From the first rate reading, measure ticks over 5.5 seconds, alternating RV1 between 75% and 25% (or pressing and releasing SW1) about ten times per second. At a requested 2× the C3 dial went from **1.754 to 2.000×**, the dial with 1 kHz IO4 PWM from **1.765 to 2.000×**, and Uno ButtonLamp from **1.796 to 2.000×**. The filter remained compute-limited: **0.457 to 0.467×**. At 1× / 2× its p95 command-to-reply times went from 34.9 / 36.4 to 28.5 / 28.2 ms. These short local trials measure worker responses, not frame paint times or performance on school hardware.

**Phone settings.** `0f38d41` adds a speed selector, simulated time and the measured rate under **Lab settings**. Across 18 portrait, landscape, tablet and desktop viewports the previous toolbar showed the selector at 13 widths, time at 3 and the running rate at 9. The settings controls fit in **72/72 offline layouts** (both renderers, normal and classroom contrast), including 320 × 568 and 568 × 320. All six speed settings reached their displayed targets with the Lab 30 dial. The [phone regression](../e2e/controls.pw.ts) switches from 2× to 0.01× during playback and checks the independent 16,000-tick paused step. All 35 selected production browser tests passed. Retrying an interrupted upgrade from `a17fd2a` fetched 56 of 161 files (277,493 of 3,636,632 gzip bytes).

**Publication.** [Pages run 49954244073](https://github.com/dmoliveira/CircuitBench/actions/runs/49954244073) deployed `0f38d41` at 02:01:10 UTC on 17 December. The hosted release matched the local build in 13 directly fetched files and all 161 digests in the offline manifest. Repeating the offline settings exercise from Pages passed 72/72 layouts.

## Cycle 47 · Memory after reset

**Finding.** Power off stopped the timer but left the old board, CPU and up to 8,192 solver states reachable until the next boot. [Reset](../apps/web/useSimulation.ts) now hands off the final input positions and recording before releasing that worker state. The next Run can use the same loaded worker module. Pausing still keeps the live board available.

**Matched runs.** `0f38d41` → `e701261` on the same desktop Chromium build. In a fresh 2D tab per lab, extend the Step request to the duration below, export the paused trace, reset, and collect garbage in the worker. Use `Runtime.getHeapUsage.usedSize` on the worker target, median of three cold board starts per tab. Every export matched by SHA-256 before and after (12 comparisons), including ADC and serial clipping. These are live V8 heap bytes, not total RAM or reserved capacity.

| Lesson | Simulated ms | Scope states | After reset, bytes before → after | Reduction |
|---|---:|---:|---:|---:|
| 23 · PWM filter | 120 | 2,048 | 18,875,944 → 1,000,004 | 94.70% |
| 24 · SPI | 2,500 | 2,048 | 23,646,684 → 970,420 | 95.90% |
| 30 · C3 ADC | 12,000 | 1 | 896,812 → 739,332 | 17.56% |
| 31 · C3 PWM | 8,000 | 2,048 | 15,719,476 → 739,088 | 95.30% |

**Reproduce a classroom session.** With a production preview on port 4197, run `node tools/soak.mjs 1 > build/soak-1.jsonl`. Substitute `0.01` or `2` for the other speeds. For a short check use `node tools/soak.mjs 1 2 4 --2d` (two four-second runs and two replays in lightweight mode). The [exercise](../tools/soak.mjs) disconnects after installing the offline copy, changes the sketch, runs a C3 dial with IO4 PWM, moves the dial and compares the full download hash and input log against a replay. It disconnects IO0, checks the floating reading, repairs the wire and resets. Queue delay measures command dispatch to worker receipt; reply includes delivery back to the page. Visual feedback is click to the first animation callback showing the selected preset. Animation callbacks count rendering opportunities, not physical display frames.

**Regression checks.** 198 unit tests and 46 selected production browser checks passed. Retrying the interrupted offline upgrade from `0f38d41` fetched 55/161 files (251,974 of 3,636,659 gzip bytes). All 31 offline trace downloads matched the previous release (620,847 bytes). Cold lightweight startup kept the same request groups, with Lab 01 at 223,846 gzip bytes (+26) and Lab 29 at 233,509 (+28).

**Publication.** [Pages run 49955940724](https://github.com/dmoliveira/CircuitBench/actions/runs/49955940724) deployed `61aff11` at 02:14:51 UTC on 17 December. The local copy matched 13 direct downloads and all 161 offline digests (5,480,645 bytes). All 12 hosted reset trials matched the local `e701261` traces. The largest post-reset worker heap was 1,047,200 bytes; the largest difference between corresponding local and hosted readings was 744 bytes.

### Three concurrent half-hour sessions

Ran the [offline exercise](../tools/soak.mjs) on `e701261` at 1440 × 900 with WebGL in three headless Chromium 160.0.8195.19 instances on the Apple M5 Pro desktop. Each alternated 1 and 2 kHz IO4 PWM over 15 rounds, each with a live minute and replay. All **45 pairs** matched exactly (84,294,013 live trace bytes, 1,080 ordered dial changes, identical stop ticks). All 45 W3 disconnections reported a floating IO0 and all 45 repairs read 2703. Each page created just one simulation worker, reported no page errors and had zero workers after closing.

| Target | Median live / replay speed | Live animation callbacks/s, median | Queue p95 | Reply p95 | Visual feedback p95 | Slowest pause reply |
|---|---:|---:|---:|---:|---:|---:|
| 0.01× | 0.009997 / 0.009999 | 58.49 | 0.2 ms | 16.1 ms | 34.0 ms | 15.3 ms |
| 1× | 0.999669 / 0.999925 | 58.37 | 0.5 ms | 16.0 ms | 34.2 ms | 16.4 ms |
| 2× | 1.999424 / 1.999883 | 58.21 | 1.2 ms | 16.1 ms | 34.2 ms | 15.7 ms |

The p95 values use nearest rank over 360 changes per speed. At 0.01× only the seven 2 kHz runs clipped signal history. At 1× and 2× all runs clipped all three histories, keeping 2,048 signal states, 437–493 ADC readings and 3,236–3,681 serial bytes. No clipped history was mistaken for a complete capture.

| Target | Active worker peak | Post-reset worker peak | Post-reset page median, rounds 1–3 → 13–15 |
|---|---:|---:|---:|
| 0.01× | 5,873,828 B | 978,688 B | 12,289,168 → 13,939,644 B |
| 1× | 15,803,308 B | 1,012,304 B | 12,207,764 → 13,946,076 B |
| 2× | 15,604,152 B | 1,015,020 B | 12,221,556 → 13,952,444 B |

These are post-GC V8 samples. Page heap rose during the sessions; the last three reset samples at each speed varied by under 85 kB. Reset left 1,608–1,615 DOM nodes and 266–267 listeners. Each active bench had one tracked WebGL context with 253 buffers, 9 textures, 4 framebuffers, 8 programs and 190 vertex arrays. The switch to Schematic before each reset left no live tracked context. This measures the tested desktop over 30 minutes; results on classroom machines and longer sessions remain open.

## Cycle 48 · C3 serial bytes

**Independent reference.** Compiled [PrintC3](../fixtures/firmware/PrintC3/PrintC3.ino) with Arduino CLI 1.6.0 and Arduino-ESP32 3.3.7, default C3 settings. Booted the 4 MiB merged image under the unmodified Espressif QEMU from Cycle 1, isolated snapshot, no network, `-icount 3`. [Raw output](c3-print.json) includes both marker lines, the source and flash fingerprints, CR, LF, embedded zero and invalid UTF-8. The [capture tool](../tools/c3_print.py) checks the console as bytes before any decoding or line-ending conversion. Compare the `hex` field across rebuilds; build metadata can affect image hashes. This comparison covers byte values and order, not UART waveforms, baud accuracy or buffering.

```sh
arduino-cli compile --fqbn esp32:esp32:esp32c3 --output-dir build/print-c3 fixtures/firmware/PrintC3
QEMU_C3=/path/to/qemu-system-riscv32 python3 tools/c3_print.py
```

**Teaching run.** The [interpreter checks](../tests/c3Print.test.ts) matched all 65 bytes from 18 calls. Raw writes covered every byte from 0 to 255. A split run with a live dial change, clipped serial history and IO4 PWM matched the replay trace and CSV. Older sketches without `begin` kept their original escaping, waits and replay requirements. The [UTF-8 inspector](../packages/instruments/serial.ts) resolved all 1,112,064 Unicode scalar values from their final encoded byte. [Line checks](../tests/printLines.test.ts) distinguish a raw `ff` from a valid replacement character `ef bf bd`, even though both display as `�`.

**[Lab 32](https://dmoliveira.github.io/CircuitBench/?lab=32) · one step from reset.** Each row compares the two last complete lines of the indicated sketch. Calls count distinct contributing teaching ticks. Δ is the last byte's tick minus the first byte's tick. [Illustrated practical](../docs/teaching.md#esp32-c3-serial-practical).

| Sketch | Earlier → latest, bytes | Calls | Δ ticks | Comparison |
|---|---|---|---|---|
| Split message | 8 → 8 | 3 → 1 | 9600 → 0 | Identical, including CRLF |
| Line endings | 4 → 5 | 2 → 1 | 4800 → 0 | Same message, LF → CRLF |
| Text vs byte | 4 → 3 | 1 → 2 | 0 → 1600 | Decimal digits → ASCII A |

**Browser proof.** [Production Chromium checks](../e2e/c3-print.pw.ts) cover keyboard navigation, reset, expired selections, lesson discovery, local results and offline phone replay. An initial search for `C3 UTF-8` included Uno because `c3` occurred in its hex explanation. Lab 13 now uses the `0xc3` notation. Short-screen replay had a selected but hidden terminal; a running serial-only lesson now reveals it. All 72 guide and Timing checks passed across 18 viewport sizes, both contrast settings and both renderers.

After installing the offline copy, each renderer decoded all 27 illustrations and checked the three examples, the compiled fixture source and a malformed-versus-valid UTF-8 pair. The two runs matched on ten logged lines and all 28 downloads (46,852 bytes each run). Each of five replays reproduced its CSV and JSON exactly. A `Print-2` import was rejected and the active trace stayed identical. Each downloaded result made zero external requests and fit on one A4 and one Letter page. The starter `.cbench` SHA-256 was `52c9ff24186796029fbafcdefdfee3848db40f0a961c1406443100b53f38c892`.

**Workbook.** Validated 99 cells. Ran all 33 Python cells together both without downloads and with 60 traces, including exact statement boundaries, partial lines, raw bytes and overwritten buffers. The last complete lines matched on absolute byte ranges, hex, code point counts, line endings, calls and endpoint ticks. The [standalone cell](../docs/CircuitBench.ipynb) read 11 browser exports and rejected 56 inconsistent captures and five malformed or wrong files. Workbook SHA-256 `ac003c28524a69f169d716b4a4c5ae256b9c49e07838d5bcbcfe0467b143d0e7`.

**Compatibility.** All 62 earlier projects opened and re-exported; their 47 distinct runs, 272 input events and 3,315,100 trace bytes matched the baseline. All 31 earlier offline starter traces matched (`620,847` bytes). The new starter adds 2,342 bytes. On the test build the interrupted upgrade from `61aff11` fetched 69/165 files (382,312 of 3,648,591 gzip bytes). Cold lightweight startup on Labs 01 and 29 retained the same requests at 226,500 and 236,164 gzip bytes (+2,654 and +2,655).

**Release checks.** 225 unit tests and all 160 non-native browser scenarios passed (8.0 minutes for the latter). The workbook also matched all 11 WebGL exports. The local Docker server did not answer the bounded version check, so the combined native-service scenario remains unverified.

**Publication.** [Pages run 49962093282](https://github.com/dmoliveira/CircuitBench/actions/runs/49962093282) published `f67cfb26fcca9e05f49b5ba973d8cbaa3cca3e78` on 2026-12-17. All 18 directly compared files and all 165 offline digests (5,513,469 raw bytes) matched the local release. SHA-256: bench `636cfd724111449e5902fea4c23e95fd849f02b2022210c1023ac3c18e57881d`, service worker `1548c0594cfef6d259e7c3ea3d3f5e17a0666fb5773960e4f284beee4faf4df3`, simulation worker `9f0b5f4882000558e52d8e116ade92e3b3afec7371e115a6f5db3c221b5534f4`.

The final build reproduced all 32 starter traces. The hosted offline copy passed all 72 layout checks and reproduced the five replay pairs, ten logged lines and 27 illustration hashes in each renderer. Both hosted runs matched each other on all 28 downloads, including the version-stamped result. The other 27 files also matched the earlier test build byte for byte. A4 and Letter each used one page, both incompatible imports preserved the current trace, and the workbook read all 11 downloaded captures.

## Cycle 49 · C3 wire-level SPI

**[SPI-1](../docs/models.md#esp32-c3-teaching-spi).** On [this 3.3 V circuit](../fixtures/circuits/shift-c3.json), the C3 teaching model sends three bytes through the electrical solver. The CB8 sees only its pins. A passive decoder and [unmodified libsigrokdecode 0.5.3](#cycle-16--wire-level-spi) independently interpreted the same four wires. [Captures and results](c3-spi.jsonl) store `[tick, IO4 SCK, IO5 MISO, IO6 MOSI, IO7 CS]` after all four channels become definite. Reproduce with the Cycle 16 checkout:

```sh
SIGROKDECODE=build/libsigrokdecode node_modules/.bin/tsx tools/c3-spi.ts
```

* The 24 captures cover 50, 100 and 200 kHz, modes 0–3 and both bit orders. All 1,152 SCK transitions matched the teaching schedule. Both decoders agreed on all 48 select edges, 576 sample ticks and 72 MOSI/MISO pairs. Reversing only the decoder changed A6/3D/00 to 65/BC/00. Choosing the opposite phase made all 72 MISO bytes uncertain.
* The 100 kHz starter selected at tick 800 and released at 9600. The sketch wrote `96 A6 3D` in hex at ticks 2240, 5120 and 8000. With the clock lead W1 open, U1 shifted zero bits and the pull-up gave `FF FF FF`. With W4 open U1 still shifted 24 bits; probing e18 recovered the reply. IO5 floated, the decoder reported three unknown bytes and the sketch received three held zeros. [Regression cases](../tests/c3Spi.test.ts) include every byte value, same-tick inputs, split advances and incompatible replay locks.
* An independent GPIO sketch drove the same 104 circuit configurations (four modes × two orders × intact or one of 12 wires removed). All 104 passive decodes matched. One **invalid** configuration differed in the final internal register: mode 1 MSB with W10 open latches mode 0 at the chip. The GPIO sketch changes MOSI after the leading edge and leaves `80`; SPI-1 changes it on that edge and leaves `00`. Both traces flag ambiguous MISO. Neither register value is a reliable prediction for a mismatched physical device.
* The unmodified starter source (SHA-256 `c386b8d5fcd3bad25c20ef099f1bc61dfedd333bd6cdb4e6e1711077b4eb724b`) also compiled with Arduino CLI 1.6.0, Arduino-ESP32 3.3.7, `esp32:esp32:esp32c3`, using 301,564 bytes of program storage. This verifies the example's syntax. The comparison covers solved teaching wires, not a native SPI controller, QEMU bus, commercial part or hardware timing.

### Lab 33 · One selection, two orders

[Practical](../docs/teaching.md#esp32-c3-spi-practical) · [Diagram](../docs/images/c3-spi.svg) · [Browser scenarios](../e2e/c3-spi.pw.ts) · [Workbook](../docs/CircuitBench.ipynb)

| Trial | Controller | Passive IO5 decode · sketch order | IO5 · reversed | Serial hex |
|---|---|---|---|---|
| Open DS1.1 and DS1.2 | 100 kHz, mode 0 MSB | `96 A6 3D` | `69 65 BC` | `96 a6 3d` |
| LSB example | 100 kHz, mode 0 LSB | `69 A6 3D` | `96 65 BC` | `69 a6 3d` |
| Mode 3 example, close both at tick 16000 | 200 kHz, mode 3 MSB | `96 A6 3D` | `69 65 BC` | `ff ff ff` before the change, `96 a6 3d` after |
| W4 removed before reset | 100 kHz, mode 0 MSB | `?? ?? ??` | No pair | `00 00 00` · held |
| W1 removed before reset | 100 kHz, mode 0 MSB | `FF FF FF` | No pair | `ff ff ff` · pulled high |

In the mode 3 trial the wrong chip straps first produced a high return. The next selection spanned ticks 168160–175040. Both interpretations of that exchange used the same 24 sample ticks; the first byte's eight rising samples were 80 ticks apart. In a separate run W4 was disconnected *after* a valid exchange. The sketch then held ones (`ff ff ff`, final `heldMask = 255`) while the decoder still saw unknown data. The guide checks both the actual pin history and U1's response before offering a paired capture.

**Local verification.** On a 390 × 844 touch profile all 32 prior offline starter traces matched `f67cfb2` (623,189 bytes). The 33rd added 85,083 bytes, SHA-256 `cacb5b069ee8e14e5b3ce2b5a8e7bacf39b755f239106a6d78463fd01f350725`. Cold lightweight JS and firmware in Labs 01 and 29 used 231,648 and 241,306 gzip bytes (+5,143 and +5,140), with the same request sets after removing content hashes. All 62 older projects opened and re-exported; 47 distinct runs matched on 272 inputs and 3,315,100 trace bytes.

Eight of 36 initial SVG layout trials clipped part of the guide when the decoder was expanded. Giving the guide its own column fixed all eight. Both renderers passed all **72** offline combinations of 18 sizes (320 × 568 to 1440 × 900) and two contrast settings. The smallest clearance below the last guide item was 4.42 CSS pixels. Both runs matched across 28 decoded images, six logged readings and 33 downloads (1,297,768 bytes per run), including the first `.cbench` SHA-256 `1c1fe3685b94df8b63e63734865d19f4eb871aead81669eacf22e465feca8cba`. All five recordings replayed byte-identical JSON and SPI CSV (144 sample rows). Each offline HTML result made zero requests and fit one A4 and one Letter page. An `SPI-2` import was refused without changing the active trace. No page errors.

**Independent workbook check.** Validated 102 cells and ran all 34 Python cells without downloads and with 60 previous print traces plus 144 SPI traces. The latter comprise the 24 sigrok cases, 96 single-jumper opens and eight each with opposite phase, clipped history and mid-transfer rewiring followed by repair. Both bit orders, sample ticks, select/release and e18 data matched. The cell read 11 browser captures and rejected 190 altered captures and six malformed or wrong files. Workbook SHA-256 `6d4be12f68d686b03c162ffe788bb977cbf8aa6ce5497c00a251f0cc4f094eca`.

**Release checks.** The production build and 252 unit tests passed. An interrupted update from `f67cfb2` recovered with 70/169 requests (370,905 of 3,665,057 gzip bytes on the initial Lab 33 build). The local full browser run passed 162/164 non-native scenarios; two RGB checks exceeded their five-second assertions. In a separate Lab 19 startup measurement the RGB guide appeared after 322 ms with lightweight graphics and 5,300 ms with software WebGL on the busy test host. The local Docker server did not respond to the eight-second version check; the native-service scenario was excluded.

## Native C3 investigation

The pinned upstream C3 model sets the strap but does not supply the generic GPIO block's offsets or map its IOMUX window. [The experimental patch](../packages/board-c3/qemu-7411393.patch) maps those registers and exposes an open-or-low input mask and read-only GPIO observations via private QMP stdio. See [native instructions](../apps/companion/README.md). No UART byte controls the GPIO result.

`PadC3.ino.merged.bin` SHA-256 `e5585ecde55e3d7abd06d90804318f7baf468b0e2ede2f378f05aaf392c1ef9c`. ROM SHA-256 `0de1e65020e803bea0d7443dca149d61895e01fca3bb9c82d073234eebd73f99`. Arduino-ESP32 3.3.7. [Pad samples](c3-pads.jsonl) show IO5 1→0→1→0→1 and enabled IO4 0→1→0→1→0, independently of the [console log](c3-pad-uart.log). The observed 840 ns from a changed input register read to the output update is a virtual `icount` difference only. It omits the wait to poll. The board, direct-register variants, interrupt paths and actual timing still need independent reference traces; E02 remains inconclusive for hardware compatibility.
