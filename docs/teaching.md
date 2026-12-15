# Teaching with CircuitBench

An introductory class needs only a browser. Have students open **Notebook**, predict the outcome, select **Open lab** and record readings in the same worksheet. Print before and after the exercise. Notes and review flags live in this browser. Classroom contrast is available under settings.

## A 40-minute practical

1. **5 min · Continuity.** In lab 02 leave the board off. Set the meter to a10/e10, then a10/f10. Ask students to draw the hidden spring clips before hovering. T+2 and T+22 straddle a split rail.
2. **10 min · First light.** In lab 03 compare LED anode, cathode and resistor drop with the same ground. Double R1. Explain why the diode's own slope prevents an exact factor of two.
3. **10 min · Logic.** In lab 01 hold the switch. Explain the difference between a pin configured as an input with pull-up and a strong high output. Observe that serial logging is slower than the physical events being reported.
4. **10 min · Fault.** Open lab 04. Before reading the hint, ask for two different faults consistent with a dark LED. Probe both ends, repair GND → a14 and repeat. Then use the reversed example. A floating reading is not zero volts.
5. **5 min · Explain.** Collect one prediction, one measurement with units, one change and a supported explanation. Accept alternative breadboard placements when they resolve to equivalent conductors.

## Advanced extension

Load the 1 ms RC experiment. Predict V(τ) and V(5τ), then compare with the exported samples. Explain the difference between timestep error, a real resistor tolerance and the effects of probe loading. Repeat the 20, 10 and 5 µs comparison in [the reference instructions](../evidence/README.md). For embedded systems, compare raw and debounced edge counts using the same contact pattern.

The notebook is formative. A tick records the learner's review, not a verified hardware result. Require exported evidence, an explanation of measurement limits and a repair that survives another stimulus.
