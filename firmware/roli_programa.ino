/*
  ===========================================================
   ROLI, el robot de Yacko y Kala - "Programar con palabras" (Arduino UNO)
  ===========================================================
  Un solo programa con 6 NIVELES. Cada nivel desbloquea palabras nuevas.
  Para subir de nivel: cambia el numero de la linea  #define NIVEL  y
  vuelve a cargar el programa con el cable USB.

   NIVEL 1  Hablar:      hola, di, led, parpadear, ayuda
   NIVEL 2  Moverse:     adelante, atras, izquierda, derecha, parar
   NIVEL 3  Tiempo:      adelante 2 (segundos), velocidad 150, calibrar, desvio
   NIVEL 4  Programas:   programa ... fin, listar, ejecutar, esperar
   NIVEL 5  Ojos:        distancia, escanear, mirar, proteccion
   NIVEL 6  Decidir:     cuando obstaculo <orden>, explorar

  El robot entiende las ordenes por DOS caminos a la vez:
   - Cable USB    (Monitor Serie del Arduino IDE, 9600 baudios, "Nueva linea")
   - Bluetooth    (modulo BLE en los pines 11 y 12, con consola_robot.py)
  Contesta siempre por el mismo camino por el que le hablaron.

  CALIBRAR SIN VOLVER A CARGAR EL PROGRAMA (nivel 3 en adelante):
   calibrar ver | recto | velocidad 90 84 | kick 160 | ender 4 | zigzag 12 | giro mas
   desvio izq | desvio der      (le cuentas hacia donde se fue y el se corrige)
   rumbo | rumbo 1 | rumbo 0    (ir recto: los encoders comparan las dos ruedas y el robot se corrige solo)
   calibrar guardar             (lo deja en la memoria del robot, sobrevive al apagado)
   calibrar exportar            (imprime una lista de texto para llevar al chat)
   bocina tono 2700             (la nota en que la bocina suena mas fuerte; 0 = seguido. Queda guardada sola)
   calibrar cero                (vuelve a los valores de fabrica, el "cero")

  Escribir las ordenes SIN tildes y sin importar mayusculas/minusculas.
  Las comas de los decimales sirven:  adelante 0,5

  Conexiones (elegir MAPA_PINES 1, 2 o 3 mas abajo):
                  MAPA 1 (Roli)        MAPA 2
   Modulo BLE   TX->11, RX->12      TX->11, RX->12
   Motor izq    IN1=5,  IN2=6       ENA=10, IN1=9, IN2=8
   Motor der    IN3=9,  IN4=10      ENB=5,  IN3=7, IN4=6
   HC-SR04      TRIG=A0, ECHO=A1    TRIG=A0, ECHO=A1   (nivel 5; igual en los 3 mapas)
   Servo SG90   senal -> 3          senal -> 3         (nivel 5 en adelante)
   HC-SR04 trasero (opcional) TRIG2=A3, ECHO2=A4  (frena al ir hacia atras; nivel 5)

  CABLEADO DEL 18-NOV-2026 (el de la guia "docs/CABLEADO.md", igual en los 3 mapas):
   Servo SG90    senal -> 7  (antes el 3: el 2 y el 3 quedan para las ruedas)
                 su + al borne 5V del L298N, no al 5V del Arduino
   Encoder izq   DO -> 2     Encoder der   DO -> 3   (los unicos pines que avisan solos)
   Zumbador      I/O -> 8    (suena con LOW: "nivel bajo")
   Bateria       VIN -[10k]- A2 -[10k]- GND
   La palabra "info" muestra cuantos agujeros conto cada rueda y la bateria.

  Nota tecnica: el servo se mueve con pulsos propios (sin la libreria
  Servo) porque esa libreria desactiva la velocidad (PWM) de los pines 9 y
  10, que son los del motor derecho.
*/

#include <SoftwareSerial.h>
struct Linea;                    // aviso para el IDE de Arduino: sus prototipos automaticos usan Linea antes de su definicion (linea ~143)

// >>> CAMBIA ESTE NUMERO (1 a 6) PARA DESBLOQUEAR PALABRAS NUEVAS <<<
#define NIVEL 6

// >>> ELEGI 1, 2 o 3 SEGUN COMO ESTE CABLEADO ROLI (ver el manual) <<<
//   1 = Roli como esta armado hoy: cables en IN1-IN4 y los puentes (jumpers)
//       puestos en ENA y ENB del L298N  (viene por defecto)
//   2 = cables tambien en ENA y ENB (sin puentes), 3 = uno propio (editar abajo)
// Si Roli no se mueve o una rueda no responde, escribi:  probar
#define MAPA_PINES 1
// Si una rueda gira al reves de lo esperado, pone true en esa rueda.
const bool INVERTIR_IZQ = false;
const bool INVERTIR_DER = false;

#include <EEPROM.h>                // la calibracion y la nota de la bocina se guardan en el robot

// ---------- Pines ----------
SoftwareSerial miBT(11, 12);       // 11 = RX (recibe), 12 = TX (envia)
const byte SERVO_PIN = 7;          // servo del "cuello" (18-nov: del 3 al 7, el 3 es de la rueda derecha)
const byte LED = 13;               // led de la placa
#if MAPA_PINES == 1
// Mapa 1 (Roli): el L298N tiene puestos los puentes de ENA y ENB;
// la velocidad se manda por los mismos pines IN.
const byte IN1 = 5, IN2 = 6;       // motor izquierdo
const byte IN3 = 9, IN4 = 10;      // motor derecho
#elif MAPA_PINES == 2
// Mapa 2: ENA y ENB con cable propio (velocidad); IN1 a IN4 dan el sentido.
// Saca los puentes (jumpers) de ENA y ENB del L298N.
const byte ENA = 10, IN1 = 9, IN2 = 8;   // motor izquierdo
const byte ENB = 5,  IN3 = 7, IN4 = 6;   // motor derecho
#else
// Mapa 3: el tuyo. Cambia los numeros por los pines donde conectaste cada cable.
// (ENA y ENB deben ser pines con PWM: 3, 5, 6, 9, 10 u 11. El 3 y el 11 ya estan usados.)
const byte ENA = 10, IN1 = 9, IN2 = 8;   // motor izquierdo
const byte ENB = 5,  IN3 = 7, IN4 = 6;   // motor derecho
#endif

// Sensor ultrasonico HC-SR04 de Roli: sus cables van a los pines A0 (Trig) y A1 (Echo) (se usan
// como pines digitales comunes). Si 'distancia' dice siempre "no veo nada",
// intercambia A0 y A1 aqui abajo y vuelve a subir el programa.
const byte TRIG = A0, ECHO = A1;

// Segundo sensor (opcional), fijo mirando hacia ATRAS, sin servo. Sirve para no chocar
// al retroceder. Sus cables van a A3 (Trig) y A4 (Echo); Vcc y GND a la barra de 5 V.
// Si todavia no lo conectaste, deja HAY_SENSOR_TRASERO en false.
const bool HAY_SENSOR_TRASERO = true;
const byte TRIG2 = A3, ECHO2 = A4;

// ---------- Ajustes que se pueden tocar ----------
#define LINEA_MAX 40               // largo maximo de una orden
#define PASOS 12                   // pasos maximos de un programa
#define PASO_LEN 22                // largo maximo de cada paso
const unsigned long SEGURIDAD_MS = 4000UL;      // sin "tiempo", frena solo a los 4 s
const unsigned long EXPLORAR_MAX_MS = 0UL;      // explorar sigue hasta 'parar' (0 = sin limite; 'explorar 60' = 60 s)
const int SERVO_FRENTE = 80, SERVO_IZQ = 140, SERVO_DER = 20;  // si mira al reves, intercambia IZQ y DER

// Medidor de bateria (opcional). Se arma con dos resistencias: del pin VIN a A2 va
// R_ALTA, y de A2 a GND va R_BAJA. Cuando las conectes, cambia a true.
const bool HAY_MEDIDOR_BATERIA = true;            // 18-nov-2026: armado con dos de 10k
const byte PIN_BATERIA = A2;
const unsigned long R_ALTA = 10000, R_BAJA = 10000;   // ohmios (pueden ser 10k y 10k)

// Zumbador (18-nov-2026): modulo de 3 patas que suena con LOW ("nivel bajo").
// Si todavia no esta conectado, deja HAY_ZUMBADOR en false.
const bool HAY_ZUMBADOR = true;
const byte ZUMBADOR = 8;

Stream* canalActual = &Serial;     // por donde hablo la ultima persona
// ---------- Utilidades ----------
// Corta la siguiente palabra de un texto (separa por espacios).
char* tomar(char** p) {
  if (!*p) return NULL;
  while (**p == ' ') (*p)++;
  if (**p == 0) return NULL;
  char* ini = *p;
  while (**p && **p != ' ') (*p)++;
  if (**p) { **p = 0; (*p)++; }
  return ini;
}

bool esNumero(const char* s) {
  return s && (isdigit((unsigned char)s[0]) || s[0] == '.');
}
// Un numero con decimales, en milesimas: "0.35" = 350. Sin float: esa libreria sola ocupa casi 2 KB.
long milesimas(const char* s) {
  long n = 0;
  int lugar = 1000;                  // lo que vale la cifra que sigue despues del punto
  bool punto = false;
  for (; *s; s++) {
    if (*s == '.' && !punto) punto = true;
    else if (!isdigit((unsigned char)*s)) break;
    else if (!punto) { if (n < 1000000L) n = n * 10 + (*s - '0') * 1000L; }
    else { lugar /= 10; n += (*s - '0') * lugar; }
  }
  return n;
}
// Un numero entero dentro de un rango.
int entero(const char* s, int menor, int mayor) { long n = atol(s); return constrain(n, menor, mayor); }

