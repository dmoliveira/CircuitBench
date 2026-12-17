import { copyFileSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { printSource, spiSource } from '../packages/board-c3'
import { offlineWorker } from './offline'
import { lessons } from '../packages/lessons'
import { displayClass } from '../packages/lessons/classroom'
import { contactEnd, contactPatterns } from '../packages/lessons/contacts'
import { holdTimes } from '../packages/instruments/debounce'
import { bounceUs } from '../packages/topology/button'
import manifest from '../fixtures/firmware/manifest.json'
import { catalogue } from './catalogue'

const site = 'https://dmoliveira.github.io/CircuitBench/'
const index = (i: number) => String(i + 1).padStart(2, '0')
if (!process.argv.includes('--notebook')) {
  const path = 'dist/notebook/index.html'
  writeFileSync(path, catalogue(readFileSync(path, 'utf8')))
}
// The worksheet, standalone lesson index and Jupyter workbook use the same
// measured illustrations. Keep the local URLs stable for offline downloads.
mkdirSync('dist/docs/images', { recursive: true })
for (const { figure } of lessons) {
  if (!figure) continue
  const path = `docs/images/${figure.image}`
  copyFileSync(path, `dist/${path}`)
}
const md = (source: string) => ({ cell_type: 'markdown', metadata: {}, source: [source] })
const code = (source: string) => ({
  cell_type: 'code',
  metadata: {},
  source: [source],
  outputs: [],
  execution_count: null,
})
// Each sweep is a standalone Python cell. Don't assign settings by row number:
// ReadA0 may sample the same setting several times, or miss a short one.
const sweep = (
  lab: string,
  model: string,
) => `# Lab ${lab} · Predict from the starter circuit, then check the ADC export.
import csv, math, pathlib

def adc(volts, reference=5):
    return max(0, min(1023, math.floor(1024 * volts / reference)))

${model}

path = pathlib.Path("lab${lab}.csv")
if path.exists():
    with path.open(newline="", encoding="utf-8-sig") as file:
        rows = [r for r in csv.DictReader(file) if r["pin"] == "A0"]
    print(path, "· retained A0 holds:", len(rows))
    for row in rows:
        tick = row["hold_tick"]
        if row["fallback"] != "0" or not row["input_V"]:
            print(tick, "· floating, skipped fallback", row["code"])
            continue
        v, ref, code = float(row["input_V"]), float(row["reference_V"]), int(row["code"])
        error = code - adc(v, ref)
        print(f"{tick} · {v:.9f} V → {code} · measured − calculated: {error:+d} counts")${
          lab === '15'
            ? `
        if ntc_voltage(-30) <= v <= ntc_voltage(110):
            print(f"  Starter divider estimate: {temperature(v):.3f} °C")
        else:
            print("  Outside the starter sensor range.")`
            : ''
        }
else:
    print("Optional: in ADC, save adc.csv as", path, "beside this notebook.")`
const computations = [
  `# Lab 01 · Optional: Lab guide → Check my circuit → Check JSON
import json, pathlib
for ohms in (1000, 2000):
    print(f"{ohms} Ω → predicted LED current {3000/(ohms+25+10):.3f} mA")

report = pathlib.Path("CircuitBench-lamp-check.json")
if report.exists():
    check = json.loads(report.read_text())
    if check.get("schema") != "circuitbench.lamp-check/1" or check.get("board") != "uno":
        raise ValueError("Use the Uno Check JSON download here. See Lab 16 for C3 checks.")
    ticks_per_us = check["clockHz"]/1e6
    print("HEX SHA-256:", check["hexSha256"])
    for run in check["attempts"]:
        print(run["name"], "·", run.get("issue") or " → ".join(["D8", *run["through"], "GND"]))
        for event in run["changes"]:
            slip = event["applied"] - round(event["ms"] * 1000 * ticks_per_us)
            delay = "no qualifying edge"
            if "response" in event:
                delay = f'{(event["response"] - event["applied"])/ticks_per_us:g} µs'
            off = "" if "disconnectedAmps" not in event else f'; D8 disconnected: {event["disconnectedAmps"]*1e6:.3f} µA'
            print(f'  {event["ms"]} ms (+{slip} ticks): D2 {event["input"]}, D8 {event["output"]}, {delay}, {1000*event["amps"]:.3f} mA{off}')
else:
    print("Put CircuitBench-lamp-check.json beside this notebook to compare response times.")`,
  `# Metal clips join rows a–e or f–j. Each rail is split after column 15.
def clip(s):
    if s[0] in 'TB':
        return s[:2], int(s[2:]) > 15
    return s[0] in 'abcde', int(s[1:])
for a,b in [('a10','e10'),('a10','f10'),('T+2','T+22')]:
    print(a,b,'0 Ω' if clip(a)==clip(b) else 'open')`,
  'for r in [1000, 2000]: print(r, 3000 / (r + 10), "mA")',
  `# Lab 04 · D8 has a 25 Ω output. The red LED has a 2 V knee and 10 Ω slope.
import json, pathlib
forward = (5-2)/(25+1000+10)
print(f"Series path: {1000*forward:.3f} mA, {2+10*forward:.3f} V across LED1")
print(f"If the LED is bypassed: {5000/(25+1000):.3f} mA through R1")

# Export trace JSON from Diagnostics at the automatic pause. Use the
# anode and cathode labels on the supplied circuits, in that order.
def lamp_trace(path, anode, cathode):
    trace = json.loads(path.read_text())
    rows = trace["signals"]
    if not rows or trace.get("gap"):
        print(path, "needs a complete capture")
        return
    v = rows[-1]["values"]
    if any(pin not in v for pin in (anode, cathode, "D8", "R1", "LED1")):
        print(path, "check the replay number or the probe sockets")
        return
    if v["D8"] is None or rows[-1]["bits"]["D8"] != 1:
        print(path, "D8 is not high at the end")
        return
    drop = "floating" if None in (v[anode],v[cathode]) else f'{v[anode]-v[cathode]:.3f} V'
    def current(amps):
        return f"{0 if abs(amps)<1e-12 else 1000*amps:.3f} mA"
    print(f'{path.name}: D8 {v["D8"]:.3f} V; LED {drop}; LED1 {current(v["LED1"])}; R1 {current(v["R1"])}')
    # Compare consecutive recorded edges only within the held press.
    for before, low, high in zip(rows, rows[1:], rows[2:]):
        if [(r["bits"]["D2"], r["bits"]["D8"]) for r in (before,low,high)] == [(1,0),(0,0),(0,1)]:
            delta = int(high["tPs"])-int(low["tPs"])
            if delta > 0:
                print("  D2 fall to D8 rise:", delta/1e6, "µs")
    return bytes(b["byte"] for b in trace["serial"])

streams = []
for n, leads in enumerate([("d12","d14"), ("d14","d12"), ("d12","d14"), ("c12","e12")], 1):
    path = pathlib.Path(f"lamp-{n:02}.json")
    if path.exists():
        stream = lamp_trace(path,*leads)
        if stream is not None:
            streams.append(stream)
if streams:
    print("Captures:", len(streams), "· Distinct UART byte streams:", len(set(streams)))
else:
    print("Optional: put lamp-01.json through lamp-04.json beside this notebook.")`,
  `import json, pathlib

def predict_divider(r1, r2, r3=None):
    lower = r2 if r3 is None else 1 / (1/r2 + 1/r3)
    source = 5 / (r1 + lower)
    mid = source * lower
    print(f"Resistance to ground, unpowered: {lower/1000:.3f} kΩ")
    print(f"Powered: A0 {mid:.6f} V · R1 {source*1e6:.2f} µA · R2 {mid/r2*1e6:.2f} µA")
    if r3 is not None:
        print(f"R3 {mid/r3*1e6:.2f} µA · R1 minus R2 and R3: {source-mid/r2-mid/r3:.3g} A")
    return mid, source

bare = predict_divider(10000, 10000)
loaded = predict_divider(10000, 10000, 10000)
print(f"Adding R3: A0 {loaded[0]-bare[0]:+.6f} V · R1 {(loaded[1]-bare[1])*1e6:+.3f} µA")

# Export immediately after adding R3, before resuming the clock.
path = pathlib.Path("divider-edited.json")
if path.is_file():
    trace = json.loads(path.read_text(encoding="utf-8"))
    if trace.get("board") != "uno" or not trace.get("signals") or trace["units"].get("R1") != "A":
        raise ValueError("Use Export trace JSON on the powered Lab 05 divider.")
    hz = trace["clockHz"]
    for row in trace["signals"]:
        v = row["values"]
        tick = int(row["tPs"]) * hz // 10**12
        if v.get("A0") is not None and "R1" in v:
            print(f'Tick {tick}: A0 {v["A0"]:.6f} V, R1 {v["R1"]*1e6:.2f} µA, R3 present: {"R3" in v}')
    sample = next((s for s in reversed(trace["adc"]) if s["pin"] == "A0"), None)
    if sample and sample["voltage"] is not None:
        print("Last A0 hold:", sample["cycle"], "ticks ·", sample["voltage"], "V →", sample["code"])
        if sample["cycle"] <= tick:
            print("This hold was at or before the last electrical change. Run for a new conversion.")
    else:
        print("No valid A0 hold yet.")
else:
    print("Optional: save divider-edited.json beside this notebook.")`,
  `import json, math, pathlib

# Replace the first two resistors by their Thévenin equivalent looking into A0.
r1 = r2 = 10000
v_open = 5 * r2 / (r1 + r2)
r_out = 1 / (1/r1 + 1/r2)
print("Open-circuit voltage:", v_open, "V · Output resistance:", r_out, "Ω")
for r3 in (None, 1e7, 47000, 10000, 1000):
    v = v_open if r3 is None else v_open * r3 / (r_out + r3)
    i = (5-v)/r1
    print(f"R3 {str(r3):>10} · A0 {v:.6f} V · R1 {i*1e6:.2f} µA · ADC {math.floor(1024*v/5)}")

def inspect_divider(path):
    trace = json.loads(path.read_text(encoding="utf-8"))
    units = trace.get("units", {})
    if (trace.get("board") != "uno" or not trace.get("signals") or
            any(units.get(pin) != "A" for pin in ("R1", "R2"))):
        raise ValueError("Use a powered Lab 05 or 06 divider trace with its starter leads.")
    if trace["gap"]:
        print("Some history is missing. Analysing retained states and holds only.")
    rows = trace["signals"]
    hz = trace["clockHz"]
    samples = [s for s in trace["adc"] if s["pin"] == "A0" and s["voltage"] is not None]
    for i, row in enumerate(rows):
        v = row["values"]
        if v.get("A0") is None or any(v.get(pin) is None for pin in ("R1", "R2")):
            print("Incomplete circuit at", row["tPs"], "ps")
            continue
        # Positive branch directions follow the starter leads towards ground.
        # Recover R3 from the trace itself, not a filename or preset order.
        i3 = v.get("R3", 0)
        load = "no R3" if "R3" not in v else (f'{v["A0"]/i3:.2f} Ω' if i3 else "unknown")
        residual = v["R1"] - v["R2"] - i3
        start = int(row["tPs"])*hz // 10**12
        end_ps = rows[i+1]["tPs"] if i+1 < len(rows) else trace["endPs"]
        end = int(end_ps)*hz // 10**12
        # Same-tick ADC holds precede a rewire. Consecutive edits at the same
        # tick can leave an intermediate state with no conversion at all.
        holds = [s for s in samples if start < s["cycle"] <= end]
        print(f'Tick {start}: {load} · A0 {v["A0"]:.6f} V · R1 {v["R1"]*1e6:.2f} µA · KCL residual {residual:.3g} A')
        if holds:
            last = holds[-1]
            expected = min(1023, max(0, math.floor(1024 * last["voltage"] / last["reference"])))
            print(f'  {len(holds)} holds · last tick {last["cycle"]} · code {last["code"]} · residual {last["code"]-expected:+d} counts')
        else:
            print("  No retained conversion for this state.")

path = pathlib.Path("divider-sweep.json")
if path.is_file():
    inspect_divider(path)
else:
    print("Optional: put divider-sweep.json beside this notebook.")`,
  sweep(
    '07',
    `# The 10 kΩ track keeps at least 1 Ω on either side of the wiper.
for percent in (0, 25, 50, 75, 100):
    upper = max(1, 100 * (100 - percent))
    lower = max(1, 100 * percent)
    v = 5 * lower / (upper + lower)
    print(f"{percent:3}% · {upper:5} Ω above, {lower:5} Ω below · {v:.9f} V → {adc(v)}")
    if percent == 50:
        loaded = 1 / (1 / lower + 1 / 10000)
        mid = 5 * loaded / (upper + loaded)
        print(f"     + 10 kΩ to ground · {mid:.9f} V → {adc(mid)}")`,
  ),
  `# Lab 08 · Compare the same D2 capture with different ideal hold times.
import csv, pathlib

def hold_sweep(rows):
    # Active low. Begin at the level before the first measured change.
    for hold_ms in (${holdTimes.join(', ')}):
        output = int(rows[0]["d2"])
        changes = []
        for r in rows:
            start = int(r["input_tick"])
            target = 1-int(r["d2"])
            due = start + round(hold_ms*16000)
            if target != output and int(r["until_tick"]) >= due:
                changes.append(due)
                output = target
        print(f"{hold_ms:4g} ms: {len(changes)} ideal changes")
        if round(hold_ms*16000) == int(rows[0]["hold_ticks"]):
            assert changes == [int(r["ideal_tick"]) for r in rows if r["ideal_tick"]]

path = pathlib.Path("debounce.csv")
if path.exists():
    with path.open(newline="") as file:
        rows = list(csv.DictReader(file))
    if not rows or any(int(r[k]) for r in rows for k in ("clipped","rewired","gaps")):
        print("Try a full replay with definite levels.")
    else:
        print("D2 changes:", len(rows), "· D8 changes in these intervals:", sum(int(r["d8_edges"]) for r in rows))
        hold_sweep(rows)
else:
    offsets = [0, ${bounceUs.join(', ')}]
    print("Low-going changes during a single noisy press (µs):", offsets[::2])
    print("For the hold sweep, export Debounce → CSV from 02 Bounce beside this notebook.")`,
  `# Lab 09 · Compare the measured output and the continuous-time prediction.
import csv, json, math, pathlib

# Compare → Export CSV. Only the requested times and the two file identities
# come from the lesson. Each CPU's actual D2 and D8 times come from your file.
burst_us = [0, ${bounceUs.join(', ')}]
switch_schedules = {  # press/release times (ms), contact offsets (µs), stop (tick)
${contactPatterns
  .map(
    (p, i) =>
      `    ${i + 1}: ([${p.ms.join(', ')}], ${p.noisy ? 'burst_us' : '[0]'}, ${contactEnd(p)}),  # ${p.name}`,
  )
  .join('\n')}
}
switch_images = {"ButtonLamp": "${manifest.ButtonLamp.hex}",
                 "Debounce": "${manifest.Debounce.hex}"}

