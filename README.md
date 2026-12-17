<div align="center">

[![CircuitBench – virtual electronics lab with an Uno and a working LED circuit](docs/images/hero.jpg)](https://dmoliveira.github.io/CircuitBench/)

# CircuitBench · Arduino Simulator & 3D Electronics Lab

[![Launch simulator](https://img.shields.io/badge/▶_Launch_simulator-7AE5C1?style=for-the-badge&labelColor=172123)](https://dmoliveira.github.io/CircuitBench/)
[![Open notebook](https://img.shields.io/badge/📓_33_lab_lessons-F8B653?style=for-the-badge)](https://dmoliveira.github.io/CircuitBench/#notebook)

[![Checks and Pages](https://github.com/dmoliveira/CircuitBench/actions/workflows/pages.yml/badge.svg)](https://github.com/dmoliveira/CircuitBench/actions/workflows/pages.yml)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL2-263b40?logo=threedotjs)](https://threejs.org/)
[![Uno](https://img.shields.io/badge/Arduino_Uno-real_AVR_firmware-16717B)](evidence/)
[![C3](https://img.shields.io/badge/ESP32--C3-teaching_model-E6A543)](decisions/001-boundaries.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](tsconfig.json)

**Build a circuit, run real Arduino Uno firmware and find out why an LED can stay dark when its output pin is high.**

[Live workbench](https://dmoliveira.github.io/CircuitBench/) · [Lesson index](https://dmoliveira.github.io/CircuitBench/notebook/) · [Jupyter notebook](docs/CircuitBench.ipynb) · [Model evidence](evidence/) · [Coverage](capabilities.json) · [Instructors](docs/teaching.md)

</div>

## 💡 Your first minute

1. [Open the prewired bench](https://dmoliveira.github.io/CircuitBench/?lab=1), click **Run** and hold **SW1**, **Space** or the black pushbutton. On a phone, **Hold SW1** is just above the instruments.
2. Watch D2 fall, then D8 rise. The red LED draws about **2.899 mA**. Release the button and check the serial monitor.
3. Pause, select the upper dark ground lead **W2** and choose **Disconnect wire**. Resume and press again. D8 still goes high, but the LED current is **0 mA**. Where can the current return?
4. Choose **Lab guide → Check my circuit**. Undo the edit and check again. The single and double press tests run your compiled sketch on copies of your wiring. Compare the delay and current for each press.

🔧 **[Build it yourself in seven steps](https://dmoliveira.github.io/CircuitBench/?lab=1&build=1).** Start with a bare breadboard. Gold markers point to each lead. Preview the sockets by name, fit the resistor, LED and pushbutton, then connect four jumpers. [Check your work](docs/teaching.md#build-the-button-lamp) against the prewired circuit. In Guided mode use **All components** or **More** for the full selection, or save **Explore** as your default in Lab settings.

[![The guided Arduino Uno bench. SW1 pulls D2 low, D8 rises and LED1 draws 2.899 mA.](docs/images/button-lab.webp)](https://dmoliveira.github.io/CircuitBench/?lab=1)

## 🧪 Choose a starting point

Browse [beginner circuits](https://dmoliveira.github.io/CircuitBench/notebook/?level=Beginner), [sensor experiments](https://dmoliveira.github.io/CircuitBench/notebook/?q=sensor) or [34 replays across seven lessons](https://dmoliveira.github.io/CircuitBench/notebook/?replays=1). Search by part, topic or lab number. Share the filtered URL with your class. **Unread only** uses the **Read by me** marks on your device.

| Level | Interactive experiments | What to measure |
| --- | --- | --- |
| 🌱 Guided | [Hidden metal](https://dmoliveira.github.io/CircuitBench/?lab=2) · [First light](https://dmoliveira.github.io/CircuitBench/?lab=3) · [Find the fault](https://dmoliveira.github.io/CircuitBench/?lab=4) | Continuity, LED polarity and a missing return |
| 🔌 Boards | [Arduino Uno R3](https://dmoliveira.github.io/CircuitBench/?lab=1) · [ESP32-C3 teaching model](https://dmoliveira.github.io/CircuitBench/?lab=16) | Compare 5 V and 3.3 V logic, loaded output voltage and LED current |
| 🎛️ Analogue | [Uno 10-bit dial](https://dmoliveira.github.io/CircuitBench/?lab=7) · [ESP32-C3 12-bit dial](https://dmoliveira.github.io/CircuitBench/?lab=30) | Compare raw codes, clipping and the effect of a load |
| 💡 Dimming | [Uno Timer1](https://dmoliveira.github.io/CircuitBench/?lab=11) · [ESP32-C3 LEDC](https://dmoliveira.github.io/CircuitBench/?lab=31) | Compare pulse widths, duty cycles and average LED current |
| 🔤 Serial | [Uno echo](https://dmoliveira.github.io/CircuitBench/?lab=13) · [ESP32-C3 serial bytes](https://dmoliveira.github.io/CircuitBench/?lab=32) | Decode UTF-8, compare line endings and tell text from raw bytes |
| 🔁 SPI | [Uno shift register](https://dmoliveira.github.io/CircuitBench/?lab=24) · [ESP32-C3 bit order](https://dmoliveira.github.io/CircuitBench/?lab=33) | Decode a reply twice, change the sampling edge and trace a broken wire |
| 🔢 Displays | [RGB colour mixer](https://dmoliveira.github.io/CircuitBench/?lab=17) · [Seven-segment display](https://dmoliveira.github.io/CircuitBench/?lab=26) | Individual LED currents, hexadecimal masks and common polarity |
| 🔧 Explore | [Load a divider](https://dmoliveira.github.io/CircuitBench/?lab=6) · [Analogue input](https://dmoliveira.github.io/CircuitBench/?lab=7) · [Contact bounce](https://dmoliveira.github.io/CircuitBench/?lab=8) | Input loading, ADC codes and unexpected edges |
| 🎛️ Motion | [Rotary encoder](https://dmoliveira.github.io/CircuitBench/?lab=27) · [Polling vs interrupts](https://dmoliveira.github.io/CircuitBench/?lab=28) · [Six replay challenges](https://dmoliveira.github.io/CircuitBench/?lab=28#notebook) | Gray code, contact chatter, missed counts and sampling aliasing |
| 🌿 Sensors | [Greenhouse dashboard](https://dmoliveira.github.io/CircuitBench/?lab=29) · [Seven replay challenges](https://dmoliveira.github.io/CircuitBench/?lab=29#notebook) | Photoresistor and thermistor dividers, hysteresis, sampling gaps and fault recovery |
| 📐 Advanced | [PWM](https://dmoliveira.github.io/CircuitBench/?lab=11) · [RC transient](https://dmoliveira.github.io/CircuitBench/?lab=12) · [Temperature](https://dmoliveira.github.io/CircuitBench/?lab=15) | Duty cycle, integration error and sensor nonlinearity |
| 🔬 Digital systems | [Serial latency](https://dmoliveira.github.io/CircuitBench/?lab=21) · [I²C thermometer](https://dmoliveira.github.io/CircuitBench/?lab=25) | UART writes, bus timing and missing acknowledgements |

Write a prediction in the [lab notebook](https://dmoliveira.github.io/CircuitBench/#notebook). **Back to lab** keeps your circuit and paused readings. Use **Log reading** to append a diagnostic, meter reading, sensor scan, ADC sample, serial line, byte or cursor measurement to the worksheet. **28 lessons** include a measured example under **Explain the result**. Tap a chart for the full-size image. Print the worksheet or **Download notes** to collect your observations from all lessons.

📄 **[Hand in one result](docs/teaching.md#collect-a-one-page-result).** In the active lesson choose **Notebook → One-page result**. Predict, capture a measurement, change one thing and capture a second reading. Add your explanation, then print to PDF or download a standalone HTML page. Each reading carries its board, wiring thumbnail, circuit revision and firmware ID. Your other notes stay private.

🔎 **First breadboard?** Open [Hidden metal](https://dmoliveira.github.io/CircuitBench/?lab=2) in **Guided** mode. Compare **One clip**, **Centre gap** and **Split rail** with the power off. Bridge the break by name, then undo the jumper. [Read the meter and try a resistor](docs/teaching.md#find-the-metal-inside-a-breadboard) with `470 Ω`, `2k` or `2,2 kΩ`. Expand the colour bands to see how to read the value.

⚡ **Can a voltmeter change the voltage?** [Predict A0 in Lab 05](https://dmoliveira.github.io/CircuitBench/?lab=5) and tap **Add R3**. Compare both readings, then try **10 MΩ** to model a meter's input. Can you explain why a change of just 1.249 mV costs one ADC count? [Try the two-load practical](docs/teaching.md#does-a-meter-change-the-voltage).

**Lab settings → Learning mode** remembers your choice on this device when browser storage is available. **Explore** opens with the guide tucked away; **Advanced** exposes instruction stepping. All modes use the same circuit equations.

**Using a classroom laptop or phone?** Try **Lab settings → Lightweight 2D bench**. You can switch views during a run and keep probing the same circuit. [See the phone walkthrough](docs/teaching.md#build-the-button-lamp) · [Compare download sizes](evidence/#cycle-27--graphics-and-instruments).

<p align="center"><img width="49%" src="docs/images/oblique.webp" alt="Oblique camera over the virtual breadboard"/><img width="49%" src="docs/images/low.webp" alt="Low-angle view of the Arduino and jumpers"/></p>

## 🔌 Arduino Uno vs ESP32-C3: what changes at 3.3 V?

1. Run [Lab 01](https://dmoliveira.github.io/CircuitBench/?lab=1), hold **SW1**, release and choose **Compare boards**. Leave **Use my Uno press** checked. The C3 opens with its own wiring and editable teaching sketch. **Return to Uno** brings your original circuit back.
2. Run the C3, press and release. In the guide, compare D8 and IO4 under load. **Log comparison** records both readings in Lab 16. [Starting directly on the C3](https://dmoliveira.github.io/CircuitBench/?lab=16) gives you a labelled Uno example.
3. Predict the effect of changing R1 to **470 Ω**, then try it. Why does IO4 fall slightly while the LED draws more current?
4. With the 1 kΩ starter, choose **Check my circuit → What if the return jumper W2 were open?** IO4 stays high on both copies, but the LED current drops from **1.256 mA** to **0.000 mA**. Download **Check JSON** to estimate IO4’s output resistance in the workbook.

[![Three simulated presses. At 1 kΩ the Uno and C3 draw 2.899 and 1.256 mA. At 470 Ω the C3 draws 2.574 mA and IO4 reads 3.236 V.](docs/images/boards.webp)](https://dmoliveira.github.io/CircuitBench/?lab=16#notebook)

**Try three editable sketches.** In [Lab 16 → Code → Examples](https://dmoliveira.github.io/CircuitBench/?lab=16), preview **Constant output**, **Inverted button** or **Serial messages**. Which one keeps the lamp on while IO5 floats? Which one can miss a quick tap? Choose **Restore example** for the original button check.

[Classroom exercise and calculations](docs/teaching.md#compare-uno-and-esp32-c3) · [Recover your Uno work](docs/projects.md#compare-boards-in-one-tab) · [Analyse the readings in Python](docs/CircuitBench.ipynb) · [Measurement checks](evidence/#cycle-31--esp32-c3-teaching-sketches)

### 🎛️ Why do two voltages give the same ADC code?

Open [Lab 30 · C3 ADC saturation](https://dmoliveira.github.io/CircuitBench/?lab=30). Set the dial to **75%, 76% and 100%**, choosing **Step 12 ms** each time. **See bits** shows the raw 12-bit word. **Mark sample** locates the reading on the scope. At 76% and 100% IO0 rises from **2.508 V** to **3.300 V**, but `analogRead(0)` returns **4095** both times. The teaching model’s ideal input range ends at 2.5 V.

[![Lab 30: adding 10 kΩ from IO0 to ground moves the first top code from 76% to 86%.](docs/images/c3-adc.svg)](https://dmoliveira.github.io/CircuitBench/?lab=30#notebook)

[Try the load experiment](docs/teaching.md#esp32-c3-dial-practical) · [Compare 202 readings with ngspice](evidence/c3-adc.csv) · [How the teaching ADC works](docs/models.md#esp32-c3-teaching-adc)

### 💡 Does half duty mean half voltage?

Open [Lab 31 · C3 LEDC dimmer](https://dmoliveira.github.io/CircuitBench/?lab=31). Choose **Step 8 ms**, then **Next edge**. IO4 drops from **3.269 V** to **0.000 V**, but the mean stays at **1.634 V**. Use **Mark cycle** to see the 500 µs pulse that makes the LED draw an average of **0.628 mA**.

[![IO4 teaching PWM: code 128 gives half duty. Code 254 goes low for 7.8125 µs each millisecond, while code 255 stays high.](docs/images/c3-ledc.svg)](https://dmoliveira.github.io/CircuitBench/?lab=31#notebook)

Try **Code → Examples → Fast pulses**. Can you halve the pulse length without dimming the LED? [Run the practical](docs/teaching.md#esp32-c3-pwm-practical) · [Compare 26 ngspice results](evidence/c3-ledc.csv) · [LEDC model and limits](docs/models.md#esp32-c3-teaching-pwm)

### 🔤 Can two identical lines have different timing?

Open [Lab 32 · C3 serial bytes](https://dmoliveira.github.io/CircuitBench/?lab=32) and choose **Step 1 ms**. Both lines say `é💡`. Select **Earlier** and **Latest** in the guide. Each line takes eight bytes, but one takes three print calls. Tap `9f` to find the other three bytes of the bulb in **Timing**.

[![Two identical eight-byte lines. Three calls span 9600 teaching ticks and a single call emits the same bytes at one tick.](docs/images/c3-print.svg)](https://dmoliveira.github.io/CircuitBench/?lab=32#notebook)

Try **Code → Examples → Text vs byte**. Why does `Serial.write(65)` print `A`? [Run the practical](docs/teaching.md#esp32-c3-serial-practical) · [Compare the compiled sketch’s bytes](evidence/#cycle-48--c3-serial-bytes) · [Teaching ticks and UTF-8](docs/models.md#esp32-c3-teaching-prints)

### 🔁 Can a single SPI reply mean both `96` and `69`?

Open [Lab 33 · C3 SPI bit order](https://dmoliveira.github.io/CircuitBench/?lab=33) and choose **Step 1 ms**. In the guide choose **MSB first**, then **LSB first**. The decoder gives two answers for the same eight samples. Use **Serial hex** to see which one the sketch read.

[![The C3 samples 10010110 at eight rising clock edges. Adding the highlighted weights gives hex 96 MSB first or hex 69 LSB first.](docs/images/c3-spi.svg)](https://dmoliveira.github.io/CircuitBench/?lab=33#notebook)

Disconnect W4. Why does the decoder now show `??` at IO5 while the chip still sends a reply at e18? [Run the practical](docs/teaching.md#esp32-c3-spi-practical) · [Compare 24 sigrok captures](evidence/#cycle-49--c3-wire-level-spi) · [SPI pins and timing](docs/models.md#esp32-c3-teaching-spi)

## 🌿 Why does only one sensor report a fault?

[Open the greenhouse](https://dmoliveira.github.io/CircuitBench/?lab=29) and press **Run**. Change the light in lux to move the digit from `0` to `9`. Set the temperature to **32 → 35 → 32 → 30 °C**. Watch the decimal point. Why did 32 °C give two different results?

[![Lab 29: both inputs rise together at 80.190 ms. A4 sampled code 512 before the rise, A5 sampled 1023 after it. The holds are 112 microseconds apart.](docs/images/greenhouse.webp)](https://dmoliveira.github.io/CircuitBench/?lab=29#notebook)

1. Choose [**Replays → 06 Between reads**](https://dmoliveira.github.io/CircuitBench/?lab=29#notebook). Select the `E` in the scan history. The board still shows the final `3`.
2. Tap **112 µs · Scope**. The cursors mark the two instants the Uno sampled the wires. Which input had already been read when the switches opened?
3. Try **07 Missing bar**. Compare **GPIO** (high pins) with **DIS1** (conducting segments). Inspect the display, measure the centre bar and repair the wire.

**Try a timing experiment.** On a [fresh dashboard](https://dmoliveira.github.io/CircuitBench/?lab=29) choose **Timing → Late**. A 150 µs outage slips past the original sketch. [One extra line](fixtures/firmware/GreenhouseGap/GreenhouseGap.ino#L31) makes A5 catch it. Try **Middle** to reverse the result, or **Edge** to move the pulse one CPU tick at a time. Replay either copy, download its `.cbench` project or analyse both measurements in Jupyter. [Compare the five pulses with simavr](evidence/#cycle-25--sensor-timing).

[Worksheet and instructor key](docs/teaching.md#greenhouse-practical) · [Arduino sketch](fixtures/firmware/Greenhouse/Greenhouse.ino) · [Sensor equations](docs/models.md#greenhouse-dashboard) · [Analyse the CSV in Jupyter](docs/CircuitBench.ipynb) · [Why two emulators disagree](evidence/#cycle-24--greenhouse-dashboard)

## 🔦 Can you diagnose three dark LEDs?

[Start the Lab 04 mysteries](https://dmoliveira.github.io/CircuitBench/?lab=4#notebook) with **01 Reference**. Each replay boots the same Arduino sketch, presses the button at 100 ms and pauses. D8 goes high and Serial says `DOWN` every time. Only one LED lights.

1. In **Diagnostics**, choose **Probe** to put the red tip on the anode and the black tip on the cathode. Compare **R1 current** with **LED1 current**.
2. Return to **Diagnostics**. Choose a diagnosis, then **Log reading**. Use **Replays** to open the next mystery. Which dark LED still has current flowing through its resistor?
3. Tap **D2 ↓ to D8 ↑**. The logic analyser puts both cursors on the measured edges. Does a change in the wiring change this interval?
4. Repair the circuit and select **Diagnostics → Check repair**. A passing design needs a conducting path through a resistor and the LED on every press. **Log check** saves the results to your worksheet. [Analyse the check JSON in Python](docs/teaching.md#check-my-circuit).

<details>
<summary>Reveal the four measured circuits and the instructor key</summary>

[![Four 3D breadboard probe measurements: forward current, reverse bias, a floating cathode and a bypass on one strip](docs/images/lamp.webp)](https://dmoliveira.github.io/CircuitBench/?lab=4#notebook)

[Repair instructions](docs/teaching.md#led-mysteries) · [ButtonLamp sketch](fixtures/firmware/ButtonLamp/ButtonLamp.ino) · [What a warning means](docs/models.md#diagnostic-evidence) · [ngspice and simavr checks](evidence/#cycle-22--led-mysteries)

</details>

## 🔘 Why does one of two identical presses disappear?

**🎒 [10 editable circuits and measurements (ZIP)](https://github.com/dmoliveira/CircuitBench/releases/download/switches-08-09/CircuitBench-Switches-Classroom.zip)** · [Worksheet and keys (PDF)](https://github.com/dmoliveira/CircuitBench/releases/download/switches-08-09/CircuitBench-Switches.pdf) · [Preview the Python comparison](docs/classroom/contacts/Compare.ipynb)

[![Lab 09: two 19.5 ms presses span 20 and 19 counts of millis(). Only the first lights the LED.](docs/images/debounce.webp)](https://dmoliveira.github.io/CircuitBench/?lab=9#notebook)

1. [Open Lab 08](https://dmoliveira.github.io/CircuitBench/?lab=8) and tap **Compare** in the Debounce instrument. **02 Bounce** sends identical requests to two copies of your circuit. One press and release produce **14 changes** on D8 with `ButtonLamp.hex` and **2** with `Debounce.hex`.
2. At **#7**, the switch settles. The raw sketch responds in **8.3125 µs**; the filter takes **20.4259 ms**. Choose **Replay copy** under Debounce to [explore Lab 09](https://dmoliveira.github.io/CircuitBench/?lab=9). Select #7 and tap **Logic** to measure the delay yourself.
3. In **Compare → 05 Phase test**, inspect #1 and #3. Both presses last 312,000 ticks on the debounced Uno, yet only one lights the LED. Move **Ideal hold** from 20 to 19.5 ms. Which lane changes? **Export CSV** sends both runs to one file for the [Python notebook](docs/CircuitBench.ipynb).

**Try your own debounce algorithm.** Import an Uno HEX in either lab and tap **Check**. Four fresh runs test the timing and the current through your LED. **Replay here** opens a case on your bench. Export **Check JSON** to compare the delay from first contact with the delay after the switch settles.

[Test your own HEX](docs/projects.md#share-a-switch-timing-experiment) · [Instructor practical](docs/teaching.md#switch-timing-practical) · [Compare AVR8js with simavr](evidence/#cycle-23--contact-timing)

## ⏱️ Can three clockwise clicks look like one backwards?

[![Lab 28: the Uno polls twice and misses a click. Interrupts catch all four changes. In a longer turn, polling every third change reads 11, 10, 00, 01, 11 in reverse order.](docs/images/interrupts.webp)](https://dmoliveira.github.io/CircuitBench/?lab=28#notebook)

1. [Replay **01 Busy**](https://dmoliveira.github.io/CircuitBench/?lab=28#notebook). The loop reads `11` twice. The interrupt handler sees four changes while the loop waits. Only the green LED lights.
2. Choose **Replays → 02 Quick**. The same click now lights both LEDs. Select the first change, then **Logic** beside **ISR D11**. The response marker follows the input by **82 ticks · 5.125 µs**.
3. Try **04 Alias**. Both LEDs light again. Why does Serial report `P -4 I 12`? Compare the twelve wire changes in **Encoder** with the five reads on D12 in **Interrupts**.

[Instructor key and fault repair](docs/teaching.md#interrupt-practical) · [BusyTurns sketch](fixtures/firmware/BusyTurns/BusyTurns.ino) · [Pin map](docs/models.md#busyturns) · [Compare results with simavr](evidence/#cycle-21--polling-vs-interrupts)

## 🎛️ Which way did the knob turn?

[![Lab 27: one clockwise click. The two encoder wires bounce through 20 transitions. Four stable steps give CW 1 and 2.899 mA through the LED.](docs/images/encoder.webp)](https://dmoliveira.github.io/CircuitBench/?lab=27)

1. [Open the Uno rotary encoder](https://dmoliveira.github.io/CircuitBench/?lab=27). Press **Step 1 ms** beside Run. In **Lab guide**, enable **Bounce** and tap **CW** once.
2. In **Encoder**, compare **Raw 20** with **1 ms stable 4**. A falls first. Select `01 → 00`, tap **Logic** and check both pins at that tick. Why does **Serial monitor** say `CW 1`?
3. Tap the knob and **Swap D2 and D3**. Turn clockwise again. The Uno now reports `CCW 0` and the LED goes out. Did the knob change direction?

[Try the fault investigation](docs/teaching.md#encoder-practical) · [CountTurns sketch](fixtures/firmware/CountTurns/CountTurns.ino) · [Pinout and timing](docs/models.md#cb-q24-rotary-encoder) · [13 sigrok and simavr comparisons](evidence/#cycle-20--rotary-encoder)

## 🔢 How can an 8 turn into a 0?

[![Lab 26: two captures of the 3D seven-segment display. The Uno sends 8 in both, but removing W7 cuts current through the centre bar and leaves a 0.](docs/images/display.webp)](https://dmoliveira.github.io/CircuitBench/?lab=26)

1. [Open the Arduino seven-segment lab](https://dmoliveira.github.io/CircuitBench/?lab=26). Press **Run**. Turn the blue dial or use the **0–F** presets in **Lab guide**. Flip **S1** to add a decimal point.
2. Choose **8** with S1 open. Tap the display, then **g** on the diagram. Follow the middle bar through **R7** to **W7**. Select **Inspect W7 → Disconnect wire**.
3. Serial still says `CC 8 mask 7F`. The LEDs now show **0**. Select **Multimeter → Branch current**, then **Undo**. What changed at pin 10?

**🎒 [Replay the classroom challenge](https://dmoliveira.github.io/CircuitBench/?lab=26#notebook)** · [Four projects and traces (ZIP)](https://github.com/dmoliveira/CircuitBench/releases/download/lab-26/CircuitBench-Lab26-Classroom.zip) · [Worksheet and instructor key (PDF)](https://github.com/dmoliveira/CircuitBench/releases/download/lab-26/CircuitBench-Lab26.pdf)

Run **01 Reference** and **02 Find the fault** from the notebook. Both use the same sketch, dial turns and switch flips. Can you repair the second circuit with one jumper? Try **03** and **04** with the opposite polarity. Print page 1 of the PDF for students.

[Try common anode](docs/teaching.md#display-practical) · [Pinout](docs/models.md#cb-7-display) · [HexDial sketch](fixtures/firmware/HexDial/HexDial.ino) · [70 ngspice comparisons](evidence/#cycle-18--seven-segment-display)

## 🔎 Why does a 1 kΩ resistor read 500 Ω?

[![Lab 20: multimeter probes on a Wheatstone bridge. The meter reads 500 Ω with power off, 0 V at balance and 454.51 µA after closing S1.](docs/images/meter.webp)](https://dmoliveira.github.io/CircuitBench/?lab=20)

1. Open the [Wheatstone bridge](https://dmoliveira.github.io/CircuitBench/?lab=20). The probes touch R5, but the unpowered meter sees three parallel paths. Leave S1 open and predict which end of R5 will be higher.
2. Choose your prediction to step. Tap **A0** and **A1** to measure each against ground: **2.500 V** at both ends. Tap **A0 − A1** to see **0.000 V** between them. Choose **Log bridge**.
3. Close **S1**. Now **0.455 V** drives **454.51 µA** through R5. Try **2 kΩ**, then **Lift R5**. Why does the voltage difference grow as the current falls?

[Teacher’s answer key](docs/teaching.md#bridge-practical) · [Seven-state example](evidence/bridge-balance.json) · [Find the Thévenin equivalent in Python](docs/CircuitBench.ipynb) · [Independent ngspice check](evidence/#cycle-39--bridge-balance)

## 🌈 Three switches, eight colours

Open [RGB colour mixer](https://dmoliveira.github.io/CircuitBench/?lab=17) and press **Run**. Close **DS1.1** and **S1**. Both resistors are 1 kΩ, so why does red take **61.2%** of the **4.734 mA** and blue only **38.8%**? Tap **Blue** in the guide to probe the branch. **Log currents** records all three readings and the switch positions.

Close **DS1.2** too. Pause when Serial says `R=1 G=1 B=1`. Capture A in **Notebook → One-page result**, disconnect **W10** in Schematic, then capture B. [Compare the readings](docs/images/mixer.svg). Can all three outputs stay high while the LED goes dark?

<details>
<summary>See all eight combinations with live serial output and current</summary>

[![Two DIP sliders and a toggle switch drive the simulated RGB LED through all eight states, with serial bits and current in mA](docs/images/mixer.webp)](https://dmoliveira.github.io/CircuitBench/?lab=17)

[Recording script](tools/mixer.mjs) · [Arduino sketch](fixtures/firmware/ColourMixer/ColourMixer.ino) · [Teacher’s answer key](docs/teaching.md#two-switch-experiments) · [ngspice comparison](tools/mixer-reference.mjs)
</details>

**Next challenge:** in [Four levels, one pin](https://dmoliveira.github.io/CircuitBench/?lab=18), read two switches through A0. Why can the meter show **2.50 V** while the serial monitor shows **511** instead of 512?

## 🌡️ When is an I²C NACK good news?

[![Lab 25: the same I2C address with the sensor fitted and removed. At tick 7428 SDA measures 26.46 mV for ACK or 5 V for NACK.](docs/images/i2c.webp)](https://dmoliveira.github.io/CircuitBench/?lab=25)

1. Open the [I²C thermometer](https://dmoliveira.github.io/CircuitBench/?lab=25) in **Guided** mode. Step **1 ms** twice. The sensor acknowledges `0x48 W`. Tap the last byte, `80 NACK`: the **Uno** is ending its read. `80` means the first temperature conversion is still in progress.
2. Press **Run**. Choose **Latest**, then **U1 · Set ambient → −20** in the lab guide. The wire byte `EC` means **−20 °C**. Check the [Uno sketch](fixtures/firmware/ThermoBus/ThermoBus.ino) and its serial output.
3. Close **S1**. The NACK now comes **after the address**, with no reading. Close **DS1.1** so the controller follows the sensor to `0x49`. Can you explain the voltage on clock nine?

[Instructor practical](docs/teaching.md#i2c-practical) · [Register map](docs/models.md#cb-t-thermometer) · [Compare 414 samples with sigrok](evidence/#cycle-17--wire-level-i2c)

## 🔁 Why does an SPI reply arrive one byte late?

[![Lab 24: measured SPI clock and select. The Uno sends A6, 3D, 00 and reads 96, A6, 3D from the CB8.](docs/images/spi.webp)](https://dmoliveira.github.io/CircuitBench/?lab=24)

1. Open [SPI shift register](https://dmoliveira.github.io/CircuitBench/?lab=24) in **Guided** mode and step **1 ms**. The four coloured lines come from actual GPIO changes made by the [compiled sketch](fixtures/firmware/ShiftLab/ShiftLab.ino).
2. Tap the second byte, **3D / A6**, and bit **5**. **Show on logic** places a cursor at tick **7347**, where the clock rises and both data wires are high. Return to **SPI** and change the decoder to mode 1. Why does the reply turn into `??`?
3. Restore mode 0. Remove **W4** and run again. Compare the MISO probe at **D12** with **e18** on the chip. Which end still carries data?

[All four modes and both bit orders](docs/teaching.md#spi-practical) · [Compare with sigrok](evidence/#cycle-16--wire-level-spi) · [Analyse the CSV in Python](docs/CircuitBench.ipynb)

## 📈 Read a real firmware trace

[![Oscilloscope measuring D9: 490.2 Hz, 50.2% duty, period 2.040 ms and high time 1.024 ms](docs/images/pwm.webp)](https://dmoliveira.github.io/CircuitBench/?lab=11)

Run the [Arduino PWM dimmer](https://dmoliveira.github.io/CircuitBench/?lab=11) at the default 50% dial setting. Pause and tap **High** beneath the trace. Clear the cursors with **×**, then tap **T**. Dividing **1.024 ms** by **2.040 ms** gives **50.2%**. Can you explain the extra 0.2 percentage points? [Compare three emulators on the same sketch](evidence/#cycle-14--timer1-pwm).

## 🔴 Which way does the current flow?

In [Measure a GPIO driver](https://dmoliveira.github.io/CircuitBench/?lab=19), close **DS1.1** and **Step 1 ms**. Tap **CH1** to find both ends of R1 on the breadboard. Predict what will happen to the red LED, then **Swap CH1 leads**. The voltage changes sign. Does the current?

[![Lab 19: swapping the marked probes changes CH1 from +2.899 V to −2.899 V at the same 2.899 mA. Three loads give the same 25 Ω driver estimate before rounding.](docs/images/driver.webp)](https://dmoliveira.github.io/CircuitBench/?lab=19#notebook)

Choose **Reset leads → Log driver**. Try **470 Ω** and **2 kΩ**. Which gives you a better measurement of the small voltage drop between 5V and D8? Compare the **Scope digits** and **Full precision** columns, then calculate the range allowed by rounding in the [Python notebook](docs/CircuitBench.ipynb).

[Instructor key](docs/teaching.md#gpio-driver-practical) · [Polarity and current conventions](docs/models.md#gpio-output-resistance) · [ngspice comparison](evidence/#cycle-38--gpio-output-resistance)

## 〰️ Turn PWM into a smoother voltage

[![Lab 23: the Uno sends pulses on D9. Opening S1 cuts ripple at A1 from 2.291 V to 0.254 V. Both averages read 2.510 V.](docs/images/ripple.webp)](https://dmoliveira.github.io/CircuitBench/?lab=23)

1. Open the [PWM low-pass filter](https://dmoliveira.github.io/CircuitBench/?lab=23) in Guided mode at 50%. Choose **Run 25 ms & pause → Log A1**. How much does the blue voltage swing during one pulse?
2. Open **S1** and choose **Run 115 ms & pause**. The average still rounds to **2.510 V**, but the peak-to-peak ripple is **88.9% lower**. Choose **Mark cycle**, then **Fit** beside A1 to magnify the remaining ripple.
3. Choose **Notebook → One-page result → Capture both filters**. Try 75% next. What do you trade for a smoother voltage?

[Fit the time constant from three edges](docs/teaching.md#filter-practical) · [Try the Python workbook](docs/CircuitBench.ipynb) · [Compare six runs with ngspice](evidence/#cycle-40--settled-pwm-ripple).

## ⏳ Why is the capacitor 9 mV short?

[![Lab 12: three measured RC charges. At one time constant A0 reaches 3.142361 V with 0.5 µF, 3.151444 V with 1 µF and 3.156014 V with 2 µF.](docs/images/charging.svg)](https://dmoliveira.github.io/CircuitBench/?lab=12)

In [RC charging](https://dmoliveira.github.io/CircuitBench/?lab=12), choose **Step to τ → Mark A0**. At 1 ms the scope reads **3.151 V**. The continuous curve predicts **3.161 V**. Open **Why the difference?** and try **+10 µs**. Then double C1. Why does the wait double while the error nearly halves?

[Ten-minute practical](docs/teaching.md#rc-charging-practical) · [Check your trace in Python](docs/CircuitBench.ipynb) · [Compare against SciPy and ngspice](evidence/#cycle-37--rc-charging)

## 🎛️ Which voltage did `analogRead()` capture?

[![Lab 22: two capacitor charge curves and the actual ten-bit ADC results, 187 and 98, held at 203.75 µs](docs/images/acquisition.webp)](https://dmoliveira.github.io/CircuitBench/?lab=22)

1. Open [ADC sample and hold](https://dmoliveira.github.io/CircuitBench/?lab=22) in **Guided** mode and step **1 ms**. Tap a bit to see its weight. Expand the instrument to see the input on the ADC staircase.
2. Tap **Mark hold**. The capacitor was at **0.918 V** when the Uno sampled it. Return to **ADC** and tap **Hold → ready**. A0 rose another **0.357 V** before the code was ready. Which voltage explains the first serial line?
3. Double C1, reset and repeat. Compare your results with the [teacher’s guide](docs/teaching.md#adc-practical), [Python analysis](docs/CircuitBench.ipynb) and [5,001-input comparison](evidence/#cycle-12--uno-adc-transfer-curve).

## ⏱️ Can a serial message arrive late?

[![Lab 21: the same 1 ms switch closure produces a 10.592 ms or 9 µs delay between D8 rising and the first D of DOWN. The UART diagram reconstructs the byte 0x44.](docs/images/latency.webp)](https://dmoliveira.github.io/CircuitBench/?lab=21)

1. In the [Serial latency](https://dmoliveira.github.io/CircuitBench/?lab=21) guide, choose **1 ms** under **Close at**. The Uno runs its real sketch. S1 closes for one millisecond, then the bench pauses after the last `UP`.
2. Choose **Inspect D** to select the start of `DOWN`. **Mark delay** puts cursor A on the D8 rise and B on the write. The LED is already dark at B. **Log delay** records both ticks and the LED current.
3. Try **12 ms**. The delay drops from **10.592 ms to 9 µs**. Choose **Notebook → One-page result → Capture both delays**. Then predict the [11 ms trial](https://dmoliveira.github.io/CircuitBench/?lab=21#notebook): if `UP` is already visible, is the transmitter free?

Start with [Echo a packet](https://dmoliveira.github.io/CircuitBench/?lab=13) to explore UTF-8, line endings and individual UART bits. [Teacher’s answer key](docs/teaching.md#serial-practical) · [Serial CSV and trace analysis](docs/CircuitBench.ipynb) · [Why two emulators disagree at 11 ms](evidence/#cycle-41--serial-delay).

## 🛠️ Build your own

- **Place:** drag from the drawer or lift an existing part. Check the lead labels, then release. `R` rotates, the arrow keys nudge a selection and `Esc` puts a lifted part back. On touchscreens, a magnified guide shows the holes under your finger.
- **Move with wires:** hold `Shift` while moving the pushbutton in lab 01. Both jumper ends follow the switch onto free holes on the new strips. Release `Shift` to leave them behind. One Undo restores the whole move. On touchscreens, enable **Bring jumper ends** in Lab settings.
- **Turn a live control:** run [Analogue input](https://dmoliveira.github.io/CircuitBench/?lab=7). Drag the white knob or choose **75** in **Lab guide**. Look for **3.750000 V → 768**. **Log sample** records the setting and conversion together. **See bits** opens the ten-bit result. [Try the same sweep](docs/teaching.md#from-a-gesture-to-an-adc-code) with the [light sensor](https://dmoliveira.github.io/CircuitBench/?lab=14), [thermistor](https://dmoliveira.github.io/CircuitBench/?lab=15) or [two switches](https://dmoliveira.github.io/CircuitBench/?lab=18).
- **Turn an encoder:** with power on, drag around the black knob or slide its centre up or right. Focus it with `Tab` and use the arrows for clicks, `Shift` + arrows for one phase. Drag the metal case to move it. With power off the buttons set a starting angle.
- **Flip a switch:** tap a lever or slide it towards **ON** or **I** to close the contact. Use the larger switches in the guide or on a phone, or focus a switch and press `Space` or `Enter`. Drag the casing to reposition the part.
- **Connect:** press `W`, choose two sockets and click empty space for optional bends. Pull either plug to move a connection. **By name** works without precise pointing. The centre gap and the breaks in the four rails are real connectivity boundaries.
- **Probe:** select **+** or **−** on the multimeter, then tap a socket or use **By name**. The tips alternate. With power off, test resistance and continuity. Run or pause to measure voltage, or choose a component or GPIO driver under **Branch current**. Reset retains latched switches and dial positions.
- **Measure:** expand the oscilloscope to set both probe pairs. Click or drag cursors, or focus the grid and use `Home`, `End`, `←`, `→` and `Enter`. With the logic analyser expanded, choose eight signals, trigger on a rising or falling edge and export VCD.
- **Inspect a byte:** pause and tap a recent line in **Serial monitor**. Use `↑` and `↓` in **Timing** to select a byte. On Uno, expand the tray to explore its reconstructed UART frame with `←` and `→`. On C3, find the byte within its UTF-8 code point. Export the byte times as CSV.
- **Inspect a sample:** open **ADC** on an Uno sketch using `analogRead()` or a C3 teaching sketch using `analogRead(0)`. Use the slider to revisit earlier conversions and **Latest** to follow new ones. Export `adc.csv` for the samples or trace JSON to include the surrounding signals.
- **Navigate:** slide the breadboard or controller to rearrange the bench while the circuit runs. Drag the mat to pan, right-drag to orbit, pinch or scroll to zoom, and press `Home` to return to the initial view.
- **Save:** open the folder menu to save in the browser or share a `.cbench` archive. [Replay details](docs/projects.md#history-and-replay) shows the starting controls, program fingerprint and every recorded change in order. **Replay from reset** repeats the experiment.
- **Go offline:** on [GitHub Pages](https://dmoliveira.github.io/CircuitBench/), stay connected for the first load. Choose **Lab settings → Check files** to verify the simulator, lessons, sketches and workbook on this device. **Restore files** downloads only missing or damaged files. Keep a separate `.cbench` copy of your circuit.
- **Identify a build:** the version beside **GitHub** links to the exact commit running on your device. Include its seven-character code when sharing results.

<details>
<summary>🎬 Watch a switch move with its jumpers, then power the LED</summary>

![Shift-dragging the four-leg pushbutton moves its two jumper ends to the new strips. Pressing it lights the LED.](docs/images/move.webp)

[Try this circuit](https://dmoliveira.github.io/CircuitBench/?lab=1) · [How the gesture was recorded](tools/movement.mjs)
</details>

| Available parts | Behaviour |
| --- | --- |
| Resistor, potentiometer, capacitor | Loaded nodal network, adjustable track, backward Euler history |
| LED, common-cathode RGB LED, diode | Directional piecewise conduction, relative light from forward current |
| [CB-7 seven-segment LED](docs/models.md#cb-7-display) | Common cathode or anode, seven bars and a decimal point, each with its own measured current |
| Pushbutton, toggle, two-way DIP switch | Contact pairs, finite closed resistance, optional repeatable pushbutton bounce |
| [CB-Q24 rotary encoder](docs/models.md#cb-q24-rotary-encoder) | Two switches, 24 clicks per turn, optional bounce, passive quadrature decoder and CSV |
| Photoresistor, thermistor | Adjustable light and temperature with explicit generic transfer laws |
| [CB8 SPI shift register](docs/models.md#cb8-shift-register) | Eight-pin teaching IC with editable preload, phase and polarity straps, and a MISO driver that releases the bus |
| [CB-T I²C thermometer](docs/models.md#cb-t-thermometer) | Open-drain SDA, address strap, 10 ms conversions, signed temperature and ID registers |

## 💾 Pick up where you left off

The [workbench](https://dmoliveira.github.io/CircuitBench/) resumes your latest local project with the power off. The folder shows **12 recent autosaves** and your named snapshots with their board and wiring preview. Search for a fresh example by lab number, notebook title or starter name. Try `04` to compare a broken return with a reversed LED.

**Pick up the measurement too.** Browser copies remember multimeter leads, current direction, scope probes, logic channels and the time base. Reopen the instrument and run again for a fresh trace. [Try a 2 kΩ reload check](docs/projects.md#pick-up-a-measurement) or choose **Projects → What survives a reload? → Restore suggested probes**.

| Action | Keyboard | Result |
| --- | --- | --- |
| Undo / Redo | `Ctrl/⌘ Z` · `Ctrl/⌘ Shift Z` | Up to 500 circuit edits, including grouped wire moves. Both stacks survive reloading. |
| Save in browser | `Ctrl` or `⌘` + `S` | Keep a separate named snapshot. Later edits continue in a draft. |
| Export .cbench | `Ctrl` or `⌘` + `Shift` + `S` | Download a portable circuit, source, firmware and eligible replay. Open with **Import .cbench**. |

Local work stays in this browser profile. Export a copy before clearing site data or changing devices. [How recovery, history and file checks work](docs/projects.md).

## ⚙️ Firmware and physics

**Uno R3:** a browser worker executes ATmega328P instructions from validated Intel HEX using AVR8js. [Fourteen sketches](fixtures/firmware/) ship with source, application HEX, symbol ELF and SHA-256 fingerprints. **Code → Source** downloads your `.ino`. Build it in Arduino IDE or CLI, then import the application `.hex` without a bootloader. While you edit, **Review** replaces **Run** and opens [instructions for your board](docs/projects.md#run-an-edited-sketch).

**ESP32-C3:** [Lab 16](https://dmoliveira.github.io/CircuitBench/?lab=16) opens the editable teaching circuit directly. From an Uno bench, select the board at bottom left to review 5 V → 3.3 V and D2/D8 → IO5/IO4. Try changing `delay(1)` to `delay(250)` in **Code**, then **Apply teaching sketch** and run. The hosted interpreter supports GPIO, raw ADC on IO0, LEDC PWM on IO4, delays, serial output and [SPI on IO4–IO7](docs/models.md#esp32-c3-teaching-spi). Switch boards again to return to your Uno draft. The [optional local companion](apps/companion/) compiles Uno sketches and runs a fixed native C3 button experiment through a patched Espressif QEMU. [Inspect the observed pad transitions](evidence/c3-pads.jsonl). No claim of Wi-Fi, BLE or general ESP32 compatibility.

**Measurement limits:** ideal regulated supplies, generic parts, finite GPIO resistance and simplified diode curves. The [reference report](evidence/) records a 9.159 mV maximum numerical error for one RC fixture, identical Uno serial bytes and a real difference in emulator timing. Treat unverified peripheral, damage, thermal and high-frequency behaviour as outside the model.

## 🚀 Run locally

```sh
git clone https://github.com/dmoliveira/CircuitBench.git
cd CircuitBench
npm ci
npm run dev
```

Use Node.js 26.15 and npm 11.21 for the tested toolchain. `npm test` runs numerical, topology and real firmware tests. `npm run build` produces `dist/`; `npm run preview` serves it locally. GitHub Actions tests and publishes `main` to Pages. No paid simulator, account or physical board is needed.

For browser checks, run `npx playwright install chromium --only-shell` once, then `npm run build` and `npm run e2e`. The suite exercises the production build with mouse, touch and keyboard input. [Local compiler and native C3 checks](apps/companion/) require the companion.

## 🔬 Reproduce or contribute

Start with [the delivery plan](PLAN.md), [architecture](decisions/001-boundaries.md), [model notes](docs/models.md) and [reference runs](evidence/). A useful issue includes the circuit, board, firmware hash, expected reading and smallest failing stimulus. New devices need an observable electrical effect and a negative fixture.

Original project art is rendered from the live scene by [`tools/art.mjs`](tools/art.mjs). See [licences and attribution](NOTICE.md). CircuitBench is an independent educational project.
