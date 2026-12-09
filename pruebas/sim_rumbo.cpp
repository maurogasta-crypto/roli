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
unsigned long pulseIn(byte, byte, unsigned long) { return distSim == 0 ? 0 : distSim * 58; }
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
int fallos = 0;
#define CHECK(c, msg) do { if (c) printf("  ok   %s\n", msg); else { printf("  MAL  %s\n", msg); fallos++; } } while (0)
bool contiene(const char* t) { return cap.find(t) != std::string::npos; }
long dif() { return (long)ticsIzq - (long)ticsDer; }
int main() {
  setup();
  printf("\n### sin rumbo: el motor fuerte se adelanta\n");
  capturando = true; feed("rumbo 0"); run(50);
  CHECK(!rumboOn && contiene("rumbo apagado"), "rumbo 0 lo apaga");
  ticsIzq = ticsDer = 0; feed("adelante 6"); run(6200);
  long sinRumbo = dif();
  printf("   diferencia sin rumbo: %ld agujeros (izq %lu der %lu)\n", sinRumbo, ticsIzq, ticsDer);
  CHECK(sinRumbo >= 8, "una rueda cuenta bastante mas que la otra");

  printf("\n### con rumbo: compensa\n");
  cap.clear(); feed("rumbo 1"); run(50);
  CHECK(rumboOn && contiene("rumbo encendido"), "rumbo 1 lo enciende");
  ticsIzq = ticsDer = 0; feed("adelante 6"); run(6200);
  long conRumbo = dif();
  printf("   diferencia con rumbo: %ld agujeros (izq %lu der %lu), correccion final %d\n", conRumbo, ticsIzq, ticsDer, trim);
  CHECK(labs(conRumbo) <= 4, "las dos ruedas quedan casi parejas (4 agujeros o menos)");
  CHECK(labs(conRumbo) < sinRumbo / 2, "mucho mejor que sin rumbo");
  CHECK(trim < 0, "le saco fuerza a la rueda que se adelantaba (la izquierda)");
  CHECK(trim >= -RUMBO_TOPE, "sin pasarse del tope");

  printf("\n### en reversa tambien\n");
  ticsIzq = ticsDer = 0; feed("atras 6"); run(6200);
  CHECK(labs(dif()) <= 4, "atras tambien va parejo");

  printf("\n### la otra rueda mas fuerte\n");
  fuerzaI = 1.0; fuerzaD = 1.15;
  ticsIzq = ticsDer = 0; feed("adelante 6"); run(6200);
  CHECK(labs(dif()) <= 4 && trim > 0, "corrige hacia el otro lado");

  printf("\n### con las ruedas medidas compara en mm\n");
  fuerzaI = 1.15; fuerzaD = 1.0;
  feed("calibrar ruedas 9.3 9.4"); run(50);
  ticsIzq = ticsDer = 0; feed("adelante 6"); run(6200);
  long mmI = (long)ticsIzq * 930, mmD = (long)ticsDer * 940;
  CHECK(labs(mmI - mmD) <= 5 * 940, "queda parejo en distancia (5 agujeros o menos)");

  printf("\n### si un encoder no cuenta, no se vuelve loco\n");
  fuerzaI = 0; fuerzaD = 1.0; trim = 0;
  ticsIzq = ticsDer = 0; feed("adelante 4"); run(4200);
  CHECK(trim == 0, "con un encoder muerto no corrige nada");
  fuerzaI = 1.15; fuerzaD = 1.0;

  printf("\n### rumbo sin parametro cuenta como va\n");
  cap.clear(); feed("rumbo"); run(50);
  CHECK(contiene("rumbo encendido") && contiene("correccion"), "dice el estado y la correccion");
  CHECK(!!strstr("x", "x"), "(fin)");
  printf("\n%s\n", fallos ? "HAY FALLOS" : "TODO BIEN");
  return fallos ? 1 : 0;
}