def switch_pair(rows):
    if not rows or any(None in r or None in r.values() for r in rows):
        raise ValueError("Empty or incomplete file")
    case = int(rows[0]["pattern"])
    actions, offsets, stop = switch_schedules[case]
    requests = [round(ms*16000) + us*16 for ms in actions for us in offsets]
    hold = int(rows[0]["hold_ticks"])
    if hold/16000 not in (${holdTimes.join(', ')}) or len(rows) != 2*len(requests):
        raise ValueError("Need both complete runs and a known hold")
    pair = {}
    for name, digest in switch_images.items():
        run = sorted((r for r in rows if r["firmware"] == name), key=lambda r: int(r["edge"]))
        if len(run) != len(requests):
            raise ValueError("Missing sketch or contact")
        actual = output = 0  # measured and ideal, both initially off
        edges = []
        for i, r in enumerate(run):
            if (r["hex_sha256"] != digest or int(r["pattern"]) != case or
                int(r["edge"]) != i+1 or int(r["requested_tick"]) != requests[i] or
                int(r["hold_ticks"]) != hold or int(r["d2"]) != i%2):
                raise ValueError("Different program, schedule or hold")
            start, end = int(r["d2_tick"]), int(r["until_tick"])
            last = i+1 == len(run)
            if (not 0 <= start-requests[i] <= 4 or r["boundary"] != ("end" if last else "next") or
                not (0 <= end-stop <= 4 if last else end == int(run[i+1]["d2_tick"]))):
                raise ValueError("Incomplete D2 interval")
            target = 1-int(r["d2"])
            delay = None
            if r["d8_tick"]:
                delay = int(r["d8_tick"])-start
                amps = float(r["led_A"])
                if (actual == target or not 0 < delay < end-start or delay != int(r["delay_ticks"]) or
                    not math.isfinite(amps) or target == 0 and abs(amps) > 1e-9):
                    raise ValueError("Inconsistent D8 response")
                actual = target
            elif r["delay_ticks"] or r["led_A"]:
                raise ValueError("Missing D8 edge")

            # Recompute the third lane. A hold that ends exactly at the
            # next contact qualifies. A missing response has no delay.
            ideal = None
            decision = "unchanged" if target == output else "short"
            if output != target and end-start >= hold:
                ideal = start+hold
                output = target
                decision = "changed"
            if r["ideal_decision"] != decision or r["ideal_tick"] != ("" if ideal is None else str(ideal)):
                raise ValueError("Prediction disagrees with D2")
            edges.append((start, end-start, delay, ideal))
        pair[name] = edges
    return case, hold, pair

for path in sorted(pathlib.Path().glob("switches-*.csv")):
    try:
        with path.open(newline="", encoding="utf-8-sig") as file:
            case, hold, pair = switch_pair(list(csv.DictReader(file, strict=True)))
    except (ValueError, KeyError, TypeError, OSError, csv.Error) as error:
        print(path, "· need a complete Compare export:", error)
        continue
    raw, filtered = pair["ButtonLamp"], pair["Debounce"]
    different = sum(a[0] != b[0] for a, b in zip(raw, filtered))
    print(path, "· case", case, "· different D2 ticks:", different, "of", len(raw))
    for name, run in pair.items():
        print(" ", name, "· measured D8:", sum(e[2] is not None for e in run),
              "· ideal at", hold/16000, "ms:", sum(e[3] is not None for e in run))
    for n, (a, b) in enumerate(zip(raw, filtered), 1):
        if case == 5 and n in (1, 3):
            response = "no D8 edge" if b[2] is None else f"D8 after {b[2]/16000} ms"
            print(f"  #{n} · Debounce low for {b[1]} ticks · {response}")
        if a[2] is not None and b[2] is not None:
            print(f"  #{n} · added delay: {(b[2]-a[2])/16000:+.7f} ms")

# Debounce → CSV. Inspect a single capture, including your own application.
def contact_delays(rows):
    widths = {}
    for n, r in enumerate(rows,1):
        start = int(r["input_tick"])
        held = int(r["until_tick"])-start
        duration = f"{held/16000:g} ms"
        if r["boundary"] != "next":
            duration += " to " + r["boundary"]
        observed = r["observation"]
        if r["d8_tick"]:
            delay = int(r["d8_tick"])-start
            assert 0 < delay <= held and delay == int(r["delay_ticks"])
            observed = f"+{delay/16000:.7g} ms"
        print(f'#{n}: D2 {r["d2"]} for {duration}; D8 {observed}; ideal: {r["decision"]}')
        if r["d2"] == "0" and r["boundary"] == "next" and r["observation"] in ("paired","none"):
            widths.setdefault(held,set()).add(r["observation"])
    for width, decisions in widths.items():
        if len(decisions) > 1:
            print(f"{width} ticks ({width/16000:g} ms): equal low times, different D8 decisions.")

path = pathlib.Path("debounce.csv")
if path.exists():
    with path.open(newline="") as file:
        rows = list(csv.DictReader(file))
    if not rows or any(int(r[k]) for r in rows for k in ("clipped","rewired","gaps")):
        print("Try a full replay with definite levels.")
    else:
        contact_delays(rows)
else:
    print("For 05 Phase test, export Debounce → CSV beside this notebook.")
    print("A 19.5 ms pulse spans", round(19.5*16000), "ticks. How often does millis() change?")

# Debounce → Check → Check JSON. A noisy press has two time origins:
# first contact (what the user feels) and final contact (the filter delay).
report = pathlib.Path("CircuitBench-debounce-check.json")
if report.exists():
    result = json.loads(report.read_text())
    if result.get("schema") != "circuitbench.debounce-check/1":
        raise ValueError("Choose the debounce check report from lab 08 or 09.")
    per_ms = result["clockHz"]/1000
    print("HEX SHA-256:", result["hexSha256"])
    print("Window (ms):", result["delayWindow"])
    for run in result["attempts"]:
        print(run["name"], "·", len(run["contacts"]), "contact changes tested ·", run.get("issue","passed"))
        if "unexpected" in run:
            e = run["unexpected"]
            print("  Unexpected D8", e["output"], "at", e["tick"], "ticks; LED current (A):", e["amps"])
        for e in run["changes"]:
            if "response" in e:
                total = (e["response"]-e["applied"])/per_ms
                delay = (e["response"]-e["settled"])/per_ms
                print(f'  {e["ms"]} ms: {total:.5f} ms total, {delay:.5f} ms after settling, {e["amps"]*1000:.3f} mA')
        if run["goal"] == "reject" and "issue" not in run:
            print(f'  Lamp stayed dark through {run["end"]/per_ms:g} ms.')
else:
    print("Optional: put CircuitBench-debounce-check.json here to compare first and final contact delays.")`,
  'print("Expected frequency (Hz):", 1/.8)',
  `# Phase-correct PWM: Timer1 counts up to 255, then down again at F_CPU/64.
period_ms = 1000 * 510 * 64 / 16e6
for w in (0,25,50,75,100):
    adc = min(1023, int(1024*w/100))
    compare = adc // 4
    if compare in (0,255):
        print(w, "% wiper: steady", "high" if compare else "low")
    else:
        print(f"{w}% wiper: {1000/period_ms:.1f} Hz, T {period_ms:.3f} ms, High {period_ms*compare/255:.3f} ms, Duty {100*compare/255:.1f}%")`,
  `# Two different experiments: vary the numerical step, then vary C1 on the bench.
import json, math, pathlib

def continuous(us, tau_us):
    return 5 * (1 - math.exp(-us / tau_us))

def backward_euler(us, tau_us, step_us):
    # Every full step divides the remaining voltage gap by (1 + h/RC).
    # A hold between steps observes just the remainder of that interval.
    n, tail = divmod(us, step_us)
    gap = 5 * (1 + step_us / tau_us) ** (-n)
    return 5 - gap / (1 + tail / tau_us)

target = continuous(1000, 1000)
print(f"1 kΩ, 1 µF · ideal at τ: {target:.6f} V · at 5τ: {continuous(5000, 1000):.6f} V")
for h in (20, 10, 5, 2.5):
    prediction = backward_euler(1000, 1000, h)
    print(f"{h:4g} µs steps: {prediction:.6f} V · model − ideal {1000*(prediction-target):+.3f} mV")

def inspect_charge(rows):
    start = rows[0][0]
    # Keep the absolute tick for comparison with Log point and the scope.
    data = {tick - start: v for tick, v in rows}
    if len(data) != len(rows) or 160 not in data or 320 not in data:
        print("At tick", start, "need a single charge with the first two 10 µs steps.")
        return
    if any(v.get("A0") is None or v.get("I:A0") != 0 or v.get("R1") is None
           or v.get("C1") is None for v in data.values()):
        print("Missing branch or invalid A0 input at tick", start)
        return
    a, b = data[160], data[320]
    if not (abs(data[0]["A0"]) < 1e-5 and 0 < a["A0"] < b["A0"] < 5 and b["R1"] and b["C1"]):
        print("Check the R1 → A0 → C1 path at tick", start)
        return
    # Recover the load from two full steps, in Ω and µF. Use the end current.
    ohms = (5 - b["A0"]) / abs(b["R1"])
    uf = 10 * abs(b["C1"]) / (b["A0"] - a["A0"])
    tau = round(ohms * uf, 7)   # µs; remove roundoff before rounding up to the grid
    print(f"Discharge tick {start} · R1 ≈ {ohms:.3f} Ω · C1 ≈ {uf:.6f} µF · τ ≈ {tau:g} µs")
    for multiple in (1, 5):
        dt = 160 * math.ceil(multiple * tau / 10)
        if dt not in data:
            print(f"  {multiple}τ: no recorded grid point at tick {start+dt}")
            continue
        v = data[dt]["A0"]
        ideal = continuous(dt / 16, tau)
        print(f"  Tick {start+dt} · {dt/16:g} µs · {v:.6f} V · measured − ideal {1000*(v-ideal):+.3f} mV")
    crossing = next((dt for dt, v in data.items() if v["A0"] >= target), None)
    if crossing is not None:
        print(f"  First sample ≥ {target:.6f} V: {crossing/16:g} µs · tick {start+crossing}")
    else:
        print("  No crossing recorded. Try one more step.")
    # Do not count the ADC's hold and ready observations as two extra grid steps.
    residual = max(abs(v["A0"] - backward_euler(t/16, tau, 10)) for t, v in data.items() if t)
    print(f"  {len(data)-1} samples after discharge · largest difference from 10 µs model: {residual:.3g} V")

path = pathlib.Path("rc-charge.json")
if path.exists():
    trace = json.loads(path.read_text(encoding="utf-8"))
    if (trace.get("board") != "uno" or trace.get("clockHz") != 16000000
            or trace["units"].get("C1") != "A" or trace["units"].get("R1") != "A"):
        raise ValueError("Export a powered Lab 12 trace with the starter leads.")
    runs = []
    for row in trace["signals"]:
        tick = int(row["tPs"]) // 62500
        if row.get("rewired") or (not runs and tick == 0 and not trace.get("signalGap")):
            runs.append([])
        if runs:  # Ignore a clipped prefix until a discharge is actually recorded.
            runs[-1].append((tick, row["values"]))
    if not runs:
        print("Missing the discharge. Reset and use Step to τ.")
    for run in runs:
        inspect_charge(run)
