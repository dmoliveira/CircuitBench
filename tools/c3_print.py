"""Capture raw serial bytes between markers from the fixed PrintC3 image."""
from hashlib import sha256
import json
import os
from pathlib import Path
import selectors
import subprocess
import time


def capture(qemu, image):
    args = [qemu, "-nographic", "-monitor", "none", "-serial", "stdio",
            "-nic", "none", "-icount", "3", "-machine", "esp32c3",
            "-drive", f"file={image},if=mtd,format=raw,snapshot=on"]
    first, last = b"CB32:BEGIN\r\n", b"CB32:END\r\n"
    data = bytearray()
    # Keep the console open until the last marker. QEMU's stdio backend
    # disconnects on an immediate EOF from /dev/null.
    with subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE) as vm, selectors.DefaultSelector() as sel:
        try:
            sel.register(vm.stdout, selectors.EVENT_READ)
            end = time.monotonic() + 18
            while time.monotonic() < end and len(data) < 65536:
                if not sel.select(1):
                    continue
                block = os.read(vm.stdout.fileno(), 1024)
                if not block:
                    break
                data.extend(block)
                if first in data and last in data:
                    start = data.index(first)
                    return bytes(data[start:data.index(last, start) + len(last)])
        finally:
            vm.kill()
            vm.wait(timeout=2)
        raise RuntimeError(f"Missing print markers after {len(data)} bytes: {vm.stderr.read(512)!r}")


if __name__ == "__main__":
    qemu = os.environ.get("QEMU_C3", "qemu-system-riscv32")
    source = Path("fixtures/firmware/PrintC3/PrintC3.ino")
    image = Path("build/print-c3/PrintC3.ino.merged.bin")
    assert image.stat().st_size == 4 * 1024 * 1024
    data = capture(qemu, image)
    # Check the markers, UTF-8 text, literal escapes and binary writes
    # without decoding the console or turning CRLF into LF.
    assert data == (
        'CB32:BEGIN\r\né💡\r\né💡\r\n灯\t"Ω" // \\;\n65A\r\n'.encode()
        + bytes([0, 127, 255, 195, 169]) + b"\r\nCB32:END\r\n"
    ), data.hex(" ")
    record = {
        "qemu": subprocess.check_output([qemu, "--version"], text=True, timeout=5).splitlines()[0],
        "sourceSha256": sha256(source.read_bytes()).hexdigest(),
        "flashSha256": sha256(image.read_bytes()).hexdigest(),
        "hex": data.hex(" "),
    }
    print(json.dumps(record, indent=2))
