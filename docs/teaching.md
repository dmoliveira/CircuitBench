# Teaching with CircuitBench

An introductory class needs only a browser. Have students open **Notebook**, predict the outcome, select **Open lab** and record readings in the same worksheet. **Back to lab** resumes the current experiment. **Log reading** appends a meter reading, serial line, byte or marked scope and logic samples to the prediction. On a phone look for the notebook-and-pen icon beside the download arrow. Print before and after the exercise or collect the plain-text **Download notes** file. Classroom contrast is available under settings.

## Pick a set of lessons

Search the [lesson index](https://dmoliveira.github.io/CircuitBench/notebook/) by number, part or signal. For instance, [capacitor](https://dmoliveira.github.io/CircuitBench/notebook/?q=capacitor) finds RC timing, sample and hold, and the PWM filter. Each card lists the parts fitted in the starter circuit. **Open simulation** goes to the bench; **Worksheet** or the replay count opens that lesson's notebook.

Combine a level with **With replays** and share the address bar link. For a first class try the [beginner replay](https://dmoliveira.github.io/CircuitBench/notebook/?level=Beginner&replays=1). **Unread only** appears once a learner selects **Read by me** on a worksheet. Filters never include notes or marks in the shared link.

**Read by me** is a local bookmark. **Steps observed** counts actions and measurements in the current run. **Passed** or **Needs repair** reports a functional check of the current wiring and loaded program. Ask learners for the measurements behind a result.

Before class, check each device under [**Lab settings → Check files**](projects.md#prepare-for-an-offline-session). Once it reports **Ready offline**, the index, simulator, worksheets, full-size measurement illustrations and Jupyter download work offline. Open **Explain the reading** on a card or **Explain the result** in the worksheet to reveal the example. Open the image in a new tab for projection, or use **Download image**. Download separate GitHub release files before going offline.

**Slow down a replay.** In **Lab settings → Simulation speed** choose **0.01×**. Run or replay now aims to cover 10 simulated milliseconds per real second. Reopen settings to compare **Simulated time** and **Actual speed**. A busy circuit can run more slowly than requested. Step size, recorded ticks and the scope’s time base stay the same. Choose **1×** to return to normal speed.

## A 40-minute practical

1. **5 min · Continuity.** In lab 02 leave the board off. Set the meter to a10/e10, then a10/f10. Ask students to draw the hidden spring clips before hovering. T+2 and T+22 straddle a split rail.
2. **10 min · First light.** In lab 03 compare LED anode, cathode and resistor drop with the same ground. Double R1. Explain why the diode's own slope prevents an exact factor of two.
3. **10 min · Logic.** In lab 01 hold the switch. Explain the difference between a pin configured as an input with pull-up and a strong high output. Observe that serial logging is slower than the physical events being reported.
4. **10 min · Fault.** Try the [LED mysteries](#led-mysteries). Assign one case to each group. Have them defend a diagnosis with a meter reading, then repair the circuit.
5. **5 min · Explain.** Collect one prediction, one measurement with units, one change and a supported explanation. Accept alternative breadboard placements when they resolve to equivalent conductors.

### Collect a one-page result

1. Open [Lab 02 · Hidden metal](https://dmoliveira.github.io/CircuitBench/?lab=2#notebook) and choose **One-page result**. Predict what will happen as the black probe crosses the centre trench.
2. **Capture A** with power off and the tips at a10 / e10. Select **Back to lab**, then **Centre gap** or set the black probe to f10.
3. Return to **Notebook → One-page result** and **Capture B**. Explain why the first reading was **0.000 Ω** and the second was **Open**. The circuit revision should match: only the probe moved.
4. Choose **Preview result**, then **Print / PDF** or **Download HTML**. Collect that file. Autosaving, marking a lesson as read and downloading a result never send it to a teacher.

**What counts as evidence?** A capture freezes the selected instrument reading and its simulated tick or power state. In Lab 01 try **Last press** before and after disconnecting W2. In Lab 07 try **Latest ADC** at two dial positions. A conversion held before a change cannot stand in for a reading of the new setting, even if it finished later. If the selection is unavailable, resume the experiment and wait for another sample.

The short IDs are SHA-256 prefixes. Compare firmware and circuit independently. The circuit ID covers the board, ordered component IDs, types, values, lead sockets and jumper connections. A new value or changed connection gets a new ID; Undo restores the previous one. Moving a board, moving a probe or adjusting a live input leaves the wiring ID alone. [What survives a reload](projects.md#share-one-result).

### Reading a live circuit

* **[03 · First light](https://dmoliveira.github.io/CircuitBench/?lab=3).** Step 1 ms. Read **5.00 V** at the supply, **2.030 V** across LED1 and **2.970 mA** through it. The difference, **2.970 V**, drops across R1. Replace W1 with a jumper from 3V3 to a6. What changed? The suggested supply follows the feed to R1. LED1 ΔV follows the anode and cathode. If you place or swap your own meter probes, they stay on those sockets while you move parts.
* **[05 · Voltage divider](https://dmoliveira.github.io/CircuitBench/?lab=5).** Step once and select A0 in Live readings. **High impedance** describes the pin: it listens without driving the net. The resistors set a definite **2.500 V**. The digital level is **Unknown (X)** between the low and high thresholds. The ADC can still measure it. **Floating (Z)** means the model has no defined net voltage. Neither state means zero volts. **Power off** means there is no live sample.
* **[10 · Time without delay](https://dmoliveira.github.io/CircuitBench/?lab=10).** Compare D8 with the LED current. Why is there no period after one step? Run for two simulated seconds, pause and choose **T**. Measure from one rising edge to the next, with a falling edge between them. The live period uses the observed edges in the visible window. Change the time per division and see when there is too little evidence.

### Build the button lamp

Ask students to predict which way D2 will change when SW1 closes. Run the [prewired circuit](https://dmoliveira.github.io/CircuitBench/?lab=1), hold **SW1** and release. Compare the live current with **Last light** in the guide. Then choose [**Build it yourself**](https://dmoliveira.github.io/CircuitBench/?lab=1&build=1) to keep the reference in its own tab. Both benches use the same Uno sketch and share the Lab 01 notebook page.

With power off, use **Place by name** for the three parts and **Wire by name** for the four jumpers. Check the lead preview before accepting each step. On narrow screens, **Build** sits beside the instruments. The guide follows Undo and Redo. If students start the board early, choose **Power off to build**.

<details>
<summary>Phone example · placing the switch across the centre gap</summary>

<img width="320" src="images/button-build.webp" alt="Lab 01 on a phone in lightweight 2D mode. Gold markers show switch pins at e22, f22, e25 and f25, with the Place by name control below the breadboard."/>

</details>

| Piece | Starter sockets | Question to ask |
|---|---|---|
| 1 kΩ resistor | `b6` → `b12` | Why can the resistor face either way? |
| Red LED | `d12` → `d14` | Which leg shares a clip with `b12`? Put the anode (+) there. |
| Pushbutton | `e22`, `f22`, `e25`, `f25` | Which two pairs are connected even before pressing? |
| Output | `D8` → `a6` | Where does current enter the resistor? |
| LED return | `GND` → `a14` | What happens to current if the cathode has no return? |
| Input | `D2` → `g22` | What holds the open input high? |
| Switch return | `GND2` → `g25` | Why does pressing the switch produce a low input? |

The markers move to free neighbours if a hole on the same clip is taken. For example, start R1 at `d6`. The guide moves the LED to `a12` → `a14` and offers `b14` for the return. A different layout can still work. **All 7 pieces in place** describes the layout; **Steps observed** requires running it. **Check my circuit** tests the loaded application on this wiring. Expect **2/2** for both layouts, with D2 low, D8 at **4.928 V** and LED current **2.899 mA** during a sustained press.

**Extend the build.** Double R1 to `2k` in the inspector and hold the switch again. Predict the new current before reading **1.474 mA**. Why isn't it exactly half? The model adds 25 Ω at the output and a 10 Ω LED slope. Compare `3 V / 1035 Ω` with `3 V / 2035 Ω`. The [Lab 01 notebook cell](CircuitBench.ipynb) calculates both.

### Compare Uno and ESP32-C3

**Question:** A high pin lights the same red LED through the same resistor on both boards. Will it draw the same current?

1. **Predict.** Write your prediction in [Lab 16](https://dmoliveira.github.io/CircuitBench/?lab=16#notebook). Starting here gives you a labelled **Example** Uno reference. To measure both, run [Lab 01](https://dmoliveira.github.io/CircuitBench/?lab=1), hold SW1, release and pause. Select **Compare boards → Use my Uno press → Load C3 teaching model**. On a phone, look for **Compare** beside **Hold SW1**.
2. **Measure.** Run the C3 and hold SW1. IO5 falls, then IO4 rises. Release. Ask which value is live and which belongs to the press. **Measured** in the guide shows a captured on-state. **Estimate the C3 current** assumes the output is high. A sketch that keeps IO4 low produces no such measurement. **Log comparison** appends both columns to the worksheet.
3. **Control the variables.** If the two columns show different resistances or LED knees, match them first. Try a measured 2 kΩ Uno reference and choose **Match Uno load** on the C3. A load edit pauses the run and clears the previous C3 result. Run, press and log again.
4. **Change one thing.** With a 2 V LED knee, choose **470 Ω** on the C3. Will its current reach the Uno value at 1 kΩ? Try it. Explain how the output voltage can decrease while the current increases.
5. **Hand in both readings.** With a measured Uno reference and a measured C3 response, choose **Notebook → One-page result → Capture both presses**. This fills A and B together when both slots are empty. Check the two loads before drawing a conclusion. If you started on the C3 with an example reference, use A and B for two C3 resistor values instead.

<details>
<summary>Instructor key · current, pin voltage and the 470 Ω challenge</summary>

![Three measured circuits, their LED currents and the voltage across each series element](images/boards.webp)

| Board and model | R1 | Pin under load | LED current |
|---|---:|---:|---:|
| Uno · AVR8js | 1 kΩ | D8 4.928 V | 2.899 mA |
| C3 · Teaching | 1 kΩ | IO4 3.269 V | 1.256 mA |
| C3 · Teaching | 470 Ω | IO4 3.236 V | 2.574 mA |
| Uno · AVR8js | 2 kΩ | D8 4.963 V | 1.474 mA |
| C3 · Teaching | 2 kΩ | IO4 3.284 V | 0.639 mA |

For a high output, `I = max(0, supply − knee) / (R1 + 25 Ω + 10 Ω)` and `Vpin = supply − I × 25 Ω`. The 25 Ω models the output and the 10 Ω models the LED slope. With matched loads the available voltage above the knee drops from 3 V to 1.3 V, so the C3 current is about 43% of the Uno current.

At 470 Ω the C3 is still **0.324 mA** below the 1 kΩ Uno. Subtract the unrounded currents before rounding the difference. IO4 supplies **1.210 V** across R1 plus **2.026 V** across LED1. The 64 mV left between 3.3 V and the loaded pin drops inside the modelled driver. These are simulator predictions and measurements; C3 teaching ticks describe event order, not native execution speed.

</details>

**Python extension.** Keep the starter sockets and start each run with power off. After a press and release, pause and choose **Export trace JSON**. Save the Uno and C3 1 kΩ files as `uno-lamp.json` and `c3-lamp.json`. Power off the C3, change R1 to 470 Ω, repeat and save `c3-470.json`. Run Lab 16 in the [workbook](CircuitBench.ipynb) beside these files. It uses the last recorded low-input/high-output state to infer resistance and LED knee from the socket voltages and current. The guide additionally checks for a switch event.

### Can a high output leave the LED dark?

In [Lab 16](https://dmoliveira.github.io/CircuitBench/?lab=16) start with the original 1 kΩ lamp. Open **Lab guide → Check my circuit**. The single and double presses start from reset on separate copies using the applied sketch. Ask learners to predict which readings will change if W2 is removed. Expand **What if the return jumper W2 were open?** The checker actually removes the cathode jumper on another copy and repeats the press. Compare:

| At the IO4 response | IO5 | IO4 | Pin voltage | LED current |
|---|---:|---:|---:|---:|
| Complete path | 0 | 1 | 3.269 V | 1.256 mA |
| Return open | 0 | 1 | 3.300 V | 0.000 mA |

**Log check** records the results in Lab 16 notes. **Check JSON** saves `CircuitBench-C3-lamp-check.json`. Put it beside the [workbook](CircuitBench.ipynb) and run the Lab 16 cell. Use the unrounded readings to find `(Vopen − Vloaded) / (Iloaded − Iopen)`. Expect **25 Ω**, the simulated driver resistance. Repeat with 470 Ω. Does the estimate change? This pair requires a passing starter path with a removable return. An already-broken path gives a failed check instead.

The teaching engine orders input changes and polls on a shared time base of 16,000 ticks per simulated millisecond. A delay of **0 ticks** means the input changed before a poll on the same tick. A dash means no qualifying response. Compare logic and current across boards; these ticks cannot benchmark a physical ESP32-C3.

**Change only the program.** Save any recording first. In **Code → Examples** predict the behaviour, choose **Apply example**, then return to **Bench**. These are different tasks from the original lamp check, which expects an active-low input and an output response within 2 ms.

| Sketch | Try this | Instructor observation |
|---|---|---|
| Constant output | Step 1 ms. Is floating the same as zero? | No pull-up: IO5 floats until pressed. IO4 stays high, so a press cannot create a rising edge. |
| Inverted button | Run, press and release. Add `!` before `digitalRead(5)` and apply. | The original example copies IO5, so the light goes out during a press. Adding `!` reverses the logic. |
| Serial messages | Open **Serial monitor**, Run, then try a long and a short press. Pause and select a printed `0`. | Each poll prints `1` for released or `0` for pressed. The 100 ms wait can hide taps. Byte `30` in hex is the character `0`. CR and LF end the line. These are print events, with no UART bit timing. |

Choose **Restore example**, then check again. If a custom sketch changes the result, compare the applied `sourceSha256` in the check and the scope export. The C3 trace retains the older `hash: "interpreted"` marker. For Uno, compare the executable HEX hashes instead.

### Find the metal inside a breadboard

In [02 · Hidden metal](https://dmoliveira.github.io/CircuitBench/?lab=2) choose **Guided**. Ask for a prediction before each comparison. The named pairs move both probes and bring the whole strip into view. On a phone the pairs sit beside the meter or just below it.

| Pair | Bare board | What to look for |
|---|---:|---|
| **One clip** · `a10 ↔ e10` | 0.000 Ω | One spring clip contacts all five holes, a through e. |
| **Centre gap** · `a10 ↔ f10` | Open | The next clip starts at f. The plastic trench separates two pieces of metal. |
| **Split rail** · `T+2 ↔ T+22` | Open | These red rail sections are separate conductors on this breadboard. |

Select **Bridge by name → Connect** on the bare rail. The meter should change to **0.000 Ω**. Use **Undo** and **Redo**. Which changed: the pieces of metal inside the board, or the path between the probes? **Log reading** keeps each result and its sockets in the notebook.

If a student presses Step, the meter switches to volts. Unconnected strips can read **Floating**. **Power off → Ω** returns to resistance with the same probe positions. **Test continuity** (**Test Ω** on small screens) also returns from another instrument.

**By name** shows which terminals share the physical clip or rail section, even after a jumper joins two sections. Select a free neighbour to avoid a blocked socket. `A1` is a board pin; `a1` is a breadboard hole. Probe tips can touch occupied sockets.

### Change a component value

1. In [02 · Hidden metal](https://dmoliveira.github.io/CircuitBench/?lab=2), leave the power off. Choose **Resistor → By name** and enter `b6`. Set the two meter probes to `b6` and `b12`. The reading should be **1.000 kΩ**.
2. Select R1. Type `2.2k` or `2,2 kΩ` under **Resistance**. Before pressing Enter, compare the preview with **In circuit**. The field accepts a decimal point or comma, without thousands separators. Press Enter or leave the field to apply it. Check **2.200 kΩ** on the meter.
3. Open **Read the 4 colour bands**. Red, red and red mean 22 × 100 Ω. The last gold band represents a typical ±5% part. The simulator uses exactly 2200 Ω. Try `470 Ω` (yellow, violet, brown) or `12.7k` (five bands). A custom value such as `1001` keeps its exact resistance without a rounded band code.
4. Enter `-1` and press Tab. The error stays beside the field, and both the meter and undo count should stay the same. Press **Restore** or return to the field and press Escape. Undo the last accepted change.
5. In [03 · First light](https://dmoliveira.github.io/CircuitBench/?lab=3), compare the original **2.970 mA** with **1.493 mA** at `2k` and **6.250 mA** at `470 Ω`. Why does the ratio differ slightly from the ratio of resistor values?

Other examples: `700 mV` sets a diode's forward knee to **0.7 V**. `100 nF`, `0.1 µF` and `0,1u` set the same capacitance. `mΩ` means milliohms; `MΩ` means megohms. For the CB8 preload or CB-T base address, enter a whole decimal number or a hexadecimal value like `0x48`.

## LED mysteries

**[04 · Find the fault](https://dmoliveira.github.io/CircuitBench/?lab=4)** · [Run the four cases](https://dmoliveira.github.io/CircuitBench/?lab=4#notebook) · [Evidence and probe conventions](models.md#diagnostic-evidence)

**Question:** a student sees `DOWN` in Serial and a high on D8, yet the LED stays dark. How many different circuits could give those observations?

1. **Predict.** Before opening the explanation, draw a route from D8 through the resistor and LED to ground. Mark the anode and cathode. In which direction will you measure voltage?
2. **Measure.** Run **01 Reference**. Leave the simulation paused. In **Diagnostics**, tap each lead to measure it against ground. Use **Probe** for anode minus cathode. Compare the resistor and LED currents. Return to Diagnostics between readings.
3. **Compare.** Choose a diagnosis, then **Log reading**. Select **Replays** and repeat with **02**, **03** or **04**. The first choice, the explanation and the recorded events go into the same worksheet when logged. Ask groups to report the measurement before the diagnosis.
4. **Explain.** Tap **D2 ↓ to D8 ↑**. How much time separates the changes? Can the two digital channels alone distinguish the faults? In Mystery C, also compare D8 at tick zero with the reference.
5. **Repair.** After logging, change the wiring while paused. Does the LED light immediately? Undo the repair. A new wiring state starts a new observation table. Use **Home view** to return from the close-up.

**Extension.** At each replay's automatic pause, use **Export trace JSON** from Diagnostics. Save the four files as `lamp-01.json` through `lamp-04.json` beside the [Jupyter workbook](CircuitBench.ipynb). Run cell 04 to compare the measured delays, signed drops, branch currents and UART byte streams. The cell uses the original sockets; adjust them if you moved a lead.

<details>
<summary>Instructor key · meter signs, repairs and the first tick</summary>

![Lab 04 readings at all four sets of LED terminals](images/lamp.webp)

| Case | Anode − cathode | R1 / LED1 | Explanation and modification |
| --- | ---: | ---: | --- |
| Reference | +2.029 V | 2.899 / 2.899 mA | Forward current. Double R1 and predict the change. |
| Mystery A | −5.000 V | 0 / 0 mA | Cathode above anode. Select LED1 and **Reverse leads**. Swapping meter tips only changes the sign. |
| Mystery B | Floating | 0 / 0 mA | The cathode has no return. **Wire → By name**: `GND` to `a14`. This also fixes the separate lab starter. |
| Mystery C | 0.000 V | 4.878 / 0 mA | Both leads and the ground jumper share strip 12. Move W2 from a12 to a14. Fit LED1 with anode on d12 and cathode on d14. Alternatively, probe both original leads and power off to confirm 0 Ω. |

At **100 ms from reset**, SW1 conducts about 166.67 µA and D2 falls. D8 rises **158 ticks (9.875 µs)** later in this AVR8js fixture. The reference current is `(5 − 2)/(25 + 1000 + 10)` A. Mystery C draws `5/(25 + 1000)` A through R1 and the strip. Even before the firmware enables its output, R1 pulls D8 down in C; the other three start at Z. This distinguishes the pad voltage from the state of its driver.

</details>

## Check my circuit

Use **Lab guide → Check my circuit** in [01 · Button & LED](https://dmoliveira.github.io/CircuitBench/?lab=1) or **Diagnostics → Check repair** in [04 · Find the fault](https://dmoliveira.github.io/CircuitBench/?lab=4). During a mystery, first choose a diagnosis. You can also start on the [blank bench](https://dmoliveira.github.io/CircuitBench/?lab=2) and add a pushbutton, an LED and resistors. Use D2 for the active-low input and D8 for the output. The check uses the loaded Uno application even when the bench is off. Save source edits by compiling or importing the matching application HEX before checking.

**What counts as evidence?** Run lab 01 and hold **Space** or **Hold SW1**. After release, the live current returns to zero. The guide keeps the simulated press duration and the recorded on-state: D2 low, D8 high, LED1 **2.899 mA**. A tap too short for the sketch to respond can count as a press without counting as light. **Steps observed** tracks this run; **Completed earlier** preserves the distinction after a reset or wiring edit. **This version** reports the separate functional test. Rewiring, Undo, Redo, changing a part value or changing the sketch requires a fresh check.

**Try the same press without W2.** The output now reaches **5.000 V**, but LED1 carries **0.000 mA**. On release the instantaneous warning can clear while the return still floats. **Needs repair** identifies the failed condition; **Skipped** means that event never ran. Choose **Locate LED1 cathode on bench** to see the probes. Ask the class for a repair before opening **Show repair hint**. CircuitBench only suggests a jumper or a lead reversal after verifying that edit against both patterns on a copy. **Wire by name** fills the sockets; **Connect** makes the edit.

1. **Predict** which column will change when you remove the LED return. Pause your bench, run the check, and select **Log check**. Close it to return to your own capture.
2. **Compare** the first press with the double press. Why isn't the response delay always 9.875 µs? The loop polls D2 at different points in each run. A [timer-only sketch](../tests/fixtures/timed-lamp.S) that never reads D2 can match the first pair of times. Import its [test HEX](../tests/fixtures/timed-lamp.hex) in Code and explain the second result. **Restore example** returns to ButtonLamp.
3. **Modify** the wiring. Try the resistor on the cathode side, or two 1 kΩ resistors in series. For the latter expect `3 / (25 + 2000 + 10)` A, about **1.474 mA**. Repeat with a missing return and repair it. The check accepts electrically equivalent placements and reports the first failed condition in each run.
4. **Analyse.** Download **Check JSON** beside the [Jupyter workbook](CircuitBench.ipynb). Run the lab 01 cell to compare applied and requested times, edge delays, current and the result of disconnecting D8. Keep a `.cbench` file alongside it to reproduce your wiring and firmware. Logging a check leaves **Read by me** unchanged.

See the [measurement rules and limits](models.md#button-and-led-check). This short exercise expects clean contacts and a fast response; a deliberate 20 ms debounce delay belongs in lab 09.

## Switch timing practical

**[08 · Contact bounce](https://dmoliveira.github.io/CircuitBench/?lab=8#notebook)** · **[09 · Debounced button](https://dmoliveira.github.io/CircuitBench/?lab=9#notebook)** · [Measurement rules](models.md#contact-bounce-and-debounce) · [Python workbook](CircuitBench.ipynb)

**Prepare a pair.** Unzip the [ten-project pack](https://github.com/dmoliveira/CircuitBench/releases/download/switches-08-09/CircuitBench-Switches-Classroom.zip). Print page 1 of the [worksheet](https://github.com/dmoliveira/CircuitBench/releases/download/switches-08-09/CircuitBench-Switches.pdf) for students; pages 2 and 3 have the worked answers. The first two digits of each filename select the lab and the next two select the case. Use **Import .cbench → Replay from reset** for each project. To work entirely from the recorded measurements, run `Compare.ipynb` next to the extracted `Data` folder with Python 3. It computes changes from raw electrical states before comparing them with the instrument CSV.

**Predict.** Draw one press and release. D2 has a pull-up; pressing the switch connects it to ground. Which edge should turn on the LED? Ask pairs to predict how many times a polling loop might see that edge.

**Measure.** Give one student lab 08 and the other lab 09. Use **02 Bounce** on both. In the Debounce instrument, read the name beside D8: `ButtonLamp.hex` polls the switch directly, `Debounce.hex` waits for 20 counts of `millis()`. Select **#7**, the final D2 fall of the press. Try **10 ms** to see the burst, then **Fit** for the whole recording. **Logic** places cursors on the input and the following D8 edge.

**Compare on one device.** In either lab, tap **Compare** to run the two supplied sketches from reset on copies of the same wiring. Count the D8 changes, then change **Ideal hold**. Which trace is a prediction? Select #1 and compare **Requested**, **D2 tick** and **D8 tick**. Why can the same request take effect at different ticks? At #7, subtract the two *delays*. Save **Log comparison** to the current lesson's notes. **Export CSV** records all requests for both programs; put `switches-02.csv` and `switches-05.csv` beside the Python notebook and run the lab 09 cell.

**Follow up.** Closing Compare returns to the original bench. **Replay copy** instead opens the selected starter and pattern on a new copy of the wiring. Try **03 Short tap**, then **04 Double**. A design that ignores *every* press can pass only the short-tap case.

![One closing burst spans 6.36 ms with four falls and three rises. The two sketches drive D8 differently.](images/bounce.webp)

**Modify.** Test an edited sketch with **Code**, rebuild locally or import an application HEX, then **Replays → Use my circuit and HEX**. Fit one pushbutton on D2 and measure D8. Try to reject case 03 while detecting both presses in 04. Check both the event count and the response time. For 05, propose a counterexample to the claim “20 counts always means 20 ms.”

**Check the implementation.** Tap **Check** in Debounce. Aim for one D8 response per sustained change, 18.4–21 ms after the final reversal, and no light during the short tap. **Replay here** runs a specific case on your wiring. For a design comparison, change both `millis()` calls to `micros()` and the threshold to `20000UL`. Rebuild, rerun the check and compare the spread of the eight delays. Does the new sketch still pass? [Why this window?](models.md#debounce-check)

<details>
<summary>Instructor key · both edges count</summary>

| Case | Requested press/release (ms) | D2 | D8 raw | D8 debounced | Ideal 20 ms |
|---|---|---:|---:|---:|---:|
| 01 Clean | 45 / 100 | 2 | 2 | 2 | 2 |
| 02 Bounce | 45 / 100 | 14 | 14 | 2 | 2 |
| 03 Short tap | 30 / 42 | 14 | 14 | 0 | 0 |
| 04 Double | 30 / 76, 120 / 178 | 28 | 28 | 4 | 4 |
| 05 Phase test | 29 / 48.5, 90 / 109.5 | 4 | 4 | 2 | 0 |

Case 02: #1 was requested at tick 720,000. ButtonLamp applies it at 720,002; Debounce at 720,000. At #7 both see D2 fall at 821,761. D8 follows **133 ticks (8.3125 µs)** later in lab 08 and **326,815 ticks (20.4259375 ms)** later in lab 09. Filtering added **20.417625 ms**. From the first contact the latter delay is about 26.79 ms. With 0, 0.5, 1 and 2 ms ideal holds, the prediction changes 14, 10, 6 and 2 times. A 50 ms hold misses the entire press.

Case 05: both lows last **312,000 ticks** on Debounce and **312,001** on ButtonLamp. With this Debounce build the saved `millis()` values span 20 and 19 counts respectively. The loop changes D8 after 19.237 ms on the first press and leaves it low on the second. The continuous filter accepts both at 19.5 ms and neither at 20 ms. Recompiling can change polling phase; compare your own capture with the [two-emulator record](../evidence/README.md#cycle-23--contact-timing).

**Check results.** The raw lab 08 sketch passes 0/4; the supplied lab 09 sketch passes 4/4. With the return removed, lab 09 passes only the dark short tap. In a build using `micros()` all four pass, with delays of 20.00925–20.014125 ms. The supplied `millis()` build spans 19.04475–20.4259375 ms. The different implementations can meet the same observable requirement.

![Timing plot of two equal pulses with millis readings 28 to 48 and 89 to 108](images/debounce.webp)

</details>

## Greenhouse practical

**[29 · Greenhouse dashboard](https://dmoliveira.github.io/CircuitBench/?lab=29)** · [Seven replays](https://dmoliveira.github.io/CircuitBench/?lab=29#notebook) · [Project the timing chart](images/greenhouse.webp) · [Equations and pin order](models.md#greenhouse-dashboard)

**Question:** Can you tell which wire lost its connection from the digit alone? Ask each group to report one input voltage, a sample time, the pin pattern and a measured current.

1. **Read the display.** Start with 10 lx and 25 °C. Run, then choose 500 lx. Set 32, 35, 32 and 30 °C in order. What happens to the decimal point? Turn Light 1 off. Does the voltage approach 0 or 5 V? Turn it back on. Try Heat 2 instead.
2. **Catch a brief change.** Open **Replays**. Each starts a fresh circuit and pauses automatically. Use 02 to compare the second and fifth scans. Amber and blue bars are held light and heat codes; the digit comes from currents. **Log reading** saves the selected scan. **Latest** follows new readings.
3. **Locate the fault.** Compare 03–05. Circle each bad pair. Count the consecutive good pairs between the final `E` and the first number. In 06 select `E`, open the A4 and A5 sample details, then use **Scope** to mark both hold times. Which outage could the sketch miss entirely?
4. **Repair.** In 07, compare the final line in Serial with GPIO and DIS1. Tap the displayed digit to inspect segment g. In **Multimeter → Branch current** measure DIS1G. Predict the current after repair. Rewire while paused and measure again, then Undo. The dashboard starts a new capture at a wiring edit.
5. **Quantify uncertainty.** Expand the dashboard. Can A4 distinguish 495 lx from 500 lx? Use the [lab 29 cell](CircuitBench.ipynb) to predict codes. Export `greenhouse.csv` beside the notebook, run the cell for 04, then replace the file with 07. Which mask bit changes? On a phone, use the file icon next to **Latest**.

### Can a longer delay catch a shorter outage?

1. Start with [fresh wiring](https://dmoliveira.github.io/CircuitBench/?lab=29), 10 lx and 25 °C. Open **Timing**. Each sketch runs on a separate copy. Purple means both switch contacts are open. A4 and A5 mark when each voltage is held. D8 changes after the display writes.
2. **Late** starts 300 µs after 80 ms and lasts 150 µs. Before reading the codes, point to each hold that falls inside the pulse. Which program should report `E`? Now choose **Middle**. Can the longer wait make a sketch miss a fault?
3. **Edge:** open **Exact ticks and sampling order**. The two holds in one sketch coincide with the two applied switch changes. Predict what will happen when you move the opening one tick earlier with **−**. Try it, then undo that increment with **+**.
4. **Log comparison** saves the measured pair for each sketch in Lab 29. Place **Timing JSON** (`sampling.json`) next to the [workbook](CircuitBench.ipynb) and run the lab 29 cell. Explain any difference between requested and applied time.
5. **Replay copy** opens a new project with scan 4 selected. Compare its two readings with ADC and the earlier D8 edges in Logic. Download either `.cbench` to share your wiring, sketch and exact replay. Try opening the experiment on the missing-bar circuit: which part of the result depends on the wiring?

<details>
<summary>Instructor key · scan order, hysteresis and the missing bar</summary>

| Replay | Observed display at consecutive D8 edges | Interpretation |
| --- | --- | --- |
| 01 Sunrise | `C 0 1 2 3 4 5 6 7 8 9` | The ten light references are 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000 lx. Code 961 spans about 490.39–502.47 lx. |
| 02 Heat memory | `C 8 8 8. 8. 8 8` | A5 = 589 at both 32 °C observations. Reaching 620 sets the point; 567 clears it. The point adds 2.899 mA. |
| 03 Lost light | `C 3 E E E E` | Opening DS1.1 removes the ground path. A4 reads 5 V and code 1023 even when the light increases. |
| 04 Reconnected | `C 3 E E C 8.` | Two consecutive good pairs restore a number. The point is on at 35 °C. |
| 05 Interrupted | `C 3 E E C E C 8.` | After one good pair the A5 return opens. Confirmation starts over. |
| 06 Between reads | `C 3 3 E C 3` | The 48–55 ms opening fits between scans. At tick 1,282,227 A4 holds 512. Both inputs rise at 1,283,040. At 1,284,019 A5 holds 1023. Only A5 looks faulty. |
| 07 Missing bar | `C Partial C C C 0.` | The high-pin pattern and UART agree with 04. On the last scan GPIO is `FF`, but the current mask is `BF`. The missing bit is g. |

**Repair:** W7 is absent. D5 is high, d14 floats, and DIS1G carries 0 mA. Connect D5 to a8 via **Wire → By name**. The segment now draws `3 V / (25 + 1000 + 10) Ω ≈ 2.899 mA`; the display changes from `0.` to `8.` without executing another instruction. The isolated `C` patterns in 07 can also be an `E` missing g. A plausible glyph alone is weak evidence.

**Timing key · default circuit.** The original holds are **112 µs** apart. The extra `delayMicroseconds(160)` in [GreenhouseGap](../fixtures/firmware/GreenhouseGap/GreenhouseGap.ino) widens the measured gap to **272 µs**. Earlier scans also execute this delay; the fourth A4 hold moves from 139.1875 to 147.8125 µs after 80 ms. Neither sketch is always better.

| Pulse | Requested interval after 80 ms (µs) | Original A4 / A5 | With wait A4 / A5 |
| --- | ---: | ---: | ---: |
| Early | 100–200 | 1023 / 512 | 1023 / 512 |
| Middle | 190–290 | 512 / 1023 | 512 / 512 |
| Late | 300–450 | 512 / 512 | 512 / 1023 |
| Wide | 100–450 | 1023 / 1023 | 1023 / 1023 |
| Edge | 139.125–251.125 | 512 / 1023 | 1023 / 512 |

At **Edge**, both changes in the original sketch arrive one tick late. The holds at ticks 1,282,227 and 1,284,019 read the **previous** contact state. The scope shows the **last** voltage at each tick, so use the ADC readings here. Moving the pulse one tick earlier gives 1023 / 512 in both sketches. In **Late** the original D8 update occurs inside the pulse even though both holds missed it.

**Graduate extension:** Compare the [two emulator traces](../evidence/#cycle-24--greenhouse-dashboard) for 06. Mark the opening at tick 1,283,040 on both timelines. Would matching ADC code bins alone make the alarms agree? Predict the result if the opening were 40 µs earlier, then check the separate control. Distinguish voltage quantisation, acquisition time and the later D8 update.

</details>

## Interrupt practical

**[28 · Polling vs interrupts](https://dmoliveira.github.io/CircuitBench/?lab=28)** · [Six replays](https://dmoliveira.github.io/CircuitBench/?lab=28#notebook) · [Print the two traces](images/interrupts.webp) · [Circuit and pin map](models.md#busyturns)

**Question:** if a knob is in the same position at two readings, can you be sure it never moved? Start with a single click in [lab 27](#encoder-practical) if the two-bit sequence is new. Here one Uno counts the same turn twice. Red reports the loop, green the interrupt service routine (ISR). Four signed steps make a click.

1. **Predict.** Draw `11 → 01 → 00 → 10 → 11` with changes 4 ms apart. Circle the states a loop might see if it waits 18 ms. What would a 1 ms wait change?
2. **Measure.** In the notebook, run **01 Busy**. Count D12 transitions (reads), D10 transitions (loop saw a new state) and D11 transitions (ISR saw a new state). Use **Log reading** on the first change. Repeat with **Replays → 02 Quick**. Each replay starts from reset and keeps the worksheet. To set the delay by hand, open a fresh circuit, close only DS1.1, press **Step 1 ms**, then **CW**.
3. **Explain.** In 02, select `#1 · 11 → 01`. Open **Logic** beside each method in turn. Record both cursor separations. Why does the polling delay vary across the four changes? Are the D12 intervals exactly 1 ms?
4. **Modify.** In **03 Skip** and **04 Alias** write down A:B at each D12 toggle. Compare with the full sequence in **Encoder → Raw**. Which trial loses direction without reporting a skip? In **05 Bounce** compare marker counts with the final signed totals.
5. **Repair.** Compare 02 with **06 Dark LED**. Use **Multimeter → Branch current** on LED2. Is D9 high? Measure the two sides of column 16 against ground. Find one jumper that restores the green lamp while paused, then Undo to verify the diagnosis.

<details>
<summary>Instructor key · measured readings and a timing investigation</summary>

| Replay | D12 reads | D10 / D11 markers | Final Serial | Explanation |
| --- | ---: | ---: | --- | --- |
| 01 Busy | 2 | 0 / 4 | `P 0 I 4` | Both reads see `11`. The whole click fits between them. |
| 02 Quick | 31 | 4 / 4 | `P 4 I 4` | Every phase survives long enough for the loop to sample it. |
| 03 Skip | 4 | 3 / 4 | `P 2 I 4 X 1/0` | `11 → 01 → 10 → 11`. The middle jump changes both bits; only two steps have known direction. |
| 04 Alias | 5 | 4 / 12 | `P -4 I 12` | `11 → 10 → 00 → 01 → 11`. Moving +3 around a ring of four looks like −1. |
| 05 Bounce | 31 | 4 / 20 | `P 4 I 4` | Extra forward and backward steps cancel here. Neither algorithm debounces the input. |
| 06 Dark LED | 31 | 4 / 4 | `P 4 I 4` | D9 reaches 5 V unloaded. W8 is missing. Connect `e16` to `f16` across the trench. |

![Measured D12 read markers around a missed click, four ISR markers, four quick polls and the reversed sequence at a 12 ms setting](images/interrupts.webp)

**Check with numbers.** In 02 the first change is at tick 80,000. D11 follows at 80,082 and D10 at 84,854: **5.125 µs** and **303.375 µs**. D12 spacings range from **1.013375 to 1.20925 ms** because the loop also reads the port, processes counts and sometimes prints. The arrows above show levels at D12; the sketch reads the port shortly before toggling D12. Both LEDs light in 04 because both counts have an odd number of whole clicks in magnitude. In 06 the resistor side of the gap floats. After the repair LED2 draws **2.029 mA** and D9 falls to **4.949 V**. Undo returns the current to zero.

**Timing investigation.** Export `interrupts.csv` and put it next to the [Jupyter notebook](CircuitBench.ipynb). Run the lab 28 cell for 02 and 05. A marker measures a response through the handler, including any wait. In the [simavr comparison](../evidence/#cycle-21--polling-vs-interrupts), find the fifth edge of 05 in `simavr.levels` (skip the baseline). Which vector was running? Use the ticks in `simavr.vectors` and `simavr.signals.D11` to split the 158-tick delay into **80 ticks before INT0** and **78 ticks from INT0 to the marker**. In CircuitBench that same edge took 82 ticks in total. Why might transmitting text change the result?

</details>

## Encoder practical

**[27 · Rotary encoder](https://dmoliveira.github.io/CircuitBench/?lab=27)** · [Notebook](https://dmoliveira.github.io/CircuitBench/?lab=27#notebook) · [Print the trace](images/encoder.webp) · [Circuit and timing](models.md#cb-q24-rotary-encoder)

**Question:** the shaft ends a click with both switches open, just as it started. How could the Uno know which way it moved?

1. **Predict without power.** Open **Multimeter**. The tips start at A and COM. Tap **+¼** in the guide and check continuity. Undo. Which contact should close first in the opposite direction?
2. **Walk a click.** Choose **Guided**, press **Step 1 ms**, then open **Encoder**. Tap **+¼** four times. After each press record both wire levels, the LED and the last line in Serial. On a phone open the guide at the top right for quarter-steps, then close it to see the trace. What does one full turn of 24 clicks do to the pointer and the count?
3. **Count the bounces.** Reopen the lab from the examples menu for a clean recording. Step once, check **Bounce** and tap **CW** (clockwise). Compare **Raw** and **1 ms stable**. In the stable view select the first transition and change the graph from **20 ms** to **2 ms**. Why are there several jumps on the wire but only one marker? **Log reading** saves that marker to your predictions.
4. **Investigate a fault.** Use **Inspect ENC1 → Swap D2 and D3**. Make the same turn. Compare the sign in Serial and the order at D2/D3 with the order at **e8/e12**. The decoder menus change probes without modifying the circuit. Undo swaps the plugs back. A fresh boot clears the sketch's counter.
5. **Extend.** Disconnect W1, W2 or W3 in separate trials. With power off, use **Wire → By name** to join b8 to b12 for a fourth trial. Start each with the knob at a full click. Record one turn in each and give a partner a trace without the wire names. Which faults can they distinguish from the pins alone?

<details>
<summary>Instructor key · measurements and fault signatures</summary>

With the board off, A to COM changes from **Open** to **0.100 Ω**. Closed with power on, `5 V / (30 kΩ + 0.1 Ω) ≈ 166.67 µA` flows through the contact and the drop is **16.667 µV**. Both grounded switches draw that current independently. After boot, A is on amber D2 and B on blue D3. Count consecutive changes, rather than the number of high levels.

| One clockwise click | Levels at D2:D3, stable only | Sketch output after `READY 0` |
| --- | --- | --- |
| Original | `11 → 01 → 00 → 10 → 11` | `CW 1` · LED 2.899 mA |
| Signal wires swapped | `11 → 10 → 00 → 01 → 11` | `CCW -1` from reset, `CCW 0` after the first CW |
| W1 open | `11 → 10 → 11` | No new line |
| W2 open | `11 → 01 → 11` | No new line |
| W3 open | `11` | No new line; indistinguishable from no motion at the pins |
| b8 joined to b12 | `11 → 00 → 11` | Two `SKIP` lines; the order is unknowable |

![Measured A and B, first closure enlarged, stable sequence and firmware result](images/encoder.webp)

With bounce enabled, the **first** clockwise click produces 20 changes. A naïve counter on falling A edges reports five clicks. Summing all 20 signed increments still gives +4 quarter-steps. The stable decoder marks 5.6, 9.6, 13.6 and 17.6 ms in the standard stepped run; the fourth marker becomes knowable at 18.6 ms. The sketch changes D8 at **18.6115 ms**. The decoder timestamps wire changes; the CPU polls, waits and executes instructions. After 24 clockwise clicks, the pointer returns to 0° and Serial reads `CW 24`.

**Data exercise.** Save `encoder.csv` next to the [Jupyter notebook](CircuitBench.ipynb), run the lab 27 cell and repeat with the other filter. It recomputes direction from the pairs and checks each sum. For the first bounce, the timestamps span 9,599 ticks (599.9375 µs) rather than exactly 9,600: input changes wait for the next instruction boundary. [Raw records in both simulators](../evidence/#cycle-20--rotary-encoder)

</details>

## Display practical

**[26 · Seven-segment display](https://dmoliveira.github.io/CircuitBench/?lab=26)** Start with a paper 8. Cover one stroke to leave 0. Can a controller with no feedback from the individual LEDs tell the difference?

### Pair challenge

[Open the challenge](https://dmoliveira.github.io/CircuitBench/?lab=26#notebook) · [Classroom pack (ZIP)](https://github.com/dmoliveira/CircuitBench/releases/download/lab-26/CircuitBench-Lab26-Classroom.zip) · [Print worksheet and key (PDF)](https://github.com/dmoliveira/CircuitBench/releases/download/lab-26/CircuitBench-Lab26.pdf)

* **Before class:** print page 1 for students; page 2 is the key. For offline use, load the bench online once in each browser and let it cache the app. Download the ZIP separately if you want to distribute individual projects.
* **In pairs:** choose **01 Reference** in the notebook. The Uno boots, the dial moves to 1, F and 8, and the switch closes and opens. After 441 ms of simulated time the bench pauses. Log the last Serial line and the g current. Return to **Notebook** for **02 Find the fault**. Have students swap roles and repeat with **03** and **04**. Each replay uses a fresh circuit. Notes are shared across the four runs, so label readings by case.
* **From the ZIP:** extract once, open the folder menu, **Import .cbench** and choose one project. Use **Replay from reset** to reproduce the controls. **Run** lets students operate them manually. See [sharing and replay](projects.md#share-a-display-fault).
* **Python extension:** put the current [Jupyter notebook](CircuitBench.ipynb) beside the extracted `traces/` folder. The lab 26 cell compares both pairs, checks the firmware hash, stop time, ADC, Serial and electrical timestamps, and reconstructs the final glyphs from the measured currents. For the original notebook bundled in the ZIP, copy a single trace to `circuitbench.json` beside it.

To adapt the pack, edit the [printable worksheet](classroom/display/worksheet.html) and [student instructions](classroom/display/start.txt), then [rebuild from the replay definitions](../evidence/README.md#cycle-19--classroom-replays).

<details>
<summary>Instructor key · both faults</summary>

The firmware sends the same commands within each pair. In 02 and 04, D5 is disconnected from R7. **Wire → By name → D5 to a8** restores the missing path. Confirm **0 → 8**, **0 → 2.899 mA** in g and a 2.899 mA increase in total current. Undo the repair, then explain why d14 floats even though D5 measures a definite voltage. Compare the sign of the driver's current on 01 and 03.

</details>

### Build the fault by hand

![The same firmware command with the middle bar connected and disconnected](images/display.webp)

1. **Predict.** Run with S1 open. In the guide try `1`, `F`, then `8`. Count 2, 4 and 7 bars. Each has its own 1 kΩ resistor. Including the driver and LED slope, one draws `(5 − 2)/(25 + 1000 + 10) = 2.899 mA`. Expect **5.797**, **11.594** and **20.290 mA** in total. Close S1 to add one more LED, then reopen it.
2. **Trace a bar.** At `8`, log the serial line `CC 8 mask 7F` in the worksheet. Tap DIS1, then **g**. Pin 10 at d14 reads **2.029 V**. The D5 output reads **4.928 V**. Across R7 the difference is **2.899 V**. Compare **Multimeter → Branch current** for `DIS1 · g`, R7 and the D5 driver. Current is negative into a pin that supplies the load.
3. **Find the fault.** Select **Inspect W7 → Disconnect wire**. The edit pauses the simulation. D5 now reads 5 V with no load. On **Voltage**, d14 is floating. On **Branch current**, g reads **0.000 mA**. The six outer bars draw **17.391 mA**. Log the second observation alongside Serial and explain why the command still says 8. **Undo** restores the path.
4. **Reverse the common.** Select DIS1 and set **Common terminal → Anode (+)**. The old ground connection gives a dark display. In the inspector choose **Move W9 to i2 · 5 V**, then **Run**. W10 lets A5 sense the new polarity. Expect `CA 8 mask 7F`, d14 at **2.971 V**, and **+2.899 mA** into D5. The current from pin 8 to pin 10 is positive. Why does a low output now light the LED?
5. **Extend.** Open Logic and expand the instrument. Channels follow a, b, c, d, e, f, g, dp. Try changing between `1` and `E`. The pins change in sequence, so look for intermediate patterns. Export trace JSON after the digit settles and use the [Python worksheet](CircuitBench.ipynb) to reconstruct the pattern from currents alone.

**For a new circuit:** search Components for `7-segment`. On the blank bench use **By name** and `g14` to place pin 1. The point marks the lower right. Verify continuity between d16 and g16 with power off. [Pin table](models.md#cb-7-display) · [Handout script](../tools/display-chart.mjs) · [Reference data](../evidence/display.jsonl)

## Multimeter practical

### Does a meter change the voltage?

1. Start [05 · Voltage divider](https://dmoliveira.github.io/CircuitBench/?lab=5) in Guided mode. With power off, the supply is disconnected. The meter sees only R2 between A0 and ground: **10.000 kΩ**. Choose **Below half**, **Half** or **Above half** in Lab guide. In Guided mode this advances the Uno by 1 ms. Which part of the circuit sets A0?
2. Tap the R1 reading under **Now**. Follow the arrow on the meter from the supply towards A0. Reverse the arrow. Which changed: the circuit or the sign? Tap A0 in the guide to return to the voltage measurement.
3. Choose **Add R3**. The clock stays paused. Compare both columns and choose **Log pair**. Or start [06 · Load the divider](https://dmoliveira.github.io/CircuitBench/?lab=6) at **5.000 kΩ**, predict, then **Remove R3**. The left column always shows the circuit without R3. **Earlier** means a measurement from this run. If you change R1 or R2, take a new pair.
4. For a hand-in, open **Notebook → One-page result → Capture both loads** with both slots empty. A and B can share the same tick but have different wiring IDs. Explain the difference before printing. Capture or log the comparison before resetting the power.

![A0 drops from 2.500 to 1.667 V. R1 supplies more current, split between the two lower resistors.](images/divider.svg)

**Follow the current.** R2 and R3 in parallel give 5 kΩ. The source now sees 15 kΩ instead of 20 kΩ. R1 supplies **333.33 µA**; R2 and R3 each carry **166.67 µA**. Why does their displayed sum give 333.34 µA? Check Kirchhoff’s current law with the unrounded currents in the [Python notebook](CircuitBench.ipynb).

**Catch an old conversion.** In Lab 05, choose **Export trace JSON** immediately after **Add R3**. Save it beside the workbook as `divider-edited.json`. The voltage changed at tick 16,000. The ADC still holds **2.500 V → 512** from tick 3,260. The guide waits for a new sample. Run until it shows **1.666667 V → 341**, then pause. The [sketch](../fixtures/firmware/ReadA0/ReadA0.ino) waits 50 ms between reads.

**Model a real input.** The built-in voltage probe is ideal. Use R3 to represent a meter's finite input resistance across R2. Try the presets, running until a new **ADC hold** appears after each edit. Pause and export the final trace as `divider-sweep.json` without powering off. The Lab 06 cell recovers each load from its measured voltage and current, then matches conversions to the circuit in effect at the hold tick.

![Measured A0, R1 current and ADC code at five input resistances](images/divider-loads.svg)

**Derive the loading error.** Looking into A0, the open-circuit voltage is 2.5 V. To find the Thévenin resistance, replace the ideal voltage source with a short: `Rout = R1 ∥ R2 = 5 kΩ`. This differs from disconnecting the source for the unpowered meter. With R3 connected, `A0 = 2.5 × R3 / (Rout + R3)`. A 10 MΩ input draws **249.88 nA**, lowering A0 by only **1.249 mV**. The ideal divider sits exactly on the boundary of code 512. Any small downward change crosses that boundary even though one whole count spans 4.883 mV.

### Follow a closed contact

**[18 · A closed contact](https://dmoliveira.github.io/CircuitBench/?lab=18)** Set the red tip to e9, black to f9. With both poles open, expect **Open** unpowered and 5.000 V powered. Close DS1.1 only. Its finite contact drops 16.667 µV. Swap tips to reverse the sign. **Reset and power off** leaves the switch closed: 0.100 Ω, within the 30 Ω continuity threshold. Then open DS1.1 and close DS1.2. Can students find the alternate 30,000.1 Ω path?

## Bridge practical

**[20 · Wheatstone bridge worksheet](https://dmoliveira.github.io/CircuitBench/?lab=20#notebook)** Ask for three predictions: the resistance between d15 and g15 with the supply removed, the voltage between them with power on and S1 open, and the direction of current after closing S1. The amber jumper goes to A0, blue to A1. The meter spans R5, the vertical resistor across the centre trench.

1. **Find the parallel paths.** With S1 open, tap **Power off · A0 ↔ A1**, then **Log reading**. Trace a path from d15 to g15 through R1 and R3. Find another through R2 and R4. Why does the meter read half the value marked on R5?
2. **Compare reference points.** In Lab guide choose **A0 higher**, **Equal** or **A1 higher** to step once. Tap each coloured bar. Check where the red and black tips landed. Tap **A0 − A1**. What changed when the black lead moved from GND to g15? Choose **Log bridge**.
3. **Change one thing.** In **Notebook → One-page result**, capture **Bridge · A0 − A1** as A. Return to the lab, close S1 and capture B. Both readings have the same tick and circuit ID. Compare the switch positions, voltages and R5 currents.
4. **Reverse the reference.** Tap **R5 · A0 → A1**, then **Reverse current direction** on the meter. Compare **Log reading** with **Log bridge**. The meter records your chosen arrow; the guide always reports A0 → A1.
5. **Unload the bridge.** Leave S1 closed. Compare **1 kΩ**, **2 kΩ** and **Lift R5** under **Explain balance**. Tap **A0 − A1** again. Export trace JSON before resetting. **Undo** restores the previous load. **Reset and power off** keeps the switch closed for another resistance check.

![Bench and three measured states of the bridge](images/meter.webp)

**Answer key.** With S1 open the meter sees `1 kΩ ∥ 2 kΩ ∥ 2 kΩ = 500 Ω`. Applying 5 V balances the two dividers at 2.500 V each. Both ends of R5 are above ground, but there is no voltage across it and its current is zero. Lift R5 at balance and the voltage stays zero. Now **No branch** means there is no resistor current to measure.

**Catch the old sample.** Closing S1 changes the electrical network immediately. The bridge shows **2.273 V** at A0 while the ADC still holds **2.500 V → 512** from tick **3,260**. The [sketch](../fixtures/firmware/ReadA0/ReadA0.ino) samples A0 only. Run long enough to see a fresh complete line in Serial for each load before comparing with the last column.

| S1 closed | Power off, d15 ↔ g15 | A0 | A1 | A0 − A1 | R5 current, d15 → g15 | A0 serial code |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| R5 = 1 kΩ | 461.54 Ω | 2.273 V | 1.818 V | 0.455 V | 454.51 µA | 465 |
| R5 = 2 kΩ | 600.00 Ω | 2.353 V | 1.765 V | 0.588 V | 294.10 µA | 481 |
| R5 removed | 857.15 Ω | 2.500 V | 1.667 V | 0.833 V | No branch | 512 |

**Derive it.** Set `r = R4 ∥ (R6 + 0.1 Ω)` for the closed switch. The open-circuit difference is `Voc = 2.5 V − 5 V × r / (R3 + r)`. With the ideal 5 V source replaced by a short, `Rth = (R1 ∥ R2) + (R3 ∥ r) = 833.34 Ω`. Then `I5 = Voc / (Rth + R5)`. The unpowered meter **disconnects** the supply, giving **857.15 Ω** with R5 removed. [Compare both with ngspice](../tools/bridge.ts).

**Recover the source from two measurements.** Save your export or the [seven-state example](../evidence/bridge-balance.json) as `bridge-balance.json` beside the [workbook](CircuitBench.ipynb). Each loaded point obeys `A0 − A1 = Voc − I5 × Rth`. Use the slope and intercept to estimate Rth and Voc before looking at the lifted reading. The cell checks both current sums, keeps same-tick changes in order and uses unrounded measurements. Why can't you recover the value of R5 from the balanced readings alone?

## From a gesture to an ADC code

1. Open [07 · Analogue input](https://dmoliveira.github.io/CircuitBench/?lab=7) in Guided mode. On a phone, open the right panel beside **Camera view**. Predict the code at halfway. Step **1 ms**, then choose **75** under **RV1 · Wiper**.
2. **A0 now** has already risen to **3.750000 V**, but the paused CPU has not sampled that setting. The ADC instrument still has code **512**, labelled **Before last change**. **Log sample** in the guide waits for new evidence.
3. Choose **Run**. Once **ADC hold** shows **3.750000 V → 768**, choose **Log sample**. Check the setting, voltage, code, reference and hold tick in **Notebook**. **See bits** opens the ADC instrument: 512 + 256 = 768. The [sketch](../fixtures/firmware/ReadA0/ReadA0.ino) prints each reading and waits 50 ms, so Serial can lag the live voltage.
4. Choose each preset in turn. Wait for the held value and log it before changing the setting. Try an intermediate value by dragging the centre of RV1 up or right. With the dial focused, use arrows for single steps or Home/End for the limits. Escape during a drag restores the setting; earlier samples stay in the trace.

| Input | From left to right in Lab guide | Held A0, V | ADC code |
| --- | --- | --- | --- |
| [07 · RV1](https://dmoliveira.github.io/CircuitBench/?lab=7) | 0, 25, 50, 75, 100 % | 0.000500, 1.250000, 2.500000, 3.750000, 4.999500 | 0, 256, 512, 768, 1023 |
| [14 · LDR1](https://dmoliveira.github.io/CircuitBench/?lab=14) | 1, 10, 100, 1000 lx | 0.831688, 2.500000, 4.168312, 4.808567 | 170, 512, 853, 984 |
| [15 · NTC1](https://dmoliveira.github.io/CircuitBench/?lab=15) | −20, 0, 25, 50, 100 °C | 0.433333, 1.146247, 2.500000, 3.679668, 4.673981 | 88, 234, 512, 753, 957 |

**Why does 100% stop short of 5 V?** Neither track segment can drop below 1 Ω in this model. At the top of the 10 kΩ dial, A0 is `5 × 10000 / 10001` V. The live display rounds this to **5.00 V**. The ADC uses the unrounded voltage: `floor(1024 × A0 / 5)` limited to 0…1023. Export `adc.csv` for the full precision.

**Two sensor challenges.** Lab 14 uses a logarithmic finger sweep for finer control at low light. Which tenfold increase in illumination gives the smallest change in code? For Lab 15 compare 0 → 25 °C with 25 → 50 °C. Why does the same temperature increment give a different voltage increment? Ask for a prediction before changing the setting.

**Check a sweep in Python.** Pause, choose **See bits → Export ADC CSV** and save `adc.csv` beside the [workbook](CircuitBench.ipynb) as `lab07.csv`, `lab14.csv`, `lab15.csv` or `lab18.csv`. Run that lesson’s cell. Match **hold tick** in each logged note with the first column of the printed readings from the same run. More than one conversion can occur at one setting. If a tick is missing, check whether it has already left the 512-sample history. The calculation skips floating inputs. In Lab 15, compare the temperature inferred from the held voltage with the wider interval implied by the ten-bit code alone.

Measured examples: [Wiper](images/sweep-07.svg) · [Light](images/sweep-14.svg) · [Temperature](images/sweep-15.svg) · [Switches](images/sweep-18.svg) · [Recreate all four from the offline bench](../tools/sweeps.mjs).

## ESP32-C3 dial practical

**Question:** A student says “4095 means the voltage is exactly 2.5 V.” What measurement would settle the question?

1. Open [30 · C3 ADC saturation](https://dmoliveira.github.io/CircuitBench/?lab=30). In **Lab guide**, choose **50** and **Step 12 ms**. Compare **IO0 now** with **Sample**. Choose **75** while paused. The voltage changes immediately; **Log sample** waits until the sketch reads IO0 again. Step and log.
2. Choose **76**, step and log. Open **Notebook → One-page result** and **Capture A**. Return to the lab and repeat at **100** for B. Compare both teaching ticks, voltages and raw codes. Use **See bits → Mark sample** to check the voltage on the scope. On short phones, use **Dial** in ADC to return to the controls.
3. Compare with [07 · Analogue input](https://dmoliveira.github.io/CircuitBench/?lab=7). At 50% the Uno reads 512 from 2.5 V. Why is the C3 code 2703 rather than 2048? The Uno’s 5 V rail also sets its ADC reference. On this C3 model the rail is 3.3 V but the [ideal ADC range](models.md#esp32-c3-teaching-adc) ends at 2.5 V.

| RV1 | IO0, V | 12-bit raw | Above range? |
|---:|---:|---:|:---|
| 0% | 0.000330 | 0 | No |
| 25% | 0.825000 | 1351 | No |
| 50% | 1.650000 | 2703 | No |
| 75% | 2.475000 | 4055 | No |
| 76% | 2.508000 | 4095 | Yes |
| 100% | 3.299670 | 4095 | Yes |

**Load the wiper.** On the Lab 30 starter choose **Resistor → By name**. Enter `g14` as the start socket. With the default orientation the other lead lands at `g20`, on the ground clip. Place it, type `10k` in **Resistance · Ω** and press Enter. At 50% the two 5 kΩ track segments now have a 10 kΩ resistor across the lower one. Use the parallel resistance to predict **1.32 V → 2162**. For finer settings select **RV1 · Wiper**, move its slider with the arrow keys and return to **Lab guide** to step. Try 85% (4076) and 86% (4095). [See both curves](images/c3-adc.svg).

**Three short sketches.** In **Code → Examples**, try **Sample only**. Does a read put anything in Serial? Apply **Raw and bit** and run. Set 0% then 50%; repeat from 100%. Leave time for several pairs at each setting. With 1.65 V on IO0, the raw code is 2703 both times but the digital input is `X`. This model’s `digitalRead` keeps the last definite bit, 0 or 1. The reads are sequential, so compare settled pairs. **Restore example** loads **Raw code** again.

**Check the evidence.** In ADC choose **Export ADC CSV**. Save `adc.csv` as `lab30.csv` beside the [workbook](CircuitBench.ipynb). Match each **Teaching tick** in your notes to the corresponding row. One 12 ms step can cover two readings. Disconnect W3 in Schematic, then step again. The sketch can print the previous number even though IO0 is floating. Which fields distinguish this from a real sample? Check the `fallback` flag and blank `input_V`. Undo the wire removal and step to recover.

## ESP32-C3 PWM practical

**[31 · C3 LEDC dimmer](https://dmoliveira.github.io/CircuitBench/?lab=31) · 10 minutes.** At half duty, will a single reading on IO4 show 1.65 V? Have students draw one millisecond of the waveform first. The starter uses a 3.3 V teaching board, a 1 kΩ resistor and a red LED.

1. **Watch a pulse.** In **Lab guide** (on phones, **PWM**) choose **Step 8 ms**. Note **IO4 now**, **IO4 mean** and **LED1 mean**. Choose **Next edge**, then **Log PWM**. The instantaneous voltage has fallen to zero. The mean still describes the last complete cycle. Step to the next edge again. Choose **Mark cycle** and check the channel 2 mean between the scope cursors.
2. **Explain half duty.** The simulated output and LED add 25 Ω and 10 Ω to R1; the red LED has a 2 V knee. While high, the current is `(3.3 − 2) / 1035 = 1.256 mA`. The loaded high voltage is `3.3 − 25 × 0.001256 = 3.269 V`. At 50% duty, each mean is half its high value. The LED is drawing pulses of current, even when the display looks steady.
3. **Find the limit.** Each new preset loads a 1 kHz sketch and powers off. Step 8 ms again. Compare codes 254 and 255. For 254, the guide shows **High 992.1875 µs · Low 7.8125 µs**. Check the low interval yourself: choose **Next edge → Log PWM** twice and subtract the two stop ticks in the notes. Divide the difference of 125 ticks by 16 ticks per microsecond. Code 255 holds IO4 high. **Mark level** then selects a 1 ms observation, with no measured period.

| 8-bit code | Observed high time | Mean IO4 | Mean LED1 |
|---:|---:|---:|---:|
| 0 | Steady low | 0.000 V | 0.000 mA |
| 64 | 250 µs | 0.817 V | 0.314 mA |
| 128 | 500 µs | 1.634 V | 0.628 mA |
| 192 | 750 µs | 2.451 V | 0.942 mA |
| 254 | 992.1875 µs | 3.243 V | 1.246 mA |
| 255 | Steady high | 3.269 V | 1.256 mA |

**Compare two frequencies.** Return to 128, step 8 ms, then choose **Notebook → One-page result → Capture A**. In **Code → Examples**, apply **Fast pulses**. Step 8 ms and capture B. The new setting is code 8 at 4 bits and 2 kHz. Both pulses occupy half the available counts. Check that both the high time and period halve, but the mean current stays at 0.628 mA. The two firmware IDs should differ and the circuit IDs should match. **Two levels** instead changes the pulse width: two successive 8 ms steps give 25% then 75%.

**Test the return path.** Restore the starter. Disconnect W2 in **Schematic** and step 8 ms. The same 1 kHz pulse now peaks at 3.300 V and averages 1.650 V, but LED1 draws zero current. Undo, step and compare. For a [workbook](CircuitBench.ipynb) investigation, download trace JSON at each pause and name the files `lab31-half.json`, `lab31-fast.json` and `lab31-open.json`. The cell reconstructs a held signal from the events, so a new level at the right cursor contributes zero time to the interval.

**Extension.** Set `ledcAttach(4, 2000, 8);` and `ledcWrite(4, 254);`. One period is 8000 teaching ticks. The requested high time of 7937.5 ticks rounds up to 7938. Predict the mean voltage difference from that half tick and compare with the [independent pulse source](../evidence/c3-ledc.csv). The [teaching conventions](models.md#esp32-c3-teaching-pwm) define event order and rounding for this simulation.

## ESP32-C3 serial practical

**[32 · C3 serial bytes](https://dmoliveira.github.io/CircuitBench/?lab=32) · 8 minutes.** Ask students how many bytes it takes to print the two symbols `é💡` and start a new line. No external wiring is needed. The board sends output only.

1. Choose **Step 1 ms**. In **Lab guide** (on phones, **Byte guide**) choose **Earlier**. Tap `9f`, then press `↑` or `↓` in **Timing**. The selected byte moves, but the Unicode number `U+1F4A1` stays the same across four bytes. The two bytes before them encode `é` (`U+00E9`).
2. Find `0d` and `0a`. Carriage return (CR, decimal 13) and line feed (LF, decimal 10) are invisible in **Text**. In **Hex** the two lines each occupy eight bytes. In the guide, choose **Log line** for each or **Notebook → One-page result → Capture both lines**.
3. Compare the [four calls](images/c3-print.svg) in **Code**. The first line has events at ticks 160, 3360 and 9760. Subtract the first tick from the last: `9760 − 160 = 9600`. The second line arrives together at tick 12960. Its span is zero because we measure print events. To examine a UART frame, use [Uno echo](#serial-practical).
4. Apply each of the other **Code → Examples** sketches and step 1 ms. Ask which bytes changed before opening the guide. The table includes line endings.

| Sketch | Earlier | Latest | What changed? |
|---|---|---|---|
| Split message | `c3 a9 f0 9f 92 a1 0d 0a` | `c3 a9 f0 9f 92 a1 0d 0a` | Three calls instead of one |
| Line endings | `e7 81 af 0a` | `e7 81 af 0d 0a` | Both say `灯`; `println` adds CR before LF |
| Text vs byte | `36 35 0d 0a` | `41 0d 0a` | Decimal digits `65` versus the byte for `A` |

**Extension.** Replace both 65s with 97. Predict `39 37` versus `61`, then check. Try `Serial.write(255);` followed by `Serial.println();`. A lone `ff` cannot form a UTF-8 code point. **Timing** preserves the raw byte, and the guide leaves the text count undefined. A replacement symbol in **Text** cannot identify the original byte.

**Analyse the downloads.** Save **Export trace JSON** for the three examples as `lab32-split.json`, `lab32-endings.json` and `lab32-raw.json` beside the [workbook](CircuitBench.ipynb). The cell groups bytes through LF and counts distinct ticks per line. It checks the starter's exact sequence independently. For another check, compare the [compiled PrintC3 output](../evidence/c3-print.json) starting after the `CB32:BEGIN` line. Those bytes come from an Arduino-ESP32 build; the [teaching schedule](models.md#esp32-c3-teaching-prints) is specific to the simulator.

## RC charging practical

**[12 · RC time constant](https://dmoliveira.github.io/CircuitBench/?lab=12) · 10 minutes.** Start in Guided mode with 1 kΩ feeding C1 from 5 V. A0 measures the voltage across C1. Ask: *If we double C1, will it take longer to reach the same fraction of the supply? Will the voltage at one time constant change?*

1. **Predict.** The time constant `τ = R × C`. Multiplying ohms by microfarads gives microseconds. For 1 kΩ and 1 µF, τ is 1 ms. The continuous curve `V(t) = 5 × (1 − exp(−t/τ))` reaches about 63.2% of 5 V at τ.
2. **Measure.** Choose **Step to τ → Mark A0**. The amber cursor reads **3.151 V**. The guide keeps six decimals and the tick of the actual solve. It also measures **1.849 mA** through R1 towards A0. Check this with `(5 − 3.151444) / 1000`. On a short phone screen, tap **Reduce instruments**, then reopen **Lab guide and inspector**.
3. **Find the crossing.** Press **+10 µs**. The first recorded voltage at or above **3.160603 V** is at **1.010 ms**. Why does the guide still show 3.151444 V? It keeps the point at τ while the live voltage changes. Choose **Step to 5τ** and **Mark 5τ**: C1 has reached **4.965463 V**, about 99.3% of the supply. **Log point** adds the observed checkpoints to your notes.
4. **Compare.** Choose **Notebook → One-page result**, select the RC measurement and **Capture A**. Return to the bench, choose **2 µF**, then **Step to τ** and **Capture B**. Compare the measured errors and the two wiring IDs. A value edit discharges the capacitor and pauses the CPU. The guide measures elapsed time from that edit; the scope and result ticks still count from power-on.

![Measured simulation: three charges aligned at discharge. A0 reaches the target after 0.510, 1.010 and 2.010 ms respectively.](images/charging.svg)

**Why the gap?** Current starts high and falls as the capacitor charges. Backward Euler uses the current at the end of each step for the whole interval. This adds slightly too little charge. With 1 µF the 10 µs grid gives 100 steps per τ. Doubling C1 gives 200. The error falls from **−9.159 mV** to **−4.589 mV**. Open **Why the difference?** for a second experiment: keep the circuit fixed and calculate what smaller steps would do. The table shows predictions. The [reference run](../evidence/#cycle-37--rc-charging) actually changes the solver step.

**Try your own trace.** On a fresh board, choose **0.5 µF** and repeat **Step to τ → +10 µs → Step to 5τ → Log point** with each preset in ascending order, without powering off. Choose **Export trace JSON** and save `rc-charge.json` beside the [workbook](CircuitBench.ipynb). The Lab 12 cell separates the three discharges, estimates R1 from the voltage drop and current, then uses `C = I × Δt / ΔV` on the second full step. Why does this estimate use the current at the end of the interval? Can you identify the two observations that are not on the 10 µs grid?

**Stretch challenge.** Set R1 to 3,333 Ω and C1 to 1 µF. The first scheduled point after τ = 3.333 ms is at **3.340 ms**. The continuous comparison must use 3.340 ms too: **3.161706 V measured**, **3.164462 V predicted**. Comparing only with the ideal voltage at τ would even give the wrong sign. If the point has left the trace, reset and step again.

## ADC practical

**[22 · ADC sample and hold](https://dmoliveira.github.io/CircuitBench/?lab=22).** Ask students to choose which instant determines `analogRead(A0)`: request, hold, result ready or serial write. In Guided mode, step 1 ms. **Log reading** saves the selected conversion. Tap **Mark hold** and compare the cursor with the live A0 reading. Return to **ADC**, choose **Hold → ready** and zoom to the cursors. Step another four milliseconds to see the first complete line in Serial.

![Two measured capacitor voltages and their ADC words](images/acquisition.webp)

| C1 | Held at 203.75 µs | At result ready | Increase | At 1 ms | First line |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 µF | 0.917587 V | 1.274478 V | 0.356891 V | 3.151444 V | 187 |
| 2 µF | 0.483155 V | 0.685595 V | 0.202440 V | 1.963566 V | 98 |

For the second run, open **Schematic**, select **C1** and enter `2` in Capacitance. Press Enter, then **Reset and power off** and reopen **ADC**. A circuit edit discharges the capacitor but does not restart the sketch. The reset is important.

* **Timing.** At 16 MHz with a divider of 128, one ADC clock takes 8 µs. The request at tick 1,486 waits for the next ADC clock edge at 1,531. The first hold is due after 13.5 clocks, at 3,259; the next CPU boundary is 3,260. The result is ready at 4,731, after 25 ADC clocks. The measured hold-to-ready delay is 1,471 ticks or 91.9375 µs. Later conversions need 1.5 clocks to hold and 13 to finish.
* **Quantisation.** One step at 5 V is 4.8828125 mV. The sum beneath the bits shows `128 + 32 + 16 + 8 + 2 + 1 = 187`. Tap bit 7, then bit 6. Why does only one contribute to that sum? Expand the instrument. The dot marks the unrounded input in the highlighted bin. The smallest simulated voltage that gives 188 is 0.91796875 V. Rounding the held voltage to the scope’s 0.918 V **before** converting it can give the wrong code.
* **Independent calculation.** Put a fresh `circuitbench.json` export next to the [notebook](CircuitBench.ipynb). Lab 22 compares the exponential with twenty 10 µs backward-Euler steps and a partial step to the observed tick. The analytic 1 µF voltage gives a different code. Quantisation, integration and instruction timing are three distinct sources of error.
* **Fault exercise.** In [lab 7](https://dmoliveira.github.io/CircuitBench/?lab=7), step once at 50%. In Schematic disconnect W3, then run. A0 floats even though the sketch still prints `512`. Use **ADC** to inspect consecutive conversions. The fallback holds the last valid code on this pin (initially zero). **Undo** the disconnection and run until a valid sample clears the warning. A physical floating input has no guaranteed code.

[Recreate the figure](../tools/acquisition.mjs) · [Clock and input model](models.md#uno-adc) · [Static comparison with simavr](../evidence/#cycle-12--uno-adc-transfer-curve)

## Two switch experiments

**[17 · RGB colour mixer](https://dmoliveira.github.io/CircuitBench/?lab=17).** Ask pairs to identify the switch positions from the current readings with the LED covered. Each colour has a separate light-emitting junction, called a *die*. Each die has a 1 kΩ resistor. Does that mean each takes the same current?

| Close | Pulled low | Output | Branch | Forward knee | Current | Share with all three on |
| --- | --- | --- | --- | ---: | ---: | ---: |
| DS1.1 | D2 | D8 | R1 → Red | 2.0 V | 2.899 mA | 42.9% |
| DS1.2 | D3 | D9 | R2 → Green | 2.9 V | 2.029 mA | 30.0% |
| S1 | D4 | D10 | R3 → Blue | 3.1 V | 1.836 mA | 27.1% |

1. **Compare.** Run with DS1.1 and S1 closed. Choose **Log currents**, then tap **Blue** in the guide. The meter follows the branch from e24 to the common cathode at e22. Compare it with R3. Both carry **1.836 mA**. Blue needs more voltage than red, so its resistor has less voltage across it. Use `(5 V − knee) / (25 Ω driver + 1 kΩ resistor + 10 Ω LED slope)`. Percentages refer to current, not perceived brightness.
2. **Round once.** The displayed red and blue readings add to 4.735 mA. With more digits, `2.898551 + 1.835749 = 4.734300 mA`, so **Total** reads **4.734 mA**. Set R1 to 2 kΩ. Red falls to 1.474 mA, blue stays at 1.836 mA and the total becomes 3.310 mA. Undo the change.
3. **Pause before closing DS1.2.** The contact changes immediately. The [sketch](../fixtures/firmware/ColourMixer/ColourMixer.ino) must run to read it and drive D9. The guide shows the existing currents and asks for a step or run before logging. A **1 ms** step can be enough to light green while the serial line is still in transit. Run until `R=1 G=1 B=1` appears, then pause.
4. **Compare two circuits at one tick.** In **Notebook → One-page result**, select **RGB1 · Total current** and **Capture A**. Return to **Schematic**, select **W10 · GND** and choose **Disconnect wire**. Capture B. The board and firmware match but the wiring IDs differ. All three outputs are still high. The shared cathode floats and **6.763 mA** becomes **0.000 mA**. Shares are undefined at zero total. Undo to restore the current.

[All eight combinations and the open return](images/mixer.svg) · [Animated switch sequence](images/mixer.webp)

**Extension.** Use **Export trace JSON** before and after disconnecting W10. Put `rgb-7.json` and `rgb-open.json` beside the [Python notebook](CircuitBench.ipynb). The Lab 17 cell reads the last electrical state, even if more than one has the same tick. It reports the last complete Serial line separately. With the starter leads, use the conducting branches to recover each resistor and the 25 Ω driver from voltage drops. In [Lab 19](https://dmoliveira.github.io/CircuitBench/?lab=19) compare with the rounded scope readings.

**[18 · Four levels, one pin](https://dmoliveira.github.io/CircuitBench/?lab=18).** Ask students to label four positions by voltage, then to choose three thresholds in ADC counts. Use **Log sample** under the switches. Compare the two contact positions and held code in the notes with the next complete line in Serial. Each closed switch adds conductance `1 / (R + 0.1 Ω)` to the upper arm, while R3 is always 10 kΩ to ground.

| DS1.1 (20 kΩ) | DS1.2 (10 kΩ) | A0 (V) | `ReadA0` code |
| --- | --- | ---: | ---: |
| Open | Open | 0 | 0 |
| Closed | Open | 1.6666611 | 341 |
| Open | Closed | 2.4999875 | 511 |
| Closed | Closed | 2.9999900 | 614 |

The serial sample uses the unrounded voltage. Halfway thresholds leave a worst-case margin of about 51 counts in this nominal model. Set R1 equal to R2: the two single-contact states now coincide. Compare with lab 18 in the [Python notebook](CircuitBench.ipynb). Discuss resistor tolerances and noise before carrying a threshold over to hardware.

## Oscilloscope practical

**[11 · Why 50.2%?](https://dmoliveira.github.io/CircuitBench/?lab=11)** Start with the white dial pointing straight up. Run and pause. Select **D9** below the plot. Tap **High** or **T** to place cursors at the actual transitions. Clear with × or Escape. At 50% the Uno reads 512, and the [sketch](../fixtures/firmware/Dial/Dial.ino) writes 128. Timer1 counts up to 255 and back, with one timer count every 64 CPU ticks. Predict `T = 2 × 255 × 64 / 16 MHz = 2.040 ms`. Duty is `128 / 255`, just above one half.

At both dial stops, let the sketch take a fresh reading before pausing. The flat trace is intentional: the Arduino core handles 0 and 255 as digital levels. There is no measurable period. For a challenge, use the [three-engine captures](../evidence/#cycle-14--timer1-pwm) at 30 mV and 4,970 mV. Find an 8 µs high pulse in the first and an 8 µs **low** pulse in the second. Why might a display with a 10 µs sampling interval miss either pulse?

| RV1 | ADC | High time | Duty |
| ---: | ---: | ---: | ---: |
| 0% | 0 | Steady low | 0% |
| 25% | 256 | 0.512 ms | 25.1% |
| 50% | 512 | 1.024 ms | 50.2% |
| 75% | 768 | 1.536 ms | 75.3% |
| 100% | 1023 | Steady high | 100% |

The endpoints have no measurable switching frequency. At intermediate settings allow a few CPU ticks for the instruction boundary. Challenge: why can a paused LED look bright while the instantaneous current is zero? Compare current integrated over the display frame with a single low sample.

**[12 · Time constant](https://dmoliveira.github.io/CircuitBench/?lab=12)** In Guided mode press **Step 1 ms** once. The shaded four milliseconds are still unobserved. Focus the grid and press **End** to see 3.151 V at A0. **Home → Enter → End** places two cursors, giving Δt and the signed change in voltage. Arrow keys move the latest cursor; hold Shift for one clock tick. The mouse snaps near grid lines and the selected signal's digital edges; hold Alt to bypass snapping.

## GPIO driver practical

**[Lab 19 · Measure a GPIO driver](https://dmoliveira.github.io/CircuitBench/?lab=19)** · Allow ten minutes. Keep the starter wiring. Ask which end of R1 will be at the higher potential, and whether swapping probes will change the brightness of the red LED.

1. **Find a useful measurement.** Leave DS1.1 open and **Step 1 ms**. CH1 reads 0 V, CH2 reads 5 V. D8 is low and no current flows through R1. Why can't we divide those readings to find the high-side output resistance?
2. **Follow the leads.** Close only **DS1.1** and step again. In the guide tap **CH1**. The red tip is at b15 (4.92754 V to ground), black at b21 (2.02899 V). Subtract to get 2.899 V. Tap **CH2** to see the smaller drop from the 5 V rail to D8. On a phone reopen the guide after each close-up. On a keyboard, focus the scope grid and press **End** to inspect the same instant.
3. **Test the prediction.** Choose **Log driver**, then **Swap CH1 leads**. Open **Why does the sign change?** The display now subtracts 4.92754 V from 2.02899 V. The current remains **2.899 mA** towards the LED. Reversing just one pair negates the raw ratio. Reversing both restores its sign. Use **Reset leads** to follow the suggested terminals again.
4. **Measure the effect of rounding.** With the original leads `I = CH1 / R1`, so `Rout = CH2 / I`. Select **470 Ω** and **2 kΩ** in turn. Compare readings while paused. Each substitution is one Undo step. For a hand-in, use **Lab notebook → One-page result → Capture A**, go back, change one variable and **Capture B**. Explain the result before exporting.

![The same resistor marked in both directions and three measurements with the original leads.](images/driver.webp)

| R1 | CH1 | CH2 | Display estimate | Full trace | Bounds from rounding alone |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 470 Ω | 2.792 V | 0.149 V | 25.08 Ω | 25.00 Ω | 24.994–25.171 Ω |
| 1 kΩ | 2.899 V | 0.072 V | 24.84 Ω | 25.00 Ω | 24.659–25.013 Ω |
| 2 kΩ | 2.948 V | 0.037 V | 25.10 Ω | 25.00 Ω | 24.758–25.445 Ω |

**Instructor key.** Each voltage can differ from its display by up to 0.0005 V. For the lower bound, decrease the numerator and increase the denominator by that amount; reverse for the upper bound. At 2 kΩ the smaller current makes CH2 only 37 mV. The same half-digit error is a larger fraction of that drop, so the interval is widest, even though this point estimate is closer to 25 Ω than the 1 kΩ result. These bounds assume exact R1. A physical pin's output resistance also varies with operating conditions.

**Check the raw data.** At 1 kΩ export trace JSON as `driver-normal.json` and, after swapping only CH1, `driver-swap1.json`. Reset the leads and save `driver-470.json` and `driver-2000.json` at the other loads. Run the [Lab 19 Python cell](CircuitBench.ipynb) beside the files. It uses the final held state and actual probe order. For a fault case, disconnect W10 in **Schematic**. D8 is now high at 5 V but lacks a return path. Save `driver-open.json` and explain why the estimate disappears.

## Filter practical

**[23 · PWM low-pass filter](https://dmoliveira.github.io/CircuitBench/?lab=23)** Start in Guided mode at 50% with S1 closed. Ask whether two voltages with equal averages can look different. Try **Step 1 ms**. The dial has been sampled, but D9 has not completed even one period. A blue trace that looks flat this early tells us little about the filter.

1. Choose **Run 25 ms & pause**. The guide compares the last two complete periods after settling. Choose **Log A1 → Mark cycle**. The two cursors enclose the exact period used for the table. Export trace JSON as `filter-a.json` before changing S1.
2. Open **S1**. The previous measurement says **Earlier**. Why is the active row blank even though you can still see a waveform? Choose **Run 115 ms & pause → Log A1 → Mark cycle**. Export `filter-b.json`. Tap **Fit** on A1; the lower label moves from zero to 2.35 V. Restore the scale before comparing wave heights.
3. In **Notebook → One-page result**, start with two empty slots and choose **Capture both filters**. A is closed, B open, even if you tried the open switch first. The two rows need the same dial setting and wiring. Record the trade-off before moving the dial.

For a manual measurement, run for at least 0.12 simulated seconds from reset at each position, pause and tap **T** under D9. **Log reading** saves both channels over that interval. You can also mark a startup cycle this way. Compare it with the guide's settled row.

![Recorded D9 input and both A1 outputs. S1 provides a path around R2.](images/ripple.webp)

| S1 | Effective τ | A1 mean | A1 Vpp | A1 RMS | Continuous-time Vpp |
| --- | ---: | ---: | ---: | ---: | ---: |
| Closed | 1.025 ms | 2.510 V | 2.291 V | 2.601 V | 2.301 V |
| Open | 10.025 ms | 2.510 V | 0.254 V | 2.511 V | 0.254 V |

* **Explain.** Amber is D9; blue is A1 across C1. R1 stays in series. S1 bypasses R2 with a 0.1 Ω path when closed. Include the 25 Ω output driver from lab 19: `τ = (25 Ω + R1 + R2 effective) × C1`. After settling, the net charge gained by C1 over a period is zero, so average series current and average resistor drop are zero. At 50% dial the ideal average is `5 × 128/255 ≈ 2.510 V`. The sketch samples **A0**, the dial, not the filter output. The A1 digital receiver may report `X` even when its voltage is known.
* **Predict.** If `a = exp(−t_high/τ)` and `b = exp(−t_low/τ)`, charging gives `Vmax = 5 − (5 − Vmin)a` and discharging gives `Vmin = b Vmax`. Solve for `Vmax = 5(1 − a)/(1 − ab)`. Compare `Vmax − Vmin` with the scope. The largest difference occurs with the faster filter: the 10 µs integration grid damps its ripple slightly. Allow a millivolt of rounding variation between captured cycles.
* **Modify.** Change RV1 from 50% to 75%. The next `analogRead` can take about 50 ms to arrive. Measure settling from the **change in pulse width**, not the dial gesture. The open circuit around R2 trades smaller ripple for a slower response. An alternative fault: disconnect W4 across the trench. A1 floats, even though C1 still charges. Move CH2 to c18 to find the output again.
* **Check independently.** Place both `filter-*.json` files beside the [Python workbook](CircuitBench.ipynb) and run cell 23. It uses raw event durations. To isolate the AC portion, use `sqrt(RMS² − mean²)` with **unrounded** values. At 50% expect about **682 mV** closed and **73 mV** open. Why is this especially sensitive to rounding with S1 open?
* **Fit τ without reading the part values.** Open **Why wait for two cycles?** Let `v0`, `vh` and `v1` be A1 at the first rise, fall and next rise of D9. Solve the exponential separately for each half: `τ_up = t_high / ln((5 − v0)/(5 − vh))` and `τ_down = t_low / ln(vh/v1)`. Both give about **1.030 ms** closed or **10.030 ms** open. Why are they both about **5 µs** slower than the component calculation? Revisit [backward Euler in Lab 12](https://dmoliveira.github.io/CircuitBench/?lab=12).

[Generate the handout](../tools/ripple.mjs) · [Scope definitions](models.md#time-and-evidence) · [ngspice data](../evidence/filter.csv)

## I2C practical

**[25 · I²C thermometer](https://dmoliveira.github.io/CircuitBench/?lab=25)** Ask two students to draw one shared line. Either can pull it down. A resistor takes it high when both let go. Which student has to let go to hear an answer?

![Matched captures with and without the CB-T thermometer, highlighting the level of SDA on clock nine](images/i2c.webp)

1. **Catch a cold start.** In Guided mode step 1 ms. There is no complete transaction yet. Step again. Tap `0x48 W` and choose **Log reading**. The seven-bit address is `1001000`; appending 0 for write makes `90` hex. Tick **7428** is the ninth rising edge. At this point the Uno has released SDA. U1 pulls it down to **26.455 mV**. Why not exactly 0 V? `I = 5 / (4700 + 25) = 1.0582 mA`. Multiply by 25 Ω.
2. **Find the direction change.** `S 48 W ACK · 00 ACK · Sr 48 R ACK · 80 NACK · P`. The Uno writes the pointer, then repeats START without a STOP. On the third byte tap R/W: SDA is high at tick **17306**, so the wire byte is `91`. Select the final NACK and **Show on logic**. At **22789** both pins release SDA. The Uno wants exactly one byte. The CB-T’s first conversion takes 10 ms, so `80` means WAIT.
3. **Read a negative value.** Return to I²C, choose **Latest**, run beyond 40 simulated ms. `19` hex is 25 decimal. Select **U1 · Set ambient** in the guide, choose **−20** and compare with the next `TEMP` line in Serial. `EC` = 236; subtract 256. Pause, download `i2c.csv` and run the [notebook](CircuitBench.ipynb) beside it. The Python cell rebuilds the bytes and acknowledgements from SDA.
4. **Make the other NACK.** Close S1 only and run again. The sensor now listens at `49` but the Uno calls `48`. SDA stays at **5 V** on the ninth clock. No register byte follows. Close DS1.1 to restore communication. Close DS1.2 to read register `01`: expect `ID CB`, independent of ambient. Verify by changing ambient.
5. **Distinguish three faults.** From a fresh lesson remove U1, step 1 ms and compare tick 7428. Undo and resume. Repeat with only W7 disconnected (no VCC). The two address traces look the same. Now remove R1 instead. The undriven line floats, so Serial reports `BUS LOW` from the firmware input policy. Check Diagnostics for the distinction between `Z` and a true driven zero.

**Extension.** Two targets at the same address can both ACK. If one sends `19` and the other `32`, the controller receives `10` hex, a plausible but false 16 °C. Explain why a normal-looking ACK does not prove there is only one target. [Duplicate-target test](../tests/thermometer.test.ts) · [Pinout and register table](models.md#cb-t-thermometer) · [Handout generator](../tools/i2c-chart.mjs) · [Reference capture](../evidence/#cycle-17--wire-level-i2c)

## SPI practical

**[24 · SPI shift register](https://dmoliveira.github.io/CircuitBench/?lab=24)** The Uno is the controller. Give each student eight spaces on a strip of paper. Write `10010110` in the spaces, slide one bit off the left and enter one bit of `10100110` at the right. Repeat eight times. What is in the register? Which bits did the Uno read?

![Four measured SPI signals with dots on the sample edges and arrows joining a sent byte to its later reply](images/spi.webp)

1. **Measure.** In Guided mode step 1 ms. The pulse on D10 lasts **666.75 µs**. Tap `3D / A6`, bit 5, then **Log reading** and **Show on logic**. Tick 7347 is **459.1875 µs** from reset or **294.625 µs** from selection. The MOSI and MISO levels are both 1. The serial text is still incomplete at 1 ms; step three more times to see `Mode 0 MSB RX 96 A6 3D`.
2. **Separate observation from control.** Change only the decoder to mode 1 on that recording. Some MISO bits now change on the sampled falling edge. The decoder reports `??` and a phase warning. Mode 2 expects the wrong idle level. Neither menu changes the wires. Change the physical switches, run for at least 40 simulated ms, pause and choose **Latest**. Match the decoder to the table.

| DS1.2 · polarity | DS1.1 · phase | Mode | Clock idle | Sample |
| --- | --- | ---: | --- | --- |
| Open | Open | 0 | Low | First, rising |
| Open | Closed | 1 | Low | Second, falling |
| Closed | Open | 2 | High | First, falling |
| Closed | Closed | 3 | High | Second, rising |

3. **Reverse the order.** Close S1 and repeat with **LSB first**. The preload still leaves bit 7 first. Reading `10010110` with the first bit worth 1 gives `69` hex. The following two replies still read `A6 3D` because the Uno reversed the order on both send and receive. Set the chip preload to 129 decimal. Can the same test distinguish `81` from its reversal?
4. **Diagnose an open return.** Restore the initial switches and mode. In Schematic remove **W4**, then run. D12 reads `FF FF FF` because its 30 kΩ pull-up holds the open input high. Change only the SPI MISO probe to **e18**: the chip still emits `96 A6 3D`. After release, the isolated chip pin floats. Undo the edit, resume and compare. Removing W5 instead prevents the chip from responding at all.
5. **Analyse.** Place `spi.csv` beside the [notebook](CircuitBench.ipynb). The lab 24 cell reconstructs each byte from bit numbers and values. Sample intervals in the first mode 0 MSB transfer span **25.875–33.5 µs**. Inspect the software loop and the gaps between calls before assigning a single clock frequency.

[Original sketch](../fixtures/firmware/ShiftLab/ShiftLab.ino) · [Pinout](models.md#cb8-shift-register) · [Generate the handout](../tools/spi-chart.mjs) · [Independent decoder](../evidence/#cycle-16--wire-level-spi)

## ESP32-C3 SPI practical

**[33 · C3 SPI bit order](https://dmoliveira.github.io/CircuitBench/?lab=33) · 12 minutes.** Write `1 0 0 1 0 1 1 0` on the board. Give one group the weights 128, 64, …, 1 and another group 1, 2, …, 128. Ask each group to add the weights under the ones. Which answer will the C3 sketch print as a raw byte?

1. **Measure.** With both DS1 switches open, choose **Step 1 ms**. IO7 goes low to select U1, IO4 clocks the bits, IO6 sends data (MOSI) and IO5 carries the reply (MISO). In **Lab guide** (on phones, **SPI guide**) choose **MSB first · sketch**. Choose **Zoom byte** to spread out the eight clock pulses. Tap bit 4 of byte 1 and choose **Show on logic**. At tick 1520 the clock rises, IO6 is 0 and IO5 is 1.
2. **Change only the decoder.** Choose **LSB first · reversed**. The first sample at tick 1040 now has weight 1 instead of 128. Check **Serial hex**. Does the output change? Try **Other edge**: some falling clock edges coincide with changing data. `??` means the decoder cannot give a definite byte. Choose **Log both** or **Notebook → One-page result → Capture both orders** to keep both readings on the sketch's sample edge.
3. **Change the controller.** Apply **Code → Examples → LSB first**, step and select the sketch row. Which replies changed? Now apply **Mode 3**. Leave both switches open for one step, then close both and use **Step 12 ms**. The switches set the chip's mode at the next selection. Tap the sketch row to set the decoder too. Find the new sample spacing *within* the first byte.
4. **Trace a fault.** Start a fresh Lab 33. In **Schematic** select **W4 → Disconnect wire**. Step 1 ms and compare **IO5**, **e18** and **Serial hex** in the guide. Undo the edit. Why is another transfer required before you can log a pair? Repeat with only **W1** disconnected.

<details>
<summary>Instructor key · weights, sample spacing and two open-wire faults</summary>

![First eight MISO bits and the weights assigned by each decoder](images/c3-spi.svg)

| Controller · chip | Decoder | MOSI hex | MISO hex | First-byte spacing |
|---|---|---|---|---|
| MSB first · mode 0 | MSB first | `A6 3D 00` | `96 A6 3D` | 160 ticks |
| Same recording | LSB first | `65 BC 00` | `69 65 BC` | 160 ticks |
| LSB first · mode 0 | LSB first | `A6 3D 00` | `69 A6 3D` | 160 ticks |
| MSB first · mode 3 | MSB first | `A6 3D 00` | `96 A6 3D` | 80 ticks |

* The first byte is U1's preload. MSB first gives `128 + 16 + 4 + 2 = 150 = 0x96`. LSB first gives `1 + 8 + 32 + 64 = 105 = 0x69`. The next two bytes are echoes. Changing the controller's order reverses them on the way out and again on the way back. Changing only the decoder leaves the sketch's original `96 a6 3d` output intact.
* Modes 0 and 3 both sample rising edges. Mode 0 idles low and uses the first edge; mode 3 idles high and uses the second. The Mode 3 **example also doubles the clock**: `16,000,000 / 80 = 200,000 Hz`. Change only `200000` to `100000` in the sketch to separate rate from mode. The gaps between bytes include the [teaching print waits](models.md#esp32-c3-teaching-prints).
* **W4 open:** U1 still shifts 24 bits and sends `96 A6 3D` at e18. IO5 floats and reads `?? ?? ??` in SPI. From reset the sketch falls back to a held 0 bit and writes `00 00 00`. Opening W4 *after* a good transfer can hold a 1 instead. **W1 open:** the clock never reaches U1. It shifts zero bits and releases its output. R1 pulls the connected IO5 high, giving a definite `FF FF FF`. The decoder can read those levels even though the chip did not reply.

</details>

**Analyse.** Save **Export trace JSON** for the starter, LSB sketch and open W4 as `lab33-msb.json`, `lab33-lsb.json` and `lab33-open.json` beside the [workbook](CircuitBench.ipynb). The cell reconstructs both orders from observed clock edges, compares IO5 with e18 and checks the last controller byte and uncertainty flags. For the exact starter it also checks all three raw prints in the last selection. Compare the [24 independent decoder results](../evidence/#cycle-49--c3-wire-level-spi), then explain the different open-return voltage on the [Uno](#spi-practical).

## Serial practical

**[13 · Echo a packet](https://dmoliveira.github.io/CircuitBench/?lab=13)** Ask students to count letters, then predict bytes. In Guided mode press **Step 1 ms** to let the [sketch](../fixtures/firmware/Echo/Echo.ino) enable its receiver. Type `héllo`, choose CRLF and send. The paused board has eight bytes queued. **Run** until the line returns, pause and **Log reading**. Use **Hex** to find the two bytes for `é`.

| Text | No ending | LF | CRLF | Hex with CRLF |
| --- | ---: | ---: | ---: | --- |
| `hello` | 5 | 6 | 7 | `68 65 6c 6c 6f 0d 0a` |
| `héllo` | 6 | 7 | 8 | `68 c3 a9 6c 6c 6f 0d 0a` |

Choose **Timing** and select **CR**, byte 7. Expand the instruments. Read the reconstructed frame from the left: low start, `1 0 1 1 0 0 0 0`, high stop. Tap each high **data** bit to add the weights `1 + 4 + 8 = 13`. Try LF. Which two weights now add to 10? D0–D7 here are positions in a byte, unrelated to the board pin labels.

The requested 9600 baud would give `10 / 9600 = 1.04167 ms` per 8N1 frame. The actual Uno divider gives **104 µs per bit**, or **1.040 ms** per frame. **Timing** measures the intervals between firmware writes. Ask students to explain why they can see **1044.125 µs** instead. The processor also has instructions and interrupt handlers to run. Place the exported `serial.csv` beside the [Python notebook](CircuitBench.ipynb) and compare the intervals in cell 13's experiment.

**[21 · Serial latency](https://dmoliveira.github.io/CircuitBench/?lab=21)** Keep the [ButtonLamp sketch](../fixtures/firmware/ButtonLamp/ButtonLamp.ino) and the duration of the switch closure fixed. Change only when the switch closes.

**Start with the guide.** Under **Close at**, choose **1 ms**. Each button restarts the current circuit, closes S1 for 1 ms and pauses at 25 ms. It replaces the recording. Use **Inspect D** to select the first byte of `DOWN` in Serial. Why is this byte 12 rather than the first `D` you can find? **Mark delay** restores D2 and D8 against ground and sets both scope cursors. **Log delay** records the delay, both ticks and the LED current. On short screens use **Reduce instruments** to get back to the guide.

Try **12 ms** in the same guide. The comparison keeps the earlier observation. In **Notebook → One-page result** with both slots empty, **Capture both delays** records the 1 ms and 12 ms trials in that order. The thumbnail shows S1 at the write. For a fresh copy use the [three notebook replays](https://dmoliveira.github.io/CircuitBench/?lab=21#notebook).

**Repeat by hand.** Ask a partner to set the switch, then measure the delay without the shortcut.

1. In Guided mode take one **Step 1 ms**, close S1, step once and reopen S1. Run until the monitor shows `READY`, `UP`, `DOWN`, `UP`. Pause and tap the underlined `DOWN`. The monitor selects its **first byte**, number 12.
2. Tap **Show on scope** (the pulse icon on a phone). Record D8 at this instant. Then tap **↑ D8**. Cursor A goes to the preceding rising edge and B stays on the byte. **Log reading** records both times, voltages and the interval.
3. **Reset and power off** with S1 open. Reopen the serial monitor. Take **12** initial steps before closing S1 for one step. Repeat the measurement. Tap the magnifier to zoom to 1 µs/div and again to restore the original scale.

![Serial latency: measured LED output and reconstructed first D in the two experiments](images/latency.webp)

| Initial steps | A · D8 rises | B · first D written | B − A | D8 at B |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 1.0105625 ms | 11.6022500 ms | 10.5916875 ms | 0.000 V |
| 11 | 11.0107500 ms | 11.6016875 ms | 590.9375 µs | 4.928 V |
| 12 | 12.0059375 ms | 12.0149375 ms | 9.0000 µs | 4.928 V |

`READY\r\nUP\r\n` accounts for 11 frames, or **11.44 ms** of configured frame time. At the first rise in the 1 ms trial the Uno has written only `R`. Ten startup writes remain. In the 12 ms trial startup has drained. The sketch changes D8 before printing in both cases. A **complete** line arrives later than its first byte, so looking at the LED after reading the line misses the distinction.

**The 11 ms puzzle.** Ask whether `UP` already on screen implies an idle transmitter. Choose **11 ms → Why can UP appear too soon?** Byte 11, the first `UP` line feed, was written at tick 168,921. Adding 16,640 ticks for one frame predicts an end at 185,561. D8 rose at 176,172, leaving **586.8125 µs** of that estimate. The `D` write followed **590.9375 µs** after D8 rose. The extra **4.125 µs** is 66 CPU ticks. The callback marks the register write; it cannot tell us exactly when a physical receiver would see a start bit.

**Independent analysis.** Save **Export trace JSON** after each start as `latency-a.json`, `latency-b.json` and `latency-c.json`. The [Python cell](CircuitBench.ipynb) reads actual signal changes and serial events. It works even without scope cursors. The 12 ms trial takes **5.5 µs** from D2 falling to D8 rising and **9 µs** more to write `D`. Which interval would you measure to test the responsiveness of the lamp itself?

**Graduate extension.** In the [two-engine CSV](../evidence/latency.csv), compare `rise < downD < fall` at 11 steps. Both emulators produce the same bytes in the same order, yet only AVR8js writes `D` while D8 is high. At 14 steps both have time to drain and the delays differ by just two ticks. [Inspect the matched inputs and UART model difference](../evidence/#cycle-41--serial-delay).

## Advanced extension

Load the 1 ms RC experiment. Predict V(τ) and V(5τ), then compare with the exported samples. Explain the difference between timestep error, a real resistor tolerance and the effects of probe loading. Repeat the 20, 10 and 5 µs comparison in [the reference instructions](../evidence/README.md). For embedded systems, compare raw and debounced edge counts using the same contact pattern.

The notebook is formative. A tick records the learner's review, not a verified hardware result. Require exported evidence, an explanation of measurement limits and a repair that survives another stimulus.
