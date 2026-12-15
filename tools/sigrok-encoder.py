# SPDX-License-Identifier: GPL-3.0-or-later
"""Run the unmodified libsigrokdecode Gray code decoder on two-bit level captures."""
import hashlib
import json
import os
from pathlib import Path
import runpy
import sys
from types import SimpleNamespace


def read_module(path, digest):
    source = Path(os.environ['SIGROKDECODE']) / 'decoders' / path
    if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
        raise ValueError('Expected libsigrokdecode-0.5.3: ' + path)
    return runpy.run_path(str(source))


sys.modules['sigrokdecode'] = SimpleNamespace(Decoder=object, OUTPUT_ANN=1)
sys.modules['common.srdhelper'] = SimpleNamespace(**read_module(
    'common/srdhelper/mod.py', '21a970428fa12c05a03bab9358ba1b6d0333512299f6d5c007beb3894805f503'))
Gray = read_module('graycode/pd.py', '1b1b87ea44d67d00e30c0a68e55c7854ef4b248cd31cab7b3486f7b1a67869ad')['Decoder']


class Capture(Gray):
    def __init__(self, levels):
        super().__init__()
        self.events = iter(levels)
        self.options = dict(edges=96, avg_period=0)
        self.steps = []

    def register(self, output):
        return output

    def has_channel(self, i):
        return i < 2

    def put(self, *args):
        pass

    def wait(self, conditions=None):
        # Upstream annotations merge consecutive equal increments and need
        # a later edge to flush. Read the completed state before every wait.
        if self.increment.get() is not None:
            self.steps.append([self.samplenum, self.increment.get(), self.count.get()])
        if conditions is not None and conditions != [{0: 'e'}, {1: 'e'}]:
            raise ValueError(conditions)
        self.samplenum, a, b = next(self.events)
        return a, b


def decode(levels):
    decoder = Capture(levels)
    decoder.start()
    try:
        decoder.decode()
    except StopIteration:
        return decoder.steps


def held(levels, end):
    # Independent offline filter: keep complete intervals lasting at least
    # 1 ms and coalesce repetitions before supplying the decoder with edges.
    out = []
    for row, following in zip(levels, levels[1:] + [[end]]):
        if following[0] - row[0] >= 16000 and (not out or row[1:] != out[-1][1:]):
            out.append(row)
    return out


json.dump([dict(raw=decode(levels), stable=decode(held(levels, end)))
           for end, levels in json.load(sys.stdin)], sys.stdout)
