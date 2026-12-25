/* charla.c — el programa DE VERDAD en un UNO simulado (simavr): le habla por el Bluetooth (pin 11) y escribe lo que contesta (pin 12), con lo que hacen los motores (5, 6, 9 y 10) y la bocina. Sello: charla-1 (25-dic-2026).
   Sirve para comparar dos versiones del programa (pruebas/usb/igual.sh). Los motores van por la salida de errores. Uso: ./charla programa.bin bateria_mV pared_cm [ms de silencio antes de cada orden] < lineas ;  «~500» espera 500 ms.   gcc -O2 charla.c -o charla -lsimavr -lelf -lm */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <simavr/sim_avr.h>
#include <simavr/sim_time.h>
#include <simavr/avr_ioport.h>
#include <simavr/avr_adc.h>
#define BIT 1667
static avr_t *a; static avr_cycle_count_t habla, prox, cae; static avr_irq_t *rx, *eco[2]; static char L[400][64]; static int nl, il, ib, bit = -1, cm, tb = -1, tc, nivelTX = 1;
static avr_cycle_count_t lee(avr_t *x, avr_cycle_count_t w, void *p) { if (tb < 8) { tc |= nivelTX << tb; tb++; return w + BIT; } if (tc != '\r') putchar(tc); tb = -1; return 0; }
static void tx(struct avr_irq_t *i, uint32_t v, void *p) { nivelTX = !!v; habla = a->cycle; if (tb < 0 && !v) { tb = 0; tc = 0; avr_cycle_timer_register(a, BIT * 3 / 2, lee, 0); } }
static avr_cycle_count_t baja(avr_t *x, avr_cycle_count_t w, void *p) { avr_raise_irq((avr_irq_t *)p, 0); return 0; }
static avr_cycle_count_t sube(avr_t *x, avr_cycle_count_t w, void *p) { avr_raise_irq((avr_irq_t *)p, 1); avr_cycle_timer_register(a, 16 * 58 * cm + 200, baja, p); return 0; }
static void trig(struct avr_irq_t *i, uint32_t v, void *p) { if (!v && cm) avr_cycle_timer_register(a, 16 * 300, sube, p); }
static int mot[4]; static void motores(void) { fprintf(stderr, "motores %d %d %d %d\n", mot[0], mot[1], mot[2], mot[3]); }
int main(int n, char **v) {
  a = avr_make_mcu_by_name("atmega328p"); avr_init(a); a->frequency = 16000000; a->log = 0; a->avcc = a->aref = a->vcc = 5000;
  FILE *f = fopen(v[1], "rb"); size_t t = fread(a->flash, 1, 32768, f); fclose(f); a->codeend = t; a->pc = 0; int mv = atoi(v[2]); cm = atoi(v[3]);
  while (nl < 400 && fgets(L[nl], 63, stdin)) nl++;
  avr_irq_register_notify(avr_io_getirq(a, AVR_IOCTL_IOPORT_GETIRQ('B'), 4), tx, 0); rx = avr_io_getirq(a, AVR_IOCTL_IOPORT_GETIRQ('B'), 3); avr_raise_irq(rx, 1);
  avr_raise_irq(avr_io_getirq(a, AVR_IOCTL_ADC_GETIRQ, 2), mv);
  int tp[2][2] = {{'C', 0}, {'C', 3}}, ep[2][2] = {{'C', 1}, {'C', 4}}; for (int k = 0; k < 2; k++) avr_irq_register_notify(avr_io_getirq(a, AVR_IOCTL_IOPORT_GETIRQ(tp[k][0]), tp[k][1]), trig, avr_io_getirq(a, AVR_IOCTL_IOPORT_GETIRQ(ep[k][0]), ep[k][1]));
  prox = 16000000ULL * 3; int calla = n > 4 ? atoi(v[4]) : 700; avr_cycle_count_t mira = 0;
  while (il < nl || a->cycle < prox + 16000000ULL) {
    if (il < nl && bit < 0 && ib == 0 && a->cycle >= prox) {
      if (L[il][0] == '~') { prox = a->cycle + 16000ULL * atoi(L[il] + 1); il++; continue; }
      if (a->cycle - habla < 16000ULL * calla) { prox = a->cycle + 16000; continue; }
      printf("> %s", L[il]);
    }
    if (il < nl && a->cycle >= prox) { unsigned char c = L[il][ib]; bit++; avr_raise_irq(rx, bit == 0 ? 0 : bit <= 8 ? (c >> (bit - 1)) & 1 : 1); prox += BIT; if (prox < a->cycle) prox = a->cycle + BIT;
      if (bit == 10) { bit = -1; if (!L[il][++ib]) { il++; ib = 0; prox = a->cycle + 16000ULL * 90; habla = a->cycle; } } }
    if (a->cycle >= mira) { mira = a->cycle + 16000 * 20; int q[4] = {a->data[0x44] & 0x20 ? a->data[0x48] : 0, a->data[0x44] & 0x80 ? a->data[0x47] : 0, a->data[0x80] & 0x80 ? a->data[0x88] : 0, a->data[0x80] & 0x20 ? a->data[0x8A] : 0}; if (memcmp(q, mot, sizeof q)) { memcpy(mot, q, sizeof q); motores(); } }
    int s = avr_run(a); if (s == cpu_Done || s == cpu_Crashed) { fprintf(stderr, "se colgó\n"); return 3; }
  }
  return 0;
}
