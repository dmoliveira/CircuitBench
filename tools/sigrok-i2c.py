# SPDX-License-Identifier: GPL-3.0-or-later
"""Pass two raw logic channels to the unmodified libsigrokdecode I²C decoder."""
import hashlib
import json
import os
from pathlib import Path
import runpy
import sys
from types import SimpleNamespace


decoder = Path(os.environ['SIGROKDECODE']) / 'decoders/i2c/pd.py'
if hashlib.sha256(decoder.read_bytes()).hexdigest() != 'bd28a545d42d61b2c82688d8a3c056d09af3c968890312159fbc01dc807ea6ba':
    raise ValueError('Expected the I²C decoder from libsigrokdecode-0.5.3')

sys.modules['sigrokdecode'] = SimpleNamespace(
    Decoder=object, OUTPUT_PYTHON=1, OUTPUT_ANN=2, OUTPUT_BINARY=3, OUTPUT_META=4,
    SRD_CONF_SAMPLERATE=5,
)
I2c = runpy.run_path(str(decoder))['Decoder']


class Capture(I2c):
    def __init__(self, levels):
        super().__init__()
        self.options = dict(address_format='shifted')
        self.events = iter(levels)
        self.samplenum, *self.last = next(self.events)
        self.packets = []
        self.ticks = []

    def register(self, output, **kwargs):
        return output

    def wait(self, conditions):
        # API v3: a dictionary ANDs pin conditions; a list ORs dictionaries.
        if isinstance(conditions, dict):
            conditions = [conditions]
        while True:
            self.samplenum, *levels = next(self.events)
            old, self.last = self.last, levels

            def matches(pin, kind):
                return {'h': levels[pin] == 1,
                        'f': levels[pin] < old[pin],
                        'r': levels[pin] > old[pin]}[kind]

            self.matched = [all(matches(i, k) for i, k in cond.items()) for cond in conditions]
            if any(self.matched):
                return levels

    def put(self, start, end, output, packet):
        if output != self.out_python:
            return
        kind, value = packet
        if kind == 'BITS':
            self.ticks.extend(bit[1] for bit in reversed(value))
        else:
            self.packets.append([start, kind, value])
            if kind in ('ACK', 'NACK'):
                self.ticks.append(start)


results = []
for levels in json.load(sys.stdin):
    run = Capture(levels)
    run.start()
    run.metadata(5, 16000000)
    try:
        run.decode()
    except StopIteration:
        results.append(dict(ticks=run.ticks, packets=run.packets))
json.dump(results, sys.stdout)
