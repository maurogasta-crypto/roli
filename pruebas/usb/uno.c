/* uno.c — un Arduino UNO simulado (simavr) con el cargador DE VERDAD (optiboot, compilado de su fuente), para probar cargador.js. Sello: uno-1 (23-dic-2026).
   Por la entrada llegan tramas: 'D' n bytes (lo que manda la página), 'R' (reset, el DTR), 'B' + 1|2 (baudios del puerto: 1 = 115200, 2 = 9600). Por la salida, lo que transmite el Arduino.
   Si los baudios del puerto no son los del programa que corre, los bytes salen y entran cambiados, como en la realidad.
   Compilar: gcc -O2 uno.c -o uno -lsimavr -lelf   Uso: ./uno optiboot.hex [volcado-al-salir.bin] */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include <time.h>
#include <simavr/sim_avr.h>
#include <simavr/sim_hex.h>
#include <simavr/avr_uart.h>
static unsigned char cola[65536]; static unsigned ini, fin; static int listo = 1, puerto = 1; static avr_t *a;
static int baudios(void) { int u = a->data[0xC4] | (a->data[0xC5] << 8), x2 = a->data[0xC0] & 2; double b = 16e6 / ((x2 ? 8 : 16) * (u + 1.0)); return b > 90000 ? 1 : (b > 9000 && b < 10200 ? 2 : 0); }
static void sale(struct avr_irq_t *i, uint32_t v, void *p) { unsigned char c = v; if (baudios() != puerto) c ^= 0x5A; if (write(1, &c, 1) < 0) exit(0); }
static void xon(struct avr_irq_t *i, uint32_t v, void *p) { listo = 1; }
static void xoff(struct avr_irq_t *i, uint32_t v, void *p) { listo = 0; }
int main(int n, char **v) {
  a = avr_make_mcu_by_name("atmega328p"); avr_init(a); a->frequency = 16000000; a->log = 0;
  uint32_t tam, base; uint8_t *b = read_ihex_file(v[1], &tam, &base); if (!b) return 2;
  memset(a->flash, 0xff, a->flashend + 1); memcpy(a->flash + base, b, tam); a->pc = base; a->codeend = a->flashend; a->reset_pc = base;
  uint32_t f = 0; avr_ioctl(a, AVR_IOCTL_UART_GET_FLAGS('0'), &f); f &= ~(AVR_UART_FLAG_STDIO | AVR_UART_FLAG_POLL_SLEEP); avr_ioctl(a, AVR_IOCTL_UART_SET_FLAGS('0'), &f);
  avr_irq_register_notify(avr_io_getirq(a, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUTPUT), sale, 0);
  avr_irq_register_notify(avr_io_getirq(a, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUT_XON), xon, 0);
  avr_irq_register_notify(avr_io_getirq(a, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUT_XOFF), xoff, 0);
  avr_irq_t *entra = avr_io_getirq(a, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_INPUT);
  fcntl(0, F_SETFL, O_NONBLOCK); unsigned char e[4096]; int est = 0, faltan = 0; struct timespec t0, t; clock_gettime(CLOCK_MONOTONIC, &t0); avr_cycle_count_t c0 = a->cycle, prox = 0;
  for (;;) {
    int r = read(0, e, sizeof e); if (r == 0) break;
    for (int i = 0; i < r; i++) {
      if (faltan) { cola[fin++ & 65535] = e[i]; faltan--; }
      else if (est == 'D') { faltan = e[i]; est = 0; }
      else if (est == 'B') { puerto = e[i]; est = 0; }
      else if (e[i] == 'R') { avr_reset(a); a->pc = base; a->data[0x54] = 2; ini = fin; listo = 1; c0 = a->cycle; prox = a->cycle; clock_gettime(CLOCK_MONOTONIC, &t0); }  /* MCUSR = reset externo */
      else est = e[i];
    }
    for (int k = 0; k < 4000; k++) {
      if (ini != fin && listo && a->cycle >= prox) { unsigned char c = cola[ini++ & 65535]; if (baudios() != puerto) c ^= 0x5A; avr_raise_irq(entra, c); prox = a->cycle + (puerto == 1 ? 1389 : 16667); }
      int s = avr_run(a); if (s == cpu_Done || s == cpu_Crashed) { fprintf(stderr, "se colgó pc=%x\n", a->pc); return 3; }
    }
    clock_gettime(CLOCK_MONOTONIC, &t); double real = (t.tv_sec - t0.tv_sec) + (t.tv_nsec - t0.tv_nsec) / 1e9, sim = (a->cycle - c0) / 16e6; if (sim > real + 0.002) usleep(1000);
  }
  if (n > 2) { FILE *o = fopen(v[2], "wb"); fwrite(a->flash, 1, a->flashend + 1, o); fclose(o); }
  return 0;
}
