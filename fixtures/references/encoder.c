// SPDX-License-Identifier: GPL-3.0-or-later
// CountTurns / BusyTurns on stock simavr v1.7. Optional argument = DIP mask.
// Input is the end tick, then rows of
// observed D2,D3 levels and their deadlines. No CPU instructions between pins.
#include <stdint.h>
#include <stdio.h>
#include "sim_avr.h"
#include "sim_elf.h"
#include "sim_interrupts.h"
#include "avr_ioport.h"
#include "avr_uart.h"

static avr_t *avr;
static void event(avr_irq_t *irq, uint32_t value, void *label) {
    printf("%llu %s %u\n", (unsigned long long)avr->cycle, (char *)label, value);
}

static int advance(unsigned until) {
    while (avr->cycle < until) {
        int state = avr_run(avr);
        if (state == cpu_Crashed || state == cpu_Done) return 1;
    }
    return 0;
}

int main(int argc, char **argv) {
    elf_firmware_t fw = {0};
    unsigned end, tick, a, b, previous = 0;
    if ((argc != 2 && argc != 3) || elf_read_firmware(argv[1], &fw) ||
        scanf("%u", &end) != 1 || end > 16000000) return 1;
    const int busy = argc == 3;
    if (busy && (argv[2][0] < '0' || argv[2][0] > '3' || argv[2][1])) return 1;
    const unsigned grounded = busy ? (argv[2][0] - '0') << 4 : 0;
    avr = avr_make_mcu_by_name("atmega328p");
    avr_init(avr);
    avr_load_firmware(avr, &fw);
    avr->frequency = 16000000;
    avr->vcc = avr->avcc = avr->aref = 5000;
    FILE *file = fopen(busy ? "build/busy-simavr.flash" : "build/turns-simavr.flash", "wb");
    if (!file || fwrite(avr->flash, 1, fw.flashsize, file) != fw.flashsize || fclose(file)) return 2;
    uint32_t flags = 0;
    avr_ioctl(avr, AVR_IOCTL_UART_SET_FLAGS('0'), &flags);
    if (busy) {
        avr_ioport_external_t dip = { .name = 'D', .mask = grounded, .value = 0 };
        if (avr_ioctl(avr, AVR_IOCTL_IOPORT_SET_EXTERNAL('D'), &dip)) return 4;
        avr_irq_register_notify(avr_get_interrupt_irq(avr, AVR_INT_ANY) + AVR_INT_IRQ_RUNNING,
                                event, "VECTOR");
    }
    char *labels[] = { "D8", "D9", "D10", "D11", "D12" };
    for (int pin = 0; pin < (busy ? 5 : 1); ++pin)
        avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_IOPORT_GETIRQ('B'), pin), event, labels[pin]);
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUTPUT), event, "UART");
    avr_irq_t *d2 = avr_io_getirq(avr, AVR_IOCTL_IOPORT_GETIRQ('D'), 2);
    avr_irq_t *d3 = avr_io_getirq(avr, AVR_IOCTL_IOPORT_GETIRQ('D'), 3);
    int fields;
    while ((fields = scanf("%u %u %u", &tick, &a, &b)) == 3) {
        if (tick <= previous || tick > end || a > 1 || b > 1 || advance(tick)) return 3;
        previous = tick;
        avr_raise_irq(d2, a);
        avr_raise_irq(d3, b);
        avr_ioport_state_t state = {0};
        if (avr_ioctl(avr, AVR_IOCTL_IOPORT_GETSTATE('D'), &state) ||
            (state.ddr & 12) || (state.port & 12) != 12) return 4;
        if (busy && ((state.ddr & 48) || (state.port & 48) != 48 ||
                     (state.pin & 48) != (48 ^ grounded))) return 4;
        printf("%llu AB %lu %lu\n", (unsigned long long)avr->cycle,
               (unsigned long)(state.pin >> 2) & 1, (unsigned long)(state.pin >> 3) & 1);
    }
    if (fields != EOF || ferror(stdin) || advance(end)) return 5;
    avr_terminate(avr);
    return 0;
}