// ---------- Hablar por donde me hablaron (una sola funcion para cada cosa: ocupa menos que repetir el canal en cada frase) ----------
typedef const __FlashStringHelper* Texto;
void dice(Texto t)        { canalActual->print(t); }
void dice(const char* t)  { canalActual->print(t); }
void dice(long n)         { canalActual->print(n); }
void renglon()            { canalActual->println(F("")); }
void diceln(Texto t)       { dice(t); renglon(); }
void diceln(const char* t) { dice(t); renglon(); }
void diceln(long n)        { dice(n); renglon(); }
void dice(Texto t, long n)   { dice(t); dice(n); }
void diceln(Texto t, long n) { dice(t); diceln(n); }
void ok(const char* palabra) { dice(F("ok ")); diceln(palabra); }
// Escribe un numero x100 como «9.30».
void dosDecimales(int v100) { dice(v100 / 100); dice(v100 % 100 < 10 ? F(".0") : F(".")); dice(v100 % 100); }
bool es(const char* a, Texto b) { return a && !strcmp_P(a, (const char*)b); }   // la palabra es esa?

// Encoders de las ruedas (18-nov-2026): un sensor de horquilla por rueda, con el disco de 22 ranuras (22 tics por vuelta de rueda)
// ranurado. Cada agujero que pasa es un "tic". Van en el 2 y el 3, los dos unicos pines del
// UNO que avisan solos (interrupciones) aunque el programa este haciendo otra cosa.
const bool HAY_ENCODERS = true;
const byte ENC_IZQ = 2, ENC_DER = 3;
volatile unsigned long ticsIzq = 0, ticsDer = 0;
// Filtro de ruido (22-dic-2026): los motores andando meten chispazos en el cable del sensor y se contarian como agujeros. Ni a
// fondo pasa un agujero cada menos de unos 13 ms: lo que llega antes de TIC_MIN_MS se descarta y se anota aparte (ruido).
const byte TIC_MIN_MS = 5;
volatile unsigned long ticUltI = 0, ticUltD = 0;
volatile unsigned int ruidoI = 0, ruidoD = 0;
void contados(unsigned long &i, unsigned long &d) { noInterrupts(); i = ticsIzq; d = ticsDer; interrupts(); }   // sin que cambien a mitad de la lectura
void ticIzq() { unsigned long t = millis(); if (t - ticUltI < TIC_MIN_MS) { ruidoI++; return; } ticUltI = t; ticsIzq++; }
void ticDer() { unsigned long t = millis(); if (t - ticUltD < TIC_MIN_MS) { ruidoD++; return; } ticUltD = t; ticsDer++; }

// Distancia con los encoders (8-dic-2026, Mauro: «poder darle ordenes: que avance cierta distancia»): cuantos mm avanza la
// rueda por cada agujero del disco, medido con la regla (laptop: calibrar-distancia.html). x100 para no usar decimales. 0 = sin medir.
#if NIVEL >= 3
int mmIzq100 = 0, mmDer100 = 0;
unsigned long metaMm = 0;              // distancia pedida con "avanzar"/"retroceder" (0 = ninguna)
unsigned long ticI0 = 0, ticD0 = 0;    // agujeros contados cuando arranco
bool oirRuedas = false;                // la bocina avisa cada vuelta entera de cada rueda (22 agujeros)
unsigned long vueltasI = 0, vueltasD = 0;
// Rumbo (9-dic-2026, Mauro: «detectar cuando una rueda gira mas que otra al ir recto y que el robot compense»): al ir derecho
// (adelante/atras) compara lo que cuenta cada rueda desde que arranco y suma o resta un poco de fuerza a cada una (`trim`).
// Compara en mm si las ruedas estan medidas (calibrar ruedas), si no, en agujeros. `rumbo 0` lo apaga.
bool rumboOn = true;
int trim = 0;                          // + = mas fuerza a la izquierda y menos a la derecha (-30 a 30)
const int RUMBO_TOPE = 30;             // lo maximo que corrige, en potencia
const unsigned long RUMBO_CADA_MS = 150UL;
unsigned long rumboProx = 0, rumboI0 = 0, rumboD0 = 0;
long rumboErr = 0;                     // lo ultimo medido: izq - der, en mm x100 (o agujeros x100 sin medidas)
bool rumboDuda = false;                // las dos ruedas cuentan demasiado distinto: es un sensor, no el piso; no se corrige
// "ruedas probar" (22-dic-2026): anda 2 segundos SIN rumbo y dice si los sensores cuentan bien con los motores en marcha
bool probandoRuedas = false, rumboAntes = true;
bool medidas() { return mmIzq100 > 0 && mmDer100 > 0; }
#endif

// La nota de la bocina (25-dic-2026, Mauro: «hacerla sonar lo mas fuerte posible»): cada zumbador tiene UNA nota en la que suena fuerte.
// 0 = seguido (los "activos", que suenan solos: hacerlos vibrar les saca la mitad de la fuerza); si no, de a 50 Hz (54 = 2700 Hz, lo comun
// en los "pasivos"). Se busca de oido con "bocina 600 2700" y se guarda con "bocina tono 2700" (direcciones 36 y 37 de la memoria).
byte tono = 54;
const byte TONO_DIR = 36;
void pitido(unsigned int ms) {
  if (!HAY_ZUMBADOR) return;
  if (!tono) { digitalWrite(ZUMBADOR, LOW); delay(ms); }
  else {
    unsigned int media = 10000U / tono;                      // media onda, en us
    for (unsigned int i = (unsigned long)ms * tono / 20; i; i--) {
      digitalWrite(ZUMBADOR, LOW);  delayMicroseconds(media - 5);   // 5: lo que tarda digitalWrite
      digitalWrite(ZUMBADOR, HIGH); delayMicroseconds(media - 5);
    }
  }
  digitalWrite(ZUMBADOR, HIGH);    // HIGH = callado
}

// ---------- Estado general ----------
struct Linea { char b[LINEA_MAX]; byte n; unsigned long t; };
Linea lUSB = {{0}, 0, 0};
Linea lBT  = {{0}, 0, 0};

bool progEjecutando = false;       // hay un programa corriendo
bool explorando = false;           // modo explorar activo

// ===========================================================
//  NIVEL 2: MOTORES
// ===========================================================
#if NIVEL >= 2
char mov = 'S';                    // S=parado F=adelante B=atras L=izquierda R=derecha M=manejar (cada rueda con su fuerza)
int manIzq = 0, manDer = 0, manVa = 0;   // manejar: fuerza de cada rueda (de -255 a 255) y para donde va (+ adelante, - atras, 0 gira en el lugar)
unsigned long movInicio = 0, movFin = 0;

// ---------------------------------------------------------------------------
//  EL CERO: la calibracion de fabrica de Roli (14-nov-2026)
// ---------------------------------------------------------------------------
// Estos numeros son el punto de partida. Se pueden cambiar SIN cargar el programa con
// "calibrar ..." y guardar con "calibrar guardar". "calibrar exportar" imprime esta misma lista
// con estos MISMOS nombres, para llevarla al chat y reajustar el programa por USB.
// "calibrar cero" vuelve a estos valores.
const int VEL_IZQ_INICIAL = 90, VEL_DER_INICIAL = 84;   // la rueda derecha rinde distinto: esta diferencia compensa el desvio medido
// Arranque desde cero: al empezar a moverse desde parado, durante KICK_MS usa KICK_VEL
// (manteniendo la proporcion izq/der) para vencer la inercia y la rueda loca.
const int KICK_VEL = 160;                       // 60 a 255
const unsigned int KICK_MS = 150;               // 0 a 500
// Enderezado de la rueda loca: al empezar a ir derecho (adelante o atras), despues del empujon,
// da ENDEREZAR_GOLPES golpes cortos y bruscos, una rueda fuerte y la otra suelta, alternando
// izquierda y derecha, para forzar a la rueda loca a ponerse derecha. 0 = sin golpes.
const byte ENDEREZAR_GOLPES = 4;                // 0 a 10
const int ENDEREZAR_FUERZA = 160;               // 60 a 255
const unsigned int ENDEREZAR_MS = 60;           // duracion de cada golpe, 20 a 200
const unsigned int ENDEREZAR_PAUSA_MS = 60;     // entre golpe y golpe va a la velocidad normal, 0 a 300
// Zigzag suave mientras va derecho (despues del enderezado): las ruedas se alternan un poco.
const int ZIG_DELTA = 12;                       // 0 a 30. Mas alto = zigzag mas marcado
const int ZIG_PULSO = 45;                       // potencia extra del golpe cada tanto (0 = sin golpes), 0 a 100
const int GIRO_MS_POR_GRADO = 8;                // cuanto tarda en girar 1 grado (nivel 6: girar, explorar), 1 a 30

// Valores en uso (arrancan en el cero, o en lo guardado en el robot).
int kickVel = KICK_VEL;
int kickMs = KICK_MS;
int enderN = ENDEREZAR_GOLPES;
int enderFuerza = ENDEREZAR_FUERZA;
int enderMs = ENDEREZAR_MS, enderPausaMs = ENDEREZAR_PAUSA_MS;
int zigDelta = ZIG_DELTA, zigPulso = ZIG_PULSO, giroMs = GIRO_MS_POR_GRADO;
byte enderFase = 0;                 // 0 no, 1 golpe, 2 pausa
byte enderK = 0;                    // cuantos golpes lleva
unsigned long enderHasta = 0;
unsigned long kickHasta = 0;
// Zigzag suave: al ir derecho (o en reversa) las ruedas se alternan un poco, izq mas fuerte / der mas
// fuerte, para que la rueda loca no se "enganche" en una direccion. En promedio va recto.
// Ademas, cada tanto da un golpe corto de potencia a las dos ruedas para sacarla de los bordes.
bool zigzagOn = true;                       // 'zigzag 0' lo apaga, 'zigzag 1' lo enciende
const unsigned long ZIG_MEDIO_MS = 350UL;   // cada cuanto cambia de lado
const unsigned long ZIG_PULSO_MS = 70UL;    // duracion de cada golpe
const unsigned long ZIG_PULSO_CADA_MS = 1500UL;  // cada cuanto
int zigSigno = 1;
unsigned long zigCambio = 0, pulsoProximo = 0, pulsoHasta = 0;
int velIzq = VEL_IZQ_INICIAL, velDer = VEL_DER_INICIAL;    // 60 a 255 (por debajo de ~70 los motores no arrancan)

