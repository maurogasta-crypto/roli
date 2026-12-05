/*
  ROLI - prueba de componentes UNO A UNO (diagnostico)
  Pines iguales a docs/CABLEADO.md. Serial 9600, "Nueva linea".
  Escribir una letra en el Monitor Serie:

   h  ayuda            l  led 13 (placa)
   z  zumbador         b  bateria (A2)
   f  sensor ADELANTE  t  sensor ATRAS      (10 lecturas)
   e  encoders: 10 s, gira las ruedas a mano y mira los conteos
   s  servo (cuello): frente - izq - der - frente
   i  motor IZQUIERDO 1 s adelante   d  motor DERECHO 1 s adelante
   x  Bluetooth: 15 s escuchando (manda texto desde el celular)

  MOTORES: con las ruedas EN EL AIRE y bateria puesta.
  Para SUBIR este programa: bateria SACADA y solo USB.
*/
#include <SoftwareSerial.h>

SoftwareSerial bt(11, 12);               // 11 = RX (recibe), 12 = TX
const byte IN1 = 5, IN2 = 6, IN3 = 9, IN4 = 10;
const byte SERVO_PIN = 7, BUZ = 8, LED = 13;
const byte ENC_I = 2, ENC_D = 3;
const byte TRIG_F = A0, ECHO_F = A1, TRIG_B = A3, ECHO_B = A4, BAT = A2;

volatile unsigned int cI = 0, cD = 0;
void isrI() { cI++; }
void isrD() { cD++; }

void ayuda() {
  Serial.println(F("h ayuda | l led | z zumbador | b bateria | f sensor adelante | t sensor atras"));
  Serial.println(F("e encoders | s servo | i motor izq | d motor der | x bluetooth"));
}

void setup() {
  Serial.begin(9600);
  bt.begin(9600);
  pinMode(LED, OUTPUT);
  pinMode(BUZ, OUTPUT);  digitalWrite(BUZ, HIGH);      // HIGH = callado
  pinMode(TRIG_F, OUTPUT); pinMode(ECHO_F, INPUT);
  pinMode(TRIG_B, OUTPUT); pinMode(ECHO_B, INPUT);
  pinMode(SERVO_PIN, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  pinMode(ENC_I, INPUT); pinMode(ENC_D, INPUT);
  attachInterrupt(digitalPinToInterrupt(ENC_I), isrI, CHANGE);
  attachInterrupt(digitalPinToInterrupt(ENC_D), isrD, CHANGE);
  Serial.println(F("ROLI test listo."));
  ayuda();
}

void pitar() {
  for (int k = 0; k < 2; k++) {
    for (int n = 0; n < 300; n++) {
      digitalWrite(BUZ, LOW);  delayMicroseconds(250);
      digitalWrite(BUZ, HIGH); delayMicroseconds(250);
    }
    delay(150);
  }
  digitalWrite(BUZ, HIGH);
}

void distancia(byte trig, byte echo, const __FlashStringHelper* nombre) {
  Serial.println(nombre);
  for (int k = 0; k < 10; k++) {
    digitalWrite(trig, LOW);  delayMicroseconds(3);
    digitalWrite(trig, HIGH); delayMicroseconds(10);
    digitalWrite(trig, LOW);
    long dur = pulseIn(echo, HIGH, 25000UL);
    if (dur == 0) Serial.println(F("  sin eco (0)"));
    else { Serial.print(F("  ")); Serial.print(dur / 58); Serial.println(F(" cm")); }
    delay(200);
  }
}

void servoA(int us) {                     // ~0,6 s de pulsos en el pin 7
  for (int k = 0; k < 30; k++) {
    digitalWrite(SERVO_PIN, HIGH); delayMicroseconds(us);
    digitalWrite(SERVO_PIN, LOW);  delay(20);
  }
}

void motor(byte a, byte b, const __FlashStringHelper* nombre) {
  Serial.print(nombre); Serial.println(F(" adelante 1 s"));
  analogWrite(a, 150); digitalWrite(b, LOW);
  delay(1000);
  digitalWrite(a, LOW); digitalWrite(b, LOW);
  Serial.println(F("  (si giro al reves o no giro, anotalo)"));
}

void loop() {
  if (!Serial.available()) return;
  char c = Serial.read();
  switch (c) {
    case 'h': ayuda(); break;
    case 'l':
      for (int k = 0; k < 6; k++) { digitalWrite(LED, !digitalRead(LED)); delay(200); }
      Serial.println(F("LED ok")); break;
    case 'z': Serial.println(F("Dos pitidos...")); pitar(); break;
    case 'b': {
      int v = analogRead(BAT);
      float vA2 = v * 5.0 / 1023.0;
      Serial.print(F("A2 = ")); Serial.print(vA2, 2);
      Serial.print(F(" V  ->  bateria ~ ")); Serial.print(vA2 * 2.0, 2);
      Serial.println(F(" V (con USB solo, sin pilas: ~0)"));
      break; }
    case 'f': distancia(TRIG_F, ECHO_F, F("Sensor ADELANTE (A0/A1)")); break;
    case 't': distancia(TRIG_B, ECHO_B, F("Sensor ATRAS (A3/A4)")); break;
    case 'e': {
      cI = 0; cD = 0;
      Serial.println(F("10 s: gira cada rueda a mano (22 ranuras = ~44 cambios por vuelta)"));
      for (int k = 0; k < 20; k++) {
        Serial.print(F("izq=")); Serial.print(cI);
        Serial.print(F("  der=")); Serial.println(cD);
        delay(500);
      }
      break; }
    case 's':
      Serial.println(F("Servo: frente, izq, der, frente"));
      servoA(1500); delay(300); servoA(2000); delay(300);
      servoA(1000); delay(300); servoA(1500);
      Serial.println(F("listo")); break;
    case 'i': motor(IN1, IN2, F("Motor IZQUIERDO")); break;
    case 'd': motor(IN3, IN4, F("Motor DERECHO")); break;
    case 'x': {
      Serial.println(F("Bluetooth: escribe desde el celular (15 s)..."));
      unsigned long t0 = millis();
      bool algo = false;
      while (millis() - t0 < 15000UL) {
        while (bt.available()) { Serial.write(bt.read()); algo = true; }
      }
      Serial.println(algo ? F("\nBT recibio datos: RX ok") : F("\nNo llego nada por BT"));
      bt.println(F("ROLI test"));
      break; }
    default: break;
  }
}
