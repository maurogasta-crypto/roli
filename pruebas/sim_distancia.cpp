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
void run(unsigned ms) {
  static unsigned accI = 0, accD = 0;
  unsigned long e = T + ms;
  while (T < e) {
    unsigned long antes = T;
    loop(); T += 5;
    unsigned dt = (unsigned)(T - antes);            // el pitido tambien hace pasar el tiempo
    accI += dt; accD += dt;
    while (cadaMsI && accI >= cadaMsI) { accI -= cadaMsI; if (pins[5] + pins[6] > 0) ticsIzq++; }
    while (cadaMsD && accD >= cadaMsD) { accD -= cadaMsD; if (pins[9] + pins[10] > 0) ticsDer++; }
    if (!cadaMsI) accI = 0; if (!cadaMsD) accD = 0;
  }
}
int fallos = 0;
#define CHECK(c, msg) do { if (c) printf("  ok   %s\n", msg); else { printf("  MAL  %s\n", msg); fallos++; } } while (0)
bool contiene(const char* t) { return cap.find(t) != std::string::npos; }

static int cuenta(const char* x){int n=0; std::string s=cap; for(size_t p=0;(p=s.find(x,p))!=std::string::npos;p++)n++; return n;}
int main() {
  setup();
  printf("\n### sin medir las ruedas no se mueve a ciegas\n");
  capturando = true; cap.clear(); feed("avanzar 30"); run(50);
  CHECK(contiene("faltan medir las ruedas"), "avanzar sin medir avisa y no se mueve");
  CHECK(pins[5] == 0 && pins[9] == 0, "las ruedas siguen quietas");

  printf("\n### calibrar ruedas\n");
  cap.clear(); feed("calibrar ruedas 9.3 9.4"); run(50);
  CHECK(mmIzq100 == 930 && mmDer100 == 940, "guarda 9.30 y 9.40 mm por agujero");
  CHECK(contiene("ruedas (mm por agujero) izq 9.30 der 9.40"), "calibrar ver las muestra");
  cap.clear(); feed("calibrar ruedas 0.5 9"); run(50);
  CHECK(contiene("fuera de lo permitido") && mmIzq100 == 930, "un valor fuera de rango se rechaza y no cambia nada");
  cap.clear(); feed("calibrar ruedas 9.3"); run(50);
  CHECK(contiene("uso: calibrar ruedas"), "sin las dos medidas, explica como se usa");

  printf("\n### avanzar 30 cm\n");
  ticsIzq = 0; ticsDer = 0;
  cap.clear(); feed("avanzar 30"); run(3000);
  CHECK(contiene("llegue: 30 cm"), "avisa que llego a 30 cm");
  CHECK(pins[5] == 0 && pins[9] == 0 && mov == 'S', "frena al llegar");
  CHECK(ticsIzq >= 31 && ticsIzq <= 34 && ticsDer >= 31 && ticsDer <= 34, "conto unos 32 agujeros por rueda (300 mm / 9.3)");

  printf("\n### retroceder, con una rueda mas lenta: cuenta el promedio de las dos\n");
  cadaMsI = 10; cadaMsD = 20; ticsIzq = 0; ticsDer = 0;
  cap.clear(); feed("retroceder 20"); run(6000);
  CHECK(contiene("llegue: 20 cm"), "retrocede y avisa 20 cm");
  CHECK(ticsIzq > ticsDer, "la rueda rapida conto mas agujeros que la lenta");
  cadaMsI = cadaMsD = 10;

  printf("\n### si una rueda no cuenta, no se queda andando para siempre\n");
  cadaMsI = 0; cadaMsD = 0; ticsIzq = 0; ticsDer = 0;
  cap.clear(); feed("avanzar 50"); run(22000);
  CHECK(contiene("no llegue"), "a los 20 s se detiene y dice que no llego");
  CHECK(mov == 'S' && pins[5] == 0, "queda parado");
  cadaMsI = cadaMsD = 10;

  printf("\n### la bocina\n");
  pitidosLow = 0; cap.clear(); feed("bocina"); run(400);
  CHECK(pitidosLow > 300 && contiene("ok bocina"), "bocina: un pitido de 200 ms (onda de 2 kHz)");
  pitidosLow = 0; feed("bocina 5000"); run(1500);
  CHECK(pitidosLow > 1500 && pitidosLow < 2200, "bocina: el maximo es 1 segundo");
  ticsIzq = 0; ticsDer = 0;
  cap.clear(); feed("ruedas oir"); run(50);
  CHECK(contiene("corto = izquierda") && oirRuedas, "ruedas oir enciende la bocina de las vueltas");
  pitidosLow = 0; ticsIzq = 22; run(200);
  int corto = pitidosLow;
  pitidosLow = 0; ticsDer = 22; run(400);
  int largo = pitidosLow;
  CHECK(corto > 60 && corto < 120 && largo > 300, "una vuelta de la izquierda suena corto; una de la derecha, largo");
  pitidosLow = 0; ticsIzq = 30; run(200);
  CHECK(pitidosLow == 0, "sin completar otra vuelta no suena");
  feed("ruedas oir"); run(50);
  CHECK(!oirRuedas && contiene("apagada"), "ruedas oir otra vez la apaga");
  ticsIzq = 0; ticsDer = 0;

  printf("\n### al llegar suena la bocina; si no llega, tres cortitos\n");
  pitidosLow = 0; cap.clear(); feed("avanzar 20"); run(3000);
  CHECK(contiene("llegue: 20 cm") && pitidosLow > 250 && pitidosLow < 400, "al llegar, un pitido (150 ms)");
  cadaMsI = 0; cadaMsD = 0; pitidosLow = 0; cap.clear(); feed("avanzar 20"); run(22000);
  CHECK(contiene("no llegue") && pitidosLow > 300 && pitidosLow < 450, "si no llega, tres pitidos cortos (60 ms cada uno)");
  cadaMsI = cadaMsD = 10; ticsIzq = 0; ticsDer = 0;

  printf("\n### los limites\n");
  cap.clear(); feed("avanzar 500"); run(50);
  CHECK(contiene("uso: avanzar 30"), "mas de 300 cm no se acepta");
  cap.clear(); feed("avanzar"); run(50);
  CHECK(contiene("uso: avanzar 30"), "sin numero, explica");

  printf("\n### ruedas / ruedas cero\n");
  ticsIzq = 7; ticsDer = 9;
  cap.clear(); feed("ruedas"); run(50);
  CHECK(contiene("agujeros: izq 7 der 9") && contiene("mm por agujero: izq 9.30 der 9.40"), "muestra los agujeros y las medidas");
  cap.clear(); feed("ruedas cero"); run(50);
  CHECK(ticsIzq == 0 && ticsDer == 0, "pone los contadores en cero");

  printf("\n### guardar en la memoria del robot\n");
  feed("calibrar guardar"); run(50);
  mmIzq100 = 0; mmDer100 = 0; rueCargar();
  CHECK(mmIzq100 == 930 && mmDer100 == 940, "al prender, las medidas vuelven solas");
  feed("calibrar cero"); run(50);
  mmIzq100 = 0; mmDer100 = 0; rueCargar();
  CHECK(mmIzq100 == 930, "calibrar cero NO borra las medidas de las ruedas (son del robot, no del manejo)");
  EEPROM.update(31, 0xFF); mmIzq100 = 0; mmDer100 = 0; rueCargar();
  CHECK(mmIzq100 == 0, "una memoria rota (suma que no cuadra) se ignora");
  feed("calibrar ruedas 9.3 9.4"); feed("calibrar guardar"); run(50);

  printf("\n### exportar\n");
  cap.clear(); feed("calibrar exportar"); run(100);
  CHECK(contiene("MM_AGUJERO_IZQ_X100 930") && contiene("MM_AGUJERO_DER_X100 940") && contiene("calibrar ruedas 9.30 9.40"), "la lista para el chat lleva las medidas");

  printf("\n%s\n", fallos ? "HAY FALLOS" : "TODO BIEN");
  printf("\n### avanzar dentro de un programa (encadena pasos)\n");
  ticsIzq = 0; ticsDer = 0; cap.clear();
  feed("borrar"); feed("programa"); feed("avanzar 10"); feed("esperar 1"); feed("retroceder 10"); feed("fin"); run(100);
  feed("ejecutar 1"); run(12000);
  CHECK(cuenta("llegue: 10 cm") >= 2, "un programa con avanzar y retroceder los hace uno tras otro");
  return fallos ? 1 : 0;
}