// Una rueda: v > 0 adelante, v < 0 atras, 0 parada (de -255 a 255).
__attribute__((noinline)) void rueda(bool izquierda, int v) {
  if (izquierda ? INVERTIR_IZQ : INVERTIR_DER) v = -v;
  int fuerza = abs(v);
  byte a = izquierda ? IN1 : IN3;
  byte b = izquierda ? IN2 : IN4;
#if MAPA_PINES == 1
  if (v > 0)      { analogWrite(a, fuerza); digitalWrite(b, LOW); }
  else if (v < 0) { digitalWrite(a, LOW);   analogWrite(b, fuerza); }
  else            { digitalWrite(a, LOW);   digitalWrite(b, LOW); }
#else
  digitalWrite(a, v > 0 ? HIGH : LOW);
  digitalWrite(b, v < 0 ? HIGH : LOW);
  analogWrite(izquierda ? ENA : ENB, fuerza);
#endif
}

int empujon(int v) { return !v || abs(v) >= kickVel ? v : v > 0 ? kickVel : -kickVel; }

void aplicarMotores() {
  int vi = velIzq, vd = velDer;
  bool recto = (mov == 'F' || mov == 'B');
  if (kickHasta && mov != 'S') {                     // arranque desde cero: empujon, en cualquier sentido
    int mx = (vi > vd) ? vi : vd;
    if (mov == 'M') { vi = empujon(manIzq); vd = empujon(manDer); }
    else if (mx > 0 && mx < kickVel) { vi = (long)vi * kickVel / mx; vd = (long)vd * kickVel / mx; }
  } else if (recto && enderFase == 1) {              // golpe del enderezado: una rueda fuerte, la otra suelta
    if (enderK % 2 == 0) { vi = enderFuerza; vd = 0; } else { vi = 0; vd = enderFuerza; }
  } else if (zigzagOn && recto && !enderFase) {      // zigzag y golpes de potencia
    vi += zigSigno * zigDelta; vd -= zigSigno * zigDelta;
    if (pulsoHasta) { vi += zigPulso; vd += zigPulso; }
    vi = constrain(vi, 60, 255); vd = constrain(vd, 60, 255);
  } else if (mov == 'M') { vi = manIzq; vd = manDer; }
#if NIVEL >= 3
  if (rumboOn && recto && !kickHasta && !enderFase && trim) { vi = constrain(vi + trim, 60, 255); vd = constrain(vd - trim, 60, 255); }
#endif
  if (mov == 'S') vi = vd = 0;
  if (mov == 'B' || mov == 'L') vi = -vi;
  if (mov == 'B' || mov == 'R') vd = -vd;
  rueda(true, vi); rueda(false, vd);
}

void detener() {
  mov = 'S'; kickHasta = 0; enderFase = 0; pulsoHasta = 0;
#if NIVEL >= 3
  metaMm = 0;
#endif
  aplicarMotores();
}
#if NIVEL >= 3
// Lo recorrido desde que arranco, en mm: el promedio de las dos ruedas (cada una con su medida).
unsigned long recorridoMm() {
  unsigned long ti, td; contados(ti, td); ti -= ticI0; td -= ticD0;
  return (ti * (unsigned long)mmIzq100 / 100UL + td * (unsigned long)mmDer100 / 100UL) / 2;
}
// "ruedas oir": la bocina suena cada vez que una rueda da una vuelta entera (22 agujeros): la izquierda con un pitido corto, la derecha con uno largo.
// Mientras anda, los pitidos son mas cortos: un pitido frena todo el programa, y con uno largo tardaria en ver una pared.
void finPruebaRuedas() {
  probandoRuedas = false; rumboOn = rumboAntes;
  unsigned long ms = millis() - movInicio;
  delay(300);                          // que termine de rodar
  noInterrupts(); long ti = ticsIzq - ticI0, td = ticsDer - ticD0; unsigned int ri = ruidoI, rd = ruidoD; interrupts();
  dice(F("prueba andando "), (long)ms); dice(F(" ms | agujeros izq "), ti); dice(F(" der "), td);
  dice(F(" | ruido izq "), (long)ri); diceln(F(" der "), (long)rd);
  long mayor = ti > td ? ti : td, dif = ti > td ? ti - td : td - ti;
  if (ms < 1000)                  diceln(F("MUY CORTA: freno antes. Deja 1 metro libre y repeti"));
  else if (ti < 5 && td < 5)      diceln(F("MAL: ninguna rueda cuenta andando"));
  else if (ti < 5)                diceln(F("MAL: la izquierda no cuenta andando"));
  else if (td < 5)                diceln(F("MAL: la derecha no cuenta andando"));
  else if ((long)ri > ti || (long)rd > td) diceln(F("DUDOSO: mucho ruido de los motores en el sensor"));
  else if (dif * 100 > mayor * 25) diceln(F("DUDOSO: una cuenta mucho menos. Se torcio o un sensor pierde agujeros"));
  else                            diceln(F("BIEN: las dos cuentan andando"));
}
void tickRuedas() {
  if (probandoRuedas && mov == 'S') finPruebaRuedas();
  if (!oirRuedas) return;
  unsigned long vi, vd; contados(vi, vd); vi /= 22; vd /= 22;     // la cuenta larga, con las interrupciones andando: si no, el Bluetooth oye mal
  if (vi != vueltasI) { vueltasI = vi; pitido(mov == 'S' ? 40 : 10); }
  if (vd != vueltasD) { vueltasD = vd; pitido(mov == 'S' ? 160 : 40); }
}
void avisoLlegada(bool llego) {
  unsigned long ti, td; contados(ti, td); ti -= ticI0; td -= ticD0;
  dice(llego ? F("llegue: ") : F("no llegue: "));
  dice((long)(recorridoMm() / 10)); dice(F(" cm (agujeros izq "));
  dice((long)ti); dice(F(" der "), (long)td); diceln(F(")"));
  if (llego) pitido(150);                                  // un pitido: llego
  else for (byte k = 0; k < 3; k++) { pitido(60); delay(60); }   // tres cortitos: no llego
}
#endif

// ms = 0 significa "hasta que le digas parar" (con frenado de seguridad)
void mover(char m, unsigned long ms) {
  if (mov != 'S' && mov != m) {    // pausa corta al cambiar de sentido (cuida las baterias)
    detener();
    delay(80);
  }
  kickHasta = (mov != m) ? millis() + kickMs : 0;   // empujon solo si arranca o cambia de sentido
  if (mov != m) enderFase = 0;
  if (mov != m) { zigCambio = millis() + ZIG_MEDIO_MS; pulsoProximo = millis() + ZIG_PULSO_CADA_MS; pulsoHasta = 0; }
  mov = m;
  movInicio = millis();
  movFin = ms ? movInicio + ms : 0;
  aplicarMotores();
}

char movimientoDe(const char* w) {
  if (es(w, F("adelante")))  return 'F';
  if (es(w, F("atras")))     return 'B';
  if (es(w, F("izquierda"))) return 'L';
  if (es(w, F("derecha")))   return 'R';
  return 0;
}

// Fin del arranque (empujon y enderezado): desde ahora corre el zigzag normal.
void arranqueTermino(unsigned long ahora) {
#if NIVEL >= 3
  contados(rumboI0, rumboD0);
  trim = 0; rumboErr = 0; rumboDuda = false; rumboProx = ahora + RUMBO_CADA_MS;
#endif
  zigCambio = ahora + ZIG_MEDIO_MS; pulsoProximo = ahora + ZIG_PULSO_CADA_MS; pulsoHasta = 0;
}

void tickMovimiento() {
  if (mov == 'S') return;
  unsigned long ahora = millis();
#if NIVEL >= 3
  if (metaMm > 0 && recorridoMm() >= metaMm) { detener(); avisoLlegada(true); return; }   // llego a la distancia pedida
#endif
  if (kickHasta && (long)(ahora - kickHasta) >= 0) {           // fin del empujon
    kickHasta = 0;
    if ((mov == 'F' || mov == 'B') && enderN > 0) { enderFase = 1; enderK = 0; enderHasta = ahora + enderMs; }
    else arranqueTermino(ahora);
    aplicarMotores();
  }
  if (enderFase && (long)(ahora - enderHasta) >= 0) {          // golpes de enderezado
    if (enderFase == 1) { enderFase = 2; enderHasta = ahora + enderPausaMs; }
    else {
      enderK++;
      if (enderK >= enderN) { enderFase = 0; arranqueTermino(ahora); }
      else { enderFase = 1; enderHasta = ahora + enderMs; }
    }
    aplicarMotores();
  }
  if (zigzagOn && (mov == 'F' || mov == 'B') && !kickHasta && !enderFase) {
    bool cambio = false;
    if ((long)(ahora - zigCambio) >= 0) { zigSigno = -zigSigno; zigCambio = ahora + ZIG_MEDIO_MS; cambio = true; }
    if (pulsoHasta && (long)(ahora - pulsoHasta) >= 0) { pulsoHasta = 0; cambio = true; }
    if (zigPulso > 0 && !pulsoHasta && (long)(ahora - pulsoProximo) >= 0) {
      pulsoHasta = ahora + ZIG_PULSO_MS; pulsoProximo = ahora + ZIG_PULSO_CADA_MS; cambio = true;
    }
    if (cambio) aplicarMotores();
  }
#if NIVEL >= 3
  if (rumboOn && HAY_ENCODERS && (mov == 'F' || mov == 'B') && !kickHasta && !enderFase && (long)(ahora - rumboProx) >= 0) {
    rumboProx = ahora + RUMBO_CADA_MS;
    unsigned long ti, td; contados(ti, td); ti -= rumboI0; td -= rumboD0;
    if (ti >= 3 && td >= 3) {            // con menos agujeros no hay de donde comparar (o un encoder no cuenta)
      bool med = medidas();
      long e = med ? (long)ti * mmIzq100 - (long)td * mmDer100 : ((long)ti - (long)td) * 100L;
      long umbral = med ? (mmIzq100 + mmDer100) / 2 : 100L;     // un agujero de diferencia
      int nuevo = trim;
      unsigned long mayor = ti > td ? ti : td, dif = ti > td ? ti - td : td - ti;
      rumboDuda = mayor >= 12 && dif * 100UL > mayor * 40UL;
      if (rumboDuda) nuevo = 0;           // un sensor pierde agujeros: corregir con eso torceria al robot
      else if (e >= umbral) nuevo -= 2;        // la izquierda se adelanta: le baja y le sube a la derecha
      else if (e <= -umbral) nuevo += 2;
      nuevo = constrain(nuevo, -RUMBO_TOPE, RUMBO_TOPE);
      rumboErr = e;
      if (nuevo != trim) { trim = nuevo; aplicarMotores(); }
    }
  }
#endif
  if (movFin > 0) {
    if ((long)(ahora - movFin) >= 0) {
#if NIVEL >= 3
      bool pedia = metaMm > 0;
#endif
      detener();
#if NIVEL >= 3
      if (pedia) avisoLlegada(false);        // se acabo el tiempo sin llegar (una rueda trabada, un disco que no cuenta)
#endif
    }
  } else if (!explorando && ahora - movInicio > SEGURIDAD_MS) {
    detener();
    diceln(F("parada de seguridad"));
  }
}
#endif

