// SPDX-License-Identifier: GPL-3.0-or-later
// Stock simavr v1.7. Stdin: stop tick, then requested tick and A4/A5 mV.
// The ADC and GPIO observations come from the emulator, never the serial text.
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include "sim_avr.h"
#include "sim_elf.h"
#include "avr_adc.h"
#include "avr_ioport.h"
#include "avr_uart.h"

static avr_t *avr;
static int invalid;

static void event(avr_irq_t *irq, uint32_t value, void *label) {
    printf("%llu %s %u\n", (unsigned long long)avr->cycle, (char *)label, value);
}

static void sample(avr_irq_t *irq, uint32_t value, void *param) {
    union { uint32_t raw; avr_adc_mux_t mux; } which = { .raw = value };
    unsigned ch = which.mux.src;
    if (which.mux.kind != ADC_MUX_SINGLE || (ch != 4 && ch != 5) ||
        avr->data[0x7c] != (0x40 | ch)) invalid = 1;
    event(irq, ch, "ADC");
}

static void marker(avr_irq_t *irq, uint32_t value, void *param) {
    // The eight PORT latches after the final segment write, in a..g,dp order.
    avr_ioport_state_t d = {0}, c = {0};
    if (avr_ioctl(avr, AVR_IOCTL_IOPORT_GETSTATE('D'), &d) ||
        avr_ioctl(avr, AVR_IOCTL_IOPORT_GETSTATE('C'), &c) ||
        (d.ddr & 0x3c) != 0x3c || (c.ddr & 0x3f) != 0x0f) invalid = 1;
    unsigned mask = ((d.port & 8) >> 3) | ((d.port & 4) >> 1) |
                    (c.port & 4) | ((c.port & 2) << 2) | ((c.port & 1) << 4) |
                    ((d.port & 0x30) << 1) | ((c.port & 8) << 4);
    printf("%llu D8 %u %u\n", (unsigned long long)avr->cycle, value, mask);
}

// Observe the unsent tail separately from UART callbacks. For these two pinned
// Uno ELFs, avr-objdump -d -C HardwareSerial::_tx_udr_empty_irq shows head at
// Serial+27, tail at +28 and ring at +93, with a six-bit index.
static int serial_state(const elf_firmware_t *fw) {
    unsigned base = 0;
    for (unsigned i = 0; i < fw->symbolcount; ++i)
        if (!strcmp(fw->symbol[i]->symbol, "Serial")) base = fw->symbol[i]->addr & 0xffff;
    if (!base || base + 156 > avr->ramend) return 1;
    unsigned head = avr->data[base + 27], tail = avr->data[base + 28];
    if (head >= 64 || tail >= 64) return 1;
    printf("%llu UCSR %u %u\n", (unsigned long long)avr->cycle, avr->data[0xc0], avr->data[0xc1]);
    printf("%llu RING %u %u\n", (unsigned long long)avr->cycle, head, tail);
    for (unsigned at = tail; at != head; at = (at + 1) & 63)
        event(NULL, avr->data[base + 93 + at], "QUEUED");
    for (unsigned i = 0; i < avr->interrupts.vector_count; ++i) {
        const avr_int_vector_t *v = avr->interrupts.vector[i];
        if (v->vector == 19) {
            printf("%llu PENDING %u %u\n", (unsigned long long)avr->cycle,
                   v->pending, avr_has_pending_interrupts(avr));
            return 0;
        }
    }
    return 1;
}

static int advance(unsigned until) {
    while (avr->cycle < until) {
        // Read the data array directly so observing a completed conversion
        // cannot take the ADCL/ADCH interlock on behalf of the firmware.
        int busy = avr->data[0x7a] & 0x40;
        int state = avr_run(avr);
        if (state == cpu_Crashed || state == cpu_Done || invalid) return 1;
        if (busy && !(avr->data[0x7a] & 0x40)) {
            unsigned result = avr->data[0x78] | avr->data[0x79] << 8;
            event(NULL, result, "DONE");
        }
    }
    return 0;
}

int main(int argc, char **argv) {
    elf_firmware_t fw = {0};
    unsigned end, tick, light, heat, previous = 0;
    if (argc != 2 || elf_read_firmware(argv[1], &fw) ||
        scanf("%u", &end) != 1 || !end || end > 16000000) return 1;
    avr = avr_make_mcu_by_name("atmega328p");
    avr_init(avr);
    avr_load_firmware(avr, &fw);
    avr->frequency = 16000000;
    avr->vcc = avr->avcc = avr->aref = 5000;
    FILE *file = fopen("build/greenhouse.flash", "wb");
    if (!file || fwrite(avr->flash, 1, fw.flashsize, file) != fw.flashsize || fclose(file)) return 2;
    uint32_t flags = 0;
    avr_ioctl(avr, AVR_IOCTL_UART_SET_FLAGS('0'), &flags);
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUTPUT), event, "UART");
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_ADC_GETIRQ, ADC_IRQ_OUT_TRIGGER), sample, NULL);
    avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_IOPORT_GETIRQ('B'), 0), marker, NULL);
    avr_irq_register_notify(avr_get_interrupt_irq(avr, AVR_INT_ANY) + AVR_INT_IRQ_RUNNING, event, "ISR");
    avr_irq_register_notify(avr_get_interrupt_irq(avr, 19) + AVR_INT_IRQ_PENDING, event, "UDRE");
    avr_irq_t *a4 = avr_io_getirq(avr, AVR_IOCTL_ADC_GETIRQ, ADC_IRQ_ADC4);
    avr_irq_t *a5 = avr_io_getirq(avr, AVR_IOCTL_ADC_GETIRQ, ADC_IRQ_ADC5);
    int fields, count = 0;
    while ((fields = scanf("%u %u %u", &tick, &light, &heat)) == 3) {
        if (++count > 64 || (count == 1 && tick) || tick < previous || tick >= end ||
            light > 5000 || heat > 5000 || advance(tick)) return 3;
        previous = tick;
        avr_raise_irq(a4, light);
        avr_raise_irq(a5, heat);
        printf("%llu INPUT %u %u\n", (unsigned long long)avr->cycle, light, heat);
    }
    if (!count || fields != EOF || ferror(stdin) || advance(end) || serial_state(&fw)) return 4;
    avr_terminate(avr);
    return 0;
}
