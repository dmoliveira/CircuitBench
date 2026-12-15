// Build with simavr v1.7. Register callbacks are timestamped at the write,
// not at the end of a UART symbol. All cycles relative to application reset.
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include "sim_avr.h"
#include "sim_elf.h"
#include "avr_ioport.h"
#include "avr_uart.h"

static avr_t *avr;
static avr_irq_t *input;
static int lines;
static avr_cycle_count_t drive(avr_t *m, avr_cycle_count_t when, void *param) {
    int open = (intptr_t)param;
    printf("%llu stimulus %llu %d\n", (unsigned long long)m->cycle, (unsigned long long)when, open);
    avr_raise_irq_float(input, open, open);
    return 0;
}
static void event(avr_irq_t *irq, uint32_t value, void *label) {
    printf("%llu %s %u\n", (unsigned long long)avr->cycle, (char *)label, value);
    if (!strcmp(label, "UART") && value == '\n' && ++lines == 2) {
        avr_cycle_timer_register(avr, 1600000, drive, NULL);
        avr_cycle_timer_register(avr, 4800000, drive, (void *)1);
    }
}
int main(int argc, char **argv) {
    elf_firmware_t fw = {0};
    if (argc != 2 || elf_read_firmware(argv[1], &fw)) return 1;
    avr = avr_make_mcu_by_name("atmega328p");
    avr_init(avr);
    avr->frequency = 16000000;
    avr_load_firmware(avr, &fw);
    FILE *out = fopen("build/native.flash", "wb");
    if (!out) return 2;
    fwrite(avr->flash, 1, fw.flashsize, out);
    fclose(out);
    input = avr_io_getirq(avr, AVR_IOCTL_IOPORT_GETIRQ('D'), 2);
    avr_irq_register_notify(input, event, "D2");
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_IOPORT_GETIRQ('B'), 0), event, "D8");
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUTPUT), event, "UART");
    while (avr->cycle < (fw.flashsize < 100 ? 40 : 5600000)) {
        int state = avr_run(avr);
        if (state == cpu_Crashed || state == cpu_Done) return 3;
    }
    avr_terminate(avr);
    return 0;
}