// ===========================================================
//  NIVEL 5: SENSOR Y SERVO
// ===========================================================
#if NIVEL >= 5
int umbral = 20;                   // cm. 0 = proteccion apagada
unsigned long ultMedida = 0;

// Devuelve la distancia en cm. 0 = no hay eco (nada a la vista).
long medirCm(byte trig, byte echo) {
  digitalWrite(trig, LOW);  delayMicroseconds(2);
  digitalWrite(trig, HIGH); delayMicroseconds(10);
  digitalWrite(trig, LOW);
  long dur = pulseIn(echo, HIGH, 25000UL);
  if (dur == 0) return 0;
  return dur / 58;
}
long distanciaCm()       { return medirCm(TRIG, ECHO); }      // sensor delantero (con servo)
long distanciaAtrasCm()  { return medirCm(TRIG2, ECHO2); }    // sensor trasero (fijo)

// Hay algo cerca adelante? Si lo hay, lo dice.
bool hayPared() {
  long d = umbral > 0 ? distanciaCm() : 0;
  if (d <= 0 || d >= umbral) return false;
  dice(F("No avanzo: obstaculo a "), d); diceln(F(" cm"));
  return true;
}

// Un solo pulso (para mover el servo sin frenar al robot) y una version rapida.
void servoPulso(int ang) {
  ang = constrain(ang, 0, 180);
  unsigned int us = 544 + (unsigned long)ang * (2400 - 544) / 180;
  digitalWrite(SERVO_PIN, HIGH);
  delayMicroseconds(us);
  digitalWrite(SERVO_PIN, LOW);
}
// Mueve el servo con pulsos propios (unos 0,35 s) y lo deja quieto.
void servoIr(int ang) {
  for (byte i = 0; i < 18; i++) { servoPulso(ang); delay(20); }
}
void servoRapido(int ang) {          // unos 0,18 s, suficiente para saltos de 20 grados
  for (byte i = 0; i < 9; i++) { servoPulso(ang); delay(20); }
}

// Si va hacia adelante y hay algo cerca: frena.
void tickProteccion() {
  if (umbral == 0) return;
  int suma = (mov == 'M') ? manVa : 0;
  bool atras = (mov == 'B') || suma < 0;
  if (mov != 'F' && suma <= 0 && !(atras && HAY_SENSOR_TRASERO)) return;
  if (explorando && !atras) return;     // explorar vigila el frente por su cuenta (barriendo)
  if (millis() - ultMedida < 60) return;
  ultMedida = millis();
  long d = atras ? distanciaAtrasCm() : distanciaCm();
  if (d > 0 && d < umbral) {
    detener();
    dice(atras ? F("OBSTACULO ATRAS a ") : F("OBSTACULO a "));
    dice(d);
    diceln(F(" cm"));
  }
}
#endif

// ===========================================================
//  NIVEL 4: PROGRAMAS
// ===========================================================
#if NIVEL >= 4
char prog[PASOS][PASO_LEN];
byte progN = 0;                    // cuantos pasos hay guardados
byte progIdx = 0;                  // paso que toca
byte progVeces = 0;                // vueltas que faltan
unsigned long progEsperaHasta = 0;
bool modoGrabar = false;

void grabarPaso(char* l) {
  if (es(l, F("fin"))) {
    modoGrabar = false;
    dice(F("Programa guardado: "), progN);
    diceln(F(" pasos. Prueba: ejecutar"));
    return;
  }
  if (progN >= PASOS) { diceln(F("Memoria llena. Escribe: fin")); return; }
  strncpy(prog[progN], l, PASO_LEN - 1);
  prog[progN][PASO_LEN - 1] = 0;
  progN++;
  dice(F("  paso "), progN); dice(F(": ")); diceln(prog[progN - 1]);
}
#endif

// ===========================================================
//  NIVEL 6: REGLAS Y EXPLORAR
// ===========================================================
#if NIVEL >= 6
char reaccion[PASO_LEN] = "";      // lo que hace cuando ve un obstaculo (vacio = decide solo)
unsigned long exploraInicio = 0;
#endif

// Porcentaje aproximado de las pilas de litio segun su tension (en reposo).
int porcentajePilas(int cv) {        // las dos pilas juntas, en centesimas de volt: 740 = 7,40 V (3,70 cada una)
  static const int  tv[] = {600, 660, 700, 740, 760, 800, 840};
  static const byte tp[] = {0, 5, 15, 40, 55, 80, 100};
  if (cv <= tv[0]) return 0;
  for (byte i = 1; i < 7; i++) {
    if (cv <= tv[i]) return tp[i - 1] + (cv - tv[i - 1]) * (tp[i] - tp[i - 1]) / (tv[i] - tv[i - 1]);
  }
  return 100;
}
// La tension de las dos pilas juntas, en centesimas de volt (promedio de 16 lecturas).
int tensionPilas() {
  unsigned long suma = 0;
  for (byte i = 0; i < 16; i++) suma += analogRead(PIN_BATERIA);
  return (suma * 500 * ((R_ALTA + R_BAJA) / 100) / (R_BAJA / 100) + 8184) / 16368;      // 16368 = 16 lecturas x 1023
}

// medidor (29-dic-2026): lo que llega de verdad a A2, para saber si falla el medidor o si son las pilas.
//   a2 = lectura cruda (0 a 1023) | tirando = la misma con la resistencia interna hacia 5 V: si el cable
//   esta suelto sube a 1023; con las dos resistencias bien puestas apenas se mueve | placa = los 5 V, en mV.
int crudaA2() {
  analogRead(PIN_BATERIA); delay(3);
  unsigned int s = 0;
  for (byte i = 0; i < 16; i++) s += analogRead(PIN_BATERIA);
  return s >> 4;
}
void reportarMedidor() {
  dice(F("medidor: a2="), crudaA2());
  pinMode(PIN_BATERIA, INPUT_PULLUP);
  dice(F(" tirando="), crudaA2());
  pinMode(PIN_BATERIA, INPUT);
  int mv = 0;
#ifdef __AVR__
  ADMUX = _BV(REFS0) | 14; delay(5);                 // la referencia interna de 1,1 V, medida contra los 5 V
  for (byte i = 0; i < 2; i++) { ADCSRA |= _BV(ADSC); while (ADCSRA & _BV(ADSC)); }
  mv = 1125300UL / ADC;
#endif
  diceln(F(" placa="), mv);
}

void reportarBateria() {
  if (!HAY_MEDIDOR_BATERIA) {
    diceln(F("No tengo medidor de bateria todavia."));
    diceln(F("(Falta armarlo: ver el manual.)"));
    return;
  }
  int total = tensionPilas(), pct = porcentajePilas(total);
  dice(F("Bateria: ")); dosDecimales(total); dice(F(" V  (aprox. "), pct); diceln(F("%)"));
  if (total < 300) diceln(F("(Casi no hay tension: baterias prendidas?)"));
  else if (pct < 20) diceln(F("Bateria baja: hay que cargarla."));
  diceln(F("(Medila con Roli quieto.)"));
}

// Al arrancar: si las baterias estan bajas, avisa (texto y bocina) para cambiarlas y ponerlas a cargar.
// Con solo el USB (sin baterias) la tension marca ~0: eso no es "baja", no avisa.
void avisoBateriaBaja() {
  if (!HAY_MEDIDOR_BATERIA) return;
  int total = tensionPilas();
  if (total < 300 || porcentajePilas(total) >= 20) return;
  diceln(F("!! BATERIA BAJA: cambia las baterias y pone las otras a cargar."));
  diceln(F("   Cargador: NEGATIVO (-) en el cable NEGRO, POSITIVO (+) en el cable ROJO."));
  diceln(F("   Cuando las luces del cargador se apagan, la bateria esta cargada. (cargar-baterias.html)"));
  for (byte k = 0; k < 4; k++) { pitido(400); delay(150); }
}

#if NIVEL >= 2
// Prueba guiada: cada rueda sola, 1.2 s adelante y 1.2 s atras. Para el adulto que arma.
void probarRuedas() {
  diceln(F("PRUEBA: Roli en el aire o con espacio libre!"));
  for (byte i = 0; i < 2; i++) {
    bool izq = (i == 0);
    dice(F("rueda ")); dice(izq ? F("IZQUIERDA") : F("DERECHA")); diceln(F(" adelante..."));
    rueda(izq, 110); delay(1200); rueda(izq, 0); delay(500);
    diceln(F("  ...y atras"));
    rueda(izq, -110); delay(1200); rueda(izq, 0); delay(500);
  }
  diceln(F("Fin. Si una rueda giro al reves: INVERTIR_IZQ/DER = true."));
  diceln(F("Si no giro ninguna: cambia MAPA_PINES (1, 2 o 3)."));
}
#endif

