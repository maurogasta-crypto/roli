#!/bin/bash
# Compila el programa para un Arduino UNO DE VERDAD (no el simulado) y dice si entra: bash pruebas/tamano.sh [archivo.ino]
# Necesita: apt-get install -y gcc-avr avr-libc arduino-core-avr. Es de Linux; no carga nada en el robot.
set -- "$(realpath "${1:-$(dirname "$0")/../firmware/roli_programa.ino}")"
command -v avr-gcc >/dev/null || { echo "falta: apt-get install -y gcc-avr avr-libc arduino-core-avr"; exit 2; }
A=/usr/share/arduino/hardware/arduino/avr; W=$(mktemp -d); C="-mmcu=atmega328p -DF_CPU=16000000L -DARDUINO=10819 -DARDUINO_AVR_UNO -DARDUINO_ARCH_AVR -Os -w -ffunction-sections -fdata-sections -flto -fno-fat-lto-objects"
I="-I$A/cores/arduino -I$A/variants/standard -I$A/libraries/SoftwareSerial/src -I$A/libraries/EEPROM/src"
(echo '#include <Arduino.h>'; cat $1) > $W/s.cpp
X="-std=gnu++11 -fpermissive -fno-exceptions -fno-threadsafe-statics"
for f in $W/s.cpp $A/cores/arduino/*.cpp $A/libraries/SoftwareSerial/src/*.cpp; do avr-g++ $C $X $I -c $f -o $W/$(basename $f).o || exit 1; done
for f in $A/cores/arduino/*.c; do avr-gcc $C -std=gnu11 $I -c $f -o $W/$(basename $f).o; done
for f in $A/cores/arduino/*.S; do avr-gcc $C -x assembler-with-cpp $I -c $f -o $W/$(basename $f).o; done
avr-gcc $C -Wl,--gc-sections $W/*.o -o $W/s.elf -lm || { echo "NO COMPILA"; exit 1; }
[ -z "$SALIDA" ] || cp $W/s.elf "$SALIDA"
avr-size $W/s.elf | awk 'NR==2 { f=$1+$2; r=$2+$3; printf "programa %d de 32256 bytes | memoria fija %d de 2048 bytes\n", f, r; if (f > 32256 || r > 1648) { print "NO ENTRA"; exit 1 } print "ENTRA"; if (f > 31744) print "OJO: mas de 31744 no se puede probar con pruebas/usb" }'
