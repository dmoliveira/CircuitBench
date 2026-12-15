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
static int lines, echo, ready, lamp, contacts;
static void flow(avr_irq_t *irq, uint32_t value, void *allow) {
    if (value) ready = (intptr_t)allow;
}
static avr_cycle_count_t drive(avr_t *m, avr_cycle_count_t when, void *param) {
    int open = (intptr_t)param;
    printf("%llu stimulus %llu %d\n", (unsigned long long)m->cycle, (unsigned long long)when, open);
    avr_raise_irq_float(input, open, open);
    return 0;
}
static void event(avr_irq_t *irq, uint32_t value, void *label) {
    printf("%llu %s %u\n", (unsigned long long)avr->cycle, (char *)label, value);
    if (!echo && !lamp && !contacts && !strcmp(label, "UART") && value == '\n' && ++lines == 2) {
        avr_cycle_timer_register(avr, 1600000, drive, NULL);
        avr_cycle_timer_register(avr, 4800000, drive, (void *)1);
    }
}
int main(int argc, char **argv) {
    elf_firmware_t fw = {0};
    echo = argc == 3 && !strcmp(argv[2], "--echo");
    lamp = argc == 3 && !strcmp(argv[2], "--lamp");
    contacts = argc == 3 && !strcmp(argv[2], "--contacts");
    if ((!echo && !lamp && !contacts && argc != 2) || elf_read_firmware(argv[1], &fw)) return 1;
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
    avr_cycle_count_t end = fw.flashsize < 100 ? 40 : 5600000;
    // Lab 04 replays schedule a single held press from reset, independent
    // of the USART's timing. Keep the original line-relative fixture above.
    if (lamp) {
        avr_cycle_timer_register(avr, 1600000, drive, NULL);
        end = 1920001;
    }
    // Same reset-relative deadlines for raw and filtered sketches. Keep the
    // requested and applied cycles separate, including at multicycle opcodes.
    unsigned deadline[64], level[64], stop;
    int count = 0, next = 0;
    if (contacts) {
        if (scanf("%u", &stop) != 1 || !stop || stop > 16000000) return 6;
        end = stop;
        int n;
        while (count < 64 && (n = scanf("%u %u", &deadline[count], &level[count])) == 2) {
            if (level[count] > 1 || deadline[count] >= end ||
                (count && deadline[count] <= deadline[count - 1])) return 6;
            count++;
        }
        if (!count || count == 64 || n != EOF || ferror(stdin)) return 6;
        uint32_t flags = 0;
        avr_ioctl(avr, AVR_IOCTL_UART_SET_FLAGS('0'), &flags);
    }
    avr_irq_t *rx = avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_INPUT);
    uint8_t packet[4097];
    size_t length = 0, sent = 0;
    if (echo) {
        length = fread(packet, 1, sizeof(packet), stdin);
        if (!length || length > 4096 || ferror(stdin)) return 4;
        uint32_t flags = 0;
        avr_ioctl(avr, AVR_IOCTL_UART_SET_FLAGS('0'), &flags);
        avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUT_XON), flow, (void *)1);
        avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUT_XOFF), flow, NULL);
        end = 16000 + (length + 10) * 20000;
    }
    while (avr->cycle < end) {
        if (next < count && avr->cycle >= deadline[next]) {
            drive(avr, deadline[next], (void *)(intptr_t)level[next]);
            next++;
        }
        // Feed one character per empty-FIFO notification. Let the native
        // USART time each receive; never inject a reply from the TX hook.
        if (sent < length && avr->cycle >= 16000 && ready) {
            ready = 0;
            avr_raise_irq(rx, packet[sent++]);
        }
        int state = avr_run(avr);
        if (state == cpu_Crashed || state == cpu_Done) return 3;
    }
    avr_terminate(avr);
    return sent == length && next == count ? 0 : 5;
}