// ---------- Ayuda ----------
void ayuda() {
  dice(F("--- NIVEL "), NIVEL); diceln(F(" ---"));
  diceln(F("hola | info | bateria | medidor"));
  diceln(F("di <texto> | led 1 | led 0"));
  diceln(F("parpadear <veces>"));
  diceln(F("bocina | bocina 300 | bocina tono 2700"));
#if NIVEL >= 2
  diceln(F("adelante atras izquierda"));
  diceln(F("derecha parar"));
  diceln(F("(atajos: d a i e r)"));
  diceln(F("probar (prueba ruedas)"));
#endif
#if NIVEL >= 3
  diceln(F("adelante 2 (segundos)"));
  diceln(F("velocidad 150"));
  diceln(F("velocidad izq 140"));
  diceln(F("zigzag 1 | zigzag 0"));
  diceln(F("calibrar ver | recto | guardar"));
  diceln(F("ruedas | ruedas cero | ruedas oir | ruedas probar"));
  diceln(F("calibrar ruedas 9.3 9.4"));
  diceln(F("avanzar 50 | retroceder 50 (cm)"));
  diceln(F("desvio izq | desvio der"));
  diceln(F("rumbo | rumbo 1 | rumbo 0"));
#endif
#if NIVEL >= 4
  diceln(F("programa ... fin"));
  diceln(F("listar | ejecutar 2"));
  diceln(F("esperar 1 | borrar"));
#endif
#if NIVEL >= 5
  diceln(F("distancia | distancia atras"));
  diceln(F("escanear | manejar 110 80"));
  diceln(F("mirar izq|der|frente"));
  diceln(F("proteccion 20 (0=apaga)"));
#endif
#if NIVEL >= 6
  diceln(F("cuando obstaculo <orden>"));
  diceln(F("explorar (explorar 60 = 60 s)"));
  diceln(F("girar der|izq <grados>"));
#endif
}

// ---------- Interprete de ordenes ----------
void ejecutar(char* l, bool enPrograma);

// ===========================================================
//  NIVEL 3: CALIBRAR SIN VOLVER A CARGAR EL PROGRAMA
// ===========================================================
// "calibrar ..." cambia los valores del cero mientras Roli esta encendido; "calibrar guardar" los deja en
// la memoria del robot (EEPROM) y los recupera al prender; "calibrar exportar" imprime la lista en
// texto plano para llevarla al chat y reajustar el programa por USB; "calibrar cero" vuelve a fabrica.
#if NIVEL >= 3
const byte CAL_MAGIA = 0x52, CAL_VER = 1, CAL_N = 11;     // en la memoria: magia, version, 11 valores de 2 bytes, suma

// Los 11 valores, en el orden en que se guardan. No cambiar el orden: es el de la memoria del robot.
int* const calDe[CAL_N] = {&velIzq, &velDer, &kickVel, &kickMs, &enderN, &enderFuerza, &enderMs, &enderPausaMs, &zigDelta, &zigPulso, &giroMs};
const int calFabrica[CAL_N] = {VEL_IZQ_INICIAL, VEL_DER_INICIAL, KICK_VEL, KICK_MS, ENDEREZAR_GOLPES, ENDEREZAR_FUERZA, ENDEREZAR_MS, ENDEREZAR_PAUSA_MS, ZIG_DELTA, ZIG_PULSO, GIRO_MS_POR_GRADO};
int  leer2(int dir)             { return EEPROM.read(dir) | (EEPROM.read(dir + 1) << 8); }
void guardar2(int dir, int v)   { EEPROM.update(dir, v & 0xFF); EEPROM.update(dir + 1, (v >> 8) & 0xFF); }
// Rangos validos: se usan al escribir una orden y al leer la memoria (si algo no cuadra, se ignora todo).
bool calValido(byte i, long v) {
  static const int lo[CAL_N] = {60, 60, 60,   0,  0, 60,  20,   0,  0,   0,  1};
  static const int hi[CAL_N] = {255, 255, 255, 500, 10, 255, 200, 300, 30, 100, 30};
  return v >= lo[i] && v <= hi[i];
}
byte calSuma() {
  byte x = 0xA5;
  for (byte a = 0; a < 2 + CAL_N * 2; a++) x ^= (byte)(EEPROM.read(a) + a);
  return x;
}
// Las medidas de las ruedas viajan en su propio bloque de la memoria (direcciones 30 a 35), aparte de la calibracion de arriba:
// `calibrar guardar` las guarda juntas, pero `calibrar cero` no las borra (son medidas del robot, no ajustes de manejo).
const byte RUE_MAGIA = 0x4D, RUE_DIR = 30;
byte rueSuma() { return (byte)(0x5A ^ EEPROM.read(RUE_DIR) ^ EEPROM.read(RUE_DIR + 1) ^ EEPROM.read(RUE_DIR + 2) ^ EEPROM.read(RUE_DIR + 3) ^ EEPROM.read(RUE_DIR + 4)); }
void rueGuardar() {
  EEPROM.update(RUE_DIR, RUE_MAGIA);
  guardar2(RUE_DIR + 1, mmIzq100);
  guardar2(RUE_DIR + 3, mmDer100);
  EEPROM.update(RUE_DIR + 5, rueSuma());
}
void rueCargar() {
  if (EEPROM.read(RUE_DIR) != RUE_MAGIA || EEPROM.read(RUE_DIR + 5) != rueSuma()) return;
  int a = leer2(RUE_DIR + 1), b = leer2(RUE_DIR + 3);
  if (a >= 100 && a <= 3000 && b >= 100 && b <= 3000) { mmIzq100 = a; mmDer100 = b; }
}
void calGuardar() {
  EEPROM.update(0, CAL_MAGIA); EEPROM.update(1, CAL_VER);
  for (byte i = 0; i < CAL_N; i++) guardar2(2 + i * 2, *calDe[i]);
  EEPROM.update(2 + CAL_N * 2, calSuma());
  rueGuardar();
}
// true si habia una calibracion guardada valida y la cargo.
bool calCargar() {
  if (EEPROM.read(0) != CAL_MAGIA || EEPROM.read(1) != CAL_VER || EEPROM.read(2 + CAL_N * 2) != calSuma()) return false;
  int v[CAL_N];
  for (byte i = 0; i < CAL_N; i++) {
    v[i] = leer2(2 + i * 2);
    if (!calValido(i, v[i])) return false;
  }
  for (byte i = 0; i < CAL_N; i++) *calDe[i] = v[i];
  return true;
}
void calCero() {
  for (byte i = 0; i < CAL_N; i++) *calDe[i] = calFabrica[i];
  EEPROM.update(0, 0xFF);                       // lo guardado ya no vale: al prender vuelve al cero
}

