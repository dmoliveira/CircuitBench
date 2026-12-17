# Saving, sharing and recovering a circuit

## Continue a lab

1. Open [Analogue input](https://dmoliveira.github.io/CircuitBench/?lab=7), press **Run** and turn the dial to 75%. A0 should read 3.75 V.
2. Open the folder menu, give the project a name and choose **Save in browser**. This pins a snapshot. Change the dial or the wiring to continue experimenting.
3. Once the status reads **Saved locally**, close the tab. Open the [workbench](https://dmoliveira.github.io/CircuitBench/) in the same browser profile. The latest local work opens with power off. Reloading a tab returns to that tab's own project. A new `?lab=` link starts a fresh example.
4. To compare versions, open the folder menu. Choose an **Autosave** (recent working copy) or a **Snapshot** (explicit save). **Open saved bench** opens the latest snapshot. Deleting one copy does not delete the others.

If several copies have the same name, check the board, part and wire counts, and wiring thumbnail. For example, the two **Button & LED** starters use different boards. A missing return on the Uno reduces its wire count from four to three. The thumbnail uses standard board positions and automatic wire routes so you can compare connections. Opening a copy restores its actual layout and bends.

**Open a fresh circuit** uses the notebook’s lab numbers and titles. Search by number (`07`), lesson (`Analogue input`) or starter (`Analogue dial`). The dial search offers **07** on Uno and **30** on ESP32-C3. `04` offers two different faults: **Broken return** and **Reversed LED**. `02` opens **Hidden metal** with a blank Uno breadboard. `16` opens **Board migration** on the ESP32-C3 teaching model. The check mark highlights the current starter; opening it again starts fresh.

The library uses IndexedDB on the current site. It retains 12 recent automatic drafts. Named snapshots are kept separately until removed or browser storage is cleared. Editing a snapshot starts a new draft. If two tabs edit the same revision, the second writer gets a separate draft. The browser can deny storage, evict site data or erase private sessions. Use **Export .cbench** for a copy you control. Offline application assets are a separate cache.

In [Build it yourself](https://dmoliveira.github.io/CircuitBench/?lab=1&build=1), the next step comes from the actual parts, lead positions and free sockets. Browser drafts and snapshots remember that you opened the walkthrough. In **Guided** mode it resumes when you reopen that copy. A portable `.cbench` carries the circuit and program; the walkthrough and edit history stay local.

### Pick up a measurement

On [Hidden metal](https://dmoliveira.github.io/CircuitBench/?lab=2), place a resistor starting at **b6**, enter **2k** and press Enter. Keep power off. Put the red probe at **b6** and black at **b12**. Wait for **Saved locally** and reload. Expect **2.000 kΩ**. Move black to **e6**: now the meter reads **0.000 Ω** because the tips touch the same metal strip. Moving a probe does not use an Undo step.

Autosaves and snapshots keep the probes for each bench. Reopen the instrument to see your selection. The multimeter remembers both sockets, the current branch and its direction. The scope remembers selected channels, negative references, extra logic lanes and the time per division. Suggested probes can track parts through a move or Undo. Selecting a socket pins the probe there. **Projects → What survives a reload? → Restore suggested probes** returns to the lesson’s probes at the current time base.

| Where | What you get |
|---|---|
| Browser autosave | A working copy with probe choices and history. A later edit updates the draft. |
| Save in browser | An independent snapshot, including probes. Editing it creates a draft. |
| Export `.cbench` | A portable experiment with the lesson’s initial probe suggestions when opened. |
| Notebook | Notes and reading marks for each lesson, shared by projects in this browser profile. |
| One-page result | A draft for one lesson in this tab. Download the HTML or print to PDF to keep it. |

Neither browser save submits work. On a shared computer download your work before leaving. Capture readings with **Log reading** or **Export trace JSON** before reloading: the live trace, cursors, trigger and pinned reference are temporary.

If you see **Not saved**, the browser could not keep the last change. Opening another lesson can replace an unsaved circuit. The warning offers **Go back** or **Export .cbench** before **Open anyway**. When the work at risk is in the other board’s return slot, the download contains that board’s project. For a sketch you can also choose **Download source**. Check your downloads before leaving the computer.

### Share one result

In the active lesson, **Notebook → One-page result** keeps your prediction, up to two captured readings and an explanation. Use **Back to lab** between measurements. The draft follows this lesson in this tab, including when you open a different circuit for the same lesson. Each capture keeps its own wiring, firmware and build references. **Clear draft** starts over.

**Preview result → Download HTML** makes a standalone, script-free page with wiring thumbnails. You can also choose **Print / PDF**. Hand in the file yourself. Personal notes, reading marks, project names, source code and other lessons stay out of the result. The `.cbench` project and **Download notes** do not contain the result.

The draft normally survives a reload in the same tab through session storage. If the page says **Temporary draft**, export before reloading. On a shared machine, download your work, clear the result and close the tab before the next person starts. [Try a two-reading practical](teaching.md#collect-a-one-page-result).

### Two tabs on a shared computer

- **Circuits:** editing an older revision creates a separate autosave. If another tab edits a draft while you are confirming removal, the library keeps the newer copy and refreshes the list.
- **Notes:** two copies of a lesson use the same note. If you type over an older version, the notebook shows the newer text beside your temporary edit. **Download notes** keeps your version as a text file. **Save both versions** puts the saved text first and your edit below it. If the other tab writes again, review the new text before confirming. **Discard my edit** returns to the saved note.
- **Before leaving:** download any temporary edits or resolve the conflict. Closing and reopening the notebook in the same tab keeps the edit, but reloading the tab loses it.

### Prepare for an offline session

On [the hosted bench](https://dmoliveira.github.io/CircuitBench/), open **Lab settings → Check files**. Wait for **Ready offline** before disconnecting. The check reads the local copies of the lessons, simulator, source sketches, compiled applications, illustrations and workbook. If any are missing or damaged, reconnect and choose **Restore files**. This repairs the application files on this device. For your own work, use the project library or a `.cbench` backup.

When opening another lesson, the bench checks its sketch and application against the release fingerprints before switching circuits. If the transfer fails, or you close **Opening project**, your current experiment stays open. After repairing the files, try the lesson again.

### Choose the graphics and check the installed build

Select **Lab settings → Lightweight 2D bench** for an interactive SVG view without WebGL. The choice is saved on this device when the browser permits it. Clear the checkbox to try 3D again. If WebGL is unavailable, the bench switches to 2D automatically. Both views use the same socket positions, camera controls and simulation. Switching graphics keeps the current time, wiring, undo history and readings.

The footer beside **GitHub** shows the version and the first seven characters of the build commit, including when offline. Tap it when online to open the full commit. If two computers disagree, compare this code as well as the sketch fingerprints in **Code**. A tab already in use can still be running an earlier build.

### Run an edited sketch

**Code** shows the loaded program and the editor text separately. Each short fingerprint is the first 12 characters of a SHA-256 digest. On Uno the HEX and the source are different files, so different fingerprints are expected. On C3 the interpreter reads the applied text itself. [Hidden metal](https://dmoliveira.github.io/CircuitBench/?lab=2) starts with empty wiring and ButtonLamp firmware for a future D2 button and D8 LED. Leave the power off for continuity.

Editing stops the simulation. **Review → How to run my changes** explains the next step. Run, Step, replay and tests of your own circuit require an executable for the current revision.

- **Hosted Uno:** choose **Source**. Put `Sketch.ino` in a `Sketch` folder, select Arduino Uno in the Arduino IDE and use **Sketch → Export Compiled Binary**. Or run `arduino-cli compile --fqbn arduino:avr:uno --output-dir build Sketch` from the parent folder. Choose **Import HEX** and select `Sketch.ino.hex` without the bootloader. The bench checks the application format but cannot verify which source produced an external binary. Keep the source file.
- **Local Uno companion:** choose **Compile Uno**. A successful build loads its application. Editing again while the compiler works prevents that result from replacing the newer draft.
- **ESP32-C3 teaching model:** edit the `setup()` and `loop()` statements and choose **Apply teaching sketch**. If a statement is unsupported, the editor selects its line. Correct it and apply again. Try `digitalWrite(4, HIGH);` with pin 4 configured as OUTPUT. At 1 ms the supplied lamp should draw 1.256 mA, even without a press.

In [Lab 16](https://dmoliveira.github.io/CircuitBench/?lab=16), **Code → Examples** previews three complete teaching sketches and a question for each. Press Escape to keep your current draft. **Apply example** powers off and replaces the sketch and recording, keeping the wiring, component values and edit history. To keep a recording, save a snapshot first. **Serial messages** prints one line at a time. Pause and select a line to see its UTF-8 bytes in **Timing**. Every byte in a single print has the same teaching timestamp.

[Lab 30](https://dmoliveira.github.io/CircuitBench/?lab=30) offers **Raw code**, **Sample only** and **Raw and bit** on the 3.3 V dial. Use **Step 12 ms** at each setting. Export `.cbench` to share the wiring, teaching sketch and eligible replay. **Replay from reset** repeats the recorded dial changes. To share measurements instead, choose **See bits → Export ADC CSV**. Match each sample’s teaching tick to your notes from that run. [Read the ADC field definitions](models.md#esp32-c3-teaching-adc).

[Lab 31](https://dmoliveira.github.io/CircuitBench/?lab=31) offers **Half duty**, **Fast pulses** and **Two levels**. The six duty buttons in **Lab guide** each load a short 1 kHz, 8-bit sketch. Changing the preset resets the run. Choose **Step 8 ms → Log PWM** to record both the voltage now and the last complete interval. **Next edge** advances to the scheduled falling edge or rollover. **Mark cycle** sets the scope cursors to the measured period. For codes 0 and 255, **Mark level** selects a steady time window instead.

**Use loaded version** returns to the last loaded program and keeps an eligible replay. **Restore example** reloads the lesson originals. When asked to replace a draft, you can download its source, keep editing, or confirm and then **Recover previous draft** in Code. That one-step recovery is in memory; use a snapshot or `.cbench` file before changing projects or closing the tab.

### Compare boards in one tab

The board selector opens a fresh circuit. To get back, select the previous board and choose **Return to …**. This restores its wiring, history, probe choices, sketch, program and eligible recording with power off, even if browser storage is unavailable. Each tab keeps one return slot. Loading a fresh example for that board replaces the slot.

In [Lab 01](https://dmoliveira.github.io/CircuitBench/?lab=1) choose **Compare boards** after lighting the LED with SW1. **Use my Uno press** carries a reading and a wiring thumbnail into the Lab 16 guide. The C3 starts with a 1 kΩ resistor and its own teaching sketch. A different load is flagged alongside the readings. Use **Return to Uno** below them to get back to your own work.

The measured reference lives in this tab with the comparison. It is separate from browser snapshots and `.cbench` files. Reloading, reopening a project or visiting [Lab 16 directly](https://dmoliveira.github.io/CircuitBench/?lab=16) gives the labelled Uno **Example**. Choose **Log comparison** first to keep the readings, loads, tick numbers and program fingerprints in Lab 16 notes. **Download notes** saves a copy outside this browser.

### Share a display fault

For a matched pair, use the [notebook replays](https://dmoliveira.github.io/CircuitBench/?lab=26#notebook) or unzip the [classroom pack](https://github.com/dmoliveira/CircuitBench/releases/download/lab-26/CircuitBench-Lab26-Classroom.zip). Import the individual `01 Reference.cbench` and choose **Replay from reset**. Repeat with `02 Find the fault.cbench`. Each project has five timestamped inputs. The four `traces/*.json` files are recordings for Python analysis, separate from the editable `.cbench` files.

In [lab 26](https://dmoliveira.github.io/CircuitBench/?lab=26) save a working snapshot, then disconnect W7 and save a second one. Give a partner the faulty `.cbench` file. On reopening, **Run** powers the saved circuit. The eight segment currents are recalculated. To include your diagnosis, share the notes separately. To preserve the measurements themselves, use **Export trace JSON** and put `circuitbench.json` beside the [Python notebook](CircuitBench.ipynb). Its lab 26 cell reads the last retained `DIS1A`…`DIS1G` and `DIS1DP` currents.

### Share a switch timing experiment

In [Lab 08](https://dmoliveira.github.io/CircuitBench/?lab=8) or [Lab 09](https://dmoliveira.github.io/CircuitBench/?lab=9), the label beside D8 identifies the loaded program by its HEX file digest. An unfamiliar build shows the first eight digits. **Compare** always runs the two supplied programs on independent copies of the current wiring. **Log comparison** saves one selected request to this lesson's notes. Close the dialog to keep working on the same bench, or use **Replay copy** to open the selected program and input recording in a new project.

Open [Lab 09](https://dmoliveira.github.io/CircuitBench/?lab=9#notebook) and replay **05 Phase test**. In **Debounce** select #1 and **Log reading**. Export `.cbench` before making a wiring edit. Import it on another device and choose **Replay from reset · 4 events**. Compare the two low intervals, #1 and #3. The archive reproduces the input recording; the ideal hold is an instrument setting. Choose the same hold when comparing CSV files.

By default each classroom replay opens a fresh example. To keep your own wiring and application in lab 08 or 09, open **Replays**, select **Use my circuit and HEX**, then choose a pattern. It starts the current application from reset with the sole pushbutton released, preserving your undo/redo history and replacing the previous recording. Save the old recording first if you need both.

**Check** runs cases 01–04 on separate copies. Close the result to resume with the original recording, or choose **Replay here** to replace it with a specific run. **Log check** appends the tested HEX fingerprint, measurements and feedback to this worksheet. **Check JSON** saves `CircuitBench-debounce-check.json`. Place it beside the [Python workbook](CircuitBench.ipynb) and run lab 09 to compare the full response time with the delay after the last contact change. [Report fields](models.md#debounce-check).

### Share a missed click

Start [04 Alias](https://dmoliveira.github.io/CircuitBench/?lab=28#notebook). In **Interrupts**, choose the third change and **Log reading**. Export `.cbench` before rewiring. On a second device import it and choose **Replay from reset · 12 events**. It runs the three clicks for 60 ms, including the switch setting and the initial angle. Compare `P -4 I 12` with the two lamps. The six notebook cases work offline after the app is cached.

## Take your notes with you

The lab notebook stores one note and a **Read by me** mark per lesson in this browser, separately from each circuit. Only you set the mark. **Back to lab** returns to the current experiment with its edits and measurements. **Open lab** on another worksheet starts that lesson's example. To start fresh in the same lesson, use the examples menu.

**Log reading** appends observations beneath your prediction. A meter observation might read `[1 ms] R5 · d15 → g15: 454.51 µA`. Scope or logic entries include the selected channels and cursor times. With two scope cursors, each fully recorded voltage channel adds its mean, peak-to-peak voltage and RMS. Export the trace JSON for unrounded values. The note stays editable. Logging a reading does not consume a circuit undo step.

In the serial monitor, **Text** logs the latest complete LF or CRLF line at its final byte. **Timing** logs the selected byte and its callback time; **Hex** logs the latest byte. To record a specific earlier line's first byte, pause and tap its underlined text. Export `serial.csv` for all retained output, or `circuitbench.json` to include the electrical trace and Uno framing history. These measurements are separate from the project archive.

In [Lab 32](https://dmoliveira.github.io/CircuitBench/?lab=32), **Step 1 ms** compares two complete C3 output lines. Select one, tap a byte to inspect its teaching tick and UTF-8 code point, or **Log line** to record its counts and tick span. **Capture both lines** keeps the pair on a one-page result. For long messages the summary shows the first 12 bytes and an ellipsis. Export CSV or trace JSON for all retained bytes. After a history cut the guide skips the first fragment, even if it looks like a whole line.

In **ADC**, choose a retained conversion to log its hold time, pin, voltage, result, reference and ready time. The arrows and slider select by absolute sample number; **Latest** resumes following new readings. `adc.csv` records the 16 MHz tick counts for request, start, hold and ready. A floating input has a blank `input_V` and `fallback=1`. The JSON export uses `null` for the voltage. To compare a signal with the conversion, pause and use **Mark hold** or **Hold → ready**. These set CH1 to the sampled pin against ground and need a matching electrical trace.

**Outside history** means newer events have displaced old records. A frame carries at most 2,048 signal states, 512 ADC results and 4,096 transmitted bytes. These histories roll over independently. In trace JSON, check `signalGap`, `adcMeta.dropped` and `serialMeta.dropped`. The CSV flag `clipped` refers to history. **Saturated** in the ADC view means the input went outside the 0–Vref range. A valid in-range sample can still give the top code, 1023.

**Same tick, different circuits.** In trace JSON, `rewired: true` on a signal row marks the first solution after an electrical edit. The CPU keeps its time, but the edit discharges capacitors. Keep rows in file order: several can have the same `tPs`. A hold already taken at that tick belongs to the previous circuit. Older exports lack this optional marker. For a fresh RC measurement, reset before recording or use the most recent marked row as time zero.

In **SPI** and **I²C**, choose a byte and tap **Zoom byte**. The graph fits its eight SPI samples or nine I²C clocks, including the acknowledgement. Tap the waveform to pick the nearest sample. Choose another byte to move the window, or **All bytes** to see the whole transfer with your sample still selected. CSV always covers the full retained capture.

In **SPI**, tap a byte, paired bit or waveform to hold a specific transfer. **Log reading** records the probes, mode, bit order, hex byte pairs, warnings and selected sample tick. Choose **Latest** to follow new transfers. A selection outside history becomes unavailable. **CSV** exports all complete retained CS pulses using the current decoder settings. `spi.csv` has one row per sample, or one status row for an invalid pulse. **Show on logic** marks the paused sample on the analyser, where VCD exports the measured wires. For a second decoder setting on the same capture, change the menu and export again.

In [Lab 33](https://dmoliveira.github.io/CircuitBench/?lab=33) the **SPI guide** compares two bit orders for the most recent complete C3 transfer. Select either row to put that order and capture on the decoder. **Other edge** flips the sampling phase. **Serial hex** shows the sketch's actual output. **Log both** and **One-page result → Capture both orders** require a paused, unambiguous exchange with U1 after the last switch or wiring change. The two readings share the same release tick, program and wiring. For exchanges longer than four bytes, use CSV to see the remaining words. The [practical](teaching.md#esp32-c3-spi-practical) includes an open-wire example where only the chip side has a definite reply.

In **I²C**, each byte opens on clock nine. Choose a bit or tap the trace to see the corresponding tick and SDA voltage. **Log reading** includes the full transaction, probes, selected sample and any decoded CB-T reply. **7-bit hex** hides register interpretation. In both views `i2c.csv` exports all complete retained transactions with one row per rising sample, or one status row for an invalid transaction. `S` starts a transaction, `Sr` starts another address within it, `stop_tick` marks its end. `wire_hex` includes the direction bit on address bytes. A controller NACK after the last data byte is normal. Use **Latest** after a held capture expires, or **Show on logic** while paused for VCD.

In **Debounce**, **CSV** saves `debounce.csv` with one row per measured D2 change. `input_tick` to `until_tick` is the observed duration, ending at the next change, gap or capture end. `ideal_tick` is a prediction; `d8_tick` and `delay_ticks` are filled only for an unambiguous measured pair. Divide ticks by 16,000 for milliseconds. `clipped`, `rewired` and `gaps` flag incomplete comparisons. Run the lab 08 and 09 Python cells beside this CSV to sweep filter times and compare equal-width pulses.

**Compare → Export CSV** saves both cold starts in `switches-01.csv` through `switches-05.csv`. Each row identifies `firmware`, `hex_sha256`, `pattern` and one-based `edge`. Pair rows by pattern and edge, then compare `requested_tick` with each actual `d2_tick`. `led_A` is the current at `d8_tick`, blank when there was no response. `ideal_decision` and `ideal_tick` use that run's actual D2 times and the chosen `hold_ticks`. The lab 09 Python cell checks the pair and reports the added delay only where both outputs changed.

In **Encoder**, tap a transition or the waveform. **Log reading** saves the probe names, time, level change, direction, running sum and filter. **Logic** marks both pins at that tick while paused. **CSV** exports all retained transitions for the current probes and filter as `encoder.csv`. `tick` is the start of the level, `hold_ticks` is 0 or 16,000. A two-bit jump is `SKIP` and adds zero to `net_quarters`. `clipped` flags earlier trace eviction; `gaps_before` counts breaks in definite A/B levels before each transition. [Analyse a recording](teaching.md#encoder-practical).

In **Interrupts**, **CSV** writes one row per A:B change to `interrupts.csv`. Each row ends at `until_tick` with a `boundary` of `change`, `gap` or `end`. Only `observed` markers get a delay; divide ticks by 16 for µs. Empty `reads` means uncertain D12 data, distinct from zero reads. **Logic** places cursors on the input and the selected marker. Export the raw trace JSON to keep every D12 read including those before motion. [Interpret the results](teaching.md#interrupt-practical).

**Download notes** collects all your notes and reading marks in `CircuitBench-notes.txt`. The printer button prints the current worksheet with the full note. If the browser refuses local storage, the worksheet shows a **temporary** notice. You can still switch lessons and reopen the notebook in this tab. Download before closing or reloading. The `.ipynb` download is a separate workbook with the Python predictions.

## History and replay

**Undo** (`Ctrl/⌘ Z`) and **Redo** (`Ctrl/⌘ Shift Z` or `Ctrl Y`) move through the most recent 500 circuit edits. The counters in Bench and Schematic show how many are available. Dropping a part with its jumpers counts as one edit. With power off, one slider sweep or one switch flip also counts as one edit. A new edit after Undo starts a branch and clears Redo. Local snapshots and autosaves retain both stacks. The source editor handles its own text undo.

Live control changes are timestamped inputs. **Reset and power off** stops the processor, releases momentary buttons and retains the final dial, sensor and latching switch settings. A normal **Run** starts from those positions, including after reopening the project. **Replay from reset** instead uses the original controls and applies the recorded changes at their simulation cycles. Editing the circuit never rewinds the processor. Rewiring or accepting host serial input, even while paused, invalidates that run's replay. Rejected input and observing serial output do not. CPU registers, capacitor charge and instrument displays are not restored as a running process.

**Inspect a recording.** Pause and open **Projects → Replay details**. **At reset** lists the original controls. The numbered rows show the actual input order, including changes made while paused at the same tick. Browse eight inputs at a time with the arrows or drag the page slider. The stop tick and engine version appear above the table. Both boards use 16,000 ticks per simulated millisecond. A C3 teaching tick orders statements and inputs; it does not measure a chip instruction.

Try [Lab 30](https://dmoliveira.github.io/CircuitBench/?lab=30). Choose **Step 1 ms**, then **75**, **76** and **100** without stepping between them. Choose **Step 12 ms**. The recording starts at 50% and shows three events at tick 16000. Only 100% lasts until the next ADC read. **SHA-256 fingerprints** identifies the wiring and the actual HEX or applied teaching sketch. Compare those values with a one-page result. An edited draft stays separate.

For [Lab 31](https://dmoliveira.github.io/CircuitBench/?lab=31), **Replay details** also shows `LEDC-1`. This is the timer model required by the applied sketch. A recording with zero external inputs can still have many pin edges. Replay regenerates them from the code; use **Export trace JSON** for the actual pin voltages, currents and [timer fields](models.md#esp32-c3-teaching-pwm). Projects with a recording store the requirement in `part-lock.json` as `execution.ledc`.

For C3 sketches with `Serial.begin(115200);`, **Replay details** shows `Print-1`. The recording stores `execution.print` and the trace identifies the same model in `serialMeta.model`. Replay regenerates the output from the applied code. A draft containing a different message does not change the recording. Older teaching sketches without `begin` retain their [original print rules](models.md#esp32-c3-teaching-prints).

For a C3 sketch with `SPI.begin(4, 5, 6, 7);`, the recording also locks `execution.spi` to `SPI-1`. **Replay details** names the required models. A replay regenerates the four pin signals, including changes in response to recorded DIP switches. SPI decoder settings are a separate interpretation of those wires. Choose **Export trace JSON** for the [controller settings and bit masks](models.md#esp32-c3-teaching-spi), or **Export SPI CSV** for a particular decoder configuration.

When replay is unavailable, the project menu explains whether the circuit changed, a serial write was accepted or the recording exceeded a limit. You can still save the current work. Reset and run again for a new recording. Save a snapshot **before** changing the circuit or sending serial input to keep the earlier run.

Each powered rotary encoder click records **4 events**, or **20 with Bounce**. Each is a brush index from 0 through 95. Only events reached by the stop tick are saved. The replay includes chatter even when the checkbox is off after reopening. For example, [open lab 27](https://dmoliveira.github.io/CircuitBench/?lab=27), step 1 ms, enable Bounce, tap CW and export `.cbench`. After import, you should see **15°** with power off. **Replay from reset · 20 events** runs from 0° and stops on `CW 1`.

## Portable `.cbench` format

Use **Export .cbench** (`Ctrl/⌘ Shift S`) on one device and **Import .cbench** on another. Export contains the current experiment, without the browser's edit stacks, other projects or private notebook notes. The ZIP has exactly four entries:

| Entry | Contents |
| --- | --- |
| `project.json` | Version, project name, board, placement, parts, jumpers, lesson and eligible input sequence |
| `part-lock.json` | Board and part model identifiers, replay engine requirements, SHA-256 of the compiled topology, project document, source and firmware |
| `Sketch.ino` | Editor text, including a draft that has not been compiled |
| `application.hex` or `teaching.txt` | Uno application or bounded C3 teaching program |

Version 2 checks all four entries before replacing the bench. The reader also accepts version 1 archives with their original topology and image checks. Hashes detect accidental changes; they are not signatures. Import never starts the program or invokes a compiler. For an unassociated source draft, review **Code** before choosing a saved image.

**Compare two copies.** Pause before exporting. The same build writes identical bytes for the same project data, even on computers with different clocks. ZIP entries use the classroom pack date (15 December 2026), not the time you saved your work. Browser drafts and snapshots show their actual save times. Renaming the project, changing the draft or advancing the recording changes the file checksum.

New recordings include an `execution` entry in the lock and in local drafts and snapshots. It specifies the required board target, engine, engine version, time base and ticks per second. A mismatch stops the import before it replaces the open project. Earlier files without this entry use the available engine; re-exporting records that engine requirement. Update an older offline copy of CircuitBench before importing a new recording.

The [reader](../packages/schema/project.ts) bounds the archive at 600,000 bytes, the manifest at 380,000 bytes and the source at 180,000 bytes. It rejects extra or repeated entries, invalid UTF-8, unknown device fields, invalid sockets, conflicting placements, invalid firmware and out-of-range or unordered inputs. The replay limit is 4,096 events and 30 virtual minutes.
