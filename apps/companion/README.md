# Local edition

Run from the repository root with Python 3.12+, Docker and the web dependencies installed. This is a single-user local lab. The optional services do not run on GitHub Pages.

```sh
npm ci
npm run build
docker build -t circuitbench-uno:1.8.7 apps/companion
npm run companion
```

Open **http://127.0.0.1:4397** → **Code → Compile Uno**. Installation downloads the toolchain. Each build runs with no network, no mounted directories, no devices, an unprivileged UID, a read-only root, temporary workspace and process, memory and time limits. Only one `.ino` and one target are supported. No upload command. The companion receives the application HEX and the browser verifies its SHA-256 before loading it.

## Experimental native C3 fixture

Build the patched emulator outside the project. This lane was run on Apple silicon with Xcode command line tools, Python 3.12, ninja, pkg-config, glib, pixman, gnutls, libslirp and libgcrypt. The QEMU patch is GPL-2.0-or-later. It is tied to the exact commit below.

```sh
root="$PWD"
git clone --depth 1 --branch esp-develop-9.2.2-20261109 https://github.com/espressif/qemu.git ../cb-qemu
cd ../cb-qemu
git rev-parse HEAD  # 7411393a2f61e6f0b05af00276d30780769e0839
git apply "$root/packages/board-c3/qemu-7411393.patch"
CPATH=/opt/homebrew/include:/opt/homebrew/include/pixman-1 LIBRARY_PATH=/opt/homebrew/lib PYTHON=python3.12 sh "$root/tools/build-c3.sh"
export QEMU_C3="$PWD/build/qemu-system-riscv32"
cd "$root"
arduino-cli compile --fqbn esp32:esp32:esp32c3 --output-dir build/pad fixtures/firmware/PadC3
python3 apps/companion/pads.py
npm run companion
```

Use Arduino-ESP32 3.3.7 and Arduino CLI 1.6.0. Select **Native C3 · pad test** in the lower-left board menu. Press the switch and open the return. Real guest code reads the GPIO input register, then updates the output register. The browser solves the output load from that observation. QMP uses private stdio, `-nic none`, a fixed raw snapshot and no public listener. The fixture stops on close or after 60 seconds of inactivity. Use one tab.

This narrow bridge supports the selected chip's normal GPIO function, input enable and pull-up on GPIO5, external low/release and enabled non-inverted software output on GPIO4. Register offsets and masks come from `soc/esp32c3/register/soc/{gpio_reg,io_mux_reg,reg_base}.h` and `gpio_sig_map.h` in the 3.3.7 C3 libraries. It assumes a running peripheral clock. No general pad matrix, ISR verification, hardware timing or native free wiring. The main C3 editor is explicitly a teaching interpreter.

`CB_URL=http://127.0.0.1:4397/ npm run e2e -- -g 'native service'` changes the Uno programme, checks the new serial marker, then exercises the native C3 contact with and without the LED return.