void calLinea(Texto nombre, int v) { dice(nombre); diceln(F(" "), v); }
void calVer() {
  diceln(F("Calibracion de Roli:"));
  dice(F("  velocidad izq "), velIzq); diceln(F(" der "), velDer);
  dice(F("  kick "), kickVel); dice(F(" por "), (int)kickMs); diceln(F(" ms"));
  dice(F("  enderezar "), (int)enderN); dice(F(" golpes de "), enderFuerza);
  dice(F(" ("), (int)enderMs); dice(F(" ms, pausa "), (int)enderPausaMs); diceln(F(" ms)"));
  dice(F("  zigzag "), zigDelta); diceln(F(" golpe "), zigPulso);
  dice(F("  giro "), giroMs); diceln(F(" ms por grado"));
  dice(F("  ruedas (mm por agujero) izq ")); dosDecimales(mmIzq100); dice(F(" der ")); dosDecimales(mmDer100); diceln(F(""));
}
// La lista para llevar al chat: los mismos nombres que tiene el programa (.ino) mas las ordenes equivalentes.
void calExportar() {
  diceln(F("=== CALIBRACION DE ROLI (llevala al chat) ==="));
  dice(F("programa: NIVEL "), NIVEL); dice(F(" MAPA "), MAPA_PINES); diceln(F(" calibrar-v1"));
  calLinea(F("VEL_IZQ_INICIAL"), velIzq);
  calLinea(F("VEL_DER_INICIAL"), velDer);
  calLinea(F("KICK_VEL"), kickVel);
  calLinea(F("KICK_MS"), kickMs);
  calLinea(F("ENDEREZAR_GOLPES"), enderN);
  calLinea(F("ENDEREZAR_FUERZA"), enderFuerza);
  calLinea(F("ENDEREZAR_MS"), enderMs);
  calLinea(F("ENDEREZAR_PAUSA_MS"), enderPausaMs);
  calLinea(F("ZIG_DELTA"), zigDelta);
  calLinea(F("ZIG_PULSO"), zigPulso);
  calLinea(F("GIRO_MS_POR_GRADO"), giroMs);
  calLinea(F("MM_AGUJERO_IZQ_X100"), mmIzq100);
  calLinea(F("MM_AGUJERO_DER_X100"), mmDer100);
  diceln(F("para volver a poner estos valores sin cargar el programa:"));
  dice(F("calibrar velocidad "), velIzq); diceln(F(" "), velDer);
  dice(F("calibrar kick "), kickVel); diceln(F(" "), (int)kickMs);
  dice(F("calibrar ender "), (int)enderN); dice(F(" "), enderFuerza); diceln(F(" "), (int)enderMs);
  dice(F("calibrar zigzag "), zigDelta); diceln(F(" "), zigPulso);
  diceln(F("calibrar giro "), giroMs);
  if (mmIzq100 > 0) { dice(F("calibrar ruedas ")); dosDecimales(mmIzq100); dice(F(" ")); dosDecimales(mmDer100); diceln(F("")); }
  diceln(F("calibrar guardar"));
  diceln(F("=== FIN ==="));
}
// Lee un numero entero dentro de un rango; si no sirve, lo dice y devuelve false.
bool calNum(const char* t, byte i, int &v) {
  if (!esNumero(t)) return false;
  long n = atol(t);
  if (!calValido(i, n)) {
    diceln(F("ese valor esta fuera de lo permitido (proba: calibrar ver)"));
    return false;
  }
  v = (int)n;
  return true;
}
void calibrar(char* a1, char* p) {
  char* a2 = tomar(&p);
  char* a3 = tomar(&p);
  int v, w, x;
  if (!a1 || es(a1, F("ver"))) { calVer(); }
  else if (es(a1, F("velocidad"))) {
    if (calNum(a2, 0, v) && calNum(a3, 1, w)) { velIzq = v; velDer = w; aplicarMotores(); calVer(); }
    else diceln(F("Usa: calibrar velocidad 90 84   (izq der)"));
  }
  else if (es(a1, F("kick"))) {
    if (calNum(a2, 2, v)) { kickVel = v; if (esNumero(a3) && calNum(a3, 3, w)) kickMs = w; calVer(); }
    else diceln(F("Usa: calibrar kick 160   o   calibrar kick 160 150  (fuerza, ms)"));
  }
  else if (es(a1, F("ender"))) {
    char* a4 = tomar(&p);
    if (calNum(a2, 4, v)) {
      enderN = v;
      if (esNumero(a3) && calNum(a3, 5, w)) enderFuerza = w;
      if (esNumero(a4) && calNum(a4, 6, x)) enderMs = x;
      calVer();
    } else diceln(F("Usa: calibrar ender 4   o   calibrar ender 4 160 60  (golpes, fuerza, ms; 0 = sin golpes)"));
  }
  else if (es(a1, F("zigzag"))) {
    if (calNum(a2, 8, v)) { zigDelta = v; if (esNumero(a3) && calNum(a3, 9, w)) zigPulso = w; calVer(); }
    else diceln(F("Usa: calibrar zigzag 12   o   calibrar zigzag 12 45  (diferencia, golpe)"));
  }
  else if (es(a1, F("giro"))) {
#if NIVEL >= 6
    if (es(a2, F("mas")) && giroMs < 30) giroMs++;
    else if (es(a2, F("menos")) && giroMs > 1) giroMs--;
    else if (calNum(a2, 10, v)) giroMs = v;
    else { diceln(F("Usa: calibrar giro mas | menos | 8   (probalo con: girar der 90)")); return; }
    dice(F("giro "), giroMs); diceln(F(" ms por grado. Probalo: girar der 90"));
#else
    diceln(F("El giro se calibra desde el nivel 6."));
#endif
  }
  else if (es(a1, F("recto"))) {            // prueba guiada: avanza 2 segundos y te pide que le cuentes
    char t[] = "adelante 2";
    ejecutar(t, false);
    diceln(F("Fue derecho? Si se fue a la izquierda: desvio izq"));
    diceln(F("Si se fue a la derecha: desvio der. Si fue derecho: calibrar guardar"));
  }
  else if (es(a1, F("ruedas"))) {           // mm que avanza cada rueda por agujero del disco (izq der); 0 0 = sin medir
    if (!esNumero(a2) || !esNumero(a3)) { diceln(F("uso: calibrar ruedas 9.3 9.4  (mm por agujero, izq der; con la regla: ver calibrar-distancia.html)")); }
    else {
      long a = (milesimas(a2) + 5) / 10, b = (milesimas(a3) + 5) / 10;
      if (a == 0 && b == 0) { mmIzq100 = 0; mmDer100 = 0; calVer(); }
      else if (a < 100 || a > 3000 || b < 100 || b > 3000) diceln(F("ese valor esta fuera de lo permitido (1 a 30 mm)"));
      else { mmIzq100 = (int)a; mmDer100 = (int)b; calVer(); }
    }
  }
  else if (es(a1, F("guardar"))) { calGuardar(); diceln(F("calibracion guardada en el robot")); calVer(); }
  else if (es(a1, F("cero"))) { calCero(); aplicarMotores(); diceln(F("vuelvo al cero de fabrica")); calVer(); }
  else if (es(a1, F("exportar"))) { calExportar(); }
  else diceln(F("Usa: calibrar ver | recto | velocidad | kick | ender | zigzag | giro | guardar | exportar | cero"));
}
// "desvio izq": Roli se fue hacia la izquierda, asi que su rueda izquierda rinde menos: le sube un poco la fuerza.
void desvio(char* a1, char* p) {
  char* a2 = tomar(&p);
  int n = esNumero(a2) ? entero(a2, 1, 20) : 2;
  bool izq = a1 && a1[0] == 'i', der = a1 && a1[0] == 'd';
  if (!izq && !der) { diceln(F("Usa: desvio izq  o  desvio der   (hacia donde se fue; opcional: cuanto, 1 a 20)")); return; }
  int &vel = izq ? velIzq : velDer;
  vel = constrain(vel + n, 60, 255);
  aplicarMotores();
  dice(F("velocidad izq="), velIzq); diceln(F(" der="), velDer);
  diceln(F("Probalo de nuevo (calibrar recto). Si va derecho: calibrar guardar"));
}
#endif

#if NIVEL >= 6
// ---------- EXPLORAR ----------
// Avanza sin parar mientras el sensor barre de un lado a otro. Si algo queda cerca
// frena, mira alrededor (7 direcciones) y se va hacia donde ve MAS LEJOS.
// Tambien mide hacia atras (sensor trasero): si ahi hay mas lugar, da media vuelta.
const int BARRIDO_ABRE = 30;       // el sensor barre +-30 grados mientras avanza
const int BARRIDO_PASO = 15;
const int MARGEN_TRAS_FRENO = 10;  // cm extra que exige para reanudar despues de frenar
enum { EX_AVANZA, EX_ESPERA };
byte exFase = EX_AVANZA;
int exAng = 0;                     // hacia donde mira el sensor ahora (+ = izquierda)
int exDir = 1;
bool exListo = false;              // el servo ya tuvo tiempo de llegar
unsigned long exT = 0;
unsigned long exLimite = 0;        // 0 = sin limite
const int IZQ_SIGNO = (SERVO_IZQ >= SERVO_FRENTE) ? 1 : -1;

void girarGrados(bool izq, int grados) {
  mover(izq ? 'L' : 'R', (unsigned long)grados * giroMs);   // giroMs: calibralo con  calibrar giro
}

// Mira de izquierda a derecha (y hacia atras si hay sensor trasero) y anota cuanto ve
// en cada direccion. Las direcciones van en grados: + = izquierda, - = derecha, 180 = atras.
int exOff[9]; long exD[9]; byte exN = 0;

void mirarTodo() {
  int span = abs(SERVO_IZQ - SERVO_FRENTE);
  int paso = span / 3; if (paso < 5) paso = 5;
  exN = 0;
  for (int off = span; off >= -span; off -= paso) {
    servoRapido(SERVO_FRENTE + IZQ_SIGNO * off);
    long d1 = distanciaCm(), d2 = distanciaCm();
    long d = (d1 == 0) ? d2 : (d2 == 0 ? d1 : (d1 < d2 ? d1 : d2));
    if (d == 0) d = 400;                    // sin eco = camino libre
    dice(off > 0 ? F("izq ") : (off < 0 ? F("der ") : F("frente "))); dice(abs(off));
    diceln(F(": "), d);
    if (exN < 8) { exOff[exN] = off; exD[exN] = d; exN++; }
  }
  servoRapido(SERVO_FRENTE);
  if (HAY_SENSOR_TRASERO) {
    long d1 = distanciaAtrasCm(), d2 = distanciaAtrasCm();
    long d = (d1 == 0) ? d2 : (d2 == 0 ? d1 : (d1 < d2 ? d1 : d2));
    if (d == 0) d = 400;
    diceln(F("atras: "), d);
    exOff[exN] = 180; exD[exN] = d; exN++;
  }
}

// La direccion con mas lugar entre las que ven al menos 'minimo' cm. Si empatan, la mas
// derecha (y atras solo si es estrictamente mejor). Devuelve 999 si ninguna alcanza.
int elegirDireccion(long minimo, long &dElegida) {
  int mejorOff = 999; dElegida = -1;
  for (byte i = 0; i < exN; i++) {
    if (exD[i] < minimo) continue;
    if (exD[i] > dElegida || (exD[i] == dElegida && abs(exOff[i]) < abs(mejorOff))) {
      dElegida = exD[i]; mejorOff = exOff[i];
    }
  }
  return mejorOff;
}

void explorarFin(const __FlashStringHelper* motivo);

void explorarDecidir() {
  long uEx = (umbral > 0) ? umbral : 20;
  if (reaccion[0]) {                        // regla propia: cuando obstaculo <orden>
    char tmp[PASO_LEN];
    strcpy(tmp, reaccion);
    ejecutar(tmp, true);
    exFase = EX_ESPERA;
    return;
  }
  diceln(F("obstaculo! miro alrededor..."));
  mirarTodo();
  // Tras frenar exige MAS espacio que el normal (MARGEN_TRAS_FRENO) para volver a andar;
  // si ninguna direccion lo da, se conforma con el minimo.
  long dEl;
  int off = elegirDireccion(uEx + MARGEN_TRAS_FRENO, dEl);
  if (off == 999) {
    off = elegirDireccion(uEx, dEl);
    if (off != 999) diceln(F("poco espacio, pero paso"));
  }
  if (off == 999) {                         // todo bloqueado
    if (HAY_SENSOR_TRASERO) { explorarFin(F("atrapado: todo esta cerca, me detengo")); return; }
    diceln(F("sin salida: media vuelta"));
    girarGrados(false, 180);
    exFase = EX_ESPERA;
    return;
  }
  if (off == 180) {
    dice(F("mejor camino: ATRAS, media vuelta (veo "), dEl); diceln(F(" cm)"));
    girarGrados(false, 180);
  } else if (abs(off) < 10) {
    dice(F("sigo derecho (veo "), dEl); diceln(F(" cm)"));
  } else {
    dice(F("giro ")); dice(off > 0 ? F("izq ") : F("der ")); dice(abs(off));
    dice(F(" grados (veo "), dEl); diceln(F(" cm)"));
    girarGrados(off > 0, abs(off));
  }
  exFase = EX_ESPERA;
}

void explorarFin(const __FlashStringHelper* motivo) {
  explorando = false;
  detener();
  servoRapido(SERVO_FRENTE);
  diceln(motivo);
}

void tickExplorar() {
  if (!explorando) return;
  unsigned long ahora = millis();
  if (exLimite && ahora - exploraInicio > exLimite) { explorarFin(F("fin de explorar (tiempo)")); return; }

  if (exFase == EX_ESPERA) {                // esperando que termine el giro
    if (mov != 'S') return;
    exFase = EX_AVANZA; exAng = 0; exDir = 1; exListo = false;
  }

  // EX_AVANZA: sigue derecho y barre
  if (mov != 'F') mover('F', 0);
  if (ahora - exT < 40) return;
  exT = ahora;
  servoPulso(SERVO_FRENTE + IZQ_SIGNO * exAng);
  if (!exListo) { exListo = true; return; } // este turno solo mueve; el siguiente mide
  exListo = false;
  long uEx = (umbral > 0) ? umbral : 20;
  long lim = (abs(exAng) <= BARRIDO_PASO) ? uEx : (uEx * 7 / 10);   // a los costados, mas tolerante
  long d = distanciaCm();
  exAng += exDir * BARRIDO_PASO;
  if (exAng >= BARRIDO_ABRE)       { exAng = BARRIDO_ABRE;  exDir = -1; }
  else if (exAng <= -BARRIDO_ABRE) { exAng = -BARRIDO_ABRE; exDir = 1; }
  if (d > 0 && d < lim) { detener(); explorarDecidir(); }
}
#endif

