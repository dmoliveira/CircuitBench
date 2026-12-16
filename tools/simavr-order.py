"""Build stock and ordered-interrupt controls without editing the simavr checkout."""
from hashlib import sha256
from pathlib import Path
import os
import shlex
import subprocess

root = Path(os.environ["SIMAVR"])
source = (root / "sim/sim_interrupts.c").read_bytes()
assert sha256(source).hexdigest() == "b90858de6b96370bd6199e5552d568d2a34b82c86da6eddc1e38a83b0dc3fd07"
archive, = root.glob("obj-*/libsimavr.a")
cc = ["cc", "-O2", "-I" + str(root / "sim")]
elf = shlex.split(subprocess.check_output(
    ["pkg-config", "--cflags", "--libs", "libelf"], text=True, timeout=10))
Path("build").mkdir(exist_ok=True)

# In v1.7 the RHS advances pending.read. Capture the destination before
# the call, then use exactly the same FIFO read and interrupt priority.
slot = b"(table->pending.read + mini) % avr_int_pending_fifo_size"
old = b"table->pending.buffer[" + slot + b"] ="
assert source.count(old) == 1
ordered = source.replace(old, b"int slot = " + slot + b";\n\ttable->pending.buffer[slot] =")
for name, data in [("ref", None), ("stock", source), ("ordered", ordered)]:
    objects = []
    if data:
        objects.append(f"build/irq-{name}.o")
        subprocess.run(cc + ["-c", "-x", "c", "-", "-o", *objects],
                       input=data, timeout=20, check=True)
    subprocess.run(cc + ["fixtures/references/greenhouse.c", *objects, archive, *elf,
                         "-o", "build/greenhouse-" + name], timeout=20, check=True)
    print("Built", name)
