# SPDX-License-Identifier: GPL-3.0-or-later
"""Drive the unmodified libsigrokdecode 0.5.3 SPI decoder from GPIO events.

The runner implements just its Python API v3 host calls. It supplies raw
channel values and edge notifications, never interpreted bits or bytes.
"""
import hashlib
import json
import os
from pathlib import Path
import runpy
import sys
from types import SimpleNamespace


decoder = Path(os.environ['SIGROKDECODE']) / 'decoders/spi/pd.py'
if hashlib.sha256(decoder.read_bytes()).hexdigest() != '57d988e806614821d8aff561eca2f723f8a789e3b334755e8e97471e47bb212d':
    raise ValueError('Expected the SPI decoder from libsigrokdecode-0.5.3')

sys.modules['sigrokdecode'] = SimpleNamespace(
    Decoder=object, OUTPUT_PYTHON=1, OUTPUT_ANN=2, OUTPUT_BINARY=3, OUTPUT_META=4,
    SRD_CONF_SAMPLERATE=5,
)
Spi = runpy.run_path(str(decoder))['Decoder']


class Capture(Spi):
    def __init__(self, data):
        super().__init__()
        self.options = dict(wordsize=8, cs_polarity='active-low',
                            cpol=data['mode'] >> 1, cpha=data['mode'] & 1,
                            bitorder='lsb-first' if data['lsb'] else 'msb-first')
        self.events = iter(data['levels'])
        self.bytes = []
        self.ticks = []
        self.select = []
        self.last = None

    def register(self, output, **kwargs):
        return output

    def has_channel(self, channel):
        return channel in range(4)

    def wait(self, conditions):
        if conditions not in ({}, [{0: 'e'}, {3: 'e'}]):
            raise ValueError('Unexpected wait conditions')
        while True:
            self.samplenum, *levels = next(self.events)
            old, self.last = self.last, levels
            if not conditions:
                return levels
            self.matched = [old[pin] != levels[pin] for pin in (0, 3)]
            if any(self.matched):
                return levels

    def put(self, start, end, output, packet):
        if output != self.out_python:
            return
        kind, a, b = packet
        if kind == 'DATA':
            self.bytes.append([a,b])
        elif kind == 'BITS':
            # Each list is in reverse chronological order, independently
            # of the selected numerical bit order. Copy before decoder reset.
            if [x[1] for x in a] != [x[1] for x in b]:
                raise ValueError('Mismatched sample clocks')
            self.ticks.extend(x[1] for x in reversed(a))
        elif kind == 'CS-CHANGE' and a is not None:
            self.select.append(start)


results = []
for item in json.load(sys.stdin):
    run = Capture(item)
    run.start()
    run.metadata(5, 16000000)
    try:
        run.decode()
    except StopIteration:
        results.append(dict(ticks=run.ticks, words=run.bytes, select=run.select))
json.dump(results, sys.stdout)