#if NIVEL >= 4
void tickPrograma() {
  if (!progEjecutando || mov != 'S') return;
  if ((long)(millis() - progEsperaHasta) < 0) return;
  if (progIdx >= progN) {
    if (--progVeces > 0) {
      progIdx = 0;
    } else {
      progEjecutando = false;
      diceln(F("programa terminado"));
      return;
    }
  }
  char tmp[PASO_LEN];
  strcpy(tmp, prog[progIdx]);
  progIdx++;
  dice(F("-> ")); diceln(tmp);
  ejecutar(tmp, true);
}
#endif

void ejecutar(char* l, bool enPrograma) {

  // "di ..." repite lo que sigue
  if (strncmp(l, "di ", 3) == 0) { diceln(l + 3); return; }

  char* p = l;
  const char* pal = tomar(&p);
  if (!pal) return;

#if NIVEL >= 2
  if (pal[1] == 0) {               // atajos de una letra
    switch (pal[0]) {
      case 'd': pal = "adelante";  break;
      case 'a': pal = "atras";     break;
      case 'i': pal = "izquierda"; break;
      case 'e': pal = "derecha";   break;
      case 'r': pal = "parar";     break;
    }
  }
#endif

  char* a1 = tomar(&p);

  if (es(pal, F("hola"))) {
    diceln(F("Hola! Soy Roli, el robot de Yacko y Kala."));
    diceln(F("Escribe ayuda para ver mis palabras."));
  }
  else if (es(pal, F("bocina"))) {          // bocina | bocina 300: un pitido (20 a 1000 ms)
    char* a2 = tomar(&p);                     // bocina 600 2700: la prueba en esa nota (0 = seguido) | bocina tono 2700: la guarda
    bool guarda = es(a1, F("tono"));
    byte antes = tono;
    if (esNumero(a2)) { int hz = atoi(a2); tono = hz ? constrain(hz, 1000, 5000) / 50 : 0; }
    pitido(esNumero(a1) ? entero(a1, 20, 1000) : guarda ? 600 : 200);
    if (guarda) { EEPROM.update(TONO_DIR, tono); EEPROM.update(TONO_DIR + 1, tono ^ 0x5A); diceln(F("bocina en "), (int)tono * 50); }
    else { tono = antes; ok(pal); }
  }
  else if (es(pal, F("bateria"))) {
    reportarBateria();
  }
  else if (es(pal, F("medidor"))) reportarMedidor();
  else if (es(pal, F("info"))) {
    dice(F("Roli | NIVEL "), NIVEL);
    diceln(F(" | MAPA "), MAPA_PINES);
    if (HAY_ENCODERS) {               // 18-nov: girar una rueda con la mano y mirar cuanto cuenta
      unsigned long ti, td; contados(ti, td);
      dice(F("Ruedas (agujeros contados): izq "), (long)ti);
      diceln(F(" | der "), (long)td);
    }
    if (HAY_MEDIDOR_BATERIA) reportarBateria();
    pitido(80);
  }
#if NIVEL >= 2
  else if (es(pal, F("probar"))) {
    if (!enPrograma) { detener(); probarRuedas(); }
  }
#endif
  else if (es(pal, F("ayuda"))) {
    ayuda();
  }
  else if (es(pal, F("led"))) {
    if (a1 && a1[0] == '1')      { digitalWrite(LED, HIGH); ok("led encendido"); }
    else if (a1 && a1[0] == '0') { digitalWrite(LED, LOW);  ok("led apagado"); }
    else diceln(F("Usa: led 1  o  led 0"));
  }
  else if (es(pal, F("parpadear"))) {
    int n = esNumero(a1) ? atoi(a1) : 3;
    n = constrain(n, 1, 20);
    for (int i = 0; i < n; i++) {
      digitalWrite(LED, HIGH); delay(200);
      digitalWrite(LED, LOW);  delay(200);
    }
    ok(pal);
  }
#if NIVEL >= 2
  else if (movimientoDe(pal) != 0) {
    char m = movimientoDe(pal);
    unsigned long ms = 0;
#if NIVEL >= 3
    if (esNumero(a1)) ms = constrain(milesimas(a1), 100, 20000);
    else if (enPrograma) ms = 1000;      // en un programa, sin numero = 1 segundo
#endif
    if (!enPrograma) { progEjecutando = false; explorando = false; }
#if NIVEL >= 5
    if (m == 'F' && hayPared()) return;      // no arranca si ya hay algo cerca
#endif
    mover(m, ms);
    if (!enPrograma) ok(pal);
  }
  else if (es(pal, F("parar"))) {
#if NIVEL >= 6
    bool estabaExplorando = explorando;
#endif
    if (!enPrograma) { progEjecutando = false; explorando = false; }
    detener();
#if NIVEL >= 6
    if (estabaExplorando && !enPrograma) servoRapido(SERVO_FRENTE);
#endif
    if (!enPrograma) ok(pal);
  }
#endif
#if NIVEL >= 3
  else if (es(pal, F("ruedas"))) {      // agujeros contados por cada rueda (para medir con la regla) y la medida guardada
    if (es(a1, F("cero"))) { noInterrupts(); ticsIzq = 0; ticsDer = 0; ticI0 = 0; ticD0 = 0; ruidoI = 0; ruidoD = 0; interrupts(); vueltasI = 0; vueltasD = 0; diceln(F("contadores en cero")); }
    else if (es(a1, F("probar"))) {
      if (enPrograma) { diceln(F("ruedas probar va fuera de un programa")); return; }
      progEjecutando = false; explorando = false; detener();
      if (!probandoRuedas) rumboAntes = rumboOn;
      rumboOn = false; trim = 0;
      diceln(F("Pruebo las ruedas andando 2 segundos"));
      mover('F', 2000);
      noInterrupts(); ticI0 = ticsIzq; ticD0 = ticsDer; ruidoI = 0; ruidoD = 0; interrupts();
      probandoRuedas = true;
    }
    else if (es(a1, F("oir"))) {
      oirRuedas = !oirRuedas; vueltasI = ticsIzq / 22; vueltasD = ticsDer / 22;
      diceln(oirRuedas ? F("la bocina suena en cada vuelta: corto = izquierda, largo = derecha (ruedas oir otra vez para apagarla)") : F("bocina de las ruedas apagada"));
    }
    else {
      unsigned long ti, td; contados(ti, td);
      dice(F("agujeros: izq "), (long)ti); dice(F(" der "), (long)td);
      dice(F(" | mm por agujero: izq ")); dosDecimales(mmIzq100); dice(F(" der ")); dosDecimales(mmDer100); diceln(F(""));
    }
  }
  else if (es(pal, F("avanzar")) || es(pal, F("retroceder"))) {   // "avanzar 30": hasta que las ruedas cuenten 30 cm
    long cm = esNumero(a1) ? atol(a1) : 0;
    char m = pal[0] == 'a' ? 'F' : 'B';
    if (cm < 1 || cm > 300) { diceln(F("uso: avanzar 30  (cm, de 1 a 300)")); return; }
    if (mmIzq100 <= 0 || mmDer100 <= 0) { diceln(F("faltan medir las ruedas: calibrar ruedas 9.3 9.4 (calibrar-distancia.html)")); return; }
    if (!enPrograma) { progEjecutando = false; explorando = false; }
#if NIVEL >= 5
    if (m == 'F' && hayPared()) return;      // no arranca si ya hay algo cerca
#endif
    mover(m, 20000);                         // tope de 20 s por si una rueda no cuenta
    contados(ticI0, ticD0);
    metaMm = (unsigned long)cm * 10UL;    // despues de mover(): mover() puede pasar por detener()
    if (!enPrograma) ok(pal);
  }
  else if (es(pal, F("rumbo"))) {        // ir recto compensando con los encoders
    if (a1 && a1[0] == '0')      { rumboOn = false; trim = 0; aplicarMotores(); diceln(F("rumbo apagado")); }
    else if (a1 && a1[0] == '1') { rumboOn = true; diceln(F("rumbo encendido")); }
    else {
      dice(rumboOn ? F("rumbo encendido") : F("rumbo apagado"));
      dice(F(" | correccion "), trim); dice(F(" (+ = ayuda a la izquierda, - = ayuda a la derecha) | diferencia izq-der "));
      dice(rumboErr / 100); diceln(medidas() ? F(" mm") : F(" agujeros"));
      if (rumboDuda) diceln(F("OJO: las ruedas cuentan muy distinto, no corrijo. Proba: ruedas probar"));
    }
  }
  else if (es(pal, F("zigzag"))) {
    if (a1 && a1[0] == '0')      zigzagOn = false;
    else if (a1 && a1[0] == '1') zigzagOn = true;
    else { diceln(F("Usa: zigzag 1  o  zigzag 0")); return; }
    pulsoHasta = 0; aplicarMotores();
    diceln(zigzagOn ? F("zigzag encendido") : F("zigzag apagado"));
  }
  else if (es(pal, F("velocidad"))) {
    char* a2 = tomar(&p);
    if (es(a1, F("izq")) && esNumero(a2))      velIzq = entero(a2, 60, 255);
    else if (es(a1, F("der")) && esNumero(a2)) velDer = entero(a2, 60, 255);
    else if (esNumero(a1)) { velIzq = velDer = entero(a1, 60, 255); }
    else { diceln(F("Usa: velocidad 150")); return; }
    aplicarMotores();
    dice(F("velocidad izq="), velIzq);
    dice(F(" der="));         diceln(velDer);
  }
  else if (es(pal, F("calibrar"))) {
    if (!enPrograma) { progEjecutando = false; explorando = false; detener(); calibrar(a1, p); }
  }
  else if (es(pal, F("desvio"))) {
    if (!enPrograma) desvio(a1, p);
  }
#endif
#if NIVEL >= 4
  else if (es(pal, F("esperar"))) {
    if (enPrograma) progEsperaHasta = millis() + (esNumero(a1) ? constrain(milesimas(a1), 100, 20000) : 1000);
    else diceln(F("esperar va dentro de un programa"));
  }
  else if (es(pal, F("programa")) || es(pal, F("nuevo"))) {
    if (enPrograma) return;
    progEjecutando = false; explorando = false; detener();
    progN = 0; modoGrabar = true;
    diceln(F("Grabando. Escribe los pasos."));
    diceln(F("Cuando termines escribe: fin"));
  }
  else if (es(pal, F("listar"))) {
    if (progN == 0) diceln(F("(programa vacio)"));
    for (byte i = 0; i < progN; i++) {
      dice(i + 1); dice(F(": ")); diceln(prog[i]);
    }
  }
  else if (es(pal, F("borrar"))) {
    progN = 0; progEjecutando = false;
    ok("programa borrado");
  }
  else if (es(pal, F("ejecutar"))) {
    if (enPrograma) return;
    if (progN == 0) { diceln(F("No hay programa. Escribe: programa")); return; }
    byte veces = esNumero(a1) ? entero(a1, 1, 9) : 1;
    explorando = false; detener();
    progIdx = 0; progVeces = veces; progEsperaHasta = 0; progEjecutando = true;
    dice(F("ejecutando "), veces); diceln(F(" vez/veces"));
  }
#endif
#if NIVEL >= 5
  else if (es(pal, F("distancia"))) {
    bool atras = es(a1, F("atras"));
    if (atras && !HAY_SENSOR_TRASERO) { diceln(F("no hay sensor trasero (HAY_SENSOR_TRASERO)")); }
    else {
      long d = atras ? distanciaAtrasCm() : distanciaCm();
      if (d == 0) diceln(F("no veo nada (muy lejos)"));
      else { dice(atras ? F("atras: ") : F("distancia: ")); dice(d); diceln(F(" cm")); }
    }
  }
  // "manejar 110 80": el joystick de mando.html (25-dic-2026). La fuerza de cada rueda (negativa = para atras), por 0,7 s: el telefono la repite,
  // y si se corta la conexion Roli frena solo. Contesta corto, "m 43" (cm hacia donde va, 0 = nada cerca) o "m 12 !" si freno por eso.
  else if (es(pal, F("manejar"))) {
    if (enPrograma) return;
    char* a2 = tomar(&p);
    int a = a1 ? entero(a1, -255, 255) : 0, b = a2 ? entero(a2, -255, 255) : 0;
    int suma = a + b;
    b = (long)b * velDer / velIzq; b = constrain(b, -255, 255);        // la rueda derecha rinde distinto: la misma compensacion de siempre
    progEjecutando = false; explorando = false;
    long d = (suma < 0 && HAY_SENSOR_TRASERO) ? distanciaAtrasCm() : distanciaCm();
    ultMedida = millis();
    bool cerca = suma && umbral > 0 && d > 0 && d < umbral && (suma > 0 || HAY_SENSOR_TRASERO);
    if (cerca || (!a && !b)) detener();
    else {
      if (mov == 'M' && ((long)a * manIzq < 0 || (long)b * manDer < 0)) { detener(); delay(80); }   // da vuelta una rueda: pausa corta, como al cambiar de sentido
      manIzq = a; manDer = b; manVa = suma;
      if (mov != 'M') mover('M', 700);
      else { movFin = millis() + 700; aplicarMotores(); }
    }
    dice(F("m "), d); diceln(cerca ? F(" !") : F(""));
  }
  else if (es(pal, F("proteccion"))) {
    if (esNumero(a1)) umbral = entero(a1, 0, 100);
    if (umbral == 0) diceln(F("proteccion apagada"));
    else { dice(F("freno a "), umbral); diceln(F(" cm")); }
  }
  else if (es(pal, F("mirar"))) {
    int ang = SERVO_FRENTE;
    if (es(a1, F("izq"))) ang = SERVO_IZQ;
    else if (es(a1, F("der"))) ang = SERVO_DER;
    else if (esNumero(a1)) ang = atoi(a1);
    servoIr(ang);
    ok(pal);
  }
  else if (es(pal, F("escanear"))) {
    servoIr(SERVO_IZQ);   long dl = distanciaCm();
    servoIr(SERVO_FRENTE); long df = distanciaCm();
    servoIr(SERVO_DER);   long dr = distanciaCm();
    servoIr(SERVO_FRENTE);
    dice(F("izq="), dl);
    dice(F(" frente="), df);
    diceln(F(" der="), dr);
  }
#endif
#if NIVEL >= 6
  else if (es(pal, F("cuando"))) {
    if (es(a1, F("obstaculo"))) {
      while (*p == ' ') p++;
      if (!*p || es(p, F("nada"))) {
        reaccion[0] = 0;
        diceln(F("sin regla: decido mirando"));
      } else {
        strncpy(reaccion, p, PASO_LEN - 1);
        reaccion[PASO_LEN - 1] = 0;
        dice(F("regla: obstaculo -> ")); diceln(reaccion);
      }
    } else {
      diceln(F("Usa: cuando obstaculo izquierda 1"));
    }
  }
  else if (es(pal, F("explorar"))) {
    if (umbral == 0) umbral = 20;
    progEjecutando = false;
    exLimite = esNumero(a1) ? (unsigned long)entero(a1, 1, 3600) * 1000UL : EXPLORAR_MAX_MS;
    exFase = EX_AVANZA; exAng = 0; exDir = 1; exListo = false;
    servoRapido(SERVO_FRENTE);
    explorando = true;
    exploraInicio = millis();
    diceln(F("Explorando sin parar! (parar me detiene)"));
  }
  else if (es(pal, F("girar"))) {         // para calibrar: girar der 90
    char* a2 = tomar(&p);
    if (a1 && esNumero(a2) && (es(a1, F("izq")) || es(a1, F("der")))) {
      if (!enPrograma) { progEjecutando = false; explorando = false; }
      girarGrados(es(a1, F("izq")), entero(a2, 1, 360));
      if (!enPrograma) ok(pal);
    } else diceln(F("Usa: girar der 90  o  girar izq 90"));
  }
#endif
  else {
    dice(F("No se esa palabra (todavia): "));
    diceln(pal);
  }
}

