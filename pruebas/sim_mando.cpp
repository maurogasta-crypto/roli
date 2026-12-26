#include <cstring>
#include <unistd.h>
#include <fcntl.h>
#include <time.h>
#include <Arduino.h>
#include <SoftwareSerial.h>
#include <cstdio>
#include <deque>
#include <string>
#include <cassert>
static unsigned long T = 0;
unsigned long millis() { return T; }
void delay(unsigned long ms) { T += ms; }
void delayMicroseconds(unsigned int us) { static unsigned long a = 0; a += us; T += a / 1000; a %= 1000; }
int pins[20];
void pinMode(byte, byte) {}
int pitidosLow = 0;   // cuantas veces bajo el pin del zumbador (cada onda del pitido)
void digitalWrite(byte p, byte v) { if (p == 8 && !v && pins[8]) pitidosLow++; pins[p] = v ? 256 : 0; }
void analogWrite(byte p, int v) { pins[p] = v; }
int lecturaFalsa = 800;
int analogRead(byte) { return lecturaFalsa; }
long distSim = 100;
long atrasSim = 80;   // lo que ve el sensor de atras (A4)
unsigned long pulseIn(byte p, byte, unsigned long) { long d = p == A4 ? atrasSim : distSim; return d * 58; }
std::string cap; bool capturando = false;
void sal(const char* s) { fputs(s, stdout); if (capturando) cap += s; }
size_t Print::print(const char* s) { sal(s); return 0; }
size_t Print::print(const __FlashStringHelper* s) { sal((const char*)s); return 0; }
size_t Print::print(int v) { char b[16]; snprintf(b, 16, "%d", v); sal(b); return 0; }
size_t Print::print(double v, int d) { printf("%.*f", d, v); return 0; }
size_t Print::print(unsigned int v) { char b[16]; snprintf(b, 16, "%u", v); sal(b); return 0; }
size_t Print::print(long v) { char b[24]; snprintf(b, 24, "%ld", v); sal(b); return 0; }
size_t Print::println(const char* s) { sal(s); sal("\n"); return 0; }
size_t Print::println(const __FlashStringHelper* s) { sal((const char*)s); sal("\n"); return 0; }
size_t Print::println(int v) { print(v); sal("\n"); return 0; }
size_t Print::println(long v) { print(v); sal("\n"); return 0; }
std::deque<char> inUSB, inBT;
void HardwareSerial::begin(long) {}
int HardwareSerial::available() { return inUSB.size(); }
int HardwareSerial::read() { char c = inUSB.front(); inUSB.pop_front(); return c; }
HardwareSerial Serial;
void SoftwareSerial::begin(long) {}
int SoftwareSerial::available() { return inBT.size(); }
int SoftwareSerial::read() { char c = inBT.front(); inBT.pop_front(); return c; }
#include SKETCH
void feed(const char* s) { for (; *s; s++) inUSB.push_back(*s); inUSB.push_back('\n'); }
// Un robot de mentira: cada rueda que recibe fuerza deja pasar un agujero cada `cadaMs` (0 = la rueda no cuenta).
unsigned cadaMsI = 10, cadaMsD = 10;
// Un robot de mentira donde los agujeros que cuenta cada rueda dependen de la fuerza que recibe (potencia x motor):
// el motor izquierdo es `fuerzaI` veces mas fuerte que el derecho.
double fuerzaI = 1.15, fuerzaD = 1.0, accI = 0, accD = 0;
void run(unsigned ms) {
  unsigned long e = T + ms;
  while (T < e) {
    unsigned long antes = T;
    loop(); T += 5;
    unsigned dt = (unsigned)(T - antes);
    accI += dt * (pins[5] + pins[6]) * fuerzaI * 0.00012; accD += dt * (pins[9] + pins[10]) * fuerzaD * 0.00012;
    while (accI >= 1) { accI -= 1; ticsIzq++; }
    while (accD >= 1) { accD -= 1; ticsDer++; }
  }
}


// sim_mando.cpp (22-dic-2026): el programa de Roli VIVO: lee órdenes por la entrada y contesta, como por Bluetooth. Lo usa mando.mjs para probar mando.html.
// VELOCIDAD (entorno): cuántas veces más rápido que de verdad corre el reloj. Escribe «@F», «@S»… cada vez que cambia el movimiento.
double pared = 45;
int main() {
  setvbuf(stdout, 0, _IONBF, 0); fcntl(0, F_SETFL, O_NONBLOCK);
  int vel = getenv("VELOCIDAD") ? atoi(getenv("VELOCIDAD")) : 1; if (getenv("BATERIA")) lecturaFalsa = atoi(getenv("BATERIA")); setup(); char antes = 'S'; char b[256];
  timespec ini; clock_gettime(CLOCK_MONOTONIC, &ini); unsigned long base = T;
  for (;;) {
    timespec a; clock_gettime(CLOCK_MONOTONIC, &a); unsigned long meta = base + (unsigned long)(((a.tv_sec - ini.tv_sec) * 1000.0 + (a.tv_nsec - ini.tv_nsec) / 1e6) * vel);
    ssize_t n = read(0, b, 255); if (n == 0) return 0; if (n > 0 && b[0] == '#') { b[n] = 0; lecturaFalsa = atoi(b + 1); n = -1; }   // «#n»: la prueba cambia lo que lee el medidor
    for (ssize_t i = 0; i < n; i++) inUSB.push_back(b[i]);
    while (T < meta) {
      unsigned long t = T; loop(); T += 5; double dt = (T - t) / 1000.0;
      if (mov == 'F') pared -= 22 * dt; if (mov == 'B') pared += 22 * dt; if (mov == 'M' && manVa) pared -= (manVa > 0 ? 22 : -22) * dt;
      if (mov != antes) { printf("@%c\n", mov); if (mov == 'L' || mov == 'R') pared = 60; antes = mov; }
      distSim = pared < 3 ? 3 : (long)pared; ticsIzq += (mov != 'S' && (T / 5) % 6 == 0); ticsDer += (mov != 'S' && (T / 5) % 6 == 0);
    }
    usleep(2000);
  }
}
