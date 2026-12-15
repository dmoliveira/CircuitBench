// SPDX-License-Identifier: GPL-3.0-or-later
// F03: stock simavr v1.7, application reset at tick 0, no bootloader.
#include <stdint.h>
#include <stdio.h>
#include "sim_avr.h"
#include "sim_elf.h"
#include "avr_adc.h"
#include "avr_ioport.h"
#include "avr_uart.h"

static avr_t *avr;

static void event(avr_irq_t *irq, uint32_t value, void *label) {
    printf("%llu %s %u\n", (unsigned long long)avr->cycle, (char *)label, value);
}

int main(int argc, char **argv) {
    elf_firmware_t fw = {0};
    unsigned mv;
    if (argc != 3 || sscanf(argv[2], "%u", &mv) != 1 || mv > 5000 ||
        elf_read_firmware(argv[1], &fw)) return 1;
    avr = avr_make_mcu_by_name("atmega328p");
    avr_init(avr);
    avr_load_firmware(avr, &fw);
    avr->frequency = 16000000;
    avr->vcc = avr->avcc = avr->aref = 5000;
    FILE *file = fopen("build/dial-simavr.flash", "wb");
    if (!file || fwrite(avr->flash, 1, fw.flashsize, file) != fw.flashsize || fclose(file)) return 2;
    uint32_t flags = 0;
    avr_ioctl(avr, AVR_IOCTL_UART_SET_FLAGS('0'), &flags);
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_IOPORT_GETIRQ('B'), 1), event, "D9");
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUTPUT), event, "UART");
    avr_raise_irq(avr_io_getirq(avr, AVR_IOCTL_ADC_GETIRQ, ADC_IRQ_ADC0), mv);
    while (avr->cycle < 400000) {
        int state = avr_run(avr);
        if (state == cpu_Crashed || state == cpu_Done) return 3;
    }
    // TCCR1A, TCCR1B, OCR1A, ADC. No reads from the peripheral during capture.
    printf("REG %u %u %u %u\n", avr->data[0x80], avr->data[0x81],
           avr->data[0x88] | avr->data[0x89] << 8, avr->data[0x78] | avr->data[0x79] << 8);
    avr_terminate(avr);
    return 0;
}
