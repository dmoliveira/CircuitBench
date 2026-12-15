"""Fixed-image QMP probe for the CircuitBench C3 pin extension. No TCP listeners."""
import json
import os
import selectors
import subprocess
import time
from pathlib import Path

image = Path("build/pad/PadC3.ino.merged.bin")
assert image.stat().st_size == 4 * 1024 * 1024
args = [os.environ.get("QEMU_C3", "qemu-system-riscv32"), "-nographic",
        "-monitor", "none", "-serial", "file:build/pad/uart.log", "-nic", "none",
        "-icount", "3", "-machine", "esp32c3", "-qmp", "stdio",
        "-drive", f"file={image},if=mtd,format=raw,snapshot=on"]

class Pads:
    def __init__(self):
        self.vm = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0)
        self.sel = selectors.DefaultSelector()
        self.sel.register(self.vm.stdout, selectors.EVENT_READ)
        self.buf = b''
        try:
            self.qmp('qmp_capabilities')
        except Exception:
            self.stop()
            raise

    def qmp(self, name, **args):
        msg = json.dumps({'execute': name, 'arguments': args}) + '\n'
        self.vm.stdin.write(msg.encode())
        end = time.monotonic() + 4
        while time.monotonic() < end:
            if b'\n' not in self.buf:
                if not self.sel.select(2):
                    continue
                chunk = os.read(self.vm.stdout.fileno(), 8192)
                if not chunk:
                    raise RuntimeError("QEMU closed the channel")
                self.buf += chunk
                continue
            line, self.buf = self.buf.split(b'\n', 1)
            if not line.startswith(b'{'):
                continue
            packet = json.loads(line)
            if 'return' in packet:
                return packet['return']
            if 'error' in packet:
                raise RuntimeError(packet['error']['desc'])
        raise TimeoutError(name)

    def get(self, name):
        return self.qmp("qom-get", path="/machine/gpio", property="cb-"+name)

    def state(self):
        return {key:self.get(key) for key in
                ["mux4","mux5","func4","enable","low","in","latch","out","input-ns","output-ns"]}

    def drive(self, low):
        self.qmp("qom-set", path="/machine/gpio", property="cb-low", value=32 if low else 0)

    def settle(self, low):
        self.drive(low)
        deadline = time.monotonic()+5
        while time.monotonic()<deadline:
            if self.get("enable")&48==16 and self.get("in")==int(not low)*32 and self.get("out")==int(low)*16:
                return self.state()
        raise TimeoutError("GPIO response timeout: " + str(self.state()))

    def stop(self):
        self.sel.close()
        self.vm.kill()
        self.vm.wait(timeout=3)

def probe():
    pads=Pads()
    try:
        # All checks read independent GPIO state; no UART parsing.
        for low in [False,True,False,True,False]:
            state=pads.settle(low)
            print(json.dumps(state),flush=True)
            assert state['mux4'] & 0x7000 == 0x1000
            assert state['mux5'] & 0x7300 == 0x1300
            assert state['func4'] & 511 == 128
            assert state['enable'] & 48 == 16 and state['in'] == int(not low)*32
            assert state['out'] == int(low)*16
            if state['output-ns']:
                assert state['input-ns'] <= state['output-ns']
    finally:
        pads.stop()

if __name__ == "__main__":
    probe()
