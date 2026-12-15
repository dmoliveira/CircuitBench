"""Rebuild the known Uno specimens, without a bootloader or local paths."""
from pathlib import Path
from hashlib import sha256
import subprocess
import json
import shutil
import os
root = Path("fixtures/firmware")
core = "arduino:avr:uno"
def digest(path):
    return sha256(path.read_bytes()).hexdigest()

cli = subprocess.check_output(["arduino-cli","version","--format","json"])
assert json.loads(cli)["VersionString"] == "1.6.0"
platforms = json.loads(subprocess.check_output(["arduino-cli","core","list","--format","json"]))
assert any(p["id"]=="arduino:avr" and p["installed_version"]=="1.8.7" for p in platforms["platforms"])
tools = Path(os.environ.get("AVR_BIN",Path.home()/"Library/Arduino15/packages/arduino/tools/avr-gcc/7.3.0-atmel3.6.1-arduino7/bin"))
manifest = {}
for source in sorted(root.glob("*/*.ino")):
    name=source.stem
    if name.endswith("C3"):
        continue
    output=Path("build")/name
    subprocess.run(["arduino-cli","compile","--fqbn",core,"--output-dir",output,source.parent],check=True,timeout=90)
    hexfile=root/(name+".hex")
    elf=root/(name+".elf")
    shutil.copyfile(output/(source.name+".hex"),hexfile)
    subprocess.run([tools/"avr-objcopy","--strip-debug",output/(source.name+".elf"),elf],check=True)
    elf.chmod(0o644)
    manifest[name]={"source":digest(source),"hex":digest(hexfile),"elf":digest(elf)}
(root/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
