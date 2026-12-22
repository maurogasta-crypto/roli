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
bool muertaD=false; double pierdeD=1; double fuerzaI = 1.15, fuerzaD = 1.0, accI = 0, accD = 0;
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

// sim_ruedas.cpp (22-dic-2026): los sensores de las ruedas CON LOS MOTORES ANDANDO: el filtro de ruido, «ruedas probar» y que rumbo no corrija con un sensor que pierde agujeros
int main() {
  setup(); distSim = 200; T = 10000;
  // el filtro: un agujero de verdad y cinco chispazos pegados
  ticsIzq = ticsDer = 0; ruidoI = 0;
  for (int k = 0; k < 10; k++) { T += 15; ticIzq(); for (int c = 0; c < 5; c++) ticIzq(); }
  CHECK(ticsIzq == 10 && ruidoI == 50, "el filtro cuenta 10 agujeros y descarta los 50 chispazos");
  T += 13; unsigned long a = ticsIzq; ticIzq(); T += 13; ticIzq(); CHECK(ticsIzq == a + 2, "a fondo (13 ms por agujero) no pierde ninguno");
  auto probar = [&](double fi, double fd) { fuerzaI = fi; fuerzaD = fd; capturando = true; cap = ""; feed("ruedas probar"); run(3500); };
  probar(1.0, 1.0); CHECK(contiene("BIEN: las dos") && mov == 'S', "ruedas probar: las dos cuentan -> BIEN, y queda parado");
  CHECK(rumboOn, "despues de probar, rumbo vuelve a quedar como estaba");
  probar(1.0, 0.0); CHECK(contiene("MAL: la derecha no cuenta"), "ruedas probar: la derecha muerta -> lo dice");
  probar(0.0, 1.0); CHECK(contiene("MAL: la izquierda no cuenta"), "ruedas probar: la izquierda muerta -> lo dice");
  probar(1.0, 0.5); CHECK(contiene("DUDOSO: una cuenta mucho menos"), "ruedas probar: una pierde la mitad -> dudoso");
  distSim = 10; probar(1.0, 1.0); CHECK(contiene("MUY CORTA"), "ruedas probar: con una pared cerca -> muy corta"); distSim = 200;
  cap = ""; fuerzaI = 1.0; fuerzaD = 0.5; feed("adelante 4"); run(3500);
  CHECK(trim == 0 && rumboDuda, "rumbo: con un sensor que pierde la mitad no tuerce al robot"); run(2000);
  cap = ""; feed("rumbo"); run(100); CHECK(contiene("OJO"), "rumbo: y avisa");
  fuerzaI = 1.15; fuerzaD = 1.0; feed("adelante 4"); run(3500); CHECK(trim < 0 && !rumboDuda, "rumbo: con una diferencia normal sigue corrigiendo"); run(2000);
  // el pitido por vuelta, andando, no tapa el freno
  fuerzaI = fuerzaD = 1.0; feed("ruedas oir"); run(100); pins[8] = 256; pitidosLow = 0; feed("adelante 4"); run(5000);
  CHECK(pitidosLow > 0 && pitidosLow % 20 == 0, "ruedas oir: andando suena, con pitidos cortos (10 y 40 ms)");
  printf(fallos ? "HAY FALLAS\n" : "TODO BIEN\n"); return fallos ? 1 : 0;
}