else:
    print("Optional: export rc-charge.json to compare the recorded samples.")`,
  `import csv, pathlib
# Echo uses a 16 MHz clock, U2X0 = 1 and UBRR0 = 207.
bit_us = 8 * (207+1) / 16
print("Requested 9600 baud:", round(1e6*10/9600,3), "µs per 8N1 frame")
print("Configured:", bit_us, "µs per bit,", 10*bit_us, "µs per frame")
for word in ("hello", "héllo"):
    for ending in ("", "\\n", "\\r\\n"):
        packet = (word + ending).encode("utf-8")
        print(word, repr(ending), len(packet), "bytes:", packet.hex(" "))
print("CR data bits in time order:", [(13 >> n) & 1 for n in range(8)])
csv_path = pathlib.Path("serial.csv")
if csv_path.exists():
    with csv_path.open(newline="") as file:
        events = list(csv.DictReader(file))
    output = bytes(int(r["decimal"]) for r in events)
    print("Retained TX bytes:", len(output), repr(output[:80]))
    for a,b in list(zip(events,events[1:]))[:12]:
        delta = (int(b["cycle"])-int(a["cycle"]))/16
        print(f"#{b['event']}: {delta:.4f} µs between callbacks")
else:
    print("Optional: export serial.csv in the Serial monitor and place it beside this notebook.")`,
  sweep(
    '14',
    `lower = 10000  # Try a different R2. Which decade now has the largest change?
previous = None
for lux in (1, 10, 100, 1000):
    upper = 10000 * (lux / 10)**-0.7
    v = 5 * lower / (upper + lower)
    change = "" if previous is None else f" · {adc(v) - previous:+d} counts"
    print(f"{lux:4} lx · LDR {upper:8.1f} Ω · {v:.9f} V → {adc(v)}{change}")
    previous = adc(v)`,
  ),
  sweep(
    '15',
    `def ntc_voltage(celsius):
    upper = 10000 * math.exp(3950 * (1 / (273.15 + celsius) - 1 / 298.15))
    return 5 * 10000 / (upper + 10000)

def temperature(v):
    # Invert the 5 V divider first, then the NTC equation.
    ohms = 10000 * (5 - v) / v
    return 1 / (1 / 298.15 + math.log(ohms / 10000) / 3950) - 273.15

for celsius in (-20, 0, 25, 50, 100):
    v = ntc_voltage(celsius)
    code = adc(v)
    # A code bounds a range of temperatures. The upper edge is excluded.
    lo, hi = (temperature(n * 5 / 1024) for n in (code, code + 1))
    print(f"{celsius:4} °C · {v:.9f} V → {code} · {lo:.4f} ≤ T < {hi:.4f} °C")`,
  ),
  `# Lab 16 · Predict the loaded pin voltage. Then compare your own scope exports.
import json, pathlib

def lamp_current(supply, resistance, knee=2):
    return max(0, supply - knee) / (resistance + 25 + 10)

for supply, resistance in [(5, 1000), (3.3, 1000), (3.3, 470)]:
    ideal = (supply - 2) / resistance
    amps = lamp_current(supply, resistance)
    print(f"{supply} V · {resistance} Ω: ideal {ideal*1000:.3f} mA, model {amps*1000:.3f} mA, loaded pin {supply - 25*amps:.3f} V")

# Use the starter sockets and a new run for each resistance. A trace contains
# electrical states, so this looks for a low/high interval, not a switch event.
def lamp_reading(path, board, sense, drive):
    data = json.loads(path.read_text(encoding="utf-8"))
    if data["board"] != board:
        raise ValueError(f"{path}: expected a {board} trace")
    for row in reversed(data["signals"]):
        bits, v = row["bits"], row["values"]
        if bits.get(sense) != 0 or bits.get(drive) != 1:
            continue
        amps = v.get("LED1")
        if amps is None or any(v.get(pin) is None for pin in ("b6", "b12", "d12", "d14")):
            print(path, "· check the starter sockets and LED return")
            return
        print(f"{path} · {drive} {v[drive]:.6f} V, LED1 {amps*1000:.6f} mA")
        if amps > 1e-9:
            ohms = (v["b6"] - v["b12"]) / amps
            knee = v["d12"] - v["d14"] - 10*amps
            print(f"  Inferred series resistance {ohms:.3f} Ω, LED knee {knee:.6f} V")
        return amps
    print(path, "· no retained low-input/high-output state")

readings = {}
for name in ("uno-lamp", "c3-lamp", "c3-470"):
    path = pathlib.Path(name + ".json")
    pins = ("uno", "D2", "D8") if name == "uno-lamp" else ("c3", "IO5", "IO4")
    if path.exists():
        readings[name] = lamp_reading(path, *pins)
if readings.get("uno-lamp") is not None:
    for name in ("c3-lamp", "c3-470"):
        if readings.get(name) is not None:
            difference = readings[name] - readings["uno-lamp"]
            print(f"{name} − Uno: {1000*difference:+.3f} mA")
else:
    print("Optional: put uno-lamp.json, c3-lamp.json and c3-470.json beside this notebook.")

# Lab guide → Check my circuit → Check JSON. Use the two copies from the
# same report: same teaching sketch, load and input, one jumper removed.
report = pathlib.Path("CircuitBench-C3-lamp-check.json")
if report.exists():
    check = json.loads(report.read_text(encoding="utf-8"))
    if check.get("schema") != "circuitbench.lamp-check/1" or check.get("board") != "c3":
        raise ValueError("Use the C3 Check JSON download from Lab 16.")
    print(check["target"], check["engine"], check["engineVersion"], check["timeBase"])
    print("Applied source SHA-256:", check["sourceSha256"])
    for run in check["attempts"]:
        print(run["name"], "·", run.get("issue", "passed"))
        for event in run["changes"]:
            delay = "no qualifying edge"
            if "response" in event:
                delay = f'{event["response"]-event["applied"]} teaching ticks'
            print(f'  {event["ms"]} ms: IO5 {event["input"]}, IO4 {event["output"]}, {delay}, {event["amps"]*1000:.3f} mA')
    if "openReturn" in check:
        loaded = check["attempts"][0]["changes"][0]
        opened = check["openReturn"]["change"]
        assert loaded["applied"] == opened["applied"] and loaded["down"] and opened["down"]
        for label, edge in [("Loaded", loaded), ("Without " + check["openReturn"]["wire"], opened)]:
            assert (edge["input"], edge["output"]) == (0, 1)
            print(f'{label}: IO4 {edge["outputVolts"]:.6f} V, {check["led"]} {1000*edge["amps"]:.6f} mA')
        delta_i = loaded["amps"] - opened["amps"]
        if delta_i > 1e-9:
            print(f'Inferred output resistance: {(opened["outputVolts"]-loaded["outputVolts"])/delta_i:.3f} Ω')
    else:
        print("No matched open-return pair. Check the sketch and the two starter paths.")
else:
    print("Optional: download CircuitBench-C3-lamp-check.json to infer IO4 output resistance.")`,
  `import json, pathlib

# The three contacts are DS1.1, DS1.2 and S1, in Serial's R G B order.
# With the starter wiring a closed switch asks the sketch to drive HIGH.
def predict_rgb(bits, resistors=(1000, 1000, 1000)):
    return [bit * (5 - knee) / (25 + r + 10)
            for bit, knee, r in zip(bits, (2, 2.9, 3.1), resistors)]

def describe_rgb(amps):
    total = sum(amps)  # Round only AFTER summing.
    ma = "  ".join(f"{1000*i:.3f}" for i in amps)
    shares = "  ".join(f"{100*i/total:.1f}%" for i in amps) if total else "no current"
    return f"{ma}   total {1000*total:.3f} mA   {shares}"

print("Predictions (mA): red, green, blue and shares of total current")
for mask in (0, 1, 2, 4, 3, 5, 6, 7):
    bits = [(mask >> i) & 1 for i in range(3)]
    print("RGB", *bits, " ", describe_rgb(predict_rgb(bits)))
print("Red + blue with R1 = 2 kΩ:", describe_rgb(predict_rgb((1, 0, 1), (2000, 1000, 1000))))

def read_rgb(path):
    trace = json.loads(path.read_text(encoding="utf-8"))
    dies = ("RGB1", "RGB1G", "RGB1B")
    if trace.get("board") != "uno" or not trace.get("signals"):
        raise ValueError(f"{path}: use a powered Lab 17 trace.")
    # Trace events are held until the next event. A rewire can append a
    # different state at the very same tick. Use the final one in file order.
    row = trace["signals"][-1]
    v = row["values"]
    if not all(k in v and trace["units"].get(k) == "A" for k in dies):
        raise ValueError(f"{path}: check that the starter RGB1 is still fitted.")
    amps = [v[k] for k in dies]
    tick = int(trace["endPs"]) * trace["clockHz"] // 10**12
    print(f"\\n{path} · tick {tick} · measured:", describe_rgb(amps))
    print("D8 D9 D10 levels:", *[row["bits"][pin] for pin in ("D8", "D9", "D10")])
    # UART data can lag the pins or end mid-line. It is not a current sensor.
    data = bytes(s["byte"] for s in trace["serial"])
    complete = data.split(b"\\r\\n")[:-1]
    if trace["serialMeta"]["dropped"]:
        complete = complete[1:]  # The retained stream may start inside a line.
    print("Last complete Serial line:", complete[-1] if complete else "none yet")
    if "e22" in v:
        print("Shared return e22:", "floating" if v["e22"] is None else f'{v["e22"]:.6f} V')
    # Use the starter lead positions. Never divide by a dark branch's current.
    for j, (pin, anode, a) in enumerate(zip(("D8", "D9", "D10"), ("e21", "e23", "e24"), amps), 1):
        if a > 1e-9 and v.get(pin) is not None and v.get(anode) is not None:
            print(f"  R{j} from ΔV/I: {(v[pin]-v[anode])/a:.3f} Ω · driver: {(5-v[pin])/a:.3f} Ω")
    return amps

# Pause and export a trace for each condition you want to compare.
files = [pathlib.Path(f"rgb-{n}.json") for n in (*range(8), "open")]
measurements = {p.stem: read_rgb(p) for p in files if p.is_file()}
if not measurements:
    print("Optional: put rgb-7.json (all closed) and rgb-open.json (W10 removed) beside this notebook.")`,
  sweep(
    '18',
    `def switch_codes(r1=20000, contact=0.1):
    print(f"R1 = {r1} Ω, each closed contact = {contact} Ω")
    codes = []
    for mask, closed in enumerate(("neither", "DS1.1", "DS1.2", "both")):
        g = sum(1/(r+contact) for i,r in enumerate((r1,10000)) if mask & (1<<i))
        voltage = 5*g/(g+1/10000)
        codes.append(adc(voltage))
        print(f"Closed: {closed:7} · {voltage:.9f} V → {codes[-1]}")
    codes.sort()
    gaps = [b - a for a, b in zip(codes, codes[1:])]
    print("Minimum separation:", min(gaps), "counts")
    if min(gaps):
        print("Midpoints:", [(a + b)/2 for a, b in zip(codes, codes[1:])])
    else:
        print("Two positions share a code. No threshold can separate them.")

switch_codes()
switch_codes(r1=10000)`,
  ),
  `# Lab 19 · Probe direction and the limits of a three-decimal display
import json, math, pathlib

def display_estimate(r1, a, b):
    x, y = abs(round(a, 3)), abs(round(b, 3))
    if not x or not y:
        print("  A drop rounds to zero. Change the load to resolve it.")
        return
    # Each displayed voltage has a half-digit uncertainty. Hold R1 fixed.
    half = 0.0005
    low = r1 * (y - half) / (x + half)
    high = r1 * (y + half) / (x - half)
    print(f"  Scope digits: {r1*y/x:.2f} Ω · rounding alone permits {low:.3f} to {high:.3f} Ω")

print("Prediction: 5 V driver, 25 Ω output, red knee 2 V and slope 10 Ω")
for r1 in (470, 1000, 2000):
    amps = (5-2)/(r1+25+10)
    ch1, ch2 = amps*r1, amps*25
    print(f"R1 {r1} Ω: CH1 {ch1:.3f} V, CH2 {ch2:.3f} V")
    display_estimate(r1, ch1, ch2)

