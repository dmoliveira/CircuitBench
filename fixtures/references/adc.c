// SPDX-License-Identifier: GPL-3.0-or-later
// simavr v1.7. Apply a constant integer millivolt input, reset, then read the
// result registers only after the bundled ReadA0 sketch has started printing.
#include <stdint.h>
#include <stdio.h>
#include "sim_avr.h"
#include "sim_elf.h"
#include "avr_adc.h"
#include "avr_uart.h"

static avr_t *avr;
static avr_cycle_count_t acquired;
static int conversions, written;

static void sample(avr_irq_t *irq, uint32_t value, void *param) {
    acquired = avr->cycle;
    conversions++;
}

static void output(avr_irq_t *irq, uint32_t byte, void *param) {
    written = 1;
}

int main(int argc, char **argv) {
    elf_firmware_t fw = {0};
    if (argc != 2 || elf_read_firmware(argv[1], &fw)) return 1;
    avr = avr_make_mcu_by_name("atmega328p");
    avr_init(avr);
    avr_load_firmware(avr, &fw);
    avr->frequency = 16000000;
    avr->vcc = avr->avcc = avr->aref = 5000;
    FILE *flash = fopen("build/adc.flash", "wb");
    if (!flash || fwrite(avr->flash, 1, fw.flashsize, flash) != fw.flashsize || fclose(flash)) return 2;
    uint32_t flags = 0;
    avr_ioctl(avr, AVR_IOCTL_UART_SET_FLAGS('0'), &flags);
    avr_irq_t *a0 = avr_io_getirq(avr, AVR_IOCTL_ADC_GETIRQ, ADC_IRQ_ADC0);
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_ADC_GETIRQ, ADC_IRQ_OUT_TRIGGER), sample, NULL);
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUTPUT), output, NULL);
    for (int mv = 0; mv <= 5000; mv++) {
        avr_reset(avr);
        const avr_cycle_count_t origin = avr->cycle;
        conversions = written = 0;
        avr_raise_irq(a0, mv);
        while (!written && avr->cycle - origin < 16000) {
            int state = avr_run(avr);
            if (state == cpu_Crashed || state == cpu_Done) return 3;
        }
        // ATmega328P: AVCC, right-adjusted ADC0. Read the data array without
        // acquiring the ADCL/ADCH register interlock ourselves.
        if (!written || conversions != 1 || avr->data[0x7c] != 0x40) return 4;
        printf("ADC %d %u %llu\n", mv, (unsigned)(avr->data[0x78] | avr->data[0x79] << 8),
               (unsigned long long)(acquired - origin));
    }
    avr_terminate(avr);
    return 0;
}
