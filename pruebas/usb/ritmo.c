/* ritmo.c — el programa DE VERDAD en un Arduino UNO simulado (simavr): le habla por el Bluetooth (pin 11, 9600 baudios) y mide cuándo suena la bocina (pin 8). Sello: ritmo-1 (25-dic-2026).
   Uso: ./ritmo programa.bin segundos < lineas   (cada línea se manda cuando Roli terminó de contestar la anterior). Escribe «ms_inicio duración» de cada golpe.
   Compilar: gcc -O2 ritmo.c -o ritmo -lsimavr -lelf -lm */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <simavr/sim_avr.h>
#include <simavr/avr_ioport.h>
#include <simavr/avr_eeprom.h>
#define BIT 1667
static avr_t *a; static avr_cycle_count_t baja, habla; static avr_irq_t *rx; static char L[64][64]; static int nl, il, ib, bit = -1; static avr_cycle_count_t prox;
static void boc(struct avr_irq_t *i, uint32_t v, void *p) { if (!v) baja = a->cycle; else if (baja) { double d = (a->cycle - baja) / 16000.0; if (d > 5) printf("%.2f %.2f\n", baja / 16000.0, d); baja = 0; } }
static void tx(struct avr_irq_t *i, uint32_t v, void *p) { habla = a->cycle; }
int main(int n, char **v) {
  a = avr_make_mcu_by_name("atmega328p"); avr_init(a); a->frequency = 16000000; a->log = 0;
  FILE *f = fopen(v[1], "rb"); size_t t = fread(a->flash, 1, 32768, f); fclose(f); a->codeend = t; a->pc = 0;
  unsigned char e[2] = {0, 0x5A}; avr_eeprom_desc_t d = {.ee = e, .offset = 36, .size = 2}; avr_ioctl(a, AVR_IOCTL_EEPROM_SET, &d);   /* bocina tono 0, como la de Roli */
  while (nl < 64 && fgets(L[nl], 63, stdin)) nl++;
  avr_irq_register_notify(avr_io_getirq(a, AVR_IOCTL_IOPORT_GETIRQ('B'), 0), boc, 0); avr_irq_register_notify(avr_io_getirq(a, AVR_IOCTL_IOPORT_GETIRQ('B'), 4), tx, 0);
  rx = avr_io_getirq(a, AVR_IOCTL_IOPORT_GETIRQ('B'), 3); avr_raise_irq(rx, 1); prox = 16000000ULL * 3; double lim = atof(v[2]) * 16e6;
  while (a->cycle < lim) {
    if (il < nl && a->cycle >= prox) {
      if (bit < 0 && ib == 0 && a->cycle - habla < 16000 * 40) prox = a->cycle + 16000;   /* espera a que se calle */
      else { unsigned char c = L[il][ib]; bit++; avr_raise_irq(rx, bit == 0 ? 0 : bit <= 8 ? (c >> (bit - 1)) & 1 : 1); prox += BIT; if (prox < a->cycle) prox = a->cycle + BIT;
        if (bit == 10) { bit = -1; if (!L[il][++ib]) { il++; ib = 0; prox = a->cycle + 16000 * 60; } } }
    }
    int s = avr_run(a); if (s == cpu_Done || s == cpu_Crashed) { fprintf(stderr, "se colgó\n"); return 3; }
  }
  return 0;
}