def inspect_driver(path):
    trace = json.loads(path.read_text(encoding="utf-8"))
    probes = trace.get("scope", {}).get("probes", [])
    order = [(p["pin"], p.get("reference")) for p in probes]
    starter = [("b15", "b21"), ("5V", "D8")]
    if (trace.get("board") != "uno" or trace.get("clockHz") != 16000000 or len(order) != 2
            or any(set(pair) != set(default) for pair, default in zip(order, starter))):
        print(path, "· use Lab 19 with the starter scope terminals, in either direction.")
        return
    # The guide reads the state held at the end, not an earlier cursor.
    # Several edits can share that tick. The last row wins.
    if not trace["signals"]:
        print(path, "· no recorded signals. Step and export again.")
        return
    row = trace["signals"][-1]
    v = row["values"]
    tick = int(trace["endPs"]) // 62500
    print(f"\\n{path} · end tick {tick}, last change at {int(row['tPs'])//62500}")
    if any(v.get(k) is None for k in ("b15", "b21", "D8", "5V", "R1", "I:D8")):
        print("  Missing or floating terminal. Check the starter circuit.")
        return
    a, b = [v[pin] - v[ref] for pin, ref in order]
    for (pin, ref), drop in zip(order, (a, b)):
        print(f"  {pin} − {ref}: {0 if abs(drop)<1e-12 else drop:.9f} V")
    # I:D8 points into the chip. Check independently that R1 carries the load.
    supplied = -v["I:D8"]
    if row["bits"].get("D8") != 1 or supplied <= 1e-12:
        print("  Need a high D8 supplying current. Check DS1.1 and the return.")
        return
    if (not math.isclose(v["b15"], v["D8"], abs_tol=1e-12)
            or not math.isclose(abs(v["R1"]), supplied, abs_tol=1e-12)
            or v["b15"] <= v["b21"] or v["5V"] <= v["D8"]):
        print("  Check the R1 wiring and any extra loads on D8.")
        return
    r = (v["b15"] - v["b21"]) / abs(v["R1"])
    flips = sum(pair != default for pair, default in zip(order, starter))
    signed = r*b/a
    print(f"  R1 ≈ {r:.3f} Ω · {supplied*1000:.6f} mA supplied · R1 × CH2 / CH1 = {signed:+.6f} Ω")
    print(f"  Reversed pairs: {flips} · corrected result: {(-1)**flips * signed:.6f} Ω")
    display_estimate(r, a, b)

trials = ("normal", "swap1", "both", "swap2", "2000", "470", "low", "open")
files = [pathlib.Path(f"driver-{name}.json") for name in trials]
for path in files:
    if path.is_file():
        inspect_driver(path)
if not any(path.is_file() for path in files):
    print("Optional: put driver-normal.json and driver-swap1.json beside this notebook.")`,
  `# Lab 20 · A balanced bridge and the effect of loading it
import json, math, pathlib

def parallel(*resistors):
    return 1 / sum(1/r for r in resistors)

print("Predictions for the starter arms (all 1 kΩ)")
for closed in (False,True):
    tail = parallel(1000,1000+0.1) if closed else 1000
    vb = 5*tail/(1000+tail)
    rth = 500 + parallel(1000,tail)
    print(f"S1 {'closed' if closed else 'open'} · Voc {2.5-vb:.9f} V · Rth {rth:.6f} Ω")
    for r5 in (1000,2000,float("inf")):
        # With power off, the rails are separate floating conductors.
        passive = parallel(r5,2000,1000+tail)
        amps = (2.5-vb)/(rth+r5)
        a0 = 2.5-500*amps
        a1 = vb+parallel(1000,tail)*amps
        branch = "R5 lifted · no branch" if math.isinf(r5) else f"R5 {r5} Ω · {amps*1e6:.2f} µA"
        print(f"  Off {passive:.2f} Ω · on {a0:.6f} − {a1:.6f} ≈ {a0-a1:.6f} V · {branch}")

def bridge_state(v):
    pins = ("A0","A1","R1","R2","R3","R4","R6","S1","I:A0","I:A1")
    if any(v.get(k) is None or not math.isfinite(v[k]) for k in pins):
        return
    a, b = v["A0"], v["A1"]
    # Check the fixed arms and both sense inputs before combining loads.
    closed = abs(v["S1"]) > 1e-12
    expected = ((5-a)/1000, a/1000, (5-b)/1000, b/1000, b/1000.1 if closed else 0)
    actual = [abs(v[k]) for k in ("R1","R2","R3","R4","R6")]
    if any(abs(x-y)>1e-12 for x,y in zip(actual,expected)):
        return
    if abs(actual[-1]-abs(v["S1"]))>1e-12 or v["I:A0"] or v["I:A1"]:
        return
    # Trace current follows lead order. Use the drop to orient the passive
    # resistor from A0 to A1, even if its physical leads were reversed.
    delta = a-b
    amps = None
    if "R5" in v:
        if v.get("d15") != a or v.get("g15") != b or v["R5"] is None or not math.isfinite(v["R5"]):
            return
        amps = math.copysign(abs(v["R5"]), delta)
    elif "d15" in v or "g15" in v:
        return  # a missing current with occupied sockets is ambiguous
    # Current conservation at each midpoint, including the shunt.
    i1,i2,i3,i4,i6 = actual
    cross = amps if amps is not None else 0
    if max(abs(i1-i2-cross),abs(i3+cross-i4-i6))>1e-12:
        return
    return closed, delta, amps

def inspect_bridge(data):
    if data.get("board")!="uno" or data.get("clockHz")!=16000000 or not data.get("signals"):
        print("Step Lab 20 and export a Uno trace.")
        return
    loaded, lifted = [], []
    print("\\nMeasured changes · tick, S1, A0, A1, A0 − A1, R5")
    # Preserve file order: several different observations can share a tick.
    for row in data["signals"]:
        tick = int(row["tPs"])//62500
        v = row["values"]
        point = bridge_state(v)
        if point is None:
            print(tick, "· check the starter arms, probes and wiring; skipped")
            continue
        closed, delta, amps = point
        if amps is None:
            label = "No branch"
            if closed:
                lifted.append(delta)
        elif abs(amps)<1e-12:
            label = "0 µA · R5 cannot be inferred at balance (0/0)"
        else:
            label = f"{amps*1e6:.6f} µA · R5 ≈ {delta/amps:.3f} Ω"
            if closed:
                loaded.append((amps,delta))
        print(tick, "closed" if closed else "open",
              f"{v['A0']:.9f} V · {v['A1']:.9f} V · {delta:.9f} V · {label}")
    if loaded:
        (i,v), (j,w) = min(loaded), max(loaded)
        if j-i>1e-12:
            # ΔV = Voc − I5 × Rth. Estimate the line from two measured loads.
            series = (v-w)/(j-i)
            intercept = v+i*series
            print(f"From two loads: Rth {series:.6f} Ω · Voc {intercept:.9f} V")
            if lifted:
                print(f"With R5 lifted: {lifted[-1]:.9f} V · error {intercept-lifted[-1]:+.3g} V")
    holds = [s for s in data.get("adc",[]) if s["pin"]=="A0" and s["voltage"] is not None]
    if holds:
        s = holds[-1]
        print(f"Last measured A0 hold: tick {s['cycle']} · {s['voltage']:.6f} V → {s['code']}")

path = pathlib.Path("bridge-balance.json")
if path.is_file():
    inspect_bridge(json.loads(path.read_text(encoding="utf-8")))
else:
    print("Optional: put bridge-balance.json beside this notebook.")`,
  `import json, math, pathlib
startup = b"READY\\r\\nUP\\r\\n"
print(len(startup), "frames before DOWN")
print("Nominal time at 9600 baud:", round(1000*10*len(startup)/9600,3), "ms")
print("Configured frame time alone:", 1040*len(startup)/1000, "ms")