// ---------- Lectura de lineas (USB y Bluetooth) ----------
void procesarLinea(char* l) {
  for (char* q = l; *q; q++) {
    if (*q == ',') *q = '.';
    *q = tolower((unsigned char)*q);
  }
  while (*l == ' ') l++;
  size_t largo = strlen(l);
  while (largo && l[largo - 1] == ' ') l[--largo] = 0;
  if (!*l) return;
#if NIVEL >= 4
  if (modoGrabar) { grabarPaso(l); return; }
#endif
  ejecutar(l, false);
}

void leerCanal(Stream &s, Linea &l) {
  while (s.available()) {
    char c = s.read();
    l.t = millis();
    if (c == '\n' || c == '\r') {
      if (l.n) { l.b[l.n] = 0; l.n = 0; canalActual = &s; procesarLinea(l.b); }
    } else if (l.n < LINEA_MAX - 1) {
      l.b[l.n++] = c;
    }
  }
  // Sin salto de linea (por ejemplo una app con botones): procesa tras 250 ms
  if (l.n && millis() - l.t > 250) {
    l.b[l.n] = 0; l.n = 0; canalActual = &s; procesarLinea(l.b);
  }
}

// ---------- Programa principal ----------
void setup() {
  Serial.begin(9600);
  miBT.begin(9600);
  pinMode(LED, OUTPUT);
  if (HAY_ZUMBADOR) { pinMode(ZUMBADOR, OUTPUT); digitalWrite(ZUMBADOR, HIGH); }
  if ((EEPROM.read(TONO_DIR) ^ EEPROM.read(TONO_DIR + 1)) == 0x5A && EEPROM.read(TONO_DIR) <= 100) tono = EEPROM.read(TONO_DIR);
  if (HAY_ENCODERS) {
    pinMode(ENC_IZQ, INPUT); pinMode(ENC_DER, INPUT);
    attachInterrupt(digitalPinToInterrupt(ENC_IZQ), ticIzq, RISING);
    attachInterrupt(digitalPinToInterrupt(ENC_DER), ticDer, RISING);
  }
#if NIVEL >= 2
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
#if MAPA_PINES != 1
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
#endif
  detener();
#endif
#if NIVEL >= 3
  bool hayCal = calCargar();               // lo guardado con "calibrar guardar"
  rueCargar();                             // y las medidas de las ruedas
#endif
#if NIVEL >= 5
  pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT);
  if (HAY_SENSOR_TRASERO) { pinMode(TRIG2, OUTPUT); pinMode(ECHO2, INPUT); }
  if (HAY_MEDIDOR_BATERIA) pinMode(PIN_BATERIA, INPUT);
  pinMode(SERVO_PIN, OUTPUT);
  servoIr(SERVO_FRENTE);
#endif
  dice(F("Roli listo. NIVEL "));
  dice(NIVEL);
  dice(F(" MAPA "));
  diceln(MAPA_PINES);
#if NIVEL >= 3
  diceln(hayCal ? F("Calibracion guardada: cargada") : F("Calibracion: el cero de fabrica"));
#endif
  diceln(F("Escribe: hola"));
  pitido(120); delay(80); pitido(120);     // Roli se despierta: dos pitidos
  avisoBateriaBaja();                     // y si las baterias estan bajas, lo dice
}

void loop() {
  leerCanal(Serial, lUSB);
  leerCanal(miBT, lBT);
#if NIVEL >= 2
  tickMovimiento();
#endif
#if NIVEL >= 3
  tickRuedas();
#endif
#if NIVEL >= 4
  tickPrograma();
#endif
#if NIVEL >= 5
  tickProteccion();
#endif
#if NIVEL >= 6
  tickExplorar();
#endif
}