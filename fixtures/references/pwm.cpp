// SPDX-License-Identifier: GPL-3.0-or-later
// F03: independent SimulAVR ATmega328 model. One Step clocks the hardware
// once. Count CPU ticks directly, bypassing the nanosecond event scheduler.
#include <cstdio>
#include "atmega668base.h"
#include "flash.h"
#include "net.h"

int main(int argc, char **argv) {
    unsigned mv;
    if (argc != 3 || std::sscanf(argv[2], "%u", &mv) != 1 || mv > 5000) return 1;
    AvrDevice_atmega328 avr;
    avr.Load(argv[1]);
    avr.Reset();
    if (avr.PC || avr.v_supply.GetRawAnalog() != 5.0f) return 2;
    // WriteMem stores the high byte of each instruction first.
    FILE *file = std::fopen("build/dial-simulavr.flash", "wb");
    if (!file) return 3;
    for (unsigned addr = 0; addr < 32768; addr++)
        if (std::fputc(avr.Flash->ReadMemRaw(addr ^ 1), file) == EOF) return 3;
    if (std::fclose(file)) return 3;
    Pin source(mv / 1000.0f);
    Net a0;
    a0.Add(&source);
    a0.Add(avr.GetPin("C0"));
    Pin *d9 = avr.GetPin("B1");
    auto previous = d9->outState;
    for (unsigned cycle = 1; cycle <= 400000; cycle++) {
        bool finished = false;
        if (avr.Step(finished)) return 4;
        if (previous != d9->outState) {
            previous = d9->outState;
            if (previous != Pin::LOW && previous != Pin::HIGH) return 5;
            std::printf("%u D9 %d\n", cycle, previous == Pin::HIGH);
        }
    }
    const int adc = avr.GetRWMem(0x78);
    const int compare = avr.GetRWMem(0x88);
    std::printf("REG %u %u %u %u\n", avr.GetRWMem(0x80), avr.GetRWMem(0x81),
                compare | avr.GetRWMem(0x89) << 8, adc | avr.GetRWMem(0x79) << 8);
}
