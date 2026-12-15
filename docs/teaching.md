# Teaching with CircuitBench

An introductory class needs only a browser. Have students open **Notebook**, predict the outcome, select **Open lab** and record readings in the same worksheet. **Back to lab** resumes the current experiment. Print before and after the exercise or collect the plain-text **Download notes** file. Review marks are self-assessments. Classroom contrast is available under settings.

## A 40-minute practical

1. **5 min · Continuity.** In lab 02 leave the board off. Set the meter to a10/e10, then a10/f10. Ask students to draw the hidden spring clips before hovering. T+2 and T+22 straddle a split rail.
2. **10 min · First light.** In lab 03 compare LED anode, cathode and resistor drop with the same ground. Double R1. Explain why the diode's own slope prevents an exact factor of two.
3. **10 min · Logic.** In lab 01 hold the switch. Explain the difference between a pin configured as an input with pull-up and a strong high output. Observe that serial logging is slower than the physical events being reported.
4. **10 min · Fault.** Open lab 04. Before reading the hint, ask for two different faults consistent with a dark LED. Probe both ends, repair GND → a14 and repeat. Then use the reversed example. A floating reading is not zero volts.
5. **5 min · Explain.** Collect one prediction, one measurement with units, one change and a supported explanation. Accept alternative breadboard placements when they resolve to equivalent conductors.

## From a gesture to an ADC code

Run lab 07. Drag the centre of RV1 up or right. Have students compare the live voltage with the next complete line in the serial monitor. The sketch samples A0, prints the code and waits 50 ms. At 25%, 50% and 75% an unloaded track gives 1.25, 2.50 and 3.75 V (about 256, 512 and 768 counts). The inspector has exact presets. A focused on-board slider accepts arrow keys for single steps and Home/End for its limits. Escape during a drag restores the setting; earlier samples are still in the trace.

Repeat with the two sensor dividers. Lab 14 uses a logarithmic finger sweep to give more control at low light; the inspector presets are in lux. Compare 1, 10 and 100 lx (0.832, 2.500 and 4.168 V). For lab 15, compare 0, 25 and 50 °C (1.146, 2.500 and 3.680 V). Why does the same temperature increment give a different voltage increment? Ask for a prediction before switching on the next preset.

## Two switch experiments

**[17 · RGB colour mixer](https://dmoliveira.github.io/CircuitBench/?lab=17).** Have a partner call out a combination without looking at the LED. Can you identify it from the serial bits alone? DS1.1, DS1.2 and S1 pull D2, D3 and D4 low. The [sketch](../fixtures/firmware/ColourMixer/ColourMixer.ino) drives D8, D9 and D10 respectively. In the guide the switch state describes the physical contact; the colour names describe which dies carry current. A closed switch alone does not prove that the lamp is lit.

Each die has its own 1 kΩ resistor. Include the 25 Ω output resistance and 10 Ω forward slope. The nominal red, green and blue currents are 2.899, 2.029 and 1.836 mA. With all three lit, compare **RGB1 ∑** (6.763 mA, summed before rounding) against the three branch readings. Disconnect W10. All three currents fall to zero, even though the sketch still reports `R=1 G=1 B=1`. The screen colours are illustrative.

**[18 · Four levels, one pin](https://dmoliveira.github.io/CircuitBench/?lab=18).** Ask students to label four positions by voltage, then to choose three thresholds in ADC counts. Wait for a complete serial line after each change. Each closed switch adds conductance `1 / (R + 0.1 Ω)` to the upper arm, while R3 is always 10 kΩ to ground.

| DS1.1 (20 kΩ) | DS1.2 (10 kΩ) | A0 (V) | `ReadA0` code |
| --- | --- | ---: | ---: |
| Open | Open | 0 | 0 |
| Closed | Open | 1.6666611 | 341 |
| Open | Closed | 2.4999875 | 511 |
| Closed | Closed | 2.9999900 | 614 |

The serial sample uses the unrounded voltage. Halfway thresholds leave a worst-case margin of about 51 counts in this nominal model. Set R1 equal to R2: the two single-contact states now coincide. Compare with lab 18 in the [Python notebook](CircuitBench.ipynb). Discuss resistor tolerances and noise before carrying a threshold over to hardware.

## Oscilloscope practical

**[11 · Why 50.2%?](https://dmoliveira.github.io/CircuitBench/?lab=11)** Start with the white dial pointing straight up. Run and pause. Select **D9** below the plot. Tap **High** or **T** to place cursors at the actual transitions. Clear with × or Escape. At 50% the Uno reads 512, and the [sketch](../fixtures/firmware/Dial/Dial.ino) writes 128. Timer1 counts up to 255 and back, with one timer count every 64 CPU ticks. Predict `T = 2 × 255 × 64 / 16 MHz = 2.040 ms`. Duty is `128 / 255`, just above one half.

| RV1 | ADC | High time | Duty |
| ---: | ---: | ---: | ---: |
| 0% | 0 | Steady low | 0% |
| 25% | 256 | 0.512 ms | 25.1% |
| 50% | 512 | 1.024 ms | 50.2% |
| 75% | 768 | 1.536 ms | 75.3% |
| 100% | 1023 | Steady high | 100% |

The endpoints have no measurable switching frequency. At intermediate settings allow a few CPU ticks for the instruction boundary. Challenge: why can a paused LED look bright while the instantaneous current is zero? Compare current integrated over the display frame with a single low sample.

**[12 · Time constant](https://dmoliveira.github.io/CircuitBench/?lab=12)** In Guided mode press **Step 1 ms** once. The shaded four milliseconds are still unobserved. Focus the grid and press **End** to see 3.151 V at A0. **Home → Enter → End** places two cursors, giving Δt and the signed change in voltage. Arrow keys move the latest cursor; hold Shift for one clock tick. The mouse snaps near grid lines and the selected signal's digital edges; hold Alt to bypass snapping.

**[19 · Output resistance](https://dmoliveira.github.io/CircuitBench/?lab=19)** Run with only DS1.1 closed. Pause, then press End on the grid. The amber channel measures b15 − b21 across R1. Blue measures 5V − D8 across the modelled output resistance. Compute `Rout = R1 × CH2 / CH1`. Now replace 1 kΩ with 2 kΩ and repeat.

| R1 | CH1 | CH2 | Estimate from the display | From the full trace |
| ---: | ---: | ---: | ---: | ---: |
| 1 kΩ | 2.899 V | 0.072 V | 24.84 Ω | 25.00 Ω |
| 2 kΩ | 2.948 V | 0.037 V | 25.10 Ω | 25.00 Ω |

Have students reverse the CH1 probes, then export a JSON capture. Place `circuitbench.json` beside the [Jupyter notebook](CircuitBench.ipynb) and execute its last cell. Discuss sign convention, finite displayed resolution, and why a fixed 25 Ω model cannot characterise a physical output pin over its operating range.

## Advanced extension

Load the 1 ms RC experiment. Predict V(τ) and V(5τ), then compare with the exported samples. Explain the difference between timestep error, a real resistor tolerance and the effects of probe loading. Repeat the 20, 10 and 5 µs comparison in [the reference instructions](../evidence/README.md). For embedded systems, compare raw and debounced edge counts using the same contact pattern.

The notebook is formative. A tick records the learner's review, not a verified hardware result. Require exported evidence, an explanation of measurement limits and a repair that survives another stimulus.
