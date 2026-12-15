"""Exercise an entire 4 MiB C3 image and capture a bidirectional UART exchange."""
import os
from pathlib import Path
import selectors
import subprocess
import time

image = Path("build/c3/ConsoleC3.ino.merged.bin")
assert image.stat().st_size == 4 * 1024 * 1024
args = [os.environ.get("QEMU_C3", "qemu-system-riscv32"), "-nographic",
        "-monitor", "none", "-serial", "stdio", "-nic", "none", "-icount", "3",
        "-machine", "esp32c3", "-drive", f"file={image},if=mtd,format=raw,snapshot=on"]
with subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT) as vm:
    log = b""
    ready = False
    try:
        sel = selectors.DefaultSelector()
        sel.register(vm.stdout, selectors.EVENT_READ)
        end = time.monotonic() + 18
        while time.monotonic() < end and len(log) < 65536:
            if not sel.select(2):
                continue
            data = os.read(vm.stdout.fileno(), 1024)
            if not data:
                break
            log += data
            if not ready and b"CB01-C3:READY" in log:
                vm.stdin.write(b"?")
                vm.stdin.flush()
                ready = True
            if ready and b"CB01-C3:OK" in log:
                break
    finally:
        vm.kill()
        vm.wait(timeout=2)
        print(log.decode(errors="replace").replace("\r",""))
    assert ready and b"CB01-C3:OK" in log
