# Models and boundaries · edition 01

## Board and contacts

* [Uno R3 hardware](https://docs.arduino.cc/hardware/uno-rev3/) · [A000066 CAD](https://github.com/arduino/docs-content/blob/main/content/hardware/uno/boards/uno-rev3/downloads/A000066-cad-files.zip), retrieved 2026-12-15, SHA-256 `532b306cb153846eafc0ca9fe991d7a4dfa0c52dcefafa2efeaebf4b845ec820`. `UNO-TH_Rev3e.brd` layer 20, holes, IOH/IOL, POWER and AD elements and package pads. Local top-left is (0,0); +x right, +y down, +z above the mat. Millimetres become metres at the scene root. Original simplified component meshes and silkscreen. Main headers are interactive; USB, ICSP, reset, AREF and regulator circuitry are schematic context only. The ON and L indicators are non-loading observations.
* [Arduino AVR variant 1.8.7](https://github.com/arduino/ArduinoCore-avr/blob/1.8.7/variants/standard/pins_arduino.h) · D0–7 = PD0–7, D8–13 = PB0–5, A0–5 = PC0–5. SDA/SCL alias A4/A5. 32 KiB flash with 512 B reserved, 2 KiB SRAM. External pin samples go to port inputs. AVR8js output reads follow its port latch; an electrically contested output is labelled X separately.
* [C3 DevKitM-1 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/esp32-c3-devkitm-1/user_guide.html) · v1 header block J1/J3, retrieved 2026-12-15. Header order from the tables, approximate carrier dimensions. TX/RX are console labels. GPIO2/8/9 are strap pins, 8 shares an addressable pixel, 18/19 share USB, 4/5 share JTAG. The hosted teaching API assumes ordinary GPIO and no debugger. No pixel, boot strap, radio or peripheral emulation in the interpreter.
* CB-400 teaching board: 2.54 mm pitch, separate a–e and f–j strips, 25 sockets per bus with each sixth position omitted and a split after column 15. Only explicit jumpers join metal. A jumper or component leg occupies exactly one socket. Contact groups [0,1] and [2,3] are internally joined on the four-leg tactile switch.

## Electrical assumptions

Regulated 5 V and 3.3 V rails use fixed node potentials. The solver eliminates fixed nodes before partial-pivot elimination; no floating arbitrary ideal voltage sources. A net without a reference reads `Z`. Driven pads have 25 Ω series resistance. A 30 kΩ pull-up and 0.1 Ω closed contact are teaching values. Above 20 mA per branch the model reports extrapolation. No damage, aggregate power budget, leakage, sag or thermal shutdown. Opposing strong drivers give `X`; uncertain input samples retain the previous definite bit, initially zero. Receiver bands are nominal 0.3/0.6 × VCC (Uno) or 0.25/0.75 (C3), not calibrated pin limits.

Generic red LED: `I = max(0, (Va − Vk − 2 V)/10 Ω)`; RGB green/blue use 2.9/3.1 V. Colour selection on the red model is cosmetic; set its forward knee separately. Ordinary diode: 0.7 V knee, 2 Ω slope. The conducting set is iterated at most 32 times. No reverse breakdown. Relative brightness uses the square root of mean positive current divided by 3 mA, clipped to one. The scope reports electrical values, not perceived brightness.

Capacitors use `g = C/Δt`, `i = g(Va − Vb − Vprevious)`. Initial voltage is zero. Nominal step 10 µs on an absolute grid. The CPU samples at the first instruction boundary at or after a deadline. There is no sub-instruction threshold interpolation. Edits pause the CPU and clear capacitor history. A failed solve stops the run. The KCL residual threshold is 10⁻⁷ A. The multimeter does not load the circuit.

Track segments have a 1 Ω minimum. LDR resistance = R₁₀ × (lux/10)⁻⁰·⁷. NTC resistance = R₂₅ × exp(3950 × (1/T − 1/298.15)), T in kelvin. Both are instantaneous teaching responses. ADC uses AVR8js channel voltages; no acquisition loading, offset or calibration.

## Time and evidence

One 16 MHz tick = 62,500 ps. Integer cycles, decimal picosecond export, bounded event rings and step interpolation. UART entries are transmit callbacks, not physical waveform timestamps. C3 teaching steps take 10 µs of virtual time and serial text adds a synthetic delay. Time spent by the host never advances the CPU implicitly. The scope draws an event history against ground. Only recorded transitions can be inspected. Consult the [acceptance matrix](../capabilities.json) before interpreting a result.