# Work from raw events, even when no cursor is set. The D in READY is byte 4.
def down_delay(data):
    if (data.get("board") != "uno" or data.get("clockHz") != 16000000 or
        data.get("hash") != "${manifest.ButtonLamp.hex}" or data.get("gap") or data.get("signalGap")):
        return
    meta = data["serialMeta"]
    tx = data["serial"]
    packet = bytes(b["byte"] for b in tx)
    if packet != startup + b"DOWN\\r\\nUP\\r\\n" or meta["dropped"] or not meta["portAtEnd"]["tx"]:
        return
    if len(meta["formats"]) != 1:
        return
    fmt = meta["formats"][0]
    if fmt.get("firstEvent") != 1 or fmt.get("format") != "8N1" or fmt.get("frameCycles") != 16640:
        return
    times = [b["cycle"] for b in tx]
    end = int(data["endPs"])
    if any(type(t) != int or t < 0 for t in times) or times[-1]*62500 > end:
        return
    if any(a>=b for a,b in zip(times,times[1:])):
        return
    i = packet.index(b"DOWN")
    write = times[i]
    # Hold the last solve until the next event. Reject extra transitions
    # even if a second click happened on the very same CPU tick.
    states = {}
    previous = None
    for row in data["signals"]:
        t = int(row["tPs"])
        if row.get("rewired") or t%62500 or not 0 <= t <= end:
            return
        if previous is not None and t < previous:
            return
        if t == previous and any(row["bits"][pin] != states[t//62500]["bits"][pin] for pin in ("D2","D8")):
            return
        states[t//62500] = row
        previous = t
    def changes(pin):
        levels = []
        for t,row in states.items():
            x = row["bits"].get(pin)
            if not levels or levels[-1][1] != x:
                levels.append((t,x))
        return levels
    switch, lamp = changes("D2"), changes("D8")
    if [x for t,x in switch] != ["Z",1,0,1] or [x for t,x in lamp] != ["Z",0,1,0]:
        return
    close, reopen = switch[2][0], switch[3][0]
    rise, fall = lamp[2][0], lamp[3][0]
    if not close < rise < reopen < fall or write <= rise:
        return
    at_d = states[max(t for t in states if t <= write)]["values"]
    if any(at_d.get(k) is None or not math.isfinite(at_d[k]) for k in ("D8","LED1")):
        return
    # Estimate when the final startup frame finishes. Only the write
    # timestamp is observed. A positive margin means D8 rose later.
    margin = rise - (times[i-1] + fmt["frameCycles"])
    return dict(close=close, reopen=reopen, rise=rise, fall=fall, write=write, delay=write-rise,
                remaining=sum(t>rise for t in times[:i]), margin=margin,
                volts=at_d["D8"], mA=1000*at_d["LED1"])

# Or supply your own filenames: files = [pathlib.Path("my trial.json"), ...]
files = sorted(pathlib.Path(".").glob("latency-*.json"))
if not files:
    files = sorted(pathlib.Path(".").glob("circuitbench*.json"))
for path in files:
    try:
        row = down_delay(json.loads(path.read_text(encoding="utf-8")))
    except (OSError, AttributeError, KeyError, TypeError, ValueError, OverflowError):
        row = None
    if not row:
        print(path, "· need the full Lab 21 trace, one pulse and all four lines")
        continue
    close, rise, write = row["close"], row["rise"], row["write"]
    print(path, f"· D2 ↓ {close} → D8 ↑ {rise} → D (#12) {write} ticks")
    print("  D8 fell at %d ticks · pulse %.4f µs" % (row["fall"], (row["fall"]-rise)/16))
    print(f"  Input to D8 {(rise-close)/16:.4f} µs + D8 to D {(write-rise)/16:.4f} µs = {(write-close)/16:.4f} µs")
    print("  At D8 rise: %d more startup writes · estimated margin %+.4f µs" %
          (row["remaining"], row["margin"]/16))
    print("  At D: D8 %.6f V · LED1 %.6f mA" % (row["volts"], row["mA"]))
if not files:
    print("Export the three Lab 21 trials as latency-a.json, latency-b.json and latency-c.json.")`,
  `import json, math, pathlib
# From the first ADC clock edge to the first hold, then to conversion complete.
clock_us = 128/16
print("ADC clock:", clock_us, "µs; hold after", 13.5*clock_us, "µs; ready after", 25*clock_us, "µs")
print("1 LSB:", 5000/1024, "mV")

def inspect_conversion(data):
    if not data.get("adc"):
        print("No external ADC conversion in this capture.")
        return
    sample = data["adc"][0]
    hz = data["clockHz"]
    t = sample["cycle"]/hz
    voltage, ref = sample["voltage"], sample["reference"]
    print(sample["pin"], "hold at", t*1e6, "µs; ready at", sample["ready"]*1e6/hz, "µs")
    if voltage is None:
        print("Floating input; firmware fallback:", sample["code"])
        return
    print("Captured:", voltage, "V; predicted code", min(1023,max(0,math.floor(1024*voltage/ref))),
          "reported", sample["code"])
    # Compare only with the matching lab 22 circuit: 1 kΩ and a 5 V step.
    if not sample["first"] or not data["signals"] or not {"g14","C1","R1"} <= data["signals"][0]["values"].keys():
        return
    for uf in (1,2):
        tau = 1000*uf*1e-6
        analytic = 5*(1-math.exp(-t/tau))
        steps, remainder = divmod(sample["cycle"],160)
        simulated = 5*(1-(1+160/hz/tau)**(-steps)/(1+remainder/hz/tau))
        print(f"{uf} µF: closed form {analytic:.6f} V, backward Euler {simulated:.6f} V, code {min(1023,int(1024*simulated/5))}")

path = pathlib.Path("circuitbench.json")
if path.exists():
    inspect_conversion(json.loads(path.read_text()))
else:
    print("Export lab 22 trace JSON as circuitbench.json beside this notebook.")`,
  `import json, math, pathlib
# At steady state the end of one discharge is the next starting voltage.
# A 25 Ω output resistance is in series with the filter for both levels.
def filter_prediction(compare, closed):
    r2 = 1 / (1/9000 + 1/0.1) if closed else 9000
    tau = (25 + 1000 + r2) * 1e-6
    period = 510 * 64 / 16e6
    duty = compare / 255
    a = math.exp(-period * duty / tau)
    b = math.exp(-period * (1-duty) / tau)
    high = 5 * (1-a) / (1-a*b)
    low = high * b
    return tau*1000, 5*duty, low, high, high-low

print("Wiper / S1 / tau (ms) / mean / minimum / maximum / Vpp (V)")
for percent, compare in [(25,64), (50,128), (75,192)]:
    for closed in (True,False):
        print(percent, "closed" if closed else "open", *(round(x,4) for x in filter_prediction(compare,closed)))

# Recompute from raw events. Weight held values by time, excluding the right edge.
def filter_stats(rows, start, end):
    if end <= start:
        return
    samples = []
    for i, row in enumerate(rows):
        t = int(row["tPs"])
        if t >= end:
            break
        next_t = int(rows[i+1]["tPs"]) if i+1 < len(rows) else end
        duration = min(next_t,end) - max(t,start)
        if duration > 0:
            v = row["values"]
            if v.get("A1") is None or v.get("GND") is None:
                return
            samples.append((duration,v["A1"]-v["GND"]))
    if sum(dt for dt,v in samples) != end-start:
        return
    mean = math.fsum(dt*v for dt,v in samples)/(end-start)
    rms = math.sqrt(math.fsum(dt*v*v for dt,v in samples)/(end-start))
    values = [v for dt,v in samples]
    return mean, max(values)-min(values), rms

def between_cursors(data):
    scope = data.get("scope", {})
    marks = sorted(map(int, scope.get("cursorPs", [])))
    if len(marks)==2 and int(scope["startPs"]) <= marks[0] and marks[1] <= int(scope["endPs"]):
        return filter_stats(data["signals"], *marks)

# For the starter, identify the bypass from current, not a filename or dial label.
def bypass(v):
    if any(v.get(k) is None for k in ("R1","R2","S1","D9","A1")):
        return
    i, tail, switch = (abs(v[k]) for k in ("R1","R2","S1"))
    if i < 1e-9 or abs(i-tail-switch) > 1e-10:
        return
    closed = switch > tail
    expected = 1000 + (1/(1/9000+1/0.1) if closed else 9000)
    if abs(abs(v["D9"]-v["A1"])/i - expected) < 0.001:
        return closed

def filter_fit(data, stats):
    if not stats or data.get("board")!="uno" or data.get("clockHz")!=16000000:
        return
    a,b = sorted(map(int,data["scope"]["cursorPs"]))
    # A drive change can follow another solve on the very same tick.
    rows = {int(s["tPs"]):s for s in data["signals"] if int(s["tPs"]) <= b}
    edges, last = [], None
    for t,row in rows.items():
        bit = row["bits"].get("D9")
        if bit not in (0,1) or row.get("rewired"):
            edges = []
        elif last in (0,1) and bit != last:
            edges.append((t,bit))
        last = bit
    if [bit for t,bit in edges[-5:]] != [1,0,1,0,1]:
        return
    start, prev_fall, rise, fall, end = [t for t,bit in edges[-5:]]
    if (rise,end) != (a,b):
        return
    previous = filter_stats(data["signals"], start, rise)
    if not previous or max(abs(x-y) for x,y in zip(previous[:2],stats[:2])) > 0.002:
        return
    holds = [s for s in data.get("adc",[]) if s["pin"]=="A0" and s["ready"]*62500 <= start]
    if not holds or holds[-1]["voltage"] is None:
        return
    held, code = holds[-1]["voltage"], holds[-1]["code"]
    for left,mid,right in [(start,prev_fall,rise), (rise,fall,end)]:
        if abs((right-left)/62500 - 32640)>6 or abs((mid-left)/62500 - 128*(code//4))>6:
            return
    closed = bypass(rows[rise]["values"])
    if closed is None:
        return
    for t,row in rows.items():
        if t>=start and (row["values"].get("A0")!=held or bypass(row["values"])!=closed):
            return
    # Unlike the integral, this fit uses the voltage AT the right endpoint.
    v0, vh, v1 = [rows[t]["values"]["A1"] for t in (rise,fall,end)]
    if v1 is None or not (0<v1<vh<5 and 0<v0<vh):
        return
    up = (fall-rise)/1e9 / math.log((5-v0)/(5-vh))
    down = (end-fall)/1e9 / math.log(vh/v1)
    tau = filter_prediction(code//4, closed)[0]
    # Effective exponential time constant for repeated 10 µs Euler steps.
    effective = 0.01 / math.log1p(0.01/tau)
    return closed, held, code, up, down, tau, effective

files = sorted(pathlib.Path(".").glob("filter-*.json"))
if not files:
    files = list(pathlib.Path(".").glob("circuitbench.json"))
pairs = {}
for path in files:
    data = json.loads(path.read_text())
    stats = between_cursors(data)
    if not stats:
        print(path, "· need two distinct cursors and complete A1 coverage")
        continue
    mean, ripple, rms = stats
    ac = math.sqrt(max(0,rms*rms-mean*mean))
    print(path, "· A1 mean %.6f V · Vpp %.6f V · RMS %.6f V · AC only %.6f V" % (*stats,ac))
    fit = filter_fit(data,stats)
    if not fit:
        print("  Interval only. Check starter wiring, settling and D9 cycle marks.")
        continue
    closed, held, code, up, down, tau, effective = fit
    print("  S1", "closed" if closed else "open", f"· A0 {held:g} V → {code}")
    print(f"  τ (ms) · fitted up/down {up:.6f}/{down:.6f} · RC {tau:.6f} · Euler {effective:.6f}")
    pairs.setdefault((held,code), {}).setdefault(closed, []).append(stats)
for (held,code), runs in pairs.items():
    if len(runs.get(True,[]))==len(runs.get(False,[]))==1:
        first, second = runs[True][0], runs[False][0]
        if first[1]>0:
            print(f"A0 {held:g} V · opening S1: Vpp change {100*(second[1]/first[1]-1):+.2f}% · mean change {1e6*(second[0]-first[0]):+.3f} µV")
if not files:
    print("Mark a cycle at each S1 setting. Export filter-a.json and filter-b.json beside this notebook.")`,
  `import csv, itertools, pathlib

# A shift register has no numeric bit-order setting. It moves one place
# per sample edge. Only the controller assigns weights to those places.
def shift(tx, lsb, preload=0x96):
    register = preload
    for byte in tx:
        reply = 0
        for i in range(8):
            bit = i if lsb else 7-i
            reply |= (register >> 7) << bit
            register = ((register << 1) & 255) | ((byte >> bit) & 1)
        yield reply

for lsb in [False, True]:
    print("LSB" if lsb else "MSB", "first:", *(f"{v:02X}" for v in shift([0xA6,0x3D,0], lsb)))

def analyse_spi(rows):
    for start, group in itertools.groupby(rows, key=lambda r:r["select_tick"]):
        samples = list(group)
        first = samples[0]
        print("CS at tick", start, "mode", first["mode"], first["order"], "first")
        problems = sorted({s["status"] for s in samples if s["status"] != "ok"})
        if problems:
            print(*problems)
            continue
        # Reassemble both directions from individual bits, ignoring hex columns.
        def words(field):
            return [sum(int(s[field]) << int(s["bit"]) for s in samples[i:i+8])
                    for i in range(0,len(samples),8)]
        tx, rx = words("mosi_bit"), words("miso_bit")
        ticks = [int(s["sample_tick"]) for s in samples]
        delays = [(b-a)/16 for a,b in zip(ticks, ticks[1:])]
        print("MOSI/MISO", *(f"{a:02X}/{b:02X}" for a,b in zip(tx,rx)))
        print("Matches CB8 with preload 96:", rx == list(shift(tx,first["order"]=="LSB")))
        if delays:
            print("Sample spacing (µs):", min(delays), "to", max(delays))

path = pathlib.Path("spi.csv")
if path.exists():
    with path.open(newline="") as file:
        analyse_spi(csv.DictReader(file))
else:
    print("Export lab 24 SPI CSV as spi.csv beside this notebook. Repeat with W4 removed.")`,
  `import csv, itertools, pathlib

# Lab 25: R1 pulls up to 5 V. The selected receiver sinks through 25 Ω.
sink = 5 / (4700 + 25)
print(f"ACK: {1000*sink:.3f} mA and {1000*sink*25:.3f} mV. Released: 5 V.")
print("Address, write byte, read byte:", *(f"{n:02X}" for n in (0x48,0x48<<1,(0x48<<1)|1)))

def thermometer(rows):
    # Derive each wire byte and ninth bit directly from the SDA samples.
    # Do not take the instrument's hex, ACK or direction columns on trust.
    if any(row["status"] != "ok" for row in rows):
        return rows[0]["status"]
    words = []
    for _, group in itertools.groupby(rows, key=lambda row:row["byte"]):
        bits = list(group)
        if [int(b["clock"]) for b in bits] != list(range(1,10)):
            return "Incomplete byte"
        byte = int("".join(b["sda_bit"] for b in bits[:8]),2)
        ack = bits[8]["sda_bit"] == "0"
        words.append((bits[0]["condition"],byte,ack))
    volts = float(rows[8]["sda_volts"])
    current = 1000 * (5-volts) / 4700
    print(f"Clock 9 at tick {rows[8]['sample_tick']}: {volts:.4f} V, {current:.3f} mA through R1")
    print("Wire:", *(f"{op} {n:02X} {'ACK' if ok else 'NACK'}" for op,n,ok in words), "P")
    address = words[0][1] >> 1
    if not words[0][2]:
        return f"No reply at 0x{address:02X}. No measurement."
    if len(words) != 4:
        return "Not a complete CB-T register read"
    reg, data = words[1][1], words[3][1]
    if words != [("S",address*2,True),("",reg,True),("Sr",address*2+1,True),("",data,False)]:
        return "Unexpected address, direction or acknowledgement"
    if reg == 1:
        return f"ID {data:02X}"
    if reg != 0:
        return "Unknown register"
    if data == 0x80:
        return "WAIT: first conversion takes 10 ms"
    temp = data if data < 128 else data-256
    return f"{temp} °C" if -30 <= temp <= 110 else "Outside the CB-T range"

path = pathlib.Path("i2c.csv")
if path.exists():
    with path.open(newline="") as file:
        for start, group in itertools.groupby(csv.DictReader(file), key=lambda row:row["start_tick"]):
            print("START at tick", start)
            print(thermometer(list(group)))
else:
    print("Save lab 25 I²C CSV as i2c.csv here. Try −20 °C and then remove U1.")`,
  `# Lab 26 · bit 0 is bar a, bit 6 is g, bit 7 is the decimal point.
import json, pathlib
patterns = [0x3F,0x06,0x5B,0x4F,0x66,0x6D,0x7D,0x07,
            0x7F,0x6F,0x77,0x7C,0x39,0x5E,0x79,0x71]
def glyph(mask):
    bars = mask & 127
    symbol = f"{patterns.index(bars):X}" if bars in patterns else ("partial" if bars else "dark")
    return symbol + ("." if mask & 128 else "")

one_led = 1000*(5-2)/(25+1000+10)
for n in (1,15,8):
    mask = patterns[n]
    print(f"{n:X}: codes {64*n}–{64*n+63}, mask {mask:02X}, total {mask.bit_count()*one_led:.3f} mA")
print("8 without g:", glyph(patterns[8] & ~(1<<6)))

# Pause after the new digit settles. Export the scope trace, not the serial CSV.
def read_display(path):
    data = json.loads(path.read_text())
    rows = data["signals"]
    pins = ["DIS1"+s for s in ("A","B","C","D","E","F","G","DP")]
    if rows and all(rows[-1]["values"].get(pin) is not None for pin in pins):
        currents = [rows[-1]["values"][pin] for pin in pins]
        mask = sum(1<<i for i, amps in enumerate(currents) if amps > 1e-9)
        print(f"{path.stem}: Measured {glyph(mask)} · mask {mask:02X} · g {1000*currents[6]:.3f} mA · total {1000*sum(currents):.3f} mA")
    else:
        print("No complete DIS1 sample in this capture.")
    return data

path = pathlib.Path("circuitbench.json")
if path.exists():
    read_display(path)

# Put this notebook beside the unpacked classroom pack's traces folder.
cases = [pathlib.Path("traces", name+".json") for name in ${JSON.stringify(displayClass.experiments.map((e) => e.name))}]
for a,b in zip(cases[::2], cases[1::2]):
    if a.exists() and b.exists():
        left, right = read_display(a), read_display(b)
        for field in ("hash", "endPs", "adc", "serial"):
            print(field, "matches" if left[field] == right[field] else "differs")
        times = lambda data: [row["tPs"] for row in data["signals"]]
        print("Matching electrical timestamps:", times(left) == times(right))
    elif not path.exists():
        print("Optional: compare", a, "with", b, "or export lab 26 as circuitbench.json.")`,
  `# Lab 27 · infer direction from measured A/B levels. Four net steps per click.
import csv, pathlib
ring = ["11", "01", "00", "10"]
def increment(before, after):
    distance = (ring.index(after) - ring.index(before)) % 4
    return [0, 1, None, -1][distance]

for levels in (ring + ["11"], ["11"] + ring[::-1], ["11", "00"]):
    print(" → ".join(levels), [increment(a,b) for a,b in zip(levels, levels[1:])])

path = pathlib.Path("encoder.csv")
if path.exists():
    with path.open(newline="") as file:
        edges = list(csv.DictReader(file))
    net = ambiguous = falls = 0
    for edge in edges:
        change = increment(edge["from_a"]+edge["from_b"], edge["to_a"]+edge["to_b"])
        falls += edge["from_a"] == "1" and edge["to_a"] == "0"
        ambiguous += change is None
        net += change or 0
        if str(change if change is not None else "SKIP") != edge["delta"] or net != int(edge["net_quarters"]):
            print("Check tick", edge["tick"])
    print(len(edges), "retained transitions;", falls, "A falls;", ambiguous, "ambiguous")
    print("Net observed steps:", net, "equivalent to", net/4, "clicks")
    if ambiguous or any(e["clipped"] == "1" or int(e["gaps_before"]) for e in edges):
        print("Incomplete motion: compare only observed steps, not absolute position.")
else:
    print("Save encoder.csv here. With bounce on, compare Raw and 1 ms stable exports.")`,
  `# Lab 28 · test for aliasing and measure edge-to-marker delay.
import csv, pathlib, statistics
ring = ["11", "01", "00", "10"]
for stride in (1, 2, 3, 4):
    print("Sample every", stride, "changes:", " → ".join(ring[i*stride%4] for i in range(5)))

def compare_markers(rows):
    # One interval per input change. The last ends at the capture boundary.
    for method in ("poll", "isr"):
        delays = []
        for row in rows:
            if row[method+"_status"] != "observed":
                continue
            start, stop = int(row["edge_tick"]), int(row["until_tick"])
            marker = int(row[method+"_tick"])
            assert start < marker <= stop and (marker < stop or row["boundary"] == "end")
            assert marker-start == int(row[method+"_delay_ticks"])
            delays.append((marker-start)/16)
        print(method.upper(), len(delays), "of", len(rows), "intervals with one clear marker")
        if delays:
            print("  min, median, max (µs):", min(delays), statistics.median(delays), max(delays))
    if any(r["clipped"]=="1" or int(r["gaps_before"]) or r["boundary"]=="gap" for r in rows):
        print("Incomplete trace: use only the retained intervals.")
    print("No marker by the end of a recording does not rule out a later response.")

path = pathlib.Path("interrupts.csv")
if path.exists():
    with path.open(newline="") as file:
        intervals = list(csv.DictReader(file))
    compare_markers(intervals)
else:
    print("Export interrupts.csv from lab 28. Try 01 Busy and 02 Quick before 04 Alias.")`,
  `# Lab 29 · Two dividers, one display. Both switches start closed.
import csv, math, pathlib

def predict_greenhouse(lux, celsius):
    light = 10000 * (lux / 10)**-0.7
    heat = 10000 * math.exp(3950 * (1/(celsius+273.15) - 1/298.15))
    # Lower arm: 10 kΩ resistor plus the 0.1 Ω DIP contact.
    return [int(1024 * 10000.1 / (r + 10000.1)) for r in (light, heat)]

for temp in [25, 32, 35, 32, 30]:
    a4, a5 = predict_greenhouse(500, temp)
    print(f"500 lx, {temp} °C → A4 {a4}, A5 {a5}")

# Compare high GPIO pins with light from conducting segments, at D8.
def greenhouse_scans(rows):
    bars = ['a','b','c','d','e','f','g','dp']
    if rows and any(int(rows[0][k]) for k in ('clipped','rewired','skipped')):
        print("Only retained scans shown. Check missing markers or edits.")
    for row in rows:
        stamp = int(row['d8_tick'])
        light, heat = int(row['a4_tick']), int(row['a5_tick'])
        assert light < heat < stamp
        def describe(pin):
            if int(row[pin+'_fallback']):
                return 'floating (fallback ' + row[pin+'_code'] + ')'
            return row[pin+'_code']
        delay = (heat - light) / 16
        print(f"{stamp/16000:.4f} ms · {delay:g} µs between holds · A4 {describe('a4')} · A5 {describe('a5')}")
        if not row['high_mask'] or not row['lit_mask']:
            print("  Missing pin or display reading")
            continue
        high, lit = int(row['high_mask']), int(row['lit_mask'])
        different = [name for i,name in enumerate(bars) if (high ^ lit) & (1<<i)]
        print(f"  GPIO {high:02X}, DIS1 {lit:02X}, {1000*float(row['display_A']):.3f} mA · check:", different)

path = pathlib.Path('greenhouse.csv')
if path.exists():
    with path.open(newline='') as file:
        greenhouse_scans(list(csv.DictReader(file)))
else:
    print("Export greenhouse.csv. Try 04 and 07. Which GPIO levels disagree with the display?")

# Timing → Late or Edge → Timing JSON. Put sampling.json beside this notebook.
# Reconstruct switch state at each hold using the applied ticks, then compare
# with the measured code. Opening the switch pulls a stock divider to 5 V.
import json

def compare_pulse(data):
    assert data["schema"] == "circuitbench.sampling/1" and data["clockHz"] == 16000000
    for trial in data["trials"]:
        start, stop = (e["cycle"] for e in trial["applied"])
        slip = [a - r["cycle"] for a,r in zip((start, stop), data["requested"])]
        scan = trial["scans"][3]
        a, b = scan["light"], scan["heat"]
        gap = (b["cycle"] - a["cycle"]) / 16
        print(trial["program"], "· gap", gap, "µs · applied − requested (ticks)", slip)
        for held in [a, b]:
            tick = held["cycle"]
            # At an exact tie the ADC holds first, then the input changes.
            state = "open" if start < tick <= stop else "closed"
            v = held["voltage"]
            if v is not None:
                assert held["code"] == max(0, min(1023, int(1024 * v / held["reference"])))
            print(" ", held["pin"], tick, state, "fallback" if v is None else "code", held["code"])
        print("  D8 update", scan["tick"] - b["cycle"], "ticks after A5")

path = pathlib.Path("sampling.json")
if path.exists():
    compare_pulse(json.loads(path.read_text(encoding="utf-8")))
else:
    print("Open Timing and export Timing JSON. Can the same pulse reach A4 in one run and A5 in the other?")`,
  `# Lab 30 · ESP32-C3 teaching model. Voltage comes from the circuit;
# a raw code alone cannot recover a voltage above the input range.
import csv, math, pathlib

def c3_code(volts):
    return math.floor(4096 * volts / 2.5) if 0 < volts < 2.5 else (4095 if volts >= 2.5 else 0)

def wiper(pct, load=None):
    top, bottom = max(1, (100-pct)*100), max(1, pct*100)  # Ω, including the end stops
    if load is not None:
        bottom = bottom * load / (bottom + load)
    return 3.3 * bottom / (top + bottom)

print("First voltage in bin 4095:", 4095 * 2.5 / 4096, "V. Above 2.5 V the input is clipped.")
for load in [None, 10000]:
    predicted = [c3_code(wiper(i, load)) for i in range(101)]
    print("RV1 alone" if load is None else "10 kΩ to ground",
          "· first 4095 at", predicted.index(4095), "%")
    for i in [0, 25, 50, 75, 76, 85, 86, 100]:
        print(f"  {i:3}% · {wiper(i, load):.6f} V → {predicted[i]}")

def c3_samples(file):
    fields = "event pin teaching_tick bits attenuation full_scale_V input_V raw_code fallback saturated".split()
    reader = csv.DictReader(file, strict=True)
    if sorted(reader.fieldnames or []) != sorted(fields):
        raise ValueError("Expected a C3 ADC CSV. Choose See bits → Export ADC CSV in Lab 30.")
    rows = list(reader)
    if not 1 <= len(rows) <= 512 or any(None in r or None in r.values() for r in rows):
        raise ValueError("Check row lengths and the retained sample count.")
    rows.sort(key=lambda r: int(r["event"]))
    event, tick = int(rows[0]["event"]) - 1, 0
    if event < 0:
        raise ValueError("Event numbers start at 1.")
    # A retained window can begin after the last good conversion.
    last = None if event else 0
    samples = []
    for r in rows:
        n, t, code = int(r["event"]), int(r["teaching_tick"]), int(r["raw_code"])
        if n != event+1 or t < tick+160 or t % 160 or not 0 <= code <= 4095:
            raise ValueError(f"Check event number, teaching tick and raw code at #{n}.")
        if (r["pin"], r["bits"], r["attenuation"], float(r["full_scale_V"])) != (
                "IO0", "12", "ADC_ATTEN_DB_11", 2.5):
            raise ValueError(f"Unexpected ADC configuration at #{n}.")
        if r["fallback"] == "1":
            if r["input_V"] or r["saturated"] or (last is not None and code != last):
                raise ValueError(f"Inconsistent floating sample at #{n}.")
            volts = None
        else:
            volts = float(r["input_V"])
            if not math.isfinite(volts) or r["fallback"] != "0" or code != c3_code(volts):
                raise ValueError(f"Check voltage and code at #{n}.")
            if r["saturated"] != str(int(not 0 <= volts <= 2.5)):
                raise ValueError(f"Check saturation at #{n}.")
        samples.append((t, volts, code))
        last, event, tick = code, n, t
    return samples

path = pathlib.Path("lab30.csv")
if path.exists():
    try:
        with path.open(newline="", encoding="utf-8-sig") as file:
            measured = c3_samples(file)
    except (OSError, csv.Error, ValueError) as error:
        print("Skipped", path, "·", error)
    else:
        print("Teaching tick · solved IO0 · raw code")
        for t, v, code in measured:
            if v is None:
                print(t, "· floating · skipped fallback", code)
            else:
                print(f"{t} · {v:.9f} V → {code}", "· clipped" if not 0 <= v <= 2.5 else "")
        top = {v for _, v, code in measured if v is not None and code == 4095}
        print("Distinct measured voltages giving 4095:", len(top))
else:
    print("Save the C3 ADC export as lab30.csv. Compare teaching ticks with your notes.")`,
  `# Lab 31 · IO4 PWM. Predict the mean for a red LED with the starter load.
import json, math, pathlib

def pwm_fraction(code, bits):
    levels = 2**bits
    return 1 if code == levels - 1 else code / levels

on_A = (3.3 - 2) / (25 + 1000 + 10)  # pad, R1 and LED slope in Ω
for code in (0, 64, 128, 192, 254, 255):
    d = pwm_fraction(code, 8)
    print(f"{code:3} · {100*d:7.3f}% · mean IO4 {d*(3.3-25*on_A):.6f} V · LED1 {1000*d*on_A:.6f} mA")

def teaching_tick(ps):
    if not isinstance(ps, str) or not ps.isdecimal() or int(ps) % 62500:
        raise ValueError("Expected whole teaching ticks (62500 ps each).")
    return int(ps) // 62500

def io4_interval(data):
    # The timer describes intent. Use electrical events, not a cursor label,
    # to measure how long the pin was high and how much current flowed.
    if (data["schema"], data["board"], data["engine"], data["engineVersion"], data["clockHz"],
        data["interpolation"], data["units"]["IO4"], data["units"]["LED1"]) != (
        1, "c3", "C3 teaching", "2", 16000000, "hold", "V", "A"):
        raise ValueError("Choose Export trace JSON in the C3 dimmer with LED1 fitted.")
    timer = data["ledc"]
    if timer["model"] != "LEDC-1" or timer["pin"] != "IO4":
        raise ValueError("Expected the IO4 teaching timer.")
    bits, code, hz = timer["resolutionBits"], timer["duty"], timer["frequencyHz"]
    origin, since = timer["startTick"], timer.get("activeSinceTick")
    end = teaching_tick(data["endPs"])
    period, high = timer["periodTicks"], timer["highTicks"]
    if (not all(type(x) is int for x in (bits, code, hz, origin, since, period, high))
        or not 4 <= bits <= 10 or not 0 <= code < 2**bits or hz not in (500,1000,2000)
        or period*hz != 16000000 or not 0 <= origin < since <= end or (since-origin) % period):
        raise ValueError("Check the IO4 timer or step until after the first rollover.")
    ideal = pwm_fraction(code, bits)
    if high != math.floor(period*ideal + 0.5):
        raise ValueError("The duration in the timer record disagrees with the duty code.")

    # Reassemble by event ID. At a shared tick only the final state lasts.
    rows = sorted(data["signals"], key=lambda r: r["id"])
    states, previous, after = {}, -1, since
    for i, r in enumerate(rows):
        t = teaching_tick(r["tPs"])
        if type(r["id"]) is not int or r["id"] != i or not previous <= t <= end:
            raise ValueError("Missing event or reversed time.")
        if r.get("rewired"):
            after = max(after, t + 1)
        states[t] = (r["bits"]["IO4"], r["values"])
        previous = t
    times = list(states)
    if not times or end - max(after, times[0]) < period:
        raise ValueError("Step again for a complete interval with this code and wiring.")
    if 0 < ideal < 1:
        rises = [b for a,b in zip(times, times[1:]) if b >= after
                 and (states[a][0], states[b][0]) == (0,1)]
        if len(rises) < 2:
            raise ValueError("Need two observed IO4 rises.")
        a, b = rises[-2:]
        if (b-a != period or (a-origin) % period or end-b >= period):
            raise ValueError("Check pulse spacing and the most recent rise.")
        measured_hz = 16000000 / (b-a)
    else:
        a, b, measured_hz = end-period, end, None  # observe a level; no measured frequency

    high_time = volt_ticks = amp_ticks = 0
    for t, stop in zip(times, times[1:] + [end]):
        left, right = max(a, t), min(b, stop)
        if right <= left:
            continue
        bit, values = states[t]
        v, amps = values["IO4"], values["LED1"]
        if (type(bit) is not int or bit not in (0,1) or
            not all(type(x) in (int,float) and math.isfinite(x) for x in (v,amps))):
            raise ValueError("Missing or ambiguous IO4 / LED1 reading.")
        if (bit and right > a + high) or (not bit and left < a + high):
            raise ValueError("The measured IO4 levels do not follow the requested pulse.")
        dt = right - left
        high_time += bit * dt
        volt_ticks += v * dt
        amp_ticks += amps * dt
    return dict(start=a, end=b, code=code, bits=bits, hz=measured_hz, high=high_time,
                mean=volt_ticks/(b-a), meanAmps=amp_ticks/(b-a), ideal=ideal)

files = sorted(pathlib.Path().glob("lab31-*.json"))
if not files:
    print("Optional: save trace exports as lab31-half.json, lab31-fast.json and lab31-open.json.")
for path in files:
    try:
        r = io4_interval(json.loads(path.read_text(encoding="utf-8-sig")))
    except (OSError, ValueError, TypeError, KeyError, AttributeError, OverflowError) as error:
        print("Skipped", path, "·", error)
        continue
    ticks = r["end"] - r["start"]
    observed = r["high"]/ticks
    timing = f'{r["hz"]:.0f} Hz · high {r["high"]/16:.4f} µs' if r["hz"] else "steady · no period"
    print(f'{path} · code {r["code"]} at {r["bits"]} bits · ticks {r["start"]}–{r["end"]}')
    print(f'  {timing} · {100*observed:.4f}% · rounding {r["high"]-ticks*r["ideal"]:+.4f} ticks')
    print(f'  mean IO4 {r["mean"]:.6f} V · mean LED1 {1000*r["meanAmps"]:.6f} mA')`,
  String.raw`# Lab 32 · Predict two lines, then read actual bytes and call ticks.
import json, pathlib, re

message = "é💡"
for symbol in [*message, "\r", "\n"]:
    print(f"{symbol!r:6} U+{ord(symbol):04X}  {symbol.encode('utf-8').hex(' ')}")
print("print(65):", str(65).encode().hex(" "), "· write(65):", bytes([65]).hex())

# Only this exact starter has the following four calls and 10 ms delay.
starter = "${createHash('sha256').update(printSource).digest('hex')}"
def predict_pair():
    tick = 160  # begin
    events = []
    for call in ["é", "💡", "\r\n", "é💡\r\n"]:
        data = call.encode("utf-8")
        events.extend((tick, b) for b in data)
        tick += 1600 * len(data)  # teaching wait, not a baud calculation
    return events, tick - 160 + 10 * 16000

def read_prints(trace):
    m = trace["serialMeta"]
    if (trace["schema"], trace["board"], trace["target"], trace["engine"], trace["engineVersion"],
        trace["clockHz"], trace["timeBase"], m["source"], m["model"], m["timeUnit"], m["formats"]) != (
        1, "c3", "esp32-c3-devkitm-1", "C3 teaching", "2", 16000000, "ordered teaching events",
        "teaching print", "Print-1", "teaching tick", []):
        raise ValueError("Choose Export trace JSON from the C3 serial bytes lesson.")
    digest, end_ps = trace["sourceSha256"], trace["endPs"]
    if not re.fullmatch("[a-f0-9]{64}", digest) or not end_ps.isdecimal() or int(end_ps) % 62500:
        raise ValueError("Check source identity and end time.")
    end, lost, events = int(end_ps)//62500, m["dropped"], trace["serial"]
    if (type(lost) is not int or lost < 0 or lost % 1024 or not isinstance(events, list)
        or len(events) > 4096 or (lost and (len(events) <= 3072 or trace["gap"] is not True))):
        raise ValueError("Invalid retention window.")
    times, data = [], bytearray()
    for event in events:
        t, b = event["cycle"], event["byte"]
        if (type(t) is not int or not 160 <= t <= end or (times and t < times[-1])
            or type(b) is not int or not 0 <= b <= 255):
            raise ValueError("Invalid byte or tick order.")
        times.append(t)
        data.append(b)
    if digest == starter:
        pattern, period = predict_pair()
        def predicted(i):
            pair, pos = divmod(i, len(pattern))
            t, b = pattern[pos]
            return t + pair * period, b
        if (any(predicted(lost+i) != event for i, event in enumerate(zip(times, data)))
            or predicted(lost + len(data))[0] < end or (times and times[-1] == end)):
            raise ValueError("Starter bytes or call ticks disagree with the independent prediction.")
    rows = []
    start = None if lost else 0  # a clipped first fragment has no known beginning
    for i, b in enumerate(data):
        if b != 10:
            continue
        if start is not None:
            raw = bytes(data[start:i+1])
            ending = "CRLF" if raw.endswith(b"\r\n") else "LF"
            body = raw[:-2] if ending == "CRLF" else raw[:-1]
            try:
                text = body.decode("utf-8")
                points = len(text)
            except UnicodeDecodeError:
                text, points = None, None  # do not count replacement characters
            ticks = times[start:i+1]
            rows.append(dict(first=lost+start+1, last=lost+i+1, raw=raw, text=text, points=points,
                             ending=ending, calls=len(set(ticks)), ticks=(ticks[0], ticks[-1])))
        start = i + 1
    return rows

files = sorted(pathlib.Path().glob("lab32-*.json"))
if not files:
    print("Optional: add lab32-split.json, lab32-endings.json and lab32-raw.json beside this notebook.")
for path in files:
    try:
        trace = json.loads(path.read_text(encoding="utf-8-sig"))
        rows = read_prints(trace)
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as error:
        print("Skipped", path, "·", error)
        continue
    print(path, "·", "verified starter" if trace["sourceSha256"] == starter else "other sketch",
          "· complete lines:", len(rows), "· earlier bytes dropped:", trace["serialMeta"]["dropped"])
    for row in rows[-2:]:
        a, b = row["ticks"]
        label = repr(row["text"]) if row["points"] is not None else "non-UTF-8"
        print(f'  #{row["first"]}–{row["last"]} · {label} + {row["ending"]} · {row["raw"].hex(" ")}')
        print(f'  {len(row["raw"])} bytes · {row["calls"]} calls · ticks {a} → {b} · Δ {b-a}')
    if len(rows) >= 2:
        print("Same bytes including endings?", rows[-2]["raw"] == rows[-1]["raw"])`,
  String.raw`# Lab 33 · Read one SPI transfer twice, using the simulated wires.
import json, pathlib, re

def spi_byte(bits, lsb):
    if len(bits) != 8 or any(type(b) is not int or b not in (0, 1) for b in bits):
        return "??"
    n = sum(b << (i if lsb else 7-i) for i, b in enumerate(bits))
    return f"{n:02X}"

first = [1, 0, 0, 1, 0, 1, 1, 0]
print("Same eight samples · MSB:", spi_byte(first, False), "· LSB:", spi_byte(first, True))

def read_c3_spi(trace):
    ctrl = trace["spi"]
    if (trace["schema"], trace["board"], trace["target"], trace["engine"], trace["engineVersion"],
        trace["timeBase"], trace["clockHz"], ctrl["model"], ctrl["pins"]) != (
        1, "c3", "esp32-c3-devkitm-1", "C3 teaching", "2", "ordered teaching events", 16000000,
        "SPI-1", dict(clock="IO4", miso="IO5", mosi="IO6", select="IO7")):
        raise ValueError("Choose Export trace JSON on the C3 SPI bench.")
    mode, lsb, hz = ctrl["mode"], ctrl["lsb"], ctrl["frequencyHz"]
    if (type(mode) is not int or mode not in range(4) or type(lsb) is not bool
        or hz not in (50000, 100000, 200000) or not re.fullmatch("[a-f0-9]{64}", trace["sourceSha256"])):
        raise ValueError("Check the controller settings and sketch identity.")
    def tick(ps):
        if not isinstance(ps, str) or not ps.isdecimal() or int(ps) % 62500:
            raise ValueError("Expected a whole teaching tick.")
        return int(ps) // 62500
    end = tick(trace["endPs"])
    # Use the last value per tick. Never splice a pulse across a wiring edit.
    levels = {}
    prev = -1
    for row in trace["signals"]:
        t, bits = tick(row["tPs"]), row["bits"]
        if not prev <= t <= end:
            raise ValueError("Check the order and stop time of the events.")
        prev = t
        if row.get("rewired"):
            levels.clear()
        for pin in ("IO4", "IO5", "IO6", "IO7"):
            b = bits[pin]
            if not ((type(b) is int and b in (0,1)) or b in ("X", "Z")):
                raise ValueError("Invalid logic level on " + pin)
        levels[t] = bits
    rows = list(levels.items())
    # A clipped history can begin mid-byte. Require both select transitions.
    starts = [i for i in range(1,len(rows)) if rows[i-1][1]["IO7"] == 1 and rows[i][1]["IO7"] == 0]
    if not starts or ctrl.get("active") is not None or rows[-1][1]["IO7"] != 1:
        raise ValueError("Step until a full selection is visible.")
    a = starts[-1]
    z = next((i for i in range(a+1,len(rows)) if rows[i][1]["IO7"] != 0), None)
    idle = mode >> 1
    if (z is None or rows[z][1]["IO7"] != 1 or
        any(rows[i][1]["IO4"] != idle for i in (a-1, a, z-1, z))):
        raise ValueError("Missing release or unexpected idle clock.")
    edges = []
    for i in range(a+1,z):
        t, bits = rows[i]
        old = rows[i-1][1]
        if bits["IO4"] not in (0,1):
            raise ValueError("Clock is not definite.")
        if old["IO4"] != bits["IO4"]:
            edges.append((t, old, bits))
    if not edges or len(edges) % 16:
        raise ValueError("Incomplete eight-bit transfer.")
    # Read both directions at the same edge. A changing bit is ambiguous.
    samples = edges[(mode & 1)::2]
    def decode(pin, order):
        data = [b.get(pin) if b.get(pin) == old.get(pin) else "X" for _,old,b in samples]
        return [spi_byte(data[i:i+8], order) for i in range(0,len(data),8)]
    def words(order):
        return list(zip(decode("IO6", order), decode("IO5", order)))
    # Exclude the gaps between transfer calls from the clock measurement.
    deltas = {right[0]-left[0] for i,(left,right) in enumerate(zip(edges,edges[1:])) if i % 16 != 15}
    if len(deltas) != 1 or 2 * deltas.pop() * hz != trace["clockHz"]:
        raise ValueError("Measured half periods disagree with the selected clock.")
    matched = words(lsb)
    last = ctrl["last"]
    if (any(type(last[k]) is not int or not 0 <= last[k] <= 255 for k in ("rx","tx","heldMask","changedMask"))
        or last["endTick"] != edges[-1][0] or last["startTick"] != edges[-16][0]-8000000//hz
        or any(value != "??" and int(value,16) != last[key] for value,key in zip(matched[-1], ("tx","rx")))):
        raise ValueError("Check the last controller word against the wire data.")
    held = [int(b["IO5"] in ("X","Z")) for _,old,b in samples[-8:]]
    changed = [int(b["IO5"] in (0,1) and old["IO5"] != b["IO5"]) for _,old,b in samples[-8:]]
    if (last["heldMask"], last["changedMask"]) != (int(spi_byte(held,lsb),16), int(spi_byte(changed,lsb),16)):
        raise ValueError("The final MISO uncertainty flags do not match the sample edges.")
    if trace["sourceSha256"] == "${createHash('sha256').update(spiSource).digest('hex')}":
        # This sketch writes each reply as a raw byte at its last clock edge.
        printed = [e for e in trace["serial"] if rows[a][0] <= e["cycle"] <= rows[z][0]]
        if ((mode,lsb,hz,trace["serialMeta"]["model"]) != (0,False,100000,"Print-1")
            or len(matched) != 3 or len(printed) != 3):
            raise ValueError("Expected mode 0 MSB, 100 kHz and three raw prints for this starter.")
        for i, (tx,rx) in enumerate(matched):
            t, event = edges[16*i+15][0], printed[i]
            if (tx not in ("??", ["A6","3D","00"][i]) or event["cycle"] != t
                or type(event["byte"]) is not int or not 0 <= event["byte"] <= 255
                or (rx != "??" and event["byte"] != int(rx,16)) or (i == 2 and event["byte"] != last["rx"])):
                raise ValueError("Starter and wire data disagree at tick " + str(t))
    return dict(select=(rows[a][0], rows[z][0]), ticks=[t for t,_,_ in samples],
                sketch=matched, reversed=words(not lsb), chip=decode("e18",lsb))

files = sorted(pathlib.Path().glob("lab33-*.json"))
if not files:
    print("Optional: add lab33-msb.json, lab33-lsb.json and lab33-open.json beside this notebook.")
for path in files:
    try:
        data = read_c3_spi(json.loads(path.read_text(encoding="utf-8-sig")))
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as error:
        print("Skipped", path, "·", error)
        continue
    ticks = data["ticks"]
    print(path, "· CS ticks:", data["select"], "· first eight samples:", ticks[:8])
    print("Measured inside byte 1:", 16000/(ticks[1]-ticks[0]), "kHz")
    for name in ["sketch", "reversed"]:
        print(name, "MOSI/MISO:", *(f"{tx}/{rx}" for tx,rx in data[name]))
    print("MISO at e18 (starter U1 pin 6):", *data["chip"], "· ?? means uncertain")`,
]
if (computations.length !== lessons.length) throw Error('Each lesson needs a notebook prediction')
const cells = [
  md(
    `# CircuitBench · electronics notebook\n\n[Open the 3D bench](${site}) · [Find a lesson](${site}notebook/) · Python 3, standard library only. Compare analytical predictions with exports from the simulator. The linked examples are simulated measurements.`,
  ),
]
lessons.forEach((l, i) =>
  cells.push(
    md(
      `## ${index(i)} · ${l.name}\n\n**Predict:** ${l.question}${l.predict ? ' ' + l.predict : ''}\n\n**Build and measure:** [Launch the circuit](${site}?lab=${i + 1}). ${l.test}` +
        (i === 0 ? `\n\n[Build from a blank board in seven steps](${site}?lab=1&build=1).` : '') +
        (l.key === 'divider'
          ? `\n\n**Check your data:** On the starter, choose a prediction, then **Add R3**. While paused, choose **Export trace JSON** and save it as \`divider-edited.json\`. Why can the new voltage and the last ADC code disagree?`
          : '') +
        (l.key === 'loaded'
          ? `\n\n**Check your data:** With the starter leads, pause after a conversion with each load you want to compare. Keep changing R3 without powering off. Export the final trace as \`divider-sweep.json\`. The cell pairs holds with their circuit state and checks the current balance at A0.`
          : '') +
        (l.key === 'debounce'
          ? `\n\n**Check your data:** In **Compare**, choose **02 Bounce → Export CSV**, then **05 Phase test → Export CSV**. Keep the \`switches-*.csv\` files beside this notebook. The cell pairs each request with both measured D2 ticks, checks the ideal prediction and subtracts the two D8 delays. Why would subtracting the D8 ticks alone give a different answer at #1 in case 05?`
          : '') +
        (l.key === 'rc'
          ? `\n\n**Check your data:** Start with **0.5 µF**. Use **Step to τ → +10 µs → Step to 5τ → Log point**. Repeat with **1 µF** and **2 µF** without powering off. Export the final trace JSON as \`rc-charge.json\`. The cell uses each discharge as a new time origin and estimates R1 and C1 from measured voltages and currents. Match its ticks to your notes.`
          : '') +
        (l.key === 'mixer'
          ? `\n\n**Check your data:** Close all three switches. When Serial shows \`R=1 G=1 B=1\`, pause and choose **Export trace JSON**. Save it as \`rgb-7.json\`. In Schematic remove W10 and export again as \`rgb-open.json\`. Compare the final states at the same tick. For other combinations, name each trace \`rgb-N.json\`: add 1 for DS1.1 closed, 2 for DS1.2 and 4 for S1. The filename labels a trial; only the trace supplies measurements.`
          : '') +
        (l.key === 'driver'
          ? `\n\n**Check your data:** With DS1.1 closed, D8 high and the original scope leads, save **Export trace JSON** as \`driver-normal.json\`. Stay paused and swap only CH1. Export \`driver-swap1.json\`. Reset the leads and compare the other R1 presets in \`driver-470.json\` and \`driver-2000.json\`. The cell uses the final held state of each capture and the actual probe order. Does a negative ratio mean a negative resistance? Which load has the widest rounding interval?`
          : '') +
        (l.key === 'bridge'
          ? `\n\n**Check your data:** Stay paused after the first step. With S1 closed, log the **1 kΩ** and **2 kΩ** loads, then **Lift R5**. Save **Export trace JSON** as \`bridge-balance.json\`. Use the starter wiring. The cell checks current balance at both nodes and fits the two loaded points to predict the unloaded voltage. Compare it with the measured difference after lifting R5. Why is the last A0 hold different from the first loaded reading?`
          : '') +
        (l.key === 'latency'
          ? `\n\n**Check your data:** After each guide trial choose **Mark delay → Export trace JSON**. Save as \`latency-a.json\`, \`latency-b.json\` and \`latency-c.json\`. The cell times the pulse and byte from raw events, independently of file order and cursors. Why can two trials with zero startup bytes left to write have different delays? [Compare with a second emulator](https://github.com/dmoliveira/CircuitBench/blob/main/evidence/latency.csv).`
          : '') +
        (l.key === 'filter'
          ? `\n\n**Check your data:** With the starter values, use **Mark cycle → Export trace JSON** at each settled S1 position. Name the files \`filter-a.json\` and \`filter-b.json\`. The cell uses the raw voltages and currents to identify the switch and fit τ independently on each half of the pulse. It compares one pair per A0 setting. It can check agreement of adjacent cycles, but a clipped trace alone cannot verify the whole settling wait. Why does the fitted τ exceed the component prediction by about half a simulation step?`
          : '') +
        (l.board === 'c3' && l.key === 'pwm'
          ? `\n\n**Check your data:** On the starter choose **Step 8 ms → Export trace JSON**. Save as \`lab31-half.json\`. Try **Fast pulses** and save \`lab31-fast.json\`. Restore the example, disconnect W2, step again and save \`lab31-open.json\`. The cell integrates the last complete IO4 cycle from the raw events. Which two experiments have the same duty and different currents? Try code 254 at 2000 Hz. Why does the model round the width by half a tick? [Compare 26 simulated and ngspice readings](https://github.com/dmoliveira/CircuitBench/blob/main/evidence/c3-ledc.csv).`
          : '') +
        (l.key === 'print'
          ? `\n\n**Check your data:** After **Step 1 ms**, choose **Export trace JSON** and save it as \`lab32-split.json\`. Try **Code → Examples → Line endings** and **Text vs byte**, step once each and save \`lab32-endings.json\` and \`lab32-raw.json\`. The cell compares the last two complete lines. It also checks every retained starter byte and teaching tick against a prediction based on the call sequence. Why is Δ zero for one full line? [Compare bytes with compiled Arduino-ESP32](https://github.com/dmoliveira/CircuitBench/blob/main/evidence/c3-print.json).`
          : '') +
        (l.board === 'c3' && l.key === 'shift'
          ? `\n\n**Check your data:** Step 1 ms and choose **Export trace JSON**. Save as \`lab33-msb.json\`. Apply **LSB first** and repeat as \`lab33-lsb.json\`. Disconnect W4 and step again for \`lab33-open.json\`. The cell uses the actual clock edges to read both orders and excludes the waits between bytes. Compare IO5 with e18 on the chip. Why might Serial show 00 when the decoder shows ?? [Check the independent sigrok captures](https://github.com/dmoliveira/CircuitBench/blob/main/evidence/c3-spi.jsonl).`
          : '') +
        (l.sweep
          ? l.board === 'c3'
            ? `\n\n**Check your data:** Choose **See bits → Export ADC CSV** and save the file beside this notebook as \`lab30.csv\`. Match the **Teaching tick** in each note to a row from the same run. A step can include two samples. Which distinct voltages produced 4095? Then add a 10 kΩ resistor between g14 and g20. Predict the first whole-percent setting that will now reach 4095. Compare with the [two measured sweeps](https://github.com/dmoliveira/CircuitBench/blob/main/evidence/c3-adc.csv).`
            : `\n\n**Check your data:** Pause after the sweep. Choose **See bits → Export ADC CSV**, then rename \`adc.csv\` to \`lab${index(i)}.csv\`. Match each **Log sample** note to its **hold tick** in this run. A row is one conversion, not one setting. Compare the full-precision inputs with the predictions below.`
          : '') +
        (l.classroom
          ? `\n\n[Replay challenge](${site}?lab=${i + 1}#notebook)` +
            (l.classroom.zip && l.classroom.pdf
              ? ` · [Classroom ZIP](${l.classroom.zip}) · [Worksheet and key (PDF)](${l.classroom.pdf})\n\n${l.classroom.prompt} ${l.classroom.workbookHint ?? ''}`
              : `\n\n${l.classroom.prompt}`)
          : ''),
    ),
    code(computations[i]),
    md(
      `**Explain:** ${l.why}` +
        (l.figure
          ? `\n\n[Measured example](${site}docs/images/${l.figure.image}) · ${l.figure.caption}`
          : '') +
        `\n\n**Modify:** ${l.change}\n\n**My observations:** …`,
    ),
  ),
)
cells.push(
  md(
    '## Analyse a trace\n\nPause the scope, place a cursor and export trace JSON. Put the file beside this notebook. The following cell uses event times in picoseconds. Each probe reads its last recorded value at or before the cursor, within the capture. Try lab 19 with DS1.1 closed.',
  ),
  code(`import json, pathlib
trace=pathlib.Path("circuitbench.json")
if trace.exists():
    data = json.loads(trace.read_text())
    scope = data.get("scope", {})
    rows = data["signals"]
    default = ["IO5", "IO4"] if data["board"] == "c3" else ["D2", "D8"]
    probes = scope.get("probes") or [{"pin": pin, "reference": "GND"} for pin in default]
    def reading(row, probe):
        pos, neg = probe["pin"], probe.get("reference")
        if not neg:
            return f'{pos} logic {row["bits"].get(pos, "unavailable")}'
        label = f"{pos} − {neg}"
        v = row["values"]
        if pos not in v or neg not in v:
            return label + " unavailable"
        if v[pos] is None or v[neg] is None:
            return label + " floating"
        return f"{label} = {v[pos]-v[neg]:.9f} V"
    if not scope.get("cursorPs"):
        for row in rows[:25]:
            values = row["values"]
            readings = [reading(row, probe) for probe in probes]
            if data["units"].get("LED1") == "A" and values.get("LED1") is not None:
                readings.append(f'LED1 {values["LED1"]*1000:.3f} mA')
            print(int(row["tPs"])/1e9, "ms", " · ".join(readings))
    for stamp in map(int,scope.get("cursorPs",[])):
        row = next((r for r in reversed(rows) if int(r["tPs"])<=stamp),None)
        print("Cursor at",stamp/1e9,"ms")
        if row is None or stamp>int(scope["endPs"]):
            print("Outside recorded interval")
            continue
        for probe in probes:
            print(reading(row, probe))
else:
    print("Save a scope export as circuitbench.json beside this notebook to inspect it.")`),
)
const notebook =
  JSON.stringify(
    {
      nbformat: 4,
      nbformat_minor: 4,
      metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
      cells,
    },
    null,
    2,
  ) + '\n'
writeFileSync('dist/CircuitBench.ipynb', notebook)
if (process.argv.includes('--notebook')) writeFileSync('docs/CircuitBench.ipynb', notebook)

const deps = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages
let licences = readFileSync('NOTICE.md', 'utf8')
for (const dir of Object.keys(deps)) {
  if (!dir || deps[dir].dev) continue
  const file = readdirSync(dir).find((k) => /^licen[cs]e(\.|$)/i.test(k))
  if (!file) throw Error(`Missing licence in ${dir}`)
  licences += `\n\n${dir.slice(13)} ${deps[dir].version}\n${readFileSync(`${dir}/${file}`, 'utf8')}`
}
writeFileSync('dist/ThirdPartyNotices.txt', licences)
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => `${f.parentPath}/${f.name}`.replace(/^dist\//, ''))
  .sort()
writeFileSync('dist/sw.js', offlineWorker(files.map((f) => [f, readFileSync('dist/' + f)])))
