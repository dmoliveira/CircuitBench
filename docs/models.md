# Models and boundaries · edition 01

## Board and contacts

* [Uno R3 hardware](https://docs.arduino.cc/hardware/uno-rev3/) · [A000066 CAD](https://github.com/arduino/docs-content/blob/main/content/hardware/uno/boards/uno-rev3/downloads/A000066-cad-files.zip), retrieved 2026-12-15, SHA-256 `532b306cb153846eafc0ca9fe991d7a4dfa0c52dcefafa2efeaebf4b845ec820`. `UNO-TH_Rev3e.brd` layer 20, holes, IOH/IOL, POWER and AD elements and package pads. Local top-left is (0,0); +x right, +y down, +z above the mat. Millimetres become metres at the scene root. Original simplified component meshes and silkscreen. Main headers are interactive; USB, ICSP, reset, AREF and regulator circuitry are schematic context only. The ON and L indicators are non-loading observations.
* [Arduino AVR variant 1.8.7](https://github.com/arduino/ArduinoCore-avr/blob/1.8.7/variants/standard/pins_arduino.h) · D0–7 = PD0–7, D8–13 = PB0–5, A0–5 = PC0–5. SDA/SCL alias A4/A5. 32 KiB flash with 512 B reserved, 2 KiB SRAM. External pin samples go to port inputs. AVR8js output reads follow its port latch; an electrically contested output is labelled X separately.
* [C3 DevKitM-1 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/esp32-c3-devkitm-1/user_guide.html) · v1 header block J1/J3, retrieved 2026-12-15. Header order from the tables, approximate carrier dimensions. TX/RX are console labels. GPIO2/8/9 are strap pins, 8 shares an addressable pixel, 18/19 share USB, 4/5 share JTAG. The hosted teaching API assumes ordinary GPIO and no debugger. It models one ideal analogue input. No pixel, boot strap, radio or peripheral register emulation in the interpreter.
* CB-400 teaching board: 2.54 mm pitch, separate a–e and f–j strips, 25 sockets per bus with each sixth position omitted and a split after column 15. Only explicit jumpers join metal. A jumper or component leg occupies exactly one socket. Contact groups [0,1] and [2,3] are internally joined on the four-leg tactile switch.
* A two-pole DIP uses two **independent** switches: bit 0 joins 1A–1B, bit 1 joins 2A–2B. A toggle has a single pair. Both latch, with an open circuit when off and the configured resistance when closed. The pushbutton and rotary encoder have separate bounce settings. A trace records the second DIP branch as `DS1B` and green and blue currents as `RGB1G` and `RGB1B`. The bare component ID denotes the first branch.

## Electrical assumptions

Regulated 5 V and 3.3 V rails use fixed node potentials. The solver eliminates fixed nodes before partial-pivot elimination; no floating arbitrary ideal voltage sources. A net without a reference reads `Z`. Driven pads have 25 Ω series resistance. A 30 kΩ pull-up and 0.1 Ω closed contact are teaching values. Above 20 mA per branch the model reports extrapolation. No damage, aggregate power budget, leakage, sag or thermal shutdown. Opposing strong drivers give `X`; uncertain input samples retain the previous definite bit, initially zero. Receiver bands are nominal 0.3/0.6 × VCC (Uno) or 0.25/0.75 (C3), not calibrated pin limits.

Generic red LED: `I = max(0, (Va − Vk − 2 V)/10 Ω)`; RGB green/blue use 2.9/3.1 V. Colour selection on the red model is cosmetic; set its forward knee separately. Ordinary diode: 0.7 V knee, 2 Ω slope. The conducting set is iterated at most 32 times. No reverse breakdown. Relative brightness uses the square root of mean positive current divided by 3 mA, clipped to one. When paused, each RGB and seven-segment die uses the current at the stop tick, so a preceding colour or digit cannot bleed into the frozen reading. The scope reports electrical values, not perceived brightness.

Capacitors use `g = C/Δt`, `i = g(Va − Vb − Vprevious)`. Initial voltage is zero. Nominal step 10 µs on an absolute grid. The CPU samples at the first instruction boundary at or after a deadline. There is no sub-instruction threshold interpolation. Edits pause the CPU and clear capacitor history. A failed solve stops the run. The KCL residual threshold is 10⁻⁷ A. The multimeter does not load the circuit.

**[Lab 12 · RC charging](teaching.md#rc-charging-practical).** For a single resistor feeding a discharged capacitor from 5 V, a backward-Euler step of length `h` divides the voltage left to charge by `1 + h/RC`. After `n` such steps the voltage is `5 × (1 − (1 + h/RC)⁻ⁿ)`. A shorter final interval uses its own factor. This is the prediction in **Why the difference?**. The measured column reads actual trace rows at the first scheduled solve on or after τ. The comparison uses elapsed time since the latest electrical edit, including any fractional difference from τ. The crossing needs two observations straddling `5 × (1 − exp(−1))`. The 1 ps initial solve can give nanovolts at tick zero; it does not commit a capacitor step.

The guide requires the supplied `ReadA0` binary and the unloaded R1 → A0 → C1 path. Scheduled solves are 160 Uno ticks apart. Other circuits may also need intermediate solves at changes in their inputs or drivers. The RC guide limits individual advances to 20 ms and offers the 5τ jump only when it can retain the first checkpoint. An armed trigger can stop a step early.

Track segments have a 1 Ω minimum. LDR resistance = R₁₀ × (lux/10)⁻⁰·⁷. NTC resistance = R₂₅ × exp(3950 × (1/T − 1/298.15)), T in kelvin. Both are instantaneous teaching responses.

## Diagnostic evidence

Choose **See evidence** on a guide or inspector warning. **Diagnostics** groups current and uncertain-level readings with a driver conflict on the same conductor. It can group several open LED returns on one shared net. A shared metal strip and a connection through jumpers are distinct wiring observations.

* **Live measurement.** The tick above the readings is the current frame. A socket button measures against GND. **Probe A − B** places the red tip on A and the black tip on B. With net highlights on, contacts on the same conductor share a colour. Amber means both probes are on one conductor. A branch button selects its signed current. These probes do not edit the circuit. Unpowered voltage probes switch to the passive resistance model.
* **Recorded changes.** On a circuit with one button or toggle and one single LED, the table shows up to six changes in contact current, the board's default input and output levels (D2/D8 or IO5/IO4) and lamp current. Rows use the final state at each tick and stop at the last electrical edit. The pair button requires an observed falling input while the output stays low, followed by a rising output while the input stays low. A missing predecessor, X or Z in the interval prevents that pairing. Marking the pair needs a paused trace and both events in the Logic window. Timing alone cannot prove which instruction read a pin.
* **Historical samples.** A floating ADC warning identifies the acquisition tick. The current voltage may have changed; **Inspect sample** returns to the held conversion. An I²C missing ACK refers to the latest completed, decodable transfer on the selected wires, before any subsequent rewiring. **Inspect clock 9** selects the sampled SDA bit. The normal controller NACK at the end of a read is excluded. A high bit alone cannot distinguish a wrong address, a missing device and a power fault.

The [Lab 04 cases](../packages/lessons/classroom.ts) run compiled `ButtonLamp.hex` with one press at tick 1,600,000 from reset. The controller remains paused with SW1 closed at tick 1,920,001. Before the learner chooses, the [diagnosis check](../packages/lessons/lamp.ts) uses measured lead voltages, currents through R1 and LED1, and the compiled nets. It applies only to the supplied paused setups. A wiring edit ends the challenge and shows live warnings. The learner's answer belongs in worksheet notes, independent of the editable `.cbench` circuit and input replay.

## Button and LED check

The [experiment worker](../packages/lessons/experiment.worker.ts) verifies the SHA-256 of the active Intel HEX text and runs two independent AVR8js cold boots on a copy of the circuit. The hash identifies the tested executable; an imported file has no verified connection to a particular source listing. The bench CPU, triggers, undo timeline, input recording and measurements are separate. An unavailable worker, unsupported component set or failed solver is not a failed wiring diagnosis.

* **Stimulus.** One Uno, one pushbutton initially open, one LED, resistors and jumpers. The [two clean patterns](../packages/lessons/checkLamp.ts) alternate press and release at 100/150 ms and 29/43/76/109 ms from reset. Each run allows 20 ms for setup and observes 12 ms after the final release. The live bounce setting is independent. See the [timer-only negative control](../tests/checkLamp.test.ts).
* **Response.** D2 starts high as an input and must change immediately with a conducting press or release. D8 starts driven low. Its next driven edge must follow within 32,000 ticks (2 ms). The checker examines intermediate recorded states for unexpected D2, D8 or LED changes. A clipped trace cannot pass. Two passing examples are evidence of behaviour under these stimuli, not proof that a sketch reads a particular register or works for every timing.
* **Path.** A press must produce more than 1 µA through the LED within the 20 mA teaching range (1 nA off tolerance; 1 µA upper numerical allowance). Search the actual jumper-connected nets from D8 to the anode and cathode to GND along resistors carrying current in the relevant direction. At least one resistor must participate. With D8 temporarily high-impedance in a second DC solve, the LED must go dark. This catches an alternative supply. When parallel routes work, one is shown.
* **Check JSON.** `circuitbench.lamp-check/1` records the clock in Hz, HEX digest, number of passing patterns, part IDs and attempts. `scheduleMs` gives requested times, `changes` the tested prefix, `applied` and `response` absolute CPU ticks. `amps` is signed LED current at the observation; `disconnectedAmps` is present when the second solve ran. A missing `response` means there was no qualifying edge. An `issue` stops that pattern. The export contains no source, firmware, worksheet or history.

## Contact bounce and debounce

The [five schedules](../packages/lessons/classroom.ts) start at application reset. Each noisy press or release has its first contact change followed by six reversals at **450, 960, 1830, 3400, 4720 and 6360 µs**. The final position is the requested one. The live button uses the [same offsets](../packages/topology/button.ts); a new action cancels its pending reversals. A replay supplies every change explicitly, so the live checkbox cannot add a second burst. The worker applies deadlines at the next available instruction boundary and records the actual ticks.

The [Debounce instrument](../packages/instruments/debounce.ts) reads the settled D2 and D8 levels at each 16 MHz tick that has an observation. Initial levels are baselines. An edge needs consecutive, definite and different levels. A wiring edit starts a new record. An unknown input breaks the interval; an unknown output prevents pairing. The first two lanes are measured. A D8 edge gets a delay only if it is the sole output edge in the D2 interval, strictly later than the input, and in the expected direction (D2 low → D8 high or vice versa). Coincident, opposite and multiple edges are counted but have no delay. This is a timing association; a different sketch could drive D8 for another reason.

**Ideal** models an active-low switch with a continuous stability requirement. Initialise the output to the inverse of the first known input after a reset or gap. After a D2 edge, change the output at `edge_tick + hold_ticks` if the input lasted at least `hold_ticks` and the output needs to switch. Exact equality qualifies. A shorter completed interval is too short; a still-open one may be waiting. These predictions use measured D2, never requested times, and affect neither the electrical solver nor firmware. The [Debounce sketch](../fixtures/firmware/Debounce/Debounce.ino) instead polls D2 and compares two integer `millis()` readings. See the [phase experiment](../evidence/README.md#cycle-23--contact-timing).

### Comparing the two sketches

**Compare** uses [two cold boots](../packages/lessons/compareContacts.ts) of the supplied Uno programs on copies of the current D2 button and D8 resistor–LED paths. Equivalent sockets, renamed components and changed loads are supported. The button starts released. Each boot gets the [same requested schedule](../packages/lessons/contacts.ts), including every reversal. The instrument requires one D2 change per request, within four ticks, and an uninterrupted record with unambiguous D8 intervals. The last interval ends at the actual stop tick, so its duration is a lower bound. A missing D8 edge has neither a delay nor an edge-current sample. A falling edge can have a measured current of zero.

Match by **request number**. Different programs can finish the current instruction on different ticks. Use each program's own `d8_tick − d2_tick` before subtracting the two delays. The time axis stays fixed during an ideal-hold sweep. This comparison explores all five patterns; **Check** below assesses the application loaded on the bench.

### Debounce check

In labs 08 and 09, **Check** uses the [same isolated worker and path checks](#button-and-led-check) with four independent starts on the current wiring. The [schedules](../packages/lessons/contacts.ts) are shared with the notebook. Each contact, including each reversal, must be visible on D2. A change in D8 or lamp current during chatter fails the pattern. Cases 01, 02 and 04 require exactly one correctly directed driven D8 edge per sustained change. Case 03 requires continuous low output and a dark LED. Darkness alone cannot pass the exercise. Each complete run continues through 100 ms after the final release request. Case 05 is exploratory.

The exercise targets **20 ms**, accepting **18.4–21 ms inclusive** from the last *applied* contact change. This is a teaching tolerance. The 16 MHz Uno's Timer0 overflows every `256 × 64 / 16 MHz = 1.024 ms`. Arduino accumulates the fractional remainder and occasionally advances `millis()` twice at one overflow. A 20-count wait can span 19 or 20 updates, with the first nearly immediate: roughly 18.432 to 20.480 ms before polling and write overhead. The check measures observable behaviour; it does not infer which timekeeping API the sketch used.

`circuitbench.debounce-check/1` adds `delayWindow` in ms. Each attempt includes a `goal` of `follow` or `reject` and the tested `contacts` prefix with requested and applied ticks and sensed D2 level. `changes` groups these into actions: `applied` is the first contact, `settled` is the final one if reached, and `response` is the measured driven edge, including an early response flagged by `issue`. `unexpected` records a spurious output sample outside a response window. A run reaching its final observation has `end` in ticks. See the [Python analysis](CircuitBench.ipynb) in lab 09.

## CB-Q24 rotary encoder

The [CB-Q24](../packages/topology/encoder.ts) is a three-terminal incremental teaching encoder, 5.08 mm between pins. A gold dot identifies the A end. In [lab 27](https://dmoliveira.github.io/CircuitBench/?lab=27), A at e8 connects to D2 via W1, COM at e10 to GND via W3, B at e12 to D3 via W2. Two independent contacts each conduct through the selected resistance (default 0.1 Ω). Positive branch currents `ENC1` and `ENC1B` run from A and B towards COM. With both closed an unpowered meter sees 0.2 Ω between A and B. There is no internal power source or pull-up.

| Clockwise step | A contact | B contact | A:B with pull-ups and grounded COM |
| ---: | --- | --- | --- |
| 0 | Open | Open | `11` |
| 1 | Closed | Open | `01` |
| 2 | Closed | Closed | `00` |
| 3 | Open | Closed | `10` |
| 4 | Open | Open | `11` |

**Motion.** One click is 15°, one phase is 3.75°. The effective brush index wraps at 96. A powered turn queues relative steps, one every 4 ms, starting 4 ms after the command or previous queued step. The queue holds at most one revolution per device. Optional chatter returns to the previous position at +80 and +380 µs, and to the new one at +240 and +600 µs. All transitions apply at instruction boundaries. The pointer indicates the effective contact position. This deterministic schedule is for studying bounce, not a fit to a commercial encoder's speed, force, wear or noise.

**Paused operation.** A turn advances to 4 ms after its last nominal step, unless an armed trigger stops it earlier. The final light exposure covers the last millisecond so the previous LED state does not persist after a long turn. A live electrical edit cancels pending motion. With power off the controls set the starting angle without advancing time. Replay stores each applied position, including chatter, rather than replaying pointer gestures.

**Sketch versus instrument.** [CountTurns](../fixtures/firmware/CountTurns/CountTurns.ino) enables the two input pull-ups and polls both PD2 and PD3 in one read of `PIND`. It uses `micros()` to wait for 1 ms of apparent stability. It accumulates signed quarter-steps, prints on ±4, and drives D8 high for odd counts. A simultaneous two-bit jump clears the partial count and prints `SKIP`. The sketch cannot observe an excursion between polls. Its count starts at zero regardless of the initial shaft angle.

The [passive decoder](../packages/instruments/quadrature.ts) uses the last two probe levels per recorded tick. It displays signed quarter-steps over the retained trace. `X` or `Z` breaks the sequence; the next definite pair establishes a new baseline. Opposite states have no direction and add zero. **1 ms stable** filters the pair using exactly 16,000 ticks, independent of polling. Each marker stays at the start of its qualifying interval. A signed sum divided by four is observed motion in clicks, not the firmware counter or absolute angle. [Independent comparisons](../evidence/#cycle-20--rotary-encoder)

## BusyTurns

[Lab 28](https://dmoliveira.github.io/CircuitBench/?lab=28) uses the same CB-Q24 contact model as lab 27. [BusyTurns](../fixtures/firmware/BusyTurns/BusyTurns.ino) compares two **raw** signed counters on one 16 MHz Uno. Each reads both bits from `PIND` in one operation. One runs in `loop()`, the other on either external interrupt in `CHANGE` mode. A half-cycle jump increments a skip counter without changing position. The sketch briefly masks interrupts for the foreground read, port update and snapshot of multi-byte counters. It prints only from the main loop. The ISR can change the lamp before a line appears.

| Pin | Role |
| --- | --- |
| D2 · INT0 / D3 · INT1 | A and B, internal pull-ups, common grounded |
| D4 / D5 | DS1.1 / DS1.2, closed = low. Open/open selects `delay(18)`, closed/open 1 ms, open/closed 8 ms, both closed 12 ms. Sampled once per loop. |
| D8 | Polled steps → R1 → red LED1, 2 V knee |
| D9 | Interrupt steps → W7 → W8 across the trench → R2 → green LED2, 2.9 V knee |
| D10 / D11 | Toggle on a changed pair as seen by the loop / interrupt handler, including an ambiguous change |
| D12 | Toggles on each foreground read, including unchanged pairs |

Each lamp indicates an odd number of complete clicks in the magnitude of the corresponding counter: `floor(abs(steps)/4) mod 2`. It cannot distinguish +4 from −4 or +12. The two 1 kΩ paths are independent; each returns to GND2. `P` and `I` in Serial are signed **quarter-steps**; optional `X p/i` is the cumulative number of ambiguous polls and interrupt observations. The selected delay excludes time spent reading, calculating and printing. A new switch setting does not cancel a delay in progress.

**What the instrument sees.** The [timing analysis](../packages/instruments/interrupts.ts) observes the five pins D2, D3, D10, D11 and D12. The denominator is the number of retained A:B changes, including chatter. Each change starts an interval ending at the next change, an unknown input or the recording end. For each method, one definite marker **after** that change and **before** the next qualifies. A marker at the recording end is included. Coincident edges, gaps and multiple markers produce no delay estimate. Missing markers by the stop tick do not rule out a later response.

These are temporal pairings, not proof that the CPU sampled a particular edge. A marker can describe a pair read just before another input changed. D12 is emitted shortly after the port read, not at the read instruction. The names and DIP interpretation apply to the supplied firmware; with an imported HEX check the pin assignments. Interrupt synchronisation, instruction timing and ISR overhead are not calibrated to a physical Uno. [Two-emulator timing records](../evidence/#cycle-21--polling-vs-interrupts)

## Greenhouse dashboard

[Lab 29](https://dmoliveira.github.io/CircuitBench/?lab=29) uses the [CB-7](#cb-7-display) common-cathode wiring below through W9. A5 now reads temperature. Each high-side sensor and its own 10 kΩ resistor form a divider from 5 V to a switch to ground.

| Input | Sensor resistance in Ω | Lower arm | Switch |
| --- | --- | --- | --- |
| A4 · light | `10000 × (lux / 10)^−0.7` | R9 | DS1.1 |
| A5 · heat | `10000 × exp(3950 × (1/(°C + 273.15) − 1/298.15))` | R10 | DS1.2 |

**Circuit.** The closed contact adds 0.1 Ω. With `L = 10000.1 Ω`, `V = 5L/(R + L)`. Opening a contact removes the ground return, leaving the input pulled to 5 V through the sensor. Removing the ADC jumper instead can leave the pin floating. See [ADC](#uno-adc) for the fallback code. The model has instantaneous sensors and ideal rails; no ageing, self-heating or calibration tolerance.

**Sketch.** [Greenhouse.ino](../fixtures/firmware/Greenhouse/Greenhouse.ino) uses `micros()` to request a scan every 20 ms. A4 is read before A5. Codes below 16 or at least 1008 show `E` and clear confirmation. Each valid pair updates the heat latch (set at 620, clear at 567, remember in between). The first valid pair shows `C`; further consecutive good pairs display a light band and the heat point. An error suppresses the point but retains the latch. The nine inclusive lower bounds for bands 1–9 are `250, 390, 512, 633, 773, 853, 911, 961, 984`. D8 toggles after the last segment write, before the UART report, even on scans with no change in digit.

**Observation.** The [scan decoder](../packages/instruments/greenhouse.ts) requires exactly two completed manual conversions, A4 then A5, between established D8 levels. It rejects overlapping acquisitions, ambiguous same-tick marker changes and pairs crossing a wiring edit. ADC event numbers are one-based; a selected scan stays tied to its D8 tick as samples expire. `GPIO` decodes observed high levels in the eight standard positions, with bit 0 = a and bit 7 = dp. `DIS1` decodes measured branch currents above 1 nA. Unknown pin levels or missing branches leave the corresponding CSV mask empty. The common-cathode interpretation and band labels assume the supplied wiring and firmware.

**Calibration.** Expand the instrument to invert the ADC bin. For code `k` the endpoint resistances are `L × (1024/k − 1)` and `L × (1024/(k+1) − 1)`. Invert the appropriate sensor curve at both endpoints. The lower light or temperature limit is inclusive; the upper one is exclusive before rounding. These are nominal ranges under the original divider assumptions. Near-rail codes, floating samples and non-5 V references have no reported range. The settings and 3D board show the present; choosing an earlier scan reads the capture without changing those controls.

### Sensor timing

**Timing** snapshots the wiring and current control settings when opened. The [experiment](../packages/lessons/sampling.ts) starts DS1 with both contacts closed and runs two supplied Uno builds in a disposable worker. The [second sketch](../fixtures/firmware/GreenhouseGap/GreenhouseGap.ino) adds just `delayMicroseconds(160)` between the two `analogRead` calls. Each executable is checked against its manifest hash. Both boot at zero and run to the first instruction boundary at or after 130 ms. Comparison requires six unambiguous A4 → A5 pairs with D8 edges. The dashboard still measures the current bench program separately.

The sliders request a start 0–500 µs after tick 1,280,000 and a width of 1–8,000 ticks at 16 MHz. Each boot applies the same deadlines on its own instruction boundaries. The plot previews requested times during computation, then draws each actual interval. At one boundary the ADC holds first and control changes follow in log order. A hold at tick `h` sees DS1 open exactly when `appliedOpen < h ≤ appliedClose`. Two changes on one tick can leave no intervening hold. This is a simulator ordering rule, not a guarantee about physical switch timing.

**Timing JSON** (`circuitbench.sampling/1`) stores both requests and both sets of applied changes, HEX digests, six paired scans per program and actual end ticks. Each `.cbench` carries one executable, source and the applied replay. **Replay copy** opens that build with scan 4 selected. A4 and A5 are measured ADC codes; `DIS1` shows current-derived glyphs at D8 for scans 4–6. Wiring changes can separate switch timing, voltage, GPIO and displayed glyph. [Timing worksheet and answer key](teaching.md#can-a-longer-delay-catch-a-shorter-outage)

## CB-7 display

The [CB-7](../packages/topology/digit.ts) is an original ten-pin teaching package, revision 1. Viewed from the front with the decimal point at lower right, pins 1–5 run left to right along the bottom. Pins 6–10 run right to left along the top. Pitch is 2.54 mm with 12.7 mm between rows. Pins 3 and 8 share one metal conductor even without power. The [3D lens](../packages/scene/digit.ts), SVG fallback and inspector use the same segment outlines.

| Bar | Position | Leg | Lab 26 socket | Uno via 1 kΩ |
| --- | --- | --- | --- | --- |
| a | Top | 7 | d17 | D3 · W1 · R1 |
| b | Upper right | 6 | d18 | D2 · W2 · R2 |
| c | Lower right | 4 | g17 | A2 · W3 · R3 |
| d | Bottom | 2 | g15 | A1 · W4 · R4 |
| e | Lower left | 1 | g14 | A0 · W5 · R5 |
| f | Upper left | 9 | d15 | D4 · W6 · R6 |
| g | Middle | 10 | d14 | D5 · W7 · R7 |
| dp | Point | 5 | g18 | A3 · W8 · R8 |
| COM | Joined | 3, 8 | g16, d16 | Direct W9 to GND (CC) or i2 at 5 V (CA); W10 to A5 senses polarity |

**Electrical model.** Eight independent [piecewise LED branches](../packages/electrical/index.ts), each with a 2 V default knee and 10 Ω slope. The common-cathode version conducts from each leg to COM. The common-anode version reverses all eight paths. Select the variant under **Common terminal**. Editing **Forward knee** changes all eight junctions. The model is instantaneous, with no storage, reverse breakdown or calibrated luminous output. The 20 mA per-branch teaching threshold is not a package rating. Total current, heat and reverse-voltage ratings of an actual part are unspecified.

**What is observed?** During a run the bench integrates positive current for relative light over a display frame. When paused, each CB-7 segment uses the current at the stop tick. Otherwise overlapping exposures of `C` and `3` could freeze as `8`. The [inspector](../apps/web/Display.tsx) identifies the *instantaneous* conducting pattern above 1 nA per die; `Partial` means no matching hex pattern, `Dark` means no conducting paths. `B` and `D` have the conventional lowercase shapes. `DIS1A` through `DIS1G` and `DIS1DP` are separate ampere channels. The total is their sum. Power off clears the light and opens all junctions for continuity tests. A floating lead has unknown voltage and zero current.

**[Lab 26](https://dmoliveira.github.io/CircuitBench/?lab=26).** RV1 spans 5 V to ground, with its wiper on A4. A0–A3 are ordinary digital outputs. The [sketch](../fixtures/firmware/HexDial/HexDial.ino) shifts the ten-bit code right by six, reads S1 on D6 with a pull-up and samples A5. It writes the eight pins sequentially, prints only on a change of mask or polarity and requests a 20 ms delay. During an update, short intermediate patterns are possible. Presets move the wiper, never the LEDs. [Fault and replay checks](../tests/display.test.ts) · [Reference](../evidence/#cycle-18--seven-segment-display)

## CB-T thermometer

The [CB-T](../packages/electrical/cbt.ts) is an original DIP-8 teaching part. Its protocol is defined here. [Lab 25](https://dmoliveira.github.io/CircuitBench/?lab=25) runs the compiled [ThermoBus sketch](../fixtures/firmware/ThermoBus/ThermoBus.ino). The Uno pulls a line low by enabling a low output and releases it by changing to input. R1 and R2 supply the highs. The sensor reads the solved bus, including any other loads on it.

| Pin | Socket | Electrical role |
| --- | --- | --- |
| 1 · /ADD | f16 | R3 pulls high (10 kΩ). Ground via S1 to add one to the base address. |
| 2, 7, 8 · NC | f17, e17, e16 | No internal connection. |
| 3 · VCC | f18 | Direct rail via W7. The Uno lab uses 5 V. |
| 4 · GND | f19 | Direct ground via W4. |
| 5 · SCL | e19 | Input, A5/SCL, R2 = 4.7 kΩ to 5 V. |
| 6 · SDA | e18 | Input and open-drain output, A4/SDA, R1 = 4.7 kΩ to 5 V. Sink through 25 Ω or release. |

**Address and timing.** Set the base in decimal, 8–118 (default 72, hex `48`). Each START, including a repeated START, samples the address strap. The receiver samples SDA on rising SCL. The target changes drive on falling SCL. A missing rail, floating strap or indeterminate bus releases SDA and aborts the exchange. Duplicate addresses on one pair of nets produce a diagnostic and a wired AND. A high level is never driven by the CB-T. Positive `U1` current means current entering its SDA pin.

| Register | Reset | Read | Write and effects |
| --- | --- | --- | --- |
| Pointer | `00` | Internal | First byte after write address selects `00` or `01`. Other values get NACK. Further data writes are ignored without ACK. STOP preserves the pointer. |
| `00` temperature | `80` (waiting) | Two’s complement °C, whole degrees from −30 to +110. | Read-only. Every 160,000 ticks (10 ms) sample ambient, before any live change on the same tick. |
| `01` ID | `CB` | Fixed byte | Read-only. Available before the first conversion. |

The output snapshots its register at the falling edge after the read-address ACK. A controller ACK requests another snapshot of the same register; NACK ends the read. Conversions follow simulated time, including across skipped display frames. Electrical edits restart the device and conversion interval. There is no thermal lag, self-heating, supply load, clock stretching, arbitration, calibrated bus timing or implicit line capacitance. The acceptance fixture covers one controller with ordinary GPIO and external pulls, not hardware TWI, `Wire` or a commercial sensor.

**Independent observation.** The [decoder](../packages/instruments/i2c.ts) sees only the chosen wire samples. A rise is provisional until the clock falls: an intervening SDA edge while SCL stays high denotes START or STOP instead. The decoder requires nine clocks per byte, a complete transaction and seven-bit addressing. After clipping it waits for a STOP to avoid accepting the tail of a repeated START as a new transaction. Ambiguous rises, partial bytes and `X`/`Z` invalidate the decode. The optional CB-T interpretation requires a matched write, pointer, repeated START, read and final NACK. It never uses the dial position. See [matched captures](../evidence/#cycle-17--wire-level-i2c).

## CB8 shift register

The [CB8](../packages/electrical/cb8.ts) is a CircuitBench teaching IC. In [lab 24](https://dmoliveira.github.io/CircuitBench/?lab=24) its gold dot sits at f16. Count along the lower row, then back along the upper row. The Uno uses software SPI, with ordinary GPIO for all four signals.

| Pin | Socket | Connection | Behaviour |
| --- | --- | --- | --- |
| 1 · /PHA | f16 | D2 and DS1.1 | Ground selects the trailing clock edge |
| 2 · /POL | f17 | D3 and DS1.2 | Ground selects idle high |
| 3 · VCC | f18 | 5V | Direct supply required |
| 4 · GND | f19 | GND2 | Direct ground required |
| 5 · SCK | e19 | D13 | Serial clock input |
| 6 · MISO | e18 | D12 | 25 Ω output when driving, otherwise released |
| 7 · MOSI | e17 | D11 | Data input, sampled at the selected edge |
| 8 · /CS | e16 | D10 | Falling edge starts a transfer; high releases MISO |

**Register contract.** The inspector sets the preload as a decimal byte (0–255, default 150 = `96` hex). Each valid selection latches the two straps and reloads that byte. CPHA 0 presents bit 7 immediately. CPHA 1 waits for the leading edge. Each sample shifts left one place and inserts MOSI at bit 0. The opposite edge presents the next bit 7. The final register and sample count remain inspectable after release. Editing the wiring resets the chip; a new transfer requires deselection first. There are no other registers or commands.

**Electrical model.** The chip reads solved logic levels. All chips evaluate a common state before new drives load the next solve at the same tick. Only the settled output reaches the Uno. A missing rail, floating select or clock, ambiguous mode on selection or missing MOSI at acquisition releases the output. Two opposite drives yield `X`. Positive `U1` current flows into MISO. The mechanical model assumes DIP-8 spacing. There is no propagation delay, specified setup/hold window, quiescent load or back-powering. Comparisons cover a GPIO controller, not the AVR hardware SPI unit or a commercial chip.

**Decoder.** The [passive decoder](../packages/instruments/spi.ts) uses four chosen receiver levels and the final state of each tick. It requires an observed assertion and release, matching idle polarity, and 16 clock edges per byte. A changed data bit on the sample tick becomes `X` because ordering cannot be established. Any `X` or `Z` makes that direction’s byte `??`. Clean-looking bytes alone cannot establish the correct phase. The selector supports active high and low; the CB8 itself uses active low. See the [independent comparison](../evidence/#cycle-16--wire-level-spi).

## ESP32-C3 teaching SPI

[SPI-1](../packages/board-c3/spi.ts) uses the C3 header pins **IO4 SCK**, **IO5 MISO**, **IO6 MOSI** and **IO7 /CS**. The [3.3 V starter](../fixtures/circuits/shift-c3.json) connects those to the same CB8 pins as on the Uno. R1 pulls MISO up through 10 kΩ on the **chip** side of W4. R2 and R3 pull up the mode straps. DS1.1 sets phase; DS1.2 sets polarity. The switch positions are sampled at selection. They do not program the controller or change the decoder.

* **Setup.** The optional first line `#include <SPI.h>` is accepted literally. No preprocessor or external library runs. Set `pinMode(7, OUTPUT); digitalWrite(7, HIGH);` then call `SPI.begin(4, 5, 6, 7);` once in `setup()`. Omit `pinMode` for IO4–IO6. LEDC needs the same IO4 and cannot run alongside SPI.
* **One selection.** Call `SPI.beginTransaction(SPISettings(100000, MSBFIRST, SPI_MODE0));`, drive IO7 LOW, exchange one or more bytes, drive IO7 HIGH and finish with `SPI.endTransaction();` in the same block. Choose 50000, 100000 or 200000 Hz, `MSBFIRST` or `LSBFIRST`, and `SPI_MODE0` through `SPI_MODE3`. Use `SPI.transfer(166);` or `SPI.transfer(0xA6);` with one unsigned byte. With `Serial.begin(115200);`, enclose a transfer in `Serial.write` to emit the raw reply or `Serial.print` / `Serial.println` for decimal output.
* **Timing.** SCK idles low in modes 0/1 and high in 2/3. Half periods are 160, 80 or 40 teaching ticks respectively for 50, 100 or 200 kHz. In modes 0/2 the controller puts the first bit on MOSI at the start and samples on each leading edge. In 1/3 it launches on leading edges and samples on trailing edges. Data changes on the opposite edge from sampling. The last trailing edge completes the byte. A bare transfer holds for another half period; a nested print emits on that last edge and waits 1,600 ticks per output byte instead. This clock is a teaching schedule, not native ESP32-C3 timing.
* **Uncertain bits.** A resolved MISO edge precedes external inputs at that same tick. For `Z` or `X` the sketch holds the last definite GPIO bit (initially 0). If data changes on a sample edge it reads the settled bit. Both cases generate a diagnostic. The independent decoder marks uncertain bytes `??` and rejects pulses split by a wiring edit. A high pull-up can produce `FF` even when U1 did not respond. Check its shifted bit count as well as the decoded data.
* **Export.** Recordings require `execution.spi: "SPI-1"`. Trace JSON includes the controller pins, settings, any active word and the last completed word of the current transaction. `heldMask` marks held bits; `changedMask` marks data changes at sample time. Use the solved `signals` or SPI CSV for wire measurements. See [the independent decoder comparison](../evidence/#cycle-49--c3-wire-level-spi).

## Uno ADC

* **Clock.** For manual single conversions on A0–A5, `request` is the ADCSRA write hook. `start` is the following prescaler edge measured from the enable write. The first sample-and-hold is due 13.5 ADC clocks later; subsequent samples take 1.5 clocks. Results are due after 25 and 13 clocks respectively, measured from `start`. `cycle` records the actual hold at an instruction boundary, `ready` the AVR8js completion callback. Disabling the converter cancels the pending sample. The bundled sketches use a fixed divide-by-128 clock (125 kHz). Auto-trigger, free-running, internal inputs, changes to the divider during conversion and external AREF wiring are outside this timing model.
* **Circuit.** A sample between capacitor steps uses a partial backward-Euler solve from the previous committed state. It appears in the trace but does not change the 10 µs integration grid. An external control moved while paused at that same tick follows the hold, including during replay. The scope shows the last state of a tick; the ADC record keeps its own voltage. The sampler has infinite input impedance; no acquisition loading, noise, offset, reference settling or calibration.
* **Code.** `clamp(floor(1024 × Vin / Vref), 0, 1023)`, with 5 V AVCC or the nominal reference selected by AVR8js. An indeterminate digital bit can still have a valid analogue voltage. A floating sample has **no voltage** (`null`); firmware needs a number, so it gets the last valid sampled code on that pin, initially zero. Diagnostics retains the warning until a valid conversion on that pin. See the [5,001-point comparison](../evidence/#cycle-12--uno-adc-transfer-curve).
* **Export.** `adc` holds up to 512 completed conversions, with times in CPU ticks and input and reference in volts. Eviction removes 128 at a time. `adcMeta.dropped` is independent of the electrical and serial rings. Top-level `gap` reports clipping in any ring. A conversion result need not be printed or read by the sketch.

## ESP32-C3 teaching ADC

* **Pin and range.** [GPIO0](https://docs.espressif.com/projects/esp-idf/en/stable/esp32c3/api-reference/peripherals/gpio.html) is labelled **IO0** on the board. The [Arduino-ESP32 ADC reference](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/adc.html) lists a 12-bit default and a 0–2500 mV C3 input range at `ADC_ATTEN_DB_11`. The [teaching model](../packages/board-c3/adc.ts) fixes these choices on `ADC1_CH0`. It accepts `analogRead(0);` and `Serial.println(analogRead(0));`. Other channels, calibration, `analogReadMilliVolts`, attenuation and resolution changes are outside the grammar.
* **Quantisation.** The ideal rule is `clamp(floor(4096 × Vin / 2.5 V), 0, 4095)`. One count is 610.35 µV. The top bin starts at **2.4993896484375 V**; the `saturated` flag means the input is strictly outside 0–2.5 V. A result of 4095 alone cannot tell whether the range was exceeded. The voltage shown next to the code comes from the electrical solver. This high-impedance model omits acquisition loading, noise, nonlinearity and device variation.
* **Time.** Version 2 samples the solved voltage at the end of the 160-tick read statement, before controls scheduled on that tick. The raw result and all bytes of an enclosing print share that tick. The Lab 30 starter first samples at teaching tick **320**. With a four-digit print, the next reading is at **170080**. The delay includes synthetic print time. There is no separate AVR-style prescaler, hold-to-ready interval or native throughput claim.
* **Missing values.** At 1.65 V the digital receiver lies between its 0.825 V and 2.475 V thresholds. Logic shows `X`, `digitalRead` retains its last definite bit, and the ADC returns 2703. A floating IO0 instead has `null` voltage. The sketch receives the last valid raw code, initially zero. Diagnostics and the guide distinguish this fallback from a measurement.
* **Export.** `adc` and `adcMeta` appear on a C3 trace after a read. The 512-entry ring evicts 128 samples at a time. ADC CSV uses `teaching_tick` and `raw_code`; both `input_V` and `saturated` are blank for fallback rows. The [two dial sweeps](../evidence/c3-adc.csv) compare voltage with ngspice, then check the ideal rule and printed code separately.

## ESP32-C3 teaching PWM

* **One timer.** The [Arduino-ESP32 LEDC API](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/ledc.html) uses pins for `ledcAttach` and `ledcWrite`. The [teaching subset](../packages/board-c3/ledc.ts) accepts `ledcAttach(4, 1000, 8);` once in `setup()`, then `ledcWrite(4, 128);` in either block. Use whole decimal literals, **GPIO4 / IO4**, **500, 1000 or 2000 Hz** and **4–10 bits**. Keep `pinMode` and `digitalWrite` off that pin. Other pins for LEDC, channel selection, frequency changes, tone and fade APIs are outside the subset.
* **Codes.** For *b* bits, codes 0 through 2ᵇ−2 request a high fraction `code / 2ᵇ`. The maximum code **2ᵇ−1** requests a continuous high, following [Arduino-ESP32 3.3.7 `ledcWrite`](https://github.com/espressif/arduino-esp32/blob/3.3.7/cores/esp32/esp32-hal-ledc.c#L329-L345). Thus 8-bit codes 0, 128, 254 and 255 give 0%, 50%, about 99.22% and 100%. There is no 255/256 setting. A steady level has no observable period.
* **Order.** Attachment drives low and sets the phase origin. The last write before a timer rollover takes effect at that rollover. A write on the boundary waits until the next one. A high interval starts at rollover and lasts the nearest whole teaching tick (ties round up). Periods are exact at 16,000 ticks/ms. The timer runs during `delay` and printing. Each edge drives the ordinary electrical solver before a coincident ADC sample, followed by same-tick external inputs. The [scheduler tests](../tests/c3Ledc.test.ts) cover all 6,096 settings, split advances, rewiring, sampling and trigger stops. The phase, write latency and rounding are teaching conventions, not measurements of silicon.
* **Export.** The base interpreter stays at version 2. Only applied sketches using this extension add `execution.ledc: "LEDC-1"` to the recording lock. In trace JSON, `ledc` describes the timer at the stop tick: model, pin, frequency, resolution, start tick, period, active duty code and high ticks. `activeSinceTick` starts at the first latched write and changes only when the code changes. A pending write gives its code and future latch tick. Use `signals` to measure actual IO4 level changes and current; the settings alone do not establish a waveform.

## Multimeter

* **Power off.** A separate passive DC solve normalises the test voltage to 1 V across the selected sockets. Equal conductors read 0 Ω. Otherwise `R = 1 V / I` with current summed at the low test terminal. No conducting path reads **Open**. At or below 30 Ω the meter indicates continuity. The test accounts for alternate paths through resistors, sensor settings, both track segments and closed contacts. It leaves the circuit and simulation clock untouched.
* **Disconnected sources.** The board's power sources, drivers and pull-ups are absent. Common metal, including ground aliases, stays connected. Capacitors and semiconductor junctions are treated as open. This differs from shorting independent voltage sources to compute a Thévenin resistance. It also omits a physical meter's nonlinear test currents, lead resistance and junction conduction.
* **Running or paused.** DC voltage is the instantaneous red potential minus black. An unreferenced terminal reads **Floating**. The ideal current probe reads an existing branch with positive current in the indicated direction, including individual RGB dies, switch contacts and GPIO drivers. Reversing the arrow negates the reading. No series resistance or burden voltage is inserted. Removed branches are labelled separately from zero current.
* **Recording.** The worksheet logs displayed values with units, direction and simulation time, or a power-off label. Cursor observations include A/B times and the interval for two cursors. `Not recorded` is outside available samples; `Z` and `X` are observations. Display rounding and automatic prefixes do not imply physical precision. Use the JSON trace for unrounded values.

### Wheatstone bridge

The [Lab 20 guide](https://dmoliveira.github.io/CircuitBench/?lab=20) reads the latest acknowledged electrical solution. A0 and A1 are measured against GND; the differential is `V(A0) − V(A1)`. Positive R5 current points from A0 to A1. Reversing the part reverses its raw trace convention, so the guide also reverses the selected meter arrow. An absent R5 has no current entry. At balance a fitted R5 has a measured zero. The power-off button uses the same passive calculation as the meter.

The [bridge model](../packages/lessons/bridge.ts) requires both divider paths, the R6 and S1 shunt and independent, high-impedance sense pins. It matches electrical nets, allowing equivalent sockets and reversed passive leads. The separate Thévenin prediction includes the closed contact resistance and the current arm values. **Lift R5** removes the branch; the preset buttons can refit it only if d15 and g15 are available and still connected to A0 and A1 respectively.

S1 changes the network directly, even when the processor is paused. **Log bridge** and the one-page result use the observation tick. The [example trace](../evidence/bridge-balance.json) has six successive changes at tick 16,000 and only one earlier ADC hold. The Python cell uses the starter wiring, checks the arm currents and derives the Thévenin line from two different loaded states with S1 closed. At balance, `0 V / 0 A` cannot identify a resistance.

## GPIO output resistance

[Lab 19](https://dmoliveira.github.io/CircuitBench/?lab=19) measures two signed drops in the same held scope state. The original CH1 is `V(D8) − V(load)` across R1 and CH2 is `V(5V) − V(D8)`. With D8 driving high and the same current in both elements, `Rout = R1 × CH2 / CH1`. The [estimate](../packages/lessons/driver.ts) uses the actual resistance and voltages. It checks terminal order against the compiled nets, correcting the sign when exactly one pair is reversed. The marked leads, scope, notes and results retain the learner's polarity.

The inferred current from D8 must be positive, at least 1 pA, and agree with `−I:D8` within 1 pA. A low or undriven output, open return, different current through a parallel path, incompatible probes or missing sample prevents the estimate. A changed input needs another step. A resistor edit instead solves immediately at the paused tick. The guide uses the final recorded state held at the observation tick, independently of earlier scope cursors.

**Scope digits** uses the displayed millivolt readings. If either rounds to zero the ratio is unresolved. **Full precision** divides before rounding to hundredths of an ohm. A displayed zero has no sign; the JSON retains solver residuals. The [workbook](CircuitBench.ipynb) uses the starter terminals in either order, infers R1 from its recorded current and drop, then bounds the ratio for a half-digit change in either voltage. This is a check of the simulator's fixed-resistance driver model.

## Settled PWM ripple

The [Lab 23 guide](../packages/lessons/filter.ts) requires the supplied `Dial.hex` image and the starter nets, including a passive A1, S1 across R2 and the original dial orientation. Equivalent holes, reversed passive leads and changed R/C values are supported. With R in ohms and C in farads, `τ = (25 + R1 + Rtail) C1`. Rtail is R2 with S1 open, or R2 in parallel with the contact when closed. Timer1's nominal period is 32,640 ticks. The continuous prediction uses `floor(A0 code / 4) / 255` as duty; 0 and 255 request constant levels and cannot supply a measured period.

**Settling is an acceptance rule.** A dial movement can precede a new ADC hold by about 50 ms. Require the latest A0 hold to match the live input. Repeated identical conversions do not restart the wait. Allow two nominal periods after the first matching conversion completes, then count 10τ from the later of that allowance and the last applied control or wiring change. If the matching run reaches the start of an evicted ADC history, the known sketch gives a conservative 55 ms polling bound from the last change. The quick run is capped at 200 ms, advances in worker slices of at most 20 ms of requested time and respects Pause and triggers.

**Evidence.** Use the last two adjacent D9 rise → fall → rise intervals in the most recent 10 ms. Each period and high time must match the timer settings within six CPU ticks. The A1 mean and Vpp must each agree within 2 mV between these periods. Only the last interval supplies the table, note and result. [Time weighting](#time-and-evidence) excludes the right endpoint; the exponential fit uses all three edge voltages, including that endpoint. It is omitted when a logarithm is undefined or either swing is at most 1 µV. An earlier comparison requires the other switch position at the same wiper and ADC code, on this wiring revision. A mark created by the guide expires when the simulation advances or a control changes.

**Why fitted τ is longer.** On each constant drive, backward Euler reduces the remaining voltage difference by `1/(1 + h/τ)` per step. Fitting a continuous exponential therefore gives `τ_fit = h / ln(1 + h/τ) ≈ τ + h/2` for small `h/τ`. At 10 µs per step the difference is about 5 µs. Shorter solves at output edges and the timing of observations affect the last digits. See the [practical](teaching.md#filter-practical) and [comparison with ngspice](../evidence/#cycle-40--settled-pwm-ripple).

## Serial monitor

* **Host input.** The Uno adapter encodes the input and chosen ending as UTF-8. Send requires RX enabled. The 4,096-byte pending limit includes the byte currently entering the emulated receiver. A packet fits in full or is rejected. Pausing freezes delivery; Run and Step advance it. A queued byte is not proof that the sketch read it. RX buffer handling and the [overlapping interrupt regression](../evidence/#cycle-10--serial-byte-integrity) are specific to AVR8js 0.21.1.
* **Write times.** Uno output uses AVR8js's transmit callback on a UDR0 write with TX enabled. **Timing** and `serial.csv` include the byte, absolute event number, tick, elapsed milliseconds and Δ from the preceding retained callback. The first retained byte has no measured Δ. The C3 interpreter supplies synthetic output times only. Neither path samples physical TX/RX voltages, framing errors or USB transport.
* **Frame diagram.** For each change of format or rate the Uno records `firstEvent` (one-based), `format` and `frameCycles`. With `U2X0` set, `ticks/bit = 8 × (UBRR0 + 1)`; otherwise the multiplier is 16. Echo sets UBRR0 = 207 at 16 MHz, giving 9615.3846 baud (displayed as 9615), 1,664 ticks per bit and 16,640 ticks per 8N1 frame. Reconstructed offsets start at the hypothetical start bit, independent of the write timestamp. Data runs least significant bit first, followed by optional even or odd parity and one or two high stop bits. Only asynchronous 5–8-bit settings are drawn. Reserved, 9-bit and synchronous configurations, and C3 prints, have no diagram.
* **Retention.** A 4,097th TX event evicts the oldest 1,024 bytes. The format in force for the first surviving byte stays available. An expired selection cannot point to another byte. Trace JSON includes `serialMeta.formats`, `portAtEnd` for Uno, `source` and `dropped`; `signalGap` describes electrical clipping separately. Text decodes the retained UTF-8 stream; if the cut splits a character it can show a replacement character. Use Hex or CSV for the original retained bytes.
* **Cross-probing.** While paused, the most recent 32 complete lines offer links from nonempty text to the first byte. A clipped initial fragment or unfinished line is excluded. **Show on scope** marks the write tick, widening the window when possible. It is disabled outside the retained trace or available timebases. The preceding-edge buttons search the visible interval of a ground-referenced or logic channel, stopping at `X` or `Z`.

### ESP32-C3 teaching prints

Place `Serial.begin(115200);` once in `setup()` before any output to opt into [Print-1](../packages/board-c3/print.ts). The fixed argument lets a sketch like [PrintC3](../fixtures/firmware/PrintC3/PrintC3.ino) run on both the teaching interpreter and the Arduino-ESP32 toolchain. In the interpreter it selects the language rules below. It does **not** set a baud rate.

| Call | Emitted bytes |
|---|---|
| `Serial.print("é💡")` | UTF-8 `c3 a9 f0 9f 92 a1` |
| `Serial.println()` | CRLF `0d 0a` |
| `Serial.println("A\n")` | `41 0a 0d 0a` · the explicit LF stays in the message |
| `Serial.print(65)` | Decimal text `36 35` |
| `Serial.write(65)` | One raw byte `41` |

`print` and `println` take one quoted message, signed 32-bit decimal integer, `millis()`, `digitalRead(pin)` or `analogRead(0)`. `println` always adds CRLF and also accepts an empty argument list. The supported escapes are `\n`, `\r`, `\t`, `\"` and `\\`. Use `write` with a decimal byte from 0 to 255 for binary data. No input, formats, string concatenation, buffering, USB or UART simulation.

**Time.** A call emits all its bytes in order at the same teaching tick. For an ADC argument the tick is the sample at the end of the 160-tick read; otherwise it is the start of the statement. The next statement waits 1,600 ticks per emitted byte (a synthetic pacing rule, independent of baud). An empty `print("")` still takes the minimum 160 ticks. `begin` also takes 160 ticks. LEDC edges continue during waits. A difference of zero between byte timestamps means one event, not instantaneous hardware transmission.

**Compatibility.** Without `begin`, the original teaching `println` grammar still accepts quoted text, `millis()` and pin readings. Backslashes remain literal; waiting time counts UTF-16 code units including CRLF, preserving previous runs. Print-1 recordings carry `execution.print` in the project lock and `serialMeta.model` in trace JSON. Missing or incompatible model versions prevent replay. Compare [the compiled fixture output](../evidence/#cycle-48--c3-serial-bytes) separately from the teaching schedule.

### Serial latency trials

The [Lab 21 replays](../packages/lessons/classroom.ts) start from reset with S1 open. The first contact occurs at tick 16,000, 176,007 or 192,007. These are the actual stops after 1, 11 or 12 separate Guided steps with the supplied `ButtonLamp.hex`. A step can end a few clocks after its target to finish an AVR instruction. S1 reopens 16,000 ticks later in all three runs. The guide uses the same circuit and firmware, retains the undo timeline and replaces the recording. A notebook replay starts a fresh copy.

**Measured.** The [reader](../packages/lessons/latency.ts) requires the supplied firmware, the S1/D2 and D8/LED1 paths, a single observed input pulse, a complete D8 response and the exact four CRLF-terminated lines on an uninterrupted paused trace. It subtracts the D8 rise from the write tick of `D` in `DOWN`. Voltage and LED current come from the last solved state at or before that write. The table only compares matching schedules; other single pulses are labelled manual. Electrical edits clear earlier measurements. A paired result uses the 1 ms and 12 ms measurements and each switch position at the byte.

**Estimated.** A count of outstanding startup writes comes from actual callback times. It does not count bits still travelling. The end of the first `UP` frame is estimated as the last startup write plus one configured frame. This explains why the 11 ms and 12 ms trials can have zero outstanding writes but very different delays. [Stock simavr uses different frame timing](../evidence/#cycle-41--serial-delay).

## Time and evidence

One 16 MHz tick = 62,500 ps. Integer cycles, decimal picosecond export, bounded event rings and step interpolation. UART entries are transmit callbacks, not physical waveform timestamps. C3 teaching steps take 10 µs of virtual time and serial text adds a synthetic delay. Time spent by the host never advances the CPU implicitly. Consult the [acceptance matrix](../capabilities.json) before interpreting a result.

* **Playback.** The speed setting is a target for Run and replay. Actual speed is simulated seconds per real second, sampled over at least 250 ms. A dense circuit may run more slowly. The [worker](../packages/runtime/worker.ts) requests up to 12 simulated ms per live callback, usually every 8 ms or every 5 ms at 2×. It carries short scheduling delays and fractions of a tick forward. A suspended tab can leave at most one extra slice pending. Missed wall time never skips firmware instructions or electrical events. Pause stops the clock; fixed steps and guided advances use their own targets.
* **Oscilloscope.** Expand to choose two independent positive and negative probe pairs. The plotted voltage is `V(+) − V(−)` at each event. Either terminal floating gives `Z`. Between events the last value holds, up to the frame's actual time. Hatching shows the unrecorded region or a clipped prefix. A mean, when shown, weights values by the time they lasted and requires coverage over the observed interval. Samples at the same tick resolve to the last state at that tick.
* **Two cursors.** For each voltage channel, clip every held value to `[earlier cursor, later cursor)`. The dotted mean is `Σ(V Δt)/ΣΔt`, RMS includes DC and is `√(Σ(V² Δt)/ΣΔt)`, and Vpp is the largest minus the smallest voltage held for positive duration. A new value exactly at the right edge affects the cursor difference but has no duration here. A missing prefix, floating interval, unobserved time or equal cursors gives no statistics for that channel. An `X` logic level can have a measurable voltage.
* **Fit.** With two paused cursors, each voltage lane can scale independently to the **whole visible window**, including a pinned trace if present. It requires a complete selected interval and at least 1 mV of visible range. Labels round outwards to a millivolt or coarser. Fit changes only the vertical projection. The [lab 23 plot](images/ripple.webp) uses a common 0–5 V scale to compare two switch states.
* **Timing.** The automatic readout uses the latest complete rising → falling → rising cycle visible on a ground-referenced or logic channel. `X` and `Z` interrupt a cycle. A spread between consecutive periods exceeding the larger of six ticks and 1%, or no new rise after 1.05 periods, suppresses the frequency estimate. An irregular burst instead reports its first and last edges. A single cycle is an interval estimate, not proof of periodicity.
* **Trigger.** The arrow selects a rising or falling **logic** transition on the positive terminal of CH2, including externally operated contacts. Arming stops once on that edge. A trigger is not an adjustable analogue threshold. The eight digital lanes show the receiver's level relative to board ground.
* **Zoom.** Two distinct paused cursors in retained time can select a narrower standard timebase down to 1 µs/div. The zoom reserves at least 10% additional span and preserves both absolute ticks. It shifts the pinned reference by the same offset within its original window. Restoring the timebase keeps the cursors; resuming or advancing leaves the detail view.
* **History.** The scope retains the latest 2,048 states. A clipped capture cannot recover earlier events. The [worker](../packages/runtime/transport.ts) sends new rows and the number of previous rows to keep, separately for the scope, ADC, serial bytes, serial settings and recorded inputs. The bench assembles each update in order, preserving multiple events at one tick. A new run or wiring revision starts with a complete window so a queued update from the previous circuit can be discarded.
* **Export.** JSON retains raw ground-referenced states and units, and includes `scope.probes`, `startPs`, `spanPs`, `endPs` and `cursorPs` within the scope description. `endPs` at the top level is the full capture end. Cursor times are absolute; ΔV uses B − A. For two voltage cursors `scope.interval.channels` follows probe order, giving `low`, `high`, `peakToPeak`, `mean` and `rms` in volts or `null` for an incomplete interval. VCD writes each distinct selected net name once, preserves `x`/`z` and includes the final observation time even if the line stayed flat.
* **Names and signs.** `D8` holds the terminal voltage, `I:D8` the current **into** the output driver (negative when sourcing). A part with the same name in an older project uses `I:part:D8` for its own current. Newly placed diodes use `VD1`, `VD2`, … to keep their names distinct from digital terminals. Units cover earlier branches even after removal.
